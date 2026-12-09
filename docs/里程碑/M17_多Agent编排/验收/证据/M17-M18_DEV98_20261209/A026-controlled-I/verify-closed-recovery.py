#!/usr/bin/env python3
"""Read-only verification of the one fresh controlled A026 I root, before any App E.
Never open a live DB, change original state, or consume another request.
"""
from pathlib import Path
import hashlib,json,sqlite3,subprocess,os,stat
r=Path('/private/tmp/willyou-a026-dev98-I.z8KBUH'); assert r.resolve()==r
p=r/'userData/smartdd.db'; assert p.resolve()==p and p.is_file()
assert not Path(str(p)+'-wal').exists() and not Path(str(p)+'-shm').exists()
sha=lambda b:hashlib.sha256(b).hexdigest(); h=lambda x:sha(x.read_bytes()); load=lambda x:json.loads(x.read_text()); canonical=lambda x:json.dumps(x,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()
source=r/'source'; frozen=Path('/private/tmp/willyou-bot-development.g3HVpS/DEV98-source'); mf=frozen.with_name('DEV98-source-manifest.json')
assert h(mf)=='786992605bc3573b7fc70c69429947db9047adbf4bbf228717a652134c693da6'
m=load(mf); entries=m['overlay']+m['approvedAssets'];assert len(entries)==364 and len({x['path'] for x in entries})==364
assert all(h(source/x['path'])==h(frozen/x['path'])==x['sha256'] for x in entries)
fixture=source/'src/main/core/bots/dev98-a026-private.test.ts'; assert h(fixture)=='4e241063768b49b5d94e8a922b2cba81384643886eff22903e2b109f932c6422'
assert (r/'vitest.exit').read_text().strip()=='0'; vitest=load(r/'vitest.json');assert vitest['numTotalTests']==vitest['numPassedTests']==1 and vitest['success']
cleanup=p.parent/'cleanup-original.json'; c=load(cleanup);assert c['root']==str(p.parent) and c['databaseClosed'] and not c['walExists'] and not c['shmExists']
assert c['providerCalls']==c['actualAppLaunchCount']==c['osNativeSpawnCount']==c['explicitQueueCancellationCount']==0 and c['queueBeforeClose']==[] and not any(c['finalCounts'].values())
holder=subprocess.run(['/usr/sbin/lsof','-t',str(p)],capture_output=True,text=True);assert holder.returncode==1 and not holder.stdout.strip() and not holder.stderr.strip(),(holder.returncode,holder.stdout,holder.stderr)
before=h(p); evidence=r/'evidence/A026-actual-hosttools-data-provenance.json'; z=load(evidence);assert z['fixtureRoot']==str(p.parent) and z['currentState']=='delivered' and z['onlyControlledCarrier']
assert z['providerCalls']==z['actualAppLaunches']==z['actualNativeLaunches']==0 and not any(z['safe'].values())
assert z['proposalBefore']==z['proposalAfter'] and len(z['proposals'])==len(z['linked'])==2 and len(z['proposalEffects'])==3 and len(z['earlyDependencyRejects'])==3
for x in z['earlyDependencyRejects']:assert x['before']==x['after'] and '前置' in x['reason']
assert z['duplicateSameOriginalReceipt'] and not z['recipientB']['rawClientNonceForwarded'] and not z['recipientC']['rawClientNonceForwarded']
assert z['readiness']['ready'] and [x['status'] for x in z['readiness']['nodes']]==['PASS','PASS','PASS']
project=z['scope']['projectId'];team=z['scope']['teamId'];work=z['workId'];run=z['runId'];plan=z['planId'];lead=z['originalLead']['taskId']
db=sqlite3.connect(p.as_uri()+'?mode=ro&immutable=1',uri=True);db.row_factory=sqlite3.Row;db.execute('PRAGMA query_only=ON')
def q(s,v=()):return [dict(x) for x in db.execute(s,v)]
def one(s,v=()):
    rows=q(s,v);assert len(rows)==1,(s,len(rows));return rows[0]
def count(s,v=()):return next(iter(one(s,v).values()))
assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and q('PRAGMA foreign_key_check')==[]
zero={
 'activeNative':'SELECT count(*) FROM capability_runs WHERE ended_at IS NULL',
 'openUnknownTurn':"SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')",
 'unresolvedAdmission':"SELECT count(*) FROM bot_admissions WHERE state IN ('queued','claimed','unknown')",
 'unreleasedBudget':"SELECT count(*) FROM bot_budget_operations WHERE state IN ('reserved','issued','unknown')",
 'nonterminalWorkRun':'SELECT count(*) FROM bot_work_runs WHERE ended_at IS NULL',
 'preparedLaunch':"SELECT count(*) FROM bot_launch_preparations WHERE state='prepared'",
 'uncertainDelegation':"SELECT count(*) FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')",
 'directoryQueue':'SELECT count(*) FROM agent_directory_queue',
 'providers':'SELECT count(*) FROM ai_providers','secrets':'SELECT count(*) FROM app_secrets',
 'nativeProbe':'SELECT count(*) FROM bot_native_profile_probes','driverProbe':'SELECT count(*) FROM agent_driver_probes',
 'secretChanges':'SELECT count(*) FROM application_secret_changes','pendingCleanup':'SELECT count(*) FROM agent_pending_cleanup',
 'groupConversations':'SELECT count(*) FROM bot_group_conversations','groupQuestionAdmissions':'SELECT count(*) FROM bot_group_question_admissions',
 'attemptNotSettled':"SELECT count(*) FROM bot_execution_attempts WHERE state<>'completed' OR settled_at IS NULL",
 'resultNotConsumed':"SELECT count(*) FROM bot_actual_results WHERE state<>'consumed' OR consumed_at IS NULL",
 'physicalLeaseNotReleased':"SELECT count(*) FROM capability_resource_leases WHERE state<>'released' OR ended_at IS NULL",
 'controlledProcessNotTerminal':"SELECT count(*) FROM capability_run_processes WHERE state NOT IN ('exited','canceled') OR ended_at IS NULL",
 'runActivityNotTerminal':'SELECT count(*) FROM capability_run_activities WHERE ended_at IS NULL',
 'pendingContent':"SELECT count(*) FROM bot_content_operations WHERE state='prepared'"}
safety={k:count(v) for k,v in zero.items()};assert not any(safety.values()),safety
runrow=one('SELECT id,state,ended_at,work_id,project_id,team_id,current_plan_revision_id FROM bot_work_runs');assert runrow['id']==run and runrow['state']=='delivered' and runrow['ended_at'] and runrow['work_id']==work and runrow['project_id']==project and runrow['team_id']==team and runrow['current_plan_revision_id']==plan
workrow=one('SELECT id,project_id,team_id,entry_kind,origin_id,state,current_revision_id FROM bot_works');assert workrow['id']==work and workrow['project_id']==project and workrow['team_id']==team and workrow['entry_kind']=='group' and workrow['origin_id']==z['scope']['origin']['groupId'] and workrow['state']=='accepted'
projectName=one('SELECT name FROM projects WHERE id=?',(project,))['name'];teamName=one('SELECT name FROM bot_teams WHERE id=?',(team,))['name'];title=json.loads(one('SELECT content_json FROM bot_requirement_revisions WHERE id=? AND work_id=?',(workrow['current_revision_id'],work))['content_json'])['title']
assert (projectName,teamName,title)==('A','Synthetic team','A026 three-role exact private document handoff')
nodeRows=q('SELECT node_key,state,instance_id,contract_digest FROM bot_plan_nodes WHERE work_run_id=? ORDER BY rowid',(run,));assert [n['node_key'] for n in nodeRows]==['one','review','after'] and all(n['state']=='complete' for n in nodeRows)
proposalRows=q("SELECT id,seq,authority,causation_id,payload_json FROM bot_work_events WHERE work_id=? AND kind='member-handoff-proposed' ORDER BY seq",(work,));linkRows=q("SELECT id,seq,authority,causation_id,payload_json FROM bot_work_events WHERE work_id=? AND kind='member-handoff-linked' ORDER BY seq",(work,))
for actual,expected in [(proposalRows,z['proposals']),(linkRows,z['linked'])]:
    assert [{**{k:v for k,v in x.items() if k!='payload_json'},'payload':json.loads(x['payload_json'])} for x in actual]==expected
assert all(x['authority']=='host' for x in proposalRows+linkRows)
proposal=[json.loads(x['payload_json']) for x in proposalRows];nonces=[x['intent']['clientRequestId'] for x in proposal]
review=one('SELECT id,reviewer_id,target_version_id,target_digest,report_version_id,verdict FROM bot_review_receipts WHERE work_run_id=?',(run,));assert review['id']==z['actualIndependentReview']['review']['id'] and review['reviewer_id']==z['recipientB']['actualRecipient']['memberId'] and review['target_version_id']==z['authorSource']['artifact']['versionId'] and review['target_digest']==z['authorSource']['artifact']['digest'] and review['report_version_id']==z['actualIndependentReview']['report']['versionId'] and review['verdict']=='PASS'
actualAttempts=q('SELECT id,member_id,member_revision_id,node_key,source_actor_id,source_task_id,source_run_id,source_turn_id,agent_task_id,agent_run_id,agent_turn_id,agent_attempt_id,delegation_id,state,settled_at FROM bot_execution_attempts WHERE work_run_id=? ORDER BY created_at,rowid',(run,));assert actualAttempts==z['attempts'] and len(actualAttempts)==3 and all(a['state']=='completed' and a['source_task_id']==lead and a['settled_at'] for a in actualAttempts)
assert len({a['agent_task_id'] for a in actualAttempts})==3 and len({a['agent_attempt_id'] for a in actualAttempts})==3 and all(a['source_actor_id']!=z['authorSource']['bindingId'] for a in actualAttempts)
resultRows=q('SELECT id,attempt_id,task_id,actual_attempt_id,result_revision,state,consumer_key,consumer_receipt_id,consumed_at FROM bot_actual_results WHERE work_run_id=? ORDER BY rowid',(run,));assert resultRows==z['resultRows'] and len(resultRows)==3 and all(x['state']=='consumed' and x['result_revision']==1 and x['consumer_receipt_id'] and x['consumed_at'] for x in resultRows)
noticeRows=q("SELECT turn_id,client_input_id,status,run_id,ended_at FROM agent_turns WHERE task_id=? AND source_kind='notification' ORDER BY rowid",(lead,));assert noticeRows==z['notices'] and len(noticeRows)==3 and all(x['status']=='completed' and x['ended_at'] for x in noticeRows)
for a in actualAttempts:
    t=one('SELECT task_id,run_id,turn_id,status,ended_at FROM agent_turns WHERE turn_id=?',(a['agent_turn_id'],));assert t['task_id']==a['agent_task_id'] and t['run_id']==a['agent_run_id'] and t['status']=='completed' and t['ended_at']
    ad=one('SELECT state,task_id,turn_id,run_id,released_at FROM bot_admissions WHERE task_id=? AND turn_id=?',(a['agent_task_id'],a['agent_turn_id']));assert ad['state']=='released' and ad['run_id']==a['agent_run_id'] and ad['released_at']
    rr=one('SELECT attempt_id,child_turn_id,notified_at FROM agent_delegation_attempts WHERE attempt_id=? AND delegation_id=?',(a['agent_attempt_id'],a['delegation_id']));assert rr['child_turn_id']==a['agent_turn_id'] and rr['notified_at']
assert count('SELECT count(*) FROM bot_execution_attempts')==count('SELECT count(*) FROM agent_delegations')==count('SELECT count(*) FROM bot_actual_results')==count('SELECT count(*) FROM bot_artifact_versions')==3
assert count('SELECT count(*) FROM bot_review_receipts')==1 and count('SELECT count(*) FROM bot_work_runs')==1
receipts=q("SELECT id,kind,causation_id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind IN ('work-delivery-requested','work-delivery-verified') ORDER BY seq",(run,));assert [x['kind'] for x in receipts]==['work-delivery-requested','work-delivery-verified']
assert count("SELECT count(*) FROM bot_budget_operations WHERE state='settled'")==c['controlledTurnCount']
def content_row(id):
    obj=one('SELECT id,owner_kind,owner_id,project_id,content_kind,digest,bytes FROM bot_content_objects WHERE id=?',(id,));assert obj['owner_kind']=='work' and obj['owner_id']==work and obj['project_id']==project
    key=sha(canonical({'kind':obj['owner_kind'],'id':obj['owner_id'],'projectId':obj['project_id']})); path=p.parent/'bot-work-content'/'objects'/key/id
    assert path.resolve()==path and path.is_file() and h(path)==obj['digest'] and path.stat().st_size==obj['bytes']
    return {'contentId':id,'kind':obj['content_kind'],'path':str(path),'bytes':obj['bytes'],'sha256':h(path)}
physical=[]; handoffPhysical=[]
refs=[z['authorSource']['artifact'],z['actualIndependentReview']['report'],z['downstreamResult']['ref']]
for a,ref in zip(actualAttempts,refs):
    v=one('SELECT id,artifact_id,digest,content_id,attempt_id,author_id FROM bot_artifact_versions WHERE id=?',(ref['versionId'],));assert v['artifact_id']==ref['artifactId'] and v['digest']==ref['digest'] and v['attempt_id']==a['id'] and v['author_id']==a['member_id']
    obj=content_row(v['content_id']); assert obj['sha256']==ref['digest'];physical.append({'node':a['node_key'],'attemptId':a['id'],'ref':ref,**obj})
    hrow=one('SELECT id,content_id,digest FROM bot_handoffs WHERE attempt_id=?',(a['id'],)); hobj=content_row(hrow['content_id']);assert hobj['sha256']==hrow['digest']
    body=Path(hobj['path']).read_text();assert body.startswith('---\n');header=json.loads(body[4:body.index('\n---\n',4)])['metadata'];assert header['attemptId']==a['id'] and header['sourceTaskId']==lead and header['receiverId']==a['member_id']
    assert all(n not in body for n in nonces)
    if a['node_key']!='one':
        recipient=z['recipientB'] if a['node_key']=='review' else z['recipientC'];assert hrow['id']==recipient['handoffId'] and hrow['digest']==recipient['handoffDigest'] and header['memberHandoffProposals']==[recipient['sourceProposal']]
    else:assert not header.get('memberHandoffProposals')
    handoffPhysical.append({'node':a['node_key'],'attemptId':a['id'],'handoffId':hrow['id'],'memberHandoffProposals':header.get('memberHandoffProposals',[]),**hobj})
# Only the metadata of the synthetic unavailable profiles is recorded. No
# real secrets, providers or native qualification rows exist in this fixture.
profileMetadata=q('SELECT id,is_default,runner,created_at,updated_at FROM ai_profiles ORDER BY rowid')
assert [(x['id'],x['is_default']) for x in profileMetadata]==[('fixture-qualified',0),('fixture-unverified',1)]
# Stable baseline for read-only E. All table contents are represented by
# canonical row-multiset digests; only the required test IDs are in receipts.
tables=[x['name'] for x in q("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")]
def quote(t):return '"'+t.replace('"','""')+'"'
def signature(t):
    rows=q('SELECT * FROM '+quote(t)); data=[canonical(v).decode() for v in rows];return {'count':len(rows),'sha256':sha(canonical(sorted(data)))}
protected={t:signature(t) for t in tables};db.close();assert h(p)==before and not Path(str(p)+'-wal').exists() and not Path(str(p)+'-shm').exists()
# Hash every owned physical file without following symlinks, never read beyond
# the fresh isolated root. Preserve raw userData original files and hashes.
files=[]
for d,dirs,names in os.walk(p.parent,followlinks=False):
    for n in sorted(dirs+names):
        f=Path(d)/n
        assert not f.is_symlink() and f.resolve()==f and f.is_relative_to(p.parent),f
        if f.is_file():
            st=f.stat();files.append({'path':str(f.relative_to(p.parent)),'bytes':st.st_size,'sha256':h(f),'mode':oct(stat.S_IMODE(st.st_mode))})
files.sort(key=lambda f:f['path']);assert any(x['path']=='smartdd.db' and x['sha256']==before for x in files)
for f in z['initialProjects']:assert h(Path(f['path']))==f['digest']
iso={k:str(r/x) for k,x in {'HOME':'actual-ui-home','XDG_CONFIG_HOME':'actual-ui-config','XDG_DATA_HOME':'actual-ui-data','XDG_CACHE_HOME':'actual-ui-cache','TMPDIR':'actual-ui-tmp'}.items()};assert all(Path(x).is_dir() and not list(Path(x).iterdir()) for x in iso.values());
result={'scopeDescription':'DEV98 one actual HostTools/M14/SQLite controlled benign document I. Safe read-only real App history precondition only, not provider/native S/E or complete A026. Never resume, reissue, or create new business.',
 'root':str(r),'physicalData':str(p.parent),'physicalDB':str(p),'dataIdentity':{'device':str(p.parent.stat().st_dev),'inode':str(p.parent.stat().st_ino)},'dbIdentity':{'device':str(p.stat().st_dev),'inode':str(p.stat().st_ino)},'databaseSHA256':before,'queryOnlyImmutableUnchanged':True,'integrity':'ok','foreignKeyViolations':[],
 'workerPid':c['workerPid'],'electronAsNodeCommandExit':0,'workerPidOSIndependentCheck':'shell ps denied; no alternate method attempted; coordinator may perform previously authorized exact check', 'exactDbHolderCount':0,'lsofExit':holder.returncode,
 'sourceManifestSHA':h(mf),'all364SourceExact':True,'fixtureSHA256':h(fixture),'vitestSHA256':h(r/'vitest.json'),'actualResultSHA256':h(evidence),'cleanupSHA256':h(cleanup),'safetySQL':zero,'safetyCounts':safety,'controlledQualificationOnlyMemory':True,'actualProviderCalls':0,'actualNativeSpawns':0,'actualAppLaunches':0,'profileMetadata':profileMetadata,
 'projectName':projectName,'teamName':teamName,'workTitle':title,'scope':z['scope'],'workId':work,'workRunId':run,'planRevisionId':plan,'leadTaskId':lead,'planNodes':nodeRows,'attempts':actualAttempts,'proposalReceipts':proposalRows,'linkReceipts':linkRows,'actualIndependentReview':review,'deliveryReceipts':receipts,'resultRows':resultRows,'originalResultNotifications':noticeRows,
 'protectedTablesAlgorithm':'JSON row objects sorted by their canonical UTF-8 JSON; SHA256 of canonical JSON string array','protectedTables':protected,'allOwnedPhysicalFiles':files,'physicallyPreservedArtifacts':physical,'physicallyPreservedHandoffs':handoffPhysical,'actualHomePaths':iso,'safeClosedDb':True}
out=r/'evidence'/'immutable-e-precondition.json';assert not out.exists();out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(str(out),h(out));print('dbSHA256',before,'tables',len(protected),'physicalFiles',len(files),'artifacts',len(physical),'handoffs',len(handoffPhysical),'zeroCounts',len(safety),'holder',holder.returncode)
