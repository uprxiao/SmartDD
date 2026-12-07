import sqlite3,sys,os,json,re
path,parent,*ids=sys.argv[1:];assert len(ids)==5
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
notes=rows("select turn_id,status,source_kind,client_input_id,input_ref from agent_turns where task_id=? and source_kind='notification' order by accepted_at",(parent,))
assert len(notes)==5 and all(n['status']=='completed' and n['client_input_id'].startswith('result-') for n in notes),notes
assert all(sum(k in n['input_ref'] for n in notes)==1 for k in ids),notes
assert all('宿主子任务结果通知' in n['input_ref'] and 'attempt 1 状态 completed' in n['input_ref'] and '宿主合并核对失败' not in n['input_ref'] for n in notes),notes
print(json.dumps({'notificationCount':len(notes),'notifications':notes,'turns':turns,'queue':queue,'parallel':parallel,'serial':serial,'isolatedQueue':len([x for x in queue if x['task_id']==ids[-1]])}))
