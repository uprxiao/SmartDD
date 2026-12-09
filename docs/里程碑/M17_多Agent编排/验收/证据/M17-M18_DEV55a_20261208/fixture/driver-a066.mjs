import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,statSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

// Only this exact new A066 offline isolated fixture. No supplier, native or external task.
const root=realpathSync(dirname(process.argv[1])),common=realpathSync(join(root,'..'));
assert(/^\/private\/tmp\/willyou-bot-development\.[^/]+\/DEV53-A066-offline\.[A-Za-z0-9]+$/.test(root));
assert.equal(root,'/private/tmp/willyou-bot-development.g3HVpS/DEV53-A066-offline.QSqHjS');
assert.equal(process.env.A066_OFFLINE_UI_APPROVED,'DEV49-A066-private-no-provider');
const allowedEnv=new Set(['PATH','HOME','TMPDIR','LANG','TZ','A066_OFFLINE_UI_APPROVED','__CF_USER_TEXT_ENCODING']);
assert.deepEqual(Object.keys(process.env).filter(k=>!allowedEnv.has(k)),[],'Require exact env -i; never inherit account credentials');
assert.equal(typeof WebSocket,'function');assert.equal(typeof fetch,'function');
const outputName=process.argv[2],receiptName='package-input.json',mode='a066-offline';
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
const f=JSON.parse(readFileSync(join(root,'fixture-result.json'),'utf8')),fixtureExecution=JSON.parse(readFileSync(join(root,'fixture-execution.json'),'utf8'));
assert.equal(fixtureExecution.exit,0);assert.equal(sha(readFileSync(join(root,'fixture-result.json'))),fixtureExecution.dataResultSHA);
const seedData=realpathSync(join(root,'userData')),seedHome=realpathSync(join(root,'actual-ui-home')),dbFile=join(seedData,'smartdd.db');
assert.equal(seedData,f.physicalData);const dirIdentity=statSync(seedData,{bigint:true}),dbIdentity=statSync(dbFile,{bigint:true});
assert.deepEqual({dev:String(dirIdentity.dev),ino:String(dirIdentity.ino)},f.dataIdentity);assert.deepEqual({device:String(dbIdentity.dev),inode:String(dbIdentity.ino)},fixtureExecution.databaseIdentity);
assert.equal(fixtureExecution.safeToBoot,true);assert.equal(fixtureExecution.sourceManifestSHA,packageInput.manifestSHA256);assert(fixtureExecution.all343BeforeAfterEqual);assert.equal(sha(readFileSync(dbFile)),fixtureExecution.closedDbSHA);
assert.equal(process.env.HOME,seedHome);assert.equal(process.env.TMPDIR?.replace(/\/$/,''),realpathSync(readFileSync(join(root,'short-tmp.txt'),'utf8').trim()));assert.deepEqual(readdirSync(seedHome),[]);
assert(!['-wal','-shm','-journal'].some(s=>existsSync(dbFile+s)));const n=f.countBaseline;for(const k of ['activeNative','openAgentTurns','secrets','attempts','nonTerminalWorkRuns','pendingNodesInNonterminalRun','delegations','admissions','budgetOperations','queueRows'])assert.equal(n[k],0);
assert(f.actorPreconditions.every(r=>r.terminal));assert.equal(f.noProviderOrNativeExecution,true);assert(fixtureExecution.additionalZero.ai_providers===0&&fixtureExecution.additionalZero.bot_native_profile_probes===0);
assert.deepEqual(fixtureExecution.remainingPrepared,[]);assert.equal(n.prepRows,0);assert.equal(n.budgetRevisions,0);
if(outputName==='--plan'){console.log(JSON.stringify({planOnly:true,appStarted:false,noNative:true,noProvider:true,physicalData:seedData,packageInput:packageInput,closedDbSHA:fixtureExecution.closedDbSHA,remainingPrepared:fixtureExecution.remainingPrepared,counts:n,guard:'exact env, package source, private root/data identity/hash, no runnable history or sidecar'},null,2));process.exit(0);}
mkdirSync(out,{mode:0o700});
const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const result={schema:1,kind:'Actual packaged M17 A066 isolated hard-money rejection and managed-turn policy contrast; no live qualification, physical business actions or supplier',mode,startedAt:new Date().toISOString(),executable,asarSHA256:sha(readFileSync(asar)),manifestSHA256:sha(readFileSync(manifest)),packageInputPath:receiptPath,packageInputSHA:sha(readFileSync(receiptPath)),physicalRoot:seedData,physicalDbIdentity:fixtureExecution.databaseIdentity,initialDbSHA:sha(readFileSync(dbFile)),steps:[],launches:[],exits:[],inputs:[],diagnostics:[]};
let app,instance=0,userData,ownedTarget=null,ownedStart=null;
async function assertOwned(){assert(app&&ownedTarget);const current=await app.cdp('Target.getTargetInfo');assert.equal(current.targetInfo.targetId,ownedTarget.targetId);assert.equal(current.targetInfo.url,ownedTarget.url);assert.equal(execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),ownedStart);assert.equal(await app.evaluate('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))'),true);}
const save=()=>writeFileSync(join(out,'result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});
function expression(fn,...args){const source='('+fn.toString()+')('+args.map(a=>JSON.stringify(a)).join(',')+')';new Function('return '+source);return source;}
function locate(spec){
  const text=el=>(el.textContent||'').trim();
  let els=Array.from(document.querySelectorAll(spec.selector));
  if(spec.text!==undefined)els=els.filter(el=>spec.prefix?text(el).startsWith(spec.text):text(el)===spec.text);
  if(spec.label!==undefined)els=els.filter(el=>(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===spec.label);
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
      return {found:true,clickable:visible&&!el.matches(':disabled'),x,y,hover:!visible,count:els.length,text:text(el).slice(0,250),value:el.value,checked:el.checked,tag:el.tagName};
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
async function click(spec){
  const end=Date.now()+12_000;let last;
  while(Date.now()<end){
    last=await app.evaluate(expression(locate,spec));
    if(last.clickable){
      assert.equal(last.count,1,'Exact control must be unique');
      await assertOwned();result.inputs.push({instance,kind:'click',spec,actual:last,target:ownedTarget.targetId});
      await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});
      await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:last.x,y:last.y});
      await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:last.x,y:last.y});return last;
    }
    if(last.hover){await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});}
    if(last.scroll?.delta){await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:last.scroll.x,y:last.scroll.y,deltaX:0,deltaY:last.scroll.delta});}
    await pause(120);
  }
  throw Error('UI control unavailable '+JSON.stringify(spec)+' last='+JSON.stringify(last));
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
  const statuses=(await current.invoke('agentTasks.list')).map(t=>({taskId:t.taskId,status:t.status}));result.quitPreflights??=[];result.quitPreflights.push({label,statuses});save();
  if(statuses.some(t=>['working','waiting'].includes(t.status))){result.exits.push({label,requestError:'Native active-task confirmation would be required; not attempted',exit:null});await current.close();app=undefined;save();throw Error('Normal exit prerequisite absent');}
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


