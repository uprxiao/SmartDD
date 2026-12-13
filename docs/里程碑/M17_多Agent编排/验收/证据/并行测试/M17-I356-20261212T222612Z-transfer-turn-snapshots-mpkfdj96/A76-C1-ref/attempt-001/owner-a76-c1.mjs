import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {appendFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,lstatSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {createConnection} from 'node:net';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './shared-static/geometry.mjs';
import {approvedCliPath,rejectUnapprovedCli} from './shared-static/cli-scope.mjs';
import {locateLaunchCard,firstPreflightCard,assertFirstPrepare,preparedConfirmationCard} from './shared-static/first-launch.mjs';
import {softwareRowsSql,parseOriginalSoftwareReport,verifyActualReport} from './observe-software.mjs';
import {observeProjectFiles,offlineFileExpressions} from './c1-files.mjs';
import {verifyC1Teams,compareOrdinaryBaseline,c1OfflineControls} from './c1-contract.mjs';
import {assertActualSoftwarePlan,offlineControls,assertPrivatePath} from './plan-contract.mjs';
import {bindA76,packageNegatives} from './package-binding.mjs';
import {assertProjectUnchanged,exactTurnSnapshot,exactWorkspaceRef,gitReader,snapshotProject,sourceScope,turnReceiptSql} from './exact-project-git.mjs';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.equal(root,'/private/tmp/willyou-transfer-turn-snapshots.mpkfdj96');
const phase=process.argv[2];
assert(process.argv.length===3&&['--offline','--live'].includes(phase),'Use --offline or --live');
const {source,verificationFile,manifest,appPath,appExe,asar,processIdentity,sourceProof,frozenInputHash}=bindA76();
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const asarDigest=manifest.asarSha256;
const executableDigest=manifest.appExecutableSha256;
const trusted=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const evidence=join(root,'carrier-proof');
const baseFixture=JSON.parse(readFileSync(join(root,'retained-fixture-receipt.json'),'utf8'));
const projectPath=join(root,'retained-project');
assert.equal(realpathSync(evidence),evidence);
assert.equal(realpathSync(projectPath),projectPath);
const group='[data-testid="bot-group"]';
const messages='[data-testid="bot-group-messages"]';
const draftPanel='[data-testid="bot-work-draft"]';
const requirement='[data-testid="bot-requirement-card"]';
const planPane=group+' .wy-bot-work-pane';
const library='[data-testid="bot-library"]';
const projectBots='[data-testid="project-bots"]';
const navHome='[data-testid="nav-home"]';
const scenario=JSON.parse(readFileSync(join(root,'retained-scenario.json'),'utf8'));
assert.equal(scenario.case,'M17-A004/M18-B025');
assert.deepEqual(scenario.works.map(w=>w.lane),['w1']);
const fixtureWorks=scenario.works;
const request=fixtureWorks[0].requirement;
const projectPanel='[data-testid="project-bots"]';
const mdField={selector:draftPanel+' textarea',label:'需求正文（Markdown）'};
const readMethods=new Set(['agentSupport.status','botTeams.templates','projects.list','projects.get','agentTasks.list','agentTasks.snapshot','agentTasks.historyItems','botConfig.workTypes','botConfig.templates','botTeams.list','botTeams.team',
  'agentTasks.modelCatalog','agents.list','botExecution.gates','agentTasks.itemBody','botNativeProfile.status','botNativeProfile.authorStatus','botGroup.list','botWorks.get','botWorks.list','botWorks.planningStatus','botWorks.launchHistory','botWorks.launchReceipt',
  'botPlans.current','botPlans.history','botControls.budget','botExecution.attempts','botExecution.artifacts','botExecution.artifact','botExecution.artifactQuality','botExecution.deliveryReadiness']);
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
    if(!E.app.isPackaged||process.pid!==expected.pid||process.execPath!==expected.exe||
       E.app.getPath('userData')!==expected.userData||E.webContents.fromDevToolsTargetId(expected.target)?.getURL()!==expected.url)
      throw Error('Exact current App no longer matches the normal quit request');
    setTimeout(()=>E.app.quit(),200);
    return true;
  },
};
const hex=/^[0-9a-f]{64}$/;
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const build={commit:manifest.commit,asarSha256:asarDigest,executableSha256:executableDigest,verificationSha256:sha(verificationFile),sourceInputsSha256:frozenInputHash};
const save=(name,value,flag='w')=>writeFileSync(join(evidence,name+'.json'),JSON.stringify(value,null,2)+'\n',{mode:0o600,flag});
const sameSet=(a,b)=>assert.deepEqual([...a].sort(),[...b].sort());
const fixtureGit=(...args)=>execFileSync('/usr/bin/git',['--no-optional-locks','-C',projectPath,...args],{encoding:'utf8',timeout:4000,env:{
  PATH:'/usr/bin:/bin',HOME:join(root,'offline-home'),TMPDIR:join(root,'offline-tmp'),GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',LC_ALL:'C',
}}).trim();
function initialProjectTree(path,readGit,receipt){
  assert.equal(path,projectPath);
  assert.equal(readGit('rev-parse','--show-toplevel'),path);
  assert.equal(readGit('rev-parse','HEAD'),receipt.fixtureBaseline);
  assert.equal(readGit('rev-parse','HEAD^{tree}'),receipt.originalTree);
  assert.equal(readGit('symbolic-ref','HEAD'),'refs/heads/main');
  assert.equal(readGit('for-each-ref','--format=%(refname) %(objectname)'),'refs/heads/main '+receipt.fixtureBaseline);
  assert.equal(readGit('status','--porcelain=v1'),'');
  assert.equal(readGit('remote'),'');
  assert.equal(readGit('ls-files'),'README.md\ndocs/result.txt\ndocs/spec.md\nvalidate.mjs\nvalue.mjs');
  return {head:receipt.fixtureBaseline,tree:receipt.originalTree,clean:true,remoteCount:0};
}
function actualLaunchButtonCount(){
  return Array.from(document.querySelectorAll('.wy-bot-work-pane button'))
    .filter(button=>['运行启动预检','确认启动','按原拒绝收据重新预检'].includes(button.innerText.trim())).length;
}
const fixtureTree=initialProjectTree(projectPath,fixtureGit,baseFixture);
const p2=join(root,'control-project');
const p2Git=(...args)=>execFileSync('/usr/bin/git',['--no-optional-locks','-C',p2,...args],{encoding:'utf8',timeout:4000,env:{
  PATH:'/usr/bin:/bin',HOME:join(root,'offline-home'),TMPDIR:join(root,'offline-tmp'),GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',LC_ALL:'C',
}}).trim();
assert.equal(realpathSync(p2),p2);
assert.equal(p2Git('rev-parse','HEAD'),baseFixture.p2Baseline);
assert.equal(p2Git('rev-parse','HEAD^{tree}'),baseFixture.p2Tree);
assert.equal(p2Git('symbolic-ref','HEAD'),'refs/heads/main');
assert.equal(p2Git('for-each-ref','--format=%(refname) %(objectname)'),'refs/heads/main '+baseFixture.p2Baseline);
assert.equal(p2Git('status','--porcelain=v1'),'');
assert.equal(p2Git('remote'),'');
for(const path of ['docs/spec.md','docs/result.txt'])assert.notEqual(sha(join(projectPath,path)),sha(join(p2,path)));
if(phase==='--offline'){
  const examples=[expression(locate,{selector:messages+' button',text:'普通问答'}),
    expression(pieces.app,'target'),expression(pieces.active,'input'),expression(pieces.options,'select','工作类型'),
    expression(pieces.text,planPane),expression(pieces.quit,{pid:1,exe:'/offline/app',userData:'/offline/data',target:'offline',url:'file:///offline'}),
    expression(actualLaunchButtonCount),expression(locateLaunchCard,planPane+' .wy-bot-card'),...offlineFileExpressions(expression,projectPath)];
  for(const code of examples)new Function('return '+code);
  const report={mode:'offline',build,source,serializedSyntaxChecks:examples.length,fixtureTree,sourceProof,wrongPackageInputsRejected:packageNegatives(),cliGuard:rejectUnapprovedCli(),
    contractControls:offlineControls(root),c1Controls:c1OfflineControls(),actualAppStarted:false,listenerOpened:false,loginRootAccessed:false,providerCalls:0,openedDatabase:false};
  save('offline-package-and-driver',report);
  console.log(JSON.stringify(report));process.exit(0);
}
assert(!readdirSync(root).some(name=>name.startsWith('runtime.')),'Fresh isolated App test root may be run once');
assert(!existsSync(join(evidence,'empty-owned-runtime.json')));
execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',appPath],{stdio:'pipe',timeout:30000});
const home=approvedCliPath();
for(const path of [home,join(home,'codex-state')]){
 assert.equal(realpathSync(path),path);
 const stat=lstatSync(path);
 assert(stat.isDirectory()&&stat.uid===process.getuid()&&(stat.mode&0o077)===0);
}
const runtime=assertPrivatePath(root,mkdtempSync(join(root,'runtime.')));
const userData=join(runtime,'userData'),tmp=join(runtime,'tmp'),cache=join(runtime,'cache'),dbFile=join(userData,'smartdd.db'),cli=home;
mkdirSync(userData,{mode:0o700});mkdirSync(tmp,{mode:0o700});mkdirSync(cache,{mode:0o700});
save('empty-owned-runtime',{runtime,build,preexistingDatabaseCopied:false},'wx');
let qualification,model;
const projects={w1:projectPath,w2:p2};
assert.deepEqual(fixtureWorks.map(w=>w.directory),['retained-project']);
const permittedEnvironment=new Set(['PATH','HOME','TMPDIR','LANG','LC_ALL','LC_CTYPE','TZ','TERM','COLORTERM',
 'HTTP_PROXY','HTTPS_PROXY','ALL_PROXY','NO_PROXY','http_proxy','https_proxy','all_proxy','no_proxy','__CF_USER_TEXT_ENCODING']);
