from pathlib import Path
import hashlib,json,os,sqlite3,subprocess,sys,time
r=Path(sys.argv[1]).resolve()
assert r.parent.name.startswith('willyou-bot-development.') and r.name.startswith('DEV53-A008-offline.')
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
f=json.loads((r/'fixture-result.json').read_text()); m=r.parent/'DEV49-source-manifest.json'; manifest=json.loads(m.read_text()); expected=json.loads((r/'package-input.json').read_text())
assert int((r/'fixture.exit').read_text())==0
assert sha(m)==expected['manifestSHA256']
assert len(manifest['overlay']+manifest['approvedAssets'])==343
for e in manifest['overlay']+manifest['approvedAssets']:
 assert sha(r.parent/'DEV49-source'/e['path'])==sha(r/'source'/e['path'])==e['sha256'],e['path']
assert sha(r/'fixture.test.ts')==sha(r/'source/src/main/core/bots/dev53-a008-fixture.test.ts')
for relative,key in [('MacOS/WillYou','executableSHA256'),('Resources/app.asar','asarSHA256'),('Resources/native/willyou-process-identity','nativeProcessIdentitySHA'),('Resources/native/willyou-files','nativeFilesSHA')]:
 assert sha(r.parent/'DEV49-release/mac-arm64/WillYou.app/Contents'/relative)==expected[key]
p=r/'userData'/'smartdd.db'; pstat=p.stat(); dstat=p.parent.stat()
assert str(p.parent)==f['physicalData']; assert f['dataIdentity']=={'dev':str(dstat.st_dev),'ino':str(dstat.st_ino)}
assert not any(Path(str(p)+s).exists() for s in ('-wal','-shm','-journal'))
assert len(list((r/'actual-ui-home').iterdir()))==0
db=sqlite3.connect(p.as_uri()+'?immutable=1&mode=ro',uri=True)
db.row_factory=sqlite3.Row
def rows(q,args=()):return [dict(x) for x in db.execute(q,args)]
def n(q,args=()):return db.execute(q,args).fetchone()[0]
spec={'workRuns':'SELECT count(*) FROM bot_work_runs','nonTerminalWorkRuns':'SELECT count(*) FROM bot_work_runs WHERE ended_at IS NULL','pendingNodesInNonterminalRun':"SELECT count(*) FROM bot_plan_nodes n JOIN bot_work_runs r ON r.id=n.work_run_id WHERE r.ended_at IS NULL AND n.state='pending'",'allAgentTasks':'SELECT count(*) FROM agent_tasks','allCapabilityRuns':'SELECT count(*) FROM capability_runs','activeNative':'SELECT count(*) FROM capability_runs WHERE ended_at IS NULL','openAgentTurns':"SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')",'attempts':'SELECT count(*) FROM bot_execution_attempts','delegations':'SELECT count(*) FROM agent_delegations','admissions':'SELECT count(*) FROM bot_admissions','budgetOperations':'SELECT count(*) FROM bot_budget_operations','queueRows':'SELECT count(*) FROM agent_directory_queue','secrets':'SELECT count(*) FROM app_secrets','profileCount':'SELECT count(*) FROM ai_profiles','prepRows':'SELECT count(*) FROM bot_launch_preparations','allWorks':'SELECT count(*) FROM bot_works','planNodes':'SELECT count(*) FROM bot_plan_nodes'}
counts={k:n(q) for k,q in spec.items()}
assert counts==f['countBaseline']
extra={t:n('SELECT count(*) FROM '+t) for t in ('ai_providers','bot_native_profile_probes','application_secret_changes')}
assert all(v==0 for v in extra.values())
assert n("SELECT count(*) FROM agent_turns WHERE status NOT IN ('completed','failed','canceled','cancelled','interrupted')")==0
launch=rows('SELECT id,work_id,expected_config_digest,candidate_digest,candidate_json,input_json,checks_json,receipt_id,state,reject_reason,work_run_id FROM bot_launch_preparations ORDER BY id')
initial={x['prepareId']:x['row'] for x in f['inputFacts']}
for row in launch:
 assert {k:v for k,v in row.items() if k!='work_id'}==initial[row['id']]
 assert row['work_id']==next(x['workId'] for x in f['inputFacts'] if x['prepareId']==row['id'])
prepared=[x for x in launch if x['state']=='prepared']; assert len(prepared)==2
now=int(time.time()*1000)
expiry=rows("SELECT id,expires_at FROM bot_launch_preparations WHERE state='prepared'")
assert min(x['expires_at'] for x in expiry)>now+600000
run=rows('SELECT id,work_id,state,ended_at,snapshot_id FROM bot_work_runs')
assert len(run)==1 and run[0]['state']=='cancelled' and run[0]['ended_at'] is not None
assert run[0]['id']==f['controlledC']['terminal']['run']['id']
snaps=rows('SELECT id,work_run_id,team_id,digest,execution_digest,snapshot_json FROM bot_team_execution_snapshots ORDER BY id')
assert snaps==f['controlledC']['originalSnapshots']
pids=[x['pid'] for x in rows('SELECT DISTINCT pid FROM capability_runs WHERE pid IS NOT NULL')]
assert pids and subprocess.run(['/bin/ps','-p',','.join(map(str,pids)),'-o','pid=,comm='],capture_output=True,text=True).stdout.strip()==''
db.close()
q=subprocess.run(['/usr/sbin/lsof','-Fn','--',str(p)],capture_output=True,text=True)
assert not q.stdout.strip(), 'DB had an actual file holder'
report={'safeToBoot':True,'root':str(r),'exit':0,'dataResultSHA':sha(r/'fixture-result.json'),'databaseIdentity':{'device':str(pstat.st_dev),'inode':str(pstat.st_ino)},'closedDbSHA':sha(p),'fixtureTestSHA':sha(r/'fixture.test.ts'),'sourceManifestSHA':sha(m),'all343BeforeAfterEqual':True,'packageHashesMatch':True,'counts':counts,'additionalZero':extra,'nonterminalM14Turns':0,'oneOriginalTerminalHistory':run[0],'remainingPrepared':expiry,'guard':'no runnable/accepted/active/queued work or turn; C is terminal cancelled with inert old node only; no live qualification or real profile/provider','originalFixtureActorPidsAbsent':pids,'noWalShmJournal':True,'exactDatabaseFileHolderObservation':{'exitCode':q.returncode,'stdoutEmpty':True,'stderrEmpty':not q.stderr.strip()},'priorFailurePreserved':str(json.loads((r/'fixture-source.json').read_text())['priorSandboxFixture']),'checkedAt':now}
(r/'fixture-execution.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({k:report[k] for k in ('safeToBoot','counts','additionalZero','closedDbSHA','remainingPrepared','originalFixtureActorPidsAbsent','exactDatabaseFileHolderObservation')},indent=2))
