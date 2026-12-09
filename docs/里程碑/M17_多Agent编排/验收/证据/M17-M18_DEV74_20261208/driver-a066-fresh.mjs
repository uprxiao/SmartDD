// Actual DEV72 packaged App UI: only two prepared-original budget edits and rejected
// preflights. NO confirm/retry/continue/native/provider; missing true qualification preserved.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,realpathSync,writeFileSync,statSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),common=realpathSync(join(root,'..'));
assert.equal(root,'/private/tmp/willyou-bot-development.g3HVpS/DEV72-A066-offline.VMSKpP');
assert.equal(process.env.A066_OFFLINE_UI_APPROVED,'DEV72-a066-fresh-local-budget-only');
const allowedEnv=new Set(['PATH','HOME','TMPDIR','LANG','TZ','A066_OFFLINE_UI_APPROVED','__CF_USER_TEXT_ENCODING']);
assert.deepEqual(Object.keys(process.env).filter(k=>!allowedEnv.has(k)),[],'Require exact env -i; never inherit account credentials');
const outputName=process.argv[2],planOnly=outputName==='--plan';
assert(/^[A-Za-z0-9_-]{1,100}$/.test(outputName));
const sha=b=>createHash('sha256').update(b).digest('hex'),json=p=>JSON.parse(readFileSync(p,'utf8'));
const digestPath=p=>sha(readFileSync(p));
const fixture=join(root,'immutable.json'),seedFile=join(root,'evidence/A066-E-seed.json'),receiptPath=join(root,'package-input.json');
const seed=json(fixture),f=json(seedFile),packageInput=json(receiptPath),isolation=json(join(root,'launch-isolation.json'));
assert.equal(digestPath(fixture),'92871b4143d9efc89dc3e16f4f4885d9fc2f08e566e6b2503ec5e49a1f24f5bf');
assert.equal(digestPath(fixture),packageInput.seedImmutableSHA256);assert.equal(digestPath(fixture),isolation.seedImmutableSHA256);assert.equal(digestPath(seedFile),seed.seedSHA256);
assert(seed.safeClosedDB&&seed.bootEligible&&seed.queryOnlyImmutableUnchanged&&seed.processAndDBObservation.workerPidExitedConfirmed&&seed.processAndDBObservation.lsofNoHolderConfirmed);
assert.equal(seed.source.manifestSHA256,packageInput.seedSourceManifestSHA);assert(seed.source.all349Verified&&packageInput.all349SourceFilesExact);
assert.equal(packageInput.releaseName,'DEV72-release');assert.equal(packageInput.sourceName,'DEV72-source');
assert.equal(packageInput.manifestSHA256,'590da5e6c82012e182aedde6058bbb8e7111ffeae3b64ae957ecc30f085f0cac');
assert.deepEqual(Object.keys(packageInput.sourceDelta),[]);assert.equal(digestPath(join(root,'evidence/default-initialization.json')),seed.defaultInitializationSHA256);
const pack=realpathSync(join(common,packageInput.sourceName)),executable=realpathSync(join(common,packageInput.releaseName,'mac-arm64/WillYou.app/Contents/MacOS/WillYou')),asar=realpathSync(join(common,packageInput.releaseName,'mac-arm64/WillYou.app/Contents/Resources/app.asar')),manifest=realpathSync(join(common,packageInput.sourceName+'-manifest.json')),out=join(root,outputName);
assert(!existsSync(out)&&out.startsWith(root+'/')&&pack.startsWith(common+'/')&&executable.startsWith(common+'/')&&asar.startsWith(common+'/'));
for(const [p,h] of [[asar,packageInput.asarSHA256],[manifest,packageInput.manifestSHA256],[executable,packageInput.executableSHA256],[join(dirname(asar),'native/willyou-files'),packageInput.nativeFilesSHA],[join(dirname(asar),'native/willyou-process-identity'),packageInput.nativeProcessIdentitySHA]])assert.equal(digestPath(p),h,p);
const manifests=json(manifest),entries=[...manifests.overlay,...manifests.approvedAssets];assert.equal(entries.length,349);
for(const p of entries)assert.equal(digestPath(join(pack,p.path)),p.sha256,p.path);
const data=realpathSync(seed.physicalData),home=realpathSync(isolation.exactIsolation.HOME),database=realpathSync(seed.physicalDB);
assert.equal(data,root+'/userData');assert.equal(database,data+'/smartdd.db');assert.equal(home,root+'/actual-ui-home');
const id=p=>{const st=statSync(p,{bigint:true});return {device:String(st.dev),inode:String(st.ino)};};
assert.deepEqual(id(data),seed.physicalDataIdentity);assert.deepEqual(id(database),seed.dbIdentity);assert.equal(digestPath(database),seed.closedDbSHA256);
const ready={exactActualIsolation:isolation.exactIsolation};
assert.equal(process.env.HOME,home);assert.equal(realpathSync(process.env.TMPDIR),ready.exactActualIsolation.TMPDIR);assert(/^\/private\/tmp\/willyou-a066-ui-tmp\.[A-Za-z0-9]+$/.test(ready.exactActualIsolation.TMPDIR));
for(const p of Object.values(ready.exactActualIsolation))assert.equal(readdirSync(p).length,0);
const walAbsent=()=>!['-wal','-shm','-journal'].some(s=>existsSync(database+s));assert(walAbsent());
assert.equal(typeof WebSocket,'function');assert.equal(typeof fetch,'function');
let openElectron,pause;
if(!planOnly){mkdirSync(out,{mode:0o700});({openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href));}
const result={schema:1,kind:'A066 genuine DEV72 isolated packaged App diagnostic-only test; controlled original prep receipts, current actual native qualification absent, no provider/native or new issue; not whole F8 estimate-only',startedAt:new Date().toISOString(),executable,asarSHA256:packageInput.asarSHA256,manifestSHA256:packageInput.manifestSHA256,fixtureSHA:digestPath(fixture),steps:[],inputs:[],launches:[],exits:[],driverErrors:[],precheck:{db:database,sha:seed.closedDbSHA256}};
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
 // Before the single issued click, identify an exact unique hit-tested target.
 // Hover can relayout the Work header; re-locate until two stable observations.
 // Once mousePressed is issued, any error means stop; no click or query mutation retry.
 let p=await reveal(spec),stable=null;
 for(let n=0;n<5;n++){
  assert.equal(p.count,1,'exact UI control must be unique');await assertOwned();
  result.inputs.push({instance,kind:'pre-click-hover',spec,actual:p,target:ownedTarget.targetId});save();
  await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
  const v=await app.evaluate(expression(locate,spec));await pause(120);
  const w=await app.evaluate(expression(locate,spec));
  if(v.clickable&&w.clickable&&v.count===1&&w.count===1&&Math.abs(v.x-p.x)<3&&Math.abs(v.y-p.y)<3&&Math.abs(w.x-v.x)<3&&Math.abs(w.y-v.y)<3){stable=w;break;}
  p=await reveal(spec);
 }
 assert(stable,'No stable hover geometry; stop before mousePressed');
 await assertOwned();const last=await app.evaluate(expression(locate,spec));assert(last.clickable&&last.count===1&&Math.abs(last.x-stable.x)<3&&Math.abs(last.y-stable.y)<3,'Target changed immediately before click');
 result.inputs.push({instance,kind:'click-once',spec,actual:last,target:ownedTarget.targetId});save();
 await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:last.x,y:last.y});
 await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:last.x,y:last.y});
 return last;
}
async function until(fn,expected,label){
  let value;const start=Date.now();do{value=await fn();if(expected(value))return value;await pause(100);}while(Date.now()-start<10000);
  throw Error('actual state timeout '+label+': '+JSON.stringify(value));
}
async function wait(spec,ms=12_000){await app.waitFor('('+expression(locate,spec)+').found===true',ms);}
async function expectText(text){await app.waitFor('document.body.innerText.includes('+JSON.stringify(text)+')',12_000);}
async function shot(name){await app.screenshot(join(out,name+'.png'));}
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


