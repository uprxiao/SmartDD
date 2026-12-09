import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),pack=realpathSync(join(root,'..','DEV18-source')),
  executable=join(root,'..','DEV18-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(root,'..','DEV18-release/mac-arm64/WillYou.app/Contents/Resources/app.asar');
const out=join(root,process.argv[2]||'cancel-real-run-1');
assert(root.endsWith('/DEV18-E-B015-cancel-B')&&root.startsWith('/private/tmp/willyou-bot-development.')&&!existsSync(out)&&existsSync(asar)&&existsSync(executable)&&out.startsWith(root+'/'));
const expectedAsar=process.env.WY_DEV18_ASAR_SHA256,expectedBroker=process.env.WY_DEV18_BROKER_SHA256,expectedExe=process.env.WY_DEV18_EXE_SHA256;
assert.match(expectedAsar??'',/^[a-f0-9]{64}$/);assert.match(expectedBroker??'',/^[a-f0-9]{64}$/);assert.match(expectedExe??'',/^[a-f0-9]{64}$/);
const hfile=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
assert.equal(hfile(asar),expectedAsar);assert.equal(hfile(executable),expectedExe);const broker=join(root,'..','DEV18-release/mac-arm64/WillYou.app/Contents/Resources/native/willyou-files');assert.equal(hfile(broker),expectedBroker);
const manifestPath=join(root,'..','DEV18-source-manifest.json');assert.equal(hfile(manifestPath),'0104587ab91d5a533c4eafab8094e1f2eca94f96597dbc290d2ee7b16f2a9b76');
const manifest=JSON.parse(readFileSync(manifestPath,'utf8'));assert.equal(manifest.overlay.length,275);assert.equal(manifest.approvedAssets.length,19);for(const e of [...manifest.overlay,...manifest.approvedAssets]){const f=join(pack,e.path);assert(f.startsWith(pack+'/'));assert.equal(hfile(f),e.sha256);}

mkdirSync(out,{mode:0o700});
const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex'),result={schema:1,kind:'actual packaged UI, isolated local fixture, no native model/provider calls',startedAt:new Date().toISOString(),executable,asarSHA256:sha(readFileSync(asar)),sourceManifestSHA256:hfile(manifestPath),nativeBrokerSHA256:hfile(broker),executableSHA256:hfile(executable),steps:[],launches:[],exits:[]};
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
  // Real visible rect, including clipped long rows. Do not scroll/assign DOM here.
  let vl=Math.max(1,r.left),vr=Math.min(innerWidth-1,r.right),vt=Math.max(1,r.top),vb=Math.min(innerHeight-1,r.bottom);
  for(let p=el.parentElement;p;p=p.parentElement){const style=getComputedStyle(p),b=p.getBoundingClientRect();if(/hidden|clip|auto|scroll/.test(style.overflowX)){vl=Math.max(vl,b.left+p.clientLeft);vr=Math.min(vr,b.left+p.clientLeft+p.clientWidth);}if(/hidden|clip|auto|scroll/.test(style.overflowY)){vt=Math.max(vt,b.top+p.clientTop);vb=Math.min(vb,b.top+p.clientTop+p.clientHeight);}}
  const points=vr>vl&&vb>vt?[.5,.22,.78].flatMap(f=>[.5,.25,.75,.1].map(g=>[vl+(vr-vl)*g,vt+(vb-vt)*f])):[];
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
  ownedTarget=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(ownedTarget.type,'page');assert(ownedTarget.url.startsWith('file:')&&ownedTarget.url.includes('/DEV18-release/mac-arm64/WillYou.app/Contents/Resources/app.asar/out/renderer/index.html'));ownedStart=execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();const isolated=await app.mainEvaluate("({home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,data:process.env.SMARTDD_USER_DATA})",{label:'private-isolated-env',synchronous:true});assert.deepEqual(isolated,{home,cliHome:home,data});result.launches.push({label,info,isolated,sourceTarget:ownedTarget,os:ownedStart,observedViewport:await app.evaluate('({width:innerWidth,height:innerHeight})')});save();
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
async function reveal(spec){let last;const end=Date.now()+10000;while(Date.now()<end){last=await app.evaluate(expression(locate,spec));if(last.clickable)return last;const scroll=await app.evaluate(expression(function(s){const matches=[...document.querySelectorAll(s.selector)].filter(el=>s.text===undefined|| (s.prefix?(el.textContent||'').trim().startsWith(s.text):(el.textContent||'').trim()===s.text));const target=matches.filter(el=>s.label===undefined||(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===s.label)[s.index??0];if(!target)return null;const chain=[];for(let p=target.parentElement;p;p=p.parentElement){const cs=getComputedStyle(p);if(/auto|scroll/.test(cs.overflowY)&&p.scrollHeight>p.clientHeight+2)chain.push(p);}chain.reverse();for(let n=0;n<chain.length;n++){const p=chain[n],goal=chain[n+1]??target,b=p.getBoundingClientRect(),t=goal.getBoundingClientRect(),vl=Math.max(1,b.left),vr=Math.min(innerWidth-1,b.right),vt=Math.max(1,b.top),vb=Math.min(innerHeight-1,b.bottom);if(vr<=vl||vb<=vt)continue;let delta=0;if(t.top>vb-50)delta=Math.min(500,Math.max(80,t.top-vb+100));else if(t.bottom<vt+50)delta=-Math.min(500,Math.max(80,vt-t.bottom+100));else if(n===chain.length-1&&(t.bottom>vb-8||t.top<vt+8))delta=t.top<vt+8?-Math.min(400,vt-t.top+70):Math.min(400,t.bottom-vb+70);if(!delta)continue;if(delta>0&&p.scrollTop>=p.scrollHeight-p.clientHeight-2||delta<0&&p.scrollTop<=1)continue;const xs=[.08,.18,.5,.8].map(f=>vl+(vr-vl)*f), ys=[.1,.35,.6,.85].map(f=>vt+(vb-vt)*f);for(const x of xs)for(const y of ys){const hit=document.elementFromPoint(x,y);if(!hit||!(p===hit||p.contains(hit)))continue;let nearest;for(let q=hit;q&&p.contains(q);q=q.parentElement){if(chain.includes(q)){nearest=q;break;}}if(nearest===p)return {x,y,delta,host:p.className,top:p.scrollTop,view:[vl,vt,vr,vb],goal:[t.left,t.top,t.right,t.bottom]};}}
 return null;},spec));if(!scroll)break;await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:scroll.x,y:scroll.y,deltaX:0,deltaY:scroll.delta});result.inputs.push({kind:'actual group/doc wheel',instance,scroll,target:ownedTarget.targetId});await pause(100);}
 throw Error('actual nested scroll target still not visible '+JSON.stringify({spec,last}));}
