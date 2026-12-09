#!/usr/bin/env python3
"""Immutable observation only of this new A009 private synthetic business DB."""
from pathlib import Path
import hashlib,json,sqlite3
r=Path(__file__).resolve().parent;assert r==Path('/private/tmp/willyou-bot-development.g3HVpS/DEV72-A009-retest.fo0uyy')
sha=lambda b:hashlib.sha256(b).hexdigest();h=lambda p:sha(p.read_bytes());read=lambda p:json.loads(p.read_text())
seed=r/'evidence/A009-actual-local-versions.json';z=read(seed);upgrade=z['upgradeFact'];p=r/'userData/smartdd.db';cl=read(r/'userData/cleanup-original.json')
assert h(seed)=='37cdebaf76f7d4374b432bb5946dfbc8242522a5e144f8e1286772952367a957'
assert cl['workerPid']==43340 and cl['databaseClosed'] and not cl['walExists'] and not cl['shmExists'] and not cl['queueBeforeClose'] and not any(cl['finalCounts'].values())
assert cl['osNativeSpawnCount']==cl['actualAppLaunchCount']==cl['providerCalls']==0 and cl['controlledTurnCount']==12
assert (r/'worker-ps.exit').read_text().strip()==(r/'worker-db-holder.exit').read_text().strip()=='1'
assert not (r/'worker-ps.txt').read_bytes() and not (r/'worker-db-holder.txt').read_bytes()
assert not any(Path(str(p)+x).exists() for x in ('-wal','-shm','-journal'));before=h(p)
mf=r.parent/'DEV72-source-manifest.json';assert h(mf)=='590da5e6c82012e182aedde6058bbb8e7111ffeae3b64ae957ecc30f085f0cac'
m=read(mf);entries=m['overlay']+m['approvedAssets'];assert len(entries)==349
for e in entries:assert h(r/'source'/e['path'])==e['sha256'],e['path']
assert (r/'vitest.exit').read_text().strip()=='0' and read(r/'vitest.json')['success']
db=sqlite3.connect(p.as_uri()+'?mode=ro&immutable=1',uri=True);db.row_factory=sqlite3.Row;db.execute('PRAGMA query_only=ON')
q=lambda s,v=():[dict(x) for x in db.execute(s,v)]
one=lambda s,v=():q(s,v)[0]
assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and q('PRAGMA foreign_key_check')==[]
zero={'activeNative':'SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL','openUnknownTurn':"SELECT count(*) n FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')",'unresolvedAdmission':"SELECT count(*) n FROM bot_admissions WHERE state IN ('queued','claimed','unknown')",'unreleasedBudget':"SELECT count(*) n FROM bot_budget_operations WHERE state IN ('reserved','issued','unknown')",'nonterminalWorkRun':'SELECT count(*) n FROM bot_work_runs WHERE ended_at IS NULL','preparedLaunch':"SELECT count(*) n FROM bot_launch_preparations WHERE state='prepared'",'uncertainDelegation':"SELECT count(*) n FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')",'directoryQueue':'SELECT count(*) n FROM agent_directory_queue','providers':'SELECT count(*) n FROM ai_providers','secrets':'SELECT count(*) n FROM app_secrets','nativeProbe':'SELECT count(*) n FROM bot_native_profile_probes','secretChanges':'SELECT count(*) n FROM application_secret_changes','pendingCleanup':'SELECT count(*) n FROM agent_pending_cleanup','groupConversations':'SELECT count(*) n FROM bot_group_conversations','groupQuestionAdmissions':'SELECT count(*) n FROM bot_group_question_admissions'}
safe={k:one(v)['n'] for k,v in zero.items()};assert not any(safe.values()),safe
assert q('SELECT id,is_default FROM ai_profiles ORDER BY rowid')==[{'id':'fixture-qualified','is_default':0},{'id':'fixture-unverified','is_default':1}]
physical=[];actualWorks=[]
for name in ('first','second'):
 g=z[name]
 row=one('SELECT id,state,ended_at,snapshot_id,current_plan_revision_id FROM bot_work_runs WHERE id=?',(g['runId'],))
 assert row['id']==g['runId'] and row['state']=='delivered' and row['ended_at'] and row['current_plan_revision_id']==g['planId']
 snap=one('SELECT snapshot_json,digest FROM bot_team_execution_snapshots WHERE id=?',(row['snapshot_id'],))
 assert snap['digest']==g['sealedSnapshotDigest']
 saved=json.loads(snap['snapshot_json']);assert saved['project']['id']==g['scope']['projectId'] and saved['team']['id']==g['scope']['teamId']
 for m in g['frozenMembers']:
  match=[a for a in saved['team']['allMemberBindings'] if a['id']==m['id']]
  assert len(match)==1 and match[0]['revisionId']==m['revisionId'] and match[0]['config']==m['config'] and match[0]['review']==m['review']
 assert q('SELECT node_key,state FROM bot_plan_nodes WHERE work_run_id=? ORDER BY rowid',(g['runId'],))==[{'node_key':'one','state':'complete'},{'node_key':'review','state':'complete'}]
 assert q('SELECT state,receipt_id,work_run_id FROM bot_launch_preparations WHERE work_id=?',(g['workId'],))==[{'state':'accepted','receipt_id':g['originalLaunchReceipt']['id'],'work_run_id':g['runId']}]
 assert one("SELECT count(*) n FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-requested'",(g['runId'],))['n']==1
 verified=one("SELECT id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-verified'",(g['runId'],))
 assert verified['id']==g['delivery']['verifiedEvent'] and json.loads(verified['payload_json'])['proof']==g['delivery']['verifiedReceipt']
 assert one("SELECT count(*) n FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-verified'",(g['runId'],))['n']==1
 for node in ('author','reviewer'):
  a=g[node];actor=a['actor'];ar=one('SELECT id,node_key,member_id,member_revision_id,agent_task_id,agent_run_id,agent_turn_id,state,settled_at FROM bot_execution_attempts WHERE id=?',(a['attemptId'],))
  assert ar['node_key']==a['node'] and ar['agent_task_id']==a['taskId'] and ar['agent_run_id']==actor['runId'] and ar['agent_turn_id']==actor['turnId'] and ar['member_id']==actor['memberId'] and ar['member_revision_id']==actor['memberRevisionId'] and ar['state']=='completed' and ar['settled_at']
  bind=one('SELECT task_id,instance_id,instance_revision_id,work_run_id,node_key FROM bot_work_actor_bindings WHERE id=?',(actor['bindingId'],))
  assert bind=={'task_id':a['taskId'],'instance_id':actor['memberId'],'instance_revision_id':actor['memberRevisionId'],'work_run_id':g['runId'],'node_key':a['node']}
  ref=a['artifact'];v=one('SELECT id,artifact_id,digest,content_id,attempt_id FROM bot_artifact_versions WHERE id=?',(ref['versionId'],))
  assert v['artifact_id']==ref['artifactId'] and v['digest']==ref['digest'] and v['attempt_id']==ar['id']
  obj=one('SELECT owner_kind,owner_id,project_id,digest,bytes FROM bot_content_objects WHERE id=?',(v['content_id'],))
  owner={'kind':obj['owner_kind'],'id':obj['owner_id'],'projectId':obj['project_id']}
  key=sha(json.dumps(owner,sort_keys=True,separators=(',',':')).encode());path=(r/'userData/bot-work-content/objects'/key/v['content_id']).resolve()
  assert path.is_file() and str(path).startswith(str(r/'userData/bot-work-content')+'/');assert h(path)==v['digest'] and path.stat().st_size==obj['bytes']
  physical.append({'work':name,'node':a['node'],'ref':ref,'contentPath':str(path),'sha256':h(path),'bytes':obj['bytes']})
  result=q('SELECT task_id,state,consumer_receipt_id FROM bot_actual_results WHERE attempt_id=?',(a['attemptId'],))
  assert len(result)==1 and result[0]['task_id']==a['taskId'] and result[0]['state']=='consumed' and result[0]['consumer_receipt_id']
 rr=g['reviewer']['originalReview']
 assert q('SELECT id,reviewer_id,target_version_id,report_version_id,verdict FROM bot_review_receipts WHERE work_run_id=?',(g['runId'],))==[{'id':rr['id'],'reviewer_id':rr['reviewerId'],'target_version_id':g['author']['artifact']['versionId'],'report_version_id':g['reviewer']['artifact']['versionId'],'verdict':'PASS'}]
 actualWorks.append({'name':name,'runId':g['runId'],'workId':g['workId'],'snapshotDigest':snap['digest'],'authorRevision':g['author']['actor']['memberRevisionId'],'reviewerRevision':g['reviewer']['actor']['memberRevisionId'],'reviewerId':rr['reviewerId'],'receiptId':g['originalLaunchReceipt']['id']})
