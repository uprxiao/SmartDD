import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),pack=realpathSync(join(root,'..','DEV17-source')),
  executable=join(root,'..','DEV17-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(root,'..','DEV17-release/mac-arm64/WillYou.app/Contents/Resources/app.asar');
const out=join(root,process.argv[2]||'B034-history-targeted');
assert(root.endsWith('/DEV17-E-B034-root')&&root.startsWith('/private/tmp/willyou-bot-development.')&&!existsSync(out)&&existsSync(asar)&&existsSync(executable)&&out.startsWith(root+'/'));
assert.equal(createHash('sha256').update(readFileSync(asar)).digest('hex'),'74d1744dc3bc652743320da2cbf9ad9a18cc464afdbd2ea22e8228276510ab9b');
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
  await app.cdp('Input.insertText',{text:value});
  const got=await app.evaluate(expression(locate,spec));assert.equal(got.value,value);
}
let nativeCount=0;
async function infoForSelect(spec,value){
  return await app.evaluate(expression(function(s,v){let arr=[...document.querySelectorAll(s.selector)].filter(el=>s.label===undefined||(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===s.label);const el=arr[s.index??0];if(!el)return null;const r=el.getBoundingClientRect();return {current:el.value,label:el.getAttribute('aria-label')??el.closest('label')?.querySelector(':scope > span')?.textContent,options:[...el.options].map(o=>({value:o.value,text:o.textContent,disabled:o.disabled})),disabled:el.matches(':disabled'),rect:{x:r.x,y:r.y,width:r.width,height:r.height}};},spec,value));
}
async function selectValue(spec,value){
  const old=await until(()=>infoForSelect(spec,value),v=>v?.options.some(o=>o.value===value),'actual select option '+JSON.stringify(spec));
  if(old.current===value)return old;
  assert(!old.disabled&&!old.options.find(o=>o.value===value).disabled);
  // Read-only selector + physical page wheel to ensure a visible target.  Exact native
  // accessibility menu interaction is performed by the assigned human-equivalent CUA tool.
  let point;const deadline=Date.now()+12000;
  while(Date.now()<deadline){point=await app.evaluate(expression(locate,spec));if(point.clickable)break;if(point.scroll?.delta){await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:point.scroll.x,y:point.scroll.y,deltaX:0,deltaY:point.scroll.delta});}await pause(120);}
  assert(point?.clickable,'native select target not visible');
  await assertOwned();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});
  const ready={sequence:++nativeCount,pid:app.processId,pidIdentity:ownedStart,target:ownedTarget,data:userData,app:executable,spec,before:old,visiblePoint:point,desired:old.options.find(o=>o.value===value),state:'ready',at:new Date().toISOString()};
  result.nativeRequests??=[];result.nativeRequests.push(ready);save();
  writeFileSync(join(out,'native-request.json'),JSON.stringify(ready,null,2)+'\n');
  console.log('NATIVE_READY '+JSON.stringify({sequence:ready.sequence,label:old.label,value:ready.desired.value,text:ready.desired.text,pid:ready.pid}));
  // Native foreground is not emulated or reacquired after a loss, and no programmatic value assignment.
  const end=Date.now()+95000;let got=old;
  while(Date.now()<end){if(existsSync(join(out,'native-stop-'+ready.sequence)))break;await assertOwned();got=await infoForSelect(spec,value);if(got?.current===value)break;await pause(200);}
  ready.after=got;ready.state=got?.current===value?'committed':'failed';ready.finishedAt=new Date().toISOString();save();writeFileSync(join(out,'native-request.json'),JSON.stringify(ready,null,2)+'\n');
  assert.equal(got?.current,value,'native real option did not commit');return got;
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
  ownedTarget=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(ownedTarget.type,'page');assert(ownedTarget.url.startsWith('file:')&&ownedTarget.url.includes('/DEV17-release/mac-arm64/WillYou.app/Contents/Resources/app.asar/out/renderer/index.html'));ownedStart=execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();const isolated=await app.mainEvaluate("({home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,data:process.env.SMARTDD_USER_DATA})",{label:'private-isolated-env',synchronous:true});assert.deepEqual(isolated,{home,cliHome:home,data});result.launches.push({label,info,isolated,sourceTarget:ownedTarget,os:ownedStart,observedViewport:await app.evaluate('({width:innerWidth,height:innerHeight})')});save();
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
const fixture=JSON.parse(readFileSync(join(root,'B034-original-fixture.json'),'utf8'));
assert.equal(fixture.userData,realpathSync(join(root,'..','DEV12-E-B','files-data')));assert(Object.values(fixture.safety).every(n=>n===0));assert(fixture.rootA.startsWith(fixture.originalData+'/')&&fixture.rootB.startsWith(fixture.originalData+'/'));result.fixture=fixture;result.checkpoints=[];const checkpoint=(label,value)=>{result.checkpoints.push({label,value});save();};const data=fixture.userData,home=join(out,'files-home');
const row=(rel,base=fixture.rootA)=>by('[role=treeitem][data-file-path='+JSON.stringify(join(base,rel))+']');const rootButton=()=>by('.fw-root-folder');const fileScope=()=>by('[data-testid=file-workspace]');
async function key(key,code,vk,modifiers=0){await assertOwned();for(const type of ['rawKeyDown','keyUp'])await app.cdp('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:vk,modifiers});result.inputs.push({instance,kind:'key',key,code,target:ownedTarget.targetId});}
async function resize(width,height){const identity=userData;const actual=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(identity)+")throw Error('Only own window');const ws=E.BaseWindow.getAllWindows().filter(w=>w.isVisible());if(ws.length!==1)throw Error('Unknown private window count');ws[0].setSize("+width+","+height+");return ws[0].getContentBounds()})()",{label:'owned-test-geometry',synchronous:true});await app.waitFor('Math.abs(innerWidth-'+actual.width+')<30&&Math.abs(innerHeight-'+actual.height+')<70',5000);return {requested:{width,height},actual,viewport:await app.evaluate('({width:innerWidth,height:innerHeight})')};}
async function ensureSidebar(){const project=by('[data-testid=sidebar-project][data-project-id=\"project\"]');if(await has(project))return;
  // At narrow width project file panel's documented CSS hides sidebar. Perform the ordinary visible close, then navigate.
  const projectFiles=by('[data-testid=project-files][aria-pressed=\"true\"]');if(await has(projectFiles)){await click(projectFiles);await wait(project);return;}
  const close=by('button[title=\"收起右侧面板\"]');if(await has(close)){await click(close);if(await has(project))return;}
  await click(by('button[title=\"显示/隐藏侧边栏\"]'));await wait(project);
}
async function setTheme(theme){const want=theme==='light'?'ylight':'ydark';const current=()=>app.evaluate('document.documentElement.className');if((await current()).split(' ').includes(want))return {className:await current(),changed:false};await ensureSidebar();const p='[data-testid=sidebar-project][data-project-id="project"]';await click(by(p+' [data-testid=sidebar-project-more]'));await click(by('[data-testid=sidebar-project-edit]'));await wait(by('[data-testid=project-files]'));await click(by('button[title="主题"]'));await app.waitFor('document.documentElement.classList.contains('+JSON.stringify(want)+')',6000);return {className:await current(),changed:true};}
async function showGroup(name=fixture.teamName){await ensureSidebar();await click(by('[data-testid=sidebar-bot-group]',name));await wait(by('[data-testid=bot-group]'));await expectText(name);}
async function showTask(){await ensureSidebar();await click(by('[data-testid=sidebar-agent-task][data-task-id='+JSON.stringify(fixture.ordinaryTask)+']'));await wait(by('.agent-task-view:not(.loading)'));}
async function openFiles(){if(!await has(fileScope()))await click(by('button[title="打开右侧面板"]'));await wait(fileScope());await wait(rootButton());}
async function actualAttribute(spec,name){return app.evaluate(expression((s,n)=>document.querySelector(s.selector)?.getAttribute(n),spec,name));}
async function selectRoot(path){await openFiles();if(await actualAttribute(rootButton(),'title')!==path){await click(by('[aria-label="文件目录来源"]'));await click(by('[role=menuitem][title='+JSON.stringify(path)+']'));await app.waitFor('document.querySelector(".fw-root-folder")?.title==='+JSON.stringify(path),6000);}assert.equal(await actualAttribute(rootButton(),'title'),path);if(await actualAttribute(rootButton(),'aria-expanded')!=='true')await click(rootButton());}
async function expand(rel,base=fixture.rootA){const r=row(rel,base);await wait(r);if(await actualAttribute(r,'aria-expanded')!=='true')await click(r);assert.equal(await actualAttribute(r,'aria-expanded'),'true');}
async function clearFilter(){const spec=by('[aria-label="筛选文件"]');const value=await app.evaluate('document.querySelector("[aria-label=筛选文件]")?.value');if(value){await click(spec);await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',modifiers:4,key:'a',code:'KeyA',windowsVirtualKeyCode:65,commands:['selectAll']});await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',modifiers:4,key:'a',code:'KeyA',windowsVirtualKeyCode:65});await key('Backspace','Backspace',8);await app.waitFor('document.querySelector("[aria-label=筛选文件]").value===""',5000);}}
async function mouseAt(spec,context=false){await assertOwned();const loc=await app.evaluate(expression(locate,spec));assert(loc.clickable,JSON.stringify({spec,loc}));await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:loc.x,y:loc.y});if(context){for(const type of ['mousePressed','mouseReleased'])await app.cdp('Input.dispatchMouseEvent',{type,x:loc.x,y:loc.y,button:'right',clickCount:1});}result.inputs.push({instance,kind:context?'right-click':'hover',spec,actual:loc,target:ownedTarget.targetId});return loc;}
async function treeSnapshot(){return app.evaluate(expression(function(root,rels){const el=document.querySelector('[data-testid=file-workspace]'),tree=el?.querySelector('.fw-tree'),b=tree?.getBoundingClientRect();const css=(e,keys)=>{const s=getComputedStyle(e);return Object.fromEntries(keys.map(k=>[k,s[k]]));};const take=(r)=>{if(!r)return null;const label=r.querySelector('.fw-tree-name')??r.querySelector(':scope > span:last-child'),rect=r.getBoundingClientRect(),lr=label?.getBoundingClientRect(),icons=[...r.querySelectorAll(':scope > svg')].map(x=>({width:x.getBoundingClientRect().width,height:x.getBoundingClientRect().height,class:x.getAttribute('class'),shape:x.innerHTML,style:css(x,['color','stroke','strokeWidth','flexShrink'])}));return {name:label?.textContent,level:r.getAttribute('aria-level'),expanded:r.getAttribute('aria-expanded'),selected:r.getAttribute('aria-selected'),row:css(r,['height','lineHeight','fontFamily','fontSize','fontWeight','color','backgroundColor','borderTopColor','borderBottomColor','borderTopWidth','borderLeftWidth','borderRadius','paddingLeft','paddingRight','gap','alignItems','display']),label:label?css(label,['fontFamily','fontSize','fontWeight','color','lineHeight','whiteSpace','overflow','textOverflow','alignSelf']):null,icons,indent:lr?Math.round((lr.x-rect.x)*100)/100:null,geometry:{x:rect.x-b.x,width:rect.width,height:rect.height,labelWidth:label?.clientWidth,labelScrollWidth:label?.scrollWidth}};};return {tree:{width:b.width,height:b.height,theme:document.documentElement.className,background:getComputedStyle(tree).backgroundColor},rootPath:el?.querySelector('.fw-root-folder')?.title,root:take(el?.querySelector('.fw-root-folder')),rows:Object.fromEntries(rels.map(p=>[p,take(el?.querySelector('[role=treeitem][data-file-path='+JSON.stringify(root+'/'+p)+']'))]))};},fixture.rootA,['docs','docs/nested','docs/nested/child.txt','docs/spec.md','docs/'+fixture.longName,'a.txt','z.json']));}
async function inspectTree(mode,tag,interact){
  if(mode==='task')await showTask();else await showGroup();await selectRoot(fixture.rootA);await clearFilter();await expand('docs');await expand('docs/nested');
  await click(row('docs/spec.md'));await app.waitFor('document.querySelector("[data-testid=file-workspace] [role=tab][aria-selected=true]")?.textContent.includes("spec.md")||[...document.querySelectorAll("[role=tab][aria-selected=true]")].some(e=>e.textContent.includes("spec.md"))',8000);
  await app.waitFor('document.body.innerText.includes("B032 original root A")',8000);const marker=await app.evaluate('document.body.innerText.includes("B032 original root A")');assert(marker);const exactFocus=await app.evaluate('({path:document.activeElement?.getAttribute("data-file-path"),tag:document.activeElement?.tagName})');
  await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:15,y:42});const styles=await treeSnapshot();assert.equal(styles.rootPath,fixture.rootA);assert(Object.values(styles.rows).every(Boolean));assert.equal(styles.rows['docs/nested/child.txt'].level,'3');await shot(tag+'-'+mode+'-tree');const details={mode,styles,actualFileMarkerVisible:marker,postOpeningFocus:exactFocus};
  if(interact){
    const long=row('docs/'+fixture.longName);await mouseAt(long);let tooltip=null;try{await app.waitFor('Boolean(document.querySelector(".fw-path-tooltip"))',3000);tooltip=await app.evaluate('({text:document.querySelector(".fw-path-tooltip")?.textContent,visible:!!document.querySelector(".fw-path-tooltip")})');}catch(error){tooltip={unavailable:String(error)};}details.tooltip=tooltip;checkpoint(tag+'-'+mode+'-hover',tooltip);assert(tooltip?.text?.includes(fixture.longName),'actual long file hover tooltip missing '+JSON.stringify(tooltip));await shot(tag+'-'+mode+'-long-name-tooltip');await key('Escape','Escape',27);
    // Actual focus and keyboard navigation on a file selection. No DOM focus assignment.
    await click(row('docs/spec.md'));const before=await app.evaluate('({path:document.activeElement?.getAttribute("data-file-path"),tag:document.activeElement?.tagName})');await key('ArrowDown','ArrowDown',40);await app.waitFor('document.activeElement?.getAttribute("data-file-path")==='+JSON.stringify(join(fixture.rootA,'a.txt')),2500);const after=await app.evaluate('({path:document.activeElement?.getAttribute("data-file-path"),tag:document.activeElement?.tagName})');details.keyboard={before,after};checkpoint(tag+'-'+mode+'-keyboard',details.keyboard);assert(before.path===join(fixture.rootA,'docs/spec.md')&&after.path&&after.path!==before.path,'actual file tree keyboard focus did not advance');
    await input(by('[aria-label="筛选文件"]'),'nested-file.md');await app.waitFor('Boolean(document.querySelector("[role=listbox] [role=option]"))',8000);const filtered=await app.evaluate('[...document.querySelectorAll("[role=listbox] [role=option]")].map(e=>({text:e.textContent,title:e.title}))');details.filtered=filtered;checkpoint(tag+'-'+mode+'-filter',filtered);assert(filtered.some(v=>v.title.includes(fixture.longName)||v.text.includes(fixture.longName)));await shot(tag+'-'+mode+'-filter');await clearFilter();await wait(row('docs/spec.md'));await wait(row('docs/nested'));if(await actualAttribute(row('docs/nested'),'aria-expanded')!=='true')await click(row('docs/nested'));await wait(row('docs/nested/child.txt'));await click(row('docs/nested'));await app.waitFor('!document.querySelector('+JSON.stringify(row('docs/nested/child.txt').selector)+')',5000);await click(row('docs/nested'));await wait(row('docs/nested/child.txt'));details.collapseRestore=true;checkpoint(tag+'-'+mode+'-collapseRestore',true);
    await mouseAt(row('docs/spec.md'),true);await app.waitFor('Boolean(document.querySelector(".fw-positioned-menu,[role=menu]"))',5000);details.contextMenu=await app.evaluate('document.querySelector(".fw-positioned-menu,[role=menu]")?.innerText');checkpoint(tag+'-'+mode+'-context-menu',details.contextMenu);assert(details.contextMenu?.length>0);await shot(tag+'-'+mode+'-context-menu');await key('Escape','Escape',27);
    await selectRoot(fixture.rootB);await expand('docs',fixture.rootB);await click(row('docs/spec.md',fixture.rootB));await app.waitFor('document.body.innerText.includes("Alternate root B same name different bytes")',8000);details.otherRoot={path:await actualAttribute(rootButton(),'title'),content:'Alternate root B same name different bytes',diskSha:sha(readFileSync(join(fixture.rootB,'docs/spec.md')))};await shot(tag+'-'+mode+'-alternate-root');checkpoint(tag+'-'+mode+'-alternate-root',details.otherRoot);await selectRoot(fixture.rootA);
  }
  return details;
}
function comparable(s){const clean=x=>({name:x.name,level:x.level,expanded:x.expanded,selected:x.selected,row:x.row,label:x.label,icons:x.icons,indent:x.indent,geometry:{height:x.geometry.height,x:x.geometry.x}});return {root:clean(s.root),rows:Object.fromEntries(Object.entries(s.rows).map(([k,v])=>[k,clean(v)]))};}
const fingerprint=()=>Object.fromEntries([...Object.entries(fixture.physicalFileHashes),...Object.entries(fixture.immutableContentHashes)].map(([path])=>[path,sha(readFileSync(path))]));// Pure read-only geometry; walk *outermost* scroll scopes before nested original document. Dispatch wheel only at a visible in-scope point with actual hit test.
async function reveal(spec){let last;const end=Date.now()+10000;while(Date.now()<end){last=await app.evaluate(expression(locate,spec));if(last.clickable)return last;const scroll=await app.evaluate(expression(function(s){const matches=[...document.querySelectorAll(s.selector)].filter(el=>s.text===undefined|| (s.prefix?(el.textContent||'').trim().startsWith(s.text):(el.textContent||'').trim()===s.text));const target=matches.filter(el=>s.label===undefined||(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===s.label)[s.index??0];if(!target)return null;const chain=[];for(let p=target.parentElement;p;p=p.parentElement){const cs=getComputedStyle(p);if(/auto|scroll/.test(cs.overflowY)&&p.scrollHeight>p.clientHeight+2)chain.push(p);}chain.reverse();for(let n=0;n<chain.length;n++){const p=chain[n],goal=chain[n+1]??target,b=p.getBoundingClientRect(),t=goal.getBoundingClientRect(),vl=Math.max(1,b.left),vr=Math.min(innerWidth-1,b.right),vt=Math.max(1,b.top),vb=Math.min(innerHeight-1,b.bottom);if(vr<=vl||vb<=vt)continue;let delta=0;if(t.top>vb-50)delta=Math.min(500,Math.max(80,t.top-vb+100));else if(t.bottom<vt+50)delta=-Math.min(500,Math.max(80,vt-t.bottom+100));else if(n===chain.length-1&&(t.bottom>vb-8||t.top<vt+8))delta=t.top<vt+8?-Math.min(400,vt-t.top+70):Math.min(400,t.bottom-vb+70);if(!delta)continue;if(delta>0&&p.scrollTop>=p.scrollHeight-p.clientHeight-2||delta<0&&p.scrollTop<=1)continue;const xs=[.08,.18,.5,.8].map(f=>vl+(vr-vl)*f), ys=[.1,.35,.6,.85].map(f=>vt+(vb-vt)*f);for(const x of xs)for(const y of ys){const hit=document.elementFromPoint(x,y);if(!hit||!(p===hit||p.contains(hit)))continue;let nearest;for(let q=hit;q&&p.contains(q);q=q.parentElement){if(chain.includes(q)){nearest=q;break;}}if(nearest===p)return {x,y,delta,host:p.className,top:p.scrollTop,view:[vl,vt,vr,vb],goal:[t.left,t.top,t.right,t.bottom]};}}
 return null;},spec));if(!scroll)break;await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:scroll.x,y:scroll.y,deltaX:0,deltaY:scroll.delta});result.inputs.push({kind:'actual group/doc wheel',instance,scroll,target:ownedTarget.targetId});await pause(100);}
 throw Error('actual nested scroll target still not visible '+JSON.stringify({spec,last}));}
