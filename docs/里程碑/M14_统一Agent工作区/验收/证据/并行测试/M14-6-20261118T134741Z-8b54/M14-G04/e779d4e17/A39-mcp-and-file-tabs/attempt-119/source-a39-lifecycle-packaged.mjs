import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash,randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { openElectron, pause } from './helpers/scripts/lib/electron-harness.mjs';
import { redirectHome } from './helpers/scripts/applications/fixtures/home-redirect-main.mjs';

const [out, scenarioId, expectedSha] = process.argv.slice(2);
const repo=process.cwd();
const observerPath=realpathSync(join(repo,'scripts/lib/file-method-observer.mjs'));
const {installFileMethodObserver,observeFileMethods,restoreFileMethodObserver}=await import(pathToFileURL(observerPath).href);
const {nativeTool,nativeMarker,viewerMarker,seedPrivateClaudeStdio,viewerConfiguration,
  viewerRefFromObservedOpen,readSameViewer,oldViewerRejected}=await import('./a39-prep/scope-fixtures.mjs');
assert.match(out,/^\/private\/tmp\/willyou-m14-stage6\.[A-Za-z0-9]{6}\/g04\/attempt-\d{3}$/);
const executable = process.env.M14_ACCEPTANCE_APP;
const packageRoot=out.slice(0,out.indexOf('/g04/'));
assert.equal(executable,join(packageRoot,'package/mac-arm64/WillYou.app/Contents/MacOS/WillYou'));
assert.equal(executable,realpathSync(executable));
const asar=createHash('sha256').update(readFileSync(join(dirname(executable),'../Resources/app.asar'))).digest('hex');
assert.equal(asar,expectedSha);
assert.match(process.env.M14_ACCEPTANCE_COMMIT,/^[a-f0-9]{40}$/);
assert(existsSync(executable), 'Package executable missing');
mkdirSync(out);
const driverFiles=['a39-lifecycle-packaged.mjs','a39-prep/scope-fixtures.mjs','a39-prep/native-agent-stdio.mjs'];
for (const name of driverFiles) copyFileSync(new URL(name, import.meta.url), join(out, 'source-' + name.replaceAll('/','-')));
const driverHashes = Object.fromEntries(driverFiles.map(name => [name,
  createHash('sha256').update(readFileSync(join(out, 'source-' + name.replaceAll('/','-')))).digest('hex')]));
const root = realpathSync(mkdtempSync(join(out, 'runtime-')));
const home = join(root, 'home');
const userData = join(root, 'data');
for (const dir of [home, userData]) mkdirSync(dir);
const env = { npm_config_cache: join(root, 'npm-cache'), npm_config_offline:'true', npm_config_audit:'false',
  npm_config_fund:'false', npm_config_update_notifier:'false', HOME: home, CODEX_HOME: join(home, '.codex'), CLAUDE_CONFIG_DIR: join(home, '.claude'),
  XDG_CONFIG_HOME: join(home, '.config'), XDG_DATA_HOME: join(home, '.local/share'), XDG_CACHE_HOME: join(home, '.cache'),
  GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };
assert.equal(scenarioId,'git','A39 uses an isolated Git project fixture');
const repository=scenarioId;
const gate=()=>{
  let release;
  const promise=new Promise(resolve=>{release=resolve;});
  assert.equal(typeof release,'function');
  return {release:()=>{ if(release)release(undefined); },promise};
};
for (const key of ['ANTHROPIC_API_KEY','ANTHROPIC_AUTH_TOKEN','CLAUDE_CODE_OAUTH_TOKEN','CODEX_API_KEY','OPENAI_API_KEY','DEEPSEEK_API_KEY'])
  assert(!process.env[key],'Test instance cannot use external model credentials: '+key);
const hookResult={};
const result={caseId:'M14-A39',scope:'Real packed background CDP, real Claude and four MCP functions via local inferencing and stdio',bootstrap:hookResult,
  scenarioId,sourceCommit:process.env.M14_ACCEPTANCE_COMMIT,asar,executable,driverHashes,observations:[],actions:[],requests:[],revision:[],nativeReceipts:[],
  status:'failed',port:3425};
