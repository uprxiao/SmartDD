"""Pure replay of exact ARCHIVED timing plus fresh synthetic state transitions.
No old database, no App, no native/tool/endpoint, no application state write.
"""
from pathlib import Path
import json,hashlib,uuid,copy
from a001_native_readiness import classify_native_readiness
from a001_run_plan_contract import verify_application_plan
P=Path('/private/tmp/willyou-a001e4-dev87.6O7F8f');D=P/'driver';E=P/'evidence'
dig=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();L=lambda p:json.loads(p.read_text())
plan=L(D/'a001-safe-acceptance-plan.json');refs=E/'prior-archived-only-proof.json';assert dig(refs)==plan['priorArchivedProofSHA256'];x=L(refs)
checks=[]
def ok(n,fn):fn();checks.append({'name':n,'passed':True})
def deny(n,fn):
 try:fn()
 except AssertionError:checks.append({'name':n,'passed':True});return
 raise AssertionError('unexpected pure readiness acceptance: '+n)
known=x['oldPendingC2'];ev=known['newTimeline'];assert known['proofSHA256']=='b67c569b7034318f16196e15f3f9916af152c365898077aebd27a719a38ab14c'
active=next(e for e in ev if e['type']=='run.active');prep=next(e for e in ev if e['type']=='run.preparing');accept=next(e for e in ev if e['type']=='turn.accepted')
assert prep['businessIdentityMetadata']['generation']==2 and active['at']<known['observerFailureAt']<known['actualNativeSettingsAppliedAt']<known['actualUserStopAt'] and known['observedReadyReceiptCount']==0
# Preserve old identities exactly for timing-only replay; no transfer to new E4.
task=x['oldCompletedE3']['taskId'];oldrid=known['runId'];bid=prep['businessIdentityMetadata']['bindingId']
oldActive={'run_id':oldrid,'task_id':task,'state':'active','generation':2,'binding_mode':'run','binding_id':bid}
oldBind={'binding_id':bid,'task_id':task};oldAccepted={'turn_id':known['turnId'],'task_id':task,'status':'accepted'}
def replay_c2():
 r=classify_native_readiness(task,oldActive,oldBind,[],None,[oldAccepted],oldrid,expected_generation=2,expected_resumed=True)
 assert r=={'state':'pending','taskId':task,'runId':oldrid,'turnId':known['turnId'],'reason':'native-process-attached-before-session-ready','sessionReady':False}
ok('actual old C2 run.active at original timestamp and zero ready is pending, never a response',replay_c2)
deny('old C2 run cannot satisfy direct E4 generation/identity',lambda:classify_native_readiness(task,oldActive,oldBind,[],None,[oldAccepted],oldrid))
a=plan['ordinaryA']['taskId'];rid=str(uuid.uuid4());bid=str(uuid.uuid4());tid=str(uuid.uuid4());cid='pure-only'
r={'run_id':rid,'task_id':a,'state':'active','generation':1,'binding_mode':'run','binding_id':bid,'pid':99,'process_started_at':'pure-only'}
b={'binding_id':bid,'task_id':a,'native_id':'pure-native','native_confirmed_at':'pure-only'}
q={'task_id':a,'turn_id':tid,'run_id':None,'status':'accepted','client_input_id':cid,'native_turn_id':None}
t={**q,'status':'dispatching','run_id':rid}
e={'task_id':a,'payload':json.dumps({'runId':rid,'bindingId':bid,'resumed':False,'background':False}),'created_at':'pure-only'}
def eq(x,y):assert x==y
ok('own accepted input before any run pending',lambda:eq(classify_native_readiness(a,None,None,[],None,[q],None)['state'],'pending'))
ok('fresh actual-shaped active attachment without ready remains pending',lambda:eq(classify_native_readiness(a,r,b,[],None,[q],rid)['sessionReady'],False))
ok('matching session ready until current input issuance remains pending',lambda:eq(classify_native_readiness(a,r,b,[e],None,[q],rid)['state'],'pending'))
ok('only matching session receipt + active original issued input+run is ready',lambda:eq(classify_native_readiness(a,r,b,[e],t,[],rid)['turnId'],tid))
deny('no active original accepted input',lambda:classify_native_readiness(a,r,b,[],None,[],rid))
deny('unexpected other run',lambda:classify_native_readiness(a,r,b,[e],t,[],str(uuid.uuid4())))
deny('duplicate ready receipt',lambda:classify_native_readiness(a,r,b,[e,e],t,[],rid))
deny('stopped original run never ready',lambda:classify_native_readiness(a,{**r,'state':'stopped'},b,[e],t,[],rid))
deny('missing confirmed native binding never ready',lambda:classify_native_readiness(a,r,{**b,'native_id':None},[e],t,[],rid))
deny('mismatched session binding never ready',lambda:classify_native_readiness(a,r,b,[{**e,'payload':json.dumps({'runId':rid,'bindingId':'other','resumed':False,'background':False})}],t,[],rid))
deny('wrong original current turn run never ready',lambda:classify_native_readiness(a,r,b,[e],{**t,'run_id':'other'},[],rid))
# Reuse the ARCHIVED exact E3 plan record with the same actual validator.
archive=Path('/Users/liubu/hx/4.uprxiao/SmartDD/docs/里程碑/M17_多Agent编排/验收/证据/M17-M18_DEV92_20261209/A001-C1/evidence/continuation-original-rows.json')
assert dig(archive)=='1e7ed792c2eb485d2a915ee8d0797700afa891a1e31f69ace7f21dc4da0451e7'
raw=L(archive)['rawOriginalScopeTables'];op=next(r for r in raw['capability_resource_operations'] if r['operation_id']==x['actualKnownOrdinaryRunPlanProof']['operation_id']);oldrun=next(r for r in raw['capability_runs'] if r['run_id']==x['actualKnownOrdinaryRunPlanProof']['runId']);resources={r['resource_id']:r for r in raw['capability_resources']}
ok('archived real E3 exact application run metadata passes current E4 helper',lambda:verify_application_plan(op,oldrun,op['owner_store_id'],x['actualKnownOrdinaryRunPlanProof'],resources))
deny('different application plan owner does not pass',lambda:verify_application_plan(op,oldrun,'other',x['actualKnownOrdinaryRunPlanProof'],resources))
deny('different application plan identity does not pass',lambda:verify_application_plan({**op,'operation_id':'application-run-plan:other'},oldrun,op['owner_store_id'],x['actualKnownOrdinaryRunPlanProof'],resources))
out=E/'a001-e4-observer-preflight.json';assert not out.exists();out.write_text(json.dumps({'passed':True,'checks':checks,'actualArchivedC2TimingSHA256':known['proofSHA256'],'actualArchivedE3PlanSHA256':x['oldCompletedE3']['proofSHA256'],'pureSyntheticReadyNotAnActualNativeProof':True,'noOldDatabaseOpen':True,'noAppOrListenerOrNative':True,'sharedReadinessHelperSHA256':dig(D/'a001_native_readiness.py'),'sharedRunPlanHelperSHA256':dig(D/'a001_run_plan_contract.py')},indent=2)+'\n');print('PASS',len(checks),dig(out))
