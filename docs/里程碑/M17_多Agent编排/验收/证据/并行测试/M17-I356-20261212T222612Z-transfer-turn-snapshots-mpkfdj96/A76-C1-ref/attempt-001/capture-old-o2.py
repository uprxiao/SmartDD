from hashlib import sha256
from pathlib import Path
import json
import sqlite3

root = Path(__file__).resolve().parent
assert root == Path('/private/tmp/willyou-transfer-turn-snapshots.mpkfdj96')
old = Path('/private/tmp/willyou-task-transfer-a76.4dtf3d9n')
db = old / 'runtime.mhcFLQ/userData/smartdd.db'
error = old / 'carrier-proof/owned-app-result.json'
fixture = old / 'retained-fixture-receipt.json'
expected = {
    db: 'c271fd837746ddb3bc1bc1cfa61f5834e55da291884c90bb0f37f9ba298e28c9',
    error: '96533f68031c7a1bb720c11b89b91a04173678b856de9b66c954f7475d568d95',
    fixture: '3877b514b7ebabb507cace35a57c545e642eaff2a521aac6114f7278e8f05a5a',
}
def verify():
    for path, wanted in expected.items():
        assert path.resolve() == path
        assert sha256(path.read_bytes()).hexdigest() == wanted
    wal = db.with_name(db.name + '-wal')
    assert not wal.exists() or wal.stat().st_size == 0
verify()
closed = json.loads(error.read_text())
assert closed['cleanup']['exit'] == {'pid':21292,'code':0,'signal':None}
assert closed['cleanup']['stopped']['state'] == 'stopped'
assert set(closed['cleanup']['ports'].values()) == {'ECONNREFUSED'}
assert closed['cleanup']['wal'] is False and closed['cleanup']['shm'] is False
assert 'owner-a76-c1.mjs:657' in closed['error']['stack']
turn_id = 'ebbf36e2-4936-4d11-90f0-e53aceedbabb'
with sqlite3.connect(db.as_uri() + '?mode=ro&immutable=1', uri=True) as c:
    c.row_factory = sqlite3.Row
    assert c.execute('pragma quick_check').fetchone()[0] == 'ok'
    rows = c.execute('''SELECT t.turn_id AS turnId,t.task_id AS taskId,t.run_id AS runId,t.source_kind AS sourceKind,
      t.status AS turnStatus,t.native_turn_id AS nativeTurnId,m.task_id AS snapshotTaskId,m.run_id AS snapshotRunId,
      m.status AS snapshotStatus,m.before_ref AS beforeRef,m.after_ref AS afterRef,m.changed_files_json AS changedFiles
      FROM agent_turns t LEFT JOIN agent_turn_changes m ON m.turn_id=t.turn_id WHERE t.turn_id=?''',(turn_id,)).fetchall()
    assert len(rows) == 1
    row = dict(rows[0])
    assert c.execute('SELECT count(*) FROM bot_works').fetchone()[0] == 0
    assert c.execute('SELECT count(*) FROM bot_work_runs').fetchone()[0] == 0
    assert c.execute('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').fetchone()[0] == 0
assert row['snapshotStatus'] == 'complete' and json.loads(row['changedFiles']) == []
assert row['turnStatus'] == 'completed' and row['sourceKind'] == 'user'
for side in ('before', 'after'):
    snapshot = json.loads(row[side+'Ref'])
    assert snapshot['cwd'] == str(old / 'control-project')
    assert f"{snapshot['ref']} {snapshot['commit']}" in closed['error']['message']
verify()
out = {
    'p2Project':str(old / 'control-project'),
    'artifactHashes':{str(k):v for k,v in expected.items()},
    'originalError':closed['error']['message'],
    'fixture':json.loads(fixture.read_text()),
    'turn':row,
    'physicalClosure':closed['cleanup']['exit'],
    'quickCheck':'ok',
    'copiedDatabase':False,
}
(root / 'actual-O2-closed-snapshot-extract.json').write_text(json.dumps(out, indent=2) + '\n')
