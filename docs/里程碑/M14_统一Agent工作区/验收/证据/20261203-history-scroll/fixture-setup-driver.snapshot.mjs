import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdirSync,mkdtempSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openElectron,pause} from '/Users/liubu/hx/4.uprxiao/SmartDD-bugfix/scripts/lib/electron-harness.mjs';

const repo='/Users/liubu/hx/4.uprxiao/SmartDD-bugfix',base=realpathSync(dirname(fileURLToPath(import.meta.url)));
assert.match(base,/^\/private\/tmp\/willyou-b09-history-[A-Za-z0-9]+$/);
const [exe,expectedHash]=process.argv.slice(2);
const executable=join(repo,'release/mac-arm64/WillYou.app/Contents/MacOS/WillYou');
const sha=v=>createHash('sha256').update(v).digest('hex');
assert.equal(realpathSync(exe),executable);
assert.match(expectedHash,/^[a-f0-9]{64}$/);
const actualHash=sha(readFileSync(join(dirname(executable),'../Resources/app.asar')));
assert.equal(actualHash,expectedHash);
const root=realpathSync(join(base,'app-run-3zFKB7')),home=join(root,'home'),data=join(root,'data'),cwd=join(root,'project');
for(const p of [home,data,cwd,join(home,'.codex'),join(home,'.config')])mkdirSync(p,{recursive:true,mode:0o700});
assert.equal(root,join(base,'app-run-3zFKB7'));
assert.equal(JSON.parse(readFileSync(join(base,'prior-warmed-root-result.json'),'utf8')).asar,actualHash);
for(const k of Object.keys(process.env))if(/(?:API_?KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|AUTH_SOCK)|^(CODEX_|CLAUDE|OPENAI_|ANTHROPIC_)/i.test(k))delete process.env[k];
const env={HOME:home,SMARTDD_CLI_HOME:home,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),TMPDIR:root,XDG_CONFIG_HOME:join(home,'.config'),XDG_DATA_HOME:join(home,'.local/share'),XDG_CACHE_HOME:join(home,'.cache'),npm_config_cache:join(root,'npm-cache'),npm_config_offline:'true',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',DISABLE_TELEMETRY:'1',DISABLE_ERROR_REPORTING:'1',NO_PROXY:'127.0.0.1,localhost',no_proxy:'127.0.0.1,localhost',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',http_proxy:'http://127.0.0.1:1',https_proxy:'http://127.0.0.1:1',all_proxy:'http://127.0.0.1:1',PATH:['/Users/liubu/.local/bin','/opt/homebrew/bin','/usr/local/bin','/usr/bin','/bin','/usr/sbin','/sbin',process.env.PATH].join(':')};

