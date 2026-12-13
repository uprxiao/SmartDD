from pathlib import Path
import hashlib,json,os,re
root=Path(__file__).resolve().parent
read=lambda name:json.loads((root/name).read_text())
sha=lambda value:hashlib.sha256(value).hexdigest()
hash_file=lambda path:sha(path.read_bytes())
write=lambda name,data:(root/name).write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
o=read('observation.json')
v=read('vitest.json')
assert (v['numPassedTests'],v['numFailedTests'],v['numPendingTests'])==(1,0,0)
assert (root/'run.exit').read_text().strip()=='0'
pids=[int((root/'runner.pid').read_text()),o['workerPid']]
for pid in pids:
    try: os.kill(pid,0)
    except ProcessLookupError: continue
    raise AssertionError(f'PID still active: {pid}')
testroot=Path(o['fixtureRoot'])
assert testroot.is_relative_to(root/'scratch') and not testroot.exists()
scratch=root/'scratch'
tool_cache=scratch/'xcrun_db'
if tool_cache.exists():
    assert not tool_cache.is_symlink() and tool_cache.is_file()
    tool_cache.unlink()
assert not list(scratch.iterdir())
assert o['physicalBefore']==o['physicalAfter']
assert o['nativeOwnerObservations']=={'matchingRetainedNativeCommands':0,'matchingHostCommitProvenance':0}
assert o['notPassedQualityGate']=='WAITING'
assert o['positive']['requestReplaysSameVersion'] and o['positive']['artifactRef']['ordinal']==1
frozen=Path('/private/tmp/willyou-a033-recovery-code.qGaZtbav/build-source')
paths=['src/main/core/bots/m14-git-artifact-authority.ts','src/main/core/bots/m14-git-input-authority.ts',
       'src/main/core/bots/artifact-service.ts','src/main/core/bots/artifact-repository.ts',
       'src/main/core/bots/m14-evidence-authority.ts','src/main/core/bots/attempt-service.ts',
       'src/main/core/bots/plan-service.test.ts','src/shared/bot-execution.ts']
source_hash={path:hash_file(frozen/path) for path in paths}
assert all(hash_file(root/'source'/path)==value for path,value in source_hash.items())
start,end=((root/n).read_text().strip() for n in ('start.utc','end.utc'))
electron=(root/'source/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron').resolve()
sql=(root/'source/node_modules/better-sqlite3/build/Release/better_sqlite3.node').resolve()
asar=hash_file(frozen.parent/'package/mac-arm64/WillYou.app/Contents/Resources/app.asar')
assert asar=='d88509511b28fc3ab4c36b5266332135d9d63feb303aeabde5c551eff29b4c40'
assert hash_file(Path(o['git']['path']))==o['git']['executableSHA256']
write('cleanup.json',{'testProcessIds':pids,'confirmedStopped':True,'testSqliteAndWorktreeRemoved':True,
    'scratchEmpty':True,'networkListenersOpened':0,'modelsStarted':0,'guiOpened':False})
write('summary.json',{'formalId':'M17-A027','baseline':'8acea80a7f27a85499dd20c9b18f88c815c0c067','frozenProduction':str(frozen),
   'referencePackagedAsar':asar,'appStarted':False,'sources':source_hash,
   'testCommand':'/bin/bash '+str(root/'collect.sh'),'session':36214,'startUtc':start,'endUtc':end,'exit':0,
   'observedExecutableDigests':{'systemGit':o['git']['executableSHA256'],'electronAsNode':hash_file(electron),'sqliteNativeModule':hash_file(sql)},
   'syntheticInputs':{'baselineFileSHA256':sha(b'legitimate fixture baseline\n'),'candidateFileSHA256':o['physicalAfter']['candidateFileSha256'],
     'candidateCommit':o['positive']['proof']['commitSha'],'candidateTree':o['positive']['observedGitCommitTree']},
   'origin':'Derived from original plan-service.test.ts production service fixture. The author identity is a controlled role input. The fixture creates ordinary approved test Git objects.',
   'finding':'Current Git proof confirms the registered worktree and exact branch, base, clean HEAD and scoped submission identity. Bot artifact independently stores the submitting role and task/run/turn. This test has no matching native command or managed host Git provenance, and the business gate stays WAITING.',
   'negativeInputs':['Known prior commit rejected by actual HEAD guard','Unregistered workspace identifier rejected before artifact publication'],
   'formalOpen':'Native software author write, red and green tests, commit, and current originating native execution proof still required; two actual supported author runtimes remain outside this witness.'})
files=[p for p in sorted(root.iterdir()) if p.is_file() and p.name not in ('SHA256SUMS','scope-scan.json')]
generated='source/src/main/core/bots/a027-artifact-evidence.private.test.ts'
files.append(root/generated)
pattern=re.compile(rb'(^|[^A-Za-z0-9_])(?:sk-[A-Za-z0-9_-]{16,}|Bearer [A-Za-z0-9_.-]{16,})')
hits=[str(p.relative_to(root)) for p in files if pattern.search(p.read_bytes())]
assert not hits,hits
write('scope-scan.json',{'filesChecked':len(files),'candidateCredentialFiles':hits,'actualCredentialsAccessed':0})
files.append(root/'scope-scan.json')
(root/'SHA256SUMS').write_text(''.join(f'{hash_file(p)}  {p.relative_to(root)}\n' for p in sorted(files)))