async function clickRevealed(spec){await reveal(spec);return click(spec);}
async function resize(width,height){const identity=userData;const actual=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(identity)+")throw Error('Only own window');const ws=E.BaseWindow.getAllWindows().filter(w=>w.isVisible());if(ws.length!==1)throw Error('Unknown private window count');ws[0].setSize("+width+","+height+");return ws[0].getContentBounds()})()",{label:'owned-test-geometry',synchronous:true});await app.waitFor('Math.abs(innerWidth-'+actual.width+')<30&&Math.abs(innerHeight-'+actual.height+')<70',5000);return {requested:{width,height},actual,viewport:await app.evaluate('({width:innerWidth,height:innerHeight})')};}

const prior=join(root,'..','DEV17-E-B015-B018-root','B015-B018-actual','result.json');assert.equal(sha(readFileSync(prior)),'a22a15d33bbf2a2e11062501af14d3eaa4aaa3429161a517f967573cd14122d0');
result.priorOriginalEvidence={path:prior,sha256:sha(readFileSync(prior)),scope:'DEV17 actual same original B015 no-op/CAS/fault/normal restart and B018 target drift/invalid reviewer; prior explicit existing cancel absent, not repeated. DEV18 only explicit cancel renderer deltas tested.'};
const data=join(out,'private-data'),home=join(out,'private-home'),projectDir=join(out,'project-physical');assert(!existsSync(data)&&!existsSync(home));
const templateName='B015 DEV18 独立取消模板',projectName='B015 DEV18 私有取消项目';
const editor='.wy-bot-editor',row=name=>by('.wy-bot-library-list .wy-bot-row-link[aria-label='+JSON.stringify(name)+']'),editorTab=name=>by(editor+' [role=tab]',name);
const fdesc=field('职责简介','textarea',editor),fname=field('名称','input',editor),frole=field('角色标签','input',editor),fsoul=field('SOUL.md · 身份与专业原则','textarea',editor),fscope=field('Scope · 职责、边界与交付','textarea',editor),fsop=field('SOP.md · 工作步骤与协作规范','textarea',editor);
const cancelSpec=button('取消',editor+' .wy-bot-save'),saveSpec=button('保存新版本',editor+' .wy-bot-save');
const readField=spec=>app.evaluate(expression(locate,spec)).then(x=>x.value);
const getTemplates=()=>app.invoke('botConfig.templates',{includeArchived:true}),findTemplate=async name=>(await getTemplates()).find(t=>t.revision.config.name===name),templateHistory=t=>app.invoke('botConfig.templateHistory',{templateId:t.id});
const getTeam=()=>app.invoke('botTeams.team',{projectId:fixture.project.id,teamId:fixture.team.id}),memberHistory=m=>app.invoke('botTeams.memberHistory',{projectId:fixture.project.id,teamId:fixture.team.id,instanceId:m.id});
let fixture=null,baseline=null,nativeSeq=0;result.nativeOperations=[];result.checkpoints=[];
async function checkedInput(spec,value){await reveal(spec);await assertOwned();await input(spec,value);assert.equal(await readField(spec),value);}
async function chooseTab(name){await clickRevealed(editorTab(name));}
async function selectTemplate(name){await goLibrary();await click(tab('数字员工'));await wait(row(name));await clickRevealed(row(name));await wait(fname);await chooseTab('基本信息');await until(()=>readField(fname),v=>v===name,'actual selected original template');}
async function getCurrentMember(){return (await getTeam()).members.find(m=>m.id===fixture.memberA.id);}
async function selectMember(){await click(by('[data-testid=nav-home]'));const project='[data-testid=sidebar-project][data-project-id='+JSON.stringify(fixture.project.id)+']';await wait(by(project));await click(by(project+' [data-testid=sidebar-project-more]'));await click(by('[data-testid=sidebar-project-bots]'));await wait(by('[data-testid=project-bots]'));await click(tab('管理团队'));const member=by('.wy-bot-member-grid .wy-bot-row-link[aria-label='+JSON.stringify(fixture.memberA.revision.config.name+' · '+fixture.memberA.id)+']');await wait(member);await clickRevealed(member);await wait(fname);await chooseTab('基本信息');assert.equal(await readField(fname),fixture.memberA.revision.config.name);}
function safeSql(table){assert(/^[a-z_]+$/.test(table));return sql('SELECT * FROM '+table+' ORDER BY id');}
function walk(root,base=root){const files={};if(!existsSync(root))return files;for(const n of readdirSync(root)){const p=join(root,n),s=lstatSync(p);assert(!s.isSymbolicLink(),'Unexpected symlink in owned fixture');if(s.isDirectory())Object.assign(files,walk(p,base));else if(s.isFile())files[p.slice(base.length+1)]=sha(readFileSync(p));}return files;}
function physicalConfig(){return walk(join(data,'bot-content'));}
const safetyTables=['tasks','agent_tasks','capability_runs','bot_works','bot_work_runs','agent_turns','agent_requests','bot_admissions','bot_group_question_admissions','app_secrets','ai_profiles','ai_providers','application_connections','application_invocations','plugin_write_approvals'];
const safety=()=>Object.fromEntries(safetyTables.map(t=>[t,sql('SELECT count(*) n FROM '+t)[0].n]));
function configState(){const tables=['bot_templates','bot_template_revisions','bot_teams','bot_instances','bot_instance_revisions','bot_content_objects','bot_content_operations'];return {tables:Object.fromEntries(tables.map(t=>[t,safeSql(t)])),physical:physicalConfig(),safety:safety()};}
async function stateNow(){return {db:configState(),template:await findTemplate(templateName),templateHistory:await templateHistory(fixture.templateV2),team:await getTeam(),memberHistory:await memberHistory(fixture.memberA)};}
async function unchanged(label){const now=await stateNow();assert.deepEqual(now,baseline,label+' original version/objects/history and counts unchanged');return {templateRevision:now.template.revision.id,templateHistory:now.templateHistory.map(x=>({id:x.id,number:x.number})),teamRevision:now.team.configRevision,memberRevision:now.team.members.find(m=>m.id===fixture.memberA.id).revision.id,memberHistory:now.memberHistory.map(x=>({id:x.id,number:x.number,review:x.review})),objectCount:now.db.tables.bot_content_objects.length,operationsCount:now.db.tables.bot_content_operations.length,files:Object.keys(now.db.physical).length,safety:now.db.safety,exact:true};}
async function prepare(){
 const {randomUUID}=await import('node:crypto');const source=await until(()=>findTemplate('研发工程师'),x=>x?.origin.kind==='official','actual original official template seeded'),B=await findTemplate('独立架构师'),C=await findTemplate('测试工程师（QA）');assert(source&&B&&C);
 const cfg1={...source.revision.config,name:templateName,description:'B015 original V1 duties',roleKeys:['developer','cancel-fixture'],soul:'# Original V1 soul identity',scope:'# Original V1 responsibility scope',sop:'# Original V1 procedure'};
 const v1=await app.invoke('botConfig.copyTemplate',{templateId:source.id,revisionId:source.revision.id,config:cfg1});assert.equal(v1.revision.number,1);
 const v2=await app.invoke('botConfig.updateTemplate',{templateId:v1.id,expectedRevisionId:v1.revision.id,config:{...v1.revision.config,description:'B015 original V2 DUTIES keep',roleKeys:['developer','original-identity'],soul:'# Original V2 SOUL keep',scope:'# Original V2 SCOPE maintain',sop:'# Original V2 SOP keep'}});
 assert.equal(v2.revision.number,2);assert.notEqual(v2.revision.id,v1.revision.id);assert.equal((await templateHistory(v2)).length,2);
 mkdirSync(projectDir,{mode:0o700});writeFileSync(join(projectDir,'README.md'),'# separate local B015 cancel fixture\n');
 const project=await app.invoke('projects.create',{name:projectName,description:'Synthetic local B015 cancellation fixture; no actual run/account',aliases:[],rulesPath:null},[{label:'owned local directory',path:projectDir}]);
 const slots=[v2,B,C].map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
 const team=await app.invoke('botTeams.createTeam',{projectId:project.id,name:'三位独立合成成员 B015',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
 const m1=team.members.find(m=>m.id===team.leadInstanceId),b=team.members.find(m=>m.templateId===B.id),c=team.members.find(m=>m.templateId===C.id);
 assert(m1&&b&&c&&m1.id!==b.id&&b.id!==c.id&&b.state==='active'&&c.state==='active');
 assert.equal(m1.revision.number,1);
 // A valid custom-member reviewer relationship; all three active. This is a
 // pre-existing fixture only, not the assessed edit or cancel action.
 const m2=await app.invoke('botTeams.updateMember',{projectId:project.id,teamId:team.id,instanceId:m1.id,expectedRevisionId:m1.revision.id,config:{...m1.revision.config,sop:'# MEMBER V2 real original SOP retained'},review:{kind:'required',reviewerInstanceId:b.id}});
 assert.equal(m2.revision.number,2);assert.deepEqual(m2.revision.review,{kind:'required',reviewerInstanceId:b.id});
 fixture={templateV1:v1,templateV2:v2,official:source,project,team:await app.invoke('botTeams.team',{projectId:project.id,teamId:team.id}),memberV1:m1,memberA:m2,reviewerB:b,reviewerC:c,createdAsFixtureOnly:true};
 baseline=await stateNow();assert.equal(baseline.templateHistory.length,2);assert.equal(baseline.memberHistory.length,2);assert(Object.values(baseline.db.safety).every(x=>x===0));
 result.precondition=fixture;writeFileSync(join(out,'prepared-baseline.json'),JSON.stringify(baseline,null,2)+'\n',{mode:0o600});result.preconditionSHA256=sha(readFileSync(join(out,'prepared-baseline.json')));save();
}
// Native select must be operated via the actual macOS popup after the private
// process is proven alive. No background key success, no DOM/store writes.
// Each request is only valid during an explicit bounded native-ready stage.
// Caller must verify exact live PID/path/URL/tree/target and use native
// click/AX menu, not a value-setting API. Actual selected value is observed below.
async function nativeSelect(label,value,stage){
 const spec=by('select[aria-label='+JSON.stringify(label)+']');const info=()=>app.evaluate(expression(function(s){
  const el=document.querySelector(s);if(!el)return null;const b=el.getBoundingClientRect();return{value:el.value,disabled:el.matches(':disabled'),selected:eSafe(el),options:[...el.options].map(o=>({value:o.value,label:o.textContent,disabled:o.disabled})),box:{x:b.left,y:b.top,width:b.width,height:b.height}};
  function eSafe(e){return e.options[e.selectedIndex]?.textContent;}
 },spec.selector));
 await wait(spec);let before=await info();await until(info,v=>v?.options?.some(o=>o.value===value&&!o.disabled),'real native menu option available');before=await info();assert(!before.disabled&&before.value!==value);
 const target=before.options.find(o=>o.value===value);assert(target);const loc=await reveal(spec);assert(loc.clickable);
 await assertOwned();const num=++nativeSeq,request={sequence:num,stage,declaredAt:new Date().toISOString(),expiresAt:new Date(Date.now()+90000).toISOString(),pid:app.processId,executable,userData,HOME:home,ownedStart,sourceTarget:ownedTarget,before,loc,actualSelector:spec.selector,exactControlLabel:label,desiredValue:value,desiredMenuLabel:target.label,mode:'authorized native foreground exact window; do not automate if PID/path stale, system permission or focus boundary. Click actual select/menu only; do not directly set values.'};
 writeFileSync(join(out,'native-'+String(num).padStart(2,'0')+'-ready.json'),JSON.stringify(request,null,2)+'\n',{mode:0o600});
 result.nativeOperations.push({stage,sequence:num,state:'awaiting-native',request});save();console.log('NATIVE_READY '+JSON.stringify({sequence:num,stage,pid:app.processId,label,desired:target.label}));
 const deadline=Date.now()+90000;let after;
 do{await assertOwned();after=await info();if(after?.value===value&&after.selected===target.label)break;await pause(200);}while(Date.now()<deadline);
 assert.equal(after?.value,value,'Native actual selection not submitted; preserve raw failure');assert.equal(after.selected,target.label);
 const receipt={...request,observedAfter:after,actualValueCommitted:true,settledAt:new Date().toISOString()};writeFileSync(join(out,'native-'+String(num).padStart(2,'0')+'-settled.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600});
 result.nativeOperations[result.nativeOperations.length-1]={stage,sequence:num,state:'observed-pass',request,receipt};save();return receipt;
}
async function assertNoCancelReadOnly(spec){
 const o=await app.evaluate("(()=>{const e=document.querySelector('.wy-bot-editor');return {fieldsetDisabled:e?.querySelector('fieldset')?.disabled,buttons:[...e?.querySelectorAll('.wy-bot-save button')??[]].map(b=>({label:b.textContent.trim(),disabled:b.disabled})),cancel:[...e?.querySelectorAll('button')??[]].filter(b=>b.textContent.trim()==='取消').length}})()");
 assert(o.fieldsetDisabled===true);assert.equal(o.cancel,0);assert.equal(o.buttons.length,0);return o;
}
async function assertEditableCancel(){
 const l=await reveal(cancelSpec);assert(l.clickable);const n=await app.evaluate("([...document.querySelectorAll('.wy-bot-editor .wy-bot-save button')].filter(b=>b.textContent.trim()==='取消'&&!b.matches(':disabled')).length)");assert.equal(n,1);
}
try{
 await boot('DEV18 exact private explicit cancel original fixture',data,home);await resize(1440,900);await prepare();await shot('B015-fixture-ready');
 const ready=await record('B015-template-explicit-cancel','real existing custom template V2, actual responsibilities/role/identity edits, explicit Cancel restores originals without new revision',async()=>{
  const orig=fixture.templateV2.revision.config;await selectTemplate(templateName);await assertEditableCancel();assert.equal(await readField(fdesc),orig.description);assert.equal(await readField(frole),orig.roleKeys.join(', '));
  await checkedInput(fdesc,'B015 UNSAVED change responsibilities');await checkedInput(frole,'cancelled-draft-role, not-persisted');
  await chooseTab('身份与职责');assert.equal(await readField(fsoul),orig.soul);assert.equal(await readField(fscope),orig.scope);
  await checkedInput(fsoul,'# B015 UNSAVED changed SOUL');await checkedInput(fscope,'# B015 UNSAVED changed Scope');await shot('B015-template-unsaved-identity');
  await assertEditableCancel();await clickRevealed(cancelSpec);await chooseTab('基本信息');
  assert.equal(await readField(fname),orig.name);assert.equal(await readField(fdesc),orig.description);assert.equal(await readField(frole),orig.roleKeys.join(', '));
  await chooseTab('身份与职责');assert.equal(await readField(fsoul),orig.soul);assert.equal(await readField(fscope),orig.scope);await shot('B015-template-explicit-cancel-restored');await chooseTab('基本信息');return{original:orig,restoredFields:{name:await readField(fname),description:await readField(fdesc),roleTags:await readField(frole)},state:await unchanged('template explicit real cancel')};
 });
 await record('B015-member-explicit-cancel','actual existing member V2 work SOP and valid alternate reviewer C draft, explicit Cancel retains exact original B relation and SOP',async()=>{
  await selectMember();await chooseTab('工作规范');const orig=fixture.memberA.revision.config.sop,review=fixture.memberA.revision.review;
  assert.equal(await readField(fsop),orig);assert.equal(review.reviewerInstanceId,fixture.reviewerB.id);assert.equal(await app.evaluate('document.querySelector("select[aria-label=独立复核关系]")?.value'),fixture.reviewerB.id);
  await checkedInput(fsop,'# B015 UNSAVED different member SOP');const changed=await nativeSelect('独立复核关系',fixture.reviewerC.id,'member alternate reviewer C draft');
  assert.equal(await readField(fsop),'# B015 UNSAVED different member SOP');await shot('B015-member-unsaved-SOP-review-C');await assertEditableCancel();await clickRevealed(cancelSpec);
  await chooseTab('工作规范');assert.equal(await readField(fsop),orig);assert.equal(await app.evaluate('document.querySelector("select[aria-label=独立复核关系]")?.value'),fixture.reviewerB.id);await shot('B015-member-explicit-cancel-restored-B');return{originalSOP:orig,originalReview:review,attemptedReviewerC:fixture.reviewerC.id,actualNativeSelected:changed.observedAfter,restoredSOP:await readField(fsop),restoredReview:fixture.reviewerB.id,state:await unchanged('member explicit real cancel')};
 });
 await record('B015-official-no-cancel','real official read-only template no editable cancel or save',async()=>{await selectTemplate(fixture.official.revision.config.name);const observed=await assertNoCancelReadOnly();assert.equal(await readField(fdesc),fixture.official.revision.config.description);await shot('B015-official-no-cancel');return{observed,state:await unchanged('official read-only')};});
 await record('B015-template-history-no-cancel','real historical V1 of original custom template read-only, no edit Cancel/save, same historical doc values',async()=>{
  await selectTemplate(templateName);const selected=await nativeSelect('模板历史版本',fixture.templateV1.revision.id,'template actual V1 historical selection');const cfg=fixture.templateV1.revision.config;await chooseTab('基本信息');await until(()=>readField(fdesc),v=>v===cfg.description,'actual immutable original V1 title/description');
  assert.equal(await readField(frole),cfg.roleKeys.join(', '));const observed=await assertNoCancelReadOnly();await chooseTab('身份与职责');assert.equal(await readField(fsoul),cfg.soul);assert.equal(await readField(fscope),cfg.scope);await shot('B015-historical-template-no-cancel');return{actualHistorical:selected.observedAfter,observed,original:cfg,state:await unchanged('template historical read-only')};
 });
 await record('B015-member-history-no-cancel','real historical member V1 read-only, old SOP/reviewer values and no mistaken Cancel save',async()=>{
  await selectMember();const selected=await nativeSelect('成员历史版本',fixture.memberV1.revision.id,'member actual V1 historical selection');await chooseTab('工作规范');const cfg=fixture.memberV1.revision.config,review=fixture.memberV1.revision.review;
  await until(()=>readField(fsop),v=>v===cfg.sop,'actual immutable original member V1 SOP');assert.equal(await app.evaluate('document.querySelector("select[aria-label=独立复核关系]")?.value'),review.kind==='required'?review.reviewerInstanceId:review.kind==='required-unassigned'?'unassigned':'none');const observed=await assertNoCancelReadOnly();await shot('B015-historical-member-no-cancel');return{actualHistorical:selected.observedAfter,observed,originalSOP:cfg.sop,originalReview:review,state:await unchanged('member historical read-only')};
 });
 await unchanged('final before restart');await quit('DEV18 first actual explicit-cancel normal exit');
 await boot('DEV18 same original physical private DB restart for cancelled state',data,home);await resize(1440,900);
 await record('B015-restart-original-cancelled-state','normal restart exact original V2 template and member, same history/object and no new stage',async()=>{
  await selectTemplate(templateName);assert.equal(await readField(fdesc),fixture.templateV2.revision.config.description);await chooseTab('身份与职责');assert.equal(await readField(fsoul),fixture.templateV2.revision.config.soul);assert.equal(await readField(fscope),fixture.templateV2.revision.config.scope);await selectMember();await chooseTab('工作规范');assert.equal(await readField(fsop),fixture.memberA.revision.config.sop);assert.equal(await app.evaluate('document.querySelector("select[aria-label=独立复核关系]")?.value'),fixture.reviewerB.id);await shot('B015-same-db-normal-restart-original');return{state:await unchanged('normal restart')};
 });await quit('DEV18 final normal exit');
}catch(error){result.fatal=String(error);result.stack=error.stack;if(error.electronStartupLogs)writeFileSync(join(out,'startup-error.log'),error.electronStartupLogs,{mode:0o600});if(error.electronStartupProcess)result.startupProcess=error.electronStartupProcess;if(app)try{await shot('fatal');}catch{};if(app)try{await quit('fatal cleanup');}catch(e){result.cleanupError=String(e);}}
finally{result.finishedAt=new Date().toISOString();save();console.log(JSON.stringify({out,steps:result.steps.map(x=>({id:x.id,state:x.state,message:x.message})),native:result.nativeOperations.map(x=>({stage:x.stage,state:x.state})),fatal:result.fatal,exits:result.exits},null,2));if(result.fatal||result.steps.some(s=>s.state!=='observed-pass'))process.exitCode=1;}
