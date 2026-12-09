#!/usr/bin/env python3
"""Read-only independent adjudication of the new physically closed synthetic I evidence."""
import hashlib,json,pathlib,sqlite3
P=pathlib.Path('/private/tmp/willyou-a028-green-e2-eBh73hko');D=P/'userData/smartdd.db';E=P/'evidence';C=P/'userData/cleanup-original.json'
sha=lambda b:hashlib.sha256(b).hexdigest();H=lambda f:sha(f.read_bytes());load=lambda f:json.loads(f.read_text())
canon=lambda x:sha(json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode())
proof=load(E/'coordinator-physical-close.json');cleanup=load(C)
assert proof['ownedTestPid']==cleanup['workerPid']==70674
assert proof['database']==str(D) and proof['physicalClosed'] and proof['psExit']==proof['lsofExactDatabaseExit']==1 and proof['sidecars']==[]
assert H(D)==proof['sha256']=='ed4a033e27ac44e1b8bbeedecc26e0b1a698566ca1aa1cf8861318f07e2bd92c'
assert D.stat().st_dev==proof['device']==16777231 and D.stat().st_ino==proof['inode']==437996878 and D.stat().st_size==proof['size']==2543616
assert not list(D.parent.glob('smartdd.db-*'));before=H(D)
assert cleanup['databaseClosed'] and not cleanup['walExists'] and not cleanup['shmExists']
assert cleanup['osNativeSpawnCount']==cleanup['actualAppLaunchCount']==cleanup['providerCalls']==0
assert cleanup['queueBeforeClose']==[] and cleanup['explicitQueueCancellationCount']==0
assert cleanup['finalCounts']==dict(activeRuns=0,openTurns=0,queuedDelegations=0,unresolvedAdmissions=0,secrets=0,providers=0)
files=sorted(E.glob('A028-green-0*.json'));assert len(files)==6
first,no_grant,grant,prepared,dispatch,end=map(load,files);key=first['key'];old=first['oldAttempt'];new=end['sameChildNewAttempt'];g=grant['actualDecision'];source=dispatch['newSource']
assert all(f['key']==key for f in [no_grant,grant,prepared,dispatch,end]);assert end['oldAttemptUnchanged']==old
assert first['oldGate']['status']=='BLOCKED' and first['awaitingTargetedDecision']['state']=='awaiting-user' and first['awaitingTargetedDecision']['decisionId'] is None
assert no_grant['before']==no_grant['after'] and no_grant['noTargetedGrant'] and '缺原尝试明确安全终态及受权续接凭据' in no_grant['actualNoGrantRefusal']
assert grant['before']==grant['after'] and grant['budgetBefore']==grant['budgetAfter'] and grant['ownAbsentTargetAndUntrustedRejected'] and grant['sameIntentIdempotent'] and grant['changedIntentAndSecondGrantRejected']
assert prepared['duplicateOriginalPreparation']['id']==prepared['prepared']['id']==new['id'] and prepared['budgetUnchanged'] and prepared['noNewNativeOrTask']
assert prepared['after']==dict(prepared['before'],attempts=prepared['before']['attempts']+1,handoffs=prepared['before']['handoffs']+1)
assert dispatch['actualOriginalResultManifestMatched'] and dispatch['originalTailExact'] and dispatch['requiredFullReadBeforeSubmit']['noWriteOrBudgetChange'] and '尚未实际读取本次必要的输入版本' in dispatch['requiredFullReadBeforeSubmit']['actualRefusal']
assert dispatch['oldPhysical']==dispatch['actualWorkspace'] and dispatch['oldControlledNativeBinding']==dispatch['newControlledNativeBinding'] and dispatch['newGeneration']>dispatch['oldGeneration']
assert end['actualCurrentGate']['status']=='PASS' and end['noIndependentReviewerInMinimalFixture'] and end['notActualSoftwareOrNativeHistory']
assert end['actualAppLaunches']==end['actualNativeSpawns']==end['actualProviders']==0
conn=sqlite3.connect(D.as_uri()+'?mode=ro',uri=True);conn.row_factory=sqlite3.Row;conn.execute('pragma query_only=ON')
rows=lambda sql,*args:[dict(x) for x in conn.execute(sql,args)];one=lambda sql,*args:rows(sql,*args)[0];count=lambda sql,*args:conn.execute(sql,args).fetchone()[0]
assert rows('pragma quick_check')==[{'quick_check':'ok'}]
actual=rows('SELECT * FROM bot_execution_attempts WHERE work_run_id=? ORDER BY ordinal',key['runId']);assert actual==[old,new]
assert old['state']==new['state']=='completed' and new['reason']=='missing-output-supplement' and new['previous_attempt_id']==old['id']
assert all(new[k]==old[k] for k in ['work_id','work_run_id','plan_revision_id','node_key','member_id','member_revision_id','contract_digest','input_digest','inputs_json','agent_task_id','delegation_id','source_actor_id','source_task_id'])
assert new['request_key']!=old['request_key'] and new['agent_attempt_id']!=old['agent_attempt_id'] and new['agent_turn_id']!=old['agent_turn_id']
assert count('SELECT count(*) FROM agent_tasks')==2 and count('SELECT count(*) FROM agent_delegations')==1 and count('SELECT count(*) FROM agent_delegation_attempts')==2
controls=rows('SELECT id,request_key,action,intent_digest,input_json,receipt_json FROM bot_work_decisions WHERE work_run_id=? ORDER BY rowid',key['runId']);assert [x['action'] for x in controls]==['continue','missing-output-supplement','pause']
assert controls[1]['id']==g['id'] and json.loads(controls[1]['receipt_json'])==g and json.loads(controls[1]['input_json'])==grant['actualTargetedRequest'] and canon(json.loads(controls[1]['input_json']))==controls[1]['intent_digest']
assert json.loads(controls[2]['receipt_json'])==end['cleanupOnlyPause']
assert one('SELECT state,ended_at FROM bot_work_runs WHERE id=?',key['runId'])=={'state':'paused','ended_at':None}
ev=rows("SELECT id,authority,causation_id,payload_json,kind FROM bot_work_events WHERE work_run_id=? AND kind IN ('missing-output-supplement-authorized','missing-output-supplement-reserved') ORDER BY seq",key['runId']);assert [x['kind'] for x in ev]==['missing-output-supplement-authorized','missing-output-supplement-reserved']
for got,expected in zip(ev,[grant['decisionEvent'],prepared['reserved']]):assert {k:v for k,v in got.items() if k!='kind'}==expected
fact=json.loads(ev[0]['payload_json']);reservation=json.loads(ev[1]['payload_json']);assert fact['digest']==canon(fact['fact']) and reservation['factDigest']==fact['digest'] and reservation['nextAttemptId']==new['id']
assert ev[0]['authority']=='local-user' and ev[1]['authority']=='host' and ev[0]['causation_id']==ev[1]['causation_id']==g['id']
turns=rows('SELECT task_id,turn_id,client_input_id,status FROM agent_turns');assert turns==cleanup['fixtureAudit']['turns'] and len(turns)==7 and all(t['status']=='completed' for t in turns)
childturns=rows('SELECT task_id,turn_id,client_input_id,status,run_id,native_turn_id,started_at,ended_at FROM agent_turns WHERE task_id=? ORDER BY rowid',key['childTaskId']);assert len(childturns)==2
assert [t['turn_id'] for t in childturns]==[old['agent_turn_id'],new['agent_turn_id']] and childturns[0]['client_input_id']==key['oldInputKey']
assert all(t['native_turn_id'].startswith('synthetic-turn:') and t['started_at'] and t['ended_at'] for t in childturns)
chain=rows('SELECT attempt_id,ordinal,child_turn_id,notified_at FROM agent_delegation_attempts WHERE delegation_id=? ORDER BY ordinal',key['delegationId']);assert [d['attempt_id'] for d in chain]==[old['agent_attempt_id'],new['agent_attempt_id']] and [d['child_turn_id'] for d in chain]==[old['agent_turn_id'],new['agent_turn_id']] and all(d['notified_at'] for d in chain)
delegation=one('SELECT child_task_id,parent_task_id,delivery_state,result_revision FROM agent_delegations WHERE delegation_id=?',key['delegationId']);assert delegation=={'child_task_id':key['childTaskId'],'parent_task_id':old['source_task_id'],'delivery_state':'delivered','result_revision':2}
results=rows('SELECT * FROM bot_actual_results WHERE work_run_id=? ORDER BY result_revision',key['runId']);assert len(results)==2
for idx,(r,v,attempt) in enumerate(zip(results,[end['oldResultRetained'],end['newResult']],[old,new]),1):
 assert r['id']==v['id'] and r['attempt_id']==v['attemptId']==attempt['id'] and r['task_id']==key['childTaskId'] and r['actual_attempt_id']==attempt['agent_attempt_id'] and r['result_revision']==idx
 assert json.loads(r['proof_json'])==v['proof'] and r['proof_digest']==canon(v['proof']) and r['state']==v['state']=='consumed' and v['retainedVerified'] and v['consumer']['verified']
 assert r['consumer_receipt_id']==v['consumer']['receiptId'] and r['consumed_at'] is not None
