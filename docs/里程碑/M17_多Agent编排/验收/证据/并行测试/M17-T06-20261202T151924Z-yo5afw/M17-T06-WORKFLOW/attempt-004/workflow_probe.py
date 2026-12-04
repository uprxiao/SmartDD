#!/usr/bin/env python3
"""M17 E07 research candidate: local Git, SQLite, unittest, deterministic offline subprocesses.
No actual model, network, production M17 engines, credentials, publishing, or user files."""
import argparse
import hashlib
import importlib
import json
import os
import platform
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
import traceback
import unittest
from contextlib import contextmanager
from pathlib import Path

SHA=lambda b: hashlib.sha256(b).hexdigest()
def canonical(v): return json.dumps(v,sort_keys=True,ensure_ascii=False,separators=(',',':'))
def digest(v): return SHA(canonical(v).encode())
def now(): return time.time_ns()
def jsonwrite(p,v): Path(p).write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
def jsonline(p,v):
    with open(p,'a') as f: f.write(canonical(v)+'\n')
def require(cond,msg):
    if not cond: raise AssertionError(msg)
def check_path(p,root):
    p=Path(p).resolve();root=Path(root).resolve()
    require(p.is_relative_to(root),'outside private fixture')
    return p
def command(env,cwd,argv,log,allowed=(0,),timeout=25):
    p=subprocess.Popen([str(x) for x in argv],cwd=cwd,env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,start_new_session=True)
    try: out,err=p.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        p.terminate()
        try: out,err=p.communicate(timeout=3)
        except subprocess.TimeoutExpired: p.kill();out,err=p.communicate(timeout=3)
        raise RuntimeError('bounded fixture command timed out (own Popen stopped)')
    item=dict(argv=list(map(str,argv)),cwd=str(cwd),pid=p.pid,exit=p.returncode,stdout=out.decode('utf8','replace'),stderr=err.decode('utf8','replace'))
    jsonline(log,item)
    require(p.returncode in allowed,'unexpected exit '+canonical(item))
    return item

SCHEMA="""
PRAGMA foreign_keys=ON;
CREATE TABLE runs(id TEXT PRIMARY KEY,kind TEXT NOT NULL,baseline TEXT NOT NULL,spec TEXT NOT NULL,spec_hash TEXT NOT NULL,definition_hash TEXT NOT NULL,plan_state TEXT NOT NULL DEFAULT 'draft',state TEXT NOT NULL DEFAULT 'planning',plan_revision INTEGER NOT NULL DEFAULT 1,plan_json TEXT NOT NULL,plan_hash TEXT NOT NULL,gate_policy TEXT NOT NULL,resource_limit INTEGER NOT NULL,refwork_limit INTEGER NOT NULL);
CREATE TABLE stages(run TEXT REFERENCES runs(id), ordinal INTEGER, name TEXT, payload TEXT, payload_hash TEXT, PRIMARY KEY(run,ordinal));
CREATE TABLE decisions(key TEXT PRIMARY KEY,run TEXT REFERENCES runs(id),revision INTEGER,kind TEXT,body_hash TEXT,origin TEXT,created_ns INTEGER);
CREATE TABLE tickets(run TEXT REFERENCES runs(id),id TEXT,scope TEXT,deps TEXT,member TEXT,role TEXT,current_attempt INTEGER DEFAULT 0,accepted TEXT,state TEXT NOT NULL DEFAULT 'queued', PRIMARY KEY(run,id));
CREATE TABLE attempts(op TEXT PRIMARY KEY,run TEXT,id TEXT,n INTEGER,revision INTEGER,base TEXT,deps_json TEXT,path TEXT,branch TEXT,member TEXT,status TEXT,worker_pid INTEGER, FOREIGN KEY(run,id) REFERENCES tickets(run,id), UNIQUE(run,id,n));
CREATE TABLE receipts(op TEXT PRIMARY KEY REFERENCES attempts(op),body TEXT,body_hash TEXT,host_pid INTEGER);
CREATE TABLE artifacts(op TEXT PRIMARY KEY REFERENCES attempts(op),sha TEXT,current INTEGER NOT NULL);
CREATE TABLE integrations(run TEXT REFERENCES runs(id),version INTEGER,sha TEXT,path TEXT,branch TEXT,current INTEGER, PRIMARY KEY(run,version));
CREATE UNIQUE INDEX one_current_integration ON integrations(run) WHERE current=1;
CREATE TABLE evidence(id TEXT PRIMARY KEY,run TEXT REFERENCES runs(id),version INTEGER,sha TEXT,spec_hash TEXT,kind TEXT,slot TEXT,origin TEXT,attempt TEXT,command TEXT,exit_code INTEGER NOT NULL,executed TEXT,success INTEGER,stdout_hash TEXT,stderr_hash TEXT,pid INTEGER,valid INTEGER DEFAULT 1, FOREIGN KEY(run,version) REFERENCES integrations(run,version));
CREATE TABLE gates(run TEXT REFERENCES runs(id),version INTEGER,status TEXT,reason TEXT,formal_status TEXT, PRIMARY KEY(run,version));
CREATE TABLE findings(id TEXT PRIMARY KEY,facts TEXT,limitation TEXT);
CREATE TABLE events(seq INTEGER PRIMARY KEY AUTOINCREMENT,ts INTEGER,host_pid INTEGER,run TEXT,kind TEXT,data TEXT);
"""

def dbopen(path):
    c=sqlite3.connect(path,timeout=5,isolation_level=None);c.row_factory=sqlite3.Row;c.execute('PRAGMA foreign_keys=ON');return c
@contextmanager
def tx(c):
    c.execute('BEGIN IMMEDIATE')
    try:yield
    except BaseException:c.execute('ROLLBACK');raise
    else:c.execute('COMMIT')
def rows(c,q,p=()):return [dict(r) for r in c.execute(q,p)]
def one(c,q,p=()):
    r=c.execute(q,p).fetchone()
    require(r is not None,'missing record: '+q)
    return dict(r)
def event(c,run,k,d):c.execute('INSERT INTO events(ts,host_pid,run,kind,data) VALUES(?,?,?,?,?)',(now(),os.getpid(),run,k,canonical(d)))
def finding(c,id,facts,limitation):
    c.execute('INSERT INTO findings VALUES(?,?,?)',(id,canonical(facts),limitation))
    print(id,canonical(facts),flush=True)

def ticket(id,file,deps=()):
    return dict(id=id,name='Implement '+file,target=file,output='committed source',role='developer',member='worker-'+id,workspace='isolated-git',access='write',deps=list(deps))
PLANS={'single':[ticket('S','formatting.py')], 'multi':[ticket('A','discount.py'),ticket('B','tax.py'),ticket('C','summary.py',['A'])], 'unknown':[ticket('U','other.py')], 'conflict':[ticket('X','conflict.py'),ticket('Y','conflict.py')]}
SPECS={'single':{'requirement':'Normalize a customer name by trimming, collapsing whitespace and title-casing.', 'tests':['normalize_words','normalize_blank']},'multi':{'requirement':'Loyal discount=10%; total after discount uses discount rate; tax at 5%; guest discount=0.', 'tests':['loyal_rate','guest_rate','tax_5_percent','loyal_summary','guest_summary']},'unknown':{'requirement':'A non-delivery retry-recovery negative fixture.', 'tests':['normalize_words']},'conflict':{'requirement':'Negative fixture: independent incompatible edits on one source path must block integration.', 'tests':['normalize_words']}}
def validate_plan(plan):
    ids=[t['id'] for t in plan]
    require(1<=len(ids)<=4 and len(ids)==len(set(ids)),'empty/duplicate/excess plan')
    for t in plan:
        require(set(t)==set(ticket('X','tmp.py')),'incomplete ticket')
        require(t['role']=='developer' and t['member'].startswith('worker-') and t['access']=='write' and t['workspace']=='isolated-git','preflight invalid member/permission/workspace')
        require(Path(t['target']).name==t['target'] and t['target'].endswith('.py'),'outside ticket scope')
        require(len(set(t['deps']))==len(t['deps']) and set(t['deps'])<=set(ids) and t['id'] not in t['deps'],'dangling/self/duplicate dependency')
    graph={t['id']:t['deps'] for t in plan}
    def visit(x,visiting,visited):
        require(x not in visiting,'dependency cycle')
        if x not in visited:
            visiting.add(x)
            for y in graph[x]:visit(y,visiting,visited)
            visiting.remove(x);visited.add(x)
    done=set()
    for x in ids:visit(x,set(),done)
    return graph

