import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {createConnection} from 'node:net';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './geometry.mjs';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.match(root,/^\/private\/tmp\/willyou-a033-review\.[A-Za-z0-9]{8}$/);
assert.equal(root,'/private/tmp/willyou-a033-review.50krW9IJ');
const repo=join(root,'source'), evidence=join(root,'evidence');
const verificationPath='/private/tmp/willyou-a095-qualification.RLiipfQc/package-verification.json';
const verified=JSON.parse(readFileSync(verificationPath));
const exe=realpathSync(join(verified.appPath,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(verified.appPath,'Contents/Resources/app.asar'));
const helper=realpathSync(join(verified.appPath,'Contents/Resources/native/willyou-process-identity'));
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const executableSha256='bd0a3b2d0d5d3d90ef3b157ff4a384ecd584a3bf816f382a46eeec7ae1630580';
assert.equal(verified.asarSha256,'0144c8ba770d0e365e2471b972d8d302ba49b75eff1f7a6e978afeb99e74436f');
assert.equal(sha(asar),verified.asarSha256);
assert.equal(sha(exe),executableSha256);
assert.equal(sha(helper),verified.native['native/willyou-process-identity']);
const {openElectron,pause}=await import(pathToFileURL(join(repo,'scripts/lib/electron-harness.mjs')).href);
const trusted=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const kind=process.argv[3];
assert.equal(kind,'FAIL');
const privateRoot=join(root,kind);
const home=join(root,'home'),cli=join(root,'cli'),userData=join(privateRoot,'userData'),tmp=join(root,'tmp');
for(const path of [home,cli,userData,tmp])assert.equal(realpathSync(path),path);
assert.equal(process.env.HOME,home);
assert.equal(process.env.TMPDIR,tmp);
assert.equal(process.env.WY_A033_RUN,'isolated-only');
assert(Object.keys(process.env).every(k=>['PATH','HOME','TMPDIR','LANG','LC_ALL','__CF_USER_TEXT_ENCODING','WY_A033_RUN'].includes(k)));
const verificationSha256=sha(verificationPath);
const seed=JSON.parse(readFileSync(join(evidence,'seed-'+kind+'.json')));
const {projectId,teamId,groupId}=seed;
assert.equal(seed.root,privateRoot);assert.equal(seed.data,userData);assert.equal(realpathSync(seed.project),join(privateRoot,'project'));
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
const result={case:'M17-A033',coverage:'real UI observation, source-pinned independent BLOCKED versus FAIL, steps 1–3 in part',build:{commit:verified.commit,asarSha256:verified.asarSha256,executableSha256,verificationSha256},
 root,mode:process.argv[2],startedAt:new Date().toISOString(),input:[],shots:[],steps:[],sessions:[]};
const save=()=>saveJSON('minimal-result-'+kind,result);
const step=(name,payload)=>{result.steps.push({name,payload});save();console.log(name,JSON.stringify(payload).slice(0,1400));};
const inspect=()=>JSON.parse(execFileSync('/usr/bin/python3',[join(root,'audit.py'),kind],{encoding:'utf8',timeout:12000}));
const preflight=inspect(), baselinePath=join(evidence,'preflight-'+kind+'.json');
assert.equal(seed.dbSha256,sha(database));
assert.equal(preflight.quickCheck,'ok');assert.deepEqual(preflight.foreignKeyProblems,[]);
assert.equal(preflight.credentials+preflight.providers+preflight.activeRuns,0);
assert.equal(preflight.authors.length,1);
assert.equal(preflight.authors[0].id,seed.candidate.ref.versionId);
assert.equal(preflight.authors[0].current_version_id,seed.candidate.ref.versionId);
assert.equal(preflight.review.length,1);assert.equal(preflight.review[0].verdict,kind);
assert.equal(preflight.failureCycle.length,1);assert.equal(preflight.failureCycle[0].count,kind==='BLOCKED'?0:1);
assert.equal(preflight.candidate.commit,seed.candidate.commit);
assert.equal(preflight.candidate.tallySha256,seed.candidate.tallySha256);
assert.equal(preflight.candidate.candidateWorkingChanges,'');
assert.equal(preflight.candidate.baselineWorkingChanges,'');
if(result.mode==='--preflight'){
 saveJSON('preflight-'+kind,{root,kind,build:result.build,database:identity(database),databaseSha256:sha(database),baseline:preflight,startedApp:false});
 console.log(JSON.stringify({root,kind,build:result.build,databaseSha256:sha(database),commit:seed.candidate.commit,startedApp:false}));process.exit(0);
}
assert.equal(result.mode,'--execute');
assert(!existsSync(join(evidence,'minimal-result-'+kind+'.json')),'One real run per owned preflight');
assert.deepEqual(preflight,JSON.parse(readFileSync(baselinePath)).baseline);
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
 const file=join(evidence,kind+'-minimal-'+name+'.png');await app.screenshot(file);
 result.shots.push({name,sha256:sha(file)});save();
}
const readOnlyNames=new Set(['agentTasks.list','botExecution.artifactQuality','botExecution.artifactHistory',
 'botExecution.executionFaults','botExecution.attemptOutcomes']);
