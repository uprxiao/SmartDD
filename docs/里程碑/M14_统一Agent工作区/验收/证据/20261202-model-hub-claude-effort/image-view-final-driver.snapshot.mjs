import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { openElectron, pause } from '/Users/liubu/hx/4.uprxiao/SmartDD-bugfix/scripts/lib/electron-harness.mjs';

const repo='/Users/liubu/hx/4.uprxiao/SmartDD-bugfix',base='/private/tmp/willyou-claude-effort-20261202-vYgLSj/image-view-final';
const root=realpathSync(mkdtempSync(join(base,'app-run-'))),home=join(root,'home'),data=join(root,'data'),cwd=join(root,'project');
for(const d of [home,data,cwd,join(home,'.codex'),join(home,'.claude'),join(home,'.config')])mkdirSync(d,{recursive:true,mode:0o700});
const executable=realpathSync(join(repo,'release/mac-arm64/WillYou.app/Contents/MacOS/WillYou')),asar=join(executable,'../../Resources/app.asar');
const report={root,executable,asar:createHash('sha256').update(readFileSync(asar)).digest('hex'),checks:[],actions:[],requests:[],screenshots:[],exits:[],started:new Date().toISOString(),layer:'Packaged Electron + unmodified local Codex CLI; deterministic loopback model; historical synthetic DB fixture'};
console.log('EVIDENCE',root,report.asar);
for(const k of Object.keys(process.env))if(/(?:API_?KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|AUTH_SOCK)/i.test(k))delete process.env[k];
const env={HOME:home,SMARTDD_CLI_HOME:home,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),TMPDIR:root,XDG_CONFIG_HOME:join(home,'.config'),XDG_DATA_HOME:join(home,'.local/share'),XDG_CACHE_HOME:join(home,'.cache'),npm_config_cache:join(root,'npm-cache'),npm_config_offline:'true',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',ENABLE_TOOL_SEARCH:'false',NO_PROXY:'127.0.0.1,localhost',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',PATH:['/Users/liubu/.local/bin','/opt/homebrew/bin','/usr/local/bin','/usr/bin','/bin','/usr/sbin','/sbin',process.env.PATH].join(':')};
const model='image-view-fixture',prompt='WY_IMAGE_VIEW_20261202',final='图片查看完成：两张合成截图均已读取。';
const paths=['测试图片 A.png','测试图片 B.png'].map(name=>join(cwd,name));
function png(path,rgb){
 const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b;};
 const chunk=(name,bytes)=>{const tagged=Buffer.concat([Buffer.from(name),bytes]);return Buffer.concat([u32(bytes.length),tagged,u32(crc32(tagged))]);};
 const size=64,header=Buffer.concat([u32(size),u32(size),Buffer.from([8,2,0,0,0])]),pixels=Buffer.alloc((size*3+1)*size);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++)for(let c=0;c<3;c++)pixels[y*(size*3+1)+1+x*3+c]=rgb[c];
 writeFileSync(path,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]));
}
png(paths[0],[25,140,90]);png(paths[1],[90,130,240]);report.fixtures=paths.map(path=>({path,sha256:createHash('sha256').update(readFileSync(path)).digest('hex')}));
let release,app,task,serverError,call,issued=0,observed=0;
const gate=new Promise(r=>{release=r;});
function countImages(value){
 if(Array.isArray(value))return value.reduce((sum,child)=>sum+countImages(child),0);
 if(value&&typeof value==='object'){
  if(['input_image','image','output_image','image_url'].includes(value.type))return 1;
  return Object.values(value).reduce((sum,child)=>sum+countImages(child),0);
 }
 return typeof value==='string'&&value.startsWith('data:image/')?1:0;
}
const sendResponse=(res,body,item,delta)=>{
 const rid='resp_'+item.id;
 const event=(type,value)=>res.write('event: '+type+'\ndata: '+JSON.stringify({type,...value})+'\n\n');
 event('response.created',{response:{id:rid,object:'response',status:'in_progress',output:[]}});
 if(item.type==='custom_tool_call'){
  event('response.output_item.added',{output_index:0,item:{...item,input:'',status:'in_progress'}});
  event('response.custom_tool_call_input.delta',{item_id:item.id,output_index:0,delta:item.input});
  event('response.custom_tool_call_input.done',{item_id:item.id,output_index:0,input:item.input});
 }else if(item.type==='function_call'){
  event('response.output_item.added',{output_index:0,item:{...item,arguments:'',status:'in_progress'}});
  event('response.function_call_arguments.delta',{item_id:item.id,output_index:0,delta:item.arguments});
  event('response.function_call_arguments.done',{item_id:item.id,output_index:0,arguments:item.arguments});
 }else{
  event('response.output_item.added',{output_index:0,item:{...item,content:[],status:'in_progress'}});
  event('response.output_text.delta',{item_id:item.id,output_index:0,content_index:0,delta});
 }
 event('response.output_item.done',{output_index:0,item});
 event('response.completed',{response:{id:rid,object:'response',model:body.model,status:'completed',output:[item],usage:{input_tokens:1,output_tokens:1,total_tokens:2}}});res.end();
};
const server=createServer(async(req,res)=>{
 try{
  if(req.method==='GET'&&req.url?.includes('/models')){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({data:[{id:model}]}));return;}
  if(req.method!=='POST'||!req.url?.includes('responses')){res.writeHead(404);res.end();return;}
  const chunks=[];for await(const part of req)chunks.push(part);
  const body=JSON.parse(Buffer.concat(chunks).toString());
  assert.equal(body.model,model);
  const tools=(body.tools??[]).flatMap(t=>t.type==='namespace'?(t.tools??[]).map(v=>({...v,namespace:t.name})):[t]);
  const events={at:new Date().toISOString(),model:body.model,toolNames:tools.map(t=>[t.type,t.namespace??'',t.name??''].join(':')),inputTypes:(body.input??[]).map(v=>v.type)};
  report.requests.push(events);
  if(!issued)assert(JSON.stringify(body.input).includes(prompt));
  if(call){
   const out=(body.input??[]).filter(v=>['function_call_output','custom_tool_call_output'].includes(v.type)&&v.call_id===call.call_id).at(-1);
   assert(out,'the native tool must return its actual output to the model');
   events.outputImages=countImages(out.output);
   events.outputType=Array.isArray(out.output)?'array':typeof out.output;
   assert.equal(events.outputImages,call.type==='custom_tool_call'?paths.length:1,'actual image data returned from native view_image');
   observed+=events.outputImages;call=null;
  }
  res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache','connection':'close'});
  if(issued<paths.length){
   const exec=tools.find(t=>t.type==='custom'&&t.name==='exec'),view=tools.find(t=>t.type==='function'&&t.name==='view_image');
   assert(exec||view,'native CLI did not expose its image tool');
   const id=randomUUID();
   if(exec){
    const program='for (const path of '+JSON.stringify(paths)+') { const r = await tools.view_image({path}); image(r.image_url); }';
    call={type:'custom_tool_call',id:'ct_'+id,call_id:'call_'+id,name:exec.name,...(exec.namespace?{namespace:exec.namespace}:{}),input:program,status:'completed'};
    issued=paths.length;
   }else{
    call={type:'function_call',id:'fc_'+id,call_id:'call_'+id,name:view.name,...(view.namespace?{namespace:view.namespace}:{}),arguments:JSON.stringify({path:paths[issued++]}),status:'completed'};
   }
   events.issuedType=call.type;sendResponse(res,body,call);return;
  }
  assert.equal(observed,paths.length);report.gateReached=true;await gate;if(res.destroyed)return;
  const item={type:'message',id:'msg_'+randomUUID(),role:'assistant',status:'completed',content:[{type:'output_text',text:final,annotations:[]}]};
  sendResponse(res,body,item,final);
 }catch(error){serverError=String(error.stack??error);console.error('server',serverError);if(!res.headersSent){res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache','connection':'close'});const text='FIXTURE_ABORTED';sendResponse(res,{model},{type:'message',id:'msg_'+randomUUID(),role:'assistant',status:'completed',content:[{type:'output_text',text,annotations:[]}]},text);}else res.end();}
});
const q=(fn,...args)=>app.evaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')');
const main=(fn,...args)=>app.mainEvaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')',{label:'image-view-isolated-observation'});
async function wait(fn,label,ms=20000){const deadline=Date.now()+ms;let last;while(Date.now()<deadline){if(serverError)throw Error(serverError);last=await fn();if(last)return last;await pause(100);}throw Error('Timeout '+label+' last: '+JSON.stringify(last)?.slice(0,200));}
function check(label,actual,expected){report.checks.push({label,actual,expected,passed:JSON.stringify(actual)===JSON.stringify(expected)});assert.deepEqual(actual,expected,label);console.log('PASS',label);}
const yes=(name,v)=>check(name,!!v,true);
async function identity(){
 const id=await main(function(){const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');return{pid:process.pid,exe:process.execPath,home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,data:E.app.getPath('userData'),packaged:E.app.isPackaged};});
 assert.equal(id.pid,app.processId);assert.equal(realpathSync(id.exe),executable);assert.equal(id.home,home);assert.equal(id.cliHome,home);assert.equal(id.data,data);assert.equal(id.packaged,true);return id;
}
async function place(){const id=await identity();return main(function(pid,userData){const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');if(process.pid!==pid||E.app.getPath('userData')!==userData)throw Error('identity');const wins=E.BaseWindow.getAllWindows().filter(w=>!w.isDestroyed()&&w.isVisible());if(wins.length!==1)throw Error('window identity');const win=wins[0],displays=E.screen.getAllDisplays(),secondary=displays.find(d=>d.id!==E.screen.getPrimaryDisplay().id),box=(secondary??E.screen.getPrimaryDisplay()).workArea,w=Math.min(1440,box.width),h=Math.min(900,box.height);win.setBounds({x:box.x+Math.max(0,Math.floor((box.width-w)/2)),y:box.y+Math.max(0,Math.floor((box.height-h)/2)),width:w,height:h});return{bounds:win.getBounds(),displayId:E.screen.getDisplayMatching(win.getBounds()).id,displays:displays.map(d=>({id:d.id,workArea:d.workArea}))};},id.pid,data);}
async function find(s,i=0,text=null){return q((s,i,t)=>{const e=[...document.querySelectorAll(s)].filter(el=>el.getBoundingClientRect().width&&el.getBoundingClientRect().height&&(t===null||el.textContent.trim()===t))[i];return !!e},s,i,text);}
async function click(s,i=0,text=null){
 await identity();await wait(()=>find(s,i,text),s+' '+(text??''),15000);
 const p=await q((s,i,t)=>{const e=[...document.querySelectorAll(s)].filter(el=>el.getBoundingClientRect().width&&el.getBoundingClientRect().height&&(t===null||el.textContent.trim()===t))[i];if(!e||e.disabled)return null;e.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return e.contains(document.elementFromPoint(x,y))?{x,y}:null;},s,i,text);
 assert(p,'uncovered control '+s+' index '+i+' '+(text??''));for(const type of ['mouseMoved','mousePressed','mouseReleased'])await app.cdp('Input.dispatchMouseEvent',{type,...p,...(type==='mouseMoved'?{}:{button:'left',clickCount:1})});
 report.actions.push({selector:s,index:i,text,p});
}
async function key(key,code=key,windowsVirtualKeyCode=0,modifiers=0){for(const type of ['keyDown','keyUp'])await app.cdp('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode,modifiers});}
async function theme(label,cls){await click('[data-testid="nav-settings"]');await click('.settings-nav button.nav-row',0,'外观');await click('[aria-label="主题"]');await click('[role="option"]',0,label);await wait(()=>q(c=>document.documentElement.classList.contains(c),cls),'theme');await wait(async()=>!(await find('[role="listbox"]')),'theme menu close');}
async function selectTask(){
 if(await q(()=>!!document.querySelector('.app.settings-mode')))await click('[data-testid="nav-home"]');
 const taskRow='[data-testid="sidebar-agent-task"][data-task-id="'+task.taskId+'"]';
 if(!await find(taskRow)){const projectRow='[data-testid="sidebar-project"][data-project-id="'+task.projectId+'"] [data-testid="sidebar-project-toggle"]';await wait(()=>find(projectRow),'project');if(await q(s=>document.querySelector(s)?.getAttribute('aria-expanded')!=='true',projectRow))await click(projectRow);}
 await click(taskRow);await wait(()=>q(t=>document.querySelector('.agent-task-head h1')?.textContent===t,task.title),'selected task');
}
async function shot(name){const path=join(root,name+'.png');await app.screenshot(path);report.screenshots.push(path);}
const snapshot=()=>app.invoke('agentTasks.snapshot',task.taskId);
const groupLabel='查看了 2 张图片',groupSel='.agent-work-group > summary';
const noticeTitle='收到未识别的 Codex 时间线条目',legacyTitle='查看图片 · 旧版记录';
const summaryPaths=()=>q(()=>[...document.querySelectorAll('.agent-work-group[open] > .agent-work-row > summary')].map(e=>e.textContent.trim()));
async function openImageGroup(){
 await wait(()=>find(groupSel,0,groupLabel),'grouped image views');
 if(!await q(()=>!!document.querySelector('.agent-work-group[open]')))await click(groupSel,0,groupLabel);
 await wait(async()=>JSON.stringify(await summaryPaths())===JSON.stringify(paths.map(p=>'查看了图片 '+p)),'two individual image view summaries');
}
async function quitIsolated(){
 if(!app)return;
 const current=app;
 const id=await identity();
 const errors=current.rendererErrors.slice();
 try{await app.mainEvaluate(`(()=>{const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');if(process.pid!==${id.pid}||E.app.getPath('userData')!==${JSON.stringify(data)})throw Error('identity');setTimeout(()=>E.app.quit(),75);return true;})()`,{label:'image-quit'});}
 catch(error){report.quitRequestError=String(error);}
 try{
  const exit=await current.waitForExit(20000);report.exits.push({exit,errors});
  assert.equal(exit.code,0);assert(!exit.signal);assert.equal(errors.length,0);
 }catch(error){report.exitError=String(error);await current.crash().catch(()=>{});throw error;}
 finally{writeFileSync(join(root,'app-'+report.exits.length+'.log'),current.logs());app=null;}
}
function nativeImages(){
 const sessionDir=join(data,'agents','codex'),files=readdirSync(sessionDir,{recursive:true}).filter(p=>p.endsWith('.jsonl')),items=[];
 for(const file of files)for(const line of readFileSync(join(sessionDir,file),'utf8').split('\n')){
  let event;try{event=JSON.parse(line);}catch{continue;}
  if(event.type==='event_msg'&&event.payload?.type==='item_completed'&&['ImageView','imageView'].includes(event.payload.item?.type))items.push(event.payload.item);
 }
 return items;
}
function seedLegacyHistory(){
 // Synthetic prior-version fixture only, after the isolated app has exited. No business action is replaced.
 assert(root.startsWith(base+'/app-run-'));assert.equal(realpathSync(data),join(root,'data'));
 const result=execFileSync('python3',['-c',`
import json, pathlib, sqlite3, sys, uuid
root=pathlib.Path(sys.argv[1]).resolve()
db=(root/'data'/'smartdd.db').resolve()
assert root.parent==pathlib.Path('/private/tmp/willyou-claude-effort-20261202-vYgLSj/image-view-final') and root.name.startswith('app-run-')
assert db.parent==root/'data' and db.is_file()
c=sqlite3.connect(str(db));c.row_factory=sqlite3.Row
t=sys.argv[2]
images=[dict(row) for row in c.execute("SELECT item_id,turn_id,run_id,ordinal,native_key,payload_ref,terminal_state,created_at,updated_at FROM agent_items WHERE task_id=? AND type='file_search' AND json_extract(payload_ref,'$.nativeType')='imageView' ORDER BY ordinal",(t,))]
assert [json.loads(row['payload_ref'])['input']['file_path'] for row in images]==json.loads(sys.argv[3])
assert len(set(row['native_key'] for row in images))==2 and all(row['terminal_state']=='completed' for row in images)
assert not list(c.execute("SELECT * FROM agent_items WHERE task_id=? AND type='system_notice' AND json_extract(payload_ref,'$.code')='unknownNativeItem'",(t,)))
ordinal=c.execute('SELECT max(ordinal) FROM agent_items WHERE task_id=?',(t,)).fetchone()[0]
inserted=[]
for detail in ('imageView','futureNativeType'):
    payload={'severity':'warning','code':'unknownNativeItem','title':'收到未识别的 Codex 时间线条目','detail':detail}
    item_id=str(uuid.uuid4());ordinal+=1
    c.execute("INSERT INTO agent_items(item_id,task_id,turn_id,run_id,type,ordinal,revision,native_key,payload_ref,terminal_state,created_at,updated_at) VALUES(?,?,?,?,'system_notice',?,1,?,?,'completed',?,?)",(item_id,t,images[0]['turn_id'],images[0]['run_id'],ordinal,'fixture:legacy:unknown-item:'+detail,json.dumps(payload,ensure_ascii=False),images[-1]['updated_at'],images[-1]['updated_at']))
    inserted.append({'itemId':item_id,'payload':payload})
c.commit();c.close()
print(json.dumps({'images':images,'inserted':inserted},ensure_ascii=False))
`,root,task.taskId,JSON.stringify(paths)],{encoding:'utf8'});
 return JSON.parse(result);
}
let phase='setup';
try{
 await new Promise((r,j)=>{server.once('error',j);server.listen(3425,'127.0.0.1',r);});
 const endpoint='http://127.0.0.1:3425';assert.equal(server.address().port,3425);
 app=await openElectron({userData:data,executable,cwd:repo,env,inspectMain:true});
 report.identity=await identity();report.window=await place();
 await app.cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await app.invoke('agents.refreshTools');const custom=await app.invoke('agents.customToolPath','codex','/Users/liubu/.local/bin/codex');assert(custom.tool?.installed);report.nativeVersion=custom.tool.version;
 const provider=await app.invoke('agents.saveProvider',{name:'Local image fixture',preset:'magpie',endpoints:{responses:endpoint+'/v1',anthropic:endpoint+'/'},models:[{id:model,name:model,codex:{reasoningLevels:['low','medium','high'],defaultReasoning:'medium',inputModalities:['text','image'],supportVerbosity:false}}]});
 const profile=await app.invoke('agents.save',{name:'Local image Codex',toolId:custom.tool.id,source:'provider',providerId:provider.id,models:[model],defaultModel:model,isDefault:true});
 const project=await app.invoke('projects.create',{name:'ImageView independent QA',aliases:[],description:'deterministic',rulesPath:null},[{label:'work',path:cwd}]);
 const title='原生查看图片时间线';task={...await app.invoke('agentTasks.create',{projectId:project.id,dirId:project.dirs[0].id,cwd,title,profileId:profile.id,model,tier:'ask'}),title,projectId:project.id};report.taskId=task.taskId;
 await app.cdp('Page.reload');await app.waitFor('!!document.querySelector("[data-testid=nav-settings]")',20000,{navigation:true});
 await theme('浅色','ylight');await selectTask();
 phase='real native tool during working turn';
 await click('.agent-task-view textarea');await app.cdp('Input.insertText',{text:prompt});await click('.agent-task-view button[type="submit"]');
 await wait(()=>report.gateReached,'model received real image contents',35000);
 const produced=await wait(async()=>{const snap=await snapshot();const views=snap.items.filter(i=>i.type==='file_search'&&i.payload.nativeType==='imageView');return views.length===2?{snap,views}:null;},'real imageView projections',20000);
 check('two actual PNG results returned to native model transport',observed,2);
 check('actual ordered native paths retained',produced.views.map(i=>i.payload.input.file_path),paths);
 check('actual native items completed without fabricated status',produced.views.map(i=>[i.payload.status,i.terminal]),[['completed','completed'],['completed','completed']]);
 yes('separate native image items',produced.views[0].itemId!==produced.views[1].itemId);
 yes('working turn stays live without warning',produced.snap.run?.busy===true&&!produced.snap.items.some(i=>i.type==='system_notice'&&i.payload.code==='unknownNativeItem'));
 await openImageGroup();check('grouped two images in real running UI',await summaryPaths(),paths.map(p=>'查看了图片 '+p));
 await click('.agent-work-group[open] > .agent-work-row > summary',0,'查看了图片 '+paths[0]);
 await wait(()=>q(path=>[...document.querySelectorAll('.agent-work-group[open] > .agent-work-row[open] > pre')].some(e=>e.textContent===path),paths[0]),'actual full path expanded');
 yes('full path text; no image element or false warning',await q(()=>!document.querySelector('.agent-work-group img')&&!document.querySelector('.agent-system-notice.warning')));
 await shot('01-running');
 phase='complete and normal exit';
 release();await wait(async()=>{const s=await snapshot();return s.status==='completed'&&!s.run?.busy&&s.items.some(i=>i.type==='assistant_message'&&i.terminal==='completed'&&i.payload.text===final)},'actual native completion',35000);
 await wait(()=>q(text=>[...document.querySelectorAll('.agent-assistant')].some(e=>e.textContent.includes(text)),final),'final rendered');
 check('final reply intact',true,true);
 await wait(()=>q(()=>document.querySelector('.agent-work-head')?.getAttribute('aria-expanded')==='false'),'completed turn folds normal work');
 await quitIsolated();
 report.nativeItems=nativeImages().map(i=>({id:i.id,type:i.type,path:i.path,fields:Object.keys(i).sort()}));
 check('two genuine Codex ImageView native completions',report.nativeItems.map(i=>i.path.startsWith('file:')?fileURLToPath(i.path):i.path),paths);
 yes('each native item has unique ID',new Set(report.nativeItems.map(i=>i.id)).size===2);
 report.historyFixture=seedLegacyHistory();
 phase='reopen history';
 app=await openElectron({userData:data,executable,cwd:repo,env,inspectMain:true});report.reopenedIdentity=await identity();await place();
 await app.cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await app.waitFor('!!document.querySelector("[data-testid=nav-settings]")',20000,{navigation:true});
 await theme('深色','ydark');await selectTask();
 await wait(()=>q(text=>[...document.querySelectorAll('.agent-assistant')].some(e=>e.textContent.includes(text)),final),'saved final after restart');
 const historical=await snapshot();
 check('image item identities and paths survive restart',historical.items.filter(i=>i.type==='file_search'&&i.payload.nativeType==='imageView').map(i=>[i.itemId,i.payload.input.file_path]),produced.views.map(i=>[i.itemId,i.payload.input.file_path]));
 check('legacy raw warning payloads unchanged by renderer',historical.items.filter(i=>report.historyFixture.inserted.some(row=>row.itemId===i.itemId)).map(i=>i.payload),report.historyFixture.inserted.map(i=>i.payload));
 await click('.agent-work-head');await openImageGroup();
 check('historical hierarchy displays both paths',await summaryPaths(),paths.map(p=>'查看了图片 '+p));
 await click('.agent-system-notice.info > summary',0,legacyTitle);
 await wait(()=>q(()=>document.querySelector('.agent-system-notice.info[open] > pre')?.textContent.includes('未保存图片路径和次数')),'legacy explanatory detail');
 await click('.agent-system-notice.warning > summary',0,noticeTitle);
 check('only the genuinely unknown type is yellow',await q(()=>[...document.querySelectorAll('.agent-system-notice.warning > pre')].map(e=>e.textContent)),['futureNativeType']);
 yes('old image view notice neutral and no invented path/count',await q(()=>document.querySelector('.agent-system-notice.info[open] > pre')?.textContent==='旧版仅记录了条目类型，未保存图片路径和次数；这不是原生执行错误。'));
 yes('dark theme retained and original history present',await q(()=>document.documentElement.classList.contains('ydark')));
 await shot('02-dark-history');
 await quitIsolated();
 report.passed=true;
}catch(error){report.phase=phase;report.error=String(error.stack??error);console.error('FAILED',phase,report.error);if(app){try{await shot('failure');report.visible=await q(()=>document.body.innerText.slice(0,5000));report.observedSnapshot=await snapshot();}catch{}}}
finally{
 release();if(app){try{await quitIsolated();}catch(error){report.cleanupError=String(error);}}
 server.closeAllConnections();await new Promise(r=>server.close(r));report.serverError=serverError;report.ended=new Date().toISOString();
 report.passed=!!report.passed&&report.exits.length===2&&report.exits.every(e=>e.exit.code===0&&!e.exit.signal&&!e.errors.length)&&!serverError;
 writeFileSync(join(root,'result.json'),JSON.stringify(report,null,2)+'\n');console.log('COMPLETE',report.passed,join(root,'result.json'));if(!report.passed)process.exitCode=1;
}
