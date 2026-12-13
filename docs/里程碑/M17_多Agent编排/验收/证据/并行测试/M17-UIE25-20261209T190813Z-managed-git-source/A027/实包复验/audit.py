import hashlib
import json
import sqlite3
import sys
from pathlib import Path

root = Path(__file__).resolve().parent
if sys.argv[1] not in ('before', 'after-first-closed', 'after-cold-closed'):
    raise SystemExit('Closed audit phase required')
db_path = root / 'userData' / 'smartdd.db'
assert db_path.resolve() == db_path
assert not Path(str(db_path) + '-wal').exists() and not Path(str(db_path) + '-shm').exists()
fixture = json.loads((root / 'evidence' / 'seed.fixture.json').read_text())
with sqlite3.connect(db_path.as_uri() + '?mode=ro&immutable=1', uri=True) as db:
    db.row_factory = sqlite3.Row

    def rows(query, args=()):
        return [dict(row) for row in db.execute(query, args)]

    tables = ('agent_tasks', 'agent_turns', 'agent_delegations', 'agent_delegation_attempts', 'bot_work_runs',
              'bot_execution_attempts', 'bot_team_execution_snapshots', 'bot_work_actor_bindings', 'bot_admissions',
              'bot_artifacts', 'bot_group_messages', 'bot_works', 'bot_work_confirmations', 'bot_plan_revisions',
              'agent_driver_probes', 'bot_native_profile_probes', 'app_secrets', 'ai_providers', 'capability_runs', 'agent_items')
    counts = {table: db.execute(f'SELECT count(*) FROM {table}').fetchone()[0] for table in tables}
    contracts = {}
    for key in ('exact', 'conflict', 'normal'):
        work_id = fixture[key]['workId']
        work, = rows('SELECT id,state,project_id,team_id,entry_kind,origin_id,directory_id,current_revision_id,confirmation_id FROM bot_works WHERE id=?', (work_id,))
        plan, = rows('SELECT id,state,ordinal,source_actor_id,source_task_id,source_run_id,source_turn_id,plan_digest,requirement_revision_id,requirement_digest,config_digest,base_revision_id,sealed_run_id,diagnostics_json FROM bot_plan_revisions WHERE work_id=?', (work_id,))
        admission, = rows('SELECT id,task_id,turn_id,run_id,state,drain_proof_digest FROM bot_admissions WHERE work_id=?', (work_id,))
        contracts[work_id] = {'work': work, 'plan': plan, 'admission': admission}
    launches = rows('SELECT id,work_id,origin_kind,origin_id,client_request_id,intent_digest,input_json,candidate_digest,state,receipt_id,reject_reason,settled_at,work_run_id FROM bot_launch_preparations ORDER BY rowid')
    events = rows("SELECT id,work_id,work_run_id,kind,authority,causation_id,payload_json FROM bot_work_events WHERE kind IN ('launch-rejected','launch-accepted') ORDER BY seq")
    authorized = rows("SELECT id,kind,work_id,work_run_id FROM bot_work_events WHERE kind IN ('project-text-write-approved','private-document-launch-authority','software-verification-approved')")
    branch = rows("SELECT id,project_id,path FROM project_dirs ORDER BY id")
    immutable_tables=('agent_tasks','agent_turns','agent_delegations','agent_delegation_attempts','capability_runs','agent_items',
                      'bot_work_runs','bot_execution_attempts','bot_team_execution_snapshots','bot_admissions')
    protected={table:hashlib.sha256(json.dumps(rows(f'SELECT * FROM {table} ORDER BY rowid'),ensure_ascii=False,sort_keys=True).encode()).hexdigest()
               for table in immutable_tables}
    native_active=db.execute('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').fetchone()[0]
    assert native_active==0
    assert db.execute('PRAGMA quick_check').fetchone()[0] == 'ok'
    assert rows('PRAGMA foreign_key_check') == []
    assert not counts['app_secrets'] and not counts['ai_providers']
print(json.dumps({'contracts': contracts, 'counts': counts, 'launches': launches, 'events': events, 'authorizedWriteEvents': authorized,
    'projectRegistrations': branch, 'protected':protected, 'nativeActive':native_active, 'zeroModelRuntime': not any(counts[t] for t in ('agent_driver_probes','bot_native_profile_probes','ai_providers','app_secrets'))}, ensure_ascii=False))
