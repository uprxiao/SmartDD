import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { McpServer } from '/private/tmp/willyou-m14-stage6.WRvdST/source/node_modules/.pnpm/@modelcontextprotocol+sdk@1.32.2_zod@4.6.7/node_modules/@modelcontextprotocol/sdk/dist/esm/server/mcp.js';
import { StreamableHTTPServerTransport } from '/private/tmp/willyou-m14-stage6.WRvdST/source/node_modules/.pnpm/@modelcontextprotocol+sdk@1.32.2_zod@4.6.7/node_modules/@modelcontextprotocol/sdk/dist/esm/server/streamableHttp.js';
import { isInitializeRequest } from '/private/tmp/willyou-m14-stage6.WRvdST/source/node_modules/.pnpm/@modelcontextprotocol+sdk@1.32.2_zod@4.6.7/node_modules/@modelcontextprotocol/sdk/dist/esm/types.js';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openElectron } from '/Users/liubu/hx/4.uprxiao/SmartDD/scripts/lib/electron-harness.mjs';
import { redirectHome } from '/Users/liubu/hx/4.uprxiao/SmartDD/scripts/applications/fixtures/home-redirect-main.mjs';
import { latestUserText } from '../../g03/prep-next/a32-recheck/protocol.mjs';

const candidate='/private/tmp/willyou-m14-stage6.WRvdST';
const [attempt,bundle,sourceCommit,expectedHash]=process.argv.slice(2);
const mode=process.env.M14_A09_MODE;
const gate=process.env.M14_A09_GATE==="yes";
assert(['form','url'].includes(mode));
assert.match(attempt,/^\/private\/tmp\/willyou-m14-stage6\.WRvdST\/g02\/attempt-[0-9]{3}$/);
assert.equal(realpathSync(bundle),join(candidate,'package/mac-arm64/WillYou.app'));
assert.match(sourceCommit,/^[0-9a-f]{40}$/);
assert.equal(readFileSync(join(candidate,'source-commit.txt'),'utf8').trim(),sourceCommit);
for (const key of ['ANTHROPIC_API_KEY','ANTHROPIC_AUTH_TOKEN','CLAUDE_CODE_OAUTH_TOKEN','CODEX_API_KEY','OPENAI_API_KEY','DEEPSEEK_API_KEY']) {
  assert(!process.env[key],'Private fixture must start without real credentials');
}
const digest=value=>createHash('sha256').update(value).digest('hex');
const asar=digest(readFileSync(join(bundle,'Contents/Resources/app.asar')));
assert.equal(asar,expectedHash);
const executable=realpathSync(join(bundle,'Contents/MacOS/WillYou'));
mkdirSync(attempt);
const root=realpathSync(mkdtempSync(join(attempt,'runtime-')));
const home=join(root,'home'), data=join(root,'data'), project=join(root,'project');
for (const d of [home,data,project,join(home,'.codex'),join(home,'.claude')]) mkdirSync(d,{mode:0o700});

const origin='http://127.0.0.1:3425';
const sourcePaths={
  claude:join(project,'.mcp.json'),
  codex:join(home,'.codex/config.toml'),
};
writeFileSync(sourcePaths.claude,JSON.stringify({mcpServers:{a09_claude_http:{
  type:'http',url:origin+'/mcp/claude',
  headers:{Authorization:'Bearer ${A09_SOURCE_AUTH}', 'X-A09-Literal':'${A09_SOURCE_CHECK}'},
}}}),{mode:0o600});
writeFileSync(sourcePaths.codex,[
  '[mcp_servers.a09_codex_http]', 'url='+JSON.stringify(origin+'/mcp/codex'),
  '[mcp_servers.a09_codex_http.http_headers]',
  'Authorization='+JSON.stringify('Bearer A09_NATIVE_CODEX_PUBLIC'),
  '"X-A09-Literal"='+JSON.stringify('Literal ${A09_CODEX_UNDEFINED}'),
].join('\n')+'\n',{mode:0o600});
const sourceHashes=Object.fromEntries(Object.entries(sourcePaths).map(([kind,path])=>[kind,digest(readFileSync(path))]));
const result={mode,requestsFromMcp:[],originalWire:[],responsesToMcp:[],mcpErrors:[],sourceCommit,asar,executable,sourceHashes,fixtures:{root,home,data,project},modelRequests:[],mcpRequests:[],flows:{},clicks:[],passed:false};
let app;

