import assert from 'node:assert/strict';

export function assertAutomaticReview(snapshot,{authorNode,reviewNode,artifact,reviewerId,reviewReceipt}){
 const originalAuthor=snapshot.attempts.filter(row=>row.id===artifact.attempt_id&&row.node_key===authorNode);
 const originalReview=snapshot.attempts.filter(row=>row.node_key===reviewNode);
 assert.equal(originalAuthor.length,1);
 assert.equal(originalReview.length,1,'This approved exact version has only one original independent attempt');
 const [a]=originalAuthor,[b]=originalReview;
 assert.equal(b.ordinal,1);
 assert.equal(b.member_id,reviewerId);
 assert.equal(b.admission_state,'released');
 assert.notEqual(b.member_id,a.member_id);
 assert.equal(b.source_task_id,a.source_task_id);
 assert.equal(b.source_run_id,a.source_run_id);
 assert.equal(b.source_turn_id,a.source_turn_id);
 assert(b.agent_task_id&&b.agent_turn_id&&b.native_turn_id&&b.agent_run_id&&b.native_session&&b.binding_id);
 assert.notEqual(b.agent_task_id,a.agent_task_id);
 assert.notEqual(b.native_session,a.native_session);
 assert.equal(reviewReceipt.attempt_id,b.id);
 assert.equal(reviewReceipt.target_version_id,artifact.id);
 assert.equal(reviewReceipt.target_digest,artifact.digest);
 const evidenceInput=JSON.parse(b.inputs_json).filter(row=>row.kind==='artifact'&&row.artifact.versionId===artifact.id);
 assert.equal(evidenceInput.length,1);
 assert.equal(evidenceInput[0].artifact.digest,artifact.digest);
 const event=(kind,id)=>{
  const found=snapshot.journal.filter(row=>row.kind===kind&&row.causation_id===id);
  assert.equal(found.length,1,kind+' must be a unique original receipt');
  assert.equal(found[0].authority,'host');
  return found[0];
 };
 const published=event('artifact-version-submitted',artifact.id);
 const drained=event('member-admission-released',a.admission_id);
 const terminal=event('native-terminal-verified',a.id);
 const result=snapshot.results.filter(row=>row.attempt_id===a.id&&row.task_id===a.agent_task_id);
 assert.equal(result.length,1);
 assert.equal(result[0].state,'consumed');
 const consumed=event('actual-result-consumed',result[0].consumer_receipt_id);
 assert.equal(consumed.payload.resultReceiptId,result[0].id);
 assert.equal(terminal.payload.actualTurn.turn_id,a.agent_turn_id);
 assert.equal(terminal.payload.actualTurn.status,'completed');
 const registered=event('host-review-registered',b.id);
 const softwareStarts=snapshot.journal.filter(row=>row.kind==='software-verification-started'&&row.authority==='host'&&
  row.payload.input?.check.kind==='author-self-test'&&row.payload.input.target.versionId===artifact.id&&row.payload.commit===artifact.git.commitSha);
 const startIds=new Set(softwareStarts.map(row=>row.id));
 const softwarePass=snapshot.journal.filter(row=>row.kind==='software-verification-finished'&&row.authority==='host'&&
  startIds.has(row.causation_id)&&row.payload.status==='pass'&&row.payload.report&&row.seq<registered.seq);
 assert(softwarePass.length,'Author must have proven the exact version before review registration');
 const handoff=event('handoff-prepared',b.id);
 const dispatch=event('native-dispatch-intent',b.id);
 assert.deepEqual(registered.payload.authors,[a.id]);
 assert.equal(registered.payload.inputDigest,b.input_digest);
 assert.equal(handoff.payload.handoffId,registered.payload.handoffId);
 assert.equal(b.handoff_id,registered.payload.handoffId);
 for(const prior of [published,drained,terminal,consumed])assert(prior.seq<handoff.seq,'B cannot reserve before exact approved author evidence and terminal');
 assert(handoff.seq<registered.seq&&registered.seq<dispatch.seq);
 assert.equal(dispatch.payload.requestKey,b.request_key);
 assert.equal(dispatch.payload.direct,false);
 const m14=snapshot.delegations.filter(row=>row.request_key===b.request_key||row.child_task_id===b.agent_task_id);
 assert.equal(m14.length,1);
 const exactFields=['delegation_id','request_key','parent_task_id','parent_run_id','child_task_id','agent_attempt_id','child_turn_id','access','managed','initiator','original_parent_turn'];
 assert.deepEqual(Object.fromEntries(exactFields.map(key=>[key,m14[0][key]])),{delegation_id:b.delegation_id,request_key:b.request_key,parent_task_id:a.source_task_id,
  parent_run_id:a.source_run_id,child_task_id:b.agent_task_id,agent_attempt_id:b.agent_attempt_id,child_turn_id:b.agent_turn_id,access:'read',managed:1,
  initiator:'host-review',original_parent_turn:a.source_turn_id});
 return {a:{id:a.id,task:a.agent_task_id},b:{id:b.id,task:b.agent_task_id,turn:b.agent_turn_id,native:b.native_turn_id},
  artifact:{id:artifact.id,sha256:artifact.digest},published,drained,terminal,consumed,softwarePass,registered,handoff,dispatch,m14:m14[0],reviewReceipt:reviewReceipt.id};
}
