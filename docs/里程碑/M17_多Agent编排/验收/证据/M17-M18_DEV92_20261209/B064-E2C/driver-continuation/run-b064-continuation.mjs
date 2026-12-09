import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,realpathSync,readFileSync,readdirSync,writeFileSync,mkdirSync,lstatSync} from 'node:fs';
import {execFileSync,spawnSync} from 'node:child_process';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {ROOT,MODEL,PROMPTS,ANSWERS,PORT,startFixed,vacancy} from './b064-local-text-only.mjs';
import {locate,expression,stableHoverPoint,assertFinalStablePoint} from './geometry.mjs';
const W=realpathSync(dirname(process.argv[1]));assert.equal(W,join(ROOT,'driver-continuation'));
const R='/private/tmp/willyou-bot-development.g3HVpS',F=join(R,'DEV87-source'),bundle=join(R,'DEV87-release/mac-arm64/WillYou.app'),exe=join(bundle,'Contents/MacOS/WillYou'),helper=join(bundle,'Contents/Resources/native/willyou-process-identity');
const DATA=join(ROOT,'userData'),HOME=join(ROOT,'home'),sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex'),read=p=>JSON.parse(readFileSync(p,'utf8'));
const seedPath=join(ROOT,'evidence/actual-seed.json'),priorPath=join(ROOT,'evidence/independent-closed-E-seed.json');
assert.equal(sha(seedPath),'b6b6c9208332485f888b1908bce500cc185680d8203e6b24f40261d26c0eb3d9');assert.equal(sha(priorPath),'dd1e6f292e28db01cf7ef7dd2b4c8deee2bf6a22ffd4b06fe009ed0d44849bb2');
const selectedAnchorPath=join(W,'selected-anchor.json'),lateAnchorPath=join(W,'late-library-anchor.json');
assert.equal(sha(selectedAnchorPath),'75aa308986cd434e0aa92a191e3ab681069ade03271922b80e97e9ef483425bd');assert.equal(sha(lateAnchorPath),'ef114723521a274033bd30ab59680dfe2b21c4eb8cf326a5ef198c9008bea457');
const selectedAnchor=read(selectedAnchorPath),lateAnchor=read(lateAnchorPath);assert(selectedAnchor.actualEntrySelectionKnownSuccessNotUnknown&&selectedAnchor.original27ExactlyReconstructed&&selectedAnchor.root===ROOT);
const originalResult=join(ROOT,'actual-e/root-result.json');assert.equal(sha(originalResult),selectedAnchor.originalRootResultSHA256);assert.equal(sha(selectedAnchor.actualManagedScreenshot.path),selectedAnchor.actualManagedScreenshot.sha256);
const seed=read(seedPath),prior=read(priorPath);assert(prior.passed&&seed.root===ROOT&&seed.data===DATA&&seed.home===HOME&&seed.profile.id==='62dae878-1a1d-4338-bd20-ac800bafb0b6');
const manifestPath=join(R,'DEV87-source-manifest.json'),mf=read(manifestPath),hashes=read(join(R,'DEV87-build/packaged-hashes.json'));assert.equal(sha(manifestPath),hashes.sourceManifestSha256);assert.equal(hashes.sourceManifestSha256,'581abaa461b219bffcc139e7cf57ae3e64af7bf68a4488c67a5e43ab13c6eb95');
for(const x of [...mf.overlay,...mf.approvedAssets])assert.equal(sha(join(F,x.path)),x.sha256,x.path);
assert.equal(sha(join(bundle,'Contents/Resources/app.asar')),hashes.asarSha256);assert.equal(hashes.asarSha256,'5fd0df42e03d537404fc50215b0c5d24e41a690997540363fd473431d5eea883');assert.equal(sha(exe),hashes.executableSha256);assert.equal(sha(helper),hashes.nativeProcessIdentitySHA);
const driverHashes=Object.fromEntries(['run-b064-continuation.mjs','audit-b064-continuation.py','geometry.mjs','b064-local-text-only.mjs','b064-environment.mjs','text-only-preflight.mjs','selected-anchor.json','late-library-anchor.json'].map(x=>[x,sha(join(W,x))]));
const py='/Library/Frameworks/Python.framework/Versions/3.11/bin/python3';
const mode=process.argv[2];assert(['--plan','actual'].includes(mode));
const initialDB=join(DATA,'smartdd.db');assert.equal(sha(initialDB),selectedAnchor.dbSHABeforeAndAfter);assert.equal(realpathSync(HOME),HOME);assert(lstatSync(HOME).isDirectory()&&!lstatSync(HOME).isSymbolicLink());
assert.equal(sha(seed.originalDocument.path),seed.originalDocument.sha256);assert.equal(sha(seed.skill.sourcePath),seed.skill.sourceOriginal.sha256);assert.equal(lstatSync(seed.skill.sourcePath).ino,Number(seed.skill.sourceOriginal.physical.ino));
function holder(){const f=prior.exactDataFiles.map(v=>v.path);const x=spawnSync('/usr/sbin/lsof',['-nP','-t','--',...f],{encoding:'utf8',timeout:8000});return {code:x.status,stdout:x.stdout,stderr:x.stderr,error:x.error?.message??null};}
function noHolder(p){assert.equal(p.code,1);assert.equal(p.stdout,'');assert.equal(p.stderr,'');assert.equal(p.error,null);}
if(mode==='--plan'){const e=[expression(skillView,seed.skill.name),expression(scheduleView,seed.schedule.config.title),expression(homeView),expression(locate,{selector:'[data-testid=nav-apps]'}),expression(locate,{selector:'.m13-dialog-foot button',text:'纳管'}),expression(locate,{selector:'.m13-dialog-foot button',text:'取消纳管'})];for(const q of e)new Function('return '+q);console.log(JSON.stringify({mode,dynamicExpressionChecks:e.length,root:ROOT,sourceManifest:hashes.sourceManifestSha256,asar:hashes.asarSha256,driverHashes,profile:seed.profile.id,provider:seed.provider,prompts:PROMPTS,sourcePaths:363,skill:seed.skill,schedule:seed.schedule,knownOriginalSelectedDBSHA:selectedAnchor.dbSHABeforeAndAfter,originalSelectionAlreadyCompleted:true,noRepeatedManageAction:true,oldResultSHA:selectedAnchor.originalRootResultSHA256,appLaunched:false,actualProviderCalls:0,listenerStarted:false,localPortNotProbed:true},null,2));process.exit(0);}
noHolder(holder());vacancy();
assert.equal(process.env.B064_OWN,'DEV87-private-inert-skill-continuation-only');
assert.deepEqual(Object.keys(process.env).filter(k=>!['PATH','HOME','TMPDIR','LANG','TZ','B064_OWN','__CF_USER_TEXT_ENCODING'].includes(k)),[]);
assert.equal(realpathSync(process.env.HOME),HOME);assert.equal(process.env.PATH,'/Users/liubu/.local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin');
for(const t of ['codex','claude','agy'])assert.equal(execFileSync('/bin/sh',['-c','command -v "$1"','check',t],{encoding:'utf8'}).trim(),'/Users/liubu/.local/bin/'+t);
const tmp=realpathSync(process.env.TMPDIR);assert(/^\/private\/tmp\/willyou-b064-e-ui\.[A-Za-z\d]+$/.test(tmp));assert.deepEqual(readdirSync(tmp),[]);
const dirs={HOME,XDG_CONFIG_HOME:join(ROOT,'ui-config'),XDG_DATA_HOME:join(ROOT,'ui-data'),XDG_CACHE_HOME:join(ROOT,'ui-cache')};for(const d of Object.values(dirs)){assert.equal(realpathSync(d),d);assert(lstatSync(d).isDirectory()&&!lstatSync(d).isSymbolicLink());}
const out=join(ROOT,'continuation-e');assert(!existsSync(out));mkdirSync(out,{mode:0o700});
const isolation={...dirs,SMARTDD_CLI_HOME:DATA,SMARTDD_USER_DATA:DATA,TMPDIR:tmp,CODEX_HOME:join(DATA,'.codex'),CLAUDE_CONFIG_DIR:join(DATA,'.claude'),ZDOTDIR:HOME,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',DISABLE_AUTOUPDATER:'1',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1'};
const report={case:'M18-B064 continuation-only from confirmed already-selected private source, new ordinary S and real one cancellation then R; no repeated management or old request',root:ROOT,knownOriginalSelectedAnchorSHA:sha(selectedAnchorPath),originalE2ResultSHA:sha(originalResult),source:hashes.sourceManifestSha256,asar:hashes.asarSha256,driverHashes,owner:null,steps:[],inputs:[],audits:[],errors:[],actualExternalSuppliers:0,actualToolOutputs:0,startedAt:new Date().toISOString()};
const save=()=>writeFileSync(join(out,'root-result.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});save();
const {openElectron}=await import(pathToFileURL(join(F,'scripts/lib/electron-harness.mjs')).href);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let app,pid,birth,target,fixture;const ids={},nativeProcesses=new Map();
function ident(p){const g=JSON.parse(execFileSync(helper,[String(p)],{encoding:'utf8',timeout:3000,maxBuffer:4096}));assert.equal(g.schema,1);if(g.state==='running')assert.equal(g.pid,p);return g;}
async function guard(){assert(app&&pid===app.processId&&target&&birth);const g=ident(pid);assert.equal(g.state,'running');assert.equal(g.startedAt,birth);const t=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(t.targetId,target.targetId);assert.equal(t.url,target.url);assert.equal(t.type,'page');assert.equal(await app.evaluate('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))'),true);return true;}
const readUI=async(fn,...a)=>{await guard();return app.evaluate(expression(fn,...a));};
async function until(fn,pred,label,ms=25000){let last;const end=Date.now()+ms;while(Date.now()<end){await guard();if(fixture?.report.poisoned)throw Error('Original local fixture rejected; no reissue: '+JSON.stringify(fixture.report.denials));last=await fn();if(pred(last))return last;await sleep(120);}throw Error('Timed out on actual '+label+': '+JSON.stringify(last)?.slice(0,650));}
async function find(spec){let last;const end=Date.now()+12000;while(Date.now()<end){last=await readUI(locate,spec);if(last.clickable)return last;if(last.hover&&last.x!=null&&last.y!=null){await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});}
 else if(last.scroll){await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:last.scroll.x,y:last.scroll.y,deltaX:0,deltaY:last.scroll.delta});report.inputs.push({kind:'layout-only wheel',spec,scroll:last.scroll});save();}await sleep(110);}throw Error('Actual control unreachable: '+JSON.stringify(spec)+' '+JSON.stringify(last));}
