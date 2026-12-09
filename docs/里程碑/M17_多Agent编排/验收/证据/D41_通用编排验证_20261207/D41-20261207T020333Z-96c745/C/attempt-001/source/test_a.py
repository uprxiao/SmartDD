"""Fixed independent assertions against candidate API + persisted snapshots.

Each scenario gets an independent SQLite file.  The runner demands all
scenario IDs in the pre-frozen A contract and records exact failed assertions.
"""
from copy import deepcopy
from pathlib import Path
from candidate import Engine, ContractError, InjectedCrash, body_hash, digest, render_contract
from fixture import make_config, contract, node, work_plan, target, observed

SCENARIOS={}
def case(key):
    def deco(fn):
        assert key not in SCENARIOS
        SCENARIOS[key]=fn
        return fn
    return deco

def rejects(code, action):
    try:
        action()
    except ContractError as ex:
        assert str(ex)==code, (str(ex),code)
    else:
        raise AssertionError(f'expected rejection {code}')

class Harness:
    def __init__(self,path):
        self.path=path; self.host=Engine(path); self.c,self.catalogue=make_config()
        self.host.register_config(self.c)
        for v in self.catalogue.values(): self.host.set_profile(v)
        self.work_ids=[]; self.trace=[]; self.counter=0
    def reopen(self):
        self.host.close(); self.host=Engine(self.path)
        self.trace.append({'reopened':True})
    def open(self,w='W',p=None,c=None):
        ans=self.host.open_work(w,c or self.c,p or work_plan()); self.work_ids.append(w); return ans
    def intent(self,w,item):
        found=[e for e in self.host.ready(w) if e['item']==item]
        assert len(found)==1,(w,item,[e['item'] for e in self.host.ready(w)])
        return found[0]
    def ready(self,w): return {e['item'] for e in self.host.ready(w)}
    def view(self,w='W'): return self.host.view(w)
    def wake(self,w='W'): return len(self.host.effects(w,'decision-wake'))
    def admit(self,w,item,key=None,route=None,cd=None):
        e=self.intent(w,item); self.counter+=1
        a=self.host.admit(w,e['id'],route or e['body']['target'],key or f'K{self.counter}',cd or e['body']['contractDigest'])
        self.trace.append({'accepted':a['attemptId'],'work':w,'item':item})
        return a
    def event(self,w,data,key=None,consume=True):
        self.counter+=1; key=key or f'E{self.counter}'
        self.host.ingest(w,key,data)
        if consume:
            res=self.host.consume(w,key); self.trace.append({'event':key,'result':res['result']}); return res
        return key
    def start(self,w,a,**obs):
        return self.event(w,{'kind':'started','attemptId':a['attemptId'],'observed':observed(self.c,a['target']['instanceId'],**obs)})
    def result(self,a,*,native='completed',rev=1,drained=True,obs=None,**fields):
        return dict(kind='result',attemptId=a['attemptId'],resultRevision=rev,native=native,drained=drained,
                    observed=obs or observed(self.c,a['target']['instanceId']))|fields
    def artifact(self,a,aid,version,body,selfTests=None):
        return self.result(a,artifact={'artifact':aid,'version':version,'body':body,'sha256':body_hash(body),'selfTests':selfTests or []})
    def make_art(self,w,item,aid,version=1,body=None,selfTests=None):
        a=self.admit(w,item); self.start(w,a)
        self.event(w,self.artifact(a,aid,version,body or f'synthetic {aid} v{version}',selfTests))
        return a
    def gate_report(self,a,ref,verdict='PASS',cases=None):
        gate=dict(targetRef=ref,verdict=verdict,proof='independent fixture observation')
        if cases is not None: gate['cases']=cases
        return self.result(a,gate=gate)
    def gate(self,w,item,aid,verdict='PASS',cases=None):
        a=self.admit(w,item); self.start(w,a); v=self.view(w)['currentArtifacts'][aid]
        ref={k:v[k] for k in ('artifact','version','sha256')}
        self.event(w,self.gate_report(a,ref,verdict,cases))
        return a
    def test_cases(self,status2='PASS'):
        return [{'caseId':'T1','status':'PASS','execution':'fixture-independent-observation'},
                {'caseId':'T2','status':status2,**({'execution':'fixture-independent-observation'} if status2 in ('PASS','FAIL') else {})}]
    def deliver(self,w,item='final'):
        a=self.admit(w,item); self.start(w,a); self.event(w,self.result(a,proof='fixture delivery'))
        return a
    def change(self,w,new,qid='Q-change'):
        old={n['itemId']:n for n in self.host._get(w)['plan']['items']}
        affected=[n['itemId'] for n in new['items'] if n!=old.get(n['itemId'])]
        self.host.ask(w,qid,'lead','scope','synthetic scope revision',digest(new),affectedItems=affected)
        self.host.answer(w,qid,'fixture-user','fixture-user-input',new['revision']-1,'approve',True)
        self.host.revise_plan(w,new,qid)
    def evidence(self):
        return {'workViews':{w:self.view(w) for w in self.work_ids},'trace':self.trace,
                'events':[dict(r) for r in self.host.db.execute('SELECT work,id,hash,status,result FROM events ORDER BY rowid')],
                'evidence':[dict(r) for r in self.host.db.execute('SELECT * FROM evidence ORDER BY rowid')]}

