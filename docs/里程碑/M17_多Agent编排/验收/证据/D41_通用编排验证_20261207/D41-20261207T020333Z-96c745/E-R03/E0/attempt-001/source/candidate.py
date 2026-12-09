"""D41 ER0.3 isolated candidate, standard-library SQLite, synthetic operations only.

A/C base is preserved at ../candidate.py. This revision adds configuration-driven
role bindings, current-version review dimensions/order and ordinary-repair
review applicability. It consumes trusted *fixture* facts, not real authority
or inferred source-code semantics. No external tools or native dispatch.

No actual execution adapter, subprocess, network, product DB, or permission
enforcement. All authority/observations in this file are fixture domain facts.
Effects are durable *intents*, never a mechanism to execute a command.
"""
from __future__ import annotations
from contextlib import contextmanager
from copy import deepcopy
import hashlib
import json
import re
import sqlite3

HOST='fixture-host'
OBS='fixture-host-observation'
POLICY_OBS='fixture-policy-observation'
ACTIVE={'accepted','running','unknown','draining'}

def canon(value):
    return json.dumps(value,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False)
def digest(value):
    return hashlib.sha256(canon(value).encode()).hexdigest()
def body_hash(text):
    return hashlib.sha256(text.encode()).hexdigest()
def require(ok,code):
    if not ok: raise ContractError(code)
class ContractError(Exception):
    pass
class InjectedCrash(Exception):
    pass

def validate_contract(c):
    require(c['access'] in ('read','write'),'INVALID_ACCESS')
    require(bool(c['sourceRef']) and bool(c['scope']) and bool(c['goal']),'MISSING_CONTRACT_SOURCE')
    require(not(set(c['allowed'])&set(c['denied'])),'CONFLICTING_PERMISSIONS')
    require(c['access']!='read' or 'write-own' not in c['allowed'],'READ_CONTRACT_WRITE')
def render_contract(c):
    validate_contract(c)
    return '\n'.join([f"Goal: {c['goal']}",f"Source: {c['sourceRef']}",f"Scope: {c['scope']}",
                      f"Access: {c['access']}",'Allowed: '+','.join(c['allowed']),
                      'Denied: '+','.join(c['denied']),f"Digest: {digest(c)}"])
def validate_work_rules(config,plan,nodes,producers,covered_gates):
    """Only the independently supplied configuration can define these rules."""
    if 'workRules' not in config: return
    rules=config['workRules']; gates=config['gates']; members=config['members']
    require(isinstance(rules,dict),'WORK_RULES_SHAPE')
    require(not (set(plan)&{'workRules','repairPolicy','gateBindings','reviewMode','approvedArtifacts'}),'PLAN_RULE_OVERRIDE')
    require(len({m['instanceId'] for m in members.values()})==len(members),'DUPLICATE_INSTANCE')
    if 'approvedArtifacts' in rules:
        actual={aid:{'type':n['artifactType'],'owner':n['owner']} for aid,n in producers.items()}
        require(actual==rules['approvedArtifacts'],'APPROVED_ARTIFACT_MISMATCH')
    def for_gate(a,g):
        return next((n for n in nodes.values() if n['artifact']==a and n['gate']==g and n['kind'] in ('review','test')),None)
    for typ,by_gate in rules.get('dimensions',{}).items():
        for gate,dims in by_gate.items():
            require(gates.get(typ,{}).get(gate)=='review' and isinstance(dims,list) and bool(dims)
                    and all(isinstance(d,str) and d for d in dims) and len(set(dims))==len(dims),'DIMENSION_RULE')
    for typ,by_gate in rules.get('gateOrder',{}).items():
        for gate,prior in by_gate.items():
            require(gates.get(typ,{}).get(gate) in ('review','test') and bool(prior)
                    and len(set(prior))==len(prior) and all(x!=gate and gates[typ].get(x)=='review' for x in prior),'GATE_ORDER_RULE')
            for aid,n in producers.items():
                if n['artifactType']!=typ: continue
                dest=for_gate(aid,gate)
                require(dest is not None and all([for_gate(aid,x)['itemId'],'done'] in dest['depends'] for x in prior),'GATE_ORDER_MISSING')
    for rule in rules.get('roleBindings',[]):
        trigger=rule['triggerRole']; reviewer=rule['reviewerRole']; typ=rule['artifactType']; g=rule['gate']
        require(trigger!=reviewer and gates.get(typ,{}).get(g)=='review','ROLE_BINDING_RULE')
        tagged=[n for n in producers.values() if n['artifactType']==typ]
        require(all(members[n['owner']]['role']==trigger for n in tagged),'BOUND_OUTPUT_OWNER')
        active=any(members[n['owner']]['role']==trigger for n in nodes.values())
        if not active: continue
        outputs=tagged
        require(bool(outputs),'BOUND_OUTPUT_MISSING')
        for result in outputs:
            audit=for_gate(result['artifact'],g)
            require(audit is not None and members[audit['owner']]['role']==reviewer,'BOUND_REVIEWER_MISSING')
            for n in producers.values():
                if n['artifactType'] not in rule.get('consumerTypes',[]): continue
                require(result['artifact'] in covered_gates(n),'BOUND_DESIGN_DEPENDENCY_MISSING')
                other=rule.get('consumerReviewGate')
                if other:
                    review=for_gate(n['artifact'],other)
                    require(review is not None and review['owner']==audit['owner'],'BOUND_REVIEWER_CONTINUITY')
    for typ,r in rules.get('ordinaryRepair',{}).items():
        pol=gates.get(typ,{})
        review,test=r['reviewGate'],r['testGate']
        require(r['mode'] in ('DEFAULT_SKIP','REQUIRED') and type(r['initialRepair']) is bool
                and pol.get(test)=='test' and review!=test,'REPAIR_RULE')
        f=r['factKeys']
        require(isinstance(f,list) and bool(f) and len(set(f))==len(f) and all(isinstance(x,str) and x for x in f),'REPAIR_FACT_RULE')
        if r['initialRepair']:
            require(isinstance(r.get('baselineRef'),dict) and bool(r['baselineRef'].get('defectId')) and bool(r['baselineRef'].get('sha256')),'REPAIR_BASELINE_RULE')
            require(r.get('reproductionType') in gates and r['reproductionType']!=typ and bool(r.get('reproducerRole')),'REPRODUCTION_RULE')
            for aid,n in producers.items():
                if n['artifactType']!=typ:continue
                proofs=[x for x in producers.values() if x['artifactType']==r['reproductionType']
                        and members[x['owner']]['role']==r['reproducerRole'] and x['owner']!=n['owner']
                        and x['artifact'] in covered_gates(n)]
                require(len(proofs)==1,'REPRODUCTION_DEPENDENCY_MISSING')
                require(not r.get('sameReproducerTester',False) or proofs[0]['owner']==for_gate(aid,test)['owner'],
                        'REPRODUCER_TESTER_MISMATCH')
            # For a separately approved ordinary repair, DEFAULT_SKIP has no
            # review node/actor at all. An out-of-scope fix cannot be released.
            if r['mode']=='DEFAULT_SKIP':
                require(review not in pol,'REPAIR_DEFAULT_EXPECTS_NO_REVIEW')
            else: require(pol.get(review)=='review','REPAIR_REVIEW_REQUIRED')
        else:
            # Feature code is reviewed first; only qualifying QA-failure
            # rework may make that version's existing review gate inapplicable.
            require(pol.get(review)=='review','FEATURE_REVIEW_REQUIRED')
        if pol.get(review)=='review':
            require(review in rules.get('gateOrder',{}).get(typ,{}).get(test,[]),'REPAIR_TEST_ORDER_MISSING')

