import assert from 'node:assert/strict';
import {allowedPayload as priorPayload,allowedActualTool as priorTool,blockedIssuance as priorBlocked,preflightPolicy} from '/private/tmp/willyou-dev44-direct-a-kOTt5d/transport-scope.mjs';
import {original,targetModel} from './original-scope.mjs';
export const limitsByPhase=Object.freeze({'locked-precondition':0,qualification:40,'work-execution':50,'closed-observation':0});
export const totalLimit=90;
const operationalStage=stage=>['qualification','work-execution'].includes(stage);
export const allowedPayload=(stage,path,v)=>operationalStage(stage)&&priorPayload(stage,path,v);
export const allowedActualTool=(stage,name)=>operationalStage(stage)&&priorTool(stage,name);
export const blockedIssuance=(fixture,traffic,now=Date.now())=>priorBlocked({...fixture,phaseLimits:limitsByPhase,totalLimit},traffic,now);
export function preflightPolicyForContinuation(){
 const previous=preflightPolicy();const test={stage:'qualification',phaseLimits:limitsByPhase,totalLimit,unknown:false,scopeClosed:false,shutdownLock:false,inFlight:false,phaseDeadline:200,executionDeadline:null};const rows=(stage,n)=>Array.from({length:n},()=>({stage}));
 const entries=[
  ['qualification below cap',test,rows('qualification',39),100,null],['qualification cap',test,rows('qualification',40),100,'phase-request-bound'],
  ['execution below cap',{...test,stage:'work-execution'},rows('work-execution',49),100,null],['execution cap',{...test,stage:'work-execution'},rows('work-execution',50),100,'phase-request-bound'],
  ['aggregate cap',{...test,stage:'work-execution'},[...rows('qualification',40),...rows('work-execution',50)],100,'total-request-bound'],
  ['no question stage',{...test,stage:'ordinary-question'},[],100,'closed-phase'],['no preparation stage',{...test,stage:'preparation'},[],100,'closed-phase'],
  ['one request in flight',{...test,inFlight:true},[],100,'one-in-flight'],['unknown no new request',{...test,unknown:true},[],100,'prior-unknown'],
  ['closed guard',{...test,scopeClosed:true},[],100,'scope-closed'],['shutdown guard',{...test,shutdownLock:true},[],100,'scope-closed'],['whole deadline',test,[],201,'original-observation-deadline'],['formal deadline',{...test,stage:'work-execution',executionDeadline:99},[],100,'original-observation-deadline']
 ];
 const tests=entries.map(([name,s,t,now,out])=>{assert.equal(blockedIssuance(s,t,now),out,name);return {name,passed:true,out};});
 // These calls are impossible in the new relay stage (even if a peer tried).
 assert(!allowedPayload('preparation','/v1/messages',{}));assert(!allowedPayload('ordinary-question','/v1/messages',{}));assert(!allowedActualTool('preparation','mcp__wy_0123456789abcdef__wy_work_submit_plan'));assert(!allowedActualTool('work-execution','mcp__wy_0123456789abcdef__wy_work_submit_plan'));
 return {tests,originalScopeChecks:previous.observations,oldDriverOriginalScopeFrozen:true,toolCatalog:{qualification:previous.approvedProbeTools,work:previous.approvedWorkTools},actualCalls:{qualification:previous.actualCallsByStage.qualification,work:previous.actualCallsByStage['work-execution']},allowOnlyExistingSameWorkHistoricalNativeContext:true,noQuestionOrNewDraftOrPreparation:true,originalWorkId:original.workId,selectedModel:targetModel,externalInputDigests:previous.externalSelfAuthored,limitsByPhase,totalLimit,monetaryGuarantee:false};
}
/** Additional per-request original-owner guard, fed only by actual readonly
 * current product rows in the live relay. Fixture samples are never used live. */
export function originalProbeOwnerAllowed(rows,newHost,configuredDigest){
 return rows.length===1&&rows[0].host_contract===newHost&&rows[0].profile_id===targetModel.profileId&&rows[0].profile_digest===configuredDigest&&rows[0].state==='running';
}
export function originalWorkNativeAllowed(acceptedRows,activeRows){
 if(acceptedRows.length!==1||activeRows.length!==1)return false;
 const a=acceptedRows[0],live=activeRows[0];
 return a.state==='running'&&a.current_plan_revision_id===original.planId&&a.current_plan_digest===original.planDigest&&a.actor_id===original.prepActorId&&a.task_id===original.prepTaskId&&a.instance_id===original.leadId&&a.instance_revision_id===original.leadRevision&&a.phase==='accepted'&&a.actor_state==='active'&&live.binding_id===original.bindingId&&live.native_id===original.nativeId&&['preparing','prepared','active'].includes(live.state);
}
export function preflightOriginalAuthority(){
 const own={work_run_id:'synthetic-only-no-actual-run',state:'running',current_plan_revision_id:original.planId,current_plan_digest:original.planDigest,actor_id:original.prepActorId,task_id:original.prepTaskId,instance_id:original.leadId,instance_revision_id:original.leadRevision,phase:'accepted',actor_state:'active'},live={run_id:'synthetic-only-no-native-issue',binding_id:original.bindingId,native_id:original.nativeId,state:'active'};
 const qual={host_contract:'new-host-synthetic-sample',profile_id:targetModel.profileId,profile_digest:'exact-config-sample',state:'running'};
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
  ['new host unique exact probe',originalProbeOwnerAllowed([qual],qual.host_contract,qual.profile_digest),true],
  ['historical host proof not eligible',originalProbeOwnerAllowed([{...qual,host_contract:'old-host'}],qual.host_contract,qual.profile_digest),false],
  ['wrong current profile',originalProbeOwnerAllowed([{...qual,profile_id:'different'}],qual.host_contract,qual.profile_digest),false],
  ['no current original running qualification',originalProbeOwnerAllowed([{...qual,state:'verified'}],qual.host_contract,qual.profile_digest),false],
  ['multiple current original qualification keys',originalProbeOwnerAllowed([qual,qual],qual.host_contract,qual.profile_digest),false],
 ];
 return cases.map(([name,v,want])=>{assert.equal(v,want,name);return {name,passed:true,wanted:want};});
}
