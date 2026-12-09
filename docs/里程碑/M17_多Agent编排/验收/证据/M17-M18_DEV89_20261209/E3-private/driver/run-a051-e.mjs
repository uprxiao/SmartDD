import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,realpathSync,readFileSync,readdirSync,writeFileSync,mkdirSync,lstatSync} from 'node:fs';
import {execFileSync,spawnSync} from 'node:child_process';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {ROOT,MODEL,PROMPTS,ANSWERS,PORT,startFixed,vacancy} from './a051-local-text-only.mjs';
import {locate,expression,stableHoverPoint,assertFinalStablePoint} from './geometry.mjs';
const W=realpathSync(dirname(process.argv[1]));assert.equal(W,join(ROOT,'driver'));
const R='/private/tmp/willyou-bot-development.g3HVpS',F=join(R,'DEV87-source'),bundle=join(R,'DEV87-release/mac-arm64/WillYou.app'),exe=join(bundle,'Contents/MacOS/WillYou'),helper=join(bundle,'Contents/Resources/native/willyou-process-identity');
const DATA=join(ROOT,'userData'),HOME=join(ROOT,'home'),sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex'),read=p=>JSON.parse(readFileSync(p,'utf8'));
const seedPath=join(ROOT,'evidence/actual-seed.json'),priorPath=join(ROOT,'evidence/independent-closed-E-seed.json');
assert.equal(sha(seedPath),'bdd68d07ea14219aa077a963b23ff3b17c58ae9d177e59d909cba16c19ef6ef8');assert.equal(sha(priorPath),'a21ba8d7e2dc83fb7b4578ffb793a4cd8c15e137400686e0ba29c07da211d8c3');
const seed=read(seedPath),prior=read(priorPath);assert(prior.passed&&seed.root===ROOT&&seed.data===DATA&&seed.home===HOME&&seed.profile.id==='ea1f58fe-8af1-4f55-874c-2d088c9eb6d8');
const manifestPath=join(R,'DEV87-source-manifest.json'),mf=read(manifestPath),hashes=read(join(R,'DEV87-build/packaged-hashes.json'));assert.equal(sha(manifestPath),hashes.sourceManifestSha256);assert.equal(hashes.sourceManifestSha256,'581abaa461b219bffcc139e7cf57ae3e64af7bf68a4488c67a5e43ab13c6eb95');
for(const x of [...mf.overlay,...mf.approvedAssets])assert.equal(sha(join(F,x.path)),x.sha256,x.path);
assert.equal(sha(join(bundle,'Contents/Resources/app.asar')),hashes.asarSha256);assert.equal(hashes.asarSha256,'5fd0df42e03d537404fc50215b0c5d24e41a690997540363fd473431d5eea883');assert.equal(sha(exe),hashes.executableSha256);assert.equal(sha(helper),hashes.nativeProcessIdentitySHA);
const driverHashes=Object.fromEntries(['run-a051-e.mjs','audit-a051.py','geometry.mjs','a051-local-text-only.mjs','a051-local-fixed.mjs','text-only-preflight.mjs'].map(x=>[x,sha(join(W,x))]));
const py='/Library/Frameworks/Python.framework/Versions/3.11/bin/python3';
const mode=process.argv[2];assert(['--plan','actual'].includes(mode));
const initialDB=join(DATA,'smartdd.db');assert.equal(sha(initialDB),prior.dbSHA);
assert.deepEqual(readdirSync(HOME),[]);
for(const x of seed.files)assert.equal(sha(x.path),x.sha256);assert.equal(sha(seed.independent.originalFile.path),seed.independent.originalFile.sha);
function holder(){const f=prior.exactDataFiles.map(v=>v.path);const x=spawnSync('/usr/sbin/lsof',['-nP','-t','--',...f],{encoding:'utf8',timeout:8000});return {code:x.status,stdout:x.stdout,stderr:x.stderr,error:x.error?.message??null};}
function noHolder(p){assert.equal(p.code,1);assert.equal(p.stdout,'');assert.equal(p.stderr,'');assert.equal(p.error,null);}
noHolder(holder());vacancy();
if(mode==='--plan'){console.log(JSON.stringify({mode,root:ROOT,sourceManifest:hashes.sourceManifestSha256,asar:hashes.asarSha256,driverHashes,profile:seed.profile.id,provider:seed.provider,prompts:PROMPTS,sourcePaths:363,appLaunched:false,actualProviderCalls:0},null,2));process.exit(0);}
assert.equal(process.env.A051_OWN,'DEV87-private-local-ordinary-text-only');
assert.deepEqual(Object.keys(process.env).filter(k=>!['PATH','HOME','TMPDIR','LANG','TZ','A051_OWN','__CF_USER_TEXT_ENCODING'].includes(k)),[]);
assert.equal(realpathSync(process.env.HOME),HOME);assert.equal(process.env.PATH,'/Users/liubu/.local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin');
for(const t of ['codex','claude','agy'])assert.equal(execFileSync('/bin/sh',['-c','command -v "$1"','check',t],{encoding:'utf8'}).trim(),'/Users/liubu/.local/bin/'+t);
const tmp=realpathSync(process.env.TMPDIR);assert(/^\/private\/tmp\/willyou-a051-e-ui\.[A-Za-z\d]+$/.test(tmp));assert.deepEqual(readdirSync(tmp),[]);
const dirs={HOME,XDG_CONFIG_HOME:join(ROOT,'ui-config'),XDG_DATA_HOME:join(ROOT,'ui-data'),XDG_CACHE_HOME:join(ROOT,'ui-cache')};for(const d of Object.values(dirs))if(d!==HOME){assert(!existsSync(d));mkdirSync(d,{mode:0o700});}
const out=join(ROOT,'actual-e');assert(!existsSync(out));mkdirSync(out,{mode:0o700});
const isolation={...dirs,SMARTDD_CLI_HOME:DATA,SMARTDD_USER_DATA:DATA,TMPDIR:tmp,CODEX_HOME:join(HOME,'.codex'),CLAUDE_CONFIG_DIR:join(HOME,'.claude'),ZDOTDIR:HOME,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',DISABLE_AUTOUPDATER:'1',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1'};
const report={case:'M17-A051 real packaged ordinary UI and fixed local native transports; physical write/claimed Bot original separately I/S',root:ROOT,source:hashes.sourceManifestSha256,asar:hashes.asarSha256,driverHashes,owner:null,steps:[],inputs:[],audits:[],errors:[],actualExternalSuppliers:0,actualToolOutputs:0,startedAt:new Date().toISOString()};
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
const call=(m,taskIds=[])=>JSON.parse(execFileSync(py,[join(W,'audit-a051.py'),m,...taskIds],{encoding:'utf8',timeout:15000,maxBuffer:5*1024*1024}));
async function biz(label,taskIds){await guard();const a=call('live',taskIds);report.audits.push({label,a});save();return a;}
const ownData=JSON.stringify(DATA);
const mainIdentity="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds}))}})()";
const ownQuit="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+ownData+")throw Error('Own App only');setTimeout(()=>E.app.quit(),50);return true})()";
new Function('return '+mainIdentity);new Function('return '+ownQuit);
function homeView(){const p=document.querySelector('[data-testid="home-project"]'),d=document.querySelector('[data-testid="home-cwd"]'),v=document.querySelector('[data-testid="home-input"]'),b=document.querySelector('[data-testid="home-launch"]'),perm=document.querySelector('[data-testid="home-permission"]'),model=document.querySelector('.agent-model-pill');return p&&d&&v&&b&&perm&&model?{project:p.innerText.trim(),cwd:d.getAttribute('title'),input:v.value,inputFocused:document.activeElement===v,launchDisabled:b.disabled,permission:perm.innerText.trim(),model:model.innerText.trim(),modelTitle:model.getAttribute('title')}:null;}
function groupView(){const root=document.querySelector('[data-testid="bot-group"]'),w=root?.querySelector('.wy-bot-work-detail');return w?{title:w.querySelector('h2')?.textContent?.trim(),text:w.innerText,buttons:[...w.querySelectorAll('button')].map(x=>({name:x.textContent?.trim(),disabled:x.disabled})),alerts:[...w.querySelectorAll('.wy-bot-notice.error,.wy-bot-notice-error,[role="alert"]')].map(x=>x.innerText)}:null;}
const projectRow='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(seed.ordinary.projectId)+']';
async function newOrdinary(side){
 const row=await readUI(locate,{selector:projectRow});assert(row.found&&row.x!=null);await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:row.x,y:row.y});
 await click({selector:projectRow+' [data-testid="sidebar-project-new-task"]'},'ordinary '+side+' actual new task in exact same physical project');
 const setup=await until(()=>readUI(homeView),x=>x?.project===seed.ordinary.name&&x.cwd===seed.ordinary.path&&!x.launchDisabled,'exact ordinary Home composer');
 assert.equal(setup.permission,'请求批准');assert(setup.model.includes(MODEL)||setup.model.includes('A051')||setup.modelTitle?.includes(MODEL),setup.model);assert.equal(setup.input,'');
 await click({selector:'[data-testid="home-input"]'},'ordinary '+side+' exact real composer');assert((await readUI(homeView)).inputFocused);await app.cdp('Input.insertText',{text:PROMPTS[side]});report.inputs.push({kind:'actual fixed local synthetic ordinary text',side,promptSHA:createHash('sha256').update(PROMPTS[side]).digest('hex')});save();
 assert.equal((await readUI(homeView)).input,PROMPTS[side]);await fixture.arm(side);
 await click({selector:'[data-testid="home-launch"]'},'ordinary '+side+' actual launch once');
 const entry=await until(()=>app.invoke('agentTasks.list'),list=>Array.isArray(list)&&list.length===Object.keys(ids).length+1&&list.some(x=>!Object.values(ids).includes(x.taskId)),'actual new ordinary task '+side,25000);
 const id=entry.find(x=>!Object.values(ids).includes(x.taskId)).taskId;assert(typeof id==='string');ids[side]=id;save();
 await until(()=>fixture.report.actions[side],v=>v?.state==='held','actual native local '+side,35000);
 const snap=await until(()=>app.invoke('agentTasks.snapshot',id),x=>x?.run?.busy,'actual native active '+side,12000);const rel=await app.invoke('agentTasks.relations',id);assert.equal(rel.queue??null,null);assert(snap.items.every(x=>x.type!=='error'));
 const physical=await until(()=>biz('actual '+side+' held and normal original native',Object.values(ids)),v=>v.turns.some(x=>x.task_id===id&&x.status==='started'&&x.run_id===snap.run.runId&&x.started_at&&x.native_turn_id),'actual original physical native turn '+side,12000);
 for(const p of [...physical.runs,...physical.actualProcesses])if(p.pid&&p.process_started_at){const actual=ident(p.pid);if(actual.state==='running'){assert.equal(actual.startedAt,p.process_started_at);nativeProcesses.set(p.pid,{pid:p.pid,birth:p.process_started_at});}}
 return {taskId:id,setup,actualRunId:snap.run.runId,actualTurn:physical.turns.find(x=>x.task_id===id),physicalProcessRecords:physical.actualProcesses.filter(x=>x.run_id===snap.run.runId),relations:rel,screenshot:await shot('ordinary-'+side+'-active')};
}
async function stillActive(side){const id=ids[side],v=await app.invoke('agentTasks.snapshot',id);assert(v.run?.busy&&fixture.report.actions[side].state==='held');return {taskId:id,runId:v.run.runId,status:v.status,busy:v.run.busy};}
async function settle(side){const id=ids[side];return until(()=>app.invoke('agentTasks.snapshot',id),s=>s.status==='completed'&&!s.run?.busy&&s.items.some(x=>x.type==='assistant_message'&&x.payload?.text===ANSWERS[side]),'actual ordinary original '+side+' final receipt',35000);}
// Read-only acceptance observer of the exact real click and optional
// transient disabled attribute; no product DOM/store/RPC mutation or synthetic input.
function installPlanClickObservation(title){
 const root=document.querySelector('[data-testid="bot-group"] .wy-bot-work-detail');
 if(!root||root.querySelector('h2')?.textContent?.trim()!==title||globalThis.__a051OwnActualPlanObserver)return false;
 const exact=()=>[...root.querySelectorAll('button')].filter(b=>b.textContent?.trim()==='由负责人准备计划');
 if(exact().length!==1)return false;
 const events=[],samples=[];
 const collect=(kind,records=[])=>{const b=exact();samples.push({kind,at:performance.now(),present:b.length===1,disabled:b.length===1?b[0].disabled:null,disabledMutations:records.filter(x=>x.type==='attributes'&&x.attributeName==='disabled'&&x.target?.textContent?.trim()==='由负责人准备计划').map(x=>x.oldValue)});};
 const listener=e=>{const b=e.target?.closest?.('button');if(b&&root.contains(b)&&b.textContent?.trim()==='由负责人准备计划')events.push({trusted:e.isTrusted,button:b.textContent.trim(),workTitle:root.querySelector('h2')?.textContent?.trim(),at:performance.now()});};
 root.addEventListener('click',listener,{capture:true,passive:true});
 const observer=new MutationObserver(records=>collect('observed-real-layout-change',records));
 observer.observe(root,{attributes:true,attributeFilter:['disabled'],attributeOldValue:true,subtree:true,childList:true});
 collect('before-click');
 globalThis.__a051OwnActualPlanObserver={read:()=>({events:[...events],samples:[...samples]}),close:()=>{observer.disconnect();root.removeEventListener('click',listener,true);const r={events:[...events],samples:[...samples]};delete globalThis.__a051OwnActualPlanObserver;return r;}};
 return true;
}
function observePlanClick(close=false){const o=globalThis.__a051OwnActualPlanObserver;return o?(close?o.close():o.read()):null;}
async function independentBot(){
 const team=seed.independent.teamName,group=seed.independent.groupId,work=seed.independent.work,scope={projectId:seed.independent.projectId,teamId:seed.independent.teamId,workId:work.id,origin:{kind:'group',groupId:group}};
 const g={selector:'[data-testid="sidebar-bot-group"]',text:team};const v=await readUI(locate,g);if(v.count===0){const s='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(seed.independent.projectId)+'] [data-testid="sidebar-project-toggle"][aria-expanded="false"]';const x=await readUI(locate,{selector:s});if(x.count===1)await click({selector:s},'expand exact independent project');}
 await click(g,'open only independent Bot team');await until(()=>app.evaluate('Boolean(document.querySelector("[data-testid=bot-group]"))'),v=>v,'actual independent group display',12000);
 await click({selector:'[data-testid="bot-group"] .wy-bot-work-list button.wy-bot-row-link',childSelector:'strong',childText:work.requirement.title},'focus exact independent original Bot draft');
 const before=await until(()=>readUI(groupView),x=>x?.title===work.requirement.title&&x.text.includes('受阻')&&x.text.includes('实际角色与权限')&&x.buttons.some(b=>b.name==='由负责人准备计划'&&!b.disabled),'exact independent honest qualification blocker');
 const original=await app.invoke('botWorks.get',scope);assert.equal(original.id,work.id);assert.equal(original.state,'draft');assert.equal(original.run,null);
 const beforeStatus=await app.invoke('botWorks.planningStatus',scope);assert.equal(beforeStatus.state,'blocked');assert.equal(beforeStatus.taskId,null);assert.equal(beforeStatus.originalTurn,null);
 const originalBlock=beforeStatus.checks.find(c=>c.key==='role-and-access');assert(originalBlock?.state==='blocked'&&originalBlock.detail.includes('不能发行原生请求'));
 const both=[await stillActive('O'),await stillActive('Q')];await shot('bot-independent-preparation-before');
 assert.equal(await readUI(installPlanClickObservation,work.requirement.title),true);
 await click({selector:'[data-testid="bot-group"] .wy-bot-work-detail button',text:'由负责人准备计划'},'one independent ordinary user Bot preparation request only; no qualification grant');
 const trace=await until(()=>readUI(observePlanClick,false),t=>t?.events.length===1&&t.events[0].trusted,'true exact clicked preparation UI action',7000);
 const after=await until(()=>readUI(groupView),v=>v?.title===work.requirement.title&&v.buttons.some(x=>x.name==='由负责人准备计划'&&!x.disabled)&&v.text.includes('实际角色与权限')&&v.text.includes('不能发行原生请求'),'actual original blocked status settled (not an error toast)');
 const completeTrace=await readUI(observePlanClick,true);assert.equal(completeTrace.events.length,1);assert.equal(completeTrace.events[0].workTitle,work.requirement.title);assert(completeTrace.events[0].trusted);const busyObserved=completeTrace.samples.some(x=>x.disabled===true||x.disabledMutations.some(v=>v===null));
 const observedStatus=await app.invoke('botWorks.planningStatus',scope);assert.deepEqual(observedStatus,beforeStatus);
 const next=await app.invoke('botWorks.get',scope);assert.equal(next.id,work.id);assert.equal(next.state,'draft');assert.equal(next.run,null);assert.deepEqual(next.requirement,work.requirement);
 const afterBoth=[await stillActive('O'),await stillActive('Q')],actual=await biz('independent actual request with both ordinary still active',Object.values(ids));
 return {before:before.text,after:after.text,actualClickObserver:completeTrace,busyObserved,actualReadOnlyPreparationStatusBefore:beforeStatus,actualReadOnlyPreparationStatusAfter:observedStatus,sourceContract:'BotPreparationService.start returns current blocked status; useBotAction success refetches same state, no error expected. Actual trusted UI click and any transient busy observation; same read-only status expected, no direct startPlanning RPC.',requestClickedOnce:true,qualifiedNativeNotStarted:true,both,afterBoth,sameOriginal:next,physical:actual,screenshot:await shot('bot-independent-real-blocker-overlap')};
}
async function quit(){if(!app)return;const a=app;try{report.quitStates=(await a.invoke('agentTasks.list')).map(t=>({taskId:t.taskId,status:t.status}));save();try{await a.mainEvaluate(ownQuit,{label:'a051-own-normal-quit'});}catch(e){report.quitRequestError=String(e);save();}try{report.normalExit=await a.waitForExit(27000);}catch(e){report.normalExitError=String(e);save();}}finally{writeFileSync(join(out,'app.log.txt'),a.logs(),{mode:0o600});report.rendererErrors=a.rendererErrors;await a.close();app=null;save();}assert.deepEqual(report.normalExit,{pid,code:0,signal:null});}
try{
 app=await openElectron({userData:DATA,executable:exe,cwd:F,inspectMain:true,env:isolation});pid=app.processId;const g=ident(pid);assert.equal(g.state,'running');birth=g.startedAt;
 target=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(target.url,'file://'+bundle+'/Contents/Resources/app.asar/out/renderer/index.html');const main=await app.mainEvaluate(mainIdentity,{label:'a051-owned-identity',synchronous:true});assert.equal(main.pid,pid);assert.equal(realpathSync(main.exec),exe);assert(main.packaged);assert.equal(main.data,DATA);assert.equal(main.home,HOME);assert.equal(main.cliHome,DATA);report.owner={pid,birth,main,target};save();
 await stage('ready-actual-local-profile-no-other-native-or-business',async()=>{const end=Date.now()+30000;let a;while(Date.now()<end){await guard();a=call('startup');report.audits.push({label:'startup',ready:a.ready,tools:a.toolDiscovery.length,leases:a.leases,registry:a.registryCount});save();if(a.ready)break;await sleep(180);}assert(a?.ready);report.startup=a;assert.deepEqual(await app.invoke('agentTasks.list'),[]);const p=await app.invoke('agents.providers'),c=await app.invoke('agents.list');assert.equal(p.length,1);assert.equal(p[0].id,seed.provider.id);assert.deepEqual(p[0].endpoints,seed.provider.endpoints);assert.equal(c.length,1);assert.equal(c[0].id,seed.profile.id);assert(c[0].available&&c[0].isDefault);return {ready:true,provider:seed.provider,profile:seed.profile.id,original:{tasks:0,credentials:0,managedQualification:0}};});
 fixture=await startFixed({seed,output:out,runGuard:guard});
 const O=await stage('actual-ordinary-O-from-project-home',()=>newOrdinary('O'));
 const Q=await stage('actual-ordinary-Q-same-home-scope-both-active',()=>newOrdinary('Q'));
 assert.notEqual(O.taskId,Q.taskId);assert.notEqual(O.actualRunId,Q.actualRunId);
 await stage('actual-independent-Bot-request-while-both-ordinary-active',independentBot);
 await stage('O-original-completes-while-Q-remains-active',async()=>{await fixture.release('O');const s=await settle('O');assert(!s.run||s.run.runId===O.actualRunId);const q=await stillActive('Q');return {actualReply:ANSWERS.O,originalRun:O.actualRunId,q,actual:await biz('O done Q active',Object.values(ids))};});
 await stage('Q-original-completes-and-both-real-history-views',async()=>{await fixture.release('Q');const s=await settle('Q');assert(!s.run||s.run.runId===Q.actualRunId);const views=[];for(const side of ['O','Q']){await click({selector:'[data-testid="sidebar-agent-task"][data-task-id='+JSON.stringify(ids[side])+']'},'open actual ordinary '+side+' original session');await until(()=>app.evaluate('document.body.innerText'),x=>x.includes(ANSWERS[side]),'real ordinary history '+side);const h=await app.invoke('agentTasks.snapshot',ids[side]);assert(h.items.some(x=>x.type==='assistant_message'&&x.payload?.text===ANSWERS[side]));views.push({side,taskId:ids[side],runId:h.run?.runId,screenshot:await shot('ordinary-'+side+'-completed-original')});}for(const x of seed.files)assert.equal(sha(x.path),x.sha256);assert.equal(sha(seed.independent.originalFile.path),seed.independent.originalFile.sha);return {views,actual:await biz('both original complete',Object.values(ids)),noExtraFileWrites:true};});
 assert(!fixture.report.poisoned&&fixture.report.denials.length===0&&['O','Q'].every(s=>fixture.report.actions[s].state==='complete'&&fixture.report.actions[s].outputToolCalls===0));
 assert(fixture.report.actions.O.receivedMonoMs<fixture.report.actions.Q.receivedMonoMs&&fixture.report.actions.O.completedMonoMs>fixture.report.actions.Q.receivedMonoMs);
 await quit();await fixture.close();fixture=null;noHolder(holder());assert.equal(ident(pid).state,'stopped');
 const nativeStopped=[...nativeProcesses.values()].map(p=>({...p,actual:ident(p.pid)}));assert(nativeStopped.every(x=>x.actual.state==='stopped'||x.actual.state==='running'&&x.actual.startedAt!==x.birth));report.nativePhysicalStopped=nativeStopped;
 report.closed=call('closed',Object.values(ids));assert.equal(report.rendererErrors.length,0);report.localTraceSHA=sha(join(out,'local-fixed-trace.json'));report.complete=true;save();console.log(JSON.stringify({complete:true,steps:report.steps.map(s=>[s.id,s.state]),normalExit:report.normalExit,actualLocalRequests:2,noExternal:true}));
}catch(e){report.errors.push(String(e?.stack??e));save();console.error(String(e?.stack??e));if(fixture){try{await fixture.close();fixture=null;}catch(x){report.errors.push(String(x));save();}}if(app){
  // Cleanup only, never counted as a user's normal acceptance operation.
  report.cleanupAfterOriginalFailure=[];
  for(const id of Object.values(ids))try{await guard();const v=await app.invoke('agentTasks.snapshot',id);if(v?.run?.busy||v?.status==='working'){const stopped=await app.invoke('agentTasks.stop',id,true);report.cleanupAfterOriginalFailure.push({taskId:id,stopped});save();}}catch(q){report.cleanupAfterOriginalFailure.push({taskId:id,error:String(q)});save();}
  try{await quit();}catch(q){report.errors.push(String(q));save();}
 }if(pid)try{report.stoppedAfterFailure=ident(pid);report.postHolder=holder();}catch(q){report.errors.push(String(q));save();}process.exitCode=1;}
finally{if(fixture)await fixture.close();if(app)await app.close();report.finishedAt=new Date().toISOString();save();}
