import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './geometry.mjs';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.match(root,/^\/private\/tmp\/willyou-a070-delivered-e\.[A-Za-z0-9]{8}$/);
const repo='/Users/hx/hx/hxWork/SmartDD';
const verificationPath='/private/tmp/willyou-a071-diagnostic.MFn52wP1/package-verification.json';
const receipt=JSON.parse(readFileSync(verificationPath));
const executable=realpathSync(join(receipt.appPath,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(receipt.appPath,'Contents/Resources/app.asar'));
const helper=realpathSync(join(receipt.appPath,'Contents/Resources/native/willyou-process-identity'));
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
assert.equal(receipt.asarSha256,'096ec859e0306267f36f440894b476cb37aaeee1ac72f24a335724b6ad833184');
assert.equal(hash(asar),receipt.asarSha256);assert.equal(hash(executable),'97088b1d51b69b144ae6914eaa807436db4e4e0dd24860ff58bbcf2e8053705f');
assert.equal(hash(helper),receipt.native['native/willyou-process-identity']);
assert.equal(realpathSync('/private/tmp/willyou-a071-diagnostic.MFn52wP1/package/mac-arm64/WillYou.app'),receipt.appPath);
for(const [key,digest] of Object.entries(receipt.native))assert.equal(hash(join(receipt.appPath,'Contents/Resources',key)),digest);
for(const key of ['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'])assert.equal(receipt.smoke[key],'passed');
const mode=process.argv[2], attempt=process.argv[3];
assert(['--preflight','--execute'].includes(mode));
assert.match(attempt,/^(actual|preflight)(?:-[1-9][0-9]*)?$/);
const home=join(root,'home'), cli=join(root,'cli'), data=join(root,'userData'), tmp=join(root,'tmp');
for(const d of [home,cli,data,tmp])assert.equal(realpathSync(d),d);
const guardLabels=['verify-owned-a070-delivered-e','quit-owned-a070-delivered-e'];
assert(guardLabels.every(x=>/^[a-z0-9-]{1,64}$/.test(x)));
assert.equal(process.env.HOME,home);assert.equal(process.env.TMPDIR,tmp);
assert.equal(process.env.WY_A070_RUN,'isolated-only');
assert(Object.keys(process.env).every(k=>['PATH','HOME','TMPDIR','TZ','LANG','LC_ALL','__CF_USER_TEXT_ENCODING','WY_A070_RUN'].includes(k)));
const output=join(root,'evidence',attempt);
const {openElectron,pause}=await import(pathToFileURL(join(repo,'scripts/lib/electron-harness.mjs')).href);
const url=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const db=join(data,'smartdd.db');
const env={
 HOME:home,CFFIXED_USER_HOME:home,USERPROFILE:cli,SMARTDD_CLI_HOME:cli,SMARTDD_USER_DATA:data,TMPDIR:tmp,
 XDG_CONFIG_HOME:join(cli,'config'),XDG_DATA_HOME:join(cli,'data'),XDG_CACHE_HOME:join(cli,'cache'),
 CODEX_HOME:join(cli,'.codex'),CLAUDE_CONFIG_DIR:join(cli,'.claude'),ZDOTDIR:cli,DISABLE_AUTOUPDATER:'1',
 GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',
 HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1',
};
const seed=JSON.parse(readFileSync(join(root,'evidence','preflight-safe-reports.json')));
assert.equal(seed.root,root);
const expected=seed.history;
const originalLeadTaskId=expected.lead.task_id;
const replayPath=join(root,'evidence','repeat-preflight.json');
const replay=(attempt==='actual-2'||mode==='--preflight'&&existsSync(replayPath))?JSON.parse(readFileSync(replayPath)):null;
const memberRead=attempt==='actual-3'?JSON.parse(readFileSync(join(root,'evidence','original-member-read-preflight.json'))):null;
assert.equal(hash(db),memberRead?.physicalDbSha256??replay?.physicalDbSha256??seed.sanitizedDbSha256);
if(replay){
 assert(replay.identicalOriginalTargetTables);
 assert(replay.verifiedOriginalBinding.native_confirmed_at);
 assert.equal(replay.originalStartupTransport.stage,'sdk-options-issued');
 assert.equal(replay.originalStartupTransport.nativeConfirmed,false);
}
const dbstat=statSync(db);assert.equal(dbstat.dev,seed.dbDevice);assert.equal(dbstat.ino,seed.dbInode);
assert.equal(hash(join(data,'capabilities','.store-id.json')),seed.markerSha256);
assert.equal(hash(seed.backupPath),seed.sanitizedDbSha256);
assert.equal(seed.originalHolderAbsent,true);
const sections=seed.physicalContent;
function contentIsExact(){
 for(const [name,files] of Object.entries(sections))for(const [rel,sha] of Object.entries(files)){
  const p=join(data,name,rel);assert.equal(realpathSync(p),p);assert.equal(hash(p),sha);
 }
 return true;
}
contentIsExact();
assert.equal(seed.sourceRoot,'/private/tmp/willyou-a005-native-W2HF5heS');
function sourceIsExact(){
 for(const [path,digest] of Object.entries(seed.sourcePreservation)){
  const file=join(seed.sourceRoot,path);
  assert.equal(realpathSync(file),file);assert.equal(hash(file),digest);
 }
 return true;
}
sourceIsExact();
if(mode==='--preflight'){
 console.log(JSON.stringify({case:'M17-A070',asarSha256:hash(asar),executable,root,mode,started:false,guardLabels,
  sanitizedCopy:seed.sanitizedDbSha256,sourceDb:seed.sourceDbSha256,work:expected.workId,originalDualMethodReads:expected.dualMethods.requiredReceipts.map(x=>x.receiptId),formalIndependentPass:expected.review?.id??null,delivered:expected.delivery?.id??null,reports:expected.reports.map(r=>[r.output_key,r.version_id,r.file.bytes])}));
 process.exit(0);
}
assert(!existsSync(output));mkdirSync(output,{mode:0o700});
const result={case:'M17-A070',attempt,root,sanitizedDbSha256:seed.sanitizedDbSha256,packageVerificationSha256:hash(verificationPath),
 packageSha256:hash(asar),startedAt:new Date().toISOString(),inputs:[],steps:[],shots:[]};
const save=()=>writeFileSync(join(output,'result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});
const step=(name,facts)=>{result.steps.push({name,facts});save();console.log(JSON.stringify({step:name,facts}));};
const who=pid=>JSON.parse(execFileSync(helper,[String(pid)],{encoding:'utf8',timeout:4000}));
const identity=p=>{const s=statSync(p);return {device:s.dev,inode:s.ino};};
let app,owner,target,disk;
async function guard(){
 assert(app&&owner&&target&&disk);
 assert.equal(app.processId,owner.pid);
 assert.deepEqual(who(owner.pid),owner);
 assert.deepEqual(identity(db),disk);
 const q=(await app.cdp('Target.getTargetInfo')).targetInfo;
 assert.equal(q.targetId,target.targetId);assert.equal(q.type,'page');assert.equal(q.url,url);
}
async function obs(fn,...args){await guard();return app.evaluate(expression(fn,...args));}
async function input(method,params){await guard();return app.cdp('Input.'+method,params);}
async function until(read,accept,label,ms=9000){
 let now;const deadline=Date.now()+ms;
 while(Date.now()<deadline){now=await read();if(accept(now))return now;await pause(90);}
 throw Error(label+' timed out: '+JSON.stringify(now)?.slice(0,1300));
}
async function click(spec){
 const geom=await until(async()=>{
  const q=await obs(locate,spec);
  if(q.hover)await input('dispatchMouseEvent',{type:'mouseMoved',x:q.x,y:q.y});
  if(!q.clickable&&q.scroll)await input('dispatchMouseEvent',{type:'mouseWheel',x:q.scroll.x,y:q.scroll.y,deltaX:0,deltaY:q.scroll.delta});
  return q;
 },q=>q.clickable,'Live selector '+JSON.stringify(spec),18000);
 const stable=await stableHoverPoint({initial:geom,measure:p=>obs(locate,spec,p),move:p=>input('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y})});
 assertFinalStablePoint(stable,await obs(locate,spec,stable.point));
 const {x,y}=stable.point;
 for(const type of ['mousePressed','mouseReleased'])await input('dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
 result.inputs.push({kind:'click',spec,x,y});save();
}
const button=(text,selector='button')=>click({selector,text});
const tab=(text,label)=>button(text,'[role="tablist"][aria-label='+JSON.stringify(label)+'] [role="tab"]');
const readText=(selector)=>obs(s=>document.querySelector(s)?.innerText??'',selector);
const contains=(selector,text)=>until(()=>readText(selector),s=>s.includes(text),'Visible '+text);
async function screenshot(name){
 await guard();const path=join(output,name+'.png');
 await app.screenshot(path);result.shots.push({name,file:path,sha256:hash(path)});save();
}
async function readonly(method,...args){
 assert(['agentTasks.list','botWorks.get','botWorks.frozenMembers','botPlans.current','botExecution.attempts',
 'botExecution.artifacts','botExecution.artifact','botExecution.artifactQuality','botExecution.artifactHistory',
 'botExecution.attemptOutcomes','botExecution.deliveryReadiness','botExecution.gates','botExecution.attemptContextReceipts','botTeams.team'].includes(method));
 await guard();return app.invoke(method,...args);
}
async function launch(){
 const launcher=realpathSync(join(root,'launch-fixed-preview-no-remote.sh'));
 app=await openElectron({userData:data,executable:launcher,cwd:repo,inspectMain:true,env});
 owner=who(app.processId);assert.equal(owner.state,'running');
 target=(await app.cdp('Target.getTargetInfo')).targetInfo;disk=identity(db);await guard();
 const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,executable:process.execPath,home:process.env.HOME,cli:process.env.SMARTDD_CLI_HOME,userData:E.app.getPath('userData'),packaged:E.app.isPackaged,networkSwitches:process.argv.filter(x=>/^--(?:proxy-server|host-resolver-rules)/.test(x)),updateDisabled:process.env.DISABLE_AUTOUPDATER,port:process.argv.find(x=>x.startsWith('--remote-debugging-port=')),displays:E.screen.getAllDisplays().map(x=>({id:x.id,bounds:x.bounds})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,visible:w.isVisible(),bounds:w.getBounds()}))}})()",{label:guardLabels[0],synchronous:true});
 assert.equal(info.pid,owner.pid);assert.equal(realpathSync(info.executable),executable);assert.equal(info.home,home);assert.equal(info.cli,cli);assert.equal(info.userData,data);assert.equal(info.packaged,true);
 assert.equal(info.updateDisabled,'1');
 assert.deepEqual(info.networkSwitches,['--proxy-server=http://127.0.0.1:1','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']);
 assert.match(info.port,/^--remote-debugging-port=[1-9][0-9]+$/);
 await app.waitFor('Boolean(document.querySelector("[data-testid=nav-home]") && window.electronAPI)',12000);
 await app.cdp('Network.enable');
 result.renderedHttpRequests=[];app.onCDP('Network.requestWillBeSent',event=>{
  const u=new URL(event.request.url);
  if(u.protocol==='http:'||u.protocol==='https:')result.renderedHttpRequests.push({origin:u.origin,method:event.request.method});
 });
 result.launch={info,owner,target,databaseIdentity:disk};step('private real Electron started',{pid:owner.pid,port:Number(info.port.split('=')[1]),root});
}
async function exit(){
 if(!app)return;
 const current=app,pid=current.processId,rec={pid};let error;
 try{
  await guard();
  const tasks=taskFacts(await readonly('agentTasks.list'));
  const busy=tasks.filter(t=>['working','waiting'].includes(t.status));
  rec.visibleBusyTasks=busy;
  if(expected.sourceExpectedDelivered)assert.deepEqual(busy,[],'a delivered fixture cannot project active work');
  else assert(busy.every(t=>t.taskId===originalLeadTaskId&&t.status==='working'),'unexpected task activity during read-only history');
  rec.exitBoundary=busy.length?'Original incomplete child delivery projects its owner as working. Request normal quit and wait without entering native dialog input.':'Normal quit with no projected active task.';
  save();
  rec.request=await current.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+")throw Error('Own isolated A070 App only');setTimeout(()=>E.app.quit(),80);return true})()",{label:guardLabels[1],synchronous:true});
  rec.exit=await current.waitForExit(busy.length?12000:25000);assert.equal(rec.exit.code,0);assert.equal(rec.exit.signal,null);
 }catch(e){error=e;rec.error=String(e);await current.close();try{rec.fallback=await current.waitForExit(6000);}catch(f){rec.fallbackError=String(f);}}
 finally{
  rec.rendererErrors=current.rendererErrors;writeFileSync(join(output,'instance.log'),current.logs(),{mode:0o600});await current.close();app=undefined;rec.ownerAfter=who(pid);
  rec.fixtureSourceUnchanged=contentIsExact();rec.readOnlySourceUnchanged=sourceIsExact();
  rec.walClosed=(!existsSync(db+'-wal')||statSync(db+'-wal').size===0);
  rec.walRetained=existsSync(db+'-wal')?{bytes:statSync(db+'-wal').size,sha256:hash(db+'-wal')}:null;
  result.cleanup=rec;save();
 }
 assert.equal(rec.ownerAfter.state,'stopped');assert(rec.fixtureSourceUnchanged);assert(rec.readOnlySourceUnchanged);
 if(!rec.walClosed)assert(rec.walRetained.bytes>0,'No explanation for uncheckpointed private App data');
 if(error)throw error;
}
const group='[data-testid="bot-group"]',detail=group+' .wy-bot-work-detail',pane=group+' .wy-bot-work-pane';
const requirement='[data-testid="bot-requirement-card"]',viewer='[data-testid="agent-attachment-preview"]';
const tabs='团队工作四页签';
const ownWork={projectId:expected.projectId,teamId:expected.teamId,workId:expected.workId,origin:{kind:'group',groupId:expected.groupId}};
const runScope={projectId:ownWork.projectId,teamId:ownWork.teamId,workId:ownWork.workId,workRunId:expected.runId};
const refFor=report=>({artifactId:report.artifact_id,versionId:report.version_id,ordinal:1,digest:report.digest});
const hashText=text=>createHash('sha256').update(text).digest('hex');
function store(name,value){writeFileSync(join(output,name+'.json'),JSON.stringify(value,null,2)+'\n',{mode:0o600});}
function editor(selector){
 const n=document.querySelector(selector);
 if(!n)return null;
 const body=n.querySelector('.fw-content'),view=body?.querySelector('.cm-content')?.cmTile?.root?.view;
 return {name:n.getAttribute('aria-label'),source:n.querySelector('[data-testid="bot-attachment-source"]')?.textContent?.trim(),
  original:view?.state.doc.toString()??null,readOnly:view?.state.readOnly??null,
  editables:body?.querySelectorAll('[contenteditable=true],textarea:not([readonly]),input:not([readonly])').length??null,
  alert:n.querySelector('[role="alert"]')?.innerText??null};
}
function statusCard(selector){
 const root=document.querySelector(selector);
 if(!root)return null;
 const select=root.querySelector('select'),checklist=root.querySelector('.wy-bot-checklist');
 return {selected:select?.value,options:Array.from(select?.options??[]).map(o=>({value:o.value,label:o.textContent})),
   text:root.innerText,checklist:checklist?.innerText??null,
   recordedReviews:[...root.querySelectorAll('details summary')].filter(s=>s.textContent.includes('原独立复核收据')).length,
   otherGitView:[...root.querySelectorAll('button')].some(b=>b.textContent.includes('原版本差异'))};
}
const taskFacts=t=>t.map(x=>({taskId:x.taskId,status:x.status}));
async function startWork(){
 await click({selector:'[data-testid="nav-home"]'});
 await click({selector:'[data-testid="sidebar-project"][data-project-id='+JSON.stringify(expected.projectId)+'] [data-testid="sidebar-project-team"]'});
 await contains(group,expected.teamName);
 await click({selector:group+' .wy-bot-work-list button',childSelector:'strong',childText:expected.title});
 await contains(detail+' h2',expected.title);
 await contains(requirement,'精确版本：'+expected.requirementDigest.slice(0,14));
 const w=await readonly('botWorks.get',ownWork);
 assert.equal(w.id,expected.workId);assert.equal(w.run.id,expected.runId);assert.equal(w.state,'accepted');
 if(expected.sourceExpectedDelivered)assert.equal(w.run.state,'delivered');
 else assert(['awaiting-continue',expected.originalRunState].includes(w.run.state));
 assert.equal(w.requirement.id,expected.requirementId);assert.equal(w.requirement.digest,expected.requirementDigest);
 assert.equal(w.requirement.title,expected.title);
 const runInUI=await obs(s=>document.querySelector(s+' .wy-bot-detail-head [data-state]')?.getAttribute('data-state'),detail);
 assert.equal(runInUI,w.run.state);
 step('exact accepted historical Work with actual cold-start state',{id:w.id,originalRunState:expected.originalRunState,actual:w.run});
 await screenshot('01-exact-historical-work');
 await tab('成员',tabs);
 for(const r of expected.reports){await contains(pane,r.author_name);await contains(pane,r.author_id);}
 const frozen=await readonly('botWorks.frozenMembers',ownWork);
 for(const r of expected.reports){
  const m=frozen.members.find(m=>m.id===r.author_id);
  assert(m);assert.equal(m.name,r.author_name);assert(m.roleKeys.includes(r.role));
 }
 await screenshot('02-distinct-frozen-members');
 await tab('任务',tabs);
 const taskRows=await until(()=>obs(s=>[...document.querySelectorAll(s+' > button.wy-bot-row-link')].map(b=>({node:b.querySelector('strong')?.textContent,
   status:b.querySelector('[data-state]')?.getAttribute('data-state'),text:b.innerText})),pane),
  rows=>expected.reports.every(r=>rows.some(x=>x.node===r.node_key&&x.text.includes(r.author_name))),'actual role and terminal attempt rows');
 for(const r of expected.reports){
  const row=taskRows.find(x=>x.node===r.node_key);
  assert.equal(row.status,r.attempt_state);
 }
 step('frozen author roles and two actual attempt rows',{roles:expected.reports.map(r=>[r.author_id,r.author_name,r.role]),rows:taskRows});
 await screenshot('03-actual-two-attempts-with-role-and-state');
 const plan=await readonly('botPlans.current',{projectId:ownWork.projectId,teamId:ownWork.teamId,workId:ownWork.workId});
 assert.equal(plan.sealed.id,expected.sealedPlan.id);assert.equal(plan.sealed.digest,expected.sealedPlan.plan_digest);
 return {work:w,frozen,plan:plan.sealed,taskRows};
}
async function checkReady(){
 const out=await readonly('botExecution.deliveryReadiness',runScope);
 if(expected.sourceExpectedDelivered){
  await contains(pane,'原负责人交付回执及安全收尾已核。');
  await contains(pane,expected.delivery.id);
  await contains(pane,expected.delivery.source.taskId);
  const rendered=await obs(s=>document.querySelector(s+' .wy-bot-card pre.wy-bot-document')?.textContent??null,pane);
  assert.equal(rendered,expected.delivery.summary);
  assert.equal(out.ready,true);assert.equal(out.delivery?.state,'delivered');
  assert.equal(out.delivery.id,expected.delivery.id);assert.equal(out.delivery.summary,expected.delivery.summary);
  assert.deepEqual(out.delivery.source,expected.delivery.source);
 }else{
  assert.notEqual(out.delivery?.state,'delivered');
  const text=await until(()=>readText(pane),t=>t.includes('仍需真实交付回执')||t.includes('当前必要成果或质量门尚未齐备，不得交付。'),'actual work has no final delivery');
  assert(!text.includes('原负责人交付回执及安全收尾已核。'));
 }
 return out;
}
function exactEndorsedReview(g){
 const x=expected.review;
 assert.equal(g.id,x.id);assert.equal(g.verdict,'PASS');
 assert.equal(g.workRunId,x.work_run_id);assert.equal(g.attemptId,x.attempt_id);
 assert.equal(g.targetArtifactId,x.target_artifact_id);assert.equal(g.targetVersionId,x.target_version_id);
 assert.equal(g.targetDigest,x.target_digest);assert.equal(g.bindingKey,x.binding_key);
 assert.equal(g.reviewerId,x.reviewer_id);assert.equal(g.reportVersionId,x.report_version_id);
 assert.deepEqual(g.dimensions,expected.reviewDimensions);
}
async function openReport(report){
 const ref=refFor(report),lookup={scope:runScope,ref};
 await click({selector:pane+' > button.wy-bot-row-link',childSelector:'strong',childText:report.output_key+' · '+report.artifact_type});
 const card=pane+' .wy-bot-card:has(> label select)';
 const ui=await until(()=>obs(statusCard,card),v=>v?.selected===report.version_id&&v.text.includes(report.digest)&&v.checklist!==null
  &&(report.evidenceRole!=='assessment-author'||v.checklist.includes('尚无独立判决')),'exact V1 and loaded quality for '+report.output_key);
 assert.deepEqual(ui.options.map(x=>x.value),[report.version_id]);
 assert(ui.options[0].label.includes('V1')&&ui.options[0].label.includes('当前'));
 assert(ui.text.includes('原 Task '+report.source_task_id));
 assert.equal(ui.recordedReviews,0);
 assert.equal(ui.otherGitView,false);
 const artifact=await readonly('botExecution.artifact',lookup);
 assert.deepEqual(artifact.ref,ref);assert.equal(artifact.current,true);
 assert.equal(artifact.source.taskId,report.source_task_id);assert.equal(artifact.source.runId,report.source_run_id);assert.equal(artifact.source.turnId,report.source_turn_id);
 assert.equal(artifact.authorId,report.author_id);assert.equal(artifact.actorBindingId,report.actor_binding_id);
 assert.equal(artifact.gitProof,null);assert.equal(artifact.markdown,report.file.text);
 const quality=await readonly('botExecution.artifactQuality',lookup);
 assert.equal(quality.historicalReviews.length,0);
 assert(quality.gates.every(g=>g.receiptId==null&&g.status!=='PASS'));
 if(report.evidenceRole==='assessment-author')assert(quality.gates.length>0&&ui.checklist.includes('尚无独立判决'));
 else assert.equal(quality.state,'FAIL');
 const outcome=await readonly('botExecution.attemptOutcomes',{scope:runScope,attemptId:report.attempt_id});
 assert.deepEqual(outcome.artifacts.map(a=>a.ref),[ref]);
 assert.deepEqual(outcome.recordedReviews,[]);
 await screenshot('04-'+report.output_key+'-version-and-quality');
 step('exact report artifact, actual author, no signed independent review',{key:report.output_key,ref,source:artifact.source,author:artifact.authorId,
  check:ui.checklist,quality:{state:quality.state,gates:quality.gates},renderedReviewRecords:ui.recordedReviews});
 await button('打开成果 V1 原件（只读）',card+' button');
 const v=await until(()=>obs(editor,viewer),x=>x&&(x.alert||typeof x.original==='string'),'real broker viewer for '+report.output_key,12000);
 const preview={source:v.source,name:v.name,readOnly:v.readOnly,editableElements:v.editables,alert:v.alert};
 if(v.alert){
  step('packaged app reported a real file preview error',{key:report.output_key,preview});
  await screenshot('05-'+report.output_key+'-read-only-error');
 }else{
  assert.equal(v.name,'v0001.md');
  assert.equal(v.source,'成果 V1 · 原件 · 只读 · '+report.digest.slice(0,12));
  assert.equal(v.original,report.file.text);
  assert.equal(v.readOnly,true);assert.equal(v.editables,0);
  preview.bytes=Buffer.byteLength(v.original,'utf8');preview.sha256=hashText(v.original);
  assert.equal(preview.bytes,report.file.bytes);assert.equal(preview.sha256,report.digest);
  const block=v.original.split('\n---\n',1)[0];assert(block.startsWith('---\n'));
  preview.originalMetadata=JSON.parse(block.slice(4)).metadata;
  assert.deepEqual(preview.originalMetadata,report.metadata);
  if(report.evidenceRole==='assessment-author'){
   const pins=JSON.parse(readFileSync(join(root,'evidence','pinned-methods.json'))).entries;
   preview.methodReportReferences=Object.fromEntries(Object.entries(expected.dualMethods.targetReportMethodReferences).map(([key,seen])=>[key,
    {key:v.original.toLowerCase().includes(key),stableId:v.original.includes(pins[key].id),packageDigest:v.original.includes(pins[key].packageDigest),
     hashPrefix:v.original.includes(pins[key].packageDigest.slice(0,12)),
     rawReceiptIds:expected.dualMethods.requiredReceipts.filter(x=>x.method===key&&v.original.includes(x.receiptId)).map(x=>x.receiptId)}]));
   assert.deepEqual(preview.methodReportReferences,expected.dualMethods.targetReportMethodReferences);
  }
  await screenshot('05-'+report.output_key+'-read-only-full-original');
  step('true file viewer reads the whole exact locked report with authored metadata',{key:report.output_key,ref,preview});
 }
 await click({selector:'button[aria-label="关闭附件预览"]'});
 await until(()=>obs(s=>!document.querySelector(s),viewer),Boolean,'original preview closed');
 await contains(card,report.digest);
 return {artifact,quality,outcome,preview};
}
async function actualMethodReceipts(){
 const target=expected.reports.find(r=>r.evidenceRole==='assessment-author');
 const methodProof=expected.dualMethods;
 assert.equal(target.source_task_id,'54ab1be6-0537-4aa4-949e-c07ebb2c31e0');
 assert.equal(target.source_turn_id,'8324a320-8f06-4577-b964-a7694945b10d');
 await click({selector:pane+' > button.wy-bot-row-link',childSelector:'strong',childText:target.node_key});
 await contains(pane,'实际任务：'+target.source_task_id);
 await contains(pane,'原 Run '+target.source_run_id+' · Turn '+target.source_turn_id);
 await contains(pane,'角色指令与原交接读取回执');
 const scope={scope:runScope,attemptId:target.attempt_id};
 const refs=new Map(methodProof.requiredReceipts.map(x=>[x.receiptId,x]));
 const visible=()=>obs(selector=>{
  const shelf=Array.from(document.querySelectorAll(selector+' details.wy-bot-card')).find(d=>d.querySelector(':scope > summary')?.textContent?.trim()==='角色指令与原交接读取回执');
  if(!shelf)return [];
  return Array.from(shelf.querySelectorAll(':scope > details > summary')).map(e=>e.textContent.trim());
 },pane);
 const matched=new Map();
 const pages=[];
 for(let index=0,before;index<Math.ceil(methodProof.originalManagedContextReceiptCount/200)+2;index++){
  const result=await readonly('botExecution.attemptContextReceipts',{...scope,...(before!==undefined?{before}:{})});
  assert.equal(result.taskId,target.source_task_id);assert.equal(result.runId,target.source_run_id);
  assert.equal(result.turnId,target.source_turn_id);assert.equal(result.bindingId,methodProof.originalEvaluatorNativeIdentity.binding_id);
  assert.equal(result.generation,methodProof.originalEvaluatorNativeIdentity.generation);
  if(result.transport){
   assert.equal(result.transport.nativeId,methodProof.originalEvaluatorNativeIdentity.native_id);
   assert.equal(result.transport.driverId,methodProof.originalEvaluatorNativeIdentity.driver_id);
   if(replay){
    assert.equal(result.transport.nativeConfirmed,replay.originalStartupTransport.nativeConfirmed);
    assert.equal(result.transport.value.stage,replay.originalStartupTransport.stage);
   }
  }
  for(const e of result.entries){
   assert(!JSON.stringify(e.fields).includes(methodProof.unselectedId));
   if(refs.has(e.receiptId))matched.set(e.receiptId,e);
  }
  pages.push({unverified:result.unverified,before:result.before,entryCount:result.entries.length,transport:result.transport});
  if(matched.size===refs.size)break;
  if(!result.before)break;
  before=result.before;
  const prior=await visible();
  await button('更早原读取回执',pane+' details button');
  await until(visible,shown=>shown.some(i=>!prior.includes(i)),'real earlier receipt page appears');
 }
 assert.equal(matched.size,4);
 const wanted=Array.from(refs.values()).sort((a,b)=>a.seq-b.seq);
 const receipts=[];
 for(const item of wanted){
  const entry=matched.get(item.receiptId);
  const fields=Object.fromEntries(entry.fields.map(x=>[x.label,x.text]));
  assert.equal(entry.source,'input-read');
  assert.equal(fields['精确材料'],item.ref);
  assert.equal(fields['材料摘要'],item.fileDigest);
  assert.equal(fields['原交接读取回执'],item.contextReceiptId);
  assert.equal(fields['读取类型'],'full-read');
  assert.equal(fields['本次原文送达终点'],'true');
  assert.equal(Number(fields['原偏移']),item.offset);
  assert.equal(Number(fields['已送达字节']),item.bytes);
  assert.equal(Number(fields['总字节']),item.totalBytes);
  const summary='实际材料读取 · '+item.receiptId;
  await button(summary,pane+' details summary');
  const expanded=await until(()=>obs((selector,caption)=>{
   const handle=Array.from(document.querySelectorAll(selector+' details > summary')).find(n=>n.textContent.trim()===caption);
   return {expanded:!!handle?.parentElement?.open,text:handle?.parentElement?.innerText??''};
  },pane,summary),e=>e.expanded&&e.text.includes(item.ref)&&e.text.includes(item.fileDigest),'real exact method receipt expanded '+item.method+' '+item.filename);
  for(const itemValue of [fields['材料摘要'],fields['原交接读取回执'],'本次原文送达终点：true','读取类型：full-read',String(item.totalBytes)])
   assert(expanded.text.includes(itemValue),itemValue);
  await screenshot('03-reading-'+item.method+'-'+item.filename.replace('.','-'));
  receipts.push({fullRead:true,ref:item.ref,filename:item.filename,method:item.method,uiText:expanded.text,receiptId:item.receiptId,fields});
 }
 const passed={processIdentity:{taskId:target.source_task_id,runId:target.source_run_id,turnId:target.source_turn_id,
  bindingId:methodProof.originalEvaluatorNativeIdentity.binding_id,nativeId:methodProof.originalEvaluatorNativeIdentity.native_id,
  nativeTurnId:methodProof.originalEvaluatorNativeIdentity.native_turn_id,driver:methodProof.originalEvaluatorNativeIdentity.driver_id},
  fourExposedAndOpened:receipts,pages,unselectedOutsideOriginalEvaluator:methodProof.unselectedKey,
  unselectedMethodExistsInTaskPlanOrScopedReceipts:false,originalNativeBindingConfirmedSeparately:replay?.verifiedOriginalBinding??null};
 store('original-method-receipts-in-real-ui',passed);
 step('four full method receipts opened on the same original evaluator turn',{taskId:passed.processIdentity.taskId,runId:passed.processIdentity.runId,
  turnId:passed.processIdentity.turnId,number:receipts.length,refs:receipts.map(x=>x.receiptId),unselected:passed.unselectedOutsideOriginalEvaluator});
 return passed;
}
async function actualReviewFailure(){
 const reviewer=expected.reports.find(r=>r.evidenceRole==='independent-reviewer');
 await click({selector:pane+' > button.wy-bot-row-link',childSelector:'strong',childText:reviewer.node_key});
 await contains(pane,'实际任务：'+reviewer.source_task_id);
 await contains(pane,'原 Run '+reviewer.source_run_id+' · Turn '+reviewer.source_turn_id);
 const rendered=await obs(s=>{
  const el=document.querySelector(s+' .wy-bot-attempt-timeline');
  const alerts=[...el.querySelectorAll('article')].map(a=>a.innerText).filter(t=>/API Error|StatusCode: 400|InvokeModelWithResponseStream|请求失败|执行器报错/.test(t));
  return {header:el.querySelector('h4')?.innerText,alerts};
 },pane);
 const exactError=expected.failedReviewerOriginalTurn.error_code;
 const visibleSpecificError=rendered.alerts.some(t=>t.includes(exactError)||t.includes('StatusCode: 400'));
 const info={attempt:reviewer.attempt_id,taskId:reviewer.source_task_id,runId:reviewer.source_run_id,
  turnId:reviewer.source_turn_id,nativeAttemptState:reviewer.attempt_state,visibleSpecificError,renderedAlerts:rendered.alerts,originalClosedSqlError:exactError,
  documentValidationOps:expected.unsignedActualDimensionChecks,registeredButUnsignedEvidence:expected.unsignedDimensionObservations};
 await screenshot('03-reviewer-original-failed-attempt');
 step('actual reviewer historical failure with conditions to prevent mistaking unsigned evidence for a decision',info);
 return info;
}
async function executeHistory(){
 const history=await startWork();
 const originalMethodProof=await actualMethodReceipts();
 const reviewFailure=await actualReviewFailure();
 const tasksBefore=taskFacts(await readonly('agentTasks.list'));
 for(const id of [originalLeadTaskId,...expected.reports.map(r=>r.source_task_id)])assert(tasksBefore.some(t=>t.taskId===id));
 const busy=tasksBefore.filter(t=>['working','waiting'].includes(t.status));
 if(expected.sourceExpectedDelivered)assert.deepEqual(busy,[]);
 else assert(busy.every(t=>t.taskId===originalLeadTaskId&&t.status==='working'));
 step('original role task identities before opening reports',{tasksBefore,busy,existingOnly:true});
 const beforeAttempts=await readonly('botExecution.attempts',runScope);
 assert.equal(beforeAttempts.length,2);
 for(const r of expected.reports){
  const a=beforeAttempts.find(x=>x.id===r.attempt_id);
  assert(a);assert.equal(a.state,r.attempt_state);assert.equal(a.memberId,r.author_id);
  assert.equal(a.actual.taskId,r.source_task_id);assert.equal(a.actual.turnId,r.source_turn_id);
 }
 await tab('成果',tabs);
 const before=await checkReady();
 const list=await readonly('botExecution.artifacts',runScope);
 assert.equal(list.length,2);
 assert.deepEqual(new Set(list.map(x=>x.ref.versionId)),new Set(expected.reports.map(x=>x.version_id)));
 const actualReports=[];
 for(const report of expected.reports)actualReports.push(await openReport(report));
 const after=await checkReady();
 assert.deepEqual(after,before);
 await contains(detail+' h2',expected.title);
 assert.deepEqual(await readonly('botWorks.get',ownWork),history.work);
 assert.deepEqual(await readonly('botExecution.attempts',runScope),beforeAttempts);
 assert.deepEqual(taskFacts(await readonly('agentTasks.list')),tasksBefore);
 assert.deepEqual(result.renderedHttpRequests,[]);
 store('actual-readonly-receipts',{history,beforeAttempts,actualReports,originalMethodProof,reviewFailure,deliveryReadiness:after,tasksBefore});
 step('four original reads, two reports, no signed review and no delivery',{reportCount:list.length,signedReviewId:null,delivery:after.delivery,ready:after.ready,
  exactWorkState:history.work.run.state,tasksUnchanged:true});
 await screenshot(expected.sourceExpectedDelivered?'06-original-confirmed-final-delivery':'06-final-delivery-still-missing');
 assert(actualReports.every(r=>!r.preview.alert),'one genuine report failed its actual App original preview');
}
async function readSameFrozenEvaluatorMethods(){
 assert(memberRead);
 const proof=await startWork();
 const actor=expected.reports[0],original=proof.frozen.members.find(m=>m.id===memberRead.actorId);
 assert.equal(actor.author_id,memberRead.actorId);
 assert.equal(original.revisionId,memberRead.authorFrozenRevision);
 assert.equal(proof.frozen.snapshotDigest,memberRead.frozenTeamDigest);
 await tab('计划',tabs);
 await contains(pane,expected.sealedPlan.plan_digest.slice(0,14));
 const planText=await readText(pane);
 const methods=expected.dualMethods.selectedPlanMethods;
 const sealed=proof.plan.document.entries.flatMap(e=>e.kind==='group'?e.tickets.map(t=>({node:e.id+'/'+t.id,task:t})):[{node:e.id,task:e}])
  .find(e=>e.node===expected.dualMethods.targetNode);
 assert.equal(sealed.task.ownerInstanceId,memberRead.actorId);
 assert.deepEqual(sealed.task.methods,methods);
 assert(methods.every(item=>item.capabilityId!==expected.dualMethods.unselectedId));
 const planProjection={id:proof.plan.id,methodIdsExplicitlyExposedInPlanDisplay:methods.map(m=>[m.capabilityId,planText.includes(m.capabilityId)]),
  plannedMethodRefs:methods,reportedThirdExplicitInWorkPlan:planText.includes(expected.dualMethods.unselectedId)};
 await screenshot('07-same-work-frozen-plan');
 await button('管理团队',group+' > header button');
 const team='[data-testid="project-bots"]';
 await contains(team,expected.teamName);
 await click({selector:team+' .wy-bot-member-grid button',childSelector:'small',childTitle:memberRead.actorId});
 await contains(team+' .wy-bot-member-detail h2',actor.author_name);
 await contains(team+' .wy-bot-member-detail .wy-bot-detail-head','实例 V'+memberRead.current.revision_no);
 const actual=(await readonly('botTeams.team',{teamId:ownWork.teamId,projectId:ownWork.projectId})).members.find(m=>m.id===memberRead.actorId);
 assert(actual);assert.equal(actual.revision.id,memberRead.authorFrozenRevision);
 assert.deepEqual(actual.revision.config.skills,memberRead.frozenExactSkills);
 await tab('模型与 Skills','Bot 配置');
 const editor=team+' .wy-bot-member-detail .wy-bot-editor';
 await contains(editor,'已选方法（3）');
 const pins=JSON.parse(readFileSync(join(root,'evidence','pinned-methods.json'))).entries;
 const selected=await until(()=>obs((selector,names)=>{
  const host=document.querySelector(selector);
  if(!host)return null;
  return {chips:[...host.querySelectorAll('.wy-bot-chip')].map(x=>({name:x.childNodes[0]?.textContent?.trim(),reference:x.querySelector('button')?.getAttribute('aria-label')})),
    boxes:names.map(n=>[n,[...host.querySelectorAll('.wy-bot-check-grid label')].filter(e=>[...e.childNodes].some(child=>child.nodeType===3&&child.textContent.trim()===n))
      .map(e=>({checked:e.querySelector('input')?.checked,description:e.querySelector('small')?.innerText}))])};
 },editor,['code-review','principle-prove-it-works','diagnosing-bugs']),candidate=>candidate?.chips.length===3&&candidate.boxes.every(v=>v[1].length===1),'all three bound candidate methods shown on original revision');
 for(const [name,[box]] of selected.boxes){
  assert(box.checked);
  assert(box.description.includes(pins[name].packageDigest.slice(0,10)));
  assert(selected.chips.some(chip=>chip.name===name&&chip.reference==='移除 '+pins[name].id));
 }
 const after=(await readonly('botTeams.team',{teamId:ownWork.teamId,projectId:ownWork.projectId})).members.find(m=>m.id===memberRead.actorId);
 assert.deepEqual(after.revision,actual.revision);
 assert.equal((await readonly('botWorks.get',ownWork)).run.state,'awaiting-continue');
 assert.deepEqual(result.renderedHttpRequests,[]);
 assert(result.inputs.every(a=>a.kind==='click'&&!['保存版本','继续','启动','发起独立工作'].includes(a.spec.text)));
 await screenshot('08-original-evaluator-three-candidate-methods-no-edit');
 store('same-original-evaluator-method-config-ui',{scope:ownWork,actor:memberRead.actorId,againstFrozen:original,memberRevision:actual.revision.id,
  planProjection,selected,thirdMethod:{candidateMemberBindingExists:true,selectedByOriginalTask:false,presentInOriginalTaskDeliveryOrReadReceipts:false}});
 step('same frozen evaluator revision shows three candidate method bindings; Work task sealed two',{actor:memberRead.actorId,revision:actual.revision.id,
  candidateBindings:actual.revision.config.skills,taskBindings:methods,changed:false});
}
try{
 await launch();
 if(memberRead){
  await readSameFrozenEvaluatorMethods();
  result.result='original-member-configuration-observed-only';
 }else{
  await executeHistory();
 if(expected.sourceExpectedDelivered){
  result.result='observed-scoped';
 }else{
  result.result='observed-scoped-original-failed-review';
  result.remaining='Original review turn failed, no formal review and no final delivery receipt.';
 }
 }
}catch(e){
 result.error=e.stack;
 if(e.electronStartupProcess){
  result.startupExit=e.electronStartupProcess;
  writeFileSync(join(output,'startup.log'),e.electronStartupLogs??'',{mode:0o600});
 }
 try{if(target)await screenshot('error');}catch(f){result.screenshotError=String(f);}
 process.exitCode=1;
}finally{
 try{await exit();}catch(e){result.cleanupError=e.stack;process.exitCode=1;}
 result.finishedAt=new Date().toISOString();save();
}
