import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync,spawn} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,statSync,renameSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {expression,locate,stableHoverPoint,assertFinalStablePoint} from './geometry.mjs';

const root=realpathSync(dirname(process.argv[1]));assert.equal(root,'/private/tmp/willyou-dev109-b023.1NnA0Y');assert.equal(lstatSync(root).mode&0o077,0);
assert.equal(typeof WebSocket,'function');assert.equal(typeof fetch,'function');
const read=p=>JSON.parse(readFileSync(p,'utf8')),sha=v=>createHash('sha256').update(v).digest('hex'),hash=p=>sha(readFileSync(p));
const input=read(join(root,'package-input.json'));assert.equal(input.root,root);assert.equal(input.releaseName,'DEV108-release');assert.equal(input.sourceName,'DEV108-source');assert.equal(input.sourcePaths,378);
assert.equal(input.manifestSHA256,'4aa1581e67dc92b8491004bad20acf64ba0f938147a99e05738fb316ce09bf5d');
assert.equal(input.asarSHA256,'e5a866a38c4ecde634253a9e44f4f79551b511a378dd5715c545e91490277140');
assert.equal(input.executableSHA256,'7ce90ea66bf89d7dc179cb59ffd205c85a35abcbd045926bc5e5537b5384cb09');
const common=realpathSync(input.common);assert.equal(common,'/private/tmp/willyou-bot-development.g3HVpS');
const source=realpathSync(join(common,input.sourceName)),manifest=realpathSync(join(common,input.sourceName+'-manifest.json')),
 appPath=realpathSync(join(common,input.releaseName,'mac-arm64','WillYou.app')),exe=realpathSync(join(appPath,'Contents/MacOS/WillYou')),
 asar=realpathSync(join(appPath,'Contents/Resources/app.asar'));
function verifyPackage(){assert.equal(hash(asar),input.asarSHA256);assert.equal(hash(exe),input.executableSHA256);assert.equal(hash(manifest),input.manifestSHA256);
 assert.equal(hash(join(appPath,'Contents/Resources/native/willyou-files')),input.nativeFilesSHA);assert.equal(hash(join(appPath,'Contents/Resources/native/willyou-process-identity')),input.nativeProcessIdentitySHA);}
verifyPackage();
const f=read(join(root,'fixture-result.json')),fixtureExec=read(join(root,'fixture-execution.json'));
assert.equal(fixtureExec.exit,0);assert.equal(hash(join(root,'fixture-result.json')),fixtureExec.fixtureResultSHA);assert.equal(hash(join(root,'fixture.test.ts')),fixtureExec.fixtureSourceSHA);
const data=realpathSync(join(root,'userData')),db=realpathSync(join(data,'smartdd.db')),home=realpathSync(join(root,'actual-ui-home')),tmp=realpathSync(join(root,'actual-ui-tmp')),out=join(root,'actual');
function fileId(p){const s=statSync(p,{bigint:true});return {dev:String(s.dev),ino:String(s.ino)};}
assert.equal(data,f.physicalData);assert.deepEqual(fileId(data),f.dataIdentity);assert.deepEqual(fileId(db),fixtureExec.dbIdentity);assert.equal(hash(db),fixtureExec.dbSHA);
assert(!existsSync(db+'-wal')&&!existsSync(db+'-shm'));
assert(!existsSync(out));
assert.equal(f.counts.workRuns,0);assert.equal(f.counts.attempts,0);assert.equal(f.counts.admissions,0);assert.equal(f.counts.nativeProbes,0);assert.equal(f.counts.providers,0);assert.equal(f.counts.secrets,0);assert.equal(f.counts.activeNative,0);
assert.equal(f.cases.length,3);assert(f.sources.every(s=>s.terminal));assert(f.cases.filter(c=>c.label!=='M').every(c=>c.history.length===1&&c.history[0].state==='prepared'&&c.history[0].run===null&&!c.history[0].receipt&&c.history[0].checks.filter(x=>x.key!=='goal-and-plan').every(x=>x.state==='needs-confirmation'&&x.evidence.length===0)));
assert(Date.now()<f.createdAt+f.ttlMs-120000,'Original historical preparation requires its actual unexpired window; do NOT alter clock or old receipt');
const cases=Object.fromEntries(f.cases.map(c=>[c.label,c])),projects=Object.fromEntries(f.projects.map(p=>[p.label,p]));
const rule=f.selectedPackage,pa=join(rule.root,rule.requiredAttachment),quarantine=join(root,'evidence','owned-temporary-attachment');
function attachmentFacts(){const d=lstatSync(rule.root);assert(d.isDirectory()&&!d.isSymbolicLink()&&realpathSync(rule.root)===rule.root&&rule.root.startsWith(data+'/bot-methods/'));assert.equal(rule.requiredAttachment,'CHECKS.md');assert.equal(rule.root,join(data,'bot-methods',rule.key,rule.digest));
 const names=readdirSync(rule.root).sort();return Object.fromEntries(names.map(n=>{const p=join(rule.root,n),s=lstatSync(p,{bigint:true});assert(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1n&&realpathSync(p)===p);return [n,{sha:hash(p),dev:String(s.dev),ino:String(s.ino),size:String(s.size)}];}));}
