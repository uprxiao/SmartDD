import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,statSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

// Only the one paused, exact private controlled A068 synthetic history. Read-only real App; no provider or native interactions.
const root=realpathSync(dirname(process.argv[1])),common=realpathSync(join(root,'..'));
assert(root.endsWith('/DEV58-A068-offline')&&root.startsWith('/private/tmp/willyou-bot-development.'));
assert.equal(process.env.A068_OFFLINE_UI_APPROVED,'DEV49-a068-single-paused-offline');
assert.equal(typeof WebSocket,'function');assert.equal(typeof fetch,'function');
const outputName=process.argv[2],receiptName='package-input.json',mode='a068-offline';
assert(/^[A-Za-z0-9_-]{1,100}$/.test(outputName));
const receiptPath=join(root,receiptName),packageInput=JSON.parse(readFileSync(receiptPath,'utf8'));
assert.equal(packageInput.releaseName,'DEV49-release');assert.equal(packageInput.sourceName,'DEV49-source');
const pack=realpathSync(join(common,packageInput.sourceName)),executable=realpathSync(join(common,packageInput.releaseName,'mac-arm64/WillYou.app/Contents/MacOS/WillYou')),
  asar=realpathSync(join(common,packageInput.releaseName,'mac-arm64/WillYou.app/Contents/Resources/app.asar')),
  manifest=realpathSync(join(common,packageInput.sourceName+'-manifest.json'));
const out=join(root,outputName),sha=bytes=>createHash('sha256').update(bytes).digest('hex');
assert(!existsSync(out)&&out.startsWith(root+'/')&&pack.startsWith(common+'/')&&executable.startsWith(common+'/')&&asar.startsWith(common+'/'));
assert.equal(sha(readFileSync(asar)),packageInput.asarSHA256);assert.equal(sha(readFileSync(manifest)),packageInput.manifestSHA256);assert.equal(sha(readFileSync(executable)),packageInput.executableSHA256);
if(packageInput.nativeFilesSHA)assert.equal(sha(readFileSync(join(dirname(asar),'native/willyou-files'))),packageInput.nativeFilesSHA);
if(packageInput.nativeProcessIdentitySHA)assert.equal(sha(readFileSync(join(dirname(asar),'native/willyou-process-identity'))),packageInput.nativeProcessIdentitySHA);
const ready=JSON.parse(readFileSync(join(root,'ready.json'),'utf8')),f=JSON.parse(readFileSync(join(root,'precondition.json'),'utf8')),immutable=JSON.parse(readFileSync(join(root,'immutable.json'),'utf8'));
assert.equal(sha(readFileSync(join(root,'immutable.json'))),ready.immutableReceiptSHA256);assert.equal(sha(readFileSync(join(root,'precondition.json'))),immutable.sourceEvidenceSHA256);
assert.equal(ready.root,f.fixtureRoot);assert.equal(ready.root,immutable.fixtureRoot);assert.equal(ready.dbSHA256,immutable.dbSHA256BeforeAndAfter);assert(ready.testWorkerExited&&ready.noFileHolder&&immutable.safeClosedDBPrerequisite);
const seedRoot='/private/tmp/willyou-a068-dev49-A1UIrz',data=realpathSync(ready.root),home=realpathSync(ready.exactActualIsolation.HOME),database=join(data,'smartdd.db');assert.equal(data,seedRoot+'/tmp/case-0KZiD8/userData');assert.equal(home,seedRoot+'/actual-home');assert.equal(readdirSync(home).length,0);assert.equal(sha(readFileSync(database)),ready.dbSHA256);assert(!existsSync(database+'-wal')&&!existsSync(database+'-shm'));
assert.equal(f.runId,immutable.work.id);assert.equal(f.workId,immutable.work.work_id);assert.equal(immutable.work.state,'paused');assert.equal(f.providerCalls,0);assert.equal(f.osNativeSpawnCount,0);
mkdirSync(out,{mode:0o700});const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const result={schema:1,kind:'Actual packaged M17 A068 read-only offline UI, original paused W1 with genuine host managed-turn cap and sealed V1 from controlled carrier; no provider or new business',startedAt:new Date().toISOString(),executable,asarSHA256:sha(readFileSync(asar)),manifestSHA256:sha(readFileSync(manifest)),steps:[],inputs:[],launches:[],exits:[],driverErrors:[],precheck:{db:database,sha:ready.dbSHA256}};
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

