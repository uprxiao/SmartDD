import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdirSync,mkdtempSync,readFileSync,realpathSync,writeFileSync,chmodSync,existsSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openElectron,pause} from './harness.mjs';

const repo='/Users/liubu/hx/4.uprxiao/SmartDD-bugfix',base=realpathSync(dirname(fileURLToPath(import.meta.url)));
assert.match(base,/^\/private\/tmp\/willyou-b20-app-[A-Za-z0-9]+$/);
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
const privateBin=join(root,'bin');mkdirSync(privateBin);
const env={ENABLE_TOOL_SEARCH:'false',HOME:home,SMARTDD_CLI_HOME:home,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),TMPDIR:root,XDG_CONFIG_HOME:join(home,'.config'),XDG_DATA_HOME:join(home,'.local/share'),XDG_CACHE_HOME:join(home,'.cache'),npm_config_cache:join(root,'npm-cache'),npm_config_offline:'true',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',DISABLE_TELEMETRY:'1',DISABLE_ERROR_REPORTING:'1',NO_PROXY:'127.0.0.1,localhost',no_proxy:'127.0.0.1,localhost',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',http_proxy:'http://127.0.0.1:1',https_proxy:'http://127.0.0.1:1',all_proxy:'http://127.0.0.1:1',PATH:[privateBin,'/Users/liubu/.local/bin','/opt/homebrew/bin','/usr/local/bin','/usr/bin','/bin','/usr/sbin','/sbin',process.env.PATH].join(':')};


