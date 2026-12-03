import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {mkdirSync,mkdtempSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openElectron,pause} from '/private/tmp/willyou-b11-sidebar-13lniu/harness.mjs';

const repo='/Users/liubu/hx/4.uprxiao/SmartDD-bugfix',base=realpathSync(dirname(fileURLToPath(import.meta.url)));
assert.match(base,/^\/private\/tmp\/willyou-b11-sidebar-[A-Za-z0-9]+$/);
const [exe,expectedHash]=process.argv.slice(2);
const executable=join(repo,'release/mac-arm64/WillYou.app/Contents/MacOS/WillYou');
const sha=v=>createHash('sha256').update(v).digest('hex');
assert.equal(realpathSync(exe),executable);
assert.match(expectedHash,/^[a-f0-9]{64}$/);
const actualHash=sha(readFileSync(join(dirname(executable),'../Resources/app.asar')));
assert.equal(actualHash,expectedHash);
const root=realpathSync(mkdtempSync(join(base,'app-run-'))),home=join(root,'home'),data=join(root,'data'),cwd=join(root,'project');
for(const p of [home,data,cwd,join(home,'.codex'),join(home,'.config')])mkdirSync(p,{recursive:true,mode:0o700});
writeFileSync(join(cwd,'README.md'),'# B11 synthetic isolated sidebar fixture.\n');
for(const k of Object.keys(process.env))if(/(?:API_?KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|AUTH_SOCK)|^(CODEX_|CLAUDE|OPENAI_|ANTHROPIC_)/i.test(k))delete process.env[k];
const env={HOME:home,SMARTDD_CLI_HOME:home,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),TMPDIR:root,XDG_CONFIG_HOME:join(home,'.config'),XDG_DATA_HOME:join(home,'.local/share'),XDG_CACHE_HOME:join(home,'.cache'),npm_config_cache:join(root,'npm-cache'),npm_config_offline:'true',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',DISABLE_TELEMETRY:'1',DISABLE_ERROR_REPORTING:'1',NO_PROXY:'127.0.0.1,localhost',no_proxy:'127.0.0.1,localhost',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',http_proxy:'http://127.0.0.1:1',https_proxy:'http://127.0.0.1:1',all_proxy:'http://127.0.0.1:1',PATH:['/Users/liubu/.local/bin','/opt/homebrew/bin','/usr/local/bin','/usr/bin','/bin','/usr/sbin','/sbin',process.env.PATH].join(':')};
const model='qa-b11-sidebar-fixture',port=3425,endpoint='http://127.0.0.1:'+port;

