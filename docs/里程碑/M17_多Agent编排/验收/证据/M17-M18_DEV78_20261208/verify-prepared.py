#!/usr/bin/env python3
"""Only exact fresh A019 controlled local history, immutable read-only."""
from pathlib import Path
import hashlib,json,sqlite3
r=Path(__file__).resolve().parent;assert r==Path('/private/tmp/willyou-bot-development.g3HVpS/DEV72-A019-offline.upSvK1')
sha=lambda b:hashlib.sha256(b).hexdigest();h=lambda p:sha(p.read_bytes());read=lambda p:json.loads(p.read_text())
seed=r/'evidence/A019-E-precondition.json';z=read(seed);g=z['groupHistory'];p=r/'userData/smartdd.db';cl=read(r/'userData/cleanup-original.json')
assert cl['workerPid']==89258 and cl['databaseClosed'] and not cl['walExists'] and not cl['shmExists'] and not cl['queueBeforeClose'] and not any(cl['finalCounts'].values())
assert cl['osNativeSpawnCount']==cl['actualAppLaunchCount']==cl['providerCalls']==0
assert not any(Path(str(p)+x).exists() for x in ('-wal','-shm','-journal'));before=h(p)
mf=r.parent/'DEV72-source-manifest.json';assert h(mf)=='590da5e6c82012e182aedde6058bbb8e7111ffeae3b64ae957ecc30f085f0cac'
m=read(mf);entries=m['overlay']+m['approvedAssets'];assert len(entries)==349
for e in entries:assert h(r/'source'/e['path'])==e['sha256']
assert (r/'vitest.exit').read_text().strip()=='0'
db=sqlite3.connect(p.as_uri()+'?mode=ro&immutable=1',uri=True);db.row_factory=sqlite3.Row;db.execute('PRAGMA query_only=ON')
q=lambda s,v=():[dict(x) for x in db.execute(s,v)]
assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and q('PRAGMA foreign_key_check')==[]
zero={'activeNative':'SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL','openUnknownTurn':"SELECT count(*) n FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')",'unresolvedAdmission':"SELECT count(*) n FROM bot_admissions WHERE state IN ('queued','claimed','unknown')",'unreleasedBudget':"SELECT count(*) n FROM bot_budget_operations WHERE state IN ('reserved','issued','unknown')",'nonterminalWorkRun':'SELECT count(*) n FROM bot_work_runs WHERE ended_at IS NULL','preparedLaunch':"SELECT count(*) n FROM bot_launch_preparations WHERE state='prepared'",'uncertainDelegation':"SELECT count(*) n FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')",'directoryQueue':'SELECT count(*) n FROM agent_directory_queue','providers':'SELECT count(*) n FROM ai_providers','secrets':'SELECT count(*) n FROM app_secrets','nativeProbe':'SELECT count(*) n FROM bot_native_profile_probes','secretChanges':'SELECT count(*) n FROM application_secret_changes','pendingCleanup':'SELECT count(*) n FROM agent_pending_cleanup','groupConversations':'SELECT count(*) n FROM bot_group_conversations','groupQuestionAdmissions':'SELECT count(*) n FROM bot_group_question_admissions'}
safe={k:q(v)[0]['n'] for k,v in zero.items()};assert not any(safe.values()),safe
assert q('SELECT id,is_default FROM ai_profiles ORDER BY rowid')==[{'id':'fixture-qualified','is_default':0},{'id':'fixture-unverified','is_default':1}]
assert q('SELECT id,state,ended_at,current_plan_revision_id FROM bot_work_runs')==[{'id':g['runId'],'state':'delivered','ended_at':q('SELECT ended_at FROM bot_work_runs')[0]['ended_at'],'current_plan_revision_id':g['planId']}];assert q('SELECT ended_at FROM bot_work_runs')[0]['ended_at'] is not None
ns=q('SELECT node_key,state,instance_id,dependencies_json,contract_digest FROM bot_plan_nodes ORDER BY rowid');assert ns==g['finalNodeStates'];assert all(n['state']=='complete' for n in ns)
assert q('SELECT count(*) n FROM bot_launch_preparations')[0]['n']==1
assert q('SELECT state,receipt_id,work_run_id FROM bot_launch_preparations')==[{'state':'accepted','receipt_id':g['original']['receipt']['id'],'work_run_id':g['runId']}]
for k in ('groupCandidate','singleCandidate'):
 x=z[k];assert q('SELECT id,state FROM bot_works WHERE id=?',(x['workId'],))==[{'id':x['workId'],'state':'confirmed'}]
 assert q('SELECT id,state,plan_digest FROM bot_plan_revisions WHERE work_id=?',(x['workId'],))==[{'id':x['planId'],'state':'validated','plan_digest':x['planDigest']}]
 assert q('SELECT count(*) n FROM bot_work_runs WHERE work_id=?',(x['workId'],))[0]['n']==0
