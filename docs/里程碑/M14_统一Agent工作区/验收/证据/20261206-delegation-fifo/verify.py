import sqlite3,sys,os,json,re
path,old,new=sys.argv[1:]
assert re.fullmatch(r'/private/tmp/willyou-b20-app-[A-Za-z0-9]+/app-run-[A-Za-z0-9]+/data/smartdd\.db',os.path.realpath(path)),path
con=sqlite3.connect('file:'+path+'?mode=ro',uri=True);con.row_factory=sqlite3.Row
rows=lambda sql,params=():[dict(x) for x in con.execute(sql,params)]
turns=rows("select g.child_task_id,a.ordinal,t.accepted_at,t.started_at,t.ended_at,t.status from agent_delegations g join agent_delegation_attempts a on a.delegation_id=g.delegation_id join agent_turns t on t.turn_id=a.child_turn_id where g.child_task_id in (?,?) order by t.accepted_at",(old,new))
queue=rows("select task_id,accepted_order,state,created_at,ended_at from agent_directory_queue where task_id in (?,?) order by accepted_order",(old,new))
rework=[x for x in turns if x['child_task_id']==old and x['ordinal']==2][0];fresh=[x for x in turns if x['child_task_id']==new][0]
assert all(x['status']=='completed' for x in turns)
assert all(x['state']=='released' for x in queue)
assert len(queue)==3,queue
order=[x['task_id'] for x in queue[1:]]
attempts=[[k,sum(x['child_task_id']==k for x in turns)] for k in [old,new]]
assert rework['accepted_at']<=fresh['accepted_at']
assert queue[1]['ended_at']<=fresh['started_at']
print(json.dumps({'order':order,'attempts':attempts,'nonoverlap':rework['started_at']<rework['ended_at']<=fresh['started_at'],'queue':queue,'turns':turns}))
