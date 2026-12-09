from pathlib import Path
import json,hashlib,sqlite3,sys,subprocess,re
r=Path(sys.argv[1]);assert r.resolve()==r and str(r).startswith('/private/tmp/willyou-dev108-git-ordinary-');e=r/'evidence';load=lambda p:json.loads(p.read_text());sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
lock=e/'candidate-source-lock.json';assert sha(lock)=='38c045a9b6f660e2e5e4bfab138bbc37e59666a00a835020a90e771ca3673439';rows=load(lock)['paths'];assert len(rows)==378
for a in rows:assert sha(r/'source'/a['path'])==a['sha256'],a['path']
test=r/'source/src/main/core/bots/dev108-normal-linked-operations.test.ts';assert sha(test)=='c1d569305ae9369e4941dd66a6312cb6c690c2997e08eeef9e8a7031d5027b58'
assert (e/'typecheck.log').stat().st_size==0 and (e/'test-run.exit-code').read_text().strip()=='0'
log=re.sub(r'\x1b\[[0-9;]*m','',(e/'test-run.log').read_text());assert '1 passed (1)' in log and 'Failed Tests' not in log
summary=load(e/'04-summary.json');assert summary['noWrongCandidateSubmitted'] and summary['noOtherBotAttempt'] and summary['externalCalls']==summary['nativeCalls']==0
stages=[load(e/(key+'.json')) for key in ['01-actual-normal-conflict','02-resolved-but-pending','03-explicit-owner-completion']]
assert [s['actualOtherMarkers'] for s in stages]==[['CHERRY_PICK_HEAD'],['CHERRY_PICK_HEAD'],[]]
assert [s['actualUnmerged'] for s in stages]==[True,False,False]
assert [s['actualOrdinaryMergeChecker']['pass'] for s in stages]==[False,False,True]
for s in stages:
 assert s['unchanged'] and s['localBefore']==s['localAfter'] and s['localBefore']['tableCount']==170
 assert s['localBefore']['first']==stages[0]['localBefore']['first'] and s['originalSealed']==stages[0]['originalSealed']
 assert s['independentCurrentProof']==stages[0]['originalSealed']['proof'] and not s['localBefore']['first']['markers']
 assert s['externalCalls']==s['nativeCalls']==0
