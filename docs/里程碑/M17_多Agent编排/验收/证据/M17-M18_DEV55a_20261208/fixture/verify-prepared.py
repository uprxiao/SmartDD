from pathlib import Path
import hashlib,json,os,sqlite3,subprocess,sys,time
r=Path(sys.argv[1]).resolve(); assert r==Path('/private/tmp/willyou-bot-development.g3HVpS/DEV53-A066-offline.QSqHjS')
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
f=json.loads((r/'fixture-result.json').read_text()); m=r.parent/'DEV49-source-manifest.json'; manifest=json.loads(m.read_text()); expected=json.loads((r/'package-input.json').read_text())
assert int((r/'fixture.exit').read_text())==0
assert sha(m)==expected['manifestSHA256']
assert len(manifest['overlay']+manifest['approvedAssets'])==343
for e in manifest['overlay']+manifest['approvedAssets']:assert sha(r.parent/'DEV49-source'/e['path'])==sha(r/'source'/e['path'])==e['sha256'],e['path']
assert sha(r/'fixture.test.ts')==sha(r/'source/src/main/core/bots/dev53-a066-fixture.test.ts')
for relative,key in [('MacOS/WillYou','executableSHA256'),('Resources/app.asar','asarSHA256'),('Resources/native/willyou-process-identity','nativeProcessIdentitySHA'),('Resources/native/willyou-files','nativeFilesSHA')]:assert sha(r.parent/'DEV49-release/mac-arm64/WillYou.app/Contents'/relative)==expected[key]
p=r/'userData'/'smartdd.db'; pstat=p.stat();dstat=p.parent.stat();assert str(p.parent)==f['physicalData']; assert f['dataIdentity']=={'dev':str(dstat.st_dev),'ino':str(dstat.st_ino)}
assert not any(Path(str(p)+s).exists() for s in ('-wal','-shm','-journal'));assert not list((r/'actual-ui-home').iterdir())
d=sqlite3.connect(p.as_uri()+'?immutable=1&mode=ro',uri=True)
n=lambda q:d.execute(q).fetchone()[0]
queries={'workRuns':'SELECT count(*) FROM bot_work_runs','nonTerminalWorkRuns':'SELECT count(*) FROM bot_work_runs WHERE ended_at IS NULL','pendingNodesInNonterminalRun':"SELECT count(*) FROM bot_plan_nodes n JOIN bot_work_runs r ON r.id=n.work_run_id WHERE r.ended_at IS NULL AND n.state='pending'",'allAgentTasks':'SELECT count(*) FROM agent_tasks','allCapabilityRuns':'SELECT count(*) FROM capability_runs','activeNative':'SELECT count(*) FROM capability_runs WHERE ended_at IS NULL','openAgentTurns':"SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')",'attempts':'SELECT count(*) FROM bot_execution_attempts','delegations':'SELECT count(*) FROM agent_delegations','admissions':'SELECT count(*) FROM bot_admissions','budgetOperations':'SELECT count(*) FROM bot_budget_operations','queueRows':'SELECT count(*) FROM agent_directory_queue','secrets':'SELECT count(*) FROM app_secrets','profileCount':'SELECT count(*) FROM ai_profiles','prepRows':'SELECT count(*) FROM bot_launch_preparations','allWorks':'SELECT count(*) FROM bot_works','planNodes':'SELECT count(*) FROM bot_plan_nodes','budgetRevisions':'SELECT count(*) FROM bot_budget_revisions'}
counts={k:n(q) for k,q in queries.items()};assert counts==f['countBaseline']
extra={k:n('SELECT count(*) FROM '+k) for k in ('ai_providers','bot_native_profile_probes','application_secret_changes')};assert all(v==0 for v in extra.values())
assert n("SELECT count(*) FROM agent_turns WHERE status NOT IN ('completed','failed','canceled','cancelled','interrupted')")==0
assert n("SELECT count(*) FROM bot_works WHERE state='confirmed'")==2
pids=[x[0] for x in d.execute('SELECT DISTINCT pid FROM capability_runs WHERE pid IS NOT NULL')]; assert pids
assert not subprocess.run(['/bin/ps','-p',','.join(map(str,pids)),'-o','pid=,comm='],capture_output=True,text=True).stdout.strip()
d.close()
q=subprocess.run(['/usr/sbin/lsof','-Fn','--',str(p)],capture_output=True,text=True);assert q.returncode==1 and not q.stdout.strip() and not q.stderr.strip()
report={'safeToBoot':True,'root':str(r),'exit':0,'dataResultSHA':sha(r/'fixture-result.json'),'databaseIdentity':{'device':str(pstat.st_dev),'inode':str(pstat.st_ino)},'closedDbSHA':sha(p),'fixtureTestSHA':sha(r/'fixture.test.ts'),'sourceManifestSHA':sha(m),'all343BeforeAfterEqual':True,'packageHashesMatch':True,'counts':counts,'additionalZero':extra,'remainingPrepared':[],'noWalShmJournal':True,'originalFixtureActorPidsAbsent':pids,'exactDatabaseFileHolderNone':True,'guard':'Two confirmed validated plans, no tested budget or launch action seeded, zero live run/turn/provider/secret. No actual client estimate capability is asserted.','checkedAt':int(time.time()*1000)}
(r/'fixture-execution.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({'safeToBoot':True,'counts':counts,'additionalZero':extra,'closedDbSHA':report['closedDbSHA'],'originalPidsGone':pids}))
