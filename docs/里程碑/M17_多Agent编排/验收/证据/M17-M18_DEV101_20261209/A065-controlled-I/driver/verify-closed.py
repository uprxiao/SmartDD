#!/usr/bin/env python3
"""Independent read-only check of the physically closed A065 controlled I root.
Retain the original synthetic unknown; never run App/reopen/issue.
"""
import hashlib,json,pathlib,sqlite3
P=pathlib.Path('/private/tmp/willyou-a065-codex-metering-prep-IL9C8DH8');D=P/'userData/smartdd.db';E=P/'evidence'
sha=lambda b:hashlib.sha256(b).hexdigest();H=lambda f:sha(f.read_bytes());load=lambda f:json.loads(f.read_text())
canon=lambda x:sha(json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode())
physical=load(E/'coordinator-physical-close.json');cleanup=load(E/'cleanup.json')
assert physical['originalTestPid']==cleanup['workerPid']==68634
assert physical['scope']==str(P) and physical['psExit']==physical['exactDatabaseHolderExit']==1 and physical['physicalStopped'] and physical['testExit']==0 and physical['sidecars']==[]
assert physical['dbSHA256']==H(D)=='690186957d3f5820be8ca119fa4baaeef715c71c928364c9d76473b7e39f6a58'
assert physical['dbDevice']==D.stat().st_dev==16777231 and physical['dbInode']==D.stat().st_ino==438148904 and D.stat().st_size==2359296
assert not list(D.parent.glob('smartdd.db-*'));before=H(D)
assert cleanup['databaseClosed'] and not cleanup['walExists'] and not cleanup['shmExists'] and cleanup['allCarriersClosed'] and cleanup['carrierInstances']==3 and cleanup['controlledNativeTurns']==4
assert all(cleanup[k]==0 for k in ['physicalNativeSpawns','AppLaunches','providerCalls','providerRows','secretRows','realNativeProbes','activeRuns'])
paths=sorted(E.glob('A065-0*.json'));assert len(paths)==3
positive,contrast,late=map(load,paths);main=positive['main'];other=contrast['other'];unknown=contrast['unknown'];assert late['main']==main
assert len({main['projectId'],other['projectId'],unknown['projectId']})==len({main['workId'],other['workId'],unknown['workId']})==len({main['taskId'],other['taskId'],unknown['taskId']})==3
assert positive['version']=='0.173.0' and positive['generation']==1
assert positive['original']['observedUsage']['tokens']=={'knownTokens':30,'knownOperations':2,'unknownOperations':0}
assert late['after']['observedUsage']['tokens']=={'knownTokens':0,'knownOperations':0,'unknownOperations':2}
assert late['after']['usedManagedTurns']==positive['original']['usedManagedTurns']==2
assert set(late['after']['conflictingOperations'])=={positive['first']['id'],positive['second']['id']}
assert late['original']['operations']==positive['original']['operations'] and [v['usage'] for v in late['after']['operations']]==[v['usage'] for v in positive['original']['operations']]
assert late['unrelatedWorkUnchanged'] and late['originalUnknownUnchanged'] and late['noAdditionalNativeIssue']
assert contrast['otherBefore']['observedUsage']['tokens']=={'knownTokens':5,'knownOperations':1,'unknownOperations':0}
assert contrast['unknownReceipt']['state']=='unknown' and contrast['unknownReceipt']['usage']['outcome']=='unknown'
for op in [positive['first'],positive['second'],contrast['knownUnrelatedOperation'],contrast['unknownReceipt']]:
 assert all(op['usage'][k] is None for k in ['estimateMicros','chargedMicros','currency'])
 assert op['quote']['hardEnforcement'] is None and op['quote']['hardMaximumMicros'] is None
conn=sqlite3.connect(D.as_uri()+'?mode=ro&immutable=1',uri=True);conn.row_factory=sqlite3.Row;conn.execute('pragma query_only=ON')
rows=lambda sql,*a:[dict(x) for x in conn.execute(sql,a)];one=lambda sql,*a:rows(sql,*a)[0];count=lambda sql,*a:conn.execute(sql,a).fetchone()[0]
assert rows('pragma quick_check')==[{'quick_check':'ok'}]
def events(scope,kind):
 return [{'seq':r['seq'],'body':json.loads(r['payload'])} for r in rows('SELECT seq,payload FROM agent_events WHERE task_id=? AND event_type=? ORDER BY seq',scope['taskId'],kind)]
