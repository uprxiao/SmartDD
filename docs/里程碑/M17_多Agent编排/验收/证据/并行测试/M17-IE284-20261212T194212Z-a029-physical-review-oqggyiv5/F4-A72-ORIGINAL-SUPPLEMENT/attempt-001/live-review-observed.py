import sqlite3, hashlib, json, subprocess, datetime, sys
from pathlib import Path
from contextlib import closing
p=Path(__file__).resolve().parent
assert str(p)=='/private/tmp/willyou-a028-review-policy.oqggyiv5'
f=p/'owned-node-a028/userData/smartdd.db'
assert f.resolve()==f and f.stat().st_ino==122929457 and Path(str(f)+'-wal').exists()
load=lambda rel:json.loads((p/rel).read_text())
sha=lambda x:hashlib.sha256(x).hexdigest()
stamp=load('retained-evidence/owned-app-result.json')['owned']
cmd='/private/tmp/willyou-review-dispatch-package.pjq2vjfz/package/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity'
assert sha(Path(cmd).read_bytes())=='9a411649c1ce197276ed73446ad55c1ca418c9a3b46ff5e2f7940f15f51882c5'
def identity(pid):return json.loads(subprocess.check_output([cmd,str(pid)],timeout=3))
assert identity(48521)==stamp['identity'] and stamp['switchPort']==53747
v=load('proof/initial-omission-proof.json');role=v['role'];run=v['scope']['workRunId'];approved=load('audit-published.json')['versions'][0]
with closing(sqlite3.connect(f.as_uri()+'?mode=ro',uri=True,timeout=2)) as db:
 db.execute('pragma query_only=ON');db.execute('BEGIN');db.row_factory=sqlite3.Row
 def q(s,*args):return [dict(r) for r in db.execute(s,args)]
 def one(s,*args):r,=q(s,*args);return r
 def native(id):
  item=one("""select b.binding_id,b.driver_id,b.profile_id,b.native_id,r.pid,r.process_started_at,r.state,t.native_turn_id,t.status,t.started_at,t.ended_at,t.turn_id,t.run_id, 
    d.parent_run_id,d.parent_task_id,d.child_task_id,d.access,d.request_key,d.delegation_id,m.attempt_id,m.ordinal,
    json_extract(m.input_ref,'$.initiator') initiator,json_extract(m.input_ref,'$.parentTurnId') parentTurn 
    from agent_delegations d join agent_delegation_attempts m on d.delegation_id=m.delegation_id
    join agent_turns t on t.turn_id=m.child_turn_id and t.task_id=d.child_task_id join capability_runs r on r.run_id=t.run_id
    join agent_bindings b on b.binding_id=r.binding_id join bot_execution_attempts a on a.delegation_id=d.delegation_id and a.agent_attempt_id=m.attempt_id
    where a.id=?""",id)
  item['nativeSessionSHA256']=sha(item.pop('native_id').encode())
  return item
 a=one('select id,source_task_id,source_run_id,source_turn_id,agent_task_id,member_id from bot_execution_attempts where work_run_id=? and id=?',run,approved['attempt_id'])
 b=one("select id,source_task_id,source_run_id,source_turn_id,agent_task_id,member_id,inputs_json,input_digest,ordinal from bot_execution_attempts where work_run_id=? and node_key='review'",run)
 assert b['member_id']==role['reviewer'] and a['member_id']==role['author'] and b['ordinal']==1
 refs=[row['artifact'] for row in json.loads(b.pop('inputs_json')) if row['kind']=='artifact']
 assert len(refs)==1 and refs[0]['versionId']==approved['id'] and refs[0]['digest']==approved['digest']
 authors=native(a['id']);reviewer=native(b['id'])
 assert all(authors[k]!=reviewer[k] for k in ['binding_id','nativeSessionSHA256','turn_id','native_turn_id','child_task_id','run_id','attempt_id','pid'])
 assert authors['profile_id']==reviewer['profile_id'] and reviewer['initiator']=='host-review' and reviewer['access']=='read'
 assert reviewer['parentTurn']==a['source_turn_id']==b['source_turn_id'] and reviewer['parent_task_id']==a['source_task_id']==b['source_task_id']
 assert reviewer['parent_run_id']==a['source_run_id']==b['source_run_id']
 assert reviewer['status']=='started' and authors['status']=='completed'
 current=identity(reviewer['pid']);assert current['state']=='running' and current['startedAt']==reviewer['process_started_at']
 events=q('select seq,kind,authority,causation_id from bot_work_events where work_run_id=? and seq>=109 order by seq',run)
 assert [e['kind'] for e in events if e['seq'] in (114,115,118,119,120,121)]==['member-admission-released','native-terminal-verified','actual-result-consumed','handoff-prepared','host-review-registered','native-dispatch-intent']
 assert all(e['authority']=='host' and e['causation_id']==b['id'] for e in events if 119<=e['seq']<=121)
 assert not q('select id from bot_review_receipts where work_run_id=?',run)
 observed=dict(scope=v['scope'],role=role,when=datetime.datetime.now(datetime.timezone.utc).isoformat(),author=authors,reviewer=reviewer,reference=refs[0],events=events,actualProcess=current,reviewReceipts=0)
 print(current,reviewer['initiator'],len(events))
 with (p/'live-review-observed.json').open('x') as fp:json.dump(observed,fp,indent=2,ensure_ascii=False);fp.write('\n')
