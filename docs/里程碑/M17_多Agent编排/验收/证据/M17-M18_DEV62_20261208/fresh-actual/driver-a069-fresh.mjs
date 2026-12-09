import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,realpathSync,writeFileSync,statSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),common=realpathSync(join(root,'..'));
assert(root.endsWith('/DEV62b-A069-offline')&&root.startsWith('/private/tmp/willyou-bot-development.'));
assert.equal(process.env.A069_OFFLINE_UI_APPROVED,'DEV60-a069-fresh-local-budget-only');
assert.equal(typeof WebSocket,'function');assert.equal(typeof fetch,'function');
const outputName=process.argv[2],packageInput=JSON.parse(readFileSync(join(root,'package-input.json'),'utf8'));
assert(/^[A-Za-z0-9_-]{1,100}$/.test(outputName));assert.equal(packageInput.releaseName,'DEV60-release');assert.equal(packageInput.sourceName,'DEV60-source');
const pack=realpathSync(join(common,packageInput.sourceName)),executable=realpathSync(join(common,packageInput.releaseName,'mac-arm64/WillYou.app/Contents/MacOS/WillYou')),asar=realpathSync(join(common,packageInput.releaseName,'mac-arm64/WillYou.app/Contents/Resources/app.asar')),manifest=realpathSync(join(common,packageInput.sourceName+'-manifest.json')),out=join(root,outputName),sha=bytes=>createHash('sha256').update(bytes).digest('hex');
assert(!existsSync(out)&&out.startsWith(root+'/')&&pack.startsWith(common+'/')&&executable.startsWith(common+'/')&&asar.startsWith(common+'/'));
assert.equal(sha(readFileSync(asar)),packageInput.asarSHA256);assert.equal(sha(readFileSync(manifest)),packageInput.manifestSHA256);assert.equal(sha(readFileSync(executable)),packageInput.executableSHA256);
assert.equal(sha(readFileSync(join(dirname(asar),'native/willyou-files'))),packageInput.nativeFilesSHA);
assert.equal(sha(readFileSync(join(dirname(asar),'native/willyou-process-identity'))),packageInput.nativeProcessIdentitySHA);
const seed=JSON.parse(readFileSync(join(root,'immutable.json'),'utf8')),f=JSON.parse(readFileSync(join(root,'precondition.json'),'utf8')),preflight=JSON.parse(readFileSync(join(root,'preflight-readonly.json'),'utf8'));
assert.equal(sha(readFileSync(join(root,'immutable.json'))),preflight.immutableSHA256);assert.equal(sha(readFileSync(join(root,'precondition.json'))),preflight.preconditionSHA256);assert(seed.safeClosedDB&&seed.queryOnlyImmutableUnchanged&&seed.unknownAndPendingAllZero&&Object.values(seed.safetyCounts).every(v=>v===0));assert.equal(seed.workRun.state,'paused');assert.equal(seed.source.manifestSHA256,packageInput.manifestSHA256);assert.equal(seed.source.asarSHA256,packageInput.asarSHA256);
const rebase=JSON.parse(readFileSync(join(root,'rebaseline-fresh-startup.json'),'utf8'));assert(rebase.allOriginalWorkBudgetEventsExact);const aRoot='/private/tmp/willyou-a069-dev60-JuYimk/tmp/case-DTJ79k',data=realpathSync(seed.physicalUserData),home=realpathSync(rebase.newSafeHome),database=realpathSync(seed.physicalDB);assert.equal(data,aRoot+'/userData');assert.equal(home,root+'/reopen-home');assert.equal(database,data+'/smartdd.db');assert.equal(readdirSync(home).length,0);
assert.equal(sha(readFileSync(database)),rebase.dbSHA256);assert.equal(statSync(database).ino,Number(seed.physicalDBIdentity.inode));const walAbsent=()=>!existsSync(database+'-wal')&&!existsSync(database+'-shm');assert(walAbsent());
const ready={exactActualIsolation:{HOME:home,XDG_CONFIG_HOME:join(root,'reopen-config'),XDG_DATA_HOME:join(root,'reopen-data'),XDG_CACHE_HOME:join(root,'reopen-cache'),TMPDIR:join(root,'reopen-tmp')}};
for(const p of Object.values(ready.exactActualIsolation))assert.equal(readdirSync(p).length,0);
mkdirSync(out,{mode:0o700});const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const result={schema:1,kind:'A069 actual DEV60 packaged App, explicit local test managed budget cap4→7 only, original paused synthetic Work, no continue/native/provider',startedAt:new Date().toISOString(),executable,asarSHA256:packageInput.asarSHA256,manifestSHA256:packageInput.manifestSHA256,steps:[],inputs:[],launches:[],exits:[],driverErrors:[],precheck:{db:database,sha:rebase.dbSHA256}};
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

