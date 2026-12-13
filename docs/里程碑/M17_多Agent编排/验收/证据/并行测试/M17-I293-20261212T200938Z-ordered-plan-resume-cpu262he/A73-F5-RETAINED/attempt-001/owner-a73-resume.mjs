import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {appendFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,lstatSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {createConnection} from 'node:net';
import {dirname,join,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from '/private/tmp/willyou-a73-shared-path.l6ymtr50/geometry.mjs';
import {root as originalRoot,packageRound as defaultPackage,fixture,planShape,roles,roleLabels,bindFixture,rolePrompt,plannerRequirement,ownPath,oid,invalidOutside,orderedRequest} from '/private/tmp/willyou-a73-shared-path.l6ymtr50/scenario.mjs';
import {observeA021} from '/private/tmp/willyou-a73-shared-path.l6ymtr50/observe-a021.mjs';
import {frozenGitPaths,frozenReviewerValidation} from '/private/tmp/willyou-a73-shared-path.l6ymtr50/scope.mjs';
import {assertOriginalPhysical} from '/private/tmp/willyou-a73-shared-path.l6ymtr50/physical-fixture.mjs';
import {approvedCliPath,rejectUnapprovedCli} from '/private/tmp/willyou-a73-shared-path.l6ymtr50/cli-scope.mjs';

import {root,oldRoot,runtime,userData,database as dbFile,own,checkRetained,samePreparedWork,qualificationSql,probeExpected,publicProbe,sqlId,planRowsSql,noChildrenSql,noChildren} from './retained.mjs';
import {stages,noteFor,noteHash,actualControl,maxWorkMs,activitySql,waitForActivity,collectSettled} from './continuation.mjs';

assert.equal(dirname(realpathSync(fileURLToPath(import.meta.url))),root);
const [, , phase]=process.argv;
assert(process.argv.length===3&&['--offline','--resume'].includes(phase));
const packageRound=defaultPackage;
const pinnedManifest='6fda9af724cfb6143978ce9516816419de337ffa135a63d5d0602db3f75405e0';
assert.equal(realpathSync(packageRound),packageRound);
const source=realpathSync(join(packageRound,'source'));assert.equal(source,join(packageRound,'source'));
const verificationFile=join(packageRound,'package-verification.json');
const manifest=JSON.parse(readFileSync(verificationFile));
assert.equal(createHash('sha256').update(readFileSync(verificationFile)).digest('hex'),pinnedManifest);
assert(['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'].every(key=>manifest.checks[key]==='passed'));
assert.equal(manifest.codeSignatureVerified,true);
const appPath=join(packageRound,'package/mac-arm64/WillYou.app');
assert.equal(manifest.appPath,appPath); assert.equal(manifest.branch,'feature/0.1.8'); assert(/^[a-f0-9]{40}$/.test(manifest.commit));
assert.equal(manifest.asarSha256,'4607e2466f178383c06b4db4f5ccbda9080f1b133f627256b67b8786de34ea00');
assert.equal(manifest.mainSha256,'5c1054ad6c8848e68607f3f9dabcf70dc96e5c15021f4b5f9c301d7454eee2e5');
const verified={commit:manifest.commit,appPath,asarSha256:manifest.asarSha256,native:{'native/willyou-process-identity':manifest.nativeProcessIdentitySha256}};
const appExe=realpathSync(join(verified.appPath,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(verified.appPath,'Contents/Resources/app.asar'));
const processIdentity=realpathSync(join(verified.appPath,'Contents/Resources/native/willyou-process-identity'));
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const asarDigest=verified.asarSha256;
const executableDigest=manifest.appExecutableSha256;
const trusted=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const evidence=own(join(root,'evidence'));
const projectPath=ownPath(join(originalRoot,'formal-project'));
const group='[data-testid="bot-group"]';
const messages='[data-testid="bot-group-messages"]';
const draftPanel='[data-testid="bot-work-draft"]';
const requirement='[data-testid="bot-requirement-card"]';
const planPane=group+' .wy-bot-work-pane';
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
assert([asarDigest,executableDigest,manifest.mainSha256,manifest.nativeProcessIdentitySha256].every(p=>hex.test(p)));
const build={commit:verified.commit,asarSha256:asarDigest,executableSha256:executableDigest,verificationSha256:sha(verificationFile)};
const save=(name,value,flag='w')=>writeFileSync(join(evidence,name+'.json'),JSON.stringify(value,null,2)+'\n',{mode:0o600,flag});
const sameSet=(a,b)=>assert.deepEqual([...a].sort(),[...b].sort());
assert.equal(verified.asarSha256,asarDigest);
assert.equal(sha(asar),asarDigest);
assert.equal(sha(appExe),executableDigest);
assert.equal(sha(processIdentity),verified.native['native/willyou-process-identity']);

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
const draftFixture=bindFixture();
const retained=checkRetained();
const fixed={workId:retained.work.id,projectId:retained.work.project_id,teamId:retained.work.team_id,groupId:retained.work.origin_id};
const buttons={surface:group+' header',work:group+' .wy-bot-work-list button strong',reply:messages+' button'};
if(phase==='--offline'){
 const dynamic=[expression(locate,{selector:buttons.work,text:'M17-A021 两位作者依赖同一路径'}),
   expression(locate,{selector:buttons.reply,text:'回复当前工作'}),expression(locate,{selector:messages+' textarea[aria-label="给团队发消息"]'}),
   expression(pieces.app,'target'),expression(pieces.active,'input'),expression(pieces.options,'select','工作类型'),
   expression(pieces.text,planPane),expression(pieces.quit,{pid:1,exe:'/offline/app',userData:'/offline/data',target:'offline',url:'file:///offline'})];
 for(const code of dynamic)new Function('return '+code);
 for(const path of [oldRoot,projectPath,runtime,dbFile,packageRound,root+'/../'+oldRoot.split('/').at(-1)])assert.throws(()=>own(path));
 assert.doesNotThrow(()=>own(join(root,'evidence')));
 const report={build,originalDatabaseHash:retained.dbSha256,originalActor:retained.actor.id,sourceTask:retained.actor.task_id,
  sourceTurn:retained.originalTurn.turn_id,originalPlan:retained.priorPlan.id,scope:fixed,compiledDynamicExpressions:dynamic.length,
  qualifiedReceiptSourceOnly:true,cliPathGuard:rejectUnapprovedCli(),AppStarted:false,networkOpened:false,mutated:false};
 console.log(JSON.stringify(report,null,2));process.exit(0);
}
const home=approvedCliPath(),cli=home;
for(const path of [home,join(home,'codex-state')]){
 assert.equal(realpathSync(path),path);
 const stat=lstatSync(path);
 assert(stat.isDirectory()&&stat.uid===process.getuid()&&(stat.mode&0o077)===0);
}
const tmp=own(join(root,'tmp')),cache=own(join(root,'cache'));
const model=retained.qualification.model;
assert(!existsSync(join(evidence,'owned-app-result.json')),'This continuation was already started; preserve the original input receipts');
const permittedEnvironment=new Set(['PATH','HOME','TMPDIR','LANG','LC_ALL','LC_CTYPE','TZ','TERM','COLORTERM',
 'HTTP_PROXY','HTTPS_PROXY','ALL_PROXY','NO_PROXY','http_proxy','https_proxy','all_proxy','no_proxy','__CF_USER_TEXT_ENCODING']);
for(const key of Object.keys(process.env))if(!permittedEnvironment.has(key))delete process.env[key];
process.env.HOME=home;
process.env.TMPDIR=tmp;
const {openElectron,pause}=await import(pathToFileURL(join(source,'scripts/lib/electron-harness.mjs')).href);
const identity=p=>{const stat=statSync(p);return {device:stat.dev,inode:stat.ino};};
let dataIdentity;
const nativeIdentity=pid=>JSON.parse(execFileSync(processIdentity,[String(pid)],{encoding:'utf8',timeout:4000}));

const result={caseId:'M17-A021',linkedCase:'M17-A037',scope:'IES291 original Work and same preparation Task',formalComplete:false,originalClosedWitness:retained,
 build,runtime,phase,fixtureTree,stage:'starting',inputs:[],steps:[],screens:[],startedAt:new Date().toISOString()};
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

async function launch(){
  app=await openElectron({userData,executable:appExe,cwd:source,inspectMain:true,env:{
    HOME:home,CFFIXED_USER_HOME:home,SMARTDD_CLI_HOME:cli,USERPROFILE:cli,TMPDIR:tmp,XDG_CACHE_HOME:cache,
    CODEX_HOME:join(cli,'codex-state'),ZDOTDIR:cli,PATH:'/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin',
    DISABLE_AUTOUPDATER:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',
  }});
  owner=nativeIdentity(app.processId);
  assert.notEqual(owner.pid,retained.previousPid);
  assert.equal(realpathSync(dbFile),dbFile);
  dataIdentity=identity(dbFile);
  assert.deepEqual(dataIdentity,retained.oldDataIdentity);
  assert.equal(owner.state,'running');assert.equal(owner.pid,app.processId);
  target=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
  const exact=await app.mainEvaluate(expression(pieces.app,target),{label:'i293-current-pack-owner',synchronous:true});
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
    assert.equal(await app.mainEvaluate(expression(pieces.quit,expected),{label:'i293-quit-only-bound-instance',synchronous:true,timeoutMs:2100}),true);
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


async function verifyOriginalQualification() {
  const {reader,writer}=retained.qualification;
  const read=await inspect('botNativeProfile.status',model);
  const write=await inspect('botNativeProfile.authorStatus',model);
  const flags={reader:publicProbe(reader,read),writer:publicProbe(writer,write)};
  save('current-product-role-visibility',flags,'wx');
  assert(flags.reader.sourceMatches&&flags.writer.sourceMatches,
    'Existing authorized role proofs are no longer recognized by the current packaged product; no input sent');
  for(const old of [reader,writer])
    assert.deepEqual(dbRead(qualificationSql(old.requestId)),[probeExpected(old,old.host,model)]);
  milestone('same-physical-product-recognizes-original-reader-and-writer',flags);
}
async function reopenOriginalWork() {
  const {projectId,teamId,workId,groupId}=fixed;
  const core={projectId,teamId,workId},scope={...core,origin:{kind:'group',groupId}};
  const get=()=>inspect('botWorks.get',scope);
  const planning=()=>inspect('botWorks.planningStatus',scope);
  const current=()=>inspect('botPlans.current',core);
  const configured=await inspect('botTeams.team',{projectId,teamId});
  assert.equal(configured.groupId,groupId);
  assert.equal(configured.leadInstanceId,retained.actor.instance_id);
  const config={projectId,teamId,directoryId:retained.work.directory_id,team:configured,members:retained.config.members};
  for(const [role,value] of Object.entries(config.members)) {
    const member=configured.members.find(row=>row.id===value.id);
    assert.equal(member?.revision.id,value.revision,role);
    assert.equal(member.revision.config.roleKeys[0],role);
    assert.deepEqual(member.revision.config.model,model);
  }
  for(const slot of ['first','second'])assert.deepEqual(configured.members.find(row=>row.id===config.members[slot+'-author'].id).revision.review,
    {kind:'required',reviewerInstanceId:config.members[slot+'-reviewer'].id});
  const confirmed=await get();
  assert.deepEqual([confirmed.id,confirmed.state,confirmed.confirmation.id,confirmed.confirmation.revisionId,confirmed.requirement.id,confirmed.requirement.digest,confirmed.run],
    [workId,'confirmed',retained.work.confirmation_id,retained.work.current_revision_id,retained.work.current_revision_id,retained.work.requirement_digest,null]);
  const title='M17-A021 两位作者依赖同一路径';
  assert.equal(confirmed.requirement.title,title);
  const attachment=confirmed.requirement.attachments;
  assert.equal(attachment.length,1);
  assert.equal(attachment[0].content.digest,draftFixture.recipeDigest);
  const from=await planning();
  assert.equal(from.taskId,retained.actor.task_id);
  assert.deepEqual([from.originalTurn?.id,from.originalTurn?.status],[retained.originalTurn.turn_id,'completed']);
  assert.equal(from.checks.find(row=>row.key==='role-and-access')?.state,'verified');
  assert.equal((await current()).latest.id,retained.priorPlan.id);
  assert.deepEqual(await inspect('botWorks.launchHistory',scope),[]);
  await openProject(projectId);
  const surface=await until(async()=>{
    if((await obs(pieces.text,group+' header h1')).includes(configured.name))return 'group';
    if((await obs(pieces.text,projectBots+' h2')).includes(configured.name))return 'management';
    return null;
  },Boolean,'existing project exact team page');
  if(surface==='management')await button('打开团队群',projectBots+' button');
  await text(group+' header h1',configured.name);
  await click({selector:buttons.work,text:title});
  await text(requirement,title);
  assert.equal((await get()).confirmation.id,confirmed.confirmation.id);
  milestone('same-original-confirmed-work-and-planning-task-visible',{...fixed,confirmation:confirmed.confirmation.id,task:retained.actor.task_id});
  await shot('same-existing-confirmed-work-before-new-reply');
  const groupScope={projectId,teamId,groupId,workId};
  const knownTurns=new Set([retained.originalTurn.turn_id]);
  const historyBefore=dbRead(planRowsSql(workId));
  assert.deepEqual(historyBefore,[retained.priorPlan]);
  const deadline=Date.now()+maxWorkMs;
  let activitySamples=0;
  const progress=(read,done,label)=>waitForActivity({read,done,label,deadline,signal:async()=>{
    await guard();return dbRead(activitySql(workId,retained.actor.task_id));
  },record:sample=>save('scoped-progress-'+String(++activitySamples).padStart(4,'0'),sample,'wx')});
  const expectNoChild=async()=>{
    assert.equal((await get()).run,null);
    assert.deepEqual(dbRead(noChildrenSql(workId)),[noChildren]);
    return noChildren;
  };
  async function sendReply(stage,rows) {
    const note=noteFor(stage,rows.at(-1).id,retained.work,planShape);
    const receipt=async()=>(await inspect('botGroup.list',groupScope)).items.find(item=>item.kind==='reply'&&item.text===note);
    assert.equal(await receipt(),undefined);
    assert.deepEqual(dbRead(planRowsSql(workId)),rows);
    await expectNoChild();
    await button('回复当前工作',messages+' button');
    await fill({selector:messages+' textarea[aria-label="给团队发消息"]'},note);
    save(stage+'-before-single-reply',{...fixed,parentTaskId:retained.actor.task_id,priorPlanId:rows.at(-1).id,
      confirmationId:confirmed.confirmation.id,noteSha256:noteHash(note)},'wx');
    await click({selector:messages+' button[aria-label="发送给团队"]',text:'发送给团队'});
    const actual=await until(receipt,row=>row?.workId===workId&&uuid.test(row?.requestId)&&uuid.test(row?.turnId),
      'same original Work one new '+stage+' reply',30000,row=>['unknown','blocked'].includes(row?.state));
    assert.equal(actual.recipient.id,retained.actor.instance_id);
    assert(!knownTurns.has(actual.turnId));
    knownTurns.add(actual.turnId);
    save(stage+'-actual-group-reply',{workId,requestId:actual.requestId,turnId:actual.turnId,recipient:actual.recipient.id},'wx');
    const stageResult=await collectSettled({wait:progress,prior:rows,work:retained.work,actor:retained.actor,turnId:actual.turnId,stage,
      record:part=>{
        const key=part.row?.id??part.terminal.turn_id;
        save(stage+(part.row?'-observed-plan-':'-settled-turn-')+key,part,'wx');
      },
      read:async()=>{
        const status=await planning();
        const planRows=dbRead(planRowsSql(workId));
        const turn=dbRead('SELECT turn_id,task_id,run_id,status,source_kind,native_turn_id FROM agent_turns WHERE turn_id='+sqlId(actual.turnId));
        const admission=dbRead('SELECT state,member_id,task_id,turn_id FROM bot_admissions WHERE work_id='+sqlId(workId)+' AND turn_id='+sqlId(actual.turnId));
        assert(turn.length<=1&&admission.length<=1);
        return {taskId:status.taskId,rows:planRows,turn:turn[0],admission:admission[0]};
      }});
    const after=await current();
    assert.equal(after.latest.id,stageResult.latest.id);
    if(stage!=='ordered'){
      actualControl(stage,after.latest,config.members);
      save(stage+'-confirmed-original-negative-proof',{...stageResult,noChild:await expectNoChild()},'wx');
      await shot(stage+'-current-work-plan-rejected');
    }
    return {stageResult,after};
  }
  let rows=historyBefore;
  let yes,proposed;
  for(const stage of stages){
    const step=await sendReply(stage,rows);
    rows=step.stageResult.rows;
    if(stage==='ordered'){
      yes=step.stageResult;
      proposed=step.after;
    }
  }
   const observed={workId,confirmedRevision:confirmed.requirement.id,plan:proposed.candidate?.document,validation:yes};
 save('actual-ordered-plan-before-confirming',observed);
 assert.equal(proposed.candidate?.state,'validated');
 assert.equal(proposed.candidate?.id,yes.latest.id);
 assert.equal((await get()).confirmation.revisionId,confirmed.requirement.id);
 await expectNoChild();
 const keys=observed.plan.entries.map(node=>node.id);
 sameSet(keys,planShape.entries.map(node=>node.id));
 for(const expected of planShape.entries){
   const task=observed.plan.entries.find(node=>node.id===expected.id);
   assert.equal(task.kind,'task');
   assert.equal(task.ownerInstanceId,config.members[expected.roleKey].id);
   assert.equal(task.roleKey,expected.roleKey);
   assert.deepEqual(task.methods,[]);
   assert(expected.dependsOn.every(ref=>task.dependsOn.some(actual=>actual.itemId===ref.itemId)),'Real validated plan omitted a required prerequisite');
   sameSet(task.acceptanceCriteriaIds,expected.acceptanceCriteriaIds);
   assert.equal(task.access.mode,expected.access.mode);
   assert.equal(task.access.workspace,expected.access.workspace);
   if(expected.access.mode==='write')frozenGitPaths(task.access);
   else frozenReviewerValidation(task,expected.acceptanceCriteriaIds[0]);
   assert.deepEqual(task.integration,expected.integration);
   for(const ref of expected.inputs.filter(ref=>ref.kind==='output'))
     assert(task.inputs.some(v=>v.kind==='output'&&v.source.node.itemId===ref.source.node.itemId&&v.source.outputKey===ref.source.outputKey&&v.versionPolicy==='current'&&v.artifactType===ref.artifactType));
 }
 for(const [author,reviewer] of [['first','review-first'],['second','review-second']]){
   const authorTask=observed.plan.entries.find(task=>task.id===author);
   const checks=observed.plan.checks.filter(c=>c.binding.kind==='member-review'&&c.reviewer.itemId===reviewer&&c.target.node.itemId===author);
   assert.equal(checks.length,1);
   assert.equal(checks[0].binding.authorInstanceId,authorTask.ownerInstanceId);
   assert.equal(checks[0].target.outputKey,'implementation');
   assert.equal(checks[0].documentChecks,undefined);
   sameSet(checks[0].dimensions.map(key=>({技术:'technical',业务:'business'}[key]??key)),['technical','business']);
 }
 assert.deepEqual(observed.plan.delivery,planShape.delivery);
 const history=()=>inspect('botWorks.launchHistory',scope);
 assert.deepEqual(await history(),[]);
 save('exact-ordered-work-preflight-before-input',{workId,planId:proposed.candidate.id,digest:proposed.candidate.digest},'wx');
 await button('运行启动预检',planPane+' button');
 const prepared=await until(async()=>(await history())[0],Boolean,'actual A021 software preparation',90000);
 milestone('actual-software-preflight',{state:prepared.state,checks:prepared.checks,receipt:prepared.receipt,recipeDigest:draftFixture.recipeDigest});
 assert.equal(prepared.state,'prepared',prepared.checks.filter(c=>c.state==='blocked').map(c=>c.actual).join(' / '));
 assert.deepEqual(prepared.plan,{id:proposed.candidate.id,digest:proposed.candidate.digest});
 assert.equal(prepared.requirementRevisionId,confirmed.requirement.id);
 assert.equal(prepared.workId,workId);
 assert(prepared.expiresAt>Date.now());
 const preAcceptance=await expectNoChild();
 save('exact-ordered-work-accept-before-input',{workId,prepareId:prepared.prepareId,clientRequestId:prepared.clientRequestId,preAcceptance},'wx');
 await button('确认启动',planPane+' button');
 const accepted=await until(get,w=>w.run?.id,'actual A021 accepted',45000);
 assert.deepEqual([accepted.confirmation.id,accepted.requirement.id,accepted.requirement.digest],
   [confirmed.confirmation.id,confirmed.requirement.id,confirmed.requirement.digest]);
 const runId=accepted.run.id;
 assert(uuid.test(runId)&&uuid.test(workId));
 milestone('actual-formal-a021-accepted',{workId,runId,planId:proposed.candidate.id});
 await shot('original-a021-work-accepted');
 return observeA021({workId,runId,config,inspect,dbRead,guard,save,until,fixtureGit,fixtureTree,physicalBase,shot,milestone,get,projectPath,runtime,cli});
}

let preexistingNotifications=[];
try {
  execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',appPath],{timeout:60000});
  assert.deepEqual(checkRetained(),retained);
  await launch();
  samePreparedWork(dbRead,retained);
  preexistingNotifications=dbRead("SELECT turn_id,status,source_kind,run_id,native_turn_id,started_at FROM agent_turns WHERE status IN ('accepted','started','dispatching','unknown')");
  assert(preexistingNotifications.every(a=>a.status==='accepted'&&a.source_kind==='notification'&&!a.run_id&&!a.native_turn_id&&!a.started_at));
  await verifyOriginalQualification();
  result.observation=await reopenOriginalWork();
  result.outcome='Actual original Work evidence collected for M17-A021 and shared physical M17-A037 steps';
}catch(error){
  result.error={message:String(error.message)};
  result.outcome='Incomplete original Work, retained original business and current receipt state';
  if(app&&owner&&target)try{await shot('actual-recovery-stop-state');}catch(e){result.failureScreenshotError=String(e.message);}
  process.exitCode=1;
}finally{
  try{await closeOwner(preexistingNotifications.map(row=>row.turn_id));}catch(error){result.cleanupError=String(error.message);process.exitCode=1;}
  if(result.cleanup?.exit)result.appExit=result.cleanup.exit;
  result.finishedAt=new Date().toISOString();keep();
}
