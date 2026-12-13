import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {existsSync,readFileSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {createConnection} from 'node:net';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './geometry.mjs';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.match(root,/^\/private\/tmp\/willyou-a002-group-drafts\.[A-Za-z0-9]{8}$/);
assert.equal(root,'/private/tmp/willyou-a002-group-drafts.wXjuTH9L');
const repo=join(root,'source'), evidence=join(root,'evidence');
const [mode,pinnedAsar,verificationArg]=process.argv.slice(2);
assert(['--preflight','--execute'].includes(mode));
const artifact=name=>name;
assert.match(pinnedAsar,/^[a-f0-9]{64}$/);
const verificationPath=realpathSync(verificationArg);
assert.equal(verificationPath,'/private/tmp/M17-A004-task-adoption.7iHzsVnK/package-verification.json');
assert(verificationPath.startsWith('/private/tmp/'));
const verified=JSON.parse(readFileSync(verificationPath));
assert.equal(verified.appPath,join(dirname(verificationPath),'package/mac-arm64/WillYou.app'));
assert.match(verified.mainSha256,/^[a-f0-9]{64}$/);
const exe=realpathSync(join(verified.appPath,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(verified.appPath,'Contents/Resources/app.asar'));
const helper=realpathSync(join(verified.appPath,'Contents/Resources/native/willyou-process-identity'));
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const executableSha256=sha(exe);
assert(exe.startsWith('/private/tmp/'));
assert.equal(verified.asarSha256,pinnedAsar);
assert.equal(sha(asar),verified.asarSha256);
const packageArchive=createRequire(import.meta.url)(join(repo,'node_modules/.pnpm/@electron+asar@3.4.1/node_modules/@electron/asar'));
assert.equal(createHash('sha256').update(packageArchive.extractFile(asar,'out/main/index.js')).digest('hex'),verified.mainSha256);
assert.equal(sha(helper),verified.native['native/willyou-process-identity']);
const {openElectron,pause}=await import(pathToFileURL(join(repo,'scripts/lib/electron-harness.mjs')).href);
const trusted=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const home=join(root,'home'), cli=join(root,'cli'), userData=join(root,'userData'), tmp=join(root,'tmp');
for(const path of [home,cli,userData,tmp])assert.equal(realpathSync(path),path);
assert.equal(process.env.HOME,home);
assert.equal(process.env.TMPDIR,tmp);
assert.equal(process.env.WY_A004_RUN,'isolated-only');
assert(Object.keys(process.env).every(k=>['PATH','HOME','TMPDIR','LANG','LC_ALL','__CF_USER_TEXT_ENCODING','WY_A004_RUN'].includes(k)));
const verificationSha256=sha(verificationPath);
const seed=JSON.parse(readFileSync(join(evidence,'seed.json')));
const {projectId,teamId,groupId}=seed;
assert.equal(seed.root,root);assert.equal(realpathSync(seed.project),join(root,'project'));
const database=join(userData,'smartdd.db');
const identity=path=>{const s=statSync(path);return {device:s.dev,inode:s.ino};};
const saveJSON=(name,payload)=>writeFileSync(join(evidence,artifact(name)+'.json'),JSON.stringify(payload,null,2)+'\n',{mode:0o600});
const guardedEnv={
 WY_A004_EXECUTABLE:exe,HOME:home,CFFIXED_USER_HOME:home,USERPROFILE:cli,SMARTDD_CLI_HOME:cli,SMARTDD_USER_DATA:userData,TMPDIR:tmp,
 XDG_CONFIG_HOME:join(cli,'config'),XDG_DATA_HOME:join(cli,'data'),XDG_CACHE_HOME:join(cli,'cache'),
 CODEX_HOME:join(cli,'.codex'),CLAUDE_CONFIG_DIR:join(cli,'.claude'),ZDOTDIR:cli,DISABLE_AUTOUPDATER:'1',
 GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',
 HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1',
};
const result={case:'M17-A002',coverage:'steps 3–4: genuine group drafts retain unconfirmed requirements and canceled history without WorkRun or Git writes',build:{commit:verified.commit,asarSha256:verified.asarSha256,mainSha256:verified.mainSha256,executableSha256,verificationSha256},
 root,mode:process.argv[2],startedAt:new Date().toISOString(),input:[],shots:[],steps:[],sessions:[]};
const save=()=>saveJSON('result',result);
const step=(name,payload)=>{result.steps.push({name,payload});save();console.log(name);};
const inspect=()=>JSON.parse(execFileSync('/usr/bin/python3',[join(root,'audit.py')],{encoding:'utf8',timeout:8000}));
const preflight=inspect();
assert.equal(seed.dbSha256,sha(database));assert.equal(preflight.works.length,0);
assert.deepEqual(preflight.events,[]);assert.deepEqual(preflight.revisions,[]);
assert(Object.values(preflight.protected).every(n=>n===0));assert.equal(preflight.git.commitCount,1);
const pin={root,build:result.build,database:identity(database),databaseSha256:sha(database),baseline:preflight,startedApp:false};
if(mode==='--preflight'){
 writeFileSync(join(evidence,artifact('verified-exe')+'.txt'),exe+'\n',{mode:0o600});
 saveJSON('preflight',pin);
 console.log(JSON.stringify({root,build:result.build,databaseSha256:sha(database),projectId,teamId,groupId,startedApp:false}));process.exit(0);
}
assert.deepEqual(pin,JSON.parse(readFileSync(join(evidence,artifact('preflight')+'.json'))));
assert(!existsSync(join(evidence,artifact('result')+'.json')),'One run per fresh source');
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
 const file=join(evidence,artifact(name)+'.png');await app.screenshot(file);
 result.shots.push({name,sha256:sha(file)});save();
}
const readOnlyNames=new Set(['agentTasks.list','botWorks.list','botWorks.get','botWorks.launchHistory','botPlans.current']);
async function readOnly(name,...args){assert(readOnlyNames.has(name));await guard();return app.invoke(name,...args);}
async function start(name){
 const wrapper=realpathSync(join(root,'launch.sh'));
 assert.equal(readFileSync(join(evidence,artifact('verified-exe')+'.txt'),'utf8').trim(),exe);
 app=await openElectron({userData,executable:wrapper,cwd:repo,inspectMain:true,env:guardedEnv});
 owner=who(app.processId);assert.equal(owner.state,'running');
 target=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
 dbIdentity=identity(database);
 const launch=await app.mainEvaluate(expression(targetId=>{
  const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
  return {pid:process.pid,exe:process.execPath,home:process.env.HOME,cli:process.env.SMARTDD_CLI_HOME,userData:E.app.getPath('userData'),
   packaged:E.app.isPackaged,url:E.webContents.fromDevToolsTargetId(targetId)?.getURL(),
   switches:process.argv.filter(a=>/^--(?:proxy|host-resolver|remote-debugging|disable-background-networking)/.test(a)),updateDisabled:process.env.DISABLE_AUTOUPDATER,
   displays:E.screen.getAllDisplays().map(d=>d.bounds),windows:E.BaseWindow.getAllWindows().map(w=>({visible:w.isVisible(),bounds:w.getBounds()}))};
 },target),{label:'a002-verified-private-instance',synchronous:true});
 assert.equal(launch.pid,owner.pid);assert.equal(realpathSync(launch.exe),exe);assert.equal(launch.home,home);assert.equal(launch.cli,cli);
 assert.equal(launch.userData,userData);assert.equal(launch.packaged,true);assert.equal(launch.url,trusted);assert.equal(launch.updateDisabled,'1');
 assert(launch.switches.includes('--disable-background-networking'));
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
  },userData),{label:'a002-quit-only-owned-instance',synchronous:true});
  session.exit=await a.waitForExit(25000);
  assert.deepEqual(session.exit,{pid,code:0,signal:null});
 }finally{
  writeFileSync(join(evidence,artifact('instance-'+pid)+'.log'),a.logs(),{mode:0o600});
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
   assert.deepEqual(session.rendererErrors,[]);
   save();
  }
  current=undefined;
 }
}