class Host:
    def __init__(self,runtime,out):
        self.runtime=Path(runtime).resolve();self.out=Path(out).resolve();self.repo=self.runtime/'user-project';self.wts=self.runtime/'worktrees'
        self.log=self.out/'commands.jsonl';self.db=self.runtime/'workflow.sqlite'
        self.env={'PATH':os.environ.get('PATH','/usr/bin:/bin'),'HOME':str(self.runtime/'git-home'),'TMPDIR':str(self.runtime/'tmp')+'/',
                  'LANG':'C','LC_ALL':'C','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','GIT_OPTIONAL_LOCKS':'0',
                  'GIT_TERMINAL_PROMPT':'0','GIT_AUTHOR_NAME':'M17 fixture','GIT_AUTHOR_EMAIL':'fixture@invalid','GIT_COMMITTER_NAME':'M17 fixture','GIT_COMMITTER_EMAIL':'fixture@invalid',
                  'GIT_AUTHOR_DATE':'2026-12-02T00:00:00Z','GIT_COMMITTER_DATE':'2026-12-02T00:00:00Z','PYTHONDONTWRITEBYTECODE':'1'}
        self.c=dbopen(self.db)
    def git(self,cwd,*args,allowed=(0,)):return command(self.env,cwd,['git',*args],self.log,allowed)['stdout'].strip()
    def head(self,cwd):return self.git(cwd,'rev-parse','HEAD')
    def dirty(self,cwd):
        return self.git(cwd,'status','--porcelain=v1','--untracked-files=all')
    def snapshot_user(self):
        return dict(head=self.head(self.repo),branch=self.git(self.repo,'branch','--show-current'),status=self.dirty(self.repo),staged=self.git(self.repo,'diff','--cached','--binary'),unstaged=self.git(self.repo,'diff','--binary'),index_sha=SHA((self.repo/'.git/index').read_bytes()),untracked_sha=SHA((self.repo/'user-untracked.txt').read_bytes()),tracked_sha=SHA((self.repo/'user-notes.txt').read_bytes()))
    def stage(self,run,n,name,payload):
        self.c.execute('INSERT INTO stages VALUES(?,?,?,?,?)',(run,n,name,canonical(payload),digest(payload)));event(self.c,run,'stage-'+name,{'hash':digest(payload)})
    def prepare_run(self,run,base):
        spec=dict(SPECS[run],validator_source_sha=SHA(Path(__file__).read_bytes()));plan=PLANS[run];definition=['alignment','research','architecture','design-review','spec-breakdown','preflight-confirm','development-group','integration','independent-test','engineering-review','requirement-review','quality-gate','delivery-retrospective']
        validate_plan(plan)
        with tx(self.c):
            self.c.execute('INSERT INTO runs(id,kind,baseline,spec,spec_hash,definition_hash,plan_json,plan_hash,gate_policy,resource_limit,refwork_limit) VALUES(?,?,?,?,?,?,?,?,?,?,?)',(run,run,base,canonical(spec),digest(spec),digest(definition),canonical(plan),digest(plan),'fixture-only; formal-model-independence-unproved',2,1))
            # Fixed, separately identified candidate-stage fixtures, not autonomous discovery or user approval.
            self.stage(run,1,'alignment',{'requirement':spec['requirement'],'origin':'simulated requester fixture'})
            self.stage(run,2,'research',{'choice':'python standard library, no external dependencies','python':sys.version.split()[0]})
            self.stage(run,3,'architecture',{'allowed_files':[t['target'] for t in plan],'dependency_graph':validate_plan(plan),'base':base})
            self.stage(run,4,'design-review',{'decision':'fixture-design-review accepts','source':'fixed separate reviewer fixture, not model'})
            self.stage(run,5,'spec-breakdown',{'spec_hash':digest(spec),'plan_hash':digest(plan)})
    def confirm(self,run,plan,key):
        rr=one(self.c,'SELECT * FROM runs WHERE id=?',(run,))
        validate_plan(plan);body=digest({'revision':rr['plan_revision'],'plan':plan,'run':run})
        with tx(self.c):
            existing=self.c.execute('SELECT * FROM decisions WHERE key=?',(key,)).fetchone()
            if existing:
                require(existing['body_hash']==body and existing['run']==run,'decision replay mismatch');return 'duplicate'
            require(rr['plan_state']=='draft' and digest(plan)==rr['plan_hash'],'frozen plan changed or confirmed')
            self.c.execute('INSERT INTO decisions VALUES(?,?,?,?,?,?,?)',(key,run,rr['plan_revision'],'plan-confirm',body,'simulated human decision fixture',now()))
            for t in plan:self.c.execute('INSERT INTO tickets(run,id,scope,deps,member,role) VALUES(?,?,?,?,?,?)',(run,t['id'],t['target'],canonical(t['deps']),t['member'],t['role']))
            self.c.execute("UPDATE runs SET plan_state='sealed',state='running' WHERE id=?",(run,))
            self.stage(run,6,'preflight-confirm',{'decision_key':key,'plan':plan,'revision':1,'simulated_authority':True})
        return 'accepted'
    def fail_guard(self,fn):
        try:fn()
        except AssertionError as e:return str(e)
        raise AssertionError('negative guard unexpectedly succeeded')
    def approve_and_prepare(self,run,id):
        rr=one(self.c,'SELECT * FROM runs WHERE id=?',(run,))
        require(rr['plan_state']=='sealed' and rr['state']=='running','plan unconfirmed or run not dispatchable')
        t=one(self.c,'SELECT * FROM tickets WHERE run=? AND id=?',(run,id))
        require(t['state'] in ('queued','needs-rework'),'ticket not dispatchable')
        n=t['current_attempt']+1
        require(n<=1+rr['refwork_limit'],'attempt bound')
        active=one(self.c,"SELECT count(*) AS n FROM attempts WHERE run=? AND status IN ('registered','dispatched','unknown')",(run,))['n']
        require(active<rr['resource_limit'],'resource cap')
        deps={}
        for dep in json.loads(t['deps']):
            d=one(self.c,'SELECT * FROM tickets WHERE run=? AND id=?',(run,dep))
            require(d['state']=='accepted' and d['accepted'],'dependency not accepted')
            deps[dep]=d['accepted']
        base=rr['baseline']
        if len(deps)==1:base=next(iter(deps.values()))
        require(len(deps)<=1,'candidate exercise only single-parent dependencies')
        # Durable operation/admission registered before Git/worker start.
        op=f'{run}:{id}:a{n}';path=self.wts/f'{run}-{id}-a{n}';branch=f'm17-fixture/{run}/{id}/a{n}'
        with tx(self.c):
            self.c.execute('INSERT INTO attempts(op,run,id,n,revision,base,deps_json,path,branch,member,status) VALUES(?,?,?,?,?,?,?,?,?,?,?)',(op,run,id,n,rr['plan_revision'],base,canonical(deps),str(path),branch,t['member'],'registered'))
            self.c.execute('UPDATE tickets SET current_attempt=?,state=? WHERE run=? AND id=?',(n,'running',run,id))
            event(self.c,run,'attempt-register',{'op':op,'base':base,'deps':deps})
        self.git(self.repo,'worktree','add','-b',branch,str(path),base)
        require(self.head(path)==base,'wrong worker baseline')
        for sha in deps.values():self.git(path,'merge-base','--is-ancestor',sha,base)
        return one(self.c,'SELECT * FROM attempts WHERE op=?',(op,))
    def begin_worker(self,a,barrier=None):
        ready=self.runtime/(a['op'].replace(':','-')+'.ready') if barrier else ''
        argv=[sys.executable,'-B',__file__,'--worker',a['op'],'--runtime',str(self.runtime),'--out',str(self.out),'--cwd',a['path']]
        if barrier:argv+=['--barrier',str(barrier),'--ready',str(ready)]
        p=subprocess.Popen(argv,cwd=a['path'],env=self.env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,start_new_session=True)
        with tx(self.c):
            self.c.execute("UPDATE attempts SET status='dispatched',worker_pid=? WHERE op=? AND status='registered'",(p.pid,a['op']))
            event(self.c,a['run'],'dispatch',{'op':a['op'],'pid':p.pid,'parent_pid':os.getpid()})
        return p,ready,argv
    def finish_worker(self,a,p,argv,record=True):
        try:o,e=p.communicate(timeout=18)
        except subprocess.TimeoutExpired:
            p.terminate()
            try:o,e=p.communicate(timeout=3)
            except subprocess.TimeoutExpired:p.kill();o,e=p.communicate(timeout=3)
            raise
        output=o.decode('utf8','replace');err=e.decode('utf8','replace')
        cmd=dict(argv=argv,pid=p.pid,exit=p.returncode,stdout=output,stderr=err,cwd=a['path'],record_receipt=record)
        jsonline(self.log,cmd)
        require(p.returncode==0,'worker process failed')
        if not record:return {'process_exit_observed_in_fixture':p.returncode,'receipt_deliberately_not_persisted':True}
        result=json.loads(output);commit=self.head(a['path'])
        require(result['op']==a['op'] and result['commit']==commit,'worker commit missing/mismatch')
        require(self.git(a['path'],'rev-parse',commit+'^')==a['base'],'worker changed wrong baseline')
        scope=one(self.c,'SELECT scope FROM tickets WHERE run=? AND id=?',(a['run'],a['id']))['scope']
        paths=self.git(a['path'],'diff','--name-only',a['base'],commit).splitlines()
        require(paths==[scope] and not self.dirty(a['path']),'worker scope/checkout not verified')
        body=dict(op=a['op'],run=a['run'],revision=a['revision'],plan_hash=one(self.c,'SELECT plan_hash FROM runs WHERE id=?',(a['run'],))['plan_hash'],base=a['base'],commit=commit,paths=paths,pid=p.pid,exit=p.returncode,stdout_sha=SHA(o),stderr_sha=SHA(e),worktree=a['path'],worker_self_report_is_not_evidence=True)
        self.save_receipt(a['op'],body)
        return body
    def save_receipt(self,op,body):
        with tx(self.c):
            old=self.c.execute('SELECT * FROM receipts WHERE op=?',(op,)).fetchone()
            if old:
                require(old['body_hash']==digest(body),'receipt replay mismatch');return 'duplicate'
            a=one(self.c,'SELECT * FROM attempts WHERE op=?',(op,))
            require(a['status']=='dispatched' and body['op']==op and body['revision']==a['revision'] and body['base']==a['base'] and body['pid']==a['worker_pid'],'mismatched operation receipt')
            self.c.execute('INSERT INTO receipts VALUES(?,?,?,?)',(op,canonical(body),digest(body),os.getpid()))
            event(self.c,a['run'],'host-receipt-persisted',{'op':op,'hash':digest(body),'sha':body['commit']})
        return 'recorded'
    def settle(self,op):
        a=one(self.c,'SELECT * FROM attempts WHERE op=?',(op,));r=one(self.c,'SELECT * FROM receipts WHERE op=?',(op,));body=json.loads(r['body'])
        require(r['body_hash']==digest(body),'receipt digest mismatch')
        t=one(self.c,'SELECT * FROM tickets WHERE run=? AND id=?',(a['run'],a['id']))
        if a['status']=='finished':return 'duplicate'
        require(a['status']=='dispatched' and t['current_attempt']==a['n'] and body['exit']==0 and self.head(a['path'])==body['commit'],'obsolete or unverifiable receipt')
        with tx(self.c):
            self.c.execute("UPDATE attempts SET status='finished' WHERE op=?",(op,))
            self.c.execute('INSERT INTO artifacts VALUES(?,?,1)',(op,body['commit']))
            self.c.execute("UPDATE tickets SET state='accepted',accepted=? WHERE run=? AND id=?",(body['commit'],a['run'],a['id']))
            event(self.c,a['run'],'artifact-accepted',{'op':op,'commit':body['commit']})
        return 'accepted'
    def worker(self,run,id):
        a=self.approve_and_prepare(run,id);p,_,argv=self.begin_worker(a);rec=self.finish_worker(a,p,argv);self.settle(a['op']);return rec
    def integrate(self,run):
        rr=one(self.c,'SELECT * FROM runs WHERE id=?',(run,));ts=rows(self.c,'SELECT * FROM tickets WHERE run=? ORDER BY id',(run,))
        require(rr['plan_state']=='sealed' and ts and all(t['state']=='accepted' and t['accepted'] for t in ts),'group incomplete')
        version=one(self.c,'SELECT coalesce(max(version),0)+1 n FROM integrations WHERE run=?',(run,))['n']
        branch=f'm17-fixture/{run}/integration/v{version}';path=self.wts/f'{run}-integration-v{version}'
        self.git(self.repo,'worktree','add','-b',branch,str(path),rr['baseline'])
        for t in ts:self.git(path,'merge','--no-ff','--no-edit',t['accepted'])
        require(not self.dirty(path),'integration directory unexpectedly modified')
        sha=self.head(path)
        for t in ts:self.git(path,'merge-base','--is-ancestor',t['accepted'],sha)
        with tx(self.c):
            self.c.execute('UPDATE integrations SET current=0 WHERE run=?',(run,))
            self.c.execute('INSERT INTO integrations VALUES(?,?,?,?,?,1)',(run,version,sha,str(path),branch))
            event(self.c,run,'integration-frozen',{'version':version,'sha':sha,'members':[(t['id'],t['accepted']) for t in ts]})
        return one(self.c,'SELECT * FROM integrations WHERE run=? AND version=?',(run,version))
    def gather_evidence(self,integ,slot):
        rr=one(self.c,'SELECT * FROM runs WHERE id=?',(integ['run'],));version=integ['version'];run=integ['run'];sha=integ['sha']
        path=self.wts/f'{run}-validation-v{version}-{slot}'
        self.git(self.repo,'worktree','add','--detach',str(path),sha)
        require(self.head(path)==sha and not self.dirty(path),'wrong validation checkout')
        argv=[sys.executable,'-B',__file__,'--validator',slot,'--cwd',str(path),'--kind',rr['kind']]
        r=command(self.env,path,argv,self.log,(0,1));parsed=json.loads(r['stdout'])
        require(self.head(path)==sha and not self.dirty(path),'validator altered target')
        require(parsed['slot']==slot,'validator identity mismatch')
        expect=json.loads(rr['spec'])['tests'] if slot=='test' else (['compile_and_scope'] if slot=='engineering' else ['requirement-contract'])
        complete=set(parsed['executed'])==set(expect) and len(parsed['executed'])==len(expect)
        success=bool(complete and r['exit']==0 and parsed['success'])
        eid=f'{run}:v{version}:{slot}'
        with tx(self.c):
            self.c.execute('INSERT INTO evidence VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)',(eid,run,version,sha,rr['spec_hash'],'actual-unittest' if slot=='test' else 'fixture-review-process',slot,'host_child',eid,canonical(argv),r['exit'],canonical(parsed['executed']),int(success),SHA(r['stdout'].encode()),SHA(r['stderr'].encode()),r['pid']))
            event(self.c,run,'evidence',{'id':eid,'version':sha,'stdout_sha':SHA(r['stdout'].encode()),'complete':complete,'result':success,'pid':r['pid']})
        return dict(id=eid,version=sha,complete=complete,exit=r['exit'],success=success,executed=parsed['executed'],failures=parsed.get('failures',[]),pid=r['pid'])
    def gate_eval(self,run,allow_fixture=True):
        rr=one(self.c,'SELECT * FROM runs WHERE id=?',(run,));iv=one(self.c,'SELECT * FROM integrations WHERE run=? AND current=1',(run,))
        require(json.loads(rr['spec'])['validator_source_sha']==SHA(Path(__file__).read_bytes()),'frozen validator contract changed')
        records=rows(self.c,'SELECT * FROM evidence WHERE run=? AND version=? AND valid=1',(run,iv['version']))
        # Gate re-reads host-owned command provenance from durable raw output instead of trusting row status.
        raw_commands=[json.loads(line) for line in self.log.read_text().splitlines() if line]
        slot_map,excluded,reasons={},[],[]
        for e in records:
            slot=e['slot']
            if e['origin']!='host_child' or e['sha']!=iv['sha'] or e['spec_hash']!=rr['spec_hash'] or slot not in ('test','engineering','requirements'):
                excluded.append({'id':e['id'],'reason':'untrusted origin or wrong target'});continue
            expected_cwd=str(self.wts/f"{run}-validation-v{iv['version']}-{slot}")
            try: matches=[x for x in raw_commands if x['pid']==e['pid'] and canonical(x['argv'])==e['command'] and x['cwd']==expected_cwd and x['exit']==e['exit_code'] and SHA(x['stdout'].encode())==e['stdout_hash'] and SHA(x['stderr'].encode())==e['stderr_hash']]
            except (KeyError,TypeError): matches=[]
            if len(matches)!=1:
                excluded.append({'id':e['id'],'reason':'no exact original host command receipt/hash'});continue
            try: parsed=json.loads(matches[0]['stdout'])
            except ValueError:
                excluded.append({'id':e['id'],'reason':'unparseable command output'});continue
            expected=json.loads(rr['spec'])['tests'] if slot=='test' else (['compile_and_scope'] if slot=='engineering' else ['requirement-contract'])
            complete=set(parsed.get('executed',[]))==set(expected) and len(parsed.get('executed',[]))==len(expected) and parsed.get('testsRun')==len(expected)
            actual_success=bool(complete and matches[0]['exit']==0 and parsed.get('success') and parsed.get('slot')==slot and parsed.get('pid')==e['pid'])
            if canonical(parsed.get('executed'))!=e['executed'] or bool(e['success'])!=actual_success:
                excluded.append({'id':e['id'],'reason':'raw executed cases or success mismatch'});continue
            if slot in slot_map:
                reasons.append('duplicate eligible evidence slot '+slot);continue
            slot_map[slot]=e
        for slot in ('test','engineering','requirements'):
            if slot not in slot_map or not slot_map[slot]['success'] or slot_map[slot]['exit_code']!=0:reasons.append(slot+' missing/failed')
        if len({e['pid'] for e in slot_map.values()})!=len(slot_map):reasons.append('fixture processes not distinct')
        require(self.head(iv['path'])==iv['sha'] and self.dirty(iv['path'])=='','integration changed while gate evaluating')
        actual=('passed-candidate' if not reasons else 'rejected-candidate') if allow_fixture else 'blocked-formal-model-identity'
        return {'status':actual,'reasons':reasons,'current_sha':iv['sha'],'version':iv['version'],'formal_status':'blocked-unproved-model-independence','eligible_slots':sorted(slot_map),'passing_slots':sorted(slot for slot,e in slot_map.items() if e['success'] and e['exit_code']==0),'excluded':excluded}
    def gate(self,run):
        g=self.gate_eval(run);self.c.execute('INSERT INTO gates VALUES(?,?,?,?,?)',(run,g['version'],g['status'],canonical(g['reasons']),g['formal_status']));event(self.c,run,'gate-eval',g)
        return g
    def deliver(self,run):
        rr=one(self.c,'SELECT * FROM runs WHERE id=?',(run,));g=self.gate_eval(run)
        require(g['status']=='passed-candidate','gate rejects candidate delivery')
        with tx(self.c):
            self.c.execute("UPDATE runs SET state='delivered-candidate-only' WHERE id=?",(run,))
            self.stage(run,13,'delivery-retrospective',{'candidate_only':True,'commit':g['current_sha'],'frozen_spec':rr['spec_hash'],'limitations':['No actual LLM or user decision','Formal independence unproved','No user branch merge or release'],'improvement':'separate durable dispatch receipt from completion; targeted rework'})
        return g
    def rework(self,run,target,related):
        # Fixture quality finding binds target to allowed source, no arbitrary graph expansion.
        require(target in related,'target unrelated to failure')
        rr=one(self.c,'SELECT * FROM runs WHERE id=?',(run,))
        t=one(self.c,'SELECT * FROM tickets WHERE run=? AND id=?',(run,target))
        require(rr['state']=='running' and t['current_attempt']<=rr['refwork_limit'],'rework exhausted')
        current=one(self.c,'SELECT * FROM integrations WHERE run=? AND current=1',(run,))
        gate=one(self.c,'SELECT * FROM gates WHERE run=? AND version=?',(run,current['version']))
        require(gate['status']=='rejected-candidate','rework needs recorded failure')
        plan=json.loads(rr['plan_json']);affected={target}
        while True:
            new=affected|{t['id'] for t in plan if affected & set(t['deps'])}
            if new==affected:break
            affected=new
        with tx(self.c):
            event(self.c,run,'rework-requested',{'source':target,'affected':sorted(affected),'integration':current['sha'],'simulated_decision':True})
            for tid in affected:
                tt=one(self.c,'SELECT * FROM tickets WHERE run=? AND id=?',(run,tid))
                op=f"{run}:{tid}:a{tt['current_attempt']}"
                self.c.execute('UPDATE artifacts SET current=0 WHERE op=?',(op,))
                self.c.execute("UPDATE tickets SET state='needs-rework',accepted=NULL WHERE run=? AND id=?",(run,tid))
            self.c.execute('UPDATE evidence SET valid=0 WHERE run=? AND version=?',(run,current['version']))
            self.c.execute('UPDATE integrations SET current=0 WHERE run=?',(run,))
        return sorted(affected)