function readAt(statement,closed=false){
 const p=closed?pathToFileURL(database).href+'?mode=ro&immutable=1':database;
 const raw=execFileSync('/usr/bin/sqlite3',['-readonly','-json',p,statement],{encoding:'utf8',maxBuffer:15*1024*1024,timeout:10000}).trim();
 return raw?JSON.parse(raw):[];
}
const rows=(t,closed=false)=>{assert(t in seed.protectedTables||t in seed.appendBaseline||t==='business_host_epochs');return readAt('SELECT * FROM "'+t+'" ORDER BY rowid',closed);};
const signature=v=>({count:v.length,sha256:sha(JSON.stringify(v))});
function countSafety(closed=false){
 const counters=Object.fromEntries(Object.entries(seed.safetySQL).map(([k,q])=>[k,readAt(q,closed)[0].n]));
 assert.deepEqual(counters,seed.safetyCounts);return counters;
}
function snapshot(closed=false){
 const p=Object.fromEntries(Object.keys(seed.protectedTables).map(t=>[t,signature(rows(t,closed))]));assert.deepEqual(p,seed.protectedTables);return p;
}
function appendSnapshot(closed=false){
 const a=Object.fromEntries(Object.keys(seed.appendBaseline).map(t=>[t,rows(t,closed)]));
 for(const [t,v] of Object.entries(a))assert.deepEqual(signature(v.slice(0,seed.appendBaseline[t].count)),seed.appendBaseline[t],t);
 return a;
}
function currentProfileInit(closed=false){
 // Actual App may discover an installed tool but cannot make a genuine native qualification.
 // Read only classification, no account/path/env/key values.
 return readAt('SELECT c.profile_id,c.source,c.provider_id,c.home_visible,c.logged_out,p.is_default FROM ai_run_configs c JOIN ai_profiles p ON p.id=c.profile_id ORDER BY c.sort_order',closed);
}
const A={...f.workA,label:'A',kind:'hard',value:'1',policy:{maxManagedTurns:null,estimateLimit:null,hardMoneyLimit:{currency:'USD',maxMicros:1000000}},reason:'A066 私有业务验证：硬金额须有真实强制与在途证明。'};
const B={...f.workB,label:'B',kind:'count',value:'2',policy:{maxManagedTurns:2,estimateLimit:null,hardMoneyLimit:null},reason:'A066 私有业务验证：仅可兑现宿主回合次数，不保证最终费用。'};
const budgetOf=c=>app.invoke('botControls.budget',c.scope);
const workOf=c=>app.invoke('botWorks.get',c.scope);
const planScope=c=>({projectId:c.scope.projectId,teamId:c.scope.teamId,workId:c.workId});
const planOf=c=>app.invoke('botPlans.current',planScope(c));
const historyOf=c=>app.invoke('botWorks.launchHistory',c.scope);
const receiptOf=(c,k)=>app.invoke('botWorks.launchReceipt',{...c.scope,clientRequestId:k});
const infoOpen=by('button[aria-label="工作信息"][aria-expanded="false"]');
const infoClose=by('button[aria-label="工作信息"][aria-expanded="true"]');
const groupTab=name=>by('nav[aria-label="团队工作四页签"] button[role=tab]',name);
const CARD='.wy-bot-card';
function cardRead(title){
 return function(title){const p=[...document.querySelectorAll('.wy-bot-card')].find(e=>e.querySelector('h3')?.textContent===title);if(!p)return null;return {text:p.innerText,ids:[...p.querySelectorAll('small[title]')].map(e=>e.title),buttons:[...p.querySelectorAll('button')].map(b=>({text:b.innerText.trim(),disabled:b.disabled}))};};
}
function fieldRead(label){const el=[...document.querySelectorAll('.wy-bot-card label')].find(e=>e.querySelector(':scope > span')?.textContent.trim()===label)?.querySelector('input');return el?{value:el.value,type:el.type,disabled:el.disabled,laidOut:!!el.getClientRects().length}:null;}
function buttonRead(label){const els=[...document.querySelectorAll('.wy-bot-card button')].filter(e=>(e.innerText||e.textContent).trim()===label&&e.getClientRects().length);return els.length===1?els[0].disabled:null;}
function focusedField(spec){const a=document.activeElement;return Boolean(a&&a.tagName==='INPUT'&&a.matches(spec.selector)&&a.closest('label')?.querySelector(':scope > span')?.textContent.trim()===spec.label);}
const budgetCard=()=>app.evaluate(expression(cardRead('Work 预算'),'Work 预算'));
const launchCard=()=>app.evaluate(expression(cardRead('启动前核验'),'启动前核验'));
const fieldState=label=>app.evaluate(expression(fieldRead,label));
const buttonDisabled=label=>app.evaluate(expression(buttonRead,label));
const fieldLabel='宿主回合上限（留空不限）',estimateLabel='估算金额上限（可选）',hardLabel='硬金额上限（需要实际强制证明）',reasonLabel='调整原因';
const budgetField=label=>field(label,'input',CARD);
async function openWork(c){
 const row='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(c.scope.projectId)+']';
 await click(by('[data-testid=nav-home]'));await wait(by(row+' [data-testid=sidebar-project-team]'));await click(by(row+' [data-testid=sidebar-project-team]'));
 await wait(by('[data-testid=bot-group]'));await click(by('.wy-bot-work-list button',c.title,{prefix:true}));
 await wait(by('.wy-bot-work-detail h2',c.title));await click(groupTab('计划'));await expectText('当前计划');
 const w=await workOf(c),p=await planOf(c);
 assert.equal(w.id,c.workId);assert.equal(w.state,'confirmed');assert.equal(w.run,null);
 assert.equal(w.requirement.id,c.requirementId);assert.equal(w.requirement.digest,c.requirementDigest);assert.deepEqual(w.confirmation,c.confirmation);
 assert.equal(p.candidate.id,c.planId);assert.equal(p.candidate.digest,c.planDigest);assert.equal(p.candidate.state,'validated');assert.equal(p.sealed,null);
 assert.deepEqual(await historyOf(c),[]);assert.deepEqual(await budgetOf(c),c.budget);
 return {id:w.id,state:w.state,plan:{id:p.candidate.id,digest:p.candidate.digest,state:p.candidate.state}};
}
function priorReceiptFacts(c,v){
 assert.equal(v.usedManagedTurns,1);assert.equal(v.reservedManagedTurns,0);assert.equal(v.unknownOperations,0);assert.deepEqual(v.operations,c.budget.operations);
 const o=v.operations[0];assert.equal(o.state,'settled');assert.equal(o.quote.currency,null);assert.equal(o.quote.estimateMicros,null);assert.equal(o.quote.hardMaximumMicros,null);assert.equal(o.quote.hardEnforcement,null);
 assert.equal(o.usage.currency,null);assert.equal(o.usage.estimateMicros,null);assert.equal(o.usage.chargedMicros,null);assert.equal(o.usage.tokens,null);
}
async function fillBlank(label,value){
 const spec=budgetField(label);await click(spec);
 assert.equal(await app.evaluate(expression(focusedField,spec)),true);assert.equal((await fieldState(label)).value,'');
 await assertOwned();result.inputs.push({instance,kind:'Input.insertText',target:ownedTarget.targetId,label,text:value});save();
 await app.cdp('Input.insertText',{text:value});return until(()=>fieldState(label),x=>x?.value===value,'exact blank field '+label);
}
async function actualBudgetChange(c){
 if(!await has(infoClose)){await wait(infoOpen);await click(infoOpen);}
 assert(await has(infoClose));const beforeCard=await until(budgetCard,x=>x&&x.text.includes('已发行 1')&&x.text.includes('已预留 0')&&x.text.includes('上限 未设置'),'actual original budget card');
 assert(beforeCard.text.includes('实际计量未知不记零'));assert(beforeCard.text.includes('硬金额上限没有真实可强制证明时会受阻'));
 const before=await budgetOf(c);assert.deepEqual(before,c.budget);priorReceiptFacts(c,before);
 await reveal(by('.wy-bot-card h3','Work 预算'));await shot(c.label+'-old-budget');
 await click(button('调整预算',CARD));await wait(budgetField(fieldLabel));
 assert.equal(await buttonDisabled('确认预算调整'),true);
 for(const l of [fieldLabel,estimateLabel,hardLabel,reasonLabel])assert.equal((await fieldState(l)).value,'');
 assert.equal((await fieldState('币种')).value,'USD');
 // Enter a reason first, then the single numeric input, blur and re-read exact value.
 // The prior driver failure made no business edit; there is no repeated original action.
 await fillBlank(reasonLabel,c.reason);const target=c.kind==='hard'?hardLabel:fieldLabel;
 await fillBlank(target,c.value);await click(budgetField(reasonLabel));
 const readExact=async()=>{const x=Object.fromEntries(await Promise.all([fieldLabel,estimateLabel,hardLabel,reasonLabel,'币种'].map(async l=>[l,(await fieldState(l))?.value])));
  assert.deepEqual(x,{[fieldLabel]:c.kind==='count'?c.value:'',[estimateLabel]:'',[hardLabel]:c.kind==='hard'?c.value:'',[reasonLabel]:c.reason,'币种':'USD'});
  return x;
 };
 const afterBlur=await readExact();await reveal(button('确认预算调整',CARD));assert.equal(await buttonDisabled('确认预算调整'),false);
 await shot(c.label+'-budget-edit-exact-before-one-save');const beforeSave=await readExact();assert.deepEqual(beforeSave,afterBlur);
 result.verifiedBeforeSave??=[];result.verifiedBeforeSave.push({workId:c.workId,afterBlur,beforeSave});save();
 await click(button('确认预算调整',CARD));
 const v=await until(()=>budgetOf(c),s=>s.policy.id&&JSON.stringify(s.policy.policy)===JSON.stringify(c.policy),'actual trusted single budget revision');
 assert.equal(v.policy.ordinal,1);assert.deepEqual(v.policy.policy,c.policy);priorReceiptFacts(c,v);assert.equal(v.estimate,null);
 if(c.kind==='hard')assert.deepEqual(v.hard,{currency:'USD',knownMicros:0,unknown:true});else assert.equal(v.hard,null);
 const ui=await until(budgetCard,x=>x&&x.buttons.some(b=>b.text==='调整预算')&&!x.buttons.some(b=>b.text==='确认预算调整'),'actual saved budget UI');
 assert(ui.text.includes('已发行 1 · 已预留 0'));assert(ui.text.includes('未知操作 0'));assert(ui.text.includes('实际计量未知不记零'));
 if(c.kind==='hard')assert(ui.text.includes('实际金额/硬限：存在未知 USD'));else assert(ui.text.includes('上限 2'));
 assert(!await has(budgetField(reasonLabel)));await reveal(by('.wy-bot-card h3','Work 预算'));await shot(c.label+'-saved-budget-current-unknown-facts');
 const rowsAfter=rows('bot_budget_revisions').filter(r=>r.work_id===c.workId);assert.equal(rowsAfter.length,1);const r=rowsAfter[0];
 assert.equal(r.id,v.policy.id);assert.equal(r.ordinal,1);assert.equal(r.actor_ref,'local-user');assert.equal(r.reason,c.reason);assert.equal(r.digest,v.policy.digest);assert.deepEqual(JSON.parse(r.policy_json),c.policy);
 const work=await workOf(c);assert.equal(work.state,'confirmed');assert.equal(work.run,null);return {beforeCard,before,saved:v,ui,actualPolicy:r};
}
const hardDiagnostic='当前实际执行端没有可核强制硬金额上限及在途金额证明；不能以客户端估算或次数保证最终费用封顶';
const countDiagnostic='仅可证宿主管理回合预算；未承诺供应商计量/金额硬限';
function canonical(value){if(value===null||typeof value!=='object')return JSON.stringify(value);if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';}
async function actualPreflight(c,b){
 assert(await has(infoClose));await click(infoClose);assert(await has(infoOpen));assert.deepEqual(await historyOf(c),[]);
 const panel=await until(launchCard,v=>v&&v.buttons.some(x=>x.text==='运行启动预检'&&!x.disabled),'actual current original launch preflight');
 assert(!panel.buttons.some(x=>['确认启动','撤回准备','按原拒绝收据重新预检'].includes(x.text)));
 await click(button('运行启动预检',CARD)); // single original UI preflight, NEVER confirmation
 const hist=await until(()=>historyOf(c),v=>v.length===1&&v[0].state==='rejected','actual current rejected/no Run receipt');
 const h=hist[0];assert.equal(h.state,'rejected');assert.equal(h.receipt.reason,'preflight-blocked');assert.equal(h.run,null);assert.equal(h.receipt.workRunId,null);
 assert.equal(h.workId,c.workId);assert.deepEqual(h.origin,c.scope.origin);assert.equal(h.plan.id,c.planId);assert.equal(h.plan.digest,c.planDigest);
 const check=h.settlementChecks.find(x=>x.key==='budget'),goal=h.settlementChecks.find(x=>x.key==='goal-and-plan');assert(goal&&check);assert.equal(goal.state,'verified');
 assert(h.settlementChecks.some(x=>x.key==='enforced-access'&&x.state==='blocked'),'Current actual native/permission gate must stay blocked');
 assert(h.settlementChecks.some(x=>x.key==='role-continuity'&&x.state==='blocked'));
 if(c.kind==='hard'){assert.equal(check.state,'blocked');assert.equal(check.actual,hardDiagnostic);assert.deepEqual(check.evidence,[]);}
 else{const expectedDigest=sha(canonical({policy:b.saved.policy.digest,used:1,reserved:0,unknown:0}));assert.equal(check.state,'verified');assert.equal(check.actual,countDiagnostic);assert.deepEqual(check.evidence,[{id:c.workId,digest:expectedDigest}]);}
 const actual=await until(launchCard,v=>v&&v.ids.includes(h.receipt.id)&&v.ids.includes(h.clientRequestId),'actual receipt display');
 assert(actual.text.includes('终结时实际诊断'));assert(actual.text.includes(check.actual));assert(!actual.buttons.some(x=>['确认启动','撤回准备'].includes(x.text)));
 assert(!await has(button('确认启动',CARD))); // acceptance is not authorized/exposed; never call an RPC mutation to manufacture it
 const p=rows('bot_launch_preparations').filter(r=>r.work_id===c.workId);assert.equal(p.length,1);
 const row=p[0];assert.equal(row.id,h.prepareId);assert.equal(row.receipt_id,h.receipt.id);assert.equal(row.state,'rejected');assert.equal(row.work_run_id,null);
 assert.equal(row.reject_reason,'preflight-blocked');assert.equal(row.client_request_id,h.clientRequestId);assert.deepEqual(await receiptOf(c,h.clientRequestId),h);
 assert.deepEqual(await budgetOf(c),b.saved);priorReceiptFacts(c,b.saved);assert.equal((await workOf(c)).run,null);
 await reveal(by('.wy-bot-card h3','启动前核验'));await shot(c.label+'-actual-budget-preflight-specific-terminal-rejection');
 return {receipt:h,check,otherChecks:h.settlementChecks.filter(x=>x.key!=='budget'),actual,rawReceipt:{prepareId:row.id,receiptId:row.receipt_id,workRunId:row.work_run_id,state:row.state,rejectReason:row.reject_reason},noConfirmControl:true};
}
function verifyAppend(a,b,closed=false){
 const v=appendSnapshot(closed),old=seed.appendBaseline.bot_work_events.count;
 assert.equal(v.bot_budget_revisions.length,2);assert.equal(v.bot_launch_preparations.length,2);
 const added=v.bot_work_events.slice(old);assert.equal(added.length,6);
 for(const [c,budget,proof] of [[A,a.budget,a.preflight],[B,b.budget,b.preflight]]){
  const workEvents=added.filter(x=>x.work_id===c.workId);assert.deepEqual(workEvents.map(x=>x.kind),['budget-policy-revised','launch-prepared','launch-rejected']);
  assert.equal(workEvents[0].authority,'local-user');assert.equal(workEvents[0].causation_id,budget.saved.policy.id);assert.equal(workEvents[1].causation_id,proof.receipt.prepareId);assert.equal(workEvents[2].causation_id,proof.receipt.prepareId);
 }
 return v;
}
const dynamicExpressions=[expression(locate,infoOpen),expression(locate,budgetField(fieldLabel)),expression(cardRead('Work 预算'),'Work 预算'),expression(cardRead('启动前核验'),'启动前核验'),expression(fieldRead,hardLabel),expression(buttonRead,'确认预算调整'),expression(focusedField,budgetField(reasonLabel))];
if(planOnly){
 for(const s of dynamicExpressions)new Function('return '+s);
 const beforeRows=snapshot(true),before=appendSnapshot(true),safety=countSafety(true);
 assert.equal(digestPath(database),seed.closedDbSHA256);assert(walAbsent());
 console.log(JSON.stringify({planOnly:true,appStarted:false,noProviderOrNative:true,actualNativeProfileAbsent:true,seedData:data,closedDbSHA:seed.closedDbSHA256,immutableSHA:digestPath(fixture),packageInputSHA:digestPath(receiptPath),appIsolation:ready,safety,protectedTables:Object.keys(beforeRows).length,appendBefore:Object.fromEntries(Object.entries(before).map(([k,v])=>[k,v.length])),staticExpressionsCompiled:dynamicExpressions.length,businessPhases:['actual trusted hard budget save USD1; independent real budget reject; all other gates keep original block, no acceptance','independent finite cap2 after prior actual controlled managed1; budget verified evidence, overall native gate reject, no acceptance','exact original old rows, terminal receipts and safe close all']},null,2));
 process.exit(0);
}
let actualA,actualB;
try{
 const beforeRows=snapshot(true),beforeAppend=appendSnapshot(true);
 result.precheck={...result.precheck,safety:countSafety(true),protectedTableCount:Object.keys(beforeRows).length,originalEvents:beforeAppend.bot_work_events.length,profiles:currentProfileInit(true)};save();
 await boot('DEV72 actual offline A066 new independent original budgets',data,home);
 assert.deepEqual(snapshot(),beforeRows);assert.deepEqual(appendSnapshot(),beforeAppend);result.afterStartup={safety:countSafety(),profileCatalog:currentProfileInit(),ownerEpochs:rows('business_host_epochs').map(r=>r)};save();
 if(!await record('1','A original work + actual hard USD1 and prior unknown monetary receipt',async()=>{const w=await openWork(A);const budget=await actualBudgetChange(A);actualA={w,budget};assert.deepEqual(await budgetOf(B),B.budget);assert.deepEqual(snapshot(),beforeRows);countSafety();return actualA;}))throw Error('Stop after unknown/failed budget action; no reissue');
 if(!await record('2','A genuine hard-amount diagnostic blocks same original/no Run without other gates weakening',async()=>{const proof=await actualPreflight(A,actualA.budget);actualA.preflight=proof;assert.deepEqual(snapshot(),beforeRows);countSafety();return proof;}))throw Error('Stop after original A preflight failure; no new action/key');
 if(!await record('3','B separate original Work actual cap2 and prior 1 managed turn, no monetary promise',async()=>{const w=await openWork(B);const budget=await actualBudgetChange(B);actualB={w,budget};assert.deepEqual(await budgetOf(A),actualA.budget.saved);assert.deepEqual(await historyOf(A),[actualA.preflight.receipt]);assert.deepEqual(snapshot(),beforeRows);countSafety();return actualB;}))throw Error('Stop after unknown/failed B budget action; no reissue');
 if(!await record('4','B true independent count-budget verified while native gate remains blocked, no Run or issue',async()=>{const proof=await actualPreflight(B,actualB.budget);actualB.preflight=proof;assert.deepEqual(snapshot(),beforeRows);countSafety();return proof;}))throw Error('Stop after original B preflight failure; no new action/key');
 if(!await record('5','Both original terminal receipts and budget edits retained; no new original managed receipt',async()=>{assert.deepEqual(await budgetOf(A),actualA.budget.saved);assert.deepEqual(await budgetOf(B),actualB.budget.saved);assert.deepEqual(await historyOf(A),[actualA.preflight.receipt]);assert.deepEqual(await historyOf(B),[actualB.preflight.receipt]);const a=verifyAppend(actualA,actualB);assert.deepEqual(snapshot(),beforeRows);return {safety:countSafety(),newEvents:a.bot_work_events.slice(beforeAppend.bot_work_events.length).map(r=>({kind:r.kind,workId:r.work_id,causation:r.causation_id})),appendRowCounts:Object.fromEntries(Object.entries(a).map(([k,v])=>[k,v.length]))};}))throw Error('Stop after preserved original receipt protection differs');
 const beforeQuitAppend=appendSnapshot();result.allFiveActualObservationsPassed=true;save();
 await quit('Offline A066 exact normal exit');assert(walAbsent());assert.deepEqual(snapshot(true),beforeRows);assert.deepEqual(verifyAppend(actualA,actualB,true),beforeQuitAppend);
 result.postclose={safety:countSafety(true),protectedTablesExact:true,appendRowsExact:true,dbSHA:digestPath(database),integrity:readAt('PRAGMA integrity_check',true),foreignKeys:readAt('PRAGMA foreign_key_check',true)};
 assert.deepEqual(result.postclose.integrity,[{integrity_check:'ok'}]);assert.deepEqual(result.postclose.foreignKeys,[]);
 result.localBudgetDiagnosticE=true;result.fullA066=false;result.remaining='No actual current client-estimate-only configuration/quote; D15 research not E. No true provider qualification or new accepted work in either local E.';
 save();
}catch(error){result.driverErrors.push({error:String(error),stack:error.stack});save();if(app){try{await shot('actual-failure');await quit('Offline exact owned cleanup');}catch(e){result.driverErrors.push({error:'cleanup '+e});}}process.exitCode=1;}
finally{if(app){await app.close();app=undefined;}result.finishedAt=new Date().toISOString();save();}
