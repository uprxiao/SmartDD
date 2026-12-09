import assert from 'node:assert/strict';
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
try{
 await boot('DEV14a private add duplicate member E',configData,configHome);
 const project=await newProject('B011 独立成员项目','project-B011');
 const lead=await findTemplate('研发经理'),target=await findTemplate('研发工程师');const team=await teamFixture(project,'B011 实际同模板团队',[lead]);
 const dir=project.dirs?.find(d=>d.isDefault)?.id??project.dirs?.[0]?.id??sql("SELECT id FROM project_dirs WHERE project_id='"+project.id+"'")[0].id;
 const w=await app.invoke('botWorks.createDraft',{projectId:project.id,teamId:team.id,origin:{kind:'group',groupId:team.groupId},directoryId:dir,clientRequestId:randomUUID(),requirement:{title:'B011 各成员真实资料',markdown:'# 仅观察实际成员配置，不运行模型',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'具体两个不同成员'}],attachments:[]}});
 await app.cdp('Page.reload');await app.waitFor('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))',15000,{navigation:true});
 const get=()=>getTeam(project,team),pickNames=()=>app.evaluate("[...document.querySelectorAll('.wy-bot-picker .wy-bot-select-row > span:not(.wy-bot-avatar)')].map(x=>x.textContent).sort()");
 let first,second,finalTeam;
 const added=await record('B011-add-twice','actual project add member across source responsibility, actual type/model native menu, add exactly same template twice, stable distinct full ID and source revision',async()=>{
  await goProjectBots(project.id);await click(tab('管理团队'));await click(button('添加成员'));await input(field('选择 Bot 模板','input'),'作者自测');
  await until(pickNames,v=>v.includes('研发工程师'),'actual exact responsibility search');
  const type=await typeId('功能开发');assert(type);await selectValue(by('select[aria-label="工作类型筛选"]'),type);await selectValue(by('select[aria-label="模型筛选"]'),'gpt-6.2-sol');
  assert.deepEqual(await until(pickNames,v=>v.length===1,'type/model filtered actual picker'),['研发工程师']);await shot('B011-picker-filtered');await click(button('加入','.wy-bot-picker'));
  const t1=await until(get,v=>v.members.length===2,'first actual add');first=t1.members.find(m=>m.templateId===target.id);assert(first);assert.equal(first.sourceVersion,target.revision.number);
  await click(button('添加成员'));await input(field('选择 Bot 模板','input'),'研发工程师');assert.deepEqual(await until(pickNames,v=>v.length===1,'same target after prior add'),['研发工程师']);await click(button('加入','.wy-bot-picker'));
  finalTeam=await until(get,v=>v.members.length===3,'second actual add');const duplicates=finalTeam.members.filter(m=>m.templateId===target.id);assert.equal(duplicates.length,2);second=duplicates.find(m=>m.id!==first.id);assert(second&&second.id!==first.id);
  for(const m of duplicates){assert.equal(m.revision.number,1);assert.equal(m.sourceVersion,target.revision.number);assert.equal(m.revision.sourceTemplateRevisionId,target.revision.id);assert.deepEqual(m.revision.config.model,target.revision.config.model);await wait(memberBtn(m));await click(memberBtn(m));const detail=await app.evaluate("({header:document.querySelector('.wy-bot-member-detail .wy-bot-detail-head')?.innerText,active:[...document.querySelectorAll('.wy-bot-member-grid .wy-bot-row-link')].filter(e=>e.getAttribute('aria-current')==='true'||e.classList.contains('active')).map(e=>e.getAttribute('aria-label'))})");assert(detail.header.includes('研发工程师')&&detail.header.includes('来源模板 V'+target.revision.number));await shot('B011-member-'+m.id);}
  await click(tab('工作规则'));const roles=await infoForSelect(field('默认候选 developer','select'),'');assert(roles?.options.some(o=>o.value===first.id&&o.text.includes(first.id)));assert(roles.options.some(o=>o.value===second.id&&o.text.includes(second.id)));assert.equal(roles.options.filter(o=>o.value).length,2);await shot('B011-role-directory-candidates');
  return{project:project.id,team:team.id,templateId:target.id,templateRevision:target.revision.id,first,second,roles:roles.options,sourceUnchanged:(await findTemplate('研发工程师')).revision.id===target.revision.id};
 });
 if(added){
 await record('B011-memory-resources','actual private member memory affects only concrete first instance; real current Work member resource list two identities no shared/new session or allocation',async()=>{
  await click(tab('管理团队'));await click(memberBtn(first));await click(button('私有记忆'));await click(button('添加','.wy-bot-memory'));await input(field('标题','input','.wy-bot-memory-edit'),'B011 甲实例专属记忆');await input(field('正文（Markdown）','textarea','.wy-bot-memory-edit'),'合成独立成员事实，只属于甲实例。');await click(button('保存','.wy-bot-memory-edit'));
  const firstScope={projectId:project.id,teamId:team.id,owner:{kind:'private',instanceId:first.id},includeStopped:true},secondScope={...firstScope,owner:{kind:'private',instanceId:second.id}};
  const memA=await until(()=>app.invoke('botMemory.list',firstScope),v=>v.some(x=>x.revision.memory.title==='B011 甲实例专属记忆'),'private memory saved actual owner');assert.equal((await app.invoke('botMemory.list',secondScope)).length,0);
  await click(memberBtn(second));await click(button('私有记忆'));await expectText('暂无记忆');assert(!await app.evaluate('document.querySelector(".wy-bot-member-detail")?.innerText.includes("B011 甲实例专属记忆")'));await shot('B011-other-member-memory-empty');
  await click(button('打开团队群'));await wait(by('[data-testid=bot-group]'));await click(by('.wy-bot-work-list button.wy-bot-row-link','B011 各成员真实资料',{prefix:true}));await click(by('button[role=tab]','成员'));
  const ids=await until(()=>app.evaluate("[...document.querySelectorAll('.wy-bot-work-pane small[title]')].map(e=>e.title)"),v=>v.includes(first.id)&&v.includes(second.id),'actual Work current member resource identities');assert.equal(ids.filter(x=>x===first.id||x===second.id).length,2);assert((await app.evaluate("document.querySelector('.wy-bot-work-pane')?.innerText.match(/无已登记占用/g)||[]")).length>=2);
  const tables=['agent_tasks','capability_runs','bot_work_runs','agent_turns','bot_admissions'];const c=Object.fromEntries(tables.map(t=>[t,sql('SELECT count(*) n FROM '+t)[0].n]));assert(Object.values(c).every(n=>n===0));const actual=(await get()).members.filter(m=>m.templateId===target.id);assert.deepEqual(actual.map(m=>m.id).sort(),[first.id,second.id].sort());await shot('B011-work-member-resources');
  return {memoryA:memA.map(x=>({id:x.id,revision:x.revision.id,owner:x.owner})),memoryBCount:0,relativeMemberIds:ids,counts:c,stableFirstSecond:actual.map(m=>({id:m.id,sourceVersion:m.sourceVersion})),boundary:'actual UI current role candidate directory and unaccepted Work resource cards, no model/accepted Work dispatch; actual runtime role directory/qualified sessions remains original dedicated I/native boundary'};
 });
 }
 await quit('B011 actual normal exit');
}catch(error){result.fatal=String(error);result.stack=error.stack;if(error.electronStartupLogs)writeFileSync(join(out,'startup-error.log'),error.electronStartupLogs,{mode:0o600});if(error.electronStartupProcess)result.startupProcess=error.electronStartupProcess;if(app)try{await shot('fatal');}catch{};if(app)try{await quit('fatal cleanup');}catch(e){result.cleanupError=String(e);}}
finally{result.finishedAt=new Date().toISOString();save();console.log(JSON.stringify({out,steps:result.steps.map(s=>({id:s.id,label:s.label,state:s.state,message:s.message})),fatal:result.fatal,launches:result.launches.length,exits:result.exits},null,2));if(result.fatal||result.steps.some(s=>s.state!=='observed-pass'))process.exitCode=1;}