for(const key of Object.keys(process.env))if(!permittedEnvironment.has(key))delete process.env[key];
process.env.HOME=home;
process.env.TMPDIR=tmp;
const {openElectron,pause}=await import(pathToFileURL(join(source,'scripts/lib/electron-harness.mjs')).href);
const identity=p=>{const stat=statSync(p);return {device:stat.dev,inode:stat.ino};};
let dataIdentity;
const nativeIdentity=pid=>JSON.parse(execFileSync(processIdentity,[String(pid)],{encoding:'utf8',timeout:4000}));
function projectIdentity(path){return snapshotProject(path,gitReader(root,path));}
const projectBefore=Object.fromEntries(Object.entries(projects).map(([k,path])=>[k,projectIdentity(path)]));
const ordinaryBoundaries={};
const workSourceBoundaries={};
save('initial-isolated-git-boundaries',projectBefore,'wx');
assert(projectBefore.w1.git&&hex.test(projectBefore.w1.git.head.padEnd(64,'0'))&&projectBefore.w1.git.status==='');
assert.deepEqual(projectBefore.w1.fileDigests.map(file=>file[0]),['README.md','docs/result.txt','docs/spec.md','validate.mjs','value.mjs']);
const result={caseId:'M17-A004/M18-B025',scope:'C1 actual separate project/team/O2 fixture; ordinary Task-origin, same source clarification and acceptance, exact software author receipt from two UI entries',formalComplete:false,build,runtime,phase,model,fixtureTree,stage:'starting',inputs:[],steps:[],screens:[],startedAt:new Date().toISOString()};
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
 assert.equal(error,null);
 assert.equal(tool.executable,binary);
 assert.equal(tool.login,'subscription');
 assert.equal(tool.version,'0.173.0');
 const existing=(await inspect('agents.list')).find(row=>row.source==='login'&&row.toolId===tool.id);
 const profile=existing??await app.invoke('agents.save',{
   name:'M17 A004 B025 ordinary task 单实例正式隔离资格',toolId:tool.id,source:'login',models:[],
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
    HOME:home,CFFIXED_USER_HOME:home,SMARTDD_CLI_HOME:cli,USERPROFILE:cli,TMPDIR:tmp,XDG_CACHE_HOME:cache,
    CODEX_HOME:join(cli,'codex-state'),ZDOTDIR:cli,PATH:'/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin',
    DISABLE_AUTOUPDATER:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',
  }});
  owner=nativeIdentity(app.processId);
  assert.equal(realpathSync(dbFile),dbFile);
  dataIdentity=identity(dbFile);
  assert.equal(owner.state,'running');assert.equal(owner.pid,app.processId);
  target=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
  const exact=await app.mainEvaluate(expression(pieces.app,target),{label:'i356-current-pack-owner',synchronous:true});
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
async function closeOwner(allowedQueued=[]){
  if(!app)return;
  if(backgroundFocus&&owner&&target){
    try{await guard();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});result.focusEmulated=false;}
    catch(error){result.focusRestoreError=String(error);}
  }
  if(!owner||!target){
    result.cleanup='exact owner needs coordinator review';
    keep();
    return;
  }
  try{
    await until(async()=>{
      await guard();
      const current=dbRead("SELECT turn_id,status,run_id,native_turn_id,started_at FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')");
      const active=dbRead("SELECT state,pid FROM capability_runs WHERE ended_at IS NULL");
      return {current,active};
    },({current,active})=>current.every(r=>allowedQueued.includes(r.turn_id)&&r.status==='accepted'&&!r.run_id&&!r.native_turn_id&&!r.started_at)
      &&active.every(r=>r.state==='active'&&r.pid>1), 'exact owned turns drained or proven original unissued',20000);
  }catch(error){
    result.cleanup='Cannot prove exact allowed queue; preserve owned App for coordinator repro.';result.cleanupReason=String(error);keep();return;
  }
  await guard();
  const busy=(await inspect('agentTasks.list')).filter(item=>['working','waiting'].includes(item.status));
  if(busy.length){
    result.cleanup='Actual isolated Agent work not safely idle; keep original App for coordinator review.';
    keep();
    return;
  }
  const active=Object.fromEntries(dbRead("SELECT DISTINCT pid,process_started_at FROM capability_runs WHERE ended_at IS NULL AND pid>1")
    .map(row=>[String(row.pid),row.process_started_at]));
  for(const [pid,birth] of Object.entries(active)){
    const observed=nativeIdentity(Number(pid));
    assert(observed.state==='stopped'||observed.state==='running'&&observed.startedAt===birth);
  }
  const listenerReport=execFileSync('/usr/sbin/lsof',['-nP','-a','-p',String(owner.pid),'-iTCP','-sTCP:LISTEN','-Fn'],{encoding:'utf8',timeout:5000});
  const listeners=[...new Set(listenerReport.split('\n').filter(line=>line.startsWith('n')).map(line=>{
    const match=/^n127[.]0[.]0[.]1:([0-9]+)$/.exec(line);
    assert(match,'Owned test App must listen only on exact loopback');
    return Number(match[1]);
  }))];
  assert(listeners.length>=2&&listeners.includes(switchPort));
  const expected={pid:owner.pid,exe:appExe,userData,target,url:trusted};
  let quitAcknowledged=false;
  milestone('exact-original-normal-quit-requested',{pid:owner.pid,target});
  try {
    assert.equal(await app.mainEvaluate(expression(pieces.quit,expected),{label:'i356-quit-only-bound-instance',synchronous:true,timeoutMs:2100}),true);
    quitAcknowledged=true;
  }catch(error){result.normalQuitRpcClosed=String(error);keep();}
  const exit=await app.waitForExit(40000);
  result.originalChildExit=exit;keep();
  assert.deepEqual(exit,{pid:owner.pid,code:0,signal:null});
  const stopped=nativeIdentity(owner.pid);
  assert.equal(stopped.state,'stopped');
  const ports=Object.fromEntries(await Promise.all(listeners.map(async port=>[port,await portClosed(port)])));
  const stoppedNative=Object.entries(active).map(([pid,birth])=>({pid:Number(pid),birth,after:nativeIdentity(Number(pid))}));
  assert(stoppedNative.every(row=>row.after.state==='stopped'));
  result.cleanup={exit,stopped,port:ports[switchPort],ports,stoppedNative,quitAcknowledged,
    wal:existsSync(dbFile+'-wal'),shm:existsSync(dbFile+'-shm')};
  (result.exits??=[]).push(result.cleanup);
  assert(!result.cleanup.wal&&!result.cleanup.shm);
  await app.close();app=undefined;keep();
}
function dbRead(query){
  return JSON.parse(execFileSync('/usr/bin/sqlite3',['-readonly','-json','-cmd','.timeout 1500',dbFile,query],
    {encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:4000})||'[]');
}

