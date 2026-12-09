from pathlib import Path
import json, sqlite3, hashlib, urllib.parse, sys
r=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip()).resolve()
p=r/'DEV32-real-group-bridge/isolated-app-data/smartdd.db'
assert p.resolve()==p and p.is_file() and r.name.startswith('willyou-bot-development.')
w='f33bc6ee-dd21-4e10-b162-05d0029f281d'; run='52cc3e3a-0c52-4456-b0a5-43d2b2bff15f'
uri=p.as_uri()+'?mode=ro'
if not Path(str(p)+'-wal').exists() and not Path(str(p)+'-shm').exists():
 assert len(sys.argv)>1 and sys.argv[1]=='closed', 'immutable only after independently observed shutdown'
 uri+='&immutable=1'
c=sqlite3.connect(uri,uri=True,timeout=5); c.row_factory=sqlite3.Row
c.execute('BEGIN')
def query(sql,*args): return [dict(row) for row in c.execute(sql,args)]
def single(sql,*args):
 rows=query(sql,*args); assert len(rows)==1,(sql,len(rows)); return rows[0]
def sha(x): return hashlib.sha256(x).hexdigest()
orig=single('SELECT id,project_id,team_id,current_revision_id,confirmation_id,state FROM bot_works WHERE id=?',w)
assert orig['current_revision_id']=='5598a63e-2e5b-466a-8bd6-d0b8006b06d8' and orig['confirmation_id']=='36ea914c-22b4-414b-a2a9-d1864e5b6d9a' and orig['state']=='accepted'
owner=sha(json.dumps({'kind':'work','id':w,'projectId':orig['project_id']},sort_keys=True,separators=(',',':')).encode())
rs=single('SELECT id,state,version,snapshot_id,current_plan_revision_id,current_plan_digest,ended_at FROM bot_work_runs WHERE work_id=?',w)
assert rs['id']==run
providers=query('SELECT id,endpoints FROM ai_providers')
assert len(providers)==1
for provider in providers:
 endpoints=json.loads(provider.pop('endpoints'))
 assert endpoints=={'anthropic':'http://127.0.0.1:55440'},'Only known isolated loopback provider allowed'
artifacts=query('SELECT a.id,a.node_key,a.output_key,v.id AS version_id,v.source_task_id,v.digest,v.content_ref_json FROM bot_artifacts a JOIN bot_artifact_versions v ON a.id=v.artifact_id WHERE a.work_run_id=? ORDER BY a.rowid,v.ordinal',run)
for a in artifacts:
 ref=json.loads(a.pop('content_ref_json')); f=p.parent/'bot-work-content'/'objects'/owner/ref['id']
 assert f.resolve()==f and f.is_file()
 b=f.read_bytes(); assert sha(b)==a['digest']==ref['digest'] and len(b)==ref['bytes']
 a['verifiedFileDigest']=sha(b);a['verifiedBytes']=len(b)
actors=query('SELECT id,task_id,instance_id,instance_revision_id,phase,work_run_id,node_key,state FROM bot_work_actor_bindings WHERE work_id=? ORDER BY rowid',w)
assert [a['task_id'] for a in actors]==['7baed907-70b6-46cf-81ae-ccf268fc7c4c','fdd0a89e-4805-4de0-8860-34ae71d67c58','e0e3105d-dcc5-4ba1-83be-d1fff44d4985']
turns=query('SELECT t.task_id,t.turn_id,t.run_id,t.native_turn_id,t.source_kind,t.status,t.error_code,t.ended_at FROM agent_turns t JOIN bot_work_actor_bindings a ON a.task_id=t.task_id WHERE a.work_id=? ORDER BY t.rowid',w)
runs=query('SELECT c.task_id,c.run_id,c.binding_id,c.generation,c.state,c.pid,c.process_started_at,c.error_code,c.ended_at FROM capability_runs c JOIN bot_work_actor_bindings a ON a.task_id=c.task_id WHERE a.work_id=? ORDER BY c.rowid',w)
admissions=query('SELECT id,task_id,turn_id,run_id,member_id,state,reason,resource_proof_digest,drain_proof_digest,drain_proof_json FROM bot_admissions WHERE work_id=? ORDER BY sequence',w)
for a in admissions:
 raw=a.pop('drain_proof_json')
 a['drain']=json.loads(raw) if raw else None
 if a['drain'] is not None: assert sha(json.dumps(a['drain'],ensure_ascii=False,sort_keys=True,separators=(',',':')).encode())==a['drain_proof_digest']
attempts=query('SELECT id,node_key,member_id,agent_task_id,agent_run_id,agent_turn_id,delegation_id,agent_attempt_id,state,settled_at,contract_digest FROM bot_execution_attempts WHERE work_id=? ORDER BY rowid',w)
budgets=query('SELECT id,task_id,turn_id,state,issued_at,settled_at,usage_digest FROM bot_budget_operations WHERE work_id=? ORDER BY rowid',w)
events=query("SELECT seq,id,kind,authority,causation_id FROM bot_work_events WHERE work_id=? AND kind IN ('work-waits-explicit-continue','work-delivery-verified') ORDER BY seq",w)
proofs=query("SELECT id,attempt_id,origin_task_id,original_operation_id,proof_digest FROM bot_operation_evidence WHERE work_run_id=? ORDER BY rowid",run)
review=query('SELECT id,attempt_id,target_version_id,report_version_id,verdict FROM bot_review_receipts WHERE work_run_id=?',run)
plans=query('SELECT id,ordinal,state,plan_digest,source_task_id,source_turn_id FROM bot_plan_revisions WHERE work_id=? ORDER BY ordinal',w)
nodes=query('SELECT node_key,state,version,contract_digest FROM bot_plan_nodes WHERE work_run_id=? AND plan_revision_id=? ORDER BY node_key',run,rs['current_plan_revision_id'])
decisions=query("SELECT id,json_extract(receipt_json,'$.version') AS version,action FROM bot_work_decisions WHERE work_run_id=?",run)
counts={n:single('SELECT count(*) AS n FROM '+n)['n'] for n in ('tasks','agent_turns','capability_runs','bot_execution_attempts','bot_admissions','bot_budget_operations','bot_work_runs','bot_native_profile_probes','bot_work_decisions')}
c.rollback();c.close()
print(json.dumps({'work':orig,'run':rs,'providers':providers,'actors':actors,'turns':turns,'runs':runs,'admissions':admissions,'attempts':attempts,'budgets':budgets,'events':events,'proofs':proofs,'review':review,'artifacts':artifacts,'plans':plans,'counts':counts,'nodes':nodes,'decisions':decisions},ensure_ascii=False))
