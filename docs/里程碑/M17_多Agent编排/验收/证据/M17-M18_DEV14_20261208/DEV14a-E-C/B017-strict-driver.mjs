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
const localSop='B017 本地 SOP 原件 · 不可由取消动作覆盖',newSop='B017 模板 V2 · 明确要求覆盖的最终步骤';
const fieldValue=(label,tag)=>readField(label,tag);
const name='B017 严格V1来源作者';
const actualMemberHead=()=>app.evaluate("document.querySelector('.wy-bot-member-detail .wy-bot-detail-head')?.innerText");
const diffValues=()=>app.evaluate("(()=>{const x=[...document.querySelectorAll('.wy-bot-member-detail details')].find(d=>d.querySelector(':scope > summary label')?.textContent.trim()==='sop · 有本地修改');return x?{open:x.open,selected:x.querySelector('input')?.checked,text:x.querySelector('summary label')?.textContent,values:[...x.querySelectorAll('pre')].map(e=>e.textContent)}:null})()");
async function openActualDiff(){
  const now=await diffValues();assert(now);if(now.open)return now;
  const point=await app.evaluate("(()=>{const d=[...document.querySelectorAll('.wy-bot-member-detail details')].find(d=>d.querySelector(':scope > summary label')?.textContent.trim()==='sop · 有本地修改'),s=d?.querySelector(':scope > summary'),r=s?.getBoundingClientRect();if(!s||!r)return null;for(const z of [3,9,r.width*.9,r.width*.6,r.width-5]){const x=r.x+z,y=r.y+r.height/2;if(document.elementFromPoint(x,y)===s)return{x,y};}return null;})()");
  if(point){await assertOwned();result.inputs.push({kind:'click actual details disclosure',point});for(const type of ['mouseMoved','mousePressed','mouseReleased'])await app.cdp('Input.dispatchMouseEvent',{type,...point,...(type==='mouseMoved'?{}:{button:'left',clickCount:1})});}
  else await click(by('.wy-bot-member-detail details summary','sop · 有本地修改'));
  return await until(diffValues,x=>x?.open,'actual SOP difference disclosure expanded');
}
try{
 await boot('DEV14a B017 exact V1→V2 isolated preconditions',configData,configHome);
 const manager=await findTemplate('研发经理'),officialReviewer=await findTemplate('独立架构师');
 const v1=await copyFixture(manager,name,{sop:'B017 模板原始 V1 · 未应用V2',roleKeys:['author']});assert.equal(v1.revision.number,1);
 const p=await newProject('B017 精确原用例项目','project-fixture');const team=await teamFixture(p,'B017 精确原团队',[v1,officialReviewer]),A0=team.members.find(m=>m.id===team.leadInstanceId),B=team.members.find(m=>m.id!==A0.id);assert.equal(A0.sourceVersion,1);
 const memberScope={projectId:p.id,teamId:team.id,instanceId:A0.id};
 // Non-tested prerequisites: established actual local SOP and explicit concrete reviewer.
 await app.invoke('botTeams.updateMember',{...memberScope,expectedRevisionId:A0.revision.id,config:{...A0.revision.config,sop:localSop},review:{kind:'required',reviewerInstanceId:B.id}});
 const get=()=>getTeam(p,team),local=(await get()).members.find(m=>m.id===A0.id);assert.equal(local.sourceVersion,1);assert.equal(local.revision.config.sop,localSop);assert.deepEqual(local.revision.review,{kind:'required',reviewerInstanceId:B.id});
 const memScope={projectId:p.id,teamId:team.id,owner:{kind:'private',instanceId:A0.id},includeStopped:true};
 await reloadPage();await goProjectBots(p.id);await click(tab('管理团队'));await click(memberBtn(local));await click(button('私有记忆'));await click(button('添加','.wy-bot-memory'));await input(field('标题','input','.wy-bot-memory-edit'),'B017 严格原私有记忆');await input(field('正文（Markdown）','textarea','.wy-bot-memory-edit'),'实际甲私有原件 · 完整保留，不复制。');await click(button('保存','.wy-bot-memory-edit'));
 const mem=await until(()=>app.invoke('botMemory.list',memScope),v=>v.some(x=>x.revision.memory.title==='B017 严格原私有记忆'),'actual approved private memory');const oldHistory=await app.invoke('botTeams.memberHistory',memberScope);assert.deepEqual(oldHistory.map(v=>v.number).sort((a,b)=>a-b),[1,2]);
 const oldTeam=await get();await shot('B017-private-original');
 await goLibrary();await click(tab('数字员工'));await click(rowName(name));await click(editorTab('工作规范'));await input(sopField(),newSop);const v2=await saveTemplate(name,2);assert.equal(v2.revision.config.sop,newSop);assert.equal(v2.id,v1.id);
 const oldNow=(await get()).members.find(m=>m.id===local.id);assert.equal(oldNow.sourceVersion,1);assert.equal(oldNow.updateGap,1);assert.equal(oldNow.revision.id,local.revision.id);
 result.preconditions={project:p.id,team:team.id,member:local,reviewer:B,templateV1:v1,templateV2:v2,originalMemberRevisions:oldHistory.map(v=>({id:v.id,number:v.number})),privateMemory:mem,preconditionBoundary:'actual production data APIs only for original template/team/member/local review preconditions; original private memory and template V2 actual UI'};
 save();
 const p1=await record('B017-preview-cancel-exact','strict V1→V2 member actual UI previews precise local and target SOP, cancels without DB/history/memory change',async()=>{
  await goProjectBots(p.id);await click(tab('管理团队'));await click(memberBtn(local));await expectText('落后 1 版 · 更新预览');
  const head=await actualMemberHead();assert(head.includes('来源模板 V1'));await click(button('落后 1 版 · 更新预览'));await expectText('手动更新模板 V1 → V2');await expectText('sop · 有本地修改');
  const diff=await openActualDiff();assert.deepEqual(diff.values,[JSON.stringify(localSop,null,2),JSON.stringify(newSop,null,2)]);await shot('B017-exact-difference');
  await click(button('落后 1 版 · 更新预览'));await app.waitFor("!document.querySelector('.wy-bot-member-detail details summary label')",5000);
  await click(editorTab('工作规范'));const sop=await until(()=>fieldValue('SOP.md · 工作步骤与协作规范','textarea'),v=>v?.value===localSop,'actual cancelled member local SOP');
  const after=(await get()).members.find(m=>m.id===local.id);assert.equal(after.revision.id,local.revision.id);assert.equal(after.sourceVersion,1);assert.equal(after.updateGap,1);assert.deepEqual(after.revision.review,local.revision.review);assert.deepEqual(await app.invoke('botMemory.list',memScope),mem);assert.deepEqual(await app.invoke('botTeams.memberHistory',memberScope),oldHistory);
  await shot('B017-cancel-unchanged');return {head,diff,sop,unchangedInstance:after.id,revision:after.revision.id,immutableHistory:oldHistory.map(v=>v.id),privateMemory:mem.map(v=>v.id)};
 });
 if(p1){
 await record('B017-confirm-exact','actual selected overwrite of only SOP, new instance revision pinned to precise template V2, preserve original ID/project/reviewer/memory/history',async()=>{
  await click(button('落后 1 版 · 更新预览'));await expectText('手动更新模板 V1 → V2');const before=await openActualDiff();assert.equal(before.selected,false);
  await click(by('.wy-bot-member-detail details summary label','sop · 有本地修改'));const selected=await until(diffValues,x=>x?.selected===true,'actual SOP overwrite selection');assert(selected.selected);
  const checked=await app.evaluate("[...document.querySelectorAll('.wy-bot-member-detail details summary label input[type=checkbox]')].filter(x=>x.checked).map(x=>x.closest('label')?.textContent.trim())");assert.deepEqual(checked,['sop · 有本地修改']);await click(button('确认更新到最新模板'));
  const now=await until(get,t=>t.members.find(m=>m.id===local.id)?.updateGap===0,'actual exact host confirmed upgrade'),A=now.members.find(m=>m.id===local.id);assert.equal(now.id,team.id);assert.equal(now.projectId,p.id);assert.equal(A.id,local.id);assert.equal(A.sourceVersion,2);assert.equal(A.revision.sourceTemplateRevisionId,v2.revision.id);assert.equal(A.revision.number,local.revision.number+1);assert.equal(A.revision.config.sop,newSop);assert.deepEqual(A.revision.review,local.revision.review);assert.deepEqual(A.revision.config,{...local.revision.config,sop:newSop});assert.deepEqual(await app.invoke('botMemory.list',memScope),mem);assert.deepEqual(await findTemplate(name),v2);
  const hist=await app.invoke('botTeams.memberHistory',memberScope);assert.equal(hist.length,3);assert.deepEqual(hist.filter(v=>v.id!==A.revision.id),oldHistory);assert.deepEqual(now.members.find(m=>m.id===B.id),oldTeam.members.find(m=>m.id===B.id));
  await until(actualMemberHead,v=>v?.includes('来源模板 V2'),'real member detail updated source V2');assert(!await has(button('落后 1 版 · 更新预览')));await shot('B017-updated-source-v2');
  const c=Object.fromEntries(['agent_tasks','capability_runs','bot_work_runs','agent_turns','bot_admissions'].map(t=>[t,sql('SELECT count(*) n FROM '+t)[0].n]));assert(Object.values(c).every(v=>v===0));
  result.confirmed={member:A,history:hist.map(v=>({id:v.id,number:v.number,sourceTemplateRevisionId:v.sourceTemplateRevisionId})),privateMemory:mem.map(v=>({id:v.id,revision:v.revision.id})),reviewer:B.id,project:p.id,team:team.id,counts:c,templateUnchanged:true};save();
  // Exact old history displayed in the same App, not just an RPC lookup.
  await selectValue(by('select[aria-label="成员历史版本"]'),local.revision.id);
  await until(()=>fieldValue('名称','input'),v=>v?.disabled,'old read-only member editor mounted');await click(editorTab('工作规范'));const old=await until(()=>fieldValue('SOP.md · 工作步骤与协作规范','textarea'),v=>v?.disabled,'exact historical read-only SOP');
  assert.equal(old.value,localSop);assert(!await has(button('保存版本')));await shot('B017-actual-history-local-v2');assert.deepEqual(await app.invoke('botTeams.memberHistory',memberScope),hist);
  return{...result.confirmed,historicActualSop:old,v1:v1.revision.id,v2:v2.revision.id,selected};
 });
 }
 await quit('B017 exact real normal exit');
}catch(error){result.fatal=String(error);result.stack=error.stack;if(error.electronStartupLogs)writeFileSync(join(out,'startup-error.log'),error.electronStartupLogs,{mode:0o600});if(error.electronStartupProcess)result.startupProcess=error.electronStartupProcess;if(app)try{await shot('fatal');}catch{};if(app)try{await quit('fatal cleanup');}catch(e){result.cleanupError=String(e);}}
finally{result.finishedAt=new Date().toISOString();save();console.log(JSON.stringify({out,steps:result.steps.map(s=>({id:s.id,label:s.label,state:s.state,message:s.message})),fatal:result.fatal,launches:result.launches.length,exits:result.exits},null,2));if(result.fatal||result.steps.some(s=>s.state!=='observed-pass'))process.exitCode=1;}
