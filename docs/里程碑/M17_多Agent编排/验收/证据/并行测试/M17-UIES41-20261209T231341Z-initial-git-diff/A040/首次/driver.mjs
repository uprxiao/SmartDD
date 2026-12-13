import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {existsSync,readFileSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {createConnection} from 'node:net';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './geometry.mjs';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.match(root,/^\/private\/tmp\/willyou-a040-stale-app\.[A-Za-z0-9]{8}$/);
assert.equal(root,'/private/tmp/willyou-a040-stale-app.MQWK8iH0');
const repo=join(root,'source'), evidence=join(root,'evidence');
const [mode,pinnedAsar,verificationArg]=process.argv.slice(2);
assert(['--preflight','--execute'].includes(mode));
const artifact=name=>name;
assert.equal(pinnedAsar,'85dd25c75f528b842e3c56386e5222fe179dddf037177b423ee7facafef79bec');
const verificationPath=realpathSync(verificationArg);
assert.equal(verificationPath,'/private/tmp/M17-A004-original-reply.1bo6lREf/package-verification.json');
assert(verificationPath.startsWith('/private/tmp/'));
const verified=JSON.parse(readFileSync(verificationPath));
assert.equal(verified.appPath,join(dirname(verificationPath),'package/mac-arm64/WillYou.app'));
assert.match(verified.mainSha256,/^[a-f0-9]{64}$/);
const exe=realpathSync(join(verified.appPath,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(verified.appPath,'Contents/Resources/app.asar'));
const helper=realpathSync(join(verified.appPath,'Contents/Resources/native/willyou-process-identity'));
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const executableSha256=sha(exe);
assert(exe.startsWith('/private/tmp/'));
assert.equal(verified.asarSha256,pinnedAsar);
assert.equal(sha(asar),verified.asarSha256);
const packageArchive=createRequire(import.meta.url)(join(repo,'node_modules/.pnpm/@electron+asar@3.4.1/node_modules/@electron/asar'));
assert.equal(createHash('sha256').update(packageArchive.extractFile(asar,'out/main/index.js')).digest('hex'),verified.mainSha256);
assert.equal(sha(helper),verified.native['native/willyou-process-identity']);
const {openElectron,pause}=await import(pathToFileURL(join(repo,'scripts/lib/electron-harness.mjs')).href);
const trusted=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const home=join(root,'home'), cli=join(root,'cli'), userData=join(root,'userData'), tmp=join(root,'tmp');
for(const path of [home,cli,userData,tmp])assert.equal(realpathSync(path),path);
assert.equal(process.env.HOME,home);
assert.equal(process.env.TMPDIR,tmp);
assert.equal(process.env.WY_A004_RUN,'isolated-only');
assert(Object.keys(process.env).every(k=>['PATH','HOME','TMPDIR','LANG','LC_ALL','__CF_USER_TEXT_ENCODING','WY_A004_RUN'].includes(k)));
const verificationSha256=sha(verificationPath);
const seed=JSON.parse(readFileSync(join(evidence,'app-seed-before.json')));
const database=join(userData,'smartdd.db');
const identity=path=>{const s=statSync(path);return {device:s.dev,inode:s.ino};};
const saveJSON=(name,payload)=>writeFileSync(join(evidence,artifact(name)+'.json'),JSON.stringify(payload,null,2)+'\n',{mode:0o600});
const guardedEnv={
 WY_A004_EXECUTABLE:exe,HOME:home,CFFIXED_USER_HOME:home,USERPROFILE:cli,SMARTDD_CLI_HOME:cli,SMARTDD_USER_DATA:userData,TMPDIR:tmp,
 XDG_CONFIG_HOME:join(cli,'config'),XDG_DATA_HOME:join(cli,'data'),XDG_CACHE_HOME:join(cli,'cache'),
 CODEX_HOME:join(cli,'.codex'),CLAUDE_CONFIG_DIR:join(cli,'.claude'),ZDOTDIR:cli,DISABLE_AUTOUPDATER:'1',
 GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',
 HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1',
};
const result={case:'M17-A040',coverage:'real App observations of the controlled same-Work rollover, stale downstream and blocked delivery',build:{commit:verified.commit,asarSha256:verified.asarSha256,mainSha256:verified.mainSha256,executableSha256,verificationSha256},
 root,mode:process.argv[2],startedAt:new Date().toISOString(),input:[],shots:[],steps:[],sessions:[]};
const save=()=>saveJSON('result',result);
const step=(name,payload)=>{result.steps.push({name,payload});save();console.log(name);};
const inspect=()=>JSON.parse(execFileSync('/usr/bin/python3',[join(root,'audit.py')],{encoding:'utf8',timeout:8000}));
const preflight=inspect();
assert.equal(seed.userData,userData);
assert.equal(seed.dbSHA256,sha(database));assert.equal(preflight.runs.length,1);
assert.equal(preflight.runs[0].id,seed.workRunId);
assert.equal(preflight.exact.bot_artifacts.length>3,true);
assert.equal(preflight.events.filter(e=>e.kind==='artifact-input-stale').length,seed.staleEvents.length);
const pin={root,build:result.build,database:identity(database),databaseSha256:sha(database),baseline:preflight,startedApp:false};
if(mode==='--preflight'){
 writeFileSync(join(evidence,artifact('verified-exe')+'.txt'),exe+'\n',{mode:0o600});
 saveJSON('preflight',pin);
 console.log(JSON.stringify({root,build:result.build,databaseSha256:sha(database),workId:seed.scope.workId,workRunId:seed.workRunId,startedApp:false}));process.exit(0);
}
assert.deepEqual(pin,JSON.parse(readFileSync(join(evidence,artifact('preflight')+'.json'))));
assert(!existsSync(join(evidence,artifact('result')+'.json')),'One run per fresh source');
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
 const file=join(evidence,artifact(name)+'.png');await app.screenshot(file);
 result.shots.push({name,sha256:sha(file)});save();
}
const readOnlyNames=new Set(['agentTasks.list','botWorks.get','botPlans.nodes','botExecution.attemptOutcomes',
 'botExecution.artifacts','botExecution.artifact','botExecution.gates','botExecution.deliveryReadiness','botExecution.artifactQuality']);
async function readOnly(name,...args){assert(readOnlyNames.has(name));await guard();return app.invoke(name,...args);}
async function start(name){
 const wrapper=realpathSync(join(root,'launch.sh'));
 assert.equal(readFileSync(join(evidence,artifact('verified-exe')+'.txt'),'utf8').trim(),exe);
 app=await openElectron({userData,executable:wrapper,cwd:repo,inspectMain:true,env:guardedEnv});
 owner=who(app.processId);assert.equal(owner.state,'running');
 target=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
 dbIdentity=identity(database);
 const launch=await app.mainEvaluate(expression(targetId=>{
  const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
  return {pid:process.pid,exe:process.execPath,home:process.env.HOME,cli:process.env.SMARTDD_CLI_HOME,userData:E.app.getPath('userData'),
   packaged:E.app.isPackaged,url:E.webContents.fromDevToolsTargetId(targetId)?.getURL(),
   switches:process.argv.filter(a=>/^--(?:proxy|host-resolver|remote-debugging|disable-background-networking)/.test(a)),updateDisabled:process.env.DISABLE_AUTOUPDATER,
   displays:E.screen.getAllDisplays().map(d=>d.bounds),windows:E.BaseWindow.getAllWindows().map(w=>({visible:w.isVisible(),bounds:w.getBounds()}))};
 },target),{label:'a040-verified-private-instance',synchronous:true});
 assert.equal(launch.pid,owner.pid);assert.equal(realpathSync(launch.exe),exe);assert.equal(launch.home,home);assert.equal(launch.cli,cli);
 assert.equal(launch.userData,userData);assert.equal(launch.packaged,true);assert.equal(launch.url,trusted);assert.equal(launch.updateDisabled,'1');
 assert(launch.switches.includes('--disable-background-networking'));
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
  },userData),{label:'a040-quit-only-owned-instance',synchronous:true});
  session.exit=await a.waitForExit(25000);
  assert.deepEqual(session.exit,{pid,code:0,signal:null});
 }finally{
  writeFileSync(join(evidence,artifact('instance-'+pid)+'.log'),a.logs(),{mode:0o600});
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
   assert.deepEqual(session.rendererErrors,[]);
   save();
  }
  current=undefined;
 }
}

