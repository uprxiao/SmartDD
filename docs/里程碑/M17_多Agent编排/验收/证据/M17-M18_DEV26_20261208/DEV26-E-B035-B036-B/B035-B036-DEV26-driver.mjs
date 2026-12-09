import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),pack=realpathSync(join(root,'..','DEV26-source')),
  executable=join(root,'..','DEV26-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(root,'..','DEV26-release/mac-arm64/WillYou.app/Contents/Resources/app.asar');
const out=join(root,process.argv[2]||'B035-B036-DEV26-actual-1');
assert(root.endsWith('/DEV26-E-B035-B036-B')&&root.startsWith('/private/tmp/willyou-bot-development.')&&!existsSync(out)&&existsSync(asar)&&existsSync(executable)&&out.startsWith(root+'/'));
const hashFile=p=>createHash('sha256').update(readFileSync(p)).digest('hex'),manifestPath=join(root,'..','DEV26-source-manifest.json');
assert.equal(hashFile(manifestPath),'54a9b760bb6ea067bb75887320e7b7ab73336d67324e0ae39a3015f9f4c71ca5');const manifest=JSON.parse(readFileSync(manifestPath,'utf8'));assert.equal(manifest.overlay.length+manifest.approvedAssets.length,317);assert.equal(manifest.approvedAssets.length,19);for(const e of [...manifest.overlay,...manifest.approvedAssets]){assert.equal(hashFile(join(pack,e.path)),e.sha256);assert.equal(hashFile(join(root,'fixture-source',e.path)),e.sha256);}
const broker=join(root,'..','DEV26-release/mac-arm64/WillYou.app/Contents/Resources/native/willyou-files'),identityBroker=join(root,'..','DEV26-release/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity');
assert.equal(hashFile(asar),'523cb31477f48e9ac56e2289667d2ade2f95e87af4159b377fbf6adf943b9111');assert.equal(hashFile(executable),'0c729ce963eaa67f7be19a4196060795473d7b2e38a2e3ef440fba8a7dc90c13');assert.equal(hashFile(broker),'870f4b99452aefa99a16ada9a5d28fc48b24a5b8b659b33fd7ff8a5270725ba3');assert.equal(hashFile(identityBroker),'5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080');
const prior=JSON.parse(readFileSync(join(root,'precheck.json'),'utf8'));for(const e of prior.prior)assert.equal(hashFile(join(root,'..',e.path)),e.sha256);
mkdirSync(out,{mode:0o700});
const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex'),result={schema:1,kind:'actual packaged UI, isolated local fixture, no native model/provider calls',startedAt:new Date().toISOString(),executable,asarSHA256:hashFile(asar),exeSHA256:hashFile(executable),sourceManifestSHA256:hashFile(manifestPath),nativeFilesSHA256:hashFile(broker),nativeIdentitySHA256:hashFile(identityBroker),priorEvidence:prior.prior,steps:[],launches:[],exits:[],rendererExceptions:[],nativeShortcutOperations:[],ipcNegativeReceipts:[]};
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
  // Real visible rect, including clipped long rows. Do not scroll/assign DOM here.
  let vl=Math.max(1,r.left),vr=Math.min(innerWidth-1,r.right),vt=Math.max(1,r.top),vb=Math.min(innerHeight-1,r.bottom);
  for(let p=el.parentElement;p;p=p.parentElement){const style=getComputedStyle(p),b=p.getBoundingClientRect();if(/hidden|clip|auto|scroll/.test(style.overflowX)){vl=Math.max(vl,b.left+p.clientLeft);vr=Math.min(vr,b.left+p.clientLeft+p.clientWidth);}if(/hidden|clip|auto|scroll/.test(style.overflowY)){vt=Math.max(vt,b.top+p.clientTop);vb=Math.min(vb,b.top+p.clientTop+p.clientHeight);}}
  const points=vr>vl&&vb>vt?[.5,.22,.78].flatMap(f=>[.5,.25,.75,.1].map(g=>[vl+(vr-vl)*g,vt+(vb-vt)*f])):[];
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
let normalClosed=false;const sql=(statement)=>{const db=join(userData,'smartdd.db');if(normalClosed)assert(!existsSync(db+'-wal')&&!existsSync(db+'-shm'));const raw=execFileSync('/usr/bin/sqlite3',['-readonly','-json',normalClosed?'file:'+db+'?mode=ro&immutable=1':db,statement],{encoding:'utf8',timeout:10000,maxBuffer:8*1024*1024});return raw.trim()?JSON.parse(raw):[];};
async function boot(label,data,home){
  instance++;userData=data;mkdirSync(data,{recursive:true,mode:0o700});mkdirSync(home,{recursive:true,mode:0o700});
  app=await openElectron({userData,executable,cwd:pack,inspectMain:true,env:{HOME:home,SMARTDD_CLI_HOME:home,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',SMARTDD_USER_DATA:userData,XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data'),XDG_CACHE_HOME:join(home,'cache'),HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1'}});
  const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()}))}})()",{label:'private-app-identity',synchronous:true});
  assert.equal(info.pid,app.processId);assert.equal(realpathSync(info.exec),realpathSync(executable));assert.equal(info.data,data);assert.equal(info.packaged,true);
  ownedTarget=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(ownedTarget.type,'page');assert(ownedTarget.url.startsWith('file:')&&ownedTarget.url.includes('/DEV26-release/mac-arm64/WillYou.app/Contents/Resources/app.asar/out/renderer/index.html'));ownedStart=execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();const isolated=await app.mainEvaluate("({home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,data:process.env.SMARTDD_USER_DATA})",{label:'private-isolated-env',synchronous:true});assert.deepEqual(isolated,{home,cliHome:home,data});result.launches.push({label,info,isolated,sourceTarget:ownedTarget,os:ownedStart,observedViewport:await app.evaluate('({width:innerWidth,height:innerHeight})')});save();
}
async function quit(label){
  if(!app)return;
  const current=app,identity=userData;
  let reqError=null,exit=null;
  try{await current.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(identity)+")throw Error('Own App only');setTimeout(()=>E.app.quit(),50);return true})()",{label:'private-normal-quit'});}catch(error){reqError=String(error);}
  try{exit=await current.waitForExit(25000);}catch(error){reqError=(reqError||'')+String(error);await current.close();}
  writeFileSync(join(out,'instance-'+instance+'.log'),current.logs(),{mode:0o600});
  result.exits.push({label,requestError:reqError,exit,rendererErrors:current.rendererErrors});
  await current.close();app=undefined;save();assert.equal(exit?.code,0,'original isolated normal exit failed');assert.equal(exit?.signal,null);normalClosed=true;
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
  const env={...process.env,HOME:join(root,'fixture-home'),SMARTDD_CLI_HOME:join(root,'fixture-home'),TMPDIR:process.env.TMPDIR,XDG_CONFIG_HOME:join(root,'fixture-config'),XDG_CACHE_HOME:join(root,'fixture-cache'),WILLYOU_TEST_CACHE_DIR:join(root,'fixture-cache'),ELECTRON_RUN_AS_NODE:'1',WY_B035_ROOT:root,WY_B035_ORIGIN:origin};
  const args=[vitest,'run','src/main/core/bots/formal-b035-b036-dev26-private.test.ts','--reporter=default','--reporter=json','--outputFile.json='+join(root,'fixture-result.json'),'--maxWorkers=1'];
  result.fixtureCommand={electron,args,cwd:fixtureSource,fixtureSourceHash:sha(readFileSync(join(fixtureSource,'src/main/core/bots/formal-b035-b036-dev26-private.test.ts'))),noProvider:true};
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
const shellKey=async(key,code,windowsVirtualKeyCode,modifiers=0)=>{await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key,code,windowsVirtualKeyCode,modifiers});await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode,modifiers});};
const shellType=async(value)=>{
  const symbols={' ':['Space',32,0],'/':['Slash',191,0],'.':['Period',190,0],'=':['Equal',187,0],'_':['Minus',189,8],'$':['Digit4',52,8],'-':['Minus',189,0]};
  for(const ch of value){
    const [code,vk,modifiers]=symbols[ch]??(/^[a-zA-Z]$/.test(ch)?['Key'+ch.toUpperCase(),ch.toUpperCase().charCodeAt(0),ch===ch.toUpperCase()?8:0]:/^[0-9]$/.test(ch)?['Digit'+ch,ch.charCodeAt(0),0]:[]);
    assert(code,'unsupported fixture shell key '+ch);
    await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key:ch,code,windowsVirtualKeyCode:vk,modifiers});
    await app.cdp('Input.dispatchKeyEvent',{type:'char',key:ch,code,text:ch,unmodifiedText:ch,windowsVirtualKeyCode:vk,modifiers});
    await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',key:ch,code,windowsVirtualKeyCode:vk,modifiers});
  }
  await shellKey('Enter','Enter',13);
};
const consoleText=()=>app.evaluate('document.querySelector("[data-testid=agent-terminal] .xterm-rows")?.innerText??""');
const terminalFocus=async()=>{
  await app.waitFor('Boolean(document.querySelector("[data-testid=agent-terminal] .xterm-rows"))&&!document.querySelector(".agent-terminal-opening")',15000);
  const bounds=await app.evaluate("(()=>{const t=document.querySelector('[data-testid=agent-terminal]'),surface=t?.querySelector('.xterm-screen');return {terminal:t?.getBoundingClientRect().toJSON(),surface:surface?.getBoundingClientRect().toJSON(),viewport:{width:innerWidth,height:innerHeight},focus:document.hasFocus()}})()");
  assert(bounds.terminal.bottom<=bounds.viewport.height+1&&bounds.surface.height>10&&bounds.surface.bottom<=bounds.viewport.height+2,JSON.stringify(bounds));
  await assertOwned();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});result.pageFocusEmulationOnlyForPTY=true;await click(by('[data-testid=agent-terminal] .xterm-screen'));
  await app.waitFor("document.activeElement?.classList.contains('xterm-helper-textarea')",5000);
  return bounds;
};
const shellPid=async()=>{
  await terminalFocus();await shellType('echo WY_PTY_PID=$$');
  const raw=await until(consoleText,v=>/WY_PTY_PID=\d+/.test(v),'actual shell PID printed');
  const pid=Number([...raw.matchAll(/WY_PTY_PID=(\d+)/g)].at(-1)[1]);assert(Number.isInteger(pid)&&pid>1&&pid!==app.processId);
  const identity=execFileSync('/bin/ps',['-p',String(pid),'-o','pid=,ppid=,comm='],{encoding:'utf8',timeout:5000}).trim();
  const chain=[];let p=pid;
  for(let i=0;i<6&&p>1&&p!==app.processId;i++){const raw=execFileSync('/bin/ps',['-p',String(p),'-o','ppid='],{encoding:'utf8',timeout:5000}).trim();chain.push(p);p=Number(raw);}
  assert.equal(p,app.processId,'only the shell descended from this exact isolated App');
  const cwd=execFileSync('/usr/sbin/lsof',['-a','-p',String(pid),'-d','cwd','-Fn'],{encoding:'utf8',timeout:8000}).trim();
  await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});return {pid,identity,chain,cwd};
};
const stableBusiness=['tasks','agent_tasks','bot_works','bot_requirement_revisions','bot_work_runs','bot_operation_evidence','bot_artifacts','bot_artifact_versions','agent_turns','agent_items','capability_runs'];
function business(){return {counts:counts(),hashes:Object.fromEntries(stableBusiness.map(t=>[t,sha(Buffer.from(JSON.stringify(sql('SELECT * FROM '+t+' ORDER BY rowid'))))]))};}
let baseline,ptyRef=null;
const identityView=s=>({projectId:s.projectId,taskId:s.taskId,activeId:s.activeId,tabs:s.tabs.map(t=>({id:t.id,url:t.url,title:t.title,profileId:t.profileId,loading:t.loading})),notice:s.notice});
const captureOwners=async(A,B)=>({a:identityView(await browserState(A)),b:identityView(await browserState(B)),savedA:savedTabs(A),savedB:savedTabs(B),native:(await nativePages()).sort((a,b)=>a.id-b.id),httpCount:requests.length,business:business()});
async function rejectSelection(t,id,kind){
 // This is the explicit defensive I negative contract against two test-only
 // pages and the existing trusted UI method, not a UI action substitute, and
 // no untrusted access attempt, automation flag, external endpoint or data.
 await assertOwned();assert([fixture.scopes[0].taskId,fixture.scopes[1].taskId].includes(t.taskId));assert(pageMap.has(id));let message=null;try{await app.invoke('browser.select',{taskId:t.taskId,tabId:id});}catch(e){message=String(e);}
 const receipt={kind,method:'browser.select',scope:{taskId:t.taskId,projectId:t.projectId},originalTestPageId:id,actualError:message,layer:'I actual trusted renderer IPC / actual BrowserService.workspace',at:new Date().toISOString()};result.ipcNegativeReceipts.push(receipt);save();assert(message&&message.includes('本任务没有这个网页标签'),'expected explicit scoped closed/foreign page lookup rejection, stop if unexpectedly accepted');return receipt;
}
async function ensureAOriginalTab(A,a1){await click(scope(A));await wait(by('.agent-task-view:not(.loading)'));const visible=await until(activeBrowser,v=>v.some(x=>x.taskId===A.taskId&&x.pageId===a1.tab.id),'actual original A owner surface');assert.equal(visible.length,1);return visible;}
async function browserNegative(A,B,a1,b1){assert.notEqual(A.taskId,B.taskId);assert.notEqual(A.projectId,B.projectId);assert.notEqual(a1.tab.id,b1.tab.id);const pre=await captureOwners(A,B);assert.equal(pre.a.activeId,a1.tab.id);assert.equal(pre.b.activeId,b1.tab.id);assert.equal(pre.native.length,2);assert.equal(pre.httpCount,2);const cross=await rejectSelection(A,b1.tab.id,'reject other real owner B page under A');const after=await captureOwners(A,B);assert.deepEqual(after,pre,'foreign rejected exact legitimate A/B/native/persistence/business unchanged');const actualB=await nativeDOM(b1.native,b1.tab.url);await shot('B035-other-owner-rejected-no-visible-switch');return {before:pre,receipt:cross,after,actualLegitimateB:actualB};}
async function staleAndLast(A,B,a1,b1){const beforeB=identityView(await browserState(B)),beforeBStore=savedTabs(B),beforeBPage=await nativeDOM(b1.native,b1.tab.url);const visible=await ensureAOriginalTab(A,a1);const controlsBefore=await app.evaluate("Array.from(document.querySelectorAll('[data-testid=agent-workspace-panel-header] button')).filter(e=>e.getClientRects().length).map(e=>({title:e.title,aria:e.getAttribute('aria-label')}))");const closed=await closeTab(A,a1.tab.id,'B031-B035-original-last-A');assert.equal(closed.after.activeId,null);assert.equal(closed.after.tabs.length,0);assert.equal(closed.persisted.tabs.length,0);await until(activeBrowser,v=>!v.some(x=>x.pageId===a1.tab.id),'actual closed last original browser page removed');const controlsAfter=await app.evaluate("Array.from(document.querySelectorAll('[data-testid=agent-workspace-panel-header] button')).filter(e=>e.getClientRects().length).map(e=>({title:e.title,aria:e.getAttribute('aria-label')}))");await shot('B031-last-website-tab-actual-closed');
 const pre=await captureOwners(A,B);assert.equal(pre.a.tabs.length,0);assert(!pre.native.some(p=>p.id===a1.native.id));assert(pre.native.some(p=>p.id===b1.native.id));assert.equal(pre.httpCount,2);const stale=await rejectSelection(A,a1.tab.id,'same real owner A previously closed exact page');const after=await captureOwners(A,B);assert.deepEqual(after,pre,'closed page ref rejected without recreation or owner change');assert.deepEqual(after.b,beforeB);assert.deepEqual(after.savedB,beforeBStore);await click(scope(B));await wait(by('.agent-task-view:not(.loading)'));const retained=await until(activeBrowser,v=>v.some(x=>x.taskId===B.taskId&&x.pageId===b1.tab.id),'real original unaffected B owner/page still visible');assert.equal(retained.length,1);const originalB=await nativeDOM(b1.native,b1.tab.url);assert.deepEqual(originalB,beforeBPage);assert.equal(requests.length,2);await shot('B035-unaffected-legitimate-B-after-closed-and-other-ref-rejected');return {visible,controlsBefore,controlsAfter,closed,receipt:stale,pre,after,retained,originalB,noStalePageRecreated:true};}
