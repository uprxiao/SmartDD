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

def select_ordinary_run_chain(task,is_parent,runs,bind,turns,ui_run):
 """Pure selection, not authorization: only the current original owned run
 after immutable completed historical turns. Parent may legitimately keep
 several sequential original turns in the same run, or start a new generation.
 Never assume one task == one run, one run == one turn."""
 assert turns and all(t['task_id']==task and t['status'] in ('accepted','dispatching','started','completed') for t in turns),'unknown-or-failed-original-turn'
 assert len({t['turn_id']for t in turns})==len({t['client_input_id']for t in turns})==len(turns),'duplicate-original-turn-or-key'
 kinds=[t['source_kind']for t in turns]
 if is_parent:
  assert 1<=len(turns)<=3 and kinds[0]=='user' and all(k=='notification'for k in kinds[1:]),'unexpected-original-parent-input'
 else:assert len(turns)==1 and kinds==['delegation'],'unexpected-original-child-input'
 ordered=sorted(runs,key=lambda r:r['generation'])
 assert len(ordered)<= (3 if is_parent else 1),'unexpected-ordinary-run-count'
 assert [r['generation']for r in ordered]==list(range(1,len(ordered)+1)) and len({r['run_id']for r in ordered})==len(ordered),'original-run-generation-gap'
 ids={r['run_id']for r in ordered};assert ui_run is None or ui_run in ids,'renderer-run-identity-mismatch'
 assert all(t['run_id'] in ids if t['status']!='accepted' else t['run_id'] is None for t in turns),'original-turn-run-scope-mismatch'
 if not ordered:
  assert bind is None and ui_run is None and all(t['status']=='accepted'for t in turns),'original-runless-input-scope'
  return {'current':None,'history':[],'projectionRun':None}
 assert bind and bind['task_id']==task and all(r['task_id']==task and r['binding_id']==bind['binding_id'] and r['binding_mode']=='run' for r in ordered),'original-run-binding-scope'
 live=[r for r in ordered if r['state'] in ('preparing','prepared','active')]
 assert len(live)<=1 and (not live or live[0] is ordered[-1]),'multiple-or-out-of-order-active-runs'
 current=live[0] if live else None;hist=[r for r in ordered if r is not current]
 # Earlier ordinary run(s) must be fully known ended and all linked original
 # business turns completed. Multiple genuine sequential turns per run are OK.
 for r in hist:
  assert r['state']=='stopped' and r['revocation_state']=='revoked' and r['error_code'] is None and r['ended_at'],'historical-run-not-known-ended'
  ts=[t for t in turns if t['run_id']==r['run_id']];assert ts and all(t['status']=='completed' and t['native_turn_id'] and t['started_at'] and t['ended_at'] and r['started_at']<=t['started_at']<=t['ended_at']<=r['ended_at']for t in ts),'historical-run-unfinished-original-turn'
 for left,right in zip(ordered,ordered[1:]):
  assert left['ended_at'] and left['ended_at']<=right['started_at'],'overlapping-original-generations'
 gen={r['run_id']:r['generation']for r in ordered}
 issued=[t for t in turns if t['run_id']]
 assert [gen[t['run_id']]for t in issued]==sorted(gen[t['run_id']]for t in issued),'original-turn-generation-order'
 for x,y in zip(issued,issued[1:]):
  assert x['status']=='completed' and x['ended_at'] and (y['started_at'] is None or x['ended_at']<=y['started_at']),'original-turn-overlap-or-unfinished'
 if not current:assert any(t['status']=='accepted' for t in turns),'no-actual-current-or-queued-original-input'
 return {'current':current,'history':hist,'projectionRun':ui_run if current and ui_run==current['run_id'] else None}
