import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdirSync,mkdtempSync,readFileSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openElectron,pause} from '/private/tmp/willyou-b13-menu-91zBLl/harness.mjs';

const repo='/Users/liubu/hx/4.uprxiao/SmartDD-bugfix',base=realpathSync(dirname(fileURLToPath(import.meta.url)));
assert.match(base,/^\/private\/tmp\/willyou-b13-menu-[A-Za-z0-9]+$/);
const [exe,expectedHash]=process.argv.slice(2);
const executable=join(repo,'release/mac-arm64/WillYou.app/Contents/MacOS/WillYou');
const sha=v=>createHash('sha256').update(v).digest('hex');
assert.equal(realpathSync(exe),executable);
assert.match(expectedHash,/^[a-f0-9]{64}$/);
const actualHash=sha(readFileSync(join(dirname(executable),'../Resources/app.asar')));
assert.equal(actualHash,expectedHash);
const root=realpathSync(mkdtempSync(join(base,'app-run-'))),home=join(root,'home'),data=join(root,'data'),cwd=join(root,'project');
for(const p of [home,data,cwd,join(home,'.codex'),join(home,'.config')])mkdirSync(p,{recursive:true,mode:0o700});
for(const k of Object.keys(process.env))if(/(?:API_?KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|AUTH_SOCK)|^(CODEX_|CLAUDE|OPENAI_|ANTHROPIC_)/i.test(k))delete process.env[k];
const env={HOME:home,SMARTDD_CLI_HOME:home,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),TMPDIR:root,XDG_CONFIG_HOME:join(home,'.config'),XDG_DATA_HOME:join(home,'.local/share'),XDG_CACHE_HOME:join(home,'.cache'),npm_config_cache:join(root,'npm-cache'),npm_config_offline:'true',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',DISABLE_TELEMETRY:'1',DISABLE_ERROR_REPORTING:'1',NO_PROXY:'127.0.0.1,localhost',no_proxy:'127.0.0.1,localhost',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',http_proxy:'http://127.0.0.1:1',https_proxy:'http://127.0.0.1:1',all_proxy:'http://127.0.0.1:1',PATH:['/Users/liubu/.local/bin','/opt/homebrew/bin','/usr/local/bin','/usr/bin','/bin','/usr/sbin','/sbin',process.env.PATH].join(':')};


