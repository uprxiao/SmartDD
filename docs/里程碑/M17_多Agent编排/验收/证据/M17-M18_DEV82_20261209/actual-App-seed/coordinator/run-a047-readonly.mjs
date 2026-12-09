import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {expression,locate,stableHoverPoint,assertFinalStablePoint} from './geometry.mjs';
const W=realpathSync(dirname(process.argv[1])),R=dirname(W);
assert.equal(W,'/private/tmp/willyou-bot-development.g3HVpS/DEV81-A047-ui-static');
const read=f=>JSON.parse(readFileSync(f,'utf8')),sha=f=>createHash('sha256').update(readFileSync(f)).digest('hex'),plan=read(join(W,'plan.json'));
assert.equal(sha(join(W,'plan.json')),'db0cf4e714d99b80b23455320efa186c7419a5819bbffc00c39c7b5dae8a28f2');
const P=plan.root,data=plan.data,home=plan.home;
assert.equal(P,'/private/tmp/willyou-bot-development.g3HVpS/DEV80-A047-run.qCd03V');assert.equal(data,join(P,'userData'));assert.equal(home,join(P,'actual-ui-home'));assert.equal(plan.cliHome,data);
assert.equal(sha(join(P,'immutable-seed.json')),plan.immutableSourceSHA);assert.equal(sha(join(P,'evidence/A047-before-cleanup-actual.json')),plan.preSHA);
assert.equal(sha(join(P,'evidence/A047-seed-only.json')),plan.seedSHA);assert.equal(sha(join(data,'cleanup-original.json')),plan.cleanupSHA);
assert.equal(sha(plan.dbPath),plan.databaseSHA256);assert(!existsSync(plan.dbPath+'-wal')&&!existsSync(plan.dbPath+'-shm'));
const F=join(R,'DEV80-source'),bundle=join(R,'DEV80-release/mac-arm64/WillYou.app'),exe=join(bundle,'Contents/MacOS/WillYou'),asar=join(bundle,'Contents/Resources/app.asar'),helper=join(bundle,'Contents/Resources/native/willyou-process-identity'),manifest=join(R,'DEV80-source-manifest.json');
const hashes=read(join(R,'DEV80-build/packaged-hashes.json'));
assert.equal(sha(asar),hashes.asarSha256);assert.equal(sha(asar),'4299e4b2e08c73f422fce622505262876566a99c9a8dc16da2b3713ca2dcd6b3');
assert.equal(sha(exe),hashes.executableSha256);assert.equal(sha(helper),hashes.nativeProcessIdentitySHA);assert.equal(sha(join(bundle,'Contents/Resources/native/willyou-files')),hashes.nativeFilesSHA);
assert.equal(sha(manifest),plan.sourceSHA);assert.equal(sha(manifest),'33a446c410aacfe3800ff3ba585445426a57784366cb8f3a729f72ea5b87cf1a');
const entries=[...read(manifest).overlay,...read(manifest).approvedAssets];assert.equal(entries.length,363);for(const x of entries)assert.equal(sha(join(F,x.path)),x.sha256);
for(const p of Object.values(plan.startupCatalog.homes)){assert.equal(realpathSync(p),p);assert.deepEqual(readdirSync(p),[]);}
const driverHashes=Object.fromEntries(['run-a047-readonly.mjs','geometry.mjs','audit.py','make-plan.py','plan.json'].map(f=>[f,sha(join(W,f))]));
const audit=(mode,...args)=>JSON.parse(execFileSync('/Library/Frameworks/Python.framework/Versions/3.11/bin/python3',[join(W,'audit.py'),mode,...args.map(String)],{encoding:'utf8',timeout:12000,maxBuffer:2*1024*1024}));
const prior=audit('before'),mode=process.argv[2];assert(['--plan','actual-e1'].includes(mode));let lastClock=prior.clock;
for(const k of ['positive','retained']){const s=plan[k],w=s.workspace;assert(w.path.startsWith(data+'/.willyou/worktrees/'));assert.equal(realpathSync(w.path),w.path);assert(s.processStopped);}
if(mode==='--plan'){console.log(JSON.stringify({mode,appStarted:false,actualProviderCalls:0,allowOnlyReadOnlyPresentation:true,sourceCount:entries.length,driverHashes,workIds:[plan.positive.scope.workId,plan.retained.scope.workId],prior},null,2));process.exit(0);}
assert.equal(process.env.A047_ACTUAL_READONLY,'DEV80-own-readonly-retention-a047');
assert.deepEqual(Object.keys(process.env).filter(k=>!['PATH','HOME','TMPDIR','LANG','TZ','A047_ACTUAL_READONLY','__CF_USER_TEXT_ENCODING'].includes(k)),[]);
assert.equal(realpathSync(process.env.HOME),home);
const tmp=realpathSync(process.env.TMPDIR);assert(/^\/private\/tmp\/willyou-a047-ui\.[A-Za-z\d]+$/.test(tmp));assert.deepEqual(readdirSync(tmp),[]);
const out=join(P,mode);assert(!existsSync(out));mkdirSync(out,{mode:0o700});
const isolation={...plan.startupCatalog.homes,SMARTDD_CLI_HOME:data,SMARTDD_USER_DATA:data,TMPDIR:tmp,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',DISABLE_AUTOUPDATER:'1',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1'};
const report={case:'A047 actual DEV80 read-only retention and original history, no cleanup',source:hashes.sourceManifestSha256,asar:hashes.asarSha256,exe:hashes.executableSha256,prior,driverHashes,steps:[],inputs:[],audits:[],errors:[],owner:null,startedAt:new Date().toISOString(),actualProviderCalls:0,actualNativeModelProcesses:0,actualCleanupRequests:0,keyboardInputs:0,businessMutations:0};
const save=()=>writeFileSync(join(out,'result.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});save();
const {openElectron}=await import(pathToFileURL(join(F,'scripts/lib/electron-harness.mjs')).href);
let app,target,pid,birth;
function ident(p){const v=JSON.parse(execFileSync(helper,[String(p)],{encoding:'utf8',timeout:3000,maxBuffer:4096}));assert.equal(v.schema,1);if(v.state==='running')assert.equal(v.pid,p);return v;}
async function guard(){
 assert(app&&pid===app.processId&&target&&birth);const id=ident(pid);assert.equal(id.state,'running');assert.equal(id.startedAt,birth);
 const t=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(t.targetId,target.targetId);assert.equal(t.url,target.url);
 assert.equal(await app.evaluate('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))'),true);
}
async function auditBusiness(){await guard();const v=audit('live',pid,birth,JSON.stringify(lastClock));lastClock=v.clock;report.audits.push(v);save();return v;}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const by=(selector,text)=>({selector,...(text!==undefined?{text}:{})});
const dRead=async(fn,...args)=>{await guard();return app.evaluate(expression(fn,...args));};
async function until(fn,pred,name){let v;const end=Date.now()+16000;while(Date.now()<end){v=await fn();if(pred(v))return v;await sleep(90);}throw Error('Actual expected '+name+' not reached: '+JSON.stringify(v)?.slice(0,700));}
async function find(s,clickable=true){let last;const end=Date.now()+15000;while(Date.now()<end){last=await dRead(locate,s);if(last.count>1)throw Error('Actual ambiguous control '+JSON.stringify(s));
 if(last.count===1&&(!clickable||last.clickable))return last;if(clickable&&last.disabled)throw Error('Actual disabled control '+JSON.stringify(s));
 if(clickable&&last.hover){await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});}
 if(clickable&&last.scroll){await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:last.scroll.x,y:last.scroll.y,deltaX:0,deltaY:last.scroll.delta});report.inputs.push({kind:'layout wheel only',spec:s,scroll:last.scroll});save();}
 await sleep(90);
 }throw Error('Actual control not reachable '+JSON.stringify(s)+' '+JSON.stringify(last));}
