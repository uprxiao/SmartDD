import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdirSync,mkdtempSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openElectron,pause} from '/private/tmp/willyou-b12-weight-Tlxqao/harness.mjs';

const repo='/Users/liubu/hx/4.uprxiao/SmartDD-bugfix',base=realpathSync(dirname(fileURLToPath(import.meta.url)));
assert.match(base,/^\/private\/tmp\/willyou-b12-weight-[A-Za-z0-9]+$/);
const [exe,expectedHash]=process.argv.slice(2);
const executable=join(repo,'release/mac-arm64/WillYou.app/Contents/MacOS/WillYou');
const sha=v=>createHash('sha256').update(v).digest('hex');
assert.equal(realpathSync(exe),executable);
assert.match(expectedHash,/^[a-f0-9]{64}$/);
const actualHash=sha(readFileSync(join(dirname(executable),'../Resources/app.asar')));
assert.equal(actualHash,expectedHash);
const root=realpathSync(mkdtempSync(join(base,'app-run-'))),home=join(root,'home'),data=join(root,'data'),cwd=join(root,'project');
for(const p of [home,data,cwd,join(home,'.codex'),join(home,'.config')])mkdirSync(p,{recursive:true,mode:0o700});
for(const k of Object.keys(process.env))if(/(?:API_?KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|AUTH_SOCK)|^(CODEX_|CLAUDE|OPENAI_|ANTHROPIC_)/i.test(k))delete process.env[k];
const env={HOME:home,SMARTDD_CLI_HOME:home,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),TMPDIR:root,XDG_CONFIG_HOME:join(home,'.config'),XDG_DATA_HOME:join(home,'.local/share'),XDG_CACHE_HOME:join(home,'.cache'),npm_config_cache:join(root,'npm-cache'),npm_config_offline:'true',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',DISABLE_TELEMETRY:'1',DISABLE_ERROR_REPORTING:'1',NO_PROXY:'127.0.0.1,localhost',no_proxy:'127.0.0.1,localhost',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',http_proxy:'http://127.0.0.1:1',https_proxy:'http://127.0.0.1:1',all_proxy:'http://127.0.0.1:1',PATH:['/Users/liubu/.local/bin','/opt/homebrew/bin','/usr/local/bin','/usr/bin','/bin','/usr/sbin','/sbin',process.env.PATH].join(':')};


