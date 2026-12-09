// Pure actual packaged UI observation of original closed versioned A009 histories.
// Never modify any template/member/Work, accept/start/continue, or issue a supplier call.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,realpathSync,writeFileSync,statSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),common=realpathSync(join(root,'..'));
assert.equal(root,'/private/tmp/willyou-bot-development.g3HVpS/DEV72-A009-retest.fo0uyy');
assert.equal(process.env.A009_OFFLINE_UI_APPROVED,'DEV72-a009-readonly-version-history');
assert.deepEqual(Object.keys(process.env).filter(k=>!['PATH','HOME','TMPDIR','LANG','TZ','A009_OFFLINE_UI_APPROVED','__CF_USER_TEXT_ENCODING'].includes(k)),[]);
const outputName=process.argv[2],planOnly=outputName==='--plan';assert(/^[A-Za-z0-9_-]{1,100}$/.test(outputName));
const sha=b=>createHash('sha256').update(b).digest('hex'),json=p=>JSON.parse(readFileSync(p,'utf8')),hash=p=>sha(readFileSync(p));
const seed=json(join(root,'immutable.json')),f=json(join(root,'evidence/A009-actual-local-versions.json')),packageInput=json(join(root,'package-input.json')),isolation=json(join(root,'launch-isolation.json'));
assert.equal(hash(join(root,'immutable.json')),'f94a43153ddcba1579f5ca7e632e28e1ee926c2fbc77e333c46aa95acb79a297');assert.equal(packageInput.seedImmutableSHA256,hash(join(root,'immutable.json')));assert.equal(isolation.seedSHA256,hash(join(root,'immutable.json')));
assert.equal(seed.seedSHA256,hash(join(root,'evidence/A009-actual-local-versions.json')));assert(seed.safeClosedDb&&seed.queryOnlyImmutableUnchanged&&seed.noActualNativeQualification&&seed.exactWorkerAndDBHolderNoProcess&&seed.all349SourceExact);assert(Object.values(seed.safetyCounts).every(v=>v===0));
assert.equal(packageInput.sourceName,'DEV72-source');assert.equal(packageInput.releaseName,'DEV72-release');assert.equal(packageInput.manifestSHA256,'590da5e6c82012e182aedde6058bbb8e7111ffeae3b64ae957ecc30f085f0cac');assert.equal(seed.sourceManifestSHA,packageInput.manifestSHA256);
const pack=realpathSync(join(common,packageInput.sourceName)),executable=realpathSync(join(common,packageInput.releaseName,'mac-arm64/WillYou.app/Contents/MacOS/WillYou')),asar=realpathSync(join(common,packageInput.releaseName,'mac-arm64/WillYou.app/Contents/Resources/app.asar')),manifest=realpathSync(join(common,packageInput.sourceName+'-manifest.json')),out=join(root,outputName);
assert(!existsSync(out)&&out.startsWith(root+'/')&&pack.startsWith(common+'/')&&executable.startsWith(common+'/')&&asar.startsWith(common+'/'));
for(const [p,h] of [[asar,packageInput.asarSHA256],[manifest,packageInput.manifestSHA256],[executable,packageInput.executableSHA256],[join(dirname(asar),'native/willyou-files'),packageInput.nativeFilesSHA],[join(dirname(asar),'native/willyou-process-identity'),packageInput.nativeProcessIdentitySHA]])assert.equal(hash(p),h,p);
const manifestData=json(manifest),entries=[...manifestData.overlay,...manifestData.approvedAssets];assert.equal(entries.length,349);for(const p of entries)assert.equal(hash(join(pack,p.path)),p.sha256);
const data=realpathSync(seed.physicalData),database=realpathSync(seed.physicalDB),home=realpathSync(isolation.exactActualIsolation.HOME),ready={exactActualIsolation:isolation.exactActualIsolation};
const id=p=>{const s=statSync(p,{bigint:true});return {device:String(s.dev),inode:String(s.ino)};};assert.equal(data,root+'/userData');assert.equal(database,data+'/smartdd.db');assert.equal(home,root+'/actual-ui-home');assert.deepEqual(id(data),seed.dataIdentity);assert.deepEqual(id(database),seed.dbIdentity);assert.equal(hash(database),seed.databaseSHA256);
assert.equal(process.env.HOME,home);assert.equal(realpathSync(process.env.TMPDIR),ready.exactActualIsolation.TMPDIR);assert(/^\/private\/tmp\/willyou-a009-ui-tmp\.[A-Za-z0-9]+$/.test(ready.exactActualIsolation.TMPDIR));for(const p of Object.values(ready.exactActualIsolation))assert.deepEqual(readdirSync(p),[]);
const walAbsent=()=>!['-wal','-shm','-journal'].some(s=>existsSync(database+s));assert(walAbsent());
let openElectron,pause;if(!planOnly){mkdirSync(out,{mode:0o700});({openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href));}
const result={schema:1,kind:'A009 true packaged App read-only original old/new member Work histories. Prior controlled private M14 carrier, not real native skill/model/qualification.',startedAt:new Date().toISOString(),executable,asarSHA256:packageInput.asarSHA256,manifestSHA256:packageInput.manifestSHA256,immutableSHA:hash(join(root,'immutable.json')),steps:[],inputs:[],launches:[],exits:[],driverErrors:[],neverConfirmOrExecute:true};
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
function physical(){return seed.fourPhysicalOriginalArtifacts.map(a=>{const p=realpathSync(a.contentPath);assert(p.startsWith(data+'/bot-work-content/'));assert.equal(hash(p),a.sha256);assert.equal(statSync(p).size,a.bytes);return a;});}
const OLD=f.first,NEW=f.second,U=f.upgradeFact;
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
function configMember(c){return c===OLD?U.author1:U.author2;}
async function frozenWork(c,label){
 const w=await openWork(c);assert.equal(w.run.id,c.runId);assert.equal(w.run.state,'delivered');
 const plan=await planOf(c);assert.equal(plan.sealed.id,c.planId);assert.equal(plan.sealed.digest,c.planDigest);
 const nodes=await app.invoke('botPlans.nodes',runScope(c));assert.deepEqual(nodes.map(n=>[n.nodeKey,n.state,n.dependencies]),[['one','complete',[]],['review','complete',['one']]]);
 const v=await until(pane,x=>x?.planNodes.length===2&&x.planNodes.some(n=>n.text.includes('review')&&n.text.includes('前置 one')),'actual original two-node document and independent review');
 assert(v.text.includes('2 个封存计划任务节点'));assert(v.planNodes.every(n=>n.text.includes('完成')));
 assert(v.text.includes('成员独立复核绑定'));assert(v.text.includes('准确事实'));assert(v.text.includes('原冻结规则'));
 const hist=await historyOf(c);assert.equal(hist.length,1);assert.equal(hist[0].receipt.id,c.originalLaunchReceipt.id);assert.equal(hist[0].run.id,c.runId);
 await reveal(by('.wy-bot-plan-node',undefined,{contains:'review'}));await shot(label+'-plan-original-review-binding');
 await click(tabs('成员'));await expectText('成员与实际资源');await expectText('原 Work 冻结团队');
 const frozen=await app.invoke('botWorks.frozenMembers',c.scope);assert.equal(frozen.workRunId,c.runId);assert.equal(frozen.snapshotDigest,c.sealedSnapshotDigest);
 const author=frozen.members.find(m=>m.id===c.author.actor.memberId),reviewer=frozen.members.find(m=>m.id===c.reviewer.actor.memberId);
 const oldOrNew=configMember(c);
 assert(author&&reviewer);assert.equal(author.revisionId,oldOrNew.revision.id);assert.equal(author.revisionNumber,oldOrNew.revision.number);
 assert.equal(author.templateVersion,oldOrNew.sourceVersion);assert.deepEqual(author.model,oldOrNew.revision.config.model);
 assert.deepEqual(author.review,{kind:'required',reviewerInstanceId:reviewer.id});assert.equal(reviewer.revisionId,U.reviewer.revision.id);
 assert.equal(reviewer.templateVersion,U.reviewer.sourceVersion);
 const current=await app.invoke('botTeams.team',{projectId:c.scope.projectId,teamId:c.scope.teamId});
 const live=current.members.find(m=>m.id===U.author2.id);assert.equal(live.revision.id,U.author2.revision.id);assert.equal(live.sourceVersion,2);assert.equal(live.updateGap,0);
 assert.deepEqual(live.revision.config.skills,U.author2.revision.config.skills);assert.deepEqual(live.revision.review,U.author1.revision.review);assert.equal(live.revision.config.sop,U.author1.revision.config.sop);
 const ui=await until(pane,x=>x?.text.includes(frozen.snapshotDigest.slice(0,12))&&x.text.includes(author.id)&&x.text.includes(reviewer.id),'actual visible frozen members and snapshot digest');
 assert(ui.text.includes('V'+author.revisionNumber+' · 实例 '+author.id));assert(ui.text.includes(author.model.model+' · '+author.model.effort));
 await reveal(by('.wy-bot-card',undefined,{contains:author.id}));await shot(label+'-frozen-members-original');
 return {workId:w.id,run:w.run,planId:plan.sealed.id,nodes,originalReceipt:hist[0].receipt,frozenAuthor:author,frozenReviewer:reviewer,sourceCurrentMember:{id:live.id,revisionId:live.revision.id,templateVersion:live.sourceVersion,skills:live.revision.config.skills,review:live.revision.review},visibleFrozen:ui};
}
async function exactAttempts(c,label){
 await click(tabs('任务'));await expectText('实际派发与交接');
 const rows=await app.invoke('botExecution.attempts',runScope(c));assert.equal(rows.length,2);
 const out=[];
 for(const role of ['author','reviewer']){
  const t=c[role],found=rows.find(a=>a.id===t.attemptId);assert(found&&found.nodeKey===t.node&&found.state==='completed');assert.equal(found.memberId,t.actor.memberId);assert.equal(found.memberRevisionId,t.actor.memberRevisionId);assert.equal(found.actual.taskId,t.taskId);
  await click(by('.wy-bot-work-pane button',undefined,{strong:t.node}));await wait(by('.wy-bot-card h3',t.node+' · 尝试 1'));
  const refRev=role==='author'?configMember(c):U.reviewer;
  const p=await until(pane,x=>x?.text.includes('精确版本交接单')&&x.text.includes('本次原会话时间线（只读）')&&x.text.includes('冻结实例修订 '+t.actor.memberRevisionId)&&x.text.includes(t.actor.turnId),'actual exact attempt frozen revision and original M14 run/turn');
  assert(p.text.includes('原执行完成'));assert(p.text.includes('模板 V'+refRev.sourceVersion));assert(p.text.includes(refRev.revision.config.model.model));
  assert(p.text.includes(t.taskId));assert(p.text.includes(t.actor.runId));
  const h=await app.invoke('botExecution.handoff',{scope:runScope(c),attemptId:found.id});
  if(role==='author'){
   if(c===OLD){assert.equal(t.actualMethodInputs.length,0);assert(!h.markdown.includes(U.template2.skills[0].capabilityId));}
   else{const methodId=U.template2.skills[0].capabilityId,methodDigests=[...new Set(t.actualMethodInputs.map(x=>x.ref.split(':')[2]))];assert.equal(methodDigests.length,1);assert(h.markdown.includes(methodId));assert(h.markdown.includes(methodDigests[0]));assert(p.text.includes(methodId));assert(p.text.includes(methodDigests[0]));}
  }else{
   assert(h.markdown.includes(c.author.artifact.digest));assert(p.text.includes(c.author.artifact.digest));
  }
  const timeline=await app.invoke('botExecution.attemptTimeline',{scope:runScope(c),attemptId:found.id});assert.equal(timeline.turnId,t.actor.turnId);assert.equal(timeline.runId,t.actor.runId);assert(timeline.items.length>0);
  const outcomes=await app.invoke('botExecution.attemptOutcomes',{scope:runScope(c),attemptId:found.id});assert(outcomes.artifacts.some(o=>o.ref.versionId===t.artifact.versionId&&o.ref.digest===t.artifact.digest));
  assert(outcomes.recordedReviews.some(a=>a.id===c.reviewer.originalReview.id&&a.verdict==='PASS'&&a.reviewerId===c.reviewer.actor.memberId&&a.targetVersionId===c.author.artifact.versionId&&a.reportVersionId===c.reviewer.artifact.versionId));
  await reveal(by('.wy-bot-card h3',t.node+' · 尝试 1'));await shot(label+'-'+role+'-exact-original-attempt');
  await reveal(by('.wy-bot-attempt-timeline h4','本次原会话时间线（只读）'));await shot(label+'-'+role+'-original-m14-timeline');
  out.push({attempt:{id:found.id,memberId:found.memberId,memberRevisionId:found.memberRevisionId,state:found.state,actual:found.actual},handoffSHA:sha(h.markdown),timeline:{runId:timeline.runId,turnId:timeline.turnId,length:timeline.items.length},artifacts:outcomes.artifacts.map(o=>o.ref),recordedReviews:outcomes.recordedReviews,visibleDetail:p});
 }
 return {workId:c.workId,oldOrNewAuthorRevision:configMember(c).revision.id,exact:out};
}
async function outcomes(c,label){
 await click(tabs('成果'));await expectText('成果与精确版本');await expectText('原负责人交付回执及安全收尾已核。');
 const ready=await app.invoke('botExecution.deliveryReadiness',runScope(c));assert(ready.ready&&ready.delivery?.state==='delivered');
 assert.deepEqual(ready.nodes.map(n=>[n.nodeKey,n.status]),[['one','PASS'],['review','PASS']]);assert.equal(ready.delivery.source.taskId,c.leadTaskId);assert.equal(ready.delivery.id,c.delivery.verifiedReceipt.receiptId);
 const list=await app.invoke('botExecution.artifacts',runScope(c));assert.equal(list.length,2);
 const output=[];
 for(const role of ['author','reviewer']){
  const t=c[role],row=list.find(v=>v.ref.versionId===t.artifact.versionId);assert(row&&row.ref.digest===t.artifact.digest);
  await click(by('.wy-bot-work-pane button',undefined,{contains:t.artifact.digest.slice(0,15),strong:role==='author'?'out · document':'report · review-report'}));await expectText(t.artifact.digest);
  const exact=await app.invoke('botExecution.artifact',{scope:runScope(c),ref:t.artifact});assert.deepEqual(exact.ref,t.artifact);assert.equal(sha(exact.markdown),t.artifact.digest);assert.equal(exact.source.taskId,t.taskId);
  if(role==='author'){const q=await app.invoke('botExecution.artifactQuality',{scope:runScope(c),ref:t.artifact});assert.equal(q.state,'PASS');assert(q.gates.some(g=>g.reviewerInstanceId===c.reviewer.actor.memberId&&g.targetVersionId===t.artifact.versionId&&g.reportVersionId===c.reviewer.artifact.versionId&&g.status==='PASS'));}
  await shot(label+'-'+role+'-original-artifact');output.push({role,ref:row.ref,sourceTaskId:exact.source.taskId,exactSHA:sha(exact.markdown)});
 }
 return {workId:c.workId,ready,output};
}
const dynamic=[expression(locate,tabs('计划')),expression(locate,by('.wy-bot-work-pane button',undefined,{strong:'review'})),expression(readPane())];
if(planOnly){for(const x of dynamic)new Function('return '+x);const s=snapshot(true),count=safety(true),v=physical();assert.equal(hash(database),seed.databaseSHA256);assert(walAbsent());console.log(JSON.stringify({planOnly:true,appStarted:false,protectedTables:Object.keys(s).length,safety:count,physicalOriginal:v.map(x=>({ref:x.ref,sha:x.sha256})),dynamicExpressionsCompiled:dynamic.length,dbSHA:seed.databaseSHA256,phases:['old frozen team/author/template and original review contract','old actual two M14 attempts and exact receipts','old two original artifacts/independent review/delivery','new frozen team/current template and unchanged reviewer','new two actual attempts/approved method references and original review','new two exact original artifacts/independent review/delivery','return to old frozen original not current projection'],actualHome:ready},null,2));process.exit(0);}
try{
 const rows=snapshot(true),artifacts=physical();result.precheck={safety:safety(true),protectedCount:Object.keys(rows).length,dbSHA:seed.databaseSHA256};save();
 await boot('DEV72 A009 isolated old/new version histories (no execution)',data,home);assert.deepEqual(snapshot(),rows);assert.deepEqual(physical(),artifacts);safety();save();
 const phases=[['1','old frozen team/original template & independent reviewer',()=>frozenWork(OLD,'old')],['2','old actual exact M14 attempts and historical receipt',()=>exactAttempts(OLD,'old')],['3','old two immutable results & original independent PASS/delivery',()=>outcomes(OLD,'old')],['4','new frozen team/current member V2 and unchanged B',()=>frozenWork(NEW,'new')],['5','new actual two M14 attempts & exact approved method digest',()=>exactAttempts(NEW,'new')],['6','new two immutable results & original independent PASS/delivery',()=>outcomes(NEW,'new')],['7','return old frozen original; do not substitute current member',()=>frozenWork(OLD,'returned-old')]];
 for(const [i,label,fn] of phases){if(!await record(i,label,fn))throw Error('Stop after failed observation, no retry or new action');assert.deepEqual(snapshot(),rows);safety();}
 result.sevenActualObservations=true;save();await quit('A009 readonly actual histories normal exit');assert(walAbsent());assert.deepEqual(snapshot(true),rows);assert.deepEqual(physical(),artifacts);result.postclose={safety:safety(true),integrity:at('PRAGMA integrity_check',true),foreignKeys:at('PRAGMA foreign_key_check',true),protectedExact:true,originalPhysicalArtifactsExact:true};assert.deepEqual(result.postclose.integrity,[{integrity_check:'ok'}]);assert.deepEqual(result.postclose.foreignKeys,[]);result.localReadOnlyE=true;save();
}catch(error){result.driverErrors.push({error:String(error),stack:error.stack});save();if(app){try{await shot('actual-failure');await quit('A009 own isolated cleanup');}catch(e){result.driverErrors.push({error:'cleanup '+e});}}process.exitCode=1;}
finally{if(app){await app.close();app=undefined;}result.finishedAt=new Date().toISOString();save();}
