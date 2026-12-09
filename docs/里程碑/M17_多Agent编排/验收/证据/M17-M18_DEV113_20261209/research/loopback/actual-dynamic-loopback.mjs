import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {lstatSync,realpathSync,existsSync,writeFileSync,readdirSync} from 'node:fs';
import {join,basename} from 'node:path';
import {createInterface} from 'node:readline';
import {createServer} from 'node:http';
const R=process.argv[2],out=join(R,'actual.json');
assert(/^\/private\/tmp\/willyou-dev113-dynamic-loopback\.[A-Za-z0-9]+$/.test(R)&&realpathSync(R)===R);
for(const p of [R,join(R,'home'),join(R,'state'),join(R,'tmp'),join(R,'work')]){
 const s=lstatSync(p);assert(s.isDirectory()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0);
}
const cwd=join(R,'work'),state=join(R,'state'),exe=realpathSync('/Users/liubu/.local/bin/codex');
assert(exe.startsWith('/Users/liubu/.local/')&&basename(exe)==='codex.js');
assert(!existsSync(join(state,'auth.json'))&&!existsSync(out)&&readdirSync(cwd).length===0);
const sha=v=>createHash('sha256').update(typeof v==='string'?v:JSON.stringify(v)).digest('hex');
const canonical=v=>JSON.stringify(v,(_k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a.localeCompare(b))):x);
const defs=[{type:'function',name:'wy_work_context',description:'Return one inert synthetic calibration marker. No files or effects.',inputSchema:{type:'object',properties:{},required:[],additionalProperties:false},deferLoading:false},{type:'function',name:'wy_work_input',description:'Synthetic metadata only; not called in this test.',inputSchema:{type:'object',properties:{ref:{type:'string'}},required:['ref'],additionalProperties:false},deferLoading:false}];
const report={schema:1,kind:'actual native Codex v0.173.0 app-server with local fully scripted Responses fixture; no real model, credential, project or effects; direct dynamic host channel calibration only',
 declarations:defs,processes:[],providerRequests:[],turns:[],toolCalls:[],toolNotifications:[],syntheticNativeTurns:0,actualModelCalls:0,externalCalls:0,authContentRead:false};
const env={HOME:join(R,'home'),CODEX_HOME:state,TMPDIR:join(R,'tmp'),PATH:'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin',LANG:'en_US.UTF-8',
 HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'127.0.0.1,localhost',CODEX_INTERNAL_ORIGINATOR_OVERRIDE:'willyou'};