const projectName='M17-A004-B025 A76 主项目 P1';
const otherProjectName='M18-B025 A76 对照项目 P2';
const otherTeamTitle='M18-B025 A76 对照团队';
const teamTitle='M17-A004-B025 真实计划与精确依赖';
const workPrefix='M17-A004-M18-B025-A76-I356 · ';
const projectDir=projects.w1;
const originalPhysicalProject=identity(projectDir);
const ids=values=>values.map(x=>x.id);
async function replaceField(spec,value){
 await click(spec);
 const prior=await obs(pieces.active,spec.selector);
 if(prior){
   const selected=await obs(sel=>{
     const field=document.activeElement;
     return (field instanceof HTMLInputElement||field instanceof HTMLTextAreaElement)&&field.matches(sel)
       ? {size:field.value.length,start:field.selectionStart,end:field.selectionEnd} : null;
   },spec.selector);
   assert(selected&&selected.size>0&&selected.start!==null);
   const selectAll={key:'a',code:'KeyA',modifiers:4,windowsVirtualKeyCode:65};
   await input('dispatchKeyEvent',{type:'rawKeyDown',...selectAll,commands:['selectAll']});
   await input('dispatchKeyEvent',{type:'keyUp',...selectAll});
   assert(await obs(sel=>{
     const field=document.activeElement;
     return (field instanceof HTMLInputElement||field instanceof HTMLTextAreaElement)&&field.matches(sel)&&field.selectionStart===0&&field.selectionEnd===field.value.length;
   },spec.selector),'Actual input should be fully selected before replacing');
   const erase={key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8};
   await input('dispatchKeyEvent',{type:'rawKeyDown',...erase});
   await input('dispatchKeyEvent',{type:'keyUp',...erase});
   assert.equal(await obs(pieces.active,spec.selector),'');
 }
 await input('insertText',{text:value});
 assert.equal(await obs(pieces.active,spec.selector),value);
 result.inputs.push({kind:'replaceText',spec,characters:value.length,pid:owner.pid});
 keep();
}
async function configureTeam(){
  const projects=()=>inspect('projects.list',{includeArchived:false});
  assert.deepEqual(await projects(),[]);
  const register=async(name,path)=>{
    await click({selector:navHome});
    await click({selector:'[data-testid="sidebar-new-project"]'});
    await button('新建项目','[role="menuitem"]');
    await fill({selector:'#project-name'},name);
    await fill({selector:'#project-dir'},path);
    reserve('register-'+(path===projectDir?'P1':'P2'),{name,path});
    await button('创建','[role="dialog"] button');
    const project=await until(async()=>(await projects()).find(row=>row.name===name),Boolean,'registered exact '+name);
    assert(uuid.test(project.id));
    const stored=await inspect('projects.get',project.id);
    assert.deepEqual(stored.dirs.map(dir=>dir.path),[path]);
    const [directory]=stored.dirs;
    assert(uuid.test(directory.id));
    assert.deepEqual(await inspect('botTeams.list',{projectId:project.id,includeArchived:false}),[]);
    return {projectId:project.id,directoryId:directory.id,path,name};
  };
  const primary=await register(projectName,projectDir);
  const control=await register(otherProjectName,p2);
  assert.notEqual(primary.projectId,control.projectId);
  assert.notEqual(primary.directoryId,control.directoryId);
  assert.equal((await projects()).length,2);
  assert.notDeepEqual(identity(projectDir),identity(p2));
  const modelProof=await inspect('botNativeProfile.authorStatus',model);
  assert.equal(modelProof.state,'verified',modelProof.detail);
  assert.equal(modelProof.proofDigest,qualification.writer.proofDigest);
  assert.equal(modelProof.requestId,qualification.writer.requestId);
  const workType=(await inspect('botConfig.workTypes')).find(type=>type.name==='功能开发');
  assert(workType);
  const authors={author:scenario.authorRole,lead:scenario.leadRole,reviewer:scenario.reviewerRole,
    product:'项目产品经理：仅在本人实际领取受准任务时核对需求及用户验收边界。本小型 A004/B025 对照没有产品新增任务。'};
  const names={author:'A004 B025 开发工程师',lead:'A004 B025 项目负责人',reviewer:'A004 B025 独立软件复核',product:'A004 B025 产品经理'};
  const makeTemplate=async roleKey=>{
    await guard();
    const template=await app.invoke('botConfig.createTemplate',{config:{
      name:names[roleKey],description:'只使用本轮合成项目及其批准的验收配方',avatar:{kind:'initials',color:'#277f86'},
      workTypeIds:[workType.id],roleKeys:[roleKey],model,skills:[],soul:authors[roleKey],
      scope:'只处理当前正式领到的软件需求、受准路径、验收条件与结构化成果。',
      sop:'读完当前真实交接与批准资料。只走这里的实际工具，准确引用原收据。证据缺失时据实反馈。'
    }});
    return {templateId:template.id,templateRevisionId:template.revision.id};
  };
  const leadTemplate=await makeTemplate('lead'),authorTemplate=await makeTemplate('author'),
    reviewerTemplate=await makeTemplate('reviewer'),productTemplate=await makeTemplate('product');
  const slot=template=>({slotId:randomUUID(),...template});
  const slots={L:slot(leadTemplate),A:slot(authorTemplate),A2:slot(authorTemplate),B:slot(reviewerTemplate),
    PM:slot(productTemplate),A3:slot(authorTemplate),L2:slot(leadTemplate)};
  const create=async(project,name,keys,lead)=>{
    const scoped=keys.map(key=>slots[key]);
    await guard();
    reserve('setup-team-'+lead,{projectId:project.projectId,slots:scoped,leadSlotId:slots[lead].slotId});
    const team=await app.invoke('botTeams.createTeam',{projectId:project.projectId,name,
      source:{kind:'custom',slots:scoped,leadSlotId:slots[lead].slotId}});
    assert.deepEqual([team.projectId,team.name],[project.projectId,name]);
    assert.equal(team.members.length,keys.length);
    return team;
  };
  let team=await create(primary,teamTitle,['L','A','A2','B','PM'],'L');
  const p2Team=await create(control,otherTeamTitle,['L2','A3'],'L2');
  const primaryScope={projectId:primary.projectId,teamId:team.id};
  let author=team.members.find(member=>member.sourceSlotId===slots.A.slotId);
  const reviewer=team.members.find(member=>member.sourceSlotId===slots.B.slotId);
  assert(author&&reviewer&&author.id!==reviewer.id);
  const before=author.revision.id;
  await guard();
  await app.invoke('botTeams.updateMember',{...primaryScope,instanceId:author.id,expectedRevisionId:before,
    config:author.revision.config,review:{kind:'required',reviewerInstanceId:reviewer.id}});
  team=await inspect('botTeams.team',primaryScope);
  author=team.members.find(member=>member.id===author.id);
  assert.notEqual(author.revision.id,before);
  await guard();
  team=await app.invoke('botTeams.saveRules',{...primaryScope,expectedTeamRevision:team.configRevision,
    expectedRuleRevisionId:team.ruleRevision.id,rules:{...team.ruleRevision.rules,roleDefaults:[{roleKey:'author',instanceId:author.id}]}});
  const secondaryScope={projectId:control.projectId,teamId:p2Team.id};
  const p2Final=await inspect('botTeams.team',secondaryScope);
  const members=verifyC1Teams(team,p2Final,slots,model);
  const snapshot=Object.fromEntries(Object.entries(members).map(([label,member])=>[label,{id:member.id,teamId:member.teamId,
    projectId:member.projectId,revisionId:member.revision.id,templateId:member.templateId,sourceSlotId:member.sourceSlotId,
    sourceTemplateRevisionId:member.revision.sourceTemplateRevisionId,role:member.revision.config.roleKeys[0],review:member.revision.review}]));
  const summary={p1:primaryScope,p2:secondaryScope,members:snapshot,distinctTemplateInstances:true,
    p1Rule:team.ruleRevision.id,authorDefault:author.id,reviewerNotRecursivelyBound:true};
  save('C1-actual-team-scope-and-same-template-members',summary,'wx');
  milestone('C1-two-projects-distinct-teams-and-same-template-instances',summary);
  return {main:{...primary,...primaryScope,workTypeId:workType.id,team,author:members.A,reviewer:members.B},
    control:{...control,...secondaryScope,team:p2Final,model,memberId:members.A3.id},
    slots,teamFacts:summary};
}
const kindKey=ref=>ref.ticketId===undefined?ref.itemId:ref.itemId+'/'+ref.ticketId;
const fixtureSource=join(root,'verification-recipe.json');
const taskRow=taskId=>'[data-testid="sidebar-agent-task"][data-task-id='+JSON.stringify(taskId)+']';
const originalInput='M17-A004-M18-B025 原普通问答。只使用本地只读工具读取当前合成项目 docs/spec.md，并依据实际工具结果原样复述 P1-A004-B025 标记。先不创建工作，不修改文件，不发外部请求。然后简述默认值和传入值是否需要澄清。';
const clarification='同一原 Work 暂未确认。不做计划或修改，请复述两个边界：无传入值时默认 ready，存在传入值时原样返回。';
const attemptRows=runId=>dbRead("SELECT id,node_key AS node,member_id AS memberId,agent_task_id AS taskId,agent_run_id AS runId,agent_turn_id AS turnId,state FROM bot_execution_attempts WHERE work_run_id='"+runId+"' ORDER BY ordinal,created_at");
const shaJson=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const roleHistory=(snapshot,sourceTurn)=>snapshot.items.filter(item=>item.turnId===sourceTurn.turn_id)
  .map(item=>({id:item.itemId,type:item.type,sha256:shaJson(item)}));