def complete_stages(h,run,integ,evidence):
    tickets=rows(h.c,'SELECT id,current_attempt,accepted FROM tickets WHERE run=? ORDER BY id',(run,))
    specs=one(h.c,'SELECT spec_hash FROM runs WHERE id=?',(run,))
    h.stage(run,7,'development-group',{'accepted_current_tickets':tickets})
    h.stage(run,8,'integration',{'version':integ['version'],'sha':integ['sha'],'spec_hash':specs['spec_hash']})
    for i,slot,name in [(9,'test','independent-test'),(10,'engineering','engineering-review'),(11,'requirements','requirement-review')]:
        h.stage(run,i,name,{'candidate_process_evidence':evidence[slot]})
    h.stage(run,12,'quality-gate',h.gate_eval(run))


def phase_prepare(runtime,out):
    runtime=Path(runtime)
    for n in ('user-project','worktrees','git-home','tmp'):(runtime/n).mkdir()
    h=Host(runtime,out)
    try:
        h.c.executescript(SCHEMA)
        h.git(h.repo,'init','-b','user-main')
        (h.repo/'README.md').write_text('Tiny synthetic Python project for M17 E07 candidate.\n')
        (h.repo/'user-notes.txt').write_text('original committed user notes\n')
        h.git(h.repo,'add','.');h.git(h.repo,'commit','-m','Fixture base')
        base=h.head(h.repo)
        (h.repo/'user-notes.txt').write_text('original committed user notes\nuser staged change\n')
        h.git(h.repo,'add','user-notes.txt')
        with (h.repo/'user-notes.txt').open('a') as f:f.write('user unstaged change\n')
        (h.repo/'user-untracked.txt').write_text('untracked user fixture content\n')
        before=h.snapshot_user();jsonwrite(runtime/'user-before.json',before)
        for run in ('single','multi','unknown','conflict'):h.prepare_run(run,base)
        no_confirm=h.fail_guard(lambda:h.approve_and_prepare('single','S'))
        invalid=[]
        for label,p in [
            ('duplicate',[PLANS['single'][0],PLANS['single'][0]]),
            ('dangling',[ticket('X','x.py',['Y'])]),
            ('cycle',[ticket('X','x.py',['Y']),ticket('Y','y.py',['X'])]),
            ('missing-member',[dict(ticket('X','x.py'),member='')]),
            ('outside-scope',[ticket('X','../x.py')]),
            ('incomplete',[{'id':'X'}])]:
            invalid.append((label,h.fail_guard(lambda p=p:validate_plan(p))))
        require(one(h.c,'SELECT count(*) n FROM attempts')['n']==0 and one(h.c,'SELECT count(*) n FROM tickets')['n']==0,'preflight already dispatched')
        finding(h.c,'W01',{'baseline':base,'preflight_unconfirmed':no_confirm,'invalid_plans_rejected':invalid,'tickets_before_confirm':0,'attempts_before_confirm':0},'candidate static definition and simulated decision only; no actual user')
        for run in ('single','multi','unknown','conflict'):
            require(h.confirm(run,PLANS[run],'confirm:'+run)=='accepted','initial confirmation failed')
            require(h.confirm(run,PLANS[run],'confirm:'+run)=='duplicate','confirmation not idempotent')
        changed=[dict(PLANS['single'][0],name='Changed after confirmation')]
        changed_error=h.fail_guard(lambda:h.confirm('single',changed,'confirm:single'))
        require(one(h.c,'SELECT count(*) n FROM tickets')['n']==7 and one(h.c,'SELECT count(*) n FROM decisions')['n']==4,'duplicates introduced')
        finding(h.c,'W02',{'confirmed_runs':4,'frozen_ticket_count':7,'decision_count':4,'changed_replay_denied':changed_error,'immutable_plan_hashes':rows(h.c,'SELECT id,plan_hash FROM runs ORDER BY id')},'fixture plan limit, not finalized production constraints')
    finally:h.c.close()