async function clickRevealed(spec){await reveal(spec);return click(spec);}
async function activateExactLinkByPageKey(){
  // Native option committed; pure page keyboard focus is independent of OS focus.
  await assertOwned();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});result.inputs.push({instance,kind:'page focus emulation (not OS focus)',enabled:true,target:ownedTarget.targetId});
  const observe=()=>app.evaluate("(()=>{const a=[...document.querySelectorAll('a[data-bot-link]')].find(x=>x.textContent.trim()==='原成果同名文件');const e=document.activeElement;const r=a?.getBoundingClientRect();return {exists:!!a,active:e===a,tag:e?.tagName,label:e?.textContent?.trim()?.slice(0,70),href:a?.getAttribute('data-bot-link'),rect:r?{x:r.x,y:r.y,w:r.width,h:r.height}:null,pageFocused:document.hasFocus()}})()");
  const trail=[];let v=await observe();assert(v.exists,'exact real historical anchor missing');
  for(let i=0;i<45&&!v.active;i++){trail.push(v);await key('Tab','Tab',9);v=await observe();}
  result.inputs.push({instance,kind:'real page tab traversal to exact original anchor',trail,final:v,target:ownedTarget.targetId});save();
  assert(v.exists&&v.active&&v.tag==='A'&&v.href,'could not focus exact anchor without changing the DOM');await key('Enter','Enter',13);return v;
}

