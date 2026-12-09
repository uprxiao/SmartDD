import assert from 'node:assert/strict';

// Observation only, on the originally bound packaged WebContents. The strict
// caller Input guard must pass both before the sole reload and after the new
// loader is fully established. This module neither reconnects nor sends Input.
export const RELOAD_DOM_EXPRESSION='(()=>({url:location.href,readyState:document.readyState,nav:Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))}))()';
const contextChanged=e=>e?.cdpMethod==='Runtime.evaluate'&&/^(Inspected target navigated or closed|Execution context was destroyed.*|Cannot find context with specified id.*)$/.test(e.message);
const validId=x=>typeof x==='string'&&x.length>0&&x.length<=512;
const fail=code=>{throw new Error('Owned reload observation: '+code);};

export async function reloadOwnedRendererOnce(app,{expectedTargetId,expectedURL,checkOwner,strictGuard,pause,onObservation=()=>{},now=Date.now,timeoutMs=15000}){
 assert(validId(expectedTargetId)&&typeof expectedURL==='string'&&expectedURL.startsWith('file:///'));
 assert(typeof checkOwner==='function'&&typeof strictGuard==='function'&&typeof pause==='function');
 assert(Number.isFinite(timeoutMs)&&timeoutMs>0&&timeoutMs<=15000);
 let deadline,frameId,oldLoader,candidateLoader=null,newLoader=null,newFrameTreeSeen=false,issued=false,fatal=null,stable=0,samples=0,emptyTargetSamples=0,contextWaits=0;
 const trace=[],loadersLoaded=new Set(),unsub=[];
 const note=(kind,data={})=>{if(trace.length<500)trace.push({kind,...data});};
 const snapshot=(status,error)=>onObservation({status,originalTargetId:expectedTargetId,originalFrameId:frameId??null,oldLoader:oldLoader??null,candidateLoader,newLoader,issuedReloads:Number(issued),emptyTargetSamples,contextWaits,samples,stableSamples:stable,trace:[...trace],...(error?{error}:{}),onlyBoundReadObservation:true,reattachCount:0,inputCount:0});
 const stopIfFatal=()=>{if(fatal)fail(fatal);};
 const markFatal=code=>{if(!fatal){fatal=code;note('terminal-observer-stop',{code});}};
 const budget=limit=>{const n=deadline-now();if(n<=0)fail('deadline');return Math.max(1,Math.min(limit,n));};
 const owner=async()=>{stopIfFatal();await checkOwner();stopIfFatal();budget(timeoutMs);};
 const read=async(method,params={},limit=3000)=>{await owner();const value=await app.cdp(method,params,budget(limit));await owner();return value;};
 const sameURL=(url,allowEmpty)=>{if(url===''){if(allowEmpty)return false;fail('empty initial URL');}if(url!==expectedURL)fail('different nonempty URL');return true;};
 const sameFrame=(frame,allowEmpty=false)=>{
  if(!frame||!validId(frame.id)||frame.parentId||!validId(frame.loaderId))fail('missing original main frame identity');
  if(frameId!==undefined&&frame.id!==frameId)fail('main frame identity changed');
  const urlMatches=sameURL(frame.url,allowEmpty);
  return {id:frame.id,loader:frame.loaderId,urlMatches};
 };
 const readTarget=async allowEmpty=>{
  const t=(await read('Target.getTargetInfo')).targetInfo;
  if(!t||t.targetId!==expectedTargetId||t.type!=='page')fail('original target identity changed');
  const matched=sameURL(t.url,allowEmpty);
  if(!matched){emptyTargetSamples++;note('same target URL temporarily empty');}
  return matched;
 };
 const readMainFrame=async allowEmpty=>sameFrame((await read('Page.getFrameTree')).frameTree?.frame,allowEmpty);
 function subscribe(method,fn){unsub.push(app.onCDP(method,fn));}
 try{
  // The existing strict guard must still pass here. No empty URL exception
  // exists in it. All subsequent commands use this exact same app object.
  await strictGuard();deadline=now()+timeoutMs;await owner();
  await readTarget(false);
  await read('Page.enable');
  const initial=await readMainFrame(false);frameId=initial.id;oldLoader=initial.loader;
  note('original main frame pinned',{frameId,loader:oldLoader});
  subscribe('Page.frameNavigated',params=>{
   // CDP event handlers run inside the harness websocket callback: retain
   // a terminal error for the next guarded await instead of throwing here.
   const f=params?.frame;if(f?.parentId)return; // unrelated child frame events
   if(!f||f.id!==frameId||!validId(f.loaderId)){markFatal('main frame event identity changed');return;}
   if(f.loaderId===oldLoader){if(candidateLoader)markFatal('main frame loader reverted');else if(f.url!==''&&f.url!==expectedURL)markFatal('main frame event URL differs');return;}
   if(!issued){markFatal('unsolicited new loader before owned reload');return;}
   if(candidateLoader!==null&&candidateLoader!==f.loaderId){markFatal('more than one new main loader');return;}
   candidateLoader=f.loaderId;
   if(f.url===''){note('same main frame event URL temporarily empty');return;}
   if(f.url!==expectedURL){markFatal('main frame event URL differs');return;}
   if(loadersLoaded.size&&(!loadersLoaded.has(f.loaderId)||loadersLoaded.size!==1)){markFatal('main frame navigation differs from observed load');return;}
   if(newLoader===null){newLoader=f.loaderId;note('subscribed main frame navigated',{frameId,loader:newLoader});}
  });
  subscribe('Page.lifecycleEvent',params=>{
   if(params?.frameId===frameId&&params.name==='load'&&validId(params.loaderId)&&issued&&params.loaderId!==oldLoader){
    if(candidateLoader&&params.loaderId!==candidateLoader){markFatal('different main load event loader');return;}
    candidateLoader=params.loaderId;
    loadersLoaded.add(params.loaderId);if(loadersLoaded.size!==1){markFatal('more than one new main load');return;}note('subscribed main frame load',{frameId,loader:params.loaderId});
   }
  });
  subscribe('Page.frameDetached',params=>{if(params?.frameId===frameId)markFatal('original main frame detached');});
  subscribe('Target.targetDestroyed',params=>{if(params?.targetId===expectedTargetId)markFatal('original target destroyed');});
  subscribe('Inspector.targetCrashed',()=>markFatal('original target crashed'));
  subscribe('Inspector.detached',()=>markFatal('original target detached'));
  await read('Page.setLifecycleEventsEnabled',{enabled:true});
  // Recheck after enabling observations: no arbitrary intervening navigation.
  await readTarget(false);const before=await readMainFrame(false);
  if(before.loader!==oldLoader)fail('loader changed before owned reload');
  await strictGuard();await owner();
  issued=true;note('single original Page.reload issued');snapshot('reload-issued');
  // Never resend this command, even if its reply is lost or times out.
  await app.cdp('Page.reload',{},budget(6000));await owner();
  while(now()<deadline){
   await owner();samples++;
   if(!await readTarget(true)){
    stable=0;snapshot('waiting-same-target-empty-url');await pause(Math.min(100,budget(100)));continue;
   }
   const f1=await readMainFrame(true);
   if(newFrameTreeSeen&&f1.loader!==newLoader)fail('main frame tree loader changed after new loader observed');
   if(candidateLoader&&f1.loader!==oldLoader&&f1.loader!==candidateLoader)fail('observed different main frame tree loader');
   if(!f1.urlMatches||!newLoader||f1.loader!==newLoader||!loadersLoaded.has(newLoader)){
    stable=0;note('new main event, loader, URL or load not yet corroborated');snapshot('waiting-owned-loader');await pause(Math.min(100,budget(100)));continue;
   }
   newFrameTreeSeen=true;
   let dom;
   try{await owner();dom=await app.evaluate(RELOAD_DOM_EXPRESSION,budget(3000));await owner();}
   catch(e){
    if(!contextChanged(e))throw e;
    // The same narrow context-transition errors accepted by the original
    // harness are only a reason to observe again, never to reattach.
    await owner();await readTarget(true);contextWaits++;stable=0;note('known same-target read context changed');snapshot('waiting-context');await pause(Math.min(100,budget(100)));continue;
   }
   if(!dom||typeof dom!=='object')fail('invalid owned DOM observation');
   const domURL=sameURL(dom.url,true);
   // A DOM result alone is never the boundary. Recheck exact same target
   // and subscribed new main loader after that read, then again next sample.
   if(!await readTarget(true)){stable=0;snapshot('waiting-same-target-empty-url');await pause(Math.min(100,budget(100)));continue;}
   const f2=await readMainFrame(true);
   if(f2.loader!==newLoader)fail('main frame tree changed during DOM read');
   if(!domURL||!f2.urlMatches||dom.readyState!=='complete'||dom.nav!==true){stable=0;note('owned DOM not ready');snapshot('waiting-owned-dom');await pause(Math.min(100,budget(100)));continue;}
   stable++;note('stable owned new main frame and DOM',{frameId,loader:newLoader,consecutive:stable});snapshot('observing-stability');
   if(stable>=2){
    await owner();await strictGuard();await owner();
    // The final ordinary strict guard is unchanged. Verify the original
    // target and new loader once more; an unexpected navigation still stops.
    await readTarget(false);const final=await readMainFrame(false);if(final.loader!==newLoader)fail('final main loader changed');
    snapshot('passed');return {frameId,oldLoader,newLoader,stableSamples:stable};
   }
   await pause(Math.min(100,budget(100)));
  }
  fail('deadline');
 }catch(e){snapshot('failed',{name:e?.name??'Error',message:String(e?.message??e).slice(0,400)});throw e;}
 finally{for(const off of unsub)off();}
}
