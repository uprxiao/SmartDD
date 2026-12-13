from pathlib import Path
from hashlib import sha256
import json, os, re, sqlite3, subprocess
root=Path(__file__).resolve().parent
e=root/'evidence'
load=lambda p:json.loads(p.read_bytes())
hashfile=lambda p:sha256(p.read_bytes()).hexdigest()
dump=lambda p,value:p.write_text(json.dumps(value,indent=2,ensure_ascii=False)+'\n')
o=load(e/'retry-refused.json')
seed=load(e/'seed-BLOCKED.json')
v=load(e/'vitest.json')
assert (v['numPassedTests'],v['numFailedTests'],v['numPendingTests'])==(1,0,0)
assert (e/'run.exit').read_text().strip()=='0'
assert o['failureCycle']['count']==0 and o['originalCounts']==o['finalCounts'] and o['finalCounts']['explicitRetry']==0
assert o['originalIndependentSoftwareOperation']['blockedReason']=='candidate-files-missing'
assert o['actualNativePreflight']['version']=='v24.24.0'
assert o['untracked']['originalCommitStillMissing'] and o['untracked']['productionNativeGate'] is False
assert len(o['gateCalls'])==2 and not any(row['allowed'] for row in o['gateCalls'])
assert seed['review']['qa']['termination']['report'] is None
assert seed['candidate']['ref']==o['authorVersion']
assert seed['storedAuthorTest']['receipt']['status']=='pass'
for pid in (int((e/'runner.pid').read_text()),o['hostWorkerPid']):
    try: os.kill(pid,0)
    except ProcessLookupError: continue
    raise AssertionError(f'private worker still exists: {pid}')

db=Path(seed['data'])/'smartdd.db'
assert db.resolve().is_relative_to(root) and hashfile(db)==seed['dbSha256']
assert not any(Path(str(db)+f'-{suffix}').exists() for suffix in ('wal','shm','journal'))
holder=subprocess.run(['/usr/sbin/lsof',str(db)],stdin=subprocess.DEVNULL,capture_output=True,text=True)
assert holder.returncode==1 and not holder.stdout
cx=sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True)
assert cx.execute('pragma quick_check').fetchall()==[('ok',)]
assert cx.execute('pragma foreign_key_check').fetchall()==[]
assert cx.execute('select count(*) from capability_runs where ended_at is null').fetchone()==(0,)
assert cx.execute("select count(*) from app_secrets").fetchone()==(0,)
target=o['authorVersion']
versions=cx.execute('select id,ordinal,digest from bot_artifact_versions where artifact_id=?',(target['artifactId'],)).fetchall()
verdict=cx.execute('select verdict,target_version_id from bot_review_receipts where id=?',(o['originalQualityReceipt'],)).fetchall()
assert versions==[(target['versionId'],1,target['digest'])]
assert verdict==[('BLOCKED',target['versionId'])]
assert cx.execute("select count(*) from bot_execution_attempts where work_run_id=? and reason='verification-retry'",(seed['workRunId'],)).fetchone()==(0,)
cx.close()
assert hashfile(db)==seed['dbSha256']
assert not list((root/'tmp').iterdir())
assert not list((db.parent/'bot-software-verification').iterdir())
candidate=Path(seed['candidate']['path']).parent.resolve()
assert candidate.is_relative_to(root)
def git(*args):
    return subprocess.run(['/usr/bin/git','--no-optional-locks','-C',str(candidate),'-c','core.hooksPath=/dev/null','-c','protocol.allow=never',*args],
      check=True,stdin=subprocess.DEVNULL,capture_output=True,text=True,env={'PATH':'/usr/bin:/bin','HOME':str(root/'home'),'GIT_CONFIG_GLOBAL':'/dev/null',
        'GIT_CONFIG_NOSYSTEM':'1','GIT_ALLOW_PROTOCOL':'','GIT_NO_LAZY_FETCH':'1','GIT_TERMINAL_PROMPT':'0'}).stdout.strip()
assert git('status','--porcelain=v1')==''
assert not (candidate/'necessary-fixture.txt').exists()
assert git('rev-parse','HEAD')==o['finalGit']['commit']
assert git('rev-parse','HEAD^{tree}')==o['finalGit']['tree']
assert hashfile(candidate/'tally.mjs')==o['finalGit']['candidateFileSha']

