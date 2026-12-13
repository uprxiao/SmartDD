from hashlib import sha256
import json
from pathlib import Path

root = Path(__file__).resolve().parent
assert root == Path('/private/tmp/willyou-transfer-turn-snapshots.mpkfdj96')
def read(name):
    return json.loads((root / name).read_text())
def write(name, content):
    (root / name).write_text(json.dumps(content, ensure_ascii=False, indent=2) + '\n')
def digest(path):
    return sha256(path.read_bytes()).hexdigest()
local = read('offline-run.json')
checks = read('snapshot-guard-results.json')
cdp = read('cdp-offline.json')
src = read('offline-frozen-contract.json')
seed = read('seed-result.json')
assert not any(p.name.startswith('runtime.') for p in root.iterdir())
assert not any(root.glob('**/smartdd.db'))
assert all(x is False for x in [local['actualAppStarted'],local['listenerOpened'],local['openedDatabase'],checks['appStarted']])
assert checks['closedOriginalGitReplayed'] and checks['unadjustedAssertionFails'] and checks['actualPrivateLinkedWorktreePositive']
assert cdp['failures'] == 0 and src['supportedPlanPositive'] == {'preflight':True,'frozen':True}
assert (seed['red'],seed['green']) == (1,0)
for rel, original in {
    'shared-static/geometry.mjs':'/private/tmp/willyou-a73-shared-path.l6ymtr50/geometry.mjs',
    'shared-static/cli-scope.mjs':'/private/tmp/willyou-a73-shared-path.l6ymtr50/cli-scope.mjs',
    'shared-static/first-launch.mjs':'/private/tmp/willyou-ordered-a75-cold.y6_621_1/first-launch.mjs',
}.items():
    assert digest(root / rel) == digest(Path(original))
write('result.json', {
    'round':'M17-I356-20261212T222612Z-transfer-turn-snapshots-mpkfdj96',
    'cases':['M17-A004','M18-B025'],
    'formalNewPasses':0,
    'baseline':local['build'],
    'replayedActualFailure':checks,
    'approvedSourceGuards':src['productionGateNegatives'],
    'locallyDefinedCdpExpressions':local['serializedSyntaxChecks'],
    'literalCdpExpressions':cdp['literalExpressions'],
    'packageNegatives':local['wrongPackageInputsRejected'],
    'fixtureRedThenGreen':[seed['red'],seed['green']],
    'expectedFormalStepsPending':'New exact App O2/O1, same original Task transfer/clarification/approval/formal execution and both origins. F1 multi-engine evidence reconciles separately.',
})
write('cleanup.json',{
    'appStarted':False,'modelCalled':False,'listenerOpened':False,'accountOrCredentialAccessed':False,'oldDatabaseCopied':False,
    'actualOldDatabase':{'mode':'ro&immutable=1','quickCheck':'ok','sidecarsUntouched':True},
    'newOwnedProcessRunning':False,
    'liveReady':True,
    'retained':'Static scripts, dry-run synthetic repositories and sealed evidence, within the private root.',
})
files = [
 'HANDOFF.md','owner-a76-c1.mjs','exact-project-git.mjs','seed.mjs','plan-contract.mjs','observe-software.mjs',
 'verify-snapshot-guards.mjs','capture-old-o2.py','seal-results.py','check-frozen-contract.mjs','c1-contract.mjs','c1-files.mjs','package-binding.mjs',
 'shared-static/geometry.mjs','shared-static/cli-scope.mjs','shared-static/first-launch.mjs',
 'actual-O2-closed-snapshot-extract.json','snapshot-guard-results.json','retained-fixture-receipt.json','retained-scenario.json',
 'verification-recipe.json','carrier-proof/offline-package-and-driver.json','offline-run.json','offline-frozen-contract.json',
 'cdp-offline.json','seed-result.json','result.json','cleanup.json',
]
write('manifest.json',{name:digest(root / name) for name in files})
