import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './geometry.mjs';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.match(root,/^\/private\/tmp\/willyou-a078-doc-team-e\.[A-Za-z0-9]{8}$/);
const repo='/Users/hx/hx/hxWork/SmartDD';
const verificationPath='/private/tmp/M17-A027-git-author-policy.NR1Pvkmo/package-verification.json';
const receipt=JSON.parse(readFileSync(verificationPath));
const executable=realpathSync(join(receipt.appPath,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(receipt.appPath,'Contents/Resources/app.asar'));
const helper=realpathSync(join(receipt.appPath,'Contents/Resources/native/willyou-process-identity'));
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
assert.equal(receipt.asarSha256,'16e132ce6ba5f521ed7ee88a6a0df06234f1572fa32d529314d771c26520aa03');
assert.equal(hash(asar),receipt.asarSha256);assert.equal(hash(executable), 'd221e812ef4fd1fa700e04f05f097cec1317f684769b425fd7490dd209be19b4');
assert.equal(hash(helper),receipt.native['native/willyou-process-identity']);
assert.equal(receipt.appPath,'/private/tmp/M17-A027-git-author-policy.NR1Pvkmo/package/mac-arm64/WillYou.app');
for(const key of ['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'])assert.equal(receipt.smoke[key],'passed');
for(const [name,sha] of Object.entries(receipt.native))assert.equal(hash(join(receipt.appPath,'Contents/Resources',name)),sha);
const seed=JSON.parse(readFileSync(join(root,'evidence/seed.json')));
assert.equal(seed.root,root);assert.equal(seed.endpoint,'http://127.0.0.1:1');
const mode=process.argv[2], attempt=process.argv[3];
assert(['--preflight','--execute'].includes(mode));
assert.match(attempt,/^(configuration|cold)(?:-[1-9][0-9]*)?$/);
const home=join(root,'home'), cli=join(root,'cli'), data=join(root,'userData'), tmp=join(root,'tmp');
for(const d of [home,cli,data,tmp])assert.equal(realpathSync(d),d);
const guardLabels=['verify-owned-a078-doc-team','quit-owned-a078-doc-team'];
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
const original=hash(join(root,'non-git-docs','source.md'));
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
 assert(['agentTasks.list','botConfig.workTypes','botConfig.templates','botTeams.list','botTeams.team','botWorks.list','botWorks.get','botWorks.launchHistory','botPlans.get','botPlans.current','botWorks.planningStatus','botNativeProfile.status','projects.list','projects.get'].includes(method));
 await guard();return app.invoke(method,...args);
}
async function launch(){
 app=await openElectron({userData:data,executable:realpathSync(join(root,'launch.sh')),cwd:repo,inspectMain:true,env});
 owner=who(app.processId);assert.equal(owner.state,'running');
 target=(await app.cdp('Target.getTargetInfo')).targetInfo;disk=identity(db);await guard();
 const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,executable:process.execPath,home:process.env.HOME,cli:process.env.SMARTDD_CLI_HOME,userData:E.app.getPath('userData'),sessionData:E.app.getPath('sessionData'),networkSwitches:process.argv.filter(x=>/^--(?:proxy-server|host-resolver-rules)/.test(x)),packaged:E.app.isPackaged,port:process.argv.find(x=>x.startsWith('--remote-debugging-port=')),displays:E.screen.getAllDisplays().map(x=>({id:x.id,bounds:x.bounds})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,visible:w.isVisible(),bounds:w.getBounds()}))}})()",{label:guardLabels[0],synchronous:true});
 assert.equal(info.pid,owner.pid);assert.equal(realpathSync(info.executable),executable);assert.equal(info.home,home);assert.equal(info.cli,cli);assert.equal(info.userData,data);assert.equal(info.sessionData,data);assert.equal(info.packaged,true);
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
  rec.request=await current.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+")throw Error('Own isolated A078 App only');setTimeout(()=>E.app.quit(),80);return true})()",{label:guardLabels[1],synchronous:true});
  rec.exit=await current.waitForExit(25000);assert.equal(rec.exit.code,0);assert.equal(rec.exit.signal,null);
 }catch(e){error=e;rec.error=String(e);await current.close();try{rec.fallback=await current.waitForExit(6000);}catch(f){rec.fallbackError=String(f);}}
 finally{
  rec.rendererErrors=current.rendererErrors;writeFileSync(join(output,'instance.log'),current.logs(),{mode:0o600});await current.close();app=undefined;rec.ownerAfter=who(pid);
  rec.fixtureSourceUnchanged=hash(join(root,'non-git-docs','source.md'))===original;
  rec.walClosed=(!existsSync(db+'-wal')||statSync(db+'-wal').size===0);result.cleanup=rec;save();
 }
 assert.equal(rec.ownerAfter.state,'stopped');assert(rec.fixtureSourceUnchanged);assert(rec.walClosed);
 if(error)throw error;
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
const project=join(root,'non-git-docs');
const projectName='A078 GD 本地非 Git 文档';
const customType='A078 非 Git 操作说明';
const teamName='A078 GD 自建文档小组';
const title='A078 GD 编写本地使用说明';
const requirementText='仅为本地工作创建一页非 Git 使用说明。准确记录测试事实“每箱 7 件”。负责人组织文档作者和另一位独立复核员。交付为私有正文，不写项目源文件、不建立 Git 工作副本、不执行集成、不访问外部服务。';
const acceptanceText='使用说明须在正文可核清单写明“每箱 7 件”，由与作者不同的原团队成员独立核对。';
const shapes=[
 {name:'A078 GD 文档负责人',role:'lead',skill:'principle-boundary-discipline',
  description:'组织文档准备、准确授权和独立复核。',
  sop:'先核确认的需求。分别安排作者和独立复核员，检查正文及复核原件后再汇报。'},
 {name:'A078 GD 文档作者',role:'document-author',skill:'product-requirements-writing',
  description:'在获准的私有成果范围创建非 Git 文档。',
  sop:'依据已确认的事实撰写一页说明，以独立正文自验并标记原版本，主动提供证据给复核员。'},
 {name:'A078 GD 独立文档复核员',role:'document-reviewer',skill:'principle-prove-it-works',
  description:'独立核定原作者文档与实际验收事实。',
  sop:'按原确认事实逐项核对作者正文，记录不足和限制，保留独立结论。'},
];
const library='[data-testid="bot-library"]',firstProject='[data-testid="sidebar-project"]';
const teamPanel='[data-testid="project-bots"]',groupPanel='[data-testid="bot-group"]';
const draftPanel='[data-testid="bot-work-draft"]',requirement='[data-testid="bot-requirement-card"]';
const profileCard='[data-testid="bot-native-profile-probe"]';
const exactModel={kind:'profile',profileId:seed.profileId,model:seed.model,effort:seed.effort};
const noGitScope='只使用本次已确认的私有文档工作范围。无需 Git 工作副本、发布、合并或外部资料。未经确认的文件不写入。';
const projectTeam=id=>firstProject+'[data-project-id='+JSON.stringify(id)+'] [data-testid="sidebar-project-team"]';
const savedConfigPath=join(root,'evidence','configured.json');
const profileView=()=>readonly('botNativeProfile.status',exactModel);