def phase_initial(runtime,out):
    h=Host(runtime,out);held=[]
    try:
        premature=h.fail_guard(lambda:h.integrate('single'))
        s=h.worker('single','S');si=h.integrate('single')
        # The worker reports success, but no host test or review yet; candidate delivery must be blocked.
        no_evidence=h.gate_eval('single');require(no_evidence['status']=='rejected-candidate','worker completion passed gate')
        p=h.fail_guard(lambda:h.deliver('single'))
        checks={slot:h.gather_evidence(si,slot) for slot in ('test','engineering','requirements')}
        gate=h.gate('single')
        require(gate['status']=='passed-candidate' and all(x['complete'] and x['success'] for x in checks.values()),'single test gate failed')
        formal=h.gate_eval('single',allow_fixture=False)
        require(formal['status']=='blocked-formal-model-identity','formal gate falsely passed')
        complete_stages(h,'single',si,checks);h.deliver('single')
        finding(h.c,'W03',{'single_attempt':s,'integration':si['sha'],'test_review_evidence':checks,'no_evidence_gate':no_evidence['status'],'premature_integration':premature,'premature_delivery':p,'gate':gate,'formal':formal['status']},'deterministic offline Worker and distinct host fixture review processes; no actual independent models')
        dep_error=h.fail_guard(lambda:h.approve_and_prepare('multi','C'))
        a=h.approve_and_prepare('multi','A');b=h.approve_and_prepare('multi','B')
        require(a['base']==b['base']==one(h.c,'SELECT baseline FROM runs WHERE id=?',('multi',))['baseline'],'independent baseline differs')
        cap_error=h.fail_guard(lambda:h.approve_and_prepare('multi','C'))
        barrier=h.runtime/'release-ab';pa,ra,aa=h.begin_worker(a,barrier);held.append(pa);pb,rb,ab=h.begin_worker(b,barrier);held.append(pb)
        deadline=time.monotonic()+12
        while not (Path(ra).exists() and Path(rb).exists()):
            require(pa.poll() is None and pb.poll() is None and time.monotonic()<deadline,'workers not simultaneously ready')
            time.sleep(.02)
        require(pa.poll() is None and pb.poll() is None,'worker ended before release')
        simultaneous=dict(pids=[pa.pid,pb.pid],ready=[json.loads(Path(ra).read_text()),json.loads(Path(rb).read_text())],while_ready_both_alive=True,release_time=now(),worktrees=[a['path'],b['path']],base=a['base'])
        barrier.write_text('begin')
        rec_a=h.finish_worker(a,pa,aa);rec_b=h.finish_worker(b,pb,ab)
        h.settle(b['op']) # A deliberately not settled before crash.
        require(h.head(a['path'])==rec_a['commit'] and h.head(b['path'])==rec_b['commit'],'worker commits lost')
        finding(h.c,'W04',{'simultaneous':simultaneous,'a_artifact':rec_a['commit'],'b_artifact':rec_b['commit'],'a_durable_receipt_only':True,'dependency_blocked':dep_error,'resource_guard':cap_error},'actual parallel subprocess starts in distinct worktrees, but fixed code not LLM workers')
        # Separate accepted plan: a worker succeeds in its own fixture, yet original durable response is deliberately lost.
        u=h.approve_and_prepare('unknown','U');pu,_,au=h.begin_worker(u);held.append(pu);lost=h.finish_worker(u,pu,au,record=False)
        require(one(h.c,'SELECT count(*) n FROM receipts WHERE op=?',(u['op'],))['n']==0,'lost receipt already persisted')
        event(h.c,'unknown','laboratory-response-loss',{'op':u['op'],'facts':lost,'no_automatic_replay':True})
        jsonwrite(h.out/'crash-point.json',{'host_pid':os.getpid(),'A':{'op':a['op'],'receipt_hash':one(h.c,'SELECT body_hash FROM receipts WHERE op=?',(a['op'],))['body_hash'],'state':one(h.c,'SELECT status FROM attempts WHERE op=?',(a['op'],))['status']},'B':{'state':one(h.c,'SELECT status FROM attempts WHERE op=?',(b['op'],))['status']},'lost':u['op'],'all_worker_handles_terminal':all(x.poll() is not None for x in held)})
        print('Intentional real process exit after durable receipt and before settle (simulated response loss for unknown run)',flush=True)
        require(all(x.poll() is not None for x in held),'fixture child still active')
        # Real independent process exit, no further business state advancement in this process.
        os._exit(74)
    finally:
        for p in held:
            if p.poll() is None:
                p.terminate()
                try:p.wait(timeout=3)
                except subprocess.TimeoutExpired:p.kill();p.wait(timeout=3)
        h.c.close()


