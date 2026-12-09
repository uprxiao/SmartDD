import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,realpathSync,writeFileSync,statSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),common=realpathSync(join(root,'..'));
assert(root.endsWith('/DEV61-A105-offline')&&root.startsWith('/private/tmp/willyou-bot-development.'));
assert.equal(process.env.A105_OFFLINE_UI_APPROVED,'DEV60-a105-two-paused-local-only');
assert.equal(typeof WebSocket,'function');assert.equal(typeof fetch,'function');
const outputName=process.argv[2],packageInput=JSON.parse(readFileSync(join(root,'package-input.json'),'utf8'));
assert(/^[A-Za-z0-9_-]{1,100}$/.test(outputName));assert.equal(packageInput.releaseName,'DEV60-release');assert.equal(packageInput.sourceName,'DEV60-source');
const pack=realpathSync(join(common,packageInput.sourceName)),executable=realpathSync(join(common,packageInput.releaseName,'mac-arm64/WillYou.app/Contents/MacOS/WillYou')),asar=realpathSync(join(common,packageInput.releaseName,'mac-arm64/WillYou.app/Contents/Resources/app.asar')),manifest=realpathSync(join(common,packageInput.sourceName+'-manifest.json')),out=join(root,outputName),sha=bytes=>createHash('sha256').update(bytes).digest('hex');
assert(!existsSync(out)&&out.startsWith(root+'/')&&pack.startsWith(common+'/')&&executable.startsWith(common+'/')&&asar.startsWith(common+'/'));
assert.equal(sha(readFileSync(asar)),packageInput.asarSHA256);assert.equal(sha(readFileSync(manifest)),packageInput.manifestSHA256);assert.equal(sha(readFileSync(executable)),packageInput.executableSHA256);
assert.equal(sha(readFileSync(join(dirname(asar),'native/willyou-files'))),packageInput.nativeFilesSHA);
assert.equal(sha(readFileSync(join(dirname(asar),'native/willyou-process-identity'))),packageInput.nativeProcessIdentitySHA);
const seed=JSON.parse(readFileSync(join(root,'seed.json'),'utf8')),preflight=JSON.parse(readFileSync(join(root,'preflight-readonly.json'),'utf8'));
assert.equal(sha(readFileSync(join(root,'seed.json'))),preflight.seedSHA256);assert(seed.queryOnlyImmutableUnchanged&&seed.safeESeedControlledOnly&&seed.actualNativeNotClaimed&&seed.zeroActualUnknownResults&&Object.values(seed.safetyCounts).every(v=>v===0));
assert.equal(seed.works.length,2);assert(seed.works.every(w=>w.workRun.state==='paused'));assert.equal(seed.integrityAndFK,'ok');
const aRoot='/private/tmp/willyou-a105-dev49-YryX25/tmp/case-RZ6V89',data=realpathSync(seed.physicalUserData),home=realpathSync(seed.physicalHome),database=realpathSync(seed.physicalDB);assert.equal(data,aRoot+'/userData');assert.equal(home,aRoot+'/home');assert.equal(database,data+'/smartdd.db');assert.equal(readdirSync(home).length,0);
assert.equal(sha(readFileSync(database)),seed.dbSHA256);assert.equal(statSync(database).ino,Number(seed.physicalDBIdentity.inode));const walAbsent=()=>!existsSync(database+'-wal')&&!existsSync(database+'-shm');assert(walAbsent());
const ready={exactActualIsolation:{HOME:home,XDG_CONFIG_HOME:join(root,'actual-config'),XDG_DATA_HOME:join(root,'actual-data'),XDG_CACHE_HOME:join(root,'actual-cache'),TMPDIR:join(root,'actual-tmp')}};
for(const p of Object.values(ready.exactActualIsolation))assert.equal(readdirSync(p).length,0);
mkdirSync(out,{mode:0o700});const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const result={schema:1,kind:'A105 actual DEV60 packaged App read-only two closed paused synthetic histories; no native execution, provider, budget or business mutations',sourceSeed:'DEV49 independent actual I; DEV60 only receipt commit-reconcile change',startedAt:new Date().toISOString(),executable,asarSHA256:packageInput.asarSHA256,manifestSHA256:packageInput.manifestSHA256,steps:[],inputs:[],launches:[],exits:[],driverErrors:[],precheck:{db:database,sha:seed.dbSHA256}};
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