const cases=Object.fromEntries(f.cases.map(c=>[c.label,c])),A=cases.A,B=cases.B;
const counts={
 workRuns:'SELECT count(*) n FROM bot_work_runs',nonTerminalWorkRuns:'SELECT count(*) n FROM bot_work_runs WHERE ended_at IS NULL',pendingNodesInNonterminalRun:"SELECT count(*) n FROM bot_plan_nodes n JOIN bot_work_runs r ON r.id=n.work_run_id WHERE r.ended_at IS NULL AND n.state='pending'",
 allAgentTasks:'SELECT count(*) n FROM agent_tasks',allCapabilityRuns:'SELECT count(*) n FROM capability_runs',activeNative:'SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL',openAgentTurns:"SELECT count(*) n FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')",attempts:'SELECT count(*) n FROM bot_execution_attempts',delegations:'SELECT count(*) n FROM agent_delegations',admissions:'SELECT count(*) n FROM bot_admissions',budgetOperations:'SELECT count(*) n FROM bot_budget_operations',queueRows:'SELECT count(*) n FROM agent_directory_queue',secrets:'SELECT count(*) n FROM app_secrets',profileCount:'SELECT count(*) n FROM ai_profiles',prepRows:'SELECT count(*) n FROM bot_launch_preparations',allWorks:'SELECT count(*) n FROM bot_works',planNodes:'SELECT count(*) n FROM bot_plan_nodes',budgetRevisions:'SELECT count(*) n FROM bot_budget_revisions',
 ai_providers:'SELECT count(*) n FROM ai_providers',bot_native_profile_probes:'SELECT count(*) n FROM bot_native_profile_probes',application_secret_changes:'SELECT count(*) n FROM application_secret_changes'};
