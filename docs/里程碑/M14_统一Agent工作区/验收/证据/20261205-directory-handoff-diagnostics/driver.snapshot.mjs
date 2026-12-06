import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdirSync,mkdtempSync,readFileSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openElectron,pause} from './harness.mjs';

const repo='/Users/liubu/hx/4.uprxiao/SmartDD-bugfix',base=realpathSync(dirname(fileURLToPath(import.meta.url)));
assert.match(base,/^\/private\/tmp\/willyou-b18-queue-[A-Za-z0-9]+$/);
const [exe,expectedHash,diagArg]=process.argv.slice(2);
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


const model='gpt-5.4',diag=diagArg==='diagnostics',endpoint='http://127.0.0.1:3425';
const report={root,home,data,cwd,executable,asar:actualHash,driverHash:sha(readFileSync(fileURLToPath(import.meta.url))),scope:'A: actual packaged App and UI; isolated HOME and synthetic Codex native protocol, offline isolated SQLite accepted receipt fixture; UI queue count, user preview and real queue continuation; B19 historical directory diagnostics and portable notices; no online model.',checks:[],actions:[],exits:[],rendererErrors:[],screenshots:[],providerRequests:[]};
console.log('B18_EVIDENCE',root,actualHash);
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




const composer='.agent-composer textarea',text='B18_OLD_USER_INPUT';
const seedFile=join(base,'queue-db-b19.py'), dbFile=join(data,'smartdd.db'),manifestFile=join(root,'seed.json'), nativeLog=join(root,'native-events.jsonl');
const dbAction=(operation,taskId)=>JSON.parse(execFileSync('python3',[seedFile,operation,dbFile,taskId,manifestFile,diag?'yes':'no'],{encoding:'utf8'}));
try{
 const fixtureCli=join(root,'codex'),fixtureJs=join(root,'fake-codex.cjs');
 writeFileSync(fixtureJs,readFileSync(join(base,'fake-codex.cjs')),{mode:0o700});
 writeFileSync(fixtureCli,'#!/bin/sh\nexec '+JSON.stringify(process.execPath)+' '+JSON.stringify(fixtureJs)+' "$@"\n',{mode:0o700});chmodSync(fixtureCli,0o700);
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(3425,'127.0.0.1',()=>{listening=true;resolve();});});await launch();await app.invoke('agents.refreshTools');const registered=await app.invoke('agents.customToolPath','codex',fixtureCli);assert(registered.tool?.installed);
 const provider=await app.invoke('agents.saveProvider',{name:'B18 synthetic loopback',preset:'magpie',endpoints:{responses:endpoint+'/v1',anthropic:endpoint+'/'},models:[{id:model,name:model,contextWindow:475000,codex:{reasoningLevels:['medium','high'],defaultReasoning:'medium',inputModalities:['text'],supportVerbosity:false}}]});
 const profile=await app.invoke('agents.save',{name:'B18 fixture Codex',toolId:registered.tool.id,source:'provider',providerId:provider.id,models:[model],defaultModel:model,isDefault:true});
 const project=await app.invoke('projects.create',{name:'B18 queue project',aliases:[],description:'synthetic fixture',rulesPath:null},[{label:'work',path:cwd}]);
 const task={...await app.invoke('agentTasks.create',{projectId:project.id,dirId:project.dirs[0].id,cwd,title:'B18 recovery fixture',profileId:profile.id,model,tier:'full'}),title:'B18 recovery fixture'};report.fixture={task:task.taskId};
 await identity();await app.cdp('Page.reload');await wait(()=>q(()=>!!document.querySelector('[data-testid=sidebar-project]')),'project UI gets fixture');await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});await chooseTask(task,project);
 step='send original conversation via UI';await click(composer);await app.cdp('Input.insertText',{text});await wait(()=>q((s,t)=>document.querySelector(s)?.value===t,composer,text),'composer input');
 await click('.agent-composer button[aria-label="发送"]');
 await wait(async()=>{const s=await app.invoke('agentTasks.snapshot',task.taskId);return s.turns.some(t=>t.status==='completed');},'original turn completed');
 await wait(()=>q(()=>document.querySelector('.agent-timeline')?.innerText.includes('B18_OLD_HISTORY')),'original conversation visible');await shot('original-history');
 await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});await quit();
 step='seed accepted queue only after process exit';const seed=dbAction('seed',task.taskId);report.seed=seed;
 equal('isolated native usage persisted',seed.usage,{usedTokens:20000,windowTokens:475000});
 equal('all seeded receipts accepted with exact source kinds',seed.receipts.map(r=>[r.sourceKind,r.status]),[...Array(13).fill(['notification','accepted']),...Array(2).fill(['user','accepted'])]);
 step='relaunch isolated accepted queue';await launch();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});await chooseTask(task,project);
 const initial=await wait(async()=>{const s=await app.invoke('agentTasks.snapshot',task.taskId);return s.status==='stopped'&&s.queuedTotal===15?s:null;},'paused mixed FIFO queue');
 equal('full FIFO total',initial.queuedTotal,15);
 equal('first bounded FIFO entry remains the host receipt',initial.queued[0].turnId,seed.receipts[0].turnId);
 equal('host FIFO head is noneditable',initial.queued[0].editable,false);
 equal('FIFO preview excludes later users',initial.queued.every(r=>r.sourceKind==='notification'),true);
 equal('accurate full child count beyond preview',initial.queuedChildResultCount,12);
 equal('separate other host count',initial.queuedOtherHostCount,1);
 equal('actual user queue total',initial.queuedUserTotal,2);
 equal('independent preview of both user receipts',initial.queuedUsers.map(r=>r.turnId),seed.receipts.slice(-2).map(r=>r.turnId));
 const queueView=()=>q(()=>{
   const timeline=document.querySelector('.agent-timeline'),queue=document.querySelector('.agent-queue');
   const child=[...document.querySelectorAll('.agent-timeline [role=status]')].find(e=>/^\d+ 条子任务结果待交接$/.test(e.innerText.trim()));
   const other=[...document.querySelectorAll('.agent-timeline [role=status]')].find(e=>/^\d+ 条宿主内部消息待处理$/.test(e.innerText.trim()));
   const pos=e=>{const r=e?.getBoundingClientRect();return r&&{x:r.x,y:r.y,w:r.width,h:r.height};};
   return {child:child?.innerText.trim()??null,other:other?.innerText.trim()??null,queue:!!queue,
    userRows:[...document.querySelectorAll('.agent-queue .agent-queue-text')].map(e=>e.innerText.trim()),
    queueHost:document.querySelectorAll('.agent-queue-host').length,oldNotice:document.body.innerText.includes('子任务结果已送达，主任务稍后继续')||document.body.innerText.includes('宿主通知已送达，任务稍后继续'),
    disabledSends:[...document.querySelectorAll('.agent-queue .agent-queue-send')].map(e=>e.disabled),
    deleteCount:document.querySelectorAll('.agent-queue [title="删除排队消息"]').length,
    positions:{child:pos(child),timeline:pos(timeline),queue:pos(queue),
      timelineContentX:timeline?timeline.getBoundingClientRect().x+parseFloat(getComputedStyle(timeline).paddingLeft):null,
      userRows:[...document.querySelectorAll('.agent-queue .agent-queue-entry')].map(pos)}};
 });
 const initialUI=await wait(async()=>{const v=await queueView();return v.child==='12 条子任务结果待交接'&&v.other==='1 条宿主内部消息待处理'&&v.userRows.length===2?v:null;},'full queue status initial render');
 report.initialUI=initialUI;
 equal('aggregate child and other-host lines appear inside timeline',[initialUI.child,initialUI.other],['12 条子任务结果待交接','1 条宿主内部消息待处理']);
 equal('queue renders only actual user text',initialUI.userRows,['B18_USER_QUEUE_1','B18_USER_QUEUE_2']);
 equal('host cards are absent from user queue',initialUI.queueHost,0);
 equal('no misleading delivered copy anywhere',initialUI.oldNotice,false);
 equal('both user direct-send controls disabled while FIFO head is a host',initialUI.disabledSends,[true,true]);
 equal('two user deletion controls remain',initialUI.deleteCount,2);
 equal('child status left edge matches timeline content',Math.abs(initialUI.positions.child.x-initialUI.positions.timelineContentX)<1,true);
 equal('user queue rows lie to right of timeline-left status',initialUI.positions.userRows.every(r=>r.x>initialUI.positions.child.x),true);
 equal('status precedes the bottom message queue',initialUI.positions.child.y<initialUI.positions.queue.y,true);
 const resume='.agent-composer button[aria-label="继续排队消息"]';
 await wait(async()=>await visible(resume)===1,'continue button visible');await shot('before-continue');
 if(diag){
  step='directory handoff diagnostics via UI';
  const allRows=await q(notices=>Object.fromEntries(Object.entries(notices).map(([k,id])=>{const e=document.querySelector('.agent-timeline [data-history-row="'+id+'"]');return[k,e?{summary:e.querySelector('summary')?.innerText.trim(),severity:e.className}:null];})),seed.notices);
  report.beforeDiagnosticsRows=allRows;
  equal('both seeded directory handoff items absent from timeline',[allRows.directory,allRows.directory2],[null,null]);
  equal('real guardian warning remains in timeline',allRows.guardian?.summary,'自动审核提示');
  equal('unknown notice remains in timeline with normal fallback label',allRows.unknown?.summary,'提示');
  equal('portable context recovery remains with meaningful title',allRows.portableContext?.summary,'原生会话安全恢复');
  equal('portable result recovery remains with meaningful title',allRows.portableResult?.summary,'已恢复待交接子任务结果');
  for(const [kind,detail] of Object.entries({guardian:'B19_GUARDIAN_WARNING_FIXTURE',unknown:'B19_UNKNOWN_FIXTURE',portableContext:'B19_PORTABLE_CONTEXT_RECOVERY_FIXTURE',portableResult:'B19_PORTABLE_RESULT_RECOVERY_FIXTURE'})){
    const row='.agent-timeline [data-history-row="'+seed.notices[kind]+'"]';
    await click(row+' summary');
    equal(kind+' detail retained in timeline',await q((s,t)=>document.querySelector(s)?.innerText.includes(t),row,detail),true);
    await click(row+' summary');
  }
  await shot('visible-real-and-recovery-notices');
  await click('button[title="更多"]');await click('.agent-head-menu button','运行诊断');
  await wait(()=>q(()=>!!document.querySelector('[data-testid=agent-run-diagnostics]')),'run diagnostics open');
  for(const [kind,detail] of Object.entries({directory:'B19_DIRECTORY_HANDOFF_FIXTURE；目录交接测试详情',directory2:'B19_SECOND_DIRECTORY_HANDOFF_FIXTURE；另一条交接明细'})){
    const notice='[data-testid=agent-run-diagnostics] [data-history-row="'+seed.notices[kind]+'"]';
    await click(notice+' summary');
    equal(kind+' diagnostic title and full detail retained',await q((s,t)=>{const el=document.querySelector(s);return el?.querySelector('summary')?.innerText.trim()==='目录交接'&&el.innerText.includes(t);},notice,detail),true);
  }
  equal('visible warning/unknown/recovery notices not reclassified into diagnostics',await q(notices=>['guardian','unknown','portableContext','portableResult'].every(k=>!document.querySelector('[data-testid=agent-run-diagnostics] [data-history-row="'+notices[k]+'"]')),seed.notices),true);
  await shot('directory-diagnostic');
  const close=await q(()=>{const dialog=document.querySelector('[data-testid=agent-run-diagnostics]')?.closest('[role=dialog]');return [...(dialog?.querySelectorAll('button')??[])].map(e=>({title:e.title,aria:e.getAttribute('aria-label'),text:e.innerText}));});
  report.diagnosticDialogButtons=close;
  await click('[role=dialog] button[aria-label="关闭"]');
  await wait(()=>q(()=>!document.querySelector('[data-testid=agent-run-diagnostics]')),'diagnostic dismissed');
 }
 const nativeBefore=readFileSync(nativeLog,'utf8').trim().split('\n').map(JSON.parse).filter(e=>e.method==='turn/start');
 equal('no queued message dispatched before explicit UI click',nativeBefore.length,1);
 equal('only initial user request sent',nativeBefore[0].input,'B18_OLD_USER_INPUT');
 step='actual UI click continue';await click(resume);
 const observations=[];
 const progress=await wait(async()=>{const s=await app.invoke('agentTasks.snapshot',task.taskId),v=await queueView();observations.push({status:s.status,total:s.queuedTotal,child:s.queuedChildResultCount,user:s.queuedUserTotal,other:s.queuedOtherHostCount,ui:v});
  return v.child==='11 条子任务结果待交接'&&v.userRows.length===2?v:null;},'child count actually decreases in UI after dispatch',25000);
 equal('visible child count decremented 12 to 11 with user rows still present',progress.child,'11 条子任务结果待交接');
 await shot('mid-dispatch');
 const finish=await wait(async()=>{const s=await app.invoke('agentTasks.snapshot',task.taskId),v=await queueView();observations.push({status:s.status,total:s.queuedTotal,child:s.queuedChildResultCount,user:s.queuedUserTotal,other:s.queuedOtherHostCount,ui:v});
  return seed.receipts.every(r=>s.turns.some(t=>t.turn_id===r.turnId&&t.status==='completed'))&&s.queuedTotal===0?s:null;
 },'all mixed FIFO receipts completed',160000);
 report.recoveryObservations=observations;
 equal('snapshot counts end at zero',[finish.queuedChildResultCount,finish.queuedOtherHostCount,finish.queuedUserTotal,finish.queuedTotal],[0,0,0,0]);
 const finalUI=await wait(async()=>{const v=await queueView();return !v.child&&!v.other&&!v.queue?v:null;},'both queue statuses disappear at zero');
 equal('queue statuses and entries hidden when empty',[finalUI.child,finalUI.other,finalUI.queue],[null,null,false]);
 equal('no old misleading copy after dispatch',finalUI.oldNotice,false);
 await wait(()=>q(()=>document.querySelector('.agent-timeline')?.innerText.includes('B18_RECOVERED_REPLY')&&document.querySelector('.agent-timeline')?.innerText.includes('B18_OLD_HISTORY')),'original and queue replies visible');
 if(diag){
  step='historical directory notices stay diagnostic after resuming queue';
  const postDirectory=await q(notices=>Object.fromEntries(Object.entries(notices).map(([k,id])=>[k,!!document.querySelector('.agent-timeline [data-history-row="'+id+'"]')])),seed.notices);
  equal('directory notices still hidden from timeline after FIFO resume',[postDirectory.directory,postDirectory.directory2],[false,false]);
  equal('warning, unknown and recovery notices still in history after FIFO resume',['guardian','unknown','portableContext','portableResult'].map(k=>postDirectory[k]),[true,true,true,true]);
 }
 await shot('after-continue');
 step='actual DB and native receipt proof';await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});await quit();
 const verified=dbAction('verify',task.taskId);report.verified=verified;
 const nativeEvents=readFileSync(nativeLog,'utf8').trim().split('\n').map(JSON.parse),turnCalls=nativeEvents.filter(e=>e.method==='turn/start');
 report.nativeEvents=nativeEvents;
 equal('native exact receipt order and no duplicates',turnCalls.slice(1).map(e=>e.clientInputId),seed.receipts.map(r=>r.clientInputId));
 equal('native initial + 15 queued calls; no child reruns',turnCalls.length,16);
 equal('native thread retained throughout FIFO dispatch',turnCalls.slice(1).every(e=>e.threadId===verified.nativeId),true);
 equal('original input text preserved at dispatch',turnCalls.slice(1).every((e,i)=>e.input.includes(seed.receipts[i].text)),true);
 equal('renderer errors',report.rendererErrors.length,0);complete=true;
}catch(e){report.failure={step,error:String(e?.message??e),stack:e?.stack};if(app)try{await shot('failure');report.dom=await q(()=>document.body.innerText.slice(-3000));}catch{}}
finally{if(app)try{await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false}).catch(()=>{});await quit();}catch(e){report.cleanupError=String(e);}
 if(listening){server.closeAllConnections();await new Promise(r=>server.close(r));}
 report.status=complete&&report.exits.every(e=>e.code===0)&&!report.cleanupError?'passed':'failed';report.finishedAt=new Date().toISOString();writeFileSync(join(root,'result.json'),JSON.stringify(report,null,2));console.log('B18_QUEUE_RESULT',report.status,join(root,'result.json'),report.failure??'');
}
if(report.status!=='passed')process.exitCode=1;