function writeEvents(res, kind, model, answer, call) {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  const event = (type, value) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...value })}\n\n`);
  if (kind === 'claude') {
    event('message_start', { message: { id: 'm' + randomUUID(), type: 'message', role: 'assistant', model,
      content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 0 } } });
    event('content_block_start', { index: 0, content_block: call
      ? { type: 'tool_use', id: call.id, name: call.tool.name, input: {} }
      : { type: 'text', text: '' } });
    event('content_block_delta', { index: 0, delta: call
      ? { type: 'input_json_delta', partial_json: JSON.stringify(call.args) }
      : { type: 'text_delta', text: answer } });
    event('content_block_stop', { index: 0 });
    event('message_delta', { delta: { stop_reason: call ? 'tool_use' : 'end_turn' }, usage: { output_tokens: 1 } });
    event('message_stop', {});
  }
  res.end();
}
let app,profileIds,fileObserver=false,transportObserver=false;
const warm='M14_A39_NATIVE_WARM';
const firstPrompt='M14_A39_SCOPE_TURN_ONE';
const secondPrompt='M14_A39_SCOPE_TURN_TWO';
const a39File='proof.a39.txt';
const turned=[
  {marker:firstPrompt, sequence:[nativeTool,'smartdd_mail_draft_list_v2','wy_targets'],receipts:[]},
  {marker:secondPrompt,sequence:['smartdd_mail_draft_list_v2','wy_targets','smartdd_mail_draft_list_v2','wy_targets'],receipts:[]},
];
const afterDocClose=gate();
const heldBeforeStop=gate();
let aborting=false;
const server=createServer(async(req,res)=>{
  try {
    if(req.url?.endsWith('/models')){
      res.writeHead(200,{'content-type':'application/json'});
      res.end(JSON.stringify({data:[{id:'fixture-parent'}]}));
      return;
    }
    if(req.method!=='POST'||!req.url?.includes('messages')){res.writeHead(404);res.end();return;}
    const chunks=[];
    for await(const bytes of req)chunks.push(bytes);
    const payload=JSON.parse(Buffer.concat(chunks).toString());
    const input=JSON.stringify(payload.messages);
    const turn=turned.findLast(entry=>input.includes(entry.marker));
    const tools=payload.tools??[];
    result.requests.push({at:new Date().toISOString(),model:payload.model,marker:turn?.marker??warm,tools:tools.map(t=>t.name)});
    if(!turn){
      assert(input.includes(warm),'Unexpected source in only local Claude fixture');
      writeEvents(res,'claude',payload.model,warm+'_DONE\n\n[A39 文件资源](./'+a39File+')');
      return;
    }
    if(aborting)return res.end();
    if(turn.call){
      const response=extractReceipt(payload.messages,turn.call.id);
      assert.equal(response.isError,false,response.text);
      if(turn.call.name===nativeTool)assert.match(response.text,new RegExp(nativeMarker));
      if(turn.call.name==='smartdd_mail_draft_list_v2'){
        const data=JSON.parse(response.text);
        assert.equal(data.capabilityId,'mail.draft.list');
        assert.equal(data.operation?.origin,'mcp');
        assert.equal(data.operation?.effectState,'read-only');
      }
      if(turn.call.name==='wy_targets'){
        const data=JSON.parse(response.text);
        assert(Array.isArray(data.targets));
      }
      turn.receipts.push({name:turn.call.name,id:turn.call.id,...response,at:new Date().toISOString()});
      turn.call=null;
    }
    if(turn===turned[0]&&turn.receipts.length===3){
      turn.gated=true;
      await heldBeforeStop.promise;
      if(res.destroyed||aborting)return res.end();
      writeEvents(res,'claude',payload.model,firstPrompt+'_DONE');
      return;
    }
    if(turn===turned[1]&&turn.receipts.length===2){
      turn.gated=true;
      await afterDocClose.promise;
      if(res.destroyed||aborting)return res.end();
    }
    const next=turn.sequence[turn.receipts.length];
    if(next){
      const matched=tools.filter(tool=>tool.name===next||tool.name?.endsWith('__'+next));
      assert.equal(matched.length,1,'Actual model tools missing one '+next);
      const id='toolu_'+randomUUID();
      turn.call={name:next,id};
      writeEvents(res,'claude',payload.model,null,{id,tool:matched[0],args:{}});
      return;
    }
    writeEvents(res,'claude',payload.model,secondPrompt+'_DONE');
  }catch(error){
    result.serverError=String(error.stack??error);
    if(!res.headersSent)res.writeHead(500);
    res.end();
  }
});
function extractReceipt(messages,id){
  const matches=(messages??[]).flatMap(m=>Array.isArray(m.content)?m.content:[])
    .filter(block=>block.type==='tool_result'&&block.tool_use_id===id);
  assert.equal(matches.length,1);
  const [block]=matches;
  const text=typeof block.content==='string'?block.content:block.content?.filter(x=>x.type==='text').map(x=>x.text).join('\n');
  assert.equal(typeof text,'string');
  return {isError:block.is_error===true,text};
}

async function observeViewerTransport(provider) {
  await app.mainEvaluate(`(() => {
    const app=process.getBuiltinModule('module').createRequire(process.execPath)('electron').app;
    if(app.getPath('userData')!==${JSON.stringify(userData)}||process.pid!==${app.processId})throw Error('Wrong isolated App');
    const cp=process.getBuiltinModule('child_process'),original=cp.spawn,rows=[];
    const replacement=function(command,args,...rest){
      const child=original.call(this,command,args,...rest);
      if(Array.isArray(args)&&args.includes(${JSON.stringify(provider)})){
        const row={pid:child.pid,at:Date.now(),command};
        rows.push(row);
        child.once('spawn',()=>{row.spawned=true;row.pid=child.pid;});
        child.once('exit',(code,signal)=>{row.exit={at:Date.now(),code,signal};});
        child.once('error',error=>{row.error=String(error);});
      }
      return child;
    };
    cp.spawn=replacement;
    globalThis.__a39ViewerTransport={rows,restore:()=>{if(cp.spawn===replacement)cp.spawn=original;return cp.spawn===original;}};
    return true;
  })()`);
}
const viewerProcesses=()=>app.mainEvaluate('globalThis.__a39ViewerTransport.rows');
const nativeToolLog=path=>existsSync(path)?readFileSync(path,'utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line)):[];
function alive(pid){
  if(!pid)return false;
  try{process.kill(pid,0);return true;}
  catch(error){if(error.code==='ESRCH')return false;throw error;}
}
const windowOwner=()=>app.mainEvaluate(`(() => {
  const e=process.getBuiltinModule('module').createRequire(process.execPath)('electron');
  if(e.app.getPath('userData')!==${JSON.stringify(userData)}||process.pid!==${app.processId})throw Error('Wrong isolated App');
  const visible=e.BrowserWindow.getAllWindows().filter(w=>!w.isDestroyed()&&w.webContents.getURL().includes('/renderer/index.html'));
  if(visible.length!==1)throw Error('Expected one bound product main window');
  const contents=visible[0].webContents,frame=contents.mainFrame;
  return {windowId:visible[0].id,webContentsId:contents.id,processId:frame.processId,routingId:frame.routingId,url:contents.getURL()};
})()`);

function documentCloseGeometry(selector){
  return app.evaluate(`(() => {
    const bounds=element=>{
      if(!element)return null;
      const {x,y,width,height,right,bottom}=element.getBoundingClientRect(), css=getComputedStyle(element);
      return {tag:element.tagName,className:element.getAttribute('class'),label:element.getAttribute('aria-label'),
        role:element.getAttribute('role'),x,y,right,bottom,width,height,
        display:css.display,visibility:css.visibility,opacity:css.opacity,pointerEvents:css.pointerEvents,
        marginTop:css.marginTop,overflows:[css.overflowX,css.overflowY],
        hovered:element.matches(':hover'),m9TitleOffset:css.getPropertyValue('--m9-title-offset').trim()};
    };
    const probe=element=>{
      if(!element)return null;
      const rect=bounds(element),x=rect.x+rect.width/2,y=rect.y+rect.height/2;
      const atCenter=document.elementFromPoint(x,y);
      return {rect,center:{x,y},hit:element.contains(atCenter),hitTarget:bounds(atCenter)};
    };
    return Array.from(document.querySelectorAll(${JSON.stringify(selector)}),element=>{
      const button=probe(element),label=probe(element.closest('.fw-tab')?.querySelector('button[role=tab]'));
      const outer=bounds(element.closest('.agent-right-panel'));
      const clip=bounds(element.closest('.agent-panel-body'));
      const workspace=bounds(element.closest('.file-workspace'));
      const tabBar=bounds(element.closest('.fw-tabs'));
      const scope=bounds(element.closest('.workspace'));
      return {button,label,outer,clip,workspace,tabBar,scope,
        viewport:{width:window.innerWidth,height:window.innerHeight},
        closeFullyAboveClip:!!clip&&button.rect.bottom<=clip.y,
        tabBarFullyAboveClip:!!clip&&!!tabBar&&tabBar.bottom<=clip.y};
    });
  })()`);
}

async function probeCloseHover(selector,before){
  const [unique]=before;
  if(before.length!==1)return {sent:false,reason:'expected one actual document-close control'};
  if(!unique.label?.hit)return {sent:false,reason:'actual file tab label center is clipped or occluded'};
  const {x,y}=unique.label.center;
  await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});
  const after=await documentCloseGeometry(selector);
  return {sent:true,point:{x,y},actualFileTabHovered:after.length===1&&after[0].label?.rect.hovered,after};
}
const snapshot = taskId => app.invoke('agentTasks.snapshot', taskId);
const relations = taskId => app.invoke('agentTasks.relations', taskId);
const answerPresent = (snap, answer) => snap.items.some(i => i.type === 'assistant_message' && i.payload.text?.includes(answer));
async function until(fn, label, timeout = 26000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (result.serverError) throw Error(result.serverError);
    const value=await fn();
    if (value) return value;
    await pause(100);
  }
  throw Error('Timed out: ' + label);
}
const selectorExpr = selector => `document.querySelector(${JSON.stringify(selector)})`;
async function click(selector, text = null, button = 'left') {
  const query = text ? `[...document.querySelectorAll(${JSON.stringify(selector)})].filter(item => item.innerText.includes(${JSON.stringify(text)}))`
    : `[...document.querySelectorAll(${JSON.stringify(selector)})]`;
  const point = await app.evaluate(`(() => {
    const nodes = ${query};
    const node = nodes.length === 1 && nodes[0];
    if (!node || node.disabled) return null;
    node.scrollIntoView({block:'nearest',inline:'nearest'});
    const rect=node.getBoundingClientRect(), x=rect.x+rect.width/2, y=rect.y+rect.height/2;
    return rect.width&&rect.height&&node.contains(document.elementFromPoint(x,y))?{x,y}:null;
  })()`);
  assert(point, 'Expected visible unique control: ' + selector + ' ' + (text ?? ''));
  for (const type of ['mousePressed', 'mouseReleased']) {
    await app.cdp('Input.dispatchMouseEvent', { type, ...point, button, clickCount: 1 });
  }
  result.actions.push({ selector, text, button, ...point });
}
const viewTitle = title => `document.querySelector('.agent-task-head h1')?.textContent === ${JSON.stringify(title)}`;
async function send(text) {
  await click('.agent-task-view textarea');
  await app.cdp('Input.insertText', {text});
  await click('.agent-task-view button[type="submit"]');
}
let phase = 'prepare isolated project';
try {
  const cwd = join(root, 'project');
  const vcs = (executable, args) => execFileSync(executable, args, {
    env: { ...process.env, ...env }, encoding:'utf8', stdio:['ignore','pipe','pipe'], timeout:10000,
  }).trim();

  mkdirSync(cwd);
  vcs('git',['-C',cwd,'init','-qb','main']);
  writeFileSync(join(cwd,a39File),viewerMarker,{mode:0o600});
  vcs('git',['-C',cwd,'add','--',a39File]);
  vcs('git',['-C',cwd,'-c','user.name=A39 synthetic','-c','user.email=fixture@example.invalid','-c','commit.gpgsign=false','commit','-qm','Seed only local MCP viewer test file']);
  result.fixture={cwd,repository,file:a39File};
  function dbRows(sql,...values){
    const db=join(userData,'SmartDD.db');
    assert.equal(realpathSync(dirname(db)),userData);
    const worker='from pathlib import Path; import json, sqlite3, sys; db=sqlite3.connect(Path(sys.argv[1]).as_uri()+"?mode=ro", uri=True); db.row_factory=sqlite3.Row; print(json.dumps([dict(row) for row in db.execute(sys.argv[2],sys.argv[3:])]))';
    return JSON.parse(execFileSync('/usr/bin/python3',['-c',worker,db,sql,...values],{encoding:'utf8',timeout:5000}));
  }
  env.ENABLE_TOOL_SEARCH = 'false';
  phase = 'native packaged startup';
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(Number(result.port),'127.0.0.1',()=>resolve(undefined)); });
  app = await openElectron({ executable, userData, env, inspectMain: true, startupMainHook: async info => {
    Object.assign(hookResult,await redirectHome({ ...info,home }));
    assert.equal(hookResult.workerInspectorFlagRemoved,true);
  } });
  result.pid = app.processId;
  const appIdentity = await app.mainEvaluate(`(() => {
    const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
    return [E.app.isPackaged,E.app.getPath('userData'),E.app.getPath('home'),process.env.HOME,process.execPath,process.pid];
  })()`);
  assert.deepEqual(appIdentity, [true, userData, home, home, executable, app.processId]);
  result.identity = appIdentity;
  await app.cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await app.invoke('agents.refreshTools');
  const claudeExecutable = process.env.M14_SMOKE_CLAUDE;
  if (claudeExecutable) {
    assert.match(claudeExecutable,/\/versions\/2\.1\.326$/);
    const custom = await app.invoke('agents.customToolPath', 'claude', claudeExecutable);
    assert(custom.tool?.installed && custom.tool.version === '2.1.326');
    assert.equal(custom.tool.customPath, claudeExecutable);
    result.explicitClaude = {version: custom.tool.version, path: claudeExecutable};
  }
  const tools = await app.invoke('agents.tools');
  result.nativeTools = tools.filter(t => ['codex', 'claude'].includes(t.kind) && t.installed)
    .map(t => ({ kind: t.kind, version: t.version }));
  const models = ['fixture-parent'];
  const provider = await app.invoke('agents.saveProvider', { name: 'Synthetic loopback fixture', preset: 'magpie',
    endpoints: { responses: 'http://127.0.0.1:3425/v1', anthropic: 'http://127.0.0.1:3425/' },
    models: models.map(id => ({ id, name: id })) });
  const profiles = {};
  for (const kind of ['claude']) {
    const tool = tools.find(t => t.kind === kind && t.installed);
    assert(tool, kind + ' CLI installed');
    profiles[kind] = await app.invoke('agents.save', { name: 'Fixture ' + kind, toolId: tool.id, source: 'provider',
      providerId: provider.id, models, defaultModel: 'fixture-parent', isDefault:kind==='claude' });
  }
  profileIds = Object.fromEntries(Object.entries(profiles).map(([kind, profile]) => [kind, profile.id]));
  phase = 'fixture project and parent creation';
  const project = await app.invoke('projects.create', { name:'M14 A39 lifecycle isolated', aliases: [], description: '', rulesPath: null },
    [{ label: 'work', path: cwd }]);
  const title='A39 local MCP lifecycle';
  const task = await app.invoke('agentTasks.create', { projectId: project.id, dirId: project.dirs[0].id, cwd,
    title, profileId:profileIds.claude, model:'fixture-parent',tier:'full' });
  await app.evaluate("localStorage.setItem('willyou-m14-agent-workspace','true');location.reload();true");
  const row = `[data-testid="sidebar-agent-task"][data-task-id="${task.taskId}"]`;
  await app.waitFor(`Boolean(${selectorExpr(row)})`, 20000, { navigation: true });
  await click(row);
  phase='register independent file viewer from real file menu';
  const providerPath=realpathSync(join(repo,'src/main/core/files/mcp/fixtures/provider.mjs'));
  const modelFixture=realpathSync(new URL('./a39-prep/native-agent-stdio.mjs',import.meta.url).pathname);
  const modules=realpathSync(join(repo,'node_modules'));
  const node=realpathSync(process.execPath);
  result.fixtureMaterials={providerPath,modules,modelFixture,
    hashes:Object.fromEntries([providerPath,modelFixture,observerPath].map(path=>[path,createHash('sha256').update(readFileSync(path)).digest('hex')]))};
  const nativeLog=join(root,'a39-native-stdio.jsonl');
  result.nativeConfig=seedPrivateClaudeStdio({userData,profileId:profileIds.claude,node,fixture:modelFixture,log:nativeLog});
  // Candidate uses its real staged project file and user-scope profile, never the user's home.
  await installFileMethodObserver(app,['openViewer','readViewer','viewerStatus','closeViewer','closeDocument']);
  fileObserver=true;
  await observeViewerTransport(providerPath);
  transportObserver=true;
  await send(warm);
  await until(async()=>answerPresent(await snapshot(task.taskId),warm+'_DONE'),'actual original native Claude opened real file link');
  const resolverLink='.agent-assistant:not(.streaming) .agent-md a[data-agent-link]';
  await app.waitFor(`Boolean(${selectorExpr(resolverLink)})`,10000);
  await click(resolverLink,'A39 文件资源');
  await app.waitFor("Boolean(document.querySelector('[aria-label=文件菜单]'))",15000);
  await click('[aria-label="文件菜单"]');
  await app.waitFor("Boolean(document.querySelector('[role=menu]'))",10000);
  await click('[role=menuitem]','管理扩展文件查看器…');
  const settings='[aria-label="文件查看器适配清单"]';
  await app.waitFor(`Boolean(${selectorExpr(settings)})`,10000);
  await click(settings);
  await app.cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA',modifiers:4,commands:['selectAll']});
  await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',modifiers:4});
  const config=viewerConfiguration({node,provider:providerPath,modules});
  const expectedConfig=JSON.stringify(config,null,2);
  await app.cdp('Input.insertText',{text:expectedConfig});
  assert.equal(await app.evaluate(`${selectorExpr(settings)}.value`),expectedConfig);
  await click('[role=dialog] button','保存登记');
  await app.waitFor("!document.querySelector('[role=dialog]')",10000);
  assert.deepEqual(await app.invoke('files.viewerConfiguration'),config);
  const usedViewerIds=new Set();
  async function currentViewer(){
    const open=await until(async()=>{
      const rows=await observeFileMethods(app);
      return rows.findLast(row=>row.method==='openViewer'&&row.delivered&&!usedViewerIds.has(row.output.id));
    },'actual file component started independent native stdio viewer');
    const viewer=viewerRefFromObservedOpen(open);
    usedViewerIds.add(viewer.id);
    await app.waitFor(`document.querySelector('.fw-content pre')?.textContent?.includes(${JSON.stringify(viewerMarker)})||
      Array.from(document.querySelectorAll('.fw-workspace pre')).some(el=>el.textContent===${JSON.stringify(viewerMarker)})`,12000);
    const provider=await until(async()=>{
      const processes=await viewerProcesses();
      return processes.findLast(x=>x.spawned&&!x.exit&&alive(x.pid));
    },'pass-through process observer sees own stdio viewer native PID');
    return {viewer,documentRef:open.args[0].ref,provider,owner:await windowOwner(),firstRead:await readSameViewer(app,viewer)};
  }
  const firstViewer=await currentViewer();
  result.firstViewer=firstViewer;
  function currentProcesses(runId){
    return {
      run:dbRows('SELECT run_id,pid,state,generation,revocation_state,process_started_at,ended_at FROM capability_runs WHERE run_id=?',runId)[0],
      channels:dbRows('SELECT kind,pid,state,process_started_at,ended_at FROM capability_run_processes WHERE run_id=? ORDER BY kind',runId),
    };
  }
  function businessReads(runId,receipts){
    return receipts.filter(receipt=>receipt.name==='smartdd_mail_draft_list_v2').map(receipt=>{
      const operationId=JSON.parse(receipt.text).operation?.id;
      const rows=dbRows('SELECT run_id,operation_id,tool_name,state,effect_state FROM application_invocations WHERE operation_id=?',operationId);
      assert.equal(rows.length,1);
      assert.deepEqual(rows[0],{run_id:runId,operation_id:operationId,tool_name:'smartdd_mail_draft_list_v2',state:'succeeded',effect_state:'read-only'});
      return rows[0];
    });
  }
  async function nativeActive(label){
    return until(async()=>{
      const state=await snapshot(task.taskId);
      if(!state.run?.runId||!state.run.busy)return false;
      const resources=currentProcesses(state.run.runId);
      const bridges=resources.channels.filter(row=>row.kind==='bridge'&&row.pid&&!row.ended_at&&alive(row.pid));
      if(bridges.length!==1||!resources.run?.pid||!alive(resources.run.pid))return false;
      return {runId:state.run.runId,state:state.status,resources};
    },label);
  }
  phase='real Agent-native, business, delegate and viewer MCP all coexist';
  await send(firstPrompt);
  await until(()=>turned[0].gated&&turned[0].receipts.length===3,'exact native Agent, business and delegation receipts');
  const owner=await nativeActive('actual owner and single shared bridge are both active');
  const providerLog=nativeToolLog(nativeLog);
  const originalNative=providerLog.findLast(row=>row.event==='request'&&row.method==='tools/call'&&alive(row.pid));
  assert(originalNative,'Native Agent MCP fixture not actually alive');
  assert(alive(firstViewer.provider.pid));
  assert.deepEqual(turned[0].receipts.map(row=>row.name),turned[0].sequence);
  result.coexistence={...owner,viewer:firstViewer,agentMcp:originalNative,toolReceipts:turned[0].receipts,actualBusinessRows:businessReads(owner.runId,turned[0].receipts)};
  await app.screenshot(join(out,'01-four-live-scopes.png'));

  phase='real Stop ends old run and its MCP channels without remounting viewer';
  const stop='.agent-composer button.agent-stop-run[title="停止本轮"]';
  await app.waitFor(`Boolean(${selectorExpr(stop)})`,12000);
  await click(stop);
  const stopped=await until(async()=>{
    const current=await snapshot(task.taskId);
    const old=currentProcesses(owner.runId);
    if(current.status!=='stopped'||old.run?.state!=='stopped'||old.run?.revocation_state!=='revoked')return false;
    if(old.channels.some(row=>row.pid&&(!row.ended_at||alive(row.pid)))||alive(originalNative.pid)||alive(old.run.pid))return false;
    return old;
  },'actual Stop closes old original native owner and its independent and shared MCP stdio',35000);
  heldBeforeStop.release();
  const afterStopProcesses=await viewerProcesses();
  assert.deepEqual(afterStopProcesses,[firstViewer.provider]);
  assert(alive(firstViewer.provider.pid));
  const stopRows=await observeFileMethods(app);
  assert(!stopRows.some(row=>row.method==='closeViewer'&&row.args[0]===firstViewer.viewer.id));
  assert.equal(stopRows.filter(row=>row.method==='openViewer'&&row.delivered).length,1);
  assert.deepEqual(await windowOwner(),firstViewer.owner);
  result.afterStop={stopped,originalAgentMcpEnded:!alive(originalNative.pid),viewer:await readSameViewer(app,firstViewer.viewer),transport:afterStopProcesses};
  await app.screenshot(join(out,'02-same-viewer-after-agent-stop.png'));

  phase='true document close ends only current viewer while successor still uses protected MCP';
  await send(secondPrompt);
  await until(()=>turned[1].gated&&turned[1].receipts.length===2,'successor business and delegation available before viewer close');
  const successor=await nativeActive('real successor native process is active');
  assert.notEqual(successor.runId,owner.runId);
  const closeDoc='[aria-label="关闭 '+a39File+'"]';
  result.successorBeforeDocumentClose={owner:successor,toolReceipts:turned[1].receipts.slice()};
  await app.waitFor(`Boolean(${selectorExpr(closeDoc)})`,12000);
  result.documentCloseGeometry=await documentCloseGeometry(closeDoc);
  result.documentCloseHover=await probeCloseHover(closeDoc,result.documentCloseGeometry);
  try{await click(closeDoc);}catch(error){
    result.documentCloseGeometryAfterFailure=await documentCloseGeometry(closeDoc);
    throw error;
  }
  await app.waitFor(`!${selectorExpr(closeDoc)}`,12000);
  const closed=await until(async()=>{
    const rows=await observeFileMethods(app);
    const viewerClose=rows.find(row=>row.delivered&&row.method==='closeViewer'&&row.args[0]===firstViewer.viewer.id);
    const documentClose=rows.find(row=>row.delivered&&row.method==='closeDocument'&&row.args[0]?.id===firstViewer.documentRef.id);
    const exited=(await viewerProcesses()).find(p=>p.pid===firstViewer.provider.pid&&p.exit);
    return viewerClose&&documentClose&&exited&&!alive(exited.pid)&&{closeCalls:[viewerClose,documentClose],exited};
  },'genuine document and own viewer closed, no active file provider for former id');
  const rejection=await oldViewerRejected(app,firstViewer.viewer);
  const stillActive=await nativeActive('same successor identity still owns application/delegation bridge after document close');
  assert.equal(stillActive.runId,successor.runId);
  assert.deepEqual(stillActive.resources.channels,successor.resources.channels);
  afterDocClose.release();
  await until(async()=>turned[1].receipts.length===4&&answerPresent(await snapshot(task.taskId),secondPrompt+'_DONE'),
    'unchanged active successor actually uses both business and delegation after document close');
  result.afterDocClose={closed,rejection,successorBefore:successor,successorAfter:stillActive,toolReceipts:turned[1].receipts,actualBusinessRows:businessReads(successor.runId,turned[1].receipts)};
  await app.screenshot(join(out,'03-new-agent-retains-mcp-after-doc-close.png'));

  phase='actual renderer replacement rejects previous viewer generation';
  await click(resolverLink,'A39 文件资源');
  const old=await currentViewer();
  const currentTimeOrigin=await app.evaluate('performance.timeOrigin');
  await app.cdp('Page.reload');
  await app.waitFor(`performance.timeOrigin!==${currentTimeOrigin}&&!!document.querySelector('[data-testid=nav-settings]')`,20000,{navigation:true});
  await app.arm();
  const released=await until(async()=>{
    const rows=await viewerProcesses();
    return rows.find(p=>p.pid===old.provider.pid&&p.exit&&!alive(p.pid));
  },'real main-frame navigation releases prior viewer transport');
  const oldRejected=await oldViewerRejected(app,old.viewer);
  await app.waitFor(`Boolean(${selectorExpr(row)})`,20000,{navigation:true});
  await click(row);
  await app.waitFor(`Boolean(${selectorExpr(resolverLink)})`,12000);
  // Restored documents may open automatically; clicking the same real link reselects the current tab.
  await click(resolverLink,'A39 文件资源');
  const fresh=await currentViewer();
  assert.notEqual(fresh.viewer.id,old.viewer.id);
  result.rendererReplacement={old,oldRejected,released,fresh,timeBefore:currentTimeOrigin,timeAfter:await app.evaluate('performance.timeOrigin')};
  await app.screenshot(join(out,'04-trusted-new-renderer-new-scope.png'));
  await click(closeDoc);
  await until(async()=> (await viewerProcesses()).some(p=>p.pid===fresh.provider.pid&&p.exit&&!alive(p.pid)),
    'last independent viewer transport released by real close before normal quit');
  await until(async()=>{
    const state=await snapshot(task.taskId);
    return !['working','waiting'].includes(state.status)&&!state.run?.busy&&!state.queuedTotal&&!state.requests.length;
  },'naturally settled task before passive App quit');
  result.boundary={backgroundCovered:true,macRedClose:'not performed; native Mac Close hides current WebContents, separate system action'};
  result.status='passed';
} catch (error) {
  result.phase = phase;
  result.error = String(error.stack ?? error);
  if (error.electronStartupLogs) result.startupError = error.electronStartupLogs;
  if (app) try {
    result.visible = await app.evaluate('document.body.innerText.slice(0,10000)');
    await app.screenshot(join(out,'99-failure.png'));
  } catch { /* app already gone */ }
} finally {
  aborting=result.status!=='passed';
  heldBeforeStop.release();
  afterDocClose.release();
  if (app) {
    if (result.status === 'failed') try {
      const active = (await app.invoke('agentTasks.list')).filter(task => !task.parentTaskId
        && ['working','waiting'].includes(task.status));
      result.stoppedBeforeQuit = [];
      for (const task of active) {
        await app.invoke('agentTasks.stop',task.taskId,true);
        result.stoppedBeforeQuit.push(task.taskId);
      }
      const cutoff = Date.now()+6000;
      while (active.length && Date.now()<cutoff) {
        const current = await Promise.all(active.map(task=>snapshot(task.taskId)));
        if (current.every(task=>!task.run?.busy)) break;
        await pause(100);
      }
    } catch (error) { result.cleanupError = String(error); }
    // Freeze literal observations and restore pass-through probes before normal App exit.
    if(fileObserver)try{
      result.fileIpc=await observeFileMethods(app);
      result.fileObserverRestored=await restoreFileMethodObserver(app);
    }catch(error){result.fileObserverError=String(error);}
    if(transportObserver)try{
      result.viewerTransport=await viewerProcesses();
      result.transportObserverRestored=await app.mainEvaluate('globalThis.__a39ViewerTransport.restore()');
    }catch(error){result.transportObserverError=String(error);}
    result.agentNativeStdio=nativeToolLog(join(root,'a39-native-stdio.jsonl'));
    try {
      result.preQuit = {at:new Date().toISOString(),
        active:(await app.invoke('agentTasks.list')).filter(row=>['working','waiting'].includes(row.status))
          .map(({taskId,status})=>({taskId,status}))};
      result.quitPhase = join(out,'quit-phase.jsonl');
      await app.mainEvaluate(`(() => {
        const require=process.getBuiltinModule('module').createRequire(process.execPath);
        const {app,BrowserWindow,dialog}=require('electron'), fs=require('node:fs'), file=${JSON.stringify(result.quitPhase)};
        if(app.getPath('userData')!==${JSON.stringify(userData)}||process.pid!==${app.processId})throw Error('Wrong isolated App');
        const write=(event,data={})=>{try{fs.appendFileSync(file,JSON.stringify({at:new Date().toISOString(),event,...data})+'\\n',{mode:0o600});}catch{}};
        const restore=[];
        for(const name of ['showMessageBoxSync','showMessageBox']){
          const original=dialog[name];
          const observer=function(...args){const options=args.at(-1);write('native-dialog',{kind:name,message:options?.message??null});
            return Reflect.apply(original,this,args);};
          dialog[name]=observer;
          if(dialog[name]===observer)restore.push(()=>{dialog[name]=original;});
        }
        const {ipcMain}=require('electron');
        const win=BrowserWindow.getAllWindows().find(w=>!w.isDestroyed()&&w.webContents.getURL().includes('/renderer/index.html'));
        const wc=win?.webContents;
        wc?.on('will-prevent-unload',()=>write('will-prevent-unload'));
        if(wc)try{
          const originalSend=wc.send;
          const observedSend=function(channel,...values){
            if(channel==='files:close-request'){
              const request=values[0]; write('real-file-close-request',{action:request?.action??null,id:request?.id??null,sender:wc.id});
            }
            return Reflect.apply(originalSend,this,[channel,...values]);
          };
          wc.send=observedSend;
          if(wc.send===observedSend)restore.push(()=>{wc.send=originalSend;});
          const channel='files.answerClose',original=ipcMain._invokeHandlers.get(channel);
          if(typeof original==='function'){
            const observed=async(event,reply,...rest)=>{
              if(event.sender===wc)write('real-file-close-answer',{id:reply?.id??null,ready:reply?.ready??null,sender:wc.id});
              try{
                const output=await original(event,reply,...rest);
                if(event.sender===wc)write('real-file-close-answer-accepted',{id:reply?.id??null});
                return output;
              }catch(error){
                if(event.sender===wc)write('real-file-close-answer-rejected',{id:reply?.id??null,error:String(error).slice(0,260)});
                throw error;
              }
            };
            ipcMain._invokeHandlers.set(channel,observed);
            restore.push(()=>{if(ipcMain._invokeHandlers.get(channel)===observed)ipcMain._invokeHandlers.set(channel,original);});
          }
          write('passive-file-close-observers',{sendHook:wc.send===observedSend,answerHook:typeof original==='function',sender:wc.id});
        }catch(error){write('passive-observer-unavailable',{error:String(error).slice(0,260)});}
        app.on('before-quit',event=>write('before-quit',{prevented:event.defaultPrevented}));
        app.once('will-quit',()=>{write('will-quit');for(const undo of restore)undo();});
        write('quit-request-armed');
        setTimeout(()=>{write('quit-called');app.quit();},50);
        return true;
      })()`);
    } catch (error) { result.quitRpcError=String(error); }
    try { result.exit=await app.waitForExit(22000); }
    catch (error) {
      result.exitError=String(error);
      result.duringQuit=await app.evaluate('document.body.innerText.slice(-7000)',2500).catch(()=>null);
      await app.screenshot(join(out,'98-quit-timeout.png')).catch(()=>{});
      try { result.forcedExit=await app.crash(); } catch(forcedError) { result.forceError=String(forcedError); }
    }
    result.rendererErrors=app.rendererErrors;
    writeFileSync(join(out,'app.log'),app.logs(),{mode:0o600});
  }
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  writeFileSync(join(out,'result.json'),JSON.stringify(result,null,2));
  console.log(JSON.stringify({caseId:result.caseId,scenarioId,status:result.status,pid:result.pid,port:result.port,
    phase:result.phase,exit:result.exit,path:join(out,'result.json')}));
}
if (result.status !== 'passed' || result.exit?.code !== 0 || result.exit?.signal || result.rendererErrors?.length
    || result.fileObserverError || result.transportObserverError) process.exitCode=1;
