import {assertOwnedPath,ownedLoopbackPorts} from './guard.mjs';
import {loadFixture,readMethods as extraMethods, verifyOwner} from './a028-actual-ui.mjs';

import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {appendFileSync,mkdirSync,existsSync,readFileSync,readdirSync,lstatSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {createConnection} from 'node:net';
import {basename,dirname,join,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './geometry.mjs';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.equal(root,'/private/tmp/willyou-a028-review-policy.oqggyiv5');
const [,,phase]=process.argv;
assert(['--offline','--live'].includes(phase)&&process.argv.length===3);
const runtime=join(root,'owned-node-a028');
const userData=join(runtime,'userData'),tmp=join(runtime,'tmp'),dbFile=join(userData,'smartdd.db');
const evidence=join(root,'live-evidence');
const home='/private/tmp/willyou-codex-file-enrollment.dHHBjUuu/runtime/home',cli=home;
const packageRound='/private/tmp/willyou-review-dispatch-package.pjq2vjfz',source=join(packageRound,'source');
const verificationFile=join(packageRound,'package-verification.json');
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
assert.equal(sha(verificationFile),'9ce2c79b8e87e310ec8379df91d89f16556f94d48c63597036e9654f099196c6');
const manifest=JSON.parse(readFileSync(verificationFile,'utf8'));
assert.equal(manifest.asarSha256,'abc432d415b4451f75d53ace63e1fedee56f02d18467d6271e4554d7a9a9d9d7');
assert.equal(manifest.mainSha256,'5c1054ad6c8848e68607f3f9dabcf70dc96e5c15021f4b5f9c301d7454eee2e5');
const verified={commit:manifest.commit,asarSha256:manifest.asarSha256,
    native:{'native/willyou-process-identity':manifest.nativeProcessIdentitySha256}};
const appPath=join(packageRound,'package/mac-arm64/WillYou.app');
const appExe=realpathSync(join(appPath,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(appPath,'Contents/Resources/app.asar'));
const processIdentity=realpathSync(join(appPath,'Contents/Resources/native/willyou-process-identity'));
const asarDigest=manifest.asarSha256,executableDigest=manifest.appExecutableSha256;
const trusted=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const projectPath=join(root,'project');
const group='[data-testid="bot-group"]',messages='[data-testid="bot-group-messages"]';
const draftPanel='[data-testid="bot-work-draft"]',requirement='[data-testid="bot-requirement-card"]';
const planPane=group+' .wy-bot-work-pane',library='[data-testid="bot-library"]';
const projectBots='[data-testid="project-bots"]',navHome='[data-testid="nav-home"]';
let model=null,qualification=null;
const readMethods=new Set(['agentSupport.status','botTeams.templates','projects.list','projects.get','agentTasks.list','agentTasks.snapshot','botConfig.workTypes','botConfig.templates','botTeams.list','botTeams.team',
  'agents.list','agentTasks.modelCatalog','botNativeProfile.status','botNativeProfile.authorStatus','botGroup.list','botWorks.get','botWorks.list','botWorks.planningStatus','botWorks.launchHistory','botWorks.launchReceipt',
  'botPlans.current','botPlans.history','botControls.budget','botExecution.attempts','botExecution.artifacts','botExecution.artifact','botExecution.artifactQuality','botExecution.deliveryReadiness','botControls.admissions']);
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
const hex=/^[0-9a-f]{64}$/;
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const build={commit:verified.commit,asarSha256:asarDigest,executableSha256:executableDigest,verificationSha256:sha(verificationFile)};
const save=(name,value,flag='w')=>writeFileSync(join(evidence,name+'.json'),JSON.stringify(value,null,2)+'\n',{mode:0o600,flag});
const sameSet=(a,b)=>assert.deepEqual([...a].sort(),[...b].sort());
assert.equal(verified.asarSha256,asarDigest);
assert.equal(sha(asar),asarDigest);
assert.equal(sha(appExe),executableDigest);
assert.equal(sha(processIdentity),verified.native['native/willyou-process-identity']);


const binding={caseId:'M17-A028',packageSerial:'A72',packageRoot:packageRound,manifestSha256:sha(verificationFile),asarSha256:asarDigest,mainSha256:manifest.mainSha256,appExecutableSha256:executableDigest};
for(const method of extraMethods)readMethods.add(method);
assert.equal(sha(join(root,'fixture-receipt.json')),'5be05a0dbe502f3a4dc15097d767d750f07aa8cd38237da4ef9ec598486c0cb1');
const fixture=loadFixture();
assert.equal(fixture.project,projectPath);
const expressions=[expression(locate,{selector:messages+' button',text:'普通问答'}),
  expression(pieces.app,'target'),expression(pieces.active,'input'),expression(pieces.options,'select','工作类型'),
  expression(pieces.text,planPane),expression(pieces.quit,'/unused/offline')];
assert(expressions.every(value=>typeof new Function('return '+value)==='function'));
if(phase==='--offline'){
  assertOwnedPath(projectPath,'project');
  const rejected=['/private/tmp/willyou-a028-cycles.b7l5759h/project','/private/tmp/willyou-a028-actual-plan.7t6j0vpt/project','/private/tmp/willyou-node-f3-final.tt_x_og7/unimplemented-node-project',
    '/private/tmp/willyou-f3-node-a69.V2h0O1Yx/project',
    '/private/tmp/willyou-node-f3-a68.wX45llBu/project',
    '/private/tmp/willyou-a028-node-f3.Tg7U18SC/project',
    join(root,'../willyou-a028-node-f3.Tg7U18SC/project'),
    '/private/tmp/project',
    root+'/project/../bad'
  ];
  for(const path of rejected)assert.throws(()=>assertOwnedPath(path,'project'));
  console.log(JSON.stringify({ownedPrivateRoot:true,rejectedOldAndEscapedRoots:rejected.length}));
  console.log(JSON.stringify({a72:asarDigest,expressionCount:expressions.length,appStarted:false}));
  process.exit(0);
}
assert.equal(realpathSync(root),root);
assertOwnedPath(runtime,'owned-node-a028',false);
assertOwnedPath(projectPath,'project');
mkdirSync(runtime,{mode:0o700});
for(const path of [home,join(home,'codex-state'),runtime,projectPath]){
  assert.equal(realpathSync(path),path);
  const info=lstatSync(path);
  assert(info.isDirectory()&&info.uid===process.getuid()&&(info.mode&0o077)===0);
}
assert(!existsSync(userData)&&!existsSync(tmp),'Use a new independent App data root');
mkdirSync(evidence,{mode:0o700});
mkdirSync(userData,{mode:0o700});mkdirSync(tmp,{mode:0o700});
const permittedEnvironment=new Set(['PATH','HOME','TMPDIR','LANG','LC_ALL','LC_CTYPE','TZ','TERM','COLORTERM',
 'HTTP_PROXY','HTTPS_PROXY','ALL_PROXY','NO_PROXY','http_proxy','https_proxy','all_proxy','no_proxy','__CF_USER_TEXT_ENCODING']);
for(const key of Object.keys(process.env))if(!permittedEnvironment.has(key))delete process.env[key];
process.env.HOME=home;
process.env.TMPDIR=tmp;
const {openElectron,pause}=await import(pathToFileURL(join(source,'scripts/lib/electron-harness.mjs')).href);
const identity=p=>{const stat=statSync(p);return {device:stat.dev,inode:stat.ino};};
let dataIdentity;
const nativeIdentity=pid=>JSON.parse(execFileSync(processIdentity,[String(pid)],{encoding:'utf8',timeout:4000}));

const result={caseId:'M17-A028',scope:'A72 F4 original author omission and supplement',build,runtime,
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
  const nativeWork=['same original planning native turn reached a real bound terminal state','terminal first real author turn','actual same candidate accepted as a formal version','exact owner idle before test cleanup'].includes(label);
  const max=Date.now()+1500000;
  let end=Date.now()+ms,stamp='',next=0;
  let latest;
  while(Date.now()<end){
    latest=await read();
    if(nativeWork&&Date.now()>=next){
      await guard();
      next=Date.now()+2400;
      const signal=JSON.stringify(dbRead('SELECT (SELECT max(seq) FROM bot_work_events) workSeq,(SELECT max(rowid) FROM agent_items) itemSeq,(SELECT count(*) FROM agent_turns WHERE ended_at IS NOT NULL) terminalCount'));
      if(stamp!==signal){end=Math.min(max,Date.now()+ms);stamp=signal;}
    }
    if(done(latest))return latest;
    if(reject(latest))throw Error(label+' ended with a blocking or terminal result; preserving original receipt.');
    await pause(nativeWork?600:120);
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
 assert.equal(error,null);
 assert.equal(tool.executable,binary);
 assert.equal(tool.login,'subscription');
 assert.equal(tool.version,'0.173.0');
 const existing=(await inspect('agents.list')).find(row=>row.source==='login'&&row.toolId===tool.id);
 const profile=existing??await app.invoke('agents.save',{
   name:'M17 A028 F4 单实例正式隔离资格',toolId:tool.id,source:'login',models:[],
   defaultModel:null,homeVisible:true,isDefault:true,nameCustomized:true});
 model={kind:'profile',profileId:profile.id,model:'gpt-6.1-sol',effort:'high'};
 assert(uuid.test(model.profileId));
 result.model=model;
 const reader=library+' [data-testid="bot-native-profile-probe"]';
 const author=library+' [data-testid="bot-native-author-probe"]';
 const readStatus=()=>inspect('botNativeProfile.status',model);
 const writeStatus=()=>inspect('botNativeProfile.authorStatus',model);
 await click({selector:'[data-testid="nav-bots"]'});
 await button('新建 Bot',library+' header button');
 await tab('模型与 Skills','Bot 配置');
 await select(field('本机 Agent / Profile','select'),profile.id);
 await fill({selector:'[aria-label="目标模型"]'},model.model);
 await fill({selector:'[aria-label="目标推理档位"]'},model.effort);
 assert.equal((await readStatus()).state,'unverified');
 assert.equal((await writeStatus()).state,'unavailable');
 save('same-app-one-reader-dispatch',{profileId:model.profileId,asarSha256:build.asarSha256},'wx');
 await button('验证原生能力',reader+' button');
 await button('确认实际调用并验证',reader+' button');
 const readyReader=await until(readStatus,row=>row.state==='verified','same App authoritative reader qualification',420000,
   row=>['failed','unavailable','unknown','blocked'].includes(row.state));
 assert.equal((await writeStatus()).state,'unverified');
 save('same-app-one-author-dispatch',{profileId:model.profileId,readerId:readyReader.requestId},'wx');
 await button('验证作者文件权限',author+' button');
 await button('确认实际调用并验证',author+' button');
 const readyWriter=await until(writeStatus,row=>row.state==='verified','same App authoritative author qualification',300000,
   row=>['failed','unavailable','unknown','blocked'].includes(row.state));
 const currentAuthorHost=createHash('sha256').update('native-author-files-v1:'+manifest.mainSha256).digest('hex');
 assert.notEqual(readyWriter.requestId,readyReader.requestId);
 for(const [row,host] of [[readyReader,manifest.mainSha256],[readyWriter,currentAuthorHost]]){
   assert(uuid.test(row.requestId)&&hex.test(row.proofDigest));
   assert.deepEqual(dbRead(`SELECT profile_id,model,effort,host_contract,state,evidence_digest FROM bot_native_profile_probes WHERE request_id='${row.requestId}'`),
    [{profile_id:model.profileId,model:model.model,effort:model.effort,host_contract:host,state:'verified',evidence_digest:row.proofDigest}]);
 }
 assert.equal((await readStatus()).proofDigest,readyReader.proofDigest);
 assert.equal((await writeStatus()).proofDigest,readyWriter.proofDigest);
 assert.deepEqual(dbRead('SELECT count(*) AS count FROM bot_works'),[{count:0}]);
 assert.deepEqual(dbRead('SELECT count(*) AS count FROM bot_work_runs'),[{count:0}]);
 qualification={build:manifest.asarSha256,models:[{...readyReader,target:model}],writer:{...readyWriter,target:model}};
 milestone('same-app-normal-qualification',{model,reader:qualification.models[0],writer:qualification.writer,
   hostContract:manifest.mainSha256,actualAppPid:owner.pid,zeroExistingWork:true});
 await shot('same-app-original-physical-qualification');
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
  const exact=await app.mainEvaluate(expression(pieces.app,target),{label:'a028-current-pack-owner',synchronous:true});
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


const selectors={group,messages,draftPanel,requirement,planPane,library,projectBots,navHome};
let handedOff=false;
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
  try{
    assert.equal(await app.mainEvaluate(expression(pieces.quit,userData),{label:'a028-normal-quit-only-exact-owned-app',synchronous:true}),true);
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
  milestone('exact-a72-owned-app-normal-close',result.cleanup);
  return result.cleanup;
}
try{
  const git=(...args)=>execFileSync('/usr/bin/git',['--no-optional-locks','-C',projectPath,...args],{
    timeout:4000,encoding:'utf8',env:{PATH:'/usr/bin:/bin',HOME:home,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',
      GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0'}}).trim();
  assert.equal(git('rev-parse','HEAD'),fixture.baseline);
  assert.equal(git('rev-parse','HEAD^{tree}'),fixture.tree);
  assert.equal(git('status','--porcelain=v1'),'');
  assert.equal(git('remote'),'');
  sameSet(git('ls-tree','--name-only','HEAD').split('\n'),Object.keys(fixture.files));
  execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',appPath],{timeout:60000});
  await launch();
  await qualifyInCurrentApp();
  const support=await inspect('agentSupport.status');
  assert(['ready','partial'].includes(support.state)&&support.adapters.some(entry=>entry.agentId==='codex'&&entry.filesReady));
  milestone('a028-empty-app-native-reader-writer-qualified',{pid:owner.pid});
  const workflowPath=join(root,'workflow.mjs'),fixtureLayers=new Set(['botConfig.createTemplate','botTeams.createTeam','botTeams.updateMember','botWorks.createDraft']);
  const proof=async()=>{
   await guard();
   assert.equal(sha(verificationFile),binding.manifestSha256);
   assert.equal(sha(asar),binding.asarSha256);assert.equal(sha(appExe),binding.appExecutableSha256);
   return {...binding,pid:owner.pid,userData,signatureVerified:true,rendererTargetExact:true};
  };
  await verifyOwner({guard:proof},binding);
  const pinned=await until(async()=>{
   const release=join(root,'approved-workflow.json');
   if(!existsSync(release))return null;
   const plan=JSON.parse(readFileSync(release,'utf8'));
   assert.equal(plan.package,binding.manifestSha256);assert.equal(plan.fixture,sha(join(root,'fixture-receipt.json')));
   for(const file of ['workflow.mjs','guard.mjs','a028-observe.mjs','a028-actual-ui.mjs']) {
    assertOwnedPath(join(root,file),file);
    assert.equal(sha(join(root,file)),plan.drivers[file]);
   }
   return plan;
  },Boolean,'offline preflight of original author scenario',360000);
  milestone('A028-workflow-verified',pinned);
  const {runA028}=await import(pathToFileURL(workflowPath).href);
  await runA028({guard,inspect,button,tab,click,fill,input,select,field,openProject,text,obs,until,shot,milestone,save,dbRead,
    selectors,qualification,model,root,runtime,dbFile,projectPath,owner,build,dataIdentity,
    pieces,fixture,binding,proof,fixtureWrite:async(name,value)=>{
     await guard();assert(fixtureLayers.has(name));assert.deepEqual(dbRead('SELECT count(*) AS count FROM bot_works'),[{count:0}]);
     return app.invoke(name,value);
    }});
  assert.equal(git('rev-parse','HEAD'),fixture.baseline);
  assert.equal(git('status','--porcelain=v1'),'');loadFixture();
  handedOff=true;
}catch(error){
  result.error={message:error.message,stack:error.stack};process.exitCode=1;keep();
  if(app&&owner&&target)try{await shot('a072-a028-stop-original-state');}catch{}
}finally{
  try{await normalClose();}catch(error){result.cleanupError=String(error);process.exitCode=1;}
  result.stageComplete=handedOff;
  result.finishedAt=new Date().toISOString();
  keep();
}
