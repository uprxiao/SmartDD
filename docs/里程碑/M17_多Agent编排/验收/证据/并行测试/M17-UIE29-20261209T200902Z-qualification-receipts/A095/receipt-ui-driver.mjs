import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {existsSync,readFileSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {createConnection} from 'node:net';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './geometry.mjs';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.match(root,/^\/private\/tmp\/willyou-a095-receipt-ui\.[A-Za-z0-9]{8}$/);
const repo=join(root,'source'), evidence=join(root,'evidence');
const verificationPath=join(root,'package-verification.json');
const verified=JSON.parse(readFileSync(verificationPath));
const exe=realpathSync(join(verified.appPath,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(verified.appPath,'Contents/Resources/app.asar'));
const helper=realpathSync(join(verified.appPath,'Contents/Resources/native/willyou-process-identity'));
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const pins=JSON.parse(readFileSync(join(root,'pins.json')));
const executableSha256=pins.executableSha256;
assert.equal(verified.asarSha256,pins.asarSha256);
assert.equal(sha(asar),verified.asarSha256);
assert.equal(sha(exe),executableSha256);
assert.equal(sha(helper),verified.native['native/willyou-process-identity']);
const {openElectron,pause}=await import(pathToFileURL(join(repo,'scripts/lib/electron-harness.mjs')).href);
const trusted=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const home=join(root,'home'), cli=join(root,'cli'), userData=join(root,'userData'), tmp=join(root,'tmp');
for(const path of [home,cli,userData,tmp])assert.equal(realpathSync(path),path);
assert.equal(process.env.HOME,home);
assert.equal(process.env.TMPDIR,tmp);
assert.equal(process.env.WY_A005_RUN,'isolated-only');
assert(Object.keys(process.env).every(k=>['PATH','HOME','TMPDIR','LANG','LC_ALL','__CF_USER_TEXT_ENCODING','WY_A005_RUN'].includes(k)));
const verificationSha256=sha(verificationPath);
const seed=JSON.parse(readFileSync(join(evidence,'seed.json')));
assert.equal(seed.root,root);
assert.equal(seed.version,'2.1.316');assert.equal(seed.endpoint,'http://127.0.0.1:1');
const project=join(root,'project');
assert.equal(realpathSync(project),project);
const projectMarker=sha(join(project,'marker.txt'));
const database=join(userData,'smartdd.db');
const identity=path=>{const s=statSync(path);return {device:s.dev,inode:s.ino};};
const saveJSON=(name,payload)=>writeFileSync(join(evidence,name+'.json'),JSON.stringify(payload,null,2)+'\n',{mode:0o600});
const guardedEnv={
 HOME:home,CFFIXED_USER_HOME:home,USERPROFILE:cli,SMARTDD_CLI_HOME:cli,SMARTDD_USER_DATA:userData,TMPDIR:tmp,
 XDG_CONFIG_HOME:join(cli,'config'),XDG_DATA_HOME:join(cli,'data'),XDG_CACHE_HOME:join(cli,'cache'),
 CODEX_HOME:join(cli,'.codex'),CLAUDE_CONFIG_DIR:join(cli,'.claude'),ZDOTDIR:cli,DISABLE_AUTOUPDATER:'1',
 GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',
 HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1',
};
const result={case:'M17-A095',stepsScope:'Recover only a pending request confirmed absent by the actual host',build:{commit:verified.commit,asarSha256:verified.asarSha256,executableSha256,verificationSha256},
 root,mode:process.argv[2],startedAt:new Date().toISOString(),input:[],shots:[],steps:[],sessions:[]};
const workOnly=['--work-only','--work-preflight'].includes(result.mode);
const resume=workOnly||['--resume','--resume-preflight'].includes(result.mode);
const save=()=>saveJSON(workOnly?'work-result':resume?'resume-result':'result',result);
const step=(name,payload)=>{result.steps.push({name,payload});save();console.log(name,JSON.stringify(payload).slice(0,1400));};
const inspect=()=>JSON.parse(execFileSync('/usr/bin/python3',[join(root,'audit.py')],{encoding:'utf8',timeout:8000}));
let app, owner, target, dbIdentity, current;
const who=pid=>JSON.parse(execFileSync(helper,[String(pid)],{encoding:'utf8',timeout:4000}));
async function guard(){
 assert(app&&owner&&current);
 assert.equal(app.processId,owner.pid);assert.deepEqual(who(owner.pid),owner);
 assert.deepEqual(identity(database),dbIdentity);
 const now=(await app.cdp('Target.getTargetInfo')).targetInfo;
 assert.equal(now.targetId,target);assert.equal(now.type,'page');assert.equal(now.url,trusted);
}
async function obs(fn,...args){await guard();return app.evaluate(expression(fn,...args));}
async function input(name,args){await guard();return app.cdp('Input.'+name,args);}
async function until(read,predicate,why,ms=12000){
 let value;const end=Date.now()+ms;
 while(Date.now()<end){value=await read();if(predicate(value))return value;await pause(85);}
 throw Error(why+' timed out: '+JSON.stringify(value)?.slice(0,1800));
}
async function click(spec){
 const initial=await until(async()=>{
  const p=await obs(locate,spec);
  if(!p.clickable&&p.scroll)await input('dispatchMouseEvent',{type:'mouseWheel',x:p.scroll.x,y:p.scroll.y,deltaX:0,deltaY:p.scroll.delta});
  if(p.hover)await input('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
  return p;
 },p=>p.clickable,'Visible enabled control '+JSON.stringify(spec));
 const stable=await stableHoverPoint({initial,measure:p=>obs(locate,spec,p),move:p=>input('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y})});
 assertFinalStablePoint(stable,await obs(locate,spec,stable.point));
 const {x,y}=stable.point;
 for(const type of ['mousePressed','mouseReleased'])await input('dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
 result.input.push({pid:owner.pid,selector:spec,x,y});save();
}
const btn=(text,selector='button')=>click({selector,text});
async function textAt(selector,part){return until(()=>obs(s=>document.querySelector(s)?.innerText??'',selector),value=>value.includes(part),'Visible '+part);}
async function screenshot(name){
 await guard();
 const file=join(evidence,name+'.png');await app.screenshot(file);
 result.shots.push({name,sha256:sha(file)});save();
}
const readOnlyNames=new Set(['agentTasks.list','botConfig.workTypes','botConfig.templates','botTeams.list','botTeams.team',
 'botWorks.get','botWorks.list','botWorks.planningStatus','botWorks.launchHistory','botPlans.current','botNativeProfile.status','botNativeProfile.receipt','projects.list','projects.get']);
async function readOnly(name,...args){assert(readOnlyNames.has(name));await guard();return app.invoke(name,...args);}
async function start(name){
 const wrapper=realpathSync(join(root,'launch.sh'));
 app=await openElectron({userData,executable:wrapper,cwd:repo,inspectMain:true,env:guardedEnv});
 owner=who(app.processId);assert.equal(owner.state,'running');
 target=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
 dbIdentity=identity(database);
 const launch=await app.mainEvaluate(expression(targetId=>{
  const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
  return {pid:process.pid,exe:process.execPath,home:process.env.HOME,cli:process.env.SMARTDD_CLI_HOME,userData:E.app.getPath('userData'),
   packaged:E.app.isPackaged,url:E.webContents.fromDevToolsTargetId(targetId)?.getURL(),
   switches:process.argv.filter(a=>/^--(?:proxy|host-resolver|remote-debugging)/.test(a)),updateDisabled:process.env.DISABLE_AUTOUPDATER,
   displays:E.screen.getAllDisplays().map(d=>d.bounds),windows:E.BaseWindow.getAllWindows().map(w=>({visible:w.isVisible(),bounds:w.getBounds()}))};
 },target),{label:'a005-verified-private-instance',synchronous:true});
 assert.equal(launch.pid,owner.pid);assert.equal(realpathSync(launch.exe),exe);assert.equal(launch.home,home);assert.equal(launch.cli,cli);
 assert.equal(launch.userData,userData);assert.equal(launch.packaged,true);assert.equal(launch.url,trusted);assert.equal(launch.updateDisabled,'1');
 assert(launch.switches.includes('--proxy-server=http://127.0.0.1:1'));
 assert(launch.switches.includes('--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'));
 assert(launch.switches.includes('--remote-debugging-address=127.0.0.1'));
 const port=Number(launch.switches.find(a=>a.startsWith('--remote-debugging-port='))?.split('=')[1]);
 assert(Number.isSafeInteger(port)&&port>1024);
 assert(launch.windows.some(w=>w.visible&&launch.displays.some(d=>w.bounds.x<d.x+d.width&&d.x<w.bounds.x+w.bounds.width&&w.bounds.y<d.y+d.height&&d.y<w.bounds.y+w.bounds.height)));
 current={name,owner,port,target,dbIdentity,launch,http:[]};result.sessions.push(current);save();
 console.log('ACTUAL',JSON.stringify({name,pid:owner.pid,port,target,root,launch:launch.windows}));
 await guard();await app.cdp('Network.enable');
 app.onCDP('Network.requestWillBeSent',event=>{
  const u=new URL(event.request.url);
  if(u.protocol==='http:'||u.protocol==='https:')current.http.push({origin:u.origin,method:event.request.method});
 });
 await app.waitFor('Boolean(document.querySelector("[data-testid=nav-home]") && window.electronAPI)',12000);
}
const closedPort=port=>new Promise((resolve,reject)=>{
 const s=createConnection({host:'127.0.0.1',port});
 s.setTimeout(2000,()=>{s.destroy();reject(Error('Port close audit timed out'));});
 s.on('connect',()=>{s.destroy();reject(Error('Original debug port still listening'));});
 s.on('error',error=>error.code==='ECONNREFUSED'?resolve(error.code):reject(error));
});
async function stop(){
 if(!app)return;
 const a=app, session=current, pid=a.processId;
 try{
  assert(session);await guard();
  const tasks=await readOnly('agentTasks.list');
  assert.equal(tasks.filter(t=>['working','waiting'].includes(t.status)).length,0,'Never confirm native quit against active task');
  session.quit=await a.mainEvaluate(expression(owned=>{
   const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
   if(E.app.getPath('userData')!==owned)throw Error('Wrong own test instance');
   setTimeout(()=>E.app.quit(),80);return true;
  },userData),{label:'a005-quit-only-owned-instance',synchronous:true});
  session.exit=await a.waitForExit(25000);
  assert.deepEqual(session.exit,{pid,code:0,signal:null});
 }finally{
  writeFileSync(join(evidence,'instance-'+pid+'.log'),a.logs(),{mode:0o600});
  const targetErrors=a.rendererErrors;
  await a.close();
  app=undefined;
  if(session){
   session.rendererErrors=targetErrors;
   session.processAfter=who(pid);
   assert.equal(session.processAfter.state,'stopped');
   session.portAfter=await closedPort(session.port);assert.equal(session.portAfter,'ECONNREFUSED');
   session.noWal=!existsSync(database+'-wal')&&!existsSync(database+'-shm');
   assert(session.noWal);
   assert.deepEqual(session.http,[]);
   save();
  }
  current=undefined;
 }
}


const label=(name,tag)=>({selector:'.wy-bot-fields '+tag,label:name});
const tab=(text,name)=>btn(text,'[role="tablist"][aria-label='+JSON.stringify(name)+'] [role="tab"]');
async function enter(spec,value){
 await click(spec);
 const field=()=>obs((s,label)=>{
   const e=document.activeElement;
   return (e instanceof HTMLInputElement||e instanceof HTMLTextAreaElement)&&e.matches(s)&&
      (!label||e.closest('label')?.querySelector(':scope > span')?.textContent===label)?e.value:null;
 },spec.selector,spec.label);
 assert.equal(await field(),'');
 await input('insertText',{text:value});
 assert.equal(await field(),value);
 result.input.push({pid:owner.pid,kind:'insertText',selector:spec,len:value.length});save();
}
async function key(key,code,virtual,text){
 const params={key,code,windowsVirtualKeyCode:virtual};
 await input('dispatchKeyEvent',{...params,type:text?'keyDown':'rawKeyDown',...(text?{text,unmodifiedText:text}:{})});
 await input('dispatchKeyEvent',{...params,type:'keyUp'});
 result.input.push({pid:owner.pid,kind:'keyboard',key,code});save();
}
async function select(spec,chosen){
 const read=()=>obs((s,label)=>{
  const opts=[...document.querySelectorAll(s)].filter(e=>!label||e.closest('label')?.querySelector(':scope > span')?.textContent===label);
  if(opts.length!==1)return null;
  const val=opts[0];return {value:val.value,index:val.selectedIndex,focused:document.activeElement===val,
   options:[...val.options].map(o=>({value:o.value,text:o.text,disabled:o.disabled}))};
 },spec.selector,spec.label);
 const prev=await until(read,v=>v?.options.some(o=>o.value===chosen.value||o.text===chosen.text),'Select exact custom value');
 const index=prev.options.findIndex(o=>o.value===chosen.value||o.text===chosen.text),targetOption=prev.options[index];
 assert(targetOption&&!targetOption.disabled);
 if(targetOption.value===prev.value)return targetOption;
 for(let n=0;n<64&&!(await read())?.focused;n++)await key('Tab','Tab',9);
 assert((await read()).focused,'Bind selection to the exact live focused control');
 const before=await read();
 let prefix=targetOption.text;
 for(let n=1;n<=targetOption.text.length;n++){
   const p=targetOption.text.slice(0,n);if(before.options.filter(o=>o.text.startsWith(p)).length===1){prefix=p;break;}
 }
 for(const c of Array.from(prefix))await input('dispatchKeyEvent',{type:'char',key:c,text:c});
 await until(read,v=>v?.value===targetOption.value,'committed exact closed select '+targetOption.text,2600);
 result.input.push({pid:owner.pid,kind:'select-type-ahead',target:spec,value:targetOption.value});save();
 await key('Tab','Tab',9);
 return targetOption;
}

const before=inspect();
assert(before.zeroCredentials&&before.templateIds.length===0);
assert(Object.values(before.productionCounts).every(total=>total===0));
const model={kind:'profile',profileId:seed.profileId,model:seed.model,effort:seed.effort};
const pendingKey=`wy-native-profile-probe:${seed.profileId}:${seed.model}:${seed.effort}`;
const requestId=randomUUID();
const probe='[data-testid="bot-native-profile-probe"]';
const pendingText='查询原验证回执';
const expectedText='原供应商目标 offering 未确认可用：'+seed.model;
const matches=(selector,text)=>obs((selector,text)=>Array.from(document.querySelectorAll(selector+' button')).some(button=>button.textContent.trim()===text),selector,text);
try{
 await start('A095 qualification receipt');
 // Arrange only the renderer's original pending identity before mounting the
 // card. The query and resulting update must flow through the real button.
 await guard();
 const frame=(await app.cdp('Page.getFrameTree')).frameTree.frame.id;
 const {storageKey}=await app.cdp('Storage.getStorageKeyForFrame',{frameId:frame});
 assert(storageKey.startsWith('file://'));
 const storageId={storageKey,isLocalStorage:true};
 await app.cdp('DOMStorage.enable');
 await app.cdp('DOMStorage.setDOMStorageItem',{storageId,key:pendingKey,value:requestId});
 const stored=async()=> (await app.cdp('DOMStorage.getDOMStorageItems',{storageId})).entries.find(([k])=>k===pendingKey)?.[1]??null;
 assert.equal(await stored(),requestId);
 await click({selector:'[data-testid="nav-bots"]'});
 const lib='[data-testid="bot-library"]';
 await textAt(lib,'Bots');
 await btn('新建 Bot',lib+' header button');
 await tab('模型与 Skills','Bot 配置');
 await select(label('本机 Agent / Profile','select'),{value:seed.profileId});
 await enter({selector:'[aria-label="目标模型"]'},seed.model);
 await enter({selector:'[aria-label="目标推理档位"]'},seed.effort);
 await textAt(probe,expectedText);
 assert(await matches(probe,pendingText));
 await screenshot('before-explicit-lookup');
 await btn(pendingText,probe+' button');
 assert.equal(await readOnly('botNativeProfile.receipt',{target:model,requestId}),null);
 if(result.mode==='fixed'){
  assert.equal(await until(stored,value=>value===null,'original local key cleared after host lookup'),null);
  assert.equal(await until(()=>matches(probe,pendingText),visible=>!visible,'React reflects the released pending request'),false);
 }
 else await until(()=>obs(selector=>Array.from(document.querySelectorAll(selector+' button')).some(button=>button.textContent.trim()==='查询原验证回执'&&!button.disabled),probe),Boolean,'old receipt remains available after confirmed lookup');
 const persisted=await stored();
 const remainsVisible=await matches(probe,pendingText);
 await screenshot('after-explicit-lookup');
 step('Actual original key lookup completed',{requestId,persistedOriginal: persisted===requestId,queryButtonRemains:remainsVisible,hostReceipt:null});
 assert.equal(persisted,null,'confirmed absent host request must release its original frontend key');
 assert.equal(remainsVisible,false);
 result.passed=true;
}catch(error){
 result.failure={message:error.message,stack:error.stack,startup:error.electronStartupLogs,process:error.electronStartupProcess};
 process.exitCode=1;
}finally{
 try{await stop();assert.deepEqual(inspect(),before);result.closedDatabaseMatches=true;}
 catch(error){result.cleanupError=String(error);process.exitCode=1;}
 result.finishedAt=new Date().toISOString();save();
}
