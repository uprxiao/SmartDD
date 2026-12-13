from pathlib import Path
import hashlib,json,os,re,shutil,sqlite3
root=Path(__file__).resolve().parent
p=root/'evidence'
read=lambda path:json.loads(path.read_text())
sha=lambda file:hashlib.sha256(file.read_bytes()).hexdigest()
dump=lambda path,value:path.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n')
actual=read(p/'actual.json')
raw=read(p/'vitest.json')
assert actual['stage']=='finished' and (raw['numPassedTests'],raw['numFailedTests'],raw['numPendingTests'])==(1,0,0)
assert (p/'run.exit').read_text().strip()=='0'
for key in ('nativeActive','openUnknownTurns','queuedUnknownAdmissions','queuedDelegations','providers','secrets','directoryQueue'):
    assert actual['closed'][key]==0
pids={'finalRunner':int((p/'runner.pid').read_text()),'finalWorker':actual['hostPid'],
 'firstRunner':int((root/'attempt-01/runner.pid').read_text()),'firstWorker':read(root/'attempt-01/actual.json')['hostPid']}
for pid in pids.values():
    try: os.kill(pid,0)
    except ProcessLookupError: continue
    raise AssertionError(f'Fixture process still alive at {pid}')
old,next_=[actual[k] for k in ('old','next')]
assert old['packageDigest']!=next_['packageDigest']
assert next_['newFullRead']['digest']==old['afterPublicationOldReuse']['digest']
assert next_['newFullRead']['receiptId']==next_['rightAfterFresh']['priorActualReadReceiptId']
assert old['afterPublicationOldReuse']['priorActualReadReceiptId']!=next_['rightAfterFresh']['priorActualReadReceiptId']
assert old['identity']['bindingId']!=next_['identity']['bindingId']
assert old['originalArtifact']['ordinal']==next_['artifact']['ordinal']==1
assert next_['after']['versions']==next_['zeroEffectsBeforeFullRead']['versions']+1
scratch=root/'scratch'
former=[]
for private in scratch.iterdir():
    assert private.parent==scratch and private.is_dir() and not private.is_symlink() and private.name.startswith('willyou-missing-output-supplement-')
    db=private/'userData/smartdd.db'
    c=sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True)
    stats={'closedTransport':c.execute("select count(*) from capability_runs where ended_at is null").fetchone()[0],
       'oldLeadUnknown':c.execute("select count(*) from agent_turns where source_kind='notification' and status='unknown'").fetchone()[0],
       'secondLeadQueued':c.execute("select count(*) from bot_admissions where state='queued'").fetchone()[0]}
    c.close()
    assert stats=={'closedTransport':0,'oldLeadUnknown':1,'secondLeadQueued':1}
    former.append({'path':str(private),'firstHarnessOutcomeSQLite':stats,'closedFixtureDbSha256':sha(db)})
    shutil.rmtree(private)
assert not list(scratch.iterdir())
dump(p/'cleanup.json',{'processes':pids,'pidsExited':True,'scratchEmpty':True,'noSocketOrOutwardTransport':True,
 'originalFirstHarnessEvidenceBeforeCleanup':former,'liveAdmissions':0,'businessWorkCountStillPresentBeforePrivateTeardown':actual['closed']['nonterminalWorkRuns'],
 'businessClosureBoundary':'Tested read authorization and artifact submission. No delivery action requested for either synthetic Work. The successful isolated SQLite fixture was then closed and removed by its original test afterEach.'})
b=Path('/private/tmp/M17-UI35-20261209T214434Z-4d646b-software-author-admission/build-source')
files=['src/main/core/agent/managed-context.ts','src/main/core/bots/context-runtime.ts','src/main/core/bots/official-methods.ts',
       'src/main/core/bots/plan-service.ts','src/main/core/bots/host-tools.ts','src/main/core/bots/native-document-work.ts','resources/bot-methods/manifest.json']