@case('A01-1')
def route(h):
    h.open(p=work_plan('note'))
    assert h.c['members']['writer-a']['label']==h.c['members']['writer-b']['label']
    e=h.intent('W','author'); good=e['body']['target']; cd=e['body']['contractDigest']
    wrongs=[target(h.c,'writer-b'),good|{'profileId':'other'},good|{'profileRevision':'old'},
            good|{'targetModel':'wrong'},good|{'nativeSession':'old-session'}]
    for i,bad in enumerate(wrongs):
        rejects('ROUTE_MISMATCH',lambda: h.host.admit('W',e['id'],bad,f'bad{i}',cd))
    assert not h.view()['attempts']
    p=deepcopy(h.catalogue[good['profileId']]); p['models']=[]; h.host.set_profile(p)
    rejects('MODEL_NOT_PROVEN',lambda:h.host.admit('W',e['id'],good,'missing',cd))
    h.host.set_profile(h.catalogue[good['profileId']]); a=h.admit('W','author')
    h.start('W',a,model=None)
    v=h.view()['attempts'][a['attemptId']]
    assert v['target']['targetModel']=='fixture-model' and v['observed']['model'] is None and v['native']=='running'

@case('A01-2')
def dynamic_graph(h):
    p=work_plan('note',independent=False); p['items'].reverse()
    h.open('note',p); assert h.ready('note')=={'author'}
    h.open('module',work_plan('module',independent=False)); assert h.ready('module')=={'author'}
    p=work_plan('note',independent=False); p['items'][0]['depends']=[['final','done']]
    rejects('CYCLE',lambda:h.open('cycle',p))
    p=work_plan('note',independent=False); p['items'][0]['depends']=[['unknown','gates']]
    rejects('UNKNOWN_DEPENDENCY',lambda:h.open('unknown',p))
    p=work_plan('note',independent=False); p['items']=[x for x in p['items'] if x['itemId']!='r1']
    rejects('MISSING_OR_EXTRA_GATE',lambda:h.open('missing',p))
    p=work_plan('module',independent=False)
    next(n for n in p['items'] if n['itemId']=='r2')['owner']='review-a'
    rejects('REVIEW_NOT_INDEPENDENT',lambda:h.open('duplicate-reviewer',p))
    h.make_art('note','author','a')
    assert h.ready('note')=={'r1'}
    h.gate('note','r1','a'); h.deliver('note')
    h.make_art('module','author','a')
    assert h.ready('module')=={'r1','r2','tc'}

@case('A01-3')
def revision_receipt(h):
    h.open(p=work_plan('note',independent=False)); e=h.intent('W','author'); good=e['body']['target']; cd=e['body']['contractDigest']
    a=h.host.admit('W',e['id'],good,'K',cd)
    p=deepcopy(h.catalogue[good['profileId']]); p['revision']='r2'; h.host.set_profile(p)
    assert h.host.admit('W',e['id'],good,'K',cd)==a
    rejects('REQUEST_KEY_CONFLICT',lambda:h.host.admit('W',e['id'],good|{'nativeSession':'new'},'K',cd))
    h.open('W2',work_plan('note',independent=False)); e2=h.intent('W2','author')
    rejects('PROFILE_DRIFT_OR_UNAVAILABLE',lambda:h.host.admit('W2',e2['id'],e2['body']['target'],'K2',e2['body']['contractDigest']))
    assert len(h.view()['attempts'])==1 and not h.view('W2')['attempts']

