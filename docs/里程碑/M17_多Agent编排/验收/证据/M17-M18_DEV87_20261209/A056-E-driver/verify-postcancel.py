#!/usr/bin/env python3
"""Read-only A056 true-App postcancel verifier. Run by coordinator on its exact E root.
This author has not run it or accessed the active App. It never issues any command to
App, queues, provider or processes. It reads only the released private seed DB.
"""
import argparse,datetime,hashlib,json,pathlib,re,sqlite3,sys
p=argparse.ArgumentParser();p.add_argument('--root',required=True);p.add_argument('--baseline-sha',required=True);p.add_argument('--mode',choices=('live','closed'),default='closed');p.add_argument('--reason',default='A056 本轮私有验收：取消原已受理、尚未发行的测试工作');a=p.parse_args()
D=pathlib.Path(a.root);assert D==pathlib.Path('/private/tmp/willyou-bot-development.g3HVpS/DEV87-A056-run.ojj0IS') and D.resolve()==D
U=D/'userData';db=U/'smartdd.db';seed=D/'evidence/immutable-e-seed.json';assert U.resolve()==U and db.resolve()==db and seed.resolve()==seed
J=lambda p:json.loads(p.read_text());h=lambda b:hashlib.sha256(b).hexdigest();sha=lambda p:h(p.read_bytes());canonical=lambda o:json.dumps(o,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()
assert a.baseline_sha=='c2e4e07df36598dca57e72863f1f1938bffff116dc4eb1d2e1fea8573fa18acc' and sha(seed)==a.baseline_sha
base=J(seed);assert base['sourceManifestSHA256']=='581abaa461b219bffcc139e7cf57ae3e64af7bf68a4488c67a5e43ab13c6eb95' and base['onlyIntentionalPendingOriginal'] and base['actualUICancelInputs']==0
t=base['target'];w=t['work'];old_turn=t['originalNeverIssuedTurn'];old_admission=t['originalAdmission'];old_attempt=t['originalAttempt'];old_del=t['originalDelegation'];work_id=w['work_id'];run_id=w['id'];child=old_turn['task_id'];lead=old_del['parent_task_id'];reason=a.reason
assert {x['task_id']for x in t['allOriginalBindings']}=={lead,child};assert len(base['independentScopedRowFingerprints'])==2
before=sha(db) if a.mode=='closed' else None;mtime=db.stat().st_mtime_ns if a.mode=='closed' else None
if a.mode=='closed':assert not db.with_name(db.name+'-wal').exists() and not db.with_name(db.name+'-shm').exists()
uri=db.as_uri()+'?mode=ro'+('&immutable=1' if a.mode=='closed' else '')
with sqlite3.connect(uri,uri=True,timeout=3) as c:
 c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');c.execute('BEGIN')
 def rows(q,*args):return [dict(r)for r in c.execute(q,args)]
 def one(q,*args):r=rows(q,*args);assert len(r)==1,(q,len(r));return r[0]
 def count(q,*args):return c.execute(q,args).fetchone()[0]
 def norm(rs):
  def enc(v):return {'bytesSHA256':h(v),'bytes':len(v)} if isinstance(v,bytes) else v
  data=[{k:enc(v) for k,v in r.items()}for r in rs];return {'count':len(rs),'sha256':h(canonical(data))}
 if a.mode=='closed':assert c.execute('PRAGMA integrity_check').fetchone()[0]=='ok' and not c.execute('PRAGMA foreign_key_check').fetchall()
 # Root startup verifier handles legitimate initial local resource metadata.
 # Nothing in this branch may create a business Run/turn or qualification.
 actual_counts={k:count('SELECT count(*) FROM '+table) for k,table in {'tasks':'tasks','agentRuns':'capability_runs','turns':'agent_turns','attempts':'bot_execution_attempts','admissions':'bot_admissions','budgetOperations':'bot_budget_operations','delegations':'agent_delegations','decisions':'bot_work_decisions','artifactVersions':'bot_artifact_versions','actualResults':'bot_actual_results'}.items()}
 for key in ('tasks','agentRuns','attempts','admissions','budgetOperations','delegations','artifactVersions'):assert actual_counts[key]==base['businessCountsBeforeApp'][key],(key,actual_counts[key])
 actual_work=one('SELECT id,work_id,project_id,team_id,state,version,ended_at FROM bot_work_runs WHERE id=?',run_id);assert {k:actual_work[k]for k in ('id','work_id','project_id','team_id')}=={k:w[k]for k in ('id','work_id','project_id','team_id')};assert actual_work['state']=='cancelled' and actual_work['version']==w['version']+2 and actual_work['ended_at'] is not None
 # The original explicit pause is unchanged; precisely one new local cancel.
 pause=one('SELECT id,work_run_id,action,receipt_json FROM bot_work_decisions WHERE id=?',t['explicitPauseReceipt']['id']);assert pause==t['explicitPauseReceipt']
 all_decisions=rows("SELECT id,work_run_id,request_key,intent_digest,action,input_json,receipt_json,created_at FROM bot_work_decisions WHERE action='cancel'");assert len(all_decisions)==1 and all_decisions[0]['work_run_id']==run_id;decision=all_decisions[0];di=json.loads(decision['input_json']);dr=json.loads(decision['receipt_json']);assert di['action']=='cancel' and di['workId']==work_id and di['workRunId']==run_id and di['projectId']==w['project_id'] and di['teamId']==w['team_id'] and di['expectedVersion']==w['version'] and di['reason']==reason;assert dr['id']==decision['id'] and dr['action']=='cancel' and dr['state']=='paused' and dr['version']==w['version']+1 and dr['pendingDrain'] is True and dr['reason']==reason
 assert actual_counts['decisions']==base['businessCountsBeforeApp']['decisions']+1
 final=one("SELECT id,seq,kind,authority,causation_id,payload_json,persisted_at FROM bot_work_events WHERE work_run_id=? AND kind='work-cancelled-after-drain'",run_id);assert final['authority']=='host' and final['causation_id']==decision['id'] and json.loads(final['payload_json'])['proof']['receiptId']=='m14-cancel:'+decision['id']
 user=one("SELECT id,seq,kind,authority,causation_id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind='work-user-decision' AND causation_id=?",run_id,decision['id']);assert user['authority']=='local-user' and user['seq']<final['seq']
 stop=rows("SELECT seq,causation_id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind='cancel-original-stop-intent' ORDER BY seq",run_id);assert len(stop)==2 and {json.loads(x['payload_json'])['taskId']for x in stop}=={lead,child};assert all(json.loads(x['payload_json'])['actualRunId'] is None for x in stop)
 assert count("SELECT count(*) FROM bot_work_events WHERE kind='work-cancelled-after-drain'")==1 and count("SELECT count(*) FROM bot_work_events WHERE kind='cancel-original-stop-intent'")==2
 # Original never-issued child remains the same exact task/turn/request.
 turn=one('SELECT turn_id,task_id,client_input_id,source_kind,status,run_id,native_turn_id,started_at,ended_at,error_code FROM agent_turns WHERE turn_id=?',old_turn['turn_id']);assert all(turn[k]==old_turn[k]for k in ('turn_id','task_id','client_input_id','source_kind')) and turn['status']=='canceled' and all(turn[k] is None for k in ('run_id','native_turn_id','started_at')) and turn['ended_at']
 admission=one('SELECT id,work_id,work_run_id,member_id,task_id,turn_id,attempt_id,state,run_id,budget_operation_id,reason FROM bot_admissions WHERE id=?',old_admission['id']);assert all(admission[k]==old_admission[k]for k in ('id','work_id','work_run_id','member_id','task_id','turn_id','attempt_id')) and admission['state']=='cancelled' and admission['run_id'] is None and admission['budget_operation_id'] is None
 attempt=one('SELECT id,work_id,work_run_id,member_id,agent_task_id,agent_attempt_id,agent_run_id,agent_turn_id,delegation_id,state,settled_at,terminal_json FROM bot_execution_attempts WHERE id=?',old_attempt['id']);assert all(attempt[k]==old_attempt[k]for k in ('id','work_id','work_run_id','member_id','agent_task_id','agent_attempt_id','delegation_id')) and attempt['agent_run_id'] is None and attempt['agent_turn_id']==turn['turn_id'] and attempt['state']=='cancelled' and attempt['settled_at'];terminal=json.loads(attempt['terminal_json']);assert terminal['kind']=='not-issued' and terminal['decisionId']==decision['id'] and terminal['turn_id']==turn['turn_id'] and terminal['task_id']==child
 assert count("SELECT count(*) FROM agent_events WHERE task_id=? AND event_type IN ('turn.dispatching','turn.started') AND json_extract(payload,'$.turnId')=?",child,turn['turn_id'])==0
 d=one('SELECT d.delegation_id,d.parent_task_id,d.child_task_id,d.delivery_state,d.result_revision,m.child_turn_id,m.attempt_id,m.notified_at FROM agent_delegations d JOIN agent_delegation_attempts m ON m.delegation_id=d.delegation_id WHERE d.delegation_id=? AND m.attempt_id=?',old_del['delegation_id'],old_del['attempt_id']);assert all(d[k]==old_del[k]for k in ('delegation_id','parent_task_id','child_task_id','child_turn_id','attempt_id')) and d['delivery_state']=='canceled'
 # Existing bind/actual parent execution history stays exactly intact.
 assert rows('SELECT * FROM bot_work_actor_bindings WHERE work_run_id=? ORDER BY rowid',run_id)==t['allOriginalBindings']
 assert rows('SELECT run_id,task_id,pid,process_started_at,state,ended_at,error_code FROM capability_runs WHERE task_id=? ORDER BY rowid',lead)==t['originalParentRuns']
 for old in t['originalParentTurns']:
  current=one('SELECT turn_id,task_id,client_input_id,source_kind,run_id,native_turn_id,status,started_at,ended_at FROM agent_turns WHERE turn_id=?',old['turn_id']);assert current==old
 for old in t['allOriginalAdmissions']:
  if old['task_id']==lead:assert one('SELECT id,work_id,work_run_id,task_id,turn_id,run_id,state,reason,budget_operation_id,drain_proof_json FROM bot_admissions WHERE id=?',old['id'])==old
 assert rows('SELECT * FROM bot_budget_operations WHERE work_id=? ORDER BY rowid',work_id)==t['originalParentBudgetOperations']
 # M14's result card may commit after the original cancellation event. It
 # belongs only to the exact original canceled child. Never claim consumed
 # if there was no model/native result. No fresh accepted input can remain.
 notices=rows('SELECT turn_id,task_id,client_input_id,source_kind,status,run_id,native_turn_id,started_at,accepted_at,ended_at,error_code FROM agent_turns WHERE task_id=? AND client_input_id=?',lead,'result-'+d['attempt_id']);assert len(notices)<=1
 late_events=rows("SELECT id,seq,work_run_id,kind,authority,causation_id,payload_json,persisted_at FROM bot_work_events WHERE kind='work-late-cancel-result-notification-retired'");assert len(late_events)<=1
 result_rows=rows('SELECT id,work_run_id,attempt_id,task_id,actual_attempt_id,result_revision,proof_digest,state,consumer_receipt_id FROM bot_actual_results WHERE work_run_id=?',run_id);assert len(result_rows)<=1
 arrival='not-observed-yet';late_info=None
 if d['notified_at'] is not None:
  assert d['result_revision']==1 and len(notices)==1 and len(result_rows)==1
  n=notices[0];res=result_rows[0];assert n['source_kind']=='notification' and n['task_id']==lead and n['status']=='canceled' and all(n[k] is None for k in ('run_id','native_turn_id','started_at')) and n['ended_at'];assert res['state']=='received' and res['consumer_receipt_id'] is None and res['actual_attempt_id']==d['attempt_id'] and res['attempt_id']==attempt['id'] and res['task_id']==child and res['result_revision']==1
  assert count('SELECT count(*) FROM bot_admissions WHERE turn_id=?',n['turn_id'])==count('SELECT count(*) FROM bot_budget_operations WHERE turn_id=?',n['turn_id'])==count("SELECT count(*) FROM agent_events WHERE task_id=? AND event_type IN ('turn.dispatching','turn.started') AND json_extract(payload,'$.turnId')=?",lead,n['turn_id'])==0
  accepted_ms=round(datetime.datetime.fromisoformat(n['accepted_at'].replace('Z','+00:00')).timestamp()*1000)
  if accepted_ms>final['persisted_at']:
   assert len(late_events)==1;event=late_events[0];expected={'decisionId':decision['id'],'taskId':lead,'turnId':n['turn_id'],'attemptId':d['attempt_id'],'originalChildTurnId':turn['turn_id']};assert event['work_run_id']==run_id and event['authority']=='host' and event['causation_id']==n['turn_id'] and json.loads(event['payload_json'])==expected and event['seq']>final['seq'];arrival='late-original-retired'
  elif late_events:
   # Same millisecond comparator ambiguity is settled by actual event data,
   # not by accepting arbitrary target or decision identities.
   assert accepted_ms==final['persisted_at'];event=late_events[0];assert event['work_run_id']==run_id and event['causation_id']==n['turn_id'] and json.loads(event['payload_json'])=={'decisionId':decision['id'],'taskId':lead,'turnId':n['turn_id'],'attemptId':d['attempt_id'],'originalChildTurnId':turn['turn_id']};arrival='same-ms-late-original-retired'
  else:arrival='arrived-before-final-cancelled-in-original-transaction'
  late_info={'notification':n,'originalRetainedResult':res,'retirementEvents':late_events};assert actual_counts['turns']==base['businessCountsBeforeApp']['turns']+1 and actual_counts['actualResults']==base['businessCountsBeforeApp']['actualResults']+1
 else:
  assert d['result_revision']==0 and not notices and not result_rows and not late_events;assert actual_counts['turns']==base['businessCountsBeforeApp']['turns'] and actual_counts['actualResults']==base['businessCountsBeforeApp']['actualResults']
 # Exactly the original independent two Work rows and 27 declared table
 # slices retain the prelaunch fingerprints. Never trust a summary or UI.
 independent={}
 for label,source in base['independentScopedRowFingerprints'].items():
  assert len(source)==27;actual={}
  for table,item in source.items():
   column=item['column'];assert re.fullmatch(r'[a-z_]+',table) and re.fullmatch(r'[a-z_]+',column);values=item['values'];assert values and all(isinstance(x,str)for x in values)
   query='SELECT * FROM '+table+' WHERE '+column+' IN ('+','.join('?'for _ in values)+') ORDER BY rowid';value=norm(rows(query,*values));assert value=={'count':item['count'],'sha256':item['sha256']},(label,table);actual[table]=value
  independent[label]=actual
 # These sixteen seed safety facts remain zero after the one allowed cancel.
 sq={'activeRuns':'SELECT count(*) FROM capability_runs WHERE ended_at IS NULL','activeProcessRecords':'SELECT count(*) FROM capability_run_processes WHERE ended_at IS NULL','activeActivities':'SELECT count(*) FROM capability_run_activities WHERE ended_at IS NULL','dispatchingStartedUnknown':"SELECT count(*) FROM agent_turns WHERE status IN ('dispatching','started','unknown')",'claimedOrUnknownAdmissions':"SELECT count(*) FROM bot_admissions WHERE state IN ('claimed','unknown')",'nativeProfileProbes':'SELECT count(*) FROM bot_native_profile_probes','providers':'SELECT count(*) FROM ai_providers','secrets':'SELECT count(*) FROM app_secrets','pendingCleanup':'SELECT count(*) FROM agent_pending_cleanup','pendingNativeRequests':'SELECT count(*) FROM agent_requests','activeDirectoryQueue':'SELECT count(*) FROM agent_directory_queue WHERE ended_at IS NULL','activeResourceLeases':'SELECT count(*) FROM capability_resource_leases WHERE ended_at IS NULL','incompleteGitIntents':"SELECT count(*) FROM agent_intents WHERE state<>'done'",'archivedWorkspaces':"SELECT count(*) FROM agent_workspaces WHERE state='archived'",'targetChildRunCount':'SELECT count(*) FROM capability_runs WHERE task_id=?','targetChildBudgetOperationCount':'SELECT count(*) FROM bot_budget_operations WHERE task_id=?'}
 safety={k:count(q,*([child] if k.startswith('targetChild') else []))for k,q in sq.items()};assert len(safety)==16 and all(v==0 for k,v in safety.items()if not(a.mode=='live' and k=='activeResourceLeases'))
 assert count("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')")==count("SELECT count(*) FROM bot_admissions WHERE state IN ('queued','claimed','unknown')")==count("SELECT count(*) FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')")==0
 assert count("SELECT count(*) FROM ai_tools WHERE login<>'none'")==0
 # Original Git/physical content is checked separately from startup local
 # resource registry/cache files. No original artifact should disappear.
 ws=one('SELECT workspace_id,child_task_id,repo_root,path,branch,base_commit,state FROM agent_workspaces WHERE child_task_id=?',child);assert ws==t['workspace']
 c.rollback()
physical_diffs=[]
for expected in base['allOwnedRegularUserDataFiles']:
 rel=pathlib.PurePosixPath(expected['path']);assert not rel.is_absolute() and '..' not in rel.parts;path=U/rel
 actual={'path':expected['path']}
 if path.exists() and path.resolve()==path and path.is_file():actual.update({'bytes':path.stat().st_size,'sha256':sha(path)})
 if actual!=expected:physical_diffs.append({'expected':expected,'actual':actual})
# Never silently waive a Git/index discrepancy. Coordinator can independently
# attribute a strictly legitimate metadata delta; this script reports red.
assert not physical_diffs,{'unexpectedOriginalPhysicalFileChanges':physical_diffs}
if a.mode=='closed':assert sha(db)==before and db.stat().st_mtime_ns==mtime and not db.with_name(db.name+'-wal').exists() and not db.with_name(db.name+'-shm').exists()
output={'status':'passed' if arrival!='not-observed-yet' else 'pending-original-result','classification':'independent database/physical facts only; coordinator actual UI click and package/PID must be proved separately','mode':a.mode,'baselineSHA256':a.baseline_sha,'work':actual_work,'cancelDecision':decision,'finalCancelEvent':final,'actualCancelStopIntents':stop,'originalNeverIssuedTurn':turn,'originalAdmission':admission,'originalAttempt':attempt,'originalM14Delegation':d,'originalResultArrival':arrival,'lateOriginal':late_info,'businessCounts':actual_counts,'safe16':safety,'localActiveLeasesAllowedOnlyLive':a.mode=='live','cancelDecisionCount':1,'openBusinessTurns':0,'independent27RowHashesPerWork':independent,'originalFileCount':len(base['allOwnedRegularUserDataFiles']),'originalFileDifferences':physical_diffs,'immutableDBBefore':before,'immutableDBAfter':sha(db) if a.mode=='closed' else None,'noNewRunOrBudgetIssue':True}
print(json.dumps(output,ensure_ascii=False,indent=2));sys.exit(0 if arrival!='not-observed-yet' else 2)