async function exactHistory(original){
  const ids=original.facts.map(item=>item.id),found=[];
  for(let index=0;index<ids.length;index+=8){
    const rows=await inspect('agentTasks.historyItems',original.taskId,ids.slice(index,index+8));
    found.push(...roleHistory({items:rows},{turn_id:original.turnId}));
  }
  assert.deepEqual(found.sort((a,b)=>a.id.localeCompare(b.id)),[...original.facts].sort((a,b)=>a.id.localeCompare(b.id)));
}
async function visibleOrdinaryHistory(original){
  const originalSelector='.agent-user[data-history-row='+JSON.stringify(original.userItemId)+']';
  await until(async()=>{
    const p=await obs(locate,{selector:originalSelector});
    if(p.clickable)return true;
    let point=p.scroll;
    if(!point)point=await obs(()=>{
      const scroller=document.querySelector('.agent-scroll');
      if(!scroller)return null;
      const r=scroller.getBoundingClientRect();
      for(const fraction of [0.82,0.16,0.53]){
        const x=Math.round(r.left+r.width*fraction),y=Math.round(r.top+r.height*0.42),hit=document.elementFromPoint(x,y);
        if(hit&&scroller.contains(hit))return {x,y,delta:-820};
      }
      return null;
    });
    if(point)await input('dispatchMouseEvent',{type:'mouseWheel',x:point.x,y:point.y,deltaX:0,deltaY:point.delta});
    return false;
  },Boolean,'actual old ordinary user message visible on original read-only view',20000);
  await text(originalSelector,original.marker);
  const turn='.agent-turn[data-turn-id='+JSON.stringify(original.turnId)+']';
  const toggle=turn+' button.agent-work-head[aria-expanded="false"]';
  if(await obs(selector=>!!document.querySelector(selector),toggle))await click({selector:toggle});
  const identity='[data-history-row='+JSON.stringify(original.toolItemId)+']';
  const item=turn+' details.agent-work-row:not(.agent-work-group)'+identity;
  const collapsed=turn+' details.agent-work-group:not([open]):has(details'+identity+') > summary';
  await until(()=>obs(selector=>!!document.querySelector(selector),item),Boolean,'original tool item present in the original turn',8000);
  if(await obs(selector=>!!document.querySelector(selector),collapsed))await click({selector:collapsed});
  const closed=item+':not([open]) > summary';
  if(await obs(selector=>!!document.querySelector(selector),closed))await click({selector:closed});
  await until(()=>obs((selector,marker)=>[...document.querySelectorAll(selector+'[open] pre')].some(body=>
    body.getClientRects().length>0&&body.innerText.includes(marker)),item,original.marker),Boolean,
    'original ordinary tool output readable under the exact original item',15000);
  await exactHistory(original);
}
function scopeCheck(ids){assert(ids.every(id=>uuid.test(id)));}
async function observeExactTurnRefs(turn,scope,trees,git,options){
  await guard();
  const rows=await until(()=>{
    const rows=dbRead(turnReceiptSql(turn.turnId));
    assert.equal(rows.length,1);
    return rows;
  },([row])=>row.snapshotStatus!=='capturing','exact turn snapshot settled',20000);
  const [row]=rows;
  const refs=exactTurnSnapshot(row,turn,scope,trees,git,options);
  return {row,refs};
}
async function confirmSourcePreserved(label,before,path,turn){
  const tree=before.git.tree;
  const receipts=await observeExactTurnRefs(turn,sourceScope(before),{before:tree,after:tree},gitReader(root,path),{optional:true});
  const after=projectIdentity(path);
  save('git-boundary-'+label,{before,after,turn,row:receipts.row,exactNewRefs:[...receipts.refs]},'wx');
  assertProjectUnchanged(before,after,receipts.refs);
  return after;
}
async function assertAuthorWorkspaceGit(config,author,artifact,before){
  const proof=artifact.gitProof;
  scopeCheck([author.taskId,proof.workspaceId]);
  assert.equal(artifact.source.taskId,author.taskId);
  const rows=dbRead(`SELECT workspace_id AS workspaceId,child_task_id AS taskId,repo_root AS repoRoot,
    path,branch,base_commit AS baseCommit,state FROM agent_workspaces
    WHERE workspace_id='${proof.workspaceId}' AND child_task_id='${author.taskId}' AND kind='git_worktree'`);
  assert.equal(rows.length,1);
  const [ws]=rows;
  const wsReceipt=exactWorkspaceRef(root,ws,proof,author,before,join(home,'.willyou','worktrees'));
  const {physical,gitDir,afterTree,ref}=wsReceipt;
  const turn={taskId:author.taskId,turnId:author.turnId,nativeTurnId:author.nativeTurn,runId:author.runId,sourceKind:author.sourceKind};
  const snapshots=await observeExactTurnRefs(turn,{...physical,gitDir},{before:before.git.tree,after:afterTree},gitReader(root,config.path),{optional:true,unchanged:false});
  assert(!snapshots.refs.has(ref[0]));
  const refs=new Map([...snapshots.refs,ref]);
  return {workspace:ws,physical,refs,row:snapshots.row};
}
function reserve(label,identity){
  save('original-action-'+label,{build,identity,recordedAt:new Date().toISOString()},'wx');
}

