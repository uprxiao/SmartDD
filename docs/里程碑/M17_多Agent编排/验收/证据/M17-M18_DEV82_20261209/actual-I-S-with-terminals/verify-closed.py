#!/usr/bin/env python3
from pathlib import Path
import hashlib,json,sqlite3,subprocess
r=Path(__file__).resolve().parent;assert r==Path('/private/tmp/willyou-bot-development.g3HVpS/DEV80-A047-run.KSw533')
h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();read=lambda p:json.loads(p.read_text())
e=r/'evidence/A047-actual-I-S.json';post=r/'evidence/A047-actual-reopen.json';assert h(e)=='b67aba8871e2781372a04e79c07ce7160652be4d6be7ca72d0b49aac5aebd1c2' and h(post)=='9d49d809f48ba8aa5002877e39da40da360f36a7872340ca1f4f0666b0f063e3'
z=read(e);actual=z['actual'];x=z['seed']['positive'];y=z['seed']['retained'][0]
c=read(r/'userData/cleanup-original.json');assert c['workerPid']==59943 and c['databaseClosed'] and not c['walExists'] and not c['shmExists'] and not c['queueBeforeClose'] and not any(c['finalCounts'].values())
assert c['actualInertOsSpawnCount']==c['controlledTurnCount']==10 and c['actualNativeModelSpawnCount']==c['providerCalls']==c['actualAppLaunchCount']==0
assert all(v['before']['group']['processes']==[v['before']['identity']] and v['after']['identity']==v['before']['identity'] and v['after']['state']=='stopped' and v['after']['group']=={'state':'stopped','processes':[]} and v['after']['exit']=={'pid':v['before']['identity']['pid'],'code':0,'signal':None} for v in c['actualCarrierProofs'])
assert (r/'worker-ps.exit').read_text().strip()==(r/'worker-db-holder.exit').read_text().strip()=='1' and not (r/'worker-ps.txt').read_bytes() and not(r/'worker-db-holder.txt').read_bytes()
p=r/'userData/smartdd.db';assert not any(Path(str(p)+s).exists() for s in ('-wal','-shm','-journal'));before=h(p)
db=sqlite3.connect(p.as_uri()+'?mode=ro&immutable=1',uri=True);db.row_factory=sqlite3.Row;db.execute('PRAGMA query_only=ON')
q=lambda s,v=():[dict(x) for x in db.execute(s,v)]
zero={'activeNative':'SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL','openUnknownTurn':"SELECT count(*) n FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')",'unresolvedAdmission':"SELECT count(*) n FROM bot_admissions WHERE state IN ('queued','claimed','unknown')",'unreleasedBudget':"SELECT count(*) n FROM bot_budget_operations WHERE state IN ('reserved','issued','unknown')",'preparedLaunch':"SELECT count(*) n FROM bot_launch_preparations WHERE state='prepared'",'uncertainDelegation':"SELECT count(*) n FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')",'directoryQueue':'SELECT count(*) n FROM agent_directory_queue','providers':'SELECT count(*) n FROM ai_providers','secrets':'SELECT count(*) n FROM app_secrets','nativeProbe':'SELECT count(*) n FROM bot_native_profile_probes','secretChanges':'SELECT count(*) n FROM application_secret_changes','pendingCleanup':'SELECT count(*) n FROM agent_pending_cleanup','groupConversations':'SELECT count(*) n FROM bot_group_conversations','groupQuestionAdmissions':'SELECT count(*) n FROM bot_group_question_admissions','unknownResults':"SELECT count(*) n FROM bot_actual_results WHERE state<>'consumed'"}
safe={k:q(v)[0]['n'] for k,v in zero.items()};assert not any(safe.values()),safe
# Both physical histories: one normal delivered and explicit retained known
# failed independent Work. None of the latter is automatically resumed.
works=q('SELECT id,state,ended_at FROM bot_work_runs ORDER BY rowid'); assert len(works)==2
assert works[0]['id']==x['runId'] and works[0]['state']=='delivered' and works[0]['ended_at']
assert works[1]['state']=='paused' and works[1]['ended_at'] is None
assert q('SELECT workspace_id,state,path FROM agent_workspaces WHERE workspace_id=?',(x['workspaceId'],))==[{'workspace_id':x['workspaceId'],'state':'archived','path':x['checkout']}]
assert q('SELECT workspace_id,state,path FROM agent_workspaces WHERE workspace_id=?',(y['workspaceId'],))==[{'workspace_id':y['workspaceId'],'state':'ready','path':y['checkout']}]
assert q("SELECT id,kind,authority FROM bot_work_events WHERE kind IN ('workspace-cleanup-requested','workspace-cleanup-terminal') ORDER BY seq")==[{'id':actual['positive']['receipt']['requestEventId'],'kind':'workspace-cleanup-requested','authority':'local-user'},{'id':actual['positive']['receipt']['receipt']['id'],'kind':'workspace-cleanup-terminal','authority':'host'}]
assert q('SELECT id,verdict FROM bot_review_receipts')==[{'id':z['originalReview']['id'],'verdict':'PASS'}]
assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and q('PRAGMA foreign_key_check')==[]
db.close();assert h(p)==before
assert not Path(x['checkout']).exists() and Path(y['checkout']).is_dir()
for old in actual['originalFiles']:
 f=Path(old['path']);assert f.resolve()==f and str(f).startswith(str(r/'userData')+'/');assert f.is_file() and h(f)==old['hash'] and f.stat().st_size==old['bytes']
 assert {'device':str(f.stat().st_dev),'inode':str(f.stat().st_ino)}==old['identity']