assert all(sha(b/f)==sha(root/'source'/f) for f in files)
sourcehashes={name:sha(b/name) for name in files}
original=(root/'source/src/main/core/bots/official-methods.ts').read_text()
alternate=(root/'source/src/main/core/bots/official-methods-fixture-release.private.ts').read_text()
assert original==alternate.replace('@root/resources/fixture-distribution/bot-methods/','@root/resources/bot-methods/')
pkg=b.parent/'package/mac-arm64/WillYou.app/Contents/Resources/app.asar'
asar=sha(pkg)
assert asar=='683392ace046a914307eb5d94e9c294582d5ceea84a517986d95cef9257d3e8d'
release=root/'source/resources/fixture-distribution/bot-methods'
fixturehashes={name:sha(release/name) for name in ('manifest.json','code-review/CHECKS.md','code-review/NOTICE.json','code-review/SKILL.md','code-review/LICENSE')}
assert fixturehashes['code-review/SKILL.md']==sha(b/'resources/bot-methods/code-review/SKILL.md')
dump(p/'summary.json',{'case':'M17-A073 Step 3','related':'M18-B060 method package evidence',
 'branch':'feature/0.1.8','baselineCommit':'8acea80a7f27a85499dd20c9b18f88c815c0c067','referencePackageAsar':asar,'sourceProductionSHA256':sourcehashes,
 'command':'/bin/bash '+str(root/'collect.sh'),'session':44622,'actualResult':'1/1 pass',
 'runtime':'Production official methods package materialization and SQLite Registry, real M14 services, real HostTools, controlled inert native adapter',
 'privateAlternateResourceInputs':fixturehashes,'versions':[{'type':'shipped approved base','digest':old['packageDigest']},{'type':'controlled private resource fixture','digest':next_['packageDigest']}],
 'newClaim':'Current distribution switch preserves old bytes and receipt on the still-active original Work while the alternate version receives a separately authorized scope. Same SKILL bytes do not grant the other package ref or its active receipt. The altered CHECKS file has its new verified bytes.',
 'controls':['Existing current V1 read before publish','Old live Work same exact identity: retain old ref, reject alternate ref, reuse original retained read',
    'New accepted Work: reject old ref and old receipt despite equal SKILL file hash, refuse submit while missing new read and leave no business write',
    'Read current full bytes, reuse only that current receipt, and publish one new authorized artifact'],
 'priorResults':'IES26 used same digest with a new binding; IES27 omitted current projection. This case changes the package-level digest. The V2 authorization happens on a separate accepted Work with a separate binding.',
 'preservedFirstHarnessFailure':'Lead notification was closed by test harness before complete; second initial Work remained queued. Same contract passed after finishing original notification and obtaining its actual host release.',
 'formalLimits':['Synthetic V2 method resources, no actual product V2 release.','The test covers host read and effect receipts, not a real supplier or A073 same-task professional business retry.','B060 other applicable runtimes/system steps continue independently.']})
checkpaths=[path for path in sorted(root.glob('*')) if path.is_file()]
checkpaths+=[path for folder in ('evidence','attempt-01') for path in sorted((root/folder).iterdir())
            if path.is_file() and path.name not in ('SHA256SUMS','scope-scan.json')]
checkpaths+=[root/'source/src/main/core/bots/official-methods-fixture-release.private.ts',
             root/'source/src/main/core/bots/a073-method-digest.private.test.ts']
checkpaths += [release/name for name in fixturehashes]
rx=re.compile(rb'(^|[^A-Za-z0-9_])(?:sk-[A-Za-z0-9_-]{16,}|Bearer [A-Za-z0-9_.-]{16,})')
matches=[str(x.relative_to(root)) for x in checkpaths if rx.search(x.read_bytes())]
assert not matches,matches
dump(p/'scope-scan.json',{'filesChecked':len(checkpaths),'candidateKeyFiles':matches,'networkOrModelCalls':0})
checkpaths.append(p/'scope-scan.json')
(p/'SHA256SUMS').write_text(''.join(f'{sha(path)}  {path.relative_to(root)}\n' for path in sorted(checkpaths)))
