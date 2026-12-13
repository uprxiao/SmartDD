import hashlib
import json
import sqlite3
from pathlib import Path

root=Path(__file__).resolve().parent
p=root/'userData'/'smartdd.db'
assert p.resolve()==p and not Path(str(p)+'-wal').exists() and not Path(str(p)+'-shm').exists()
seed=json.loads((root/'evidence'/'seed.json').read_text())
with sqlite3.connect(p.as_uri()+'?mode=ro&immutable=1',uri=True) as db:
    db.row_factory=sqlite3.Row
    def count(name):return db.execute('SELECT count(*) FROM '+name).fetchone()[0]
    def rows(sql,args=()):return [dict(row) for row in db.execute(sql,args)]
    assert count('app_secrets')==0 and count('ai_providers')==1 and count('ai_profiles')==1
    assert db.execute('SELECT count(*) FROM ai_providers WHERE secret_ref IS NOT NULL OR key_hint IS NOT NULL').fetchone()[0]==0
    protected=('bot_work_runs','bot_execution_attempts','bot_launch_preparations','bot_plan_revisions','bot_work_actor_bindings','bot_admissions',
      'bot_team_execution_snapshots','agent_delegations','agent_delegation_attempts','capability_runs','bot_native_profile_probes','bot_group_message_roots','bot_group_conversations','bot_group_question_admissions','bot_plan_heads','bot_plan_nodes','agent_requests')
    counts={name:count(name) for name in protected}
    assert sum(counts.values())==0
    tasks=rows('SELECT * FROM agent_tasks ORDER BY task_id')
    legacy=rows('SELECT id,project_id,dir_id,cwd,title,archived_at FROM tasks ORDER BY id')
    turns=rows('SELECT * FROM agent_turns ORDER BY turn_id')
    items=rows('SELECT * FROM agent_items ORDER BY item_id')
    selections=rows('SELECT task_id,selection_json,selection_revision FROM agent_tasks ORDER BY task_id')
    work=rows('SELECT id,project_id,team_id,entry_kind,origin_id,source_task_id,directory_id,state,current_revision_id,confirmation_id FROM bot_works ORDER BY id')
    events=rows('SELECT id,work_id,work_run_id,kind,authority,causation_id,payload_json FROM bot_work_events ORDER BY seq')
    group_messages=rows('SELECT * FROM bot_group_messages ORDER BY rowid')
    agent_events=rows('SELECT * FROM agent_events ORDER BY task_id,seq')
    confirms=rows('SELECT id,work_id,requirement_revision_id,requirement_digest,actor_ref FROM bot_work_confirmations ORDER BY id')
    for original in (seed['source'],seed['control']):
        row,=[i for i in items if i['item_id']==original['itemId']]
        assert row['task_id']==original['taskId'] and row['turn_id']==original['turnId']
        assert json.loads(row['payload_ref'])==dict(text=original['originalText'],sourceKind='user')
    assert db.execute('PRAGMA quick_check').fetchone()[0]=='ok' and not rows('PRAGMA foreign_key_check')
print(json.dumps({'noCredentials':True,'productionCounts':counts,'originalTasks':tasks,'legacy':legacy,'turns':turns,'items':items,
    'selections':selections,'works':work,'events':events,'confirmations':confirms,'groupMessages':group_messages,'agentEvents':agent_events,
    'projectMarker':hashlib.sha256((root/'project'/'marker.txt').read_bytes()).hexdigest()},ensure_ascii=False))