const report={root,home,data,cwd,executable,asar:actualHash,driverHash:sha(readFileSync(fileURLToPath(import.meta.url))),scope:'真实安装包，独立 HOME/userData；合成数据库夹具，CDP 实际滚轮和任务切换；无真实模型请求。',checks:[],actions:[],exits:[],rendererErrors:[],screenshots:[]};
console.log('B09_EVIDENCE',root,actualHash);
let app,step='startup',complete=false, listening=false;
const endpoint='http://127.0.0.1:3425', model='qa-b09-history-fixture';
const server=createServer((req,res)=>{
 report.providerRequests??=[];report.providerRequests.push({method:req.method,url:req.url});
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
 console.log('launching isolated App', data);
 try{app=await openElectron({userData:data,executable,cwd:repo,env,inspectMain:true});}catch(e){report.startup={logs:e.electronStartupLogs,process:e.electronStartupProcess};throw e;}
 console.log('App CDP ready');
 report.identities??=[];report.identities.push(await identity());console.log('identity verified');report.window=await place();
 await app.cdp('Emulation.setDeviceMetricsOverride',{width:Math.min(1440,report.window.bounds.width),height:Math.min(900,report.window.bounds.height),deviceScaleFactor:1,mobile:false});
 await app.waitFor('!!document.querySelector("[data-testid=nav-settings]")',20000,{navigation:true});
}
function seed(tasks){
 assert(root.startsWith(base+'/app-run-'));assert.equal(realpathSync(data),join(root,'data'));
 const output=execFileSync('python3',['-c',`
import json, pathlib, sqlite3, sys, re
root=pathlib.Path(sys.argv[1]).resolve(); base=pathlib.Path(sys.argv[2]).resolve()
assert re.fullmatch(r'/private/tmp/willyou-b09-history-[A-Za-z0-9]+',str(base))
assert root.parent==base and re.fullmatch(r'app-run-[A-Za-z0-9]+',root.name)
db=(root/'data'/'smartdd.db').resolve(); assert db.parent==root/'data' and db.is_file()
c=sqlite3.connect(str(db));c.execute('pragma foreign_keys=on')
tasks=json.loads(sys.argv[3]); stamp='2026-12-03T00:00:00.000Z'
for t,prefix,total in tasks:
    assert c.execute('select task_id from agent_tasks where task_id=?',(t,)).fetchone()==(t,)
    assert c.execute('select count(*) from agent_items where task_id=?',(t,)).fetchone()==(0,)
    for i in range(1,total+1):
        key=f'b09-{prefix}-{i:04d}'
        payload=json.dumps({'text':f'历史记录 {prefix}-{i:04d}\\n\\n' + ('逐条核对这段合成历史记录，确保前置页面连续追加。'*50)},ensure_ascii=False)
        c.execute("insert into agent_items(item_id,task_id,type,ordinal,revision,native_key,payload_ref,terminal_state,created_at,updated_at) values(?,?,'assistant_message',?,1,?,?,'completed',?,?)",(key,t,i,key,payload,stamp,stamp))
c.commit()
assert c.execute('pragma integrity_check').fetchone()==('ok',) and not list(c.execute('pragma foreign_key_check'))
print(json.dumps([(t,c.execute('select count(*) from agent_items where task_id=?',(t,)).fetchone()[0]) for t,_,_ in tasks]))
c.close()
`,root,base,JSON.stringify(tasks)],{encoding:'utf8'});return JSON.parse(output);
}
const rows=()=>q(()=>[...document.querySelectorAll('.agent-scroll [data-history-row]')].map(row=>row.dataset.historyRow));
const metrics=()=>q(()=>{const el=document.querySelector('.agent-scroll');return{top:el.scrollTop,height:el.scrollHeight,client:el.clientHeight};});
async function wheel(delta){
 await identity();
 const point=await q(()=>{const el=document.querySelector('.agent-scroll');const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+Math.min(200,r.height/2);return el.contains(document.elementFromPoint(x,y))?{x,y}:null;});
 assert(point,'scroll viewport not uncovered');await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',...point,deltaX:0,deltaY:delta});report.actions.push({type:'wheel',delta,point});
}
async function moveTo(top){
 const m=await metrics();if(Math.abs(m.top-top)<=2)return;
 await wheel(top-m.top);
 await wait(async()=>Math.abs((await metrics()).top-top)<8,'scroll gesture reaches '+top,8000);
}
async function prependedPage(index){
 const before=await rows();const m=await metrics();assert(m.top>280,'before gesture must be outside load threshold');
 const delta=-(m.top-175);
 const anchor=await q(d=>{const el=document.querySelector('.agent-scroll'),r=el.getBoundingClientRect();for(const node of el.querySelectorAll('[data-history-row]')){const n=node.getBoundingClientRect();if(n.bottom-d>r.top && n.top-d<r.bottom)return{key:node.dataset.historyRow,expected:n.top-r.top-d};}return null;},delta);
 assert(anchor,'no candidate reading anchor');
 await wheel(delta);
 const after=await wait(async()=>{const items=await rows();return items.length>before.length?items:null;},'older page auto loads');
 const actual=await q(key=>{const el=document.querySelector('.agent-scroll'),node=[...el.querySelectorAll('[data-history-row]')].find(n=>n.dataset.historyRow===key);return node?.getBoundingClientRect().top-el.getBoundingClientRect().top;},anchor.key);
 const drift=actual-anchor.expected;
 assert(Math.abs(drift)<=16,'visible anchor moved '+drift+'px');
 assert.deepEqual(after.slice(-before.length),before,'previously loaded timeline is preserved in order');
 report.checks.push({label:'auto page '+index+' preserves viewport and contiguous history',passed:true,before:before.length,after:after.length,anchor,actual,drift,first:after[0],last:after.at(-1)});
 if(index<=2)await shot('page-'+index);
 return after;
}
try {
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(3425,'127.0.0.1',()=>{listening=true;resolve();});});
 assert.equal(server.address().address,'127.0.0.1');
 await launch();
 console.log('initial fixture setup');await app.invoke('agents.refreshTools');
 const registered=await app.invoke('agents.customToolPath','codex','/Users/liubu/.local/bin/codex');assert(registered.tool?.installed);
 const provider=await app.invoke('agents.saveProvider',{name:'B09 isolated provider',preset:'magpie',endpoints:{responses:endpoint+'/v1',anthropic:endpoint+'/'},models:[{id:model,name:model,codex:{reasoningLevels:['low','medium','high'],defaultReasoning:'medium',inputModalities:['text'],supportVerbosity:false}}]});
 const profile=await app.invoke('agents.save',{name:'B09 QA Codex',toolId:registered.tool.id,source:'provider',providerId:provider.id,models:[model],defaultModel:model,isDefault:true});
 const project=await app.invoke('projects.create',{name:'B09 isolated project',aliases:[],description:'synthetic fixture only',rulesPath:null},[{label:'work',path:cwd}]);
 const create=async title=>({...await app.invoke('agentTasks.create',{projectId:project.id,dirId:project.dirs[0].id,cwd,title,profileId:profile.id,model,tier:'ask'}),title});
 const a=await create('B09 History A'),b=await create('B09 History B');
 step='quit to seed only isolated database';await quit();
 equal('fixture row counts',seed([[a.taskId,'A',420],[b.taskId,'B',5]]),[[a.taskId,420],[b.taskId,5]]);
 step='open real packaged App with fixture';await launch();await chooseTask(a,project);
 const snap=await app.invoke('agentTasks.snapshot',a.taskId);assert(snap.hasOlder);assert(snap.items.length<420);
 const initial=await wait(async()=>{const items=await rows();return items.length===snap.items.length?items:null;},'initial page rows rendered');
 equal('initial latest page only',initial,snap.items.map(i=>i.itemId));
 await wait(async()=>{const m=await metrics();return Math.abs(m.height-m.client-m.top)<4;},'initial view follows tail');
 equal('no manual load button',await q(()=>[...document.querySelectorAll('.agent-scroll button')].filter(b=>b.textContent.includes('加载更早的记录')).length),0);
 await shot('initial');
 step='automatic prepending';let all=initial,pages=0;
 while(all[0]!=='b09-A-0001'){
  assert(pages<12,'unexpected cursor loop');await moveTo(360);all=await prependedPage(++pages);
 }
 equal('all 420 history items reachable in exact order',all,Array.from({length:420},(_,i)=>'b09-A-'+String(i+1).padStart(4,'0')));
 assert(pages>=2);await shot('full-history');
 step='oldest and switch';await moveTo(0);await wheel(-400);await pause(400);
 equal('at the beginning no duplicate or removed messages',await rows(),all);await shot('oldest');
 await chooseTask(b,project);await wait(async()=>(await rows()).length===5,'second task history');
 equal('switch task does not carry old pages',await rows(),Array.from({length:5},(_,i)=>'b09-B-'+String(i+1).padStart(4,'0')));
 await chooseTask(a,project);await wait(async()=>(await rows()).length===initial.length,'return starts from recent snapshot');
 equal('return to task restores correct latest snapshot',await rows(),initial);
 equal('no model POST requests',(report.providerRequests??[]).filter(r=>r.method==='POST'),[]);equal('no renderer errors',app.rendererErrors,[]);complete=true;
}catch(e){report.failure={step,error:String(e?.stack??e)};if(app)try{await shot('99-failure');report.metrics=await metrics();report.rowSample=(await rows()).slice(0,12);}catch{}}
finally{
 if(app)try{await quit();}catch(e){report.cleanupError=String(e);}
 if(listening){server.closeAllConnections();await new Promise(r=>server.close(r));}
 report.status=complete&&report.exits.length===2&&report.exits.every(x=>x.code===0)&&!report.cleanupError&&report.rendererErrors.length===0?'passed':'failed';
 report.finishedAt=new Date().toISOString();writeFileSync(join(root,'result.json'),JSON.stringify(report,null,2));
 console.log('B09_RESULT',report.status,join(root,'result.json'),report.failure??'');
}
if(report.status!=='passed')process.exitCode=1;