async function newProject(){
 await click({selector:'[data-testid="nav-home"]'});
 await click({selector:'[data-testid="sidebar-new-project"]'});
 await button('新建项目','[role="menuitem"]');
 await field({selector:'#project-name'},projectName);
 await field({selector:'#project-dir'},project);
 await button('创建','[role="dialog"] button');
 const all=await until(()=>readonly('projects.list',{includeArchived:false}),
  list=>list.some(p=>p.name===projectName),'private non-Git project created through actual UI');
 const {id}=all.find(p=>p.name===projectName), actual=await readonly('projects.get',id);
 assert(actual.dirs.some(d=>d.path===project));
 assert(!existsSync(join(project,'.git')));
 result.projectId=id;step('created private non-Git project through actual UI',{id,project});
 await screenshot('01-private-nongit-project');
 return {id,directoryId:actual.dirs.find(d=>d.path===project).id};
}

async function customBot(shape,typeId){
 await button('新建 Bot',library+' header button');
 await field(label('名称','input'),shape.name);
 await field(label('职责简介','textarea'),shape.description);
 await field(label('角色标签','input'),shape.role);
 if(!typeId){
  await field({selector:'[aria-label="新工作类型"]'},customType);
  await button('添加',library+' .wy-bot-inline button');
  const types=await until(()=>readonly('botConfig.workTypes'),items=>items.some(d=>d.name===customType),'actual new local Work type');
  typeId=types.find(t=>t.name===customType).id;
  step('created actual custom non-Git document Work type',{typeId});
 }else{
  await click({selector:library+' .wy-bot-fields .wy-bot-check-grid label',text:customType});
 }
 await tab('身份与职责','Bot 配置');
 await field(label('SOUL.md · 身份与专业原则','textarea'),'仅以明确资料中的真实事实履行本角色；作者和独立复核不能互相替代。');
 await field(label('Scope · 职责、边界与交付','textarea'),noGitScope);
 await tab('工作规范','Bot 配置');
 await field(label('SOP.md · 工作步骤与协作规范','textarea'),shape.sop);
 await tab('模型与 Skills','Bot 配置');
 const option=await select(label('本机 Agent / Profile','select'),{value:seed.profileId});
 assert(option.text.includes(seed.profileName));
 const existingModel=await obs(()=>document.querySelector('[aria-label="目标模型"]')?.value);
 if(existingModel!==seed.model){assert.equal(existingModel,'');await field({selector:'[aria-label="目标模型"]'},seed.model);}
 await field({selector:'[aria-label="目标推理档位"]'},seed.effort);
 await click({selector:library+' .wy-bot-fields .wy-bot-check-grid label',contains:shape.skill});
 const qualification=await until(profileView,s=>s.state==='unavailable'&&s.requestId===null&&s.proofDigest===null,'offline configuration marked unavailable');
 await contains(profileCard,qualification.detail);
 await screenshot('02-bot-'+shape.role+'-skill');
 await button('创建 Bot','.wy-bot-save button');
 await contains(library+' .wy-bot-detail h2',shape.name);
 const t=await until(async()=>(await readonly('botConfig.templates',{includeArchived:true})).find(x=>x.revision.config.name===shape.name),Boolean,'custom document role saved');
 const conf=t.revision.config;
 assert.equal(t.origin.kind,'local');assert.deepEqual(conf.model,exactModel);
 assert.deepEqual(conf.roleKeys,[shape.role]);assert.deepEqual(conf.workTypeIds,[typeId]);
 assert.equal(conf.description,shape.description);assert.equal(conf.scope,noGitScope);assert.equal(conf.sop,shape.sop);
 assert.equal(conf.skills.length,1);
 const saved={id:t.id,revisionId:t.revision.id,name:shape.name,role:shape.role,skill:conf.skills[0],expectedSkill:shape.skill,
   sop:conf.sop,scope:conf.scope,qualification};
 step('saved local authenticated UI role configuration',{name:saved.name,role:saved.role,id:saved.id,skill:saved.skill});
 return {typeId,saved};
}

