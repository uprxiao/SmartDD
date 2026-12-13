import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync, lstatSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expression, locate, stableHoverPoint, assertFinalStablePoint } from './geometry.mjs';

const root = realpathSync(dirname(process.argv[1]));
const parent = '/private/tmp/willyou-m17-full-cd4lle9o';
assert.equal(dirname(root), parent);
assert.match(root, /\/a059-[A-Za-z0-9]+$/);
assert.equal(lstatSync(root).mode & 0o077, 0);
const read = p => JSON.parse(readFileSync(p, 'utf8'));
const sha = p => createHash('sha256').update(readFileSync(p)).digest('hex');
const contract = read(join(root, 'fixture-contract.json'));
const userData = realpathSync(contract.userData);
assert.equal(userData, contract.userData);
assert.match(userData, /^\/private\/tmp\/willyou-[A-Za-z0-9.-]*(?:\/[-A-Za-z0-9.]+)*\/userData$/);
assert((lstatSync(userData).mode & 0o077)===0);
const db = realpathSync(join(userData, 'smartdd.db'));
assert.equal(sha(db),contract.seedDatabaseSha256);
const dbState = lstatSync(db, {bigint:true});
const fixedIds=['workId','workRunId','yTurnId','zTurnId','reviewAttemptId'];
for(const key of fixedIds) assert.match(contract[key], /^[0-9a-f-]{36}$/i, key);
assert.match(contract.projectId,/^[A-Za-z0-9-]{1,100}$/);
assert.match(contract.teamId,/^[0-9a-f-]{36}$/i);
assert.equal(typeof contract.workTitle,'string');
assert.equal(typeof contract.teamName,'string');

const buildRoot = realpathSync(readFileSync(join(root,'build-root'),'utf8').trim());
assert.match(buildRoot,/^\/private\/tmp\/willyou-m17-full-cd4lle9o\/a059-[A-Za-z0-9]+$/);
const packageRoot = realpathSync(join(buildRoot, 'recovery-package/mac-arm64/WillYou.app'));
const asar = realpathSync(join(packageRoot,'Contents/Resources/app.asar'));
const binary = realpathSync(join(packageRoot,'Contents/MacOS/WillYou'));
const processReader = realpathSync(join(packageRoot,'Contents/Resources/native/willyou-process-identity'));
const build = read(join(buildRoot, 'recovery-package-verification.json'));
assert.equal(sha(asar),build.asarSha256);
assert.equal(sha(binary),build.executableSha256);
assert.equal(sha(processReader),build.native['native/willyou-process-identity']);
const frozenRoot = realpathSync(join(parent,'a011-vjTiW49Z/source'));
const expectedRenderer = pathToFileURL(join(asar, 'out/renderer/index.html')).href;
const home=realpathSync(join(root,'home')),cliHome=realpathSync(join(root,'cli-home'));
const {openElectron,pause}=await import(pathToFileURL(join(frozenRoot,'scripts/lib/electron-harness.mjs')).href);

const result = {caseId:'M17-A059',commit:build.commit,asarSha256:build.asarSha256,sourcePatchSha256:build.sourcePatchSha256,
  started:new Date().toISOString(),status:'running',steps:[],appliedInputs:[],owners:[],reports:[],recoveryRecords:[]};
const resultPath=join(root,'actual-a059.json');
assert(!existsSync(resultPath));
const save=()=>writeFileSync(resultPath,JSON.stringify(result,null,2)+'\n',{mode:0o600});
const saveStep=(label,info={})=>{result.steps.push({label,at:new Date().toISOString(),...info});save();};

for(const name of Object.keys(process.env)) {
  if(!['PATH','LANG','LC_ALL','TZ'].includes(name)) delete process.env[name];
}
const localEnv={HOME:home,CFFIXED_USER_HOME:home,USERPROFILE:cliHome,SMARTDD_CLI_HOME:cliHome,TMPDIR:join(root,'tmp'),
    CODEX_HOME:join(cliHome,'.codex'),CLAUDE_CONFIG_DIR:join(cliHome,'.claude'),ZDOTDIR:cliHome,
    XDG_CONFIG_HOME:join(cliHome,'config'),XDG_DATA_HOME:join(cliHome,'data'),XDG_CACHE_HOME:join(cliHome,'cache'),
    HTTP_PROXY:'http://127.0.0.1:9',HTTPS_PROXY:'http://127.0.0.1:9',ALL_PROXY:'http://127.0.0.1:9',NO_PROXY:'127.0.0.1,localhost'};
