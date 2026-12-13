import sqlite3, hashlib, json, time, os, datetime, sys
from pathlib import Path
from contextlib import closing
p=Path(__file__).resolve().parent
assert str(p)=='/private/tmp/willyou-a028-review-policy.oqggyiv5'
f=p/'owned-node-a028/userData/smartdd.db'
assert f.resolve()==f and f.stat().st_ino==122929457 and f.stat().st_dev==16777234
load=lambda rel:json.loads((p/rel).read_text())
digest=lambda raw:hashlib.sha256(raw).hexdigest()
v=load('actual-read-cycle.json');uid=v['scope']['workRunId']
assert uid=='af51ce5d-75fc-4d58-a344-ce722c255115'
prior=v['attempt'];assert prior['agent_task_id']=='9ba08143-df6e-4331-8eb8-2bcf288624f1'
g=load('proof/initial-omission-proof.json')
assert g['scope']==v['scope'] and g['before']['old']==prior and g['before']['gate']=='BLOCKED' and g['before']['git']['candidate']==v['candidate']
auth=load('proof/authorization-proof.json')
assert auth['originalProofSha']==digest((p/'proof/initial-omission-proof.json').read_bytes())
scope=g['scope']; grant=auth['authorization']
def read():
 data=load('retained-evidence/owned-app-result.json')
 assert data['owned']['identity']['pid']==48521 and data['owned']['switchPort']==53747
 live=Path(str(f)+'-wal').exists()
 if not live:assert data['cleanup']['exit']==dict(pid=48521,code=0,signal=None)
 with closing(sqlite3.connect(f.as_uri()+'?mode=ro'+('' if live else '&immutable=1'),uri=True,timeout=2)) as db:
  db.execute('PRAGMA query_only=ON');db.execute('BEGIN')
  db.row_factory=sqlite3.Row
  def q(s,*args):return [dict(x) for x in db.execute(s,args)]
  def one(s,*args):
   r,=q(s,*args);return r
  run=one('SELECT id,work_id,current_plan_revision_id,state FROM bot_work_runs WHERE id=?',uid)
  assert run['work_id']==scope['workId'] and run['current_plan_revision_id']==g['before']['run']['current_plan_revision_id']
  decisions=q("SELECT id,action FROM bot_work_decisions WHERE work_run_id=? ORDER BY rowid",uid)
  assert [r['action'] for r in decisions]==['missing-output-supplement','continue'] and decisions[0]['id']==grant['id']
  events=q('SELECT seq,kind,authority,causation_id,persisted_at FROM bot_work_events WHERE work_run_id=? ORDER BY seq',uid)
  kinds=lambda kind:[i for i in events if i['kind']==kind]
  first,=kinds('missing-output-supplement-authorized')
  assert first['authority']=='local-user' and first['seq']==grant['seq'] and first['causation_id']==grant['id']
  gate=one("select json_extract(payload_json,'$.status') status,json_extract(payload_json,'$.reason') reason,seq from bot_work_events where work_run_id=? and kind='node-gate-observed' and json_extract(payload_json,'$.attemptId')=? and seq<? order by seq desc limit 1",uid,prior['id'],grant['seq'])
  assert gate['status']=='BLOCKED'
  attempts=q("select id,member_id,member_revision_id,contract_digest,input_digest,ordinal,reason,previous_attempt_id,agent_task_id,agent_attempt_id,agent_run_id,agent_turn_id,state,delegation_id from bot_execution_attempts where work_run_id=? and node_key='implement' order by ordinal",uid)
  assert attempts[0]=={k:prior[k] for k in attempts[0]}
  active=one("select count(*) n from agent_turns where status in ('started','accepted','dispatching','unknown')")['n']
  versions=q("select v.id,v.ordinal,v.attempt_id,v.source_task_id,v.source_run_id,v.source_turn_id,v.author_id,v.digest,json_extract(v.git_proof_json,'$.commitSha') sha,json_extract(v.git_proof_json,'$.workspaceId') workspaceId from bot_artifact_versions v join bot_artifacts a on a.id=v.artifact_id where a.work_run_id=? and a.node_key='implement' and a.output_key='impl'",uid)
  lead=q('select status,error_code,source_kind,accepted_at,started_at,ended_at from agent_turns where task_id=(select source_task_id from bot_execution_attempts where id=?) order by rowid desc limit 1',prior['id'])
  out=dict(when=datetime.datetime.now(datetime.timezone.utc).isoformat(),scope=scope,run=run,decisions=decisions,grant=first,gate=gate,attempts=attempts,versions=versions,active=active,leader=lead,lastEvent=events[-1],live=live,verifiedPublication=False)
  if versions:
   original,nxt=attempts;ver,=versions
   assert ver['sha']==v['candidate'] and ver['ordinal']==1 and ver['workspaceId']==g['before']['git']['workspaceId']
   assert ver['attempt_id']==nxt['id'] and ver['source_task_id']==prior['agent_task_id'] and ver['author_id']==prior['member_id']
   assert nxt['reason']=='missing-output-supplement' and nxt['previous_attempt_id']==prior['id'] and nxt['ordinal']==2
   assert all(nxt[k]==prior[k] for k in ['agent_task_id','delegation_id','input_digest','member_id','member_revision_id','contract_digest'])
   t=one('SELECT status,run_id,turn_id,native_turn_id,source_kind FROM agent_turns where task_id=? and turn_id=? and run_id=?',ver['source_task_id'],ver['source_turn_id'],ver['source_run_id'])
   orig=one('SELECT status,native_turn_id FROM agent_turns WHERE turn_id=?',prior['agent_turn_id'])
   assert orig['status']=='completed' and t['native_turn_id'] and t['native_turn_id']!=orig['native_turn_id'] and t['turn_id']!=prior['agent_turn_id']
   reserved,=kinds('missing-output-supplement-reserved')
   published,=[e for e in kinds('artifact-version-submitted') if e['causation_id']==ver['id']]
   assert first['seq']<reserved['seq']<published['seq'] and reserved['causation_id']==grant['id'] and reserved['authority']==published['authority']=='host'
   assert not [e for e in kinds('native-git-author-worker-armed') if e['causation_id']==nxt['id']]
   out.update(verifiedPublication=True,authorTurn=t,registered=reserved,published=published,
    reviews=q("select verdict,reviewer_id,target_version_id from bot_review_receipts where work_run_id=? and target_version_id=?",uid,ver['id']),
    hostDispatch=kinds('host-review-registered'))
  return out
if __name__=='__main__':
 assert len(sys.argv)==2 and sys.argv[1] in ['before','published','closed','stalled']
 phase=sys.argv[1];v1=read()
 if phase=='before':assert not v1['versions']
 if phase=='published':assert v1['verifiedPublication']
 if phase=='closed':assert not v1['live']
 if phase=='stalled':assert not v1['verifiedPublication']
 with (p/('audit-'+phase+'.json')).open('x') as fp:json.dump(v1,fp,indent=2,ensure_ascii=False);fp.write('\n')
 print(phase,v1['verifiedPublication'],v1['leader'],v1['lastEvent']['kind'])
