import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdirSync,mkdtempSync,readFileSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openElectron,pause} from '/private/tmp/willyou-b16-retry-oBcFAx/harness.mjs';

const repo='/Users/liubu/hx/4.uprxiao/SmartDD-bugfix',base=realpathSync(dirname(fileURLToPath(import.meta.url)));
assert.match(base,/^\/private\/tmp\/willyou-b16-retry-[A-Za-z0-9]+$/);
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


const model='gpt-5.4';const port=3425,endpoint='http://127.0.0.1:'+port;
const report={root,home,data,cwd,executable,asar:actualHash,driverHash:sha(readFileSync(fileURLToPath(import.meta.url))),scope:'A: actual packaged App and UI; isolated HOME and synthetic Codex native protocol, gated recovery; no online model.',checks:[],actions:[],exits:[],rendererErrors:[],screenshots:[],providerRequests:[]};
console.log('B16_EVIDENCE',root,actualHash);
let app,step='startup',complete=false,listening=false;
const server=createServer((req,res)=>{report.providerRequests.push({method:req.method,url:req.url});if(req.method==='GET'&&req.url?.endsWith('/models')){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({data:[{id:model,object:'model',owned_by:'fixture'}]}));return;}res.writeHead(400).end('no online model turns');});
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




const composer='.agent-composer textarea',text='B16_RETRY_FIXTURE';
try{
 const fixtureCli=join(root,'codex'),fixtureJs=join(root,'fake-codex.cjs');
 writeFileSync(fixtureJs,readFileSync(join(base,'fake-codex.cjs')),{mode:0o700});
 writeFileSync(fixtureCli,'#!/bin/sh\nexec '+JSON.stringify(process.execPath)+' '+JSON.stringify(fixtureJs)+' "$@"\n',{mode:0o700});chmodSync(fixtureCli,0o700);
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>{listening=true;resolve();});});await launch();await app.invoke('agents.refreshTools');const registered=await app.invoke('agents.customToolPath','codex',fixtureCli);assert(registered.tool?.installed);
 const provider=await app.invoke('agents.saveProvider',{name:'B16 synthetic loopback',preset:'magpie',endpoints:{responses:endpoint+'/v1',anthropic:endpoint+'/'},models:[{id:model,name:model,codex:{reasoningLevels:['medium','high'],defaultReasoning:'medium',inputModalities:['text'],supportVerbosity:false}}]});
 const profile=await app.invoke('agents.save',{name:'B16 fixture Codex',toolId:registered.tool.id,source:'provider',providerId:provider.id,models:[model],defaultModel:model,isDefault:true});
 const project=await app.invoke('projects.create',{name:'B16 retry fixture',aliases:[],description:'synthetic fixture',rulesPath:null},[{label:'work',path:cwd}]);
 const task={...await app.invoke('agentTasks.create',{projectId:project.id,dirId:project.dirs[0].id,cwd,title:'B16 retry fixture',profileId:profile.id,model,tier:'full'}),title:'B16 retry fixture'};report.fixture={task:task.taskId};
 await identity();await app.cdp('Page.reload');await wait(()=>q(()=>!!document.querySelector('[data-testid=sidebar-project]')),'project UI gets fixture');await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});await chooseTask(task,project);
 step='send via UI';await click(composer);await app.cdp('Input.insertText',{text});await wait(()=>q((s,t)=>document.querySelector(s)?.value===t,composer,text),'composer input');
 await click('.agent-composer button[aria-label="发送"]');
 step='active retry';const retry=' .agent-retry-activity[data-status="running"]';
 await wait(()=>q(()=>document.querySelector('.agent-timeline .agent-retry-activity[data-status=running]')?.innerText?.includes('2/5')),'active retry visible');
 equal('active retry count',await q(()=>document.querySelector('.agent-timeline .agent-retry-activity[data-status=running]')?.innerText?.includes('2/5')),true);
 await shot('retry-running');
 step='backend recovered while turn ongoing';writeFileSync(join(root,'recover'),'fixture recovery');
 await wait(()=>q(()=>document.querySelector('.agent-timeline')?.innerText.includes('B16_RECOVERED_REPLY')&&!document.querySelector('.agent-timeline .agent-retry-activity')),'reply visible with retry removed');
 equal('recovery hidden during run',await q(()=>document.querySelectorAll('.agent-timeline .agent-retry-activity').length),0);
 const live=await app.invoke('agentTasks.snapshot',task.taskId);equal('still in flight after recovery',live.run.busy,true);
 equal('diagnostic persisted',live.items.filter(i=>i.payload?.retry).map(i=>i.payload.retry.status),['completed']);await shot('retry-recovered');
 step='diagnostics';await click('button[title="更多"]');await click('.agent-head-menu button','运行诊断');await wait(()=>q(()=>document.querySelector('[data-testid=agent-run-diagnostics]')?.innerText.includes('模型请求已恢复')),'diagnostic recovery available');
 equal('diag retains retry counts',await q(()=>document.querySelector('[data-testid=agent-run-diagnostics]').innerText.includes('2/5')),true);await shot('retry-diagnostics');
 await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await wait(()=>q(()=>!document.querySelector('[data-testid=agent-run-diagnostics]')),'diagnostic closed');
 writeFileSync(join(root,'finish'),'fixture final');await wait(async()=>{const s=await app.invoke('agentTasks.snapshot',task.taskId);return s.turns.some(t=>t.status==='completed');},'turn completed');
 step='reopen dark';await click('button[title="新建任务"]').catch(()=>{});await chooseTask(task,project);
 await app.cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'dark'}]});await wait(()=>q(()=>document.documentElement.classList.contains('ydark')),'dark');equal('reopened history hides recovered item',await q(()=>document.querySelectorAll('.agent-timeline .agent-retry-activity').length),0);await shot('retry-dark');
 equal('renderer errors',app.rendererErrors.length,0);complete=true;
}catch(e){report.failure={step,error:String(e?.message??e)};if(app)try{await shot('failure');report.dom=await q(()=>document.body.innerText.slice(-1200));}catch{}}
finally{if(app)try{await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false}).catch(()=>{});await quit();}catch(e){report.cleanupError=String(e);}
 if(listening){server.closeAllConnections();await new Promise(r=>server.close(r));}
 report.status=complete&&report.exits.every(e=>e.code===0)&&!report.cleanupError?'passed':'failed';report.finishedAt=new Date().toISOString();writeFileSync(join(root,'result.json'),JSON.stringify(report,null,2));console.log('B16_RETRY_RESULT',report.status,join(root,'result.json'),report.failure??'');
}
if(report.status!=='passed')process.exitCode=1;
