import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),pack=realpathSync(join(root,'..','DEV14a-source')),
  executable=join(root,'..','DEV14a-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(root,'..','DEV14a-release/mac-arm64/WillYou.app/Contents/Resources/app.asar');
const out=join(root,process.argv[2]||'B066-run-1');
assert(root.endsWith('/DEV14a-E-B')&&root.startsWith('/private/tmp/willyou-bot-development.')&&!existsSync(out)&&existsSync(asar)&&existsSync(executable)&&out.startsWith(root+'/'));
assert.equal(createHash('sha256').update(readFileSync(asar)).digest('hex'),'b93e1de1cd0ba0cfb09e092a9199b48a83309ec61ef0a8155bd64b677249563a');
mkdirSync(out,{mode:0o700});
const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex'),result={schema:1,kind:'actual packaged UI, isolated local fixture, no native model/provider calls',startedAt:new Date().toISOString(),executable,asarSHA256:sha(readFileSync(asar)),steps:[],launches:[],exits:[]};
let app,instance=0,userData,ownedTarget=null,ownedStart=null;result.inputs=[];
async function assertOwned(){assert(app&&ownedTarget);const current=await app.cdp('Target.getTargetInfo');assert.equal(current.targetInfo.targetId,ownedTarget.targetId);assert.equal(current.targetInfo.url,ownedTarget.url);assert.equal(execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),ownedStart);assert.equal(await app.evaluate('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))'),true);}
const save=()=>writeFileSync(join(out,'result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});
function expression(fn,...args){const source='('+fn.toString()+')('+args.map(a=>JSON.stringify(a)).join(',')+')';new Function('return '+source);return source;}
function locate(spec){
  const text=el=>(el.textContent||'').trim();
  let els=Array.from(document.querySelectorAll(spec.selector));
  if(spec.text!==undefined)els=els.filter(el=>spec.prefix?text(el).startsWith(spec.text):text(el)===spec.text);
  if(spec.label!==undefined)els=els.filter(el=>(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===spec.label);
  els=els.filter(el=>el.getClientRects().length&&el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0);
  const el=els[spec.index??0];if(!el)return {found:false,count:els.length};
  const r=el.getBoundingClientRect(),cx=r.x+r.width/2,cy=r.y+r.height/2,x=cx,y=cy;
  // A real clickable point in the currently clipped control is enough:
  // never assign scrollTop or DOM input values.
  const points=[.5,.22,.78].flatMap(f=>[.5,.25,.75].map(g=>[r.x+r.width*g,r.y+r.height*f]));
  for(const [x,y] of points){
    const hit=document.elementFromPoint(x,y);
    if(x>=1&&x<innerWidth-1&&y>=1&&y<innerHeight-1&&hit&&(el===hit||el.contains(hit))){
      const style=getComputedStyle(el);let visible=style.visibility==='visible'&&Number(style.opacity)>0;
      for(let p=el.parentElement;visible&&p;p=p.parentElement)if(Number(getComputedStyle(p).opacity)===0)visible=false;
      return {found:true,clickable:visible&&!el.disabled,x,y,hover:!visible,count:els.length,text:text(el).slice(0,250),value:el.value,checked:el.checked,tag:el.tagName};
    }
  }
  let scroll=el.parentElement;
  while(scroll){const s=getComputedStyle(scroll);if(/auto|scroll/.test(s.overflowY)&&scroll.scrollHeight>scroll.clientHeight+1)break;scroll=scroll.parentElement;}
  scroll=scroll||document.scrollingElement;
  if(!scroll)return {found:true,clickable:false,reason:'visibility'};
  const b=scroll.getBoundingClientRect(),left=Math.max(0,b.left),right=Math.min(innerWidth,b.right),top=Math.max(0,b.top),bottom=Math.min(innerHeight,b.bottom);
  const sx=(left+right)/2,sy=(top+bottom)/2;
  return {found:true,clickable:false,scroll:{x:sx,y:sy,delta:y<top+46?-Math.max(110,Math.min(600,top-y+100)):y>bottom-46?Math.max(110,Math.min(600,y-bottom+100)):y>sy?Math.min(220,Math.max(75,r.bottom-sy)):-Math.min(220,Math.max(75,sy-r.top))},count:els.length,text:text(el).slice(0,250),reason:'occluded or offscreen'};
}
const by=(selector,text,extra={})=>({selector,...(text===undefined?{}:{text}),...extra});
const button=(text,scope='')=>by(scope+' button',text);
const field=(label,tag='input',scope='')=>({selector:scope+' label '+tag,label});
const has=spec=>app.evaluate(expression(locate,spec)).then(x=>x.found);
async function click(spec){
  const end=Date.now()+12_000;let last;
  while(Date.now()<end){
    last=await app.evaluate(expression(locate,spec));
    if(last.clickable){
      await assertOwned();result.inputs.push({instance,kind:'click',spec,actual:last,target:ownedTarget.targetId});
      await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});
      await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:last.x,y:last.y});
      await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:last.x,y:last.y});return last;
    }
    if(last.hover){await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});}
    if(last.scroll?.delta){await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:last.scroll.x,y:last.scroll.y,deltaX:0,deltaY:last.scroll.delta});}
    await pause(120);
  }
  throw Error('UI control unavailable '+JSON.stringify(spec)+' last='+JSON.stringify(last));
}
async function input(spec,value){
  await click(spec);
  const active=await app.evaluate(expression(function(s){const el=document.activeElement;return !!el&&(el.tagName==='INPUT'||el.tagName==='TEXTAREA')&&el.matches(s.selector)&&(s.label===undefined||(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===s.label);},spec));
  assert(active,'actual input focus not acquired');
  // Chromium background text input: use native editor selectAll command
  // carried on a real CDP key event, then observe ACTUAL selection first.
  const selection=()=>app.evaluate('({len:document.activeElement.value.length,start:document.activeElement.selectionStart,end:document.activeElement.selectionEnd})');
  await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',modifiers:4,key:'a',code:'KeyA',windowsVirtualKeyCode:65,nativeVirtualKeyCode:0,commands:['selectAll']});
  await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',modifiers:4,key:'a',code:'KeyA',windowsVirtualKeyCode:65,nativeVirtualKeyCode:0});
  let selected=await selection();
  if(selected.start!==0||selected.end!==selected.len){
    // Pure page caret movement; do not write DOM selection/value.
    await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Home',code:'Home',windowsVirtualKeyCode:36,commands:['moveToBeginningOfDocument']});
    await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',modifiers:8,key:'End',code:'End',windowsVirtualKeyCode:35,commands:['moveToEndOfDocumentAndModifySelection']});
    await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',modifiers:8,key:'End',code:'End',windowsVirtualKeyCode:35});
    selected=await selection();
  }
  assert.equal(selected.start,0,'actual text select start');assert.equal(selected.end,selected.len,'actual text select end');
  if(value===''){for(const type of ['rawKeyDown','keyUp'])await app.cdp('Input.dispatchKeyEvent',{type,key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});}else await app.cdp('Input.insertText',{text:value});
  const got=await app.evaluate(expression(locate,spec));assert.equal(got.value,value);
}

const accessible=(label,scope='')=>by(scope+' button[aria-label='+JSON.stringify(label)+']');
const tab=text=>by('button[role=tab]',text);
async function goLibrary(){await click(by('[data-testid=nav-bots]'));await wait(by('[data-testid=bot-library]'));}
async function goProjectBots(id){await click(by('[data-testid=nav-home]'));const row='[data-testid=sidebar-project][data-project-id='+JSON.stringify(id)+']';
  await wait(by(row));await click(by(row+' [data-testid=sidebar-project-more]'));await click(by('[data-testid=sidebar-project-bots]'));await expectText('团队');
}
async function until(fn,expected,label){
  let value;const start=Date.now();do{value=await fn();if(expected(value))return value;await pause(100);}while(Date.now()-start<10000);
  throw Error('actual state timeout '+label+': '+JSON.stringify(value));
}
async function wait(spec,ms=12_000){await app.waitFor('('+expression(locate,spec)+').found===true',ms);}
async function expectText(text){await app.waitFor('document.body.innerText.includes('+JSON.stringify(text)+')',12_000);}
async function shot(name){await app.screenshot(join(out,name+'.png'));}
const sql=(statement)=>JSON.parse(execFileSync('/usr/bin/sqlite3',['-readonly','-json',join(userData,'smartdd.db'),statement],{encoding:'utf8',timeout:10000}));
async function boot(label,data,home){
  instance++;userData=data;mkdirSync(data,{recursive:true,mode:0o700});mkdirSync(home,{recursive:true,mode:0o700});
  app=await openElectron({userData,executable,cwd:pack,inspectMain:true,env:{HOME:home,SMARTDD_CLI_HOME:home,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',SMARTDD_USER_DATA:userData,XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data'),XDG_CACHE_HOME:join(home,'cache'),HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1'}});
  const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()}))}})()",{label:'private-app-identity',synchronous:true});
  assert.equal(info.pid,app.processId);assert.equal(realpathSync(info.exec),realpathSync(executable));assert.equal(info.data,data);assert.equal(info.packaged,true);
  ownedTarget=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(ownedTarget.type,'page');assert(ownedTarget.url.startsWith('file:')&&ownedTarget.url.includes('/DEV14a-release/mac-arm64/WillYou.app/Contents/Resources/app.asar/out/renderer/index.html'));ownedStart=execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();const isolated=await app.mainEvaluate("({home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,data:process.env.SMARTDD_USER_DATA})",{label:'private-isolated-env',synchronous:true});assert.deepEqual(isolated,{home,cliHome:home,data});result.launches.push({label,info,isolated,sourceTarget:ownedTarget,os:ownedStart,observedViewport:await app.evaluate('({width:innerWidth,height:innerHeight})')});save();
}
async function quit(label){
  if(!app)return;
  const current=app,identity=userData;
  let reqError=null,exit=null;
  try{await current.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(identity)+")throw Error('Own App only');setTimeout(()=>E.app.quit(),50);return true})()",{label:'private-normal-quit'});}catch(error){reqError=String(error);}
  try{exit=await current.waitForExit(25000);}catch(error){reqError=(reqError||'')+String(error);await current.close();}
  writeFileSync(join(out,'instance-'+instance+'.log'),current.logs(),{mode:0o600});
  result.exits.push({label,requestError:reqError,exit,rendererErrors:current.rendererErrors});
  await current.close();app=undefined;save();assert.equal(exit?.code,0,'original isolated normal exit failed');assert.equal(exit?.signal,null);
}
async function record(id,label,fn){
  try{const details=await fn();result.steps.push({id,label,state:'observed-pass',details});save();return true;}
  catch(error){result.steps.push({id,label,state:'observed-fail',message:String(error),stack:error.stack});if(app)try{await shot('failure-'+result.steps.length);}catch{};save();return false;}
}
async function reveal(spec){let last;const end=Date.now()+10000;while(Date.now()<end){last=await app.evaluate(expression(locate,spec));if(last.clickable)return last;const scroll=await app.evaluate(expression(function(s){const matches=[...document.querySelectorAll(s.selector)].filter(el=>s.text===undefined|| (s.prefix?(el.textContent||'').trim().startsWith(s.text):(el.textContent||'').trim()===s.text));const target=matches.filter(el=>s.label===undefined||(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===s.label)[s.index??0];if(!target)return null;const chain=[];for(let p=target.parentElement;p;p=p.parentElement){const cs=getComputedStyle(p);if(/auto|scroll/.test(cs.overflowY)&&p.scrollHeight>p.clientHeight+2)chain.push(p);}chain.reverse();for(let n=0;n<chain.length;n++){const p=chain[n],goal=chain[n+1]??target,b=p.getBoundingClientRect(),t=goal.getBoundingClientRect(),vl=Math.max(1,b.left),vr=Math.min(innerWidth-1,b.right),vt=Math.max(1,b.top),vb=Math.min(innerHeight-1,b.bottom);if(vr<=vl||vb<=vt)continue;let delta=0;if(t.top>vb-50)delta=Math.min(500,Math.max(80,t.top-vb+100));else if(t.bottom<vt+50)delta=-Math.min(500,Math.max(80,vt-t.bottom+100));else if(n===chain.length-1&&(t.bottom>vb-8||t.top<vt+8))delta=t.top<vt+8?-Math.min(400,vt-t.top+70):Math.min(400,t.bottom-vb+70);if(!delta)continue;if(delta>0&&p.scrollTop>=p.scrollHeight-p.clientHeight-2||delta<0&&p.scrollTop<=1)continue;const xs=[.08,.18,.5,.8].map(f=>vl+(vr-vl)*f), ys=[.1,.35,.6,.85].map(f=>vt+(vb-vt)*f);for(const x of xs)for(const y of ys){const hit=document.elementFromPoint(x,y);if(!hit||!(p===hit||p.contains(hit)))continue;let nearest;for(let q=hit;q&&p.contains(q);q=q.parentElement){if(chain.includes(q)){nearest=q;break;}}if(nearest===p)return {x,y,delta,host:p.className,top:p.scrollTop,view:[vl,vt,vr,vb],goal:[t.left,t.top,t.right,t.bottom]};}}
 return null;},spec));if(!scroll)break;await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:scroll.x,y:scroll.y,deltaX:0,deltaY:scroll.delta});result.inputs.push({kind:'actual group/doc wheel',instance,scroll,target:ownedTarget.targetId});await pause(100);}
 throw Error('actual nested scroll target still not visible '+JSON.stringify({spec,last}));}
