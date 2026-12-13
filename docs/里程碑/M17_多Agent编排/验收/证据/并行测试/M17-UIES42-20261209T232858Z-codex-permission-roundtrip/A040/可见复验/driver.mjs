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
assert.match(root,/^\/private\/tmp\/willyou-a040-rows-ready\.[A-Za-z0-9]{8}$/);
assert.equal(root,'/private/tmp/willyou-a040-rows-ready.yMRnRHBs');
const repo=join(root,'source'), evidence=join(root,'evidence');
const [mode,pinnedAsar,verificationArg]=process.argv.slice(2);
assert(['--preflight','--execute'].includes(mode));
const artifact=name=>name;
assert.equal(pinnedAsar,'326b1bd124e2e696fbe5837e6ad7617d71022ded35537c6c94e21415bbb08db3');
const verificationPath=realpathSync(verificationArg);
assert.equal(verificationPath,'/private/tmp/M17-A027-implementation-change.b3sFmfRD/package-verification.json');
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
const result={case:'M17-A040',coverage:'keyboard-only selection after exact async task-list readiness, then expansion of original X V1 PASS',build:{commit:verified.commit,asarSha256:verified.asarSha256,mainSha256:verified.mainSha256,executableSha256,verificationSha256},
 root,mode:process.argv[2],startedAt:new Date().toISOString(),input:[],shots:[],steps:[],sessions:[]};
