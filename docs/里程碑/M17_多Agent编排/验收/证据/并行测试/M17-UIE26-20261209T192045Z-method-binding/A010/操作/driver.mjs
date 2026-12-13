import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {createConnection} from 'node:net';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './geometry.mjs';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.match(root,/^\/private\/tmp\/willyou-a010-actions\.[A-Za-z0-9]{8}$/);
assert.equal(root,'/private/tmp/willyou-a010-actions.BxgoFyzH');
const repo=join(root,'source'), evidence=join(root,'evidence');
const verificationPath='/private/tmp/willyou-a027-git-source.7wgseCP4/package-verification.json';
const verified=JSON.parse(readFileSync(verificationPath));
const exe=realpathSync(join(verified.appPath,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(verified.appPath,'Contents/Resources/app.asar'));
const helper=realpathSync(join(verified.appPath,'Contents/Resources/native/willyou-process-identity'));
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const executableSha256='740a03fd8fef0c74cba417b3e5a20fde18d567802dc9e6b5a652850427a8258b';
assert.equal(verified.asarSha256,'57e8f6fb734a4cd03e28fc6e477df6426600c99d833118d1d42e232ef0578ef1');
assert.equal(sha(asar),verified.asarSha256);
assert.equal(sha(exe),executableSha256);
assert.equal(sha(helper),verified.native['native/willyou-process-identity']);
const {openElectron,pause}=await import(pathToFileURL(join(repo,'scripts/lib/electron-harness.mjs')).href);
const trusted=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const home=join(root,'home'), cli=join(root,'cli'), userData=join(root,'userData'), tmp=join(root,'tmp');
for(const path of [home,cli,userData,tmp])assert.equal(realpathSync(path),path);
assert.equal(process.env.HOME,home);
assert.equal(process.env.TMPDIR,tmp);
assert.equal(process.env.WY_A010_RUN,'isolated-only');
assert(Object.keys(process.env).every(k=>['PATH','HOME','TMPDIR','LANG','LC_ALL','__CF_USER_TEXT_ENCODING','WY_A010_RUN'].includes(k)));
const verificationSha256=sha(verificationPath);
const seed=JSON.parse(readFileSync(join(evidence,'seed.json')));
const scope=seed.scenario,{W1,W2,W3,WB}=scope;
const initial=seed.attempts['original-author'],rework=seed.attempts['rework-author'],w2Attempt=seed.attempts['sibling-two-author'];
assert.equal(seed.caseId,'M17-A010');
assert(seed.allPhysicalCarriersClosed&&W1.id!==W2.id&&W1.runId!==W2.runId&&WB.projectId!==W1.projectId&&W1.projectId===W2.projectId);
assert.equal(initial.taskId,rework.taskId);assert.notEqual(initial.runId,rework.runId);assert.notEqual(initial.turnId,rework.turnId);
assert.notEqual(initial.taskId,w2Attempt.taskId);
const database=join(userData,'smartdd.db');
const identity=path=>{const s=statSync(path);return {device:s.dev,inode:s.ino};};
const saveJSON=(name,payload)=>writeFileSync(join(evidence,name+'.json'),JSON.stringify(payload,null,2)+'\n',{mode:0o600});
const guardedEnv={
 HOME:home,CFFIXED_USER_HOME:home,USERPROFILE:cli,SMARTDD_CLI_HOME:cli,SMARTDD_USER_DATA:userData,TMPDIR:tmp,
 XDG_CONFIG_HOME:join(cli,'config'),XDG_DATA_HOME:join(cli,'data'),XDG_CACHE_HOME:join(cli,'cache'),
 CODEX_HOME:join(cli,'.codex'),CLAUDE_CONFIG_DIR:join(cli,'.claude'),ZDOTDIR:cli,DISABLE_AUTOUPDATER:'1',
 GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',
 HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1',
};
const result={case:'M17-A010',step:3,build:{commit:verified.commit,asarSha256:verified.asarSha256,executableSha256,verificationSha256},
 root,mode:process.argv[2],startedAt:new Date().toISOString(),input:[],shots:[],steps:[],sessions:[]};
const coldOnly=['--cold-preflight','--cold-only'].includes(result.mode);
const save=()=>saveJSON(coldOnly?'cold-result':'result',result);
const step=(name,payload)=>{result.steps.push({name,payload});save();console.log(name,JSON.stringify(payload).slice(0,1400));};
const inspect=()=>JSON.parse(execFileSync('/usr/bin/python3',[join(root,'audit.py')],{encoding:'utf8',timeout:8000}));
const diskAtStart=inspect();
const initialEvidence=JSON.parse(readFileSync(join(evidence,'preflight.json')));
const preflight=coldOnly?initialEvidence.closedReadonlyBaseline:diskAtStart;
const actualFirst=coldOnly?JSON.parse(readFileSync(join(evidence,'result.json'))):null;
const closedFirst=coldOnly?JSON.parse(readFileSync(join(evidence,'closed-first-original.json'))):null;
assert.equal(database,seed.db);
if(!coldOnly)assert.equal(seed.dbSha256,sha(database));
assert.equal(preflight.runs.filter(r=>[W1.runId,W2.runId].includes(r.id)&&r.state==='running').length,2);
assert.equal(preflight.protected.bot_group_messages.rows,5);
assert.equal(preflight.protected.bot_work_decisions.rows,2);
if(result.mode==='--preflight'){
 saveJSON('preflight',{root,build:result.build,database:identity(database),databaseSha256:sha(database),workScope:scope,closedReadonlyBaseline:preflight,startedApp:false});
 console.log(JSON.stringify({root,build:result.build,databaseSha256:sha(database),workIds:Object.fromEntries(Object.entries(scope).map(([k,v])=>[k,v.id])),startedApp:false}));process.exit(0);
}
if(coldOnly){
 const past=actualFirst.sessions[0];
 assert.equal(actualFirst.sessions.length,1);assert.equal(actualFirst.steps.length,2);assert.equal(actualFirst.input.length,10);
 assert.equal(actualFirst.failure.message.includes('7 !== 5'),true);
 assert.deepEqual(past.exit,{pid:past.owner.pid,code:0,signal:null});
 assert.equal(past.processAfter.state,'stopped');assert.equal(past.portAfter,'ECONNREFUSED');assert(past.noWal);
 assert.equal(actualFirst.dialog.accepted,true);assert.equal(actualFirst.dialog.event.frameId,past.target);
 assert.deepEqual(diskAtStart,closedFirst);
 if(result.mode==='--cold-only'){
  const pin=JSON.parse(readFileSync(join(evidence,'cold-preflight.json')));
  assert.equal(sha(database),pin.databaseSha256);assert.deepEqual(identity(database),pin.identity);
  assert(!existsSync(join(evidence,'cold-result.json')),'Do not overwrite a previous cold attempt');
 }
}else{
 assert.equal(result.mode,'--execute');
 assert(!existsSync(join(evidence,'result.json')),'One actual App execution per test copy');
 assert.deepEqual(preflight,initialEvidence.closedReadonlyBaseline);
}
let app, owner, target, dbIdentity, current;
const who=pid=>JSON.parse(execFileSync(helper,[String(pid)],{encoding:'utf8',timeout:4000}));
async function guard(){
 assert(app&&owner&&current);
 assert.equal(app.processId,owner.pid);assert.deepEqual(who(owner.pid),owner);
 assert.deepEqual(identity(database),dbIdentity);
 const now=(await app.cdp('Target.getTargetInfo')).targetInfo;
 assert.equal(now.targetId,target);assert.equal(now.type,'page');assert.equal(now.url,trusted);
}
async function obs(fn,...args){await guard();return app.evaluate(expression(fn,...args));}
async function input(name,args){await guard();return app.cdp('Input.'+name,args);}
async function until(read,predicate,why,ms=12000){
 let value;const end=Date.now()+ms;
 while(Date.now()<end){value=await read();if(predicate(value))return value;await pause(85);}
 throw Error(why+' timed out: '+JSON.stringify(value)?.slice(0,1800));
}
async function click(spec){
 const initial=await until(async()=>{
  const p=await obs(locate,spec);
  if(!p.clickable&&p.scroll)await input('dispatchMouseEvent',{type:'mouseWheel',x:p.scroll.x,y:p.scroll.y,deltaX:0,deltaY:p.scroll.delta});
  if(p.hover)await input('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
  return p;
 },p=>p.clickable,'Visible enabled control '+JSON.stringify(spec));
 const stable=await stableHoverPoint({initial,measure:p=>obs(locate,spec,p),move:p=>input('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y})});
 assertFinalStablePoint(stable,await obs(locate,spec,stable.point));
 const {x,y}=stable.point;
 for(const type of ['mousePressed','mouseReleased'])await input('dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
 result.input.push({pid:owner.pid,selector:spec,x,y});save();
}
const btn=(text,selector='button')=>click({selector,text});
async function textAt(selector,part){return until(()=>obs(s=>document.querySelector(s)?.innerText??'',selector),value=>value.includes(part),'Visible '+part);}
async function screenshot(name){
 await guard();
 const file=join(evidence,name+'.png');await app.screenshot(file);
 result.shots.push({name,sha256:sha(file)});save();
}
const readOnlyNames=new Set(['botWorks.get','botWorks.list','botWorks.requirementHistory','botWorks.launchHistory','botPlans.current','botPlans.history','botExecution.attempts','botGroup.list','agentTasks.list']);
async function readOnly(name,...args){assert(readOnlyNames.has(name));await guard();return app.invoke(name,...args);}
const workScope=w=>({projectId:w.projectId,teamId:w.teamId,workId:w.id,origin:{kind:'group',groupId:w.groupId}});
const listScope=w=>({projectId:w.projectId,teamId:w.teamId,groupId:w.groupId});
const exactRow=w=>readOnly('botWorks.get',workScope(w));
async function start(name){
 const wrapper=realpathSync(join(root,'launch.sh'));
 app=await openElectron({userData,executable:wrapper,cwd:repo,inspectMain:true,env:guardedEnv});
 owner=who(app.processId);assert.equal(owner.state,'running');
 target=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
 dbIdentity=identity(database);
 const launch=await app.mainEvaluate(expression(targetId=>{
  const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
  return {pid:process.pid,exe:process.execPath,home:process.env.HOME,cli:process.env.SMARTDD_CLI_HOME,userData:E.app.getPath('userData'),
   packaged:E.app.isPackaged,url:E.webContents.fromDevToolsTargetId(targetId)?.getURL(),
   switches:process.argv.filter(a=>/^--(?:proxy|host-resolver|remote-debugging)/.test(a)),updateDisabled:process.env.DISABLE_AUTOUPDATER,
   displays:E.screen.getAllDisplays().map(d=>d.bounds),windows:E.BaseWindow.getAllWindows().map(w=>({visible:w.isVisible(),bounds:w.getBounds()}))};
 },target),{label:'a010-verified-private-instance',synchronous:true});
 assert.equal(launch.pid,owner.pid);assert.equal(realpathSync(launch.exe),exe);assert.equal(launch.home,home);assert.equal(launch.cli,cli);
 assert.equal(launch.userData,userData);assert.equal(launch.packaged,true);assert.equal(launch.url,trusted);assert.equal(launch.updateDisabled,'1');
 assert(launch.switches.includes('--proxy-server=http://127.0.0.1:1'));
 assert(launch.switches.includes('--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'));
 assert(launch.switches.includes('--remote-debugging-address=127.0.0.1'));
 const port=Number(launch.switches.find(a=>a.startsWith('--remote-debugging-port='))?.split('=')[1]);
 assert(Number.isSafeInteger(port)&&port>1024);
 assert(launch.windows.some(w=>w.visible&&launch.displays.some(d=>w.bounds.x<d.x+d.width&&d.x<w.bounds.x+w.bounds.width&&w.bounds.y<d.y+d.height&&d.y<w.bounds.y+w.bounds.height)));
 current={name,owner,port,target,dbIdentity,launch,http:[]};result.sessions.push(current);save();
 console.log('ACTUAL',JSON.stringify({name,pid:owner.pid,port,target,root,launch:launch.windows}));
 await guard();await app.cdp('Network.enable');
 app.onCDP('Network.requestWillBeSent',event=>{
  const u=new URL(event.request.url);
  if(u.protocol==='http:'||u.protocol==='https:')current.http.push({origin:u.origin,method:event.request.method});
 });
 await app.waitFor('Boolean(document.querySelector("[data-testid=nav-home]") && window.electronAPI)',12000);
}
const closedPort=port=>new Promise((resolve,reject)=>{
 const s=createConnection({host:'127.0.0.1',port});
 s.setTimeout(2000,()=>{s.destroy();reject(Error('Port close audit timed out'));});
 s.on('connect',()=>{s.destroy();reject(Error('Original debug port still listening'));});
 s.on('error',error=>error.code==='ECONNREFUSED'?resolve(error.code):reject(error));
});
async function stop(){
 if(!app)return;
 const a=app, session=current, pid=a.processId;
 try{
  assert(session);await guard();
  const tasks=await readOnly('agentTasks.list');
  assert.equal(tasks.filter(t=>['working','waiting'].includes(t.status)).length,0,'Never confirm native quit against active task');
  session.quit=await a.mainEvaluate(expression(owned=>{
   const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
   if(E.app.getPath('userData')!==owned)throw Error('Wrong own test instance');
   setTimeout(()=>E.app.quit(),80);return true;
  },userData),{label:'a010-quit-only-owned-instance',synchronous:true});
  session.exit=await a.waitForExit(25000);
  assert.deepEqual(session.exit,{pid,code:0,signal:null});
 }finally{
  writeFileSync(join(evidence,'instance-'+pid+'.log'),a.logs(),{mode:0o600});
  const targetErrors=a.rendererErrors;
  await a.close();
  app=undefined;
  if(session){
   session.rendererErrors=targetErrors;
   session.processAfter=who(pid);
   assert.equal(session.processAfter.state,'stopped');
   session.portAfter=await closedPort(session.port);assert.equal(session.portAfter,'ECONNREFUSED');
   session.noWal=!existsSync(database+'-wal')&&!existsSync(database+'-shm');
   assert(session.noWal);
   assert.deepEqual(session.http,[]);
   save();
  }
  current=undefined;
 }
}

const workRoot='[data-testid="bot-group"]';
const titleSelector=workRoot+' .wy-bot-detail-head h2';
const statusSelector=workRoot+' .wy-bot-detail-head .wy-bot-status';
const requirement='[data-testid="bot-requirement-card"]';
const groupMessages='[data-testid="bot-group-messages"]';
const names={project:'A010 Team A',other:'A010 Team B'};
const reason='A010 仅暂停 W1 的独立宿主决策。';
const confirmation='取消此未受理 Work？原需求和历史会保留。';
const workRecords=[W1,W2,W3,WB];
const snapRows=()=>Promise.all(workRecords.map(exactRow));

async function goTeam(w){
 await click({selector:'[data-testid="sidebar-project"][data-project-id='+JSON.stringify(w.projectId)+'] [data-testid="sidebar-project-team"]'});
 await textAt(workRoot+' h1',names[w.projectId]);
}
async function chooseWork(w,expected=w.state){
 await click({selector:'.wy-bot-work-list button',childSelector:'strong',childText:w.title});
 await until(()=>obs((s,wanted,id)=>{
   const h=document.querySelector(s),active=document.querySelector('.wy-bot-work-list button[data-active="true"] strong');
   return h?.textContent?.trim()===wanted&&active?.textContent?.trim()===wanted&&h.parentElement.innerText.includes(id.slice(0,12));
 },titleSelector,w.title,w.id),Boolean,'visible exact Work '+w.title);
 const row=await exactRow(w);
 assert.equal(row.id,w.id);assert.equal(row.projectId,w.projectId);assert.equal(row.teamId,w.teamId);
 assert.equal(row.requirement.id,w.requirementId);assert.equal(row.requirement.digest,w.requirementDigest);
 assert.equal(row.run?.id??null,w.runId);assert.equal(row.state,expected);
 return row;
}
async function oneMessage(w){
 const body=await until(()=>obs(s=>{
   const card=document.querySelector(s),items=[...(card?.querySelectorAll('article.wy-bot-real-message .wy-bot-message-text')??[])].map(e=>e.innerText.trim());
   return {heading:card?.querySelector('h3')?.textContent,items};
 },groupMessages),v=>v.heading==='当前 Work 消息'&&v.items.includes(w.text),'actual scoped Work messages '+w.title);
 assert.deepEqual(body.items,[w.text]);
 assert.deepEqual((await readOnly('botGroup.list',{...listScope(w),workId:w.id})).items,[w.message]);
 return body;
}
async function viewStatus(state){
 return until(()=>obs(s=>{
  const x=document.querySelector(s);return {state:x?.dataset.state,text:x?.innerText};
 },statusSelector),x=>x.state===state,'Actual displayed Work status '+state);
}
async function pauseOnlyW1(before){
 assert.equal(before.id,W1.id);
 if(before.run.state!=='awaiting-continue'){
  step('Pause not attempted: original Work is not in awaiting-continue',{state:before.run.state,expected:'awaiting-continue'});
  return false;
 }
 await chooseWork(W1);
 const current=await viewStatus('awaiting-continue');
 await click({selector:workRoot+' .wy-bot-detail-head button[aria-label="工作信息"]'});
 const field={selector:workRoot+' .wy-bot-work-detail input',label:'控制原因（真实宿主决策）'};
 await click(field);
 const active=()=>obs(label=>{
  const a=document.activeElement;
  return a instanceof HTMLInputElement&&a.closest('label')?.querySelector(':scope > span')?.textContent===label?a.value:null;
 },field.label);
 assert.equal(await active(),'');
 await input('insertText',{text:reason});
 assert.equal(await active(),reason);
 result.input.push({pid:owner.pid,method:'insertText',label:field.label,reason});save();
 await screenshot('01-w1-awaiting-before-explicit-pause');
 await btn('暂停',workRoot+' .wy-bot-work-detail button');
 const after=await until(()=>exactRow(W1),x=>x.run?.state==='paused','Only W1 durable transition to paused');
 assert.deepEqual(after,{...before,run:{...before.run,state:'paused',version:before.run.version+1}});
 await viewStatus('paused');
 const msg=await oneMessage(W1);await screenshot('02-w1-explicit-pause');
 step('A010 step3 real W1 pause while awaiting continue creates distinct updated version and state',{original:current,workId:W1.id,runId:before.run.id,before:before.run,after:after.run,msg});
 return true;
}
async function confirmOriginalDraft(){
 const box=await chooseWork(W3);assert.equal(box.run,null);assert.equal(box.confirmation,null);
 await viewStatus('draft');await oneMessage(W3);
 await screenshot('03-w3-before-original-confirm');
 await guard();await app.cdp('Page.enable');
 const ownPage=target,ownPid=owner.pid;
 let received=false, unsubscribe, timeout;
 const submitted=new Promise((resolve,reject)=>{
  timeout=setTimeout(()=>reject(Error('No matching JS confirmation event from this owned target')),8000);
  unsubscribe=app.onCDP('Page.javascriptDialogOpening',async event=>{
   if(received)return;
   received=true;
   clearTimeout(timeout);
   const payload={event,target:ownPage,pid:ownPid};
   result.dialog=payload;save();
   try{
    assert.equal(event.type,'confirm');assert.equal(event.message,confirmation);
    assert.equal(event.url,trusted);
    assert.equal(target,ownPage);assert.equal(owner.pid,ownPid);
    await guard();
    await app.cdp('Page.handleJavaScriptDialog',{accept:true});
    payload.accepted=true;save();
    resolve(payload);
   }catch(e){payload.error=String(e);save();reject(e);}
  });
 });
 try{
  await Promise.all([btn('取消工作',requirement+' button'),submitted]);
 }finally{clearTimeout(timeout);unsubscribe?.();}
 const after=await until(()=>exactRow(W3),x=>x.state==='cancelled','W3 cancellation must persist');
 assert.deepEqual(after,{...box,state:'cancelled'});
 await viewStatus('cancelled');
 await oneMessage(W3);
 const launch=await readOnly('botWorks.launchHistory',workScope(W3));assert.deepEqual(launch,[]);
 await screenshot('04-w3-cancelled-retains-original-demand-and-message');
 step('A010 step3 real W3 cancelled on its exact scoped browser dialog and original Work', {before:box,after,dialog:result.dialog,launch});
 return after;
}
async function cancelledHistory(){
 await goTeam(W3);
 await chooseWork(W3,'cancelled');
 await viewStatus('cancelled');
 await textAt(requirement,'需求确认稿 · V1');
 await textAt(requirement,W3.title);
 await textAt(requirement,W3.requirementDigest.slice(0,14));
 await btn('历史',requirement+' button');
 const original=await until(()=>obs(s=>{
  const card=document.querySelector(s),sel=card?.querySelector('label:has(> select) select');
  return sel?{selected:sel.selectedOptions[0]?.textContent,edit:[...card.querySelectorAll('button')].some(x=>['修改需求','取消工作','确认此需求版本'].includes(x.textContent.trim()))}:null;
 },requirement),v=>v?.selected==='当前 V1','cancelled exact read-only demand history selector');
 assert.equal(original.edit,false);
 const history=await readOnly('botWorks.requirementHistory',workScope(W3));
 assert.equal(history.length,1);assert.equal(history[0].id,W3.requirementId);assert.equal(history[0].digest,W3.requirementDigest);
 assert.deepEqual(await readOnly('botWorks.launchHistory',workScope(W3)),[]);
 const msg=await oneMessage(W3);await screenshot('05-cold-w3-original-cancelled-and-v1-history');
 step('Cold process reads original cancelled W3 exact historical revision, body and its one group message',{history,original,msg});
}
function checkClosed(after,paused){
 const {bot_works:_,bot_work_decisions:__,...untouched}=after.protected;
 const {bot_works:___,bot_work_decisions:____,...baseline}=preflight.protected;
 assert.deepEqual(untouched,baseline);
 assert.deepEqual(after.markers,preflight.markers);
 assert.deepEqual(after.workRows,preflight.workRows.map(row=>row.id===W3.id?{...row,state:'cancelled'}:row));
 assert.deepEqual(after.decisionRows.slice(0,preflight.decisionRows.length),preflight.decisionRows);
 const decisions=after.decisionRows.slice(preflight.decisionRows.length);
 assert.equal(decisions.length,paused?1:0);
 if(paused){
  const [d]=decisions,k=JSON.parse(d.input_json),r=JSON.parse(d.receipt_json);
  assert.equal(d.work_run_id,W1.runId);assert.equal(d.action,'pause');
  assert.equal(k.workId,W1.id);assert.equal(k.workRunId,W1.runId);assert.equal(k.clientRequestId,d.request_key);
  assert.equal(r.id,d.id);assert.equal(r.state,'paused');assert.equal(r.reason,reason);assert.equal(r.pendingDrain,false);
  const original=preflight.runs.find(x=>x.id===W1.runId);
  assert.equal(r.version,original.version+2);assert.equal(k.expectedVersion,original.version+1);
 }
 assert.deepEqual(after.runs,preflight.runs.map(r=>r.state!=='running'?r:{...r,state:paused&&r.id===W1.runId?'paused':'awaiting-continue',version:r.version+(paused&&r.id===W1.runId?2:1)}));
 assert.equal(after.runs.some(x=>x.work_id===W3.id),false);
 assert.deepEqual(after.events.slice(0,preflight.events.length),preflight.events);
 const additions=after.events.slice(preflight.events.length);
 const startup=additions.filter(x=>x.kind==='work-waits-explicit-continue');
 const cancel=additions.filter(x=>x.kind==='draft-cancelled');
 const pauseEvents=additions.filter(x=>x.kind==='work-user-decision');
 assert.equal(startup.length,preflight.runs.filter(r=>r.state==='running').length);
 assert(startup.every(x=>x.authority==='host'&&x.causation_id==='restart:'+x.work_run_id));
 assert.equal(cancel.length,1);assert.equal(cancel[0].work_id,W3.id);assert.equal(cancel[0].work_run_id,null);
 assert.equal(cancel[0].authority,'local-user');assert.equal(cancel[0].causation_id,W3.requirementId);
 assert.deepEqual(JSON.parse(cancel[0].payload_json),{revisionId:W3.requirementId});
 assert.equal(pauseEvents.length,paused?1:0);
 if(paused){
  assert.equal(pauseEvents[0].authority,'local-user');assert.equal(pauseEvents[0].work_id,W1.id);
  assert.equal(pauseEvents[0].work_run_id,W1.runId);assert.equal(pauseEvents[0].causation_id,decisions[0].id);
  assert.equal(JSON.parse(pauseEvents[0].payload_json).action,'pause');
 }
 const observations=additions.filter(x=>x.kind==='node-gate-observed');
 assert.equal(observations.length,paused?2:0);
 if(paused){
  const a=seed.attempts['independent-reviewer'];
  for(const observation of observations){
   assert.equal(observation.authority,'host');assert.equal(observation.work_id,W1.id);assert.equal(observation.work_run_id,W1.runId);
   const payload=JSON.parse(observation.payload_json);
   assert.deepEqual(payload.validation,[]);assert.deepEqual(payload.artifacts,[]);assert.deepEqual(payload.gates,[]);
   if(payload.nodeKey==='after'){
    assert.equal(observation.causation_id,'after');assert.equal(payload.attemptId,null);
    assert.equal(payload.status,'NOT_EXECUTED');assert.equal(payload.reason,'尚无实际尝试');
   }else{
    assert.equal(payload.nodeKey,'review');assert.equal(observation.causation_id,a.attemptId);assert.equal(payload.attemptId,a.attemptId);
    assert.equal(payload.status,'BLOCKED');assert.equal(payload.reason,'上游产物版本已过期');
   }
  }
  assert.deepEqual(observations.map(x=>JSON.parse(x.payload_json).nodeKey).sort(),['after','review']);
 }
 assert.equal(additions.length,startup.length+cancel.length+pauseEvents.length+observations.length);
 return {immutableTables:Object.keys(untouched),startup,cancel,pauseEvents,observations,decisions};
}
if(result.mode==='--cold-preflight'){
 const verified=checkClosed(closedFirst,true);
 saveJSON('cold-preflight',{root,identity:identity(database),databaseSha256:sha(database),verified,startedApp:false});
 console.log(JSON.stringify({root,databaseSha256:sha(database),actualFirstExit:actualFirst.sessions[0].exit,startedApp:false}));process.exit(0);
}
save();
try{
 if(coldOnly){
  const verified=checkClosed(closedFirst,true);saveJSON('first-compared',verified);
  await start('cold-read-only-after-actual-pause-and-cancel');
  assert.notEqual(result.sessions[0].owner.pid,actualFirst.sessions[0].owner.pid);
  assert.notEqual(result.sessions[0].owner.startedAt,actualFirst.sessions[0].owner.startedAt);
  await cancelledHistory();
  const [w1,w2,w3,wb]=await snapRows();
  assert.deepEqual(w3,actualFirst.steps[1].payload.after);
  assert.deepEqual(w1.run,actualFirst.steps[0].payload.after);
  assert.equal(w2.run.id,W2.runId);assert.equal(w2.run.state,'awaiting-continue');
  assert.equal(wb.id,WB.id);assert.equal(wb.state,WB.state);assert.equal(wb.run,null);
  await chooseWork(W1);await viewStatus('paused');await screenshot('06-cold-w1-same-explicit-pause');
  await stop();
  const closed=inspect();assert.deepEqual(closed,closedFirst);checkClosed(closed,true);saveJSON('closed-cold',closed);
  step('Cold read retained exact original W1 pause decision and W3 cancellation with no additional writes',{work:W1.id,pauseRun:w1.run,otherRun:w2.run,cancelledOriginal:w3,otherProject:wb.id});
  result.status='passed-observed-partial-e';
 }else{
 await start('original-user-control');
 const before=await snapRows();
 await goTeam(W1);
 const paused=await pauseOnlyW1(before[0]);
 const afterPause=await snapRows();
 assert.deepEqual(afterPause.slice(1),before.slice(1));
 const canceled=await confirmOriginalDraft();
 const after=await snapRows();
 assert.deepEqual(after,[afterPause[0],before[1],canceled,before[3]]);
 await goTeam(WB);await chooseWork(WB);await oneMessage(WB);
 await stop();
 const separated=inspect(),first=checkClosed(separated,paused);saveJSON('closed-first',separated);
 step('Closed first test process, only W3 Cancel and authorized W1 Pause after automatic recovery',first);
 await start('cold-read-unchanged-cancel-and-pause');
 assert.notEqual(result.sessions[0].owner.pid,result.sessions[1].owner.pid);
 assert.notEqual(result.sessions[0].owner.startedAt,result.sessions[1].owner.startedAt);
 await cancelledHistory();
 const actual=await snapRows();assert.deepEqual(actual,after);
 if(paused){await chooseWork(W1);await viewStatus('paused');await screenshot('06-cold-w1-same-explicit-pause');}
 await stop();
 const cold=inspect();checkClosed(cold,paused);assert.deepEqual(cold,separated);saveJSON('closed-cold',cold);
 result.status='passed-observed-partial-e';
 }
}catch(error){
 result.status='failed-observed-e';result.failure={message:String(error),stack:error.stack};
 if(app&&current)try{await screenshot('failure');}catch(e){result.screenshotError=String(e);}
 throw error;
}finally{
 if(app)try{await stop();}catch(e){result.cleanupError=String(e);process.exitCode=1;}
 result.finishedAt=new Date().toISOString();save();
}
