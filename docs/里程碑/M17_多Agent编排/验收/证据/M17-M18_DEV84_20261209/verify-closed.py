#!/usr/bin/env python3
"""Independent, read-only observation of this single normally exited own A053 root."""
import hashlib,json,os,pathlib,sqlite3,subprocess,sys
D=pathlib.Path('/private/tmp/willyou-bot-development.g3HVpS/DEV80-A053-run.or4uxX'); R=D.parent; U=D/'userData'; E=D/'evidence'; db=U/'smartdd.db'
assert D.resolve()==D and U.resolve()==U and E.resolve()==E and db.resolve()==db
assert (D/'vitest.exit').read_text().strip()=='0'
def J(p): return json.loads(p.read_text())
def sha(b): return hashlib.sha256(b).hexdigest()
def digest(p): return sha(p.read_bytes())
def within(p):
 p=pathlib.Path(p); assert p.resolve()==p and D in p.parents and p.is_file(); return p
def dirwithin(p):
 p=pathlib.Path(p); assert p.resolve()==p and D in p.parents and p.is_dir(); return p
def canonical(v): return json.dumps(v,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()
assert not db.with_name(db.name+'-wal').exists() and not db.with_name(db.name+'-shm').exists()
source_manifest=R/'DEV80-source-manifest.json'; assert digest(source_manifest)=='33a446c410aacfe3800ff3ba585445426a57784366cb8f3a729f72ea5b87cf1a'
m=J(source_manifest); rows=m['overlay']+m['approvedAssets']; assert len(rows)==363 and len({r['path'] for r in rows})==363
assert all(digest(D/'source'/r['path'])==r['sha256']==digest(R/'DEV80-source'/r['path']) for r in rows)
assert digest(D/'fixture.test.ts')==digest(D/'source/src/main/core/bots/a053-dev80-private.test.ts')=='eac6a50979ef889a52ba8b97087622b04b226e9b7a1b8f8e239940a7d7e200df'
native=R/'DEV76-release/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity'; assert digest(native)=='5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080'
result=J(D/'vitest.json'); assert result['success'] and result['numTotalTests']==result['numPassedTests']==1 and result['numFailedTests']==0
clean=J(U/'cleanup-original.json'); assert clean['databaseClosed'] and not clean['walExists'] and not clean['shmExists'] and not clean['queueBeforeClose']; assert clean['actualAppLaunchCount']==clean['actualNativeModelSpawnCount']==clean['providerCalls']==clean['explicitQueueCancellationCount']==0; assert all(v==0 for v in clean['finalCounts'].values())
v=J(E/'A053-05-original-terminal-receipts-and-preservation.json'); p=J(E/'A053-03-actual-metadata-critical-period-and-live-overlap.json'); j=J(E/'A053-raw-metadata-journal.json'); b1=J(E/'A053-02-disjoint-completes-while-shared-metadata-pending.json'); overlapped=J(E/'A053-04-fixed-local-results-while-both-owned-carriers-live.json')
assert v['actualAppLaunches']==v['actualNativeModels']==v['providerCalls']==v['deletedPaths']==0 and not v['realSoftwareOrGeneralACLQualification'] and v['actualControlledGitPreparation'] and not v['actualControlledIntegration']
assert set(j['peak'].values())=={1} and j['firstHeld'] and j['firstReleased']; events=j['events']; shared=v['main']['path']; other=v['disjoint']['path']
def events_for(kind,root): return [x for x in events if x['kind']==kind and x['cwd']==root]
def ns(x):return int(x['timeNs'])
enter,spawn,done,create,release=map(lambda kind:events_for(kind,shared),('metadata-enter','metadata-spawn','metadata-settled','create-enter','first-test-release')); assert list(map(len,(enter,spawn,done,create,release)))==[2,2,2,2,1]
assert ns(create[1])<ns(done[0])<=ns(enter[1]); assert ns(events_for('metadata-settled',other)[0])<ns(release[0]); assert all(e['code']==0 for e in done+events_for('metadata-settled',other))
assert len(b1['queuedSnapshot'])==1 and not any(e['kind']=='metadata-spawn' and e['cwd']==shared for e in b1['actualEvents'])
for root in (shared,other):
 for s,e in zip(events_for('metadata-spawn',root),events_for('metadata-settled',root)):
  assert s['taskId']==e['taskId'] and s['pid']==e['pid'] and s['identity']['pid']==s['pid'] and ns(s)<ns(e)
assert len(p['overlapBefore'])==3 and len(overlapped['overlapAfter'])==3 and len(overlapped['middle'])==2
for obs in p['overlapBefore']+overlapped['middle']+overlapped['overlapAfter']+[v['bStillLiveAfterDeliveryA']]:
 assert obs['state']=='running' and obs['turn']=='started' and obs['group']['state']=='running' and obs['group']['processes']==[obs['birth']]
assert v['bStillLiveAfterDeliveryA']['birth']==p['authorB']['identity']
ids=[]
for c in clean['actualCarrierProofs']:
 ident=c['before']['identity']; assert c['before']['group']=={'state':'running','processes':[ident]} and c['after']['identity']==ident and c['after']['state']=='stopped' and c['after']['group']=={'state':'stopped','processes':[]} and c['after']['exit']=={'pid':ident['pid'],'code':0,'signal':None}; ids.append(ident)
git_ids=[e['identity'] for e in events if e['kind']=='metadata-spawn']; assert len(ids)==8 and len(git_ids)==3 and len({x['pid'] for x in ids+git_ids})==11
# Only exact identities of our original owned processes, no signalling, no
# broad process scan or inspection of any other process contents.
helper_args=[str(native),'--observe-owned-identities']+[part for i in ids+git_ids for part in (str(i['pid']),i['startedAt'])]
obs=json.loads(subprocess.check_output(helper_args,timeout=4)); assert obs['schema']==6 and obs['state']=='observed' and len(obs['entries'])==11
for i,e in zip(ids+git_ids,obs['entries']): assert dict(i,state='stopped')==e
worker=subprocess.run(['/bin/ps','-p',str(clean['workerPid']),'-o','pid='],capture_output=True,text=True,timeout=3); assert worker.returncode==1 and not worker.stdout.strip()
# Exact database holder is an additional independent read-only observation.
holder=subprocess.run(['/usr/sbin/lsof','-t','--',str(db)],capture_output=True,text=True,timeout=5)
assert holder.returncode==1 and not holder.stdout.strip() and not holder.stderr.strip(), {'returncode':holder.returncode,'stdoutEmpty':not holder.stdout.strip(),'stderr':holder.stderr}
git_env={'PATH':'/usr/bin:/bin','HOME':str(D/'home'),'GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','GIT_OPTIONAL_LOCKS':'0','GIT_TERMINAL_PROMPT':'0','GIT_ALLOW_PROTOCOL':'','GIT_NO_LAZY_FETCH':'1'}
def g(dir,*args):return subprocess.check_output(['/usr/bin/git','--no-optional-locks','-c','core.hooksPath=/dev/null',*args],cwd=dirwithin(dir),env=git_env,text=True,timeout=4).strip()
sha_before=digest(db); mt_before=db.stat().st_mtime_ns; file_before={k:digest(within(path)) for k,path in {'main_sample':pathlib.Path(shared)/'sample.txt','sentinel':v['main']['sentinel'],'authorA_file':pathlib.Path(v['treeFacts'][0]['workspace']['path'])/'sample.txt','authorB_file':pathlib.Path(v['treeFacts'][1]['workspace']['path'])/'sample.txt','disjoint_sample':pathlib.Path(other)/'sample.txt'}.items()}
assert g(shared,'rev-parse','HEAD')==v['main']['head'] and g(shared,'status','--porcelain=v1','-uall')==v['main']['status'] and file_before['sentinel']==v['main']['sentinelDigest']
assert g(other,'rev-parse','HEAD')==v['disjoint']['head']==g(v['disjoint']['workspace']['path'],'rev-parse','HEAD');assert g(other,'status','--porcelain=v1','-uall')==g(v['disjoint']['workspace']['path'],'status','--porcelain=v1','-uall')==''
expected_common=dirwithin(p['commonGitDirectory']); actual_git=[]; artifacts=[]
with sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True) as c:
 c.row_factory=sqlite3.Row; assert c.execute('PRAGMA integrity_check').fetchone()[0]=='ok' and not c.execute('PRAGMA foreign_key_check').fetchall()
 # No reads of credential contents; counts only.
 safety_queries=dict(v['safetyQueries'],activeDirectoryQueue='SELECT count(*) FROM agent_directory_queue WHERE ended_at IS NULL',nativeRequests='SELECT count(*) FROM agent_requests',pendingCleanup='SELECT count(*) FROM agent_pending_cleanup',activeLeases='SELECT count(*) FROM capability_resource_leases WHERE ended_at IS NULL')
 counts={k:c.execute(sql).fetchone()[0] for k,sql in safety_queries.items()};assert len(counts)==15 and all(v==0 for v in counts.values())
 states={table:[dict(r) for r in c.execute(f'SELECT state,count(*) AS count FROM {table} GROUP BY state ORDER BY state')] for table in ('bot_work_runs','bot_execution_attempts','bot_actual_results','bot_admissions','bot_budget_operations','agent_workspaces','agent_intents')}
 assert states=={'bot_work_runs':[{'state':'delivered','count':2}],'bot_execution_attempts':[{'state':'completed','count':2}],'bot_actual_results':[{'state':'consumed','count':2}],'bot_admissions':[{'state':'released','count':8}],'bot_budget_operations':[{'state':'settled','count':8}],'agent_workspaces':[{'state':'ready','count':3}],'agent_intents':[{'state':'done','count':3}]},states
 for t,dkey in zip(v['treeFacts'],('deliveryA','deliveryB')):
  x=t['workspace']; w=c.execute('SELECT workspace_id,task_id,child_task_id,repo_root,path,branch,base_commit,state FROM agent_workspaces WHERE workspace_id=?',(x['workspace_id'],)).fetchone(); assert dict(w)=={k:x[k] for k in w.keys()}
  assert dirwithin(x['path']) and dirwithin(pathlib.Path(g(x['path'],'rev-parse','--path-format=absolute','--git-common-dir')).resolve())==expected_common
  current=g(x['path'],'rev-parse','HEAD'); branch=g(shared,'rev-parse','refs/heads/'+x['branch']); assert current==branch==t['currentHead']==t['branchHead'];assert g(x['path'],'rev-parse','HEAD^')==x['base_commit']==v['main']['head']; assert g(x['path'],'status','--porcelain=v1','-uall')=='' and g(shared,'diff','--name-status',x['base_commit'],current)=='M\tsample.txt';assert g(shared,'show',current+':sample.txt')==t['actualText'].strip()
  assert within(pathlib.Path(x['path'])/'sample.txt').read_text()==t['actualText']
  work=c.execute('SELECT id,work_id,state,ended_at FROM bot_work_runs WHERE id=?',(t['runId'],)).fetchone(); assert work['work_id']==t['workId'] and work['state']=='delivered' and work['ended_at'] is not None
  attempt=c.execute('SELECT id,work_run_id,agent_task_id,agent_attempt_id,agent_run_id,agent_turn_id,state,settled_at FROM bot_execution_attempts WHERE id=?',(t['attemptId'],)).fetchone();assert attempt['work_run_id']==t['runId'] and attempt['agent_task_id']==t['source']['taskId'] and attempt['agent_run_id']==t['source']['runId'] and attempt['agent_turn_id']==t['source']['turnId'] and attempt['state']=='completed' and attempt['settled_at'] is not None
  terminal=c.execute('SELECT status FROM agent_turns WHERE turn_id=? AND task_id=?',(attempt['agent_turn_id'],attempt['agent_task_id'])).fetchone();assert terminal['status']=='completed'
  notification=c.execute('SELECT notified_at FROM agent_delegation_attempts WHERE attempt_id=?',(attempt['agent_attempt_id'],)).fetchone();assert notification['notified_at'] is not None
  expected_result=v[dkey]['result']; returned=c.execute('SELECT id,attempt_id,work_run_id,task_id,actual_attempt_id,state,consumer_receipt_id FROM bot_actual_results WHERE id=?',(expected_result['id'],)).fetchone();assert returned['attempt_id']==t['attemptId'] and returned['work_run_id']==t['runId'] and returned['task_id']==attempt['agent_task_id'] and returned['actual_attempt_id']==attempt['agent_attempt_id'] and returned['state']=='consumed' and returned['consumer_receipt_id']==expected_result['consumer']['receiptId'] and expected_result['consumer']['verified'] and expected_result['retainedVerified']
  proof=v[dkey]['deliveryProof']; assert proof['receiptId']==v[dkey]['delivery']['receiptId']; receipt=c.execute("SELECT id,causation_id FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-verified'",(t['runId'],)).fetchall();assert len(receipt)==1 and receipt[0]['causation_id']==proof['receiptId']
  art=c.execute('SELECT v.id,v.artifact_id,v.digest,v.attempt_id,v.content_ref_json,v.git_proof_json,c.owner_kind,c.owner_id,c.project_id FROM bot_artifact_versions v JOIN bot_content_objects c ON c.id=v.content_id JOIN bot_artifacts a ON a.current_version_id=v.id WHERE v.id=?',(t['ref']['versionId'],)).fetchone();assert art['artifact_id']==t['ref']['artifactId'] and art['digest']==t['ref']['digest'] and art['attempt_id']==t['attemptId'];git_proof=json.loads(art['git_proof_json']);assert git_proof['commitSha']==current and git_proof['workspaceId']==x['workspace_id'] and git_proof['baseCommit']==x['base_commit']
  ref=json.loads(art['content_ref_json']);owner={'kind':art['owner_kind'],'id':art['owner_id'],'projectId':art['project_id']};content=within(U/'bot-work-content/objects'/sha(canonical(owner))/ref['id']); assert content.stat().st_size==ref['bytes'] and digest(content)==ref['digest']==art['digest']
  evidence=c.execute('SELECT id,proof_json FROM bot_operation_evidence WHERE attempt_id=? ORDER BY id',(t['attemptId'],)).fetchall(); kinds=[]
  for row in evidence:
   q=json.loads(row['proof_json']);assert len(q['observations'])==1 and q['observations'][0]['status']=='pass' and q['observations'][0]['target']==t['ref'];kinds.append(q['observations'][0]['kind'])
  assert sorted(kinds)==['author-self-test','change-fact','validation']
  actual_git.append({'label':t['label'],'workId':t['workId'],'runId':t['runId'],'attemptId':t['attemptId'],'head':current,'base':x['base_commit'],'originalNotification':attempt['agent_attempt_id'],'resultId':returned['id'],'consumerReceipt':returned['consumer_receipt_id'],'deliveryReceipt':proof['receiptId'],'workspaceId':x['workspace_id'],'branch':x['branch'],'path':x['path'],'contentSHA256':art['digest'],'evidenceIds':[r['id'] for r in evidence]})
  artifacts.append({'label':t['label'],'actualObject':str(content),'sha256':digest(content),'bytes':content.stat().st_size,'versionId':art['id']})
