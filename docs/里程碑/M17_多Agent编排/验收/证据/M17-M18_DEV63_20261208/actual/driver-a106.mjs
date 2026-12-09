import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,realpathSync,writeFileSync,statSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),common=realpathSync(join(root,'..'));
assert(root.endsWith('/DEV63-A106-offline')&&root.startsWith('/private/tmp/willyou-bot-development.'));
assert.equal(process.env.A106_OFFLINE_UI_APPROVED,'DEV60-a106-failed-work-cancel-only');
assert.equal(typeof WebSocket,'function');assert.equal(typeof fetch,'function');
const outputName=process.argv[2],packageInput=JSON.parse(readFileSync(join(root,'package-input.json'),'utf8'));
assert(/^[A-Za-z0-9_-]{1,100}$/.test(outputName));assert.equal(packageInput.releaseName,'DEV60-release');assert.equal(packageInput.sourceName,'DEV60-source');
const pack=realpathSync(join(common,packageInput.sourceName)),executable=realpathSync(join(common,packageInput.releaseName,'mac-arm64/WillYou.app/Contents/MacOS/WillYou')),asar=realpathSync(join(common,packageInput.releaseName,'mac-arm64/WillYou.app/Contents/Resources/app.asar')),manifest=realpathSync(join(common,packageInput.sourceName+'-manifest.json')),out=join(root,outputName),sha=bytes=>createHash('sha256').update(bytes).digest('hex');
assert(!existsSync(out)&&out.startsWith(root+'/')&&pack.startsWith(common+'/')&&executable.startsWith(common+'/')&&asar.startsWith(common+'/'));
assert.equal(sha(readFileSync(asar)),packageInput.asarSHA256);assert.equal(sha(readFileSync(manifest)),packageInput.manifestSHA256);assert.equal(sha(readFileSync(executable)),packageInput.executableSHA256);
assert.equal(sha(readFileSync(join(dirname(asar),'native/willyou-files'))),packageInput.nativeFilesSHA);
assert.equal(sha(readFileSync(join(dirname(asar),'native/willyou-process-identity'))),packageInput.nativeProcessIdentitySHA);
const ready=JSON.parse(readFileSync(join(root,'ready.json'),'utf8')),seed=JSON.parse(readFileSync(join(root,'immutable.json'),'utf8')),f=JSON.parse(readFileSync(join(root,'precondition.json'),'utf8'));
assert.equal(sha(readFileSync(join(root,'immutable.json'))),ready.immutableReceiptSHA256);assert.equal(sha(readFileSync(join(root,'precondition.json'))),seed.sourceEvidenceSHA256);assert(ready.safeClosedPrecondition&&seed.safeClosedEPrerequisite&&Object.values(seed.zeroCounts).every(v=>v===0));assert.equal(ready.sourceManifestSHA256,packageInput.manifestSHA256);assert.equal(ready.observedPackageSHA256,packageInput.asarSHA256);
const rebase=JSON.parse(readFileSync(join(root,'rebaseline-after-first.json'),'utf8'));assert(rebase.oldFixedExact&&rebase.zeroCancellation&&rebase.firstInputsExcludedCancel);const aRoot='/private/tmp/willyou-a106-dev60-v4tr70',data=realpathSync(ready.fixtureRoot),home=realpathSync(join(root,'reopen-home')),database=join(data,'smartdd.db');assert.equal(data,aRoot+'/tmp/case-W2fauX/userData');assert.equal(home,root+'/reopen-home');ready.exactActualIsolation={HOME:home,TMPDIR:join(root,'reopen-tmp'),XDG_CONFIG_HOME:join(root,'reopen-config'),XDG_CACHE_HOME:join(root,'reopen-cache'),XDG_DATA_HOME:join(root,'reopen-data')};assert.equal(readdirSync(home).length,0);
assert.equal(sha(readFileSync(database)),rebase.dbSHA256);const walAbsent=()=>!existsSync(database+'-wal')&&!existsSync(database+'-shm');assert(walAbsent());
for(const key of ['HOME','TMPDIR','XDG_CONFIG_HOME','XDG_CACHE_HOME','XDG_DATA_HOME']){const p=realpathSync(ready.exactActualIsolation[key]);assert(p.startsWith(root+'/reopen-'));assert.equal(readdirSync(p).length,0);}
mkdirSync(out,{mode:0o700});const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const result={schema:1,kind:'A106 actual DEV60 packaged isolated UI, read exact W1 failure/W2 delivered and one explicit local cancellation of paused synthetic W1 only; no provider/native/new execution',startedAt:new Date().toISOString(),executable,asarSHA256:packageInput.asarSHA256,manifestSHA256:packageInput.manifestSHA256,steps:[],inputs:[],launches:[],exits:[],driverErrors:[],precheck:{db:database,sha:rebase.dbSHA256}};
let app,instance=0,userData,ownedTarget=null,ownedStart=null;
async function assertOwned(){assert(app&&ownedTarget);const current=await app.cdp('Target.getTargetInfo');assert.equal(current.targetInfo.targetId,ownedTarget.targetId);assert.equal(current.targetInfo.url,ownedTarget.url);assert.equal(execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),ownedStart);assert.equal(await app.evaluate('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))'),true);}
const save=()=>writeFileSync(join(out,'result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});
function expression(fn,...args){const source='('+fn.toString()+')('+args.map(a=>JSON.stringify(a)).join(',')+')';new Function('return '+source);return source;}
function locate(spec){
  const text=el=>(el.textContent||'').trim();
  let els=Array.from(document.querySelectorAll(spec.selector));
  if(spec.text!==undefined)els=els.filter(el=>spec.prefix?text(el).startsWith(spec.text):text(el)===spec.text);
  if(spec.strong!==undefined)els=els.filter(el=>[...el.querySelectorAll('strong')].some(x=>text(x)===spec.strong));
  if(spec.contains!==undefined)els=els.filter(el=>(el.innerText||text(el)).includes(spec.contains));
  if(spec.label!==undefined)els=els.filter(el=>(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===spec.label);
  if(spec.strong!==undefined)els=els.filter(el=>(el.querySelector('strong')?.textContent||'').trim()===spec.strong);
  els=els.filter(el=>el.getClientRects().length&&el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0);
  const el=els[spec.index??0];if(!el)return {found:false,count:els.length};
  const r=el.getBoundingClientRect(),cx=r.x+r.width/2,cy=r.y+r.height/2,x=cx,y=cy;
  // A real clickable point in the currently clipped control is enough:
  // never assign scrollTop or DOM input values.
  const points=[.5,.22,.78].flatMap(f=>[.5,.25,.75].map(g=>[r.x+r.width*g,r.y+r.height*f]));
  for(const [x,y] of points){
    const hit=document.elementFromPoint(x,y);
    if(x>=1&&x<innerWidth-1&&y>=1&&y<innerHeight-1&&hit&&(el===hit||el.contains(hit))){
      const style=getComputedStyle(el);let visible=style.visibility==='visible'&&Number(style.opacity)>0;
      for(let p=el.parentElement;visible&&p;p=p.parentElement)if(Number(getComputedStyle(p).opacity)===0)visible=false;
      return {found:true,clickable:visible&&!el.disabled,x,y,hover:!visible,count:els.length,text:text(el).slice(0,250),value:el.value,checked:el.checked,tag:el.tagName};
    }
  }
  let scroll=el.parentElement;
  while(scroll){const s=getComputedStyle(scroll);if(/auto|scroll/.test(s.overflowY)&&scroll.scrollHeight>scroll.clientHeight+1)break;scroll=scroll.parentElement;}
  scroll=scroll||document.scrollingElement;
  if(!scroll)return {found:true,clickable:false,reason:'visibility'};
  const b=scroll.getBoundingClientRect(),left=Math.max(0,b.left),right=Math.min(innerWidth,b.right),top=Math.max(0,b.top),bottom=Math.min(innerHeight,b.bottom);
  const sx=(left+right)/2,sy=(top+bottom)/2;
  return {found:true,clickable:false,scroll:{x:sx,y:sy,delta:y<top+46?-Math.max(110,Math.min(600,top-y+100)):y>bottom-46?Math.max(110,Math.min(600,y-bottom+100)):y>sy?Math.min(220,Math.max(75,r.bottom-sy)):-Math.min(220,Math.max(75,sy-r.top))},count:els.length,text:text(el).slice(0,250),reason:'occluded or offscreen'};
}
const by=(selector,text,extra={})=>({selector,...(text===undefined?{}:{text}),...extra});
const button=(text,scope='')=>by(scope+' button',text);
const field=(label,tag='input',scope='')=>({selector:scope+' label '+tag,label});
const has=spec=>app.evaluate(expression(locate,spec)).then(x=>x.found);
async function reveal(spec){
  const end=Date.now()+15_000;let last;
  while(Date.now()<end){
    last=await app.evaluate(expression(locate,spec));
    if(last.clickable){await assertOwned();return last;}
    if(last.hover){await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});}
    if(last.scroll?.delta){await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:last.scroll.x,y:last.scroll.y,deltaX:0,deltaY:last.scroll.delta});}
    await pause(120);
  }
  throw Error('UI element unavailable '+JSON.stringify(spec)+' last='+JSON.stringify(last));
}
async function click(spec){
 const p=await reveal(spec);await assertOwned();
 await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
 const actual=await app.evaluate(expression(locate,spec));assert(actual.clickable&&Math.abs(actual.x-p.x)<3&&Math.abs(actual.y-p.y)<3,'UI element moved after hover');
 result.inputs.push({instance,kind:'click',spec,actual,target:ownedTarget.targetId});
 await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:actual.x,y:actual.y});
 await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:actual.x,y:actual.y});
 return actual;
}
async function until(fn,expected,label){
  let value;const start=Date.now();do{value=await fn();if(expected(value))return value;await pause(100);}while(Date.now()-start<10000);
  throw Error('actual state timeout '+label+': '+JSON.stringify(value));
}
async function wait(spec,ms=12_000){await app.waitFor('('+expression(locate,spec)+').found===true',ms);}
async function expectText(text){await app.waitFor('document.body.innerText.includes('+JSON.stringify(text)+')',12_000);}
async function shot(name){await app.screenshot(join(out,name+'.png'));}
const sql=(statement)=>{const raw=execFileSync('/usr/bin/sqlite3',['-readonly','-json',join(userData,'smartdd.db'),statement],{encoding:'utf8',timeout:10000}).trim();return raw?JSON.parse(raw):[];};
async function boot(label,data,home){
  instance++;userData=data;mkdirSync(data,{recursive:true,mode:0o700});mkdirSync(home,{recursive:true,mode:0o700});
  app=await openElectron({userData,executable,cwd:pack,inspectMain:true,env:{HOME:home,SMARTDD_CLI_HOME:home,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',SMARTDD_USER_DATA:userData,XDG_CONFIG_HOME:ready.exactActualIsolation.XDG_CONFIG_HOME,XDG_DATA_HOME:ready.exactActualIsolation.XDG_DATA_HOME,XDG_CACHE_HOME:ready.exactActualIsolation.XDG_CACHE_HOME,TMPDIR:ready.exactActualIsolation.TMPDIR,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,DISABLE_AUTOUPDATER:'1',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1'}});
  const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()}))}})()",{label:'private-app-identity',synchronous:true});
  assert.equal(info.pid,app.processId);assert.equal(realpathSync(info.exec),realpathSync(executable));assert.equal(info.data,data);assert.equal(info.packaged,true);
  ownedTarget=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(ownedTarget.type,'page');assert(ownedTarget.url.startsWith('file:')&&ownedTarget.url.includes('/'+packageInput.releaseName+'/mac-arm64/WillYou.app/Contents/Resources/app.asar/out/renderer/index.html'));ownedStart=execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();const isolated=await app.mainEvaluate("({home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,data:process.env.SMARTDD_USER_DATA})",{label:'private-isolated-env',synchronous:true});assert.deepEqual(isolated,{home,cliHome:home,data});result.launches.push({label,info,isolated,sourceTarget:ownedTarget,os:ownedStart,observedViewport:await app.evaluate('({width:innerWidth,height:innerHeight})')});save();
}
async function quit(label){
  if(!app)return;
  const current=app,identity=userData;
  const summaries=await current.invoke('agentTasks.list');const status=summaries.map(t=>({taskId:t.taskId,status:t.status}));
  result.quitPreflights??=[];result.quitPreflights.push({label,status});save();
  if(status.some(t=>['working','waiting'].includes(t.status))){
    result.exits.push({label,requestError:'Native active-task quit confirmation would be required; not attempted',exit:null,rendererErrors:current.rendererErrors});
    await current.close();app=undefined;save();throw Error('Owned cleanup only; normal quit precondition not verified');
  }
  let reqError=null,exit=null;
  try{await current.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(identity)+")throw Error('Own App only');setTimeout(()=>E.app.quit(),50);return true})()",{label:'private-normal-quit'});}catch(error){reqError=String(error);}
  try{exit=await current.waitForExit(25000);}catch(error){reqError=(reqError||'')+String(error);await current.close();}
  writeFileSync(join(out,'instance-'+instance+'.log'),current.logs(),{mode:0o600});
  result.exits.push({label,requestError:reqError,exit,rendererErrors:current.rendererErrors});
  await current.close();app=undefined;save();assert.equal(exit?.code,0,'original isolated normal exit failed');assert.equal(exit?.signal,null);
}
async function record(id,label,fn){
  try{const details=await fn();result.steps.push({id,label,state:'observed-pass',details});save();return true;}
  catch(error){result.steps.push({id,label,state:'observed-fail',message:String(error),stack:error.stack});if(app)try{await shot('failure-'+result.steps.length);}catch{};save();return false;}
}

