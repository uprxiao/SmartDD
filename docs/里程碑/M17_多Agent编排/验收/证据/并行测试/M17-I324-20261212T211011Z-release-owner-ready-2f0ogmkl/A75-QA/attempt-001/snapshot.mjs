import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {ownPrivate,within,hex,sha,uuid} from './guards.mjs';

const kinds=['native-dispatch-intent','handoff-prepared','host-review-registered','native-git-registration-prepared','native-git-registration-done',
  'git-integration-intent','git-integration-applied','artifact-version-submitted','software-verification-started','software-verification-finished',
  'independent-code-review-observed','native-terminal-verified','member-admission-released','actual-result-observed','actual-result-consumed',
  'actual-result-part-delivered','work-delivery-requested','work-result-delivery-reconciled','work-delivery-verified',
];
const one=(xs,label)=>{assert.equal(xs.length,1,label);return xs[0];};
export const snapshotQueries=Object.freeze({
  run:"SELECT id,work_id,project_id,team_id,state,ended_at,current_plan_revision_id FROM bot_work_runs WHERE id=?",
  lead:"SELECT task_id,instance_id,id FROM bot_work_actor_bindings WHERE work_run_id=? AND phase='accepted' AND node_key IS NULL AND state='active'",
  attempts:`SELECT a.id,a.node_key,a.state,a.member_id,a.member_revision_id,a.input_digest,a.inputs_json,a.created_at,a.ordinal,
      a.request_key,a.delegation_id,a.agent_attempt_id,a.source_task_id,a.source_run_id,a.source_turn_id,ad.id AS admission_id,h.id AS handoff_id,
      a.agent_task_id,a.agent_run_id,a.agent_turn_id,t.native_turn_id,t.started_at,t.ended_at,r.binding_id,b.native_id AS native_session,r.driver_id,
      ad.state AS admission_state,ad.claimed_at,ad.released_at,
      w.workspace_id,w.path,w.repo_root,w.branch,w.base_commit,w.state AS workspace_state
      FROM bot_execution_attempts a LEFT JOIN agent_turns t ON t.turn_id=a.agent_turn_id
      LEFT JOIN capability_runs r ON r.run_id=a.agent_run_id
      LEFT JOIN bot_admissions ad ON ad.attempt_id=a.id AND ad.task_id=a.agent_task_id AND ad.turn_id=a.agent_turn_id
      LEFT JOIN agent_bindings b ON b.binding_id=r.binding_id AND b.task_id=a.agent_task_id
      LEFT JOIN bot_handoffs h ON h.attempt_id=a.id
      LEFT JOIN agent_workspaces w ON w.child_task_id=a.agent_task_id AND w.kind='git_worktree'
      WHERE a.work_run_id=? ORDER BY a.ordinal,a.id`,
  reviews:`SELECT id,attempt_id,target_version_id,target_digest,reviewer_id,report_version_id,dimensions_json,verdict,created_at
     FROM bot_review_receipts WHERE work_run_id=? ORDER BY created_at,id`,
  artifacts:`SELECT a.node_key,a.output_key,a.current_version_id,v.artifact_id,v.id,v.digest,v.ordinal,v.author_id,v.source_task_id,v.source_run_id,
     v.source_turn_id,v.attempt_id,v.created_at,v.git_proof_json FROM bot_artifacts a JOIN bot_artifact_versions v ON a.id=v.artifact_id
     WHERE a.work_run_id=? ORDER BY a.node_key,v.ordinal`,
  journal:`SELECT seq,id,kind,authority,causation_id,persisted_at,payload_json FROM bot_work_events WHERE work_run_id=?
     AND kind IN (${kinds.map(x=>"'"+x+"'").join(',')}) ORDER BY seq`,
  results:`SELECT id,attempt_id,task_id,state,consumer_receipt_id,proof_json FROM bot_actual_results WHERE work_run_id=? ORDER BY rowid`,
  delegations:`SELECT d.delegation_id,d.request_key,d.parent_task_id,d.parent_run_id,d.child_task_id,d.delivery_state,d.result_revision,
     m.attempt_id AS agent_attempt_id,m.child_turn_id,d.access,json_extract(d.target_json,'$.managed') AS managed,
     json_extract(m.input_ref,'$.initiator') AS initiator,json_extract(m.input_ref,'$.parentTurnId') AS original_parent_turn,
     n.turn_id AS notice_id,n.status AS notice_status,n.run_id AS notice_run,n.native_turn_id AS notice_native,
     n.started_at AS notice_started,n.ended_at AS notice_ended,n.error_code AS notice_error,
     (SELECT count(*) FROM bot_admissions x WHERE x.turn_id=n.turn_id) AS notice_admissions,
     (SELECT count(*) FROM bot_budget_operations x WHERE x.turn_id=n.turn_id) AS notice_budgets
     FROM bot_execution_attempts a JOIN agent_delegations d ON d.delegation_id=a.delegation_id
     JOIN agent_delegation_attempts m ON m.delegation_id=d.delegation_id AND m.attempt_id=a.agent_attempt_id
     LEFT JOIN agent_turns n ON n.task_id=d.parent_task_id AND n.client_input_id='result-'||m.attempt_id AND n.source_kind='notification'
     WHERE a.work_run_id=? ORDER BY d.rowid,m.ordinal`,
  activity:`SELECT (SELECT count(*) FROM capability_runs WHERE ended_at IS NULL) AS activeNative,
     (SELECT count(*) FROM bot_admissions WHERE state IN ('claimed','unknown')) AS activeAdmissions,
     (SELECT count(*) FROM agent_directory_queue WHERE state IN ('queued','active')) AS activeDirectories,
     (SELECT count(*) FROM capability_run_processes WHERE ended_at IS NULL) AS openNativeProcesses,
     (SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')) AS openTurns`,
  bad:`SELECT a.id AS attempt_id,a.state AS bot_state,t.turn_id,t.status,t.error_code,t.ended_at,d.id AS result_id,d.state AS result_state
     FROM bot_execution_attempts a JOIN agent_turns t ON t.turn_id=a.agent_turn_id LEFT JOIN bot_actual_results d ON d.attempt_id=a.id
     WHERE a.work_run_id=? AND (t.status IN ('failed','unknown','interrupted') OR a.state IN ('failed','unknown') OR d.state='unknown') ORDER BY a.id,d.id`,
  toolItems:`SELECT item_id,task_id,turn_id,run_id,revision,terminal_state,created_at,updated_at,
     json_extract(payload_ref,'$.name') AS name FROM agent_items WHERE task_id=? AND type='tool_call' AND terminal_state IS NOT NULL
     AND (json_extract(payload_ref,'$.name') LIKE '%wy_work_request_delivery' OR json_extract(payload_ref,'$.name') LIKE '%wy_work_result_manifest')
     ORDER BY ordinal`,
  reads:`SELECT task_id,created_at,payload FROM agent_events WHERE task_id=? AND event_type='managed_context.receipt'
     AND (json_extract(payload,'$.source')='current-read' OR (json_extract(payload,'$.source')='before-effect' AND json_extract(payload,'$.action')='request-delivery')) ORDER BY seq`,
});
export function buildSnapshot(query,ids,historical=[]){
  for(const key of ['runId','workId','projectId','teamId'])assert(uuid.test(ids[key]));
  assert.equal(typeof query,'function');
  const q=(key,value=ids.runId)=>query(key,snapshotQueries[key].includes('?')?[value]:[]);
  const run=one(q('run'),'original WorkRun');
  assert.deepEqual([run.id,run.work_id,run.project_id,run.team_id],[ids.runId,ids.workId,ids.projectId,ids.teamId]);
  const lead=one(q('lead'),'original accepted L');
  const now=q('attempts');
  const seen=new Set();
  assert(now.every(a=>!seen.has(a.id)&&seen.add(a.id)));
  const latest=new Map(now.map(a=>[a.node_key,a.id]));
  const attempts=now.map(a=>({...a,is_current:latest.get(a.node_key)===a.id}));
  const journal=q('journal').map(({payload_json,...e})=>({...e,payload:JSON.parse(payload_json)}));
  const reviews=q('reviews').map(({dimensions_json,...e})=>({...e,dimensions:JSON.parse(dimensions_json)}));
  const artifacts=q('artifacts').map(({git_proof_json,...e})=>({...e,git:git_proof_json?JSON.parse(git_proof_json):null,current:e.current_version_id===e.id}));
  const delegations=q('delegations');
  const results=q('results').map(({proof_json,...result})=>{
    const proof=JSON.parse(proof_json);
    const consumed=journal.find(e=>e.kind==='actual-result-consumed'&&e.causation_id===result.consumer_receipt_id&&e.payload.resultReceiptId===result.id);
    const relation=delegations.find(d=>d.child_task_id===result.task_id&&d.agent_attempt_id===proof.key?.attemptId);
    const replay=relation&&journal.find(e=>e.kind==='work-result-delivery-reconciled'&&e.causation_id===relation.notice_id&&e.payload.resultId===result.id);
    const nativeNotice=relation?.notice_status==='completed'&&!!relation.notice_native&&!!relation.notice_ended;
    const coalesced=!!relation&&replay?.payload?.deliveryReceiptId&&replay.payload.delegationId===relation.delegation_id&&
      replay.payload.priorNoticeStatus==='accepted'&&relation.notice_status==='canceled'&&relation.notice_error==='BOT_RESULT_ALREADY_DELIVERED'&&
      !relation.notice_run&&!relation.notice_native&&!relation.notice_started&&!relation.notice_admissions&&!relation.notice_budgets;
    const explained=!!relation&&replay?.payload?.deliveryReceiptId&&replay.payload.delegationId===relation.delegation_id&&
      ['completed','failed','canceled','interrupted'].includes(replay.payload.priorNoticeStatus)&&relation.notice_status===replay.payload.priorNoticeStatus&&!!relation.notice_ended;
    return {...result,key:proof.key,full:proof.fullOutput?.complete===true,proof,
      retained_verified:!!consumed&&consumed.payload.consumer?.kind==='attempt-terminal'&&proof.fullOutput?.complete===true,
      closed_original_notice:relation?.delivery_state==='delivered'&&!!(nativeNotice||coalesced||explained)};
  });
  const after=q('bad'),prior=historical.map(row=>after.find(x=>x.attempt_id===row.attempt_id&&x.turn_id===row.turn_id)??null);
  return {run,lead,attempts,reviews,artifacts,journal,results,delegations,activity:one(q('activity'),'runtime activity'),
    originalFailedUnknownBefore:historical,originalFailedUnknownAfter:prior,newFailedUnknown:after,
    toolItems:q('toolItems',lead.task_id),reads:q('reads',lead.task_id).map(({payload,...event})=>({...event,...JSON.parse(payload)}))};
}

export function reportBytes(runtime,projectId,workId,ref){
  ownPrivate(runtime,false);
  assert(uuid.test(ref.id)&&hex.test(ref.digest)&&ref.bytes>0&&ref.bytes<=2*1024*1024);
  assert(uuid.test(projectId)&&uuid.test(workId));
  const owner=sha(JSON.stringify({id:workId,kind:'work',projectId}));
  const path=within(join(runtime,'userData/bot-work-content/objects',owner,ref.id),runtime,true);
  const bytes=readFileSync(path);
  assert.equal(bytes.length,ref.bytes);assert.equal(sha(bytes),ref.digest);
  return bytes;
}
