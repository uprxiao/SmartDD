from hashlib import sha256
from pathlib import Path
import json
import re
import sqlite3
import subprocess
import sys
import tempfile
import shutil

root=Path(sys.argv[1]).resolve()
assert root.parent == Path('/private/tmp') and re.fullmatch(r'willyou-a005-native-[A-Za-z0-9]+',root.name)
r=json.loads((root/'result.json').read_text())
exit_code=int((root/'host.exit').read_text())
if 'hostPid' in r:
    pid=subprocess.run(['/bin/ps','-p',str(r['hostPid']),'-o','pid='],capture_output=True)
    assert pid.returncode==1 and not pid.stdout and not pid.stderr
else:
    raise AssertionError('missing exact host identity')
db=root/'userData'/'will-qualification.sqlite'
assert db.is_file() and db.resolve()==db
files=[db,*[v for v in [db.with_suffix('.sqlite-wal'),db.with_suffix('.sqlite-shm')] if v.exists()]]
manager=subprocess.run(['/usr/sbin/lsof','-F','p','--',*map(str,files)],capture_output=True,timeout=8)
assert manager.returncode in (0,1) and not manager.stdout and not manager.stderr
before={p.name:sha256(p.read_bytes()).hexdigest() for p in files}
queries={
    'qualification': 'SELECT request_id,profile_id,model,effort,host_contract,state,evidence_digest FROM bot_native_profile_probes',
    'works': 'SELECT id,state,entry_kind,current_revision_id,confirmation_id FROM bot_works',
    'plans': 'SELECT id,state,plan_digest,source_task_id,source_turn_id FROM bot_plan_revisions ORDER BY ordinal',
    'launches': 'SELECT id,client_request_id,state,receipt_id,work_run_id FROM bot_launch_preparations ORDER BY prepared_at',
    'runs': 'SELECT id,work_id,state,current_plan_revision_id,current_plan_digest,launch_receipt_id,ended_at FROM bot_work_runs',
    'attempts': 'SELECT id,work_run_id,node_key,member_id,source_task_id,state,settled_at FROM bot_execution_attempts',
    'artifacts': 'SELECT a.id,a.current_version_id,v.digest,v.author_id,v.source_task_id,v.git_proof_json IS NULL AS no_git FROM bot_artifacts a JOIN bot_artifact_versions v ON a.current_version_id=v.id',
    'reviewReceipts': 'SELECT id,work_run_id,verdict FROM bot_review_receipts',
    'budget': 'SELECT id,state,task_id,issued_at,settled_at FROM bot_budget_operations ORDER BY created_at',
    'admissions': 'SELECT id,state,work_run_id,task_id,turn_id,drain_proof_digest,released_at FROM bot_admissions ORDER BY sequence',
    'evidence': 'SELECT id,attempt_id,original_operation_id,proof_digest FROM bot_operation_evidence',
    'turns': 'SELECT turn_id,task_id,native_turn_id,source_kind,status FROM agent_turns ORDER BY rowid',
    'businessEvents': """SELECT kind,COUNT(*) AS observed FROM bot_work_events GROUP BY kind ORDER BY kind""",
}
with tempfile.TemporaryDirectory(dir=root,prefix='audit-') as private:
    copy=Path(private)/db.name
    for p in files:
        if p==db or p.name.endswith('-wal'):
            shutil.copyfile(p,copy.parent/p.name)
    with sqlite3.connect(copy) as conn:
        conn.execute('PRAGMA query_only=1')
        assert conn.execute('PRAGMA quick_check').fetchone()==('ok',)
        assert not conn.execute('PRAGMA foreign_key_check').fetchall()
        conn.row_factory=sqlite3.Row
        values={k:[dict(row) for row in conn.execute(query)] for k,query in queries.items()}
        counts={name:conn.execute('SELECT COUNT(*) FROM '+name).fetchone()[0] for name in
                ('ai_providers','app_secrets','agent_delegations','bot_group_messages','projects','bot_instances')}
assert before=={p.name:sha256(p.read_bytes()).hexdigest() for p in files}
status=r.get('current')
if status:
    proof=values['qualification']
    assert len(proof)==1
    row=proof[0]
    assert r['requestId']==row['request_id']==status['requestId']
    assert r['profileId']==row['profile_id'] and r['hostContract']==row['host_contract']
    assert row['state']==status['state'] and row['evidence_digest']==status['proofDigest']
    assert (row['model'],row['effort'])==('claude-opus-5-5','high')
walk=root/'dev116-work-witness'
chain=[]
for path in sorted(walk.glob('*.json')):
    item=json.loads(path.read_text())
    payload=item['payload']
    canon=json.dumps(payload,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()
    assert sha256(canon).hexdigest()==item['digest']
    assert payload['sequence']==len(chain)+1
    assert payload['previousDigest']==(chain[-1]['digest'] if chain else None)
    chain.append({'sequence':payload['sequence'],'digest':item['digest'],'kind':payload['kind']})
work=r.get('work')
if work and not r.get('setupFailure'):
    assert exit_code==0
    assert len(values['works'])==len(values['runs'])==len(values['attempts'])==len(values['artifacts'])==1
    assert values['works'][0]['id']==work['workId'] and values['runs'][0]['id']==work['workRunId']
    assert values['runs'][0]['state']=='delivered' and values['runs'][0]['ended_at']
    assert values['attempts'][0]['state']=='completed' and values['attempts'][0]['member_id']==work['memberId']
    assert values['artifacts'][0]['digest']==work['artifact']['digest'] and values['artifacts'][0]['no_git']
    assert {a['state'] for a in values['admissions']}=={'released'}
    assert {b['state'] for b in values['budget']}=={'settled'}
    assert {t['status'] for t in values['turns']}=={'completed'}
    assert not values['reviewReceipts'] and counts['agent_delegations']==0
out={'hostPid':r['hostPid'],'hostAbsent':True,'originalFileDigests':before,'originalHolderAbsent':True,
     'hostExit':exit_code,'quickCheck':'ok','foreignKeyViolations':0,'observed':values,'counts':counts,
     'witnessEntries':len(chain),'witnessChainEnd':chain[-1] if chain else None,
     'qualified':status is not None and status['state']=='verified','actualDelivered':bool(work and not r.get('setupFailure')),
     'settledPriorFlowNoReplay':True}
(root/'closed-work-audit.json').write_text(json.dumps(out,indent=2,ensure_ascii=False)+'\n')
print(json.dumps({k:out[k] for k in ['hostPid','hostExit','qualified','actualDelivered','witnessEntries','counts']},ensure_ascii=False))
