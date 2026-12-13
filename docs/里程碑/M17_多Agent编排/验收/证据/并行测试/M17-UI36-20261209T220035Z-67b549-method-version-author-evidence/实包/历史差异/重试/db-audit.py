import hashlib
import json
from pathlib import Path
import sqlite3
import sys

root = Path('/private/tmp/willyou-b034-objects.lNHCXUFP')
assert root == Path(__file__).resolve().parent
db = root/'userData/smartdd.db'
assert db.resolve(strict=True) == db and db.is_file()
live = sys.argv[1:] == ['--live']
assert live or not sys.argv[1:]
if not live:
    assert all(not Path(str(db)+suffix).exists() for suffix in ('-wal', '-shm'))
params = 'mode=ro' if live else 'mode=ro&immutable=1'
with sqlite3.connect(db.as_uri()+'?'+params, uri=True, timeout=2) as conn:
    conn.row_factory = sqlite3.Row
    check = [r[0] for r in conn.execute('pragma quick_check')]
    foreign = [list(r) for r in conn.execute('pragma foreign_key_check')]
    assert check == ['ok'] and not foreign
    secrets = {}
    for name in ('ai_providers', 'app_secrets', 'agent_requests', 'bot_admissions', 'bot_group_question_admissions', 'application_invocations', 'application_connections'):
        secrets[name] = conn.execute('select count(*) from '+name).fetchone()[0]
    assert not any(secrets.values())
    assert conn.execute("select count(*) from capability_runs where ended_at is null or state in ('preparing','prepared','active','stopping')").fetchone()[0] == 0
    assert conn.execute("select count(*) from agent_turns where status in ('queued','dispatching','started','unknown')").fetchone()[0] == 0
    assert conn.execute("select count(*) from agent_delegations where delivery_state in ('queued','running','queued_for_parent')").fetchone()[0] == 0
    stable = {}
    for name in ('bot_artifacts', 'bot_artifact_versions', 'agent_workspaces', 'agent_commit_provenance', 'bot_execution_attempts', 'bot_work_actor_bindings', 'agent_delegation_attempts'):
        rows = [dict(r) for r in conn.execute('select * from '+name+' order by rowid')]
        stable[name] = {'count': len(rows), 'sha256': hashlib.sha256(json.dumps(rows, sort_keys=True, ensure_ascii=False).encode()).hexdigest()}
    counts = {}
    for name in ('tasks','agent_tasks','bot_works','bot_work_runs','agent_turns','capability_runs','agent_delegations'):
        counts[name] = conn.execute('select count(*) from '+name).fetchone()[0]
    st = db.stat()
    print(json.dumps({'db': str(db), 'device': st.st_dev, 'inode': st.st_ino, 'quickCheck': check, 'foreignKeyCheck': foreign,
                      'stable': stable, 'counts': counts, 'providerSecretOrNewDispatch': secrets}, ensure_ascii=False, indent=2))