async function readOnly(name,...args){assert(readOnlyNames.has(name));await guard();return app.invoke(name,...args);}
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
 },target),{label:'a033-verified-private-instance',synchronous:true});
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
  },userData),{label:'a033-quit-only-owned-instance',synchronous:true});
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
   assert.deepEqual(session.http,[]);
   save();
  }
  current=undefined;
 }
}

const group='[data-testid="bot-group"]', details=group+' .wy-bot-work-detail';
const pane=details+' .wy-bot-work-pane', tabs='nav[aria-label="团队工作四页签"] button[role=tab]';
const scope={projectId,teamId,workId:seed.workId,workRunId:seed.workRunId};
const qa=seed.review.qa, targetRef=seed.candidate.ref;
const productLabel=kind==='BLOCKED'?'受阻':'不通过';
const currentReason=kind==='BLOCKED'?'实际证据/环境受阻':'当前目标有明确独立失败';
const byChild=(selector,childText)=>click({selector,childSelector:'strong',childText});
async function enter(){
 await click({selector:'[data-testid="nav-home"]'});
 await click({selector:'[data-testid="sidebar-project"][data-project-id='+JSON.stringify(projectId)+'] [data-testid="sidebar-project-team"]'});
 await textAt(group+' header h1',seed.teamName);
 await byChild(group+' .wy-bot-work-list button',seed.title);
 await textAt(details+' .wy-bot-detail-head h2',seed.title);
 await textAt(details+' .wy-bot-detail-head','Work '+seed.workId.slice(0,12));
}
async function go(){
 await enter();
 await btn('成果',tabs);
 await textAt(pane,'当前成果与交付质量判决');
 await textAt(pane,'当前必要成果或质量门尚未齐备，不得交付');
 const state=await until(()=>obs((s,digest)=>{
  const el=document.querySelector(s);
  const heading=el?.querySelector('h3')?.textContent?.trim();
  const list=Array.from(el?.querySelectorAll('button')??[]).map(b=>b.innerText?.trim());
  const groups=Array.from(el?.querySelectorAll('.wy-bot-checklist > div')??[]).map(b=>b.innerText?.trim());
  return {heading,list,groups,foundV1:list.some(b=>b.includes('out · implementation')&&b.includes('V1 · '+digest))};
 },pane,targetRef.digest.slice(0,15)),r=>r.foundV1&&r.groups.length>0,'Original V1 and actual packaged host gate summary');
 assert.equal(state.heading,'成果与精确版本');
 const controls=await obs(select=>Array.from(document.querySelector(select)?.querySelectorAll('button')??[]).map(b=>b.textContent?.trim()),details);
 assert(!controls.some(label=>/解除|授权一次有界返工|重新复核|重新审核/.test(label)));
 step('real-fail-history-project-team-work-artifacts',{visible:state,controlLabels:controls,inputCount:result.input.length});
 await screenshot('exact-original-v1-and-current-host-summary');
}
try{
 await start('same-approved-sha-fail-minimal-readonly');
 await go();
 result.passed=true;
}catch(error){
 result.failure={message:String(error?.message??error),stack:String(error?.stack??'')};
 process.exitCode=1;save();
 if(app&&current)try{await screenshot('failure');}catch(error){result.screenshotError=String(error);}
}finally{
 if(app)try{await stop();}catch(error){result.cleanupError=String(error);process.exitCode=1;}
 if(result.sessions[0]?.noWal){
  try{
   const closed=inspect();saveJSON('minimal-closed-'+kind,closed);
   const {run:beforeRun,...before}=preflight,{run:afterRun,...after}=closed;
   assert.deepEqual(after,before,'Original proof, attempts, receipts, author V1, failure cycle, credentials and project files');
   result.businessRowsRetained=true;result.hostLifecycle={beforeRun,afterRun};
  }catch(error){result.closedAuditError=String(error);process.exitCode=1;}
 }else result.requiresIndependentWalAudit=true;
 save();
}
