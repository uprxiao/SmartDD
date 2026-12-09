from pathlib import Path
import hashlib,json,sqlite3,sys,collections
r=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip())
data=r/'DEV32-real-group-bridge/isolated-app-data';dbpath=data/'smartdd.db'
report=json.loads((r/'DEV33a-real-document-continue/result.json').read_text())
assert [s['state'] for s in report['steps']]==['observed-pass']*5+['observed-fail']
assert report['externalSyntheticBridge']['fixture']['proxyClosed'] and report['exits'][0]['exit'] is None
cleanup=json.loads((r/'DEV33a-real-app-continue-run/orphan-cleanup.json').read_text());assert cleanup['stopped']
w='f33bc6ee-dd21-4e10-b162-05d0029f281d';run='52cc3e3a-0c52-4456-b0a5-43d2b2bff15f'
lead='7baed907-70b6-46cf-81ae-ccf268fc7c4c';author='fdd0a89e-4805-4de0-8860-34ae71d67c58';reviewer='e0e3105d-dcc5-4ba1-83be-d1fff44d4985'
sha=lambda x:hashlib.sha256(x).hexdigest();canon=lambda x:sha(json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode())
db=sqlite3.connect('file:'+str(dbpath)+'?mode=ro',uri=True);db.row_factory=sqlite3.Row;db.execute('BEGIN')
def rows(q,args=()):return [dict(x) for x in db.execute(q,args)]
def one(q,args=()):
 a=rows(q,args);assert len(a)==1,(q,len(a));return a[0]
work=one('SELECT project_id,team_id,current_revision_id,confirmation_id,state FROM bot_works WHERE id=?',(w,))
assert work['current_revision_id']=='5598a63e-2e5b-466a-8bd6-d0b8006b06d8' and work['confirmation_id']=='36ea914c-22b4-414b-a2a9-d1864e5b6d9a' and work['state']=='accepted'
plans=rows('SELECT id,ordinal,state,diagnostics_json,source_actor_id,source_task_id,source_run_id,source_turn_id,original_json,document_json,plan_digest FROM bot_plan_revisions WHERE work_id=? ORDER BY ordinal',(w,))
assert [p['state'] for p in plans]==['rejected','rejected','sealed']
assert all(p['source_task_id']==lead and p['source_turn_id']=='40194758-7ba1-4245-85be-75ade4edb0d1' for p in plans)
def plan_view(p):
 doc=json.loads(p['original_json'])
 return {**{k:p[k] for k in ('id','ordinal','state','source_actor_id','source_task_id','source_run_id','source_turn_id','plan_digest')},
    'diagnostics':json.loads(p['diagnostics_json']),'originalKeys':list(doc),'taskLiteralChecks':[{'id':t['id'],'owner':t['ownerInstanceId'],'validation':t['validation'],'methods':t['methods']} for t in doc['entries'] if t['kind']=='task']}
pv=[plan_view(p) for p in plans]
assert all(x['taskLiteralChecks'][0]['validation'][0]['documentCheck']['text']=='库存差额：-3 件' for x in pv)
assert len(pv[0]['diagnostics'])==1 and len(pv[1]['diagnostics'])==4 and not pv[2]['diagnostics']
native=one('SELECT id,state,snapshot_id,current_plan_revision_id,version FROM bot_work_runs WHERE work_id=?',(w,));assert native['id']==run and native['current_plan_revision_id']==plans[-1]['id']
launch=one('SELECT id,client_request_id,receipt_id,state,work_run_id,checks_json,expected_config_digest FROM bot_launch_preparations WHERE work_id=?',(w,))
assert launch['state']=='accepted' and launch['work_run_id']==run
checks=json.loads(launch.pop('checks_json'));assert len(checks)==10 and all(c['state'] in ('verified','not-required') for c in checks)
actors=rows('SELECT id,task_id,instance_id,instance_revision_id,phase,node_key,state FROM bot_work_actor_bindings WHERE work_id=? ORDER BY rowid',(w,))
assert [x['task_id'] for x in actors]==[lead,author,reviewer];assert actors[0]['id']==plans[-1]['source_actor_id']
paths=rows('SELECT id,cwd,dir_id FROM tasks WHERE id IN (?,?,?)',(lead,author,reviewer));assert len(set(x['cwd'] for x in paths))==3
for path in paths:
 p=Path(path['cwd']);assert p.is_relative_to(data) and p.is_dir() and p.resolve()==p and p.stat().st_mode&0o077==0 and path['dir_id'] is None