const disabled=['apps','browser_annotation_api','browser_use','browser_use_external','browser_use_full_cdp_access','computer_use','hooks','image_generation','plugins','remote_plugin','shell_snapshot','shell_tool','unified_exec_tty','multi_agent'];
const sockets=new Set();let phase=null,everUnexpected=false,seq=0;
const marker='WY-DEV113-FIXED-INERT-RESULT';
const server=createServer((req,res)=>{const chunks=[];let bytes=0;
 req.on('data',c=>{bytes+=c.length;if(bytes>4*1024*1024)req.destroy();else chunks.push(c);});
 req.on('end',()=>{try{
  if(req.method!=='POST'||req.url?.split('?')[0]!=='/v1/responses'||!phase){everUnexpected=true;res.writeHead(404).end();return;}
  const input=JSON.parse(Buffer.concat(chunks).toString('utf8')),tools=Array.isArray(input.tools)?input.tools:[];
  const find=n=>tools.filter(t=>t.type==='function'&&t.name===n);
  const exact=defs.every(d=>find(d.name).length===1&&canonical(find(d.name)[0].parameters)===canonical(d.inputSchema));
  const names=tools.map(t=>({type:typeof t.type==='string'?t.type:'unknown',name:typeof t.name==='string'?t.name:null}));
  const priorOutput=Array.isArray(input.input)?input.input.find(i=>i.type==='function_call_output'&&i.call_id===phase.callId):undefined;
  const isOutput=!!priorOutput&&(priorOutput.output===marker||Array.isArray(priorOutput.output)&&priorOutput.output.length===1&&['input_text','inputText','text'].includes(priorOutput.output[0]?.type)&&priorOutput.output[0]?.text===marker);
  const observation={phase:phase.label,ordinal:++phase.requests,model:input.model,exactSyntheticToolSchemas:exact,toolNames:names,noRawPromptRetained:true,matchingSyntheticCallOutput:isOutput};
  report.providerRequests.push(observation);
  if(!exact||phase.requests>2){everUnexpected=true;res.writeHead(422).end();return;}
  const n=report.providerRequests.length,rid='resp_dev113_'+n;
  res.writeHead(200,{'content-type':'text/event-stream','connection':'close'});
  const send=(type,val)=>res.write('event: '+type+'\ndata: '+JSON.stringify({type,...val})+'\n\n');
  send('response.created',{response:{id:rid,status:'in_progress',output:[]}});
  let item;
  if(phase.requests===1){
    item={id:'fc_dev113_'+n,type:'function_call',call_id:phase.callId,name:defs[0].name,arguments:'{}',status:'completed'};
    send('response.output_item.added',{output_index:0,item:{...item,arguments:'',status:'in_progress'}});
    send('response.function_call_arguments.delta',{item_id:item.id,output_index:0,delta:'{}'});
    send('response.function_call_arguments.done',{item_id:item.id,output_index:0,arguments:'{}'});
    send('response.output_item.done',{output_index:0,item});
  }else{
    if(!isOutput){everUnexpected=true;res.end();return;}
    item={id:'msg_dev113_'+n,type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text:'DEV113 synthetic transport complete',annotations:[]}]};
    send('response.output_item.added',{output_index:0,item:{...item,status:'in_progress',content:[]}});
    send('response.content_part.added',{item_id:item.id,output_index:0,content_index:0,part:{type:'output_text',text:'',annotations:[]}});
    send('response.output_text.delta',{item_id:item.id,output_index:0,content_index:0,delta:item.content[0].text});
    send('response.output_text.done',{item_id:item.id,output_index:0,content_index:0,text:item.content[0].text});
    send('response.content_part.done',{item_id:item.id,output_index:0,content_index:0,part:item.content[0]});
    send('response.output_item.done',{output_index:0,item});
  }
  send('response.completed',{response:{id:rid,status:'completed',model:input.model,output:[item],usage:{input_tokens:10,output_tokens:8,total_tokens:18,input_tokens_details:{cached_tokens:0},output_tokens_details:{reasoning_tokens:0}}}});
  res.end();
 }catch{everUnexpected=true;if(!res.headersSent)res.writeHead(500);res.end();}});});