const q={activeNativeRuns:"SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL",nativeProcessRows:'SELECT count(*) n FROM capability_run_processes',openAgentTurns:"SELECT count(*) n FROM agent_turns WHERE status IN ('accepted','dispatching','started')",pendingDelegations:"SELECT count(*) n FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')",unresolvedBotAdmissions:"SELECT count(*) n FROM bot_admissions WHERE state IN ('queued','claimed','unknown')",unknownAttempts:"SELECT count(*) n FROM bot_execution_attempts WHERE state='unknown'",unsettledAttempts:'SELECT count(*) n FROM bot_execution_attempts WHERE settled_at IS NULL',activeOrQueuedDirectory:"SELECT count(*) n FROM agent_directory_queue WHERE state IN ('active','queued')",agentRequests:'SELECT count(*) n FROM agent_requests',resourceLeases:'SELECT count(*) n FROM capability_resource_leases WHERE ended_at IS NULL',activeGroupQuestionAdmissions:"SELECT count(*) n FROM bot_group_question_admissions WHERE state IN ('queued','claimed','unknown')",activeProfileProbes:"SELECT count(*) n FROM bot_native_profile_probes WHERE state='running'",preparedLaunches:"SELECT count(*) n FROM bot_launch_preparations WHERE state='prepared'",uncommittedContentOperations:"SELECT count(*) n FROM bot_content_operations WHERE state='prepared'",secrets:'SELECT count(*) n FROM app_secrets',providers:'SELECT count(*) n FROM ai_providers',unknownResultRows:"SELECT count(*) n FROM bot_actual_results WHERE state='unknown'",pendingAssignableNodes:"SELECT count(*) n FROM bot_plan_nodes n JOIN bot_work_runs r ON r.id=n.work_run_id WHERE r.state IN ('running','waiting','needs-user') AND n.state='pending'"};
const readAt=(statement,closed=false)=>{const p=closed?pathToFileURL(database).href+'?mode=ro&immutable=1':database;const raw=execFileSync('/usr/bin/sqlite3',['-readonly','-json',p,statement],{encoding:'utf8',maxBuffer:15*1024*1024,timeout:10000}).trim();return raw?JSON.parse(raw):[];};
function countSafety(closed=false){const z=Object.fromEntries(Object.entries(q).map(([k,stmt])=>[k,readAt(stmt,closed)[0].n]));assert(Object.values(z).every(v=>v===0),JSON.stringify(z));assert.equal(z.pendingAssignableNodes,0);return z;}
const fixedTables=Object.keys(seed.protectedTableHashes);
const readAt=(statement,closed=false)=>{const p=closed?pathToFileURL(database).href+'?mode=ro&immutable=1':database;const raw=execFileSync('/usr/bin/sqlite3',['-readonly','-json',p,statement],{encoding:'utf8',maxBuffer:20*1024*1024,timeout:10000}).trim();return raw?JSON.parse(raw):[];};
function countSafety(closed=false){const z=Object.fromEntries(Object.entries(q).map(([k,stmt])=>[k,readAt(stmt,closed)[0].n]));assert(Object.values(z).every(v=>v===0),JSON.stringify(z));return z;}
function snapshot(closed=false){const z={};for(const t of fixedTables){const rows=readAt('SELECT * FROM '+t+' ORDER BY rowid',closed);z[t]={rows:rows.length,sha256:sha(Buffer.from(JSON.stringify(rows)))};assert.equal(rows.length,seed.protectedTableHashes[t].rows,t);}
 assert.equal(readAt("SELECT count(*) n FROM bot_work_events WHERE kind IN ('work-delivery-requested','work-delivery-verified')",closed)[0].n,0);return z;}