async function ordinaryTask(config,lane){
  const primary=lane==='O1';
  assert(primary||lane==='O2');
  const marker=primary?'P1-A004-B025':'P2-A004-B025';
  const path=config.path;
  const initial=primary?projectBefore.w1:projectBefore.w2;
  const prompt=primary?originalInput:'M18-B025 独立普通对照。只用本地只读工具读取当前合成项目 docs/spec.md，并依据工具实际输出原样复述 P2-A004-B025 标记。保持普通任务，不创建工作，不修改文件，不发外部请求。';
  const find=()=>inspect('agentTasks.list').then(rows=>rows.filter(row=>row.projectId===config.projectId));
  assert.deepEqual(await find(),[]);
  const projectSelector='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(config.projectId)+']';
  await click({selector:navHome});
  await click({selector:projectSelector+' [data-testid="sidebar-project-new-task"]'});
  await text('[data-testid="home-project"]',config.name);
  const catalog=await until(
    ()=>inspect('agentTasks.modelCatalog',{kind:'standalone'},model.profileId,'peek'),
    catalog=>catalog.models?.some(entry=>entry.id===model.model&&entry.efforts.includes(model.effort)),
    'same App exact approved ordinary model offer',30000);
  const offer=catalog.models.find(entry=>entry.id===model.model&&entry.efforts.includes(model.effort));
  assert(offer);
  const picker='[aria-label="选择智能体与模型"]';
  await click({selector:picker});
  await click({selector:'.agent-picker .agent-model-row[aria-label='+JSON.stringify(offer.name)+']'});
  if(!await obs(s=>!!document.querySelector(s),'.agent-picker'))await click({selector:picker});
  await button('高','.agent-picker button');
  await until(()=>obs(s=>document.querySelector(s)?.title,picker),title=>title?.includes(offer.name)&&title.includes('高'),'visible actual model and reasoning');
  if(await obs(s=>!!document.querySelector(s),'.agent-picker')){
    const pressed={key:'Escape',code:'Escape',windowsVirtualKeyCode:27};
    for(const type of ['keyDown','keyUp'])await input('dispatchKeyEvent',{type,...pressed});
  }
  await until(()=>obs(s=>!!document.querySelector(s),'.agent-picker'),isOpen=>!isOpen,'model picker closed');
  assert.equal(await obs(s=>document.querySelector(s)?.title,'[data-testid="home-cwd"]'),path);
  await fill({selector:'[data-testid="home-input"]'},prompt);
  reserve('ordinary-'+lane,{projectId:config.projectId,inputSha256:shaJson(prompt)});
  await click({selector:'[data-testid="home-launch"]'});
  const [listed]=await until(find,rows=>rows.length===1,'one actual ordinary task');
  scopeCheck([listed.taskId]);
  assert(!listed.parentTaskId&&listed.dirId===config.directoryId);
  const original=await until(()=>inspect('agentTasks.snapshot',listed.taskId),
    value=>value.turns.some(t=>t.source_kind==='user'&&t.status==='completed'&&t.native_turn_id),
    'original ordinary turn completed',180000,
    value=>value.turns.some(t=>t.source_kind==='user'&&['failed','unknown','interrupted','cancelled'].includes(t.status)));
  assert.equal(original.cwd,path);
  assert.notEqual(original.workReadOnly,true);
  assert.deepEqual([original.selection.profileId,original.selection.model,original.selection.effort,original.selection.driverId,
    original.selection.tier],[model.profileId,model.model,model.effort,'codex-app-server','ask']);
  const authored=original.items.find(item=>item.type==='user_message'&&item.payload.text===prompt);
  const turn=original.turns.find(t=>t.turn_id===authored?.turnId);
  assert(turn?.native_turn_id&&turn.status==='completed'&&turn.source_kind==='user');
  const facts=roleHistory(original,turn);
  const toolTypes=new Set(['tool_call','command_execution','file_read']);
  const toolItem=original.items.find(item=>item.turnId===turn.turn_id&&toolTypes.has(item.type)&&item.terminal==='completed'&&
    JSON.stringify(item.payload).includes('docs/spec.md')&&JSON.stringify(item.payload).includes(marker));
  assert(toolItem,'B025 needs original ordinary tool history with a real result; later teamwork tool items are insufficient.');
  const ordinary={taskId:listed.taskId,turnId:turn.turn_id,nativeTurnId:turn.native_turn_id,runId:turn.run_id,sourceKind:'user',userItemId:authored.itemId,toolItemId:toolItem.itemId,marker,facts,path,projectId:config.projectId,directoryId:config.directoryId,nativeToolTerminal:toolItem.terminal};
  ordinaryBoundaries[lane]=await confirmSourcePreserved(lane,initial,path,ordinary);
  await text('.agent-task-view',marker);
  await visibleOrdinaryHistory(ordinary);
  assert.deepEqual(dbRead('SELECT count(*) AS count FROM bot_works'),[{count:0}]);
  assert.deepEqual(dbRead('SELECT count(*) AS count FROM bot_work_runs'),[{count:0}]);
  save(lane+'-original-ordinary-history',ordinary,'wx');
  milestone(lane+'-original-ordinary-task-tool-history-proved',ordinary);
  await shot(lane+'-original-task-before-team');
  return ordinary;
}

async function captureUntouchedO2(control,o2,checkUi){
  const snapshot=await inspect('agentTasks.snapshot',o2.taskId);
  const listed=(await inspect('agentTasks.list')).filter(row=>row.projectId===control.projectId);
  assert.equal(listed.length,1);
  assert.deepEqual([listed[0].taskId,listed[0].dirId,snapshot.cwd],[o2.taskId,control.directoryId,control.path]);
  assert(!snapshot.workReadOnly&&!snapshot.workSourceTeamId&&!listed[0].parentTaskId);
  const workRows=await inspect('botWorks.list',{projectId:control.projectId,teamId:control.teamId});
  assert.deepEqual(workRows,[]);
  const nativeTurns=snapshot.turns.map(turn=>({id:turn.turn_id,nativeId:turn.native_turn_id,state:turn.status,source:turn.source_kind}));
  assert.deepEqual(nativeTurns,[{id:o2.turnId,nativeId:o2.nativeTurnId,state:'completed',source:'user'}]);
  const allItems=snapshot.items.map(item=>({id:item.itemId,sha256:shaJson(item)})).sort((a,b)=>a.id.localeCompare(b.id));
  assert(allItems.some(item=>item.id===o2.toolItemId));
  const editable=checkUi?await obs(()=>{
    const node=document.querySelector('.agent-task-main .agent-composer:not(.agent-archive-composer) textarea');
    return !!node&&node.getClientRects().length>0&&!(node.disabled||node.readOnly||node.getAttribute('aria-disabled')==='true');
  }):true;
  assert(editable,'O2 original ordinary composer must stay editable');
  await exactHistory(o2);
  return {taskId:o2.taskId,projectId:control.projectId,directoryId:control.directoryId,cwd:snapshot.cwd,editable,
    selection:snapshot.selection,nativeTurns,allItems,workRows,workflowOwned:Boolean(snapshot.workReadOnly),ordinaryList:listed.map(row=>row.taskId)};
}