const fixedTables=Object.keys(seed.protectedTableHashes);
const readAt=(statement,closed=false)=>{const p=closed?pathToFileURL(database).href+'?mode=ro&immutable=1':database;const raw=execFileSync('/usr/bin/sqlite3',['-readonly','-json',p,statement],{encoding:'utf8',maxBuffer:15*1024*1024,timeout:10000}).trim();return raw?JSON.parse(raw):[];};
function countSafety(closed=false){const z=Object.fromEntries(Object.entries(seed.safetyCheckSql).map(([k,stmt])=>[k,Object.values(readAt(stmt,closed)[0])[0]]));assert(Object.values(z).every(v=>v===0),JSON.stringify(z));return z;}
function snapshot(closed=false){const z={};for(const t of fixedTables){const rows=readAt('SELECT * FROM '+t+' ORDER BY rowid',closed);z[t]={rows:rows.length,sha256:sha(Buffer.from(JSON.stringify(rows)))};assert.equal(rows.length,seed.protectedTableHashes[t].count,t);}return z;}
function appendSnapshot(closed=false){return Object.fromEntries(Object.keys(seed.appendOnlyTableBefore).map(t=>[t,readAt('SELECT * FROM '+t+' ORDER BY rowid',closed)]));}
function physical(){const o=seed.originalV1.physicalOriginal,p=realpathSync(o.path);assert(p.startsWith(data+'/'));const bytes=readFileSync(p);assert.equal(bytes.length,o.bytes);assert.equal(sha(bytes),o.sha256);return {path:p,bytes:bytes.length,sha256:sha(bytes)};}
const scope=f.scope,runScope=seed.workScope,old=f.oldBudget,reason=f.expectedActualUserEdit.reason,newLimit=f.expectedActualUserEdit.newManagedTurns;assert.equal(newLimit,7);assert(f.expectedActualUserEdit.noContinue);
async function openWork(){const row='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(f.projectId)+']';await click(by('[data-testid=nav-home]'));await wait(by(row+' [data-testid=sidebar-project-team]'));await click(by(row+' [data-testid=sidebar-project-team]'));await wait(by('[data-testid=bot-group]'));await click(by('.wy-bot-work-list button',f.title,{prefix:true}));await wait(by('h2',f.title));const work=await app.invoke('botWorks.get',scope);assert.equal(work.run.id,f.runId);assert.equal(work.run.state,'paused');return {workId:work.id,runId:work.run.id,state:work.run.state,title:f.title};}
const card=()=>app.evaluate(expression(function(){const p=[...document.querySelectorAll('.wy-bot-card')].find(e=>e.querySelector('h3')?.textContent==='Work 预算');if(!p)return null;return {text:p.innerText,buttons:[...p.querySelectorAll('button')].map(b=>({text:b.innerText.trim(),disabled:b.disabled}))};}));
const fieldState=label=>app.evaluate(expression(function(label){const el=[...document.querySelectorAll('label')].find(e=>e.querySelector(':scope > span')?.textContent.trim()===label)?.querySelector('input');return el?{value:el.value,type:el.type,disabled:el.disabled,laidOut:!!el.getClientRects().length}:null;},label));
const actualButtonDisabled=label=>app.evaluate(expression(function(label){const el=[...document.querySelectorAll('button')].find(e=>(e.innerText||e.textContent).trim()===label);return el?el.disabled:null;},label));
async function fillField(spec,value,{replace=false}={}){
 const p=await click(spec);
 assert.equal(await app.evaluate(expression(function(spec){const a=document.activeElement;return Boolean(a&&a.tagName==='INPUT'&&a.closest('label')?.querySelector(':scope > span')?.textContent.trim()===spec.label);},spec)),true);
 if(replace){
   await assertOwned();
   await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'a',code:'KeyA',modifiers:4,windowsVirtualKeyCode:65});
   await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',modifiers:4,windowsVirtualKeyCode:65});
 }
 result.inputs.push({instance,kind:'Input.insertText',target:ownedTarget.targetId,label:spec.label,text:value});
 await assertOwned();await app.cdp('Input.insertText',{text:value});
 const seen=await until(()=>app.evaluate(expression(locate,spec)),v=>v.found&&v.value===value,'actual input '+spec.label);return seen;
}
async function actualBudgetBefore(){
 await click(by('button[aria-label="工作信息"]'));const c=await until(card,x=>x&&x.text.includes('已发行 4')&&x.text.includes('已预留 0')&&x.text.includes('上限 4'),'actual old budget');const v=await app.invoke('botControls.budget',scope);
 assert.deepEqual(v,old);assert.equal(v.policy.policy.maxManagedTurns,4);await reveal(by('.wy-bot-card h3','Work 预算'));await shot('actual-original-budget-4-of-4');return {card:c,summary:v};
}
async function saveExactNewBudget(beforeAppend){
 await click(button('调整预算'));await wait(field('宿主回合上限（留空不限）'));
 assert.equal(await actualButtonDisabled('确认预算调整'),true); // initial empty reason hard-gates save
 const existing=await fieldState('宿主回合上限（留空不限）');assert.equal(existing.value,'4');
 // Enter and settle the real reason FIRST. Do not use transient DOM
 // numeric values or a global selection shortcut as proof of a committed input.
 const label='宿主回合上限（留空不限）',reasonLabel='调整原因',num=field(label),reasonInput=field(reasonLabel);
 await fillField(reasonInput,reason);await click(num);assert.equal((await fieldState(label)).value,'4');
 for(const key of [{key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39,nativeVirtualKeyCode:124},{key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8,nativeVirtualKeyCode:51}]){
   await assertOwned();result.inputs.push({instance,kind:'Input.numberNativeKey',target:ownedTarget.targetId,label,key:key.key});
   await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',...key});await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',...key});
 }
 await until(()=>fieldState(label),x=>x?.value==='','actual numeric field cleared (never save empty)');
 await click(reasonInput);assert.equal((await fieldState(label)).value,'');
 await click(num);assert.equal((await fieldState(label)).value,'');await assertOwned();result.inputs.push({instance,kind:'Input.insertText',target:ownedTarget.targetId,label,text:'7'});await app.cdp('Input.insertText',{text:'7'});
 await until(()=>fieldState(label),x=>x?.value==='7','actual numeric value7 before blur');await click(reasonInput);
 const blurred=await until(()=>fieldState(label),x=>x?.value==='7','actual numeric field applied after blur');assert.equal((await fieldState(reasonLabel)).value,reason);result.numericAfterBlur=blurred;save();
 
 const estimate=await fieldState('估算金额上限（可选）'),hard=await fieldState('硬金额上限（需要实际强制证明）');assert(estimate?.laidOut&&hard?.laidOut);assert.equal(estimate.value,'');assert.equal(hard.value,'');
 await reveal(button('确认预算调整'));assert.equal((await fieldState(label)).value,'7');assert.equal((await fieldState(reasonLabel)).value,reason);assert.equal(await actualButtonDisabled('确认预算调整'),false);await shot('actual-user-new-cap-and-reason');
 // After focus/blur and screenshot, re-read both actual values; one and only
 // one save is allowed, with a genuine final visible 7.
 const afterShot=await fieldState(label);assert.equal(afterShot.value,'7');assert.equal((await fieldState(reasonLabel)).value,reason);result.numericVerifiedBeforeSave={afterBlur:result.numericAfterBlur,afterShot,reason};save();
 // Exactly one real UI save; never click Continue.
 await click(button('确认预算调整'));
 const v=await until(()=>app.invoke('botControls.budget',scope),s=>s.policy.policy.maxManagedTurns===7&&s.policy.id!==old.policy.id,'actual budget policy committed once');assert.equal(v.policy.ordinal,2);assert.equal(v.usedManagedTurns,4);assert.equal(v.reservedManagedTurns,0);assert.equal(v.unknownOperations,0);assert.deepEqual(v.operations,old.operations);assert.equal(v.estimate,null);assert.equal(v.hard,null);assert.deepEqual(v.policy.policy,{maxManagedTurns:7,estimateLimit:null,hardMoneyLimit:null});
 const c=await until(card,x=>x&&x.text.includes('已发行 4')&&x.text.includes('已预留 0')&&x.text.includes('上限 7'),'actual changed budget card');assert(!await has(field('调整原因')));
 const now=appendSnapshot(),pol='bot_budget_revisions',ev='bot_work_events';
 assert.equal(now[pol].length,beforeAppend[pol].length+1);assert.deepEqual(now[pol].slice(0,-1),beforeAppend[pol]);const newPolicy=now[pol].at(-1);assert.equal(newPolicy.id,v.policy.id);assert.equal(newPolicy.actor_ref,'local-user');assert.equal(newPolicy.reason,reason);assert.equal(newPolicy.ordinal,2);assert.equal(newPolicy.digest,v.policy.digest);assert.deepEqual(JSON.parse(newPolicy.policy_json),v.policy.policy);
 assert.equal(now[ev].length,beforeAppend[ev].length+1);assert.deepEqual(now[ev].slice(0,-1),beforeAppend[ev]);const last=now[ev].at(-1);assert.equal(last.kind,'budget-policy-revised');assert.equal(last.authority,'local-user');assert.equal(last.causation_id,newPolicy.id);assert.deepEqual(JSON.parse(last.payload_json),{oldRevisionId:old.policy.id,newRevisionId:newPolicy.id,policyDigest:newPolicy.digest,reason});
 const work=await app.invoke('botWorks.get',scope);assert.equal(work.run.state,'paused');await reveal(by('.wy-bot-card h3','Work 预算'));await shot('actual-new-cap-7-keep-original-4');return {summary:v,card:c,newPolicy,newEvent:last,workState:work.run.state};
}
async function verifyOriginalStillBlocked(){
 await click(by('button[aria-label="工作信息"]'));await click(by('button[role=tab]','成果'));await expectText('当前必要成果或质量门尚未齐备，不得交付。');
 const a=seed.originalV1.ref,ready=await app.invoke('botExecution.deliveryReadiness',runScope),quality=await app.invoke('botExecution.artifactQuality',{scope:runScope,ref:a});assert.equal(ready.ready,false);assert.equal(ready.nodes.find(n=>n.nodeKey==='review').status,'NOT_EXECUTED');assert(quality.gates.some(g=>g.status==='NOT_EXECUTED'&&g.receiptId===null));
 assert.equal(await app.evaluate('document.body.innerText.includes("当前必要成果或质量门尚未齐备，不得交付。")'),true);
 await click(by('.wy-bot-work-pane button',undefined,{strong:'out · document'}));await expectText(a.digest);
 const orig=await app.invoke('botExecution.artifact',{scope:runScope,ref:a});assert.deepEqual(orig.ref,a);assert.equal(sha(Buffer.from(orig.markdown)),a.digest);
 const attempts=await app.invoke('botExecution.attempts',runScope);assert.equal(attempts.length,1);assert.equal(attempts[0].id,f.authorAttemptId);assert(!attempts.some(a=>a.nodeKey==='review'));
 await reveal(by('.wy-bot-work-pane .wy-bot-checklist > div',undefined,{contains:'当前目标缺独立检查原收据'}));await shot('actual-after-budget-original-v1-review-still-not-executed');return {readiness:ready,quality,attempts,original:orig.ref};
}
try{
 const before=countSafety(true),beforeRows=snapshot(true),beforeAppend=appendSnapshot(true),original=physical();result.precheck={...result.precheck,before,beforeRows,beforeAppend:{policy:beforeAppend.bot_budget_revisions,workEventCount:beforeAppend.bot_work_events.length},original};save();
 await boot('A069 actual local budget change for exact safe paused Work',data,home);assert.deepEqual(snapshot(),beforeRows);assert.deepEqual(appendSnapshot(),beforeAppend);result.afterStartup={safety:countSafety()};save();
 const nav=await record('A069','exact paused original Work',openWork);if(!nav)throw Error('Stop dependent navigation');
 const oldOk=await record('A069','real old 4/4 budget and original exact four receipts',actualBudgetBefore);if(!oldOk)throw Error('Stop after old budget observation failed');
 const saved=await record('A069','actual trusted UI one explicit budget save 4→7 with old ledger preserved',()=>saveExactNewBudget(beforeAppend));if(!saved)throw Error('Do not reissue budget save after unknown result');
 const gate=await record('A069','actual old partial V1, necessary review not executed, still paused, no new task',verifyOriginalStillBlocked);
 const currentAppend=appendSnapshot();assert.deepEqual(snapshot(),beforeRows);assert.deepEqual(physical(),original);result.livePostcheck={safety:countSafety()};save();
 await quit('A069 exact normal quit after budget receipt');assert(walAbsent());result.postclose={safety:countSafety(true),rows:snapshot(true),physical:physical(),newBudgetPolicy:appendSnapshot(true).bot_budget_revisions.at(-1)};
 assert.deepEqual(result.postclose.rows,beforeRows);assert.deepEqual(result.postclose.physical,original);assert.deepEqual(appendSnapshot(true),currentAppend);
 result.localEPassed=gate;save();if(!gate)process.exitCode=1;
}catch(error){result.driverErrors.push({error:String(error),stack:error.stack});save();if(app){try{await shot('actual-failure');await quit('A069 exact cleanup');}catch(e){result.driverErrors.push({error:'cleanup '+e});}}process.exitCode=1;}
finally{if(app){await app.close();app=undefined;}result.finishedAt=new Date().toISOString();save();}