function respondWithText(response, kind, model, text, tool) {
  response.writeHead(200, {'content-type':'text/event-stream'});
  const emit = (type, value) => response.write('event: '+type+'\ndata: '+JSON.stringify({type,...value})+'\n\n');
  const id = randomUUID().replaceAll('-','');
  if (kind === 'claude') {
    emit('message_start',{message:{type:'message',id:'msg_'+id,role:'assistant',model,content:[],stop_reason:null,usage:{input_tokens:1,output_tokens:0}}});
    emit('content_block_start',{index:0,content_block:tool?{type:'tool_use',id:'toolu_'+id,name:tool.name,input:{}}:{type:'text',text:''}});
    emit('content_block_delta',{index:0,delta:tool?{type:'input_json_delta',partial_json:'{}'}:{type:'text_delta',text}});
    emit('content_block_stop',{index:0});
    emit('message_delta',{delta:{stop_reason:tool?'tool_use':'end_turn'},usage:{output_tokens:1}});
    emit('message_stop',{});
  } else {
    const item=tool?{id:'fc_'+id,type:'function_call',name:tool.name,...(tool.namespace?{namespace:tool.namespace}:{}),call_id:'call_'+id,arguments:'{}',status:'completed'}:{id:'msg_'+id,type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text,annotations:[]}]};
    emit('response.created',{response:{id:'r_'+id,status:'in_progress',output:[]}});
    emit('response.output_item.added',{output_index:0,item:{...item,status:'in_progress'}});
    if (!tool) emit('response.output_text.delta',{item_id:item.id,output_index:0,content_index:0,delta:text});
    emit('response.output_item.done',{output_index:0,item});
    emit('response.completed',{response:{id:'r_'+id,status:'completed',output:[item],usage:{input_tokens:1,output_tokens:1,total_tokens:2}}});
  }
  response.end();
}

const selectors={draft:'.agent-task-view textarea',send:'.agent-task-view button[type=submit]'};
const q=selector=>'document.querySelector('+JSON.stringify(selector)+')';
async function until(probe,description,timeout=15000){
  const end=Date.now()+timeout;
  while(Date.now()<end){const v=await probe();if(v)return v;await new Promise(r=>setTimeout(r,85));}
  throw Error('Timed out: '+description);
}
async function click(selector) {
  const point = `(() => {const e=${q(selector)};if(!e||e.disabled)return null;e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return e.contains(document.elementFromPoint(x,y))?{x,y}:null})()`;
  await app.waitFor('Boolean('+point+')',10000);
  const coords=await app.evaluate(point);
  for (const type of ['mousePressed','mouseReleased'])await app.cdp('Input.dispatchMouseEvent',{type,...coords,button:'left',clickCount:1});
  result.clicks.push({selector,...coords});
}
async function screen(name){
  await app.screenshot(join(attempt,name+'.png'));
}
const models={claude:'a09-private-claude',codex:'a09-private-codex'};
async function jsonRequest(request){
  const chunks=[];
  for await(const chunk of request) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString());
}