def validate_plan(config,plan):
    nodes={n['itemId']:n for n in plan['items']}
    require(len(nodes)==len(plan['items']) and bool(nodes),'DUPLICATE_OR_EMPTY_PLAN')
    require(isinstance(plan['revision'],int) and plan['revision']>0,'PLAN_REVISION')
    for n in nodes.values():
        require(n['owner'] in config['members'],'UNKNOWN_MEMBER')
        require(n['kind'] in ('produce','review','test','delivery','task'),'UNKNOWN_KIND')
        validate_contract(n['contract'])
        require(len({d[0] for d in n['depends']})==len(n['depends']),'DUPLICATE_DEPENDENCY')
        for ref,condition in n['depends']:
            require(ref in nodes and condition in ('artifact','gates','done'),'UNKNOWN_DEPENDENCY')
            require(condition=='done' or nodes[ref]['kind']=='produce','BAD_ARTIFACT_DEPENDENCY')
            # A gate's candidate dependency is not a gate on itself. Downstream
            # artifact consumers must explicitly wait for the applicable gates.
            if condition=='artifact':
                require(n['kind'] in ('review','test') and n['artifact']==nodes[ref]['artifact'],'BYPASS_GATE')
            if condition=='done' and nodes[ref]['kind']=='produce':
                raise ContractError('BYPASS_GATE')
    visiting=set(); visited=set()
    def visit(k):
        require(k not in visiting,'CYCLE')
        if k in visited: return
        visiting.add(k)
        for ref,_ in nodes[k]['depends']: visit(ref)
        visiting.remove(k); visited.add(k)
    for k in nodes: visit(k)
    producers={n['artifact']:n for n in nodes.values() if n['kind']=='produce'}
    require(None not in producers and len(producers)==sum(n['kind']=='produce' for n in nodes.values()),'DUPLICATE_ARTIFACT')
    for aid,producer in producers.items():
        policy=config['gates'].get(producer['artifactType'])
        require(policy is not None,'UNKNOWN_ARTIFACT_TYPE')
        gates=[n for n in nodes.values() if n['kind'] in ('review','test') and n['artifact']==aid]
        require(len(gates)==len(policy) and {g['gate'] for g in gates}==set(policy),'MISSING_OR_EXTRA_GATE')
        roles=[]
        for g in gates:
            require(g['kind']==policy[g['gate']] and [producer['itemId'],'artifact'] in g['depends'],'GATE_KIND_OR_DEP')
            require(g['owner']!=producer['owner'] and g['owner'] not in roles,'REVIEW_NOT_INDEPENDENT')
            roles.append(g['owner'])
        for g in gates:
            eligible=config.get('gateBindings',{}).get(producer['artifactType'],{}).get(g['gate'],[])
            require(g['owner'] in eligible,'REVIEWER_NOT_CONFIGURED')
        if 'test' in policy.values():
            require(bool(producer['acceptanceCases']) and len(set(producer['acceptanceCases']))==len(producer['acceptanceCases']),'TEST_CASE_CONTRACT')
    for n in nodes.values():
        if n['kind'] in ('review','test'):
            require(n['artifact'] in producers,'UNKNOWN_ARTIFACT')
    # A completed prerequisite is evidence of only its own prerequisites;
    # a candidate-only edge never proves its producer's independent gates.
    def covered_gates(n):
        out=set()
        for ref,condition in n['depends']:
            if condition=='gates': out.add(nodes[ref]['artifact'])
            out.update(covered_gates(nodes[ref]))
        return out
    for n in nodes.values():
        if n['kind']=='delivery':
            # The fixture Work contract requires all registered producers.
            # A smaller independently authorized scope would be a distinct
            # contract, never a field supplied by a proposed plan.
            required=set(producers)
            require(set(n.get('deliveryArtifacts',required))==required and required<=covered_gates(n),'MISSING_DELIVERY_GATE')
    validate_work_rules(config,plan,nodes,producers,covered_gates)
    return nodes

