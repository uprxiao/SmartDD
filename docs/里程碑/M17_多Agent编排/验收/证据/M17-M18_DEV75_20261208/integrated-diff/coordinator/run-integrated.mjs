import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
const W=realpathSync(dirname(process.argv[1])),R=dirname(W),P='/private/tmp/willyou-a082-integrated-dev72-w5crbG';
assert.equal(W,'/private/tmp/willyou-bot-development.g3HVpS/DEV75-integrated-root');
const F=join(R,'DEV72-source'),bundle=join(R,'DEV72-release/mac-arm64/WillYou.app'),exe=join(bundle,'Contents/MacOS/WillYou'),asar=join(bundle,'Contents/Resources/app.asar'),helper=join(bundle,'Contents/Resources/native/willyou-process-identity'),manifest=join(R,'DEV72-source-manifest.json'),data=join(P,'userData'),home=join(P,'home'),driver=join(P,'driver/a082-integrated-actions.mjs');
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex'),read=p=>JSON.parse(readFileSync(p,'utf8'));
assert.equal(process.env.A082_INTEGRATED_UI_APPROVED,'DEV72-A082-read-only-integrated-diff');
const allowed=new Set(['PATH','HOME','TMPDIR','LANG','TZ','A082_INTEGRATED_UI_APPROVED','__CF_USER_TEXT_ENCODING']);assert.deepEqual(Object.keys(process.env).filter(k=>!allowed.has(k)),[]);
assert.equal(realpathSync(process.env.HOME),home);assert(/^\/private\/tmp\/willyou-a082-integrated-ui-tmp\.[A-Za-z0-9]+$/.test(realpathSync(process.env.TMPDIR)));assert.equal(readdirSync(process.env.TMPDIR).length,0);
const seed=read(join(P,'evidence/immutable-integration-ready.json')),precondition=read(join(P,'evidence/integrated-app-precondition.json'));
assert.equal(realpathSync(data),data);assert.equal(sha(join(data,'smartdd.db')),seed.dbSHA256);
for(const [p,digest] of [[asar,'642a2df7fac88623f81e0b5ed2b78de19cbd60e59abe574dc95a322677b03b62'],[exe,'e6b041275e5d13a494cc26f16346c5e878174623727467c8f1970a86fdfeda35'],[helper,'5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080'],[manifest,'590da5e6c82012e182aedde6058bbb8e7111ffeae3b64ae957ecc30f085f0cac'],[driver,'f14833648b003576f8e353135e6a1f5b478e7b10776abe566a28d8649300c4d4'],[join(P,'driver/a082-geometry.mjs'),'aa15642ee7ee753f70b28e4d45733b1fd78eca8d3f3465a5a7e639672db70727'],[join(P,'driver/pure-preflight.json'),'4f9f29b3847faa2b45b9ef1e169274044abd421b548ebecb5520d48753e2cf4f']])assert.equal(sha(p),digest,p);
const source=read(manifest),paths=[...source.overlay,...source.approvedAssets];assert.equal(paths.length,349);for(const x of paths)assert.equal(sha(join(F,x.path)),x.sha256,x.path);
const {validatePrecondition,runA082IntegratedUi}=await import(pathToFileURL(driver).href);validatePrecondition(precondition);
const PY='/Library/Frameworks/Python.framework/Versions/3.11/bin/python3';
const audit=(mode,...args)=>JSON.parse(execFileSync(PY,[join(W,'audit.py'),mode,...args.map(String)],{encoding:'utf8',timeout:25000,maxBuffer:2*1024*1024}));
const prior=audit('closed-before');let clock=prior.clock.after;assert.equal(prior.hash,'7361d146dc200e51b58f7b5ed8dd8970603e59c94ec85fde0f271803727f28c6');assert.deepEqual(prior.counts,precondition.counts);
const flag=process.argv[2];assert(flag==='--plan'||flag==='actual-e1');
if(flag==='--plan'){console.log(JSON.stringify({noApp:true,sourcePaths:paths.length,prior,driverSha:sha(driver)},null,2));process.exit(0);}
const out=join(P,flag);assert(!existsSync(out));mkdirSync(out,{mode:0o700});
const isolation={HOME:home,SMARTDD_CLI_HOME:home,TMPDIR:realpathSync(process.env.TMPDIR),XDG_CONFIG_HOME:join(out,'xdg-config'),XDG_DATA_HOME:join(out,'xdg-data'),XDG_CACHE_HOME:join(out,'xdg-cache'),CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',DISABLE_AUTOUPDATER:'1',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1'};
for(const k of ['XDG_CONFIG_HOME','XDG_DATA_HOME','XDG_CACHE_HOME'])mkdirSync(isolation[k],{mode:0o700});
const {openElectron}=await import(pathToFileURL(join(F,'scripts/lib/electron-harness.mjs')).href);
const report={case:'M17-A082 exact integrated historical artifact actual read-only App',prior,sourceManifest:sha(manifest),asar:sha(asar),driver:sha(driver),audits:[],errors:[],startedAt:new Date().toISOString()};
const save=()=>writeFileSync(join(out,'coordinator-result.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});save();
let app,pid,birth,target;
const identity=()=>{const v=JSON.parse(execFileSync(helper,[String(pid)],{encoding:'utf8',timeout:3000,maxBuffer:4096}));assert.equal(v.schema,1);assert.equal(v.state,'running');assert.equal(v.pid,pid);return v.startedAt;};
async function runGuard(){assert(app&&pid===app.processId&&identity()===birth);const t=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(t.targetId,target.targetId);assert.equal(t.url,target.url);assert.equal(await app.evaluate('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))'),true);return true;}
async function auditBusiness(){await runGuard();const v=audit('live',pid,birth,JSON.stringify(clock));clock=v.clock.after;report.audits.push(v);save();assert.equal(v.hash,prior.hash);assert.equal(v.gitHash,prior.gitHash);return {counts:v.counts,hash:v.hash,gitHash:v.gitHash};}
try{
 app=await openElectron({userData:data,executable:exe,cwd:F,inspectMain:true,env:isolation});pid=app.processId;birth=identity();target=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(target.url,'file://'+bundle+'/Contents/Resources/app.asar/out/renderer/index.html');
 const actual=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exe:process.execPath,packaged:E.app.isPackaged,data:E.app.getPath('userData'),home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()}))}})()",{label:'a082-integrated-exact-app-identity',synchronous:true});
 assert.equal(actual.pid,pid);assert.equal(realpathSync(actual.exe),realpathSync(exe));assert(actual.packaged&&actual.data===data&&actual.home===home&&actual.cliHome===home);report.owner={actual,pid,birth,target};save();
 await auditBusiness();report.ui=await runA082IntegratedUi({app,precondition,output:out,runGuard,auditBusiness});assert(report.ui.complete);await auditBusiness();report.actualReadOnlyUI=true;save();
}catch(e){report.errors.push(String(e?.stack??e));save();process.exitCode=1;}
finally{
 if(app){
  const a=app;
  try{const tasks=await a.invoke('agentTasks.list');report.quitTaskStates=tasks.map(t=>({taskId:t.taskId,status:t.status}));assert(!report.quitTaskStates.some(t=>['working','waiting'].includes(t.status)));
   try{await a.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+")throw Error('Own App only');setTimeout(()=>E.app.quit(),50);return true})()",{label:'a082-integrated-owned-normal-quit'});}catch(e){report.quitRequestError=String(e);}
   try{report.normalExit=await a.waitForExit(27000);}catch(e){report.normalExitError=String(e);}
  }catch(e){report.errors.push('quit '+String(e));}
  finally{writeFileSync(join(out,'app.log.txt'),a.logs(),{mode:0o600});report.rendererErrors=a.rendererErrors;await a.close();save();}
 }
 if(pid&&birth&&report.normalExit?.code===0&&report.normalExit?.signal===null){try{report.postclose=audit('closed-after',pid,birth,JSON.stringify(clock));}catch(e){report.errors.push('closed '+String(e));}}
 if(!report.actualReadOnlyUI||!report.postclose||report.normalExit?.code!==0||report.normalExit?.signal!==null||report.rendererErrors?.length||report.errors.length)process.exitCode=1;
 report.finishedAt=new Date().toISOString();save();
}