const q={activeNativeRuns:"SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL",nativeProcessRows:'SELECT count(*) n FROM capability_run_processes',openAgentTurns:"SELECT count(*) n FROM agent_turns WHERE status IN ('accepted','dispatching','started')",pendingDelegations:"SELECT count(*) n FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')",unresolvedBotAdmissions:"SELECT count(*) n FROM bot_admissions WHERE state IN ('queued','claimed','unknown')",unknownAttempts:"SELECT count(*) n FROM bot_execution_attempts WHERE state='unknown'",unsettledAttempts:'SELECT count(*) n FROM bot_execution_attempts WHERE settled_at IS NULL',activeOrQueuedDirectory:"SELECT count(*) n FROM agent_directory_queue WHERE state IN ('active','queued')",agentRequests:'SELECT count(*) n FROM agent_requests',resourceLeases:'SELECT count(*) n FROM capability_resource_leases WHERE ended_at IS NULL',activeGroupQuestionAdmissions:"SELECT count(*) n FROM bot_group_question_admissions WHERE state IN ('queued','claimed','unknown')",activeProfileProbes:"SELECT count(*) n FROM bot_native_profile_probes WHERE state='running'",preparedLaunches:"SELECT count(*) n FROM bot_launch_preparations WHERE state='prepared'",uncommittedContentOperations:"SELECT count(*) n FROM bot_content_operations WHERE state='prepared'",secrets:'SELECT count(*) n FROM app_secrets',providers:'SELECT count(*) n FROM ai_providers',pendingAssignableNodes:"SELECT count(*) n FROM bot_plan_nodes n JOIN bot_work_runs r ON r.id=n.work_run_id WHERE r.state IN ('running','waiting','needs-user') AND n.state='pending'"};
const readAt=(statement,closed=false)=>{const p=closed?pathToFileURL(database).href+'?mode=ro&immutable=1':database;const raw=execFileSync('/usr/bin/sqlite3',['-readonly','-json',p,statement],{encoding:'utf8',maxBuffer:15*1024*1024,timeout:10000}).trim();return raw?JSON.parse(raw):[];};
function countSafety(closed=false){const z=Object.fromEntries(Object.entries(q).map(([k,stmt])=>[k,readAt(stmt,closed)[0].n]));assert(Object.values(z).every(v=>v===0),JSON.stringify(z));assert.equal(z.pendingAssignableNodes,0);return z;}
const fixedTables=['bot_works','bot_work_runs','bot_requirement_revisions','bot_work_confirmations','bot_plan_revisions','bot_plan_nodes','bot_execution_attempts','bot_artifacts','bot_artifact_versions','bot_review_receipts','bot_operation_evidence','bot_actual_results','bot_handoffs','bot_work_actor_bindings','bot_budget_revisions','bot_budget_operations','bot_admissions','agent_tasks','agent_delegations','agent_delegation_attempts','agent_turns','agent_items','capability_runs','app_secrets','ai_providers'];
function snapshot(closed=false){const z={};for(const t of fixedTables){const rows=readAt('SELECT * FROM '+t+' ORDER BY rowid',closed);z[t]={rows:rows.length,sha256:sha(Buffer.from(JSON.stringify(rows)))};}
 assert.equal(readAt("SELECT count(*) n FROM bot_work_events WHERE kind IN ('work-delivery-requested','work-delivery-verified')",closed)[0].n,0);return z;}
