#!/usr/bin/env python3
"""A051 independent immutable evidence review; never relaunch original fixture or any production App."""
import datetime,hashlib,json,pathlib,sqlite3,subprocess
D=pathlib.Path('/private/tmp/willyou-bot-development.g3HVpS/DEV87-A051-run.sd5fQ9');R=D.parent;U=D/'userData';E=D/'evidence';db=U/'smartdd.db'
assert all(p.resolve()==p for p in (D,U,E,db))
J=lambda p:json.loads(p.read_text());h=lambda b:hashlib.sha256(b).hexdigest();sha=lambda p:h(p.read_bytes());canon=lambda v:json.dumps(v,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()
def own(p):
 p=pathlib.Path(p); assert p.resolve()==p and D in p.parents;return p
def git(p,*args):
 p=own(p);return subprocess.check_output(['/usr/bin/git','-c','core.hooksPath=/dev/null',*args],cwd=p,env={'PATH':'/usr/bin:/bin','HOME':str(D/'home'),'GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','GIT_TERMINAL_PROMPT':'0','GIT_ALLOW_PROTOCOL':'','GIT_NO_LAZY_FETCH':'1'},encoding='utf8',timeout=5).strip()
assert (D/'vitest.exit').read_text().strip()=='0'
v=J(D/'vitest.json');assert v['success'] and v['numTotalTests']==v['numPassedTests']==1 and v['numFailedTests']==0
mi=J(D/'source-input.json');manifest=R/'DEV87-source-manifest.json';assert sha(manifest)==mi['sourceManifestSHA256']=='581abaa461b219bffcc139e7cf57ae3e64af7bf68a4488c67a5e43ab13c6eb95'
m=J(manifest);source=m['overlay']+m['approvedAssets'];assert len(source)==363 and all(sha(D/'source'/r['path'])==r['sha256']==sha(R/'DEV87-source'/r['path']) for r in source)
native=R/'DEV76-release/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity';assert sha(native)==mi['identityHelperSHA256']
assert sha(D/'fixture.test.ts')==sha(D/'source/src/main/core/bots/a051-dev87-private.test.ts')=='74d81cb6d7a9e5352b7b926c43bc34278b9159dbb1123281e2a8c2ae6e7edc34'
carrier=D/'source/src/main/core/bots/a051-owned-carrier.mjs';assert sha(carrier)=='90fcf44f654d10f794e9f886656e85300b56c0e48ea16d6a74e62d8f98bcd0e0'
names=('A051-01-ordinary-original-entry.json','A051-02-physical-same-root-overlap.json','A051-03-independent-Work-admitted-during-original-overlap.json','A051-04-original-normal-end-retained.json')
p1,p2,p3,p4=(J(E/n) for n in names);clean=J(U/'cleanup-original.json')
assert clean['databaseClosed'] and not clean['walExists'] and not clean['shmExists'] and not db.with_name(db.name+'-wal').exists() and not db.with_name(db.name+'-shm').exists()
assert not clean['queueBeforeClose'] and all(v==0 for v in clean['finalCounts'].values())
assert clean['actualAppLaunchCount']==clean['actualNativeModelSpawnCount']==clean['providerCalls']==clean['explicitQueueCancellationCount']==0
assert clean['actualInertOsSpawnCount']==len(clean['actualCarrierProofs'])==6
ids=[]
for p in clean['actualCarrierProofs']:
 i=p['before']['identity'];ids.append(i);assert p['before']['group']=={'state':'running','processes':[i]}
 assert p['after']=={'exit':{'pid':i['pid'],'code':0,'signal':None},'identity':i,'state':'stopped','group':{'state':'stopped','processes':[]}}
assert len({i['pid'] for i in ids})==6
obs=json.loads(subprocess.check_output([str(native),'--observe-owned-identities']+[a for i in ids for a in (str(i['pid']),i['startedAt'])],timeout=5))
assert obs['schema']==6 and obs['state']=='observed' and len(obs['entries'])==6
assert all(dict(i,state='stopped')==e for i,e in zip(ids,obs['entries']))
worker=subprocess.run(['/bin/ps','-p',str(clean['workerPid']),'-o','pid='],capture_output=True,text=True,timeout=3)
assert worker.returncode==1 and not worker.stdout.strip()
holder=subprocess.run(['/usr/sbin/lsof','-t','--',str(db)],capture_output=True,text=True,timeout=5)
assert holder.returncode==1 and not holder.stdout.strip() and not holder.stderr.strip()
dbhash=sha(db);mtime=db.stat().st_mtime_ns
A=p1['ordinary'];B=p2['ordinary'];C=p3['firstDuringWork']['ordinary'];F=p3['afterBothWrites']['ordinary'];Z=p4['ordinary'];assert [x['label'] for x in A+B+C+F+Z]==['O','Q']*5
for arr in (B,C,F):
 for i,o in enumerate(arr):
  assert o['taskId']==A[i]['taskId'] and o['source']==A[i]['source'] and o['birth']==A[i]['physical']['identity']
  assert o['cwd']==p1['projectBefore']['root']==str(U/'project-A') and o['cwdIdentity']==A[i]['cwdIdentity']==A[1-i]['cwdIdentity']
  assert o['group']=={'state':'running','processes':[o['birth']]} and not o['readOnly'] and not o['managedContext']
  assert o['nativeBinding']==A[i]['nativeBindingId'] and o['nativeTurn']==A[i]['nativeTurnId']
  assert o['file']['path']==str(U/'project-A'/('a051-'+o['label']+'.txt'))
for a in (p1['ordinarySlots'],p2['slotCounts'],p3['ordinarySlots'],p4['ordinarySlots']):
 assert len(a)==5 and set(a.values())=={0}
assert A[0]['taskId']!=A[1]['taskId'] and A[0]['nativeBindingId']!=A[1]['nativeBindingId'] and A[0]['nativeTurnId']!=A[1]['nativeTurnId']
assert A[0]['selection']==A[1]['selection'] and B[0]['file']['inode']!=B[1]['file']['inode']
assert p2['sameExactDirectory'] and p2['differentFixedOwnFiles']
start=max(int(x['observedAtNs']) for x in B);during=max(int(x['observedAtNs']) for x in C);last=min(int(x['observedAtNs']) for x in F)
assert start<during<last
assert p3['firstDuringWork']['managed']['turnStatus']=='started' and p3['afterBothWrites']['managed']['turnStatus']=='started'
assert p3['firstDuringWork']['managed']['admissionState']=='claimed' and p3['afterBothWrites']['managed']['admissionState']=='claimed'
assert p3['firstDuringWork']['managed']['birth']==p3['afterBothWrites']['managed']['birth']
assert p4['qStillActiveAfterO']['source']==A[1]['source'] and p4['managedStillActiveAfterO']['source']==p3['firstDuringWork']['managed']['source']==p4['managedAfterQ']['source']
assert p4['managedAfterQ']['admissionState']=='claimed'
assert p4['ordinary'][0]['physical']['after']['state']==p4['ordinary'][1]['physical']['after']['state']=='stopped'
for i,o in enumerate(Z):
 label=o['label'];before=f'A051 ordinary {label} original fixed bytes.\n';after=before+f'A051 ordinary {label} second fixed bytes.\n'
 assert o['source']==A[i]['source'] and A[i]['first']['digest']==B[i]['file']['sha256']==h(before.encode())
 assert C[i]['file']['content']==before and F[i]['file']['content']==o['file']['content']==after and p3['append'+label]['digest']==h(after.encode())
 physical=own(o['file']['path']);assert physical.read_text()==after and physical.stat().st_ino==o['file']['inode']==B[i]['file']['inode'] and sha(physical)==o['file']['sha256']==h(after.encode())
 assert int(A[i]['first']['at'])<int(p3['append'+label]['at'])<last
 assert o['physical']['after']['exit']['code']==0
project=own(p4['projectAfter']['root']);other=own(p4['independentBefore']['root'])
assert project!=other and git(project,'rev-parse','HEAD')==p1['projectBefore']['head']==p4['projectAfter']['head']
assert sha(project/'sample.txt')==p1['projectBefore']['sample']==p4['projectAfter']['sample']
assert sorted(git(project,'status','--porcelain=v1','-uall').splitlines())==['?? a051-O.txt','?? a051-Q.txt']
assert git(other,'rev-parse','HEAD')==p4['independentBefore']['head'] and sha(other/'sample.txt')==p1['projectBefore']['sample'] and git(other,'status','--porcelain=v1','-uall')==''
safe_sql={
 'activeRuns':"SELECT count(*) FROM capability_runs WHERE ended_at IS NULL",
 'activeProcesses':"SELECT count(*) FROM capability_run_processes WHERE ended_at IS NULL",
 'activeActivities':"SELECT count(*) FROM capability_run_activities WHERE ended_at IS NULL",
 'openTurns':"SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')",
 'activeDelegations':"SELECT count(*) FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')",
 'openAdmissions':"SELECT count(*) FROM bot_admissions WHERE state IN ('queued','claimed','unknown')",
 'activeDirectoryQueue':"SELECT count(*) FROM agent_directory_queue WHERE state IN ('queued','active')",
 'probes':"SELECT count(*) FROM bot_native_profile_probes",
 'providers':"SELECT count(*) FROM ai_providers",
 'secrets':"SELECT count(*) FROM app_secrets",
 'requests':"SELECT count(*) FROM agent_requests",
 'pendingCleanup':"SELECT count(*) FROM agent_pending_cleanup",
 'unsettledBudget':"SELECT count(*) FROM bot_budget_operations WHERE state<>'settled' OR settled_at IS NULL",
 'unsettledAttempt':"SELECT count(*) FROM bot_execution_attempts WHERE settled_at IS NULL",
 'unconsumedResult':"SELECT count(*) FROM bot_actual_results WHERE state<>'consumed' OR consumed_at IS NULL"
}
with sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True) as c:
 c.row_factory=sqlite3.Row
 assert c.execute('PRAGMA integrity_check').fetchone()[0]=='ok' and not c.execute('PRAGMA foreign_key_check').fetchall()
 rows=lambda sql,*args:[dict(r) for r in c.execute(sql,args)]
 def one(sql,*args):
  rr=rows(sql,*args);assert len(rr)==1,(sql,len(rr));return rr[0]
 safe={k:c.execute(q).fetchone()[0] for k,q in safe_sql.items()};assert len(safe)==15 and set(safe.values())=={0} and all(safe[k]==v for k,v in p4['allZero'].items())
 independentOrdinary=[]
 for i,o in enumerate(Z):
  t=o['source']['taskId'];run=o['source']['runId'];turn=o['source']['turnId'];label=o['label']
  task=one("SELECT t.id,t.title,t.project_id,t.dir_id,t.cwd,a.parent_task_id,a.selection_json,a.archived_at FROM tasks t JOIN agent_tasks a ON a.task_id=t.id WHERE t.id=?",t)
  assert task['cwd']==str(project) and task['project_id']=='project' and task['parent_task_id'] is None and task['archived_at'] is None
  assert json.loads(task['selection_json'])==A[i]['selection']
  orig=one("SELECT * FROM agent_turns WHERE task_id=?",t);assert orig==o['turn'] and orig['turn_id']==turn and orig['run_id']==run and orig['source_kind']=='user' and orig['status']=='completed' and orig['ended_at']
  assert json.loads(orig['input_ref'])['text']==json.loads(A[i]['input']['input_ref'])['text']
  b=one("SELECT * FROM agent_bindings WHERE task_id=?",t);assert b==o['binding'] and b['native_id']==A[i]['nativeBindingId']
  r=one("SELECT run_id,task_id,pid,process_started_at,state,ended_at,binding_id,driver_id FROM capability_runs WHERE task_id=?",t);assert r['run_id']==run and r['binding_id']==b['binding_id'] and r['driver_id']==b['driver_id'] and r['state']=='stopped' and r['ended_at'] and r['pid']==ids[i]['pid'] and r['process_started_at']==ids[i]['startedAt']
  result=one("SELECT item_id,task_id,run_id,turn_id,type,revision,terminal_state,payload_ref FROM agent_items WHERE task_id=? AND type='assistant_message'",t)
  assert result['item_id']==o['item']['itemId'] and result['revision']==o['body']['revision'] and result['run_id']==run and result['turn_id']==turn and result['terminal_state']=='completed' and json.loads(result['payload_ref'])==json.loads(o['body']['text'])
  assert all(c.execute(f'SELECT count(*) FROM {table} WHERE task_id=?',(t,)).fetchone()[0]==0 for table in ('bot_work_actor_bindings','bot_admissions','bot_budget_operations','agent_directory_queue'))
  assert not rows('SELECT delegation_id FROM agent_delegations WHERE parent_task_id=? OR child_task_id=?',t,t)
  independentOrdinary.append({'task':task,'originalTurn':orig,'originalRun':r,'originalNativeBindingId':b['native_id'],'originalBindingId':b['binding_id'],'originalResult':result,'physicalFile':o['file']})
 allRuns=rows('SELECT run_id,task_id,pid,process_started_at,state,ended_at,driver_id FROM capability_runs')
 assert len(allRuns)==6 and {(r['pid'],r['process_started_at']) for r in allRuns}=={(i['pid'],i['startedAt']) for i in ids} and all(r['state']=='stopped' and r['ended_at'] and r['driver_id']=='claude-sdk' for r in allRuns)
 d=p4['managedDelivered'];w=one('SELECT id,work_id,project_id,team_id,state,launch_receipt_id,ended_at FROM bot_work_runs WHERE id=?',d['runId'])
 assert w['state']=='delivered' and w['ended_at'] and w['work_id']==p3['firstDuringWork']['workId']==d['workId'] and w['project_id']=='other' and w['launch_receipt_id']
 res=one('SELECT id,attempt_id,work_run_id,task_id,actual_attempt_id,state,consumer_receipt_id,proof_digest FROM bot_actual_results WHERE work_run_id=?',w['id'])
 assert res['state']=='consumed' and res['id']==d['result']['id'] and d['result']['retainedVerified'] and d['result']['consumer']['verified'] and res['consumer_receipt_id']==d['result']['consumer']['receiptId']
 attempt=one("SELECT id,work_id,work_run_id,agent_task_id,delegation_id,agent_attempt_id,agent_run_id,agent_turn_id,state,settled_at FROM bot_execution_attempts WHERE id=?",d['settled']['id'])
 assert all(attempt[k]==d['settled'][k] for k in attempt) and attempt['state']=='completed'
 ad=one("SELECT id,task_id,turn_id,run_id,state,released_at,drain_proof_digest FROM bot_admissions WHERE id=?",p3['firstDuringWork']['managed']['admissionId'])
 assert ad['state']=='released' and ad['released_at'] and ad['drain_proof_digest'] and ad['task_id']==attempt['agent_task_id'] and ad['turn_id']==attempt['agent_turn_id'] and ad['run_id']==attempt['agent_run_id']
 receipt=one("SELECT id,causation_id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-verified'",w['id'])
 assert json.loads(receipt['payload_json'])['proof']==d['verified'] and receipt['causation_id']==d['delivery']['receiptId']
 art=one('SELECT v.id,v.artifact_id,v.digest,v.attempt_id,v.content_ref_json,v.git_proof_json,c.owner_kind,c.owner_id,c.project_id FROM bot_artifact_versions v JOIN bot_artifacts a ON a.current_version_id=v.id JOIN bot_content_objects c ON c.id=v.content_id WHERE a.work_run_id=?',w['id'])
 assert art['digest']==d['artifact']['digest'] and art['id']==d['artifact']['versionId']
 gp=json.loads(art['git_proof_json']);ws=one("SELECT workspace_id,path,repo_root,branch,base_commit,state,child_task_id FROM agent_workspaces WHERE workspace_id=?",gp['workspaceId'])
 assert ws['state']=='ready' and ws['repo_root']==str(other) and git(ws['path'],'rev-parse','HEAD')==gp['commitSha']==d['head'] and git(ws['repo_root'],'rev-parse','refs/heads/'+ws['branch'])==d['head'] and git(ws['path'],'rev-parse','HEAD^')==gp['baseCommit']==d['base'] and git(ws['path'],'status','--porcelain=v1','-uall')==''
 assert git(ws['repo_root'],'show',d['head']+':sample.txt')=='Actual fixed accepted private text.'
 ref=json.loads(art['content_ref_json']);obj=own(U/'bot-work-content/objects'/h(canon({'kind':art['owner_kind'],'id':art['owner_id'],'projectId':art['project_id']}))/ref['id']);assert obj.is_file() and obj.stat().st_size==ref['bytes'] and sha(obj)==ref['digest']==art['digest']
 artifactCopy=E/'retained-authored-independent.md';assert not artifactCopy.exists()
 rawProofs=[]
 for e in d['facts']:
  f=e['fact'];r=own(f['rawPath']);assert sha(r)==f['digest']==f['proof']['fullOutput']['digest'];dat=J(r);assert dat['attemptId']==art['attempt_id'] and dat['source']==d['source'] and dat['head']==d['head'] and dat['pass'] is True
  rawProofs.append({'file':str(r.relative_to(D)),'digest':sha(r),'kind':dat['observationKind']})
 evs=rows('SELECT id,proof_json FROM bot_operation_evidence WHERE attempt_id=?',art['attempt_id'])
 assert len(evs)==3 and sorted(json.loads(ev['proof_json'])['observations'][0]['kind'] for ev in evs)==['author-self-test','change-fact','validation']
 for ev in evs:
  p=json.loads(ev['proof_json']);o=p['observations'][0];assert o['target']['versionId']==art['id'] and o['status']=='pass';assert sum(1 for r in rawProofs if r['digest']==p['fullOutput']['digest'])==1
 assert len(rows('SELECT workspace_id FROM agent_workspaces'))==1
 assert len(rows('SELECT id FROM bot_work_runs'))==1
 artifactCopy.write_bytes(obj.read_bytes());assert sha(artifactCopy)==sha(obj)
 artifact={'version':art['id'],'digest':art['digest'],'retainedCopy':str(artifactCopy.relative_to(D)),'gitProof':gp,'registeredWorkspace':ws,'rawEvidence':rawProofs}
