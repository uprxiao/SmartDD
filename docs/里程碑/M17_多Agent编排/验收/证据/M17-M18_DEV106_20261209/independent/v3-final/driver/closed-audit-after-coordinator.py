from pathlib import Path
import hashlib, json, sqlite3, subprocess, sys, os, re
r=Path(sys.argv[1]); assert r.resolve()==r and str(r).startswith('/private/tmp/willyou-dev106-git-scope-')
e=r/'evidence'; sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();load=lambda p:json.loads(p.read_text())
manifest=Path('/private/tmp/willyou-bot-development.g3HVpS/DEV106-candidate-v3-source-manifest.json'); expected='84129d819caf28c66f9f8eff749563d77ad50b5940e053137c8f8f739bea3129'
assert sha(manifest)==expected
m=load(manifest);rows=m['overlay']+m['approvedAssets'];assert len(rows)==377
for a in rows:assert sha(r/'source'/a['path'])==a['sha256'],a['path']
test=r/'source/src/main/core/bots/dev106-git-candidate-scope.test.ts';assert sha(test)=='27e2d15ff6c71bba71b9ecb0c77893c7e91b3ed6a5ce40108cf3e2dd14c8b65b'
assert (e/'typecheck.log').stat().st_size==0 and (e/'test-run.exit-code').read_text().strip()=='0'
log=re.sub(r'\x1b\[[0-9;]*m','',(e/'test-run.log').read_text());assert '4 passed (4)' in log and 'Failed Tests' not in log
cases=['01-exact-file','02-directory','03-scope-observation','04-dependent-integration'];closures=[];caseFacts=[]
co=load(e/'coordinator-physical-close.json');assert sha(e/'coordinator-physical-close.json')==sys.argv[2]
assert co['originalWorker']==62401 and co['liveness']=='no process at recorded PID' and co['coordinatorOpenedNoDB'] and co['noSignalDelivered']
coord={v['path']:v for v in co['closedDatabases']};assert len(coord)==4
for pos,key in enumerate(cases,1):
 p=e/(key+'.json'); raw=load(p); closure=load(e/f'fixture-close-{pos}.json');assert closure['controlledFixture'] and closure['noApp'] and closure['noNative'] and closure['externalCalls']==0
 assert raw['externalCalls']==0 and raw['nativeCalls']==0
 pid=closure['workerPid']; assert pid==co['originalWorker']
 c=closure['closedFacts'][0];db=Path(c['path']);root=Path(c['root']);assert db.resolve()==db and db.parent==root and root.is_relative_to(r/'tmp')
 st=db.stat(); actual={'device':str(st.st_dev),'inode':str(st.st_ino),'size':str(st.st_size),'sha256':sha(db)}
 for k,v in actual.items():assert c[k]==v,(k,c[k],v)
 pcheck=coord[str(db)];assert all(pcheck[k]==v for k,v in actual.items()) and pcheck['sidesAbsent']
 assert not any(Path(str(db)+x).exists() for x in ['-wal','-shm','-journal'])
 # This newly created, closed, all-synthetic test database only. Exact
 # immutable read-only counts and registered Git object identity, no raw
 # content, credential material, or other user data is read or saved.
 con=sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True)
 con.execute('PRAGMA query_only=ON')
 def scalar(sql):return con.execute(sql).fetchone()[0]
 states={
 'controlledOpenRuns':scalar("SELECT count(*) FROM capability_runs WHERE state IN ('preparing','prepared','active','stopping')"),
 'controlledUnknownTurns':scalar("SELECT count(*) FROM agent_turns WHERE status='unknown'"),
 'controlledUnsettledAttempts':scalar("SELECT count(*) FROM bot_execution_attempts WHERE settled_at IS NULL"),
 'artifacts':scalar('SELECT count(*) FROM bot_artifact_versions'),
 'providers':scalar('SELECT count(*) FROM ai_providers'),
 }
 assert all(states[k]==c['activeRows'][k] for k in ['controlledOpenRuns','controlledUnknownTurns','controlledUnsettledAttempts','artifacts'])
 assert states['controlledOpenRuns']==states['controlledUnknownTurns']==states['controlledUnsettledAttempts']==states['providers']==0
 assert states['artifacts']==[1,1,0,3][pos-1]
 facts=[]
 for a in [raw.get('actual')] if pos<4 else [raw.get(k) for k in ['first','dependent','integrated']]:
  assert a['before']==a['after'] and a['unchanged'] and a['before']['dbSchemaTables']==170 and a['before']['status']==a['before']['repoStatus']==a['before']['remote']==''
  proof=a['proof']; assert a['refused']==(pos==3)
  if pos==3:assert a['error']=='实际 Git 候选改动不属于当前冻结写入范围，且无可核的精确前置继承'
  else:assert a['error'] is None
  w=con.execute('SELECT workspace_id,child_task_id,base_commit,path,repo_root,state FROM agent_workspaces WHERE workspace_id=?',(proof['workspaceId'],)).fetchone()
  assert w and w[:3]==(proof['workspaceId'],a['childTaskId'],proof['baseCommit']) and w[5]=='ready'
  assert Path(w[3]).resolve()==Path(w[3]) and Path(w[3]).is_relative_to(root) and Path(w[4]).resolve()==Path(w[4]) and Path(w[4]).is_relative_to(root)
  env={'PATH':'/usr/bin:/bin','HOME':str(r/'home'),'GIT_CONFIG_GLOBAL':'/dev/null','GIT_CONFIG_NOSYSTEM':'1','GIT_OPTIONAL_LOCKS':'0','GIT_NO_REPLACE_OBJECTS':'1','GIT_ALLOW_PROTOCOL':'','GIT_TERMINAL_PROMPT':'0'}
  def git(*args):return subprocess.run(['/usr/bin/git','--no-pager','-c','core.fsmonitor=false','-C',w[3],*args],env=env,capture_output=True,text=True,check=True,timeout=5).stdout.strip()
  assert git('rev-parse','HEAD')==proof['commitSha'] and git('status','--porcelain=v1')=='' and git('remote')==''
  assert git('rev-parse','HEAD^{tree}')==a['before']['tree']
  artifact=con.execute('SELECT COUNT(*) FROM bot_artifact_versions WHERE attempt_id=? AND git_proof_json IS NOT NULL',(a['attemptId'],)).fetchone()[0]
  assert artifact== (0 if pos==3 else 1)
  facts.append({'workId':a['workId'],'workRunId':a['workRunId'],'attemptId':a['attemptId'],'workspaceId':proof['workspaceId'],'actualCleanHead':proof['commitSha'],'actualBase':proof['baseCommit'],'actualChangedFileCount':len(a['before']['changedFiles']),'frozenContractDigest':a['frozenContractDigest'],'unchanged170Tables':True,'gitReadOnlyUnchanged':True,'publishedArtifacts':artifact,'refused':a['refused']})
 con.close(); assert sha(db)==actual['sha256'] and not any(Path(str(db)+x).exists() for x in ['-wal','-shm','-journal'])
 closures.append({'path':str(db),**actual,'workerPid':pid,'coordinatorWorkerNotAlive':True,'independentOriginalProcessToolDeniedBaseline':True,'noFurtherProcessProbe':True,'independentHolderNotClaimed':True,'sidecars':False,'immutableReadUnchanged':True,'closedStates':states})
 caseFacts.append({'case':key,'outcome':'PASS','evidenceSha256':sha(p),'facts':facts})