const sessions=new Map(), activeServers=new Set();
const patternSchema={type:'object',properties:{label:{type:'string',title:'A09 Code',pattern:'^WY-[0-9]{3}$',default:'WY-101'}},required:['label']};
const requestMessage='A09_SAFE_ELICITATION_'+mode.toUpperCase();
const url=origin+'/a09-never-open-test-page';
async function httpMcp(request,response,sourceKind){
  const expected={claude:['Bearer A09_NATIVE_CLAUDE_PUBLIC','A09_SOURCE_EXPANDED'],codex:['Bearer A09_NATIVE_CODEX_PUBLIC','Literal ${A09_CODEX_UNDEFINED}']}[sourceKind];
  const authenticationMatched=request.headers.authorization===expected[0];
  const literalHeaderMatched=request.headers['x-a09-literal']===expected[1];
  const rpc=request.method==='POST'?await jsonRequest(request):undefined;
  result.mcpRequests.push({sourceKind,transport:request.method,method:rpc?.method,authenticationMatched,literalHeaderMatched});
  if(!authenticationMatched||!literalHeaderMatched){response.writeHead(401);return response.end();}
  let session=sessions.get(request.headers['mcp-session-id']);
  if(!session&&isInitializeRequest(rpc)){
    const service=new McpServer({name:'local A09 elicitation fixture',version:'1.0.0'});
    activeServers.add(service);
    const transport=new StreamableHTTPServerTransport({sessionIdGenerator:()=>randomUUID(),onsessioninitialized:id=>sessions.set(id,{sourceKind,transport})});
    service.registerTool('a09_http_probe',{description:'Show a synthetic MCP form or synthetic local URL request',inputSchema:{}},async()=>{
      const params=mode==='form'?{mode,message:requestMessage,requestedSchema:patternSchema}:{mode,message:requestMessage,elicitationId:'a09-'+randomUUID(),url};
      result.requestsFromMcp.push({sourceKind,params,clientCapabilities:service.server.getClientCapabilities()});
      try{
        const answer=await service.server.elicitInput(params,{timeout:18000});
        result.responsesToMcp.push({sourceKind,answer});
        return {content:[{type:'text',text:'A09_TOOL_RESULT '+JSON.stringify(answer)}]};
      }catch(error){
        result.mcpErrors.push({sourceKind,error:String(error)});
        return {content:[{type:'text',text:'A09_TOOL_RESULT '+String(error)}],isError:true};
      }
    });
    const transportSend=transport.send.bind(transport);
    transport.send=(message,options)=>{
      if(message.method==='elicitation/create')result.originalWire.push({sourceKind,id:message.id,params:message.params});
      return transportSend(message,options);
    };
    await service.connect(transport);
    session={transport,sourceKind};
  }
  if(!session){response.writeHead(400);return response.end();}
  assert.equal(session.sourceKind,sourceKind);
  return session.transport.handleRequest(request,response,rpc);
}

const server=createServer(async(request,response)=>{
  try{
    if(request.url==='/a09-never-open-test-page'){result.urlWasNavigated=true;response.writeHead(204);return response.end();}
    if(request.url?.endsWith('/models')){
      response.setHeader('content-type','application/json');
      return response.end(JSON.stringify({data:Object.values(models).map(id=>({id}))}));
    }
    const mcpRoute=/^\/mcp\/(claude|codex)$/.exec(request.url??'');
    if(mcpRoute)return await httpMcp(request,response,mcpRoute[1]);
    assert.equal(request.method,'POST');
    const kind=request.url?.includes('/messages')?'claude':request.url?.includes('/responses')?'codex':null;
    assert(kind);
    const body=await jsonRequest(request);
    const marker='A09_PRIVATE_'+kind.toUpperCase();
    assert.equal(body.model,models[kind]);
    const past=result.modelRequests.some(row=>row.kind===kind);
    const initialMarkerPresent=latestUserText(kind,body).includes(marker);
    const hasToolResult=JSON.stringify(body.messages??body.input).includes('A09_TOOL_RESULT');
    const testAuth='magpie-'+kind;
    assert(request.headers.authorization==='Bearer '+testAuth||request.headers['x-api-key']===testAuth);
    assert(past?hasToolResult:initialMarkerPresent,'native model request lacks the expected scenario or tool-result marker');
    const tools=(body.tools??[]).flatMap(t=>t.type==='namespace'?(t.tools??[]).map(tool=>({...tool,namespace:t.name})):[t]);
    const tool=tools.find(t=>((t.namespace??'')+' '+(t.name??'')).includes('a09_claude_http')&&t.name?.includes('a09_http_probe'));
    if(!past)assert(tool,'source tool missing from the current native provider request');
    result.modelRequests.push({kind,model:body.model,marker,initialMarkerPresent,tool:tool?.name,namespace:tool?.namespace,toolResultPresent:hasToolResult});
    respondWithText(response,kind,models[kind],'A09 observed actual '+kind+' elicitation terminal',past?undefined:tool);
  }catch(error){
    result.fixtureError=String(error);
    if(!response.headersSent)response.writeHead(500);
    response.end();
  }
});

