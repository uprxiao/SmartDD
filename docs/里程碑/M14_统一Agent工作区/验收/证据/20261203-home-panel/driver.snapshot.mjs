import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {mkdirSync,mkdtempSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openElectron,pause} from '/Users/liubu/hx/4.uprxiao/SmartDD-bugfix/scripts/lib/electron-harness.mjs';

const repo='/Users/liubu/hx/4.uprxiao/SmartDD-bugfix',base=realpathSync(dirname(fileURLToPath(import.meta.url)));
assert.match(base,/^\/private\/tmp\/willyou-b08-panel-[A-Za-z0-9]+$/);
const [exe,expectedHash]=process.argv.slice(2);
const executable=join(repo,'release/mac-arm64/WillYou.app/Contents/MacOS/WillYou');
const sha=v=>createHash('sha256').update(v).digest('hex');
assert.equal(realpathSync(exe),executable);
assert.match(expectedHash,/^[a-f0-9]{64}$/);
const actualHash=sha(readFileSync(join(dirname(executable),'../Resources/app.asar')));
assert.equal(actualHash,expectedHash);
const root=realpathSync(mkdtempSync(join(base,'app-run-'))),home=join(root,'home'),data=join(root,'data'),cwd=join(root,'project');
for(const p of [home,data,cwd,join(home,'.codex'),join(home,'.config')])mkdirSync(p,{recursive:true,mode:0o700});
writeFileSync(join(cwd,'README.md'),'# B08 synthetic isolated panel fixture.\n');
for(const k of Object.keys(process.env))if(/(?:API_?KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|AUTH_SOCK)|^(CODEX_|CLAUDE|OPENAI_|ANTHROPIC_)/i.test(k))delete process.env[k];
const env={HOME:home,SMARTDD_CLI_HOME:home,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),TMPDIR:root,XDG_CONFIG_HOME:join(home,'.config'),XDG_DATA_HOME:join(home,'.local/share'),XDG_CACHE_HOME:join(home,'.cache'),npm_config_cache:join(root,'npm-cache'),npm_config_offline:'true',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',DISABLE_TELEMETRY:'1',DISABLE_ERROR_REPORTING:'1',NO_PROXY:'127.0.0.1,localhost',no_proxy:'127.0.0.1,localhost',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',http_proxy:'http://127.0.0.1:1',https_proxy:'http://127.0.0.1:1',all_proxy:'http://127.0.0.1:1',PATH:['/Users/liubu/.local/bin','/opt/homebrew/bin','/usr/local/bin','/usr/bin','/bin','/usr/sbin','/sbin',process.env.PATH].join(':')};
const model='qa-b08-panel-fixture',port=3425,endpoint='http://127.0.0.1:'+port;
const report={root,home,data,cwd,executable,asar:actualHash,driverHash:sha(readFileSync(fileURLToPath(import.meta.url))),startedAt:new Date().toISOString(),scope:'A: actual packaged App, background CDP Input, real native Codex with deterministic isolated loopback Responses. RPC only fixture setup and observation; no daily data or remote model.',checks:[],actions:[],requests:[],screenshots:[],status:'running'};
console.log('B08_EVIDENCE',root,actualHash);
let app,phase,serverError,listening=false,step='startup';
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
const panel='[data-testid="agent-workspace-panel"]',files='[data-testid="file-workspace"]',openButton='button[title="打开右侧面板"]',closeButton='button[title="收起右侧面板"]',homeInput='[data-testid="home-input"]';
async function viewPanel(expected,label){
 await wait(async()=>expected?(await visible(panel))===1&&(await visible(files))===1:(await visible(panel))===0&&(await visible(files))===0,label);
 equal(label+': panel visibility',await visible(panel),expected?1:0);
 equal(label+': user toggle exists',await visible(expected?closeButton:openButton),1);
}
async function shot(name){const file=join(root,name+'.png');await app.screenshot(file);report.screenshots.push(file);}
async function chooseTask(task,project){
 const row='[data-testid="sidebar-agent-task"][data-task-id="'+task.taskId+'"]';
 if(await visible(row)!==1){
  const toggle='[data-testid="sidebar-project"][data-project-id="'+project.id+'"] [data-testid="sidebar-project-toggle"]';
  await wait(async()=>await visible(toggle)===1,'project visible');
  if(await q(s=>document.querySelector(s)?.getAttribute('aria-expanded')!=='true',toggle))await click(toggle);
 }
 await click(row);await wait(()=>q(t=>document.querySelector('.agent-task-head h1')?.textContent===t,task.title),'selected task '+task.title);
}
async function homeReady(project){
 await click('[data-testid="nav-home"]');
 await wait(async()=>await visible(homeInput)===1,'home visible');
 if(!(await q(n=>document.querySelector('[data-testid="home-project"]')?.innerText.includes(n),project.name))){
  await click('[data-testid="home-project"]');
  await click('[role="option"]',project.name);
 }
 await wait(()=>q(p=>document.querySelector('[data-testid="home-cwd"]')?.title===p,cwd),'home project directory');
}
async function pressEnter(){
 await identity();
 const sel=await q(s=>document.activeElement===document.querySelector(s),homeInput);
 assert(sel,'home input focus is not the bound control');
 await app.cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:36,text:'\r',unmodifiedText:'\r'});
 await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:36});
 report.actions.push({type:'Enter',selector:homeInput});
}
async function launchFromHome(id,expected,viaEnter){
 step=id;
 const p={id,prompt:'B08_'+id+'_'+randomUUID().slice(0,8),answer:'QA_B08_DONE_'+id,received:false};
 p.gate=new Promise(r=>p.release=r);phase=p;
 await click(homeInput);await app.cdp('Input.insertText',{text:p.prompt});
 equal(id+': actual input',await q(s=>document.querySelector(s)?.value,homeInput),p.prompt);
 await wait(()=>q(()=>!document.querySelector('[data-testid="home-launch"]')?.disabled),'send ready');
 if(viaEnter)await pressEnter();else await click('[data-testid="home-launch"]');
 const task=await wait(async()=>{const rows=await app.invoke('agentTasks.list');return rows.find(t=>t.title===p.prompt);},'one created task');
 await wait(()=>q(t=>document.querySelector('.agent-task-head h1')?.textContent===t,p.prompt),'first send navigated to actual task');
 await wait(()=>p.received,'actual native request reached isolated mock',25000);
 await viewPanel(expected,id+' while native turn working');
 const working=await app.invoke('agentTasks.snapshot',task.taskId);
 assert(working.run?.busy||working.turns.some(t=>t.status==='started'),'real native turn not active');
 report.checks.push({label:id+': real turn active',passed:true});
 await shot(id+'-working');
 p.release();
 await wait(async()=>{const s=await app.invoke('agentTasks.snapshot',task.taskId);return s.turns.some(t=>t.status==='completed')&&await q(text=>document.body.innerText.includes(text),p.answer);},'completed native turn and rendered answer',25000);
 await viewPanel(expected,id+' after completion');await shot(id+'-done');
 const snapshot=await app.invoke('agentTasks.snapshot',task.taskId);
 equal(id+': one first turn',snapshot.turns.length,1);
 phase=null;return {...task,title:p.prompt};
}
async function quit(){
 if(!app)return;const current=app,id=await identity();
 try{await main(function(pid,d){const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');if(process.pid!==pid||E.app.getPath('userData')!==d)throw Error('identity');setTimeout(()=>E.app.quit(),70);return true;},id.pid,data);}
 catch(e){report.quitRequestError=String(e);}
 try{report.exit=await current.waitForExit(20000);assert.equal(report.exit.code,0);assert(!report.exit.signal);}
 catch(e){report.cleanupError=String(e);await current.crash().catch(()=>{});throw e;}
 finally{report.rendererErrors=current.rendererErrors.slice();writeFileSync(join(root,'electron.txt'),current.logs());app=null;}
}
let complete=false;
try{
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>{listening=true;resolve();});});
 report.mockBinding=server.address();assert.equal(report.mockBinding.address,'127.0.0.1');
 app=await openElectron({userData:data,executable,cwd:repo,env,inspectMain:true});
 report.identity=await identity();report.window=await place();
 await app.cdp('Emulation.setDeviceMetricsOverride',{width:Math.min(1440,report.window.bounds.width),height:Math.min(900,report.window.bounds.height),deviceScaleFactor:1,mobile:false});
 await app.invoke('agents.refreshTools');const registered=await app.invoke('agents.customToolPath','codex','/Users/liubu/.local/bin/codex');assert(registered.tool?.installed);report.nativeTool={kind:'codex',version:registered.tool.version};
 const provider=await app.invoke('agents.saveProvider',{name:'B08 QA loopback',preset:'magpie',endpoints:{responses:endpoint+'/v1',anthropic:endpoint+'/'},models:[{id:model,name:model,codex:{reasoningLevels:['low','medium','high'],defaultReasoning:'medium',inputModalities:['text'],supportVerbosity:false}}]});
 const profile=await app.invoke('agents.save',{name:'B08 QA Codex',toolId:registered.tool.id,source:'provider',providerId:provider.id,models:[model],defaultModel:model,isDefault:true});
 const project=await app.invoke('projects.create',{name:'B08 isolated project',aliases:[],description:'synthetic fixture only',rulesPath:null},[{label:'work',path:cwd}]);
 const previous={...await app.invoke('agentTasks.create',{projectId:project.id,dirId:project.dirs[0].id,cwd,title:'B08 previous task',profileId:profile.id,model,tier:'ask'}),title:'B08 previous task'};
 await app.cdp('Page.reload');await app.waitFor('!!document.querySelector("[data-testid=nav-settings]")',20000,{navigation:true});
 step='seed prior visible task';await chooseTask(previous,project);if(await visible(panel)===0)await click(openButton);await viewPanel(true,'previous task explicitly opened');
 equal('previous persisted open preference',await q(()=>localStorage.getItem('willyou-file-panel-open')),'true');
 await homeReady(project);await viewPanel(false,'new home starts closed');await shot('00-home-collapsed');
 const first=await launchFromHome('collapsed',false,true);
 equal('automatic first send does not rewrite saved preference',await q(()=>localStorage.getItem('willyou-file-panel-open')),'true');
 await click(openButton);await viewPanel(true,'explicit titlebar open on new task');await shot('03-manual-open');
 await chooseTask(previous,project);await viewPanel(true,'existing task preference preserved');
 await click(closeButton);await viewPanel(false,'explicit titlebar close');equal('manual persisted close',await q(()=>localStorage.getItem('willyou-file-panel-open')),'false');
 await homeReady(project);await viewPanel(false,'next draft starts closed again');
 await click(openButton);await viewPanel(true,'explicit home open');await shot('04-home-open');
 const second=await launchFromHome('open',true,false);
 equal('manual home open does not silently rewrite previous task preference',await q(()=>localStorage.getItem('willyou-file-panel-open')),'false');
 await click(closeButton);await viewPanel(false,'manually close after second launch');await shot('07-manual-close');
 equal('two task IDs distinct',new Set([previous.taskId,first.taskId,second.taskId]).size,3);
 equal('only two real model requests',report.requests.length,2);
 equal('renderer exceptions',app.rendererErrors,[]);
 complete=true;
}catch(e){report.failure={step,error:String(e?.stack??e)};if(app)try{await shot('99-failure');report.dom=await q(()=>document.body.innerText.slice(-5000));}catch{}}
finally{
 phase?.release?.();
 if(app)try{await quit();}catch(e){report.cleanupError=String(e);}
 if(listening){server.closeAllConnections();await new Promise(r=>server.close(r));}
 report.status=complete&&report.exit?.code===0&&!report.cleanupError&&!report.transportError&&report.rendererErrors?.length===0?'passed':'failed';
 report.finishedAt=new Date().toISOString();writeFileSync(join(root,'result.json'),JSON.stringify(report,null,2));
 console.log('B08_RESULT',report.status,join(root,'result.json'),report.failure??'');
}
if(report.status!=='passed')process.exitCode=1;
