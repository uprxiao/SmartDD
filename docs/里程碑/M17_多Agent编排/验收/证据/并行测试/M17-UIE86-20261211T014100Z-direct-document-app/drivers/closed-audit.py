from pathlib import Path
from hashlib import sha256
import json
import sqlite3
import sys

root = Path(sys.argv[1]).resolve(strict=True)
assert root.parent == Path('/private/tmp') and root.name.startswith('willyou-a005-workflow.')
files = root / 'evidence'
qual = json.loads((files / 'qualification-result.json').read_text())
pos = json.loads((files / 'business-attempt-002/live-result.json').read_text())
neg = json.loads((files / 'review-required-result.json').read_text())
for receipt in (qual, pos, neg):
    assert receipt['cleanup']['exit']['code'] == 0
    assert receipt['cleanup']['stopped']['state'] == 'stopped'
    assert receipt['cleanup']['port'] == receipt['fixtureListener'] == 'ECONNREFUSED'
    assert receipt['build']['asarSha256'] == pos['build']['asarSha256']
    for image in receipt['screens']:
        file = Path(image['path'])
        if not file.exists():
            file = files / 'business-attempt-002' / file.name
        assert file.resolve().is_relative_to(files)
        assert sha256(file.read_bytes()).hexdigest() == image['sha256']

def step(result, name):
    return next(item['data'] for item in result['steps'] if item['name'] == name)

ordinary = step(pos, 'ordinary-reply-without-work-run')
accepted = step(pos, 'accepted-original-prepared-key')
delivered = step(pos, 'delivered-current-artifact')
rejected = step(neg, 'same-one-node-plan-rejected-by-required-review')
rule = step(neg, 'independent-review-now-required-for-generic-document')
db = root / 'runtime/userData/smartdd.db'
assert not Path(str(db)+'-wal').exists() and not Path(str(db)+'-shm').exists()
assert sha256((root/'runtime/project/original.txt').read_bytes()).hexdigest() == sha256(b'Synthetic project fixture: leave original bytes intact.\n').hexdigest()
with sqlite3.connect(f'file:{db}?mode=ro&immutable=1', uri=True) as c:
    c.row_factory = sqlite3.Row
    assert c.execute('PRAGMA integrity_check').fetchone()[0] == 'ok'
    assert not c.execute('PRAGMA foreign_key_check').fetchall()
    tables = ('bot_works','bot_work_runs','bot_execution_attempts','bot_artifact_versions','bot_operation_evidence',
              'bot_review_receipts','agent_delegations','bot_group_messages','app_secrets')
    counts = {table: c.execute('SELECT count(*) FROM '+table).fetchone()[0] for table in tables}
    assert tuple(counts.values())==(2,1,1,1,1,0,0,1,0), counts
    run = c.execute('SELECT id,work_id,state,snapshot_id,launch_receipt_id FROM bot_work_runs').fetchone()
    assert (run['id'],run['work_id'],run['state'])==(accepted['runId'],accepted['workId'],'delivered')
    plans = {x['work_id']:x for x in c.execute('SELECT * FROM bot_plan_revisions')}
    old,new=plans[accepted['workId']],plans[rejected['id']]
    assert old['state']=='sealed' and old['sealed_run_id']==run['id']
    assert new['state']=='rejected' and new['sealed_run_id'] is None
    assert new['id']==rejected['planId'] and rejected['id']!=accepted['workId']
    assert new['source_task_id']!=old['source_task_id']
    assert any(x['code']=='rule-check-required' for x in json.loads(new['diagnostics_json']))
    assert not c.execute('SELECT id FROM bot_launch_preparations WHERE work_id=?',(rejected['id'],)).fetchall()
    snapshot=json.loads(c.execute('SELECT snapshot_json FROM bot_team_execution_snapshots WHERE id=?',(run['snapshot_id'],)).fetchone()[0])
    assert snapshot['team']['ruleRevision']['id']==rule['original']
    assert c.execute('SELECT rule_revision_id FROM bot_teams').fetchone()[0]==rule['revised']
    attempt=c.execute('SELECT id,agent_task_id,agent_turn_id,state,delegation_id FROM bot_execution_attempts').fetchone()
    assert attempt['agent_task_id']==delivered['originalTask']==old['source_task_id']
    assert attempt['state']=='completed' and attempt['delegation_id'] is None
    sealed=c.execute('SELECT id,ordinal,attempt_id,digest,git_proof_json,template_json FROM bot_artifact_versions').fetchone()
    assert sealed['ordinal']==1 and sealed['attempt_id']==attempt['id']
    assert sealed['id']==delivered['artifactRef']['versionId'] and sealed['digest']==delivered['artifactRef']['digest']
    assert sealed['git_proof_json'] is None and json.loads(sealed['template_json'])['kind']=='generic'
    evidence=c.execute('SELECT id,attempt_id,origin_task_id,proof_json FROM bot_operation_evidence').fetchone()
    proof=json.loads(evidence['proof_json'])
    assert evidence['attempt_id']==attempt['id'] and evidence['origin_task_id']==attempt['agent_task_id']
    assert any(v['kind']=='validation' and v['status']=='pass' and v['target']['versionId']==sealed['id'] for v in proof['observations'])
    group=c.execute('SELECT id,work_id,source_task_id,source_turn_id,state FROM bot_group_messages').fetchone()
    assert group['work_id'] is None and group['id']==ordinary['id']
    assert group['source_task_id']==ordinary['taskId']!=attempt['agent_task_id']
    assert group['source_turn_id']==ordinary['turnId']
    events=c.execute("SELECT seq,id,kind,causation_id,payload_json FROM bot_work_events WHERE work_run_id=? ORDER BY seq",(run['id'],)).fetchall()
    registrations=[event for event in events if event['kind']=='work-delivery-verified']
    assert len(registrations)==1
    payload=json.loads(registrations[0]['payload_json'])
    assert delivered['deliveryReceipt'] in (registrations[0]['id'],registrations[0]['causation_id']) or delivered['deliveryReceipt'] in list(payload.values())
    assert len([i for i in events if i['kind']=='work-delivery-requested'])==1
    assert not c.execute("SELECT 1 FROM capability_runs WHERE ended_at IS NULL").fetchall()
    ids=(ordinary['taskId'],attempt['agent_task_id'],new['source_task_id'])
    turns=[dict(row) for row in c.execute("SELECT task_id,status,turn_id,native_turn_id FROM agent_turns WHERE task_id IN (?,?,?) ORDER BY accepted_at,turn_id",ids)]
    assert len(turns)==5 and all(x['status']=='completed' and x['native_turn_id'] for x in turns)
result = {
  'integrity':'ok','package':pos['build']['asarSha256'],'case':'M17-A005',
  'counts':counts,'originalRule':rule['original'],'currentRule':rule['revised'],
  'delivered':{'workId':accepted['workId'],'workRun':run['id'],'attempt':attempt['id'],'logicalTask':attempt['agent_task_id'],
               'deliveryReceipt':delivered['deliveryReceipt'],'contentDigest':sealed['digest'],'validationReceipt':evidence['id']},
  'blocked':rejected,'ordinary':dict(group),'actualTurns':turns,
  'normalExitAndListenerClosed':[x['cleanup']['exit']['pid'] for x in (qual,pos,neg)],
  'originalProjectFileEqual': True,'providerBoundary':'Local synthetic responses, actual packaged App and physical Claude 2.1.334'
}
(files / 'closed-workflow.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print('A005 closed DB:',counts,'original turns:',len(turns))
