import assert from 'node:assert/strict';

export const id=/^[a-z0-9_-]{5,128}$/i;
const key=value=>{assert.match(value,id);return `'${value}'`;};
const one=(list,message)=>(assert.equal(list.length,1,message),list[0]);
export const contents={SPEC:'A029_B037_SPEC_V1',VALUE:'A029_B037_RESULT_17',AFTER:'A029_B037_DELIVERED_17'};
export const nodes={author:'author-note',review:'independent-review',after:'approved-delivery-note'};
export const queries={
 run:r=>`SELECT r.id,r.work_id,r.project_id,r.team_id,r.state,r.current_plan_revision_id AS plan_id,r.requirement_revision_id,r.requirement_digest,r.confirmation_id,s.snapshot_json FROM bot_work_runs r JOIN bot_team_execution_snapshots s ON s.id=r.snapshot_id AND s.work_run_id=r.id WHERE r.id=${key(r)}`,
 attempts:r=>`SELECT a.id,a.node_key,a.state,a.member_id,a.member_revision_id,a.input_digest,a.inputs_json,a.ordinal,a.request_key,a.delegation_id,a.agent_attempt_id,a.source_task_id,a.source_run_id,a.source_turn_id,a.source_actor_id,a.agent_task_id,a.agent_run_id,a.agent_turn_id,t.status AS turn_state,t.native_turn_id,r.binding_id,b.native_id AS native_session,r.driver_id,b.profile_id,r.pid,r.process_started_at AS birth,ad.id AS admission_id,ad.state AS admission_state,json_extract(ad.request_json,'$.model') AS model,json_extract(ad.request_json,'$.effort') AS effort,json_extract(ad.resource_proof_json,'$.kind') AS scope,h.id AS handoff_id FROM bot_execution_attempts a LEFT JOIN agent_turns t ON t.turn_id=a.agent_turn_id AND t.task_id=a.agent_task_id AND t.run_id=a.agent_run_id LEFT JOIN capability_runs r ON r.run_id=a.agent_run_id AND r.task_id=a.agent_task_id LEFT JOIN agent_bindings b ON b.binding_id=r.binding_id AND b.task_id=a.agent_task_id LEFT JOIN bot_admissions ad ON ad.attempt_id=a.id AND ad.task_id=a.agent_task_id AND ad.turn_id=a.agent_turn_id LEFT JOIN bot_handoffs h ON h.attempt_id=a.id AND h.work_id=a.work_id WHERE a.work_run_id=${key(r)} ORDER BY a.created_at,a.id`,
 actors:r=>`SELECT id,instance_id,task_id,phase,node_key FROM bot_work_actor_bindings WHERE work_run_id=${key(r)} ORDER BY id`,
 journal:r=>`SELECT seq,id,kind,authority,causation_id,payload_json FROM bot_work_events WHERE work_run_id=${key(r)} AND kind IN ('artifact-version-submitted','document-validation-executed','actual-evidence-registered','member-admission-released','native-terminal-verified','actual-result-consumed','handoff-prepared','host-review-registered','native-dispatch-intent','independent-review-receipt','work-delivery-verified','work-delivery-requested') ORDER BY seq`,
 versions:r=>`SELECT a.node_key,a.output_key,a.current_version_id,v.artifact_id,v.id,v.digest,v.ordinal,v.author_id,v.attempt_id,v.source_task_id,v.source_run_id,v.source_turn_id,v.git_proof_json,v.template_json FROM bot_artifacts a JOIN bot_artifact_versions v ON v.artifact_id=a.id WHERE a.work_run_id=${key(r)} ORDER BY a.node_key,v.ordinal`,
 evidence:r=>`SELECT id,attempt_id,origin_task_id,origin_run_id,origin_turn_id,original_operation_id,proof_json FROM bot_operation_evidence WHERE work_run_id=${key(r)} ORDER BY created_at,id`,
 results:r=>`SELECT id,attempt_id,task_id,state,consumer_receipt_id FROM bot_actual_results WHERE work_run_id=${key(r)} ORDER BY rowid`,
 reviews:r=>`SELECT id,attempt_id,target_version_id,target_digest,reviewer_id,report_version_id,dimensions_json,verdict FROM bot_review_receipts WHERE work_run_id=${key(r)} ORDER BY created_at,id`,
 delegations:r=>`SELECT d.delegation_id,d.request_key,d.parent_task_id,d.parent_run_id,d.child_task_id,d.access, json_extract(d.target_json,'$.managed') AS managed,m.attempt_id AS agent_attempt_id,m.child_turn_id,json_extract(m.input_ref,'$.initiator') AS initiator,json_extract(m.input_ref,'$.parentTurnId') AS original_parent_turn FROM agent_delegations d JOIN agent_delegation_attempts m ON m.delegation_id=d.delegation_id WHERE d.parent_task_id IN (SELECT source_task_id FROM bot_execution_attempts WHERE work_run_id=${key(r)}) OR d.parent_task_id IN (SELECT agent_task_id FROM bot_execution_attempts WHERE work_run_id=${key(r)}) ORDER BY d.rowid,m.ordinal`,
 fullReads:r=>`SELECT ae.seq,json_extract(ae.payload,'$.receiptId') AS receiptId,json_extract(ae.payload,'$.taskId') AS taskId,json_extract(ae.payload,'$.runId') AS runId,json_extract(ae.payload,'$.turnId') AS turnId,json_extract(ae.payload,'$.bindingId') AS bindingId,json_extract(ae.payload,'$.nativeSessionId') AS nativeSession,json_extract(ae.payload,'$.inputRef') AS inputRef,json_extract(ae.payload,'$.inputDigest') AS inputDigest,json_extract(ae.payload,'$.source') AS source,json_extract(ae.payload,'$.complete') AS complete,json_extract(ae.payload,'$.bytes') AS bytes,json_extract(ae.payload,'$.totalBytes') AS totalBytes FROM agent_events ae WHERE ae.task_id IN (SELECT agent_task_id FROM bot_execution_attempts WHERE work_run_id=${key(r)}) AND ae.event_type='managed_context.receipt' AND json_extract(ae.payload,'$.source')='input-read' ORDER BY ae.task_id,ae.seq`,
 third:(r,c)=>`SELECT (SELECT count(*) FROM bot_work_actor_bindings WHERE work_run_id=${key(r)} AND instance_id=${key(c)}) AS actors,(SELECT count(*) FROM bot_execution_attempts WHERE work_run_id=${key(r)} AND member_id=${key(c)}) AS attempts,(SELECT count(*) FROM bot_admissions WHERE work_run_id=${key(r)} AND member_id=${key(c)}) AS admissions,(SELECT count(*) FROM bot_budget_operations WHERE work_run_id=${key(r)} AND json_extract(input_json,'$.memberId')=${key(c)}) AS budget`,
};
const json=value=>typeof value==='string'?JSON.parse(value):value;
export function captureSnapshot(read,runId,C) {
  return Object.fromEntries(Object.entries(queries).map(([name,query])=>{
    const db=read(query(runId,C));
    return [name,name==='journal'?db.map(({payload_json:payload,...event})=>({...event,payload:json(payload)})):db];
  }));
}
const artifactRef=v=>({artifactId:v.artifact_id,versionId:v.id,ordinal:v.ordinal,digest:v.digest});
export function finalProof(s,expected) {
  const {A,B,C,D,L,scope,planId,ruleRevisionId,model,confirmedSpec}=expected;
  const run=one(s.run,'same original formal Work');
  assert.deepEqual([run.id,run.work_id,run.project_id,run.team_id,run.plan_id],[scope.workRunId,scope.workId,scope.projectId,scope.teamId,planId]);
  assert.equal(run.state,'delivered');
  assert.equal(run.requirement_revision_id,confirmedSpec.revisionId);
  assert.equal(run.requirement_digest,confirmedSpec.requirementDigest);
  const team=json(run.snapshot_json).team;
  assert.equal(team.leadInstanceId,L);
  assert.equal(team.ruleRevision.id,ruleRevisionId);
  const member=who=>one(team.allMemberBindings.filter(x=>x.id===who),'exact frozen member');
  assert.deepEqual(member(A).review,{kind:'required',reviewerInstanceId:B});
  assert.deepEqual(member(B).review,{kind:'required',reviewerInstanceId:C});
  assert.deepEqual(member(A).config.model,member(B).config.model);
  assert.deepEqual(member(A).config.model,model);
  assert.deepEqual(s.third,[{actors:0,attempts:0,admissions:0,budget:0}]);
  assert.equal(s.attempts.length,3);
  const task=(node,who)=>{
    const a=one(s.attempts.filter(x=>x.node_key===node),'one original per node');
    assert.equal(a.member_id,who);
    assert.equal(a.member_revision_id,member(who).revisionId);
    assert.equal(a.ordinal,1);
    assert.deepEqual([a.state,a.turn_state,a.admission_state,a.scope],['completed','completed','released','private-documents']);
    for(const k of ['agent_task_id','agent_run_id','agent_turn_id','native_turn_id','native_session','binding_id']) assert(a[k],k);
    assert.deepEqual([a.profile_id,a.model,a.effort],[member(who).config.model.profileId,member(who).config.model.model,member(who).config.model.effort]);
    return a;
  };
  const a=task(nodes.author,A),b=task(nodes.review,B),d=task(nodes.after,D);
  for(const k of ['agent_task_id','native_session','agent_turn_id','binding_id']) assert.equal(new Set([a[k],b[k],d[k]]).size,3,k);
  for(const member of [a,d]) {
    const leader=one(s.actors.filter(x=>x.id===member.source_actor_id),'actual L actor binding under the same original Work');
    assert.deepEqual([leader.instance_id,leader.task_id,leader.phase,leader.node_key],[L,member.source_task_id,'accepted',null]);
  }
  assert.equal(a.driver_id,'codex-app-server');
  assert.equal(a.driver_id,b.driver_id);
  for(const k of ['source_task_id','source_run_id','source_turn_id','source_actor_id']) assert.equal(b[k],a[k],k);
  assert.equal(s.versions.length,3);
  const art=(task,kind,label)=>{
    const v=one(s.versions.filter(x=>x.node_key===task.node_key),label);
    assert.equal(v.id,v.current_version_id);
    assert.equal(v.ordinal,1);
    assert.equal(v.author_id,task.member_id);
    assert.equal(v.attempt_id,task.id);
    assert.deepEqual([v.source_task_id,v.source_run_id,v.source_turn_id],[task.agent_task_id,task.agent_run_id,task.agent_turn_id]);
    assert.equal(v.git_proof_json,null);
    const type=json(v.template_json);
    assert.equal(type.kind,kind);
    assert.equal(type.version,1);
    return v;
  };
  const v=art(a,'generic','real current author V1'),reviewReport=art(b,'review','independent report'),final=art(d,'generic','current downstream artifact');
  const vRef=artifactRef(v);
  for(const x of [b,d]) {
    const data=one(json(x.inputs_json).filter(i=>i.kind==='artifact'&&i.artifact.artifactId===v.artifact_id),'exact current supplied artifact');
    assert.deepEqual(data.artifact,vRef);
  }
  const event=(kind,causation)=>{
    const e=one(s.journal.filter(r=>r.kind===kind&&r.causation_id===causation),kind);
    assert.equal(e.authority,'host');return e;
  };
  const published=event('artifact-version-submitted',v.id);
  const aReleased=event('member-admission-released',a.admission_id);
  const bReleased=event('member-admission-released',b.admission_id);
  const terminal=t=>{
    const e=event('native-terminal-verified',t.id);
    assert.equal(e.payload.actualTurn?.turn_id,t.agent_turn_id);
    assert.equal(e.payload.actualTurn?.status,'completed');return e;
  };
  const aDone=terminal(a),bDone=terminal(b),dDone=terminal(d);
  const oldResult=one(s.results.filter(x=>x.attempt_id===a.id&&x.task_id===a.agent_task_id),'exact A original result');
  assert.equal(oldResult.state,'consumed');
  const consumed=event('actual-result-consumed',oldResult.consumer_receipt_id);
  assert.equal(consumed.payload.resultReceiptId,oldResult.id);
  const validated=s.journal.filter(e=>e.kind==='document-validation-executed'&&e.authority==='host'&&e.payload.attemptId===a.id&&e.payload.fact?.kind==='validation'&&e.payload.fact?.status==='pass'&&isSame(e.payload.fact.target,vRef));
  const self=one(validated,'A native actual author validation of exact V1');
  assert.deepEqual(self.payload.source,{taskId:a.agent_task_id,runId:a.agent_run_id,turnId:a.agent_turn_id});
  const aProof=one(s.evidence.filter(e=>e.attempt_id===a.id&&e.original_operation_id==='document-check:'+self.id),'A current original structured evidence');
  const aRegistered=event('actual-evidence-registered',aProof.id);
  const aHandoff=event('handoff-prepared',a.id), aDispatch=event('native-dispatch-intent',a.id);
  const bHandoff=event('handoff-prepared',b.id), bRegistered=event('host-review-registered',b.id), bDispatch=event('native-dispatch-intent',b.id);
  assert.equal(s.journal.filter(e=>e.kind==='host-review-registered').length,1);
  assert.deepEqual(bRegistered.payload.authors,[a.id]);
  assert.equal(bRegistered.payload.handoffId,bHandoff.payload.handoffId);
  assert.equal(bRegistered.payload.handoffId,b.handoff_id);
  assert.equal(bRegistered.payload.inputDigest,b.input_digest);
  assert.equal(bDispatch.payload.requestKey,b.request_key);
  assert.equal(bDispatch.payload.direct,false);
  assert(aHandoff.seq<aDispatch.seq&&aDispatch.seq<published.seq);
  for(const before of [published,self,aRegistered,aReleased,aDone,consumed]) assert(before.seq<bHandoff.seq,'automatic B cannot precede verified author, document and result');
  assert(bHandoff.seq<bRegistered.seq&&bRegistered.seq<bDispatch.seq);
  const delegation=t=>one(s.delegations.filter(r=>r.request_key===t.request_key&&r.child_task_id===t.agent_task_id),'exact M14 delegate');
  const aDelegate=delegation(a),bDelegate=delegation(b),dDelegate=delegation(d);
  assert.equal(s.delegations.length,3);
  assert.equal(aDelegate.parent_task_id,a.source_task_id);
  assert.equal(aDelegate.parent_run_id,a.source_run_id);
  assert.notEqual(aDelegate.initiator,'host-review');
  assert.deepEqual(bDelegate,{delegation_id:b.delegation_id,request_key:b.request_key,parent_task_id:a.source_task_id,parent_run_id:a.source_run_id,
    child_task_id:b.agent_task_id,access:'read',managed:1,agent_attempt_id:b.agent_attempt_id,child_turn_id:b.agent_turn_id,initiator:'host-review',original_parent_turn:a.source_turn_id});
  assert.notEqual(dDelegate.initiator,'host-review');
  const full=(token,digest,t)=>{
    const rows=s.fullReads.filter(r=>r.taskId===t.agent_task_id&&r.runId===t.agent_run_id&&r.turnId===t.agent_turn_id&&r.inputRef===token&&r.inputDigest===digest&&r.complete===1&&r.bytes>0&&r.bytes===r.totalBytes);
    assert(rows.length>0,'exact actual full read '+token);
    const read=rows[0];assert.equal(read.bindingId,t.binding_id);assert.equal(read.nativeSession,t.native_session);return read;
  };
  const bV1=full('artifact:'+v.id,v.digest,b);
  const bSpec=full(confirmedSpec.ref,confirmedSpec.contentDigest,b);
  const dV1=full('artifact:'+v.id,v.digest,d);
  const verdict=one(s.reviews,'sole formal independent verdict; C did not review the report');
  assert.deepEqual([verdict.attempt_id,verdict.reviewer_id,verdict.target_version_id,verdict.target_digest,verdict.report_version_id,verdict.verdict],[b.id,B,v.id,v.digest,reviewReport.id,'PASS']);
  const dimensions=json(verdict.dimensions_json);
  assert.equal(dimensions.length,2);
  assert.deepEqual(dimensions.map(x=>x.name).sort(),['业务','技术'].sort());
  assert.equal(new Set(dimensions.flatMap(x=>x.evidenceIds)).size,dimensions.flatMap(x=>x.evidenceIds).length);
  for(const dim of dimensions) {
    assert.equal(dim.verdict,'PASS');
    assert(dim.evidenceIds.length>0);
    assert(dim.evidenceIds.every(id=>s.evidence.some(e=>e.id===id&&e.attempt_id===b.id&&e.origin_task_id===b.agent_task_id&&e.origin_run_id===b.agent_run_id&&e.origin_turn_id===b.agent_turn_id&&json(e.proof_json).observations.some(o=>o.kind==='review-observation'&&isSame(o.target,vRef)&&o.status==='pass'))));
  }
  const bVerdict=event('independent-review-receipt',verdict.id);
  assert(bDispatch.seq<bVerdict.seq&&bVerdict.seq<bDone.seq);
  const dHandoff=event('handoff-prepared',d.id),dDispatch=event('native-dispatch-intent',d.id);
  assert(bDone.seq<dHandoff.seq&&bReleased.seq<dHandoff.seq&&dHandoff.seq<dDispatch.seq);
  const delivered=one(s.journal.filter(e=>e.kind==='work-delivery-verified'&&e.authority==='host'),'one work delivery');
  const requested=one(s.journal.filter(e=>e.kind==='work-delivery-requested'&&e.authority==='host'),'one explicit L delivery');
  assert.equal(requested.payload.source.taskId,a.source_task_id);
  assert(dDone.seq<requested.seq&&requested.seq<delivered.seq);
  return {author:a.id,reviewer:b.id,downstream:d.id,artifact:vRef,reviewReport:artifactRef(reviewReport),downstreamArtifact:artifactRef(final),automaticRegistration:bRegistered.id,reviewReceipt:verdict.id,
    scope,versions:3,versionMatches:true,third:s.third[0],reads:{reviewedVersion:bV1,reviewedSpecification:bSpec,downstreamVersion:dV1},delivery:delivered.id};
}
function isSame(a,b){return a&&b&&a.artifactId===b.artifactId&&a.versionId===b.versionId&&a.ordinal===b.ordinal&&a.digest===b.digest;}
