// A082 one actual current sealed artifact link, two real isolated local BrowserWorkspace pages, two real independent manual PTYs.
// Caller owns exact App, target, root, port, process observation and lifecycle. Import has no App/model/native input/listener side effects.
// All application mutations below are single visible DOM control CDP clicks, no business RPC mutation or native/keyboard input.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {writeFileSync,existsSync,readFileSync} from 'node:fs';
import {APP,ASAR,DATA,HOME,ROOT,ORIGIN,ARTIFACT,EXPECTED,PAGES,SIDES,BUSINESS_HASH,validatePrecondition,ownDirectory,sha} from './a082-contract.mjs';
import {expression,locate,stableHoverPoint,assertFinalStablePoint} from './a082-geometry.mjs';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const spec=(selector,text)=>({selector,...(text===undefined?{}:{text})});
const termToggle={selector:'[data-testid="bot-titlebar-actions"] button[title="底部终端抽屉（⌃`）"], [data-testid="agent-titlebar-terminal-toggle"]'};
const termClose={selector:'[data-testid="agent-terminal"] button[title="关闭终端"]'};
const termVisibility=()=>[...document.querySelectorAll('[data-testid="agent-terminal"]')].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().width>0&&getComputedStyle(e).visibility!=='hidden').map(e=>({
 rect:e.getBoundingClientRect().toJSON(),connected:!e.querySelector('.agent-terminal-opening')&&!!e.querySelector('.xterm-screen')&&!!e.querySelector('.xterm-rows'),label:e.querySelector('.agent-terminal-head span')?.textContent??'',
}));
const activeBrowser=()=>[...document.querySelectorAll('.bw-workspace[data-browser-task][data-browser-page]')].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0).map(e=>({taskId:e.dataset.browserTask,pageId:e.dataset.browserPage,rect:e.getBoundingClientRect().toJSON()}));
const scopedTabs=(state)=>({taskId:state.taskId,projectId:state.projectId,activeId:state.activeId,tabs:state.tabs.map(t=>({id:t.id,url:t.url,title:t.title,loading:t.loading,failure:t.failure??null}))});
export function buildNativePagesExpression(){
 const code="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron'),u="+JSON.stringify(ORIGIN)+";return E.webContents.getAllWebContents().filter(w=>!w.isDestroyed()&&w.getURL().startsWith(u+'/')).map(w=>({id:w.id,url:w.getURL(),title:w.getTitle(),type:w.getType(),loading:w.isLoading()}));})()";
 new Function('return '+code);return code;
}
export function buildNativeDOMExpression(side,nativeId){
 const p=PAGES[side];assert(p&&Number.isSafeInteger(nativeId)&&nativeId>0);
 const pageCode="({title:document.title,url:location.href,marker:document.querySelector('#a082-local-marker h1')?.textContent,ready:document.readyState})";
 new Function('return '+pageCode);
 const code="(async()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron'),w=E.webContents.fromId("+nativeId+");if(!w||w.isDestroyed()||w.getURL()!=="+JSON.stringify(p.url)+")throw Error('Not the exact isolated local test page');return {id:w.id,url:w.getURL(),title:w.getTitle(),data:await w.executeJavaScript("+JSON.stringify(pageCode)+",false)};})()";
 new Function('return '+code);return code;
}
export function buildNativeShotExpression(side,nativeId){
 const p=PAGES[side];assert(p&&Number.isSafeInteger(nativeId)&&nativeId>0);
 const code="(async()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron'),w=E.webContents.fromId("+nativeId+");if(!w||w.isDestroyed()||w.getURL()!=="+JSON.stringify(p.url)+")throw Error('Not the exact isolated local test page');const im=await w.capturePage();return {width:im.getSize().width,height:im.getSize().height,base64:im.toPNG().toString('base64')};})()";
 new Function('return '+code);return code;
}
export function validateShells(rows,appPid,precondition){
 assert(Array.isArray(rows)&&Number.isSafeInteger(appPid)&&appPid>0);
 const normalized=rows.map(q=>{
   assert(q&&Number.isSafeInteger(q.pid)&&q.pid>0&&q.pid!==appPid);
   assert.equal(q.parentPid,appPid,'only actual direct owned App shell');
   assert(typeof q.identity==='string'&&q.identity.trim().length>6,'requires actual stable process birth/executable identity from caller');
   assert(q.cwd===precondition.A.root||q.cwd===precondition.B.root,'exact original project cwd only');
   return {pid:q.pid,parentPid:q.parentPid,identity:q.identity,cwd:q.cwd};
 }).sort((a,b)=>a.cwd.localeCompare(b.cwd));
 assert.equal(new Set(normalized.map(q=>q.pid)).size,normalized.length);assert.equal(new Set(normalized.map(q=>q.cwd)).size,normalized.length);
 return normalized;
}
export async function runA082Ui({app,precondition,output,runGuard,auditBusiness,observePtys,staticPages}){
 validatePrecondition(precondition);ownDirectory(output);assert(output.startsWith(ROOT+'/'));assert(app&&typeof app.evaluate==='function'&&typeof app.cdp==='function'&&typeof app.mainEvaluate==='function'&&typeof app.invoke==='function');
 assert(typeof runGuard==='function'&&typeof auditBusiness==='function'&&typeof observePtys==='function');
 assert(staticPages&&typeof staticPages.assertBeforeOpen==='function'&&typeof staticPages.assertOne==='function'&&typeof staticPages.snapshot==='function');
 const resultFile=join(output,'a082-ui-result.json');assert(!existsSync(resultFile),'never overwrite original run report');
 const report={caseId:'M17-A082',source:'DEV72 real packaged App',asar:ASAR,data:DATA,home:HOME,startedAt:new Date().toISOString(),sequence:'B support first, then A current Artifact with B still alive; close A and verify B exact page + shell independently',inputs:[],steps:[],launchesBrowser:0,launchesPty:0,nativeKeys:0,terminalKeyInputs:0,externalRequests:0,providerCalls:0,prohibitions:'Never click a new Work/confirm/continue/run/supplier/native/system key; no terminal text input; no navigation store writes or evaluated business RPC mutations.'};
 const save=()=>writeFileSync(resultFile,JSON.stringify(report,null,2)+'\n',{mode:0o600});save();
 let target;
 async function guard(){
   assert.equal(await runGuard(),true,'outer exact owned App scope guard');
   const current=(await app.cdp('Target.getTargetInfo')).targetInfo;
   assert(current&&current.type==='page'&&current.url===target.url&&current.targetId===target.targetId,'owned actual app target changed');
 }
 const evalPage=async(fn,...args)=>{await guard();return app.evaluate(expression(fn,...args));};
 async function until(fn,test,label,timeout=12000){let last;const end=Date.now()+timeout;while(Date.now()<end){await guard();last=await fn();if(test(last))return last;await wait(75);}throw Error('Bounded actual condition not observed: '+label+'; last '+JSON.stringify(last)?.slice(0,650));}
 async function locateVisible(s,clickable=true){
  let last;const end=Date.now()+12000;while(Date.now()<end){last=await evalPage(locate,s);if(last.count>1)throw Error('Ambiguous actual control '+JSON.stringify(s));if(last.count===1&&(!clickable||last.clickable))return last;
   if(clickable&&last.count===1&&last.disabled)throw Error('Actual exact control disabled: '+JSON.stringify(s));
   if(clickable&&last.hover){await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});}
   if(clickable&&last.scroll){await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:last.scroll.x,y:last.scroll.y,deltaX:0,deltaY:last.scroll.delta});report.inputs.push({kind:'layout-wheel-only',spec:s,scroll:last.scroll});save();}
   await wait(90);
  }throw Error('Actual selector unavailable '+JSON.stringify(s)+' '+JSON.stringify(last));
 }
 async function click(s,label,beforePress){
  const initial=await locateVisible(s),trace=[];
  const stable=await stableHoverPoint({initial,measure:pointer=>evalPage(locate,s,pointer),move:async pointer=>{await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:pointer.x,y:pointer.y});},onSample:x=>trace.push(x)});
  try{
   await guard();const final=await evalPage(locate,s,stable.point);assertFinalStablePoint(stable,final);
   if(beforePress)await beforePress();
   await guard();const again=await evalPage(locate,s,stable.point);assertFinalStablePoint(stable,again);
   const row={kind:'single-visible-control',label,spec:s,point:stable.point,geometry:{relocations:stable.relocations,stable:2,finalHitTest:true},at:new Date().toISOString(),pressed:false,released:false};report.inputs.push(row);save();
   row.pressed=true;save();await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:stable.point.x,y:stable.point.y});
   await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:stable.point.x,y:stable.point.y});row.released=true;save();return again;
  }catch(e){report.geometryStops??=[];report.geometryStops.push({label,spec:s,trace,error:String(e)});save();throw e;}
 }
 async function shot(label){assert(/^[a-zA-Z0-9_-]+$/.test(label));await guard();const path=join(output,label+'.png');assert(!existsSync(path));await app.screenshot(path);return {path,sha256:sha(readFileSync(path))};}
 async function checkedBusiness(){
  await guard();const x=await auditBusiness();assert(x&&typeof x.hash==='string');assert.equal(x.hash,BUSINESS_HASH,'protected business rows not exact original baseline');assert.deepEqual(x.counts,precondition.counts,'protected business count changed');return x;
 }
 async function shells(){await guard();return validateShells(await observePtys(),app.processId,precondition);}
 async function stage(id,body){const row={id,at:new Date().toISOString(),state:'started'};report.steps.push(row);save();try{row.details=await body();row.state='observed-pass';row.endedAt=new Date().toISOString();save();return row.details;}catch(e){row.state='observed-fail';row.error=String(e?.stack??e);row.endedAt=new Date().toISOString();save();throw e;}}
 async function exactVisible(s){const found=await evalPage(locate,s);assert.equal(found.count,1);return found;}
 async function chooseWork(side){
  const s=precondition[side],group=spec('[data-testid="sidebar-bot-group"]',s.teamName);
  let found=await evalPage(locate,group);
  if(found.count===0){const nav=spec('[data-testid="nav-home"]');await click(nav,'show existing project sidebar only');}
  await click(group,'open exact existing team '+side);
  await locateVisible({selector:'[data-testid="bot-group"] h1',text:s.teamName},false);
  const row={selector:'[data-testid="bot-group"] .wy-bot-work-list button.wy-bot-row-link',childSelector:'strong',childText:s.title};
  await click(row,'focus exact existing Work '+side);
  await locateVisible({selector:'[data-testid="bot-group"] .wy-bot-work-detail h2',text:s.title},false);
  await until(()=>evalPage((id)=>[...document.querySelectorAll('[data-testid="bot-group"] .wy-bot-detail-head p')].filter(e=>e.getClientRects().length&&e.textContent.includes(id)).length,s.workId.slice(0,12)),n=>n===1,'exact visible Work ID '+side);
 }
 async function maybeCollapseRight(){const close=spec('button[title="收起右侧面板"]');const q=await evalPage(locate,close);if(q.count>1)throw Error('Multiple right panel controls');if(q.count===1){await click(close,'collapse currently visible right panel only');}}
 async function browserState(side){await guard();return app.invoke('browser.snapshot',{taskId:precondition[side].taskId});}
 async function nativePages(){
  await guard();
  const code=buildNativePagesExpression();
  return app.mainEvaluate(code,{label:'a082-exact-local-native-pages',synchronous:true});
 }
 async function nativeDOM(side,nativeId){
  await guard();const p=PAGES[side];assert(Number.isSafeInteger(nativeId)&&nativeId>0);
  const code=buildNativeDOMExpression(side,nativeId);
  const x=await app.mainEvaluate(code,{label:'a082-exact-native-readonly-dom',timeoutMs:10000});
  assert.equal(x.id,nativeId);assert.equal(x.url,p.url);assert.equal(x.title,p.title);assert.deepEqual(x.data,{title:p.title,url:p.url,marker:p.marker,ready:'complete'});return x;
 }
 async function nativeShot(side,nativeId,label){
  const p=PAGES[side];await guard();
  const code=buildNativeShotExpression(side,nativeId);
  const x=await app.mainEvaluate(code,{label:'a082-exact-native-screenshot',timeoutMs:10000});assert(x.width>0&&x.height>0);
  const path=join(output,label+'.png');assert(!existsSync(path));writeFileSync(path,Buffer.from(x.base64,'base64'),{mode:0o600});return {path,sha256:sha(readFileSync(path)),width:x.width,height:x.height};
 }
 async function revealSourceLink(side){
  const s=precondition[side],p=PAGES[side];await chooseWork(side);await maybeCollapseRight();
  let link;
  if(side==='A'){
    await click(spec('[data-testid="bot-group"] nav[aria-label="团队工作四页签"] button[role="tab"]','成果'),'open exact origin current Artifact pane A');
    await locateVisible(spec('[data-testid="bot-group"] .wy-bot-work-pane h3','成果与精确版本'),false);
    await click({selector:'[data-testid="bot-group"] .wy-bot-work-pane button.wy-bot-row-link',contains:'V1 · '+ARTIFACT.digest.slice(0,15),childSelector:'strong',childText:'out · document'},'open actual current V1 exact SHA row A');
    link=spec('[data-testid="bot-group"] .wy-bot-work-pane a[data-bot-link='+JSON.stringify(encodeURIComponent(p.url))+']',s.resultLinkLabel);
    await locateVisible(link,false);
    const seen=await evalPage((id,digest)=>[...document.querySelectorAll('[data-testid="bot-group"] .wy-bot-work-pane small')].some(e=>e.getClientRects().length&&e.textContent.includes(id)&&e.textContent.includes(digest)),s.taskId,ARTIFACT.digest);
    assert(seen,'actual artifact original source Task and precise digest visible');
  }else{
    await locateVisible({selector:'[data-testid="bot-requirement-card"]'},false);
    link=spec('[data-testid="bot-requirement-card"] a[data-bot-link='+JSON.stringify(encodeURIComponent(p.url))+']',s.resultLinkLabel);
    await locateVisible(link,false);
  }
  const reachable=await locateVisible(link,true);assert(reachable.count===1&&reachable.clickable);return {link,reachable};
 }
 async function openPage(side){
  const s=precondition[side],p=PAGES[side];const shown=await revealSourceLink(side),link=shown.link;
  const beforeTabs=await browserState(side),beforeNative=await nativePages();
  assert.equal(beforeTabs.taskId,s.taskId);assert.equal(beforeTabs.projectId,s.projectId);assert.equal(beforeTabs.tabs.length,0);assert(!beforeNative.some(w=>w.url===p.url));
  await click(link,'single exact legitimate '+(side==='A'?'current submitted Artifact':'supporting ordinary requirement')+' local page link '+side,()=>staticPages.assertBeforeOpen(side));
  report.launchesBrowser++;save();
  const state=await until(()=>browserState(side),x=>x.taskId===s.taskId&&x.projectId===s.projectId&&x.tabs.length===1&&x.activeId&&x.tabs.some(t=>t.id===x.activeId&&t.url===p.url&&t.title===p.title&&!t.loading&&!t.failure),'actual exact owner loaded page '+side);
  const tab=state.tabs[0];assert.equal(tab.id,state.activeId);
  const visible=await until(()=>evalPage(activeBrowser),v=>v.length===1&&v[0].taskId===s.taskId&&v[0].pageId===tab.id,'actual visible BrowserWorkspace owner '+side);
  const pages=await until(nativePages,x=>x.filter(w=>w.url===p.url&&w.title===p.title&&!w.loading).length===1,'actual exact physical native page '+side);
  const owned=pages.find(w=>w.url===p.url&&!w.loading);assert(!beforeNative.some(w=>w.id===owned.id));
  const dom=await nativeDOM(side,owned.id),http=staticPages.assertOne(side);
  const screenshots=[await shot('a082-'+side+'-current-browser'),await nativeShot(side,owned.id,'a082-'+side+'-native-document')];
  return {side,source:s.taskId,projectId:s.projectId,workId:s.workId,tabId:tab.id,nativeId:owned.id,state:scopedTabs(state),visible,dom,http,screenshots,business:await checkedBusiness()};
 }
 async function openShell(side,existing=[]){
  const before=await shells();assert.deepEqual(before,existing);
  const current=await evalPage(termVisibility);assert(current.length===0,'must start original external terminal from closed drawer in this scope');
  const button=await exactVisible(termToggle);assert(button.clickable&&!button.disabled);
  await click(termToggle,'actual original group bottom manual terminal button '+side);
  report.launchesPty++;save();
  const visible=await until(()=>evalPage(termVisibility),v=>v.length===1&&v[0].connected&&v[0].label==='终端 · 手动','actual manual PTY connected in scope '+side);
  const now=await until(shells,v=>v.length===existing.length+1&&v.some(q=>q.cwd===precondition[side].root),'actual exact native project shell '+side);
  assert.deepEqual(now.filter(q=>q.cwd!==precondition[side].root),existing,'other original physical shell unchanged while opening');
  const own=now.find(q=>q.cwd===precondition[side].root);assert(own);return {side,own,all:now,visible,screenshot:await shot('a082-'+side+'-actual-manual-terminal'),business:await checkedBusiness()};
 }
 async function closePage(side,receipt){
  const s=precondition[side],p=PAGES[side],state=await browserState(side);
  assert.equal(state.activeId,receipt.tabId);assert(state.tabs.some(t=>t.id===receipt.tabId&&t.url===p.url));
  const selector='.agent-surface-tab:has(button[data-browser-url='+JSON.stringify(p.url)+']) button[aria-label^="关闭网页 "]';
  await click(spec(selector),'close exact displayed original local WebContents tab '+side);
  const after=await until(()=>browserState(side),v=>!v.tabs.some(t=>t.id===receipt.tabId),'actual original tab gone '+side);
  await until(nativePages,v=>!v.some(p=>p.id===receipt.nativeId),'actual original WebContents destroyed '+side);
  assert.equal(after.tabs.length,0);return {oldTab:receipt.tabId,oldNativeId:receipt.nativeId,after:scopedTabs(after),business:await checkedBusiness()};
 }
 async function ensureOtherB(B,ptyB){
  const state=await browserState('B');assert.deepEqual(scopedTabs(state),B.state);
  const old=await nativeDOM('B',B.nativeId),processes=await shells();
  assert.deepEqual(processes.find(p=>p.cwd===precondition.B.root),ptyB.own);
  assert.equal(staticPages.snapshot().unexpected.length,0);assert.equal(staticPages.snapshot().requests.length,2);
  return {originalBrowser:B.tabId,native:old,pty:ptyB.own,business:await checkedBusiness()};
 }
 async function closeShell(side,expectedNow,expectedAfter){
  assert.deepEqual(await shells(),expectedNow);
  await locateVisible(termClose);
  await click(termClose,'actual ordinary manual terminal Close '+side);
  const after=await until(shells,v=>JSON.stringify(v)===JSON.stringify(expectedAfter),'only exact original shell closed '+side,15000);
  await until(()=>evalPage(termVisibility),v=>v.length===0,'drawer UI actually removed after real close '+side);
  return {after,business:await checkedBusiness(),screenshot:await shot('a082-'+side+'-terminal-closed')};
 }
 try{
   assert.equal(await runGuard(),true);
   target=(await app.cdp('Target.getTargetInfo')).targetInfo;
   assert(target.type==='page'&&target.url===('file://'+APP+'/Contents/Resources/app.asar/out/renderer/index.html')&&typeof target.targetId==='string');
   assert(Number.isSafeInteger(app.processId)&&app.processId>0);
   report.currentApp={pid:app.processId,target};save();
   await stage('A082-exact-startup-business-source-and-zero-owned-resources',async()=>{
     const initial=await checkedBusiness();assert.deepEqual(await shells(),[]);assert.deepEqual(await nativePages(),[]);
     const a=precondition.A,b=precondition.B;
     const as={projectId:a.projectId,teamId:a.teamId,workId:a.workId,workRunId:a.runId};
     const view=await app.invoke('botExecution.artifact',{scope:as,ref:ARTIFACT});assert.deepEqual(view.ref,ARTIFACT);assert.equal(view.source.taskId,a.taskId);assert.equal(sha(view.markdown),ARTIFACT.digest);
     const routeA=await app.invoke('botLinks.resolve',{document:{kind:'artifact',scope:as,ref:ARTIFACT},href:a.url});assert.deepEqual(routeA,a.routeA);
     const bs={projectId:b.projectId,teamId:b.teamId,workId:b.workId,origin:b.work.origin,revisionId:b.work.requirement.id};
     const routeB=await app.invoke('botLinks.resolve',{document:{kind:'requirement',scope:bs},href:b.url});assert.deepEqual(routeB,b.routeB);
     assert.equal(staticPages.snapshot().requests.length,0);return {initial,routeA,routeB,artifact:ARTIFACT,source:a.taskId,actualReadOnlyIPC:true};
   });
   await stage('A082-current-A-original-artifact-link-actual-reachability-before-resources',async()=>{
     const shown=await revealSourceLink('A');
     // Only real tab/row/scroll navigation, not the link click. This checks
     // the previously failed nested view geometry with zero actual HTTP/PTY.
     assert(shown.reachable.clickable===true&&shown.reachable.count===1);
     assert.equal(staticPages.snapshot().requests.length,0);assert.deepEqual(await nativePages(),[]);assert.deepEqual(await shells(),[]);
     return {actualReachable:true,actualLinkNotClicked:true,zeroHttpAndPty:true,geometry:shown.reachable,screenshot:await shot('a082-A-link-reachability-before-any-shell'),business:await checkedBusiness()};
   });
   const B=await stage('A082-supporting-B-original-local-page',()=>openPage('B'));
   const ptyB=await stage('A082-supporting-B-original-manual-physical-PTY',()=>openShell('B'));
   const A=await stage('A082-step1-actual-current-artifact-link-native-browser',()=>openPage('A'));
   assert.notEqual(A.nativeId,B.nativeId);assert.notEqual(A.tabId,B.tabId);
   const ptyA=await stage('A082-step3-second-independent-manual-physical-PTY',()=>openShell('A',[ptyB.own]));
   await stage('A082-step4-two-real-distinct-work-owners-concurrent',async()=>{
    assert.deepEqual(await shells(),ptyA.all);
    const both=await nativePages();assert.equal(both.length,2);assert(both.some(p=>p.id===A.nativeId&&p.url===PAGES.A.url));assert(both.some(p=>p.id===B.nativeId&&p.url===PAGES.B.url));
    return {A:{page:A.tabId,native:A.nativeId,process:ptyA.own},B:{page:B.tabId,native:B.nativeId,process:ptyB.own},screenshot:await shot('a082-A-B-independent-physical-context'),business:await checkedBusiness()};
   });
   await stage('A082-step4-close-A-original-web-only-other-B-and-A-shell-untouched',async()=>{
    const x=await closePage('A',A);assert.deepEqual(await shells(),ptyA.all);
    return {A:x,B:await ensureOtherB(B,ptyB),AOwnShell:ptyA.own};
   });
   await stage('A082-step4-close-A-original-physical-shell-only-B-untouched',async()=>{
    const x=await closeShell('A',ptyA.all,[ptyB.own]);return {A:x,B:await ensureOtherB(B,ptyB)};
   });
   await stage('A082-step4-return-B-exact-original-native-page-and-shell',async()=>{
    await chooseWork('B');
    const original=await ensureOtherB(B,ptyB);
    let visible=await evalPage(activeBrowser);
    if(!visible.some(q=>q.taskId===precondition.B.taskId&&q.pageId===B.tabId)){
      const existing=spec('button[role="tab"][data-browser-url='+JSON.stringify(PAGES.B.url)+']');
      let tab=await evalPage(locate,existing);
      if(tab.count===0){const open=spec('button[title="打开右侧面板"]');const observed=await evalPage(locate,open);assert.equal(observed.count,1);await click(open,'reveal existing B original work panel only, no new navigation');}
      visible=await evalPage(activeBrowser);
      if(!visible.some(q=>q.taskId===precondition.B.taskId&&q.pageId===B.tabId)){tab=await locateVisible(existing);assert.equal(tab.count,1);await click(existing,'select existing original B browser tab only');}
    }
    visible=await until(()=>evalPage(activeBrowser),v=>v.length===1&&v[0].taskId===precondition.B.taskId&&v[0].pageId===B.tabId,'real returned original B visible viewport');
    const term=await evalPage(termVisibility);if(!term.length){await click(termToggle,'reveal already-existing B original manual drawer only');}
    await until(()=>evalPage(termVisibility),v=>v.length===1&&v[0].connected,'B original drawer actual reconnect no physical respawn');
    assert.deepEqual(await shells(),[ptyB.own]);
    return {original,visible,actualUIReturn:true,screenshot:await shot('a082-original-B-after-A-close'),business:await checkedBusiness()};
   });
   await stage('A082-final-close-B-own-web-and-manual-shell-normal',async()=>{
    const x=await closePage('B',B);assert.deepEqual(await shells(),[ptyB.own]);const y=await closeShell('B',[ptyB.own],[]);
    assert.deepEqual(await nativePages(),[]);assert.deepEqual(await shells(),[]);const http=staticPages.snapshot();assert.equal(http.requests.length,2);assert.equal(http.unexpected.length,0);assert.deepEqual(http.requests.map(q=>q.side),SIDES);assert(http.requests.every(q=>q.finished));
    return {BWeb:x,BShell:y,http,business:await checkedBusiness()};
   });
   report.complete=true;
 }catch(e){
   report.failure=String(e?.stack??e);try{await guard();report.failureScreenshot=await shot('a082-driver-failure');}catch(err){report.failureScreenshotUnavailable=String(err);}throw e;
 }finally{report.endedAt=new Date().toISOString();save();}
 return report;
}
