import hashlib
import json
import re
import sqlite3
from contextlib import closing
from pathlib import Path

root = Path(__file__).resolve().parent
proof = root/'proof'
db = root/'owned-selection/userData/smartdd.db'
load = lambda path: json.loads(path.read_bytes())

def sha(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream,'sha256').hexdigest()

def exactly(rows):
    rows=list(rows)
    assert len(rows)==1,len(rows)
    return rows[0]

owner = load(proof/'owned-app-result.json')
assert owner['finishedAt'] and owner['cleanup']['exit']['code']==0 and owner['cleanup']['exit']['signal'] is None
assert owner['cleanup']['exit']['pid']==owner['owned']['identity']['pid']
assert all(value=='ECONNREFUSED' for value in owner['cleanup']['ports'].values())
assert not any(Path(str(db)+ending).exists() for ending in ('-wal','-shm','-journal'))
assert db.resolve()==db and owner['owned']['dataIdentity']=={'device':db.stat().st_dev,'inode':db.stat().st_ino}
digest=sha(db)
plans={arm:load(proof/f'plan-{arm}.json') for arm in ('AA','BB')}
freeze=load(proof/'both-arms-frozen-before-acceptance.json')
acceptance=load(proof/'acceptance-AA.json')
run=acceptance['receipt']['workRunId']
with closing(sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True)) as conn:
    conn.row_factory=sqlite3.Row
    assert conn.execute('PRAGMA quick_check').fetchone()[0]=='ok'
    assert not list(conn.execute('PRAGMA foreign_key_check'))
    assert [row[0] for row in conn.execute('SELECT id FROM bot_work_runs')]==[run]
    final=exactly(conn.execute('SELECT created_at,ended_at,state FROM bot_work_runs WHERE id=?',(run,)))
    assert final['state']=='delivered'
    assert exactly(conn.execute('SELECT state FROM bot_works WHERE id=?',(plans['BB']['work'],)))['state']=='confirmed'
    assert not (proof/'acceptance-BB.json').exists()
    a=exactly(conn.execute("""SELECT t.task_id,t.run_id,t.turn_id,t.native_turn_id,t.started_at,t.ended_at,n.id AS attempt,c.binding_id,c.generation,b.native_id
       FROM bot_admissions a JOIN bot_execution_attempts n ON n.id=a.attempt_id
       JOIN agent_turns t ON t.task_id=a.task_id AND t.turn_id=a.turn_id
       JOIN capability_runs c ON c.task_id=t.task_id AND c.run_id=t.run_id
       JOIN agent_bindings b ON b.binding_id=c.binding_id AND b.task_id=t.task_id
       WHERE a.work_run_id=? AND n.node_key='author-note' AND n.member_id=? AND a.state='released' AND t.status='completed'
       AND c.driver_id='codex-app-server' AND b.native_confirmed_at IS NOT NULL""",(run,freeze['roles']['A'])))
    receipts=[(row[0],json.loads(row[1])) for row in conn.execute("""SELECT seq,payload FROM agent_events
      WHERE task_id=? AND event_type='managed_context.receipt' AND json_extract(payload,'$.runId')=?
      AND json_extract(payload,'$.turnId')=? ORDER BY seq""",(a['task_id'],a['run_id'],a['turn_id']))]
    submit_seq,submit=exactly((seq,r) for seq,r in receipts if (r['source'],r.get('action'))==('before-effect','submit-artifact'))
    payloads=[(seq,p) for seq,p in receipts if seq<submit_seq]
    current=exactly(p for _,p in payloads if p['source']=='current-read')
    original=exactly(p for _,p in payloads if p['source']=='input-read' and p['inputRef'].startswith('requirement:'))
    assert original['contextReceiptId']==submit['contextReceiptId']==current['receiptId']
    assert original['complete'] and original['mode']=='full-read' and original['bytes']==original['totalBytes']
    assert original['inputDigest']==plans['AA']['bodyDigest']
    assert current['contractDigest']==submit['contractDigest']
    assert all(p['nativeTurnId']==a['native_turn_id'] and p['bindingId']==a['binding_id'] for _,p in receipts)
    reads_before_submit=len([r for _,r in payloads if r['source'] in ('input-read','input-reuse') and r['inputRef'].startswith('requirement:')])
    assert reads_before_submit==1
    author_windows=conn.execute("""SELECT DISTINCT json_extract(payload,'$.model'),json_extract(payload,'$.windowTokens')
      FROM agent_events WHERE task_id=? AND event_type='binding.context_usage'
      AND json_extract(payload,'$.bindingId')=? AND json_extract(payload,'$.nativeId')=?
      AND created_at BETWEEN ? AND ? AND json_type(payload,'$.windowTokens') IS NOT NULL""",
      (a['task_id'],a['binding_id'],a['native_id'],a['started_at'],a['ended_at'])).fetchall()
    assert [tuple(row) for row in author_windows]==[('gpt-6.1-sol',475000)]
    quality=exactly(conn.execute("""SELECT r.id,r.attempt_id,r.verdict,r.reviewer_id,v.digest,v.content_id,v.source_turn_id
      FROM bot_review_receipts r JOIN bot_artifact_versions v ON v.id=r.target_version_id AND v.digest=r.target_digest
      WHERE r.work_run_id=? AND v.attempt_id=?""",(run,a['attempt'])))
    assert quality['verdict']=='PASS' and quality['reviewer_id']==freeze['roles']['B'] and quality['source_turn_id']==a['turn_id']
    dimensions=conn.execute("""SELECT DISTINCT json_extract(o.value,'$.key') FROM bot_operation_evidence e,json_each(e.proof_json,'$.observations') o
      WHERE e.work_run_id=? AND e.attempt_id=? AND json_extract(o.value,'$.kind')='review-observation'
      AND json_extract(o.value,'$.target.digest')=? AND json_extract(o.value,'$.status')='pass'""",
      (run,quality['attempt_id'],quality['digest'])).fetchall()
    assert len(dimensions)==2
    deliveries=list(conn.execute("SELECT seq,persisted_at FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-verified' AND authority='host'",(run,)))
    assert len(deliveries)==1
    content=exactly(f for f in (db.parent).rglob(quality['content_id']) if f.is_file() and not f.is_symlink())
    assert content.is_relative_to(db.parent) and sha(content)==quality['digest']
    markdown=content.read_text()
    assert '纸盒账单三笔一致' in markdown
    for key,num in [('A01',7),('A02',11),('A03',4)]:
        assert re.search(f'{key}\\s*[:：]\\s*{num}\\s*/\\s*{num}(?![0-9])',markdown)
    clean={'dbIntegrity':'ok','foreignKeyViolations':0,'closedAppExit':owner['cleanup']['exit'],'loopbackPortsClosed':len(owner['cleanup']['ports'])}
    report={'closedDatabaseSha256':digest,'originalFrozenPlan':plans['AA']['id'],'nextArmFrozenPlan':plans['BB']['id'],
       'quality':{'frozenRecordsPassed':3,'exactIndependentDimensionsPassed':len(dimensions),'uniqueDelivery':len(deliveries),'resultDigest':quality['digest']},
       'actualMaterialReadBeforeInitialSubmit':{'count':reads_before_submit,'bytes':original['bytes'],'firstRead':original['receiptId'],'submit':submit['receiptId']},
       'requiredFullReadsForControlArm':2,'fixedCapacityComparisonComplete':False,'otherArmAccepted':False,
       'actualNativeCapacity':{'model':'gpt-6.1-sol','windowTokens':475000},'cleanup':clean,
       'wallTimeMs':final['ended_at']-final['created_at'],'driverFailure':owner['failure']}
assert sha(db)==digest
with (proof/'closed-control-audit.json').open('x') as output:
    json.dump(report,output,ensure_ascii=False,indent=2)
    output.write('\n')
print(json.dumps(report,ensure_ascii=False))
