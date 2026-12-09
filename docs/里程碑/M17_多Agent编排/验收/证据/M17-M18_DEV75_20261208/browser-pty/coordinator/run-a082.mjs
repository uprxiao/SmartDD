// Coordinator wrapper for the original A082 benign packaged App only.
// The independently reviewed driver performs visible UI actions. No external
// endpoint, model, system keyboard, direct state mutation or other App.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {dirname,join,basename} from 'node:path';
import {pathToFileURL} from 'node:url';
const W=realpathSync(dirname(process.argv[1])),R=dirname(W);
assert.equal(W,'/private/tmp/willyou-bot-development.g3HVpS/DEV75d-A082-root');
const P='/private/tmp/willyou-a082-dev72-KOdWp2',D=join(P,'driver'),E=join(P,'evidence'),data=join(P,'tmp/case-kPPFBY/userData'),home=join(P,'home');
const F=join(R,'DEV72-source'),bundle=join(R,'DEV72-release/mac-arm64/WillYou.app'),exe=join(bundle,'Contents/MacOS/WillYou'),asar=join(bundle,'Contents/Resources/app.asar'),helper=join(bundle,'Contents/Resources/native/willyou-process-identity'),manifest=join(R,'DEV72-source-manifest.json');
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex'),read=p=>JSON.parse(readFileSync(p,'utf8'));
const fixture=read(join(E,'A082-private-app-precondition.json')),seed=read(join(E,'immutable-ready.json'));
assert.equal(process.env.A082_LOCAL_UI_APPROVED,'DEV72-A082-two-native-pages-and-ordinary-shells');
const envNames=new Set(['PATH','HOME','TMPDIR','LANG','TZ','A082_LOCAL_UI_APPROVED','__CF_USER_TEXT_ENCODING']);assert.deepEqual(Object.keys(process.env).filter(k=>!envNames.has(k)),[]);
assert.equal(realpathSync(process.env.HOME),home);assert.equal(readdirSync(home).length,0);
assert(/^\/private\/tmp\/willyou-a082-actual-tmp\.[A-Za-z0-9]+$/.test(realpathSync(process.env.TMPDIR)));assert.equal(readdirSync(process.env.TMPDIR).length,0);
assert.equal(realpathSync(P),P);assert.equal(realpathSync(data),data);assert.equal(sha(join(data,'smartdd.db')),seed.dbSHA256);
assert.equal(sha(asar),'642a2df7fac88623f81e0b5ed2b78de19cbd60e59abe574dc95a322677b03b62');
assert.equal(sha(exe),'e6b041275e5d13a494cc26f16346c5e878174623727467c8f1970a86fdfeda35');
assert.equal(sha(helper),'5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080');
assert.equal(sha(join(bundle,'Contents/Resources/native/willyou-files')),'870f4b99452aefa99a16ada9a5d28fc48b24a5b8b659b33fd7ff8a5270725ba3');
assert.equal(sha(manifest),'590da5e6c82012e182aedde6058bbb8e7111ffeae3b64ae957ecc30f085f0cac');
const source=read(manifest),items=[...source.overlay,...source.approvedAssets];assert.equal(items.length,349);for(const it of items)assert.equal(sha(join(F,it.path)),it.sha256,it.path);
const driverHashes={'a082-contract.mjs':'2fb5b7efce152d88c6fc6dd32ffcc4dfa30113d3fb7de952a0758159787e8084','a082-geometry.mjs':'aa15642ee7ee753f70b28e4d45733b1fd78eca8d3f3465a5a7e639672db70727','a082-ui-actions.mjs':'e5544814a09872290d96cb7c9366f5ac03a8c3a67a2c4727e51b4e44270776e9','a082-static-pages.mjs':'84a640f501e7bc580d686755adbaa818e59b3601ac3533b5c4bfd19317333bfa','pure-preflight.json':'1d731c12f6d156384dad4257b9f533b0fb81d0e570a52786140848d847e22aa0'};
for(const [file,digest] of Object.entries(driverHashes))assert.equal(sha(join(D,file)),digest,file);
const {validatePrecondition}=await import(pathToFileURL(join(D,'a082-contract.mjs')).href);validatePrecondition(fixture);
const PY='/Library/Frameworks/Python.framework/Versions/3.11/bin/python3';
function audit(mode,...args){
 const raw=execFileSync(PY,[join(W,'audit-business.py'),mode,...args.map(String)],{encoding:'utf8',timeout:12000,maxBuffer:2*1024*1024});
 return JSON.parse(raw);
}
const prior=audit('closed-before');let lastClock=prior.launchClockCheck.after;assert.equal(prior.hash,'766bbeed589980da38ba087b282344c70f6d7ae85d33df9b2df81bf44e124ae6');assert.deepEqual(prior.counts,fixture.counts);
const name=process.argv[2];assert(name==='--plan'||name==='actual-e1');
if(name==='--plan'){console.log(JSON.stringify({appStarted:false,listenerStarted:false,driverHashes,protectedTables:prior.protectedTableCount,sourceCount:items.length,precondition:prior},null,2));process.exit(0);}
const out=join(P,name);assert(!existsSync(out));mkdirSync(out,{mode:0o700});
const isolation={HOME:home,SMARTDD_CLI_HOME:home,TMPDIR:realpathSync(process.env.TMPDIR),XDG_CONFIG_HOME:join(out,'xdg-config'),XDG_DATA_HOME:join(out,'xdg-data'),XDG_CACHE_HOME:join(out,'xdg-cache'),CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',DISABLE_AUTOUPDATER:'1',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1'};
for(const k of ['XDG_CONFIG_HOME','XDG_DATA_HOME','XDG_CACHE_HOME'])mkdirSync(isolation[k],{mode:0o700});
const report={case:'M17-A082',mode:'real isolated DEV72 packaged App',driverHashes,sourceManifest:sha(manifest),asar:sha(asar),exe:sha(exe),helper:sha(helper),prior,owner:null,scope:{data,home},processObservations:[],businessAudits:[],errors:[],startedAt:new Date().toISOString()};
const save=()=>writeFileSync(join(out,'coordinator-result.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});save();
const {openElectron,pause}=await import(pathToFileURL(join(F,'scripts/lib/electron-harness.mjs')).href);
const {runA082Ui}=await import(pathToFileURL(join(D,'a082-ui-actions.mjs')).href);
const {startA082StaticPages}=await import(pathToFileURL(join(D,'a082-static-pages.mjs')).href);
let app,staticPages,target,birth,appPid;
function ident(pid){
 assert(Number.isSafeInteger(pid)&&pid>0);
 const v=JSON.parse(execFileSync(helper,[String(pid)],{encoding:'utf8',timeout:3000,maxBuffer:4096}));
 assert.equal(v.schema,1);
 if(v.state!=='running')return v;
 assert.equal(v.pid,pid);assert(/^darwin-proc-v1:[1-9][0-9]*:[0-9]+$/.test(v.startedAt));return v;
}
async function runGuard(){
 assert(app&&target&&birth&&appPid===app.processId);
 const v=ident(appPid);assert.equal(v.state,'running');assert.equal(v.startedAt,birth);
 const info=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(info.targetId,target.targetId);assert.equal(info.url,target.url);
 assert.equal(await app.evaluate('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))'),true);
 return true;
}
async function observePtys(){
 await runGuard();
 const p=spawnSync('/usr/bin/pgrep',['-P',String(appPid)],{encoding:'utf8',timeout:4000,maxBuffer:4096});
 assert(!p.error&&[0,1].includes(p.status)&&!p.stderr.trim(),'Cannot obtain exact own App direct child observation');
 const kids=p.stdout.trim()?p.stdout.trim().split(/\s+/).map(Number):[];assert(kids.every(x=>Number.isSafeInteger(x)&&x>0&&x!==appPid));
 const seen=[];
 for(const pid of kids){
  const ps=spawnSync('/bin/ps',['-p',String(pid),'-o','ppid=,comm='],{encoding:'utf8',timeout:3000,maxBuffer:4096});
  if(ps.status===1&&!ps.stdout.trim()&&!ps.stderr.trim())continue;
  assert(!ps.error&&ps.status===0&&!ps.stderr.trim());
  const match=/^\s*(\d+)\s+([^\r\n]+?)\s*$/.exec(ps.stdout);assert(match&&Number(match[1])===appPid,'Exact direct owned-child parent changed');
  // Only the manual login shell from the actual program; do not inspect unrelated children.
  if(!/^(?:\/bin\/)?-?zsh$/.test(match[2]))continue;
  const id=ident(pid);if(id.state==='stopped')continue;assert.equal(id.state,'running');
  const cwdObs=spawnSync('/usr/sbin/lsof',['-a','-p',String(pid),'-d','cwd','-Fn'],{encoding:'utf8',timeout:4000,maxBuffer:8192});
  if(cwdObs.status===1&&ident(pid).state==='stopped')continue;
  assert(!cwdObs.error&&cwdObs.status===0&&!cwdObs.stderr.trim(),'Original shell cwd cannot be physically observed');
  const cwdEntries=cwdObs.stdout.split('\n').filter(l=>l.startsWith('n')).map(l=>l.slice(1));assert.equal(cwdEntries.length,1);
  const cwd=realpathSync(cwdEntries[0]);
  if(cwd!==fixture.A.root&&cwd!==fixture.B.root)continue;
  const textObs=spawnSync('/usr/sbin/lsof',['-a','-p',String(pid),'-d','txt','-Fn'],{encoding:'utf8',timeout:4000,maxBuffer:64*1024});
  assert(!textObs.error&&textObs.status===0&&!textObs.stderr.trim());
  assert(textObs.stdout.split('\n').some(l=>l.startsWith('n')&&l.slice(1)==='/bin/zsh'),'Actual shell executable not proved');
  const after=ident(pid);if(after.state==='stopped')continue;assert.equal(after.startedAt,id.startedAt);assert.equal(after.state,'running');
  seen.push({pid,parentPid:appPid,identity:id.startedAt+'|/bin/zsh',cwd});
 }
 seen.sort((a,b)=>a.cwd.localeCompare(b.cwd));
 report.processObservations.push({at:new Date().toISOString(),ownedShells:seen});save();return seen;
}
async function auditBusiness(){
 await runGuard();const v=audit('live',appPid,birth,JSON.stringify(lastClock));lastClock=v.launchClockCheck.after;assert.equal(v.hash,prior.hash);assert.deepEqual(v.counts,prior.counts);
 report.businessAudits.push(v);save();return {counts:v.counts,hash:v.hash};
}
async function normalQuit(){
 if(!app)return;
 const a=app;
 try{
  const tasks=await a.invoke('agentTasks.list');report.quitTaskStates=tasks.map(t=>({taskId:t.taskId,status:t.status}));
  assert(!report.quitTaskStates.some(t=>['working','waiting'].includes(t.status)),'Unexpected active Agent; no quit confirmation via unreviewed path');save();
  try{await a.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+")throw Error('Own App only');setTimeout(()=>E.app.quit(),50);return true})()",{label:'a082-owned-normal-quit'});}catch(e){report.quitRequestError=String(e);save();}
  try{report.normalExit=await a.waitForExit(27000);}catch(e){report.normalExitError=String(e);save();}
 }finally{
  writeFileSync(join(out,'app.log.txt'),a.logs(),{mode:0o600});report.rendererErrors=a.rendererErrors;
  await a.close();app=null;save();
 }
}
try{
 const check=spawnSync('/usr/sbin/lsof',['-nP','-iTCP:48682','-sTCP:LISTEN'],{encoding:'utf8',timeout:4000,maxBuffer:8192});
 assert(!check.error&&check.status===1&&!check.stdout.trim()&&!check.stderr.trim(),'A082 private loopback port already occupied or unobservable');
 app=await openElectron({userData:data,executable:exe,cwd:F,inspectMain:true,env:isolation});
 appPid=app.processId;const initial=ident(appPid);assert.equal(initial.state,'running');birth=initial.startedAt;target=(await app.cdp('Target.getTargetInfo')).targetInfo;report.ownerBeforeMainInspection={appPid,birth,target};save();
 const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exe:process.execPath,packaged:E.app.isPackaged,ud:E.app.getPath('userData'),home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()}))}})()",{label:'a082-exact-isolated-app-identity',synchronous:true});
 appPid=app.processId;assert.equal(info.pid,appPid);assert.equal(info.packaged,true);assert.equal(realpathSync(info.exe),realpathSync(exe));assert.equal(info.ud,data);assert.equal(info.home,home);assert.equal(info.cliHome,home);
 const i=ident(appPid);assert.equal(i.state,'running');birth=i.startedAt;target=(await app.cdp('Target.getTargetInfo')).targetInfo;
 assert.equal(target.type,'page');assert.equal(target.url,'file://'+bundle+'/Contents/Resources/app.asar/out/renderer/index.html');
 report.owner={info,appPid,birth,target};save();
 await runGuard();await auditBusiness();assert.deepEqual(await observePtys(),[]);
 staticPages=await startA082StaticPages({output:out,runGuard});
 report.ui=await runA082Ui({app,precondition:fixture,output:out,runGuard,auditBusiness,observePtys,staticPages});
 assert(report.ui.complete);assert.deepEqual(await observePtys(),[]);assert.deepEqual(await auditBusiness(),{counts:prior.counts,hash:prior.hash});
 report.verifiedUi=true;save();
}catch(e){report.errors.push(String(e?.stack??e));save();process.exitCode=1;}
finally{
 // Normal quit of exact owned App; if a driver stops, never replay the original UI key.
 try{await normalQuit();}catch(e){report.errors.push('quit '+String(e?.stack??e));process.exitCode=1;save();}
 if(staticPages){try{await staticPages.close();report.localHttp=staticPages.snapshot();}catch(e){report.errors.push('static close '+String(e));process.exitCode=1;}}
 if(appPid&&birth&&report.normalExit?.code===0&&report.normalExit?.signal===null){
  try{report.postclose=audit('closed-after',appPid,birth,JSON.stringify(lastClock));lastClock=report.postclose.launchClockCheck.after;}catch(e){report.errors.push('postclose '+String(e));process.exitCode=1;}
 }
 if(!report.verifiedUi||!report.postclose||report.normalExit?.code!==0||report.normalExit?.signal!==null||report.rendererErrors?.length)process.exitCode=1;
 report.finishedAt=new Date().toISOString();save();
}