const originalAttachmentFacts=attachmentFacts();assert.deepEqual(Object.fromEntries(Object.entries(originalAttachmentFacts).map(([n,v])=>[n,v.sha])),rule.files);
assert.equal(originalAttachmentFacts[rule.requiredAttachment].sha,rule.attachmentSHA);assert(!existsSync(quarantine));
const renderer='file://'+join(appPath,'Contents/Resources/app.asar/out/renderer/index.html');
const by=(selector,text)=>({selector,...(text===undefined?{}:{text})}),button=(text,scope='')=>by((scope?scope+' ':'')+'button',text),field=(label,selector='input',scope='')=>({selector:(scope?scope+' ':'')+selector,label});
const sid=(p)=>'[data-testid=sidebar-project][data-project-id='+JSON.stringify(p.projectId)+']';
const groupRow=c=>({selector:'.wy-bot-work-list button',contains:c.title});
const launchCard='.wy-bot-card';
const memberRow=p=>({selector:'.wy-bot-member-grid button',childTitle:p.workerId,childSelector:'small[title]'});
const sopField=field('SOP.md · 工作步骤与协作规范','textarea','.wy-bot-editor');
const launchBtns=['确认启动','撤回准备','按原拒绝收据重新预检','运行启动预检'];
const pin={db:fileId(db),data:fileId(data)};
if(process.argv[2]==='--plan'){
 for(const c of f.cases){for(const s of [by(sid(projects[c.label])),groupRow(c),by('[role=tab]','计划'),button('确认启动',launchCard)])new Function('return '+expression(locate,s));}
 new Function('return '+expression(locate,memberRow(projects.D)));new Function('return '+expression(locate,sopField));new Function('return '+expression(readField,sopField));new Function('return '+expression(readCard));new Function('return '+expression(markerValue,'test-only-key'));
 console.log(JSON.stringify({schema:1,sourcePaths:input.sourcePaths,manifest:input.manifestSHA256,asar:input.asarSHA256,exe:input.executableSHA256,root,steps:['M actual exact selected method CHECKS.md physical removal -> actual true user preflight -> original rejection/UI and no Run -> restore same attachment bytes/inode -> true UI re-preflight bound only after original rejection; still blocked by native auth','D actual UI edits exact independent team worker SOP -> old prepared receipt still historical -> real UI accepts once -> actual current configuration drift rejection, exact original receipt, no Run, query only','U independent real temporary SQLite reservation 0mutation while real UI clicks 确认启动, no terminal reply/pending own key -> lock release read-only original remains prepared -> actual UI query original only -> read-only original queries same key -> confirmed prepared may withdraw to close safely'],noAuthNoExternal:true,fixtureCounts:f.counts,actualAppLaunched:false,requiredNativeQualification:'NOT PRESENT, NOT simulated by actual App',boundary:'Known lock fault may prove no terminal response only; NOT postcommit lost accepted response. Original DEV08 controlled I separately supplies actual persistence under lost ACK.'},null,2));
 process.exit(0);
}
assert(process.argv[2]==='--run-owned-b023'&&process.env.WY_DEV109_B023_ACTUAL==='approved-exact-owned-offline-b023');
for(const name of Object.keys(process.env))if(!['PATH','LANG','LC_ALL','TZ','TMPDIR'].includes(name))delete process.env[name];
mkdirSync(out,{mode:0o700});for(const p of ['config','data','cache','tmp'])mkdirSync(join(home,p),{mode:0o700,recursive:true});
const result={schema:1,kind:'M18-B023 actual packaged negative E with isolated independent controlled dormant histories, complete real local official package before deliberate physical fault, no actual Native/Provider/authorization',root,manifest:input.manifestSHA256,asar:input.asarSHA256,exe:input.executableSHA256,startedAt:new Date().toISOString(),fixtureScope:f.scope,initialCounts:f.counts,steps:[],inputs:[],nativeQualificationProven:false,realProvidersIssued:0,screenshots:[],locks:[]};
const save=()=>writeFileSync(join(out,'result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});
save();
const {openElectron,pause}=await import(pathToFileURL(join(source,'scripts/lib/electron-harness.mjs')).href);
let app,target,owner,stage='boot',activeLock=null,moved=false;
function ps(pid){try{return execFileSync('/bin/ps',['-p',String(pid),'-o','pid=,lstart=,comm='],{encoding:'utf8',timeout:5000}).trim();}catch{return null;}}
async function guard(){assert(app&&target&&owner);assert.equal(ps(app.processId),owner);const v=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(v.targetId,target.targetId);assert.equal(v.url,renderer);assert.equal(await app.evaluate('location.href'),renderer);assert.deepEqual(fileId(data),pin.data);assert.deepEqual(fileId(db),pin.db);}
async function obs(fn,...args){await guard();return app.evaluate(expression(fn,...args));}
async function invoke(name,...args){assert(['botTeams.team','botWorks.launchHistory','botWorks.launchReceipt','botPlans.current','capabilities.managedList','agentTasks.list'].includes(name),'READ-ONLY OBSERVATION ONLY');await guard();return app.invoke(name,...args);}
async function until(fn,accept,label,max=16000){const end=Date.now()+max;let v;while(Date.now()<end){await guard();v=await fn();if(accept(v))return v;await pause(140);}throw Error('Actual result timed out: '+label);}
async function waitControl(s){return until(()=>obs(locate,s),v=>v?.found&&v?.count===1,'exact control '+JSON.stringify(s));}
async function shown(text){return until(()=>obs(t=>document.body.innerText.includes(t),text),Boolean,'visible '+text);}
async function shot(label){await guard();const path=join(out,label+'.png');await app.screenshot(path);result.screenshots.push({label,file:label+'.png',sha256:hash(path)});save();}
async function reveal(s){
 let old=null,since=0,v;const end=Date.now()+24000;
 while(Date.now()<end){v=await obs(locate,s);
  if(v.clickable){if(old?.clickable&&Math.abs(old.x-v.x)<1&&Math.abs(old.y-v.y)<1){if(!since)since=Date.now();if(Date.now()-since>=250)return v;}else since=0;old=v;await pause(130);continue;}
  old=null;since=0;
  if(v.scroll&&!v.disabled){await guard();result.inputs.push({stage,kind:'wheel',selector:s,host:v.scroll.host,x:v.scroll.x,y:v.scroll.y,delta:v.scroll.delta});save();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:v.scroll.x,y:v.scroll.y,deltaX:0,deltaY:v.scroll.delta});await pause(180);}else if(v.hover&&Number.isFinite(v.x)&&Number.isFinite(v.y)){await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:v.x,y:v.y});await pause(130);}else await pause(150);
 }
 throw Error('Exact control unavailable: '+JSON.stringify(s)+' '+JSON.stringify(v));
}
async function prepareClick(s){
 const v=await reveal(s);assert.notEqual(v.tag,'SELECT','No native selectors or system input permitted in this driver');
 const stable=await stableHoverPoint({initial:v,measure:p=>obs(locate,s,p),move:async p=>{await guard();return app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});}});
 assertFinalStablePoint(stable,await obs(locate,s,stable.point));return {selector:s,stable};
}
async function pressPrepared({selector:s,stable}){
 assertFinalStablePoint(stable,await obs(locate,s,stable.point));const p=stable.point;
 result.inputs.push({stage,kind:'real-ui-click',selector:s,point:p});save();await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',x:p.x,y:p.y,button:'left',clickCount:1});await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:p.x,y:p.y,button:'left',clickCount:1});
}
async function click(s){return pressPrepared(await prepareClick(s));}
function readField(s){const es=[...document.querySelectorAll(s.selector)].filter(e=>e.closest('label')?.querySelector(':scope > span')?.textContent?.trim()===s.label);const el=es.length===1?es[0]:null;return el?{value:el.value,active:el===document.activeElement,tag:el.tagName,selectionStart:el.selectionStart,selectionEnd:el.selectionEnd}:null;}
async function fill(s,text){assert(typeof text==='string'&&text.length>0);await click(s);const a=await obs(readField,s);assert(a?.active&&['INPUT','TEXTAREA'].includes(a.tag),'actual intended input must be focused');
 await guard();await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',modifiers:4,key:'a',code:'KeyA',windowsVirtualKeyCode:65,nativeVirtualKeyCode:0,commands:['selectAll']});await guard();await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',modifiers:4,key:'a',code:'KeyA',windowsVirtualKeyCode:65,nativeVirtualKeyCode:0});
 const selected=await obs(readField,s);assert(selected?.active&&selected.selectionStart===0&&selected.selectionEnd===selected.value.length);
 result.inputs.push({stage,kind:'real-ui-text',selector:s,textBytes:Buffer.byteLength(text),sha256:sha(text)});save();await guard();await app.cdp('Input.insertText',{text});await until(()=>obs(readField,s),v=>v?.value===text,'actual text readback');
}
function readCard(){const all=[...document.querySelectorAll('.wy-bot-card')].filter(p=>p.querySelector('h3')?.textContent==='启动前核验');if(all.length!==1)return null;const el=all[0];return {text:el.innerText,ids:[...el.querySelectorAll('small[title]')].map(e=>e.title),buttons:[...el.querySelectorAll('button')].map(b=>({text:b.innerText.trim(),disabled:b.disabled})),checks:[...el.querySelectorAll('.wy-bot-checklist')].map(list=>({visible:!!list.getClientRects().length,rows:[...list.children].map(row=>({text:row.innerText,state:row.querySelector('[data-state]')?.getAttribute('data-state')}))}))};}
const card=()=>obs(readCard),waitCard=()=>until(card,x=>!!x,'actual launch panel');
const activeButtons=x=>x.buttons.filter(b=>!b.disabled).map(b=>b.text);
function markerValue(key){return localStorage.getItem(key);} // observation only; never set/remove storage.
const storageKey=c=>'wy-bot-launch-original:'+c.scope.projectId+':'+c.scope.teamId+':'+c.workId,marker=c=>obs(markerValue,storageKey(c));
const sql=q=>{assert.deepEqual(fileId(db),pin.db);const raw=execFileSync('/usr/bin/sqlite3',['-readonly','-json',db,q],{encoding:'utf8',timeout:10000}).trim();return raw?JSON.parse(raw):[];};
const literal=t=>"'"+String(t).replaceAll("'","''")+"'";
const query={workRuns:'SELECT count(*) n FROM bot_work_runs',allAgentTasks:'SELECT count(*) n FROM agent_tasks',allCapabilityRuns:'SELECT count(*) n FROM capability_runs',activeNative:'SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL',openAgentTurns:"SELECT count(*) n FROM agent_turns WHERE status IN ('dispatching','started')",attempts:'SELECT count(*) n FROM bot_execution_attempts',delegations:'SELECT count(*) n FROM agent_delegations',secrets:'SELECT count(*) n FROM app_secrets',providers:'SELECT count(*) n FROM ai_providers',nativeProbes:'SELECT count(*) n FROM bot_native_profile_probes',admissions:'SELECT count(*) n FROM bot_admissions',budgetOps:'SELECT count(*) n FROM bot_budget_operations',prepRows:'SELECT count(*) n FROM bot_launch_preparations',allWorks:'SELECT count(*) n FROM bot_works',planNodes:'SELECT count(*) n FROM bot_plan_nodes'};
function countSafe(){const c=Object.fromEntries(Object.entries(query).map(([k,q])=>[k,sql(q)[0].n]));for(const k of Object.keys(query).filter(k=>k!=='prepRows'))assert.equal(c[k],f.counts[k],k+' changed unexpectedly');assert.equal(sql("SELECT count(*) n FROM ai_run_configs WHERE source!='legacy' OR provider_id IS NOT NULL")[0].n,0,'no new usable/other provider configuration');return c;}
const rowFor=(c,key)=>sql('SELECT id,work_id,client_request_id,intent_digest,state,receipt_id,reject_reason,work_run_id,input_json FROM bot_launch_preparations WHERE work_id='+literal(c.workId)+' AND client_request_id='+literal(key))[0];
const planOf=c=>invoke('botPlans.current',{projectId:c.scope.projectId,teamId:c.scope.teamId,workId:c.workId});
const historyOf=c=>invoke('botWorks.launchHistory',c.scope),receiptOf=(c,key)=>invoke('botWorks.launchReceipt',{...c.scope,clientRequestId:key});
const teamOf=c=>invoke('botTeams.team',{projectId:c.scope.projectId,teamId:c.scope.teamId});
const stable=(old,newer)=>{for(const k of ['prepareId','clientRequestId','workId','origin','intentDigest','requirementRevisionId','plan'])assert.deepEqual(newer[k],old[k]);};
async function showReceipt(r){const current=await until(card,x=>x&&x.ids.includes(r.clientRequestId)&&(!r.receipt||x.ids.includes(r.receipt.id)),'exact original key/receipt');assert(current.text.includes('原请求 '+r.clientRequestId.slice(0,10)));if(r.receipt)assert(current.text.includes('原终结回执 '+r.receipt.id.slice(0,12))&&current.text.includes(' · '+(r.receipt.reason??r.receipt.state)));return current;}
async function openWork(c){const p=projects[c.label],row=sid(p);await click(by('[data-testid=nav-home]'));await waitControl(by(row));await click(by(row+' [data-testid=sidebar-project-team]'));await waitControl(by('[data-testid=bot-group]'));await shown(p.teamName);await click(groupRow(c));await shown(c.title);await click(by('button[role=tab]','计划'));await shown('当前计划');const v=await planOf(c);assert.equal(v.candidate.id,c.plan.id);assert.equal(v.candidate.digest,c.plan.digest);assert.equal(v.candidate.state,'validated');}
const originalMarkerEmpty=async c=>assert.equal(await marker(c),null,'fresh no pending original key before tested UI action');
const pkgRows=async()=>{const live=await invoke('capabilities.managedList');const item=live.items?.find(i=>i.id===rule.id);assert(item&&item.botMethod);return {id:item.id,present:item.present,status:item.status,method:{available:item.botMethod.available,packageDigest:item.botMethod.packageDigest,files:item.botMethod.files}};};
function removeAttachment(){
 const before=attachmentFacts();assert.deepEqual(before,originalAttachmentFacts);assert(!existsSync(quarantine));renameSync(pa,quarantine);moved=true;
 assert(!existsSync(pa));const after=attachmentFacts();assert(!Object.hasOwn(after,rule.requiredAttachment));assert.deepEqual(after,Object.fromEntries(Object.entries(before).filter(([n])=>n!==rule.requiredAttachment)));assert.equal(hash(quarantine),rule.attachmentSHA);assert.deepEqual(fileId(quarantine),{dev:originalAttachmentFacts[rule.requiredAttachment].dev,ino:originalAttachmentFacts[rule.requiredAttachment].ino});
 result.methodFault={before,after,heldOriginal:{sha256:hash(quarantine),...fileId(quarantine)},restored:false};save();
}
function restoreAttachment(){
 if(!moved)return;assert(!existsSync(pa)&&existsSync(quarantine));assert.equal(hash(quarantine),rule.attachmentSHA);renameSync(quarantine,pa);moved=false;const after=attachmentFacts();assert.deepEqual(after,originalAttachmentFacts);assert(!existsSync(quarantine));result.methodFault.restored=true;result.methodFault.afterRestore=after;save();
}
async function inspectMissing(){
 const c=cases.M;await openWork(c);await originalMarkerEmpty(c);assert.deepEqual(await historyOf(c),[]);const plan=await planOf(c);assert(plan.candidate.document.entries.some(e=>e.kind==='task'&&e.methods.some(m=>m.capabilityId===rule.id&&m.packageDigest===rule.digest)));
 const before=await pkgRows();assert(before.method.available&&before.method.packageDigest===rule.digest);const originalCount=countSafe();await waitControl(button('运行启动预检',launchCard));
 let r,view;
 try{
  removeAttachment();
  const actualUnavailable=await pkgRows();assert.equal(actualUnavailable.method.available,false);
  await click(button('运行启动预检',launchCard));
  const rr=await until(()=>historyOf(c),v=>v.length===1&&v[0]?.state==='rejected','actual original preflight rejects physical missing attachment');r=rr[0];
  assert.equal(r.run,null);assert.equal(r.receipt?.workRunId,null);assert.equal(r.receipt.reason,'preflight-blocked');const check=r.settlementChecks.find(x=>x.key==='required-methods');assert(check?.state==='blocked'&&check.actual.includes('官方完整方法包不可用')&&check.actual.includes(rule.id),'actual physical missing method diagnosis is required');
  view=await showReceipt(r);assert(view.text.includes('终结时实际诊断')&&view.text.includes('required-methods')&&view.text.includes(check.actual));assert(activeButtons(view).includes('按原拒绝收据重新预检'));await shot('M01-real-missing-method-rejected');
  const persisted=rowFor(c,r.clientRequestId);assert.equal(persisted.state,'rejected');assert.equal(persisted.receipt_id,r.receipt.id);assert.equal(persisted.work_run_id,null);assert.equal(countSafe().prepRows,originalCount.prepRows+1);
  result.methodActual={before,actualUnavailable,receipt:r,view,persisted};save();
 }finally{restoreAttachment();}
 assert(r&&view);const restored=await pkgRows();assert(restored.method.available&&restored.method.packageDigest===rule.digest);
 // User must act only after checking the old rejection; physical file restoration was explicit isolated fault cleanup, not a fake qualified configuration.
 await click(button('按原拒绝收据重新预检',launchCard));
 const all=await until(()=>historyOf(c),v=>v.length===2&&v[0]?.state==='rejected','one current successor preflight after known original rejection');
 const [newr,oldr]=all;stable(r,oldr);assert.equal(oldr.receipt.id,r.receipt.id);assert.notEqual(newr.clientRequestId,r.clientRequestId);assert.equal(newr.run,null);assert.equal(newr.receipt?.workRunId,null);
 const inputRow=rowFor(c,newr.clientRequestId);assert.equal(JSON.parse(inputRow.input_json).previousRejectedReceiptId,r.receipt.id);const current=await showReceipt(newr);const restoredCheck=newr.settlementChecks.find(x=>x.key==='required-methods');assert(restoredCheck&&!restoredCheck.actual.includes('官方完整方法包不可用：'+rule.id));await shot('M02-restored-physical-package-new-explicit-blocked');
 assert.equal(countSafe().prepRows,originalCount.prepRows+2);return {originalCount,before,receipt:r,view,restored,successor:newr,current,restoredCheck,inputRow,counts:countSafe(),note:'Physical attachment restored, current real Native qualification intentionally remains absent; NOT successful launch.'};
}
async function inspectDrift(){
 const c=cases.D,p=projects.D;await openWork(c);await originalMarkerEmpty(c);const old=await receiptOf(c,c.history[0].clientRequestId);stable(c.history[0],old);assert.equal(old.state,'prepared');const originalView=await showReceipt(old);assert(activeButtons(originalView).includes('确认启动'));const team=await teamOf(c);assert.equal(team.configRevision,p.teamConfigRevision);assert.equal(team.executionDigest,p.teamExecutionDigest);const worker=team.members.find(m=>m.id===p.workerId);assert.equal(worker.revision.id,p.workerRevisionId);assert.equal(worker.revision.config.sop,p.workerSop);
 const row=sid(p);await click(by('[data-testid=nav-home]'));await waitControl(by(row));await click(by(row+' [data-testid=sidebar-project-more]'));await click(by('[data-testid=sidebar-project-bots]'));await waitControl(by('[data-testid=project-bots]'));await shown(p.teamName);
 await click(memberRow(p));await click(by('.wy-bot-editor [role=tab]','工作规范'));
 const prior=await obs(readField,sopField);assert.equal(prior?.value,p.workerSop);
 const updatedSop='B023 本次隔离验收修改：明确改变本成员工作规范的当前执行语义；仍禁止真实模型、外部服务与项目执行。';
 await fill(sopField,updatedSop);await click(button('保存版本','.wy-bot-editor'));
 const next=await until(()=>teamOf(c),x=>x.configRevision!==team.configRevision&&x.executionDigest!==team.executionDigest&&x.members.some(m=>m.id===p.workerId&&m.revision.id!==worker.revision.id&&m.revision.config.sop===updatedSop),'actual same member new execution revision');const newWorker=next.members.find(m=>m.id===p.workerId);
 assert.equal(newWorker.revision.number,worker.revision.number+1);assert.equal(next.members.find(m=>m.id===p.leaderId).revision.id,team.members.find(m=>m.id===p.leaderId).revision.id);await shown('实例 V'+newWorker.revision.number);await shot('D01-real-team-member-sop-new-version');
 // This is still the original actual preparation receipt, never a fresh request.
 const physicalBefore=rowFor(c,old.clientRequestId);assert.equal(physicalBefore.state,'prepared');assert.equal(physicalBefore.work_run_id,null);
 await openWork(c);const current=await showReceipt(old);assert(activeButtons(current).includes('确认启动'));await originalMarkerEmpty(c);
 await click(button('确认启动',launchCard));
 const r=await until(()=>receiptOf(c,old.clientRequestId),x=>x?.state==='rejected','actual current team drift settles original receipt');
 stable(old,r);assert.equal(r.receipt.reason,'configuration-drift');assert.equal(r.run,null);assert.equal(r.receipt.workRunId,null);
 const reason=r.settlementChecks.find(x=>x.key==='goal-and-plan');assert(reason?.state==='blocked'&&reason.actual.includes('漂移'));
 const view=await showReceipt(r);assert(view.text.includes('原准备后执行配置或实际事实发生变化')&&view.text.includes('终结时实际诊断')&&view.text.includes('原准备检查（历史，不代表当前已核）')&&view.text.includes(reason.actual));assert(activeButtons(view).includes('按原拒绝收据重新预检'));assert(!activeButtons(view).includes('确认启动'));assert.equal((await historyOf(c)).length,1);assert.equal((await planOf(c)).candidate.digest,c.plan.digest);
 await shot('D02-real-original-configuration-drift-rejected');
 // Do NOT fabricate a repaired/current accepted plan. Old source is now stale; a genuine qualified lead must later submit a new matching plan.
 return {before:{teamRevision:team.configRevision,teamExecutionDigest:team.executionDigest,workerRevision:worker.revision.id,workerSop:worker.revision.config.sop},after:{teamRevision:next.configRevision,teamExecutionDigest:next.executionDigest,workerRevision:newWorker.revision.id,workerSop:newWorker.revision.config.sop},old,physicalBefore,receipt:r,view,counts:countSafe(),note:'Original dormant prepared had no native qualification; true current team drift is a real hard rejection. No new accepted version or provider was produced.'};
}
function noNew(p){assert(p.text.includes('原请求结果待核，不生成新键。'));assert(!p.buttons.some(b=>launchBtns.includes(b.text)));}
async function startWriterLock(c,milliseconds){
 assert(!activeLock);const old=c.history[0];assert.equal(old.state,'prepared');assert.equal(rowFor(c,old.clientRequestId).state,'prepared');countSafe();
 return new Promise((resolve,reject)=>{
  const child=spawn('/usr/bin/python3',['-u',join(root,'independent-writer-lock.py'),db,old.prepareId,old.clientRequestId,c.workId,String(milliseconds)],{cwd:root,env:{PATH:'/usr/bin:/bin',HOME:home},stdio:['pipe','pipe','pipe']});
  const rec={case:c.label,pid:child.pid,events:[],stderr:'',requestedAt:Date.now(),scope:'BEGIN IMMEDIATE only, zero mutation; rollback'};result.locks.push(rec);
  let buf='',started=false,resolveExit;const exit=new Promise(res=>resolveExit=res);
  child.on('error',e=>{rec.error=String(e);reject(e);resolveExit(null);save();});child.stderr.on('data',b=>rec.stderr+=String(b));child.stdin.on('error',e=>{rec.stdinError=String(e);save();});
  child.stdout.on('data',b=>{buf+=b.toString();for(let n;(n=buf.indexOf('\n'))>=0;){const l=buf.slice(0,n);buf=buf.slice(n+1);if(!l.trim())continue;let e;try{e=JSON.parse(l);}catch(err){rec.error=String(err);continue;}rec.events.push(e);save();if(e.state==='LOCKED'&&!started){started=true;resolve({child,rec,exit,release:async()=>{if(child.exitCode===null&&!child.stdin.destroyed)try{child.stdin.end('release\n');}catch{}const end=await exit;assert.deepEqual(end,{code:0,signal:null});activeLock=null;save();return rec;}});}}});
  child.on('close',(code,signal)=>{rec.exit={code,signal};save();if(!started)reject(Error('Private writer lock failed before acquisition'));resolveExit({code,signal});});activeLock={child,rec,exit};
 });
}
async function stopLock(){if(!activeLock)return;const {child,rec,exit}=activeLock;if(child.exitCode===null&&!child.stdin.destroyed)try{child.stdin.end('release\n');}catch{}rec.cleanup=await exit;activeLock=null;save();}
async function inspectUnknown(){
 const c=cases.U;await openWork(c);const old=await receiptOf(c,c.history[0].clientRequestId);stable(c.history[0],old);assert.equal(old.state,'prepared');const first=await showReceipt(old);assert(activeButtons(first).includes('确认启动'));await originalMarkerEmpty(c);const preparedClick=await prepareClick(button('确认启动',launchCard));const beforeCount=countSafe();
 const lock=await startWriterLock(c,9000);let pending,released;
 try{
  // Real actual accept user click, NOT withdrawal, never a direct business RPC.
  await pressPrepared(preparedClick);
  const key=await until(()=>marker(c),v=>v===old.clientRequestId,'actual acceptance UI persisted only original key');assert.equal(key,old.clientRequestId);
  pending=await until(card,v=>v&&v.text.includes('原请求结果待核，不生成新键。')&&activeButtons(v).includes('查询原收据')&&v.text.includes('database is locked'),'actual acceptance failed before any observed terminal reply',13000);
  noNew(pending);await shot('U01-real-accept-original-pending-lock-no-new-key');
  released=await lock.release();assert.equal(released.events[0].mutations,0);assert(released.events.some(v=>v.state==='RELEASED'&&v.mutations===0));assert.deepEqual(released.exit,{code:0,signal:null});
 }finally{await stopLock();}
 const preQuery=rowFor(c,old.clientRequestId);assert.equal(preQuery.state,'prepared');assert.equal(preQuery.receipt_id,null);assert.equal(preQuery.work_run_id,null);assert.equal(await marker(c),old.clientRequestId);assert.equal(countSafe().prepRows,beforeCount.prepRows);
 // Actual UI original receipt query. Only now read the app's terminal/nonterminal result independently.
 await click(button('查询原收据',launchCard));await until(()=>marker(c),v=>v===null,'clear only after real original receipt response');
 const actual=await receiptOf(c,old.clientRequestId);stable(old,actual);assert.equal(actual.state,'prepared');assert.equal(actual.run,null);assert.equal(actual.receipt,null);const repeated=await receiptOf(c,old.clientRequestId);assert.deepEqual(repeated,actual);assert.equal((await historyOf(c)).length,1);
 const view=await showReceipt(actual);assert(activeButtons(view).includes('撤回准备'));assert(!view.buttons.some(b=>['运行启动预检','按原拒绝收据重新预检'].includes(b.text)));await shot('U02-real-query-exact-original-prepared');
 assert.equal(countSafe().prepRows,beforeCount.prepRows);
 // Original outcome is now known and unaccepted. Withdraw exact preparation via actual UI as explicit isolated test cleanup (not an injected missing ACK).
 await click(button('撤回准备',launchCard));const terminal=await until(()=>receiptOf(c,old.clientRequestId),v=>v?.state==='rejected','cleanup actual exact original withdrawal');stable(old,terminal);assert.equal(terminal.receipt.reason,'withdrawn');assert.equal(terminal.run,null);assert.equal((await historyOf(c)).length,1);assert.equal(countSafe().prepRows,beforeCount.prepRows);await shot('U03-cleanup-known-prepared-original-withdrawn');
 return {old,pending,released,preQuery,actual,repeated,view,terminal,counts:countSafe(),actualLostPostCommit:false,boundary:'Actual accepting request fault before observed terminal response from known scoped DB lock. Read-only host proves original remains prepared and no Run; real UI only queries original. NOT evidence of accepted postcommit ACK loss.'};
}
async function boot(){
 app=await openElectron({userData:data,executable:exe,cwd:source,inspectMain:true,env:{HOME:home,SMARTDD_CLI_HOME:home,SMARTDD_USER_DATA:data,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',TMPDIR:tmp,XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data'),XDG_CACHE_HOME:join(home,'cache'),CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,DISABLE_AUTOUPDATER:'1',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1'}});
 const identity=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exe:process.execPath,data:E.app.getPath('userData'),home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,packaged:E.app.isPackaged,windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()})),displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea}))}})()",{label:'private-app-identity',synchronous:true});
 assert.equal(identity.pid,app.processId);assert.equal(realpathSync(identity.exe),exe);assert.equal(identity.data,data);assert.equal(identity.home,home);assert.equal(identity.cliHome,home);assert(identity.packaged);
 target=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(target.type,'page');assert.equal(target.url,renderer);owner=ps(app.processId);assert(owner);await guard();
 result.target={identity,target,owner,viewport:await app.evaluate('({width:innerWidth,height:innerHeight})')};result.initialAtApp=countSafe();assert.equal(result.initialAtApp.prepRows,f.counts.prepRows);
 // Current true app must have no actual provider, secret or qualification before these negative scenarios.
 save();
}
async function normalQuit(){
 if(!app)return;const a=app;assert(target&&owner&&ps(a.processId)===owner);await guard();countSafe();
 const statuses=(await invoke('agentTasks.list')).map(t=>({taskId:t.taskId,status:t.status}));result.quitPreflight=statuses;save();assert(!statuses.some(t=>['working','waiting'].includes(t.status)),'No real App active business task to stop');
 const ownedQuit="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+"||process.execPath!=="+JSON.stringify(exe)+")throw Error('Own App only');setTimeout(()=>E.app.quit(),50);return true})()";new Function('return '+ownedQuit);
 let requestError=null,exit=null;try{await a.mainEvaluate(ownedQuit,{label:'private-normal-quit'});}catch(e){requestError=String(e);}try{exit=await a.waitForExit(25000);}catch(e){requestError=(requestError||'')+' '+String(e);}
 result.exit={requestError,exit,rendererErrors:a.rendererErrors};save();await a.close();app=undefined;
 assert.equal(exit?.code,0,'actual normal app exit not proved');assert.equal(exit?.signal,null);assert.equal(ps(a.processId),null);assert.equal(result.exit.rendererErrors.length,0);save();
}
async function record(id,fn){stage=id;console.log('START '+id);try{const detail=await fn();result.steps.push({id,state:'observed-pass',detail});console.log('PASS '+id);}catch(e){result.steps.push({id,state:'observed-fail',message:String(e),stack:e.stack});console.log('FAIL '+id+' '+String(e));try{await shot(id+'-failure');}catch{};}
 save();await guard();countSafe();assert(!moved&&!activeLock,'Independent steps may only continue after physical fault restored and lock released');
}
try{
 await boot();await record('B023-M-real-physical-method',inspectMissing);await record('B023-D-real-configuration-drift',inspectDrift);await record('B023-U-real-accept-no-terminal-original-query',inspectUnknown);result.finalBeforeExit=countSafe();await normalQuit();
}catch(e){result.fatal=String(e);result.stack=e.stack;save();}finally{
 try{await stopLock();restoreAttachment();if(app)await normalQuit();}catch(e){result.cleanupError=String(e);save();if(app){try{await app.close();}catch{}app=undefined;}}
 result.finalDbIdentity=fileId(db);assert.deepEqual(result.finalDbIdentity,pin.db);result.finalPhysicalAttachment=attachmentFacts();assert.deepEqual(result.finalPhysicalAttachment,originalAttachmentFacts);verifyPackage();
 result.endedAt=new Date().toISOString();save();if(result.fatal||result.cleanupError||result.steps.length!==3||result.steps.some(s=>s.state!=='observed-pass'))process.exitCode=1;
}
