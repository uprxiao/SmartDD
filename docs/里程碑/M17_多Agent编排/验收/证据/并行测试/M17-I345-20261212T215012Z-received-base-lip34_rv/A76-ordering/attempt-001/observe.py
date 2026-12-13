from pathlib import Path
from datetime import datetime,timezone
import json,time,sqlite3
observer=Path(__file__).resolve().parent
assert observer==Path('/private/tmp/willyou-received-base.lip34_rv')
def root(n):
 return {345:observer,339:Path('/private/tmp/willyou-ordered-source-retest.f8ducfuk')}[n]
def rd(f):return json.loads(f.read_text())
def now():return datetime.now(timezone.utc).isoformat()
def dump(f,x):
 with f.open("x") as out:json.dump(x,out,ensure_ascii=False,indent=2);out.write("\n")
def once():
 import sqlite3
 p=root(339)/'evidence';m=rd(p/'owned-app-result.json')
 assert m['owned']['identity']==dict(schema=1,state='running',pid=14357,startedAt='darwin-proc-v1:1797111893:784065')
 f=root(339)/'runtime.v9Oa3v/userData/smartdd.db';assert f.resolve()==f and f.stat().st_ino==123504160
 assert not m.get('appExit')
 db=sqlite3.connect(f.as_uri()+'?mode=ro',uri=True,timeout=2);db.row_factory=sqlite3.Row
 db.execute('begin')
 def read(q):return [dict(v) for v in db.execute(q)]
 runs=read("select id,work_id,current_plan_revision_id,state from bot_work_runs");assert len(runs)==1 and runs[0]['current_plan_revision_id']=='8771439e-ea8a-4e8f-8105-24d4520c092b' and runs[0]['work_id']=='30717275-9860-4939-bbea-f524e7d7271e' and runs[0]['id']=='11831668-80b0-42c7-b364-8ef5c5212c3e'
 x=dict(observed=now(),owned=m['owned']['identity'],runs=runs,
 events=read("select seq,kind,causation_id,persisted_at from bot_work_events order by seq"),
 nodes=read("select node_key,state from bot_plan_nodes"),
 attempts=read("select a.node_key,a.id,a.state,a.work_run_id,a.agent_task_id,a.agent_attempt_id,a.delegation_id,a.member_id,t.run_id,t.turn_id,t.status,t.started_at,t.ended_at,t.native_turn_id,w.base_commit,w.branch,w.workspace_id,w.state workspace_state,w.path from bot_execution_attempts a left join agent_delegation_attempts d on d.delegation_id=a.delegation_id and a.agent_attempt_id=d.attempt_id left join agent_turns t on t.turn_id=d.child_turn_id left join agent_workspaces w on w.child_task_id=a.agent_task_id"),
 admissions=read("select attempt_id,state,claimed_at,released_at from bot_admissions where attempt_id is not null"))
 db.close()
 name=root(345)/("observed-"+str(x['events'][-1]['seq'])+".json")
 if not name.exists():dump(name,x)
 return x
end=time.monotonic()+3000
last=None
while time.monotonic()<end:
 endState=rd(root(339)/'evidence/owned-app-result.json')
 if endState.get('appExit') or endState.get('finishedAt'):break
 x=once()
 key=[(a['node_key'],a['state'],a['status']) for a in x['attempts']]
 if last!=key:
  print(now(),x['events'][-1]['seq'],key[-2:],flush=True);last=key
 if x['runs'][0]['state'] in ('delivered','completed','cancelled'):break
 time.sleep(4)
