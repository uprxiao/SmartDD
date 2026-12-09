/** Closed renderer <select> preflight, NOT a native popup/system shortcut.
 * Only real CDP Input Tab + unmodified adjacent Arrow key pairs. Read-only
 * observation/capture listeners; never click a SELECT, set .value, call
 * .focus(), dispatch synthetic events, mutate DOM/store or invoke business IPC.
 * Any open/unsupported/ambiguous/unknown condition stops input; the old
 * separately authorized foreground native handoff remains the other route.
 */
import assert from 'node:assert/strict';
export function readClosedSelect(spec){
 const es=[...document.querySelectorAll(spec.selector)].filter(e=>e.closest('label')?.querySelector(':scope > span')?.textContent?.trim()===spec.label);
 const supported=typeof CSS!=='undefined'&&CSS.supports('selector(select:open)');
 const anyOpen=supported?!!document.querySelector('select:open'):null;
 const active=document.activeElement,focusPath=[];for(let p=active;p&&p.parentElement&&focusPath.length<32;p=p.parentElement)focusPath.push(p.tagName+':'+Array.prototype.indexOf.call(p.parentElement.children,p));
 const focus=active?{path:focusPath.join('/'),tag:active.tagName,id:active.id||null,label:active.closest('label')?.querySelector(':scope > span')?.textContent?.trim()??null,
  testId:active.getAttribute('data-testid'),ariaLabel:active.getAttribute('aria-label')}:null;
 if(es.length!==1)return {found:false,count:es.length,supported,anyOpen,focus};
 const e=es[0],r=e.getBoundingClientRect();
 return {found:true,tag:e.tagName,supported,anyOpen,open:supported&&e.tagName==='SELECT'?e.matches(':open'):null,
  value:e.value,active:e===active,focus,visible:!!r.width&&!!r.height&&e.getClientRects().length>0,
  disabled:e.matches(':disabled'),multiple:e.multiple===true,size:e.size,options:e.tagName==='SELECT'?[...e.options].map(o=>({value:o.value,label:o.textContent.trim(),disabled:o.disabled||o.parentElement?.tagName==='OPTGROUP'&&o.parentElement.disabled})):[]};
}
/** In-page passive observations only, returned in an owned CDP object handle.
 * No global variables or DOM edits. Capturing trusted input/change/key events
 * and short interval samples reports if ANY select:open was ever observed in
 * a key sequence, in addition to synchronous before/down/up readback.
 */
export function beginClosedSelectAudit(spec){
 const supported=typeof CSS!=='undefined'&&CSS.supports('selector(select:open)');
 let seenOpen=false,missingSupport=!supported,samples=0,stopped=false;
 const events=[];
 function current(){const es=[...document.querySelectorAll(spec.selector)].filter(e=>e.closest('label')?.querySelector(':scope > span')?.textContent?.trim()===spec.label);return es.length===1?es[0]:null;}
 function sample(){samples++;try{if(supported&&document.querySelector('select:open'))seenOpen=true;}catch{missingSupport=true;}}
 const types=['keydown','keyup','input','change','focusin','focusout'];
 function handler(e){
   sample();const selected=current();
   if(events.length<512&&(e.target===selected||e.type==='keydown'||e.type==='keyup')){
    events.push({type:e.type,trusted:e.isTrusted===true,key:['Tab','ArrowDown','ArrowUp'].includes(e.key)?e.key:null,onTarget:e.target===selected,openAtEvent:supported?!!document.querySelector('select:open'):null});
   }
 }
 for(const type of types)document.addEventListener(type,handler,{capture:true,passive:true});
 sample();
 const tick=setInterval(sample,16);
 const cleanup=()=>{if(stopped)return;stopped=true;clearInterval(tick);clearTimeout(deadline);for(const type of types)document.removeEventListener(type,handler,true);};
 const deadline=setTimeout(cleanup,12000);
 return {stop(){sample();cleanup();return {supported:!missingSupport,seenOpen,samples,events,stopped:true};}};
}
export function assertClosedSelect(o){
 assert(o?.found&&o.tag==='SELECT'&&o.visible&&!o.disabled&&o.multiple===false&&o.size<=1,'Exact visible single SELECT required');
 assert(o.supported===true&&o.open===false&&o.anyOpen===false,'Native popup closed state must be independently observable; stop');
 assert(Array.isArray(o.options)&&o.options.length>0&&new Set(o.options.map(x=>x.value)).size===o.options.length,'Exact unique option identity required');
 return o;
}
export function adjacentPlan(o,desired){
 assertClosedSelect(o);
 const enabled=o.options.filter(v=>!v.disabled),cur=enabled.findIndex(v=>v.value===o.value),target=enabled.findIndex(v=>v.value===desired);
 assert(cur>=0&&target>=0,'Exact currently enabled before/target options required');
 if(cur===target)return null;
 const direction=target>cur?1:-1;
 return {key:direction===1?'ArrowDown':'ArrowUp',expected:enabled[cur+direction].value};
}
export function verifyAdjacent(before,plan,after){
 assertClosedSelect(after);
 assert(after.active&&after.value===plan.expected,'Real adjacent option not committed; no retry/popup input');
 assert.deepEqual(after.options,before.options,'Option set changed during action; stop');
 return true;
}
export function verifiedAudit(a,steps){
 assert(a?.supported===true&&a.seenOpen===false&&a.stopped===true&&a.samples>0&&Array.isArray(a.events),'Native popup observation failed/unknown');
 const trusted=a.events.filter(e=>e.onTarget&&e.type==='change'&&e.trusted&&e.openAtEvent===false);
 assert.equal(trusted.length,steps,'Expected one actual trusted change for every committed adjacent key');
 assert(!a.events.some(e=>e.openAtEvent!==false||e.type==='change'&&e.onTarget&&!e.trusted),'Open/synthetic event not accepted');
 return {closedAtAllObservedEvents:true,noOpenObserved:true,observations:a.samples,actualTrustedChangeCount:trusted.length,steps,observerStopped:true};
}
const codes={Tab:{windowsVirtualKeyCode:9,nativeVirtualKeyCode:48},ArrowDown:{windowsVirtualKeyCode:40,nativeVirtualKeyCode:125},ArrowUp:{windowsVirtualKeyCode:38,nativeVirtualKeyCode:126}};
/** Driver-owned sequential UI routine. Root should use it ONLY in a fresh
 * local no-provider preflight first and approve same hashes before live.
 * Helper throws on first unknown; never falls through into native input.
 */
