"""Readonly final audit of exactly our new closed controlled A028 case."""
from pathlib import Path
import json,hashlib,sqlite3,datetime
R=Path('/private/tmp/willyou-a028-dev99-missing-3itu_phm')
E=R/'evidence';D=R/'userData/smartdd.db'
h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
read=lambda p:json.loads(p.read_text())
assert R.resolve()==R and D.resolve()==D and D.is_file()
assert (E/'vitest.exit').read_text().strip()=='1'
v=read(E/'vitest.json');assert v['numFailedTests']==1 and v['numPassedTests']==0
a=read(E/'A028-01-actual-completed-no-structured-artifact.json')
b=read(E/'A028-02-explicit-user-continue-original-supplement.json')
c=read(E/'A028-03-closed-incomplete-original.json')
q=read(R/'userData/cleanup-original.json')
receipt=E/'coordinator-physical-close.json';physical=read(receipt)
st=D.stat();pid=q['workerPid']
assert q['databaseClosed'] and not q['walExists'] and not q['shmExists']
assert physical['workerPID']==pid and physical['dbPath']==str(D)
assert physical['psStatus']==1 and physical['lsofStatus']==1 and physical['psNoOutput'] and physical['lsofNoOutput']
assert physical['dbSHA256']==h(D) and physical['physicalDb']=={'device':str(st.st_dev),'inode':str(st.st_ino)}
assert not Path(str(D)+'-wal').exists() and not Path(str(D)+'-shm').exists()
assert a['originalKey']==b['originalKey']==c['originalKey'] and b['before']==b['after']
assert b['actualRefusal']=='缺原尝试明确安全终态及受权续接凭据' and b['actualAccepted'] is None and b['actualNewChildDispatched'] is False
assert a['actualCurrentGate']['status']=='BLOCKED' and c['originalStructuredMissing'] and not c['actualSupplementAllowed']
assert q['osNativeSpawnCount']==q['actualAppLaunchCount']==q['providerCalls']==0
before=h(D);s=sqlite3.connect(D.as_uri()+'?mode=ro',uri=True);s.row_factory=sqlite3.Row;s.execute('pragma query_only=ON')
def rows(sql,*p):return [dict(r) for r in s.execute(sql,p)]
def scalar(sql,*p):return s.execute(sql,p).fetchone()[0]
def one(sql,*p):
 r=rows(sql,*p);assert len(r)==1,(sql,r);return r[0]
