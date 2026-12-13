from contextlib import closing
import hashlib
import json
import sqlite3
import sys
from pathlib import Path

root = Path(__file__).resolve().parent
source = root / 'fixture-data' / 'smartdd.db'
target = Path(sys.argv[1]).resolve(strict=True)
assert target.parent.parent.parent == root and target.parent.name == 'private-data' and target.name == 'smartdd.db'
assert source.stat().st_nlink == target.stat().st_nlink == 1
for db_path in (source, target):
    assert not any(Path(str(db_path) + side).exists() for side in ('-wal', '-shm'))
fixture = json.loads((root / 'fixture-proof.json').read_text())
sha = lambda data: hashlib.sha256(data).hexdigest()
assert sha(source.read_bytes()) == fixture['dbSha256']
with closing(sqlite3.connect(source.as_uri()+'?mode=ro&immutable=1', uri=True)) as original, closing(sqlite3.connect(target.as_uri()+'?mode=rw', uri=True)) as private:
    original.row_factory = private.row_factory = sqlite3.Row
    private.execute('pragma foreign_keys=on')
    for db in (original, private):
        for table in ('app_secrets', 'agent_tasks', 'projects', 'bot_works', 'bot_work_runs', 'bot_native_profile_probes'):
            assert db.execute(f'select count(*) from {table}').fetchone()[0] == 0
    assert private.execute('select count(*) from ai_profiles').fetchone()[0] == 0
    assert private.execute('select count(*) from ai_providers').fetchone()[0] == 0
    cfg = original.execute('select * from ai_run_configs where profile_id=?',(fixture['originProfileId'],)).fetchone()
    tool = original.execute('select * from ai_tools where id=?',(cfg['tool_id'],)).fetchone()
    provider = original.execute('select * from ai_providers where id=?',(cfg['provider_id'],)).fetchone()
    profile = original.execute('select * from ai_profiles where id=?',(cfg['profile_id'],)).fetchone()
    assert cfg['source']=='provider' and cfg['logged_out']==0 and cfg['default_model']==fixture['model']
    assert provider['secret_ref'] is None and provider['key_hint'] is None and provider['preset']=='magpie'
    assert all('127.0.0.1:3425' in value for value in json.loads(provider['endpoints']).values() if value)
    assert json.loads(profile['env'])==[] and json.loads(profile['args'])==[]
    assert tool['kind']=='claude' and tool['custom_path']=='/private/tmp/willyou-claude-2.1.334-c5DgDg7h/claude'
    assert private.execute("select count(*) from bot_templates where state='active'").fetchone()[0] == 6
    assert private.execute('pragma journal_mode=delete').fetchone()[0] == 'delete'
    private.execute('begin immediate')
    copied = []
    for table, key, row in [('ai_tools','id',tool),('ai_providers','id',provider),('ai_profiles','id',profile),('ai_run_configs','profile_id',cfg)]:
        columns = [entry[1] for entry in private.execute(f'pragma table_info({table})')]
        assert set(columns)==set(row.keys())
        names=','.join(columns)
        args=[row[col] for col in columns]
        placeholders=','.join('?' for col in columns)
        update=','.join(f'{col}=excluded.{col}' for col in columns if col!=key)
        query=f'insert into {table}({names}) values ({placeholders})'
        if table=='ai_tools':
            query+=f' on conflict({key}) do update set {update}'
        private.execute(query,args)
        verified=private.execute(f'select * from {table} where {key}=?',(row[key],)).fetchone()
        assert dict(row)==dict(verified)
        copied.append({'table':table,'rowSha256':sha(json.dumps(dict(row),ensure_ascii=False,sort_keys=True).encode())})
    assert not private.execute('pragma foreign_key_check').fetchall()
    private.commit()
    assert private.execute('pragma quick_check').fetchone()[0]=='ok'
wal=Path(str(target)+'-wal')
shm=Path(str(target)+'-shm')
assert not wal.exists() or (wal.is_file() and not wal.is_symlink() and wal.stat().st_size==0)
if shm.exists():
    assert shm.is_file() and not shm.is_symlink() and shm.stat().st_nlink==1
with closing(sqlite3.connect(target.as_uri()+'?mode=ro&immutable=1',uri=True)) as closed:
    assert closed.execute('pragma quick_check').fetchone()[0]=='ok'
    assert closed.execute('select count(*) from ai_profiles').fetchone()[0]==1
print(json.dumps({'sourceDbSha256':fixture['dbSha256'],'targetDbSha256':sha(target.read_bytes()), 'copiedActualProfileRows':copied,'appSecrets':0,'businessRows':0,'sqliteQuickCheck':'ok','pendingWalBytes':0,'inertSharedMemoryFile':shm.exists()},ensure_ascii=False))