@case('A02-1')
def contract_consistency(h):
    c=contract(allow=['read-input'],deny=['write-own']); r=render_contract(c)
    assert f'Digest: {digest(c)}' in r and 'Allowed: read-input' in r and 'Denied: write-own' in r
    h.open(p={'revision':1,'items':[node('read','reader','task',con=c)]})
    e=h.intent('W','read'); assert e['body']['contract']==c and e['body']['contractDigest']==digest(c)
    for err,bad in [('CONFLICTING_PERMISSIONS',contract(allow=['write-own'],deny=['write-own'])),
                    ('MISSING_CONTRACT_SOURCE',contract(source='')),
                    ('READ_CONTRACT_WRITE',contract(access='read',allow=['write-own']))]:
        rejects(err,lambda:h.open('bad'+err,{'revision':1,'items':[node('x','reader','task',con=bad)]}))
    assert not h.view()['attempts']

@case('A02-2')
def capability(h):
    p=deepcopy(h.catalogue['profile-reader']); p['trustedRead']=False; h.host.set_profile(p)
    con=contract('read',allow=['read-input'],deny=['write-own'])
    h.open(p={'revision':1,'items':[node('read','reader','task',con=con)]}); e=h.intent('W','read')
    rejects('TRUSTED_READ_UNPROVEN',lambda:h.host.admit('W',e['id'],e['body']['target'],'K',e['body']['contractDigest']))
    assert not h.view()['attempts'] and e['body']['contract']['access']=='read'
    p['trustedRead']=True; h.host.set_profile(p); h.admit('W','read')
    con=contract('read',allow=['unavailable-capability']); h.open('W2',{'revision':1,'items':[node('x','reader','task',con=con)]}); e=h.intent('W2','x')
    rejects('CAPABILITY_UNCONFIRMED',lambda:h.host.admit('W2',e['id'],e['body']['target'],'K2',e['body']['contractDigest']))
    assert not h.view('W2')['attempts']

@case('A02-3')
def intent_frozen(h):
    h.open(p=work_plan('note',independent=False)); e=h.intent('W','author')
    t=e['body']['target']; c=e['body']['contractDigest']
    bad=digest(e['body']['contract']|{'goal':'different goal'})
    rejects('CONTRACT_DIGEST_MISMATCH',lambda:h.host.admit('W',e['id'],t,'K',bad))
    a=h.host.admit('W',e['id'],t,'K',c)
    rejects('REQUEST_KEY_CONFLICT',lambda:h.host.admit('W',e['id'],t,'K',bad))
    assert h.host.admit('W',e['id'],t,'K',c)==a
    assert len(h.view()['attempts'])==1 and h.view()['attempts'][a['attemptId']]['contractDigest']==c

@case('A03-1')
def fast_path(h):
    h.open(p=work_plan('module',independent=False))
    a=h.admit('W','author'); h.start('W',a); before=h.view()
    h.event('W',{'kind':'activity','attemptId':a['attemptId']})
    after=h.view(); assert before['effects']==after['effects'] and before['progress']==after['progress']
    assert after['attempts'][a['attemptId']]['lastActivity']>before['attempts'][a['attemptId']]['lastActivity']
    h.event('W',h.artifact(a,'a',1,'ordinary module'))
    assert h.ready('W')=={'r1','r2','tc'} and h.wake()==0
    h.gate('W','r1','a'); assert h.ready('W')=={'r2','tc'}
    h.gate('W','r2','a'); assert h.ready('W')=={'tc'}
    h.gate('W','tc','a',cases=h.test_cases()); assert h.ready('W')=={'final'}
    h.deliver('W'); v=h.view()
    assert v['state']=='COMPLETED' and h.wake()==0 and len(h.host.effects('W','dispatch'))==5