const group='[data-testid="bot-group"]';
const draft='[data-testid="bot-work-draft"]';
const req='[data-testid="bot-requirement-card"]';
const teamScope={projectId,teamId};
const origin={kind:'group',groupId};
const openScope=w=>({...teamScope,origin,workId:w.id});
const w1={title:'A002 W1 展示队列条目',markdown:'设计并实现只读项目队列状态。保持现有排序，不改项目资源。',acceptance:'待领和已完成两种状态可单独识别。'};
const w2={title:'A002 W2 独立标签草案',markdown:'拟增加一个独立测试标签。用户决定撤回此未确认需求。',acceptance:'列表只显示唯一新标签。'};
async function openGroup(){
 await click({selector:'[data-testid="nav-home"]'});
 await click({selector:'[data-testid="sidebar-project"][data-project-id='+JSON.stringify(projectId)+'] [data-testid="sidebar-project-team"]'});
 await textAt(group+' header h1',seed.teamName);
}
async function fill(selector,text){
 await click({selector});
 const value=()=>obs(s=>document.activeElement?.matches(s)?document.activeElement.value:null,selector);
 assert.equal(await value(),'');
 await input('insertText',{text});
 assert.equal(await value(),text);
 result.input.push({pid:owner.pid,kind:'insertText',selector,size:text.length});
 save();
}
async function checkWork(w,form,state){
 const screen=await until(()=>obs((req,work,expected)=>{
   const card=document.querySelector(req),head=document.querySelector('.wy-bot-detail-head');
   return {work:head?.innerText.includes(work.id.slice(0,12))??false,title:card?.querySelector('h4')?.textContent,
     revision:card?.querySelector('h3')?.textContent,status:card?.querySelector('.wy-bot-status')?.dataset.state,
     digest:card?.innerText.includes(work.requirement.digest.slice(0,14))??false,
     markdown:card?.innerText.includes(expected.markdown)??false,ac:card?.innerText.includes(expected.acceptance)??false,
     editable:!![...card?.querySelectorAll('button')??[]].find(b=>b.textContent==='确认此需求版本')};
 },req,w,form),x=>x.work&&x.status===state&&x.markdown&&x.ac,'actual Work and precise requirement '+form.title);
 assert.deepEqual(screen,{work:true,title:form.title,revision:'需求确认稿 · V1',status:state,digest:true,markdown:true,ac:true,editable:state==='draft'});
 const work=await readOnly('botWorks.get',openScope(w));
 assert.deepEqual(work,{...w,state});
 assert.equal(work.run,null);assert.equal(work.confirmation,null);
 assert.deepEqual(await readOnly('botPlans.current',{...teamScope,workId:w.id}),{candidate:null,sealed:null,latest:null});
 assert.deepEqual(await readOnly('botWorks.launchHistory',openScope(w)),[]);
 return screen;
}
async function create(form){
 const existing=await readOnly('botWorks.list',teamScope);
 await btn('新建 Work',group+' header button');
 await textAt(draft,'发起新 Work');
 assert.equal(await obs(s=>document.querySelector(s)?.value,draft+' label:has(> select) select'),seed.directoryId);
 await fill(draft+' input[placeholder="例如：完善工作流中的任务提醒"]',form.title);
 await fill(draft+' textarea',form.markdown);
 await fill(draft+' input[aria-label="验收条件 1"]',form.acceptance);
 assert.deepEqual(await readOnly('botWorks.list',teamScope),existing);
 await btn('保存需求草稿',draft+' button');
 const work=await until(async()=>(await readOnly('botWorks.list',teamScope)).find(x=>x.requirement.title===form.title),x=>x?.state==='draft','real group draft '+form.title);
 assert.deepEqual(work.origin,origin);assert.equal(work.directoryId,seed.directoryId);
 assert.equal(work.requirement.markdown,form.markdown);assert.equal(work.requirement.number,1);
 assert.deepEqual(work.requirement.acceptanceCriteria,[{id:'AC1',description:form.acceptance}]);
 await checkWork(work,form,'draft');
 return work;
}
async function select(w){
 await click({selector:group+' .wy-bot-work-list button',childSelector:'strong',childText:w.requirement.title});
}
const confirmation='取消此未受理 Work？原需求和历史会保留。';
async function cancelSelected(w){
 await guard();await app.cdp('Page.enable');
 let handled=false,timer,unsubscribe;
 const expectedTarget=target,expectedPid=owner.pid;
 const accepted=new Promise((resolve,reject)=>{
  timer=setTimeout(()=>reject(Error('Expected renderer cancellation confirmation did not open')),8000);
  unsubscribe=app.onCDP('Page.javascriptDialogOpening',async prompt=>{
   if(handled)return;
   handled=true;clearTimeout(timer);
   result.dialog={prompt,expectedTarget,expectedPid,workId:w.id};save();
   try{
    assert.equal(prompt.type,'confirm');assert.equal(prompt.message,confirmation);assert.equal(prompt.url,trusted);
    assert.equal(target,expectedTarget);assert.equal(owner.pid,expectedPid);await guard();
    await app.cdp('Page.handleJavaScriptDialog',{accept:true});
    result.dialog.accepted=true;save();resolve(true);
   }catch(error){result.dialog.error=String(error);save();reject(error);}
  });
 });
 try{await Promise.all([btn('取消工作',req+' button'),accepted]);}
 finally{clearTimeout(timer);unsubscribe?.();}
}
function validateClosed(snapshot,one,two){
 for(const key of ['protected','profiles','providers','git'])assert.deepEqual(snapshot[key],preflight[key]);
 assert.equal(snapshot.works.length,2);assert.equal(snapshot.revisions.length,2);
 for(const [work,state] of [[one,'draft'],[two,'cancelled']]){
   const stored=snapshot.works.find(x=>x.id===work.id);
   assert.deepEqual(stored,{id:work.id,project_id:projectId,team_id:teamId,entry_kind:'group',origin_id:groupId,
    source_task_id:null,directory_id:seed.directoryId,state,current_revision_id:work.requirement.id,confirmation_id:null});
 }
 assert.deepEqual(snapshot.events.map(x=>[x.kind,x.work_id,x.work_run_id,x.authority]),[
   ['draft-created',one.id,null,'local-user'],['draft-created',two.id,null,'local-user'],['draft-cancelled',two.id,null,'local-user'],
 ]);
 assert.equal(snapshot.events.at(-1).causation_id,two.requirement.id);
 assert.deepEqual(JSON.parse(snapshot.events.at(-1).payload_json),{revisionId:two.requirement.id});
}
save();
try{
 await start('create-two-group-drafts-and-cancel-one');
 await openGroup();
 assert.deepEqual(await readOnly('botWorks.list',teamScope),[]);
 const one=await create(w1);
 await screenshot('01-unconfirmed-original-group-W1');
 const two=await create(w2);
 assert.notEqual(one.id,two.id);assert.notEqual(one.requirement.id,two.requirement.id);
 await screenshot('02-unconfirmed-independent-group-W2');
 step('Actual group UI saved two separate drafts before any confirmation',{one,two});
 await cancelSelected(two);
 const cancelled=await checkWork(two,w2,'cancelled');
 assert.deepEqual(await readOnly('botWorks.get',openScope(one)),one);
 assert.deepEqual(await readOnly('agentTasks.list'),[]);
 await screenshot('03-cancelled-W2-retains-original-requirement');
 step('Actual cancel confirmation changed only the independent W2 draft',{cancelled,workId:two.id,oneStillDraft:true});
 await stop();
 const first=inspect();validateClosed(first,one,two);saveJSON('closed-first',first);
 await start('cold-observe-both-group-drafts');
 await openGroup();
 await select(one);
 const stableOne=await checkWork(one,w1,'draft');
 await screenshot('04-cold-original-W1-still-unconfirmed');
 await select(two);
 const stableTwo=await checkWork(two,w2,'cancelled');
 assert.deepEqual(await readOnly('agentTasks.list'),[]);
 await screenshot('05-cold-cancelled-W2-history-same-revision');
 await stop();
 const closed=inspect();validateClosed(closed,one,two);assert.deepEqual(closed,first);
 saveJSON('closed-cold',closed);
 step('Cold UI recovered original W1 draft and canceled W2 history with no new Plan, Task, Run, or Git write',{stableOne,stableTwo,git:closed.git});
 result.status='passed-a002-steps-3-and-4-draft-substeps';
}catch(error){
 result.status='failed-observed-e';result.failure={message:String(error),stack:error.stack};
 if(app&&current)try{await screenshot('failure');}catch(e){result.screenshotError=String(e);}
 throw error;
}finally{
 if(app)try{await stop();}catch(e){result.cleanupError=String(e);process.exitCode=1;}
 result.finishedAt=new Date().toISOString();save();
}
