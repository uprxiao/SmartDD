import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),pack=realpathSync(join(root,'..','DEV13-source')),
  executable=join(root,'..','DEV13-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(root,'..','DEV13-release/mac-arm64/WillYou.app/Contents/Resources/app.asar');
const out=join(root,process.argv[2]||'B066-run-1');
assert(root.endsWith('/DEV13-E-B')&&root.startsWith('/private/tmp/willyou-bot-development.')&&!existsSync(out)&&existsSync(asar)&&existsSync(executable)&&out.startsWith(root+'/'));
assert.equal(createHash('sha256').update(readFileSync(asar)).digest('hex'),'68fa2f4bb33b386df6bdfea7271af7c958bf5118f1fbb9b411b78b67cbaf8b4e');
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
  ownedTarget=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(ownedTarget.type,'page');assert(ownedTarget.url.startsWith('file:')&&ownedTarget.url.includes('/DEV13-release/mac-arm64/WillYou.app/Contents/Resources/app.asar/out/renderer/index.html'));ownedStart=execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();const isolated=await app.mainEvaluate("({home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,data:process.env.SMARTDD_USER_DATA})",{label:'private-isolated-env',synchronous:true});assert.deepEqual(isolated,{home,cliHome:home,data});result.launches.push({label,info,isolated,sourceTarget:ownedTarget,os:ownedStart,observedViewport:await app.evaluate('({width:innerWidth,height:innerHeight})')});save();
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
try{
 await boot('DEV13 config isolated local UI',configData,configHome);
 // Projects are data prerequisites only; all Bot creation/editing under test is UI.
 p1=await newProject('B009 项目甲','project-A');p2=await newProject('B005 添加成员筛选乙','project-B');
 await app.cdp('Page.reload');await app.waitFor('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))',15000,{navigation:true});
 official=(await app.invoke('botTeams.templates',{includeArchived:true})).find(x=>x.origin.kind==='official');
 await record('B009','project avatar actual creation, three selected slots and persistent single group, duplicate UI entry',async()=>{
  await click(by('[data-testid=nav-home]'));const projectSel='[data-testid=sidebar-project][data-project-id='+JSON.stringify(p1.id)+']';const avatar=by(projectSel+' [data-testid=sidebar-project-team]');
  await wait(avatar);assert.equal((await app.evaluate(expression(locate,avatar))).clickable,true);await click(avatar);await expectText('创建项目数字员工团队');
  const names=['研发经理','产品经理','主架构师','独立架构师','研发工程师','测试工程师（QA）'];for(const name of names.filter(n=>!['研发经理','研发工程师','测试工程师（QA）'].includes(n))){const spec=accessible('选择 '+name);await click(by('input[aria-label='+JSON.stringify('选择 '+name)+']'));assert.equal((await app.evaluate(expression(locate,by('input[aria-label='+JSON.stringify('选择 '+name)+']')))).checked,false);}
  await input(field('项目团队名称'),'B009 明确三人团队');
  const create=button('创建项目团队');await click(create);const postClick=await app.evaluate(expression(locate,create));if(postClick.clickable)await click(create);
  t1=await until(()=>teams(p1),v=>v.length===1,'first single team');const team=t1[0];t1=team;
  assert.equal(team.projectId,p1.id);assert.equal(team.members.length,3);assert.deepEqual(team.members.map(m=>m.revision.config.name).sort(),['研发经理','研发工程师','测试工程师（QA）'].sort());assert(team.members.some(m=>m.id===team.leadInstanceId&&m.revision.config.name==='研发经理'));
  await wait(by('[data-testid=project-bots]'));await shot('B009-team');
  await click(button('打开团队群'));await wait(by('[data-testid=bot-group]'));await shot('B009-group-first');
  await click(by('[data-testid=nav-bots]'));await click(by('[data-testid=nav-home]'));await click(avatar);await wait(by('[data-testid=bot-group]'));await click(avatar);await wait(by('[data-testid=bot-group]'));
  const after=await teams(p1);assert.equal(after.length,1);assert.equal(after[0].id,team.id);assert.equal(after[0].groupId,team.groupId);assert.equal(after[0].leadInstanceId,team.leadInstanceId);
  const groups=await until(shellRows,v=>v.some(x=>x.text===team.name),'one group in sidebar');assert.equal(groups.filter(x=>x.text===team.name).length,1);assert.equal(sql('SELECT count(*) n FROM agent_tasks')[0].n,0);await shot('B009-group-repeat');
  return {project:p1.id,stableTeam:team.id,group:team.groupId,lead:team.leadInstanceId,members:team.members.map(m=>({id:m.id,name:m.revision.config.name})),duplicateCreateButton:postClick,groups,zeroAgentTasks:true};
 });
 await record('B002-partial','actual blank four tabs and mandatory invalid save; available legal profile only if actual local fixture exists',async()=>{
  await goLibrary();await click(tab('数字员工'));await click(button('新建 Bot'));await wait(by('.wy-bot-editor'));
  const sections=await app.evaluate("[...document.querySelectorAll('.wy-bot-editor button[role=tab]')].map(el=>el.textContent)");assert.deepEqual(sections,['基本信息','身份与职责','工作规范','模型与 Skills']);const before=(await listTemplates()).length;
  await click(button('创建 Bot'));await app.waitFor("Boolean(document.querySelector('.wy-bot-editor [role=alert]'))||document.querySelector('.wy-bot-editor')?.innerText.includes('Too small')",3000).catch(()=>{});assert.equal((await listTemplates()).length,before);await shot('B002-blank-error');
  await input(field('名称','input','.wy-bot-editor'),'合同分析员');await input(descField(),'核对已确认合同');
  await click(editorTab('身份与职责'));await input(field('SOUL.md · 身份与专业原则','textarea'),'身份：合同事实');await input(field('Scope · 职责、边界与交付','textarea'),'范围：只读确认文档');
  await click(editorTab('工作规范'));await input(sopField(),'步骤：阅读、核对、交付');assert(!await has(by('select[aria-label="独立复核关系"]')));
  await click(editorTab('模型与 Skills'));const options=await until(()=>infoForSelect(field('本机 Agent / Profile','select'),''),v=>v?.options?.length,'actual profile options');
  const profiles=options.options.filter(x=>x.value&&!x.disabled);
  if(!profiles.length){await shot('B002-profile-unavailable');await click(button('取消','.wy-bot-detail'));return{sections,before,after:(await listTemplates()).length,profiles:options.options,complete:false,missing:'actual usable private model Profile; no authorization to bind external real account'};}
  const selected=profiles[0];await selectValue(field('本机 Agent / Profile','select'),selected.value);const model=(await app.evaluate(expression(locate,field('目标模型','input')))).value;assert(model);await input(field('目标推理档位','input'),'high');await click(button('创建 Bot'));
  const created=await until(()=>findTemplate('合同分析员'),v=>v?.revision.number===1,'actual complete empty-created template');assert.equal(created.revision.config.model.profileId,selected.value);
  await click(rowName('研发经理'));await click(rowName('合同分析员'));await click(editorTab('工作规范'));assert.equal((await app.evaluate(expression(locate,sopField()))).value,'步骤：阅读、核对、交付');await shot('B002-created-reopened');
  return {sections,before,template:created,complete:true};
 });
 await record('B005-phase1','actual create normalized work type, duplicate rejection, second template reuses same ID and immutable saved historical association',async()=>{
  await goLibrary();await click(tab('数字员工'));await click(rowName('研发经理'));await click(button('复制'));await input(field('名称','input','.wy-bot-detail'),configName);
  await input(by('input[aria-label="搜索工作类型"]'),'制度文件核对');assert.equal(await has(by('.wy-bot-check-grid label','制度文件核对')),false);
  await input(by('input[aria-label="新工作类型"]'),'制度文件核对');await click(button('添加','.wy-bot-editor'));
  custom=await until(()=>typeId('制度文件核对'),v=>!!v,'stable actual custom type id');await shot('B005-type-created');
  await input(by('input[aria-label="新工作类型"]'),'制度文件核对');await click(button('添加','.wy-bot-editor'));await app.waitFor("Boolean(document.querySelector('.wy-bot-editor')?.innerText.match(/已存在|重复/))",3000).catch(()=>{});assert.equal((await app.invoke('botConfig.workTypes')).filter(x=>x.name==='制度文件核对').length,1);await shot('B005-duplicate-rejected');
  await click(button('创建副本'));versionTemplate=await until(()=>findTemplate(configName),v=>v?.revision.number===1,'first UI-created template');assert(versionTemplate.revision.config.workTypeIds.includes(custom));
  await click(rowName('产品经理'));await click(button('复制'));await input(field('名称','input','.wy-bot-detail'),secondName);
  const tag=by('.wy-bot-check-grid label','制度文件核对');await click(tag);await click(button('创建副本'));
  second=await until(()=>findTemplate(secondName),v=>v?.revision.number===1,'second actual copy');assert(second.revision.config.workTypeIds.includes(custom));
  return {type:custom,first:versionTemplate,second};
 });
 if(versionTemplate&&second&&custom){
 await record('B005-phase2','actual global type/model filter, remove first association while second and historical original survive; actual add-member filter',async()=>{
  await goLibrary();await click(tab('数字员工'));await selectType('.wy-bot-library-list',custom);
  assert.deepEqual(await until(roleRows,v=>v.length===2,'only matching templates'),[configName,secondName].sort());
  await shot('B005-global-type');
  await selectModel('.wy-bot-library-list','gemini-4-neon');assert.deepEqual(await until(roleRows,v=>v.length===1,'matching model plus type'),[secondName]);
  await selectModel('.wy-bot-library-list','');await click(rowName(configName));await click(by('.wy-bot-check-grid label','制度文件核对'));
  const old=versionTemplate;versionTemplate=await saveTemplate(configName,2);assert(!versionTemplate.revision.config.workTypeIds.includes(custom));assert((await findTemplate(secondName)).revision.config.workTypeIds.includes(custom));
  const history=await app.invoke('botConfig.templateRevision',{templateId:old.id,revisionId:old.revision.id});assert(history.revision.config.workTypeIds.includes(custom));assert.deepEqual(versionTemplate.revision.config.roleKeys,old.revision.config.roleKeys);
  assert.deepEqual(await until(roleRows,v=>v.length===1,'only second retains selected work type'),[secondName]);await shot('B005-removed-filter');
  await selectType('.wy-bot-library-list','');
  const tp=await teams(p1);assert.equal(tp.length,1);await goProjectBots(p1.id);await click(tab('管理团队'));await click(button('添加成员'));
  await selectType('[data-testid=project-bots]',custom);
  const picker=await until(()=>app.evaluate("[...document.querySelectorAll('.wy-bot-picker .wy-bot-select-row > span:not(.wy-bot-avatar)')].map(x=>x.textContent)"),v=>v.length===1,'only legal member candidate');assert.deepEqual(picker,[secondName]);await shot('B005-add-members-filter');
  assert.equal((await teams(p1))[0].members.length,tp[0].members.length);
  return {type:custom,old:old.revision.id,current:versionTemplate.revision.id,second:second.id,exactPicker:picker,rolesUnchanged:true,noNewMember:true};
 });
 }
 await record('B008','actual zero-lead and selecting 3 slots across name/duty/skill/type/model filters; unique lead save/reopen',async()=>{
  await goLibrary();await click(tab('团队模板'));await click(button('新建团队模板'));await input(field('团队名称'),'B008 精选三人模板');
  const teamCount=(await app.invoke('botTeams.templates',{includeArchived:true})).length;await click(button('保存团队模板'));await expectText('请输入团队名称、明确勾选成员并选择唯一负责人');assert.equal((await app.invoke('botTeams.templates',{includeArchived:true})).length,teamCount);
  // Name and actual registered skill search; explicit role names from the real registry.
  await input(field('添加数字员工'),'研发经理');await until(pickerNames,v=>v.includes('研发经理'),'search name');await pick('研发经理');
  await input(field('添加数字员工'),'code-review');await until(pickerNames,v=>v.includes('独立架构师'),'search actual skill');await pick('独立架构师');
  await clearPickerSearch();const type=await typeId('研发');assert(type);await selectType('.wy-bot-editor',type);
  // Depending on official type-role mappings, verify all actual candidate rows against production stored configs.
  const allowed=(await listTemplates()).filter(x=>x.state==='active'&&x.revision.config.workTypeIds.includes(type)).map(x=>x.revision.config.name).sort();assert.deepEqual(await until(pickerNames,v=>JSON.stringify(v)===JSON.stringify(allowed),'work type exact picker'),allowed);
  await selectModel('.wy-bot-editor','gpt-6.2-sol');const modelAllowed=(await listTemplates()).filter(x=>x.state==='active'&&x.revision.config.workTypeIds.includes(type)&&x.revision.config.model.model==='gpt-6.2-sol').map(x=>x.revision.config.name).sort();assert.deepEqual(await until(pickerNames,v=>JSON.stringify(v)===JSON.stringify(modelAllowed),'both filters'),modelAllowed);assert(modelAllowed.includes('研发工程师'));await pick('研发工程师');
  await expectText('已选成员（3）');let radios=await checkedRows();assert.equal(radios.length,3);assert.equal(radios.filter(r=>r.checked).length,1);
  // Remove the automatically selected lead, then assert the invalid zero case without any version.
  const firstLead=radios.findIndex(r=>r.checked);await click(by('.wy-bot-editor .wy-bot-select-row button','移除',{index:firstLead}));radios=await checkedRows();assert.equal(radios.filter(r=>r.checked).length,0);await click(button('保存团队模板'));assert.equal((await app.invoke('botTeams.templates',{includeArchived:true})).length,teamCount);
  await selectModel('.wy-bot-editor','');await selectType('.wy-bot-editor','');await pick('研发经理');await expectText('已选成员（3）');
  const leadControls=by('input[name="wy-team-lead"]');await click({...leadControls,index:0});await click({...leadControls,index:1});radios=await checkedRows();assert.equal(radios.filter(r=>r.checked).length,1);const lead=radios.find(r=>r.checked).value;
  await click(button('保存团队模板'));const saved=await until(()=>app.invoke('botTeams.templates',{includeArchived:true}),v=>v.some(t=>t.revision.config.name==='B008 精选三人模板'),'real persisted team template');const t=saved.find(x=>x.revision.config.name==='B008 精选三人模板');assert.equal(t.revision.config.slots.length,3);assert.equal(t.revision.config.leadSlotId,lead);assert(!('officialDefaults' in t.revision.config));await click(rowName('AI 软件研发团队'));await click(rowName('B008 精选三人模板'));assert.equal((await checkedRows()).filter(r=>r.checked).length,1);await shot('B008-team-reopened');return {id:t.id,slots:t.revision.config.slots,lead,radios,workType:type,modelAllowed};
 });
 await record('B014-B017-precondition','non-tested project/team and private local config prerequisite from actual persisted templates via production APIs',async()=>{
  if(!versionTemplate)throw Error('B005 prerequisite did not create version template');
  vtP=await newProject('B014/B017 版本独立项目','project-v');const source=await findTemplate(configName),b=(await listTemplates()).find(x=>x.revision.config.name==='独立架构师');
  const slotA=randomUUID(),slotB=randomUUID();vtTeam=await app.invoke('botTeams.createTeam',{projectId:vtP.id,name:'版本差异团队',source:{kind:'custom',slots:[{slotId:slotA,templateId:source.id,templateRevisionId:source.revision.id},{slotId:slotB,templateId:b.id,templateRevisionId:b.revision.id}],leadSlotId:slotA}});
  vtTeam=(await teams(vtP))[0];vtMember=vtTeam.members.find(m=>m.id===vtTeam.leadInstanceId);reviewer=vtTeam.members.find(m=>m.id!==vtMember.id);
  // Setup not the B017 upgrade action: preserve existing local change/reviewer through the tested upgrade.
  await app.invoke('botTeams.updateMember',{projectId:vtP.id,teamId:vtTeam.id,instanceId:vtMember.id,expectedRevisionId:vtMember.revision.id,config:{...vtMember.revision.config,sop:'本地 SOP · 不得被取消操作覆盖'},review:{kind:'required',reviewerInstanceId:reviewer.id}});
  vtTeam=(await teams(vtP))[0];vtMember=vtTeam.members.find(m=>m.id===vtTeam.leadInstanceId);
  return {project:vtP.id,team:vtTeam.id,member:vtMember.id,sourceVersion:vtMember.sourceVersion,memberRevision:vtMember.revision.id,reviewer:reviewer.id,source};
 });
 if(vtMember){
 await record('B014','two consecutive actual template saves, stable revision IDs, actual history selection and instance gap',async()=>{
  await goLibrary();await click(tab('数字员工'));await click(rowName(configName));const initial=await findTemplate(configName);assert.equal(initial.revision.number,vtMember.sourceVersion);
  await click(editorTab('工作规范'));await input(sopField(),'V'+(initial.revision.number+1)+' 实际模板 SOP');const v2=await saveTemplate(configName,initial.revision.number+1);await click(editorTab('工作规范'));await input(sopField(),'V'+(initial.revision.number+2)+' 实际模板 SOP');const v3=await saveTemplate(configName,initial.revision.number+2);
  const hist=await app.invoke('botConfig.templateHistory',{templateId:initial.id});assert.equal(new Set([initial.revision.id,v2.revision.id,v3.revision.id]).size,3);assert(hist.some(v=>v.id===v2.revision.id));await selectValue(by('select[aria-label="模板历史版本"]'),initial.revision.id);await click(editorTab('工作规范'));assert.equal((await app.evaluate(expression(locate,sopField()))).value,initial.revision.config.sop);assert(!await has(button('保存新版本')));await shot('B014-historical');
  await selectValue(by('select[aria-label="模板历史版本"]'),'');
  await app.cdp('Page.reload');await app.waitFor('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))',15000,{navigation:true});
  await goProjectBots(vtP.id);await click(memberBtn(vtMember));await expectText('落后 2 版 · 更新预览');const after=await getTeam(vtP,vtTeam);const m=after.members.find(m=>m.id===vtMember.id);assert.equal(m.sourceVersion,initial.revision.number);assert.equal(m.updateGap,2);await shot('B014-member-gap');
  return {initial:initial.revision,v2:v2.revision,v3:v3.revision,actualSavedAt:[initial.revision.savedAt,v2.revision.savedAt,v3.revision.savedAt],actualGap:m.updateGap,sourceVersion:m.sourceVersion};
 });
 await record('B015-partial','actual unchanged save and actual cancelled edit unchanged; original controlled multi-window/transaction I evidence separate',async()=>{
  await goLibrary();await click(tab('数字员工'));await click(rowName(configName));const before=await findTemplate(configName);const h=await app.invoke('botConfig.templateHistory',{templateId:before.id});await click(button('保存新版本'));await pause(250);assert.deepEqual(await findTemplate(configName),before);assert.deepEqual(await app.invoke('botConfig.templateHistory',{templateId:before.id}),h);
  await input(field('名称','input','.wy-bot-editor'),'取消时未保存名字');await click(rowName('研发经理'));await click(rowName(configName));assert.equal((await app.evaluate(expression(locate,field('名称','input','.wy-bot-editor')))).value,configName);assert.deepEqual(await findTemplate(configName),before);await shot('B015-noop-cancel');
  return{current:before.revision.id,history:h.map(v=>v.id),cancelled:true,missing:'actual dual window conflict and defined transaction failure UI observation'};
 });
 await record('B017','actual member local SOP/reviewer diff preview, cancel and confirm only selected SOP; stable member/source and history',async()=>{
  await goProjectBots(vtP.id);await click(memberBtn(vtMember));const old=(await getTeam(vtP,vtTeam)).members.find(m=>m.id===vtMember.id);const trueTarget=await findTemplate(configName);assert(old.updateGap>0);
  await click(button('私有记忆'));await click(button('添加','.wy-bot-memory'));await input(field('标题','input','.wy-bot-memory-edit'),'B017 私有资料');await input(field('正文（Markdown）','textarea','.wy-bot-memory-edit'),'保留这个原始私有事实。');await click(button('保存','.wy-bot-memory-edit'));const ms={projectId:vtP.id,teamId:vtTeam.id,owner:{kind:'private',instanceId:old.id},includeStopped:true};const mem=await until(()=>app.invoke('botMemory.list',ms),v=>v.some(x=>x.revision.memory.title==='B017 私有资料'),'actual private memory');
  await click(button('返回配置'));const gap=button('落后 '+old.updateGap+' 版 · 更新预览');await click(gap);await expectText('手动更新模板 V'+old.sourceVersion+' → V'+trueTarget.revision.number);await expectText('sop · 有本地修改');await click(by('details summary label','sop · 有本地修改'));await shot('B017-preview');
  await click(gap);assert.equal((await getTeam(vtP,vtTeam)).members.find(m=>m.id===old.id).revision.id,old.revision.id);await click(gap);await expectText('手动更新模板 V'+old.sourceVersion+' → V'+trueTarget.revision.number);await click(by('details summary label','sop · 有本地修改'));await click(button('确认更新到最新模板'));
  const n=await until(()=>getTeam(vtP,vtTeam),t=>t.members.find(m=>m.id===old.id)?.updateGap===0,'actual confirmed upgrade');const member=n.members.find(m=>m.id===old.id);assert.equal(member.id,old.id);assert.equal(member.revision.number,old.revision.number+1);assert.deepEqual(member.revision.review,old.revision.review);assert.equal(member.revision.config.sop,trueTarget.revision.config.sop);assert.deepEqual(await app.invoke('botMemory.list',ms),mem);
  const hist=await app.invoke('botTeams.memberHistory',{projectId:vtP.id,teamId:vtTeam.id,instanceId:old.id});assert(hist.some(x=>x.id===old.revision.id));assert.deepEqual(await findTemplate(configName),trueTarget);await shot('B017-updated');
  return {old,current:member,history:hist.map(v=>({id:v.id,number:v.number})),memory:mem.map(x=>({id:x.id,revision:x.revision.id})),templateUnchanged:true};
 });
 }
 await quit('configuration normal exit');
}catch(error){result.fatal=String(error);result.stack=error.stack;if(error.electronStartupLogs)writeFileSync(join(out,'startup-error.log'),error.electronStartupLogs,{mode:0o600});if(app)try{await shot('fatal');}catch{};if(app)try{await quit('fatal cleanup');}catch(e){result.cleanupError=String(e);}}
finally{result.finishedAt=new Date().toISOString();save();console.log(JSON.stringify({out,steps:result.steps.map(s=>({id:s.id,label:s.label,state:s.state,message:s.message})),fatal:result.fatal,launches:result.launches.length,exits:result.exits},null,2));if(result.fatal||result.steps.some(s=>s.state!=='observed-pass'))process.exitCode=1;}