@case('A03-2')
def gate_binding(h):
    p=work_plan('note',independent=False)
    next(n for n in p['items'] if n['itemId']=='r1')['owner']='writer-a'
    rejects('REVIEW_NOT_INDEPENDENT',lambda:h.open('self-review',p))
    p=work_plan('note',independent=False)
    next(n for n in p['items'] if n['itemId']=='final')['depends']=[['author','done']]
    rejects('BYPASS_GATE',lambda:h.open('bypass',p))
    h.open(p=work_plan('note',independent=False)); h.make_art('W','author','a'); assert h.ready('W')=={'r1'}
    e=h.intent('W','r1')
    rejects('ROUTE_MISMATCH',lambda:h.host.admit('W',e['id'],target(h.c,'writer-a'),'wrong',e['body']['contractDigest']))
    rejects('UNKNOWN_EFFECT',lambda:h.host.admit('W','forged',target(h.c,'lead'),'unapproved','x'))
    a=h.admit('W','r1'); h.start('W',a)
    ref=e['body']['gateRef']; bad=deepcopy(ref); bad['version']+=1
    rejects('GATE_TARGET_MISMATCH',lambda:h.event('W',h.gate_report(a,bad)))
    assert not h.view()['currentGates'] and 'final' not in h.ready('W')
    h.event('W',h.gate_report(a,ref))
    assert h.ready('W')=={'final'} and [g['gate'] for g in h.view()['currentGates']]==['semantic']
    assert h.wake()==0

@case('A04-1')
def duplicate(h):
    h.open(p=work_plan('note',independent=False)); a=h.admit('W','author'); h.start('W',a)
    p=h.artifact(a,'a',1,'same body')
    h.event('W',p,'E-result'); v=h.view()
    assert h.host.ingest('W','E-result',p)['duplicate']
    assert h.host.consume('W','E-result')['result']=='DONE'
    assert h.event('W',p,'another-notice')['result']=='duplicate-receipt'
    new=h.artifact(a,'a',1,'changed body')
    rejects('EVENT_KEY_CONFLICT',lambda:h.host.ingest('W','E-result',new))
    rejects('RESULT_REVISION_CONFLICT',lambda:h.event('W',new,'conflict-notice'))
    now=h.view()
    assert v['allArtifacts']==now['allArtifacts'] and v['effects']==now['effects']
    assert len(now['resultHistory'])==1 and len(now['allArtifacts']['a'])==1 and h.wake()==0

@case('A04-2')
def atomic_recovery(h):
    h.open(p=work_plan('note',independent=False)); a=h.admit('W','author'); h.start('W',a)
    p=h.artifact(a,'a',1,'atomic body'); key=h.event('W',p,'result',consume=False)
    old=h.view()
    try: h.host.consume('W',key,crash=True)
    except InjectedCrash: pass
    else: raise AssertionError('crash injection not activated')
    v=h.view()
    assert old['effects']==v['effects'] and not v['allArtifacts'] and v['pendingEvents']==1
    h.reopen(); v=h.view(); assert v['pendingEvents']==1 and not v['allArtifacts']
    assert h.host.consume('W',key)['result']=='DONE'
    assert h.ready('W')=={'r1'} and h.view()['pendingEvents']==0
    v=h.view(); h.host.consume('W',key); h.event('W',p,'alias')
    assert h.view()['effects']==v['effects'] and len(h.view()['allArtifacts']['a'])==1

@case('A04-3')
def unknown(h):
    h.open(p=work_plan('note',independent=False)); a=h.admit('W','author'); h.start('W',a)
    h.event('W',h.result(a,native='unknown',rev=2,drained=False))
    assert h.view()['attempts'][a['attemptId']]['native']=='unknown' and h.ready('W')==set()
    h.open('W2',work_plan('note',independent=False)); e=h.intent('W2','author')
    rejects('MEMBER_BUSY',lambda:h.host.admit('W2',e['id'],e['body']['target'],'other',e['body']['contractDigest']))
    p=h.artifact(a,'a',1,'reconciled body'); p['resultRevision']=3
    h.event('W',p,'resolved'); v=h.view()
    old=h.result(a,native='failed',rev=1)
    assert h.event('W',old,'late')['result']=='older-revision'
    assert h.view()['allArtifacts']==v['allArtifacts'] and h.view()['effects']==v['effects']
    rejects('UNKNOWN_ATTEMPT',lambda:h.event('W2',p,'alien'))
    assert not h.view('W2')['attempts'] and h.ready('W')=={'r1'}
    h.admit('W2','author')

