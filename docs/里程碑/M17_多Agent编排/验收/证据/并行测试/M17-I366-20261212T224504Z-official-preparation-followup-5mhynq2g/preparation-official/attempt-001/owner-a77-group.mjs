import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {appendFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,lstatSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {createConnection} from 'node:net';
import {dirname,join,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './shared-static/geometry.mjs';
import {approvedCliPath,rejectUnapprovedCli} from './shared-static/cli-scope.mjs';
import {observeProjectFiles,offlineFileExpressions} from './c1-files.mjs';
import {assertPrivatePath} from './plan-contract.mjs';
import {question,first,second,clarification,assertDialogPrompt,assertMessageOwner,assertIndependentWorkRecords,offlineLeadControls} from './lead-contract.mjs';
import {assertCandidatePack} from './candidate-binding.mjs';
import {sameWorkReply,summarize,originalUserBoundary,managerRoleInstruction,pmRoleInstruction,peerRoleInstruction} from './peer-scenario.mjs';
import {verifyJob,verifyPeerExchange,verifySummary,workEventsSql,nativeTurnSql,rowsToEvents} from './actual-preparation.mjs';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.equal(root,'/private/tmp/willyou-official-preparation-followup.5mhynq2g');
const phase=process.argv[2],arg=process.argv[3];
assert(phase==='--offline'&&arg===undefined&&process.argv.length===3||
  phase==='--verify-package'&&/^[a-f0-9]{64}$/.test(arg??'')&&process.argv.length===4||
  phase==='--live'&&(arg===undefined||arg==='--pm-only')&&process.argv.length<=4,'Expected --offline, --verify-package <SHA256>, or --live [--pm-only]');
const acknowledgment=join(root,'verified-a77-package.json');
const verified=phase==='--live'?JSON.parse(readFileSync(acknowledgment,'utf8')):null;
const requested=phase==='--verify-package'?arg:verified?.build.verificationSha256;
const {source,manifest,appPath,appExe,asar,processIdentity,payloadsMatched:sourceProof,build}=assertCandidatePack(phase,requested);
if(phase==='--verify-package'){
  execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',appPath],{stdio:'pipe',timeout:30000});
  writeFileSync(acknowledgment,JSON.stringify({build,verifiedPackageRoot:manifest.sourceRoot},null,2)+'\n',{flag:'wx',mode:0o600});
  console.log(JSON.stringify(build));
  process.exit(0);
}
if(phase==='--live')assert.deepEqual(verified.build,build);
const includePeer=arg!=='--pm-only';
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const trusted=asar?pathToFileURL(join(asar,'out/renderer/index.html')).href:'file:///offline/only';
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
const readMethods=new Set(['botWorks.preparationMaterials','botWorks.requirementHistory','agentSupport.status','botTeams.templates','projects.list','projects.get','agentTasks.list','agentTasks.snapshot','agentTasks.historyItems','botConfig.workTypes','botConfig.templates','botTeams.list','botTeams.team',
  'agentTasks.modelCatalog','agents.list','botExecution.gates','agentTasks.itemBody','botNativeProfile.status','botNativeProfile.authorStatus','botGroup.list','botWorks.get','botWorks.list','botWorks.planningStatus','botWorks.requirementHistory','botWorks.launchHistory','botWorks.launchReceipt',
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
assert.equal(p2Git('status','--porcelain=v1'),'');
assert.equal(p2Git('remote'),'');
for(const path of ['docs/spec.md','docs/result.txt'])assert.notEqual(sha(join(projectPath,path)),sha(join(p2,path)));
if(phase==='--offline'){
  const examples=[expression(locate,{selector:messages+' button',text:'普通问答'}),
    expression(pieces.app,'target'),expression(pieces.active,'input'),expression(pieces.options,'select','工作类型'),
    expression(pieces.text,planPane),expression(pieces.quit,{pid:1,exe:'/offline/app',userData:'/offline/data',target:'offline',url:'file:///offline'}),
    expression(actualLaunchButtonCount),expression(locate,{selector:messages+' button',text:'发起独立工作'}),
    expression(locate,{selector:messages+' button',text:'回复当前工作'}),...offlineFileExpressions(expression,projectPath)];
  for(const code of examples)new Function('return '+code);
  const {verifyOffline}=await import('./offline-controls.mjs');
  const controls=await verifyOffline(root,source);
  const report={mode:'offline',build,source,serializedSyntaxChecks:examples.length,fixtureTree,sourceProof,controls,cliGuard:rejectUnapprovedCli(),
    contractControls:offlineLeadControls(),actualAppStarted:false,listenerOpened:false,loginRootAccessed:false,providerCalls:0,openedDatabase:false};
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
function projectFiles(directory){
  const records=[];
  function visit(base){
    for(const item of readdirSync(base).sort()){
      if(base===directory&&item==='.git')continue;
      const path=join(base,item),identity=lstatSync(path);
      assert(!identity.isSymbolicLink()&&(identity.isDirectory()||identity.isFile()),'The isolated synthetic project contains an unexpected path');
      if(identity.isDirectory())visit(path);
      else{
        assert(records.length<128&&identity.size<=1024*1024,'This small synthetic project exceeded the fixture boundary');
        records.push([relative(directory,path),sha(path)]);
      }
    }
  }
  visit(directory);
  return records;
}
function projectIdentity(path){
  const fileDigests=projectFiles(path);
  const gitRoot=join(path,'.git');
  if(!existsSync(gitRoot))return {fileDigests,git:null};
  const git=(...args)=>execFileSync('/usr/bin/git',['--no-optional-locks','-C',path,...args],{encoding:'utf8',timeout:4000,env:{
    PATH:'/usr/bin:/bin',HOME:join(root,'offline-home'),TMPDIR:join(root,'offline-tmp'),GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',
  }}).trim();
  return {fileDigests,git:{head:git('rev-parse','HEAD'),tree:git('rev-parse','HEAD^{tree}'),
    refs:git('for-each-ref','--format=%(refname) %(objectname)'),status:git('status','--porcelain=v1')}};
}
const projectBefore=Object.fromEntries(Object.entries(projects).map(([k,path])=>[k,projectIdentity(path)]));
assert(projectBefore.w1.git&&hex.test(projectBefore.w1.git.head.padEnd(64,'0'))&&projectBefore.w1.git.status==='');
assert.deepEqual(projectBefore.w1.fileDigests.map(file=>file[0]),['README.md','docs/result.txt','docs/spec.md','validate.mjs','value.mjs']);
const result={caseId:'M18-B020 / partial M17-A002 and M18-B021',scope:'Official manager ordinary question and two independent draft goals, unchanged original work and no formal execution',formalComplete:false,build,runtime,phase,model,fixtureTree,stage:'starting',inputs:[],steps:[],screens:[],startedAt:new Date().toISOString()};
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
   name:'I366 研发经理独立读取资格',toolId:tool.id,source:'login',models:[],
   defaultModel:null,homeVisible:true,isDefault:true,nameCustomized:true});
 model={kind:'profile',profileId:profile.id,model:'gpt-6.1-sol',effort:'high'};
 assert(uuid.test(model.profileId));
 result.model=model;
 const reader=library+' [data-testid="bot-native-profile-probe"]';
 const readStatus=()=>inspect('botNativeProfile.status',model);
 await click({selector:'[data-testid="nav-bots"]'});
 await button('新建 Bot',library+' header button');
 await tab('模型与 Skills','Bot 配置');
 await select(field('本机 Agent / Profile','select'),profile.id);
 await fill({selector:'[aria-label="目标模型"]'},model.model);
 await fill({selector:'[aria-label="目标推理档位"]'},model.effort);
 assert.equal((await readStatus()).state,'unverified');
 save('same-app-one-reader-dispatch',{profileId:model.profileId,asarSha256:build.asarSha256},'wx');
 await button('验证原生能力',reader+' button');
 await button('确认实际调用并验证',reader+' button');
 const readyReader=await until(readStatus,row=>row.state==='verified','same App authoritative reader qualification',420000,
   row=>['failed','unavailable','unknown','blocked'].includes(row.state));
 assert(uuid.test(readyReader.requestId)&&hex.test(readyReader.proofDigest));
 assert.deepEqual(dbRead(`SELECT profile_id,model,effort,host_contract,state,evidence_digest FROM bot_native_profile_probes WHERE request_id='${readyReader.requestId}'`),
   [{profile_id:model.profileId,model:model.model,effort:model.effort,host_contract:manifest.mainSha256,state:'verified',evidence_digest:readyReader.proofDigest}]);
 assert.equal((await readStatus()).proofDigest,readyReader.proofDigest);
 assert.deepEqual(dbRead('SELECT count(*) AS count FROM bot_native_profile_probes'),[{count:1}]);
 qualification={model,reader:readyReader,asarSha256:build.asarSha256,proofHost:manifest.mainSha256};
 milestone('same-App-verified-original-manager-reads',qualification);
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
  const exact=await app.mainEvaluate(expression(pieces.app,target),{label:'i366-current-pack-owner',synchronous:true});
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
    assert.equal(await app.mainEvaluate(expression(pieces.quit,expected),{label:'i366-quit-only-bound-instance',synchronous:true,timeoutMs:2100}),true);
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

const teamTitle='AI 软件研发团队';
const officialRoles=['architect','developer','lead','product','spec','tester'];
const workList=group+' .wy-bot-work-list';
const groupText=messages+' textarea[aria-label="给团队发消息"]';
const bothProjects=['I366 官方群准备 P1','I366 官方群对照 P2'];
const qid=value=>{assert(uuid.test(value));return "'"+value+"'";};
const readAttachment=()=>{
  const path=assertPrivatePath(root,join(root,'attachment/w1-reference.md'));
  return {path,name:'w1-reference.md',sha:sha(path)};
};
const reserve=(name,facts)=>save('original-input-'+name,{build,facts,at:new Date().toISOString()},'wx');
const byRole=(team,role)=>team.members.find(member=>member.revision.config.roleKeys.includes(role));

async function createOfficialProject(name,path){
  const list=()=>inspect('projects.list',{includeArchived:false});
  assert(!(await list()).some(item=>item.name===name));
  await click({selector:navHome});
  await click({selector:'[data-testid="sidebar-new-project"]'});
  await button('新建项目','[role="menuitem"]');
  await fill({selector:'#project-name'},name);
  await fill({selector:'#project-dir'},path);
  reserve('register-'+name,{name,path});
  await button('创建','[role="dialog"] button');
  const project=await until(async()=>(await list()).find(item=>item.name===name),Boolean,'one actual new project');
  assert(uuid.test(project.id));
  const stored=await inspect('projects.get',project.id);
  assert.deepEqual(stored.dirs.map(dir=>dir.path),[path]);
  await openProject(project.id);
  await text('main','创建项目数字员工团队');
  const templates=await inspect('botTeams.templates',{includeArchived:false});
  const origins=templates.filter(item=>item.origin.kind==='official'&&item.revision.config.name===teamTitle);
  assert.equal(origins.length,1);
  const [official]=origins;
  assert.equal(official.revision.config.slots.length,6);
  await select({selector:'main select',label:'来源'},official.id);
  await text('main','已勾选 6 位');
  reserve('official-team-'+name,{projectId:project.id,templateId:official.id,templateRevisionId:official.revision.id});
  await button('创建项目团队','main button');
  const teams=()=>inspect('botTeams.list',{projectId:project.id,includeArchived:false});
  const team=await until(async()=>(await teams()).find(item=>item.name===teamTitle),Boolean,'actual created official six-member team');
  assert.equal(team.sourceTemplateRevisionId,official.revision.id);
  sameSet(team.members.flatMap(member=>member.revision.config.roleKeys),officialRoles);
  assert.equal(new Set(team.members.map(member=>member.id)).size,6);
  const lead=byRole(team,'lead');
  assert.equal(lead.id,team.leadInstanceId);
  assert.equal(lead.revision.config.name,'研发经理');
  assert.deepEqual(lead.revision.config.model,{kind:'recommendation',driver:'codex',model:'gpt-6.1-sol',effort:'high'});
  return {projectId:project.id,directoryId:stored.dirs[0].id,teamId:team.id,groupId:team.groupId,team,path};
}
async function prepareTeams(){
  const p1=await createOfficialProject(bothProjects[0],projectPath);
  const p2Control=await createOfficialProject(bothProjects[1],p2);
  const primary={projectId:p1.projectId,teamId:p1.teamId};
  const A=byRole(p1.team,'architect'),B=byRole(p1.team,'spec'),A3=byRole(p2Control.team,'architect');
  assert.deepEqual(A.revision.review,{kind:'required',reviewerInstanceId:B.id});
  assert.deepEqual(B.revision.review,{kind:'none'});
  assert.deepEqual([A3.templateId,A3.revision.sourceTemplateRevisionId,A3.revision.config.model],
    [A.templateId,A.revision.sourceTemplateRevisionId,A.revision.config.model]);
  await guard();
  const team=await app.invoke('botTeams.addMember',{...primary,expectedTeamRevision:p1.team.configRevision,
    templateId:A.templateId,templateRevisionId:A.revision.sourceTemplateRevisionId});
  const additions=team.members.filter(member=>!p1.team.members.some(old=>old.id===member.id));
  assert.equal(additions.length,1);
  const [A2]=additions;
  assert.deepEqual([A2.templateId,A2.revision.sourceTemplateRevisionId,A2.revision.config.model],
    [A.templateId,A.revision.sourceTemplateRevisionId,A.revision.config.model]);
  assert.equal(new Set([A.id,A2.id,A3.id]).size,3);
  await guard();
  await app.invoke('botTeams.updateMember',{...primary,instanceId:A2.id,expectedRevisionId:A2.revision.id,
    config:A2.revision.config,review:{kind:'required',reviewerInstanceId:B.id}});
  const oldLead=byRole(team,'lead');
  await guard();
  await app.invoke('botTeams.updateMember',{...primary,instanceId:oldLead.id,expectedRevisionId:oldLead.revision.id,
    config:{...oldLead.revision.config,model,sop:oldLead.revision.config.sop+'\n'+managerRoleInstruction},review:oldLead.revision.review});
  p1.team=await inspect('botTeams.team',primary);
  const manager=byRole(p1.team,'lead');
  const strictA2=p1.team.members.find(member=>member.id===A2.id);
  assert.deepEqual(strictA2.revision.review,{kind:'required',reviewerInstanceId:B.id});
  assert.deepEqual(p1.team.members.find(member=>member.id===B.id).revision.review,{kind:'none'});
  assert.equal(manager.id,oldLead.id);
  assert.notEqual(manager.revision.id,oldLead.revision.id);
  assert.equal(manager.revision.sourceTemplateRevisionId,oldLead.revision.sourceTemplateRevisionId);
  assert.deepEqual(manager.revision.config,{...oldLead.revision.config,model,sop:oldLead.revision.config.sop+'\n'+managerRoleInstruction});
  const originalPm=byRole(p1.team,'product'),originalPeer=byRole(p1.team,'architect');
  assert.deepEqual(originalPm.revision.config.model,{kind:'recommendation',driver:'antigravity',model:'gemini-4-neon',effort:'medium'});
  const altered={};
  for(const [label,member,prompt] of [['pm',originalPm,pmRoleInstruction],...(includePeer?[['peer',originalPeer,peerRoleInstruction]]:[])]){
    assert(member&&member.id!==manager.id);
    await guard();
    await app.invoke('botTeams.updateMember',{...primary,instanceId:member.id,expectedRevisionId:member.revision.id,
      config:{...member.revision.config,model,sop:member.revision.config.sop+'\n'+prompt},review:member.revision.review});
    const exact=(await inspect('botTeams.team',primary)).members.find(m=>m.id===member.id);
    assert.notEqual(exact.revision.id,member.revision.id);
    assert.equal(exact.revision.sourceTemplateRevisionId,member.revision.sourceTemplateRevisionId);
    assert.deepEqual(exact.revision.config,{...member.revision.config,model,sop:member.revision.config.sop+'\n'+prompt});
    assert.deepEqual(exact.revision.review,member.revision.review);
    altered[label]=exact;
  }
  p1.team=await inspect('botTeams.team',primary);
  const {pm,peer}=altered;
  save('official-team-and-exact-same-profile-specialist-bindings',{p1:primary,p2:{projectId:p2Control.projectId,teamId:p2Control.teamId},
    manager:{id:manager.id,model,revisionId:manager.revision.id,template:manager.templateId,qualification:qualification.reader.requestId},
    pm:{id:pm.id,before:originalPm.revision.config.model,revisionId:pm.revision.id,model},
    peer:peer?{id:peer.id,before:originalPeer.revision.config.model,revisionId:peer.revision.id,model}:null,
    A:originalPeer.id,A2:A2.id,A3:A3.id,independentReviewer:B.id},'wx');
  return {p1,p2Control,manager,pm,peer};
}
async function enterGroup(config){
 await openProject(config.projectId);
 const surface=await until(async()=>{
  if((await obs(pieces.text,group+' header h1')).includes(teamTitle))return 'group';
  if((await obs(pieces.text,projectBots+' h2')).includes(teamTitle))return 'management';
  return null;
 },Boolean,'actual official project team surface');
 if(surface==='management')await button('打开团队群',projectBots+' button');
 await text(group+' header h1',teamTitle);
 await text(group+' header',bothProjects[0]);
}
async function send({scope,kind,text:prompt,name,attachment,workId=null,requireText=true}){
 const labels={question:'普通问答',goal:'发起独立工作',reply:'回复当前工作'};
 await button(labels[kind],messages+' [aria-label="消息类型"] button');
 const expected={question:'向当前负责人提出普通问题',goal:'说明一个新的独立目标，不必重复输入',reply:'补充当前工作，范围变化仍须确认'};
 await until(()=>obs(s=>document.querySelector(s)?.placeholder,groupText),value=>value===expected[kind],'explicit original group send mode');
 if(attachment){
   assert.equal(kind,'goal');
   assert.equal(sha(attachment.path),attachment.sha);
   await guard();
   const {root:domRoot}=await app.cdp('DOM.getDocument');
   const fileControl=messages+' input[aria-label="添加本次目标参考资料"]';
   const {nodeId}=await app.cdp('DOM.querySelector',{nodeId:domRoot.nodeId,selector:fileControl});
   assert(nodeId>0);
   await guard();
   await app.cdp('DOM.setFileInputFiles',{nodeId,files:[attachment.path]});
   await text(messages,attachment.name);
 }
 await fill({selector:groupText},prompt);
 reserve(name,{scope,kind,workId,promptSha:createHash('sha256').update(prompt).digest('hex'),reference:attachment?.sha??null});
 await click({selector:messages+' button[aria-label="发送给团队"]'});
 const observed=async()=>{
   const rows=(await inspect('botGroup.list',{...scope,...workId?{workId}:{}})).items.filter(row=>row.kind===kind&&row.text===prompt);
   assert(rows.length<=1,'original same message unexpectedly emitted twice');
   return rows[0]??null;
 };
 const receipt=await until(observed,Boolean,'actual saved group receipt');
 save(name+'-original-receipt',receipt,'wx');
 const complete=await until(observed,row=>row?.turnState==='completed'&&(!requireText||!!row.reply?.text),'real official manager round for '+name,300000,
   row=>!!row&&(['blocked','unknown'].includes(row.state)||['failed','unknown','canceled','interrupted'].includes(row.turnState)));
 const confirmed=await inspect('botGroup.receipt',{...scope,requestId:complete.requestId});
 assert.deepEqual(confirmed,complete);
 assert.equal(kind==='goal'?Boolean(complete.workId):complete.workId===workId,true);
 save(name+'-actual-completed',complete,'wx');
 return complete;
}
async function exactTurn(message,requireText=true){
 const observed=await inspect('agentTasks.snapshot',message.taskId),t=observed.turns.find(turn=>turn.turn_id===message.turnId);
 assert(t?.native_turn_id&&t.run_id&&t.status==='completed'&&t.ended_at);
 if(requireText||message.reply)assert(observed.items.some(item=>item.itemId===message.reply.itemId&&item.turnId===message.turnId));
 return {taskId:message.taskId,nativeTurnId:t.native_turn_id,runId:t.run_id,turnId:t.turn_id,replyItemId:message.reply?.itemId??null};
}
async function expectNoResearch(config,expectedHidden){
 const list=(await inspect('agentTasks.list')).filter(row=>row.projectId===config.projectId);
 assert.deepEqual(list.filter(row=>!row.managedHidden),[]);
 assert.deepEqual(list.map(row=>row.taskId).sort(),[...expectedHidden].sort());
 assert.equal(await obs(()=>document.querySelectorAll('[data-testid="sidebar-agent-task"]').length),0);
 await guard();
 const tables=['bot_work_runs','bot_plan_nodes','bot_execution_attempts','agent_delegations','bot_artifact_versions'];
 const counts=Object.fromEntries(tables.map(key=>[key,dbRead('SELECT count(*) AS n FROM '+key)[0].n]));
 assert(Object.values(counts).every(value=>value===0));
 assert.deepEqual(projectIdentity(projectPath),projectBefore.w1);
 assert.deepEqual(projectIdentity(p2),projectBefore.w2);
 return {counts,hiddenTaskIds:list.map(row=>row.taskId),sidebarOrdinaryCount:0,physicalTreesUnmodified:true};
}
async function focusWork(work){
 await click({selector:workList+' button',childSelector:'strong',childText:work.requirement.title});
 await text(group+' .wy-bot-work-detail h2',work.requirement.title);
 await until(()=>obs(s=>Array.from(document.querySelectorAll(s+' button[data-active="true"] strong')).map(x=>x.textContent),workList),
   titles=>titles.length===1&&titles[0]===work.requirement.title,'exact focused Work row');
}
async function cancelDraft(scope,work){
 assert.equal(work.state,'draft');
 await guard();await app.cdp('Page.enable');
 const expected={target,pid:owner.pid},trustedUrl=trusted;
 reserve('cancel-W2',{scope,revision:work.requirement.id});
 let handled=false,timer,stop;
 const answer=new Promise((resolve,reject)=>{
   timer=setTimeout(()=>reject(Error('Original exact Work cancellation confirmation did not appear')),8500);
   stop=app.onCDP('Page.javascriptDialogOpening',async prompt=>{
     if(handled)return;
     handled=true;clearTimeout(timer);
     try{
       assertDialogPrompt(prompt,trustedUrl,{target,pid:owner.pid},expected);
       await guard();await app.cdp('Page.handleJavaScriptDialog',{accept:true});
       save('actual-W2-original-cancel-dialog',{expected,workId:work.id,prompt},'wx');
       resolve();
     }catch(error){reject(error);}
   });
 });
 try{await Promise.all([button('取消工作',requirement+' button'),answer]);}
 finally{clearTimeout(timer);stop?.();}
}
function publicMember(member,role,template){
  assert(member&&member.revision.config.roleKeys.includes(role));
  return {id:member.id,rev:member.revision.id,name:member.revision.config.name,role,template};
}

async function preparedStage({p1,manager,pm,peer,w1,m1,scope,lookup,current,noResearchBase}){
  const usePeer=Boolean(peer);
  await focusWork(w1);
  const preparationPrompt=sameWorkReply(usePeer);
  const reply=await send({scope,kind:'reply',text:preparationPrompt,workId:w1.id,name:'W1-same-manager-real-decision-and-specialist-preparation',requireText:false});
  assert.deepEqual([reply.workId,reply.taskId,reply.recipient.id],[w1.id,m1.taskId,manager.id]);
  assert.notEqual(reply.turnId,m1.turnId);
  const fromLeader=await exactTurn(reply,false);
  save('A002-B021-real-original-user-retention-decision',{introducingWork:w1.id,reply:fromLeader,
    original:m1.turnId,userDecision:originalUserBoundary,peerConfigured:usePeer},'wx');
  const participant={pm:publicMember(pm,'product','requirements'),peer:peer?publicMember(peer,'architect','prototype'):null};
  const leader=publicMember(manager,'lead',null);
  const load=async()=>{
    await guard();
    const events=rowsToEvents(dbRead(workEventsSql(w1.id)));
    const w=await current();
    const views=await inspect('botWorks.preparationMaterials',lookup(w1.id));
    const ctx={work:w1,lead:leader,leadTask:m1.taskId,profileId:model.profileId,userData,events,views,...participant};
    return {events,w,views,ctx};
  };
  const inspectParticipant=(step,member)=>{
    const matches=step.events.jobs.filter(x=>x.data.memberId===member.id&&x.data.requirementRevisionId===w1.requirement.id);
    assert(matches.length<=1,'multiple original preparation assignments for a single member');
    const job=matches[0];if(!job)return null;
    const marks=step.events.materials.filter(x=>x.cause===job.cause);
    assert(marks.length<=1);
    const native=dbRead(nativeTurnSql(job.data.taskId,job.data.turnId));
    assert(native.length<=1);
    const finished=marks.length===1&&native[0]?.status==='completed'&&native[0]?.admissionState==='released';
    return {job,native:native[0],material:marks[0],finished};
  };
  const currentPm=await until(async()=>{const stage=await load();return {...stage,pmFact:inspectParticipant(stage,participant.pm)};},
    x=>x.pmFact?.finished,'actual official PM terminal with a real preparation receipt',480000,
    x=>x.pmFact?.native?.status==='unknown'||x.pmFact?.native?.status==='failed'||x.w.state!=='draft');
  const read=dbRead;
  const pmProof=verifyJob(currentPm.pmFact.job,currentPm.pmFact.material,currentPm.ctx,participant.pm,read,true);
  const earlyWork=await current();
  assert.deepEqual([earlyWork.state,earlyWork.confirmation,earlyWork.run],['draft',null,null]);
  save('B021-first-actual-PM-private-conversation-and-preparation-material',pmProof,'wx');
  milestone('B021-actual-official-PM-preparation-original-task-and-own-material',{taskId:pmProof.job.taskId,turnId:pmProof.job.turnId,
    versionId:pmProof.material.versionId,digest:pmProof.material.content.digest});
  await showPreparationCard(participant.pm,pmProof,async()=>focusWork(w1),'08-PM-before-summary');
  let preparations=[pmProof],exchange=null;
  if(usePeer){
    const both=await until(async()=>{
      const step=await load(),fact=inspectParticipant(step,participant.peer);
      if(!fact?.finished)return {...step,peerFact:fact,complete:false};
      const pmCurrent=inspectParticipant(step,participant.pm);
      const p=verifyJob(pmCurrent.job,pmCurrent.material,step.ctx,participant.pm,read,true);
      const other=verifyJob(fact.job,fact.material,step.ctx,participant.peer,read,true);
      const notes=step.events.notes.map(x=>x.data);
      const sent=notes.filter(x=>x.sourceRequestId===p.job.requestId&&x.targetRequestId===other.job.requestId);
      const question=sent.find(x=>x.kind==='question'),handoff=sent.find(x=>x.kind==='handoff');
      const answer=question&&notes.find(x=>x.replyTo===question.requestId&&x.kind==='answer');
      if(!question||!handoff||!answer)return {...step,complete:false};
      const done=[[question,other],[handoff,other],[answer,p]].every(([note,destination])=>{
        const rows=read(nativeTurnSql(destination.job.taskId,note.notificationTurnId));
        assert(rows.length<=1);return rows[0]?.status==='completed'&&rows[0]?.admissionState==='released';
      });
      return {...step,complete:done,pmProof:p,peerProof:other,peerFact:fact};
    },x=>x.complete,'actual direct PM question, peer answer and original material handoff with live notification receipts',560000,
    x=>x.peerFact?.native?.status==='failed'||x.peerFact?.native?.status==='unknown'||x.w.state!=='draft');
    preparations=[both.pmProof,both.peerProof];
    exchange=verifyPeerExchange(both.events,...preparations,both.ctx,read);
    save('A002-B021-actual-independent-peer-and-direct-typed-exchange',{peer:both.peerProof,exchange},'wx');
    milestone('B021-direct-actual-peer-question-answer-material-handoff',{questionId:exchange.question.requestId,
      answerId:exchange.answer.requestId,handoffId:exchange.handoff.requestId,peerTask:both.peerProof.job.taskId});
    await showPreparationCard(participant.peer,both.peerProof,async()=>focusWork(w1),'09-peer-before-summary');
  }
  let currentWork=await current();
  if(currentWork.requirement.id===w1.requirement.id){
    await focusWork(w1);
    const summaryReply=await send({scope,kind:'reply',text:summarize,workId:w1.id,name:'W1-original-manager-may-summarize-only',requireText:false});
    assert.deepEqual([summaryReply.taskId,summaryReply.recipient.id,summaryReply.workId],[m1.taskId,manager.id,w1.id]);
    save('A002-B021-original-manager-summary-user-signal',await exactTurn(summaryReply,false),'wx');
  }
  const joined=await until(async()=>{
    const s=await load();
    return {...s,summary:s.events.summaries.find(row=>row.cause===s.w.requirement.id)||null};
  },s=>!!s.summary&&s.w.requirement.id!==w1.requirement.id&&s.views.filter(v=>v.summaryRevisions.includes(s.w.requirement.id)).length===preparations.length,
  'actual L persists one current pending-confirmation revision containing all original material refs',150000);
  currentWork=joined.w;
  const applicable=preparations.map(p=>({...p,view:joined.views.find(v=>v.requestId===p.job.requestId)}));
  const summary=verifySummary(joined.summary,currentWork,w1,applicable,joined.ctx,read);
  await focusWork(currentWork);
  await text(requirement,'需求确认稿 · V'+currentWork.requirement.number);
  await text(requirement,'实际验收条件');
  await text(requirement,w1.requirement.attachments[0].name);
  assert((await obs(pieces.text,requirement)).includes(currentWork.requirement.digest.slice(0,14)));
  assert(await obs(selector=>[...document.querySelectorAll(selector+' button')].some(x=>x.innerText.trim()==='确认此需求版本'&&!x.disabled),requirement));
  for(const [i,p] of applicable.entries())
    await showPreparationCard(i===0?participant.pm:participant.peer,p,async()=>focusWork(currentWork),'10-updated-confirmation-participant-'+i);
  await tab('计划','团队工作四页签');
  const plan=await inspect('botPlans.current',{projectId:p1.projectId,teamId:p1.teamId,workId:w1.id});
  assert.equal(plan.sealed,null);
  assert.equal(plan.candidate,null);
  const hidden=[...noResearchBase,...applicable.map(p=>p.job.taskId)];
  const noResearch=await expectNoResearch(p1,hidden);
  save('A002-B021-actual-lead-summary-with-original-materials-and-still-no-research',
    {work:currentWork,originalRevision:w1.requirement.id,summary,exchange,participantSessions:applicable.map(x=>x.original),
      mode:usePeer?'direct-peer':'PM-only',noResearch},'wx');
  await shot('11-visible-unconfirmed-L-summary-and-current-files');
  return {work:currentWork,hidden,peerComplete:!!exchange};
}

async function showPreparationCard(member,proof,back,label){
  assert(member);
  const template=member.template==='requirements'?'需求建议稿':'原型建议稿';
  const title=member.name+' · '+template;
  const section=requirement+' details.wy-bot-card';
  const current=await obs((selector,title)=>[...document.querySelectorAll(selector)].find(n=>n.querySelector(':scope > summary')?.innerText.trim()===title)?.open??false,section,title);
  if(!current)await click({selector:section+' > summary',text:title});
  await text(requirement,'原件摘要 '+proof.material.content.digest.slice(0,14));
  await shot(label+'-material');
  await click({selector:section+' button',text:'查看准备会话',ancestor:'details',ancestorChild:':scope > summary',ancestorChildText:title});
  await until(()=>obs(()=>!!document.querySelector('.agent-task-view')),Boolean,'actual selected private preparation conversation');
  const task=await inspect('agentTasks.snapshot',proof.job.taskId);
  assert.equal(task.cwd,proof.directory.path);
  assert(task.turns.some(t=>[t.turn_id,t.run_id,t.native_turn_id,t.status].join('/')===
    [proof.original.turn,proof.original.run,proof.original.nativeTurn,'completed'].join('/')));
  await shot(label+'-original-private-session');
  await back();
}

try{
  await launch();
  await qualifyInCurrentApp();
  const {p1,p2Control,manager,pm,peer}=await prepareTeams();
  await observeProjectFiles({p1:{id:p1.projectId,root:p1.path,lane:'P1'},p2:{id:p2Control.projectId,root:p2Control.path,lane:'P2'},
    click,inspect,obs,until,shot,save});
  await enterGroup(p1);
  const scope={projectId:p1.projectId,teamId:p1.teamId,groupId:p1.groupId};
  const origin={kind:'group',groupId:p1.groupId};
  const list=()=>inspect('botWorks.list',{projectId:p1.projectId,teamId:p1.teamId});
  const lookup=workId=>({projectId:p1.projectId,teamId:p1.teamId,workId,origin});
  const get=workId=>inspect('botWorks.get',lookup(workId));
  assert.deepEqual(await list(),[]);
  const qb=await send({scope,kind:'question',text:question,name:'Q-original-manager-answer'});
  assertMessageOwner(qb,manager,{kind:'question',text:question});
  assert(qb.reply.text.includes('青灯七'));
  const qTurn=await exactTurn(qb);
  assert.deepEqual(await list(),[]);
  const before=await expectNoResearch(p1,[qb.taskId]);
  save('B020-ordinary-question-no-Work-Run',{reply:qTurn,noResearch:before},'wx');
  milestone('official-manager-original-ordinary-Q-complete',{...qTurn,workId:null});
  await text(messages,'研发经理 · 原会话回复预览');
  await shot('01-official-manager-only-normal-question');

  const attach=readAttachment();
  const m1=await send({scope,kind:'goal',text:first.text,name:'W1-original-goal',attachment:attach});
  const w1=await get(m1.workId);
  assertMessageOwner(m1,manager,{kind:'goal',text:first.text,workId:w1.id});
  assert.equal(await obs(s=>!!document.querySelector(s),draftPanel),false);
  await text(group+' .wy-bot-work-detail h2',first.title);
  const t1=await exactTurn(m1);
  assert(/已读|保留|期限|多久|留存/.test(m1.reply.text),'Original manager clarifies the pending business retention boundary.');
  save('A002-B021-original-manager-first-clarification-before-specialists',{workId:w1.id,original:t1,
    reason:'当前未决业务规则为已读记录保留期',actualReply:m1.reply.text},'wx');
  assert.deepEqual(await list().then(rows=>rows.map(row=>row.id)),[w1.id]);
  await expectNoResearch(p1,[qb.taskId,m1.taskId]);
  milestone('official-manager-distinct-W1-auto-focused',t1);
  await shot('02-auto-focused-W1');

  const m2=await send({scope,kind:'goal',text:second.text,name:'W2-original-goal'});
  const w2=await get(m2.workId);
  const t2=await exactTurn(m2);
  await text(group+' .wy-bot-work-detail h2',second.title);
  assert.equal(await obs(s=>!!document.querySelector(s),draftPanel),false);
  assertIndependentWorkRecords({qb,w1,w2,m1,m2,manager,groupId:p1.groupId,directoryId:p1.directoryId,attach});
  assert.equal(new Set([qTurn.nativeTurnId,t1.nativeTurnId,t2.nativeTurnId]).size,3);
  await shot('03-auto-focused-W2');
  await focusWork(w1);await text(messages,first.title);await shot('04-switch-to-original-W1');
  await focusWork(w2);await text(messages,second.title);await shot('05-switch-to-original-W2');
  await button('全部消息',workList+' button');
  await text(messages,'长期群全部消息');
  const all=await inspect('botGroup.list',scope);
  assert.deepEqual(all.items.map(item=>item.id),[qb.id,m1.id,m2.id]);
  sameSet((await list()).map(row=>row.id),[w1.id,w2.id]);
  const noResearch=await expectNoResearch(p1,[qb.taskId,m1.taskId,m2.taskId]);
  assert.deepEqual(await inspect('botWorks.list',{projectId:p2Control.projectId,teamId:p2Control.teamId}),[]);
  save('B020-actual-official-Q-two-goals-focus-zero-formal-runs',{workIds:[w1.id,w2.id],groupId:p1.groupId,
    exact:[qTurn,t1,t2],allOriginalMessageIds:all.items.map(item=>item.id),noResearch},'wx');
  milestone('B020-official-group-actual-Q-W1-W2-and-zero-ordinary-sidebar-rows',noResearch);

  const originalHidden=[qb.taskId,m1.taskId,m2.taskId];
  let completed,preparationError;
  try{
    completed=await preparedStage({p1,manager,pm,peer,w1,m1,scope,lookup,current:()=>get(w1.id),noResearchBase:originalHidden});
  }catch(error){
    preparationError=String(error.message);
    const checkpoint=await inspect('botWorks.preparationMaterials',lookup(w1.id)).catch(()=>[]);
    const events=await guard().then(()=>rowsToEvents(dbRead(workEventsSql(w1.id)))).catch(()=>null);
    save('A002-B021-real-specialist-partial-boundary',{error:preparationError,checkpoint,events},'wx');
    if(app&&owner&&target)try{await shot('same-work-preparation-stopped-before-complete');}catch{}
  }
  const w1BeforeCancel=await get(w1.id);
  assert.deepEqual([w1BeforeCancel.state,w1BeforeCancel.confirmation,w1BeforeCancel.run],['draft',null,null]);
  await focusWork(w2);
  const originalW2=await get(w2.id);
  await cancelDraft(lookup(w2.id),originalW2);
  const canceled=await until(()=>get(w2.id),row=>row.state==='cancelled','original W2 canceled and retained');
  assert.deepEqual([canceled.requirement.id,canceled.requirement.digest,canceled.run],
    [w2.requirement.id,w2.requirement.digest,null]);
  await focusWork(w1);
  const retained=await get(w1.id);
  assert.deepEqual([retained.requirement.id,retained.requirement.digest,retained.state,retained.run],[
    w1BeforeCancel.requirement.id,w1BeforeCancel.requirement.digest,'draft',null]);
  await guard();
  const assigned=rowsToEvents(dbRead(workEventsSql(w1.id))).jobs.map(r=>r.data.taskId);
  const final=await expectNoResearch(p1,[...originalHidden,...new Set(assigned)]);
  save('A002-actual-W2-cancel-original-W1-preserved',{w1:retained.id,w2:canceled.id,final},'wx');
  milestone('A002-draft-retention-and-independent-W2-cancellation-observed',final);
  result.specialist={completed:!!completed,actualDirectPeer:completed?.peerComplete??false,preparationError:preparationError??null};
  result.outcome=completed?.peerComplete?'B020 and original A002/B021 direct preparation path observed; original fixture coverage must be reconciled.':
    'B020 and independent W2 cancellation observed; original qualification, PM or peer evidence is recorded separately.';
  if(preparationError)process.exitCode=1;
}catch(error){
 result.error={message:error.message,stack:error.stack};
 result.outcome='Preserved exact last real observation. No replacement requests were issued.';
 if(app&&owner&&target)try{await shot('original-stopped-view');}catch(e){result.failureScreenshotError=String(e);}
 process.exitCode=1;
}finally{
 try{await closeOwner([]);}catch(error){result.cleanupError=String(error);process.exitCode=1;}
 result.finishedAt=new Date().toISOString();keep();
}
