from pathlib import Path
import json,hashlib,sqlite3,os,stat
R=Path('/private/tmp/willyou-a105-dev49-YryX25');frozen=Path('/private/tmp/willyou-bot-development.g3HVpS/DEV49-source');manifest=frozen.parent/'DEV49-source-manifest.json';asar=frozen.parent/'DEV49-release/mac-arm64/WillYou.app/Contents/Resources/app.asar'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
jsonhash=lambda v:hashlib.sha256(json.dumps(v,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()).hexdigest()
def dump(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
assert sha(manifest)=='ad142c3c3b2920d0b222fef8a0c9194b7b6785e6ebf63b519fe82288b9216133'
assert sha(asar)=='5a1a2a6e8ac1af0d2cbebe77f8eb09e23d5b56fb1157b0ef017953e23de925ab'
entries=json.loads(manifest.read_text())['overlay']+json.loads(manifest.read_text())['approvedAssets']
for e in entries:assert sha(R/'source'/e['path'])==sha(frozen/e['path'])==e['sha256'],e['path']
n=0
for base,dirs,files in os.walk(frozen,followlinks=False):
 dirs[:]=[d for d in dirs if not (Path(base)/d).is_symlink()]
 for file in files:
  a=Path(base)/file
  if a.is_symlink() or not a.is_file():continue
  b=R/'source'/a.relative_to(frozen);assert b.is_file() and not b.is_symlink() and sha(a)==sha(b),str(a)
  n+=1
relevant=['src/main/core/bots/work-runtime.ts','src/main/core/bots/result-service.ts','src/main/core/bots/m14-result-authority.ts','src/main/core/bots/m14-terminal-result-consumer.ts','src/main/core/bots/quality-service.ts','src/main/core/bots/quality-engine.ts','src/main/core/bots/attempt-service.ts','src/main/core/bots/execution-controller.ts','src/main/core/bots/context-runtime.ts','src/main/core/agent/delegation-service.ts','src/main/core/agent/agent-store.ts','src/main/core/agent/agent-run-service.ts','src/main/core/agent/timeline.ts','src/main/core/agent/assistant-stream.ts','src/renderer/features/bots/work-group.tsx']
source={'sourceName':'DEV49-source','releaseName':'DEV49-release','manifestSHA256':sha(manifest),'asarSHA256':sha(asar),'checkedOverlayAndAssets':len(entries),'allFrozenRegularFilesUnchanged':True,'checkedFrozenRegularFiles':n,'relevantProductionSHA256':{k:sha(frozen/k) for k in relevant},'controlledHostSHA256':hashlib.sha256(b'controlled-test-build').hexdigest(),'actualHostSHA256':'7e1665ea8ec9167b7c027da65e5cb0a66e17af8c7b022036c3db5e0b9c0c9050','firstProofTestSHA256':sha(R/'not-required-1-private-source.ts'),'combinedTestSHA256':sha(R/'source/src/main/core/bots/a105-dev49-private.test.ts')}
assert source['firstProofTestSHA256']=='894cf2d29410f5f23f2dd6de1803149a3930ab7a366fae10c489440ffcfee616'
assert source['combinedTestSHA256']=='649df5adb4d6199557d29fb12d2e01a66c91add17462256b0c9e07d3cc1a919b'
assert int((R/'not-required-1.exit').read_text())==int((R/'combined-1.exit').read_text())==0
for t in ['not-required-vitest-1.json','combined-vitest-1.json']:
 report=json.loads((R/t).read_text());assert report['numPassedTests']==1 and report['numFailedTests']==0
protected=['bot_works','bot_work_runs','bot_requirement_revisions','bot_work_confirmations','bot_plan_revisions','bot_plan_nodes','bot_execution_attempts','bot_artifacts','bot_artifact_versions','bot_review_receipts','bot_operation_evidence','bot_actual_results','bot_handoffs','bot_work_actor_bindings','bot_budget_revisions','bot_budget_operations','bot_admissions','bot_work_decisions','bot_work_events','bot_native_profile_probes','agent_tasks','agent_delegation_attempts','agent_turns','agent_items','agent_delegations','capability_runs','app_secrets','ai_providers']
q={'activeNativeRuns':('capability_runs','ended_at IS NULL'),'nativeProcessRows':('capability_run_processes','1=1'),'openAgentTurns':('agent_turns',"status IN ('accepted','dispatching','started')"),'pendingDelegations':('agent_delegations',"delivery_state IN ('queued','running','queued_for_parent')"),'unresolvedBotAdmissions':('bot_admissions',"state IN ('queued','claimed','unknown')"),'unknownAttempts':('bot_execution_attempts',"state='unknown'"),'unsettledAttempts':('bot_execution_attempts','settled_at IS NULL'),'activeOrQueuedDirectory':('agent_directory_queue',"state IN ('active','queued')"),'agentRequests':('agent_requests','1=1'),'resourceLeases':('capability_resource_leases','ended_at IS NULL'),'activeGroupQuestionAdmissions':('bot_group_question_admissions',"state IN ('queued','claimed','unknown')"),'activeProfileProbes':('bot_native_profile_probes',"state='running'"),'preparedLaunches':('bot_launch_preparations',"state='prepared'"),'uncommittedContentOperations':('bot_content_operations',"state='prepared'"),'secrets':('app_secrets','1=1'),'providers':('ai_providers','1=1'),'pendingAssignableNodes':('bot_plan_nodes',"state IN ('pending','claimed','in-flight','waiting-resource')")}
assert len(q)==17

def audit(records,case):
 data=Path(records[0]['fixtureRoot']).resolve();assert data.parent.parent==R/'tmp' and data.name=='userData' and data.parent.name.startswith('case-');assert all(Path(r['fixtureRoot']).resolve()==data for r in records)
 db=data/'smartdd.db';cleanup=json.loads((data/'cleanup-receipt.json').read_text());assert cleanup['root']==str(data) and cleanup['databaseClosed'] and cleanup['osNativeSpawnCount']==cleanup['actualAppLaunchCount']==cleanup['providerCalls']==0
 assert all(v==0 for v in cleanup['finalCounts'].values()) and not cleanup['walExists'] and not cleanup['shmExists'];assert not Path(str(db)+'-wal').exists() and not Path(str(db)+'-shm').exists()
 before=sha(db);dbIdentity={'device':str(db.stat().st_dev),'inode':str(db.stat().st_ino),'bytes':db.stat().st_size};ds=data.stat();conn=sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True);conn.row_factory=sqlite3.Row;conn.execute('pragma query_only=ON')
 def rows(sql,*args):return [dict(x) for x in conn.execute(sql,args)]
 def one(sql,*args):return conn.execute(sql,args).fetchone()[0]
 assert one('pragma integrity_check')=='ok' and not rows('pragma foreign_key_check')
 safety={name:one(f'SELECT count(*) FROM {t} WHERE {w}') for name,(t,w) in q.items()};assert all(v==0 for v in safety.values()),safety
 assert one("select count(*) from bot_actual_results where state='unknown'")==0
 allWorkRuns=rows('SELECT id,work_id,project_id,team_id,state,ended_at,version,current_plan_revision_id,current_plan_digest FROM bot_work_runs ORDER BY rowid');assert len(allWorkRuns)==len(records) and all(w['state']=='paused' for w in allWorkRuns)
 terminal=rows('SELECT run_id,task_id,state,ended_at,pid FROM capability_runs');assert all(v['ended_at'] for v in terminal)
 profiles=rows('SELECT request_id,profile_id,model,effort,host_contract,state FROM bot_native_profile_probes');assert profiles and all(x['host_contract']==source['controlledHostSHA256'] and x['host_contract']!=source['actualHostSHA256'] for x in profiles)
 allDelegations=rows('SELECT delegation_id,parent_task_id,child_task_id,result_revision,delivery_state FROM agent_delegations ORDER BY rowid')
 expectedDelegations={v['delegation_id']:v for d in records for v in d['drain']['relations']};expectedFailed={d['never']['delegation_id'] for d in records if 'wanted' in d};assert {v['delegation_id'] for v in allDelegations}==set(expectedDelegations)
 for v in allDelegations:
  assert {k:v[k] for k in expectedDelegations[v['delegation_id']]}==expectedDelegations[v['delegation_id']];assert v['delivery_state']==('failed' if v['delegation_id'] in expectedFailed else 'delivered'),v

 def content_loc(ref):
  matches=list((data/'bot-work-content'/'objects').glob('*/'+ref['id']));assert len(matches)==1;v=matches[0]
  assert v.resolve().is_relative_to(data) and not v.is_symlink() and v.stat().st_size==ref['bytes'] and sha(v)==ref['digest']
  return {'path':str(v),'ref':ref,'actualSHA256':sha(v),'actualBytes':v.stat().st_size}
 def physical_raw(raw):
  p=Path(raw['path']).resolve();assert p.is_relative_to(data/'agent-artifacts');assert not p.is_symlink() and p.stat().st_size==raw['bytes'] and sha(p)==raw['digest'];return {'path':str(p),'bytes':p.stat().st_size,'sha256':sha(p),'itemId':raw['itemId'],'revision':raw['revision'],'textDigest':raw['textDigest']}
 works=[]
 for d in records:
  run=next(x for x in allWorkRuns if x['id']==d['runId']);assert run['work_id']==d['workId'] and run['project_id']==d['scope']['projectId'] and run['team_id']==d['scope']['teamId']
  scope={'projectId':run['project_id'],'teamId':run['team_id'],'workId':run['work_id'],'workRunId':run['id']}
  req=rows('SELECT id,content_json,digest FROM bot_requirement_revisions WHERE work_id=?',d['workId']);assert len(req)==1;req=req[0];metadata=json.loads(req['content_json']);loc=content_loc(metadata['content']);conf=rows('SELECT id,requirement_revision_id,requirement_digest FROM bot_work_confirmations WHERE work_id=?',d['workId']);assert len(conf)==1 and conf[0]['requirement_revision_id']==req['id'] and conf[0]['requirement_digest']==req['digest']
  attempts=rows('SELECT id,node_key,ordinal,state,reason,member_id,member_revision_id,request_key,agent_task_id,agent_run_id,agent_turn_id,agent_attempt_id,delegation_id,settled_at FROM bot_execution_attempts WHERE work_run_id=? ORDER BY node_key,ordinal',d['runId']);assert len(attempts)==3 and all(x['settled_at'] for x in attempts)
  nodes=rows('SELECT node_key,state,version,instance_id FROM bot_plan_nodes WHERE work_run_id=? ORDER BY node_key',d['runId']);assert all(v['state'] in ['complete','failed','blocked','cancelled'] for v in nodes)
  arts=[]
  for a in rows('SELECT a.id artifact_id,a.node_key,a.output_key,a.current_version_id,v.id version_id,v.ordinal,v.attempt_id,v.digest,v.content_ref_json,v.source_task_id,v.source_run_id,v.source_turn_id,v.artifact_type,v.relative_path FROM bot_artifacts a JOIN bot_artifact_versions v ON v.artifact_id=a.id WHERE a.work_run_id=? ORDER BY a.node_key,a.output_key,v.ordinal',run['id']):
   ref={'artifactId':a['artifact_id'],'versionId':a['version_id'],'ordinal':a['ordinal'],'digest':a['digest']};a['ref']=ref;a['current']=a['version_id']==a['current_version_id'];a['physicalOriginal']=content_loc(json.loads(a.pop('content_ref_json')));arts.append(a)
  reviews=rows('SELECT id,attempt_id,target_artifact_id,target_version_id,target_digest,reviewer_id,report_version_id,verdict FROM bot_review_receipts WHERE work_run_id=? ORDER BY created_at,rowid',run['id'])
  results=[]
  for a in rows('SELECT id,attempt_id,task_id,actual_attempt_id,result_revision,proof_json,proof_digest,state,consumer_key,consumer_digest,consumer_receipt_id,created_at,consumed_at FROM bot_actual_results WHERE work_run_id=? ORDER BY created_at,rowid',run['id']):
   actual=next(x for x in d['results'] if x['id']==a['id']);assert actual['attemptId']==a['attempt_id'] and actual['state']==a['state'] and actual['proof']==json.loads(a['proof_json']);assert a['consumer_receipt_id']==(actual['consumer']['receiptId'] if actual['consumer'] else None)
   a['proof']=json.loads(a.pop('proof_json'));a['preCloseActualHostRetainedVerified']=actual['retainedVerified'];a['preCloseActualHostConsumer']=actual['consumer'];results.append(a)
  assert len(results)==3
  events=rows("SELECT id,seq,kind,causation_id,authority,payload_json FROM bot_work_events WHERE work_run_id=? AND kind IN ('actual-result-observed','actual-result-consumed','node-gate-observed','work-user-decision','work-delivery-requested','work-delivery-verified','native-not-issued-terminal-verified') ORDER BY seq",run['id']);assert len([e for e in events if e['kind']=='work-user-decision'])==1 and all(not e['kind'].startswith('work-delivery') for e in events)
  decision=rows('SELECT id,request_key,action,input_json,receipt_json FROM bot_work_decisions WHERE work_run_id=?',run['id']);assert len(decision)==1 and decision[0]['id']==d['decision']['id'] and decision[0]['action']=='pause'
  if 'wanted' in d:
   assert len(reviews)==1 and reviews[0]['verdict']=='FAIL';assert [x['state'] for x in results]==['consumed']*3
   exact=next(x for x in attempts if x['node_key']=='participant-note');assert exact['agent_run_id'] is None and exact['state']=='failed';assert all(q['member_id']!=exact['member_id'] for q in attempts if q['agent_run_id'] is not None)
   assert any(g['status']=='NOT_REQUIRED' and g['key']==d['wanted'] and g['receiptId'] is None for g in d['gates']);assert any(e['kind']=='node-gate-observed' and any(g.get('status')=='NOT_REQUIRED' and g.get('key')==d['wanted'] for g in json.loads(e['payload_json']).get('gates',[])) for e in events)
   extra={'actualGateHostI':d['gates'],'beforeActualCondition':d['before'],'ruleId':d['ruleId'],'conditionKey':d['wanted'],'actualParticipants':d['participants'],'knownNeverIssued':exact,'originalMandatoryReview':reviews[0],'qualityHostI':d['readiness'],'expectedUI':['当前同一out精确门分别FAIL和NOT_REQUIRED（不适用，不是审核PASS），原receipt确切、无交付；原额外角色只一个安全失败/未发行、无Run，非在途。']}
  else:
   assert [x['state'] for x in results]==['consumed','consumed','received'];assert [x['result_revision'] for x in results]==[2,1,1];assert results[0]['task_id']==results[1]['task_id'] and results[0]['actual_attempt_id']!=results[1]['actual_attempt_id'];assert results[2]['proof']['status']=='received' and results[2]['proof']['fullOutput']['complete'] is False and results[2]['consumer_receipt_id'] is None
   qa=d['partial'];part=rows('SELECT item_id,task_id,run_id,turn_id,type,terminal_state,payload_ref FROM agent_items WHERE item_id=?',qa['rawPartial'][0]['item_id']);assert len(part)==1 and part[0]['terminal_state']=='unconfirmed' and json.loads(part[0]['payload_ref'])['streamPartial'] is True;assert part[0]['task_id']==qa['taskId']
   partialAttempt=next(x for x in attempts if x['id']==qa['attempt']);assert partialAttempt['state']=='completed' and partialAttempt['settled_at'] and one('select status from agent_turns where turn_id=?',partialAttempt['agent_turn_id'])=='completed'
   extra={'rawFiles':[physical_raw(d['raw1']),physical_raw(d['raw2'])],'resultOrder':[2,1],'manifests':d['manifests'],'partialOriginal':{'attempt':partialAttempt,'rawItem':part[0],'sourceIncomplete':True,'trueUnknown':False,'originalResult':d['partial']['originalResult']},'qualityHostI':d['finalGate'],'expectedUI':['作者原Task当前/共2，最新V2合法文档Count17、当前节点PASS；当前及旧原真实resultRevision 2/1仅宿主attempt-terminal机械消费，两准确完整原件，不冒专业通过。','另一真实已完成原Task单次（无历史选择），原assistant item仍未完整/未确认，原结果received、完整原件待核、无实际消费，不是UNKNOWN在途；该必要节点BLOCKED、整体不得交付。']}
  works.append({'scope':scope,'workOrigin':d['scope'],'workTitle':d['title'],'teamName':d['teamName'],'workRun':run,'requirement':{'id':req['id'],'digest':req['digest'],'confirmation':conf[0],'physicalOriginal':loc},'attempts':attempts,'artifacts':arts,'reviews':reviews,'results':results,'nodes':nodes,'userDecisions':decision,'originalEvents':events,'rpcReadOnly':{'attempts':scope,'attemptTimeline':[{'scope':scope,'attemptId':a['id']} for a in attempts],'attemptOutcomes':[{'scope':scope,'attemptId':a['id']} for a in attempts],'results':scope,'artifacts':scope,'artifact':[{'scope':scope,'ref':a['ref']} for a in arts],'artifactQuality':[{'scope':scope,'ref':a['ref']} for a in arts if a['current']],'artifactHistory':[{'scope':scope,'artifactId':aid} for aid in sorted({a['artifact_id'] for a in arts})],'deliveryReadiness':scope},**extra})
 tableHashes={}
 for t in protected:
  vals=rows('SELECT * FROM '+t+' ORDER BY rowid');tableHashes[t]={'rows':len(vals),'sha256CanonicalPython':jsonhash(vals)}
 conn.close();assert sha(db)==before and not Path(str(db)+'-wal').exists() and not Path(str(db)+'-shm').exists()
 home=data.parent/'home';home.mkdir(mode=0o700,exist_ok=True);assert not list(home.iterdir());hs=home.stat();assert stat.S_IMODE(hs.st_mode)==0o700
 out={'case':case,'source':source,'physicalUserData':str(data),'physicalHome':str(home),'homeIdentity':{'device':str(hs.st_dev),'inode':str(hs.st_ino),'mode':oct(stat.S_IMODE(hs.st_mode))},'userDataIdentity':{'device':str(ds.st_dev),'inode':str(ds.st_ino)},'physicalDB':str(db),'physicalDBIdentity':dbIdentity,'dbSHA256':before,'queryOnlyImmutableUnchanged':True,'integrityAndFK':'ok','safeESeedControlledOnly':True,'actualNativeNotClaimed':True,'zeroActualUnknownResults':True,'safetyCounts':safety,'protectedTableHashes':tableHashes,'protectedHashFormat':'SHA256 UTF8 json.dumps(rows, sort_keys=True,separators=(\",\",\":\"),ensure_ascii=False) ordered by rowid','workCount':len(works),'works':works,'profileProbesControlledNotActual':profiles,'cleanupReceipt':str(data/'cleanup-receipt.json'),'terminalControlledRuns':terminal,'delegations':allDelegations,'evidenceBoundary':'No actual App/provider/native process. Both WorkRuns paused by actual local-user controller; no current scheduler can issue. Use only with exact package/source recheck; never click continue/cancel/new native/profile action. If package changes, recheck current raw and NR/contracts before E; preserve this physical DB.'}
 dump(R/f'e-seed-{case}.json',out)
 return out

single=json.loads((R/'evidence/not-required.json').read_text());cond=json.loads((R/'evidence/combined-not-required.json').read_text());raw=json.loads((R/'evidence/combined-raw.json').read_text());assert single['fixtureRoot']!=cond['fixtureRoot']
s=audit([single],'standalone-not-required');result=audit([cond,raw],'combined');
summary={'scope':'Actual DEV49 frozen production Host/SQLite, prior standalone NOT_REQUIRED green and fresh combined independent physical DB for one real E. Controlled carrier only; no true native/GUI/provider. No old physical roots read.','source':source,'separateProof':{'scenario':'not-required','testResult':'not-required-vitest-1.json','exit':0,'evidence':'evidence/not-required.json','physicalDBSHA256':s['dbSHA256'],'safeESeed':s['safeESeedControlledOnly']},'combined':{'testResult':'combined-vitest-1.json','exit':0,'observation':'two paused distinct project/team Work histories in one new physical DB; real conditional gate NOT_REQUIRED + independent mandatory FAIL and true raw V2/V1 consumed, other received incomplete no unknown scheduler, no delivery','physicalUserData':result['physicalUserData'],'physicalDB':result['physicalDB'],'physicalDBIdentity':result['physicalDBIdentity'],'physicalHome':result['physicalHome'],'dbSHA256':result['dbSHA256'],'safetyCounts':result['safetyCounts'],'seedIndex':str(R/'e-seed-combined.json'),'seedIndexSHA256':sha(R/'e-seed-combined.json'),'works':[{k:w[k]for k in ['scope','workOrigin','workTitle','teamName','workRun','expectedUI']} for w in result['works']]},'priorCoverage':'A105 original DEV13 complete-before-consume, raw one operation multiple observations and exact unknown; DEV36 same-child reverse revisions, missing-file restoration, independent worker reopen; DEV41 true semantic recipient V1/V2/independent current review/delivery. New tests deliberately preserve real current Host states and prove NOT_REQUIRED plus safe source-incomplete for E. Whole E not executed here.'}
dump(R/'A105-private-summary.json',summary);print(json.dumps(summary,ensure_ascii=False,indent=2)[:9000])