assert first['oldResult']['proof']==end['oldResultRetained']['proof'] and first['oldResult']['consumer']['receiptId']==end['oldResultRetained']['consumer']['receiptId']
assert results[0]['id']==fact['fact']['resultReceiptId']==reservation['originalResultReceiptId'] and results[0]['proof_digest']==fact['fact']['resultDigest']
# Independently read only the two exact original synthetic result artifacts.
raw=[]
for part in dispatch['priorRawInputRefs']:
 task=old['source_task_id'] if part['kind']=='receipt' else key['childTaskId'];item=part['originalRef'].split(':',1)[1]
 r=one('SELECT item_id,revision,payload_ref,type FROM agent_items WHERE task_id=? AND item_id=?',task,item);assert r['revision']==part['revision'] and r['type']==('notification' if part['kind']=='receipt' else 'assistant_message')
 obj=json.loads(r['payload_ref']);artifact=obj.get('artifact');body=r['payload_ref'].encode()
 if artifact:
  rel=f'{task}/{item}.r{r["revision"]}.json';assert artifact['file']==rel
  f=(D.parent/'agent-artifacts'/rel);assert f.resolve()==f and f.is_file();body=f.read_bytes();assert sha(body)==artifact['sha256'] and len(body)==artifact['bytes']
 assert sha(body)==part['digest']==part['actualReadDigest'] and len(body)==part['bytes']==part['actualReadBytes'] and part['readVerified']
 if part['kind']=='assistant-item':assert json.loads(body)['text']=='合成原资料已核，Count: 17。此回合回复结束。'
 raw.append({'partRef':part['originalRef'],'supplementRef':part['ref'],'taskId':task,'revision':r['revision'],'bytes':len(body),'sha256':sha(body),'kind':part['kind']})
