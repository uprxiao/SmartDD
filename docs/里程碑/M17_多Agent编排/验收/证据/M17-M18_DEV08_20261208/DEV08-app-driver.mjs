import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),pack=join(root,'DEV06-package-source'),
  executable=join(root,'DEV08-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(root,'DEV08-release/mac-arm64/WillYou.app/Contents/Resources/app.asar');
const out=join(root,process.argv[2]||'DEV08-app-1');
assert(root.startsWith('/private/tmp/willyou-bot-development.')&&!existsSync(out)&&existsSync(asar)&&existsSync(executable));
mkdirSync(out,{mode:0o700});
const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex'),result={schema:1,kind:'actual packaged UI, isolated local fixture, no native model/provider calls',startedAt:new Date().toISOString(),executable,asarSHA256:sha(readFileSync(asar)),steps:[],launches:[],exits:[]};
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
async function click(spec){
  const end=Date.now()+12_000;let last;
  while(Date.now()<end){
    last=await app.evaluate(expression(locate,spec));
    if(last.clickable){
      assert.equal(await app.evaluate('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))'),true);
      await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});
      await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:last.x,y:last.y});
      await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:last.x,y:last.y});return last;
    }
    if(last.hover)await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});
    if(last.scroll?.delta)await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:last.scroll.x,y:last.scroll.y,deltaX:0,deltaY:last.scroll.delta});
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
  app=await openElectron({userData,executable,cwd:pack,inspectMain:true,env:{HOME:home,SMARTDD_CLI_HOME:home,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',SMARTDD_USER_DATA:userData}});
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
  const counts=Object.fromEntries(['projects','tasks','agent_tasks','capability_runs','bot_teams','bot_instances','bot_works','bot_work_runs','bot_memories','ai_profiles','ai_run_configs','ai_providers','app_secrets','bot_group_messages'].map(t=>[t,sql('SELECT count(*) AS n FROM '+t)[0].n]));
  assert(Object.values(counts).every(n=>n===0),'fresh install created business state or account settings: '+JSON.stringify(counts));
  return {templates:all.map(t=>({id:t.id,revisionId:t.revision.id,number:t.revision.number,digest:t.revision.digest,name:t.revision.config.name})).sort((a,b)=>a.id.localeCompare(b.id)),team:{id:teams[0].id,revisionId:teams[0].revision.id,number:teams[0].revision.number,slots:teams[0].revision.config.slots},methods:methods.map(m=>({id:m.id,name:m.name,digest:m.botMethod.packageDigest,path:m.sourcePath})).sort((a,b)=>a.id.localeCompare(b.id)),counts};
};
const seedData=join(out,'seed-data'),seedHome=join(out,'seed-home'),configData=join(out,'config-data'),configHome=join(out,'config-home');
try{
  if(process.argv[3]!=='config-only'){
    assert(!existsSync(seedData));
    await boot('fresh official seed',seedData,seedHome);
    let seed;
    const good=await record('M18-B066/M18-B070','new installed App exactly registers frozen six roles, one team and 27 full packages; original source + no business state, actual UI',async()=>{
      seed=await readOnlySeed();await click(by('[data-testid=nav-bots]'));await wait(by('[data-testid=bot-library]'));
      for(const role of roles)assert(await has(by('.wy-bot-library-list button[aria-label='+JSON.stringify(role[1])+']')));
      await shot('official-bots');await click(by('button[role=tab]','团队模板'));await expectText('AI 软件研发团队');await shot('official-team');
      await click(by('[data-testid=nav-apps]'));await click(by('button','技能',{prefix:true}));await wait(by('[data-testid=bot-official-methods]'));await expectText('Bot 官方方法（27）');await shot('official-methods');return seed;
    });
    await quit('official seed initial normal exit');
    if(good){
      for(const n of [1,2]){
        await boot('official seed clean restart '+n,seedData,seedHome);
        await record('M18-B066','normal restart '+n+' preserves original IDs, versions, full packages and empty work state',async()=>{const v=await readOnlySeed();assert.deepEqual(v,seed);return {templates:v.templates.map(x=>x.id),team:v.team.id,methods:v.methods.length};});
        await quit('official restart '+n+' normal exit');
      }
      const damaged=seed.methods.find(v=>v.name==='grilling'),support=join(dirname(damaged.path),'CHECKS.md');
      assert(support.startsWith(seedData+'/bot-methods/'));const original=sha(readFileSync(support));
      chmodSync(support,0o600);writeFileSync(support,'isolated deliberate support byte mismatch\n');
      await boot('corrupt one official method',seedData,seedHome);
      await record('M18-B066','actual whole-package failure is shown, original tampered bytes retained, no model/Work',async()=>{
        const registry=await app.invoke('capabilities.managedList'),bad=registry.items.find(x=>x.id===damaged.id);
        assert.equal(bad?.botMethod?.available,false);assert.equal(bad.status,'invalid');assert.equal(bad.present,false);assert.equal(bad.loaded,'unverified');
        assert.equal(readFileSync(support,'utf8'),'isolated deliberate support byte mismatch\n');assert.equal(registry.items.filter(x=>x.sourceScope==='bot-method'&&x.present).length,26);
        await click(by('[data-testid=nav-apps]'));await click(by('button','技能',{prefix:true}));await wait(by('[data-testid=bot-official-methods]'));await expectText('包不可用');await shot('method-failed');
        assert.equal(sql('SELECT count(*) n FROM bot_work_runs')[0].n,0);assert.equal(sql('SELECT count(*) n FROM agent_tasks')[0].n,0);
        return {id:bad.id,oldSupportHash:original,actualSupportHash:sha(readFileSync(support)),reason:bad.botMethod.reason,templateIds:(await app.invoke('botConfig.templates')).map(x=>x.id)};
      });
      await quit('negative seed normal exit');
    }
  }
  await boot('independent configuration and Work UI',configData,configHome);
  const workDir=join(out,'fixture-project');mkdirSync(workDir,{mode:0o700});writeFileSync(join(workDir,'README.md'),'# Pure test project\n');
  // Precondition only: project creation itself is not a tested Bot interaction.
  const project=await app.invoke('projects.create',{name:'M18 独立验收项目',description:'isolated test only',aliases:[],rulesPath:null},[{label:'fixture',path:workDir}]);
  await app.cdp('Page.reload');await app.waitFor('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))',15000,{navigation:true});
  await record('M18-B003 (copy portion only)','actual UI copies an immutable official template, saves independent revision, not the AI-draft path',async()=>{
    await click(by('[data-testid=nav-bots]'));await wait(by('[data-testid=bot-library]'));
    await click(by('button[aria-label="研发经理"]'));await click(button('复制'));
    await click(button('AI 辅助草稿'));await expectText('当前没有已接入可用供应商 Profile');const unavailable=await app.evaluate(expression(locate,button('生成可核对草稿')));assert.equal(unavailable.clickable,false);
    assert.equal(sql('SELECT count(*) n FROM bot_templates')[0].n,6);await shot('ai-draft-missing-profile');await click(button('取消草稿'));
    await input(field('名称','input','.wy-bot-detail'),'验收经理独立副本');
    await click(button('创建副本'));await expectText('验收经理独立副本');await shot('copied-template');
    const all=await app.invoke('botConfig.templates',{includeArchived:true}),copy=all.find(t=>t.revision.config.name==='验收经理独立副本'),original=all.find(t=>t.revision.config.name==='研发经理');
    assert(copy&&original&&copy.id!==original.id&&copy.origin.kind==='copied'&&copy.origin.sourceTemplateId===original.id);assert.equal(copy.revision.number,1);return {copyId:copy.id,originalId:original.id,originalVersion:original.revision.number};
  });
  let team;
  const made=await record('M18-B009/B067 (selected slots and persistence portion)','actual project team creation through UI with explicit subset, single stable team/group/lead',async()=>{
    await click(by('[data-testid=nav-home]'));
    await wait(by('[data-testid=sidebar-project]'));
    await click(by('[data-testid=sidebar-project-more]'));await click(by('[data-testid=sidebar-project-bots]'));
    await expectText('创建项目数字员工团队');
    for(const role of roles.slice(2)){const spec=by('input[aria-label='+JSON.stringify('选择 '+role[1])+']');await click(spec);assert.equal((await app.evaluate(expression(locate,spec))).checked,false);}
    await input(field('项目团队名称','input'),'M18 真实群验证');await click(button('创建项目团队'));await wait(by('[data-testid=project-bots]'));await shot('project-team');
    const teams=await app.invoke('botTeams.list',{projectId:project.id,includeArchived:true});assert.equal(teams.length,1);team=teams[0];
    assert.equal(team.members.length,2);assert(team.members.some(m=>m.id===team.leadInstanceId&&m.revision.config.name==='研发经理'));assert.equal(team.name,'M18 真实群验证');
    await click(button('工作规则')); // tab uses button role, same actual text
    await expectText('普通 Bug');await shot('project-rules');
    return {id:team.id,groupId:team.groupId,lead:team.leadInstanceId,members:team.members.map(m=>({id:m.id,name:m.revision.config.name,source:m.sourceVersion})),ruleRevision:team.ruleRevision.id};
  });
  let groupWorkIds=[];
  if(made&&team){
    await record('M18-B020/M17-A002','actual group ordinary question, two explicit goals and focus; exact original messages, no shadow execution or repeated input',async()=>{
      await click(button('打开团队群'));await wait(by('[data-testid=bot-group-messages]'));
      const scope={projectId:project.id,teamId:team.id,groupId:team.groupId},msg=by('textarea[aria-label="给团队发消息"]'),send=accessible('发送给团队');
      const getWorks=()=>app.invoke('botWorks.list',{projectId:project.id,teamId:team.id});
      const getMsgs=()=>app.invoke('botGroup.list',scope);
      await click(button('普通问答'));const q='请说明本项目的帮助入口，这不是新的工作。';
      await input(msg,q);await click(send);await expectText(q);
      const qRows=await until(getMsgs,v=>v.items.some(m=>m.text===q),'ordinary original');
      assert.equal(qRows.items.length,1);assert.equal(qRows.items[0].recipient.id,team.leadInstanceId);assert.equal(qRows.items[0].workId,null);assert.equal(qRows.items[0].reply,null);
      assert.equal(qRows.items[0].state,'blocked');assert.equal((await getWorks()).length,0);assert.equal(sql('SELECT count(*) n FROM agent_tasks')[0].n,0);
      await shot('ordinary-question-preserved');
      const titles=['W1-单次输入独立文档核对','W2-单次输入独立说明核对'];
      for(const title of titles){
        await click(button('发起独立工作'));await input(msg,title);await click(send);
        await wait(by('h2',title));assert.equal(await has(by('[data-testid=bot-work-draft]')),false);
        const w=await until(getWorks,v=>v.some(m=>m.requirement.title===title),'original work');
        const work=w.find(v=>v.requirement.title===title);assert.equal(work.requirement.markdown,title);assert.equal(work.requirement.acceptanceCriteria.length,0);assert.equal(work.confirmation,null);assert.equal(work.run,null);groupWorkIds.push(work.id);
        assert.equal((await app.evaluate(expression(locate,button('确认此需求版本')))).clickable,false);
      }
      assert.notEqual(groupWorkIds[0],groupWorkIds[1]);await click(by('.wy-bot-work-list button',titles[0],{prefix:true}));await wait(by('h2',titles[0]));
      await click(button('回复当前工作'));await input(msg,'只补充 W1 的参考信息。');await click(send);await expectText('只补充 W1 的参考信息。');
      const all=await until(getMsgs,v=>v.items.length===4,'four original messages');
      assert.equal(all.items.find(m=>m.kind==='reply').workId,groupWorkIds[0]);assert.equal(all.items.filter(m=>m.kind==='goal').length,2);
      await click(button('全部消息'));await expectText(q);await expectText(titles[0]);await expectText(titles[1]);await shot('all-group-messages');
      assert.equal(await has(by('h2',titles[0])),false);assert.equal((await getWorks()).length,2);
      assert.equal(sql('SELECT count(*) n FROM bot_group_messages')[0].n,4);assert.equal(sql('SELECT count(*) n FROM bot_work_runs')[0].n,0);assert.equal(sql('SELECT count(*) n FROM agent_tasks')[0].n,0);assert.equal(sql('SELECT count(*) n FROM capability_runs')[0].n,0);
      return {workIds:groupWorkIds,groupId:team.groupId,groupMessages:all.items.map(m=>({id:m.id,kind:m.kind,workId:m.workId,state:m.state,recipient:m.recipient.id,taskId:m.taskId,reply:m.reply})),boundary:'actual group original and draft UI; native leader/response not proven'};
    });
    if(groupWorkIds.length===2)await record('M18-B021/B022/B023/B027','actual direct draft can be clarified and confirmed, but real native preflight blocks without new Task/Run',async()=>{
      await click(by('.wy-bot-work-list button','W1-单次输入独立文档核对',{prefix:true}));await wait(by('h2','W1-单次输入独立文档核对'));
      await click(button('修改需求'));await wait(by('[data-testid=bot-work-draft]'));
      await click(button('添加验收条件'));await input(by('input[aria-label="验收条件 1"]'),'打开当前原件并核对实际摘要');
      await click(button('保存需求草稿'));await wait(by('[data-testid=bot-requirement-card]'));await expectText('打开当前原件并核对实际摘要');
      await click(button('确认此需求版本'));await expectText('需求已确认');
      await click(button('由负责人准备计划'));await expectText('实际原生自动压缩保续/ACL/角色及方法证明尚未安装');
      for(const label of ['任务','成员','成果','计划']){await click(by('button[role=tab]',label));await shot('direct-work-tab-'+label);}
      const works=await app.invoke('botWorks.list',{projectId:project.id,teamId:team.id}),one=works.find(w=>w.id===groupWorkIds[0]),two=works.find(w=>w.id===groupWorkIds[1]);
      assert.equal(one.state,'confirmed');assert.equal(one.requirement.number,2);assert.equal(one.run,null);assert.equal(two.state,'draft');assert.equal(two.requirement.number,1);assert.equal(sql('SELECT count(*) n FROM bot_work_runs')[0].n,0);assert.equal(sql('SELECT count(*) n FROM agent_tasks')[0].n,0);
      return {one:{id:one.id,revision:one.requirement.id,confirmation:one.confirmation.id},two:{id:two.id,revision:two.requirement.id,confirmation:null}};
    });
  }
  await quit('configuration UI normal exit');
  if(made&&team){
    await boot('configuration and group persistence',configData,configHome);
    await record('M18-B020/B030 (restart and group projection portion)','actual exact group messages and two different Work identities after normal restart',async()=>{
      const current=await app.invoke('botTeams.team',{projectId:project.id,teamId:team.id});assert.equal(current.groupId,team.groupId);assert.equal(current.members.length,2);
      const works=await app.invoke('botWorks.list',{projectId:project.id,teamId:team.id}),msgs=await app.invoke('botGroup.list',{projectId:project.id,teamId:team.id,groupId:team.groupId});
      assert.deepEqual(works.map(w=>w.id).sort(),groupWorkIds.slice().sort());assert.equal(msgs.items.length,4);
      const group=by('[data-testid=sidebar-bot-group]');await wait(group);await click(group);await wait(by('[data-testid=bot-group-messages]'));await click(button('全部消息'));
      await expectText('请说明本项目的帮助入口，这不是新的工作。');await shot('actual-group-after-restart');
      assert.equal(sql('SELECT count(*) n FROM agent_tasks')[0].n,0);assert.equal(sql('SELECT count(*) n FROM bot_work_runs')[0].n,0);
      return {teamId:current.id,groupId:current.groupId,works:works.map(w=>({id:w.id,state:w.state,revision:w.requirement.id})),messages:msgs.items.map(m=>({id:m.id,workId:m.workId,state:m.state}))};
    });
    await quit('configuration persistence normal exit');
  }
}catch(error){result.fatal=String(error);result.stack=error.stack;if(error.electronStartupLogs)writeFileSync(join(out,'startup-error.log'),error.electronStartupLogs,{mode:0o600});if(app)try{await shot('fatal');}catch{};if(app)try{await quit('fatal cleanup');}catch{};}
finally{result.finishedAt=new Date().toISOString();save();console.log(JSON.stringify({output:out,steps:result.steps.map(s=>({id:s.id,label:s.label,state:s.state,message:s.message})),fatal:result.fatal,launches:result.launches.length,exits:result.exits},null,2));}
if(result.fatal||result.steps.some(s=>s.state!=='observed-pass'))process.exitCode=1;