async function clickRevealed(spec){await reveal(spec);return click(spec);}
const data=join(root,'browser-data'),home=join(out,'home'),fixtureSource=join(root,'fixture-source');
const pageTitle='B035 同名真实本地原型';
const served={'/scope-a/prototype':'A 的独立真实DOM原件','/scope-b/prototype':'B 的独立真实DOM原件','/same/prototype':'两个任务共同同一URL的真实DOM原件','/draft/prototype':'无owner的网页本不应访问'};
let server,origin,fixture;
const requests=[];
const checkpoint=(label,details)=>{result.checkpoints??=[];result.checkpoints.push({label,details});save();};
async function listenFixture(){
  server=createServer((req,res)=>{
    const path=req.url??'',marker=served[path];const receipt={at:new Date().toISOString(),method:req.method,path,host:req.headers.host,peer:req.socket.remoteAddress,status:marker?200:404};
    requests.push(receipt);
    // No auth, scripts, links, cookies, redirects, or external resources. Only static test data on exact loopback.
    if(!marker||req.method!=='GET'){res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'});return res.end('not a fixture page');}
    const html='<!DOCTYPE html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>'+pageTitle+'</title></head><body style="font-family:system-ui;padding:36px;background:#f4fffb;color:#17483d"><main id="b035-local-marker"><h1>'+marker+'</h1><p>Actual isolated local HTML · '+path+'</p></main></body></html>';
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"});res.end(html);
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');const a=server.address();assert(a&&typeof a==='object'&&a.address==='127.0.0.1');origin='http://127.0.0.1:'+a.port;result.server={address:a.address,port:a.port,origin,contentMarkers:served};save();
}
function prepareFixture(){
  const electron=realpathSync(join(fixtureSource,'node_modules/electron/dist/Electron.app/Contents/MacOS/Electron')),vitest=realpathSync(join(fixtureSource,'node_modules/vitest/vitest.mjs'));
  const env={...process.env,HOME:join(root,'fixture-home'),SMARTDD_CLI_HOME:join(root,'fixture-home'),TMPDIR:join(root,'fixture-tmp'),XDG_CONFIG_HOME:join(root,'fixture-config'),XDG_CACHE_HOME:join(root,'fixture-cache'),WILLYOU_TEST_CACHE_DIR:join(root,'fixture-cache'),ELECTRON_RUN_AS_NODE:'1',WY_B035_ROOT:root,WY_B035_ORIGIN:origin};
  const args=[vitest,'run','src/main/core/bots/formal-b035-e-private.test.ts','--reporter=default','--reporter=json','--outputFile.json='+join(root,'fixture-result.json'),'--maxWorkers=1'];
  result.fixtureCommand={electron,args,cwd:fixtureSource,fixtureSourceHash:sha(readFileSync(join(fixtureSource,'src/main/core/bots/formal-b035-e-private.test.ts'))),noProvider:true};
  try{const stdout=execFileSync(electron,args,{cwd:fixtureSource,env,encoding:'utf8',timeout:65000,stdio:['ignore','pipe','pipe']});writeFileSync(join(root,'fixture-output.txt'),stdout);result.fixtureCommand.exit=0;}
  catch(e){writeFileSync(join(root,'fixture-output.txt'),String(e.stdout??'')+'\n'+String(e.stderr??'')+'\n'+String(e));result.fixtureCommand.exit=e.status??null;throw e;}
  fixture=JSON.parse(readFileSync(join(root,'prepared.json'),'utf8'));assert.equal(fixture.data,data);assert.equal(fixture.origin,origin);assert.equal(fixture.scopes.length,2);assert.equal(fixture.counts.agent_tasks,2);assert.equal(fixture.counts.bot_work_runs,0);
  const vr=JSON.parse(readFileSync(join(root,'fixture-result.json'),'utf8'));assert.equal(vr.numPassedTests,1);assert.equal(vr.numFailedTests,0);result.fixture=fixture;save();
}
const scope=(task)=>by('[data-testid=sidebar-agent-task][data-task-id='+JSON.stringify(task.taskId)+']');
const workRow=(title)=>by('.wy-bot-work-list .wy-bot-row-link',title,{prefix:true});
const requestLog=()=>JSON.parse(JSON.stringify(requests));
const browserState=t=>app.invoke('browser.snapshot',{taskId:t.taskId});
const activeBrowser=async()=>app.evaluate("([...document.querySelectorAll('.bw-workspace[data-browser-task][data-browser-page]')].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().width>0).map(e=>({taskId:e.dataset.browserTask,pageId:e.dataset.browserPage,rect:{x:e.getBoundingClientRect().x,y:e.getBoundingClientRect().y,width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height}})))");
function counts(){return Object.fromEntries(Object.keys(fixture.counts).map(k=>[k,sql('SELECT count(*) n FROM '+k)[0].n]));}
function savedTabs(t){
  const rows=sql("SELECT key,value FROM app_settings WHERE key='browserWorkspace.v1:"+t.taskId+"'");
  return rows.length?JSON.parse(rows[0].value):{tabs:[],closed:[],activeId:null};
}
async function assertUnchangedCounts(){assert.deepEqual(counts(),fixture.counts);}
async function ensureSidebar(){
  // Actual observed sidebar can be collapsed only by layout; no navigation store write.
  if(!(await has(by('[data-testid=sidebar-project]'))))await click(by('[data-testid=nav-home]'));
  await wait(by('[data-testid=sidebar-project]'));
}
async function openTeam(t){
  await ensureSidebar();await click(by('[data-testid=sidebar-bot-group]',t.teamName));await wait(by('[data-testid=bot-group]'));await expectText(t.teamName);
}
async function chooseWork(t,w){await openTeam(t);await clickRevealed(workRow(w.requirement.title));await expectText(w.requirement.title);await wait(by('[data-testid=bot-requirement-card]'));}
async function maybeCloseRight(){const c=by('button[title="收起右侧面板"]');if(await has(c)){const d=await app.evaluate(expression(locate,c));if(d.clickable)await click(c);}}
const nativePages=async()=>{
  await assertOwned();
  const script="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron'),u="+JSON.stringify(origin)+";return E.webContents.getAllWebContents().filter(w=>!w.isDestroyed()&&w.getURL().startsWith(u+'/')).map(w=>({id:w.id,url:w.getURL(),title:w.getTitle(),type:w.getType(),loading:w.isLoading()}));})()";
  return await app.mainEvaluate(script,{label:'actual-native-local-pages',synchronous:true});
};
async function nativeDOM(page,url){
  await assertOwned();assert(url.startsWith(origin+'/'));
  const script="(async()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron'),w=E.webContents.fromId("+Number(page.id)+");if(!w||w.isDestroyed()||w.getURL()!=="+JSON.stringify(url)+")throw Error('Not the exact isolated loopback document');return {id:w.id,url:w.getURL(),title:w.getTitle(),data:await w.executeJavaScript("+JSON.stringify("({title:document.title,url:location.href,marker:document.querySelector('#b035-local-marker h1')?.textContent,content:document.querySelector('#b035-local-marker')?.innerText,ready:document.readyState})")+",true)};})()";
  const r=await app.mainEvaluate(script,{label:'exact-local-page-readonly-dom',timeoutMs:10000});assert.equal(r.id,page.id);assert.equal(r.url,url);assert.equal(r.title,pageTitle);assert.equal(r.data.url,url);assert.equal(r.data.title,pageTitle);assert.equal(r.data.ready,'complete');assert.equal(r.data.marker,served[new URL(url).pathname]);return r;
}
async function localScreenshot(page,url,name){
  await assertOwned();const script="(async()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron'),w=E.webContents.fromId("+Number(page.id)+");if(!w||w.isDestroyed()||w.getURL()!=="+JSON.stringify(url)+")throw Error('Not exact local doc');const im=await w.capturePage();return {width:im.getSize().width,height:im.getSize().height,base64:im.toPNG().toString('base64')};})()";
  const r=await app.mainEvaluate(script,{label:'actual-local-page-png',timeoutMs:10000});assert(r.width>0&&r.height>0);const p=join(out,name+'.png');writeFileSync(p,Buffer.from(r.base64,'base64'));return {path:p,width:r.width,height:r.height,sha:sha(readFileSync(p))};
}
const pageMap=new Map();
async function awaitNewPage(t,url,beforeTabs,beforeNative,name){
  const state=await until(()=>browserState(t),s=>s.activeId&&s.tabs.some(tab=>tab.id===s.activeId&&tab.url===url&&!tab.loading&&tab.title===pageTitle&&!beforeTabs.some(b=>b.id===tab.id)&&!tab.failure),'actual owner state new loaded local tab');
  assert.equal(state.taskId,t.taskId);assert.equal(state.projectId,t.projectId);const exact=state.tabs.find(x=>x.id===state.activeId);const rendered=await until(activeBrowser,v=>v.some(x=>x.taskId===t.taskId&&x.pageId===exact.id&&x.rect.width>0),'actual renderer browser viewport exact task/page');
  assert.deepEqual(rendered.map(x=>[x.taskId,x.pageId]),[[t.taskId,exact.id]]);
  const native=await until(nativePages,v=>v.some(p=>p.url===url&&!p.loading&&p.title===pageTitle&&!beforeNative.some(x=>x.id===p.id)),'actual new Electron WebContents read-only');
  const page=native.filter(p=>p.url===url&&!p.loading&&p.title===pageTitle&&!beforeNative.some(x=>x.id===p.id));assert.equal(page.length,1);const dom=await nativeDOM(page[0],url);
  pageMap.set(exact.id,{owner:t.taskId,nativeId:page[0].id,url});
  const persisted=await until(()=>savedTabs(t),v=>v.tabs.some(p=>p.id===exact.id&&p.url===url),'actual persisted browser owner/page');
  const screenshot=await localScreenshot(page[0],url,name+'-native');await shot(name+'-shell');await assertUnchangedCounts();
  return {taskId:t.taskId,projectId:t.projectId,tab:exact,native:dom,viewport:rendered,persisted:savedTabs(t),screenshot};
}
async function openActualLink(t,w,text,url,name){
  await chooseWork(t,w);await maybeCloseRight();
  const beforeTabs=(await browserState(t)).tabs,beforeNative=await nativePages(),beforeCounts=counts();
  assert.deepEqual(beforeCounts,fixture.counts);await clickRevealed(by('a[data-bot-link]',text));
  const receipt=await awaitNewPage(t,url,beforeTabs,beforeNative,name);return receipt;
}
async function closeTab(t,id,name){const state=await browserState(t),tab=state.tabs.find(x=>x.id===id);assert(tab);const row=await app.evaluate(expression(function(url){const a=[...document.querySelectorAll('.agent-surface-tab')].filter(e=>e.querySelector('[data-browser-url]')?.dataset.browserUrl===url);return a.length;},tab.url));assert.equal(row,1,'exact unique current tab URL in owner');
 const sel=by('.agent-surface-tab:has(button[data-browser-url='+JSON.stringify(tab.url)+']) button[aria-label^="关闭网页"]');await clickRevealed(sel);
 const after=await until(()=>browserState(t),v=>!v.tabs.some(x=>x.id===id),'actual closed original page id');const persisted=await until(()=>savedTabs(t),v=>v.closed.some(x=>x.id===id)&&!v.tabs.some(x=>x.id===id),'persist original closed tab');
 const mapped=pageMap.get(id);assert(mapped);await until(nativePages,v=>!v.some(p=>p.id===mapped.nativeId),'actual WebContents closed');
 await shot(name+'-closed');await assertUnchangedCounts();return {after,persisted,closedNative:mapped.nativeId};
}
try{
 await listenFixture();prepareFixture();
 await boot('DEV14a private browser routes',data,home);
 const [A,B]=fixture.scopes;assert.deepEqual(counts(),fixture.counts);
 await record('B035-no-owner','actual unaccepted draft with legal local URL but no provable owner; no browser creation or work/run/task',async()=>{
  await chooseWork(A,A.noOwner);await maybeCloseRight();const before=[await browserState(A),await browserState(B)],native=await nativePages(),log0=requestLog();
  assert(before.every(x=>x.tabs.length===0));assert.equal(native.length,0);await clickRevealed(by('a[data-bot-link]','合法本地项目原型'));
  await expectText('当前草案/消息没有可核的项目浏览器 owner');await expectText('不创建临时 Task 或 Run');const after=[await browserState(A),await browserState(B)];assert(after.every(x=>!x.tabs.length));assert.deepEqual(await nativePages(),native);assert(!requests.some(r=>r.path==='/draft/prototype'));await assertUnchangedCounts();await shot('B035-no-owner-blocked');
  return {document:A.noOwner.requirement.id,owner:null,before,after,nativeCount:native.length,serverRequestsBefore:log0.length,serverRequestsAfter:requests.length,counts:counts(),boundary:'actual product correctly blocked ownerless draft; legal ownerless project browser positive remains unimplemented'};
 });
 let a1,b1,ac,bc;
 const okA=await record('B035-owner-A','actual Work A UI opens its exact local original web link, real task/project/page/DOM and no new execution',async()=>{a1=await openActualLink(A,A.work,'原型网页 A',A.url,'B035-A');return a1;});
 const okB=await record('B035-owner-B','actual second independent project/task Work B opens same-title but distinct URL/DOM and exact browser page',async()=>{b1=await openActualLink(B,B.work,'原型网页 B',B.url,'B035-B');if(a1)assert(a1.tab.id!==b1.tab.id&&a1.native.id!==b1.native.id);return b1;});
 if(okA&&okB){
 await record('B035-identical-url-two-owners','actual switch Work/task and open exact common URL in both owners, not cross-use; independent browser identity',async()=>{
  ac=await openActualLink(A,A.work,'完全相同URL网页 A',A.common,'B035-A-common');bc=await openActualLink(B,B.work,'完全相同URL网页 B',B.common,'B035-B-common');assert.equal(ac.tab.url,bc.tab.url);assert.equal(ac.native.data.marker,bc.native.data.marker);assert.notEqual(ac.tab.id,bc.tab.id);assert.notEqual(ac.native.id,bc.native.id);
  const sa=await browserState(A),sb=await browserState(B);assert(sa.tabs.some(x=>x.id===a1.tab.id)&&sa.tabs.some(x=>x.id===ac.tab.id));assert(sb.tabs.some(x=>x.id===b1.tab.id)&&sb.tabs.some(x=>x.id===bc.tab.id));assert(!sa.tabs.some(x=>sb.tabs.some(y=>y.id===x.id)));
  await click(scope(A));await wait(by('.agent-task-view:not(.loading)'));const pageA=await until(activeBrowser,v=>v.some(x=>x.taskId===A.taskId&&x.pageId===ac.tab.id),'existing task A original browser panel');
  await click(scope(B));await wait(by('.agent-task-view:not(.loading)'));const pageB=await until(activeBrowser,v=>v.some(x=>x.taskId===B.taskId&&x.pageId===bc.tab.id),'existing task B original browser panel');assert.equal(pageA.length,1);assert.equal(pageB.length,1);await shot('B035-switch-ordinary-B');await assertUnchangedCounts();
  return {a:ac,b:bc,owners:{a:{task:sa.taskId,pages:sa.tabs.map(x=>x.id)},b:{task:sb.taskId,pages:sb.tabs.map(x=>x.id)}},pageA,pageB,noCookieIsolationClaim:true};
 });
 if(ac&&bc){
 await record('B035-close-reopen','actual ordinary-task browser closes exact original common page and reopens from true native-browser menu, new page ID not old, other owner untouched',async()=>{
  await click(scope(A));await wait(by('.agent-task-view:not(.loading)'));await until(activeBrowser,v=>v.some(x=>x.taskId===A.taskId&&x.pageId===ac.tab.id),'A common selected before close');
  const preOther=await browserState(B),closed=await closeTab(A,ac.tab.id,'B035-A-common');
  const still=await until(activeBrowser,v=>v.some(r=>r.taskId===A.taskId&&r.pageId===a1.tab.id),'remaining A tab visible');
  const nativeBefore=await nativePages(),beforeTabs=closed.after.tabs;
  await click(by('button[aria-label="浏览器菜单"]'));await click(by('[role=menuitem]','重开关闭的标签'));const reopened=await awaitNewPage(A,A.common,beforeTabs,nativeBefore,'B035-A-common-reopened');assert.notEqual(reopened.tab.id,ac.tab.id);assert(!reopened.persisted.tabs.some(x=>x.id===ac.tab.id));
  const other=await browserState(B);assert.deepEqual(other.tabs.map(x=>({id:x.id,url:x.url})),preOther.tabs.map(x=>({id:x.id,url:x.url})));
  // Read-only retained owner snapshots: closed old ID absent from A, B pages never present in A; no forged cross-scope controller input.
  await assertUnchangedCounts();return {closed,remaining:still,reopened,otherUnchanged:other.tabs.map(x=>x.id),closedRefAbsent:true,crossOwnerRefAbsent:true};
 });
 }
 await record('B035-expired-origin','actual archive original task via its exact sidebar UI then click original retained Work webpage; explicit invalid origin denial before any new page or run',async()=>{
  await click(by('[data-testid=nav-home]'));await ensureSidebar();const ar=by('.agent-sidebar-row:has(button[data-testid="sidebar-agent-task"][data-task-id='+JSON.stringify(B.taskId)+']) button[aria-label="归档"]');await click(ar);
  await until(()=>sql("SELECT archived_at FROM agent_tasks WHERE task_id='"+B.taskId+"'")[0]?.archived_at,v=>v!==null&&v!==undefined,'actual archived original task');
  const beforeLog=requests.length,beforeNative=await nativePages();await chooseWork(B,B.work);await maybeCloseRight();await clickRevealed(by('a[data-bot-link]','原型网页 B'));await expectText('原文件/网页所属任务已失效');await assertUnchangedCounts();await shot('B035-expired-origin-blocked');
  const afterNative=await nativePages();assert(afterNative.every(p=>beforeNative.some(q=>q.id===p.id)));assert.equal(requests.filter(r=>r.path==='/scope-b/prototype').length,requestLog().slice(0,beforeLog).filter(r=>r.path==='/scope-b/prototype').length);
  return {archivedTask:B.taskId,originalWork:B.work.id,blocked:true,noNewPage:true,counts:counts(),retainedWork:true,boundary:'expired origin via real UI; foreign/closed arbitrary page ref not injected outside available safe UI'};
 });
 }
 result.finalCounts=counts();await quit('browser group normal exit');
}catch(error){result.fatal=String(error);result.stack=error.stack;if(error.electronStartupLogs)writeFileSync(join(out,'startup-error.log'),error.electronStartupLogs,{mode:0o600});if(error.electronStartupProcess)result.startupProcess=error.electronStartupProcess;if(app)try{await shot('fatal');}catch{};if(app)try{await quit('fatal cleanup');}catch(e){result.cleanupError=String(e);}}
finally{
 if(server){const receipt={wasListening:server.listening,origin};await new Promise((resolve,reject)=>{server.close(e=>e?reject(e):resolve());server.closeAllConnections();});receipt.listeningAfter=server.listening;result.serverClose=receipt;}
 result.requests=requestLog();result.finishedAt=new Date().toISOString();save();console.log(JSON.stringify({out,steps:result.steps.map(s=>({id:s.id,label:s.label,state:s.state,message:s.message})),fatal:result.fatal,fixtureCommand:result.fixtureCommand,serverClose:result.serverClose,requestCount:result.requests.length,launches:result.launches.length,exits:result.exits},null,2));if(result.fatal||result.steps.some(s=>s.state!=='observed-pass'))process.exitCode=1;
}
