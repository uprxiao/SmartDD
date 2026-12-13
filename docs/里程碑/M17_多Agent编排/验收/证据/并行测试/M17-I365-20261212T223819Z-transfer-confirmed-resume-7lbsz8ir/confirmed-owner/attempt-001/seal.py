from hashlib import sha256
import json
from pathlib import Path

root=Path(__file__).resolve().parent
assert root==Path('/private/tmp/willyou-transfer-confirmed-resume.7lbsz8ir')
def read(name):return json.loads((root/name).read_text())
def write(name,data):(root/name).write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
def hash_file(path):return sha256(path.read_bytes()).hexdigest()
baseline=read('retained-verified.json')
off=read('offline-result.json')
assert off['branch']=='new-supplement' and off['dynamicCDPExpressions']==7 and off['sqliteMigrations']==56
assert not off['launchedApp'] and read('cdp-result.json')['failures']==0
write('result.json',{
 'round':'M17-I365-20261212T223819Z-transfer-confirmed-resume-7lbsz8ir',
 'formalNewPasses':0,'oldConfirmedScope':baseline['scope'],'oldClosure':baseline['closure'],
 'oldDatabaseIdentity':baseline['databaseIdentity'],'oldDatabaseSha256':baseline['databaseSha256'],
 'oldNoEffect':baseline['formalCounters'],
 'cause':'The first preparation already succeeded before confirmation. The renderer suppressed the first button and offered a new supplemental original-Work reply. Reservation by the old driver was not an actual input.',
 'originalFailureScreenshot':{'path':'/private/tmp/willyou-transfer-turn-snapshots.mpkfdj96/carrier-proof/exact-stopped-view.png',
  'sha256':hash_file(Path('/private/tmp/willyou-transfer-turn-snapshots.mpkfdj96/carrier-proof/exact-stopped-view.png'))},
 'offline':off,'closedCurrentMandatory':'same real qualifications, new genuine supplemental turn, actual launch/author receipts and dual-view evidence remain to run under coordinator ownership',
})
write('cleanup.json',{'actualAppLaunched':False,'modelCalls':0,'portsOpened':0,'credentialsAccessed':False,
 'repoOrPublicLedgerWrites':0,'oldFilesWritten':0,'copiedBusinessDatabase':False,
 'closedSourceRead':'SQLite mode=ro&immutable=1, no sidecars, quick_check ok; original database SHA and identity remained the same through extraction.',
 'privateOfflineResultRetained':True})
files=['HANDOFF.md','generate-owner.py','owner-header.inc','owner-resume.inc','owner-end.inc','owner-cold-a76.mjs','resume-prepare.mjs',
 'offline-controls.mjs','retained.py','retained-verified.json','offline-result.json','cdp-result.json','package-binding.mjs','plan-contract.mjs',
 'exact-project-git.mjs','c1-contract.mjs','observe-software.mjs','shared-static/geometry.mjs','shared-static/cli-scope.mjs',
 'shared-static/first-launch.mjs','seal.py','result.json','cleanup.json']
write('manifest.json',{p:hash_file(root/p) for p in files})