old=Path('/private/tmp/willyou-a033-review.50krW9IJ')
old_seed=load(old/'evidence/seed-BLOCKED.json')
assert all(seed['candidate'][key]==old_seed['candidate'][key] for key in ('commit','base','tallySha256'))
assert all(hashfile(root/'data'/name)==hashfile(old/'data'/name) for name in ('qa-frozen-cases.json','tally.mjs','v1.cases.md'))
frozen=Path('/private/tmp/willyou-a033-recovery-code.qGaZtbav/build-source')
package=frozen.parent/'package/mac-arm64/WillYou.app/Contents/Resources'
asar=hashfile(package/'app.asar')
assert asar=='d88509511b28fc3ab4c36b5266332135d9d63feb303aeabde5c551eff29b4c40'
assert hashfile(Path(o['executable']))==o['executableSHA256']=='83f766c7d54f39f0f8f99bf6ae4364c1db505399c2fb270155d3d975d2789c37'
sources=['src/main/core/bots/software-evidence-authority.ts','src/main/core/bots/software-test-runner.ts','src/main/core/bots/software-node-runtime.ts',
         'src/main/core/bots/software-verification-approvals.ts','src/main/core/bots/native-document-work.ts','src/main/core/bots/attempt-service.ts','src/main/core/bots/quality-service.ts']
assert all(hashfile(root/'source'/src)==hashfile(frozen/src) for src in sources)
dump(e/'cleanup.json',{'closedDatabaseSHA256':seed['dbSha256'],'physicalReadOnlyQuickCheck':'ok','foreignKeyViolations':0,
   'dbSidecars':0,'dbHolders':0,'openNativeCapabilityRows':0,'privateRunnerPids':[int((e/'runner.pid').read_text()),o['hostWorkerPid']],
   'pidsStopped':True,'cacheUsedOnlyLocally':True,'noNetworkListenersStarted':True,'perWorkScratchEmpty':True,'testTmpEmpty':True,
   'untrackedCanaryRemoved':True,'retainedOnlyPrivateFixtureData':str(db)})
dump(e/'summary.json',{'cases':['M17-A033','M18-B040'],'coverage':'Same-commit immutable prerequisite negative under currently healthy real system preflight',
  'frozenCommit':'8acea80a7f27a85499dd20c9b18f88c815c0c067','packageAsarSHA256':asar,'productionHashes':{s:hashfile(frozen/s) for s in sources},
  'session':23089,'command':'/bin/bash '+str(root/'collect.sh'),'result':'1/1 passed','nativeInstructionPrefix':'Original fixed packaged Node and fixed platform policy unchanged',
  'sameCandidateCommitTreeAndContentAsApprovedHistoricalFixture':True,'originalHistoricalWorkIdUsed':False,'preservedNewRunAuthorVersion':target,
  'directProductionEvidence':['author approved Node returns PASS','QA approved Node runner detects missing required candidate file before QA business command',
     'current package environment guard is healthy with actual read-only snapshot and writable scratch','production native and reserve gates reject both missing and untracked-only file scenarios',
     'zero new native intent, test issue, attempt, handoff, turn, delegation or review receipt in both negative paths',
     'closed audit preserves author V1, review BLOCKED, failure count zero and original clean candidate'],
  'fixtureBoundary':'Roles, materialized regular review task and secure settled terminal prerequisites use the earlier controlled carrier. No external provider, actual formal actor, system App, production sign-off or additional M18 outcomes.',
  'negativeRaw':'retry-refused.json','closedRaw':'seed-BLOCKED.json','closedAudit':'cleanup.json','testRaw':'vitest.json'})
paths=[p for p in sorted(e.iterdir()) if p.is_file() and p.name not in ('SHA256SUMS','scope-scan.json')]
paths.extend(root/n for n in ('derive.py','negative.ts','fixture-original.ts','fixture-current.ts','collect.sh','seal.py'))
paths.extend(p for p in sorted((root/'data').iterdir()) if p.is_file())
marker=re.compile(rb'(^|[^A-Za-z0-9_])(?:sk-[A-Za-z0-9_-]{16,}|Bearer [A-Za-z0-9_.-]{16,})')
hits=[str(p.relative_to(root)) for p in paths if marker.search(p.read_bytes())]
assert not hits,hits
dump(e/'scope-scan.json',{'filesChecked':len(paths),'candidateCredentialFiles':hits,'realCredentialAccess':0,'providerRequests':0})
paths.append(e/'scope-scan.json')
(e/'SHA256SUMS').write_text(''.join(f'{hashfile(p)}  {p.relative_to(root)}\n' for p in sorted(paths)))