const save=()=>saveJSON('result',result);
const step=(name,payload)=>{result.steps.push({name,payload});save();console.log(name);};
const inspect=()=>JSON.parse(execFileSync('/usr/bin/python3',[join(root,'audit.py')],{encoding:'utf8',timeout:8000}));
const preflight=inspect();
assert.equal(seed.userData,userData);
assert.equal(seed.dbSHA256,sha(database));assert.equal(preflight.runs.length,1);
assert.equal(preflight.runs[0].id,seed.workRunId);assert.equal(preflight.runs[0].state,'awaiting-continue');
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
const priorSource=()=> {
 assert.equal(sha(seed.priorClosed.db),seed.priorClosed.dbSha256);
 assert.equal(sha(join(seed.priorClosed.root,'evidence/manifest.json')),seed.priorClosed.manifestSha256);
 assert.equal(sha(join(seed.priorClosed.root,'evidence/result.json')),seed.priorClosed.resultSha256);
 for(const [file,digest] of Object.entries(seed.priorOriginalPaths))assert.equal(sha(file),digest);
};
const viewHost=group+' .wy-bot-group-content';
const tabSelector=detail+' button[role="tab"]';
const historicalText='原版历史记录，不作为当前目标的放行依据。';
const deliveryText='当前必要成果或质量门尚未齐备，不得交付。';
const tabs=['计划','任务','成员','成果'];
const readState=(enumerate=false)=>obs((dsel,pseg,containerSelector,tabSel,exactTitle,exactId,tabNames,review,expectedAttempt,enumMode)=>{
 const work=document.querySelector(dsel),body=work?.querySelector(pseg.split(' ').at(-1)),host=document.querySelector(containerSelector);
 const short=e=>(e?.textContent??'').trim().replace(/\s+/g,' ').slice(0,240);
 const exact=work?.querySelector('h2')?.innerText===exactTitle&&work?.querySelector('.wy-bot-detail-head')?.innerText.includes(exactId.slice(0,12));
 const active=document.activeElement;
 const selected=short(work?.querySelector('[role="tab"][aria-selected="true"]'));
 const attempt=Array.from(body?.querySelectorAll('h3')??[]).some(x=>short(x)==='review · 尝试 1');
 const labels=['本次尝试原用量与计量来源','精确版本交接单','角色指令与原交接读取回执'];
 const expectedRows=['one','review','after','audit','current-audit','independent','late'];
 const classify=e=>{
   if(e===host)return 'host:read-only-scroll';
   if(e?.matches(tabSel)&&tabNames.includes(short(e)))return 'tab:'+short(e);
   if(!body?.contains(e))return null;
   if(e.matches('button.wy-bot-row-link')&&e.parentElement===body){
     const k=short(e.querySelector('strong'));
     if(expectedRows.includes(k))return 'row:'+k;
   }
   if(e.tagName==='SUMMARY'){
     const text=short(e);
     if(e.parentElement?.matches('details.wy-bot-review-record')&&text.includes(review.bindingKey)&&e.querySelector('[data-state="PASS"]'))
       return 'history:original-X-V1-PASS';
     if(labels.includes(text))return 'read-section:'+text;
     if(/ · V[0-9]+ · (?:当前版本|历史版本) · [a-f0-9]{12}$/.test(text))return 'artifact-section:'+text;
   }
   if(e.tagName==='INPUT'&&e.getAttribute('aria-label')==='搜索本次会话')return 'search:field';
   if(e.tagName==='BUTTON'&&['搜索','打开原 M14 会话（只读）'].includes(short(e)))return 'read-button:'+short(e);
   if(e.tagName==='PRE'&&!e.isContentEditable&&e.classList.contains('wy-bot-document')&&
     e.parentElement?.tagName==='DETAILS'&&short(e.parentElement.querySelector(':scope > summary'))==='精确版本交接单'&&
     e.textContent.includes(expectedAttempt))return 'read-section:exact noneditable handoff';
   return null;
 };
 const identify=e=>{
   const known=classify(e);
   if(!known){
     const r=e?.getBoundingClientRect();
     return {known:null,tag:e?.tagName??null,text:short(e),title:e?.getAttribute('aria-label')??e?.getAttribute('title')??null,
       testId:e?.getAttribute('data-testid')??null,classes:String(e?.className??'').slice(0,160),
       rect:r?{top:r.top,bottom:r.bottom,left:r.left,right:r.right}:null};
   }
   const rect=e.getBoundingClientRect(),style=getComputedStyle(e),h=host.getBoundingClientRect();
   const unobstructed=[.25,.5,.75].some(fx=>[.28,.5,.72].some(fy=>{
     const x=rect.x+rect.width*fx,y=rect.y+rect.height*fy;
     if(x<h.x||x>=h.right||y<h.y||y>=h.bottom||x<1||x>=innerWidth-1||y<1||y>=innerHeight-1)return false;
     const hit=document.elementFromPoint(x,y);
     return hit===e||e.contains(hit);
   }));
   return {known,tag:e.tagName,text:short(e),rect:{top:rect.top,bottom:rect.bottom},clickable:unobstructed&&style.visibility==='visible'&&
     !e.disabled&&e.getAttribute('aria-disabled')!=='true'&&!e.closest('[inert]')};
 };
 if(enumMode){
   const elems=[host,...work?.querySelectorAll('button, summary, input, pre, a[href], [tabindex]')??[]].filter(Boolean);
   return {exact,selected,attempt,candidates:elems.filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility==='visible'&&
     !e.disabled&&!e.closest('[inert]')).map(identify).filter(e=>e.known)};
 }
 return {exact,selected,attempt,focus:identify(active),scrollTop:host?.scrollTop??null,scrollMax:host?host.scrollHeight-host.clientHeight:null};
},detail,pane,viewHost,tabSelector,seed.workTitle,workId,tabs,seed.priorReview,seed.sourceAttempts.review,enumerate);
const trace=[];
const note=(kind,before,after)=>{
 trace.push({kind,before,after});result.keyboard=trace;save();
};
const keySpec={
 Tab:{key:'Tab',code:'Tab',windowsVirtualKeyCode:9},
 Enter:{key:'Enter',code:'Enter',windowsVirtualKeyCode:13},
 ArrowDown:{key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40},
};
async function keyEvent(name,type,backward=false){
 assert(keySpec[name]&&['rawKeyDown','keyDown','keyUp'].includes(type));
 const opts={...keySpec[name],type,modifiers:backward?8:0};
 if(name==='Enter'&&type==='keyDown')Object.assign(opts,{text:'\r',unmodifiedText:'\r'});
 await guard();
 await app.cdp('Input.dispatchKeyEvent',opts,5000);
}
async function walkTab(current,allow,backward=false){
 const before=await readState();
 assert(before.exact&&before.focus.known===current&&before.focus.clickable&&allow.has(current));
 await keyEvent('Tab','rawKeyDown',backward);
 const down=await readState();
 note(backward?'Shift Tab down':'Tab down',before,down);
 const remainedInScope=down.exact&&down.selected===before.selected&&down.focus.known!==current&&allow.has(down.focus.known);
 if(!remainedInScope){result.rowsAtKeyboardStop=await observedRows();save();}
 assert(remainedInScope,'Tab entered an unrecognized control or changed page');
 await keyEvent('Tab','keyUp',backward);
 const after=await until(readState,x=>x.exact&&x.selected===down.selected&&x.focus.known===down.focus.known&&x.focus.clickable,
  'verified keyboard focus moved to the real viewport',1800);
 note(backward?'Shift Tab up':'Tab up',down,after);
 return after;
}
async function walkTo(from,to,allow,backward=false){
 const passed=new Set([from]);let current=from;
 for(let n=0;n<24;n++){
  const v=await walkTab(current,allow,backward);current=v.focus.known;
  if(current===to)return v;
  assert(!passed.has(current),'Focus escaped to a cyclic path');passed.add(current);
 }
 throw Error('Exact requested control not reached by bounded keyboard traversal');
}
async function activate(expected,verify,label){
 const before=await readState();
 assert(before.exact&&before.focus.known===expected&&before.focus.clickable);
 await keyEvent('Enter','keyDown');
 const pressed=await readState();note('Enter down '+label,before,pressed);
 assert(pressed.exact&&pressed.focus.known===expected,'Activation changed focus outside exact control');
 await keyEvent('Enter','keyUp');
 const after=await until(verify,Boolean,'real native keyboard activation of '+label,6000);
 note('Enter up '+label,pressed,await readState());
 return after;
}
async function arrowUntil(expected,probe,label){
 for(let i=0;i<12;i++){
  const value=await probe();
  if(value?.visible)return value;
  const before=await readState();
  assert(before.exact&&before.focus.known===expected&&before.focus.clickable&&before.scrollTop<before.scrollMax,
   'Exact focus and available scroll in registered host required');
  await keyEvent('ArrowDown','rawKeyDown');
  await keyEvent('ArrowDown','keyUp');
  const after=await until(readState,v=>v.exact&&v.focus.known===expected&&v.scrollTop>before.scrollTop,'real keyboard scroll change',1800);
  note('Arrow down '+label,before,after);
 }
 throw Error('Exact target did not enter viewport '+label);
}
const originalDetails=pane+' details.wy-bot-review-record';
const card=()=>obs((selector,who)=>{
 const candidates=[...document.querySelectorAll(selector)].filter(n=>n.querySelector('summary')?.innerText.includes(who.bindingKey));
 if(candidates.length!==1)return null;
 const d=candidates[0],state=d.querySelector('summary [data-state]')?.dataset.state;
 const original=[...d.querySelectorAll('small')].find(n=>n.innerText.includes(who.id)&&n.innerText.includes(who.targetVersionId));
 const r=original?.getBoundingClientRect(),s=d.querySelector('summary')?.getBoundingClientRect(),host=d.closest('.wy-bot-group-content')?.getBoundingClientRect();
 return {open:d.open,state,text:d.innerText,identityText:original?.innerText??null,visible:!!host&&!!r&&r.height>0&&r.top>=host.top&&
   r.bottom<=host.bottom&&r.bottom<=innerHeight&&s.top>=host.top};
},originalDetails,seed.priorReview);
const expectedKeys=seed.afterStaleNodes.map(x=>x.key).sort();
const observedRows=()=>obs((target,sel,id,container)=>{
 const work=document.querySelector(target),p=work?.querySelector(sel),h=document.querySelector(container);
 const exact=work?.querySelector('.wy-bot-detail-head')?.innerText.includes('Work '+id.slice(0,12))===true;
 const content=Array.from(p?.querySelectorAll(':scope > button.wy-bot-row-link')??[]);
 const rows=content.map(b=>{
   const r=b.getBoundingClientRect(),style=getComputedStyle(b);
   return {key:b.querySelector('strong')?.textContent?.trim()??null,tag:b.tagName,type:b.type,disabled:b.disabled,
     tabIndex:b.tabIndex,hidden:!b.getClientRects().length||style.visibility!=='visible'||!!b.closest('[hidden],[inert]'),
     inExactHost:!!h?.contains(b),height:r.height,top:r.top,bottom:r.bottom};
 });
 return {exact,selected:work?.querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim(),
   heading:p?.querySelector('h3')?.textContent?.trim()??null,
   waiting:p?.innerText.includes('尚无实际任务回执')??null,
   errors:[...p?.querySelectorAll('[role=alert]')??[]].map(e=>e.innerText),
   rows};
},detail,'.wy-bot-work-pane',workId,viewHost);
const rowsReady=v=>v.exact&&v.selected==='任务'&&v.heading==='实际派发与交接'&&!v.waiting&&!v.errors.length&&
 v.rows.map(row=>row.key).sort().join('\0')===expectedKeys.join('\0')&&
 v.rows.every(row=>row.tag==='BUTTON'&&row.type==='button'&&!row.disabled&&row.tabIndex===0&&!row.hidden&&row.inExactHost&&row.height>0);
