#!/usr/bin/env python3
"""Thin research-host state and admission ledger for the actual lead's T01-T11 DAG.
Not production Bot orchestration. Each operation is a real native role turn. Host
checks version receipts, capacity, no unknown re-dispatch and bounded review.
"""
import os,sys,json,time,hashlib,fcntl,contextlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]; E=ROOT/'evidence'
from native_roles import dispatch,utc,dump,sha,red
PLAN={t['id']:t for t in json.loads((E/'lead-plan-current.json').read_text())['plan']}
STATE=E/'host-state.json'; LOCK=ROOT/'host.lock'
def read(p):return json.loads(Path(p).read_text())
def initial():
 return {'plan_sha':sha((E/'lead-plan-current.json').read_bytes()),'status':{i:'pending' for i in PLAN},'artifacts':{},'active':{},'ops':[],'events':[],'review_rounds':{},'reworks':{},'maxNativeActive':0,'limits':{'totalNativeTurns':38,'globalActive':2,'memberActive':1,'reviewReworks':3},'historicalUnknown':read(E/'architecture-unknown-reconciliation.json'),'scope':'D19 candidate experimental host only'}
@contextlib.contextmanager
def transaction():
 LOCK.touch(exist_ok=True)
 with LOCK.open('r+') as f:
  fcntl.flock(f,fcntl.LOCK_EX)
  obj=read(STATE) if STATE.exists() else initial()
  try:yield obj
  finally:
   tmp=STATE.with_suffix('.json.tmp');dump(tmp,obj);os.replace(tmp,STATE);fcntl.flock(f,fcntl.LOCK_UN)
def event(s,typ,**kw):
 s['events'].append({'at':utc(),'type':typ,**kw})
def assert_budget(s):
 limit=s['limits']['totalNativeTurns']
 if limit!=38:
  auth=s.get('supplementAuthorization')
  assert limit==50 and auth and auth['initialConsumed']==38 and auth['additionalMaximum']==12 and auth['maximumCumulative']==50
  assert auth['approvalSHA256']==sha((E/'s1-authorization.json').read_bytes())
  assert s['limits']['globalActive']==2 and s['limits']['memberActive']==1 and s['limits']['reviewReworks']==3
 assert len(s['ops'])+len(s['active'])+5<limit,'explicit cumulative experiment cap'
def assert_ready(s,tid,role):
 assert tid in PLAN and PLAN[tid]['owner']==role,(tid,role)
 assert len(s['active'])<2 and all(x['role']!=role for x in s['active'].values()),'global/member active lease busy'
 assert all(s['status'][d]=='done' for d in PLAN[tid]['depends_on']),('dependency gate',tid,s['status'])
 assert s['status'][tid] in ('pending','needs-rework','needs-review','native-ready'),('state not eligible',tid,s['status'][tid])
 if s['status'][tid]=='native-ready':
  # A follow-on subturn (e.g. test report after real execution) needs explicit host evidence;
  # callers attach reason. Refuse blind duplicate in invoke if reason not supplied.
  pass
def register_existing(tid,label,result):
 # Initial real task T01 started immediately after manager plan; capture its terminal evidence.
 role=PLAN[tid]['owner']
 assert result['role']==role and result['status']=='passed-native-artifact' and result['cleanupVerified']
 with transaction() as s:
  assert s['status'][tid]=='pending' and all(x['label']!=label for x in s['ops'])
  s['status'][tid]='native-ready';s['ops'].append({'task':tid,'label':label,'role':role,'nativeResult':result['status'],'cleanup':result['cleanupVerified'],'nativeSession':result['nativeSession'],'importedReceipt':True})
  event(s,'initial-receipt',task=tid,label=label,role=role);s['maxNativeActive']=max(s['maxNativeActive'],1)
