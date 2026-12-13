import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {dirname,join} from 'node:path';
import {existsSync,lstatSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {expression,locate,stableHoverPoint,assertFinalStablePoint} from './geometry.mjs';

const root=realpathSync(dirname(process.argv[1]));
assert.equal(root,'/private/tmp/willyou-a054-e.oEiSaBgn');
assert.equal(lstatSync(root).mode&0o077,0);
const evidence=join(root,'evidence'),source=join(root,'source');
const seed=JSON.parse(readFileSync(join(evidence,'seed.json'),'utf8'));
const userData=realpathSync(join(root,'userData')),home=realpathSync(join(root,'home')),cliHome=realpathSync(join(root,'cli-home'));
const db=realpathSync(join(userData,'smartdd.db')),stat=lstatSync(db,{bigint:true});
const shaFile=(path)=>createHash('sha256').update(readFileSync(path)).digest('hex');
const shaText=(text)=>createHash('sha256').update(text).digest('hex');
assert.equal(seed.caseId,'M17-A054');
assert.equal(seed.db,db);
assert.equal(seed.dbSha256,shaFile(db));
assert(seed.allPhysicalCarriersClosed);
const [w1,w2,w3]=seed.works;
const initialAuthor=seed.attempts['original-author'],newAuthor=seed.attempts['rework-author'];
assert.equal(initialAuthor.taskId,newAuthor.taskId);
assert.equal(initialAuthor.bindingId,newAuthor.bindingId);
assert.equal(initialAuthor.delegationId,newAuthor.delegationId);
assert.notEqual(initialAuthor.turnId,newAuthor.turnId);
assert.notEqual(initialAuthor.runId,newAuthor.runId);
const approvedRoot='/private/tmp/willyou-a040-fix.VxY3mvUs';
const verification=JSON.parse(readFileSync(join(evidence,'package-verification.json'),'utf8'));
assert.equal(shaFile(join(approvedRoot,'package-source-final.sha256')),verification.frozenInputsSha256);
assert.equal(shaFile(join(approvedRoot,'final-source.sha256')),verification.currentSourceSha256);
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
const result={scope:'controlled local FIFO receipt fixture with real packaged App, background CDP renderer',caseId:'M17-A054',commit:verification.commit,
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
const tables=[
 'bot_execution_attempts','bot_admissions','bot_member_queue_order','agent_directory_queue',
 'agent_delegations','agent_delegation_attempts','agent_turns','capability_runs','bot_review_receipts',
 'bot_artifacts','bot_artifact_versions','bot_budget_operations'
];
function dbObservation(){
 const rows=Object.fromEntries(tables.map(table=>{
   const values=readSql('SELECT * FROM '+table+' ORDER BY rowid');
   assert(values.length>0,table+' projection is empty');
   return [table,{rows:values.length,sha256:shaText(JSON.stringify(values))}];
 }));
 const affected=readSql('SELECT id,work_id,work_run_id,state,agent_task_id,agent_run_id,agent_turn_id,delegation_id FROM bot_execution_attempts ORDER BY created_at,ordinal');
 for(const attempt of Object.values(seed.attempts)){
   const row=affected.find(x=>x.id===attempt.attemptId);
   assert(row);
   assert.equal(row.work_id,attempt.workId);
   assert.equal(row.work_run_id,attempt.workRunId);
   assert.equal(row.state,'completed');
   assert.equal(row.agent_task_id,attempt.taskId);
   assert.equal(row.delegation_id,attempt.delegationId);
 }
 const external={providers:readSql('SELECT count(*) AS n FROM ai_providers')[0].n,secrets:readSql('SELECT count(*) AS n FROM app_secrets')[0].n};
 assert.deepEqual(external,{providers:0,secrets:0});
 return {rows,affected,external};
}
const initial=dbObservation();
step('before-app-readonly-database',initial);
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
const group='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(seed.projectId)+'] [data-testid="sidebar-project-team"]';
const nodeButton=(nodeKey)=>({selector:'.wy-bot-work-pane button.wy-bot-row-link',childSelector:'strong',childText:nodeKey});
const taskTitle='[data-testid="bot-group"] .wy-bot-detail-head h2';
function workTitle(titleSelector,title,id){
 const header=document.querySelector(titleSelector);
 return header?.textContent?.trim()===title&&header.parentElement.innerText.includes(id.slice(0,12));
}
async function chooseWork(work){
 await click({selector:'.wy-bot-work-list button',childSelector:'strong',childText:work.title});
 await until(()=>obs(workTitle,taskTitle,work.title,work.id),Boolean,'exact Work '+work.title);
}
async function members(work){
 await click({selector:tabs,text:'成员'});
 return until(()=>obs(authorId=>{
   const scope=document.querySelector('.wy-bot-work-pane');
   if(scope?.querySelector('h3')?.textContent!=='成员与实际资源')return null;
   const owner=Array.from(scope.querySelectorAll('.wy-bot-card')).find(c=>Array.from(c.querySelectorAll('small[title]')).some(el=>el.title===authorId));
   if(!owner)return null;
   return {authorId,owner:owner.querySelector('b')?.textContent??null,visible:owner.innerText.split('\n'),frozen:scope.innerText.includes('原 Work 冻结团队'),
     queued:owner.innerText.includes('原准入待派发：0'),unoccupied:owner.innerText.includes('本 Work 实际占用 无已登记占用')};
 },seed.authorId),x=>x?.queued&&x.unoccupied&&x.frozen,'exact released A member in '+work.title);
}
function inspectAttempt(attempt,other){
 const pane=document.querySelector('.wy-bot-work-pane');
 const title=pane&&Array.from(pane.querySelectorAll('h3')).find(h=>h.textContent===attempt.nodeKey+' · 尝试 '+attempt.label);
 const card=title?.closest('.wy-bot-card');
 if(!card)return null;
 const root=card.innerText, timeline=card.querySelector('.wy-bot-attempt-timeline'),timelineText=timeline?.innerText??'';
 const selector=Array.from(pane.querySelectorAll('label.wy-bot-field')).find(l=>l.querySelector('span')?.textContent?.trim()==='历史尝试')?.querySelector('select');
 const operation=Array.from(card.querySelectorAll('p')).find(p=>p.innerText.startsWith('原操作 '))?.innerText??'';
 return {nodeTitle:title.textContent,operation,selector:selector?{focused:document.activeElement===selector,value:selector.value,
   options:Array.from(selector.options).map(o=>({value:o.value,label:o.textContent}))}:null,
   exactTask:operation.includes('实际任务：'+attempt.taskId),exactRequest:operation.includes(attempt.requestKey),
   exactMember:root.includes('原实际成员 '+attempt.memberId),exactNativePair:timelineText.includes('原 Run '+attempt.runId+' · Turn '+attempt.turnId),
   distinctFromOther:!other||(!operation.includes(other.requestKey)&&!timelineText.includes(other.turnId)&&!timelineText.includes(other.runId)),
   retainedItem:timelineText.includes('Controlled result body retained; native execution not claimed'),
   historyNotice:root.includes('这是原历史尝试，不显示当前新版的质量结论作为本次判决。'),
   currentGate:card.querySelector('.wy-bot-checklist')?.innerText??null,
   outcomeLabels:Array.from(card.querySelectorAll('details summary')).map(x=>x.textContent),
   errorText:Array.from(card.querySelectorAll('[role=alert]')).map(x=>x.textContent).slice(0,10)};
}
const verifiedAttempt=(wanted,other,history)=>until(()=>obs(inspectAttempt,wanted,other),
 o=>o?.exactTask&&o.exactRequest&&o.exactMember&&o.exactNativePair&&o.distinctFromOther&&o.retainedItem&&o.historyNotice===history,
 'original persisted attempt '+wanted.attemptId);
async function focusHistoryDropdown(){
 const trace=[];
 for(let i=0;i<12;i++){
   const focus=await obs(()=>{
    const el=document.activeElement;
    return {tag:el?.tagName,label:el?.closest('label')?.querySelector('span')?.textContent??null,text:el?.textContent?.trim()?.slice(0,80)};
   });
   trace.push(focus);
   if(focus.tag==='SELECT'&&focus.label==='历史尝试'){
     step('actual-history-selector-focus',trace);return;
   }
   await key('Tab','Tab',9);
 }
 step('history-selector-focus-not-confirmed',trace);
 throw Error('The closed history selector could not be reached by actual keyboard focus');
}

try{
 app=await openElectron({userData,executable:exe,cwd:source,env:onlyLocalEnv,inspectMain:true});
 target=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
 owner=ownerStatus(app.processId);assert.equal(owner.state,'running');result.owner=owner;save();
 const identity=await app.mainEvaluate(expression(targetId=>{
   const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');
   const wc=E.webContents.fromDevToolsTargetId(targetId);
   return {pid:process.pid,exe:process.execPath,userData:E.app.getPath('userData'),home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,
     windows:E.BaseWindow.getAllWindows().length,url:wc?.getURL(),packaged:E.app.isPackaged};
 },target),{label:'a054-private-app-identity',synchronous:true});
 assert.deepEqual(identity,{pid:app.processId,exe,userData,home,cliHome,windows:1,url,packaged:true});
 step('real-packaged-app-owner',{identity,owner,target});
 await guard();
 await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});focusEmulation=true;
 await click({selector:group});
 await until(()=>obs(name=>document.querySelector('[data-testid="bot-group"] h1')?.textContent?.trim()===name,seed.teamName),Boolean,'real private team');
 for(const [work,attempt] of [[w2,seed.attempts['sibling-two-author']],[w3,seed.attempts['sibling-three-author']]]){
   await chooseWork(work);
   step('member-vacancy-'+work.title,await members(work));
   await click({selector:tabs,text:'任务'});
   await click(nodeButton(attempt.nodeKey));
   step('scope-correct-attempt-'+work.title,await verifiedAttempt(attempt,newAuthor,false));
   await snap(work.title+'-original-identity');
 }
 await chooseWork(w1);
 step('first-work-member-vacancy',await members(w1));
 await snap('work-one-released-member');
 await click({selector:tabs,text:'任务'});
 await click(nodeButton(newAuthor.nodeKey));
 const current=await verifiedAttempt(newAuthor,initialAuthor,false);
 assert.equal(current.selector?.value,'');
 assert.equal(current.selector?.options.find(o=>o.value===initialAuthor.attemptId)?.label,'原尝试 1 · completed');
 step('current-rework-own-run-turn-form',current);
 await snap('work-one-current-attempt');
 await focusHistoryDropdown();
 // Selection happens on a closed renderer select via real keyboard text,
 // without opening a native menu or setting any DOM/state value.
 await key('原','KeyY',89,'原');
 const history=await verifiedAttempt(initialAuthor,newAuthor,true);
 assert.equal(history.selector?.value,initialAuthor.attemptId);
 assert.equal(history.currentGate,null);
 step('historical-original-same-task-distinct-run-turn',history);
 await snap('work-one-original-attempt');
 await click({selector:'.wy-bot-work-pane button',text:'打开原 M14 会话（只读）'});
 const readonly=await until(()=>obs(()=>{
    const area=document.querySelector('.agent-task-view [aria-label="团队工作原会话输入"]');
    return area?{disabled:area.disabled,notice:area.getAttribute('placeholder')}:null;
 }),o=>o?.disabled&&o.notice.includes('只读'),'opening actual managed read-only M14 view');
 step('real-readonly-m14-opened-from-original-attempt',readonly);
 await snap('work-one-readonly-m14');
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
   },ours,exe,userData),{label:'a054-normal-private-quit',synchronous:true});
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
  step('same-original-attempts-admissions-fifo-and-receipts',after);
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