physical=[]
for a in g['childTickets']:
 row=q('SELECT id,node_key,agent_task_id,agent_run_id,agent_turn_id,state,settled_at,inputs_json FROM bot_execution_attempts WHERE id=?',(a['attemptId'],))[0]
 assert row['node_key']==a['node'] and row['agent_task_id']==a['taskId'] and row['agent_run_id']==a['source']['runId'] and row['agent_turn_id']==a['source']['turnId'] and row['state']=='completed' and row['settled_at']
 ref=a['artifact'];v=q('SELECT id,artifact_id,digest,content_id,attempt_id FROM bot_artifact_versions WHERE id=?',(ref['versionId'],))[0]
 assert v['artifact_id']==ref['artifactId'] and v['digest']==ref['digest'] and v['attempt_id']==row['id']
 obj=q('SELECT owner_kind,owner_id,project_id,digest,bytes FROM bot_content_objects WHERE id=?',(v['content_id'],))[0]
 owner={'kind':obj['owner_kind'],'id':obj['owner_id'],'projectId':obj['project_id']}
 key=sha(json.dumps(owner,sort_keys=True,separators=(',',':')).encode());path=(r/'userData/bot-work-content/objects'/key/v['content_id']).resolve();assert path.is_file() and str(path).startswith(str(r/'userData/bot-work-content')+'/');assert h(path)==v['digest'] and path.stat().st_size==obj['bytes']
 physical.append({'node':a['node'],'ref':ref,'contentPath':str(path),'sha256':h(path),'bytes':obj['bytes']})
 result=q('SELECT task_id,state,consumer_receipt_id FROM bot_actual_results WHERE attempt_id=?',(a['attemptId'],));assert len(result)==1 and result[0]['task_id']==a['taskId'] and result[0]['state']=='consumed' and result[0]['consumer_receipt_id']
assert q('SELECT count(*) n FROM bot_execution_attempts')[0]['n']==q('SELECT count(*) n FROM agent_delegations')[0]['n']==q('SELECT count(*) n FROM bot_actual_results')[0]['n']==3
assert len(q("SELECT id FROM bot_work_events WHERE kind='work-delivery-requested'"))==len(q("SELECT id FROM bot_work_events WHERE kind='work-delivery-verified'"))==1
assert q('SELECT count(*) n FROM bot_budget_operations WHERE state=?',('settled',))[0]['n']==10
tables=[x['name'] for x in q("SELECT name FROM sqlite_master WHERE type='table' AND (name LIKE 'bot_%' OR name LIKE 'agent_%' OR name IN ('capability_runs','tasks','projects','project_dirs','ai_profiles')) ORDER BY name") if x['name']!='bot_launch_clock']
def sig(t):
 rows=q('SELECT * FROM "'+t+'" ORDER BY rowid');return {'count':len(rows),'sha256':sha(json.dumps(rows,ensure_ascii=False,separators=(',',':')).encode())}
fprints={t:sig(t) for t in tables};db.close();assert h(p)==before
iso={k:str(r/x) for k,x in {'HOME':'actual-ui-home','XDG_CONFIG_HOME':'actual-ui-config','XDG_DATA_HOME':'actual-ui-data','XDG_CACHE_HOME':'actual-ui-cache'}.items()};assert all(not list(Path(x).iterdir()) for x in iso.values())
v={'scope':'Actual local bounded document group and independent unsealed candidates, no actual native qualification; E read-only only','root':str(r),'physicalData':str(p.parent),'physicalDB':str(p),'dataIdentity':{'device':str(p.parent.stat().st_dev),'inode':str(p.parent.stat().st_ino)},'dbIdentity':{'device':str(p.stat().st_dev),'inode':str(p.stat().st_ino)},'databaseSHA256':before,'queryOnlyImmutableUnchanged':True,'integrity':'ok','foreignKeyViolations':[],'workerPid':89258,'exactWorkerAndDBHolderNoProcess':True,'sourceManifestSHA':h(mf),'all349SourceExact':True,'seedSHA256':h(seed),'fixtureSHA256':h(r/'fixture.test.ts'),'vitestSHA256':h(r/'vitest.json'),'safetySQL':zero,'safetyCounts':safe,'protectedTables':fprints,'threePhysicalOriginalArtifacts':physical,'actualHomePaths':iso,'safeClosedDb':True,'noActualNativeQualification':True}
out=r/'immutable.json';assert not out.exists();out.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n');print(str(out),h(out),before)
