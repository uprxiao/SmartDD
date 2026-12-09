import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {runActualCancellation,reason,readReason,readHeader,readAttemptRow} from './actions.mjs';
import {expression} from './geometry.mjs';
const W=realpathSync(dirname(process.argv[1])),R=dirname(W);assert.equal(W,'/private/tmp/willyou-bot-development.g3HVpS/DEV87-A056-ui');
const read=f=>JSON.parse(readFileSync(f,'utf8')),sha=f=>createHash('sha256').update(readFileSync(f)).digest('hex'),plan=read(join(W,'plan.json'));
const P='/private/tmp/willyou-bot-development.g3HVpS/DEV87-A056-run.ojj0IS',data=join(P,'userData'),home=join(P,'actual-ui-home'),F=join(R,'DEV87-source'),bundle=join(R,'DEV87-release/mac-arm64/WillYou.app'),exe=join(bundle,'Contents/MacOS/WillYou'),asar=join(bundle,'Contents/Resources/app.asar'),helper=join(bundle,'Contents/Resources/native/willyou-process-identity');
assert.equal(plan.root,P);assert.equal(plan.data,data);assert.equal(plan.home,home);assert.equal(plan.target.scope.workId,'a4eaffc7-daf9-4a21-9460-3e4c488d4274');assert.equal(plan.target.runId,'51b282f7-16c2-4828-b0c8-62623d9dc8dc');assert.equal(plan.target.version,3);
const seed=join(P,'evidence/immutable-e-seed.json');assert.equal(sha(seed),plan.immutableSeedSHA);assert.equal(sha(seed),'c2e4e07df36598dca57e72863f1f1938bffff116dc4eb1d2e1fea8573fa18acc');
assert.equal(sha(join(data,'smartdd.db')),plan.originalDatabaseSHA);
const hashes=read(join(R,'DEV87-build/packaged-hashes.json'));assert.equal(sha(asar),hashes.asarSha256);assert.equal(sha(asar),'5fd0df42e03d537404fc50215b0c5d24e41a690997540363fd473431d5eea883');assert.equal(sha(exe),hashes.executableSha256);assert.equal(sha(helper),hashes.nativeProcessIdentitySHA);assert.equal(sha(join(bundle,'Contents/Resources/native/willyou-files')),hashes.nativeFilesSHA);assert.equal(hashes.nativeSmokePassed,6);
const manifest=join(R,'DEV87-source-manifest.json');assert.equal(sha(manifest),hashes.sourceManifestSha256);assert.equal(sha(manifest),'581abaa461b219bffcc139e7cf57ae3e64af7bf68a4488c67a5e43ab13c6eb95');assert.equal(hashes.compiledMainSHA,'403245e26a31385ec914df4c62589263c6bf0669aea606d2d062b862494850e1');
const entries=[...read(manifest).overlay,...read(manifest).approvedAssets];assert.equal(entries.length,363);for(const x of entries)assert.equal(sha(join(F,x.path)),x.sha256);
assert.equal(realpathSync(data),data);assert.equal(realpathSync(home),home);
const dirs={HOME:home,XDG_CONFIG_HOME:join(P,'actual-ui-config'),XDG_DATA_HOME:join(P,'actual-ui-data'),XDG_CACHE_HOME:join(P,'actual-ui-cache')};for(const p of Object.values(dirs)){assert.equal(realpathSync(p),p);assert.deepEqual(readdirSync(p),[]);}
const startScript=join(W,'startup-a056.py'),rowScript=join(W,'post-row-scope.py'),postScript=join(W,'verify-postcancel.py');assert.equal(sha(postScript),'9cd68911bb9411bcdb931c5a4572650697232517a612c8fc621a3069b0e774c1');
const driverHashes=Object.fromEntries(['run-a056.mjs','actions.mjs','geometry.mjs','startup-a056.py','post-row-scope.py','verify-postcancel.py','plan.json','before.json'].map(x=>[x,sha(join(W,x))]));
const py='/Library/Frameworks/Python.framework/Versions/3.11/bin/python3';
const call=(file,...args)=>JSON.parse(execFileSync(py,[file,...args.map(String)],{encoding:'utf8',timeout:12000,maxBuffer:8*1024*1024}));
const prior=call(startScript,'before'),mode=process.argv[2];assert(['--plan','actual-e1'].includes(mode));assert.equal(Object.keys(prior.allTables).length,171);assert.equal(prior.physical.originalFileCount,263);assert.equal(prior.ready,true);
for(const x of [readReason,readHeader,readAttemptRow])expression(x,'one');
if(mode==='--plan'){console.log(JSON.stringify({mode,appStarted:false,actualProviderCalls:0,allowedSinglePrivateCancel:plan.target.scope.workId,sourceCount:entries.length,driverHashes,prior},null,2));process.exit(0);}
assert.equal(process.env.A056_ACTUAL_CANCEL,'DEV87-own-one-cancel-a056');
assert.deepEqual(Object.keys(process.env).filter(k=>!['PATH','HOME','TMPDIR','LANG','TZ','A056_ACTUAL_CANCEL','__CF_USER_TEXT_ENCODING'].includes(k)),[]);
assert.equal(realpathSync(process.env.HOME),home);
const tmp=realpathSync(process.env.TMPDIR);assert(/^\/private\/tmp\/willyou-a056-ui\.[A-Za-z\d]+$/.test(tmp));assert.deepEqual(readdirSync(tmp),[]);
const out=join(P,mode);assert(!existsSync(out));mkdirSync(out,{mode:0o700});
const isolation={...dirs,SMARTDD_CLI_HOME:data,SMARTDD_USER_DATA:data,TMPDIR:tmp,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',DISABLE_AUTOUPDATER:'1',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1'};
const report={case:'M17-A056 actual single isolated known never-issued cancellation',source:hashes.sourceManifestSha256,asar:hashes.asarSha256,exe:hashes.executableSha256,compiledMain:hashes.compiledMainSHA,driverHashes,plan,prior,startupChecks:[],preAudits:[],postReadiness:[],postAudits:[],errors:[],owner:null,startedAt:new Date().toISOString(),actualProviderCalls:0,actualNativeModelProcesses:0};
const save=()=>writeFileSync(join(out,'root-result.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});save();
const {openElectron}=await import(pathToFileURL(join(F,'scripts/lib/electron-harness.mjs')).href);
let app,target,pid,birth,anchorPath;
function ident(p){const v=JSON.parse(execFileSync(helper,[String(p)],{encoding:'utf8',timeout:3000,maxBuffer:4096}));assert.equal(v.schema,1);if(v.state==='running')assert.equal(v.pid,p);return v;}
async function guard(){
 assert(app&&pid===app.processId&&target&&birth);const id=ident(pid);assert.equal(id.state,'running');assert.equal(id.startedAt,birth);
 const t=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(t.targetId,target.targetId);assert.equal(t.url,target.url);assert.equal(t.type,'page');
 assert.equal(await app.evaluate('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))'),true);return true;
}
async function auditStartup(){
 const until=Date.now()+30000;let v;
 while(Date.now()<until){await guard();v=call(startScript,'startup',pid,birth);report.startupChecks.push({ready:v.ready,knownStartupStillWaiting:v.knownStartupStillWaiting});save();
  if(v.ready){assert(v.startupProof);anchorPath=join(out,'startup-anchor.json');assert(!existsSync(anchorPath));writeFileSync(anchorPath,JSON.stringify(v,null,2)+'\n',{mode:0o600});report.initializationAnchorSHA=sha(anchorPath);save();return v;}
  assert(v.knownStartupStillWaiting.length);await new Promise(r=>setTimeout(r,180));
 }throw Error('Known startup metadata not initialized: '+JSON.stringify(v?.knownStartupStillWaiting));
}
async function auditBefore(){await guard();assert(anchorPath&&sha(anchorPath)===report.initializationAnchorSHA);const v=call(startScript,'pre',pid,birth,anchorPath);report.preAudits.push({mode:v.mode,all171TablesExactExceptStartup:true,safety:v.safetyCounts,physical:v.physical});save();return {mode:v.mode,safety:v.safetyCounts,physical:v.physical};}
async function auditAfter(){
 await guard();assert(anchorPath&&sha(anchorPath)===report.initializationAnchorSHA);
 const end=Date.now()+22000;let v;
 while(Date.now()<end){await guard();v=call(rowScript,'ready',anchorPath);report.postReadiness.push(v);save();if(v.ready)break;await new Promise(r=>setTimeout(r,120));}
 assert(v?.ready,'Exact original cancel/result not closed; never reissue');
 const scoped=call(rowScript,'live',anchorPath),business=call(postScript,'--root',P,'--baseline-sha',plan.immutableSeedSHA,'--mode','live','--reason',reason);
 assert(scoped.ready&&business.status==='passed');const proof={scoped,business};report.postAudits.push(proof);save();return proof;
}
function lsof(){const files=['smartdd.db','.business-host-owner.sqlite','.database-access.sqlite'].map(x=>join(data,x)).filter(existsSync);const x=spawnSync('/usr/sbin/lsof',['-nP','-t','--',...files],{encoding:'utf8',timeout:8000});return{code:x.status,stdout:x.stdout,stderr:x.stderr,error:x.error?.message??null};}
const ownData=JSON.stringify(data),mainIdentity="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,displays:E.screen.getAllDisplays().map(x=>({id:x.id,bounds:x.bounds})),windows:E.BrowserWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()}))}})()";
const ownQuit="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+ownData+")throw Error('Own App only');setTimeout(()=>E.app.quit(),50);return true})()";
new Function('return '+mainIdentity);new Function('return '+ownQuit);
async function quit(){
 if(!app)return;const a=app;
 try{
  report.quitStates=(await a.invoke('agentTasks.list')).map(t=>({taskId:t.taskId,status:t.status}));save();
  try{await a.mainEvaluate(ownQuit,{label:'a056-owned-normal-quit'});}catch(e){report.quitRequestError=String(e);save();}
  try{report.normalExit=await a.waitForExit(27000);}catch(e){report.normalExitError=String(e);save();}
 }finally{writeFileSync(join(out,'app.log.txt'),a.logs(),{mode:0o600});report.rendererErrors=a.rendererErrors;await a.close();app=null;save();}
 assert.equal(report.normalExit?.code,0);assert.equal(report.normalExit?.signal,null);
}
try{
 report.preHolder=lsof();assert.equal(report.preHolder.code,1);assert.equal(report.preHolder.stdout,'');assert.equal(report.preHolder.stderr,'');save();
 app=await openElectron({userData:data,executable:exe,cwd:F,inspectMain:true,env:isolation});pid=app.processId;const id=ident(pid);assert.equal(id.state,'running');birth=id.startedAt;assert(/^darwin-proc-v1:[1-9]\d*:\d+$/.test(birth));
 target=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(target.url,'file://'+bundle+'/Contents/Resources/app.asar/out/renderer/index.html');
 const main=await app.mainEvaluate(mainIdentity,{label:'a056-own-app-identity',synchronous:true});assert.equal(main.pid,pid);assert.equal(realpathSync(main.exec),exe);assert.equal(main.data,data);assert.equal(main.home,home);assert.equal(main.cliHome,data);assert(main.packaged);
 report.owner={pid,birth,main,target};save();await auditStartup();await auditBefore();
 report.ui=await runActualCancellation({app,plan,output:out,runGuard:guard,auditBefore,auditAfter});save();
 assert(report.ui.complete&&report.ui.cancelClicks===1&&report.ui.steps.every(x=>x.state==='observed-pass'));await quit();assert.equal(report.rendererErrors.length,0);
 report.stopped=ident(pid);assert.equal(report.stopped.state,'stopped');report.postHolder=lsof();assert.equal(report.postHolder.code,1);assert.equal(report.postHolder.stdout,'');assert.equal(report.postHolder.stderr,'');
 report.postclose={scoped:call(rowScript,'closed',anchorPath),business:call(postScript,'--root',P,'--baseline-sha',plan.immutableSeedSHA,'--mode','closed','--reason',reason)};
 assert(report.postclose.scoped.ready&&report.postclose.business.status==='passed');report.complete=true;save();
}catch(e){report.errors.push(String(e?.stack??e));save();if(app)try{await quit();}catch(q){report.errors.push(String(q));save();}if(pid&&birth)try{report.stoppedAfterFailure=ident(pid);}catch(q){report.errors.push(String(q));}process.exitCode=1;}
finally{if(app)await app.close();report.finishedAt=new Date().toISOString();save();}
