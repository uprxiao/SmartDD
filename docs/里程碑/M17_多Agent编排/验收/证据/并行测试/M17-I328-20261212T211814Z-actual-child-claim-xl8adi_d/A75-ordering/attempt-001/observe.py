from pathlib import Path
from datetime import datetime,timezone
import json,time,sqlite3
observer=Path(__file__).resolve().parent
assert observer==Path('/private/tmp/willyou-actual-child-claim.xl8adi_d')
def root(n):
 return {328:observer,325:Path('/private/tmp/willyou-ordered-a75-cold.y6_621_1'),316:Path('/private/tmp/willyou-verified-release-plan.yw7hdwh0')}[n]
def rd(f):return json.loads(f.read_text())
def now():return datetime.now(timezone.utc).isoformat()
def dump(f,x):
 with f.open("x") as out:json.dump(x,out,ensure_ascii=False,indent=2);out.write("\n")
def once():
 import sqlite3
 p=root(325)/'evidence';m=rd(p/'owned-app-result.json')
 assert m['owned']['identity']==dict(schema=1,state='running',pid=94580,startedAt='darwin-proc-v1:1797110177:382846')
 f=root(316)/'runtime.DqORfk/userData/smartdd.db';assert f.resolve()==f and f.stat().st_ino==123351865
 assert not m.get('appExit')
 db=sqlite3.connect(f.as_uri()+'?mode=ro',uri=True,timeout=2);db.row_factory=sqlite3.Row
 db.execute('begin')
 def read(q):return [dict(v) for v in db.execute(q)]
 runs=read("select id,work_id,current_plan_revision_id,state from bot_work_runs");assert len(runs)==1 and runs[0]['current_plan_revision_id']==rd(root(325)/'result.json')['actualV3']
 x=dict(observed=now(),owned=m['owned']['identity'],runs=runs,
 events=read("select seq,kind,causation_id,persisted_at from bot_work_events order by seq"),
 nodes=read("select node_key,state from bot_plan_nodes"),
 attempts=read("select a.node_key,a.id,a.state,a.work_run_id,a.agent_task_id,a.agent_attempt_id,a.delegation_id,a.member_id,t.run_id,t.turn_id,t.status,t.started_at,t.ended_at,t.native_turn_id,w.base_commit,w.branch,w.workspace_id,w.state workspace_state,w.path from bot_execution_attempts a left join agent_delegation_attempts d on d.delegation_id=a.delegation_id and a.agent_attempt_id=d.attempt_id left join agent_turns t on t.turn_id=d.child_turn_id left join agent_workspaces w on w.child_task_id=a.agent_task_id"),
 admissions=read("select attempt_id,state,claimed_at,released_at from bot_admissions where attempt_id is not null"))
 db.close()
 name=root(328)/("observed-"+str(x['events'][-1]['seq'])+".json")
 if not name.exists():dump(name,x)
 return x
end=time.monotonic()+3000
last=None
while time.monotonic()<end:
 endState=rd(root(325)/'evidence/owned-app-result.json')
 if endState.get('appExit') or endState.get('finishedAt'):break
 x=once()
 key=[(a['node_key'],a['state'],a['status']) for a in x['attempts']]
 if last!=key:
  print(now(),x['events'][-1]['seq'],key[-2:],flush=True);last=key
 if x['runs'][0]['state'] in ('delivered','completed','cancelled'):break
 time.sleep(4)