def phase_resume(runtime,out):
    h=Host(runtime,out)
    try:
        crash=json.loads((h.out/'crash-point.json').read_text())
        require(crash['host_pid']!=os.getpid() and crash['all_worker_handles_terminal'],'not actual host restart')
        a=one(h.c,'SELECT * FROM attempts WHERE op=?',(crash['A']['op'],));require(a['status']=='dispatched','crash window not preserved')
        rec=one(h.c,'SELECT * FROM receipts WHERE op=?',(a['op'],));body=json.loads(rec['body'])
        require(rec['body_hash']==crash['A']['receipt_hash'],'durable receipt changed')
        dup=h.save_receipt(a['op'],body);bad=h.fail_guard(lambda:h.save_receipt(a['op'],dict(body,commit='wrong')))
        before=one(h.c,'SELECT count(*) n FROM attempts')['n'];h.settle(a['op']);dup2=h.settle(a['op'])
        require(before==one(h.c,'SELECT count(*) n FROM attempts')['n'] and dup=='duplicate' and dup2=='duplicate','recovery duplicated work')
        # Missing receipt deliberately left unknown, never reissues even though a fixture commit exists.
        u=one(h.c,'SELECT * FROM attempts WHERE op=?',(crash['lost'],));require(u['status']=='dispatched','lost fixture not dispatched')
        require(one(h.c,'SELECT count(*) n FROM receipts WHERE op=?',(u['op'],))['n']==0,'missing receipt unexpectedly found')
        with tx(h.c):
            h.c.execute("UPDATE attempts SET status='unknown' WHERE op=?",(u['op'],))
            h.c.execute("UPDATE tickets SET state='unknown' WHERE run='unknown' AND id='U'")
            h.c.execute("UPDATE runs SET state='unknown' WHERE id='unknown'")
            event(h.c,'unknown','recover-unknown-no-receipt',{'op':u['op'],'retain':True})
        replay_u=h.fail_guard(lambda:h.approve_and_prepare('unknown','U'));unknown_integrate=h.fail_guard(lambda:h.integrate('unknown'))
        finding(h.c,'W05',{'old_host_pid':crash['host_pid'],'new_host_pid':os.getpid(),'same_operation':a['op'],'durable_receipt':rec['body_hash'],'same_key_replay':dup,'changed_key_rejected':bad,'second_settle':dup2,'before_after_attempt_count':before,'A_accepted_commit':body['commit'],'unknown_op':u['op'],'unknown_retry_blocked':replay_u,'unknown_integration_blocked':unknown_integrate,'unknown_resource_retained':True},'actual SQLite reopen after process exit; unknown was deliberate loss fixture, not production OS recovery')
        c=h.worker('multi','C');require(c['base']==body['commit'],'dependent worker actual base wrong')
        deps=one(h.c,'SELECT deps_json FROM attempts WHERE op=?',(c['op'],))['deps_json']
        require(json.loads(deps)=={'A':body['commit']},'dependency snapshot not persisted')
        mi=h.integrate('multi')
        require(mi['version']==1,'wrong initial version')
        finding(h.c,'W06',{'dependent_worker_commit':c['commit'],'dependent_base':c['base'],'accepted_A':body['commit'],'recorded_deps':json.loads(deps),'integration_v1':mi['sha'],'aggregate_contains_each':True},'actual Git parent and ancestor verified; one dependency only, not arbitrary DAG')
        ev={slot:h.gather_evidence(mi,slot) for slot in ('test','engineering','requirements')};g=h.gate('multi')
        require(g['status']=='rejected-candidate' and not ev['test']['success'] and ev['test']['exit']!=0 and ev['test']['complete'] and not ev['requirements']['success'] and ev['engineering']['success'],'bad fixture unexpectedly passes')
        fail_delivery=h.fail_guard(lambda:h.deliver('multi'))
        finding(h.c,'W07',{'failed_integration':mi['sha'],'evidence':ev,'gate':g,'delivery_blocked':fail_delivery,'target':'A','upstream_chain':['A','C']},'host captured real unittest and fixture review failure; actual independent model slot not satisfied')
    finally:h.c.close()


