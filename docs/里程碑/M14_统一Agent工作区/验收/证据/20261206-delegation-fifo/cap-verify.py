import sqlite3,sys,os,json,re
path,*ids=sys.argv[1:];assert len(ids)==5
assert re.fullmatch(r'/private/tmp/willyou-b20-app-[A-Za-z0-9]+/app-run-[A-Za-z0-9]+/data/smartdd\.db',os.path.realpath(path)),path
con=sqlite3.connect('file:'+path+'?mode=ro',uri=True);con.row_factory=sqlite3.Row
rows=lambda sql,params=():[dict(x) for x in con.execute(sql,params)]
turns=rows("select g.child_task_id,a.ordinal,t.accepted_at,t.started_at,t.ended_at,t.status from agent_delegations g join agent_delegation_attempts a on a.delegation_id=g.delegation_id join agent_turns t on t.turn_id=a.child_turn_id where g.child_task_id in (?,?,?,?,?)",ids)
queue=rows("select task_id,accepted_order,state,created_at,ended_at from agent_directory_queue where task_id in (?,?,?,?,?) order by accepted_order",ids)
assert len(turns)==5 and len(queue)==4 and all(x['status']=='completed' for x in turns) and all(x['state']=='released' for x in queue)
ordered=[next(t for t in turns if t['child_task_id']==k) for k in ids];shared=ordered[:4];ind=ordered[4]
s1=shared[0];parallel=s1['started_at']<ind['started_at']<s1['ended_at']
byq={r['task_id']:r for r in queue}
serial=all(a['started_at']<a['ended_at']<=byq[a['child_task_id']]['ended_at']<=b['started_at'] for a,b in zip(shared,shared[1:]))
print(json.dumps({'turns':turns,'queue':queue,'parallel':parallel,'serial':serial,'isolatedQueue':len([x for x in queue if x['task_id']==ids[-1]])}))