const group='[data-testid="bot-group"]', detail=group+' .wy-bot-work-detail', pane=detail+' .wy-bot-work-pane';
const {projectId,teamId,workId}=seed.scope;
const scope={...seed.scope,workRunId:seed.workRunId};
const [oldX,currentX,oldY,independent]=seed.versions;
async function realOpen(){
 await click({selector:'[data-testid="nav-home"]'});
 await click({selector:'[data-testid="sidebar-project"][data-project-id='+JSON.stringify(projectId)+'] [data-testid="sidebar-project-team"]'});
 await textAt(group+' header h1',seed.teamName);
 await click({selector:group+' .wy-bot-work-list button',childSelector:'strong',childText:seed.workTitle});
 const header=await textAt(detail+' .wy-bot-detail-head',workId.slice(0,12));
 const work=await readOnly('botWorks.get',{...seed.scope,origin:{kind:'group',groupId:seed.groupId}});
 assert.equal(work.id,workId);assert.equal(work.run?.id,seed.workRunId);
 assert(header.includes(seed.workTitle));
 return work;
}
async function graph(){
 await btn('计划',detail+' button[role="tab"]');
 const graphText=await until(()=>obs(p=>{
  const nodes=[...document.querySelectorAll(p+' .wy-bot-plan-node')];
  return nodes.map(x=>({text:x.innerText,state:x.querySelector('.wy-bot-status')?.dataset.state}));
 },pane),a=>a.some(x=>x.text.includes('after')&&x.state==='blocked')&&a.some(x=>x.text.includes('independent')&&x.state==='complete'),'plan shows affected vs independent nodes');
 const nodes=await readOnly('botPlans.nodes',scope);
 const projected=nodes.map(n=>({key:n.nodeKey,state:n.state}));
 for(const key of ['after','one','independent']){
  const expect=seed.afterStaleNodes.find(x=>x.key===key);
  assert.deepEqual(projected.find(x=>x.key===key),expect);
 }
 await screenshot('01-actual-plan-stale-dependent-and-independent');
 step('Actual sealed-plan graph shows affected Y blocked and independent Z complete',{workId,projected,graphText});
}
async function quality(){
 await btn('成果',detail+' button[role="tab"]');
 const text=await textAt(pane,'当前必要成果或质量门尚未齐备，不得交付。');
 const readiness=await readOnly('botExecution.deliveryReadiness',scope);
 assert.equal(readiness.ready,false);assert.equal(readiness.delivery,null);
 const projections=readiness.nodes.filter(n=>['one','after','independent'].includes(n.nodeKey)).map(n=>({key:n.nodeKey,status:n.status,reason:n.reason}));
 assert(projections.every(x=>text.includes(x.reason)));
 const after=projections.find(n=>n.key==='after');
 assert(after);assert.notEqual(after.status,'PASS');
 const exact=await readOnly('botExecution.artifactQuality',{scope,ref:oldX.ref});
 assert.equal(exact.state,'STALE');assert.deepEqual(exact.gates,[]);
 assert(exact.historicalReviews.some(r=>r.id===seed.originalReview.id&&r.verdict==='PASS'&&r.targetVersionId===oldX.ref.versionId));
 const actual=await readOnly('botExecution.artifacts',scope);
 assert(actual.some(a=>a.ref.versionId===currentX.ref.versionId));
 assert(!actual.some(a=>a.ref.versionId===oldX.ref.versionId));
 const unchanged=await readOnly('botExecution.artifact',{scope,ref:independent.ref});
 assert.deepEqual(unchanged.ref,independent.ref);
 const former=await readOnly('botExecution.artifact',{scope,ref:oldY.ref});
 assert.deepEqual(former.ref,oldY.ref);
 assert(former.inputs.some(i=>i.kind==='artifact'&&i.artifact.versionId===oldX.ref.versionId));
 await screenshot('02-actual-delivery-readiness-blocked-with-current-results');
 step('Actual delivery view blocks completion and old X V1 PASS is explicitly historical',{projections,visibleNoDelivery:true,preservedIndependent:unchanged.ref,preservedDependentHistory:former.ref,oldXHistorical:exact});
}
async function historicalReviewer(){
 await btn('任务',detail+' button[role="tab"]');
 await click({selector:pane+' button',childSelector:'strong',childText:'review'});
 const outcomes=await readOnly('botExecution.attemptOutcomes',{scope,attemptId:seed.sourceAttempts.review});
 assert(outcomes.recordedReviews.some(r=>r.id===seed.originalReview.id&&r.verdict==='PASS'&&r.targetVersionId===oldX.ref.versionId));
 const display=await until(()=>obs(s=>{
  const root=document.querySelector(s),headers=[...root?.querySelectorAll('h3')??[]].map(h=>h.textContent);
  const receipts=[...root?.querySelectorAll('details.wy-bot-review-record > summary')??[]].map(x=>{
    const rect=x.getBoundingClientRect();
    return {text:x.innerText,status:x.querySelector('[data-state]')?.getAttribute('data-state'),visible:rect.bottom>0&&rect.top<window.innerHeight};
  });
  return {headers,receipts};
 },pane),v=>v.headers.some(h=>h.includes('review · 尝试 1'))&&v.receipts.some(x=>x.status==='PASS'),'actual reviewer historical PASS in original attempt');
 await screenshot('03-actual-old-independent-review-slot');
 step('Actual old reviewer attempt contains a historical PASS for X V1',{visibleOrRendered:display,original:outcomes.recordedReviews.find(r=>r.id===seed.originalReview.id)});
}
function closedAudit(){
 const closed=inspect();
 for(const k of ['empty','exact','files','decisions'])assert.deepEqual(closed[k],preflight[k]);
 assert.deepEqual(closed.events.slice(0,preflight.events.length),preflight.events);
 const notes=closed.events.slice(preflight.events.length);
 assert.deepEqual(notes.map(note=>[note.kind,note.authority,note.work_run_id,note.causation_id]),
  [['work-waits-explicit-continue','host',seed.workRunId,'restart:'+seed.workRunId]]);
 const prior=preflight.runs[0];
 assert.deepEqual(closed.runs,[{...prior,state:'awaiting-continue',version:prior.version+1}]);
 return {unchanged:['empty','exact','files','decisions'],recoveryEvents:closed.events.slice(preflight.events.length),
   originalRun:preflight.runs[0].state,closedRun:closed.runs[0].state};
}
save();
try{
 await start('read-only-current-stale-projection-and-review');
 await realOpen();
 await graph();
 await quality();
 await historicalReviewer();
 await stop();
 const closure=closedAudit();saveJSON('closed',closure);
 result.status='passed-a040-read-only-projection-substeps';
}catch(error){
 result.status='failed-observed-e';result.failure={message:String(error),stack:error.stack};
 if(app&&current)try{await screenshot('failure');}catch(e){result.screenshotError=String(e);}
 throw error;
}finally{
 if(app)try{await stop();}catch(e){result.cleanupError=String(e);process.exitCode=1;}
 result.finishedAt=new Date().toISOString();save();
}