const originals=seed.works.flatMap(w=>[...w.artifacts.map(a=>({path:a.physicalOriginal.path,sha256:a.physicalOriginal.actualSHA256,bytes:a.physicalOriginal.actualBytes})),...(w.rawFiles??[]).map(a=>({path:a.path,sha256:a.sha256,bytes:a.bytes}))]);
function physical(){return originals.map(o=>{const p=realpathSync(o.path);assert(p.startsWith(data+'/'));const bytes=readFileSync(p);assert.equal(bytes.length,o.bytes);assert.equal(sha(bytes),o.sha256);return {path:p,bytes:bytes.length,sha256:sha(bytes)};});}
const [conditional,raw]=seed.works;
const pane=()=>app.evaluate(expression(function(){const p=document.querySelector('.wy-bot-work-pane');if(!p)return null;return {title:p.querySelector('h3')?.innerText,body:p.innerText.slice(0,42000),statuses:[...p.querySelectorAll('.wy-bot-status')].map(e=>({state:e.dataset.state,label:e.innerText})),buttons:[...p.querySelectorAll('button')].map(b=>({text:b.innerText.trim(),disabled:b.disabled}))};}));
async function openWork(w){const row='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(w.scope.projectId)+']';await click(by('[data-testid=nav-home]'));await wait(by(row+' [data-testid=sidebar-project-team]'));await click(by(row+' [data-testid=sidebar-project-team]'));await wait(by('[data-testid=bot-group]'));await click(by('.wy-bot-work-list button',w.workTitle,{prefix:true}));await wait(by('h2',w.workTitle));const work=await app.invoke('botWorks.get',w.workOrigin);assert.equal(work.run.id,w.scope.workRunId);assert.equal(work.run.state,'paused');return {workId:work.id,runId:work.run.id,state:work.run.state,title:w.workTitle};}
const resultCard=(id)=>app.evaluate(expression(function(id){const cards=[...document.querySelectorAll('.wy-bot-work-pane .wy-bot-card')];const p=cards.find(c=>[...c.children].some(s=>s.tagName==='SMALL'&&s.innerText.includes('原结果 ')&&s.innerText.includes(id)));return p?{text:p.innerText,statuses:[...p.querySelectorAll('.wy-bot-status')].map(e=>({state:e.dataset.state,label:e.innerText}))}:null;},id));
function gateRows(w){return w.actualGateHostI??[]}
async function conditionalQuality(){
 await click(by('button[role=tab]','成果'));await expectText('当前必要成果或质量门尚未齐备，不得交付。');
 const ready=await app.invoke('botExecution.deliveryReadiness',conditional.scope);assert.equal(ready.ready,false);assert(!ready.delivery||ready.delivery.state!=='delivered');
 const artifact=conditional.artifacts.find(a=>a.node_key==='one'&&a.current);assert(artifact);const original=await app.invoke('botExecution.artifact',{scope:conditional.scope,ref:artifact.ref});assert.deepEqual(original.ref,artifact.ref);assert.equal(sha(Buffer.from(original.markdown)),artifact.digest);
 const gates=await app.invoke('botExecution.artifactQuality',{scope:conditional.scope,ref:artifact.ref});
 result.conditionalActual={readiness:ready,gates};save();
 await click(by('.wy-bot-work-pane button',undefined,{strong:'out · document'}));await expectText(artifact.digest);
 const nr=gateRows(conditional).find(g=>g.status==='NOT_REQUIRED'),failure=gateRows(conditional).find(g=>g.status==='FAIL');assert(nr&&failure);
 await expectText(nr.key);await expectText(failure.receiptId);
 const visible=await until(pane,p=>p&&p.body.includes(nr.key)&&p.body.includes(failure.receiptId),'visible exact not-applicable and independent professional gate');
 const actualNR=gates.gates.find(g=>g.key===nr.key),actualFail=gates.gates.find(g=>g.key===failure.key);
 result.conditionalActual.visible=visible;save();assert.equal(actualNR.status,'NOT_REQUIRED');assert.equal(actualNR.applicability,'not-required');assert.equal(actualNR.receiptId,null);
 assert.equal(actualFail.status,'FAIL');assert.equal(actualFail.receiptId,failure.receiptId);assert.equal(actualFail.targetVersionId,artifact.ref.versionId);
 assert(visible.statuses.some(s=>s.state==='NOT_REQUIRED'&&s.label==='不适用')&&visible.statuses.some(s=>s.state==='FAIL'));
 await reveal(by('.wy-bot-work-pane .wy-bot-checklist > div',undefined,{contains:nr.key}));await shot('conditional-gate-independent-fail-and-not-required');return {quality:gates,readiness:ready,visible,artifact:original.ref};
}
async function exactResults(w){
 const list=await app.invoke('botExecution.results',w.scope);assert.equal(list.length,w.results.length);
 for(const old of w.results){const r=list.find(x=>x.id===old.id);assert(r);assert.equal(r.attemptId,old.attempt_id);assert.deepEqual(r.proof,old.proof);assert.equal(r.state,old.state);assert.equal(r.retainedVerified,true);
   if(old.consumer_receipt_id){assert.equal(r.consumer.receiptId,old.consumer_receipt_id);assert.equal(r.consumer.key,old.consumer_key);assert.equal(r.consumer.kind,'attempt-terminal');}
   else assert.equal(r.consumer,null);
 }
 return list;
}
async function completeResult(){
 await click(by('button[role=tab]','任务'));await expectText('实际派发与交接');
 const list=await app.invoke('botExecution.attempts',raw.scope);assert.equal(list.length,raw.attempts.length);const expected=raw.attempts.filter(a=>a.node_key==='one').sort((a,b)=>b.ordinal-a.ordinal);
 assert.equal(expected.length,2);const actual=list.filter(a=>a.nodeKey==='one').sort((a,b)=>b.ordinal-a.ordinal);for(let i=0;i<2;i++){assert.equal(actual[i].id,expected[i].id);assert.equal(actual[i].actual.taskId,expected[i].agent_task_id);assert.equal(actual[i].actual.turnId,expected[i].agent_turn_id);}
 assert.equal(expected[0].agent_task_id,expected[1].agent_task_id);
 const receipts=await exactResults(raw),old=raw.results.find(x=>x.attempt_id===expected[0].id);assert.equal(old.result_revision,2);
 await click(by('.wy-bot-work-pane button',undefined,{strong:'one'}));await expectText('当前尝试 2 · 共 2 次');
 const c=await until(()=>resultCard(old.id),x=>x&&x.text.includes(old.consumer_receipt_id),'current consumed exact actual receipt');
 assert(c.text.includes('已登记完整原件收据')&&c.text.includes('宿主按原终态归账（非专业或业务通过）')&&c.text.includes(old.proof.receiptRef));
 assert(c.statuses.some(s=>s.state==='consumed'&&s.label==='已核实际消费'));
 const history=await app.evaluate(expression(function(){const e=[...document.querySelectorAll('.wy-bot-work-pane select')].find(e=>e.closest('label')?.innerText.includes('历史尝试'));return e?{value:e.value,options:[...e.options].map(o=>({value:o.value,label:o.textContent}))}:null;}));
 assert(history&&history.value===''&&history.options.some(o=>o.value===expected[1].id));
 // The existing native selector is not operated in background. Exact old
 // revision is read-only raw service evidence, old native use separately covered.
 const t1=await app.invoke('botExecution.attemptTimeline',{scope:raw.scope,attemptId:expected[1].id});
 const t2=await app.invoke('botExecution.attemptTimeline',{scope:raw.scope,attemptId:expected[0].id});
 assert.equal(t1.turnId,expected[1].agent_turn_id);assert.equal(t2.turnId,expected[0].agent_turn_id);
 await reveal(by('.wy-bot-work-pane .wy-bot-card > small',undefined,{contains:old.id}));await shot('actual-current-complete-receipt-and-mechanical-consumption');
 return {receipts,expected,historySelection:{...history,operated:false},actualCurrentCard:c,exactOriginalTimelines:[{taskId:t1.taskId,runId:t1.runId,turnId:t1.turnId,items:t1.items.map(x=>({itemId:x.itemId,type:x.type,truncated:x.truncated,sourceIncomplete:x.sourceIncomplete}))},{taskId:t2.taskId,runId:t2.runId,turnId:t2.turnId,items:t2.items.map(x=>({itemId:x.itemId,type:x.type,truncated:x.truncated,sourceIncomplete:x.sourceIncomplete}))}]};
}
async function incompleteResult(){
 const expected=raw.attempts.find(a=>a.node_key==='incomplete');assert(expected);const old=raw.results.find(x=>x.attempt_id===expected.id);assert(old&&old.state==='received'&&old.proof.fullOutput.complete===false);
 await click(by('.wy-bot-work-pane button',undefined,{strong:'incomplete'}));await expectText(expected.agent_task_id);
 const receipts=await exactResults(raw),record=receipts.find(x=>x.id===old.id);assert(record&&!record.proof.fullOutput.complete&&!record.consumer);
 const c=await until(()=>resultCard(old.id),x=>x&&x.text.includes('完整原件仍待核')&&x.text.includes('未取得实际归账或消费核证'),'exact actual received incomplete and not consumed');
 assert(c.text.includes(old.proof.receiptRef)&&c.statuses.some(s=>s.state==='received'&&s.label==='已接收原结果'));
 const timeline=await app.invoke('botExecution.attemptTimeline',{scope:raw.scope,attemptId:expected.id});assert.equal(timeline.turnId,expected.agent_turn_id);assert(timeline.items.some(x=>x.sourceIncomplete===true));
 await expectText('原条目仍未完整或未确认，只显示已留存部分，不能视作完整原件。');
 const p=await pane();assert(!p.body.includes('历史尝试')&&!p.body.includes('宿主按原终态归账（非专业或业务通过）'));
 await reveal(by('.wy-bot-work-pane .wy-bot-card > small',undefined,{contains:old.id}));await shot('actual-received-incomplete-not-consumed');
 return {actualCard:c,timeline:{taskId:timeline.taskId,runId:timeline.runId,turnId:timeline.turnId,items:timeline.items.map(x=>({itemId:x.itemId,type:x.type,sourceIncomplete:x.sourceIncomplete}))},visibleStatuses:p.statuses};
}
async function currentGate(){
 await click(by('button[role=tab]','成果'));await expectText('当前必要成果或质量门尚未齐备，不得交付。');
 const ready=await app.invoke('botExecution.deliveryReadiness',raw.scope);assert.equal(ready.ready,false);assert(!ready.delivery||ready.delivery.state!=='delivered');
 const a=raw.artifacts.find(x=>x.current&&x.node_key==='one');assert(a);const history=await app.invoke('botExecution.artifactHistory',{scope:raw.scope,artifactId:a.artifact_id});assert.equal(history.length,2);assert.equal(history.find(v=>v.current).ref.versionId,a.ref.versionId);
 const original=await app.invoke('botExecution.artifact',{scope:raw.scope,ref:a.ref});assert.equal(sha(Buffer.from(original.markdown)),a.digest);
 const actual=await app.invoke('botExecution.artifactQuality',{scope:raw.scope,ref:a.ref});result.rawCurrentActual={readiness:ready,quality:actual};save();
 const p=await pane();assert(p.body.includes('incomplete')&&p.body.includes('one'));await reveal(by('.wy-bot-work-pane h4','当前成果与交付质量判决'));await shot('actual-current-gate-separate-no-delivery');
 return {readiness:ready,originalCurrent:a.ref,quality:actual,actualNodeStatus:ready.nodes.map(n=>({nodeKey:n.nodeKey,status:n.status,reason:n.reason})),visible:p,oldHistoryRefs:history.map(v=>v.ref)};
}
try{
 const before=countSafety(true),beforeRows=snapshot(true),original=physical();result.precheck={...result.precheck,before,beforeRows,original};save();
 await boot('A105 actual DEV60 first open of exact paused known terminal histories',data,home);
 result.afterStartup={safety:countSafety(),rows:snapshot()};assert.deepEqual(result.afterStartup.rows,beforeRows);assert.deepEqual(physical(),original);save();
 const navA=await record('A105','actual Work A conditional original scope',()=>openWork(conditional));if(!navA)throw Error('Stop dependent A scope');
 const gate=await record('A105','same exact artifact independent failure and factual NOT_REQUIRED not PASS',conditionalQuality);
 const navB=await record('A105','actual independent Work B raw result scope',()=>openWork(raw));if(!navB)throw Error('Stop dependent B scope');
 const complete=await record('A105','actual current revision2 consumed result and exact revision1 read-only replay',completeResult);
 const partial=await record('A105','actual source incomplete received not consumed',incompleteResult);
 const now=await record('A105','actual separate current quality and no delivery',currentGate);
 result.livePostcheck={safety:countSafety(),rows:snapshot()};assert.deepEqual(result.livePostcheck.rows,beforeRows);assert.deepEqual(physical(),original);
 await quit('A105 first normal quit');assert(walAbsent());result.firstPostclose={safety:countSafety(true),rows:snapshot(true),physical:physical()};assert.deepEqual(result.firstPostclose.rows,beforeRows);assert.deepEqual(result.firstPostclose.physical,original);save();
 if(!(gate&&complete&&partial&&now))throw Error('Keep observed first-run failure; no second launch');
 // Only the same safe synthetic root after a verified normal exit and exact
 // closed original content preservation; restart itself cannot issue anything.
 await boot('A105 exact same paused history normal restart',data,home);assert.deepEqual(snapshot(),beforeRows);
 const ret=await record('A105','real normal restart: same original Work and exact two original receipts',async()=>{await openWork(raw);const l=await exactResults(raw);await click(by('button[role=tab]','任务'));await click(by('.wy-bot-work-pane button',undefined,{strong:'one'}));const old=raw.results.find(x=>x.result_revision===2);const c=await until(()=>resultCard(old.id),x=>x&&x.text.includes(old.consumer_receipt_id),'restart actual original revision2');assert(c.statuses.some(s=>s.state==='consumed'));await reveal(by('.wy-bot-work-pane .wy-bot-card > small',undefined,{contains:old.id}));await shot('actual-reopen-exact-original-consumed');return {actualReceipts:l,currentCard:c};});
 result.secondLive={safety:countSafety(),rows:snapshot()};assert.deepEqual(result.secondLive.rows,beforeRows);await quit('A105 second normal quit');assert(walAbsent());
 result.postclose={safety:countSafety(true),rows:snapshot(true),physical:physical(),walAbsent:walAbsent()};assert.deepEqual(result.postclose.rows,beforeRows);assert.deepEqual(result.postclose.physical,original);
 result.localEPassed=gate&&complete&&partial&&now&&ret;save();if(!result.localEPassed)process.exitCode=1;
}catch(error){result.driverErrors.push({error:String(error),stack:error.stack});save();if(app){try{await shot('actual-failure');await quit('A105 exact cleanup');}catch(e){result.driverErrors.push({error:'cleanup '+e});}}process.exitCode=1;}
finally{if(app){await app.close();app=undefined;}result.finishedAt=new Date().toISOString();save();}