assert sha(db)==dbhash and db.stat().st_mtime_ns==mtime and not db.with_name(db.name+'-wal').exists() and not db.with_name(db.name+'-shm').exists()
white=[D/'source-input.json',D/'fixture.test.ts',carrier,D/'verify-closed.py',D/'vitest.json',D/'vitest.exit',D/'test.stdout',U/'cleanup-original.json']+[E/n for n in names]+[D/r['file'] for r in rawProofs]+[artifactCopy]
out={'classification':'A051 original F5 four-step I/S actual local production Host/AgentTask/M14/Git/SQLite and real owned OS, controlled transport only; no native supplier qualification, not actual E','root':str(D),'sourceManifestSHA256':sha(manifest),'all363SourcePathsIdentical':True,'vitestPassed':1,'originalContract':{'1':'Two original ordinary independent production entries accepted exact input keys, separate bindings, same physical cwd and same controlled model','2':'Two owned real pipe carriers actually overlapped; each only wrote/appended its own fixed bytes while other unchanged','3':'Independent project P2 Work actual accepted/admitted and child active while ordinary O/Q both actually active, zero ordinary actor/admission/budget/queue/delegation rows','4':'Original ordinary turns/results/bindings retained and each naturally stopped; Q and W remained active after O, W active after Q, independent original Work delivered; no additional engines or rebinding'},'ordinary':independentOrdinary,'overlap':{'sameRealRoot':str(project),'startObservedNs':str(start),'independentWorkObservedNs':str(during),'bothSecondWritesObservedNs':str(last),'positiveObservedOverlapLowerBoundMs':(last-start)/1000000,'ordinaryPids':[x['pid'] for x in ids[:2]],'independentWorkActualChildPid':p3['firstDuringWork']['managed']['birth']['pid'],'ordinarySlotRows':p4['ordinarySlots'],'originalMainHeadUnchanged':p1['projectBefore']['head'],'originalSampleSHA256':p1['projectBefore']['sample']},'independentWork':w,'actualAttempt':attempt,'actualReleasedAdmission':ad,'actualResult':res,'deliveryReceipt':receipt,'artifact':artifact,'allSixOwnKernelBirthsStopped':obs['entries'],'workerPid':clean['workerPid'],'workerAbsent':True,'immutableDatabase':{'sha256Before':dbhash,'sha256After':sha(db),'mtimeUnchanged':True,'integrity':'ok','foreignKeyViolations':0,'WAL':False,'SHM':False,'exactHolderCount':0,'safety15':safe},'controlledAdapterOnly':True,'realProviderCalls':0,'nativeModelCalls':0,'actualAppLaunches':0,'ordinaryAndManagedSameProductionRunService':True,'allowedEvidenceFiles':[{'path':str(p.relative_to(D)),'sha256':sha(p)} for p in white]}
p=E/'closed-independent.json';assert not p.exists();p.write_text(json.dumps(out,indent=2,ensure_ascii=False)+'\n');print('PASS original I/S 1/1, 6 own births stopped, 15 safety=0, overlap ms',out['overlap']['positiveObservedOverlapLowerBoundMs'],'evidence SHA',sha(p))
