import json
import sqlite3
from pathlib import Path

root = Path(__file__).resolve().parent
evidence = root / 'evidence'
def load(name):
    return json.loads((evidence / name).read_text())
result = load('cold-result.json')
assert result['cleanup']['exit']['code'] == 0
assert result['cleanup']['port'] == result['fixtureListener'] == 'ECONNREFUSED'
db_file = root / 'runtime/userData/smartdd.db'
assert all(not db_file.with_name(db_file.name + suffix).exists() for suffix in ['-wal', '-shm'])
database = {'device': db_file.stat().st_dev, 'inode': db_file.stat().st_ino}
previous = load('closed-before-reopen.json')
assert database == previous['database']
states = []
with sqlite3.connect(db_file.as_uri() + '?mode=ro&immutable=1', uri=True) as conn:
    conn.row_factory = sqlite3.Row
    conn.execute('PRAGMA query_only=ON')
    assert conn.execute('PRAGMA integrity_check').fetchone()[0] == 'ok'
    assert conn.execute('PRAGMA foreign_key_check').fetchall() == []
    def rows(sql, *args):
        return [dict(row) for row in conn.execute(sql, args)]
    for item in load('restart-handoff.json')['all']:
        record, = rows('SELECT id,work_id,confirmation_id,requirement_revision_id,requirement_digest,launch_receipt_id,current_plan_digest,state,version FROM bot_work_runs WHERE work_id=?', item['scope']['workId'])
        run = record['id']
        lead_row, = rows("SELECT task_id FROM bot_work_actor_bindings WHERE work_run_id=? AND node_key IS NULL AND phase='accepted'", run)
        lead = lead_row['task_id']
        states.append({
            'record': record, 'lead': lead,
            'turns': rows('SELECT turn_id,client_input_id,input_ref,source_kind,status,run_id,native_turn_id,accepted_at FROM agent_turns WHERE task_id=? ORDER BY accepted_at,turn_id', lead),
            'admissions': rows('SELECT id,task_id,turn_id,sequence,state,reason,run_id,budget_operation_id FROM bot_admissions WHERE work_run_id=? ORDER BY sequence', run),
            'decisions': rows('SELECT id,request_key,action FROM bot_work_decisions WHERE work_run_id=? ORDER BY rowid', run),
            'issues': rows("SELECT id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind='native-turn-issue-authorized' ORDER BY seq", run),
            'artifacts': rows('SELECT v.id,v.digest,v.ordinal FROM bot_artifact_versions v JOIN bot_execution_attempts a ON a.id=v.attempt_id WHERE a.work_run_id=? ORDER BY v.ordinal', run),
        })
def original(row):
    return next(t for t in row['turns'] if t['client_input_id'] == 'bot-first:' + row['record']['id'])
before, first = original(previous['states'][0]), original(states[0])
assert all(first[key] == before[key] for key in ['turn_id', 'client_input_id', 'input_ref', 'accepted_at'])
assert first['status'] == 'failed' and first['native_turn_id']
assert sum(d['action'] == 'continue' for d in states[0]['decisions']) == 1
assert sum(json.loads(e['payload_json'])['actualTurnId'] == first['turn_id'] for e in states[0]['issues']) == 1
assert original(states[1]) == original(previous['states'][1])
assert states[1]['admissions'] == previous['states'][1]['admissions'] and not states[1]['issues']
assert states[2] == previous['states'][2]
(evidence / 'first-cold-terminal.json').write_text(json.dumps({'database': database, 'states': states}, ensure_ascii=False, indent=2) + '\n')
print('Closed DB checked: W1 exact native issue once, W2 original stays queued, delivered control unchanged.')
