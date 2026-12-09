import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),pack=join(root,'DEV06-package-source'),
  executable=join(root,'DEV11a-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(root,'DEV11a-release/mac-arm64/WillYou.app/Contents/Resources/app.asar');
const out=join(root,process.argv[2]||'DEV11a-app-1');
assert(root.startsWith('/private/tmp/willyou-bot-development.')&&!existsSync(out)&&existsSync(asar)&&existsSync(executable));
mkdirSync(out,{mode:0o700});
const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex'),result={schema:1,kind:'actual packaged UI, isolated local fixture, no native model/provider calls',startedAt:new Date().toISOString(),executable,asarSHA256:sha(readFileSync(asar)),steps:[],launches:[],exits:[]};
let app,instance=0,userData;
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
      assert.equal(await app.evaluate('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))'),true);
      await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});
      await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:last.x,y:last.y});
      await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:last.x,y:last.y});return last;
    }
    if(last.hover)await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});
    if(last.scroll?.delta)await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:last.scroll.x,y:last.scroll.y,deltaX:0,deltaY:last.scroll.delta});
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
  app=await openElectron({userData,executable,cwd:pack,inspectMain:true,env:{HOME:home,SMARTDD_CLI_HOME:home,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',SMARTDD_USER_DATA:userData}});
  const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()}))}})()",{label:'private-app-identity',synchronous:true});
  assert.equal(info.pid,app.processId);assert.equal(realpathSync(info.exec),realpathSync(executable));assert.equal(info.data,data);assert.equal(info.packaged,true);
  result.launches.push({label,info,os:execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),observedViewport:await app.evaluate('({width:innerWidth,height:innerHeight})')});save();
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

