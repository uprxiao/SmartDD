import hashlib
import json
import sqlite3
import subprocess
from pathlib import Path

root = Path(__file__).resolve().parent
assert root == Path('/private/tmp/willyou-a002-group-drafts.wXjuTH9L')
database = root / 'userData' / 'smartdd.db'
assert database.resolve() == database
assert not database.with_name('smartdd.db-wal').exists()
assert not database.with_name('smartdd.db-shm').exists()
project = root / 'project'
assert project.resolve() == project and (project / '.git').resolve() == project / '.git'
def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()
def git(*args):
    env = {'PATH':'/usr/bin:/bin', 'HOME':str(root/'home'), 'GIT_CONFIG_NOSYSTEM':'1',
           'GIT_CONFIG_GLOBAL':'/dev/null', 'GIT_OPTIONAL_LOCKS':'0'}
    return subprocess.check_output(['/usr/bin/git','-C',str(project),*args],env=env,text=True).strip()
git_state = {'head':git('rev-parse','HEAD'),'branch':git('branch','--show-current'),
             'index':sha(project/'.git'/'index'),'marker':sha(project/'marker.txt'),
             'status':git('status','--porcelain=v1','--untracked-files=all'),
             'remotes':git('remote'),'commitCount':int(git('rev-list','--count','--all'))}
assert git_state['status']=='' and git_state['remotes']=='' and git_state['commitCount']==1
with sqlite3.connect(database.as_uri()+'?mode=ro&immutable=1',uri=True) as db:
    db.row_factory = sqlite3.Row
    def rows(s):
        return [dict(r) for r in db.execute(s)]
    protected = ('app_secrets','tasks','agent_tasks','agent_turns','agent_items','agent_requests',
      'agent_delegations','agent_delegation_attempts','capability_runs','bot_work_runs','bot_execution_attempts','bot_launch_preparations',
      'bot_plan_revisions','bot_plan_nodes','bot_plan_heads','bot_work_actor_bindings','bot_work_confirmations','bot_admissions','bot_team_execution_snapshots',
      'bot_native_profile_probes','bot_group_messages')
    profiles=rows('SELECT id,runner FROM ai_profiles ORDER BY id')
    providers=rows('SELECT id,endpoints,secret_ref,key_hint FROM ai_providers ORDER BY id')
    assert len(profiles)==len(providers)==1 and profiles[0]['runner']=='claude'
    assert providers[0]['secret_ref'] is None and providers[0]['key_hint'] is None
    assert json.loads(providers[0]['endpoints'])=={'anthropic':'http://127.0.0.1:1'}
    counts = {t:db.execute('SELECT count(*) FROM '+t).fetchone()[0] for t in protected}
    assert not any(counts.values())
    works = rows('SELECT id,project_id,team_id,entry_kind,origin_id,source_task_id,directory_id,state,current_revision_id,confirmation_id FROM bot_works ORDER BY id')
    revisions = rows('SELECT * FROM bot_requirement_revisions ORDER BY id')
    events = rows('SELECT id,work_id,work_run_id,kind,authority,causation_id,payload_json FROM bot_work_events ORDER BY seq')
    assert db.execute('PRAGMA quick_check').fetchone()[0]=='ok' and not rows('PRAGMA foreign_key_check')
print(json.dumps({'protected':counts,'profiles':profiles,'providers':providers,'works':works,'revisions':revisions,'events':events,'git':git_state},ensure_ascii=False))
