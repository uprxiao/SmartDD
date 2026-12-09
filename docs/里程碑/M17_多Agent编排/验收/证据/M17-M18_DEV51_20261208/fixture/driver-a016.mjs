import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync,spawn} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,statSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

// Only this single newly prepared, offline, synthetic B024 fixture and current DEV44 package.
const root=realpathSync(dirname(process.argv[1])),common=realpathSync(join(root,'..'));
assert(root.endsWith('/DEV51-A016-offline')&&root.startsWith('/private/tmp/willyou-bot-development.'));
assert.equal(process.env.A016_OFFLINE_UI_APPROVED,'DEV49-a016-private-left-original-keys');
assert.equal(typeof WebSocket,'function');assert.equal(typeof fetch,'function');
const outputName=process.argv[2],receiptName='package-input.json',mode='a016-offline';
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
assert.equal(f.counts.activeNative,0);assert.equal(f.counts.openAgentTurns,0);assert.equal(f.counts.secrets,0);assert.equal(f.counts.attempts,0);
assert(f.nativePreconditions.every(r=>r.terminal));
mkdirSync(out,{mode:0o700});
const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const result={schema:1,kind:'Actual packaged M17 A016 UI/E on new isolated controlled prerequisite: original pending key real UI, bounded local transaction-fault only, no provider or actual native',mode,startedAt:new Date().toISOString(),executable,asarSHA256:sha(readFileSync(asar)),manifestSHA256:sha(readFileSync(manifest)),packageInputPath:receiptPath,packageInputSHA:sha(readFileSync(receiptPath)),physicalRoot:seedData,physicalDbIdentity:fixtureExecution.databaseIdentity,initialDbSHA:sha(readFileSync(dbFile)),steps:[],launches:[],exits:[],inputs:[],diagnostics:[]};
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


