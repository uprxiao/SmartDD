import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {copyFileSync,existsSync,mkdirSync,readFileSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';

const root=realpathSync(dirname(process.argv[1]));
const pack=realpathSync('/private/tmp/willyou-a107-env-seal.7AuLkujP/build-source');
const content='/private/tmp/willyou-a107-env-seal.7AuLkujP/package/mac-arm64/WillYou.app/Contents';
const executable=join(content,'MacOS/WillYou'),asar=join(content,'Resources/app.asar');
const identityBinary=join(content,'Resources/native/willyou-process-identity');
const physicalProcess=pid=>JSON.parse(execFileSync(identityBinary,[String(pid)],{encoding:'utf8',timeout:4000}));
const digest=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const attempt=process.argv[2]??'attempt-001', out=join(root,attempt);
assert.equal(root,'/private/tmp/willyou-b006-opus-ui.F1mKhYgm');
assert(/^attempt-\d{3}$/.test(attempt)&&!existsSync(out)&&out.startsWith(root+'/'));
assert.equal(digest(asar),'731ccf8152e2a815a1169016b3a3328676b76a38851c45db16129937a6f329de');
assert.equal(digest(executable),'6a2c2b2478a2c8118c3c8ac5059550fd95dfb843e37988f5496e0c29a80c3747');
assert.equal(digest(identityBinary),'33b8ae6adbbb937c0905da08f576ea0493b45a1a052fa879b6a8694b698a76a3');
const fixture=JSON.parse(readFileSync(join(root,'fixture-proof.json'),'utf8'));
const fixtureDB=join(root,'fixture-data/smartdd.db');
assert.equal(digest(fixtureDB),'b7f42b11fdd60357d169d47549cdfbe8251420235e76c3c5009dc2ad1d4407e7');
assert.equal(fixture.dbSha256,digest(fixtureDB));
assert(!existsSync(fixtureDB+'-wal')&&!existsSync(fixtureDB+'-shm'));
assert.equal(fixture.verifiedResponse.status,200);
assert.equal(fixture.verifiedResponse.disposition,'terminal-sse');
assert.equal(digest('/private/tmp/willyou-claude-2.1.334-c5DgDg7h/claude'),'99400f510692e6ff7ce1a5b816c2e88ad5ac8f67e4aac6dfca57d3ac6f6a127d');
mkdirSync(out,{mode:0o700});
const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex'),result={schema:1,kind:'actual packaged UI, isolated local fixture, no native model/provider calls',startedAt:new Date().toISOString(),executable,asarSHA256:sha(readFileSync(asar)),steps:[],launches:[],exits:[]};
let app,ownedPID,instance=0,userData,ownedTarget=null,ownedStart=null;result.inputs=[];
async function assertOwned(){assert(app&&ownedTarget);assert.deepEqual(physicalProcess(app.processId),ownedPID);const current=await app.cdp('Target.getTargetInfo');assert.equal(current.targetInfo.targetId,ownedTarget.targetId);assert.equal(current.targetInfo.url,ownedTarget.url);assert.equal(execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),ownedStart);assert.equal(await app.evaluate('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))'),true);}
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
const send=async(method,args)=>{await assertOwned();return app.cdp('Input.'+method,args);};
async function click(spec){
  const end=Date.now()+12_000;let last;
  while(Date.now()<end){
    last=await app.evaluate(expression(locate,spec));
    if(last.clickable){
      await assertOwned();result.inputs.push({instance,kind:'click',spec,actual:last,target:ownedTarget.targetId});
      await send('dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});
      const measured=await app.evaluate(expression(locate,spec));
      if(!measured.clickable||measured.x!==last.x||measured.y!==last.y){await pause(100);continue;}
      await send('dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:last.x,y:last.y});
      await send('dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:last.x,y:last.y});return last;
    }
    if(last.hover){await assertOwned();await send('dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});}
    if(last.scroll?.delta){await assertOwned();await send('dispatchMouseEvent',{type:'mouseWheel',x:last.scroll.x,y:last.scroll.y,deltaX:0,deltaY:last.scroll.delta});}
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
  await send('dispatchKeyEvent',{type:'rawKeyDown',modifiers:4,key:'a',code:'KeyA',windowsVirtualKeyCode:65,nativeVirtualKeyCode:0,commands:['selectAll']});
  await send('dispatchKeyEvent',{type:'keyUp',modifiers:4,key:'a',code:'KeyA',windowsVirtualKeyCode:65,nativeVirtualKeyCode:0});
  let selected=await selection();
  if(selected.start!==0||selected.end!==selected.len){
    // Pure page caret movement; do not write DOM selection/value.
    await send('dispatchKeyEvent',{type:'rawKeyDown',key:'Home',code:'Home',windowsVirtualKeyCode:36,commands:['moveToBeginningOfDocument']});
    await send('dispatchKeyEvent',{type:'rawKeyDown',modifiers:8,key:'End',code:'End',windowsVirtualKeyCode:35,commands:['moveToEndOfDocumentAndModifySelection']});
    await send('dispatchKeyEvent',{type:'keyUp',modifiers:8,key:'End',code:'End',windowsVirtualKeyCode:35});
    selected=await selection();
  }
  assert.equal(selected.start,0,'actual text select start');assert.equal(selected.end,selected.len,'actual text select end');
  await send('insertText',{text:value});
  const got=await app.evaluate(expression(locate,spec));assert.equal(got.value,value);
}
async function selectValue(spec,value){
  const state=()=>app.evaluate(expression(function(s){
    const e=[...document.querySelectorAll(s.selector)].find(el=>
      (el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===s.label);
    if(!e)return null;
    return {value:e.value,focused:document.activeElement===e,options:[...e.options].map(o=>({value:o.value,text:o.textContent,disabled:o.disabled}))};
  },spec));
  const before=await until(state,s=>s?.options.some(o=>o.value===value&&!o.disabled),'real select offering available');
  assert.equal(before.value,'');
  const key=async(key,virtual)=>{for(const type of ['rawKeyDown','keyUp'])await send('dispatchKeyEvent',{type,key,code:key,windowsVirtualKeyCode:virtual});};
  for(let i=0;i<24&&!(await state())?.focused;i++)await key('Tab',9);
  assert.equal((await state())?.focused,true,'select gets real page focus using Tab');
  const selected=before.options.find(o=>o.value===value);
  let prefix='';
  for(const char of selected.text){prefix+=char;if(before.options.filter(o=>o.text.startsWith(prefix)).length===1)break;}
  assert.equal(before.options.filter(o=>o.text.startsWith(prefix)).length,1);
  for(const char of prefix)await send('dispatchKeyEvent',{type:'char',key:char,text:char});
  const after=await until(state,s=>s?.value===value,'real option committed by closed-select typeahead');
  await key('Tab',9);
  result.inputs.push({instance,kind:'closed-select keyboard navigation',spec,before,after,target:ownedTarget.targetId});
  return after;
}
const accessible=(label,scope='')=>by(scope+' button[aria-label='+JSON.stringify(label)+']');
async function goLibrary(){await click(by('[data-testid=nav-bots]'));await wait(by('[data-testid=bot-library]'));}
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
  const tmp=join(home,'tmp'),cli=join(home,'cli');mkdirSync(tmp,{recursive:true,mode:0o700});mkdirSync(cli,{recursive:true,mode:0o700});
  const offline='http://127.0.0.1:1';
  app=await openElectron({userData,executable,cwd:pack,inspectMain:true,env:{
    HOME:home,CFFIXED_USER_HOME:home,SMARTDD_CLI_HOME:cli,USERPROFILE:cli,ZDOTDIR:cli,TMPDIR:tmp,
    CODEX_HOME:join(cli,'.codex'),CLAUDE_CONFIG_DIR:join(cli,'.claude'),DISABLE_AUTOUPDATER:'1',
    LANG:'en_US.UTF-8',TZ:'Asia/Singapore',SMARTDD_USER_DATA:userData,
    XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data'),XDG_CACHE_HOME:join(home,'cache'),
    HTTP_PROXY:offline,HTTPS_PROXY:offline,ALL_PROXY:offline,http_proxy:offline,https_proxy:offline,all_proxy:offline,
    NO_PROXY:'localhost,127.0.0.1',no_proxy:'localhost,127.0.0.1'}});
  ownedPID=physicalProcess(app.processId);assert.equal(ownedPID.pid,app.processId);
  const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,argv:process.argv,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()}))}})()",{label:'private-app-identity',synchronous:true});
  assert.equal(info.pid,app.processId);assert.equal(realpathSync(info.exec),realpathSync(executable));assert.equal(info.data,data);assert.equal(info.packaged,true);
  assert(info.argv.includes('--remote-debugging-address=127.0.0.1'));assert(info.argv.some(a=>/^--remote-debugging-port=[0-9]+$/.test(a)));
  assert.equal(info.windows.length,1);const {bounds,visible}=info.windows[0];
  assert(visible&&info.displays.some(({bounds:d})=>bounds.x<d.x+d.width&&d.x<bounds.x+bounds.width&&bounds.y<d.y+d.height&&d.y<bounds.y+bounds.height));
  ownedTarget=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(ownedTarget.type,'page');assert.equal(ownedTarget.url,pathToFileURL(join(asar,'out/renderer/index.html')).href);
  ownedStart=execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();
  const isolated=await app.mainEvaluate("({home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,data:process.env.SMARTDD_USER_DATA,noProxy:process.env.NO_PROXY,httpsProxy:process.env.HTTPS_PROXY})",{label:'private-isolated-env',synchronous:true});
  assert.deepEqual(isolated,{home,cliHome:cli,data,noProxy:'localhost,127.0.0.1',httpsProxy:offline});
  await app.waitFor('Boolean(window.electronAPI && document.querySelector("[data-testid=nav-settings]"))',15000);
  await assertOwned();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});
  assert.equal(await app.evaluate('document.hasFocus()'),true);
  result.launches.push({label,identity:ownedPID,info,isolated,sourceTarget:ownedTarget,os:ownedStart,cdpPageFocusEmulation:true,observedViewport:await app.evaluate('({width:innerWidth,height:innerHeight})')});save();
}
async function quit(label){
  if(!app)return;
  const current=app,identity=userData;
  let reqError=null,exit=null;
  try{await assertOwned();await current.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});}catch(error){reqError=String(error);}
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
const counts=()=>Object.fromEntries(['projects','agent_tasks','capability_runs','bot_works','bot_work_runs','agent_turns','bot_admissions','app_secrets','ai_profiles','application_invocations','bot_native_profile_probes'].map(t=>[t,sql('SELECT count(*) n FROM '+t)[0].n]));
const zero=()=>{const c=counts();assert.equal(c.ai_profiles,1);assert(Object.entries(c).filter(([k])=>k!=='ai_profiles').every(([,n])=>n===0));return c;};
const methods=async()=>{const {items}=await registry();return items.filter(x=>x.sourceScope==='bot-method');};
const selectMethod=async (name)=>{await input(search,name);const match=await until(rows,v=>v.length===1&&v[0].name===name,'filtered real method '+name);assert(!match[0].checked);await click(by('.wy-bot-editor .wy-bot-check-grid label',name,{prefix:true}));return await until(rows,v=>v.length===1&&v[0].checked,'real method selected '+name);};
const checkRegistryUI=async(m)=>{await click(by('[data-testid=nav-apps]'));await click(by('button','技能',{prefix:true}));await wait(by('[data-testid=bot-official-methods]'));await click(by('[data-testid=bot-official-methods] details summary',m.name,{prefix:true}));return app.evaluate(expression(function(name){return [...document.querySelectorAll('[data-testid=bot-official-methods] details')].find(el=>el.querySelector('summary b')?.textContent===name)?.innerText;},m.name));};
const modelTab=async name=>{await goLibrary();await click(row(name));await click(editorTab('模型与 Skills'));await wait(search);};
const target={profileId:fixture.originProfileId,model:fixture.model,effort:fixture.effort};
const desired={kind:'profile',...target};
const unavailable={...target,model:'isolated-b006-unavailable-offering'};
const modelOffering=accessible('选择模型 '+target.model,'.wy-bot-editor');
const effortOffering=accessible('选择档位 '+target.effort,'.wy-bot-editor');
const modelSearch=by('.wy-bot-editor input[aria-label="搜索模型目录"]');
const modelField=by('.wy-bot-editor input[aria-label="目标模型"]');
const nativeStatus=t=>app.invoke('botNativeProfile.status',{kind:'profile',...t});
const press=spec=>app.evaluate(expression(function(s){const e=document.querySelector(s.selector);return {found:!!e,selected:e?.getAttribute('aria-pressed'),disabled:e?.disabled,text:e?.innerText};},spec));
const verifyTarget=async()=>{
  assert.equal((await dropdown())[0].selected,target.profileId);
  const model=await until(()=>press(modelOffering),v=>v.found&&v.selected==='true'&&!v.disabled,'actual selected model');
  const effort=await until(()=>press(effortOffering),v=>v.found&&v.selected==='true'&&!v.disabled,'actual selected effort');
  assert(model.text.includes('已配置且已测试'));
  return {model,effort};
};
let source,grill,how,v1,v2,v3;
result.caseId='M18-B006';result.fixture=fixture;result.executableSHA256=digest(executable);result.processIdentitySHA256=digest(identityBinary);
try{
  assert(!existsSync(seedData)&&!existsSync(seedHome));
  await boot('Fresh database with its own resource store',seedData,seedHome);
  assert.equal(sql('select count(*) n from ai_profiles')[0].n,0);
  await quit('Close fresh resource store before restoring only provider and Profile rows');
  const restore=execFileSync('/usr/bin/python3',[join(root,'copy-profile.py'),join(seedData,'smartdd.db')],{encoding:'utf8',timeout:10000});
  result.restore=JSON.parse(restore);save();
  await boot('First explicit selection after restoring unchanged real E55 provider and Profile rows',seedData,seedHome);
  assert(await record('B006-01','Search actual registry and select usable local Profile, exact offering and high; attach two actual methods and save',async()=>{
    assert.equal(zero().ai_profiles,1);
    const initial=await until(list,v=>v.length===6,'six actual templates');
    source=initial.find(t=>t.revision.config.name===sname);assert(source&&source.origin.kind==='official');
    const ms=await methods();assert.equal(ms.length,27);grill=ms.find(m=>m.name==='grilling');how=ms.find(m=>m.name==='how');
    assert(grill?.present&&how?.present&&grill.botMethod.available&&how.botMethod.available);
    assert.equal(grill.autoApprove,false);assert.equal(how.autoApprove,false);
    const detail=await checkRegistryUI(grill);assert(detail.includes(grill.botMethod.packageDigest));assert(detail.includes('包已核验'));
    await shot('01-global-verified-method');
    await goLibrary();await click(row(sname));await click(button('复制'));await wait(field('名称','input','.wy-bot-editor'));
    await input(field('名称','input','.wy-bot-editor'),tname);
    await click(editorTab('模型与 Skills'));
    const profile=await selectValue(field('本机 Agent / Profile','select','.wy-bot-editor'),target.profileId);
    await input(modelSearch,target.model);
    const available=await until(()=>press(modelOffering),v=>v.found&&!v.disabled,'verified model enabled');
    assert(available.text.includes('已配置且已测试'));
    await click(modelOffering);await click(effortOffering);
    const targetUI=await verifyTarget();
    const validHost=await nativeStatus(target);assert.equal(validHost.state,'unverified');assert.equal(validHost.requestId,null);
    await until(selected,v=>v.length===source.revision.config.skills.length&&v.every(x=>x.remove),'official method chips in independent draft');
    for(const chip of await selected())await click(accessible(chip.remove,'.wy-bot-editor .wy-bot-chip-list'));
    await until(selected,v=>v.length===0,'real draft cleared');
    const first=await selectMethod('grilling'),second=await selectMethod('how');
    const both=await until(selected,v=>v.length===2&&v.every(x=>x.remove),'actual two selected methods');
    assert.deepEqual(both.map(x=>x.remove).sort(),['移除 '+grill.id,'移除 '+how.id].sort());
    assert.equal((await list()).length,6);await shot('02-v1-target-and-methods');
    await click(button('创建副本'));
    v1=await until(()=>find(tname),v=>v?.revision.number===1,'saved V1');
    assert.notEqual(v1.id,source.id);assert.equal(v1.origin.sourceTemplateId,source.id);
    assert.deepEqual(v1.revision.config.model,desired);
    assert.deepEqual(v1.revision.config.skills,[{kind:'catalog',capabilityId:grill.id},{kind:'catalog',capabilityId:how.id}]);
    assert.deepEqual(await find(sname),source);assert.equal((await histories(v1)).length,1);
    return {profile,targetUI,validHost,registry:{length:ms.length,grill,how,detail},first,second,both,revision:v1.revision,origin:source.revision.id,counts:zero()};
  }));
  assert(await record('B006-02a','Remove how by actual click; save V2 and verify V1 exact history',async()=>{
    await modelTab(tname);await verifyTarget();await until(selected,v=>v.length===2,'both persisted methods');
    await click(accessible('移除 '+how.id,'.wy-bot-editor .wy-bot-chip-list'));
    const one=await until(selected,v=>v.length===1&&v[0].remove==='移除 '+grill.id,'remaining method');
    await click(button('保存新版本'));
    v2=await until(()=>find(tname),v=>v?.revision.number===2,'saved V2');
    assert.deepEqual(v2.revision.config.model,desired);
    assert.deepEqual(v2.revision.config.skills,[{kind:'catalog',capabilityId:grill.id}]);
    const history=await histories(v2),previous=await revision(v2,v1.revision.id);
    assert.equal(history.length,2);assert.deepEqual(previous.revision,v1.revision);
    assert.deepEqual(await find(sname),source);assert.equal((await methods()).length,27);
    await shot('03-after-v2-save');
    return {remaining:one,revision:v2.revision,previous:previous.revision,history:history.map(x=>({id:x.id,number:x.number})),counts:zero()};
  }));
  await quit('First normal exit prior to cold reopen');
  await boot('Second cold start from same private SQLite and HOME',seedData,seedHome);
  assert(await record('B006-02b','Cold reopen explicit model, effort, only the retained method, and byte-identical V1 data',async()=>{
    await modelTab(tname);const targetUI=await verifyTarget();
    const one=await until(selected,v=>v.length===1&&v[0].remove==='移除 '+grill.id,'reopened selection');
    assert.deepEqual(await find(tname),v2);
    const previous=await revision(v2,v1.revision.id);assert.deepEqual(previous.revision,v1.revision);
    await input(search,'how');const choices=await until(rows,v=>v.length===1&&v[0].name==='how','removed global method');
    assert.equal(choices[0].checked,false);
    await shot('04-after-cold-reopen');
    return {targetUI,retained:one,removed:choices,revision:v2.revision.id,history:previous.revision.id,counts:zero()};
  }));
  assert(await record('B006-03','Real unsupported explicit target shows matching local host preflight refusal; save exact value without substituting',async()=>{
    await input(modelField,unavailable.model);
    await expectText('当前目标模型未登记在所选 Profile 中：'+unavailable.model+'；保留原值。');
    const state=await nativeStatus(unavailable);
    assert.equal(state.state,'unavailable'); assert.equal(state.proofDigest,null);assert.equal(state.requestId,null);
    assert.match(state.detail,/模型|offering/i);
    const panel=await until(()=>app.evaluate('document.querySelector("[data-testid=bot-native-profile-probe]")?.innerText??""'),v=>v.includes(state.detail),'renderer exact host preflight reason');
    const before=await app.evaluate(expression(locate,modelField));assert.equal(before.value,unavailable.model);
    assert.equal((await press(modelOffering)).selected,'false');
    assert(!panel.includes('验证原生能力'));
    await shot('05-explicit-unavailable-host-reason');
    await click(button('保存新版本'));v3=await until(()=>find(tname),v=>v?.revision.number===3,'exact unavailable destination saved');
    assert.deepEqual(v3.revision.config.model,{kind:'profile',...unavailable});
    assert.deepEqual(v3.revision.config.skills,v2.revision.config.skills);
    assert(v3.referenceIssues.some(i=>i.kind==='model-unverified'&&i.profileId===target.profileId&&i.model===unavailable.model));
    assert.deepEqual((await revision(v3,v2.revision.id)).revision,v2.revision);
    assert.deepEqual((await revision(v3,v1.revision.id)).revision,v1.revision);
    assert.deepEqual(await find(sname),source);
    assert.equal((await histories(v3)).length,3);
    assert.deepEqual(await nativeStatus(target),{state:'unverified',detail:'当前 Profile、模型、档位和应用版本尚未完成真实宿主专用资格验证',requestId:null,updatedAt:null,proofDigest:null});
    return {value:before.value,hostStatus:state,actualPanel:panel,saved:v3.revision.id,preserved:[v1.revision.id,v2.revision.id],counts:zero()};
  }));
  await quit('Second normal exit after exact unavailable preflight');
}catch(error){
  result.fatal=String(error);result.stack=error.stack;
  if(error.electronStartupLogs!==undefined){
    writeFileSync(join(out,'startup-diagnostic.log'),error.electronStartupLogs,{mode:0o600});
    result.startupFailedProcess=error.electronStartupProcess;
  }
  if(app)try{await shot('fatal');}catch{}
  if(app)try{await quit('Fatal case cleanup');}catch(e){result.cleanupError=String(e);}
}finally{
  result.fixtureUnchanged=digest(fixtureDB)===fixture.dbSha256;
  result.finishedAt=new Date().toISOString();save();
  console.log(JSON.stringify({out,steps:result.steps.map(({id,state,message})=>({id,state,message})),fatal:result.fatal,launches:result.launches.length,exits:result.exits.map(e=>e.exit),fixtureUnchanged:result.fixtureUnchanged},null,2));
  if(result.fatal||result.steps.length!==4||result.steps.some(s=>s.state!=='observed-pass')||result.exits.length!==3||!result.fixtureUnchanged)process.exitCode=1;
}
