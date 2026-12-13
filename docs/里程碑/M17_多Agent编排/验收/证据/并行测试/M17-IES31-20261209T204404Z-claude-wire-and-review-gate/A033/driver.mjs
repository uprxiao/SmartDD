import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {createConnection} from 'node:net';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './geometry.mjs';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.match(root,/^\/private\/tmp\/willyou-a033-review\.[A-Za-z0-9]{8}$/);
assert.equal(root,'/private/tmp/willyou-a033-review.50krW9IJ');
const repo=join(root,'source'), evidence=join(root,'evidence');
const verificationPath='/private/tmp/willyou-a095-qualification.RLiipfQc/package-verification.json';
const verified=JSON.parse(readFileSync(verificationPath));
const exe=realpathSync(join(verified.appPath,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(verified.appPath,'Contents/Resources/app.asar'));
const helper=realpathSync(join(verified.appPath,'Contents/Resources/native/willyou-process-identity'));
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const executableSha256='bd0a3b2d0d5d3d90ef3b157ff4a384ecd584a3bf816f382a46eeec7ae1630580';
assert.equal(verified.asarSha256,'0144c8ba770d0e365e2471b972d8d302ba49b75eff1f7a6e978afeb99e74436f');
assert.equal(sha(asar),verified.asarSha256);
assert.equal(sha(exe),executableSha256);
assert.equal(sha(helper),verified.native['native/willyou-process-identity']);
const {openElectron,pause}=await import(pathToFileURL(join(repo,'scripts/lib/electron-harness.mjs')).href);
const trusted=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const kind=process.argv[3];
assert(['BLOCKED','FAIL'].includes(kind));
const privateRoot=join(root,kind);
const home=join(root,'home'),cli=join(root,'cli'),userData=join(privateRoot,'userData'),tmp=join(root,'tmp');
for(const path of [home,cli,userData,tmp])assert.equal(realpathSync(path),path);
assert.equal(process.env.HOME,home);
assert.equal(process.env.TMPDIR,tmp);
assert.equal(process.env.WY_A033_RUN,'isolated-only');
assert(Object.keys(process.env).every(k=>['PATH','HOME','TMPDIR','LANG','LC_ALL','__CF_USER_TEXT_ENCODING','WY_A033_RUN'].includes(k)));
const verificationSha256=sha(verificationPath);
const seed=JSON.parse(readFileSync(join(evidence,'seed-'+kind+'.json')));
const {projectId,teamId,groupId}=seed;
assert.equal(seed.root,privateRoot);assert.equal(seed.data,userData);assert.equal(realpathSync(seed.project),join(privateRoot,'project'));
const database=join(userData,'smartdd.db');
const identity=path=>{const s=statSync(path);return {device:s.dev,inode:s.ino};};
const saveJSON=(name,payload)=>writeFileSync(join(evidence,name+'.json'),JSON.stringify(payload,null,2)+'\n',{mode:0o600});
const guardedEnv={
 HOME:home,CFFIXED_USER_HOME:home,USERPROFILE:cli,SMARTDD_CLI_HOME:cli,SMARTDD_USER_DATA:userData,TMPDIR:tmp,
 XDG_CONFIG_HOME:join(cli,'config'),XDG_DATA_HOME:join(cli,'data'),XDG_CACHE_HOME:join(cli,'cache'),
 CODEX_HOME:join(cli,'.codex'),CLAUDE_CONFIG_DIR:join(cli,'.claude'),ZDOTDIR:cli,DISABLE_AUTOUPDATER:'1',
 GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',
 HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1',
};
const result={case:'M17-A033',coverage:'real UI observation, source-pinned independent BLOCKED versus FAIL, steps 1–3 in part',build:{commit:verified.commit,asarSha256:verified.asarSha256,executableSha256,verificationSha256},
 root,mode:process.argv[2],startedAt:new Date().toISOString(),input:[],shots:[],steps:[],sessions:[]};
const save=()=>saveJSON('result-'+kind,result);
const step=(name,payload)=>{result.steps.push({name,payload});save();console.log(name,JSON.stringify(payload).slice(0,1400));};
const inspect=()=>JSON.parse(execFileSync('/usr/bin/python3',[join(root,'audit.py'),kind],{encoding:'utf8',timeout:12000}));
const preflight=inspect(), baselinePath=join(evidence,'preflight-'+kind+'.json');
assert.equal(seed.dbSha256,sha(database));
assert.equal(preflight.quickCheck,'ok');assert.deepEqual(preflight.foreignKeyProblems,[]);
assert.equal(preflight.credentials+preflight.providers+preflight.activeRuns,0);
assert.equal(preflight.authors.length,1);
assert.equal(preflight.authors[0].id,seed.candidate.ref.versionId);
assert.equal(preflight.authors[0].current_version_id,seed.candidate.ref.versionId);
assert.equal(preflight.review.length,1);assert.equal(preflight.review[0].verdict,kind);
assert.equal(preflight.failureCycle.length,1);assert.equal(preflight.failureCycle[0].count,kind==='BLOCKED'?0:1);
assert.equal(preflight.candidate.commit,seed.candidate.commit);
assert.equal(preflight.candidate.tallySha256,seed.candidate.tallySha256);
assert.equal(preflight.candidate.candidateWorkingChanges,'');
assert.equal(preflight.candidate.baselineWorkingChanges,'');
if(result.mode==='--preflight'){
 saveJSON('preflight-'+kind,{root,kind,build:result.build,database:identity(database),databaseSha256:sha(database),baseline:preflight,startedApp:false});
 console.log(JSON.stringify({root,kind,build:result.build,databaseSha256:sha(database),commit:seed.candidate.commit,startedApp:false}));process.exit(0);
}
assert.equal(result.mode,'--execute');
assert(!existsSync(join(evidence,'result-'+kind+'.json')),'One real run per owned preflight');
assert.deepEqual(preflight,JSON.parse(readFileSync(baselinePath)).baseline);
let app, owner, target, dbIdentity, current;
const who=pid=>JSON.parse(execFileSync(helper,[String(pid)],{encoding:'utf8',timeout:4000}));
async function guard(){
 assert(app&&owner&&current);
 assert.equal(app.processId,owner.pid);assert.deepEqual(who(owner.pid),owner);
 assert.deepEqual(identity(database),dbIdentity);
 const now=(await app.cdp('Target.getTargetInfo')).targetInfo;
 assert.equal(now.targetId,target);assert.equal(now.type,'page');assert.equal(now.url,trusted);
}
async function obs(fn,...args){await guard();return app.evaluate(expression(fn,...args));}
async function input(name,args){await guard();return app.cdp('Input.'+name,args);}
async function until(read,predicate,why,ms=12000){
 let value;const end=Date.now()+ms;
 while(Date.now()<end){value=await read();if(predicate(value))return value;await pause(85);}
 throw Error(why+' timed out: '+JSON.stringify(value)?.slice(0,1800));
}
async function click(spec){
 const initial=await until(async()=>{
  const p=await obs(locate,spec);
  if(!p.clickable&&p.scroll)await input('dispatchMouseEvent',{type:'mouseWheel',x:p.scroll.x,y:p.scroll.y,deltaX:0,deltaY:p.scroll.delta});
  if(p.hover)await input('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
  return p;
 },p=>p.clickable,'Visible enabled control '+JSON.stringify(spec));
 const stable=await stableHoverPoint({initial,measure:p=>obs(locate,spec,p),move:p=>input('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y})});
 assertFinalStablePoint(stable,await obs(locate,spec,stable.point));
 const {x,y}=stable.point;
 for(const type of ['mousePressed','mouseReleased'])await input('dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
 result.input.push({pid:owner.pid,selector:spec,x,y});save();
}
const btn=(text,selector='button')=>click({selector,text});
async function textAt(selector,part){return until(()=>obs(s=>document.querySelector(s)?.innerText??'',selector),value=>value.includes(part),'Visible '+part);}
async function screenshot(name){
 await guard();
 const file=join(evidence,kind+'-'+name+'.png');await app.screenshot(file);
 result.shots.push({name,sha256:sha(file)});save();
}
const readOnlyNames=new Set(['agentTasks.list','botExecution.artifactQuality','botExecution.artifactHistory',
 'botExecution.executionFaults','botExecution.attemptOutcomes']);
async function readOnly(name,...args){assert(readOnlyNames.has(name));await guard();return app.invoke(name,...args);}
async function start(name){
 const wrapper=realpathSync(join(root,'launch.sh'));
 app=await openElectron({userData,executable:wrapper,cwd:repo,inspectMain:true,env:guardedEnv});
 owner=who(app.processId);assert.equal(owner.state,'running');
 target=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
 dbIdentity=identity(database);
 const launch=await app.mainEvaluate(expression(targetId=>{
  const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
  return {pid:process.pid,exe:process.execPath,home:process.env.HOME,cli:process.env.SMARTDD_CLI_HOME,userData:E.app.getPath('userData'),
   packaged:E.app.isPackaged,url:E.webContents.fromDevToolsTargetId(targetId)?.getURL(),
   switches:process.argv.filter(a=>/^--(?:proxy|host-resolver|remote-debugging)/.test(a)),updateDisabled:process.env.DISABLE_AUTOUPDATER,
   displays:E.screen.getAllDisplays().map(d=>d.bounds),windows:E.BaseWindow.getAllWindows().map(w=>({visible:w.isVisible(),bounds:w.getBounds()}))};
 },target),{label:'a033-verified-private-instance',synchronous:true});
 assert.equal(launch.pid,owner.pid);assert.equal(realpathSync(launch.exe),exe);assert.equal(launch.home,home);assert.equal(launch.cli,cli);
 assert.equal(launch.userData,userData);assert.equal(launch.packaged,true);assert.equal(launch.url,trusted);assert.equal(launch.updateDisabled,'1');
 assert(launch.switches.includes('--proxy-server=http://127.0.0.1:1'));
 assert(launch.switches.includes('--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'));
 assert(launch.switches.includes('--remote-debugging-address=127.0.0.1'));
 const port=Number(launch.switches.find(a=>a.startsWith('--remote-debugging-port='))?.split('=')[1]);
 assert(Number.isSafeInteger(port)&&port>1024);
 assert(launch.windows.some(w=>w.visible&&launch.displays.some(d=>w.bounds.x<d.x+d.width&&d.x<w.bounds.x+w.bounds.width&&w.bounds.y<d.y+d.height&&d.y<w.bounds.y+w.bounds.height)));
 current={name,owner,port,target,dbIdentity,launch,http:[]};result.sessions.push(current);save();
 console.log('ACTUAL',JSON.stringify({name,pid:owner.pid,port,target,root,launch:launch.windows}));
 await guard();await app.cdp('Network.enable');
 app.onCDP('Network.requestWillBeSent',event=>{
  const u=new URL(event.request.url);
  if(u.protocol==='http:'||u.protocol==='https:')current.http.push({origin:u.origin,method:event.request.method});
 });
 await app.waitFor('Boolean(document.querySelector("[data-testid=nav-home]") && window.electronAPI)',12000);
}
const closedPort=port=>new Promise((resolve,reject)=>{
 const s=createConnection({host:'127.0.0.1',port});
 s.setTimeout(2000,()=>{s.destroy();reject(Error('Port close audit timed out'));});
 s.on('connect',()=>{s.destroy();reject(Error('Original debug port still listening'));});
 s.on('error',error=>error.code==='ECONNREFUSED'?resolve(error.code):reject(error));
});
async function stop(){
 if(!app)return;
 const a=app, session=current, pid=a.processId;
 try{
  assert(session);await guard();
  const tasks=await readOnly('agentTasks.list');
  assert.equal(tasks.filter(t=>['working','waiting'].includes(t.status)).length,0,'Never confirm native quit against active task');
  session.quit=await a.mainEvaluate(expression(owned=>{
   const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
   if(E.app.getPath('userData')!==owned)throw Error('Wrong own test instance');
   setTimeout(()=>E.app.quit(),80);return true;
  },userData),{label:'a033-quit-only-owned-instance',synchronous:true});
  session.exit=await a.waitForExit(25000);
  assert.deepEqual(session.exit,{pid,code:0,signal:null});
 }finally{
  writeFileSync(join(evidence,'instance-'+pid+'.log'),a.logs(),{mode:0o600});
  const targetErrors=a.rendererErrors;
  await a.close();
  app=undefined;
  if(session){
   session.rendererErrors=targetErrors;
   session.processAfter=who(pid);
   assert.equal(session.processAfter.state,'stopped');
   session.portAfter=await closedPort(session.port);assert.equal(session.portAfter,'ECONNREFUSED');
   session.noWal=!existsSync(database+'-wal')&&!existsSync(database+'-shm');
   assert(session.noWal);
   assert.deepEqual(session.http,[]);
   save();
  }
  current=undefined;
 }
}

const group='[data-testid="bot-group"]', details=group+' .wy-bot-work-detail';
const pane=details+' .wy-bot-work-pane', tabs='nav[aria-label="团队工作四页签"] button[role=tab]';
const scope={projectId,teamId,workId:seed.workId,workRunId:seed.workRunId};
const qa=seed.review.qa, targetRef=seed.candidate.ref;
const productLabel=kind==='BLOCKED'?'受阻':'不通过';
const currentReason=kind==='BLOCKED'?'实际证据/环境受阻':'当前目标有明确独立失败';
const byChild=(selector,childText)=>click({selector,childSelector:'strong',childText});
async function enter(){
 await click({selector:'[data-testid="nav-home"]'});
 await click({selector:'[data-testid="sidebar-project"][data-project-id='+JSON.stringify(projectId)+'] [data-testid="sidebar-project-team"]'});
 await textAt(group+' header h1',seed.teamName);
 await byChild(group+' .wy-bot-work-list button',seed.title);
 await textAt(details+' .wy-bot-detail-head h2',seed.title);
 await textAt(details+' .wy-bot-detail-head','Work '+seed.workId.slice(0,12));
}
async function go(){
 await enter();
 await btn('成果',tabs);
 await textAt(pane,'当前成果与交付质量判决');
 await textAt(pane,'当前必要成果或质量门尚未齐备，不得交付');
 await byChild(pane+' button','out · implementation');
 const selected=await until(()=>obs((selector,ref,qa)=>{
  const el=document.querySelector(selector), selects=Array.from(el?.querySelectorAll('select')??[]);
  const values=selects.flatMap(select=>Array.from(select.options).map(option=>({value:option.value,label:option.textContent?.trim(),selected:option.selected})));
  const gates=Array.from(el?.querySelectorAll('.wy-bot-checklist > div')??[]).map(e=>e.innerText?.trim());
  return {values,gate:gates.find(e=>e?.includes(qa)),artifactDigest:el?.innerText?.includes(ref.digest)===true,
   originalDiff:Array.from(el?.querySelectorAll('button')??[]).some(b=>b.textContent?.includes('查看成果 V1 原版本差异（只读）'))};
 },pane,targetRef,qa.receipt.id),v=>v.artifactDigest&&v.gate?.includes(targetRef.versionId),'Visible original V1 and current independent receipt');
 assert.deepEqual(selected.values,[{value:targetRef.versionId,label:'V1 · '+targetRef.digest.slice(0,12)+' 当前',selected:true}]);
 assert(selected.gate.includes(productLabel));
 assert(selected.gate.includes(currentReason));
 assert(selected.gate.includes(qa.report.versionId));
 assert(selected.gate.includes(qa.receipt.reviewerId));
 assert(selected.gate.includes(qa.evidence.id));
 const product=await readOnly('botExecution.artifactQuality',{scope,ref:targetRef});
 const exact=product.gates.find(g=>g.key===qa.key);
 assert.equal(exact.receiptId,qa.receipt.id);assert.equal(exact.status,kind);
 assert.equal(exact.targetVersionId,targetRef.versionId);assert.equal(exact.reportVersionId,qa.report.versionId);
 assert.equal(exact.reviewerInstanceId,qa.receipt.reviewerId);
 const faults=await readOnly('botExecution.executionFaults',scope);assert.deepEqual(faults,[]);
 const history=await readOnly('botExecution.artifactHistory',{scope,artifactId:targetRef.artifactId});
 assert.deepEqual(history.map(v=>({ref:v.ref,current:v.current,commit:v.gitProof?.commitSha})),[{ref:targetRef,current:true,commit:seed.candidate.commit}]);
 step('actual-candidate-v1-gate',{selected,exact,faults});
 await screenshot('01-exact-v1-and-independent-gate');

 if(selected.originalDiff){
  await btn('查看成果 V1 原版本差异（只读）',pane+' button');
  const diff=await until(()=>obs((sha,base)=>{
   const el=document.querySelector('[data-testid="bot-artifact-diff"]');
   return {seen:!!el,text:el?.innerText??'',exactCommits:el?.querySelector('.agent-diff-message')?.getAttribute('title')===base+' → '+sha};
  },seed.candidate.commit,seed.candidate.base),v=>v.seen&&v.exactCommits&&v.text.includes('基于已封存成果的原 Git 提交，只读'),'Read-only exact Git diff pane');
  step('actual-git-diff',{...diff,text:diff.text.slice(0,4500),commitFromArtifact:seed.candidate.commit});
  await screenshot('02-original-v1-git-diff');
  const available=await obs(()=>Array.from(document.querySelectorAll('button')).filter(b=>b.getBoundingClientRect().width>0).map(b=>b.getAttribute('aria-label')));
  if(available.includes('关闭差异面板'))await click({selector:'button[aria-label="关闭差异面板"]'});
 }
 await btn('任务',tabs);
 await textAt(pane,'实际派发与交接');
 await byChild(pane+' button','qa');
 await textAt(pane,qa.actor.taskId);
 await textAt(pane,'本次成果及复核记录');
 const reviewSummary=pane+' .wy-bot-review-record summary';
 await until(()=>obs((s,label)=>Array.from(document.querySelectorAll(s)).some(e=>e.textContent?.includes('原独立复核收据')&&e.textContent?.includes(label)),reviewSummary,productLabel),Boolean,'Original QA review summary');
 await click({selector:reviewSummary,text:(await obs(s=>Array.from(document.querySelectorAll(s)).find(e=>e.textContent?.includes('原独立复核收据'))?.textContent?.trim(),reviewSummary))});
 const record=await until(()=>obs((s,id)=>Array.from(document.querySelectorAll(s)).map(e=>e.innerText?.trim()).find(e=>e?.includes(id)),pane+' .wy-bot-review-record[open]',qa.receipt.id),Boolean,'Expanded original QA receipt');
 assert(record.includes(qa.receipt.reviewerId)&&record.includes(qa.report.versionId)&&record.includes(targetRef.versionId)&&record.includes(productLabel));
 if(kind==='FAIL')assert(record.includes(qa.findings[0].id)&&record.includes(qa.findings[0].description));
 const actualQA=await readOnly('botExecution.attemptOutcomes',{scope,attemptId:qa.attemptId});
 assert(actualQA.recordedReviews.some(r=>r.id===qa.receipt.id&&r.verdict===kind));
 const reportLine='report · V1 · 当前版本 · '+qa.report.digest.slice(0,12);
 await textAt(pane,reportLine.split(' · ')[0]);
 await click({selector:pane+' details summary',text:reportLine});
 await textAt(pane,qa.detail);
 step('actual-qa-report-and-receipt',{record,independentRole:qa.receipt.reviewerId,reportLine,originalReason:qa.detail,attemptId:qa.attemptId});
 await screenshot('03-exact-qa-report-and-receipt');

 const overview=await obs(selector=>{
  const el=document.querySelector(selector),all=Array.from(el?.querySelectorAll('button')??[]);
  return {visibleText:el?.innerText??'',actionLabels:all.map(b=>b.getAttribute('aria-label')||b.textContent?.trim()).filter(Boolean)};
 },details);
 assert(!overview.visibleText.includes('执行故障：'));
 assert(!overview.actionLabels.some(label=>/授权一次有界返工|重新复核|重新审核/.test(label)));
 if(kind==='BLOCKED'){
  assert(!overview.visibleText.includes('当前目标有明确独立失败'));
  assert(!overview.visibleText.includes('新版须接受当前必要独立复核'));
 }
 await click({selector:details+' button[aria-label="工作信息"]'});
 await textAt(details,'控制原因（真实宿主决策）');
 const continuation=await obs(s=>{
  const buttons=Array.from(document.querySelector(s)?.querySelectorAll('button')??[]);
  return buttons.filter(b=>['暂停','继续','取消并等待原收尾'].includes(b.textContent?.trim())).map(b=>({label:b.textContent?.trim(),disabled:b.disabled}));
 },details);
 assert(continuation.some(b=>b.label==='继续'&&b.disabled));
 step('available-entry-remains-guarded',{actionLabels:overview.actionLabels,continuation,observedFailureCycle:qa.count,executedReviewRetry:false});
 await screenshot('04-guarded-user-entry');
}

try{
 await start('same-approved-sha-'+kind.toLowerCase());
 await go();
 result.passed=true;
}catch(error){
 result.failure={message:String(error?.message??error),stack:String(error?.stack??'')};
 process.exitCode=1;save();
 if(app&&current)try{await screenshot('failure');}catch(error){result.screenshotError=String(error);}
}finally{
 if(app)try{await stop();}catch(error){result.cleanupError=String(error);process.exitCode=1;}
 try{
  const closed=inspect();saveJSON('closed-'+kind,closed);
  const {run:beforeRun,...before}=preflight,{run:afterRun,...after}=closed;
  assert.deepEqual(after,before,'Original proof, attempts, receipts, author V1, failure cycle, credentials and project files');
  result.businessRowsRetained=true;result.hostLifecycle={beforeRun,afterRun};
 }catch(error){result.closedAuditError=String(error);process.exitCode=1;}
 save();
}
