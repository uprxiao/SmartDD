import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './geometry.mjs';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.match(root,/^\/private\/tmp\/willyou-a078-app\.[A-Za-z0-9]{8}$/);
const repo='/Users/hx/hx/hxWork/SmartDD';
const verificationPath='/private/tmp/willyou-a107-launch-preflight.yaGiw9tm/package-verification.json';
const receipt=JSON.parse(readFileSync(verificationPath));
const executable=realpathSync(join(receipt.appPath,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(receipt.appPath,'Contents/Resources/app.asar'));
const helper=realpathSync(join(receipt.appPath,'Contents/Resources/native/willyou-process-identity'));
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
assert.equal(receipt.asarSha256,'53f51f9abc21622c89173974dcf1e102990a7d5475d83a2e250b5540905d2008');
assert.equal(hash(asar),receipt.asarSha256);assert.equal(hash(executable),receipt.executableSha256);
assert.equal(hash(helper),receipt.native['native/willyou-process-identity']);
const mode=process.argv[2], attempt=process.argv[3];
assert(['--preflight','--execute'].includes(mode));
assert.match(attempt,/^(initial|configuration|admission)(?:-[1-9][0-9]*)?$/);
const home=join(root,'home'), cli=join(root,'cli'), data=join(root,'userData'), tmp=join(root,'tmp');
for(const d of [home,cli,data,tmp])assert.equal(realpathSync(d),d);
const guardLabels=['verify-owned-a078-app','quit-owned-a078-app'];
assert(guardLabels.every(x=>/^[a-z0-9-]{1,64}$/.test(x)));
if(mode==='--preflight'){
 console.log(JSON.stringify({case:'M17-A078',asarSha256:hash(asar),executable,root,mode,started:false,guardLabels}));
 process.exit(0);
}
assert.equal(process.env.HOME,home);assert.equal(process.env.TMPDIR,tmp);
assert.equal(process.env.WY_A078_RUN,'isolated-only');
assert(Object.keys(process.env).every(k=>['PATH','HOME','TMPDIR','TZ','LANG','LC_ALL','__CF_USER_TEXT_ENCODING','WY_A078_RUN'].includes(k)));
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
const result={case:'M17-A078',attempt,root,fixtureSourceSha256:original,packageVerificationSha256:hash(verificationPath),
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
 assert(['agentTasks.list','botConfig.workTypes','botConfig.templates','botTeams.list','botTeams.team','botWorks.list','botPlans.get','botWorks.planningStatus','projects.list','projects.get'].includes(method));
 await guard();return app.invoke(method,...args);
}
async function launch(){
 app=await openElectron({userData:data,executable,cwd:repo,inspectMain:true,env});
 owner=who(app.processId);assert.equal(owner.state,'running');
 target=(await app.cdp('Target.getTargetInfo')).targetInfo;disk=identity(db);await guard();
 const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,executable:process.execPath,home:process.env.HOME,cli:process.env.SMARTDD_CLI_HOME,userData:E.app.getPath('userData'),packaged:E.app.isPackaged,port:process.argv.find(x=>x.startsWith('--remote-debugging-port=')),displays:E.screen.getAllDisplays().map(x=>({id:x.id,bounds:x.bounds})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,visible:w.isVisible(),bounds:w.getBounds()}))}})()",{label:guardLabels[0],synchronous:true});
 assert.equal(info.pid,owner.pid);assert.equal(realpathSync(info.executable),executable);assert.equal(info.home,home);assert.equal(info.cli,cli);assert.equal(info.userData,data);assert.equal(info.packaged,true);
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
  rec.request=await current.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+")throw Error('Own isolated A078 App only');setTimeout(()=>E.app.quit(),80);return true})()",{label:guardLabels[1],synchronous:true});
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
const projectName='A078 本地只读代码审查';
const customType='A078 源码只读评价';
const names=['A078 项目审查协调员','A078 代码观察员','A078 独立复核员'];
const teamName='A078 自建审查团队';
const library='[data-testid="bot-library"]';
const firstProject='[data-testid="sidebar-project"]';
const reviewTitle='A078 对 sample.ts 做非修改代码评价';
const hardScope='仅从已登记项目根只读核对 sample.ts 的 trimTitle 边界，不写源文件，不创建分支或 worktree，不运行集成。项目文件不上传。';
const readOptions=(spec)=>obs((selector,n)=>[...document.querySelectorAll(selector)].find(x=>x.closest('label')?.querySelector(':scope > span')?.textContent?.trim()===n)?.querySelectorAll('option')?Array.from([...document.querySelectorAll(selector)].find(x=>x.closest('label')?.querySelector(':scope > span')?.textContent?.trim()===n).options).map(o=>({text:o.text,value:o.value,disabled:o.disabled})):[],spec.selector,spec.label);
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
async function initial(){
 await newProject();
 await click({selector:'[data-testid="nav-bots"]'});
 await contains(library,'Bots');
 await button('新建 Bot',library+' header button');
 await field(label('名称','input'),names[0]);
 await field(label('职责简介','textarea'),'协调只读审查和独立核对，禁止项目写入。');
 await field({selector:'[aria-label="新工作类型"]'},customType);
 await button('添加',library+' .wy-bot-inline button');
 await contains('.wy-bot-check-grid',customType);
 const type=await readonly('botConfig.workTypes');
 assert(type.some(item=>item.name===customType));
 step('custom work type created through actual Bot editor',{id:type.find(t=>t.name===customType).id,name:customType});
 await tab('身份与职责','Bot 配置');
 await field(label('SOUL.md · 身份与专业原则','textarea'),'只核对确切受权项目文件，以真实证据支撑交付。');
 await field(label('Scope · 职责、边界与交付','textarea'),hardScope);
 await tab('工作规范','Bot 配置');
 await field(label('SOP.md · 工作步骤与协作规范','textarea'),'只读核对证据，发给独立复核员核读文件，证据不全就如实说明。');
 await screenshot('custom-sop-input');
 await tab('模型与 Skills','Bot 配置');
 const profiles=await until(()=>readOptions(label('本机 Agent / Profile','select')),x=>x.length>0,'Profile control loaded');
 const skills=await obs(()=>Array.from(document.querySelectorAll('.wy-bot-fields .wy-bot-check-grid label')).map(x=>({text:x.innerText.trim(),input:!!x.querySelector('input')})));
 step('isolated profile and Skills visible',{profiles,skills});await screenshot('isolated-profile-skills');
 if(!profiles.some(o=>o.value&&!o.disabled)){
  await button('创建 Bot','.wy-bot-save button');
  const errors=await until(()=>readText('.wy-bot-library-content'),t=>t.includes('Too small')||t.includes('配置')||t.includes('至少'),'actual configuration response');
  step('empty isolated Profile prevents saving new Bot',{response:errors.split('\n').slice(-12)});
  await screenshot('profile-required');
 }
}
const existingProject='c8856ab0-5dd5-4717-83cc-6440cd7702fd';
const projectRow=firstProject+'[data-project-id='+JSON.stringify(existingProject)+']';
const teamPanel='[data-testid="project-bots"]';
const groupPanel='[data-testid="bot-group"]';
const draftPanel='[data-testid="bot-work-draft"]';
const profileSeed=existsSync(join(root,'evidence/offline-profile-fixture.json'))?JSON.parse(readFileSync(join(root,'evidence/offline-profile-fixture.json'))):null;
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
async function customBot(name, role, skill){
 const old=await readonly('botConfig.templates',{includeArchived:true});
 if(old.some(x=>x.revision.config.name===name))return old.find(x=>x.revision.config.name===name);
 await button('新建 Bot',library+' header button');
 await field(label('名称','input'),name);
 await field(label('职责简介','textarea'),role);
 await field(label('角色标签','input'),'solo-code-review');
 await click({selector:library+' .wy-bot-fields .wy-bot-check-grid label',text:customType});
 await tab('身份与职责','Bot 配置');
 await field(label('SOUL.md · 身份与专业原则','textarea'),'产品源码仅作只读证据。报告明确记录范围和局限，不提交源码变更。');
 await field(label('Scope · 职责、边界与交付','textarea'),hardScope);
 await tab('工作规范','Bot 配置');
 await field(label('SOP.md · 工作步骤与协作规范','textarea'),role+'\n读取明确范围，按行引用事实证据，复核者必须与提交者分开。');
 await tab('模型与 Skills','Bot 配置');
 const option=await select(label('本机 Agent / Profile','select'),{value:profileSeed.profileId});
 assert(option.text.includes('A078'));
 await field({selector:'[aria-label="目标模型"]'},profileSeed.model);
 await click({selector:library+' .wy-bot-fields .wy-bot-check-grid label',contains:skill});
 const status=await contains('[data-testid="bot-native-profile-probe"]','原生执行资格');
 step('offline model binding UI evidence',{name,skill,status});
 await button('创建 Bot','.wy-bot-save button');
 await contains(library+' .wy-bot-detail h2',name);
 const saved=(await readonly('botConfig.templates',{includeArchived:true})).find(t=>t.revision.config.name===name);
 assert(saved&&saved.origin.kind==='local');assert.equal(saved.revision.config.model.profileId,profileSeed.profileId);
 assert.equal(saved.revision.config.model.model,profileSeed.model);assert.equal(saved.revision.config.skills.length,1);
 assert(saved.revision.config.sop.includes(role));assert(saved.revision.config.scope.includes('不写源文件'));
 return saved;
}
async function configuration(){
 await click({selector:'[data-testid="nav-bots"]'});await contains(library,'Bots');
 const workers=[];
 for(const [i,role,skill] of [
  [0,'协调既定范围的审查任务，组织独立结论并报告。','principle-boundary-discipline'],
  [1,'对登记的 sample.ts 做非修改代码评价并留下精确证据。','code-review'],
  [2,'独立复核代码观察员的当前结论与精确证据，并指出缺项。','principle-prove-it-works'],
 ]){
  const saved=await customBot(names[i],role,skill);
  workers.push({templateId:saved.id,revisionId:saved.revision.id,origin:saved.origin,skill:saved.revision.config.skills[0],sop:saved.revision.config.sop,scope:saved.revision.config.scope});
  step('custom Bot saved from scratch',{name:names[i],templateId:saved.id});
 }
 result.workers=workers;save();
 await screenshot('three-custom-bots');
 await click({selector:'[data-testid="nav-home"]'});
 await click({selector:projectRow+' [data-testid="sidebar-project-team"]'});
 await contains('main','创建项目数字员工团队');
 const custom=await select({selector:'.wy-bot-field select',label:'来源'},{value:'custom'});
 assert.equal(custom.text,'自定义成员');
 await field({selector:'.wy-bot-field input',label:'团队名称'},teamName);
 await field({selector:'.wy-bot-field textarea',label:'团队说明'},'仅评审当前私有代码。观察员与独立复核员都为全新自建成员。');
 for(const name of names){
   const row=await obs(n=>Array.from(document.querySelectorAll('.wy-bot-picker .wy-bot-select-row')).find(e=>e.querySelector('strong')?.innerText===n)?.querySelector('strong')?.innerText,name);
  assert.equal(row,name);
  await click({selector:'.wy-bot-picker .wy-bot-select-row button',text:'添加',ancestor:'.wy-bot-select-row',ancestorChild:'strong',ancestorChildText:name});
 }
 await contains('main','已选成员（3）');
 await screenshot('project-team-from-custom-members');
 await button('保存团队模板','.wy-bot-save button');
 await contains(teamPanel,teamName);
 const rows=await readonly('botTeams.list',{projectId:existingProject,includeArchived:true});
 const teamRow=rows.find(t=>t.name===teamName);assert(teamRow);
 const scope={projectId:existingProject,teamId:teamRow.id};
 const team=await readonly('botTeams.team',scope);
 const subjects=team.members.map(m=>({id:m.id,name:m.revision.config.name,templateId:m.sourceTemplateId,revision:m.revision.id}));
 assert.deepEqual(subjects.map(m=>m.name).sort(),[...names].sort());
 const lead=subjects.find(m=>m.name===names[0]),author=subjects.find(m=>m.name===names[1]),reviewer=subjects.find(m=>m.name===names[2]);
 assert.equal(team.leadInstanceId,lead.id);assert.notEqual(author.id,reviewer.id);
 step('project team created from three new local templates',{scope,subjects,lead:lead.id});
 await click({selector:teamPanel+' .wy-bot-member-grid button',childSelector:'strong',childText:names[1]});
 await tab('工作规范','Bot 配置');
 const independent=await select({selector:'[aria-label="独立复核关系"]'},{value:reviewer.id});
 assert(independent.text.includes(names[2]));
 await button('保存版本',teamPanel+' .wy-bot-save button');
 const reviewed=await until(()=>readonly('botTeams.team',scope),t=>t.members.find(m=>m.id===author.id)?.revision.review.reviewerInstanceId===reviewer.id,'real independent reviewer configuration persisted');
 step('actual project member dedicated reviewer binding saved',{author:author.id,reviewer:reviewer.id,revision:reviewed.members.find(m=>m.id===author.id).revision.id});
 await screenshot('independent-reviewer-configured');
 await createReview(scope);
}
async function createReview(scope){
 await button('打开团队群',teamPanel+' button');
 await contains(groupPanel,teamName);
 await button('新建 Work',groupPanel+' header button');
 await field({selector:draftPanel+' input[placeholder="例如：完善工作流中的任务提醒"]'},reviewTitle);
 const confirmedDir=await select({selector:draftPanel+' select',label:'项目工作目录'},{text:join(root,'project')});
 const type=await select({selector:draftPanel+' select',label:'工作类型'},{text:customType});
 await field({selector:draftPanel+' textarea'},hardScope+'\n由代码观察员形成报告，由项目中另一实名成员独立复核，报告须可验证。');
 await field({selector:draftPanel+' [aria-label="验收条件 1"]'},'只读核对 trimTitle，给出精确文件行号。独立复核证据，仓库文件、HEAD 和分支保持原状。');
 await screenshot('non-modifying-review-scope-before-confirmation');
 await button('保存需求草稿',draftPanel+' button');
 await contains('[data-testid="bot-requirement-card"]',reviewTitle);
 await button('确认此需求版本','[data-testid="bot-requirement-card"] button');
 const work=await until(async()=>(await readonly('botWorks.list',scope)).find(w=>w.requirement.title===reviewTitle),w=>w?.state==='confirmed','actual non-modifying work requirements confirmed');
 assert.equal(work.directoryId,confirmedDir.value);assert.equal(work.requirement.workTypeId,type.value);assert(!work.run);
 assert(work.requirement.markdown.includes('不写源文件'));assert(work.requirement.markdown.includes('独立复核'));
 const readiness=await readonly('botWorks.planningStatus',scopeFor(work));
 step('only non-modifying Work scope confirmed in genuine UI',{scope:scopeFor(work),revision:work.requirement.id,digest:work.requirement.digest,directoryId:work.directoryId,readiness});
 await screenshot('confirmed-review-work');
 const tasks=await readonly('agentTasks.list');assert.equal(tasks.length,0);assert(!readiness.taskId&&!readiness.originalTurn);
 await contains('.wy-bot-work-pane','尚无实际负责人提交的计划');
 await screenshot('professional-qualification-before-issuance');
 step('stopped at real professional boundary',{noPlanningClick:true,actualTasks:tasks.length,confirmedWork:work.id,hasRun:!!work.run,offlineProfile:profileSeed.profileId});
}
const scopeFor=w=>({projectId:w.projectId,teamId:w.teamId,workId:w.id,origin:w.origin});

