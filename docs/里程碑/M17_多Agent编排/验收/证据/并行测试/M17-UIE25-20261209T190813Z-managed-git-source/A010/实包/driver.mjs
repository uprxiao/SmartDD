import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {createConnection} from 'node:net';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './geometry.mjs';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.match(root,/^\/private\/tmp\/willyou-a010-focus\.[A-Za-z0-9]{8}$/);
const repo=join(root,'source'), evidence=join(root,'evidence');
const verificationPath='/private/tmp/willyou-a070-provider-diagnostic.BRAR1k2f/package-verification.json';
const verified=JSON.parse(readFileSync(verificationPath));
const exe=realpathSync(join(verified.appPath,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(verified.appPath,'Contents/Resources/app.asar'));
const helper=realpathSync(join(verified.appPath,'Contents/Resources/native/willyou-process-identity'));
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const executableSha256='2b05904384ff9484715e6dfe12bdf07aef34e7b0c2d94ae8058d8741c9979f49';
assert.equal(verified.asarSha256,'82dcb6729b6cb45a1362822339c3bc882e62dbda1c137e7b794fc2e4a2463bbb');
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
const result={case:'M17-A010',build:{commit:verified.commit,asarSha256:verified.asarSha256,executableSha256,verificationSha256},
 root,mode:process.argv[2],startedAt:new Date().toISOString(),input:[],shots:[],steps:[],sessions:[]};
const save=()=>saveJSON('result',result);
const step=(name,payload)=>{result.steps.push({name,payload});save();console.log(name,JSON.stringify(payload).slice(0,1400));};
const inspect=()=>JSON.parse(execFileSync('/usr/bin/python3',[join(root,'audit.py')],{encoding:'utf8',timeout:8000}));
const preflight=inspect();
assert.equal(database,seed.db);
assert.equal(seed.dbSha256,sha(database));
assert.equal(preflight.runs.filter(r=>[W1.runId,W2.runId].includes(r.id)&&r.state==='running').length,2);
assert.equal(preflight.protected.bot_group_messages.rows,5);
assert.equal(preflight.protected.bot_work_decisions.rows,2);
if(result.mode==='--preflight'){
 saveJSON('preflight',{root,build:result.build,database:identity(database),databaseSha256:sha(database),workScope:scope,closedReadonlyBaseline:preflight,startedApp:false});
 console.log(JSON.stringify({root,build:result.build,databaseSha256:sha(database),workIds:Object.fromEntries(Object.entries(scope).map(([k,v])=>[k,v.id])),startedApp:false}));process.exit(0);
}
assert.equal(result.mode,'--execute');
assert(!existsSync(join(evidence,'result.json')),'One actual App execution per test copy');
assert.deepEqual(preflight,JSON.parse(readFileSync(join(evidence,'preflight.json'))).closedReadonlyBaseline);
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
const readOnlyNames=new Set(['botWorks.get','botWorks.list','botPlans.current','botPlans.history','botExecution.attempts','botGroup.list','agentTasks.list']);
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

const tabs='nav[aria-label="团队工作四页签"] button[role=tab]';
const taskTitle='[data-testid="bot-group"] .wy-bot-detail-head h2';
const groupMessages='[data-testid="bot-group-messages"]';
const names={project:'A010 Team A',other:'A010 Team B'};
const allMarkers=Object.values(scope).map(w=>w.text);
async function goTeam(w){
 await click({selector:'[data-testid="sidebar-project"][data-project-id='+JSON.stringify(w.projectId)+'] [data-testid="sidebar-project-team"]'});
 await textAt('[data-testid="bot-group"] h1',names[w.projectId]);
 const rows=await until(()=>obs(()=>[...document.querySelectorAll('.wy-bot-work-list button.wy-bot-row-link strong')].map(x=>x.textContent)),xs=>xs.includes(w.title),'right project work list');
 for(const foreign of Object.values(scope).filter(x=>x.projectId!==w.projectId))assert(!rows.includes(foreign.title));
 return rows;
}
async function chooseWork(w){
 await click({selector:'.wy-bot-work-list button',childSelector:'strong',childText:w.title});
 const exact=await until(()=>obs((selector,title,id)=>{
   const h=document.querySelector(selector);
   const active=document.querySelector('.wy-bot-work-list button[data-active="true"] strong');
   return h?.textContent?.trim()===title&&active?.textContent?.trim()===title&&h.parentElement.innerText.includes(id.slice(0,12))?{title,id}:null;
 },taskTitle,w.title,w.id),Boolean,'visible exact Work '+w.title);
 const state=await exactRow(w);
 assert.equal(state.id,w.id);assert.equal(state.projectId,w.projectId);assert.equal(state.teamId,w.teamId);assert.equal(state.state,w.state);
 assert.equal(state.requirement.id,w.requirementId);assert.equal(state.requirement.digest,w.requirementDigest);
 assert.equal(state.run?.id??null,w.runId);
 return {exact,state:{id:state.id,run:state.run,state:state.state,requirement:{id:state.requirement.id,digest:state.requirement.digest}}};
}
async function oneMessage(w){
 const body=await until(()=>obs((s,text,all)=>{
   const card=document.querySelector(s),items=[...(card?.querySelectorAll('article.wy-bot-real-message .wy-bot-message-text')??[])].map(e=>e.innerText.trim());
   return {heading:card?.querySelector('h3')?.textContent,items,foreign:all.filter(x=>x!==text&&items.includes(x))};
 },groupMessages,w.text,allMarkers),v=>v.heading==='当前 Work 消息'&&v.items.includes(w.text),'actual scoped Work messages '+w.title);
 assert.deepEqual(body.items,[w.text]);assert.deepEqual(body.foreign,[]);
 assert.deepEqual((await readOnly('botGroup.list',{...listScope(w),workId:w.id})).items,[w.message]);
 return body;
}
async function verifyGroupAll(w,expected){
 await btn('全部消息','.wy-bot-work-list button');
 const cards=await until(()=>obs((s,expected)=>{
   const node=document.querySelector(s);
   const items=[...(node?.querySelectorAll('article.wy-bot-real-message')??[])].map(m=>({text:m.querySelector('.wy-bot-message-text')?.innerText.trim(),hasLink:[...m.querySelectorAll('button')].some(b=>b.innerText==='查看原 Work')}));
   return node?.querySelector('h3')?.textContent==='长期群全部消息'&&expected.every(text=>items.some(i=>i.text===text))?items:null;
 },groupMessages,expected.map(x=>x.text)),Boolean,'entire exact group message scope');
 assert(cards.every(x=>x.hasLink));
 assert(expected.every(x=>cards.some(i=>i.text===x.text)));
 for(const outsider of Object.values(scope).filter(x=>x.projectId!==w.projectId))assert(!cards.some(i=>i.text===outsider.text));
 const echoes=(await readOnly('botGroup.list',listScope(w))).items;
 assert.deepEqual(echoes.map(e=>e.text),cards.map(c=>c.text));
 return cards;
}
function originalAttempt(wanted,outsider,historyExpected){
 const pane=document.querySelector('.wy-bot-work-pane');
 const header=[...(pane?.querySelectorAll('h3')??[])].find(h=>h.textContent===wanted.nodeKey+' · 尝试 '+wanted.label);
 const card=header?.closest('.wy-bot-card');
 if(!card)return null;
 const operation=[...card.querySelectorAll('p')].find(p=>p.innerText.startsWith('原操作 '))?.innerText??'';
 const timeline=card.querySelector('.wy-bot-attempt-timeline')?.innerText??'';
 const dropdown=[...pane.querySelectorAll('label.wy-bot-field')].find(l=>l.querySelector('span')?.textContent?.trim()==='历史尝试')?.querySelector('select');
 return {label:header.textContent,operation,exactTask:operation.includes('实际任务：'+wanted.taskId),
  exactRequest:operation.includes(wanted.requestKey),
  exactOriginalNativeIds:timeline.includes('原 Run '+wanted.runId+' · Turn '+wanted.turnId),
  originalReadOnlyMarker:timeline.includes('Controlled result body retained; native execution not claimed'),
  foreign:operation.includes(outsider.requestKey)||timeline.includes(outsider.turnId),
  history:card.innerText.includes('这是原历史尝试，不显示当前新版的质量结论作为本次判决。'),
  historyValue:dropdown?.value??null,currentGate:card.querySelector('.wy-bot-checklist')?.innerText??null,historyExpected};
}
async function confirmAttempt(a,foreign,old=false){
 const actual=await until(()=>obs(originalAttempt,a,foreign,old),v=>v?.exactTask&&v.exactRequest&&v.exactOriginalNativeIds&&v.originalReadOnlyMarker&&v.history===old,'accurate visible attempt '+a.attemptId);
 assert(!actual.foreign);
 if(old){assert.equal(actual.historyValue,a.attemptId);assert.equal(actual.currentGate,null);}
 return actual;
}
async function node(attempt){await btn('任务',tabs);await click({selector:'.wy-bot-work-pane button.wy-bot-row-link',childSelector:'strong',childText:attempt.nodeKey});}
async function key(k,code,virtual,text){
 await input('dispatchKeyEvent',{type:'keyDown',key:k,code,windowsVirtualKeyCode:virtual,nativeVirtualKeyCode:virtual,...(text?{text,unmodifiedText:text}:{})});
 await input('dispatchKeyEvent',{type:'keyUp',key:k,code,windowsVirtualKeyCode:virtual,nativeVirtualKeyCode:virtual});
 result.input.push({pid:owner.pid,key:k,code});save();
}
async function chooseOriginalHistory(){
 await guard();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});current.pageFocusEmulated=true;save();
 const focus=()=>obs(()=>{const e=document.activeElement;return e?.tagName==='SELECT'&&e.closest('label')?.querySelector('span')?.textContent==='历史尝试';});
 for(let n=0;n<12&&!await focus();n++)await key('Tab','Tab',9);
 assert(await focus(),'Do not send text unless the original visible selector has focus');
 await key('原','KeyY',89,'原');
}
const snapRows=async()=>Promise.all([W1,W2,W3,WB].map(exactRow));
function checkClosed(after){
 assert.deepEqual(after.protected,preflight.protected);
 assert.deepEqual(after.markers,preflight.markers);
 assert.equal(after.active,0);assert(after.withoutCredentials);
 const originalIds=preflight.runs.map(x=>x.id);
 assert.deepEqual(after.runs.map(x=>x.id),originalIds);
 const transitioned=new Set();
 for(const run of after.runs){
   const prev=preflight.runs.find(x=>x.id===run.id);
   if(prev.state===run.state)assert.deepEqual(run,prev);
   else{
    assert.equal(prev.state,'running');assert.equal(run.state,'awaiting-continue');
    assert.deepEqual(run,{...prev,state:'awaiting-continue',version:prev.version+1});transitioned.add(run.id);
   }
 }
 assert(transitioned.has(W1.runId)&&transitioned.has(W2.runId));
 assert.deepEqual(after.events.slice(0,preflight.events.length),preflight.events);
 const startup=after.events.slice(preflight.events.length);
 assert.equal(startup.length,transitioned.size);
 for(const event of startup){
   assert.equal(event.kind,'work-waits-explicit-continue');assert.equal(event.authority,'host');
   assert(transitioned.has(event.work_run_id));assert.equal(event.causation_id,'restart:'+event.work_run_id);
 }
 return {immutableTableCount:Object.keys(after.protected).length,startup,originalState:'running',recoveredState:'awaiting-continue'};
}
save();
try{
 await start('background-focus-and-original-history');
 const rowsBefore=await snapRows();
 assert.equal(rowsBefore[0].run.state,'awaiting-continue');assert.equal(rowsBefore[1].run.state,'awaiting-continue');
 const aRows=await goTeam(W1);
 await chooseWork(W1);const msg1=await oneMessage(W1);
 await node(rework);const currentA=await confirmAttempt(rework,w2Attempt);await screenshot('01-w1-current-and-own-messages');
 await chooseWork(W2);const msg2=await oneMessage(W2);
 await node(w2Attempt);const currentB=await confirmAttempt(w2Attempt,rework);await screenshot('02-w2-distinct-task-and-message');
 step('Two accepted independent same-team Work have independently projected M14 identities and exact original messages',{aRows,msg1,msg2,currentA,currentB});
 await chooseWork(W1);await node(rework);await confirmAttempt(rework,w2Attempt);
 await chooseOriginalHistory();
 const history=await confirmAttempt(initial,rework,true);await screenshot('03-w1-exact-old-attempt');
 await btn('打开原 M14 会话（只读）','.wy-bot-work-pane button');
 const readonly=await until(()=>obs(()=>{
   const v=document.querySelector('.agent-task-view [aria-label="团队工作原会话输入"]');
   return v?{disabled:v.disabled,notice:v.getAttribute('placeholder'),hasPriorBody:document.querySelector('.agent-task-view')?.innerText.includes('Controlled result body retained')}:null;
 }),v=>v?.disabled&&v.notice.includes('只读'),'exact history opens actual original M14 readonly');
 await screenshot('04-w1-readonly-original-m14');
 if(current.pageFocusEmulated){await guard();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});current.pageFocusEmulated=false;save();}
 const bRows=await goTeam(WB);
 await chooseWork(WB);const bMsg=await oneMessage(WB);
 await screenshot('05-project-b-isolated-scope');
 const aReturn=await goTeam(W1);
 const aGroup=await verifyGroupAll(W1,[W1,W2,W3]);await screenshot('06-project-a-all-and-own-origin-links');
 const msgArticle='.wy-bot-real-message:has(.wy-bot-message-text)';
 // Use the exact rendered group record as a forward link to its original Work.
 await click({selector:msgArticle+' button',text:'查看原 Work',ancestor:msgArticle,ancestorChild:".wy-bot-message-text",ancestorChildText:W2.text});
 const w2Focused=await until(()=>obs((s,title)=>document.querySelector(s)?.textContent?.trim()===title,taskTitle,W2.title),Boolean,'W2 original Work link focuses W2');
 const w2MessageAfter=await oneMessage(W2);
 await chooseWork(W3);const w3=await oneMessage(W3);await screenshot('07-draft-w3-has-own-original-message');
 assert.deepEqual(await snapRows(),rowsBefore);
 step('Real history opens readonly, project B and return A remain isolated; actual group link restores original focused W2',{history,readonly,bRows,bMsg,aReturn,aGroup,w2Focused,w2MessageAfter,w3,allWorkRowsUnchangedDuringFocus:true});
 await stop();
 const after=inspect(),closed=checkClosed(after);
 saveJSON('closed',after);step('Closed persistent original branches, receipts and project bytes',closed);
 result.status='passed-observed-partial-e';
}catch(error){
 result.status='failed-observed-e';result.failure={message:String(error),stack:error.stack};
 if(app&&current)try{await screenshot('failure');}catch(e){result.screenshotError=String(e);}
 throw error;
}finally{
 if(app){if(current?.pageFocusEmulated)try{await guard();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});current.pageFocusEmulated=false;}catch(e){result.focusCleanup=String(e);}
  try{await stop();}catch(e){result.cleanupError=String(e);process.exitCode=1;}}
 result.finishedAt=new Date().toISOString();save();
}