assert len(raw)==2
# Exact physical private work area and sealed actual artifact bytes; no original project read.
ws=one('SELECT first_attempt_id,current_attempt_id,member_id,physical_path,device,inode FROM bot_private_workspaces WHERE work_run_id=?',key['runId']);physical=pathlib.Path(ws['physical_path']);assert physical.resolve()==physical and physical.is_relative_to(D.parent/'bot-private-attempts') and physical.is_dir()
assert ws['first_attempt_id']==old['id'] and ws['current_attempt_id']==new['id'] and ws['member_id']==old['member_id'] and str(physical.stat().st_dev)==ws['device']==dispatch['actualWorkspace']['device'] and str(physical.stat().st_ino)==ws['inode']==dispatch['actualWorkspace']['inode']
ref=end['actualArtifact'];v=one('SELECT * FROM bot_artifact_versions WHERE id=? AND artifact_id=?',ref['versionId'],ref['artifactId']);assert v['digest']==ref['digest'] and v['ordinal']==ref['ordinal']==1 and v['attempt_id']==new['id'] and v['git_proof_json'] is None and v['source_task_id']==key['childTaskId'] and v['source_turn_id']==new['agent_turn_id']
a=one('SELECT * FROM bot_artifacts WHERE id=?',ref['artifactId']);assert a['current_version_id']==v['id'] and a['work_run_id']==key['runId'] and a['output_key']=='out'
owner=one('SELECT id,project_id FROM bot_works WHERE id=?',key['workId']);ownerKey=canon({'kind':'work','id':owner['id'],'projectId':owner['project_id']});obj=one('SELECT id,owner_id,owner_kind,project_id,content_kind,digest,bytes FROM bot_content_objects WHERE id=?',v['content_id']);assert obj['owner_kind']=='work' and obj['owner_id']==key['workId'] and obj['project_id']==owner['project_id'] and obj['content_kind']=='artifact'
f=D.parent/'bot-work-content/objects'/ownerKey/obj['id'];assert f.resolve()==f and f.is_file();body=f.read_bytes();assert sha(body)==obj['digest']==ref['digest'] and len(body)==obj['bytes'];s=body.decode();assert 'Count: 17' in s and s.startswith('---\n');m=json.loads(s[4:s.index('\n---\n',4)])['metadata'];assert m['attemptId']==new['id'] and m['actualTaskId']==key['childTaskId'] and m['actualTurnId']==new['agent_turn_id'] and m['gitProof'] is None
receipt=end['actualEvidence'];e=one('SELECT * FROM bot_operation_evidence WHERE id=?',receipt['id']);assert e['attempt_id']==new['id'] and e['origin_task_id']==key['childTaskId'] and e['origin_turn_id']==new['agent_turn_id'] and e['operation_ref']==receipt['operationRef']==end['actualDeterministicVerification']['operationRef'] and json.loads(e['proof_json'])==receipt['proof']
assert receipt['proof']['observations'][0]['status']=='pass' and receipt['proof']['observations'][0]['target']==ref
oldOp=next(o for o in grant['budgetBefore']['operations'] if o['input']['turnId']==old['agent_turn_id']);newOp=dispatch['newBudgetOperation'];assert oldOp['id']!=newOp['id']
for op in (oldOp,newOp):
 b=one('SELECT * FROM bot_budget_operations WHERE id=?',op['id']);assert b['state']=='settled' and b['attempt_id']==op['attemptId'] and b['issued_at']==op['issuedAt'] and b['settled_at'] is not None
 assert json.loads(b['input_json'])==op['input'] and json.loads(b['quote_json'])==op['quote']
 if op==oldOp:assert json.loads(b['usage_json'])==op['usage']
