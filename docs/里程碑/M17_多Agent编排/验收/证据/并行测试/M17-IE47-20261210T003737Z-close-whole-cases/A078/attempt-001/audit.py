from contextlib import closing
from hashlib import sha256
from pathlib import Path
import json
import os
import shutil
import sqlite3
import subprocess

root = Path(__file__).resolve().parent
assert root == Path('/private/tmp/willyou-a078-app-storage.1glAbgkM')
assert root.stat().st_mode & 0o077 == 0
result = json.loads((root / 'result.json').read_text())
run = result['exactInstance']
helper = '/private/tmp/M17-A027-author-scope.1p9MAU1a/package/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity'
process = json.loads(subprocess.check_output([helper, str(run['pid'])], text=True, timeout=4))
assert process['state'] == 'stopped'
db = root / 'userData' / 'smartdd.db'
assert db.exists() and db.resolve() == db
sources = {p.name: p for p in [db, db.with_name('smartdd.db-wal'), db.with_name('smartdd.db-shm')] if p.exists()}
listeners = subprocess.run(['/usr/sbin/lsof', '-nP', f'-iTCP:{run["port"]}', '-sTCP:LISTEN'], capture_output=True, text=True, timeout=8)
holders = subprocess.run(['/usr/sbin/lsof', '-nP', '-F', 'p', *map(str, sources.values())], capture_output=True, text=True, timeout=8)
assert listeners.returncode == holders.returncode == 1
assert not listeners.stdout.strip() and not holders.stdout.strip()

def digest(p):
    return sha256(p.read_bytes()).hexdigest()

snapshots = {name:digest(p) for name,p in sources.items()}
target_dir = root / 'isolated-closed-replay'
target_dir.mkdir(mode=0o700)
for name,file in sources.items():
    assert file.is_file() and file.resolve()==file
    shutil.copyfile(file, target_dir / name)
temporary = target_dir / db.name
requested = ('ai_profiles','ai_providers','app_secrets','bot_native_profile_probes','bot_works','bot_work_runs','agent_tasks','agent_turns','capability_runs','bot_admissions')
with closing(sqlite3.connect(temporary.as_uri()+'?mode=ro', uri=True)) as state:
    assert state.execute('PRAGMA quick_check').fetchall() == [('ok',)]
    assert not state.execute('PRAGMA foreign_key_check').fetchall()
    counts = dict((table,state.execute('SELECT COUNT(*) FROM '+table).fetchone()[0]) for table in requested)
assert any(counts.values()) is False, counts
assert snapshots == {name:digest(p) for name,p in sources.items()}
assert not result['rendererHttp'] and result['externalModelAppRequests'] == 0 and not result['realSuppliedKeyUsed']
out = {
    'exactAsar':result['asarSha256'], 'storage':result.get('actualStorage'), 'failure':result.get('failure'),
    'originalQuit':result.get('exit'), 'normalQuitRequestError':result.get('normalQuitSendFailure'),
    'normalQuitObservationError':result.get('normalQuitObserveFailure'),'fallback':result.get('fallback'),
    'process':process,'network':{'rendererRequests':0,'providerRequests':0,'listenerRemaining':False},
    'privateDB':{'quickCheck':'ok','fkIssues':0,'observedDurableCounts':counts,'sourceSnapshotsUnchanged':snapshots,'holderRemaining':False},
    'wholeA078Pass':False, 'workStarted':False, 'nativeFixtureOneShot':True
}
(root/'postclose-audit.json').write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps(out,indent=2))
