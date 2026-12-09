/** This module uses only static source-derived descriptors, an independently
 * compiled synthetic role, and clearly offline synthetic protocol objects.
 * None of these are actual qualification, process, native or Work receipts. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createWorkPolicy,optionDigest,sha} from './work-policy.mjs';
import {nativeBaseSystemShape} from '../qualification-carrier/native-base-system.mjs';
const p=dirname(fileURLToPath(import.meta.url)),j=f=>JSON.parse(readFileSync(join(p,f),'utf8'));
const desc=j('actual-static-descriptors.json'),role=j('expected-synthetic-role.json'),fixture=j('offline-static-test-fixture.json');
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const canonical=v=>Array.isArray(v)?v.map(canonical):obj(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,x])=>[k,canonical(x)])):v;
const dg=v=>sha(JSON.stringify(canonical(v))),u=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const taskId=u(1),runId=u(2),turnId=u(3),bindingId=u(4),nativeId=u(5),actorId=u(6),server='wy_'+sha(taskId).slice(0,16);
const root='/private/tmp/DEV116-offline-not-real',ud=root+'/userData',cwd=ud+'/bot-private-leads/'+u(7),state=ud+'/agents/claude/'+'1'.repeat(32);
const anchor={fixture:role.fixture,runRoot:root,userData:ud,database:{path:ud+'/db.sqlite',device:1,inode:1},hostIdentity:{pid:1,instanceId:u(8),startedAt:'offline-only'},
 projectId:u(9),teamId:u(10),leadId:u(11),leadRevisionId:u(12),workId:u(13),requirementRevisionId:u(14),requirementDigest:sha(role.requirement),target:{kind:'profile',profileId:u(15),model:'claude-opus-5-5',effort:'high'},originalProof:{id:u(16),digest:sha('not-an-actual-proof')}};
const prep='请从固定当前交接入口读取业务资料，整理当前需求与候选计划；未经确认和宿主受理不得开展正式实现。';
function authority(){
 return {source:'offline-contract-test',ready:true,scopeOnly:true,noOtherBusiness:true,anchor:structuredClone(anchor),proof:{id:anchor.originalProof.id,digest:anchor.originalProof.digest,state:'verified',invalidatedAt:null,profileId:anchor.target.profileId,model:anchor.target.model,effort:anchor.target.effort},
 current:{workId:anchor.workId,workRunId:null,memberId:anchor.leadId,memberRevisionId:anchor.leadRevisionId,taskId,runId,bindingId,turnId,nativeSessionId:nativeId,generation:1,nativeMemoryEmpty:true,driverId:'claude-sdk',profileId:anchor.target.profileId,state:'active',phaseBinding:'preparation',turnStatus:'started',sourceKind:'system',clientInputId:'offline-only-prep',cwd:{path:cwd},stateRoot:{path:state},
 launch:{proofId:anchor.originalProof.id,proofDigest:anchor.originalProof.digest,configurationDigest:sha('offline-configuration'),effectiveConfigurationDigest:sha('offline-effective'),eventSeq:1},
 transport:{proofId:anchor.originalProof.id,proofDigest:anchor.originalProof.digest,payloadDigest:role.payloadDigest,roleBundleDigest:role.roleBundleDigest,eventSeq:2}},
 catalog:{source:desc.scope,digest:desc.catalogDigest,taskId,runId,serverName:server},metadata:{deviceId:'a'.repeat(64),actualOwnPhysicalMetadata:true},
 turns:[{taskId,runId,bindingId,id:turnId,inputDigest:sha(prep),inputBytes:Buffer.byteLength(prep),status:'started'}],
 plan:null,context:null,toolReceipts:[],allContexts:[],allInputReads:[],priorInputReads:[],resultCertificates:[]};
}
const name=n=>'mcp__'+server+'__'+n;
function body(){
 return {model:anchor.target.model,max_tokens:1024,stream:true,output_config:{effort:'high'},
 system:[{type:'text',text:'OFFLINE-SYSTEM-FIXTURE\n'+cwd+'\n'+fixture.rolePayload}],messages:[{role:'user',content:prep}],
 metadata:{user_id:JSON.stringify({device_id:'a'.repeat(64),account_uuid:'',session_id:nativeId})},
 tools:fixture.tools.map(t=>({...structuredClone(t),name:name(t.name)}))};
}
const approved=nativeBaseSystemShape(body().system,{rolePayload:fixture.rolePayload,cwd,stateRoot:state,nativeMemoryEmpty:true});
assert.equal(fixture.scope,'offline-static-test-fixture-only');assert.equal(sha(fixture.rolePayload),role.payloadDigest);
function policy(){
 const q=createWorkPolicy({mode:'offline-test',productionDescriptors:desc,expectedRole:role,approvedBaseSystemShape:approved,approvedEnvelopeDigests:[optionDigest(body())]});
 const r=q.armStage('preparation',anchor);assert.equal(r.ok,true);assert.equal(r.forwardAllowed,false);return q;
}
const steps=[];
function pass(label,fn){fn();steps.push({label,passed:true});}
const admitted=(q,b,a)=>{const r=q.checkRequest('/v1/messages',b,a);assert.equal(r.ok,true,JSON.stringify(r));assert.equal(r.forwardAllowed,false);return r.requestId;};
const complete=(q,id,content,stopReason='tool_use')=>{const r=q.recordResponse({requestId:id,status:200,complete:true,stopReason,content});assert.equal(r.ok,true,JSON.stringify(r));assert.equal(r.releaseAllowed,false);return r;};
const deny=(q,r)=>{assert.equal(r.ok,false,JSON.stringify(r));assert.equal(r.forwardAllowed,false);assert.equal(q.summary().halted,true);};
function negativeRequest(label,mutate){pass(label,()=>{const q=policy(),b=body(),a=authority();mutate(b,a);deny(q,q.checkRequest('/v1/messages',b,a));});}
function baseTurn(){
 const q=policy(),b=body(),a=authority(),requestId=admitted(q,b,a);
 return {q,b,a,requestId};
}
const contextUse={type:'tool_use',id:'offline-tool-context',name:name('wy_work_context'),input:{}};
const reqRef='requirement:'+anchor.requirementRevisionId,reqDigest=sha(role.requirement),ctxInputs=[{ref:reqRef,digest:reqDigest,mime:'text/markdown'}];
function contextTurn(){
 const {q,b,a,requestId}=baseTurn();complete(q,requestId,[contextUse]);
 const base={schema:'willyou-managed-context/v1',ref:'lead:'+actorId,metadata:{workId:anchor.workId,memberId:anchor.leadId,methods:[]},inputs:ctxInputs};
 const md='# 当前绑定业务资料（只读）\n\n'+JSON.stringify(base,null,2)+'\n';
 const cv={ref:base.ref,digest:sha(md),markdown:md,inputs:ctxInputs,contextReceiptId:u(17)},out=JSON.stringify(cv);
 const c={receiptId:u(17),runId,turnId,ref:cv.ref,digest:cv.digest,inputs:ctxInputs,required:ctxInputs,read:[]};
 a.context=c;a.allContexts=[c];a.toolReceipts=[{id:contextUse.id,taskId,runId,turnId,name:contextUse.name,inputDigest:dg(contextUse.input),outputDigest:sha(out),complete:true,status:'completed',source:'claude-result'}];
 b.messages.push({role:'assistant',content:[contextUse]},{role:'user',content:[{type:'tool_result',tool_use_id:contextUse.id,content:[{type:'text',text:out}]}]});
 return {q,b,a};
}
const inputUse={type:'tool_use',id:'offline-tool-input',name:name('wy_work_input'),input:{ref:reqRef,offset:0}};
function inputTurn(){
 const {q,b,a}=contextTurn();complete(q,admitted(q,b,a),[inputUse]);
 const input={ref:reqRef,digest:reqDigest,mime:'text/markdown',totalBytes:Buffer.byteLength(role.requirement),offset:0,nextOffset:null,text:role.requirement,base64:Buffer.from(role.requirement).toString('base64'),receiptId:u(18),contextReceiptId:u(17),mode:'full-read'},out=JSON.stringify(input);
 const r={receiptId:u(18),contextReceiptId:u(17),runId,turnId,bindingId,ref:reqRef,digest:reqDigest,mime:'text/markdown',totalBytes:input.totalBytes,complete:true};
 a.context.read=[r];a.allInputReads=[r];a.priorInputReads=[r];
 a.toolReceipts.push({id:inputUse.id,taskId,runId,turnId,name:inputUse.name,inputDigest:dg(inputUse.input),outputDigest:sha(out),complete:true,status:'completed',source:'claude-result'});
 b.messages.push({role:'assistant',content:[inputUse]},{role:'user',content:[{type:'tool_result',tool_use_id:inputUse.id,content:out}]});
 return {q,b,a};
}
function plan(){
 return {type:'tool_use',id:'offline-tool-plan',name:name('wy_work_submit_plan'),input:{workId:anchor.workId,clientRequestId:'offline-plan-key',document:{
 requirement:{revisionId:anchor.requirementRevisionId,digest:anchor.requirementDigest},stages:[{id:'doc',title:'文档修订'}],entries:[{kind:'task',stageId:'doc',id:'revise',ownerInstanceId:anchor.leadId,roleKey:role.roleKey,goal:'桌牌修订',dependsOn:[],acceptanceCriteriaIds:['AC1'],inputs:[{kind:'requirement',revisionId:anchor.requirementRevisionId,digest:anchor.requirementDigest}],outputs:[{key:'revision',artifactType:'document',template:{kind:'generic',version:1},purpose:'deliverable'}],
 access:{mode:'write',policyRef:'willyou-host-private-documents-v1',workspace:'private-work-documents',paths:[]},methods:[],validation:[{key:'exact',criterionIds:['AC1'],expected:role.acceptance,documentCheck:{kind:'section-text',outputKey:'revision',section:'result',match:'equals',text:role.revised}}],failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'block'}}],checks:[],delivery:[{node:{itemId:'revise'},outputKey:'revision'}],purpose:'仅修订桌牌文字，不执行项目操作。',revisionReason:null,baseRevisionId:null}}};
}
pass('exact frozen full 25 descriptors, compiled role, own session and one original input; no actual forwarding',()=>{baseTurn();});
pass('complete exact host-result receipt and context read',()=>{const {q,b,a}=contextTurn();admitted(q,b,a);});
pass('complete same-cycle exact raw bytes and deterministic-plan contract',()=>{const {q,b,a}=inputTurn();complete(q,admitted(q,b,a),[plan()]);assert.deepEqual(q.summary().effects,['wy_work_submit_plan']);});
negativeRequest('different ordinary model',(b)=>b.model='synthetic-other');
negativeRequest('different effort',(b)=>b.output_config.effort='low');
negativeRequest('unknown top parameter',(b)=>b.syntheticExtra=true);
negativeRequest('different native system base',(b)=>b.system[0].text+='\nother ordinary context');
negativeRequest('duplicate synthetic role payload',(b)=>b.system[0].text+='\n'+fixture.rolePayload);
negativeRequest('different descriptor description',(b)=>b.tools[0].description+='。');
negativeRequest('different descriptor schema property',(b)=>b.tools[0].input_schema.additionalProperties=true);
negativeRequest('different ordinary descriptor list',(b)=>b.tools.pop());
negativeRequest('different actual proof digest',(_,a)=>a.proof.digest=sha('not-the-original'));
negativeRequest('invalidated proof',(_,a)=>a.proof.invalidatedAt=1);
negativeRequest('different actual role transport',(_,a)=>a.current.transport.payloadDigest=sha('other role'));
negativeRequest('different actual native session',(b)=>b.metadata.user_id=JSON.stringify({device_id:'a'.repeat(64),account_uuid:'',session_id:u(99)}));
negativeRequest('foreign ordinary user input',(b)=>b.messages[0].content='另一普通文字输入');
negativeRequest('missing actual memory-empty proof',(_,a)=>a.current.nativeMemoryEmpty=false);
negativeRequest('another synthetic actor',(_,a)=>a.current.memberId=u(99));
pass('duplicate same request stays stopped',()=>{const {q,b,a}=baseTurn();deny(q,q.checkRequest('/v1/messages',b,a));});
pass('partial response not released',()=>{const {q,requestId}=baseTurn();deny(q,q.recordResponse({requestId,status:200,complete:false,stopReason:'tool_use',content:[contextUse]}));});
pass('not offering memory read, even in advertised catalogue',()=>{const {q,requestId}=baseTurn();deny(q,q.recordResponse({requestId,status:200,complete:true,stopReason:'tool_use',content:[{type:'tool_use',id:'offline-other',name:name('wy_work_memory_catalog'),input:{}}]}));});
pass('changed original tool result not accepted',()=>{const {q,b,a}=contextTurn();b.messages.at(-1).content[0].content[0].text+=' ';deny(q,q.checkRequest('/v1/messages',b,a));});
pass('missing durable host item receipt',()=>{const {q,b,a}=contextTurn();a.toolReceipts=[];deny(q,q.checkRequest('/v1/messages',b,a));});
pass('wrong original call/turn receipt',()=>{const {q,b,a}=contextTurn();a.toolReceipts[0].turnId=u(99);deny(q,q.checkRequest('/v1/messages',b,a));});
pass('actual error/partial tool terminal not accepted',()=>{const {q,b,a}=contextTurn();a.toolReceipts[0].complete=false;deny(q,q.checkRequest('/v1/messages',b,a));});
pass('unread current material blocks plan',()=>{const {q,b,a}=contextTurn();const id=admitted(q,b,a);deny(q,q.recordResponse({requestId:id,status:200,complete:true,stopReason:'tool_use',content:[plan()]}));});
pass('different synthetic plan owner rejected',()=>{const {q,b,a}=inputTurn(),d=plan();d.input.document.entries[0].ownerInstanceId=u(99);deny(q,q.recordResponse({requestId:admitted(q,b,a),status:200,complete:true,stopReason:'tool_use',content:[d]}));});
pass('different ordinary result literal rejected',()=>{const {q,b,a}=inputTurn(),d=plan();d.input.document.entries[0].validation[0].documentCheck.text='合成桌牌：青色；摆放在中央。';deny(q,q.recordResponse({requestId:admitted(q,b,a),status:200,complete:true,stopReason:'tool_use',content:[d]}));});
pass('another legitimate workspace contract not the approved document scope',()=>{const {q,b,a}=inputTurn(),d=plan();d.input.document.entries[0].access.workspace='isolated-worktree';deny(q,q.recordResponse({requestId:admitted(q,b,a),status:200,complete:true,stopReason:'tool_use',content:[d]}));});
pass('unknown original outcome stops; no second issue',()=>{const q=policy();deny(q,q.rejectOriginal('original-unknown'));deny(q,q.checkRequest('/v1/messages',body(),authority()));});
const planId=u(20),planDigest=sha('offline-fixed-plan'),prepareId=u(21),clientRequestId=u(22),workRunId=u(23),run2=u(24),turn2=u(25),acceptanceReceiptId=u(26);
const planFacts={...anchor,planId,planDigest,preparationTaskId:taskId};
const executionFacts={...planFacts,prepareId,clientRequestId};
function completedPlan(){
 const {q,b,a}=inputTurn(),pl=plan();complete(q,admitted(q,b,a),[pl]);
 const result={id:planId,digest:planDigest,state:'validated'},out=JSON.stringify(result);
 a.plan={id:planId,digest:planDigest,state:'validated'};a.context=null;
 a.toolReceipts.push({id:pl.id,taskId,runId,turnId,name:pl.name,inputDigest:dg(pl.input),outputDigest:sha(out),complete:true,status:'completed',source:'claude-result'});
 a.resultCertificates.push({name:'wy_work_submit_plan',toolId:pl.id,runId,turnId,outputDigest:sha(out),safeSyntheticOnly:true,effect:'actual-original-product-result',domainReceiptDigest:sha('offline-domain-result-only'),workId:anchor.workId});
 b.messages.push({role:'assistant',content:[pl]},{role:'user',content:[{type:'tool_result',tool_use_id:pl.id,content:out}]});
 const reply={type:'text',text:'文档修订'};
 complete(q,admitted(q,b,a),[reply],'end_turn');b.messages.push({role:'assistant',content:[reply]});return {q,b,a};
}
function executionTurn(){
 const {q,b,a}=completedPlan();
 assert.equal(q.armStage('launch-preflight',planFacts).ok,true);
 assert.equal(q.armStage('work-execution',executionFacts).ok,true);
 const prompt='原 Work 已受理。请从固定宿主入口读取当前正式合同并按真实准入推进。';
 a.turns[0].status='completed';a.turns.push({id:turn2,taskId,runId:run2,bindingId,inputDigest:sha(prompt),inputBytes:Buffer.byteLength(prompt),status:'started'});
 Object.assign(a.current,{runId:run2,turnId:turn2,generation:2,workRunId,phaseBinding:'accepted',sourceKind:'system',clientInputId:'bot-first:'+workRunId,planId,planDigest});
 a.catalog.runId=run2;a.current.launch.eventSeq=5;a.current.transport.eventSeq=6;
 a.plan.state='sealed';a.node={itemId:'revise',ownerId:anchor.leadId,contractDigest:sha('offline-node-contract'),privateDocumentOnly:true,outputKey:'revision',validationKey:'exact'};
 a.launchAcceptance={prepareId,clientRequestId,workRunId,state:'accepted',receiptId:acceptanceReceiptId};
 b.messages.push({role:'user',content:prompt});return {q,b,a};
}
pass('verified original plan result, explicit launch receipt and same task/binding history before execution',()=>{const {q,b,a}=executionTurn();admitted(q,b,a);});
pass('tool call alone does not certify a prepared plan',()=>{const {q,b,a}=inputTurn();complete(q,admitted(q,b,a),[plan()]);deny(q,q.armStage('launch-preflight',planFacts));});
pass('changed original plan between launch preflight and execution rejected',()=>{const {q}=completedPlan();assert.equal(q.armStage('launch-preflight',planFacts).ok,true);deny(q,q.armStage('work-execution',{...executionFacts,planDigest:sha('other ordinary plan')}));});
pass('different original accepted launch receipt rejected',()=>{const {q,b,a}=executionTurn();a.launchAcceptance.prepareId=u(99);deny(q,q.checkRequest('/v1/messages',b,a));});
pass('a prior tool that only appears submitted cannot skip actual receipt certification',()=>{const {q,b,a}=executionTurn();a.resultCertificates=[];deny(q,q.checkRequest('/v1/messages',b,a));});

console.log(JSON.stringify({schema:1,passed:steps.length,tests:steps,scope:'offline comparative protocol checks only',actualWork:false,actualQualification:false,actualApp:false,externalRequests:0,realTools:0,liveForwarding:0},null,2));
