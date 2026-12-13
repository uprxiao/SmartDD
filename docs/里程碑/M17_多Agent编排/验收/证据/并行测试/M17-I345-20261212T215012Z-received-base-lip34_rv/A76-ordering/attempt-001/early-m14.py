from pathlib import Path
import sqlite3,json,datetime,hashlib
base=Path('/private/tmp/willyou-received-base.lip34_rv')
q=Path('/private/tmp/willyou-ordered-source-retest.f8ducfuk')
f=q/'runtime.v9Oa3v/userData/smartdd.db'
assert f.resolve()==f and f.stat().st_ino==123504160
m=json.loads((q/'evidence/owned-app-result.json').read_text())
assert m['owned']['identity']==dict(schema=1,state='running',pid=14357,startedAt='darwin-proc-v1:1797111893:784065')
db=sqlite3.connect(f.as_uri()+'?mode=ro',uri=True,timeout=3);db.row_factory=sqlite3.Row
db.execute('pragma query_only=1');db.execute('begin')
run='11831668-80b0-42c7-b364-8ef5c5212c3e'
assert db.execute('select id from bot_work_runs').fetchall()[0][0]==run
seq=db.execute('select max(seq) from bot_work_events').fetchone()[0]
row,=[dict(r) for r in db.execute("""select a.id,d.child_turn_id,t.run_id,t.task_id,t.native_turn_id,t.started_at,t.status,r.binding_id,r.pid,r.process_started_at,b.native_id,ad.id as admission_id,ad.state as admission_state,ad.claimed_at,a.agent_task_id,a.agent_turn_id,a.agent_run_id,a.work_run_id,a.node_key,ad.run_id as admission_run,r.task_id as run_task from bot_execution_attempts a join agent_delegation_attempts d on d.delegation_id=a.delegation_id and d.attempt_id=a.agent_attempt_id join agent_turns t on t.turn_id=d.child_turn_id join capability_runs r on r.run_id=t.run_id join agent_bindings b on b.binding_id=r.binding_id and b.task_id=a.agent_task_id join bot_admissions ad on ad.attempt_id=a.id and ad.task_id=a.agent_task_id and ad.turn_id=t.turn_id where a.node_key='second'""")]
assert row['work_run_id']==run and row['task_id']==row['agent_task_id']==row['run_task'] and row['child_turn_id'] and row['admission_run']==row['run_id']
assert row['native_turn_id'] and row['native_id'] and row['pid']==95145 and row['process_started_at']=='darwin-proc-v1:1797113367:312344'
events=[dict(r) for r in db.execute("select seq,kind,authority,persisted_at,payload_json from bot_work_events where work_run_id=? and seq between 206 and 216 order by seq",(run,))]
db.close()
for r in events:r['payload']=json.loads(r.pop('payload_json'))
assert events[-1]['payload']['nativeTurnId']==row['native_turn_id']
with (base/('m14-receipt-%d.json'%seq)).open('x') as out:json.dump(dict(seq=seq,observed=datetime.datetime.now(datetime.timezone.utc).isoformat(),m14=row,events=events),out,ensure_ascii=False,indent=2);out.write('\n')
print(seq,row['status'],row['admission_state'])
