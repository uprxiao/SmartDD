import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),pack=realpathSync(join(root,'..','DEV15-source')),
  executable=join(root,'..','DEV15-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(root,'..','DEV15-release/mac-arm64/WillYou.app/Contents/Resources/app.asar');
const out=join(root,process.argv[2]||'B066-run-1');
assert(root.endsWith('/DEV15-E-root')&&root.startsWith('/private/tmp/willyou-bot-development.')&&!existsSync(out)&&existsSync(asar)&&existsSync(executable)&&out.startsWith(root+'/'));
assert.equal(createHash('sha256').update(readFileSync(asar)).digest('hex'),'9a37f47ff150da35fd315e4464da86b457cee8568f2300ee00fa2ace0dce0335');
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
  const end=Date.now()+210000;let got=old;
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
  app=await openElectron({userData,executable,cwd:pack,inspectMain:true,env:{HOME:home,SMARTDD_CLI_HOME:process.env.SMARTDD_CLI_HOME,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',SMARTDD_USER_DATA:userData,XDG_CONFIG_HOME:process.env.XDG_CONFIG_HOME,XDG_DATA_HOME:process.env.XDG_DATA_HOME,XDG_CACHE_HOME:process.env.XDG_CACHE_HOME,HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:''}});
  const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()}))}})()",{label:'private-app-identity',synchronous:true});
  assert.equal(info.pid,app.processId);assert.equal(realpathSync(info.exec),realpathSync(executable));assert.equal(info.data,data);assert.equal(info.packaged,true);
  ownedTarget=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(ownedTarget.type,'page');assert(ownedTarget.url.startsWith('file:')&&ownedTarget.url.includes('/DEV15-release/mac-arm64/WillYou.app/Contents/Resources/app.asar/out/renderer/index.html'));ownedStart=execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();const isolated=await app.mainEvaluate("({home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,data:process.env.SMARTDD_USER_DATA})",{label:'private-isolated-env',synchronous:true});assert.deepEqual(isolated,{home,cliHome:process.env.SMARTDD_CLI_HOME,data});result.launches.push({label,info,isolated,sourceTarget:ownedTarget,os:ownedStart,observedViewport:await app.evaluate('({width:innerWidth,height:innerHeight})')});save();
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