const physical=()=>{const p=realpathSync(immutable.originalV1.physicalObject);assert(p.startsWith(data+'/'));const bytes=readFileSync(p);assert.equal(bytes.length,immutable.originalV1.physicalBytes);assert.equal(sha(bytes),immutable.originalV1.digest);return {path:p,sha256:sha(bytes),bytes:bytes.length};};
const scope=f.scope,runScope={projectId:f.projectId,teamId:f.teamId,workId:f.workId,workRunId:f.runId},ref=f.originalFrozenV1.ref;
const pane=()=>app.evaluate(expression(function(){const p=document.querySelector('.wy-bot-work-pane');if(!p)return null;return {title:p.querySelector('h3')?.innerText,body:p.innerText.slice(0,32000),statuses:[...p.querySelectorAll('.wy-bot-status')].map(e=>({state:e.dataset.state,label:e.innerText})),buttons:[...p.querySelectorAll('button')].map(b=>({text:b.innerText.trim(),disabled:b.disabled}))};}));
const budgetCard=()=>app.evaluate(expression(function(){const p=[...document.querySelectorAll('.wy-bot-card')].find(e=>e.querySelector('h3')?.textContent==='Work 预算');if(!p)return null;return {text:p.innerText,buttons:[...p.querySelectorAll('button')].map(b=>({text:b.innerText.trim(),disabled:b.disabled}))};}));
async function openWork(){const row='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(f.projectId)+']';await click(by('[data-testid=nav-home]'));await wait(by(row+' [data-testid=sidebar-project-team]'));await click(by(row+' [data-testid=sidebar-project-team]'));await wait(by('[data-testid=bot-group]'));await click(by('.wy-bot-work-list button',f.title,{prefix:true}));await wait(by('h2',f.title));const work=await app.invoke('botWorks.get',scope);assert.equal(work.run.id,f.runId);assert.equal(work.run.state,'paused');return {workId:work.id,runId:work.run.id,state:work.run.state,title:f.title};}
async function actualBudget(){
 await click(by('button[aria-label="工作信息"]'));const seen=await until(budgetCard,x=>x&&x.text.includes('已发行 4')&&x.text.includes('已预留 0')&&x.text.includes('上限 4'),'actual exact managed turn cap card');
 assert(seen.text.includes('实际计量未知不记零'));assert(seen.text.includes('硬金额上限没有真实可强制证明时会受阻'));const sum=await app.invoke('botControls.budget',scope);assert.equal(sum.policy.id,immutable.policy[0].id);assert.deepEqual(sum.policy.policy,immutable.policy[0].policy);assert.equal(sum.usedManagedTurns,4);assert.equal(sum.reservedManagedTurns,0);assert.equal(sum.unknownOperations,0);assert.equal(sum.estimate,null);assert.equal(sum.hard,null);assert.equal(sum.operations.length,4);
 for(const op of sum.operations){const original=immutable.settledOriginalOperations.find(o=>o.id===op.id);assert(original);assert.equal(op.state,'settled');assert.equal(op.operationKey,original.operation_key);assert.equal(op.usage.originalReceiptId,original.receipt);assert.equal(op.usage.outcome,'issued-terminal');assert.equal(op.usage.estimateMicros,null);assert.equal(op.usage.chargedMicros,null);}
 await reveal(by('.wy-bot-card h3','Work 预算'));await shot('actual-managed-turn-limit');return {visible:seen,summary:sum};
}
async function actualPlan(){
 // Closing the info expansion is a read-only visible UI operation; no status action.
 await click(by('button[aria-label="工作信息"]'));await click(by('button[role=tab]','计划'));await expectText('当前计划');
 const nodes=await app.invoke('botPlans.nodes',runScope);assert.equal(nodes.length,2);const review=nodes.find(n=>n.nodeKey==='review');
 assert(review,'exact mandatory review logical node');const raw=readAt('SELECT node_key,state,instance_id FROM bot_plan_nodes ORDER BY node_key');assert.deepEqual(raw,immutable.planNodes.slice().sort((a,b)=>a.node_key.localeCompare(b.node_key)));const p=await pane();assert(p.body.includes('review')||p.body.includes('必要独审'));await shot('actual-original-mandatory-review-plan');return {actualNodes:nodes,raw,visible:p};
}
async function actualArtifacts(){
 await click(by('button[role=tab]','成果'));await expectText('当前必要成果或质量门尚未齐备，不得交付。');const ready=await app.invoke('botExecution.deliveryReadiness',runScope);assert.equal(ready.ready,false);assert(!ready.delivery||ready.delivery.state!=='delivered');assert.equal(ready.nodes.find(n=>n.nodeKey==='review').status,'NOT_EXECUTED');
 const original=await app.invoke('botExecution.artifact',{scope:runScope,ref});assert.deepEqual(original.ref,ref);assert.equal(original.source.taskId,f.authorTaskId);assert(sha(Buffer.from(original.markdown))===ref.digest);
 const quality=await app.invoke('botExecution.artifactQuality',{scope:runScope,ref});const gate=quality.gates.find(g=>g.status==='NOT_EXECUTED');assert(gate&&gate.receiptId===null);assert(quality.validation.some(v=>v.status==='PASS'));await reveal(by('.wy-bot-work-pane h4','当前成果与交付质量判决'));await shot('actual-original-no-delivery');
 await click(by('.wy-bot-work-pane button',undefined,{strong:'out · document'}));await expectText(ref.digest);await until(pane,p=>p&&p.body.includes('原 Task '+f.authorTaskId)&&p.statuses.some(s=>s.state==='NOT_EXECUTED'),'actual original V1 and missing independent review');
 const p=await pane();assert(!p.buttons.some(b=>/人工.*通过|强制交付|跳过.*验收/.test(b.text)));await reveal(by('.wy-bot-work-pane .wy-bot-checklist > div',undefined,{contains:'当前目标缺独立检查原收据'}));await shot('actual-exact-v1-missing-review');return {readiness:ready,quality,visible:p,ref,physicalOriginal:physical()};
}
async function actualAttempt(){await click(by('button[role=tab]','任务'));await expectText('实际派发与交接');const rows=await app.invoke('botExecution.attempts',runScope);assert.equal(rows.length,1);assert.equal(rows[0].id,f.authorAttemptId);assert.equal(rows[0].actual.taskId,f.authorTaskId);assert(!rows.some(r=>r.nodeKey==='review'));await click(by('.wy-bot-work-pane button',undefined,{strong:'one'}));await expectText(f.authorTaskId);const p=await pane();assert(p.body.includes('当前尝试 1 · 共 1 次'));await shot('actual-only-author-attempt');return {attempts:rows,visible:p};}
try{
 const before=countSafety(true),beforeRows=snapshot(true),original=physical();result.precheck={...result.precheck,before,beforeRows,original};save();
 await boot('A068 exact paused independent history',data,home);result.afterStartup={safety:countSafety(),rows:snapshot()};assert.deepEqual(result.afterStartup.rows,beforeRows);save();
 const nav=await record('A068','actual exact original paused Work',openWork);if(!nav)throw Error('Stop dependent navigation');
 const b=await record('A068','actual current Work budget cap and exact four issued terminal receipts',actualBudget);if(!b)throw Error('Stop after unknown budget view');
 const p=await record('A068','actual frozen mandatory review remains pending and no new effect',actualPlan);
 const a=await record('A068','actual V1 preserved, own check PASS but independent review absent, no delivery',actualArtifacts);
 const t=await record('A068','actual exact author only; no fake B task or execution',actualAttempt);
 result.livePostcheck={safety:countSafety(),rows:snapshot()};assert.deepEqual(result.livePostcheck.rows,beforeRows);assert.deepEqual(physical(),original);save();
 await quit('A068 exact normal quit');result.postclose={safety:countSafety(true),rows:snapshot(true),physical:physical(),walAbsent:!existsSync(database+'-wal')&&!existsSync(database+'-shm')};assert(result.postclose.walAbsent);assert.deepEqual(result.postclose.rows,beforeRows);assert.deepEqual(result.postclose.physical,original);result.localEPassed=p&&a&&t;save();if(!result.localEPassed)process.exitCode=1;
}catch(error){result.driverErrors.push({error:String(error),stack:error.stack});save();if(app){try{await shot('actual-failure');await quit('A068 exact cleanup');}catch(e){result.driverErrors.push({error:'cleanup '+e});}}process.exitCode=1;}
finally{if(app){await app.close();app=undefined;}result.finishedAt=new Date().toISOString();save();}
