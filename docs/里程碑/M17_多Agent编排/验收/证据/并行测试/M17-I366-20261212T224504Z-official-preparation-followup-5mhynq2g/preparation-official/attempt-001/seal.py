import json
from hashlib import sha256
from pathlib import Path
root=Path(__file__).resolve().parent
assert root==Path('/private/tmp/willyou-official-preparation-followup.5mhynq2g')
def read(name):
    return json.loads((root/name).read_text())
def write(name,x):
    (root/name).write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
off=read('offline-run.json')
cdp=read('cdp-offline.json')
assert not off['actualAppStarted'] and not off['listenerOpened'] and not off['loginRootAccessed']
assert off['controls']['candidateManifestMatched'] and off['controls']['sqliteMigrations']==56
assert cdp['failures']==0
assert not (root/'verified-a77-package.json').exists()
assert not any(p.name.startswith('runtime.') for p in root.iterdir())
seed=read('seed-result.json')
assert (seed['red'],seed['green'])==(1,0)
write('result.json',{
 'round':'M17-I366-official-preparation-followup-5mhynq2g',
 'caseIds':['M17-A002','M18-B020','M18-B021'],'formalNewPasses':0,
 'candidateSeal':'fc5cdc9f1abb0b88de7d24566e2430cb2a208c8689f48b5a21a78935afede7b7',
 'packageExpected':'/private/tmp/willyou-preparation-candidate-build.uwwo3quq','packageVerifiedHere':False,
 'phase':'Offline source binding, physical Git fixtures, product-route and proof-guard verifications',
 'CdpStatic':cdp,'offline':off,'seed':seed,
 'coverage':'Independent B020 cohort first, then same-work L clarification, approved official PM assignment/read/submit, assigned specialist Q&A and handoff, pending summary, exact cancellation.',
 'limit':'No real response, qualification, UI, peer or summary observed in this preparation round. PM-only fallback preserves missing peer and other applicable F1/C1 evidence.'
})
write('cleanup.json',{
 'actualAppLaunched':False,'externalModelCalls':0,'portsOpened':0,'credentialsOrUserConfigurationOpened':False,
 'liveBusinessDatabasesOpened':0,'otherWritablePaths':0,'publicLedgerChanged':False,
 'fixtureLeftReady':True,'a77VerificationReceiptCreated':False,
})
names=['HANDOFF.md','owner-a77-group.mjs','generate-owner.py','owner-specialist.inc','offline-controls.mjs','actual-preparation.mjs',
 'candidate-binding.mjs','peer-scenario.mjs','lead-contract.mjs','plan-contract.mjs','c1-files.mjs','seed.mjs',
 'shared-static/geometry.mjs','shared-static/cli-scope.mjs','shared-static/compiled-package.mjs','shared-static/package-binding.mjs',
 'attachment/w1-reference.md','retained-fixture-receipt.json','retained-scenario.json','verification-recipe.json',
 'cdp-offline.json','offline-run.json','seed-result.json','carrier-proof/offline-package-and-driver.json','seal.py','result.json','cleanup.json']
write('manifest.json',{p:sha256((root/p).read_bytes()).hexdigest() for p in names})
