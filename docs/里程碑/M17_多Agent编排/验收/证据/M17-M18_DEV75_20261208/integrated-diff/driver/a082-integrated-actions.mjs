// A082 step2 actual packaged App, fixed independently sealed integrated local Git version.
// No process launch, no network, no listener, no PTY, no native dropdown, no keyboard,
// no business RPC mutation. All UI actions are actual ordinary read-only navigation clicks.
import assert from 'node:assert/strict';
import {readFileSync,realpathSync,statSync,writeFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {expression,locate,stableHoverPoint,assertFinalStablePoint} from './a082-geometry.mjs';
export const ROOT='/private/tmp/willyou-a082-integrated-dev72-w5crbG';
export const DATA=join(ROOT,'userData'),HOME=join(ROOT,'home');
export const APP='/private/tmp/willyou-bot-development.g3HVpS/DEV72-release/mac-arm64/WillYou.app';
export const ASAR='642a2df7fac88623f81e0b5ed2b78de19cbd60e59abe574dc95a322677b03b62';
export const BUSINESS_HASH='7361d146dc200e51b58f7b5ed8dd8970603e59c94ec85fde0f271803727f28c6';
export const GIT_HASH='8e0372733f7402cdcfd74604c77c8c3b9b7ab458e1ad85ed8840dafed0f29684';
export const DB_HASH='c0673d69c9d79610febc890a5c74749f7a9f5a61b13f62da4d357e97c39284a3';
const scope=Object.freeze({projectId:'6237d15e-180c-486d-b347-1e152b17a2ed',teamId:'843f9a41-7a35-411b-a5e0-0e04f39ca18d',workId:'8b7e5eca-7dc9-4689-8a9b-18411a9caf51',workRunId:'e8d69799-7b95-4ea5-8792-959ffe1f5137'});
const exactRef=Object.freeze({artifactId:'78675d56-7cb2-4831-8194-19e272ec742c',versionId:'4ed652cb-0069-4ec8-beea-5f9b9faa6e31',ordinal:1,digest:'04a35dd46a0da9842ef65ed9000d420ead8034d8969d53b9d662cbbe0be3baca'});
const base='afd05afe5cfe1a445f588629984d08b94729baea',head='6d3bb66e3992d97f63ddd09f05a04a70ab99bdb1',sourceTask='ed99e99c-d625-4e31-b246-f004cbe32ed5';
const parents=Object.freeze(['cf876eb25d40e4eda694dd0c9023a00d6f3e3627','268daf25965a998855262deed8722a0a64a236eb']);
const paths=Object.freeze(['integration.txt','local.txt','service.txt']);
const expected=Object.freeze({'local.txt':'A082-PRIVATE-SOURCE-ONE-EXACT\n','service.txt':'A082-PRIVATE-SOURCE-TWO-EXACT\n','integration.txt':'A082-PRIVATE-INTEGRATED-FILE-EXACT\n'});
const team='A082 原集成团队',title='A082 实际两来源集成 Work';
const sha=v=>createHash('sha256').update(v).digest('hex'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const by=(selector,text)=>({selector,...(text===undefined?{}:{text})});
const pane='[data-testid="bot-artifact-diff"]';
function ownedDir(path){assert(typeof path==='string'&&path.startsWith(ROOT+'/')&&realpathSync(path)===path&&statSync(path).isDirectory());return path;}
export function validatePrecondition(d){
 assert.deepEqual(d.runScope,scope);assert.deepEqual(d.integratedRef,exactRef);assert.equal(d.integratedArtifact.nodeKey,'integrate');assert.equal(d.integratedArtifact.source.taskId,sourceTask);
 assert.equal(d.integratedArtifact.gitProof.baseCommit,base);assert.equal(d.integratedArtifact.gitProof.commitSha,head);assert.deepEqual(d.sourceCommits,parents);
 assert.equal(d.actualIntegratedNode,'integrate');assert.equal(d.workTitle,title);assert.equal(d.teamName,team);assert.equal(d.privateData,DATA);assert.equal(d.home,HOME);
 assert.equal(d.pause.state,'paused');assert.equal(d.actualProviderCalls,0);assert.equal(d.actualNativeModelProcesses,0);assert.equal(d.actualAppLaunches,0);
 assert(d.safe&&Object.values(d.safe).every(x=>x===0));assert.equal(d.carrierLog.length,4);assert(d.carrierLog.every(x=>x.exit.code===0&&x.exit.signal===null&&x.exit.state==='stopped'));
 assert.deepEqual(d.patches.map(x=>x.path).sort(),paths);for(const x of d.patches){assert.equal(x.patch.afterText,expected[x.path]);assert.equal(x.patch.beforeText,'');}
 for(const x of d.actualGit){ownedDir(x.workspace.path);assert(x.workspace.path.startsWith(HOME+'/.willyou/worktrees/'));assert(x.workspace.repo_root.startsWith(DATA+'/'));}
 return true;
}
// Read-only actual rendered diff and actual displayed component input. No
// React/store modification; props only for one exact benign file from this root.
export function observeDiff(selector,which){
 const node=document.querySelector(selector);if(!node||!node.getClientRects().length)return null;
 const visibleText=[],shadowText=[],edit=[],props=[],seen=new Set();
 const visible=e=>{const r=e.getBoundingClientRect();return e.getClientRects().length&&r.width>0&&r.height>0&&r.right>0&&r.bottom>0&&r.left<innerWidth&&r.top<innerHeight;};
 const elements=[node,...node.querySelectorAll('*')];
 function walk(root){for(const e of root.querySelectorAll('*')){
   if(e.shadowRoot){const ss=[...e.shadowRoot.querySelectorAll('*')].filter(x=>!['STYLE','SCRIPT'].includes(x.tagName)&&x.children.length===0&&visible(x)).map(x=>x.textContent);shadowText.push(...ss);walk(e.shadowRoot);}
   if(e.matches('textarea,input,[contenteditable=true],[aria-readonly=false]'))edit.push({tag:e.tagName,editable:e.getAttribute('contenteditable')});
   if(e.children.length===0&&!['STYLE','SCRIPT'].includes(e.tagName)&&visible(e))visibleText.push(e.textContent);
 }}
 walk(node);
 for(const el of elements){const key=Object.getOwnPropertyNames(el).find(k=>k.startsWith('__reactFiber$'));let f=key?el[key]:null;
  for(let i=0;f&&i<35;i++,f=f.return){const p=f.memoizedProps;if(p?.path===which&&typeof p.patch==='string'&&typeof p.before==='string'&&typeof p.after==='string'){
   const item={path:p.path,patch:p.patch,before:p.before,after:p.after};const k=JSON.stringify(item);if(!seen.has(k)){seen.add(k);props.push(item);}
  }}
 }
 const headings=[...node.querySelectorAll('.agent-diff-file-heading')].map(button=>({title:button.querySelector('[title]')?.title,expanded:button.getAttribute('aria-expanded'),added:button.querySelector('.added')?.getAttribute('aria-label'),removed:button.querySelector('.removed')?.getAttribute('aria-label')}));
 const selected=[...node.querySelectorAll('[aria-label="改动文件"] > button')].map(button=>({title:button.querySelector('[title]')?.title,current:button.getAttribute('aria-current')}));
 const save=[...node.querySelectorAll('button')].map(b=>({title:b.title,label:b.getAttribute('aria-label'),text:b.textContent})).filter(b=>[b.title,b.label,b.text].some(s=>/保存|Save/i.test(s??'')));
 return {title:node.querySelector('.agent-diff-toolbar strong')?.textContent,sourceTitle:node.querySelector('.agent-diff-message[title]')?.title,source:node.querySelector('.agent-diff-message[title]')?.textContent,footer:node.querySelector('footer')?.textContent,headings,selected,visibleText:visibleText.join(''),shadowText:shadowText.join(''),props,edit,save,alerts:[...node.querySelectorAll('[role=alert]')].map(x=>x.textContent),tabs:[...document.querySelectorAll('[aria-label="工作面板"] [role=tab]')].map(x=>({text:x.textContent,selected:x.getAttribute('aria-selected')}))};
}
export async function runA082IntegratedUi({app,precondition,output,runGuard,auditBusiness}){
 validatePrecondition(precondition);ownedDir(output);assert(typeof runGuard==='function'&&typeof auditBusiness==='function');
 assert(app&&typeof app.evaluate==='function'&&typeof app.cdp==='function'&&typeof app.invoke==='function');
 const resultPath=join(output,'a082-integrated-ui-result.json');assert(!existsSync(resultPath));
 const report={caseId:'M17-A082 step2 actual independent integration candidate diff',source:'DEV72 real packaged App',asar:ASAR,data:DATA,home:HOME,steps:[],inputs:[],startedAt:new Date().toISOString(),actualNativeModelProcesses:0,networkRequests:0,terminalActions:0,keyboardInputs:0,businessMutations:0,exactIntegratedRef:exactRef,exactSources:parents};
 const save=()=>writeFileSync(resultPath,JSON.stringify(report,null,2)+'\n',{mode:0o600});save();
 let target;
 const guard=async()=>{assert.equal(await runGuard(),true);const t=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(t.targetId,target.targetId);assert.equal(t.url,target.url);assert.equal(t.type,'page');};
 const read=async(fn,...args)=>{await guard();return app.evaluate(expression(fn,...args));};
 async function until(fn,pred,label){const end=Date.now()+18000;let last;while(Date.now()<end){await guard();last=await fn();if(pred(last))return last;await sleep(80);}throw Error('Actual bounded '+label+' missing: '+JSON.stringify(last)?.slice(0,500));}
 async function find(s,clickable=true){
  let last;const end=Date.now()+15000;while(Date.now()<end){
   last=await read(locate,s);if(last.count>1)throw Error('Actual ambiguous control '+JSON.stringify(s));if(last.count===1&&(!clickable||last.clickable))return last;
   if(last.disabled)throw Error('Actual disabled control '+JSON.stringify(s));
   if(clickable&&last.hover){await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});}
   if(clickable&&last.scroll){await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:last.scroll.x,y:last.scroll.y,deltaX:0,deltaY:last.scroll.delta});report.inputs.push({kind:'read-only layout wheel',spec:s,scroll:last.scroll});save();}
   await sleep(90);
  }throw Error('Actual control not reachable '+JSON.stringify(s)+' '+JSON.stringify(last));
 }
 async function click(s,label){
   const p=await find(s),trace=[];
   const stable=await stableHoverPoint({initial:p,measure:pt=>read(locate,s,pt),move:async pt=>{await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:pt.x,y:pt.y});},onSample:a=>trace.push(a)});
   await guard();const final=await read(locate,s,stable.point);assertFinalStablePoint(stable,final);
   const r={kind:'actual single ordinary view control',label,spec:s,point:stable.point,geometry:{relocations:stable.relocations,stableMeasurements:2,finalHitTest:true},pressed:false,released:false};report.inputs.push(r);save();
   r.pressed=true;save();await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:stable.point.x,y:stable.point.y});await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:stable.point.x,y:stable.point.y});r.released=true;save();
 }
 async function screenshot(name){assert(/^[a-z0-9-]+$/.test(name));await guard();const path=join(output,name+'.png');assert(!existsSync(path));await app.screenshot(path);return {path,sha256:sha(readFileSync(path))};}
 async function check(){await guard();const a=await auditBusiness();assert.equal(a.hash,BUSINESS_HASH);assert.equal(a.gitHash,GIT_HASH);assert.deepEqual(a.counts,precondition.counts);return a;}
 async function stage(id,fn){const row={id,state:'started',startedAt:new Date().toISOString()};report.steps.push(row);save();try{row.actual=await fn();row.state='observed-pass';row.endedAt=new Date().toISOString();save();return row.actual;}catch(e){row.state='observed-fail';row.error=String(e?.stack??e);row.endedAt=new Date().toISOString();save();throw e;}}
 const request={scope,ref:exactRef};
 async function checkExactIpc(){
   await guard();const artifact=await app.invoke('botExecution.artifact',request);
   assert.deepEqual(artifact.ref,exactRef);assert.equal(artifact.current,true);assert.equal(artifact.nodeKey,'integrate');assert.equal(artifact.source.taskId,sourceTask);
   assert.deepEqual(artifact.gitProof,precondition.integratedArtifact.gitProof);assert.equal(sha(artifact.markdown),exactRef.digest);
   assert.deepEqual(artifact.inputs,precondition.integratedArtifact.inputs);assert.deepEqual(artifact.inputs.map(x=>x.artifact),precondition.sourceRefs);
   const files=await app.invoke('botExecution.artifactDiffFiles',{...request,offset:0});assert.deepEqual(files,precondition.files);
   const patches={};
   for(const path of paths){await guard();const p=await app.invoke('botExecution.artifactDiffPatch',{...request,path});const original=precondition.patches.find(x=>x.path===path).patch;assert.deepEqual(p,original);assert.equal(p.beforeText,'');assert.equal(p.afterText,expected[path]);patches[path]=p;}
   return {artifact,files,patches,readonlyIpc:true,business:await check()};
 }
 function exactDiff(o){
   assert(o);assert.equal(o.title,'成果 V1 · 原版本差异（只读）');assert.equal(o.sourceTitle,base+' → '+head);assert(o.source.includes(sourceTask));assert(o.source.includes(base.slice(0,12))&&o.source.includes(head.slice(0,12)));
   assert(o.footer.includes('只读'));assert.deepEqual(o.alerts,[]);assert.deepEqual(o.edit,[]);assert.deepEqual(o.save,[]);assert(o.tabs.some(t=>t.text==='差异'&&t.selected==='true'));
   assert.deepEqual(o.headings.map(x=>x.title).sort(),paths);assert(o.headings.every(x=>x.added==='新增 1 行'&&x.removed==='删除 0 行'));
 }
 try{
   assert.equal(await runGuard(),true);target=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(target.url,'file://'+APP+'/Contents/Resources/app.asar/out/renderer/index.html');assert.equal(target.type,'page');
   report.app={pid:app.processId,target};save();
   const baseline=await stage('A082-integrated-exact-authority-three-real-source-bytes-startup',checkExactIpc);
   await stage('A082-real-group-original-integrated-result-row',async()=>{
     const group=by('[data-testid="sidebar-bot-group"]',team);const original=await read(locate,group);
     if(original.count===0){await click(by('[data-testid="nav-home"]'),'show existing project sidebar only');const project='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(scope.projectId)+'] [data-testid="sidebar-project-toggle"][aria-expanded="false"]';const expand=await read(locate,by(project));if(expand.count===1)await click(by(project),'expand exact already-existing private project');}
     await click(group,'original project team group');
     await find(by('[data-testid="bot-group"] h1',team),false);
     await click({selector:'[data-testid="bot-group"] .wy-bot-work-list button.wy-bot-row-link',childSelector:'strong',childText:title},'focus original paused actual Work');
     await find(by('[data-testid="bot-group"] .wy-bot-work-detail h2',title),false);
     await click(by('[data-testid="bot-group"] nav[aria-label="团队工作四页签"] button[role="tab"]','成果'),'open original true results Pane');
     await find(by('[data-testid="bot-group"] .wy-bot-work-pane h3','成果与精确版本'),false);
     await click({selector:'[data-testid="bot-group"] .wy-bot-work-pane button.wy-bot-row-link',contains:'V1 · '+exactRef.digest.slice(0,15),childSelector:'strong',childText:'out · document'},'select actual integrated node exact artifact version/hash (not source1/source2)');
     const info=await until(()=>read(()=>{const select=[...document.querySelectorAll('.wy-bot-work-pane label select')].find(e=>(e.closest('label')?.querySelector(':scope > span')?.textContent??'').trim()==='精确成果版本');return select?{value:select.value,options:[...select.options].map(o=>({value:o.value,label:o.textContent}))}:null;}),v=>v?.value===exactRef.versionId,'actual selected current exact version');
     assert.equal(info.options.length,1);assert(info.options[0].label.includes(exactRef.digest.slice(0,12)));const seen=await read((id,digest)=>[...document.querySelectorAll('.wy-bot-work-pane small')].some(e=>e.getClientRects().length&&e.textContent.includes(id)&&e.textContent.includes(digest)),sourceTask,exactRef.digest);assert(seen);
     return {actualVersion:info,actualSourceTaskVisible:true,screenshot:await screenshot('a082-integrated-original-artifact'),business:await check()};
   });
   await stage('A082-real-original-integrated-readonly-diff-pane',async()=>{
     await click(by('.wy-bot-work-pane button','查看成果 V1 原版本差异（只读）'),'actual original integrated Git diff button');
     const initial=await until(()=>read(observeDiff,pane,'integration.txt'),o=>o&&o.sourceTitle===base+' → '+head&&o.headings.length===3&&!o.alerts.length,'actual original integrated diff panel');
     exactDiff(initial);
     await click(by(pane+' button[aria-label="显示改动文件"]'),'actual original diff file list reveal');
     await until(()=>read(()=>[...document.querySelectorAll('[data-testid="bot-artifact-diff"] nav[aria-label="改动文件"] button')].filter(e=>e.getClientRects().length).length),n=>n===3,'actual three exact diff file rows');
     return {initial,screenshot:await screenshot('a082-integrated-diff-three-files'),business:await check()};
   });
   for(const path of paths)await stage('A082-real-integrated-diff-file-'+path.replace('.txt',''),async()=>{
     const control={selector:pane+' nav[aria-label="改动文件"] button',childSelector:'[title]',childTitle:path};
     await click(control,'show exact integrated diff original file '+path);
     const o=await until(()=>read(observeDiff,pane,path),v=>v&&v.headings.some(x=>x.title===path&&x.expanded==='true')&&v.selected.some(x=>x.title===path&&x.current==='true')&&v.props.some(q=>q.after===expected[path])&&(v.visibleText+v.shadowText).includes(expected[path].trim()),'actual exact displayed integrated file patch '+path);
     exactDiff(o);assert.equal(o.headings.filter(x=>x.expanded==='true').length,1);
     const q=o.props.find(x=>x.path===path&&x.after===expected[path]);assert(q);assert.equal(q.before,'');assert.equal(q.patch,baseline.patches[path].patch);assert(q.patch.includes('+'+expected[path].trim()));
     return {path,actualContent:o,rawPatch:baseline.patches[path],physicalBytesSha256:sha(q.after),screenshot:await screenshot('a082-integrated-'+path.replace('.txt','')),business:await check()};
   });
   await stage('A082-final-integrated-readonly-and-original-physical-git-unchanged',checkExactIpc);
   report.complete=true;
 }catch(e){report.failure=String(e?.stack??e);try{await guard();report.failureScreenshot=await screenshot('a082-integrated-driver-failure');}catch(error){report.failureScreenshotUnavailable=String(error);}throw e;}
 finally{report.endedAt=new Date().toISOString();save();}
 return report;
}
