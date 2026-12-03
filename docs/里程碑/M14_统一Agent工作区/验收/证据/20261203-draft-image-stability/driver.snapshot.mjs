import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdirSync,mkdtempSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openElectron,pause} from '/private/tmp/willyou-b10-image-SY0EG7/harness.mjs';

const repo='/Users/liubu/hx/4.uprxiao/SmartDD-bugfix',base=realpathSync(dirname(fileURLToPath(import.meta.url)));
assert.match(base,/^\/private\/tmp\/willyou-b10-image-[A-Za-z0-9]+$/);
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


const model='qa-b10-image-fixture',port=3425,endpoint='http://127.0.0.1:'+port;
const report={root,home,data,cwd,executable,asar:actualHash,driverHash:sha(readFileSync(fileURLToPath(import.meta.url))),scope:'A: actual packaged App, fresh test home/userData, image drag and real CDP typing plus Chromium composition; no system IME claims, no remote model.',checks:[],actions:[],exits:[],rendererErrors:[],screenshots:[],providerRequests:[]};
console.log('B10_EVIDENCE',root,actualHash);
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
function makeImage(){
 const path=join(cwd,'fixture-image.png');
 execFileSync('python3',['-c',`
import pathlib,struct,zlib,binascii,sys,re
root=pathlib.Path(sys.argv[1]).resolve();base=pathlib.Path(sys.argv[2]).resolve()
assert re.fullmatch(r'/private/tmp/willyou-b10-image-[A-Za-z0-9]+',str(base)) and root.parent==base
p=(root/'project'/'fixture-image.png').resolve();assert p.parent==root/'project'
w,h=1280,720
rows=[]
for y in range(h):
 row=bytearray()
 for x in range(w):
  color=((x//80)*17%256,(y//48)*41%256,220 if (x//80+y//48)%2 else 40)
  row.extend(color)
 rows.append(b'\\x00'+bytes(row))
def chunk(kind,data):return struct.pack('>I',len(data))+kind+data+struct.pack('>I',binascii.crc32(kind+data)&0xffffffff)
p.write_bytes(b'\\x89PNG\\r\\n\\x1a\\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(b''.join(rows)))+chunk(b'IEND',b''))
`,root,base],{encoding:'utf8'});
 return path;
}
async function startMonitor(input){
 return q(sel=>{
  const e=document.querySelector(sel);
  const host=e?.closest('.agent-composer')??e?.parentElement?.parentElement;
  if(!host||!e)throw Error('composer host missing');
  const state={active:true,frames:0,changes:[],nodes:new WeakMap(),nextId:0};
  function record(kind){
   const im=host.querySelector('.agent-chips img');
   if(im&&!state.nodes.has(im))state.nodes.set(im,++state.nextId);
   const s={node:im?state.nodes.get(im):null,src:im?.getAttribute('src')??null,complete:!!im?.complete,width:im?.naturalWidth??0};
   const previous=state.changes.at(-1);
   if(!previous||JSON.stringify(s)!==JSON.stringify(previous.state))state.changes.push({kind,at:Math.round(performance.now()),state:s});
  }
  const observer=new MutationObserver(()=>record('mutation'));
  observer.observe(host,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});
  const frame=()=>{if(!state.active)return;state.frames++;record('frame');requestAnimationFrame(frame);};
  state.stop=()=>{state.active=false;record('final');observer.disconnect();return {frames:state.frames,changes:state.changes};};
  window.__b10Monitor=state;requestAnimationFrame(frame);record('initial');return true;
 },input);
}
const stopMonitor=()=>q(()=>window.__b10Monitor.stop());
const imageState=()=>q(()=>{const e=document.querySelector('.agent-chips img');return e?{src:e.getAttribute('src'),complete:e.complete,width:e.naturalWidth,height:e.naturalHeight,rect:{x:e.getBoundingClientRect().x,y:e.getBoundingClientRect().y,width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height}}:null;});
async function waitImage(){return wait(async()=>{const s=await imageState();return s?.complete&&s.width>0?s:null;},'image decoded');}
async function crop(name){
 const s=await waitImage(),r=s.rect;
 const clip={x:Math.round(r.x+6),y:Math.round(r.y+6),width:Math.round(r.width-12),height:Math.round(r.height-12),scale:1};
 assert(clip.x>=0&&clip.y>=0&&clip.width>0&&clip.height>0);
 const result=await app.cdp('Page.captureScreenshot',{format:'png',clip,fromSurface:true,captureBeyondViewport:false});
 const raw=Buffer.from(result.data,'base64');writeFileSync(join(root,name+'.png'),raw);return sha(raw);
}
async function drop(input,file){
 await identity();
 const point=await q(sel=>{const e=document.querySelector(sel),r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return e.contains(document.elementFromPoint(x,y))?{x,y}:null;},input);
 assert(point,'input is obstructed');
 for(const type of ['dragEnter','dragOver','drop'])await app.cdp('Input.dispatchDragEvent',{type,...point,data:{items:[],files:[file],dragOperationsMask:1}});
 report.actions.push({type:'drag-file',input,point});
}
async function typeText(input,text){
 await click(input);
 for(const symbol of [...text]){
  await app.cdp('Input.insertText',{text:symbol});
  await pause(45); // Simulate individual keystrokes at a human-visible cadence.
 }
 report.actions.push({type:'typing',input,length:[...text].length});
 const value=await q(sel=>document.querySelector(sel).value,input);
 assert(value.includes(text),'real typed text missing');
 return value;
}
async function compose(input){
 const sel=await q(s=>document.activeElement===document.querySelector(s),input);assert(sel);
 await app.cdp('Input.imeSetComposition',{text:'duifang',selectionStart:7,selectionEnd:7});
 await pause(150);
 await app.cdp('Input.imeSetComposition',{text:'duifangde',selectionStart:9,selectionEnd:9});
 await pause(150);
 await app.cdp('Input.insertText',{text:'对方的回复'});
 const value=await q(s=>document.querySelector(s).value,input);
 assert(value.includes('对方的回复'),'composition commit did not reach textarea');return value;
}
function assertStable(label,first,after,observed){
 equal(label+' same image URL',after.src,first.src);
 assert(observed.frames>=10,label+' no renderer frames');
 const ready=observed.changes.findIndex(c=>c.state.complete&&c.state.width>0);
 assert(ready>=0,label+' no decoded image sample');
 const stable=observed.changes.slice(ready);
 assert(stable.every(c=>c.state.src===first.src&&c.state.node===stable[0].state.node&&c.state.complete&&c.state.width>0),label+' image changed or blank frame');
 report.checks.push({label:label+' image remains mounted and decoded',passed:true,frames:observed.frames,changes:observed.changes});
}

