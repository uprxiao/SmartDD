import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),pack=join(root,'DEV06-package-source'),
  executable=join(root,'DEV30a-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(root,'DEV30a-release/mac-arm64/WillYou.app/Contents/Resources/app.asar');
const out=join(root,process.argv[2]||'DEV30a-final-fresh');
assert(root.startsWith('/private/tmp/willyou-bot-development.')&&!existsSync(out)&&existsSync(asar)&&existsSync(executable));
mkdirSync(out,{mode:0o700});
const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex'),result={schema:1,kind:'actual packaged UI, isolated local fixture, no native model/provider calls',startedAt:new Date().toISOString(),executable,asarSHA256:sha(readFileSync(asar)),steps:[],launches:[],exits:[]};
assert.equal(result.asarSHA256,"76593bdf060f3fefce0f4a8cc72619eb2d2c6e8899aaf40118859786057cfcf3");
let app,instance=0,userData;
const save=()=>writeFileSync(join(out,'result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});
function expression(fn,...args){const source='('+fn.toString()+')('+args.map(a=>JSON.stringify(a)).join(',')+')';new Function('return '+source);return source;}
function locate(spec){
  const text=el=>(el.textContent||'').trim();
  let els=Array.from(document.querySelectorAll(spec.selector));
  if(spec.text!==undefined)els=els.filter(el=>spec.prefix?text(el).startsWith(spec.text):text(el)===spec.text);
  if(spec.label!==undefined)els=els.filter(el=>(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===spec.label);
  els=els.filter(el=>el.getClientRects().length&&el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0);
  const el=els[spec.index??0];if(!el)return {found:false,count:els.length};
  const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
  const hit=document.elementFromPoint(x,y);
  if(x>=0&&x<innerWidth&&y>=0&&y<innerHeight&&hit&&(el===hit||el.contains(hit))){
    const style=getComputedStyle(el);let visible=style.visibility==='visible'&&Number(style.opacity)>0;
    for(let p=el.parentElement;visible&&p;p=p.parentElement)if(Number(getComputedStyle(p).opacity)===0)visible=false;
    return {found:true,clickable:visible&&!el.disabled,x,y,hover:!visible,count:els.length,text:text(el),value:el.value,checked:el.checked,tag:el.tagName};
  }
  let scroll=el.parentElement;
  while(scroll){const s=getComputedStyle(scroll);if(/auto|scroll/.test(s.overflowY)&&scroll.scrollHeight>scroll.clientHeight+1)break;scroll=scroll.parentElement;}
  scroll=scroll||document.scrollingElement;
  if(!scroll)return {found:true,clickable:false,reason:'visibility'};
  const b=scroll.getBoundingClientRect(),left=Math.max(0,b.left),right=Math.min(innerWidth,b.right),top=Math.max(0,b.top),bottom=Math.min(innerHeight,b.bottom);
  const sx=(left+right)/2,sy=(top+bottom)/2;
  return {found:true,clickable:false,scroll:{x:sx,y:sy,delta:y<top?-Math.max(150,Math.min(600,top-y+80)):y>bottom?Math.max(150,Math.min(600,y-bottom+80)):0},count:els.length,text:text(el),reason:'occluded or offscreen'};
}
const by=(selector,text,extra={})=>({selector,...(text===undefined?{}:{text}),...extra});
const button=(text,scope='')=>by(scope+' button',text);
const field=(label,tag='input',scope='')=>({selector:scope+' label '+tag,label});
const has=spec=>app.evaluate(expression(locate,spec)).then(x=>x.found);
function assertOwned(){
 const expected=result.launches.at(-1);assert(expected?.info.pid===app.processId&&expected.info.data===userData);
 assert.equal(execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),expected.os);
}

async function click(spec){
  const end=Date.now()+12_000;let last;
  while(Date.now()<end){
    last=await app.evaluate(expression(locate,spec));
    if(last.clickable){
      assertOwned();
      assert.equal(await app.evaluate('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))'),true);
      await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});
      await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:last.x,y:last.y});
      await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:last.x,y:last.y});return last;
    }
    if(last.hover){assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});}
    if(last.scroll?.delta){assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:last.scroll.x,y:last.scroll.y,deltaX:0,deltaY:last.scroll.delta});}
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
  app=await openElectron({userData,executable,cwd:pack,inspectMain:true,env:{HOME:home,SMARTDD_CLI_HOME:home,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',SMARTDD_USER_DATA:userData,XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data'),XDG_CACHE_HOME:join(home,'cache'),CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,DISABLE_AUTOUPDATER:'1',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1'}});
  const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()}))}})()",{label:'private-app-identity',synchronous:true});
  assert.equal(info.pid,app.processId);assert.equal(realpathSync(info.exec),realpathSync(executable));assert.equal(info.data,data);assert.equal(info.packaged,true);
  result.launches.push({label,info,os:execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),observedViewport:await app.evaluate('({width:innerWidth,height:innerHeight})')});save();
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
  const counts=Object.fromEntries(['projects','tasks','agent_tasks','capability_runs','bot_teams','bot_instances','bot_works','bot_work_runs','bot_memories','ai_profiles','ai_run_configs','ai_providers','app_secrets'].map(t=>[t,sql('SELECT count(*) AS n FROM '+t)[0].n]));
  assert(Object.values(counts).every(n=>n===0),'fresh install created business state or account settings: '+JSON.stringify(counts));
  return {templates:all.map(t=>({id:t.id,revisionId:t.revision.id,number:t.revision.number,digest:t.revision.digest,name:t.revision.config.name})).sort((a,b)=>a.id.localeCompare(b.id)),team:{id:teams[0].id,revisionId:teams[0].revision.id,number:teams[0].revision.number,slots:teams[0].revision.config.slots},methods:methods.map(m=>({id:m.id,name:m.name,digest:m.botMethod.packageDigest,path:m.sourcePath})).sort((a,b)=>a.id.localeCompare(b.id)),counts};
};

