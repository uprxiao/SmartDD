import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {createConnection} from 'node:net';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './geometry.mjs';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.match(root,/^\/private\/tmp\/willyou-a103-preflight\.[A-Za-z0-9]{8}$/);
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
assert.equal(process.env.WY_A103_RUN,'isolated-only');
assert(Object.keys(process.env).every(k=>['PATH','HOME','TMPDIR','LANG','LC_ALL','__CF_USER_TEXT_ENCODING','WY_A103_RUN'].includes(k)));
const verificationSha256=sha(verificationPath);
const fixture=JSON.parse(readFileSync(join(evidence,'seed.fixture.json')));
const {layout,exact,conflict,normal}=fixture;
assert.equal(layout.root,root);
assert.equal(layout.userData,userData);
assert.equal(realpathSync(layout.project),join(root,'project-A'));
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
const result={case:'M17-A103',build:{commit:verified.commit,asarSha256:verified.asarSha256,executableSha256,verificationSha256},
 root,mode:process.argv[2],startedAt:new Date().toISOString(),input:[],shots:[],steps:[],sessions:[]};
const isCold=result.mode==='--cold-only'||result.mode==='--cold-preflight';
const save=()=>saveJSON(isCold?'cold-result':'result',result);
const step=(name,payload)=>{result.steps.push({name,payload});save();console.log(name,JSON.stringify(payload).slice(0,1400));};
const git=(...args)=>execFileSync('/usr/bin/git',['--no-optional-locks','-c','core.hooksPath=/dev/null','-C',layout.project,...args],
 {encoding:'utf8',timeout:4000,env:{PATH:'/usr/bin:/bin',HOME:home,GIT_ALLOW_PROTOCOL:'',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0'}}).trim();
function project(){return {commit:git('rev-parse','HEAD'),tree:git('rev-parse','HEAD^{tree}'),blob:git('rev-parse','HEAD:source.txt'),
 status:git('status','--porcelain=v1'),digest:sha(join(layout.project,'source.txt'))};}
const inspect=phase=>JSON.parse(execFileSync('/usr/bin/python3',[join(root,'audit.py'),phase],{encoding:'utf8',timeout:5000}));
const diskAtStart=inspect(isCold?'after-first-closed':'before');
const firstResult=isCold?JSON.parse(readFileSync(join(evidence,'result.json'))):null;
const originalReceipt=isCold?JSON.parse(readFileSync(join(evidence,'original-receipt.json'))):null;
const originalPreflight=isCold?JSON.parse(readFileSync(join(evidence,'preflight.json'))):null;
const preflight=isCold?{...diskAtStart,contracts:originalPreflight.contracts,counts:originalPreflight.counts,launches:originalPreflight.launches}:diskAtStart;
assert.deepEqual(project(),fixture.projectSnapshot);
assert.equal(preflight.contracts[exact.workId].plan.id,exact.planId);
assert.equal(preflight.contracts[conflict.workId].plan.id,conflict.planId);
assert.equal(preflight.contracts[normal.workId].plan.id,normal.planId);
assert.deepEqual(preflight.launches,[]);
assert.deepEqual(preflight.authorizedWriteEvents,[]);
assert.equal(preflight.zeroModelRuntime,true);
if(isCold){
 const session=firstResult.sessions[0];
 assert.equal(firstResult.sessions.length,1);
 assert.equal(firstResult.input.length,9);
 assert.deepEqual(session.exit,{pid:session.owner.pid,code:0,signal:null});
 assert.equal(session.processAfter.state,'stopped');assert.equal(session.portAfter,'ECONNREFUSED');assert.equal(session.noWal,true);
 assert.deepEqual(session.http,[]);
 assert.equal(firstResult.steps.length,3);
 assert.match(firstResult.failure.message,/pid: 7251/);
 assert.equal(originalReceipt.clientRequestId,'0c562858-6076-46f0-a6cd-07fdcd32e168');
 assert.equal(originalReceipt.receipt.id,'b0621063-ea9a-4197-8f51-9d05fac55a20');
 closedEvidence(diskAtStart,originalReceipt);
}
if(result.mode==='--cold-preflight'){
 saveJSON('cold-preflight',{root,database:identity(database),databaseSha256:sha(database),originalRequest:originalReceipt.clientRequestId,originalReceipt:originalReceipt.receipt.id,started:false});
 console.log(JSON.stringify({root,coldPreflight:true,actualPriorExit:firstResult.sessions[0].exit,started:false}));process.exit(0);
}
if(result.mode==='--preflight'){
 saveJSON('preflight',{root,verificationSha256,asarSha256:verified.asarSha256,executableSha256,
  database:identity(database),databaseSha256:sha(database),project:project(),contracts:preflight.contracts,launches:preflight.launches,counts:preflight.counts,startedApp:false});
 console.log(JSON.stringify({root,build:result.build,databaseSha256:sha(database),exact:exact.workId,conflict:conflict.workId,normal:normal.workId,startedApp:false}));process.exit(0);
}
if(isCold){
 assert.equal(result.mode,'--cold-only');
 assert(!existsSync(join(evidence,'cold-result.json')),'Single cold read and retain all evidence');
 const pin=JSON.parse(readFileSync(join(evidence,'cold-preflight.json')));
 assert.deepEqual(identity(database),pin.database);
 assert.equal(sha(database),pin.databaseSha256);
}else{
 assert.equal(result.mode,'--execute');
 assert(!existsSync(join(evidence,'result.json')),'One execution per fresh fixture, preserve any attempt');
 assert.equal(sha(database),JSON.parse(readFileSync(join(evidence,'preflight.json'))).databaseSha256);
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
const readOnlyNames=new Set(['botWorks.get','botWorks.list','botWorks.launchHistory','botWorks.launchReceipt','botPlans.current','botExecution.attempts','agentTasks.list']);
async function readOnly(name,...args){assert(readOnlyNames.has(name));await guard();return app.invoke(name,...args);}
const plan=record=>readOnly('botPlans.current',{projectId:layout.projectId,teamId:layout.teamId,workId:record.workId});
const history=record=>readOnly('botWorks.launchHistory',record.scope);
const exactRow=record=>readOnly('botWorks.get',record.scope);
const openWork=async record=>{
 const title=await obs(()=>document.querySelector('.wy-bot-group header h1')?.innerText??'');
 if(!title.includes(layout.teamName)){
  await click({selector:'[data-testid="nav-home"]'});
  await click({selector:'[data-testid="sidebar-project"][data-project-id='+JSON.stringify(layout.projectId)+'] [data-testid="sidebar-project-team"]'});
  await textAt('.wy-bot-group header h1',layout.teamName);
 }
 await click({selector:'.wy-bot-work-list button',childSelector:'strong',childText:record.title});
 await textAt('.wy-bot-work-detail h2',record.title);
 await btn('计划','button[role="tab"]');
 assert.equal((await exactRow(record)).id,record.workId);
};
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
 },target),{label:'a103-verified-private-instance',synchronous:true});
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
  },userData),{label:'a103-quit-only-owned-instance',synchronous:true});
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

