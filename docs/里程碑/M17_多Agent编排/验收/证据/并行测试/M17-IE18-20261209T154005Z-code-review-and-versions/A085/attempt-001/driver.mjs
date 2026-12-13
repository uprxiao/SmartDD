import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {dirname,join} from 'node:path';
import {existsSync,lstatSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {expression,locate,stableHoverPoint,assertFinalStablePoint} from './geometry.mjs';

const root=realpathSync(dirname(process.argv[1]));
assert.equal(root,'/private/tmp/willyou-a085-package-preview.w6X9bfQs');
assert.equal(lstatSync(root).mode&0o077,0);
const mode=process.argv[2];
assert(['--preflight','--execute'].includes(mode));
assert.equal(process.env.WY_A085_RUN,'isolated-only');
assert.equal(process.env.HOME,join(root,'home'));
assert.equal(process.env.TMPDIR,join(root,'tmp'));
assert(Object.keys(process.env).every(k=>['PATH','HOME','TMPDIR','LANG','TZ','LC_ALL','__CF_USER_TEXT_ENCODING','WY_A085_RUN'].includes(k)));
const evidence=join(root,'evidence'),source=join(root,'source');
const seed=JSON.parse(readFileSync(join(evidence,'app-seed-before.json'),'utf8'));
const userData=realpathSync(join(root,'userData')),home=realpathSync(join(root,'home')),cliHome=realpathSync(join(root,'cli-home'));
const db=realpathSync(join(userData,'smartdd.db')),stat=lstatSync(db,{bigint:true});
const shaFile=(path)=>createHash('sha256').update(readFileSync(path)).digest('hex');
const shaText=(text)=>createHash('sha256').update(text).digest('hex');
assert.equal(seed.userData,userData);
assert.equal(seed.db,db);
assert.equal(seed.dbSHA256,shaFile(db));
function physicalFile(version){
 assert.equal(realpathSync(version.path),version.path);
 assert(version.path.startsWith(join(userData,'bot-work-content','objects')+'/'));
 const file=lstatSync(version.path,{bigint:true});
 assert(file.isFile()&&!file.isSymbolicLink()&&file.nlink===1n);
 const actual={versionId:version.ref.versionId,sha256:shaFile(version.path),bytes:Number(file.size),device:String(file.dev),inode:String(file.ino)};
 assert.deepEqual(actual,{versionId:version.ref.versionId,sha256:version.ref.digest,bytes:version.bytes,device:version.device,inode:version.inode});
 return actual;
}
const exactFiles=[...seed.copied,seed.independent];
assert.equal(new Set(exactFiles.map(v=>physicalFile(v).inode)).size,3);
assert.equal(seed.copied.length,2);
const [v1,v2]=seed.copied,independent=seed.independent;
assert.deepEqual(seed.copied.map(v=>v.ref.ordinal),[1,2]);
assert.equal(v1.ref.artifactId,v2.ref.artifactId);
assert.notEqual(v1.ref.versionId,v2.ref.versionId);
const approvedRoot='/private/tmp/willyou-a005-artifact-preview-1NEgm0Nh';
const verification=JSON.parse(readFileSync(join(approvedRoot,'package-verification.json'),'utf8'));
const packageRoot=realpathSync(join(approvedRoot,'package/mac-arm64/WillYou.app'));
const exe=realpathSync(join(packageRoot,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(packageRoot,'Contents/Resources/app.asar'));
const helper=realpathSync(join(packageRoot,'Contents/Resources/native/willyou-process-identity'));
assert.equal(verification.asarSha256,'d58a5988236892017a46542821d74cb1ad28de5b96a04d536c9f4ff1c0205d9a');
assert.equal(verification.asarSha256,shaFile(asar));
assert.equal(verification.appPath,packageRoot);
assert(verification.changedNative.length===0);
for(const state of ['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'])assert.equal(verification.nativeSmoke[state],'passed');
for(const [path,hash] of Object.entries(verification.native))assert.equal(shaFile(join(packageRoot,'Contents/Resources',path)),hash);
const approvedScope={root,mode,caseId:'M17-A085',sha:verification.asarSha256,seedDbSha256:seed.dbSHA256,physicalFiles:exactFiles.map(physicalFile)};
if(mode==='--preflight'){console.log(JSON.stringify(approvedScope,null,2));process.exit(0);}
assert.equal(verification.executableSha256,shaFile(exe));
assert.equal(verification.native['native/willyou-process-identity'],shaFile(helper));
const url=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const {openElectron,pause}=await import(pathToFileURL(join(source,'scripts/lib/electron-harness.mjs')).href);
const resultPath=join(evidence,'actual-app.json');
assert(!existsSync(resultPath));
const result={scope:'controlled-content fixture with actual packaged App, background CDP renderer chrome',caseId:'M17-A085',commit:verification.commit,
  asarSha256:verification.asarSha256,binarySha256:verification.executableSha256,helperSha256:verification.native['native/willyou-process-identity'],
  seedDbSha256:seed.dbSHA256,physicalRoot:root,covered:'Step 5 exact current and historical UI artifact preview, review separation and unaffected artifact',status:'running',steps:[],inputs:[],screenshots:[],at:new Date().toISOString()};
const save=()=>writeFileSync(resultPath,JSON.stringify(result,null,2)+'\n',{mode:0o600});
const step=(name,details)=>{result.steps.push({name,details});save();};
const onlyLocalEnv={HOME:home,CFFIXED_USER_HOME:home,USERPROFILE:cliHome,SMARTDD_CLI_HOME:cliHome,TMPDIR:join(root,'tmp'),XDG_CONFIG_HOME:join(cliHome,'config'),
  XDG_DATA_HOME:join(cliHome,'data'),XDG_CACHE_HOME:join(cliHome,'cache'),CODEX_HOME:join(cliHome,'.codex'),CLAUDE_CONFIG_DIR:join(cliHome,'.claude'),ZDOTDIR:cliHome,
  DISABLE_AUTOUPDATER:'1',SMARTDD_USER_DATA:userData,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',
  HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'127.0.0.1,localhost'};
for(const name of Object.keys(process.env))if(!['PATH','LANG','LC_ALL','TZ'].includes(name))delete process.env[name];
const sidecars=()=>['-wal','-shm'].map(suffix=>existsSync(db+suffix));
const readSql=(sql)=>{
 assert.deepEqual(sidecars(),[false,false],'immutable reads require a closed, checkpointed DB');
 const snapshot=pathToFileURL(db);
 snapshot.searchParams.set('mode','ro');snapshot.searchParams.set('immutable','1');
 const s=execFileSync('/usr/bin/sqlite3',['-readonly','-json',snapshot.href,sql],{encoding:'utf8',timeout:5000,maxBuffer:12288000});
 return s.trim()?JSON.parse(s):[];
};
const tables=['bot_artifacts','bot_artifact_versions','bot_review_receipts','bot_operation_evidence','bot_content_objects','bot_content_operations'];
function dbObservation(){
 assert.match(seed.workId,/^[a-f0-9-]{36}$/);
 const domainTables=readSql("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").map(row=>row.name)
   .filter(t=>/^(bot_|agent_|project|capability_runs$)/.test(t));
 for(const table of tables)assert(domainTables.includes(table));
 const artifacts=Object.fromEntries(domainTables.map(table=>{
   assert.match(table,/^[a-z0-9_]+$/);
   const rows=readSql('SELECT * FROM '+table+' ORDER BY rowid');
   return [table,shaText(JSON.stringify(rows))];
 }));
 const countTables=Object.keys(seed.counts);
 assert(countTables.every(t=>/^[a-z_]+$/.test(t)));
 const counts=Object.fromEntries(countTables.map(t=>[t,readSql('SELECT count(*) AS n FROM '+t)[0].n]));
 return {artifacts,counts,contentFiles:exactFiles.map(physicalFile)};
}
const initial=dbObservation();
assert.deepEqual(initial.counts,seed.counts);
step('before-app-readonly-database',initial);
let app,owner,target,focusEmulation=false,bodyError;
const ownerStatus=(pid)=>JSON.parse(execFileSync(helper,[String(pid)],{encoding:'utf8',timeout:3000}));
async function guard(){
 assert(app&&owner&&target);
 const now=ownerStatus(owner.pid);
 assert.equal(now.state,'running');assert.equal(now.startedAt,owner.startedAt);assert.equal(app.processId,owner.pid);
 const info=(await app.cdp('Target.getTargetInfo')).targetInfo;
 assert.equal(info.targetId,target);assert.equal(info.url,url);
 const current=lstatSync(db,{bigint:true});assert.equal(current.ino,stat.ino);assert.equal(current.dev,stat.dev);
}
async function obs(fn,...args){await guard();return app.evaluate(expression(fn,...args));}
async function cdpInput(method,params){await guard();return app.cdp('Input.'+method,params);}
async function until(read,done,name,limit=16000){
 const deadline=Date.now()+limit;
 let latest;
 while(Date.now()<deadline){
   latest=await read();
   if(done(latest))return latest;
   await pause(85);
 }
 throw Error(name+' timed out. Last observation: '+JSON.stringify(latest)?.slice(0,2000));
}
async function click(spec){
 const pos=await until(async()=>{
   const pos=await obs(locate,spec);
   if(!pos.clickable&&pos.hover)await cdpInput('dispatchMouseEvent',{type:'mouseMoved',x:pos.x,y:pos.y});
   if(!pos.clickable&&pos.scroll)await cdpInput('dispatchMouseEvent',{type:'mouseWheel',x:pos.scroll.x,y:pos.scroll.y,deltaX:0,deltaY:pos.scroll.delta});
   return pos;
 },v=>v?.clickable,'click '+JSON.stringify(spec));
 const stable=await stableHoverPoint({initial:pos,measure:p=>obs(locate,spec,p),move:p=>cdpInput('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y})});
 assertFinalStablePoint(stable,await obs(locate,spec,stable.point));
 result.inputs.push({kind:'click',spec,point:stable.point});save();
 for(const type of ['mousePressed','mouseReleased'])await cdpInput('dispatchMouseEvent',{type,x:stable.point.x,y:stable.point.y,button:'left',clickCount:1});
}
async function key(key,code,virtual,text,modifiers=0){
 const params={key,code,windowsVirtualKeyCode:virtual,modifiers};
 await cdpInput('dispatchKeyEvent',{...params,type:text?'keyDown':'rawKeyDown',...(text?{text,unmodifiedText:text}:{})});
 await cdpInput('dispatchKeyEvent',{...params,type:'keyUp'});
 result.inputs.push({kind:'keyboard',key,code,modifiers});save();
}
async function snap(label){
 await guard();
 const file=join(evidence,label+'.png');await app.screenshot(file);
 result.screenshots.push({file:label+'.png',sha256:shaFile(file)});save();
}
function inspectSelection(marker,oldMarker,v,review,otherReview){
 const fields=Array.from(document.querySelectorAll('label.wy-bot-field')).filter(label=>label.querySelector(':scope > span')?.textContent?.trim()==='精确成果版本');
 if(fields.length!==1)return {count:fields.length};
 const field=fields[0],pick=field.querySelector('select'),card=field.closest('.wy-bot-card'),text=card?.innerText??'';
 return {count:1,focused:document.activeElement===pick,selected:pick?.value??null,
   options:Array.from(pick?.options??[]).map(o=>({value:o.value,label:o.textContent})),
   content:text.includes(marker),opposite:text.includes(oldMarker),hash:text.includes(v.digest),
   explicitOld:text.includes('历史成果作为原件只读；不将当前门判决套用到旧版'),exactReview:text.includes(review),
   historyNotice:text.includes('原版历史记录，不作为当前目标的放行依据。'),foreignReview:text.includes(otherReview),
   verdicts:Array.from(card?.querySelectorAll('details summary')??[]).map(s=>s.textContent),qualityStatuses:Array.from(card?.querySelectorAll('.wy-bot-checklist')??[]).map(s=>s.textContent??''),
   text:text.slice(0,3600)};
}
async function selected(want,other){
 return until(()=>obs(inspectSelection,want.marker,other.marker,want.ref,want.reviewId,other.reviewId),
   r=>r?.selected===want.ref.versionId&&r.content&&!r.opposite&&r.hash,'same exact V'+want.ref.ordinal);
}
const artifactRow={selector:'.wy-bot-work-pane button.wy-bot-row-link',childSelector:'strong',childText:'out · document'};
const historySummary={selector:'.wy-bot-work-pane details.wy-bot-review-record summary',contains:'原独立复核收据'};
const readFocus=()=>obs(()=>{
 const a=document.activeElement;
 return {tag:a?.tagName,label:a?.closest('label')?.querySelector(':scope > span')?.textContent?.trim(),
   caption:a?.textContent?.trim()?.slice(0,85),aria:a?.getAttribute('aria-label'),testId:a?.getAttribute('data-testid')};
});
async function focusSelect(fromHistory){
 const trace=[];
 if(fromHistory)await click(artifactRow);
 for(let i=0;i<18;i++){
  const focus=await readFocus();
  trace.push(focus);
  if(focus.tag==='SELECT'&&focus.label==='精确成果版本'){
    step('keyboard-focus-exact-version-field',{fromHistory,trace});
    return;
  }
  await key('Tab','Tab',9);
 }
 step('keyboard-focus-unconfirmed',{fromHistory,trace});
 throw Error('Actual keyboard focus did not reach the artifact selector');
}
async function choose(want,other,fromHistory=false){
 await focusSelect(fromHistory);
 // The focused closed HTML control receives ordinary type-ahead. We do not
 // open a native popup or dispatch an artificial change event.
 const before=await obs(inspectSelection,other.marker,want.marker,other.ref,other.reviewId,want.reviewId);
 assert(before.focused);
 const targetIndex=before.options.findIndex(o=>o.value===want.ref.versionId);
 const fromIndex=before.options.findIndex(o=>o.value===before.selected);
 assert(targetIndex>=0);
 if(targetIndex===fromIndex)return selected(want,other);
 await key('v','KeyV',86,'v');
 await key(String(want.ref.ordinal),'Digit'+want.ref.ordinal,48+want.ref.ordinal,String(want.ref.ordinal));
 return selected(want,other);
}
function inspectPreview(marker,other,ord,hash){
 const pane=document.querySelector('[data-testid="agent-attachment-preview"]');
 if(!pane)return null;
 const state=pane.querySelector('[data-testid="bot-attachment-source"]')?.textContent?.trim()||'';
 const body=pane.querySelector('.fw-content');
 const view=body?.querySelector('.cm-content')?.cmTile?.root?.view;
 // Read the rendered CodeMirror instance's full document, including offscreen lines.
 const rendered=view?.state.doc.toString()??null;
 return {state,name:pane.getAttribute('aria-label'),content:rendered?.includes(marker)??false,opposite:rendered?.includes(other)??false,
   correctLabel:state.includes('成果 V'+ord)&&state.includes('只读')&&state.includes(hash.slice(0,12)),rendered,
   editorReadOnly:view?.state.readOnly??null,
   readonlyBanner:body?.querySelector('.fw-save-strip')?.textContent?.trim()??null,
   editable:body?.querySelectorAll('[contenteditable=true],textarea:not([readonly]),input:not([readonly])').length??null,
   loadIssue:pane.querySelector('[role="alert"]')?.textContent??null,loading:!body};
}
async function preview(want,other){
 await click({selector:'.wy-bot-work-pane button',text:'打开成果 V'+want.ref.ordinal+' 原件（只读）'});
 const {rendered,...receipt}=await until(()=>obs(inspectPreview,want.marker,other.marker,want.ref.ordinal,want.ref.digest),
   v=>v?.correctLabel&&v.content&&!v.opposite&&v.editorReadOnly&&v.editable===0&&!v.loadIssue,'actual read-only attachment V'+want.ref.ordinal,12000);
 const documentSha256=shaText(rendered);
 assert.equal(documentSha256,want.ref.digest);
 const documentBytes=Buffer.byteLength(rendered,'utf8');assert.equal(documentBytes,want.bytes);
 return {...receipt,documentSha256,documentBytes};
}

try{
 const launcher=realpathSync(join(root,'launch-no-remote.sh'));
 app=await openElectron({userData,executable:launcher,cwd:source,env:onlyLocalEnv,inspectMain:true});
 target=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
 owner=ownerStatus(app.processId);assert.equal(owner.state,'running');result.owner=owner;save();
 const identity=await app.mainEvaluate(expression(targetId=>{
   const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');
   const wc=E.webContents.fromDevToolsTargetId(targetId);
   return {pid:process.pid,exe:process.execPath,userData:E.app.getPath('userData'),home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,
     windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,visible:w.isVisible(),bounds:w.getBounds()})),url:wc?.getURL(),packaged:E.app.isPackaged,
     cdpSwitch:process.argv.find(x=>x.startsWith('--remote-debugging-port=')),networkSwitches:process.argv.filter(x=>/^--(?:proxy-server|host-resolver-rules)/.test(x)),
     updatesDisabled:process.env.DISABLE_AUTOUPDATER,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds}))};
 },target),{label:'a085-private-app-identity',synchronous:true});
 const {cdpSwitch,networkSwitches,updatesDisabled,displays,windows,...binding}=identity;
 assert.deepEqual(binding,{pid:app.processId,exe,userData,home,cliHome,url,packaged:true});
 assert(windows.length>=1&&windows.some(w=>w.visible&&displays.some(d=>w.bounds.x<d.bounds.x+d.bounds.width&&w.bounds.x+w.bounds.width>d.bounds.x&&w.bounds.y<d.bounds.y+d.bounds.height&&w.bounds.y+w.bounds.height>d.bounds.y)));
 assert.equal(updatesDisabled,'1');
 assert.deepEqual(networkSwitches,['--proxy-server=http://127.0.0.1:1','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']);
 assert.match(cdpSwitch,/^--remote-debugging-port=[1-9][0-9]+$/);
 const port=Number(cdpSwitch.split('=')[1]);result.port=port;
 await app.cdp('Network.enable');result.renderedHttpRequests=[];
 app.onCDP('Network.requestWillBeSent',event=>{
  const request=new URL(event.request.url);
  if(request.protocol==='http:'||request.protocol==='https:')result.renderedHttpRequests.push({origin:request.origin,method:event.request.method});
 });
 step('real-packaged-app-owner',{identity,owner,target,port});
 console.log(JSON.stringify({step:'isolated-packaged-app-started',root,pid:owner.pid,port,asar:verification.asarSha256}));
 await guard();
 await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});focusEmulation=true;
 await click({selector:'[data-testid="sidebar-project"][data-project-id='+JSON.stringify(seed.projectId)+'] [data-testid="sidebar-project-team"]'});
 await until(()=>obs(name=>document.querySelector('[data-testid="bot-group"] h1')?.textContent?.trim()===name,seed.teamName),Boolean,'real private team');
 await click({selector:'.wy-bot-work-list button',childSelector:'strong',childText:seed.workTitle});
 await until(()=>obs(title=>document.querySelector('.wy-bot-detail-head h2')?.textContent?.trim()===title,seed.workTitle),Boolean,'exact work');
 await click({selector:'nav[aria-label="团队工作四页签"] button[role=tab]',text:'成果'});
 await click(artifactRow);
 const from=await selected(v2,v1);
 assert(from.options.some(o=>o.value===v1.ref.versionId&&o.label.includes('历史')));
 assert(from.options.some(o=>o.value===v2.ref.versionId&&o.label.includes('当前')));
 step('real-current-v2',from);await snap('01-current-v2');
 const v1View=await choose(v1,v2);
 step('real-history-selected-v1',v1View);
 await until(()=>obs(inspectSelection,v1.marker,v2.marker,v1.ref,v1.reviewId,v2.reviewId),
   r=>r?.explicitOld&&r.verdicts.some(label=>label.includes('原独立复核收据')&&label.includes('不通过')),'old exact review summary');
 await click(historySummary);
 const v1Review=await until(()=>obs(inspectSelection,v1.marker,v2.marker,v1.ref,v1.reviewId,v2.reviewId),
   r=>r?.explicitOld&&r.historyNotice&&r.exactReview,'expanded exact V1 receipt');
 assert(!v1Review.foreignReview);
 step('real-v1-receipt-expanded-and-isolated',v1Review);await snap('02-history-v1');
 const v1Preview=await preview(v1,v2);
 step('real-v1-original-read-only-loaded',v1Preview);await snap('03-v1-readonly-file-complete');
 await click({selector:'button[aria-label="关闭附件预览"]'});
 await until(()=>obs(()=>!document.querySelector('[data-testid="agent-attachment-preview"]')),Boolean,'actual attachment closed');
 const oldStill=await selected(v1,v2);
 step('closing-viewer-retains-v1-selection',oldStill);
 await choose(v2,v1,true);
 const v2Again=await until(()=>obs(inspectSelection,v2.marker,v1.marker,v2.ref,v2.reviewId,v1.reviewId),
   r=>r?.exactReview&&!r.foreignReview&&!r.explicitOld&&r.qualityStatuses.some(s=>s.includes(v2.reviewId)&&s.includes(v2.ref.versionId)&&s.includes('通过')),'current V2 review receipt with exact current target');
 step('real-current-v2-restored',v2Again);await snap('04-current-v2-restored');
 const v2Preview=await preview(v2,v1);
 step('real-v2-original-read-only-loaded',v2Preview);await snap('05-v2-readonly-file-complete');
 await click({selector:'button[aria-label="关闭附件预览"]'});
 await until(()=>obs(()=>!document.querySelector('[data-testid="agent-attachment-preview"]')),Boolean,'actual current attachment closed');
 step('closing-viewer-retains-v2-selection',await selected(v2,v1));
 await click({selector:'.wy-bot-work-pane button.wy-bot-row-link',childSelector:'strong',childText:'side · document'});
 const unaffected=await selected(independent,v2);
 assert(unaffected.options.some(o=>o.value===independent.ref.versionId&&o.label.includes('当前')));
 assert(!unaffected.options.some(o=>o.value===v1.ref.versionId||o.value===v2.ref.versionId));
 step('unaffected-artifact-exact-and-current',unaffected);
 step('unaffected-artifact-original-read-only-loaded',await preview(independent,v2));await snap('06-unaffected-readonly-file-complete');
 await click({selector:'button[aria-label="关闭附件预览"]'});
 await until(()=>obs(()=>!document.querySelector('[data-testid="agent-attachment-preview"]')),Boolean,'actual independent attachment closed');
 await click({selector:'[data-testid="sidebar-project"][data-project-id='+JSON.stringify(seed.otherProjectId)+'] [data-testid="sidebar-project-team"]'});
 const other=await until(()=>obs((team,title)=>{
   const group=document.querySelector('[data-testid="bot-group"]'),tasks=Array.from(group?.querySelectorAll('.wy-bot-work-list button strong')??[]).map(e=>e.textContent?.trim());
   return {name:group?.querySelector('h1')?.textContent?.trim(),requestedTeam:team,forbiddenWorkVisible:tasks.includes(title),
    artifactPreviewVisible:!!document.querySelector('[data-testid="agent-attachment-preview"]'),tasks};
 },seed.otherTeamName,seed.workTitle),p=>p?.name===p?.requestedTeam,'separate exact project team');
 assert(!other.forbiddenWorkVisible&&!other.artifactPreviewVisible);
 step('separate-project-no-target-work-or-preview',other);await snap('07-unrelated-project');
 assert.deepEqual(result.renderedHttpRequests,[]);
 result.status='observed-pass';
}catch(error){
 bodyError=error;
 result.status='observed-fail';result.error={message:String(error.message),stack:error.stack};
 if(app&&owner&&target)try{await snap('failure-current-state');}catch{}
}finally{
 if(app){
  if(focusEmulation&&owner&&target)try{await guard();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});result.focusEmulationRestored=true;}catch{}
  try{
   const ours=app.processId;
   assert(owner?.pid===ours);
   assert.equal(ownerStatus(ours).startedAt,owner.startedAt);
   await app.mainEvaluate(expression((pid,exe,ud)=>{
     const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');
     if(process.pid!==pid||process.execPath!==exe||E.app.getPath('userData')!==ud)throw Error('isolated quit target mismatch');
     setTimeout(()=>E.app.quit(),20);
     return true;
   },ours,exe,userData),{label:'a085-normal-private-quit',synchronous:true});
   result.exit=await app.waitForExit(20000);
   assert.deepEqual({code:result.exit.code,signal:result.exit.signal},{code:0,signal:null});
   result.physicalExit=ownerStatus(ours);
   assert.equal(result.physicalExit.state,'stopped');
  }catch(error){
    result.closeIssue=String(error.message);bodyError??=error;
  }finally{
    result.rendererErrors=app.rendererErrors;
    save();
    await app.close();
    if(owner)result.finalPhysicalExit=ownerStatus(owner.pid);
  }
 }
 try{
  const after=dbObservation();
  assert.deepEqual(after,initial);
  step('same-readonly-artifact-contents-and-business-rows',after);
  result.dbIntegrity=readSql('PRAGMA quick_check')[0].quick_check;
  assert.equal(result.dbIntegrity,'ok');
  result.dbSidecars=['-wal','-shm'].map(s=>existsSync(db+s));assert.deepEqual(result.dbSidecars,[false,false]);
 }catch(error){result.finalizationIssue=String(error.message);bodyError??=error;}
 result.completedAt=new Date().toISOString();
 if(bodyError)result.status='observed-fail';
 save();
}
if(bodyError)throw bodyError;
console.log(JSON.stringify({status:result.status,exit:result.exit,labels:result.steps.map(s=>s.name)}));
