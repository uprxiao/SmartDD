import assert from 'node:assert/strict';
import {allowedPayload as priorPayload,allowedActualTool as priorTool,blockedIssuance as priorBlocked,preflightPolicy} from '/private/tmp/willyou-dev44-direct-a-kOTt5d/transport-scope.mjs';
import {original,targetModel} from './original-scope.mjs';
import {currentHost,currentRequest,currentDigest} from './current-specialized-proof.mjs';
export const limitsByPhase=Object.freeze({'locked-precondition':0,qualification:0,'ordinary-question':0,preparation:0,'work-execution':50,'closed-observation':0});
export const totalLimit=50;
const operationalStage=stage=>stage==='work-execution';
export const allowedPayload=(stage,path,v)=>operationalStage(stage)&&priorPayload(stage,path,v);
export const allowedActualTool=(stage,name)=>operationalStage(stage)&&priorTool(stage,name);
export const blockedIssuance=(fixture,traffic,now=Date.now())=>priorBlocked({...fixture,phaseLimits:limitsByPhase,totalLimit},traffic,now);
export function preflightPolicyForContinuation(){
 const previous=preflightPolicy();const test={stage:'qualification',phaseLimits:limitsByPhase,totalLimit,unknown:false,scopeClosed:false,shutdownLock:false,inFlight:false,phaseDeadline:200,executionDeadline:null};const rows=(stage,n)=>Array.from({length:n},()=>({stage}));
 const entries=[
  ['formal below cap',{...test,stage:'work-execution'},rows('work-execution',49),100,null],
  ['formal aggregate cap',{...test,stage:'work-execution'},rows('work-execution',50),100,'total-request-bound'],
  ['qualification strictly zero',test,[],100,'closed-phase'],
  ['qualification rejects even after old proof',test,rows('qualification',1),100,'closed-phase'],
  ['ordinary question zero',{...test,stage:'ordinary-question'},[],100,'closed-phase'],['preparation zero',{...test,stage:'preparation'},[],100,'closed-phase'],
  ['locked observation zero',{...test,stage:'locked-precondition'},[],100,'closed-phase'],['closed observation zero',{...test,stage:'closed-observation'},[],100,'closed-phase'],
  ['one request in flight',{...test,stage:'work-execution',inFlight:true},[],100,'one-in-flight'],['unknown no new request',{...test,unknown:true},[],100,'prior-unknown'],
  ['closed guard',{...test,scopeClosed:true},[],100,'scope-closed'],['shutdown guard',{...test,shutdownLock:true},[],100,'scope-closed'],['whole deadline',{...test,stage:'work-execution'},[],201,'original-observation-deadline'],['formal deadline',{...test,stage:'work-execution',executionDeadline:99},[],100,'original-observation-deadline']
 ];
 const tests=entries.map(([name,s,t,now,out])=>{assert.equal(blockedIssuance(s,t,now),out,name);return {name,passed:true,out};});
 // These calls are impossible in the new relay stage (even if a peer tried).
 assert(!allowedPayload('qualification','/v1/messages',{}));assert(!allowedActualTool('qualification','mcp__wy_native_probe__wy_work_context'));assert(!allowedPayload('preparation','/v1/messages',{}));assert(!allowedPayload('ordinary-question','/v1/messages',{}));assert(!allowedActualTool('preparation','mcp__wy_0123456789abcdef__wy_work_submit_plan'));assert(!allowedActualTool('work-execution','mcp__wy_0123456789abcdef__wy_work_submit_plan'));
 return {tests,originalScopeChecks:previous.observations,oldDriverOriginalScopeFrozen:true,toolCatalog:{qualification:[],work:previous.approvedWorkTools},actualCalls:{qualification:[],work:previous.actualCallsByStage['work-execution']},noNewQualification:true,allowOnlyExistingSameWorkHistoricalNativeContext:true,noQuestionOrNewDraftOrPreparation:true,originalWorkId:original.workId,selectedModel:targetModel,externalInputDigests:previous.externalSelfAuthored,limitsByPhase,totalLimit,monetaryGuarantee:false};
}
/** Additional per-request original-owner guard, fed only by actual readonly
 * current product rows in the live relay. Fixture samples are never used live. */
