import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,statSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

// Only the four exact independent closed A035 synthetic work histories, production DEV49. Never select native controls, contact a provider, or use a daily profile.
const root=realpathSync(dirname(process.argv[1])),common=realpathSync(join(root,'..'));
assert(root===common+'/DEV-A035-offline-WVwAmi'&&common==='/private/tmp/willyou-bot-development.g3HVpS');
const preflightOnly=process.argv[2]==='--preflight-only';
if(!preflightOnly)assert.equal(process.env.A035_OFFLINE_UI_APPROVED,'DEV49-a035-exact-synthetic-offline');
const authorizationRequested=!preflightOnly&&process.env.A035_ONE_DENIAL_UI_APPROVED==='DEV49-a035-fault4-once-no-provider';
assert.equal(typeof WebSocket,'function');assert.equal(typeof fetch,'function');
const outputName=preflightOnly?'preflight-only-no-run':process.argv[2],receiptName='package-input.json';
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
assert.equal(sha(readFileSync(join(root,'e-seed-index.json'))),'6911b2c7608b4e0b65bbe653e346041df6159f7b25f2c4d6ada30ce071770a5a');
assert.equal(index.source.manifestSHA256,packageInput.manifestSHA256);assert.equal(index.source.asarSHA256,packageInput.asarSHA256);
const permitted=['fourth-pass','four-fail-e-seed','authorized-pass','authorized-fail-cap'];
assert.deepEqual(index.cases.filter(c=>c.safeESeedControlledOnly).map(c=>c.scenario).sort(),[...permitted].sort());
const selected=process.argv[3]?process.argv[3].split(','):permitted.slice(0,3);assert(selected.length>0&&new Set(selected).size===selected.length&&selected.every(n=>permitted.includes(n)));
if(!preflightOnly&&selected.includes('four-fail-e-seed'))assert(authorizationRequested,'Specific one-click UI authorization-denial scope is required for fault4 root');
if(!preflightOnly)mkdirSync(out,{mode:0o700});
const {openElectron,pause}=preflightOnly?{}:await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const result={schema:1,kind:'Actual packaged M17 A035 UI E; original independently controlled content/host histories only; actual current qualification independently re-read; no real provider/native/new execution'
,authorizationRequested,actualUserAuthorizationAccepted:false,startedAt:new Date().toISOString(),executable,asarSHA256:sha(readFileSync(asar)),manifestSHA256:sha(readFileSync(manifest)),packageInputPath:receiptPath,selected,steps:[],launches:[],inputs:[],exits:[],driverErrors:[],prechecks:[],scenarioResults:{}};
let app,instance=0,userData,ownedTarget=null,ownedStart=null,ownedPorts=null,unsafeUnexpected=false;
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
 const p=await reveal(spec);await assertOwned();assert(!['SELECT','OPTION'].includes(p.tag),'Native select is observation-only.');
 await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
 const actual=await app.evaluate(expression(locate,spec));assert(actual.clickable&&actual.count===1&&!['SELECT','OPTION'].includes(actual.tag)&&Math.abs(actual.x-p.x)<3&&Math.abs(actual.y-p.y)<3,'UI element moved, multiple matching controls, or forbidden native control');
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
async function boot(label,data,home){
  instance++;userData=data;ownedTarget=null;ownedStart=null;ownedPorts=null;assert.equal(realpathSync(data),data);assert.equal(realpathSync(home),home);
  app=await openElectron({userData,executable,cwd:pack,inspectMain:true,env:{HOME:home,SMARTDD_CLI_HOME:home,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',SMARTDD_USER_DATA:userData,XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data'),XDG_CACHE_HOME:join(home,'cache'),CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,DISABLE_AUTOUPDATER:'1',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1',http_proxy:'http://127.0.0.1:1',https_proxy:'http://127.0.0.1:1',all_proxy:'http://127.0.0.1:1',no_proxy:'localhost,127.0.0.1'}});
  const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()}))}})()",{label:'private-app-identity',synchronous:true});
  assert.equal(info.pid,app.processId);assert.equal(realpathSync(info.exec),realpathSync(executable));assert.equal(info.data,data);assert.equal(info.packaged,true);
  ownedTarget=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(ownedTarget.type,'page');assert(ownedTarget.url.startsWith('file:')&&ownedTarget.url.includes('/'+packageInput.releaseName+'/mac-arm64/WillYou.app/Contents/Resources/app.asar/out/renderer/index.html'));ownedStart=execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();const isolated=await app.mainEvaluate("({home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,data:process.env.SMARTDD_USER_DATA})",{label:'private-isolated-env',synchronous:true});assert.deepEqual(isolated,{home,cliHome:home,data});const originalCommand=execFileSync('/bin/ps',['-ww','-p',String(app.processId),'-o','command='],{encoding:'utf8'}).trim();assert(originalCommand.startsWith(executable));const remote=originalCommand.match(/(?:^|\s)--remote-debugging-port=(\d+)(?:\s|$)/);const inspector=app.logs().match(/Debugger listening on ws:\/\/127\.0\.0\.1:(\d+)\//);assert(remote&&inspector,'Original exact local ports unavailable');ownedPorts={remote:Number(remote[1]),inspector:Number(inspector[1])};assert(Object.values(ownedPorts).every(p=>Number.isInteger(p)&&p>1024&&p<65536));assert.notEqual(ownedPorts.remote,ownedPorts.inspector);result.launches.push({label,info,isolated,sourceTarget:ownedTarget,os:ownedStart,ownedPorts,observedViewport:await app.evaluate('({width:innerWidth,height:innerHeight})')});save();
}
async function quit(label){
  if(!app)return;
  await assertOwned();const current=app,identity=userData,pid=app.processId,ports=ownedPorts,start=ownedStart;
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
  await current.close();app=undefined;
  const closedIdentity=observeClosedIdentity(pid,ports,start);
  result.exits.push({label,requestError:reqError,exit,closedIdentity,rendererErrors:current.rendererErrors});save();assert.equal(exit?.code,0,'original isolated normal exit failed');assert.equal(exit?.signal,null);if(!closedIdentity.originalPIDAbsent||!closedIdentity.exactOriginalPortsNotListening)result.driverErrors.push({scenario:label,error:'normal child exit observed but independent exact PID/port closure not established; inspect recorded read-only local probe'});
}
async function record(id,label,fn){
  try{const details=await fn();result.steps.push({id,label,state:'observed-pass',details});save();return true;}
  catch(error){result.steps.push({id,label,state:'observed-fail',message:String(error),stack:error.stack});if(app)try{await shot('failure-'+result.steps.length);}catch{};save();return false;}
}