function observeLaunch(){
 const card=[...document.querySelectorAll('.wy-bot-work-pane .wy-bot-card')].find(el=>el.querySelector('h3')?.textContent==='启动前核验');
 if(!card)return null;
 const heading=[...card.querySelectorAll('h4')].find(e=>e.textContent==='终结时实际诊断');
 return {heading:heading?.textContent??null,titles:[...card.querySelectorAll('small[title]')].map(e=>e.title),
  summary:[...card.querySelectorAll('[role=alert]')].map(e=>e.innerText),
  checks:[...(heading?.nextElementSibling?.children??[])].map(row=>({key:row.querySelector('b')?.textContent,
   expected:row.querySelector('small:first-of-type span')?.textContent,actual:row.querySelector('small:last-of-type span')?.textContent})),
  controls:[...card.querySelectorAll('button')].map(e=>({text:e.innerText.trim(),enabled:!e.disabled}))};
}
async function findReceipt(original){
 const view=await until(()=>obs(observeLaunch),x=>x?.titles.includes(original.clientRequestId)&&x.titles.includes(original.receipt.id),'Actual rendered original receipt');
 assert.equal(view.heading,'终结时实际诊断');
 assert.deepEqual(view.checks,original.settlementChecks.map(({key,expected,actual})=>({key,expected,actual})));
 assert(!view.controls.some(x=>x.text==='确认启动'));
 assert.deepEqual(await readOnly('botWorks.launchReceipt',{...exact.scope,clientRequestId:original.clientRequestId}),original);
 assert.deepEqual(await history(exact),[original]);
 return view;
}
async function observePlan(record,shouldValidate){
 const state=await until(()=>plan(record),x=>(shouldValidate?x?.candidate?.id:x?.latest?.id)===record.planId,'Exact plan identity '+record.title);
 if(shouldValidate){
   assert.equal(state.candidate.state,'validated');assert.equal(state.candidate.digest,record.digest);
   assert.deepEqual(state.candidate.document,record.document);
 }else{
   assert.equal(state.candidate,null);assert.equal(state.latest.state,'rejected');assert.deepEqual(state.latest.diagnostics,record.diagnostics);
 }
 return state;
}
async function conflictAndOrdinary(){
 await openWork(conflict);await observePlan(conflict,false);
 const display=await until(()=>obs(()=>{
   const pane=document.querySelector('.wy-bot-work-pane');
   if(!pane?.querySelector('[role=alert]'))return null;
   return {alerts:[...pane.querySelectorAll('[role=alert]')].map(x=>x.innerText),
    controls:[...pane.querySelectorAll('button')].map(x=>x.innerText.trim()),graph:pane.querySelectorAll('.wy-bot-plan-node').length};
 }),v=>v?.alerts.some(x=>x.includes('只读请求包含写操作')),'Conflict exact UI diagnostic');
 assert.equal(display.graph,0);
 assert(!display.controls.some(x=>['运行启动预检','确认启动','按原拒绝收据重新预检'].includes(x)));
 assert.deepEqual(await history(conflict),[]);await screenshot('01-conflict-is-unlaunchable');
 step('A103-2 conflict persisted and actually unlaunchable in App',{work:conflict.workId,plan:conflict.planId,diagnostic:conflict.diagnostics,display});
 await openWork(normal);await observePlan(normal,true);
 const regular=await until(()=>obs(observeLaunch),v=>v?.controls.some(x=>x.text==='运行启动预检'&&x.enabled),'Regular local work distinct launch entry');
 assert.deepEqual(await history(normal),[]);assert.equal((await exactRow(normal)).run,null);
 await screenshot('02-ordinary-work-entry');
 step('Independent ordinary local document Work enters its own valid plan and available preflight control',{work:normal.workId,plan:normal.planId,regular,noModelOrPreflightInvoked:true});
}
async function firstBusinessAction(){
 await openWork(exact);await observePlan(exact,true);
 assert.deepEqual(await history(exact),[]);assert.equal((await exactRow(exact)).run,null);
 await until(()=>obs(observeLaunch),v=>v?.controls.some(x=>x.text==='运行启动预检'&&x.enabled),'Actual exact write request can be evaluated');
 await screenshot('03-validated-exact-write-before-preflight');
 await btn('运行启动预检','.wy-bot-work-pane button');
 const [original]=await until(()=>history(exact),rows=>rows.length===1&&rows[0].state==='rejected','One real App terminal preflight refusal');
 assert.equal(original.run,null);assert.equal(original.receipt.state,'rejected');assert.equal(original.receipt.workRunId,null);
 assert.equal(original.receipt.reason,'preflight-blocked');
 const checks=Object.fromEntries(original.settlementChecks.map(c=>[c.key,c]));
 assert.equal(checks['goal-and-plan'].state,'verified');
 assert.equal(checks['enforced-access'].state,'blocked');
 const view=await findReceipt(original);
 assert.equal((await exactRow(exact)).run,null);
 await screenshot('04-original-blocked-write-receipt');
 saveJSON('original-receipt',original);
 step('A103-5 exact validated write plan, actual host rejects, verifies original key and prevents confirmation',{request:original.clientRequestId,receipt:original.receipt.id,
  plan:{id:exact.planId,digest:exact.digest},enforcedAccess:checks['enforced-access'],profile:checks['profile-and-model'],view});
 return original;
}
function closedEvidence(audit,original){
 assert.deepEqual(audit.contracts,preflight.contracts);assert.deepEqual(audit.projectRegistrations,preflight.projectRegistrations);
 assert.deepEqual(audit.counts,preflight.counts);
 assert.deepEqual(audit.authorizedWriteEvents,[]);assert.deepEqual(project(),fixture.projectSnapshot);
 assert.equal(audit.zeroModelRuntime,true);assert.equal(audit.launches.length,1);assert.equal(audit.events.length,1);
 const [row]=audit.launches,[event]=audit.events;
 assert.equal(row.work_id,exact.workId);assert.equal(row.client_request_id,original.clientRequestId);
 assert.equal(row.receipt_id,original.receipt.id);assert.equal(row.state,'rejected');assert.equal(row.work_run_id,null);
 assert.equal(row.reject_reason,original.receipt.reason);assert.equal(event.kind,'launch-rejected');
 assert.equal(event.causation_id,row.id);assert.equal(event.work_id,exact.workId);assert.equal(event.work_run_id,null);
 const contract=JSON.parse(row.input_json);
 assert.deepEqual(contract.plan,{id:exact.planId,digest:exact.digest});
 assert.equal(contract.confirmationId,exact.confirmationId);assert.equal(contract.requirementRevisionId,exact.requirement);
}
save();
try{
 let original=originalReceipt;
 let firstClosed=diskAtStart;
 if(!isCold){
   await start('make-original');
   await conflictAndOrdinary();
   original=await firstBusinessAction();
   await stop();
   firstClosed=inspect('after-first-closed');
 }
 closedEvidence(firstClosed,original);saveJSON('closed-first',firstClosed);
 await start('cold-read-same-receipt');
 const oldSession=isCold?firstResult.sessions[0]:result.sessions[0];
 const coldSession=result.sessions.at(-1);
 assert.notEqual(oldSession.owner.pid,coldSession.owner.pid);
 assert.notEqual(oldSession.owner.startedAt,coldSession.owner.startedAt);
 await openWork(exact);await observePlan(exact,true);
 const view=await findReceipt(original);await screenshot('05-cold-reopen-original-receipt');
 step('Independent App process displays the identical persisted key and terminal reason without new preflight',{request:original.clientRequestId,receipt:original.receipt.id,view});
 await stop();
 const coldClosed=inspect('after-cold-closed');closedEvidence(coldClosed,original);
 assert.deepEqual(coldClosed,firstClosed);saveJSON('closed-cold',coldClosed);
 result.status='passed-observed-e';
}catch(error){
 result.status='failed-observed-e';result.failure={message:String(error),stack:error.stack};
 if(app&&current)try{await screenshot('failure');}catch(screenshotError){result.screenshotError=String(screenshotError);}
 throw error;
}finally{
 if(app)try{await stop();}catch(error){result.cleanupError=String(error);process.exitCode=1;}
 result.finishedAt=new Date().toISOString();save();
}
