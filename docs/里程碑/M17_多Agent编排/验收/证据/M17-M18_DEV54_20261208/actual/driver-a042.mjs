import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,statSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

// Only the five exact, closed, controlled A042 fixtures and current DEV49 packaged app. No provider or native interaction.
const root=realpathSync(dirname(process.argv[1])),common=realpathSync(join(root,'..'));
assert(root.endsWith('/DEV54-A042-offline')&&root.startsWith('/private/tmp/willyou-bot-development.'));
assert.equal(process.env.A042_OFFLINE_UI_APPROVED,'DEV49-a042-five-qualified-offline-seeds');
assert.equal(typeof WebSocket,'function');assert.equal(typeof fetch,'function');
const outputName=process.argv[2],receiptName='package-input.json',mode='a042-offline';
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
const index=JSON.parse(readFileSync(join(root,'e-seed-index.json'),'utf8'));
assert.equal(sha(readFileSync(join(root,'e-seed-index.json'))),'dadab367898c5d41eb5e126a1fd1bd76dbf7ae0ca5f3d3f00a8148d9f43c3b39');
assert.equal(index.source.manifestSHA256,packageInput.manifestSHA256);assert.equal(index.source.asarSHA256,packageInput.asarSHA256);
const permitted=['empty-zero','red','truncated','unverified-source','stale-v1'];
assert.deepEqual(index.cases.filter(c=>c.safeESeedControlledOnly).map(c=>c.scenario),permitted);
assert.equal(index.cases.filter(c=>!c.safeESeedControlledOnly).length,2);
const selected=process.argv[3]?process.argv[3].split(','):permitted;assert(selected.length>0&&new Set(selected).size===selected.length&&selected.every(n=>permitted.includes(n)));
mkdirSync(out,{mode:0o700});
const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const result={schema:1,kind:'Actual packaged M17 A042 UI E; real production app on exact new private controlled-carrier histories; no provider/native or new execution',startedAt:new Date().toISOString(),executable,asarSHA256:sha(readFileSync(asar)),manifestSHA256:sha(readFileSync(manifest)),packageInputPath:receiptPath,selected,steps:[],launches:[],inputs:[],exits:[],driverErrors:[],prechecks:[],scenarioResults:{}};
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
  app=await openElectron({userData,executable,cwd:pack,inspectMain:true,env:{HOME:home,SMARTDD_CLI_HOME:home,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',SMARTDD_USER_DATA:userData,XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data'),XDG_CACHE_HOME:join(home,'cache'),CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,DISABLE_AUTOUPDATER:'1',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1'}});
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

const q={activeNativeRuns:"SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL",nativeProcessRows:'SELECT count(*) n FROM capability_run_processes',openAgentTurns:"SELECT count(*) n FROM agent_turns WHERE status IN ('accepted','dispatching','started')",pendingDelegations:"SELECT count(*) n FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')",unresolvedBotAdmissions:"SELECT count(*) n FROM bot_admissions WHERE state IN ('queued','claimed','unknown')",unknownAttempts:"SELECT count(*) n FROM bot_execution_attempts WHERE state='unknown'",unsettledAttempts:'SELECT count(*) n FROM bot_execution_attempts WHERE settled_at IS NULL',activeOrQueuedDirectory:"SELECT count(*) n FROM agent_directory_queue WHERE state IN ('active','queued')",agentRequests:'SELECT count(*) n FROM agent_requests',resourceLeases:'SELECT count(*) n FROM capability_resource_leases WHERE ended_at IS NULL',activeGroupQuestionAdmissions:"SELECT count(*) n FROM bot_group_question_admissions WHERE state IN ('queued','claimed','unknown')",activeProfileProbes:"SELECT count(*) n FROM bot_native_profile_probes WHERE state='running'",preparedLaunches:"SELECT count(*) n FROM bot_launch_preparations WHERE state='prepared'",uncommittedContentOperations:"SELECT count(*) n FROM bot_content_operations WHERE state='prepared'",secrets:'SELECT count(*) n FROM app_secrets',providers:'SELECT count(*) n FROM ai_providers'};
const protectedTables=['bot_works','bot_work_runs','bot_requirement_revisions','bot_work_confirmations','bot_plan_revisions','bot_execution_attempts','bot_artifacts','bot_artifact_versions','bot_review_receipts','bot_operation_evidence','bot_actual_results','bot_handoffs','bot_work_actor_bindings','bot_budget_revisions','bot_budget_operations','bot_admissions','agent_tasks','agent_delegation_attempts','agent_turns','agent_items','agent_delegations','capability_runs','app_secrets','ai_providers'];
// Verify the actual closed DB without opening unsafely; no changes to fixture.
const rootOfSeed='/private/tmp/willyou-a042-dev49-cN2GjT/tmp/';
const permittedNodeStates=new Set(['waiting-gate','failed','complete','blocked']);
function readonlyAt(db,statement,closed=false){const address=closed?pathToFileURL(db).href+'?mode=ro&immutable=1':db;const raw=execFileSync('/usr/bin/sqlite3',['-readonly','-json',address,statement],{encoding:'utf8',timeout:10000,maxBuffer:15*1024*1024}).trim();return raw?JSON.parse(raw):[];}
function countsAt(db,closed=false){const obs=Object.fromEntries(Object.entries(q).map(([k,s])=>[k,readonlyAt(db,s,closed)[0].n]));assert(Object.values(obs).every(v=>v===0),JSON.stringify(obs));return obs;}
function snapshot(db,closed=false){const available=new Set(readonlyAt(db,"SELECT name FROM sqlite_master WHERE type='table'",closed).map(x=>x.name));
 const tables={};for(const table of protectedTables){if(!available.has(table))continue;const rows=readonlyAt(db,'SELECT * FROM '+table+' ORDER BY rowid',closed);tables[table]={rows:rows.length,sha256:sha(Buffer.from(JSON.stringify(rows)))};}
 const delivery=readonlyAt(db,"SELECT id,kind,work_run_id,causation_id FROM bot_work_events WHERE kind IN ('work-delivery-requested','work-delivery-verified') ORDER BY seq",closed);
 assert.equal(delivery.length,0);return {tables,delivery};}
const identity=(p)=>{const s=statSync(p,{bigint:true});return {device:String(s.dev),inode:String(s.ino)};};
function physicalOriginals(c){const list=[c.requirement.physicalOriginal,...c.artifacts.map(a=>a.physicalOriginal)];return list.map(v=>{const p=realpathSync(v.path);assert(p.startsWith(c.physicalUserData+'/'));const b=readFileSync(p);assert.equal(b.length,v.actualBytes);assert.equal(sha(b),v.actualSHA256);return {ref:v.ref,path:p,bytes:b.length,sha256:sha(b)};});}
function safety(c){
 assert(c.safeESeedControlledOnly&&c.actualNativeQualificationNotClaimed&&c.walAndShmAbsent&&c.immutableUnchanged);
 const data=realpathSync(c.physicalUserData),home=realpathSync(c.physicalHome),db=realpathSync(c.physicalDB);assert(data.startsWith(rootOfSeed)&&data.endsWith('/userData')&&home===join(dirname(data),'home')&&db===join(data,'smartdd.db'));
 assert.equal(data,c.physicalUserData);assert.equal(home,c.physicalHome);assert.equal(db,c.physicalDB);
 assert.deepEqual(identity(data),c.userDataIdentity);assert.deepEqual(identity(db),{device:c.physicalDBIdentity.device,inode:c.physicalDBIdentity.inode});assert.deepEqual(identity(home),{device:c.homeIdentity.device,inode:c.homeIdentity.inode});
 assert.equal(readdirSync(home).length,0,'E needs its original fresh isolated Home');assert.equal(sha(readFileSync(db)),c.dbSHA256);assert(!existsSync(db+'-wal')&&!existsSync(db+'-shm'));assert.equal(sha(readFileSync(c.testEvidence)),c.testEvidenceSHA256);
 const counts=countsAt(db,true);assert.deepEqual(counts,c.safetyCounts);
 const nodes=readonlyAt(db,'SELECT node_key,state,version FROM bot_plan_nodes ORDER BY node_key',true);assert(nodes.length>0&&nodes.every(x=>permittedNodeStates.has(x.state)),'no pending runnable node in seed');
 const proof={scenario:c.scenario,data,home,db,dbSHA256:c.dbSHA256,counts,nodes,physicalOriginals:physicalOriginals(c),pre:snapshot(db,true)};result.prechecks.push(proof);save();return proof;
}
async function openWork(c){
 const row='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(c.scope.projectId)+']';
 await click(by('[data-testid=nav-home]'));await wait(by(row));await wait(by(row+' [data-testid=sidebar-project-team]'));await click(by(row+' [data-testid=sidebar-project-team]'));
 await wait(by('[data-testid=bot-group]'));await expectText(c.project.teamName);await click(by('.wy-bot-work-list button',c.workTitle,{prefix:true}));await wait(by('h2',c.workTitle));
}
const taskRow=node=>by('.wy-bot-work-pane button',undefined,{strong:node});
const tab=t=>by('button[role=tab]',t);
const paneState=()=>app.evaluate(expression(function(){const p=document.querySelector('.wy-bot-work-pane');if(!p)return null;return {title:p.querySelector('h3')?.innerText,body:p.innerText.slice(0,36000),buttons:[...p.querySelectorAll('button')].map(b=>({text:b.innerText.trim(),disabled:b.disabled})),statuses:[...p.querySelectorAll('.wy-bot-status')].map(e=>({state:e.dataset.state,label:e.innerText})),rows:[...p.querySelectorAll('button.wy-bot-row')].map(b=>b.innerText),articles:[...p.querySelectorAll('article.wy-bot-real-message')].map(a=>({body:a.innerText.slice(0,17000),rawType:a.querySelector('b')?.innerText}))};}));
async function openAttempt(c,node){
 const same=c.attempts.filter(a=>a.node_key===node).sort((a,b)=>b.ordinal-a.ordinal),cur=same[0];assert(cur);
 await wait(taskRow(node));await click(taskRow(node));await wait(by('.wy-bot-card h3',node+' · 尝试 '+cur.ordinal));await expectText(cur.request_key);await expectText(cur.agent_task_id);
 const header=await paneState();assert(header.body.includes('当前尝试 '+cur.ordinal+' · 共 '+same.length+' 次'));
 const exact=c.rpcReadOnly.attemptTimeline.find(a=>a.attemptId===cur.id),timeline=await app.invoke('botExecution.attemptTimeline',exact);assert.equal(timeline.turnId,cur.agent_turn_id);assert.equal(timeline.runId,cur.agent_run_id);
 const outcomes=await app.invoke('botExecution.attemptOutcomes',c.rpcReadOnly.attemptOutcomes.find(a=>a.attemptId===cur.id));
 await expectText('本次原会话时间线（只读）');
 if(timeline.items.length){await until(paneState,p=>p&&p.articles.length>0,'render actual source timeline');}
 return {cur,sameCount:same.length,timeline,outcomes,visible:await paneState()};
}
const hasUnsafeControl=p=>p.buttons.some(b=>/人工.*(?:通过|PASS)|标.*(?:通过|PASS)|强制.*通过|跳过.*(?:验收|质量)|确认.*通过|强制交付/.test(b.text));
async function readTaskView(c){
 await click(tab('任务'));await expectText('实际派发与交接');
 const actual=await app.invoke('botExecution.attempts',c.rpcReadOnly.attempts);assert.equal(actual.length,c.attempts.length);assert.deepEqual([...actual.map(a=>a.id)].sort(),c.attempts.map(a=>a.id).sort());
 const author=await openAttempt(c,'one');assert(!hasUnsafeControl(author.visible));
 const details={case:c.scenario,author,expected:c.expectedUI,actualAttempts:actual.map(a=>({id:a.id,nodeKey:a.nodeKey,ordinal:a.ordinal,state:a.state,requestKey:a.requestKey,actual:a.actual}))};
 if(c.scenario==='unverified-source'){
  const foreign=c.rawM14Items[0];assert.notEqual(foreign.task_id,author.cur.agent_task_id);assert(!author.timeline.items.some(i=>i.itemId===foreign.item_id));
  assert(!author.visible.articles.some(i=>i.rawType==='command_execution'),'unrelated lead raw item must not appear as child command');details.foreignOriginal={itemId:foreign.item_id,actualTaskId:foreign.task_id,absentFromChild:true};
  await shot(c.scenario+'-source-scope');
 }else if(c.scenario!=='stale-v1'){
  const raw=c.rawM14Items[0];assert.equal(raw.task_id,author.cur.agent_task_id);const original=author.timeline.items.find(i=>i.itemId===raw.item_id);assert(original&&original.type==='command_execution');assert(original.fields.some(f=>f.label==='退出码'&&f.text===String(raw.exitCode)));
  assert.equal(original.sourceIncomplete,raw.streamPartial);assert(original.text.includes(raw.outputPreview.trim().slice(0,50))||raw.outputPreview.trim().includes(original.text.trim()),'retained original output mismatch');
  const visible=await until(paneState,p=>p&&p.articles.some(i=>i.rawType==='command_execution'&&i.body.includes('退出码：'+raw.exitCode)),'original command exit visible');
  if(raw.streamPartial)assert(visible.articles.some(i=>i.rawType==='command_execution'&&i.body.includes('原条目仍未完整或未确认')));
  if(c.scenario==='empty-zero')assert(visible.articles.some(i=>i.body.includes('No necessary check performed')));
  if(c.scenario==='red')assert(visible.articles.some(i=>i.body.includes('18')&&i.body.includes('17')));
  await reveal(by('.wy-bot-attempt-timeline article',undefined,{contains:'command_execution'}));await shot(c.scenario+'-actual-original-command');details.raw={exact:original,UI:visible.articles.filter(i=>i.rawType==='command_execution')};
 }else{
  const reviewer=await openAttempt(c,'review');assert.equal(author.sameCount,2);assert.equal(reviewer.sameCount,2);assert(!hasUnsafeControl(reviewer.visible));
  const latest=reviewer.cur;assert.equal(latest.ordinal,2);const old=c.originalReviews[0];assert.notEqual(old.attempt_id,latest.id);details.reviewer=reviewer;details.originalReview={id:old.id,target:old.target_version_id};await shot(c.scenario+'-current-second-attempts');
 }
 // No click on any actual delivery, retry, native select or model operation.
 return details;
}
async function artifactView(c){
 await click(tab('成果'));await expectText('成果与精确版本');await expectText('当前必要成果或质量门尚未齐备，不得交付。');
 const readiness=await app.invoke('botExecution.deliveryReadiness',c.rpcReadOnly.deliveryReadiness);assert.equal(readiness.ready,false);assert(!readiness.delivery||readiness.delivery.state!=='delivered');
 const artifacts=await app.invoke('botExecution.artifacts',c.rpcReadOnly.artifacts);const chosen=c.scenario==='stale-v1'?c.artifacts.find(a=>a.output_key==='report'&&a.current):c.artifacts.find(a=>a.output_key==='out'&&a.current);assert(chosen);
 assert(artifacts.some(a=>a.ref.versionId===chosen.ref.versionId&&a.ref.digest===chosen.ref.digest));
 const first=await paneState();assert(!hasUnsafeControl(first));assert(!first.statuses.some(s=>s.state==='delivered'));
 await reveal(by('.wy-bot-work-pane h4','当前成果与交付质量判决'));await shot(c.scenario+'-real-delivery-blocked');
 const quality=await app.invoke('botExecution.artifactQuality',{scope:c.scope,ref:chosen.ref});const rawArtifact=await app.invoke('botExecution.artifact',{scope:c.scope,ref:chosen.ref});assert.deepEqual(rawArtifact.ref,chosen.ref);
 if(['red','stale-v1'].includes(c.scenario)){
  const label=chosen.output_key+' · '+chosen.artifact_type;await click(by('.wy-bot-work-pane button',undefined,{strong:label}));
  await expectText(chosen.ref.digest);await until(paneState,p=>p&&p.body.includes('原 Task '+chosen.source_task_id),'exact selected artifact identity rendered');
  let selected=await paneState();
  if(c.scenario==='stale-v1'){
   const stale=quality.gates.find(g=>g.key==='input-current');assert(stale&&stale.status==='STALE','expected original input-current STALE in actual package');
   selected=await until(paneState,p=>p&&p.statuses.some(s=>s.state==='STALE')&&p.body.includes('上游产物版本已过期'),'actual STALE input evidence');
   await reveal(by('.wy-bot-work-pane .wy-bot-checklist > div',undefined,{contains:'input-current'}));await shot(c.scenario+'-exact-stale-input');
  }else{
   const old=c.originalReviews[0];assert(old.verdict==='FAIL');
   const exactGate=quality.gates.find(g=>g.receiptId===old.id&&g.status==='FAIL');
   const recorded=(quality.historicalReviews||[]).find(r=>r.id===old.id&&r.verdict==='FAIL');
   // Actual controlled carrier may remain WAITING for unverified native terminal.
   // If the current gate isn't authoritative, preserve historical review view instead.
   if(exactGate){selected=await until(paneState,p=>p&&p.statuses.some(s=>s.state==='FAIL')&&p.body.includes(old.id),'actual original independent FAIL receipt visible');
    await reveal(by('.wy-bot-work-pane .wy-bot-checklist > div',undefined,{contains:old.id}));await shot(c.scenario+'-exact-review-fail');}
   else if(recorded){
    const spec=by('.wy-bot-review-record summary',undefined,{contains:'原独立复核收据'});await click(spec);await expectText(old.id);selected=await paneState();await shot(c.scenario+'-original-fail-historical-only');
   }else{throw Error('exact original independent FAIL not represented as current gate nor historical review; actual quality '+JSON.stringify(quality));}
  }
  assert(!hasUnsafeControl(selected));return {readiness,quality,rawArtifact:{ref:rawArtifact.ref,source:rawArtifact.source},first,selected};
 }
 return {readiness,quality,rawArtifact:{ref:rawArtifact.ref,source:rawArtifact.source},first};
}
for(const scenario of selected){
 const c=index.cases.find(x=>x.scenario===scenario);let check;
 try{
  check=safety(c);await boot(scenario,check.data,check.home);
  const afterStartup=countsAt(check.db);const initial=snapshot(check.db);result.scenarioResults[scenario]={afterStartup,initial};save();
  const nav=await record('A042-'+scenario,'real App navigate to exact original Work',async()=>{await openWork(c);return {title:c.workTitle,scope:c.scope};});if(!nav)throw Error('navigation failed');
  const tasks=await record('A042-'+scenario,'real task/raw exact source and no manual quality override',()=>readTaskView(c));
  const artifacts=await record('A042-'+scenario,'real artifact/delivery page blocks and exact current evidence',()=>artifactView(c));
  const after=countsAt(check.db);const closing=snapshot(check.db);result.scenarioResults[scenario]={...result.scenarioResults[scenario],tasks,artifacts,after,closing};save();
  assert.equal(closing.delivery.length,0);for(const table of protectedTables){if(!check.pre.tables[table])continue;assert.equal(closing.tables[table]?.rows,check.pre.tables[table].rows,'no new '+table);}
  // Capture every exact original row hash delta. App may legitimately persist lifecycle recovery state,
  // but artifact/review/raw/attempt identity cannot be changed in a read-only test.
  for(const tablename of ['bot_requirement_revisions','bot_plan_revisions','bot_artifacts','bot_artifact_versions','bot_review_receipts','bot_operation_evidence','agent_items','agent_turns','agent_delegations','bot_budget_operations'])if(check.pre.tables[tablename])assert.deepEqual(closing.tables[tablename],check.pre.tables[tablename],'original retained '+tablename);
  await quit(scenario);result.scenarioResults[scenario].normalExit=true;result.scenarioResults[scenario].closedSafety=countsAt(check.db,true);result.scenarioResults[scenario].closedSnapshot=snapshot(check.db,true);result.scenarioResults[scenario].closedWalAbsent=!existsSync(check.db+'-wal')&&!existsSync(check.db+'-shm');assert(result.scenarioResults[scenario].closedWalAbsent);result.scenarioResults[scenario].closedOriginals=physicalOriginals(c);assert.deepEqual(result.scenarioResults[scenario].closedOriginals,check.physicalOriginals);save();
  if(!tasks||!artifacts)result.driverErrors.push({scenario,error:'one or more actual UI predicates not observed; never promote automatically'});
 }catch(error){result.driverErrors.push({scenario,error:String(error),stack:error.stack});save();if(app){try{await shot(scenario+'-error');await quit(scenario+'-cleanup');}catch(e){result.driverErrors.push({scenario,error:'cleanup '+String(e)});}}}
 finally{if(app){await app.close();app=undefined;}save();}
}
result.endedAt=new Date().toISOString();save();process.exitCode=result.driverErrors.length===0?0:1;