const model='qa-b13-menu-fixture',port=3425,endpoint='http://127.0.0.1:'+port;
const report={root,home,data,cwd,executable,asar:actualHash,driverHash:sha(readFileSync(fileURLToPath(import.meta.url))),scope:'A: actual packaged App, fresh test home/userData, real CDP titlebar menu outside hit-testing; no remote model.',checks:[],actions:[],exits:[],rendererErrors:[],screenshots:[],providerRequests:[]};
console.log('B13_EVIDENCE',root,actualHash);
let app,step='startup',complete=false,listening=false;
const server=createServer((req,res)=>{
 report.providerRequests.push({method:req.method,url:req.url});
 if(req.method==='GET'&&req.url?.endsWith('/models')){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({data:[{id:model,object:'model',created:1,owned_by:'fixture'}]}));return;}
 if(req.method==='GET'&&req.url==='/menu-fixture'){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end('<!doctype html><title>Menu fixture</title><p>Local isolated browser fixture</p>');return;}
 res.writeHead(400);res.end('no model turns are permitted in this test');
});
const q=(fn,...args)=>app.evaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')');
const main=(fn,...args)=>app.mainEvaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')');
function equal(label,actual,expected){assert.deepEqual(actual,expected,label);report.checks.push({label,passed:true,actual});}
async function wait(fn,label,ms=20000){const end=Date.now()+ms;while(Date.now()<end){const val=await fn();if(val)return val;await pause(90);}throw Error('Timed out: '+label);}
async function identity(){
 const id=await main(function(){const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');return {pid:process.pid,exe:process.execPath,home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,data:E.app.getPath('userData'),packaged:E.app.isPackaged};});
 assert.equal(id.pid,app.processId);assert.equal(realpathSync(id.exe),executable);assert.equal(id.home,home);assert.equal(id.cliHome,home);assert.equal(id.data,data);assert.equal(id.packaged,true);return id;
}
async function place(){
 const id=await identity();return main(function(pid,privateData){const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');if(process.pid!==pid||E.app.getPath('userData')!==privateData)throw Error('identity');const wins=E.BaseWindow.getAllWindows().filter(w=>!w.isDestroyed()&&w.isVisible());if(wins.length!==1)throw Error('window identity');const win=wins[0],displays=E.screen.getAllDisplays(),secondary=displays.find(d=>d.id!==E.screen.getPrimaryDisplay().id),box=(secondary??E.screen.getPrimaryDisplay()).workArea,w=Math.min(1440,box.width),h=Math.min(900,box.height);win.setBounds({x:box.x+Math.max(0,Math.floor((box.width-w)/2)),y:box.y+Math.max(0,Math.floor((box.height-h)/2)),width:w,height:h});return{bounds:win.getBounds(),displayId:E.screen.getDisplayMatching(win.getBounds()).id,displays:displays.map(d=>({id:d.id,workArea:d.workArea}))};},id.pid,data);
}
async function visible(s){return q(sel=>[...document.querySelectorAll(sel)].filter(e=>e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0).length,s);}
async function click(selector,label=null){
 await identity();
 const point=await wait(()=>q((s,t)=>{
  const matches=[...document.querySelectorAll(s)].filter(e=>e.getBoundingClientRect().width&&e.getBoundingClientRect().height&&(t===null||e.innerText.trim()===t));
  if(matches.length!==1)return null;const e=matches[0];if(e.disabled||e.matches(':disabled')||e.getAttribute('aria-disabled')==='true')return null;
  e.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
  return e.contains(document.elementFromPoint(x,y))?{x,y}:null;
 },selector,label),'unique uncovered control '+selector+' '+(label??''),15000);
 for(const type of ['mouseMoved','mousePressed','mouseReleased'])await app.cdp('Input.dispatchMouseEvent',{type,...point,...(type==='mouseMoved'?{}:{button:'left',clickCount:1})});
 report.actions.push({type:'click',selector,label,point});
}
async function chooseTask(task,project){
 const row='[data-testid="sidebar-agent-task"][data-task-id="'+task.taskId+'"]';
 if(await visible(row)!==1){
  const toggle='[data-testid="sidebar-project"][data-project-id="'+project.id+'"] [data-testid="sidebar-project-toggle"]';
  await wait(async()=>await visible(toggle)===1,'project visible');
  if(await q(s=>document.querySelector(s)?.getAttribute('aria-expanded')!=='true',toggle))await click(toggle);
 }
 await click(row);await wait(()=>q(t=>document.querySelector('.agent-task-head h1')?.textContent===t,task.title),'selected task '+task.title);
}
async function quit(){
 if(!app)return;const current=app,id=await identity();
 try{await main(function(pid,d){const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');if(process.pid!==pid||E.app.getPath('userData')!==d)throw Error('identity');setTimeout(()=>E.app.quit(),70);return true;},id.pid,data);}
 catch(e){report.quitRequestError=String(e);}
 try{const exit=await current.waitForExit(20000);report.exits.push(exit);assert.equal(exit.code,0);assert(!exit.signal);}
 catch(e){report.cleanupError=String(e);await current.crash().catch(()=>{});throw e;}
 finally{report.rendererErrors.push(...current.rendererErrors);writeFileSync(join(root,'electron-'+report.exits.length+'.txt'),current.logs());app=null;}
}


async function shot(name){const file=join(root,name+'.png');await app.screenshot(file);report.screenshots.push(file);}
async function launch(){
 try{app=await openElectron({userData:data,executable,cwd:repo,env,inspectMain:true});}catch(e){report.startup={logs:e.electronStartupLogs,process:e.electronStartupProcess};throw e;}
 report.identities??=[];report.identities.push(await identity());report.window=await place();
 await app.cdp('Emulation.setDeviceMetricsOverride',{width:Math.min(1440,report.window.bounds.width),height:Math.min(900,report.window.bounds.height),deviceScaleFactor:1,mobile:false});
 console.log('App ready');
}


const plus='button[title="打开面板"]', menu='.agent-panel-menu', panel='[data-testid="agent-workspace-panel"]', openButton='button[title="打开右侧面板"]';
const scrim='button[aria-label="关闭面板菜单"]';
function check(label,actual,expected){const passed=actual===expected;report.checks.push({label,actual,expected,passed});console.log(label,actual,expected,passed);}
async function showMenu(){
 if(await visible(menu)) return;
 await click(plus);
 await wait(async()=>await visible(menu)===1,'menu open');
}
async function onCoordinate(selector,dx=.5,dy=.5){
 await identity();
 const p=await q((s,dx,dy)=>{
  const el=document.querySelector(s),r=el?.getBoundingClientRect();if(!r||!r.width||!r.height)return null;
  const x=r.x+r.width*dx,y=r.y+r.height*dy,t=document.elementFromPoint(x,y);
  if(!t||t.closest('.agent-panel-menu'))return null;
  return {x,y,hit:t.tagName,classes:typeof t.className==='string'?t.className:'',label:t.getAttribute('aria-label'),inside:el.contains(t)};
 },selector,dx,dy);
 assert(p,'outside target must not be menu');
 for(const type of ['mouseMoved','mousePressed','mouseReleased'])await app.cdp('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,...(type==='mouseMoved'?{}:{button:'left',clickCount:1})});
 report.actions.push({type:'coordinate',selector,point:p});
 return p;
}
async function outside(label,selector,dx=.5,dy=.5){
 await showMenu();
 const p=await onCoordinate(selector,dx,dy);
 await pause(150);
 const closed=await visible(menu)===0;
 check(label,closed,true);
 report.outside??=[];report.outside.push({label,point:p,closed});
 if(!closed){
  await app.cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await wait(async()=>await visible(menu)===0,'escape baseline');
 }
}
async function scrimGeometry(){
 return q(s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect(),c=getComputedStyle(e);return {x:r.x,y:r.y,width:r.width,height:r.height,styleWidth:c.width,styleHeight:c.height,viewportWidth:innerWidth,viewportHeight:innerHeight};},scrim);
}
try{
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>{listening=true;resolve();});});assert.equal(server.address().address,'127.0.0.1');
 const fixtureCli=join(root,'codex');writeFileSync(fixtureCli,'#!/bin/sh\nif [ "$1" = "--version" ]; then printf "%s\\n" "codex-cli 0.173.0"; exit 0; fi\nexit 1\n',{mode:0o700});chmodSync(fixtureCli,0o700);
 report.fixtureCli={path:fixtureCli,scope:'version only; every other invocation exits 1'};
 await launch();await app.invoke('agents.refreshTools');const registered=await app.invoke('agents.customToolPath','codex',fixtureCli);assert(registered.tool?.installed);
 const provider=await app.invoke('agents.saveProvider',{name:'B13 QA loopback',preset:'magpie',endpoints:{responses:endpoint+'/v1',anthropic:endpoint+'/'},models:[{id:model,name:model,codex:{reasoningLevels:['low','medium','high'],defaultReasoning:'medium',inputModalities:['text'],supportVerbosity:false}}]});
 const profile=await app.invoke('agents.save',{name:'B13 QA Codex',toolId:registered.tool.id,source:'provider',providerId:provider.id,models:[model],defaultModel:model,isDefault:true});
 const project=await app.invoke('projects.create',{name:'B13 isolated menu',aliases:[],description:'synthetic fixture only',rulesPath:null},[{label:'work',path:cwd}]);
 const task={...await app.invoke('agentTasks.create',{projectId:project.id,dirId:project.dirs[0].id,cwd,title:'B13 Menu Task',profileId:profile.id,model,tier:'ask'}),title:'B13 Menu Task'};
 report.fixture={task,projectId:project.id};
 writeFileSync(join(cwd,'fixture.txt'),'menu test file\n');
 await app.cdp('Page.reload');await app.waitFor('!!document.querySelector("[data-testid=nav-settings]")',30000,{navigation:true});
 step='open task workspace';await chooseTask(task,project);
 if(await visible(panel)===0)await click(openButton);
 await wait(async()=>await visible(plus)===1,'workspace plus');
 await showMenu();report.geometry=await scrimGeometry();console.log('scrim geometry',JSON.stringify(report.geometry));check('scrim covers full viewport',report.geometry?.x===0&&report.geometry?.y===0&&report.geometry?.width===report.geometry?.viewportWidth&&report.geometry?.height===report.geometry?.viewportHeight,true);await shot('task-menu');
 step='outside chat';await outside('outside chat closes menu','.agent-scroll',.55,.48);
 step='outside files';await outside('outside file pane closes menu','.agent-panel-body',.55,.8);await shot('task-dismissed');
 check('outside scrim receives chat click',report.outside[0].point.label,'关闭面板菜单');check('outside scrim receives file pane click',report.outside[1].point.label,'关闭面板菜单');
 step='plus repeats';await showMenu();await onCoordinate(plus);await pause(150);check('plus again closes menu',await visible(menu)===0,true);
 if(await visible(menu)){await app.cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});}
 await wait(async()=>await visible(menu)===0,'menu closed');
 step='menu item';await showMenu();await click('.agent-panel-menu button[title="文件"]');await wait(async()=>await visible(menu)===0,'menu selection closes');check('file panel preserved',await visible(panel)===1,true);
 step='escape dismisses';await showMenu();await app.cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await wait(async()=>await visible(menu)===0,'Escape closes');check('Escape closes',true,true);
 step='browser workspace';await showMenu();await click('.agent-panel-menu button[title="新建网页标签"]');
 await wait(async()=>await visible('.agent-browser-surface')===1,'browser active');
 await wait(()=>q(()=>!!document.querySelector('.bw-address input')),'browser address');
 const address='.bw-address input';
 await click(address);await app.cdp('Input.insertText',{text:endpoint+'/menu-fixture'});
 await wait(()=>q((s,v)=>document.activeElement===document.querySelector(s)&&document.querySelector(s).value===v,address,endpoint+'/menu-fixture'),'browser address input contains typed URL');
 await app.cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:36,text:'\r',unmodifiedText:'\r'});await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:36});
 await wait(()=>q(u=>[...document.querySelectorAll('[data-browser-url]')].some(t=>t.getAttribute('data-browser-url')===u),endpoint+'/menu-fixture'),'local browser page');
 await showMenu();await shot('browser-menu');
 await outside('browser surface outside closes menu','.agent-panel-body',.55,.8);
 check('browser sheet receives outside click',report.outside.at(-1).point.label,'关闭面板菜单');
 await wait(()=>q(()=>!document.querySelector('.bw-page-snapshot')),'browser snapshot released');
 check('browser surface remains active',await visible('.agent-browser-surface')===1,true);
 await shot('browser-dismissed');
 step='home workspace';await click('[data-testid="nav-home"]');await wait(()=>q(()=>!!document.querySelector('[data-testid="home-input"]')),'home');
 if(await visible(panel)===0)await click(openButton);
 await wait(async()=>await visible(plus)===1,'home plus');
 await showMenu();await shot('home-menu');
 await outside('home outside closes menu','[data-testid="home-input"]',.6,.65);
 step='dark mode narrow home';await app.cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'dark'}]});
 await wait(()=>q(()=>document.documentElement.classList.contains('ydark')),'dark theme');
 await app.cdp('Emulation.setDeviceMetricsOverride',{width:1000,height:760,deviceScaleFactor:1,mobile:false});
 await showMenu();await shot('dark-narrow-menu');await outside('dark narrow home outside dismisses','[data-testid="home-input"]',.6,.65);
 check('renderer errors',app.rendererErrors.length,0);check('no model POST',report.providerRequests.filter(v=>v.method==='POST').length,0);
 complete=report.checks.every(c=>c.passed);if(!complete)report.failure={step:'outside menu assertions',error:'outside pointer did not dismiss'};
}catch(e){report.failure={step,error:String(e?.stack??e)};if(app)try{await shot('99-failure');report.dom=await q(()=>document.body.innerText.slice(-2000));}catch{}}
finally{
 if(app)try{await quit();}catch(e){report.cleanupError=String(e);}
 if(listening){server.closeAllConnections();await new Promise(r=>server.close(r));}
 report.status=complete&&report.exits.length===1&&report.exits.every(e=>e.code===0)&&!report.cleanupError&&!report.rendererErrors.length?'passed':'failed';
 report.finishedAt=new Date().toISOString();writeFileSync(join(root,'result.json'),JSON.stringify(report,null,2));console.log('B13_RESULT',report.status,join(root,'result.json'),report.failure??'');
}
if(report.status!=='passed')process.exitCode=1;
