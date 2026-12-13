import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {dirname,join} from 'node:path';
import {existsSync,lstatSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {expression,locate,stableHoverPoint,assertFinalStablePoint} from './geometry.mjs';

const root=realpathSync(dirname(process.argv[1]));
assert.equal(root,'/private/tmp/willyou-a097-plan-e.BAsTCthI');
assert.equal(lstatSync(root).mode&0o077,0);
const scenario=process.argv[2];
assert(['rejected','repaired'].includes(scenario));
const workspace=realpathSync(join(root,scenario));
const evidence=join(root,'evidence',scenario),source=join(root,'source');
const seed=JSON.parse(readFileSync(join(evidence,'seed.json'),'utf8'));
const userData=realpathSync(join(workspace,'userData')),home=realpathSync(join(workspace,'home')),cliHome=realpathSync(join(workspace,'cli-home'));
const db=realpathSync(join(userData,'smartdd.db')),stat=lstatSync(db,{bigint:true});
const shaFile=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
const shaText=value=>createHash('sha256').update(value).digest('hex');
assert.equal(seed.caseId,'M17-A097');
assert.equal(seed.scenario,scenario);
assert.equal(seed.db,db);
assert.equal(seed.dbSha256,shaFile(db));
const approvedRoot='/private/tmp/willyou-a040-stale.3zuYesfa';
const verification=JSON.parse(readFileSync(join(root,'evidence','package-verification.json'),'utf8'));
assert.equal(verification.asarSha256,'bbcd66540e0ecb13c98ddbbc2d984e5725e5f27abbb2d3fa85f22c567dba3693');
assert.equal(shaFile(join(approvedRoot,'evidence','package-inputs.sha256')),verification.frozenInputsSha256);
assert.equal(shaFile(join(approvedRoot,'evidence','package-source-delta.sha256')),verification.currentSourceSha256);
const packageRoot=realpathSync(join(approvedRoot,'package/mac-arm64/WillYou.app'));
assert.equal(packageRoot,verification.appPath);
const exe=realpathSync(join(packageRoot,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(packageRoot,'Contents/Resources/app.asar'));
const helper=realpathSync(join(packageRoot,'Contents/Resources/native/willyou-process-identity'));
assert.equal(verification.asarSha256,shaFile(asar));
assert.equal(verification.executableSha256,shaFile(exe));
assert.equal(verification.native['native/willyou-process-identity'],shaFile(helper));
const url=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const {openElectron,pause}=await import(pathToFileURL(join(source,'scripts/lib/electron-harness.mjs')).href);
const resultPath=join(evidence,'actual-app.json');
assert(!existsSync(resultPath));
const result={scope:'two isolated plan checkpoints with real packaged App, background CDP renderer',caseId:'M17-A097',scenario,commit:verification.commit,
  asarSha256:verification.asarSha256,binarySha256:verification.executableSha256,helperSha256:verification.native['native/willyou-process-identity'],
  seedDbSha256:seed.dbSha256,status:'running',steps:[],inputs:[],screenshots:[],at:new Date().toISOString()};
const save=()=>writeFileSync(resultPath,JSON.stringify(result,null,2)+'\n',{mode:0o600});
const step=(name,details)=>{result.steps.push({name,details});save();};
const onlyLocalEnv={HOME:home,CFFIXED_USER_HOME:home,USERPROFILE:cliHome,SMARTDD_CLI_HOME:cliHome,TMPDIR:join(root,'tmp'),XDG_CONFIG_HOME:join(cliHome,'config'),
  XDG_DATA_HOME:join(cliHome,'data'),XDG_CACHE_HOME:join(cliHome,'cache'),CODEX_HOME:join(cliHome,'.codex'),CLAUDE_CONFIG_DIR:join(cliHome,'.claude'),ZDOTDIR:cliHome,
  HTTP_PROXY:'http://127.0.0.1:9',HTTPS_PROXY:'http://127.0.0.1:9',ALL_PROXY:'http://127.0.0.1:9',NO_PROXY:'127.0.0.1,localhost'};
for(const name of Object.keys(process.env))if(!['PATH','LANG','LC_ALL','TZ'].includes(name))delete process.env[name];
const sidecars=()=>['-wal','-shm'].map(suffix=>existsSync(db+suffix));
const readSql=(sql)=>{
 assert.deepEqual(sidecars(),[false,false],'immutable reads require a closed, checkpointed DB');
 const snapshot=pathToFileURL(db);
 snapshot.searchParams.set('mode','ro');snapshot.searchParams.set('immutable','1');
 const s=execFileSync('/usr/bin/sqlite3',['-readonly','-json',snapshot.href,sql],{encoding:'utf8',timeout:5000,maxBuffer:12288000});
 return s.trim()?JSON.parse(s):[];
};
const tables=['bot_plan_revisions','bot_plan_heads','bot_launch_preparations','bot_execution_attempts','agent_delegations',
 'agent_tasks','agent_turns','capability_runs','bot_team_execution_snapshots','bot_artifact_versions'];
function dbObservation(){
 const scopes=Object.fromEntries(tables.map(table=>{
   const rows=readSql('SELECT * FROM '+table+' ORDER BY rowid');
   return [table,{count:rows.length,sha256:shaText(JSON.stringify(rows))}];
 }));
 const runs=readSql('SELECT id,work_id,team_id,project_id,current_plan_revision_id,current_plan_digest,launch_receipt_id FROM bot_work_runs ORDER BY rowid');
 const nodes=readSql('SELECT work_run_id,plan_revision_id,node_key,contract_digest,dependencies_json,instance_id FROM bot_plan_nodes ORDER BY rowid');
 const launch=readSql('SELECT id,work_id,client_request_id,state,receipt_id,reject_reason,work_run_id FROM bot_launch_preparations ORDER BY rowid');
 const actual=Object.fromEntries(Object.keys(seed.counts).map(table=>[table,readSql('SELECT count(*) n FROM '+table)[0].n]));
 assert.deepEqual(actual,seed.counts);
 assert.equal(scopes.bot_execution_attempts.count,0);
 assert.equal(scopes.agent_delegations.count,0);
 assert.equal(readSql('SELECT count(*) n FROM ai_providers')[0].n,0);
 assert.equal(readSql('SELECT count(*) n FROM app_secrets')[0].n,0);
 const refusal=launch.find(r=>r.receipt_id===seed.preflight.receipt.id);
 assert(refusal);
 assert.deepEqual([refusal.work_id,refusal.client_request_id,refusal.state,refusal.reject_reason,refusal.work_run_id],
   [seed.main.workId,seed.preflight.clientRequestId,'rejected','preflight-blocked',null]);
 if(scenario==='repaired'){
   assert(runs.some(r=>r.id===seed.runId&&r.current_plan_revision_id===seed.current.id&&r.work_id===seed.main.workId));
   assert(runs.some(r=>r.id===seed.side.runId&&r.current_plan_revision_id===seed.side.plan.id&&r.work_id===seed.side.workId));
 }
 return {scopes,runs,nodes,launch};
}
const initial=dbObservation();
if(seed.cloneOfClosedPriorReadOnlyBusinessProjectionVerified){
 const prior=JSON.parse(readFileSync(join(root,'evidence','repaired-driver-order-red','actual-app.json'),'utf8'));
 assert.deepEqual(initial,prior.steps.find(s=>s.name==='closed-backup-authority-before-ui').details);
}
step('closed-backup-authority-before-ui',initial);
let app,owner,target,focusEmulation=false,bodyError;
const ownerStatus=(pid)=>JSON.parse(execFileSync(helper,[String(pid)],{encoding:'utf8',timeout:3000}));
async function guard(){
 assert(app&&owner&&target);
 const now=ownerStatus(owner.pid);
 assert.equal(now.state,'running');assert.equal(now.startedAt,owner.startedAt);assert.equal(app.processId,owner.pid);
 const info=(await app.cdp('Target.getTargetInfo')).targetInfo;
 assert.equal(info.targetId,target);assert.equal(info.url,url);
 const current=lstatSync(db,{bigint:true});assert.equal(current.ino,stat.ino);assert.equal(current.dev,stat.dev);
}
async function obs(fn,...args){await guard();return app.evaluate(expression(fn,...args));}
async function cdpInput(method,params){await guard();return app.cdp('Input.'+method,params);}
async function until(read,done,name,limit=16000){
 const deadline=Date.now()+limit;
 let latest;
 while(Date.now()<deadline){
   latest=await read();
   if(done(latest))return latest;
   await pause(85);
 }
 throw Error(name+' timed out. Last observation: '+JSON.stringify(latest)?.slice(0,2000));
}
async function click(spec){
 const pos=await until(async()=>{
   const pos=await obs(locate,spec);
   if(!pos.clickable&&pos.hover)await cdpInput('dispatchMouseEvent',{type:'mouseMoved',x:pos.x,y:pos.y});
   if(!pos.clickable&&pos.scroll)await cdpInput('dispatchMouseEvent',{type:'mouseWheel',x:pos.scroll.x,y:pos.scroll.y,deltaX:0,deltaY:pos.scroll.delta});
   return pos;
 },v=>v?.clickable,'click '+JSON.stringify(spec));
 const stable=await stableHoverPoint({initial:pos,measure:p=>obs(locate,spec,p),move:p=>cdpInput('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y})});
 assertFinalStablePoint(stable,await obs(locate,spec,stable.point));
 result.inputs.push({kind:'click',spec,point:stable.point});save();
 for(const type of ['mousePressed','mouseReleased'])await cdpInput('dispatchMouseEvent',{type,x:stable.point.x,y:stable.point.y,button:'left',clickCount:1});
}
async function key(key,code,virtual,text,modifiers=0){
 const params={key,code,windowsVirtualKeyCode:virtual,modifiers};
 await cdpInput('dispatchKeyEvent',{...params,type:text?'keyDown':'rawKeyDown',...(text?{text,unmodifiedText:text}:{})});
 await cdpInput('dispatchKeyEvent',{...params,type:'keyUp'});
 result.inputs.push({kind:'keyboard',key,code,modifiers});save();
}
async function snap(label){
 await guard();
 const file=join(evidence,label+'.png');await app.screenshot(file);
 result.screenshots.push({file:label+'.png',sha256:shaFile(file)});save();
}
const tabs='nav[aria-label="团队工作四页签"] button[role=tab]';
const history='section[aria-label="原计划修订历史"]';
async function openWork(work){
 const selector='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(work.projectId)+'] [data-testid="sidebar-project-team"]';
 await click({selector});
 await until(()=>obs(name=>document.querySelector('[data-testid="bot-group"] h1')?.textContent?.trim()===name,work.teamName),Boolean,'exact team '+work.teamName);
 await click({selector:'.wy-bot-work-list button',childSelector:'strong',childText:work.title});
 await until(()=>obs((title,id)=>{
   const h=document.querySelector('[data-testid="bot-group"] .wy-bot-detail-head h2');
   return h?.textContent?.trim()===title&&h.parentElement.innerText.includes(id.slice(0,12));
 },work.title,work.workId),Boolean,'exact Work '+work.title);
 await click({selector:tabs,text:'计划'});
 await until(()=>obs(()=>document.querySelector('.wy-bot-work-pane h3')?.textContent==='当前计划'),Boolean,'real plan pane');
}
async function openHistory(){
 await click({selector:'.wy-bot-work-pane button',text:'计划历史'});
 await until(()=>obs(s=>!!document.querySelector(s),history),Boolean,'actual history area');
}
function historyButton(ordinal){
 return history+' button[aria-label='+JSON.stringify('查看计划 V'+ordinal+'（只读）')+']';
}
async function readHistory(plan){
 await click({selector:historyButton(plan.ordinal)});
 return until(()=>obs((selector,p)=>{
   const section=document.querySelector(selector);
   const detail=Array.from(section?.querySelectorAll('h4')??[]).find(x=>x.textContent==='原计划 V'+p.ordinal)?.closest('.wy-bot-review-record');
   if(!detail)return null;
   const notices=Array.from(detail.querySelectorAll('[role=alert]')).map(x=>x.innerText.trim());
   const full=detail.innerText;
   return {exactId:full.includes('原计划 ID：'+p.id),heading:detail.querySelector('h4')?.innerText,notices,
     exactSource:full.includes('原提交键：'+p.source.clientRequestId)&&full.includes([p.source.taskId,p.source.runId,p.source.turnId].join(' / ')),
     readonlyPolicy:section.innerText.includes('历史不改变当前计划、执行状态或权限，不提供重新启动。'),
     hasStartButton:Array.from(section.querySelectorAll('button')).some(x=>/确认启动|启动预检|派发/.test(x.innerText)),
     options:Array.from(section.querySelectorAll('button')).map(x=>({label:x.getAttribute('aria-label'),text:x.innerText})),
     detail:full.slice(0,15000)};
 },history,plan),v=>v?.exactId&&v.exactSource&&v.readonlyPolicy&&!v.hasStartButton,'exact original plan '+plan.id);
}
async function expandOriginal(plan){
 await click({selector:history+' details summary',text:'原提交内容（只读）'});
 const view=await until(()=>obs(selector=>{
   const details=document.querySelector(selector+' details[open]');
   const pre=details?.querySelector('pre');
   if(!pre)return null;
   return {original:pre.textContent,editable:details.querySelectorAll('[contenteditable=true],textarea:not([readonly])').length};
 },history),o=>o?.original&&o.editable===0,'actual original read-only JSON');
 const original=JSON.parse(view.original);
 assert.deepEqual(original,plan.original);
 return {contentSha256:shaText(view.original),characters:view.original.length,changed:false,editable:view.editable};
}
function inspectMainRejected(preflight,plan){
 const pane=document.querySelector('.wy-bot-work-pane');
 const latest=Array.from(pane?.querySelectorAll('h3')??[]).find(h=>h.textContent==='最近拒绝的候选计划 V'+plan.ordinal)?.closest('.wy-bot-card');
 const launch=Array.from(pane?.querySelectorAll('h3')??[]).find(h=>h.textContent==='启动前核验')?.closest('.wy-bot-card');
 if(!latest||!launch)return null;
 const notices=Array.from(latest.querySelectorAll('[role=alert]')).map(e=>e.innerText.trim());
 return {notices,refusalText:launch.innerText.slice(0,5200),exactOriginalReceipt:Array.from(launch.querySelectorAll('[title]')).some(e=>e.title===preflight.receipt.id),
  exactOriginalRequest:Array.from(launch.querySelectorAll('[title]')).some(e=>e.title===preflight.clientRequestId),
  noStart:!Array.from(pane.querySelectorAll('button')).some(x=>/确认启动|运行启动预检|重新预检/.test(x.innerText)),
  graphNodes:pane.querySelectorAll('.wy-bot-plan-node').length};
}
function inspectGraph(plan,expected){
 const pane=document.querySelector('.wy-bot-work-pane');
 if(!pane)return null;
 const graph=Array.from(pane.querySelectorAll('.wy-bot-plan-node')).map(node=>({
   goal:node.querySelector('b')?.textContent,
   key:node.querySelector('span > small')?.textContent,
   displayedState:node.lastElementChild?.textContent,
 }));
 const exact=graph.length===expected.length&&expected.every(n=>{
   const key=n.id+' · '+(n.dependencies.length?'前置 '+n.dependencies.join(', '):'无任务前置');
   return graph.filter(row=>row.goal===n.goal&&row.key===key).length===1;
 });
 return {exact,graph,summary:pane.innerText.includes(expected.length+' 个封存计划任务节点'),
   digest:pane.innerText.includes('V'+plan.ordinal+' · '+plan.digest.slice(0,14)+' · '+plan.document.purpose),
   frozenRule:pane.innerText.includes('原冻结规则')};
}
async function tasksHaveNoDispatch(){
 await click({selector:tabs,text:'任务'});
 return until(()=>obs(()=>{
   const pane=document.querySelector('.wy-bot-work-pane');
   if(pane?.querySelector('h3')?.textContent!=='实际派发与交接')return null;
   return {empty:pane.innerText.includes('尚无实际任务回执'),rows:pane.querySelectorAll('button.wy-bot-row-link').length};
 }),v=>v?.empty&&v.rows===0,'no actual dispatch rows');
}

try{
 app=await openElectron({userData,executable:exe,cwd:source,env:onlyLocalEnv,inspectMain:true});
 target=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
 owner=ownerStatus(app.processId);assert.equal(owner.state,'running');result.owner=owner;save();
 const identity=await app.mainEvaluate(expression(targetId=>{
   const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');
   return {pid:process.pid,exe:process.execPath,userData:E.app.getPath('userData'),home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,
     windows:E.BaseWindow.getAllWindows().length,url:E.webContents.fromDevToolsTargetId(targetId)?.getURL(),packaged:E.app.isPackaged};
 },target),{label:'a097-process-and-window',synchronous:true});
 assert.deepEqual(identity,{pid:app.processId,exe,userData,home,cliHome,windows:1,url,packaged:true});
 step('real-packaged-app-owner',{identity,owner,target});
 await guard();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});focusEmulation=true;
 await openWork(seed.main);
 if(scenario==='rejected'){
   const expected=seed.rejected.diagnostics.map(x=>x.path+'：'+x.message);
   const blocked=await until(()=>obs(inspectMainRejected,seed.preflight,seed.rejected),m=>m?.exactOriginalRequest&&m.exactOriginalReceipt&&m.noStart&&m.graphNodes===0&&m.notices.length===expected.length,'rejected original diagnostics and absent start');
   assert.deepEqual(blocked.notices,expected);
   assert(blocked.refusalText.includes(seed.preflight.settlementChecks.find(c=>c.key==='goal-and-plan').actual));
   step('actual-rejected-plan-diagnostics-and-original-launch-refusal',blocked);
   await snap('01-real-rejection-and-original-check');
   await openHistory();
   const historyV1=await readHistory(seed.rejected);
   assert.deepEqual(historyV1.notices,seed.rejected.diagnostics.map(x=>x.code+' · '+x.path+'：'+x.message));
   step('actual-rejected-v1-history-original-id-and-source',historyV1);
   step('actual-v1-original-json',await expandOriginal(seed.rejected));
   await snap('02-original-v1-opened-readonly');
   step('actual-rejected-task-tab-has-no-dispatch',await tasksHaveNoDispatch());
   await snap('03-rejected-plan-no-dispatch');
 }else{
   const check=plan=>until(()=>obs(inspectGraph,plan,seed.fixedNodes),r=>r?.exact&&r.digest&&r.summary&&r.frozenRule,'real sealed graph '+plan.id);
   step('actual-repaired-v2-current-three-exact-nodes',await check(seed.current));
   await snap('01-repaired-v2-actual-graph');
   await openHistory();
   const current=await readHistory(seed.current);
   assert.equal(current.notices.length,0);
   assert(current.detail.includes('原基础版本：'+seed.rejected.id));
   assert(current.options.some(r=>r.label==='查看计划 V2（只读）'&&r.text.includes('当前版本')&&r.text.includes(seed.current.id)));
   step('actual-v2-history-matches-current-and-v1-base',current);
   const prior=await readHistory(seed.rejected);
   assert.deepEqual(prior.notices,seed.rejected.diagnostics.map(x=>x.code+' · '+x.path+'：'+x.message));
   step('actual-v1-still-exact-after-repair',prior);
   step('actual-v1-original-json-preserved',await expandOriginal(seed.rejected));
   step('current-graph-remains-v2-while-v1-history-open',await check(seed.current));
   await snap('02-v1-readonly-with-v2-current');
   await openWork(seed.side);
   const sideGraph=await until(()=>obs(inspectGraph,seed.side.plan,[{id:seed.side.node.name,goal:seed.side.node.goal,dependencies:[]}]),
     o=>o?.exact&&o.digest&&o.summary,'independent project sealed V1');
   await openHistory();
   const sideHistory=await readHistory(seed.side.plan);
   assert.equal(sideHistory.options.length,1);
   assert(!sideHistory.options.some(r=>r.text.includes(seed.current.id)||r.text.includes(seed.rejected.id)));
   assert.equal(sideHistory.notices.length,0);
   step('other-project-sealed-v1-has-own-scope-and-no-diagnostic-leakage',{sideGraph,sideHistory});
   await snap('03-independent-other-project-sealed-v1');
 }
 result.status='observed-pass';
}catch(error){
 bodyError=error;
 result.status='observed-fail';result.error={message:String(error.message),stack:error.stack};
 if(app&&owner&&target)try{await snap('failure-current-state');}catch{}
}finally{
 if(app){
  if(focusEmulation&&owner&&target)try{await guard();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});result.focusEmulationRestored=true;}catch{}
  try{
   const ours=app.processId;
   assert(owner?.pid===ours);
   assert.equal(ownerStatus(ours).startedAt,owner.startedAt);
   await app.mainEvaluate(expression((pid,exe,ud)=>{
     const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');
     if(process.pid!==pid||process.execPath!==exe||E.app.getPath('userData')!==ud)throw Error('isolated quit target mismatch');
     setTimeout(()=>E.app.quit(),20);
     return true;
   },ours,exe,userData),{label:'a097-normal-private-quit',synchronous:true});
   result.exit=await app.waitForExit(20000);
   assert.deepEqual({code:result.exit.code,signal:result.exit.signal},{code:0,signal:null});
   result.physicalExit=ownerStatus(ours);
   assert.equal(result.physicalExit.state,'stopped');
  }catch(error){
    result.closeIssue=String(error.message);bodyError??=error;
  }finally{
    result.rendererErrors=app.rendererErrors.map(x=>({kind:x.kind??null}));
    await app.close();
    if(owner)result.finalPhysicalExit=ownerStatus(owner.pid);
  }
 }
 try{
  const after=dbObservation();
  assert.deepEqual(after,initial);
  step('same-plan-diagnostics-original-receipts-and-no-dispatch',after);
  result.dbIntegrity=readSql('PRAGMA quick_check')[0].quick_check;
  assert.equal(result.dbIntegrity,'ok');
  result.dbSidecars=['-wal','-shm'].map(s=>existsSync(db+s));assert.deepEqual(result.dbSidecars,[false,false]);
 }catch(error){result.finalizationIssue=String(error.message);bodyError??=error;}
 result.completedAt=new Date().toISOString();
 if(bodyError)result.status='observed-fail';
 save();
}
if(bodyError)throw bodyError;
console.log(JSON.stringify({status:result.status,exit:result.exit,labels:result.steps.map(s=>s.name)}));
