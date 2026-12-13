from pathlib import Path
import sqlite3,hashlib,json
p=Path(__file__).resolve().parent
assert str(p)=='/private/tmp/willyou-current-read-authority._ajn2vvz'
f=Path('/private/tmp/willyou-a73-shared-path.l6ymtr50/runtime.LnbU63/userData/smartdd.db')
sha=lambda b:hashlib.sha256(b).hexdigest()
read=lambda x:json.loads(x.read_bytes())
h=sha(f.read_bytes())
assert f.resolve()==f and f.stat().st_ino==123125802 and h=='30e7457a50c4003ca61d93e77e46701fe36ed0d5132d91e669da19bd23a4f9db'
assert not any(Path(str(f)+k).exists() for k in ['-wal','-shm'])
cold=read(p/'cold.json')
work=cold['work'];run=cold['workRun']
db=sqlite3.connect(f.as_uri()+'?mode=ro&immutable=1',uri=True)
db.row_factory=sqlite3.Row
def rows(sql,*args):return [dict(r) for r in db.execute(sql,args)]
assert db.execute('pragma quick_check').fetchone()[0]=='ok'
assert not rows('pragma foreign_key_check') and not rows('select 1 from capability_runs where ended_at is null')
assert not rows("select 1 from bot_admissions where state<>'released'")
assert not rows("select 1 from agent_turns where status in ('started','accepted','dispatching','unknown')")
attempts=rows('select node_key,id,state,agent_task_id,agent_run_id,agent_turn_id from bot_execution_attempts where work_run_id=? order by created_at',run)
assert [(a['node_key'],a['state']) for a in attempts]==[(k,'completed') for k in ('first','review-first','integrate-first')]
i=attempts[-1]
request,=rows("""select item_id,payload_ref,terminal_state,updated_at from agent_items where task_id=? and run_id=? and turn_id=? and type='tool_call' and json_extract(payload_ref,'$.name') like '%/wy_work_integrate_git'""",i['agent_task_id'],i['agent_run_id'],i['agent_turn_id'])
raw=request.pop('payload_ref');x=json.loads(raw)
assert x['input']==dict(attemptId=i['id'],clientRequestId=i['id']+':integrate-git:v1')
assert x['nativeReceipt']['complete'] and x['nativeReceipt']['status']==request['terminal_state']=='failed'
error=json.loads(x['output']['content'][0]['text'])['error']
assert error['layer']=='bridge' and error['effectState']=='not-started' and error['attemptCount']==0 and error['code']=='INVALID_INPUT'
assert not rows("select 1 from bot_work_events where work_run_id=? and kind in ('git-integration-applied','git-integration-intent','work-delivery-verified')",run)
nodes=rows('select node_key,state from bot_plan_nodes where work_run_id=? order by node_key',run)
assert {r['node_key']:r['state'] for r in nodes}==dict(first='complete',second='pending',**{'integrate-first':'blocked','integrate-second':'pending','review-first':'complete','review-second':'pending'})
gates=rows("""select seq,kind,json_extract(payload_json,'$.status') status from bot_work_events where work_run_id=? and kind in ('software-verification-finished','node-gate-observed') order by seq""",run)
proof=dict(dbSha256=h,work=work,workRun=run,attempts=attempts,finalNodes=nodes,scope='first integration was not issued',gitApplied=0,gitIntent=0,delivery=0,
 request={**request,'rawSha256':sha(raw.encode()),'input':x['input'],'receipt':x['nativeReceipt'],'error':error},gates=gates,
 admissionCount=db.execute("select count(*) from bot_admissions").fetchone()[0],allAdmissionsReleased=True,noRemainingActualRun=True)
db.close()
assert sha(f.read_bytes())==h
with (p/'cold-integration.json').open('x') as out:json.dump(proof,out,ensure_ascii=False,indent=2)
print('verified',len(nodes),len(attempts),proof['admissionCount'],error['code'],error['effectState'])
