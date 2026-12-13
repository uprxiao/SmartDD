from hashlib import sha256
from pathlib import Path
import json
import sqlite3
import time
import sys
from contextlib import closing

root = Path(__file__).resolve().parent
assert root.name.startswith('willyou-a070-ui-methods.') and root.parent == Path('/private/tmp')
data = root / 'userData'
db = data / 'smartdd.db'
old = json.loads((root / 'evidence/bootstrap/result.json').read_text())
assert old['cleanup']['ownerAfter']['state'] == 'stopped' and old['cleanup']['walClosed'] and old['cleanup']['exit']['code']==0
assert old['result']=='bootstrap-complete'
assert db.stat().st_ino == old['launch']['databaseIdentity']['inode']
existing = sys.argv[1:] == ['--verify-existing']
if not existing:
    assert not (data / 'smartdd.db-wal').exists()
pre = None if existing else sha256(db.read_bytes()).hexdigest()
out = root / 'evidence/offline-profile-fixture.json'
assert not out.exists()
profile = '2e5db9cf-e136-4549-bd12-00813a8fd458'
provider = '9c18ec68-789e-4671-a1ee-27afa84395e9'
model = 'a070-offline-display-only'
address = 'http://127.0.0.1:1/v1'
name = 'A070 仅配置·离线测试'
stamp = int(time.time() * 1000)
with closing(sqlite3.connect(db)) as conn, conn:
    conn.execute('PRAGMA foreign_keys=ON')
    if not existing:
        assert conn.execute('select count(*) from ai_profiles').fetchone()[0] == 0
        assert conn.execute('select count(*) from ai_providers').fetchone()[0] == 0
        exe, installed, login = conn.execute("select executable,installed,login from ai_tools where id='tool-codex'").fetchone()
        assert installed and login == 'none' and Path(exe).name == 'codex'
        conn.execute('insert into ai_providers(id,name,endpoints,models,created_at,updated_at) values (?,?,?,?,?,?)',
                     (provider, 'A070 不可用本地端点', json.dumps({'responses':address}),
                      json.dumps([{'id':model,'name':model,'availability':{'claude':'untested','codex':'untested'}}]), stamp, stamp))
        conn.execute('insert into ai_profiles(id,name,runner,executable,created_at,updated_at) values (?,?,?,?,?,?)',
                     (profile,name,'codex',exe,stamp,stamp))
        conn.execute('insert into ai_run_configs(profile_id,tool_id,source,provider_id,models,default_model,home_visible,sort_order) values (?,?,?,?,?,?,?,?)',
                     (profile,'tool-codex','provider',provider,json.dumps([model]),model,0,0))
    assert conn.execute('select secret_ref,key_hint from ai_providers where id=?',(provider,)).fetchone() == (None, None)
    assert conn.execute('select endpoints from ai_providers where id=?',(provider,)).fetchone() == (json.dumps({'responses':address}),)
    assert conn.execute('select source,provider_id,models, default_model from ai_run_configs where profile_id=?',(profile,)).fetchone() == ('provider',provider,json.dumps([model]),model)
    assert not conn.execute('PRAGMA foreign_key_check').fetchall()
with closing(sqlite3.connect(db)) as conn:
    checkpoint=conn.execute('PRAGMA wal_checkpoint(TRUNCATE)').fetchone()
    assert checkpoint == (0, 0, 0), checkpoint
assert not (data / 'smartdd.db-wal').exists() or not (data / 'smartdd.db-wal').stat().st_size
out.write_text(json.dumps({'purpose':'Configuration UI only. No provider credentials, authorization, capability receipt or endpoint listener.',
                           'preSha256':pre,'seedRecoveredAfterCommitBeforeFileWrite':existing,'postSha256':sha256(db.read_bytes()).hexdigest(),
                           'providerId':provider,'profileId':profile,'model':model,'endpoint':address,
                           'seeded':['ai_providers','ai_profiles','ai_run_configs'],'projectUntouched':old.get('projectId')},
                          ensure_ascii=False, indent=2)+'\n')
# The Xcode Python SQLite wrapper can retain a transient SHM index
# even after a successful zero-WAL checkpoint and connection closure.
# Preserve only those already-settled sidecars under evidence.
for suffix in ('-wal','-shm'):
    side=Path(str(db)+suffix)
    if side.exists():
        detached=root/'evidence'/('profile-fixture-checkpoint'+suffix)
        assert not detached.exists()
        side.rename(detached)
print(out)
