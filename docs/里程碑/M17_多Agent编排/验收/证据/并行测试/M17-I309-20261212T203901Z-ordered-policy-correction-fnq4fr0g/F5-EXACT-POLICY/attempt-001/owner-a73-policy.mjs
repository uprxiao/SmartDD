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

import {root,oldRoot,runtime,userData,database as dbFile,own,checkRetained,samePreparedWork,qualificationSql,probeExpected,publicProbe,sqlId,planRowsSql,launchRowsSql,noChildrenSql,noChildren} from './retained.mjs';
import {stopOnIntegratedPolicy} from '/private/tmp/willyou-ordered-plan-accepted-v7.0nhmstk7/observe-policy.mjs';
import {expectedPolicy,oldPolicy,invalidPolicies,projectPolicyOnly,assertOnlyPolicyCorrection,assertStrictPlan,assertCorrectedHistory,frozenScope} from './policy-contract.mjs';
import {maxWorkMs,activitySql,waitForActivity,noteHash} from '/private/tmp/willyou-ordered-cold-inspect.a54h_zpe/continuation.mjs';
import {reviewContract,requireRepairOnly} from '/private/tmp/willyou-ordered-cold-inspect.a54h_zpe/plan-contract.mjs';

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
const buttons={work:group+' .wy-bot-work-list button strong',reply:messages+' button',field:messages+' textarea[aria-label="给团队发消息"]',send:messages+' button[aria-label="发送给团队"]'};
const checkNativePlan=frozenScope(packageRound);
if(phase==='--offline'){
 const dynamic=[expression(locate,{selector:buttons.work,text:'M17-A021 两位作者依赖同一路径'}),
   expression(locate,{selector:buttons.reply,text:'回复当前工作'}),expression(locate,{selector:buttons.field}),expression(locate,{selector:buttons.send,text:'发送给团队'}),
   expression(locate,{selector:planPane+' button',text:'运行启动预检'}),expression(locate,{selector:planPane+' button',text:'确认启动'}),
   expression(pieces.app,'target'),expression(pieces.active,'input'),expression(pieces.options,'select','工作类型'),
   expression(pieces.text,planPane),expression(pieces.quit,{pid:1,exe:'/offline/app',userData:'/offline/data',target:'offline',url:'file:///offline'})];
 for(const code of dynamic)new Function('return '+code);
 for(const path of [oldRoot,projectPath,runtime,dbFile,packageRound,root+'/../'+oldRoot.split('/').at(-1)])assert.throws(()=>own(path));
 assert.doesNotThrow(()=>own(join(root,'evidence')));
 const actualContract=reviewContract(retained.actualPlan,{work:retained.work,members:retained.config.members});
 assert.deepEqual(actualContract.missing,[]);
 requireRepairOnly(retained.actualPlan,retained.previousPlan);
 const wrongPolicies=invalidPolicies(retained.actualPlan);
 assert.deepEqual(wrongPolicies.map(value=>[value.node,value.policyRef]),[['review-first',oldPolicy],['review-second',oldPolicy]]);
 assert.throws(()=>checkNativePlan(retained.actualPlan),/必要软件复核须由独立成员在受准私有范围读取当前 Git 候选/);
 const corrected=projectPolicyOnly(retained.actualPlan,retained.priorPlan.id,'Offline policy identifier correction control');
 assertOnlyPolicyCorrection(corrected,retained.actualPlan,retained.priorPlan.id);
 const correctedContract=assertStrictPlan(corrected,{work:retained.work,members:retained.config.members});
 assert.equal(checkNativePlan(corrected).length,0);
 for(const id of ['review-first','review-second']){
  const one=structuredClone(corrected);one.entries.find(t=>t.id===id).access.policyRef=oldPolicy;
  assert.throws(()=>checkNativePlan(one),/必要软件复核须由独立成员在受准私有范围读取当前 Git 候选/);
 }
 const report={build,actualContract,wrongPolicies,correctedContract,frozenRuntimeScopeNegativeAndPositive:true,realRejectedPrepare:retained.oldLaunch,
  retainedBusinessRows:retained.history.length,actualPreAuthNegatives:retained.observedRed,originalDatabaseHash:retained.dbSha256,originalActor:retained.actor.id,sourceTask:retained.actor.task_id,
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

const result={caseId:'M17-A021',linkedCase:'M17-A037',scope:'IES308 exact original Work, one policy identifier correction, preflight and acceptance only for preserved V8',formalComplete:false,originalClosedWitness:retained,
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
  assert.notEqual(owner.startedAt,retained.closedBorn);
  assert.equal(realpathSync(dbFile),dbFile);
  dataIdentity=identity(dbFile);
  assert.deepEqual(dataIdentity,retained.oldDataIdentity);
  assert.equal(owner.state,'running');assert.equal(owner.pid,app.processId);
  target=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
  const exact=await app.mainEvaluate(expression(pieces.app,target),{label:'i309-current-pack-owner',synchronous:true});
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
    assert.equal(await app.mainEvaluate(expression(pieces.quit,expected),{label:'i309-quit-only-bound-instance',synchronous:true,timeoutMs:2100}),true);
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
async function readOnlyBeforeReply(scope,get){
  assert.equal((await get()).run,null);
  assert.deepEqual(dbRead(noChildrenSql(scope.workId)),[noChildren]);
}
function keepOldRejection(rows){
  const actual=rows.filter(row=>row.prepareId===retained.oldLaunch.id);
  assert.equal(actual.length,1);
  const old=actual[0],witness=retained.oldLaunch;
  assert.deepEqual([old.clientRequestId,old.state,old.receipt.id,old.receipt.reason,old.receipt.settledAt,old.receipt.workRunId,old.run],
   [witness.client_request_id,'rejected',witness.receipt_id,witness.reject_reason,witness.settled_at,null,null]);
  assert.deepEqual(old.plan,{id:retained.priorPlan.id,digest:retained.priorPlan.plan_digest});
  assert.deepEqual(old.checks,retained.oldLaunchChecks);
  return old;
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
  const history=()=>inspect('botWorks.launchHistory',scope);
  const baselineHistory=await history();assert.equal(baselineHistory.length,1);keepOldRejection(baselineHistory);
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
  await shot('same-existing-confirmed-work-v7-rejection-visible');
  assert.deepEqual(dbRead(planRowsSql(workId)),retained.history);
  const priorView=await current();
  assert.deepEqual([priorView.candidate?.id,priorView.candidate?.digest,priorView.candidate?.state,priorView.latest?.id,priorView.sealed],
    [retained.priorPlan.id,retained.priorPlan.plan_digest,'validated',retained.priorPlan.id,null]);
  assert.deepEqual(priorView.candidate.document,retained.actualPlan);
  const witness=invalidPolicies(priorView.candidate.document);
  assert.deepEqual(witness.map(value=>[value.node,value.policyRef]),[['review-first',oldPolicy],['review-second',oldPolicy]]);
  assert.throws(()=>checkNativePlan(priorView.candidate.document),/必要软件复核须由独立成员在受准私有范围读取当前 Git 候选/);
  await readOnlyBeforeReply(scope,get);
  const groupScope={projectId,teamId,groupId,workId};
  const note=`请在当前已确认 Work 的原计划 ${retained.priorPlan.id} 基础上提交一次最小修订。本次启动预检真实拒绝仅定位到 review-first 和 review-second 两个审核节点使用未登记的 policyRef ${oldPolicy}。请只将这两个节点 access.policyRef 的值精确改为 ${expectedPolicy}。沿用原完整 V7，保留所有任务、成员、业务文字、实施权限、依赖、输入输出、独审维度、验证和交付引用；仅按正式修订契约设置 baseRevisionId 为以上 V7 ID 和填写本次修订理由。提交一份结构化修订后结束当前回合，等待用户重新运行预检。`;
  const receipt=async()=>(await inspect('botGroup.list',groupScope)).items.find(item=>item.kind==='reply'&&item.text===note);
  assert.equal(await receipt(),undefined);
  await button('回复当前工作',buttons.reply);
  await click({selector:buttons.field});
  assert.equal(await obs(pieces.active,buttons.field),'');
  await input('insertText',{text:note});
  assert.equal(await obs(pieces.active,buttons.field),note);
  save('exact-policy-correction-before-single-reply',{...fixed,priorPlanId:retained.priorPlan.id,rejectedPrepareId:retained.oldLaunch.id,
    receiptId:retained.oldLaunch.receipt_id,noteSha256:noteHash(note),witness},'wx');
  await click({selector:buttons.send,text:'发送给团队'});
  const reply=await until(receipt,row=>row?.workId===workId&&uuid.test(row?.requestId)&&uuid.test(row?.turnId),
    'original Work single exact policy correction reply',30000,row=>['unknown','blocked'].includes(row?.state));
  assert.equal(reply.recipient.id,retained.actor.instance_id);
  assert(!retained.history.some(row=>row.source_turn_id===reply.turnId));
  save('exact-policy-correction-issued',{workId,requestId:reply.requestId,turnId:reply.turnId,recipientId:reply.recipient.id},'wx');
  let observedLatest=null,samples=0;
  const settled=await waitForActivity({deadline:Date.now()+maxWorkMs,label:'original same Task policy revision V8',done:Boolean,
    signal:async()=>{await guard();return dbRead(activitySql(workId,retained.actor.task_id));},
    record:sample=>save('scoped-policy-progress-'+String(++samples).padStart(4,'0'),sample,'wx'),
    read:async()=>{
      const from=await planning();assert.equal(from.taskId,retained.actor.task_id);
      const rows=dbRead(planRowsSql(workId));
      const candidate=assertCorrectedHistory(rows,retained.history,retained.work,retained.actor,reply.turnId);
      if(candidate&&observedLatest!==candidate.id){save('exact-policy-observed-plan-'+candidate.id,candidate,'wx');observedLatest=candidate.id;}
      const terms=dbRead('SELECT turn_id,task_id,run_id,status,source_kind,native_turn_id FROM agent_turns WHERE turn_id='+sqlId(reply.turnId));
      const admissions=dbRead('SELECT state,member_id,task_id,turn_id FROM bot_admissions WHERE work_id='+sqlId(workId)+' AND turn_id='+sqlId(reply.turnId));
      assert(terms.length<=1&&admissions.length<=1);
      const turn=terms[0],admission=admissions[0];
      if(!['completed','failed','cancelled','interrupted'].includes(turn?.status)||admission?.state!=='released')return null;
      assert.deepEqual([turn.task_id,turn.turn_id,turn.source_kind,admission.member_id,admission.task_id,admission.turn_id],
        [retained.actor.task_id,reply.turnId,'user',retained.actor.instance_id,retained.actor.task_id,reply.turnId]);
      save('exact-policy-original-turn-settled',{turn,admission},'wx');
      assert.equal(turn.status,'completed');assert.match(turn.native_turn_id,uuid);
      assert(candidate&&candidate.state==='validated','V8 was not a validated correction; preserve the original reply and the actual plan outcome');
      assert.equal(candidate.source_run_id,turn.run_id);
      return {candidate,rows,turn,admission};
    }});
  const proposed=await current();
  assert.deepEqual([proposed.candidate?.id,proposed.candidate?.digest,proposed.candidate?.state,proposed.latest?.id,proposed.sealed],
    [settled.candidate.id,settled.candidate.plan_digest,'validated',settled.candidate.id,null]);
  assert.deepEqual(proposed.candidate.diagnostics,[]);
  assertOnlyPolicyCorrection(proposed.candidate.document,retained.actualPlan,retained.priorPlan.id);
  const actualContract=assertStrictPlan(proposed.candidate.document,{work:retained.work,members:config.members});
  assert.equal(checkNativePlan(proposed.candidate.document).length,0);
  assert.equal((await get()).confirmation.revisionId,confirmed.requirement.id);
  const expectNoChild=async()=>{await readOnlyBeforeReply(scope,get);assert.deepEqual(dbRead(planRowsSql(workId)),settled.rows);return noChildren;};
  await expectNoChild();
  assert.deepEqual(dbRead(launchRowsSql(workId)),[retained.oldLaunch]);
  const stillOld=await history();assert.equal(stillOld.length,1);keepOldRejection(stillOld);
  save('actual-v8-before-preflight',{workId,confirmedRevision:confirmed.requirement.id,plan:proposed.candidate.document,candidate:settled.candidate,actualContract,
    preservedOrdinals:settled.rows.map(row=>[row.ordinal,row.id,row.state]),rejectedOriginalPrepare:retained.oldLaunch},'wx');
 save('exact-ordered-work-preflight-before-input',{workId,planId:proposed.candidate.id,digest:proposed.candidate.digest},'wx');
 await button('运行启动预检',planPane+' button');
 const prepared=await until(async()=>{
   const rows=await history();keepOldRejection(rows);assert(rows.length<=2);
   return rows.find(row=>row.plan.id===proposed.candidate.id);
 },Boolean,'actual A021 software preparation for corrected V8 only',90000);
 assert.notEqual(prepared.prepareId,retained.oldLaunch.id);
 assert.notEqual(prepared.clientRequestId,retained.oldLaunch.client_request_id);
 milestone('actual-software-preflight',{state:prepared.state,checks:prepared.checks,receipt:prepared.receipt,recipeDigest:draftFixture.recipeDigest});
 assert.equal(prepared.state,'prepared',prepared.checks.filter(c=>c.state==='blocked').map(c=>c.actual).join(' / '));
 assert.deepEqual(prepared.plan,{id:proposed.candidate.id,digest:proposed.candidate.digest});
 assert.equal(prepared.requirementRevisionId,confirmed.requirement.id);
 assert.equal(prepared.workId,workId);
 assert(prepared.checks.every(check=>['verified','not-required'].includes(check.state)));
 assert.match(prepared.checks.find(check=>check.key==='authorization').actual,/绑定 4 项软件验证配方/);
 assert(prepared.expiresAt>Date.now());
 const preAcceptance=await expectNoChild();
 save('exact-ordered-work-accept-before-input',{workId,prepareId:prepared.prepareId,clientRequestId:prepared.clientRequestId,preAcceptance},'wx');
 await button('确认启动',planPane+' button');
 const accepted=await until(get,w=>w.run?.id,'actual A021 accepted',45000);
 assert.deepEqual([accepted.confirmation.id,accepted.requirement.id,accepted.requirement.digest],
   [confirmed.confirmation.id,confirmed.requirement.id,confirmed.requirement.digest]);
 const acceptedHistory=await history();assert.equal(acceptedHistory.length,2);keepOldRejection(acceptedHistory);
 const originalAcceptance=acceptedHistory.find(row=>row.prepareId===prepared.prepareId);
 assert(originalAcceptance?.state==='accepted'&&originalAcceptance.receipt.workRunId===accepted.run.id&&originalAcceptance.plan.id===proposed.candidate.id);
 const runId=accepted.run.id;
 assert(uuid.test(runId)&&uuid.test(workId));
 milestone('actual-formal-a021-accepted',{workId,runId,planId:proposed.candidate.id});
 await shot('original-a021-work-accepted');
 const observeUntil=(read,done,label,timeout,reject)=>until(async()=>{
   const snapshot=await read();
   await stopOnIntegratedPolicy({snapshot,scope:{...core,workRunId:runId},inspect,save,shot,milestone});
   return snapshot;
 },done,label,timeout,reject);
 return observeA021({workId,runId,config,inspect,dbRead,guard,save,until:observeUntil,fixtureGit,fixtureTree,physicalBase,shot,milestone,get,projectPath,runtime,cli});
}

let preexistingNotifications=[];
try {
  execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',appPath],{timeout:60000});
  assert.deepEqual(checkRetained({assertProcessStopped:true}),retained);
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