function count0(prepRows,budgetRevisions){const now=Object.fromEntries(Object.entries(counts).map(([k,q])=>[k,sql(q)[0].n]));assert.deepEqual(now,{...f.countBaseline,...fixtureExecution.additionalZero,prepRows,budgetRevisions});return now;}
const budgetOf=c=>app.invoke('botControls.budget',c.scope);
const historyOf=c=>app.invoke('botWorks.launchHistory',c.scope);
const receiptOf=(c,k)=>app.invoke('botWorks.launchReceipt',{...c.scope,clientRequestId:k});
const planOf=c=>app.invoke('botPlans.current',{projectId:c.scope.projectId,teamId:c.scope.teamId,workId:c.workId});
const quote=text=>"'"+String(text).replaceAll("'","''")+"'";
const groupTab=name=>by('nav[aria-label="团队工作四页签"] button[role=tab]',name);
async function openWork(c){
 const p=f.projects.find(p=>p.projectId===c.scope.projectId),row='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(p.projectId)+']';
 await click(by('[data-testid=nav-home]'));await wait(by(row));await click(by(row+' [data-testid=sidebar-project-team]'));await wait(by('[data-testid=bot-group]'));await expectText(p.teamName);
 await click(by('.wy-bot-work-list button',c.title,{prefix:true}));await wait(by('.wy-bot-work-detail h2',c.title));await click(groupTab('计划'));await expectText('当前计划');
}
const budgetCard=()=>app.evaluate(expression(function(){const el=[...document.querySelectorAll('.wy-bot-card')].find(p=>p.querySelector('h3')?.textContent==='Work 预算');if(!el)return null;return {text:el.innerText,buttons:[...el.querySelectorAll('button')].map(b=>({text:b.innerText.trim(),disabled:b.disabled}))};}));
const launchCard=()=>app.evaluate(expression(function(){const el=[...document.querySelectorAll('.wy-bot-card')].find(p=>p.querySelector('h3')?.textContent==='启动前核验');if(!el)return null;return {text:el.innerText,ids:[...el.querySelectorAll('small[title]')].map(e=>e.title),buttons:[...el.querySelectorAll('button')].map(b=>({text:b.innerText.trim(),disabled:b.disabled}))};}));
async function blankInput(spec,text){
 await click(spec);await assertOwned();const v=await app.evaluate(expression(locate,spec));assert.equal(v.value,'');
 const focused=await app.evaluate(expression(function(s){const el=document.activeElement;return !!el&&(el.tagName==='INPUT'||el.tagName==='TEXTAREA')&&el.matches(s.selector)&&(s.label===undefined||(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===s.label);},spec));assert(focused);
 await app.cdp('Input.insertText',{text});await until(()=>app.evaluate(expression(locate,spec)),x=>x.value===text,'actual blank editor input');result.inputs.push({instance,kind:'typed',spec,value:text,target:ownedTarget.targetId});
}
function noUsage(summary){assert.equal(summary.usedManagedTurns,0);assert.equal(summary.reservedManagedTurns,0);assert.equal(summary.unknownOperations,0);assert.deepEqual(summary.operations,[]);}
async function changeBudget(c,kind){
 await openWork(c);const defaultBudget=await budgetOf(c);assert.deepEqual(defaultBudget,c.budgetBaseline);noUsage(defaultBudget);assert.deepEqual(await historyOf(c),[]);
 const plan=await planOf(c);assert.equal(plan.candidate.id,c.plan.id);assert.equal(plan.candidate.digest,c.plan.digest);
 const info=by('button[aria-label="工作信息"]');await click(info);let b=await until(budgetCard,v=>v&&v.buttons.some(b=>b.text==='调整预算'),'actual Work information budget');
 assert(b.text.includes('实际计量未知不记零'));assert(b.text.includes('硬金额上限没有真实可强制证明时会受阻'));
 await click(button('调整预算','.wy-bot-card'));
 const spec=kind==='hard'?field('硬金额上限（需要实际强制证明）','input','.wy-bot-card'):field('宿主回合上限（留空不限）','input','.wy-bot-card');
 await wait(spec);await blankInput(spec,'1');
 const reason=kind==='hard'?'A066 私有原合同：硬金额需要真实可兑现证明；无外部调用。':'A066 私有原合同：只试真实宿主管理次数规则；无外部调用。';
 await blankInput(field('调整原因','input','.wy-bot-card'),reason);
 await shot(c.label+'-actual-budget-edit');
 await click(button('确认预算调整','.wy-bot-card'));
 const expected=f.expected[kind],saved=await until(()=>budgetOf(c),v=>v.policy.id&&JSON.stringify(v.policy.policy)===JSON.stringify(expected),'actual persisted budget policy');
 assert.deepEqual(saved.policy.policy,expected);noUsage(saved);
 const ui=await until(budgetCard,v=>v&&v.buttons.some(b=>b.text==='调整预算'),'actual saved budget view');
 assert(ui.text.includes('已发行 0 · 已预留 0'));assert(ui.text.includes('未知操作 0'));
 if(kind==='count')assert(ui.text.includes('上限 1'));
 await shot(c.label+'-actual-saved-budget');
 return {default:defaultBudget,saved,ui,plan:{id:plan.candidate.id,digest:plan.candidate.digest},reason};
}
async function preflight(c,kind,num){
 const before=await historyOf(c);assert.deepEqual(before,[]);
 // No fake positive ready prerequisites: click actual start preflight only;
 // it must not expose an accept button or create a Run under true blocked qualification.
 const panel=await until(launchCard,v=>v&&v.buttons.some(b=>b.text==='运行启动预检'&&!b.disabled),'actual launch preflight control');
 assert(!panel.buttons.some(x=>['确认启动','撤回准备'].includes(x.text)));
 await click(button('运行启动预检','.wy-bot-card'));
 const hist=await until(()=>historyOf(c),v=>v.length===1&&v[0].state!=='prepared','actual original terminate-rejected preflight');
 assert.equal(hist.length,1);const h=hist[0];assert.equal(h.state,'rejected');assert.equal(h.receipt.reason,'preflight-blocked');assert.equal(h.run,null);assert.equal(h.receipt.workRunId,null);
 const check=h.settlementChecks.find(v=>v.key==='budget'),goal=h.settlementChecks.find(v=>v.key==='goal-and-plan');assert(goal&&check);assert.equal(goal.state,'verified');
 // Exact current native runtime may stop at another real missing prerequisite
 // before it can evaluate money/count at all. Never relabel that shared block
 // as a hard-money-specific or verified managed-count gate.
 const hardSpecific=kind==='hard'&&check.state==='blocked'&&/硬(?:金额|费用|限)|金额计量|供应商.{0,12}计量|扣费保证/.test(check.actual);
 const countGateVerified=kind==='count'&&check.state==='verified';
 if(kind==='hard')assert.equal(check.state,'blocked','Unsupported hard-money policy cannot be verified without enforceable proof');
 else{
  assert(['blocked','verified'].includes(check.state));
  assert(!check.actual.includes('预算已到限'),'One allowed host turn with zero issuance cannot be out of count budget');
  if(countGateVerified)assert(/宿主|回合|次数/.test(check.actual));
 }
 const diagnosticBoundary={hardSpecific,countGateVerified,state:check.state,actual:check.actual,sharedPrerequisiteMayMaskBudget:kind==='hard'?!hardSpecific:!countGateVerified};
 assert(h.settlementChecks.some(x=>x.key!=='budget'&&x.state==='blocked'));
 const actual=await until(launchCard,v=>v&&v.ids.includes(h.clientRequestId)&&v.ids.includes(h.receipt.id),'actual original receipt display');
 assert(actual.text.includes('终结时实际诊断'));assert(actual.text.includes(check.actual));assert(!actual.buttons.some(x=>['确认启动','撤回准备'].includes(x.text)));
 const row=sql('SELECT id,work_id,state,receipt_id,reject_reason,work_run_id FROM bot_launch_preparations WHERE work_id='+quote(c.workId));assert.equal(row.length,1);assert.equal(row[0].id,h.prepareId);assert.equal(row[0].receipt_id,h.receipt.id);assert.equal(row[0].state,'rejected');assert.equal(row[0].work_run_id,null);
 noUsage(await budgetOf(c));await shot(c.label+'-actual-preflight-rejection');
 return {history:hist,check,goal,ui:actual,actualRow:row[0],counts:count0(num,num),diagnosticBoundary,boundary:kind==='hard'?(hardSpecific?'Actual hard-money-specific gate rejected; no verified estimate-only quote or hard enforcement.':'Actual policy/preflight rejected, but missing earlier native prerequisite masks independent hard-money diagnosis; do not treat as money-specific positive E.'):(countGateVerified?'Actual host-count budget gate verified; other native qualification gates blocked. No new accepted work/member claim.':'Managed-turn policy and UI zero count are real; actual preflight budget check blocked at native prerequisite. Do not treat as verified budget gate.')};
}
function policyRows(c){return sql('SELECT id,work_id,ordinal,policy_json,digest,reason,actor_ref,created_at FROM bot_budget_revisions WHERE work_id='+quote(c.workId)+' ORDER BY ordinal');}
async function narrowOldPolicy(){
 // Original A has a known, terminal rejected/no-Run receipt. Narrow only this
 // isolated money limit; never try another launch or issue a native operation.
 assert.deepEqual(await historyOf(A),aReceipt.history);assert.equal(aReceipt.history[0].receipt.workRunId,null);
 const old=await budgetOf(A);assert.deepEqual(old,aBudget.saved);const oldRow=policyRows(A);assert.equal(oldRow.length,1);assert.equal(oldRow[0].id,old.policy.id);
 await openWork(A);
 const info=by('button[aria-label="工作信息"]');await click(info);await until(budgetCard,v=>v&&v.buttons.some(b=>b.text==='调整预算'),'actual old policy panel');
 await click(button('调整预算','.wy-bot-card'));const spec=field('硬金额上限（需要实际强制证明）','input','.wy-bot-card');await wait(spec);await click(spec);
 const before=await app.evaluate(expression(locate,spec));assert.equal(before.value,'1');
 const focused=await app.evaluate(expression(function(s){const e=document.activeElement;return e?.matches(s.selector)&&(e.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===s.label;},spec));assert(focused);
 // HTML number box has no selectionStart API, so the focus and resulting
 // blank value are independently observed before inserting the narrowed text.
 await assertOwned();await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',modifiers:4,key:'a',code:'KeyA',windowsVirtualKeyCode:65,nativeVirtualKeyCode:0,commands:['selectAll']});
 await assertOwned();await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',modifiers:4,key:'a',code:'KeyA',windowsVirtualKeyCode:65,nativeVirtualKeyCode:0});
 await assertOwned();await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8,commands:['deleteBackward']});
 await assertOwned();await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});
 let remaining=await app.evaluate(expression(locate,spec));
 if(remaining.value!==''){
  assert.equal(remaining.value,'1','Unexpected unsaved numeric edit; stop before persist');
  await assertOwned();await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'End',code:'End',windowsVirtualKeyCode:35,commands:['moveToEndOfDocument']});
  await assertOwned();await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'End',code:'End',windowsVirtualKeyCode:35});
  await assertOwned();await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8,commands:['deleteBackward']});
  await assertOwned();await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});
 }
 await until(()=>app.evaluate(expression(locate,spec)),x=>x.value==='','actual old numeric text cleared');
 await assertOwned();await app.cdp('Input.insertText',{text:'0.5'});await until(()=>app.evaluate(expression(locate,spec)),x=>x.value==='0.5','actual narrowed limit text');
 result.inputs.push({instance,kind:'text',spec,value:'0.5',target:ownedTarget.targetId});
 const reason='A066 私有无发行测试：仅将已拒原硬金额配置从1收窄到0.5，保留旧版本及原拒收据。不重预检或继续。';
 await blankInput(field('调整原因','input','.wy-bot-card'),reason);await shot('A-explicit-narrow-version-edit');await click(button('确认预算调整','.wy-bot-card'));
 const expected={...f.expected.hard,hardMoneyLimit:{currency:'USD',maxMicros:500000}};
 const actual=await until(()=>budgetOf(A),v=>v.policy.id!==old.policy.id&&JSON.stringify(v.policy.policy)===JSON.stringify(expected),'actual narrower policy and new version');
 assert.equal(actual.policy.ordinal,old.policy.ordinal+1);noUsage(actual);const rows=policyRows(A);assert.equal(rows.length,2);assert.deepEqual(rows[0],oldRow[0]);assert.equal(rows[1].id,actual.policy.id);assert.deepEqual(JSON.parse(rows[1].policy_json),expected);
 assert.deepEqual(await historyOf(A),aReceipt.history);assert.deepEqual(await historyOf(B),bReceipt.history);assert.deepEqual(await budgetOf(B),bBudget.saved);await shot('A-old-policy-and-rejected-original-retained');
 return {old,actual,oldRawVersion:oldRow[0],allVersions:rows,originalRejectedReceipt:aReceipt.history[0],counts:count0(2,3),boundary:'Explicit local narrowing only after known terminal; original budget and receipt remain, no prepare/accept/issue.'};
}
let aBudget,bBudget,aReceipt,bReceipt;
const phases=[
 ['0','Exact baseline, no prepared/accepted execution, no budget, supplier or credentials',async()=>{const initial=count0(0,0);assert.deepEqual(await budgetOf(A),A.budgetBaseline);assert.deepEqual(await budgetOf(B),B.budgetBaseline);assert.deepEqual(await historyOf(A),[]);assert.deepEqual(await historyOf(B),[]);return initial;}],
 ['1','A actual hard-money policy UI and real preflight rejection (actual budget-specific diagnostic tracked), zero Run/claim/issuance',async()=>{aBudget=await changeBudget(A,'hard');assert.deepEqual(await budgetOf(B),B.budgetBaseline);count0(0,1);aReceipt=await preflight(A,'hard',1);return {aBudget,aReceipt};}],
 ['2','B independent actual managed-turn budget policy and actual preflight diagnosis, no false qualification',async()=>{bBudget=await changeBudget(B,'count');assert.deepEqual(await budgetOf(A),aBudget.saved);assert.deepEqual(await historyOf(A),aReceipt.history);count0(1,2);bReceipt=await preflight(B,'count',2);return {bBudget,bReceipt};}],
 ['3','Both exact terminal original receipts and separate budget semantics unchanged, all execution counts zero',async()=>{assert.deepEqual(await receiptOf(A,aReceipt.history[0].clientRequestId),aReceipt.history[0]);assert.deepEqual(await receiptOf(B,bReceipt.history[0].clientRequestId),bReceipt.history[0]);assert.deepEqual(await budgetOf(A),aBudget.saved);assert.deepEqual(await budgetOf(B),bBudget.saved);return {counts:count0(2,2),A:aReceipt.history[0].receipt,B:bReceipt.history[0].receipt};}],
 ['4','After known rejection, user narrows only the private hard-money policy; both original policy versions and receipts immutable, no new preflight',narrowOldPolicy]
];
try{await boot('DEV49-a066-independent',seedData,seedHome);for(const [id,label,fn] of phases)if(!await record(id,label,fn))throw Error('Stop after original phase '+id+' failure; no dependent action or retry');result.bodyPassed=true;}
catch(error){result.failure=String(error);result.bodyPassed=false;process.exitCode=1;save();}
finally{
 try{if(app)await quit('original-private-normal-exit');}catch(error){result.cleanupFailure=String(error);process.exitCode=1;save();}
 // Do not reuse SQLite CLI -readonly on a closed WAL-mode database without
 // sidecars; capture byte hash and let the independent immutable checker read.
 result.afterClose={dbSHA256:sha(readFileSync(dbFile)),noSidecars:!['-wal','-shm','-journal'].some(s=>existsSync(dbFile+s))};
 result.finishedAt=new Date().toISOString();result.localUIObservationPassed=result.bodyPassed&&!result.cleanupFailure&&result.afterClose.noSidecars;
 result.diagnosticComparisonObserved={hardSpecific:aReceipt?.diagnosticBoundary?.hardSpecific??false,memberCountBudgetVerified:bReceipt?.diagnosticBoundary?.countGateVerified??false,wholeA066F8EstimateOnlyFormalMissing:true};
 result.completeLocalE=false; // actual independent budget-gate/f8 limits are separate, never infer full E
 result.boundary='Local App E observations for actual hard-money policy/refused preflight, managed-turn configuration, exact zero execution/count and retained versions only. A/B actual diagnoses preserved; no actual estimate-only live quote, successful new acceptance, issuer, native qualification or hard enforcement demonstrated.';save();if(!result.localUIObservationPassed)process.exitCode=1;
}
