import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './geometry.mjs';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.match(root,/^\/private\/tmp\/willyou-a046-feedback\.[A-Za-z0-9]{8}$/);
const repo='/Users/hx/hx/hxWork/SmartDD';
const verificationPath='/private/tmp/willyou-a005-artifact-preview-1NEgm0Nh/package-verification.json';
const receipt=JSON.parse(readFileSync(verificationPath));
const executable=realpathSync(join(receipt.appPath,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(receipt.appPath,'Contents/Resources/app.asar'));
const helper=realpathSync(join(receipt.appPath,'Contents/Resources/native/willyou-process-identity'));
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
assert.equal(receipt.asarSha256,'d58a5988236892017a46542821d74cb1ad28de5b96a04d536c9f4ff1c0205d9a');
assert.equal(hash(asar),receipt.asarSha256);assert.equal(hash(executable),receipt.executableSha256);
assert.equal(hash(helper),receipt.native['native/willyou-process-identity']);
const mode=process.argv[2], attempt=process.argv[3];
assert(['--preflight','--execute'].includes(mode));
assert.match(attempt,/^(actual|preflight)(?:-[1-9][0-9]*)?$/);
const home=join(root,'home'), cli=join(root,'cli'), data=join(root,'userData'), tmp=join(root,'tmp');
for(const d of [home,cli,data,tmp])assert.equal(realpathSync(d),d);
const guardLabels=['verify-owned-a046-feedback','quit-owned-a046-feedback'];
assert(guardLabels.every(x=>/^[a-z0-9-]{1,64}$/.test(x)));
assert.equal(process.env.HOME,home);assert.equal(process.env.TMPDIR,tmp);
assert.equal(process.env.WY_A046_RUN,'isolated-only');
assert(Object.keys(process.env).every(k=>['PATH','HOME','TMPDIR','TZ','LANG','LC_ALL','__CF_USER_TEXT_ENCODING','WY_A046_RUN'].includes(k)));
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
const seed=JSON.parse(readFileSync(join(root,'evidence','provided-original-and-safe-snapshot.json')));
assert.equal(seed.root,root);
const expected=seed.history, planned=seed.plannedInput;
const bootPath=join(root,'evidence','fixed-preview-baseline.json');
const boot=existsSync(bootPath)?JSON.parse(readFileSync(bootPath)):null;
assert(boot&&boot.samePhysicalDatabase);assert.equal(hash(db),boot.dbSha256);
const dbstat=statSync(db);assert.equal(dbstat.dev,boot.dbDevice);assert.equal(dbstat.ino,boot.dbInode);
assert.equal(hash(join(data,'capabilities','.store-id.json')),seed.storeMarkerSha256);
const sections=seed.physicalContent;
function contentIsExact(){
 for(const [name,files] of Object.entries(sections))for(const [rel,sha] of Object.entries(files)){
  const p=join(data,name,rel);assert.equal(realpathSync(p),p);assert.equal(hash(p),sha);
 }
 return true;
}
contentIsExact();
assert(boot.sourceDbIndependentCopy);
assert.equal(seed.sanitizedSourceRoot,'/private/tmp/willyou-a005-history-e.6MO9tCX8');
assert.equal(hash(seed.originalDbReference),boot.dbSha256);
function sourceIsExact(){
 for(const [path,digest] of Object.entries(seed.sourcePreservation)){
  const file=join(seed.sanitizedSourceRoot,path);
  assert.equal(realpathSync(file),file);assert.equal(hash(file),digest);
 }
 return true;
}
sourceIsExact();
if(mode==='--preflight'){
 console.log(JSON.stringify({case:'M17-A046',asarSha256:hash(asar),executable,root,mode,started:false,guardLabels,
  closedExactCopy:boot.dbSha256,work:expected.workId,delivery:expected.verifiedDelivery.receiptId}));
 process.exit(0);
}
assert(!existsSync(output));mkdirSync(output,{mode:0o700});
const result={case:'M17-A046',attempt,root,sanitizedDbSha256:boot?.dbSha256??seed.sanitizedDbSha256,packageVerificationSha256:hash(verificationPath),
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
 },q=>q.clickable,'Live selector '+JSON.stringify(spec));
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
 'botExecution.attemptOutcomes','botExecution.deliveryReadiness','botExecution.gates','botWorks.list','botWorks.launchHistory','botGroup.list','botGroup.receipt'].includes(method));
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
  const tasks=await readonly('agentTasks.list');
  assert.equal(tasks.filter(t=>['working','waiting'].includes(t.status)).length,0,'active tasks require native modal, no blind input');
  rec.request=await current.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+")throw Error('Own isolated A046 App only');setTimeout(()=>E.app.quit(),80);return true})()",{label:guardLabels[1],synchronous:true});
  rec.exit=await current.waitForExit(25000);assert.equal(rec.exit.code,0);assert.equal(rec.exit.signal,null);
 }catch(e){error=e;rec.error=String(e);await current.close();try{rec.fallback=await current.waitForExit(6000);}catch(f){rec.fallbackError=String(f);}}
 finally{
  rec.rendererErrors=current.rendererErrors;writeFileSync(join(output,'instance.log'),current.logs(),{mode:0o600});await current.close();app=undefined;rec.ownerAfter=who(pid);
  rec.fixtureSourceUnchanged=contentIsExact();rec.readOnlyA005SourceUnchanged=sourceIsExact();
  rec.walClosed=(!existsSync(db+'-wal')||statSync(db+'-wal').size===0);result.cleanup=rec;save();
 }
 assert.equal(rec.ownerAfter.state,'stopped');assert(rec.fixtureSourceUnchanged);assert(rec.readOnlyA005SourceUnchanged);assert(rec.walClosed);
 if(error)throw error;
}
const group='[data-testid="bot-group"]',detail=group+' .wy-bot-work-detail',pane=group+' .wy-bot-work-pane';
const requirement='[data-testid="bot-requirement-card"]',viewer='[data-testid="agent-attachment-preview"]';
const planScope={projectId:expected.projectId,teamId:expected.teamId,workId:expected.workId};
const scope={...planScope,origin:{kind:'group',groupId:expected.groupId}};
const runScope={...planScope,workRunId:expected.runId};
const want=expected.artifact;
const artRef={artifactId:want.artifactId,versionId:want.versionId,ordinal:want.ordinal,digest:want.digest};
const digestString=s=>createHash('sha256').update(s).digest('hex');
function saveReceipt(name,value){writeFileSync(join(output,name+'.json'),JSON.stringify(value,null,2)+'\n',{mode:0o600});}
function resultSection(text){
 const split=text.split('\n## 成果及准确引用\n',2);
 assert.equal(split.length,2);
 return split[1].split('\n## 完成内容与可判证据\n',1)[0].trim();
}
async function checkOriginal(){
 const work=await readonly('botWorks.get',scope);
 assert.equal(work.id,expected.workId);assert.equal(work.run.id,expected.runId);assert.equal(work.run.state,'delivered');
 assert.equal(work.requirement.id,expected.requirementId);assert.equal(work.requirement.digest,expected.requirementDigest);
 assert.deepEqual(work.requirement.acceptanceCriteria,expected.requirement.acceptanceCriteria);
 assert.equal(work.requirement.markdown,expected.requirementFile.text);
 const plan=await readonly('botPlans.current',planScope);
 assert.equal(plan.sealed.id,expected.sealedPlan.id);assert.equal(plan.sealed.ordinal,3);assert.equal(plan.sealed.digest,expected.sealedPlan.digest);
 assert.deepEqual(plan.sealed.document,expected.sealedPlan.document);
 const frozen=await readonly('botWorks.frozenMembers',scope);assert.equal(frozen.members.length,1);
 assert.equal(frozen.members[0].id,expected.member.id);assert.deepEqual(frozen.members[0].review,{kind:'none'});
 assert.equal(frozen.members[0].id,plan.sealed.document.entries[0].ownerInstanceId);
 const attempts=await readonly('botExecution.attempts',runScope);assert.equal(attempts.length,1);
 const [attempt]=attempts;assert.equal(attempt.id,expected.attempt.id);assert.equal(attempt.state,'completed');
 assert.equal(attempt.actual.taskId,expected.attempt.taskId);assert.equal(attempt.actual.turnId,expected.attempt.turnId);
 const list=await readonly('botExecution.artifacts',runScope);assert.equal(list.length,1);assert.deepEqual(list[0].ref,artRef);
 const picked=await readonly('botExecution.artifact',{scope:runScope,ref:artRef});
 assert.deepEqual(picked.ref,artRef);assert.equal(picked.markdown,want.file.text);
 assert.equal(digestString(picked.markdown),want.digest);assert.equal(picked.source.taskId,want.sourceTaskId);assert.equal(picked.source.turnId,want.sourceTurnId);
 assert.equal(picked.gitProof,null);
 const quality=await readonly('botExecution.artifactQuality',{scope:runScope,ref:artRef});
 const outcomes=await readonly('botExecution.attemptOutcomes',{scope:runScope,attemptId:attempt.id});
 const delivery=await readonly('botExecution.deliveryReadiness',runScope);

 assert.equal(quality.state,'PASS');assert.equal(quality.validation.length,1);
 assert.equal(quality.validation[0].key,'ac1-result-exact');assert.equal(quality.validation[0].status,'PASS');
 assert.deepEqual(quality.validation[0].evidenceIds,[expected.evidence.id]);
 assert.deepEqual(quality.gates,[]);assert.deepEqual(quality.historicalReviews,[]);assert.deepEqual(outcomes.recordedReviews,[]);
 assert.equal(delivery.delivery.state,'delivered');assert.equal(delivery.delivery.id,expected.verifiedDelivery.receiptId);
 assert.deepEqual(delivery.delivery.source,expected.deliveryRequest.source);assert.equal(delivery.delivery.summary,expected.deliveryRequest.summary);
 assert.equal(delivery.nodes.length,1);assert.equal(delivery.nodes[0].nodeKey,expected.attempt.nodeKey);
 return {work,plan,frozen,attempt,picked,quality,outcomes,delivery};
}
function planUi(selector){
 const root=document.querySelector(selector);
 if(!root)return null;
 return {text:root.innerText,nodes:Array.from(root.querySelectorAll('.wy-bot-plan-node')).map(x=>x.innerText),
  planLabels:Array.from(root.querySelectorAll(':scope > .wy-bot-card h4')).map(x=>x.innerText),
  reviewContract:root.querySelector('[aria-label="计划条件与绑定"]')?.innerText??'',
  independentChecks:root.querySelectorAll('[aria-label="计划条件与绑定"] details').length,alerts:Array.from(root.querySelectorAll('[role="alert"]')).map(x=>x.innerText)};
}
function editor(selector){
 const pane=document.querySelector(selector);
 if(!pane)return null;
 const body=pane.querySelector('.fw-content'),view=body?.querySelector('.cm-content')?.cmTile?.root?.view;
 return {name:pane.getAttribute('aria-label'),source:pane.querySelector('[data-testid="bot-attachment-source"]')?.textContent?.trim(),
  original:view?.state.doc.toString()??null,readOnly:view?.state.readOnly??null,
  editables:body?.querySelectorAll('[contenteditable=true],textarea:not([readonly]),input:not([readonly])').length??null,
  alert:pane.querySelector('[role="alert"]')?.innerText??null};
}
async function inspectOriginalInApp(){
 await click({selector:'[data-testid="nav-home"]'});
 await click({selector:'[data-testid="sidebar-project"][data-project-id='+JSON.stringify(expected.projectId)+'] [data-testid="sidebar-project-team"]'});
 await contains(group,expected.teamName);
 await click({selector:group+' .wy-bot-work-list button',childSelector:'strong',childText:expected.title});
 await contains(detail+' h2',expected.title);
 await contains(detail+' .wy-bot-detail-head','已交付');
 await contains(requirement,expected.requirement.acceptanceCriteria[0].description);
 await contains(requirement,'精确版本：'+expected.requirementDigest.slice(0,14));
 await screenshot('actual-confirmed-requirement-and-delivered-work');
 await tab('成果','团队工作四页签');
 await contains(pane,'原负责人交付回执及安全收尾已核。');
 await contains(pane,expected.verifiedDelivery.receiptId);
 await contains(pane,expected.deliveryRequest.source.taskId);
 const deliveryPreview=await obs(s=>document.querySelector(s+' .wy-bot-card pre.wy-bot-document')?.textContent??'',pane);
 assert.equal(deliveryPreview,expected.deliveryRequest.summary);
 await click({selector:pane+' > button.wy-bot-row-link',childSelector:'strong',childText:want.outputKey+' · '+want.type});
 const artCard=pane+' .wy-bot-card:has(> label select)';
 await contains(artCard,want.digest);
 await contains(artCard,expected.expectedLiteral);
 await contains(artCard,'真实验证证据：'+expected.evidence.id);
 const presented=await obs(s=>{
  const card=document.querySelector(s),choice=card?.querySelector('select'),checks=card?.querySelector('.wy-bot-checklist');
  return {id:choice?.value,versions:Array.from(choice?.options??[]).map(o=>o.value),text:card?.innerText??'',
    validation:checks?.innerText??'',reviewRows:Array.from(card?.querySelectorAll('summary')??[]).filter(x=>x.textContent.includes('原独立复核收据')).length};
 },artCard);
 assert.equal(presented.id,want.versionId);assert.deepEqual(presented.versions,[want.versionId]);
 assert(presented.validation.includes('通过')&&presented.validation.includes('ac1-result-exact'));
 assert.equal(presented.reviewRows,0);assert(!presented.text.includes('查看成果 V1 原版本差异'));
 await screenshot('actual-delivery-facts-and-self-validation');
 step('original delivered receipt and self-check remain visible',{receiptId:expected.verifiedDelivery.receiptId,
  source:expected.deliveryRequest.source,versions:presented.versions,validation:presented.validation,reviewRows:presented.reviewRows,proofDigest:expected.evidence.digest});
 await button('打开成果 V'+want.ordinal+' 原件（只读）',artCard+' button');
 const view=await until(()=>obs(editor,viewer),v=>typeof v?.original==='string'||!!v?.alert,'actual sealed original FileContent document opened');
 if(view.alert){step('actual original file preview error',view);throw Error(view.alert);}
 assert.equal(view.name,want.relativePath.split('/').at(-1));
 assert(view.source.includes('成果 V'+want.ordinal+' · 原件 · 只读 · '+want.digest.slice(0,12)));
 assert.equal(view.original,want.file.text);
 const originalDigest=digestString(view.original);
 assert.equal(originalDigest,want.digest);
 assert.equal(resultSection(view.original),expected.expectedLiteral);
 assert.equal(view.readOnly,true);assert.equal(view.editables,0);
 await screenshot('actual-sealed-original-file-preview');
 step('historical file preview has original bytes and fulfilled original AC1',{source:view.source,bytes:Buffer.byteLength(view.original),
  sha256:originalDigest,result:resultSection(view.original),fileName:view.name,editorReadOnly:view.readOnly,editables:view.editables});
 await click({selector:'button[aria-label="关闭附件预览"]'});
 await until(()=>obs(s=>!document.querySelector(s),viewer),Boolean,'actual original attachment preview normally closed');
 await contains(artCard,want.digest);
 const current=await checkOriginal();
 await contains(detail+' h2',expected.title);
 assert.equal(current.picked.markdown,want.file.text);assert.equal(result.renderedHttpRequests.length,0);
 step('closed preview returns to the same delivered original Work and V1',{workId:current.work.id,delivery:current.delivery.delivery.id,versionId:current.picked.ref.versionId,rendererHttpRequests:0});
 await screenshot('returned-to-original-work-after-closing-file');
}
const messages='[data-testid="bot-group-messages"]',draftSelector='[data-testid="bot-work-draft"]';
const groupScope={projectId:expected.projectId,teamId:expected.teamId,groupId:expected.groupId};
const oldMessagesScope={...groupScope,workId:expected.workId};
const taskFacts=taskList=>taskList.map(t=>({taskId:t.taskId,status:t.status}));
function assertGroupReceipt(v){
 assert(v&&v.kind==='reply');
 assert.equal(v.workId,expected.workId);
 assert.equal(v.text,planned.feedback);
 assert.equal(v.recipient.id,expected.member.id);
 assert.equal(v.recipient.revisionId,expected.member.revisionId);
 assert.equal(v.state,'blocked');assert.equal(v.turnState,null);
 assert.equal(v.taskId,null);assert.equal(v.turnId,null);assert.equal(v.reply,null);
 assert.equal(v.initialRevisionId,null);
 assert(v.detail.includes('原冻结负责人已结束或不可核'));
}
async function typeField(selector,value,fieldName){
 await click({selector});
 const before=await obs(s=>{const node=document.querySelector(s);return {focused:document.activeElement===node,value:node?.value};},selector);
 assert.deepEqual(before,{focused:true,value:''},fieldName+' must be the active empty control');
 await input('insertText',{text:value});
 await until(()=>obs(s=>{const node=document.querySelector(s);return {focused:document.activeElement===node,value:node?.value};},selector),
  o=>o.focused&&o.value===value,'exact real input '+fieldName);
 result.inputs.push({kind:'insert-text',selector,fieldName,bytes:Buffer.byteLength(value,'utf8'),sha256:digestString(value)});save();
}
async function submitFeedback(){
 await contains(messages,'当前 Work 消息');
 const exactBefore=await readonly('botWorks.list',{projectId:expected.projectId,teamId:expected.teamId});
 assert.equal(exactBefore.length,1);assert.equal(exactBefore[0].id,expected.workId);
 const before=(await readonly('botGroup.list',oldMessagesScope)).items;assert.deepEqual(before,[]);
 const beforeTasks=taskFacts(await readonly('agentTasks.list'));
 assert(beforeTasks.length>=1&&!beforeTasks.some(t=>['working','waiting'].includes(t.status)));
 await button('回复当前工作',messages+' button');
 const composer=messages+' textarea[aria-label="给团队发消息"]';
 await until(()=>obs(s=>document.querySelector(s)?.placeholder??null,composer),s=>s==='补充当前工作，范围变化仍须确认','only current Work reply mode');
 await typeField(composer,planned.feedback,'当前 Work 缺陷反馈');
 await button('发送给团队',messages+' button');
 const article=await until(()=>obs((s,text)=>{
  const root=document.querySelector(s),items=Array.from(root?.querySelectorAll('.wy-bot-real-message')??[]).filter(a=>a.innerText.includes(text));
  return items.length===1?{text:items[0].innerText,state:items[0].querySelector('.wy-bot-status')?.getAttribute('data-state'),
    originalTaskLink:Array.from(items[0].querySelectorAll('button')).some(b=>b.innerText==='查看原负责人会话')}:null;
 },messages,planned.feedback),r=>r?.state==='blocked'&&r.text.includes('原冻结负责人已结束或不可核'),'stored user feedback with original ended leader');
 assert(!article.originalTaskLink);
 const [saved]=await until(async()=> (await readonly('botGroup.list',oldMessagesScope)).items,a=>a.length===1,'one actual retained feedback');
 assertGroupReceipt(saved);
 const receipt=await readonly('botGroup.receipt',{...groupScope,requestId:saved.requestId});
 assert.deepEqual(receipt,saved);
 assert.deepEqual(await readonly('botWorks.list',{projectId:expected.projectId,teamId:expected.teamId}),exactBefore);
 assert.deepEqual(taskFacts(await readonly('agentTasks.list')),beforeTasks);
 await screenshot('02-old-work-feedback-saved-with-ended-lead');
 step('old Work keeps user reply with the ended original leader and no new turn',{article,receipt,sameTaskList:true});
 return {receipt,beforeTasks,exactBefore};
}
async function createFollowup(old){
 await button('新建 Work',group+' > header button');
 await contains(draftSelector,'发起新 Work');
 assert.equal(await obs(s=>document.querySelector(s)?.value,draftSelector+' label:has(> select) select'),seed.fixtureProjectDirectory.id);
 await typeField(draftSelector+' input[placeholder="例如：完善工作流中的任务提醒"]',planned.title,'独立工作标题');
 await typeField(draftSelector+' textarea[placeholder="目标、包含/不包含、业务规则、约束及必要背景"]',planned.markdown,'独立需求正文');
 await typeField(draftSelector+' input[aria-label="验收条件 1"]',planned.acceptance,'独立 AC1');
 await screenshot('03-independent-work-form-before-save');
 await button('保存需求草稿',draftSelector+' button');
 await contains(detail+' h2',planned.title);
 await contains(requirement,'需求确认稿 · V1');await contains(requirement,'需求草稿');await contains(requirement,planned.acceptance);
 const both=await until(()=>readonly('botWorks.list',{projectId:expected.projectId,teamId:expected.teamId}),rows=>rows.length===2,'two independent Work identities');
 const d=both.find(w=>w.requirement.title===planned.title); assert(d&&d.id!==expected.workId);
 const isolated={...planScope,workId:d.id,origin:scope.origin};
 const tokens={id:d.id,revisionId:d.requirement.id,digest:d.requirement.digest,ordinal:d.requirement.number};
 assert.equal(d.requirement.number,1);assert.equal(d.requirement.markdown,planned.markdown);
 assert.deepEqual(d.requirement.acceptanceCriteria,[{id:'AC1',description:planned.acceptance}]);
 assert.equal(d.state,'draft');assert.equal(d.run,null);assert.equal(d.confirmation,null);
 assert.notEqual(d.requirement.id,expected.requirementId);assert.notEqual(d.requirement.digest,expected.requirementDigest);
 assert.deepEqual(both.find(x=>x.id===expected.workId),old.exactBefore[0]);
 assert.deepEqual((await readonly('botGroup.list',{...groupScope,workId:d.id})).items,[]);
 assert.deepEqual((await readonly('botGroup.list',oldMessagesScope)).items,[old.receipt]);
 assert.deepEqual(await readonly('botWorks.launchHistory',isolated),[]);
 assert.deepEqual(taskFacts(await readonly('agentTasks.list')),old.beforeTasks);
 await screenshot('04-independent-v1-draft');
 step('new independent Work V1 saved as exact draft and has no own message or Run',{tokens,d,explicitOriginalReferenceOnly:true});
 await button('确认此需求版本',requirement+' button');
 await contains(requirement,'需求已确认');
 const confirmed=await until(()=>readonly('botWorks.get',isolated),w=>w.state==='confirmed','exact standalone requirement confirmation');
 assert.equal(confirmed.run,null);assert.equal(confirmed.requirement.id,tokens.revisionId);
 assert.equal(confirmed.requirement.digest,tokens.digest);
 assert.equal(confirmed.confirmation.revisionId,tokens.revisionId);
 assert.equal(confirmed.confirmation.requirementDigest,tokens.digest);
 assert.equal(confirmed.confirmation.actorRef,'local-user');
 assert.notEqual(confirmed.confirmation.id,old.exactBefore[0].confirmation.id);
 assert.deepEqual(await readonly('botWorks.launchHistory',isolated),[]);
 assert.deepEqual(taskFacts(await readonly('agentTasks.list')),old.beforeTasks);
 await screenshot('05-followup-confirmed-with-no-start');
 step('one separate local user confirmation for the same new V1 and no launch',{tokens,confirmation:confirmed.confirmation,run:confirmed.run});
 return confirmed;
}
async function recheckOld(old,confirmed){
 await click({selector:group+' .wy-bot-work-list button',childSelector:'strong',childText:expected.title});
 await contains(detail+' h2',expected.title);await contains(detail+' .wy-bot-detail-head','已交付');
 await contains(messages,planned.feedback);
 await tab('成果','团队工作四页签');
 await contains(pane,expected.verifiedDelivery.receiptId);
 const raw=await checkOriginal();
 assert.deepEqual(raw.work,old.exactBefore[0]);
 assert.deepEqual((await readonly('botGroup.list',oldMessagesScope)).items,[old.receipt]);
 assert.deepEqual((await readonly('botGroup.list',{...groupScope,workId:confirmed.id})).items,[]);
 assert.deepEqual(taskFacts(await readonly('agentTasks.list')),old.beforeTasks);
 assert.deepEqual(result.renderedHttpRequests,[]);
 saveReceipt('read-only-old-delivery-and-followup-receipts',{old:raw,followup:confirmed,feedback:old.receipt});
 await screenshot('06-returned-exact-old-delivery-after-unrelated-confirmation');
 step('old Work same original delivery, requirement and artifact after new authorization',{work:raw.work.id,artifact:raw.picked.ref,receipt:raw.delivery.delivery.id,
  newWork:confirmed.id,newConfirmation:confirmed.confirmation.id,noNewTurnsExpected:true});
}
try{
 await launch();
 await inspectOriginalInApp();
 const old=await submitFeedback();
 const confirmed=await createFollowup(old);
 await recheckOld(old,confirmed);
 result.result='observed-scoped';
}catch(e){
 result.error=e.stack;
 if(e.electronStartupProcess){result.startupExit=e.electronStartupProcess;writeFileSync(join(output,'startup.log'),e.electronStartupLogs??'',{mode:0o600});}
 try{if(target)await screenshot('error');}catch(f){result.screenshotError=String(f);}
 process.exitCode=1;
}finally{
 try{await exit();}catch(e){result.cleanupError=e.stack;process.exitCode=1;}
 result.finishedAt=new Date().toISOString();save();
}
