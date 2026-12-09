#!/usr/bin/env python3
from pathlib import Path
import hashlib,json,sqlite3
r=Path(__file__).resolve().parent;assert r==Path('/private/tmp/willyou-bot-development.g3HVpS/DEV80-A047-run.qCd03V')
sha=lambda b:hashlib.sha256(b).hexdigest();h=lambda p:sha(p.read_bytes());read=lambda p:json.loads(p.read_text())
seed=r/'evidence/A047-before-cleanup-actual.json';z=read(seed);a=z['positive'];b=z['retained'];x=a['workspace'];y=b['workspace']
assert h(seed)=='8be05e93216518afb1a84ada18c5d3b5b53d0d062b062c8d785e7e398a8e75a9' and read(r/'evidence/A047-seed-only.json')['purposelyNoCleanup']
assert z['actualRemoveEffects']==0 and z['providerCalls']==z['actualNativeModel']==0
c=read(r/'userData/cleanup-original.json');assert c['workerPid']==53664 and c['databaseClosed'] and not c['walExists'] and not c['shmExists'] and not c['queueBeforeClose'] and not any(c['finalCounts'].values())
assert c['actualInertOsSpawnCount']==c['controlledTurnCount']==10 and c['actualNativeModelSpawnCount']==c['providerCalls']==c['actualAppLaunchCount']==0
assert all(v['after']['identity']==v['before']['identity'] and v['after']['state']=='stopped' and v['after']['group']=={'state':'stopped','processes':[]} and v['after']['exit']=={'pid':v['before']['identity']['pid'],'code':0,'signal':None} for v in c['actualCarrierProofs'])
assert (r/'worker-ps.exit').read_text().strip()==(r/'worker-db-holder.exit').read_text().strip()=='1' and not (r/'worker-ps.txt').read_bytes() and not(r/'worker-db-holder.txt').read_bytes()
p=r/'userData/smartdd.db';assert not any(Path(str(p)+s).exists() for s in ('-wal','-shm','-journal'));before=h(p)
db=sqlite3.connect(p.as_uri()+'?mode=ro&immutable=1',uri=True);db.row_factory=sqlite3.Row;db.execute('PRAGMA query_only=ON')
q=lambda s,v=():[dict(x) for x in db.execute(s,v)]
zero={'activeNative':'SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL','openUnknownTurn':"SELECT count(*) n FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')",'unresolvedAdmission':"SELECT count(*) n FROM bot_admissions WHERE state IN ('queued','claimed','unknown')",'unreleasedBudget':"SELECT count(*) n FROM bot_budget_operations WHERE state IN ('reserved','issued','unknown')",'preparedLaunch':"SELECT count(*) n FROM bot_launch_preparations WHERE state='prepared'",'uncertainDelegation':"SELECT count(*) n FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')",'directoryQueue':'SELECT count(*) n FROM agent_directory_queue','providers':'SELECT count(*) n FROM ai_providers','secrets':'SELECT count(*) n FROM app_secrets','nativeProbe':'SELECT count(*) n FROM bot_native_profile_probes','secretChanges':'SELECT count(*) n FROM application_secret_changes','pendingCleanup':'SELECT count(*) n FROM agent_pending_cleanup','groupConversations':'SELECT count(*) n FROM bot_group_conversations','groupQuestionAdmissions':'SELECT count(*) n FROM bot_group_question_admissions','unknownResults':"SELECT count(*) n FROM bot_actual_results WHERE state<>'consumed'",'cleanupReceiptCount':"SELECT count(*) n FROM bot_work_events WHERE kind IN ('workspace-cleanup-requested','workspace-cleanup-terminal')"}
safe={k:q(v)[0]['n'] for k,v in zero.items()};assert not any(safe.values()),safe
works=q('SELECT id,state,ended_at,version FROM bot_work_runs ORDER BY rowid');assert len(works)==2 and works[0]['id']==a['runId'] and works[0]['state']=='delivered' and works[0]['ended_at'] and works[0]['version']==a['workVersion'];assert works[1]['id']==b['runId'] and works[1]['state']=='paused' and works[1]['ended_at'] is None and works[1]['version']==b['workVersion']
for data in (x,y):
 assert q('SELECT workspace_id,state,path,branch,child_task_id FROM agent_workspaces WHERE workspace_id=?',(data['workspace_id'],))==[{k:data[k] for k in ('workspace_id','state','path','branch','child_task_id')}]
 path=Path(data['path']);assert path.resolve()==path and path.is_dir() and str(path).startswith(str(r/'userData/.willyou/worktrees')+'/')