const A=byLabel('A'),B=byLabel('B'),D=byLabel('D');
const count0=()=>{const c=counts();for(const k of ['workRuns','allAgentTasks','allCapabilityRuns','activeNative','openAgentTurns','attempts','delegations','secrets','allWorks','planNodes'])assert.equal(c[k],expectedCounts()[k]);return c;};
const originalKey=c=>'wy-bot-launch-original:'+c.scope.projectId+':'+c.scope.teamId+':'+c.workId;
const marker=c=>app.evaluate(expression(function(key){return localStorage.getItem(key);},originalKey(c)));
const paneButtons=p=>p.buttons.filter(b=>!b.disabled).map(b=>b.text);
const noNew=p=>{assert(p.text.includes('原请求结果待核，不生成新键。'));assert(!p.buttons.some(b=>['按原拒绝收据重新预检','运行启动预检','确认启动','撤回准备'].includes(b.text)));};
const stable=(old,newer)=>{for(const k of ['prepareId','clientRequestId','workId','origin','intentDigest','requirementRevisionId'])assert.deepEqual(newer[k],old[k]);};
let originalA=null,lockedReceipt=null,finalA=null,rechecked=null,origD=null;
let activeLock=null;
function startWriterLock(c,ms){
 assert(!activeLock);const original=c.history[0];assert.equal(original.state,'prepared');
 return new Promise((resolve,reject)=>{
  const child=spawn('/usr/bin/python3',['-u',join(root,'independent-writer-lock.py'),dbFile,original.prepareId,original.clientRequestId,String(ms)],{cwd:root,env:{PATH:'/usr/bin:/bin',HOME:seedHome},stdio:['pipe','pipe','pipe']});
  const rec={case:c.label,pid:child.pid,events:[],stderr:'',requestedAt:Date.now(),scope:'BEGIN IMMEDIATE only, rollback; no data mutation'};
  result.locks??=[];result.locks.push(rec);let buf='',started=false,resolveExit;
  const exit=new Promise(res=>{resolveExit=res;});
  child.on('error',e=>{rec.error=String(e);reject(e);resolveExit(null);save();});
  child.stderr.on('data',b=>rec.stderr+=String(b));child.stdin.on('error',e=>{rec.stdinError=String(e);save();});
  child.stdout.on('data',b=>{buf+=b.toString();for(let n;(n=buf.indexOf('\n'))>=0;){const line=buf.slice(0,n);buf=buf.slice(n+1);if(!line.trim())continue;let event;try{event=JSON.parse(line);}catch(e){rec.error=String(e);continue;}rec.events.push(event);save();if(event.state==='LOCKED'&&!started){started=true;resolve({child,rec,exit,release:async()=>{if(child.exitCode===null&&!child.stdin.destroyed){try{child.stdin.end('release\n');}catch{}}const end=await exit;assert.deepEqual(end,{code:0,signal:null});activeLock=null;save();return rec;}});}}});
  child.on('close',(code,signal)=>{rec.exit={code,signal};save();if(!started)reject(Error('Writer lock failed before acquisition '+JSON.stringify(rec)));resolveExit({code,signal});});
  activeLock={child,rec,exit};
 });
}
async function stopLock(){if(!activeLock)return;const {child,rec,exit}=activeLock;if(child.exitCode===null&&!child.stdin.destroyed)try{child.stdin.end('release\n');}catch{};const ended=await exit;rec.cleanup=ended;activeLock=null;save();}
async function precommitFault(){
 await openWork(A);const old=await receiptOf(A,A.history[0].clientRequestId);stable(A.history[0],old);assert.equal(old.state,'prepared');const first=await assertDisplayed(old);assertButtons(first,'撤回准备');assert.equal(await marker(A),null);
 const lock=await startWriterLock(A,8500);
 try{
  await click(button('撤回准备','.wy-bot-card'));
  const key=await until(()=>marker(A),v=>v===old.clientRequestId,'actual UI persisted original pending key');assert.equal(key,old.clientRequestId);
  const pending=await until(cardExpr,v=>v&&v.text.includes('原请求结果待核，不生成新键。')&&paneButtons(v).includes('查询原收据'),'original query after controlled real write timeout');
  noNew(pending);await shot('A-pending-no-new-key');
  const lockReceipt=await lock.release();assert.equal(lockReceipt.events[0].mutations,0);assert(lockReceipt.events.some(v=>v.state==='RELEASED'&&v.mutations===0));
  const original=await receiptOf(A,old.clientRequestId);stable(old,original);assert.equal(original.state,'prepared');assert.equal(original.run,null);assert.equal((await historyOf(A)).length,1);
  assert.equal(await marker(A),old.clientRequestId);lockedReceipt=original;originalA=old;
  const after=count0();assert.equal(after.prepRows,f.counts.prepRows);return {old,pending,original,key,lockReceipt,counts:after,boundary:'Known scoped writer reservation fault, actual UI had no terminal reply; original still prepared. NOT aftercommit lost response.'};
 }finally{await stopLock();}
}
async function restartOriginalQuery(){
 await openWork(A);const pending=await until(cardExpr,v=>v&&v.text.includes('原请求结果待核，不生成新键。')&&paneButtons(v).includes('查询原收据'),'real restart retained original pending identity');
 noNew(pending);assert.equal(await marker(A),originalA.clientRequestId);const before=await receiptOf(A,originalA.clientRequestId);stable(lockedReceipt,before);assert.equal(before.state,'prepared');await shot('A-reopened-pending-original');
 await click(button('查询原收据','.wy-bot-card'));await until(()=>marker(A),v=>v===null,'actual query clears original local pending only after reply');
 const now=await receiptOf(A,originalA.clientRequestId);stable(before,now);assert.equal(now.state,'prepared');assert.equal(now.run,null);assert.equal((await historyOf(A)).length,1);const view=await assertDisplayed(now);assertButtons(view,'撤回准备');assert(!view.buttons.some(b=>['运行启动预检','按原拒绝收据重新预检'].includes(b.text)));
 await shot('A-actual-query-same-original-prepared');return {before,view,now,counts:count0()};
}
async function terminalThenNew(){
 const old=await receiptOf(A,originalA.clientRequestId);assert.equal(old.state,'prepared');assert.equal(await marker(A),null);
 await click(button('撤回准备','.wy-bot-card'));
 const terminal=await until(()=>receiptOf(A,old.clientRequestId),r=>r?.state==='rejected','one original known withdrawal');
 stable(old,terminal);assert.equal(terminal.receipt.reason,'withdrawn');assert.equal(terminal.run,null);assert.equal((await historyOf(A)).length,1);await until(()=>marker(A),v=>v===null,'actual terminal reply');
 const shown=await assertDisplayed(terminal);assertButtons(shown,'按原拒绝收据重新预检');finalA=terminal;await shot('A-original-terminal-rejection');
 await click(button('按原拒绝收据重新预检','.wy-bot-card'));
 const records=await until(()=>historyOf(A),v=>v.length===2&&v[0].state!=='prepared','new unique original successor only after known terminal');
 const [n,previous]=records;stable(terminal,previous);assert.equal(previous.receipt.id,terminal.receipt.id);assert.notEqual(n.clientRequestId,old.clientRequestId);
 // No accept; current actual native qualification intentionally absent, independent preflight must reject.
 assert.equal(n.state,'rejected');assert.equal(n.run,null);assert.equal(n.receipt.workRunId,null);assert.equal(n.receipt.reason,'preflight-blocked');
 const persisted=rowFor(A,n.clientRequestId);assert.equal(JSON.parse(persisted.input_json).previousRejectedReceiptId,terminal.receipt.id);
 const cv=await assertDisplayed(n);rechecked=n;await shot('A-actual-new-recheck-blocked');const after=count0();assert.equal(after.prepRows,f.counts.prepRows+1);return {terminal,shown,newReceipt:n,previous,cv,actualInput:JSON.parse(persisted.input_json),counts:after};
}
async function acceptedSame(){
 await openWork(B);const old=B.history[0],actual=await receiptOf(B,old.clientRequestId);stable(old,actual);assert.equal(actual.state,'accepted');assert.equal(actual.run.id,old.run.id);
 const shown=await assertDisplayed(actual);noLaunchActions(shown);assert.equal(countWorkRuns(B),1);await shot('B-same-original-accepted-run');return {actual,shown,counts:count0()};
}
async function aftercommitObservation(){
 await openWork(D);const before=await receiptOf(D,D.history[0].clientRequestId);stable(D.history[0],before);assert.equal(before.state,'prepared');assert.equal(await marker(D),null);
 await app.cdp('Page.enable');const events=[],removers=['Page.frameStartedLoading','Runtime.executionContextsCleared','Page.frameNavigated'].map(name=>app.onCDP(name,e=>{events.push({name,at:Date.now(),frameId:e.frameId??e.frame?.id??null});}));
 const lock=await startWriterLock(D,7500);let released=null;let reloadError=null;
 try{
  await click(button('撤回准备','.wy-bot-card'));await until(()=>marker(D),v=>v===before.clientRequestId,'D actual pending marker');
  const oldPane=await waitCard();assert(oldPane.text.includes('原请求结果待核'));
  // Controlled client navigation, only this isolated target. No DOM, storage or RPC mutation.
  const requested=Date.now();const reload=app.cdp('Page.reload',{ignoreCache:false}).catch(e=>{reloadError=String(e);return null;});
  const end=requested+1400;while(Date.now()<end&&!events.some(e=>e.name==='Runtime.executionContextsCleared'||e.name==='Page.frameStartedLoading'))await pause(50);
  released=await lock.release();await Promise.race([reload,pause(8000)]);for(const remove of removers)remove();
  await app.waitFor('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))',15000);
  await assertOwned();await openWork(D);
  const original=await receiptOf(D,before.clientRequestId);stable(before,original);assert.equal(original.run,null);
  const persisted=await marker(D),view=await waitCard();
  const actualLost=original.state==='rejected'&&original.receipt?.reason==='withdrawn'&&persisted===before.clientRequestId&&events.some(e=>e.name==='Runtime.executionContextsCleared'&&e.at<released.events.find(v=>v.state==='RELEASED').time);
  let final=original;
  if(persisted===before.clientRequestId){
   noNew(view);await shot('D-reloaded-original-pending');await click(button('查询原收据','.wy-bot-card'));await until(()=>marker(D),v=>v===null,'D actual same-key original response after reload');
   final=await receiptOf(D,before.clientRequestId);stable(original,final);assert.deepEqual(final.receipt,original.receipt);
  }
  assert.equal((await historyOf(D)).length,2);assert.equal(countWorkRuns(D),0);const countsNow=count0();assert.equal(countsNow.prepRows,f.counts.prepRows+1);
  result.aftercommitStatus=actualLost?'actual committed withdrawal original response not consumed by reloaded client':'not proven aftercommit response loss; observed exact original, no new issuance';save();
  return {before,original,final,persisted,view,events,requested,reloadError,lock:released,actualLost,counts:countsNow};
 }finally{for(const rem of removers)rem();await stopLock();}
}
try{
 await boot('first',seedData,seedHome);count0();
 const a=await record('A016-E-real-pending-write-fault','Real user withdrawal under scoped transaction fault preserves exact pending original',precommitFault);await quit('first');
 await boot('restart-same-physical-data',seedData,seedHome);
 if(a&&originalA){
  const q=await record('A016-E-actual-reopen-query-original','Real restart shows pending, user queries exact original, no new key',restartOriginalQuery);
  if(q)await record('A016-E-actual-recheck-only-after-terminal','Known terminal no Run permits one new actual preflight bound to original receipt',terminalThenNew);
 }else result.steps.push({id:'A016-E-actual-reopen-query-original',state:'blocked-by-no-original-pending-evidence'});
 await record('A016-E-accepted-same-run','Original accepted Work view restores same exact Run, no new execution',acceptedSame);
 if(rechecked)await record('A016-E-observe-aftercommit-lost-response','Distinct D controlled actual renderer reload before response; prove exact receipt or retain unproven',aftercommitObservation);
 result.finalBeforeExitCounts=count0();await quit('restart');
}catch(error){result.fatal=String(error);result.stack=error.stack;save();if(app)try{await stopLock();await quit('finally-owned-isolated');}catch(err){result.cleanupError=String(err);save();}}
finally{
 await stopLock();const item=statSync(dbFile,{bigint:true});result.finalDbIdentity={device:String(item.dev),inode:String(item.ino)};assert.deepEqual(result.finalDbIdentity,fixtureExecution.databaseIdentity);
 result.endedAt=new Date().toISOString();save();if(result.fatal||result.cleanupError||result.steps.some(s=>s.state==='observed-fail'||s.state.startsWith('blocked')))process.exitCode=1;
}