@case('A05-1')
def gate_rework(h):
    h.open(p=work_plan('module',independent=False)); h.make_art('W','author','a')
    h.gate('W','r1','a','PASS'); h.gate('W','r2','a','FAIL')
    t=h.admit('W','tc'); h.start('W',t); oldref=deepcopy(h.view()['attempts'][t['attemptId']]['gateRef'])
    assert 'final' not in h.ready('W')
    rejects('REWORK_ORIGINAL_AUTHOR',lambda:h.host.rework('W','author','writer-b'))
    h.host.rework('W','author','writer-a'); assert not h.view()['currentArtifacts'] and h.ready('W')=={'author'}
    h.make_art('W','author','a',2)
    assert h.event('W',h.gate_report(t,oldref,cases=h.test_cases()))['result']=='stale-basis'
    v=h.view()
    assert len(v['allArtifacts']['a'])==2 and {g['verdict'] for g in v['allGates']}=={'PASS','FAIL'}
    assert not v['currentGates'] and h.ready('W')=={'r1','r2','tc'} and 'final' not in h.ready('W')

@case('A05-2')
def selective_invalidation(h):
    p=work_plan('note',independent=True)
    final=p['items'][-1]; final['depends'].append(['derived','gates'])
    p['items']+=[node('derived','product',deps=[('author','gates')],artifact='derived-a',artifact_type='note'),
                 node('r-derived','checker','review',[('derived','artifact')],artifact='derived-a',gate='semantic')]
    h.open(p=p); h.make_art('W','author','a'); h.gate('W','r1','a')
    h.make_art('W','other','b'); h.gate('W','r-other','b')
    h.make_art('W','derived','derived-a'); h.gate('W','r-derived','derived-a')
    before=h.view(); assert set(before['currentArtifacts'])=={'a','b','derived-a'} and h.ready('W')=={'final'}
    new=deepcopy(p); new['revision']=2
    next(n for n in new['items'] if n['itemId']=='author')['contract']['goal']='approved new goal'
    h.change('W',new); v=h.view()
    assert set(v['currentArtifacts'])=={'b'} and v['currentArtifacts']['b']==before['currentArtifacts']['b']
    assert v['allArtifacts']==before['allArtifacts'] and v['allGates']==before['allGates']
    assert {g['artifact'] for g in v['currentGates']}=={'b'} and h.ready('W')=={'author'}

@case('A05-3')
def current_gate(h):
    h.open(p=work_plan('module',independent=False)); h.make_art('W','author','a')
    h.gate('W','r1','a'); h.gate('W','r2','a'); assert h.ready('W')=={'tc'}
    h.gate('W','tc','a',cases=h.test_cases())
    assert h.ready('W')=={'final'} and len(h.view()['currentGates'])==3
    h.deliver('W'); assert h.view()['state']=='COMPLETED'

@case('A06-1')
def separate_work(h):
    h.open('A',work_plan('note',independent=False)); a=h.admit('A','author'); h.start('A',a)
    h.event('A',h.result(a)); v=h.view('A')
    assert v['state']=='BLOCKED' and v['attempts'][a['attemptId']]['native']=='completed'
    assert not v['currentArtifacts'] and not v['pendingEvents']
    h.open('B',work_plan('note',independent=False)); h.make_art('B','author','a'); h.gate('B','r1','a'); h.deliver('B')
    assert h.view('A')==v and h.view('B')['state']=='COMPLETED' and h.view('A')['stats']['reviewPass']==0

