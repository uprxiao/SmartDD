import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),pack=realpathSync(join(root,'..','DEV17-source')),
  executable=join(root,'..','DEV17-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(root,'..','DEV17-release/mac-arm64/WillYou.app/Contents/Resources/app.asar');
const out=join(root,process.argv[2]||'B032-B034-final-targeted');
assert(root.endsWith('/DEV17-E-B033-A079')&&root.startsWith('/private/tmp/willyou-bot-development.')&&!existsSync(out)&&existsSync(asar)&&existsSync(executable)&&out.startsWith(root+'/'));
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
async function reveal(spec){let last;const end=Date.now()+10000;while(Date.now()<end){last=await app.evaluate(expression(locate,spec));if(last.clickable)return last;const scroll=await app.evaluate(expression(function(s){const matches=[...document.querySelectorAll(s.selector)].filter(el=>s.text===undefined|| (s.prefix?(el.textContent||'').trim().startsWith(s.text):(el.textContent||'').trim()===s.text));const target=matches.filter(el=>s.label===undefined||(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===s.label)[s.index??0];if(!target)return null;const chain=[];for(let p=target.parentElement;p;p=p.parentElement){const cs=getComputedStyle(p);if(/auto|scroll/.test(cs.overflowY)&&p.scrollHeight>p.clientHeight+2)chain.push(p);}chain.reverse();for(let n=0;n<chain.length;n++){const p=chain[n],goal=chain[n+1]??target,b=p.getBoundingClientRect(),t=goal.getBoundingClientRect(),vl=Math.max(1,b.left),vr=Math.min(innerWidth-1,b.right),vt=Math.max(1,b.top),vb=Math.min(innerHeight-1,b.bottom);if(vr<=vl||vb<=vt)continue;let delta=0;if(t.top>vb-50)delta=Math.min(500,Math.max(80,t.top-vb+100));else if(t.bottom<vt+50)delta=-Math.min(500,Math.max(80,vt-t.bottom+100));else if(n===chain.length-1&&(t.bottom>vb-8||t.top<vt+8))delta=t.top<vt+8?-Math.min(400,vt-t.top+70):Math.min(400,t.bottom-vb+70);if(!delta)continue;if(delta>0&&p.scrollTop>=p.scrollHeight-p.clientHeight-2||delta<0&&p.scrollTop<=1)continue;const xs=[.08,.18,.5,.8].map(f=>vl+(vr-vl)*f), ys=[.1,.35,.6,.85].map(f=>vt+(vb-vt)*f);for(const x of xs)for(const y of ys){const hit=document.elementFromPoint(x,y);if(!hit||!(p===hit||p.contains(hit)))continue;let nearest;for(let q=hit;q&&p.contains(q);q=q.parentElement){if(chain.includes(q)){nearest=q;break;}}if(nearest===p)return {x,y,delta,host:p.className,top:p.scrollTop,view:[vl,vt,vr,vb],goal:[t.left,t.top,t.right,t.bottom]};}}
 return null;},spec));if(!scroll)break;await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:scroll.x,y:scroll.y,deltaX:0,deltaY:scroll.delta});result.inputs.push({kind:'actual group/doc wheel',instance,scroll,target:ownedTarget.targetId});await pause(100);}
 throw Error('actual nested scroll target still not visible '+JSON.stringify({spec,last}));}
async function clickRevealed(spec){await reveal(spec);return click(spec);}
async function resize(width,height){const identity=userData;const actual=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(identity)+")throw Error('Only own window');const ws=E.BaseWindow.getAllWindows().filter(w=>w.isVisible());if(ws.length!==1)throw Error('Unknown private window count');ws[0].setSize("+width+","+height+");return ws[0].getContentBounds()})()",{label:'owned-test-geometry',synchronous:true});await app.waitFor('Math.abs(innerWidth-'+actual.width+')<30&&Math.abs(innerHeight-'+actual.height+')<70',5000);return {requested:{width,height},actual,viewport:await app.evaluate('({width:innerWidth,height:innerHeight})')};}

