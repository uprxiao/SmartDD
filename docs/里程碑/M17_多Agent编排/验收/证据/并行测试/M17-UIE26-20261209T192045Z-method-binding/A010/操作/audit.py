import hashlib
import json
import sqlite3
from pathlib import Path

root = Path(__file__).resolve().parent
db_path = root / 'userData' / 'smartdd.db'
assert db_path.resolve() == db_path
assert not Path(str(db_path)+'-wal').exists() and not Path(str(db_path)+'-shm').exists()
seed=json.loads((root/'evidence'/'seed.json').read_text())
with sqlite3.connect(db_path.as_uri()+'?mode=ro&immutable=1',uri=True) as db:
    db.row_factory=sqlite3.Row
    def rows(sql):
        return [dict(row) for row in db.execute(sql)]
    def digest(content):
        return hashlib.sha256(json.dumps(content,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()
    tables=(
      'bot_works','bot_requirement_revisions','bot_work_confirmations','bot_plan_revisions','bot_group_messages',
      'bot_work_actor_bindings','bot_execution_attempts','bot_admissions','bot_team_execution_snapshots','bot_launch_preparations',
      'bot_work_decisions','bot_artifacts','bot_artifact_versions','bot_review_receipts','agent_tasks','agent_turns','agent_delegations',
      'agent_delegation_attempts','agent_directory_queue','agent_items','agent_events')
    protected={name:{'rows':(data:=rows(f'SELECT * FROM {name} ORDER BY rowid')) and len(data) or 0,'sha256':digest(data)} for name in tables}
    work_rows=rows('SELECT * FROM bot_works ORDER BY id')
    decision_rows=rows('SELECT * FROM bot_work_decisions ORDER BY rowid')
    runs=rows('SELECT * FROM bot_work_runs ORDER BY id')
    events=rows('SELECT id,work_id,work_run_id,kind,authority,causation_id,payload_json FROM bot_work_events ORDER BY seq')
    secret_count=db.execute('SELECT count(*) FROM app_secrets').fetchone()[0]
    provider_count=db.execute('SELECT count(*) FROM ai_providers').fetchone()[0]
    active=db.execute('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').fetchone()[0]
    assert secret_count==0 and provider_count==0 and active==0
    assert db.execute('PRAGMA quick_check').fetchone()[0]=='ok'
    assert not rows('PRAGMA foreign_key_check')
markers={}
for path in (Path(seed['projectRoot'])/'marker.txt',Path(seed['projectSideRoot'])/'marker.txt'):
    assert path.resolve()==path and root in path.parents
    markers[str(path)]=hashlib.sha256(path.read_bytes()).hexdigest()
print(json.dumps({'protected':protected,'workRows':work_rows,'decisionRows':decision_rows,'runs':runs,'events':events,'markers':markers,'active':active,'withoutCredentials':True},ensure_ascii=False))
