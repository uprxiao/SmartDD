import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './geometry.mjs';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.match(root,/^\/private\/tmp\/willyou-a070-ui-methods\.[A-Za-z0-9]{8}$/);
const repo='/Users/hx/hx/hxWork/SmartDD';
const verificationPath='/private/tmp/willyou-a071-diagnostic.MFn52wP1/package-verification.json';
const receipt=JSON.parse(readFileSync(verificationPath));
const executable=realpathSync(join(receipt.appPath,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(receipt.appPath,'Contents/Resources/app.asar'));
const helper=realpathSync(join(receipt.appPath,'Contents/Resources/native/willyou-process-identity'));
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
assert.equal(receipt.asarSha256,'096ec859e0306267f36f440894b476cb37aaeee1ac72f24a335724b6ad833184');
assert.equal(hash(asar),receipt.asarSha256);assert.equal(hash(executable),'97088b1d51b69b144ae6914eaa807436db4e4e0dd24860ff58bbcf2e8053705f');
for(const [key,digest] of Object.entries(receipt.native))assert.equal(hash(join(receipt.appPath,'Contents/Resources',key)),digest);
for(const key of ['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'])assert.equal(receipt.smoke[key],'passed');
assert.equal(hash(helper),receipt.native['native/willyou-process-identity']);
const mode=process.argv[2], attempt=process.argv[3];
assert(['--preflight','--execute'].includes(mode));
assert.match(attempt,/^(bootstrap|configure|reopen)(?:-[1-9][0-9]*)?$/);
const home=join(root,'home'), cli=join(root,'cli'), data=join(root,'userData'), tmp=join(root,'tmp');
for(const d of [home,cli,data,tmp])assert.equal(realpathSync(d),d);
const guardLabels=['verify-owned-a070-ui-methods','quit-owned-a070-ui-methods'];
assert(guardLabels.every(x=>/^[a-z0-9-]{1,64}$/.test(x)));
if(mode==='--preflight'){
 console.log(JSON.stringify({case:'M17-A070',asarSha256:hash(asar),executable,root,mode,started:false,guardLabels}));
 process.exit(0);
}
assert.equal(process.env.HOME,home);assert.equal(process.env.TMPDIR,tmp);
assert.equal(process.env.WY_A070_RUN,'isolated-only');
assert(Object.keys(process.env).every(k=>['PATH','HOME','TMPDIR','TZ','LANG','LC_ALL','__CF_USER_TEXT_ENCODING','WY_A070_RUN'].includes(k)));
const output=join(root,'evidence',attempt);
assert(!existsSync(output));mkdirSync(output,{mode:0o700});
const {openElectron,pause}=await import(pathToFileURL(join(repo,'scripts/lib/electron-harness.mjs')).href);
const url=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const db=join(data,'smartdd.db');
const env={
 HOME:home,CFFIXED_USER_HOME:home,USERPROFILE:cli,SMARTDD_CLI_HOME:cli,SMARTDD_USER_DATA:data,TMPDIR:tmp,
 XDG_CONFIG_HOME:join(cli,'config'),XDG_DATA_HOME:join(cli,'data'),XDG_CACHE_HOME:join(cli,'cache'),
 CODEX_HOME:join(cli,'.codex'),CLAUDE_CONFIG_DIR:join(cli,'.claude'),ZDOTDIR:cli,DISABLE_AUTOUPDATER:'1',
 GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',
 HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1',
};
const original=hash(join(root,'project','sample.ts'));
const result={case:'M17-A070',attempt,root,fixtureSourceSha256:original,pinnedMethodsSha256:hash(join(root,'evidence/pinned-methods.json')),packageVerificationSha256:hash(verificationPath),
 packageSha256:hash(asar),startedAt:new Date().toISOString(),inputs:[],steps:[],shots:[]};
const save=()=>writeFileSync(join(output,'result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});
const step=(name,facts)=>{result.steps.push({name,facts});save();console.log(JSON.stringify({step:name,facts}));};
const who=pid=>JSON.parse(execFileSync(helper,[String(pid)],{encoding:'utf8',timeout:4000}));
const identity=p=>{const s=statSync(p);return {device:s.dev,inode:s.ino};};
let app,owner,target,disk;
async function guard(){
 assert(app&&owner&&target&&disk);
 assert.equal(app.processId,owner.pid);
 assert.deepEqual(who(owner.pid),owner);
 assert.deepEqual(identity(db),disk);
 const q=(await app.cdp('Target.getTargetInfo')).targetInfo;
 assert.equal(q.targetId,target.targetId);assert.equal(q.type,'page');assert.equal(q.url,url);
}
async function obs(fn,...args){await guard();return app.evaluate(expression(fn,...args));}
async function input(method,params){await guard();return app.cdp('Input.'+method,params);}
async function until(read,accept,label,ms=9000){
 let now;const deadline=Date.now()+ms;
 while(Date.now()<deadline){now=await read();if(accept(now))return now;await pause(90);}
 throw Error(label+' timed out: '+JSON.stringify(now)?.slice(0,1300));
}
async function click(spec){
 const geom=await until(async()=>{
  const q=await obs(locate,spec);
  if(q.hover)await input('dispatchMouseEvent',{type:'mouseMoved',x:q.x,y:q.y});
  if(!q.clickable&&q.scroll)await input('dispatchMouseEvent',{type:'mouseWheel',x:q.scroll.x,y:q.scroll.y,deltaX:0,deltaY:q.scroll.delta});
  return q;
 },q=>q.clickable,'Live selector '+JSON.stringify(spec));
 const stable=await stableHoverPoint({initial:geom,measure:p=>obs(locate,spec,p),move:p=>input('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y})});
 assertFinalStablePoint(stable,await obs(locate,spec,stable.point));
 const {x,y}=stable.point;
 for(const type of ['mousePressed','mouseReleased'])await input('dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
 result.inputs.push({kind:'click',spec,x,y});save();
}
const button=(text,selector='button')=>click({selector,text});
const tab=(text,label)=>button(text,'[role="tablist"][aria-label='+JSON.stringify(label)+'] [role="tab"]');
const readText=(selector)=>obs(s=>document.querySelector(s)?.innerText??'',selector);
const contains=(selector,text)=>until(()=>readText(selector),s=>s.includes(text),'Visible '+text);
const label=(name,tag)=>({selector:'.wy-bot-fields '+tag,label:name});
async function field(spec,value){
 await click(spec);
 const exact=await obs((selector,name)=>{
  const active=document.activeElement;
  return active?.matches(selector)&&(name===undefined||active.closest('label')?.querySelector(':scope > span')?.textContent?.trim()===name)&&['INPUT','TEXTAREA'].includes(active.tagName);
 },spec.selector,spec.label);
 assert.equal(exact,true,JSON.stringify(spec)+' must be the focused field');
 await input('insertText',{text:value});
 result.inputs.push({kind:'text',spec,length:value.length});save();
 const actual=await obs(()=>document.activeElement?.value??null);
 assert.equal(actual,value);
}
async function screenshot(name){
 await guard();const path=join(output,name+'.png');
 await app.screenshot(path);result.shots.push({name,file:path,sha256:hash(path)});save();
}
async function readonly(method,...args){
 assert(['agentTasks.list','botConfig.workTypes','botConfig.templates','botTeams.list','botTeams.team','botWorks.list','botPlans.get','botWorks.planningStatus','projects.list','projects.get','capabilities.managedList'].includes(method));
 await guard();return app.invoke(method,...args);
}
async function launch(){
 app=await openElectron({userData:data,executable:realpathSync(join(root,'launch-no-remote.sh')),cwd:repo,inspectMain:true,env});
 owner=who(app.processId);assert.equal(owner.state,'running');
 target=(await app.cdp('Target.getTargetInfo')).targetInfo;disk=identity(db);await guard();
 const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,executable:process.execPath,home:process.env.HOME,cli:process.env.SMARTDD_CLI_HOME,userData:E.app.getPath('userData'),packaged:E.app.isPackaged,updatesDisabled:process.env.DISABLE_AUTOUPDATER,networkSwitches:process.argv.filter(x=>/^--(?:proxy-server|host-resolver-rules)/.test(x)),port:process.argv.find(x=>x.startsWith('--remote-debugging-port=')),displays:E.screen.getAllDisplays().map(x=>({id:x.id,bounds:x.bounds})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,visible:w.isVisible(),bounds:w.getBounds()}))}})()",{label:guardLabels[0],synchronous:true});
 assert.equal(info.pid,owner.pid);assert.equal(realpathSync(info.executable),executable);assert.equal(info.home,home);assert.equal(info.cli,cli);assert.equal(info.userData,data);assert.equal(info.packaged,true);
 assert.equal(info.updatesDisabled,'1');
 assert.deepEqual(info.networkSwitches,['--proxy-server=http://127.0.0.1:1','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']);
 assert.match(info.port,/^--remote-debugging-port=[1-9][0-9]+$/);
 await app.waitFor('Boolean(document.querySelector("[data-testid=nav-home]") && window.electronAPI)',12000);
 await app.cdp('Network.enable');
 result.renderedHttpRequests=[];app.onCDP('Network.requestWillBeSent',event=>{
  const u=new URL(event.request.url);
  if(u.protocol==='http:'||u.protocol==='https:')result.renderedHttpRequests.push({origin:u.origin,method:event.request.method});
 });
 result.launch={info,owner,target,databaseIdentity:disk};step('private real Electron started',{pid:owner.pid,port:Number(info.port.split('=')[1]),root});
}
async function exit(){
 if(!app)return;
 const current=app,pid=current.processId,rec={pid};let error;
 try{
  await guard();
  const tasks=await readonly('agentTasks.list');
  assert.equal(tasks.filter(t=>['working','waiting'].includes(t.status)).length,0,'active tasks require native modal, no blind input');
  rec.request=await current.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+")throw Error('Own isolated A070 App only');setTimeout(()=>E.app.quit(),80);return true})()",{label:guardLabels[1],synchronous:true});
  rec.exit=await current.waitForExit(25000);assert.equal(rec.exit.code,0);assert.equal(rec.exit.signal,null);
 }catch(e){error=e;rec.error=String(e);await current.close();try{rec.fallback=await current.waitForExit(6000);}catch(f){rec.fallbackError=String(f);}}
 finally{
  rec.rendererErrors=current.rendererErrors;writeFileSync(join(output,'instance.log'),current.logs(),{mode:0o600});await current.close();app=undefined;rec.ownerAfter=who(pid);
  rec.fixtureSourceUnchanged=hash(join(root,'project','sample.ts'))===original;
  rec.walClosed=(!existsSync(db+'-wal')||statSync(db+'-wal').size===0);result.cleanup=rec;save();
 }
 assert.equal(rec.ownerAfter.state,'stopped');assert(rec.fixtureSourceUnchanged);assert(rec.walClosed);
 if(error)throw error;
}

const projectName='A070 双方法绑定项目';
const customType='A070 私有方法配置验证';
const roleName='A070 本轮双方法测试角色';
const teamName='A070 私有方法配置组';
const library='[data-testid="bot-library"]';
const firstProject='[data-testid="sidebar-project"]';
const teamPanel='[data-testid="project-bots"]';
const instanceEditor=teamPanel+' .wy-bot-member-detail .wy-bot-editor';
const skillsHeading='已选方法（2）';
const profile=JSON.parse(readFileSync(join(root,'evidence','offline-profile-fixture.json')));
const {entries:pinned}=JSON.parse(readFileSync(join(root,'evidence','pinned-methods.json')));
const targetNames=['code-review','principle-prove-it-works'];
const otherName='diagnosing-bugs';
const expectedSkills=targetNames.map(k=>({kind:'catalog',capabilityId:pinned[k].id}));
async function newProject(){
 await click({selector:'[data-testid="nav-home"]'});
 await click({selector:'[data-testid="sidebar-new-project"]'});
 await button('新建项目','[role="menuitem"]');
 await field({selector:'#project-name'},projectName);
 await field({selector:'#project-dir'},join(root,'project'));
 await button('创建','[role="dialog"] button');
 const rows=await until(()=>obs((sel,name)=>[...document.querySelectorAll(sel)].filter(e=>e.innerText.includes(name)).map(e=>e.getAttribute('data-project-id')),firstProject,projectName),x=>x.length===1,'Real project created');
 result.projectId=rows[0];step('project created through product UI',{id:rows[0],privateDirectory:join(root,'project')});
 await screenshot('project-created');
}
async function tabKey(){
 for(const type of ['keyDown','keyUp'])await input('dispatchKeyEvent',{type,code:'Tab',key:'Tab',windowsVirtualKeyCode:9,nativeVirtualKeyCode:48});
}
async function select(spec,expected){
 const actual=await obs((selector,n)=>Array.from(document.querySelectorAll(selector)).filter(x=>n===undefined||x.closest('label')?.querySelector(':scope > span')?.textContent?.trim()===n).map(e=>({selected:e.selectedIndex, options:Array.from(e.options).map(o=>({value:o.value,disabled:o.disabled,text:o.text}))})),spec.selector,spec.label);
 assert.equal(actual.length,1,JSON.stringify(spec));
 const pick=actual[0].options.findIndex(o=>o.value===expected.value||o.text===expected.text);
 assert(pick>=0&&actual[0].options[pick].disabled===false,JSON.stringify({spec,expected,actual}));
 if(pick===actual[0].selected)return actual[0].options[pick];
 const focus=()=>obs((selector,n)=>document.activeElement?.matches(selector)&&(n===undefined||document.activeElement.closest('label')?.querySelector(':scope > span')?.textContent?.trim()===n),spec.selector,spec.label);
 // Follow the project’s existing closed-select browser type-ahead, no native popup.
 const limit=await obs(()=>Math.min(190,[...document.querySelectorAll('button,input,select,textarea,a,[tabindex]')].filter(e=>e.getBoundingClientRect().width&&!e.disabled).length+4));
 for(let i=0;!(await focus())&&i<limit;i++)await tabKey();
 assert.equal(await focus(),true,'could not Tab to focused select '+JSON.stringify(spec));
 const chosen=actual[0].options[pick];
 let prefix=chosen.text;
 for(let n=1;n<=chosen.text.length;n++){
  const p=chosen.text.slice(0,n);
  if(actual[0].options.filter(o=>o.text.startsWith(p)).length===1){prefix=p;break;}
 }
 for(const character of Array.from(prefix))await input('dispatchKeyEvent',{type:'char',key:character,text:character});
 const readValue=()=>obs((selector,n)=>Array.from(document.querySelectorAll(selector)).find(x=>n===undefined||x.closest('label')?.querySelector(':scope > span')?.textContent?.trim()===n)?.value,spec.selector,spec.label);
 await until(readValue,value=>value===chosen.value,'actual closed-select changed '+JSON.stringify({spec, prefix}),2500);
 result.inputs.push({kind:'closed select type-ahead',spec,expected,prefix});save();await tabKey();return chosen;
}
const projectButton=id=>firstProject+'[data-project-id='+JSON.stringify(id)+'] [data-testid="sidebar-project-team"]';
const configPath=join(root,'evidence','exact-saved-member.json');
async function registryMethods(){
 const registry=await readonly('capabilities.managedList');
 const facts={};
 for(const key of [...targetNames,otherName]){
  const e=pinned[key],all=registry.items.filter(x=>x.id===e.id);
  assert.equal(all.length,1);
  const x=all[0];
  assert(x.managed&&x.enabled&&x.present&&x.status==='managed'&&x.sourceScope==='bot-method','official '+key+' unavailable');
  assert.equal(x.botMethod.key,key);assert.equal(x.version,e.version);assert.equal(x.botMethod.available,true);assert.equal(x.loaded,'unverified');
  assert.equal(x.botMethod.packageDigest,e.packageDigest);assert.deepEqual(x.botMethod.files,e.files);
  const methodRoot=join(data,'bot-methods',key,e.packageDigest);
  for(const [name,digest] of Object.entries(e.files)){
   const file=join(methodRoot,name);
   assert.equal(realpathSync(file),file);assert.equal(hash(file),digest);
  }
  assert.equal(x.sourcePath,join(methodRoot,'SKILL.md'));
  facts[key]={id:x.id,displayName:x.name,version:x.version,packageDigest:x.botMethod.packageDigest,loaded:x.loaded,files:x.botMethod.files};
 }
 return facts;
}
async function createTemplate(){
 await click({selector:'[data-testid="nav-bots"]'});await contains(library,'Bots');
 await button('新建 Bot',library+' header button');
 await field(label('名称','input'),roleName);
 await field(label('职责简介','textarea'),'仅在隔离项目核对双方法配置，不派发运行。');
 await field(label('角色标签','input'),'two-method-verification');
 await field({selector:'[aria-label="新工作类型"]'},customType);
 await button('添加',library+' .wy-bot-inline button');
 await contains('.wy-bot-check-grid',customType);
 const types=await readonly('botConfig.workTypes');
 const workType=types.find(t=>t.name===customType);
 assert(workType);
 await tab('身份与职责','Bot 配置');
 await field(label('SOUL.md · 身份与专业原则','textarea'),'只按已确认的职责和方法处理工作，保留可核证据。');
 await field(label('Scope · 职责、边界与交付','textarea'),'只供这一轮页面配置和冷启动核对，不执行任务、不改项目文件。');
 await tab('工作规范','Bot 配置');
 await field(label('SOP.md · 工作步骤与协作规范','textarea'),'主方法执行代码审查，辅助方法核对事实，未经明确授权不启动任务。');
 await tab('模型与 Skills','Bot 配置');
 const option=await select(label('本机 Agent / Profile','select'),{value:profile.profileId});
 assert(option.text.includes('A070'));
 await field({selector:'[aria-label="目标模型"]'},profile.model);
 await contains(library,'已选方法（0）');
 await button('创建 Bot','.wy-bot-save button');
 await contains(library+' .wy-bot-detail h2',roleName);
 const t=(await readonly('botConfig.templates',{includeArchived:true})).find(t=>t.revision.config.name===roleName);
 assert(t&&t.origin.kind==='local');assert.deepEqual(t.revision.config.skills,[]);
 assert.equal(t.revision.config.model.profileId,profile.profileId);assert(t.revision.config.workTypeIds.includes(workType.id));
 step('fresh template and work type prepared through actual UI, template contains no method',{templateId:t.id,templateRevisionId:t.revision.id,workTypeId:workType.id});
 return {id:t.id,revisionId:t.revision.id,workTypeId:workType.id};
}
async function createTeam(projectId,template){
 await click({selector:'[data-testid="nav-home"]'});
 await click({selector:projectButton(projectId)});
 await contains('main','创建项目数字员工团队');
 const source=await select({selector:'.wy-bot-field select',label:'来源'},{value:'custom'});
 assert.equal(source.text,'自定义成员');
 await field({selector:'.wy-bot-field input',label:'团队名称'},teamName);
 await field({selector:'.wy-bot-field textarea',label:'团队说明'},'独立团队仅用于两份官方方法包的真实选择及重开核对。');
 await click({selector:'.wy-bot-picker .wy-bot-select-row button',text:'添加',ancestor:'.wy-bot-select-row',ancestorChild:'strong',ancestorChildText:roleName});
 await contains('main','已选成员（1）');
 await button('保存团队模板','.wy-bot-save button');
 await contains(teamPanel,teamName);
 const t=(await readonly('botTeams.list',{projectId,includeArchived:true})).find(x=>x.name===teamName);
 assert(t);
 const scope={projectId,teamId:t.id};
 const team=await readonly('botTeams.team',scope);
 assert.equal(team.members.length,1);
 const m=team.members[0];
 assert.equal(m.revision.config.name,roleName);assert.equal(m.templateId,template.id);
 assert.deepEqual(m.revision.config.skills,[]);
 assert.equal(team.leadInstanceId,m.id);
 step('actual independent team member starts on zero method binding',{scope,memberId:m.id,initialRevision:m.revision.id,initialNumber:m.revision.number,sourceTemplateId:m.templateId});
 return {scope,memberId:m.id,initialRevision:m.revision.id,initialNumber:m.revision.number};
}
function uiSkills(selector,facts){
 const editor=document.querySelector(selector);
 const items=Array.from(editor?.querySelectorAll('.wy-bot-fields .wy-bot-check-grid label')??[]);
 const matches={};
 for(const entry of Object.values(facts)){
  const match=items.filter(e=>Array.from(e.childNodes).some(n=>n.nodeType===3&&n.textContent.trim()===entry.displayName)
   ||e.innerText.split('\n')[0].trim()===entry.displayName);
  if(match.length!==1){matches[entry.displayName]={count:match.length};continue;}
  const label=match[0],checkbox=label.querySelector('input[type=checkbox]');
  matches[entry.displayName]={count:1,checked:checkbox?.checked??null,enabled:!!checkbox&&!checkbox.disabled,
    note:label.querySelector('small')?.textContent?.trim(),matchesOfficialDigest:label.textContent.includes(entry.packageDigest.slice(0,10))};
 }
 return {matches,countText:Array.from(editor?.querySelectorAll('h3')??[]).find(h=>h.textContent.startsWith('已选方法'))?.textContent,
  chips:Array.from(editor?.querySelectorAll('.wy-bot-chip')??[]).map(c=>({name:c.childNodes[0]?.textContent?.trim(),remove:c.querySelector('button')?.getAttribute('aria-label')}))};
}
const allNames=(m)=>m&&Object.values(m.matches).length===3&&Object.values(m.matches).every(c=>c.count===1&&c.enabled&&c.matchesOfficialDigest);
async function observeChoices(facts,n,chosen){
 const check=await until(()=>obs(uiSkills,instanceEditor,facts),q=>allNames(q)&&q.countText==='已选方法（'+n+'）','exact method form rendered and all three official controls ready');
 for(const k of [...targetNames,otherName]){
  const v=check.matches[facts[k].displayName];
  assert.equal(v.checked,chosen.includes(k),k);
  assert(v.note.includes('官方完整包')&&v.note.includes(pinned[k].version));
 }
 assert.deepEqual(check.chips.map(c=>c.remove),chosen.map(k=>'移除 '+pinned[k].id));
 return check;
}
async function enterExistingTeam(id){
 await click({selector:'[data-testid="nav-home"]'});
 await click({selector:projectButton(id)});
 const landing=await until(()=>obs(()=>({group:!!document.querySelector('[data-testid="bot-group"]'),project:!!document.querySelector('[data-testid="project-bots"]')})),
  r=>r.group||r.project,'actual group or team entry after cold startup');
 if(landing.group)await button('管理团队','[data-testid="bot-group"] header button');
}
async function selectAndSave(){
 assert(!existsSync(configPath));
 let template,member;
 if(attempt==='configure-2'){
  const previous=JSON.parse(readFileSync(join(root,'evidence','resume-existing-member.json')));
  assert.equal(hash(db),previous.sameDbSha256);
  await launch();
  await enterExistingTeam(previous.scope.projectId);
  const team=await readonly('botTeams.team',previous.scope);
  assert.equal(team.members.length,1);assert.equal(team.name,teamName);
  const [m]=team.members;
  assert.equal(m.id,previous.memberId);assert.equal(m.revision.id,previous.initialRevision);
  assert.equal(m.revision.number,previous.initialNumber);assert.equal(m.templateId,previous.template.id);
  assert.deepEqual(m.revision.config.skills,[]);
  assert.equal(team.leadInstanceId,m.id);
  template=previous.template;
  member={scope:previous.scope,memberId:m.id,initialRevision:m.revision.id,initialNumber:m.revision.number};
  step('resumed exact already-created member on V1 with zero methods',{member,template});
 }else{
  assert.equal(hash(db),profile.postSha256,'offline display profile prepared on exact isolated fixture');
  await launch();
  await newProject();
  const projectId=result.projectId;
  template=await createTemplate();
  member=await createTeam(projectId,template);
 }
 const facts=await registryMethods();
 await contains(teamPanel+' .wy-bot-member-detail h2',roleName);
 await tab('模型与 Skills','Bot 配置');
 const before=await observeChoices(facts,0,[]);
 await screenshot('01-same-member-v1-three-official-methods-unselected');
 for(const [index,key] of targetNames.entries()){
  const name=facts[key].displayName;
  await click({selector:instanceEditor+' .wy-bot-check-grid label',contains:name});
  await observeChoices(facts,index+1,targetNames.slice(0,index+1));
 }
 const selected=await observeChoices(facts,2,targetNames);
 await screenshot('02-two-real-official-checkboxes-selected-third-off');
 step('real choice of exactly two official methods and a third not selected',{member,selected,before,facts});
 await button('保存版本',instanceEditor+' .wy-bot-save button');
 const updated=await until(async()=>{
  const t=await readonly('botTeams.team',member.scope);
  return t.members.find(m=>m.id===member.memberId);
 },m=>m?.revision?.id!==member.initialRevision&&m?.revision?.number===member.initialNumber+1,'same instance saved as new revision');
 assert.deepEqual(updated.revision.config.skills,expectedSkills);
 assert.equal(updated.id,member.memberId);assert.equal(updated.templateId,template.id);
 assert(updated.revision.config.workTypeIds.includes(template.workTypeId));
 await contains(teamPanel+' .wy-bot-member-detail .wy-bot-detail-head','实例 V'+updated.revision.number);
 await tab('模型与 Skills','Bot 配置');
 const savedUi=await observeChoices(facts,2,targetNames);
 await screenshot('03-persisted-current-member-revision-two-methods');
 const stable={...member,template,registry:facts,savedRevisionId:updated.revision.id,
  savedRevisionNumber:updated.revision.number,savedRevisionDigest:updated.revision.digest,skills:updated.revision.config.skills,
  projectName,teamName,roleName,configureAttempt:attempt,packageSha256:hash(asar),dbIdentity:disk};
 writeFileSync(configPath,JSON.stringify(stable,null,2)+'\n',{mode:0o600});
 step('exact instance revision saved through real UI',{...stable,savedUi});
 assert.deepEqual(await readonly('agentTasks.list'),[]);
 assert.deepEqual(await readonly('botWorks.list',member.scope),[]);
}
async function reopen(){
 const stable=JSON.parse(readFileSync(configPath));
 const previous=JSON.parse(readFileSync(join(root,'evidence',stable.configureAttempt,'result.json')));
 assert.equal(previous.result,'observed-scoped');assert.equal(previous.cleanup.ownerAfter.state,'stopped');
 assert.equal(previous.cleanup.exit.code,0);assert.equal(previous.cleanup.walClosed,true);
 assert.equal(who(previous.cleanup.pid).state,'stopped');assert(!existsSync(db+'-wal')&&!existsSync(db+'-shm'));
 assert.deepEqual(identity(db),stable.dbIdentity);
 await launch();
 assert.notEqual(owner.pid,previous.cleanup.pid);assert.deepEqual(disk,stable.dbIdentity);
 await enterExistingTeam(stable.scope.projectId);
 await contains(teamPanel,stable.teamName);
 await contains(teamPanel+' .wy-bot-member-detail h2',stable.roleName);
 await contains(teamPanel+' .wy-bot-member-detail .wy-bot-detail-head','实例 V'+stable.savedRevisionNumber);
 const facts=await registryMethods();
 assert.deepEqual(facts,stable.registry);
 await tab('模型与 Skills','Bot 配置');
 const seen=await observeChoices(facts,2,targetNames);
 const team=await readonly('botTeams.team',stable.scope);
 assert.equal(team.members.length,1);
 const [m]=team.members;
 assert.equal(m.id,stable.memberId);assert.equal(m.revision.id,stable.savedRevisionId);
 assert.equal(m.revision.number,stable.savedRevisionNumber);assert.equal(m.revision.digest,stable.savedRevisionDigest);
 assert.deepEqual(m.revision.config.skills,stable.skills);
 assert.deepEqual(await readonly('botWorks.list',stable.scope),[]);
 assert.deepEqual(await readonly('agentTasks.list'),[]);
 await screenshot('04-cold-reopen-same-member-revision-and-third-off');
 step('cold reopened exact member, revision and official methods without any edit',{scope:stable.scope,memberId:m.id,revision:m.revision.id,
  installedRegistry:facts,seen,noWritesThroughUIBeforeReopen:result.inputs.every(input=>input.kind==='click')});
}
try{
 if(['configure','configure-2'].includes(attempt))await selectAndSave();
 else if(attempt==='reopen')await reopen();
 else throw Error('only configure or cold reopen allowed in this driver');
 assert.deepEqual(result.renderedHttpRequests,[]);
 result.result='observed-scoped';
}catch(e){
 result.error=e.stack;
 if(e.electronStartupProcess){
  result.startupExit=e.electronStartupProcess;
  writeFileSync(join(output,'startup.log'),e.electronStartupLogs??'',{mode:0o600});
 }
 try{if(target)await screenshot('error');}catch(f){result.screenshotError=String(f);}
 process.exitCode=1;
}finally{
 try{await exit();}catch(e){result.cleanupError=e.stack;process.exitCode=1;}
 result.finishedAt=new Date().toISOString();save();
}
