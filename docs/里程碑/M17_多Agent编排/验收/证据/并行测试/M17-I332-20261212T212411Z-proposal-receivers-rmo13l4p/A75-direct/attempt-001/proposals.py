from pathlib import Path
import datetime,json,hashlib,sqlite3,re
out=Path(__file__).resolve().parent
assert out==Path('/private/tmp/willyou-proposal-receivers.rmo13l4p')
p=Path('/private/tmp/willyou-ordered-a75-cold.y6_621_1/evidence')
rd=lambda f:json.loads(f.read_text())
m=rd(p/'owned-app-result.json')
assert m['owned']['identity']==dict(schema=1,state='running',pid=94580,startedAt='darwin-proc-v1:1797110177:382846')
f=Path('/private/tmp/willyou-verified-release-plan.yw7hdwh0/runtime.DqORfk/userData/smartdd.db')
assert f.resolve()==f and f.stat().st_ino==123351865
if m.get('appExit'):
 assert m['appExit']['code']==0 and not m['cleanup']['wal'] and not m['cleanup']['shm']
db=sqlite3.connect(f.as_uri()+'?mode=ro'+('&immutable=1' if m.get('appExit') else ''),uri=True,timeout=2);db.row_factory=sqlite3.Row
db.execute('begin')
def query(s,p=()):return [dict(t) for t in db.execute(s,p)]
def one(rows):
 assert len(rows)==1,len(rows)
 return rows[0]
work=one(query('select id,work_id,current_plan_revision_id,state from bot_work_runs'))
assert work['id']=='64b9f9c2-c981-4cd8-bde5-aa9be83d4cee' and work['current_plan_revision_id']=='ec172748-5fa8-4921-83f7-28f437f9caf8'
attempts=query("""select a.id,a.node_key,a.member_id,a.member_revision_id,a.contract_digest,a.source_actor_id,a.source_task_id,a.source_run_id,a.source_turn_id,a.agent_task_id,a.agent_attempt_id,a.agent_run_id,a.agent_turn_id,a.inputs_json,a.state,a.created_at,d.parent_task_id,d.parent_run_id,d.child_task_id,d.delegation_id,d.delivery_state,ac.instance_id dispatcherId,ac.task_id dispatcherTask,h.id handoff_id,h.digest handoff_digest,r.state result_state,r.consumer_receipt_id,t.native_turn_id,t.status as actual
from bot_execution_attempts a join bot_work_actor_bindings ac on ac.id=a.source_actor_id
left join bot_handoffs h on h.attempt_id=a.id
left join agent_delegations d on d.delegation_id=a.delegation_id left join agent_turns t on t.turn_id=a.agent_turn_id
left join bot_actual_results r on r.attempt_id=a.id where a.work_run_id=? order by a.created_at""",(work['id'],))
for a in attempts:a['inputs']=json.loads(a.pop('inputs_json'))
events=query("""select seq,kind,authority,causation_id,payload_json,persisted_at from bot_work_events where work_run_id=? and kind in
('member-handoff-proposed','member-handoff-linked','handoff-prepared','host-review-registered','native-dispatch-intent','native-terminal-verified','actual-result-consumed','node-gate-observed','artifact-version-submitted','work-delivery-verified','member-admission-released') order by seq""",(work['id'],))
for e in events:e['payload']=json.loads(e.pop('payload_json'))
def by(kind):return [e for e in events if e['kind']==kind]
first=one([x for x in attempts if x['node_key']=='first'])
v=one(query('select v.id,v.artifact_id,v.digest,v.author_id,v.source_turn_id,v.attempt_id from bot_artifact_versions v where v.attempt_id=?',(first['id'],)))
assert v['author_id']==first['member_id'] and first['actual']=='completed' and first['agent_turn_id']==v['source_turn_id']
assert first['source_task_id']==first['parent_task_id']==first['dispatcherTask'] and first['dispatcherId']!=first['member_id']
assert first['result_state']=='consumed'
start=one([e for e in by('artifact-version-submitted') if e['causation_id']==v['id']])
done=one([e for e in by('native-terminal-verified') if e['causation_id']==first['id']])
proposals=[e for e in by('member-handoff-proposed') if e['payload']['intent']['source']['attemptId']==first['id']]
assert len(proposals)==2 and {e['payload']['intent']['target']['nodeKey'] for e in proposals}=={'review-first','integrate-first'}
rows=[];waiting=[]
for e in proposals:
 data=e['payload'];intent=data['intent'];src=intent['source'];target=intent['target'];output=one(intent['outputs'])
 assert e['authority']=='host' and start['seq']<e['seq']<done['seq']
 assert intent['workRunId']==work['id'] and intent['planRevisionId']==work['current_plan_revision_id']
 assert src['memberId']==first['member_id'] and src['memberRevisionId']==first['member_revision_id']
 assert [src[k] for k in ('taskId','runId','turnId')]==[first[k] for k in ('agent_task_id','agent_run_id','agent_turn_id')]
 assert one(query('select instance_id from bot_work_actor_bindings where id=? and task_id=?',(src['actorBindingId'],src['taskId'])))['instance_id']==first['member_id']
 assert output['artifact']['versionId']==v['id'] and output['artifact']['digest']==v['digest'] and output['artifact']['artifactId']==v['artifact_id']
 assert not any(x['seq']>start['seq'] and x['seq']<done['seq'] for x in by('native-dispatch-intent'))
 links=[l for l in by('member-handoff-linked') if l['causation_id']==data['id']]
 if not links:waiting.append(target['nodeKey']);continue
 link=one(links);j=link['payload'];a=one([a for a in attempts if a['id']==j['attemptId']])
 assert j['proposalId']==data['id'] and j['proposalDigest']==data['intentDigest'] and j['handoffId']==a['handoff_id'] and link['seq']>done['seq']
 assert a['node_key']==target['nodeKey'] and a['member_id']==target['memberId'] and a['member_revision_id']==target['memberRevisionId'] and a['contract_digest']==target['contractDigest']
 assert any(i['kind']=='artifact' and i['artifact']['versionId']==v['id'] and i['artifact']['digest']==v['digest'] for i in a['inputs'])
 assert a['source_actor_id']==first['source_actor_id'] and a['dispatcherId']==first['dispatcherId']
 if a['delegation_id']:
  assert a['parent_task_id']==a['dispatcherTask']==first['parent_task_id'] and a['child_task_id']==a['agent_task_id'] and a['parent_task_id']!=first['agent_task_id']
  assert a['parent_run_id']==a['source_run_id']
 rows.append(dict(target=a['node_key'],proposal=e,linked=link,actualRecipient=a))
reviews=query('select id,attempt_id,reviewer_id,report_version_id,verdict,dimensions_json,target_version_id,target_digest,created_at from bot_review_receipts where target_version_id=?',(v['id'],))
assert not query('select delegation_id from agent_delegations where parent_task_id=?',(first['agent_task_id'],))
seq=one(query('select max(seq) n from bot_work_events'))['n']
db.close()
z=dict(work=work,first=first,version=v,proposals=proposals,rows=rows,waiting=waiting,reviews=reviews,published=start,terminal=done,seq=seq,checkedAt=datetime.datetime.now(datetime.timezone.utc).isoformat())
dest=out/('proposals-%d.json'%seq)
if not dest.exists():
 with dest.open('x') as target:json.dump(z,target,indent=2,ensure_ascii=False);target.write('\n')
print(seq,[r['target'] for r in rows],waiting,[r['verdict'] for r in reviews])