const artifactScope={projectId:fixture.scope.projectId,teamId:fixture.scope.teamId,workId:fixture.scope.workId,workRunId:fixture.scope.workRunId};const [v2,v1]=fixture.artifactVersions,editor=field('精确成果版本','select');
async function openArtifact(){await resize(1440,900);await showGroup();if(await has(fileScope())){await click(by('button[title="收起右侧面板"]'));await app.waitFor('!document.querySelector("[data-testid=file-workspace]")',6000);}await clickRevealed(by('button[role=tab]','成果'));await expectText('成果与精确版本');await clickRevealed(by('.wy-bot-work-pane button.wy-bot-row-link','out · document',{prefix:true}));await wait(editor);await expectText('普通合成报告-正文版本2');}
async function choose(v){await reveal(editor);await selectValue(editor,v.ref.versionId);await expectText('普通合成报告-正文版本'+v.ref.ordinal);return await app.evaluate(expression(function(marker){const doc=[...document.querySelectorAll('.wy-bot-document')].find(v=>v.innerText.includes(marker));return {found:!!doc,text:doc?.innerText,editable:!!doc?.isContentEditable,editControls:doc?.querySelectorAll('[contenteditable=true],textarea,input').length,bodyLinks:[...doc?.querySelectorAll('a[data-bot-link]')??[]].map(a=>({text:a.textContent,link:a.dataset.botLink})),saveButtons:[...document.querySelectorAll('.wy-bot-work-pane button')].filter(e=>e.textContent.includes('保存')).map(e=>e.textContent)};},'普通合成报告-正文版本'+v.ref.ordinal));}
try{
 await boot('same private files state after verified exact normal exit',data,home);assert.equal(sql("SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL OR pid IS NOT NULL OR owner_pid IS NOT NULL")[0].n,0);assert.deepEqual(fingerprint(),{...fixture.physicalFileHashes,...fixture.immutableContentHashes});
 let opened=await record('M18-B034','actual selected exact V1/V2 history displayed read-only, real version/digest/physical immutable data; no UI writes',async()=>{
   await openArtifact();const raw=await app.invoke('botExecution.artifactHistory',{scope:artifactScope,artifactId:fixture.artifactId});assert.deepEqual(raw.map(v=>v.ref.versionId),[v2.ref.versionId,v1.ref.versionId]);assert(raw.every(v=>sha(v.markdown)===v.ref.digest));
   const current=await choose(v2);assert(current.found&&!current.editable&&current.editControls===0);await shot('B034-v2-current');const historic=await choose(v1);assert(historic.found&&!historic.editable&&historic.editControls===0&&!historic.text.includes('普通合成报告-正文版本2'));assert.deepEqual(historic.saveButtons,[]);await shot('B034-v1-history');assert.deepEqual(fingerprint(),{...fixture.physicalFileHashes,...fixture.immutableContentHashes});checkpoint('historical actual read only',{historic,current});return {raw:raw.map(v=>({ref:v.ref,sha:sha(v.markdown),relativePath:v.relativePath})),historic,current,physicalUnchanged:true};
 });
 if(opened){await record('M18-B034','actual exact historical and current same-name external link refusal; original historic user typing cannot edit retained bytes',async()=>{
   const historicalFocused=await activateExactLinkByPageKey();await expectText('历史原件为只读');await shot('B034-historical-link-refused');checkpoint('actual historical external file refusal',true);
   const focus=await app.evaluate('({tag:document.activeElement?.tagName,editable:document.activeElement?.isContentEditable})');assert(!focus.editable&&!['INPUT','TEXTAREA'].includes(focus.tag));await assertOwned();await app.cdp('Input.insertText',{text:'B034_HISTORY_EDIT_ATTEMPT_LOCAL_ONLY'});assert.equal(await app.evaluate('document.body.innerText.includes("B034_HISTORY_EDIT_ATTEMPT_LOCAL_ONLY")'),false);await expectText('普通合成报告-正文版本1');assert.deepEqual(fingerprint(),{...fixture.physicalFileHashes,...fixture.immutableContentHashes});checkpoint('actual non-editable historical input and unchanged physical bytes',focus);
   await reveal(editor);await selectValue(editor,v2.ref.versionId);await expectText('普通合成报告-正文版本2');const currentFocused=await activateExactLinkByPageKey();await expectText('封存成果原文已按精确版本显示');await shot('B034-current-unproved-link-refused');return {focus,historicalFocused,currentFocused,historyReadonly:true,currentSealedExternalUnproved:true,physicalUnchanged:true};
 });}
 await record('M18-B034','actual other project group cannot reveal old artifact; return to original project and exact V2',async()=>{await showGroup('Other team');await expectText('暂无工作');assert.equal(await app.evaluate('document.body.innerText.includes("普通合成报告-正文版本1")||document.body.innerText.includes("普通合成报告-正文版本2")'),false);await openArtifact();await expectText('普通合成报告-正文版本2');await shot('B034-return-v2');assert.deepEqual(fingerprint(),{...fixture.physicalFileHashes,...fixture.immutableContentHashes});return {otherNoArtifact:true,returnExactCurrent:true};});
 await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});await quit('final historical target normal exit');
}catch(error){result.fatal=String(error);result.stack=error.stack;if(error.electronStartupLogs)writeFileSync(join(out,'startup-error.log'),error.electronStartupLogs,{mode:0o600});if(error.electronStartupProcess)result.startupProcess=error.electronStartupProcess;if(app)try{await shot('fatal');}catch{};if(app)try{await quit('fatal cleanup');}catch(e){result.cleanupError=String(e);}}
finally{result.finishedAt=new Date().toISOString();save();console.log(JSON.stringify({out,steps:result.steps.map(x=>({id:x.id,label:x.label,state:x.state,message:x.message})),fatal:result.fatal,launches:result.launches.length,exits:result.exits},null,2));if(result.fatal||result.steps.some(s=>s.state!=='observed-pass'))process.exitCode=1;}