const runKey=root.split('/').at(-1).toLowerCase();const models={parent:'b20-parent-fixture-'+runKey,child:'b20-child-fixture-'+runKey},endpoint='http://127.0.0.1:3425';
const report={root,home,data,cwd,executable,asar:actualHash,driverHash:sha(readFileSync(fileURLToPath(import.meta.url))),scope:'A: actual packaged App, UI, actual authenticated native delegation of four shared writers and a Git worktree; isolated path-guarded dependency hold via pnpm wrapper then actual offline frozen install; deterministic loopback, no online calls, no DB mutations by fixture.',checks:[],actions:[],exits:[],rendererErrors:[],screenshots:[],providerRequests:[],receipts:{},relations:[]};
console.log('B20_APP_EVIDENCE',root,actualHash);
let app,step='startup',complete=false,listening=false,childProfile,parentStep=0,latestCall;
const gates={};
for(const name of ['shared1','shared2','shared3','shared4','isolated']){let release;const promise=new Promise(r=>release=r);gates[name]={release,promise};}
const errors=[];
const roles=['shared1','shared2','shared3','shared4','isolated'];
const titles=Object.fromEntries(roles.map((name,i)=>[name,'B20 '+(name==='isolated'?'独立工作副本':('共享写入 '+(i+1)))]));
const inputMarkers={start:'B20_CAP_START',...Object.fromEntries(roles.map(k=>[k,'B20_CAP_CHILD_'+k]))};
const events=res=>{res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache'});return(type,v)=>{if(!res.destroyed)res.write('event: '+type+'\ndata: '+JSON.stringify({type,...v})+'\n\n');};};
function nativeClaude(res,answer,call){
 const e=events(res);
 e('message_start',{message:{id:'m'+randomUUID(),type:'message',role:'assistant',model:models.parent,content:[],stop_reason:null,usage:{input_tokens:1,output_tokens:0}}});
 e('content_block_start',{index:0,content_block:call?{type:'tool_use',id:call.id,name:call.tool.name,input:{}}:{type:'text',text:''}});
 e('content_block_delta',{index:0,delta:call?{type:'input_json_delta',partial_json:JSON.stringify(call.args)}:{type:'text_delta',text:answer}});
 e('content_block_stop',{index:0});e('message_delta',{delta:{stop_reason:call?'tool_use':'end_turn'},usage:{output_tokens:1}});e('message_stop',{});res.end();
}
function nativeCodex(res,answer){
 const e=events(res),rid='r'+randomUUID(),itemId='m'+randomUUID();
 e('response.created',{response:{id:rid,status:'in_progress',output:[]}});
 e('response.output_item.added',{output_index:0,item:{id:itemId,type:'message',role:'assistant',status:'in_progress',content:[]}});
 e('response.output_text.delta',{item_id:itemId,output_index:0,content_index:0,delta:answer});
 const item={id:itemId,type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text:answer,annotations:[]}]};
 e('response.output_item.done',{output_index:0,item});e('response.completed',{response:{id:rid,status:'completed',output:[item],usage:{input_tokens:1,output_tokens:1,total_tokens:2}}});res.end();
}
function tool(body,name,args){
 const found=(body.tools??[]).filter(t=>t.name?.endsWith('__'+name));assert.equal(found.length,1,'native tool exactly once: '+name);
 latestCall={tool:found[0],id:'toolu_'+randomUUID(),args};return latestCall;
}
function receipt(body){
 const rows=(body.messages??[]).flatMap(m=>Array.isArray(m.content)?m.content:[]).filter(b=>b?.type==='tool_result'&&b.tool_use_id===latestCall.id);
 assert.equal(rows.length,1,'precise native receipt: '+latestCall.tool.name);assert.notEqual(rows[0].is_error,true,'native rejection: '+JSON.stringify(rows[0]).slice(0,600));
 const data=typeof rows[0].content==='string'?rows[0].content:rows[0].content.filter(b=>b.type==='text').map(b=>b.text).join('\n');return JSON.parse(data);
}
let target;
const delegateArgs=which=>({requestKey:'b20-cap-'+which,profileId:target.profileId,profileRevision:target.revision,title:titles[which],instructions:'Return exact marker '+inputMarkers[which]+'. No file changes.',access:'write',workspaceMode:which==='isolated'?'worktree':'shared',model:models.child});
async function parentResponse(body,res,row){
 const serialized=JSON.stringify(body.messages??[]),n=parentStep++;row.parentStage=n;
 if(n===0){assert(serialized.includes(inputMarkers.start));nativeClaude(res,null,tool(body,'wy_targets',{}));return;}
 if(n===1){target=receipt(body).targets.find(t=>t.profileId===childProfile.id);assert(target?.available&&/^[0-9a-f]{64}$/.test(target.revision));nativeClaude(res,null,tool(body,'wy_delegate',delegateArgs(roles[0])));return;}
 if(n>=2&&n<=6){const role=roles[n-2],r=receipt(body);assert(['queued','running'].includes(r.state),JSON.stringify(r));assert(r.childTaskId&&r.delegationId);report.receipts[role]=r;if(n<6){nativeClaude(res,null,tool(body,'wy_delegate',delegateArgs(roles[n-1])));return;}nativeClaude(res,'B20_CAP_PARENT_WAIT');return;}
 // A provider may receive more than one HTTP request during one native turn.
 const latest=(body.messages??[]).filter(m=>m.role==='user').at(-1);
 const input=typeof latest?.content==='string'?latest.content:(latest?.content??[]).filter(x=>x.type==='text').map(x=>x.text).join('\n');
 const matches=roles.filter(k=>input.includes(report.receipts[k].childTaskId));
 assert(input.includes('宿主子任务结果通知')&&input.includes('attempt 1 状态 completed')&&matches.length===1&&!input.includes('宿主合并核对失败'),'not an exact fixture child_result: '+input.slice(-600));
 row.notification=matches[0];nativeClaude(res,'B20_CAP_PARENT_DELIVERY_'+matches[0]);
}
const childStarts=[];
const server=createServer(async(req,res)=>{
 try{
  if(req.method==='GET'&&req.url?.includes('/models')){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({data:Object.values(models).map(id=>({id}))}));return;}
  const kind=req.url?.includes('messages')?'claude':req.url?.includes('responses')?'codex':null;if(req.method!=='POST'||!kind){res.writeHead(404).end();return;}
  const chunks=[];for await(const chunk of req)chunks.push(chunk);const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  const row={kind,model:body.model,at:new Date().toISOString()};if(!Object.values(models).includes(body.model)){report.foreignFixtureRequests??=[];report.foreignFixtureRequests.push(row);res.writeHead(410).end('Unrelated run fixture is expired');return;}report.providerRequests.push(row);
  if(kind==='claude'&&body.model===models.parent){await parentResponse(body,res,row);return;}
  assert.equal(kind,'codex');assert.equal(body.model,models.child);
  const serialized=JSON.stringify(body.input),tag=roles.find(k=>serialized.includes(inputMarkers[k]));
  assert(tag,'exact child marker missing');assert(!childStarts.includes(tag),'duplicate native model start '+tag);childStarts.push(tag);row.tag=tag;
  if(gates[tag])await gates[tag].promise;
  if(!res.destroyed)nativeCodex(res,'B20_CHILD_RESULT_'+tag);
 }catch(e){errors.push(String(e.stack??e));console.error('B20 fixture error',errors.at(-1));if(!res.headersSent)res.writeHead(500);res.end();}
});
const q=(fn,...args)=>app.evaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')');
const main=(fn,...args)=>app.mainEvaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')');
function equal(label,actual,expected){assert.deepEqual(actual,expected,label);report.checks.push({label,passed:true,actual:structuredClone(actual)});console.log('PASS',label);}
async function wait(fn,label,ms=20000){const end=Date.now()+ms;while(Date.now()<end){if(errors.length)throw Error(errors.at(-1));const val=await fn();if(val)return val;await pause(90);}throw Error('Timed out: '+label);}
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
 console.log('Private app ready');
}