async function requireStableRows(stage){
 const before=await observedRows();
 const samples=[before];
 result.rowReadiness??={};result.rowReadiness[stage]=samples;save();
 const tracking=async()=>{
  const x=await observedRows();
  if(JSON.stringify(x)!==JSON.stringify(samples.at(-1))){samples.push(x);save();}
  if(x.errors.length)throw Error('Actual task list reported a product error: '+x.errors.join(' | '));
  return x;
 };
 const first=await until(tracking,rowsReady,'all exact live task buttons loaded and can receive focus',11000);
 await pause(120);
 const settled=await until(tracking,x=>rowsReady(x)&&JSON.stringify(x)===JSON.stringify(first),'same exact row order and geometry after pending RPC settled',3000);
 samples.push(settled);save();
 return {before,ready:settled,observations:samples.length,initiallyPending:before.waiting&&!before.rows.length};
}
async function keyboardReview(){
 await btn('任务',tabSelector);
 await textAt(pane,'实际派发与交接');
 const begin=await requireStableRows('anchor before first actual Tab');
 step('Renderer attempt rows confirmed loaded and keyboard-focusable before any Tab',{readiness:begin});
 const allowedInitial=new Set(['tab:任务','tab:成员','tab:成果','row:one','row:review']);
 const anchor=await readState();
 assert(anchor.exact&&anchor.selected==='任务'&&anchor.focus.known==='tab:任务'&&anchor.focus.clickable);
 const trial=await walkTab('tab:任务',allowedInitial);
 assert.equal(trial.focus.known,'tab:成员');
 step('Representative actual keyboard focus changed from task to member tab',{from:anchor,to:trial});
 await walkTo('tab:成员','tab:成果',allowedInitial);
 const verified=await requireStableRows('artifact tab before leaving tab list');
 assert.deepEqual(verified.ready.rows.map(x=>x.key),begin.ready.rows.map(x=>x.key));
 await walkTo('tab:成果','row:review',allowedInitial);
 await activate('row:review',async()=>{
  const x=await readState();return x.exact&&x.selected==='任务'&&x.attempt;
 },'review row');
 const outcome=await readOnly('botExecution.attemptOutcomes',{scope,attemptId:seed.sourceAttempts.review});
 assert.deepEqual(outcome.recordedReviews.find(x=>x.id===seed.originalReview.id),seed.priorReview);
 const history=await until(card,x=>x?.state==='PASS'&&!x.open,'exact closed historical PASS card');
 const focused=await readState(true);
 assert(focused.exact&&focused.attempt&&focused.candidates.filter(x=>x.known==='history:original-X-V1-PASS').length===1);
 result.focusInventory=focused;save();
 const allow=new Set(focused.candidates.map(x=>x.known));
 await walkTo('row:review','history:original-X-V1-PASS',allow);
 await activate('history:original-X-V1-PASS',async()=>{
  const x=await card();return x?.open&&x.state==='PASS'&&x.text.includes(historicalText)&&x.identityText;
 },'historical PASS browser disclosure');
 const seen=await arrowUntil('history:original-X-V1-PASS',card,'old review IDs');
 assert(seen.identityText.includes(seed.priorReview.reportVersionId));
 await screenshot('01-keyboard-expanded-exact-X-V1-old-PASS');
 step('Exact old PASS features and IDs opened by keyboard and are visible',{history,seen,receipt:seed.priorReview});
 return allow;
}
async function keyboardDelivery(allow){
 await walkTo('history:original-X-V1-PASS','tab:成果',allow,true);
 await activate('tab:成果',async()=>{
  const x=await readState();return x.exact&&x.selected==='成果';
 },'artifacts tab');
 await textAt(pane,deliveryText);
 const notice=()=>obs((selector,wanted)=>{
  const n=[...document.querySelectorAll(selector)].find(x=>x.innerText===wanted);
  const r=n?.getBoundingClientRect(),host=n?.closest('.wy-bot-group-content')?.getBoundingClientRect();
  return n?{text:n.innerText,visible:!!host&&r.top>=host.top&&r.bottom<=host.bottom&&r.bottom<=innerHeight}:null;
 },pane+' .wy-bot-notice',deliveryText);
 const seen=await arrowUntil('tab:成果',notice,'delivery guard note');
 const actual=await readOnly('botExecution.deliveryReadiness',scope);
 assert.equal(actual.ready,false);assert.equal(actual.delivery,null);
 await screenshot('02-keyboard-visible-current-delivery-guard');
 step('Current delivery guard visible without a delivery receipt',{seen,actual:actual.nodes.map(n=>({key:n.nodeKey,status:n.status,reason:n.reason}))});
}
priorSource();
save();
try{
 await start('keyboard-original-review-and-delivery-guard');
 await realOpen();
 const allow=await keyboardReview();
 await keyboardDelivery(allow);
 await stop();
 const closed=inspect();assert.deepEqual(closed,preflight);priorSource();
 saveJSON('closed',{closedBusinessEqual:true,priorClosedSourceAndFilesUnchanged:true,priorRunState:preflight.runs[0].state});
 result.status='passed-bounded-keyboard-old-pass-and-current-delivery-guard';
}catch(error){
 result.status='failed-observed-e';result.failure={message:String(error),stack:error.stack};
 if(app&&current)try{await screenshot('failure');}catch(e){result.screenshotError=String(e);}
 throw error;
}finally{
 if(app)try{await stop();}catch(e){result.cleanupError=String(e);process.exitCode=1;}
 result.finishedAt=new Date().toISOString();save();
}
