import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {dirname,join} from 'node:path';
import {existsSync,lstatSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {expression,locate,stableHoverPoint,assertFinalStablePoint} from './geometry.mjs';

const root=realpathSync(dirname(process.argv[1]));
assert.equal(root,'/private/tmp/willyou-a101-ui.rNsnSvPu');
assert.equal(lstatSync(root).mode&0o077,0);
const stage=process.argv[2];
assert(['save','restart'].includes(stage));
const evidence=join(root,'evidence'),source=join(root,'source');
const seed=JSON.parse(readFileSync(join(evidence,'seed.json'),'utf8'));
const userData=realpathSync(join(root,'userData')),home=realpathSync(join(root,'home')),cliHome=realpathSync(join(root,'cli-home'));
const db=realpathSync(join(userData,'smartdd.db')),stat=lstatSync(db,{bigint:true});
const shaFile=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
const shaText=value=>createHash('sha256').update(value).digest('hex');
assert.equal(seed.caseId,'M17-A101');
assert.equal(seed.db,db);
assert.equal(seed.userData,userData);
if(stage==='save')assert.equal(seed.dbSha256,shaFile(db));
assert.notEqual(seed.actors.author,seed.actors.reviewer.id);
assert.notEqual(seed.actors.qa,seed.actors.reviewer.id);
const approvedRoot='/private/tmp/willyou-a041-run.NuTGnpmv';
const verification=JSON.parse(readFileSync(join(evidence,'package-verification.json'),'utf8'));
assert.equal(verification.asarSha256,'325a4ca535e98a36e15cdf5449403f7fcda38886111afe1c3dbf1ce5c7fa975a');
assert.equal(shaFile(join(approvedRoot,'evidence','package-final-inputs.sha256')),verification.frozenInputsSha256);
assert.equal(shaFile(join(approvedRoot,'evidence','final-package-source-delta.sha256')),verification.currentSourceSha256);
const packageRoot=realpathSync(join(approvedRoot,'package-final/mac-arm64/WillYou.app'));
assert.equal(packageRoot,verification.appPath);
const exe=realpathSync(join(packageRoot,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(packageRoot,'Contents/Resources/app.asar'));
const helper=realpathSync(join(packageRoot,'Contents/Resources/native/willyou-process-identity'));
assert.equal(verification.asarSha256,shaFile(asar));
assert.equal(verification.executableSha256,shaFile(exe));
assert.equal(verification.native['native/willyou-process-identity'],shaFile(helper));
const url=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const {openElectron,pause}=await import(pathToFileURL(join(source,'scripts/lib/electron-harness.mjs')).href);
const resultPath=join(evidence,'actual-'+stage+'.json');
assert(!existsSync(resultPath));
const result={scope:'actual packaged configuration with isolated OFF Work seed and background CDP renderer',caseId:'M17-A101',stage,commit:verification.commit,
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
const stableTables=['bot_team_execution_snapshots','bot_plan_heads','bot_plan_revisions','bot_work_confirmations',
 'bot_launch_preparations','bot_instances','bot_instance_revisions','bot_execution_attempts','agent_delegations',
 'bot_admissions','bot_budget_operations','agent_tasks','agent_turns','capability_runs','ai_providers','app_secrets'];
function dbObservation(){
 const stable=Object.fromEntries(stableTables.map(table=>{
   const rows=readSql('SELECT * FROM '+table+' ORDER BY rowid');
   return [table,{count:rows.length,sha256:shaText(JSON.stringify(rows))}];
 }));
 const runs=readSql('SELECT id,work_id,team_id,project_id,current_plan_revision_id,current_plan_digest,launch_receipt_id FROM bot_work_runs ORDER BY rowid');
 assert.equal(runs.length,1);
 assert.equal(runs[0].id,seed.oldWork.runId);
 assert.equal(runs[0].current_plan_revision_id,seed.oldWork.planId);
 assert.equal(runs[0].work_id,seed.oldWork.id);
 for(const table of ['bot_execution_attempts','agent_delegations','bot_admissions','bot_budget_operations','ai_providers','app_secrets'])assert.equal(stable[table].count,0);
 const [oldSnapshot]=readSql('SELECT * FROM bot_team_execution_snapshots');
 assert.equal(oldSnapshot.work_run_id,seed.oldWork.runId);
 const frozenRules=JSON.parse(oldSnapshot.snapshot_json).team.ruleRevision;
 assert.equal(frozenRules.id,seed.oldWork.rule.id);
 assert.deepEqual(frozenRules.rules,seed.oldWork.rule.rules);
 const teamRows=readSql('SELECT * FROM bot_teams ORDER BY rowid').filter(team=>[seed.team.teamId,seed.other.teamId].includes(team.id));
 assert.equal(teamRows.length,2);
 const ruleRows=readSql('SELECT * FROM bot_rule_revisions ORDER BY revision_no,id').filter(r=>[seed.team.teamId,seed.other.teamId].includes(r.team_id));
 return {stable,runs,teamRows,ruleRows,frozenRules};
}
const initial=dbObservation();
if(stage==='save'){
 const main=initial.teamRows.find(t=>t.id===seed.team.teamId);
 assert.equal(main.config_revision,seed.team.configRevision);
 assert.equal(main.rule_revision_id,seed.team.rules.id);
 assert.equal(initial.ruleRows.filter(r=>r.team_id===main.id).length,1);
}else{
 const saved=JSON.parse(readFileSync(join(evidence,'actual-save.json'),'utf8'));
 assert.equal(saved.status,'observed-pass');
 assert.equal(saved.finalPhysicalExit.state,'stopped');
 assert.deepEqual(initial,saved.steps.find(s=>s.name==='closed-sqlite-after-verified-operation').details);
}
step('before-app-closed-authority',initial);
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
const projectTeam='[data-testid="project-bots"]';
const tab='nav[aria-label="团队管理"] button[role=tab]';
const policyLabel='评审策略',reviewerLabel='指定实际复核成员';
const openGroup=async team=>{
  const selector='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(team.projectId)+'] [data-testid="sidebar-project-team"]';
  await click({selector});
  await until(()=>obs(name=>document.querySelector('[data-testid="bot-group"] h1')?.textContent?.trim()===name,team.teamName),Boolean,'exact team group '+team.teamName);
};
const readFrozen=async ()=>{
 await click({selector:'.wy-bot-work-list button',childSelector:'strong',childText:seed.oldWork.title});
 await until(()=>obs((name,id)=>{
  const h=document.querySelector('.wy-bot-detail-head h2');
  return h?.textContent.trim()===name&&h.parentElement.innerText.includes(id.slice(0,12));
 },seed.oldWork.title,seed.oldWork.id),Boolean,'exact already accepted Work');
 await click({selector:'nav[aria-label="团队工作四页签"] button[role=tab]',text:'计划'});
 return until(()=>obs((ruleId,no)=>{
   const card=document.querySelector('.wy-bot-work-pane [aria-label="计划条件与绑定"]');
   const exact=card?.innerText.includes('原冻结规则 R'+no+' · '+ruleId);
   return {text:card?.innerText??null,exact};
 },seed.oldWork.rule.id,seed.oldWork.rule.number),v=>v.exact,'already accepted Work exact frozen OFF rule id');
};
const openRulesFromWork=async team=>{
 await click({selector:'[data-testid="bot-group"] .wy-bot-page-head button',text:'管理团队'});
 await until(()=>obs((q,t)=>document.querySelector(q+' h2')?.textContent.trim()===t,projectTeam,team.teamName),Boolean,'exact rules team '+team.teamName);
 await click({selector:tab,text:'工作规则'});
 await until(()=>obs(()=>document.querySelector('.wy-bot-rules h3')?.textContent.trim()==='工作规则'),Boolean,'actual project rules editor');
};
function inspectRules(){
 const root=document.querySelector('.wy-bot-rules');
 if(!root)return null;
 const field=(name)=>{
  const select=Array.from(root.querySelectorAll('label.wy-bot-field')).find(f=>f.querySelector('span')?.textContent===name)?.querySelector('select');
  if(!select)return null;
  return {value:select.value,options:Array.from(select.options).map(o=>({value:o.value,label:o.textContent})),focused:document.activeElement===select};
 };
 const line=root.querySelector(':scope > .wy-bot-inline small')?.innerText??'';
 return {version:Number(line.match(/^R([0-9]+)/)?.[1]),policy:field('评审策略'),reviewer:field('指定实际复核成员'),
   errors:Array.from(root.querySelectorAll('[role=alert]')).map(x=>x.innerText),policyScope:root.innerText.includes('规则只影响未来受理的 Work；已有工作保留冻结版本。')};
}
const fromUi=(expectedReviewer,ver)=>until(()=>obs(inspectRules),r=>r?.policy?.value===(expectedReviewer===null?'default-skip':'required')
 &&r.version===ver&&r.policyScope&&(expectedReviewer===null?r.reviewer===null:r.reviewer?.value===expectedReviewer),'actual persisted/editor rules '+ver+':'+expectedReviewer);
async function focusField(name,backwards=false){
 const focusTrace=[];
 for(let i=0;i<18;i++){
  const f=await obs(()=>{
   const a=document.activeElement;
   return {tag:a?.tagName,label:a?.closest('label')?.querySelector('span')?.innerText??null,caption:a?.innerText?.slice(0,100)};
  });
  focusTrace.push(f);
  if(f.tag==='SELECT'&&f.label===name){step('keyboard-focus-'+name,{backwards,focusTrace});return;}
  await key('Tab','Tab',9,undefined,backwards?8:0);
 }
 step('keyboard-focus-failed-'+name,{focusTrace});
 throw Error('keyboard navigation did not reach exact field '+name);
}
async function saveRuleThroughUi(){
 await click({selector:'.wy-bot-rules button',text:'保存规则新版本'});
}
try{
 app=await openElectron({userData,executable:exe,cwd:source,env:onlyLocalEnv,inspectMain:true});
 target=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
 owner=ownerStatus(app.processId);assert.equal(owner.state,'running');result.owner=owner;save();
 const identity=await app.mainEvaluate(expression(targetId=>{
   const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');
   return {pid:process.pid,exe:process.execPath,userData:E.app.getPath('userData'),home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,
     windows:E.BaseWindow.getAllWindows().length,url:E.webContents.fromDevToolsTargetId(targetId)?.getURL(),packaged:E.app.isPackaged};
 },target),{label:'a101-private-owner',synchronous:true});
 assert.deepEqual(identity,{pid:app.processId,exe,userData,home,cliHome,windows:1,url,packaged:true});
 step('real-packaged-app-owner',{identity,owner,target});
 await guard();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});focusEmulation=true;
 await openGroup(seed.team);
 step('actual-old-frozen-work-rule-'+stage,await readFrozen());
 await openRulesFromWork(seed.team);
 if(stage==='save'){
  const off=await fromUi(null,seed.team.rules.number);
  assert(off.policy.options.some(o=>o.value==='required'&&o.label.startsWith('ON')));
  step('initial-rule-off',off);
  await focusField(policyLabel);
  await key('o','KeyO',79,'o');
  await key('n','KeyN',78,'n');
  const unbound=await fromUi('',seed.team.rules.number);
  step('actual-on-edit-with-no-reviewer',unbound);
  await saveRuleThroughUi();
  const rejected=await until(()=>obs(inspectRules),r=>r?.version===seed.team.rules.number&&r.policy?.value==='required'&&r.reviewer?.value===''&&r.errors.length===1,'real missing reviewer rejected without a new revision');
  step('unbound-on-does-not-save',rejected);await snap('save-01-unbound-on');
  await focusField(reviewerLabel,true);
  const offer=(await obs(inspectRules)).reviewer.options;
  assert.deepEqual(offer.filter(o=>o.label.toLowerCase().startsWith('r')), [{value:seed.actors.reviewer.id,label:seed.actors.reviewer.name+' · '+seed.actors.reviewer.id}]);
  await key('r','KeyR',82,'r');
  step('real-ui-specific-independent-reviewer-selected',await fromUi(seed.actors.reviewer.id,seed.team.rules.number));
  await saveRuleThroughUi();
  const kept=await fromUi(seed.actors.reviewer.id,seed.team.rules.number+1);
  assert.equal(kept.errors.length,0);
  step('verified-on-saved-new-rule-revision',kept);await snap('save-02-on-persisted');
  await openGroup(seed.team);
  step('old-accepted-work-keeps-old-frozen-rule-after-save',await readFrozen());await snap('save-03-old-work-still-frozen');
 }else{
  const kept=await fromUi(seed.actors.reviewer.id,seed.team.rules.number+1);
  assert.equal(kept.errors.length,0);
  step('new-physical-process-read-persisted-on-and-same-reviewer',kept);await snap('restart-01-on-and-reviewer-retained');
  await openGroup(seed.other);
  await openRulesFromWork(seed.other);
  step('different-project-independent-rule-off',await fromUi(null,seed.other.rules.number));
  await snap('restart-02-independent-other-project-off');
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
   },ours,exe,userData),{label:'a101-normal-private-quit',synchronous:true});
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
  const main=after.teamRows.find(t=>t.id===seed.team.teamId),old=initial.teamRows.find(t=>t.id===seed.team.teamId);
  if(stage==='save'&&!bodyError){
   assert.deepEqual(after.stable,initial.stable);assert.deepEqual(after.runs,initial.runs);
   assert.deepEqual(after.frozenRules,initial.frozenRules);
   assert.equal(after.ruleRows.length,initial.ruleRows.length+1);
   const newRevision=after.ruleRows.find(r=>r.id===main.rule_revision_id);
   assert(newRevision);
   assert.equal(newRevision.team_id,seed.team.teamId);
   assert.equal(newRevision.revision_no,seed.team.rules.number+1);
   assert.deepEqual(JSON.parse(newRevision.rules_json),{...seed.team.rules.rules,
     ordinaryBugReview:{kind:'required',reviewerInstanceId:seed.actors.reviewer.id}});
   assert.deepEqual(after.ruleRows.filter(r=>r.id!==newRevision.id),initial.ruleRows);
   assert.deepEqual(main,{...old,config_revision:old.config_revision+1,rule_revision_id:newRevision.id});
   assert.deepEqual(after.teamRows.filter(r=>r.id!==main.id),initial.teamRows.filter(r=>r.id!==main.id));
 }else if(stage==='restart')assert.deepEqual(after,initial);
 step('closed-sqlite-after-verified-operation',after);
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
