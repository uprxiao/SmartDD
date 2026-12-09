import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,statSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),common=realpathSync(join(root,'..'));
assert(root.endsWith('/DEV23-E-history-A-ready')&&root.startsWith('/private/tmp/willyou-bot-development.'));
assert.equal(process.env.HISTORY_UI_APPROVED,'1','Shared isolated App UI is not authorized for this invocation');
assert.equal(typeof WebSocket,'function','Use the checked installed Node22 with native WebSocket before launching App');
assert.equal(typeof fetch,'function');
const outputName=process.argv[2],receiptName=process.argv[3],mode=process.argv[4];
assert(/^[A-Za-z0-9_-]{1,100}$/.test(outputName)&&/^[A-Za-z0-9_-]+\.json$/.test(receiptName)&&['old-read','final'].includes(mode));
const receiptPath=join(root,receiptName),packageInput=JSON.parse(readFileSync(receiptPath,'utf8'));
assert(/^DEV2[23](?:[a-z])?-release$/.test(packageInput.releaseName)&&/^DEV2[23](?:[a-z])?-source$/.test(packageInput.sourceName));
assert(mode==='old-read'?packageInput.releaseName==='DEV22-release':/^DEV23(?:[a-z])?-release$/.test(packageInput.releaseName));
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
const result={schema:1,kind:'Actual packaged UI/E of privately prepared original histories; controlled qualification prerequisite only; NO actual native supplier/model/account',mode,startedAt:new Date().toISOString(),executable,asarSHA256:sha(readFileSync(asar)),manifestSHA256:sha(readFileSync(manifest)),packageInputPath:receiptPath,packageInputSHA:sha(readFileSync(receiptPath)),physicalRoot:seedData,physicalDbIdentity:fixtureExecution.databaseIdentity,initialDbSHA:sha(readFileSync(dbFile)),steps:[],launches:[],exits:[],inputs:[],diagnostics:[]};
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
async function selectValue(spec,value){
  const optionInfo=()=>app.evaluate(expression(function(s,v){
    const options=[...document.querySelectorAll(s.selector)].filter(el=>s.label===undefined||(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===s.label);
    const el=options[s.index??0];if(!el)return null;
    return {value:el.value,current:el.selectedIndex,index:[...el.options].findIndex(o=>o.value===v),length:el.options.length,disabled:el.disabled};
  },spec,value));
  await app.waitFor('('+expression(function(s,v){const e=[...document.querySelectorAll(s.selector)].find(el=>s.label===undefined||(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===s.label);return !!e&&[...e.options].some(o=>o.value===v);},spec,value)+')',8000);
  const old=await optionInfo();assert(old&&old.index>=0&&!old.disabled);
  if(old.value===value)return;
  await click(spec);
  const key=async(key,code,windowsVirtualKeyCode)=>{for(const type of ['rawKeyDown','keyUp']){await assertOwned();await app.cdp('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode});}};
  // Actual Chromium select interaction with bounded keyboard navigation. No DOM assignment.
  await key('Home','Home',36);
  for(let i=0;i<old.index;i++)await key('ArrowDown','ArrowDown',40);
  await key('Enter','Enter',13);
  const first=await optionInfo();if(first?.value===value)return;
  // Some background Chromium states keep the actual selection but do not expose an open menu.
  // Dismiss any page control menu and move from the *observed* selected index.
  await key('Escape','Escape',27);
  const current=await optionInfo();assert(current&&current.current>=0);
  const count=current.index-current.current;
  for(let i=0;i<Math.abs(count);i++)await key(count>0?'ArrowDown':'ArrowUp',count>0?'ArrowDown':'ArrowUp',count>0?40:38);
  await key('Tab','Tab',9);
  assert.equal((await optionInfo())?.value,value,'actual select control did not commit target');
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
const selectorSpec=field('启动请求记录','select','.wy-bot-card');
const expectedCounts=()=>({workRuns:f.counts.workRuns,allAgentTasks:f.counts.allAgentTasks,allCapabilityRuns:f.counts.allCapabilityRuns,activeNative:0,openAgentTurns:0,attempts:0,delegations:0,secrets:0,allWorks:f.counts.allWorks,planNodes:f.counts.planNodes});
const countQueries={workRuns:'SELECT count(*) n FROM bot_work_runs',allAgentTasks:'SELECT count(*) n FROM agent_tasks',allCapabilityRuns:'SELECT count(*) n FROM capability_runs',activeNative:'SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL',openAgentTurns:"SELECT count(*) n FROM agent_turns WHERE status IN ('dispatching','started')",attempts:'SELECT count(*) n FROM bot_execution_attempts',delegations:'SELECT count(*) n FROM agent_delegations',secrets:'SELECT count(*) n FROM app_secrets',allWorks:'SELECT count(*) n FROM bot_works',planNodes:'SELECT count(*) n FROM bot_plan_nodes',prepRows:'SELECT count(*) n FROM bot_launch_preparations'};
const counts=()=>Object.fromEntries(Object.entries(countQueries).map(([k,q])=>[k,sql(q)[0].n]));
const quote=text=>"'"+String(text).replaceAll("'","''")+"'";
const rowFor=(c,key)=>sql('SELECT id,work_id,client_request_id,intent_digest,state,receipt_id,reject_reason,work_run_id,input_json FROM bot_launch_preparations WHERE work_id='+quote(c.workId)+' AND client_request_id='+quote(key))[0];
const countWorkRuns=c=>sql('SELECT count(*) n FROM bot_work_runs WHERE work_id='+quote(c.workId))[0].n;
function assertNoActivity(expectedPrepRows){const observed=counts();assert.deepEqual(observed,{...expectedCounts(),prepRows:expectedPrepRows});return observed;}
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
async function selectCurrentOrOld(value){await selectValue(selectorSpec,value);const observed=await until(cardExpr,c=>!!c&&c.selector===value,'request history selector');return observed;}
function immutableReceipt(original,observed){
  assert(observed);for(const key of ['prepareId','clientRequestId','origin','workId','intentDigest','expectedConfigDigest','requirementRevisionId','plan','checks','settlementChecks','preparedAt','expiresAt','state','receipt'])assert.deepEqual(observed[key],original[key],'original receipt field '+key);
  if(original.run){assert.equal(observed.run?.id,original.run.id);assert.equal(observed.run?.snapshotId,original.run.snapshotId);}else assert.equal(observed.run,null);
}
async function readExactHistory(c,originals){const got=await historyOf(c);assert.equal(got.length,originals.length);for(let i=0;i<got.length;i++){immutableReceipt(originals[i],got[i]);const r=await receiptOf(c,got[i].clientRequestId);immutableReceipt(got[i],r);}return got;}
const openHistorical=(c,original)=>selectCurrentOrOld(original.clientRequestId).then(()=>assertDisplayed(original,{history:true}));
async function storageKeys(){return app.evaluate(expression(function(scopes){return scopes.map(s=>({label:s.label,value:localStorage.getItem('wy-bot-launch-original:'+s.scope.projectId+':'+s.scope.teamId+':'+s.scope.workId)}));},f.cases.map(c=>({label:c.label,scope:c.scope}))));}
let withdrawnA=null,recheckedA=null;
async function oldProbe(){
  // The previous source lacks accepted history and selection; preserve the real
  // actual UI red under this previous packaged baseline. No preview mutator.
  await record('DEV22-OLD-B','Old App accepted original should expose the same actual receipt history',async()=>{const b=byLabel('B');await openWork(b);await waitCard();const shown=await cardExpr();assert(shown.text.includes('原请求 '+b.history[0].clientRequestId.slice(0,10)));return {visible:shown,original:b.history[0].clientRequestId};});
  await record('DEV22-OLD-C','Old App rejected original must expose independently selectable old receipt',async()=>{const c=byLabel('C');await openWork(c);const shown=await waitCard();assert(shown.options.some(o=>o.value===c.history[1].clientRequestId),'actual prior app has no old receipt selector');return {visible:shown};});
  assertNoActivity(f.counts.prepRows);
}
async function currentChecks(){
  const A=byLabel('A'),B=byLabel('B'),C=byLabel('C'),D=byLabel('D'),E=byLabel('E');
  const a0=await record('A014-E-A-current','Actual A original unterminal prepared from original project/team/Work; no new Run',async()=>{
    await openWork(A);const actual=(await readExactHistory(A,A.history))[0],shown=await assertDisplayed(actual);assertButtons(shown,'确认启动','撤回准备');assert.equal(countWorkRuns(A),0);await shot('A-initial-prepared');return {actual,shown,counts:assertNoActivity(f.counts.prepRows)};
  });
  const a1=a0&&await record('A014-E-A-withdraw','Actual UI withdraws original preparation once, same original key/id, terminal reject and no Run',async()=>{
    const before=await receiptOf(A,A.history[0].clientRequestId);immutableReceipt(A.history[0],before);await assertOwned();await click(button('撤回准备','.wy-bot-card'));
    const actual=await until(()=>receiptOf(A,before.clientRequestId),r=>r?.state==='rejected','actual original withdrawn receipt');
    assert.equal(actual.prepareId,before.prepareId);assert.equal(actual.clientRequestId,before.clientRequestId);assert.equal(actual.intentDigest,before.intentDigest);assert.equal(actual.receipt.reason,'withdrawn');assert.equal(actual.receipt.workRunId,null);assert.equal(actual.run,null);assert.equal(countWorkRuns(A),0);
    withdrawnA=actual;const shown=await assertDisplayed(actual);assert(!shown.buttons.some(b=>['确认启动','撤回准备'].includes(b.text)));assertButtons(shown,'按原拒绝收据重新预检');assert.equal(rowFor(A,before.clientRequestId).receipt_id,actual.receipt.id);
    await shot('A-real-withdrawn');return {before,actual,shown,counts:assertNoActivity(f.counts.prepRows)};
  });
  if(a1)await record('A016/B023-E-recheck','Actual new preflight UI only acknowledges exact latest rejected/no-Run receipt; production lacking qualification rejects with no issue',async()=>{
    assert(withdrawnA);const before=await readExactHistory(A,[withdrawnA]);assert.equal(before.length,1);await click(button('按原拒绝收据重新预检','.wy-bot-card'));
    const history=await until(()=>historyOf(A),rows=>rows.length===2,'new physical request after original terminal ack');const [latest,old]=history;
    assert.notEqual(latest.clientRequestId,withdrawnA.clientRequestId);immutableReceipt(withdrawnA,old);assert.equal(latest.state,'rejected');assert.equal(latest.run,null);assert.equal(latest.receipt.workRunId,null);assert.equal(latest.receipt.reason,'preflight-blocked');
    const actualRow=rowFor(A,latest.clientRequestId),input=JSON.parse(actualRow.input_json);assert.equal(input.previousRejectedReceiptId,withdrawnA.receipt.id);assert.equal(input.clientRequestId,latest.clientRequestId);assert.equal(actualRow.work_run_id,null);assert(latest.settlementChecks?.some(check=>check.state==='blocked'));
    assert(latest.settlementChecks.some(check=>check.actual.includes('原生')||check.actual.includes('Profile')||check.actual.includes('执行器')),'actual blocked supplier reason missing');
    recheckedA=latest;const shown=await assertDisplayed(latest);assert(shown.text.includes('当前实际准入存在硬性受阻'));assert(!shown.buttons.some(b=>['确认启动','撤回准备'].includes(b.text)));
    assert.equal(countWorkRuns(A),0);await shot('A-actual-production-recheck-blocked');return {newReceipt:latest,old,actualStoredInput:input,shown,counts:assertNoActivity(f.counts.prepRows+1)};
  });
  if(!a1)result.steps.push({id:'A016/B023-E-recheck',state:'blocked-by-original-UI-receipt',reason:'No new key issued because prior actual withdrawal remains unknown or unavailable'});
  const expectedCurrentPreps=()=>f.counts.prepRows+(recheckedA?1:0);
  await record('A014/A017-E-B-accepted','Actual B accepted original is historical read-only; exact accepted receipt and original single run, no launch action',async()=>{
    await openWork(B);const now=await readExactHistory(B,B.history),shown=await assertDisplayed(now[0]);noLaunchActions(shown);assert.equal(countWorkRuns(B),1);assert.equal(now[0].run.id,B.history[0].run.id);
    const stored=rowFor(B,now[0].clientRequestId);assert.equal(stored.receipt_id,B.history[0].receipt.id);assert.equal(stored.work_run_id,B.history[0].run.id);await shot('B-original-accepted');return {history:now,shown,counts:assertNoActivity(expectedCurrentPreps())};
  });
  await record('A014/A017-E-B-old','Actual accepted Work selects its own earlier rejected receipt, no new prepare/accept/withdraw, returns to same accepted original',async()=>{
    await openWork(B);await assertDisplayed(B.history[0]);const old=await openHistorical(B,B.history[1]);noLaunchActions(old);await shot('B-historical-rejected');await selectCurrentOrOld('');const current=await assertDisplayed(B.history[0]);noLaunchActions(current);const history=await readExactHistory(B,B.history);return {old,current,history,counts:assertNoActivity(expectedCurrentPreps())};
  });
  await record('A016/A017/B023-E-C','Actual C two distinct original rejected histories selected by full original key; historical cannot prepare, latest has exact diagnostics',async()=>{
    await openWork(C);const latest=await assertDisplayed(C.history[0]);assertButtons(latest,'按原拒绝收据重新预检');assert(latest.text.includes('当前实际准入存在硬性受阻'));assert.equal(latest.options.length,2);await shot('C-current-blocked');
    const historical=await openHistorical(C,C.history[1]);noLaunchActions(historical);assert(historical.text.includes('原请求已撤回'));await shot('C-older-withdrawn');
    await selectCurrentOrOld('');const restored=await assertDisplayed(C.history[0]);assertButtons(restored,'按原拒绝收据重新预检');const h=await readExactHistory(C,C.history);return {latest,historical,restored,history:h,counts:assertNoActivity(expectedCurrentPreps())};
  });
  await record('A016/A017/B023-E-D','Current persisted nonterminal original keeps exact identity; historical rejected cannot authorize a different key; original read-only lookup twice',async()=>{
    await openWork(D);const latest=await assertDisplayed(D.history[0]);assertButtons(latest,'确认启动','撤回准备');assert(!latest.buttons.some(b=>b.text==='按原拒绝收据重新预检'));await shot('D-current-unterminal');
    const old=await openHistorical(D,D.history[1]);noLaunchActions(old);await shot('D-old-cannot-retry');await selectCurrentOrOld('');const current=await assertDisplayed(D.history[0]);assertButtons(current,'确认启动','撤回准备');
    const r1=await receiptOf(D,D.history[0].clientRequestId),r2=await receiptOf(D,D.history[0].clientRequestId);immutableReceipt(D.history[0],r1);immutableReceipt(r1,r2);assert.equal(countWorkRuns(D),0);assert.equal(rowFor(D,f.untouchedUnterminal.attemptedDifferentClientKey),undefined);
    return {latest,old,current,originalReadTwice:[r1,r2],counts:assertNoActivity(expectedCurrentPreps()),scope:'Backend actual unterminal; does not claim lost IPC response or actual pending localStorage query button'};
  });
  await record('A017-E-P2-scope','Actual P2 legal second project/group/Work opens without P1 histories; read-only wrong-scope old receipt refused, no new records',async()=>{
    await openWork(E);const visible=await waitCard();assert.equal((await historyOf(E)).length,0);assert(!visible.text.includes(A.history[0].clientRequestId.slice(0,10)));assert(!visible.options.length);assert.equal(await receiptOf(E,A.history[0].clientRequestId),null);
    let crossError=null;try{await app.invoke('botWorks.launchReceipt',{...A.scope,projectId:E.scope.projectId,teamId:E.scope.teamId,origin:E.scope.origin,clientRequestId:A.history[0].clientRequestId});}catch(e){crossError=String(e);}
    assert(crossError&&/归属|作用域|Work 不存在|入口/.test(crossError),'wrong project original key must refuse');assert.equal(countWorkRuns(E),0);await shot('P2-isolated-no-history');
    result.diagnostics.push({scope:'only actual read-only original receipt query (no business mutation RPC)',crossError,legalOtherScope:null});
    return {visible,history:[],crossError,counts:assertNoActivity(expectedCurrentPreps())};
  });
  result.beforeReopenLocalKeys=await storageKeys();save();
}
async function reopenChecks(){
  const A=byLabel('A'),B=byLabel('B'),C=byLabel('C'),D=byLabel('D');const allExpected=f.counts.prepRows+(recheckedA?1:0);
  await record('A017-E-restart','Real normal App restart same physical DB; no client pending key needed to rediscover original accepted, rejected and prepared histories',async()=>{
    const keys=await storageKeys();assert(keys.every(k=>k.value===null),'actual pending request key was not clear at normal restart');const casesRead=[];
    for(const entry of [A,B,C,D]){
      await openWork(entry);const originals=entry===A?(recheckedA?[recheckedA,withdrawnA]:withdrawnA?[withdrawnA]:A.history):entry.history;
      const returned=await readExactHistory(entry,originals),shown=await assertDisplayed(originals[0]);
      if(entry===B)noLaunchActions(shown);if(originals[0].state==='prepared')assertButtons(shown,'确认启动','撤回准备');
      if(originals.length>1){const old=await openHistorical(entry,originals[1]);noLaunchActions(old);await selectCurrentOrOld('');await assertDisplayed(originals[0]);}
      await shot('restart-'+entry.label);casesRead.push({label:entry.label,shown,returned});
    }
    return {noClientPendingKeys:keys,casesRead,counts:assertNoActivity(allExpected),scope:'Original history recovered from actual host, no localStorage value written or removed by test driver'};
  });
}
try{
  await boot(mode==='old-read'?'DEV22 old read-only original history red':'DEV23 exact new private original histories',seedData,seedHome);
  if(mode==='old-read'){await oldProbe();await quit('old App normal exit, no mutations');}
  else{await currentChecks();await quit('normal exit before actual reopen');await boot('same exact physical private history database reopen',seedData,seedHome);await reopenChecks();await quit('restarted App normal exit');}
}catch(error){result.fatal=String(error);result.stack=error.stack;if(error.electronStartupLogs!==undefined)result.electronStartupLogs=error.electronStartupLogs;if(error.electronStartupProcess!==undefined)result.electronStartupProcess=error.electronStartupProcess;if(app)try{await shot('fatal');}catch{};if(app)try{await quit('fatal original isolated cleanup');}catch(e){result.cleanupError=String(e);}}
finally{
  const s=statSync(dbFile,{bigint:true});result.finalDbIdentity={device:String(s.dev),inode:String(s.ino)};result.samePhysicalDB=JSON.stringify(result.finalDbIdentity)===JSON.stringify(fixtureExecution.databaseIdentity);result.finalDbSHA=sha(readFileSync(dbFile));result.fixture={path:join(root,'fixture-result.json'),sha:fixtureExecution.dataResultSHA,qualification:'controlled preparation/acceptance fixture only; actual original receipts and project/team/work ownership, no real native supplier'};result.finishedAt=new Date().toISOString();save();
  console.log(JSON.stringify({out,steps:result.steps.map(s=>({id:s.id,state:s.state,message:s.message,reason:s.reason})),fatal:result.fatal,launches:result.launches.length,exits:result.exits,samePhysicalDB:result.samePhysicalDB},null,2));
  if(result.fatal||!result.samePhysicalDB||result.steps.some(s=>s.state!=='observed-pass')||result.exits.some(x=>x.exit?.code!==0||x.exit?.signal!==null||x.rendererErrors?.length))process.exitCode=1;
}