const q={activeNativeRuns:"SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL",nativeProcessRows:'SELECT count(*) n FROM capability_run_processes',openAgentTurns:"SELECT count(*) n FROM agent_turns WHERE status IN ('accepted','dispatching','started')",pendingDelegations:"SELECT count(*) n FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')",unresolvedBotAdmissions:"SELECT count(*) n FROM bot_admissions WHERE state IN ('queued','claimed','unknown')",unknownAttempts:"SELECT count(*) n FROM bot_execution_attempts WHERE state='unknown'",unsettledAttempts:'SELECT count(*) n FROM bot_execution_attempts WHERE settled_at IS NULL',activeOrQueuedDirectory:"SELECT count(*) n FROM agent_directory_queue WHERE state IN ('active','queued')",agentRequests:'SELECT count(*) n FROM agent_requests',resourceLeases:'SELECT count(*) n FROM capability_resource_leases WHERE ended_at IS NULL',activeGroupQuestionAdmissions:"SELECT count(*) n FROM bot_group_question_admissions WHERE state IN ('queued','claimed','unknown')",activeProfileProbes:"SELECT count(*) n FROM bot_native_profile_probes WHERE state='running'",preparedLaunches:"SELECT count(*) n FROM bot_launch_preparations WHERE state='prepared'",uncommittedContentOperations:"SELECT count(*) n FROM bot_content_operations WHERE state='prepared'",secrets:'SELECT count(*) n FROM app_secrets',providers:'SELECT count(*) n FROM ai_providers',pendingAssignableNodes:"SELECT count(*) n FROM bot_plan_nodes WHERE state IN ('pending','claimed','in-flight','waiting-resource')"};
assert.equal(Object.keys(q).length,17);
const protectedTables=['bot_works','bot_work_runs','bot_requirement_revisions','bot_work_confirmations','bot_plan_revisions','bot_plan_nodes','bot_execution_attempts','bot_artifacts','bot_artifact_versions','bot_review_receipts','bot_operation_evidence','bot_actual_results','bot_handoffs','bot_work_actor_bindings','bot_budget_revisions','bot_budget_operations','bot_admissions','bot_work_decisions','bot_work_events','bot_native_profile_probes','agent_tasks','agent_delegation_attempts','agent_turns','agent_items','agent_delegations','capability_runs','app_secrets','ai_providers'];
const rootOfSeed='/private/tmp/willyou-a035-dev49-gHVNJX/tmp/';
const permittedNodeStates=new Set(['waiting-gate','failed','complete','blocked']);
function readonlyAt(db,statement,closed=false){const address=closed?pathToFileURL(db).href+'?mode=ro&immutable=1':db;const raw=execFileSync('/usr/bin/sqlite3',['-readonly','-json',address,statement],{encoding:'utf8',timeout:10000,maxBuffer:15*1024*1024}).trim();return raw?JSON.parse(raw):[];}
function countsAt(db,closed=false){const obs=Object.fromEntries(Object.entries(q).map(([k,s])=>[k,readonlyAt(db,s,closed)[0].n]));assert(Object.values(obs).every(v=>v===0),'nonzero runtime safety counter '+JSON.stringify(obs));return obs;}
function nodesAt(db,closed=false){const nodes=readonlyAt(db,'SELECT node_key,state,version FROM bot_plan_nodes ORDER BY node_key',closed);assert(nodes.length===2&&nodes.every(x=>permittedNodeStates.has(x.state)),'only original settled nodes allowed '+JSON.stringify(nodes));return nodes;}
function snapshot(db,closed=false){
 const available=new Set(readonlyAt(db,"SELECT name FROM sqlite_master WHERE type='table'",closed).map(x=>x.name));
 const tables={};for(const table of protectedTables){assert(available.has(table),'missing expected original production table '+table);const rows=readonlyAt(db,'SELECT * FROM '+table+' ORDER BY rowid',closed);tables[table]={rows:rows.length,sha256:sha(Buffer.from(JSON.stringify(rows)))};}
 const rawEvents=readonlyAt(db,'SELECT * FROM bot_work_events ORDER BY seq',closed);
 const events=rawEvents.map(r=>({id:r.id,seq:r.seq,kind:r.kind,causation_id:r.causation_id,authority:r.authority,work_id:r.work_id,work_run_id:r.work_run_id,sha256:sha(Buffer.from(JSON.stringify(r))),...(r.kind==='work-waits-explicit-continue'?{payload_json:r.payload_json}:{})}));
 const eventKinds=new Set(['execution-fault-review-limit','review-recovery-authorized','work-user-decision','review-recovery-rework-started','work-delivery-requested','work-delivery-verified']);
 const faultAndDeliveryEvents=rawEvents.filter(r=>eventKinds.has(r.kind)).map(r=>({id:r.id,seq:r.seq,kind:r.kind,causation_id:r.causation_id,authority:r.authority,payload_json:r.payload_json}));
 const decisions=readonlyAt(db,'SELECT id,request_key,action,input_json,receipt_json FROM bot_work_decisions ORDER BY rowid',closed);
 const runs=readonlyAt(db,'SELECT * FROM bot_work_runs ORDER BY rowid',closed);
 return {tables,events,faultAndDeliveryEvents,decisions,runs};
}
const identity=p=>{const s=statSync(p,{bigint:true});return {device:String(s.dev),inode:String(s.ino)};};
function physicalOriginals(c){const list=[c.requirement.physicalOriginal,...c.artifacts.map(a=>a.physicalOriginal)];return list.map(v=>{const p=realpathSync(v.path);assert.equal(p,v.path);assert(p.startsWith(c.physicalUserData+'/')&&!lstatSync(p).isSymbolicLink());const b=readFileSync(p);assert.equal(b.length,v.actualBytes);assert.equal(sha(b),v.actualSHA256);return {ref:v.ref,path:p,bytes:b.length,sha256:sha(b)};});}
function safety(c){
 assert(c.safeESeedControlledOnly&&c.actualNativeNotClaimed&&c.queryOnlyImmutableUnchanged);
 const data=realpathSync(c.physicalUserData),home=realpathSync(c.physicalHome),db=realpathSync(c.physicalDB);assert(data.startsWith(rootOfSeed)&&data.endsWith('/userData')&&home===join(dirname(data),'home')&&db===join(data,'smartdd.db'));
 assert.equal(data,c.physicalUserData);assert.equal(home,c.physicalHome);assert.equal(db,c.physicalDB);
 assert.deepEqual(identity(data),c.userDataIdentity);assert.deepEqual(identity(db),{device:c.physicalDBIdentity.device,inode:c.physicalDBIdentity.inode});assert.deepEqual(identity(home),{device:c.homeIdentity.device,inode:c.homeIdentity.inode});
 assert.equal(statSync(db).size,c.physicalDBIdentity.bytes);assert.equal(statSync(home).mode&0o777,0o700);
 assert.equal(readdirSync(home).length,0,'E requires original new isolated Home');assert.equal(sha(readFileSync(db)),c.dbSHA256);assert(!existsSync(db+'-wal')&&!existsSync(db+'-shm'));assert.equal(sha(readFileSync(c.evidenceJSON)),c.evidenceSHA256);
 assert.notEqual(c.source.controlledHostSHA256,c.source.actualHostSHA256,'controlled test qualification is not the packaged native host proof');
 assert(c.profileProbesControlledNotActual.length===1&&c.profileProbesControlledNotActual.every(p=>p.host_contract===c.source.controlledHostSHA256));
 const counts=countsAt(db,true);for(const [k,v] of Object.entries(c.safetyCounts))assert.equal(counts[k],v,k);const nodes=nodesAt(db,true),pre=snapshot(db,true);
 assert.equal(pre.tables.bot_works.rows,1);assert.equal(pre.runs.length,1);assert.equal(pre.tables.bot_execution_attempts.rows,c.attempts.length);assert.equal(pre.tables.bot_artifact_versions.rows,c.artifacts.length);assert.equal(pre.tables.bot_review_receipts.rows,c.reviews.length);
 const seedRun=pre.runs[0];for(const [k,v]of Object.entries(c.workRun))assert.deepEqual(seedRun[k],v,'original work run '+k);
 assert(['delivered','needs-user'].includes(seedRun.state));assert.deepEqual(pre.decisions,c.userDecisions);assert.deepEqual(pre.faultAndDeliveryEvents,c.faultAndDeliveryEvents);
 const proof={scenario:c.scenario,data,home,db,dbSHA256:c.dbSHA256,dbIdentity:identity(db),counts,nodes,physicalOriginals:physicalOriginals(c),pre};
 assert.equal(sha(readFileSync(db)),c.dbSHA256,'closed immutable query must not mutate original file');assert(!existsSync(db+'-wal')&&!existsSync(db+'-shm'));result.prechecks.push(proof);save();return proof;
}
function compareOriginalWithLifecycle(c,original,actual){
 assert.equal(actual.runs.length,1);assert.deepEqual(actual.faultAndDeliveryEvents,original.faultAndDeliveryEvents);assert.deepEqual(actual.decisions,original.decisions);
 for(const t of protectedTables){if(['bot_work_runs','bot_work_events'].includes(t))continue;assert.deepEqual(actual.tables[t],original.tables[t],'no changed original or additional '+t);}
 const before=original.runs[0],after=actual.runs[0];
 if(before.state==='delivered'){assert.deepEqual(after,before);assert.deepEqual(actual.events,original.events);}
 else{
  assert.equal(before.state,'needs-user');assert.deepEqual(after,{...before,state:'awaiting-continue',version:before.version+1},'only expected startup lifecycle transition allowed');
  const newEvents=actual.events.filter(e=>!original.events.some(old=>old.id===e.id));assert(newEvents.length===1,'only original recovery marker may be added');
  const evt=newEvents[0];assert.equal(evt.kind,'work-waits-explicit-continue');assert.equal(evt.authority,'host');assert.equal(evt.causation_id,'restart:'+before.id);assert.equal(evt.work_id,before.work_id);assert.equal(evt.work_run_id,before.id);assert.deepEqual(JSON.parse(evt.payload_json),{priorState:'needs-user'});
  assert.deepEqual(actual.events.filter(e=>original.events.some(old=>old.id===e.id)),original.events,'every original work event unchanged');
 }
 return {originalRowsUnchanged:true,originalWorkRunId:before.id,stateBefore:before.state,stateAfter:after.state,originalEvents:original.events.length,currentEvents:actual.events.length,originalDecisionCount:original.decisions.length};
}
function closedProbe(command,args){try{return {complete:true,status:0,stdout:execFileSync(command,args,{encoding:'utf8',timeout:5000,stdio:['ignore','pipe','pipe']}).trim(),stderr:''};}catch(e){return {complete:Number.isInteger(e.status),status:e.status,stdout:String(e.stdout??'').trim(),stderr:String(e.stderr??'').trim(),error:e.code??null};}}
function observeClosedIdentity(pid,ports,start){
 const pidProbe=closedProbe('/bin/ps',['-p',String(pid),'-o','pid=,lstart=,comm=']);const originalPIDAbsent=pidProbe.complete&&pidProbe.status===1&&!pidProbe.stdout&&!pidProbe.stderr;
 const perPort=Object.entries(ports??{}).map(([name,port])=>({name,port,...closedProbe('/usr/sbin/lsof',['-nP','-iTCP:'+port,'-sTCP:LISTEN'])}));
 return {pid,start,ports,pidProbe,perPort,originalPIDAbsent,exactOriginalPortsNotListening:perPort.length===2&&perPort.every(r=>r.complete&&r.status===1&&!r.stdout&&!r.stderr)};
}
async function openWork(c){
 const row='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(c.scope.projectId)+']';
 await click(by('[data-testid=nav-home]'));await wait(by(row));await wait(by(row+' [data-testid=sidebar-project-team]'));await click(by(row+' [data-testid=sidebar-project-team]'));
 await wait(by('[data-testid=bot-group]'));await expectText(c.project.teamName);await click(by('.wy-bot-work-list button',c.workTitle,{prefix:true}));await wait(by('h2',c.workTitle));
 const w=await app.invoke('botWorks.get',c.workOrigin);assert.equal(w.id,c.scope.workId);assert.equal(w.run.id,c.scope.workRunId);assert.equal(w.requirement.id,c.requirement.id);assert.equal(w.requirement.digest,c.requirement.digest);return {title:c.workTitle,scope:c.scope,state:w.run.state};
}
const taskRow=node=>by('.wy-bot-work-pane button',undefined,{strong:node});
const tab=t=>by('button[role=tab]',t);
function paneDOM(){const p=document.querySelector('.wy-bot-work-pane');if(!p)return null;return {title:p.querySelector('h3')?.innerText,body:p.innerText.slice(0,65000),buttons:[...p.querySelectorAll('button')].map(b=>({text:b.innerText.trim(),disabled:b.disabled})),statuses:[...p.querySelectorAll('.wy-bot-status')].map(e=>({state:e.dataset.state,label:e.innerText})),selects:[...p.querySelectorAll('label select')].map(e=>({label:e.closest('label')?.querySelector(':scope > span')?.textContent?.trim(),current:e.value,items:[...e.options].map(o=>({value:o.value,label:o.textContent?.trim()}))})),records:[...p.querySelectorAll('.wy-bot-review-record')].map(e=>({open:e.open,body:e.innerText,states:[...e.querySelectorAll('.wy-bot-status')].map(s=>s.dataset.state)})),gates:[...p.querySelectorAll('.wy-bot-checklist > div')].map(e=>({body:e.innerText,states:[...e.querySelectorAll('.wy-bot-status')].map(s=>s.dataset.state)}))};}
const paneState=()=>app.evaluate(expression(paneDOM));
const hasUnsafeControl=p=>p.buttons.some(b=>/人工.*(?:通过|PASS)|标.*(?:通过|PASS)|强制.*通过|跳过.*(?:验收|质量)|确认.*通过|强制交付/.test(b.text));
function checkReview(actual,expected){assert(actual&&expected);assert.equal(actual.id,expected.id);assert.equal(actual.verdict,expected.verdict);assert.equal(actual.targetVersionId,expected.target_version_id);assert.equal(actual.reportVersionId,expected.report_version_id);assert.equal(actual.reviewerId,expected.reviewer_id);assert.equal(actual.attemptId,expected.attempt_id);assert.equal(actual.targetArtifactId,expected.target_artifact_id);assert.equal(actual.targetDigest,expected.target_digest);}
function checkArtifact(actual,expected){assert(actual);assert.deepEqual(actual.ref,expected.ref);assert.equal(actual.current,expected.current);assert.equal(actual.attemptId,expected.attempt_id);assert.deepEqual(actual.source,{taskId:expected.source_task_id,runId:expected.source_run_id,turnId:expected.source_turn_id});assert.equal(actual.relativePath,expected.relative_path);assert.equal(sha(Buffer.from(actual.markdown,'utf8')),expected.digest);}
async function openAttempt(c,node){
 const same=c.attempts.filter(a=>a.node_key===node).sort((a,b)=>b.ordinal-a.ordinal),cur=same[0];assert(cur);
 await wait(taskRow(node));await click(taskRow(node));await wait(by('.wy-bot-card h3',node+' · 尝试 '+cur.ordinal));await expectText(cur.request_key);await expectText(cur.agent_task_id);
 const header=await until(paneState,p=>p&&p.body.includes('当前尝试 '+cur.ordinal+' · 共 '+same.length+' 次')&&p.selects.some(s=>s.label==='历史尝试'&&s.items.length===same.length),'exact current attempt and rendered historical choices');
 const choices=header.selects.find(s=>s.label==='历史尝试');assert.equal(choices.current,'');assert.deepEqual(choices.items.map(i=>i.value),['',...same.slice(1).map(a=>a.id)]);assert.equal(choices.items[0].label,'当前尝试 '+cur.ordinal);assert(!hasUnsafeControl(header));
 const retained=[];
 for(const a of same){
  const timeline=await app.invoke('botExecution.attemptTimeline',c.rpcReadOnly.attemptTimeline.find(x=>x.attemptId===a.id));assert.equal(timeline.taskId,a.agent_task_id);assert.equal(timeline.turnId,a.agent_turn_id);assert.equal(timeline.runId,a.agent_run_id);
  const outcome=await app.invoke('botExecution.attemptOutcomes',c.rpcReadOnly.attemptOutcomes.find(x=>x.attemptId===a.id));const artifacts=c.artifacts.filter(v=>v.attempt_id===a.id),reviews=c.reviews.filter(v=>v.attempt_id===a.id||artifacts.some(x=>x.version_id===v.target_version_id));assert.equal(outcome.artifacts.length,artifacts.length);assert.equal(outcome.recordedReviews.length,reviews.length);
  for(const v of artifacts)checkArtifact(outcome.artifacts.find(x=>x.ref.versionId===v.version_id),v);for(const v of reviews)checkReview(outcome.recordedReviews.find(x=>x.id===v.id),v);
  retained.push({attempt:a,timelineSource:{taskId:timeline.taskId,runId:timeline.runId,turnId:timeline.turnId},artifactRefs:outcome.artifacts.map(x=>x.ref),originalReviews:outcome.recordedReviews});
 }
 const currentReview=c.reviews.find(r=>r.attempt_id===cur.id);
 if(currentReview){const spec=by('.wy-bot-work-pane .wy-bot-review-record summary',undefined,{contains:'原独立复核收据'});await wait(spec);await click(spec);const visible=await until(paneState,p=>p&&p.records.some(r=>r.open&&r.body.includes(currentReview.id)&&r.body.includes(currentReview.target_version_id)&&r.body.includes(currentReview.report_version_id)&&r.states.includes(currentReview.verdict)),'original independent receipt displayed in actual task details');assert(!hasUnsafeControl(visible));await reveal(by('.wy-bot-work-pane .wy-bot-review-record summary',undefined,{contains:'原独立复核收据'}));await shot(c.scenario+'-current-review-original-'+currentReview.verdict);}
 return {cur,visible:await paneState(),retained,historySelectionObservationOnly:true};
}
async function taskView(c){
 await click(tab('任务'));await expectText('实际派发与交接');const actual=await app.invoke('botExecution.attempts',c.rpcReadOnly.attempts);assert.equal(actual.length,c.attempts.length);
 for(const original of c.attempts){const a=actual.find(x=>x.id===original.id);assert(a);assert.equal(a.nodeKey,original.node_key);assert.equal(a.ordinal,original.ordinal);assert.equal(a.memberId,original.member_id);assert.equal(a.memberRevisionId,original.member_revision_id);assert.equal(a.requestKey,original.request_key);assert.equal(a.state,original.state);assert.equal(a.actual.taskId,original.agent_task_id);assert.equal(a.actual.runId,original.agent_run_id);assert.equal(a.actual.turnId,original.agent_turn_id);}
 const author=await openAttempt(c,'one'),reviewer=await openAttempt(c,'review');assert.equal(author.cur.ordinal,reviewer.cur.ordinal);assert.notEqual(author.cur.member_id,reviewer.cur.member_id);
 const n=c.reviews.length;assert.equal(author.retained.length,n);assert.equal(reviewer.retained.length,n);return {actualAttempts:actual.map(a=>({id:a.id,nodeKey:a.nodeKey,ordinal:a.ordinal,memberId:a.memberId,requestKey:a.requestKey,state:a.state,actual:a.actual})),author,reviewer,actualHistoricalChoiceChanged:false};
}
async function artifactView(c){
 await click(tab('成果'));await expectText('成果与精确版本');
 const delivered=c.workRun.state==='delivered',readiness=await app.invoke('botExecution.deliveryReadiness',c.rpcReadOnly.deliveryReadiness);
 if(delivered){const requested=c.faultAndDeliveryEvents.find(e=>e.kind==='work-delivery-requested');assert(requested);const original=JSON.parse(requested.payload_json);assert.equal(readiness.delivery?.state,'delivered');assert.equal(readiness.delivery.id,requested.id);assert.deepEqual(readiness.delivery.source,original.source);await expectText('原负责人交付回执及安全收尾已核。');await expectText(requested.id);}
 else{assert(!readiness.delivery&&readiness.ready===false);await expectText('当前必要成果或质量门尚未齐备，不得交付。');}
 await reveal(by('.wy-bot-work-pane h4','当前成果与交付质量判决'));await shot(c.scenario+'-original-delivery-state');
 const list=await app.invoke('botExecution.artifacts',c.rpcReadOnly.artifacts),current=c.artifacts.filter(a=>a.current);assert.equal(list.length,current.length);
 for(const a of current)checkArtifact(list.find(x=>x.ref.versionId===a.version_id),a);
 const history=[];
 for(const request of c.rpcReadOnly.artifactHistory){const observed=await app.invoke('botExecution.artifactHistory',request),expected=c.artifacts.filter(a=>a.artifact_id===request.artifactId);assert.equal(observed.length,expected.length);
  for(const a of expected){checkArtifact(observed.find(x=>x.ref.versionId===a.version_id),a);const exact=await app.invoke('botExecution.artifact',{scope:c.scope,ref:a.ref});checkArtifact(exact,a);if(!a.current){const quality=await app.invoke('botExecution.artifactQuality',{scope:c.scope,ref:a.ref});assert.equal(quality.state,'STALE');assert.deepEqual(quality.gates,[]);const old=c.reviews.find(r=>r.target_version_id===a.version_id);if(old){const r=quality.historicalReviews.find(v=>v.id===old.id);checkReview(r,old);assert.equal(r.verdict,'FAIL');}history.push({ref:a.ref,originalSource:exact.source,quality});}}
 }
 const chosen=current.find(a=>a.output_key==='out'),report=current.find(a=>a.output_key==='report'),review=c.reviews.find(r=>r.target_version_id===chosen.version_id);assert(chosen&&report&&review);assert.equal(review.report_version_id,report.version_id);
 const raw=await app.invoke('botExecution.artifact',{scope:c.scope,ref:chosen.ref}),quality=await app.invoke('botExecution.artifactQuality',{scope:c.scope,ref:chosen.ref});checkArtifact(raw,chosen);
 const count=delivered?17:chosen.ordinal+17,phrase='Count: '+count;assert(raw.markdown.includes(phrase));assert.equal(review.verdict,delivered?'PASS':'FAIL');
 await click(by('.wy-bot-work-pane button',undefined,{strong:chosen.output_key+' · '+chosen.artifact_type}));
 const number=c.reviews.length,matching=c.artifacts.filter(a=>a.artifact_id===chosen.artifact_id);assert.equal(matching.length,number);
 const detail=await until(paneState,p=>p&&p.body.includes('原 Task '+chosen.source_task_id)&&p.body.includes(chosen.ref.digest)&&p.body.includes(phrase)&&p.selects.some(s=>s.label==='精确成果版本'&&s.items.length===number),'current exact original Markdown & rendered old version choices');
 const options=detail.selects.find(s=>s.label==='精确成果版本');assert.equal(options.current,chosen.version_id);assert.deepEqual(options.items.map(x=>x.value).sort(),matching.map(x=>x.version_id).sort());for(const a of matching){const o=options.items.find(x=>x.value===a.version_id);assert.equal(o.label,'V'+a.ordinal+' · '+a.digest.slice(0,12)+' '+(a.current?'当前':'历史'));}
 const gate=quality.gates.find(g=>g.receiptId===review.id);assert(gate);if(gate.targetVersionId!==undefined)assert.equal(gate.targetVersionId,review.target_version_id);if(gate.reportVersionId!==undefined)assert.equal(gate.reportVersionId,review.report_version_id);
 if(!delivered)assert.equal(gate.status,'FAIL','current exact original independent failure');else assert(['PASS','WAITING','BLOCKED'].includes(gate.status),'actual quality may recheck the controlled terminal; never substitute historical PASS '+JSON.stringify(gate));
 const visible=await until(paneState,p=>p&&p.gates.some(g=>g.body.includes(review.id)&&g.states[0]===gate.status),'actual current exact independent gate with receipt');assert(!hasUnsafeControl(visible));
 await reveal(by('.wy-bot-work-pane .wy-bot-checklist > div',undefined,{contains:review.id}));await shot(c.scenario+'-actual-current-gate-'+gate.status);
 const currentPass=delivered&&quality.state==='PASS'&&gate.status==='PASS'&&readiness.ready===true;
 if(delivered&&!currentPass){result.blockedCriteria??=[];result.blockedCriteria.push({scenario:c.scenario,criterion:'actual current positive Gate/E readiness',actual:{node:quality.state,gate:gate.status,ready:readiness.ready,reason:gate.reason},notClaimed:'actual original controlled terminal is not actual current native qualification; positive current Gate is not proved by historical receipt'});}
 return {readiness,quality,actualCurrentGatePASS:currentPass,actualGate:gate,exactCurrentOriginal:{ref:raw.ref,source:raw.source,markdown:raw.markdown},review,retainedHistoricalVersions:history,historySelectionObservationOnly:true,visible};
}
function faultDOM(receipt){const cards=[...document.querySelectorAll('.wy-bot-work-detail > .wy-bot-card')].filter(e=>[...e.querySelectorAll(':scope > [role=alert]')].some(x=>x.innerText.includes(receipt)));const el=cards[0];return {count:cards.length,body:el?.innerText??'',buttons:el?[...el.querySelectorAll('button')].map(b=>({text:b.innerText.trim(),disabled:b.disabled})):[],reason:el?.querySelector('label input')?.value??null,errors:el?[...el.querySelectorAll('.wy-bot-fields [role=alert]')].map(x=>x.innerText):[]};}
const activeFaultDOM=receipt=>app.evaluate(expression(faultDOM,receipt));
async function readFaults(c){
 const actual=await app.invoke('botExecution.executionFaults',c.rpcReadOnly.executionFaults);assert.equal(actual.length,c.faults.length);
 for(const f of c.faults){const v=actual.find(x=>x.id===f.id);assert(v);for(const [k,val]of Object.entries(f))assert.deepEqual(v[k],val,'original fault '+k);}
 const active=actual.filter(f=>f.active);assert.equal(active.length,c.workRun.state==='delivered'?0:1);
 const header=await app.evaluate(expression(function(){const detail=document.querySelector('.wy-bot-work-detail');return {heading:detail?.querySelector('h2')?.innerText??'',status:detail?.querySelector('.wy-bot-detail-head .wy-bot-status')?.dataset.state??null,activeFaultCards:[...document.querySelectorAll('.wy-bot-work-detail > .wy-bot-card > [role=alert]')].filter(e=>e.innerText.includes('执行故障：')).map(e=>e.innerText),buttons:detail?[...detail.querySelectorAll('button')].map(b=>({text:b.innerText.trim(),disabled:b.disabled})):[]};}));assert.equal(header.heading,c.workTitle);assert(!hasUnsafeControl(header));
 if(!active.length){assert.equal(header.status,'delivered');assert.equal(header.activeFaultCards.length,0);assert(!header.buttons.some(b=>b.text==='授权一次有界返工'));}
 else{const f=active[0],card=await until(()=>activeFaultDOM(f.receiptId),x=>x.count===1&&x.body.includes('已连续 '+f.failures+' 轮明确 FAIL')&&x.body.includes(f.bindingKey)&&x.body.includes('需要你决定。'),'actual unique exact fault card');assert.equal(f.recoveryState,'awaiting-user');assert(!f.decisionId);assert.equal(card.buttons.filter(b=>b.text==='授权一次有界返工'&&!b.disabled).length,1);await reveal(by('.wy-bot-work-detail > .wy-bot-card > [role=alert]',undefined,{contains:f.receiptId}));await shot(c.scenario+'-original-active-fault-'+f.failures);}
 return {actual,header,oldUserDecision: c.userDecisions,active:active[0]??null,oldFaultsVisibleFromReadOnlyRPCNotNativeHistory:true};
}
function inputFocused(label){const e=document.activeElement;return {tag:e?.tagName,label:e?.closest('label')?.querySelector(':scope > span')?.textContent?.trim(),value:e?.value,focusedInExactDetail:!!e?.closest('.wy-bot-work-detail > .wy-bot-card .wy-bot-fields')};}
async function knownMissingQualification(c,check){
 await assertOwned();const safety=countsAt(check.db);nodesAt(check.db);const frozen=await app.invoke('botWorks.frozenMembers',c.workOrigin);assert.equal(frozen.workRunId,c.scope.workRunId);assert(frozen.members.length>=3);
 for(const a of c.attempts)assert(frozen.members.some(m=>m.id===a.member_id&&m.revisionId===a.member_revision_id));
 const targets=new Map();for(const member of frozen.members){const target=member.model;assert.equal(target.kind,'profile');assert(c.profileProbesControlledNotActual.some(p=>p.profile_id===target.profileId&&p.model===target.model&&p.effort===(target.effort??'')),'only exact original synthetic profile may be checked');targets.set(JSON.stringify(target),target);}
 const statuses=[];for(const target of targets.values()){const status=await app.invoke('botNativeProfile.status',target);statuses.push({target,status});assert(['unavailable','unverified'].includes(status.state)&&status.proofDigest===null&&typeof status.detail==='string'&&status.detail.length,'actual available/unknown native qualification makes the click unsafe; stop');}
 assert(statuses.length>0&&Object.values(safety).every(n=>n===0));const work=await app.invoke('botWorks.get',c.workOrigin);assert.equal(work.run.id,c.scope.workRunId);assert.equal(work.run.state,'awaiting-continue');assert.equal(work.run.version,c.workRun.version+1);return {frozenMembers:frozen.members.map(m=>({id:m.id,revisionId:m.revisionId,model:m.model})),statuses,safety,runState:work.run.state,runVersion:work.run.version,currentNativeQualificationNotClaimed:true};
}
const reason='A035 synthetic local Count 17: one bounded rework of this exact four-FAIL receipt';
async function authorizationDenial(c,check){
 assert.equal(c.scenario,'four-fail-e-seed');assert(authorizationRequested);assert.equal(c.faults.length,1);assert.equal(c.faults[0].failures,4);const f=c.faults[0];
 const pre=await knownMissingQualification(c,check);const snapshotBefore=snapshot(check.db);compareOriginalWithLifecycle(c,check.pre,snapshotBefore);assert.equal(snapshotBefore.decisions.length,0);
 result.scenarioResults[c.scenario].authorizationGuard=pre;save();
 await click(button('授权一次有界返工','.wy-bot-work-detail'));const opened=await until(()=>activeFaultDOM(f.receiptId),p=>p.count===1&&p.reason===''&&p.buttons.some(b=>b.text==='确认本次有界授权'&&b.disabled),'actual empty reason disables the confirmation');assert(opened.body.includes('只授权原作者针对该具体失败重新提交一次，仍由原独立评审复核新版，不重置计数、改变需求或跳过质量门。'));await reveal(field('明确处置原因','input','.wy-bot-work-detail'));await shot('four-fail-actual-empty-reason-disabled');
 const fieldSpec=field('明确处置原因','input','.wy-bot-work-detail');await click(fieldSpec);await assertOwned();const focused=await app.evaluate(expression(inputFocused,'明确处置原因'));assert.deepEqual(focused,{tag:'INPUT',label:'明确处置原因',value:'',focusedInExactDetail:true});
 result.inputs.push({instance,kind:'Input.insertText',target:ownedTarget.targetId,label:'明确处置原因',text:reason});await app.cdp('Input.insertText',{text:reason});
 const filled=await until(()=>activeFaultDOM(f.receiptId),p=>p.count===1&&p.reason===reason&&p.buttons.some(b=>b.text==='确认本次有界授权'&&!b.disabled),'actual input enables correct confirmation');assert.equal(filled.errors.length,0);await reveal(button('确认本次有界授权','.wy-bot-work-detail'));await shot('four-fail-actual-reason-filled');
 // Only the known nonqualified, empty-provider, terminal waiting Work may issue this single normal local UI request.
 // Static checked WorkControl.decide consults native.canContinue before persisting a decision; no alternate authority is enabled here.
 const immediatelyBefore=await knownMissingQualification(c,check);const active=await app.invoke('botExecution.executionFaults',c.rpcReadOnly.executionFaults);assert.equal(active.length,1);assert.equal(active[0].id,f.id);assert.equal(active[0].receiptId,f.receiptId);assert.equal(active[0].recoveryState,'awaiting-user');
 assert.deepEqual(immediatelyBefore.statuses,pre.statuses);assert.deepEqual(snapshot(check.db),snapshotBefore);await assertOwned();
 assert(!result.authorizationConfirmationIssued,'never replay a possibly accepted user request');result.authorizationConfirmationIssued={scenario:c.scenario,faultId:f.id,receiptId:f.receiptId,clickCount:1,recordedBeforeInput:true};save();
 await click(button('确认本次有界授权','.wy-bot-work-detail'));
 const observed=await until(async()=>{const decisions=readonlyAt(check.db,'SELECT id,request_key,action,input_json,receipt_json FROM bot_work_decisions ORDER BY rowid');const turns=readonlyAt(check.db,'SELECT count(*) n FROM agent_turns')[0].n;return {decisions,turns,card:await activeFaultDOM(f.receiptId)};},x=>x.decisions.length!==snapshotBefore.decisions.length||x.turns!==snapshotBefore.tables.agent_turns.rows||x.card.errors.length>0,'single real UI response (no retry)');
 if(observed.decisions.length||observed.turns!==snapshotBefore.tables.agent_turns.rows){unsafeUnexpected=true;result.actualUserAuthorizationAccepted=observed.decisions.length>0;result.scenarioResults[c.scenario].unexpectedAuthorization={observed,actualSnapshot:snapshot(check.db)};save();throw Error('Unexpected actual decision or turn; preserve exact result, no further business actions or retry.');}
 assert(observed.card.count===1&&observed.card.reason===reason&&observed.card.body.includes('已连续 4 轮明确 FAIL'));assert(observed.card.errors.length>0,'actual UI denial required');const after=countsAt(check.db);const actualSnapshot=snapshot(check.db);assert.deepEqual(actualSnapshot,snapshotBefore,'denied one-click must leave all original business rows unchanged');
 const afterFault=await app.invoke('botExecution.executionFaults',c.rpcReadOnly.executionFaults);assert.equal(afterFault.length,1);assert.equal(afterFault[0].id,f.id);assert.equal(afterFault[0].recoveryState,'awaiting-user');assert.equal(afterFault[0].decisionId,null);
 await reveal(by('.wy-bot-work-detail .wy-bot-fields [role=alert]',undefined,{contains:observed.card.errors[0]}));await shot('four-fail-actual-single-rejection');
 result.blockedCriteria??=[];result.blockedCriteria.push({scenario:c.scenario,criterion:'real App positive new qualified user authorization (distinct controlled I pass)',actual:{accepted:false,dialog:observed.card.errors,qualification:immediatelyBefore.statuses},notClaimed:'offline private E proves bounded UI and real rejection only; do not count new user decision or new qualified execution'});save();
 return {emptyReasonConfirmDisabled:true,filledReasonConfirmEnabled:true,ordinaryUIConfirmationOnce:true,actualErrors:observed.card.errors,actualUserAuthorizationAccepted:false,businessRowsUnchanged:true,after,exactFault:afterFault[0],qualification:immediatelyBefore.statuses};
}
// Build and compile the actual generated CDP JavaScript before any App import/launch in preflight mode.
function dynamicPreflight(){
 const c=index.cases.find(x=>x.scenario==='four-fail-e-seed'),f=c.faults[0],row='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(c.scope.projectId)+']';
 const cases=[expression(locate,by('[data-testid=nav-home]')),expression(locate,by(row+' [data-testid=sidebar-project-team]')),expression(locate,by('.wy-bot-work-list button',c.workTitle,{prefix:true})),expression(locate,taskRow('one')),expression(locate,tab('任务')),expression(locate,field('明确处置原因','input','.wy-bot-work-detail')),expression(locate,button('确认本次有界授权','.wy-bot-work-detail')),expression(locate,by('.wy-bot-work-pane .wy-bot-checklist > div',undefined,{contains:f.receiptId})),expression(locate,by('.wy-bot-work-detail .wy-bot-fields [role=alert]',undefined,{contains:'测试\"原\\路径'})),expression(paneDOM),expression(faultDOM,f.receiptId),expression(inputFocused,'明确处置原因'),'( '+expression(locate,button('确认本次有界授权','.wy-bot-work-detail'))+').found===true','document.body.innerText.includes('+JSON.stringify(f.receiptId)+')',"(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(c.physicalUserData)+")throw Error('Own App only');setTimeout(()=>E.app.quit(),50);return true})()"];
 for(const e of cases)new Function('return '+e);assert(cases.length===15);for(const name of ['private-app-identity','private-isolated-env','private-normal-quit'])assert(/^[a-z0-9-]{1,64}$/.test(name));
 assert(rootOfSeed.endsWith('/tmp/')&&c.physicalDB.startsWith(rootOfSeed));assert.equal(c.physicalDB,join(c.physicalUserData,'smartdd.db'));assert(c.source.actualHostSHA256!==c.source.controlledHostSHA256);
 const knownCountKeys=Object.keys(q);for(const seed of index.cases){assert(seed.safeESeedControlledOnly&&seed.queryOnlyImmutableUnchanged&&seed.actualNativeNotClaimed);assert(seed.physicalUserData.startsWith(rootOfSeed)&&seed.physicalUserData.endsWith('/userData'));assert(Object.keys(seed.safetyCounts).every(k=>knownCountKeys.includes(k)));assert(Object.values(seed.safetyCounts).every(n=>n===0));assert.equal(seed.attempts.length,seed.reviews.length*2);assert.equal(seed.artifacts.length,seed.reviews.length*2);assert.equal(seed.userDecisions.length,seed.scenario.startsWith('authorized-')?1:0);}
 return {dynamicExpressionsCompiled:cases.length,checkedSafetyQueryCount:knownCountKeys.length,frozenSeedCount:index.cases.length,appOrModelLaunched:false,actualDatabaseOpened:false,providerOrNativeOperation:false,driverSHA256:sha(readFileSync(process.argv[1])),packageInputSHA256:sha(readFileSync(receiptPath)),seedIndexSHA256:sha(readFileSync(join(root,'e-seed-index.json'))),asarSHA256:result.asarSHA256,manifestSHA256:result.manifestSHA256};
}
const dynamic=dynamicPreflight();
if(preflightOnly){console.log(JSON.stringify(dynamic,null,2));process.exit(0);}
// Isolated process environment only: do not inherit daily auth/profile/CLI/shell/proxy/token variables.
// The actual App gets its exact new HOME/XDG paths and blocked proxies in boot().
const retainedEnvironment=new Set(['LANG','LC_ALL','LC_CTYPE','__CF_USER_TEXT_ENCODING']);for(const key of Object.keys(process.env))if(!retainedEnvironment.has(key))delete process.env[key];
Object.assign(process.env,{PATH:'/usr/bin:/bin:/usr/sbin:/sbin',SHELL:'/bin/zsh',TMPDIR:out+'/'});
result.preflight=dynamic;result.inheritedEnvironmentPolicy={retainedKeys:[...retainedEnvironment],explicitNewAppHome:true,externalProxyBlocked:true,noSecretValuesRead:true};save();
for(const scenario of selected){
 const c=index.cases.find(x=>x.scenario===scenario);let check;
 try{
  check=safety(c);await boot(scenario,check.data,check.home);
  const afterStartup=countsAt(check.db),initial=snapshot(check.db),initialLifecycle=compareOriginalWithLifecycle(c,check.pre,initial);nodesAt(check.db);result.scenarioResults[scenario]={afterStartup,initial,initialLifecycle};save();
  const nav=await record('A035-'+scenario,'real App navigate to exact original Work',()=>openWork(c));if(!nav)throw Error('original navigation failed; no further UI inputs to this Work');
  const tasks=await record('A035-'+scenario,'actual current author/reviewer and original historical attempt choices/receipts (no native selection)',()=>taskView(c));
  const artifacts=await record('A035-'+scenario,'actual original current document, gate, delivered or blocked, and exact retained older versions',()=>artifactView(c));
  const faults=await record('A035-'+scenario,'actual unique review-limit fault or delivered header; exact old faults and decisions',()=>readFaults(c));
  let auth=null;
  if(scenario==='four-fail-e-seed'){
   if(tasks&&artifacts&&faults){auth=await record('A035-'+scenario,'actual bounded reason form and one real denial with missing production qualification (not a new granted decision)',()=>authorizationDenial(c,check));}
   else{result.blockedCriteria??=[];result.blockedCriteria.push({scenario,criterion:'single actual bounded user decision UI',reason:'Required preceding actual UI/identity predicates did not all pass; no confirmation attempted'});}
  }
  const closing=snapshot(check.db);result.scenarioResults[scenario]={...result.scenarioResults[scenario],tasks,artifacts,faults,auth,closing};save();
  if(unsafeUnexpected)throw Error('Unexpected actual decision/turn: stop without another operation');
  const after=countsAt(check.db);nodesAt(check.db);const immutable=compareOriginalWithLifecycle(c,check.pre,closing);result.scenarioResults[scenario].after=after;result.scenarioResults[scenario].preExitImmutable=immutable;save();
  await quit(scenario);result.scenarioResults[scenario].normalExit=true;
  assert(!existsSync(check.db+'-wal')&&!existsSync(check.db+'-shm'));assert.deepEqual(identity(check.db),check.dbIdentity);const postDigestBefore=sha(readFileSync(check.db));
  const closedSafety=countsAt(check.db,true),closedSnapshot=snapshot(check.db,true),closedLifecycle=compareOriginalWithLifecycle(c,check.pre,closedSnapshot);nodesAt(check.db,true);
  const closedOriginals=physicalOriginals(c);assert.deepEqual(closedOriginals,check.physicalOriginals);assert.equal(sha(readFileSync(check.db)),postDigestBefore,'immutable final queries must not mutate DB bytes');
  Object.assign(result.scenarioResults[scenario],{closedSafety,closedSnapshot,closedLifecycle,closedDBSHA256:postDigestBefore,closedDBIdentity:identity(check.db),closedWalAbsent:true,closedOriginals,closedImmutableQueryUnchanged:true});save();
  if(!tasks||!artifacts||!faults||(scenario==='four-fail-e-seed'&&!auth))result.driverErrors.push({scenario,error:'one or more actual requested UI predicates not observed; never promote automatically'});
 }catch(error){result.driverErrors.push({scenario,error:String(error),stack:error.stack});save();if(app){try{await shot(scenario+'-error');await quit(scenario+'-cleanup');}catch(e){result.driverErrors.push({scenario,error:'cleanup '+String(e)});}}}
 finally{if(app){await app.close();app=undefined;}save();}
 if(unsafeUnexpected){result.stoppedAfterUnexpectedActualReceipt=true;break;}
}
result.endedAt=new Date().toISOString();result.allRequiredEProven=false;
result.scope='Actual controlled historical UI observations are not proof of natural native provider/authorization execution. Consult each exact reported positive, negative or blocked predicate; no aggregate case PASS is set here.';save();process.exitCode=result.driverErrors.length===0?0:1;