const fixture=JSON.parse(readFileSync(join(root,'prepared.json'),'utf8'));assert.equal(fixture.userData,join(root,'files-data'));assert.equal(fixture.home,join(root,'app-home'));assert(fixture.wt.startsWith(fixture.home+'/.willyou/worktrees/'));
const brokerPath=join(root,'..','DEV17-release/mac-arm64/WillYou.app/Contents/Resources/native/willyou-files');assert.equal(sha(readFileSync(brokerPath)),'870f4b99452aefa99a16ada9a5d28fc48b24a5b8b659b33fd7ff8a5270725ba3');
result.fixture=fixture;result.boundary='True local actual physical Git worktree created by production before tested UI; separate legitimate ordinary Task; no delegated child takeover or model/native agent execution. A079 only actual read-only local configuration UI, no connection, no examples launch, no external operations.';
const data=fixture.userData,home=fixture.home;
function git(cwd,args){assert(cwd===fixture.main||cwd===fixture.wt);return execFileSync('/usr/bin/git',args,{cwd,env:{...process.env,HOME:home,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_SYSTEM:'/dev/null',GIT_TERMINAL_PROMPT:'0'},encoding:'utf8',timeout:12000}).trim();}
const counts=()=>Object.fromEntries(Object.keys(fixture.counts).map(k=>[k,sql('SELECT count(*) AS n FROM '+k)[0].n]));
const unchanged=()=>{assert.deepEqual(counts(),fixture.counts);for(const [p,h] of Object.entries(fixture.physicalHashes))assert.equal(sha(readFileSync(p)),h);assert.equal(git(fixture.main,['remote']),'');assert.equal(git(fixture.main,['rev-parse','HEAD']),fixture.base);assert.equal(git(fixture.wt,['rev-parse','HEAD']),fixture.base);assert.equal(git(fixture.main,['status','--porcelain']),fixture.rootStatus);assert.equal(git(fixture.wt,['status','--porcelain']),fixture.childStatus);assert.equal(git(fixture.main,['worktree','list','--porcelain']),fixture.registered);};
const fileScope=()=>by('[data-testid=file-workspace]'),rootButton=()=>by('.fw-root-folder');
const actualTabs=()=>app.evaluate("([...document.querySelectorAll('.fw-tab:not(.fw-web-tab)')].filter(e=>e.getClientRects().length).map(e=>({title:e.querySelector('button[role=tab]')?.title,selected:e.querySelector('button[role=tab]')?.getAttribute('aria-selected')})))");
async function chooseWork(w){await clickRevealed(by('[data-testid=sidebar-bot-group]',w.teamName));await wait(by('[data-testid=bot-group]'));await clickRevealed(by('.wy-bot-work-list .wy-bot-row-link',w.work.requirement.title,{prefix:true}));await wait(by('[data-testid=bot-requirement-card]'));await expectText(w.work.requirement.title);}
async function closeRight(){const c=by('button[title="收起右侧面板"]');if(await has(c)){await click(c);await app.waitFor('!document.querySelector("[data-testid=file-workspace]")',6000);}}
async function exactLink(w,path,marker,label){
 await chooseWork(w);await closeRight();await clickRevealed(by('a[data-bot-link]','原 Git 文档 '+w.marker));await wait(fileScope());await expectText(marker);
 const title=join(path,'docs/spec.md');const tabs=await until(actualTabs,t=>t.some(x=>x.title===title&&x.selected==='true'),'exact original UI active file tab');
 assert.equal(await app.evaluate('document.querySelector(".fw-root-folder")?.title'),path);
 const scope=w.taskId?{kind:'task',taskId:w.taskId}:{kind:'project',projectId:w.projectId};
 const route=await until(()=>app.invoke('files.workspaceSnapshot',scope),v=>v.state?.active?.sourcePath===path&&v.state?.active?.relativePath==='docs/spec.md'&&v.state.active.text?.hash===fixture.physicalHashes[title],'exact persisted scoped original route');
 assert.equal(route.state.active.source,w.taskId?'task-cwd':'project-directory');assert.equal(route.state.active.sourceId,w.taskId??w.dirId);assert.equal(route.state.active.text.hash,fixture.physicalHashes[title]);unchanged();await shot(label);
 return{scope,route:route.state.active,tabs,marker,diskSha:fixture.physicalHashes[title],physicalGit: {path,topLevel:git(path,['rev-parse','--show-toplevel']),head:git(path,['rev-parse','HEAD']),branch:git(path,['rev-parse','--abbrev-ref','HEAD'])}};
}
try{
 await boot('DEV17 true local Git worktree / legacy plugin read-only UI',data,home);await resize(1440,900);unchanged();
 const [A,C]=fixture.works;
 await record('B033-real-main','actual original confirmed main Git root link opens main bytes, precise route',()=>exactLink(A,fixture.main,'B033 REAL GIT MAIN ORIGINAL','B033-main-exact'));
 await record('B033-real-worktree','actual separate original confirm link opens the actual distinct production-made Git worktree and precise original Task source',()=>exactLink(C,fixture.wt,'B033 REAL GIT CHILD DIFFERENT','B033-worktree-exact'));
 await record('B033-real-worktree-reopen-negative','close and reopen exact child-copy file tab from original confirmation and actual same-source missing negative',async()=>{
  const title=join(fixture.wt,'docs/spec.md');await chooseWork(C);await closeRight();await clickRevealed(by('a[data-bot-link]','原 Git 文档 CHILD'));await wait(fileScope());
  await click(by('.fw-tab:has(button[role=tab][title='+JSON.stringify(title)+']) button[aria-label="关闭 spec.md"]'));
  await app.waitFor('!document.querySelector('+JSON.stringify('.fw-tab:has(button[role=tab][title='+JSON.stringify(title)+'])')+')',8000);
  const reopened=await exactLink(C,fixture.wt,'B033 REAL GIT CHILD DIFFERENT','B033-real-worktree-reopened');
  await closeRight();const prev=await app.invoke('files.workspaceSnapshot',{kind:'task',taskId:C.taskId});await clickRevealed(by('a[data-bot-link]','不存在 Git 文档 CHILD'));
  const fault=await until(()=>app.evaluate("([...document.querySelectorAll('.wy-bot-group [role=alert]')].map(e=>e.innerText))"),v=>v.some(x=>/ENOENT|不存在|no such/i.test(x)),'actual missing path inside original worktree rejected');
  assert(fault.some(x=>x.includes(fixture.wt+'/docs/missing.md')));assert.deepEqual((await app.invoke('files.workspaceSnapshot',{kind:'task',taskId:C.taskId})).state,prev.state);unchanged();await shot('B033-worktree-missing');return{reopened,fault};
 });
 await record('A079-global-official-only','actual global library exactly official six role templates and one official software engineering team; no extra official Zentao Bot/team',async()=>{
  await closeRight();await click(by('[data-testid=nav-bots]'));await wait(by('[data-testid=bot-library]'));
  await click(tab('数字员工'));const roles=await until(()=>app.evaluate("([...document.querySelectorAll('.wy-bot-library-list .wy-bot-row-link')].map(e=>({name:e.querySelector('strong')?.textContent,text:e.innerText})))"),xs=>xs.length>=6,'actual official six Bot list');
  assert.deepEqual(roles.map(x=>x.name).sort(),['研发经理','产品经理','主架构师','独立架构师','研发工程师','测试工程师（QA）'].sort());assert(!roles.some(x=>/禅道|备用|发布/.test(x.name)));await shot('A079-official-six-only');
  await click(tab('团队模板'));const teams=await until(()=>app.evaluate("([...document.querySelectorAll('.wy-bot-library-list .wy-bot-row-link')].map(e=>({name:e.querySelector('strong')?.textContent,text:e.innerText})))"),xs=>xs.some(x=>x.name==='AI 软件研发团队'),'actual official team list');
  assert.equal(teams.length,1);assert(teams[0].text.includes('6 位成员')&&teams[0].text.includes('官方'));await click(by('.wy-bot-library-list .wy-bot-row-link','AI 软件研发团队',{prefix:true}));await expectText('AI 软件研发团队');await shot('A079-official-team-only');unchanged();return{roles,teams};
 });
 await record('A079-project-start-options','actual new project team start has one official team, custom/manual/AI options without invoking provider or saving',async()=>{
  const row='[data-testid=sidebar-project][data-project-id='+JSON.stringify(fixture.emptyProjectId)+']';await wait(by(row));await click(by(row+' [data-testid=sidebar-project-team]'));await expectText('创建项目数字员工团队');
  const options=await until(()=>app.evaluate("(()=>{const label=[...document.querySelectorAll('.wy-project-bots label.wy-bot-field')].find(l=>l.querySelector(':scope > span')?.textContent==='来源');return [...(label?.querySelector('select')?.options??[])].map(o=>({value:o.value,text:o.textContent}));})()"),xs=>xs.some(x=>x.text==='AI 软件研发团队')&&xs.some(x=>x.value==='custom'),'actual team start choices');
  const official=options.filter(o=>!['custom','ai'].includes(o.value)&&!o.value.startsWith('copy:'));assert.deepEqual(official.map(x=>x.text),['AI 软件研发团队']);assert(options.some(x=>x.value==='ai'));assert(!options.some(x=>/禅道|独立编排|发布/.test(x.text)));await shot('A079-project-start');unchanged();return{options};
 });
 await record('A079-existing-global-plugin','actual old normal Zentao plugin detail/capability metadata still present, no connection, examples, calls or data requests',async()=>{
  await click(by('[data-testid=nav-apps]'));await until(()=>app.evaluate("([...document.querySelectorAll('.m10-nav.installed span[title]')].map(e=>e.title))"),xs=>xs.includes('禅道'),'actual installed old plugin');
  await click(by('.m10-nav.installed:has(span[title="禅道"])'));await expectText('禅道');const detail=await until(()=>app.evaluate("({title:document.querySelector('.m13-detail h1')?.innerText??document.querySelector('.m13-detail h2')?.innerText,rows:[...document.querySelectorAll('.m13-detail .m13-section .m13-row')].map(e=>e.innerText),text:document.querySelector('.m13-detail')?.innerText})"),v=>v.rows.some(x=>x.includes('读取'))&&v.rows.some(x=>x.includes('写入')),'old plugin actual capabilities classification');
  assert(detail.text.includes('禅道'));assert.equal(counts().application_connections,0);await shot('A079-existing-plugin-detail');unchanged();return{detail,noExternalOperation:true};
 });
 await record('A079-existing-ordinary-project-plugin-entry','actual historical ordinary Task project plugin dialog and its actual Manage→project external plugin settings, without external connection, invocation or mutation',async()=>{
  const s=by('[data-testid=sidebar-agent-task][data-task-id='+JSON.stringify(fixture.parent)+']');if(!await has(s)){const row='[data-testid=sidebar-project][data-project-id='+JSON.stringify(fixture.projectId)+']';const collapsed=by(row+' [data-testid=sidebar-project-toggle][aria-expanded=false]');if(await has(collapsed))await click(collapsed);await wait(s);}await clickRevealed(s);await wait(by('.agent-task-view:not(.loading)'));await click(by('button[aria-label="项目插件"]'));await expectText('管理项目插件');
  const dialog=await app.evaluate("([...document.querySelectorAll('[role=dialog]')].map(e=>e.innerText)).find(s=>s.includes('管理项目插件'))??null");assert(dialog?.includes('业务操作仍按当前档位和插件最高档位裁定'));await shot('A079-ordinary-task-plugin-dialog');
  await click(button('管理项目插件'));await wait(by('.m13-project-plugins'));await click(by('.m13-project-plugins [role=tab]','外部',{prefix:true}));
  const setting=await until(()=>app.evaluate("({title:document.querySelector('.m13-project-plugins')?.getAttribute('aria-label'),text:document.querySelector('.m13-project-plugins')?.innerText,cards:[...document.querySelectorAll('.m13-project-plugins .m13-pp-card')].map(e=>e.innerText)})"),v=>v.text?.includes('禅道'),'actual old external project plugin controls');
  assert(setting.title?.includes('B033 Git 私有工作副本项目'));await shot('A079-ordinary-project-legacy-plugin-settings');unchanged();return{dialog,setting,noExternalAction:true};
 });
 unchanged();await quit('B033/A079 exact normal exit');
}catch(error){result.fatal=String(error);result.stack=error.stack;if(error.electronStartupLogs)writeFileSync(join(out,'startup-error.log'),error.electronStartupLogs,{mode:0o600});if(error.electronStartupProcess)result.startupProcess=error.electronStartupProcess;if(app)try{await shot('fatal');}catch{};if(app)try{await quit('fatal cleanup');}catch(e){result.cleanupError=String(e);}}
finally{result.finishedAt=new Date().toISOString();save();console.log(JSON.stringify({out,steps:result.steps.map(x=>({id:x.id,state:x.state,message:x.message})),fatal:result.fatal,exits:result.exits},null,2));if(result.fatal||result.steps.some(s=>s.state!=='observed-pass'))process.exitCode=1;}
