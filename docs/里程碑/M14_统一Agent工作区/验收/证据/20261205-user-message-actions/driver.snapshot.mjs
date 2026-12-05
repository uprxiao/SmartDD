import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdirSync,mkdtempSync,readFileSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openElectron,pause} from '/private/tmp/willyou-b15-message-actions-kxetRN/harness.mjs';

const repo='/Users/liubu/hx/4.uprxiao/SmartDD-bugfix',base=realpathSync(dirname(fileURLToPath(import.meta.url)));
assert.match(base,/^\/private\/tmp\/willyou-b15-message-actions-[A-Za-z0-9]+$/);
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


const model='qa-b15-message-actions',port=3425,endpoint='http://127.0.0.1:'+port;
const report={root,home,data,cwd,executable,asar:actualHash,driverHash:sha(readFileSync(fileURLToPath(import.meta.url))),scope:'A: actual packaged App, fresh test home/userData, real CDP user message hover and edit, isolated clipboard sink fixture; no remote model.',checks:[],actions:[],exits:[],rendererErrors:[],screenshots:[],providerRequests:[]};
console.log('B15_EVIDENCE',root,actualHash);
let app,step='startup',complete=false,listening=false;
const server=createServer((req,res)=>{
 report.providerRequests.push({method:req.method,url:req.url});
 if(req.method==='GET'&&req.url?.endsWith('/models')){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({data:[{id:model,object:'model',created:1,owned_by:'fixture'}]}));return;}
 if(req.method==='GET'&&req.url==='/menu-fixture'){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end('<!doctype html><title>Menu fixture</title><p>Local isolated browser fixture</p>');return;}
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




const original='请帮我确认这条历史消息。\n保留第二行以及空格  ';
const modified='重新整理一下这条消息，确认后再发送。\n第二行编辑内容';
const composer='.agent-composer textarea', bubble='[data-history-row="b15-user"] .agent-user-bubble', actions='[data-history-row="b15-user"] .agent-user-actions', copy=actions+' button[aria-label="复制消息"]', edit=actions+' button[aria-label="编辑消息"]', editor='textarea[aria-label="消息内容"]', modal='[role="dialog"]';
function check(label,actual,expected){const passed=actual===expected;report.checks.push({label,actual,expected,passed});console.log(label,actual,expected,passed);assert.equal(actual,expected,label);}
function seed(task){
 execFileSync('python3',['-c',`
import json,pathlib,sqlite3,sys,re
root=pathlib.Path(sys.argv[1]).resolve(); base=pathlib.Path(sys.argv[2]).resolve()
assert re.fullmatch(r'/private/tmp/willyou-b15-message-actions-[A-Za-z0-9]+',str(base)) and root.parent==base and re.fullmatch(r'app-run-[A-Za-z0-9]+',root.name)
db=(root/'data'/'smartdd.db').resolve();assert db.parent==root/'data' and db.is_file()
task=sys.argv[3]; text=sys.argv[4]; c=sqlite3.connect(str(db));c.execute('pragma foreign_keys=on')
assert c.execute('select count(*) from agent_items where task_id=?',(task,)).fetchone()==(0,)
turn='b15-turn'; now='2026-12-05T02:05:00.000Z'; end='2026-12-05T02:05:05.000Z'
c.execute("insert into agent_turns(turn_id,task_id,client_input_id,input_ref,source_kind,status,accepted_at,started_at,ended_at) values(?,?,?,?,'user','completed',?,?,?)",(turn,task,'b15-input',json.dumps({'text':text}),now,now,end))
for ordinal,(name,typ,data) in enumerate([('b15-user','user_message',{'text':text}),('b15-reply','assistant_message',{'text':'这是已保留的助理回复。**原始历史不变。**'})],1):
 c.execute("insert into agent_items(item_id,task_id,turn_id,type,ordinal,revision,native_key,payload_ref,terminal_state,created_at,updated_at) values(?,?,?,?,?,1,?,?,'completed',?,?)",(name,task,turn,typ,ordinal,name,json.dumps(data,ensure_ascii=False),now,end))
c.commit();assert c.execute('pragma integrity_check').fetchone()==('ok',) and not list(c.execute('pragma foreign_key_check'));c.close()
`,root,base,task.taskId,original],{encoding:'utf8'});
}
async function move(selector){
 await identity();const point=await q(s=>{const e=document.querySelector(s);const r=e?.getBoundingClientRect();if(!r)return null;const x=r.x+r.width*.5,y=r.y+r.height*.5;return e.contains(document.elementFromPoint(x,y))?{x,y}:null;},selector);assert(point,selector+' hover visible');
 await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',...point});report.actions.push({type:'hover',selector,point});
}
async function actionState(){
 return q(s=>{const e=document.querySelector(s);if(!e)return null;const c=getComputedStyle(e),r=e.getBoundingClientRect();return{opacity:c.opacity,events:c.pointerEvents,rect:{x:r.x,y:r.y,width:r.width,height:r.height}};},actions);
}
async function clickAction(selector){
 await identity();await move(bubble);
 const point=await q(s=>{const e=document.querySelector(s),r=e?.getBoundingClientRect();return r?{x:r.x+r.width/2,y:r.y+r.height/2}:null;},selector);assert(point);
 await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',...point});
 const hit=await q((s,p)=>{const e=document.querySelector(s),t=document.elementFromPoint(p.x,p.y);return{inside:!!e?.contains(t),hover:e?.closest('.agent-user-card')?.matches(':hover'),opacity:getComputedStyle(e.parentElement).opacity,target:t?.tagName};},selector,point);
 report.actions.push({type:'hover-action',selector,point,hit});assert(hit.inside,'action is not hit-testable: '+JSON.stringify(hit));
 await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',...point,button:'left',clickCount:1});
 await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button:'left',clickCount:1});
}
async function openEditor(){
 await clickAction(edit);await wait(async()=>await visible(editor)===1,'edit dialog visible');
}
async function replaceInput(selector,value){
 await click(selector);await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:4,commands:['SelectAll']});
 await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65,nativeVirtualKeyCode:0,modifiers:4});
 await wait(()=>q(s=>{const e=document.querySelector(s);return document.activeElement===e&&e.selectionStart===0&&e.selectionEnd===e.value.length;},selector),'all editor text selected');
 await app.cdp('Input.insertText',{text:value});
 await wait(()=>q((s,v)=>document.querySelector(s)?.value===v,selector,value),'edited value entered');
}
async function assertHistory(task){
 const s=await app.invoke('agentTasks.snapshot',task.taskId);
 check('one existing turn remains',s.turns.length,1);
 check('original history remains exact',s.items.find(i=>i.itemId==='b15-user').payload.text,original);
 check('original reply remains',s.items.find(i=>i.itemId==='b15-reply').payload.text,'这是已保留的助理回复。**原始历史不变。**');
}
try {
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>{listening=true;resolve();});});assert.equal(server.address().address,'127.0.0.1');
 const fixtureCli=join(root,'codex');writeFileSync(fixtureCli,'#!/bin/sh\nif [ "$1" = "--version" ]; then printf "%s\\n" "codex-cli 0.173.0"; exit 0; fi\nexit 1\n',{mode:0o700});chmodSync(fixtureCli,0o700);
 report.fixtureCli={path:fixtureCli,scope:'version only; every other invocation exits 1'};
 await launch();await app.invoke('agents.refreshTools');const registered=await app.invoke('agents.customToolPath','codex',fixtureCli);assert(registered.tool?.installed);
 const provider=await app.invoke('agents.saveProvider',{name:'B15 QA loopback',preset:'magpie',endpoints:{responses:endpoint+'/v1',anthropic:endpoint+'/'},models:[{id:model,name:model,codex:{reasoningLevels:['low','medium','high'],defaultReasoning:'medium',inputModalities:['text'],supportVerbosity:false}}]});
 const profile=await app.invoke('agents.save',{name:'B15 QA Codex',toolId:registered.tool.id,source:'provider',providerId:provider.id,models:[model],defaultModel:model,isDefault:true});
 const project=await app.invoke('projects.create',{name:'B15 message actions',aliases:[],description:'synthetic fixture only',rulesPath:null},[{label:'work',path:cwd}]);
 const task={...await app.invoke('agentTasks.create',{projectId:project.id,dirId:project.dirs[0].id,cwd,title:'B15 Message Actions',profileId:profile.id,model,tier:'ask'}),title:'B15 Message Actions'};report.fixture={task,projectId:project.id};
 await quit();step='seed synthetic history';seed(task);await launch();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});report.focusEmulation='isolated browser target, not native OS focus';await chooseTask(task,project);
 await wait(async()=>await visible(bubble)===1,'history bubble');
 step='hover revealed controls';
 await move(composer);const hidden=await actionState();check('actions hidden initially',hidden?.opacity,'0');
 await shot('idle');await move(bubble);await wait(async()=>(await actionState())?.opacity==='1','hover revealed actions');
 const shown=await actionState();check('hover shows actions',shown.opacity,'1');check('no layout shift on hover',JSON.stringify(shown.rect),JSON.stringify(hidden.rect));
 check('timestamp is original creation time',await q(s=>document.querySelector(s+' time')?.dateTime,actions),'2026-12-05T02:05:00.000Z');
 await shot('hover');
 step='copy with isolated sink';await q(()=>{const sink=[];Object.defineProperty(navigator.clipboard,'writeText',{configurable:true,value:async text=>{sink.push(text);}});window.__b15ClipboardSink=sink;});
 await clickAction(copy);await wait(()=>q(()=>window.__b15ClipboardSink.length===1),'actual copy clicked');
 check('copy writes exact untrimmed original text',await q(()=>window.__b15ClipboardSink[0]),original);
 report.clipboardBoundary='test-only writeText sink on isolated renderer; no operating system clipboard modification';
 step='edit and fill draft';await openEditor();
 check('editor prefills original',await q(s=>document.querySelector(s)?.value,editor),original);await shot('editor');
 await replaceInput(editor,modified);await click(modal+' button','填入输入框');
 await wait(async()=>await visible(editor)===0,'editor dismissed');
 check('composer contains modified text',await q(s=>document.querySelector(s)?.value,composer),modified);
 await wait(()=>q(s=>document.activeElement===document.querySelector(s),composer),'composer focus');
 await wait(async()=> (await app.invoke('agentTasks.snapshot',task.taskId)).draft?.draft?.text===modified,'draft persisted');
 await assertHistory(task);await shot('filled');
 step='cancel preserves draft';await openEditor();await replaceInput(editor,'取消的内容');await click(modal+' button','取消');
 await wait(async()=>await visible(editor)===0,'editor canceled');check('cancel preserves composer',await q(s=>document.querySelector(s)?.value,composer),modified);
 step='explicit replace';await openEditor();check('existing draft prompt visible',await q(()=>document.querySelector('[role="dialog"]')?.innerText.includes('已有草稿')),true);
 await replaceInput(editor,'确认替换已有文字');await click(modal+' button','替换输入框');
 await wait(async()=>await visible(editor)===0,'editor closed after replace');
 check('explicit replacement fills new draft',await q(s=>document.querySelector(s)?.value,composer),'确认替换已有文字');
 await assertHistory(task);
 step='dark theme';await app.cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'dark'}]});
 await wait(()=>q(()=>document.documentElement.classList.contains('ydark')),'dark theme');
 await move(bubble);await wait(async()=>(await actionState())?.opacity==='1','dark hover controls');await shot('dark-hover');
 await openEditor();await shot('dark-editor');await click(modal+' button','取消');
 check('renderer errors',app.rendererErrors.length,0);check('no model POST',report.providerRequests.filter(v=>v.method==='POST').length,0);
 complete=report.checks.every(c=>c.passed);
}catch(e){report.failure={step,error:String(e?.stack??e)};if(app)try{await shot('99-failure');report.dom=await q(()=>document.body.innerText.slice(-2000));}catch{}}
finally{
 if(app)try{await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false}).catch(()=>{});await quit();}catch(e){report.cleanupError=String(e);}
 if(listening){server.closeAllConnections();await new Promise(r=>server.close(r));}
 report.status=complete&&report.exits.length===2&&report.exits.every(e=>e.code===0)&&!report.cleanupError&&!report.rendererErrors.length?'passed':'failed';
 report.finishedAt=new Date().toISOString();writeFileSync(join(root,'result.json'),JSON.stringify(report,null,2));console.log('B15_RESULT',report.status,join(root,'result.json'),report.failure??'');
}
if(report.status!=='passed')process.exitCode=1;
