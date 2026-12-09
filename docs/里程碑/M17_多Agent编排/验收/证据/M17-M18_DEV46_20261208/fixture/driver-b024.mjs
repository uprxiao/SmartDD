import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,statSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

// Only this single newly prepared, offline, synthetic B024 fixture and current DEV44 package.
const root=realpathSync(dirname(process.argv[1])),common=realpathSync(join(root,'..'));
assert(root.endsWith('/DEV45-b024-offline-ready')&&root.startsWith('/private/tmp/willyou-bot-development.'));
assert.equal(process.env.B024_OFFLINE_UI_APPROVED,'DEV44-one-private-b024-no-provider');
assert.equal(typeof WebSocket,'function');assert.equal(typeof fetch,'function');
const outputName=process.argv[2],receiptName='package-input.json',mode='b024-offline';
assert(/^[A-Za-z0-9_-]{1,100}$/.test(outputName));
const receiptPath=join(root,receiptName),packageInput=JSON.parse(readFileSync(receiptPath,'utf8'));
assert.equal(packageInput.releaseName,'DEV44-release');assert.equal(packageInput.sourceName,'DEV44-source');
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
assert.equal(f.counts.activeNative,0);assert.equal(f.counts.openAgentTurns,0);assert.equal(f.counts.secrets,0);assert.equal(f.counts.attempts,0);
assert(f.nativePreconditions.every(r=>r.terminal));
mkdirSync(out,{mode:0o700});
const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const result={schema:1,kind:'Actual packaged B024 UI/E independent synthetic fixture: draft, prepared withdrawal, and accepted host control; controlled qualification prerequisite only, NO actual native supplier/model/account',mode,startedAt:new Date().toISOString(),executable,asarSHA256:sha(readFileSync(asar)),manifestSHA256:sha(readFileSync(manifest)),packageInputPath:receiptPath,packageInputSHA:sha(readFileSync(receiptPath)),physicalRoot:seedData,physicalDbIdentity:fixtureExecution.databaseIdentity,initialDbSHA:sha(readFileSync(dbFile)),steps:[],launches:[],exits:[],inputs:[],diagnostics:[]};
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
async function click(spec){
  const end=Date.now()+12_000;let last;
  while(Date.now()<end){
    last=await app.evaluate(expression(locate,spec));
    if(last.clickable){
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
const cases=Object.fromEntries(f.cases.map(c=>[c.label,c])),projects=Object.fromEntries(f.projects.map(p=>[p.projectId,p]));
const byLabel=(label)=>cases[label];const receiptOf=(c,key)=>app.invoke('botWorks.launchReceipt',{...c.scope,clientRequestId:key});const historyOf=(c)=>app.invoke('botWorks.launchHistory',c.scope);
const launchButtons=['确认启动','撤回准备','按原拒绝收据重新预检','运行启动预检'];
const cardExpr=()=>app.evaluate(expression(function(){const el=[...document.querySelectorAll('.wy-bot-card')].find(p=>p.querySelector('h3')?.textContent==='启动前核验');if(!el)return null;
  return {text:el.innerText,ids:[...el.querySelectorAll('small[title]')].map(e=>e.title),buttons:[...el.querySelectorAll('button')].map(b=>({text:b.innerText.trim(),disabled:b.disabled})),options:[...el.querySelectorAll('label select')].filter(s=>(s.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()==='启动请求记录').flatMap(s=>[...s.options].map(o=>({value:o.value,label:o.textContent}))),selector:[...el.querySelectorAll('label select')].find(s=>(s.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()==='启动请求记录')?.value??null};
}));
const waitCard=()=>until(cardExpr,c=>!!c,'original launch panel');
const expectedCounts=()=>({workRuns:f.counts.workRuns,allAgentTasks:f.counts.allAgentTasks,allCapabilityRuns:f.counts.allCapabilityRuns,activeNative:0,openAgentTurns:0,attempts:0,delegations:0,secrets:0,allWorks:f.counts.allWorks,planNodes:f.counts.planNodes});
const countQueries={workRuns:'SELECT count(*) n FROM bot_work_runs',allAgentTasks:'SELECT count(*) n FROM agent_tasks',allCapabilityRuns:'SELECT count(*) n FROM capability_runs',activeNative:'SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL',openAgentTurns:"SELECT count(*) n FROM agent_turns WHERE status IN ('dispatching','started')",attempts:'SELECT count(*) n FROM bot_execution_attempts',delegations:'SELECT count(*) n FROM agent_delegations',secrets:'SELECT count(*) n FROM app_secrets',allWorks:'SELECT count(*) n FROM bot_works',planNodes:'SELECT count(*) n FROM bot_plan_nodes',prepRows:'SELECT count(*) n FROM bot_launch_preparations'};
const counts=()=>Object.fromEntries(Object.entries(countQueries).map(([k,q])=>[k,sql(q)[0].n]));
const quote=text=>"'"+String(text).replaceAll("'","''")+"'";
const rowFor=(c,key)=>sql('SELECT id,work_id,client_request_id,intent_digest,state,receipt_id,reject_reason,work_run_id,input_json FROM bot_launch_preparations WHERE work_id='+quote(c.workId)+' AND client_request_id='+quote(key))[0];
const countWorkRuns=c=>sql('SELECT count(*) n FROM bot_work_runs WHERE work_id='+quote(c.workId))[0].n;
async function openWork(c){
  const p=projects[c.scope.projectId],row='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(p.projectId)+']';
  await click(by('[data-testid=nav-home]'));await wait(by(row));const teamEntry=by(row+' [data-testid=sidebar-project-team]');await wait(teamEntry);await click(teamEntry);
  await wait(by('[data-testid=bot-group]'));await expectText(p.teamName);await click(by('.wy-bot-work-list button',c.title,{prefix:true}));await wait(by('h2',c.title));await click(by('button[role=tab]','计划'));await expectText('当前计划');
}
async function assertDisplayed(original,{history=false,requireTerminal=true}={}){
  const expectedKey=original.clientRequestId,receiptId=original.receipt?.id;
  const shown=await until(cardExpr,v=>!!v&&v.text.includes('原请求 '+expectedKey.slice(0,10))&&(!receiptId||v.text.includes('原终结回执 '+receiptId.slice(0,12))), 'exact selected original '+expectedKey);
  assert(shown.ids.includes(expectedKey),'missing exact full original request title');
  if(receiptId&&requireTerminal){assert(shown.ids.includes(receiptId),'missing exact full original receipt title');assert(shown.text.includes(' · '+(original.receipt.reason??original.receipt.state)));}
  if(history)assert(shown.text.includes('仅查看此精确历史请求；不以历史回执发出新请求。'));
  if(receiptId===undefined)assert(!shown.text.includes('原终结回执'));
  return shown;
}
const buttonTexts=card=>card.buttons.filter(x=>!x.disabled).map(x=>x.text);
function noLaunchActions(card){for(const name of launchButtons)assert(!card.buttons.some(b=>b.text===name),'historical or accepted UI exposed '+name);}
function assertButtons(card,...names){for(const n of names)assert(buttonTexts(card).includes(n),'expected actual button '+n+' not available');}

const A=byLabel('A'), B=byLabel('B'), D=byLabel('D');
const draftTitle='B024 独立合成草案 纸盒卡片';
const draftMarkdown='仅测试取消历史。纸盒中的合成卡片，未确认、未受理；不执行。';
const draftCriterion='这里只保存原需求，并随后取消；无任何正式执行。';
const why='B024 私有隔离验收：只取消原已受理 Work，保留原 Run 和收尾回执；无需运行任何任务。';
const workOf=c=>app.invoke('botWorks.get',c.scope);
const controlRows=c=>sql('SELECT id,work_run_id,request_key,action,input_json,receipt_json FROM bot_work_decisions WHERE work_run_id='+quote(c.history[0].run.id));
const observedButtons=()=>app.evaluate(expression(function(){const el=document.querySelector('.wy-bot-work-detail');return el?[...el.querySelectorAll('button')].filter(b=>b.getClientRects().length).map(b=>({text:b.innerText.trim(),disabled:b.disabled,title:b.title})):[];}));
async function fill(spec,text){
  await click(spec);await assertOwned();
  const before=await app.evaluate(expression(locate,spec));assert(before.clickable);
  const focused=await app.evaluate(expression(function(s){return document.activeElement?.matches(s.selector)===true;},spec));assert(focused,'real input did not focus');
  assert.equal(before.value,'','independently fresh field expected');
  await app.cdp('Input.insertText',{text});await until(()=>app.evaluate(expression(locate,spec)),v=>v.value===text,'typed exact text');
  result.inputs.push({instance,kind:'typed',spec,value:text,target:ownedTarget.targetId});
}
async function openGroup(c){
 const p=projects[c.scope.projectId],row='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(p.projectId)+']';
 await click(by('[data-testid=nav-home]'));await wait(by(row));const teamEntry=by(row+' [data-testid=sidebar-project-team]');await wait(teamEntry);await click(teamEntry);await wait(by('[data-testid=bot-group]'));await expectText(p.teamName);
}
const stable=(old,actual)=>{for(const k of ['prepareId','clientRequestId','origin','workId','intentDigest','requirementRevisionId','state','receipt'])assert.deepEqual(actual[k],old[k],k);assert.equal(actual.run?.id??null,old.run?.id??null);};
function noActivity(preps,works){
 const observed=counts();
 assert.equal(observed.prepRows,preps);assert.equal(observed.allWorks,works);
 for(const k of ['workRuns','allAgentTasks','allCapabilityRuns','activeNative','openAgentTurns','attempts','delegations','planNodes','secrets'])assert.equal(observed[k],expectedCounts()[k],k);
 return observed;
}
const actions=['确认此需求版本','修改需求','取消工作','运行启动预检','确认启动','撤回准备','继续','取消并等待原收尾'];
let withdrew=null,newDraft=null,acceptedDecision=null;
async function first(){
 const oldA=A.history[0],oldB=B.history[0];
 await record('B024-E-prepared-original-and-withdraw','Actual original UI withdraws same prepared request, returns single known rejected receipt/no Run, D original independent request untouched',async()=>{
   await openWork(A);const before=await receiptOf(A,oldA.clientRequestId);stable(oldA,before);assert.equal(before.state,'prepared');
   const shown=await assertDisplayed(before);assertButtons(shown,'确认启动','撤回准备');assert.equal(countWorkRuns(A),0);await shot('A-original-prepared');
   await click(button('撤回准备','.wy-bot-card'));
   const receipt=await until(()=>receiptOf(A,oldA.clientRequestId),r=>r?.state==='rejected','original known withdrawal');
   assert.equal(receipt.prepareId,before.prepareId);assert.equal(receipt.clientRequestId,before.clientRequestId);assert.equal(receipt.intentDigest,before.intentDigest);
   assert.equal(receipt.receipt.reason,'withdrawn');assert.equal(receipt.receipt.workRunId,null);assert.equal(receipt.run,null);
   const after=await assertDisplayed(receipt);assert(!after.buttons.some(b=>['确认启动','撤回准备'].includes(b.text)));assertButtons(after,'按原拒绝收据重新预检');
   assert.equal(countWorkRuns(A),0);assert.equal((await historyOf(A)).length,1);
   const dOriginal=await receiptOf(D,D.history[0].clientRequestId);stable(D.history[0],dOriginal);
   withdrew=receipt;await shot('A-real-withdrawn');return {before,receipt,after,dOriginal,counts:noActivity(f.counts.prepRows,f.counts.allWorks)};
 });
 await record('B024-E-original-accepted-user-cancel-action','Actual accepted Work same original Run and receipt; explicit UI cancel with reason; persisted original pending-drain decision, no synthetic native termination',async()=>{
   await openWork(B);const before=await receiptOf(B,oldB.clientRequestId);stable(oldB,before);assert.equal(before.state,'accepted');
   const displayed=await assertDisplayed(before);noLaunchActions(displayed);assert.equal(countWorkRuns(B),1);const work=await workOf(B);assert.equal(work.run.id,oldB.run.id);assert.equal(controlRows(B).length,0);
   await shot('B-original-accepted');await click(by('button[aria-label="工作信息"]'));
   await fill(field('控制原因（真实宿主决策）','input','.wy-bot-card'),why);
   await click(button('取消并等待原收尾','.wy-bot-card'));
   const decisions=await until(()=>Promise.resolve(controlRows(B)),rows=>rows.length===1,'actual user original cancel decision');
   const stored=decisions[0],decision=JSON.parse(stored.receipt_json),input=JSON.parse(stored.input_json);
   assert.equal(stored.work_run_id,oldB.run.id);assert.equal(stored.action,'cancel');assert.equal(decision.workRunId,oldB.run.id);assert.equal(decision.pendingDrain,true);assert.equal(decision.reason,why);assert.equal(input.expectedVersion,work.run.version);
   const now=await workOf(B);assert.equal(now.run.id,oldB.run.id);assert.equal(now.state,'accepted');assert(['paused','cancelled'].includes(now.run.state));assert.equal(countWorkRuns(B),1);
   stable(oldB,await receiptOf(B,oldB.clientRequestId));assert.equal((await historyOf(B)).length,2);
   acceptedDecision=stored;await shot('B-actual-control-receipt-visible');return {before,displayed,initialWork:work,stored,decision,now,counts:noActivity(f.counts.prepRows,f.counts.allWorks)};
 });
 await record('B024-E-create-fresh-draft','Actual UI creates a unique unconfirmed synthetic draft; same original group and no Run/no supplier activity',async()=>{
   await openGroup(A);await click(button('新建 Work'));await wait(by('[data-testid=bot-work-draft]'));
   await fill(field('工作目标 / 标题','input','[data-testid=bot-work-draft]'),draftTitle);
   await fill(field('需求正文（Markdown）','textarea','[data-testid=bot-work-draft]'),draftMarkdown);
   await fill(by('[data-testid=bot-work-draft] input[aria-label="验收条件 1"]'),draftCriterion);
   await click(button('保存需求草稿','[data-testid=bot-work-draft]'));
   await wait(by('h2',draftTitle));
   const listed=await app.invoke('botWorks.list',{projectId:A.scope.projectId,teamId:A.scope.teamId});const found=listed.filter(w=>w.requirement.title===draftTitle);
   assert.equal(found.length,1);const work=found[0];newDraft={workId:work.id,title:draftTitle,scope:{...A.scope,workId:work.id},requirement:work.requirement};
   assert.equal(work.state,'draft');assert.equal(work.run,null);assert.equal(work.requirement.markdown,draftMarkdown);assert.equal(work.requirement.acceptanceCriteria[0].description,draftCriterion);
   assert.equal(countWorkRuns(newDraft),0);assert.deepEqual(await historyOf(newDraft),[]);
   await shot('fresh-ordinary-draft');return {work,counts:noActivity(f.counts.prepRows,f.counts.allWorks+1)};
 });
}
async function reopen(){
 if(withdrew)await record('B024-E-A-restart','Same physical DB after normal restart: same exact withdrawn receipt, no resume/confirm/second withdrawal; UI explicitly requires new preflight',async()=>{
   await openWork(A);const old=await receiptOf(A,withdrew.clientRequestId);stable(withdrew,old);assert.equal((await historyOf(A)).length,1);assert.equal(countWorkRuns(A),0);
   const pane=await assertDisplayed(old);assertButtons(pane,'按原拒绝收据重新预检');assert(!pane.buttons.some(b=>['确认启动','撤回准备'].includes(b.text)));await shot('A-reopened-history-no-continue');return {old,pane,counts:noActivity(f.counts.prepRows,f.counts.allWorks+(newDraft?1:0))};
 });
 if(acceptedDecision)await record('B024-E-B-restart','Same original accepted Run, exact original persisted cancellation decision, no new action on restart',async()=>{
   await openWork(B);const actual=await workOf(B);assert.equal(actual.run.id,B.history[0].run.id);assert.equal(actual.state,'accepted');assert.equal(countWorkRuns(B),1);assert.deepEqual(controlRows(B),[acceptedDecision]);
   stable(B.history[0],await receiptOf(B,B.history[0].clientRequestId));await shot('B-reopened-original-cancel-action');return {actual,original:acceptedDecision,counts:noActivity(f.counts.prepRows,f.counts.allWorks+(newDraft?1:0))};
 });
 if(newDraft)await record('B024-E-draft-persist-before-native','Actual draft persisted after normal restart. A separate real application confirmation is still required; no simulated confirmation or RPC write.',async()=>{
   await openGroup(A);await click(by('.wy-bot-work-list button',draftTitle,{prefix:true}));await wait(by('h2',draftTitle));
   const work=await workOf(newDraft);assert.equal(work.state,'draft');assert.equal(work.requirement.id,newDraft.requirement.id);assert.equal(work.requirement.digest,newDraft.requirement.digest);assert.equal(work.run,null);
   assert(await has(button('取消工作','[data-testid=bot-requirement-card]')));await shot('reopened-draft-cancel-available');return {work,buttons:await observedButtons(),nativeDialog:'Not executed until actual confirmation path can be established.'};
 });
}
try{
 await boot('first',seedData,seedHome);await first();await quit('first');
 await boot('restart-same-physical-data',seedData,seedHome);await reopen();await quit('restart');
}catch(error){result.fatal=String(error);result.stack=error.stack;save();if(app)try{await quit('finally-owned-isolated');}catch(err){result.cleanupError=String(err);save();}}
finally{
 const identity=statSync(dbFile,{bigint:true});result.finalDbIdentity={device:String(identity.dev),inode:String(identity.ino)};assert.deepEqual(result.finalDbIdentity,fixtureExecution.databaseIdentity);
 result.finalCounts=Object.fromEntries(Object.entries(countQueries).map(([k,q])=>[k,sql(q)[0].n]));result.endedAt=new Date().toISOString();save();
 if(result.fatal||result.cleanupError||result.steps.some(s=>s.state==='observed-fail'))process.exitCode=1;
}
