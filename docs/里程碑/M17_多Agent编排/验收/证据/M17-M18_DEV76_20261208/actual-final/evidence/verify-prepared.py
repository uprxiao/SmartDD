#!/usr/bin/env python3
"""Immutable one fresh A065 controlled local Work history, no old roots."""
from pathlib import Path
import hashlib,json,sqlite3,subprocess,os
r=Path(__file__).resolve().parent.parent
assert r==Path('/private/tmp/willyou-a065-dev76-Xv6ROP')
sha=lambda b:hashlib.sha256(b).hexdigest()
h=lambda p:sha(p.read_bytes())
read=lambda p:json.loads(p.read_text())
seed=r/'evidence/A065-E-precondition.json';z=read(seed);p=r/'userData/smartdd.db';cl=read(r/'userData/cleanup-original.json')
assert cl['workerPid']==z['workerPid'] and cl['databaseClosed'] and not cl['walExists'] and not cl['shmExists'] and not cl['queueBeforeClose'] and not any(cl['finalCounts'].values())
assert cl['osNativeSpawnCount']==cl['actualAppLaunchCount']==cl['providerCalls']==0
assert p.resolve()==p and p.parent.resolve()==p.parent and not any(Path(str(p)+x).exists() for x in ('-wal','-shm','-journal'))
before=h(p)
physical=[]
# ps is unavailable under this sandbox; do not bypass. Actual test runner exit0 + exact worker and owned directories lsof.
for cmd in [['/usr/sbin/lsof','-nP','-p',str(cl['workerPid'])],['/usr/sbin/lsof','-nP','+D',str(p.parent)],['/usr/sbin/lsof','-nP','+D',str(r/'home')]]:
 result=subprocess.run(cmd,capture_output=True,text=True,timeout=20); assert result.returncode==1 and not result.stdout.strip(),(cmd,result.returncode,result.stdout)
 physical.append({'query':cmd,'exit':result.returncode,'empty':True})