async function reopenAdmission(){
 const frozen=JSON.parse(readFileSync(join(root,'evidence/confirmed-review-before-reopen.json')));
 const scope={projectId:frozen.work.project_id,teamId:frozen.work.team_id};
 const projectData=await readonly('botWorks.list',scope);
 const originalWork=projectData.find(w=>w.id===frozen.work.id);assert(originalWork);
 assert.equal(originalWork.state,'confirmed');assert.equal(originalWork.directoryId,frozen.work.directory_id);
 assert.equal(originalWork.requirement.title,reviewTitle);assert(!originalWork.run);
 assert(originalWork.requirement.markdown.includes('不写源文件'));
 assert(originalWork.requirement.acceptanceCriteria[0].description.includes('独立复核'));
 await click({selector:'[data-testid="nav-home"]'});
 await click({selector:projectRow+' [data-testid="sidebar-project-team"]'});
 await contains(groupPanel,teamName);
 await click({selector:groupPanel+' .wy-bot-work-list button',childSelector:'strong',childText:reviewTitle});
 await contains('[data-testid="bot-requirement-card"]',reviewTitle);
 await contains('[data-testid="bot-requirement-card"]','不写源文件');
 await screenshot('cold-reopened-confirmed-read-only-review-requirement');
 const readStatus=()=>readonly('botWorks.planningStatus',scopeFor(originalWork));
 const before=await readStatus();
 assert.equal(before.state,'blocked');assert.equal(before.taskId,null);assert.equal(before.originalTurn,null);
 step('original preflight response',before);
 assert.deepEqual(before.checks.filter(c=>c.state==='blocked').map(c=>c.key),['methods','role-and-access']);
 assert(before.checks.find(c=>c.key==='methods').detail.includes('实际加载待核'));
 const noPermission=before.checks.find(c=>c.key==='role-and-access').detail;
 assert(noPermission.includes('不能发行原生请求')&&noPermission.includes('未确认可用'));
 await contains('.wy-bot-work-pane',noPermission);
 await contains('.wy-bot-work-pane','尚无实际负责人提交的计划');
 await screenshot('before-attempt-professional-role-and-access-blocked');
 const tasks=await readonly('agentTasks.list');assert.deepEqual(tasks,[]);
 step('cold-reopen read-only Work and genuine blocked admission status',{scope:scopeFor(originalWork),revision:originalWork.requirement.id,digest:originalWork.requirement.digest,checks:before.checks});
 // Current verified app.asar contains preparation.start early-return on the same
 // fresh blocked evaluate, before any task allocation or provider activity.
 // Click only the exact original negative-path entry after that live guard.
 await button('由负责人准备计划','.wy-bot-work-pane button');
 const obtained=await readStatus();assert.deepEqual(obtained,before);
 assert.deepEqual(await readonly('agentTasks.list'),[]);
 assert.deepEqual((await readonly('botWorks.list',scope)).find(w=>w.id===originalWork.id),originalWork);
 assert.deepEqual(result.renderedHttpRequests,[]);
 await screenshot('after-attempt-professional-role-and-access-blocked');
 step('actual blocked UI attempted with no issuance',{receipt:obtained,workId:originalWork.id,rendererHttpRequests:result.renderedHttpRequests,actualTaskCount:0});
}

try{
 if(attempt.startsWith('configuration')&&attempt==='configuration')assert.equal(hash(db),profileSeed.postSha256,'exact previously guarded offline config fixture');
 if(attempt.startsWith('admission'))assert.equal(hash(db),JSON.parse(readFileSync(join(root,'evidence/same-work-before-final-admission.json'))).dbSha256,'exact same closed Work staging');
 await launch();
 if(attempt.startsWith('initial'))await initial();
 else if(attempt.startsWith('configuration'))await configuration();
 else if(attempt.startsWith('admission'))await reopenAdmission();
 else throw Error('unrecognized current driver phase');
 result.result='observed-scoped';
}catch(e){
 result.error=e.stack;try{if(target)await screenshot('error');}catch(f){result.screenshotError=String(f);}
 process.exitCode=1;
}finally{
 try{await exit();}catch(e){result.cleanupError=e.stack;process.exitCode=1;}
 result.finishedAt=new Date().toISOString();save();
}