async function configuration(){
 let projectId,directoryId,typeId;
 if(attempt==='configuration-2'){
  const resume=JSON.parse(readFileSync(join(root,'evidence/before-resume.json')));
  const p=await readonly('projects.get',resume.projectId),types=await readonly('botConfig.workTypes');
  assert(p.dirs.some(d=> d.id===resume.directoryId&&d.path===project));
  assert(types.some(t=>t.id===resume.typeId&&t.name===customType));
  assert(!(await readonly('botConfig.templates',{includeArchived:true})).some(t=>shapes.some(x=>x.name===t.revision.config.name)));
  ({projectId,directoryId,typeId}=resume);
  step('continued previously saved local project and work type without replay',{projectId,directoryId,typeId});
 }else{
  const fresh=await newProject();projectId=fresh.id;directoryId=fresh.directoryId;
 }
 await click({selector:'[data-testid="nav-bots"]'});await contains(library,'Bots');
 const templates=[];
 for(const shape of shapes){
  const outcome=await customBot(shape,typeId);typeId=outcome.typeId;templates.push(outcome.saved);
 }
 await click({selector:'[data-testid="nav-home"]'});
 await click({selector:projectTeam(projectId)});
 await contains('main','创建项目数字员工团队');
 const origin=await select({selector:'.wy-bot-field select',label:'来源'},{value:'custom'});
 assert.equal(origin.text,'自定义成员');
 await field({selector:'.wy-bot-field input',label:'团队名称'},teamName);
 await field({selector:'.wy-bot-field textarea',label:'团队说明'},'用户自建非 Git 文档小组。负责人、文档作者、独立复核员分别配置，不使用内置团队。');
 for(const t of templates)await click({selector:'.wy-bot-picker .wy-bot-select-row button',text:'添加',ancestor:'.wy-bot-select-row',ancestorChild:'strong',ancestorChildText:t.name});
 await contains('main','已选成员（3）');
 await screenshot('03-three-custom-roles-in-team-form');
 await button('保存团队模板','.wy-bot-save button');await contains(teamPanel,teamName);
 const row=(await readonly('botTeams.list',{projectId,includeArchived:true})).find(t=>t.name===teamName);
 assert(row);
 const scope={projectId,teamId:row.id};
 const loadTeam=()=>readonly('botTeams.team',scope);
 const team=await loadTeam();
 assert.equal(team.members.length,3);
 const memberFacts=team.members.map(m=>({id:m.id,name:m.revision.config.name,revisionId:m.revision.id,
  templateId:m.templateId??m.sourceTemplateId,roles:m.revision.config.roleKeys,review:m.revision.review}));
 for(const t of templates){
  const member=memberFacts.find(m=>m.name===t.name);
  assert(member);assert.equal(member.templateId,t.id);assert.deepEqual(member.roles,[t.role]);
 }
 const [lead,author,reviewer]=templates.map(t=>memberFacts.find(m=>m.name===t.name));
 assert.equal(team.leadInstanceId,lead.id);assert.equal(new Set([lead.id,author.id,reviewer.id]).size,3);
 await click({selector:teamPanel+' .wy-bot-member-grid button',childSelector:'strong',childText:author.name});
 await tab('工作规范','Bot 配置');
 await select({selector:'[aria-label="独立复核关系"]'},{value:reviewer.id});
 await button('保存版本',teamPanel+' .wy-bot-save button');
 const configured=await until(loadTeam,t=>t.members.find(m=>m.id===author.id)?.revision.review.reviewerInstanceId===reviewer.id,
  'same author instance retains the distinct independent reviewer');
 const revision=configured.members.find(m=>m.id===author.id).revision;
 assert.deepEqual(revision.review,{kind:'required',reviewerInstanceId:reviewer.id});
 assert.notEqual(revision.id,author.revisionId);
 await screenshot('04-independent-reviewer-preserved');
 step('real local team with three roles and independent reviewer',{scope,lead:lead.id,author:author.id,reviewer:reviewer.id});
 await button('打开团队群',teamPanel+' button');await contains(groupPanel,teamName);
 await button('新建 Work',groupPanel+' header button');
 await field({selector:draftPanel+' input[placeholder="例如：完善工作流中的任务提醒"]'},title);
 await select({selector:draftPanel+' select',label:'项目工作目录'},{value:directoryId});
 await select({selector:draftPanel+' select',label:'工作类型'},{value:typeId});
 await field({selector:draftPanel+' textarea'},requirementText);
 await field({selector:draftPanel+' [aria-label="验收条件 1"]'},acceptanceText);
 await screenshot('05-nongit-document-requirement-before-save');
 await button('保存需求草稿',draftPanel+' button');await contains(requirement,title);
 await button('确认此需求版本',requirement+' button');
 const actual=await until(async()=>(await readonly('botWorks.list',scope)).find(w=>w.requirement.title===title),
  w=>w?.state==='confirmed','actual non-Git Work confirmed');
 assert.equal(actual.directoryId,directoryId);assert.equal(actual.requirement.workTypeId,typeId);
 assert.equal(actual.requirement.markdown,requirementText);
 assert.equal(actual.requirement.acceptanceCriteria[0].description,acceptanceText);
 const workScope={...scope,workId:actual.id,origin:actual.origin};
 const boundary=await checkUnissued(workScope);
 await screenshot('06-actual-nongit-confirmed-without-native');
 const facts={projectId,scope,memberFacts,lead,author,reviewer,authorRevision:revision.id,templates,typeId,workScope,
  requirementId:actual.requirement.id,requirementDigest:actual.requirement.digest,directoryId,boundary};
 writeFileSync(savedConfigPath,JSON.stringify(facts,null,2)+'\n',{flag:'wx',mode:0o600});
 step('confirmed independent non-Git Work and observed exact no-issuance boundary',{workScope,requirement:actual.requirement.id,boundary});
}