turns=rows('SELECT a.task_id,a.node_key,t.turn_id,t.status,t.source_kind,t.run_id,t.native_turn_id,t.error_code,t.ended_at FROM bot_work_actor_bindings a JOIN agent_turns t ON t.task_id=a.task_id WHERE a.work_id=? ORDER BY t.rowid',(w,))
assert [x['status'] for x in turns]==['failed','completed','completed','completed','completed','started']
bindings=rows('SELECT b.task_id,b.binding_id,b.native_id,b.continuation_hash,r.run_id,r.generation,r.state FROM agent_bindings b LEFT JOIN capability_runs r ON r.binding_id=b.binding_id WHERE b.task_id IN (?,?,?) ORDER BY b.task_id,b.created_at,r.generation',(lead,author,reviewer))
leadBindings=[x for x in bindings if x['task_id']==lead];assert len(leadBindings)==3 and leadBindings[0]['native_id']!=leadBindings[1]['native_id']==leadBindings[2]['native_id'] and [x['generation'] for x in leadBindings]==[1,1,2]
a=rows('SELECT id,task_id,turn_id,member_id,state,reason,run_id,resource_proof_digest,drain_proof_digest FROM bot_admissions WHERE work_id=? ORDER BY sequence',(w,));assert len(a)==6 and all(x['state']=='released' for x in a[:-1]) and a[-1]['state']=='claimed'
attempts=rows('SELECT id,node_key,member_id,agent_task_id,agent_turn_id,agent_run_id,delegation_id,agent_attempt_id,state,settled_at,contract_digest FROM bot_execution_attempts WHERE work_id=? ORDER BY rowid',(w,))
assert [x['state'] for x in attempts]==['completed','active'] and [x['agent_task_id'] for x in attempts]==[author,reviewer]
budgets=rows('SELECT id,task_id,turn_id,state,issued_at,settled_at,usage_json,usage_digest FROM bot_budget_operations WHERE work_id=? ORDER BY rowid',(w,))
for b in budgets:
 u=b.pop('usage_json');b['usage']=json.loads(u) if u else None
 if b['usage']:assert canon(b['usage'])==b['usage_digest']
readings=rows("SELECT task_id,seq,json_extract(payload,'$.source') AS source,json_extract(payload,'$.action') AS action,json_extract(payload,'$.turnId') AS turnId,json_extract(payload,'$.nativeSessionId') AS session,json_extract(payload,'$.generation') AS generation,json_extract(payload,'$.inputRef') AS inputRef,json_extract(payload,'$.inputDigest') AS inputDigest,json_extract(payload,'$.complete') AS complete,json_extract(payload,'$.mode') AS mode,json_extract(payload,'$.contextReceiptId') AS contextReceiptId FROM agent_events WHERE task_id IN (?,?,?) AND event_type='managed_context.receipt' ORDER BY task_id,seq",(lead,author,reviewer))
assert any(x['task_id']==author and x['source']=='input-read' and x['complete']==1 and ':SKILL.md' in (x['inputRef'] or '') for x in readings)
assert any(x['task_id']==author and x['source']=='input-read' and x['complete']==1 and ':CHECKS.md' in (x['inputRef'] or '') for x in readings)
owner=canon({'kind':'work','id':w,'projectId':work['project_id']})
artifacts=rows('SELECT a.id AS artifactId,a.node_key,a.output_key,v.id AS versionId,v.author_id,v.source_task_id,v.source_run_id,v.source_turn_id,v.digest,v.content_id,v.content_ref_json,v.git_proof_json FROM bot_artifacts a JOIN bot_artifact_versions v ON v.id=a.current_version_id WHERE a.work_run_id=? ORDER BY a.rowid',(run,))
assert len(artifacts)==2
for art in artifacts:
 ref=json.loads(art.pop('content_ref_json'));p=data/'bot-work-content'/'objects'/owner/ref['id'];actual=p.read_bytes()
 assert sha(actual)==ref['digest'] and len(actual)==ref['bytes'] and ref['digest']==art['digest']
 assert art['git_proof_json'] is None
 body=actual.decode('utf8');literal='库存差额：-3 件' if art['source_task_id']==author else '合成库存核对卡原版本'
 assert literal in body
 art['sourceBytes']=len(actual);art['exactLiteralPresent']=literal;art['verifiedContentSha256']=sha(actual)
