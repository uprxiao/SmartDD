import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
const W=realpathSync(dirname(process.argv[1])),R=dirname(W);assert.equal(W,'/private/tmp/willyou-bot-development.g3HVpS/DEV85-A052-ui');
const P='/private/tmp/willyou-a052-dev80-ZzsdLM',data=join(P,'userData'),home=join(P,'home'),F=join(R,'DEV85-source'),bundle=join(R,'DEV85-release/mac-arm64/WillYou.app'),exe=join(bundle,'Contents/MacOS/WillYou'),asar=join(bundle,'Contents/Resources/app.asar'),helper=join(bundle,'Contents/Resources/native/willyou-process-identity');
const read=f=>JSON.parse(readFileSync(f,'utf8')),sha=f=>createHash('sha256').update(readFileSync(f)).digest('hex'),hashes=read(join(R,'DEV85-build/packaged-hashes.json'));
assert.equal(sha(asar),hashes.asarSha256);assert.equal(sha(asar),'9c88108df9ed99a7cd0cda0c4e09afcf8fb91ac0cbd552c56510f35ece10d875');assert.equal(sha(exe),hashes.executableSha256);assert.equal(sha(helper),hashes.nativeProcessIdentitySHA);assert.equal(sha(join(bundle,'Contents/Resources/native/willyou-files')),hashes.nativeFilesSHA);assert.equal(hashes.nativeSmokePassed,6);
const manifest=join(R,'DEV85-source-manifest.json');assert.equal(sha(manifest),hashes.sourceManifestSha256);assert.equal(sha(manifest),'d8f5d68eec103c835f23d5c9fd308037e6739676c5be85df7b568af38d09033c');
const entries=[...read(manifest).overlay,...read(manifest).approvedAssets];assert.equal(entries.length,363);for(const x of entries)assert.equal(sha(join(F,x.path)),x.sha256);
assert.equal(hashes.compiledMainSHA,'d243d0f0999ca9711906dc259ddebec3fb35227f9adb390601c940d40af19bb7');assert.equal(hashes.allMainPreloadByteEqualDev80.length,23);
assert.equal(realpathSync(data),data);assert.equal(realpathSync(home),home);
const dirs={HOME:home,XDG_CONFIG_HOME:join(P,'actual-ui-config'),XDG_DATA_HOME:join(P,'actual-ui-data'),XDG_CACHE_HOME:join(P,'actual-ui-cache')};for(const p of Object.values(dirs)){assert.equal(realpathSync(p),p);assert.deepEqual(readdirSync(p),p===home?['history.txt']:[]);}
const act=join(P,'driver/a052-readonly-actions.mjs');assert.equal(sha(act),'5db24811c0e1c65915a06f058392d00f5cb8cf6c01e0869fda403b88d93a9d46');
const geometry=join(P,'driver/a052-geometry.mjs');const driverHashes={action:sha(act),geometry:sha(geometry),audit:sha(join(W,'audit-restart.py')),wrapper:sha(join(W,'run-a052-e2.mjs')),physicalBefore:sha(join(W,'physical-before.json'))};
const A=await import(pathToFileURL(act).href),precondition=A.readSeed(),imm=A.readImmutable();A.validatePrecondition(precondition,imm);
const audit=(mode,...args)=>JSON.parse(execFileSync('/Library/Frameworks/Python.framework/Versions/3.11/bin/python3',[join(W,'audit-restart.py'),mode,...args.map(String)],{encoding:'utf8',timeout:12000,maxBuffer:3*1024*1024}));
assert.equal(sha(join(W,'first-boot-closed.json')),'9a0f823c897d6cf9c6dd7cf86a9ba7ad398b95c602bfb9edc8efc1ad7e479569');
const prior=audit('before'),mode=process.argv[2];assert(['--plan','actual-e2'].includes(mode));let lastClock=prior.clock;
assert.equal(prior.tableCount,170);assert.equal(Object.keys(prior.protectedTables).length,69);assert.equal(Object.keys(prior.safetyCounts).length,27);
if(mode==='--plan'){console.log(JSON.stringify({mode,appStarted:false,actualProviderCalls:0,onlyReadOnlyNavigation:true,sourceCount:entries.length,driverHashes,workIds:[precondition.A.workId,precondition.Q.workId],prior},null,2));process.exit(0);}
assert.equal(process.env.A052_ACTUAL_READONLY,'DEV85-own-readonly-a052');
assert.deepEqual(Object.keys(process.env).filter(k=>!['PATH','HOME','TMPDIR','LANG','TZ','A052_ACTUAL_READONLY','__CF_USER_TEXT_ENCODING'].includes(k)),[]);
assert.equal(realpathSync(process.env.HOME),home);
const tmp=realpathSync(process.env.TMPDIR);assert(/^\/private\/tmp\/willyou-a052-ui\.[A-Za-z\d]+$/.test(tmp));assert.deepEqual(readdirSync(tmp),[]);
const out=join(P,mode);assert(!existsSync(out));mkdirSync(out,{mode:0o700});
const isolation={...dirs,SMARTDD_CLI_HOME:data,SMARTDD_USER_DATA:data,TMPDIR:tmp,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',DISABLE_AUTOUPDATER:'1',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1'};
const report={case:'M17-A052 actual DEV85 read-only prompt/independent member; no business action or qualification',source:hashes.sourceManifestSha256,asar:hashes.asarSha256,exe:hashes.executableSha256,compiledMain:hashes.compiledMainSHA,driverHashes,firstBootWasClosedWithoutUi:true,firstBootAnchorSHA:sha(join(W,'first-boot-closed.json')),prior,audits:[],errors:[],owner:null,startedAt:new Date().toISOString(),actualProviderCalls:0,actualNativeModelProcesses:0,actualBusinessMutationActions:0,keyboardInputs:0};
const save=()=>writeFileSync(join(out,'root-result.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});save();
const {openElectron}=await import(pathToFileURL(join(F,'scripts/lib/electron-harness.mjs')).href);
let app,target,pid,birth;
function ident(p){const v=JSON.parse(execFileSync(helper,[String(p)],{encoding:'utf8',timeout:3000,maxBuffer:4096}));assert.equal(v.schema,1);if(v.state==='running')assert.equal(v.pid,p);return v;}
async function guard(){
 assert(app&&pid===app.processId&&target&&birth);const id=ident(pid);assert.equal(id.state,'running');assert.equal(id.startedAt,birth);
 const t=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(t.targetId,target.targetId);assert.equal(t.url,target.url);assert.equal(t.type,'page');
 assert.equal(await app.evaluate('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))'),true);return true;
}
async function auditBusiness(){await guard();const v=audit('live',pid,birth,JSON.stringify(lastClock));lastClock=v.clock;report.audits.push(v);save();return v;}
function lsof(){const x=spawnSync('/usr/sbin/lsof',['-nP','-t','--',join(data,'smartdd.db'),join(data,'.business-host-owner.sqlite'),join(data,'.database-access.sqlite')],{encoding:'utf8',timeout:8000});return{code:x.status,stdout:x.stdout,stderr:x.stderr,error:x.error?.message??null};}
const ownData=JSON.stringify(data),mainIdentity="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,displays:E.screen.getAllDisplays().map(x=>({id:x.id,bounds:x.bounds})),windows:E.BrowserWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible(),focused:w.isFocused()}))}})()";
const ownQuit="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+ownData+")throw Error('Own App only');setTimeout(()=>E.app.quit(),50);return true})()";
new Function('return '+mainIdentity);new Function('return '+ownQuit);
async function quit(){
 if(!app)return;const a=app;
 try{
  report.quitStates=(await a.invoke('agentTasks.list')).map(t=>({taskId:t.taskId,status:t.status}));save();
  try{await a.mainEvaluate(ownQuit,{label:'a052-owned-normal-quit'});}
  catch(e){report.quitRequestError=String(e);save();}
  try{report.normalExit=await a.waitForExit(27000);}catch(e){report.normalExitError=String(e);save();}
 }finally{writeFileSync(join(out,'app.log.txt'),a.logs(),{mode:0o600});report.rendererErrors=a.rendererErrors;await a.close();app=null;save();}
 assert.equal(report.normalExit?.code,0);assert.equal(report.normalExit?.signal,null);
}
try{
 report.preHolder=lsof();assert.equal(report.preHolder.code,1);assert.equal(report.preHolder.stdout,'');assert.equal(report.preHolder.stderr,'');save();
 app=await openElectron({userData:data,executable:exe,cwd:F,inspectMain:true,env:isolation});pid=app.processId;
 const id=ident(pid);assert.equal(id.state,'running');birth=id.startedAt;assert(/^darwin-proc-v1:[1-9]\d*:\d+$/.test(birth));
 target=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(target.url,'file://'+bundle+'/Contents/Resources/app.asar/out/renderer/index.html');
 const main=await app.mainEvaluate(mainIdentity,{label:'a052-own-app-identity',synchronous:true});
 assert.equal(main.pid,pid);assert.equal(realpathSync(main.exec),exe);assert.equal(main.data,data);assert.equal(main.home,home);assert.equal(main.cliHome,data);assert(main.packaged);
 report.owner={pid,birth,main,target};save();await auditBusiness();
 report.ui=await A.runA052ReadOnlyUi({app,packageInput:{appPath:bundle,asarSHA:hashes.asarSha256,sourceManifestSHA:hashes.sourceManifestSha256,compiledMainSHA:hashes.compiledMainSHA},precondition,immutable:imm,output:out,runGuard:guard,auditBusiness});save();
 assert.equal(report.ui.complete,true);assert.equal(report.ui.steps.length,4);assert(report.ui.steps.every(x=>x.state==='observed-pass'));await quit();assert.equal(report.rendererErrors.length,0);
 report.stopped=ident(pid);assert.equal(report.stopped.state,'stopped');report.postHolder=lsof();assert.equal(report.postHolder.code,1);assert.equal(report.postHolder.stdout,'');assert.equal(report.postHolder.stderr,'');
 report.postclose=audit('closed',pid,birth,JSON.stringify(lastClock));report.complete=true;save();
}catch(e){report.errors.push(String(e?.stack??e));save();if(app)try{await quit();}catch(q){report.errors.push(String(q));save();}if(pid&&birth)try{report.stoppedAfterFailure=ident(pid);if(report.stoppedAfterFailure.state==='stopped')report.postcloseAfterFailure=audit('closed',pid,birth,JSON.stringify(lastClock));}catch(q){report.errors.push(String(q));}process.exitCode=1;}
finally{if(app)await app.close();report.finishedAt=new Date().toISOString();save();}
