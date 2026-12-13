import json
import sqlite3
from pathlib import Path

root = Path(__file__).resolve().parent
evidence = root / 'evidence'
def load(name):
    return json.loads((evidence / name).read_text())
result = load('second-cold-result.json')
assert 'error' not in result
assert result['cleanup']['exit']['code'] == 0 and result['cleanup']['exit']['signal'] is None
assert result['cleanup']['stopped'] == {'schema': 1, 'state': 'stopped'}
assert result['cleanup']['port'] == result['fixtureListener'] == 'ECONNREFUSED'
assert result['cleanupError'].startswith('Error: EEXIST: file already exists, open ') and 'private-app.log' in result['cleanupError']
db_path = root / 'runtime/userData/smartdd.db'
assert all(not db_path.with_name(db_path.name + suffix).exists() for suffix in ['-wal', '-shm'])
final = load('second-cold-selected-only-final.json')
saved = load('closed-before-reopen.json')
assert final['database'] == saved['database'] == {'device': db_path.stat().st_dev, 'inode': db_path.stat().st_ino}
original = lambda row: next(t for t in row['turns'] if t['client_input_id'] == 'bot-first:' + row['record']['id'])
old_input, new_input = original(saved['states'][1]), original(final['states'][0])
assert all(old_input[key] == new_input[key] for key in ['client_input_id', 'turn_id', 'input_ref', 'accepted_at', 'source_kind'])
assert old_input['status'] == 'accepted' and new_input['status'] == 'completed'
assert new_input['native_turn_id']
old_record, new_record = saved['states'][1]['record'], final['states'][0]['record']
assert all(old_record[key] == new_record[key] for key in ['id', 'work_id', 'confirmation_id', 'requirement_revision_id', 'requirement_digest', 'launch_receipt_id', 'current_plan_digest'])
assert saved['states'][1]['lead'] == final['states'][0]['lead']
assert final['states'][1:] == load('second-cold-before-click.json')['states'][1:]
gate = [line['kind'] for line in map(json.loads, (evidence / 'second-cold-transport.jsonl').read_text().splitlines()) if line['kind'].startswith('a058-gate-')]
assert gate == ['a058-gate-armed', 'a058-gate-held', 'a058-gate-released']
with sqlite3.connect(db_path.as_uri()+'?mode=ro&immutable=1', uri=True) as conn:
    conn.row_factory = sqlite3.Row
    conn.execute('PRAGMA query_only=ON')
    assert conn.execute('PRAGMA integrity_check').fetchone()[0] == 'ok'
    assert conn.execute('PRAGMA foreign_key_check').fetchall() == []
    for state in final['states']:
        work_run = state['record']['id']
        checks = {
            'turns': ('SELECT turn_id,client_input_id,input_ref,source_kind,status,run_id,native_turn_id,accepted_at FROM agent_turns WHERE task_id=? ORDER BY accepted_at,turn_id', state['lead']),
            'admissions': ('SELECT id,task_id,turn_id,sequence,state,reason,run_id,budget_operation_id FROM bot_admissions WHERE work_run_id=? ORDER BY sequence', work_run),
            'decisions': ('SELECT id,request_key,action FROM bot_work_decisions WHERE work_run_id=? ORDER BY rowid', work_run),
            'issues': ("SELECT id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind='native-turn-issue-authorized' ORDER BY seq", work_run),
            'artifacts': ('SELECT v.id,v.digest,v.ordinal FROM bot_artifact_versions v JOIN bot_execution_attempts a ON a.id=v.attempt_id WHERE a.work_run_id=? ORDER BY v.ordinal', work_run),
        }
        for key, (sql, arg) in checks.items():
            assert [dict(row) for row in conn.execute(sql, (arg,))] == state[key], key
    selected = final['states'][0]
    assert sum(d['action'] == 'continue' for d in selected['decisions']) == 1
    assert sum(json.loads(e['payload_json'])['actualTurnId'] == new_input['turn_id'] for e in selected['issues']) == 1
    restored_admission = next(a for a in selected['admissions'] if a['turn_id'] == new_input['turn_id'])
    original_admission = next(a for a in saved['states'][1]['admissions'] if a['turn_id'] == new_input['turn_id'])
    assert all(restored_admission[key] == original_admission[key] for key in ['id', 'task_id', 'turn_id', 'sequence'])
receipt = {'caseId': 'M17-A058', 'database': final['database'], 'integrity': 'ok', 'foreignKeyViolations': 0,
           'exactOriginalInput': new_input, 'confirmationId': new_record['confirmation_id'], 'originalAdmission': original_admission,
           'settledAdmission': restored_admission, 'selectedOriginalIssueCount': 1, 'persistedContinueDecisionCount': 1,
           'otherWorkUnchangedDuringResume': True, 'initialDeliveredControlUnchanged': True,
           'postExitSnapshotsMatch': True, 'listener': result['fixtureListener'], 'exit': result['cleanup']['exit'],
           'driverExitCode': 1, 'postExitDriverLogError': result['cleanupError'], 'gate': gate}
(evidence / 'second-cold-closed-audit.json').write_text(json.dumps(receipt, ensure_ascii=False, indent=2) + '\n')
print('Closed read-only DB confirms original W2 admitted then completed once, W1/control receipts unchanged, zero foreign-key failures.')