registered=rows('SELECT id,attempt_id,origin_task_id,origin_run_id,origin_turn_id,original_operation_id,operation_ref,proof_json,proof_digest FROM bot_operation_evidence WHERE work_run_id=? ORDER BY rowid',(run,))
assert len(registered)==1 and registered[0]['origin_task_id']==author
for v in registered:
 v['proof']=json.loads(v.pop('proof_json'));assert canon(v['proof'])==v['proof_digest']
assert any(x['status']=='pass' for x in registered[0]['proof']['observations'])
checksExecuted=rows("SELECT id,causation_id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind='document-validation-executed' ORDER BY seq",(run,))
assert len(checksExecuted)==2
for v in checksExecuted:v['payload']=json.loads(v.pop('payload_json'))
reviewCount=one('SELECT count(*) AS n FROM bot_review_receipts WHERE work_run_id=?',(run,))['n'];assert reviewCount==0
delivery=one("SELECT count(*) AS n FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-verified'",(run,))['n'];assert delivery==0
def summarize_failures(task):
 result=[]
 for x in rows("SELECT turn_id,payload_ref FROM agent_items WHERE task_id=? AND type='tool_call' AND terminal_state='failed' ORDER BY ordinal",(task,)):
  p=json.loads(x['payload_ref'])
  name=str(p.get('name','')).split('__')[-1]
  try:err=json.loads(p.get('output','{}')).get('error',{})
  except Exception:err={}
  result.append({'turnId':x['turn_id'],'name':name,'error':err.get('message'),'effectState':err.get('effectState'),'suppliedContractDigest':p.get('input',{}).get('contractDigest') if name=='wy_work_prepare_attempt' else None})
 return result
failures={'lead':summarize_failures(lead),'reviewer':summarize_failures(reviewer)}
assert any(x['name']=='wy_work_prepare_attempt' and x['effectState']=='not-started' for x in failures['lead'])
assert any('尚未实际读取' in (x['error'] or '') for x in failures['reviewer'])
traffic=report['externalSyntheticBridge']['traffic']
summary={}
for st in sorted(set(x['stage'] for x in traffic)):
 xs=[x for x in traffic if x['stage']==st];summary[st]={'total':len(xs),'statusCounts':dict(collections.Counter(str(x['status']) for x in xs)),'completeSSE':sum(x.get('response',{}).get('messageStop') is True and x.get('response',{}).get('complete') is True for x in xs),'withoutVerifiedMessageStop':sum(x.get('response',{}).get('sse') is True and not x.get('response',{}).get('messageStop') for x in xs)}
assert len(traffic)==113
db.rollback();db.close()
out={'scope':'only known synthetic DEV33 Work and its exact actual actors; read-only SQLite transaction and own artifact bytes; no private DB/native raw logs or credentials','workId':w,'work':work,'run':native,'launch':launch,'launchChecks':checks,'plans':pv,'actors':actors,'privatePaths':paths,'turns':turns,'nativeBindings':bindings,'admissions':a,'attempts':attempts,'budgets':budgets,'readingReceipts':readings,'artifacts':artifacts,'registeredEvidence':registered,'documentValidationExecuted':checksExecuted,'reviewReceiptCount':reviewCount,'deliveryCount':delivery,'actualToolFailures':failures,'transportSummary':summary,'driverExit':report['exits'],'cleanupPhysicalOnly':cleanup['stopped'],'interpretation':'Original Work/lead Task/actor kept; old cross-build failed prep nativeId is different. New explicit preparation/accepted/notification retain the same new binding/native ID, including generation 2. Original writer complete and released. Original reviewer incomplete, active/claimed ledger retained at abnormal test-driver exit. No review PASS or delivery. Actual quit requested during an active task without native confirmed dialog evidence: timeout not proof of product normal-shutdown defect; physical cleanup separate, startup recovery still required.'}
p=r/'DEV33a-real-app-continue-run/actual-work-audit.json';p.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print('readonly audit',sha(p.read_bytes()),len(readings),'managed read receipts',summary)
