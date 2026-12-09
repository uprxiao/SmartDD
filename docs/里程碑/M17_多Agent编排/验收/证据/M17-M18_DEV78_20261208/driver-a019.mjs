// Pure actual packaged UI observation of the original closed A019 history
// and independent unsealed group/single candidate; never accept/start/continue.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,realpathSync,writeFileSync,statSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),common=realpathSync(join(root,'..'));
assert.equal(root,'/private/tmp/willyou-bot-development.g3HVpS/DEV72-A019-offline.upSvK1');
assert.equal(process.env.A019_OFFLINE_UI_APPROVED,'DEV72-a019-readonly-group-history');
assert.deepEqual(Object.keys(process.env).filter(k=>!['PATH','HOME','TMPDIR','LANG','TZ','A019_OFFLINE_UI_APPROVED','__CF_USER_TEXT_ENCODING'].includes(k)),[]);
const outputName=process.argv[2],planOnly=outputName==='--plan';assert(/^[A-Za-z0-9_-]{1,100}$/.test(outputName));
const sha=b=>createHash('sha256').update(b).digest('hex'),json=p=>JSON.parse(readFileSync(p,'utf8')),hash=p=>sha(readFileSync(p));
const seed=json(join(root,'immutable.json')),f=json(join(root,'evidence/A019-E-precondition.json')),packageInput=json(join(root,'package-input.json')),isolation=json(join(root,'launch-isolation.json'));
assert.equal(hash(join(root,'immutable.json')),'ba8981c05db3d3df3ae95af001fe49aaab46d406b4d7a138976d7a03aada80b7');assert.equal(packageInput.seedImmutableSHA256,hash(join(root,'immutable.json')));assert.equal(isolation.seedSHA256,hash(join(root,'immutable.json')));
assert.equal(seed.seedSHA256,hash(join(root,'evidence/A019-E-precondition.json')));assert(seed.safeClosedDb&&seed.queryOnlyImmutableUnchanged&&seed.noActualNativeQualification&&seed.exactWorkerAndDBHolderNoProcess&&seed.all349SourceExact);assert(Object.values(seed.safetyCounts).every(v=>v===0));
assert.equal(packageInput.sourceName,'DEV72-source');assert.equal(packageInput.releaseName,'DEV72-release');assert.equal(packageInput.manifestSHA256,'590da5e6c82012e182aedde6058bbb8e7111ffeae3b64ae957ecc30f085f0cac');assert.equal(seed.sourceManifestSHA,packageInput.manifestSHA256);
const pack=realpathSync(join(common,packageInput.sourceName)),executable=realpathSync(join(common,packageInput.releaseName,'mac-arm64/WillYou.app/Contents/MacOS/WillYou')),asar=realpathSync(join(common,packageInput.releaseName,'mac-arm64/WillYou.app/Contents/Resources/app.asar')),manifest=realpathSync(join(common,packageInput.sourceName+'-manifest.json')),out=join(root,outputName);
assert(!existsSync(out)&&out.startsWith(root+'/')&&pack.startsWith(common+'/')&&executable.startsWith(common+'/')&&asar.startsWith(common+'/'));
for(const [p,h] of [[asar,packageInput.asarSHA256],[manifest,packageInput.manifestSHA256],[executable,packageInput.executableSHA256],[join(dirname(asar),'native/willyou-files'),packageInput.nativeFilesSHA],[join(dirname(asar),'native/willyou-process-identity'),packageInput.nativeProcessIdentitySHA]])assert.equal(hash(p),h,p);
const manifestData=json(manifest),entries=[...manifestData.overlay,...manifestData.approvedAssets];assert.equal(entries.length,349);for(const p of entries)assert.equal(hash(join(pack,p.path)),p.sha256);
const data=realpathSync(seed.physicalData),database=realpathSync(seed.physicalDB),home=realpathSync(isolation.exactActualIsolation.HOME),ready={exactActualIsolation:isolation.exactActualIsolation};
const id=p=>{const s=statSync(p,{bigint:true});return {device:String(s.dev),inode:String(s.ino)};};assert.equal(data,root+'/userData');assert.equal(database,data+'/smartdd.db');assert.equal(home,root+'/actual-ui-home');assert.deepEqual(id(data),seed.dataIdentity);assert.deepEqual(id(database),seed.dbIdentity);assert.equal(hash(database),seed.databaseSHA256);
assert.equal(process.env.HOME,home);assert.equal(realpathSync(process.env.TMPDIR),ready.exactActualIsolation.TMPDIR);assert(/^\/private\/tmp\/willyou-a019-ui-tmp\.[A-Za-z0-9]+$/.test(ready.exactActualIsolation.TMPDIR));for(const p of Object.values(ready.exactActualIsolation))assert.deepEqual(readdirSync(p),[]);
const walAbsent=()=>!['-wal','-shm','-journal'].some(s=>existsSync(database+s));assert(walAbsent());
let openElectron,pause;if(!planOnly){mkdirSync(out,{mode:0o700});({openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href));}
const result={schema:1,kind:'A019 true packaged App read-only grouped/single history. Prior private controlled carriers, not actual native qualification or actual supplier/programmer software work.',startedAt:new Date().toISOString(),executable,asarSHA256:packageInput.asarSHA256,manifestSHA256:packageInput.manifestSHA256,immutableSHA:hash(join(root,'immutable.json')),steps:[],inputs:[],launches:[],exits:[],driverErrors:[],neverConfirmOrExecute:true};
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
 let p=await reveal(spec),stable=null;
 for(let n=0;n<5;n++){
  assert.equal(p.count,1);await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
  const v=await app.evaluate(expression(locate,spec));await pause(120);const w=await app.evaluate(expression(locate,spec));
  if(v.clickable&&w.clickable&&v.count===1&&w.count===1&&Math.abs(v.x-p.x)<3&&Math.abs(v.y-p.y)<3&&Math.abs(w.x-v.x)<3&&Math.abs(w.y-v.y)<3){stable=w;break;}
  p=await reveal(spec);
 }
 assert(stable,'Stable target required before the only click');await assertOwned();
 const x=await app.evaluate(expression(locate,spec));assert(x.clickable&&x.count===1&&Math.abs(x.x-stable.x)<3&&Math.abs(x.y-stable.y)<3);
 result.inputs.push({kind:'read-only navigation click',spec,actual:x,target:ownedTarget.targetId});save();
 await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:x.x,y:x.y});
 await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:x.x,y:x.y});return x;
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

