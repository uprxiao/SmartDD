import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {createConnection} from 'node:net';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './geometry.mjs';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.match(root,/^\/private\/tmp\/willyou-a033-package-history\.[A-Za-z0-9]{8}$/);
assert.equal(root,'/private/tmp/willyou-a033-package-history.ZnqTtr9z');
const repo=root,evidence=join(root,'evidence');
const packageArg=process.argv[3],wantedAsar=process.argv[4];
assert.match(wantedAsar,/^[a-f0-9]{64}$/);
const mode=process.argv[2];
const referenceAsar='d88509511b28fc3ab4c36b5266332135d9d63feb303aeabde5c551eff29b4c40';
const referenceMain='f96b78426f168d035097cc5f90561f259ef73298235f337c444f2f4efd4cbebd';
const verificationPath=realpathSync(packageArg);
assert.equal(verificationPath,packageArg);
const referenceVerification='/private/tmp/willyou-a033-recovery-code.qGaZtbav/package-verification.json';
const replacementVerification='/private/tmp/M17-UI35-20261209T214434Z-4d646b-software-author-admission/package-verification.json';
assert.equal(verificationPath,mode==='--reference-preflight'?referenceVerification:replacementVerification);
const verified=JSON.parse(readFileSync(verificationPath));
const exe=realpathSync(join(verified.appPath,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(verified.appPath,'Contents/Resources/app.asar'));
const helper=realpathSync(join(verified.appPath,'Contents/Resources/native/willyou-process-identity'));
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const executableSha256=sha(exe);
assert.equal(verified.asarSha256,wantedAsar);
assert.match(verified.mainSha256,/^[a-f0-9]{64}$/);
if(mode==='--reference-preflight'){
 assert.equal(wantedAsar,referenceAsar);
 assert.equal(verified.mainSha256,referenceMain);
}else{
 assert.equal(wantedAsar,'683392ace046a914307eb5d94e9c294582d5ceea84a517986d95cef9257d3e8d');
 assert.equal(verified.mainSha256,'c421354cc8b9738286d357e7aa4fc9d790a12c68211f3fd594a0475290e9d86e');
 assert.notEqual(wantedAsar,referenceAsar,'Execution requires the independently verified replacement package');
 assert.notEqual(verified.mainSha256,referenceMain,'This run is for a changed production host fingerprint');
}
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
const result={case:'M17-A033',coverage:'new package cold-open compatibility of the same accepted historical Work, author V1 and prior review receipts; no issuance',build:{commit:verified.commit,asarSha256:verified.asarSha256,mainSha256:verified.mainSha256,executableSha256,verificationSha256,previousHostFingerprint:referenceMain},
 root,mode:process.argv[2],startedAt:new Date().toISOString(),input:[],shots:[],steps:[],sessions:[]};
const save=()=>saveJSON('result',result);
const step=(name,payload)=>{result.steps.push({name,payload});save();console.log(name,JSON.stringify(payload).slice(0,1400));};
const inspect=mode=>JSON.parse(execFileSync('/usr/bin/python3',[join(root,'prepare.py'),mode],{encoding:'utf8',timeout:12000}));
const preflight=inspect('--preflight'),baselinePath=join(evidence,'preflight.json');
assert.equal(seed.dbSha256,sha(database));
assert.equal(preflight.quickCheck,'ok');
assert(preflight.noActiveNativeTurn&&preflight.noCredentials);
assert.deepEqual(preflight,custody.baseline);
if(result.mode==='--preflight'||result.mode==='--reference-preflight'){
 saveJSON(result.mode==='--reference-preflight'?'reference-preflight':'preflight',{root,build:result.build,database:identity(database),databaseSha256:sha(database),baseline:preflight,startedApp:false});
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
 const file=join(evidence,'A033-package-history-'+name+'.png');await app.screenshot(file);
 result.shots.push({name,sha256:sha(file)});save();
}
async function start(name){
 const wrapper=realpathSync(join(root,'launch.sh'));
 app=await openElectron({userData,executable:wrapper,cwd:repo,inspectMain:true,env:guardedEnv});
 owner=who(app.processId);assert.equal(owner.state,'running');
 target=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
 dbIdentity=identity(database);
 const launch=await app.mainEvaluate(expression(targetId=>{
  const {readFileSync}=process.getBuiltinModule('fs');
  const {createHash}=process.getBuiltinModule('crypto');
  const {join}=process.getBuiltinModule('path');
  const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
  return {pid:process.pid,exe:process.execPath,home:process.env.HOME,cli:process.env.SMARTDD_CLI_HOME,userData:E.app.getPath('userData'),
   packaged:E.app.isPackaged,url:E.webContents.fromDevToolsTargetId(targetId)?.getURL(),
   appPath:E.app.getAppPath(),mainSha256:createHash('sha256').update(readFileSync(join(E.app.getAppPath(),'out/main/index.js'))).digest('hex'),
   switches:process.argv.filter(a=>/^--(?:proxy|host-resolver|remote-debugging)/.test(a)),updateDisabled:process.env.DISABLE_AUTOUPDATER,
   displays:E.screen.getAllDisplays().map(d=>d.bounds),windows:E.BaseWindow.getAllWindows().map(w=>({visible:w.isVisible(),bounds:w.getBounds()}))};
 },target),{label:'a033-verified-private-instance',synchronous:true});
 assert.equal(launch.pid,owner.pid);assert.equal(realpathSync(launch.exe),exe);assert.equal(launch.home,home);assert.equal(launch.cli,cli);
 assert.equal(launch.userData,userData);assert.equal(launch.packaged,true);assert.equal(launch.url,trusted);assert.equal(launch.updateDisabled,'1');
 assert.equal(launch.appPath,asar);assert.equal(launch.mainSha256,verified.mainSha256);assert.notEqual(launch.mainSha256,referenceMain);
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
const old=retry.originalReview,latest=retry.result,ref=retry.authorVersion;
const byChild=(selector,childText)=>click({selector,childSelector:'strong',childText});
const chapter={BLOCKED:{label:'受阻',review:old},PASS:{label:'通过',review:latest}};
const readFocus=(enumerate=false)=>obs((work,paneSelector,tabSelector,title,key,v1,exactWorkId,exactRunId,authorAttemptId,enumerate)=>{
 const d=document.querySelector(work),area=document.querySelector(paneSelector),el=document.activeElement;
 const workExact=d?.querySelector('.wy-bot-detail-head h2')?.textContent?.trim()===title;
 const raw=el?.textContent?.trim()??'',a=el?.tagName??'';
 const visibleRect=el?.getBoundingClientRect();
 const style=el&&getComputedStyle(el);
 const points=visibleRect?[.35,.5,.65].flatMap(fx=>[.28,.5,.73].map(fy=>[visibleRect.x+visibleRect.width*fx,visibleRect.y+visibleRect.height*fy])):[];
 const unobscured=points.some(([x,y])=>{
  if(x<1||y<1||x>=innerWidth-1||y>=innerHeight-1)return false;
  const hit=document.elementFromPoint(x,y);return hit===el||!!el?.contains(hit);
 });
 const clickable=workExact&&unobscured&&style?.visibility==='visible'&&!el?.disabled&&el?.getAttribute('aria-disabled')!=='true';
 const identify=e=>{
  if(!e||!area?.contains(e))return null;
  const route=[];
  for(let pos=e;pos&&pos!==area;pos=pos.parentElement){
   const sibling=Array.prototype.indexOf.call(pos.parentElement?.children??[],pos);
   route.unshift(pos.tagName+':'+sibling);
  }
  return {path:route.join('/'),tag:e.tagName,role:e.getAttribute('role'),className:String(e.className??''),
   text:e.textContent?.trim().slice(0,180)??'',ariaLabel:e.getAttribute('aria-label'),editable:!!e.isContentEditable};
 };
 const handoff=e=>{
  const p=e?.parentElement,h=p?.querySelector(':scope > summary')?.textContent?.trim(),txt=e?.textContent??'';
  return e?.tagName==='PRE'&&e.classList.contains('wy-bot-document')&&!e.isContentEditable&&p?.tagName==='DETAILS'&&p.open&&h==='精确版本交接单'&&
   txt.includes('"workId": "'+exactWorkId+'"')&&txt.includes('"workRunId": "'+exactRunId+'"')&&
   txt.includes('"attemptId": "'+authorAttemptId+'"')&&txt.includes('"itemId": "one"');
 };
 if(enumerate){
  const candidates=Array.from(area?.querySelectorAll('button,summary,input,select,textarea,a[href],[tabindex],pre')??[])
   .filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility==='visible'&&!e.disabled&&e.getAttribute('aria-disabled')!=='true')
   .filter(e=>e.tagName==='PRE'?handoff(e):e.tabIndex>=0||e.tagName==='SUMMARY')
   .map(identify);
  const authorPanel=Array.from(area?.querySelectorAll('h3')??[]).some(x=>x.textContent?.trim()==='one · 尝试 1');
  return {workExact,authorPanel,candidates,exactHandoffReadOnly:candidates.filter(x=>x.tag==='PRE').length};
 }
 let known=null;
 if(area?.contains(el)&&handoff(el))known='read-only:exact-author-handoff';
 else if(el?.matches(tabSelector)&&['计划','任务','成员','成果'].includes(raw))known='tab:'+raw;
 else if(area?.contains(el)&&a==='BUTTON'&&el.parentElement===area){
  const row=el.querySelector('strong')?.textContent?.trim();
  if(['one','cases','coverage','qa'].includes(row))known='row:'+row;
 }
 else if(area?.contains(el)&&a==='SUMMARY'){
  if(el.parentElement?.matches('.wy-bot-review-record')&&raw.includes(key)&&raw.endsWith('受阻'))known='review:BLOCKED';
  else if(el.parentElement?.matches('.wy-bot-review-record')&&raw.includes(key)&&raw.endsWith('通过'))known='review:PASS';
  else if(raw.includes('V1 · 当前版本')&&raw.includes(v1))known='section:author-v1';
  else if(['本次尝试原用量与计量来源','精确版本交接单','角色指令与原交接读取回执'].includes(raw))known='section:'+raw;
 }
 else if(area?.contains(el)&&a==='INPUT'&&el.getAttribute('aria-label')==='搜索本次会话')known='field:搜索本次会话';
 else if(area?.contains(el)&&a==='BUTTON'&&['搜索','打开原 M14 会话（只读）'].some(s=>raw===s))known='read-control:'+raw;
 return {known,identity:identify(el),tag:a,text:raw.slice(0,180),workExact,clickable,selectedTab:d?.querySelector('[role=tab][aria-selected=true]')?.textContent?.trim()??null,
  top:visibleRect?.top??null,bottom:visibleRect?.bottom??null,documentFocused:document.hasFocus()};
},details,pane,tabs,seed.title,old.bindingKey,ref.digest.slice(0,12),seed.workId,seed.workRunId,seed.candidate.attemptId,enumerate);

const keyboardTrace=[];
async function keyEvent(name,type){
 assert.equal(name,'Tab');const code=9;
 await guard();
 await app.cdp('Input.dispatchKeyEvent',{type,key:name,code:name,windowsVirtualKeyCode:code},4500);
}
function captureFocus(label,before,after){
 keyboardTrace.push({label,before,after});
 result.keyboard=keyboardTrace;save();
}
async function pressedTab(beforeExpected,afterExpected=undefined,inventory=undefined){
 const before=await readFocus();
 const preobserved=x=>!inventory||inventory.candidates.some(entry=>JSON.stringify(entry)===JSON.stringify(x.identity));
 assert(preobserved(before),'The active control is outside the exact preobserved author detail inventory');
 assert.equal(before.known,beforeExpected);
 assert(before.workExact&&before.selectedTab==='任务'&&before.clickable,'Original focus must be exact and interactable');
 await keyEvent('Tab','rawKeyDown');
 const down=await readFocus();
 captureFocus('Tab-down',before,down);
 assert(down.known&&down.known!==before.known&&down.workExact&&down.selectedTab==='任务','Tab focus identity is unknown or unchanged');
 assert(preobserved(down),'Tab target was not present in the exact preobserved author detail inventory');
 if(afterExpected)assert.equal(down.known,afterExpected);
 await keyEvent('Tab','keyUp');
 const after=await readFocus();
 captureFocus('Tab-up',down,after);
 assert.equal(after.known,down.known);
 assert(preobserved(after),'Keyup focus moved out of the observed author detail');
 assert(after.workExact&&after.selectedTab==='任务','Tab left the read-only case');
 return until(readFocus,v=>v.known===after.known&&v.clickable&&v.workExact,'Exact Tab target is now in the real viewport',1800);
}
async function pathTo(current,wanted,inventory,limit=18){
 const observed=new Set([current]);
 for(let i=0;i<limit;i++){
  const next=await pressedTab(current,undefined,inventory);
  const id=next.known;
  if(id===wanted)return next;
  assert(!observed.has(id),'Keyboard traversal repeated a prior focus');
  observed.add(id);
  assert(id.startsWith('row:')||id.startsWith('section:')||id.startsWith('field:')||id.startsWith('read-control:')||id==='read-only:exact-author-handoff',
   'Keyboard went to a different review or outside the expected read-only details');
  current=id;
 }
 throw Error('Original history summary did not acquire keyboard focus in the bounded path');
}

async function actualHistory(){
 await click({selector:'[data-testid="nav-home"]'});
 await click({selector:'[data-testid="sidebar-project"][data-project-id='+JSON.stringify(projectId)+'] [data-testid="sidebar-project-team"]'});
 await textAt(group+' header h1',seed.teamName);
 await byChild(group+' .wy-bot-work-list button',seed.title);
 await textAt(details+' .wy-bot-detail-head h2',seed.title);
 await textAt(details+' .wy-bot-detail-head','Work '+seed.workId.slice(0,12));
 await btn('任务',tabs);
 await textAt(pane,'实际派发与交接');

 const anchor=await readFocus();
 captureFocus('known-anchor-after-real-task-tab-click',null,anchor);
 assert.equal(anchor.known,'tab:任务');
 const trial=await pressedTab('tab:任务','tab:成员');
 assert(trial.clickable);
 step('representative-real-tab-changed-focus-to-known-member-view-control',{before:anchor,after:trial});
 await screenshot('01-representative-tab-focus');
 await pressedTab('tab:成员','tab:成果');
 const author=await pressedTab('tab:成果','row:one');
 assert(author.clickable,'The exact author row did not arrive in the real viewport');
 await byChild(pane+' button','one');
 const selected=await readFocus();
 captureFocus('real-ordinary-author-click-after-bounded-tab',author,selected);
 assert.equal(selected.known,'row:one');
 await textAt(pane,'本次成果及复核记录');
 await textAt(pane,'one · 尝试 1');

 const history=await until(()=>obs((s,key,authorDigest)=>{
  const el=document.querySelector(s);
  const cards=Array.from(el?.querySelectorAll('.wy-bot-review-record > summary')??[]).map(e=>e.innerText?.trim()).filter(text=>text?.includes(key));
  const v1=Array.from(el?.querySelectorAll('summary')??[]).map(e=>e.innerText?.trim()).find(text=>text?.includes('V1 · 当前版本')&&text.includes(authorDigest));
  return {cards,authorV1:v1};
 },pane,old.bindingKey,ref.digest.slice(0,12)),v=>v.cards.length===2&&v.authorV1,'Both attached QA records rendered on exact author V1');
 for(const {label} of Object.values(chapter))assert(history.cards.some(c=>c.endsWith(label)));
 step('real-qa-history-summaries-on-same-author-v1',{history,authorV1:ref.versionId,commitFromUnchangedClosedStore:retry.sha});
 await screenshot('02-author-attempt-both-history-records');
 const inventory=await readFocus(true);
 assert(inventory.workExact&&inventory.authorPanel&&inventory.exactHandoffReadOnly===1);
 assert(inventory.candidates.some(e=>e.tag==='SUMMARY'&&e.text.includes(old.bindingKey)&&e.text.endsWith('受阻')));
 assert(inventory.candidates.some(e=>e.tag==='SUMMARY'&&e.text.includes(old.bindingKey)&&e.text.endsWith('通过')));
 result.authorFocusInventories=[inventory];save();
 const reached=await pathTo('row:one','review:BLOCKED',inventory);
 step('old-receipt-visible-under-new-host-without-activation',{reached,identitiesFromImmutableFixture:{
   original:old.id,current:latest.id,author:ref.versionId,candidateCommit:retry.sha
 }});
 await screenshot('03-on-screen-historical-review-and-current-v1');
}
try{
 await start('a033-new-package-history-read-only');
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
