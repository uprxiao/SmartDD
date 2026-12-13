from pathlib import Path
import hashlib
import json
import sqlite3

root=Path(__file__).resolve().parent
path=root/'userData'/'smartdd.db'
assert path.resolve()==path and not Path(str(path)+'-wal').exists() and not Path(str(path)+'-shm').exists()
fixture=json.loads((root/'evidence'/'seed.json').read_text())
with sqlite3.connect(path.as_uri()+'?mode=ro&immutable=1',uri=True) as db:
    db.row_factory=sqlite3.Row
    def count(table):return db.execute('SELECT count(*) FROM '+table).fetchone()[0]
    def rows(sql,args=()):return [dict(r) for r in db.execute(sql,args)]
    assert count('app_secrets')==0
    assert db.execute('SELECT count(*) FROM ai_providers WHERE secret_ref IS NOT NULL OR key_hint IS NOT NULL').fetchone()[0]==0
    assert count('ai_providers')==1 and count('ai_profiles')==1 and count('ai_run_configs')==1
    bound,=rows('SELECT profile_id,provider_id,tool_id,source,logged_out FROM ai_run_configs')
    assert (bound['profile_id'],bound['provider_id'],bound['tool_id'],bound['source'],bound['logged_out'])==(
      fixture['profileId'],fixture['providerId'],fixture['toolId'],'provider',0)
    probe_tables=('bot_work_runs','agent_tasks','agent_turns','capability_runs','agent_delegations',
                  'bot_execution_attempts','bot_launch_preparations','bot_plan_revisions','bot_native_profile_probes')
    counts={table:count(table) for table in probe_tables}
    assert sum(counts.values())==0
    assert db.execute('PRAGMA quick_check').fetchone()[0]=='ok' and not rows('PRAGMA foreign_key_check')
    projects=rows('SELECT id,name FROM projects ORDER BY id')
    dirs=rows('SELECT id,project_id,path FROM project_dirs ORDER BY id')
    templates=rows("SELECT id FROM bot_templates WHERE json_extract(origin_json,'$.kind')='local' ORDER BY id")
    work=rows('SELECT id,project_id,team_id,directory_id,state,current_revision_id,confirmation_id FROM bot_works ORDER BY id')
    teams=rows('SELECT id,project_id,lead_instance_id,group_id,rule_revision_id FROM bot_teams ORDER BY id')
    members=rows('SELECT id,team_id,template_id,current_revision_id FROM bot_instances ORDER BY id')
    confirmations=rows('SELECT id,work_id,requirement_revision_id,requirement_digest,actor_ref FROM bot_work_confirmations ORDER BY id')
    events=rows('SELECT id,work_id,work_run_id,kind,authority,causation_id FROM bot_work_events ORDER BY seq')
print(json.dumps({'productionCounts':counts,'zeroCredentials':True,'boundFixtureIdentity':bound,
                  'projectCount':len(projects),'projects':projects,'registeredDirectories':dirs,'templateIds':templates,
                  'work':work,'teams':teams,'members':members,'confirmations':confirmations,'events':events,
                  'projectMarkerSha256':hashlib.sha256((root/'project'/'marker.txt').read_bytes()).hexdigest()},ensure_ascii=False))