const report={root,home,data,cwd,executable,asar:actualHash,driverHash:sha(readFileSync(fileURLToPath(import.meta.url))),scope:'真实打包 App，独立 HOME/userData；真实 UI 点击、输入；私有 Codex + 本机合成 Responses 服务；两次正常启动和退出，无日常数据。',checks:[],actions:[],exits:[],rendererErrors:[],screenshots:[],requests:[]};
console.log('B11_EVIDENCE',root,actualHash);
let app,phase,serverError,listening=false,step='startup',complete=false;
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,endpoint).pathname;
  if(req.method==='GET'&&path.endsWith('/models')){
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({data:[{id:model,object:'model',created:1,owned_by:'fixture'}]}));return;
  }
  assert.equal(req.method,'POST');assert.equal(path,'/v1/responses');assert(phase,'unexpected native model request');
  assert(req.headers.authorization==='Bearer magpie-codex'||req.headers['x-api-key']==='magpie-codex','loopback-only fixture authentication');
  const active=phase, chunks=[];let bytes=0;
  for await(const chunk of req){bytes+=chunk.length;assert(bytes<2*1024*1024);chunks.push(chunk);}
  const body=JSON.parse(Buffer.concat(chunks).toString());
  assert.equal(body.model,model);assert(JSON.stringify(body.input).includes(active.prompt));assert(!active.received,'duplicate request');
  active.received=true;report.requests.push({case:active.id,model:body.model,requestBytes:bytes});
  const item={id:'msg_'+randomUUID(),type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text:active.answer,annotations:[]}]};
  const rid='resp_'+item.id;
  res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache','connection':'close'});
  const event=(type,value)=>res.write('event: '+type+'\ndata: '+JSON.stringify({type,...value})+'\n\n');
  event('response.created',{response:{id:rid,object:'response',status:'in_progress',output:[]}});
  event('response.output_item.added',{output_index:0,item:{...item,content:[],status:'in_progress'}});
  await active.gate;
  event('response.output_text.delta',{item_id:item.id,output_index:0,content_index:0,delta:active.answer});
  event('response.output_item.done',{output_index:0,item});
  event('response.completed',{response:{id:rid,object:'response',model,status:'completed',output:[item],usage:{input_tokens:20,output_tokens:5,total_tokens:25}}});
  res.end();
 }catch(e){serverError=String(e?.stack??e);report.transportError=serverError;if(!res.headersSent)res.writeHead(400,{'content-type':'application/json'});res.end(JSON.stringify({error:{message:'Synthetic fixture rejected request'}}));}
});
const q=(fn,...args)=>app.evaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')');
const main=(fn,...args)=>app.mainEvaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')');
function equal(label,actual,expected){assert.deepEqual(actual,expected,label);report.checks.push({label,passed:true,actual});}
async function wait(fn,label,ms=20000){const end=Date.now()+ms;while(Date.now()<end){if(serverError)throw Error(serverError);const val=await fn();if(val)return val;await pause(90);}throw Error('Timed out: '+label);}
async function identity(){
 const id=await main(function(){const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');return {pid:process.pid,exe:process.execPath,home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,data:E.app.getPath('userData'),packaged:E.app.isPackaged};});
 assert.equal(id.pid,app.processId);assert.equal(realpathSync(id.exe),executable);assert.equal(id.home,home);assert.equal(id.cliHome,home);assert.equal(id.data,data);assert.equal(id.packaged,true);return id;
}
async function place(){
 const id=await identity();return main(function(pid,privateData){const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');if(process.pid!==pid||E.app.getPath('userData')!==privateData)throw Error('identity');const wins=E.BaseWindow.getAllWindows().filter(w=>!w.isDestroyed()&&w.isVisible());if(wins.length!==1)throw Error('window identity');const win=wins[0],displays=E.screen.getAllDisplays(),secondary=displays.find(d=>d.id!==E.screen.getPrimaryDisplay().id),box=(secondary??E.screen.getPrimaryDisplay()).workArea,w=Math.min(1440,box.width),h=Math.min(900,box.height);win.setBounds({x:box.x+Math.max(0,Math.floor((box.width-w)/2)),y:box.y+Math.max(0,Math.floor((box.height-h)/2)),width:w,height:h});return{bounds:win.getBounds(),displayId:E.screen.getDisplayMatching(win.getBounds()).id,displays:displays.map(d=>({id:d.id,workArea:d.workArea}))};},id.pid,data);
}
async function visible(s){return q(sel=>[...document.querySelectorAll(sel)].filter(e=>e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0).length,s);}
async function click(selector,label=null){
 await identity();
 const point=await wait(()=>q((s,t)=>{
  const matches=[...document.querySelectorAll(s)].filter(e=>e.getBoundingClientRect().width&&e.getBoundingClientRect().height&&(t===null||e.innerText.trim()===t));
  if(matches.length!==1)return null;const e=matches[0];if(e.disabled||e.matches(':disabled')||e.getAttribute('aria-disabled')==='true')return null;
  e.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
  return e.contains(document.elementFromPoint(x,y))?{x,y}:null;
 },selector,label),'unique uncovered control '+selector+' '+(label??''),15000);
 for(const type of ['mouseMoved','mousePressed','mouseReleased'])await app.cdp('Input.dispatchMouseEvent',{type,...point,...(type==='mouseMoved'?{}:{button:'left',clickCount:1})});
 report.actions.push({type:'click',selector,label,point});
}
async function quit(){
 if(!app)return;const current=app,id=await identity();
 try{await main(function(pid,d){const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');if(process.pid!==pid||E.app.getPath('userData')!==d)throw Error('identity');setTimeout(()=>E.app.quit(),70);return true;},id.pid,data);}
 catch(e){report.quitRequestError=String(e);}
 try{const exit=await current.waitForExit(20000);report.exits.push(exit);assert.equal(exit.code,0);assert(!exit.signal);}
 catch(e){report.cleanupError=String(e);await current.crash().catch(()=>{});throw e;}
 finally{report.rendererErrors.push(...current.rendererErrors);writeFileSync(join(root,'electron-'+report.exits.length+'.txt'),current.logs());app=null;}
}

async function launch(){
 try{app=await openElectron({userData:data,executable,cwd:repo,env,inspectMain:true});}catch(e){report.startup={logs:e.electronStartupLogs,process:e.electronStartupProcess};throw e;}
 report.identities??=[];report.identities.push(await identity());report.window=await place();
 await app.cdp('Emulation.setDeviceMetricsOverride',{width:Math.min(1440,report.window.bounds.width),height:Math.min(900,report.window.bounds.height),deviceScaleFactor:1,mobile:false});
 console.log('App ready');
}
async function shot(name){const file=join(root,name+'.png');await app.screenshot(file);report.screenshots.push(file);}
const projectRow=id=>'[data-testid="sidebar-project"][data-project-id="'+id+'"]';
const toggleSelector=id=>projectRow(id)+' [data-testid="sidebar-project-toggle"]';
const taskSelector=id=>'[data-testid="sidebar-agent-task"][data-task-id="'+id+'"]';
async function projectOpen(id){return q(s=>document.querySelector(s)?.getAttribute('aria-expanded')==='true',toggleSelector(id));}
async function setExpanded(project,expanded){await wait(async()=>await visible(toggleSelector(project.id))===1,'project visible');if(await projectOpen(project.id)!==expanded)await click(toggleSelector(project.id));await wait(async()=>await projectOpen(project.id)===expanded,'project expansion state');}
async function choose(task,project){await setExpanded(project,true);await click(taskSelector(task.taskId));await wait(()=>q(s=>document.querySelector(s)?.getAttribute('aria-current')==='page'&&!!document.querySelector('.agent-composer textarea'),taskSelector(task.taskId)),'active task '+task.title);}
async function taskActivity(id){return q(sel=>{const row=document.querySelector(sel)?.closest('.agent-sidebar-row');const e=row?.querySelector('[data-testid="sidebar-task-activity"]');if(!row)return {missing:true};if(!e)return null;const svg=e.querySelector('svg'),dot=e.querySelector('.sidebar-activity-dot');return {type:e.dataset.activity,label:e.getAttribute('aria-label'),animation:svg?getComputedStyle(svg).animationName:null,dot:dot?getComputedStyle(dot).backgroundColor:null};},taskSelector(id));}
async function projectActivity(id){return q(sel=>{const e=document.querySelector(sel)?.querySelector('[data-testid="sidebar-project-activity"]');if(!e)return null;const svg=e.querySelector('svg'),dot=e.querySelector('.sidebar-activity-dot');return {type:e.dataset.activity,label:e.getAttribute('aria-label'),animation:svg?getComputedStyle(svg).animationName:null,dot:dot?getComputedStyle(dot).backgroundColor:null};},projectRow(id));}
async function expectActivity(getter,activity,label){
 await wait(async()=>{const r=await getter();return activity===null?r===null:r?.type===activity;},label,25000);
 const actual=await getter();
 if(activity==='running')assert.equal(actual.animation,'sidebar-activity-spin');
 if(activity==='unread')assert(actual.dot&&actual.dot!=='rgba(0, 0, 0, 0)');
 report.checks.push({label,passed:true,actual});
}
async function send(task,id){
 const p={id,prompt:'B11 '+id+' '+randomUUID().slice(0,8),answer:'Synthetic finished '+id,received:false};
 p.gate=new Promise(r=>p.release=r);phase=p;
 const input='.agent-composer textarea';await click(input);await app.cdp('Input.insertText',{text:p.prompt});
 equal(id+' actual input',await q(s=>document.querySelector(s)?.value,input),p.prompt);
 const submit='.agent-composer-primary[data-action="send"]';
 await click(submit);await wait(()=>p.received,'native fixture received real model request',30000);
 await expectActivity(()=>taskActivity(task.taskId),'running',id+' task spinner');
 return p;
}
async function finish(task,p){
 p.release();
 const snap=await wait(async()=>{const s=await app.invoke('agentTasks.snapshot',task.taskId);return s.status==='completed'&&s.turns.at(-1)?.status==='completed'?s:null;},'durable completed turn',30000);
 phase=null;return snap.turns.at(-1).turn_id;
}
try {
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>{listening=true;resolve();});});
 report.mockBinding=server.address();assert.equal(report.mockBinding.address,'127.0.0.1');
 await launch();await app.invoke('agents.refreshTools');const registered=await app.invoke('agents.customToolPath','codex','/Users/liubu/.local/bin/codex');assert(registered.tool?.installed);
 const provider=await app.invoke('agents.saveProvider',{name:'B11 QA loopback',preset:'magpie',endpoints:{responses:endpoint+'/v1',anthropic:endpoint+'/'},models:[{id:model,name:model,codex:{reasoningLevels:['low','medium','high'],defaultReasoning:'medium',inputModalities:['text'],supportVerbosity:false}}]});
 const profile=await app.invoke('agents.save',{name:'B11 QA Codex',toolId:registered.tool.id,source:'provider',providerId:provider.id,models:[model],defaultModel:model,isDefault:true});
 const secondCwd=join(root,'project2');mkdirSync(secondCwd,{recursive:true,mode:0o700});
 const projectA=await app.invoke('projects.create',{name:'B11 Project A',aliases:[],description:'synthetic fixture only',rulesPath:null},[{label:'work',path:cwd}]);
 const projectB=await app.invoke('projects.create',{name:'B11 Project B',aliases:[],description:'synthetic fixture only',rulesPath:null},[{label:'work',path:secondCwd}]);
 const create=async(project,path,title)=>({...await app.invoke('agentTasks.create',{projectId:project.id,dirId:project.dirs[0].id,cwd:path,title,profileId:profile.id,model,tier:'ask'}),title});
 const taskA=await create(projectA,cwd,'B11 Task A'),taskB=await create(projectB,secondCwd,'B11 Task B');
 report.fixture={projectA:projectA.id,projectB:projectB.id,taskA:taskA.taskId,taskB:taskB.taskId};
 await app.cdp('Page.reload');await app.waitFor('!!document.querySelector("[data-testid=nav-settings]")',30000,{navigation:true});
 step='native run and collapsed spinner';await choose(taskA,projectA);await setExpanded(projectB,true);
 await expectActivity(()=>taskActivity(taskA.taskId),null,'idle task no marker');
 const first=await send(taskA,'first');await shot('01-task-working');
 await setExpanded(projectA,false);await expectActivity(()=>projectActivity(projectA.id),'running','collapsed project spinner');await shot('02-project-working');
 await choose(taskB,projectB);
 step='completion while viewing another task';const turn1=await finish(taskA,first);report.firstTurn=turn1;
 await expectActivity(()=>projectActivity(projectA.id),'unread','collapsed project completed unread');await shot('03-project-unread');
 await setExpanded(projectA,true);await expectActivity(()=>taskActivity(taskA.taskId),'unread','expanded child unread');await shot('04-task-unread');
 await setExpanded(projectA,false);equal('before quit project A collapsed',await projectOpen(projectA.id),false);equal('before quit project B expanded',await projectOpen(projectB.id),true);
 step='normal quit and restart';await quit();await launch();
 await wait(async()=>await visible(toggleSelector(projectA.id))===1&&await visible(toggleSelector(projectB.id))===1,'restored projects');
 equal('after restart project A still collapsed',await projectOpen(projectA.id),false);
 equal('after restart project B still expanded',await projectOpen(projectB.id),true);
 await expectActivity(()=>projectActivity(projectA.id),'unread','unread survives restart');await shot('05-after-restart');
 step='read first completion';await setExpanded(projectA,true);await expectActivity(()=>taskActivity(taskA.taskId),'unread','task unread before opening');
 await choose(taskA,projectA);await expectActivity(()=>taskActivity(taskA.taskId),null,'opening completed task clears unread');await shot('06-read');
 await setExpanded(projectA,false);await expectActivity(()=>projectActivity(projectA.id),null,'collapsed project no marker after reading');
 step='second turn gets fresh unread status';await choose(taskA,projectA);
 const second=await send(taskA,'second');await choose(taskB,projectB);const turn2=await finish(taskA,second);report.secondTurn=turn2;assert.notEqual(turn1,turn2);
 await expectActivity(()=>taskActivity(taskA.taskId),'unread','new completion unread after prior read');await shot('07-second-unread');
 await choose(taskA,projectA);await expectActivity(()=>taskActivity(taskA.taskId),null,'second completion read clears marker');
 equal('exactly two synthetic model requests',report.requests.length,2);
 equal('renderer errors',app.rendererErrors,[]);complete=true;
}catch(e){report.failure={step,error:String(e?.stack??e)};if(app)try{await shot('99-failure');report.dom=await q(()=>document.body.innerText.slice(-3500));}catch{}}
finally{
 phase?.release?.();
 if(app)try{await quit();}catch(e){report.cleanupError=String(e);}
 if(listening){server.closeAllConnections();await new Promise(r=>server.close(r));}
 report.status=complete&&report.exits.length===2&&report.exits.every(x=>x.code===0)&&!report.cleanupError&&!report.transportError&&!report.rendererErrors.length?'passed':'failed';
 report.finishedAt=new Date().toISOString();writeFileSync(join(root,'result.json'),JSON.stringify(report,null,2));console.log('B11_RESULT',report.status,join(root,'result.json'),report.failure??'');
}
if(report.status!=='passed')process.exitCode=1;