const data=join(out,'userdata'),home=join(out,'home');const fixtureRoot=join(out,'projects');mkdirSync(fixtureRoot,{mode:0o700});
const allTasks=()=>sql('SELECT count(*) n FROM agent_tasks')[0].n,allRuns=()=>sql('SELECT count(*) n FROM bot_work_runs')[0].n;
const header=()=>by('[data-testid="agent-workspace-panel-header"]');
const fileTab=path=>by('.fw-tab [role="tab"][title='+JSON.stringify(path)+']');
const contentSnapshot=()=>app.evaluate("document.querySelector('.cm-content')?.cmTile?.root?.view?.state.doc.toString()??null");
const focusGroup=async(name)=>{await click(by('[data-testid="sidebar-bot-group"]',name));await wait(by('[data-testid="bot-group-messages"]'));await expectText(name);};
const dims=async(width,height)=>{
  const identity=userData;
  const after=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(identity)+")throw Error('wrong window');const w=E.BaseWindow.getAllWindows().find(w=>w.isVisible());if(!w)throw Error('test window missing');w.setSize("+width+","+height+");return w.getBounds();})()",{label:'isolated-window-resize',synchronous:true});
  await app.waitFor('Math.abs(innerWidth-'+after.width+')<30 && Math.abs(innerHeight-'+after.height+')<70',5000);return after;
};
const cases=[];
try{
 await boot('private packaged group/workspace',data,home);
 const official=(await app.invoke('botTeams.templates'))[0];assert(official?.revision?.config?.slots?.length===6);
 for(const label of ['P1','P2']){
   const path=join(fixtureRoot,label);mkdirSync(join(path,'docs'),{recursive:true,mode:0o700});
   const text='# '+label+' · 实际原目录独立文本\n唯一标记 '+label+'-SPEC-MARKER\n';
   writeFileSync(join(path,'docs','spec.md'),text);writeFileSync(join(path,'docs','nested-long-真实文件名-ABCDEFGHIJKLMNOPQRSTUVWXYZ-1234567890.txt'),'fixture long');
   const project=await app.invoke('projects.create',{name:'DEV11a '+label,description:'private benign test',aliases:[],rulesPath:null},[{label:'fixture',path}]);
   const team=await app.invoke('botTeams.createTeam',{projectId:project.id,name:'DEV11a 群 '+label,source:{kind:'template',templateId:official.id,revisionId:official.revision.id,selectedSlotIds:official.revision.config.slots.map(s=>s.slotId),leadSlotId:official.revision.config.leadSlotId}});
   cases.push({label,path,text,project,team,title:label+' 独立文件核查'});
 }
 await app.cdp('Page.reload');await app.waitFor('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))',15000,{navigation:true});
 for(const c of cases){
   await record('M18-B033','actual UI '+c.label+' creates an independent goal and opens exact project Markdown',async()=>{
     if(await has(header()))await click(by('button[title="收起右侧面板"]'));await focusGroup(c.team.name);if(await has(header()))await click(by('button[title="收起右侧面板"]'));const msg=by('textarea[aria-label="给团队发消息"]');await click(button('发起独立工作'));
     await input(msg,c.title+'\n[普通项目资料](docs/spec.md)\n[本地合成原型](http://127.0.0.1:43210/fixture)');
     await click(accessible('发送给团队'));await wait(by('h2',c.title));
     await click(button('修改需求'));await wait(by('[data-testid="bot-work-draft"]'));await click(button('添加验收条件'));
     await input(by('input[aria-label="验收条件 1"]'),'仅从本项目原路径核当前普通资料');
     await click(button('保存需求草稿'));await wait(by('[data-testid="bot-requirement-card"]'));await click(button('确认此需求版本'));await expectText('需求已确认');
     const work=(await app.invoke('botWorks.list',{projectId:c.project.id,teamId:c.team.id})).find(w=>w.requirement.title===c.title);assert(work&&work.confirmation&&!work.run);c.work=work;
     const link=by('[data-testid="bot-requirement-card"] a[data-bot-link]','普通项目资料');
     await click(link);await wait(fileTab(join(c.path,'docs','spec.md')));
     await until(contentSnapshot,v=>v===c.text,'actual code mirror document');
     const snap=await until(()=>app.invoke('files.workspaceSnapshot',{kind:'project',projectId:c.project.id}),v=>v.state?.active?.relativePath==='docs/spec.md','actual persisted workspace route');
     assert.equal(snap.state.active.sourcePath,c.path);await shot(c.label+'-exact-file');
     const close=by('.fw-tab:has([title='+JSON.stringify(join(c.path,'docs','spec.md'))+']) button[aria-label^="关闭"]');await click(close);
     await app.waitFor('!document.querySelector('+JSON.stringify('.fw-tab [title="'+join(c.path,'docs','spec.md')+'"]')+')',8000);
     await click(by('[data-testid="bot-group-messages"] a[data-bot-link]','普通项目资料'));await wait(fileTab(join(c.path,'docs','spec.md')));
     await until(contentSnapshot,v=>v===c.text,'actual same original group message reopen');
     assert.equal(allTasks(),0);assert.equal(allRuns(),0);
     return {projectId:c.project.id,teamId:c.team.id,workId:work.id,root:snap.state.active,contentHash:sha(Buffer.from(c.text)),sameOriginalReopen:true,actualTasks:allTasks(),actualWorkRuns:allRuns()};
   });
 }
 const c=cases[0];await focusGroup(c.team.name);
 if(c.work)await click(by('.wy-bot-work-list button',c.title,{prefix:true}));
 await record('M18-B035 (no-owner negative)','actual draft local web link is clickable and explicitly blocked without fictional task/browser owner, no network',async()=>{
  await click(by('[data-testid="bot-requirement-card"] a[data-bot-link]','本地合成原型'));await expectText('没有可核的项目浏览器 owner');await shot('no-owner-explicit');
  assert.equal(allTasks(),0);assert.equal(allRuns(),0);assert.equal(sql('SELECT count(*) n FROM capability_runs')[0].n,0);
  return {owner:'not verified',actualTasks:allTasks(),actualRuns:allRuns(),noBrowserRequest:true};
 });
 await record('M18-B031 (layout and both theme/size observations)','actual one workspace header collapses/opens/maximizes/restores across two theme and viewport variants',async()=>{
   const states=[];
   for(const [theme,size] of [['ylight',[1440,900]],['ydark',[980,720]]]){
     await app.invoke('appSettings.update','theme',theme);await app.cdp('Page.reload');
     await app.waitFor('document.documentElement.classList.contains('+JSON.stringify(theme)+') && Boolean(document.querySelector("[data-testid=nav-settings]"))',12000,{navigation:true});
     const bounds=await dims(...size);await focusGroup(c.team.name);
     if(await has(by('[data-testid="agent-workspace-panel-header"]')))await click(by('button[title="收起右侧面板"]'));
     const collapsed=await app.evaluate('(()=>{const x=document.querySelector("[data-testid=bot-titlebar-actions]");return x?[...x.querySelectorAll("button")].map(b=>b.title):[]})()');
     assert.equal(collapsed.length,3);assert(collapsed.some(s=>s.includes('最大化'))&&collapsed.some(s=>s.includes('打开右侧'))&&collapsed.some(s=>s.includes('终端抽屉')));await shot(theme+'-collapsed');
     await click(by('[data-testid=bot-titlebar-actions] button[title="最大化面板"]'));await wait(header());
     await app.waitFor('document.querySelector("[data-testid=agent-workspace-panel]")?.dataset.maximized==="true"',8000);
     const max=await app.evaluate('({headers:document.querySelectorAll("[data-testid=agent-workspace-panel-header]").length,collapsed:document.querySelectorAll("[data-testid=bot-titlebar-actions]").length,inert:document.querySelector("[data-testid=main-body]").inert})');assert.deepEqual(max,{headers:1,collapsed:0,inert:true});await shot(theme+'-max');
     await click(by('button[title="还原面板"]'));await app.waitFor('document.querySelector("[data-testid=agent-workspace-panel]")?.dataset.maximized==="false"',5000);
     const layout=await app.evaluate('(()=>{const main=document.querySelector("[data-testid=main-body]").getBoundingClientRect(),panel=document.querySelector("[data-testid=agent-workspace-panel]").getBoundingClientRect();return {mainWidth:main.width,panelWidth:panel.width,viewport:innerWidth,header:document.querySelector("[data-testid=agent-workspace-panel-header]").getBoundingClientRect().toJSON()}})()');
     assert(layout.mainWidth>100&&layout.panelWidth>100);await shot(theme+'-restored');await click(by('button[title="收起右侧面板"]'));await wait(by('[data-testid=bot-titlebar-actions]'));states.push({theme,bounds,collapsed,max,layout});
   }
   return states;
 });
 // UI-sent harmless shell commands in this synthetic project only. This is
 // actual Electron/xterm/PTY interaction; no global foreground input.
 await record('M18-B036 (local PTY E only)','actual group bottom terminal selected registered directory, shell reads exact fixture, independent from model',async()=>{
   await focusGroup(c.team.name);if(c.work)await click(by('.wy-bot-work-list button',c.title,{prefix:true}));
   if(await has(by('[data-testid="agent-workspace-panel-header"]')))await click(by('button[title="收起右侧面板"]'));
   await click(by('[data-testid=bot-titlebar-actions] button[title^="底部终端抽屉"]'));await wait(by('[data-testid=agent-terminal]'));
   await app.waitFor('Boolean(document.querySelector("[data-testid=agent-terminal] .xterm-rows"))&&!document.querySelector(".agent-terminal-opening")',12000);
   const terminalBounds=await app.evaluate("(()=>{const t=document.querySelector('[data-testid=agent-terminal]'),surface=t?.querySelector('.xterm-screen');return {terminal:t?.getBoundingClientRect().toJSON(),surface:surface?.getBoundingClientRect().toJSON(),viewport:{width:innerWidth,height:innerHeight},focus:document.hasFocus()}})()");
   assert(terminalBounds.terminal.bottom<=terminalBounds.viewport.height+1&&terminalBounds.surface.height>10&&terminalBounds.surface.bottom<=terminalBounds.viewport.height+2,JSON.stringify(terminalBounds));
   await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});
   await click(by('[data-testid=agent-terminal] .xterm-screen'));
   await app.waitFor("document.activeElement?.classList.contains('xterm-helper-textarea')",5000);

   const key=async(key,code,windowsVirtualKeyCode)=>{await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key,code,windowsVirtualKeyCode});await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode});};
   const type=async(value)=>{for(const ch of value){const code=/[a-z]/i.test(ch)?'Key'+ch.toUpperCase():ch===' '?'Space':ch==='/'?'Slash':ch==='.'?'Period':ch;await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key:ch,code,windowsVirtualKeyCode:ch.toUpperCase().charCodeAt(0)});await app.cdp('Input.dispatchKeyEvent',{type:'char',key:ch,code,text:ch,unmodifiedText:ch});await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',key:ch,code});}await key('Enter','Enter',13);};
   const terminal=()=>app.evaluate('document.querySelector("[data-testid=agent-terminal] .xterm-rows")?.innerText??""');
   await type('pwd');await until(terminal,v=>v.includes(c.path),'actual shell working directory');
   await type('cat docs/spec.md');const text=await until(terminal,v=>v.includes(c.label+'-SPEC-MARKER'),'actual shell read of test project');await shot('actual-pty-cwd');
   assert.equal(allRuns(),0);assert.equal(allTasks(),0);
   await click(by('[data-testid=bot-titlebar-actions] button[title="打开右侧面板"]'));await wait(header());await click(by('button[title="收起右侧面板"]'));await wait(by('[data-testid=agent-terminal]'));
   await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});
   await click(by('[data-testid=agent-terminal] button[title="关闭终端"]'));await app.waitFor('!document.querySelector("[data-testid=agent-terminal]")',8000);
   return {projectId:c.project.id,cwd:c.path,terminalText:text,terminalBounds,backgroundPageFocusEmulated:true,actualTaskCount:allTasks(),actualWorkRuns:allRuns(),boundary:'background Electron E; system native shortcut/PID layer separately'};
 });
 if(await has(by('[data-testid=agent-terminal] button[title="关闭终端"]')))await click(by('[data-testid=agent-terminal] button[title="关闭终端"]'));
 await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});
 if(await has(header()))await click(by('button[title="收起右侧面板"]'));
 await quit('normal isolated exit');
}catch(error){result.fatal=String(error);result.stack=error.stack;if(error.electronStartupLogs)writeFileSync(join(out,'startup-error.log'),error.electronStartupLogs,{mode:0o600});if(app)try{await shot('fatal');}catch{};if(app)try{await quit('fatal cleanup');}catch{};}
finally{result.finishedAt=new Date().toISOString();save();console.log(JSON.stringify({output:out,steps:result.steps.map(s=>({id:s.id,label:s.label,state:s.state,message:s.message})),fatal:result.fatal,launches:result.launches.length,exits:result.exits},null,2));}
if(result.fatal||result.steps.some(s=>s.state!=='observed-pass'))process.exitCode=1;