assert actualWorks[0]['authorRevision']!=actualWorks[1]['authorRevision'] and actualWorks[0]['reviewerRevision']==actualWorks[1]['reviewerRevision']
assert q('SELECT id,revision_no FROM bot_template_revisions WHERE template_id=? ORDER BY revision_no',(upgrade['templateId'],))==[{'id':upgrade[k]['id'],'revision_no':upgrade[k]['number']} for k in ('template1','template2')]
assert one('SELECT count(*) n FROM bot_execution_attempts')['n']==one('SELECT count(*) n FROM agent_delegations')['n']==one('SELECT count(*) n FROM bot_actual_results')['n']==one('SELECT count(*) n FROM bot_artifact_versions')['n']==4
assert one('SELECT count(*) n FROM bot_review_receipts')['n']==one('SELECT count(*) n FROM bot_work_runs')['n']==one('SELECT count(*) n FROM bot_launch_preparations')['n']==2
assert one("SELECT count(*) n FROM bot_budget_operations WHERE state='settled'")['n']==12
tables=[x['name'] for x in q("SELECT name FROM sqlite_master WHERE type='table' AND (name LIKE 'bot_%' OR name LIKE 'agent_%' OR name IN ('capability_runs','tasks','projects','project_dirs','ai_profiles')) ORDER BY name") if x['name']!='bot_launch_clock']
def sig(t):
 rows=q('SELECT * FROM "'+t+'" ORDER BY rowid');return {'count':len(rows),'sha256':sha(json.dumps(rows,ensure_ascii=False,separators=(',',':')).encode())}
