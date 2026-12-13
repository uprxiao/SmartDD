from pathlib import Path
from subprocess import run
from hashlib import sha256
import sqlite3

root=Path('/private/tmp/willyou-release-owner-ready.2f0ogmkl')
assert root.resolve()==root
p=root/'offline-controls'/'closed-synthetic-not-app.db'
assert not p.exists()
with sqlite3.connect(p) as db:
    db.execute('create table receipt(source text)')
    db.execute("insert into receipt values ('closed-synthetic-control')")
digest=lambda:sha256(p.read_bytes()).hexdigest()
before=digest()
env={'PATH':'/usr/bin:/bin','HOME':str(root/'fixture-home'),'TMPDIR':str(root/'fixture-tmp'),'LC_ALL':'C'}
r=run(['/usr/bin/sqlite3','-readonly','-json','-cmd','PRAGMA query_only=ON',p.as_uri()+'?mode=ro&immutable=1',
    'SELECT source FROM receipt'],env=env,check=True,text=True,capture_output=True,timeout=3)
assert 'closed-synthetic-control' in r.stdout and before==digest()
assert all(not Path(str(p)+suffix).exists() for suffix in ['-wal','-shm','-journal'])
p.unlink()
print('{"immutableOriginalBytesAndNoSidecars":true,"actualAppDatabaseOpened":false}')
