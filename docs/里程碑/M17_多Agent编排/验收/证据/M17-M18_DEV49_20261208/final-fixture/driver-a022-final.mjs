import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,statSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

// Only this single newly prepared, offline, synthetic B024 fixture and current DEV44 package.
const root=realpathSync(dirname(process.argv[1])),common=realpathSync(join(root,'..'));
assert(root.endsWith('/DEV49-a022-final-ready')&&root.startsWith('/private/tmp/willyou-bot-development.'));
assert.equal(process.env.A022_OFFLINE_UI_APPROVED,'DEV49-a022-controlled-history-no-provider');
assert.equal(typeof WebSocket,'function');assert.equal(typeof fetch,'function');
const outputName=process.argv[2],receiptName='package-input.json',mode='a022-offline';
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
assert.equal(f.counts.activeNative,0);assert.equal(f.counts.openAgentTurns,0);assert.equal(f.counts.secrets,0);assert.equal(f.counts.attempts,4);assert.equal(f.counts.providers,0);
assert.equal(f.counts.workRuns,1);
mkdirSync(out,{mode:0o700});
const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const result={schema:1,kind:'Actual packaged M17 A022 UI/E, persisted four-item controlled M14 fixture, real plan/artifact/SQLite; no native provider/model/account',mode,startedAt:new Date().toISOString(),executable,asarSHA256:sha(readFileSync(asar)),manifestSHA256:sha(readFileSync(manifest)),packageInputPath:receiptPath,packageInputSHA:sha(readFileSync(receiptPath)),physicalRoot:seedData,physicalDbIdentity:fixtureExecution.databaseIdentity,initialDbSHA:sha(readFileSync(dbFile)),steps:[],launches:[],exits:[],inputs:[],diagnostics:[]};
let app,instance=0,userData,ownedTarget=null,ownedStart=null;
async function assertOwned(){assert(app&&ownedTarget);const current=await app.cdp('Target.getTargetInfo');assert.equal(current.targetInfo.targetId,ownedTarget.targetId);assert.equal(current.targetInfo.url,ownedTarget.url);assert.equal(execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),ownedStart);assert.equal(await app.evaluate('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))'),true);}
const save=()=>writeFileSync(join(out,'result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});
function expression(fn,...args){const source='('+fn.toString()+')('+args.map(a=>JSON.stringify(a)).join(',')+')';new Function('return '+source);return source;}
function locate(spec){
  const text=el=>(el.textContent||'').trim();
  let els=Array.from(document.querySelectorAll(spec.selector));
  if(spec.text!==undefined)els=els.filter(el=>spec.prefix?text(el).startsWith(spec.text):text(el)===spec.text);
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

const scope={projectId:f.project.id,teamId:f.project.teamId,workId:f.work.id},runScope={...scope,workRunId:f.work.run.id},origin={...scope,origin:{kind:'group',groupId:f.project.groupId}};
const currentPlan=()=>app.invoke('botPlans.current',scope),historyPlan=()=>app.invoke('botPlans.history',scope),getPlan=id=>app.invoke('botPlans.get',{...scope,revisionId:id}),nodeState=()=>app.invoke('botPlans.nodes',runScope),actualAttempts=()=>app.invoke('botExecution.attempts',runScope);
const quote=text=>"'"+String(text).replaceAll("'","''")+"'";
const countQueries={workRuns:'SELECT count(*) n FROM bot_work_runs',attempts:'SELECT count(*) n FROM bot_execution_attempts',agentTasks:'SELECT count(*) n FROM agent_tasks',nativeRuns:'SELECT count(*) n FROM capability_runs',activeNative:'SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL',openAgentTurns:"SELECT count(*) n FROM agent_turns WHERE status IN ('accepted','dispatching','started')",secrets:'SELECT count(*) n FROM app_secrets',providers:'SELECT count(*) n FROM ai_providers',plans:'SELECT count(*) n FROM bot_plan_revisions',nodes:'SELECT count(*) n FROM bot_plan_nodes',preparations:'SELECT count(*) n FROM bot_launch_preparations',delegations:'SELECT count(*) n FROM agent_delegations',nonterminalDelegations:"SELECT count(*) n FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')"};
const counts=()=>Object.fromEntries(Object.entries(countQueries).map(([k,q])=>[k,sql(q)[0].n]));
let baseline=null,lastCounts=null;
function safeCounts(){
 const x=counts();for(const k of ['workRuns','attempts','activeNative','openAgentTurns','secrets','providers'])assert.equal(x[k],f.counts[k],k);
 assert.equal(x.plans,5);assert.equal(x.nonterminalDelegations,0);if(baseline)assert.deepEqual(x,baseline,'No App business issuance or new execution rows');
 baseline=x;lastCounts=x;return x;
}
async function openOriginal(){
 const row='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(f.project.id)+']';
 await click(by('[data-testid=nav-home]'));await wait(by(row));await click(by(row+' [data-testid=sidebar-project-team]'));
 await wait(by('[data-testid=bot-group]'));await expectText(f.project.nameOfTeam);
 await click(by('.wy-bot-work-list button',f.work.requirement.title,{prefix:true}));await wait(by('h2',f.work.requirement.title));await click(by('button[role=tab]','计划'));await expectText('当前计划');
}
const nodesView=()=>app.evaluate(expression(function(){return [...document.querySelectorAll('.wy-bot-plan-node')].map(e=>({text:e.innerText,goal:e.querySelector('b')?.textContent,keys:[...e.querySelectorAll('small')].map(s=>s.textContent)}));}));
const expectedStates={k:'complete',x:'complete',y:'unknown',z:'claimed'};assert.deepEqual(Object.fromEntries(f.finalNodes.map(n=>[n.nodeKey,n.state])),expectedStates);
function compareHistory(h){
 assert.equal(h.length,5);assert.deepEqual(h.map(v=>[v.ordinal,v.state,v.id]),f.history.map(v=>[v.ordinal,v.state,v.id]));
 for(let i=0;i<h.length;i++){for(const k of ['id','ordinal','state','digest','document','original','diagnostics','baseRevisionId','requirementRevisionId','source'])assert.deepEqual(h[i][k],f.history[i][k]);}
}
async function currentView(){
 await openOriginal();
 const p=await until(currentPlan,v=>v?.sealed?.id===f.newPlan.id,'same original new sealed plan');assert.equal(p.sealed.digest,f.newPlan.digest);
 await expectText('V'+f.newPlan.ordinal+' · '+f.newPlan.digest.slice(0,14));
 const exact=await until(nodeState,v=>v.length===4&&v.every(n=>n.planRevisionId===f.newPlan.id),'same current nodes');
 assert.deepEqual(Object.fromEntries(exact.map(n=>[n.nodeKey,n.state])),expectedStates);
 const rows=await until(nodesView,v=>v.length===4&&v.some(n=>n.goal==='新区间内仅未发 Z 的文档描述'),'actual new plan node graph');
 const matched=Object.fromEntries(rows.map(r=>[r.keys[0].split(' · ')[0],r]));
 assert.equal(matched.k.goal,'原独立文档条目 K');assert.equal(matched.x.goal,'原独立文档条目 X');assert.equal(matched.y.goal,'原独立文档条目 Y');assert.equal(matched.z.goal,'新区间内仅未发 Z 的文档描述');
 assert(matched.k.text.includes('完成'));assert(matched.x.text.includes('完成'));assert(matched.y.text.includes('待核'));assert(matched.z.text.includes('实际占用'));
 await shot('original-current-plan-v5');return {current:p.sealed,nodes:exact,matched,counts:safeCounts()};
}

const region='section[aria-label="原计划修订历史"]';
const histRows=()=>app.evaluate(expression(function(sel){const el=document.querySelector(sel);if(!el)return null;return {text:el.innerText,buttons:[...el.querySelectorAll('button')].map(b=>({aria:b.getAttribute('aria-label'),text:b.innerText}))};},region));
async function originalHistory(){
 const h=await historyPlan();compareHistory(h);
 const old=await getPlan(f.original.id),omitted=await getPlan(f.omitted.id),rewrite=await getPlan(f.rewritten.id),noReason=await getPlan(f.noReason.id);
 assert.equal(old.state,'superseded');assert.deepEqual(old.document,f.original.document);assert.equal(omitted.state,'rejected');assert.equal(rewrite.state,'rejected');assert.equal(noReason.state,'rejected');
 assert(omitted.diagnostics.some(d=>d.code==='issued-node-frozen'));assert(rewrite.diagnostics.some(d=>d.code==='issued-node-frozen'));assert(noReason.diagnostics.some(d=>d.code==='plan-reason'));
 assert.equal(await histRows(),null,'default current graph, historical panel closed');
 await click(button('计划历史','.wy-bot-work-pane'));await wait(by(region));
 const list=await until(histRows,v=>v?.buttons.length===5,'five actual historical version rows');
 assert.deepEqual(list.buttons.map(v=>v.aria),h.map(x=>'查看计划 V'+x.ordinal+'（只读）'));
 assert(list.text.includes('历史不改变当前计划'));
 const visited=[];
 for(const actual of [old,omitted,rewrite,noReason,h[0]]){
  await click(by(region+' button[aria-label='+JSON.stringify('查看计划 V'+actual.ordinal+'（只读）')+']'));
  await wait(by(region+' h4','原计划 V'+actual.ordinal));
  const view=await until(histRows,v=>v?.text.includes('原计划 ID：'+actual.id),'exact visible historical identity V'+actual.ordinal);
  assert(view.text.includes(actual.id));assert(view.text.includes(actual.requirementRevisionId));assert(view.text.includes(actual.configDigest));
  if(actual.digest){assert(view.text.includes(actual.digest));}
  for(const d of actual.diagnostics)assert(view.text.includes(d.code)&&view.text.includes(d.path)&&view.text.includes(d.message));
  assert(!view.buttons.some(b=>['确认启动','运行启动预检','撤回准备','继续'].includes(b.text)));
  if(actual.id===old.id){assert(view.text.includes('原独立文档条目 Z'));assert(!view.text.includes('新区间内仅未发 Z 的文档描述'));}
  if(actual.id===h[0].id){assert(view.text.includes('新区间内仅未发 Z 的文档描述'));assert(!view.text.includes('实际占用'),'old static contract must not project current mutable node state');}
  if(actual.id===omitted.id){
    await click(by(region+' details summary','原提交内容（只读）'));
    const raw=await app.evaluate(expression(function(sel){return document.querySelector(sel+' details[open] pre')?.textContent??null;},region));
    assert(raw);assert.deepEqual(JSON.parse(raw),omitted.original);
   }
  await shot('history-actual-v'+actual.ordinal);
  visited.push({id:actual.id,ordinal:actual.ordinal,view});
 }
 await click(button('计划历史','.wy-bot-work-pane'));assert.equal(await until(histRows,v=>v===null,'historical panel closed'),null);
 const current=await currentPlan();assert.equal(current.sealed.id,f.newPlan.id);
 const after=await nodeState();assert.deepEqual(Object.fromEntries(after.map(n=>[n.nodeKey,n.state])),expectedStates);
 await shot('history-return-current-same-plan');
 return {history:h.map(x=>({id:x.id,ordinal:x.ordinal,state:x.state})),visited,counts:safeCounts(),scope:'User real click each original historical plan, actual exact original diagnostic and raw read-only selection; no execution action.'};
}
const taskRows=()=>app.evaluate(expression(function(){return [...document.querySelectorAll('.wy-bot-work-pane button')].filter(b=>b.querySelector('strong')).map(b=>({key:b.querySelector('strong').textContent,text:b.innerText}));}));
async function originalQueue(){
 await click(by('button[role=tab]','任务'));await expectText('实际派发与交接');
 const a=await actualAttempts();assert.equal(a.length,4);
 const y=a.find(v=>v.nodeKey==='y'),z=a.find(v=>v.nodeKey==='z');assert.equal(y.id,f.unknownAttemptId);assert.equal(y.requestKey,f.originalUnknownKey);assert.equal(y.state,'unknown');assert.equal(z.id,f.newZ);assert.equal(z.planRevisionId,f.newPlan.id);assert.equal(z.actual.taskId,null);
 const rows=await until(taskRows,v=>v.length===4&&v.some(n=>n.key==='y'),'actual real attempts from original current Work');
 const named=Object.fromEntries(rows.map(v=>[v.key,v]));assert(named.y.text.includes('待核'));assert(named.z.text.includes('当前尝试 1'));
 await click(by('.wy-bot-work-pane button',undefined,{strong:'y'}));await expectText('y · 尝试 1');await shot('original-y-waits-no-new-effect');
 const detail=await app.evaluate(expression(function(){const e=[...document.querySelectorAll('.wy-bot-work-pane .wy-bot-card')].find(n=>n.querySelector('h3')?.textContent==='y · 尝试 1');return e?e.innerText:null;}));assert(detail?.includes('待核'));
 const after=await actualAttempts();assert.equal(after.filter(v=>v.nodeKey==='y').length,1);assert.equal(after.find(v=>v.nodeKey==='y')?.requestKey,f.originalUnknownKey);
 return {attempts:a,view:rows,detail,counts:safeCounts()};
}
async function independentArtifacts(){
 await click(by('button[role=tab]','成果'));await expectText('成果与精确版本');
 const arts=await app.invoke('botExecution.artifacts',runScope);
 const exactByRef=async ref=>app.invoke('botExecution.artifact',{scope:runScope,ref});
 const oldX=await exactByRef(f.oldX),oldK=await exactByRef(f.oldK);
 assert.deepEqual(oldX.ref,f.oldX);assert.deepEqual(oldK.ref,f.oldK);assert(oldX.markdown.includes('Actual fixture text for result'));assert(oldK.markdown.includes('Actual fixture text for result'));
 const ready=await app.invoke('botExecution.deliveryReadiness',runScope);assert.equal(ready.ready,false);
 await expectText('当前必要成果或质量门尚未齐备，不得交付。');
 const view=await app.evaluate(expression(function(){return document.querySelector('.wy-bot-work-pane')?.innerText;}));
 await shot('original-independent-artifacts-and-required-gates');return {artifacts:arts,oldX,oldK,ready,view,counts:safeCounts(),boundary:'Only controlled stored document proofs. Actual product may mark synthetic native retention unverified; no new physical native work claimed.'};
}
try{
 await boot('first',seedData,seedHome);safeCounts();
 await record('A022-E-current-graph','Actual current plan V5 and exact X/K complete, original Y unknown, changed pre-reserved Z without a child',currentView);
 await record('A022-E-actual-history','Actual user reads all five original versions and exact original rejected content',originalHistory);
 await record('A022-E-original-queue','Real current Work task panel and original Y/Z exact state/key/identity',originalQueue);
 await record('A022-E-independent-artifacts','Real current Work delivery gate/unchanged X and K exact document originals',independentArtifacts);
 lastCounts=safeCounts();await quit('first');
 // Restart exact physical original; no re-qualification, no business replay.
 await boot('restart-same-physical-data',seedData,seedHome);
 await record('A022-E-restart','Same real original state, graph, rejected history and original unknown key after restart',async()=>{
  const plan=await currentView();const h=await historyPlan();compareHistory(h);const a=await actualAttempts();assert.equal(a.find(v=>v.nodeKey==='y')?.requestKey,f.originalUnknownKey);
  return {plan,history:h.map(v=>({id:v.id,ordinal:v.ordinal,state:v.state})),unknown:a.find(v=>v.nodeKey==='y'),counts:safeCounts()};
 });lastCounts=safeCounts();await quit('restart');
}catch(error){result.fatal=String(error);result.stack=error.stack;save();if(app)try{await quit('finally-owned-isolated');}catch(err){result.cleanupError=String(err);save();}}
finally{
 const item=statSync(dbFile,{bigint:true});result.finalDbIdentity={device:String(item.dev),inode:String(item.ino)};assert.deepEqual(result.finalDbIdentity,fixtureExecution.databaseIdentity);
 result.finalBeforeExitCounts=lastCounts;result.endedAt=new Date().toISOString();save();
 if(result.fatal||result.cleanupError||result.steps.some(s=>s.state==='observed-fail'))process.exitCode=1;
}
