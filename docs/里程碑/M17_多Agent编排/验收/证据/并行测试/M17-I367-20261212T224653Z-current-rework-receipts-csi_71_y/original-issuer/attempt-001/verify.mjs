import assert from 'node:assert/strict';
import {lstatSync,mkdirSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {join,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

const root='/private/tmp/willyou-current-rework-receipts.csi_71_y';
const source='/private/tmp/willyou-handoff-attachment-proof.cnyhmzva/cold-run.PPpyzL/evidence';
const files=['last-actual-work-checkpoint.json','same-work-accepted.json','first-original-before-v2.json'];
const hex=/^[a-f0-9]{64}$/;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const A='intake-note',B='independent-review',C='approved-intake-summary',Z='contact-scope';
const one=(a,label)=>{assert.equal(a.length,1,label);return a[0];};
const maybe=(a,label)=>{assert(a.length<=1,label);return a[0]??null;};
const eq=assert.deepEqual;
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const digest=v=>sha(JSON.stringify(canonical(v)));
const fields=(x,keys)=>keys.map(k=>x[k]);
function identity(path){
 const s=lstatSync(path,{bigint:true});
 assert(s.isFile()&&!s.isSymbolicLink()&&s.uid===BigInt(process.getuid())&&s.size>0n&&s.size<5_000_000n);
 return [s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs];
}
function readExact(path){
 assert.equal(realpathSync(path),path);
 const before=identity(path);
 const bytes=readFileSync(path);
 assert.deepEqual(identity(path),before,'snapshot changed during single read; retry as a separate capture');
 return {bytes,value:JSON.parse(bytes),sha256:sha(bytes)};
}
function capture(tag){
 const loaded=files.map(name=>readExact(join(source,name)));
 const folder=join(root,tag);
 mkdirSync(folder,{mode:0o700});
 for(let i=0;i<files.length;i++)writeFileSync(join(folder,files[i]),loaded[i].bytes,{flag:'wx',mode:0o600});
 writeFileSync(join(folder,'capture.json'),JSON.stringify({source,time:new Date().toISOString(),
  hashes:Object.fromEntries(files.map((name,i)=>[name,loaded[i].sha256]))},null,2)+'\n',{flag:'wx',mode:0o600});
 return loaded;
}
function readPrivate(tag){
 const folder=join(root,tag);
 assert.equal(realpathSync(folder),folder);
 return files.map(name=>readExact(join(folder,name)));
}
const exactEvent=(s,kind,id)=>maybe(s.events.filter(e=>e.kind===kind&&e.authority==='host'&&e.causation_id===id),kind+' scoped original receipt');
const fullRead=(s,actor,ref,artifact)=>{
 const from=s.receipts.filter(r=>r.task_id===actor.agent_task_id&&r.runId===actor.agent_run_id&&r.turnId===actor.agent_turn_id
   &&r.bindingId===actor.binding_id&&r.generation===actor.generation);
 const closed=from.filter(r=>r.source==='input-read'&&r.mode==='full-read'&&r.complete===true&&r.inputRef===ref&&r.inputDigest===artifact.digest&&r.totalBytes===artifact.content.bytes);
 return closed.map(r=>({seq:r.seq,receiptId:r.receiptId,contextReceiptId:r.contextReceiptId,inputRef:r.inputRef}));
};
function dispatchAuthority(s,a,lead){
 eq([a.source_actor_id,a.source_task_id],[lead.id,lead.task_id]);
 const node=one(s.nodes.filter(n=>n.node_key===a.node_key),'attempt actual sealed node');
 eq([node.instance_id,node.contract_digest],[a.member_id,a.contract_digest]);
 const lane=exactEvent(s,'handoff-prepared',a.id),dispatched=exactEvent(s,'native-dispatch-intent',a.id),accepted=exactEvent(s,'native-delegation-receipt',a.id);
 if(!lane||!dispatched||!accepted)return {attemptId:a.id,node:a.node_key,source:'not-yet-evidenced'};
 eq([lane.payload.requestKey,dispatched.payload.requestKey,accepted.payload.requestKey],[a.request_key,a.request_key,a.request_key]);
 const handoff=one(s.handoffs.filter(h=>h.attempt_id===a.id),'authoritative original handoff');
 eq([lane.payload.contractDigest,lane.payload.inputDigest,lane.payload.handoffId],[a.contract_digest,a.input_digest,handoff.id]);
 eq([accepted.payload.delegationId,accepted.payload.agentAttemptId,accepted.payload.childTaskId],[a.delegation_id,a.agent_attempt_id,a.agent_task_id]);
 assert(lane.seq<dispatched.seq&&dispatched.seq<accepted.seq&&!dispatched.payload.direct);
 const auto=exactEvent(s,'host-review-registered',a.id);
 let actorEvidence;
 if(auto){
   assert(a.node_key===B&&lane.seq<auto.seq&&auto.seq<dispatched.seq);
   eq([auto.payload.inputDigest,auto.payload.handoffId],[a.input_digest,handoff.id]);
   assert(auto.payload.authors.length>0&&auto.payload.authors.every(i=>s.attempts.some(candidate=>candidate.id===i&&candidate.node_key===A)));
   actorEvidence={issuer:'host-automatic-independent-review',registered: auto.id};
 }else{
   const effects=s.receipts.filter(r=>r.task_id===lead.task_id&&r.runId===a.source_run_id&&r.turnId===a.source_turn_id&&r.nativeTurnId&&r.bindingId&&
     r.source==='before-effect'&&r.action==='dispatch'&&Date.parse(r.created_at)>=lane.persisted_at&&Date.parse(r.created_at)<=dispatched.persisted_at);
   const effect=maybe(effects,'exact coordinator attempt dispatch effect');
   actorEvidence=effect?{issuer:'original-lead-native-turn',effectReceiptId:effect.receiptId}:{
      issuer:'host-receipt-frozen-lead-source',nativeLeadEffectNotProven:true};
 }
 return {attemptId:a.id,node:a.node_key,ordinal:a.ordinal,...actorEvidence,sourceLead:lead.instance_id,sourceActorBinding:lead.id,
  sourceTask:a.source_task_id,sourceRun:a.source_run_id,sourceTurn:a.source_turn_id,assignee:a.member_id,
  requestKey:a.request_key,contract:a.contract_digest,handoff:lane.id,dispatch:dispatched.id,nativeAcceptance:accepted.id};
}
function checkResult(s,a,lead){
 const result=maybe(s.results.filter(r=>r.attempt_id===a.id&&r.task_id===a.agent_task_id&&r.actual_attempt_id===a.agent_attempt_id),'one exact child result');
 if(!result)return null;
 const consumed=result.consumer_receipt_id?exactEvent(s,'actual-result-consumed',result.consumer_receipt_id):null;
 assert.equal(digest(JSON.parse(result.proof_json)),result.proof_digest);
 if(consumed){
   eq([consumed.payload.resultReceiptId,consumed.payload.key.taskId,consumed.payload.key.attemptId,consumed.payload.key.resultRevision,consumed.payload.proofDigest],
    [result.id,result.task_id,result.actual_attempt_id,result.result_revision,result.proof_digest]);
 }
 const pages=s.events.filter(e=>e.kind==='actual-result-part-delivered'&&e.authority==='host'&&e.payload.resultId===result.id
   &&e.payload.proofDigest===result.proof_digest&&e.payload.key.taskId===result.task_id&&e.payload.key.attemptId===result.actual_attempt_id&&
   e.payload.key.resultRevision===result.result_revision&&e.payload.recipient.bindingId===lead.id&&e.payload.recipient.taskId===lead.task_id);
 const completeParts=[];
 for(const group of Map.groupBy(pages,e=>JSON.stringify([e.payload.recipient.runId,e.payload.recipient.turnId,e.payload.ref,e.payload.partDigest,e.payload.totalBytes])).values()){
   let offset=0;
   const used=[];
   for(let i=0;i<group.length;i++){
     const next=group.find(e=>e.payload.offset===offset&&!used.includes(e.id));if(!next)break;
     const {payload:p}=next;
     if(!hex.test(p.partDigest)||p.bytes<0)break;
     used.push(next.id);
     offset+=p.bytes;
     if(p.nextOffset===null){
       if(offset===p.totalBytes)completeParts.push({ref:p.ref,receipts:used,digest:p.partDigest,run:p.recipient.runId,turn:p.recipient.turnId});
       break;
     }
     if(p.nextOffset!==offset||!p.bytes)break;
   }
 }
 return {attemptId:a.id,resultId:result.id,state:result.state,hostConsumption:consumed?{id:consumed.id,kind:consumed.payload.consumer.kind}:null,
  originalLeadFullParts:completeParts,confirmedByThisReceipt:false};
}
function directHandoff(s,bound,author,version,targetKey){
 const proposed=maybe(s.events.filter(e=>e.kind==='member-handoff-proposed'&&e.authority==='host'&&
   e.payload.intent.source.attemptId===author.id&&e.payload.intent.target.nodeKey===targetKey),'one direct exact author proposal');
 if(!proposed)return null;
 const p=proposed.payload,{intent}=p;
 eq(fields(intent,['workId','workRunId','planRevisionId','requirementRevisionId']),fields(bound,['workId','runId','planId','requirementId']));
 eq(fields(intent.source,['contractDigest','memberId','memberRevisionId','actorBindingId','taskId','runId','turnId']),
    fields(author,['contract_digest','member_id','member_revision_id','actor_binding_id','agent_task_id','agent_run_id','agent_turn_id']));
 eq(p.intentDigest,digest(intent));
 eq(p.requestKey,'handoff-proposal-'+digest({workRunId:bound.runId,planRevisionId:bound.planId,sourceAttemptId:author.id,target:targetKey}));
 eq(p.requestKey,proposed.causation_id);
 const output=one(intent.outputs,'one exact current material');
 assert(output.outputKey===version.output_key&&output.focusSections.includes('result'));
 eq(output.artifact,version.ref);
 const node=one(s.nodes.filter(n=>n.node_key===targetKey),'target frozen node');
 eq([intent.target.contractDigest,intent.target.memberId],[node.contract_digest,node.instance_id]);
 const link=maybe(s.events.filter(e=>e.kind==='member-handoff-linked'&&e.authority==='host'&&e.causation_id===p.id),'one same concrete role receives the current handoff');
 const effect=s.receipts.filter(r=>r.task_id===author.agent_task_id&&r.runId===author.agent_run_id&&r.turnId===author.agent_turn_id&&
   r.bindingId===author.binding_id&&r.generation===author.generation&&r.action==='propose-handoff'&&r.source==='before-effect'&&
   Date.parse(r.created_at)<=proposed.persisted_at).at(-1);
 assert(effect,'own author must have the same actual source role and accepted proposal tool effect');
 const concise={target:targetKey,version:version.id,proposal:p.id,sequence:proposed.seq,nativeProposalReceipt:effect.receiptId,
   linked:null,artifactReads:[],handoffReads:[]};
 if(!link)return concise;
 const child=one(s.attempts.filter(a=>a.id===link.payload.attemptId),'actual linked receiver');
 eq(fields(child,['node_key','member_id','member_revision_id','contract_digest']),
   [targetKey,intent.target.memberId,intent.target.memberRevisionId,intent.target.contractDigest]);
 eq([link.payload.proposalId,link.payload.proposalDigest],[p.id,p.intentDigest]);
 const prepared=exactEvent(s,'handoff-prepared',child.id);
 assert(prepared&&prepared.payload.handoffId===link.payload.handoffId&&proposed.seq<link.seq&&link.seq<prepared.seq);
 const handoff=one(s.handoffs.filter(h=>h.id===link.payload.handoffId&&h.attempt_id===child.id),'actual filed handoff');
 assert(handoff.digest===handoff.content.digest);
 const inputs=JSON.parse(child.inputs_json);
 assert(inputs.some(input=>input.kind==='artifact'&&input.artifact.versionId===version.id&&input.artifact.digest===version.digest));
 assert(!inputs.some(input=>input.kind==='artifact'&&input.artifact.artifactId===version.artifact_id&&input.artifact.versionId!==version.id));
 return {...concise,linked:link.id,linkSeq:link.seq,recipient:child.id,recipientTask:child.agent_task_id,preparedSeq:prepared.seq,
  artifactReads:fullRead(s,child,'artifact:'+version.id,version),handoffReads:fullRead(s,child,'handoff:'+handoff.id,handoff)};
}
export function analyze(checkpoint,acceptance,priorFiles){
 const {snapshot:s}=checkpoint,{bound,receipt,lead:acceptedLead}=acceptance;
 assert(receipt.state==='accepted');
 eq(fields(s.work,['work_id','id','project_id','team_id','confirmation_id','requirement_revision_id','current_plan_revision_id']),
    fields(bound,['workId','runId','projectId','teamId','confirmationId','requirementId','planId']));
 eq([receipt.plan.id,receipt.receipt.workRunId,receipt.requirementRevisionId,receipt.workId],[bound.planId,bound.runId,bound.requirementId,bound.workId]);
 const lead=one(s.actors.filter(a=>a.node_key===null&&a.phase==='accepted'&&a.instance_id===bound.members.L),'original manager');
 eq(fields(lead,['id','task_id','instance_id']),fields(acceptedLead,['id','task_id','instance_id']));
 const a1=one(s.attempts.filter(a=>a.node_key===A&&a.ordinal===1),'original first author attempt');
 const a2=maybe(s.attempts.filter(a=>a.node_key===A&&a.ordinal===2),'same original author second attempt');
 const v1=one(s.versions.filter(v=>v.node_key===A&&v.ordinal===1),'original first version');
 const v2=maybe(s.versions.filter(v=>v.node_key===A&&v.ordinal===2),'new original version');
 const z=one(s.versions.filter(v=>v.node_key===Z&&v.current),'independent original Z');
 const historical=new Map(priorFiles);
 for(const [key,v] of [['A1',v1],['Z',z]])eq(fields(historical.get(key),['id','digest']),fields(v,['id','digest']));
 assert(v1.author_id===bound.members.A&&v1.attempt_id===a1.id&&z.author_id===bound.members.Z);
 const originalReview=maybe(s.reviews.filter(r=>r.target_version_id===v1.id),'historical review');
 if(originalReview)eq([originalReview.reviewer_id,originalReview.target_digest],[bound.members.B,v1.digest]);
 let stale=[],a2Read=[];
 if(v2){
   assert(a2&&!v1.current&&v2.current&&v1.artifact_id===v2.artifact_id&&v1.content.id!==v2.content.id&&v1.digest!==v2.digest&&v2.attempt_id===a2.id);
   eq([a2.previous_attempt_id,a2.reason],[a1.id,'business-rework']);
   eq(fields(a2,['member_id','member_revision_id','agent_task_id','actor_binding_id','delegation_id']),fields(a1,['member_id','member_revision_id','agent_task_id','actor_binding_id','delegation_id']));
   assert.notEqual(a2.agent_turn_id,a1.agent_turn_id);
   stale=s.events.filter(e=>e.authority==='host'&&e.kind==='artifact-input-stale'&&e.payload.oldVersionId===v1.id&&e.payload.newVersionId===v2.id);
   a2Read=fullRead(s,a2,'artifact:'+v1.id,v1);
 }
 const latestReview=v2?maybe(s.reviews.filter(r=>r.target_version_id===v2.id),'current reviewed version'):null;
 const reviewIsPositive=latestReview?.verdict==='PASS';
 if(latestReview){
   eq([latestReview.reviewer_id,latestReview.target_digest],[bound.members.B,v2.digest]);
   eq(latestReview.dimensions.map(x=>x.name).sort(),['技术','业务'].sort());
   if(reviewIsPositive)assert(latestReview.dimensions.every(x=>x.verdict==='PASS'&&x.evidenceIds.length));
 }
 const links=v2&&a2?[directHandoff(s,bound,a2,v2,B),directHandoff(s,bound,a2,v2,C)]:[];
 const customer=maybe(s.attempts.filter(a=>a.node_key===C),'exact downstream execution');
 if(customer){
   const issued=exactEvent(s,'native-dispatch-intent',customer.id);
   if(issued){
     assert(reviewIsPositive,'C issued before current V2 independent PASS');
     const verdict=exactEvent(s,'independent-review-receipt',latestReview.id);
     assert(verdict&&verdict.seq<issued.seq);
     assert(links.find(l=>l?.target===C)?.linked,'C dispatch has no eligible direct filed handoff');
   }
 }
 const confirmed=s.events.filter(e=>e.kind==='work-delivery-verified'&&e.authority==='host');
 const coordinatorAck=maybe(confirmed,'unique verified delivery confirmation');
 if(coordinatorAck)assert(s.work.state==='delivered'&&coordinatorAck.payload.proof.receiptId&&hex.test(coordinatorAck.payload.proof.digest));
 const actionTypes=new Set(['wy_work_input','wy_work_submit_review','wy_work_verify_document','wy_work_submit_artifact']);
 const unresolvedNegativeToolMetadata=s.diagnostics.filter(d=>d.terminal_state!=='completed'&&actionTypes.has(String(d.name??'').split('/').at(-1)))
   .map(d=>({itemId:d.item_id,task:d.task_id,turn:d.turn_id,status:d.terminal_state}));
 return {group:'I367',sampleTime:checkpoint.observedAt,workRunId:bound.runId,workState:s.work.state,finalEvent:s.events.at(-1)?.seq,
  a026:{exactCurrentProposals:links,dispatches:s.attempts.map(a=>dispatchAuthority(s,a,lead)),
   independentCurrentPass:reviewIsPositive?latestReview.id:null,downstreamOriginalAttempt:customer?.id??null,
   results:s.attempts.map(a=>checkResult(s,a,lead)).filter(Boolean),originalLeaderDeliveryAcknowledgment:coordinatorAck?.id??null,
   archivedNonRecursiveAndPlanEditEvidence:'I333 plus original nonrecursive evidence',formalComplete:false},
  a085:{v1:{id:v1.id,digest:v1.digest,historical:!v1.current,actualReview:originalReview?.verdict??null},
   v2:v2?{id:v2.id,digest:v2.digest,current:v2.current,sameOriginalAuthorTask:a2.agent_task_id,priorVersionFullReads:a2Read}:null,
   staleEntries:stale.map(e=>({id:e.id,seq:e.seq,oldVersionId:e.payload.oldVersionId,newVersionId:e.payload.newVersionId,affectedAttemptId:e.payload.affectedAttemptId})),
   independentZ:{id:z.id,digest:z.digest,current:true},priorFileEvidenceComparedByReferenceOnly:true,actualReviewerPermissionDenialInSnapshot:false,
   unresolvedNegativeToolMetadata,archivedActualReadRefusal:'I319 wrong attempt access in same review',actualNativeWriteRefusalStillRequired:true,
   formalComplete:false},snapshotOnly:true};
}
if(fileURLToPath(import.meta.url)===process.argv[1]){
 assert.equal(realpathSync(root),root);
 const [,,mode,tag]=process.argv;
 assert(process.argv.length===4&&['--capture','--replay'].includes(mode)&&/^[a-z0-9][a-z0-9-]{0,45}$/.test(tag)&&basename(tag)===tag);
 const captured=mode==='--capture'?capture(tag):readPrivate(tag);
 const result=analyze(...captured.map(r=>r.value));
 console.log(JSON.stringify({...result,inputSha256:Object.fromEntries(files.map((name,i)=>[name,captured[i].sha256]))},null,2));
}
