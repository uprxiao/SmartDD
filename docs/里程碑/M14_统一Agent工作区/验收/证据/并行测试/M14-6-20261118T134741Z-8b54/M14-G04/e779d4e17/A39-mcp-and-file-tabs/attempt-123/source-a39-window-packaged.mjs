import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash,randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { openElectron, pause } from './helpers/scripts/lib/electron-harness.mjs';
import { redirectHome } from './helpers/scripts/applications/fixtures/home-redirect-main.mjs';

const [out, scenarioId, expectedSha] = process.argv.slice(2);
const repo=process.cwd();
const observerPath=realpathSync(join(repo,'scripts/lib/file-method-observer.mjs'));
const {installFileMethodObserver,observeFileMethods}=await import(pathToFileURL(observerPath).href);
const {viewerMarker,seedPrivateClaudeStdio,viewerConfiguration,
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
assert.equal(realpathSync(repo),join(packageRoot,'source'));
assert.equal(execFileSync('/usr/bin/git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),process.env.M14_ACCEPTANCE_COMMIT);

mkdirSync(out);
const driverFiles=['a39-window-packaged.mjs','a39-prep/scope-fixtures.mjs','a39-prep/native-agent-stdio.mjs'];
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
assert.equal(scenarioId,'window','A39 lifecycle follow-up is an isolated real window close');
const repository='git';
for (const key of ['ANTHROPIC_API_KEY','ANTHROPIC_AUTH_TOKEN','CLAUDE_CODE_OAUTH_TOKEN','CODEX_API_KEY','OPENAI_API_KEY','DEEPSEEK_API_KEY'])
  assert(!process.env[key],'Test instance cannot use external model credentials: '+key);
const hookResult={};
const result={caseId:'M14-A39',scope:'A39 real BrowserWindow normal destruction with live file MCP and same-data cold reopen',bootstrap:hookResult,windows:{},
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
let app,profileIds,activeWindow;
const warm='M14_A39_NATIVE_WARM';
const a39File='proof.a39.txt';
const server=createServer(async(req,res)=>{
  try {
    if(req.url?.endsWith('/models')){
      res.writeHead(200,{'content-type':'application/json'});
      return res.end(JSON.stringify({data:[{id:'fixture-parent'}]}));
    }
    if(req.method!=='POST'||!req.url?.includes('messages')){res.writeHead(404);return res.end();}
    const chunks=[];
    for await(const bytes of req)chunks.push(bytes);
    const payload=JSON.parse(Buffer.concat(chunks).toString());
    assert(JSON.stringify(payload.messages).includes(warm),'Unexpected input in isolated warm fixture');
    assert.equal(activeWindow,'first','Cold reopen must not start another inference');
    result.requests.push({at:new Date().toISOString(),model:payload.model,marker:warm});
    writeEvents(res,'claude',payload.model,warm+'_DONE\n\n[A39 文件资源](./'+a39File+')');
  }catch(error){
    result.serverError=String(error.stack??error);
    if(!res.headersSent)res.writeHead(500);
    res.end();
  }
});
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

async function startBoundApp(label){
  activeWindow=label;
  /** @type {Record<string, any>} */
  const record=result.windows[label]={};
  const current=await openElectron({executable,userData,env,inspectMain:true,startupMainHook:async info=>{
    record.bootstrap=await redirectHome({...info,home});
    assert.equal(record.bootstrap.workerInspectorFlagRemoved,true);
    Object.assign(hookResult,{[label]:record.bootstrap});
  }});
  app=current;
  record.pid=current.processId;
  record.identity=await current.mainEvaluate(`(() => {
    const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');
    return [E.app.isPackaged,E.app.getPath('userData'),E.app.getPath('home'),process.env.HOME,process.execPath,process.pid];
  })()`);
  assert.deepEqual(record.identity,[true,userData,home,home,executable,current.processId]);
  await current.cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  return {current,record};
}

function nativeWindowQuitExpression({userData,executable,pid,file,owner,viewerPid}){
  return `(() => {
    const require=process.getBuiltinModule('module').createRequire(process.execPath);
    const {app,BrowserWindow,dialog,ipcMain}=require('electron'),fs=require('node:fs');
    if(!app.isPackaged||app.getPath('userData')!==${JSON.stringify(userData)}||process.execPath!==${JSON.stringify(executable)}||process.pid!==${pid})throw Error('Wrong isolated App for window observation');
    const occupied=BrowserWindow.getAllWindows().filter(w=>!w.isDestroyed()&&w.webContents.getURL().includes('/renderer/index.html'));
    if(occupied.length!==1)throw Error('Expected one bound native main window before quit');
    const win=occupied[0],wc=win.webContents,frame=wc.mainFrame,expected=${JSON.stringify(owner??null)};
    const actual={windowId:win.id,webContentsId:wc.id,processId:frame.processId,routingId:frame.routingId,url:wc.getURL()};
    if(expected&&!Object.keys(expected).every(key=>actual[key]===expected[key]))throw Error('Window changed before quit');
    const viewerPid=${JSON.stringify(viewerPid??null)},file=${JSON.stringify(file)};
    const alive=()=>{if(!viewerPid)return null;try{process.kill(viewerPid,0);return true;}catch(error){if(error.code==='ESRCH')return false;throw error;}};
    const write=(event,data={})=>fs.appendFileSync(file,JSON.stringify({at:new Date().toISOString(),event,...data})+'\\n',{mode:0o600});
    if(viewerPid&&!alive())throw Error('Expected actual file viewer transport still alive');
    for(const name of ['showMessageBoxSync','showMessageBox']){
      const original=dialog[name];
      dialog[name]=function(...args){write('native-dialog',{kind:name,message:args.at(-1)?.message??null});return Reflect.apply(original,this,args);};
    }
    const originalSend=wc.send;
    wc.send=function(channel,...args){
      if(channel==='files:close-request')write('file-close-request',{sender:actual.webContentsId,id:args[0]?.id,action:args[0]?.action});
      return Reflect.apply(originalSend,this,[channel,...args]);
    };
    const channel='files.answerClose', handler=ipcMain._invokeHandlers.get(channel);
    if(typeof handler!=='function')throw Error('Missing file close acknowledgement handler');
    ipcMain._invokeHandlers.set(channel,async(event,reply,...rest)=>{
      const result=await handler(event,reply,...rest);
      if(event.sender===wc)write('file-close-answer',{sender:actual.webContentsId,id:reply?.id,ready:reply?.ready===true});
      return result;
    });
    wc.once('will-prevent-unload',()=>write('will-prevent-unload',{owner:actual}));
    wc.once('destroyed',()=>write('webContents.destroyed',{owner:actual,viewerPid,viewerAlive:alive()}));
    win.once('closed',()=>write('BrowserWindow.closed',{owner:actual,viewerPid,viewerAlive:alive()}));
    app.on('before-quit',event=>write('before-quit',{prevented:event.defaultPrevented}));
    app.once('will-quit',()=>write('will-quit',{viewerPid,viewerAlive:alive()}));
    write('quit-request-armed',{owner:actual,viewerPid,viewerAlive:alive()});
    setTimeout(()=>{write('quit-called',{owner:actual});app.quit();},50);
    return actual;
  })()`;
}

async function quitBoundWindow(current,record,label,viewer){
  record.quitting=true;
  record.quitPhase=join(out,'quit-'+label+'-phase.jsonl');
  try{
    record.boundWindow=await current.mainEvaluate(nativeWindowQuitExpression({userData,executable,
      pid:current.processId,file:record.quitPhase,owner:viewer?.owner,viewerPid:viewer?.provider.pid}));
  }catch(error){record.quitRpcError=String(error);}
  try{record.exit=await current.waitForExit(34000);}
  catch(error){
    record.exitError=String(error);
    const running=alive(current.processId);
    if(running)try{record.forcedExit=await current.crash();}catch(fallback){record.forceError=String(fallback);}
  }
  record.rendererErrors=current.rendererErrors;
  record.exitPhase=existsSync(record.quitPhase)?readFileSync(record.quitPhase,'utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line)):[];
  if(viewer){
    record.viewerPidExited=await until(()=>!alive(viewer.provider.pid),'exact previous file viewer transport PID leaves',7000).catch(()=>false);
    record.osObservation={at:new Date().toISOString(),viewerPid:viewer.provider.pid,viewerAlive:alive(viewer.provider.pid),appAlive:alive(current.processId)};
  }
  writeFileSync(join(out,'app-'+label+'.log'),current.logs(),{mode:0o600});
}

function assertNormalWindow(record,viewer){
  assert.deepEqual(record.exit,{pid:record.pid,code:0,signal:null});
  assert.deepEqual(record.rendererErrors,[]);
  assert(!record.quitRpcError&&!record.exitError&&!record.forcedExit);
  const rows=record.exitPhase;
  const armed=rows.find(row=>row.event==='quit-request-armed');
  assert.deepEqual(armed.owner,viewer.owner);
  assert.equal(armed.viewerPid,viewer.provider.pid);
  assert.equal(armed.viewerAlive,true);
  assert(!rows.some(row=>row.event==='native-dialog'||row.event==='will-prevent-unload'));
  const request=rows.filter(row=>row.event==='file-close-request');
  assert.deepEqual(request.map(row=>row.action),['save','commit']);
  for(const item of request)
    assert(rows.some(row=>row.event==='file-close-answer'&&row.id===item.id&&row.sender===item.sender&&row.ready));
  const called=rows.findIndex(row=>row.event==='quit-called');
  const quitting=rows.findIndex(row=>row.event==='will-quit');
  for(const event of ['BrowserWindow.closed','webContents.destroyed']){
    const index=rows.findIndex(row=>row.event===event);
    assert(called>=0&&index>called&&quitting>index,'Actual window teardown must happen inside the normal quit');
    assert.deepEqual(rows[index].owner,viewer.owner);
    assert.equal(rows[index].viewerPid,viewer.provider.pid);
  }
  assert.equal(record.viewerPidExited,true);
  assert.equal(record.osObservation.viewerAlive,false);
  assert.equal(record.osObservation.appAlive,false);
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
  env.ENABLE_TOOL_SEARCH = 'false';
  phase = 'native packaged startup';
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(Number(result.port),'127.0.0.1',()=>resolve(undefined)); });
  const firstStart=await startBoundApp('first');
  app=firstStart.current;
  result.pid=app.processId;
  result.identity=result.windows.first.identity;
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
  await observeViewerTransport(providerPath);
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
  result.task={id:task.taskId,projectId:project.id,title};
  async function settled(){
    return until(async()=>{
      const state=await snapshot(task.taskId);
      const active=(await app.invoke('agentTasks.list')).filter(row=>['working','waiting'].includes(row.status));
      if(active.length||state.run?.busy||state.queuedTotal||state.requests.length)return false;
      return {task:state.status,busy:state.run?.busy??false,pendingRequests:state.requests.length,active};
    },'natural task and no request/queue before normal exit');
  }
  phase='normal app quit destroys the actual window while native viewer is still open';
  result.windows.first.settled=await settled();
  assert.deepEqual(await windowOwner(),firstViewer.owner);
  assert.deepEqual(await readSameViewer(app,firstViewer.viewer),firstViewer.firstRead);
  assert(alive(firstViewer.provider.pid));
  const beforeQuit=await observeFileMethods(app);
  assert(!beforeQuit.some(row=>row.method==='closeDocument'&&row.args[0]?.id===firstViewer.documentRef.id
    ||row.method==='closeViewer'&&row.args[0]===firstViewer.viewer.id));
  result.windows.first.readBeforeQuit=beforeQuit;
  await app.screenshot(join(out,'01-real-file-still-open-before-quit.png'));
  await quitBoundWindow(app,result.windows.first,'first',firstViewer);
  app=null;
  assertNormalWindow(result.windows.first,firstViewer);

  phase='cold same-data reopen rejects the old viewer from the new trusted app';
  const secondStart=await startBoundApp('second');
  app=secondStart.current;
  const second=secondStart.record;
  assert.notEqual(second.pid,result.windows.first.pid);
  assert.deepEqual(second.identity.slice(0,5),result.windows.first.identity.slice(0,5));
  await app.waitFor("Boolean(document.querySelector('[data-testid=nav-settings]'))",20000);
  // Use the public files read API solely to witness rejection of the old scope.
  second.beforeOpening=await windowOwner();
  second.oldRejected=await oldViewerRejected(app,firstViewer.viewer);
  assert.match(second.oldRejected,/\[UNTRUSTED\] 扩展会话不属于当前窗口或代际已改变/);
  const tasks=await app.invoke('agentTasks.list');
  assert(tasks.some(row=>row.taskId===task.taskId&&row.projectId===project.id));

  phase='actual durable task and file link open a new working viewer';
  await installFileMethodObserver(app,['openViewer','readViewer','viewerStatus','closeViewer','closeDocument']);
  await observeViewerTransport(providerPath);
  await app.waitFor(`Boolean(${selectorExpr(row)})`,20000,{navigation:true});
  await click(row);
  await app.waitFor(`Boolean(${selectorExpr(resolverLink)})`,12000);
  await click(resolverLink,'A39 文件资源');
  const reopened=await currentViewer();
  assert.notEqual(reopened.viewer.id,firstViewer.viewer.id);
  assert.equal(reopened.firstRead.rawBytes,firstViewer.firstRead.rawBytes);
  assert.notEqual(reopened.provider.pid,firstViewer.provider.pid);
  second.viewer=reopened;
  second.oldRejectedWithViewer=await oldViewerRejected(app,firstViewer.viewer);
  assert.match(second.oldRejectedWithViewer,/\[UNTRUSTED\] 扩展会话不属于当前窗口或代际已改变/);
  second.failedReadsFromTrustedOwner=(await observeFileMethods(app)).filter(row=>row.method==='readViewer'&&row.error
    &&row.args[0]?.id===firstViewer.viewer.id&&row.args[0]?.generation===firstViewer.viewer.generation);
  assert.equal(second.failedReadsFromTrustedOwner.length,1);
  assert.equal(second.failedReadsFromTrustedOwner[0].sender,reopened.owner.webContentsId);
  second.settled=await settled();
  assert.equal(result.requests.length,1,'only first-window warmup used the local inference provider');
  await app.screenshot(join(out,'02-new-app-same-data-new-file-viewer.png'));
  await quitBoundWindow(app,second,'second',reopened);
  app=null;
  assertNormalWindow(second,reopened);
  result.boundary={closeMethod:'normal app quit with actual BrowserWindow.closed and webContents.destroyed',
    nativeMacRedClose:'not performed; window hide is separate from destruction',rendererReloadUsedAsClose:false};
  result.status='passed';
}catch(error){
  result.phase=phase;
  result.error=String(error.stack??error);
  if(error.electronStartupLogs)result.startupError=error.electronStartupLogs;
  if(app)try{
    result.visible=await app.evaluate('document.body.innerText.slice(0,9000)');
    await app.screenshot(join(out,'99-failure.png'));
  }catch{}
}finally{
  if(app){
    const record=result.windows[activeWindow];
    const reader=activeWindow==='second'?record.viewer:result.firstViewer;
    if(!record.quitting)try{await quitBoundWindow(app,record,activeWindow,reader);}catch(error){result.cleanupError=String(error);}
  }
  result.agentNativeStdio=nativeToolLog(join(root,'a39-native-stdio.jsonl'));
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
  writeFileSync(join(out,'result.json'),JSON.stringify(result,null,2));
  console.log(JSON.stringify({caseId:result.caseId,scenarioId,status:result.status,phase:result.phase,
    exits:Object.fromEntries(Object.entries(result.windows).map(([name,window])=>[name,window.exit??window.forcedExit??null])),path:join(out,'result.json')}));
}
if(result.status!=='passed'||result.serverError)process.exitCode=1;
