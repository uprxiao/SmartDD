import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdirSync,mkdtempSync,readFileSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openElectron,pause} from '/private/tmp/willyou-b14-native-pane-j8dicL/harness.mjs';

const repo='/Users/liubu/hx/4.uprxiao/SmartDD-bugfix',base=realpathSync(dirname(fileURLToPath(import.meta.url)));
assert.match(base,/^\/private\/tmp\/willyou-b14-native-pane-[A-Za-z0-9]+$/);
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


const model='qa-b14-native-pane',port=3425,endpoint='http://127.0.0.1:'+port;
const report={root,home,data,cwd,executable,asar:actualHash,driverHash:sha(readFileSync(fileURLToPath(import.meta.url))),scope:'A: actual packaged App, fresh test home/userData, real CDP native child process width; synthetic Claude child records; no remote model.',checks:[],actions:[],exits:[],rendererErrors:[],screenshots:[],providerRequests:[]};
console.log('B14_EVIDENCE',root,actualHash);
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



const drawer='.agent-task-aux:has(> .agent-native-process)',layout='.agent-task-layout',mainPane='.agent-task-main',handle='[data-testid="agent-native-process-resizer"]';
function check(label,actual,expected){const passed=actual===expected;report.checks.push({label,actual,expected,passed});console.log(label,actual,expected,passed);}
function seed(task){
 execFileSync('python3',['-c',`
import json,pathlib,sqlite3,sys,re
root=pathlib.Path(sys.argv[1]).resolve(); base=pathlib.Path(sys.argv[2]).resolve()
assert re.fullmatch(r'/private/tmp/willyou-b14-native-pane-[A-Za-z0-9]+',str(base)) and root.parent==base and re.fullmatch(r'app-run-[A-Za-z0-9]+',root.name)
db=(root/'data'/'smartdd.db').resolve(); assert db.parent==root/'data' and db.is_file()
task=sys.argv[3]; c=sqlite3.connect(str(db)); c.execute('pragma foreign_keys=on')
assert c.execute('select count(*) from agent_items where task_id=?',(task,)).fetchone()==(0,)
turn='b14-turn'; now='2026-12-05T00:00:00.000Z'; end='2026-12-05T00:00:05.000Z'
c.execute("insert into agent_turns(turn_id,task_id,client_input_id,input_ref,source_kind,status,accepted_at,started_at,ended_at) values(?,?,?,?,'user','completed',?,?,?)",(turn,task,'b14-input',json.dumps({'text':'review'}),now,now,end))
for ordinal,(name,typ,data) in enumerate([
 ('b14-user','user_message',{'text':'分别复核两个文档。'}),
 ('b14-sub-a','subagent',{'name':'Agent','input':{'description':'Review M17 docs readiness'},'status':'completed','childLog':['第一条命令：读取合成文档','第二条命令：核对合成结果'],'childLogPreviewOnly':True,'output':'M17 复核结果'}),
 ('b14-sub-b','subagent',{'name':'Agent','input':{'description':'Review M18 docs readiness'},'status':'completed','childLog':['检查另一个合成文档'],'childLogPreviewOnly':True,'output':'M18 复核结果'}),
 ('b14-reply','assistant_message',{'text':'两个子 Agent 已复核文档。'})
],1):
 c.execute("insert into agent_items(item_id,task_id,turn_id,type,ordinal,revision,native_key,payload_ref,terminal_state,created_at,updated_at) values(?,?,?,?,?,1,?,?,'completed',?,?)",(name,task,turn,typ,ordinal,name,json.dumps(data,ensure_ascii=False),now,end))
c.commit();assert c.execute('pragma integrity_check').fetchone()==('ok',) and not list(c.execute('pragma foreign_key_check'));c.close()
`,root,base,task.taskId],{encoding:'utf8'});
}
async function measure(){
 return q((d,l,m,h)=>{const el=document.querySelector(d),container=document.querySelector(l),center=document.querySelector(m),sep=document.querySelector(h);
 if(!el||!container||!center)return null;const r=e=>{const v=e.getBoundingClientRect();return{x:v.x,y:v.y,width:v.width,height:v.height,right:v.right};};
 return {drawer:r(el),layout:r(container),main:r(center),handle:sep?{...r(sep),cursor:getComputedStyle(sep).cursor,now:Number(sep.getAttribute('aria-valuenow')),min:Number(sep.getAttribute('aria-valuemin')),max:Number(sep.getAttribute('aria-valuemax'))}:null};
 },drawer,layout,mainPane,handle);
}
async function drag(delta,{oldBoundary=false}={}){
 await identity();const metrics=await measure();assert(metrics);
 const target=metrics.handle??(oldBoundary?{x:metrics.drawer.x-2,y:metrics.drawer.y,width:4,height:metrics.drawer.height}:null);assert(target,'resize control missing');
 const x=target.x+target.width/2,y=target.y+target.height/2;
 const hit=await q((x,y)=>{const e=document.elementFromPoint(x,y);return e?{klass:e.className,role:e.getAttribute('role'),testId:e.getAttribute('data-testid')}:null;},x,y);
 if(!oldBoundary)assert.equal(hit?.testId,'agent-native-process-resizer');
 await q(()=>{const trace=[];const events=['pointerdown','gotpointercapture','pointermove','lostpointercapture','pointerup','pointercancel'];const record=e=>trace.push({type:e.type,x:e.clientX,buttons:e.buttons,target:e.target?.getAttribute('data-testid'),capture:typeof e.target?.hasPointerCapture==='function'&&e.target.hasPointerCapture(e.pointerId),ms:Math.round(performance.now())});for(const event of events)document.addEventListener(event,record,true);window.__b14Trace={stop:()=>{for(const event of events)document.removeEventListener(event,record,true);return trace;}};});
 await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});
 await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1});
 for(let i=1;i<=12;i++){const next=Math.max(2,Math.min(1438,x+delta*i/12));await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:next,y,button:'left',buttons:1});await pause(24);}
 const endX=Math.max(2,Math.min(1438,x+delta));await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:endX,y,button:'left',buttons:0,clickCount:1});
 await pause(100);const after=await measure(),trace=await q(()=>window.__b14Trace.stop());report.actions.push({type:'drag',delta,from:metrics,to:after,hit,trace});return {before:metrics,after,hit};
}
async function openChild(title){
 const s='.agent-subagent-card summary';
 await click(s,title);
 const card=await q(t=>[...document.querySelectorAll('.agent-subagent-card')].find(e=>e.querySelector('summary')?.innerText.trim()===t)?.dataset.historyRow,title);
 assert(card,'child row identity');
 await click('[data-history-row="'+card+'"] button.agent-older','查看过程');
 await wait(async()=>{const e=await q(()=>document.querySelector('.agent-native-heading h2')?.innerText);return e?.includes(title.replace('子 Agent ',''));},'child drawer opened');
}
async function chooseChild(title){
 const label='子 Agent '+title;
 const cards=await q(()=>[...document.querySelectorAll('.agent-subagent-card summary')].map(e=>({text:e.innerText.trim(),id:e.closest('details')?.dataset.historyRow,open:e.closest('details')?.open})));
 const card=cards.find(v=>v.text.includes(label));assert(card,'target child card: '+JSON.stringify(cards));
 if(!card.open)await click('[data-history-row="'+card.id+'"] summary');
 await click('[data-history-row="'+card.id+'"] button.agent-older');
 await wait(()=>q(t=>document.querySelector('.agent-native-heading h2')?.textContent===t,title),'child drawer opened');
}
try{
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>{listening=true;resolve();});});assert.equal(server.address().address,'127.0.0.1');
 const fixtureCli=join(root,'claude');writeFileSync(fixtureCli,'#!/bin/sh\nif [ "$1" = "--version" ]; then printf "%s\\n" "2.1.334 (Claude Code)"; exit 0; fi\nexit 1\n',{mode:0o700});chmodSync(fixtureCli,0o700);
 report.fixtureCli={path:fixtureCli,scope:'version only; every other invocation exits 1'};
 await launch();await app.invoke('agents.refreshTools');const registered=await app.invoke('agents.customToolPath','claude',fixtureCli);assert(registered.tool?.installed);
 const provider=await app.invoke('agents.saveProvider',{name:'B14 QA loopback',preset:'magpie',endpoints:{responses:endpoint+'/v1',anthropic:endpoint+'/'},models:[{id:model,name:model}]});
 const profile=await app.invoke('agents.save',{name:'B14 QA Claude',toolId:registered.tool.id,source:'provider',providerId:provider.id,models:[model],defaultModel:model,isDefault:true});
 const project=await app.invoke('projects.create',{name:'B14 isolated child layout',aliases:[],description:'synthetic fixture only',rulesPath:null},[{label:'work',path:cwd}]);
 const task={...await app.invoke('agentTasks.create',{projectId:project.id,dirId:project.dirs[0].id,cwd,title:'B14 Child Process',profileId:profile.id,model,tier:'ask'}),title:'B14 Child Process'};report.fixture={task,projectId:project.id};
 await quit();step='seed synthetic Claude child records';seed(task);await launch();await chooseTask(task,project);
 const snap=await app.invoke('agentTasks.snapshot',task.taskId);check('Claude SDK driver selected',snap.selection.driverId,'claude-sdk');
 const close='button[title="收起右侧面板"]';if(await visible('[data-testid="agent-workspace-panel"]'))await click(close);
 step='open child process';await wait(async()=>await visible('.agent-work-head')===1,'work heading');
 const expanded=await q(()=>document.querySelector('.agent-work-head')?.getAttribute('aria-expanded'));
 if(expanded!=='true')await click('.agent-work-head');
 await chooseChild('Review M17 docs readiness');
 const initial=await measure();report.initial=initial;await shot('before-drag');
 check('resize control present',!!initial.handle,true);check('resize cursor',initial.handle?.cursor,'col-resize');check('default pane width',Math.round(initial.drawer.width),336);
 step='drag boundary left';const left=await drag(-160,{oldBoundary:!initial.handle});
 check('drag increases process pane width',left.after.drawer.width-left.before.drawer.width>100,true);
 check('main width decreases correspondingly',left.before.main.width-left.after.main.width>100,true);
 await shot('wider');
 if(initial.handle){
  step='drag boundary right';const right=await drag(100);check('drag right shrinks pane',right.before.drawer.width-right.after.drawer.width>60,true);await shot('narrower');
  step='drag limits';const max=await drag(-1400);check('wide end respects maximum',Math.abs(max.after.drawer.width-max.after.handle.max)<=1,true);
  check('wide end preserves chat area',max.after.main.width>=239,true);
  const min=await drag(1600);check('narrow end respects minimum',Math.abs(min.after.drawer.width-min.after.handle.min)<=1,true);
  step='custom width and reopen';const restored=await drag(-220);const chosen=Math.round(restored.after.drawer.width);
  await click('button[aria-label="关闭过程"]');await wait(async()=>await visible(handle)===0,'closed handle gone');
  await chooseChild('Review M17 docs readiness');check('same child reopened retains width',Math.round((await measure()).drawer.width),chosen);
  await chooseChild('Review M18 docs readiness');check('switch child retains width',Math.round((await measure()).drawer.width),chosen);
  const filePrefs=await q(()=>[localStorage.getItem('willyou-file-panel-width'),localStorage.getItem('willyou-directory-panel-width')]);
  step='ordinary file panel is independent';await click('button[title="打开右侧面板"]');await wait(async()=>await visible('[data-testid="agent-workspace-panel"]')===1,'file panel visible');
  const separate=await measure();check('native and file dividers coexist',await visible('.m9-panel-resizer')===1&&!!separate.handle,true);
  check('file panel preference unchanged',JSON.stringify(await q(()=>[localStorage.getItem('willyou-file-panel-width'),localStorage.getItem('willyou-directory-panel-width')])),JSON.stringify(filePrefs));
  await click('button[title="收起右侧面板"]');await wait(async()=>await visible('[data-testid="agent-workspace-panel"]')===0,'file panel hidden');
  await wait(async()=>Math.abs((await measure()).drawer.width-chosen)<2,'desired width restored after file pane');
  check('file pane close restores desired width',Math.round((await measure()).drawer.width),chosen);
  step='narrow viewport';await app.cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'dark'}]});
  await wait(()=>q(()=>document.documentElement.classList.contains('ydark')),'dark theme');
  const want=await drag(-250);const wantWidth=Math.round(want.after.drawer.width);
  await app.cdp('Emulation.setDeviceMetricsOverride',{width:1000,height:760,deviceScaleFactor:1,mobile:false});
  await wait(async()=>{const m=await measure();return m.layout.width<want.after.layout.width&&m.drawer.width<=m.handle.max+1;},'narrow viewport clamp');
  const narrow=await measure();check('narrow viewport retains visible main',narrow.main.width>0,true);await shot('dark-narrow');
  await app.cdp('Emulation.setDeviceMetricsOverride',{width:Math.min(1440,report.window.bounds.width),height:Math.min(900,report.window.bounds.height),deviceScaleFactor:1,mobile:false});
  await wait(async()=>Math.abs((await measure()).drawer.width-wantWidth)<2,'full viewport restores requested width');
  check('width restores when viewport grows',Math.round((await measure()).drawer.width),wantWidth);
 }
 check('renderer errors',app.rendererErrors.length,0);check('no model POST',report.providerRequests.filter(v=>v.method==='POST').length,0);
 complete=report.checks.every(c=>c.passed);if(!complete)report.failure={step:'drag assertion',error:'width unchanged'};
}catch(e){report.failure={step,error:String(e?.stack??e)};if(app)try{await shot('99-failure');report.dom=await q(()=>document.body.innerText.slice(-2000));}catch{}}
finally{
 if(app)try{await quit();}catch(e){report.cleanupError=String(e);}
 if(listening){server.closeAllConnections();await new Promise(r=>server.close(r));}
 report.status=complete&&report.exits.length===2&&report.exits.every(e=>e.code===0)&&!report.cleanupError&&!report.rendererErrors.length?'passed':'failed';
 report.finishedAt=new Date().toISOString();writeFileSync(join(root,'result.json'),JSON.stringify(report,null,2));console.log('B14_RESULT',report.status,join(root,'result.json'),report.failure??'');
}
if(report.status!=='passed')process.exitCode=1;