async function checkUnissued(scope){
 const shown=await readonly('botWorks.get',scope);
 assert.equal(shown.state,'confirmed');assert.equal(shown.run,null);
 assert.equal(shown.requirement.markdown,requirementText);
 assert.deepEqual(await readonly('agentTasks.list'),[]);
 assert.deepEqual(await readonly('botWorks.launchHistory',scope),[]);
 const plan=await readonly('botPlans.current',{projectId:scope.projectId,teamId:scope.teamId,workId:scope.workId});
 assert.equal(plan.candidate,null);assert.equal(plan.latest,null);
 const readiness=await readonly('botWorks.planningStatus',scope), qualification=await profileView();
 assert.equal(readiness.state,'blocked');assert.equal(readiness.taskId,null);assert.equal(readiness.originalTurn,null);
 assert.equal(readiness.checks.find(c=>c.key==='profile').state,'verified');
 assert.equal(readiness.checks.find(c=>c.key==='role-and-access').state,'blocked');
 assert.equal(qualification.state,'unavailable');assert.equal(qualification.requestId,null);assert.equal(qualification.proofDigest,null);
 await contains(groupPanel+' .wy-bot-work-pane',readiness.checks.find(c=>c.key==='role-and-access').detail);
 assert(!existsSync(join(project,'.git')));
 assert.deepEqual(result.renderedHttpRequests,[]);
 return {check:readiness.checks.find(c=>c.key==='role-and-access'),qualification,run:null,planningClicked:false};
}