mf=Path('/private/tmp/willyou-bot-development.g3HVpS/DEV76-source-manifest.json')
assert h(mf)=='ca8437f040382bda5d4cafbc678153bf1d22e991b9b02820d1f0907d276445f3'
m=read(mf);entries=m['overlay']+m['approvedAssets'];assert len(entries)==352
for e in entries:assert h(r/'source'/e['path'])==e['sha256']
assert (r/'evidence/worker.exit').read_text().strip()=='0'
vtest=read(r/'evidence/vitest.json');assert vtest['numPassedTests']==1 and vtest['numFailedTests']==0
db=sqlite3.connect(p.as_uri()+'?mode=ro&immutable=1',uri=True);db.row_factory=sqlite3.Row;db.execute('PRAGMA query_only=ON')
q=lambda s,v=():[dict(x) for x in db.execute(s,v)]
assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and q('PRAGMA foreign_key_check')==[]
zero={'activeNative':'SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL','openUnknownTurn':"SELECT count(*) n FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')",'unresolvedAdmission':"SELECT count(*) n FROM bot_admissions WHERE state IN ('queued','claimed','unknown')",'unreleasedBudget':"SELECT count(*) n FROM bot_budget_operations WHERE state IN ('reserved','issued','unknown')",'nonterminalWorkRun':'SELECT count(*) n FROM bot_work_runs WHERE ended_at IS NULL','preparedLaunch':"SELECT count(*) n FROM bot_launch_preparations WHERE state='prepared'",'uncertainDelegation':"SELECT count(*) n FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')",'directoryQueue':'SELECT count(*) n FROM agent_directory_queue','providers':'SELECT count(*) n FROM ai_providers','secrets':'SELECT count(*) n FROM app_secrets','nativeProbe':'SELECT count(*) n FROM bot_native_profile_probes','secretChanges':'SELECT count(*) n FROM application_secret_changes','pendingCleanup':'SELECT count(*) n FROM agent_pending_cleanup','groupConversations':'SELECT count(*) n FROM bot_group_conversations','groupQuestionAdmissions':'SELECT count(*) n FROM bot_group_question_admissions','openNativeProcesses':"SELECT count(*) n FROM capability_run_processes WHERE state NOT IN ('exited','canceled')",'openNativeActivities':"SELECT count(*) n FROM capability_run_activities WHERE state='active'",'pendingRequests':"SELECT count(*) n FROM agent_requests WHERE status='pending'",'applicationConnections':'SELECT count(*) n FROM application_connections','applicationInvocations':'SELECT count(*) n FROM application_invocations'}
safe={k:q(v)[0]['n'] for k,v in zero.items()};assert not any(safe.values()),safe
profiles=q('SELECT id,is_default FROM ai_profiles ORDER BY rowid')
assert profiles==[{'id':'fixture-qualified','is_default':0},{'id':'fixture-unverified','is_default':1}]
run=q('SELECT id,work_id,state,ended_at,current_plan_revision_id FROM bot_work_runs');assert len(run)==1
assert run[0]['id']==z['workRunId'] and run[0]['work_id']==z['actualWorkId'] and run[0]['state']=='delivered' and run[0]['ended_at'] and run[0]['current_plan_revision_id']==z['originalPlan']['id']
nodes=q('SELECT node_key,state FROM bot_plan_nodes ORDER BY rowid');assert nodes==[{'node_key':'known','state':'complete'},{'node_key':'conflict','state':'complete'}]
artifacts=[];billing=[]
for key in ['known','conflict']:
 a=z[key];op=a['operation'];ref=a['article']
 row=q('SELECT id,node_key,agent_task_id,agent_run_id,agent_turn_id,state,settled_at FROM bot_execution_attempts WHERE id=?',(a['attemptId'],))[0]
 assert row['node_key']==a['nodeKey'] and row['agent_task_id']==a['taskId'] and row['agent_run_id']==a['source']['runId'] and row['agent_turn_id']==a['source']['turnId'] and row['state']=='completed' and row['settled_at']
 v=q('SELECT id,artifact_id,digest,content_id,attempt_id FROM bot_artifact_versions WHERE id=?',(ref['versionId'],))[0]
 assert v['artifact_id']==ref['artifactId'] and v['digest']==ref['digest'] and v['attempt_id']==row['id']
 obj=q('SELECT owner_kind,owner_id,project_id,digest,bytes FROM bot_content_objects WHERE id=?',(v['content_id'],))[0]
 owner={'kind':obj['owner_kind'],'id':obj['owner_id'],'projectId':obj['project_id']}
 objkey=sha(json.dumps(owner,sort_keys=True,separators=(',',':')).encode())
 fp=r/'userData/bot-work-content/objects'/objkey/v['content_id']
 assert fp.resolve()==fp and fp.is_file() and str(fp).startswith(str(r/'userData/bot-work-content')+'/')
 assert h(fp)==v['digest'] and fp.stat().st_size==obj['bytes']
 artifacts.append({'node':a['nodeKey'],'ref':ref,'contentPath':str(fp),'sha256':h(fp),'bytes':obj['bytes'],'device':str(fp.stat().st_dev),'inode':str(fp.stat().st_ino)})
 result=q('SELECT task_id,state,consumer_receipt_id FROM bot_actual_results WHERE attempt_id=?',(a['attemptId'],));assert len(result)==1 and result[0]['task_id']==a['taskId'] and result[0]['state']=='consumed' and result[0]['consumer_receipt_id']
 original=q('SELECT id,work_id,work_run_id,attempt_id,task_id,turn_id,state,usage_json,usage_digest,issued_at FROM bot_budget_operations WHERE id=?',(op['id'],))[0]
 assert original['work_id']==z['actualWorkId'] and original['work_run_id']==z['workRunId'] and original['attempt_id']==a['attemptId'] and original['task_id']==a['taskId'] and original['turn_id']==a['source']['turnId'] and original['state']=='settled' and original['issued_at']
 usage=json.loads(original['usage_json']);assert usage==op['usage'] and usage['chargedMicros']==None
 assert usage['tokens']==(120 if key=='known' else 80) and usage['estimateMicros']==(1000 if key=='known' else 2000)
 obs=q("SELECT seq,payload FROM agent_events WHERE task_id=? AND event_type='turn.client-estimate-observed'",(a['taskId'],));assert len(obs)==1
 ev=json.loads(obs[0]['payload']);assert ev['turnId']==a['source']['turnId'] and ev['runId']==a['source']['runId'] and ev['observation']['digest']==usage['clientEstimate']['digest'] and ev['observation']['nativeResultUuid']==usage['clientEstimate']['nativeResultUuid'] and obs[0]['seq']==usage['clientEstimate']['eventSeq']
 assert ev['observation']==a['controlledOriginal']['receipt']
 evidence=q("SELECT seq,payload FROM agent_events WHERE task_id=? AND event_type='turn.client-estimate-conflict'",(a['taskId'],))
 assert len(evidence)==(0 if key=='known' else 1)
 if evidence:
  cf=json.loads(evidence[0]['payload']);assert cf['originalDigest']==ev['observation']['digest'] and cf['candidateRawDigest']==a['conflictingCandidateRawDigest']
 budgetConflicts=q("SELECT id,kind,causation_id FROM bot_work_events WHERE kind='budget-receipt-conflict' AND causation_id=?",(op['id'],));assert len(budgetConflicts)==(0 if key=='known' else 1)
 billing.append({'node':key,'attemptId':a['attemptId'],'source':a['source'],'operation':original,'sdkEvent':obs[0],'sdkConflict':evidence,'budgetConflict':budgetConflicts})