const prep=JSON.parse(readFileSync(process.env.B002_PREPARED,'utf8'));
const configData=process.env.B002_DATA,configHome=process.env.B002_HOME,profileId=process.env.B002_PROFILE,modelId=process.env.B002_MODEL;
assert(configData&&configHome&&profileId&&modelId&&configData.startsWith(root+'/../')===false&&realpathSync(configData).startsWith(root.substring(0,root.lastIndexOf('/'))+'/DEV15-A-B002-precondition/'));
assert(realpathSync(configHome).startsWith(root.substring(0,root.lastIndexOf('/'))+'/DEV15-A-B002-precondition/'));
try{
 await boot('DEV15 B002 actual blank template isolated prepared local reference',configData,configHome);
 result.precondition={path:process.env.B002_PREPARED,hash:sha(readFileSync(process.env.B002_PREPARED)),profileId,modelId};
 let saved;
 await record('B002','actual create from empty, four areas, required failure and legal local untested reference (no provider execution)',async()=>{
  await goLibrary();await click(tab('数字员工'));await click(button('新建 Bot'));await wait(by('.wy-bot-editor'));
  const sections=await app.evaluate("[...document.querySelectorAll('.wy-bot-editor button[role=tab]')].map(el=>el.textContent)");assert.deepEqual(sections,['基本信息','身份与职责','工作规范','模型与 Skills']);
  const before=await listTemplates();assert(!before.some(x=>x.revision.config.name==='合同分析员'));
  await click(button('创建 Bot'));await app.waitFor("Boolean(document.querySelector('.wy-bot-editor [role=alert]'))||document.querySelector('.wy-bot-editor')?.innerText.includes('Too small')",3000).catch(()=>{});assert.deepEqual(await listTemplates(),before);await shot('B002-invalid-empty');
  await input(field('名称','input','.wy-bot-editor'),'合同分析员');await input(descField(),'核对已确认合同');
  await click(editorTab('身份与职责'));await input(field('SOUL.md · 身份与专业原则','textarea'),'身份：合同事实');await input(field('Scope · 职责、边界与交付','textarea'),'范围：只读确认文档');
  await click(editorTab('工作规范'));await input(sopField(),'步骤：阅读、核对、交付');assert(!await has(by('select[aria-label="独立复核关系"]')));
  await click(editorTab('模型与 Skills'));const spec=field('本机 Agent / Profile','select'),options=await until(()=>infoForSelect(spec,''),v=>v?.options?.length,'actual local profile options');assert(options.options.some(x=>x.value===profileId&&!x.disabled),'prepared local legal profile not in actual native select');
  await selectValue(spec,profileId);const modelField=field('目标模型','input');const model=(await app.evaluate(expression(locate,modelField))).value;if(model!==modelId)await input(modelField,modelId);
  await shot('B002-model-reference');await click(button('创建 Bot'));saved=await until(()=>findTemplate('合同分析员'),v=>v?.revision.number===1,'actual valid first version');assert(saved.id&&saved.revision.id);assert.equal(saved.revision.config.model.profileId,profileId);assert.equal(saved.revision.config.model.model,modelId);
  assert.equal(saved.revision.config.soul,'身份：合同事实');assert.equal(saved.revision.config.scope,'范围：只读确认文档');assert.equal(saved.revision.config.sop,'步骤：阅读、核对、交付');assert.equal(saved.revision.config.description,'核对已确认合同');
  const hist=await app.invoke('botConfig.templateHistory',{templateId:saved.id});assert.equal(hist.length,1);assert.equal(hist[0].id,saved.revision.id);await shot('B002-created');
  return {sections,invalidDidNotCreate:true,options,template:saved,history:hist.map(h=>({id:h.id,number:h.number}))};
 });
 assert(saved,'no valid first template created');await quit('B002 first normal exit');
 await boot('DEV15 B002 same physical private data restart',configData,configHome);
 await goLibrary();await click(tab('数字员工'));await click(rowName('合同分析员'));await wait(by('.wy-bot-editor'));
 await record('B002-reopen','same exact data after real App restart and read-only original history',async()=>{
  const reopened=await findTemplate('合同分析员');assert.deepEqual(reopened,saved);
  assert.equal((await app.evaluate(expression(locate,field('名称','input','.wy-bot-editor')))).value,'合同分析员');
  await click(editorTab('身份与职责'));assert.equal((await app.evaluate(expression(locate,field('SOUL.md · 身份与专业原则','textarea')))).value,'身份：合同事实');assert.equal((await app.evaluate(expression(locate,field('Scope · 职责、边界与交付','textarea')))).value,'范围：只读确认文档');
  await click(editorTab('工作规范'));assert.equal((await app.evaluate(expression(locate,sopField()))).value,'步骤：阅读、核对、交付');assert(!await has(by('select[aria-label="独立复核关系"]')));
  await click(editorTab('模型与 Skills'));const selected=await infoForSelect(field('本机 Agent / Profile','select'),profileId);assert.equal(selected.current,profileId);assert.equal((await app.evaluate(expression(locate,field('目标模型','input')))).value,modelId);
  const history=await app.invoke('botConfig.templateHistory',{templateId:saved.id});assert.equal(history.length,1);assert.equal(history[0].id,saved.revision.id);await shot('B002-reopened');
  const counts=Object.fromEntries(['agent_tasks','capability_runs','bot_work_runs','agent_turns','bot_admissions','app_secrets'].map(t=>[t,sql('SELECT count(*) n FROM '+t)[0].n]));assert(Object.values(counts).every(v=>v===0));
  return {template:reopened,history:history.map(h=>({id:h.id,number:h.number})),counts,profileIsLocalReferenceOnly:true};
 });
 await quit('B002 reopened normal exit');
}catch(error){result.fatal=String(error);result.stack=error.stack;if(error.electronStartupLogs)writeFileSync(join(out,'startup-error.log'),error.electronStartupLogs,{mode:0o600});if(app)try{await shot('fatal');}catch{};if(app)try{await quit('fatal cleanup');}catch(e){result.cleanupError=String(e);}}
finally{result.finishedAt=new Date().toISOString();save();console.log(JSON.stringify({out,steps:result.steps.map(s=>({id:s.id,label:s.label,state:s.state,message:s.message})),fatal:result.fatal,launches:result.launches.length,exits:result.exits},null,2));if(result.fatal||result.steps.some(s=>s.state!=='observed-pass'))process.exitCode=1;}