@case('A06-2')
def stats(h):
    h.open(p=work_plan('module',independent=False)); h.make_art('W','author','a',selfTests=['T1','T2','T1'])
    h.gate('W','r1','a'); h.gate('W','r2','a'); v=h.view()
    assert v['stats']=={'reviewPass':2,'authorSelfTests':2,'independent':{'PASS':0,'FAIL':0,'BLOCKED':0,'NOT_EXECUTED':2}}
    a=h.admit('W','tc'); h.start('W',a); ref=h.view()['attempts'][a['attemptId']]['gateRef']
    data=h.test_cases('NOT_EXECUTED'); data.append(deepcopy(data[0]))
    rejects('TEST_VERDICT_MISMATCH',lambda:h.event('W',h.gate_report(a,ref,'PASS',data)))
    h.event('W',h.gate_report(a,ref,'BLOCKED',data))
    v=h.view()
    assert v['stats']=={'reviewPass':2,'authorSelfTests':2,'independent':{'PASS':1,'FAIL':0,'BLOCKED':0,'NOT_EXECUTED':1}}
    assert v['attempts'][a['attemptId']]['native']=='completed' and v['state']=='BLOCKED' and 'final' not in h.ready('W')

@case('A06-3')
def timeline(h):
    p={'revision':1,'items':[node('item','writer-a','task',title='Original title')]}
    h.open(p=p); a=h.deliver('W','item')
    new=deepcopy(p); new['revision']=2; new['items'][0]['title']='Current task title'; new['items'][0]['contract']['goal']='new approved task'
    h.change('W',new); b=h.deliver('W','item')
    v=h.view(); assert v['items']['item']['title']=='Current task title' and v['items']['item']['attemptId']==b['attemptId']
    assert v['attempts'][a['attemptId']]['title']=='Original title' and v['attempts'][b['attemptId']]['title']=='Current task title'
    assert v['attempts'][a['attemptId']]['target']['instanceId']==v['attempts'][b['attemptId']]['target']['instanceId']

def meta(body,ns='1700000000000000001',**more):
    return dict(sha256=body_hash(body),summaryLength=len(body),mtimeNs=ns,source='fixture',
                targetRef='artifact-a@1',observedModel=None)|more

@case('A07-1')
def exact_fields(h):
    h.open(p=work_plan('note',independent=False)); body='列表😀é'
    x=h.host.put_evidence('W','e1',body,meta(body)); y=h.host.put_evidence('W','e2',body,meta(body,ns='1700000000000000002'))
    assert x['metadata']['summaryLength']==5 and x['metadata']['mtimeNs']=='1700000000000000001' and x['hash']!=y['hash']
    for ns in (1700000000000000001,1.7e18,'01','1e9'):
        rejects('EXACT_NANOSECONDS_REQUIRED',lambda:h.host.put_evidence('W','bad',body,meta(body,ns=ns)))
    rejects('EVIDENCE_DIGEST_OR_LENGTH',lambda:h.host.put_evidence('W','bad',body,meta(body,summaryLength=4)))
    rejects('EVIDENCE_DIGEST_OR_LENGTH',lambda:h.host.put_evidence('W','bad',body,meta(body,sha256='bad')))
    h.reopen()
    raws=[dict(r) for r in h.host.db.execute('SELECT * FROM evidence')]
    assert len(raws)==2 and '1700000000000000001' in raws[0]['body'] and '1700000000000000002' in raws[1]['body']

@case('A07-2')
def immutable(h):
    h.open(p=work_plan('note',independent=False)); body='frozen evidence'
    x=h.host.put_evidence('W','id',body,meta(body))
    assert h.host.put_evidence('W','id',body,meta(body))['duplicate']
    rejects('EVIDENCE_IMMUTABLE',lambda:h.host.put_evidence('W','id','changed',meta('changed')))
    rejects('EVIDENCE_IMMUTABLE',lambda:h.host.put_evidence('W','id',body,meta(body,targetRef='artifact-a@2')))
    assert dict(h.host.db.execute('SELECT * FROM evidence').fetchone())['hash']==x['hash']
    assert h.host.db.execute('SELECT COUNT(*) FROM evidence').fetchone()[0]==1

@case('A07-3')
def no_claim(h):
    h.open(p=work_plan('note',independent=False)); a=h.admit('W','author')
    rejects('OBSERVATION_ROUTE_MISMATCH',lambda:h.event('W',{'kind':'started','attemptId':a['attemptId'],'observed':observed(h.c,'writer-b')}))
    h.start('W',a,model=None)
    v=h.view(); assert v['layer']=='FIXTURE_ONLY' and v['attempts'][a['attemptId']]['observed']['model'] is None
    rejects('EVIDENCE_SOURCE_REQUIRED',lambda:h.host.put_evidence('W','bad','test',meta('test',source='real-provider-claimed')))
    h.host.put_evidence('W','sample','test',meta('test'))
    assert h.view()['attempts'][a['attemptId']]['observed']['source']=='fixture-host-observation'