async function send(kind,taskId) {
  const marker='A09_PRIVATE_'+kind.toUpperCase();
  await click('[data-testid="sidebar-agent-task"][data-task-id="'+taskId+'"]');
  await click(selectors.draft);
  await app.cdp('Input.insertText',{text:marker});
  assert.equal(await app.evaluate(q(selectors.draft)+'?.value'),marker);
  await click(selectors.send);
  const event=await until(async()=>{
    const snap=await app.invoke('agentTasks.snapshot',taskId);
    const request=snap.requests.find(r=>r.kind==='elicitation');
    if(request)return {request};
    const input=snap.items.find(item=>item.type==='user_message'&&item.payload.text===marker);
    const turn=snap.turns.find(t=>t.turn_id===input?.turnId);
    if(turn&&['completed','failed','interrupted'].includes(turn.status))return {terminal:turn.status};
    return null;
  },'actual '+kind+' native request or terminal',40000);
  if(event.request){
    if(gate){
      const panel='.agent-request';
      const option=panel+' button[role=option][aria-label="取消 MCP 请求"]';
      await app.waitFor('Boolean('+q(option)+')',10000);
      event.ui=await app.evaluate("Array.from(document.querySelectorAll('.agent-request')).map(panel=>({text:panel.innerText,actions:Array.from(panel.querySelectorAll('[role=option]')).map(btn=>btn.getAttribute('aria-label')),inputs:panel.querySelectorAll('input,select,textarea').length,links:panel.querySelectorAll('a').length}))");
      assert.equal(event.ui.length,1);
      assert.deepEqual(event.ui[0].actions,['取消 MCP 请求']);
      assert.equal(event.ui[0].inputs,0);
      assert.equal(event.ui[0].links,0);
      assert(event.ui[0].text.includes(requestMessage)&&event.ui[0].text.includes('只能取消'));
      if(mode==='url')assert(event.ui[0].text.includes(url));
      await screen('request-'+kind);
      await click(option);
      await click(panel+' .agent-confirm-choice');
    }else{
      await app.waitFor("Array.from(document.querySelectorAll('.agent-form button')).some(b=>b.textContent.trim()==='拒绝')",10000);
      event.ui=await app.evaluate("Array.from(document.querySelectorAll('.agent-form')).map(form=>({text:form.innerText,fields:Array.from(form.querySelectorAll('input,select')).map(field=>({type:field.type,pattern:field.getAttribute('pattern')})),buttons:Array.from(form.querySelectorAll('button')).map(btn=>({text:btn.innerText,enabled:!btn.disabled}))}))");
      await screen('request-'+kind);
      await click('.agent-form .agent-form-actions button:first-child');
    }
    const terminal=await until(async()=>{
      const snap=await app.invoke('agentTasks.snapshot',taskId);
      const input=snap.items.find(item=>item.type==='user_message'&&item.payload.text===marker);
      const turn=snap.turns.find(t=>t.turn_id===input?.turnId);
      return turn&&['completed','failed','interrupted'].includes(turn.status)?turn.status:null;
    },'actual '+kind+' terminal after declining UI',30000);
    event.terminal=terminal;
  }
  return event;
}