assert scalar('PRAGMA integrity_check')=='ok' and not rows('PRAGMA foreign_key_check')
k=a['originalKey']
turn=one('SELECT task_id,turn_id,client_input_id,source_kind,status,run_id,native_turn_id,started_at,ended_at,accepted_at,input_ref FROM agent_turns WHERE task_id=? AND turn_id=?',k['taskId'],k['turnId'])
assert turn['client_input_id']==k['clientInputId'] and turn['accepted_at']==k['acceptedAt'] and hashlib.sha256(turn.pop('input_ref').encode()).hexdigest()==k['inputSHA256']
assert turn['status']=='completed' and turn['run_id']==a['originalControlledSource']['runId'] and turn['ended_at']
attempt=one('SELECT * FROM bot_execution_attempts WHERE id=?',k['attemptId'])
assert attempt==a['originalAttempt']==c['originalAttemptStillCompleted']
assert attempt['state']=='completed' and attempt['settled_at'] and attempt['agent_task_id']==k['taskId'] and attempt['agent_attempt_id']==k['agentAttemptId'] and attempt['request_key']==k['attemptRequestKey']
assert scalar('SELECT count(*) FROM bot_execution_attempts WHERE work_run_id=?',k['workRunId'])==1
run=one('SELECT id,work_id,state,version,current_plan_revision_id,ended_at FROM bot_work_runs WHERE id=?',k['workRunId'])
assert run['state']=='paused' and run['ended_at'] is None and run['work_id']==k['workId'] and run['current_plan_revision_id']==k['planId']
node=one('SELECT node_key,state,contract_digest,instance_id FROM bot_plan_nodes WHERE plan_revision_id=? AND node_key=?',k['planId'],attempt['node_key'])
assert node['contract_digest']==attempt['contract_digest'] and node['instance_id']==attempt['member_id']
ad=one('SELECT id,task_id,turn_id,state,run_id,budget_operation_id FROM bot_admissions WHERE task_id=? AND turn_id=?',k['taskId'],k['turnId'])
assert ad['state']=='released' and ad['id']==a['originalReleasedAdmission']['id']
result=one('SELECT id,task_id,attempt_id,actual_attempt_id,result_revision,state,consumer_receipt_id FROM bot_actual_results WHERE task_id=? AND actual_attempt_id=? AND result_revision=1',k['taskId'],k['agentAttemptId'])
assert result['state']=='consumed' and result['attempt_id']==k['attemptId'] and result['consumer_receipt_id']
decisions=rows('SELECT id,work_run_id,action,request_key,input_json,receipt_json FROM bot_work_decisions ORDER BY rowid')
assert [x['action'] for x in decisions]==['continue','pause'] and all(x['work_run_id']==k['workRunId'] for x in decisions)
assert decisions[0]['id']==b['actualUserContinueReceipt']['id'] and decisions[1]['id']==c['cleanupOnlyPause']['id']
assert scalar('SELECT count(*) FROM agent_turns WHERE task_id=?',k['taskId'])==1
assert scalar('SELECT count(*) FROM capability_runs WHERE task_id=?',k['taskId'])==1
assert scalar('SELECT count(*) FROM agent_delegation_attempts WHERE delegation_id=?',k['delegationId'])==1
assert scalar("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='native-dispatch-intent'",k['workRunId'])==1
assert scalar('SELECT count(*) FROM agent_turns WHERE client_input_id=?','bot-continue:'+decisions[0]['id'])==1
safety={
 'activeRuns':scalar('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL'),
 'openOrUnknownTurns':scalar("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')"),
 'queuedClaimedUnknownAdmissions':scalar("SELECT count(*) FROM bot_admissions WHERE state IN ('queued','claimed','unknown')"),
 'unresolvedAttempts':scalar("SELECT count(*) FROM bot_execution_attempts WHERE settled_at IS NULL OR state='unknown'"),
 'pendingDelegations':scalar("SELECT count(*) FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')"),
 'pendingLaunch':scalar("SELECT count(*) FROM bot_launch_preparations WHERE state='prepared'"),
 'directoryQueue':scalar('SELECT count(*) FROM agent_directory_queue'),
 'artifactVersions':scalar('SELECT count(*) FROM bot_artifact_versions'),
 'reviewReceipts':scalar('SELECT count(*) FROM bot_review_receipts'),
 'persistedNativeQualification':scalar('SELECT count(*) FROM bot_native_profile_probes'),
 'providers':scalar('SELECT count(*) FROM ai_providers'),
 'secrets':scalar('SELECT count(*) FROM app_secrets')}
assert all(x==0 for x in safety.values()),safety
s.close();assert h(D)==before and not Path(str(D)+'-wal').exists() and not Path(str(D)+'-shm').exists()
r={'scope':'A028 new controlled purely synthetic local I actual business-contract red; no actual native, model, Git, App or OS capability claim; never reopen/reissue','workerPID':pid,'actualWorkerExited':True,'noFileHolder':True,'coordinatorProofSHA':h(receipt),'databaseSHA256':before,'readOnlyBeforeAfterEqual':True,'physicalDb':physical['physicalDb'],'originalKey':k,'originalTurn':turn,'originalAttempt':attempt,'originalAdmission':ad,'originalResult':result,'work':run,'node':node,'decisions':decisions,'actualRefusal':b['actualRefusal'],'beforeAfterExact':b['before'],'finalSafety':safety,'uncompletedWorkPaused':True,'actualTestExit':1,'rootTestLastIntentionalContractAssertionFailed':True,'testSHA':h(R/'driver/fixture.test.ts'),'logSHA':h(E/'vitest.log'),'structuredEvidenceSHA':[h(E/x) for x in ['A028-01-actual-completed-no-structured-artifact.json','A028-02-explicit-user-continue-original-supplement.json','A028-03-closed-incomplete-original.json']],'createdAt':datetime.datetime.now(datetime.timezone.utc).isoformat()}
p=E/'A028-independent-closed-red.json';assert not p.exists();p.write_text(json.dumps(r,indent=2,ensure_ascii=False)+'\n')
print(p,h(p),safety)