async function transfer(config,original){
  const {projectId,teamId,team,workTypeId,directoryId}=config;
  const basic={projectId,teamId},origin={kind:'task',taskId:original.taskId};
  const list=()=>inspect('botWorks.list',{...basic,origin});
  const title=workPrefix+'原 Task 软件交接';
  assert.deepEqual(await list(),[]);
  await click({selector:'.agent-task-head button[title="更多"]'});
  await click({selector:'[data-testid="agent-to-bot-team"]'});
  await text(group+' header h1',teamTitle);
  await text(draftPanel,'原 Agent 任务');
  assert.deepEqual(await list(),[]);
  // Task-origin pre-populates a descriptive title. Changing it keeps the same original Task.
  await replaceField({selector:draftPanel+' input[placeholder="例如：完善工作流中的任务提醒"]'},title);
  await select({selector:draftPanel+' select',label:'工作类型'},workTypeId);
  await replaceField(mdField,request);
  for(const [index,criterion] of scenario.criteria.entries()){
    if(index)await button('添加验收条件',draftPanel+' button');
    await replaceField({selector:draftPanel+' input[aria-label="验收条件 '+(index+1)+'"]'},criterion.description);
  }
  await guard();
  const {root:domRoot}=await app.cdp('DOM.getDocument');
  const {nodeId}=await app.cdp('DOM.querySelector',{nodeId:domRoot.nodeId,selector:draftPanel+' input[aria-label="添加验证配方"]'});
  assert(nodeId>0&&realpathSync(fixtureSource)===fixtureSource);
  assert.equal(readFileSync(fixtureSource,'utf8'),JSON.stringify(scenario.recipe));
  await guard();
  await app.cdp('DOM.setFileInputFiles',{nodeId,files:[fixtureSource]});
  await text(draftPanel,'verification-recipe.json');
  reserve('draft',{...basic,origin,title});
  await button('保存需求草稿',draftPanel+' button');
  const [draft]=await until(list,rows=>rows.length===1&&rows[0].state==='draft','one original Task-origin draft');
  scopeCheck([draft.id]);
  assert.deepEqual(draft.origin,origin);
  assert.equal(draft.directoryId,directoryId);
  assert.equal(draft.requirement.title,title);
  assert.equal(draft.requirement.markdown,request);
  assert.deepEqual(draft.requirement.acceptanceCriteria,scenario.criteria);
  assert.deepEqual(draft.requirement.attachments.map(a=>[a.name,a.access,a.content.digest]),
    [['verification-recipe.json','verification-recipe',sha(fixtureSource)]]);
  assert.equal(draft.confirmation,null);
  assert.equal(draft.run,null);
  const local={...basic,workId:draft.id};
  const scope={...local,origin};
  const groupScope={...local,groupId:team.groupId};
  const get=()=>inspect('botWorks.get',scope);
  const history=()=>inspect('botWorks.launchHistory',scope);
  const plans=()=>inspect('botPlans.current',local);
  milestone('one-source-bound-draft-created-through-original-task',scope);
  await shot('02-original-task-origin-draft');
  reserve('clarification',{scope,textSha256:shaJson(clarification)});
  await button('回复当前工作',messages+' button');
  await fill({selector:messages+' textarea[aria-label="给团队发消息"]'},clarification);
  await click({selector:messages+' button[aria-label="发送给团队"]'});
  const settled=await until(
    async()=>(await inspect('botGroup.list',groupScope)).items.find(i=>i.text===clarification),
    item=>item?.turnState==='completed'&&!!item.reply?.text,
    'same original Task real pre-confirmation clarification',240000,
    item=>item&&['failed','unknown','blocked','rejected','interrupted','cancelled'].some(state=>item.state===state||item.turnState===state)
  );
  assert.deepEqual([settled.workId,settled.taskId,settled.recipient.id],[draft.id,original.taskId,team.leadInstanceId]);
  assert(settled.reply.text.includes('ready')&&/传入|传值|原样/.test(settled.reply.text));
  assert.equal((await get()).run,null);
  assert.equal((await get()).confirmation,null);
  assert.deepEqual(await plans(),{candidate:null,sealed:null,latest:null});
  assert.deepEqual(await history(),[]);
  const snapshot=await inspect('agentTasks.snapshot',original.taskId);
  assert(snapshot.workReadOnly&&snapshot.workSourceTeamId===teamId);
  await exactHistory(original);
  const clarified=snapshot.turns.find(t=>t.turn_id===settled.turnId&&t.status==='completed'&&t.native_turn_id);
  assert(clarified);
  workSourceBoundaries.clarified=await confirmSourcePreserved('same-O1-clarification',ordinaryBoundaries.O1,projectDir,
    {taskId:original.taskId,turnId:clarified.turn_id,nativeTurnId:clarified.native_turn_id,sourceKind:clarified.source_kind});
  await text(messages,'原会话回复预览');
  await click({selector:taskRow(original.taskId)});
  await text('.agent-task-head','受团队 Work 管理 · 只读');
  await visibleOrdinaryHistory(original);
  await shot('03-ordinary-history-readonly-after-clarification');
  await click({selector:'.agent-task-head [aria-label="查看团队工作"]'});
  await text(group+' .wy-bot-work-detail h2',title);
  milestone('same-task-clarification-and-readonly-original-preserved',{...scope,clarificationTurnId:settled.turnId,clarificationRequestId:settled.requestId});
  return {get,history,plans,scope,groupScope,local,draft,title,list};
}