class Engine:
    def __init__(self,path):
        self.db=sqlite3.connect(path,isolation_level=None)
        self.db.row_factory=sqlite3.Row
        self.db.executescript("""
        PRAGMA journal_mode=WAL;
        PRAGMA synchronous=FULL;
        CREATE TABLE IF NOT EXISTS works(id TEXT PRIMARY KEY, body TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS catalog(id TEXT PRIMARY KEY, body TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS events(work TEXT, id TEXT, hash TEXT, body TEXT, status TEXT, result TEXT, PRIMARY KEY(work,id));
        CREATE TABLE IF NOT EXISTS effects(work TEXT,id TEXT,kind TEXT,item TEXT,body TEXT,status TEXT,PRIMARY KEY(work,id));
        CREATE TABLE IF NOT EXISTS evidence(work TEXT,id TEXT,hash TEXT,body TEXT,PRIMARY KEY(work,id));
        CREATE TABLE IF NOT EXISTS configs(team TEXT,rev INTEGER,body TEXT,PRIMARY KEY(team,rev));
        CREATE TABLE IF NOT EXISTS proposals(team TEXT,id TEXT,base INTEGER,body TEXT,status TEXT,PRIMARY KEY(team,id));
        CREATE TABLE IF NOT EXISTS preparations(work TEXT,id TEXT,hash TEXT,body TEXT,status TEXT,reason TEXT,PRIMARY KEY(work,id));
        """)
    def close(self): self.db.close()
    @contextmanager
    def tx(self):
        self.db.execute('BEGIN IMMEDIATE')
        try: yield
        except BaseException:
            self.db.execute('ROLLBACK'); raise
        else: self.db.execute('COMMIT')
    def _row(self,sql,*p): return self.db.execute(sql,p).fetchone()
    def _rows(self,sql,*p): return self.db.execute(sql,p).fetchall()
    def _get(self,w):
        row=self._row('SELECT body FROM works WHERE id=?',w)
        require(row is not None,'UNKNOWN_WORK')
        return json.loads(row[0])
    def _save(self,w):
        self.db.execute('UPDATE works SET body=? WHERE id=?',(canon(w),w['id']))
    def set_profile(self,p):
        with self.tx(): self.db.execute('INSERT OR REPLACE INTO catalog VALUES(?,?)',(p['profileId'],canon(p)))
    def register_config(self,c):
        with self.tx():
            old=self._row('SELECT body FROM configs WHERE team=? AND rev=?',c['teamId'],c['revision'])
            if old: require(old[0]==canon(c),'CONFIG_REVISION_CONFLICT')
            else: self.db.execute('INSERT INTO configs VALUES(?,?,?)',(c['teamId'],c['revision'],canon(c)))
    def latest_config(self,team):
        row=self._row('SELECT body FROM configs WHERE team=? ORDER BY rev DESC LIMIT 1',team)
        require(row is not None,'UNKNOWN_CONFIG')
        return json.loads(row[0])
    def propose_config(self,team,key,base,patch,source,author):
        with self.tx():
            c=self.latest_config(team)
            require(c['revision']==base,'CONFIG_BASE_STALE')
            require(set(patch)=={'member','sop'} and patch['member'] in c['members'],'PROPOSAL_ONLY_METHOD_TEXT')
            require(author in (c['owner'],patch['member']) and bool(source),'PROPOSAL_AUTHORITY')
            old=c['members'][patch['member']]['sop']
            data={'patch':patch,'diff':{'before':old,'after':patch['sop']},'source':source,'author':author,'base':base}
            row=self._row('SELECT body,status FROM proposals WHERE team=? AND id=?',team,key)
            if row:
                require(row[0]==canon(data),'PROPOSAL_CONFLICT')
                return {'data':data,'status':row[1]}
            self.db.execute('INSERT INTO proposals VALUES(?,?,?,?,?)',(team,key,base,canon(data),'pending'))
            return {'data':data,'status':'pending'}
    def approve_config(self,team,key,actor):
        with self.tx():
            c=self.latest_config(team)
            require(actor==c['decisionAuthority'],'USER_AUTHORITY_REQUIRED')
            row=self._row('SELECT base,body,status FROM proposals WHERE team=? AND id=?',team,key)
            require(row is not None,'UNKNOWN_PROPOSAL')
            if row[2]=='approved':
                return json.loads(self._row('SELECT body FROM configs WHERE team=? AND rev=?',team,row[0]+1)[0])
            require(row[0]==c['revision'],'CONFIG_BASE_STALE')
            p=json.loads(row[1])['patch']; c['members'][p['member']]['sop']=p['sop']; c['revision']+=1
            self.db.execute('INSERT INTO configs VALUES(?,?,?)',(team,c['revision'],canon(c)))
            self.db.execute("UPDATE proposals SET status='approved' WHERE team=? AND id=?",(team,key))
            return c
    def open_work(self,wid,c,plan):
        nodes=validate_plan(c,plan)
        with self.tx():
            self._insert_work(wid,c,plan,nodes)
        return self.view(wid)
    def _insert_work(self,wid,c,plan,nodes):
        require(self._row('SELECT 1 FROM works WHERE id=?',wid) is None,'WORK_EXISTS')
        limit=plan.get('callLimit')
        require(limit is None or type(limit) is int and limit>0,'INVALID_BUDGET')
        w=dict(id=wid,config=deepcopy(c),plan=deepcopy(plan),plans=[deepcopy(plan)],
               epoch={k:1 for k in nodes},attempts={},requests={},artifacts={},gates=[],
               decisions={},receiptHashes={},resultHistory=[],reworks={},retries={},paused=False,
               budgetMax=limit,recovery=[],clock=0,progress=0)
        self.db.execute('INSERT INTO works VALUES(?,?)',(wid,canon(w)))
        self._schedule(w); self._save(w)
    def prepare(self,wid,key,c,plan,actor,source):
        """Fixture explicit user-originated intent; no external operation."""
        require(actor==c['decisionAuthority'] and source=='fixture-user-input','USER_AUTHORITY_REQUIRED')
        body={'config':c,'plan':plan,'actor':actor,'source':source}; h=digest(body)
        with self.tx():
            r=self._row('SELECT hash,status,reason FROM preparations WHERE work=? AND id=?',wid,key)
            if r:
                require(r[0]==h,'PREPARE_KEY_CONFLICT')
                return {'status':r[1],'reason':r[2],'intentDigest':h}
            try: validate_plan(c,plan); status='prepared'; reason=None
            except ContractError as ex: status='rejected'; reason=str(ex)
            self.db.execute('INSERT INTO preparations VALUES(?,?,?,?,?,?)',(wid,key,h,canon(body),status,reason))
            return {'status':status,'reason':reason,'intentDigest':h}
    def accept_prepared(self,wid,key,expected_digest,actor,source):
        with self.tx():
            r=self._row('SELECT hash,body,status FROM preparations WHERE work=? AND id=?',wid,key)
            require(r is not None,'UNKNOWN_PREPARATION')
            b=json.loads(r[1]); require(actor==b['config']['decisionAuthority'] and source=='fixture-user-input','USER_AUTHORITY_REQUIRED')
            require(r[0]==expected_digest,'PREPARE_DIGEST_MISMATCH')
            if r[2]=='accepted': return {'status':'accepted','work':wid,'intentDigest':r[0]}
            require(r[2]=='prepared','PREPARATION_NOT_ACCEPTABLE')
            self._insert_work(wid,b['config'],b['plan'],validate_plan(b['config'],b['plan']))
            self.db.execute("UPDATE preparations SET status='accepted' WHERE work=? AND id=?",(wid,key))
            return {'status':'accepted','work':wid,'intentDigest':r[0]}
    def _nodes(self,w): return {n['itemId']:n for n in w['plan']['items']}
    def _producer(self,w,aid):
        return next(n for n in w['plan']['items'] if n['kind']=='produce' and n['artifact']==aid)
    def _current_artifact(self,w,aid):
        if not w['artifacts'].get(aid): return None
        p=self._producer(w,aid); a=w['artifacts'][aid][-1]
        return a if self._basis(w,p)==a['basis'] else None
    @staticmethod
    def _artifact_ref(a):
        return {k:a[k] for k in ('artifact','version','sha256')}
    def _repair_record(self,w,a):
        if a is None:return None
        return next((r for r in w.get('repairApplicability',[]) if r['targetRef']==self._artifact_ref(a)),None)
    def _repair_context(self,w,a):
        """Determine eligibility from frozen rules and *actual recorded prior fixture failure*,
        not from a plan/author-supplied bug label."""
        r=w['config'].get('workRules',{}).get('ordinaryRepair',{}).get(a['type'])
        if r is None:return None
        def baseline():
            # The independently authorized original source is frozen; the
            # actual reproduction artifact must exist and precede the fix.
            candidates=[self._current_artifact(w,n['artifact']) for n in w['plan']['items']
                        if n['kind']=='produce' and n['artifactType']==r['reproductionType']
                        and w['config']['members'][n['owner']]['role']==r['reproducerRole']]
            require(len(candidates)==1 and candidates[0] is not None,'REPRODUCTION_ARTIFACT_MISSING')
            return r,{'kind':'baseline',**r['baselineRef'],'reproductionRef':self._artifact_ref(candidates[0])}
        old=None
        history=w['artifacts'].get(a['artifact'],[])
        if a['version']>1:
            old=history[a['version']-2]
            oldg=[g for g in w['gates'] if self._artifact_ref(g)==self._artifact_ref(old)]
            # An actual review FAIL is never a test-failure repair exemption.
            if any(g['kind']=='review' and g['verdict']=='FAIL' for g in oldg):
                return baseline() if r['initialRepair'] and r['mode']=='REQUIRED' else None
            fs=[g for g in oldg if g['gate']==r['testGate'] and g['kind']=='test' and g['verdict']=='FAIL']
            if fs:
                last=fs[-1]; prior_review=any(g['gate']==r['reviewGate'] and g['verdict']=='PASS' for g in oldg)
                prior_waiver=self._repair_record(w,old)
                if prior_review or (prior_waiver and prior_waiver['disposition']=='NOT_REQUIRED'):
                    return r,{'kind':'test-failure','attemptId':last['attemptId'],'targetRef':self._artifact_ref(old),
                               'failedCaseIds':[c['caseId'] for c in last['cases'] if c['status']=='FAIL']}
        if r['initialRepair']:
            return baseline()
        return None
    def record_repair_facts(self,wid,target_ref,report,source=POLICY_OBS):
        """Research-only verified observation channel. Caller is the fixture harness;
        false or unknown facts do not satisfy approval. No additional human approval
        per repair; actual semantic evidence validation is out of this fixture."""
        require(source==POLICY_OBS,'REPAIR_OBSERVATION_AUTHORITY')
        with self.tx():
            w=self._get(wid); a=self._current_artifact(w,target_ref.get('artifact'))
            require(a is not None and self._artifact_ref(a)==target_ref,'REPAIR_TARGET_MISMATCH')
            ctx=self._repair_context(w,a); require(ctx is not None,'REPAIR_CONTEXT_REQUIRED')
            r,failure=ctx
            require(isinstance(report,dict) and report.get('failureRef')==failure,'REPAIR_FAILURE_REF')
            facts=report.get('facts'); refs=report.get('evidenceRefs')
            require(isinstance(facts,dict) and set(facts)==set(r['factKeys'])
                    and all(v is None or type(v) is bool for v in facts.values()),'REPAIR_FACTS_SHAPE')
            require(isinstance(refs,dict) and set(refs)=={'reproduction','change','selfTest'}
                    and all(isinstance(v,str) and bool(v) for v in refs.values()),'REPAIR_EVIDENCE_REQUIRED')
            qualifying=all(v is True for v in facts.values()) and bool(a['selfTests'])
            disposition=('NOT_REQUIRED' if r['mode']=='DEFAULT_SKIP' else 'REQUIRED') if qualifying else (
                'BLOCKED' if r['initialRepair'] else 'REQUIRED')
            record={'targetRef':deepcopy(target_ref),'reviewGate':r['reviewGate'],'ruleMode':r['mode'],'disposition':disposition,
                    'ruleDigest':digest(r),'failureRef':failure,'report':deepcopy(report),'source':source,'layer':'FIXTURE'}
            prev=self._repair_record(w,a)
            if prev:
                require(prev==record,'REPAIR_FACT_CONFLICT'); return deepcopy(prev)
            require(not any(t.get('gateRef')==target_ref for t in w['attempts'].values()),'REPAIR_FACTS_TOO_LATE')
            w.setdefault('repairApplicability',[]).append(record); self._schedule(w); self._save(w)
            return deepcopy(record)
    def _not_required(self,w,n):
        if n['kind']!='review':return None
        a=self._current_artifact(w,n['artifact']); rec=self._repair_record(w,a)
        return rec if rec and rec['reviewGate']==n['gate'] and rec['disposition']=='NOT_REQUIRED' else None
    def _gates_pass(self,w,a):
        policy=set(w['config']['gates'][a['type']])
        current={g['gate']:g for g in w['gates'] if self._artifact_ref(g)==self._artifact_ref(a)}
        if self._repair_context(w,a):
            rec=self._repair_record(w,a)
            if rec is None or rec['disposition']=='BLOCKED':return False
            if rec['disposition']=='NOT_REQUIRED':policy.discard(rec['reviewGate'])
        return policy==set(current) and all(g['verdict']=='PASS' for g in current.values())
    def _basis(self,w,n):
        tokens=[]
        if n['kind'] in ('review','test'):
            a=self._current_artifact(w,n['artifact'])
            if a is not None and self._repair_context(w,a):
                rec=self._repair_record(w,a)
                if rec is None or rec['disposition']=='BLOCKED' or (
                    n['kind']=='review' and rec['reviewGate']==n['gate'] and rec['disposition']=='NOT_REQUIRED'):
                    return None
                tokens.append(['repair-applicability',digest(rec)])
        q=n.get('requiredDecision')
        if q:
            d=w['decisions'].get(q)
            if not d or not d.get('answer'): return None
            tokens.append(['decision',q,digest(d['answer'])])
        for dep,cond in n['depends']:
            p=self._nodes(w)[dep]
            if cond in ('artifact','gates'):
                a=self._current_artifact(w,p['artifact'])
                if a is None or (cond=='gates' and not self._gates_pass(w,a)): return None
                tokens.append([cond,a['artifact'],a['version'],a['sha256']])
            else:
                waived=self._not_required(w,p)
                if waived is not None:
                    tokens.append(['done-not-required',dep,digest(waived)])
                    continue
                basis=self._basis(w,p)
                if basis is None: return None
                done=self._attempts_for(w,dep,basis)
                if not done or done[-1]['business']!='DONE': return None
                tokens.append(['done',dep,done[-1]['attemptId']])
        # Epoch is per item, so an unrelated plan edit cannot invalidate it.
        return digest({'item':n['itemId'],'epoch':w['epoch'][n['itemId']],
                       'owner':n['owner'],'contract':n['contract'],'deps':tokens,'kind':n['kind']})
    def _attempts_for(self,w,item,basis):
        return sorted((a for a in w['attempts'].values() if a['item']==item and a['basis']==basis),key=lambda a:a['ordinal'])
    def _scope_paused(self,w):
        paused=set()
        for q in w['decisions'].values():
            if q['kind']!='scope' or q.get('appliedPlanRevision'): continue
            if q.get('answer') and q['answer']['value']!='approve': continue
            paused.update(q['affectedItems'])
        # Pause precisely the changed nodes and their transitive dependents;
        # retain already obtained artifacts and accepted original attempts.
        while True:
            new={n['itemId'] for n in w['plan']['items'] if any(dep in paused for dep,_ in n['depends'])}
            if new<=paused: return paused
            paused.update(new)
    def _effect(self,w,n,basis):
        t=w['config']['members'][n['owner']]
        target={k:t[k] for k in ('instanceId','profileId','profileRevision','targetModel','nativeSession')}
        gate_ref=None
        if n['kind'] in ('review','test'):
            a=self._current_artifact(w,n['artifact'])
            gate_ref={k:a[k] for k in ('artifact','version','sha256')}
        body={'work':w['id'],'item':n['itemId'],'basis':basis,'target':target,'contract':n['contract'],
              'contractDigest':digest(n['contract']),'gateRef':gate_ref,'planRevision':w['plan']['revision'],
              'layer':'FIXTURE','snapshotRevision':w['config']['revision']}
        # The immutable effect is keyed by the *item* basis, not global revision.
        eid=digest([w['id'],n['itemId'],basis])
        return eid,body
    def _schedule(self,w):
        if w['paused'] or not self._budget_ok(w): return
        paused=self._scope_paused(w)
        for n in w['plan']['items']:
            if n['itemId'] in paused: continue
            b=self._basis(w,n)
            if b is None or self._attempts_for(w,n['itemId'],b): continue
            eid,body=self._effect(w,n,b)
            self.db.execute("INSERT OR IGNORE INTO effects VALUES(?,?,'dispatch',?,?,'pending')",(w['id'],eid,n['itemId'],canon(body)))
    def effects(self,w,kind=None):
        rows=self._rows('SELECT id,kind,item,body,status FROM effects WHERE work=? ORDER BY rowid',w)
        return [{'id':r[0],'kind':r[1],'item':r[2],'body':json.loads(r[3]),'status':r[4]} for r in rows if kind is None or r[1]==kind]
    def _wake(self,w,key,reason):
        eid=digest([w['id'],'decision-wake',key])
        self.db.execute("INSERT OR IGNORE INTO effects VALUES(?,?,'decision-wake',NULL,?,'pending')",(w['id'],eid,canon({'reason':reason})))
    def ready(self,wid):
        w=self._get(wid); out=[]; paused=self._scope_paused(w)
        if not self._budget_ok(w): return out
        for e in self.effects(wid,'dispatch'):
            if e['status']!='pending' or w['paused']: continue
            if e['item'] in paused: continue
            n=self._nodes(w).get(e['item'])
            if n and self._basis(w,n)==e['body']['basis'] and not self._attempts_for(w,e['item'],e['body']['basis']):
                out.append(e)
        return out
    def _busy(self,team,member):
        for r in self._rows('SELECT body FROM works'):
            w=json.loads(r[0])
            if w['config']['teamId']!=team: continue
            for a in w['attempts'].values():
                if a['target']['instanceId']==member and a['native'] in ACTIVE:
                    return True
        return False
    def _budget_ok(self,w):
        return w['budgetMax'] is None or len(w['attempts'])<w['budgetMax']
    def admit(self,wid,eid,target,key,contract_digest):
        with self.tx():
            w=self._get(wid); r=self._row('SELECT body,status FROM effects WHERE work=? AND id=? AND kind=?',wid,eid,'dispatch')
            require(r is not None,'UNKNOWN_EFFECT'); intent=json.loads(r[0])
            fingerprint=digest({'effect':eid,'target':target,'contractDigest':contract_digest})
            if key in w['requests']:
                saved=w['requests'][key]
                require(saved['fingerprint']==fingerprint,'REQUEST_KEY_CONFLICT')
                return deepcopy(saved['receipt'])
            require(r[1]=='pending' and not w['paused'],'EFFECT_NOT_PENDING')
            n=self._nodes(w).get(intent['item'])
            require(n is not None and self._basis(w,n)==intent['basis'],'STALE_EFFECT')
            require(n['itemId'] not in self._scope_paused(w),'WAIT_SCOPE_DECISION')
            require(target==intent['target'],'ROUTE_MISMATCH')
            require(contract_digest==intent['contractDigest'],'CONTRACT_DIGEST_MISMATCH')
            c=intent['contract']; validate_contract(c)
            m=w['config']['members'][n['owner']]
            row=self._row('SELECT body FROM catalog WHERE id=?',target['profileId'])
            require(row is not None,'NO_PROFILE')
            p=json.loads(row[0])
            require(p['available'] and p['revision']==target['profileRevision'],'PROFILE_DRIFT_OR_UNAVAILABLE')
            require(target['targetModel'] in p['models'],'MODEL_NOT_PROVEN')
            require(set(c['allowed'])<=set(m['capabilities']),'CAPABILITY_UNCONFIRMED')
            require(c['access']!='read' or p['trustedRead'],'TRUSTED_READ_UNPROVEN')
            require(self._budget_ok(w),'BUDGET_EXHAUSTED')
            require(not self._busy(w['config']['teamId'],m['instanceId']),'MEMBER_BUSY')
            a_id=digest([wid,key]); ordinal=len(w['attempts'])+1
            receipt={'attemptId':a_id,'item':n['itemId'],'target':target,'contractDigest':contract_digest,
                     'configuredDefaultModel':m.get('configuredDefaultModel'),'catalogueDefaultReported':p.get('defaultModel'),
                     'planRevision':w['plan']['revision'],'basis':intent['basis'],'effect':eid,'layer':'FIXTURE_ACCEPTED'}
            w['attempts'][a_id]=dict(receipt,ordinal=ordinal,title=n['title'],native='accepted',business='PENDING',
                                     observed=None,gateRef=intent['gateRef'],startedClock=None,lastActivity=None,lastProgress=None,maxRevision=0)
            w['requests'][key]={'fingerprint':fingerprint,'receipt':receipt}
            self.db.execute("UPDATE effects SET status='accepted' WHERE work=? AND id=?",(wid,eid))
            self._save(w)
            return deepcopy(receipt)
    def ingest(self,wid,key,payload,source=HOST):
        require(source==HOST,'EVENT_AUTHORITY')
        with self.tx():
            self._get(wid); h=digest(payload)
            old=self._row('SELECT hash,status,result FROM events WHERE work=? AND id=?',wid,key)
            if old:
                require(old[0]==h,'EVENT_KEY_CONFLICT')
                return dict(status=old[1],duplicate=True,result=json.loads(old[2]) if old[2] else None)
            self.db.execute("INSERT INTO events VALUES(?,?,?,?,'pending',NULL)",(wid,key,h,canon(payload)))
            return dict(status='pending',duplicate=False)
    def _observation(self,a,o):
        require(isinstance(o,dict) and o.get('source')==OBS,'OBSERVATION_REQUIRED')
        t=a['target']
        require(all(o.get(k)==t[k] for k in ('profileId','profileRevision','nativeSession')),'OBSERVATION_ROUTE_MISMATCH')
        require(o.get('model') in (None,t['targetModel']),'OBSERVATION_MODEL_MISMATCH')
        return deepcopy(o)
    def _apply(self,w,key,p):
        kind=p['kind']; a=w['attempts'].get(p.get('attemptId'))
        require(a is not None,'UNKNOWN_ATTEMPT')
        w['clock']+=1
        if kind=='started':
            require(a['native']=='accepted','NOT_ACCEPTED')
            a['observed']=self._observation(a,p['observed']); a['native']='running'; a['lastActivity']=w['clock']
            a['startedClock']=w['clock']
            return 'started',False
        if kind=='activity':
            require(a['native'] in ACTIVE,'NOT_ACTIVE')
            a['lastActivity']=w['clock']
            return 'activity-only',False
        require(kind=='result','UNKNOWN_EVENT_KIND')
        rev=p['resultRevision']; require(type(rev) is int and rev>0,'INVALID_RESULT_REVISION')
        rk=f"{a['attemptId']}:{rev}"; ph=digest(p)
        if rk in w['receiptHashes']:
            require(w['receiptHashes'][rk]==ph,'RESULT_REVISION_CONFLICT')
            return 'duplicate-receipt',False
        w['receiptHashes'][rk]=ph
        hist={'eventId':key,'attemptId':a['attemptId'],'revision':rev,'hash':ph,'payload':deepcopy(p)}
        w['resultHistory'].append(hist)
        if rev<a['maxRevision']:
            hist['disposition']='older-revision'; return 'older-revision',False
        # Require true fixture source and actual route before changing a live attempt.
        a['observed']=self._observation(a,p['observed']); a['maxRevision']=rev
        native=p['native']; require(native in ('completed','failed','unknown','transient','refused','canceled'),'BAD_NATIVE')
        # Terminal completed/failed attempts cannot have their business result replaced
        # by a later result except observed drainage; contradictory revision is rejected.
        require(a['native'] in ACTIVE,'ATTEMPT_ALREADY_TERMINAL')
        a['native']=native if p.get('drained') is True and native!='unknown' else ('unknown' if native=='unknown' else 'draining')
        a['lastActivity']=w['clock']
        if a['native'] in ('unknown','draining'):
            a['business']='UNKNOWN' if a['native']=='unknown' else 'WAIT_DRAIN'
            hist['disposition']=a['business']; return hist['disposition'],False
        n=self._nodes(w).get(a['item'])
        if n is None or self._basis(w,n)!=a['basis']:
            a['business']='STALE'; hist['disposition']='stale-basis'
            return 'stale-basis',False
        if native!='completed':
            a['business']={'failed':'BLOCKED','transient':'TRANSIENT','refused':'REFUSED','canceled':'CANCELED'}[native]
            hist['disposition']=a['business']; w['progress']+=1; a['lastProgress']=w['clock']
            if a['business'] in ('BLOCKED','REFUSED'): self._wake(w,a['attemptId'],a['business'])
            return a['business'],True
        if n['kind']=='produce':
            data=p.get('artifact')
            if not data or data.get('artifact')!=n['artifact'] or not isinstance(data.get('body'),str) or not data['body']:
                a['business']='BLOCKED'; hist['disposition']='missing-artifact'
                self._wake(w,a['attemptId'],'missing-artifact'); return 'missing-artifact',True
            versions=w['artifacts'].setdefault(n['artifact'],[])
            require(data['version']==len(versions)+1,'BAD_OUTPUT_VERSION')
            require(data.get('sha256')==body_hash(data['body']),'ARTIFACT_DIGEST')
            selftests=data.get('selfTests',[])
            versions.append(dict(artifact=n['artifact'],type=n['artifactType'],version=data['version'],
                                 body=data['body'],sha256=data['sha256'],basis=a['basis'],attemptId=a['attemptId'],
                                 author=n['owner'],selfTests=deepcopy(selftests),layer='FIXTURE'))
            a['business']='DONE'
        elif n['kind'] in ('review','test'):
            report=p.get('gate')
            require(report and report.get('targetRef')==a['gateRef'],'GATE_TARGET_MISMATCH')
            require(report.get('verdict') in ('PASS','FAIL','BLOCKED') and bool(report.get('proof')),'GATE_EVIDENCE_REQUIRED')
            cur=self._current_artifact(w,n['artifact'])
            require(cur is not None and cur['author']!=n['owner'],'GATE_NOT_INDEPENDENT')
            verdict=report['verdict']; cases=[]; dimensions=None
            required_dimensions=w['config'].get('workRules',{}).get('dimensions',{}).get(cur['type'],{}).get(n['gate'])
            if required_dimensions is not None:
                dimensions=report.get('dimensions')
                require(isinstance(dimensions,dict) and set(dimensions)==set(required_dimensions)
                    and all(isinstance(d,dict) and d.get('verdict') in ('PASS','FAIL','BLOCKED')
                            and isinstance(d.get('proof'),str) and d['proof'] for d in dimensions.values()),'REVIEW_DIMENSIONS_REQUIRED')
                values=[d['verdict'] for d in dimensions.values()]
                computed='FAIL' if 'FAIL' in values else ('BLOCKED' if 'BLOCKED' in values else 'PASS')
                require(verdict==computed,'REVIEW_DIMENSION_VERDICT')
            if n['kind']=='test':
                expected=self._producer(w,n['artifact'])['acceptanceCases']
                grouped={}
                for case in report.get('cases',[]):
                    require(case['caseId'] in expected and case['status'] in ('PASS','FAIL','BLOCKED','NOT_EXECUTED'),'UNEXPECTED_TEST_CASE')
                    if case['caseId'] in grouped: require(grouped[case['caseId']]==case,'TEST_CASE_CONFLICT')
                    grouped[case['caseId']]=case
                cases=[grouped.get(cid,{'caseId':cid,'status':'NOT_EXECUTED'}) for cid in expected]
                # A fixture report must demonstrate an actual simulated execution marker,
                # not infer PASS from the native completion or author selftest.
                for case in cases:
                    if case['status'] in ('PASS','FAIL'):
                        require(case.get('execution')=='fixture-independent-observation','TEST_EXECUTION_EVIDENCE_REQUIRED')
                observed_verdict='FAIL' if any(c['status']=='FAIL' for c in cases) else ('PASS' if all(c['status']=='PASS' for c in cases) else 'BLOCKED')
                require(verdict==observed_verdict,'TEST_VERDICT_MISMATCH')
            w['gates'].append(dict(artifact=cur['artifact'],version=cur['version'],sha256=cur['sha256'],
                                   gate=n['gate'],kind=n['kind'],reviewer=n['owner'],attemptId=a['attemptId'],
                                   verdict=verdict,proof=report['proof'],cases=cases,layer='FIXTURE',
                                   **({'dimensions':deepcopy(dimensions)} if dimensions is not None else {})))
            a['business']='DONE' if verdict=='PASS' else verdict
            if verdict!='PASS': self._wake(w,a['attemptId'],'gate-'+verdict)
        else:
            a['business']='DONE' if bool(p.get('proof')) else 'BLOCKED'
            if a['business']=='BLOCKED': self._wake(w,a['attemptId'],'missing-proof')
        hist['disposition']=a['business']; a['lastProgress']=w['clock']; w['progress']+=1
        return a['business'],True
    def consume(self,wid,key,crash=False):
        try:
            with self.tx():
                row=self._row('SELECT body,status,result FROM events WHERE work=? AND id=?',wid,key)
                require(row is not None,'UNKNOWN_EVENT')
                if row[1]!='pending': return dict(status=row[1],result=json.loads(row[2]) if row[2] else None)
                w=self._get(wid); result,advance=self._apply(w,key,json.loads(row[0]))
                if advance: self._schedule(w)
                self._save(w)
                self.db.execute("UPDATE events SET status='consumed',result=? WHERE work=? AND id=?",(canon(result),wid,key))
                if crash: raise InjectedCrash('fixture crash before transaction commit')
                return dict(status='consumed',result=result)
        except ContractError as ex:
            with self.tx():
                self.db.execute("UPDATE events SET status='rejected',result=? WHERE work=? AND id=? AND status='pending'",(canon(str(ex)),wid,key))
            raise
    def rework(self,wid,item,author):
        with self.tx():
            w=self._get(wid); n=self._nodes(w)[item]
            require(n['kind']=='produce' and author==n['owner'],'REWORK_ORIGINAL_AUTHOR')
            require(item not in self._scope_paused(w),'WAIT_SCOPE_DECISION')
            require(self._budget_ok(w),'BUDGET_EXHAUSTED')
            a=self._current_artifact(w,n['artifact']); require(a is not None,'NO_CURRENT_ARTIFACT')
            require(any(g['artifact']==a['artifact'] and g['version']==a['version'] and g['verdict']=='FAIL' for g in w['gates']),'NO_PROVEN_GATE_FAIL')
            c=w['reworks'].get(item,0); require(c<3,'REWORK_LIMIT')
            w['reworks'][item]=c+1; w['epoch'][item]+=1
            self._schedule(w); self._save(w)
    def retry_transient(self,wid,item):
        with self.tx():
            w=self._get(wid); n=self._nodes(w)[item]; b=self._basis(w,n); attempts=self._attempts_for(w,item,b)
            require(not w['paused'] and item not in self._scope_paused(w),'WORK_PAUSED')
            require(bool(attempts) and attempts[-1]['native']=='transient' and attempts[-1]['business']=='TRANSIENT','NOT_SAFE_TRANSIENT')
            require(w['retries'].get(item,0)<1,'TRANSIENT_RETRY_LIMIT')
            require(self._budget_ok(w),'BUDGET_EXHAUSTED')
            t=attempts[-1]['target']; r=self._row('SELECT body FROM catalog WHERE id=?',t['profileId']); p=json.loads(r[0]) if r else {}
            require(p.get('available') and p.get('revision')==t['profileRevision'] and t['targetModel'] in p.get('models',[]),'PROFILE_DRIFT_OR_UNAVAILABLE')
            w['retries'][item]=w['retries'].get(item,0)+1; w['epoch'][item]+=1
            self._schedule(w); self._save(w)
    def recover(self,wid,proven_unstarted=()):
        with self.tx():
            w=self._get(wid); proven=set(proven_unstarted)
            require(proven<=set(w['attempts']) and all(w['attempts'][x]['native']=='accepted' for x in proven),'UNSTARTED_PROOF_INVALID')
            changed=[]
            for aid,a in w['attempts'].items():
                if a['native'] in ACTIVE and aid not in proven:
                    a['native']='unknown'; a['business']='UNKNOWN'; changed.append(aid)
            w['paused']=True
            w['recovery'].append({'state':'paused','provenUnstarted':sorted(proven),'unknown':sorted(changed),'layer':'FIXTURE'})
            self._save(w)
    def resume(self,wid,actor,source):
        with self.tx():
            w=self._get(wid)
            require(actor==w['config']['decisionAuthority'] and source=='fixture-user-input','USER_AUTHORITY_REQUIRED')
            require(w['paused'],'NOT_PAUSED')
            w['paused']=False; w['recovery'].append({'state':'resumed','actor':actor,'source':source,'layer':'FIXTURE'})
            self._schedule(w); self._save(w)
    def diagnose(self,wid,threshold=3):
        """Read-only logical-clock diagnostic, not a real watchdog or time SLA."""
        w=self._get(wid); out=[]
        for a in w['attempts'].values():
            if a['native'] not in ACTIVE: continue
            if a['native']=='unknown': state='UNKNOWN_RESULT'
            elif a['native']=='accepted': state='WAITING_START'
            elif a['lastActivity'] is None or w['clock']-a['lastActivity']>=threshold: state='NO_ACTIVITY'
            elif a['startedClock'] is not None and w['clock']-(a['lastProgress'] if a['lastProgress'] is not None else a['startedClock'])>=threshold:
                state='ACTIVE_WITHOUT_PROGRESS'
            else: state='ACTIVE'
            out.append({'attemptId':a['attemptId'],'state':state,'lastActivity':a['lastActivity'],'lastProgress':a['lastProgress'],'layer':'FIXTURE_LOGICAL_CLOCK'})
        return out
    def ask(self,wid,qid,actor,kind,question,target_plan_digest=None,affectedItems=None):
        with self.tx():
            w=self._get(wid); require(actor in w['config']['askers'],'QUESTION_AUTHORITY')
            require(kind in ('detail','scope'),'QUESTION_KIND')
            require(kind!='scope' or bool(target_plan_digest),'SCOPE_TARGET_REQUIRED')
            affected=set(affectedItems or [])
            require(kind!='scope' or bool(affected) and affected<=set(self._nodes(w)),'SCOPE_AFFECTED_REQUIRED')
            require(kind=='scope' or not affected,'DETAIL_SCOPE_CONFLICT')
            q={'id':qid,'actor':actor,'kind':kind,'question':question,'planRevision':w['plan']['revision'],
               'targetPlanDigest':target_plan_digest,'affectedItems':sorted(affected),'answer':None,'appliedPlanRevision':None}
            if qid in w['decisions']:
                original=w['decisions'][qid]
                require({**original,'answer':None,'appliedPlanRevision':None}==q,'QUESTION_CONFLICT')
                return original
            w['decisions'][qid]=q; self._wake(w,qid,'user-decision'); self._save(w)
            return deepcopy(q)
    def answer(self,wid,qid,actor,source,revision,value,explicit_scope=False):
        with self.tx():
            w=self._get(wid); require(actor==w['config']['decisionAuthority'] and source=='fixture-user-input','USER_AUTHORITY_REQUIRED')
            d=w['decisions'].get(qid); require(d is not None,'UNKNOWN_QUESTION')
            require(revision==d['planRevision'],'DECISION_REVISION')
            require(d['kind']!='scope' or explicit_scope,'SCOPE_APPROVAL_REQUIRED')
            ans={'actor':actor,'source':source,'value':value,'explicitScope':explicit_scope,'revision':revision}
            if d['answer']:
                require(d['answer']==ans,'DECISION_CONFLICT')
                return deepcopy(d)
            require(revision==w['plan']['revision'],'DECISION_REVISION')
            d['answer']=ans; self._schedule(w); self._save(w)
            return deepcopy(d)
    def revise_plan(self,wid,new,decision):
        with self.tx():
            w=self._get(wid); old=self._nodes(w); nodes=validate_plan(w['config'],new)
            q=w['decisions'].get(decision)
            require(q and q['kind']=='scope' and q['answer'] and q['answer']['value']=='approve'
                    and q['answer']['explicitScope'] and q['planRevision']==w['plan']['revision']
                    and q['targetPlanDigest']==digest(new),'SCOPE_APPROVAL_REQUIRED')
            require(new['revision']==w['plan']['revision']+1,'PLAN_REVISION')
            require(new.get('callLimit')==w['budgetMax'],'BUDGET_SCOPE_CHANGE_REQUIRED')
            # Research v1: keep nodes and producer types stable for revision; do not
            # silently remove history or introduce new tasks in this experiment.
            require(set(old)==set(nodes),'REVISION_TOPOLOGY_LIMIT')
            require({k for k,n in nodes.items() if n!=old[k]}==set(q['affectedItems']),'SCOPE_AFFECTED_MISMATCH')
            for k,n in nodes.items():
                require(all(n[x]==old[k][x] for x in ('kind','artifact','artifactType','owner','gate')),'REVISION_IDENTITY_LIMIT')
                if {x:v for x,v in n.items() if x!='title'}!={x:v for x,v in old[k].items() if x!='title'}: w['epoch'][k]+=1
            w['plan']=deepcopy(new); w['plans'].append(deepcopy(new)); q['appliedPlanRevision']=new['revision']; self._schedule(w); self._save(w)
    def put_evidence(self,wid,key,body,metadata):
        require(isinstance(body,str),'EVIDENCE_BODY')
        require(metadata.get('sha256')==body_hash(body) and metadata.get('summaryLength')==len(body),'EVIDENCE_DIGEST_OR_LENGTH')
        require(isinstance(metadata.get('mtimeNs'),str) and re.fullmatch(r'0|[1-9][0-9]*',metadata['mtimeNs']),'EXACT_NANOSECONDS_REQUIRED')
        require(metadata.get('source')=='fixture' and bool(metadata.get('targetRef')),'EVIDENCE_SOURCE_REQUIRED')
        val={'body':body,'metadata':metadata}; h=digest(val)
        with self.tx():
            self._get(wid); r=self._row('SELECT hash FROM evidence WHERE work=? AND id=?',wid,key)
            if r: require(r[0]==h,'EVIDENCE_IMMUTABLE')
            else: self.db.execute('INSERT INTO evidence VALUES(?,?,?,?)',(wid,key,h,canon(val)))
            return {'hash':h,'duplicate':bool(r),'metadata':metadata}
    def view(self,wid):
        w=self._get(wid); nodes=self._nodes(w); ready={e['item'] for e in self.ready(wid)}
        paused=self._scope_paused(w)
        statuses={}
        for k,n in nodes.items():
            b=self._basis(w,n); a=self._attempts_for(w,k,b) if b is not None else []
            statuses[k]={'title':n['title'],'owner':n['owner'],'state':a[-1]['business'] if a else ('WAIT_SCOPE_DECISION' if k in paused else ('QUEUED' if k in ready else 'WAITING')),
                         'native':a[-1]['native'] if a else None,'attemptId':a[-1]['attemptId'] if a else None}
        artifacts={aid:a for aid in w['artifacts'] if (a:=self._current_artifact(w,aid))}
        for k,n in nodes.items():
            if self._not_required(w,n) is not None:
                statuses[k].update(state='NOT_REQUIRED',native=None,attemptId=None)
        rules_enabled='workRules' in w['config']
        applicable=[r for a in artifacts.values() if (r:=self._repair_record(w,a)) is not None]
        pending=[self._artifact_ref(a) for a in artifacts.values() if self._repair_context(w,a) and self._repair_record(w,a) is None]
        gates=[g for g in w['gates'] if g['artifact'] in artifacts and g['version']==artifacts[g['artifact']]['version'] and g['sha256']==artifacts[g['artifact']]['sha256']]
        # Applicable independent cases remain not executed until a current test Gate
        # actually provides observations. Fixture test facts are labelled as such.
        ind={(a['artifact'],cid):'NOT_EXECUTED' for a in artifacts.values()
             for cid in self._producer(w,a['artifact'])['acceptanceCases']}
        for g in gates:
            if g['kind']=='test':
                for c in g['cases']: ind[(g['artifact'],c['caseId'])]=c['status']
        state='COMPLETED' if all(v['state'] in ('DONE','NOT_REQUIRED') for v in statuses.values()) else (
            'BLOCKED' if any(v['state'] in ('BLOCKED','FAIL','REFUSED','CANCELED') for v in statuses.values()) or
                any(r['disposition']=='BLOCKED' for r in applicable) else 'ACTIVE')
        result={'work':wid,'layer':'FIXTURE_ONLY','planRevision':w['plan']['revision'],'configRevision':w['config']['revision'],
                'state':state,'paused':w['paused'],'budget':{'limit':w['budgetMax'],'accepted':len(w['attempts'])},
                'recovery':w['recovery'],'items':statuses,'currentArtifacts':artifacts,'currentGates':gates,
                'stats':{'reviewPass':sum(g['kind']=='review' and g['verdict']=='PASS' for g in gates),
                         'authorSelfTests':sum(len(set(a.get('selfTests',[]))) for a in artifacts.values()),
                         'independent':{s:sum(v==s for v in ind.values()) for s in ('PASS','FAIL','BLOCKED','NOT_EXECUTED')}},
                'effects':self.effects(wid),'pendingEvents':self._row("SELECT COUNT(*) FROM events WHERE work=? AND status='pending'",wid)[0],
                'attempts':w['attempts'],'allArtifacts':w['artifacts'],'allGates':w['gates'],'resultHistory':w['resultHistory'],'decisions':w['decisions'],'progress':w['progress']}
        if rules_enabled:
            result.update(currentReviewApplicability=applicable,allReviewApplicability=w.get('repairApplicability',[]),
                          pendingRepairFacts=pending,workRulesDigest=digest(w['config']['workRules']))
            result['stats']['reviewNotRequired']=sum(r['disposition']=='NOT_REQUIRED' for r in applicable)
        return result