@case('A08-1')
def decision(h):
    h.open(p=work_plan('note',independent=False,decision=True)); assert h.ready('W')==set()
    rejects('QUESTION_AUTHORITY',lambda:h.host.ask('W','Q1','writer-a','detail','question'))
    q=h.host.ask('W','Q1','product','detail','Which format?')
    assert h.host.ask('W','Q1','product','detail','Which format?')==q and h.wake()==1
    for actor,source,rev,err in [('lead','fixture-user-input',1,'USER_AUTHORITY_REQUIRED'),('fixture-user','notification',1,'USER_AUTHORITY_REQUIRED'),('fixture-user','fixture-user-input',0,'DECISION_REVISION')]:
        rejects(err,lambda:h.host.answer('W','Q1',actor,source,rev,'paper'))
    a=h.host.answer('W','Q1','fixture-user','fixture-user-input',1,'paper')
    assert h.host.answer('W','Q1','fixture-user','fixture-user-input',1,'paper')==a
    rejects('DECISION_CONFLICT',lambda:h.host.answer('W','Q1','fixture-user','fixture-user-input',1,'different'))
    assert h.ready('W')=={'author'} and h.view()['decisions']['Q1']==a and h.wake()==1

@case('A08-2')
def scoped_change(h):
    p=work_plan('note',independent=True,decision=True); h.open(p=p)
    assert h.ready('W')=={'other'}; h.make_art('W','other','b'); h.gate('W','r-other','b')
    saved=h.view()['currentArtifacts']['b']
    h.host.ask('W','Q1','product','detail','Which format?')
    h.host.answer('W','Q1','fixture-user','fixture-user-input',1,'paper')
    new=deepcopy(p); new['revision']=2; new['items'][0]['contract']['goal']='expanded agreed goal'
    rejects('SCOPE_APPROVAL_REQUIRED',lambda:h.host.revise_plan('W',new,'Q1'))
    h.host.ask('W','Q2','lead','scope','Approve expanded scope?',digest(new),affectedItems=['author'])
    rejects('SCOPE_APPROVAL_REQUIRED',lambda:h.host.answer('W','Q2','fixture-user','fixture-user-input',1,'approve'))
    h.host.answer('W','Q2','fixture-user','fixture-user-input',1,'approve',True)
    wrong=deepcopy(new); wrong['items'][0]['contract']['goal']='other scope'
    rejects('SCOPE_APPROVAL_REQUIRED',lambda:h.host.revise_plan('W',wrong,'Q2'))
    h.host.revise_plan('W',new,'Q2')
    v=h.view(); assert v['planRevision']==2 and v['currentArtifacts']['b']==saved and h.ready('W')=={'author'}
    assert {g['artifact'] for g in v['currentGates']}=={'b'}

@case('A08-3')
def config_revision(h):
    p=work_plan('note',independent=False); h.open(p=p)
    a=h.host.propose_config('team-one','P1',1,{'member':'writer-a','sop':'method-v2'},'fixture-retro','lead')
    b=h.host.propose_config('team-one','P2',1,{'member':'writer-a','sop':'other'},'fixture-retro','lead')
    assert a['data']['diff']=={'before':'method-v1','after':'method-v2'} and b['status']=='pending'
    assert h.host.latest_config('team-one')['revision']==1
    rejects('USER_AUTHORITY_REQUIRED',lambda:h.host.approve_config('team-one','P1','lead'))
    new=h.host.approve_config('team-one','P1','fixture-user')
    assert new['revision']==2 and new['members']['writer-a']['sop']=='method-v2'
    assert h.host.approve_config('team-one','P1','fixture-user')==new
    rejects('CONFIG_BASE_STALE',lambda:h.host.approve_config('team-one','P2','fixture-user'))
    assert h.host._get('W')['config']['revision']==1 and h.host._get('W')['config']['members']['writer-a']['sop']=='method-v1'
    h.open('W2',p,new); assert h.view('W2')['configRevision']==2
