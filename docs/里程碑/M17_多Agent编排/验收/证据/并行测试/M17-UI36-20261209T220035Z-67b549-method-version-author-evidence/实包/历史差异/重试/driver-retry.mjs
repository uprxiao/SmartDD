import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,lstatSync,readFileSync,readdirSync,realpathSync,unlinkSync,writeFileSync} from 'node:fs';
import {createConnection} from 'node:net';
import {dirname,join,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {expression,locate,stableHoverPoint,assertFinalStablePoint} from './geometry.mjs';
import {openElectron,pause} from './electron-harness.mjs';

const root='/private/tmp/willyou-b034-objects.lNHCXUFP';
assert.equal(dirname(realpathSync(fileURLToPath(import.meta.url))),root);
const [mode,reportArg,expectedAsar]=process.argv.slice(2);
assert(['--package-preflight','--preflight','--execute'].includes(mode));
assert.match(expectedAsar,/^[0-9a-f]{64}$/);
assert.equal(reportArg,realpathSync(reportArg));
assert.match(reportArg,/^\/private\/tmp\/[^/]+\/package-verification\.json$/);
const verification=JSON.parse(readFileSync(reportArg));
const packageRoot=join(dirname(reportArg),'package/mac-arm64/WillYou.app');
assert.equal(packageRoot,verification.appPath);
assert.equal(packageRoot,realpathSync(packageRoot));
assert.equal(verification.asarSha256,expectedAsar);
assert.match(verification.mainSha256,/^[0-9a-f]{64}$/);
assert(['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'].every(k=>verification.smoke[k]==='passed'));
const exe=join(packageRoot,'Contents/MacOS/WillYou'),asar=join(packageRoot,'Contents/Resources/app.asar');
const identityHelper=join(packageRoot,'Contents/Resources/native/willyou-process-identity');
const sha=b=>createHash('sha256').update(b).digest('hex'),fileSha=p=>sha(readFileSync(p));
assert.equal(fileSha(asar),expectedAsar);
assert.equal(fileSha(identityHelper),verification.native['native/willyou-process-identity']);
const build={report:reportArg,reportSha256:fileSha(reportArg),asarSha256:expectedAsar,mainSha256:verification.mainSha256,executableSha256:fileSha(exe)};
const evidence=join(root,'evidence-retry'),saveJSON=(key,obj)=>writeFileSync(join(evidence,key+'.json'),JSON.stringify(obj,null,2)+'\n',{mode:0o600});
if(mode==='--package-preflight'){
 saveJSON('package-preflight',{build,startedApp:false});console.log(JSON.stringify(build));process.exit(0);
}

const owns=p=>p.startsWith(root+'/')&&realpathSync(p)===p;
const ownIdentity=p=>{assert(owns(p),p);const info=lstatSync(p,{bigint:true});return {dev:String(info.dev),ino:String(info.ino)};};
const prepared=join(root,'prepared.json'),f=JSON.parse(readFileSync(prepared));
const home=join(root,'home'),cli=join(root,'cli'),data=join(root,'userData'),tmp=join(root,'tmp'),db=join(data,'smartdd.db');
const emptyObjects=join(root,'empty-objects');
assert(Object.keys(process.env).every(k=>['PATH','HOME','TMPDIR','LANG','LC_ALL','__CF_USER_TEXT_ENCODING','WY_B034_RUN'].includes(k)));
assert.equal(process.env.HOME,home);assert.equal(process.env.TMPDIR,tmp);
assert.equal(process.env.WY_B034_RUN,'isolated-only');
assert.equal(data,f.privateData);assert.equal(home,f.home);
for(const p of [home,cli,data,tmp,f.tree,f.A.root,f.C.root,emptyObjects,f.v1.markdownPath,f.v2.markdownPath,db])assert(owns(p),p);
assert.equal(readdirSync(emptyObjects).length,0);
assert(f.controlledCarrierClosure.noActiveNative);assert.equal(f.controlledCarrierClosure.settledSyntheticCarriers.length,3);
assert.equal(f.v1.artifact.ref.artifactId,f.v2.artifact.ref.artifactId);
assert.notEqual(f.v1.commit,f.v2.commit);assert.notEqual(f.v1.fileHash,f.v2.fileHash);
const gitEnv={PATH:'/usr/bin:/bin',HOME:home,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_SYSTEM:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',
 GIT_OPTIONAL_LOCKS:'0',GIT_NO_LAZY_FETCH:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0'};
const git=(cwd,...args)=>{
 assert(owns(cwd),cwd);
 return execFileSync('/usr/bin/git',args,{cwd,env:gitEnv,timeout:6000});
};
const clean=s=>s.toString('utf8').trim();
const common=clean(git(f.A.root,'rev-parse','--path-format=absolute','--git-common-dir'));
assert.equal(common,join(f.A.root,'.git'));
assert.equal(clean(git(f.tree,'rev-parse','--path-format=absolute','--git-common-dir')),common);
const objects=join(common,'objects'),info=join(objects,'info'),pointer=join(info,'alternates'),httpPointer=join(info,'http-alternates');
assert(owns(objects)&&owns(info));
const objectIdentity=ownIdentity(objects),infoIdentity=ownIdentity(info),dbIdentity=ownIdentity(db);
const gitSnapshot=()=>{
 assert(!existsSync(pointer)&&!existsSync(httpPointer));
 assert.deepEqual(ownIdentity(objects),objectIdentity);
 assert.deepEqual(ownIdentity(info),infoIdentity);
 assert.equal(clean(git(f.A.root,'remote')),'');
 const rawVersions=[f.v1,f.v2].map(v=>{
  assert.equal(fileSha(v.markdownPath),v.artifact.ref.digest);
  assert.equal(sha(git(f.tree,'show',v.commit+':local.txt')),v.fileHash);
  return {commit:v.commit,sha256:v.fileHash,markdownSha256:v.artifact.ref.digest};
 });
 const refs=Object.fromEntries([f.A.root,f.tree,f.b1.workspace.path].map(p=>[relative(root,p),{
  head:clean(git(p,'rev-parse','HEAD')),status:git(p,'status','--porcelain','-z').toString('hex'),currentLocalFile:fileSha(join(p,'local.txt')),
  index:fileSha(clean(git(p,'rev-parse','--path-format=absolute','--git-path','index'))),
 }]));
 assert.equal(refs[relative(root,f.tree)].head,f.later);
 return {rawVersions,refs,objects:objectIdentity,info:infoIdentity,noAlt:true};
};
const dbAudit=()=>JSON.parse(execFileSync('/usr/bin/python3',[join(root,'db-audit.py')],{encoding:'utf8',timeout:8000}));
const pre={build,fixtureSha256:fileSha(prepared),git:gitSnapshot(),db:dbAudit(),closedDbSha256:fileSha(db),startedApp:false};
const original=JSON.parse(readFileSync(join(root,'evidence/preflight.json')));
const previousResult=JSON.parse(readFileSync(join(root,'evidence/result.json')));
assert.deepEqual(pre.build,original.build);assert.deepEqual(pre.git,original.git);
assert.deepEqual(pre.db,original.db);assert.equal(pre.fixtureSha256,original.fixtureSha256);
assert.equal(previousResult.shutdown.exit.code,0);assert(previousResult.shutdown.portReleased);
assert(previousResult.post.gitAndProtectedDbSame&&previousResult.restored.absent);

if(mode==='--preflight'){
 saveJSON('preflight',pre);console.log(JSON.stringify({build,root,versions:pre.git.rawVersions,db:pre.db.counts}));process.exit(0);
}
assert.deepEqual(pre,JSON.parse(readFileSync(join(evidence,'preflight.json'))));
assert(!existsSync(join(evidence,'result.json')));

const trustedUrl=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const result={root,caseIds:['M18-B034','M17-A027','M17-A041'],scope:'B034 exact Git UI read, missing alternate access and restored positive. Native and dispatch fixture only.',build,inputs:[],steps:[],shots:[],networkAttempts:[],startedAt:new Date().toISOString()};
let app,owner,target,port,injected;
const save=()=>saveJSON('result',result);
const who=pid=>JSON.parse(execFileSync(identityHelper,[String(pid)],{encoding:'utf8',timeout:4000}));
async function guard(){
 assert(app&&owner&&target);
 assert.deepEqual(who(owner.pid),owner);assert.deepEqual(ownIdentity(db),dbIdentity);
 const info=(await app.cdp('Target.getTargetInfo')).targetInfo;
 assert.equal(info.targetId,target);assert.equal(info.url,trustedUrl);assert.equal(info.type,'page');
}
async function observed(fn,...args){await guard();return app.evaluate(expression(fn,...args));}
async function input(command,args){
 await guard();result.inputs.push({command,args});save();return app.cdp('Input.'+command,args);
}
async function until(fn,predicate,label,timeout=10000){
 const end=Date.now()+timeout;let state;
 while(Date.now()<end){state=await fn();if(predicate(state))return state;await pause(90);}
 throw Error(label+': '+JSON.stringify(state)?.slice(0,1500));
}
const group='[data-testid=bot-group]',detail='.wy-bot-work-detail',pane=detail+' .wy-bot-work-pane',diff='[data-testid=bot-artifact-diff]';
async function focusData(inv=false){
 return observed((selector,exactTitle,invent)=>{
  const work=document.querySelector(selector),active=document.activeElement;
  const exact=work?.querySelector('h2')?.textContent?.trim()===exactTitle;
  function signature(el){
   if(!el||!work?.contains(el))return null;
   const parts=[];for(let it=el;it!==work;it=it.parentElement)parts.unshift(Array.prototype.indexOf.call(it.parentElement.children,it));
   return JSON.stringify({parts,tag:el.tagName,text:(el.textContent??'').trim().slice(0,130)});
  }
  const select=Array.from(work?.querySelectorAll('select')??[]).find(s=>s.closest('label')?.querySelector(':scope > span')?.textContent.trim()==='精确成果版本');
  const inventory=invent?Array.from(work?.querySelectorAll('button,summary,a[href],select,[tabindex],pre')??[]).filter(e=>e.getClientRects().length&&!e.disabled&&getComputedStyle(e).visibility==='visible'&&!e.matches('input,textarea,[contenteditable=true]')).map(signature):undefined;
  return {exact,active:signature(active),selectActive:select===active,selectValue:select?.value,
   options:Array.from(select?.options??[]).map(o=>({id:o.value,disabled:o.disabled,label:o.textContent})),inventory};
 },detail,f.A.title,inv);
}
async function key(name,vk,type){
 return input('dispatchKeyEvent',{type,key:name,code:name,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk});
}
async function tabTo(spec,tabStops=14,forceFocus=false){
 const initial=await focusData(true);assert(initial.exact&&initial.active&&initial.inventory.includes(initial.active),'Uncertain starting Tab focus');
 const seen=new Set([initial.active]),inventory=new Set(initial.inventory);
 for(let i=0;i<tabStops;i++){
  const candidate=await observed(locate,spec);
  const focus=await focusData();
  if(forceFocus?candidate.clickable&&focus.selectActive:candidate.clickable)return;
  await key('Tab',9,'rawKeyDown');
  const next=await focusData();
  result.steps.push({name:'guarded-tab-focus',previous:focus.active,next:next.active});save();
  assert(next.exact&&inventory.has(next.active)&&!seen.has(next.active),'Tab left the exact preobserved Work controls');
  seen.add(next.active);
  await key('Tab',9,'keyUp');
  assert.equal((await focusData()).active,next.active);
 }
 throw Error('Bounded real Tab did not reveal requested Work control');
}
async function click(spec,{tab=false}={}){
 if(tab&&!(await observed(locate,spec)).clickable)await tabTo(spec);
 const p=await until(async()=>{
  const now=await observed(locate,spec);if(now.hover)await input('dispatchMouseEvent',{type:'mouseMoved',x:now.x,y:now.y});return now;
 },q=>q.clickable,'Exact visible enabled control '+JSON.stringify(spec),4000);
 const stable=await stableHoverPoint({initial:p,measure:v=>observed(locate,spec,v),move:v=>input('dispatchMouseEvent',{type:'mouseMoved',x:v.x,y:v.y})});
 assertFinalStablePoint(stable,await observed(locate,spec,stable.point));
 for(const type of ['mousePressed','mouseReleased'])await input('dispatchMouseEvent',{type,...stable.point,button:'left',clickCount:1});
}
async function shot(name){
 await guard();const p=join(evidence,name+'.png');await app.screenshot(p);
 result.shots.push({name,sha256:fileSha(p)});save();
}
const versionSelect={selector:pane+' label select',label:'精确成果版本'};
const diffButton=v=>({selector:pane+' button',text:'查看成果 V'+v.artifact.ref.ordinal+' 原版本差异（只读）'});
async function selectHistory(v){
 const v1=v.artifact.ref.versionId;
 let status=await focusData();assert(status.exact&&status.options.some(o=>o.id===v1&&!o.disabled));
 if(!status.selectActive)await tabTo(versionSelect,10,true);
 status=await focusData();assert(status.exact&&status.selectActive);
 const currentIndex=status.options.findIndex(o=>o.id===status.selectValue),desiredIndex=status.options.findIndex(o=>o.id===v1);
 assert.equal(Math.abs(currentIndex-desiredIndex),1);
 const [arrow,vk]=currentIndex<desiredIndex?['ArrowDown',40]:['ArrowUp',38];
 await key(arrow,vk,'rawKeyDown');
 await key(arrow,vk,'keyUp');
 // A collapsed HTML select may invoke a platform popup on macOS. Stop unless
 // real renderer state settles. No focus emulation or shortcut past the menu.
 const selected=await until(focusData,v=>v.exact&&v.selectActive&&v.selectValue===v1,'The exact history option must actually commit from the real Chromium keyboard event',1800);
 result.steps.push({name:'real-background-history-select',before:status,after:selected});save();
}
async function readDiff(){
 return observed(selector=>{
  const root=document.querySelector(selector);if(!root)return null;
  const a=Array.from(root.querySelectorAll('*')),shadows=[];
  for(const el of a)if(el.shadowRoot)shadows.push(el.shadowRoot.textContent);
  const rendered=a.filter(e=>e.children.length===0&&e.getClientRects().length).map(e=>e.textContent).join('\n')+shadows.join('\n');
  const patchProperties=[];
  for(const el of a){
   const key=Object.getOwnPropertyNames(el).find(k=>k.startsWith('__reactFiber$'));
   let fiber=key&&el[key];
   for(let i=0;fiber&&i<25;i++,fiber=fiber.return){
    const p=fiber.memoizedProps;
    if(p?.path==='local.txt'&&typeof p.patch==='string'&&typeof p.before==='string'&&typeof p.after==='string'){
     patchProperties.push({before:p.before,after:p.after,patch:p.patch});break;
    }
   }
  }
  return {headline:root.querySelector('h3,h4')?.textContent??'',rendered,
   sourceTitle:Array.from(root.querySelectorAll('[title]')).map(e=>e.title).find(t=>t.includes(' → ')),
   errors:Array.from(root.querySelectorAll('[role=alert]')).map(e=>e.textContent),patchProperties,
   files:Array.from(root.querySelectorAll('.agent-diff-file-name')).map(e=>e.title),
   editables:root.querySelectorAll('textarea,input,[contenteditable=true]').length};
 },diff);
}
async function checkDiff(v,label,deny=false){
 const selection=await focusData();assert(selection.exact&&selection.selectValue===v.artifact.ref.versionId);
 await click(diffButton(v),{tab:true});
 const observed=await until(readDiff,q=>q&&(q.errors.length>0||q.rendered.includes(v.marker)&&q.patchProperties.length>0),'Actual Git Diff result '+label);
 if(deny){
  assert(observed.errors.some(e=>e.includes('需要同一已核本地 Git 对象库')),JSON.stringify(observed.errors));
  assert.equal(observed.files.length,0);assert.equal(observed.patchProperties.length,0);
  for(const text of [f.v1.marker,f.v2.marker])assert(!observed.rendered.includes(text));
 }else{
  assert.deepEqual(observed.errors,[]);
  assert.deepEqual(observed.files,['local.txt']);assert.equal(observed.editables,0);
  assert.equal(observed.sourceTitle,v.base+' → '+v.commit);
  assert(observed.rendered.includes('成果 V'+v.artifact.ref.ordinal+' · 原版本差异（只读）'));
  assert(observed.rendered.includes(f.baseBytes.split('\n')[0]));
  assert(observed.patchProperties.some(e=>e.before===f.baseBytes&&sha(e.after)===v.fileHash&&e.patch.includes('+'+v.marker)));
  for(const text of [f.laterBytes,f.mainBytes,f.otherBytes])assert(!observed.rendered.includes(text.trim()));
 }
 await shot(label);result.steps.push({name:label,version:v.artifact.ref,base:v.base,head:v.commit,observed});save();
}
function injectPointer(){
 assert(!existsSync(pointer)&&!existsSync(httpPointer));
 assert.deepEqual(ownIdentity(objects),objectIdentity);assert.deepEqual(ownIdentity(info),infoIdentity);
 assert.equal(readdirSync(emptyObjects).length,0);
 const payload=emptyObjects+'\n';
 writeFileSync(pointer,payload,{flag:'wx',mode:0o600});
 injected={identity:ownIdentity(pointer),sha256:sha(payload),pointer,emptyObjects};result.injection=injected;save();
}
function restorePointer(){
 if(!injected)return;
 assert.deepEqual(ownIdentity(pointer),injected.identity);
 assert.equal(fileSha(pointer),injected.sha256);
 unlinkSync(pointer);injected=undefined;
 assert(!existsSync(pointer)&&!existsSync(httpPointer));
 result.restored={pointer,absent:true};save();
}
async function closedPort(){
 return new Promise((yes,no)=>{
  const socket=createConnection({host:'127.0.0.1',port});
  socket.setTimeout(900,()=>{socket.destroy();no(Error('Close probe timeout'));});
  socket.on('connect',()=>{socket.destroy();yes(false);});
  socket.on('error',e=>e.code==='ECONNREFUSED'?yes(true):no(e));
 });
}
const cliEnvironment={
 WY_B034_EXEC:exe,HOME:home,CFFIXED_USER_HOME:home,SMARTDD_USER_DATA:data,SMARTDD_CLI_HOME:cli,USERPROFILE:cli,TMPDIR:tmp,
 XDG_CONFIG_HOME:join(cli,'config'),XDG_DATA_HOME:join(cli,'data'),XDG_CACHE_HOME:join(cli,'cache'),ZDOTDIR:cli,
 CODEX_HOME:join(cli,'.codex'),CLAUDE_CONFIG_DIR:join(cli,'.claude'),DISABLE_AUTOUPDATER:'1',
 HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1',
 GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_SYSTEM:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_NO_LAZY_FETCH:'1',GIT_TERMINAL_PROMPT:'0',GIT_ALLOW_PROTOCOL:'',
};
async function boot(){
 app=await openElectron({userData:data,executable:join(root,'launch.sh'),cwd:root,inspectMain:true,env:cliEnvironment});
 owner=who(app.processId);assert.equal(owner.state,'running');
 target=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
 port=app.port;
 const about=await app.mainEvaluate(expression(targetId=>{
  const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
  const {readFileSync}=process.getBuiltinModule('fs'),{createHash}=process.getBuiltinModule('crypto'),{join}=process.getBuiltinModule('path');
  return {pid:process.pid,exec:process.execPath,userData:E.app.getPath('userData'),appPath:E.app.getAppPath(),
   isPackaged:E.app.isPackaged,home:process.env.HOME,cli:process.env.SMARTDD_CLI_HOME,url:E.webContents.fromDevToolsTargetId(targetId)?.getURL(),
   updateDisabled:process.env.DISABLE_AUTOUPDATER,mainSha256:createHash('sha256').update(readFileSync(join(E.app.getAppPath(),'out/main/index.js'))).digest('hex'),
   switches:process.argv.filter(x=>/^--(?:proxy|host-resolver|remote-debugging|disable-background-networking)/.test(x)),
   displays:E.screen.getAllDisplays().map(d=>d.bounds),windows:E.BaseWindow.getAllWindows().map(w=>({visible:w.isVisible(),bounds:w.getBounds()}))};
 },target),{label:'b034-owned-app-readonly-about',synchronous:true});
 assert.equal(about.pid,owner.pid);assert.equal(realpathSync(about.exec),exe);assert.equal(about.userData,data);
 assert.equal(about.home,home);assert.equal(about.cli,cli);assert.equal(about.appPath,asar);assert(about.isPackaged);
 assert.equal(about.updateDisabled,'1');assert.equal(about.url,trustedUrl);assert.equal(about.mainSha256,build.mainSha256);
 assert(about.switches.includes('--proxy-server=http://127.0.0.1:1'));
 assert(about.switches.includes('--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'));
 assert(about.switches.includes('--remote-debugging-address=127.0.0.1'));
 const portArg=about.switches.find(x=>x.startsWith('--remote-debugging-port='));
 port=Number(portArg?.split('=')[1]);assert(Number.isSafeInteger(port)&&port>1024);
 assert(about.windows.some(w=>w.visible&&about.displays.some(d=>w.bounds.x<d.x+d.width&&d.x<w.bounds.x+w.bounds.width&&w.bounds.y<d.y+d.height&&d.y<w.bounds.y+w.bounds.height)));
 result.launch={owner,target,port,about};save();
 console.log('ACTUAL '+JSON.stringify({root,pid:owner.pid,port,target}));
 await guard();await app.cdp('Network.enable');
 app.onCDP('Network.requestWillBeSent',evt=>{
  const u=new URL(evt.request.url);
  if(u.protocol==='http:'||u.protocol==='https:'){result.networkAttempts.push({origin:u.origin,method:evt.request.method});save();}
 });
 await app.waitFor('Boolean(document.querySelector("[data-testid=nav-home]")&&window.electronAPI)',12000);
}
async function stop(){
 if(!app)return;
 const a=app,pid=a.processId;
 result.shutdown={pid};
 try{
  result.shutdown.request=await a.mainEvaluate(expression((ownedId,ownedData)=>{
   const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
   if(process.pid!==ownedId||E.app.getPath('userData')!==ownedData)throw Error('Only exact private App may close');
   setTimeout(()=>E.app.quit(),120);return true;
  },pid,data),{label:'b034-quit-only-owned-app',synchronous:true,timeoutMs:6000});
 }catch(error){result.shutdown.requestError=String(error);save();}
 try{result.shutdown.exit=await a.waitForExit(15000);}catch(error){result.shutdown.waitError=String(error);save();}
 finally{
  writeFileSync(join(evidence,'instance-'+pid+'.log'),a.logs(),{mode:0o600});
  result.shutdown.rendererErrors=a.rendererErrors;await a.close();app=undefined;
  result.shutdown.pidStopped=await until(()=>who(pid),v=>v.state==='stopped','Owned app process stop',7000);
  if(port)result.shutdown.portReleased=await until(closedPort,Boolean,'Owned loopback port release',3500);
  save();
 }
}
async function navigate(){
 await click({selector:'[data-testid=nav-home]'});
 const teamBtn={selector:'[data-testid=sidebar-project][data-project-id='+JSON.stringify(f.A.projectId)+'] [data-testid=sidebar-project-team]'};
 if(!(await observed(locate,teamBtn)).clickable){
  const toggle={selector:'[data-testid=sidebar-project][data-project-id='+JSON.stringify(f.A.projectId)+'] [data-testid=sidebar-project-toggle][aria-expanded=false]'};
  await click(toggle);
 }
 await click(teamBtn);
 await until(()=>observed(s=>document.querySelector(s)?.innerText??'',group+' header h1'),v=>v.includes(f.A.teamName),'Exact fixture team opened');
 await openExactArtifact();
}
async function openExactArtifact(){
 await click({selector:group+' .wy-bot-work-list button',childSelector:'strong',childText:f.A.title});
 await until(()=>observed(s=>document.querySelector(s)?.textContent??'',detail+' h2'),v=>v.trim()===f.A.title,'Exact fixture work opened');
 await until(()=>observed(s=>document.querySelector(s)?.innerText??'',detail+' .wy-bot-detail-head'),v=>v.includes('Work '+f.A.workId.slice(0,12)),'Exact fixture Work ID rendered');
 await click({selector:detail+' button',text:'成果'},{tab:true});
 const phrase='V2 · '+f.v2.artifact.ref.digest.slice(0,15);
 const row={selector:pane+' button.wy-bot-row-link',childSelector:'small',childText:phrase};
 await until(()=>observed(locate,row),x=>x.found,'Current exact version row rendered');
 await click(row,{tab:true});
 await until(focusData,v=>v.exact&&v.selectValue===f.v2.artifact.ref.versionId&&v.options.some(o=>o.id===f.v1.artifact.ref.versionId),'Exact new and historical versions available');
}
async function resetReadOnlyPanel(previous){
 const selected=await focusData();assert(selected.exact&&selected.selectValue===previous.artifact.ref.versionId);
 const close={selector:'button[aria-label="关闭差异面板"]'};
 await click(close);
 await until(readDiff,v=>v===null,'Exact right-side Diff is gone after its close button');
 const fold={selector:'button[title="收起右侧面板"][aria-pressed=true]'};
 if((await observed(locate,fold)).clickable)await click(fold);
 await until(()=>observed(s=>!document.querySelector(s),'[data-testid=agent-workspace-panel]'),Boolean,'Remaining right-side panel is closed');
 const retained=await focusData();assert(retained.exact&&retained.selectValue===previous.artifact.ref.versionId);
 result.steps.push({name:'exact-diff-closed-and-original-work-retained',version:previous.artifact.ref.versionId});save();
 await click({selector:group+' .wy-bot-work-list button',text:'全部消息'});
 await until(()=>observed(s=>!document.querySelector(s),detail),Boolean,'Exact Work detail was intentionally reset through group history');
 await openExactArtifact();
}
try{
 await boot();await navigate();
 injectPointer();
 try{await checkDiff(f.v2,'01-cold-current-refuses-private-alternate',true);}
 finally{restorePointer();}
 await resetReadOnlyPanel(f.v2);
 await checkDiff(f.v2,'02-current-restored-exact');
 await resetReadOnlyPanel(f.v2);
 await selectHistory(f.v1);
 await checkDiff(f.v1,'03-actual-original-historical-v1');
 await resetReadOnlyPanel(f.v1);
 await checkDiff(f.v2,'04-current-v2-after-historical');
 result.complete=true;
}catch(error){result.failure={error:String(error),stack:error.stack};if(app)try{await shot('failure');}catch{};save();}
finally{
 try{restorePointer();}catch(error){result.restoreError=String(error);}
 try{await stop();}catch(error){result.shutdownError=String(error);}
 try{
  assert.deepEqual(gitSnapshot(),pre.git);
  assert.deepEqual(dbAudit(),pre.db);
  assert.equal(result.networkAttempts.length,0);
  result.post={gitAndProtectedDbSame:true,noOutboundRendererRequest:true};
 }catch(error){result.postError=String(error);}
 result.finishedAt=new Date().toISOString();save();
}
assert.equal(result.complete,true);
assert.equal(result.shutdown?.exit?.code,0);
assert.equal(result.shutdown?.exit?.signal,null);
assert.equal(result.shutdown?.rendererErrors.length,0);
assert.equal(result.shutdown?.portReleased,true);
assert(result.post?.gitAndProtectedDbSame&&!result.restoreError&&!result.shutdownError&&!result.postError);
