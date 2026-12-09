#!/usr/bin/env python3
"""Independent read-only evidence audit after coordinator physical closure.
No root reopen. Preserve the interrupted/unknown original continue state.
"""
import hashlib,json,pathlib,sqlite3
P=pathlib.Path('/private/tmp/willyou-a028-green-prep-xk38qujp');D=P/'userData/smartdd.db';E=P/'evidence';C=P/'userData/cleanup-original.json'
H=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
load=lambda f:json.loads(f.read_text())
proof=load(E/'coordinator-physical-close.json');cleanup=load(C);first=load(E/'A028-green-01-original-completed-missing.json');key=first['key']
assert proof['ownedTestPid']==cleanup['workerPid']==48259
assert proof['database']==str(D) and proof['psExit']==proof['lsofExactDatabaseExit']==1 and proof['physicalClosed'] and proof['sidecars']==[]
assert H(D)==proof['sha256']=='22443e39254272589091bb4edfe2ccd3dba8b907854c62c9fbf9403f32d4a0fc'
assert not list(D.parent.glob('smartdd.db-*')) and D.stat().st_dev==16777231 and D.stat().st_ino==437665594
assert cleanup['databaseClosed'] and not cleanup['walExists'] and not cleanup['shmExists']
assert cleanup['osNativeSpawnCount']==cleanup['actualAppLaunchCount']==cleanup['providerCalls']==0
assert cleanup['queueBeforeClose']==[] and cleanup['explicitQueueCancellationCount']==0
before=H(D)
conn=sqlite3.connect(D.as_uri()+'?mode=ro',uri=True);conn.execute('pragma query_only=ON');conn.row_factory=sqlite3.Row
rows=lambda sql,*args:[dict(x) for x in conn.execute(sql,args)]
count=lambda sql,*args:conn.execute(sql,args).fetchone()[0]
assert rows('pragma quick_check')==[{'quick_check':'ok'}]
original=rows('SELECT * FROM bot_execution_attempts WHERE id=? AND work_run_id=?',key['attemptId'],key['runId'])
assert len(original)==1 and original[0]==first['oldAttempt'];assert original[0]['state']=='completed'
assert count('SELECT count(*) FROM bot_execution_attempts WHERE work_run_id=?',key['runId'])==1
assert count('SELECT count(*) FROM agent_tasks')==first['counts']['actualTasks']==2
assert count('SELECT count(*) FROM agent_delegations')==1 and count('SELECT count(*) FROM agent_delegation_attempts')==1
assert count('SELECT count(*) FROM agent_turns WHERE task_id=?',key['childTaskId'])==1 and count('SELECT count(*) FROM capability_runs WHERE task_id=?',key['childTaskId'])==1
oldturn=rows('SELECT task_id,turn_id,client_input_id,status,accepted_at FROM agent_turns WHERE turn_id=?',key['oldTurnId'])
assert oldturn==[dict(task_id=key['childTaskId'],turn_id=key['oldTurnId'],client_input_id=key['oldInputKey'],status='completed',accepted_at=key['oldAcceptedAt'])]
results=rows('SELECT id,attempt_id,state FROM bot_actual_results WHERE work_run_id=?',key['runId']);assert results==[{'id':first['oldResult']['id'],'attempt_id':key['attemptId'],'state':'consumed'}]
assert first['oldResult']['retainedVerified'] and first['oldResult']['proof']['fullOutput']['complete'] and first['oldResult']['consumer']['verified']
assert first['awaitingTargetedDecision']['state']=='awaiting-user' and first['awaitingTargetedDecision']['decisionId'] is None
assert count('SELECT count(*) FROM bot_artifact_versions')==count('SELECT count(*) FROM bot_review_receipts')==0
assert count("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind IN ('missing-output-supplement-authorized','missing-output-supplement-reserved')",key['runId'])==0
controls=rows('SELECT id,request_key,action FROM bot_work_decisions WHERE work_run_id=?',key['runId']);assert len(controls)==1 and controls[0]['action']=='continue'
turns=rows('SELECT task_id,turn_id,client_input_id,status FROM agent_turns');assert turns==cleanup['fixtureAudit']['turns']
admissions=rows('SELECT id,state,task_id,turn_id,run_id FROM bot_admissions ORDER BY sequence');assert admissions==cleanup['fixtureAudit']['admissions']
unknown=[t for t in turns if t['status']=='unknown'];assert len(unknown)==1 and unknown[0]['client_input_id']=='bot-continue:'+controls[0]['id']
assert [a['turn_id'] for a in admissions if a['state']=='claimed']==[unknown[0]['turn_id']]
assert count('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL')==0
assert count("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started')")==0
assert count('SELECT count(*) FROM agent_directory_queue')==0
assert count("SELECT count(*) FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')")==0
assert count('SELECT count(*) FROM app_secrets')==count('SELECT count(*) FROM ai_providers')==count('SELECT count(*) FROM bot_native_profile_probes')==0
assert not list((P/'home').iterdir())
conn.close();assert H(D)==before and not list(D.parent.glob('smartdd.db-*'))
vitest=load(E/'vitest.json');assert vitest['numFailedTests']==1 and vitest['numPassedTests']==0
report={'scope':'independent read-only closed synthetic candidate red; no App/native/provider/Git; preserve unknown original continue', 'candidateManifestSHA256':'85fd76f59c957b250cd37fce44d87f2ae1b0d5e063d77d2e726a5ded9341d8fe','workerPid':cleanup['workerPid'],'dbPath':str(D),'dbBeforeAfterSameSHA256':before,'device':D.stat().st_dev,'inode':D.stat().st_ino,'coordinatorPhysicalProofSHA256':H(E/'coordinator-physical-close.json'),'fixtureSHA256':H(P/'driver/fixture.test.ts'),'vitestSHA256':H(E/'vitest.json'),'firstEvidenceSHA256':H(E/'A028-green-01-original-completed-missing.json'),'original':key,'originalCompletedConsumedAndMissing':True,'originalAttemptAndRawReceiptNoReplacement':True,'ordinaryContinueObservedStartedBeforeRed':True,'ordinaryContinueUnknownAfterCleanup':unknown[0],'ordinaryContinueClaimedAdmissionRetained':next(a for a in admissions if a['state']=='claimed'),'cleanupPhysicalClosed':True,'noSecondChildOrTargetedGrantOrReservation':True,'sourceFact':'context-runtime.ts omits optional missingOutputSupplement key when safeMissingOutputSupplementInput is null; test expected literal null, got undefined', 'redClassification':'test expectation mismatch before any targeted action; no target grant/reattempt positive evidence','totalFormalA028Pass':False,'doNotOpenOrReissueThisRoot':True}
out=E/'independent-closed-red.json';assert not out.exists();out.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n');out.chmod(0o600);print(out,H(out))