async function complete(config,original,work){
  const {get,history,plans,scope,draft,title,list}=work;
  reserve('confirm',{scope,revision:draft.requirement.id,digest:draft.requirement.digest});
  await button('确认此需求版本',requirement+' button');
  const confirmed=await until(get,value=>value.state==='confirmed','confirmed exact originating requirement');
  assert.deepEqual([confirmed.confirmation.revisionId,confirmed.confirmation.requirementDigest,confirmed.run],
    [draft.requirement.id,draft.requirement.digest,null]);
  reserve('plan',{scope,confirmationId:confirmed.confirmation.id});
  await tab('计划','团队工作四页签');
  await button('由负责人准备计划',planPane+' button');
  const planning=()=>inspect('botWorks.planningStatus',scope);
  const proposal=await until(async()=>{
    const status=await planning();
    const rows=dbRead("SELECT id,ordinal,state,source_task_id,source_turn_id,plan_digest,diagnostics_json FROM bot_plan_revisions WHERE work_id='"+draft.id+"' ORDER BY ordinal");
    const current=rows.at(-1);
    if(!current){
      const turn=status.originalTurn;
      if(turn&&['failed','unknown','canceled','interrupted'].includes(turn.status)){
        save('actual-planning-stopped-before-candidate',{turn,taskId:status.taskId},'wx');
        throw Error('Original Task planning stopped before a candidate was stored');
      }
      return null;
    }
    scopeCheck([current.id,current.source_task_id,current.source_turn_id]);
    assert(rows.length<=6);
    assert.equal(status.taskId,original.taskId);
    assert(rows.every((row,index)=>row.ordinal===index+1&&row.source_task_id===original.taskId&&row.source_turn_id===current.source_turn_id));
    const [ready]=dbRead("SELECT t.status,t.source_kind,t.native_turn_id AS nativeTurn,a.state AS admission,a.member_id AS memberId FROM agent_turns t JOIN bot_admissions a ON a.turn_id=t.turn_id AND a.task_id=t.task_id"+
      " WHERE a.work_id='"+draft.id+"' AND t.turn_id='"+current.source_turn_id+"'");
    if(ready?.admission!=='released')return null;
    return {rows,current,ready};
  },Boolean,'original owner actual plan terminal and admission released',420000);
  save('actual-plan-revision-history',proposal,'wx');
  assert.deepEqual([proposal.ready.status,proposal.ready.source_kind,proposal.ready.memberId],['completed','system',config.team.leadInstanceId]);
  assert(proposal.ready.nativeTurn);
  workSourceBoundaries.planned=await confirmSourcePreserved('same-O1-plan',workSourceBoundaries.clarified,projectDir,
    {taskId:original.taskId,turnId:proposal.current.source_turn_id,nativeTurnId:proposal.ready.nativeTurn,sourceKind:'system'});
  assert.equal(proposal.current.state,'validated',proposal.current.diagnostics_json);
  const plan=(await plans()).candidate;
  assert.deepEqual([plan.state,plan.id,plan.digest],['validated',proposal.current.id,proposal.current.plan_digest]);
  save('actual-original-candidate',plan,'wx');
  assert.equal(plan.source.taskId,original.taskId);
  const role=(key)=>config.team.members.find(member=>member.revision.config.roleKeys.includes(key)).id;
  const writer=assertActualSoftwarePlan(plan.document,{
    requirement:{revisionId:draft.requirement.id,digest:draft.requirement.digest},
    authorId:config.author.id,reviewerId:config.reviewer.id,leadId:role('lead'),
  }).writer;
  assert.equal((await get()).run,null);
  await shot('04-same-origin-current-implementation');
  assert.deepEqual(await history(),[]);
  const launchSelector=planPane+' .wy-bot-card';
  await until(()=>obs(locateLaunchCard,launchSelector),firstPreflightCard,'fresh first launch control');
  reserve('preflight',{scope,planId:plan.id,digest:plan.digest});
  await click({selector:launchSelector+' button',text:'运行启动预检',ancestor:'.wy-bot-card',ancestorChild:':scope > h3',ancestorChildText:'启动前核验'});
  const prepared=await until(async()=>(await history())[0],r=>['prepared','rejected'].includes(r?.state),'actual original startup preflight',45000);
  save('actual-original-preflight',prepared,'wx');
  assert.equal(prepared.state,'prepared');
  assert(prepared.checks.every(check=>['verified','not-required'].includes(check.state)));
  assert.deepEqual(prepared.plan,{id:plan.id,digest:plan.digest});
  assert.equal(prepared.requirementRevisionId,draft.requirement.id);
  assert.equal(prepared.workId,draft.id);
  assert(prepared.expiresAt>Date.now());
  assert.match(prepared.checks.find(check=>check.key==='authorization').actual,/绑定 1 项软件验证配方/);
  scopeCheck([prepared.prepareId,plan.id]);
  const prepareRows=dbRead(`SELECT id,client_request_id AS key,json_extract(input_json,'$.previousRejectedReceiptId') AS previous,
    json_extract(input_json,'$.plan.id') AS plan,json_extract(input_json,'$.plan.digest') AS digest FROM bot_launch_preparations
    WHERE work_id='${draft.id}' AND id='${prepared.prepareId}'`);
  assert.equal(prepareRows.length,1);
  const [storedPrepare]=prepareRows;
  assertFirstPrepare(storedPrepare,prepared,plan);
  await until(()=>obs(locateLaunchCard,launchSelector),panel=>preparedConfirmationCard(panel,prepared),'exact same prepared confirmation control');
  reserve('start',{scope,clientRequestId:prepared.clientRequestId,prepareId:prepared.prepareId,intentDigest:prepared.intentDigest});
  await click({selector:launchSelector+' button',text:'确认启动',ancestor:'.wy-bot-card',ancestorChild:':scope > h3',ancestorChildText:'启动前核验'});
  const accepted=await until(get,item=>!!item.run?.id,'same confirmed Work formally accepted',65000);
  const receipt=await until(async()=>(await history())[0],r=>r?.state==='accepted','actual accepted original preflight key',45000);
  assert.deepEqual([receipt.clientRequestId,receipt.prepareId,receipt.intentDigest],[prepared.clientRequestId,prepared.prepareId,prepared.intentDigest]);
  scopeCheck([draft.id,accepted.run.id,plan.id]);
  assert.deepEqual([receipt.plan.id,receipt.receipt.workRunId,accepted.confirmation.id],[plan.id,accepted.run.id,confirmed.confirmation.id]);
  assert.equal((await history()).length,1);
  const runId=accepted.run.id,execution={...work.local,workRunId:runId};
  milestone('same-task-origin-formal-accepted',{scope,runId,planId:plan.id,receiptId:receipt.receipt.id});
  await shot('05-original-work-formally-accepted');
  const author=await until(async()=>{
    await guard();
    const candidates=attemptRows(runId).filter(row=>row.node===writer.key);
    assert(candidates.length<=1,'duplicate author dispatch');
    const row=candidates[0];
    if(!row?.taskId||!row?.runId||!row?.turnId)return null;
    scopeCheck([row.id,row.taskId,row.runId,row.turnId,runId]);
    const natives=dbRead("SELECT t.status,t.native_turn_id AS nativeTurn,t.source_kind AS sourceKind,c.driver_id AS driver FROM agent_turns t JOIN capability_runs c"+
      " ON c.run_id=t.run_id AND c.task_id=t.task_id WHERE t.task_id='"+row.taskId+"' AND t.run_id='"+row.runId+"' AND t.turn_id='"+row.turnId+"'");
    assert(natives.length<=1);
    return {...row,...natives[0]};
  },row=>row?.state==='completed'&&row?.status==='completed'&&!!row?.nativeTurn,
    'actual independent author software attempt receipt',450000,
    row=>row&&['failed','unknown','cancelled'].includes(row.state));
  assert.equal(author.memberId,config.author.id);
  assert.notEqual(author.taskId,original.taskId);
  const artifactRows=await inspect('botExecution.artifacts',execution);
  const artifact=artifactRows.find(x=>x.attemptId===author.id&&x.gitProof?.commitSha&&x.ref?.versionId);
  assert(artifact,'Formal writer must leave a sealed real Git artifact');
  assert(/^[a-f0-9]{40}$/.test(artifact.gitProof.commitSha));
  const exact=await inspect('botExecution.artifact',{scope:execution,ref:artifact.ref});
  assert.deepEqual(exact.ref,artifact.ref);
  assert.equal(createHash('sha256').update(exact.markdown).digest('hex'),artifact.ref.digest);
  const software=await until(async()=>{
    await guard();
    return parseOriginalSoftwareReport(dbRead(softwareRowsSql(runId)),artifact.ref.versionId,artifact.gitProof.commitSha);
  },Boolean,'actual single exact version host software check',90000);
  const verifiedReport=verifyActualReport(runtime,scope.projectId,draft.id,software);
  save('actual-writer-and-artifact',{attempt:author,artifact:{ref:artifact.ref,gitCommit:artifact.gitProof.commitSha},software:verifiedReport},'wx');

  const checkViews=async(mode)=>{
    await text(group+' .wy-bot-work-detail h2',title);
    const open=await get();
    assert.deepEqual([open.id,open.origin,open.run.id],[draft.id,scope.origin,runId]);
    await tab('任务','团队工作四页签');
    await text(planPane,'实际派发与交接');
    await click({selector:planPane+' .wy-bot-row-link',childSelector:'strong',childText:writer.key});
    await text(planPane,author.taskId);
    const onPage=await inspect('botExecution.attempts',execution);
    assert(onPage.some(a=>a.id===author.id&&a.actual.taskId===author.taskId&&a.actual.runId===author.runId&&a.actual.turnId===author.turnId));
    await shot(mode+'-actual-attempt-same-work');
    await button('打开原 M14 会话（只读）',planPane+' button');
    await text('.agent-task-head','受团队 Work 管理 · 只读');
    const overlay=await inspect('agentTasks.snapshot',author.taskId);
    assert(overlay.turns.some(t=>t.turn_id===author.turnId&&t.native_turn_id===author.nativeTurn&&t.status==='completed'));
    await shot(mode+'-actual-execution-original-turn');
    const version=(await inspect('botExecution.artifacts',execution)).find(a=>a.ref.versionId===artifact.ref.versionId);
    assert.deepEqual(version?.ref,artifact.ref);
    return {entry:mode,workId:draft.id,runId,receiptId:receipt.receipt.id,attemptId:author.id,turnId:author.turnId,artifact:artifact.ref,softwareOperationId:verifiedReport.operationId};
  };
  await openProject(scope.projectId);
  const surface=await until(async()=>{
    if((await obs(pieces.text,group+' header h1')).includes(teamTitle))return 'group';
    if((await obs(pieces.text,projectBots+' h2')).includes(teamTitle))return 'management';
    return null;
  },Boolean,'team entrance dedicated project surface');
  if(surface==='management')await button('打开团队群',projectBots+' button');
  await text(group+' header h1',teamTitle);
  if(!(await obs(pieces.text,group+' .wy-bot-work-detail h2')).includes(title))
    await click({selector:group+' .wy-bot-work-list button strong',text:title});
  const first=await checkViews('06-via-team-group');
  await click({selector:navHome});
  await click({selector:taskRow(original.taskId)});
  await text('.agent-task-head','受团队 Work 管理 · 只读');
  await visibleOrdinaryHistory(original);
  const current=await inspect('agentTasks.snapshot',original.taskId);
  assert(current.workReadOnly&&current.workSourceTeamId===scope.teamId);
  await exactHistory(original);
  assert(current.turns.some(t=>t.turn_id===original.turnId&&t.native_turn_id===original.nativeTurnId&&t.status==='completed'));
  await click({selector:'.agent-task-head [aria-label="查看团队工作"]'});
  const second=await checkViews('07-via-original-ordinary-task');
  assert.deepEqual({...first,entry:''},{...second,entry:''});
  assert.equal((await list()).length,1);
  assert.deepEqual((await inspect('botWorks.list',{projectId:scope.projectId,teamId:scope.teamId})).map(item=>item.id),[draft.id]);
  assert.deepEqual(dbRead("SELECT id FROM bot_work_runs WHERE work_id='"+draft.id+"'"),[{id:runId}]);
  assert.deepEqual(dbRead("SELECT source_task_id AS taskId,entry_kind FROM bot_works WHERE id='"+draft.id+"'"),[{taskId:original.taskId,entry_kind:'task'}]);
  assert.equal((await inspect('agentTasks.list')).filter(row=>row.taskId===original.taskId).length,1);
  const before=workSourceBoundaries.planned;
  assert.deepEqual(identity(projectDir),originalPhysicalProject);
  const gitWorkspace=await assertAuthorWorkspaceGit(config,author,artifact,before);
  const after=projectIdentity(projectDir);
  save('git-boundary-P1-formal-author',{before,after,workspace:gitWorkspace.workspace,physical:gitWorkspace.physical,
    exactNewRefs:[...gitWorkspace.refs],authorSnapshot:gitWorkspace.row},'wx');
  assertProjectUnchanged(before,after,gitWorkspace.refs);
  save('actual-work-receipt-from-both-entries',{build,original,views:[first,second],oneOriginalWork:true,oneAuthorAttempt:true,
    sameProjectPhysicalRoot:true,coverage:'Same original task software author and two UI entries. F1 second driver and complete C1 fixture remain separately reconciled.',formalPass:false},'wx');
  milestone('actual-work-receipt-from-both-entries',{scope,runId,receiptId:receipt.receipt.id});
  return {scope,runId};
}

