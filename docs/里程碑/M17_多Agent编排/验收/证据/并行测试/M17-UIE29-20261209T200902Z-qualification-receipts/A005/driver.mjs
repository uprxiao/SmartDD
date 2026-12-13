import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {createConnection} from 'node:net';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './geometry.mjs';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.match(root,/^\/private\/tmp\/willyou-a005-ui-solo\.[A-Za-z0-9]{8}$/);
assert.equal(root,'/private/tmp/willyou-a005-ui-solo.n9MqKpCo');
const repo=join(root,'source'), evidence=join(root,'evidence');
const verificationPath='/private/tmp/willyou-a038-live-source-y0pNs3ym/package-verification.json';
const verified=JSON.parse(readFileSync(verificationPath));
const exe=realpathSync(join(verified.appPath,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(verified.appPath,'Contents/Resources/app.asar'));
const helper=realpathSync(join(verified.appPath,'Contents/Resources/native/willyou-process-identity'));
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const executableSha256='c28947199abfead0d1081c556df64797cb9a8519ff2def28914ce5c4a2f4a0c0';
assert.equal(verified.asarSha256,'3b7d95395214d4c39a176d51c901ac42bd0e4c3e776d5948f7cb1dd45ad95145');
assert.equal(sha(asar),verified.asarSha256);
assert.equal(sha(exe),executableSha256);
assert.equal(sha(helper),verified.native['native/willyou-process-identity']);
const {openElectron,pause}=await import(pathToFileURL(join(repo,'scripts/lib/electron-harness.mjs')).href);
const trusted=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const home=join(root,'home'), cli=join(root,'cli'), userData=join(root,'userData'), tmp=join(root,'tmp');
for(const path of [home,cli,userData,tmp])assert.equal(realpathSync(path),path);
assert.equal(process.env.HOME,home);
assert.equal(process.env.TMPDIR,tmp);
assert.equal(process.env.WY_A005_RUN,'isolated-only');
assert(Object.keys(process.env).every(k=>['PATH','HOME','TMPDIR','LANG','LC_ALL','__CF_USER_TEXT_ENCODING','WY_A005_RUN'].includes(k)));
const verificationSha256=sha(verificationPath);
const seed=JSON.parse(readFileSync(join(evidence,'seed.json')));
assert.equal(seed.root,root);
assert.equal(seed.version,'2.1.316');assert.equal(seed.endpoint,'http://127.0.0.1:1');
const project=join(root,'project');
assert.equal(realpathSync(project),project);
const projectMarker=sha(join(project,'marker.txt'));
const database=join(userData,'smartdd.db');
const identity=path=>{const s=statSync(path);return {device:s.dev,inode:s.ino};};
const saveJSON=(name,payload)=>writeFileSync(join(evidence,name+'.json'),JSON.stringify(payload,null,2)+'\n',{mode:0o600});
const guardedEnv={
 HOME:home,CFFIXED_USER_HOME:home,USERPROFILE:cli,SMARTDD_CLI_HOME:cli,SMARTDD_USER_DATA:userData,TMPDIR:tmp,
 XDG_CONFIG_HOME:join(cli,'config'),XDG_DATA_HOME:join(cli,'data'),XDG_CACHE_HOME:join(cli,'cache'),
 CODEX_HOME:join(cli,'.codex'),CLAUDE_CONFIG_DIR:join(cli,'.claude'),ZDOTDIR:cli,DISABLE_AUTOUPDATER:'1',
 GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',
 HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1',
};
const result={case:'M17-A005',stepsScope:'real App standalone single-role document configuration and confirmed work admission boundary',build:{commit:verified.commit,asarSha256:verified.asarSha256,executableSha256,verificationSha256},
 root,mode:process.argv[2],startedAt:new Date().toISOString(),input:[],shots:[],steps:[],sessions:[]};
const workOnly=['--work-only','--work-preflight'].includes(result.mode);
const resume=workOnly||['--resume','--resume-preflight'].includes(result.mode);
const save=()=>saveJSON(workOnly?'work-result':resume?'resume-result':'result',result);
const step=(name,payload)=>{result.steps.push({name,payload});save();console.log(name,JSON.stringify(payload).slice(0,1400));};
const inspect=()=>JSON.parse(execFileSync('/usr/bin/python3',[join(root,'audit.py')],{encoding:'utf8',timeout:8000}));
const preflight=inspect();
if(!resume)assert.equal(seed.dbSha256,sha(database));
assert.deepEqual(preflight.productionCounts,{bot_work_runs:0,agent_tasks:0,agent_turns:0,capability_runs:0,agent_delegations:0,
 bot_execution_attempts:0,bot_launch_preparations:0,bot_plan_revisions:0,bot_native_profile_probes:0});
assert.equal(preflight.templateIds.length,workOnly?1:0);
if(resume){
 const first=JSON.parse(readFileSync(join(evidence,'result.json')));
 const [owned]=first.sessions;
 assert(first.failure.message.includes('Invalid input: expected'));
 assert.equal(first.input.length,35);
 assert.deepEqual(owned.exit,{pid:owned.owner.pid,code:0,signal:null});
 assert.equal(owned.processAfter.state,'stopped');assert.equal(owned.portAfter,'ECONNREFUSED');assert(owned.noWal);
 assert.equal(preflight.projectCount,1);assert.equal(preflight.projects[0].id,'a42c8b51-c475-4852-9085-577e03c48cb1');
 if(workOnly){
  const second=JSON.parse(readFileSync(join(evidence,'resume-result.json')));
  const [newOwner]=second.sessions;
  assert(second.failure.message.includes('493f8802-8c78-429b-8772-d7f924e76d06'));
  assert.deepEqual(newOwner.exit,{pid:newOwner.owner.pid,code:0,signal:null});
  assert.equal(newOwner.processAfter.state,'stopped');assert.equal(newOwner.portAfter,'ECONNREFUSED');assert(newOwner.noWal);
  assert.equal(preflight.teams.length,1);assert.equal(preflight.members.length,1);
  assert.equal(preflight.teams[0].id,'0699c658-2986-4668-a88a-c7fbc3705a49');
  assert.equal(preflight.teams[0].lead_instance_id,'d6de5450-2338-4411-bb8f-ca2ec710b5d0');
  assert.equal(preflight.members[0].template_id,preflight.templateIds[0].id);
 }else assert.equal(preflight.teams.length,0);
 assert.equal(preflight.work.length,0);
}else assert.equal(preflight.projectCount,0);
if(result.mode==='--preflight'){
 saveJSON('preflight',{root,build:result.build,database:identity(database),databaseSha256:sha(database),baseline:preflight,projectMarker,seed,startedApp:false});
 console.log(JSON.stringify({root,build:result.build,databaseSha256:sha(database),profileId:seed.profileId,model:seed.model,startedApp:false}));process.exit(0);
}
if(['--resume-preflight','--work-preflight'].includes(result.mode)){
 saveJSON(workOnly?'work-preflight':'resume-preflight',{root,dbSha256:sha(database),identity:identity(database),baseline:preflight,startedApp:false});
 console.log(JSON.stringify({root,dbSha256:sha(database),existingProject:preflight.projects[0].id,startedApp:false}));process.exit(0);
}
if(resume){
 assert.equal(result.mode,workOnly?'--work-only':'--resume');
 const prior=JSON.parse(readFileSync(join(evidence,workOnly?'work-preflight.json':'resume-preflight.json')));
 assert.equal(sha(database),prior.dbSha256);assert.deepEqual(identity(database),prior.identity);assert.deepEqual(preflight,prior.baseline);
 assert(!existsSync(join(evidence,workOnly?'work-result.json':'resume-result.json')));
}else{
 assert.equal(result.mode,'--execute');
 assert(!existsSync(join(evidence,'result.json')),'One actual execution per fresh test copy');
 assert.deepEqual(preflight,JSON.parse(readFileSync(join(evidence,'preflight.json'))).baseline);
}
let app, owner, target, dbIdentity, current;
const who=pid=>JSON.parse(execFileSync(helper,[String(pid)],{encoding:'utf8',timeout:4000}));
async function guard(){
 assert(app&&owner&&current);
 assert.equal(app.processId,owner.pid);assert.deepEqual(who(owner.pid),owner);
 assert.deepEqual(identity(database),dbIdentity);
 const now=(await app.cdp('Target.getTargetInfo')).targetInfo;
 assert.equal(now.targetId,target);assert.equal(now.type,'page');assert.equal(now.url,trusted);
}
async function obs(fn,...args){await guard();return app.evaluate(expression(fn,...args));}
async function input(name,args){await guard();return app.cdp('Input.'+name,args);}
async function until(read,predicate,why,ms=12000){
 let value;const end=Date.now()+ms;
 while(Date.now()<end){value=await read();if(predicate(value))return value;await pause(85);}
 throw Error(why+' timed out: '+JSON.stringify(value)?.slice(0,1800));
}
async function click(spec){
 const initial=await until(async()=>{
  const p=await obs(locate,spec);
  if(!p.clickable&&p.scroll)await input('dispatchMouseEvent',{type:'mouseWheel',x:p.scroll.x,y:p.scroll.y,deltaX:0,deltaY:p.scroll.delta});
  if(p.hover)await input('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
  return p;
 },p=>p.clickable,'Visible enabled control '+JSON.stringify(spec));
 const stable=await stableHoverPoint({initial,measure:p=>obs(locate,spec,p),move:p=>input('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y})});
 assertFinalStablePoint(stable,await obs(locate,spec,stable.point));
 const {x,y}=stable.point;
 for(const type of ['mousePressed','mouseReleased'])await input('dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
 result.input.push({pid:owner.pid,selector:spec,x,y});save();
}
const btn=(text,selector='button')=>click({selector,text});
async function textAt(selector,part){return until(()=>obs(s=>document.querySelector(s)?.innerText??'',selector),value=>value.includes(part),'Visible '+part);}
async function screenshot(name){
 await guard();
 const file=join(evidence,name+'.png');await app.screenshot(file);
 result.shots.push({name,sha256:sha(file)});save();
}
const readOnlyNames=new Set(['agentTasks.list','botConfig.workTypes','botConfig.templates','botTeams.list','botTeams.team',
 'botWorks.get','botWorks.list','botWorks.planningStatus','botWorks.launchHistory','botPlans.current','botNativeProfile.status','projects.list','projects.get']);
async function readOnly(name,...args){assert(readOnlyNames.has(name));await guard();return app.invoke(name,...args);}
async function start(name){
 const wrapper=realpathSync(join(root,'launch.sh'));
 app=await openElectron({userData,executable:wrapper,cwd:repo,inspectMain:true,env:guardedEnv});
 owner=who(app.processId);assert.equal(owner.state,'running');
 target=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
 dbIdentity=identity(database);
 const launch=await app.mainEvaluate(expression(targetId=>{
  const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
  return {pid:process.pid,exe:process.execPath,home:process.env.HOME,cli:process.env.SMARTDD_CLI_HOME,userData:E.app.getPath('userData'),
   packaged:E.app.isPackaged,url:E.webContents.fromDevToolsTargetId(targetId)?.getURL(),
   switches:process.argv.filter(a=>/^--(?:proxy|host-resolver|remote-debugging)/.test(a)),updateDisabled:process.env.DISABLE_AUTOUPDATER,
   displays:E.screen.getAllDisplays().map(d=>d.bounds),windows:E.BaseWindow.getAllWindows().map(w=>({visible:w.isVisible(),bounds:w.getBounds()}))};
 },target),{label:'a005-verified-private-instance',synchronous:true});
 assert.equal(launch.pid,owner.pid);assert.equal(realpathSync(launch.exe),exe);assert.equal(launch.home,home);assert.equal(launch.cli,cli);
 assert.equal(launch.userData,userData);assert.equal(launch.packaged,true);assert.equal(launch.url,trusted);assert.equal(launch.updateDisabled,'1');
 assert(launch.switches.includes('--proxy-server=http://127.0.0.1:1'));
 assert(launch.switches.includes('--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'));
 assert(launch.switches.includes('--remote-debugging-address=127.0.0.1'));
 const port=Number(launch.switches.find(a=>a.startsWith('--remote-debugging-port='))?.split('=')[1]);
 assert(Number.isSafeInteger(port)&&port>1024);
 assert(launch.windows.some(w=>w.visible&&launch.displays.some(d=>w.bounds.x<d.x+d.width&&d.x<w.bounds.x+w.bounds.width&&w.bounds.y<d.y+d.height&&d.y<w.bounds.y+w.bounds.height)));
 current={name,owner,port,target,dbIdentity,launch,http:[]};result.sessions.push(current);save();
 console.log('ACTUAL',JSON.stringify({name,pid:owner.pid,port,target,root,launch:launch.windows}));
 await guard();await app.cdp('Network.enable');
 app.onCDP('Network.requestWillBeSent',event=>{
  const u=new URL(event.request.url);
  if(u.protocol==='http:'||u.protocol==='https:')current.http.push({origin:u.origin,method:event.request.method});
 });
 await app.waitFor('Boolean(document.querySelector("[data-testid=nav-home]") && window.electronAPI)',12000);
}
const closedPort=port=>new Promise((resolve,reject)=>{
 const s=createConnection({host:'127.0.0.1',port});
 s.setTimeout(2000,()=>{s.destroy();reject(Error('Port close audit timed out'));});
 s.on('connect',()=>{s.destroy();reject(Error('Original debug port still listening'));});
 s.on('error',error=>error.code==='ECONNREFUSED'?resolve(error.code):reject(error));
});
async function stop(){
 if(!app)return;
 const a=app, session=current, pid=a.processId;
 try{
  assert(session);await guard();
  const tasks=await readOnly('agentTasks.list');
  assert.equal(tasks.filter(t=>['working','waiting'].includes(t.status)).length,0,'Never confirm native quit against active task');
  session.quit=await a.mainEvaluate(expression(owned=>{
   const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
   if(E.app.getPath('userData')!==owned)throw Error('Wrong own test instance');
   setTimeout(()=>E.app.quit(),80);return true;
  },userData),{label:'a005-quit-only-owned-instance',synchronous:true});
  session.exit=await a.waitForExit(25000);
  assert.deepEqual(session.exit,{pid,code:0,signal:null});
 }finally{
  writeFileSync(join(evidence,'instance-'+pid+'.log'),a.logs(),{mode:0o600});
  const targetErrors=a.rendererErrors;
  await a.close();
  app=undefined;
  if(session){
   session.rendererErrors=targetErrors;
   session.processAfter=who(pid);
   assert.equal(session.processAfter.state,'stopped');
   session.portAfter=await closedPort(session.port);assert.equal(session.portAfter,'ECONNREFUSED');
   session.noWal=!existsSync(database+'-wal')&&!existsSync(database+'-shm');
   assert(session.noWal);
   assert.deepEqual(session.http,[]);
   save();
  }
  current=undefined;
 }
}

const lib='[data-testid="bot-library"]',teamPanel='[data-testid="project-bots"]',
 group='[data-testid="bot-group"]',draftPanel='[data-testid="bot-work-draft"]',requirement='[data-testid="bot-requirement-card"]';
const planPane=group+' .wy-bot-work-pane',probe='[data-testid="bot-native-profile-probe"]';
const projectName='A005 隔离轻量文档试验';
const workerName='A005 私有文档负责人',teamName='A005 单负责人文档团队',workType='A005 非代码文档文字校对';
const title='A005 修订一页本地工作说明';
const scopeText='仅修订本 Work 私有文档的单处文字。原确认事实为“书架数量：7 件”。禁止任何源码、项目文件或外部系统写入。';
const ac='结果段落精确写为“书架数量：7 件”，其余范围保持原 B。';
const exactModel={kind:'profile',profileId:seed.profileId,model:seed.model,effort:seed.effort};
const label=(name,tag)=>({selector:'.wy-bot-fields '+tag,label:name});
const tab=(text,name)=>btn(text,'[role="tablist"][aria-label='+JSON.stringify(name)+'] [role="tab"]');
async function enter(spec,value){
 await click(spec);
 const field=()=>obs((s,label)=>{
   const e=document.activeElement;
   return (e instanceof HTMLInputElement||e instanceof HTMLTextAreaElement)&&e.matches(s)&&
      (!label||e.closest('label')?.querySelector(':scope > span')?.textContent===label)?e.value:null;
 },spec.selector,spec.label);
 assert.equal(await field(),'');
 await input('insertText',{text:value});
 assert.equal(await field(),value);
 result.input.push({pid:owner.pid,kind:'insertText',selector:spec,len:value.length});save();
}
async function key(key,code,virtual,text){
 const params={key,code,windowsVirtualKeyCode:virtual};
 await input('dispatchKeyEvent',{...params,type:text?'keyDown':'rawKeyDown',...(text?{text,unmodifiedText:text}:{})});
 await input('dispatchKeyEvent',{...params,type:'keyUp'});
 result.input.push({pid:owner.pid,kind:'keyboard',key,code});save();
}
async function select(spec,chosen){
 const read=()=>obs((s,label)=>{
  const opts=[...document.querySelectorAll(s)].filter(e=>!label||e.closest('label')?.querySelector(':scope > span')?.textContent===label);
  if(opts.length!==1)return null;
  const val=opts[0];return {value:val.value,index:val.selectedIndex,focused:document.activeElement===val,
   options:[...val.options].map(o=>({value:o.value,text:o.text,disabled:o.disabled}))};
 },spec.selector,spec.label);
 const prev=await until(read,v=>v?.options.some(o=>o.value===chosen.value||o.text===chosen.text),'Select exact custom value');
 const index=prev.options.findIndex(o=>o.value===chosen.value||o.text===chosen.text),targetOption=prev.options[index];
 assert(targetOption&&!targetOption.disabled);
 if(targetOption.value===prev.value)return targetOption;
 for(let n=0;n<64&&!(await read())?.focused;n++)await key('Tab','Tab',9);
 assert((await read()).focused,'Bind selection to the exact live focused control');
 const before=await read();
 let prefix=targetOption.text;
 for(let n=1;n<=targetOption.text.length;n++){
   const p=targetOption.text.slice(0,n);if(before.options.filter(o=>o.text.startsWith(p)).length===1){prefix=p;break;}
 }
 for(const c of Array.from(prefix))await input('dispatchKeyEvent',{type:'char',key:c,text:c});
 await until(read,v=>v?.value===targetOption.value,'committed exact closed select '+targetOption.text,2600);
 result.input.push({pid:owner.pid,kind:'select-type-ahead',target:spec,value:targetOption.value});save();
 await key('Tab','Tab',9);
 return targetOption;
}
const projectRows='[data-testid="sidebar-project"]';
const projectRow=id=>projectRows+'[data-project-id='+JSON.stringify(id)+']';
const absentOps=async({projectId,teamId,groupId,workId})=>{
 const scope={projectId,teamId,workId,origin:{kind:'group',groupId}};
 assert.deepEqual(await readOnly('agentTasks.list'),[]);
 assert.deepEqual(await readOnly('botWorks.launchHistory',scope),[]);
 const plan=await readOnly('botPlans.current',{projectId,teamId,workId});
 assert.equal(plan.candidate,null);assert.equal(plan.latest,null);
 const work=await readOnly('botWorks.get',scope);
 assert.equal(work.run,null);
 return {scope,work};
};

async function configure(){
 if(!resume){
 await click({selector:'[data-testid="nav-home"]'});
 await click({selector:'[data-testid="sidebar-new-project"]'});
 await btn('新建项目','[role="menuitem"]');
 await enter({selector:'#project-name'},projectName);
 await enter({selector:'#project-dir'},project);
 await btn('创建','[role="dialog"] button');
 }
 const all=await until(()=>readOnly('projects.list',{includeArchived:false}),xs=>xs.some(p=>p.name===projectName),'actual standalone project created');
 const projectId=all.find(p=>p.name===projectName).id;
 if(resume)assert.equal(projectId,preflight.projects[0].id);
 const p=await readOnly('projects.get',projectId);
 assert(p.dirs.some(x=>x.path===project));
 if(!resume)await screenshot('01-real-independent-project');
 await click({selector:'[data-testid="nav-bots"]'});
 await textAt(lib,'Bots');await btn('新建 Bot',lib+' header button');
 await enter(label('名称','input'),workerName);
 await enter(label('职责简介','textarea'),'单人修订轻量私有文档，逐条核对已确认的验收条件。');
 await enter(label('角色标签','input'),'lead');
 if(!resume){
  await enter({selector:'[aria-label="新工作类型"]'},workType);
  await btn('添加',lib+' .wy-bot-inline button');
 }else{
  await click({selector:lib+' .wy-bot-check-grid label',text:workType});
 }
 const found=await until(()=>readOnly('botConfig.workTypes'),r=>r.some(t=>t.name===workType),'custom non-code document Work type');
 await tab('身份与职责','Bot 配置');
 await enter(label('SOUL.md · 身份与专业原则','textarea'),'遵守原需求，只有真实验收后才标记交付。');
 await enter(label('Scope · 职责、边界与交付','textarea'),scopeText);
 await tab('工作规范','Bot 配置');
 await enter(label('SOP.md · 工作步骤与协作规范','textarea'),'核对准确原需求，形成单一小修改，自验并保留原成果版本。若有额外独立审核，保持其原门禁。');
 await tab('模型与 Skills','Bot 配置');
 const explicit=await select(label('本机 Agent / Profile','select'),{value:seed.profileId});
 assert(explicit.text.includes(seed.profileName));
 await enter({selector:'[aria-label="目标模型"]'},seed.model);
 await enter({selector:'[aria-label="目标推理档位"]'},seed.effort);
 const expectedText='原供应商目标 offering 未确认可用：'+seed.model;
 const profile=await until(()=>readOnly('botNativeProfile.status',exactModel),v=>v.state==='unavailable'&&v.detail===expectedText,'exact bound profile lacks verified offering');
 assert.equal(profile.proofDigest,null);assert.equal(profile.requestId,null);
 await textAt(probe,expectedText);
 assert(!await obs(s=>[...(document.querySelector(s)?.querySelectorAll('button')??[])].some(b=>b.textContent?.includes('确认实际调用')),probe));
 await screenshot('02-actual-explicit-profile-model-effort-and-native-entry');
 await btn('创建 Bot','.wy-bot-save button');
 await textAt(lib+' .wy-bot-detail h2',workerName);
 const worker=await until(async()=> (await readOnly('botConfig.templates',{includeArchived:true})).find(t=>t.revision.config.name===workerName),Boolean,'actual explicit Bot template saved');
 assert.equal(worker.origin.kind,'local');
 assert.deepEqual(worker.revision.config.model,exactModel);assert.deepEqual(worker.revision.config.roleKeys,['lead']);
 assert.deepEqual(worker.revision.config.skills,[]);
 const typeId=found.find(x=>x.name===workType).id;
 assert.deepEqual(worker.revision.config.workTypeIds,[typeId]);

 await click({selector:'[data-testid="nav-home"]'});
 await click({selector:projectRow(projectId)+' [data-testid="sidebar-project-team"]'});
 await textAt('main','创建项目数字员工团队');
 await select({selector:'.wy-bot-field select',label:'来源'},{value:'custom'});
 await enter(label('团队名称','input'),teamName);
 await enter(label('团队说明','textarea'),'仅一名负责人。已确认范围内可自验小文档，独立审核规则仍由宿主保留。');
 await click({selector:'.wy-bot-picker .wy-bot-select-row button',text:'添加',ancestor:'.wy-bot-select-row',ancestorChild:'strong',ancestorChildText:workerName});
 await textAt('main','已选成员（1）');
 await btn('保存团队模板','.wy-bot-save button');
 await textAt(teamPanel,teamName);
 const teams=await readOnly('botTeams.list',{projectId,includeArchived:true});
 const chosen=teams.find(t=>t.name===teamName);assert(chosen);
 const team=await readOnly('botTeams.team',{projectId,teamId:chosen.id});
 assert.equal(team.members.length,1);
 const member=team.members[0];
 assert.equal(team.leadInstanceId,member.id);
 assert.equal(member.templateId,worker.id);
 assert.deepEqual(member.revision.config.model,exactModel);
 assert.equal(member.revision.review.kind,'none');
 assert(team.ruleRevision.rules.rules.every(rule=>!rule.enabled));
 await screenshot('03-actual-single-lead-and-own-project-member');
 step('Created actual normal project in UI and saved one-member independent configuration',{projectId,templateId:worker.id,memberId:member.id,
  teamId:team.id,groupId:team.groupId,typeId,model:exactModel,profile,review:member.revision.review});
 return {projectId,team,member,typeId,directoryId:p.dirs.find(x=>x.path===project).id};
}
async function reopenSingleLead(){
 const projectId=preflight.projects[0].id,existing=preflight.teams[0];
 const p=await readOnly('projects.get',projectId);
 const team=await readOnly('botTeams.team',{projectId,teamId:existing.id});
 const member=team.members[0];
 assert.equal(team.members.length,1);
 assert.equal(team.leadInstanceId,member.id);
 assert.equal(member.templateId,preflight.templateIds[0].id);
 assert.deepEqual(member.revision.config.model,exactModel);
 assert.equal(member.revision.review.kind,'none');
 assert(team.ruleRevision.rules.rules.every(rule=>!rule.enabled));
 const typeId=(await readOnly('botConfig.workTypes')).find(x=>x.name===workType).id;
 assert.deepEqual(member.revision.config.workTypeIds,[typeId]);
 const where=await readOnly('botNativeProfile.status',exactModel);
 assert.equal(where.state,'unavailable');assert.equal(where.detail,'原供应商目标 offering 未确认可用：'+seed.model);
 assert.equal(where.requestId,null);assert.equal(where.proofDigest,null);
 await click({selector:'[data-testid="nav-home"]'});
 await click({selector:projectRow(projectId)+' [data-testid="sidebar-project-team"]'});
 await textAt(group,teamName);
 await btn('管理团队',group+' header button');
 await textAt(teamPanel,teamName);await textAt(teamPanel,'1 位成员');
 await screenshot('03-actual-single-lead-and-own-project-member');
 step('Cold open real project team; original single lead/template and explicit model binding retained',{projectId,teamId:team.id,groupId:team.groupId,memberId:member.id,templateId:member.templateId,typeId,model:exactModel,nativeCardStatus:where});
 return {projectId,team,member,typeId,directoryId:p.dirs.find(x=>x.path===project).id};
}
async function confirmScope(config){
 await btn('打开团队群',teamPanel+' button');await textAt(group,teamName);
 await btn('新建 Work',group+' header button');
 await enter({selector:draftPanel+' input[placeholder="例如：完善工作流中的任务提醒"]'},title);
 const directory=await select({selector:draftPanel+' select',label:'项目工作目录'},{text:project});
 const type=await select({selector:draftPanel+' select',label:'工作类型'},{text:workType});
 assert.equal(directory.value,config.directoryId);assert.equal(type.value,config.typeId);
 await enter({selector:draftPanel+' textarea'},scopeText);
 await enter({selector:draftPanel+' [aria-label="验收条件 1"]'},ac);
 await btn('保存需求草稿',draftPanel+' button');await textAt(requirement,title);
 const workScope={projectId:config.projectId,teamId:config.team.id};
 const draft=await until(async()=>(await readOnly('botWorks.list',workScope)).find(w=>w.requirement.title===title),x=>x?.state==='draft','actual new independent lightweight draft exists once');
 assert.equal(draft.requirement.number,1);assert.deepEqual(draft.requirement.acceptanceCriteria,[{id:'AC1',description:ac}]);
 assert.equal(draft.requirement.markdown,scopeText);assert.equal(draft.requirement.workTypeId,config.typeId);
 await btn('确认此需求版本',requirement+' button');await textAt(requirement,'需求已确认');
 const identity={...workScope,groupId:config.team.groupId,workId:draft.id};
 const {scope,work}=await absentOps(identity);
 assert.equal(work.state,'confirmed');assert.equal(work.confirmation.actorRef,'local-user');
 assert.equal(work.confirmation.revisionId,draft.requirement.id);assert.equal(work.confirmation.requirementDigest,draft.requirement.digest);
 const pre=await readOnly('botWorks.planningStatus',scope);
 assert.equal(pre.state,'blocked');assert.equal(pre.taskId,null);assert.equal(pre.originalTurn,null);
 assert.equal(pre.checks.find(x=>x.key==='profile').state,'verified');
 assert.equal(pre.checks.find(x=>x.key==='role-and-access').state,'blocked');
 const explanation=pre.checks.find(x=>x.key==='role-and-access').detail;
 assert(explanation.includes('原供应商目标 offering 未确认可用：'+seed.model));
 await textAt(planPane,explanation);
 await screenshot('04-actual-v1-confirmed-bound-profile-and-role-preflight');
 await btn('由负责人准备计划',planPane+' button');
 const after=await until(()=>readOnly('botWorks.planningStatus',scope),value=>JSON.stringify(value)===JSON.stringify(pre),'actual attempted UI role gate remains exact');
 assert.deepEqual(after,pre);
 assert.deepEqual((await absentOps(identity)).work,work);
 await screenshot('05-real-plan-action-owned-profile-no-launch');
 step('Confirmed exact lightweight Work and real preparation actor is blocked on the explicit bound profile contract',{identity,work,before:pre,after});
 return {identity,work,configuration:config};
}
function verifyClosedReport(a,out){
 assert.deepEqual(a.productionCounts,preflight.productionCounts);
 assert(a.zeroCredentials);assert.equal(a.projectMarkerSha256,projectMarker);
 assert.equal(a.projects.length,1);assert.deepEqual(a.projects[0],{id:out.identity.projectId,name:projectName});
 assert.equal(a.teams.length,1);assert.equal(a.teams[0].id,out.identity.teamId);assert.equal(a.teams[0].lead_instance_id,out.configuration.member.id);
 assert.equal(a.members.length,1);assert.equal(a.members[0].id,out.configuration.member.id);
 assert.equal(a.work.length,1);assert.equal(a.work[0].id,out.identity.workId);assert.equal(a.work[0].state,'confirmed');
 assert.equal(a.confirmations.length,1);assert.equal(a.confirmations[0].id,out.work.confirmation.id);
 assert.equal(a.confirmations[0].requirement_digest,out.work.requirement.digest);
 assert(!a.events.some(x=>x.work_run_id||/launch-|admission|task|delivery/.test(x.kind)));
}
save();
try{
 await start('current-packaged-standalone-light-document');
 await guard();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});current.focusEmulated=true;save();
 const config=workOnly?await reopenSingleLead():await configure();
 const out=await confirmScope(config);
 await guard();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});current.focusEmulated=false;
 await stop();
 const closed=inspect();verifyClosedReport(closed,out);saveJSON('closed',closed);
 result.status='passed-observed-preparation-e';
}catch(error){
 result.status='failed-observed-e';result.failure={message:String(error),stack:error.stack};
 if(app&&current)try{await screenshot(workOnly?'work-failure':resume?'resume-failure':'failure');}catch(e){result.screenshotError=String(e);}
 throw error;
}finally{
 if(app){
   if(current?.focusEmulated)try{await guard();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});current.focusEmulated=false;}catch(e){result.restoreError=String(e);}
   try{await stop();}catch(e){result.cleanupError=String(e);process.exitCode=1;}
 }
 result.finishedAt=new Date().toISOString();save();
}
