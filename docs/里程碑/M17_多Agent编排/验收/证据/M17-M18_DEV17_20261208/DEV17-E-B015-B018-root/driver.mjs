import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),pack=realpathSync(join(root,'..','DEV17-source')),
  executable=join(root,'..','DEV17-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(root,'..','DEV17-release/mac-arm64/WillYou.app/Contents/Resources/app.asar');
const out=join(root,process.argv[2]||'B015-B018-run-1');
assert(root.endsWith('/DEV17-E-B015-B018-root')&&root.startsWith('/private/tmp/willyou-bot-development.')&&!existsSync(out)&&existsSync(asar)&&existsSync(executable)&&out.startsWith(root+'/'));
assert.equal(createHash('sha256').update(readFileSync(asar)).digest('hex'),'74d1744dc3bc652743320da2cbf9ad9a18cc464afdbd2ea22e8228276510ab9b');
mkdirSync(out,{mode:0o700});
const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex'),result={schema:1,kind:'actual packaged UI, isolated local fixture, no native model/provider calls',startedAt:new Date().toISOString(),executable,asarSHA256:sha(readFileSync(asar)),steps:[],launches:[],exits:[]};
let app,instance=0,serial=0,userData,ownedTarget=null,ownedStart=null;result.inputs=[];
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
  instance=++serial;userData=data;mkdirSync(data,{recursive:true,mode:0o700});mkdirSync(home,{recursive:true,mode:0o700});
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
}const [name15,name18]=['B015 独立版本窗模板','B018 独立漂移模板'],seedData=join(out,'private-data'),homeA=join(out,'private-home-A'),homeB=join(out,'private-home-B');
const current=()=>({app,instance,userData,ownedTarget,ownedStart});const activate=x=>{({app,instance,userData,ownedTarget,ownedStart}=x);};
const sqlText=s=>"'"+String(s).replaceAll("'","''")+"'";
const list=()=>app.invoke('botConfig.templates',{includeArchived:true}),find=async name=>(await list()).find(t=>t.revision.config.name===name),history=t=>app.invoke('botConfig.templateHistory',{templateId:t.id});
const row=name=>accessible(name,'.wy-bot-library-list'),editorTab=name=>by('.wy-bot-editor button[role=tab]',name),desc=field('职责简介','textarea','.wy-bot-editor');
const selectTemplate=async(name)=>{await goLibrary();await click(row(name));await wait(field('名称','input','.wy-bot-editor'));await click(editorTab('基本信息'));};
const readDesc=()=>app.evaluate(expression(locate,desc)).then(x=>x.value);
const editDescription=async(name,value,number)=>{await selectTemplate(name);await input(desc,value);await click(button('保存新版本'));return await until(()=>find(name),t=>t?.revision.number===number&&t.revision.config.description===value,'actual version '+number+' '+name);};
const counts=()=>Object.fromEntries(['agent_tasks','capability_runs','bot_works','bot_work_runs','agent_turns','bot_admissions','app_secrets'].map(t=>[t,sql('SELECT count(*) n FROM '+t)[0].n]));const zero=()=>{const c=counts();assert(Object.values(c).every(n=>n===0));return c;};
const state15=id=>({template:sql('SELECT * FROM bot_templates WHERE id='+sqlText(id))[0],revisions:sql('SELECT * FROM bot_template_revisions WHERE template_id='+sqlText(id)+' ORDER BY revision_no'),objects:sql('SELECT * FROM bot_content_objects WHERE owner_kind=\'template\' AND owner_id='+sqlText(id)+' ORDER BY id'),operations:sql('SELECT * FROM bot_content_operations WHERE owner_kind=\'template\' AND owner_id='+sqlText(id)+' ORDER BY created_at,id')});
const physical=(state)=>{const objects=state.objects;return Object.fromEntries(objects.map(o=>{const root=join(userData,'bot-content','objects'),matches=readdirSync(root).map(d=>join(root,d,o.id)).filter(existsSync);assert.equal(matches.length,1);return[o.id,sha(readFileSync(matches[0]))];}));};
const setFault=(id,on)=>{assert(realpathSync(seedData)===userData&&userData.startsWith(out+'/private-data'));const DB=join(userData,'smartdd.db');const s=on?"CREATE TRIGGER b015_owned_fixture_reject BEFORE INSERT ON bot_template_revisions WHEN NEW.template_id="+sqlText(id)+" BEGIN SELECT RAISE(ABORT,'B015_CONTROLLED_COMMIT_FAILURE'); END;":"DROP TRIGGER IF EXISTS b015_owned_fixture_reject;";execFileSync('/usr/bin/sqlite3',['-batch','-cmd','.timeout 5000',DB,s],{encoding:'utf8',timeout:10000});return sql("SELECT count(*) n FROM sqlite_master WHERE type='trigger' AND name='b015_owned_fixture_reject'")[0].n;};
const createProject=async()=>{const p=join(out,'own-project');mkdirSync(p,{mode:0o700});writeFileSync(join(p,'README.md'),'# isolated B018 fixture\n');return app.invoke('projects.create',{name:'B018 独立升级项目',description:'synthetic local fixture; no external/model',aliases:[],rulesPath:null},[{label:'own directory',path:p}]);};
const getTeam=(p,tid)=>app.invoke('botTeams.team',{projectId:p.id,teamId:tid});const memberBtn=m=>accessible(m.revision.config.name+' · '+m.id,'.wy-bot-member-grid');
const openMember=async(p,m)=>{await goProjectBots(p.id);await click(tab('管理团队'));await wait(memberBtn(m));await click(memberBtn(m));};
const updatePreview=async(n)=>{await click(button('落后 '+n+' 版 · 更新预览'));await expectText('手动更新模板 V1 → V'+(1+n));};
const previewLabel=()=>app.evaluate("[...document.querySelectorAll('.wy-bot-member-detail h3')].find(e=>e.textContent?.includes('手动更新模板'))?.textContent");
const fieldToggle=key=>by('.wy-bot-member-detail details summary label',key,{prefix:true});
let A,B,v15,author15,project,team,memberA,memberB,v18v1,v18v2,v18v3,secondAvailable=false,triggerInstalled=false;
async function closeCtx(c,label){if(!c?.app)return;activate(c);try{await quit(label);}finally{c.app=undefined;}}
try{
 assert(!existsSync(seedData));await boot('B015 primary actual App private database',seedData,homeA);A=current();
 const created=await record('B015-noop-cancel','actual create original copy, no-op save, unsaved editing discard and explicit cancelled draft copy',async()=>{
  const orig=await find('研发经理');assert(orig?.origin.kind==='official');await goLibrary();await click(row('研发经理'));await click(button('复制'));await input(field('名称','input','.wy-bot-editor'),name15);await click(button('创建副本'));v15=await until(()=>find(name15),t=>t?.revision.number===1,'actual V1 created');assert.equal(v15.origin.sourceTemplateId,orig.id);assert.equal((await history(v15)).length,1);
  await selectTemplate(name15);assert.equal(await readDesc(),v15.revision.config.description);await click(button('保存新版本'));await until(()=>history(v15),h=>h.length===1,'real no-op leaves one version');await shot('B015-noop-v1');
  await input(desc,'B015 draft not saved');const explicitCancel=await has(button('取消','.wy-bot-editor'))||await has(button('取消修改','.wy-bot-editor'));if(explicitCancel){await click(await has(button('取消','.wy-bot-editor'))?button('取消','.wy-bot-editor'):button('取消修改','.wy-bot-editor'));}else{await click(row('研发经理'));await click(row(name15));}await click(editorTab('基本信息'));await until(readDesc,x=>x===v15.revision.config.description,'actual discard restores original editor');assert.deepEqual(await find(name15),v15);assert.equal((await history(v15)).length,1);
  // The explicit Cancel on a real copied draft must not create an extra object/version.
  await click(button('复制'));await input(field('名称','input','.wy-bot-editor'),'B015 draft copy must not exist');await click(button('取消复制'));assert(!await find('B015 draft copy must not exist'));assert.deepEqual(await find(name15),v15);await shot('B015-cancel-discard');return {template:v15.id,revision:v15.revision.id,originalDescription:v15.revision.config.description,explicitCancelOnExistingEditor:explicitCancel,navigationDiscardedExisting:true,explicitCancelledCopy:true,counts:zero()};
 });assert(created&&v15);
 // B018 setup only: actual production service creates independent template/project, initial instances and required concrete B reviewer.
 const source=await find('研发工程师'),reviewer=await find('独立架构师');assert(source&&reviewer);v18v1=await app.invoke('botConfig.copyTemplate',{templateId:source.id,revisionId:source.revision.id,config:{...source.revision.config,name:name18,description:'B018 original V1'}});project=await createProject();const slots=[v18v1,reviewer].map(t=>({slotId:Date.now().toString()+Math.random().toString(16).slice(2),templateId:t.id,templateRevisionId:t.revision.id}));
 // Schema for slot ID is UUID. Derive from the host Node crypto, not product IDs.
 const {randomUUID}=await import('node:crypto');slots.forEach(s=>s.slotId=randomUUID());team=await app.invoke('botTeams.createTeam',{projectId:project.id,name:'B018 独立双成员团队',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});memberA=team.members.find(m=>m.id===team.leadInstanceId);memberB=team.members.find(m=>m.id!==memberA.id);assert(memberA&&memberB);const updated=await app.invoke('botTeams.updateMember',{projectId:project.id,teamId:team.id,instanceId:memberA.id,expectedRevisionId:memberA.revision.id,config:memberA.revision.config,review:{kind:'required',reviewerInstanceId:memberB.id}});assert(updated.revision.review.kind==='required');memberA=updated;result.precondition={scope:'only B018 prebuilt project/team/initial reviewer and B015 real copied original; no native/model',teamId:team.id,projectId:project.id,memberA:memberA.id,memberB:memberB.id,v18v1:v18v1.revision.id};save();
 // Two real independently hosted App windows, same private physical SQLite userData, system input serialized.
 // If isolation or application prevents an independent second host, preserve actual refusal; do not bypass.
 const dual=await record('B015-two-actual-hosts','second real App and renderer on same exact private database',async()=>{A=current();try{await boot('B015 distinct second App private same database',seedData,homeB);B=current();assert.notEqual(A.app.processId,B.app.processId);assert.notEqual(A.ownedTarget.targetId,B.ownedTarget.targetId);secondAvailable=true;return {pidA:A.app.processId,pidB:B.app.processId,targetA:A.ownedTarget.targetId,targetB:B.ownedTarget.targetId,data:seedData,serializedInput:true};}catch(e){if(e.electronStartupLogs)writeFileSync(join(out,'second-host-startup.log'),e.electronStartupLogs,{mode:0o600});if(e.electronStartupProcess)result.secondStartupProcess=e.electronStartupProcess;if(app&&app!==A.app){try{await app.close();result.secondOnlyCleanup={pid:app.processId,ownedChild:true};}catch(cleanup){result.secondOnlyCleanupError=String(cleanup);}}activate(A);throw e;}});
 if(dual&&secondAvailable){
  await record('B015-stale-CAS','two actual windows saw V1; A actual save accepted V2; B actual stale save rejected, no overwrite',async()=>{
   activate(B);await selectTemplate(name15);assert.equal(await readDesc(),v15.revision.config.description);await input(desc,'B015 stale B edit must be rejected');await shot('B015-window-B-old-draft');
   activate(A);await selectTemplate(name15);await input(desc,'B015 window A exact V2');await click(button('保存新版本'));author15=await until(()=>find(name15),t=>t?.revision.number===2,'A exact V2');assert.equal(author15.revision.config.description,'B015 window A exact V2');await shot('B015-window-A-V2');
   activate(B);assert.equal(await readDesc(),'B015 stale B edit must be rejected');await click(button('保存新版本'));await expectText('Bot 模板已发生变化，请重新打开后确认');await shot('B015-window-B-CAS-refused');const original=await find(name15);assert.equal(original.revision.id,author15.revision.id);assert.equal(original.revision.config.description,'B015 window A exact V2');assert.equal((await history(original)).length,2);return {v1:v15.revision.id,v2:author15.revision.id,pointer:original.revision.id,actualStaleError:true,counts:zero()};
  });
  // B018 actual V2 and V3 from A, stale preview from B.
  activate(A);v18v2=await editDescription(name18,'B018 template V2',2);
  await record('B018-stale-target','B actual original V2 upgrade preview; A saves V3; old B preview rejected with exact original pointer retained',async()=>{
   activate(B);const t=await getTeam(project,team.id);const old=t.members.find(m=>m.id===memberA.id);assert.equal(old.revision.id,memberA.revision.id);await openMember(project,old);await expectText('落后 1 版 · 更新预览');await updatePreview(1);await click(fieldToggle('description'));await expectText('手动更新模板 V1 → V2');await shot('B018-old-V2-preview');
   activate(A);v18v3=await editDescription(name18,'B018 template V3',3);await shot('B018-A-saves-V3');
   activate(B);assert.equal(await previewLabel(),'手动更新模板 V1 → V2');await click(button('确认更新到最新模板'));await expectText('目标模板版本已变化或不可用，请重新预览');await shot('B018-old-V2-refused');const actual=await getTeam(project,team.id),held=actual.members.find(m=>m.id===memberA.id);assert.equal(held.revision.id,memberA.revision.id);assert.equal(held.sourceVersion,1);assert.equal((await app.invoke('botTeams.memberHistory',{projectId:project.id,teamId:team.id,instanceId:held.id})).length,memberA.revision.number);return {oldPreviewTarget:v18v2.revision.id,currentTemplate:v18v3.revision.id,oldMemberRevision:held.revision.id,actualStaleError:true};
  });
  // A can invalidate reviewer B by already-authorized UI only inside this private fixture. No new permission.
  await record('B018-invalid-B','actual V3 preview with original required B; only B is disabled; old upgrade cannot bypass required concrete reviewer',async()=>{
   activate(B);await goLibrary();await openMember(project,memberA);await expectText('落后 2 版 · 更新预览');await updatePreview(2);await click(fieldToggle('description'));await shot('B018-V3-preview-original-reviewer');
   activate(A);await openMember(project,memberB);await click(button('停用','.wy-bot-member-detail'));const disabled=await until(()=>getTeam(project,team.id),t=>t.members.find(m=>m.id===memberB.id)?.state==='disabled','actual selected original reviewer disabled');assert.equal(disabled.members.find(m=>m.id===memberA.id).revision.id,memberA.revision.id);await shot('B018-B-actually-disabled');
   activate(B);assert.equal(await previewLabel(),'手动更新模板 V1 → V3');await click(button('确认更新到最新模板'));await expectText('独立复核者未启用');await shot('B018-invalid-B-refused');const actual=await getTeam(project,team.id),held=actual.members.find(m=>m.id===memberA.id);assert.equal(held.revision.id,memberA.revision.id);assert.equal(held.sourceVersion,1);assert.deepEqual(held.revision.review,memberA.revision.review);assert.equal(actual.members.find(m=>m.id===memberB.id).state,'disabled');return {member:held.id,oldRevision:held.revision.id,review:held.revision.review,sourceVersion:held.sourceVersion,originalReviewerState:'disabled',counts:zero()};
  });
 }else{result.skippedDependent=['two actual window CAS','B018 original two-window preview/state drift'];}
 // Independent actual fault window; close both original owners first. New candidate same physical private gate.
 if(B?.app)await closeCtx(B,'B015/B018 second actual App normal exit');if(A?.app)await closeCtx(A,'B015/B018 primary actual App normal exit');
 await boot('B015 independent controlled commit negative same-data restart',seedData,homeA);A=current();
 await record('B015-controlled-DB-failure','controlled own DB trigger aborts actual UI save; no current pointer/new objects/history and exact bytes retained',async()=>{
  const t=await find(name15);assert(t);await selectTemplate(name15);const before=state15(t.id),oldHash=physical(before);assert(Object.values(oldHash).every(h=>/^[a-f0-9]{64}$/.test(h)));assert.equal(setFault(t.id,true),1);triggerInstalled=true;
  await input(desc,'B015 controlled DB abort cannot move pointer');await click(button('保存新版本'));await expectText('B015_CONTROLLED_COMMIT_FAILURE');await shot('B015-controlled-DB-failure-visible');const after=state15(t.id);assert.deepEqual(after.template,before.template);assert.deepEqual(after.revisions,before.revisions);assert.deepEqual(after.objects,before.objects);assert.deepEqual(physical(after),oldHash);const extra=after.operations.filter(o=>!before.operations.some(v=>v.id===o.id));assert.equal(extra.length,1);assert.equal(extra[0].state,'aborted');assert(!after.operations.some(o=>o.state==='prepared'));assert.deepEqual(await find(name15),t);assert.equal(setFault(t.id,false),0);triggerInstalled=false;return {before:{revisionIds:before.revisions.map(o=>o.id),pointer:before.template.current_revision_id,objectHashes:oldHash},after:{pointer:after.template.current_revision_id,revisionIds:after.revisions.map(o=>o.id),aborted:extra.map(o=>({id:o.id,state:o.state})),objectHashes:physical(after)},scope:'real app+private deliberate DB trigger, not normal environment',counts:zero()};
 });
 if(triggerInstalled){setFault(v15.id,false);triggerInstalled=false;}await closeCtx(A,'B015 actual fault-negative normal exit');
 await boot('B015 actual reopen on original physical data after injected failure removed',seedData,homeA);A=current();await record('B015-reopen','real reopen exact original valid revision/history after controlled failure, no ghost stage/version',async()=>{await selectTemplate(name15);const t=await find(name15),hist=await history(t);const expected=author15??v15;assert.deepEqual(t.revision,expected.revision);assert.equal(hist.length,expected.revision.number);assert.equal(await readDesc(),expected.revision.config.description);assert.equal(sql("SELECT count(*) n FROM sqlite_master WHERE type='trigger' AND name='b015_owned_fixture_reject'")[0].n,0);await shot('B015-original-after-normal-restart');return {revision:t.revision.id,history:hist.map(x=>({id:x.id,number:x.number})),counts:zero()};});await closeCtx(A,'B015 final actual re-open normal exit');
}catch(error){result.fatal=String(error);result.stack=error.stack;if(error.electronStartupLogs)writeFileSync(join(out,'startup-error.log'),error.electronStartupLogs,{mode:0o600});if(error.electronStartupProcess)result.startupProcess=error.electronStartupProcess;if(app)try{await shot('fatal');}catch{};if(triggerInstalled&&app)try{setFault(v15.id,false);triggerInstalled=false;}catch(e){result.triggerRestoreError=String(e);}for(const c of [B,A])if(c?.app)try{await closeCtx(c,'own cleanup');}catch(e){result.cleanupError=String(e);}}
finally{result.finishedAt=new Date().toISOString();save();console.log(JSON.stringify({out,steps:result.steps.map(s=>({id:s.id,state:s.state,message:s.message})),fatal:result.fatal,launches:result.launches.length,exits:result.exits,secondAvailable},null,2));if(result.fatal||result.steps.some(s=>s.state!=='observed-pass'))process.exitCode=1;}
