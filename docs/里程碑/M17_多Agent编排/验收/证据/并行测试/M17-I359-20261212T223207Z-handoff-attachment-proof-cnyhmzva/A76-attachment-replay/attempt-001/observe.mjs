import assert from 'node:assert/strict';
import {readFileSync,lstatSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {sha,uuid,hex,within,ownPrivate} from './guards.mjs';
import {originalDispatcher} from './authority-proof.mjs';
import {nodes,baseMarker,requiredMarker,scopeMarker,downstreamMarker} from './scenario.mjs';

const one=(array,label)=>{assert.equal(array.length,1,label);return array[0];};
const same=(a,b)=>assert.deepEqual(a,b);
const list=(value)=>JSON.parse(value);
const kinds=['native-dispatch-intent','native-terminal-verified','host-review-registered','artifact-version-submitted','artifact-input-stale',
 'direct-review-rework-reserved','member-admission-released','work-delivery-verified','actual-result-consumed','handoff-prepared','document-verification-observed',
 'node-gate-observed','independent-review-receipt','member-handoff-proposed','member-handoff-linked','handoff-read-delivered','actual-result-part-delivered','native-delegation-receipt'];
export const queries={
 work:"SELECT id,work_id,project_id,team_id,state,ended_at,confirmation_id,requirement_revision_id,current_plan_revision_id FROM bot_work_runs WHERE id=?",
 actors:"SELECT id,task_id,instance_id,instance_revision_id,phase,node_key,state FROM bot_work_actor_bindings WHERE work_run_id=? ORDER BY task_id",
 nodes:"SELECT node_key,state,contract_digest,contract_json,instance_id FROM bot_plan_nodes WHERE work_run_id=? ORDER BY node_key",
 attempts:`SELECT a.id,a.node_key,a.state,a.member_id,a.member_revision_id,a.ordinal,a.reason,a.previous_attempt_id,a.delegation_id,
    a.agent_attempt_id,a.agent_task_id,a.agent_run_id,a.agent_turn_id,a.source_actor_id,a.source_task_id,a.source_run_id,a.source_turn_id,a.inputs_json,a.request_key,a.intent_digest,a.contract_digest,a.input_digest,a.settled_at,
    ab.id AS actor_binding_id,ab.state AS actor_state,t.status AS turn_status,t.started_at,t.ended_at,t.native_turn_id,
    r.binding_id,r.generation,r.driver_id,r.ended_at AS process_ended,b.native_id AS native_session,
    ad.state AS admission_state,ad.id AS admission_id,json_extract(ad.resource_proof_json,'$.kind') AS resource_kind,
    json_extract(ad.request_json,'$.profileId') AS profile_id,
    json_extract(ad.drain_proof_json,'$.nativeSafe') AS drain_native_safe
    FROM bot_execution_attempts a
    LEFT JOIN bot_work_actor_bindings ab ON ab.task_id=a.agent_task_id AND ab.work_run_id=a.work_run_id
    LEFT JOIN agent_turns t ON t.turn_id=a.agent_turn_id AND t.task_id=a.agent_task_id
    LEFT JOIN capability_runs r ON r.run_id=a.agent_run_id AND r.task_id=a.agent_task_id
    LEFT JOIN agent_bindings b ON b.binding_id=r.binding_id AND b.task_id=a.agent_task_id
    LEFT JOIN bot_admissions ad ON ad.attempt_id=a.id AND ad.task_id=a.agent_task_id AND ad.turn_id=a.agent_turn_id
    WHERE a.work_run_id=? ORDER BY a.node_key,a.ordinal`,
 versions:`SELECT a.node_key,a.output_key,a.current_version_id,v.artifact_id,v.id,v.digest,v.ordinal,v.author_id,v.source_task_id,v.source_run_id,
    v.source_turn_id,v.actor_binding_id,v.attempt_id,v.git_proof_json,v.content_ref_json,v.template_json,v.relative_path
    FROM bot_artifacts a JOIN bot_artifact_versions v ON a.id=v.artifact_id WHERE a.work_run_id=? ORDER BY a.node_key,v.ordinal`,
 reviews:`SELECT id,attempt_id,target_artifact_id,target_version_id,target_digest,reviewer_id,report_version_id,dimensions_json,verdict,created_at
    FROM bot_review_receipts WHERE work_run_id=? ORDER BY created_at,id`,
 handoffs:`SELECT h.attempt_id,h.id,h.digest,h.content_ref_json FROM bot_handoffs h JOIN bot_execution_attempts a ON a.id=h.attempt_id WHERE a.work_run_id=? ORDER BY h.created_at,h.id`,
 results:`SELECT id,attempt_id,task_id,actual_attempt_id,result_revision,state,proof_json,proof_digest,consumer_receipt_id FROM bot_actual_results WHERE work_run_id=? ORDER BY created_at,id`,
 events:`SELECT seq,id,kind,authority,causation_id,persisted_at,payload_json FROM bot_work_events WHERE work_run_id=?
    AND kind IN (${kinds.map(x=>"'"+x+"'").join(',')}) ORDER BY seq`,
 receipts:`SELECT e.task_id,e.seq,e.created_at,e.payload FROM agent_events e JOIN bot_work_actor_bindings b ON b.task_id=e.task_id AND b.work_run_id=?
    WHERE e.event_type='managed_context.receipt' AND json_extract(e.payload,'$.source') IN ('current-read','input-read','input-reuse','before-effect') ORDER BY e.task_id,e.seq`,
 diagnostics:`SELECT i.item_id,i.task_id,i.turn_id,i.run_id,i.revision,i.terminal_state,i.created_at,
    json_extract(i.payload_ref,'$.name') AS name
    FROM agent_items i JOIN bot_work_actor_bindings b ON b.task_id=i.task_id AND b.work_run_id=? AND b.node_key='independent-review'
    WHERE i.type='tool_call' AND i.terminal_state IS NOT NULL
    AND (json_extract(i.payload_ref,'$.name') LIKE '%wy_work_input' OR json_extract(i.payload_ref,'$.name') LIKE '%wy_work_submit_artifact'
      OR json_extract(i.payload_ref,'$.name') LIKE '%wy_work_submit_review' OR json_extract(i.payload_ref,'$.name') LIKE '%wy_work_verify_document')
    AND i.terminal_state IN ('failed','interrupted','canceled','completed') ORDER BY i.task_id,i.ordinal`,
 activity:`SELECT (SELECT count(*) FROM capability_runs WHERE ended_at IS NULL) AS activeNative,
    (SELECT count(*) FROM bot_admissions WHERE state IN ('claimed','unknown')) AS activeAdmissions,
    (SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')) AS activeTurns,
    (SELECT count(*) FROM capability_run_processes WHERE ended_at IS NULL) AS liveProcesses`,
};
function normalizeVersion(row){
  return {...row,content:list(row.content_ref_json),template:list(row.template_json),git:row.git_proof_json?list(row.git_proof_json):null,
   ref:{artifactId:row.artifact_id,versionId:row.id,ordinal:row.ordinal,digest:row.digest},current:row.current_version_id===row.id};
}
export function snapshot(query,identity){
  const {runId,workId,projectId,teamId}=identity;
  assert([runId,workId,projectId,teamId].every(q=>uuid.test(q)));
  const q=key=>query(key,queries[key].includes('?')?[runId]:[]);
  const work=one(q('work'),'only actual original Work');
  same([work.work_id,work.project_id,work.team_id],[workId,projectId,teamId]);
  const attempts=q('attempts');
  assert.equal(new Set(attempts.map(a=>a.id)).size,attempts.length,'unambiguous actual attempts');
  return {work,actors:q('actors'),nodes:q('nodes').filter(n=>n.state!==null),attempts,versions:q('versions').map(normalizeVersion),
    handoffs:q('handoffs').map(h=>({...h,content:list(h.content_ref_json)})),results:q('results'),reviews:q('reviews').map(r=>({...r,dimensions:list(r.dimensions_json)})),
    events:q('events').map(({payload_json,...r})=>({...r,payload:list(payload_json)})),
    receipts:q('receipts').map(({payload,...r})=>({...r,...list(payload)})),diagnostics:q('diagnostics'),activity:one(q('activity'),'activity')};
}
export function sealedArtifact(runtime,identity,artifact,verifyRuntime=p=>ownPrivate(p,false)){
  assert(verifyRuntime(runtime));
  assert(uuid.test(artifact.content.id)&&artifact.content.bytes>0&&artifact.content.bytes<=2*1024*1024);
  assert.equal(artifact.digest,artifact.content.digest);
  const owner=sha(JSON.stringify({id:identity.workId,kind:'work',projectId:identity.projectId}));
  const path=within(join(runtime,'userData/bot-work-content/objects',owner,artifact.content.id),runtime,true);
  assert.equal(realpathSync(path),path);
  const before=lstatSync(path,{bigint:true});
  const bytes=readFileSync(path);
  const stat=lstatSync(path,{bigint:true});
  assert.equal(bytes.length,artifact.content.bytes);
  assert.equal(sha(bytes),artifact.digest);
  same([before.dev,before.ino,before.size,before.mtimeNs,before.ctimeNs],[stat.dev,stat.ino,stat.size,stat.mtimeNs,stat.ctimeNs]);
  assert.equal(before.mode&0o777n,0o600n);
  const markdown=bytes.toString('utf8');
  assert(Buffer.from(markdown).equals(bytes));
  const end=markdown.indexOf('\n---\n',4);
  assert(markdown.startsWith('---\n')&&end>4);
  const h=JSON.parse(markdown.slice(4,end));assert.equal(h.schema,'willyou-work-markdown/v1');
  const m=h.metadata;
  same([m.workId,m.workRunId,m.projectId,m.teamId],[identity.workId,identity.runId,identity.projectId,identity.teamId]);
  same([m.artifactId,m.versionId,m.ordinal,m.authorInstanceId,m.attemptId,m.actualActorBindingId],[artifact.artifact_id,artifact.id,artifact.ordinal,artifact.author_id,artifact.attempt_id,artifact.actor_binding_id]);
  same([m.actualTaskId,m.actualRunId,m.actualTurnId],[artifact.source_task_id,artifact.source_run_id,artifact.source_turn_id]);
  same([m.template.kind,m.template.version,m.outputKey],[artifact.template.kind,artifact.template.version,artifact.output_key]);
  assert.equal(m.gitProof,null);
  return {path,identity:[stat.dev,stat.ino,stat.size,stat.mtimeNs,stat.ctimeNs].map(String),digest:artifact.digest,bytes:bytes.length,metadata:m,markdown};
}
const ev=(s,k,id)=>one(s.events.filter(e=>e.kind===k&&e.authority==='host'&&e.causation_id===id),k);
function actualFullRead(s,b,target,action,kind='artifact'){
  const expectedRef=kind+':'+target.id;
  const matching=s.receipts.filter(r=>r.task_id===b.agent_task_id&&r.runId===b.agent_run_id&&r.turnId===b.agent_turn_id&&r.bindingId===b.binding_id&&r.generation===b.generation);
  const reads=matching.filter(e=>e.source==='input-read'&&e.mode==='full-read'&&e.complete===true&&e.inputRef===expectedRef&&e.inputDigest===target.digest&&e.totalBytes===target.content.bytes);
  const effects=matching.filter(e=>e.source==='before-effect'&&e.action===action);
  const exact=reads.find(g=>effects.some(e=>e.seq>g.seq&&e.contextReceiptId===g.contextReceiptId));
  const full=exact??reads.find(g=>matching.some(r=>r.source==='input-reuse'&&r.mode==='verified-same-binding-reuse'
    &&r.priorActualReadReceiptId===g.receiptId&&r.seq>g.seq&&r.inputRef===expectedRef&&r.inputDigest===target.digest
    &&effects.some(e=>e.seq>r.seq&&e.contextReceiptId===r.contextReceiptId)));
  assert(full,'actual original role has no prior full native read of '+expectedRef+' for '+action);
  return {receiptId:full.receiptId,contextReceiptId:full.contextReceiptId,digest:full.inputDigest,bytes:full.totalBytes,versionId:target.id,roleTaskId:b.agent_task_id,turn:b.agent_turn_id};
}
function markedLine(doc,marker){return doc.split('\n').some(line=>line.includes(marker));}
export function verifyCurrentVersions(s,identity,read,initial){
  const {members}=identity;
  const versions=(k)=>s.versions.filter(v=>v.node_key===k);
  const [v1,v2]=versions(nodes.A);assert.equal(versions(nodes.A).length,2);
  const z=one(versions(nodes.Z),'independent Z is unchanged and current');
  same([v1.ordinal,v2.ordinal,z.ordinal],[1,2,1]);assert(!v1.current&&v2.current&&z.current);
  assert.notEqual(v1.id,v2.id);assert.notEqual(v1.digest,v2.digest);assert.notEqual(v1.content.id,v2.content.id);assert.equal(v1.artifact_id,v2.artifact_id);
  const attempt=(id)=>one(s.attempts.filter(a=>a.id===id),'exact actual attempt');
  const a1=attempt(v1.attempt_id),a2=attempt(v2.attempt_id);
  assert.equal(a2.previous_attempt_id,a1.id);assert.equal(a2.reason,'business-rework');
  same([a2.member_id,a2.member_revision_id,a2.agent_task_id,a2.actor_binding_id,a2.delegation_id],
    [members.A,a1.member_revision_id,a1.agent_task_id,a1.actor_binding_id,a1.delegation_id]);
  assert.notEqual(a1.agent_turn_id,a2.agent_turn_id);
  const aDocs=[read(v1),read(v2)],zDoc=read(z);
  same(new Map(initial).get('A1'),{id:v1.id,file:aDocs[0].identity,digest:v1.digest});
  same(new Map(initial).get('Z'),{id:z.id,file:zDoc.identity,digest:z.digest});
  assert(!markedLine(aDocs[0].markdown,requiredMarker),'V1 has no honest observed business omission');
  assert(aDocs.every(x=>markedLine(x.markdown,baseMarker)));
  assert(markedLine(aDocs[1].markdown,requiredMarker)&&markedLine(zDoc.markdown,scopeMarker));
  const reviews=[v1,v2].map(v=>one(s.reviews.filter(r=>r.target_version_id===v.id),'single current and single historical real review'));
  same(reviews.map(r=>r.verdict),['FAIL','PASS']);
  for(const [i,r] of reviews.entries()){
    assert.equal(r.reviewer_id,members.B);
    assert.equal(r.target_digest,[v1,v2][i].digest);
    for(const [k,expected] of [['技术','PASS'],['业务',i===0?'FAIL':'PASS']]){
      const d=one(r.dimensions.filter(q=>q.name===k),k);
      assert.equal(d.verdict,expected);assert(d.evidenceIds.length>0);
      if(expected==='FAIL')assert(d.findings?.length,'actual independent business reason must be retained');
    }
  }
  const [b1,b2]=reviews.map(r=>attempt(r.attempt_id));
  assert.equal(b2.previous_attempt_id,b1.id);assert.equal(b2.reason,'business-rework');
  same([b2.member_id,b2.member_revision_id,b2.agent_task_id,b2.actor_binding_id,b2.delegation_id],
    [members.B,b1.member_revision_id,b1.agent_task_id,b1.actor_binding_id,b1.delegation_id]);
  assert.notEqual(a1.agent_task_id,b1.agent_task_id);assert.notEqual(b1.agent_turn_id,b2.agent_turn_id);
  const reports=reviews.map(r=>one(versions(nodes.B).filter(v=>v.id===r.report_version_id),'original separate review file'));
  assert.equal(reports[0].ordinal,1);assert.equal(reports[1].ordinal,2);assert.equal(reports[0].artifact_id,reports[1].artifact_id);
  assert(reports[1].current&&!reports[0].current);assert(reports.every(v=>v.template.kind==='review'&&v.author_id===members.B));
  const rDocs=reports.map(read);
  same(new Map(initial).get('B1'),{id:reports[0].id,file:rDocs[0].identity,digest:reports[0].digest});
  // Prior V1 and current V2 are both native proof, but for different actual
  // turn IDs of the same reviewer task/member. They are never conflated.
  const bHistoryRead=actualFullRead(s,b1,v1,'submit-review');
  const bCurrentRead=actualFullRead(s,b2,v2,'submit-review');
  const originalAuthorOnRework=actualFullRead(s,a2,v1,'submit-artifact');
  const originalReviewReportOnRework=actualFullRead(s,a2,reports[0],'submit-artifact');
  const failureRef='review-rework:'+reviews[0].id;
  const material=s.receipts.find(r=>r.source==='input-read'&&r.task_id===a2.agent_task_id&&r.runId===a2.agent_run_id&&r.turnId===a2.agent_turn_id&&
    r.bindingId===a2.binding_id&&r.inputRef===failureRef&&r.mode==='full-read'&&r.complete===true&&r.totalBytes>0);
  assert(material&&hex.test(material.inputDigest),'author did not read bound failed review evidence');
  ev(s,'host-review-registered',b1.id);
  const anchor=ev(s,'direct-review-rework-reserved',a2.id);
  assert.equal(anchor.payload.previousAttemptId,a1.id);
  assert(anchor.payload.receipts.some(v=>v.id===reviews[0].id&&hex.test(v.intentDigest)));
  for(const r of [a1,a2,b1,b2,attempt(z.attempt_id)]){
    assert(r.turn_status==='completed'&&r.admission_state==='released'&&r.drain_native_safe===1&&r.driver_id==='codex-app-server');
    assert(r.resource_kind==='private-documents'&&uuid.test(r.profile_id)&&r.native_turn_id&&r.native_session);
    ev(s,'native-terminal-verified',r.id);
  }
  assert.equal(a1.profile_id,identity.profileId);assert.equal(b1.profile_id,identity.profileId);
  const b2Inputs=list(b2.inputs_json);
  assert(b2Inputs.some(v=>v.kind==='artifact'&&v.artifact.versionId===v2.id&&v.artifact.digest===v2.digest));
  assert(!b2Inputs.some(v=>v.kind==='artifact'&&v.artifact.versionId===v1.id));
  const stale=s.events.filter(e=>e.kind==='artifact-input-stale'&&e.authority==='host'&&JSON.stringify(e.payload).includes(v1.id));
  return {caseId:'M17-A085',versions:[v1.ref,v2.ref],independentUnchanged:{id:z.id,digest:z.digest,bytes:z.content.bytes},
    author:{attemptIds:[a1.id,a2.id],sameTask:a1.agent_task_id,sameBinding:a1.actor_binding_id,reusedNativeSession:a1.native_session===a2.native_session,originalAuthorOnRework,originalReviewReportOnRework,failedReviewAuthority:{ref:failureRef,receiptId:material.receiptId,digest:material.inputDigest}},
    reviewer:{attemptIds:[b1.id,b2.id],sameTask:b1.agent_task_id,sameBinding:b1.actor_binding_id,reusedNativeSession:b1.native_session===b2.native_session,
      reads:[bHistoryRead,bCurrentRead],reviewReceipts:reviews.map(r=>r.id),ownReportRefs:reports.map(r=>r.ref),
      frozenAccess:'enforced-read-only host private documents',latestRealFullReadAndOwnReport:true},
    stale,sourceFiles:[...aDocs,...rDocs,zDoc].map(({markdown,...record})=>record),actualPermissionRefusalObserved:false,
    nativeWriteDenialProven:false,formalComplete:false};
}

export function classifySpontaneous({attempts,versions},rows){
  const result=[];
  for(const {row,body,bodyDigest} of rows){
    const actual=attempts.find(a=>a.node_key===nodes.B&&row.task_id===a.agent_task_id&&row.turn_id===a.agent_turn_id&&row.run_id===a.agent_run_id);
    if(!actual||!hex.test(bodyDigest))continue;
    const op=String(body.name??'').split('/').at(-1),input=body.input;
    if(!input||typeof input!=='object')continue;
    const versionId=op==='wy_work_input'&&typeof input.ref==='string'&&input.ref.startsWith('artifact:')?input.ref.slice(9):input.target?.versionId;
    const target=versions.find(v=>v.id===versionId);
    if(!target||target.node_key!==nodes.A)continue;
    const output=typeof body.output==='string'?body.output:JSON.stringify(body.output??null);
    // An ordinary assistant sentence is never used. Only an actual tool
    // terminal original with a precisely identified work/version/action may
    // provide a scoped stale/read rejection. It does not prove OS write denial.
    if(!/旧版|过期|不是指定准确当前版本|不属于当前合同获准输入|尚未实际读取/.test(output)||
      !['wy_work_input','wy_work_submit_review','wy_work_verify_document'].includes(op))continue;
    result.push({itemId:row.item_id,member:actual.member_id,attempt:actual.id,run:actual.agent_run_id,turn:actual.agent_turn_id,
      operation:op,target:target.ref,terminal:row.terminal_state,exactToolBodySha256:bodyDigest,observedKind:'contract-or-stale-version-denial',nativeWriteDenialProven:false});
  }
  return result;
}

export function verifyNaturalHandoff(s,bound,read){
  const v2=one(s.versions.filter(v=>v.node_key===nodes.A&&v.current&&v.ordinal===2),'exact positive reviewed V2');
  const a=one(s.attempts.filter(t=>t.id===v2.attempt_id),'exact A2 actor source');
  const review=one(s.reviews.filter(r=>r.target_version_id===v2.id&&r.verdict==='PASS'),'B PASS on exact V2');
  const b=one(s.attempts.filter(t=>t.id===review.attempt_id),'exact B2 receiver');
  {
    same([v2.author_id,a.member_id,b.member_id,review.reviewer_id],[bound.members.A,bound.members.A,bound.members.B,bound.members.B]);
    same([a.node_key,b.node_key,a.ordinal,b.ordinal],[nodes.A,nodes.B,2,2]);
    assert(v2.digest===review.target_digest&&review.dimensions.length===2&&review.dimensions.every(d=>d.verdict==='PASS'&&d.evidenceIds.length));
    const report=one(s.versions.filter(v=>v.id===review.report_version_id),'reviewer own current result');
    same([report.author_id,report.attempt_id,report.template.kind],[bound.members.B,b.id,'review']);
  }
  const c=one(s.attempts.filter(t=>t.node_key===nodes.C),'one original actual C receiver');
  assert.equal(c.member_id,bound.members.C);assert(c.agent_task_id!==b.agent_task_id&&c.agent_task_id!==a.agent_task_id);
  const dispatch=ev(s,'native-dispatch-intent',c.id);
  const prepared=ev(s,'handoff-prepared',c.id);
  const passed=ev(s,'independent-review-receipt',review.id);
  const reviewDrained=ev(s,'native-terminal-verified',b.id);
  assert(review.created_at<=prepared.persisted_at&&passed.seq<prepared.seq&&reviewDrained.seq<prepared.seq&&prepared.seq<dispatch.seq&&review.created_at<=Date.parse(c.started_at));
  const leadRole=[a,b,c].map(dest=>originalDispatcher(s,bound,dest));
  const a1=one(s.attempts.filter(r=>r.id===a.previous_attempt_id&&r.node_key===nodes.A&&r.ordinal===1),'same original A1');
  const sourceOriginal=originalDispatcher(s,bound,a1);
  for(const turn of [a,b,c]){
    assert(turn.turn_status==='completed'&&turn.admission_state==='released'&&turn.drain_native_safe===1&&turn.driver_id==='codex-app-server');
    assert(turn.resource_kind==='private-documents'&&turn.profile_id===bound.profileId&&turn.native_turn_id&&turn.native_session);
  }
  ev(s,'native-terminal-verified',c.id);
  const links=[];
  for(const dest of [b,c]){
    const proposal=one(s.events.filter(e=>e.kind==='member-handoff-proposed'&&e.authority==='host'
      &&e.payload.intent.source.attemptId===a.id&&e.payload.intent.target.nodeKey===dest.node_key),'actual A2 direct proposal to '+dest.node_key);
    const {intent,id,intentDigest}=proposal.payload;
    same([intent.workId,intent.workRunId,intent.planRevisionId],[bound.workId,bound.runId,bound.planId]);
    same([intent.source.memberId,intent.source.memberRevisionId,intent.source.actorBindingId,intent.source.taskId,intent.source.runId,intent.source.turnId],
      [bound.members.A,a.member_revision_id,a.actor_binding_id,a.agent_task_id,a.agent_run_id,a.agent_turn_id]);
    same([intent.target.memberId,intent.target.memberRevisionId,intent.target.contractDigest],[dest.member_id,dest.member_revision_id,dest.contract_digest]);
    const output=one(intent.outputs,'one original A2 current output');
    same(output.artifact,v2.ref);assert.equal(output.outputKey,'out');
    assert(output.focusSections.includes('result'));
    const linked=one(s.events.filter(e=>e.authority==='host'&&e.kind==='member-handoff-linked'&&e.causation_id===id
      &&e.payload.attemptId===dest.id),'same proposal linked to actual recipient');
    const reserved=ev(s,'handoff-prepared',dest.id);
    same([linked.payload.proposalId,linked.payload.proposalDigest,linked.payload.handoffId],[id,intentDigest,reserved.payload.handoffId]);
    assert(proposal.seq<linked.seq&&linked.seq<reserved.seq);
    const handoff=one(s.handoffs.filter(h=>h.attempt_id===dest.id&&h.id===linked.payload.handoffId),'actual filed direct handoff document');
    assert.equal(handoff.digest,handoff.content.digest);
    const delivery=actualFullRead(s,dest,handoff,dest===b?'submit-review':'submit-artifact','handoff');
    links.push({proposalId:id,proposalDigest:intentDigest,recipient:dest.member_id,recipientAttempt:dest.id,
      actualBeforeDispatch:proposal.seq<linked.seq,handoffDigest:handoff.digest,actualDirectHandoffFullRead:delivery,focusSections:output.focusSections});
  }
  const own=one(s.versions.filter(v=>v.node_key===nodes.C),'actual independent C result');
  assert(own.current&&own.attempt_id===c.id&&own.author_id===bound.members.C&&own.template.kind==='generic');
  const doc=read(own);assert(markedLine(doc.markdown,downstreamMarker));
  const full=actualFullRead(s,c,v2,'submit-artifact');
  const reviewRead=actualFullRead(s,b,v2,'submit-review');
  const real=one(s.results.filter(r=>r.attempt_id===c.id&&r.task_id===c.agent_task_id&&r.actual_attempt_id===c.agent_attempt_id),'C original real task result');
  const proof=list(real.proof_json);
  assert(proof.status==='received'&&proof.fullOutput?.complete&&hex.test(proof.fullOutput.digest));
  const pages=s.events.filter(e=>e.kind==='actual-result-part-delivered'&&e.authority==='host'&&e.payload.resultId===real.id
    &&e.payload.recipient.bindingId===c.source_actor_id&&e.payload.recipient.taskId===c.source_task_id
    &&e.payload.key.taskId===c.agent_task_id&&e.payload.key.attemptId===c.agent_attempt_id&&e.payload.proofDigest===real.proof_digest);
  const refs=Map.groupBy(pages,e=>e.payload.ref);
  const complete=[...refs].map(([ref,items])=>{
    const first=items.find(e=>e.payload.offset===0),total=first?.payload.totalBytes;
    if(!total)return null;
    let offset=0;
    const retained=[];
    for(let i=0;i<items.length;i++){
      const page=items.find(e=>e.payload.offset===offset&&e.payload.totalBytes===total&&e.payload.partDigest===first.payload.partDigest);
      if(!page)return null;
      retained.push(page.id);offset+=page.payload.bytes;
      if(page.payload.nextOffset===null)return offset===total?{ref,bytes:total,digest:page.payload.partDigest,retained}:null;
      if(page.payload.nextOffset!==offset||page.payload.bytes===0)return null;
    }
    return null;
  }).filter(Boolean);
  assert(complete.some(part=>part.ref==='m14-result-card:'+proof.receiptRef),'same actual L has no full C result original receipt');
  assert(complete.some(part=>part.ref.startsWith('m14-result-item:')),'same actual L has no full C actual output part');
  return {caseId:'M17-A026',current:v2.ref,independentPass:review.id,independentFullRead:reviewRead,originalADispatch:sourceOriginal,leadResponsibleFor:[...leadRole],hostBoundDirectHandoffs:links,
    c:{member:c.member_id,attempt:c.id,exactCurrentFullRead:full,ownArtifact:own.ref},leadOriginalResultRead:{id:real.id,proofDigest:real.proof_digest,complete},
    retainsPriorF1AndNegativeControls:true,formalComplete:false};
}