def phase_conflict(runtime,out):
    h=Host(runtime,out)
    try:
        x=h.worker('conflict','X');y=h.worker('conflict','Y')
        require(x['base']==y['base'],'conflicting ticket base mismatch')
        err=h.fail_guard(lambda:h.integrate('conflict'))
        path=h.wts/'conflict-integration-v1'
        merge_head=h.git(path,'rev-parse','MERGE_HEAD')
        status=h.dirty(path)
        unmerged=h.git(path,'ls-files','-u')
        content=(path/'conflict.py').read_text()
        require(merge_head==y['commit'] and 'AA conflict.py' in status and unmerged and '<<<<<<<' in content,'expected actual Git add/add conflict')
        require(one(h.c,"SELECT count(*) n FROM integrations WHERE run='conflict'")['n']==0,'unmerged integration falsely froze')
        deliver=h.fail_guard(lambda:h.deliver('conflict'))
        require(one(h.c,"SELECT count(*) n FROM evidence WHERE run='conflict'")['n']==0,'unmerged integration got evidence')
        with tx(h.c):
            h.c.execute("UPDATE runs SET state='integration-conflict' WHERE id='conflict'")
            event(h.c,'conflict','integration-blocked',{'head':h.head(path),'merge_head':merge_head,'unmerged':unmerged,'reason':'conflict requires authorized resolution; no auto merge'})
        jsonwrite(h.out/'conflict-facts.json',{'X_commit':x['commit'],'Y_commit':y['commit'],'common_base':x['base'],'worktree_head':h.head(path),'merge_head':merge_head,'status':status,'unmerged_index':unmerged,'conflicting_source':content,'blocked_delivery':deliver})
        finding(h.c,'W12',{'same_base':x['base'],'X':x['commit'],'Y':y['commit'],'merge_error_observed':err[:2000],'actual_unmerged_git_status':status,'merge_head':merge_head,'integration_versions':0,'evidence_count':0,'blocked_delivery':deliver,'auto_resolution':False},'actual conflict in separate synthetic Run; no auto-resolve/user approval; conflict left for laboratory teardown')
    finally:h.c.close()