async function cold(){
 const earlier=JSON.parse(readFileSync(savedConfigPath));
 await click({selector:'[data-testid="nav-home"]'});
 await click({selector:projectTeam(earlier.projectId)});await contains(groupPanel,teamName);
 await contains(requirement,title);
 await button('管理团队',groupPanel+' header button');
 await contains(teamPanel,teamName);
 const team=await readonly('botTeams.team',earlier.scope);
 assert.equal(team.leadInstanceId,earlier.lead.id);assert.equal(team.members.length,3);
 const a=team.members.find(m=>m.id===earlier.author.id).revision;
 assert.equal(a.id,earlier.authorRevision);assert.deepEqual(a.review,{kind:'required',reviewerInstanceId:earlier.reviewer.id});
 const templates=await readonly('botConfig.templates',{includeArchived:true});
 for(const m of earlier.templates){
  const t=templates.find(v=>v.id===m.id);
  assert(t);assert.equal(t.revision.id,m.revisionId);assert.equal(t.revision.config.sop,m.sop);
  assert.deepEqual(t.revision.config.skills,[m.skill]);
 }
 await click({selector:teamPanel+' .wy-bot-member-grid button',childSelector:'strong',childText:earlier.author.name});
 await tab('工作规范','Bot 配置');
 const reviewer=await obs(()=>document.querySelector('[aria-label="独立复核关系"]')?.value);
 assert.equal(reviewer,earlier.reviewer.id);
 await screenshot('07-cold-original-reviewer-and-sop');
 await button('打开团队群',teamPanel+' button');
 await click({selector:groupPanel+' .wy-bot-work-list button',childSelector:'strong',childText:title});
 await contains(requirement,title);
 const shown=await readonly('botWorks.get',earlier.workScope);
 assert.equal(shown.requirement.id,earlier.requirementId);
 assert.equal(shown.requirement.digest,earlier.requirementDigest);assert.equal(shown.directoryId,earlier.directoryId);
 const boundary=await checkUnissued(earlier.workScope);
 await screenshot('08-cold-original-nongit-work');
 step('cold opened the exact original configuration and confirmed Work',{workScope:earlier.workScope,requirement:shown.requirement.id,boundary});
}

try{
 if(attempt==='configuration')assert.equal(hash(db),seed.dbSha256);
 if(attempt==='configuration-2'){
  const trace=JSON.parse(readFileSync(join(root,'evidence/before-resume.json')));
  assert.equal(hash(db),trace.dbSha256);assert.deepEqual(identity(db),trace.databaseIdentity);
 }
 if(attempt==='cold-2'){
  const audit=JSON.parse(readFileSync(join(root,'evidence/after-cold-route-audit.json')));
  assert.equal(hash(db),audit.closedDatabaseSha256);
  assert.equal(audit.stage,'after-cold-route-observed');assert.equal(audit.sameBusinessStateAfterColdOpen,true);
 }
 await launch();
 if(attempt.startsWith('configuration'))await configuration();
 else await cold();
 result.status='observed';
}catch(error){
 result.status='failed';result.error=error.stack;
 if(error.electronStartupProcess){
  result.startupProcess=error.electronStartupProcess;
  writeFileSync(join(output,'startup.log'),error.electronStartupLogs??'',{mode:0o600});
 }
 if(target){try{await screenshot('failure');}catch(e){result.screenshotError=String(e);}}
 process.exitCode=1;
}finally{
 try{await exit();}catch(e){result.cleanupError=e.stack;process.exitCode=1;}
 result.finishedAt=new Date().toISOString();save();
}
