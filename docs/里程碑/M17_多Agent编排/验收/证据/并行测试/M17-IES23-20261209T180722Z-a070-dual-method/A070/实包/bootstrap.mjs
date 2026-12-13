import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './geometry.mjs';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.match(root,/^\/private\/tmp\/willyou-a070-ui-methods\.[A-Za-z0-9]{8}$/);
const repo='/Users/hx/hx/hxWork/SmartDD';
const verificationPath='/private/tmp/willyou-a071-diagnostic.MFn52wP1/package-verification.json';
const receipt=JSON.parse(readFileSync(verificationPath));
const executable=realpathSync(join(receipt.appPath,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(receipt.appPath,'Contents/Resources/app.asar'));
const helper=realpathSync(join(receipt.appPath,'Contents/Resources/native/willyou-process-identity'));
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
assert.equal(receipt.asarSha256,'096ec859e0306267f36f440894b476cb37aaeee1ac72f24a335724b6ad833184');
assert.equal(hash(asar),receipt.asarSha256);assert.equal(hash(executable),'97088b1d51b69b144ae6914eaa807436db4e4e0dd24860ff58bbcf2e8053705f');
for(const [key,digest] of Object.entries(receipt.native))assert.equal(hash(join(receipt.appPath,'Contents/Resources',key)),digest);
for(const key of ['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'])assert.equal(receipt.smoke[key],'passed');
assert.equal(hash(helper),receipt.native['native/willyou-process-identity']);
const mode=process.argv[2], attempt=process.argv[3];
assert(['--preflight','--execute'].includes(mode));
assert.match(attempt,/^(bootstrap|configure|reopen)(?:-[1-9][0-9]*)?$/);
const home=join(root,'home'), cli=join(root,'cli'), data=join(root,'userData'), tmp=join(root,'tmp');
for(const d of [home,cli,data,tmp])assert.equal(realpathSync(d),d);
const guardLabels=['verify-owned-a070-ui-methods','quit-owned-a070-ui-methods'];
assert(guardLabels.every(x=>/^[a-z0-9-]{1,64}$/.test(x)));
if(mode==='--preflight'){
 console.log(JSON.stringify({case:'M17-A070',asarSha256:hash(asar),executable,root,mode,started:false,guardLabels}));
 process.exit(0);
}
assert.equal(process.env.HOME,home);assert.equal(process.env.TMPDIR,tmp);
assert.equal(process.env.WY_A070_RUN,'isolated-only');
assert(Object.keys(process.env).every(k=>['PATH','HOME','TMPDIR','TZ','LANG','LC_ALL','__CF_USER_TEXT_ENCODING','WY_A070_RUN'].includes(k)));
const output=join(root,'evidence',attempt);
assert(!existsSync(output));mkdirSync(output,{mode:0o700});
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
const original=hash(join(root,'project','sample.ts'));
const result={case:'M17-A070',attempt,root,fixtureSourceSha256:original,pinnedMethodsSha256:hash(join(root,'evidence/pinned-methods.json')),packageVerificationSha256:hash(verificationPath),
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
const label=(name,tag)=>({selector:'.wy-bot-fields '+tag,label:name});
async function field(spec,value){
 await click(spec);
 const exact=await obs((selector,name)=>{
  const active=document.activeElement;
  return active?.matches(selector)&&(name===undefined||active.closest('label')?.querySelector(':scope > span')?.textContent?.trim()===name)&&['INPUT','TEXTAREA'].includes(active.tagName);
 },spec.selector,spec.label);
 assert.equal(exact,true,JSON.stringify(spec)+' must be the focused field');
 await input('insertText',{text:value});
 result.inputs.push({kind:'text',spec,length:value.length});save();
 const actual=await obs(()=>document.activeElement?.value??null);
 assert.equal(actual,value);
}
async function screenshot(name){
 await guard();const path=join(output,name+'.png');
 await app.screenshot(path);result.shots.push({name,file:path,sha256:hash(path)});save();
}
async function readonly(method,...args){
 assert(['agentTasks.list','botConfig.workTypes','botConfig.templates','botTeams.list','botTeams.team','botWorks.list','botPlans.get','botWorks.planningStatus','projects.list','projects.get','capabilities.managedList'].includes(method));
 await guard();return app.invoke(method,...args);
}
async function launch(){
 app=await openElectron({userData:data,executable:realpathSync(join(root,'launch-no-remote.sh')),cwd:repo,inspectMain:true,env});
 owner=who(app.processId);assert.equal(owner.state,'running');
 target=(await app.cdp('Target.getTargetInfo')).targetInfo;disk=identity(db);await guard();
 const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,executable:process.execPath,home:process.env.HOME,cli:process.env.SMARTDD_CLI_HOME,userData:E.app.getPath('userData'),packaged:E.app.isPackaged,updatesDisabled:process.env.DISABLE_AUTOUPDATER,networkSwitches:process.argv.filter(x=>/^--(?:proxy-server|host-resolver-rules)/.test(x)),port:process.argv.find(x=>x.startsWith('--remote-debugging-port=')),displays:E.screen.getAllDisplays().map(x=>({id:x.id,bounds:x.bounds})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,visible:w.isVisible(),bounds:w.getBounds()}))}})()",{label:guardLabels[0],synchronous:true});
 assert.equal(info.pid,owner.pid);assert.equal(realpathSync(info.executable),executable);assert.equal(info.home,home);assert.equal(info.cli,cli);assert.equal(info.userData,data);assert.equal(info.packaged,true);
 assert.equal(info.updatesDisabled,'1');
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
  rec.request=await current.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+")throw Error('Own isolated A070 App only');setTimeout(()=>E.app.quit(),80);return true})()",{label:guardLabels[1],synchronous:true});
  rec.exit=await current.waitForExit(25000);assert.equal(rec.exit.code,0);assert.equal(rec.exit.signal,null);
 }catch(e){error=e;rec.error=String(e);await current.close();try{rec.fallback=await current.waitForExit(6000);}catch(f){rec.fallbackError=String(f);}}
 finally{
  rec.rendererErrors=current.rendererErrors;writeFileSync(join(output,'instance.log'),current.logs(),{mode:0o600});await current.close();app=undefined;rec.ownerAfter=who(pid);
  rec.fixtureSourceUnchanged=hash(join(root,'project','sample.ts'))===original;
  rec.walClosed=(!existsSync(db+'-wal')||statSync(db+'-wal').size===0);result.cleanup=rec;save();
 }
 assert.equal(rec.ownerAfter.state,'stopped');assert(rec.fixtureSourceUnchanged);assert(rec.walClosed);
 if(error)throw error;
}
try{
 assert(attempt==='bootstrap');
 assert(!existsSync(db),'bootstrap requires fresh private profile');
 await launch();
 await contains('[data-testid="nav-home"]','');
 const registry=await readonly('capabilities.managedList');
 const {entries}=JSON.parse(readFileSync(join(root,'evidence','pinned-methods.json')));
 const facts=Object.values(entries).map(e=>{
  const x=registry.items.find(x=>x.id===e.id);
  assert(x&&x.managed&&x.enabled&&x.present&&x.status==='managed'&&x.sourceScope==='bot-method');
  assert.deepEqual(x.botMethod.files,e.files);assert.equal(x.botMethod.packageDigest,e.packageDigest);
  return {id:x.id,key:x.botMethod.key,name:x.name,version:x.version,digest:x.botMethod.packageDigest,shownAsNativeLoaded:x.loaded};
 });
 step('fresh App installed pinned managed official method packs',facts);
 assert.deepEqual(await readonly('agentTasks.list'),[]);
 assert.deepEqual(result.renderedHttpRequests,[]);
 result.result='bootstrap-complete';
}catch(e){
 result.error=e.stack;
 if(e.electronStartupProcess){result.startupExit=e.electronStartupProcess;writeFileSync(join(output,'startup.log'),e.electronStartupLogs??'',{mode:0o600});}
 process.exitCode=1;
}finally{
 try{await exit();}catch(e){result.cleanupError=e.stack;process.exitCode=1;}
 result.finishedAt=new Date().toISOString();save();
}
