import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openElectron, pause } from '/Users/liubu/hx/4.uprxiao/SmartDD-bugfix/scripts/lib/electron-harness.mjs';

const repo='/Users/liubu/hx/4.uprxiao/SmartDD-bugfix',base=realpathSync(dirname(fileURLToPath(import.meta.url)));
assert.match(base,/^\/private\/tmp\/willyou-handoff-real-qa-20261202-[A-Za-z0-9]+$/);
const priorRoot=realpathSync(join(base,'app-run-qR5BkU')),priorReceipt=join(priorRoot,'result.json');
const old=JSON.parse(readFileSync(priorReceipt,'utf8'));
assert.equal(old.root,priorRoot);
assert.equal(old.asar,'68a32942052fe3cdec4080e70e62818737b4f1a8e3554c3f737b051642dadd54');
assert(old.primaryPassed&&old.historyRead.status==='failed'&&old.exit.code===0&&!old.exit.signal);
const taskId=old.taskId, home=old.home, data=old.data, cwd=old.cwd;
for(const path of [home,data,cwd])assert.equal(realpathSync(path),path),assert(path.startsWith(priorRoot+'/'));
const model='handoff-fixture', port=3425, endpoint='http://127.0.0.1:'+port,digest=v=>createHash('sha256').update(v).digest('hex');
const originalCodex=old.stages[0].binding,originalClaude=old.stages[3].binding;
const transferIds=new Set(old.stages.flatMap(s=>s.transfer?[s.transfer.id]:[]));
const query=()=>{const dbPath=join(data,'smartdd.db');assert.equal(realpathSync(dbPath),dbPath);const db=new DatabaseSync(dbPath,{readOnly:true});try{return{
 turns:db.prepare("SELECT t.turn_id,t.status,t.native_turn_id,t.run_id,r.binding_id,r.generation,b.driver_id FROM agent_turns t LEFT JOIN capability_runs r ON r.run_id=t.run_id LEFT JOIN agent_bindings b ON b.binding_id=r.binding_id WHERE t.task_id=? AND t.source_kind='user' ORDER BY t.accepted_at,t.rowid").all(taskId),
 bindings:db.prepare('SELECT native_id,binding_id,driver_id,profile_id,state_root FROM agent_bindings WHERE task_id=? ORDER BY driver_id').all(taskId),
 transfers:db.prepare("SELECT transfer_id,kind,target_binding_id,through_seq,delivery_state FROM agent_transfers WHERE task_id=? ORDER BY created_at,rowid").all(taskId),
 items:db.prepare("SELECT item_id,turn_id,type,revision,terminal_state,payload_ref FROM agent_items WHERE task_id=? ORDER BY ordinal").all(taskId),
};}finally{db.close();}};
function historyReceipt(value,itemId,depth=0){
 if(depth>7||value===null||value===undefined)return null;
 if(typeof value==='string'){
  const prefix=/^Wall time: [0-9.]+ seconds\nOutput:\n/u.exec(value);
  try{return historyReceipt(JSON.parse(prefix?value.slice(prefix[0].length):value),itemId,depth+1);}catch{return null;}
 }
 if(typeof value!=='object')return null;
 if(value.itemId===itemId&&value.sourceKind==='history'&&typeof value.chunk==='string'&&Number.isSafeInteger(value.revision))return value;
 for(const nested of Object.values(value)){const found=historyReceipt(nested,itemId,depth+1);if(found)return found;}
 return null;
}
const saved=query(),oldHistoryAttempt=saved.items.find(row=>row.type==='tool_call'&&row.terminal_state==='completed'&&JSON.parse(row.payload_ref).name?.endsWith('/wy_history'));
assert(oldHistoryAttempt,'prior actual successful first tool call must remain stored despite fixture terminal failure');
const oldPayload=JSON.parse(oldHistoryAttempt.payload_ref);
const actualPreviousOutput=old.requests.findLast(r=>r.actualHistoryToolOutput)?.actualHistoryToolOutput;
const previouslyVerified=JSON.parse(readFileSync(join(priorRoot,'first-segment-independent-verified.json'),'utf8'));
assert.equal(previouslyVerified.status,'passed');
const itemId=oldPayload.input.itemId, revision=oldPayload.input.revision;
const omitted=old.stages.find(s=>s.name==='b1').transfer.omissions.find(o=>o.itemId===itemId);
assert.equal(omitted?.revision,revision);
const source=saved.items.find(r=>r.item_id===itemId);
assert(source&&source.type==='assistant_message'&&source.revision===revision&&!JSON.parse(source.payload_ref).artifact);
const bytes=Buffer.from(source.payload_ref);
assert(bytes.length>8192);
const readPlan={itemId,revision,calls:[],receipts:[]};
function expectedSlice(offset){
 let end=Math.min(bytes.length,offset+4096);
 while(end>offset&&end<bytes.length&&(bytes[end]&0xc0)===0x80)end--;
 return {chunk:bytes.subarray(offset,end),next:end<bytes.length?end:null};
}
if(process.argv[2]==='--self-test'){
 assert.equal(saved.turns.length,8);assert.equal(saved.turns.at(-1).status,'failed');
 assert.equal(saved.transfers.length,2);assert.equal(saved.bindings.length,2);
 const raw={itemId,revision,sourceKind:'history',chunk:expectedSlice(0).chunk.toString('utf8'),next:expectedSlice(0).next,type:'assistant_message',totalBytes:bytes.length};
 assert.deepEqual(historyReceipt([{type:'input_text',text:'Wall time: 0.0029 seconds\nOutput:'},{type:'input_text',text:JSON.stringify(raw)}],itemId),raw);
 assert.deepEqual(historyReceipt(actualPreviousOutput,itemId),raw);
 assert.deepEqual(historyReceipt(oldPayload.output,itemId),raw);
 assert.equal(previouslyVerified.chunkBytes,4096);
 assert.equal(previouslyVerified.chunkSha256,digest(raw.chunk));
 console.log(JSON.stringify({passed:true,scope:'private saved state + parser unit preflight; no App/network',itemId,revision,bytes:bytes.length,oldCompletedTool:oldHistoryAttempt.item_id,chunk0:expectedSlice(0).chunk.length,chunk1:expectedSlice(expectedSlice(0).next).chunk.length}));
 process.exit(0);
}
const requestedExe=process.argv[2],expectedHash=process.argv[3];
assert(process.argv.length===4&&requestedExe&&/^[0-9a-f]{64}$/.test(expectedHash));
const executable=realpathSync(requestedExe);
assert.equal(executable,repo+'/release/mac-arm64/WillYou.app/Contents/MacOS/WillYou');assert.equal(executable,requestedExe);
const actualAsar=digest(readFileSync(join(dirname(executable),'../Resources/app.asar')));assert.equal(actualAsar,expectedHash);assert.equal(actualAsar,old.asar,'this is a driver-only retest; exact same final package required');
assert(saved.turns.at(-1).status==='failed'&&saved.turns.length===8,'retry must start from preserved first failed attempt');
const root=realpathSync(mkdtempSync(join(base,'history-retry-')));
const ref=randomBytes(8).toString('hex');
const prompt='QA-HOFF-RETRY-'+ref+'\n请使用唯一只读工具 wy_history 查询本任务之前省略的合成条目 '+itemId+' 修订 '+revision+' ，先读取 offset=0，接着按其 next 读取下一段，不运行其他工具或命令。';
const answer='QA wy_history 两段只读读取通过：'+ref;
for(const k of Object.keys(process.env))if(/(?:API_?KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|AUTH_SOCK)|^(CODEX_|CLAUDE|OPENAI_|ANTHROPIC_)/i.test(k))delete process.env[k];
const env={HOME:home,SMARTDD_CLI_HOME:home,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),TMPDIR:priorRoot,XDG_CONFIG_HOME:join(home,'.config'),XDG_DATA_HOME:join(home,'.local/share'),XDG_CACHE_HOME:join(home,'.cache'),npm_config_cache:join(priorRoot,'npm-cache'),npm_config_offline:'true',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',DISABLE_TELEMETRY:'1',DISABLE_ERROR_REPORTING:'1',CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC:'1',ENABLE_TOOL_SEARCH:'false',NO_PROXY:'127.0.0.1,localhost',no_proxy:'127.0.0.1,localhost',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',http_proxy:'http://127.0.0.1:1',https_proxy:'http://127.0.0.1:1',all_proxy:'http://127.0.0.1:1',PATH:['/Users/liubu/.local/bin','/opt/homebrew/bin','/usr/local/bin','/usr/bin','/bin','/usr/sbin','/sbin',process.env.PATH].join(':')};
const report={root,priorRoot,priorReceipt,priorAsar:old.asar,asar:actualAsar,driverSha:digest(readFileSync(fileURLToPath(import.meta.url))),source:{itemId,revision,bytes:bytes.length,sha:digest(bytes),omitted},previousCompletedTool:{itemId:oldHistoryAttempt.item_id,tool:oldPayload.name,input:oldPayload.input,independentVerified:previouslyVerified},checks:[],actions:[],requests:[],segments:readPlan.receipts,status:'running',scope:'A: new packaged App, same preserved private data/HOME, actual Codex CLI and deterministic local Responses SSE; actual user UI send and actual host MCP two-page lookup, no external model.'};
let app,active=false,serverError,listening=false,passed=false;
console.log('HISTORY_RETRY_EVIDENCE',root,actualAsar);
function toolFor(body){return(body.tools??[]).flatMap(t=>t.type==='namespace'?(t.tools??[]).map(v=>({...v,namespace:t.name})):[t]).find(t=>t.type==='function'&&(t.name==='wy_history'||t.name?.endsWith('__wy_history')));}
function walkStrings(v,visit){if(typeof v==='string')visit(v);else if(v&&typeof v==='object')for(const e of Object.values(v))walkStrings(e,visit);}
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,endpoint).pathname;
  if(req.method==='GET'&&path.endsWith('/models')){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({data:[{id:model,object:'model',created:1,owned_by:'fixture'}]}));return;}
  assert(active&&req.method==='POST'&&path==='/v1/responses','unexpected request outside real UI send');
  assert(req.headers.authorization==='Bearer magpie-codex'||req.headers['x-api-key']==='magpie-codex');
  const chunks=[];let size=0;for await(const p of req){size+=p.length;assert(size<=3*1024*1024);chunks.push(p);}
  const body=JSON.parse(Buffer.concat(chunks).toString());assert.equal(body.model,model);
  const input=body.input;assert(Array.isArray(input));
  let present=false;const seenIds=new Set();
  walkStrings(input,text=>{if(text.includes(prompt))present=true;for(const m of text.matchAll(/\[WillYou 历史交接 ([0-9a-f-]{36})[；;]/gu))seenIds.add(m[1]);});
  assert(present,'actual new UI text absent from native model input');
  assert([...seenIds].every(id=>transferIds.has(id)),'unexpected new handoff envelope on history read');
  const tool=toolFor(body);assert(tool,'read-only wy_history is not in actual tool advertisement');
  const prop=tool.parameters?.properties??{};
  assert.equal(prop.itemId?.type,'string');assert.equal(prop.revision?.type,'integer');assert.equal(prop.offset?.type,'integer');
  const observed={bytes:size,requestSha:digest(JSON.stringify(body)),envelopeIds:[...seenIds],schema:{name:tool.name,namespace:tool.namespace,parameters:Object.keys(prop)},at:new Date().toISOString()};report.requests.push(observed);
  const count=report.requests.length;
  if(readPlan.calls.length){
   const c=readPlan.calls.at(-1);
   const output=input.filter(i=>i.type==='function_call_output'&&i.call_id===c.call_id).at(-1);
   assert(output,'native tool result absent');observed.actualToolOutput=output.output;
   const receipt=historyReceipt(output.output,itemId);assert(receipt,'native tool result was not a successful history receipt');
   assert.equal(receipt.revision,revision);assert.equal(receipt.type,'assistant_message');assert.equal(receipt.totalBytes,bytes.length);
   const expected=expectedSlice(c.offset);
   assert.deepEqual(Buffer.from(receipt.chunk),expected.chunk);
   assert.equal(receipt.next,expected.next);
   readPlan.receipts.push({offset:c.offset,next:receipt.next,bytes:expected.chunk.length,sha:digest(receipt.chunk),revision:receipt.revision,totalBytes:receipt.totalBytes});
  }
  assert(count<=3,'fixture may only make two read calls and one final response');
  let item;
  if(readPlan.receipts.length<2){
   const offset=readPlan.receipts.at(-1)?.next??0,call_id='call_'+randomUUID(),args={itemId,revision,offset};
   readPlan.calls.push({call_id,offset,args});observed.actualToolRequest=args;
   item={type:'function_call',id:'fc_'+randomUUID(),call_id,name:tool.name,...(tool.namespace?{namespace:tool.namespace}:{}),arguments:JSON.stringify(args),status:'completed'};
  }else item={type:'message',id:'msg_'+randomUUID(),role:'assistant',status:'completed',content:[{type:'output_text',text:answer,annotations:[]}]};
  res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache','connection':'close'});
  const event=(type,v)=>res.write('event: '+type+'\ndata: '+JSON.stringify({type,...v})+'\n\n');
  const rid='resp_'+item.id;
  event('response.created',{response:{id:rid,object:'response',status:'in_progress',output:[]}});
  if(item.type==='function_call'){
   event('response.output_item.added',{output_index:0,item:{...item,arguments:'',status:'in_progress'}});
   event('response.function_call_arguments.delta',{item_id:item.id,output_index:0,delta:item.arguments});
   event('response.function_call_arguments.done',{item_id:item.id,output_index:0,arguments:item.arguments});
  }else{
   event('response.output_item.added',{output_index:0,item:{...item,content:[],status:'in_progress'}});
   event('response.output_text.delta',{item_id:item.id,output_index:0,content_index:0,delta:answer});
  }
  event('response.output_item.done',{output_index:0,item});
  event('response.completed',{response:{id:rid,object:'response',model,status:'completed',output:[item],usage:{input_tokens:25,output_tokens:25,total_tokens:50}}});
  res.end();
 }catch(error){
  serverError=String(error?.stack??error);report.transportError=serverError;
  if(!res.headersSent)res.writeHead(400,{'content-type':'application/json'});
  res.end(JSON.stringify({type:'error',error:{type:'invalid_request_error',message:'Isolated fixture rejected model request.'}}));
 }
});
const q=(fn,...args)=>app.evaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')');
const main=(fn,...args)=>app.mainEvaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')');
function equal(label,a,b){assert.deepEqual(a,b,label);report.checks.push(label);}
function yes(label,a){assert(a,label);report.checks.push(label);}
async function wait(fn,label,ms=20000){const deadline=Date.now()+ms;while(Date.now()<deadline){if(serverError)throw Error(serverError);const value=await fn();if(value)return value;await pause(100);}throw Error('Timeout '+label);}
async function identity(){
 const id=await main(function(){const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');return{pid:process.pid,exe:process.execPath,home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,data:E.app.getPath('userData'),packaged:E.app.isPackaged};});
 assert.equal(id.pid,app.processId);assert.equal(realpathSync(id.exe),executable);assert.equal(id.home,home);assert.equal(id.cliHome,home);assert.equal(id.data,data);assert.equal(id.packaged,true);return id;
}
async function place(){
 const id=await identity();return main(function(pid,privateData){const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');if(process.pid!==pid||E.app.getPath('userData')!==privateData)throw Error('identity');const wins=E.BaseWindow.getAllWindows().filter(w=>!w.isDestroyed()&&w.isVisible());if(wins.length!==1)throw Error('window identity');const win=wins[0],displays=E.screen.getAllDisplays(),secondary=displays.find(d=>d.id!==E.screen.getPrimaryDisplay().id),box=(secondary??E.screen.getPrimaryDisplay()).workArea,w=Math.min(1440,box.width),h=Math.min(900,box.height);win.setBounds({x:box.x+Math.max(0,Math.floor((box.width-w)/2)),y:box.y+Math.max(0,Math.floor((box.height-h)/2)),width:w,height:h});return{bounds:win.getBounds(),displayId:E.screen.getDisplayMatching(win.getBounds()).id};},id.pid,data);
}
async function click(selector){
 await identity();
 const p=await wait(()=>q(s=>{
  const xs=[...document.querySelectorAll(s)].filter(e=>e.getBoundingClientRect().width&&e.getBoundingClientRect().height);
  if(xs.length!==1)return null;const e=xs[0];if(e.disabled||e.matches(':disabled'))return null;e.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
  const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return e.contains(document.elementFromPoint(x,y))?{x,y}:null;
 },selector),'uncovered '+selector);
 for(const type of ['mouseMoved','mousePressed','mouseReleased'])await app.cdp('Input.dispatchMouseEvent',{type,...p,...(type==='mouseMoved'?{}:{button:'left',clickCount:1})});
 report.actions.push({selector,p});
}
async function selectTask(){
 if(await q(()=>!!document.querySelector('.app.settings-mode')))await click('[data-testid="nav-home"]');
 const snap=await app.invoke('agentTasks.snapshot',taskId);
 assert.equal(snap.selection.profileId,originalCodex.profile_id);
 const row='[data-testid="sidebar-agent-task"][data-task-id="'+taskId+'"]';
 if(!await q(s=>!!document.querySelector(s)?.getBoundingClientRect().width,row)){
  const toggle='[data-testid="sidebar-project"][data-project-id="'+snap.projectId+'"] [data-testid="sidebar-project-toggle"]';
  await wait(()=>q(s=>!!document.querySelector(s)?.getBoundingClientRect().width,toggle),'project');
  if(await q(s=>document.querySelector(s)?.getAttribute('aria-expanded')!=='true',toggle))await click(toggle);
 }
 await click(row);
 await wait(()=>q(()=>document.querySelector('.agent-task-view .agent-model-pill')?.textContent.includes('QA Codex Handoff')&&!!document.querySelector('.agent-task-view textarea')),'actual Codex task');
}
async function quit(){
 if(!app)return;const id=await identity(),current=app;
 try{await main(function(pid,privateData){const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');if(process.pid!==pid||E.app.getPath('userData')!==privateData)throw Error('identity');setTimeout(()=>E.app.quit(),75);return true;},id.pid,data);}
 catch(error){report.quitRequestError=String(error);}
 try{report.exit=await current.waitForExit(20000);assert.equal(report.exit.code,0);assert(!report.exit.signal);}
 catch(error){report.exitError=String(error);await current.crash().catch(()=>{});throw error;}
 finally{report.rendererErrors=current.rendererErrors.slice();writeFileSync(join(root,'electron.log'),current.logs());app=null;}
}
try{
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>{listening=true;resolve();});});
 assert.equal(server.address().address,'127.0.0.1');
 app=await openElectron({userData:data,executable,cwd:repo,env,inspectMain:true});
 report.identity=await identity();report.window=await place();
 await app.cdp('Emulation.setDeviceMetricsOverride',{width:Math.min(1440,report.window.bounds.width),height:Math.min(900,report.window.bounds.height),deviceScaleFactor:1,mobile:false});
 await selectTask();
 equal('prior persisted user turns retained',query().turns.length,saved.turns.length);
 equal('prior completed tool receipt and fixture-failed turn retained',query().items.find(i=>i.item_id===oldHistoryAttempt.item_id)?.terminal_state,'completed');
 equal('prior fixture-failed turn retained',query().turns.at(-1).status,'failed');
 await click('.agent-task-view textarea');
 equal('composer empty before new test action',await q(()=>document.querySelector('.agent-task-view textarea')?.value),'');
 yes('real composer focused',await q(()=>document.activeElement===document.querySelector('.agent-task-view textarea')));
 await app.cdp('Input.insertText',{text:prompt});
 await wait(()=>q(s=>document.querySelector('.agent-task-view textarea')?.value===s,prompt),'exact UI human read request');
 active=true;await click('.agent-task-view button[type="submit"]');
 const state=await wait(()=>{const s=query(),t=s.turns.at(-1);if(s.turns.length!==saved.turns.length+1)return;if(['failed','interrupted','canceled','unknown'].includes(t.status))throw Error('new history tool turn failed '+JSON.stringify(t));return t.status==='completed'?s:null;},'actual tool result and final reply',70000);
 equal('exactly two genuine tool results',readPlan.receipts.length,2);
 equal('two tool calls and final response',report.requests.length,3);
 equal('first and second returned offsets',[readPlan.receipts[0].offset,readPlan.receipts[1].offset],[0,readPlan.receipts[0].next]);
 equal('no new handoff despite prior failed own-provider turn and history read',state.transfers,saved.transfers);
 equal('both original provider native identities',state.bindings,saved.bindings);
 const turn=state.turns.at(-1);
 yes('new native turn with original Codex binding',turn.binding_id===originalCodex.binding_id&&turn.driver_id==='codex-app-server'&&!!turn.native_turn_id);
 const own=state.items.filter(i=>i.turn_id===turn.turn_id&&i.type==='tool_call');
 // Native items may be committed by a run after the user turn row; insist actual tool payloads appear in DB.
 const newToolItems=state.items.filter(i=>i.type==='tool_call'&&!saved.items.some(old=>old.item_id===i.item_id)&&JSON.parse(i.payload_ref).name?.endsWith('/wy_history'));
 equal('two persisted completed native history tool timeline entries',newToolItems.map(i=>i.terminal_state),['completed','completed']);
 const answerItem=state.items.filter(i=>i.type==='assistant_message'&&i.turn_id===turn.turn_id).at(-1);
 equal('native final assistant text',JSON.parse(answerItem.payload_ref).text,answer);
 const scope='.agent-turn[data-turn-id='+JSON.stringify(turn.turn_id)+']';
 await wait(()=>q((s,t)=>[...document.querySelectorAll(s+' .agent-assistant .agent-md')].some(e=>e.textContent.includes(t)),scope,answer),'new final statement on actual UI');
 report.turn=turn;report.persistedToolItems=newToolItems.map(i=>({itemId:i.item_id,revision:i.revision,status:i.terminal_state,payloadSha:digest(i.payload_ref)}));
 await app.screenshot(join(root,'history-read-passed.png'));
 equal('no renderer exceptions',app.rendererErrors,[]);
 passed=true;
}catch(error){report.failure=String(error?.stack??error);if(app)try{await app.screenshot(join(root,'history-read-failed.png'));}catch{}}
finally{
 active=false;
 if(app)try{await quit();}catch(error){report.cleanupError=String(error);}
 if(listening){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
 report.status=passed&&report.exit?.code===0&&!report.cleanupError&&!report.transportError?'passed':'failed';
 report.finishedAt=new Date().toISOString();writeFileSync(join(root,'result.json'),JSON.stringify(report,null,2));console.log('HISTORY_RETRY_RESULT',report.status,join(root,'result.json'),report.failure??'');
}
if(report.status!=='passed')process.exitCode=1;
