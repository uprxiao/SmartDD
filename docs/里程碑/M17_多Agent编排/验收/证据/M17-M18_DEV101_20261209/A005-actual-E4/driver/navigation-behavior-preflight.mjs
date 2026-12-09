import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import * as T from './target.mjs';
import {reloadOwnedRendererOnce,RELOAD_DOM_EXPRESSION} from './reload-stability.mjs';
const ts=createRequire(import.meta.url)(join(T.REPO,'node_modules/typescript'));
const archive=join(T.REPO,'docs/里程碑/M17_多Agent编排/验收/证据/M17-M18_DEV100_20261209/A005-actual-E/e3-navigation-red');
const hash=x=>createHash('sha256').update(x).digest('hex'),file=p=>readFileSync(p,'utf8');
const oldDriver=file(join(archive,'driver/run-a005-e.mjs')),actual=JSON.parse(file(join(archive,'evidence/actual-result.json'))),fresh=file(join(T.D,'run-a005-e.mjs'));
assert.equal(hash(oldDriver),'2753bfe2d3433d4da9f987026e16f15c33677e9ca1266d0a180c74535c1519f9');
assert.equal(actual.steps.at(-1).state,'fail');assert.equal(actual.steps.at(-1).error.messageSHA,'4353f737b587aff7d2605743f24c83a17e3b0af8c964da66897650a9fab833fb');assert.equal(actual.inputs.length,0);
function declarations(text){const p=ts.createSourceFile('actual-driver.mjs',text,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);let names={};function v(n){if(ts.isFunctionDeclaration(n)&&n.name)names[n.name.text]=n.getText(p);ts.forEachChild(n,v);}v(p);return names;}
const oldFns=declarations(oldDriver),newFns=declarations(fresh);assert.equal(newFns.guard,oldFns.guard,'Actual strict Input guard must remain byte identical.');assert(newFns.reloadForA005);assert.equal((fresh.match(/await reloadForA005\(\)/g)||[]).length,1);assert(!fresh.includes("cdp('Page.reload')"));assert(fresh.includes("import {reloadOwnedRendererOnce,RELOAD_DOM_EXPRESSION} from './reload-stability.mjs'"));assert.equal(newFns.click,oldFns.click);assert.equal(newFns.input,oldFns.input);
const originalPid=actual.launch.identity.pid,originalBirth=actual.launch.birth,originalTarget=actual.launch.targetId,originalURL=actual.launch.rendererURL;
// Run the original exact guard against the actually observed E3 red.
// IDs/empty URL/error are from the public archived result only.  E3 did
// not record its frame/loader chronology; no such history is invented here.
let oldDOMReads=0,oldTargetReads=0,originalError;
const oldContext={assert,appPid:originalPid,birth:originalBirth,targetInfo:{targetId:originalTarget,url:originalURL,type:'page'},assertPins:()=>{},ident:()=>({state:'running',startedAt:originalBirth}),relayCurrent:()=>{},app:{processId:originalPid,cdp:async method=>{assert.equal(method,'Target.getTargetInfo');oldTargetReads++;return{targetInfo:{targetId:originalTarget,type:'page',url:''}};},evaluate:async()=>{oldDOMReads++;return true;}}};
try{await vm.runInNewContext(oldFns.guard+'\nguard',oldContext)();}catch(e){originalError=e;}
assert(originalError);assert.equal(originalError.name,actual.steps.at(-1).error.name);assert.equal(originalError.message,actual.steps.at(-1).error.message,'Same actual red from exact archived guard.');assert.equal(hash(originalError.message),actual.steps.at(-1).error.messageSHA);assert.equal(oldTargetReads,1);assert.equal(oldDOMReads,0);
const expectedURL=pathToFileURL(T.ASAR+'/out/renderer/index.html').href;
const frameId='synthetic-main-frame-one',oldLoader='synthetic-loader-before',newLoader='synthetic-loader-after',pid=412341,birth='synthetic-current-birth',targetId='synthetic-current-bound-target',ps='Wed Dec  9 11:11:11 2026 '+T.EXE;
function fixture(kind){
 const s={time:0,reloads:0,calls:[],subscriptions:new Map(),target:{targetId,type:'page',url:expectedURL},frame:{id:frameId,loaderId:oldLoader,url:expectedURL},dom:{url:expectedURL,readyState:'complete',nav:true},trace:[],helperDomReads:0,blankDOMReads:0,postGuardReads:0,emitted:false,supplemental:false,ownerFail:null,contextThrown:false,invalidCall:false,secondDOMTargetReads:0,emptyFrameEvent:false};
 const emit=(name,data)=>{for(const f of s.subscriptions.get(name)??[])f(data);};
 function refresh(){
  if(!s.reloads)return;
  if(kind==='target-changed'){s.target.targetId='synthetic-other-target';return;}
  if(kind==='type-changed'){s.target.type='background_page';return;}
  if(kind==='wrong-target-url'){s.target.url='file:///synthetic-other-renderer/index.html';return;}
  if(kind==='birth-changed'||kind==='exe-changed'||kind==='root-pin-changed'||kind==='relay-changed'||kind==='process-stopped')return;
  if(kind==='late-frame-detached'&&!s.emitted){s.emitted=true;emit('Page.frameDetached',{frameId});return;}
  if(kind==='target-destroyed'&&!s.emitted){s.emitted=true;emit('Target.targetDestroyed',{targetId});return;}
  if(kind==='inspector-detached'&&!s.emitted){s.emitted=true;emit('Inspector.detached',{});return;}
  if(kind==='frame-crashed'&&!s.emitted){s.emitted=true;emit('Inspector.targetCrashed',{});return;}
  if(kind==='never-canonical'){s.target.url='';return;}
  if(s.time<200){s.target.url='';if((kind==='same-frame-empty-event'||kind==='blank-other-loader-event')&&s.time>=100&&!s.emptyFrameEvent){s.emptyFrameEvent=true;emit('Page.frameNavigated',{frame:{id:frameId,loaderId:kind==='blank-other-loader-event'?'synthetic-unexpected-loader':newLoader,url:''}});}return;}
  s.target.url=expectedURL;
  if(kind==='old-loader-only')return;
  if(!s.emitted){
   s.emitted=true;s.frame={id:kind==='frame-id-changed'?'synthetic-different-frame':frameId,loaderId:newLoader,url:expectedURL};
   if(kind==='wrong-frame-url')s.frame.url='file:///synthetic-other-renderer/index.html';
   if(kind!=='missing-frame-event')emit('Page.frameNavigated',{frame:{...s.frame}});
   if(kind!=='missing-load-event')emit('Page.lifecycleEvent',{name:'load',frameId,loaderId:kind==='wrong-load-identity'?'synthetic-other-loader':newLoader});
   if(kind==='extra-new-loader')emit('Page.frameNavigated',{frame:{id:frameId,loaderId:'synthetic-extra-loader',url:expectedURL}});
  }
  if(kind==='reverted-frame-tree'&&s.helperDomReads>=1){s.frame.loaderId=oldLoader;}
  if(kind==='dom-wrong-url')s.dom.url='file:///synthetic-other-renderer/index.html';
  if(kind==='dom-not-loaded')s.dom.readyState='interactive';
  if(kind==='nav-not-ready')s.dom.nav=false;
  if(kind==='blank-at-final-guard'&&s.helperDomReads>=2){s.target.url='';}
 }
 const app={processId:pid,
  onCDP:(name,callback)=>{if(!s.subscriptions.has(name))s.subscriptions.set(name,new Set());s.subscriptions.get(name).add(callback);return()=>{const k=s.subscriptions.get(name);k.delete(callback);if(!k.size)s.subscriptions.delete(name);};},
  cdp:async(method,params)=>{s.calls.push({method,afterReload:s.reloads,time:s.time});refresh();switch(method){
   case 'Target.getTargetInfo':if(s.reloads&&kind==='target-read-lost')throw Error('Isolated Electron target closed');if(s.reloads&&kind==='blank-only-final-strict-guard'&&s.helperDomReads>=2&&++s.secondDOMTargetReads===2)s.target.url='';return{targetInfo:{...s.target}};
   case 'Page.enable':return{};
   case 'Page.getFrameTree':return{frameTree:{frame:{...s.frame}}};
   case 'Page.setLifecycleEventsEnabled':assert.equal(params.enabled,true);if(kind==='unsolicited-loader-before-reload')emit('Page.frameNavigated',{frame:{id:frameId,loaderId:newLoader,url:expectedURL}});return{};
   case 'Page.reload':assert.equal(s.reloads,0);s.reloads++;if(kind==='pid-changed')app.processId=pid+1;refresh();if(kind==='reload-reply-lost')throw Error('Electron Page.reload timed out');return{};
   default:s.invalidCall=true;throw Error('Non-observation method forbidden in offline scenario');
  }},
  evaluate:async(expression)=>{refresh();if(s.target.url==='')s.blankDOMReads++;if(expression===RELOAD_DOM_EXPRESSION){s.helperDomReads++;s.calls.push({method:'Runtime.evaluate:owned-read-only',afterReload:s.reloads,time:s.time});if((kind==='context-transient'||kind==='context-arbitrary')&&!s.contextThrown){s.contextThrown=true;const e=new Error('Execution context was destroyed.');e.cdpMethod=kind==='context-transient'?'Runtime.evaluate':'Runtime.callFunctionOn';throw e;}assert(s.reloads===1&&s.emitted,'never inspect existing DOM as new loader');return {...s.dom};}
   assert.equal(expression,'Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))');if(s.reloads)s.postGuardReads++;return true;}
 };
 if(kind==='initial-empty-url')s.target.url='';
 if(kind==='initial-wrong-target')s.target.targetId='synthetic-other-target';
 const context={assert,app,appPid:pid,birth,targetInfo:{targetId,type:'page',url:expectedURL},ASAR:T.ASAR,EXE:T.EXE,pathToFileURL,sha:hash,
  assertPins:()=>{if(s.reloads&&kind==='root-pin-changed')throw Error('Own frozen root changed');},
  ident:()=>({state:s.reloads&&kind==='process-stopped'?'stopped':'running',startedAt:s.reloads&&kind==='birth-changed'?'other-birth':birth}),
  execFileSync:()=>s.reloads&&kind==='exe-changed'?'current time /synthetic-other-executable\n':ps+'\n',
  relayCurrent:()=>{if(s.reloads&&kind==='relay-changed')throw Error('Original relay state not current');},
  result:{launch:{exactPSBirthDigest:hash(ps)}},save:()=>{s.trace.push(context.result.navigationReload);},pause:async ms=>{assert(ms>0&&ms<=100);s.time+=ms;refresh();},
  reloadOwnedRendererOnce:(actualApp,opt)=>{assert.equal(actualApp,app);return reloadOwnedRendererOnce(actualApp,{...opt,now:()=>s.time});}
 };
 return {s,context};
}
const cases=[];
async function run(kind,expected){const {s,context}=fixture(kind);let result,error;try{const fn=vm.runInNewContext(newFns.guard+'\n'+newFns.reloadForA005+'\nreloadForA005',context);result=await fn();}catch(e){error=e;}
 const passed=!!result;assert.equal(passed,expected,kind+': '+String(error?.message??''));assert.equal(s.subscriptions.size,0,kind+' release subscribed observations');assert(!s.invalidCall);assert(s.reloads<=1);assert.equal(s.blankDOMReads,0,kind+': never read DOM or Input while known target URL blank');
 const report=s.trace.at(-1);if(expected){assert.equal(s.reloads,1);assert.equal(report.status,'passed');assert.equal(report.oldLoader,oldLoader);assert.equal(report.newLoader,newLoader);assert.equal(report.stableSamples,2);assert(report.emptyTargetSamples>=1);assert.equal(s.postGuardReads,1);assert.equal(report.reattachCount,0);assert.equal(report.inputCount,0);if(kind==='context-transient')assert.equal(report.contextWaits,1);}
 else {assert(error);assert.equal(report?.status??'failed','failed');assert.equal(s.postGuardReads,0,kind+': no restored Input guard before success');if(kind.startsWith('initial-')||kind==='unsolicited-loader-before-reload')assert.equal(s.reloads,0);}
 cases.push({name:kind,expected,passed:true,helperResult:passed,oneReload:s.reloads,helperDomReads:s.helperDomReads,readsWhileKnownBlank:s.blankDOMReads,stableSamples:report?.stableSamples??0,emptyTargetSamples:report?.emptyTargetSamples??0,knownContextWaits:report?.contextWaits??0,actualStrictPostGuardReads:s.postGuardReads,onlyBoundReadCommands:true,callbacksReleased:true,reattach:0,input:0,stopReason:error?.message?.slice(0,220)??null});
}
await run('same-target-empty-then-exact-current-loader',true);
await run('context-transient',true);
await run('same-frame-empty-event',true);
for(const k of ['wrong-target-url','target-changed','type-changed','pid-changed','birth-changed','exe-changed','root-pin-changed','relay-changed','process-stopped','frame-id-changed','wrong-frame-url','old-loader-only','missing-frame-event','missing-load-event','extra-new-loader','blank-other-loader-event','wrong-load-identity','reverted-frame-tree','dom-wrong-url','dom-not-loaded','nav-not-ready','blank-at-final-guard','blank-only-final-strict-guard','context-arbitrary','never-canonical','target-read-lost','reload-reply-lost','late-frame-detached','target-destroyed','inspector-detached','frame-crashed','initial-empty-url','initial-wrong-target','unsolicited-loader-before-reload'])await run(k,false);
const report={schema:1,source:'Actual archived E3 guard + actual new E4 wrapper and imported helper; deterministic local read-only CDP timeline replacements, not an actual App.',oldActualResultSHA:hash(file(join(archive,'evidence/actual-result.json'))),oldActualRedMessageSHA:hash(originalError.message),exactOldGuardRedMatchesActual:true,oldActualInputs:actual.inputs.length,unchangedGuardSHA:hash(oldFns.guard),unchangedClickSHA:hash(oldFns.click),unchangedInputSHA:hash(oldFns.input),helperSHA:hash(file(join(T.D,'reload-stability.mjs'))),actualNewDriverSHA:hash(fresh),actualWrapperSHA:hash(newFns.reloadForA005),positive:cases.filter(c=>c.expected).length,negative:cases.filter(c=>!c.expected).length,allPassed:true,actualAppStarted:false,listenerStarted:false,networkRequests:0,oldRuntimeRead:false,rawNativeRead:false,cases};
writeFileSync(join(T.E,'navigation-behavior-preflight.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});console.log('Original exact E3 red reproduced; actual E4 helper + wrapper',cases.length,'offline behavior checks passed.');
