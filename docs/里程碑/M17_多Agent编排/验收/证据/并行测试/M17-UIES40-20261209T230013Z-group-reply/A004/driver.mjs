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
assert.match(root,/^\/private\/tmp\/willyou-a004-original-reply\.[A-Za-z0-9]{8}$/);
assert.equal(root,'/private/tmp/willyou-a004-original-reply.2EPgh83Y');
const repo=join(root,'source'), evidence=join(root,'evidence');
const [mode,pinnedAsar,verificationArg]=process.argv.slice(2);
assert(['--preflight','--execute'].includes(mode));
const artifact=name=>name;
assert.match(pinnedAsar,/^[a-f0-9]{64}$/);
const verificationPath=realpathSync(verificationArg);
assert.equal(verificationPath,'/private/tmp/M17-A004-original-reply.1bo6lREf/package-verification.json');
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
assert.equal(seed.root,root);assert.equal(seed.data,userData);assert.equal(realpathSync(seed.project),join(root,'project'));
assert.equal(seed.endpoint,'http://127.0.0.1:1');assert.notEqual(seed.source.taskId,seed.control.taskId);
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
const result={case:'M17-A004',coverage:'real Task-origin draft, blocked current Work clarification receipt, preserved original Task and exact cold re-open',build:{commit:verified.commit,asarSha256:verified.asarSha256,mainSha256:verified.mainSha256,executableSha256,verificationSha256},
 root,mode:process.argv[2],startedAt:new Date().toISOString(),input:[],shots:[],steps:[],sessions:[]};
const save=()=>saveJSON('result',result);
const step=(name,payload)=>{result.steps.push({name,payload});save();console.log(name);};
const inspect=()=>JSON.parse(execFileSync('/usr/bin/python3',[join(root,'audit.py')],{encoding:'utf8',timeout:8000}));
const preflight=inspect();
assert.equal(seed.dbSha256,sha(database));assert.equal(preflight.works.length,0);
assert.deepEqual(preflight.groupMessages,[]);assert.deepEqual(preflight.events,[]);
assert.equal(preflight.originalTasks.length,2);assert.equal(preflight.turns.length,2);assert.equal(preflight.items.length,2);
assert(preflight.noCredentials);assert(Object.values(preflight.productionCounts).every(n=>n===0));
const pin={root,build:result.build,database:identity(database),databaseSha256:sha(database),baseline:preflight,startedApp:false};
if(mode==='--preflight'){
 writeFileSync(join(evidence,artifact('verified-exe')+'.txt'),exe+'\n',{mode:0o600});
 saveJSON('preflight',pin);
 console.log(JSON.stringify({root,build:result.build,databaseSha256:sha(database),source:seed.source.taskId,control:seed.control.taskId,startedApp:false}));process.exit(0);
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
const readOnlyNames=new Set(['agentTasks.list','agentTasks.snapshot','botTeams.team','botWorks.list','botWorks.get',
 'botWorks.planningStatus','botWorks.launchHistory','botPlans.current','botNativeProfile.status','botGroup.list','botGroup.receipt']);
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
 },target),{label:'a004-verified-private-instance',synchronous:true});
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
  },userData),{label:'a004-quit-only-owned-instance',synchronous:true});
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

const group='[data-testid="bot-group"]',draft='[data-testid="bot-work-draft"]',requirement='[data-testid="bot-requirement-card"]';
const taskHeader='.agent-task-head';
const planPane=group+' .wy-bot-work-pane';
const fields={body:draft+' textarea',ac:draft+' input[aria-label="验收条件 1"]'};
const body='只整理原 T 已提供的书架工作说明。用户保留原独立输入；本 Work 只新增明确范围，不改项目文件。';
const ac='在工作说明中保留原书架要求，并明确禁止写项目源文件。';
const teamScope={projectId,teamId};
const origin=task=>({kind:'task',taskId:task.taskId});
const scopeFor=w=>({...teamScope,workId:w.id,origin:w.origin});
const teamWorks=()=>readOnly('botWorks.list',teamScope);
const taskWorks=task=>readOnly('botWorks.list',{...teamScope,origin:origin(task)});
const scope=task=>task.taskId;