assert count("SELECT count(*) FROM bot_budget_operations WHERE state IN ('reserved','issued','unknown')")==0
assert count('SELECT count(*) FROM bot_artifact_versions')==1 and count('SELECT count(*) FROM bot_review_receipts')==0 and count('SELECT count(*) FROM bot_operation_evidence')==1
runs=rows('SELECT run_id,task_id,state,ended_at FROM capability_runs');assert runs==cleanup['fixtureAudit']['runs'] and len(runs)==6 and all(r['state']=='stopped' and r['ended_at'] for r in runs)
cruns=rows('SELECT run_id,binding_id,generation FROM capability_runs WHERE task_id=? ORDER BY rowid',key['childTaskId']);assert [r['run_id'] for r in cruns]==[old['agent_run_id'],new['agent_run_id']] and cruns[0]['binding_id']==cruns[1]['binding_id']==dispatch['newControlledNativeBinding'] and cruns[1]['generation']>cruns[0]['generation']
admissions=rows('SELECT id,state,task_id,turn_id,run_id FROM bot_admissions ORDER BY sequence');assert admissions==cleanup['fixtureAudit']['admissions'] and len(admissions)==7 and all(a['state']=='released' for a in admissions)
assert count("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')")==count("SELECT count(*) FROM bot_admissions WHERE state IN ('queued','claimed','unknown')")==0
assert count('SELECT count(*) FROM agent_directory_queue')==count('SELECT count(*) FROM ai_providers')==count('SELECT count(*) FROM app_secrets')==count('SELECT count(*) FROM bot_native_profile_probes')==0
assert count("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind IN ('work-delivery-requested','work-delivery-verified')",key['runId'])==0
assert not list((P/'home').iterdir())
conn.close();assert H(D)==before and not list(D.parent.glob('smartdd.db-*'))
vtest=load(E/'vitest.json');assert vtest['numPassedTests']==1 and vtest['numFailedTests']==0
report={'scope':'independent ro exact candidate I (inert live-M14 event carrier, no true native qualifier/provider/App/ACL/Git). Actual local production SQLite/HostTools/result/quality/user-control and physical private files.', 'candidateManifestSHA256':'85fd76f59c957b250cd37fce44d87f2ae1b0d5e063d77d2e726a5ded9341d8fe','workerPid':cleanup['workerPid'],'dbPath':str(D),'dbBeforeAfterSameSHA256':before,'device':D.stat().st_dev,'inode':D.stat().st_ino,'coordinatorPhysicalProofSHA256':H(E/'coordinator-physical-close.json'),'sourceInputSHA256':H(P/'driver/source-input.json'),'fixtureSHA256':H(P/'driver/fixture.test.ts'),'vitestSHA256':H(E/'vitest.json'),'sixActualEvidenceFiles':{f.name:H(f) for f in files},'originalKey':key,'originalNoStructuredGateBlocked':True,'ordinaryContinueNoGrant':True,'targetedDecisionOnlyDurableNoIssue':g,'authorizedAndReservationExactOneEach':reservation,'sameSourceActorTaskDelegationMemberContract':True,'newAttemptId':new['id'],'newChildTurnId':new['agent_turn_id'],'controlledBindingAndGenerationsOnly':cruns,'exactOriginalRawDigestIndependentRead':raw,'incompleteReadRefusedWithoutWriteOrBudget':dispatch['requiredFullReadBeforeSubmit'],'physicalPrivateWorkspaceIdentityRetained':ws,'artifactImmutableBytes':{'ref':ref,'contentId':obj['id'],'sha256':sha(body),'bytes':len(body)},'actualOperationEvidenceId':e['id'],'currentDeterministicDocumentGatePASS':True,'twoOriginalConsumedResultRevisionsAndReceipts':[{k:r[k] for k in ('id','attempt_id','actual_attempt_id','result_revision','proof_digest','state','consumer_receipt_id')} for r in results],'oldChildBudgetUnchangedAndOneNewChildBudgetSettled':True,'businessFinalSafety':end['finalSafety'],'explicitCleanupOnlyPauseNotDelivery':True,'controlledIRegressionPassed':True,'formalA028AllLayersPassed':False,'formalBoundary':'Original A028 U/I/E requires true native ending/incorrect SHA/worktree and current legitimate submission. This closes exact local controlled-document missing-output recovery I, not real native/ACL/Git software positive or E. Prior negative evidence stands.', 'doNotReopenOrReissue':True}
out=E/'independent-closed-green.json';assert not out.exists();out.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n');out.chmod(0o600);print(out,H(out))
