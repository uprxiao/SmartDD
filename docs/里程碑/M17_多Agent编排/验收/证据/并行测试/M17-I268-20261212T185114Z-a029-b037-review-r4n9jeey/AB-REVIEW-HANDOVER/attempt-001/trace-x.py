from pathlib import Path
import hashlib, datetime, json, sqlite3
read=lambda p:json.loads(p.read_bytes())
p=Path('/private/tmp/willyou-a071-f3-start.5ceuwt4k')
d=p/'owned-node-a058/userData/smartdd.db'
log=read(p/'live-evidence/after-unlock-cold-result.json')
assert d.resolve()==d and {'device':d.stat().st_dev,'inode':d.stat().st_ino}==log['owned']['dataIdentity']=={'device':16777234,'inode':122831564}
h=read(p/'owned-node-a058/handoff.json')
x=h['targets']['X']
verify=read(p/'live-evidence/a71-origin-x-actual-software-gate-and-delivery.json')
cn=sqlite3.connect(d.as_uri()+'?mode=ro',uri=True)
cn.row_factory=sqlite3.Row
cn.execute('PRAGMA query_only=ON')
cn.execute('BEGIN')
def rows(sql,*args):return [dict(v)for v in cn.execute(sql,args)]
def one(sql,*args):
 v,=rows(sql,*args)
 return v
r=x['runId']
sr=one('select snapshot_json,digest from bot_team_execution_snapshots where work_run_id=?',r)
team=json.loads(sr['snapshot_json'])['team']
auth,rev=rows('''select a.id,a.node_key,a.member_id,a.member_revision_id,a.agent_task_id,a.agent_run_id,a.agent_turn_id,a.agent_attempt_id,
a.source_task_id,a.source_run_id,a.source_turn_id,a.created_at,a.settled_at,t.source_kind,t.client_input_id,t.started_at,
d.child_task_id,d.parent_task_id,d.parent_run_id,da.child_turn_id,h.created_at handoffAt,b.instance_id,b.node_key sourceNode
from bot_execution_attempts a join agent_turns t on a.source_task_id=t.task_id and a.source_run_id=t.run_id and a.source_turn_id=t.turn_id
join bot_work_actor_bindings b on a.source_actor_id=b.id and a.source_task_id=b.task_id and b.work_run_id=a.work_run_id
join bot_handoffs h on h.attempt_id=a.id join agent_delegations d on d.delegation_id=a.delegation_id
join agent_delegation_attempts da on da.attempt_id=a.agent_attempt_id and d.delegation_id=da.delegation_id
where a.work_run_id=? and a.work_id=? order by a.created_at''',r,x['workId'])
assert auth['node_key']=='f3-x' and rev['node_key']=='review'
for a in [auth,rev]:
 assert a['instance_id']==team['leadInstanceId'] and a['sourceNode']==None
 assert a['source_task_id']==a['parent_task_id'] and a['source_run_id']==a['parent_run_id']
 assert a['child_task_id']==a['agent_task_id'] and a['child_turn_id']==a['agent_turn_id']
 assert a['created_at']==a['handoffAt']
required=next(item['review'] for item in team['allMemberBindings'] if item['id']==auth['member_id'])
assert required=={'kind':'required','reviewerInstanceId':rev['member_id']}
assert rev['source_kind']=='notification' and rev['client_input_id']=='result-'+auth['agent_attempt_id']
assert auth['agent_task_id']!=rev['agent_task_id'] and auth['member_id']!=rev['member_id']
assert rev['id']==verify['review']['attempt_id'] and verify['review']['verdict']=='PASS'
tools=rows("""select ordinal,created_at,terminal_state, json_extract(payload_ref,'$.name') tool from agent_items
where task_id=? and run_id=? and turn_id=? and type='tool_call' and (tool like '%/wy_work_prepare_attempt' or tool like '%/wy_work_dispatch') order by ordinal""",rev['source_task_id'],rev['source_run_id'],rev['source_turn_id'])
for item in tools:
 item['tool']=item['tool'].split('/')[-1]
 assert item['terminal_state']=='completed'
assert [v['tool'] for v in tools]==['wy_work_prepare_attempt','wy_work_dispatch']
events=rows("""select seq,kind,causation_id,persisted_at from bot_work_events where work_run_id=? and kind in
 ('native-terminal-verified','handoff-prepared','native-dispatch-intent','work-delivery-verified') order by seq""",r)
assert auth['settled_at']<int(datetime.datetime.fromisoformat(rev['started_at']).timestamp()*1000)<rev['created_at']<rev['settled_at']
assert sum(e['kind']=='work-delivery-verified' for e in events)==1
assert any(e['kind']=='handoff-prepared' and e['persisted_at']==rev['created_at'] for e in events)
cn.close()
out=dict(verifiedAt=datetime.datetime.now(datetime.timezone.utc).isoformat(),app=log['build']['asarSha256'],original=x,teamDigest=sr['digest'],required=required,author=auth,reviewer=rev,leadCalls=tools,events=events,case='A029 step 2 and B037, software X not the B to C fixture',formalPassAdded=False)
(Path(__file__).parent/'x-lead.json').write_text(json.dumps(out,indent=2)+'\n')
print('Author end to reviewer creation ms',rev['created_at']-auth['settled_at'],'L native tools',len(tools))
