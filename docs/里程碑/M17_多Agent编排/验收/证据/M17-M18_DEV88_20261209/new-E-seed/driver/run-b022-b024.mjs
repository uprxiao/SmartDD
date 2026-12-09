import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,realpathSync,existsSync,mkdirSync,readdirSync,writeFileSync} from 'node:fs';
import {execFileSync,spawnSync} from 'node:child_process';
import {join,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createInterface} from 'node:readline';
import {ROOT,DATA,HOME,PACKAGE_DEV87,readSeed,readBefore,validatePrecondition,validatePackageInput,createB022B024Session} from './b022-b024-actions.mjs';
const W=realpathSync(dirname(process.argv[1]));assert.equal(W,join(ROOT,'driver'));
const R='/private/tmp/willyou-bot-development.g3HVpS',F=join(R,'DEV87-source'),bundle=PACKAGE_DEV87.appPath,exe=join(bundle,'Contents/MacOS/WillYou'),helper=join(bundle,'Contents/Resources/native/willyou-process-identity');
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex'),read=p=>JSON.parse(readFileSync(p,'utf8'));
const pkg=validatePackageInput(PACKAGE_DEV87),seed=readSeed(),before=readBefore();validatePrecondition(seed,before);
const manifest=join(R,'DEV87-source-manifest.json');assert.equal(sha(manifest),pkg.sourceManifestSHA);
const hashes=read(join(R,'DEV87-build/packaged-hashes.json')),entries=[...read(manifest).overlay,...read(manifest).approvedAssets];assert.equal(entries.length,363);
for(const x of entries)assert.equal(sha(join(F,x.path)),x.sha256,x.path);
assert.equal(sha(helper),hashes.nativeProcessIdentitySHA);assert.equal(sha(join(bundle,'Contents/Resources/native/willyou-files')),hashes.nativeFilesSHA);
const py='/Library/Frameworks/Python.framework/Versions/3.11/bin/python3',audit=join(W,'audit-b022-b024.py');
const call=(...args)=>JSON.parse(execFileSync(py,[audit,...args.map(String)],{encoding:'utf8',timeout:12000,maxBuffer:12*1024*1024}));
const driverNames=['run-b022-b024.mjs','b022-b024-actions.mjs','b022-b024-geometry.mjs','audit-b022-b024.py','pure-view-preflight.json','pure-guard-preflight.json','cdp-preflight-final.json'];
const driverHashes=Object.fromEntries(driverNames.map(x=>[x,sha(join(W,x))]));
const mode=process.argv[2];assert(['--plan','first','second'].includes(mode));
assert.equal(driverHashes['b022-b024-actions.mjs'],'9c0e5ba1d39a6b9dd58e37aa3a79d451c3e59a27ff5a6f1f11780412f4fa0575');
assert.equal(driverHashes['audit-b022-b024.py'],'12a1333208bbb5be14b2390e86b0c8471837b31a03da97ba6f7362ceb074401a');
if(mode==='--plan'){
 const p=call('before');assert.deepEqual(p.allTables,before.allTables);assert(p.ready&&p.closedIntegrityAndForeignKeys);
 console.log(JSON.stringify({mode,sourcePaths:entries.length,pkg,driverHashes,originalDB:p.physical,planned:['openControl','openB022History','externally authorized native select V1','observe actual old V1','externally authorized native return V2','observe actual current V2','explicit one local V2 confirm','prepare B024 independent draft','externally authorized native exact cancellation confirmation','observe original cancelled','normal quit then optional history-only second launch'],appLaunched:false,providerCalls:0},null,2));process.exit(0);
}
assert.equal(process.env.B022_B024_OWN,'DEV87-exact-local-history-and-cancel');
assert.deepEqual(Object.keys(process.env).filter(k=>!['PATH','HOME','TMPDIR','LANG','TZ','B022_B024_OWN','__CF_USER_TEXT_ENCODING'].includes(k)),[]);
assert.equal(realpathSync(process.env.HOME),HOME);
assert.equal(process.env.PATH,'/Users/liubu/.local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin');
for(const name of ['codex','claude','agy']){
 const p=execFileSync('/bin/sh',['-c','command -v "$1"','check',name],{encoding:'utf8',timeout:4000}).trim();
 assert.equal(p,'/Users/liubu/.local/bin/'+name);
}
const tmp=realpathSync(process.env.TMPDIR);assert(/^\/private\/tmp\/willyou-b022-b024-ui\.[A-Za-z\d]+$/.test(tmp));assert.deepEqual(readdirSync(tmp),[]);
const dirs={HOME,XDG_CONFIG_HOME:join(ROOT,'ui-config'),XDG_DATA_HOME:join(ROOT,'ui-data'),XDG_CACHE_HOME:join(ROOT,'ui-cache')};
if(mode==='first'){
 assert.deepEqual(readdirSync(HOME),[]);
 for(const p of Object.values(dirs))if(p!==HOME){assert(!existsSync(p));mkdirSync(p,{mode:0o700});}
} else {for(const p of Object.values(dirs))assert.equal(realpathSync(p),p);}
const isolation={...dirs,SMARTDD_CLI_HOME:DATA,SMARTDD_USER_DATA:DATA,TMPDIR:tmp,CODEX_HOME:join(HOME,'.codex'),CLAUDE_CONFIG_DIR:join(HOME,'.claude'),ZDOTDIR:HOME,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',DISABLE_AUTOUPDATER:'1',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1'};
const n=mode==='first'?1:2,out=join(ROOT,'actual-e'+n);assert(!existsSync(out));
const previousAnchor=join(ROOT,'actual-e1/closed1-anchor.json');
let phase=mode==='first'?'baseline':read(previousAnchor).phase;
if(n===2){const old=read(join(ROOT,'actual-e1/root-result.json'));assert(old.complete&&old.normalExit.code===0&&old.phase===phase&&['B024-cancelled','both'].includes(phase));assert.equal(old.closedAnchorSHA,sha(previousAnchor));}
else assert.equal(sha(join(DATA,'smartdd.db')),before.physical['userData/smartdd.db'].sha256);
mkdirSync(out,{mode:0o700});
const report={caseIds:['M18-B022','M18-B024'],mode,phase,package:pkg,driverHashes,sourcePaths:entries.length,owner:null,startupChecks:[],preAudits:[],nativeHandoffs:[],errors:[],actualProviderCalls:0,actualNativeModelProcesses:0,startedAt:new Date().toISOString()};
const save=()=>writeFileSync(join(out,'root-result.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});save();
const {openElectron}=await import(pathToFileURL(join(F,'scripts/lib/electron-harness.mjs')).href);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let app,target,pid,birth,anchorPath,s;
const rl=createInterface({input:process.stdin,terminal:false});const lines=rl[Symbol.asyncIterator]();
async function operatorBarrier(handoff,command){
 await guard();const item={kind:handoff.kind,expectedCommand:command,handoff,issuedAt:new Date().toISOString()};report.nativeHandoffs.push(item);save();
 console.log(JSON.stringify({stage:'native-system-handoff',kind:handoff.kind,pid,birth,exe,data:DATA,point:handoff.point,expectedCommand:command,action:handoff.requiredActualSystemAction,expectedLabel:handoff.expectedLabel??null,expectedMessage:handoff.expectedNativeMessage??null})); 
 let t;const x=await Promise.race([lines.next(),new Promise((_,rej)=>{t=setTimeout(()=>rej(Error('Bounded actual native handoff expired; never synthesize or retry')),360000)})]).finally(()=>clearTimeout(t));
 if(x.done||x.value==='stop'){item.stopped=true;save();throw Error('Native step not verified; stop without bypass/reissuing');}
 assert.equal(x.value,command);item.operatorCommandAt=new Date().toISOString();save();await guard();
}
function ident(p){const v=JSON.parse(execFileSync(helper,[String(p)],{encoding:'utf8',timeout:3000,maxBuffer:4096}));assert.equal(v.schema,1);if(v.state==='running')assert.equal(v.pid,p);return v;}
async function guard(){assert(app&&pid===app.processId&&target&&birth);const id=ident(pid);assert.equal(id.state,'running');assert.equal(id.startedAt,birth);const t=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(t.targetId,target.targetId);assert.equal(t.url,target.url);assert.equal(t.type,'page');assert.equal(await app.evaluate('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))'),true);return true;}
const ownData=JSON.stringify(DATA);
const mainIdentity="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds})),windows:E.BrowserWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),focused:w.isFocused(),visible:w.isVisible(),title:w.getTitle()}))}})()";
const ownQuit="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+ownData+")throw Error('Own App only');setTimeout(()=>E.app.quit(),50);return true})()";
new Function('return '+mainIdentity);new Function('return '+ownQuit);
function holder(){const f=['smartdd.db','.business-host-owner.sqlite','.database-access.sqlite'].map(x=>join(DATA,x));assert(f.every(existsSync));const x=spawnSync('/usr/sbin/lsof',['-nP','-t','--',...f],{encoding:'utf8',timeout:8000});return {code:x.status,stdout:x.stdout,stderr:x.stderr,error:x.error?.message??null};}
function assertNoHolder(p){assert.equal(p.code,1);assert.equal(p.stdout,'');assert.equal(p.stderr,'');assert.equal(p.error,null);}
async function startup(){const end=Date.now()+30000;let v;while(Date.now()<end){await guard();v=n===1?call('startup1',pid,birth):call('startup2',pid,birth,previousAnchor,phase);report.startupChecks.push({ready:v.ready,knownStartupStillWaiting:v.knownStartupStillWaiting});save();if(v.ready){assert(v.startupProof);anchorPath=join(out,'startup'+n+'-anchor.json');assert(!existsSync(anchorPath));writeFileSync(anchorPath,JSON.stringify(v,null,2)+'\n',{mode:0o600});report.startupAnchorSHA=sha(anchorPath);save();return;}assert(v.knownStartupStillWaiting.length);await sleep(180);}throw Error('Known startup not ready: '+JSON.stringify(v?.knownStartupStillWaiting));}
async function auditBusiness(p){await guard();assert(anchorPath&&sha(anchorPath)===report.startupAnchorSHA);const v=call('live'+n,pid,birth,anchorPath,p);assert(v.ready&&v.phase===p);report.preAudits.push({phase:p,safety:v.safetyCounts,mutationProof:v.businessMutationProof,protectedTableCount:Object.keys(v.protectedTables).length,originalFiles:Object.keys(v.immutableFiles).length});save();return v;}
async function quit(){if(!app)return;const a=app;try{report.quitStates=await a.invoke('agentTasks.list');save();assert.deepEqual(report.quitStates,[]);try{await a.mainEvaluate(ownQuit,{label:'b022-b024-owned-normal-quit'});}catch(e){report.quitRequestError=String(e);save();}try{report.normalExit=await a.waitForExit(27000);}catch(e){report.normalExitError=String(e);save();}}finally{writeFileSync(join(out,'app.log.txt'),a.logs(),{mode:0o600});report.rendererErrors=a.rendererErrors;await a.close();app=null;save();}assert.deepEqual(report.normalExit,{pid,code:0,signal:null});}
try{
 report.preHolder=holder();assertNoHolder(report.preHolder);save();
 app=await openElectron({userData:DATA,executable:exe,cwd:F,inspectMain:true,env:isolation});pid=app.processId;const id=ident(pid);assert.equal(id.state,'running');birth=id.startedAt;assert(/^darwin-proc-v1:[1-9]\d*:\d+$/.test(birth));
 target=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(target.url,'file://'+bundle+'/Contents/Resources/app.asar/out/renderer/index.html');
 const main=await app.mainEvaluate(mainIdentity,{label:'b022-b024-own-app-identity',synchronous:true});assert.equal(main.pid,pid);assert.equal(realpathSync(main.exec),exe);assert.equal(main.data,DATA);assert.equal(main.home,HOME);assert.equal(main.cliHome,DATA);assert(main.packaged);report.owner={pid,birth,main,target};save();
 await startup();await auditBusiness(phase);s=await createB022B024Session({app,packageInput:PACKAGE_DEV87,output:out,runGuard:guard,auditBusiness,reopened:n===2,initialPhase:phase});
 if(n===1){await s.openControl();const a=await s.openB022History();await operatorBarrier(a.handoff,'observed-native-old-v1');const b=await s.observeB022V1AfterNative();await operatorBarrier(b.handoff,'observed-native-current-v2');await s.observeB022V2AfterNative();await s.explicitLocalConfirmV2({perform:true});phase=s.getPhase();report.phase=phase;save();const c=await s.prepareB024NativeCancellation();await operatorBarrier(c.handoff,'observed-native-cancel');await s.observeB024CancelledAfterNative();phase=s.getPhase();report.phase=phase;save();}
 else {await s.observeB024Reopened();}
 const u=s.finish({complete:true});assert(u.complete);report.actionsResultSha=sha(join(out,'b022-b024-actions-result.json'));await quit();
 report.stopped=ident(pid);assert.equal(report.stopped.state,'stopped');report.postHolder=holder();assertNoHolder(report.postHolder);const closed=call('closed'+n,pid,birth,anchorPath,phase);const closeFile=join(out,'closed'+n+'-anchor.json');writeFileSync(closeFile,JSON.stringify(closed,null,2)+'\n',{mode:0o600});report.closedAnchorSHA=sha(closeFile);assert(closed.ready&&closed.closedIntegrityAndForeignKeys&&!report.rendererErrors.length);report.complete=true;save();console.log(JSON.stringify({mode,complete:true,phase,pid,normalExit:report.normalExit,anchor:report.closedAnchorSHA}));
}catch(e){report.errors.push(String(e?.stack??e));if(s){try{report.phase=s.getPhase();s.finish({complete:false});}catch{}}save();console.error(String(e?.stack??e));if(app)try{await quit();}catch(q){report.errors.push(String(q));save();}if(pid&&birth)try{report.stoppedAfterFailure=ident(pid);report.postHolder=holder();}catch(q){report.errors.push(String(q));}process.exitCode=1;}
finally{if(app)await app.close();report.finishedAt=new Date().toISOString();save();rl.close();}