const at=(sql,closed=false)=>{const location=closed?pathToFileURL(database).href+'?mode=ro&immutable=1':database;const r=execFileSync('/usr/bin/sqlite3',['-readonly','-json',location,sql],{encoding:'utf8',maxBuffer:18*1024*1024,timeout:10000}).trim();return r?JSON.parse(r):[];};
function snapshot(closed=false){const x={};for(const [t,expected] of Object.entries(seed.protectedTables)){const rows=at('SELECT * FROM "'+t+'" ORDER BY rowid',closed);x[t]={count:rows.length,sha256:sha(JSON.stringify(rows))};assert.deepEqual(x[t],expected,t);}return x;}
function safety(closed=false){const x=Object.fromEntries(Object.entries(seed.safetySQL).map(([k,q])=>[k,at(q,closed)[0].n]));assert.deepEqual(x,seed.safetyCounts);return x;}
function physical(){return seed.threePhysicalOriginalArtifacts.map(a=>{const p=realpathSync(a.contentPath);assert(p.startsWith(data+'/bot-work-content/'));assert.equal(hash(p),a.sha256);assert.equal(statSync(p).size,a.bytes);return a;});}
const G=f.groupHistory,C=f.groupCandidate,S=f.singleCandidate;
const planScope=c=>({projectId:c.scope.projectId,teamId:c.scope.teamId,workId:c.workId}),runScope=c=>({...planScope(c),workRunId:c.runId});
const tabs=name=>by('nav[aria-label="团队工作四页签"] button[role=tab]',name);
const viewOf=c=>app.invoke('botWorks.get',c.scope);
const planOf=c=>app.invoke('botPlans.current',planScope(c));
const historyOf=c=>app.invoke('botWorks.launchHistory',c.scope);
async function openWork(c){
 const row='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(c.scope.projectId)+']';
 await click(by('[data-testid=nav-home]'));await wait(by(row+' [data-testid=sidebar-project-team]'));await click(by(row+' [data-testid=sidebar-project-team]'));
 await wait(by('[data-testid=bot-group]'));await click(by('.wy-bot-work-list button',c.title,{prefix:true}));await wait(by('.wy-bot-work-detail h2',c.title));
 await click(tabs('计划'));await expectText('当前计划');
 const w=await viewOf(c);assert.equal(w.id,c.workId);assert.equal(w.requirement.title,c.title);return w;
}
function readPane(){return function(){const el=document.querySelector('.wy-bot-work-detail');return el?{text:el.innerText,planNodes:[...el.querySelectorAll('.wy-bot-plan-node')].map(n=>({text:n.innerText})),cards:[...el.querySelectorAll('.wy-bot-card h3,.wy-bot-card h4')].map(n=>n.innerText)}:null;};}
const pane=()=>app.evaluate(expression(readPane()));
async function completedGroup(){
 const w=await openWork(G);assert.equal(w.run.id,G.runId);assert.equal(w.run.state,'delivered');
 const p=await planOf(G);assert.equal(p.sealed.id,G.planId);assert.equal(p.sealed.digest,G.planDigest);assert.equal(p.sealed.state,'sealed');
 const nodes=await app.invoke('botPlans.nodes',runScope(G));assert.deepEqual(nodes.map(n=>({key:n.nodeKey,state:n.state,dep:n.dependencies})),[{key:'g/a',state:'complete',dep:[]},{key:'g/b',state:'complete',dep:[]},{key:'g/merge',state:'complete',dep:['g/a','g/b']}]);
 const ui=await until(pane,x=>x?.planNodes.length===3&&x.planNodes.some(n=>n.text.includes('g/merge')&&n.text.includes('前置 g/a, g/b')),'actual durable plan nodes and exact merge edge');
 assert(ui.text.includes('3 个封存计划任务节点'));assert(ui.planNodes.every(n=>n.text.includes('完成')));
 const hist=await historyOf(G);assert.equal(hist.length,1);assert.equal(hist[0].receipt.id,G.original.receipt.id);assert.equal(hist[0].run.id,G.runId);
 assert(!await has(button('确认启动','.wy-bot-card')));await reveal(by('.wy-bot-plan-node',undefined,{contains:'g/merge'}));await shot('group-sealed-three-exact-nodes');
 return {actualWork:w.id,run:w.run,plan:{id:p.sealed.id,digest:p.sealed.digest},nodes,ui,hist};
}
async function actualTickets(){
 await click(tabs('任务'));await expectText('实际派发与交接');
 const attempts=await app.invoke('botExecution.attempts',runScope(G));assert.equal(attempts.length,3);
 const ui=[];
 for(const t of G.childTickets){
  const a=attempts.find(x=>x.id===t.attemptId);assert(a&&a.nodeKey===t.node&&a.state==='completed');assert.equal(a.actual.taskId,t.taskId);
  await click(by('.wy-bot-work-pane button',undefined,{strong:t.node}));await wait(by('.wy-bot-card h3',t.node+' · 尝试 1'));
  const p=await until(pane,x=>x?.text.includes('精确版本交接单')&&x.text.includes(t.node+' · 尝试 1'),'actual original child attempt detail');
  assert(p.text.includes('原执行完成'));const outcome=await app.invoke('botExecution.attemptOutcomes',{scope:runScope(G),attemptId:a.id});assert(outcome.artifacts.some(o=>o.ref.versionId===t.artifact.versionId&&o.ref.digest===t.artifact.digest));
  const handoff=await app.invoke('botExecution.handoff',{scope:runScope(G),attemptId:a.id});assert(handoff.markdown.length>0);
  if(t.node==='g/merge'){for(const v of G.exactMergeInputs){assert(handoff.markdown.includes(v.ref.digest),'actual original merge handoff current artifact digest');assert(p.text.includes(v.ref.digest),'actual visible merge handoff exact SHA');}}
  await reveal(by('.wy-bot-card h3',t.node+' · 尝试 1'));await shot('attempt-'+t.node.replace('/','-')+'-original');
  ui.push({node:t.node,attempt:a.id,actualTask:a.actual.taskId,handoffSHA:sha(handoff.markdown),outcomes:outcome.artifacts.map(x=>x.ref),visibleDetail:p});
 }
 return {attemptCount:attempts.length,exactOriginalDetails:ui};
}
async function actualOutputs(){
 await click(tabs('成果'));await expectText('成果与精确版本');await expectText('原负责人交付回执及安全收尾已核。');
 const ready=await app.invoke('botExecution.deliveryReadiness',runScope(G));assert(ready.ready&&ready.delivery?.state==='delivered');assert.deepEqual(ready.nodes.map(n=>[n.nodeKey,n.status]),[['g/a','PASS'],['g/b','PASS'],['g/merge','PASS']]);assert.equal(ready.delivery.source.taskId,G.leadTaskId);
 const a=await app.invoke('botExecution.artifacts',runScope(G));assert.equal(a.length,3);
 const outputs=[];
 for(const t of G.childTickets){
  assert(a.some(v=>v.ref.versionId===t.artifact.versionId&&v.ref.digest===t.artifact.digest));
  await click(by('.wy-bot-work-pane button',undefined,{contains:t.artifact.digest.slice(0,15),strong:'out · document'}));await expectText(t.artifact.digest);
  const exact=await app.invoke('botExecution.artifact',{scope:runScope(G),ref:t.artifact});assert.deepEqual(exact.ref,t.artifact);assert.equal(sha(exact.markdown),t.artifact.digest);assert.equal(exact.source.taskId,t.taskId);
  await shot('artifact-'+t.node.replace('/','-')+'-original');outputs.push({node:t.node,ref:exact.ref,originalSource:exact.source,markdownDigest:sha(exact.markdown)});
 }
 return {ready,outputs};
}
async function unsealedCandidate(c,group){
 const w=await openWork(c);assert.equal(w.state,'confirmed');assert.equal(w.run,null);
 const p=await planOf(c);assert.equal(p.candidate.id,c.planId);assert.equal(p.candidate.digest,c.planDigest);assert.equal(p.candidate.state,'validated');assert.equal(p.sealed,null);assert.deepEqual(await historyOf(c),[]);
 const ui=await until(pane,x=>x?.text.includes(group?'任务组 · 3 个候选票据':'One independent private document ticket'),'actual unsealed candidate');
 assert(ui.text.includes(group?'3 个候选任务节点':'1 个候选任务节点'));assert(!ui.text.includes('封存计划任务节点'));
 assert(!await has(button('确认启动','.wy-bot-card')));await reveal(by('.wy-bot-plan-node'));await shot((group?'group':'single')+'-unsealed-candidate');
 await click(tabs('任务'));await expectText('尚无实际任务回执');assert.equal((await viewOf(c)).run,null);await shot((group?'group':'single')+'-no-actual-dispatch');
 return {workId:w.id,run:null,plan:{id:p.candidate.id,digest:p.candidate.digest},ui,actualTaskEmpty:true};
}
const dynamic=[expression(locate,tabs('计划')),expression(locate,by('.wy-bot-work-pane button',undefined,{strong:'g/merge'})),expression(readPane())];
if(planOnly){for(const x of dynamic)new Function('return '+x);const s=snapshot(true),count=safety(true),v=physical();assert.equal(hash(database),seed.databaseSHA256);assert(walAbsent());console.log(JSON.stringify({planOnly:true,appStarted:false,protectedTables:Object.keys(s).length,safety:count,physicalOriginal:v.map(x=>({ref:x.ref,sha:x.sha256})),dynamicExpressionsCompiled:dynamic.length,dbSHA:seed.databaseSHA256,phases:['sealed group nodes/edges','true three attempts and exact merge handoff','three original artifacts/current PASS and delivery','unsealed group candidate no actual task','independent single ticket no actual task'],actualHome:ready},null,2));process.exit(0);}
try{
 const rows=snapshot(true),artifacts=physical();result.precheck={safety:safety(true),protectedCount:Object.keys(rows).length,dbSHA:seed.databaseSHA256};save();
 await boot('DEV72 A019 isolated existing history (no execution)',data,home);assert.deepEqual(snapshot(),rows);assert.deepEqual(physical(),artifacts);safety();save();
 const phases=[['1','actual sealed bounded group 3 original nodes and merge edges',completedGroup],['2','actual 3 exact attempts and current inputs',actualTickets],['3','actual 3 immutable artifacts and original group delivery',actualOutputs],['4','actual unsealed group candidate and no formal task',()=>unsealedCandidate(C,true)],['5','actual independent legal single candidate and no formal task',()=>unsealedCandidate(S,false)]];
 for(const [i,label,fn] of phases){if(!await record(i,label,fn))throw Error('Stop after failed observation, no retry or new action');assert.deepEqual(snapshot(),rows);safety();}
 result.fiveActualObservations=true;save();await quit('A019 readonly actual history normal exit');assert(walAbsent());assert.deepEqual(snapshot(true),rows);assert.deepEqual(physical(),artifacts);result.postclose={safety:safety(true),integrity:at('PRAGMA integrity_check',true),foreignKeys:at('PRAGMA foreign_key_check',true),protectedExact:true,originalPhysicalArtifactsExact:true};assert.deepEqual(result.postclose.integrity,[{integrity_check:'ok'}]);assert.deepEqual(result.postclose.foreignKeys,[]);result.localReadOnlyE=true;save();
}catch(error){result.driverErrors.push({error:String(error),stack:error.stack});save();if(app){try{await shot('actual-failure');await quit('A019 own isolated cleanup');}catch(e){result.driverErrors.push({error:'cleanup '+e});}}process.exitCode=1;}
finally{if(app){await app.close();app=undefined;}result.finishedAt=new Date().toISOString();save();}
