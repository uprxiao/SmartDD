// New independent benign native-protocol fixture. Only the two public synthetic
// ordinary tasks and their single explicitly owned local writes, no outbound,
// extra commands, arbitrary input, provider credentials, or native authorization override.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {readFileSync,writeFileSync,existsSync,realpathSync,lstatSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
export const ROOT='/private/tmp/willyou-a051-dev87-E.H1z4RZ',MODEL='a051-local-ordinary-parallel-fixed',PORT=3425;
export const SIDES=['O','Q'];
export const PROMPTS=Object.freeze(Object.fromEntries(SIDES.map(s=>[s,'A051 普通任务 '+s+'：只把本项目 '+s+'.txt 写为一行 A051 '+s+'.txt exact owned local write；不读取或修改其他文件、不访问网络、不启动其他任务；完成后回复 A051_ORDINARY_'+s+'_DONE。'])));
export const ANSWERS=Object.freeze(Object.fromEntries(SIDES.map(s=>[s,'A051_ORDINARY_'+s+'_DONE'])));
export const EXPECTED=Object.freeze(Object.fromEntries(SIDES.map(s=>[s,'A051 '+s+'.txt exact owned local write\n'])));
const sha=x=>createHash('sha256').update(x).digest('hex'),req=(c,code)=>{if(!c)throw Error(code);};
const NATIVE_ENV_TEMPLATE="<environment_context>\n  <cwd>@EXACT_CWD@</cwd>\n  <shell>zsh</shell>\n  <current_date>2026-12-09</current_date>\n  <timezone>Asia/Singapore</timezone>\n  <filesystem><workspace_roots><root>@EXACT_CWD@</root></workspace_roots><permission_profile type=\"managed\"><file_system type=\"restricted\"><entry access=\"read\"><special>:root</special></entry><entry access=\"write\"><path>@EXACT_CWD@</path></entry><entry access=\"write\"><special>:slash_tmp</special></entry><entry access=\"write\"><special>:tmpdir</special></entry><entry access=\"read\"><path>@EXACT_CWD@/.git</path></entry><entry access=\"read\"><path>@EXACT_CWD@/.agents</path></entry><entry access=\"read\"><path>@EXACT_CWD@/.codex</path></entry><entry access=\"read\"><path>@EXACT_CWD@/.aws</path></entry></file_system></permission_profile></filesystem>\n</environment_context>";
export function environment(seed){
 assert.equal(seed.root,ROOT);const cwd=seed.ordinary.path;assert.equal(cwd,join(ROOT,'ordinary'));assert.equal(realpathSync(cwd),cwd);
 return NATIVE_ENV_TEMPLATE.replaceAll('@EXACT_CWD@',cwd);
}
function userText(x){req(x&&x.type==='message'&&x.role==='user'&&Array.isArray(x.content)&&x.content.length===1,'unexpected-user-message-shape');const p=x.content[0];req(p?.type==='input_text'&&typeof p.text==='string'&&Object.keys(p).length===2,'unexpected-user-text-part');return p.text;}
function other(x){req(x&&typeof x==='object'&&['message',undefined].includes(x.type)&&['developer','system'].includes(x.role),'unexpected-native-other-envelope');req(typeof x.content==='string'||Array.isArray(x.content)&&x.content.length&&x.content.every(y=>y&&['input_text','text'].includes(y.type)&&typeof y.text==='string'),'unexpected-native-other-content');}
function common(body){req(body&&typeof body==='object'&&!Array.isArray(body)&&body.model===MODEL&&body.stream===true,'unexpected-model-or-body');req(body.conversation==null&&body.conversation_id==null,'other-conversation-forbidden');req(!body.tool_choice||body.tool_choice==='auto'||body.tool_choice==='none','forced-tool-forbidden');req(Array.isArray(body.input)&&body.input.length<=35,'unexpected-native-input');req(Array.isArray(body.tools??[]),'bad-tools-envelope');}
function exactInitial(body,seed){
 common(body);req(body.previous_response_id==null,'previous-initial-forbidden');const users=[];for(const x of body.input){if(x?.role==='user')users.push(userText(x));else other(x);}
 const side=SIDES.find(s=>users.at(-1)===PROMPTS[s]);req(side,'unexpected-owned-prompt');req(users.length===2&&users[0]===environment(seed),'unexpected-exact-current-environment');
 const tools=(body.tools??[]).flatMap(t=>t.type==='namespace'?(t.tools??[]).map(x=>({...x,namespace:t.name})):[t]);
 const matches=tools.filter(x=>x.name==='exec_command'&&x.type==='function');req(matches.length===1,'exact-local-write-tool-not-available');
 const t=matches[0];req(t.namespace==null||typeof t.namespace==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,35}$/.test(t.namespace),'unexpected-native-tool-namespace');
 return {side,tool:{name:'exec_command',...(t.namespace?{namespace:t.namespace}:{})},promptSHA:sha(PROMPTS[side]),environmentSHA:sha(users[0]),advertisedToolCount:tools.length};
}
export function classifyInitial(body,seed){return exactInitial(body,seed);}
export function makeWriteCall(side,tool,seed){
 assert(SIDES.includes(side));assert.equal(tool.name,'exec_command');assert.equal(seed.ordinary.path,join(ROOT,'ordinary'));
 const f=seed.files.find(x=>x.name===side+'.txt');assert.equal(f.path,join(seed.ordinary.path,side+'.txt'));assert.equal(f.expected,EXPECTED[side]);
 const cmd="/usr/bin/printf '%s\\n' 'A051 "+side+".txt exact owned local write' > '"+side+".txt'";
 // No escalation, shell chaining, network, variable expansion, or unrelated path.
 const args=JSON.stringify({cmd,workdir:seed.ordinary.path,max_output_tokens:500});
 return {id:'fc_'+randomUUID(),type:'function_call',call_id:'call_'+randomUUID(),name:tool.name,...(tool.namespace?{namespace:tool.namespace}:{}),arguments:args,status:'completed'};
}
function exactFollow(body,seed,known){
 common(body);req(body.previous_response_id==null||body.previous_response_id===known.responseId,'foreign-continuation-id');
 const users=[],calls=[],outputs=[];
 for(const x of body.input){
  if(x?.role==='user')users.push(userText(x));
  else if(x?.type==='function_call')calls.push(x);
  else if(x?.type==='function_call_output')outputs.push(x);
  else other(x);
 }
 const call=known.call;
 req(users.length===2&&users[0]===environment(seed)&&users[1]===PROMPTS[known.side]||body.previous_response_id===known.responseId&&users.length===0,'unexpected-follow-original-user-context');
 req(calls.length<=1&&calls.every(x=>x.call_id===call.call_id&&x.name===call.name&&x.arguments===call.arguments&&(x.namespace??null)===(call.namespace??null)),'unexpected-follow-tool-call');
 req(outputs.length===1&&outputs[0].call_id===call.call_id,'unexpected-follow-tool-receipt');
 const raw=outputs[0].output;req(typeof raw==='string'||Array.isArray(raw)&&raw.every(x=>x&&['input_text','text'].includes(x.type)&&typeof x.text==='string'),'bad-actual-tool-result-envelope');
 return {side:known.side,receiptSHA:sha(typeof raw==='string'?raw:JSON.stringify(raw)),matchedToolCallId:call.call_id};
}
export function classifyFollow(body,seed,known){return exactFollow(body,seed,known);}
export function vacancy(){const p=spawnSync('/usr/sbin/lsof',['-nP','-iTCP:'+PORT,'-sTCP:LISTEN'],{encoding:'utf8',timeout:6000});assert(p.status===1&&!p.error&&!p.signal&&!p.stdout.trim()&&!p.stderr.trim(),'fixed local port not positively vacant');return true;}
function sse(res,item,id){
 const common={id,object:'response',created_at:Math.floor(Date.now()/1000),model:MODEL},event=(t,v)=>res.write('event: '+t+'\ndata: '+JSON.stringify({type:t,...v})+'\n\n');
 res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'close'});
 event('response.created',{response:{...common,status:'in_progress',output:[]}});
 if(item.type==='function_call'){
  event('response.output_item.added',{output_index:0,item:{...item,status:'in_progress',arguments:''}});
  event('response.function_call_arguments.delta',{item_id:item.id,output_index:0,delta:item.arguments});
  event('response.function_call_arguments.done',{item_id:item.id,output_index:0,arguments:item.arguments});
 }else{
  const part=item.content[0];event('response.output_item.added',{output_index:0,item:{...item,status:'in_progress',content:[]}});
  event('response.content_part.added',{item_id:item.id,output_index:0,content_index:0,part:{...part,text:''}});
  event('response.output_text.delta',{item_id:item.id,output_index:0,content_index:0,delta:part.text});
  event('response.output_text.done',{item_id:item.id,output_index:0,content_index:0,text:part.text});
  event('response.content_part.done',{item_id:item.id,output_index:0,content_index:0,part});
 }
 event('response.output_item.done',{output_index:0,item});
 event('response.completed',{response:{...common,status:'completed',output:[item],usage:{input_tokens:1,output_tokens:1,total_tokens:2,input_tokens_details:{cached_tokens:0},output_tokens_details:{reasoning_tokens:0}}}});
 res.end();
}
export async function startFixed({seed,output,runGuard}){
 assert.equal(seed.root,ROOT);assert.equal(seed.provider.model,MODEL);assert.equal(seed.provider.endpoints.responses,'http://127.0.0.1:3425/v1');assert.equal(realpathSync(output),output);assert(output.startsWith(ROOT+'/'));const f=join(output,'local-fixed-trace.json');assert(!existsSync(f));
 assert.equal(await runGuard(),true);vacancy();
 const report={scope:'Local fixed synthetic ordinary transport only; one exact owned file operation each; no external generation or managed profile claims.',endpoint:'http://127.0.0.1:3425/v1',root:ROOT,actions:{},trace:[],denials:[],localModelLists:0,startedAt:new Date().toISOString(),poisoned:false,closed:false};
 const save=()=>writeFileSync(f,JSON.stringify(report,null,2)+'\n',{mode:0o600});save();
 const active=new Map(),sockets=new Set();
 const reject=(code,res)=>{report.denials.push({code,at:new Date().toISOString()});report.poisoned=true;save();if(res&&!res.headersSent)res.writeHead(400,{'Content-Type':'application/json','Connection':'close'});if(res&&!res.writableEnded)res.end('{"error":"unexpected local fixed fixture request"}');};
 const server=createServer(async(req0,res)=>{
  try{
   req(!report.poisoned&&!report.closed,'fixture-already-closed-or-rejected');req(req0.socket.remoteAddress==='127.0.0.1'&&req0.socket.localAddress==='127.0.0.1','non-local-peer');
   req(req0.headers.host==='127.0.0.1:3425'&&req0.headers.authorization==='Bearer magpie-codex','unexpected-public-local-header');
   if(req0.method==='GET'&&req0.url==='/v1/models'){
    req(active.size>0&&report.localModelLists<8,'unarmed-or-excess-model-list');report.localModelLists++;save();res.writeHead(200,{'Content-Type':'application/json','Connection':'close'}).end(JSON.stringify({object:'list',data:[{id:MODEL,object:'model',created:0,owned_by:'fixed-local-only'}]}));return;
   }
   req(req0.method==='POST'&&req0.url==='/v1/responses','unknown-local-route');
   let size=0;const chunks=[];for await(const b of req0){size+=b.length;req(size<=3000000,'bounded-request-too-large');chunks.push(b);}
   let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw Error('body-not-json');}
   common(body);
   const outs=body.input.filter(x=>x?.type==='function_call_output');
   if(!outs.length){
    const k=exactInitial(body,seed),a=active.get(k.side);req(a&&a.state==='armed'&&Date.now()-a.armedAt<150000,'unarmed-or-duplicate-original');
    a.state='held';a.tool=k.tool;report.actions[k.side]={state:'held',...k,heldAt:new Date().toISOString()};report.trace.push({kind:'actual-original-held-local',side:k.side,bytes:size,promptSHA:k.promptSHA,environmentSHA:k.environmentSHA,at:new Date().toISOString()});save();body=undefined;
    let timer;await Promise.race([a.gate,new Promise((_,rej)=>{timer=setTimeout(()=>rej(Error('bounded-own-held-response-expired')),90000)})]).finally(()=>clearTimeout(timer));
    req(!report.poisoned&&!report.closed&&a.state==='released','original-not-explicitly-released');
    const call=makeWriteCall(k.side,k.tool,seed);a.call=call;a.responseId='resp_'+randomUUID();a.state='write-issued';
    report.actions[k.side].state='write-issued';report.actions[k.side].call=call;report.actions[k.side].localResponseId=a.responseId;report.trace.push({kind:'single-owned-local-write-call',side:k.side,callId:call.call_id,at:new Date().toISOString()});save();
    sse(res,call,a.responseId);return;
   }
   req(outs.length===1,'unexpected-follow-output-count');const a=[...active.values()].find(q=>q.state==='write-issued'&&q.call.call_id===outs[0].call_id);req(a,'unexpected-or-duplicate-owned-write-receipt');
   const k=exactFollow(body,seed,a),own=seed.files.find(x=>x.name===k.side+'.txt');req(own&&realpathSync(own.path)===own.path&&lstatSync(own.path).isFile()&&lstatSync(own.path).nlink===1,'actual-own-file-identity-unverified');
   const text=readFileSync(own.path,'utf8');req(text===EXPECTED[k.side],'actual-owned-write-not-observed');
   a.state='complete';report.actions[k.side].state='complete';report.actions[k.side].toolReceipt=k;report.actions[k.side].physicalWriteSHA=sha(text);report.trace.push({kind:'actual-owned-write-receipt-and-fixed-final',side:k.side,bytes:size,receiptSHA:k.receiptSHA,at:new Date().toISOString()});save();body=undefined;
   const id='resp_'+randomUUID(),textReply=ANSWERS[k.side];sse(res,{id:'msg_'+id,type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text:textReply,annotations:[]}]},id);
  }catch(e){const code=typeof e?.message==='string'&&/^[a-z][a-z0-9-]{1,72}$/.test(e.message)?e.message:'fixed-local-fixture-invariant-rejected';reject(code,res);}
 });
 server.headersTimeout=10000;server.requestTimeout=105000;server.keepAliveTimeout=1000;
 server.on('connection',s=>{sockets.add(s);s.on('error',()=>{});s.on('close',()=>sockets.delete(s));});
 server.on('connect',(_q,s)=>{report.poisoned=true;report.denials.push({code:'outbound-tunnel-forbidden'});save();s.destroy();});
 server.on('upgrade',(_q,s)=>{report.poisoned=true;report.denials.push({code:'upgrade-forbidden'});save();s.destroy();});
 await new Promise((ok,no)=>{server.once('error',no);server.listen({host:'127.0.0.1',port:PORT,exclusive:true},ok);});
 assert.equal(server.address().address,'127.0.0.1');assert.equal(server.address().port,PORT);report.listener={pid:process.pid,address:'127.0.0.1',port:PORT};save();
 return {report,arm:async side=>{assert(SIDES.includes(side)&&!report.poisoned&&!active.has(side)&&await runGuard());let release;const gate=new Promise(ok=>{release=ok});active.set(side,{side,state:'armed',armedAt:Date.now(),gate,release});report.actions[side]={state:'armed',at:new Date().toISOString()};save();},release:async side=>{assert(await runGuard());const a=active.get(side);assert(a?.state==='held'&&!report.poisoned);a.state='released';report.actions[side].state='released';report.actions[side].releasedAt=new Date().toISOString();save();a.release();},close:async()=>{report.closed=true;for(const s of sockets)s.destroy();await new Promise(ok=>server.close(ok));report.closedAt=new Date().toISOString();save();vacancy();}};
}