async function click(spec,label){
 const initial=await find(spec),stable=await stableHoverPoint({initial,measure:pt=>readUI(locate,spec,pt),move:async pt=>{await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:pt.x,y:pt.y});}});
 assertFinalStablePoint(stable,await readUI(locate,spec,stable.point));const row={kind:'actual guarded UI',label,spec,point:stable.point,pressed:true,released:false};report.inputs.push(row);save();await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...stable.point});await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...stable.point});row.released=true;save();
}
async function shot(name){await guard();const im=await app.cdp('Page.captureScreenshot',{format:'png'});const f=join(out,name+'.png');writeFileSync(f,Buffer.from(im.data,'base64'),{mode:0o600});return {file:name+'.png',sha256:sha(f)};}
async function stage(name,fn){const s={id:name,state:'started',startedAt:new Date().toISOString()};report.steps.push(s);save();try{s.actual=await fn();s.state='observed-pass';s.endedAt=new Date().toISOString();save();return s.actual;}catch(e){s.error=String(e?.stack??e);s.state='observed-fail';s.endedAt=new Date().toISOString();save();try{await shot(name+'-failure')}catch{}throw e;}}
const call=(m,phase,taskIds=[])=>JSON.parse(execFileSync(py,[join(W,'audit-b064-continuation.py'),m,phase,...taskIds],{encoding:'utf8',timeout:15000,maxBuffer:5*1024*1024}));
async function biz(label,phase,taskIds){await guard();const a=call('live',phase,taskIds);report.audits.push({label,a});save();return a;}
const ownData=JSON.stringify(DATA);
const mainIdentity="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds}))}})()";
const ownQuit="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+ownData+")throw Error('Own App only');setTimeout(()=>E.app.quit(),50);return true})()";
new Function('return '+mainIdentity);new Function('return '+ownQuit);
function homeView(){const p=document.querySelector('[data-testid="home-project"]'),d=document.querySelector('[data-testid="home-cwd"]'),v=document.querySelector('[data-testid="home-input"]'),b=document.querySelector('[data-testid="home-launch"]'),perm=document.querySelector('[data-testid="home-permission"]'),model=document.querySelector('.agent-model-pill');return p&&d&&v&&b&&perm&&model?{project:p.innerText.trim(),cwd:d.getAttribute('title'),input:v.value,inputFocused:document.activeElement===v,launchDisabled:b.disabled,permission:perm.innerText.trim(),model:model.innerText.trim(),modelTitle:model.getAttribute('title')}:null;}
const projectRow='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(seed.ordinary.projectId)+']';
function skillView(name){
 const row=[...document.querySelectorAll('button.m13-cap')].find(el=>el.querySelector('.m13-cap-main b')?.textContent?.trim()===name);
 const dialog=[...document.querySelectorAll('.m13-dialog')].find(el=>el.querySelector('h2')?.textContent?.trim()===name);
 const search=document.querySelector('input[aria-label="搜索 Skill 或 MCP"]');
 return {page:[...document.querySelectorAll('.m10-page-head h1')].some(x=>x.textContent?.trim()==='技能'),row:row?{text:row.innerText,pill:row.querySelector('.m13-pill')?.textContent?.trim(),title:row.querySelector('.m13-cap-main b')?.textContent?.trim()}:null,dialog:dialog?{text:dialog.innerText,buttons:[...dialog.querySelectorAll('.m13-dialog-foot button')].map(x=>({text:x.textContent?.trim(),disabled:x.disabled}))}:null,search:search?.value??null,searchFocused:search?document.activeElement===search:false};
}
function scheduleView(title){const row=[...document.querySelectorAll('.scheduled-sidebar .schedule-side-entry')].find(e=>e.querySelector('.schedule-side-name')?.getAttribute('title')===title);return {headed:[...document.querySelectorAll('.scheduled-sidebar h2')].some(e=>e.textContent?.trim()==='定时任务'),row:row?{text:row.innerText,active:row.getAttribute('aria-current')}:null,body:document.querySelector('.scheduled-sidebar')?.innerText??''};}
async function skillItem(expected){
 return until(async()=>{const v=await app.invoke('capabilities.managedList');const own=v.items.filter(x=>x.name===seed.skill.name||x.sourcePath===seed.skill.sourcePath);assert(own.length<=1);if(own.length)assert.equal(own[0].sourcePath,seed.skill.sourcePath);return own[0]??null;},v=>!!v&&v.status===expected&&v.kind==='skill'&&v.sourceScope==='user'&&v.runner==='claude'&&v.enabled===true&&v.managed===(expected==='managed')&&!v.autoApprove,'actual read-only original Skill '+expected,20000);
}
async function openSkills(){
 await click({selector:'[data-testid="nav-apps"]'},'open original global custom/skills workspace');
 await click({selector:'.m10-sidebar button.m10-nav',text:'技能'},'open original Skills directory');
 await until(()=>readUI(skillView,seed.skill.name),x=>x?.page,'actual Skill page');
 // No repeated explicit scan or management request. Opening the original page may perform its own read-only discovery.
 const initial=await until(()=>readUI(skillView,seed.skill.name),x=>x.page&&x.search!==null,'original Skills search');
 if(initial.search===''){await click({selector:'input[aria-label="搜索 Skill 或 MCP"]'},'focus exact Skills search');assert((await readUI(skillView,seed.skill.name)).searchFocused);await app.cdp('Input.insertText',{text:seed.skill.name});}
 else assert.equal(initial.search,seed.skill.name);
 await until(()=>readUI(skillView,seed.skill.name),x=>x.search===seed.skill.name&&x.row?.title===seed.skill.name&&x.row.text.includes(seed.skill.sourcePath),'exact original private Skill row');
}
async function showSkill(expected){
 const v=await skillItem(expected);
 await click({selector:'button.m13-cap',childSelector:'.m13-cap-main b',childText:seed.skill.name},'open exact original private Skill detail');
 const ui=await until(()=>readUI(skillView,seed.skill.name),x=>x.dialog?.text.includes(seed.skill.sourcePath)&&x.row?.pill===(expected==='new'?'新发现':'已纳管'),'actual exact original Skill detail');
 return {v,ui,screenshot:await shot('skill-'+expected+'-detail')};
}
async function changeSkill(expected,next,label){
 assert(expected==='managed'&&next==='new','only original known selection may now be cancelled once');
 const old=await showSkill(expected),button='取消纳管';
 assert(old.ui.dialog.buttons.some(b=>b.text===button&&!b.disabled));
 await click({selector:'.m13-dialog-foot button',text:button},label);
 const current=await skillItem(next);
 assert.equal(current.id,old.v.id);
 const ui=await until(()=>readUI(skillView,seed.skill.name),x=>x.dialog&&x.row?.pill===(next==='managed'?'已纳管':'新发现')&&x.dialog.buttons.some(b=>b.text===(next==='managed'?'取消纳管':'纳管')&&!b.disabled),'actual original Skill changed and idle');
 assert.equal(sha(seed.skill.sourcePath),seed.skill.sourceOriginal.sha256);
 const screenshot=await shot('skill-'+next+'-after-explicit-action');
 await click({selector:'.m13-dialog-foot button',text:'关闭'},'close original Skill detail');
 return {old:old.v,current,actualUIBefore:old.ui,actualUIAfter:ui,screenshot,configuredOnlyNotMethodInvocation:true};
}
async function returnHome(){await click({selector:'button.rail-home'},'return to original ordinary task home');await until(()=>readUI(locate,{selector:projectRow}),x=>x.found,'actual private ordinary project');}
function catalogueSnapshot(s){
 assert(s?.run?.catalog&&Array.isArray(s.run.catalog.skills));const skills=s.run.catalog.skills;
 const own=skills.filter(x=>x.name===seed.skill.name),privateNames=skills.filter(x=>x.name.startsWith('b064-inert-reference-'));
 const others=skills.filter(x=>x.name!==seed.skill.name).map(x=>x.name).sort();
 return {own:own.map(x=>({name:x.name,description:x.description??null})),allB064PrivateNames:privateNames.map(x=>x.name),otherNativeSkillCount:others.length,otherNativeNamesSHA:createHash('sha256').update(JSON.stringify(others)).digest('hex'),nativeCatalogObserved:true};
}
async function newOrdinary(side,phase){
 await returnHome();const row=await readUI(locate,{selector:projectRow});assert(row.found&&row.x!=null);await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:row.x,y:row.y});
 await click({selector:projectRow+' [data-testid="sidebar-project-new-task"]'},'ordinary '+side+' new own Task in exact private project');
 const setup=await until(()=>readUI(homeView),x=>x?.project===seed.ordinary.name&&x.cwd===seed.ordinary.path&&!x.launchDisabled,'exact ordinary private composer');
 assert.equal(setup.permission,'请求批准');assert(setup.model.includes(MODEL)||setup.modelTitle?.includes(MODEL));assert.equal(setup.input,'');
 await click({selector:'[data-testid="home-input"]'},'ordinary '+side+' exact composer');assert((await readUI(homeView)).inputFocused);await app.cdp('Input.insertText',{text:PROMPTS[side]});report.inputs.push({kind:'actual fixed harmless ordinary text',side,promptSHA:createHash('sha256').update(PROMPTS[side]).digest('hex')});save();
 assert.equal((await readUI(homeView)).input,PROMPTS[side]);await fixture.arm(side);await click({selector:'[data-testid="home-launch"]'},'ordinary '+side+' actual launch once');
 const entry=await until(()=>app.invoke('agentTasks.list'),list=>Array.isArray(list)&&list.length===Object.keys(ids).length+1&&list.some(x=>!Object.values(ids).includes(x.taskId)),'actual ordinary task '+side,25000);
 const id=entry.find(x=>!Object.values(ids).includes(x.taskId)).taskId;assert(typeof id==='string');ids[side]=id;save();
 await until(()=>fixture.report.actions[side],x=>x?.state==='held','actual unique native local '+side,35000);
 const snap=await until(()=>app.invoke('agentTasks.snapshot',id),x=>x?.run?.busy&&x.run.catalog&&Array.isArray(x.run.catalog.skills)&&(phase==='selected'?x.run.catalog.skills.some(y=>y.name===seed.skill.name):!x.run.catalog.skills.some(y=>y.name===seed.skill.name)),'actual ordinary native catalogue '+phase,22000);
 const catalogue=catalogueSnapshot(snap);
 if(phase==='selected'){assert.deepEqual(catalogue.allB064PrivateNames,[seed.skill.name]);assert.equal(catalogue.own.length,1);assert(catalogue.own[0].description?.includes('Plain inert local reference note'));}
 else assert.deepEqual(catalogue.allB064PrivateNames,[]);
 const rel=await app.invoke('agentTasks.relations',id);assert(!rel.enabled&&!rel.parentTaskId&&!rel.writeQueue&&!rel.children.length);
 const physical=await biz('actual '+side+' original locally held; native catalogue and exact own projection',phase,Object.values(ids));
 const turn=physical.turns.find(x=>x.task_id===id);assert(turn?.status==='started'&&turn.run_id===snap.run.runId&&turn.native_turn_id);
 const binding=physical.bindings.find(x=>x.task_id===id);assert(binding?.native_id);
 for(const p of [...physical.runs,...physical.actualProcesses])if(p.pid&&p.process_started_at){const q=ident(p.pid);if(q.state==='running'){assert.equal(q.startedAt,p.process_started_at);nativeProcesses.set(p.pid,{pid:p.pid,birth:p.process_started_at});}}
 return {taskId:id,setup,actualRunId:snap.run.runId,actualTurn:turn,actualBinding:binding,nativeCatalogue:catalogue,actualOwnedProjection:physical.actualOwnedProjection,physicalProcesses:physical.actualProcesses.filter(x=>x.run_id===snap.run.runId),actualLocalPayloadMetadata:{nativeSkillNameMentions:fixture.report.actions[side].nativeSkillNameMentions,ownInertPhraseMentions:fixture.report.actions[side].ownInertPhraseMentions},relations:rel,screenshot:await shot('ordinary-'+side+'-original-active')};
}
async function settle(side,phase){const id=ids[side];await fixture.release(side);const s=await until(()=>app.invoke('agentTasks.snapshot',id),x=>x.status==='completed'&&!x.run?.busy&&x.items.some(v=>v.type==='assistant_message'&&v.payload?.text===ANSWERS[side]),'actual ordinary '+side+' original completed',35000);const a=await biz('ordinary '+side+' original completed',phase,Object.values(ids));const turn=a.turns.find(x=>x.task_id===id);assert(turn?.status==='completed'&&turn.assistantResult?.text===ANSWERS[side]);return {taskId:id,originalTurn:turn,actualFixedAnswer:ANSWERS[side],screenshot:await shot('ordinary-'+side+'-completed-original'),audit:a};}
async function viewDisabledSchedule(){const before=await app.invoke('schedule.list',true);const findPlan=xs=>{assert.equal(xs.length,1);const q=xs.find(x=>x.id===seed.schedule.id);assert(q&&!q.enabled&&q.nextDue===null&&q.revision===seed.schedule.revision&&q.repair===null&&q.config.compatibility===seed.scheduleCompatibilityProof.digest);return q;};const b=findPlan(before);
 await click({selector:'.app-rail button[aria-label="定时任务"]'},'view ordinary M16 original scheduled entrance, no start or enable');
 await until(()=>readUI(scheduleView,seed.schedule.config.title),x=>x.headed&&x.row?.text.includes(seed.schedule.config.title),'same privately disabled original M16 display');
 await click({selector:'.scheduled-sidebar button.schedule-side-entry',childSelector:'.schedule-side-name',childTitle:seed.schedule.config.title},'open exact disabled M16 plan for read-only view');
 const a=findPlan(await app.invoke('schedule.list',true));assert.deepEqual(a,b);
 return {scheduleId:a.id,unchanged:true,disabled:!a.enabled,nextDue:a.nextDue,noLegacyHistoryModified:true,screenshot:await shot('ordinary-m16-disabled-readonly')};
}
async function quit(){if(!app)return;const a=app;try{report.quitStates=(await a.invoke('agentTasks.list')).map(t=>({taskId:t.taskId,status:t.status}));save();try{await a.mainEvaluate(ownQuit,{label:'b064-own-normal-quit'});}catch(e){report.quitRequestError=String(e);save();}try{report.normalExit=await a.waitForExit(27000);}catch(e){report.normalExitError=String(e);save();}}finally{writeFileSync(join(out,'app.log.txt'),a.logs(),{mode:0o600});report.rendererErrors=a.rendererErrors;await a.close();app=null;save();}assert.deepEqual(report.normalExit,{pid,code:0,signal:null});}
for(const [fn,args] of [[skillView,[seed.skill.name]],[scheduleView,[seed.schedule.config.title]],[homeView,[]],[locate,[{selector:projectRow}]],[locate,[{selector:'.m13-dialog-foot button',text:'纳管'}]],[locate,[{selector:'.m13-dialog-foot button',text:'取消纳管'}]]])new Function('return '+expression(fn,...args));
try{
 app=await openElectron({userData:DATA,executable:exe,cwd:F,inspectMain:true,env:isolation});pid=app.processId;const q=ident(pid);assert.equal(q.state,'running');birth=q.startedAt;
 target=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(target.url,'file://'+bundle+'/Contents/Resources/app.asar/out/renderer/index.html');const main=await app.mainEvaluate(mainIdentity,{label:'b064-owned-identity',synchronous:true});assert.equal(main.pid,pid);assert.equal(realpathSync(main.exec),exe);assert(main.packaged);assert.equal(main.data,DATA);assert.equal(main.home,HOME);assert.equal(main.cliHome,DATA);report.owner={pid,birth,main,target};save();
 const startup=await stage('actual-reopen-known-original-selected-source-no-work',async()=>{const end=Date.now()+30000;let a;while(Date.now()<end){await guard();a=call('startup','selected');report.audits.push({label:'startup',ready:a.ready,tools:a.toolDiscovery.length,leases:a.leases});save();if(a.ready)break;await sleep(180);}assert(a?.ready);assert.deepEqual(await app.invoke('agentTasks.list'),[]);const p=await app.invoke('agents.providers'),c=await app.invoke('agents.list');assert.equal(p.length,1);assert.equal(p[0].id,seed.provider.id);assert.deepEqual(p[0].endpoints,seed.provider.endpoints);assert.equal(c.length,1);assert.equal(c[0].id,seed.profile.id);assert(c[0].available&&c[0].isDefault);return a;});
 report.startup=startup;save();
 assert.deepEqual(startup.otherRegistryConfigurationSHA256,selectedAnchor.closedRegistrySignatureAfterActualSelection);
 const selected=await stage('actual-readonly-known-original-selected-Skill-no-repeated-manage',async()=>{await openSkills();const shown=await showSkill('managed');assert.equal(shown.v.id,selectedAnchor.sameActualSkillSelected.id);assert.equal(shown.v.sourcePath,seed.skill.sourcePath);assert(shown.ui.dialog.buttons.some(b=>b.text==='取消纳管'&&!b.disabled));const a=await biz('same already selected original source verified read-only','selected',[]);assert.deepEqual(a.otherRegistryConfigurationSHA256,selectedAnchor.closedRegistrySignatureAfterActualSelection);assert.equal(shown.v.id,a.originalSkill.id);await click({selector:'.m13-dialog-foot button',text:'关闭'},'close read-only selected original detail');return {alreadySelectedTrue:true,notReissued:true,shown,a};});
 fixture=await startFixed({seed,output:out,runGuard:guard});
 const S=await stage('actual-ordinary-S-native-catalogue-selected-own-link',()=>newOrdinary('S','selected'));assert(S.actualOwnedProjection.exactOwnedSymlink&&S.actualOwnedProjection.exactInertPhrase&&S.actualOwnedProjection.sourceBodySHA256===seed.skill.sourceOriginal.sha256);
 const Sdone=await stage('actual-ordinary-S-original-normal-completion',()=>settle('S','selected'));assert.equal(Sdone.originalTurn.turn_id,S.actualTurn.turn_id);
 const removed=await stage('actual-global-Skills-remove-own-original-managed-link',async()=>{await openSkills();const x=await changeSkill('managed','new','real single original Skill cancel management button');const a=await biz('actual cancellation retains source and old task','removed',Object.values(ids));assert.equal(x.current.id,selected.shown.v.id);assert.deepEqual(a.otherRegistryConfigurationSHA256,startup.otherRegistryConfigurationSHA256);assert.equal(a.actualOwnedProjection.exists,false);assert.equal(a.turns[0].turn_id,S.actualTurn.turn_id);return {removed:x,a};});
 const R0=await stage('actual-ordinary-R-new-native-catalogue-after-removal',()=>newOrdinary('R','removed'));assert.notEqual(R0.taskId,S.taskId);assert.notEqual(R0.actualRunId,S.actualRunId);assert.notEqual(R0.actualBinding.native_id,S.actualBinding.native_id);assert.equal(R0.actualOwnedProjection.exists,false);
 const nativeAbsenceWitness={actualOldNativeCatalogueHadInertSkill:S.nativeCatalogue.own.length===1,actualNewNativeCatalogueLacksInertSkill:R0.nativeCatalogue.own.length===0,actualOwnLinkRemoved:true,actualOldRequestMetadataMentions:S.actualLocalPayloadMetadata.nativeSkillNameMentions,actualNewRequestMetadataMentions:R0.actualLocalPayloadMetadata.nativeSkillNameMentions,positiveUnaffectedNativeCatalogueControl:S.nativeCatalogue.otherNativeSkillCount>0&&S.nativeCatalogue.otherNativeNamesSHA===R0.nativeCatalogue.otherNativeNamesSHA};
 nativeAbsenceWitness.distinguishableActualNativeNonLoad=nativeAbsenceWitness.actualOldRequestMetadataMentions>0&&nativeAbsenceWitness.actualNewRequestMetadataMentions===0||nativeAbsenceWitness.positiveUnaffectedNativeCatalogueControl;
 report.nativeAbsenceWitness=nativeAbsenceWitness;save();
 const Rdone=await stage('actual-ordinary-R-original-normal-completion',()=>settle('R','removed'));assert.equal(Rdone.originalTurn.turn_id,R0.actualTurn.turn_id);
 await stage('actual-M16-disabled-entrance-readonly-no-trigger',viewDisabledSchedule);
 await stage('actual-original-S-and-R-histories-remain',async()=>{await returnHome();const views=[];for(const side of ['S','R']){await click({selector:'[data-testid="sidebar-agent-task"][data-task-id='+JSON.stringify(ids[side])+']'},'open actual ordinary '+side+' original history');await until(()=>app.evaluate('document.body.innerText'),s=>s.includes(ANSWERS[side]),'actual original fixed answer rendered');views.push({side,id:ids[side],screenshot:await shot('ordinary-'+side+'-original-history')});}const a=await biz('all original final histories and no source mutation','removed',Object.values(ids));assert.deepEqual(a.otherRegistryConfigurationSHA256,startup.otherRegistryConfigurationSHA256);return {views,a};});
 assert(!fixture.report.poisoned&&fixture.report.denials.length===0&&['S','R'].every(s=>fixture.report.actions[s].state==='complete'&&fixture.report.actions[s].outputToolCalls===0));
 await quit();await fixture.close();fixture=null;noHolder(holder());assert.equal(ident(pid).state,'stopped');const stopped=[...nativeProcesses.values()].map(x=>({...x,actual:ident(x.pid)}));assert(stopped.every(x=>x.actual.state==='stopped'||x.actual.state==='running'&&x.actual.startedAt!==x.birth));report.nativePhysicalStopped=stopped;
 report.closed=call('closed','removed',Object.values(ids));assert.deepEqual(report.closed.otherRegistryConfigurationSHA256,startup.otherRegistryConfigurationSHA256);assert.deepEqual(report.rendererErrors,[]);report.localTraceSHA=sha(join(out,'local-fixed-trace.json'));assert.equal(sha(originalResult),selectedAnchor.originalRootResultSHA256);assert.equal(sha(selectedAnchor.actualManagedScreenshot.path),selectedAnchor.actualManagedScreenshot.sha256);report.originalE2Preserved=true;report.complete=true;report.methodInvocationOrRealSupplierEstablished=false;report.completeNativeNonLoadWitness=nativeAbsenceWitness.distinguishableActualNativeNonLoad;save();
 console.log(JSON.stringify({complete:true,actualSteps:report.steps.map(x=>[x.id,x.state]),nativeAbsenceWitness,normalExit:report.normalExit,actualExternalSuppliers:0,toolOutputs:0}));
}catch(e){report.errors.push(String(e?.stack??e));save();console.error(String(e?.stack??e));if(fixture){try{await fixture.close();fixture=null;}catch(x){report.errors.push(String(x));save();}}if(app){report.cleanupAfterOriginalFailure=[];for(const id of Object.values(ids))try{await guard();const v=await app.invoke('agentTasks.snapshot',id);if(v?.run?.busy||v?.status==='working'){const stopped=await app.invoke('agentTasks.stop',id,true);report.cleanupAfterOriginalFailure.push({taskId:id,stopped});save();}}catch(x){report.cleanupAfterOriginalFailure.push({taskId:id,error:String(x)});save();}try{await quit();}catch(x){report.errors.push(String(x));save();}}
 if(pid)try{report.stoppedAfterFailure=ident(pid);report.postHolder=holder();}catch(x){report.errors.push(String(x));save();}process.exitCode=1;
}finally{if(fixture)await fixture.close();if(app)await app.close();report.finishedAt=new Date().toISOString();save();}
