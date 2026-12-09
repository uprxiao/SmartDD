import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),pack=realpathSync(join(root,'..','DEV14a-source')),
  executable=join(root,'..','DEV14a-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(root,'..','DEV14a-release/mac-arm64/WillYou.app/Contents/Resources/app.asar');
const out=join(root,process.argv[2]||'B066-run-1');
assert(root.endsWith('/DEV14a-E-C')&&root.startsWith('/private/tmp/willyou-bot-development.')&&!existsSync(out)&&existsSync(asar)&&existsSync(executable)&&out.startsWith(root+'/'));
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
const rowName=name=>accessible(name,'.wy-bot-library-list'),editorTab=name=>by('.wy-bot-editor button[role=tab]',name),configName='验收版本合同员',secondName='验收制度核对员';
const sopField=()=>field('SOP.md · 工作步骤与协作规范','textarea','.wy-bot-editor');
const descField=()=>field('职责简介','textarea','.wy-bot-editor');
const listTemplates=()=>app.invoke('botConfig.templates',{includeArchived:true}),findTemplate=async name=>(await listTemplates()).find(x=>x.revision.config.name===name);
const teams=p=>app.invoke('botTeams.list',{projectId:p.id,includeArchived:true});
const getTeam=(p,t)=>app.invoke('botTeams.team',{projectId:p.id,teamId:t.id});
const roleRows=()=>app.evaluate("[...document.querySelectorAll('.wy-bot-library-list .wy-bot-row-link')].map(el=>el.getAttribute('aria-label')).sort()");
const checkedRows=()=>app.evaluate("[...document.querySelectorAll('input[name=wy-team-lead]')].map(el=>({value:el.value,checked:el.checked}))");
const typeId=async name=>(await app.invoke('botConfig.workTypes')).find(x=>x.name===name)?.id;
const memberBtn=m=>accessible(m.revision.config.name+' · '+m.id,'.wy-bot-member-grid');
const newProject=async(name,key)=>{const p=join(out,key);mkdirSync(p,{mode:0o700});writeFileSync(join(p,'README.md'),'# Synthetic private project\n');return await app.invoke('projects.create',{name,description:'isolated fixture only',aliases:[],rulesPath:null},[{label:'private fixture',path:p}])};
const shellRows=()=>app.evaluate("[...document.querySelectorAll('[data-testid=sidebar-bot-group]')].map(x=>({text:x.innerText,current:x.getAttribute('aria-current')}))");
const assertExact=async(get,predicate,label)=>await until(get,predicate,label);
const saveTemplate=async(name,number)=>{await click(button('保存新版本'));return await until(()=>findTemplate(name),t=>t?.revision.number===number,'template v'+number);};
async function clearPickerSearch(){await input(field('添加数字员工','input'),'');}
const pickerNames=()=>app.evaluate("[...document.querySelectorAll('.wy-bot-picker .wy-bot-select-row strong')].map(el=>el.textContent).sort()");
async function pick(name){const idx=await app.evaluate(expression(function(name){const rows=[...document.querySelectorAll('.wy-bot-picker .wy-bot-select-row')];return rows.findIndex(e=>e.querySelector('strong')?.textContent===name);},name));assert(idx>=0,'actual picker row missing '+name);await click(by('.wy-bot-picker .wy-bot-select-row button','添加',{index:idx}));}
const selectType=(scope,id)=>selectValue(by(scope+' select[aria-label="工作类型筛选"]'),id);
const selectModel=(scope,id)=>selectValue(by(scope+' select[aria-label="模型筛选"]'),id);
const configData=join(out,'data'),configHome=join(out,'home');
let p1,p2,t1,versionTemplate,second,custom,vtMember,vtTeam,reviewer,vtP,official;

const readField=async (label,tag)=>app.evaluate(expression(function(l,t){const x=[...document.querySelectorAll('.wy-bot-editor label.wy-bot-field')].find(el=>el.querySelector(':scope > span')?.textContent===l)?.querySelector(t);return x?{value:x.value,disabled:x.matches(':disabled')}:null;},label,tag));
async function copyFixture(original,name,config={}){return await app.invoke('botConfig.copyTemplate',{templateId:original.id,revisionId:original.revision.id,config:{...original.revision.config,name,...config}});}
async function teamFixture(project,name,templates){const slots=templates.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));await app.invoke('botTeams.createTeam',{projectId:project.id,name,source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});return (await teams(project))[0];}
async function reloadPage(){await app.cdp('Page.reload');await app.waitFor('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))',15000,{navigation:true});}
const fixtures=JSON.parse(readFileSync(join(root,'preflight.json'),'utf8')).avatarFixtures;
for(const f of fixtures){assert(f.path.startsWith(join(root,'avatar-inputs')+'/')&&sha(readFileSync(f.path))===f.sha256);}
const avatarName='头像实例 B004';
const editorAvatar=()=>app.evaluate("(()=>{const e=document.querySelector('.wy-bot-editor .wy-bot-editor-avatar .wy-bot-avatar'),i=e?.querySelector('img'),c=document.querySelector('.wy-bot-editor input[type=color]'),f=document.querySelector('.wy-bot-editor input[type=file]');return e?{text:e.textContent,color:getComputedStyle(e).backgroundColor,colorValue:c?.value,img:i?{src:i.getAttribute('src'),width:i.naturalWidth,height:i.naturalHeight,complete:i.complete}:null,files:[...(f?.files??[])].map(x=>({name:x.name,type:x.type,size:x.size}))}:null})()");
const avatarSha=a=>a?.img?.src?.startsWith('data:')?sha(Buffer.from(a.img.src.split(',')[1],'base64')):null;
const currentTemplate=()=>findTemplate(avatarName);
const avatarView=async (spec)=>app.evaluate(expression(function(s){const e=document.querySelector(s),i=e?.querySelector('img');return e?{text:e.textContent,color:getComputedStyle(e).backgroundColor,img:i?{src:i.getAttribute('src'),width:i.naturalWidth,height:i.naturalHeight,complete:i.complete}:null}:null;},spec));
function colorRGB(hex){return 'rgb('+[1,3,5].map(i=>parseInt(hex.substring(i,i+2),16)).join(', ')+')';}
async function nativeAvatarRequest(kind,fixture){
 const spec=kind==='color'?by('.wy-bot-editor input[type=color]'):by('.wy-bot-editor input[type=file]');
 let point;const deadline=Date.now()+12000;while(Date.now()<deadline){point=await app.evaluate(expression(locate,spec));if(point.clickable)break;if(point.scroll?.delta){await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:point.scroll.x,y:point.scroll.y,deltaX:0,deltaY:point.scroll.delta});}await pause(100);}
 assert(point?.clickable,'actual native '+kind+' control unavailable');await assertOwned();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});
 const before=await editorAvatar();const n=++nativeCount,ready={sequence:n,kind,pid:app.processId,pidIdentity:ownedStart,target:ownedTarget,data:userData,app:executable,spec,visiblePoint:point,before,desired:fixture??{color:'#336699 or another explicit legitimate changed color'},state:'ready',at:new Date().toISOString()};
 result.chooserRequests??=[];result.chooserRequests.push(ready);save();writeFileSync(join(out,'native-request.json'),JSON.stringify(ready,null,2)+'\n');console.log('NATIVE_AVATAR_READY '+JSON.stringify({sequence:n,kind,desired:ready.desired,pid:ready.pid}));
 const end=Date.now()+100000;let observed=before,ack=null;
 while(Date.now()<end){
  const ackPath=join(out,'native-confirm-'+n+'.json'),st=join(out,'native-stop-'+n+'.json');
  if(existsSync(st)){ready.stop=JSON.parse(readFileSync(st,'utf8'));break;}
  await assertOwned();observed=await editorAvatar();
  if(existsSync(ackPath)){ack=JSON.parse(readFileSync(ackPath,'utf8'));if(kind==='color'){if(observed?.colorValue!==before.colorValue&&/^#[a-f0-9]{6}$/i.test(observed.colorValue))break;}else if(observed?.files.some(x=>x.name===fixture.name&&x.size===fixture.bytes)){if(fixture.valid&&avatarSha(observed)!==fixture.sha256){}else break;}}
  await pause(200);
 }
 ready.after=observed;ready.ack=ack;ready.state=(kind==='color'?!!ack&&observed?.colorValue!==before.colorValue:!!ack&&observed?.files.some(x=>x.name===fixture.name&&x.size===fixture.bytes)&&(fixture.valid?avatarSha(observed)===fixture.sha256:true))?'committed':'blocked';
 ready.finishedAt=new Date().toISOString();save();writeFileSync(join(out,'native-request.json'),JSON.stringify(ready,null,2)+'\n');
 return ready;
}
async function templateAvatarActual(t,expected){
 const a=await until(editorAvatar,x=>x?.img?.complete&&x.img.width>0&&avatarSha(x)===expected.sha256,'actual reopened image pixels/bytes');
 assert.equal(a.img.width,expected.size[0]);assert.equal(a.img.height,expected.size[1]);assert.equal(t.revision.config.avatar.kind,'image');assert.equal(t.revision.config.avatar.mime,expected.mime);assert.equal(sha(Buffer.from(t.revision.config.avatar.base64,'base64')),expected.sha256);return a;
}
async function showProjectAvatar(p,t,member){await goProjectBots(p.id);await click(tab('管理团队'));await click(memberBtn(member));return await avatarView('[data-testid=sidebar-project][data-project-id='+JSON.stringify(p.id)+'] [data-testid=sidebar-project-team] .wy-bot-avatar');}
async function openTemplate(){await goLibrary();await click(tab('数字员工'));await click(rowName(avatarName));await click(editorTab('基本信息'));}
try{
 await boot('DEV14a B004 actual local native chooser',configData,configHome);
 await goLibrary();await click(tab('数字员工'));await click(rowName('研发经理'));await click(button('复制'));await input(field('名称','input','.wy-bot-detail'),avatarName);
 const initialPreview=await editorAvatar();assert.equal(initialPreview.text,'头');
 const color=await nativeAvatarRequest('color',null);
 const currentPreview=await editorAvatar();assert.equal(currentPreview.text,'头');const initialHex=currentPreview.colorValue;assert(/^#[a-f0-9]{6}$/i.test(initialHex));
 // If OS or native color blocked, exact explicit color change remains missing; do not fake a value.
 await click(button('创建副本'));let t=await until(currentTemplate,v=>v?.revision.number===1,'actual initials template V1');assert.deepEqual(t.revision.config.avatar,{kind:'initials',color:initialHex.toLowerCase()});await openTemplate();const badge=await editorAvatar();assert.equal(badge.text,'头');assert.equal(badge.color,colorRGB(initialHex));await shot('B004-initial-template');
 const p=await newProject('B004 实际头像项目','avatar-project'),team=await teamFixture(p,'B004 头像群',[t]);let member=team.members[0];assert.equal(member.sourceVersion,1);
 await reloadPage();const groupBadge=await showProjectAvatar(p,team,member);assert.equal(groupBadge.text,'头');assert.equal(groupBadge.color,colorRGB(initialHex));await shot('B004-initial-group');
 result.steps.push({id:'B004-initial-avatar',state:color.state==='committed'?'observed-pass':'observed-partial',details:{actualColorChanged:color.state==='committed',initialName:avatarName,hex:initialHex,templateId:t.id,templateRevision:t.revision.id,memberId:member.id,templateBadge:badge,groupBadge,reason:color.state}});save();
 let completed=0;
 for(const f of fixtures.filter(x=>x.valid)){
  await openTemplate();
  const old=t,req=await nativeAvatarRequest('file',f);if(req.state!=='committed'){result.steps.push({id:'B004-'+f.format,state:'observed-blocked',details:{native:req.state,stop:req.stop,previousRevision:t.revision.id}});save();break;}
  const preview=await until(editorAvatar,a=>a?.img?.complete&&a.img.width===f.size[0]&&a.img.height===f.size[1]&&avatarSha(a)===f.sha256,'actual selected image decoded in renderer');await shot('B004-selected-'+f.format);
  t=await saveTemplate(avatarName,old.revision.number+1);assert(t.revision.id!==old.revision.id);await click(rowName('研发经理'));await click(rowName(avatarName));const reopened=await templateAvatarActual(t,f);await shot('B004-reopened-'+f.format);
  await showProjectAvatar(p,team,member);const prior=(await getTeam(p,team)).members[0];assert.equal(prior.revision.id,member.revision.id);assert.equal(prior.sourceVersion,old.revision.number);assert.equal(prior.updateGap,1);
  await click(button('落后 1 版 · 更新预览'));await expectText('手动更新模板 V'+prior.sourceVersion+' → V'+t.revision.number);await click(by('.wy-bot-member-detail details summary label','avatar'));
  await click(button('确认更新到最新模板'));const next=await until(()=>getTeam(p,team),v=>v.members[0].sourceVersion===t.revision.number&&v.members[0].updateGap===0,'actual explicit member avatar version update');member=next.members[0];assert.equal(member.id,prior.id);assert.equal(member.revision.config.avatar.kind,'image');assert.equal(sha(Buffer.from(member.revision.config.avatar.base64,'base64')),f.sha256);
  const gsel='[data-testid=sidebar-project][data-project-id='+JSON.stringify(p.id)+'] [data-testid=sidebar-project-team] .wy-bot-avatar';const g=await until(()=>avatarView(gsel),v=>v?.img?.complete&&avatarSha(v)===f.sha256,'actual project group avatar exact decoded');assert.equal(g.img.width,f.size[0]);assert.equal(g.img.height,f.size[1]);await shot('B004-group-'+f.format);
  const history=await app.invoke('botConfig.templateHistory',{templateId:t.id});assert.equal(history.length,t.revision.number);assert.equal((await app.invoke('botConfig.templateRevision',{templateId:old.id,revisionId:old.revision.id})).revision.id,old.revision.id);
  result.steps.push({id:'B004-'+f.format,state:'observed-pass',details:{fixture:f,select:req,template:{id:t.id,revision:t.revision.id,number:t.revision.number},preview,reopened,explicitMemberVersion:{id:member.id,revision:member.revision.id,source:member.sourceVersion},groupBadge:g,history:history.map(x=>({id:x.id,number:x.number}))}});completed++;save();
 }
 if(completed===3){
  await openTemplate();const old=t,oldHistory=await app.invoke('botConfig.templateHistory',{templateId:t.id}),bad=fixtures.find(x=>!x.valid);const req=await nativeAvatarRequest('file',bad);
  if(req.state==='committed'){
    await click(button('保存新版本'));const e=await until(()=>app.evaluate("([...document.querySelectorAll('[role=alert]')].map(e=>e.innerText).join('\\n'))"),v=>/头像|图片|格式|解码/.test(v),'actual nonimage original save rejection');await shot('B004-invalid-rejected');assert.deepEqual(await currentTemplate(),old);assert.deepEqual(await app.invoke('botConfig.templateHistory',{templateId:t.id}),oldHistory);
    await click(rowName('研发经理'));await click(rowName(avatarName));const final=await templateAvatarActual(old,fixtures.find(x=>x.format==='WEBP'));assert.equal(avatarSha(final),fixtures.find(x=>x.format==='WEBP').sha256);const mm=(await getTeam(p,team)).members[0];assert.equal(mm.id,member.id);assert.equal(mm.revision.id,member.revision.id);await shot('B004-original-webp-retained');
    result.steps.push({id:'B004-invalid-nonimage',state:'observed-pass',details:{actualFileSelected:true,error:e,noNewRevision:true,templateId:t.id,previousRevision:old.revision.id,retainedAvatar:final,history:oldHistory.map(v=>v.id)}});
  } else {
    assert.deepEqual(await currentTemplate(),old);assert.deepEqual(await app.invoke('botConfig.templateHistory',{templateId:t.id}),oldHistory);result.steps.push({id:'B004-invalid-nonimage',state:'observed-blocked',details:{native:req,unchangedHistory:true,reason:'native picker did not submit file; app native-image rejection not exercised'}});
  }
  save();
 }
 const counts=Object.fromEntries(['agent_tasks','capability_runs','bot_work_runs','agent_turns','bot_admissions','ai_profiles','ai_providers','app_secrets'].map(t=>[t,sql('SELECT count(*) n FROM '+t)[0].n]));assert(Object.values(counts).every(n=>n===0));result.finalCounts=counts;await quit('B004 normal exit');
}catch(error){result.fatal=String(error);result.stack=error.stack;if(error.electronStartupLogs)writeFileSync(join(out,'startup-error.log'),error.electronStartupLogs,{mode:0o600});if(error.electronStartupProcess)result.startupProcess=error.electronStartupProcess;if(app)try{await shot('fatal');}catch{};if(app)try{await quit('fatal cleanup');}catch(e){result.cleanupError=String(e);}}
finally{result.finishedAt=new Date().toISOString();save();console.log(JSON.stringify({out,steps:result.steps.map(s=>({id:s.id,state:s.state,message:s.message})),fatal:result.fatal,launches:result.launches.length,exits:result.exits},null,2));if(result.fatal||result.steps.some(s=>s.state!=='observed-pass'))process.exitCode=1;}
