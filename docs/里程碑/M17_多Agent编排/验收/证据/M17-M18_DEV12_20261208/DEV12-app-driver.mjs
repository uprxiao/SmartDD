import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),pack=join(root,'DEV06-package-source'),
  executable=join(root,'DEV12-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(root,'DEV12-release/mac-arm64/WillYou.app/Contents/Resources/app.asar');
const out=join(root,process.argv[2]||'DEV12-app-1');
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


const prior=join(root,'DEV11a-app-1'),data=join(prior,'userdata'),home=join(prior,'home');
const previous=JSON.parse(readFileSync(join(prior,'result.json'),'utf8'));
assert(previous.exits.some(e=>e.exit?.code===0&&e.exit?.signal===null),'Only the normally exited original isolated userData is reused');
const allTasks=()=>sql('SELECT count(*) n FROM agent_tasks')[0].n,allRuns=()=>sql('SELECT count(*) n FROM bot_work_runs')[0].n;
const header=()=>by('[data-testid="agent-workspace-panel-header"]'),drawer=()=>by('[data-testid=agent-terminal]');
const focusGroup=async(name)=>{await click(by('[data-testid="sidebar-bot-group"]',name));await wait(by('[data-testid="bot-group-messages"]'));await expectText(name);};
const dims=async(width,height)=>{
  const identity=userData;
  const after=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(identity)+")throw Error('wrong window');const w=E.BaseWindow.getAllWindows().find(w=>w.isVisible());if(!w)throw Error('test window missing');w.setSize("+width+","+height+");return w.getBounds();})()",{label:'isolated-window-resize',synchronous:true});
  await app.waitFor('Math.abs(innerWidth-'+after.width+')<30 && Math.abs(innerHeight-'+after.height+')<70',5000);return after;
};
const shellKey=async(key,code,windowsVirtualKeyCode,modifiers=0)=>{await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key,code,windowsVirtualKeyCode,modifiers});await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode,modifiers});};
const shellType=async(value)=>{
  for(const ch of value){
    const code=/[a-z]/i.test(ch)?'Key'+ch.toUpperCase():ch===' '?'Space':ch==='/'?'Slash':ch==='.'?'Period':ch;
    await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key:ch,code,windowsVirtualKeyCode:ch.toUpperCase().charCodeAt(0)});
    await app.cdp('Input.dispatchKeyEvent',{type:'char',key:ch,code,text:ch,unmodifiedText:ch});
    await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',key:ch,code});
  }
  await shellKey('Enter','Enter',13);
};
const consoleText=()=>app.evaluate('document.querySelector("[data-testid=agent-terminal] .xterm-rows")?.innerText??""');
const terminalFocus=async()=>{
  await app.waitFor('Boolean(document.querySelector("[data-testid=agent-terminal] .xterm-rows"))&&!document.querySelector(".agent-terminal-opening")',15000);
  const bounds=await app.evaluate("(()=>{const t=document.querySelector('[data-testid=agent-terminal]'),surface=t?.querySelector('.xterm-screen');return {terminal:t?.getBoundingClientRect().toJSON(),surface:surface?.getBoundingClientRect().toJSON(),viewport:{width:innerWidth,height:innerHeight},focus:document.hasFocus()}})()");
  assert(bounds.terminal.bottom<=bounds.viewport.height+1&&bounds.surface.height>10&&bounds.surface.bottom<=bounds.viewport.height+2,JSON.stringify(bounds));
  await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});await click(by('[data-testid=agent-terminal] .xterm-screen'));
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
try{
 await boot('DEV12 isolated App restart on exact previous test userData',data,home);
 const rows=sql("SELECT p.id projectId,p.name,d.id dirId,d.path,t.id teamId,t.name teamName,w.id workId FROM projects p JOIN project_dirs d ON d.project_id=p.id JOIN bot_teams t ON t.project_id=p.id JOIN bot_works w ON w.project_id=p.id ORDER BY p.name");
 const c=rows.find(x=>x.name==='DEV11a P1');assert(c&&c.path.startsWith(prior+'/projects/P1'));
 assert.equal(allTasks(),0);assert.equal(allRuns(),0);
 await record('M18-B036 local PTY E','same exact group reclick, real PTY cwd/file/PID, group focus and right panel changes',async()=>{
   await dims(1440,900);await focusGroup(c.teamName);await wait(by('h2','P1 独立文件核查'));
   if(await has(header()))await click(by('button[title="收起右侧面板"]'));
   await focusGroup(c.teamName);await focusGroup(c.teamName);const toggle=by('[data-testid=bot-titlebar-actions] button[title^="底部终端抽屉"]');
   const before=await app.evaluate(expression(locate,toggle));assert(before.clickable,JSON.stringify(before));
   if(!await has(drawer()))await click(toggle);await wait(drawer());const bounds=await terminalFocus();await shellType('pwd');await until(consoleText,v=>v.includes(c.path),'real shell cwd');
   await shellType('cat docs/spec.md');const text=await until(consoleText,v=>v.includes('P1-SPEC-MARKER'),'actual shell file bytes');
   const first=await shellPid();assert(first.cwd.includes(c.path));await shot('B036-terminal-in-viewport');
   await click(by('[data-testid=bot-titlebar-actions] button[title="打开右侧面板"]'));await wait(header());await click(by('button[title="收起右侧面板"]'));await wait(drawer());
   const afterPanels=await shellPid();assert.equal(afterPanels.pid,first.pid);assert(afterPanels.cwd.includes(c.path));
   await click(button('发起独立工作'));await input(by('textarea[aria-label="给团队发消息"]'),'P1 第二个独立目标\n仅本地验证群聚焦不会更换手动终端');
   await click(accessible('发送给团队'));await wait(by('h2','P1 第二个独立目标'));await wait(drawer());
   const afterWork=await shellPid();assert.equal(afterWork.pid,first.pid);
   await click(by('.wy-bot-work-list button','P1 独立文件核查',{prefix:true}));await wait(by('h2','P1 独立文件核查'));
   const afterReturn=await shellPid();assert.equal(afterReturn.pid,first.pid);assert(afterReturn.cwd.includes(c.path));
   await shot('B036-same-pty-after-work-switch');
   assert.equal(allTasks(),0);assert.equal(allRuns(),0);
   // Native frontmost global keyboard is not emulated here: this is E-only.
   await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});await click(by('[data-testid=agent-terminal] button[title="关闭终端"]'));await app.waitFor('!document.querySelector("[data-testid=agent-terminal]")',10000);
   let exited=false;try{execFileSync('/bin/ps',['-p',String(first.pid),'-o','pid='],{encoding:'utf8',timeout:5000});}catch{exited=true;}
   if(!exited){const end=Date.now()+10000;while(Date.now()<end){try{execFileSync('/bin/ps',['-p',String(first.pid),'-o','pid='],{encoding:'utf8',timeout:1000});}catch{exited=true;break;}await pause(100);}}
   assert(exited,'exact original shell exited only after actual UI close');
   return {original:previous.asarSHA256,projectId:c.projectId,physicalRoot:c.path,bounds,text,first,afterPanels,afterWork,afterReturn,closedOriginal:true,backgroundPageFocusEmulated:true,actualTasks:allTasks(),actualWorkRuns:allRuns()};
 });
 await record('M18-B036 no directory E','real project with no registered directory can show the group but cannot open a fabricated terminal',async()=>{
   const seed=(await app.invoke('botTeams.templates'))[0];const p=await app.invoke('projects.create',{name:'DEV12 无目录',description:'isolated no-root fixture',aliases:[],rulesPath:null},[]);
   const t=await app.invoke('botTeams.createTeam',{projectId:p.id,name:'DEV12 无目录群',source:{kind:'template',templateId:seed.id,revisionId:seed.revision.id,selectedSlotIds:seed.revision.config.slots.map(s=>s.slotId),leadSlotId:seed.revision.config.leadSlotId}});
   await app.cdp('Page.reload');await app.waitFor('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))',15000,{navigation:true});
   await focusGroup(t.name);
   if(await has(header()))await click(by('button[title="收起右侧面板"]'));
   const state=await app.evaluate(expression(locate,by('[data-testid=bot-titlebar-actions] button[title^="底部终端抽屉"]')));
   assert(state.found&&!state.clickable);assert(!await has(drawer()));assert.equal(allTasks(),0);assert.equal(allRuns(),0);await shot('B036-no-root-native-control');
   return {project:p.id,team:t.id,disabled:true,noTaskRun:true};
 });
 if(await has(drawer()))await click(by('[data-testid=agent-terminal] button[title="关闭终端"]'));
 await quit('normal isolated exit after exact PTY cleanup');
}catch(error){result.fatal=String(error);result.stack=error.stack;if(app)try{await shot('fatal');}catch{};if(app)try{await quit('fatal cleanup');}catch{};}
finally{result.finishedAt=new Date().toISOString();save();console.log(JSON.stringify({output:out,steps:result.steps.map(s=>({id:s.id,state:s.state,message:s.message})),fatal:result.fatal,launches:result.launches.length,exits:result.exits},null,2));}
if(result.fatal||result.steps.some(s=>s.state!=='observed-pass'))process.exitCode=1;