def invoke(tid,label,methods,task,schema=None,reason=None):
 role=PLAN[tid]['owner']
 with transaction() as s:
  assert_ready(s,tid,role)
  assert_budget(s)
  assert all(x['label']!=label for x in s['ops']) and label not in s['active']
  state=s['status'][tid]
  if state=='native-ready':assert reason,'no duplicate native request without distinct explicit follow-up'
  # If prior unclear native operation has not been proven drained, active stays occupied.
  s['active'][label]={'task':tid,'role':role,'reason':reason,'previousTaskState':state,'issuedAt':utc()}
  s['maxNativeActive']=max(s['maxNativeActive'],len(s['active']))
  s['status'][tid]='running';event(s,'admit',task=tid,label=label,role=role,active=len(s['active']),reason=reason)
 r=dispatch(label,role,methods,task,schema)
 with transaction() as s:
  assert label in s['active']
  s['ops'].append({'task':tid,'label':label,'role':role,'nativeResult':r['status'],'cleanup':r.get('cleanupVerified'),'nativeSession':r.get('nativeSession')})
  if r.get('cleanupVerified'):
   del s['active'][label];event(s,'release',task=tid,label=label,role=role,active=len(s['active']))
  # No unverified process release, and unknown never reissued.
  if r['status']=='passed-native-artifact':s['status'][tid]='native-ready'
  else:s['status'][tid]='blocked-unknown' if r['status']=='unknown' or not r.get('cleanupVerified') else 'blocked-native-terminal'
  event(s,'native-terminal',task=tid,label=label,result=r['status'])
 return r
def accept(tid,label,path,notes=None):
 path=Path(path);h=sha(path.read_bytes())
 with transaction() as s:
  assert s['status'][tid]=='native-ready'
  op=next(x for x in reversed(s['ops']) if x['task']==tid)
  assert op['label']==label and op['nativeResult']=='passed-native-artifact' and op['cleanup']
  old=s['artifacts'].get(tid);version=(old['version']+1) if old else 1
  s['artifacts'][tid]={'version':version,'sha256':h,'path':str(path.relative_to(ROOT)),'operation':label}
  s['status'][tid]='done';event(s,'artifact-accepted',task=tid,version=version,sha=h,operation=label,notes=notes)
 return h
def review(tid,target,review_verdict,review_label,review_path):
 # Host rejects stale or self-approval, only explicit current-version verdict counts.
 rv=read(review_path); target_digest=rv.get('target_sha256');verdict=rv.get('verdict');issues=rv.get('issues',[])
 with transaction() as s:
  assert s['status'][tid]=='native-ready' and s['status'][target]=='done'
  assert PLAN[tid]['owner']!=PLAN[target]['owner'] and target in PLAN[tid]['depends_on']
  assert target_digest==s['artifacts'][target]['sha256'],('stale review',tid,target_digest,s['artifacts'][target])
  assert review_verdict==verdict and verdict in ('PASS','FAIL') and (verdict=='PASS' or issues)
  rec=s['review_rounds'].setdefault(tid,[])
  assert not any(x['target_sha256']==target_digest for x in rec),'duplicate review of same version may not count'
  rec.append({'target_task':target,'target_sha256':target_digest,'verdict':verdict,'op':review_label,'path':str(Path(review_path).relative_to(ROOT)),'round':len(rec)+1})
  if verdict=='PASS':
   s['status'][tid]='done';s['artifacts'][tid]={'version':len(rec),'sha256':sha(Path(review_path).read_bytes()),'path':str(Path(review_path).relative_to(ROOT)),'operation':review_label}
   event(s,'review-pass',task=tid,target=target,round=len(rec),target_sha256=target_digest)
  else:
   actual_fails=sum(x['verdict']=='FAIL' for x in rec)
   if actual_fails>=4:
    s['status'][tid]='execution-fault';event(s,'execution-fault',task=tid,target=target,reviewFailures=actual_fails)
   else:
    assert s['reworks'].get(target,0)<3
    s['reworks'][target]=s['reworks'].get(target,0)+1
    s['status'][target]='needs-rework';s['status'][tid]='needs-review'
    event(s,'review-fail-rework',task=tid,target=target,reviewFailures=actual_fails,rework=s['reworks'][target],target_sha256=target_digest)
 return verdict
def mark_rework_due_to_tests(targets,origin,reason):
 # Integrated actual failed tests or cross-module engineering defects require an explicit
 # new authorized revision by original owner and invalidation of dependent receipts.
 with transaction() as s:
  for t in targets:
   assert PLAN[t]['kind']=='implement' and s['status'][t]=='done'
   assert s['reworks'].get(t,0)<3,'execution fault; bounded reworks exhausted'
   s['reworks'][t]=s['reworks'].get(t,0)+1;s['status'][t]='needs-rework'
  for i,p in PLAN.items():
   if p['kind'] in ('engineering_review','integration','test_execute','delivery') or (p['kind']=='spec_review' and any(t in p['depends_on'] for t in targets)):
    if s['status'][i] not in ('running','blocked-unknown','pending'):
     s['status'][i]='needs-review' if 'review' in p['kind'] else 'pending'
  event(s,'test-or-engineering-rework',targets=targets,origin=origin,reason=reason)
