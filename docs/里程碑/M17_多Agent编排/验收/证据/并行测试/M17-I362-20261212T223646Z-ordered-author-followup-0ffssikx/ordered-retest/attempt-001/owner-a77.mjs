import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {appendFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,lstatSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {createConnection} from 'node:net';
import {dirname,join,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './geometry.mjs';
import {root,fixture,planShape,roles,roleLabels,bindFixture,rolePrompt,plannerRequirement,ownPath,offlineIds,reviewerFor} from './scenario.mjs';
import {bindA77,validateTarget} from './package-binding.mjs';
import {closeableTurns,PhaseTerminal} from './stages.mjs';
import {assertActualPlan,frozenNativeScope} from './actual-plan-contract.mjs';
import {initialLabel,confirmLabel,panelHeading,locateLaunchCard,firstPreflightCard,assertFirstPrepare,preparedConfirmationCard} from './first-launch.mjs';
import {observeA021} from './observe-stages.mjs';
import {assertOriginalPhysical} from './physical-fixture.mjs';
import {approvedCliPath,rejectUnapprovedCli} from './cli-scope.mjs';

assert.equal(dirname(realpathSync(fileURLToPath(import.meta.url))),root);
const [, , phase,pinnedManifest]=process.argv;
assert(phase==='--offline'&&process.argv.length===3||['--verify-package','--live'].includes(phase)&&process.argv.length===4,
  'Use --offline, --verify-package MANIFEST_SHA256 or --live MANIFEST_SHA256');
const {source,appPath,appExe,asar,processIdentity,payloadsMatched,manifest,build}=bindA77(phase,pinnedManifest);
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const trusted=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const evidence=ownPath(join(root,'evidence'));
const projectPath=ownPath(join(root,'formal-project'));
const group='[data-testid="bot-group"]';
const messages='[data-testid="bot-group-messages"]';
const draftPanel='[data-testid="bot-work-draft"]';
const requirement='[data-testid="bot-requirement-card"]';
const planPane=group+' .wy-bot-work-pane';
const launchCard=planPane+' .wy-bot-card';
const launchControl=(text)=>({selector:launchCard+' button',text,ancestor:'.wy-bot-card',ancestorChild:':scope > h3',ancestorChildText:panelHeading});
const library='[data-testid="bot-library"]';
const projectBots='[data-testid="project-bots"]';
const navHome='[data-testid="nav-home"]';
const readMethods=new Set(['agentSupport.status','botTeams.templates','projects.list','projects.get','agentTasks.list','agentTasks.snapshot','agentTasks.itemBody','agentTasks.historyItems','botExecution.gates','botConfig.workTypes','botConfig.templates','botTeams.list','botTeams.team',
  'agentTasks.modelCatalog','agents.list','botNativeProfile.status','botNativeProfile.authorStatus','botGroup.list','botWorks.get','botWorks.list','botWorks.planningStatus','botWorks.launchHistory','botWorks.launchReceipt',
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
const fixtureGit=(...args)=>execFileSync('/usr/bin/git',['--no-optional-locks','-C',projectPath,...args],{encoding:'utf8',timeout:4000,env:{
  PATH:'/usr/bin:/bin',HOME:join(root,'home'),TMPDIR:join(root,'tmp'),GIT_ALLOW_PROTOCOL:'',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',LC_ALL:'C',
}}).trim();


function physicalBase(){
 const originalPermissions=assertOriginalPhysical();
 const record={head:fixtureGit('rev-parse','HEAD'),tree:fixtureGit('rev-parse','HEAD^{tree}'),
   branch:fixtureGit('symbolic-ref','HEAD'),gitTop:fixtureGit('rev-parse','--show-toplevel'),
   indexDigest:sha(join(projectPath,'.git/index')),indexEntries:fixtureGit('ls-files','--stage'),
   status:fixtureGit('status','--porcelain=v1','--untracked-files=all'),
   files:Object.fromEntries(Object.keys(fixture.records).map(path=>[path,{disk:sha(join(projectPath,path)),
     index:path==='untracked-user.txt'?null:fixtureGit('rev-parse',':'+path)}]))};
 assert.deepEqual(record,{head:fixture.head,tree:fixture.tree,branch:'refs/heads/main',gitTop:projectPath,status:fixture.status,indexDigest:fixture.indexDigest,indexEntries:fixture.indexEntries,files:fixture.records});
 return {...record,originalPermissions};
}
const fixtureTree=physicalBase();
assert.equal(fixtureGit('for-each-ref','--format=%(refname)'),'refs/heads/main');
assert.equal(fixtureGit('remote'),'');
const previousRejectedArchive=[
 {source:'A73 IES295 original unordered same-path host refusal',sha256:'577b7121458d5af9a373d2184893eb422567417ae25f8e1cd9101d4b8257024d'},
 {source:'A73 IES295 original out-of-scope host refusal',sha256:'fc881c7f3137a8d5f6330545df9ff09ed3bdcdd6551aeacddf156b30f3c9f046'},
];
const draftFixture=bindFixture();
assert.equal(draftFixture.attachments.length,1);
if(phase!=='--live'){
 const expressions=[expression(locate,{selector:planPane+' button',text:'由负责人准备计划'}),
   expression(locate,launchControl(initialLabel)),expression(locate,launchControl(confirmLabel)),expression(locateLaunchCard,launchCard),
   expression(pieces.app,'target'),expression(pieces.active,'input'),expression(pieces.options,'select','工作类型'),
   expression(pieces.text,planPane),expression(pieces.quit,{pid:1,exe:'/offline/app',userData:'/offline/data',target:'offline',url:'file:///offline'})];
 for(const code of expressions)new Function('return '+code);
 for(const invalid of ['/private/tmp/willyou-f2-native-base.V6KVPYFB/project','/private/tmp/willyou-verified-release-plan.yw7hdwh0/formal-project',
  root+'/formal-project/../formal-project','/private/tmp/willyou-ordered-a75-cold.y6_621_1'])assert.throws(()=>ownPath(invalid));
 for(const invalid of ['/private/tmp/willyou-reviewed-integration-build.qb5t2j_q','/private/tmp',source,source+'/..'])
  assert.throws(()=>validateTarget(invalid));
 const cliGuard=rejectUnapprovedCli();
 const approvedPlan=assertActualPlan(planShape,{current_revision_id:offlineIds.revision,requirement_digest:offlineIds.requirementDigest},
  Object.fromEntries(roles.map(role=>[role,{id:offlineIds[role]}])));
 frozenNativeScope(planShape,source);
 const offline={build,source,payloadsMatched,cliGuard,actualAppStarted:false,listenerOpened:false,loginRootAccessed:false,providerCalls:0,
  openedAppDb:false,generatedExpressions:expressions.length,fixtureTree,approvedPlan};
 save('coordinator-'+phase.slice(2),offline);console.log(JSON.stringify(offline));process.exit(0);
}
assert(!readdirSync(root).some(name=>name.startsWith('runtime.')),'A77 fresh isolated Work uses this root once');
assert(!existsSync(join(evidence,'empty-owned-runtime.json')));
execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',appPath],{stdio:'pipe',timeout:30000});
const home=approvedCliPath();
for(const path of [home,join(home,'codex-state')]){
 assert.equal(realpathSync(path),path);
 const stat=lstatSync(path);
 assert(stat.isDirectory()&&stat.uid===process.getuid()&&(stat.mode&0o077)===0);
}
const runtime=ownPath(mkdtempSync(join(root,'runtime.')));
const userData=join(runtime,'userData'),tmp=join(runtime,'tmp'),cache=join(runtime,'cache'),dbFile=join(userData,'smartdd.db'),cli=home;
mkdirSync(userData,{mode:0o700});mkdirSync(tmp,{mode:0o700});mkdirSync(cache,{mode:0o700});
save('empty-owned-runtime',{runtime,build,preexistingDatabaseCopied:false},'wx');
let qualification,model;
const permittedEnvironment=new Set(['PATH','HOME','TMPDIR','LANG','LC_ALL','LC_CTYPE','TZ','TERM','COLORTERM',
 'HTTP_PROXY','HTTPS_PROXY','ALL_PROXY','NO_PROXY','http_proxy','https_proxy','all_proxy','no_proxy','__CF_USER_TEXT_ENCODING']);
for(const key of Object.keys(process.env))if(!permittedEnvironment.has(key))delete process.env[key];
delete process.env.__CF_USER_TEXT_ENCODING;
process.env.HOME=home;
process.env.TMPDIR=tmp;
const {openElectron,pause}=await import(pathToFileURL(join(source,'scripts/lib/electron-harness.mjs')).href);
const identity=p=>{const stat=statSync(p);return {device:stat.dev,inode:stat.ino};};
let dataIdentity;
const nativeIdentity=pid=>JSON.parse(execFileSync(processIdentity,[String(pid)],{encoding:'utf8',timeout:4000}));

const result={caseId:'M17-A021',scope:'Original A021 physical same-path two authors, required current independent integration reviews; A73 negative controls retained; A037 dirty worktree only',formalComplete:false,
 build,runtime,phase,fixtureTree,stage:'starting',inputs:[],steps:[],screens:[],startedAt:new Date().toISOString()};
const resultName='owned-app-result';
save(resultName,result,'wx');
let app, owner, target, switchPort, backgroundFocus=false;
const keep=()=>save(resultName,result);
function milestone(name,data){result.stage=name;result.steps.push({name,data});keep();console.log(name);}
function guardDatabase(){
  assert(app&&owner&&target&&dataIdentity);
  assert.equal(app.processId,owner.pid);
  assert.deepEqual(nativeIdentity(owner.pid),owner);
  assert.equal(ownPath(dbFile),dbFile);
  assert.deepEqual(identity(dbFile),dataIdentity);
}
async function guard(){
  guardDatabase();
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
    await pause(label.startsWith('accepted ')||label.includes('same Work both approved')?750:120);
  }
  throw Error(label+' timed out; preserving original key without resending.');
}
async function text(selector,part){return until(()=>obs(pieces.text,selector),value=>value.includes(part),'text '+part);}
async function shot(name){
  await guard();
  const path=join(evidence,name+'.png');await app.screenshot(path);
  result.screens.push({path,sha256:sha(path)});keep();
}
async function click(spec,timeout){
  const first=await until(async()=>{
    const p=await obs(locate,spec);
    if(!p.clickable&&p.scroll)await input('dispatchMouseEvent',{type:'mouseWheel',x:p.scroll.x,y:p.scroll.y,deltaX:0,deltaY:p.scroll.delta});
    if(p.hover)await input('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
    return p;
  },p=>p.clickable,'visible exact control '+JSON.stringify(spec),timeout);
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
   name:'M17 A021 ordered scope 单实例正式隔离资格',toolId:tool.id,source:'login',models:[],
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
  const exact=await app.mainEvaluate(expression(pieces.app,target),{label:'i362-current-pack-owner',synchronous:true});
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
    const queue=await until(async()=>{
      await guard();
      const turns=dbRead("SELECT t.task_id,t.turn_id,t.status,t.source_kind,t.run_id,t.native_turn_id,t.started_at,t.ended_at,r.ended_at AS run_ended_at FROM agent_turns t LEFT JOIN capability_runs r ON r.run_id=t.run_id AND r.task_id=t.task_id WHERE t.status IN ('accepted','dispatching','started','unknown')");
      const active=dbRead("SELECT run_id,task_id,state,pid FROM capability_runs WHERE ended_at IS NULL");
      const queued=dbRead("SELECT turn_id,state,attempt_id FROM bot_admissions WHERE state IN ('queued','claimed','unknown')");
      return {turns,active,queued};
    },rows=>closeableTurns(rows,allowedQueued,result.phaseTerminal), 'exact owned native turns and business queues drained',24000);
    result.preQuitOriginalQueues=queue;keep();
  }catch(error){
    result.cleanup='Cannot prove exact allowed queue; preserve owned App for coordinator repro.';result.cleanupReason=String(error);keep();return;
  }
  await guard();
  const busy=(await inspect('agentTasks.list')).filter(item=>['working','waiting'].includes(item.status));
  const provenDrainedUnknown=result.phaseTerminal?.classification==='original-attempt-unknown'&&result.phaseTerminal.taskId;
  if(busy.some(row=>row.status!=='waiting'||row.taskId!==provenDrainedUnknown)){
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
    assert.equal(await app.mainEvaluate(expression(pieces.quit,expected),{label:'i362-quit-only-bound-instance',synchronous:true,timeoutMs:2100}),true);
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


const projectName='I362 真实有序同路径';
const teamTitle='M17-A021 有序同路径双作者与集成独审';
const projectDir=projectPath;
const ids=values=>values.map(x=>x.id);
async function configureTeam(){
 const findProject=async()=>(await inspect('projects.list',{includeArchived:false})).find(p=>p.name===projectName);
 let project=await findProject();
 assert.equal(project,undefined,'The I362 project already exists; use a same-Work continuation');
 {
   await click({selector:navHome});
   await click({selector:'[data-testid="sidebar-new-project"]'});
   await button('新建项目','[role="menuitem"]');
   await fill({selector:'#project-name'},projectName);
   await fill({selector:'#project-dir'},projectDir);
   await button('创建','[role="dialog"] button');
   project=await until(findProject,Boolean,'fresh project');
 }
 const projectId=project.id;
 assert.deepEqual(await inspect('botTeams.list',{projectId,includeArchived:false}),[]);
 const {id:directoryId}=(await inspect('projects.get',projectId)).dirs.find(dir=>dir.path===projectDir);
 assert(uuid.test(projectId)&&uuid.test(directoryId));
 await openProject(projectId);
 await text('main','创建项目数字员工团队');
 const modelProof=await inspect('botNativeProfile.authorStatus',model);
 assert.equal(modelProof.state,'verified',modelProof.detail);
 assert.equal(modelProof.proofDigest,qualification.writer.proofDigest);
 assert.equal(modelProof.requestId,qualification.writer.requestId);
 await guard();
 const workType=(await inspect('botConfig.workTypes')).find(t=>t.name==='功能开发');
 assert(workType);
 const makeSlot=async roleKey=>{
   await guard();
   const template=await app.invoke('botConfig.createTemplate',{config:{
     name:roleLabels[roleKey],description:'只使用本轮合成项目及其批准的验收配方',
     avatar:{kind:'initials',color:'#277f86'},workTypeIds:[workType.id],roleKeys:[roleKey],model,skills:[],
     soul:rolePrompt(roleKey),
     scope:'只处理当前外部任务的已授权路径、验收条件和结构化成果。',sop:'先通过当前工作工具读取全部合同与交接；使用实际工具并核对原收据。没有权限或动作失败就据实反馈。'
   }});
   return {slotId:randomUUID(),templateId:template.id,templateRevisionId:template.revision.id};
 };

 const slots=[];
 for(const key of roles)slots.push(await makeSlot(key));
 const created=await app.invoke('botTeams.createTeam',{projectId,name:teamTitle,source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
 const teamId=created.id,scope={projectId,teamId};
 let team=await inspect('botTeams.team',scope);
 const byRole=()=>Object.fromEntries(team.members.map(member=>[member.revision.config.roleKeys[0],member]));
 assert.equal(new Set(team.members.map(member=>member.id)).size,roles.length);
 assert.equal(byRole().lead.id,team.leadInstanceId);
 for(const key of Object.keys(reviewerFor)){
   const member=byRole()[key];
   await guard();
   await app.invoke('botTeams.updateMember',{...scope,instanceId:member.id,expectedRevisionId:member.revision.id,
      config:member.revision.config,review:{kind:'required',reviewerInstanceId:byRole()[reviewerFor[key]].id}});
 }
 team=await inspect('botTeams.team',scope);
 assert.equal(team.ruleRevision.rules.ordinaryBugReview.kind,'default-skip');
 for(const key of Object.keys(reviewerFor))
   assert.deepEqual(byRole()[key].revision.review,{kind:'required',reviewerInstanceId:byRole()[reviewerFor[key]].id});
 await click({selector:navHome});await openProject(projectId);
 const surface=await until(async()=>{
   if((await obs(pieces.text,group+' header h1')).includes(teamTitle))return 'group';
   if((await obs(pieces.text,projectBots+' h2')).includes(teamTitle))return 'management';
   return null;
 },Boolean,'exact I362 team surface');
 if(surface==='management')await button('打开团队群',projectBots+' button');
 await text(group+' header h1',teamTitle);
 const members=Object.fromEntries(Object.entries(byRole()).map(([k,v])=>[k,{id:v.id,revision:v.revision.id}]));
 milestone('I362 fresh seven-role configuration',{projectId,teamId,groupId:team.groupId,members});
 return {projectId,teamId,directoryId,workTypeId:workType.id,team,members};
}
async function planSample(config){
 const {projectId,teamId,directoryId,workTypeId,team}=config;
 const number=1,title='M17-A021 两位作者依赖同一路径';
 const request=plannerRequirement();
 const fixtureAttachments=draftFixture;
 const look=async()=>(await inspect('botWorks.list',{projectId,teamId})).find(x=>x.requirement.title===title);
 assert.equal(await look(),undefined);
 await guard();
 const preparedFixture=await app.invoke('botWorks.createDraft',{projectId,teamId,directoryId,
   origin:{kind:'group',groupId:team.groupId},clientRequestId:randomUUID(),
   requirement:{title,markdown:request,workTypeId,acceptanceCriteria:fixture.criteria,attachments:fixtureAttachments.attachments},
 });
 const draft=await until(look,w=>w?.state==='draft','new software fixture draft');
 assert.equal(preparedFixture.id,draft.id);
 assert.equal(draft.requirement.attachments.length,1);
 assert.deepEqual(draft.requirement.acceptanceCriteria,fixture.criteria);
 assert.equal(draft.requirement.markdown,request);
 await button('管理团队',group+' header button');
 await button('打开团队群',projectBots+' button');
 await click({selector:group+' .wy-bot-work-list button strong',text:title});
 const core={projectId,teamId,workId:draft.id};
 const scope={...core,origin:{kind:'group',groupId:team.groupId}};
 const get=()=>inspect('botWorks.get',scope);
 const planning=()=>inspect('botWorks.planningStatus',scope);
 await button('确认此需求版本',requirement+' button');
 const confirmed=await until(get,w=>w?.state==='confirmed','exact frozen confirmed requirement');
 assert.equal(confirmed.confirmation.revisionId,draft.requirement.id);
 assert.equal(confirmed.run,null);
 const pre=await planning();
 milestone('sample-'+number+'-confirmed',{caseId:'M17-A021',workId:draft.id,revision:draft.requirement.id,
   requirementDigest:draft.requirement.digest,acceptanceIds:ids(fixture.criteria),readiness:pre.checks});
 assert.equal(pre.checks.find(row=>row.key==='role-and-access')?.state,'verified');
 await button('由负责人准备计划',planPane+' button');
 const current=()=>inspect('botPlans.current',core);
 const workId=draft.id;
 assert(uuid.test(workId));
 const events=()=>dbRead("SELECT id,ordinal,state,source_task_id,source_turn_id,plan_digest,diagnostics_json FROM bot_plan_revisions WHERE work_id='"+workId+"' ORDER BY ordinal");

 async function settledPlan(previous,expectedTurn,label){
  const previousTurn=previous?events()[previous-1]?.source_turn_id:null;
  return until(async()=>{
    const plans=events(),latest=plans.at(-1);
    const now=await planning();
    const observedTurn=now.originalTurn?.id;
    if(expectedTurn&&observedTurn&&uuid.test(observedTurn)&&observedTurn!==previousTurn)
      assert.equal(observedTurn,expectedTurn);
    if(plans.length<=previous||!uuid.test(latest?.source_turn_id??'')){
      const stopped=now.originalTurn;
      if(stopped&&stopped.id!==latest?.source_turn_id&&['failed','unknown','canceled','interrupted'].includes(stopped.status)){
        save('stopped-actual-lead-before-plan-'+previous,{workId,taskId:now.taskId,turn:stopped},'wx');
        throw Error('The original planning turn stopped before a plan could be saved');
      }
      return null;
    }
    const appended=plans.slice(previous);
    assert(appended.length<=6,'Observe original native candidates without unbounded revision attempts');
    for(const [i,plan] of appended.entries()){
      assert.equal(plan.ordinal,previous+i+1);
      assert.equal(plan.source_task_id,now.taskId);
      assert.equal(plan.source_turn_id,latest.source_turn_id);
    }
    if(expectedTurn)assert.equal(latest.source_turn_id,expectedTurn);
    const signal=dbRead("SELECT a.state,a.member_id,t.status,t.source_kind,t.native_turn_id FROM bot_admissions a JOIN agent_turns t ON t.turn_id=a.turn_id AND t.task_id=a.task_id WHERE a.work_id='"+workId+"' AND a.turn_id='"+latest.source_turn_id+"'");
    assert(signal.length<=1);
    if(signal[0]?.state!=='released')return null;
    assert.equal(signal[0].member_id,config.members.lead.id);
    assert.equal(signal[0].source_kind,expectedTurn?'user':'system');
    assert(signal[0].native_turn_id);
    return {latest,count:plans.length,signal:signal[0],appended};
  },Boolean,label,420000);
 }
 const expectNoChild=async()=>{
  assert.equal((await get()).run,null);
  const q=dbRead("SELECT (SELECT count(*) FROM bot_work_runs WHERE work_id='"+workId+"') AS formalRuns,(SELECT count(*) FROM bot_execution_attempts WHERE work_id='"+workId+"') AS attempts,(SELECT count(*) FROM agent_delegations) AS delegatedChildren,(SELECT count(*) FROM bot_work_events WHERE work_id='"+workId+"' AND kind='host-review-registered') AS automaticReviews");
  assert.deepEqual(q,[{formalRuns:0,attempts:0,delegatedChildren:0,automaticReviews:0}]);
  return q[0];
 };
 const yes=await settledPlan(0,null,'actual first Work planning turn produced the current complete legal plan');
 assert.equal(yes.signal.status,'completed');
 assert.equal(yes.latest.state,'validated',yes.latest.diagnostics_json);
 assert(yes.appended.slice(0,-1).every(row=>['rejected','superseded'].includes(row.state)));
 save('inherited-prior-A73-actual-negative-archives',{scope:'Earlier independently verified A73 refusals retained by I316. Current A77 uses no negative resends.',previousRejectedArchive},'wx');
 const proposed=await current();
 const observed={workId,confirmedRevision:confirmed.requirement.id,plan:proposed.candidate?.document,validation:yes};
 save('actual-ordered-plan-before-confirming',observed);
 assert.equal(proposed.candidate?.state,'validated');
 assert.equal(proposed.candidate?.id,yes.latest.id);
 assert.equal((await get()).confirmation.revisionId,confirmed.requirement.id);
 await expectNoChild();
 const actualContract=assertActualPlan(observed.plan,{current_revision_id:confirmed.requirement.id,requirement_digest:confirmed.requirement.digest},config.members);
 frozenNativeScope(observed.plan,source);
 const history=()=>inspect('botWorks.launchHistory',scope);
 assert.deepEqual(await history(),[]);
 const before=await until(()=>obs(locateLaunchCard,launchCard),firstPreflightCard,'unique new first launch control',18000);
 save('exact-ordered-work-preflight-before-input',{workId,planId:proposed.candidate.id,digest:proposed.candidate.digest,actualContract,presentPanel:before},'wx');
 await click(launchControl(initialLabel),30000);
 const prepared=await until(async()=>{
   const rows=await history();assert(rows.length<=1);return rows[0];
 },Boolean,'actual A021 software preparation',90000);
 milestone('actual-software-preflight',{state:prepared.state,checks:prepared.checks,receipt:prepared.receipt,recipeDigest:fixtureAttachments.recipeDigest});
 assert.equal(prepared.state,'prepared',prepared.checks.filter(c=>c.state==='blocked').map(c=>c.actual).join(' / '));
 assert.deepEqual(prepared.plan,{id:proposed.candidate.id,digest:proposed.candidate.digest});
 assert.equal(prepared.requirementRevisionId,confirmed.requirement.id);
 assert.equal(prepared.workId,workId);
 assert(prepared.checks.every(check=>['verified','not-required'].includes(check.state)));
 assert.match(prepared.checks.find(check=>check.key==='authorization').actual,/绑定 4 项软件验证配方/);
 assert(prepared.expiresAt>Date.now());
 assert(uuid.test(prepared.prepareId));
 const linkage=dbRead(`SELECT id,client_request_id AS key,json_extract(input_json,'$.previousRejectedReceiptId') AS previous,
   json_extract(input_json,'$.plan.id') AS plan,json_extract(input_json,'$.plan.digest') AS digest FROM bot_launch_preparations
   WHERE work_id='${workId}' AND id='${prepared.prepareId}'`);
 assert.equal(linkage.length,1);
 assertFirstPrepare(linkage[0],prepared,proposed.candidate);
 const preAcceptance=await expectNoChild();
 save('exact-ordered-work-accept-before-input',{workId,prepareId:prepared.prepareId,clientRequestId:prepared.clientRequestId,preAcceptance,linkage:linkage[0]},'wx');
 await until(()=>obs(locateLaunchCard,launchCard),panel=>preparedConfirmationCard(panel,prepared),'same original prepared configuration for confirmation',18000);
 await click(launchControl(confirmLabel),30000);
 const accepted=await until(get,w=>w.run?.id,'actual A021 accepted',45000);
 assert.deepEqual([accepted.confirmation.id,accepted.requirement.id,accepted.requirement.digest],
   [confirmed.confirmation.id,confirmed.requirement.id,confirmed.requirement.digest]);
 const acceptedHistory=await history();assert.equal(acceptedHistory.length,1);
 const originalAcceptance=acceptedHistory.find(row=>row.prepareId===prepared.prepareId);
 assert(originalAcceptance?.state==='accepted'&&originalAcceptance.receipt.workRunId===accepted.run.id&&originalAcceptance.plan.id===proposed.candidate.id);
 const runId=accepted.run.id;
 assert(uuid.test(runId)&&uuid.test(workId));
 milestone('actual-formal-a021-accepted',{workId,runId,planId:proposed.candidate.id});
 await shot('original-a021-work-accepted');
 const observation=await observeA021({workId,runId,config,inspect,dbRead,guardDatabase,save,until,fixtureGit,fixtureTree,physicalBase,shot,milestone,get,projectPath,runtime,cli});
 const delivered=await inspect('botExecution.deliveryReadiness',{...core,workRunId:runId});
 assert.equal(delivered.delivery?.state,'delivered');
 assert.equal(delivered.artifacts.length,proposed.candidate.document.delivery.length);
 assert.deepEqual(delivered.artifacts.map(row=>row.source),proposed.candidate.document.delivery);
 const versionIds={first:observation.first.id,'integrate-first':observation.iFirst.id,second:observation.second.id,'integrate-second':observation.iSecond.id};
 assert(delivered.artifacts.every(row=>row.artifact?.versionId===versionIds[row.source.node.itemId]));
 save('same-signed-work-current-deliverables',{refs:delivered.artifacts,delivery:delivered.delivery.id,workId,runId},'wx');
 return observation;
}
result.samples=[];
let preexistingNotifications=[];
try{
 await launch();
 preexistingNotifications=dbRead("SELECT turn_id,status,source_kind,run_id,native_turn_id,started_at FROM agent_turns WHERE status IN ('accepted','started','dispatching','unknown')");
 assert(preexistingNotifications.every(a=>a.status==='accepted'&&a.source_kind==='notification'&&!a.run_id&&!a.native_turn_id&&!a.started_at));
 await qualifyInCurrentApp();
 const support=await inspect('agentSupport.status');
 assert(['ready','partial'].includes(support.state)&&support.adapters.some(adapter=>adapter.agentId==='codex'&&adapter.filesReady));
 const config=await configureTeam();
 result.observation=await planSample(config);
 result.outcome='Actual records collected for independent A021 review and A037 partial review';
}catch(error){
 result.error={message:error.message,stack:error.stack};
 if(error instanceof PhaseTerminal)result.phaseTerminal=error.details;
 result.noResendAfterObservation=true;
 if(error.electronStartupProcess){
   const logs=String(error.electronStartupLogs??'');
   const patterns={mainDebugger:/Debugger listening/i,rendererDebugger:/DevTools listening/i,integrity:/integrity|asar.*hash|codesign|code.signature/i,
     moduleError:/MODULE_NOT_FOUND|Cannot find module|ERR_REQUIRE_ESM|ReferenceError|SyntaxError/i,sqlite:/SQLITE|smartdd.db|database/i,
     gpuOrDisplay:/WindowServer|display|GPU|Metal/i,crash:/Abort trap|SIGTRAP|SIGABRT|crash|FATAL/i,
     permission:/operation not permitted|permission denied|EACCES|EPERM/i,singleInstance:/single.instance|another instance/i};
   result.startupProbe={originalProcess:error.electronStartupProcess,logsBytes:Buffer.byteLength(logs),
     classifications:Object.fromEntries(Object.entries(patterns).map(([name,pattern])=>[name,pattern.test(logs)])),
     prefixedTypes:logs.split('\n').flatMap(line=>{
       const token=line.match(/(?:^|[ :])(ERR_[A-Z_]+|MODULE_NOT_FOUND|ENOENT|EBUSY|EACCES|EPERM|SQLITE_[A-Z_]+)(?:$|[: )])/);
       return token?[token[1]]:[];
     }).slice(0,20)};
   console.log(JSON.stringify({startupProbe:result.startupProbe}));
 }
 result.outcome='Incomplete original A021; preserve actual observed results';
 if(app&&owner&&target)try{await shot('progress-or-failure');}catch(e){result.failureScreenshotError=String(e);}
 process.exitCode=1;
}finally{
 try{await closeOwner(preexistingNotifications.map(row=>row.turn_id));}catch(error){result.cleanupError=String(error);process.exitCode=1;}
 if(result.cleanup?.exit)result.appExit=result.cleanup.exit;
 result.finishedAt=new Date().toISOString();keep();
}
