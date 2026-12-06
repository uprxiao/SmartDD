import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdirSync,mkdtempSync,readFileSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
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
const env={ENABLE_TOOL_SEARCH:'false',HOME:home,SMARTDD_CLI_HOME:home,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),TMPDIR:root,XDG_CONFIG_HOME:join(home,'.config'),XDG_DATA_HOME:join(home,'.local/share'),XDG_CACHE_HOME:join(home,'.cache'),npm_config_cache:join(root,'npm-cache'),npm_config_offline:'true',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',DISABLE_TELEMETRY:'1',DISABLE_ERROR_REPORTING:'1',NO_PROXY:'127.0.0.1,localhost',no_proxy:'127.0.0.1,localhost',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',http_proxy:'http://127.0.0.1:1',https_proxy:'http://127.0.0.1:1',all_proxy:'http://127.0.0.1:1',PATH:['/Users/liubu/.local/bin','/opt/homebrew/bin','/usr/local/bin','/usr/bin','/bin','/usr/sbin','/sbin',process.env.PATH].join(':')};


const models={parent:'b20-parent-fixture',child:'b20-child-fixture'},endpoint='http://127.0.0.1:3425';
const report={root,home,data,cwd,executable,asar:actualHash,driverHash:sha(readFileSync(fileURLToPath(import.meta.url))),scope:'A: actual packaged App, actual UI submit/navigation and native Claude SDK/Codex with authenticated host MCP; deterministic loopback only; no online models; no DB writes or business RPC to delegate.',checks:[],actions:[],exits:[],rendererErrors:[],screenshots:[],providerRequests:[],receipts:{},relations:[]};
console.log('B20_APP_EVIDENCE',root,actualHash);
let app,step='startup',complete=false,listening=false,childProfile,parentStep=0,latestCall;
const gates={};
for(const name of ['parent','rework','new']){let release;const promise=new Promise(r=>release=r);gates[name]={release,promise};}
const errors=[];
const titles={old:'B20 产品经理 · 原任务续接',new:'B20 架构师 · 新任务'};
const inputMarkers={start:'B20_START_OLD_CHILD',follow:'B20_REWORK_BEFORE_NEW',initial:'B20_CHILD_INITIAL',rework:'B20_CHILD_REWORK',new:'B20_CHILD_NEW'};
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
const delegateArgs=(which)=>({requestKey:'b20-delegate-'+which,profileId:target.profileId,profileRevision:target.revision,title:titles[which],instructions:'Return exact marker '+inputMarkers[which==='old'?'initial':'new']+'. Do not modify files.',access:'write',workspaceMode:'shared',model:models.child});
async function parentResponse(body,res,row){
 const serialized=JSON.stringify(body.messages??[]),n=parentStep++;row.parentStage=n;
 if(n===0){assert(serialized.includes(inputMarkers.start));nativeClaude(res,null,tool(body,'wy_targets',{}));return;}
 if(n===1){target=receipt(body).targets.find(t=>t.profileId===childProfile.id);assert(target?.available&&/^[0-9a-f]{64}$/.test(target.revision));nativeClaude(res,null,tool(body,'wy_delegate',delegateArgs('old')));return;}
 if(n===2){const r=receipt(body);assert.equal(r.state,'queued');assert(r.childTaskId&&r.delegationId);report.receipts.old=r;nativeClaude(res,'B20_PARENT_OLD_WAIT');return;}
 if(n===3){assert(serialized.includes('宿主子任务结果通知')&&serialized.includes(report.receipts.old.childTaskId));nativeClaude(res,'B20_PARENT_OLD_DONE');return;}
 if(n===4){assert(serialized.includes(inputMarkers.follow));nativeClaude(res,null,tool(body,'wy_targets',{}));return;}
 if(n===5){target=receipt(body).targets.find(t=>t.profileId===childProfile.id);assert(target?.available);nativeClaude(res,null,tool(body,'wy_send',{childTaskId:report.receipts.old.childTaskId,requestKey:'b20-rework-exact',text:'Return exact marker '+inputMarkers.rework+'. Do not modify files.'}));return;}
 if(n===6){const r=receipt(body);assert.equal(r.state,'queued');assert(r.attemptId);assert.equal(r.childTaskId,report.receipts.old.childTaskId);report.receipts.rework=r;nativeClaude(res,null,tool(body,'wy_delegate',delegateArgs('new')));return;}
 if(n===7){const r=receipt(body);assert.equal(r.state,'queued');assert(r.childTaskId!==report.receipts.old.childTaskId);report.receipts.new=r;nativeClaude(res,null,tool(body,'wy_send',{childTaskId:report.receipts.old.childTaskId,requestKey:'b20-rework-exact',text:'Return exact marker '+inputMarkers.rework+'. Do not modify files.'}));return;}
 if(n===8){const r=receipt(body);assert.equal(r.duplicate,true);assert.equal(r.attemptId,report.receipts.rework.attemptId);report.receipts.duplicate=r;await gates.parent.promise;if(!res.destroyed)nativeClaude(res,'B20_PARENT_TWO_WAIT');return;}
 assert(n===9||n===10,'unexpected parent request '+n);assert(serialized.includes('宿主子任务结果通知'));nativeClaude(res,'B20_PARENT_DELIVERY_'+n);
}
const childStarts=[];
const server=createServer(async(req,res)=>{
 try{
  if(req.method==='GET'&&req.url?.includes('/models')){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({data:Object.values(models).map(id=>({id}))}));return;}
  const kind=req.url?.includes('messages')?'claude':req.url?.includes('responses')?'codex':null;if(req.method!=='POST'||!kind){res.writeHead(404).end();return;}
  const chunks=[];for await(const chunk of req)chunks.push(chunk);const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  const row={kind,model:body.model,at:new Date().toISOString()};report.providerRequests.push(row);
  if(kind==='claude'&&body.model===models.parent){await parentResponse(body,res,row);return;}
  assert.equal(kind,'codex');assert.equal(body.model,models.child);
  const serialized=JSON.stringify(body.input),tag=serialized.includes(inputMarkers.rework)?'rework':serialized.includes(inputMarkers.new)?'new':serialized.includes(inputMarkers.initial)?'initial':null;
  assert(tag,'exact child marker missing');assert(!childStarts.includes(tag),'duplicate native model start '+tag);childStarts.push(tag);row.tag=tag;
  if(gates[tag])await gates[tag].promise;
  if(!res.destroyed)nativeCodex(res,'B20_CHILD_RESULT_'+tag);
 }catch(e){errors.push(String(e.stack??e));console.error('B20 fixture error',errors.at(-1));if(!res.headersSent)res.writeHead(500);res.end();}
});
const q=(fn,...args)=>app.evaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')');
const main=(fn,...args)=>app.mainEvaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')');
function equal(label,actual,expected){assert.deepEqual(actual,expected,label);report.checks.push({label,passed:true,actual});console.log('PASS',label);}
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
try{
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(3425,'127.0.0.1',()=>{listening=true;resolve();});});
 await launch();await app.invoke('agents.refreshTools');
 for(const kind of ['codex','claude']){const installed=await app.invoke('agents.customToolPath',kind,'/Users/liubu/.local/bin/'+kind);assert(installed.tool?.installed,'verified CLI '+kind);}
 const tools=await app.invoke('agents.tools'),codex=tools.find(t=>t.kind==='codex'&&t.installed),claude=tools.find(t=>t.kind==='claude'&&t.installed);assert(codex&&claude);
 report.nativeTools=[codex,claude].map(t=>({kind:t.kind,version:t.version,path:t.customPath}));
 const provider=await app.invoke('agents.saveProvider',{name:'B20 synthetic loopback only',preset:'magpie',endpoints:{responses:endpoint+'/v1',anthropic:endpoint+'/'},models:Object.values(models).map(id=>({id,name:id}))});
 childProfile=await app.invoke('agents.save',{name:'B20 Codex child fixture',toolId:codex.id,source:'provider',providerId:provider.id,models:[models.child],defaultModel:models.child,isDefault:true});
 const parentProfile=await app.invoke('agents.save',{name:'B20 Claude parent fixture',toolId:claude.id,source:'provider',providerId:provider.id,models:[models.parent],defaultModel:models.parent});
 const project=await app.invoke('projects.create',{name:'B20 独立验收项目',aliases:[],description:'local synthetic only',rulesPath:null},[{label:'项目目录',path:cwd}]);
 const task={...await app.invoke('agentTasks.create',{projectId:project.id,dirId:project.dirs[0].id,cwd,title:'B20 主任务 · 目录队列验收',profileId:parentProfile.id,model:models.parent,tier:'ask'}),title:'B20 主任务 · 目录队列验收'};report.fixture={task:task.taskId,title:task.title};
 await identity();await app.cdp('Page.reload');await wait(()=>q(()=>!!document.querySelector('[data-testid=sidebar-project]')),'fixture project ready');await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});await chooseTask(task,project);
 step='start first child via real UI and native authenticated delegation';
 await click('[data-testid="agent-delegation-toggle"]');await wait(()=>q(()=>document.querySelector('[data-testid="agent-delegation-toggle"]')?.getAttribute('aria-pressed')==='true'),'delegation enabled');
 await submitUI(inputMarkers.start);
 const first=await wait(async()=>{if(!report.receipts.old||!await hasReply(task.taskId,'B20_PARENT_OLD_DONE'))return null;const r=await relations(task.taskId);return r.children.length===1&&r.children[0].state==='delivered'&&(await snapshot(task.taskId)).status==='completed'?r:null;},'first child delivered and parent completed',85000);
 equal('initial actual delegation delivered',first.children.map(c=>[c.childTaskId,c.state]),[[report.receipts.old.childTaskId,'delivered']]);
 equal('single initial native child call',childStarts,['initial']);
 const old=report.receipts.old.childTaskId;
 await shot('initial-child-delivered');
 step='send followup via actual composer, native rework then new delegation; parent stays active';
 await submitUI(inputMarkers.follow);
 await wait(()=>report.receipts.duplicate,'native duplicate rework receipt',60000);
 const fresh=report.receipts.new.childTaskId;assert(fresh);
 const waiting=await wait(async()=>{const r=await relations(task.taskId);return r.children.length===2&&r.children.every(c=>c.state==='queued')?r:null;},'two queued children while parent gate holds',20000);
 equal('both independently accepted while parent actively holds directory',waiting.children.map(c=>[c.childTaskId,c.state]),[[old,'queued'],[fresh,'queued']]);
 equal('persisted relations list parent then old rework then new writer',waiting.writeQueue.entries.map(e=>[e.taskId,e.state]),[[task.taskId,'active'],[old,'queued'],[fresh,'queued']]);
 equal('retry uses same attempt',report.receipts.duplicate.attemptId,report.receipts.rework.attemptId);
 equal('neither child actually executed while parent gate holds',childStarts,['initial']);
 await click('.agent-lineage-toggle');await wait(()=>q(()=>document.querySelectorAll('.agent-lineage [data-child-id]').length===2),'relation panel with two children');
 equal('visible directory queue parent, old, then new',await queueView(),[[task.title,'正在写入'],[titles.old,'排队中'],[titles.new,'排队中']]);
 equal('visible child cards both queued before parent drains',(await cardView()).map(c=>[c.id,c.status]),[[old,'排队中'],[fresh,'排队中']]);
 await shot('parent-holds-old-first');
 report.relations.push({label:'waiting',value:waiting});
 step='release parent and prove old child obtains physical slot, later new remains queued';
 gates.parent.release();
 await wait(()=>childStarts.includes('rework'),'actual native request for old rework',85000);
 const rework=await wait(async()=>{const r=await relations(task.taskId);return r.writeQueue?.entries[0]?.taskId===old&&r.writeQueue?.entries[0]?.state==='active'?r:null;},'old child active physical slot',20000);
 equal('native dispatch order after parent drain',childStarts,['initial','rework']);
 equal('old child running, new child remains genuinely queued',rework.children.map(c=>[c.childTaskId,c.state]),[[old,'running'],[fresh,'queued']]);
 equal('physical writer active is old, new still waiting',rework.writeQueue.entries.slice(0,2).map(e=>[e.taskId,e.state]),[[old,'active'],[fresh,'queued']]);
 await wait(async()=>JSON.stringify(await queueView())===JSON.stringify([[titles.old,'正在写入'],[titles.new,'排队中']]),'visible queue transitions',20000);
 equal('visible relation reports one executing and one queued',(await cardView()).map(c=>[c.id,c.status]),[[old,'工作中'],[fresh,'排队中']]);await shot('rework-running-new-queued');
 // Open the queued child with a real click; verify task page explains wait.
 await click('.agent-lineage [data-child-id="'+fresh+'"] .agent-child-open');
 await wait(()=>q(t=>document.querySelector('.agent-task-head h1')?.textContent===t,titles.new),'new child selected');
 await wait(()=>q(()=>document.querySelector('.agent-relation-bar [role=status]')?.textContent==='等待工作目录 · 排队中'),'queued child page explains resource wait');
 await shot('new-child-wait-status');
 report.relations.push({label:'old-active',value:rework});
 step='complete old and prove new begins after slot release';
 gates.rework.release();
 await wait(()=>childStarts.includes('new'),'actual native request for new child',85000);
 equal('old native call before new, no duplicate',childStarts,['initial','rework','new']);
 const next=await recordRelations('new-active',task.taskId);equal('physical slot transferred to new',next.writeQueue.entries[0].taskId,fresh);
 gates.new.release();
 await chooseTask(task,project);
 const done=await wait(async()=>{const r=await relations(task.taskId);return r.children.length===2&&r.children.every(c=>c.state==='delivered')&&(await snapshot(task.taskId)).status==='completed'?r:null;},'both actual child results delivered',85000);
 equal('children complete with two attempts for old and one for new',done.children.map(c=>[c.childTaskId,c.attempts,c.state]),[[old,2,'delivered'],[fresh,1,'delivered']]);
 // Existing host contract: an idle owner can stay connected and retain its own slot when no competitors remain. All child claims must be gone and no waiting entries remain.
 equal('no child claim or waiter remains after result handoff',done.writeQueue.entries.every(e=>e.taskId===task.taskId&&e.state==='active'),true);
 equal('parent is not executing another native turn after handoff',!!(await snapshot(task.taskId)).run?.busy,false);
 equal('both child model results rendered and persisted',[(await hasReply(old,'B20_CHILD_RESULT_rework')),(await hasReply(fresh,'B20_CHILD_RESULT_new'))],[true,true]);report.relations.push({label:'done',value:done});
 await shot('both-children-completed');
 step='normal exit and authoritative DB evidence';
 await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});await quit();
 const actual=JSON.parse(execFileSync('python3',[join(base,'verify.py'),join(data,'smartdd.db'),old,fresh],{encoding:'utf8'}));report.database=actual;
 equal('DB rework accepted and queue entries agree: old ahead of new',actual.order,[old,fresh]);
 equal('DB exact attempts counts',actual.attempts,[[old,2],[fresh,1]]);
 equal('actual chronological native starts old then new and no overlapping native turns',actual.nonoverlap,true);
 equal('isolated renderer errors',report.rendererErrors.length,0);equal('all fixture server requests succeeded',errors.length,0);complete=true;
}catch(e){report.failure={step,error:String(e?.message??e),stack:e?.stack};console.error('B20 failed',report.failure);if(app)try{await shot('failure');report.dom=await q(()=>document.body.innerText.slice(-5000));}catch{}}
finally{Object.values(gates).forEach(g=>g.release());if(app)try{await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false}).catch(()=>{});await quit();}catch(e){report.cleanupError=String(e);}
 if(listening){server.closeAllConnections();await new Promise(r=>server.close(r));}
 report.status=complete&&report.exits.every(e=>e.code===0)&&!report.cleanupError?'passed':'failed';report.errors=errors;report.finishedAt=new Date().toISOString();writeFileSync(join(root,'result.json'),JSON.stringify(report,null,2));console.log('B20_APP_RESULT',report.status,join(root,'result.json'),report.failure??'');
}
if(report.status!=='passed')process.exitCode=1;
