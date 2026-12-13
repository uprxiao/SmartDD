import hashlib,json,sqlite3
from pathlib import Path
r=Path(__file__).resolve().parent
assert r==Path('/private/tmp/willyou-a040-visible-review.0wQdAwTP')
e=r/'evidence'
s=json.loads((e/'app-seed-before.json').read_text())
db=r/'userData'/'smartdd.db'
assert db.resolve()==db
assert not any(db.parent.glob('smartdd.db-*'))
with sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True) as c:
    c.row_factory=sqlite3.Row
    def rows(table):return [dict(row) for row in c.execute('SELECT * FROM '+table+' ORDER BY rowid')]
    def count(table):return c.execute('SELECT count(*) FROM '+table).fetchone()[0]
    assert c.execute('PRAGMA quick_check').fetchone()[0]=='ok'
    assert not c.execute('PRAGMA foreign_key_check').fetchall()
    ts=('ai_providers','app_secrets','bot_native_profile_probes','bot_group_messages','bot_actual_results')
    empty={k:count(k) for k in ts}
    assert not any(empty.values())
    assert c.execute('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').fetchone()[0]==0
    exact=('bot_artifact_versions','bot_artifacts','bot_review_receipts','bot_operation_evidence','bot_execution_attempts',
           'bot_handoffs','bot_plan_nodes','bot_plan_revisions','bot_works','agent_tasks','agent_turns','agent_items','agent_requests','capability_runs')
    vals={k:rows(k) for k in exact}
    events=rows('bot_work_events')
    runs=rows('bot_work_runs')
    decisions=rows('bot_work_decisions')
    files={}
    for v in s['versions']:
        p=Path(v['path'])
        assert p.resolve()==p and p.is_relative_to(r/'userData'/'bot-work-content') and p.is_file()
        stat=p.stat()
        data=p.read_bytes()
        assert hashlib.sha256(data).hexdigest()==v['digest']
        files[v['ref']['versionId']]={'sha256':v['digest'],'device':stat.st_dev,'inode':stat.st_ino,'size':stat.st_size}
print(json.dumps({'empty':empty,'exact':vals,'files':files,'events':events,'runs':runs,'decisions':decisions},ensure_ascii=False))