const drawer=()=>by('[data-testid=agent-terminal]'),drawerShown=()=>app.evaluate('Boolean(document.querySelector("[data-testid=agent-terminal]")?.getClientRects().length)');
async function realMainFocus(){await assertOwned();const code="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');const expectedURL="+JSON.stringify(ownedTarget.url)+";const windows=E.BaseWindow.getAllWindows().filter(w=>!w.isDestroyed());const win=windows.find(w=>w.contentView.children.some(v=>v.webContents&&!v.webContents.isDestroyed()&&v.webContents.getURL()===expectedURL));const contents=win?.contentView.children.find(v=>v.webContents&&!v.webContents.isDestroyed()&&v.webContents.getURL()===expectedURL)?.webContents;return {hasExactMain:!!win&&!!contents,mainFocused:!!win?.isFocused()&&!!contents?.isFocused(),nativeWindowFocused:!!win?.isFocused(),nativeContentsFocused:!!contents?.isFocused(),mainVisible:!!win?.isVisible(),pid:process.pid,url:contents?.getURL()};})()";const value=await app.mainEvaluate(code,{label:'actual-native-main-window-focus',synchronous:true});assert.equal(value.pid,app.processId);assert.equal(value.url,ownedTarget.url);assert(value.hasExactMain&&value.mainVisible);return value;}
async function nativeShortcut(seq,expectedShown){
 await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});const before=await drawerShown();assert.equal(before,!expectedShown);await assertOwned();const file='native-shortcut-'+seq,req={sequence:seq,pid:app.processId,executable,userData:data,HOME:home,sourceTarget:ownedTarget,ownedStart,expectedKey:'ctrl+grave',beforeDrawer:before,expectedAfterDrawer:expectedShown,declaredAt:new Date().toISOString(),expiresAt:new Date(Date.now()+85000).toISOString(),actualFocusEmulation:false};writeFileSync(join(out,file+'-ready.json'),JSON.stringify(req,null,2)+'\n',{mode:0o600});result.nativeShortcutOperations.push({state:'await-focus-and-native-key',request:req,focusSamples:[]});let rec=result.nativeShortcutOperations.at(-1);save();console.log('NATIVE_SHORTCUT_READY '+JSON.stringify({seq,pid:req.pid,key:req.expectedKey,expectedAfterDrawer:expectedShown}));let focusSince=null,armed=false;const deadline=Date.now()+85000;
 do{const focus=await realMainFocus(),shown=await drawerShown(),at=Date.now();rec.focusSamples.push({at:new Date(at).toISOString(),focus:focus.mainFocused,drawer:shown});if(focus.mainFocused){if(focusSince===null)focusSince=at;if(!armed&&at-focusSince>=3000){armed=true;rec.stableFocusMs=at-focusSince;writeFileSync(join(out,file+'-focus-stable.json'),JSON.stringify({pid:req.pid,stableFocusMs:rec.stableFocusMs,actualFocus:focus,drawer:shown,armedAt:new Date(at).toISOString()},null,2)+'\n',{mode:0o600});save();}}else{if(armed){rec.state='stopped-focus-lost';save();throw Error('actual focused native window lost focus after stable guard; stop and do not re-raise');}focusSince=null;}
  if(shown!==before){assert(armed&&focus.mainFocused,'drawer changed before stable real focus');assert.equal(shown,expectedShown);const receipt={...req,observedAfter:shown,actualFocus:focus,stableFocusMs:rec.stableFocusMs,settledAt:new Date().toISOString(),noCDPShortcutInput:true};rec.state='observed-pass';rec.receipt=receipt;writeFileSync(join(out,file+'-settled.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600});save();return receipt;}await pause(200);
 }while(Date.now()<deadline);rec.state='observed-fail-timeout';save();throw Error('actual native shortcut was not observed in bounded gate; stop, no synthetic shortcut substitute');
}
async function actualTerminal(A){await chooseWork(A,A.work);if(await drawerShown())await click(by('[data-testid=bot-titlebar-actions] button[title^="底部终端抽屉"]'));await app.waitFor('!Boolean(document.querySelector("[data-testid=agent-terminal]")?.getClientRects().length)',10000);
 const opened=await nativeShortcut(1,true);await terminalFocus();await shellType('pwd');await until(consoleText,v=>v.includes(A.root),'actual selected project pwd');await shellType('cat README.md');const raw=await until(consoleText,v=>v.includes('B036-PHYSICAL-PROJECT-A-MARKER'),'actual harmless file bytes from correct physical project');ptyRef=await shellPid();assert(ptyRef.cwd.includes(A.root));assert(!ptyRef.cwd.includes(fixture.scopes[1].root));await shot('B036-native-key-opened-exact-physical-pty');result.ptyFirst={opened,raw,pty:ptyRef};save();
 const hid=await nativeShortcut(2,false);const still=execFileSync('/bin/ps',['-p',String(ptyRef.pid),'-o','pid=,ppid=,comm='],{encoding:'utf8',timeout:5000}).trim();assert.equal(still,ptyRef.identity);const hidingCwd=execFileSync('/usr/sbin/lsof',['-a','-p',String(ptyRef.pid),'-d','cwd','-Fn'],{encoding:'utf8',timeout:8000}).trim();assert.equal(hidingCwd,ptyRef.cwd);await shot('B036-native-key-hid-kept-own-pty');
 const reopened=await nativeShortcut(3,true);const same=await shellPid();assert.equal(same.pid,ptyRef.pid);assert.equal(same.identity,ptyRef.identity);assert.equal(same.cwd,ptyRef.cwd);await shot('B036-native-key-reopened-same-physical-pty');await assertUnchangedCounts();return {opened,hid,reopened,first:ptyRef,hidden:{identity:still,cwd:hidingCwd},reopenedPTY:same,actualTerminalText:raw,noAgentNativeRuns:true,focusEmulatedOnlyForBackgroundPTY:true};}
async function closeOwnPTY(){if(!app||!ptyRef)return;await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});if(await drawerShown()){await click(by('[data-testid=agent-terminal] button[title="关闭终端"]'));await app.waitFor('!document.querySelector("[data-testid=agent-terminal]")',10000);}let exiting=false;const end=Date.now()+9000;while(Date.now()<end){try{execFileSync('/bin/ps',['-p',String(ptyRef.pid),'-o','pid='],{encoding:'utf8',timeout:1000});}catch{exiting=true;break;}await pause(150);}result.ptyNormalClose={pid:ptyRef.pid,exited:exiting};save();assert(exiting,'exact private PTY must exit after original actual close button');}
try{
 await listenFixture();prepareFixture();await boot('DEV26 exact owner/closed page I and real system PTY shortcut',data,home);app.onCDP('Runtime.exceptionThrown',event=>{result.rendererExceptions.push({at:new Date().toISOString(),description:event.exceptionDetails?.exception?.description});save();});await app.cdp('Runtime.enable');const [A,B]=fixture.scopes;baseline=business();result.fixtureBaseline=baseline;assert.deepEqual(baseline.counts,fixture.counts);save();let a1,b1;
 const readyA=await record('B035-fixture-actual-owner-A','actual existing A task via own Work group link creates genuine isolated local browser page (precondition for direct stale/other reference checks)',async()=>{a1=await openActualLink(A,A.work,'原型网页 A',A.url,'B035-DEV26-A');return a1;});
 const readyB=await record('B035-fixture-actual-owner-B','actual existing B task via own Work group link creates independent genuine local page, not duplicate prior same-url test',async()=>{b1=await openActualLink(B,B.work,'原型网页 B',B.url,'B035-DEV26-B');assert.notEqual(a1.tab.id,b1.tab.id);assert.notEqual(a1.native.id,b1.native.id);return b1;});
 if(readyA&&readyB){const denied=await record('B035-step4-other-owner-actual-trusted-IPC','actual defensive scoped other known test page lookup rejected by trusted IPC and BrowserService; both owners/URLs/native IDs/persisted state unchanged',()=>browserNegative(A,B,a1,b1));if(denied)await record('B035-step4-closed-ref-and-B031-last-real-web-tab','actual last A page closes via original UI with native WebContents removed; same live owner closed page ref explicitly rejected via trusted IPC; legal B browser remains exact and visible',()=>staleAndLast(A,B,a1,b1));else result.boundaryStoppedAfterUnexpectedOtherOwnerResult=true;}
 if(readyA&&readyB&&!result.boundaryStoppedAfterUnexpectedOtherOwnerResult){await record('B036-real-native-ctrl-grave-and-physical-PTY','actual real system Ctrl+grave open/hide/reopen, exact owned PTY PID and physical project cwd; no synthetic shortcut',()=>actualTerminal(A));if(ptyRef&&await drawerShown())await record('B036-real-owned-PTY-close','actual UI close of original exact re-opened PTY exits only owned process',async()=>{await closeOwnPTY();return result.ptyNormalClose;});}
 result.beforeExitBusiness=business();assert.deepEqual(result.beforeExitBusiness,baseline);result.finalCounts=counts();await quit('DEV26 exact isolated browser/PTY normal exit');result.postExitBusiness=business();assert.deepEqual(result.postExitBusiness,baseline);result.businessUnchanged=true;if(ptyRef){let absent=false;try{execFileSync('/bin/ps',['-p',String(ptyRef.pid),'-o','pid='],{encoding:'utf8',timeout:1000});}catch{absent=true;}result.ptyAbsentAfterAppNormalExit={pid:ptyRef.pid,absent};assert(absent,'only exact private prior PTY must have exited');}save();
}catch(error){result.fatal=String(error);result.stack=error.stack;if(error.electronStartupLogs)writeFileSync(join(out,'startup-error.log'),error.electronStartupLogs,{mode:0o600});if(error.electronStartupProcess)result.startupProcess=error.electronStartupProcess;if(app)try{await shot('fatal');}catch{};if(app)try{await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});if(ptyRef&&await drawerShown())await closeOwnPTY();await quit('fatal isolated normal cleanup');}catch(e){result.cleanupError=String(e);}}
finally{if(server){const receipt={wasListening:server.listening,origin};await new Promise((resolve,reject)=>{server.close(e=>e?reject(e):resolve());server.closeAllConnections();});receipt.listeningAfter=server.listening;result.serverClose=receipt;}result.requests=requestLog();result.finishedAt=new Date().toISOString();save();console.log(JSON.stringify({out,steps:result.steps.map(s=>({id:s.id,state:s.state,message:s.message})),fatal:result.fatal,ipcNegatives:result.ipcNegativeReceipts,nativeShortcut:result.nativeShortcutOperations.map(x=>x.state),ptyNormalClose:result.ptyNormalClose,serverClose:result.serverClose,requests:result.requests.length,exits:result.exits,businessUnchanged:result.businessUnchanged},null,2));if(result.fatal||result.steps.some(s=>s.state!=='observed-pass')||!result.businessUnchanged)process.exitCode=1;}
