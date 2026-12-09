"""Read-only readiness classification for the one own ordinary synthetic request.
An active process attachment is not a completed native session. Pending does not
authorize a response, a new request, a tool, any permission, or another launch.
"""
import hashlib,json,re
def sha(s):return hashlib.sha256(s.encode()).hexdigest()
def pending(task,run,t,reason):
 return {'state':'pending','taskId':task,'runId':None if run is None else run['run_id'],'turnId':None if t is None else t['turn_id'],'reason':reason,'sessionReady':False}
def classify_native_readiness(task,run,bind,ev,t,accepted,ui_run,*,expected_generation=1,expected_resumed=False):
 # Inputs originate from one immutable read transaction of the exact own scope.
 # This pure classifier is also replayed against retained evidence in preflight.
 if run is None:
  assert t is None and accepted and ui_run is None,'native-request-without-own-current-input'
  return pending(task,None,accepted[0],'accepted-before-own-run')
 assert run['task_id']==task and run['state'] in ('preparing','prepared','active'),'not-current-live-original-run'
 assert run['generation']==expected_generation and run['binding_mode']=='run' and run['binding_id'],'unexpected-native-generation'
 assert ui_run is None or ui_run==run['run_id'],'renderer-run-identity-mismatch'
 assert bind and bind['binding_id']==run['binding_id'] and bind['task_id']==task,'native-binding-scope-mismatch'
 assert len(ev)<=1,'duplicate-native-session-ready'
 if not ev:
  assert t is not None or accepted,'native-request-without-current-original-turn'
  return pending(task,run,t or accepted[0],'native-process-attached-before-session-ready')
 r=ev[0];meta=json.loads(r['payload']);assert r['task_id']==task and meta['runId']==run['run_id'] and meta['bindingId']==run['binding_id'] and meta['resumed'] is expected_resumed and meta['background'] is False,'native-session-ready-receipt-mismatch'
 assert bind['native_id'] and bind['native_confirmed_at'] and run['state']=='active' and run['pid'] and run['process_started_at'],'native-ready-without-confirmed-session'
 if t is None or ui_run is None:
  assert t is not None or accepted,'native-ready-without-active-or-accepted-input'
  return pending(task,run,t or accepted[0],'native-ready-await-original-turn-issuance')
 assert t['task_id']==task and t['run_id']==run['run_id'] and t['status'] in ('dispatching','started') and t['client_input_id'],'native-current-turn-mismatch'
 return {'state':'ready','taskId':task,'runId':run['run_id'],'turnId':t['turn_id'],'clientInputId':t['client_input_id'],'sessionReady':True,'bindingId':bind['binding_id'],'nativeId':bind['native_id'],'nativeTurnId':t['native_turn_id'],'sessionReadyPayloadSHA256':sha(r['payload']),'sessionReadyAt':r['created_at'],'generation':run['generation']}