async function click(s,label){
 const initial=await find(s),stable=await stableHoverPoint({initial,measure:pt=>dRead(locate,s,pt),move:async pt=>{await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:pt.x,y:pt.y});}});
 await guard();const point=await dRead(locate,s,stable.point);assertFinalStablePoint(stable,point);
 const row={kind:'only ordinary presentation/navigation',label,spec:s,point:stable.point,pressed:false,released:false,finalHitTest:true};report.inputs.push(row);save();
 row.pressed=true;save();await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:stable.point.x,y:stable.point.y});
 await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:stable.point.x,y:stable.point.y});row.released=true;save();
}
async function shot(name){assert(/^[a-z0-9-]+$/.test(name));await guard();const file=join(out,name+'.png');assert(!existsSync(file));await app.screenshot(file);return {path:file,sha256:sha(file)};}
async function step(id,fn){const row={id,state:'started',startedAt:new Date().toISOString()};report.steps.push(row);save();try{row.actual=await fn();row.state='observed-pass';row.endedAt=new Date().toISOString();save();return row.actual;}catch(e){row.state='observed-fail';row.error=String(e?.stack??e);row.endedAt=new Date().toISOString();save();throw e;}}
function retentionView(){
 const detail=document.querySelector('[data-testid="bot-group"] .wy-bot-work-detail');
 if(!detail)return null;
 const cards=[...detail.querySelectorAll('.wy-bot-card')].filter(c=>c.querySelector(':scope > h3')?.textContent.trim()==='工作副本保留');
 if(cards.length!==1)return {count:cards.length};
 const card=cards[0];
 return {count:1,title:detail.querySelector('h2')?.textContent.trim(),text:card.innerText,
 rows:[...card.querySelectorAll('.wy-bot-review-record')].map(r=>({text:r.innerText,buttons:[...r.querySelectorAll('button')].map(b=>b.textContent.trim())})),
 buttons:[...card.querySelectorAll('button')].map(b=>({text:b.textContent.trim(),disabled:b.disabled})),checkbox:!!card.querySelector('input[type="checkbox"]')};
}
async function readExact(k){
 await guard();const p=plan[k],scope=p.scope,w=await app.invoke('botWorks.get',scope);
 assert.equal(w.id,scope.workId);assert.equal(w.run.id,p.runId);assert.equal(w.run.version,p.workVersion);assert.equal(w.run.state,k==='positive'?'delivered':'paused');assert.equal(w.requirement.title,p.workTitle);
 await guard();const r=await app.invoke('botControls.workspaceRetention',scope);assert.equal(r.workRunId,p.runId);assert.equal(r.runVersion,p.workVersion);assert.equal(r.items.length,1);
 const item=r.items[0];assert.equal(item.workspaceId,p.workspace.workspace_id);assert.equal(item.path,p.workspace.path);assert.equal(item.branch,p.workspace.branch);assert.equal(item.taskId,p.workspace.child_task_id);assert.equal(item.journal,null);assert(item.reason);
 if(k==='retained'){assert.equal(item.state,'retained');assert.equal(item.previewDigest,null);assert(item.reason.includes('失败/未知/未交付保留'));}
 else{assert(['retained','eligible'].includes(item.state));if(item.state==='retained')assert.equal(item.previewDigest,null);else assert(/^[a-f0-9]{64}$/.test(item.previewDigest));}
 return {work:{id:w.id,run:w.run,requirementTitle:w.requirement.title},retention:r};
}
async function openExactGroup(k){
 const p=plan[k],sel='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(p.scope.projectId)+']';
 const group=by(sel+' [data-testid="sidebar-bot-group"]',p.teamLabel);
 let v=await dRead(locate,group);
 if(v.count===0){await click(by('[data-testid="nav-home"]'),'existing home only');const toggle=by(sel+' [data-testid="sidebar-project-toggle"][aria-expanded="false"]');const x=await dRead(locate,toggle);if(x.count===1)await click(toggle,'expand own private project');}
 // Older renderer may render team buttons outside the project row wrapper.
 v=await dRead(locate,group);
 const target=v.count===1?group:by('[data-testid="sidebar-bot-group"]',p.teamLabel);
 await click(target,'open existing private team '+k);await find(by('[data-testid="bot-group"] h1',p.teamLabel),false);
 await click({selector:'[data-testid="bot-group"] .wy-bot-work-list button.wy-bot-row-link',childSelector:'strong',childText:p.workTitle},'focus exact original Work '+k);
 await find(by('[data-testid="bot-group"] .wy-bot-work-detail h2',p.workTitle),false);
 const info=by('[data-testid="bot-group"] button[aria-label="工作信息"]'),d=await find(info);
 if(d.expanded!=='true')await click(info,'open existing work info only');
 await click(by('[data-testid="bot-group"] .wy-bot-work-detail button','核对工作副本'),'actual read-only retention inspection');
}
async function verifyView(k,r){
 const item=r.items[0],p=plan[k],v=await until(()=>dRead(retentionView),x=>x?.count===1&&x.rows?.length===1&&x.rows[0].text.includes(item.workspaceId),'exact original retention row');
 assert.equal(v.title,p.workTitle);assert(v.text.includes('默认保留全部工作副本')&&v.text.includes('不自动关闭或丢弃编辑'));
 assert(v.rows[0].text.includes(item.path)&&v.rows[0].text.includes(item.branch)&&v.rows[0].text.includes(item.reason)&&v.rows[0].text.includes(item.taskId));
 assert(!v.text.includes(plan[k==='positive'?'retained':'positive'].workspace.workspace_id));
 if(item.state==='retained'){assert(v.rows[0].text.includes('保留原材料'));assert(!v.rows[0].buttons.includes('选择清理此独立副本'));}
 else{assert(v.rows[0].text.includes('默认保留 · 已核可选择'));assert(v.rows[0].buttons.includes('选择清理此独立副本'));}
 await find(by('[data-testid="bot-group"] .wy-bot-work-detail .wy-bot-card h3','工作副本保留'));
 return {rendered:v,screenshot:await shot('a047-'+k+'-retention'),actualState:item.state,actualReason:item.reason};
}
async function quit(){
 if(!app)return;const a=app;
 try{
  report.quitStates=(await a.invoke('agentTasks.list')).map(t=>({taskId:t.taskId,status:t.status}));save();
  try{await a.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+")throw Error('Own App only');setTimeout(()=>E.app.quit(),50);return true})()",{label:'a047-owned-normal-quit'});}
  catch(e){report.quitRequestError=String(e);save();}
  try{report.normalExit=await a.waitForExit(27000);}catch(e){report.normalExitError=String(e);save();}
 }finally{writeFileSync(join(out,'app.log.txt'),a.logs(),{mode:0o600});report.rendererErrors=a.rendererErrors;await a.close();app=null;save();}
 assert.equal(report.normalExit?.code,0);assert.equal(report.normalExit?.signal,null);
}
try{
 app=await openElectron({userData:data,executable:exe,cwd:F,inspectMain:true,env:isolation});pid=app.processId;
 const id=ident(pid);assert.equal(id.state,'running');birth=id.startedAt;assert(/^darwin-proc-v1:[1-9]\d*:\d+$/.test(birth));
 target=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(target.url,'file://'+bundle+'/Contents/Resources/app.asar/out/renderer/index.html');
 const main=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME}})()",{label:'a047-own-app-identity',synchronous:true});
 assert.equal(main.pid,pid);assert.equal(realpathSync(main.exec),exe);assert.equal(main.data,data);assert.equal(main.home,home);assert.equal(main.cliHome,data);assert(main.packaged);
 report.owner={pid,birth,main,target};save();await auditBusiness();
 const start=await step('two-exact-original-work-and-retention-readonly',async()=>({positive:await readExact('positive'),retained:await readExact('retained'),after:await auditBusiness()}));
 for(const k of ['positive','retained'])await step('real-ui-'+k+'-work-retention',async()=>{
   await openExactGroup(k);const v=await verifyView(k,start[k].retention);return {...v,after:await auditBusiness()};
 });
 // No actual cleanup, consent submission, or business RPC is issued, even
 // when the historical original would be locally eligible. Controlled prior
 // qualification is not production provider or professional Git authority.
 await step('unchanged-exact-work-receipts-and-file-bytes',async()=>({positive:await readExact('positive'),retained:await readExact('retained'),after:await auditBusiness()}));
 await quit();assert.equal(report.rendererErrors.length,0);report.postclose=audit('closed',pid,birth,JSON.stringify(lastClock));report.complete=true;save();
}catch(e){report.errors.push(String(e?.stack??e));save();if(app)try{await quit();}catch(q){report.errors.push(String(q));save();}process.exitCode=1;}
finally{if(app)await app.close();report.finishedAt=new Date().toISOString();save();}
