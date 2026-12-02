import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openElectron, pause } from '/Users/liubu/hx/4.uprxiao/SmartDD-bugfix/scripts/lib/electron-harness.mjs';
import { press } from '/Users/liubu/hx/4.uprxiao/SmartDD-bugfix/scripts/files/keyboard-ax-lib.mjs';
const repo='/Users/liubu/hx/4.uprxiao/SmartDD-bugfix',base='/private/tmp/willyou-mermaid-zoom-20261202-PM5scS';
const root=realpathSync(mkdtempSync(join(base,'app-run-'))),home=join(root,'home'),data=join(root,'data'),cwd=join(root,'project');
for(const d of [home,data,cwd,join(home,'.codex'),join(home,'.claude'),join(home,'.config')])mkdirSync(d,{recursive:true,mode:0o700});
const executable=realpathSync(join(repo,'release/mac-arm64/WillYou.app/Contents/MacOS/WillYou')),asar=join(executable,'../../Resources/app.asar');
const report={root,executable,asar:createHash('sha256').update(readFileSync(asar)).digest('hex'),checks:[],actions:[],requests:[],screenshots:[],started:new Date().toISOString(),layer:'Packaged Electron, local Codex CLI, deterministic loopback Responses and user-driven browser tab'};
console.log('EVIDENCE',root,report.asar);
for(const k of Object.keys(process.env))if(/(?:API_?KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|AUTH_SOCK)/i.test(k))delete process.env[k];
const env={HOME:home,SMARTDD_CLI_HOME:home,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),TMPDIR:root,XDG_CONFIG_HOME:join(home,'.config'),XDG_DATA_HOME:join(home,'.local/share'),XDG_CACHE_HOME:join(home,'.cache'),npm_config_cache:join(root,'npm-cache'),npm_config_offline:'true',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',ENABLE_TOOL_SEARCH:'false',NO_PROXY:'127.0.0.1,localhost',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',PATH:['/Users/liubu/.local/bin','/opt/homebrew/bin','/usr/local/bin','/usr/bin','/bin','/usr/sbin','/sbin',process.env.PATH].join(':')};
const model='chart-zoom-fixture',prompt='WY_CHART_ZOOM_20261202',browserUrl='http://127.0.0.1:3425/chart-browser';
let tall=['flowchart TD','A[收到申请并登记信息] --> B[分析业务需求与影响范围]','B --> C{基础信息是否齐全?}','C -->|是| D[校验并记录初始状态]','C -->|否| X[补充缺失信息]','X --> B','D --> E[生成处理计划]','E --> F[执行第一阶段]','F --> G[执行第二阶段]','G --> H[校验中间产物]','H --> I[发起用户评审]','I --> J[修正反馈问题]','J --> K[重新测试与复核]','K --> L[记录验收结果]','L --> M[提交归档]','M --> N[流程完成]'].join('\n');
let wide=['flowchart LR','A[读取记录] --> B[验证来源]','B --> C[匹配字段]','C --> D[收集数据]','D --> E[分析数据]','E --> F[合并报告]','F --> G[检查格式]','G --> H[检查错误]','H --> I[发布预览]','I --> J[收集反馈]','J --> K[最后复核]','K --> L[输出报告]'].join('\n');
const prefix='## 纵向审批流程\n\n```mermaid\n'+tall+'\n```\n\n## 横向数据流程\n\n```mermaid\n'+wide+'\n```\n',suffix='\n\nSTREAM-FINISHED-CHART-20261202',body=prefix+suffix;
let release,app,task,serverError;const gate=new Promise(r=>{release=r;});
const server=createServer(async(req,res)=>{
 try{
  if(req.method==='GET'&&req.url==='/chart-browser'){report.browserPageRequested=true;res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end('<!doctype html><title>Chart native view</title><body style="background:#f0f3ff;font:20px sans-serif"><h1 id="native-marker">独立测试网页</h1><p>Native browser fixture</p></body>');return;}
  if(req.method==='GET'&&req.url?.includes('/models')){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({data:[{id:model}]}));return;}
  if(req.method!=='POST'||!req.url?.includes('responses')){res.writeHead(404);res.end();return;}
  const chunks=[];for await(const part of req)chunks.push(part);
  const payload=JSON.parse(Buffer.concat(chunks).toString());assert.equal(payload.model,model);assert(JSON.stringify(payload.input).includes(prompt));
  report.requests.push({model:payload.model,at:new Date().toISOString()});assert.equal(report.requests.length,1);
  const id='r'+randomUUID(),itemId='m'+randomUUID();
  res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache'});
  const event=(type,value)=>res.write('event: '+type+'\ndata: '+JSON.stringify({type,...value})+'\n\n');
  event('response.created',{response:{id,status:'in_progress',output:[]}});
  event('response.output_item.added',{output_index:0,item:{id:itemId,type:'message',role:'assistant',status:'in_progress',content:[]}});
  event('response.output_text.delta',{item_id:itemId,output_index:0,content_index:0,delta:prefix});
  await gate;
  if(res.destroyed)return;
  event('response.output_text.delta',{item_id:itemId,output_index:0,content_index:0,delta:suffix});
  const item={id:itemId,type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text:body,annotations:[]}]};
  event('response.output_item.done',{output_index:0,item});
  event('response.completed',{response:{id,status:'completed',output:[item],usage:{input_tokens:1,output_tokens:1,total_tokens:2}}});res.end();
 }catch(e){serverError=String(e.stack??e);console.error('server',serverError);if(!res.headersSent)res.writeHead(500);res.end();}
});
const q=(fn,...args)=>app.evaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')');
const main=(fn,...args)=>app.mainEvaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')',{label:'zoom-isolated-observation'});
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
async function native(){
 return main(function(pid,userData,url){
  const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');if(process.pid!==pid||E.app.getPath('userData')!==userData)throw Error('identity');
  const win=E.BaseWindow.getAllWindows().find(w=>!w.isDestroyed()&&w.contentView.children.some(c=>c.webContents&&!c.webContents.isDestroyed()&&/\/out\/renderer\/index\.html(?:[?#]|$)/.test(c.webContents.getURL())));
  if(!win)return null;
  const list=win.contentView.children,shellIndex=list.findIndex(c=>c.webContents&&!c.webContents.isDestroyed()&&/\/out\/renderer\/index\.html(?:[?#]|$)/.test(c.webContents.getURL()));
  const browserIndex=list.findIndex(c=>c.webContents&&!c.webContents.isDestroyed()&&c.webContents.getURL()===url);
  if(browserIndex===-1)return null;
  const view=list[browserIndex],visible=typeof view.getVisible==='function'?view.getVisible():true;
  return {id:view.webContents.id,shellIndex,browserIndex,visible,bounds:view.getBounds(),front:visible&&browserIndex>shellIndex,loading:view.webContents.isLoading()};
 },app.processId,data,browserUrl);
}
async function openBrowser(){
 if(!await find('.agent-right-panel'))await click('.agent-task-head [title="打开右侧面板"]');
 if(!await find('[title="新建网页标签"]'))await click('[aria-label="打开面板"]');
 await click('[title="新建网页标签"]');
 await wait(()=>find('[aria-label="网页地址"]'),'browser address');
 await click('[aria-label="网页地址"]');
 await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:4,commands:['SelectAll']});
 await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:4});
 await app.cdp('Input.insertText',{text:browserUrl});
 await wait(()=>q(url=>document.activeElement===document.querySelector('[aria-label="网页地址"]')&&document.activeElement.value===url,browserUrl),'typed focused browser URL');await press(app,'Enter');
 return wait(async()=>{const state=await app.invoke('browser.snapshot',{taskId:task.taskId}),tab=state.tabs.find(t=>t.id===state.activeId);if(tab?.url!==browserUrl||tab.loading||tab.failure)return null;const n=await native();return n?.front&&!n.loading&&n.bounds.width>50&&n.bounds.height>50?n:null;},'visible real native web page',30000);
}
const snapshot=()=>app.invoke('agentTasks.snapshot',task.taskId);
const fullSel='.agent-mermaid-fullscreen',cardSel='.agent-mermaid';
async function geometry(full=false,i=0){
 return q((full,i)=>{
   const card=full?document.querySelector('.agent-mermaid-fullscreen'):[...document.querySelectorAll('.agent-mermaid')][i];
   const view=card?.querySelector('.diagram-viewport'),img=view?.querySelector('img'),label=card?.querySelector('.diagram-zoom-value'),r=card?.getBoundingClientRect(),ir=img?.getBoundingClientRect();
   if(!view||!img?.complete||!img.naturalWidth||!r)return null;
   return{zoom:label?.textContent,src:img.src,iw:ir.width,ih:ir.height,viewW:view.clientWidth,viewH:view.clientHeight,scrollW:view.scrollWidth,scrollH:view.scrollHeight,scrollX:view.scrollLeft,scrollY:view.scrollTop,card:{x:r.x,y:r.y,w:r.width,h:r.height},window:{w:innerWidth,h:innerHeight}};
 },full,i);
}
const measure=(full=false,i=0)=>wait(()=>geometry(full,i),full?'full image':'inline image '+i,25000);
async function scrollCard(i=0){await q(i=>{const e=[...document.querySelectorAll('.agent-mermaid')][i];e?.scrollIntoView({block:'start',behavior:'instant'});return !!e},i);}
async function control(scope,label,i=0){await click(scope+' [aria-label="'+label+'"]',i);}
async function dragModal(){
 const p=await q(()=>{const v=document.querySelector('.agent-mermaid-fullscreen .diagram-viewport'),r=v.getBoundingClientRect(),canDown=v.scrollHeight-v.clientHeight-v.scrollTop>50;return {x:r.x+r.width/2,y:r.y+r.height/2,delta:canDown?-110:110,before:v.scrollTop};});
 await identity();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',x:p.x,y:p.y,button:'left',buttons:1,clickCount:1});
 for(let n=1;n<=5;n++)await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y+p.delta*n/5,button:'left',buttons:1});
 await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:p.x,y:p.y+p.delta,button:'left',buttons:0,clickCount:1});
 return wait(async()=>{const g=await geometry(true);return Math.abs(g.scrollY-p.before)>20?g:null;},'real mouse pan',6000);
}
async function ensureFull(){
 const g=await measure(true);
 yes('modal fills the application window',g.card.w>=g.window.w-30&&g.card.h>=g.window.h-30);
 yes('whole original image fits both dimensions',g.iw<=g.viewW+1&&g.ih<=g.viewH+1);
 return g;
}
let phase='setup';
try{
 await new Promise((r,j)=>{server.once('error',j);server.listen(3425,'127.0.0.1',r);});
 app=await openElectron({userData:data,executable,cwd:repo,env,inspectMain:true});
 report.identity=await identity();report.window=await place();await app.cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await app.invoke('agents.refreshTools');const custom=await app.invoke('agents.customToolPath','codex','/Users/liubu/.local/bin/codex');assert(custom.tool?.installed);
 report.nativeVersion=custom.tool.version;
 const provider=await app.invoke('agents.saveProvider',{name:'Local diagram fixture',preset:'magpie',endpoints:{responses:'http://127.0.0.1:3425/v1',anthropic:'http://127.0.0.1:3425/'},models:[{id:model,name:model}]});
 const profile=await app.invoke('agents.save',{name:'Local chart Codex',toolId:custom.tool.id,source:'provider',providerId:provider.id,models:[model],defaultModel:model,isDefault:true});
 const project=await app.invoke('projects.create',{name:'Mermaid independent QA',aliases:[],description:'deterministic',rulesPath:null},[{label:'work',path:cwd}]);
 const title='Mermaid 长图缩放与全屏';task={...await app.invoke('agentTasks.create',{projectId:project.id,dirId:project.dirs[0].id,cwd,title,profileId:profile.id,model,tier:'ask'}),title,projectId:project.id};
 await app.cdp('Page.reload');await app.waitFor('!!document.querySelector("[data-testid=nav-settings]")',20000,{navigation:true});
 await theme('浅色','ylight');await selectTask();
 phase='native browser side panel';const beforeNative=await openBrowser();report.nativeBefore=beforeNative;yes('native page really foreground before dialog',beforeNative.front);
 phase='streaming chart';await click('.agent-task-view textarea');await app.cdp('Input.insertText',{text:prompt});await click('.agent-task-view button[type="submit"]');
 await wait(()=>q(()=>document.querySelectorAll('.agent-mermaid').length===2),'closed streaming diagrams',35000);
 await scrollCard(0);const tallFit=await measure();
 yes('tall inline graph fits width and scrolls within bounded height',tallFit.iw<=tallFit.viewW+1&&tallFit.ih>tallFit.viewH+10&&tallFit.viewH<=561);
 await shot('01-inline-light');
 await control(cardSel,'放大图表');const tallUp=await wait(async()=>{const g=await geometry();return g?.iw>tallFit.iw+1?g:null},'inline zoom in');yes('inline enlarges both dimensions',tallUp.ih>tallFit.ih);
 await control(cardSel,'缩小图表');const tallDown=await wait(async()=>{const g=await geometry();return g?.iw<tallUp.iw-1?g:null},'inline zoom out');yes('inline shrinks',tallDown.ih<tallUp.ih);
 await control(cardSel,'恢复适应宽度');await wait(async()=>{const g=await geometry();return Math.abs(g.iw-tallFit.iw)<2},'inline reset');
 await control(cardSel,'放大图表');const inlineManual=await wait(async()=>{const g=await geometry();return g.iw>tallFit.iw+1?g:null},'manual inline scale');
 phase='fullscreen fit and native overlay';await control(cardSel,'全屏查看图表');
 const fit=await ensureFull();check('uses same sanitized blob as inline',fit.src,inlineManual.src);
 const parked=await wait(async()=>{const n=await native();return n&&n.id===beforeNative.id&&!n.front?n:null},'same native view parked');report.nativeParked=parked;
 yes('fullscreen modal parks original browser',!parked.front);
 await shot('02-fullscreen-light-fit');
 for(let i=0;i<12;i++){const g=await geometry(true);if(g.scrollH>g.viewH+130)break;await control(fullSel,'放大图表');await wait(async()=>{const next=await geometry(true);return next.ih>g.ih+1?next:null},'full zoom step');}
 let fullZoom=await measure(true);yes('zoomed full diagram scrolls',fullZoom.scrollH>fullZoom.viewH+100);
 const panned=await dragModal();yes('drag actually pans oversized diagram',Math.abs(panned.scrollY-fullZoom.scrollY)>20);
 fullZoom=panned;await shot('03-fullscreen-light-zoom');
 await press(app,'Escape');await wait(()=>q(()=>!document.querySelector('.agent-mermaid-fullscreen')),'Esc closes modal');
 await wait(async()=>{const n=await native();return n?.front&&n.id===beforeNative.id?n:null},'same browser revealed');
 check('inline manual scale preserved on Esc',(await measure()).zoom,inlineManual.zoom);
 yes('Esc closed modal without stopping the running reply',(await snapshot()).run?.busy===true);
 phase='stream revision and dialog stability';await control(cardSel,'全屏查看图表');
 await ensureFull();await control(fullSel,'放大图表');const zoomBefore=await wait(async()=>{const g=await geometry(true);return g.ih>fit.ih+1?g:null},'full manual zoom');
 release();await wait(async()=>{const s=await snapshot();return s.status==='completed'&&!s.run?.busy&&s.items.some(i=>i.type==='assistant_message'&&i.terminal==='completed'&&i.payload.text===body)},'native final',35000);
 const zoomAfter=await measure(true);check('modal survives Markdown revision with same zoom',zoomAfter.zoom,zoomBefore.zoom);check('same SVG throughout streaming/final',zoomAfter.src,zoomBefore.src);
 await control(fullSel,'恢复适应窗口');const reset=await wait(async()=>{const g=await geometry(true);return g.ih<=g.viewH+1&&g.iw<=g.viewW+1?g:null},'full reset');yes('full fit reset restores whole diagram',reset.ih<=reset.viewH+1);
 await control(fullSel,'关闭全屏预览');await wait(()=>q(()=>!document.querySelector('.agent-mermaid-fullscreen')),'X closes modal');
 const restored=await wait(async()=>{const n=await native();return n?.front&&n.id===beforeNative.id?n:null},'original native tab restored');report.nativeRestored=restored;
 check('native browser retains exact original WebContents',restored.id,beforeNative.id);
 check('inline zoom remains after final and close',(await measure()).zoom,inlineManual.zoom);
 await wait(()=>q(()=>document.activeElement===document.querySelector('.agent-mermaid [aria-label="全屏查看图表"]')),'focus restored to current opener');
 phase='wide chart';
 await scrollCard(1);const wideFit=await measure(false,1);yes('horizontal diagram initially fits conversation width',wideFit.iw<=wideFit.viewW+1);
 await control(cardSel,'放大图表',1);const wideZoom=await wait(async()=>{const g=await geometry(false,1);return g.scrollW>g.viewW+5?g:null},'horizontal auto overflow');
 yes('horizontal overflow contained locally',wideZoom.scrollW>wideZoom.viewW);
 check('zooming second does not change first',(await measure()).zoom,inlineManual.zoom);
 await control(cardSel,'恢复适应宽度',1);
 await control(cardSel,'全屏查看图表',1);await ensureFull();await shot('04-wide-fullscreen');await control(fullSel,'关闭全屏预览');await wait(()=>q(()=>!document.querySelector('.agent-mermaid-fullscreen')),'wide modal closed');
 phase='dark historical chart';await theme('深色','ydark');await selectTask();await scrollCard(0);await measure();
 await control(cardSel,'全屏查看图表');await ensureFull();yes('dark scheme applies within dialog',await q(()=>document.documentElement.classList.contains('ydark')));
 await shot('05-fullscreen-dark');await control(fullSel,'关闭全屏预览');await wait(()=>q(()=>!document.querySelector('.agent-mermaid-fullscreen')),'dark modal closed');
 report.passed=true;
}catch(error){report.error=String(error.stack??error);report.phase=phase;console.error('FAILED',phase,report.error);if(app){try{await shot('failure');report.visible=await q(()=>document.body.innerText.slice(0,8000));}catch{}}}
finally{
 release();if(app){report.rendererErrors=app.rendererErrors;try{const id=await identity();try{await app.mainEvaluate(`(()=>{const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');if(process.pid!==${id.pid}||E.app.getPath('userData')!==${JSON.stringify(data)})throw Error('identity');setTimeout(()=>E.app.quit(),75);return true;})()`,{label:'zoom-quit'});}catch(e){report.quitRequestError=String(e);}report.exit=await app.waitForExit(20000);}catch(e){report.exitError=String(e);await app.crash().catch(()=>{});}writeFileSync(join(root,'app.log'),app.logs());}
 server.closeAllConnections();await new Promise(r=>server.close(r));report.serverError=serverError;report.ended=new Date().toISOString();report.passed=!!report.passed&&report.exit?.code===0&&!report.exit?.signal&&!report.rendererErrors?.length&&!serverError;
 writeFileSync(join(root,'result.json'),JSON.stringify(report,null,2)+'\n');console.log('COMPLETE',report.passed,join(root,'result.json'));if(!report.passed)process.exitCode=1;
}
