from archive import *
p=Path(__file__).parent;root=lambda n:Path(rd(r(n))['isolatedRoot'])
import sqlite3
w=root(325)/'evidence';m=rd(w/'owned-app-result.json')
assert m['owned']['identity']==dict(schema=1,state='running',pid=94580,startedAt='darwin-proc-v1:1797110177:382846')
assert m['finishedAt'] and m['appExit']==dict(pid=94580,code=0,signal=None)
f=root(316)/'runtime.DqORfk/userData/smartdd.db';assert f.resolve()==f and f.stat().st_ino==123351865
db=sqlite3.connect(f.as_uri()+'?mode=ro&immutable=1',uri=True,timeout=2)
db.row_factory=sqlite3.Row
def rows(sql):return list(map(dict,db.execute(sql)))
assert db.execute('pragma quick_check').fetchone()[0]=='ok'
a,=rows("select id,state,work_run_id,request_key,source_turn_id,agent_task_id,delegation_id,agent_run_id,agent_turn_id from bot_execution_attempts where node_key='second'")
assert a['state']=='unknown' and all(a[k] is None for k in ('agent_task_id','delegation_id','agent_run_id','agent_turn_id'))
assert db.execute('select count(*) from agent_delegations where request_key=?',(a['request_key'],)).fetchone()[0]==0
errors=rows("""select i.item_id,i.turn_id,json_extract(i.payload_ref,'$.output.content[0].text') as output from agent_items i join bot_execution_attempts a on a.node_key='second' and i.turn_id=a.source_turn_id where i.type='tool_call' and json_extract(i.payload_ref,'$.name') like '%/wy_work_dispatch' and i.terminal_state='failed'""")
assert len(errors)==1
err=errors[0];err['output']=json.loads(err['output']);x=err['output']['error']
assert x['message']=='实际前置 Git 集成基线在原派发期间已变化' and x['effectState']=='not-started'
wt=rows("select intent_id,action,state from agent_intents where action='worktree_add'")
assert len(wt)==2 and all(t['state']=='done' for t in wt)
ev=rows("select seq,kind from bot_work_events order by seq")
assert [t['kind']for t in ev if 175<=t['seq']<=177]==['handoff-prepared','native-dispatch-intent','native-dispatch-unknown']
assert len([t for t in ev if t['kind']=='native-dispatch-intent'])==5
admissions=rows('select state,count(*) as n from bot_admissions group by state')
turns=rows('select status,count(*) as n from agent_turns group by status')
assert admissions==[dict(state='released',n=10)] and turns==[dict(status='completed',n=10)]
db.close()
dump(p/'final-original-dispatch.json',dict(time=now(),quickCheck='ok',identity=m['owned']['identity'],inode=f.stat().st_ino,dbSha256=sha(f),failure=err,request=a,delegationsMatchingKey=0,worktrees=wt,events=ev,admissions=admissions,turns=turns))
print('cold audit complete')