const seedData=join(out,'seed-data'),seedHome=join(out,'seed-home');
try{
  assert(!existsSync(seedData));
  await boot('DEV30a fresh physical App',seedData,seedHome);
  let seed;
  const good=await record('M18-B066/M18-B070','new installed App exactly registers frozen six roles, one team and 27 full packages; actual UI and no business state',async()=>{
    seed=await readOnlySeed();await click(by('[data-testid=nav-bots]'));await wait(by('[data-testid=bot-library]'));
    for(const role of roles)assert(await has(by('.wy-bot-library-list button[aria-label='+JSON.stringify(role[1])+']')));
    await shot('official-bots');await click(by('button[role=tab]','团队模板'));await expectText('AI 软件研发团队');await shot('official-team');
    await click(by('[data-testid=nav-apps]'));await click(by('button','技能',{prefix:true}));await wait(by('[data-testid=bot-official-methods]'));await expectText('Bot 官方方法（27）');await shot('official-methods');
    return seed;
  });
  await quit('DEV30a fresh normal exit');
  if(good){
    await boot('DEV30a exact own root restart',seedData,seedHome);
    await record('M18-B066','normal restart preserves original IDs, versions, full packages and empty work state',async()=>{const v=await readOnlySeed();assert.deepEqual(v,seed);return {templates:v.templates.map(x=>x.id),team:v.team.id,methods:v.methods.length};});
    await quit('DEV30a normal restart exit');
    const target=seed.methods.find(m=>m.name==='grilling'),checks=join(dirname(target.path),'CHECKS.md');
    assert(realpathSync(checks).startsWith(seedData+'/bot-methods/'));
    const original=readFileSync(checks),before=sha(original),mode=lstatSync(checks).mode&0o777;
    assert.equal(before,expectedPackages.find(p=>p.key==='grilling').files['CHECKS.md']);assert.equal(mode,0o400);
    assert(!app&&!existsSync(join(seedData,'smartdd.db-wal')));
    chmodSync(checks,0o600);writeFileSync(checks,'DEV30a harmless intentional damaged method fixture\n');
    const damaged=sha(readFileSync(checks));
    await boot('DEV30a same App with one intentionally damaged own immutable method',seedData,seedHome);
    await record('M18-B066','actual same-generation damage is marked unavailable, no overwrite or version advance',async()=>{
      const all=await app.invoke('botConfig.templates',{includeArchived:true}),teams=await app.invoke('botTeams.templates',{includeArchived:true});
      assert.deepEqual(all.map(t=>({id:t.id,revisionId:t.revision.id,number:t.revision.number,digest:t.revision.digest,name:t.revision.config.name})).sort((a,b)=>a.id.localeCompare(b.id)),seed.templates);
      assert.equal(teams[0].revision.id,seed.team.revisionId);
      const registry=await app.invoke('capabilities.managedList'),methods=registry.items.filter(x=>x.sourceScope==='bot-method');assert.equal(methods.length,27);
      const broken=methods.find(m=>m.id===target.id);assert.equal(broken.present,false);assert.equal(broken.status,'invalid');assert.equal(broken.botMethod.available,false);
      assert.equal(methods.filter(m=>m.present).length,26);assert.equal(sha(readFileSync(checks)),damaged);
      const affected=all.filter(t=>t.revision.config.skills.some(s=>s.kind==='catalog'&&s.capabilityId===target.id));
      assert(affected.length>0&&affected.every(t=>t.referenceIssues.some(i=>i.kind==='skill-unavailable'&&i.capabilityId===target.id)));
      await click(by('[data-testid=nav-apps]'));await click(by('button','技能',{prefix:true}));await wait(by('[data-testid=bot-official-methods]'));await expectText('Bot 官方方法（27）');await shot('method-damage');
      const counts=Object.fromEntries(Object.keys(seed.counts).map(t=>[t,sql('SELECT count(*) AS n FROM '+t)[0].n]));assert.deepEqual(counts,seed.counts);
      return {id:target.id,originalHash:before,damagedHash:damaged,availability:broken.botMethod,affected:affected.map(t=>t.id),counts};
    });
    await quit('DEV30a faulted generation normal exit');
    assert(!app&&!existsSync(join(seedData,'smartdd.db-wal')));
    assert.equal(sha(readFileSync(checks)),damaged);writeFileSync(checks,original);chmodSync(checks,mode);assert.equal(sha(readFileSync(checks)),before);
    await boot('DEV30a exact original repaired bytes, third restart',seedData,seedHome);
    await record('M18-B066','re-registration brings original exact method back, all original seed IDs, revisions and hashes preserved',async()=>{const v=await readOnlySeed();assert.deepEqual(v,seed);return {method:target.id,restoredHash:before,templates:v.templates,team:v.team,counts:v.counts};});
    await quit('DEV30a restored generation normal exit');
  }
}catch(error){result.fatal=String(error);result.stack=error.stack;if(error.electronStartupLogs)writeFileSync(join(out,'startup-error.log'),error.electronStartupLogs,{mode:0o600});if(app)try{await shot('fatal');}catch{};if(app)try{await quit('fatal cleanup');}catch{};}
result.finishedAt=new Date().toISOString();save();
if(result.fatal||result.steps.length!==4||result.steps.some(x=>x.state!=='observed-pass')||result.exits.some(x=>x.exit?.code!==0||x.exit?.signal!==null||(x.rendererErrors??[]).length))process.exitCode=1;
console.log(JSON.stringify({steps:result.steps.map(x=>({id:x.id,label:x.label,state:x.state})),launches:result.launches.length,exits:result.exits,fatal:result.fatal},null,2));