def phase_rework(runtime,out):
    h=Host(runtime,out)
    try:
        b1=one(h.c,'SELECT * FROM tickets WHERE run=? AND id=?',('multi','B'))
        bad=h.fail_guard(lambda:h.rework('multi','B',['A']))
        affected=h.rework('multi','A',['A']);require(affected==['A','C'],'wrong rework closure')
        require(one(h.c,'SELECT accepted FROM tickets WHERE run=? AND id=?',('multi','B'))['accepted']==b1['accepted'],'independent B changed')
        invalidated=rows(h.c,'SELECT id,valid,sha FROM evidence WHERE run=? AND version=1',('multi',))
        require(len(invalidated)==3 and not any(e['valid'] for e in invalidated),'old evidence remained valid')
        old_settle=h.settle('multi:A:a1');require(old_settle=='duplicate' and one(h.c,'SELECT state FROM tickets WHERE run=? AND id=?',('multi','A'))['state']=='needs-rework','late old result changed current state')
        dep=h.fail_guard(lambda:h.approve_and_prepare('multi','C'))
        a2=h.worker('multi','A');c2=h.worker('multi','C');require(c2['base']==a2['commit'],'reworked child wrong dependency')
        require(one(h.c,'SELECT current_attempt FROM tickets WHERE run=? AND id=?',('multi','B'))['current_attempt']==1,'unaffected ticket reran')
        mi=h.integrate('multi');require(mi['version']==2,'version did not advance')
        v1=one(h.c,'SELECT * FROM integrations WHERE run=? AND version=1',('multi',))
        require(v1['sha']!=mi['sha'] and v1['current']==0,'old failed integration lost/current')
        # No current tests yet; malicious worker claims or wrong-target old receipt cannot count.
        old=h.gate_eval('multi')
        require(old['status']=='rejected-candidate' and old['eligible_slots']==[],'old evidence accepted new target')
        rr=one(h.c,'SELECT * FROM runs WHERE id=?',('multi',))
        with tx(h.c):
            args=('multi:v2:untrusted','multi',mi['version'],mi['sha'],rr['spec_hash'],'untrusted-claim','test','worker_text','fake-operation','[]',0,canonical(SPECS['multi']['tests']),1,'not-host-hash','not-host-hash',0,1)
            h.c.execute('INSERT INTO evidence VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',args)
            # An attacker-controlled origin label alone cannot serve as host command provenance;
            # this data mutation is only a negative input inside the synthetic evidence ledger.
            host_label_only=('multi:v2:claim-host','multi',mi['version'],mi['sha'],rr['spec_hash'],'actual-unittest','test','host_child','fake-operation','[]',0,canonical(SPECS['multi']['tests']),1,'not-host-hash','not-host-hash',0,1)
            h.c.execute('INSERT INTO evidence VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',host_label_only)
            stale=one(h.c,"SELECT * FROM evidence WHERE id='multi:v1:engineering'")
            stale.update(id='multi:v2:wrong-version',version=mi['version'],valid=1)
            keys=('id','run','version','sha','spec_hash','kind','slot','origin','attempt','command','exit_code','executed','success','stdout_hash','stderr_hash','pid','valid')
            h.c.execute('INSERT INTO evidence VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',tuple(stale[k] for k in keys))
        forgery=h.gate_eval('multi');require(forgery['status']=='rejected-candidate' and not forgery['eligible_slots'],'worker/host-label-only or stale version counted')
        require(len(forgery['excluded'])==3 and any('no exact original' in x['reason'] for x in forgery['excluded']),'negative host provenance not verified')
        evidence={slot:h.gather_evidence(mi,slot) for slot in ('test','engineering','requirements')};g=h.gate('multi')
        require(g['status']=='passed-candidate' and all(x['success'] for x in evidence.values()),'real retest failed')
        require(one(h.c,'SELECT count(*) n FROM attempts WHERE run=?',('multi',))['n']==5,'incorrect targeted attempts')
        require(one(h.c,'SELECT count(*) n FROM artifacts WHERE op LIKE ? AND current=1',('multi:%',))['n']==3,'not all current artifacts')
        b2=one(h.c,'SELECT * FROM tickets WHERE run=? AND id=?',('multi','B'));require(b1['accepted']==b2['accepted'] and b2['current_attempt']==1,'independent result not preserved')
        bound=h.fail_guard(lambda:h.rework('multi','A',['A']))
        complete_stages(h,'multi',mi,evidence);h.deliver('multi')
        finding(h.c,'W08',{'affected':affected,'unrelated_target_denial':bad,'obsolete_evidence':invalidated,'old_receipt_replay':old_settle,'dependence_blocked_until_new_A':dep,'old_version':v1['sha'],'new_version':mi['sha'],'A2':a2['commit'],'C2':c2['commit'],'C2_base':c2['base'],'B_preserved':b1['accepted'],'attempts_total':5,'next_rework_denied':bound},'one rework cap is research fixture, not user-approved D04 policy')
        finding(h.c,'W09',{'old_evidence_gate_before_retest':old,'worker_text_gate':forgery,'actual_current_evidence':evidence,'candidate_gate':g,'formal_gate':h.gate_eval('multi',allow_fixture=False)['status'],'result_counts':{'single':len(SPECS['single']['tests']),'multi':len(SPECS['multi']['tests'])}},'actual tests on frozen same-target version; independent fixture processes, no verified model identities')
        # Re-read gate after current valid evidence, then poison one copied ledger field to confirm
        # a success bit is not authority. Transaction flags are restored without changing original logs.
        raw_before=[x for x in map(json.loads,h.log.read_text().splitlines()) if '--validator' in x.get('argv',[])]
        with tx(h.c):
            old_hash=one(h.c,"SELECT stdout_hash FROM evidence WHERE id='multi:v2:test'")['stdout_hash']
            h.c.execute("UPDATE evidence SET stdout_hash='altered-in-negative-fixture' WHERE id='multi:v2:test'")
            altered=h.gate_eval('multi')
            require(altered['status']=='rejected-candidate' and 'test' not in altered['eligible_slots'],'corrupt host output hash accepted')
            h.c.execute("UPDATE evidence SET stdout_hash=? WHERE id='multi:v2:test'",(old_hash,))
        repaired=h.gate_eval('multi');require(repaired['status']=='passed-candidate','original host receipt did not restore gate')
        raw_after=[x for x in map(json.loads,h.log.read_text().splitlines()) if '--validator' in x.get('argv',[])]
        require(raw_before==raw_after,'raw validator receipts changed during negative mutation')
        finding(h.c,'W11',{'before_real_current':forgery,'corrupt_receipt_gate':altered,'restored_original_receipt_gate':repaired,'validator_receipts_unchanged':True,'validator_receipts_sha':digest(raw_after),'old_sha_restored':old_hash,'frozen_validator_source_sha':json.loads(one(h.c,"SELECT spec FROM runs WHERE id='multi'")['spec'])['validator_source_sha']},'candidate-owned JSONL receipt file; production receipt authority, tamper controls and actual model review not established')
        before=json.loads((h.runtime/'user-before.json').read_text());after=h.snapshot_user();require(before==after,'original user fixture changed')
        main=h.head(h.repo);require(main==one(h.c,'SELECT baseline FROM runs WHERE id=?',('single',))['baseline'],'main HEAD drifted')
        branches=h.git(h.repo,'branch','--format','%(refname:short)').splitlines()
        all_remote=h.git(h.repo,'remote')
        require(all_remote=='' and 'user-main' in branches,'fixture gained remote or lost user branch')
        all_stages=rows(h.c,'SELECT run,ordinal,name FROM stages ORDER BY run,ordinal')
        for run in ('single','multi'):require(len([s for s in all_stages if s['run']==run])==13,'missing complete stage path')
        delivered=rows(h.c,'SELECT id,state FROM runs ORDER BY id')
        finding(h.c,'W10',{'user_snapshot_before':before,'user_snapshot_after':after,'branches':branches,'remote':all_remote,'run_states':delivered,'complete_paths':all_stages,'no_publish':True},'original worktree is synthetic, not actual user files')
    finally:h.c.close()


def worker(args):
    path=Path(args.cwd).resolve();runtime=Path(args.runtime).resolve();out=Path(args.out).resolve()
    require(path.is_relative_to(runtime/'worktrees') and path==Path.cwd().resolve(),'invalid worker cwd')
    db=sqlite3.connect('file:'+str(runtime/'workflow.sqlite')+'?mode=ro',uri=True);db.row_factory=sqlite3.Row
    try:
        a=one(db,'SELECT * FROM attempts WHERE op=?',(args.worker,));t=one(db,'SELECT scope FROM tickets WHERE run=? AND id=?',(a['run'],a['id']))
    finally:db.close()
    require(Path(a['path'])==path and a['status'] in ('registered','dispatched'),'worker attempt invalid')
    if args.barrier:
        gate=check_path(args.barrier,runtime);ready=check_path(args.ready,runtime)
        jsonwrite(ready,{'pid':os.getpid(),'op':a['op'],'ready_ns':now()})
        until=time.monotonic()+12
        while not gate.exists():
            require(time.monotonic()<until,'barrier timeout');time.sleep(.02)
    body={
     'S':"def normalize_name(name):\n    return ' '.join(name.split()).title()\n",
     'A':"def rate(tier):\n    return "+('9' if a['n']==1 else '10')+" if tier == 'loyal' else 0\n",
     'B':"def tax(amount):\n    return amount * 5 // 100\n",
     'C':"from discount import rate\n\ndef total(amount, tier):\n    return amount - amount * rate(tier) // 100\n",
     'U':"def fixture_value():\n    return 'no-durable-receipt'\n",
     'X':"def incompatible():\n    return 'left-change'\n",
     'Y':"def incompatible():\n    return 'right-change'\n"
    }[a['id']]
    source=check_path(path/t['scope'],path);source.write_text(body)
    env=os.environ.copy();log=out/(a['op'].replace(':','-')+'-git.jsonl')
    command(env,path,['git','add',t['scope']],log)
    command(env,path,['git','commit','-m','Offline fixture '+a['op']],log)
    head=command(env,path,['git','rev-parse','HEAD'],log)['stdout'].strip()
    # Self-report deliberately separable from host observation.
    print(canonical({'op':a['op'],'commit':head,'worker_claim':'done; not quality evidence','pid':os.getpid()}),flush=True)


