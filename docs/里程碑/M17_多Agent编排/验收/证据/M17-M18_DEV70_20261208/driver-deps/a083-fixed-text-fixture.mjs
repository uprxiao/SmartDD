// Explicitly controlled local fixed TEXT only, adapted from the archived, actual M16 C28 timing-model-fixture respondCodex SSE envelope.
// Import/describe/classify/preflight never bind a listener. No model/vendor/CLI call, tool responses, proxy, outbound code or credentials storage.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {writeFileSync,existsSync,realpathSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {ACTIONS,CONTINUES,MODEL,ENDPOINT,REPLY,validateAudit,expectAction,privatePath,sha} from './a083-contract.mjs';
export const FIXTURE_ID='A083 fixed synthetic text only; no provider/service auth; no tool invocation';
const MAX_REQUEST=3_000_000;
// Exact current Send context from DEV67a/b src/main/core/schedules/unattended.ts: FIXED_SCHEDULE_CONTEXT + scheduleDispatchContext('scheduled') + marker.
export const HOST_SCHEDULE_CONTEXT=['【WillYou 宿主执行上下文】本次由 WillYou 内置调度器自动触发。这是无人值守的正式计划执行。','本计划唯一正式调度入口是 WillYou 内置定时任务。宿主负责触发；不需要询问用户如何定时，也不要另行创建或配置调度。','按用户已明确的业务范围和权限执行；普通低风险决定自行判断并记录依据，不请求用户选择。必须本人授权、登录等仍使用原审批机制。遇到不可推断的必要业务规则或工具失败，提供原回执、已完成部分、原因和待处理项，不把进度当最终结果。','如果本轮业务澄清未获回答，仍应完成可执行的部分。最终回复必须给出本轮成果和未完成事项，并在末尾独立一行写 WILLYOU_SCHEDULE_RESULT: COMPLETED（确已完成）或 WILLYOU_SCHEDULE_RESULT: NEEDS_RULE（仍缺规则）；不得谎报完成。'].join('\n');
// The prior closed synthetic rollout's only authorized environment record
// is pinned as a full literal, not an open-ended marker or permissive XML parser.
// The only variation is its exact NEW audited physical project/worktree path.
export const FRESH_A083_SCOPE=Object.freeze({"outer":"/private/tmp/willyou-a083-dev60-3UOvbz/tmp/case-ggoUWx","oldDBSHA256":"b43e8f05752632bc276269c38547ca55c7f695c4c2adbdc343ecf213e992a0cb","auditFileSHA256":"f25a1a6c6bdb1e30e3a9f497024cd160a1020c0aabcc541a25c3eb39566a23cc","turnIds":{"ordinaryContinue":"6d8a6f8f-ecf4-48a5-9842-b5f068e0408c","ordinaryCancel":"7f16a558-8489-489a-8ebc-68a6a021d2b5","scheduleContinue":"b6eb78e2-01a2-4aa0-972f-9fcd34acd9f0","scheduleCancel":"91d52d32-db6a-4472-8db3-ae991c637581"}} );
export const NATIVE_ENV_TEMPLATE="<environment_context>\n  <cwd>@EXACT_CWD@</cwd>\n  <shell>zsh</shell>\n  <current_date>2026-12-08</current_date>\n  <timezone>Asia/Singapore</timezone>\n  <filesystem><workspace_roots><root>@EXACT_CWD@</root></workspace_roots><permission_profile type=\"managed\"><file_system type=\"restricted\"><entry access=\"read\"><special>:root</special></entry><entry access=\"write\"><path>@EXACT_CWD@</path></entry><entry access=\"write\"><special>:slash_tmp</special></entry><entry access=\"write\"><special>:tmpdir</special></entry><entry access=\"read\"><path>@EXACT_CWD@/.git</path></entry><entry access=\"read\"><path>@EXACT_CWD@/.agents</path></entry><entry access=\"read\"><path>@EXACT_CWD@/.codex</path></entry><entry access=\"read\"><path>@EXACT_CWD@/.aws</path></entry></file_system></permission_profile></filesystem>\n</environment_context>";
export function assertFreshEnvironmentScope(audit){const a=validateAudit(audit);assert.equal(a.outer,FRESH_A083_SCOPE.outer,'This new one-time fixture cannot open or accept the earlier red root');assert.equal(a.physical[a.db].sha256,FRESH_A083_SCOPE.oldDBSHA256);for(const action of ACTIONS)assert.equal(a.acceptedVirginKeys[action].turnId,FRESH_A083_SCOPE.turnIds[action]);return a;}
export function expectedNativeEnvironment(audit,action){const a=assertFreshEnvironmentScope(audit);assert(CONTINUES.includes(action));const key=expectAction(a,action),cwd=action==='ordinaryContinue'?a.project.path:key.workspace;assert(typeof cwd==='string'&&cwd.startsWith(a.outer+'/')&&/^\/private\/tmp\/willyou-a083-dev60-[A-Za-z0-9]+\/tmp\/case-[A-Za-z0-9]+\/(?:project|home\/\.willyou\/worktrees\/schedule-[a-f0-9-]+)$/.test(cwd));return NATIVE_ENV_TEMPLATE.replaceAll('@EXACT_CWD@',cwd);}
function req(condition,code){if(!condition)throw Error(code);}
function exactTextUserMessage(m){
 req(m&&m.type==='message'&&m.role==='user'&&Array.isArray(m.content)&&m.content.length===1,'unexpected-user-message-shape');
 const part=m.content[0];req(part&&part.type==='input_text'&&typeof part.text==='string'&&Object.keys(part).length===2&&Object.hasOwn(part,'text')&&Object.hasOwn(part,'type'),'unexpected-user-text-part');return part.text;
}
function nativeOtherEnvelope(m){
 // Developer/system content may accompany the actual native protocol. Its
 // content is never interpreted, echoed, persisted or used as an authorization.
 req(m&&typeof m==='object'&&['message',undefined].includes(m.type)&&['developer','system'].includes(m.role),'unexpected-nonuser-envelope');
 req(typeof m.content==='string'||Array.isArray(m.content)&&m.content.length>0&&m.content.every(x=>x&&['input_text','text'].includes(x.type)&&typeof x.text==='string'),'unexpected-nonuser-content-shape');
}
export function classifyFixedInput(body,audit,action){
 const a=assertFreshEnvironmentScope(audit);req(CONTINUES.includes(action),'unarmed-action');const key=expectAction(a,action);
 req(body&&typeof body==='object'&&!Array.isArray(body),'invalid-body');req(body.model===MODEL,'unexpected-model');
 req(body.stream===true,'unexpected-non-stream');req(body.previous_response_id==null,'prior-response-forbidden');req(body.conversation==null&&body.conversation_id==null,'other-conversation-forbidden');req(!body.tool_choice||body.tool_choice==='auto'||body.tool_choice==='none','forced-tool-forbidden');
 req(Array.isArray(body.input)&&body.input.length>0&&body.input.length<=25,'unexpected-input-shape');const users=[];
 for(const m of body.input){if(m?.role==='user')users.push(exactTextUserMessage(m));else nativeOtherEnvelope(m);}
 req(users.at(-1)===key.inputText,'not-original-exact-head-text');const env=expectedNativeEnvironment(a,action),prefix=users.slice(0,-1);
 if(action==='ordinaryContinue')req(prefix.length===1&&prefix[0]===env,'unexpected-exact-native-environment');
 else{
  // The same two exact non-intent metadata messages are permitted once each.
  // The order can reflect thread/inject_items versus native turn environment
  // emission; no missing/additional/repeated user context is accepted.
  req(prefix.length===2&&((prefix[0]===env&&prefix[1]===HOST_SCHEDULE_CONTEXT)||(prefix[0]===HOST_SCHEDULE_CONTEXT&&prefix[1]===env)),'unexpected-exact-scheduled-environment');
 }
 req(Array.isArray(body.tools??[]),'invalid-tools-envelope');
 return {action,model:MODEL,turnId:key.turnId,clientInputId:key.clientInputId,inputSHA256:sha(key.inputText),nativeEnvironmentContextObserved:true,environmentContextSHA256:sha(env),expectedPhysicalCwd:action==='ordinaryContinue'?a.project.path:key.workspace,hostScheduleContextObserved:action==='scheduleContinue',advertisedToolCount:(body.tools??[]).length,outputToolCalls:0,responseText:REPLY[action]};
}
export function fixedSseEvents(model,answer,id='resp_'+randomUUID()){
 assert.equal(model,MODEL);assert(Object.values(REPLY).includes(answer));assert(typeof id==='string'&&/^resp_[a-zA-Z0-9-]+$/.test(id));
 const common={id,object:'response',created_at:Math.floor(Date.now()/1000),model},part={type:'output_text',text:answer,annotations:[]},item={id:'msg_'+id,type:'message',role:'assistant',status:'completed',content:[part]};
 return [ ['response.created',{response:{...common,status:'in_progress',output:[]}}], ['response.output_item.added',{output_index:0,item:{...item,status:'in_progress',content:[]}}], ['response.content_part.added',{item_id:item.id,output_index:0,content_index:0,part:{...part,text:''}}], ['response.output_text.delta',{item_id:item.id,output_index:0,content_index:0,delta:answer}], ['response.output_text.done',{item_id:item.id,output_index:0,content_index:0,text:answer}], ['response.content_part.done',{item_id:item.id,output_index:0,content_index:0,part}], ['response.output_item.done',{output_index:0,item}], ['response.completed',{response:{...common,status:'completed',output:[item],usage:{input_tokens:1,output_tokens:1,total_tokens:2,input_tokens_details:{cached_tokens:0},output_tokens_details:{reasoning_tokens:0}}}}] ];
}
function reply(res,selection){res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'close'});for(const [type,body] of fixedSseEvents(MODEL,selection.responseText))res.write(`event: ${type}\ndata: ${JSON.stringify({type,...body})}\n\n`);res.end();}
export function assertLoopbackPortVacant(){// read-only exactly 3425; fail closed on any denied or unknown observation
 const r=spawnSync('/usr/sbin/lsof',['-nP','-iTCP:3425','-sTCP:LISTEN'],{encoding:'utf8',timeout:4000});assert(r.status===1&&!r.error&&!r.signal&&!r.stdout.trim()&&!r.stderr.trim(),'3425 not positively vacant; do not start fixture');return {port:3425,exit:r.status,observedAt:new Date().toISOString()};
}
export async function startA083FixedText({audit,output,runGuard,approved=false}){
 assertFreshEnvironmentScope(audit);assert.equal(approved,true,'Explicit coordinator authorization required for local-only synthetic listener');assert(typeof runGuard==='function');assert(privatePath(output)&&realpathSync(output)===output&&!output.startsWith(audit.outer+'/')&&output!==audit.outer);const file=join(output,'a083-fixed-text-trace.json');assert(!existsSync(file));
 // This separate explicit call is the only start. The coordinator's exact scope guard must have positively verified the new physical App/current root. No subprocess starts or port reuse.
 assert.notEqual(await runGuard(),false);const vacancy=assertLoopbackPortVacant();const report={schema:1,scope:FIXTURE_ID,endpoint:ENDPOINT,startVacancy:vacancy,trace:[],denied:[],armings:[],startedAt:new Date().toISOString(),closed:false,poisoned:false};
 const save=()=>writeFileSync(file,JSON.stringify(report,null,2)+'\n',{mode:0o600});writeFileSync(file,JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
 let armed=null,busy=false,listingBudget=8;const consumed=new Set(),connections=new Set();
 const poison=(code,res,status=400)=>{report.denied.push({code,at:new Date().toISOString(),armedAction:armed?.action??null});report.poisoned=true;armed=null;save();if(res&&!res.headersSent)res.writeHead(status,{'content-type':'application/json','Connection':'close'});if(res&&!res.writableEnded)res.end('{"error":"unexpected local fixture request"}');};
 const server=createServer(async(req,res)=>{let started=false;try{
  if(report.poisoned||report.closed){if(!res.headersSent)res.writeHead(409,{'Connection':'close'});res.end();return;}
  assertExactLocalPublicRequest(req); // exact IPv4 loopback, method, path, nonsecret public header only
  if(req.method==='GET'&&req.url==='/v1/models'){
   if(!armed||Date.now()-armed.atMs>180_000)throw Error('unarmed-model-list-request');if(--listingBudget<0)throw Error('bounded-model-list-limit');
   report.trace.push({kind:'local-model-list',at:new Date().toISOString(),model:MODEL});save();res.writeHead(200,{'Content-Type':'application/json','Connection':'close'}).end(JSON.stringify({object:'list',data:[{id:MODEL,object:'model',created:0,owned_by:'local-fixture'}]}));return;
  }
  if(req.method!=='POST'||req.url!=='/v1/responses')throw Error('unknown-local-route');
  if(!armed||Date.now()-armed.atMs>180_000||busy||consumed.has(armed.action))throw Error('unexpected-or-duplicate-model-request');
  busy=true;started=true;const chosen={...armed};const chunks=[];let bytes=0;
  for await(const chunk of req){bytes+=chunk.length;if(bytes>MAX_REQUEST)throw Error('bounded-body-too-large');chunks.push(chunk);}
  if(report.poisoned||!armed||armed.action!==chosen.action||armed.turnId!==chosen.turnId)throw Error('fixture-scope-disagreed');
  let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw Error('body-not-json');}
  const accepted=classifyFixedInput(body,audit,chosen.action);body=undefined;assert.equal(accepted.turnId,chosen.turnId);
  // Mark consumed BEFORE sending bytes. Duplicate or retry requests are never successful and no fallback answer exists.
  consumed.add(chosen.action);armed=null;const record={kind:'synthetic-fixed-text-response',at:new Date().toISOString(),...accepted,bytes,completed:false};report.trace.push(record);save();reply(res,accepted);record.completed=true;save();
 }catch(error){const code=typeof error?.message==='string'&&/^[a-z][a-z0-9-]{1,65}$/.test(error.message)?error.message:'fixture-invariant-rejected';poison(code,res);}finally{if(started)busy=false;}});
 server.headersTimeout=8000;server.requestTimeout=15000;server.keepAliveTimeout=1000;server.on('connection',s=>{connections.add(s);s.on('error',()=>{});s.on('close',()=>connections.delete(s));});server.on('connect',(_r,s)=>{poison('outbound-proxy-tunnel');s.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');});server.on('upgrade',(_r,s)=>{poison('unexpected-protocol-upgrade');s.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');});
 await new Promise((ok,no)=>{server.once('error',no);server.listen({host:'127.0.0.1',port:3425,exclusive:true},ok);});assert.equal(server.address()?.address,'127.0.0.1');assert.equal(server.address()?.port,3425);report.listener={address:'127.0.0.1',port:3425,ownedPid:process.pid};save();
 const result={fixtureID:FIXTURE_ID,report,arm:async(action,key)=>{assert(!report.closed&&!report.poisoned&&!busy&&!armed&&CONTINUES.includes(action)&&!consumed.has(action));const q=expectAction(audit,action,key);assert.equal(key?.turnId,q.turnId);assert.equal(key?.headVersion,q.headVersion);assert.notEqual(await runGuard(),false,'Exact current App/port/DB guard must pass on this explicit arm');assert(!report.closed&&!report.poisoned&&!busy&&!armed&&server.address()?.address==='127.0.0.1'&&server.address()?.port===3425);armed={action,turnId:q.turnId,atMs:Date.now()};report.armings.push({...armed,guardChecked:true,at:new Date().toISOString()});save();return {action,turnId:q.turnId,armed:true};},assertArmed:(action,key)=>{const q=expectAction(audit,action,key);assert(!report.closed&&!report.poisoned&&armed?.action===action&&armed?.turnId===q.turnId&&Date.now()-armed.atMs<=180_000&&!consumed.has(action)&&!busy);return true;},assertExactlyOne:(action,key)=>{const q=expectAction(audit,action,key);assert(!report.poisoned&&!busy&&consumed.has(action));const rows=report.trace.filter(r=>r.kind==='synthetic-fixed-text-response'&&r.action===action);assert.equal(rows.length,1);assert(rows[0].completed===true&&rows[0].turnId===q.turnId&&rows[0].responseText===REPLY[action]&&rows[0].outputToolCalls===0);return rows[0];},assertUnarmed:()=>{assert(!armed&&!busy&&!report.poisoned,'fixture must not be armed for cancel/history');return true;},close:async()=>{if(report.closed)return;armed=null;server.closeAllConnections();for(const s of connections)s.destroy();await new Promise((ok,no)=>server.close(e=>e?no(e):ok()));report.closed=true;report.endedAt=new Date().toISOString();save();}};
 return result;
}
export function assertExactLocalPublicRequest(req){
 if(req.socket?.remoteAddress!=='127.0.0.1'||req.socket?.localAddress!=='127.0.0.1')throw Error('nonloopback-peer');
 // Exact public local Codex provider mode (NOT a secret or a login token). Do not accept Magpie-claude, generic key or headers. Nothing unknown is echoed or stored.
 if(req.headers?.host!=='127.0.0.1:3425'||req.headers?.authorization!=='Bearer magpie-codex')throw Error('unknown-local-host-or-public-auth');
 if(!req.url||!req.url.startsWith('/')||req.url.startsWith('//')||req.url.includes('?'))throw Error('outbound-or-unknown-route');
 if(!((req.method==='GET'&&req.url==='/v1/models')||(req.method==='POST'&&req.url==='/v1/responses')))throw Error('unknown-local-route');return true;
}