const composer='.agent-composer textarea',submit='.agent-composer button[aria-label="发送"]';
const snapshot=id=>app.invoke('agentTasks.snapshot',id),relations=id=>app.invoke('agentTasks.relations',id);
const hasReply=async(id,needle)=>{const s=await snapshot(id);return s.items.some(i=>i.type==='assistant_message'&&i.payload.text?.includes(needle));};
const queueView=()=>q(()=>[...document.querySelectorAll('.agent-lineage-section')].find(s=>s.querySelector('b')?.textContent.includes('目录写入队列'))?.querySelectorAll(':scope > div')?Array.from([...document.querySelectorAll('.agent-lineage-section')].find(s=>s.querySelector('b')?.textContent.includes('目录写入队列')).querySelectorAll(':scope > div')).map(e=>[e.querySelector('span')?.textContent,e.querySelector('small')?.textContent]):[]);
const cardView=()=>q(()=>[...document.querySelectorAll('.agent-lineage [data-child-id]')].map(el=>({id:el.dataset.childId,title:el.querySelector('.agent-lineage-title b')?.textContent,status:el.querySelector('.agent-lineage-state em')?.textContent})));
async function submitUI(text){
 await click(composer);await app.cdp('Input.insertText',{text});await wait(()=>q((s,t)=>document.querySelector(s)?.value===t,composer,text),'exact composer text');
 await click(submit);await wait(()=>q(t=>[...document.querySelectorAll('.agent-user')].some(e=>e.textContent.includes(t)),text),'sent UI bubble');
}
async function recordRelations(label,id){const r=await relations(id);report.relations.push({label,value:r});return r;}
const realPnpm='/opt/homebrew/bin/pnpm';
const dependencyStarted=join(root,'pnpm-started.json'),dependencyRelease=join(root,'pnpm-release'),dependencyResult=join(root,'pnpm-result.json');
function git(...args){return execFileSync('git',args,{cwd,env:{...process.env,...env},encoding:'utf8'}).trim();}
function releaseDeps(){writeFileSync(dependencyRelease,'go',{mode:0o600});}
try{
 assert(existsSync(realPnpm));
 step='setup isolated Git repository and bounded dependency gate';
 writeFileSync(join(cwd,'README.md'),'B20 fixture only\n');
 writeFileSync(join(cwd,'package.json'),JSON.stringify({name:'b20-cap-fixture',version:'1.0.0',private:true}));
 writeFileSync(join(cwd,'pnpm-lock.yaml'),"lockfileVersion: '9.0'\n\nsettings:\n  autoInstallPeers: true\n  excludeLinksFromLockfile: false\n\nimporters:\n\n  .: {}\n");
 writeFileSync(join(cwd,'.gitignore'),'node_modules/\n');
 git('init','-q','-b','main');git('config','user.name','B20 Fixture');git('config','user.email','fixture@example.invalid');git('add','-A');git('commit','-qm','B20 frozen fixture input');
 report.mainHead=git('rev-parse','HEAD');equal('private Git source clean',git('status','--porcelain'),'');
 const wrapper=join(privateBin,'pnpm'),wrapperJs=join(privateBin,'pnpm-gate.cjs');
 const wrapperBody=`const fs=require('node:fs'), path=require('node:path'), {spawnSync}=require('node:child_process');
const root=${JSON.stringify(root)},home=${JSON.stringify(home)},expectedRoot=path.join(home,'.willyou','worktrees'),cwd=fs.realpathSync('.');
if(!cwd.startsWith(expectedRoot+path.sep)||!root.startsWith('/private/tmp/willyou-b20-app-')||process.argv.slice(2).join(' ')!=='install --frozen-lockfile')throw Error('B20 private test gate rejected scope or args');
const release=${JSON.stringify(dependencyRelease)};fs.writeFileSync(${JSON.stringify(dependencyStarted)},JSON.stringify({cwd,args:process.argv.slice(2),pid:process.pid,at:new Date().toISOString()}));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const end=Date.now()+90000;while(!fs.existsSync(release)&&Date.now()<end)await wait(100);if(!fs.existsSync(release))throw Error('private dependency gate timed out');
const before=fs.readFileSync(path.join(cwd,'pnpm-lock.yaml'));const run=spawnSync(${JSON.stringify(realPnpm)},[...process.argv.slice(2),'--offline'],{cwd,stdio:'inherit',env:{...process.env,CI:'true',npm_config_offline:'true'}});
fs.writeFileSync(${JSON.stringify(dependencyResult)},JSON.stringify({cwd,status:run.status,lockUnchanged:before.equals(fs.readFileSync(path.join(cwd,'pnpm-lock.yaml'))),error:String(run.error??''),signal:run.signal,at:new Date().toISOString()}));
process.exitCode=run.status===0?0:1;})().catch(e=>{console.error(e);process.exitCode=1;});`;
 writeFileSync(wrapperJs,wrapperBody,{mode:0o700});writeFileSync(wrapper,'#!/bin/sh\nexec '+JSON.stringify(process.execPath)+' '+JSON.stringify(wrapperJs)+' "$@"\n',{mode:0o700});chmodSync(wrapper,0o700);
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(3425,'127.0.0.1',()=>{listening=true;resolve();});});
 await launch();await app.invoke('agents.refreshTools');
 for(const kind of ['codex','claude']){const installed=await app.invoke('agents.customToolPath',kind,'/Users/liubu/.local/bin/'+kind);assert(installed.tool?.installed);}
 const tools=await app.invoke('agents.tools'),codex=tools.find(t=>t.kind==='codex'&&t.installed),claude=tools.find(t=>t.kind==='claude'&&t.installed);assert(codex&&claude);report.nativeTools=[codex,claude].map(t=>({kind:t.kind,version:t.version,path:t.customPath}));
 const provider=await app.invoke('agents.saveProvider',{name:'B20 capacity loopback only',preset:'magpie',endpoints:{responses:endpoint+'/v1',anthropic:endpoint+'/'},models:Object.values(models).map(id=>({id,name:id}))});
 childProfile=await app.invoke('agents.save',{name:'B20 Codex fixture',toolId:codex.id,source:'provider',providerId:provider.id,models:[models.child],defaultModel:models.child,isDefault:true});
 const parentProfile=await app.invoke('agents.save',{name:'B20 Claude fixture',toolId:claude.id,source:'provider',providerId:provider.id,models:[models.parent],defaultModel:models.parent});
 const project=await app.invoke('projects.create',{name:'B20 并行 Git 独立验收',aliases:[],description:'synthetic private local only',rulesPath:null},[{label:'项目目录',path:cwd}]);
 const task={...await app.invoke('agentTasks.create',{projectId:project.id,dirId:project.dirs[0].id,cwd,title:'B20 主任务 · 五子任务容量',profileId:parentProfile.id,model:models.parent,tier:'ask'}),title:'B20 主任务 · 五子任务容量'};report.fixture={task:task.taskId,title:task.title};
 await identity();await app.cdp('Page.reload');await wait(()=>q(()=>!!document.querySelector('[data-testid=sidebar-project]')),'project ready');await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});await chooseTask(task,project);
 step='five authenticated actual child delegations from one real UI submission';
 await click('[data-testid="agent-delegation-toggle"]');await wait(()=>q(()=>document.querySelector('[data-testid="agent-delegation-toggle"]')?.getAttribute('aria-pressed')==='true'),'delegation enabled');
 await submitUI(inputMarkers.start);
 await wait(()=>report.receipts.isolated,'all 5 actual acceptances',85000);await wait(()=>existsSync(dependencyStarted),'path-guarded dependency gate started in new worktree',45000);report.dependencyStarted=JSON.parse(readFileSync(dependencyStarted,'utf8'));
 await wait(()=>childStarts.includes('shared1'),'shared #1 native starts while dep hold remains',85000);
 const ids=Object.fromEntries(roles.map(k=>[k,report.receipts[k].childTaskId]));
 equal('exactly first shared native started before dependency release',childStarts,['shared1']);
 const before=await wait(async()=>{const r=await relations(task.taskId);return r.counts?.running===1&&r.counts?.queued===4?r:null;},'one running and four truly queued before worktree becomes ready',20000);
 equal('before release counts',before.children.map(c=>[c.title,c.state]),roles.map(k=>[titles[k],k==='shared1'?'running':'queued']));
 equal('isolated worktree prepared at private physical path',before.children.find(x=>x.childTaskId===ids.isolated).workspace.path.startsWith(home+'/.willyou/worktrees/'),true);
 await click('.agent-lineage-toggle');await wait(()=>q(()=>document.querySelectorAll('.agent-lineage [data-child-id]').length===5),'visible 5-child relations');
 equal('four actual writer queue entries, only first active',await queueView(),roles.slice(0,4).map((k,i)=>[titles[k],i===0?'正在写入':'排队中']));
 await shot('capacity-before-dependency-release');report.relations.push({label:'before-dependency-release',value:before});
 step='allow real dependency command to finish while shared1 remains busy';
 releaseDeps();await wait(()=>existsSync(dependencyResult),'offline pnpm exit result',35000);report.dependencyResult=JSON.parse(readFileSync(dependencyResult,'utf8'));equal('actual no-dependency frozen pnpm returned 0',report.dependencyResult.status,0);equal('native dependency preparation does not mutate frozen canonical lock',report.dependencyResult.lockUnchanged,true);
 await wait(()=>childStarts.includes('isolated'),'independent native starts concurrently with shared #1',85000);
 const both=await wait(async()=>{const r=await relations(task.taskId);return r.counts?.running===2&&r.counts?.queued===3?r:null;},'two genuine running, three directory queued',20000);
 equal('independent child runs despite three waiting writers',childStarts,['shared1','isolated']);
 equal('running are shared1 and isolated only',both.children.map(c=>[c.title,c.state]),roles.map(k=>[titles[k],['shared1','isolated'].includes(k)?'running':'queued']));
 equal('directory writer queue remains unchanged for independent worktree',both.writeQueue.entries.map(x=>[x.taskId,x.state]),roles.slice(0,4).map((k,i)=>[ids[k],i===0?'active':'queued']));
 await wait(async()=>{const v=await cardView();return v.filter(x=>x.status==='工作中').length===2&&v.filter(x=>x.status==='排队中').length===3;},'two running and three queued visible in panel');
 await shot('capacity-independent-running');report.relations.push({label:'parallel-active',value:both});
 equal('actual Git source unchanged during independent worktree activity',git('rev-parse','HEAD'),report.mainHead);
 equal('actual Git source tree clean after dependency gate',git('status','--porcelain'),'');
 step='complete workers, preserve shared FIFO and deliver all five';
 Object.values(gates).forEach(g=>g.release());
 const done=await wait(async()=>{const r=await relations(task.taskId);return r.children.length===5&&r.children.every(c=>c.state==='delivered')&&(await snapshot(task.taskId)).status==='completed'?r:null;},'all five actual deliveries completed',120000);
 equal('shared native calls respect FIFO, isolated started concurrently',childStarts,['shared1','isolated','shared2','shared3','shared4']);
 equal('final no child claim or waiter; idle parent may retain its own existing slot',done.writeQueue.entries.every(e=>e.taskId===task.taskId&&e.state==='active'),true);
 equal('all children result delivered',done.children.map(c=>c.state),Array(5).fill('delivered'));
 equal('source worktree HEAD remained frozen',git('rev-parse','HEAD'),report.mainHead);
 equal('source worktree clean after completion',git('status','--porcelain'),'');
 await shot('capacity-complete');report.relations.push({label:'complete',value:done});report.childStarts=childStarts;
 step='normal exit and read-only SQLite concurrency verification';await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});await quit();
 const actual=JSON.parse(execFileSync('python3',[join(base,'cap-verify.py'),join(data,'smartdd.db'),task.taskId,...roles.map(k=>ids[k])],{encoding:'utf8'}));report.database=actual;
 equal('isolated native started within shared1 real time interval',actual.parallel,true);
 equal('each shared writer native started after previous shared writer ended and released slot',actual.serial,true);
 equal('no physical directory slot reserved for isolated child',actual.isolatedQueue,0);
 equal('exactly five completed child-result native parent notifications, one per child',actual.notificationCount,5);equal('renderer errors',report.rendererErrors.length,0);equal('loopback requests all succeeded',errors.length,0);complete=true;
}catch(e){report.failure={step,error:String(e?.message??e),stack:e?.stack};console.error('CAP failed',report.failure);if(app)try{await shot('capacity-failure');report.dom=await q(()=>document.body.innerText.slice(-5000));}catch{}}
finally{Object.values(gates).forEach(g=>g.release());releaseDeps();if(app)try{await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false}).catch(()=>{});await quit();}catch(e){report.cleanupError=String(e);}if(listening){server.closeAllConnections();await new Promise(r=>server.close(r));}
 report.status=complete&&report.exits.every(e=>e.code===0)&&!report.cleanupError?'passed':'failed';report.errors=errors;report.finishedAt=new Date().toISOString();writeFileSync(join(root,'result.json'),JSON.stringify(report,null,2));console.log('B20_CAP_RESULT',report.status,join(root,'result.json'),report.failure??'');}
if(report.status!=='passed')process.exitCode=1;
