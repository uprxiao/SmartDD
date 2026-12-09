import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT,readPlan,sha,loadLockedActualEnvironment,createA001ContinuationProtocol,sseEvents,A001_IDENTITIES} from './a001-continuation-protocol.mjs';
import {readLockedResumeProof,verifyOldClosedBeforeReopen} from './a001-resume-contract.mjs';
import {checkExactLocalPublicRequest} from './a001-continuation-transport.mjs';
import {createA001ContinuationUiSession,inspectControl,inspectBotNav,inspectSkillsView} from './a001-continuation-ui-actions.mjs';
import {expression,locate} from './a001-geometry.mjs';
const plan=readPlan(),old=readLockedResumeProof(),p=old.proof,env=loadLockedActualEnvironment();
const kids=plan.finiteNativeBusinessPlan.childDefinitions,ns=A001_IDENTITIES.namespace,profile=plan.provider.config.id,modelP='a001-parent-fixed-text',modelC='a001-child-fixed-text';
const checks=[];function ok(name,fn){fn();checks.push({name,passed:true});}
const baseSnapshot=t=>({taskId:t.taskId,projectId:t.project.projectId,cwd:t.project.projectRoot,parentTaskId:null,selection:JSON.parse(t.row.selection_json),archivedAt:null,stopping:null,switching:false,turns:[],items:[],requests:[],queuedTotal:0,run:null});
const itemFrom=i=>({itemId:i.item_id,turnId:i.turn_id,type:i.type,payload:JSON.parse(i.payload_ref),terminal:i.terminal_state});
function facts(){
 const parent=baseSnapshot(plan.ordinaryA),control=baseSnapshot(plan.independentControlB);
 parent.turns=[Object.fromEntries(['turn_id','run_id','client_input_id','status','native_turn_id','source_kind','started_at','ended_at','error_code'].map(k=>[k,p.originalTurn[k]]))];
 parent.items=[itemFrom(p.originalUserItem),itemFrom(p.originalReplyItem)];parent.status='completed';
 return {root:ROOT,guardChecked:true,config:structuredClone(plan.provider.config),provider:{id:plan.provider.id,identityRevision:plan.provider.revision,preset:'magpie',endpoints:{responses:'http://127.0.0.1:3425/v1'},models:[modelP,modelC].map(id=>({id,availability:{codex:'untested',claude:'untested'}}))},tool:{id:'tool-codex',kind:'codex',executable:'/Users/liubu/.local/bin/codex',version:'0.173.0',installed:true,login:'none'},parent,control,parentRelations:{parentTaskId:null,children:[],childrenTotal:0,enabled:false,mode:'single'},children:{},nativeContinuation:{oldOriginalExact:true,originalTurnId:p.originalTurn.turn_id,originalBindingId:p.originalBinding.binding_id,originalNativeId:p.originalBinding.native_id,oldRunId:p.originalRun.run_id,newParent:null}};
}
const names=['requestKey','profileId','profileRevision','title','instructions','model','access','workspaceMode'],proper=Object.fromEntries(names.map(k=>[k,{type:'string',...(k==='access'?{enum:['read','write']}:k==='workspaceMode'?{enum:['shared','worktree']}: {})}]));
const advertised=[{type:'namespace',name:ns,tools:[{type:'function',name:'wy_targets',parameters:{type:'object',properties:{},additionalProperties:false}},{type:'function',name:'wy_delegate',parameters:{type:'object',properties:proper,additionalProperties:false}}]}];
const user=text=>({type:'message',role:'user',content:[{type:'input_text',text}]});
const ai=text=>({type:'message',role:'assistant',content:[{type:'output_text',text,annotations:[]}]});
const fc=r=>({id:r.itemId,type:'function_call',call_id:r.callId,name:r.name,namespace:r.namespace,arguments:JSON.stringify(r.args),status:'completed'});
const out=(r,v,mode='json')=>({type:'function_call_output',call_id:r.callId,output:mode==='bridge'?JSON.stringify({content:[{type:'text',text:JSON.stringify(v)}],structuredContent:v,_meta:{'willyou/operationId':randomUUID()}}):mode==='part'?[{type:'input_text',text:JSON.stringify(v)}]:JSON.stringify(v)});
const body=(model,input)=>({model,stream:true,input:[{type:'message',role:'developer',content:[{type:'input_text',text:'synthetic parser metadata only'}]},...structuredClone(input)],tools:structuredClone(advertised)});
function started(s,source,text,clientInputId=randomUUID()){
 const runId=s.run?.runId??randomUUID(),t={turn_id:randomUUID(),run_id:runId,client_input_id:clientInputId,status:'started',source_kind:source,native_turn_id:'pure-synthetic-new'};
 s.turns.push(t);s.run={runId,driverId:'codex-app-server',tier:'ask',busy:true};s.items.push({itemId:randomUUID(),turnId:t.turn_id,type:'user_message',payload:{text,sourceKind:source},terminal:'completed'});return t;
}
function finished(s,t,text){t.status='completed';s.run.busy=false;const i={itemId:randomUUID(),turnId:t.turn_id,type:'assistant_message',payload:{text},terminal:'completed'};s.items.push(i);return i;}
function start({repeatEnv=false}={}){
 const q=createA001ContinuationProtocol({env,allowPureTest:true}),f=facts(),h=[user(env.parent),user(old.oldHistory[0].text),ai(old.oldHistory[1].text)];
 f.parentRelations.enabled=true;f.parentRelations.mode='multi';q.arm('collaboration',f);const current=started(f.parent,'user',plan.collaborationText);f.nativeContinuation.newParent={runId:current.run_id,bindingId:p.originalBinding.binding_id,nativeId:p.originalBinding.native_id,generation:p.originalRun.generation+1,sessionReadyResumed:true,originalTaskId:plan.ordinaryA.taskId,newUserTurnId:current.turn_id};
 if(repeatEnv)h.push(user(env.parent));h.push(user(plan.collaborationText));return {q,f,h,current};
}
function targets(x){x.targets=x.q.decide(body(modelP,x.h),x.f).response;assert.equal(x.targets.name,'wy_targets');x.h.push(fc(x.targets));return x;}
function actualTarget(x){const f=x.f;return{profileId:profile,driverId:'codex-app-server',name:f.config.name,models:f.config.models,available:true,trustedRead:true,revision:sha(JSON.stringify({config:f.config,providerRevision:f.provider.identityRevision}))};}
function blue(x){x.h.push(out(x.targets,{targets:[actualTarget(x)]},'bridge'));x.blue=x.q.decide(body(modelP,x.h),x.f).response;assert.equal(x.blue.args.requestKey,kids[0].requestKey);x.h.push(fc(x.blue));return x;}
function attach(x,index){
 const k=kids[index],c={delegationId:randomUUID(),childTaskId:randomUUID(),attemptId:randomUUID(),state:'running',resultRevision:0,title:k.title,attempts:1,access:'read',workspaceMode:'shared',archived:false,waitingUser:false},s=baseSnapshot(plan.ordinaryA);
 s.taskId=c.childTaskId;s.parentTaskId=plan.ordinaryA.taskId;s.selection={driverId:'codex-app-server',profileId:profile,model:modelC,tier:'ask',carryExtensions:false};x.f.parentRelations.children.push(c);x.f.parentRelations.childrenTotal++;x.f.children[c.childTaskId]={snapshot:s,relations:{parentTaskId:plan.ordinaryA.taskId,children:[],childrenTotal:0,enabled:false,access:'read',workspaceMode:'shared'}};
 const t=started(s,'delegation',k.exactExpectedChildHostText,'delegate-'+c.attemptId);const receipt={delegationId:c.delegationId,childTaskId:c.childTaskId,state:'queued',resultRevision:0,asynchronous:true,workspaceMode:'shared',message:'已持久接受；不要在 shell 循环等待。 子任务在共用目录只读并行。'};return{k,c,s,t,receipt};
}
function finishChild(x,z){const r=x.q.decide(body(modelC,[user(env.child),user(z.k.exactExpectedChildHostText)]),x.f).response;assert.equal(r.text,z.k.fixedPlainAnswer);const i=finished(z.s,z.t,r.text);z.c.state='queued_for_parent';z.c.resultRevision=1;
 const n={itemId:randomUUID(),turnId:null,type:'notification',terminal:'completed',payload:{sourceKind:'child_result',delegationId:z.c.delegationId,childTaskId:z.c.childTaskId,attemptId:z.c.attemptId,status:'completed',summary:z.k.fixedPlainAnswer,sourceItemIds:[i.itemId],commits:null,title:z.k.title}};x.f.parent.items.push(n);
 z.notification='宿主子任务结果通知（来源 child_result，不是新的真人授权）。结果引用 '+n.itemId+'；子任务 '+z.k.title+' / '+z.c.childTaskId+'，attempt 1 状态 completed。正文通过 wy_observe 领取；此通知不含新授权。';return r;
}
function all(repeatEnv=false){
 const x=blue(targets(start({repeatEnv}))),a=attach(x,0);finishChild(x,a);x.h.push(out(x.blue,a.receipt));x.green=x.q.decide(body(modelP,x.h),x.f).response;assert.equal(x.green.args.requestKey,kids[1].requestKey);x.h.push(fc(x.green));const b=attach(x,1);finishChild(x,b);x.h.push(out(x.green,b.receipt,'part'));const t=x.q.decide(body(modelP,x.h),x.f).response;assert.equal(t.text,'A001_PARENT_TWO_RECEIPTS');x.h.push(ai(t.text));finished(x.f.parent,x.current,t.text);
 for(const z of [b,a]){const cur=started(x.f.parent,'notification',z.notification,'result-'+z.c.attemptId);z.c.state='delivered';x.h.push(user(z.notification));const r=x.q.decide(body(modelP,x.h),x.f).response;const expect=plan.finiteNativeBusinessPlan.originalResultNotifications.find(k=>k.expectedSummary===z.k.fixedPlainAnswer).fixedAcknowledgement;assert.equal(r.text,expect);x.h.push(ai(r.text));finished(x.f.parent,cur,r.text);}
 const end=x.q.assertComplete(x.f);assert(end.passed&&end.newResponseCount===8&&end.combinedResponseCount===9&&end.trace.length===8);assert.deepEqual(end.historicalBaseline,old.oldBaseline);return {x,end};
}
ok('exact closed preflight locks original one completed physical native history',()=>{const x=verifyOldClosedBeforeReopen();assert.equal(x.oldActualResponses,1);assert.equal(x.maximumNewResponses,8);});
ok('full finite eight NEW synthetic responses plus separately actual old baseline',()=>{const {end}=all();assert.deepEqual(end.trace.filter(r=>r.tool).map(r=>r.tool),['wy_targets','wy_delegate','wy_delegate']);assert(!end.trace.some(r=>r.stage==='baseline'));});
ok('exact original metadata may repeat only once immediately before new user after real old history',()=>assert.equal(all(true).end.newResponseCount,8));
ok('cannot arm or emit old baseline',()=>{const q=createA001ContinuationProtocol({env,allowPureTest:true}),f=facts();assert.throws(()=>q.arm('baseline',f),/old-completed-baseline-cannot-be-armed/);assert.throws(()=>sseEvents({kind:'text',model:modelP,text:plan.ordinaryFixedPlainAnswer}),/unapproved-fixed-answer/);});
function deny(name,fn,err){ok(name,()=>{const x=start();fn(x);assert.throws(()=>x.q.decide(body(modelP,x.h),x.f),err);assert(x.q.summary().poisoned);});}
deny('missing prior actual old native input/assistant cannot accept new action',x=>{x.h=[user(env.parent),user(plan.collaborationText)];},/original-native-transcript-changed/);
deny('old baseline input cannot be reissued',x=>{x.h=[user(env.parent),user(old.oldHistory[0].text),ai(old.oldHistory[1].text),user(plan.ordinaryText)];},/not-exact-collaboration-user/);
deny('actual original completed turn immutable',x=>{x.f.parent.turns[0].status='unknown';},/original-turn-unsettled-or-failed|original-completed-turn-changed/);
deny('actual original completed native answer immutable',x=>{x.f.parent.items[1].payload.text='different';},/original-completed-reply-changed/);
deny('new native binding identity cannot substitute old session',x=>{x.f.nativeContinuation.newParent.bindingId=randomUUID();},/actual-native-resume-not-proven/);
deny('new native session id cannot substitute old session',x=>{x.f.nativeContinuation.newParent.nativeId='other';},/actual-native-resume-not-proven/);
deny('no actual session_ready resumed proof means no host call',x=>{x.f.nativeContinuation.newParent.sessionReadyResumed=false;},/actual-native-resume-not-proven/);
deny('wrong generation or different current original new turn',x=>{x.f.nativeContinuation.newParent.generation=3;},/current-native-did-not-resume-original-binding/);
deny('unexpected repeated current native context rejected',x=>{x.h.splice(1,0,user(env.parent));},/unknown-repeated-native-environment/);
ok('exact native published target mismatch does not issue another key',()=>{const x=targets(start());x.h.push(out(x.targets,{targets:[{...actualTarget(x),revision:'0'.repeat(64)}]}));assert.throws(()=>x.q.decide(body(modelP,x.h),x.f),/actual-target-result-mismatch/);});
ok('actual receipt mismatch cannot issue second delegation',()=>{const x=blue(targets(start())),a=attach(x,0);x.h.push(out(x.blue,{...a.receipt,childTaskId:randomUUID()}));assert.throws(()=>x.q.decide(body(modelP,x.h),x.f),/original-delegation-receipt-mismatch/);});
ok('wrong local authority rejected',()=>{const r={socket:{remoteAddress:'127.0.0.1',localAddress:'127.0.0.1'},headers:{host:'127.0.0.1:3425',authorization:'Bearer magpie-codex'},method:'POST',url:'/v1/responses'};assert(checkExactLocalPublicRequest(r));assert.throws(()=>checkExactLocalPublicRequest({...r,headers:{...r.headers,authorization:'other'}}));});
for(const [n,f,args] of [['ordinary original row',inspectControl,['[data-testid="sidebar-agent-task"]']],['exact historical row',locate,[{selector:'.agent-task-view [data-history-row="00000000-0000-4000-8000-000000000000"]'},null]],['real composer',inspectControl,['.agent-task-view form.agent-composer textarea']],['read-only old navigation projection',inspectBotNav,[]],['Skills projection',inspectSkillsView,[]]])ok('dynamic CDP compile '+n,()=>assert.equal(typeof new Function('return '+expression(f,...args)),'function'));
const ui=readFileSync(join(ROOT,'driver-continuation/a001-continuation-ui-actions.mjs'),'utf8');const tr=readFileSync(join(ROOT,'driver-continuation/a001-continuation-transport.mjs'),'utf8');
ok('UI exposes only resumed history, toggle and new collaboration, no baseline handler',()=>{assert(ui.includes('resumeHistory:()=>stage(')&&!ui.includes('baseline:fixture')&&!ui.includes('navigate:()=>stage('));assert(tr.includes('MAX_POST=8')&&!tr.includes('MAX_POST=9'));});
const files=['a001-resume-contract.mjs','a001-continuation-protocol.mjs','a001-continuation-transport.mjs','a001-continuation-ui-actions.mjs','a001-geometry.mjs','audit-a001-continuation.py','a001_inert_contract.py','a001_run_plan_contract.py','continuation-run-plan-pure-preflight.py'];
const e=join(ROOT,'evidence/continuation-final-static-preflight.json');assert(!existsSync(e));writeFileSync(e,JSON.stringify({passed:true,checks,hashes:Object.fromEntries(files.map(f=>[f,sha(readFileSync(join(ROOT,'driver-continuation',f)))])),runPlanPreflightSHA256:sha(readFileSync(join(ROOT,'evidence/continuation-run-plan-pure-preflight.json'))),auditStaticSHA256:sha(readFileSync(join(ROOT,'evidence/continuation-audit-static-preflight.json'))),noActualAppOrListenerOrNativeStarted:true,onlyActualOldExistingHistoryReusedInPureExpectations:true},null,2)+'\n',{mode:0o600});console.log('PASS',checks.length,sha(readFileSync(e)));