fprints={t:sig(t) for t in tables};db.close();assert h(p)==before
iso={k:str(r/x) for k,x in {'HOME':'actual-ui-home','XDG_CONFIG_HOME':'actual-ui-config','XDG_DATA_HOME':'actual-ui-data','XDG_CACHE_HOME':'actual-ui-cache'}.items()};assert all(not list(Path(x).iterdir()) for x in iso.values())
v={'scope':'Actual frozen production local Work/M14 versioned two independent delivered documents. Controlled carrier only; E read-only. No real native/ACL/Supplier qualification.',
 'root':str(r),'physicalData':str(p.parent),'physicalDB':str(p),'dataIdentity':{'device':str(p.parent.stat().st_dev),'inode':str(p.parent.stat().st_ino)},'dbIdentity':{'device':str(p.stat().st_dev),'inode':str(p.stat().st_ino)},'databaseSHA256':before,'queryOnlyImmutableUnchanged':True,'integrity':'ok','foreignKeyViolations':[],'workerPid':43340,'exactWorkerAndDBHolderNoProcess':True,'sourceManifestSHA':h(mf),'all349SourceExact':True,'seedSHA256':h(seed),'fixtureSHA256':h(r/'fixture.test.ts'),'vitestSHA256':h(r/'vitest.json'),'safetySQL':zero,'safetyCounts':safe,'protectedTables':fprints,'fourPhysicalOriginalArtifacts':physical,'actualWorks':actualWorks,'actualHomePaths':iso,'safeClosedDb':True,'noActualNativeQualification':True}
out=r/'immutable.json';assert not out.exists();out.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n');print('immutable',h(out),'DB',before,'tables',len(fprints),'safety',len(safe),'artifacts',len(physical))