server.on('connection',s=>{sockets.add(s);s.on('close',()=>sockets.delete(s));s.on('error',()=>{});});
function timeout(p,ms,label){return new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error(label+' timeout')),ms);p.then(x=>{clearTimeout(t);resolve(x)},e=>{clearTimeout(t);reject(e)})})}
function open(label,args){
 const child=spawn(exe,args,{env,cwd,stdio:['pipe','pipe','pipe']});
 const o={label,pid:child.pid,rpcRequests:[],otherRequests:[],safeEvents:[],exit:null};report.processes.push(o);
 const pending=new Map();let closed=false,startedItem=null,active=null;
 const ended=new Promise(resolve=>child.once('exit',(code,signal)=>{o.exit={code,signal};closed=true;for(const w of pending.values())w.reject(Error('native exit'));pending.clear();resolve(o.exit)}));
 child.stderr.on('data',()=>{});child.stdin.on('error',()=>{});child.on('error',()=>{closed=true;for(const w of pending.values())w.reject(Error('native spawn'));pending.clear()});
 const send=m=>{if(!closed)child.stdin.write(JSON.stringify(m)+'\n')};
 const deny=id=>send({id,error:{code:-32601,message:'only the exact inert synthetic native callback is offered'}});
 createInterface({input:child.stdout,crlfDelay:Infinity}).on('line',line=>{try{
  const m=JSON.parse(line);
  if(typeof m.method==='string'&&Object.hasOwn(m,'id')){
    if(m.method!=='item/tool/call'){o.otherRequests.push(m.method);deny(m.id);return;}
    const p=m.params??{},rec={phase:phase?.label,threadId:p.threadId,turnId:p.turnId,callId:p.callId,tool:p.tool,namespaceNull:p.namespace==null,
     exactEmptyArguments:canonical(p.arguments)==='{}',beforeCallItemSeen:!!startedItem,itemId:startedItem?.id,providerCallId:phase?.callId,acknowledgedBeforeCall:!!active?.acknowledged,threadMatches:active?.threadId===p.threadId,turnMatches:active?.turnId===p.turnId,
     itemIdEqualsCallId:startedItem?.id===p.callId};
    report.toolCalls.push(rec);
    if(!phase||!active||!active.acknowledged||p.threadId!==active.threadId||p.turnId!==active.turnId||p.callId!==phase.callId||p.tool!==defs[0].name||p.namespace!=null||canonical(p.arguments)!=='{}'||!startedItem||startedItem.tool!==p.tool||canonical(startedItem.arguments)!=='{}'||phase.callReturned){everUnexpected=true;deny(m.id);return;}
    phase.callReturned=true;send({id:m.id,result:{success:true,contentItems:[{type:'inputText',text:marker}]}});
    rec.fixedInertReply=true;return;
  }
  if(typeof m.method==='string'){
    const p=m.params??{};
    if(m.method==='turn/started'&&active&&p.threadId===active.threadId&&typeof p.turn?.id==='string'){active.turnId=p.turn.id;o.safeEvents.push({kind:'turn-start',threadId:p.threadId,turnId:p.turn.id});}
    if(m.method==='item/started'&&p.item?.type==='dynamicToolCall'&&active&&p.threadId===active.threadId&&p.turnId===active.turnId){
      startedItem={id:p.item.id,tool:p.item.tool,arguments:p.item.arguments};
      report.toolNotifications.push({phase:phase?.label,kind:'started',threadId:p.threadId,turnId:p.turnId,itemId:p.item.id,tool:p.item.tool,status:p.item.status,namespaceNull:p.item.namespace==null,exactEmptyArguments:canonical(p.item.arguments)==='{}'});
    }
    if(m.method==='item/completed'&&p.item?.type==='dynamicToolCall')report.toolNotifications.push({phase:phase?.label,kind:'completed',threadId:p.threadId,turnId:p.turnId,itemId:p.item.id,tool:p.item.tool,status:p.item.status,success:p.item.success,returnedMarker:Array.isArray(p.item.contentItems)&&p.item.contentItems.some(x=>x.type==='inputText'&&x.text===marker)});
    if(m.method==='turn/completed'&&active&&p.threadId===active.threadId){active.resolve({id:p.turn.id,status:p.turn.status});}
    return;
  }
  const w=pending.get(m.id);if(w){pending.delete(m.id);if(m.error){const e=Error('native RPC rejection');e.fact={code:m.error.code,messageSha256:sha(String(m.error.message??''))};w.reject(e);}else w.resolve(m.result);}
 }catch{everUnexpected=true;}});
 const rpc=(method,params)=>{assert(!closed);const id=++seq;o.rpcRequests.push(method);const p=new Promise((resolve,reject)=>pending.set(id,{resolve,reject}));send({id,method,params});return timeout(p,20000,method)};
 const notify=(method,params)=>send({method,...(params?{params}:{})});
 const ready=async()=>{await rpc('initialize',{clientInfo:{name:'willyou',version:'1'},capabilities:{experimentalApi:true}});notify('initialized');};
 async function turn(thread,label){
  assert(!active&&typeof thread==='string');startedItem=null;let resolve;
  const done=new Promise(r=>resolve=r);active={threadId:thread,turnId:null,acknowledged:false,resolve};
  phase={label,requests:0,callId:'call_dev113_'+label,callReturned:false};report.syntheticNativeTurns++;
  const r=await rpc('turn/start',{threadId:thread,cwd,model:'gpt-6.2-sol',effort:'high',approvalPolicy:'never',sandboxPolicy:{type:'readOnly',networkAccess:false},input:[{type:'text',text:'Synthetic inert local transport calibration only.',text_elements:[]}]});
  assert(typeof r?.turn?.id==='string');if(active.turnId)assert(active.turnId===r.turn.id);active.turnId=r.turn.id;active.acknowledged=true;
  const final=await timeout(done,30000,'local synthetic native terminal');
  report.turns.push({label,threadId:thread,turnId:r.turn.id,terminal:final,requests:phase.requests,inertCallbackReturned:phase.callReturned});
  assert.deepEqual(final,{id:r.turn.id,status:'completed'});assert(phase.requests===2&&phase.callReturned&&!everUnexpected);
  active=null;phase=null;
 }
 async function close(){if(!closed)child.stdin.end();try{await timeout(ended,8000,'normal exit')}catch{if(!closed){child.kill('SIGTERM');await timeout(ended,2000,'owned native exit')}}return o.exit;}
 return{rpc,notify,ready,turn,close};
}
let client;
try{
 report.stage='local loopback only';await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 const address=server.address();assert(address&&typeof address!=='string');
 report.loopbackPortOwned=true;report.disabledFeaturesRequested=disabled;
 const args=['app-server','-c','cli_auth_credentials_store="file"','-c','model_provider="dev113fixture"','-c',`model_providers.dev113fixture={name="Private inert fixture",base_url="http://127.0.0.1:${address.port}/v1",wire_api="responses",requires_openai_auth=false}`,
  '-c','analytics.enabled=false','-c','feedback.enabled=false','-c','web_search="disabled"',...disabled.flatMap(name=>['-c','features.'+name+'=false'])];
 const choice={cwd,model:'gpt-6.2-sol',modelProvider:'dev113fixture',config:{model_reasoning_effort:'high'},approvalPolicy:'never',sandbox:'read-only',developerInstructions:'Synthetic local transport only. Use only the explicitly offered inert host tool. No shell, file, browser, child agent, external connection or business action.',allowProviderModelFallback:false};
 report.stage='actual dynamic thread start local fixture';client=open('start',args);await client.ready();
 const r=await client.rpc('thread/start',{...choice,dynamicTools:defs,ephemeral:false});
 assert(r?.thread?.id&&r.model==='gpt-6.2-sol'&&r.reasoningEffort==='high'&&r.modelProvider==='dev113fixture');
 assert(r?.sandbox?.type==='readOnly'&&r.approvalPolicy==='never');
 report.originalThreadId=r.thread.id;
 report.returnedRolloutRelative=typeof r.thread.path==='string'&&r.thread.path.startsWith(state+'/')?r.thread.path.slice(state.length+1):null;
 const m=await client.rpc('mcpServerStatus/list',{threadId:r.thread.id,detail:'full',limit:32});assert(Array.isArray(m.data)&&m.data.length===0&&m.nextCursor==null);
 report.stage='actual local synthetic native callback';await client.turn(r.thread.id,'first');
 assert.deepEqual(await client.close(),{code:0,signal:null});client=undefined;
 report.stage='restore same native thread without dynamic re-declaration';client=open('resume',args);await client.ready();
 const {allowProviderModelFallback:_,...resume}=choice;
 const rr=await client.rpc('thread/resume',{...resume,threadId:r.thread.id,excludeTurns:true});
 assert(rr.thread?.id===r.thread.id&&rr.model==='gpt-6.2-sol'&&rr.reasoningEffort==='high');
 await client.turn(rr.thread.id,'resumed');
 assert.deepEqual(await client.close(),{code:0,signal:null});client=undefined;
 assert(report.toolCalls.length===2&&report.toolCalls.every(c=>c.fixedInertReply&&c.acknowledgedBeforeCall&&c.threadMatches&&c.turnMatches&&c.beforeCallItemSeen));
 assert(report.providerRequests.length===4&&report.providerRequests.every(x=>x.exactSyntheticToolSchemas)&&!everUnexpected);
 report.success=true;report.stage='closed';
}catch(e){report.success=false;report.error={name:e?.name??'Error',messageSha256:sha(String(e?.message??e)),...(e?.fact?{fact:e.fact}:{})};}
finally{
 if(client)try{await client.close()}catch{}
 for(const s of sockets)s.destroy();
 if(server.listening)await new Promise(r=>server.close(r));
 report.authFileAbsent=!existsSync(join(state,'auth.json'));report.workRemainsEmpty=readdirSync(cwd).length===0;report.finishedAt=new Date().toISOString();report.unexpected=everUnexpected;report.loopbackSocketsReleased=sockets.size===0||!server.listening;
 writeFileSync(out,JSON.stringify(report,null,2)+'\n',{mode:0o600});
 console.log(JSON.stringify({stage:report.stage,success:report.success,error:report.error,syntheticNativeTurns:report.syntheticNativeTurns,actualModelCalls:0,providerRequests:report.providerRequests.length,callbacks:report.toolCalls.length}));
 process.exitCode=report.success?0:1;
}
