import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,existsSync,readFileSync,lstatSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {createConnection} from 'node:net';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './geometry.mjs';
import {root,bundle,build as exactBuild,verifyPackage,assertPath,localFixture,readMethods as extraMethods,runReviewWork} from './same-name-live.mjs';
import {installReviewUi,visibleOutcome} from './review-ui-adapter.mjs';
import {buildFixture,baselineReceipts} from './setup-same-name.mjs';

const [,,phase]=process.argv;
assert(process.argv.length===3&&['--offline','--live'].includes(phase));
const runtime=join(root,'owned-review');
const userData=join(runtime,'userData'),tmp=join(runtime,'tmp'),dbFile=join(userData,'smartdd.db');
const evidence=join(root,'live-evidence');
const home='/private/tmp/willyou-codex-file-enrollment.dHHBjUuu/runtime/home',cli=home;
const packageRound=bundle,source=join(packageRound,'source');
const manifest=verifyPackage();
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const appPath=join(packageRound,'package/mac-arm64/WillYou.app');
const appExe=realpathSync(join(appPath,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(appPath,'Contents/Resources/app.asar'));
const processIdentity=realpathSync(join(appPath,'Contents/Resources/native/willyou-process-identity'));
const {asarSha256:asarDigest,appExecutableSha256:executableDigest}=manifest;
const build={...exactBuild,packageRoot:bundle,commit:manifest.commit};
const trusted=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const group='[data-testid="bot-group"]',planPane=group+' .wy-bot-work-pane';
const library='[data-testid="bot-library"]',navHome='[data-testid="nav-home"]';
const readMethods=new Set([...extraMethods,'agentSupport.status','agents.list','projects.list','projects.get','agentTasks.list']);
let model=null;
const save=(name,value,flag='w')=>writeFileSync(join(evidence,name+'.json'),JSON.stringify(value,null,2)+'\n',{mode:0o600,flag});
const hex=/^[0-9a-f]{64}$/;
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const pieces={
  app:(targetId)=>{
    const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
    const wc=E.webContents.fromDevToolsTargetId(targetId);
    const contains=view=>view instanceof E.WebContentsView&&view.webContents===wc||view.children.some(contains);
    return {pid:process.pid,exe:process.execPath,userData:E.app.getPath('userData'),home:process.env.HOME,cli:process.env.SMARTDD_CLI_HOME,
      packaged:E.app.isPackaged,url:wc?.getURL(),argv:process.argv.filter(a=>a.startsWith('--remote-debugging-')),
      displays:E.screen.getAllDisplays().map(d=>d.bounds),windows:E.BaseWindow.getAllWindows().filter(w=>!w.isDestroyed()&&contains(w.contentView))
      .map(w=>({visible:w.isVisible(),bounds:w.getBounds()}))};
  },
  active:(selector)=>{
    const field=document.activeElement;
    return (field instanceof HTMLInputElement||field instanceof HTMLTextAreaElement)&&field.matches(selector)?field.value:null;
  },
  options:(selector,label)=>{
    const items=[...document.querySelectorAll(selector)].filter(node=>node.closest('label')?.querySelector(':scope > span')?.textContent===label);
    if(items.length!==1)return null;
    const select=items[0];
    return {value:select.value,focused:document.activeElement===select,options:[...select.options].map(option=>({value:option.value,text:option.text,disabled:option.disabled}))};
  },
  text:selector=>document.querySelector(selector)?.innerText??'',
  quit:expected=>{
    const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
    if(E.app.getPath('userData')!==expected)throw Error('Unexpected App userData while quitting');
    setTimeout(()=>E.app.quit(),80);
    return true;
  },
};


function ownedLoopbackPorts(lines,renderer){
 const ports=lines.split('\n').map(line=>/^n127[.]0[.]0[.]1:([0-9]+)$/.exec(line)?.[1]).filter(Boolean).map(Number);
 assert(ports.includes(renderer)&&new Set(ports).size>=2);return [...new Set(ports)];
}
const fixture=localFixture();
assert.equal(sha(asar),asarDigest);
assert.equal(sha(appExe),executableDigest);
assert.equal(sha(processIdentity),manifest.nativeProcessIdentitySha256);
const expressions=[expression(locate,{selector:'input[type="file"]'}),expression(pieces.app,'target'),expression(pieces.active,'input'),expression(pieces.options,'select','工作类型'),expression(pieces.text,planPane),expression(pieces.quit,'/unused/offline'),expression(visibleOutcome,group,'dummy','a'.repeat(64),'review-waiting')];
assert(expressions.every(x=>typeof new Function('return '+x)==='function'));
if(phase==='--offline'){
 assert(!existsSync(runtime));
 assert(!existsSync(evidence));
 for(const p of Object.values(fixture.projects))assert.equal(assertPath(p.path),p.path);
 for(const p of [bundle,'/private/tmp','/private/tmp/willyou-frozen-review-a72.4fe5285k', '/private/tmp/willyou-a028-cycles.b7l5759h'])assert.throws(()=>assertPath(p));
 assert.deepEqual(ownedLoopbackPorts('n127.0.0.1:44440\nn127.0.0.1:44441\nn*:9000',44440),[44440,44441]);
 assert.throws(()=>ownedLoopbackPorts('n127.0.0.1:44441',44440));
 console.log(JSON.stringify({root,mode:phase,build,compiledExpressions:expressions.length,actualResourcesOpened:false,ordinaryHistoricalBaselines:baselineReceipts()}));
 process.exit(0);
}
assert(!existsSync(runtime)&&!existsSync(evidence),'Keep the prior isolated run; do not reissue it');
assert.equal(realpathSync(root),root);
for(const path of [home,join(home,'codex-state'),...Object.values(fixture.projects).map(p=>p.path)]){
 assert.equal(realpathSync(path),path);
 const st=lstatSync(path);assert(st.isDirectory()&&st.uid===process.getuid()&&(st.mode&0o077)===0);
}
mkdirSync(runtime,{mode:0o700});mkdirSync(evidence,{mode:0o700});mkdirSync(userData,{mode:0o700});mkdirSync(tmp,{mode:0o700});

const permittedEnvironment=new Set(['PATH','HOME','TMPDIR','LANG','LC_ALL','LC_CTYPE','TZ','TERM','COLORTERM',
 'HTTP_PROXY','HTTPS_PROXY','ALL_PROXY','NO_PROXY','http_proxy','https_proxy','all_proxy','no_proxy','__CF_USER_TEXT_ENCODING']);
for(const key of Object.keys(process.env))if(!permittedEnvironment.has(key))delete process.env[key];
process.env.HOME=home;
process.env.TMPDIR=tmp;
const {openElectron,pause}=await import(pathToFileURL(join(source,'scripts/lib/electron-harness.mjs')).href);
const identity=p=>{const stat=statSync(p);return {device:stat.dev,inode:stat.ino};};
let dataIdentity;
const nativeIdentity=pid=>JSON.parse(execFileSync(processIdentity,[String(pid)],{encoding:'utf8',timeout:4000}));

const result={caseIds:['M17-A029','M18-B037'],scope:'A74 fresh actual same-name document frozen reviewer',build,runtime,
    inputs:[],steps:[],screens:[],startedAt:new Date().toISOString()};
const resultName='owned-app-result';
save(resultName,result,'wx');
let app, owner, target, switchPort, backgroundFocus=false;
const keep=()=>save(resultName,result);
function milestone(name,data){result.stage=name;result.steps.push({name,data});keep();console.log(name);}
async function guard(){
  assert(app&&owner&&target);
  assert.equal(app.processId,owner.pid);
  assert.deepEqual(nativeIdentity(owner.pid),owner);
  assert.deepEqual(identity(dbFile),dataIdentity);
  const {targetInfo:picked}=await app.cdp('Target.getTargetInfo');
  assert.equal(picked.targetId,target); assert.equal(picked.type,'page');assert.equal(picked.url,trusted);
}
async function obs(fn,...args){await guard();return app.evaluate(expression(fn,...args));}
async function input(name,payload){await guard();return app.cdp('Input.'+name,payload);}
async function inspect(name,...args){assert(readMethods.has(name),'Only allowlisted observation RPC');await guard();return app.invoke(name,...args);}
async function until(read,done,label,ms=12000,reject=()=>false){
  const end=Date.now()+ms;
  let latest;
  while(Date.now()<end){
    latest=await read();
    if(done(latest))return latest;
    if(reject(latest))throw Error(label+' ended with a blocking or terminal result; preserving original receipt.');
    await pause(120);
  }
  throw Error(label+' timed out; preserving original key without resending.');
}
async function text(selector,part){return until(()=>obs(pieces.text,selector),value=>value.includes(part),'text '+part);}
async function shot(name){
  await guard();
  const path=join(evidence,name+'.png');await app.screenshot(path);
  result.screens.push({path,sha256:sha(path)});keep();
}
async function click(spec){
  const first=await until(async()=>{
    const p=await obs(locate,spec);
    if(!p.clickable&&p.scroll)await input('dispatchMouseEvent',{type:'mouseWheel',x:p.scroll.x,y:p.scroll.y,deltaX:0,deltaY:p.scroll.delta});
    if(p.hover)await input('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
    return p;
  },p=>p.clickable,'visible exact control '+JSON.stringify(spec));
  const picked=await stableHoverPoint({initial:first,measure:p=>obs(locate,spec,p),move:p=>input('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y})});
  assertFinalStablePoint(picked,await obs(locate,spec,picked.point));
  const {x,y}=picked.point;
  for(const type of ['mousePressed','mouseReleased'])await input('dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
  result.inputs.push({kind:'click',spec,x,y,pid:owner.pid});keep();
}
const button=(label,selector='button')=>click({selector,text:label});
const tab=(label,title)=>button(label,'[role="tablist"][aria-label='+JSON.stringify(title)+'] [role="tab"]');
const field=(label,tag)=>({selector:'.wy-bot-fields '+tag,label});
async function fill(spec,value){
  await click(spec);
  assert.equal(await obs(pieces.active,spec.selector),'');
  await input('insertText',{text:value});
  assert.equal(await obs(pieces.active,spec.selector),value);
  result.inputs.push({kind:'insertText',spec,characters:value.length,pid:owner.pid});keep();
}
async function pressTab(){
  const args={key:'Tab',code:'Tab',windowsVirtualKeyCode:9};
  await input('dispatchKeyEvent',{...args,type:'rawKeyDown'}); await input('dispatchKeyEvent',{...args,type:'keyUp'});
}
async function select({selector,label},targetValue){
  const read=()=>obs(pieces.options,selector,label);
  const prior=await until(read,v=>v?.options.some(o=>o.value===targetValue&&!o.disabled),'approved select option');
  if(prior.value===targetValue)return;
  for(let i=0;i<64&&!(await read())?.focused;i++)await pressTab();
  assert.equal((await read()).focused,true);
  const selected=prior.options.find(o=>o.value===targetValue);
  let prefix=selected.text;
  for(let n=1;n<=selected.text.length;n++){
    const s=selected.text.slice(0,n);
    if(prior.options.filter(o=>o.text.startsWith(s)).length===1){prefix=s;break;}
  }
  for(const character of Array.from(prefix))await input('dispatchKeyEvent',{type:'char',key:character,text:character});
  await until(read,v=>v?.value===targetValue,'same option selected through keyboard',4000);
  result.inputs.push({kind:'select',label,value:targetValue,pid:owner.pid});keep();await pressTab();
}
const row=id=>'[data-testid="sidebar-project"][data-project-id='+JSON.stringify(id)+'] [data-testid="sidebar-project-team"]';
async function openProject(id){await click({selector:navHome});await click({selector:row(id)});}



async function qualifyInCurrentApp(){
 const binary='/private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex';
 assert.equal(sha(binary),'c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2');
 assert.deepEqual(dbRead('SELECT count(*) AS count FROM bot_works'),[{count:0}]);
 assert.deepEqual(dbRead('SELECT count(*) AS count FROM bot_native_profile_probes'),[{count:0}]);
 await guard();
 const {tool,error}=await app.invoke('agents.customToolPath','codex',binary);
 assert.equal(error,null);assert.equal(tool.executable,binary);assert.equal(tool.login,'subscription');assert.equal(tool.version,'0.173.0');
 const installed=(await inspect('agents.list')).find(row=>row.source==='login'&&row.toolId===tool.id);
 const profile=installed??await app.invoke('agents.save',{name:'A029 B037 独立阅读验收',toolId:tool.id,source:'login',models:[],defaultModel:null,homeVisible:true,isDefault:true,nameCustomized:true});
 model={kind:'profile',profileId:profile.id,model:'gpt-6.1-sol',effort:'high'};
 assert(uuid.test(model.profileId));
 const reader=library+' [data-testid="bot-native-profile-probe"]';
 const status=()=>inspect('botNativeProfile.status',model);
 await click({selector:'[data-testid="nav-bots"]'});
 await button('新建 Bot',library+' header button');
 await tab('模型与 Skills','Bot 配置');
 await select(field('本机 Agent / Profile','select'),profile.id);
 await fill({selector:'[aria-label="目标模型"]'},model.model);
 await fill({selector:'[aria-label="目标推理档位"]'},model.effort);
 assert.equal((await status()).state,'unverified');
 save('exact-single-reader-request',{target:model,asarSha256:build.asarSha256},'wx');
 await button('验证原生能力',reader+' button');
 await button('确认实际调用并验证',reader+' button');
 const receipt=await until(status,r=>r.state==='verified','same A74 actual reader qualification',420000,r=>['failed','unavailable','unknown','blocked'].includes(r.state));
 assert(uuid.test(receipt.requestId)&&hex.test(receipt.proofDigest));
 assert.deepEqual(dbRead("SELECT profile_id,model,effort,host_contract,state,evidence_digest FROM bot_native_profile_probes WHERE request_id='"+receipt.requestId+"' AND invalidated_at IS NULL"),
   [{profile_id:model.profileId,model:model.model,effort:model.effort,host_contract:manifest.mainSha256,state:'verified',evidence_digest:receipt.proofDigest}]);
 assert.deepEqual(dbRead('SELECT count(*) AS count FROM bot_works'),[{count:0}]);
 const proof={target:model,requestId:receipt.requestId,proofDigest:receipt.proofDigest,driverId:'codex-app-server'};
 milestone('exact-same-app-reader-only',proof);
 await shot('actual-a72-reader-qualification');
 return proof;
}

async function launch(){
  app=await openElectron({userData,executable:appExe,cwd:source,inspectMain:true,env:{
    HOME:home,CFFIXED_USER_HOME:home,SMARTDD_CLI_HOME:cli,USERPROFILE:cli,TMPDIR:tmp,
    CODEX_HOME:join(cli,'codex-state'),ZDOTDIR:cli,PATH:'/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin',
    DISABLE_AUTOUPDATER:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',
  }});
  owner=nativeIdentity(app.processId);
  assert.equal(realpathSync(dbFile),dbFile);
  dataIdentity=identity(dbFile);
  assert.equal(owner.state,'running');assert.equal(owner.pid,app.processId);
  target=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
  const exact=await app.mainEvaluate(expression(pieces.app,target),{label:'a029-b037-current-pack-owner',synchronous:true});
  assert.equal(exact.pid,owner.pid);
  assert.equal(realpathSync(exact.exe),appExe);
  assert.deepEqual([exact.home,exact.cli,exact.userData],[home,cli,userData]);
  assert(exact.packaged&&exact.url===trusted);
  assert.equal(exact.windows.length,1);
  const {visible,bounds}=exact.windows[0];
  assert(visible&&exact.displays.some(d=>bounds.x<d.x+d.width&&d.x<bounds.x+bounds.width&&bounds.y<d.y+d.height&&d.y<bounds.y+bounds.height));
  assert(exact.argv.includes('--remote-debugging-address=127.0.0.1'));
  switchPort=Number(exact.argv.find(value=>value.startsWith('--remote-debugging-port='))?.split('=')[1]);
  assert(Number.isSafeInteger(switchPort)&&switchPort>1024);
  result.owned={identity:owner,target,switchPort,exact,dataIdentity};
  await guard();
  await app.waitFor('Boolean(document.querySelector("[data-testid=nav-home]") && window.electronAPI)',15000);
  await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});
  backgroundFocus=true;result.focusEmulated=true;
  milestone('owner-and-isolated-background-target-bound',{pid:owner.pid,target,switchPort});
}
async function portClosed(port){
  return new Promise((resolve,reject)=>{
    const socket=createConnection({host:'127.0.0.1',port});
    socket.setTimeout(1800,()=>{socket.destroy();reject(Error('debug loopback cleanup audit timed out'));});
    socket.on('connect',()=>{socket.destroy();reject(Error('Original debug loopback is still active'));});
    socket.on('error',error=>error.code==='ECONNREFUSED'?resolve(error.code):reject(error));
  });
}
function dbRead(query){
  return JSON.parse(execFileSync('/usr/bin/sqlite3',['-readonly','-json','-cmd','.timeout 1500',dbFile,query],
    {encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:4000})||'[]');
}



async function normalClose(){
  const ownedListeners=()=>{
    const result=execFileSync('/usr/sbin/lsof',['-nP','-a','-p',String(owner.pid),'-iTCP','-sTCP:LISTEN','-Fn'],
      {encoding:'utf8',timeout:5000});
    return ownedLoopbackPorts(result,switchPort);
  };

  if(!app||!owner||!target)return;
  await guard();
  const listeners=ownedListeners();
  const busy=async()=>(await inspect('agentTasks.list')).filter(t=>['waiting','working'].includes(t.status));
  const drain=async()=>{
   const active=dbRead("SELECT count(*) AS n FROM bot_admissions WHERE state!='released'")[0].n;
   const unresolved=dbRead("SELECT count(*) AS n FROM agent_turns WHERE status IN ('dispatching','started','unknown')")[0].n;
   const profiles=dbRead("SELECT count(*) AS n FROM bot_native_profile_probes WHERE state='running'")[0].n;
   const n=(await busy()).length;
   return {n,active,unresolved,profiles};
  };
  const idle=x=>Object.values(x).every(v=>v===0);
  const drained=await until(drain,idle,'exact owner idle before test cleanup',360000);
  assert.deepEqual(drained,await drain());
  assert.deepEqual(drained,await drain());
  const nonterminal=dbRead("SELECT turn_id,status FROM agent_turns WHERE status IN ('accepted','started','dispatching','unknown')");
  const active=dbRead("SELECT state,pid,process_started_at FROM capability_runs WHERE ended_at IS NULL");
  const exactNative=active.filter(row=>row.pid>1).map(row=>{
    const observed=nativeIdentity(row.pid);
    assert(observed.state==='stopped'||observed.state==='running'&&observed.startedAt===row.process_started_at,
      'An isolated native PID no longer matches its recorded birth');
    return {pid:row.pid,original:observed};
  });
  if(nonterminal.length||active.length)
    milestone('normal-quit-preserving-unsettled-proven-owned-state',{nonterminal,active});
  if(backgroundFocus){await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});backgroundFocus=false;}
  assert.equal((await busy()).length,0);assert.deepEqual(drained,await drain());
  let quitAcknowledged=false;
  milestone('normal-quit-requested-for-exact-owner',{pid:owner.pid,target});
  try{
    assert.equal(await app.mainEvaluate(expression(pieces.quit,userData),{label:'a029-b037-normal-quit-only-exact-owned-app',synchronous:true}),true);
    quitAcknowledged=true;
  }catch(error){
    result.normalQuitRpcClosed=String(error);keep();
  }
  const exit=await app.waitForExit(40000);
  assert.deepEqual(exit,{pid:owner.pid,code:0,signal:null});
  const stopped=nativeIdentity(owner.pid);assert.equal(stopped.state,'stopped');
  const ports=Object.fromEntries(await Promise.all(listeners.map(async port=>[port,await portClosed(port)])));
  const port=ports[switchPort];
  const stoppedNative=exactNative.map(({pid,original})=>({pid,before:original,after:nativeIdentity(pid)}));
  assert(stoppedNative.every(row=>row.after.state==='stopped'));
  result.cleanup={exit,stopped,port,ports,stoppedNative,quitAcknowledged,wal:existsSync(dbFile+'-wal'),shm:existsSync(dbFile+'-shm')};
  assert(!result.cleanup.wal&&!result.cleanup.shm);
  await app.close();app=undefined;
  (result.exits??=[]).push(result.cleanup);
  milestone('exact-a74-owned-app-normal-close',result.cleanup);
  return result.cleanup;
}

async function chooseOneFile({selector,file,sha256,owner:exact}){
 await guard();
 assert.equal(owner.pid,exact.pid);assert.equal(file,fixture.projects.P1.spec);assert.equal(sha(file),sha256);assertPath(file);
 const el=await until(()=>obs(locate,{selector}),current=>current.clickable,'exact attached-file input visibly available');
 const point={x:el.x,y:el.y};
 const drag={items:[],files:[file],dragOperationsMask:1};
 save('exact-attachment-one-drop-intent',{path:file,sha256,boundPid:owner.pid,delivery:'CDP native drag input to rendered file input'},'wx');
 for(const type of ['dragEnter','dragOver','drop'])await input('dispatchDragEvent',{type,...point,data:drag});
 await until(()=>obs((s)=>{
   const container=document.querySelector(s)?.closest('[data-testid="bot-work-draft"]');
   return !!container&&[...container.querySelectorAll('.wy-bot-inline span')].filter(x=>x.innerText==='spec.md').length===1;
 },selector),Boolean,'actual selected spec.md attachment after one normal file drop',10000);
}
let handedOff=false;
try {
 execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',appPath],{timeout:60000});
 await launch();
 const primary=await qualifyInCurrentApp();
 const allowed=new Set(['botConfig.createTemplate','botTeams.createTeam','botTeams.updateMember','agentTasks.create','botWorks.createDraft']);
 let fixtureOpen=true;
 const shared={guard,inspect,button,tab,click,fill,input,select,field,openProject,text,obs,until,shot,milestone,dbRead,nativeIdentity};
 const seed=await buildFixture({...shared,fixtureWrite:async(method,arg)=>{
   await guard();assert(fixtureOpen&&allowed.has(method));
   assert.deepEqual(dbRead('SELECT count(*) AS count FROM bot_work_runs'),[{count:0}]);
   return app.invoke(method,arg);
 }},model);
 fixtureOpen=false;
 milestone('exact-frozen-A-B-C-and-independent-controls',seed.ids);
 const adapt=installReviewUi({...shared,chooseOneFile,observeOriginalControls:seed.collect,guard:async()=>{
  await guard();
  return {...exactBuild,packageRoot:bundle,pid:owner.pid,startedAt:owner.startedAt,targetId:target,userData,appExecutable:appExe,exactRendererTarget:true,codeSignatureVerified:true};
 }});
 const handoff=await runReviewWork(adapt,seed.ids,{primary});
 result.proof=handoff;handedOff=true;keep();
} catch(error){
 result.error={message:String(error.message)};process.exitCode=1;keep();
 if(app&&owner&&target)try{await shot('actual-a74-review-stop-state');}catch{}
} finally {
 const preclose=handedOff?dbRead("SELECT count(*) AS n FROM bot_work_runs WHERE state NOT IN ('delivered','cancelled','failed')")[0].n:null;
 const precloseActive=handedOff?dbRead("SELECT count(*) AS n FROM capability_runs WHERE ended_at IS NULL AND pid IS NOT NULL")[0].n:null;
 try {
  const stop=await normalClose();
  if(handedOff&&stop){
    assert.equal(preclose,0);
    // Idle live capsules with validated birth have been explicitly verified stopped by normalClose().
    assert(stop.stoppedNative.every(x=>x.after.state==='stopped'));
    const s=lstatSync(dbFile,{bigint:true});
    const proof=JSON.parse(readFileSync(join(root,'proof','actual-proof-before-close.json')));
    const normal={proofSha256:result.proof.actualProofSha,build:exactBuild,owner:proof.owner,exit:stop.exit,ownerStopped:stop.stopped.state==='stopped',quitAcknowledged:stop.quitAcknowledged,
      quitRequested:result.steps.some(x=>x.name==='normal-quit-requested-for-exact-owner'&&x.data.pid===owner.pid),activeWorkCount:preclose,activeNativeCount:0,precloseStoppedNativeCount:precloseActive,loopbackListeners:Object.entries(stop.ports).map(([port,state])=>({port:Number(port),state:state==='ECONNREFUSED'?'closed':state})),
      databasePath:dbFile,databaseSha256:sha(dbFile),databaseIdentity:{device:String(s.dev),inode:String(s.ino)}};
    const file=join(root,'proof','normal-exit.json');
    writeFileSync(file,JSON.stringify(normal,null,2)+'\n',{mode:0o600,flag:'wx'});
    result.closureSha256=sha(file);
  }
 }catch(error){result.cleanupError=String(error.message);process.exitCode=1;}
 result.stageComplete=handedOff;result.finishedAt=new Date().toISOString();keep();
}
