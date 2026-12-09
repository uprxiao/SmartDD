import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,statSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),common=realpathSync(join(root,'..'));
assert(root.endsWith('/DEV24-E-team-A-ready')&&root.startsWith('/private/tmp/willyou-bot-development.'));
assert.equal(process.env.TEAM_UI_APPROVED,'1','Shared isolated App UI is not authorized for this invocation');
assert.equal(typeof WebSocket,'function','Use the checked installed Node22 with native WebSocket before launching App');
assert.equal(typeof fetch,'function');
const outputName=process.argv[2],receiptName=process.argv[3],mode=process.argv[4];
assert(/^[A-Za-z0-9_-]{1,100}$/.test(outputName)&&/^[A-Za-z0-9_-]+\.json$/.test(receiptName)&&['first','second'].includes(mode)&&outputName===(mode==='first'?'first-ui':'second-ui'));
const receiptPath=join(root,receiptName),packageInput=JSON.parse(readFileSync(receiptPath,'utf8'));
assert(/^DEV2[45](?:[a-z])?-release$/.test(packageInput.releaseName)&&/^DEV2[45](?:[a-z])?-source$/.test(packageInput.sourceName));
assert(/^DEV2[45](?:[a-z])?-release$/.test(packageInput.releaseName));
const pack=realpathSync(join(common,packageInput.sourceName)),executable=realpathSync(join(common,packageInput.releaseName,'mac-arm64/WillYou.app/Contents/MacOS/WillYou')),
  asar=realpathSync(join(common,packageInput.releaseName,'mac-arm64/WillYou.app/Contents/Resources/app.asar')),
  manifest=realpathSync(join(common,packageInput.sourceName+'-manifest.json'));
