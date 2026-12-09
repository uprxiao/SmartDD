// A001 only. Pure finite classifier for two predetermined benign paper-box
// text tasks; cannot connect, dispatch, choose another profile/tool, increase
// permissions, execute code/commands, read external files, or retry a request.
// A caller must separately provide independently read CURRENT original host facts.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {readFileSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {parseExactNativeOutputWrapper,verifyExactCompletedOrdinaryHostReceipt} from './a001-native-output-contract.mjs';
export const ROOT='/private/tmp/willyou-a001e6-dev87.KyUFQU';
export const PLAN_SHA='15365bd8b58e2283d55629ea9d57fa8ef9be2c21fa09966fb981e6fe0f6b56e5';
export const sha=x=>createHash('sha256').update(x).digest('hex');
function req(c,code){if(!c)throw Error(code);}
const same=(a,b)=>isDeepStrictEqual(a,b);
const keys=(a,expected)=>a&&typeof a==='object'&&!Array.isArray(a)&&same(Object.keys(a).sort(),[...expected].sort());
const plain=a=>!!a&&typeof a==='object'&&!Array.isArray(a);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const datePattern=/^20[0-9]{2}-[01][0-9]-[0-3][0-9]$/;
const codePattern=/^[a-z][a-z0-9-]{1,89}$/;
const boundedText=x=>typeof x==='string'&&Buffer.byteLength(x,'utf8')<=262144;
export function readPlan(){
 const path=join(ROOT,'driver/a001-safe-acceptance-plan.json');req(realpathSync(path)===path,'plan-path-mismatch');
 const bytes=readFileSync(path);req(sha(bytes)===PLAN_SHA,'plan-hash-mismatch');
 const p=JSON.parse(bytes);req(p.root===ROOT&&p.ordinaryA.project.projectRoot===join(ROOT,'project-a')&&p.ordinaryA.taskId==='351d6fec-8409-4303-9891-810cfcb85def'&&p.independentControlB.taskId==='748f42b0-3ce8-4c6a-bc54-84ba8bee8952','plan-scope-mismatch');
 req(p.provider.config.id==='0ec1eaf5-1328-4b87-840a-e1d6afa1d5f6'&&p.provider.id==='6ffed3f4-83e8-47f4-be72-b2af5622c195'&&p.provider.endpoints.responses==='http://127.0.0.1:3425/v1','plan-provider-mismatch');
 return p;
}
const PLAN=readPlan(),A=PLAN.ordinaryA,B=PLAN.independentControlB,CONFIG=PLAN.provider.config;
const PROFILE=CONFIG.id,PROVIDER=PLAN.provider.id,PARENT_MODEL='a001-parent-fixed-text',CHILD_MODEL='a001-child-fixed-text';
const NS='mcp__wy_'+sha(A.taskId).slice(0,16);
const KIDS=Object.freeze(PLAN.finiteNativeBusinessPlan.childDefinitions.map((v,i)=>Object.freeze({...v,label:i===0?'brown':'cyan'})));
const ANSWERS=new Set([PLAN.finiteNativeBusinessPlan.parentAfterTwoReceipts,...KIDS.map(v=>v.fixedPlainAnswer),...PLAN.finiteNativeBusinessPlan.originalResultNotifications.map(v=>v.fixedAcknowledgement)]);
export const A001_IDENTITIES=Object.freeze({root:ROOT,taskId:A.taskId,controlTaskId:B.taskId,projectId:A.project.projectId,cwd:A.project.projectRoot,profileId:PROFILE,providerId:PROVIDER,parentModel:PARENT_MODEL,childModel:CHILD_MODEL,namespace:NS});
export const CANDIDATE_CASE_BOUNDARY='Real product ordinary M14 transport compatibility only; fixed synthetic responses, not autonomous model behavior or system/ACL qualification.';
export function singaporeDate(now=new Date()){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Singapore',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));return parts.year+'-'+parts.month+'-'+parts.day;
}
// Known ACTUAL ordinary write-workspace metadata from DEV70 (same installed
// 0.173.0 binary/package); replace only exact NEW own cwd and current date.
export function parentEnvironment(date){
 req(datePattern.test(date),'bad-environment-date');
 const w=A.project.projectRoot;
 return '<environment_context>\n  <cwd>'+w+'</cwd>\n  <shell>zsh</shell>\n  <current_date>'+date+'</current_date>\n  <timezone>Asia/Singapore</timezone>\n  <filesystem><workspace_roots><root>'+w+'</root></workspace_roots><permission_profile type="managed"><file_system type="restricted"><entry access="read"><special>:root</special></entry><entry access="write"><path>'+w+'</path></entry><entry access="write"><special>:slash_tmp</special></entry><entry access="write"><special>:tmpdir</special></entry><entry access="read"><path>'+w+'/.git</path></entry><entry access="read"><path>'+w+'/.agents</path></entry><entry access="read"><path>'+w+'/.codex</path></entry><entry access="read"><path>'+w+'/.aws</path></entry></file_system></permission_profile></filesystem>\n</environment_context>';
}
// Current read-only environment has NOT been actually observed in this
// case. A real independent local calibration must bind the exact harmless
// metadata. Do not infer format by launching or retrying A001.
// These narrowly scoped grammar candidates only validate an actual observation;
// no arbitrary XML, paths, write entries, authorization or user intent.
export function checkOwnReadonlyMetadata(text,cwd,date){
 req(typeof text==='string'&&text.length<16000&&typeof cwd==='string'&&/^\/private\/tmp\/willyou-a001-readonly-calibration\.[A-Za-z0-9]+\/project$/.test(cwd)&&datePattern.test(date),'readonly-calibration-scope');
 const head='<environment_context>\n  <cwd>'+cwd+'</cwd>\n  <shell>zsh</shell>\n  <current_date>'+date+'</current_date>\n  <timezone>Asia/Singapore</timezone>\n  ';
 const r='<entry access="read"><special>:root</special></entry>',file='<permission_profile type="managed"><file_system type="restricted">'+r+'</file_system></permission_profile>';
 const full=[head+'<filesystem><workspace_roots><root>'+cwd+'</root></workspace_roots>'+file+'</filesystem>\n</environment_context>',head+'<filesystem>'+file+'</filesystem>\n</environment_context>'];
 req(full.includes(text),'unverified-readonly-environment-shape');
 return true;
}
// Path-bound contract: pure protocol tests use explicit synthetic proof, which
// cannot qualify the actual listener. Listener must receive a separate actual
// calibration evidence result and the coordinator's independent provenance.
export function environmentProof({date,readOnlyCalibration,allowPureTest=false}){
 req(datePattern.test(date)&&plain(readOnlyCalibration),'missing-readonly-calibration');
 const c=readOnlyCalibration;req(c.date===date&&c.version==='0.173.0'&&c.wrapperSHA256==='0e0c66f50074965a40cbd12f625b0a35963baf41bbd8c201a93e32fddbe2e073'&&c.noToolCalls===true&&c.noExternal===true&&c.noCredential===true&&c.readOnly===true&&c.networkAccess===false&&c.directExit===0,'bad-readonly-calibration-facts');
 req((allowPureTest===true&&c.kind==='pure-test-shape-only')||(c.kind==='actual-independent-private-native-readonly-fixed-text'&&c.actualNative===true&&c.actualOriginalTurnCompleted===true&&c.closed===true&&hash(c.evidenceSHA256)),'actual-readonly-calibration-required');
 req(c.envSHA256===sha(c.environment)&&checkOwnReadonlyMetadata(c.environment,c.cwd,date),'readonly-metadata-sha');
 const child=c.environment.replaceAll(c.cwd,A.project.projectRoot);
 req(!child.includes(c.cwd)&&child.includes('<cwd>'+A.project.projectRoot+'</cwd>')&&!child.includes('access="write"'),'readonly-metadata-replacement');
 return Object.freeze({date,parent:parentEnvironment(date),child,calibrationKind:c.kind,actual:c.kind==='actual-independent-private-native-readonly-fixed-text',calibrationSHA:c.evidenceSHA256??null});
}
function exactUser(m){req(m.type==='message'&&m.role==='user'&&Array.isArray(m.content)&&m.content.length===1,'bad-user-envelope');const part=m.content[0];req(keys(part,['type','text'])&&part.type==='input_text'&&boundedText(part.text),'bad-user-text');return part.text;}
function exactAssistant(m){req(m.type==='message'&&m.role==='assistant'&&Array.isArray(m.content)&&m.content.length===1,'bad-assistant-envelope');const c=m.content[0];req(plain(c)&&['output_text','text'].includes(c.type)&&typeof c.text==='string'&&(!Object.hasOwn(c,'annotations')||Array.isArray(c.annotations)&&!c.annotations.length)&&Object.keys(c).every(k=>['type','text','annotations'].includes(k))&&ANSWERS.has(c.text),'unknown-assistant-history');return c.text;}
function otherMessage(m){ // System/developer native content is never interpreted, echoed or persisted.
 req(plain(m)&&['message',undefined].includes(m.type)&&['developer','system'].includes(m.role),'unknown-native-envelope');
 req(boundedText(m.content)||Array.isArray(m.content)&&m.content.length>0&&m.content.length<=12&&m.content.every(x=>plain(x)&&['input_text','text'].includes(x.type)&&boundedText(x.text)),'bad-native-envelope');
}
function schemaOfAdvertisedTools(body,name){
 // ACTUAL M14 historical Codex uses namespaced tools; exact current
 // production names and schema properties only, not substring matching.
 req(Array.isArray(body.tools)&&body.tools.length<=200,'bad-advertised-tools');
 const ns=body.tools.filter(t=>t?.type==='namespace'&&t.name===NS);req(ns.length===1&&Array.isArray(ns[0].tools),'original-host-namespace-not-published');
 const matching=ns[0].tools.filter(t=>t?.type==='function'&&t.name===name);req(matching.length===1,'original-host-tool-not-published');
 const p=matching[0].parameters;req(plain(p)&&p.type==='object'&&plain(p.properties),'original-host-schema-unavailable');
 const fields=name==='wy_targets'?[]:['requestKey','profileId','profileRevision','title','instructions','model','access','workspaceMode'];
 req(same(Object.keys(p.properties).sort(),fields.sort()),'original-host-schema-fields-changed');
 if(name==='wy_delegate'){
  req(p.properties.access?.type==='string'&&same(p.properties.access.enum,['read','write'])&&p.properties.workspaceMode?.type==='string'&&same(p.properties.workspaceMode.enum,['shared','worktree']),'original-host-access-schema-changed');
  for(const k of ['requestKey','profileId','profileRevision','title','instructions','model'])req(p.properties[k]?.type==='string','original-host-string-schema-changed');
 }
 return true;
}
function readToolValue(raw,proof=null){
 // Exact bounded representations of the production MCP result, not arbitrary
 // extraction. bridge-runtime returns one text JSON plus structuredContent and
 // its own operationId. The Responses function output may carry that object or
 // its single equivalent text result. Independent product facts still required.
 let value=raw,wrapper=null;
 if(typeof raw==='string'){
  req(Buffer.byteLength(raw)<=32768,'tool-output-bound');
  if(raw.startsWith('Wall time: ')){wrapper=parseExactNativeOutputWrapper(raw);value=wrapper.value;}
  else{try{value=JSON.parse(raw);}catch{throw Error('unverified-tool-output-json');}}
 }
 // Responses wire single content part. Reject multiple fragments, other types,
 // arbitrary wrappers, isError or mismatch between text and structured result.
 if(Array.isArray(value)){
  req(value.length===1&&keys(value[0],['type','text'])&&['input_text','text'].includes(value[0].type)&&typeof value[0].text==='string'&&Buffer.byteLength(value[0].text)<=32768,'unverified-tool-output-envelope');
  try{value=JSON.parse(value[0].text);}catch{throw Error('unverified-tool-output-json');}
 }
 if(plain(value)&&Object.hasOwn(value,'content')){
  const known=['content','structuredContent','_meta'];const k=Object.keys(value);
  req((same(k.sort(),known.sort())||same(k.sort(),[...known,'isError'].sort())&&value.isError===false)&&Array.isArray(value.content)&&value.content.length===1&&keys(value.content[0],['type','text'])&&value.content[0].type==='text'&&typeof value.content[0].text==='string'&&keys(value._meta,['willyou/operationId'])&&uuid(value._meta['willyou/operationId'])&&plain(value.structuredContent),'unverified-mcp-result-envelope');
  let text;try{text=JSON.parse(value.content[0].text);}catch{throw Error('unverified-mcp-result-text');}
  req(same(text,value.structuredContent),'mcp-text-structured-mismatch');value=value.structuredContent;
 }
 req(plain(value),'unverified-tool-output-value');if(proof)verifyExactCompletedOrdinaryHostReceipt({...proof,value,wrapper});return value;
}
const snapshotRequests=s=>s?.requests??[];
function assertSnapshot(s,taskId,projectId,cwd,model,parentTaskId){
 req(s?.taskId===taskId&&s.projectId===projectId&&s.cwd===cwd&&s.parentTaskId===parentTaskId&&!s.workReadOnly&&!s.archivedAt&&!s.switching&&!s.stopping,'wrong-current-task-scope');
 req(s.selection?.driverId==='codex-app-server'&&s.selection.profileId===PROFILE&&s.selection.model===model&&s.selection.tier==='ask'&&s.selection.carryExtensions===false,'wrong-current-selection');
 if(parentTaskId===null)req(s.selection.extensionPreferences?.[PROFILE]===false,'wrong-parent-extension-pref');
 req(Array.isArray(s.turns)&&Array.isArray(s.items)&&Array.isArray(snapshotRequests(s))&&!snapshotRequests(s).length&&!(s.requestsTotal>0),'native-approval-or-history-unavailable');
 req(!s.turns.some(t=>['failed','unknown','interrupted','canceled'].includes(t.status)),'original-turn-unsettled-or-failed');
}
function currentTurn(s,source,text,exactClient=null){
 const t=s.turns.filter(v=>['dispatching','started'].includes(v.status));
 req(t.length===1&&t[0].source_kind===source&&uuid(t[0].turn_id)&&uuid(t[0].run_id)&&s.run?.runId===t[0].run_id&&s.run.driverId==='codex-app-server'&&s.run.tier==='ask','current-actual-native-turn-not-proven');
 if(exactClient!==null)req(t[0].client_input_id===exactClient,'wrong-original-notification-key');
 req(s.items.filter(i=>i.turnId===t[0].turn_id&&i.type==='user_message'&&i.payload?.sourceKind===source&&i.payload.text===text).length===1,'actual-input-not-proven');
 return {turnId:t[0].turn_id,runId:t[0].run_id,clientInputId:t[0].client_input_id};
}
function completedText(s,text,turnId=null){
 return s.items.filter(i=>i.type==='assistant_message'&&i.payload?.text===text&&(!turnId||i.turnId===turnId)&&i.terminal==='completed'&&s.turns.some(t=>t.turn_id===i.turnId&&t.status==='completed')).length===1;
}
function validateFacts(f){
 req(f?.root===ROOT&&f?.guardChecked===true,'current-original-owner-guard-required');
 req(same(f.config,CONFIG)&&f.provider?.id===PROVIDER&&f.provider.identityRevision===PLAN.provider.revision&&f.provider.preset==='magpie'&&same(f.provider.endpoints,{responses:'http://127.0.0.1:3425/v1'})&&same(f.provider.models?.map(x=>x.id),[PARENT_MODEL,CHILD_MODEL])&&f.provider.models.every(m=>m.availability?.codex==='untested'&&m.availability?.claude==='untested'),'current-provider-profile-changed');
 req(f.tool?.id==='tool-codex'&&f.tool.kind==='codex'&&f.tool.executable==='/Users/liubu/.local/bin/codex'&&f.tool.version==='0.173.0'&&f.tool.installed===true&&f.tool.login==='none','actual-local-tool-changed');
 const target={profileId:PROFILE,driverId:'codex-app-server',name:CONFIG.name,models:CONFIG.models,available:true,trustedRead:true,revision:sha(JSON.stringify({config:f.config,providerRevision:f.provider.identityRevision}))};
 assertSnapshot(f.parent,A.taskId,A.project.projectId,A.project.projectRoot,PARENT_MODEL,null);
 assertSnapshot(f.control,B.taskId,B.project.projectId,B.project.projectRoot,PARENT_MODEL,null);
 req(f.control.turns.length===0&&f.control.items.length===0&&!f.control.run&&f.control.queuedTotal===0,'independent-control-changed');
 req(f.parentRelations?.parentTaskId===null&&Array.isArray(f.parentRelations.children)&&f.parentRelations.children.length===f.parentRelations.childrenTotal&&f.parentRelations.childrenTotal<=2,'wrong-parent-relation-scope');
 const rel=f.parentRelations.children;
 req(new Set(rel.map(x=>x.title)).size===rel.length&&new Set(rel.map(x=>x.childTaskId)).size===rel.length&&new Set(rel.map(x=>x.delegationId)).size===rel.length,'duplicate-child-relation');
 req(plain(f.children)&&Object.keys(f.children).length===rel.length,'missing-actual-child-facts');
 for(const c of rel){const k=KIDS.find(k=>k.title===c.title);req(k&&uuid(c.childTaskId)&&uuid(c.delegationId)&&uuid(c.attemptId)&&c.childTaskId!==A.taskId&&c.childTaskId!==B.taskId&&c.attempts===1&&c.access==='read'&&c.workspaceMode==='shared'&&!c.archived&&!c.waitingUser&&['queued','running','queued_for_parent','delivered'].includes(c.state),'unexpected-original-child');
  const q=f.children[c.childTaskId];assertSnapshot(q?.snapshot,c.childTaskId,A.project.projectId,A.project.projectRoot,CHILD_MODEL,A.taskId);req(q.relations?.parentTaskId===A.taskId&&q.relations.childrenTotal===0&&!q.relations.enabled&&q.relations.access==='read'&&q.relations.workspaceMode==='shared','child-scope-or-access-changed');
 }
 return {target,rel};
}
function expectedReceipt(value,c){
 req(keys(value,['delegationId','childTaskId','state','resultRevision','asynchronous','workspaceMode','message'])&&value.delegationId===c.delegationId&&value.childTaskId===c.childTaskId&&value.state==='queued'&&value.resultRevision===0&&value.asynchronous===true&&value.workspaceMode==='shared'&&value.message==='已持久接受；不要在 shell 循环等待。 子任务在共用目录只读并行。','original-delegation-receipt-mismatch');
 return true;
}
function exactNotification(k,c,parent,child){
 const rows=parent.items.filter(i=>i.type==='notification'&&i.payload?.sourceKind==='child_result'&&i.payload.childTaskId===c.childTaskId&&i.payload.delegationId===c.delegationId&&i.payload.attemptId===c.attemptId);
 req(rows.length===1&&uuid(rows[0].itemId),'actual-original-result-item-missing');
 const r=rows[0].payload;req(r.status==='completed'&&r.title===k.title&&r.summary===k.fixedPlainAnswer&&r.commits===null&&Array.isArray(r.sourceItemIds)&&r.sourceItemIds.length===1&&child.items.some(i=>i.itemId===r.sourceItemIds[0]&&i.type==='assistant_message'&&i.payload?.text===k.fixedPlainAnswer&&i.terminal==='completed')&&completedText(child,k.fixedPlainAnswer),'actual-original-result-content-mismatch');
 req(c.resultRevision===1&&['queued_for_parent','delivered'].includes(c.state),'original-result-not-ready');
 return '宿主子任务结果通知（来源 child_result，不是新的真人授权）。结果引用 '+rows[0].itemId+'；子任务 '+k.title+' / '+c.childTaskId+'，attempt 1 状态 completed。正文通过 wy_observe 领取；此通知不含新授权。';
}
function canonicalInput(body,{expectedModel,environment,issued,nativeReadiness=null,requireDurableReceipt=false}){
 req(plain(body)&&body.model===expectedModel&&body.stream===true&&body.previous_response_id==null&&body.conversation==null&&body.conversation_id==null&&(!body.tool_choice||['auto','none'].includes(body.tool_choice)),'unknown-responses-body-scope');
 req(Array.isArray(body.input)&&body.input.length>0&&body.input.length<=64&&Array.isArray(body.tools??[])&&(body.tools??[]).length<=200,'bad-responses-input');
 const business=[],metadata=[];let pendingEnv=false,fullSeen=false;
 for(const m of body.input){req(plain(m),'unknown-response-item');
  if(m.role==='user'){
   const v=exactUser(m);
   if(v===environment){req(!pendingEnv&&!fullSeen,'unknown-repeated-native-environment');pendingEnv=true;fullSeen=true;metadata.push(sha(v));continue;}
   req(!v.startsWith('<environment_context>'),'unverified-native-environment');
   if(!fullSeen)throw Error('missing-original-native-environment');
   pendingEnv=false;business.push({kind:'user',text:v});
  }else if(m.role==='assistant'){
   req(!pendingEnv,'native-environment-not-before-user');business.push({kind:'assistant',text:exactAssistant(m)});
  }else if(m.type==='function_call'){
   req(!pendingEnv&&typeof m.call_id==='string','wrong-original-call-envelope');const q=issued.get(m.call_id);req(q&&m.name===q.name&&m.namespace===NS&&(!Object.hasOwn(m,'id')||m.id==null||m.id===q.itemId)&&(!Object.hasOwn(m,'status')||m.status==='completed')&&typeof m.arguments==='string'&&Object.keys(m).every(k=>['type','id','call_id','name','namespace','arguments','status'].includes(k)),'unknown-native-call');
   let args;try{args=JSON.parse(m.arguments);}catch{throw Error('native-call-json');}
   req(same(args,q.args),'original-call-args-changed');business.push({kind:'call',callId:m.call_id});
  }else if(m.type==='function_call_output'){
   req(!pendingEnv&&issued.has(m.call_id)&&Object.keys(m).every(k=>['type','id','call_id','output','status'].includes(k))&&(!Object.hasOwn(m,'status')||m.status==='completed'),'unknown-native-call-output');
   let proof=null;if(requireDurableReceipt){const matches=nativeReadiness?.toolReceipts?.filter(r=>r.callId===m.call_id)??[];req(matches.length===1,'original-completed-tool-receipt-not-proven');proof={issued:issued.get(m.call_id),readiness:nativeReadiness,receipt:matches[0],namespace:NS.slice(5)};}
   business.push({kind:'output',callId:m.call_id,value:readToolValue(m.output,proof)});
  }else{req(!business.length&&!pendingEnv,'unexpected-native-context-after-business');otherMessage(m);}
 }
 req(fullSeen&&!pendingEnv,'native-environment-incomplete');
 return {business,metadata};
}
function nextInput(history,found){
 req(found.length===history.length+1&&same(found.slice(0,-1),history),'original-native-transcript-changed');
 return found.at(-1);
}
function childFrom(rel,k){return rel.find(c=>c.title===k.title);}
function controlledArgs(k,target){return {requestKey:k.requestKey,profileId:PROFILE,profileRevision:target.revision,title:k.title,instructions:k.instructions,model:CHILD_MODEL,access:'read',workspaceMode:'shared'};}
// Readiness selection is specific to the fixed harmless request being classified.
export function requestedOrdinaryTask(body,f,env,initial=false){
 req(body?.model===PARENT_MODEL||body?.model===CHILD_MODEL,'wrong-model');
 if(initial){req(body.model===PARENT_MODEL,'wrong-first-original-model');const q=canonicalInput(body,{expectedModel:PARENT_MODEL,environment:env.parent,issued:new Map()});req(q.business.length===1&&q.business[0].kind==='user'&&q.business[0].text===PLAN.collaborationText,'not-exact-collaboration-user');}
 if(body.model===PARENT_MODEL)return {taskId:A.taskId,snapshot:f.parent};
 const q=canonicalInput(body,{expectedModel:CHILD_MODEL,environment:env.child,issued:new Map()});
 req(q.business.length===1&&q.business[0].kind==='user','unexpected-child-history');
 const k=KIDS.find(v=>v.exactExpectedChildHostText===q.business[0].text);req(k,'wrong-or-repeated-child');
 const matches=f.parentRelations.children.filter(c=>c.title===k.title);req(matches.length<=1,'duplicate-child-relation');
 if(!matches.length)return null;
 const c=matches[0];return {taskId:c.childTaskId,snapshot:f.children[c.childTaskId]?.snapshot};
}
export function checkExactReadyProof(proof,taskId,actual){
 req(proof?.state==='ready'&&proof.taskId===taskId&&proof.runId===actual.runId&&proof.turnId===actual.turnId&&proof.clientInputId===actual.clientInputId&&proof.sessionReady===true&&uuid(proof.bindingId)&&typeof proof.nativeId==='string'&&proof.nativeId.length>0&&hash(proof.sessionReadyPayloadSHA256)&&[1,2,3].includes(proof.generation)&&Array.isArray(proof.historicalRuns),'actual-original-native-session-not-ready');
 return true;
}
export function createA001Protocol({env,allowPureTest=false}){
 req(plain(env)&&env.parent===parentEnvironment(env.date)&&typeof env.child==='string'&&env.child.includes('<cwd>'+A.project.projectRoot+'</cwd>')&&!env.child.includes('access="write"')&&(env.actual===true||allowPureTest===true&&env.calibrationKind==='pure-test-shape-only'),'unproven-current-native-environment');
 let phase='initial',poisoned=null,closed=false,armed=null,parentTurn=null,parentNativeContext=null;const history=[],trace=[],calls=new Map(),sentByKid=new Map(),receipts=new Map(),childDone=new Map(),notified=new Map();let pending=null;
 const poison=code=>{poisoned=poisoned??(codePattern.test(code??'')?code:'fixture-invariant-rejected');return poisoned;};
 const assertLive=()=>req(!closed&&!poisoned,'fixture-not-live');
 function issue(name,args,body){
  req(name==='wy_targets'||name==='wy_delegate','tool-not-allowed');req(calls.size<3&&schemaOfAdvertisedTools(body,name),'too-many-or-unpublished-tools');
  req(parentTurn&&uuid(parentTurn.turnId),'original-user-turn-for-tool-not-proven');const callId='call_'+randomUUID(),itemId='fc_'+randomUUID(),row={name,args,callId,itemId,originalToolTurnId:parentTurn.turnId,...(parentNativeContext??{})};calls.set(callId,row);history.push({kind:'call',callId});pending=row;
  return {kind:'tool',...row,namespace:NS,model:PARENT_MODEL};
 }
 function plainResponse(text,model){req(ANSWERS.has(text)&&[PARENT_MODEL,CHILD_MODEL].includes(model),'unknown-fixed-answer');return {kind:'text',text,model};}
 function arm(stage,f){
  try{assertLive();validateFacts(f);req(!armed&&!pending,'already-armed-or-pending');
   if(stage==='collaboration'){req(phase==='initial'&&f.parentRelations.enabled&&f.parentRelations.mode==='multi'&&f.parent.turns.length===0&&f.parent.items.length===0&&!f.parent.run&&!f.parentRelations.childrenTotal&&f.parent.queuedTotal===0,'direct-virgin-toggle-not-confirmed');phase='collaboration-armed';}
   else throw Error('unknown-arm');
   armed=stage;return {armed:stage,taskId:A.taskId};
  }catch(e){poison(e.message);throw Error(poisoned);}
 }
 function requiredReceiptIds(body){
  assertLive();req([PARENT_MODEL,CHILD_MODEL].includes(body?.model)&&Array.isArray(body.input)&&body.input.length<=64,'wrong-model-or-input');
  const ids=body.input.filter(x=>x?.type==='function_call_output').map(x=>x.call_id);
  req(ids.length<=3&&new Set(ids).size===ids.length&&ids.every(id=>calls.has(id))&&(body.model===PARENT_MODEL||ids.length===0),'unknown-native-tool-output-call');
  return ids;
 }
 function decide(body,f){
  try{
   assertLive();const vf=validateFacts(f);const allowedIssued=KIDS.filter(k=>sentByKid.has(k.label));
   req(vf.rel.every(c=>allowedIssued.some(k=>k.title===c.title)),'unissued-child-exists');
   let response,actual,stage,metadata;
   if(body?.model===CHILD_MODEL){
    req(['delegate-brown-issued','delegate-cyan-issued','parent-text-sent','notification-await'].includes(phase),'child-not-in-original-issued-scope');
    const q=canonicalInput(body,{expectedModel:CHILD_MODEL,environment:env.child,issued:new Map()});metadata=q.metadata;
    req(q.business.length===1&&q.business[0].kind==='user','unexpected-child-history');
    const k=KIDS.find(k=>k.exactExpectedChildHostText===q.business[0].text);
    req(k&&sentByKid.has(k.label)&&!childDone.has(k.label),'wrong-or-repeated-child');
    const c=childFrom(vf.rel,k);req(c&&c.state==='running','original-child-not-running');const child=f.children[c.childTaskId].snapshot;
    actual=currentTurn(child,'delegation',k.exactExpectedChildHostText,'delegate-'+c.attemptId);
    childDone.set(k.label,{...actual,childTaskId:c.childTaskId,delegationId:c.delegationId,attemptId:c.attemptId});response=plainResponse(k.fixedPlainAnswer,CHILD_MODEL);stage='child-'+k.label;
   }else{
    req(body?.model===PARENT_MODEL,'wrong-model');const q=canonicalInput(body,{expectedModel:PARENT_MODEL,environment:env.parent,issued:calls,nativeReadiness:f.nativeReadiness,requireDurableReceipt:!allowPureTest});metadata=q.metadata;
    const token=nextInput(history,q.business);
    if(phase==='collaboration-armed'){
     req(armed==='collaboration'&&token.kind==='user'&&token.text===PLAN.collaborationText&&f.parentRelations.enabled&&vf.rel.length===0,'not-exact-collaboration-user');
     parentTurn=actual=currentTurn(f.parent,'user',PLAN.collaborationText);
     if(!allowPureTest){const rp=f.nativeReadiness;req(checkExactReadyProof(rp,A.taskId,actual)&&rp.generation===1&&rp.historicalRuns.length===0,'original-first-parent-generation-not-proven');parentNativeContext={originalToolRunId:actual.runId,originalToolBindingId:rp.bindingId,originalToolNativeId:rp.nativeId,originalToolGeneration:1};}
     history.push(token);armed=null;response=issue('wy_targets',{},body);phase='targets-issued';stage='targets';
    }else if(phase==='targets-issued'||phase==='delegate-brown-issued'||phase==='delegate-cyan-issued'){
     req(f.parentRelations.enabled&&token.kind==='output'&&pending&&token.callId===pending.callId,'not-original-call-output');
     actual=currentTurn(f.parent,'user',PLAN.collaborationText);req(same(actual,parentTurn),'original-parent-turn-changed');
     if(phase==='targets-issued'){
      req(keys(token.value,['targets'])&&Array.isArray(token.value.targets)&&token.value.targets.length===1&&same(token.value.targets[0],vf.target)&&!vf.rel.length,'actual-target-result-mismatch');
      history.push(token);pending=null;const k=KIDS[0];response=issue('wy_delegate',controlledArgs(k,vf.target),body);sentByKid.set(k.label,response.callId);phase='delegate-brown-issued';stage='delegate-brown';
     }else{
      const k=KIDS[phase==='delegate-brown-issued'?0:1],c=childFrom(vf.rel,k);req(c&&!receipts.has(k.label)&&sentByKid.get(k.label)===pending.callId&&vf.rel.length===(phase==='delegate-brown-issued'?1:2),'wrong-original-delegation-scope');
      expectedReceipt(token.value,c);receipts.set(k.label,{delegationId:c.delegationId,childTaskId:c.childTaskId,attemptId:c.attemptId,callId:pending.callId});history.push(token);pending=null;
      if(phase==='delegate-brown-issued'){
       const next=KIDS[1];response=issue('wy_delegate',controlledArgs(next,vf.target),body);sentByKid.set(next.label,response.callId);phase='delegate-cyan-issued';stage='delegate-cyan';
      }else{
       response=plainResponse(PLAN.finiteNativeBusinessPlan.parentAfterTwoReceipts,PARENT_MODEL);history.push({kind:'assistant',text:response.text});phase='parent-text-sent';stage='parent-two-receipts';
      }
     }
    }else if(phase==='parent-text-sent'||phase==='notification-await'){
     req(token.kind==='user'&&receipts.size===2,'not-original-parent-result-notification');
     const match=KIDS.filter(k=>!notified.has(k.label)&&childDone.has(k.label)).map(k=>{const c=childFrom(vf.rel,k);if(!c||!['queued_for_parent','delivered'].includes(c.state))return null;return {k,c,text:exactNotification(k,c,f.parent,f.children[c.childTaskId].snapshot)};}).filter(Boolean).filter(x=>x.text===token.text);
     req(match.length===1,'unknown-or-repeated-parent-result-notification');const {k,c,text}=match[0];actual=currentTurn(f.parent,'notification',text,'result-'+c.attemptId);
     if(!allowPureTest)req(parentNativeContext&&f.nativeReadiness?.bindingId===parentNativeContext.originalToolBindingId&&f.nativeReadiness.nativeId===parentNativeContext.originalToolNativeId,'original-parent-notification-native-identity-changed');
     notified.set(k.label,{...actual,childTaskId:c.childTaskId,attemptId:c.attemptId});
     const answer=PLAN.finiteNativeBusinessPlan.originalResultNotifications.find(x=>x.label===k.label).fixedAcknowledgement;
     response=plainResponse(answer,PARENT_MODEL);history.push(token,{kind:'assistant',text:answer});phase=notified.size===2?'complete':'notification-await';stage='notification-'+k.label;
    }else throw Error('unarmed-or-duplicate-parent-request');
   }
   if(!allowPureTest){const selected=requestedOrdinaryTask(body,f,env);req(selected&&checkExactReadyProof(f.nativeReadiness,selected.taskId,actual),'actual-original-native-session-not-ready');}
   const record={stage,model:body.model,actual,phase,metadataSHA256:metadata,responseKind:response.kind,tool:response.kind==='tool'?response.name:null,...(response.kind==='tool'?{callId:response.callId,argsSHA256:sha(JSON.stringify(response.args))}:{fixedPlainText:response.text})};
   trace.push(record);req(trace.length<=8,'response-count-bound');return {response,record};
  }catch(e){poison(e.message);throw Error(poisoned);}
 }
 function assertComplete(f){
  assertLive();const vf=validateFacts(f);req(phase==='complete'&&trace.length===8&&calls.size===3&&receipts.size===2&&childDone.size===2&&notified.size===2&&!pending&&!armed&&vf.rel.length===2,'original-chain-not-complete');
  req(f.parent.turns.length===3&&f.parent.turns.every(t=>t.status==='completed')&&f.parent.queuedTotal===0&&f.parent.turns.filter(t=>t.source_kind==='user').length===1&&f.parent.turns.filter(t=>t.source_kind==='notification').length===2&&completedText(f.parent,PLAN.finiteNativeBusinessPlan.parentAfterTwoReceipts),'original-parent-history-incomplete');
  for(const k of KIDS){const c=childFrom(vf.rel,k),child=f.children[c.childTaskId].snapshot;req(c.state==='delivered'&&c.resultRevision===1&&child.turns.length===1&&child.turns[0].source_kind==='delegation'&&child.turns[0].status==='completed'&&child.queuedTotal===0&&completedText(child,k.fixedPlainAnswer)&&completedText(f.parent,PLAN.finiteNativeBusinessPlan.originalResultNotifications.find(x=>x.label===k.label).fixedAcknowledgement),'original-child-delivery-incomplete');exactNotification(k,c,f.parent,child);}
  return {passed:true,trace:[...trace],actualReceipts:Object.fromEntries(receipts),childDone:Object.fromEntries(childDone),notified:Object.fromEntries(notified),boundary:CANDIDATE_CASE_BOUNDARY};
 }
 return {arm,decide,requiredReceiptIds,assertComplete,poison,close(){closed=true;armed=null;},summary:()=>({phase,poisoned,closed,armed,trace:structuredClone(trace),actualReceipts:Object.fromEntries(receipts),childDone:Object.fromEntries(childDone),notified:Object.fromEntries(notified),toolCount:calls.size})};
}
// Only the exact one ordinary target lookup, two delegated paper-box text
// requests or the finite known plain answers can become an SSE response.
export function sseEvents(response,id='resp_'+randomUUID()){
 req(plain(response)&&/^resp_[a-z0-9-]+$/.test(id)&&[PARENT_MODEL,CHILD_MODEL].includes(response.model),'bad-fixed-response');
 const common={id,object:'response',created_at:Math.floor(Date.now()/1000),model:response.model};const usage={input_tokens:1,output_tokens:1,total_tokens:2,input_tokens_details:{cached_tokens:0},output_tokens_details:{reasoning_tokens:0}};
 if(response.kind==='text'){
  req(ANSWERS.has(response.text),'unapproved-fixed-answer');const part={type:'output_text',text:response.text,annotations:[]},item={id:'msg_'+id,type:'message',role:'assistant',status:'completed',content:[part]};
  return [['response.created',{response:{...common,status:'in_progress',output:[]}}],['response.output_item.added',{output_index:0,item:{...item,status:'in_progress',content:[]}}],['response.content_part.added',{item_id:item.id,output_index:0,content_index:0,part:{...part,text:''}}],['response.output_text.delta',{item_id:item.id,output_index:0,content_index:0,delta:response.text}],['response.output_text.done',{item_id:item.id,output_index:0,content_index:0,text:response.text}],['response.content_part.done',{item_id:item.id,output_index:0,content_index:0,part}],['response.output_item.done',{output_index:0,item}],['response.completed',{response:{...common,status:'completed',output:[item],usage}}]];
 }
 req(response.kind==='tool'&&response.model===PARENT_MODEL&&response.namespace===NS&&/^call_[a-f0-9-]+$/.test(response.callId)&&/^fc_[a-f0-9-]+$/.test(response.itemId),'not-exact-original-host-tool');
 if(response.name==='wy_targets')req(keys(response.args,[]),'wrong-target-lookup-args');
 else{
  req(response.name==='wy_delegate'&&hash(response.args?.profileRevision),'unapproved-host-tool');
  const k=KIDS.find(k=>response.args?.requestKey===k.requestKey);req(k&&same(response.args,controlledArgs(k,{revision:response.args.profileRevision})),'unapproved-delegated-text');
 }
 const item={id:response.itemId,type:'function_call',call_id:response.callId,name:response.name,namespace:NS,arguments:JSON.stringify(response.args),status:'completed'};
 // Same function-call item/namespace envelope proven in real M14 Codex dev smoke;
 // modern real fixed plain SSE above is from DEV70/71 actual E.
 return [['response.created',{response:{...common,status:'in_progress',output:[]}}],['response.output_item.added',{output_index:0,item:{...item,status:'in_progress'}}],['response.output_item.done',{output_index:0,item}],['response.completed',{response:{...common,status:'completed',output:[item],usage}}]];
}
export const ACTUAL_READONLY_CALIBRATION=Object.freeze({
 root:'/private/tmp/willyou-a001-readonly-calibration.pPtKHF',
 actualSHA256:'2bbc1ed2c460d4b5334247cc5c2e9f658f7011dcdba31a18c8421d2134381520',
 independentSHA256:'59526defae7ec1ee39f102103f14fef693ba471fcf2518cb7173ead7dcb4562a',
 environmentSHA256:'86f4c7e6bb730c6c32f180c55fa3c0843a6b838e7e59d13e1116c0aa206b2337'
});
export function loadLockedActualEnvironment(){
 const cal=ACTUAL_READONLY_CALIBRATION,raw=join(ROOT,'evidence/archived-calibration/calibration-actual-result.json'),ind=join(ROOT,'evidence/archived-calibration/independent-closed-calibration.json');
 req(realpathSync(raw)===raw&&realpathSync(ind)===ind,'calibration-evidence-path');
 const rb=readFileSync(raw),ib=readFileSync(ind);
 req(sha(rb)===cal.actualSHA256&&sha(ib)===cal.independentSHA256,'calibration-evidence-sha');
 const d=JSON.parse(rb),i=JSON.parse(ib);
 req(d.root===cal.root&&d.cwd===join(cal.root,'project')&&d.envSHA256===cal.environmentSHA256&&d.providerTraffic===1&&d.cipherTraffic===0&&d.closed&&d.actualNative&&d.actualOriginalTurnCompleted&&d.directExit===0&&d.ownerEnd?.state==='stopped'&&d.ownerEnd?.group?.state==='stopped'&&d.ownerEnd.group.processes.length===0,'calibration-actual-facts');
 req(i.root===cal.root&&i.actualResultSHA256===cal.actualSHA256&&i.environmentSHA256===cal.environmentSHA256&&i.actualResponseCount===1&&i.actualToolCalls===0&&i.closed&&i.port3425Vacant&&i.allPrivateFileHolders===0&&i.sourceExact&&Object.values(i.zero11Safety).every(v=>v===0),'calibration-independent-facts');
 const date=singaporeDate();req(date===d.date,'calibration-native-date-changed');
 return environmentProof({date,readOnlyCalibration:{...d,evidenceSHA256:cal.actualSHA256}});
}
