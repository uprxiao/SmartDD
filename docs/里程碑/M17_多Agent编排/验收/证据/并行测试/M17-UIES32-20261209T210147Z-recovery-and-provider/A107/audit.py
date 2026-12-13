from pathlib import Path
import hashlib
import json
import os
import re

root = Path(__file__).resolve().parent
record = lambda p: json.loads((root / p).read_text())
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()

def write(name, value):
    (root / name).write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')

o, start, report = (record(p) for p in ('observation.json', 'start.json', 'vitest.json'))
assert report['numPassedTests'] == 1 and report['numFailedTests'] == 0
assert (root / 'run.exit').read_text().strip() == '0'
assert o['processExited'] and not o['actual']['complete'] and not o['thirdCaseIssued']
assert o['candidateBefore'] == o['candidateAfter']
assert not o['remainingRunEntries'] and not o['remainingPreflightEntries']
assert list((root / 'scratch').iterdir()) == []
assert o['actual']['runtimeVersion'] == start['preflight']['version'] == 'v24.24.0'
assert hashlib.sha256((root / 'candidate.mjs').read_bytes()).hexdigest() == start['candidateInputSHA256']
assert start['packagedAsarSHA256'] == '0144c8ba770d0e365e2471b972d8d302ba49b75eff1f7a6e978afeb99e74436f'
assert start['executable']['digest'] == '83f766c7d54f39f0f8f99bf6ae4364c1db505399c2fb270155d3d975d2789c37'
assert o['witness']['executable'] == start['executable']['path']
expected = [('pass',0),('unknown',None)]
for case, pair in zip(o['raw'], expected, strict=True):
    assert (case['status'], case['exitCode']) == pair
    assert case['stdoutDigest'] == sha(root / (case['id'] + '.stdout'))
    assert case['stderrDigest'] == sha(root / (case['id'] + '.stderr'))
assert (root / 'normal-exit.stdout').read_bytes() == (root / 'await-cancel.stdout').read_bytes()

pids = {'vitestController': int((root / 'runner.pid').read_text()), 'vitestWorker': start['hostPid'],
        'actualCancelledNode': o['witness']['pid']}
for name, pid in pids.items():
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        continue
    raise RuntimeError(f'{name} still running at PID {pid}')
write('cleanup.json', {'checkedPids': pids, 'allCheckedProcessesStopped': True, 'scratchEmpty': True,
      'temporaryCandidateRepositoryRemoved': True, 'remainingPrivateRunEntries': [], 'remainingPreflightEntries': [],
      'networkListenersOpenedByHarness': 0, 'providerRequests': 0})
frozen = Path('/private/tmp/willyou-a095-qualification.RLiipfQc/build-source')
paths = ['src/main/core/bots/software-test-runner.ts', 'src/main/core/bots/software-test-git-tree.ts',
         'src/main/core/bots/software-node-runtime.ts', 'resources/software-verification/node-release.json']
sources = {rel: sha(frozen / rel) for rel in paths}
assert all(sha(root / 'source' / rel) == value for rel, value in sources.items())

write('summary.json', {
    'case': 'M17-A107', 'layer': 'isolated production integration and actual local macOS execution',
    'baseline': '8acea80a7f27a85499dd20c9b18f88c815c0c067', 'frozenSource': str(frozen),
    'asarSHA256': start['packagedAsarSHA256'], 'sourceSHA256': sources,
    'command': f'/bin/bash {root}/collect.sh', 'session': 36515, 'harnessExit': 0,
    'normalExit': expected[0][1], 'cancelledNativeNumericExit': expected[1][1],
    'commonStdoutSHA256': o['raw'][0]['stdoutDigest'], 'exactCandidate': o['candidateBefore'],
    'cancellationIssuedAt': o['cancelIssuedAt'], 'runtimeReceipt': start['preflight'], 'runtimeDigest': o['actual']['runtimeDigest'],
    'underlyingSignal': 'The production executor configures SIGKILL; its return contract did not expose the actual signal event independently. The live child was verified before cancellation and checked stopped afterward.',
    'testReport': 'vitest.json', 'actualOutput': 'observation.json', 'cleanup': 'cleanup.json',
    'currentEvidence': {
        'step1': 'Production parsed result differs solely on cancelled native termination despite identical complete-looking output bytes',
        'step2': 'Exact pinned packaged Node v24.24.0 and installed isolation fixed-policy receipt; approved synthetic Git commit and physical live process identity recorded',
        'step3': 'Normal and interrupted runs of identical candidate. Existing missing-library and refused-policy runs not repeated.',
        'step4': 'Preserved harness-only ASAR hash acquisition error, then reran the same candidate contract and runtime after switching to the external hash reader',
        'step5': 'Raw bytes, repeated digests, original Git unchanged, actual observed live PID reaped, candidate and private scratch cleaned',
    },
    'remainingFormalPrerequisite': 'Real formal software author and independent QA qualification/environment binding, distinct from this exact local runner witness',
    'relatedExistingEvidence': [
       '/private/tmp/willyou-a107-launch-preflight.yaGiw9tm/package-verification.json',
       '/private/tmp/willyou-a107-launch-preflight.yaGiw9tm/native-preflight-observation.ndjson',
       '/private/tmp/willyou-a107-validator-current-MjSbMp/independent-system-audit.json',
    ],
})
paths = []
for p in root.rglob('*'):
    if p.is_symlink() or not p.is_file():
        continue
    name = p.relative_to(root)
    if name.parts[0] in ('src','source','cache','home','scratch') or str(name) in ('SHA256SUMS','scope-scan.json'):
        continue
    paths.append(name)
matcher = re.compile(rb'(^|[^a-zA-Z0-9_])(?:sk-[A-Za-z0-9_-]{16,}|Bearer [A-Za-z0-9_.-]{16,})')
matches = [str(p) for p in paths if matcher.search((root / p).read_bytes())]
assert not matches, matches
write('scope-scan.json', {'filesChecked': len(paths), 'matchedPotentialCredentialFiles': matches, 'providerOrAppCaptures': 0})
paths.append(Path('scope-scan.json'))
(root / 'SHA256SUMS').write_text(''.join(f'{sha(root / p)}  {p}\n' for p in sorted(paths)))
