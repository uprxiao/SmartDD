import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),pack=realpathSync(join(root,'..','DEV17-source')),
  executable=join(root,'..','DEV17-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(root,'..','DEV17-release/mac-arm64/WillYou.app/Contents/Resources/app.asar');
const out=join(root,process.argv[2]||'B032-B034-final-targeted');
assert(root.endsWith('/DEV17-E-B032')&&root.startsWith('/private/tmp/willyou-bot-development.')&&!existsSync(out)&&existsSync(asar)&&existsSync(executable)&&out.startsWith(root+'/'));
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
async function selectValue(spec,value){
  const optionInfo=()=>app.evaluate(expression(function(s,v){
    const options=[...document.querySelectorAll(s.selector)].filter(el=>s.label===undefined||(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===s.label);
    const el=options[s.index??0];if(!el)return null;
    return {value:el.value,current:el.selectedIndex,index:[...el.options].findIndex(o=>o.value===v),length:el.options.length,disabled:el.disabled};
  },spec,value));
  await app.waitFor('('+expression(function(s,v){const e=[...document.querySelectorAll(s.selector)].find(el=>s.label===undefined||(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===s.label);return !!e&&[...e.options].some(o=>o.value===v);},spec,value)+')',8000);
  const old=await optionInfo();assert(old&&old.index>=0&&!old.disabled);
  if(old.value===value)return;
  await click(spec);
  const key=async(key,code,windowsVirtualKeyCode)=>{for(const type of ['rawKeyDown','keyUp'])await app.cdp('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode});};
  // Actual Chromium select interaction with bounded keyboard navigation. No DOM assignment.
  await key('Home','Home',36);
  for(let i=0;i<old.index;i++)await key('ArrowDown','ArrowDown',40);
  await key('Enter','Enter',13);
  const first=await optionInfo();if(first?.value===value)return;
  // Some background Chromium states keep the actual selection but do not expose an open menu.
  // Dismiss any page control menu and move from the *observed* selected index.
  await key('Escape','Escape',27);
  const current=await optionInfo();assert(current&&current.current>=0);
  const count=current.index-current.current;
  for(let i=0;i<Math.abs(count);i++)await key(count>0?'ArrowDown':'ArrowUp',count>0?'ArrowDown':'ArrowUp',count>0?40:38);
  await key('Tab','Tab',9);
  assert.equal((await optionInfo())?.value,value,'actual select control did not commit target');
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
const fixture=JSON.parse(readFileSync(join(root,'prepared.json'),'utf8'));
assert.equal(fixture.userData,join(root,'files-data'));assert(Object.values(fixture.safety).every(n=>n===0));assert(fixture.rootA.startsWith(fixture.userData+'/')&&fixture.rootB.startsWith(fixture.userData+'/'));result.fixture=fixture;result.checkpoints=[];const checkpoint=(label,value)=>{result.checkpoints.push({label,value});save();};const data=fixture.userData,home=join(out,'files-home');
const row=(rel,base=fixture.rootA)=>by('[role=treeitem][data-file-path='+JSON.stringify(join(base,rel))+']');const rootButton=()=>by('.fw-root-folder');const fileScope=()=>by('[data-testid=file-workspace]');
async function key(key,code,vk,modifiers=0){await assertOwned();for(const type of ['rawKeyDown','keyUp'])await app.cdp('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:vk,modifiers});result.inputs.push({instance,kind:'key',key,code,target:ownedTarget.targetId});}
async function resize(width,height){const identity=userData;const actual=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(identity)+")throw Error('Only own window');const ws=E.BaseWindow.getAllWindows().filter(w=>w.isVisible());if(ws.length!==1)throw Error('Unknown private window count');ws[0].setSize("+width+","+height+");return ws[0].getContentBounds()})()",{label:'owned-test-geometry',synchronous:true});await app.waitFor('Math.abs(innerWidth-'+actual.width+')<30&&Math.abs(innerHeight-'+actual.height+')<70',5000);return {requested:{width,height},actual,viewport:await app.evaluate('({width:innerWidth,height:innerHeight})')};}
async function ensureSidebar(){const project=by('[data-testid=sidebar-project][data-project-id='+JSON.stringify(fixture.projectId)+']');if(await has(project))return;
  // At narrow width project file panel's documented CSS hides sidebar. Perform the ordinary visible close, then navigate.
  const projectFiles=by('[data-testid=project-files][aria-pressed=\"true\"]');if(await has(projectFiles)){await click(projectFiles);await wait(project);return;}
  const close=by('button[title=\"收起右侧面板\"]');if(await has(close)){await click(close);if(await has(project))return;}
  await click(by('button[title=\"显示/隐藏侧边栏\"]'));await wait(project);
}
async function setTheme(theme){const want=theme==='light'?'ylight':'ydark';const current=()=>app.evaluate('document.documentElement.className');if((await current()).split(' ').includes(want))return {className:await current(),changed:false};await ensureSidebar();const p='[data-testid=sidebar-project][data-project-id='+JSON.stringify(fixture.projectId)+']';await click(by(p+' [data-testid=sidebar-project-more]'));await click(by('[data-testid=sidebar-project-edit]'));await wait(by('[data-testid=project-files]'));await click(by('button[title="主题"]'));await app.waitFor('document.documentElement.classList.contains('+JSON.stringify(want)+')',6000);return {className:await current(),changed:true};}
async function showGroup(name=fixture.teamName){await ensureSidebar();await click(by('[data-testid=sidebar-bot-group]',name));await wait(by('[data-testid=bot-group]'));await expectText(name);if(name===fixture.teamName){await click(by('.wy-bot-work-list .wy-bot-row-link','B033 原确认稿 A',{prefix:true}));await wait(by('[data-testid=bot-requirement-card]'));}}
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
  await app.waitFor('document.body.innerText.includes("B032 ROOT A BASE")',8000);const marker=await app.evaluate('document.body.innerText.includes("B032 ROOT A BASE")');assert(marker);const exactFocus=await app.evaluate('({path:document.activeElement?.getAttribute("data-file-path"),tag:document.activeElement?.tagName})');
  await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:15,y:42});const styles=await treeSnapshot();assert.equal(styles.rootPath,fixture.rootA);assert(Object.values(styles.rows).every(Boolean));assert.equal(styles.rows['docs/nested/child.txt'].level,'3');await shot(tag+'-'+mode+'-tree');const details={mode,styles,actualFileMarkerVisible:marker,postOpeningFocus:exactFocus};
  if(interact){
    const long=row('docs/'+fixture.longName);await mouseAt(long);let tooltip=null;try{await app.waitFor('Boolean(document.querySelector(".fw-path-tooltip"))',3000);tooltip=await app.evaluate('({text:document.querySelector(".fw-path-tooltip")?.textContent,visible:!!document.querySelector(".fw-path-tooltip")})');}catch(error){tooltip={unavailable:String(error)};}details.tooltip=tooltip;checkpoint(tag+'-'+mode+'-hover',tooltip);assert(tooltip?.text?.includes(fixture.longName),'actual long file hover tooltip missing '+JSON.stringify(tooltip));await shot(tag+'-'+mode+'-long-name-tooltip');await key('Escape','Escape',27);
    // Actual focus and keyboard navigation on a file selection. No DOM focus assignment.
    await click(row('docs/spec.md'));const before=await app.evaluate('({path:document.activeElement?.getAttribute("data-file-path"),tag:document.activeElement?.tagName})');await key('ArrowDown','ArrowDown',40);await app.waitFor('document.activeElement?.getAttribute("data-file-path")==='+JSON.stringify(join(fixture.rootA,'a.txt')),2500);const after=await app.evaluate('({path:document.activeElement?.getAttribute("data-file-path"),tag:document.activeElement?.tagName})');details.keyboard={before,after};checkpoint(tag+'-'+mode+'-keyboard',details.keyboard);assert(before.path===join(fixture.rootA,'docs/spec.md')&&after.path&&after.path!==before.path,'actual file tree keyboard focus did not advance');
    await input(by('[aria-label="筛选文件"]'),'nested-file.md');await app.waitFor('Boolean(document.querySelector("[role=listbox] [role=option]"))',8000);const filtered=await app.evaluate('[...document.querySelectorAll("[role=listbox] [role=option]")].map(e=>({text:e.textContent,title:e.title}))');details.filtered=filtered;checkpoint(tag+'-'+mode+'-filter',filtered);assert(filtered.some(v=>v.title.includes(fixture.longName)||v.text.includes(fixture.longName)));await shot(tag+'-'+mode+'-filter');await clearFilter();await wait(row('docs/spec.md'));await wait(row('docs/nested'));if(await actualAttribute(row('docs/nested'),'aria-expanded')!=='true')await click(row('docs/nested'));await wait(row('docs/nested/child.txt'));await click(row('docs/nested'));await app.waitFor('!document.querySelector('+JSON.stringify(row('docs/nested/child.txt').selector)+')',5000);await click(row('docs/nested'));await wait(row('docs/nested/child.txt'));details.collapseRestore=true;checkpoint(tag+'-'+mode+'-collapseRestore',true);
    await mouseAt(row('docs/spec.md'),true);await app.waitFor('Boolean(document.querySelector(".fw-positioned-menu,[role=menu]"))',5000);details.contextMenu=await app.evaluate('document.querySelector(".fw-positioned-menu,[role=menu]")?.innerText');checkpoint(tag+'-'+mode+'-context-menu',details.contextMenu);assert(details.contextMenu?.length>0);await shot(tag+'-'+mode+'-context-menu');await key('Escape','Escape',27);
    await selectRoot(fixture.rootB);await expand('docs',fixture.rootB);await click(row('docs/spec.md',fixture.rootB));await app.waitFor('document.body.innerText.includes("B032 ROOT B DIFFERENT ALTERNATE")',8000);details.otherRoot={path:await actualAttribute(rootButton(),'title'),content:'B032 ROOT B DIFFERENT ALTERNATE',diskSha:sha(readFileSync(join(fixture.rootB,'docs/spec.md')))};await shot(tag+'-'+mode+'-alternate-root');checkpoint(tag+'-'+mode+'-alternate-root',details.otherRoot);await selectRoot(fixture.rootA);
  }
  return details;
}
function comparable(s){const clean=x=>({name:x.name,level:x.level,expanded:x.expanded,selected:x.selected,row:x.row,label:x.label,icons:x.icons,indent:x.indent,geometry:{height:x.geometry.height,x:x.geometry.x}});return {root:clean(s.root),rows:Object.fromEntries(Object.entries(s.rows).map(([k,v])=>[k,clean(v)]))};}
async function reveal(spec){let last;const end=Date.now()+10000;while(Date.now()<end){last=await app.evaluate(expression(locate,spec));if(last.clickable)return last;const scroll=await app.evaluate(expression(function(s){const matches=[...document.querySelectorAll(s.selector)].filter(el=>s.text===undefined|| (s.prefix?(el.textContent||'').trim().startsWith(s.text):(el.textContent||'').trim()===s.text));const target=matches.filter(el=>s.label===undefined||(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===s.label)[s.index??0];if(!target)return null;const chain=[];for(let p=target.parentElement;p;p=p.parentElement){const cs=getComputedStyle(p);if(/auto|scroll/.test(cs.overflowY)&&p.scrollHeight>p.clientHeight+2)chain.push(p);}chain.reverse();for(let n=0;n<chain.length;n++){const p=chain[n],goal=chain[n+1]??target,b=p.getBoundingClientRect(),t=goal.getBoundingClientRect(),vl=Math.max(1,b.left),vr=Math.min(innerWidth-1,b.right),vt=Math.max(1,b.top),vb=Math.min(innerHeight-1,b.bottom);if(vr<=vl||vb<=vt)continue;let delta=0;if(t.top>vb-50)delta=Math.min(500,Math.max(80,t.top-vb+100));else if(t.bottom<vt+50)delta=-Math.min(500,Math.max(80,vt-t.bottom+100));else if(n===chain.length-1&&(t.bottom>vb-8||t.top<vt+8))delta=t.top<vt+8?-Math.min(400,vt-t.top+70):Math.min(400,t.bottom-vb+70);if(!delta)continue;if(delta>0&&p.scrollTop>=p.scrollHeight-p.clientHeight-2||delta<0&&p.scrollTop<=1)continue;const xs=[.08,.18,.5,.8].map(f=>vl+(vr-vl)*f), ys=[.1,.35,.6,.85].map(f=>vt+(vb-vt)*f);for(const x of xs)for(const y of ys){const hit=document.elementFromPoint(x,y);if(!hit||!(p===hit||p.contains(hit)))continue;let nearest;for(let q=hit;q&&p.contains(q);q=q.parentElement){if(chain.includes(q)){nearest=q;break;}}if(nearest===p)return {x,y,delta,host:p.className,top:p.scrollTop,view:[vl,vt,vr,vb],goal:[t.left,t.top,t.right,t.bottom]};}}
 return null;},spec));if(!scroll)break;await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:scroll.x,y:scroll.y,deltaX:0,deltaY:scroll.delta});result.inputs.push({kind:'actual group/doc wheel',instance,scroll,target:ownedTarget.targetId});await pause(100);}
 throw Error('actual nested scroll target still not visible '+JSON.stringify({spec,last}));}
async function clickRevealed(spec){await reveal(spec);return click(spec);}
const {dragElectronElement}=await import(pathToFileURL(join(pack,'scripts/lib/electron-drag.mjs')).href);
const expectedBroker='870f4b99452aefa99a16ada9a5d28fc48b24a5b8b659b33fd7ff8a5270725ba3';
assert.equal(sha(readFileSync(join(root,'..','DEV17-release/mac-arm64/WillYou.app/Contents/Resources/native/willyou-files'))),expectedBroker);
const expectedFiles=fixture.physicalFileHashes;
const counts=()=>Object.fromEntries(Object.keys(fixture.counts).map(k=>[k,sql('SELECT count(*) n FROM '+k)[0].n]));
function treeFingerprints(){
 const walk=root=>Object.fromEntries(readdirSync(root).flatMap(n=>{const p=join(root,n);return lstatSync(p).isDirectory()?Object.entries(walk(p)):[[p,sha(readFileSync(p))]];}));
 return Object.assign({},...[fixture.rootA,fixture.rootB,fixture.rootC,fixture.rootD].map(walk));
}
const unchanged=()=>{assert.deepEqual(treeFingerprints(),expectedFiles);assert.deepEqual(counts(),fixture.counts);};
const scopes={task:{kind:'task',taskId:fixture.ordinaryTask},group:{kind:'project',projectId:fixture.projectId}};
const actualScopeFileState=mode=>app.invoke('files.workspaceSnapshot',scopes[mode]);
const tabSelector=(root,rel)=>'.fw-tab:has(button[role=tab][title='+JSON.stringify(join(root,rel))+'])';
const actualTabs=()=>app.evaluate("([...document.querySelectorAll('.fw-tab:not(.fw-web-tab)')].filter(e=>e.getClientRects().length).map(e=>({title:e.querySelector('button[role=tab]')?.title,name:e.querySelector('button[role=tab]')?.innerText,pinned:!e.classList.contains('preview'),selected:e.querySelector('button[role=tab]')?.getAttribute('aria-selected')})))");
const actualTreeGeometry=()=>app.evaluate("(()=>{const tree=document.querySelector('[data-testid=file-workspace] .fw-tree'),panel=document.querySelector('[data-testid=file-workspace]'),sep=document.querySelector('[aria-label=调整目录树宽度]');return {treeVisible:!!tree&&tree.checkVisibility(),treeWidth:tree?.getBoundingClientRect().width,ariaWidth:sep?Number(sep.getAttribute('aria-valuenow')):null,right:panel?.getBoundingClientRect().right,resizer:!!sep,rootExpanded:document.querySelector('.fw-root-folder')?.getAttribute('aria-expanded')};})()");
const composer=by('.agent-task-view .agent-composer textarea');
async function clearComposer(){const before=await app.evaluate("document.querySelector('.agent-task-view .agent-composer textarea')?.value");if(before){await click(composer);await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',modifiers:4,key:'a',code:'KeyA',windowsVirtualKeyCode:65,commands:['selectAll']});await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',modifiers:4,key:'a',code:'KeyA',windowsVirtualKeyCode:65});await key('Backspace','Backspace',8);await app.waitFor("document.querySelector('.agent-task-view .agent-composer textarea')?.value===''",5000);}}
async function switchMode(mode){if(mode==='task')await showTask();else await showGroup();await selectRoot(fixture.rootA);await clearFilter();}
async function actualPin(rel){
 await click(row(rel));const sel=tabSelector(fixture.rootA,rel)+' button[role=tab]';await wait(by(sel));const p=await reveal(by(sel));await assertOwned();for(const c of [1,2])for(const type of ['mousePressed','mouseReleased'])await app.cdp('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,button:'left',clickCount:c});
 await until(actualTabs,t=>t.some(x=>x.title===join(fixture.rootA,rel)&&x.pinned),'actual double click pins exact file');
}
async function closeOtherTabs(){
 const tabs=await actualTabs();for(const t of tabs){const close=by('.fw-tab:has(button[role=tab][title='+JSON.stringify(t.title)+']) button[aria-label^="关闭 "]');if(await has(close))await click(close);}await app.waitFor("!document.querySelector('.fw-tab button[role=tab]')",10000);
}
async function guardedDrag(source,target,opts={}){
  // Both controls are actually visible/hit-testable before passing them to the
  // existing repository drag harness. Its ancillary scrollIntoView must not
  // be used to stand in for the tested wheel/pointer action below.
  const a=await reveal(by(source)),b=await reveal(by(target));assert(a.clickable&&b.clickable);
  await assertOwned();
  const guard={...app,cdp:async(method,args)=>{if(method.startsWith('Input.'))await assertOwned();return app.cdp(method,args);}};
  const got=await dragElectronElement(guard,source,target,opts);
  result.inputs.push({kind:'actual-captured-chromium-drag',source,target,actual:got,boundary:'only actual Chromium intercepted user-pointer drag payload; browser DnD, not OS drag or synthetic application event'});save();return got;
}
async function dragResizer(x){
 const source=by('[aria-label="调整目录树宽度"]'),p=await reveal(source);assert(p.clickable);
 await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
 await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',x:p.x,y:p.y,button:'left',buttons:1,clickCount:1});
 for(let i=1;i<=8;i++){await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x+(x-p.x)*i/8,y:p.y,button:'left',buttons:1});await pause(15);}
 await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x,y:p.y,button:'left',buttons:0,clickCount:1});result.inputs.push({kind:'actual-tree-separator-drag',from:{x:p.x,y:p.y},to:{x,y:p.y}});save();
}
async function relevantContextMenu(mode){
 await mouseAt(row('docs/spec.md'),true);await app.waitFor('Boolean(document.querySelector("[role=menu]"))',5000);
 const labels=await app.evaluate("([...document.querySelectorAll('[role=menuitem]')].filter(e=>e.getClientRects().length).map(e=>({text:e.innerText,disabled:e.matches(':disabled')||e.getAttribute('aria-disabled')==='true'})))");
 assert(labels.some(x=>x.text.includes('复制完整路径'))&&labels.some(x=>x.text.includes('复制相对路径'))&&labels.some(x=>x.text.includes('另存副本'))&&labels.some(x=>x.text.includes('添加到终端引用')));
 assert(!labels.some(x=>/^(新建|删除|重命名|移动|提交|合并)/.test(x.text)));
 await click(by('[role=menuitem]','添加到终端引用'));await wait(by('.fw-refs[aria-label="终端引用"]'));await expectText('docs/spec.md');
 const refs=await app.evaluate("([...document.querySelectorAll('.fw-refs li')].map(e=>({text:e.innerText,title:e.title})))");
 assert.equal(refs.length,1);assert(refs[0].text.includes('docs/spec.md')&&refs[0].title.includes(expectedFiles[join(fixture.rootA,'docs/spec.md')]));
 await click(by('.fw-refs summary'));const preview=await app.evaluate("document.querySelector('.fw-refs pre')?.textContent");assert(preview.includes('docs/spec.md'));
 const insert=await app.evaluate("([...document.querySelectorAll('.fw-refs-actions button')].map(b=>({text:b.textContent,disabled:b.disabled})))");
 if(mode==='task'){
   assert(insert.some(x=>x.text==='插入任务草稿'&&!x.disabled));await clearComposer();await click(button('插入任务草稿','.fw-refs-actions'));
   const draft=await until(()=>app.evaluate("document.querySelector('.agent-task-view .agent-composer textarea')?.value"),v=>v===preview,'actual menu-backed reference inserted only into ordinary unsent composer');assert.equal(draft,preview);await clearComposer();
 } else {
   assert(insert.some(x=>x.text==='插入到终端输入'&&x.disabled));await expectText('当前没有可用的任务终端');await click(button('清空','.fw-refs-actions'));
 }
 await app.waitFor('!document.querySelector(".fw-refs")',5000);await shot('B032-'+mode+'-context-actual-reference');unchanged();return {labels,refs,preview,insert,clipboardNotTouched:true,externalAppNotInvoked:true};
}
async function testTabDragAndResizer(mode){
 await switchMode(mode);await closeOtherTabs();await selectRoot(fixture.rootA);await expand('docs');await expand('docs/nested');
 for(const rel of ['docs/spec.md','docs/nested/child.txt','a.txt'])await actualPin(rel);
 const before=await actualTabs();assert.deepEqual(before.map(x=>x.title),['docs/spec.md','docs/nested/child.txt','a.txt'].map(p=>join(fixture.rootA,p)));assert(before.every(x=>x.pinned));
 const d=await guardedDrag(tabSelector(fixture.rootA,'a.txt')+' button[role=tab]',tabSelector(fixture.rootA,'docs/spec.md')+' button[role=tab]');assert(d.data?.items?.some(x=>x.mimeType==='application/x-willyou-file-tab'));
 const wanted=['a.txt','docs/spec.md','docs/nested/child.txt'].map(p=>join(fixture.rootA,p));const after=await until(actualTabs,t=>JSON.stringify(t.map(x=>x.title))===JSON.stringify(wanted),'actual reordered same pinned tabs');
 const persist=await until(()=>actualScopeFileState(mode),x=>JSON.stringify(x.state?.routes.map(v=>v.relativePath&&join(v.sourcePath,v.relativePath)))===JSON.stringify(wanted),'persisted exact UI reordered routes');await shot('B032-'+mode+'-tab-reorder');
 await click(rootButton());await app.waitFor('document.querySelector(".fw-root-folder")?.getAttribute("aria-expanded")==="false"&&document.querySelector(".fw-tree-scroll")?.hidden===true',5000);const hidden=await actualTreeGeometry();await click(rootButton());await wait(row('docs/nested/child.txt'));await shot('B032-'+mode+'-root-collapse-reopen');
 const geometry=await actualTreeGeometry();const want=Math.max(110,Math.min(geometry.ariaWidth+45,Math.floor((await app.evaluate("document.querySelector('[data-testid=file-workspace]').clientWidth"))*.6)-3));
 const prev=geometry.ariaWidth;
 if(want>prev+5){await dragResizer(geometry.right-want);await until(actualTreeGeometry,g=>g.ariaWidth>prev,'physical separator actually expands tree width');}
 else {await dragResizer(geometry.right-Math.max(205,prev-35));await until(actualTreeGeometry,g=>g.ariaWidth<prev,'physical separator actually shrinks tree width');}
 const resized=await actualTreeGeometry();assert.notEqual(resized.ariaWidth,prev);
 await dragResizer(resized.right-65);await app.waitFor('!document.querySelector(".fw-tree")&&!!document.querySelector("button[aria-label=显示目录树]")',6000);
 const collapsed=await until(()=>actualScopeFileState(mode),v=>v.state?.treeVisible===false,'actual collapsed UI tree state persisted');await shot('B032-'+mode+'-tree-drag-collapse');
 await click(by('button[aria-label="显示目录树"]'));await wait(row('docs/spec.md'));assert.deepEqual((await actualTabs()).map(x=>x.title),wanted);const restored=await until(()=>actualScopeFileState(mode),v=>v.state?.treeVisible===true,'actual tree restore persisted');await shot('B032-'+mode+'-tree-restore');
 unchanged();return {before,after,drag:d,persistedOrder:persist.state.routes.map(x=>x.relativePath),rootCollapsed:hidden,oldWidth:prev,resized,collapsed:collapsed.state,restored:restored.state};
}
async function testTreeDrag(mode){
 await switchMode(mode);await expand('docs');await expand('docs/nested');
 const source=row('docs/spec.md').selector,folder=row('docs/nested').selector;let negative,positive=null;
 if(mode==='task'){
  await clearComposer();await wait(composer);
  negative=await guardedDrag(source,folder);assert(negative.data?.items?.some(x=>x.mimeType==='application/x-willyou-terminal-file'));assert.equal(await app.evaluate("document.querySelector('.agent-task-view .agent-composer textarea')?.value"),'');
  unchanged();assert.equal(existsSync(join(fixture.rootA,'docs','nested','spec.md')),false);
  // Actual source drag to the original idle ordinary task's unsent composer, no submit.
  positive=await guardedDrag(source,composer.selector);assert(positive.data?.items?.some(x=>x.mimeType==='application/x-willyou-terminal-file'));
  const draft=await until(()=>app.evaluate("document.querySelector('.agent-task-view .agent-composer textarea')?.value"),v=>v===join(fixture.rootA,'docs/spec.md'),'original absolute file reference inserted, not sent');
  await shot('B032-task-tree-to-actual-composer');await clearComposer();unchanged();positive={...positive,draft};
 }else{
  negative=await guardedDrag(source,folder,{expectNoDrag:true});assert(negative.disabled);await expectText('当前没有可用的任务终端');assert.equal(existsSync(join(fixture.rootA,'docs','nested','spec.md')),false);unchanged();await shot('B032-group-tree-no-target-safe');
 }
 return {negative,positive,physicalUnchanged:true,groupManualTerminalTargetNotRegistered:mode==='group',boundary:'No tree-directory file move implemented; actual cancelled group lacking target or true ordinary drag safe. No original native/system drag or model execution.'};
}
async function horizontalScrollActual(mode){
 await switchMode(mode);await expand('docs');await wait(row('docs/'+fixture.longName));const s=by('.fw-tree-scroll'),r=await reveal(s);const get=()=>app.evaluate("(()=>{const e=document.querySelector('.fw-tree-scroll');return {left:e.scrollLeft,width:e.clientWidth,scrollWidth:e.scrollWidth};})()");
 const initial=await get();assert(initial.scrollWidth>initial.width);await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:r.x,y:r.y,deltaX:320,deltaY:0});
 const moved=await until(get,v=>v.left>initial.left,'actual horizontal wheel long-name scroll');await shot('B032-'+mode+'-long-horizontal');await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:r.x,y:r.y,deltaX:-10000,deltaY:0});await until(get,v=>v.left===0,'actual wheel restores long row x');unchanged();return{initial,moved,restored:true};
}
const saveForRestart={};
async function chooseWork(w){
 await ensureSidebar();await click(by('[data-testid=sidebar-bot-group]',w.teamName));await wait(by('[data-testid=bot-group]'));await clickRevealed(by('.wy-bot-work-list .wy-bot-row-link',w.work.requirement.title,{prefix:true}));await wait(by('[data-testid=bot-requirement-card]'));await expectText(w.work.requirement.title);
}
async function closeRight(){const c=by('button[title="收起右侧面板"]');if(await has(c)){await click(c);await app.waitFor('!document.querySelector("[data-testid=file-workspace]")',6000);}}
async function exactConfirmationLink(w,rootPath,marker,tag){
 await chooseWork(w);await closeRight();const before=counts();await clickRevealed(by('a[data-bot-link]','原确认文档 '+w.marker));await wait(fileScope());await app.waitFor('document.body.innerText.includes('+JSON.stringify(marker)+')',10000);
 const title=join(rootPath,'docs/spec.md'),tabs=await until(actualTabs,v=>v.some(x=>x.title===title&&x.selected==='true'),'actual exact current file route and tab');assert.equal(await actualAttribute(rootButton(),'title'),rootPath);
 const scope=w.taskId?{kind:'task',taskId:w.taskId}:{kind:'project',projectId:w.projectId};const route=await until(()=>app.invoke('files.workspaceSnapshot',scope),v=>v.state?.active?.sourcePath===rootPath&&v.state.active.relativePath==='docs/spec.md','actual persisted exact scoped source');
 assert.equal(route.state.active.sourceId,w.taskId??w.dirId);assert.equal(route.state.active.source,w.taskId?'task-cwd':'project-directory');
 assert.equal(sha(readFileSync(title)),expectedFiles[title]);assert.deepEqual(counts(),before);await shot(tag+'-exact-link');
 return {scope,route:route.state.active,tabs,visibleMarker:marker,diskSha:expectedFiles[title],rootPath};
}
try{
 await boot('DEV17 exact new same-root file fixture',data,home);unchanged();
 // Recheck all four exact visual size-theme pairs in the new package, preserving older source-hash applicability.
 for(const [width,height] of [[1440,900],[980,720]])for(const theme of ['light','dark']){
   const tag='DEV17-B032-'+width+'-'+theme;await record('B032-style-'+width+'-'+theme','actual same-root ordinary/group 7-node computed comparison',async()=>{
    const geometry=await resize(width,height),appearance=await setTheme(theme),task=await inspectTree('task',tag,false),group=await inspectTree('group',tag,false);assert.deepEqual(comparable(group.styles),comparable(task.styles));return {geometry,appearance,task,group,exact:true};
   });
 }
 await resize(1440,900);await setTheme('light');
 for(const mode of ['task','group']){
  await record('B032-'+mode+'-focus-filter-collapse-root','actual previous interaction gaps incl ordinary light nested fold/root switch',async()=>inspectTree(mode,'DEV17-B032-light-'+mode,true));
  await record('B032-'+mode+'-menu-action','actual in-App supported context action and precise file reference, no clipboard/external application',async()=>{await switchMode(mode);await expand('docs');return relevantContextMenu(mode);});
  await record('B032-'+mode+'-horizontal','actual long-row horizontal scroll and restore',async()=>horizontalScrollActual(mode));
  await record('B032-'+mode+'-tree-drag','actual supported/blocked tree drag targets, no directory move and no task execution',async()=>testTreeDrag(mode));
  await record('B032-'+mode+'-tab-reorder-resize','actual tab pin/reorder drag + root and tree collapse/restore and exact persisted order',async()=>{const r=await testTabDragAndResizer(mode);saveForRestart[mode]=await actualScopeFileState(mode);return r;});
 }
 unchanged();await quit('B032 first normal exit');
 // Same exact physical DB/HOME, never copy or rewrite database access gate.
 await boot('DEV17 same private physical file state normal restart',data,home);await resize(1440,900);
 for(const mode of ['task','group'])if(saveForRestart[mode]){
  await record('B032-'+mode+'-restart','actual persisted reordered pinned tabs, expansion and tree width after normal restart',async()=>{
   await switchMode(mode);const exact=saveForRestart[mode].state;const expectTitles=exact.routes.map(x=>join(x.sourcePath,x.relativePath));
   const t=await until(actualTabs,r=>JSON.stringify(r.map(x=>x.title))===JSON.stringify(expectTitles),'actual precise saved tab route order after restart');assert(t.every(x=>x.pinned));const state=await actualScopeFileState(mode);assert.deepEqual(state.state.routes.map(x=>({source:x.source,sourceId:x.sourceId,relativePath:x.relativePath,sourcePath:x.sourcePath})),exact.routes.map(x=>({source:x.source,sourceId:x.sourceId,relativePath:x.relativePath,sourcePath:x.sourcePath})));
   const geo=await actualTreeGeometry();assert.equal(geo.ariaWidth,Math.round(exact.treeWidth));await wait(row('docs/nested/child.txt'));await shot('B032-'+mode+'-restart-restored');unchanged();return {t,geometry:geo,persisted:state};
  });
 }
 // Adjacent B033 independent exact original links. These are real UI actions
 // and pre-created stored confirmation documents, without provider or WorkRun.
 const [A,C,D]=fixture.works;
 for(const [w,p,marker,label] of [[A,fixture.rootA,'B032 ROOT A BASE','A'],[C,fixture.rootC,'B033 ROOT C INDEPENDENT PROJECT','C'],[D,fixture.rootD,'B033 ROOT D TASK WORKCOPY','D']])await record('B033-'+label,'real original confirmation scope, actual UI-opened same relative file and exact persisted source lease route',async()=>exactConfirmationLink(w,p,marker,'B033-'+label));
 await record('B033-close-reopen-negative','real original task Work exact link closes/reopens, missing same-scope file blocked without dispatch',async()=>{
  const title=join(fixture.rootD,'docs/spec.md');await chooseWork(D);await closeRight();await clickRevealed(by('a[data-bot-link]','原确认文档 D'));await wait(fileScope());await click(by('.fw-tab:has(button[role=tab][title='+JSON.stringify(title)+']) button[aria-label="关闭 spec.md"]'));await app.waitFor('!document.querySelector('+JSON.stringify(tabSelector(fixture.rootD,'docs/spec.md'))+')',8000);
  const r=await exactConfirmationLink(D,fixture.rootD,'B033 ROOT D TASK WORKCOPY','B033-D-reopened');await closeRight();const before=counts();const state=await app.invoke('files.workspaceSnapshot',{kind:'task',taskId:D.taskId});await clickRevealed(by('a[data-bot-link]','不存在原文档 D'));
  const fault=await until(()=>app.evaluate("([...document.querySelectorAll('.wy-bot-group [role=alert]')].map(e=>e.innerText))"),v=>v.some(x=>/不存在|not found|no such|ENOENT/i.test(x)),'actual missing file rejected');
  assert.deepEqual(counts(),before);assert.deepEqual((await app.invoke('files.workspaceSnapshot',{kind:'task',taskId:D.taskId})).state,state.state);await shot('B033-D-missing-rejected');unchanged();return {reopened:r,missing:fault,noNewRun:true};
 });
 unchanged();await quit('B032/B033 final normal exit');
}catch(error){result.fatal=String(error);result.stack=error.stack;if(error.electronStartupLogs)writeFileSync(join(out,'startup-error.log'),error.electronStartupLogs,{mode:0o600});if(error.electronStartupProcess)result.startupProcess=error.electronStartupProcess;if(app)try{await shot('fatal');}catch{};if(app)try{await quit('fatal cleanup');}catch(e){result.cleanupError=String(e);}}
finally{result.finishedAt=new Date().toISOString();save();console.log(JSON.stringify({out,steps:result.steps.map(x=>({id:x.id,label:x.label,state:x.state,message:x.message})),fatal:result.fatal,launches:result.launches.length,exits:result.exits},null,2));if(result.fatal||result.steps.some(s=>s.state!=='observed-pass'))process.exitCode=1;}