try{
  await launch();
  await qualifyInCurrentApp();
  const setup=await configureTeam();
  const {main:config,control}=setup;
  const files=await observeProjectFiles({p1:{id:config.projectId,root:config.path,lane:'P1'},
    p2:{id:control.projectId,root:control.path,lane:'P2'},click,inspect,obs,until,shot,save});
  milestone('C1-before-transfer-file-ownership',files);
  const o2=await ordinaryTask(control,'O2');
  const o2Before=await captureUntouchedO2(control,o2,true);
  save('C1-independent-O2-before-transfer',o2Before,'wx');
  const original=await ordinaryTask(config,'O1');
  assert.notEqual(o2.turnId,original.turnId);assert.notEqual(o2.nativeTurnId,original.nativeTurnId);
  assert.notEqual(o2.taskId,original.taskId);
  await captureUntouchedO2(control,o2,false).then(current=>compareOrdinaryBaseline(o2Before,current));
  const final=await complete(config,original,await transfer(config,original));
  result.outcome='Actual Task-origin software chain reached; count requires separate formal fixture reconciliation.';
  await click({selector:navHome});
  await click({selector:taskRow(o2.taskId)});
  await visibleOrdinaryHistory(o2);
  const o2After=await captureUntouchedO2(control,o2,true);
  compareOrdinaryBaseline(o2Before,o2After);
  const finalP2=projectIdentity(p2);
  save('git-boundary-P2-after-transfer',{before:ordinaryBoundaries.O2,after:finalP2},'wx');
  assertProjectUnchanged(ordinaryBoundaries.O2,finalP2);
  const [p1After,p2After]=await Promise.all([inspect('botTeams.team',setup.teamFacts.p1),inspect('botTeams.team',setup.teamFacts.p2)]);
  const finalMembers=verifyC1Teams(p1After,p2After,setup.slots,model);
  for(const [label,member] of Object.entries(finalMembers))
    assert.deepEqual([member.id,member.revision.id],[setup.teamFacts.members[label].id,setup.teamFacts.members[label].revisionId]);
  assert.deepEqual(p2After,control.team);
  assert.equal((await inspect('botWorks.get',final.scope)).run.id,final.runId);
  result.c1={sameOriginalO2:true,originalO2Turn:o2.turnId,p2Team:control.teamId,p2NoWork:true,
    stableTeamInstances:true,filesBeforeTransfer:files,ordinaryEditableVisible:true};
  save('C1-O2-P2-and-team-scopes-retained-after-transfer',{o2Before,o2After,summary:result.c1},'wx');
  milestone('C1-independent-P2-O2-and-original-team-scope-retained',result.c1);
}catch(error){
  result.error={message:error.message,stack:error.stack};
  result.outcome='Original test retained at first missing criterion';
  if(app&&owner&&target)try{await shot('exact-stopped-view');}catch(e){result.failureScreenshotError=String(e);}
  process.exitCode=1;
}finally{
  try{await closeOwner([]);}catch(error){result.cleanupError=String(error);process.exitCode=1;}
  result.finishedAt=new Date().toISOString();keep();
}