ops=[(main,positive['first'],positive['firstTerminal']),(main,positive['second'],positive['secondTerminal']),(other,contrast['knownUnrelatedOperation'],None),(unknown,contrast['unknownReceipt'],contrast['unknownTerminal'])]
annual=[]
for scope,op,terminal_expected in ops:
 r=one('SELECT * FROM bot_budget_operations WHERE id=?',op['id']);assert r['work_id']==scope['workId'] and r['work_run_id']==scope['workRunId'] and r['attempt_id']==scope['attemptId']
 assert json.loads(r['request_json'])==op['input'] if 'request_json' in r else json.loads(r['input_json'])==op['input']
 assert json.loads(r['quote_json'])==op['quote'] and r['quote_digest']==canon(op['quote'])
 assert json.loads(r['usage_json'])==op['usage'] and r['usage_digest']==canon(op['usage']) and r['state']==op['state'] and r['issued_at']==op['issuedAt'] and r['settled_at']==op['settledAt']
 a=one('SELECT * FROM bot_admissions WHERE budget_operation_id=?',op['id']);assert a['work_id']==scope['workId'] and a['work_run_id']==scope['workRunId'] and a['attempt_id']==scope['attemptId'] and a['task_id']==scope['taskId'] and a['turn_id']==op['input']['turnId'] and json.loads(a['request_json'])==op['input']
 t=one('SELECT * FROM agent_turns WHERE turn_id=? AND task_id=?',a['turn_id'],scope['taskId']);assert t['run_id']==a['run_id'] and t['started_at'] and t['ended_at']
 e=one("SELECT seq,payload,created_at FROM agent_events WHERE task_id=? AND event_type='turn.ended' AND json_extract(payload,'$.turnId')=?",scope['taskId'],a['turn_id']);assert json.loads(e['payload'])['status']==t['status']
 identity={'taskId':scope['taskId'],'turnId':t['turn_id'],'runId':t['run_id'],'nativeTurnId':t['native_turn_id'],'status':t['status'],'startedAt':t['started_at'],'endedAt':t['ended_at'],'errorCode':t['error_code'],'eventSeq':e['seq'],'eventTime':e['created_at']}
 if terminal_expected:assert identity==terminal_expected
 assert op['usage']['originalReceiptId']==f"m14-turn-terminal:{t['turn_id']}:{e['seq']}" and op['usage']['originalDigest']==canon(identity)
 iss=rows("SELECT authority,payload_json FROM bot_work_events WHERE work_id=? AND kind='native-turn-issue-authorized' AND causation_id=?",scope['workId'],a['id']);assert len(iss)==1 and iss[0]['authority']=='host' and json.loads(iss[0]['payload_json'])=={'actualRunId':t['run_id'],'actualTurnId':t['turn_id']}
 run=one('SELECT run_id,binding_id,generation,task_id,driver_id,state,ended_at FROM capability_runs WHERE run_id=?',t['run_id']);assert run['state']=='stopped' and run['ended_at'] and run['task_id']==scope['taskId'] and run['driver_id']=='codex-app-server'
 bind=one('SELECT binding_id,native_id,native_confirmed_at,profile_id,driver_id FROM agent_bindings WHERE binding_id=?',run['binding_id']);assert bind['native_confirmed_at'] and bind['native_id'].startswith('controlled-thread-') and bind['profile_id']==positive['profile'] and bind['driver_id']=='codex-app-server'
 attempt=one('SELECT id,work_id,work_run_id,agent_task_id,delegation_id,agent_attempt_id,member_id,state FROM bot_execution_attempts WHERE id=?',scope['attemptId']);assert attempt['work_id']==scope['workId'] and attempt['work_run_id']==scope['workRunId'] and attempt['agent_task_id']==scope['taskId'] and attempt['delegation_id']==scope['delegationId'] and attempt['agent_attempt_id']==scope['agentAttemptId'] and attempt['member_id']==scope['memberId']
 if scope==unknown:
  assert t['status']=='unknown' and a['state']=='unknown' and op['state']=='unknown' and op['usage']['tokens'] is None and 'codexUsage' not in op['usage']
  assert len(events(scope,'turn.codex-usage-observed'))==1 and events(scope,'turn.codex-usage-sealed')==[]
 else:
  u=op['usage']['codexUsage'];assert t['status']=='completed' and a['state']=='released' and u['eventSeq']<e['seq'] and u['nativeThreadId']==bind['native_id'] and u['nativeTurnId']==t['native_turn_id'] and u['status']=='known'
  s=one("SELECT seq,payload FROM agent_events WHERE task_id=? AND event_type='turn.codex-usage-sealed' AND seq=?",scope['taskId'],u['eventSeq']);q=json.loads(s['payload']);assert q['taskId']==scope['taskId'] and q['turnId']==t['turn_id'] and q['runId']==run['run_id'] and q['bindingId']==run['binding_id'] and q['generation']==run['generation'] and q['nativeThreadId']==bind['native_id'] and q['nativeTurnId']==t['native_turn_id'] and q['profileId']==positive['profile'] and q['model']==positive['model'] and q['effort']=='high'
  assert q['digest']==u['digest']==canon({k:v for k,v in q.items() if k!='digest'}) and q['tokens']==op['usage']['tokens'] and q['baseline']==u['baseline']
  for part in q['samples']:
   o=one("SELECT payload FROM agent_events WHERE task_id=? AND event_type='turn.codex-usage-observed' AND seq=?",scope['taskId'],part['seq']);ob=json.loads(o['payload']);assert ob['turnId']==t['turn_id'] and ob['nativeTurnId']==t['native_turn_id'] and ob['digest']==part['digest']==canon(ob['sample'])
   assert ob['sample']['last']['cacheWriteInputTokens'] is None and ob['sample']['total']['cacheWriteInputTokens'] is None
 annual.append({'scope':scope['projectId'],'workId':scope['workId'],'workRunId':scope['workRunId'],'attemptId':scope['attemptId'],'budgetOperationId':op['id'],'admissionId':a['id'],'actualRun':run,'bindingId':bind['binding_id'],'nativeThreadId':bind['native_id'],'terminal':identity,'usage':op['usage'],'usageDigest':r['usage_digest']})