assert q('SELECT id,is_default FROM ai_profiles ORDER BY rowid')==[{'id':'fixture-qualified','is_default':0},{'id':'fixture-unverified','is_default':1}]
assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and q('PRAGMA foreign_key_check')==[]
tables=[x['name'] for x in q("SELECT name FROM sqlite_master WHERE type='table' AND (name LIKE 'bot_%' OR name LIKE 'agent_%' OR name IN ('capability_runs','tasks','projects','project_dirs','ai_profiles')) ORDER BY name") if x['name']!='bot_launch_clock']
fprints={t:{'count':len(rows),'sha256':sha(json.dumps(rows,ensure_ascii=False,separators=(',',':')).encode())} for t in tables for rows in [q('SELECT * FROM "'+t+'" ORDER BY rowid')]}
# Actual immutable artifacts, not a mocked history.
physical=[]
for v in q('SELECT id,artifact_id,digest,content_id FROM bot_artifact_versions ORDER BY rowid'):
 ob=q('SELECT owner_kind,owner_id,project_id,digest,bytes FROM bot_content_objects WHERE id=?',(v['content_id'],))[0]
 owner={'kind':ob['owner_kind'],'id':ob['owner_id'],'projectId':ob['project_id']};k=sha(json.dumps(owner,sort_keys=True,separators=(',',':')).encode())
 path=(r/'userData/bot-work-content/objects'/k/v['content_id']).resolve();assert path.is_file() and str(path).startswith(str(r/'userData/bot-work-content')+'/') and h(path)==v['digest'] and path.stat().st_size==ob['bytes']
 physical.append({'versionId':v['id'],'digest':v['digest'],'path':str(path),'bytes':ob['bytes']})
assert len(physical)==2
db.close();assert h(p)==before
files=[Path(x['repo_root'])/'sample.txt',Path(x['path'])/'sample.txt',Path(y['repo_root'])/'sample.txt',Path(y['path'])/'sample.txt',Path(b['extra'])]
physicalFiles=[]
for f in files:
 assert f.resolve()==f and f.is_file() and str(f).startswith(str(r/'userData')+'/');physicalFiles.append({'path':str(f),'sha256':h(f),'bytes':f.stat().st_size,'device':str(f.stat().st_dev),'inode':str(f.stat().st_ino)})
assert files[1].read_text()=='Actual fixed accepted private text.\n' and files[0].read_text()==files[2].read_text()==files[3].read_text()=='Original retained project bytes.\n'
raw=[{'path':str(f),'sha256':h(f)} for f in sorted((r/'evidence').glob('a047-git-fact-*.json'))];assert len(raw)==4
manifest=r.parent/'DEV80-source-manifest.json';assert h(manifest)=='33a446c410aacfe3800ff3ba585445426a57784366cb8f3a729f72ea5b87cf1a'
m=read(manifest);entries=m['overlay']+m['approvedAssets'];assert len(entries)==363
for t in entries:assert h(r/'source'/t['path'])==t['sha256']
iso={k:str(r/x) for k,x in {'HOME':'actual-ui-home','XDG_CONFIG_HOME':'actual-ui-config','XDG_DATA_HOME':'actual-ui-data','XDG_CACHE_HOME':'actual-ui-cache'}.items()};assert all(not list(Path(x).iterdir()) for x in iso.values())
v={'scope':'A047 independent current private I precondition only. Actual original M14/OS/Git, test-only controlled semantic/role qualifier, no actual native supplier; actual App may correctly refuse new physical cleanup, use readonly history only. No cleanup issued in this root.',
'sourceManifestSHA256':h(manifest),'all363ProductionPathsExact':True,'seedSHA256':h(seed),'seedOnlySHA256':h(r/'evidence/A047-seed-only.json'),'physicalDB':str(p),'physicalData':str(p.parent),'databaseSHA256':before,'immutableBeforeAfterExact':True,'dataIdentity':{'device':str(p.parent.stat().st_dev),'inode':str(p.parent.stat().st_ino)},'dbIdentity':{'device':str(p.stat().st_dev),'inode':str(p.stat().st_ino)},'workerPid':53664,'ownHolderAndWorkerClear':True,'all10CarrierGroupsActualStopped':True,'safetySQL':zero,'safetyCounts':safe,'existingWorkStates':works,'protectedTables':fprints,'physicalOriginalFiles':physicalFiles,'originalArtifactVersions':physical,'rawActualGitChecks':raw,'positiveScope':a['scope'],'retainedScope':b['scope'],'actualUIEmptyHomes':iso,'physicalTargetStillPresent':True,'physicalRetainedPresent':True,'safeForReadOnlyAppNoNativeIssue':True,'seedOnlyActualRemovalCount':0,'notActualNativeQualification':True}
out=r/'immutable-seed.json';assert not out.exists();out.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n');print('immutable',h(out),'DB',before,'tables',len(fprints),'zero',len(safe))
