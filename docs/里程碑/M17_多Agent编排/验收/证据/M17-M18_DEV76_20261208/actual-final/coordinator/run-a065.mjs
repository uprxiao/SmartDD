import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
const W=realpathSync(dirname(process.argv[1])),R=dirname(W),P='/private/tmp/willyou-a065-dev76-Xv6ROP',D=join(P,'driver'),E=join(P,'evidence'),data=join(P,'userData'),home=join(P,'home');
assert.equal(W,'/private/tmp/willyou-bot-development.g3HVpS/DEV76b-A065-root');
assert.equal(process.env.A065_ACTUAL_UI_APPROVED,'DEV76-own-readonly-accounting-a065');
assert.deepEqual(Object.keys(process.env).filter(k=>!['PATH','HOME','TMPDIR','LANG','TZ','A065_ACTUAL_UI_APPROVED','__CF_USER_TEXT_ENCODING'].includes(k)),[]);
assert.equal(realpathSync(process.env.HOME),home);assert.deepEqual(readdirSync(home),[]);
const tmp=realpathSync(process.env.TMPDIR);assert(/^\/private\/tmp\/willyou-a065-ui\.[A-Za-z\d]+$/.test(tmp));assert.deepEqual(readdirSync(tmp),[]);
const F=join(R,'DEV76-source'),bundle=join(R,'DEV76-release/mac-arm64/WillYou.app'),exe=join(bundle,'Contents/MacOS/WillYou'),asar=join(bundle,'Contents/Resources/app.asar'),helper=join(bundle,'Contents/Resources/native/willyou-process-identity'),manifest=join(R,'DEV76-source-manifest.json');
const sha=f=>createHash('sha256').update(readFileSync(f)).digest('hex'),read=f=>JSON.parse(readFileSync(f,'utf8'));
const hashes=read(join(R,'DEV76-build/packaged-hashes.json'));
assert.equal(sha(asar),hashes.asarSha256);assert.equal(sha(asar),'b7db0f69d9ff9891dabdbe698ee76cf477f1656fedb13b9c74b5f817d648bdcc');
assert.equal(sha(exe),hashes.executableSha256);assert.equal(sha(helper),hashes.nativeProcessIdentitySHA);assert.equal(sha(join(bundle,'Contents/Resources/native/willyou-files')),hashes.nativeFilesSHA);
assert.equal(sha(manifest),'ca8437f040382bda5d4cafbc678153bf1d22e991b9b02820d1f0907d276445f3');
const source=read(manifest),entries=[...source.overlay,...source.approvedAssets];assert.equal(entries.length,352);for(const x of entries)assert.equal(sha(join(F,x.path)),x.sha256);
assert.equal(sha(join(D,'a065-usage-actions.mjs')),'b7742a08f4adcfd1af3da18d219cb38ce2d0cb873ed1ee78abbb9ad8448d80f8');
const driverHashes=Object.fromEntries(['a065-usage-actions.mjs','a065-geometry.mjs','pure-preflight.json','cdp-preflight.json'].map(f=>[f,sha(join(D,f))]));
const {readSeed,readImmutable,validatePrecondition,runA065UsageUi}=await import(pathToFileURL(join(D,'a065-usage-actions.mjs')).href);
const seed=readSeed(),immutable=readImmutable();validatePrecondition(seed,immutable);
for(const p of Object.values(immutable.actualHomePaths)){assert.equal(realpathSync(p),p);assert.deepEqual(readdirSync(p),[]);}
const audit=(mode,...args)=>JSON.parse(execFileSync('/Library/Frameworks/Python.framework/Versions/3.11/bin/python3',[join(W,'audit.py'),mode,...args.map(String)],{encoding:'utf8',timeout:12000,maxBuffer:2*1024*1024}));
const prior=audit('before'),name=process.argv[2];assert(['--plan','actual-e1'].includes(name));let lastClock=prior.clock;
if(name==='--plan'){console.log(JSON.stringify({appStarted:false,sourceCount:entries.length,driverHashes,prior},null,2));process.exit(0);}
const out=join(P,name);assert(!existsSync(out));mkdirSync(out,{mode:0o700});
const isolation={...immutable.actualHomePaths,SMARTDD_CLI_HOME:home,SMARTDD_USER_DATA:data,TMPDIR:tmp,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',DISABLE_AUTOUPDATER:'1',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1'};
const report={case:'A065/A066 actual DEV76 controlled accounting E only',source:hashes.sourceManifestSha256,asar:hashes.asarSha256,exe:hashes.executableSha256,prior,driverHashes,audits:[],errors:[],owner:null,startedAt:new Date().toISOString()};
const save=()=>writeFileSync(join(out,'coordinator-result.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});save();
const {openElectron}=await import(pathToFileURL(join(F,'scripts/lib/electron-harness.mjs')).href);
let app,target,pid,birth;
function ident(p){const v=JSON.parse(execFileSync(helper,[String(p)],{encoding:'utf8',timeout:3000,maxBuffer:4096}));assert.equal(v.schema,1);if(v.state==='running')assert.equal(v.pid,p);return v;}
async function runGuard(){
 assert(app&&pid===app.processId&&target&&birth);const id=ident(pid);assert.equal(id.state,'running');assert.equal(id.startedAt,birth);
 const t=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(t.targetId,target.targetId);assert.equal(t.url,target.url);
 assert.equal(await app.evaluate('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))'),true);return true;
}
async function auditBusiness(){await runGuard();const v=audit('live',pid,birth,JSON.stringify(lastClock));lastClock=v.clock;report.audits.push(v);save();return v;}
async function quit(){
 if(!app)return;const a=app;
 try{
  const tasks=await a.invoke('agentTasks.list');report.quitStates=tasks.map(t=>({taskId:t.taskId,status:t.status}));assert(!report.quitStates.some(t=>['working','waiting'].includes(t.status)));save();
  try{await a.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+")throw Error('Own App only');setTimeout(()=>E.app.quit(),50);return true})()",{label:'a065-owned-normal-quit'});}
  catch(e){report.quitRequestError=String(e);save();}
  try{report.normalExit=await a.waitForExit(27000);}catch(e){report.normalExitError=String(e);save();}
 }finally{writeFileSync(join(out,'app.log.txt'),a.logs(),{mode:0o600});report.rendererErrors=a.rendererErrors;await a.close();app=null;save();}
 assert.equal(report.normalExit?.code,0);assert.equal(report.normalExit?.signal,null);
}
try{
 app=await openElectron({userData:data,executable:exe,cwd:F,inspectMain:true,env:isolation});pid=app.processId;
 const id=ident(pid);assert.equal(id.state,'running');birth=id.startedAt;assert(/^darwin-proc-v1:[1-9]\d*:\d+$/.test(birth));
 target=(await app.cdp('Target.getTargetInfo')).targetInfo;
 const main=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME}})()",{label:'a065-private-app-identity',synchronous:true});
 assert.equal(main.pid,pid);assert.equal(realpathSync(main.exec),exe);assert.equal(main.data,data);assert.equal(main.home,home);assert.equal(main.cliHome,home);assert(main.packaged);
 report.owner={pid,birth,main,target};save();await auditBusiness();
 const ui=await runA065UsageUi({app,precondition:seed,immutable,output:out,runGuard,auditBusiness});
 assert(ui.complete&&ui.steps.length===5&&ui.steps.every(x=>x.state==='observed-pass'));report.actualUi=true;save();
 await quit();assert.equal(report.rendererErrors.length,0);
 const end=audit('closed',pid,birth,JSON.stringify(lastClock));report.postclose=end;report.complete=true;save();
}catch(e){report.errors.push(String(e?.stack??e));save();if(app)try{await quit();}catch(q){report.errors.push(String(q));save();}process.exitCode=1;}
finally{if(app)await app.close();report.finishedAt=new Date().toISOString();save();}