const model='qa-b12-weight-fixture',port=3425,endpoint='http://127.0.0.1:'+port;
const report={root,home,data,cwd,executable,asar:actualHash,driverHash:sha(readFileSync(fileURLToPath(import.meta.url))),scope:'A: actual packaged App, fresh test home/userData, real CDP text input, computed typography, synthetic persisted assistant paragraph; no remote model.',checks:[],actions:[],exits:[],rendererErrors:[],screenshots:[],providerRequests:[]};
console.log('B12_EVIDENCE',root,actualHash);
let app,step='startup',complete=false,listening=false;
const server=createServer((req,res)=>{
 report.providerRequests.push({method:req.method,url:req.url});
 if(req.method==='GET'&&req.url?.endsWith('/models')){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({data:[{id:model,object:'model',created:1,owned_by:'fixture'}]}));return;}
 res.writeHead(400);res.end('no model turns are permitted in this test');
});
const q=(fn,...args)=>app.evaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')');
const main=(fn,...args)=>app.mainEvaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')');
function equal(label,actual,expected){assert.deepEqual(actual,expected,label);report.checks.push({label,passed:true,actual});}
async function wait(fn,label,ms=20000){const end=Date.now()+ms;while(Date.now()<end){const val=await fn();if(val)return val;await pause(90);}throw Error('Timed out: '+label);}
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
async function chooseTask(task,project){
 const row='[data-testid="sidebar-agent-task"][data-task-id="'+task.taskId+'"]';
 if(await visible(row)!==1){
  const toggle='[data-testid="sidebar-project"][data-project-id="'+project.id+'"] [data-testid="sidebar-project-toggle"]';
  await wait(async()=>await visible(toggle)===1,'project visible');
  if(await q(s=>document.querySelector(s)?.getAttribute('aria-expanded')!=='true',toggle))await click(toggle);
 }
 await click(row);await wait(()=>q(t=>document.querySelector('.agent-task-head h1')?.textContent===t,task.title),'selected task '+task.title);
}
async function quit(){
 if(!app)return;const current=app,id=await identity();
 try{await main(function(pid,d){const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');if(process.pid!==pid||E.app.getPath('userData')!==d)throw Error('identity');setTimeout(()=>E.app.quit(),70);return true;},id.pid,data);}
 catch(e){report.quitRequestError=String(e);}
 try{const exit=await current.waitForExit(20000);report.exits.push(exit);assert.equal(exit.code,0);assert(!exit.signal);}
 catch(e){report.cleanupError=String(e);await current.crash().catch(()=>{});throw e;}
 finally{report.rendererErrors.push(...current.rendererErrors);writeFileSync(join(root,'electron-'+report.exits.length+'.txt'),current.logs());app=null;}
}


async function shot(name){const file=join(root,name+'.png');await app.screenshot(file);report.screenshots.push(file);}
async function launch(){
 try{app=await openElectron({userData:data,executable,cwd:repo,env,inspectMain:true});}catch(e){report.startup={logs:e.electronStartupLogs,process:e.electronStartupProcess};throw e;}
 report.identities??=[];report.identities.push(await identity());report.window=await place();
 await app.cdp('Emulation.setDeviceMetricsOverride',{width:Math.min(1440,report.window.bounds.width),height:Math.min(900,report.window.bounds.height),deviceScaleFactor:1,mobile:false});
 console.log('App ready');
}

const text='那也就是说第 5 章里面提到的那些技术专项都还没进行测试呢吧。帮我确认一下，ABC 123。';
const taskInput='.agent-composer textarea',homeInput='[data-testid="home-input"]';
const plain='.agent-assistant .agent-md p';
function seed(task){
 const output=execFileSync('python3',['-c',`
import json,pathlib,sqlite3,sys,re
root=pathlib.Path(sys.argv[1]).resolve(); base=pathlib.Path(sys.argv[2]).resolve()
assert re.fullmatch(r'/private/tmp/willyou-b12-weight-[A-Za-z0-9]+',str(base))
assert root.parent==base and re.fullmatch(r'app-run-[A-Za-z0-9]+',root.name)
db=(root/'data'/'smartdd.db').resolve();assert db.parent==root/'data' and db.is_file()
task=sys.argv[3]; c=sqlite3.connect(str(db));c.execute('pragma foreign_keys=on')
assert c.execute('select count(*) from agent_items where task_id=?',(task,)).fetchone()==(0,)
now='2026-12-04T00:00:00.000Z'
payload=json.dumps({'text':sys.argv[4]+'\\n\\n**正文加粗对照**'},ensure_ascii=False)
c.execute("insert into agent_items(item_id,task_id,type,ordinal,revision,native_key,payload_ref,terminal_state,created_at,updated_at) values(?,?,'assistant_message',1,1,?,?,'completed',?,?)",('b12-plain',task,'b12-plain',payload,now,now))
c.commit();assert c.execute('pragma integrity_check').fetchone()==('ok',);c.close()
`,root,base,task.taskId,text],{encoding:'utf8'});return output;
}
async function typeInto(selector,value){
 await click(selector);await app.cdp('Input.insertText',{text:value});
 await wait(()=>q((s,v)=>document.querySelector(s)?.value===v,selector,value),'typed text visible');
}
async function styles(selector){
 return q(s=>{const e=document.querySelector(s);if(!e)return null;const st=getComputedStyle(e);
 return {weight:st.fontWeight,size:st.fontSize,family:st.fontFamily,lineHeight:st.lineHeight,style:st.fontStyle,theme:document.documentElement.className};},selector);
}
function check(label,actual,expected){const passed=actual===expected;report.checks.push({label,actual,expected,passed});console.log(label,actual,expected,passed);}
try{
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>{listening=true;resolve();});});assert.equal(server.address().address,'127.0.0.1');
 await launch();await app.invoke('agents.refreshTools');const registered=await app.invoke('agents.customToolPath','codex','/Users/liubu/.local/bin/codex');assert(registered.tool?.installed);
 const provider=await app.invoke('agents.saveProvider',{name:'B12 QA loopback',preset:'magpie',endpoints:{responses:endpoint+'/v1',anthropic:endpoint+'/'},models:[{id:model,name:model,codex:{reasoningLevels:['low','medium','high'],defaultReasoning:'medium',inputModalities:['text'],supportVerbosity:false}}]});
 const profile=await app.invoke('agents.save',{name:'B12 QA Codex',toolId:registered.tool.id,source:'provider',providerId:provider.id,models:[model],defaultModel:model,isDefault:true});
 const project=await app.invoke('projects.create',{name:'B12 isolated typography',aliases:[],description:'synthetic fixture only',rulesPath:null},[{label:'work',path:cwd}]);
 const task={...await app.invoke('agentTasks.create',{projectId:project.id,dirId:project.dirs[0].id,cwd,title:'B12 Composer Weight',profileId:profile.id,model,tier:'ask'}),title:'B12 Composer Weight'};
 report.fixture={task,projectId:project.id};
 step='seed plain assistant fixture';await quit();seed(task);
 step='task text comparison';await launch();await chooseTask(task,project);
 await wait(()=>q(s=>!!document.querySelector(s),plain),'assistant paragraph');
 const body=await styles(plain);const bold=await styles('.agent-assistant .agent-md strong');report.body=body;report.bold=bold;
 check('assistant plain weight',body.weight,'400');check('assistant explicit bold remains',bold.weight,'600');
 await typeInto(taskInput,text);const input=await styles(taskInput);report.input=input;
 check('task draft weight equals assistant',input.weight,body.weight);check('task draft font family equals assistant',input.family,body.family);check('task draft size equals assistant',input.size,body.size);
 await shot('task-typed');
 step='home text comparison';await click('[data-testid="nav-home"]');await wait(()=>q(s=>!!document.querySelector(s),homeInput),'home input');
 await typeInto(homeInput,text);const hs=await styles(homeInput);report.homeStyle=hs;
 check('home draft weight equals assistant',hs.weight,body.weight);check('home draft font family equals assistant',hs.family,body.family);await shot('home-typed');
 step='dark-mode home input';await app.cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'dark'}]});
 await wait(()=>q(()=>document.documentElement.classList.contains('ydark')),'dark theme');
 check('dark home weight equals assistant',(await styles(homeInput)).weight,body.weight);await shot('dark-home');
 step='restored task draft';await chooseTask(task,project);
 await wait(()=>q((s,v)=>document.querySelector(s)?.value===v,taskInput,text),'restored draft');
 check('restored draft weight equals assistant',(await styles(taskInput)).weight,body.weight);
 check('dark restored input font family equals assistant',(await styles(taskInput)).family,(await styles(plain)).family);
 check('dark plain body weight',(await styles(plain)).weight,'400');check('dark bold body weight',(await styles('.agent-assistant .agent-md strong')).weight,'600');await shot('dark-restored');
 await app.cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'light'}]});
 await wait(()=>q(()=>document.documentElement.classList.contains('ylight')),'light theme');
 check('light restored input weight',(await styles(taskInput)).weight,'400');await shot('restored');
 check('renderer errors',app.rendererErrors.length,0);check('no model POST',report.providerRequests.filter(v=>v.method==='POST').length,0);
 complete=report.checks.every(c=>c.passed);
 if(!complete)report.failure={step:'typography assertions',error:'computed style mismatch'};
}catch(e){report.failure={step,error:String(e?.stack??e)};if(app)try{await shot('99-failure');report.dom=await q(()=>document.body.innerText.slice(-2000));}catch{}}
finally{
 if(app)try{await quit();}catch(e){report.cleanupError=String(e);}
 if(listening){server.closeAllConnections();await new Promise(r=>server.close(r));}
 report.status=complete&&report.exits.length===2&&report.exits.every(e=>e.code===0)&&!report.cleanupError&&!report.rendererErrors.length?'passed':'failed';
 report.finishedAt=new Date().toISOString();writeFileSync(join(root,'result.json'),JSON.stringify(report,null,2));console.log('B12_RESULT',report.status,join(root,'result.json'),report.failure??'');
}
if(report.status!=='passed')process.exitCode=1;