function compareCrops(first,after,beforeHash,afterHash){
 const result=JSON.parse(execFileSync('python3',['-c',`
from PIL import Image,ImageChops,ImageStat
import pathlib,sys,re,json
root=pathlib.Path(sys.argv[1]).resolve();base=pathlib.Path(sys.argv[2]).resolve()
assert re.fullmatch(r'/private/tmp/willyou-b10-image-[A-Za-z0-9]+',str(base)) and root.parent==base
a=Image.open(root/'task-before.png').convert('RGB');b=Image.open(root/'task-after.png').convert('RGB')
assert a.size==b.size
d=ImageChops.difference(a,b)
mean=ImageStat.Stat(d).mean
coverage=lambda im:sum(1 for x in im.get_flattened_data() if max(x)-min(x)>30)/(im.width*im.height)
print(json.dumps({'size':a.size,'meanAbsRGB':mean,'beforeColorCoverage':coverage(a),'afterColorCoverage':coverage(b)}))
`,root,base],{encoding:'utf8'}));
 assert(result.meanAbsRGB.reduce((a,b)=>a+b,0)/3<=10,'thumbnail content differs beyond raster rounding');
 assert(result.beforeColorCoverage>.85&&result.afterColorCoverage>.85,'blank or faded thumbnail pixels');
 report.checks.push({label:'task thumbnail retains visual content; tolerate subpixel rasterization',passed:true,...result,beforeRect:first.rect,afterRect:after.rect,beforeHash,afterHash});
}
const taskInput='.agent-composer textarea',homeInput='[data-testid="home-input"]';
try{
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>{listening=true;resolve();});});assert.equal(server.address().address,'127.0.0.1');
 const imageFile=makeImage();await launch();
 await app.invoke('agents.refreshTools');const registered=await app.invoke('agents.customToolPath','codex','/Users/liubu/.local/bin/codex');assert(registered.tool?.installed);
 const provider=await app.invoke('agents.saveProvider',{name:'B10 QA loopback',preset:'magpie',endpoints:{responses:endpoint+'/v1',anthropic:endpoint+'/'},models:[{id:model,name:model,codex:{reasoningLevels:['low','medium','high'],defaultReasoning:'medium',inputModalities:['text'],supportVerbosity:false}}]});
 const profile=await app.invoke('agents.save',{name:'B10 QA Codex',toolId:registered.tool.id,source:'provider',providerId:provider.id,models:[model],defaultModel:model,isDefault:true});
 const project=await app.invoke('projects.create',{name:'B10 Image isolated',aliases:[],description:'synthetic fixture only',rulesPath:null},[{label:'work',path:cwd}]);
 const task={...await app.invoke('agentTasks.create',{projectId:project.id,dirId:project.dirs[0].id,cwd,title:'B10 Image Task',profileId:profile.id,model,tier:'ask'}),title:'B10 Image Task'};
 report.fixture={task,projectId:project.id,sha:sha(readFileSync(imageFile))};
 await app.cdp('Page.reload');await app.waitFor('!!document.querySelector("[data-testid=nav-settings]")',30000,{navigation:true});
 step='task drag, text and composition';await chooseTask(task,project);await startMonitor(taskInput);await drop(taskInput,imageFile);
 const first=await waitImage();const beforePixels=await crop('task-before');
 await typeText(taskInput,'不断输入中文和abcdef1234');
 const composed=await compose(taskInput);
 await wait(async()=>{const snap=await app.invoke('agentTasks.snapshot',task.taskId);return snap.draft?.draft?.text===composed&&snap.draft.draft.attachments?.length===1;},'saved draft retains image and text');
 const after=await waitImage(),pixels=await crop('task-after');const obs=await stopMonitor();assertStable('task',first,after,obs);
 compareCrops(first,after,beforePixels,pixels);
 await shot('task-full');
 step='gallery works after typing';await click('.agent-chips .agent-attachment-thumbnail');await wait(()=>q(()=>!!document.querySelector('[role="dialog"][aria-label="图片预览"]')),'image gallery opens');
 await app.cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await wait(()=>q(()=>!document.querySelector('[role="dialog"][aria-label="图片预览"]')),'gallery closes');
 step='new task home image';await click('[data-testid="nav-home"]');await wait(()=>q(s=>!!document.querySelector(s),homeInput),'home input');
 await startMonitor(homeInput);await drop(homeInput,imageFile);const homeFirst=await waitImage();
 await typeText(homeInput,'首页输入abcdef中文');
 const homeAfter=await waitImage();assertStable('home',homeFirst,homeAfter,await stopMonitor());await shot('home-full');
 await click('.agent-chips .agent-chip-remove');await wait(()=>q(()=>!document.querySelector('.agent-chips img')),'home remove');
 step='restore task draft and type';await chooseTask(task,project);await startMonitor(taskInput);const restored=await waitImage();
 const restoredValue=await q(s=>document.querySelector(s).value,taskInput);equal('restored task draft text',restoredValue,composed);
 await typeText(taskInput,'继续打字abc');const restAfter=await waitImage();assertStable('restored draft',restored,restAfter,await stopMonitor());await shot('restored-full');
 await click('.agent-chips .agent-chip-remove');await wait(()=>q(()=>!document.querySelector('.agent-chips img')),'task remove');
 equal('renderer errors',app.rendererErrors,[]);equal('no model POST',(report.providerRequests??[]).filter(v=>v.method==='POST'),[]);complete=true;
}catch(e){report.failure={step,error:String(e?.stack??e)};if(app)try{await shot('99-failure');report.dom=await q(()=>document.body.innerText.slice(-2500));if(await q(()=>!!window.__b10Monitor?.active))report.monitor=await stopMonitor();}catch{}}
finally{
 if(app)try{await quit();}catch(e){report.cleanupError=String(e);}
 if(listening){server.closeAllConnections();await new Promise(r=>server.close(r));}
 report.status=complete&&report.exits.length===1&&report.exits[0].code===0&&!report.cleanupError&&!report.rendererErrors.length?'passed':'failed';
 report.finishedAt=new Date().toISOString();writeFileSync(join(root,'result.json'),JSON.stringify(report,null,2));console.log('B10_RESULT',report.status,join(root,'result.json'),report.failure??'');
}
if(report.status!=='passed')process.exitCode=1;
