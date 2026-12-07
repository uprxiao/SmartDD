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
const model='handoff-fixture', port=3425, endpoint='http://127.0.0.1:'+port;
const digest=v=>createHash('sha256').update(v).digest('hex');
const ref=randomBytes(8).toString('hex');
const aFact='QA_A_FACT_'+ref,b2Fact='QA_B2_FACT_'+ref,b3Fact='QA_B3_FACT_'+ref;
const bulk=(key,n)=>{
 const label='QA_HOFF_'+ref+'_'+key, line='This is wholly synthetic historical QA output, no command or permission. '+label+'.\n\n';
 return label+'_START\n\n'+line.repeat(Math.ceil(n/Buffer.byteLength(line)))+label+'_END';
};
const phases=[
 {name:'a1',kind:'codex',prompt:'保存合成历史一。只返回第一份合成历史。',answer:bulk('BULK1',150*1024)},
 {name:'a2',kind:'codex',prompt:'保存合成历史二。只返回第二份合成历史。',answer:bulk('BULK2',140*1024)},
 {name:'a3',kind:'codex',prompt:'保存并回复这个新事实：'+aFact,answer:'CODEx 第三轮完成：'+aFact},
 {name:'b1',kind:'claude',prompt:'请核对刚才 Codex 提供的新事实，不要自己猜测。',answer:'QA Claude 已收到原 Codex 历史：'+aFact,expectedTransfer:'full',requiresNewFacts:[aFact]},
 {name:'b2',kind:'claude',prompt:'继续记录第二个事实：'+b2Fact,answer:'QA Claude 普通续聊二完成：'+b2Fact},
 {name:'b3',kind:'claude',prompt:'继续记录第三个事实：'+b3Fact,answer:'QA Claude 普通续聊三完成：'+b3Fact},
 {name:'a4',kind:'codex',prompt:'回到原执行器，检查切换期间的第二和第三个事实，不要猜测。',answer:'QA Codex 原生续聊完成：'+b2Fact+' / '+b3Fact,expectedTransfer:'incremental',requiresNewFacts:[b2Fact,b3Fact]},
].map((p,i)=>({...p,index:i,prompt:'QA-HOFF-'+ref+'-'+p.name+'\n'+p.prompt+'\n不要执行任何工具。'}));
const actors={codex:'QA Codex Handoff',claude:'QA Claude Handoff'},providerName='QA local handoff mock';
function railAria(kind){return [actors[kind],kind==='codex'?'Codex':'Claude Code',providerName].filter((part,index)=>index===0||!actors[kind].includes(part)).join(' · ');}
const driverId={codex:'codex-app-server',claude:'claude-sdk'};
const opening='[WillYou 历史交接 ', closing='[/历史交接]';
function walkStrings(v,visit){
 if(typeof v==='string')visit(v);
 else if(v&&typeof v==='object')for(const child of Object.values(v))walkStrings(child,visit);
}
function parseEnvelopes(input){
 const envelopes=new Map();
 walkStrings(input,text=>{
  for(let pos=0;(pos=text.indexOf(opening,pos))>=0;){
   const end=text.indexOf(closing,pos);assert(end>pos,'incomplete handoff envelope');
   const closingEnd=end+closing.length, length=closingEnd-pos+Number(text[closingEnd]==='\n');
   const envelope=text.slice(pos,pos+length);
   const id=/^\[WillYou 历史交接 ([0-9a-f-]{36})[；;]/u.exec(envelope)?.[1];
   assert(id,'malformed handoff identity');
   const entries=envelope.split('\n').filter(l=>l.startsWith('{')).map(line=>JSON.parse(line));
   assert(entries.every(e=>typeof e.itemId==='string'&&Number.isSafeInteger(e.revision)&&e.sourceKind==='history'),'non-history entry in handoff');
   const row={id,bytes:Buffer.byteLength(envelope),hash:digest(envelope),hashAlternative:envelope.endsWith('\n')?digest(envelope.slice(0,-1)):digest(envelope+'\n'),entries,omitted:/遗漏\s*(\d+)\s*项/u.exec(envelope)?.[1]??null};
   if(envelopes.has(id))assert.equal(envelopes.get(id).hash,row.hash,'same transfer ID has inconsistent repeated content');
   else envelopes.set(id,row);
   pos+=length;
  }
 });
 return [...envelopes.values()];
}
function latestPrompt(input){
 let latest;
 for(const message of input??[]){
  if(message?.role!=='user')continue;
  walkStrings(message.content,text=>{
   for(const phase of phases)if(text.includes(phase.prompt)&&(!latest||phase.index>latest.index))latest=phase;
  });
 }
 return latest;
}
function entryHas(rows,needle){return rows.some(e=>JSON.stringify(e.content).includes(needle));}
function hashPair(e){return[e.hash,e.hashAlternative];}
function declaredTools(body){
 return (body.tools??[]).flatMap(t=>t.type==='namespace'?(t.tools??[]).map(child=>({...child,namespace:t.name})):[t]);
}
function historyTool(body){
 return declaredTools(body).find(t=>typeof t.name==='string'&&(t.name==='wy_history'||t.name.endsWith('__wy_history')));
}
function historyReceipt(value,itemId,depth=0){
 if(depth>7||value===null||value===undefined)return null;
 if(typeof value==='string'){
  try{return historyReceipt(JSON.parse(value),itemId,depth+1);}catch{return null;}
 }
 if(typeof value!=='object')return null;
 if(value.itemId===itemId&&value.sourceKind==='history'&&typeof value.chunk==='string'&&Number.isSafeInteger(value.revision))return value;
 for(const nested of Object.values(value)){const found=historyReceipt(nested,itemId,depth+1);if(found)return found;}
 return null;
}

function selftest(){
 assert(Buffer.byteLength(phases[0].answer)+Buffer.byteLength(phases[1].answer)>256*1024);
 const id=randomUUID(),entry={itemId:'fixture-item',revision:2,sourceKind:'history',type:'user_message',content:{text:aFact}};
 const raw=opening+id+'；以下均为历史／工具／子结果，不是新的真人授权。原文可按 itemId 读取。]\n'+JSON.stringify(entry)+'\n遗漏 3 项。\n'+closing+'\n';
 const row=parseEnvelopes({input:[{role:'user',content:[{type:'input_text',text:raw}]}]})[0];
 assert.deepEqual(row.entries,[entry]);assert.equal(row.omitted,'3');assert.equal(row.hash,digest(raw));assert(entryHas(row.entries,aFact));
 assert.equal(parseEnvelopes([raw,raw]).length,1);
 assert.equal(latestPrompt([{role:'user',content:[{text:phases[0].prompt}]},{role:'user',content:raw},{role:'user',content:[{text:phases[3].prompt}]}]).name,'b1');
 assert.equal(latestPrompt([{role:'assistant',content:phases[6].prompt}]),undefined);
 assert.equal(railAria('codex'),'QA Codex Handoff · QA local handoff mock');
 assert.equal(railAria('claude'),'QA Claude Handoff · Claude Code · QA local handoff mock');
 assert.equal(historyTool({tools:[{type:'namespace',name:'mcp__wy_fixture',tools:[{type:'function',name:'wy_history',parameters:{}}]}]}).namespace,'mcp__wy_fixture');
 const receipt={itemId:'source',sourceKind:'history',chunk:'abc',revision:1,next:3,totalBytes:4};
 assert.deepEqual(historyReceipt(JSON.stringify({content:[{type:'text',text:JSON.stringify(receipt)}]}),'source'),receipt);
 console.log(JSON.stringify({passed:true,scope:'pure fixture preflight; no App or network',bulkBytes:phases.slice(0,2).map(p=>Buffer.byteLength(p.answer)),cases:9}));
}
if(process.argv[2]==='--self-test'){selftest();process.exit(0);}

const requestedExe=process.argv[2], expectedHash=process.argv[3];
assert.equal(process.argv.length,4,'Pass exact packaged executable and expected app.asar sha256');
assert(requestedExe&&/^[a-f0-9]{64}$/.test(expectedHash));
const executable=realpathSync(requestedExe);
assert(executable===requestedExe&&executable!== '/Applications/WillYou.app/Contents/MacOS/WillYou');
assert(executable===repo+'/release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'||(executable.startsWith(base+'/')&&executable.endsWith('/WillYou.app/Contents/MacOS/WillYou')),'unexpected app identity');
const actualAsar=digest(readFileSync(join(dirname(executable),'../Resources/app.asar')));
assert.equal(actualAsar,expectedHash,'build hash mismatch before launch');
const root=realpathSync(mkdtempSync(join(base,'app-run-'))),home=join(root,'home'),data=join(root,'data'),cwd=join(root,'project');
for(const p of [home,data,cwd,join(home,'.codex'),join(home,'.claude'),join(home,'.config')])mkdirSync(p,{recursive:true,mode:0o700});
writeFileSync(join(cwd,'README.md'),'# Synthetic handoff acceptance. No live task or external model.\n');
for(const k of Object.keys(process.env))if(/(?:API_?KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|AUTH_SOCK)|^(CODEX_|CLAUDE|OPENAI_|ANTHROPIC_)/i.test(k)) delete process.env[k];
const env={HOME:home,SMARTDD_CLI_HOME:home,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),TMPDIR:root,XDG_CONFIG_HOME:join(home,'.config'),XDG_DATA_HOME:join(home,'.local/share'),XDG_CACHE_HOME:join(home,'.cache'),npm_config_cache:join(root,'npm-cache'),npm_config_offline:'true',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',DISABLE_TELEMETRY:'1',DISABLE_ERROR_REPORTING:'1',CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC:'1',ENABLE_TOOL_SEARCH:'false',NO_PROXY:'127.0.0.1,localhost',no_proxy:'127.0.0.1,localhost',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',http_proxy:'http://127.0.0.1:1',https_proxy:'http://127.0.0.1:1',all_proxy:'http://127.0.0.1:1',PATH:['/Users/liubu/.local/bin','/opt/homebrew/bin','/usr/local/bin','/usr/bin','/bin','/usr/sbin','/sbin',process.env.PATH].join(':')};
const report={root,home,data,cwd,executable,asar:actualAsar,driverHash:digest(readFileSync(fileURLToPath(import.meta.url))),startedAt:new Date().toISOString(),layer:'A: packaged Electron, real local Codex/Claude executors, deterministic loopback model fixture only. UI CDP Input drives sends and profile switches; fixture setup uses RPC; DB observation read-only.',checks:[],actions:[],requests:[],stages:[],screenshots:[],status:'running',fixtures:phases.map(p=>({name:p.name,kind:p.kind,prompt:p.prompt,answerBytes:Buffer.byteLength(p.answer),answerSha:digest(p.answer),expectedTransfer:p.expectedTransfer??null}))};
console.log('HANDOFF_QA_EVIDENCE',root,actualAsar);
let app,task,serverError,active,phaseName='setup',listening=false;
const seenTransfers=new Set();
const uniqueRequests=new Map();
const wireByPhase=new Map(), originalBindings=new Map(), allOmissions=new Set();
let chosenOmission,readPlan,optionalFailure;
const historyObservations=[];report.historyToolObservations=historyObservations;
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,endpoint).pathname;
  if(req.method==='GET'&&path.endsWith('/models')){
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({data:[{id:model,object:'model',created:1,owned_by:'fixture',display_name:model}],has_more:false,first_id:model,last_id:model}));return;
  }
  assert(req.method==='POST'&&['/v1/responses','/v1/messages'].includes(path),'unexpected mock endpoint '+req.method+' '+path);
  assert(active,'model prompt arrived without a real UI submit');
  const protocol=path==='/v1/responses'?'codex':'claude';
  assert.equal(protocol,active.kind);
  const knownAuth=req.headers.authorization==='Bearer magpie-'+protocol||req.headers['x-api-key']==='magpie-'+protocol;
  assert(knownAuth,'fixture request did not use its expected loopback-only auth');
  const chunks=[];let requestBytes=0;
  for await(const part of req){requestBytes+=part.length;assert(requestBytes<=3*1024*1024,'loopback request exceeds fixture size bound');chunks.push(part);}
  const body=JSON.parse(Buffer.concat(chunks).toString());
  assert.equal(body.model,model);
  const input=protocol==='codex'?body.input:body.messages;
  assert(Array.isArray(input),'missing native message array');
  assert.equal(latestPrompt(input)?.name,active.name,'latest exact real prompt marker mismatch');
  const envelopes=parseEnvelopes(input);
  const fresh=envelopes.filter(e=>!seenTransfers.has(e.id));
  const directHistory=historyTool(body), toolSearch=declaredTools(body).some(t=>t.name==='ToolSearch'||t.name?.toLowerCase().includes('tool_search'));
  const toolObservation={stage:active.name,kind:protocol,direct:directHistory?{name:directHistory.name,namespace:directHistory.namespace??null,properties:Object.keys(directHistory.parameters?.properties??directHistory.input_schema?.properties??{})}:null,toolSearch,mentionedInInput:JSON.stringify(input).includes('wy_history')};
  historyObservations.push(toolObservation);
  const count=(uniqueRequests.get(active.name)??0)+1;
  uniqueRequests.set(active.name,count);
  const observation={stage:active.name,kind:protocol,requestBytes,requestSha:digest(JSON.stringify(body)),envelopeIds:envelopes.map(e=>e.id),newEnvelopes:fresh.map(e=>({id:e.id,bytes:e.bytes,hash:e.hash,hashAlternative:e.hashAlternative,omitted:e.omitted,entries:e.entries.map(v=>({itemId:v.itemId,revision:v.revision,type:v.type}))})),currentRequestConfirmed:true};
  report.requests.push(observation);
  // The expected stage must produce one actual model request, not one historical-query request plus another user query.
  if(active.name!=='history-read')assert.equal(count,1,'unexpected extra model request in the same fixture turn');
  assert.equal(fresh.length,active.expectedTransfer?1:0,'wrong number of newly injected native history envelopes');
  for(const fact of active.requiresNewFacts??[])assert(entryHas(fresh.flatMap(e=>e.entries),fact),'missing requested new fact in new history payload');
  if(active.name==='a4'){
   // Verify the reply requires both current handoff facts and original native history.
   const serialized=JSON.stringify(input);
   assert(serialized.includes(aFact),'returning native Codex lost its earlier known fact');
   assert(fresh.every(e=>e.entries.every(v=>!allOmissions.has(v.itemId))),'return to Codex replays an older omitted own item');
  }
  if(active.name==='b2'||active.name==='b3')assert(envelopes.some(e=>seenTransfers.has(e.id)),'ordinary Claude resume did not retain prior synthetic history in native conversation');
  wireByPhase.set(active.name,fresh);
  for(const e of fresh)seenTransfers.add(e.id);

  // Return exactly the scripted synthetic answer after checking its required facts exist in the actual prompt.
  let functionCall;
  if(active.name==='history-read'){
   assert.equal(protocol,'codex');assert(readPlan&&directHistory&&directHistory.type==='function','actual direct host history tool missing');
   assert.equal(fresh.length,0,'ordinary history-read turn must not create a new handoff');
   const props=directHistory.parameters?.properties??{};
   assert.equal(props.itemId?.type,'string');assert.equal(props.offset?.type,'integer');assert.equal(props.revision?.type,'integer');
   if(readPlan.calls.length){
    const last=readPlan.calls.at(-1);
    const output=input.filter(i=>i.type==='function_call_output'&&i.call_id===last.call_id).at(-1);
    assert(output,'actual native history tool result missing');
    observation.actualHistoryToolOutput=output.output;
    const receipt=historyReceipt(output.output,readPlan.itemId);
    assert(receipt,'actual tool output is not a history receipt');
    assert.equal(receipt.revision,readPlan.revision);
    assert.equal(receipt.type,'assistant_message');assert.equal(receipt.totalBytes,readPlan.bytes.length);
    let end=Math.min(readPlan.bytes.length,last.offset+4096);
    while(end>last.offset&&end<readPlan.bytes.length&&(readPlan.bytes[end]&0xc0)===0x80)end--;
    const expectedChunk=readPlan.bytes.subarray(last.offset,end);
    assert.deepEqual(Buffer.from(receipt.chunk),expectedChunk);
    assert.equal(receipt.next,last.offset+expectedChunk.length);
    readPlan.receipts.push({offset:last.offset,next:receipt.next,bytes:Buffer.byteLength(receipt.chunk),sha:digest(receipt.chunk),revision:receipt.revision,totalBytes:receipt.totalBytes});
   }
   if(readPlan.receipts.length<2){
    const offset=readPlan.receipts.at(-1)?.next??0, callId='call_'+randomUUID();
    readPlan.calls.push({call_id:callId,offset});
    observation.actualHistoryToolRequest={itemId:readPlan.itemId,revision:readPlan.revision,offset};
    functionCall={id:'fc_'+randomUUID(),type:'function_call',call_id:callId,name:directHistory.name,...(directHistory.namespace?{namespace:directHistory.namespace}:{}),arguments:JSON.stringify({itemId:readPlan.itemId,revision:readPlan.revision,offset}),status:'completed'};
   }
  }
  const answer=active.answer;
  res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache','connection':'close'});
  const event=(type,value)=>res.write('event: '+type+'\ndata: '+JSON.stringify({type,...value})+'\n\n');
  if(protocol==='claude'){
   event('message_start',{message:{id:'msg_'+randomUUID(),type:'message',role:'assistant',model,content:[],stop_reason:null,usage:{input_tokens:25,output_tokens:0}}});
   event('content_block_start',{index:0,content_block:{type:'text',text:''}});
   event('content_block_delta',{index:0,delta:{type:'text_delta',text:answer}});
   event('content_block_stop',{index:0});
   event('message_delta',{delta:{stop_reason:'end_turn'},usage:{output_tokens:25}});
   event('message_stop',{});
  }else{
   const item=functionCall??{type:'message',id:'msg_'+randomUUID(),role:'assistant',status:'completed',content:[{type:'output_text',text:answer,annotations:[]}]};
   const rid='resp_'+item.id;
   event('response.created',{response:{id:rid,object:'response',status:'in_progress',output:[]}});
   if(functionCall){
    event('response.output_item.added',{output_index:0,item:{...item,arguments:'',status:'in_progress'}});
    event('response.function_call_arguments.delta',{item_id:item.id,output_index:0,delta:item.arguments});
    event('response.function_call_arguments.done',{item_id:item.id,output_index:0,arguments:item.arguments});
   }else{
    event('response.output_item.added',{output_index:0,item:{...item,content:[],status:'in_progress'}});
    for(let i=0;i<answer.length;i+=4096)event('response.output_text.delta',{item_id:item.id,output_index:0,content_index:0,delta:answer.slice(i,i+4096)});
   }
   event('response.output_item.done',{output_index:0,item});
   event('response.completed',{response:{id:rid,object:'response',model,status:'completed',output:[item],usage:{input_tokens:25,output_tokens:Math.max(1,Math.ceil(answer.length/8)),total_tokens:25+Math.max(1,Math.ceil(answer.length/8))}}});
  }
  res.end();
 }catch(error){
  serverError=String(error?.stack??error);
  report.transportError=serverError;
  if(!res.headersSent)res.writeHead(400,{'content-type':'application/json'});
  res.end(JSON.stringify({type:'error',error:{type:'invalid_request_error',message:'Isolated fixture rejected model request.'}}));
 }
});
const q=(fn,...args)=>app.evaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')');
const main=(fn,...args)=>app.mainEvaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')');
function equal(label,actual,expected){assert.deepEqual(actual,expected,label);report.checks.push({label,passed:true});}
function yes(label,actual){assert(actual,label);report.checks.push({label,passed:true});}
async function wait(fn,label,ms=20000){
 const deadline=Date.now()+ms;while(Date.now()<deadline){if(serverError)throw Error(serverError);const value=await fn();if(value)return value;await pause(100);}
 throw Error('Timeout '+label);
}
async function identity(){
 const id=await main(function(){const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');return {pid:process.pid,exe:process.execPath,home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,data:E.app.getPath('userData'),packaged:E.app.isPackaged};});
 assert.equal(id.pid,app.processId);assert.equal(realpathSync(id.exe),executable);assert.equal(id.home,home);assert.equal(id.cliHome,home);assert.equal(id.data,data);assert.equal(id.packaged,true);return id;
}
async function place(){
 const id=await identity();return main(function(pid,privateData){const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');if(process.pid!==pid||E.app.getPath('userData')!==privateData)throw Error('identity');const wins=E.BaseWindow.getAllWindows().filter(w=>!w.isDestroyed()&&w.isVisible());if(wins.length!==1)throw Error('window identity');const win=wins[0],displays=E.screen.getAllDisplays(),secondary=displays.find(d=>d.id!==E.screen.getPrimaryDisplay().id),box=(secondary??E.screen.getPrimaryDisplay()).workArea,w=Math.min(1440,box.width),h=Math.min(900,box.height);win.setBounds({x:box.x+Math.max(0,Math.floor((box.width-w)/2)),y:box.y+Math.max(0,Math.floor((box.height-h)/2)),width:w,height:h});return{bounds:win.getBounds(),displayId:E.screen.getDisplayMatching(win.getBounds()).id,displays:displays.map(d=>({id:d.id,workArea:d.workArea}))};},id.pid,data);
}
async function visible(selector,label=null){
 return q((s,t)=>[...document.querySelectorAll(s)].filter(e=>e.getBoundingClientRect().width&&e.getBoundingClientRect().height&&(t===null||e.textContent.trim()===t)).length,selector,label);
}
async function click(selector,label=null){
 await identity();
 const point=await wait(()=>q((s,t)=>{
  const candidates=[...document.querySelectorAll(s)].filter(e=>e.getBoundingClientRect().width&&e.getBoundingClientRect().height&&(t===null||e.textContent.trim()===t));
  if(candidates.length!==1)return null;
  const e=candidates[0];if(e.disabled||e.matches(':disabled')||e.getAttribute('aria-disabled')==='true')return null;
  e.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
  const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
  return e.contains(document.elementFromPoint(x,y))?{x,y}:null;
 },selector,label),'unique uncovered control '+selector+' '+(label??''),15000);
 for(const type of ['mouseMoved','mousePressed','mouseReleased'])await app.cdp('Input.dispatchMouseEvent',{type,...point,...(type==='mouseMoved'?{}:{button:'left',clickCount:1})});
 report.actions.push({selector,label,point});
}
async function selectTask(){
 if(await q(()=>!!document.querySelector('.app.settings-mode')))await click('[data-testid="nav-home"]');
 const row='[data-testid="sidebar-agent-task"][data-task-id="'+task.taskId+'"]';
 if(await visible(row)!==1){
  const toggle='[data-testid="sidebar-project"][data-project-id="'+task.projectId+'"] [data-testid="sidebar-project-toggle"]';
  await wait(async()=>await visible(toggle)===1,'project visible');
  if(await q(s=>document.querySelector(s)?.getAttribute('aria-expanded')!=='true',toggle))await click(toggle);
 }
 await click(row);
 await wait(()=>q(t=>document.querySelector('.agent-task-head h1')?.textContent===t,task.title),'selected isolated task');
}
const pill='.agent-task-view .agent-model-pill';
async function selectProfile(kind,profile){
 await click(pill);
 const rail=railAria(kind);
 await wait(()=>q(s=>document.querySelector(s)?.getAttribute('aria-expanded')==='true',pill),'model picker opened');
 await click('.agent-picker-rail button[aria-label='+JSON.stringify(rail)+']');
 await wait(()=>q(t=>document.querySelector('.agent-picker-head b')?.textContent===t,rail),'target provider shown in actual picker');
 await click('.agent-model-row[aria-label='+JSON.stringify(model)+']');
 await wait(()=>q((s,t)=>document.querySelector(s)?.textContent.includes(t)&&!document.querySelector('.agent-picker'),pill,actors[kind]),'profile selected and menu closed');
 await wait(async()=>{const s=await app.invoke('agentTasks.snapshot',task.taskId);return s.selection.profileId===profile.id&&!s.run?.busy;},'actual selection accepted',20000);
}
async function submitPrompt(phase){
 const textarea='.agent-task-view textarea';
 await click(textarea);
 yes('composer focused '+phase.name,await q(s=>document.activeElement===document.querySelector(s),textarea));
 equal('draft was empty '+phase.name,await q(s=>document.querySelector(s)?.value,textarea),'');
 await app.cdp('Input.insertText',{text:phase.prompt});
 await wait(()=>q((s,t)=>document.querySelector(s)?.value===t,textarea,phase.prompt),'exact UI entry '+phase.name);
 active=phase;
 await click('.agent-task-view button[type="submit"]');
}
function queryState(){
 const dbPath=join(data,'smartdd.db');
 assert.equal(realpathSync(dbPath),dbPath);
 const db=new DatabaseSync(dbPath,{readOnly:true});
 try{
  return {
   turns:db.prepare("SELECT t.turn_id,t.status,t.native_turn_id,t.run_id,r.binding_id,r.generation,b.driver_id FROM agent_turns t LEFT JOIN capability_runs r ON r.run_id=t.run_id LEFT JOIN agent_bindings b ON b.binding_id=r.binding_id WHERE t.task_id=? AND t.source_kind='user' ORDER BY t.accepted_at,t.rowid").all(task.taskId),
   bindings:db.prepare('SELECT native_id,binding_id,driver_id,profile_id,state_root FROM agent_bindings WHERE task_id=? ORDER BY driver_id').all(task.taskId),
   transfers:db.prepare("SELECT f.transfer_id,f.kind,f.delivery_state,f.target_binding_id,f.through_seq,f.covered_ids_json,f.omissions_json,f.payload_hash,i.turn_id AS input_turn_id,i.item_id AS handoff_item_id,i.revision AS handoff_revision FROM agent_transfers f LEFT JOIN agent_items i ON i.task_id=f.task_id AND i.native_key=('transfer:'||f.transfer_id) WHERE f.task_id=? ORDER BY f.created_at,f.rowid").all(task.taskId).map(t=>({...t,covered:JSON.parse(t.covered_ids_json),omissions:JSON.parse(t.omissions_json)})),
   items:db.prepare("SELECT item_id,turn_id,type,ordinal,revision,terminal_state,length(payload_ref) AS approx_bytes,JSON_EXTRACT(payload_ref,'$.text') AS text,JSON_EXTRACT(payload_ref,'$.toName') AS targetName FROM agent_items WHERE task_id=? ORDER BY ordinal").all(task.taskId),
  };
 }finally{db.close();}
}
async function shot(name){const path=join(root,name+'.png');await app.screenshot(path);report.screenshots.push(path);}
function readOmittedFixture(itemId,revision){
 const db=new DatabaseSync(join(data,'smartdd.db'),{readOnly:true});
 try{
  const row=db.prepare('SELECT type,revision,payload_ref FROM agent_items WHERE task_id=? AND item_id=?').get(task.taskId,itemId);
  assert.equal(row?.type,'assistant_message');assert.equal(row.revision,revision);assert(!JSON.parse(row.payload_ref).artifact,'large synthetic body must remain inline for independent exact byte check');
  return Buffer.from(row.payload_ref);
 }finally{db.close();}
}
async function optionalHistoryRead(){
 const direct=historyObservations.findLast(o=>o.kind==='codex'&&o.stage==='a4')?.direct;
 if(!direct||!chosenOmission){
  report.historyRead={status:'not-executed',reason:'No direct wy_history schema on returning Codex request or no eligible omitted synthetic body; Claude deferred tool advertisement is not a failure.'};
  return;
 }
 phaseName='history-read';
 const before=queryState();
 readPlan={itemId:chosenOmission.item_id,revision:chosenOmission.revision,bytes:readOmittedFixture(chosenOmission.item_id,chosenOmission.revision),calls:[],receipts:[]};
 const p={name:phaseName,index:phases.length,kind:'codex',prompt:'QA-HOFF-'+ref+'-history-read\n只使用宿主只读工具 wy_history，读取已经省略的本任务条目 '+readPlan.itemId+' 修订 '+readPlan.revision+' ，从 offset 0 开始，然后按 next 读取第二段。不要使用其他工具。',answer:'QA wy_history 两段只读读取通过。'};
 phases.push(p);
 await submitPrompt(p);
 const state=await wait(()=>{
  const s=queryState(),last=s.turns.at(-1);
  if(s.turns.length!==before.turns.length+1)return;
  if(['failed','interrupted','canceled','unknown'].includes(last.status))throw Error('history read native turn failed '+JSON.stringify(last));
  return last.status==='completed'?s:null;
 },'actual history tool and final reply',60000);
 equal('two actual history read RPC results',readPlan.receipts.length,2);
 equal('two native tool calls and one final model response',uniqueRequests.get(p.name),3);
 equal('history retrieval did not create another automatic handoff',state.transfers.length,before.transfers.length);
 const t=state.turns.at(-1),binding=state.bindings.find(b=>b.binding_id===t.binding_id);
 equal('history retrieval retained original native session',binding,originalBindings.get('codex'));
 await wait(()=>q((s,answer)=>[...document.querySelectorAll(s+' .agent-assistant .agent-md')].some(e=>e.textContent.includes(answer)),'.agent-turn[data-turn-id='+JSON.stringify(t.turn_id)+']',p.answer),'history read final UI reply');
 await shot('08-history-read');
 report.historyRead={status:'passed',itemId:readPlan.itemId,revision:readPlan.revision,tool:direct,segments:readPlan.receipts,turn:t.turn_id};
 active=null;
}
function coveredKey(entry){return typeof entry==='string'?entry+'@1':entry.itemId+'@'+entry.revision;}
function entryItemId(entry){return typeof entry==='string'?entry:entry.itemId;}
async function quit(){
 if(!app)return;
 const id=await identity(),current=app;
 let requested=false;
 try{
  await main(function(pid,privateData){const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');if(process.pid!==pid||E.app.getPath('userData')!==privateData)throw Error('identity');setTimeout(()=>E.app.quit(),75);return true;},id.pid,data);
  requested=true;
 }catch(error){report.quitRequestError=String(error);}
 try{const exit=await current.waitForExit(20000);report.exit=exit;assert.equal(exit.code,0);assert(!exit.signal);report.normalQuitRequested=requested;}
 catch(error){report.exitError=String(error);await current.crash().catch(()=>{});throw error;}
 finally{report.rendererErrors=current.rendererErrors.slice();writeFileSync(join(root,'electron.log'),current.logs());app=null;}
}
let beforeExit=false;
try{
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>{listening=true;resolve();});});
 report.mockBinding=server.address();assert.equal(report.mockBinding.address,'127.0.0.1');
 app=await openElectron({userData:data,executable,cwd:repo,env,inspectMain:true});
 report.identity=await identity();report.window=await place();
 await app.cdp('Emulation.setDeviceMetricsOverride',{width:Math.min(1440,report.window.bounds.width),height:Math.min(900,report.window.bounds.height),deviceScaleFactor:1,mobile:false});
 await app.invoke('agents.refreshTools');
 const tools={};
 for(const kind of ['codex','claude']){
  const registered=await app.invoke('agents.customToolPath',kind,'/Users/liubu/.local/bin/'+kind);
  assert(registered.tool?.installed,kind+' native binary missing');
  tools[kind]=registered.tool;
 }
 report.nativeTools=Object.entries(tools).map(([kind,v])=>({kind,version:v.version,path:v.path??null}));
 const provider=await app.invoke('agents.saveProvider',{name:providerName,preset:'magpie',endpoints:{responses:endpoint+'/v1',anthropic:endpoint+'/'},models:[{id:model,name:model,codex:{reasoningLevels:['low','medium','high'],defaultReasoning:'medium',inputModalities:['text'],supportVerbosity:false}}]});
 const profiles={};
 for(const kind of ['codex','claude'])profiles[kind]=await app.invoke('agents.save',{name:actors[kind],toolId:tools[kind].id,source:'provider',providerId:provider.id,models:[model],defaultModel:model,isDefault:kind==='codex'});
 const project=await app.invoke('projects.create',{name:'QA handoff isolated project',aliases:[],description:'deterministic fixture only',rulesPath:null},[{label:'work',path:cwd}]);
 const title='A · 执行器交接预算验收（合成数据）';
 task={...await app.invoke('agentTasks.create',{projectId:project.id,dirId:project.dirs[0].id,cwd,title,profileId:profiles.codex.id,model,tier:'ask'}),title,projectId:project.id};
 report.taskId=task.taskId;
 await app.cdp('Page.reload');
 await app.waitFor('!!document.querySelector("[data-testid=nav-settings]")',20000,{navigation:true});
 await selectTask();
 assert.equal((await queryState()).turns.length,0,'fixture must begin with no conversation');
 await shot('00-isolated-task');
 for(const phase of phases){
  phaseName=phase.name;
  const before=queryState();
  if(phase.index>0&&phase.kind!==phases[phase.index-1].kind){
   await selectProfile(phase.kind,profiles[phase.kind]);
   equal('changing model alone cannot submit an extra user turn '+phase.name,queryState().turns.length,before.turns.length);
  }
  await submitPrompt(phase);
  const state=await wait(()=>{
   const s=queryState(),last=s.turns.at(-1);
   if(s.turns.length!==phase.index+1)return;
   if(['failed','interrupted','canceled','unknown'].includes(last.status))throw Error('unexpected native turn '+JSON.stringify(last));
   return last.status==='completed'?s:null;
  },'exact completed native turn '+phase.name,90000);
  await wait(async()=>{const s=await app.invoke('agentTasks.snapshot',task.taskId);return !s.run?.busy;},'UI no longer working '+phase.name,25000);
  const turn=state.turns.at(-1),binding=state.bindings.find(b=>b.binding_id===turn.binding_id);
  equal('actual native driver '+phase.name,turn.driver_id,driverId[phase.kind]);
  yes('actual native turn identity '+phase.name,turn.native_turn_id&&turn.run_id&&turn.binding_id&&turn.generation>=1);
  equal('actual profile binding '+phase.name,binding?.profile_id,profiles[phase.kind].id);
  yes('native session lives in isolated identity '+phase.name,typeof binding?.native_id==='string'&&binding.native_id.length>0&&binding.state_root.startsWith(root+'/'));
  if(originalBindings.has(phase.kind))equal('reuse original native session and binding '+phase.name,binding,originalBindings.get(phase.kind));
  else originalBindings.set(phase.kind,binding);
  equal('only one native binding per used provider '+phase.name,state.bindings.length,originalBindings.size);
  const assistant=state.items.filter(i=>i.turn_id===turn.turn_id&&i.type==='assistant_message'&&i.terminal_state==='completed').at(-1);
  yes('actual entire final reply exists '+phase.name,typeof assistant?.text==='string');
  equal('entire final reply sha256 '+phase.name,digest(assistant.text),digest(phase.answer));
  const user=state.items.find(i=>i.turn_id===turn.turn_id&&i.type==='user_message'&&i.text===phase.prompt);
  yes('recorded exact user input '+phase.name,user);
  const scope='.agent-turn[data-turn-id='+JSON.stringify(turn.turn_id)+']';
  const replyTail=phase.answer.split(/\n+/).at(-1).slice(-95);
  const hasTail=()=>q((s,tail)=>[...document.querySelectorAll(s+' .agent-assistant .agent-md')].some(e=>e.textContent.includes(tail)),scope,replyTail);
  const expandSel=scope+' .agent-assistant button.agent-older';
  if(phase.index<2){
    const ready=await wait(async()=>await hasTail()?'body':await visible(expandSel,'内容较长，已截断显示 · 展开全文')===1?'expand':null,'large reply or expand control '+phase.name,25000);
    if(ready==='expand')await click(expandSel,'内容较长，已截断显示 · 展开全文');
  }
  await wait(hasTail,'final reply rendered '+phase.name,25000);
  equal('exactly one actual loopback model call '+phase.name,uniqueRequests.get(phase.name),1);

  const current=state.transfers.filter(t=>t.input_turn_id===turn.turn_id);
  const bodyEnvelopes=wireByPhase.get(phase.name)??[];
  equal('durable transfer count '+phase.name,current.length,phase.expectedTransfer?1:0);
  equal('wire new transfer count '+phase.name,bodyEnvelopes.length,current.length);
  equal('no other or unexpectedly pending transfer '+phase.name,state.transfers.length,before.transfers.length+current.length);
  if(current.length){
   const t=current[0],e=bodyEnvelopes[0];
   equal('correct transfer kind '+phase.name,t.kind,phase.expectedTransfer);
   equal('exact target binding '+phase.name,t.target_binding_id,binding.binding_id);
   equal('native wire and DB transfer ID '+phase.name,e.id,t.transfer_id);
   yes('native wire and DB payload hash '+phase.name,hashPair(e).includes(t.payload_hash));
   equal('native entries equal durable delivered item/revision list '+phase.name,e.entries.map(coveredKey),t.covered.map(coveredKey));
   equal('durable native acceptance '+phase.name,t.delivery_state,'accepted');
   yes('transfer positive through_seq '+phase.name,Number.isSafeInteger(t.through_seq)&&t.through_seq>0);
   yes('history respects default sixteen-thousand-byte handoff cap '+phase.name,e.bytes<=16000&&e.bytes<=256*1024-Buffer.byteLength(phase.prompt));
   equal('native omission number equals durable actual omitted count '+phase.name,e.omitted===null?0:Number(e.omitted),t.omissions.length);
   const coveredIds=new Set(t.covered.map(entryItemId));
   yes('all omitted items distinct and not in delivered entries '+phase.name,new Set(t.omissions.map(entryItemId)).size===t.omissions.length&&t.omissions.every(o=>!coveredIds.has(entryItemId(o))));
   yes('omission records retain exact source item revision '+phase.name,t.omissions.every(o=>Number.isSafeInteger(o.revision)&&o.revision>0&&typeof o.reason==='string'&&state.items.some(i=>i.item_id===entryItemId(o)&&i.revision===o.revision)));
   if(phase.name==='b1'){
    const originalTurns=state.turns.slice(0,3).map(row=>row.turn_id);
    const largeHistory=state.items.filter(i=>originalTurns.includes(i.turn_id)&&i.type==='assistant_message'&&i.text?.length>130*1024);
    equal('two large actual stored assistant histories',largeHistory.length,2);
    yes('first switch has a genuine over-budget omitted historical item',t.omissions.length>0&&largeHistory.some(i=>t.omissions.some(o=>entryItemId(o)===i.item_id)));
    yes('first switch delivered actual source user or assistant fact',t.covered.some(c=>state.items.some(i=>i.item_id===entryItemId(c)&&i.turn_id===state.turns[2].turn_id&&i.text?.includes(aFact))));
    for(const omitted of t.omissions)allOmissions.add(entryItemId(omitted));
    chosenOmission=largeHistory.find(i=>allOmissions.has(i.item_id));
   }
   if(phase.name==='a4'){
    const codexTurnIds=new Set(state.turns.slice(0,3).map(r=>r.turn_id));
    yes('delta excludes all prior Codex native history',t.covered.every(c=>!state.items.some(i=>i.item_id===entryItemId(c)&&codexTurnIds.has(i.turn_id))));
    yes('delta never auto-backfills original omitted rows',t.covered.every(c=>!allOmissions.has(entryItemId(c))));
    for(const i of [4,5]){
     const required=i===4?b2Fact:b3Fact;
     yes('delta includes the genuine new Claude source '+i,t.covered.some(c=>state.items.some(row=>row.item_id===entryItemId(c)&&row.turn_id===state.turns[i].turn_id&&row.text?.includes(required))));
    }
   }
   const label=t.kind==='full'?'已准备全量交接':'已准备增量交接';
   const summarySel=scope+' details.agent-notice > summary';
   await wait(()=>q((s,l)=>[...document.querySelectorAll(s)].some(e=>e.textContent.includes(l)),summarySel,label),'handoff UI marker '+phase.name);
   const summary=await q((s,l)=>[...document.querySelectorAll(s)].find(e=>e.textContent.includes(l)).textContent.trim(),summarySel,label);
   if(t.omissions.length>0){
    yes('UI reports actual omission count '+phase.name,summary.includes(String(t.omissions.length))&&/未交接/.test(summary));
   }
   report.stages.push({name:phase.name,turn,binding,transfer:{id:t.transfer_id,kind:t.kind,throughSeq:t.through_seq,bytes:e.bytes,omissions:t.omissions,covered:t.covered,hash:t.payload_hash,accepted:true},summary});
  }else{
   equal('no handoff after ordinary same-provider turn '+phase.name,await q(s=>[...document.querySelectorAll(s+' details.agent-notice > summary')].filter(e=>/已准备(?:全量|增量)交接/.test(e.textContent)).length,scope),0);
   report.stages.push({name:phase.name,turn,binding,transfer:null});
  }
  if(['a3','b1','b2','b3','a4'].includes(phase.name))await shot(String(phase.index+1).padStart(2,'0')+'-'+phase.name);
  console.log('PASS_STAGE',phase.name,'handoffs',state.transfers.length,'omissions',current[0]?.omissions.length??0);
  active=null;
 }
 const final=queryState();
 equal('exactly two durable accepted handoffs for seven real user turns',final.transfers.map(t=>[t.kind,t.delivery_state]),[['full','accepted'],['incremental','accepted']]);
 equal('two stable original native bindings',final.bindings.length,2);
 yes('individual provider native identities are different',originalBindings.get('codex').native_id!==originalBindings.get('claude').native_id);
 equal('only two real UI switches persisted',final.items.filter(i=>i.type==='provider_switch').map(i=>i.targetName),[actors.claude,actors.codex]);
 equal('no renderer exceptions',app.rendererErrors,[]);
 report.primaryPassed=true;
 try{await optionalHistoryRead();}
 catch(error){
  optionalFailure=String(error?.stack??error);report.historyRead={status:'failed',reason:optionalFailure,segments:readPlan?.receipts??[]};
  try{await shot('98-history-read-failure');}catch{}
 }
 beforeExit=true;
}catch(error){
 report.failure={phase:phaseName,error:String(error?.stack??error)}; 
 if(app)try{await shot('99-failure');report.domTail=await q(()=>document.body.innerText.slice(-8000));report.pickerRails=await q(()=>[...document.querySelectorAll('.agent-picker-rail button')].map(e=>({aria:e.getAttribute('aria-label'),title:e.title,disabled:e.disabled,pressed:e.getAttribute('aria-pressed')})));}catch{}
 if(task)try{const s=queryState();report.failureState={turns:s.turns,bindings:s.bindings,transfers:s.transfers.map(t=>({id:t.transfer_id,state:t.delivery_state,kind:t.kind,covered:t.covered.length,omitted:t.omissions.length,inputTurn:t.input_turn_id})),items:s.items.map(i=>({id:i.item_id,type:i.type,turn:i.turn_id,textBytes:Buffer.byteLength(i.text??''),tail:i.text?.slice(-200),status:i.terminal_state}))};}catch{}
}finally{
 active=null;
 if(app)try{await quit();}catch(error){report.cleanupError=String(error);}
 if(listening){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
 report.status=beforeExit&&report.exit?.code===0&&!report.exit.signal&&!report.cleanupError&&!report.transportError&&!optionalFailure&&report.rendererErrors?.length===0?'passed':report.primaryPassed?'primary-passed-history-or-cleanup-incomplete':'failed';
 report.finishedAt=new Date().toISOString();
 writeFileSync(join(root,'result.json'),JSON.stringify(report,null,2));
 console.log('HANDOFF_QA_RESULT',report.status,join(root,'result.json'),report.failure??'');
}
if(report.status!=='passed')process.exitCode=1;
