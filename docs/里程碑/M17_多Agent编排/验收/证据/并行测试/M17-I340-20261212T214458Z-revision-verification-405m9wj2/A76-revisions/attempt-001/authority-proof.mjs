import assert from 'node:assert/strict';
import {hex,uuid} from './guards.mjs';

const one=(rows,name)=>{assert.equal(rows.length,1,name);return rows[0];};
const eq=assert.deepEqual;
const host=(events,kind,id)=>one(events.filter(e=>e.kind===kind&&e.authority==='host'&&e.causation_id===id),kind);
export function originalDispatcher(s,bound,attempt){
  const owner=one(s.actors.filter(r=>r.instance_id===bound.members.L&&r.node_key===null&&r.phase==='accepted'),'exact confirmed Lead');
  const node=one(s.nodes.filter(r=>r.node_key===attempt.node_key),'same sealed node');
  assert([attempt.source_actor_id,attempt.source_task_id,attempt.source_run_id,attempt.source_turn_id].every(v=>uuid.test(v)));
  eq([attempt.source_actor_id,attempt.source_task_id],[owner.id,owner.task_id]);
  eq([attempt.member_id,attempt.contract_digest],[node.instance_id,node.contract_digest]);
  eq([s.work.confirmation_id,s.work.requirement_revision_id,s.work.current_plan_revision_id],[bound.confirmationId,bound.requirementId,bound.planId]);
  assert(hex.test(attempt.contract_digest)&&hex.test(attempt.input_digest)&&hex.test(attempt.intent_digest));
  assert(attempt.request_key);
  const lane=host(s.events,'handoff-prepared',attempt.id);
  const dispatch=host(s.events,'native-dispatch-intent',attempt.id);
  const acceptance=host(s.events,'native-delegation-receipt',attempt.id);
  eq([lane.payload.requestKey,dispatch.payload.requestKey,acceptance.payload.requestKey],[attempt.request_key,attempt.request_key,attempt.request_key]);
  eq([lane.payload.contractDigest,lane.payload.inputDigest],[attempt.contract_digest,attempt.input_digest]);
  eq([acceptance.payload.delegationId,acceptance.payload.agentAttemptId,acceptance.payload.childTaskId],[attempt.delegation_id,attempt.agent_attempt_id,attempt.agent_task_id]);
  assert(lane.seq<dispatch.seq&&dispatch.seq<acceptance.seq&&!dispatch.payload.direct);
  const controlled=s.receipts.filter(e=>e.task_id===owner.task_id&&e.runId===attempt.source_run_id&&e.turnId===attempt.source_turn_id&&
    e.source==='before-effect'&&e.action==='dispatch'&&e.nativeTurnId&&e.bindingId&&e.contextReceiptId);
  const prior=controlled.filter(e=>Date.parse(e.created_at)<=dispatch.persisted_at).at(-1);
  assert(prior,'Lead real managed dispatch receipt unavailable');
  return {lead:owner.instance_id,leadRevision:owner.instance_revision_id,leadActor:owner.id,actualParentTask:owner.task_id,
    actualParentRun:attempt.source_run_id,actualParentTurn:attempt.source_turn_id,actualParentNativeTurn:prior.nativeTurnId,
    requirementId:bound.requirementId,confirmationId:bound.confirmationId,planId:bound.planId,
    node:attempt.node_key,attemptId:attempt.id,assignee:attempt.member_id,contractDigest:attempt.contract_digest,inputDigest:attempt.input_digest,
    handoffId:lane.payload.handoffId,dispatchEvent:dispatch.id,managedEffectReceipt:prior.receiptId,
    durableDelegationAcceptance:acceptance.id,clientRequestKey:attempt.request_key};
}
export function mayAskNormalQuit(current,active,allowedQueued){
  return current.every(row=>allowedQueued.includes(row.turn_id)&&row.status==='accepted'&&!row.run_id&&!row.native_turn_id&&!row.started_at)
    &&active.every(row=>row.state==='active'&&Number.isSafeInteger(row.pid)&&row.pid>1);
}
export function assertObservedExit(cleanup,expectedPid,rendererPort){
  eq(cleanup.exit,{pid:expectedPid,code:0,signal:null});
  assert(cleanup.quitAcknowledged===true&&cleanup.stopped?.state==='stopped');
  assert(Number.isSafeInteger(rendererPort)&&rendererPort>1024);
  assert(Object.keys(cleanup.ports).length>=2&&cleanup.ports[rendererPort]==='ECONNREFUSED'&&Object.values(cleanup.ports).every(s=>s==='ECONNREFUSED'));
  assert(cleanup.stoppedNative.every(p=>p.after.state==='stopped'));
  assert(cleanup.wal===false&&cleanup.shm===false&&cleanup.journal===false);
}
