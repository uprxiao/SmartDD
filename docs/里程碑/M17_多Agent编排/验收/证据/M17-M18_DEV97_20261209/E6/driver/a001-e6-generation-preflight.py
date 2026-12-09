"""Pure replay of exact retained E5 actual timeline and current selection.
Past E5 failed/pending state itself cannot resume. No old data or actual action."""
from pathlib import Path
import sys,json,hashlib,copy,uuid
from a001_native_readiness import classify_native_readiness,select_ordinary_run_chain
P=Path('/private/tmp/willyou-a001e6-dev87.KyUFQU');E=P/'evidence';D=P/'driver'
J=lambda f:json.loads(f.read_text());H=lambda f:hashlib.sha256(f.read_bytes()).hexdigest();compact=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'));sha=lambda s:hashlib.sha256(s.encode()).hexdigest()
old=J(E/'archived-E5-generation-proof.json');assert old['archiveSHA256']=='e44d563987a93e3d785d0c01c5884435f23f866f7a23daacebf0fa53e7349628'
a=old['oldParentUser']['task_id'];runs=sorted([r for r in old['oldRuns'] if r['task_id']==a],key=lambda r:r['generation']);r1,r2=runs
bind=next(b for b in old['oldBindings']if b['task_id']==a);t0=old['oldParentUser'];tw=old['oldWhite']['notificationTurn'];tg=old['oldGray']['notificationTurn']
assert [r['generation']for r in runs]==[1,2] and r1['binding_id']==r2['binding_id']==bind['binding_id'] and t0['status']=='completed' and tw['status']=='failed' and tg['status']=='accepted' and r1['ended_at']<r2['started_at']
checks=[]
def ok(n,f):f();checks.append({'name':n,'passed':True})
def bad(n,f):
 try:f()
 except AssertionError:checks.append({'name':n,'passed':True});return
 raise AssertionError('unexpected pure acceptance: '+n)
def eq(a,b):assert a==b
bad('old E5 closed failed/pending state cannot be selected as a new run',lambda:select_ordinary_run_chain(a,True,runs,bind,[t0,tw,tg],r2['run_id']))
# Pure as-of prefix at actual white native start, reconstructed only from
# archived original actual run/turn IDs and timestamps (not a live proof).
r2active={**r2,'state':'active','ended_at':None};twa={**tw,'status':'started','ended_at':None,'error_code':None}
ready=next(x for x in old['actualOldReadyProofs']if x['runId']==r2['run_id']);assert ready['resumed'] and ready['at']<tw['started_at']<tw['ended_at'] and ready['nativeId']==bind['native_id']
raw=compact({'runId':r2['run_id'],'bindingId':bind['binding_id'],'resumed':True,'background':False,'businessContext':'developer'});assert sha(raw)==ready['payloadSHA256']
ev={'task_id':a,'payload':raw,'created_at':ready['at']}
def actual_replay():
 sel=select_ordinary_run_chain(a,True,[r1,r2active],bind,[t0,twa,tg],r2['run_id'])
 assert sel['current']==r2active and sel['history']==[r1] and sel['projectionRun']==r2['run_id']
 v=classify_native_readiness(a,sel['current'],bind,[ev],twa,[tg],sel['projectionRun'],expected_generation=2,expected_resumed=True)
 assert v['state']=='ready' and v['nativeId']==bind['native_id'] and v['turnId']==tw['turn_id'] and v['sessionReadyPayloadSHA256']==ready['payloadSHA256']
ok('archived real E5 original gen1 completed + exact gen2 resumed/white native started as-of pure replay',actual_replay)
ok('stale but known original UI previous run must not ready current',lambda:eq(select_ordinary_run_chain(a,True,[r1,r2active],bind,[t0,twa,tg],r1['run_id'])['projectionRun'],None))
bad('unknown renderer current run stops',lambda:select_ordinary_run_chain(a,True,[r1,r2active],bind,[t0,twa,tg],'other'))
bad('wrong original binding stops',lambda:select_ordinary_run_chain(a,True,[r1,{**r2active,'binding_id':'other'}],bind,[t0,twa,tg],r2['run_id']))
bad('wrong historical unfinished turn stops',lambda:select_ordinary_run_chain(a,True,[r1,r2active],bind,[{**t0,'status':'failed'},twa,tg],r2['run_id']))
bad('unknown historical turn stops',lambda:select_ordinary_run_chain(a,True,[r1,r2active],bind,[{**t0,'status':'unknown'},twa,tg],r2['run_id']))
bad('competing active previous generation stops',lambda:select_ordinary_run_chain(a,True,[{**r1,'state':'active'},r2active],bind,[t0,twa,tg],r2['run_id']))
bad('generation gap stops',lambda:select_ordinary_run_chain(a,True,[r1,{**r2active,'generation':3}],bind,[t0,twa,tg],r2['run_id']))
bad('duplicate original turn key stops',lambda:select_ordinary_run_chain(a,True,[r1,r2active],bind,[t0,twa,{**tg,'client_input_id':twa['client_input_id']}],r2['run_id']))
# Source-only pure positive alternate: both notifications sequential on
# SAME legitimate gen2, or second notification on next gen3. No real action.
whiteCompleted={**tw,'status':'completed','error_code':None};grayActive={**tg,'status':'started','run_id':r2['run_id'],'native_turn_id':'pure-new-notification','started_at':'2026-12-08T19:54:31.800Z'}
ok('source-only same gen2 sequential two notifications',lambda:eq(select_ordinary_run_chain(a,True,[r1,r2active],bind,[t0,whiteCompleted,grayActive],r2['run_id'])['current']['run_id'],r2['run_id']))
r3={**r2active,'run_id':str(uuid.uuid4()),'generation':3,'started_at':'2026-12-08T19:54:32.100Z'};g3={**grayActive,'run_id':r3['run_id'],'started_at':'2026-12-08T19:54:32.200Z'}
ok('source-only legal gen3 second notification after earlier original completed',lambda:eq(select_ordinary_run_chain(a,True,[r1,r2,r3],bind,[t0,whiteCompleted,g3],r3['run_id'])['current']['generation'],3))
ok('source-only between actual old release and next original accepted waits',lambda:eq(select_ordinary_run_chain(a,True,[r1],bind,[t0,{**tw,'status':'accepted','run_id':None,'native_turn_id':None,'started_at':None,'ended_at':None,'error_code':None},tg],None)['current'],None))
bad('wrong extra user stops',lambda:select_ordinary_run_chain(a,True,[r1,r2active],bind,[t0,{**twa,'source_kind':'user'},tg],r2['run_id']))
bad('wrong run in original notification stops',lambda:select_ordinary_run_chain(a,True,[r1,r2active],bind,[t0,{**twa,'run_id':'other'},tg],r2['run_id']))
out=E/'a001-e6-generation-preflight.json';assert not out.exists();out.write_text(json.dumps({'passed':True,'checks':checks,'actualArchivedE5SHA256':old['archiveSHA256'],'oldActualClosedRejected':True,'actualGen2ReadyReceiptPayloadSHA256':ready['payloadSHA256'],'asOfReplayOnlyNotActualNative':True,'supportsSameRunSequentialOrNewGen3SourceOnly':True,'runtimeReadinessHelperSHA256':H(D/'a001_native_readiness.py'),'noAppOrOldBusinessOpen':True},indent=2)+'\n');print('PASS E5 actual generation as-of pure replay',len(checks),H(out))