def validator(args):
    cwd=Path(args.cwd).resolve();require(cwd==Path.cwd().resolve(),'wrong validator cwd')
    sys.path.insert(0,str(cwd))
    if args.kind=='single':
        m=importlib.import_module('formatting')
        vals={'normalize_words':lambda:("Alice Bob",m.normalize_name('  ALICE  bob  ')),'normalize_blank':lambda:('',m.normalize_name('   '))}
        req=lambda:('Alice Bob',m.normalize_name('  ALICE bob '))
        expected={'formatting.py'}
    elif args.kind=='multi':
        d=importlib.import_module('discount');t=importlib.import_module('tax');s=importlib.import_module('summary')
        vals={'loyal_rate':lambda:(10,d.rate('loyal')),'guest_rate':lambda:(0,d.rate('guest')),'tax_5_percent':lambda:(5,t.tax(100)),'loyal_summary':lambda:(90,s.total(100,'loyal')),'guest_summary':lambda:(100,s.total(100,'guest'))}
        req=lambda:(90,s.total(100,'loyal'))
        expected={'discount.py','tax.py','summary.py'}
    else:raise AssertionError('unknown run has no validator')
    if args.validator=='test':cases=vals
    elif args.validator=='engineering':
        def compile_scope():
            found={x.name for x in cwd.glob('*.py')}
            for p in cwd.glob('*.py'):compile(p.read_text(),p.name,'exec')
            return expected,found
        cases={'compile_and_scope':compile_scope}
    else:cases={'requirement-contract':req}
    class Result(unittest.TextTestResult):
        def __init__(self,*a,**k):super().__init__(*a,**k);self.executed=[]
        def startTest(self,t):self.executed.append(t.shortDescription());super().startTest(t)
    def assertion(f):
        def testfn():
            want,got=f()
            if want!=got:raise AssertionError(f'expected {want!r}, got {got!r}')
        return testfn
    suite=unittest.TestSuite(unittest.FunctionTestCase(assertion(f),description=n) for n,f in cases.items())
    result=unittest.TextTestRunner(verbosity=2,resultclass=Result).run(suite)
    failures=[dict(test=t.shortDescription(),trace=msg) for t,msg in result.failures+result.errors]
    print(canonical({'slot':args.validator,'executed':result.executed,'testsRun':result.testsRun,'success':result.wasSuccessful() and not result.skipped,'failures':failures,'pid':os.getpid()}),flush=True)
    return 0 if result.wasSuccessful() and not result.skipped else 1


def verify_input(inp):
    frozen={}
    for line in (inp/'SHA256.txt').read_text().splitlines():
        want,name=line.split(maxsplit=1);name=name.strip();p=inp/name
        require(SHA(p.read_bytes())==want,'frozen input hash mismatch '+name);frozen[name]=want
    return frozen


def manifest(out):
    jsonwrite(out/'manifest.json',{'schema':'m17-evidence-manifest-v1','files':[{'path':str(p.relative_to(out)),'bytes':p.stat().st_size,'sha256':SHA(p.read_bytes())} for p in sorted(out.rglob('*')) if p.is_file() and p.name!='manifest.json']})


def main(args):
    root=Path(args.root).resolve();inp=Path(args.input).resolve();out=Path(args.out).resolve()
    require(str(root).startswith('/private/tmp/'),'private temporary root required')
    require(out.is_relative_to(root) and out!=root and not (out/'result.json').exists(),'private unused result required')
    frozen=verify_input(inp);runtime=Path(tempfile.mkdtemp(prefix='workflow-fixture-',dir=root)).resolve()
    started=now();phase_calls=[];failure=None
    env={'PATH':os.environ.get('PATH','/usr/bin:/bin'),'HOME':str(root/'home'),'TMPDIR':str(root/'tmp')+'/', 'LANG':'C','PYTHONDONTWRITEBYTECODE':'1'}
    try:
        for phase,expect in [('prepare',0),('initial',74),('resume',0),('conflict',0),('rework',0)]:
            r=command(env,runtime,[sys.executable,'-B',__file__,'--phase',phase,'--runtime',str(runtime),'--out',str(out)],out/'phase-commands.jsonl',(expect,),timeout=70)
            phase_calls.append({'phase':phase,'pid':r['pid'],'expected_exit':expect,'actual_exit':r['exit'],'stdout_sha':SHA(r['stdout'].encode()),'stderr_sha':SHA(r['stderr'].encode())})
            print(phase,'exit',r['exit'], 'pid',r['pid'],flush=True); print(r['stdout'],flush=True)
    except BaseException as e:failure=repr(e);traceback.print_exc()
    cleanup={'runtime':str(runtime),'removed':False,'worktrees_removed':[],'all_host_processes_waited':True,'scope':'only synthetic private project'}
    facts={};checks=[];restore_bundle={}
    try:
        if (runtime/'workflow.sqlite').exists():
            h=Host(runtime,out)
            try:
                checks=[dict(id=r['id'],status='passed-observation',facts=json.loads(r['facts']),limitations=r['limitation']) for r in rows(h.c,'SELECT * FROM findings ORDER BY id')]
                facts={tb:rows(h.c,'SELECT * FROM '+tb) for tb in ('runs','stages','decisions','tickets','attempts','receipts','artifacts','integrations','evidence','gates','events')}
                integrity=h.c.execute('PRAGMA integrity_check').fetchone()[0];fk=rows(h.c,'PRAGMA foreign_key_check')
                jsonwrite(out/'sqlite-facts.json',dict(integrity=integrity,foreign_keys=fk,tables=facts))
                require(integrity=='ok' and not fk,'invalid SQLite ledger')
                if not failure:
                    require(len(checks)==12,'expected 12 unique technical observations')
                    before=json.loads((runtime/'user-before.json').read_text())
                    require(h.snapshot_user()==before,'user snapshot mismatch before cleanup')
                    bundle=out/'artifacts.bundle'
                    h.git(h.repo,'bundle','create',str(bundle),'--all')
                    h.git(h.repo,'bundle','verify',str(bundle))
                    restore_bundle={'path':bundle.name,'sha256':SHA(bundle.read_bytes()),'scope':'all synthetic version refs, no dirty user fixture'}
                    listing=h.git(h.repo,'worktree','list','--porcelain')
                    for line in listing.splitlines():
                        if line.startswith('worktree '):
                            path=Path(line[9:]).resolve()
                            if path==h.repo:continue
                            require(path.is_relative_to(h.wts),'outside fixture cleanup refused')
                            h.git(h.repo,'worktree','remove','--force',str(path));cleanup['worktrees_removed'].append(str(path))
                    require(h.snapshot_user()==before,'user fixture changed by worktree cleanup')
                    remain=h.git(h.repo,'worktree','list','--porcelain')
                    require(len([line for line in remain.splitlines() if line.startswith('worktree ')])==1,'worktree cleanup incomplete')
                    cleanup['remaining_registered_worktrees']=[str(h.repo)]
            finally:h.c.close()
        if failure is None:
            shutil.rmtree(runtime);cleanup['removed']=not runtime.exists()
        else:cleanup['retained_for_red_diagnosis']=True
    except BaseException as e:
        failure=(failure or '')+' '+repr(e);traceback.print_exc()
        cleanup['retained_for_red_diagnosis']=True
    jsonwrite(out/'cleanup.json',cleanup)
    result={'schema':'m17-e07-workflow-candidate-r4-v1','scope':'research candidate, no real model, user decision, packaged App, or production WorkflowEngine','frozen_inputs':frozen,'runtime_environment':{'python':sys.version,'os':platform.platform(),'sqlite':sqlite3.sqlite_version,'git':subprocess.check_output(['git','--version'],env=env,text=True).strip()},'started_ns':started,'finished_ns':now(),'phases':phase_calls,'checks':checks,'error':failure,'candidate_observations':len(checks),'formal_acceptance_passed':0,'artifact_bundle':restore_bundle,'limitations':['Fixed deterministic source edits and fixed stage artifacts, no autonomous reasoning or actual independent model identity','User decision simulated; no external action, release or account','Actual host subprocesses, actual Git and SQLite; not actual M17 production runtime/IPC/GUI or system authorization boundary','Bounded research fixture: single dependency edge, max two active workers, one rework; no product defaults inferred','Deliberate response loss fixture, no true App restart/agent process recovery; unresolved unknown fixture not accepted','Actual separate Git conflict blocks integration/delivery; authorized conflict resolution not rehearsed']}
    jsonwrite(out/'result.json',result);manifest(out)
    print('FINAL',canonical({'checks':len(checks),'failure':failure,'formal_acceptance_passed':0,'cleanup':cleanup['removed']}),flush=True)
    return 0 if failure is None else 1


if __name__=='__main__':
    p=argparse.ArgumentParser()
    for name in ('root','input','out','runtime','cwd','phase','worker','validator','kind','barrier','ready'):p.add_argument('--'+name)
    a=p.parse_args()
    if a.worker:worker(a);rc=0
    elif a.validator:rc=validator(a)
    elif a.phase:
        {'prepare':phase_prepare,'initial':phase_initial,'resume':phase_resume,'conflict':phase_conflict,'rework':phase_rework}[a.phase](a.runtime,a.out)
        rc=0
    else:rc=main(a)
    raise SystemExit(rc)
