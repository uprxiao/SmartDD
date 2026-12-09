// Exact DEV87 real-App ordinary renderer observation / explicit system handoff.
// This module NEVER launches App, calls provider, opens native selector or
// confirms a modal, dispatches a Work, rewrites DOM/store, or sends a native
// key. All system steps must be performed externally by the authorized
// coordinator/user in actual native foreground, with independent evidence.
import assert from 'node:assert/strict';
import {readFileSync,realpathSync,statSync,existsSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {expression,locate,stableHoverPoint,assertFinalStablePoint} from './b022-b024-geometry.mjs';
export const ROOT='/private/tmp/willyou-b022-b024-dev87.SxdrM7',DATA=join(ROOT,'userData'),HOME=join(ROOT,'home');
export const PACKAGE_DEV87=Object.freeze({appPath:'/private/tmp/willyou-bot-development.g3HVpS/DEV87-release/mac-arm64/WillYou.app',sourceManifestSHA:'581abaa461b219bffcc139e7cf57ae3e64af7bf68a4488c67a5e43ab13c6eb95',asarSHA:'5fd0df42e03d537404fc50215b0c5d24e41a690997540363fd473431d5eea883',compiledMainSHA:'403245e26a31385ec914df4c62589263c6bf0669aea606d2d062b862494850e1'});
const PACKAGE_PROOF='/private/tmp/willyou-bot-development.g3HVpS/DEV87-build/packaged-hashes.json',PACKAGE_PROOF_SHA='82d0363d8b4d38a6d10a31f16f70bb9ee8d87486125b6583797cf0c81c711e81';
const SEED=join(ROOT,'evidence/actual-result.json'),CLOSED=join(ROOT,'evidence/independent-closed-audit.json'),BEFORE=join(ROOT,'driver/startup-guard-before.json');
const SEED_SHA='2cd5748e2ef0e19853cde2b26be5ffb08d151ce15df75568173084a0c2fe3ebc',CLOSED_SHA='5346bd3b301b559796bd06a85abe438fe31eb34e7b765c8c53c643bb173270cb',BEFORE_SHA='a74240562f427fb4885529e247f638ebf58c22510fcccf5a1a032e0e78b3437a';
const sha=x=>createHash('sha256').update(x).digest('hex'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const by=(selector,text)=>({selector,...(text!==undefined?{text}:{})});
const card='[data-testid="bot-group"] [data-testid="bot-requirement-card"]';
const nativeSelect=card+' select';
const nativeCancel={selector:card+' button',text:'取消工作'};
const selectedControls=['修改需求','确认此需求版本','取消工作'];// native cancel requires separate confirmation
const dispatchControls=['确认此需求版本','修改需求','取消工作','由负责人准备计划','运行启动预检','确认启动','撤回准备','按原拒绝收据重新预检','继续','取消并等待原收尾','提出范围变更'];
const phases=['baseline','B022-confirmed','B024-cancelled','both'];
export const readSeed=()=>JSON.parse(readFileSync(SEED,'utf8'));
export const readBefore=()=>JSON.parse(readFileSync(BEFORE,'utf8'));
export function validatePrecondition(p,b){
 for(const [f,h] of [[SEED,SEED_SHA],[CLOSED,CLOSED_SHA],[BEFORE,BEFORE_SHA]])assert.equal(sha(readFileSync(f)),h);
 assert.deepEqual(p,readSeed());assert.deepEqual(b,readBefore());assert.equal(p.root,ROOT);assert.equal(p.data,DATA);assert.equal(p.home,HOME);assert.equal(realpathSync(DATA),DATA);assert.equal(realpathSync(HOME),HOME);assert.equal(p.sourceManifestSHA,PACKAGE_DEV87.sourceManifestSHA);
 assert.equal(p.noFormalWorkRun,true);assert.equal(p.noCredential,true);assert.equal(b.ready,true);assert.equal(b.phase,'baseline');assert.equal(b.root,ROOT);assert.equal(Object.keys(b.allTables).length,170);assert.equal(Object.keys(b.protectedTables).length,136);assert.equal(Object.keys(b.safetyCounts).length,38);assert.deepEqual(b.safetyCounts,p.safety);assert(Object.values(p.safety).every(v=>v===0));assert.equal(Object.keys(b.immutableFiles).length,142);assert.equal(b.closedIntegrityAndForeignKeys,true);
 assert.equal(p.B022.work.id,'fc893b95-6a53-40c1-85b1-341bf5d56eb4');assert.equal(p.B022.old.id,'516f9a18-131a-4e42-9a20-bf247f1e1911');assert.equal(p.B022.current.id,'c4c9d56b-7bda-453e-96ec-0dc24e8e82c9');assert.equal(p.B022.work.state,'draft');assert.equal(p.B022.work.confirmation,null);assert.equal(p.B022.work.run,null);assert.deepEqual(p.B022.history,[p.B022.current,p.B022.old]);assert.notEqual(p.B022.current.digest,p.B022.old.digest);
 assert.equal(p.B024.work.id,'0064b79e-ecd3-47c5-8989-1980d48c42ab');assert.equal(p.B024.work.state,'draft');assert.equal(p.B024.work.run,null);assert.equal(p.B024.work.confirmation,null);
 assert.equal(p.control.work.id,'8633b472-959f-40e4-b203-f922392fb68b');assert.equal(p.control.work.state,'cancelled');assert.equal(p.control.work.run,null);assert.notEqual(p.control.scope.projectId,p.B024.scope.projectId);
}
export function validatePackageInput(v){
 assert(v);for(const [k,expected] of Object.entries(PACKAGE_DEV87))assert.equal(v[k],expected,k);assert.equal(realpathSync(v.appPath),v.appPath);
 const bytes=readFileSync(PACKAGE_PROOF);assert.equal(sha(bytes),PACKAGE_PROOF_SHA);const proof=JSON.parse(bytes);
 assert.equal(proof.sourceManifestSha256,v.sourceManifestSHA);assert.equal(proof.asarSha256,v.asarSHA);assert.equal(proof.compiledMainSHA,v.compiledMainSHA);assert.equal(proof.sourcePathsChecked,363);assert.equal(proof.allSourceAfterBuildAndStagedMatch,true);assert.equal(proof.compiledMainSameAsPackageSource,true);assert.equal(proof.nativeSmokePassed,6);
 assert.equal(sha(readFileSync(join(v.appPath,'Contents/Resources/app.asar'))),v.asarSHA);assert.equal(sha(readFileSync(join(v.appPath,'Contents/MacOS/WillYou'))),proof.executableSha256);
 return {...v,packageProofSHA:PACKAGE_PROOF_SHA};
}
export function readRequirementView(){
 const detail=document.querySelector('[data-testid="bot-group"] .wy-bot-work-detail'),c=detail?.querySelector('[data-testid="bot-requirement-card"]');
 if(!detail||!c)return null;
 const controls=el=>[...el.querySelectorAll('button')].filter(b=>b.getClientRects().length).map(b=>({text:b.textContent?.trim(),disabled:b.disabled||b.getAttribute('aria-disabled')==='true'}));
 const sels=[...c.querySelectorAll('select')],s=sels[0];
 return {heading:detail.querySelector('h2')?.textContent?.trim(),requirementHeading:c.querySelector('h3')?.textContent?.trim(),title:c.querySelector('h4')?.textContent?.trim(),text:c.innerText?.trim(),
  revisionNote:c.querySelector('small.wy-bot-muted')?.textContent?.trim(),criteria:[...c.querySelectorAll('.wy-bot-ac-list>div')].map(x=>({id:x.querySelector('b')?.textContent?.trim(),description:x.querySelector('span')?.textContent?.trim()})),
  attachments:[...c.querySelectorAll('.wy-bot-file-list>div')].map(x=>({name:x.querySelector('button')?.textContent?.trim(),label:x.querySelector('button')?.getAttribute('aria-label'),digest:x.querySelector('small')?.textContent?.trim()})),
  selector:s?{count:sels.length,value:s.value,disabled:s.disabled,options:[...s.options].map(o=>({value:o.value,label:o.textContent?.trim(),disabled:o.disabled}))}:null,
  cardButtons:controls(c),allButtons:controls(detail)};
}
export function assertView(v,p,key,{shown='current',state='draft',historyOpen=false}={}){
 const o=p[key],r=key==='B022'?(shown==='old'?o.old:o.current):o.work.requirement;
 assert(v);assert.equal(v.heading,o.work.requirement.title);assert.equal(v.requirementHeading,'需求确认稿 · V'+r.number);assert.equal(v.title,r.title);
 for(const line of r.markdown.split('\n').map(s=>s.trim()).filter(Boolean))assert(v.text.includes(line),'missing actual text '+line);
 assert(v.revisionNote?.startsWith('精确版本：'+r.digest.slice(0,14)+' · '));assert.deepEqual(v.criteria,r.acceptanceCriteria);
 assert.equal(v.attachments.length,r.attachments.length);for(let i=0;i<r.attachments.length;i++){const a=r.attachments[i],x=v.attachments[i];assert.equal(x.name,a.name);assert.equal(x.label,'打开需求 V'+r.number+' 附件 '+a.name+'（只读）');assert(x.digest?.endsWith(' · '+a.content.digest.slice(0,12)));}
 if(historyOpen){assert(v.selector);assert.equal(v.selector.count,1);assert.equal(v.selector.disabled,false);const options=[{value:'',label:'当前 V'+o.work.requirement.number,disabled:false},...(key==='B022'?[{value:o.old.id,label:'V1',disabled:false}]:[])];assert.deepEqual(v.selector.options,options);assert.equal(v.selector.value,shown==='old'?o.old.id:'');}
 else assert.equal(v.selector,null);
 const has=label=>v.cardButtons.filter(b=>b.text===label),enabled=label=>assert.equal(has(label).filter(b=>!b.disabled).length,1,label);
 if(shown==='old'){assert.equal(key,'B022');for(const b of selectedControls)assert.deepEqual(has(b),[]);assert(!v.allButtons.some(x=>dispatchControls.filter(x=>x!=='由负责人准备计划').includes(x.text)&&!x.disabled),'Old historical card must not expose formal issuance or current confirm controls');}
 else if(state==='draft'){for(const b of selectedControls)enabled(b);assert(!v.allButtons.some(x=>['运行启动预检','确认启动','继续','取消并等待原收尾'].includes(x.text)&&!x.disabled));}
 else if(state==='cancelled'){for(const b of dispatchControls)assert(!v.allButtons.some(x=>x.text===b&&!x.disabled),'cancelled action '+b);assert(v.text.includes('已取消'));}
 else if(state==='confirmed'){assert.deepEqual(has('确认此需求版本'),[]);assert(v.text.includes('需求已确认'));assert(!v.allButtons.some(x=>['运行启动预检','确认启动','继续','取消并等待原收尾'].includes(x.text)&&!x.disabled));}
 else assert.fail('unknown view stage');
 return v;
}
export async function createB022B024Session({app,packageInput=PACKAGE_DEV87,output,runGuard,auditBusiness,reopened=false,initialPhase='baseline'}){
 const p=readSeed(),baseline=readBefore();validatePrecondition(p,baseline);const pkg=validatePackageInput(packageInput);assert(typeof output==='string'&&output.startsWith(ROOT+'/')&&realpathSync(output)===output&&statSync(output).isDirectory());
 assert(typeof runGuard==='function'&&typeof auditBusiness==='function'&&app?.cdp&&app?.evaluate&&app?.invoke);assert(phases.includes(initialPhase));if(!reopened)assert.equal(initialPhase,'baseline');else assert(['B024-cancelled','both'].includes(initialPhase));
 let phase=initialPhase,activeKey=null,resultFile=join(output,'b022-b024-actions-result.json');assert(!existsSync(resultFile));let nativePending=null,b022OldObserved=false,b022CurrentReturned=false,b024CancelledObserved=false,b024ReopenedObserved=false;
 const report={caseIds:['M18-B022','M18-B024'],root:ROOT,data:DATA,home:HOME,pkg,phase,reopened,steps:[],inputs:[],nativeHandoffs:[],startedAt:new Date().toISOString(),scope:'Actual ordinary renderer navigation and optional exact local V2 UI confirmation. Native selector and modal are only separate actual system/user operations outside this driver; no native input, no provider, no Work dispatch.'};
 const save=()=>{report.phase=phase;writeFileSync(resultFile,JSON.stringify(report,null,2)+'\n',{mode:0o600});};
 assert.equal(await runGuard(),true);const target=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(target.type,'page');assert.equal(target.url,'file://'+pkg.appPath+'/Contents/Resources/app.asar/out/renderer/index.html');report.app={pid:app.processId,target};save();
 const guard=async()=>{assert.equal(await runGuard(),true);const t=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(t.targetId,target.targetId);assert.equal(t.url,target.url);assert.equal(t.type,'page');};
 const read=async(fn,...a)=>{await guard();return app.evaluate(expression(fn,...a));};
 async function until(fn,pred,label){let last;const end=Date.now()+18000;while(Date.now()<end){await guard();last=await fn();if(pred(last))return last;await sleep(80);}throw Error('Actual bounded '+label+' missing: '+JSON.stringify(last)?.slice(0,600));}
 async function find(s,clickable=true){let last;const end=Date.now()+15000;while(Date.now()<end){last=await read(locate,s);if(last.count>1)throw Error('Actual ambiguous '+JSON.stringify(s));if(last.count===1&&(!clickable||last.clickable))return last;if(last.disabled)throw Error('Actual disabled '+JSON.stringify(s));
  if(clickable&&last.hover){await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});}
  if(clickable&&last.scroll){await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:last.scroll.x,y:last.scroll.y,deltaX:0,deltaY:last.scroll.delta});report.inputs.push({kind:'ordinary layout wheel',spec:s,scroll:last.scroll});save();}await sleep(90);
 }throw Error('Actual unreachable '+JSON.stringify(s)+' '+JSON.stringify(last));}
 async function click(s,label){
  // This whitelist cannot operate native select, modal, or any execution.
  assert(!s.selector.includes('select'));assert.notEqual(s.text,'取消工作');assert(!dispatchControls.filter(x=>x!=='确认此需求版本').includes(s.text));
  const initial=await find(s),stable=await stableHoverPoint({initial,measure:pt=>read(locate,s,pt),move:async pt=>{await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:pt.x,y:pt.y});}});
  await guard();const point=await read(locate,s,stable.point);assertFinalStablePoint(stable,point);
  const row={kind:label==='actual-local-v2-confirmation'?'authorized synthetic local user confirmation':'ordinary read-only navigation',label,spec:s,point:stable.point,geometry:{relocations:stable.relocations,stableMeasurements:2,finalHitTest:true},pressed:false,released:false};report.inputs.push(row);save();row.pressed=true;save();await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:stable.point.x,y:stable.point.y});await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:stable.point.x,y:stable.point.y});row.released=true;save();
 }
 async function shot(label){assert(/^[a-z0-9-]+$/.test(label));await guard();const file=join(output,label+'.png');assert(!existsSync(file));await app.screenshot(file);return{path:file,sha256:sha(readFileSync(file))};}
 async function check(){await guard();const a=await auditBusiness(phase);assert(a.ready);assert.equal(a.phase,phase);assert.deepEqual(a.protectedTables,baseline.protectedTables);assert.deepEqual(a.safetyCounts,baseline.safetyCounts);assert.equal(a.businessMutationProof.phase,phase);assert.equal(a.businessMutationProof.zeroTaskRunOrProvider,true);return a;}
 async function stage(id,fn){const row={id,state:'started',startedAt:new Date().toISOString()};report.steps.push(row);save();try{row.actual=await fn();row.state='observed-pass';row.endedAt=new Date().toISOString();save();return row.actual;}catch(e){row.state='observed-fail';row.error=String(e?.stack??e);row.endedAt=new Date().toISOString();report.error=row.error;save();try{await shot(id+'-failure');}catch{}throw e;}}
 function wantedState(k){return k==='control'||k==='B024'&&['B024-cancelled','both'].includes(phase)?'cancelled':k==='B022'&&['B022-confirmed','both'].includes(phase)?'confirmed':'draft';}
 async function ipc(k){const o=p[k];await guard();const w=await app.invoke('botWorks.get',o.scope);assert.equal(w.id,o.work.id);assert.equal(w.state,wantedState(k));assert.equal(w.run,null);assert.deepEqual(w.origin,o.work.origin);assert.equal(w.directoryId,o.work.directoryId);assert.deepEqual(w.requirement,o.work.requirement);
  if(w.state==='confirmed'){assert(w.confirmation);assert.equal(w.confirmation.revisionId,o.current.id);assert.equal(w.confirmation.requirementDigest,o.current.digest);}else assert.equal(w.confirmation,null);
  await guard();const history=await app.invoke('botWorks.requirementHistory',o.scope);assert.deepEqual(history,o.history);
  const exact=[];for(const rev of history){await guard();const item=await app.invoke('botWorks.requirementRevision',{...o.scope,revisionId:rev.id});assert.deepEqual(item,rev);exact.push({id:item.id,digest:item.digest,content:item.content});}
  await guard();const launches=await app.invoke('botWorks.launchHistory',o.scope);assert.deepEqual(launches,[]);
  return {work:w,history,exact,launches};
 }
 async function waitActualState(k,expected,prior){
  // The exact prior visible state may persist while the already clicked
  // user action commits. A wrong target, unexpected state, or IPC error
  // is not a retry condition and stops immediately.
  const o=p[k];return until(async()=>{await guard();const w=await app.invoke('botWorks.get',o.scope);assert.equal(w.id,o.work.id);assert.equal(w.run,null);assert.deepEqual(w.requirement,o.work.requirement);
   assert.deepEqual(w.origin,o.work.origin);assert([prior,expected].includes(w.state),'unexpected original Work state '+w.state);
   if(w.state===prior)assert.equal(w.confirmation,null);return w;},w=>w.state===expected,'exact actual transition '+k+' '+expected);
 }
 async function open(k){assert(!nativePending,'Native handoff unresolved; do not navigate');const o=p[k],proj=p.projects.find(x=>x.projectId===o.scope.projectId);assert(proj);
  const group=by('[data-testid="sidebar-bot-group"]',proj.teamName),initial=await read(locate,group);
  if(initial.count===0){await click(by('[data-testid="nav-home"]'),'navigate home only');const project='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(proj.projectId)+'] [data-testid="sidebar-project-toggle"][aria-expanded="false"]';const x=await read(locate,by(project));if(x.count===1)await click(by(project),'expand exact private project');}
  await click(group,'open exact existing team group '+k);await find(by('[data-testid="bot-group"] h1',proj.teamName),false);
  await click({selector:'[data-testid="bot-group"] .wy-bot-work-list button.wy-bot-row-link',childSelector:'strong',childText:o.work.requirement.title},'focus exact original Work '+k);await find(by('[data-testid="bot-group"] .wy-bot-work-detail h2',o.work.requirement.title),false);
  activeKey=k;
 }
 async function view(k,opts){assert.equal(activeKey,k);const v=await until(()=>read(readRequirementView),x=>x?.heading===p[k].work.requirement.title&&!!x.requirementHeading&&!!x.revisionNote,'exact original requirement '+k);return assertView(v,p,k,opts);}
 function markHandoff(kind,extra){const h={kind,actualApp:report.app,root:ROOT,performedByDriver:false,coordinateSpace:'Renderer viewport only, not native screen coords',createdAt:new Date().toISOString(),...extra};report.nativeHandoffs.push(h);nativePending=kind;save();return h;}
 async function openControl(){return stage('independent-cancelled-history-control',async()=>{await open('control');const rendered=await view('control',{state:'cancelled'});return {rendered,original:await ipc('control'),image:await shot('independent-cancelled-control'),business:await check(),scope:'Fixture pre-existing cancelled history view, not tested user cancellation'};});}
 async function openB022History(){assert(!reopened);assert.equal(phase,'baseline');return stage('b022-current-history-ready-for-real-native-choice',async()=>{await open('B022');await view('B022',{state:'draft'});await click(by(card+' button','历史'),'open original requirement history only');
  const actual=await until(()=>read(readRequirementView),x=>x?.selector?.options.length===2,'exact V1/V2 choice list');assertView(actual,p,'B022',{state:'draft',historyOpen:true});
  const position=await find(by(nativeSelect));const screenshot=await shot('b022-current-v2-history-choices');await check();
  return {rendered:actual,original:await ipc('B022'),image:screenshot,handoff:markHandoff('b022-select-real-old-v1',{requiredActualSystemAction:'Select old V1 using the real native dropdown, exact actual foreground app; do not use DOM/IPC',selector:nativeSelect,point:{x:position.x,y:position.y},oldValue:p.B022.old.id,expectedLabel:'V1',currentValue:''})};
 });}
 async function observeB022V1AfterNative(){assert.equal(nativePending,'b022-select-real-old-v1');assert.equal(phase,'baseline');return stage('b022-old-v1-visible-no-confirm-action-authority',async()=>{
  const v=await until(()=>read(readRequirementView),x=>x?.selector?.value===p.B022.old.id&&x?.requirementHeading==='需求确认稿 · V1','actual externally selected V1');assertView(v,p,'B022',{state:'draft',shown:'old',historyOpen:true});
  nativePending=null;b022OldObserved=true;const original=await ipc('B022'),image=await shot('b022-actual-old-v1-no-confirm');const position=await find(by(nativeSelect));
  return {rendered:v,original,image,business:await check(),handoff:markHandoff('b022-select-real-current-v2',{requiredActualSystemAction:'Return to current V2 using the real native dropdown; no simulated select',selector:nativeSelect,point:{x:position.x,y:position.y},expectedValue:'',expectedLabel:'当前 V2'})};
 });}
 async function observeB022V2AfterNative(){assert.equal(nativePending,'b022-select-real-current-v2');assert(b022OldObserved);return stage('b022-return-to-current-v2-exact-confirm-control',async()=>{
  const v=await until(()=>read(readRequirementView),x=>x?.selector?.value===''&&x?.requirementHeading==='需求确认稿 · V2','actual externally selected current V2');assertView(v,p,'B022',{state:'draft',historyOpen:true});nativePending=null;b022CurrentReturned=true;return {rendered:v,original:await ipc('B022'),image:await shot('b022-actual-returned-current-v2'),business:await check()};
 });}
 async function explicitLocalConfirmV2({perform=false}={}){assert.equal(perform,true);assert(!reopened&&b022CurrentReturned&&!nativePending&&activeKey==='B022'&&phase==='baseline');return stage('b022-local-ui-single-current-v2-confirmation-no-prepare',async()=>{
  await view('B022',{state:'draft',historyOpen:true});await check();await click(by(card+' button','确认此需求版本'),'actual-local-v2-confirmation');
  await waitActualState('B022','confirmed','draft');phase='B022-confirmed';const original=await ipc('B022');const render=await until(()=>read(readRequirementView),x=>x?.text?.includes('需求已确认')&&!x?.cardButtons?.some(b=>b.text==='确认此需求版本'),'current confirmation projection');assertView(render,p,'B022',{state:'confirmed',historyOpen:true});
  return {original,rendered:render,image:await shot('b022-local-confirmed-v2'),business:await check(),noPreparationOrRun:true,repeatedConfirmControlAbsent:true};
 });}
 async function prepareB024NativeCancellation(){assert(!reopened&&!nativePending&&['baseline','B022-confirmed'].includes(phase));return stage('b024-exact-draft-ready-for-real-system-cancel-confirmation',async()=>{
  await open('B024');const render=await view('B024',{state:'draft'}),original=await ipc('B024');const position=await find(nativeCancel);const screenshot=await shot('b024-original-uncancelled-draft');
  return {rendered:render,original,image:screenshot,business:await check(),handoff:markHandoff('b024-actual-cancel-modal-confirm',{requiredActualSystemAction:'Use actual authorized foreground app to click 取消工作 and acknowledge its exact native confirmation once. Do not use CDP Page.handleJavaScriptDialog, hidden RPC or programmatic DOM.',selector:nativeCancel.selector,text:nativeCancel.text,point:{x:position.x,y:position.y},expectedNativeMessage:'取消此未受理 Work？原需求和历史会保留。',workId:p.B024.work.id,revisionId:p.B024.work.requirement.id})};
 });}
 async function observeB024CancelledAfterNative(){assert.equal(nativePending,'b024-actual-cancel-modal-confirm');return stage('b024-actual-confirmed-draft-cancelled-original-no-run',async()=>{
  await waitActualState('B024','cancelled','draft');phase=phase==='B022-confirmed'?'both':'B024-cancelled';const original=await ipc('B024');
  const v=await until(()=>read(readRequirementView),x=>x?.text?.includes('已取消')&&!x?.cardButtons?.some(b=>b.text==='取消工作'),'actual cancelled original UI');assertView(v,p,'B024',{state:'cancelled'});nativePending=null;b024CancelledObserved=true;
  return {rendered:v,original,image:await shot('b024-actual-cancelled-original'),business:await check(),noNewWorkOrRequest:true};
 });}
 async function observeB024Reopened(){assert(reopened&&!nativePending&&['B024-cancelled','both'].includes(phase));return stage('b024-reopened-same-original-cancelled-no-continue',async()=>{
  await open('B024');const rendered=await view('B024',{state:'cancelled'}),original=await ipc('B024');
  await click(by(card+' button','历史'),'read retained original cancelled history only');const history=await until(()=>read(readRequirementView),x=>x?.selector?.options.length===1,'cancelled history one original revision');assertView(history,p,'B024',{state:'cancelled',historyOpen:true});b024ReopenedObserved=true;
  return {rendered,original,history,image:await shot('b024-reopened-same-original-cancelled'),business:await check(),newRequestRequired:true,noExposedContinueAction:true};
 });}
 function finish({complete=false}={}){if(complete){assert(!nativePending&&!report.error);if(reopened)assert(b024ReopenedObserved);else assert(b022OldObserved&&b022CurrentReturned&&b024CancelledObserved);}report.complete=complete;report.completedLocalObservations={b022OldObserved,b022CurrentReturned,b024CancelledObserved,b024ReopenedObserved};report.nativePending=nativePending;report.endedAt=new Date().toISOString();save();return report;}
 return {openControl,openB022History,observeB022V1AfterNative,observeB022V2AfterNative,explicitLocalConfirmV2,prepareB024NativeCancellation,observeB024CancelledAfterNative,observeB024Reopened,finish,getPhase:()=>phase};
}