export async function rendererClosedSelect({spec,desired,label,app,guard,reveal,expression,pause,record}){
 await reveal(spec);await guard();
 const observe=async()=>{await guard();return assertClosedSelect(await app.evaluate(expression(readClosedSelect,spec)));};
 let v=await observe();assert(v.options.some(x=>x.value===desired&&!x.disabled)&&v.value!==desired,'Exact distinct enabled desired option');
 const prior=v.value,raw=await app.cdp('Runtime.evaluate',{expression:expression(beginClosedSelectAudit,spec),returnByValue:false,awaitPromise:false});
 const objectId=raw?.result?.objectId;assert(typeof objectId==='string'&&!raw.exceptionDetails,'read-only actual observer not installed');
 let audit,success=false,adjacentSteps=0,tabSteps=0;
 async function key(key){
  const c=codes[key];assert(c);await guard();await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key,code:key,modifiers:0,...c});
  // If popup appeared after rawKeyDown, stop BEFORE more input.
  const down=await observe();await guard();await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',key,code:key,modifiers:0,...c});
  const up=await observe();return {down,up};
 }
 try{
  const focusStates=new Set();
  while(!v.active){
   assert(tabSteps++<32,'Select cannot be reached with bounded real Tab navigation');
   const tag=JSON.stringify(v.focus);assert(!focusStates.has(tag)||tag==='null','Focus navigation cycled before target; stop');focusStates.add(tag);
   const k=await key('Tab');v=k.up;await pause(35);v=await observe();
   assert.equal(v.value,prior,'Tab unexpectedly changed target; stop');
  }
  while(v.value!==desired){
   assert(adjacentSteps++<24,'Bounded real adjacent selection');
   const plan=adjacentPlan(v,desired),before=v,k=await key(plan.key);v=k.up;
   await pause(35);v=await observe();
   // Either down/native closed control commit or complete key pair. Never
   // assume successful dispatch or keep sending keys after unchanged value.
   verifyAdjacent(before,plan,v);
  }
  success=true;
 }finally{
  try{
   await guard();const raw=await app.cdp('Runtime.callFunctionOn',{objectId,functionDeclaration:'function(){return this.stop()}',returnByValue:true,awaitPromise:false});
   audit=raw?.result?.value;
  }finally{await app.cdp('Runtime.releaseObject',{objectId}).catch(()=>{});}
 }
 assert(success);const proof=verifiedAudit(audit,adjacentSteps);
 await guard();v=await observe();assert(v.active&&v.value===desired);
 const evidence={label,control:spec.label,before:prior,after:desired,tabSteps,adjacentSteps,route:'real-CDP-closed-renderer-select',...proof};
 record(evidence);
 return evidence;
}