export function verifiedCurrentHostAllowed(rows,configuredDigest){
 return rows.length===1&&rows[0].request_id===currentRequest&&rows[0].host_contract===currentHost&&rows[0].profile_id===targetModel.profileId&&rows[0].profile_digest===configuredDigest&&rows[0].evidence_digest===currentDigest&&rows[0].state==='verified'&&rows[0].invalidated_at===null;
}
export function originalWorkNativeAllowed(acceptedRows,activeRows){
 if(acceptedRows.length!==1||activeRows.length!==1)return false;
 const a=acceptedRows[0],live=activeRows[0];
 return a.state==='running'&&a.current_plan_revision_id===original.planId&&a.current_plan_digest===original.planDigest&&a.actor_id===original.prepActorId&&a.task_id===original.prepTaskId&&a.instance_id===original.leadId&&a.instance_revision_id===original.leadRevision&&a.phase==='accepted'&&a.actor_state==='active'&&live.binding_id===original.bindingId&&live.native_id===original.nativeId&&['preparing','prepared','active'].includes(live.state);
}
export function preflightOriginalAuthority(){
 const own={work_run_id:'synthetic-only-no-actual-run',state:'running',current_plan_revision_id:original.planId,current_plan_digest:original.planDigest,actor_id:original.prepActorId,task_id:original.prepTaskId,instance_id:original.leadId,instance_revision_id:original.leadRevision,phase:'accepted',actor_state:'active'},live={run_id:'synthetic-only-no-native-issue',binding_id:original.bindingId,native_id:original.nativeId,state:'active'};
 const qual={request_id:currentRequest,host_contract:currentHost,profile_id:targetModel.profileId,profile_digest:'exact-config-sample',evidence_digest:currentDigest,state:'verified',invalidated_at:null};
 const cases=[
  ['own exact current native scope',originalWorkNativeAllowed([own],[live]),true],
  ['no accepted Work',originalWorkNativeAllowed([],[live]),false],
  ['more than one Work actor',originalWorkNativeAllowed([own,own],[live]),false],
  ['not running',originalWorkNativeAllowed([{...own,state:'awaiting-continue'}],[live]),false],
  ['wrong original candidate',originalWorkNativeAllowed([{...own,current_plan_digest:'different'}],[live]),false],
  ['wrong original actor',originalWorkNativeAllowed([{...own,actor_id:'different'}],[live]),false],
  ['wrong original member',originalWorkNativeAllowed([{...own,instance_id:'different'}],[live]),false],
  ['wrong original task',originalWorkNativeAllowed([{...own,task_id:'different'}],[live]),false],
  ['wrong original binding',originalWorkNativeAllowed([own],[{...live,binding_id:'different'}]),false],
  ['wrong original native session',originalWorkNativeAllowed([own],[{...live,native_id:'different'}]),false],
  ['exact already-qualified current host',verifiedCurrentHostAllowed([qual],qual.profile_digest),true],
  ['historical host proof not eligible',verifiedCurrentHostAllowed([{...qual,host_contract:'old-host'}],qual.profile_digest),false],
  ['wrong current profile',verifiedCurrentHostAllowed([{...qual,profile_id:'different'}],qual.profile_digest),false],
  ['new running qualification not eligible',verifiedCurrentHostAllowed([{...qual,state:'running'}],qual.profile_digest),false],['wrong or invalidated original proof',verifiedCurrentHostAllowed([{...qual,invalidated_at:1}],qual.profile_digest),false],['wrong original proof bytes',verifiedCurrentHostAllowed([{...qual,evidence_digest:'different'}],qual.profile_digest),false],
  ['multiple current original qualification keys',verifiedCurrentHostAllowed([qual,qual],qual.profile_digest),false],
 ];
 return cases.map(([name,v,want])=>{assert.equal(v,want,name);return {name,passed:true,wanted:want};});
}