summary={'schema':'dev106-scope-independent-exact-v3-green-v1','sourceManifestSha256':expected,'frozenPathsVerified':377,'testSha256':sha(test),'typecheckNode':0,'testExit':0,'testsPassed':4,'testsFailed':0,'originalBaselineReportSha256':'bd2856a98e045826790b2605bafeeac7339da53d6382a930a92575c096ae740b','independentV2ReportSha256':'fef1e07facdcd01a1b5b052c9a48e83f77b96f9257289985827f0f3c15bd8786','allActualNativeOrAclQualificationClaimed':False,'noNativeCalls':True,'noExternalCalls':True,'coordinatorPhysicalSha256':sha(e/'coordinator-physical-close.json'),'cases':caseFacts,'closed':closures,
 'boundary':'The identical baseline read-only ordinary candidate contract predicate now refuses as expected, with the three legitimate positive controls unchanged. No mismatched artifact was submitted or imported; verification left Git and 170 DB tables unchanged. Valid ordinary artifacts were persisted in new independent private fixtures by the actual service. This is controlled Host/I coverage only, not real native qualification or an original whole formal case.'}
(e/'independent-closed-v3-green.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'passed':4,'failed':0,'root':str(r),'closedWorkerPid':closures[0]['workerPid'],'closedRepositories':len(closures),'allImmutable':True,'reportSha256':sha(e/'independent-closed-v3-green.json')},ensure_ascii=False))
