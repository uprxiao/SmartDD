import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {createConnection} from 'node:net';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './geometry.mjs';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.match(root,/^\/private\/tmp\/willyou-a033-recovered-e\.[A-Za-z0-9]{8}$/);
assert.equal(root,'/private/tmp/willyou-a033-recovered-e.82tkGIB1');
const repo=root,evidence=join(root,'evidence');
const packageArg=process.argv[3],wantedAsar=process.argv[4];
assert.match(wantedAsar,/^[a-f0-9]{64}$/);
const verificationPath=realpathSync(packageArg);
assert.equal(verificationPath,packageArg);
assert.match(verificationPath,/^\/private\/tmp\/willyou-[A-Za-z0-9_.-]+\/package-verification\.json$/);
const verified=JSON.parse(readFileSync(verificationPath));
const exe=realpathSync(join(verified.appPath,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(verified.appPath,'Contents/Resources/app.asar'));
const helper=realpathSync(join(verified.appPath,'Contents/Resources/native/willyou-process-identity'));
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const executableSha256=sha(exe);
assert.equal(verified.asarSha256,wantedAsar);
assert.equal(realpathSync(verified.appPath),join(dirname(verificationPath),'package/mac-arm64/WillYou.app'));
assert(['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'].every(k=>verified.smoke[k]==='passed'));
assert.equal(sha(asar),verified.asarSha256);
assert.equal(sha(exe),executableSha256);
assert.equal(sha(helper),verified.native['native/willyou-process-identity']);
const {openElectron,pause}=await import(pathToFileURL(join(root,'electron-harness.mjs')).href);
const trusted=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const kind='RECOVERED';
const home=join(root,'home'),cli=join(root,'cli'),userData=join(root,'userData'),tmp=join(root,'tmp');
for(const path of [home,cli,userData,tmp])assert.equal(realpathSync(path),path);
assert.equal(process.env.HOME,home);
assert.equal(process.env.TMPDIR,tmp);
assert.equal(process.env.WY_A033_RUN,'isolated-only');
assert(Object.keys(process.env).every(k=>['PATH','HOME','TMPDIR','LANG','LC_ALL','__CF_USER_TEXT_ENCODING','WY_A033_RUN'].includes(k)));
const verificationSha256=sha(verificationPath);
const custody=JSON.parse(readFileSync(join(evidence,'seed.json'))),seed=custody.seed,retry=custody.retry;
const {projectId,teamId}=seed;
assert.equal(custody.root,root);assert.equal(custody.data,userData);
assert.equal(realpathSync(seed.project),custody.projectRoot);
assert.equal(retry.sha,seed.candidate.commit);
const database=join(userData,'smartdd.db');
const identity=path=>{const s=statSync(path);return {device:s.dev,inode:s.ino};};
const saveJSON=(name,payload)=>writeFileSync(join(evidence,name+'.json'),JSON.stringify(payload,null,2)+'\n',{mode:0o600});
const guardedEnv={
 WY_A033_EXEC:exe,HOME:home,CFFIXED_USER_HOME:home,USERPROFILE:cli,SMARTDD_CLI_HOME:cli,SMARTDD_USER_DATA:userData,TMPDIR:tmp,
 XDG_CONFIG_HOME:join(cli,'config'),XDG_DATA_HOME:join(cli,'data'),XDG_CACHE_HOME:join(cli,'cache'),
 CODEX_HOME:join(cli,'.codex'),CLAUDE_CONFIG_DIR:join(cli,'.claude'),ZDOTDIR:cli,DISABLE_AUTOUPDATER:'1',
 GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',
 HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1',
};
const result={case:'M17-A033',coverage:'read-only packaged App observation of two exact historical independent outcomes on the same author V1; steps 4–5 partial and B040 step 1',build:{commit:verified.commit,asarSha256:verified.asarSha256,executableSha256,verificationSha256},
 root,mode:process.argv[2],startedAt:new Date().toISOString(),input:[],shots:[],steps:[],sessions:[]};
const save=()=>saveJSON('result',result);
const step=(name,payload)=>{result.steps.push({name,payload});save();console.log(name,JSON.stringify(payload).slice(0,1400));};
const inspect=mode=>JSON.parse(execFileSync('/usr/bin/python3',[join(root,'prepare.py'),mode],{encoding:'utf8',timeout:12000}));
const preflight=inspect('--preflight'),baselinePath=join(evidence,'preflight.json');
assert.equal(seed.dbSha256,sha(database));
assert.equal(preflight.quickCheck,'ok');
assert(preflight.noActiveNativeTurn&&preflight.noCredentials);
assert.deepEqual(preflight,custody.baseline);
if(result.mode==='--preflight'){
 saveJSON('preflight',{root,build:result.build,database:identity(database),databaseSha256:sha(database),baseline:preflight,startedApp:false});
 console.log(JSON.stringify({root,build:result.build,databaseSha256:sha(database),commit:seed.candidate.commit,startedApp:false}));process.exit(0);
}
assert.equal(result.mode,'--execute');
assert(!existsSync(join(evidence,'result.json')),'One real run per owned preflight');
const prepared=JSON.parse(readFileSync(baselinePath));
assert.deepEqual(result.build,prepared.build);
assert.deepEqual(preflight,prepared.baseline);
assert.deepEqual(identity(database),prepared.database);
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
  if(!p.clickable&&p.scroll){
   await guard();
   let acknowledgement='received';
   try{
    await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:p.scroll.x,y:p.scroll.y,deltaX:0,deltaY:p.scroll.delta},1000);
   }catch(error){
    if(String(error?.message)!=='Electron Input.dispatchMouseEvent timed out')throw error;
    acknowledgement='timeout';
   }
   const observed=await until(()=>obs(locate,spec),v=>v.count===1&&(v.clickable||
    v.rect&&p.rect&&Math.abs(v.rect.y-p.rect.y)>=4),
    'Real scoped scrolling moved original control '+JSON.stringify(spec),3600);
   const inputAudit={type:'wheel',acknowledgement,selector:spec,previous:p.scroll,previousY:p.rect?.y,
    actualY:observed.rect?.y??observed.y,nowClickable:observed.clickable};
   (result.verifiedWheel??=[]).push(inputAudit);save();
   return observed;
  }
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
const readOnlyNames=new Set(['botExecution.attemptOutcomes','botExecution.artifactHistory','botExecution.artifactQuality','botExecution.attempts']);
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
 s.setTimeout(1500,()=>{s.destroy();reject(Error('Port close audit timed out'));});
 s.on('connect',()=>{s.destroy();resolve('still-listening');});
 s.on('error',error=>error.code==='ECONNREFUSED'?resolve(error.code):reject(error));
});
async function stop(){
 if(!app)return;
 const a=app,session=current,pid=a.processId;
 try{
  assert(session);await guard();
  try{
   session.quit=await a.mainEvaluate(expression((owned,expectedPid)=>{
    const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
    if(E.app.getPath('userData')!==owned||process.pid!==expectedPid)throw Error('Wrong owned test application');
    setTimeout(()=>E.app.quit(),150);return true;
   },userData,pid),{label:'a033-quit-only-owned-instance',synchronous:true,timeoutMs:6000});
  }catch(error){session.quitError=String(error);save();}
  try{session.exit=await a.waitForExit(18000);}catch(error){session.exitWaitError=String(error);save();}
 }finally{
  writeFileSync(join(evidence,'instance-'+pid+'.log'),a.logs(),{mode:0o600});
  const targetErrors=a.rendererErrors;
  await a.close();
  app=undefined;
  if(session){
   session.rendererErrors=targetErrors;
   session.processAfter=await until(async()=>who(pid),result=>result.state==='stopped','Exact owned App stopped',8000);
   session.portAfter=await until(()=>closedPort(session.port),value=>value==='ECONNREFUSED','Exact prior CDP port released',8000);
   session.noWal=!existsSync(database+'-wal')&&!existsSync(database+'-shm');
   assert.deepEqual(session.http,[]);
   save();
  }
 }
}
const group='[data-testid="bot-group"]',details=group+' .wy-bot-work-detail';
const pane=details+' .wy-bot-work-pane',tabs='nav[aria-label="团队工作四页签"] button[role=tab]';
const scope={projectId,teamId,workId:seed.workId,workRunId:seed.workRunId};
const old=retry.originalReview,latest=retry.result,ref=retry.authorVersion;
const byChild=(selector,childText)=>click({selector,childSelector:'strong',childText});
const receipts=[
 {review:old,label:'受阻'},
 {review:latest,label:'通过'},
];
async function actualHistory(){
 await click({selector:'[data-testid="nav-home"]'});
 await click({selector:'[data-testid="sidebar-project"][data-project-id='+JSON.stringify(projectId)+'] [data-testid="sidebar-project-team"]'});
 await textAt(group+' header h1',seed.teamName);
 await byChild(group+' .wy-bot-work-list button',seed.title);
 await textAt(details+' .wy-bot-detail-head h2',seed.title);
 await textAt(details+' .wy-bot-detail-head','Work '+seed.workId.slice(0,12));
 await btn('任务',tabs);
 await textAt(pane,'实际派发与交接');
 await byChild(pane+' button','one');
 await textAt(pane,'本次成果及复核记录');
 await textAt(pane,'one · 尝试 1');
 const summaries=await until(()=>obs((s,key,ref)=>{
  const el=document.querySelector(s);
  const cards=Array.from(el?.querySelectorAll('.wy-bot-review-record > summary')??[]).map(e=>{
   const b=e.getBoundingClientRect(),style=getComputedStyle(e);
   return {text:e.innerText?.trim(),visible:b.width>0&&b.height>0&&style.visibility==='visible',inViewport:b.top>=0&&b.top<innerHeight};
  }).filter(e=>e.text?.includes(key));
  const artifact=Array.from(el?.querySelectorAll('summary')??[]).map(e=>e.innerText?.trim()).find(text=>text?.includes('V1 · 当前版本')&&text.includes(ref.slice(0,12)));
  return {cards,artifact};
 },pane,old.bindingKey,ref.digest),v=>v.cards.length===2&&v.cards.every(x=>x.visible)&&v.artifact,'Both real QA history entries on author V1');
 for(const {review,label} of receipts)assert(summaries.cards.some(c=>c.text.includes(review.bindingKey)&&c.text.endsWith(label)));
 const actual=await readOnly('botExecution.attemptOutcomes',{scope,attemptId:seed.candidate.attemptId});
 assert(actual.artifacts.some(a=>a.current&&a.ref.versionId===ref.versionId&&a.ref.ordinal===1&&a.ref.digest===ref.digest));
 for(const {review} of receipts){
  const got=actual.recordedReviews.find(r=>r.id===review.id);
  assert(got);
  for(const k of ['id','attemptId','targetVersionId','targetDigest','reviewerId','reportVersionId','verdict'])assert.equal(got[k],review[k],k);
 }
 const list=await readOnly('botExecution.attempts',scope),qa=list.filter(v=>v.nodeKey==='qa').sort((a,b)=>a.ordinal-b.ordinal);
 assert.deepEqual(qa.map(a=>a.actual.taskId),[retry.sameReviewTask,retry.sameReviewTask]);
 assert.deepEqual(qa.map(a=>a.actual.turnId),[retry.previousTurn,retry.newTurn]);
 const v1History=await readOnly('botExecution.artifactHistory',{scope,artifactId:ref.artifactId});
 assert.deepEqual(v1History.map(a=>({ref:a.ref,current:a.current,commit:a.gitProof?.commitSha})),[{ref,current:true,commit:retry.sha}]);
 const currentGate=await readOnly('botExecution.artifactQuality',{scope,ref});
 step('real-history-both-reviews-precisely-bound-to-author-v1',{visibleSummaries:summaries,independentReviews:actual.recordedReviews.filter(r=>r.bindingKey===old.bindingKey),
   originalTask:retry.sameReviewTask,previousTurn:retry.previousTurn,newTurn:retry.newTurn,authorVersion:ref,commit:retry.sha,observedWholeGate:currentGate});
 await screenshot('01-author-v1-with-old-and-new-independent-review');
 for(const {review,label} of receipts){
  const s=pane+' .wy-bot-review-record > summary';
  const text=await obs((selector,key,suffix)=>Array.from(document.querySelectorAll(selector)).map(x=>x.textContent?.trim())
   .find(t=>t?.includes(key)&&t.endsWith(suffix)),s,review.bindingKey,label);
  assert(text,'Expected in-scope original receipt summary');
  await click({selector:s,text});
  const receipt=await until(()=>obs((selector,id)=>{
   const got=Array.from(document.querySelectorAll(selector)).find(e=>e.open&&e.innerText?.includes(id));
   return got?.innerText??'';
  },pane+' .wy-bot-review-record',review.id),Boolean,'Actual expanded receipt '+label);
  assert(receipt.includes(review.reportVersionId)&&receipt.includes(ref.versionId)&&receipt.includes(review.reviewerId));
  step('real-expanded-history-'+review.verdict,{receipt,reviewId:review.id,authorVersion:ref.versionId});
  await screenshot('02-original-review-'+review.verdict);
 }
}
try{
 await start('a033-recovered-same-sha-read-only');
 await actualHistory();
 result.passed=true;
}catch(error){
 result.failure={message:String(error?.message??error),stack:String(error?.stack??'')};
 process.exitCode=1;save();
 if(app&&current)try{await screenshot('failure');}catch(error){result.screenshotError=String(error);}
}finally{
 if(app)try{await stop();}catch(error){result.cleanupError=String(error);process.exitCode=1;}
 if(result.sessions[0]?.processAfter?.state==='stopped'&&result.sessions[0]?.portAfter==='ECONNREFUSED'){
  try{const checked=inspect('--closed');saveJSON('closed',checked);result.businessRowsRetained=true;}
  catch(error){result.closedAuditError=String(error);process.exitCode=1;}
 }
 save();
}