assert stages[0]['localBefore']['other']['head']==stages[1]['localBefore']['other']['head'] and stages[2]['localBefore']['other']['head']!=stages[1]['localBefore']['other']['head']
c=load(e/'fixture-close-1.json');assert c['workerPid']==32694 and c['controlledFixture'] and c['noApp'] and c['noNative'] and c['externalCalls']==0
f=c['closedFacts'][0];db=Path(f['path']);assert db.resolve()==db and db.is_relative_to(r/'tmp')
st=db.stat();ident={'device':str(st.st_dev),'inode':str(st.st_ino),'size':str(st.st_size),'sha256':sha(db)}
assert all(f[k]==v for k,v in ident.items()) and not any(Path(str(db)+x).exists() for x in ['-wal','-shm','-journal'])
cofile=e/'coordinator-exact-resource-release.json';co=load(cofile);assert sha(cofile)==sys.argv[2]
# Exact physical facts are independently provided by the coordinator after
# the standard runner exits. No alternative process probe is attempted here.
assert co['workerPid']==c['workerPid'] and co['workerAbsentESRCH'] and co['sidecarsAbsent'] and co['quickCheck']=='ok' and co['foreignKeyViolationCount']==0 and co['userTables']==170
assert co['dbIdentity']==ident
con=sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True);con.row_factory=sqlite3.Row;con.execute('PRAGMA query_only=ON')
val=lambda q:con.execute(q).fetchone()[0]
counts={'controlledOpenRuns':val("SELECT count(*) FROM capability_runs WHERE state IN ('preparing','prepared','active','stopping')"),'controlledUnknownTurns':val("SELECT count(*) FROM agent_turns WHERE status='unknown'"),'controlledUnsettledAttempts':val('SELECT count(*) FROM bot_execution_attempts WHERE settled_at IS NULL'),'artifacts':val('SELECT count(*) FROM bot_artifact_versions'),'providers':val('SELECT count(*) FROM ai_providers')}
assert all(counts[k]==f['activeRows'][k] for k in f['activeRows']) and counts['providers']==0
assert counts['controlledOpenRuns']==counts['controlledUnknownTurns']==counts['controlledUnsettledAttempts']==0 and counts['artifacts']==1
art=summary['originalArtifact'];rows=con.execute('SELECT id,artifact_id,ordinal,digest,git_proof_json FROM bot_artifact_versions WHERE id=?',(art['versionId'],)).fetchall();assert len(rows)==1;row=rows[0]
assert row['artifact_id']==art['artifactId'] and row['ordinal']==art['ordinal'] and row['digest']==art['digest'];assert json.loads(row['git_proof_json'])==stages[0]['originalSealed']['proof']
w=con.execute("SELECT workspace_id,child_task_id,path,repo_root,branch,base_commit,state FROM agent_workspaces WHERE kind='git_worktree' ORDER BY workspace_id").fetchall();assert len(w)==2 and {x['workspace_id'] for x in w}==set(summary['actualRegisteredWorktrees']) and all(x['state']=='ready' for x in w)
for row in w:
 assert Path(row['path']).resolve()==Path(row['path']) and Path(row['path']).is_relative_to(db.parent) and Path(row['repo_root']).is_relative_to(db.parent)
 env={'PATH':'/usr/bin:/bin','HOME':str(r/'home'),'GIT_CONFIG_GLOBAL':'/dev/null','GIT_CONFIG_NOSYSTEM':'1','GIT_OPTIONAL_LOCKS':'0','GIT_NO_REPLACE_OBJECTS':'1','GIT_ALLOW_PROTOCOL':'','GIT_TERMINAL_PROMPT':'0'}
 def git(*args):return subprocess.run(['/usr/bin/git','--no-pager','-c','core.fsmonitor=false','-C',row['path'],*args],env=env,capture_output=True,text=True,check=True,timeout=5).stdout.strip()
 expected=stages[-1]['localBefore']['first' if row['workspace_id']==summary['actualRegisteredWorktrees'][0] else 'other'];assert git('rev-parse','HEAD')==expected['head'] and git('symbolic-ref','HEAD')==expected['branch'] and git('rev-parse','HEAD^{tree}')==expected['tree'] and git('status','--porcelain=v1')=='' and git('remote')==''
 assert sha(Path(git('rev-parse','--absolute-git-dir'))/'index')==expected['indexSha'];assert sha(Path(row['path'])/'local.txt')==expected['textSha'];assert not git('ls-files','-u')
 for marker in ['CHERRY_PICK_HEAD','MERGE_HEAD','REBASE_HEAD','REVERT_HEAD','rebase-merge','rebase-apply','sequencer','BISECT_LOG']:
  marker_path=Path(git('rev-parse','--git-path',marker));assert not (Path(row['path'])/marker_path).exists()
con.close();assert sha(db)==ident['sha256'] and not any(Path(str(db)+x).exists() for x in ['-wal','-shm','-journal'])
report={'schema':'DEV108-independent-normal-linked-operation-closed-v1','candidateSourceLockSha256':sha(lock),'sameFrozenPaths':378,'newTestSha256':sha(test),'nodeTypecheck':0,'testExit':0,'testsPassed':1,'testsFailed':0,'actualStages':summary['stages'],'artifactRef':art,'sameOriginalSealedAndCurrentProof':True,'twoActualWorktreeRegistrations':summary['actualRegisteredWorktrees'],'allThreeReadOnlySnapshots170TablesAndGitUnchanged':True,'closedExactDb':{'path':str(db),**ident,'sidecarsAbsent':True,'immutableReadUnchanged':True,'controlledCounts':counts},'coordinatorPhysicalReceiptSha256':sha(cofile),'noActualNativeAppProvider':True,
 'boundary':'normal own local plaintext Git operations, one legitimate sealed artifact only; separate ordinary Git checkMerge / history isolation, never submitted an unfinished or nonmatching candidate. Controlled Host/I plus actual local Git state, not professional native permissions or whole A039/A061.'}
p=e/'independent-closed-green.json';p.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print('independentReportSha256',sha(p))