def invoke_recovery(blocked_task,label,methods,task):
 # New lead decision (not retransmission) inside the same authorized local experiment.
 with transaction() as s:
  assert s['status'][blocked_task] in ('blocked-native-terminal','blocked-unknown')
  assert len(s['active'])<2 and all(x['role']!='lead' for x in s['active'].values())
  assert_budget(s)
  assert all(x['label']!=label for x in s['ops']) and label not in s['active']
  s['active'][label]={'task':'RECOVERY:'+blocked_task,'role':'lead','issuedAt':utc()}
  s['maxNativeActive']=max(s['maxNativeActive'],len(s['active']))
  event(s,'admit-scoped-recovery-decision',task=blocked_task,label=label,active=len(s['active']))
 r=dispatch(label,'lead',methods,task)
 with transaction() as s:
  s['ops'].append({'task':'RECOVERY:'+blocked_task,'label':label,'role':'lead','nativeResult':r['status'],'cleanup':r.get('cleanupVerified'),'nativeSession':r.get('nativeSession')})
  if r.get('cleanupVerified'):del s['active'][label];event(s,'release',task='RECOVERY:'+blocked_task,label=label,role='lead',active=len(s['active']))
  event(s,'scoped-recovery-decision-terminal',task=blocked_task,label=label,status=r['status'])
 return r
def accept_scoped_replan(tid,label,plan_path):
 r=read(E/'turns'/label/'result.json');a=read(plan_path)
 assert r['status']=='passed-native-artifact' and r['role']=='lead' and r.get('cleanupVerified') and a['decision']=='REPLAN'
 with transaction() as s:
  assert s['status'][tid] in ('blocked-native-terminal','blocked-unknown') and all(x['task']!=tid for x in s['active'].values())
  prior=next(x for x in reversed(s['ops']) if x['task']==tid)
  assert prior.get('cleanup'), 'old operation native processes not confirmed drained'
  if s['status'][tid]=='blocked-unknown':
   if tid=='T05':
    assert prior['label']=='12-tester-plan'
    rec=read(E/'tester-unknown-reconciliation.json');events=[x['event'] for x in rec['extractedExactEvents']]
    assert a.get('tester_decision')=='REPLAN'
   else:
    assert tid=='T04' and prior['label']=='13-codex-service'
    rec=read(E/'codex-service-unknown-reconciliation.json');events=rec['events']
   assert any(x['type']=='turn_aborted' for x in events) and not any(x['type'] in ('task_complete','turn_completed') for x in events)
  s.setdefault('scopedReplans',[]).append({'task':tid,'oldOperation':prior['label'],'decisionOperation':label,'planPath':str(Path(plan_path).relative_to(ROOT)),'planSHA':sha(Path(plan_path).read_bytes()),'noSameRequestRetry':True})
  s['status'][tid]='pending';event(s,'distinct-slices-approved-by-lead',task=tid,oldOperation=prior['label'],decision=label)
def explicit_native_correction(tid,reason):
 # Only known clean terminal format/fixture failure with explicit new task contract.
 with transaction() as s:
  assert s['status'][tid]=='blocked-native-terminal' and all(x['task']!=tid for x in s['active'].values())
  s['status'][tid]='pending';event(s,'explicit-new-format-correction',task=tid,reason=reason)
def freeze_artifact(label,path):
 r=read(E/'turns'/label/'result.json');assert r['status']=='passed-native-artifact'
 a=r['artifact'].copy();a.pop('method_evidence',None)
 dump(Path(path),a);return a
if __name__=='__main__':
 tid,label,methods,taskfile,*rest=sys.argv[1:]
 schema=read(rest[0]) if rest and rest[0]!='-' else None
 reason=rest[1] if len(rest)>1 else None
 r=invoke(tid,label,methods.split(',') if methods else [],Path(taskfile).read_text(),schema,reason)
 sys.exit(0 if r['status']=='passed-native-artifact' else 2)