assert len({x['actualRun']['run_id'] for x in annual})==3 and annual[0]['actualRun']==annual[1]['actualRun'] and annual[0]['nativeThreadId']==annual[1]['nativeThreadId']
obs=events(main,'turn.codex-usage-observed');seals=events(main,'turn.codex-usage-sealed');terms=events(main,'turn.ended');conflicts=events(main,'turn.codex-usage-conflict')
assert obs==positive['actualObservations'] and seals==positive['actualSeals'] and terms==positive['terminal'] and conflicts==late['conflicts']
assert len(obs)==4 and len(seals)==2 and len(terms)==2 and len(conflicts)==1
assert [v['body']['sample']['last']['totalTokens'] for v in obs]==[11,12,4,3] and [v['body']['sample']['total']['totalTokens'] for v in obs]==[11,23,27,30]
assert seals[0]['body']['tokens']==23 and seals[1]['body']['tokens']==7 and seals[0]['body']['baseline']=='fresh-zero' and seals[0]['body']['previous'] is None and seals[1]['body']['baseline']=='previous-endpoint'
assert seals[1]['body']['previous']=={'turnId':seals[0]['body']['turnId'],'seq':seals[0]['seq'],'digest':seals[0]['body']['digest'],'terminalSeq':terms[0]['seq']}
assert all(seals[n]['seq']<terms[n]['seq'] for n in range(2)) and positive['visibleAtTerminal']==[{'turnId':terms[n]['body']['turnId'],'terminalSeq':terms[n]['seq'],'sealSeq':seals[n]['seq']} for n in range(2)]
conf=conflicts[0]['body'];assert conf['turnId']==annual[0]['terminal']['turnId'] and conf['nativeTurnId']==annual[0]['terminal']['nativeTurnId'] and conf['originalEventSeq']==seals[0]['seq'] and conf['originalDigest']==seals[0]['body']['digest'] and conf['candidateDigest']==canon(conf['candidateSample']) and conf['candidateSample']['total']['totalTokens']==24
assert events(main,'binding.codex-usage-gap')==[] and events(other,'turn.codex-usage-conflict')==[] and events(unknown,'turn.codex-usage-sealed')==[]
assert rows('SELECT id,state,usage_json,usage_digest,issued_at,settled_at FROM bot_budget_operations WHERE work_id=? ORDER BY rowid',main['workId'])==late['originalReceiptRowsUnchanged']
assert count("SELECT count(*) FROM bot_work_events WHERE kind='budget-receipt-conflict' AND causation_id=?",positive['first']['id'])==1
assert count("SELECT count(*) FROM bot_work_events WHERE kind='native-turn-issue-authorized'")==4 and count('SELECT count(*) FROM bot_budget_operations')==count('SELECT count(*) FROM bot_admissions')==4
assert count('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL')==0 and count("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started')")==0
assert rows("SELECT task_id,turn_id,status,error_code FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')")==cleanup['unresolvedBusinessRows']
assert rows("SELECT task_id,turn_id,state,run_id FROM bot_admissions WHERE state IN ('queued','claimed','unknown')")==cleanup['unresolvedAdmissions']
assert len(cleanup['unresolvedBusinessRows'])==len(cleanup['unresolvedAdmissions'])==1
assert count('SELECT count(*) FROM ai_providers')==count('SELECT count(*) FROM app_secrets')==count('SELECT count(*) FROM bot_native_profile_probes')==0
# Preserve the controlled accepted preconditions; this metering-only fixture
# never created a real DelegationService scheduler or claimed delivery.
works=rows('SELECT id,state,ended_at FROM bot_work_runs ORDER BY rowid');attempts=rows('SELECT id,state,agent_task_id FROM bot_execution_attempts ORDER BY rowid');delegations=rows('SELECT delegation_id,child_task_id,delivery_state FROM agent_delegations ORDER BY rowid')
assert len(works)==len(attempts)==len(delegations)==3
conn.close();assert H(D)==before and not list(D.parent.glob('smartdd.db-*'))
assert not list((P/'home').iterdir())
vitest=load(E/'vitest.json');assert vitest['numPassedTests']==1 and vitest['numFailedTests']==0
report={'scope':'independent read-only closed A065 controlled native numeric I, not actual Codex/Provider/ACL/App qualification','candidateManifestSHA256':'89d08e5a58a034db7dfdae41c8897da5e8c42231a627ba67b3fc8bea4738881b','schemaSHA256':'aba4f6c7e4a19b2b842c08ee793b57000c07dafd57b922ad0d8e7c76609108c2','workerPid':cleanup['workerPid'],'dbPath':str(D),'dbSHA256Unchanged':before,'device':D.stat().st_dev,'inode':D.stat().st_ino,'physicalClosureSHA256':H(E/'coordinator-physical-close.json'),'fixtureSHA256':H(P/'driver/fixture.test.ts'),'sourceInputSHA256':H(P/'driver/source-input.json'),'vitestSHA256':H(E/'vitest.json'),'threeActualStages':{p.name:H(p) for p in paths},'exactOriginalOperations':annual,'sameMainThreadGenerationTwoOriginalTurns':True,'actualDistinctSampleTotals':[11,23,27,30],'actualDeltas':[23,7],'originalMainKnownTokens':30,'actualLateConflictRetained':conflicts[0],'postConflictMainCurrentUsage':late['after']['observedUsage'],'oldUsageRowsUnchanged':True,'exactBudgetConflictCount':1,'independentOtherKnownTokens':5,'originalUnknownRetained':cleanup['unresolvedBusinessRows'][0],'physicalActiveRuns':0,'allCarriersClosed':True,'actualExternalProviderAppNativeSpawns':0,'controlledPreconditionNotDelivery':{'workRuns':works,'attempts':attempts,'delegationReceipts':delegations,'note':'Controlled accepted prerequisite only. No actual DelegationService/scheduler started and no business delivery asserted; never open these synthetic logical roots in an App.'},'formalA065Passed':False,'formalBoundary':'New Codex controlled I passed exact current source. True authorized native-provider observed nonempty usage and corresponding same-source App E remain unverified. No supplier charges or estimates inferred.','doNotReopenOrReissue':True}
out=E/'independent-closed-green.json';assert not out.exists();out.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n');out.chmod(0o600);print(out,H(out))