async function exactTask(task){
 const q=await readOnly('agentTasks.snapshot',scope(task));
 assert.equal(q.taskId,task.taskId);assert.equal(q.projectId,projectId);assert.equal(q.title,task.title);
 assert.equal(q.parentTaskId,null);assert.equal(q.archivedAt,null);assert.equal(q.cwd,seed.project);
 assert(q.workReadOnly!==true);assert.equal(q.run,null);assert.equal(q.queuedTotal,0);
 const item=q.items.find(x=>x.itemId===task.itemId),turn=q.turns.find(x=>x.turn_id===task.turnId);
 assert(item&&turn);
 assert.equal(item.type,'user_message');assert.equal(item.turnId,task.turnId);assert.equal(item.revision,task.revision);
 assert.equal(item.payload.text,task.originalText);assert.equal(turn.status,'completed');assert.equal(turn.started_at,null);assert.equal(turn.run_id,null);
 assert.equal(q.items.filter(x=>x.type==='user_message').length,1);
 return {taskId:q.taskId,projectId:q.projectId,title:q.title,cwd:q.cwd,status:q.status,
   native:q.run,queuedTotal:q.queuedTotal,workReadOnly:q.workReadOnly??false,
   exactStoredItem:{itemId:item.itemId,turnId:item.turnId,text:item.payload.text,revision:item.revision},originalTurnState:turn.status};
}
async function openTask(task,foreign){
 const row='[data-testid="sidebar-agent-task"][data-task-id='+JSON.stringify(task.taskId)+']';
 const collapsed='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(projectId)+'] [data-testid="sidebar-project-toggle"][aria-expanded="false"]';
 if(await obs(s=>!!document.querySelector(s),collapsed))await click({selector:collapsed});
 await click({selector:row});
 const view=await until(()=>obs((t,foreignText)=>{
   const title=document.querySelector('.agent-task-head h1')?.textContent?.trim();
   const message=[...document.querySelectorAll('.agent-task-view .agent-user-message')].map(x=>x.innerText);
   const input=document.querySelector('.agent-task-view form.agent-composer textarea');
   return {title,message,hasOriginal:message.some(x=>x.includes(t.originalText)),foreign:message.some(x=>x.includes(foreignText)),
      composerEditable:!!input&&!input.disabled&&!input.readOnly,teamOwner:!!document.querySelector('.agent-task-head .agent-work-source-btn')};
 },task,foreign.originalText),v=>v.title===task.title&&v.composerEditable&&v.hasOriginal,'exact ordinary original Task and composer '+task.title);
 assert(!view.foreign&&!view.teamOwner);
 assert.deepEqual(view.message,[task.originalText]);
 return {view,facts:await exactTask(task)};
}
async function actualTransfer(){
 await click({selector:taskHeader+' button[title="更多"]'});
 const label=await textAt('[data-testid="agent-to-bot-team"]','交给数字员工团队');
 assert.equal(label.trim(),'交给数字员工团队');
 await click({selector:'[data-testid="agent-to-bot-team"]'});
 await textAt(group+' header h1',seed.teamName);
}
async function sourceForm(task,other){
 const state=await until(()=>obs((selector,t,foreign)=>{
   const p=document.querySelector(selector);
   const dir=[...p?.querySelectorAll('select')??[]].find(x=>x.closest('label')?.querySelector(':scope > span')?.textContent==='项目工作目录');
   return p?{title:p.querySelector('input[placeholder="例如：完善工作流中的任务提醒"]')?.value,
     owner:[...p.querySelectorAll('[role=alert],.wy-bot-notice')].map(x=>x.innerText).find(x=>x.includes('原 Agent 任务')),
     directory:dir?.value,locked:dir?.disabled,body:p.querySelector('textarea')?.value,foreign:p.innerText.includes(foreign.title),
     preserve:p.innerText.includes('确认前不转移运行权')}:null;
 },draft,task,other),x=>x?.title===task.title&&x.preserve&&x.owner?.includes(task.title),'Unsubmitted exact source-bound draft');
 assert.equal(state.directory,seed.directoryId);assert(state.locked);
 assert.equal(state.body,'');assert(!state.foreign);
 return state;
}
async function fill(selector,text){
 await click({selector});
 const content=()=>obs(s=>document.activeElement?.matches(s)?document.activeElement.value:null,selector);
 assert.equal(await content(),'');
 await input('insertText',{text});
 assert.equal(await content(),text);
 result.input.push({pid:owner.pid,kind:'insertText',selector,size:text.length});save();
}
async function workInView(w){
 const visible=await until(()=>obs((s,id,title)=>{
   const card=document.querySelector(s),head=card?.querySelector('h2');
   return {title:head?.textContent,exact:head?.textContent===title&&card.querySelector('.wy-bot-detail-head').innerText.includes(id.slice(0,12)),
      newSourceDraft:!!document.querySelector('[data-testid="bot-work-draft"]')};
 },group+' .wy-bot-work-detail',w.id,w.requirement.title),x=>x.exact&&!x.newSourceDraft,'renders accurate existing Work');
 assert.deepEqual(await readOnly('botWorks.get',scopeFor(w)),w);
 return visible;
}
async function createOriginalDraft(){
 await click({selector:'[data-testid="nav-home"]'});
 const before=await openTask(seed.source,seed.control);
 assert.deepEqual(await teamWorks(),[]);
 await screenshot('01-original-ordinary-t-identity-and-input');
 await actualTransfer();
 const form=await sourceForm(seed.source,seed.control);
 assert.deepEqual(await teamWorks(),[]);
 await screenshot('02-actual-transfer-form-before-saving');
 await fill(fields.body,body);await fill(fields.ac,ac);
 await btn('保存需求草稿',draft+' button');
 const w=await until(async()=>(await taskWorks(seed.source))[0],a=>a?.state==='draft','Actual task-origin draft persisted');
 assert.deepEqual(w.origin,origin(seed.source));assert.equal(w.directoryId,seed.directoryId);
 assert.equal(w.run,null);assert.equal(w.confirmation,null);
 assert.equal(w.requirement.title,seed.source.title);assert.equal(w.requirement.markdown,body);
 assert.equal(w.requirement.number,1);
 assert.deepEqual(w.requirement.acceptanceCriteria,[{id:'AC1',description:ac}]);
 await workInView(w);
 assert.deepEqual(await taskWorks(seed.control),[]);
 assert.deepEqual(await teamWorks(),[w]);
 step('Actual original task enrolled as exactly one manually saved, unconfirmed branch with no Run',{before,form,work:w});
 await screenshot('03-single-exact-source-work-draft');

 return {before,w};
}
const messages='[data-testid="bot-group-messages"]';
const clarification='补充原书架说明：现有章节标题保持原样。此条仅澄清正文，不确认规格或扩展项目权限。';
const groupScope={...teamScope,groupId};
const listFor=w=>readOnly('botGroup.list',{...groupScope,workId:w.id});
const why='原供应商目标 offering 未确认可用：'+seed.target.model;
const roleReason=why+'；实际原生自动压缩保续/ACL/角色及方法证明尚未安装，不能发行原生请求';
async function checkNoExecution(work){
 assert.deepEqual(await readOnly('botWorks.get',scopeFor(work)),work);
 assert.equal(work.state,'draft');assert.equal(work.confirmation,null);assert.equal(work.run,null);
 const profile=await readOnly('botNativeProfile.status',seed.target);
 assert.equal(profile.state,'unavailable');assert.equal(profile.detail,why);assert.equal(profile.requestId,null);assert.equal(profile.proofDigest,null);
 const p=await readOnly('botWorks.planningStatus',scopeFor(work));
 assert.equal(p.state,'blocked');assert.equal(p.taskId,null);assert.equal(p.originalTurn,null);
 assert.equal(p.checks.find(x=>x.key==='role-and-access').detail,roleReason);
 assert.deepEqual(await readOnly('botPlans.current',{...teamScope,workId:work.id}),{candidate:null,sealed:null,latest:null});
 assert.deepEqual(await readOnly('botWorks.launchHistory',scopeFor(work)),[]);
 assert.deepEqual(await teamWorks(),[work]);assert.deepEqual(await taskWorks(seed.control),[]);
}
async function checkVisibleReceipt(){
 const article=await until(()=>obs((sel,text)=>{
  const items=[...document.querySelectorAll(sel+' .wy-bot-real-message')].filter(a=>a.innerText.includes(text));
  if(items.length!==1)return null;
  const el=items[0];
  return {text:el.innerText,state:el.querySelector('.wy-bot-status')?.dataset.state,
    reply:!!el.querySelector('.wy-bot-real-reply'),
    taskLink:[...el.querySelectorAll('button')].some(b=>b.innerText==='查看原负责人会话')};
 },messages,clarification),r=>r?.state==='blocked'&&r.text.includes(roleReason),'one exact blocked original clarification');
 assert(!article.reply&&!article.taskLink);
 return article;
}
async function assertReceipt(w,r){
 assert(r&&r.kind==='reply');assert.equal(r.workId,w.id);assert.equal(r.text,clarification);
 assert.equal(r.recipient.id,seed.lead);assert.equal(r.recipient.revisionId,seed.leadRevision);
 assert.equal(r.state,'blocked');assert.equal(r.turnState,null);assert.equal(r.taskId,null);assert.equal(r.turnId,null);
 assert.equal(r.reply,null);assert.equal(r.initialRevisionId,null);assert.equal(r.detail,roleReason);
 assert.match(r.requestId,/^[0-9a-f-]{36}$/i);
 assert.deepEqual(await readOnly('botGroup.receipt',{...groupScope,requestId:r.requestId}),r);
 assert.deepEqual((await readOnly('botGroup.list',groupScope)).items,[r]);
}
async function submitCurrentReply(w){
 await textAt(messages,'当前 Work 消息');
 assert.deepEqual((await listFor(w)).items,[]);
 await btn('回复当前工作',messages+' button');
 const composer=messages+' textarea[aria-label="给团队发消息"]';
 await until(()=>obs(s=>document.querySelector(s)?.placeholder??null,composer),s=>s==='补充当前工作，范围变化仍须确认','current Work reply mode');
 await fill(composer,clarification);
 await screenshot('04-actual-current-work-input-before-send');
 await btn('发送给团队',messages+' button');
 const article=await checkVisibleReceipt();
 const [receipt]=await until(async()=>(await listFor(w)).items,v=>v.length===1&&v[0].state==='blocked','one persisted blocked original reply');
 await assertReceipt(w,receipt);
 await until(()=>obs(s=>document.querySelector(s)?.value,composer),x=>x==='','actual settled send clears composer');
 await checkNoExecution(w);
 await screenshot('05-persisted-current-work-reply-and-qualification-stop');
 step('Current Work accepted one user message into history with an explicit qualification denial and no M14 turn',{article,receipt});
 return receipt;
}
function validateClosed(snapshot,w,receipt){
 for(const key of ['originalTasks','legacy','turns','items','selections','productionCounts','projectMarker','agentEvents','confirmations']){
   assert.deepEqual(snapshot[key],preflight[key]);
 }
 assert(snapshot.noCredentials);
 assert.equal(snapshot.works.length,1);const actual=snapshot.works[0];
 assert.deepEqual(actual,{id:w.id,project_id:projectId,team_id:teamId,entry_kind:'task',origin_id:seed.source.taskId,
  source_task_id:seed.source.taskId,directory_id:seed.directoryId,state:'draft',current_revision_id:w.requirement.id,confirmation_id:null});
 assert.deepEqual(snapshot.events.map(e=>[e.kind,e.work_id,e.work_run_id,e.authority]),[['draft-created',w.id,null,'local-user']]);
 assert.equal(snapshot.groupMessages.length,1);const [r]=snapshot.groupMessages;
 assert.deepEqual([r.id,r.client_request_id,r.project_id,r.team_id,r.group_id,r.work_id,r.kind,r.recipient_instance_id,r.recipient_revision_id],
  [receipt.id,receipt.requestId,projectId,teamId,groupId,w.id,'reply',seed.lead,seed.leadRevision]);
 assert.equal(r.body,clarification);assert.equal(r.detail,roleReason);assert.equal(r.state,'blocked');
 assert.equal(r.source_task_id,null);assert.equal(r.source_turn_id,null);assert.equal(r.initial_revision_id,null);
}
save();
try{
 await start('original-task-current-work-reply-eligibility-refusal');
 const {before,w}=await createOriginalDraft();
 await checkNoExecution(w);
 const receipt=await submitCurrentReply(w);
 const after=await openTask(seed.source,seed.control);assert.deepEqual(after,before);
 await screenshot('06-original-task-history-after-blocked-current-work-reply');
 await stop();
 const first=inspect();validateClosed(first,w,receipt);saveJSON('closed-first',first);
 await start('exact-cold-original-work-clarification-receipt');
 await click({selector:'[data-testid="nav-home"]'});
 const coldSource=await openTask(seed.source,seed.control);assert.deepEqual(coldSource,before);
 await actualTransfer();await workInView(w);
 const current=await checkVisibleReceipt();await assertReceipt(w,receipt);
 assert.deepEqual((await listFor(w)).items,[receipt]);
 await checkNoExecution(w);
 await screenshot('07-cold-original-task-to-exact-current-work-receipt');
 await btn('全部消息',group+' .wy-bot-work-list button');
 await textAt(messages,'长期群全部消息');
 await checkVisibleReceipt();
 await click({selector:messages+' article button',text:'查看原 Work'});
 await workInView(w);await checkVisibleReceipt();
 await screenshot('08-cold-group-history-returns-to-same-original-work');
 await stop();
 const cold=inspect();validateClosed(cold,w,receipt);assert.deepEqual(cold,first);saveJSON('closed-cold',cold);
 step('Cold app navigated from exact ordinary source and group history to one unchanged Work and original receipt',
   {current,workId:w.id,sourceTaskId:seed.source.taskId,receiptId:receipt.id,requestId:receipt.requestId});
 result.status='passed-original-work-reply-blocked-and-retained';
}catch(error){
 result.status='failed-observed-e';result.failure={message:String(error),stack:error.stack};
 if(app&&current)try{await screenshot('failure');}catch(e){result.screenshotError=String(e);}
 throw error;
}finally{
 if(app)try{await stop();}catch(e){result.cleanupError=String(e);process.exitCode=1;}
 result.finishedAt=new Date().toISOString();save();
}