repo=Path(x['repo']);assert repo.resolve()==repo and str(repo).startswith(str(r/'userData')+'/')
env={'PATH':'/usr/bin:/bin','HOME':str(r/'home'),'GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','GIT_TERMINAL_PROMPT':'0','GIT_ALLOW_PROTOCOL':'','GIT_NO_LAZY_FETCH':'1'}
def git(*args):
 b=subprocess.run(['/usr/bin/git','-c','core.hooksPath=/dev/null','-C',str(repo),*args],env=env,check=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=5).stdout
 return b.decode().strip()
assert git('rev-parse','--verify','refs/heads/'+x['branch']+'^{commit}')==x['head']
assert git('show',x['head']+':sample.txt')=='Actual fixed accepted private text.' and git('show',x['base']+':sample.txt')=='Original retained project bytes.'
assert x['checkout'] not in git('worktree','list','--porcelain')
manifest=r.parent/'DEV80-source-manifest.json';assert h(manifest)=='33a446c410aacfe3800ff3ba585445426a57784366cb8f3a729f72ea5b87cf1a'
m=read(manifest);entries=m['overlay']+m['approvedAssets'];assert len(entries)==363
for t in entries:assert h(r/'source'/t['path'])==t['sha256']
raw=[{'path':f.name,'sha256':h(f)} for f in sorted((r/'evidence').glob('a047-git-fact-*.json'))];assert len(raw)==4
v={'scope':'Actual physical private cleanup, original controlled test-only carrier/semantic evidence not real native supplier or project ACL','sourceManifestSHA256':h(manifest),'all363ProductionPathsExact':True,'actualEvidenceSHA256':h(e),'actualReopenSHA256':h(post),'databaseSHA256':before,'immutableBeforeAfterExact':True,'workerPid':59943,'ownHolderAndWorkerClear':True,'all10CarrierGroupsActualStopped':True,'safetyCounts':safe,'originalWorks':works,'physicalCheckoutAbsent':True,'otherCheckoutRetained':True,'gitBranchCommitRetained':x['head'],'gitBaseRetained':x['base'],'originalProtectedPhysicalFiles':actual['originalFiles'],'reviewId':z['originalReview']['id'],'deliveryReceipt':z['originalDelivery'],'originalCleanupReceipt':actual['positive']['receipt'],'rawFourActualGitChecks':raw,'normalActualRemoveEffects':actual['actualRemoveEffects'],'originalReopenLookupOnly':True}
manual=r/'evidence/A047-actual-manual-terminal-S.json';assert h(manual)=='32824340f5287a2de119f5017ed470505531f1058c4ec3e54ef4145bb56c4368'
m=read(manual);term=read(r/'terminal-identities-closed.json');A=m['actualOriginalA'];B=m['actualOriginalB'];after=m['actualSameBafter']
assert m['Aheld']['items'][0]['state']=='retained' and m['Aheld']['items'][0]['previewDigest'] is None and m['eligibleAfterA']['items'][0]['state']=='eligible'
assert m['Aexit']['identity']==A['identity'] and m['Aexit']['exitCode']==m['Bexit']['exitCode']==0 and m['Aexit']['actualState']==m['Bexit']['actualState']=='stopped'
assert B['identity']==after['identity']==m['Bexit']['identity'] and B['ptyId']==after['ptyId']==m['Bexit']['ptyId'] and B['pwd']==after['pwd']
assert A['actualEcho']==A['marker']+':'+A['pwd'] and B['actualEcho']==B['marker']+':'+B['pwd'] and after['actualEcho']==after['marker']+':'+after['pwd']
assert m['actualRemoveEffects']==1 and m['actualPtYsAfter']==0 and m['normalProcessOnly'] and m['providerCalls']==m['appLaunches']==0
assert (r/'terminal-identities-closed.exit').read_text().strip()=='0' and not (r/'terminal-identities-closed.stderr').read_bytes()
assert term['entries']==[{**a['identity'],'state':'stopped'} for a in (A,B)]
v['manualTerminalEvidenceSHA256']=h(manual);v['nativeExactTerminalIdentitiesClosed']=term;v['actualManualARefusedBeforeExit']=True;v['actualIndependentManualBPreserved']=True;v['actualManualNormalExitBoth']=True
out=r/'independent-postclose.json';assert not out.exists();out.write_text(json.dumps(v,indent=2,ensure_ascii=False)+'\n');print('postclose',h(out),'DB',before,'safety',len(safe))
