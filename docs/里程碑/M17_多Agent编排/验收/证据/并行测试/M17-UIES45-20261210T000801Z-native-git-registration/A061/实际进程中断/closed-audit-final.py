import json
from pathlib import Path
import sqlite3
import sys

root = Path(__file__).resolve().parent
marker = json.loads((root / 'cut-marker.json').read_text())
physical = Path(marker['database']['path'])
assert physical.resolve() == physical and physical.is_relative_to(root / 'tmp')
stat = physical.stat()
assert str(stat.st_dev) == marker['database']['device']
assert str(stat.st_ino) == marker['database']['inode']
assert sys.argv[1] == 'after'
assert not Path(str(physical) + '-wal').exists()
assert not Path(str(physical) + '-shm').exists()
with sqlite3.connect(physical.as_uri() + '?mode=ro&immutable=1', uri=True) as db:
    db.row_factory = sqlite3.Row
    event = lambda kind: [dict(row) for row in db.execute('''
        SELECT seq,payload_json FROM bot_work_events
        WHERE work_id=? AND work_run_id=? AND authority='host' AND kind=? AND causation_id=? ORDER BY seq
    ''', (marker['workId'], marker['workRunId'], 'native-git-registration-' + kind, marker['attemptId']))]
    run = dict(db.execute('''SELECT run_id,task_id,state,error_code,ended_at,owner_pid,owner_started_at
        FROM capability_runs WHERE run_id=?''', (marker['source']['runId'],)).fetchone())
    turn = dict(db.execute('''SELECT turn_id,status,error_code FROM agent_turns WHERE turn_id=?''',
                           (marker['source']['turnId'],)).fetchone())
    attempt_key = db.execute('SELECT request_key FROM bot_execution_attempts WHERE id=?',
                             (marker['attemptId'],)).fetchone()[0]
    quick_check = db.execute('pragma quick_check').fetchone()[0]
    total = {name: db.execute('SELECT COUNT(*) FROM ' + name).fetchone()[0] for name in (
        'bot_artifact_versions', 'bot_execution_attempts', 'bot_work_runs', 'agent_tasks',
        'agent_turns', 'agent_delegations', 'capability_runs', 'app_secrets')}
    scope, intent, done = event('scope'), event('intent'), event('done')
    assert scope == marker['scope'] and intent == marker['intent']
    assert quick_check == 'ok'
    assert attempt_key == marker['requestKey'] and total['bot_artifact_versions'] == 0 and total['app_secrets'] == 0
    if sys.argv[1] == 'before':
        assert run['owner_pid'] == marker['pid'] and run['owner_started_at'] == marker['owner']['owner_started_at']
        assert run['state'] == 'active' and run['ended_at'] is None and turn['status'] == 'started' and not done
    else:
        assert run['state'] == 'orphaned' and run['error_code'] == 'HOST_RESTARTED'
        assert turn['status'] == 'unknown' and turn['error_code'] == 'HOST_RESTARTED'
        assert len(done) == 1 and done[0]['payload_json'] == intent[0]['payload_json']
    print(json.dumps(dict(database=marker['database'], quickCheck=quick_check, run=run, turn=turn,
                          scope=scope, intent=intent, done=done, originalAttemptKey=attempt_key, total=total)))