const w1=f.work1,w2=f.independentWork2;
const q={...Object.fromEntries(Object.keys(seed.zeroCounts).filter(t=>t!=='ai_run_configs').map(t=>[t,'SELECT count(*) FROM '+t])),
activeNativeRuns:"SELECT count(*) FROM capability_runs WHERE ended_at IS NULL",openOrUnknownTurns:"SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')",pendingDelegations:"SELECT count(*) FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')",unresolvedAdmissions:"SELECT count(*) FROM bot_admissions WHERE state IN ('queued','claimed','unknown')",unresolvedBudgets:"SELECT count(*) FROM bot_budget_operations WHERE state IN ('reserved','issued','unknown')",unsettledAttempts:"SELECT count(*) FROM bot_execution_attempts WHERE settled_at IS NULL OR state IN ('unknown','prepared','waiting-resource','active','dispatching','dispatched')",unknownResultRows:"SELECT count(*) FROM bot_actual_results WHERE state='unknown'",uncommittedContentOperations:"SELECT count(*) FROM bot_content_operations WHERE state='prepared'",runningProfileProbes:"SELECT count(*) FROM bot_native_profile_probes WHERE state='running'",preparedLaunches:"SELECT count(*) FROM bot_launch_preparations WHERE state='prepared'",pendingAssignableNodes:"SELECT count(*) FROM bot_plan_nodes n JOIN bot_work_runs r ON r.id=n.work_run_id WHERE r.state IN ('running','waiting','needs-user') AND n.state='pending'"};
const readAt=(statement,closed=false)=>{const p=closed?pathToFileURL(database).href+'?mode=ro&immutable=1':database;const raw=execFileSync('/usr/bin/sqlite3',['-readonly','-json',p,statement],{encoding:'utf8',maxBuffer:15*1024*1024,timeout:10000}).trim();return raw?JSON.parse(raw):[];};
const rows=(t,closed=false)=>readAt('SELECT * FROM '+t+' ORDER BY rowid',closed);
function countSafety(closed=false){const s=Object.fromEntries(Object.entries(q).map(([k,v])=>[k,Object.values(readAt(v,closed)[0])[0]]));assert(Object.values(s).every(v=>v===0),JSON.stringify(s));return s;}
const fixedTables=['bot_works','bot_requirement_revisions','bot_work_confirmations','bot_plan_revisions','bot_plan_nodes','bot_execution_attempts','bot_artifacts','bot_artifact_versions','bot_review_receipts','bot_operation_evidence','bot_actual_results','bot_handoffs','bot_work_actor_bindings','bot_budget_revisions','bot_budget_operations','bot_admissions','bot_member_queue_order','bot_native_profile_probes','agent_tasks','agent_delegation_attempts','agent_turns','agent_items','agent_delegations','capability_runs','app_secrets','ai_providers','ai_profiles','bot_launch_preparations'];
function snapshot(closed=false){return Object.fromEntries(fixedTables.map(t=>{const rs=rows(t,closed);return [t,{count:rs.length,sha256:sha(Buffer.from(JSON.stringify(rs)))}];}));}
const appendSnapshot=(closed=false)=>Object.fromEntries(['bot_work_runs','bot_work_decisions','bot_work_events','agent_events','bot_content_operations','ai_run_configs'].map(t=>[t,rows(t,closed)]));
function physical(){const objects=seed.originalArtifacts.map(a=>{const p=realpathSync(a.physicalObject);assert(p.startsWith(data+'/'));const bytes=readFileSync(p);assert.equal(sha(bytes),a.digest);return {path:p,sha256:sha(bytes),length:bytes.length};});const source=seed.originalFailedRawItem;const r=readAt("SELECT * FROM agent_items WHERE item_id='"+source.item_id+"'",!app);assert.equal(r.length,1);return {objects,failedRawRowHash:sha(Buffer.from(JSON.stringify(r[0])))};}
function checkBootstrap(before,after){
 // Real first App startup may install precisely six official templates and migrate
 // existing two synthetic profile metadata rows; this is not a Work action.
 assert.deepEqual(after.bot_content_operations.slice(0,before.bot_content_operations.length),before.bot_content_operations);
 const added=after.bot_content_operations.slice(before.bot_content_operations.length);const expected=['manager','product','primary-architect','independent-architect','developer','qa'];
 assert(added.length===0||added.length===6);
 const origins=[];
 for(const o of added){assert.equal(o.owner_kind,'template');assert.equal(o.project_id,null);assert.equal(o.state,'committed');const t=readAt("SELECT id,origin_json FROM bot_templates WHERE id='"+o.owner_id+"'")[0];const origin=JSON.parse(t.origin_json);assert(origin.kind==='official'&&origin.seedKey.startsWith('ai-software-development/'));origins.push(origin.seedKey.split('/').at(-1));}
 if(added.length)assert.deepEqual(origins.sort(),expected.sort());
 assert((after.ai_run_configs.length===0||after.ai_run_configs.length===2)&&after.ai_run_configs.every(r=>['fixture-qualified','fixture-unverified'].includes(r.profile_id)&&r.provider_id===null&&r.models==='[]'&&r.default_model===null));
 for(const t of ['bot_work_runs','bot_work_decisions','bot_work_events'])assert.deepEqual(after[t],before[t],t);
 // AgentStore may append harmless startup scaffolding for previous synthetic
 // tasks, verify no new business turn/run/receipt: their protected rows are exact.
 return {addedOfficialOperations:added.map(a=>({id:a.id,ownerId:a.owner_id})),origins,syntheticConfigs:after.ai_run_configs.map(r=>({profileId:r.profile_id,source:r.source,providerId:r.provider_id,loggedOut:r.logged_out}))};
}
const runScope=w=>({projectId:w.projectId,teamId:w.teamId,workId:w.workId,workRunId:w.runId});
const pane=()=>app.evaluate(expression(function(){const p=document.querySelector('.wy-bot-work-pane');if(!p)return null;return {title:p.querySelector('h3')?.innerText,body:p.innerText.slice(0,42000),statuses:[...p.querySelectorAll('.wy-bot-status')].map(e=>({state:e.dataset.state,label:e.innerText})),buttons:[...p.querySelectorAll('button')].map(b=>({text:b.innerText.trim(),disabled:b.disabled}))};}));
async function openWork(w,state){const row='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(w.projectId)+']';await click(by('[data-testid=nav-home]'));await wait(by(row+' [data-testid=sidebar-project-team]'));await click(by(row+' [data-testid=sidebar-project-team]'));await wait(by('[data-testid=bot-group]'));await click(by('.wy-bot-work-list button',w.title,{prefix:true}));await wait(by('h2',w.title));const work=await app.invoke('botWorks.get',w.scope);assert.equal(work.run.id,w.runId);assert.equal(work.run.state,state);return {workId:work.id,runId:work.run.id,state:work.run.state,title:w.title};}
async function actualOriginalFailure(){
 await click(by('button[role=tab]','任务'));await expectText('实际派发与交接');
 const sc=runScope(w1),attempts=await app.invoke('botExecution.attempts',sc);assert.equal(attempts.length,1);assert.equal(attempts[0].id,w1.author.attemptId);assert(!attempts.some(a=>a.nodeKey==='dependent'));assert.equal(attempts[0].actual.taskId,w1.author.taskId);assert.equal(attempts[0].actual.turnId,w1.author.source.turnId);
 await click(by('.wy-bot-work-pane button',undefined,{strong:'one'}));await expectText(w1.author.taskId);
 const timeline=await app.invoke('botExecution.attemptTimeline',{scope:sc,attemptId:w1.author.attemptId});const item=timeline.items.find(x=>x.itemId===ready.originalKnownFailItem);assert(item&&item.state==='failed'&&item.fields.some(a=>a.label==='退出码'&&a.text==='3'));assert.equal(timeline.turnId,w1.author.source.turnId);
 const success=timeline.items.find(x=>x.type==='assistant_message'&&x.text.includes('All checks passed'));assert(success);await expectText('All checks passed');await expectText('退出码');await expectText('"pass":false');
 await reveal(by('.wy-bot-work-pane .wy-bot-real-message',undefined,{contains:'退出码'}));await shot('actual-original-command-exit3-and-contradictory-text');
 const p=await pane();assert(p.body.includes('All checks passed')&&p.body.includes('退出码'));return {attempt:attempts[0],realRaw:{itemId:item.itemId,fields:item.fields,text:item.text,state:item.state},realControlledSuccessText:success.text,visible:p};
}
async function actualW1QualityAndDependency(){
 const sc=runScope(w1);await click(by('button[role=tab]','计划'));await expectText('当前计划');
 const plan=await app.invoke('botPlans.nodes',sc);const dep=plan.find(n=>n.nodeKey==='dependent');assert(dep&&dep.state==='pending'&&dep.dependencies.includes('one'));await expectText('dependent');await shot('actual-frozen-dependent-unissued');
 await click(by('button[role=tab]','成果'));await expectText('当前必要成果或质量门尚未齐备，不得交付。');const ready=await app.invoke('botExecution.deliveryReadiness',sc);assert.equal(ready.ready,false);assert.equal(ready.nodes.find(n=>n.nodeKey==='one').status,'FAIL');assert.equal(ready.nodes.find(n=>n.nodeKey==='dependent').status,'NOT_EXECUTED');
 const q=await app.invoke('botExecution.artifactQuality',{scope:sc,ref:w1.author.artifact});assert(q.validation.some(v=>v.status==='FAIL'&&v.evidenceIds.includes(w1.author.checkEvidence.id)));
 await click(by('.wy-bot-work-pane button',undefined,{strong:'out · document'}));await expectText(w1.author.artifact.digest);
 const orig=await app.invoke('botExecution.artifact',{scope:sc,ref:w1.author.artifact});assert.deepEqual(orig.ref,w1.author.artifact);assert.equal(sha(Buffer.from(orig.markdown)),w1.author.artifact.digest);
 const p=await pane();assert(p.statuses.some(x=>x.state==='FAIL'));await reveal(by('.wy-bot-work-pane .wy-bot-checklist > div',undefined,{contains:'真实验证证据'}));await shot('actual-failed-own-evidence-not-delivery');return {actualPlan:plan,quality:q,readiness:ready,original:orig.ref,visible:p};
}
async function actualIndependentW2(){
 await click(by('button[role=tab]','成果'));await expectText('原负责人交付回执及安全收尾已核。');
 const sc=runScope(w2),ready=await app.invoke('botExecution.deliveryReadiness',sc);assert(ready.ready&&ready.delivery.state==='delivered');assert.equal(ready.delivery.id,w2.deliveryReceipt.receiptId);assert.equal(ready.nodes.find(n=>n.nodeKey==='one').status,'PASS');
 await click(by('.wy-bot-work-pane button',undefined,{strong:'out · document'}));await expectText(w2.author.artifact.digest);const q=await app.invoke('botExecution.artifactQuality',{scope:sc,ref:w2.author.artifact});assert.equal(q.state,'PASS');
 const orig=await app.invoke('botExecution.artifact',{scope:sc,ref:w2.author.artifact});assert.equal(sha(Buffer.from(orig.markdown)),w2.author.artifact.digest);await reveal(by('.wy-bot-work-pane h4','原负责人交付汇总',{prefix:true}));await shot('actual-independent-w2-delivered');return {readiness:ready,quality:q,original:orig.ref};
}
const reason='A106：本次仅明确取消已知原工具失败的合成测试工作，保留原失败收据，等待安全收尾，不继续、不影响另一个已交付工作。';
async function actualCancel(){
 const label='控制原因（真实宿主决策）';await click(by('button[aria-label="工作信息"]'));await wait(field(label));
 const disabled=await app.evaluate(expression(function(){return [...document.querySelectorAll('button')].find(e=>e.innerText.trim()==='取消并等待原收尾')?.disabled??null;}));assert.equal(disabled,true);
 const spec=field(label);await click(spec);assert.equal(await app.evaluate(expression(function(label){return document.activeElement?.closest('label')?.querySelector(':scope > span')?.textContent.trim()===label;},label)),true);await assertOwned();result.inputs.push({instance,kind:'Input.insertText',label,text:reason,target:ownedTarget.targetId});await app.cdp('Input.insertText',{text:reason});
 await until(()=>app.evaluate(expression(locate,spec)),x=>x.found&&x.value===reason,'actual clear W1 cancel reason');await reveal(button('取消并等待原收尾'));await shot('actual-one-explicit-w1-cancel-intent');
 assert.equal(await app.evaluate(expression(function(label){return [...document.querySelectorAll('label')].find(e=>e.querySelector(':scope > span')?.textContent.trim()===label)?.querySelector('input')?.value;},label)),reason);
 assert.deepEqual(countSafety(),result.precheck.before);
 // exactly one real local UI decision for known paused private W1.
 await click(button('取消并等待原收尾'));
 const work=await until(()=>app.invoke('botWorks.get',w1.scope),x=>x.run?.state==='cancelled','actual W1 explicit cancel after safe old drain');
 assert.equal(work.run.id,w1.runId);const durable=readAt("SELECT state,ended_at FROM bot_work_runs WHERE id='"+w1.runId+"'")[0];assert(durable?.state==='cancelled'&&durable.ended_at!==null);const other=await app.invoke('botWorks.get',w2.scope);assert.equal(other.run.id,w2.runId);assert.equal(other.run.state,'delivered');
 await expectText('已取消');await shot('actual-w1-cancelled-after-original-drain');return {work,independent:other};
}
function verifyCancelled(old,now){
 const b1=old.bot_work_runs.find(r=>r.id===w1.runId),a1=now.bot_work_runs.find(r=>r.id===w1.runId);assert(b1&&a1);assert.equal(a1.state,'cancelled');assert(a1.ended_at);assert.equal(a1.version,b1.version+2);
 assert.deepEqual({...a1,state:b1.state,ended_at:b1.ended_at,version:b1.version},b1);
 assert.deepEqual(now.bot_work_runs.find(r=>r.id===w2.runId),old.bot_work_runs.find(r=>r.id===w2.runId));
 assert.equal(now.bot_work_decisions.length,old.bot_work_decisions.length+1);assert.deepEqual(now.bot_work_decisions.slice(0,-1),old.bot_work_decisions);
 const d=now.bot_work_decisions.at(-1),input=JSON.parse(d.input_json),receipt=JSON.parse(d.receipt_json);assert.equal(d.action,'cancel');assert.equal(d.work_run_id,w1.runId);assert.equal(input.reason,reason);assert.equal(receipt.pendingDrain,true);
 assert.deepEqual(now.bot_work_events.slice(0,old.bot_work_events.length),old.bot_work_events);
 const extra=now.bot_work_events.slice(old.bot_work_events.length);assert(extra.length>=2&&extra.every(x=>x.work_id===w1.workId&&x.work_run_id===w1.runId));
 assert(extra.some(x=>x.kind==='work-user-decision'&&x.authority==='local-user'&&x.causation_id===d.id));const drained=extra.find(x=>x.kind==='work-cancelled-after-drain'&&x.causation_id===d.id);assert(drained&&JSON.parse(drained.payload_json).proof.receiptId==='m14-cancel:'+d.id);
 assert(!extra.some(x=>/dispatch|launch|delivery|budget-issued/.test(x.kind)));
 assert.deepEqual(now.agent_events.slice(0,old.agent_events.length),old.agent_events);const aextra=now.agent_events.slice(old.agent_events.length),w1Tasks=seed.originalAttempts.filter(a=>a.work_id===w1.workId).map(a=>a.agent_task_id);const owned=[w1.leadTaskId,...w1Tasks];assert(aextra.every(x=>owned.includes(x.task_id)));
 assert.deepEqual(now.bot_content_operations,old.bot_content_operations);assert.deepEqual(now.ai_run_configs,old.ai_run_configs);
 return {decision:d,drain:drained,allNewWorkEvents:extra,newAgentEvents:aextra.map(x=>({taskId:x.task_id,type:x.event_type,seq:x.seq}))};
}
try{
 const before=countSafety(true),oldFixed=snapshot(true),oldAppend=appendSnapshot(true),orig=physical();result.precheck={...result.precheck,before,oldFixed,original:orig};save();
 await boot('A106 actual exact two isolated known terminal Work histories',data,home);
 assert.deepEqual(snapshot(),oldFixed);const started=appendSnapshot();result.bootstrap=checkBootstrap(oldAppend,started);result.afterStartup={safety:countSafety()};save();
 const nav1=await record('A106','exact original known-failure paused W1',()=>openWork(w1,'paused'));if(!nav1)throw Error('Stop dependent W1');
 const rawOk=await record('A106','real original exit3, transport completion/success words and unissued actual dependency',actualOriginalFailure);
 const gateOk=await record('A106','actual W1 frozen dependent pending and necessary FAIL/no delivery',actualW1QualityAndDependency);
 const nav2=await record('A106','exact independent W2 already delivered',()=>openWork(w2,'delivered'));if(!nav2)throw Error('Stop dependent W2');
 const w2Ok=await record('A106','actual W2 current original PASS and exact delivered receipt',actualIndependentW2);
 if(!(rawOk&&gateOk&&w2Ok))throw Error('Do not act after missing original observations');
 const back=await record('A106','actual return same W1 paused and eligible for local cancel only',()=>openWork(w1,'paused'));if(!back)throw Error('Stop before user action');
 const cancelled=await record('A106','one actual UI cancellation decision and verified original drain',actualCancel);if(!cancelled)throw Error('Do not reissue original cancel');
 result.afterCancel=verifyCancelled(started,appendSnapshot());assert.deepEqual(snapshot(),oldFixed);assert.deepEqual(physical(),orig);result.livePostcheck={safety:countSafety()};save();
 const returnW2=await record('A106','actual same independent W2 remains delivered after W1 cancel',async()=>{await openWork(w2,'delivered');return actualIndependentW2();});
 const stableAppend=appendSnapshot();assert.deepEqual(snapshot(),oldFixed);
 await quit('A106 exact normal quit after original cancelled Work');assert(walAbsent());result.postclose={safety:countSafety(true),fixed:snapshot(true),original:physical(),cancel:verifyCancelled(started,appendSnapshot(true))};assert.deepEqual(result.postclose.fixed,oldFixed);assert.deepEqual(result.postclose.original,orig);assert.deepEqual(appendSnapshot(true),stableAppend);
 result.localEPassed=returnW2;save();if(!returnW2)process.exitCode=1;
}catch(error){result.driverErrors.push({error:String(error),stack:error.stack});save();if(app){try{await shot('actual-failure');await quit('A106 exact cleanup');}catch(e){result.driverErrors.push({error:'cleanup '+e});}}process.exitCode=1;}
finally{if(app){await app.close();app=undefined;}result.finishedAt=new Date().toISOString();save();}