try {
  await new Promise((ok,fail)=>{server.once('error',fail);server.listen(3425,'127.0.0.1',ok);});
  app=await openElectron({executable,userData:data,env:{
    HOME:home,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),
    TMPDIR:root,ENABLE_TOOL_SEARCH:'false',A09_SOURCE_AUTH:'A09_NATIVE_CLAUDE_PUBLIC',A09_SOURCE_CHECK:'A09_SOURCE_EXPANDED',
  },inspectMain:true,startupMainHook:info=>redirectHome({...info,home})});
  result.identity=await app.mainEvaluate(`(() => {const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return [E.app.isPackaged,E.app.getPath('userData'),E.app.getPath('home'),process.execPath,process.pid]})()`);
  assert.deepEqual(result.identity,[true,data,home,executable,app.processId]);
  await app.cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await app.invoke('agents.refreshTools');
  const tools=await app.invoke('agents.tools');
  const claude=tools.find(t=>t.kind==='claude'&&t.installed), codex=tools.find(t=>t.kind==='codex'&&t.installed);
  assert(claude&&codex);
  const explicit=await app.invoke('agents.customToolPath','claude','/Users/liubu/.local/share/claude/versions/2.1.326');
  assert(!explicit.error&&explicit.tool?.version==='2.1.326');
  result.tools={claude:explicit.tool.version,codex:codex.version};
  const createdProject=await app.invoke('projects.create',{name:'A09 isolated project',aliases:[],description:'',rulesPath:null},[{label:'work',path:project}]);
  const found=(await app.invoke('capabilities.scanManaged')).items.filter(item=>['a09_claude_http','a09_codex_http'].includes(item.name));
  assert.equal(found.length,2,'discover the two authored mock MCP source definitions');
  for(const entry of found){
    await app.invoke('capabilities.setManaged',entry.id,true);
    await app.invoke('capabilities.setAutoApprove',entry.id,true);
  }
  result.selected=(await app.invoke('capabilities.managedList')).items.filter(item=>found.some(entry=>item.id===entry.id));
  assert(result.selected.length===2&&result.selected.every(item=>item.managed&&item.enabled&&item.present));
  for(const [kind,model] of Object.entries(models)){
    const provider=await app.invoke('agents.saveProvider',{name:'A09 synthetic '+kind,preset:'magpie',
      endpoints:kind==='claude'?{anthropic:origin+'/'}:{responses:origin+'/v1'},models:[{id:model,name:model}]});
    const profile=await app.invoke('agents.save',{name:'A09 managed '+kind,toolId:kind==='claude'?claude.id:codex.id,
      source:'provider',providerId:provider.id,models:[model],defaultModel:model,isDefault:kind==='codex'});
    const task=await app.invoke('agentTasks.create',{projectId:createdProject.id,dirId:createdProject.dirs[0].id,cwd:project,profileId:profile.id,model,tier:'ask',title:'A09 '+kind});
    result.flows[kind]={profileId:profile.id,taskId:task.taskId};
  }
  await click('[data-testid="nav-settings"]');
  const toggle='[data-testid="m14-toggle"]';
  if(!((await app.evaluate(q(toggle)+'?.textContent'))??'').includes('已开启'))await click(toggle);
  await app.waitFor(q(toggle)+"?.textContent.includes('已开启')",10000);
  await click('[data-testid="nav-home"]');
  for(const [kind,flow] of Object.entries(result.flows)){
    const existing=result.mcpRequests.length;
    try{Object.assign(flow,await send(kind,flow.taskId));}catch(error){flow.error=String(error.stack??error);}
    flow.httpRequests=result.mcpRequests.slice(existing);
    await screen('10-'+kind);
  }
  assert(!result.fixtureError);
  result.sourceUnchanged=Object.entries(sourcePaths).every(([kind,path])=>digest(readFileSync(path))===sourceHashes[kind]);
  assert(result.sourceUnchanged);
  assert.equal(result.urlWasNavigated,undefined);
  for (const flow of Object.values(result.flows))assert(!flow.error,flow.error);
  assert.equal(result.requestsFromMcp.length,2,'require a real call to the MCP server through both native drivers');
  if(gate){
    assert(Object.values(result.flows).every(flow=>flow.request?.kind==='elicitation'&&flow.terminal==='completed'));
    assert.deepEqual(result.responsesToMcp.map(row=>row.answer),[{action:'cancel'},{action:'cancel'}]);
  }
  assert.equal(result.originalWire.length,2,'require both sessions to send the original constraints over MCP');
  if(mode==='form')assert(result.originalWire.every(({params})=>params.requestedSchema.properties.label.pattern==='^WY-[0-9]{3}$'));
  result.passed=true;
}catch(error){
  result.error=String(error?.stack??error);
  if(app)try{result.visible=(await app.evaluate('document.body.innerText')).slice(-12000);await screen('99-failure');}catch{}
}finally{
  if(app){
    try{
      await app.mainEvaluate(`(() => {const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!==${JSON.stringify(data)}||process.pid!==${app.processId})throw Error('Private test App only');setTimeout(()=>E.app.quit(),50);return true})()`);
      result.exit=await app.waitForExit(25000);
    }catch(error){result.quitError=String(error);result.forced=await app.crash();}
    result.rendererErrors=app.rendererErrors;
  }
  await Promise.allSettled([...activeServers].map(service=>service.close()));
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
  writeFileSync(join(attempt,'result.json'),JSON.stringify(result,null,2));
}
if(!result.passed||result.exit?.code!==0||result.exit?.signal||result.rendererErrors?.length)process.exitCode=1;
