import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),pack=realpathSync(join(root,'..','DEV17-source')),
  executable=join(root,'..','DEV17-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(root,'..','DEV17-release/mac-arm64/WillYou.app/Contents/Resources/app.asar');
const out=join(root,process.argv[2]||'B066-run-1');
assert(root.endsWith('/DEV17-E-B066-B')&&root.startsWith('/private/tmp/willyou-bot-development.')&&!existsSync(out)&&existsSync(asar)&&existsSync(executable)&&out.startsWith(root+'/'));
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
}
const roles=[
 ['manager','研发经理','codex','gpt-6.1-sol','high',['grilling','to-spec','to-tickets','principle-sequence-verifiable-units','principle-prove-it-works','retro','principle-encode-lessons-in-structure']],
 ['product','产品经理','antigravity','gemini-4-neon','medium',['grilling','domain-modeling','product-requirements-writing','prototype','statechart','principle-test-behavior-not-implementation']],
 ['primary-architect','主架构师','codex','gpt-6.1-sol','high',['research','architect','principle-boundary-discipline','blast-radius','principle-prove-it-works','how','why','figure-it-out','statechart']],
 ['independent-architect','独立架构师','claude','claude-opus-5-5','high',['code-review','interrogate','principle-boundary-discipline','blast-radius','how','research','domain-modeling','statechart','principle-test-behavior-not-implementation','principle-prove-it-works']],
 ['developer','研发工程师','codex','gpt-6.2-sol','high',['implement','tdd','principle-prove-it-works','diagnosing-bugs','principle-fix-root-causes','blast-radius','principle-boundary-discipline','how']],
 ['qa','测试工程师（QA）','codex','gpt-6.1-sol','high',['principle-test-behavior-not-implementation','principle-prove-it-works','diagnosing-bugs','statechart','blast-radius','how','domain-modeling','create-verification-skill','maintain-verification-skill']]
];
const roleRoot=join(pack,'docs/里程碑/M18_Bots数字员工/技研/D41-E_六岗配置候选'),expectedPackages=JSON.parse(readFileSync(join(pack,'resources/bot-methods/manifest.json'),'utf8')).methods;
const readOnlySeed=async()=>{
  const all=await app.invoke('botConfig.templates',{includeArchived:true}),teams=await app.invoke('botTeams.templates',{includeArchived:true}),registry=await app.invoke('capabilities.managedList');
  const methods=registry.items.filter(x=>x.sourceScope==='bot-method'),actualById=new Map(methods.map(m=>[m.id,m]));
  assert.equal(all.length,6);assert.equal(teams.length,1);assert.equal(methods.length,27);
  assert.equal(teams[0].revision.config.name,'AI 软件研发团队');assert.equal(teams[0].revision.config.slots.length,6);
  for(const [key,name,driver,model,effort,skills] of roles){
    const t=all.find(x=>x.revision.config.name===name);assert(t&&t.origin.kind==='official');const c=t.revision.config;
    assert.deepEqual(c.model,{kind:'recommendation',driver,model,effort});assert.deepEqual(c.skills.map(s=>actualById.get(s.capabilityId)?.name).sort(),[...skills].sort());
    assert.equal(c.soul,readFileSync(join(roleRoot,'roles',key,'SOUL.md'),'utf8'));assert.equal(c.scope,readFileSync(join(roleRoot,'roles',key,'Scope.md'),'utf8'));
    assert.equal(c.sop,readFileSync(join(roleRoot,'roles',key,'SOP.md'),'utf8')+'\n\n## 共通执行规则（R0.3 冻结原文）\n\n'+readFileSync(join(roleRoot,'common.md'),'utf8'));
    assert(t.referenceIssues.some(i=>i.kind==='model-unbound'));
    assert(teams[0].revision.config.slots.some(s=>s.templateId===t.id&&s.templateRevisionId===t.revision.id));
  }
  for(const p of expectedPackages){
    const actual=methods.find(m=>m.name===p.key);assert(actual?.botMethod?.available&&actual.loaded==='unverified'&&actual.present);
    assert.equal(actual.botMethod.packageDigest,p.packageDigest);assert.equal(actual.botMethod.version,p.version);assert.equal(actual.botMethod.license,p.license);assert.equal(actual.botMethod.sourceCommit,p.sourceCommit);
    const dir=dirname(realpathSync(actual.sourcePath));assert(dir.startsWith(userData+'/bot-methods/'));assert.deepEqual(readdirSync(dir).sort(),Object.keys(p.files).sort());
    for(const [name,hash] of Object.entries(p.files)){const file=join(dir,name);assert(lstatSync(file).isFile()&&!lstatSync(file).isSymbolicLink());assert.equal(sha(readFileSync(file)),hash);}
  }
  const counts=Object.fromEntries(['projects','tasks','agent_tasks','capability_runs','bot_teams','bot_instances','bot_works','bot_work_runs','bot_memories','ai_profiles','ai_run_configs','ai_providers','app_secrets','application_connections','application_invocations','application_project_settings','application_project_bindings','mail_send_grants','bot_group_conversations','bot_group_question_admissions','bot_private_workspaces'].map(t=>[t,sql('SELECT count(*) AS n FROM '+t)[0].n]));
  counts.botMethodPlacements=sql("SELECT count(*) AS n FROM capability_skill_placements p JOIN capability_registry r ON r.id=p.capability_id WHERE r.source_scope='bot-method'")[0].n;
  assert(Object.values(counts).every(n=>n===0),'fresh install created business state or account settings: '+JSON.stringify(counts));
  const templateRows=sql('SELECT t.id,t.current_revision_id,r.revision_no,r.digest,t.origin_json FROM bot_templates t JOIN bot_template_revisions r ON r.id=t.current_revision_id ORDER BY t.id'),teamRows=sql('SELECT t.id,t.current_revision_id,r.revision_no,r.digest,t.origin_json FROM bot_team_templates t JOIN bot_team_template_revisions r ON r.id=t.current_revision_id ORDER BY t.id'),registryRows=sql("SELECT id,name,kind,source_scope,source_path,version,validity,managed,enabled,auto_approve,present FROM capability_registry WHERE source_scope='bot-method' ORDER BY id");
  assert.equal(templateRows.length,6);assert.equal(teamRows.length,1);assert.equal(registryRows.length,27);assert.equal(sql('SELECT count(*) n FROM bot_template_revisions')[0].n,6);assert.equal(sql('SELECT count(*) n FROM bot_team_template_revisions')[0].n,1);
  for(const row of templateRows){const t=all.find(t=>t.id===row.id);assert(t);assert.equal(t.revision.id,row.current_revision_id);assert.equal(t.revision.number,row.revision_no);assert.equal(t.revision.digest,row.digest);assert.equal(JSON.parse(row.origin_json).kind,'official');}
  assert.equal(teamRows[0].id,teams[0].id);assert.equal(teamRows[0].current_revision_id,teams[0].revision.id);assert.equal(teamRows[0].digest,teams[0].revision.digest);assert.equal(JSON.parse(teamRows[0].origin_json).kind,'official');
  for(const row of registryRows){const m=actualById.get(row.id);assert(m);assert.equal(row.name,m.name);assert.equal(row.source_path,m.sourcePath);assert.equal(row.version,m.botMethod.version);assert.equal(row.kind,'skill');assert.equal(row.managed,1);assert.equal(row.enabled,1);assert.equal(row.auto_approve,0);assert.equal(row.present,1);}
  return {templates:all.map(t=>({id:t.id,revisionId:t.revision.id,number:t.revision.number,digest:t.revision.digest,name:t.revision.config.name})).sort((a,b)=>a.id.localeCompare(b.id)),team:{id:teams[0].id,revisionId:teams[0].revision.id,number:teams[0].revision.number,slots:teams[0].revision.config.slots},sqlite:{templateRows,teamRows,registryRows},methods:methods.map(m=>({id:m.id,name:m.name,digest:m.botMethod.packageDigest,path:m.sourcePath,license:m.botMethod.license,version:m.botMethod.version,sourceCommit:m.botMethod.sourceCommit,files:m.botMethod.files})).sort((a,b)=>a.id.localeCompare(b.id)),counts};
};
async function editorField(label,tag){return await app.evaluate(expression(function(label,tag){const el=[...document.querySelectorAll('.wy-bot-editor label.wy-bot-field')].find(x=>x.querySelector(':scope > span')?.textContent===label)?.querySelector(tag);return el?{value:el.value,disabled:el.matches(':disabled'),options:el.tagName==='SELECT'?[...el.options].map(o=>({text:o.textContent,value:o.value,disabled:o.disabled})):null}:null;},label,tag));}
async function actualChipList(){return await app.evaluate("[...document.querySelectorAll('.wy-bot-chip-list .wy-bot-chip')].map(el=>el.firstChild?.textContent.trim()).sort()");}
async function officialUI(seed,label,deep){
  await goLibrary();const rows=await until(()=>app.evaluate("[...document.querySelectorAll('.wy-bot-library-list .wy-bot-row-link')].map(el=>el.getAttribute('aria-label')).sort()"),v=>Array.isArray(v)&&v.length===6,'six loaded member rows');assert.deepEqual(rows,[...roles.map(r=>r[1])].sort());
  await shot(label+'-official-bots');const uiRoles=[];let management=null,packageDetail=null;
  if(deep){for(const [key,name,driver,model,effort,skillNames] of roles){
    await click(by('.wy-bot-library-list button[aria-label='+JSON.stringify(name)+']'));await wait(by('.wy-bot-detail-head h2',name));await expectText('官方模板 · 只读');
    const basic=await editorField('名称','input');assert.equal(basic.value,name);assert(basic.disabled);await click(by('.wy-bot-editor button[role=tab]','身份与职责'));
    const soul=await until(()=>editorField('SOUL.md · 身份与专业原则','textarea'),v=>v?.disabled,'actual SOUL field'),scope=await editorField('Scope · 职责、边界与交付','textarea');
    assert(soul.disabled&&scope.disabled);assert.equal(soul.value,readFileSync(join(roleRoot,'roles',key,'SOUL.md'),'utf8'));assert.equal(scope.value,readFileSync(join(roleRoot,'roles',key,'Scope.md'),'utf8'));
    await click(by('.wy-bot-editor button[role=tab]','工作规范'));const sop=await until(()=>editorField('SOP.md · 工作步骤与协作规范','textarea'),v=>v?.disabled,'actual SOP field');assert.equal(sop.value,readFileSync(join(roleRoot,'roles',key,'SOP.md'),'utf8')+'\n\n## 共通执行规则（R0.3 冻结原文）\n\n'+readFileSync(join(roleRoot,'common.md'),'utf8'));
    await click(by('.wy-bot-editor button[role=tab]','模型与 Skills'));await expectText('官方目标：'+model+' · '+effort+'（推荐，未绑定）');
    const profile=await editorField('本机 Agent / Profile','select');assert(profile?.disabled);assert.equal(profile.value,'');assert.equal(profile.options[0].text,'尚未选择本机 Profile');
    const skills=await until(actualChipList,v=>JSON.stringify(v)===JSON.stringify([...skillNames].sort()),'exact selected official packages');const options=await until(()=>app.evaluate("[...document.querySelectorAll('.wy-bot-editor .wy-bot-check-grid label')].map(el=>({text:el.firstChild?.nextSibling?.textContent||'',disabled:el.querySelector('input')?.matches(':disabled'),checked:el.querySelector('input')?.checked,description:el.textContent}))"),v=>Array.isArray(v)&&v.filter(o=>o.description.includes('官方完整包')).length===27,'full 27 package choices visible in official editor');
    assert(options.every(v=>v.disabled));assert.equal(options.filter(v=>v.checked).length,skillNames.length);assert.equal(options.filter(v=>v.description.includes('官方完整包')).length,27);
    await shot(label+'-'+key+'-model');uiRoles.push({key,name,driver,model,effort,soulSha:sha(soul.value),scopeSha:sha(scope.value),sopSha:sha(sop.value),skills,profile,options});
  }
  // Existing official member copy is edited only in the unsaved UI form, never saved. Exact installed Skill may be removed/re-added, not automatic native extension loading.
  await click(by('.wy-bot-library-list button[aria-label="研发经理"]'));await wait(by('.wy-bot-detail-head h2','研发经理'));
  await click(button('复制','.wy-bot-detail-head'));await wait(by('.wy-bot-detail-head h2','复制为自定义 Bot'));await click(by('.wy-bot-editor button[role=tab]','模型与 Skills'));
  const gr=seed.methods.find(m=>m.name==='grilling');assert(gr);const initial=await until(actualChipList,v=>v.includes('grilling'),'copy starting selected exact package');assert.equal((await editorField('本机 Agent / Profile','select')).disabled,false);
  await click(accessible('移除 '+gr.id,'.wy-bot-chip-list'));const removed=await until(actualChipList,v=>!v.includes('grilling'),'remove exact selected method in unsaved copy');
  await click(by('.wy-bot-editor .wy-bot-check-grid label','grilling',{prefix:true}));const added=await until(actualChipList,v=>v.includes('grilling'),'add exact registered official method');assert.deepEqual(added,initial);await shot(label+'-unsaved-method-management');await click(button('取消复制','.wy-bot-detail-head'));await wait(by('.wy-bot-detail-head h2','研发经理'));assert.deepEqual(await readOnlySeed(),seed,'unsaved copy made no persistent template/profile/authority changes');
  management={initial,removed,added,originalUnchanged:true};
  }
  await click(by('button[role=tab]','团队模板'));await expectText('AI 软件研发团队');const team=await until(()=>app.evaluate("({rows:[...document.querySelectorAll('.wy-bot-library-list .wy-bot-row-link')].map(el=>el.getAttribute('aria-label')),slots:[...document.querySelectorAll('.wy-bot-select-row')].map(el=>({name:el.querySelector(':scope > span:not(.wy-bot-avatar)')?.textContent,lead:el.querySelector('input')?.checked,disabled:el.querySelector('input')?.matches(':disabled')}))})"),v=>v?.slots?.length===6,'exact six team slots');assert.deepEqual(team.rows,['AI 软件研发团队']);assert.deepEqual(team.slots.map(x=>x.name).sort(),roles.map(v=>v[1]).sort());assert.equal(team.slots.filter(x=>x.lead).length,1);assert.equal(team.slots.find(x=>x.lead).name,'研发经理');assert(team.slots.every(x=>x.disabled));await shot(label+'-official-team');
  await click(by('[data-testid=nav-apps]'));await click(by('button','技能',{prefix:true}));await wait(by('[data-testid=bot-official-methods]'));await expectText('Bot 官方方法（27）');
  const registry=await until(()=>app.evaluate("[...document.querySelectorAll('[data-testid=bot-official-methods] details')].map(el=>({name:el.querySelector('summary b')?.textContent,summary:el.querySelector('summary')?.textContent}))"),v=>v.length===27,'actual 27 registered methods');assert.deepEqual(registry.map(x=>x.name).sort(),expectedPackages.map(p=>p.key).sort());assert(registry.every(x=>x.summary.includes('包已核验')));
  if(deep){await click(by('[data-testid=bot-official-methods] details summary','grilling',{prefix:true}));const detail=await app.evaluate("[...document.querySelectorAll('[data-testid=bot-official-methods] details')].find(el=>el.querySelector('summary b')?.textContent==='grilling')?.innerText");const expected=expectedPackages.find(p=>p.key==='grilling');assert(detail.includes(expected.license)&&detail.includes(expected.packageDigest)&&detail.includes(expected.sourceCommit));for(const [key,value] of Object.entries(expected.files))assert(detail.includes(key)&&detail.includes(value));packageDetail={detail,expected};await shot(label+'-method-detail');}
  await shot(label+'-official-methods');return {rows,uiRoles,management,packageDetail,team,registry};
}
const seedData=join(out,'seed-data'),seedHome=join(out,'seed-home');
try{
  assert(!existsSync(seedData)&&!existsSync(seedHome));await boot('fresh official seed',seedData,seedHome);
  let seed;const good=await record('M18-B066','fresh installed package, exact SQLite/registry/source/hash/licensing, six read-only actual role UI body/model/selected Skills, unsaved manage and official team',async()=>{
    seed=await readOnlySeed();const ui=await officialUI(seed,'fresh',true);assert.deepEqual(await readOnlySeed(),seed);writeFileSync(join(out,'seed-original.json'),JSON.stringify({seed,ui},null,2)+'\n',{mode:0o600});return {seed,ui};
  });
  await quit('fresh seed normal exit');
  if(seed){
    for(const n of [1,2]){await boot('normal restart '+n,seedData,seedHome);await record('M18-B066','normal restart '+n+' preserves exact original IDs/versions/no duplicates/all package SHA, real directory UI',async()=>{const state=await readOnlySeed();assert.deepEqual(state,seed);const ui=await officialUI(state,'restart-'+n,false);return {sameSeed:true,sqlite:state.sqlite,team:state.team,methods:state.methods.map(m=>({id:m.id,digest:m.digest})),ui};});await quit('normal restart '+n+' exit');}
    const damaged=seed.methods.find(v=>v.name==='grilling'),support=realpathSync(join(dirname(damaged.path),'CHECKS.md'));assert(support.startsWith(seedData+'/bot-methods/')&&!lstatSync(support).isSymbolicLink());const original=readFileSync(support);assert.equal(sha(original),expectedPackages.find(p=>p.key==='grilling').files['CHECKS.md']);writeFileSync(join(out,'original-grilling-CHECKS.md'),original,{mode:0o600});chmodSync(support,0o600);writeFileSync(support,'isolated deliberate support byte mismatch\n');
    await boot('negative exact support package corruption',seedData,seedHome);await record('M18-B066','actual whole-package integrity failure remains unavailable and visible, no hidden repair or model/Work',async()=>{
      const registry=await app.invoke('capabilities.managedList'),bad=registry.items.find(x=>x.id===damaged.id);assert.equal(bad?.botMethod?.available,false);assert.equal(bad.status,'invalid');assert.equal(bad.present,false);assert.equal(bad.loaded,'unverified');assert.equal(readFileSync(support,'utf8'),'isolated deliberate support byte mismatch\n');assert.equal(registry.items.filter(x=>x.sourceScope==='bot-method'&&x.present).length,26);assert.equal(registry.items.filter(x=>x.sourceScope==='bot-method').length,27);
      const raw=sql("SELECT id,name,present,validity,managed,enabled,auto_approve FROM capability_registry WHERE source_scope='bot-method' ORDER BY id");assert.equal(raw.length,27);assert.equal(raw.find(r=>r.id===damaged.id).present,0);assert.equal(raw.filter(r=>r.present===1).length,26);assert(raw.every(r=>r.auto_approve===0));
      await click(by('[data-testid=nav-apps]'));await click(by('button','技能',{prefix:true}));await wait(by('[data-testid=bot-official-methods]'));await expectText('包不可用');await click(by('[data-testid=bot-official-methods] details summary','grilling',{prefix:true}));const detail=await app.evaluate("[...document.querySelectorAll('[data-testid=bot-official-methods] details')].find(el=>el.querySelector('summary b')?.textContent==='grilling')?.innerText");assert(detail.includes('包不可用'));await shot('negative-method-failed');
      await goLibrary();await click(by('.wy-bot-library-list button[aria-label="研发经理"]'));await click(by('.wy-bot-editor button[role=tab]','模型与 Skills'));await expectText('部分官方方法的完整包不可用');await shot('negative-selected-method-unavailable');
      const counts={};for(const t of Object.keys(seed.counts)){if(t==='botMethodPlacements')continue;counts[t]=sql('SELECT count(*) n FROM '+t)[0].n;}assert(Object.values(counts).every(n=>n===0));const all=await app.invoke('botConfig.templates',{includeArchived:true});assert.deepEqual(all.map(x=>x.id).sort(),seed.templates.map(x=>x.id).sort());assert.equal(sql('SELECT count(*) n FROM bot_template_revisions')[0].n,6);assert.equal(sql('SELECT count(*) n FROM bot_team_template_revisions')[0].n,1);
      return {badId:bad.id,oldSupportHash:sha(original),actualSupportHash:sha(readFileSync(support)),reason:bad.botMethod.reason,detail,raw,counts,unchangedIds:all.map(x=>x.id)};
    });await quit('negative seed normal exit');
  }else{result.skippedDependent='fresh seed failed; no dependent restart or deliberate mutation';}
}catch(error){result.fatal=String(error);result.stack=error.stack;if(error.electronStartupLogs)writeFileSync(join(out,'startup-error.log'),error.electronStartupLogs,{mode:0o600});if(error.electronStartupProcess)result.startupProcess=error.electronStartupProcess;if(app)try{await shot('fatal');}catch{};if(app)try{await quit('fatal cleanup');}catch(e){result.cleanupError=String(e);}}
finally{result.finishedAt=new Date().toISOString();save();console.log(JSON.stringify({out,steps:result.steps.map(s=>({id:s.id,label:s.label,state:s.state,message:s.message})),fatal:result.fatal,launches:result.launches.length,exits:result.exits},null,2));if(result.fatal||result.steps.some(s=>s.state!=='observed-pass'))process.exitCode=1;}