assert q('SELECT count(*) n FROM bot_budget_operations WHERE state=?',('settled',))==[{'n':6}]
assert q('SELECT count(*) n FROM bot_budget_operations')==[{'n':6}]
assert len(q("SELECT id FROM bot_work_events WHERE kind='work-delivery-requested'"))==len(q("SELECT id FROM bot_work_events WHERE kind='work-delivery-verified'"))==1
# Match the existing successful A019 E exact protected business tables;
# nonbusiness startup catalogue and host epoch separately retained.
tables=[x['name'] for x in q("SELECT name FROM sqlite_master WHERE type='table' AND (name LIKE 'bot_%' OR name LIKE 'agent_%' OR name IN ('capability_runs','tasks','projects','project_dirs','ai_profiles')) ORDER BY name") if x['name']!='bot_launch_clock']
def sig(t):
 rows=q('SELECT * FROM "'+t+'" ORDER BY rowid');return {'count':len(rows),'sha256':sha(json.dumps(rows,ensure_ascii=False,separators=(',',':')).encode())}
fprints={t:sig(t) for t in tables};assert len(fprints)==68
clock=q('SELECT * FROM bot_launch_clock');assert len(clock)==1
catalog={'profiles':profiles,'hostEpochs':q('SELECT * FROM business_host_epochs')}
assert catalog['hostEpochs']==[]
# Explicit nonsecret startup metadata, not any credential/provider or native body.
catalog['aiToolsMetadata']=q('SELECT id,kind,executable,custom_path,version,installed,login,created_at,updated_at FROM ai_tools ORDER BY rowid')
assert len(catalog['aiToolsMetadata'])==1 and all(x['login']=='none' and x['custom_path'] is None for x in catalog['aiToolsMetadata'])
catalog['scheduleNotifySetting']=q("SELECT key,value,updated_at FROM app_settings WHERE key='schedule-system-notify'")
assert catalog['scheduleNotifySetting']==[]
otherSettings=q("SELECT * FROM app_settings WHERE key<>'schedule-system-notify' ORDER BY rowid")
catalog['otherSettingsOnly']={'count':len(otherSettings),'sha256':sha(json.dumps(otherSettings,ensure_ascii=False,separators=(',',':')).encode())}
# Capture existing known startup tables explicitly, no credentials rows read.
for table in ['ai_agent_configs','ai_tools','ai_agent_tools','ai_tool_catalog','app_settings']:
 if q("SELECT name FROM sqlite_master WHERE type='table' AND name=?",(table,)):catalog[table]=sig(table)
db.close();assert h(p)==before
iso={k:str(r/x) for k,x in {'HOME':'home','XDG_CONFIG_HOME':'actual-ui-config','XDG_DATA_HOME':'actual-ui-data','XDG_CACHE_HOME':'actual-ui-cache'}.items()};assert all(not list(Path(x).iterdir()) for x in iso.values())
result={'scope':'A065 actual local Host / M14 / SQLite controlled numeric SDK result; safe read-only App history only; no actual supplier/profile qualification','root':str(r),'physicalData':str(p.parent),'physicalDB':str(p),'dataIdentity':{'device':str(p.parent.stat().st_dev),'inode':str(p.parent.stat().st_ino)},'dbIdentity':{'device':str(p.stat().st_dev),'inode':str(p.stat().st_ino)},'databaseSHA256':before,'queryOnlyImmutableUnchanged':True,'integrity':'ok','foreignKeyViolations':[],'workerPid':cl['workerPid'],'exactWorkerAndDBHolderNoProcess':physical,'sourceManifestSHA':h(mf),'all352SourceExact':True,'asarSHA':h(Path('/private/tmp/willyou-bot-development.g3HVpS/DEV76-release/mac-arm64/WillYou.app/Contents/Resources/app.asar')),'seedSHA256':h(seed),'fixtureSHA256':h(r/'source/src/main/core/bots/a065-dev76-private-estimate.test.ts'),'vitestSHA256':h(r/'evidence/vitest.json'),'safetySQL':zero,'safetyCounts':safe,'protectedTables':fprints,'protectedAggregate':sha(json.dumps(fprints,sort_keys=True).encode()),'launchClockRaw':clock,'clockPreparedCount':0,'startupCatalog':catalog,'twoPhysicalOriginalArtifacts':artifacts,'exactOriginalBudgetSources':billing,'actualHomePaths':iso,'safeClosedDb':True,'noActualNativeQualification':True,'budgetConflictIsTerminalAccountingNotSchedulerUnknown':True,'actualNativeProcesses':0,'actualProviderCalls':0}
out=r/'evidence/immutable-ready.json';assert not out.exists();out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(str(out),h(out),before,len(fprints),len(safe))