const out=join(root,outputName),sha=bytes=>createHash('sha256').update(bytes).digest('hex');
if(packageInput.sourceName!=='DEV24-source'){const compatibility=JSON.parse(readFileSync(join(root,'package-source-reuse.json'),'utf8'));assert.equal(compatibility.currentManifestSHA,packageInput.manifestSHA256);assert.equal(compatibility.fixtureManifestSHA,'01127779bfb67746b21123d7c0f0be457564a504781dd6754f8f9e92a56ff31a');assert(compatibility.backendMatches===true&&compatibility.allCurrentManifestMatch===true&&compatibility.failures.length===0);}
assert(!existsSync(out)&&out.startsWith(root+'/')&&pack.startsWith(common+'/')&&executable.startsWith(common+'/')&&asar.startsWith(common+'/'));
assert.equal(sha(readFileSync(asar)),packageInput.asarSHA256);assert.equal(sha(readFileSync(manifest)),packageInput.manifestSHA256);assert.equal(sha(readFileSync(executable)),packageInput.executableSHA256);
if(packageInput.nativeFilesSHA)assert.equal(sha(readFileSync(join(dirname(asar),'native/willyou-files'))),packageInput.nativeFilesSHA);
if(packageInput.nativeProcessIdentitySHA)assert.equal(sha(readFileSync(join(dirname(asar),'native/willyou-process-identity'))),packageInput.nativeProcessIdentitySHA);
const phase=mode==='first'?'base':'after-edit',base=JSON.parse(readFileSync(join(root,'fixture-base.json'),'utf8'));
const f=JSON.parse(readFileSync(join(root,'fixture-'+phase+'.json'),'utf8')),fixtureExecution=JSON.parse(readFileSync(join(root,phase+'-execution.json'),'utf8'));
assert.equal(fixtureExecution.exit,0);assert.equal(sha(readFileSync(join(root,'fixture-'+phase+'.json'))),fixtureExecution.dataResultSHA);
const seedData=realpathSync(join(root,'userData')),seedHome=realpathSync(join(root,'actual-ui-home')),dbFile=join(seedData,'smartdd.db');
assert.equal(seedData,f.physicalData);const dirIdentity=statSync(seedData,{bigint:true}),dbIdentity=statSync(dbFile,{bigint:true});
assert.deepEqual({dev:String(dirIdentity.dev),ino:String(dirIdentity.ino)},f.dataIdentity);assert.deepEqual({device:String(dbIdentity.dev),inode:String(dbIdentity.ino)},fixtureExecution.databaseIdentity);
assert.equal(f.counts.activeNative,0);assert.equal(f.counts.openAgentTurns,0);assert.equal(f.counts.secrets,0);assert.equal(f.counts.attempts,0);
assert(f.nativePreconditions.every(r=>r.terminal));
mkdirSync(out,{mode:0o700});
const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const result={schema:1,kind:'Actual packaged UI/E team copy, instance revisions and exact blocked local reviewer/selected member preflight; controlled prior Work qualification only; NO actual native supplier/model/account',mode,startedAt:new Date().toISOString(),executable,asarSHA256:sha(readFileSync(asar)),manifestSHA256:sha(readFileSync(manifest)),packageInputPath:receiptPath,packageInputSHA:sha(readFileSync(receiptPath)),physicalRoot:seedData,physicalDbIdentity:fixtureExecution.databaseIdentity,initialDbSHA:sha(readFileSync(dbFile)),steps:[],launches:[],exits:[],inputs:[],diagnostics:[]};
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
let nativeSequence=0;result.nativeOperations=[];
async function selectValue(spec,value){
 const info=()=>app.evaluate(expression(function(s){const el=[...document.querySelectorAll(s.selector)].find(e=>(e.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===s.label);if(!el)return null;return {value:el.value,disabled:el.matches(':disabled'),selected:el.options[el.selectedIndex]?.textContent,options:[...el.options].map(o=>({value:o.value,label:o.textContent,disabled:o.disabled}))};},spec));
 const before=await until(info,v=>v?.options?.some(o=>o.value===value&&!o.disabled),'actual native original option present');assert(!before.disabled);
 if(before.value===value)return {alreadySelected:true,before};const wanted=before.options.find(o=>o.value===value);assert(wanted);
 let loc;const limit=Date.now()+12000;while(Date.now()<limit){loc=await app.evaluate(expression(locate,spec));if(loc.clickable)break;if(loc.scroll?.delta){await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:loc.scroll.x,y:loc.scroll.y,deltaX:0,deltaY:loc.scroll.delta});}await pause(120);}
 assert(loc?.clickable,'actual native select control not visible');await assertOwned();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});
 const seq=++nativeSequence,req={kind:'select',sequence:seq,at:new Date().toISOString(),expiresAt:new Date(Date.now()+90000).toISOString(),pid:app.processId,executable,userData,HOME:seedHome,ownedStart,sourceTarget:ownedTarget,before,visiblePoint:loc,exactControlLabel:spec.label,desiredValue:value,desiredMenuLabel:wanted.label};
 const prefix='native-'+String(seq).padStart(2,'0');const readyPath=join(out,prefix+'-ready.json');writeFileSync(readyPath,JSON.stringify(req,null,2)+'\n',{mode:0o600});result.nativeOperations.push({state:'awaiting-native',request:req});save();console.log('NATIVE_READY '+JSON.stringify({seq,pid:req.pid,desiredMenuLabel:wanted.label,value}));
 let observed;const end=Date.now()+90000;do{if(existsSync(join(out,prefix+'-stop')))break;await assertOwned();observed=await info();if(observed?.value===value&&observed.selected===wanted.label)break;await pause(200);}while(Date.now()<end);
 const accepted=observed?.value===value&&observed.selected===wanted.label,receipt={...req,observedAfter:observed,actualValueCommitted:accepted,settledAt:new Date().toISOString()};writeFileSync(join(out,prefix+'-settled.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600});result.nativeOperations[result.nativeOperations.length-1]={state:accepted?'observed-pass':'observed-fail',receipt};save();assert(accepted,'assigned exact native menu option did not commit');return receipt;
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
async function input(spec,value){
  await click(spec);
  const active=await app.evaluate(expression(function(s){const el=document.activeElement;return !!el&&(el.tagName==='INPUT'||el.tagName==='TEXTAREA')&&el.matches(s.selector)&&(s.label===undefined||(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===s.label);},spec));
  assert(active,'actual input focus not acquired');
  // Chromium background text input: use native editor selectAll command
  // carried on a real CDP key event, then observe ACTUAL selection first.
  const selection=()=>app.evaluate('({len:document.activeElement.value.length,start:document.activeElement.selectionStart,end:document.activeElement.selectionEnd})');
  await assertOwned();await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',modifiers:4,key:'a',code:'KeyA',windowsVirtualKeyCode:65,nativeVirtualKeyCode:0,commands:['selectAll']});
  await assertOwned();await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',modifiers:4,key:'a',code:'KeyA',windowsVirtualKeyCode:65,nativeVirtualKeyCode:0});
  let selected=await selection();
  if(selected.start!==0||selected.end!==selected.len){
    // Pure page caret movement; do not write DOM selection/value.
    await assertOwned();await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Home',code:'Home',windowsVirtualKeyCode:36,commands:['moveToBeginningOfDocument']});
    await assertOwned();await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',modifiers:8,key:'End',code:'End',windowsVirtualKeyCode:35,commands:['moveToEndOfDocumentAndModifySelection']});
    await assertOwned();await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',modifiers:8,key:'End',code:'End',windowsVirtualKeyCode:35});
    selected=await selection();
  }
  assert.equal(selected.start,0,'actual text select start');assert.equal(selected.end,selected.len,'actual text select end');
  await assertOwned();result.inputs.push({instance,kind:'text',spec,value,target:ownedTarget.targetId});await app.cdp('Input.insertText',{text:value});
  const got=await app.evaluate(expression(locate,spec));assert.equal(got.value,value);
}

const quote=text=>"'"+String(text).replaceAll("'","''")+"'";
const accessible=(label,scope='')=>by(scope+' button[aria-label='+JSON.stringify(label)+']');
const tab=text=>by('button[role=tab]',text);
async function goProjectBots(id){
  await click(by('[data-testid=nav-home]'));const row='[data-testid=sidebar-project][data-project-id='+JSON.stringify(id)+']';
  await wait(by(row));await click(by(row+' [data-testid=sidebar-project-more]'));await click(by('[data-testid=sidebar-project-bots]'));await expectText('团队');
}
async function openWork(c){
  const row='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(c.scope.projectId)+']';
  await click(by('[data-testid=nav-home]'));await wait(by(row));const teamEntry=by(row+' [data-testid=sidebar-project-team]');await wait(teamEntry);await click(teamEntry);
  await wait(by('[data-testid=bot-group]'));await expectText(f.team.name);await click(by('.wy-bot-work-list button',c.title,{prefix:true}));await wait(by('h2',c.title));await click(tab('计划'));await expectText('当前计划');
}
const teamScope={projectId:base.P1.projectId,teamId:base.teamId},memberScope=id=>({...teamScope,instanceId:id});
const teamRead=()=>app.invoke('botTeams.team',teamScope);
const memberRead=id=>app.invoke('botTeams.member',memberScope(id));
const memberName=id=>base.team.members.find(m=>m.id===id).revision.config.name;
const memberButton=id=>accessible(memberName(id)+' · '+id,'.wy-bot-member-grid');
const openMember=async id=>{await goProjectBots(base.P1.projectId);await wait(by('[data-testid=project-bots]'));await click(tab('管理团队'));await wait(memberButton(id));await click(memberButton(id));await wait(by('.wy-bot-member-detail h2',memberName(id)));};
const templateRead=()=>app.invoke('botConfig.template',{templateId:base.templates.A});
const historyRead=id=>app.invoke('botTeams.memberHistory',memberScope(id));
const listP2=()=>app.invoke('botTeams.list',{projectId:base.P2.projectId});
const getPlans=c=>app.invoke('botPlans.current',{projectId:c.scope.projectId,teamId:c.scope.teamId,workId:c.workId});
const listLaunch=c=>app.invoke('botWorks.launchHistory',c.scope);
const workList=scope=>app.invoke('botWorks.list',scope);
const teamMemory=scope=>app.invoke('botMemory.list',{...scope,includeStopped:true});
const memberCore=m=>({id:m.id,templateId:m.templateId,sourceVersion:m.sourceVersion,sourceSlotId:m.sourceSlotId,state:m.state,revision:m.revision});
const teamCore=t=>({id:t.id,projectId:t.projectId,groupId:t.groupId,name:t.name,state:t.state,configRevision:t.configRevision,leadInstanceId:t.leadInstanceId,executionDigest:t.executionDigest,ruleRevision:t.ruleRevision,members:t.members.map(memberCore)});
const countQueries={workRuns:'SELECT count(*) n FROM bot_work_runs',allAgentTasks:'SELECT count(*) n FROM agent_tasks',allCapabilityRuns:'SELECT count(*) n FROM capability_runs',activeNative:'SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL',openAgentTurns:"SELECT count(*) n FROM agent_turns WHERE status IN ('accepted','dispatching','dispatched','running','started')",attempts:'SELECT count(*) n FROM bot_execution_attempts',delegations:'SELECT count(*) n FROM agent_delegations',secrets:'SELECT count(*) n FROM app_secrets',prepRows:'SELECT count(*) n FROM bot_launch_preparations',allWorks:'SELECT count(*) n FROM bot_works',teams:'SELECT count(*) n FROM bot_teams',instances:'SELECT count(*) n FROM bot_instances'};
const counts=()=>Object.fromEntries(Object.entries(countQueries).map(([k,q])=>[k,sql(q)[0].n]));
function expectNoExecution(expected={}){
 const c=counts(),ref={...f.counts,...expected};
 assert.deepEqual(c,ref);assert.equal(c.activeNative,0);assert.equal(c.openAgentTurns,0);assert.equal(c.attempts,0);assert.equal(c.delegations,0);assert.equal(c.secrets,0);assert.equal(c.workRuns,1);return c;
}
const oldCase=base.cases.find(c=>c.label==='OLD');
async function oldFrozen(){
 const got=sql('SELECT * FROM bot_team_execution_snapshots WHERE id='+quote(base.old.snapshot.id))[0];assert.deepEqual(got,base.old.snapshot,'original frozen execution snapshot must remain byte-exact');
 const h=await listLaunch(oldCase);assert.equal(h.length,1);const actual=h[0],prior=base.old.receipt;
 for(const k of ['prepareId','clientRequestId','intentDigest','receipt','state','checks','settlementChecks','expectedConfigDigest','requirementRevisionId','plan'])assert.deepEqual(actual[k],prior[k],'original terminal field '+k);
 assert.equal(actual.run.id,prior.run.id);assert.equal(actual.run.snapshotId,prior.run.snapshotId);
 const plan=await getPlans(oldCase);assert.equal(plan.sealed.id,base.old.plan.sealed.id);assert.equal(plan.sealed.digest,base.old.plan.sealed.digest);
 const snap=JSON.parse(got.snapshot_json),author=snap.team.allMemberBindings.find(m=>m.id===base.memberIds.A);
 assert.equal(author.revisionId,base.team.members.find(m=>m.id===base.memberIds.A).revision.id);
 assert.deepEqual(author.review,{kind:'required',reviewerInstanceId:base.memberIds.B});
 return {snapshotId:got.id,digest:got.digest,snapshotSHA:sha(Buffer.from(got.snapshot_json)),receipt:actual.receipt,run:actual.run,plan:{id:plan.sealed.id,digest:plan.sealed.digest}};
}
async function sourceMemoryUnchanged(){
 const checked=[];
 for(const item of base.memoryObjects){
  const actual=await teamMemory(item.scope);assert.equal(actual.length,1);assert.deepEqual(actual[0],item.value);
  for(const o of item.objects){
   const memoryRoot=join(userData,'bot-memory-content','objects');const found=readdirSync(memoryRoot).map(d=>join(memoryRoot,d,o.id)).filter(p=>existsSync(p));
   assert.equal(found.length,1,'original owned memory content object exists');const bytes=readFileSync(found[0]);assert.equal(bytes.length,o.bytes);assert.equal(sha(bytes),o.digest);
   checked.push({owner:item.scope.owner,memoryId:item.value.id,revisionId:item.value.revision.id,objectId:o.id,sha:o.digest,bytes:o.bytes});
  }
 }
 return checked;
}
const getCard=()=>app.evaluate(expression(function(){const el=[...document.querySelectorAll('.wy-bot-card')].find(p=>p.querySelector('h3')?.textContent==='启动前核验');if(!el)return null;return {text:el.innerText,ids:[...el.querySelectorAll('small[title]')].map(e=>e.title),buttons:[...el.querySelectorAll('button')].map(b=>({text:b.innerText.trim(),disabled:b.disabled})),selects:[...el.querySelectorAll('label select')].map(s=>({label:s.closest('label')?.querySelector(':scope > span')?.textContent?.trim(),value:s.value,options:[...s.options].map(o=>({value:o.value,label:o.textContent,disabled:o.disabled}))}))};}));
async function assertNoOldLaunchButtons(){
 const card=await until(getCard,v=>!!v&&v.ids.includes(base.old.receipt.receipt.id),'original frozen receipt projected');assert(card.text.includes('原终结回执 '+base.old.receipt.receipt.id.slice(0,12)));assert(!card.buttons.some(b=>['确认启动','撤回准备','运行启动预检','按原拒绝收据重新预检'].includes(b.text)));
 return card;
}
const typeCheckbox=()=>by('.wy-bot-editor .wy-bot-check-grid label',base.typeName);
const typeSelected=()=>app.evaluate(expression(function(name){const e=[...document.querySelectorAll('.wy-bot-editor .wy-bot-check-grid label')].find(v=>v.textContent.trim()===name);return e?.querySelector('input[type=checkbox]')?.checked??null;},base.typeName));
const newCopyName='本轮 P2 新独立复制团队';
const chooseCopy=async()=>{
 const source=await teamRead(),before=teamCore(source),originalWorks=await workList(teamScope);assert.deepEqual(before,teamCore(base.team));
 assert.equal(source.members.length,4);assert.equal(source.leadInstanceId,base.memberIds.L);assert.deepEqual(source.members.find(m=>m.id===base.memberIds.A).revision.review,{kind:'required',reviewerInstanceId:base.memberIds.B});assert.deepEqual(await listP2(),[]);const previousMem=await sourceMemoryUnchanged(),previousOld=await oldFrozen();
 await goProjectBots(base.P2.projectId);await expectText('创建项目数字员工团队');
 await selectValue(field('来源','select'),'copy:'+source.id);await wait(by('[data-testid=bot-copy-team]'));
 const copyUI=()=>app.evaluate(expression(function(){const el=document.querySelector('[data-testid=bot-copy-team]');if(!el)return null;return {text:el.innerText,rows:[...el.querySelectorAll('.wy-bot-select-row')].map(row=>({id:row.querySelector('small[title]')?.title,name:row.querySelector('strong')?.textContent,selected:row.querySelector('input[type=checkbox]')?.checked,lead:row.querySelector('input[type=radio]')?.checked}))};}));
 const preview=await copyUI();assert.deepEqual(preview.rows.map(r=>r.id).sort(),source.members.map(m=>m.id).sort());assert(preview.rows.every(r=>r.selected));assert.equal(preview.rows.find(r=>r.lead).id,base.memberIds.L);
 await click(by('[data-testid=bot-copy-team] input[aria-label='+JSON.stringify('复制成员 '+memberName(base.memberIds.A2)+' '+base.memberIds.A2)+']'));
 const selected=await until(copyUI,v=>v?.rows.filter(r=>r.selected).length===3,'actual concrete source selection three');assert.deepEqual(selected.rows.filter(r=>r.selected).map(r=>r.id).sort(),[base.memberIds.L,base.memberIds.A,base.memberIds.B].sort());assert.equal(selected.rows.find(r=>r.lead).id,base.memberIds.L);
 await input(field('项目团队名称','input','[data-testid=bot-copy-team]'),newCopyName);assert.deepEqual(await listP2(),[],'draft preview does not create target team');assert.deepEqual(teamCore(await teamRead()),before);await shot('B010-exact-copy-preview');
 await click(button('确认复制到本项目','[data-testid=bot-copy-team]'));const to=(await until(listP2,t=>t.length===1&&t[0].name===newCopyName,'actual target team created'))[0];
 await wait(by('[data-testid=project-bots]'));await expectText(newCopyName);
 assert.notEqual(to.projectId,source.projectId);assert.equal(to.projectId,base.P2.projectId);assert.notEqual(to.id,source.id);assert.notEqual(to.groupId,source.groupId);assert.equal(to.members.length,3);assert(to.members.every(m=>m.revision.review.kind==='none'&&!source.members.some(s=>s.id===m.id)));
 const desired=[base.memberIds.L,base.memberIds.A,base.memberIds.B].map(id=>source.members.find(m=>m.id===id));
 const matched=desired.map(s=>{let d=to.members.filter(m=>m.templateId===s.templateId);assert.equal(d.length,1);d=d[0];assert.deepEqual(d.revision.config,s.revision.config);assert.equal(d.revision.sourceTemplateRevisionId,s.revision.sourceTemplateRevisionId);assert.equal(d.revision.number,1);return {sourceId:s.id,targetId:d.id,templateId:s.templateId,sourceRevision:s.revision.id,targetRevision:d.revision.id,sourceSOP:s.revision.config.sop};});
 assert.equal(to.leadInstanceId,matched.find(m=>m.sourceId===base.memberIds.L).targetId);
 assert.notEqual(to.ruleRevision.id,source.ruleRevision.id);assert.deepEqual(to.ruleRevision.rules.roleDefaults??[],[]);assert.equal(to.ruleRevision.rules.rules.length,0);
 const targetScope={projectId:to.projectId,teamId:to.id};assert.deepEqual(await workList(targetScope),[]);assert.deepEqual(await teamMemory({...targetScope,owner:{kind:'team'}}),[]);
 for(const member of to.members)assert.deepEqual(await teamMemory({...targetScope,owner:{kind:'private',instanceId:member.id}}),[]);
 assert.equal(sql('SELECT count(*) n FROM agent_tasks WHERE project_id='+quote(to.projectId))[0].n,0);
 assert.deepEqual(teamCore(await teamRead()),before);assert.deepEqual(await workList(teamScope),originalWorks);assert.deepEqual(await sourceMemoryUnchanged(),previousMem);assert.deepEqual(await oldFrozen(),previousOld);
 assert.deepEqual(expectNoExecution({teams:f.counts.teams+1,instances:f.counts.instances+3}),{...f.counts,teams:2,instances:7});
 result.target={id:to.id,groupId:to.groupId,projectId:to.projectId,memberIds:to.members.map(m=>m.id)};await shot('B010-target-copied-independent');
 return {source:before,target:teamCore(to),exactPreview:selected,matched,sourceMemory:previousMem,oldFrozen:previousOld,counts:counts()};
};
async function actualIndependentEdit(){
 const source=await teamRead(),a=source.members.find(m=>m.id===base.memberIds.A),a2=source.members.find(m=>m.id===base.memberIds.A2),taskType=base.typeId;assert.equal(a.templateId,a2.templateId);assert.deepEqual(a.revision.review,{kind:'required',reviewerInstanceId:base.memberIds.B});
 const authorTemplate=await templateRead(),originalA2=memberCore(await memberRead(a2.id)),beforeHistory=await historyRead(a.id),beforeOld=await oldFrozen();
 await goProjectBots(base.P1.projectId);await wait(by('[data-testid=project-bots]'));await click(tab('工作规则'));await expectText('角色默认候选');
 const defaultRole=await app.evaluate(expression(function(){const e=[...document.querySelectorAll('.wy-bot-rules label select')].find(s=>s.closest('label')?.querySelector(':scope > span')?.textContent==='默认候选 author');return e?{value:e.value,opts:[...e.options].map(o=>({value:o.value,label:o.textContent}))}:null;}));
 assert(defaultRole&&defaultRole.value===a.id&&defaultRole.opts.some(o=>o.value===a2.id));await shot('B016-original-default-A');
 await click(tab('管理团队'));await click(memberButton(a.id));await wait(by('.wy-bot-member-detail h2',memberName(a.id)));await click(tab('基本信息'));
 await wait(typeCheckbox());assert.equal(await typeSelected(),false);await click(typeCheckbox());assert.equal(await typeSelected(),true);
 await click(tab('工作规范'));await input(field('SOP.md · 工作步骤与协作规范','textarea','.wy-bot-editor'),base.newSOP);
 const beforeReview=await app.evaluate(expression(function(){return document.querySelector('select[aria-label="独立复核关系"]')?.value;}));assert.equal(beforeReview,base.memberIds.B);
 await click(tab('模型与 Skills'));await input(field('目标模型','input','.wy-bot-editor'),base.newModel);
 await click(button('保存版本','.wy-bot-editor'));
 const edited=await until(()=>memberRead(a.id),m=>m?.revision.number===a.revision.number+1&&m.revision.config.sop===base.newSOP&&m.revision.config.model.model===base.newModel,'actual local A revision saved');
 assert.notEqual(edited.revision.id,a.revision.id);assert.equal(edited.revision.sourceTemplateRevisionId,a.revision.sourceTemplateRevisionId);assert.deepEqual(edited.revision.config.workTypeIds,[taskType]);assert.equal(edited.revision.config.model.profileId,a.revision.config.model.profileId);
 assert.deepEqual(edited.revision.config,{...a.revision.config,sop:base.newSOP,model:{...a.revision.config.model,model:base.newModel},workTypeIds:[taskType]});assert.deepEqual(edited.revision.review,a.revision.review);
 assert.deepEqual(await templateRead(),authorTemplate);assert.deepEqual(memberCore(await memberRead(a2.id)),originalA2);
 const history=await historyRead(a.id);assert.equal(history.length,beforeHistory.length+1);assert.deepEqual(history.slice(1),beforeHistory);assert.equal(history[0].id,edited.revision.id);
 const updated=await teamRead();assert.deepEqual(updated.ruleRevision,source.ruleRevision);assert.equal(updated.configRevision,source.configRevision+1);assert.notEqual(updated.executionDigest,source.executionDigest);assert.deepEqual(await oldFrozen(),beforeOld);
 await shot('B016-actual-A-new-version');
 await click(memberButton(a2.id));await click(tab('工作规范'));const a2sop=await app.evaluate(expression(locate,field('SOP.md · 工作步骤与协作规范','textarea','.wy-bot-editor')));
 assert.equal(a2sop.value,a2.revision.config.sop);await shot('B016-A2-separate-original-version');
 await click(tab('工作规则'));await expectText('角色默认候选');const d=await app.evaluate(expression(function(){const e=[...document.querySelectorAll('.wy-bot-rules label select')].find(s=>s.closest('label')?.querySelector(':scope > span')?.textContent==='默认候选 author');return e?{value:e.value,opts:[...e.options].map(o=>({value:o.value,label:o.textContent}))}:null;}));assert.deepEqual(d,defaultRole);
 result.actualEditedA={instanceId:a.id,beforeRevisionId:a.revision.id,newRevisionId:edited.revision.id,sop:base.newSOP,model:base.newModel,workTypeId:base.typeId};
 return {old:memberCore(a),edited:memberCore(edited),A2:originalA2,template:authorTemplate,history,defaultRole:d,oldFrozen:await oldFrozen(),counts:counts()};
}
async function reopenedCopiedTarget(){
 const corrected=JSON.parse(readFileSync(join(root,'B010-corrected-readback.json'),'utf8'));
 assert.equal(corrected.sameDbInode.inode,fixtureExecution.databaseIdentity.inode);
 const target=(await listP2())[0];assert.equal(target.id,corrected.actualTargetTeam.id);assert.equal(target.groupId,corrected.actualTargetTeam.group_id);assert.equal(target.members.length,3);
 await goProjectBots(base.P2.projectId);await wait(by('[data-testid=project-bots]'));await expectText(newCopyName);await click(tab('管理团队'));
 const orig=corrected.matched.find(x=>x.label==='A'),oldSource=base.team.members.find(m=>m.id===base.memberIds.A),actual=target.members.find(m=>m.id===orig.targetInstance);
 assert(actual);assert.equal(actual.revision.id,orig.targetRevision);assert.deepEqual(actual.revision.config,oldSource.revision.config);assert.equal(actual.revision.review.kind,'none');
 await click(accessible(actual.revision.config.name+' · '+actual.id,'.wy-bot-member-grid'));await click(tab('工作规范'));const actualSOP=await app.evaluate(expression(locate,field('SOP.md · 工作步骤与协作规范','textarea','.wy-bot-editor')));
 assert.equal(actualSOP.value,oldSource.revision.config.sop);assert.notEqual(actualSOP.value,base.newSOP);
 const targetScope={projectId:target.projectId,teamId:target.id};assert.deepEqual(await workList(targetScope),[]);
 assert.deepEqual(await teamMemory({...targetScope,owner:{kind:'team'}}),[]);for(const m of target.members)assert.deepEqual(await teamMemory({...targetScope,owner:{kind:'private',instanceId:m.id}}),[]);
 assert.equal(sql('SELECT count(*) n FROM tasks t JOIN agent_tasks a ON a.task_id=t.id WHERE t.project_id='+quote(target.projectId))[0].n,0);
 assert.equal(sql('SELECT count(*) n FROM tasks WHERE project_id='+quote(target.projectId))[0].n,0);
 assert.deepEqual(target.ruleRevision.rules.roleDefaults??[],[]);assert.equal(target.ruleRevision.rules.rules.length,0);
 await shot('B010-reopened-real-target-original-copied-SOP');
 return {actualTarget:teamCore(target),originalSourceRevision:oldSource.revision.id,targetStoredSOP:actualSOP.value,correctedReadbackSHA:sha(readFileSync(join(root,'B010-corrected-readback.json'))),noNewAction:true,counts:counts()};
}
async function selectedRoleState(role){
 const card=await until(getCard,v=>!!v&&v.selects?.some(s=>s.label==='本次成员 '+role),'actual role candidate selector');
 const value=card.selects.find(s=>s.label==='本次成员 '+role);assert(value);return value;
}
async function doPreflight(c,expectReason,previous=null,expectedExplicit=c.selectedRoles,{verifyPlan=false,reviewUnavailable=false}={}){
 const h=await listLaunch(c);assert.equal(h.length,previous?previous.length:0);if(previous)for(let i=0;i<previous.length;i++)assert.deepEqual(h[i],previous[i]);
 await click(button(previous?'按原拒绝收据重新预检':'运行启动预检','.wy-bot-card'));
 const after=await until(()=>listLaunch(c),r=>r.length===(previous?.length??0)+1&&r[0].state==='rejected','actual preflight terminal no-Run');
 const actual=after[0];assert.equal(actual.receipt.reason,expectReason);assert.equal(actual.run,null);assert.equal(actual.receipt.workRunId,null);
 assert(!after.some(r=>r.state==='accepted'||r.run));if(previous){assert.notEqual(actual.clientRequestId,previous[0].clientRequestId);assert.deepEqual(after.slice(1),previous);}
 const row=sql('SELECT * FROM bot_launch_preparations WHERE work_id='+quote(c.workId)+' AND client_request_id='+quote(actual.clientRequestId))[0];
 assert(row&&row.id===actual.prepareId&&row.receipt_id===actual.receipt.id);const input=JSON.parse(row.input_json);assert.deepEqual(input.selectedRoles,expectedExplicit);assert.equal(input.previousRejectedReceiptId,previous?.[0]?.receipt?.id??null);
 assert.equal(input.plan.id,c.plan.id);assert.equal(input.plan.digest,c.plan.digest);
 const checks=actual.settlementChecks??actual.checks;assert(checks.some(k=>k.state==='blocked'));
 if(verifyPlan){
  assert.equal(checks.find(k=>k.key==='goal-and-plan')?.state,'verified','exact current legitimate owner plan must pass host structure; Native remains blocked');
  assert.equal(checks.find(k=>k.key==='profile-and-model')?.state,'blocked');
  assert(row.candidate_json);const candidate=JSON.parse(row.candidate_json),m=candidate.team.allMemberBindings.find(x=>x.id===c.ownerId);assert.equal(m.revisionId,c.ownerRevisionId);
  assert.deepEqual(candidate.selectedRoles,expectedExplicit);assert.equal(candidate.plan.id,c.plan.id);
 }
 if(reviewUnavailable){
  assert(checks.some(x=>String(x.actual).includes('独立复核关系不可用')),'real exact disabled/archived required reviewer diagnostic');
  assert.equal(row.candidate_json,null);
 }
 const card=await until(getCard,v=>!!v&&v.ids.includes(actual.receipt.id),'actual exact current rejection rendered');assert(card.text.includes('原终结回执 '+actual.receipt.id.slice(0,12)));assert(!card.buttons.some(x=>x.text==='确认启动'));
 assert.equal(sql('SELECT count(*) n FROM bot_work_runs WHERE work_id='+quote(c.workId))[0].n,0);return {actual,h:after,row,input,shown:card,checks};
}
async function checkCandidate(c,explicit){
 await openWork(c);const plan=await getPlans(c);assert.equal(plan.candidate.id,c.plan.id);assert.equal(plan.candidate.digest,c.plan.digest);assert.equal(plan.candidate.document.entries[0].ownerInstanceId,c.ownerId);assert.equal(plan.candidate.document.entries[0].selection?.kind,explicit?'explicit':undefined);
 const before=await selectedRoleState('author');assert(before.options.some(o=>o.value===base.memberIds.A)&&before.options.some(o=>o.value===base.memberIds.A2));assert.equal(before.value,'');
 if(explicit)await selectValue(field('本次成员 author','select','.wy-bot-card'),base.memberIds.A2);
 const shown=await selectedRoleState('author');assert.equal(shown.value,explicit?base.memberIds.A2:'');await shot('B016-candidate-'+c.label+'-before');
 const r=await doPreflight(c,'preflight-blocked',null,c.selectedRoles,{verifyPlan:true});await shot('B016-candidate-'+c.label+'-actual-structural-and-native-block');return {planId:c.plan.id,ownerId:c.ownerId,ownerRevisionId:c.ownerRevisionId,candidateSelector:shown,preflight:r,oldFrozen:await oldFrozen(),counts:counts()};
}
function readNativeOperator(path){
 if(!existsSync(path))return null;try{return JSON.parse(readFileSync(path,'utf8'));}catch{return null;}
}
async function archiveNative(action,previous){
 assert(['cancel','confirm'].includes(action));const spec=button('归档成员','.wy-bot-member-detail');
 await wait(spec);let loc;const limit=Date.now()+12000;while(Date.now()<limit){loc=await app.evaluate(expression(locate,spec));if(loc.clickable)break;if(loc.scroll?.delta){await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:loc.scroll.x,y:loc.scroll.y,deltaX:0,deltaY:loc.scroll.delta});}await pause(120);}assert(loc?.clickable,'actual archive member control must be laid out and clickable');await assertOwned();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});
 const seq=++nativeSequence,prefix='native-'+String(seq).padStart(2,'0'),req={kind:'archive-confirm',sequence:seq,action,at:new Date().toISOString(),expiresAt:new Date(Date.now()+90000).toISOString(),pid:app.processId,executable,userData,HOME:seedHome,ownedStart,sourceTarget:ownedTarget,exactControlLabel:'归档成员',expectedMessage:'归档此成员？保留其原始版本、记忆及正在工作记录。',memberId:base.memberIds.B,memberDisplayName:memberName(base.memberIds.B),previousTeamRevision:previous.configRevision,visiblePoint:loc};
 writeFileSync(join(out,prefix+'-ready.json'),JSON.stringify(req,null,2)+'\n',{mode:0o600});result.nativeOperations.push({state:'awaiting-native',request:req});save();console.log('NATIVE_READY '+JSON.stringify({seq,pid:req.pid,kind:'archive-confirm',action,expectedMessage:req.expectedMessage}));
 const end=Date.now()+90000;let operator;
 while(Date.now()<end){if(existsSync(join(out,prefix+'-stop')))break;operator=readNativeOperator(join(out,prefix+'-operator.json'));if(operator)break;await pause(200);}
 // An operator receipt is not a business assertion. Actual persisted row and
 // native owner are checked independently after the visible dialog closed.
 assert(operator,'actual native archive confirmation/cancel operator receipt missing');
 assert.equal(operator.pid,req.pid);assert.equal(operator.sequence,seq);assert.equal(operator.action,action);assert(operator.observedMessage.includes(req.expectedMessage));assert(operator.observedExactTarget===true);
 await assertOwned();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});const actual=action==='cancel'?await teamRead():await until(teamRead,t=>t.members.find(m=>m.id===base.memberIds.B)?.state==='archived','actual archive state');
 assert.equal(actual.configRevision,previous.configRevision+(action==='confirm'?1:0));if(action==='cancel')assert.deepEqual(teamCore(actual),teamCore(previous));
 else assert.equal(actual.members.find(m=>m.id===base.memberIds.B).state,'archived');
 const receipt={...req,actualOperator:operator,actualTeamRevision:actual.configRevision,actualState:actual.members.find(m=>m.id===base.memberIds.B).state};writeFileSync(join(out,prefix+'-settled.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600});result.nativeOperations[result.nativeOperations.length-1]={state:'observed-pass',receipt};save();return actual;
}
async function checkSpecificReviewer(c){
 await openMember(base.memberIds.B);const before=await teamRead(),bBefore=memberCore(before.members.find(m=>m.id===base.memberIds.B)),aBefore=memberCore(before.members.find(m=>m.id===base.memberIds.A));assert.equal(bBefore.state,'active');assert.deepEqual(aBefore.revision.review,{kind:'required',reviewerInstanceId:bBefore.id});
 const old=await oldFrozen(),memory=await sourceMemoryUnchanged(),bHistory=await historyRead(bBefore.id);
 await click(button('停用','.wy-bot-member-detail'));let disabled=await until(teamRead,t=>t.members.find(m=>m.id===bBefore.id)?.state==='disabled','actual B disabled');
 assert.equal(disabled.configRevision,before.configRevision+1);assert.deepEqual(memberCore(disabled.members.find(m=>m.id===aBefore.id)),aBefore);assert(disabled.blockingDiagnostics.some(d=>d.includes(aBefore.id)&&d.includes('独立复核配置不可用')));assert.deepEqual(disabled.ruleRevision,before.ruleRevision);assert.deepEqual(await oldFrozen(),old);
 await shot('B013-actual-specific-B-disabled');
 await click(tab('工作规则'));await expectText('独立复核配置不可用');await shot('B013-present-config-diagnostic');
 await openWork(c);const check=await doPreflight(c,'configuration-unavailable',null,[],{reviewUnavailable:true});await shot('B013-B-disabled-real-preflight');
 result.reviewerStages={disabled:{teamRevision:disabled.configRevision,receipt:check.actual.receipt,checks:check.checks},oldFrozen:old};save();
 // Original accepted history only; no live activity can be claimed from this.
 await openWork(oldCase);const oldUI=await assertNoOldLaunchButtons();await shot('B013-old-original-accepted-while-disabled');assert.deepEqual(await oldFrozen(),old);
 await openMember(bBefore.id);await click(button('启用','.wy-bot-member-detail'));const restored=await until(teamRead,t=>t.members.find(m=>m.id===bBefore.id)?.state==='active','actual same B reenabled');
 assert.equal(restored.configRevision,disabled.configRevision+1);assert.deepEqual(restored.blockingDiagnostics,[]);assert.equal(restored.executionDigest,before.executionDigest);assert.deepEqual(memberCore(restored.members.find(m=>m.id===aBefore.id)),aBefore);await shot('B013-actual-same-B-reenabled');
 await openWork(c);const recheck=await doPreflight(c,'preflight-blocked',check.h,[],{verifyPlan:true});await shot('B013-B-restored-structural-pass-real-native-block');result.reviewerStages.restored={teamRevision:restored.configRevision,receipt:recheck.actual.receipt,checks:recheck.checks};save();
 await openMember(bBefore.id);const cancelled=await archiveNative('cancel',restored);assert.deepEqual(await historyRead(bBefore.id),bHistory);await shot('B013-real-archive-cancel');
 const archived=await archiveNative('confirm',cancelled);assert.deepEqual(memberCore(archived.members.find(m=>m.id===aBefore.id)),aBefore);assert(archived.blockingDiagnostics.some(d=>d.includes(aBefore.id)&&d.includes('独立复核配置不可用')));
 assert.deepEqual(await historyRead(bBefore.id),bHistory);assert.deepEqual(await sourceMemoryUnchanged(),memory);
 // There is no hard deletion UI; current concrete referenced member and its
 // persisted history must be retained. Prior exact I FK hard-delete negative
 // remains cited separately; no manual DELETE on this live E fixture.
 assert(sql('SELECT id,state,current_revision_id FROM bot_instances WHERE id='+quote(bBefore.id))[0].state==='archived');
 const foreignKeys=sql('PRAGMA foreign_key_list(bot_instance_revisions)');assert(foreignKeys.some(k=>k.table==='bot_instances'&&k.from==='instance_id'&&k.on_delete==='NO ACTION'));
 const hardDelete=await app.evaluate(expression(function(){return [...document.querySelectorAll('.wy-bot-member-detail button')].map(b=>b.innerText.trim()).filter(s=>/删除成员|永久删除|硬删除/.test(s));}));assert.deepEqual(hardDelete,[]);await shot('B013-real-archive-retained-with-no-delete-action');
 await openWork(c);const denied=await doPreflight(c,'configuration-unavailable',recheck.h,[],{reviewUnavailable:true});await shot('B013-archived-B-real-future-preflight-denied');
 await openWork(oldCase);const oldAfter=await assertNoOldLaunchButtons();assert.deepEqual(await oldFrozen(),old);await shot('B013-old-original-retained-after-archive');
 result.reviewerStages.archived={teamRevision:archived.configRevision,receipt:denied.actual.receipt,checks:denied.checks};save();
 return {before:teamCore(before),disabled:teamCore(disabled),restored:teamCore(restored),archived:teamCore(archived),beforeReceipt:old,oldUI,oldAfter,disabledPreflight:check,restoredPreflight:recheck,archivePreflight:denied,memory,foreignKeys,hardDelete,counts:counts()};
}
try{
 await boot('actual '+mode,seedData,seedHome);expectNoExecution();const f0=await oldFrozen();result.preflightBaseline={counts:counts(),oldFrozen:f0,fixturePhase:f.phase};
 if(mode==='first'){
  const copied=await record('B010-E-copy','Actual project P2 independently copies exact selected three from concrete P1 four; P1 source frozen unchanged, no memory/work/reviewer/rules inheritance',chooseCopy);
  // Actual mutation gate permits independent A edit only when no unresolved
  // native selection or open menu was left by previous step.
  if(result.nativeOperations.every(x=>x.state==='observed-pass'))await record('B016-E-edit-A','Actual A edits type/SOP/target model references and saves independent revision; original template, A2 and default remain',actualIndependentEdit);
  else result.steps.push({id:'B016-E-edit-A',state:'blocked-unresolved-native-dialog',reason:'Previous exact actual native selection outcome not verified; no new input.'});
 }else{
  const cases=Object.fromEntries(f.cases.map(c=>[c.label,c]));
  await record('B010-E-readback-only','Actual same physical App reopen read-only copied source after original driver diagnostic query failure; no new copy',reopenedCopiedTarget);
  await record('B016-E-default-A','Actual implicit selection stays concrete default A on its new real revision; exact structural preflight, actual Native blocked',()=>checkCandidate(cases.D1,false));
  await record('B016-E-explicit-A2','Actual native select concrete independent A2; exact persisted selection and structural preflight, actual Native blocked',()=>checkCandidate(cases.E1,true));
  if(result.nativeOperations.every(x=>x.state==='observed-pass'))await record('B013-E-specific-reviewer','Actual disable/restore and original native archive cancel/confirm; exact new no-Run preflight and frozen original unchanged',()=>checkSpecificReviewer(cases.R1));
  else result.steps.push({id:'B013-E-specific-reviewer',state:'blocked-unresolved-native-dialog',reason:'Previous actual native selection result unknown; no new input'});
 }
 result.finalCounts=counts();for(const k of ['workRuns','allAgentTasks','allCapabilityRuns','activeNative','openAgentTurns','attempts','delegations','secrets','allWorks'])assert.equal(result.finalCounts[k],f.counts[k],'no new actual execution '+k);if(result.steps.every(v=>v.state==='observed-pass')){if(mode==='first')expectNoExecution({teams:f.counts.teams+1,instances:f.counts.instances+3});else expectNoExecution({prepRows:f.counts.prepRows+5});}result.finalFrozen=await oldFrozen();result.finalOwnMemory=await sourceMemoryUnchanged();save();
}finally{
 if(app)await quit('normal-'+mode);
 const s=statSync(dbFile,{bigint:true});result.finalDbIdentity={device:String(s.dev),inode:String(s.ino)};result.samePhysicalDB=JSON.stringify(result.finalDbIdentity)===JSON.stringify(fixtureExecution.databaseIdentity);assert(result.samePhysicalDB);result.finalDbSHA=sha(readFileSync(dbFile));result.finishedAt=new Date().toISOString();save();
}