const text=(s)=>"'"+s.replaceAll("'","''")+"'";
const sql=(q)=>{
  const raw=execFileSync('/usr/bin/sqlite3',['-readonly','-json','-cmd','.timeout 2500',db,q],
    {encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:5000,maxBuffer:1024*1024});
  return raw.trim()?JSON.parse(raw):[];
};
function readState(){
  const rows=sql(`
    SELECT
       (SELECT state FROM bot_work_runs WHERE id=${text(contract.workRunId)}) work_state,
       (SELECT version FROM bot_work_runs WHERE id=${text(contract.workRunId)}) work_version,
       (SELECT status FROM agent_turns WHERE turn_id=${text(contract.yTurnId)}) y_state,
       (SELECT status FROM agent_turns WHERE turn_id=${text(contract.zTurnId)}) z_state,
       (SELECT state FROM bot_execution_attempts WHERE id=${text(contract.reviewAttemptId)}) b_state,
       (SELECT count(*) FROM bot_work_runs) runs,
       (SELECT count(*) FROM bot_work_decisions) decisions,
       (SELECT count(*) FROM agent_tasks) tasks,
       (SELECT count(*) FROM agent_turns) turns,
       (SELECT count(*) FROM bot_budget_operations WHERE issued_at IS NOT NULL) charged,
       (SELECT count(*) FROM bot_admissions) admissions,
       (SELECT count(*) FROM bot_artifact_versions) artifacts,
       (SELECT count(*) FROM bot_review_receipts) reviews,
       (SELECT count(*) FROM ai_providers) providers,
       (SELECT count(*) FROM app_secrets) secrets;
  `);
  assert.equal(rows.length,1);
  assert.equal(rows[0].providers,0);
  assert.equal(rows[0].secrets,0);
  return rows[0];
}
const records=()=> {
  const turns = sql('SELECT turn_id,task_id,client_input_id,input_ref,source_kind,run_id,native_turn_id FROM agent_turns WHERE turn_id IN ('+
    text(contract.yTurnId)+','+text(contract.zTurnId)+') ORDER BY turn_id');
  assert.equal(turns.length,2);
  const sanitized=turns.map(({input_ref,...rest})=>({...rest,inputSha256:createHash('sha256').update(input_ref).digest('hex')}));
  const rows=sql('SELECT id,sequence,state,turn_id FROM bot_admissions WHERE turn_id IN ('+
    text(contract.yTurnId)+','+text(contract.zTurnId)+') ORDER BY sequence');
  assert.equal(rows.length,2);
  return {turns:sanitized,admissions:rows,artifacts:sql('SELECT id,artifact_id,digest FROM bot_artifact_versions ORDER BY rowid')};
}
const once=(pid)=>JSON.parse(execFileSync(processReader,[String(pid)],{encoding:'utf8',timeout:2500,stdio:['ignore','pipe','ignore']}));
let app, target, owner;
async function until(readValue,predicate,label,ms=18000) {
  const end=Date.now()+ms;
  do{
    const v=await readValue();
    if(predicate(v)) return v;
    await pause(100);
  }while(Date.now()<end);
  throw Error('Timed out: '+label);
}
function ownProjection(targetId){
  const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');
  const w=E.webContents.fromDevToolsTargetId(targetId);
  return {pid:process.pid,exe:process.execPath,userData:E.app.getPath('userData'),session:E.app.getPath('sessionData'),
    home:process.env.HOME,cli:process.env.SMARTDD_CLI_HOME,web:w?.getURL(),windows:E.BaseWindow.getAllWindows().length};
}
async function boot(label){
  assert(!app);
  app=await openElectron({userData,executable:binary,env:localEnv,cwd:frozenRoot,inspectMain:true});
  target=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
  owner=once(app.processId);
  const observed=await app.mainEvaluate(expression(ownProjection,target),{label:'a059-exact-private-identity',synchronous:true});
  assert(owner.pid===app.processId&&owner.state==='running'&&typeof owner.startedAt==='string');
  assert.deepEqual(observed,{pid:app.processId,exe:binary,userData,session:userData,home,cli:cliHome,web:expectedRenderer,windows:1});
  const epochs=sql('SELECT instance_id,owner_pid,owner_started_at FROM business_host_epochs WHERE owner_pid='+app.processId);
  assert.equal(epochs.length,1);
  assert.equal(epochs[0].owner_started_at,owner.startedAt);
  result.owners.push({label,pid:app.processId,startedAt:owner.startedAt,instanceId:epochs[0].instance_id,
    privateDbDevice:String(dbState.dev),privateDbInode:String(dbState.ino),target});
  save();
}
async function guard(){
  assert(app&&owner&&app.processId===owner.pid);
  const fresh=once(owner.pid);
  assert(fresh.state==='running'&&fresh.pid===owner.pid&&fresh.startedAt===owner.startedAt);
  const info=(await app.cdp('Target.getTargetInfo')).targetInfo;
  assert.equal(info.targetId,target);
  assert.equal(info.url,expectedRenderer);
  const d=lstatSync(db,{bigint:true});
  assert(d.ino===dbState.ino&&d.dev===dbState.dev);
}
async function obs(fn,...args){await guard();return app.evaluate(expression(fn,...args));}
async function input(method,params){await guard();return app.cdp('Input.'+method,params);}
async function click(spec){
  const pos=await until(async()=>{
    const p=await obs(locate,spec);
    if(!p.clickable&&p.hover)await input('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
    if(!p.clickable&&p.scroll)await input('dispatchMouseEvent',{type:'mouseWheel',x:p.scroll.x,y:p.scroll.y,deltaX:0,deltaY:p.scroll.delta});
    return p;
  },p=>p.clickable,JSON.stringify(spec));
  const stable=await stableHoverPoint({initial:pos,measure:p=>obs(locate,spec,p),
     move:p=>input('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y})});
  assertFinalStablePoint(stable,await obs(locate,spec,stable.point));
  result.appliedInputs.push(spec);
  save();
  for(const type of ['mousePressed','mouseReleased'])await input('dispatchMouseEvent',{type,x:stable.point.x,y:stable.point.y,button:'left',clickCount:1});
}
async function navigate(label) {
  await click({selector:'[data-testid="nav-home"]'});
  const project='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(contract.projectId)+']';
  await click({selector:project+' [data-testid="sidebar-project-team"]'});
  await until(()=>obs(name=>document.querySelector('[data-testid="bot-group"] h1')?.textContent?.trim()===name,contract.teamName),Boolean,'same project team');
  const row={selector:'.wy-bot-work-list button',childSelector:'strong',childText:contract.workTitle};
  await click(row);
  const details=await until(()=>obs(()=>{
    const e=document.querySelector('.wy-bot-detail-head');
    return e?{title:e.querySelector('h2')?.textContent?.trim(),text:e.textContent}:null;
  }),v=>v?.title===contract.workTitle&&v.text.includes('等待继续'),'same Work detail in awaiting-continue');
  saveStep(label,{waitingVisible:true,matchedTitle:details.title,runId:contract.workRunId});
}
async function snapshot(label){
  await guard();
  const file=join(root,label+'.png');
  await app.screenshot(file);
  result.reports.push({file:label+'.png',sha256:sha(file)});
  save();
}
function quitExpression(ours,exe,scope){
  const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');
  if(process.pid!==ours||process.execPath!==exe||E.app.getPath('userData')!==scope)throw Error('exact isolated identity required for quit');
  setTimeout(()=>E.app.quit(),20);
  return true;
}
async function normalExit(){
  if(!app)return;
  const current=app;
  try { await current.mainEvaluate(expression(quitExpression,current.processId,binary,userData),{label:'a059-owned-normal-quit',synchronous:true,timeoutMs:2500}); }
  catch(error){result.requestedQuitError=String(error?.message??error);}
  try { result.normalExit=await current.waitForExit(20000); }
  catch(error){result.normalExitError=String(error?.message??error);await current.close();}
  app=undefined;
}
try{
  save();
  const before=readState();result.recoveryRecords.push({label:'original-fixture',dbState:before});
  assert.equal(before.work_state,'running');
  assert.equal(before.y_state,'started');
  assert.equal(before.z_state,'accepted');
  const originalKeys=records();
  result.originalKeys=originalKeys;
  await boot('first-real-app');
  await navigate('before actual App SIGKILL');
  const originalObserved=readState();
  result.recoveryRecords.push({label:'first-app-observed-recovered-fixture',dbState:originalObserved});
  assert.equal(originalObserved.work_state,'awaiting-continue');
  assert.equal(originalObserved.y_state,'unknown');
  assert.equal(originalObserved.z_state,'accepted');
  assert.equal(originalObserved.decisions,before.decisions);
  assert.equal(originalObserved.charged,before.charged);
  const afterFirst=records();
  assert.deepEqual(afterFirst.turns,originalKeys.turns);
  assert.deepEqual(afterFirst.artifacts,originalKeys.artifacts);
  assert.deepEqual(afterFirst.admissions.find(a=>a.turn_id===contract.zTurnId),originalKeys.admissions.find(a=>a.turn_id===contract.zTurnId));
  await snapshot('01-before-actual-crash');
  await guard();
  result.actualCrash=await app.crash();
  assert.deepEqual(result.actualCrash,{pid:owner.pid,code:null,signal:'SIGKILL'});
  result.oldOwnerStateAfterActualCrash=once(owner.pid).state;
  assert.equal(result.oldOwnerStateAfterActualCrash,'stopped');
  app=undefined;
  saveStep('actual isolated App crashed after restored fixture');
  await boot('second-real-app');
  assert.notEqual(result.owners[1].pid,result.owners[0].pid);
  assert.notEqual(result.owners[1].startedAt,result.owners[0].startedAt);
  assert.notEqual(result.owners[1].instanceId,result.owners[0].instanceId);
  await navigate('same Work after real App crash and new owner');
  const observedAt=Date.now();
  const secondInitial=readState();
  await pause(3250);
  const secondAfterPause=readState();
  assert.deepEqual(secondInitial,secondAfterPause);
  assert.deepEqual(secondAfterPause,originalObserved);
  assert.deepEqual(records(),afterFirst);
  saveStep('no response or issuance across three actual coordinator intervals',{observedMs:Date.now()-observedAt});
  result.recoveryRecords.push({label:'new-owner-after-process-crash',dbState:secondAfterPause});
  await click({selector:'button[aria-label="工作信息"]'});
  const reason='A059 隔离验收：核实原请求后尝试继续';
  const field={selector:'.wy-bot-work-detail input',label:'控制原因（真实宿主决策）'};
  const continueButton={selector:'.wy-bot-work-detail button',text:'继续'};
  const disabledBefore=await obs(locate,continueButton);
  assert.equal(disabledBefore.found,true);
  assert.equal(disabledBefore.disabled,true);
  await click(field);
  await input('insertText',{text:reason});
  assert.equal(await obs(()=>document.activeElement?.value),reason);
  await click(continueButton);
  const message=await until(()=>obs(()=>Array.from(document.querySelectorAll('.wy-bot-work-detail [role="alert"],.wy-bot-work-detail .wy-bot-notice')).map(el=>el.textContent?.trim()??'')),xs=>xs.some(x=>/原成员占用待按原键核实|原独立资源已排空.*不能续发/.test(x)),'original unknown continues to block dispatch');
  result.visibleDenial=message.filter(x=>/原成员占用待按原键核实|原独立资源已排空.*不能续发/.test(x));
  assert.deepEqual(readState(),secondAfterPause);
  assert.deepEqual(records(),afterFirst);
  result.recoveryRecords.push({label:'after-actual-rejected-continue',dbState:readState()});
  await snapshot('02-continue-rejected');
  assert.deepEqual(app.rendererErrors,[]);
  result.status='passed';
} catch(error){
  result.status='failed';
  result.error=String(error?.message??error).slice(0,440);
  if(app)await snapshot('actual-failure').catch(()=>{});
} finally {
  if(app)await normalExit();
  result.finished=new Date().toISOString();
  save();
}
console.log(JSON.stringify({status:result.status,actualCrash:result.actualCrash??null,owners:result.owners.map(o=>o.pid),
  steps:result.steps.map(s=>s.label),visibleDenial:result.visibleDenial??null,normalExit:result.normalExit??null,error:result.error??null}));
if(result.status!=='passed'||result.normalExit?.code!==0)process.exitCode=1;
