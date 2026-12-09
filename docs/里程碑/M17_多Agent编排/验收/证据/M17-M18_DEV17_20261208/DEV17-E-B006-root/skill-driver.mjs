import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),pack=realpathSync(join(root,'..','DEV17-source')),
  executable=join(root,'..','DEV17-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(root,'..','DEV17-release/mac-arm64/WillYou.app/Contents/Resources/app.asar');
const out=join(root,process.argv[2]||'B006-run-1');
assert(root.endsWith('/DEV17-E-B006-root')&&root.startsWith('/private/tmp/willyou-bot-development.')&&!existsSync(out)&&existsSync(asar)&&existsSync(executable)&&out.startsWith(root+'/'));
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
}const tname='B006 隔离方法配置',sname='研发工程师',seedData=join(out,'private-data'),seedHome=join(out,'private-home');
const expectedPackages=JSON.parse(readFileSync(join(pack,'resources/bot-methods/manifest.json'),'utf8')).methods;
const list=()=>app.invoke('botConfig.templates',{includeArchived:true});
const registry=()=>app.invoke('capabilities.managedList');
const find=async name=>(await list()).find(t=>t.revision.config.name===name);
const row=name=>accessible(name,'.wy-bot-library-list'),editorTab=name=>by('.wy-bot-editor button[role=tab]',name);
const search=field('搜索已纳管方法','input','.wy-bot-editor');
const selected=()=>app.evaluate("[...document.querySelectorAll('.wy-bot-editor .wy-bot-chip-list span')].map(x=>({text:x.firstChild?.textContent,remove:x.querySelector('button')?.getAttribute('aria-label')}))");
const dropdown=()=>app.evaluate("[...document.querySelectorAll('.wy-bot-editor select')].map(x=>({selected:x.value,options:[...x.options].map(o=>({label:o.textContent,disabled:o.disabled,value:o.value}))}))");
const rows=()=>app.evaluate("[...document.querySelectorAll('.wy-bot-editor .wy-bot-check-grid label')].map(x=>({name:x.childNodes[1]?.textContent??'',text:x.textContent,checked:x.querySelector('input')?.checked}))");
const histories=t=>app.invoke('botConfig.templateHistory',{templateId:t.id});
const revision=(t,r)=>app.invoke('botConfig.templateRevision',{templateId:t.id,revisionId:r});
const counts=()=>Object.fromEntries(['projects','agent_tasks','capability_runs','bot_works','bot_work_runs','agent_turns','bot_admissions','app_secrets','ai_profiles','application_invocations'].map(t=>[t,sql('SELECT count(*) n FROM '+t)[0].n]));
const zero=()=>{const c=counts();assert(Object.values(c).every(n=>n===0));return c;};
const methods=async()=>{const {items}=await registry();return items.filter(x=>x.sourceScope==='bot-method');};
const selectMethod=async (name)=>{await input(search,name);const match=await until(rows,v=>v.length===1&&v[0].name===name,'filtered real method '+name);assert(!match[0].checked);await click(by('.wy-bot-editor .wy-bot-check-grid label',name,{prefix:true}));return await until(rows,v=>v.length===1&&v[0].checked,'real method selected '+name);};
const checkRegistryUI=async(m)=>{await click(by('[data-testid=nav-apps]'));await click(by('button','技能',{prefix:true}));await wait(by('[data-testid=bot-official-methods]'));await click(by('[data-testid=bot-official-methods] details summary',m.name,{prefix:true}));return app.evaluate(expression(function(name){return [...document.querySelectorAll('[data-testid=bot-official-methods] details')].find(el=>el.querySelector('summary b')?.textContent===name)?.innerText;},m.name));};
const modelTab=async name=>{await goLibrary();await click(row(name));await click(editorTab('模型与 Skills'));await wait(search);};
let source,grill,how,v1,v2,support,original,oldMode;
try{
  assert(!existsSync(seedData)&&!existsSync(seedHome));await boot('B006 fresh isolated local config (no actual Profile)',seedData,seedHome);
  const ok=await record('B006-attach','real global directory and actual search/attach two legal registered full packages to independent copy',async()=>{
    const initial=await until(list,v=>v.length===6,'six actual templates');source=initial.find(t=>t.revision.config.name===sname);assert(source&&source.origin.kind==='official');
    const ms=await methods();assert.equal(ms.length,27);grill=ms.find(m=>m.name==='grilling');how=ms.find(m=>m.name==='how');assert(grill?.present&&how?.present&&grill.botMethod.available&&how.botMethod.available);assert.equal(grill.autoApprove,false);assert.equal(how.autoApprove,false);
    const detail=await checkRegistryUI(grill);assert(detail.includes(grill.botMethod.packageDigest));assert(detail.includes('包已核验'));await shot('B006-global-valid');
    await goLibrary();await click(row(sname));await click(button('复制'));await wait(field('名称','input','.wy-bot-editor'));await input(field('名称','input','.wy-bot-editor'),tname);await click(editorTab('模型与 Skills'));
    await until(selected,v=>v.length===source.revision.config.skills.length&&v.every(x=>x.remove),'selected original source method chips');const profileChoices=await dropdown();assert(profileChoices.length&&profileChoices[0].selected==='');assert.equal(sql('SELECT count(*) n FROM ai_profiles')[0].n,0);
    for(const s of await selected())await click(accessible(s.remove,'.wy-bot-editor .wy-bot-chip-list'));
    await until(selected,v=>v.length===0,'real draft cleared');const first=await selectMethod('grilling');const second=await selectMethod('how');
    const selectedTwo=await until(selected,v=>v.length===2&&v.every(x=>x.remove),'real draft two selected');assert.deepEqual(selectedTwo.map(x=>x.remove).sort(),['移除 '+grill.id,'移除 '+how.id].sort());assert.equal((await list()).length,6);await shot('B006-two-draft-selected');
    await click(button('创建副本'));v1=await until(()=>find(tname),v=>v?.revision.number===1,'actual V1 persisted');assert.notEqual(v1.id,source.id);assert.equal(v1.origin.sourceTemplateId,source.id);assert.deepEqual(v1.revision.config.skills,[{kind:'catalog',capabilityId:grill.id},{kind:'catalog',capabilityId:how.id}]);assert.deepEqual(v1.revision.config.model,source.revision.config.model);assert.deepEqual(await find(sname),source);assert.equal((await histories(v1)).length,1);await shot('B006-V1-saved');return {original:source.id,originalRevision:source.revision.id,actualGlobal:{grill:{id:grill.id,name:grill.name,version:grill.version,botMethod:grill.botMethod},how:{id:how.id,name:how.name,version:how.version,botMethod:how.botMethod},detail},profiles:profileChoices,first,second,selectedTwo,v1:{id:v1.id,revision:v1.revision.id,config:v1.revision.config.skills,issues:v1.referenceIssues},counts:zero(),scope:'real selected legal packages, recommendation unchanged; no C4 real usable model/effort'};
  });assert(ok&&v1);
  const ok2=await record('B006-remove','actual remove one method, save and independently preserve V1 exact historical refs',async()=>{
    await modelTab(tname);await until(selected,v=>v.length===2,'two UI selected after save');await click(accessible('移除 '+how.id,'.wy-bot-editor .wy-bot-chip-list'));const one=await until(selected,v=>v.length===1&&v[0].remove==='移除 '+grill.id,'actual removed how only');await shot('B006-one-after-remove');await click(button('保存新版本'));
    v2=await until(()=>find(tname),v=>v?.revision.number===2,'actual V2 save');const current=await find(tname);assert.deepEqual(v2,current);const hist=await histories(v2),old=await revision(v2,v1.revision.id);assert.equal(hist.length,2);assert.deepEqual(old.revision,v1.revision);assert.deepEqual(v2.revision.config.skills,[{kind:'catalog',capabilityId:grill.id}]);assert.deepEqual(await find(sname),source);assert.equal((await methods()).length,27);await shot('B006-V2-saved');return {removed:how.id,one,current:{id:v2.id,revision:v2.revision.id,config:v2.revision.config.skills},history:hist.map(x=>({id:x.id,number:x.number})),v1OldConfig:old.revision.config.skills,counts:zero()};
  });assert(ok2&&v2);
  await quit('B006 first normal exit');await boot('B006 real same-data normal restart',seedData,seedHome);
  const ok3=await record('B006-reopen','reopen actual selected one and preserve original history without provider',async()=>{await modelTab(tname);const one=await until(selected,v=>v.length===1&&v[0].remove==='移除 '+grill.id,'actual restarted single selection');assert.deepEqual(await find(tname),v2);const old=await revision(v2,v1.revision.id);assert.deepEqual(old.revision,v1.revision);await input(search,'how');const opts=await until(rows,v=>v.length===1&&v[0].name==='how','removed method still globally present');assert(!opts[0].checked);await shot('B006-after-restart');return {one,opts,currentRevision:v2.revision.id,historyRevision:old.revision.id,counts:zero()};});assert(ok3);
  const goodRegistry=(await methods()).find(m=>m.id===grill.id);assert(goodRegistry?.botMethod.available);await quit('B006 restart normal exit');
  // Private owned package source only. Preserve the actual exact bytes and mode; never touch a daily path.
  const packageInfo=expectedPackages.find(m=>m.key==='grilling');const p=join(seedData,'bot-methods','grilling',goodRegistry.botMethod.packageDigest,'CHECKS.md');support=realpathSync(p);assert.equal(support,p);assert(support.startsWith(seedData+'/bot-methods/')&&!lstatSync(support).isSymbolicLink());original=readFileSync(support);oldMode=lstatSync(support).mode&0o777;assert.equal(sha(original),packageInfo.files['CHECKS.md']);writeFileSync(join(out,'original-private-CHECKS.md'),original,{mode:0o600});chmodSync(support,0o600);writeFileSync(support,'isolated B006 unavailable method package test bytes\n');writeFileSync(join(out,'corrupted-private-CHECKS.md'),readFileSync(support),{mode:0o600});
  await boot('B006 actual source hash mismatch negative isolated restart',seedData,seedHome);
  await record('B006-unavailable','current selected invalid package becomes unavailable and clearly diagnosed, no replacement or task',async()=>{const ms=await methods(),bad=ms.find(m=>m.id===grill.id);assert.equal(ms.length,27);assert.equal(bad.botMethod.available,false);assert.equal(bad.present,false);assert.equal(bad.status,'invalid');assert.equal(bad.loaded,'unverified');const detail=await checkRegistryUI(bad);assert(detail.includes('包不可用'));await shot('B006-global-invalid');await modelTab(tname);await expectText('部分官方方法的完整包不可用');
    const rowData=await find(tname);assert.deepEqual(rowData.revision,v2.revision);assert(rowData.referenceIssues.some(x=>x.kind==='skill-unavailable'&&x.capabilityId===bad.id));assert(rowData.referenceIssues.some(x=>x.kind==='model-unbound'));assert.equal((await histories(rowData)).length,2);await click(by('.wy-bot-issues summary'));await expectText('方法已不可用：'+bad.id);await input(search,'grilling');const none=await until(rows,v=>v.length===0,'unavailable not offered as selectable legal package');const one=await until(selected,v=>v.length===1&&v[0].remove==='移除 '+bad.id,'old retained unavailable method');assert.equal(readFileSync(support,'utf8'),'isolated B006 unavailable method package test bytes\n');await shot('B006-selected-invalid-no-fallback');return {bad:{id:bad.id,status:bad.status,present:bad.present,loaded:bad.loaded,botMethod:bad.botMethod},detail,oldId:v2.id,oldRevision:v2.revision.id,one,none,issues:rowData.referenceIssues,noSilentReplacementOrNewVersion:true,currentCounts:zero(),oldSha:sha(original),badSha:sha(readFileSync(support)),scope:'actual configuration advisory, no actual C4 Profile/preflight or native runtime qualification'};});
  await quit('B006 negative normal exit');
}catch(error){result.fatal=String(error);result.stack=error.stack;if(app)try{await shot('fatal');}catch{};if(app)try{await quit('fatal cleanup');}catch(e){result.cleanupError=String(e);}}
finally{if(support&&original&&oldMode!==undefined){assert(!app,'only restore own fixture after App exit');assert(support.startsWith(seedData+'/bot-methods/')&&!lstatSync(support).isSymbolicLink());chmodSync(support,0o600);writeFileSync(support,original);chmodSync(support,oldMode);result.ownFixtureRestored={hash:sha(readFileSync(support)),expectedHash:sha(original),mode:lstatSync(support).mode&0o777,expectedMode:oldMode};assert.equal(result.ownFixtureRestored.hash,result.ownFixtureRestored.expectedHash);}
 result.finishedAt=new Date().toISOString();save();console.log(JSON.stringify({out,steps:result.steps.map(s=>({id:s.id,label:s.label,state:s.state,message:s.message})),fatal:result.fatal,launches:result.launches.length,exits:result.exits,ownFixtureRestored:result.ownFixtureRestored},null,2));if(result.fatal||result.steps.some(s=>s.state!=='observed-pass'))process.exitCode=1;}