assert digest(db)==sha_before and db.stat().st_mtime_ns==mt_before;assert not db.with_name(db.name+'-wal').exists() and not db.with_name(db.name+'-shm').exists()
# Preserve the exact six existing own local fact files; no writes to prior evidence.
raw=[]
for a in ('artA','artB'):
 for fact in overlapped[a]['facts']:
  fp=within(fact['fact']['rawPath']); assert fp.parent==E and digest(fp)==fact['fact']['digest'];r=J(fp); assert r['pass'] and r['actual']==r['expected']; raw.append({'path':str(fp.relative_to(D)),'sha256':digest(fp)})
assert len(raw)==6
for a in artifacts:
 dest=E/('retained-artifact-'+a['label']+'.md');assert not dest.exists(); content=within(a['actualObject']).read_bytes(); assert sha(content)==a['sha256'];dest.write_bytes(content);a['evidenceCopy']=str(dest.relative_to(D))
file_after={k:digest(within(path)) for k,path in {'main_sample':pathlib.Path(shared)/'sample.txt','sentinel':v['main']['sentinel'],'authorA_file':pathlib.Path(v['treeFacts'][0]['workspace']['path'])/'sample.txt','authorB_file':pathlib.Path(v['treeFacts'][1]['workspace']['path'])/'sample.txt','disjoint_sample':pathlib.Path(other)/'sample.txt'}.items()};assert file_before==file_after
assert result['numFailedTests']==0
whitelist=[D/'source-input.json',D/'fixture.test.ts',D/'source/src/main/core/bots/a053-owned-carrier.mjs',D/'verify-closed.py',D/'vitest.json',D/'vitest.exit',D/'test.stdout',U/'cleanup-original.json']+[E/n for n in ('A053-01-independent-accepted-work.json','A053-02-disjoint-completes-while-shared-metadata-pending.json','A053-03-actual-metadata-critical-period-and-live-overlap.json','A053-04-fixed-local-results-while-both-owned-carriers-live.json','A053-05-original-terminal-receipts-and-preservation.json','A053-raw-metadata-journal.json','retained-artifact-A.md','retained-artifact-B.md')]+[D/r['path'] for r in raw]
closed={'status':'passed','originalRoot':str(D),'testLevel':'I/S, actual ordinary Git worktree preparation and controlled real local owned-process overlap; no real native model, actual professional software integration, production ACL or capacity claim','sourceManifestSHA256':digest(source_manifest),'all363SourcePathsExact':True,'identityHelperSHA256':digest(native),'immutableDatabase':{'sha256Before':sha_before,'sha256After':digest(db),'mtimeUnchanged':True,'integrity':'ok','foreignKeyViolations':0,'wal':False,'shm':False,'lsofExactHolderCount':0,'safety15':counts,'states':states},'originalWorkerPID':clean['workerPid'],'workerStopped':True,'originalEightCarriersAndThreeGitCommandIdentities':obs['entries'],'originalMetadata':{'peakShared':j['peak'][shared],'peakDisjoint':j['peak'][other],'actualSharedGitPIDs':[x['pid'] for x in spawn],'disjointGitPIDs':[x['pid'] for x in events_for('metadata-spawn',other)],'firstSettledBeforeSecondEntered':True,'disjointFinishedWhileFirstSharedHeld':True,'boundary':'test-only bounded pre-issue hold; not a latency benchmark'},'actualTwoWorkOriginals':actual_git,'artifactEvidence':artifacts,'physicalFileHashesBefore':file_before,'physicalFileHashesAfter':file_after,'originalArtifactsRetained':True,'actualProviderCalls':0,'actualNativeModels':0,'actualAppLaunches':0,'worktreeCleanupOrDeleteEffects':0,'allowedEvidenceFiles':[{'path':str(x.relative_to(D)),'sha256':digest(x)} for x in whitelist]}
path=E/'closed-independent.json';assert not path.exists();path.write_text(json.dumps(closed,ensure_ascii=False,indent=2)+'\n');print('PASS independent closed 15 safety=0; 8+3 exact identities stopped; 2 original delivered and retained; 363 source hashes equal:',digest(path))
