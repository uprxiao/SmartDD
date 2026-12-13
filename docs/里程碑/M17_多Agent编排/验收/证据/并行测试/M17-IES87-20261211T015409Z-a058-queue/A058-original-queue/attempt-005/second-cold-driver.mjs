import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {execFileSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {appendFileSync,existsSync,readFileSync,readdirSync,lstatSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {createConnection} from 'node:net';
import {dirname,join,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {localInventory} from './restart-inventory.ts';
import {createRestartFixture} from './cold-one-shot-gate.mjs';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './geometry.mjs';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.match(root,/^\/private\/tmp\/willyou-a005-workflow\.[A-Za-z0-9]+$/);
const packageRound='/private/tmp/willyou-writer-cold.H2MDIKMu';
const source=join(packageRound,'build-source');
const verificationFile=join(packageRound,'package-verified.json');
const manifest=JSON.parse(readFileSync(verificationFile));
const appPath=join(packageRound,'package/mac-arm64/WillYou.app');
const verified={commit:'8acea80a7f27a85499dd20c9b18f88c815c0c067',appPath,asarSha256:manifest.after,
  native:Object.fromEntries(Object.entries(manifest.native).map(([key,value])=>[key,value.after]))};
const appExe=realpathSync(join(verified.appPath,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(verified.appPath,'Contents/Resources/app.asar'));
const processIdentity=realpathSync(join(verified.appPath,'Contents/Resources/native/willyou-process-identity'));
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const asarDigest='437e07bc53030e2697f1a392e908fe3b0e26f8a0e8dd230822b0494d56fcf2ba';
const executableDigest='5bb74c10cfc702b6faf17abdf0b26ac22620bb92c98c62a687e5472a10c3e40d';
const trusted=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const evidence=join(root,'evidence');
const group='[data-testid="bot-group"]';
const messages='[data-testid="bot-group-messages"]';
const draftPanel='[data-testid="bot-work-draft"]';
const requirement='[data-testid="bot-requirement-card"]';
const planPane=group+' .wy-bot-work-pane';
const library='[data-testid="bot-library"]';
const projectBots='[data-testid="project-bots"]';
const navHome='[data-testid="nav-home"]';
const projectName='A005 当前实包隔离文档';
const teamName='A005 当前实包单负责人';
const memberName='A005 当前实包文档负责人';
const workType='A005 私有非代码文档校对';
const workTitle='A005 单人修订书架清点说明';
const fact='书架数量：7 件';
const question='普通问答，只需概述这一条原信息：已确认书架数量为 7 件。请简短说明原信息，不创建独立工作，不提交计划或执行任务。';
const request='只修订当前 Work 的私有说明文档，禁止修改任何项目文件、源码或外部系统。原稿“书架数量：5 件”仅作背景，确认只将说明中的准确数量写成“书架数量：7 件”。按一项轻量非代码文档直派，同一负责人作者自验；按宿主真实版本和工作权限，必要门禁应保留，未触发的独立审核无需创建。请先制定精确单节点计划，其正式文档成果含 results/结果段与原 AC1 的确定性文本验证。';
const acceptance='正式说明结果段落必须有准确文本“书架数量：7 件”，且不包含旧数量；只写 Work 私有成果，本项目文件保持原样。';
const mdField={selector:draftPanel+' textarea',label:'需求正文（Markdown）'};
const readMethods=new Set(['projects.list','projects.get','agentTasks.list','botConfig.workTypes','botConfig.templates','botTeams.list','botTeams.team',
  'botNativeProfile.status','botGroup.list','botWorks.get','botWorks.list','botWorks.planningStatus','botWorks.launchHistory',
  'botPlans.current','botControls.admissions','botExecution.attempts','botExecution.artifacts','botExecution.artifact','botExecution.artifactQuality','botExecution.deliveryReadiness']);
const pieces={
  app:(targetId)=>{
    const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
    const wc=E.webContents.fromDevToolsTargetId(targetId);
    const contains=view=>view instanceof E.WebContentsView&&view.webContents===wc||view.children.some(contains);
    return {pid:process.pid,exe:process.execPath,userData:E.app.getPath('userData'),home:process.env.HOME,cli:process.env.SMARTDD_CLI_HOME,
      packaged:E.app.isPackaged,url:wc?.getURL(),argv:process.argv.filter(a=>a.startsWith('--remote-debugging-')),
      displays:E.screen.getAllDisplays().map(d=>d.bounds),windows:E.BaseWindow.getAllWindows().filter(w=>!w.isDestroyed()&&contains(w.contentView))
      .map(w=>({visible:w.isVisible(),bounds:w.getBounds()}))};
  },
  active:(selector)=>{
    const field=document.activeElement;
    return (field instanceof HTMLInputElement||field instanceof HTMLTextAreaElement)&&field.matches(selector)?field.value:null;
  },
  options:(selector,label)=>{
    const items=[...document.querySelectorAll(selector)].filter(node=>node.closest('label')?.querySelector(':scope > span')?.textContent===label);
    if(items.length!==1)return null;
    const select=items[0];
    return {value:select.value,focused:document.activeElement===select,options:[...select.options].map(option=>({value:option.value,text:option.text,disabled:option.disabled}))};
  },
  text:selector=>document.querySelector(selector)?.innerText??'',
  quit:expected=>{
    const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
    if(E.app.getPath('userData')!==expected)throw Error('Unexpected App userData while quitting');
    setTimeout(()=>E.app.quit(),80);
    return true;
  },
};
const hex=/^[0-9a-f]{64}$/;
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const build={commit:verified.commit,asarSha256:asarDigest,executableSha256:executableDigest,verificationSha256:sha(verificationFile)};
const save=(name,value,flag='w')=>writeFileSync(join(evidence,name+'.json'),JSON.stringify(value,null,2)+'\n',{mode:0o600,flag});
const sameSet=(a,b)=>assert.deepEqual([...a].sort(),[...b].sort());
assert.equal(verified.asarSha256,asarDigest);
assert.equal(sha(asar),asarDigest);
assert.equal(sha(appExe),executableDigest);
assert.equal(sha(processIdentity),verified.native['native/willyou-process-identity']);

if(process.argv[2]==='--offline') {
  const examples=[
    expression(locate,{selector:messages+' button',text:'普通问答'}),
    expression(pieces.app,'target'), expression(pieces.active,'input'), expression(pieces.options,'select','工作类型'),
    expression(pieces.text,planPane),expression(pieces.quit,'/unused/offline')
  ];
  assert.equal(examples.length,6);
  assert(examples.every(s=>typeof new Function('return '+s)==='function'));
  save('offline-runtime',{mode:'offline',build,source,appExe,processIdentity,serializedSyntaxChecks:examples.length,
    exactOrdinaryTextSha:createHash('sha256').update(question).digest('hex'),exactNoteTextSha:createHash('sha256').update(request).digest('hex'),
    actualAppStarted:false,actualProviderCalls:0,openedDatabase:false},'wx');
  console.log(JSON.stringify({build,serializedSyntaxChecks:examples.length,actualAppStarted:false}));
  process.exit(0);
}
const phase=process.argv[2];
assert(['--before-exit','--cold'].includes(phase));
const qualifying=phase==='--qualify';
const runtime=realpathSync(join(root,'runtime'));
const handoffPath=join(root,'handoff.json');
const handoff=qualifying?{}:JSON.parse(readFileSync(handoffPath,'utf8'));
const physicalChild=(path)=>{
  assert.equal(realpathSync(path),path);
  assert(relative(runtime,path)!==''&&path.startsWith(runtime+'/'));
  return path;
};
const home=physicalChild(join(runtime,'home')),userData=physicalChild(join(runtime,'userData')),tmp=physicalChild(join(runtime,'tmp'));
const cli=home,dbFile=join(userData,'smartdd.db'),project=physicalChild(join(runtime,'project'));
const modelId='claude-opus-5-5';
const effort='high';
let model=qualifying?null:{kind:'profile',profileId:handoff.profileId,model:modelId,effort};
if(model)assert(uuid.test(model.profileId)&&hex.test(handoff.proofDigest));
assert(Object.keys(process.env).every(key=>['PATH','HOME','TMPDIR','LANG','LC_ALL','__CF_USER_TEXT_ENCODING'].includes(key)));
assert.equal(process.env.HOME,home);
assert.equal(process.env.TMPDIR,tmp);
const {openElectron,pause}=await import(pathToFileURL(join(source,'scripts/lib/electron-harness.mjs')).href);
const identity=p=>{const stat=statSync(p);return {device:stat.dev,inode:stat.ino};};
let dataIdentity;
const nativeIdentity=pid=>JSON.parse(execFileSync(processIdentity,[String(pid)],{encoding:'utf8',timeout:4000}));
function projectFiles(directory=project){
  const records=[];
  function visit(base){
    for(const item of readdirSync(base).sort()){
      const path=join(base,item),identity=lstatSync(path);
      assert(!identity.isSymbolicLink()&&(identity.isDirectory()||identity.isFile()),'The isolated synthetic project contains an unexpected path');
      if(identity.isDirectory())visit(path);
      else{
        assert(records.length<128&&identity.size<=1024*1024,'This small synthetic project exceeded the fixture boundary');
        records.push([relative(project,path),sha(path)]);
      }
    }
  }
  visit(directory);
  return records;
}
const projectBefore=projectFiles();
const result={caseId:'M17-A058',build,runtime,phase,model,stage:'starting',inputs:[],steps:[],screens:[],startedAt:new Date().toISOString()};
const resultName='second-cold-result';
save(resultName,result,'wx');
let app, owner, target, switchPort, backgroundFocus=false;
const keep=()=>save(resultName,result);
function milestone(name,data){result.stage=name;result.steps.push({name,data});keep();console.log(name);}
async function guard(){
  assert(app&&owner&&target);
  assert.equal(app.processId,owner.pid);
  assert.deepEqual(nativeIdentity(owner.pid),owner);
  assert.deepEqual(identity(dbFile),dataIdentity);
  const {targetInfo:picked}=await app.cdp('Target.getTargetInfo');
  assert.equal(picked.targetId,target); assert.equal(picked.type,'page');assert.equal(picked.url,trusted);
}
async function obs(fn,...args){await guard();return app.evaluate(expression(fn,...args));}
async function input(name,payload){await guard();return app.cdp('Input.'+name,payload);}
async function inspect(name,...args){assert(readMethods.has(name),'Only allowlisted observation RPC');await guard();return app.invoke(name,...args);}
async function until(read,done,label,ms=12000,reject=()=>false){
  const end=Date.now()+ms;
  let latest;
  while(Date.now()<end){
    latest=await read();
    if(done(latest))return latest;
    if(reject(latest))throw Error(label+' ended with a blocking or terminal result; preserving original receipt.');
    await pause(120);
  }
  throw Error(label+' timed out; preserving original key without resending.');
}
async function text(selector,part){return until(()=>obs(pieces.text,selector),value=>value.includes(part),'text '+part);}
async function shot(name){
  await guard();
  const path=join(evidence,name+'.png');await app.screenshot(path);
  result.screens.push({path,sha256:sha(path)});keep();
}
async function click(spec){
  const first=await until(async()=>{
    const p=await obs(locate,spec);
    if(!p.clickable&&p.scroll)await input('dispatchMouseEvent',{type:'mouseWheel',x:p.scroll.x,y:p.scroll.y,deltaX:0,deltaY:p.scroll.delta});
    if(p.hover)await input('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
    return p;
  },p=>p.clickable,'visible exact control '+JSON.stringify(spec));
  const picked=await stableHoverPoint({initial:first,measure:p=>obs(locate,spec,p),move:p=>input('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y})});
  assertFinalStablePoint(picked,await obs(locate,spec,picked.point));
  const {x,y}=picked.point;
  for(const type of ['mousePressed','mouseReleased'])await input('dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
  result.inputs.push({kind:'click',spec,x,y,pid:owner.pid});keep();
}
const button=(label,selector='button')=>click({selector,text:label});
const tab=(label,title)=>button(label,'[role="tablist"][aria-label='+JSON.stringify(title)+'] [role="tab"]');
const field=(label,tag)=>({selector:'.wy-bot-fields '+tag,label});
async function fill(spec,value){
  await click(spec);
  assert.equal(await obs(pieces.active,spec.selector),'');
  await input('insertText',{text:value});
  assert.equal(await obs(pieces.active,spec.selector),value);
  result.inputs.push({kind:'insertText',spec,characters:value.length,pid:owner.pid});keep();
}
async function pressTab(){
  const args={key:'Tab',code:'Tab',windowsVirtualKeyCode:9};
  await input('dispatchKeyEvent',{...args,type:'rawKeyDown'}); await input('dispatchKeyEvent',{...args,type:'keyUp'});
}
async function select({selector,label},targetValue){
  const read=()=>obs(pieces.options,selector,label);
  const prior=await until(read,v=>v?.options.some(o=>o.value===targetValue&&!o.disabled),'approved select option');
  if(prior.value===targetValue)return;
  for(let i=0;i<64&&!(await read())?.focused;i++)await pressTab();
  assert.equal((await read()).focused,true);
  const selected=prior.options.find(o=>o.value===targetValue);
  let prefix=selected.text;
  for(let n=1;n<=selected.text.length;n++){
    const s=selected.text.slice(0,n);
    if(prior.options.filter(o=>o.text.startsWith(s)).length===1){prefix=s;break;}
  }
  for(const character of Array.from(prefix))await input('dispatchKeyEvent',{type:'char',key:character,text:character});
  await until(read,v=>v?.value===targetValue,'same option selected through keyboard',4000);
  result.inputs.push({kind:'select',label,value:targetValue,pid:owner.pid});keep();await pressTab();
}
const row=id=>'[data-testid="sidebar-project"][data-project-id='+JSON.stringify(id)+'] [data-testid="sidebar-project-team"]';
async function openProject(id){await click({selector:navHome});await click({selector:row(id)});}

async function checkProfile(){
  const status=await inspect('botNativeProfile.status',model);
  milestone('original-managed-role-qualification',status);
  assert.equal(status.state,'verified','Connection SSE and managed role qualification are distinct live gates');
  assert(uuid.test(status.requestId)&&hex.test(status.proofDigest));
  if(handoff.proofDigest)assert.equal(status.proofDigest,handoff.proofDigest);
}
async function getOrConfigureOwner(){
  if(handoff.teamId){
    await openProject(handoff.projectId);
    return {projectId:handoff.projectId,teamId:handoff.teamId,directoryId:handoff.directoryId,workTypeId:handoff.workTypeId};
  }
  let saved=(await inspect('projects.list',{includeArchived:false})).find(p=>p.name===projectName);
  if(!saved){
  await click({selector:navHome}); await click({selector:'[data-testid="sidebar-new-project"]'});
  await button('新建项目','[role="menuitem"]');
  await fill({selector:'#project-name'},projectName);
  await fill({selector:'#project-dir'},project);
  await button('创建','[role="dialog"] button');
  saved=await until(async()=>(await inspect('projects.list',{includeArchived:false})).find(p=>p.name===projectName),Boolean,'new owned project');
  }
  const projectId=saved.id;
  const directoryId=(await inspect('projects.get',projectId)).dirs.find(dir=>dir.path===project)?.id;
  assert(uuid.test(directoryId));

  let type=(await inspect('botConfig.workTypes')).find(item=>item.name===workType);
  let template=(await inspect('botConfig.templates',{includeArchived:true})).find(t=>t.revision.config.name===memberName);
  if(!template){
  await click({selector:'[data-testid="nav-bots"]'});
  await button('新建 Bot',library+' header button');
  await fill(field('名称','input'),memberName);
  await fill(field('职责简介','textarea'),'负责普通概要问答和轻量非代码文档，保留正式验收证据。');
  await fill(field('角色标签','input'),'lead');
  if(!type){
    await fill({selector:'[aria-label="新工作类型"]'},workType);
    await button('添加',library+' .wy-bot-inline button');
    type=await until(async()=>(await inspect('botConfig.workTypes')).find(t=>t.name===workType),Boolean,'saved non-code work type');
  }else await click({selector:library+' .wy-bot-check-grid label',text:workType});
  await tab('身份与职责','Bot 配置');
  await fill(field('SOUL.md · 身份与专业原则','textarea'),'保留原授权、原验收及真实证据；无资格不发行。');
  await fill(field('Scope · 职责、边界与交付','textarea'),'仅答普通问题或执行来源已确认的轻量 Work 私有文档，禁止写项目或源码。');
  await tab('工作规范','Bot 配置');
  await fill(field('SOP.md · 工作步骤与协作规范','textarea'),'清晰小文档使用单步骤同负责人自验；逐条登记真实成果与验收；实证通过后按原回执交付。');
  await tab('模型与 Skills','Bot 配置');
  await select(field('本机 Agent / Profile','select'),model.profileId);
  await fill({selector:'[aria-label="目标模型"]'},model.model);
  if(model.effort!==null)await fill({selector:'[aria-label="目标推理档位"]'},model.effort);
  await text(library+' [data-testid="bot-native-profile-probe"]','真实原生角色');
  await button('创建 Bot','.wy-bot-save button');
  await text(library+' .wy-bot-detail h2',memberName);
  template=await until(async()=>(await inspect('botConfig.templates',{includeArchived:true})).find(t=>t.revision.config.name===memberName),Boolean,'saved scoped template');
  assert.deepEqual(template.revision.config.model,model);

  }
  assert(template&&type&&template.revision.config.workTypeIds.includes(type.id));
  assert.deepEqual(template.revision.config.model,model);
  const teams=await inspect('botTeams.list',{projectId,includeArchived:true});
  const original=teams.find(t=>t.name===teamName);
  if(original){
    await openProject(projectId);
    return {projectId,teamId:original.id,directoryId,workTypeId:type.id};
  }
  await openProject(projectId);await text('main','创建项目数字员工团队');
  await select({selector:'.wy-project-bots select',label:'来源'},'custom');
  await fill(field('团队名称','input'),teamName);
  await fill(field('团队说明','textarea'),'仅一名实际负责人，已核安全规则始终生效。');
  await click({selector:'.wy-bot-picker .wy-bot-select-row button',text:'添加',ancestor:'.wy-bot-select-row',ancestorChild:'strong',ancestorChildText:memberName});
  await text('main','已选成员（1）');
  await button('保存团队模板','.wy-bot-save button');
  await text(projectBots,teamName);
  const team=await until(async()=>(await inspect('botTeams.list',{projectId,includeArchived:true})).find(t=>t.name===teamName),Boolean,'actual single lead team');
  await button('打开团队群',projectBots+' button');
  return {projectId,teamId:team.id,directoryId,workTypeId:type.id};
}
async function groupQuestion(args,team){
  const scope={projectId:args.projectId,teamId:args.teamId,groupId:team.groupId};
  const teamScope={projectId:args.projectId,teamId:args.teamId};
  const workIds=async()=>(await inspect('botWorks.list',teamScope)).map(w=>w.id);
  const list=() => inspect('botGroup.list',scope);
  assert(!(await list()).items.some(item=>item.text===question),'Only one actual question send per fixture');
  const before=await workIds();
  await button('普通问答',messages+' button');
  await fill({selector:messages+' textarea[aria-label="给团队发消息"]'},question);
  await click({selector:messages+' button[aria-label="发送给团队"]'});
  const match=async()=>(await list()).items.find(m=>m.kind==='question'&&m.text===question);
  const first=await until(match,Boolean,'actual ordinary receipt');
  milestone('ordinary-original-receipt',{id:first.id,requestId:first.requestId,state:first.state});
  const read=async()=>{
    const entry=await match();
    return entry&&{id:entry.id,state:entry.state,turnState:entry.turnState,detail:entry.detail,workId:entry.workId,taskId:entry.taskId,turnId:entry.turnId,
      reply:entry.reply,recipient:entry.recipient};
  };
  const settled=await until(read,entry=>entry?.turnState==='completed'&&!!entry.reply?.text,'real ordinary reply',200000,
    entry=>entry&&['blocked','failed','unknown','interrupted','cancelled'].some(s=>entry.state===s||entry.turnState===s));
  assert.equal(settled.workId,null);
  assert(uuid.test(settled.taskId)&&uuid.test(settled.turnId));
  assert.equal(settled.recipient.id,team.leadInstanceId);
  assert.equal(settled.recipient.name,team.members[0].revision.config.name);
  assert.match(settled.reply.text,/书架|書架/);
  assert.match(settled.reply.text,/[7７七]/);
  sameSet(before,await workIds());
  await text(messages,'原会话回复预览');
  await shot('01-ordinary-reply');
  milestone('ordinary-reply-without-work-run',{id:settled.id,taskId:settled.taskId,turnId:settled.turnId,workId:settled.workId,visible:true});
}
async function newWork(args,team,{title=workTitle,stopAfterPrepare=false}={}){
  const {projectId,teamId,directoryId,workTypeId}=args, teamScope={projectId,teamId};
  const list=()=>inspect('botWorks.list',teamScope);
  let draft=(await list()).find(w=>w.requirement.title===title);
  if(draft){
    assert(draft.state==='draft'&&draft.confirmation===null);
    await focusWork(title);
  }else{
  await button('新建 Work',group+' header button');
  await fill({selector:draftPanel+' input[placeholder="例如：完善工作流中的任务提醒"]'},title);
  await select({selector:draftPanel+' select',label:'项目工作目录'},directoryId);
  await select({selector:draftPanel+' select',label:'工作类型'},workTypeId);
  await fill(mdField,request);
  await fill({selector:draftPanel+' [aria-label="验收条件 1"]'},acceptance);
  await button('保存需求草稿',draftPanel+' button');
  draft=await until(async()=>(await list()).find(w=>w.requirement.title===title),w=>w?.state==='draft','exact lightweight draft');
  }
  assert.equal(draft.directoryId,directoryId);
  assert.equal(draft.requirement.workTypeId,workTypeId);
  assert.equal(draft.requirement.markdown,request);
  assert.deepEqual(draft.requirement.acceptanceCriteria,[{id:'AC1',description:acceptance}]);
  assert.equal(draft.run,null);
  const basic={...teamScope,workId:draft.id}, scope={...basic,origin:{kind:'group',groupId:team.groupId}};
  const get=()=>inspect('botWorks.get',scope), history=()=>inspect('botWorks.launchHistory',scope);
  assert.deepEqual(await history(),[]);
  await button('确认此需求版本',requirement+' button');
  const confirmed=await until(get,w=>w.state==='confirmed','original requirement confirmation');
  assert.equal(confirmed.confirmation.revisionId,draft.requirement.id);
  assert.equal(confirmed.confirmation.requirementDigest,draft.requirement.digest);
  assert.equal(confirmed.run,null);
  await text(requirement,'需求已确认');if(!stopAfterPrepare)await shot('02-confirmed-original-scope');
  milestone('exact-confirmed-work',{title,id:draft.id,revision:confirmed.requirement.id,digest:confirmed.requirement.digest,confirmation:confirmed.confirmation.id});
  const preparation=()=>inspect('botWorks.planningStatus',scope);
  const initial=await preparation();
  milestone('actual-initial-preparation-gate',{state:initial.state,checks:initial.checks});
  const role=initial.checks.find(check=>check.key==='role-and-access');
  assert.equal(role?.state,'verified');
  assert.equal(initial.originalTurn,null);
  await button('由负责人准备计划',planPane+' button');
  const planRead=()=>inspect('botPlans.current',basic);
  let candidate;
  try{
    candidate=await until(planRead,x=>x.candidate?.state==='validated','actual lead submitted validated original plan',230000);
  }catch(error){
    const realPlan=await planRead();
    const originalPrep=await preparation();
    milestone('original-plan-unfinished',{originalTurn:originalPrep.originalTurn,latest:realPlan.latest?.state,diagnostics:realPlan.latest?.diagnostics});
    throw error;
  }
  assert.equal((await get()).run,null);
  const plan=candidate.candidate;
  const doc=plan.document;
  assert(doc&&hex.test(plan.digest));
  assert.equal(doc.stages.length,1);
  assert.equal(doc.entries.length,1);
  const [node]=doc.entries;
  assert.equal(node.kind,'task');
  assert.equal(node.ownerInstanceId,team.leadInstanceId);
  assert.equal(node.dependsOn.length,0);
  assert(doc.checks.length===0&&node.outputs.length>0&&node.outputs.every(o=>o.template.kind!=='implementation'));
  assert(!(node.access?.paths??[]).some(path=>path.operation==='write'));
  assert(node.validation.some(v=>v.criterionIds.includes('AC1')&&v.documentCheck?.text===fact));
  await text(planPane,'确定性文档验证合同');if(!stopAfterPrepare)await shot('03-actual-one-node-document-plan');
  milestone('original-actual-plan',{id:plan.id,digest:plan.digest,actualAuthor:team.leadInstanceId,validation:node.validation,
    independentChecks:doc.checks.length,outputs:node.outputs.map(output=>({key:output.key,template:output.template.kind}))});
  await button('运行启动预检',planPane+' button');
  const prepared=await until(async()=>(await history())[0],item=>item?.state==='prepared'&&!item.checks.some(c=>c.state==='blocked'),'launch ready on original key',25000,
    item=>item?.state==='rejected'||item?.checks?.some(c=>c.state==='blocked'));
  assert(hex.test(prepared.intentDigest));
  assert.equal((await get()).run,null);
  await text(planPane,'原准备检查');if(!stopAfterPrepare)await shot('04-actual-ready-launch-checks');
  if(stopAfterPrepare)return {scope,prepared,title,confirmed:confirmed.confirmation,requirement:confirmed.requirement};
  await button('确认启动',planPane+' button');
  const accepted=await until(get,w=>w.state==='accepted'&&!!w.run?.id,'original receipt accepted',45000);
  const rows=await history();
  assert.equal(rows.length,1);
  const [receipt]=rows;
  assert.equal(receipt.state,'accepted');
  for(const field of ['clientRequestId','prepareId','intentDigest'])assert.equal(receipt[field],prepared[field]);
  const execution={...basic,workRunId:accepted.run.id};
  milestone('accepted-original-prepared-key',{workId:draft.id,runId:accepted.run.id,requestId:receipt.clientRequestId,prepareId:receipt.prepareId});
  const attemptProbe=await until(()=>inspect('botExecution.attempts',execution),list=>list.length>0,'actual non-code author attempt',100000);
  assert(attemptProbe.every(a=>a.memberId===team.leadInstanceId));
  await tab('成果','团队工作四页签');
  const delivered=await until(get,w=>w.run?.state==='delivered','safe real owner delivery',250000,
    w=>['failed','cancelled','unknown','needs-user'].includes(w.run?.state));
  assert.equal(delivered.run.id,accepted.run.id);
  const ready=await until(()=>inspect('botExecution.deliveryReadiness',execution),r=>r?.delivery?.state==='delivered','original delivery receipt exposed',25000);
  assert(ready.ready&&uuid.test(ready.delivery.id));
  assert.equal(ready.nodes.length,1);
  assert.equal(ready.nodes[0].status,'PASS');
  const artifacts=await inspect('botExecution.artifacts',execution);
  assert(artifacts.length>0);
  const selected=artifacts.find(a=>ready.artifacts.some(r=>r.artifact?.versionId===a.ref.versionId));
  assert(selected&&selected.ref.ordinal===1&&hex.test(selected.ref.digest)&&!selected.gitProof);
  await click({selector:planPane+' button.wy-bot-row-link',childSelector:'strong',childText:selected.outputKey+' · '+selected.artifactType});
  await text(planPane,'原负责人交付回执及安全收尾已核');
  await text(planPane,fact);
  const actual=await inspect('botExecution.artifact',{scope:execution,ref:selected.ref});
  const quality=await inspect('botExecution.artifactQuality',{scope:execution,ref:selected.ref});
  assert.equal(actual.ref.versionId,selected.ref.versionId);
  assert.equal(actual.ref.digest,selected.ref.digest);
  assert(actual.markdown.includes(fact));
  assert(!actual.markdown.includes('书架数量：5 件'));
  assert(quality.validation.some(v=>v.status==='PASS'&&v.evidenceIds.length>0));
  assert.equal((quality.historicalReviews??[]).length,0);
  await shot('05-visible-original-delivery-and-v1-artifact');
  milestone('delivered-current-artifact',{workId:draft.id,runId:delivered.run.id,deliveryReceipt:ready.delivery.id,
    originalTask:ready.delivery.source.taskId,artifactRef:actual.ref,validation:quality.validation});
  return {scope,runId:delivered.run.id,title,originalTask:ready.delivery.source.taskId,artifact:actual.ref,receipt:ready.delivery.id};
}
async function launch(){
  app=await openElectron({userData,executable:appExe,cwd:source,inspectMain:true,env:{
    HOME:home,CFFIXED_USER_HOME:home,SMARTDD_CLI_HOME:cli,USERPROFILE:cli,TMPDIR:tmp,
    CODEX_HOME:join(cli,'.codex'),CLAUDE_CONFIG_DIR:join(cli,'.claude'),ZDOTDIR:cli,
    DISABLE_AUTOUPDATER:'1',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',
    XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data'),XDG_STATE_HOME:join(home,'state'),XDG_CACHE_HOME:join(home,'cache'),
    HTTP_PROXY:'http://127.0.0.1:9',HTTPS_PROXY:'http://127.0.0.1:9',ALL_PROXY:'http://127.0.0.1:9',NO_PROXY:'127.0.0.1,localhost',
    http_proxy:'http://127.0.0.1:9',https_proxy:'http://127.0.0.1:9',all_proxy:'http://127.0.0.1:9',no_proxy:'127.0.0.1,localhost',
  }});
  owner=nativeIdentity(app.processId);
  dataIdentity=identity(physicalChild(dbFile));
  assert.equal(owner.state,'running');assert.equal(owner.pid,app.processId);
  target=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
  const exact=await app.mainEvaluate(expression(pieces.app,target),{label:'a005-current-pack-owner',synchronous:true});
  assert.equal(exact.pid,owner.pid);
  assert.equal(realpathSync(exact.exe),appExe);
  assert.deepEqual([exact.home,exact.cli,exact.userData],[home,cli,userData]);
  assert(exact.packaged&&exact.url===trusted);
  assert.equal(exact.windows.length,1);
  const {visible,bounds}=exact.windows[0];
  assert(visible&&exact.displays.some(d=>bounds.x<d.x+d.width&&d.x<bounds.x+bounds.width&&bounds.y<d.y+d.height&&d.y<bounds.y+bounds.height));
  assert(exact.argv.includes('--remote-debugging-address=127.0.0.1'));
  switchPort=Number(exact.argv.find(value=>value.startsWith('--remote-debugging-port='))?.split('=')[1]);
  assert(Number.isSafeInteger(switchPort)&&switchPort>1024);
  result.owned={identity:owner,target,switchPort,exact,dataIdentity};
  await guard();
  await app.waitFor('Boolean(document.querySelector("[data-testid=nav-home]") && window.electronAPI)',15000);
  await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});
  backgroundFocus=true;result.focusEmulated=true;
  milestone('owner-and-isolated-background-target-bound',{pid:owner.pid,target,switchPort});
}
async function portClosed(port){
  return new Promise((resolve,reject)=>{
    const socket=createConnection({host:'127.0.0.1',port});
    socket.setTimeout(1800,()=>{socket.destroy();reject(Error('debug loopback cleanup audit timed out'));});
    socket.on('connect',()=>{socket.destroy();reject(Error('Original debug loopback is still active'));});
    socket.on('error',error=>error.code==='ECONNREFUSED'?resolve(error.code):reject(error));
  });
}
async function closeOwner(){
  if(!app)return;
  if(backgroundFocus&&owner&&target){
    try{await guard();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});result.focusEmulated=false;}
    catch(error){result.focusRestoreError=String(error);}
  }
  if(!owner||!target){
    result.cleanup='App binding not verified. Leave the exact instance for coordinator review.';
    keep();
    return;
  }
  try{
    await until(()=>inspect('agentTasks.list'),tasks=>!tasks.some(t=>['working','waiting','dispatching','running'].includes(t.status)),
      'exact own native tasks drained',45000);
  }catch(error){
    result.cleanup='Original process retained for coordinator because terminal ownership or task drain was not verified.';
    result.cleanupReason=String(error);keep();
    return;
  }
  await guard();
  const asked=await app.mainEvaluate(expression(pieces.quit,userData),{label:'a005-quit-only-bound-instance',synchronous:true});
  assert.equal(asked,true);
  const exit=await app.waitForExit(25000);
  assert.deepEqual(exit,{pid:owner.pid,code:0,signal:null});
  const stopped=nativeIdentity(owner.pid);
  assert.equal(stopped.state,'stopped');
  const port=await portClosed(switchPort);
  result.cleanup={exit,stopped,port,wal:existsSync(dbFile+'-wal'),shm:existsSync(dbFile+'-shm')};
  assert(!result.cleanup.wal&&!result.cleanup.shm);
  writeFileSync(join(evidence,qualifying?'private-app-qualification.log':'private-app.log'),app.logs(),{mode:0o600,flag:'wx'});
  await app.close();app=undefined;keep();
}
const cliExe='/private/tmp/willyou-claude-2.1.334-c5DgDg7h/claude';
function owned(request){
  if(!owner||request.socket.remoteAddress!=='127.0.0.1'||nativeIdentity(owner.pid).startedAt!==owner.startedAt)return false;
  const expected='n127.0.0.1:'+request.socket.remotePort+'->127.0.0.1:3425';
  try{
    return execFileSync('/usr/sbin/lsof',['-nP','-a','-p',String(owner.pid),'-iTCP','-Fn'],
      {encoding:'utf8',timeout:2500,stdio:['ignore','pipe','ignore']}).split('\n').includes(expected);
  }catch{return false;}
}
async function qualifyNewProfile(){
  assert.equal(sha(cliExe),'99400f510692e6ff7ce1a5b816c2e88ad5ac8f67e4aac6dfca57d3ac6f6a127d');
  assert.equal((await fetch('http://127.0.0.1:3425/v1/models',{headers:{Authorization:'Bearer magpie-claude'},signal:AbortSignal.timeout(7000)})).status,403);
  await guard();
  const reply=await app.invoke('providerSetup.connect',{name:'独立验收 · 本机 Magpie',preset:'magpie',authType:'bearer',key:null,
    endpoints:{anthropic:'http://127.0.0.1:3425'},models:[{id:modelId,name:'Claude Opus 5.5'}],recommended:{claude:modelId}});
  assert.equal(reply.ok,true,reply.message);
  const provider=reply.value;
  const offering=provider.models.find(entry=>entry.id===modelId);
  assert.equal(offering?.availability.claude,'available',offering?.checks?.claude?.message);
  assert(offering.claude?.reasoningLevels.includes(effort));
  const {tool,error}=await app.invoke('agents.customToolPath','claude',cliExe,'tool-claude');
  assert.equal(error,null);
  assert(tool.installed&&tool.version==='2.1.334'&&tool.executable===cliExe);
  const profile=await app.invoke('agents.save',{name:'独立测试 · A005 单人文档',toolId:tool.id,source:'provider',providerId:provider.id,
    models:[modelId],defaultModel:modelId,homeVisible:true,isDefault:true,nameCustomized:true});
  assert(profile.available&&uuid.test(profile.id));
  model={kind:'profile',profileId:profile.id,model:modelId,effort};
  result.model=model;
  const initial=await inspect('botNativeProfile.status',model);
  milestone('owned-profile-ready-for-qualification',initial);
  assert.equal(initial.state,'unverified');
  const input={target:model,requestId:randomUUID()};
  const started=await app.invoke('botNativeProfile.start',input);
  assert.equal(started.requestId,input.requestId);
  milestone('owned-qualification-started',started);
  const real=await until(async()=>{
    await guard();
    const receipt=await app.invoke('botNativeProfile.receipt',input);
    result.originalQualification=receipt;
    keep();
    return receipt;
  },row=>row?.state==='verified','owned native qualification',150000,row=>row&&['unknown','failed','unavailable'].includes(row.state));
  assert.equal(real.requestId,input.requestId);
  assert(hex.test(real.proofDigest));
  writeFileSync(handoffPath,JSON.stringify({profileId:profile.id,proofDigest:real.proofDigest},null,2)+'\n',{mode:0o600,flag:'wx'});
  milestone('owned-qualification-verified',real);
}
function physicalFixturePath(){
  const expected=readFileSync(join(root,'responder.ready'),'utf8').trim();
  const file=join(root,'business-responder.mjs');
  assert(hex.test(expected)&&realpathSync(file)===file&&sha(file)===expected);
  result.businessFixtureSha=expected;
  return file;
}
function readOriginal(keys,{closed=false}={}){
  assert(realpathSync(dbFile)===dbFile&&dbFile.startsWith(userData+'/'));
  const id=identity(dbFile);
  if(dataIdentity)assert.deepEqual(id,dataIdentity);
  if(closed)assert(!existsSync(dbFile+'-wal')&&!existsSync(dbFile+'-shm'));
  else assert(existsSync(dbFile+'-wal')&&existsSync(dbFile+'-shm'));
  const db=new DatabaseSync(closed?'file:'+dbFile+'?mode=ro&immutable=1':dbFile,{readOnly:true,enableForeignKeyConstraints:false,allowExtension:false});
  try{
    db.exec('PRAGMA query_only=ON; PRAGMA busy_timeout=1500; BEGIN');
    return {database:id,states:keys.map(item=>{
      const {workId}=item.scope;
      const record=db.prepare('SELECT id,work_id,confirmation_id,requirement_revision_id,requirement_digest,launch_receipt_id,current_plan_digest,state,version FROM bot_work_runs WHERE work_id=?').get(workId);
      const lead=record&&db.prepare("SELECT task_id FROM bot_work_actor_bindings WHERE work_run_id=? AND node_key IS NULL AND phase='accepted'").get(record.id)?.task_id;
      const turns=lead?db.prepare('SELECT turn_id,client_input_id,input_ref,source_kind,status,run_id,native_turn_id,accepted_at FROM agent_turns WHERE task_id=? ORDER BY accepted_at,turn_id').all(lead):[];
      const admissions=record?db.prepare('SELECT id,task_id,turn_id,sequence,state,reason,run_id,budget_operation_id FROM bot_admissions WHERE work_run_id=? ORDER BY sequence').all(record.id):[];
      const decisions=record?db.prepare('SELECT id,request_key,action FROM bot_work_decisions WHERE work_run_id=? ORDER BY rowid').all(record.id):[];
      const issues=record?db.prepare("SELECT id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind='native-turn-issue-authorized' ORDER BY seq").all(record.id):[];
      const artifacts=record?db.prepare('SELECT v.id,v.digest,v.ordinal FROM bot_artifact_versions v JOIN bot_execution_attempts a ON a.id=v.attempt_id WHERE a.work_run_id=? ORDER BY v.ordinal').all(record.id):[];
      return {record,lead,turns,admissions,decisions,issues,artifacts};
    })};
  }finally{db.close();}
}
function originalTurn(row){
  return row.turns.find(t=>t.client_input_id==='bot-first:'+row.record.id);
}
function assertQueued(row,item){
  const original=originalTurn(row);
  assert(row.record&&row.record.id===item.runId&&original,'missing original accepted input');
  assert.equal(original.status,'accepted');
  assert.equal(original.run_id,null);
  assert.equal(original.native_turn_id,null);
  assert.equal(row.issues.length,0);
  const q=row.admissions.find(a=>a.turn_id===original.turn_id);
  assert(q&&q.task_id===row.lead&&q.state==='queued'&&q.run_id===null&&q.budget_operation_id===null,'original admission was not physically queued');
  return {key:original.client_input_id,turn:original.turn_id,task:original.source_kind,sequence:q.sequence,admission:q.id};
}
async function focusWork(title){
  await click({selector:group+' .wy-bot-work-list button.wy-bot-row-link',childSelector:'strong',childText:title});
  await text('.wy-bot-work-detail h2',title);
}
async function acceptPrepared(item){
  await focusWork(item.title);
  const log=()=>inspect('botWorks.launchHistory',item.scope);
  const before=(await log())[0];
  assert(before?.state==='prepared'&&before.prepareId===item.prepared.prepareId&&before.intentDigest===item.prepared.intentDigest);
  await button('确认启动',planPane+' button');
  const activated=await until(()=>inspect('botWorks.get',item.scope),w=>w.state==='accepted'&&w.run?.id,'actual accepted Work');
  const accepted=(await log())[0];
  assert(accepted?.state==='accepted'&&accepted.prepareId===item.prepared.prepareId&&accepted.intentDigest===item.prepared.intentDigest);
  return {...item,runId:activated.run.id};
}
async function tagNativeWindow(){
  const fn=(targetId,title)=>{
    const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');
    const wc=E.webContents.fromDevToolsTargetId(targetId);
    const contains=view=>view instanceof E.WebContentsView&&view.webContents===wc||view.children.some(contains);
    const w=E.BaseWindow.getAllWindows().find(w=>!w.isDestroyed()&&contains(w.contentView));
    if(!w)throw Error('no exact owned native window');
    w.setTitle(title);
    return w.getTitle();
  };
  const title='WillYou A058 isolated restart '+owner.pid;
  assert.equal(await app.mainEvaluate(expression(fn,target,title),{label:'a058-isolated-window-title',synchronous:true}),title);
  result.isolatedTitle=title;
}
async function normalQueuedExit(){
  await guard();
  await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});
  backgroundFocus=false;
  result.focusEmulated=false;
  const requested=await app.mainEvaluate(expression(pieces.quit,userData),{label:'a058-quit-only-bound-instance',synchronous:true});
  assert.equal(requested,true);
  milestone('normal-app-quit-requested-may-show-native-confirmation',{pid:owner.pid,title:result.isolatedTitle});
  const processExit=await app.waitForExit(115000);
  assert.deepEqual(processExit,{pid:owner.pid,code:0,signal:null});
  assert.equal(nativeIdentity(owner.pid).state,'stopped');
  result.cleanup={exit:processExit,port:await portClosed(switchPort),wal:existsSync(dbFile+'-wal'),shm:existsSync(dbFile+'-shm')};
  assert(!result.cleanup.wal&&!result.cleanup.shm);
  await app.close();
  app=undefined;
}
async function beforeExit(fixture){
  const args=await getOrConfigureOwner();
  const team=await inspect('botTeams.team',{projectId:args.projectId,teamId:args.teamId});
  assert(team.members.length===1&&team.members[0].id===team.leadInstanceId);
  const done=await newWork(args,team,{title:'A058 已交付对照文档'});
  const pending=[];
  for(const title of ['A058 原队首待继续文档','A058 后到等待文档'])
    pending.push(await newWork(args,team,{title,stopAfterPrepare:true}));
  fixture.arm();
  await button('全部消息',group+' .wy-bot-work-list button');
  await text(messages,'长期群全部消息');
  const scope={projectId:args.projectId,teamId:args.teamId,groupId:team.groupId};
  await button('普通问答',messages+' button');
  await fill({selector:messages+' textarea[aria-label="给团队发消息"]'},question);
  await click({selector:messages+' button[aria-label="发送给团队"]'});
  await fixture.waitUntilHeld(25000);
  const messagesRead=await inspect('botGroup.list',scope);
  const blocking=messagesRead.items.find(m=>m.kind==='question'&&m.text===question);
  assert(blocking&&blocking.recipient.id===team.leadInstanceId);
  milestone('original-member-held-by-active-group-question',{id:blocking.id,taskId:blocking.taskId,turnId:blocking.turnId,gate:fixture.snapshot()});
  const activated=[];
  for(const w of pending)activated.push(await acceptPrepared(w));
  const all=[...activated,done];
  const active=await until(()=>readOriginal(all),snap=>snap.states.slice(0,2).every(row=>{
    const t=originalTurn(row);
    return t?.status==='accepted'&&row.admissions.some(a=>a.turn_id===t.turn_id&&a.state==='queued'&&a.reason==='stable-member-busy-or-unknown');
  }),'two original never-issued startup admissions');
  const queues=activated.map((w,i)=>assertQueued(active.states[i],w));
  assert(queues[0].sequence<queues[1].sequence);
  assert(active.states[2].record.state==='delivered'&&active.states[2].artifacts[0].id===done.artifact.versionId);
  await shot('before-exit-two-original-pending-works');
  save('restart-handoff',{args,teamId:team.id,all,active,queues,originalQualification:handoff.proofDigest});
  milestone('original-order-before-quit',{queues,completed:done.runId,ownerPid:owner.pid});
  await normalQueuedExit();
  const closed=readOriginal(all,{closed:true});
  for(let i=0;i<activated.length;i++)assert.deepEqual(assertQueued(closed.states[i],activated[i]),queues[i]);
  save('closed-before-reopen',closed);
  milestone('old-app-closed-original-inputs-preserved',{queues,fixture:fixture.snapshot()});
}
async function submitControl(item,label,value){
  await focusWork(item.title);
  const info=await obs(()=>document.querySelector('[aria-label="工作信息"]')?.getAttribute('aria-expanded'));
  if(info!=='true')await click({selector:'[aria-label="工作信息"]'});
  const area='.wy-bot-card:has(> .wy-bot-field):has(.wy-bot-inline button)';
  await fill({selector:area+' input',label:'控制原因（真实宿主决策）'},value);
  await button(label,area+' button');
}
async function coldContinue(fixture){
  const saved=JSON.parse(readFileSync(join(evidence,'restart-handoff.json'),'utf8'));
  const closed=JSON.parse(readFileSync(join(evidence,'closed-before-reopen.json'),'utf8'));
  assert.deepEqual(dataIdentity,saved.active.database);
  assert(handoff.proofDigest===saved.originalQualification);
  const all=[saved.all[1],saved.all[0],saved.all[2]];
  const args=saved.args,queues=[saved.queues[1],saved.queues[0]];
  const previous=JSON.parse(readFileSync(join(evidence,'first-cold-terminal.json'),'utf8'));
  assert(originalTurn(previous.states[0]).status==='failed');
  assert(previous.states[0].decisions.filter(d=>d.action==='continue').length===1);
  assert.deepEqual(assertQueued(previous.states[1],saved.all[1]),queues[0]);
  await openProject(args.projectId);
  const state=()=>readOriginal(all);
  const before=await until(state,snap=>snap.states.slice(0,2).every(x=>x.record.state==='awaiting-continue'),'original pause after reopened');
  assert.deepEqual(assertQueued(before.states[0],all[0]),queues[0]);
  assert.equal(originalTurn(before.states[1]).status,'failed');
  assert.deepEqual(before.states[1].issues.map(issue=>({...issue})),previous.states[0].issues);
  await focusWork(all[0].title);
  await text('.wy-bot-work-detail .wy-bot-detail-head','等待继续');
  await shot('second-cold-start-original-work-awaiting-continue');
  await pause(2250); // observe at least two one-second coordinator intervals
  assert.deepEqual(state(),before);
  save('second-cold-before-click',before);
  milestone('cold-reopen-no-new-issue',{queues,originalIssueCounts:before.states.map(x=>x.issues.length)});
  fixture.arm();
  await submitControl(all[0],'继续','恢复原受理任务，保持原输入身份和授权。');
  const original=await until(state,x=>{
    const candidate=x.states[0];
    return candidate.decisions.filter(d=>d.action==='continue').length===1&&originalTurn(candidate)?.native_turn_id;
  },'selected exact original input issued',55000);
  const first=originalTurn(original.states[0]);
  save('second-cold-first-issue',original);
  assert.equal(first.turn_id,queues[0].turn);
  assert.equal(first.client_input_id,queues[0].key);
  assert.equal(first.input_ref,originalTurn(closed.states[1]).input_ref);
  assert(original.states[0].issues.some(e=>JSON.parse(e.payload_json).actualTurnId===first.turn_id));
  assert.deepEqual(original.states[1],before.states[1]);
  assert.deepEqual(original.states[2],before.states[2]);
  milestone('selected-original-issued-once-and-other-work-conserved',{original:first.turn_id,native:first.native_turn_id,sequence:queues[0].sequence});
  await fixture.waitUntilHeld(8000);
  await submitControl(all[0],'继续','复验同一继续不能重复派发。');
  await text('.wy-bot-work-detail','原继续请求仍在运行或唤醒待核');
  const refused=state();
  assert.equal(refused.states[0].decisions.filter(d=>d.action==='continue').length,1);
  await shot('second-cold-repeat-continue-refused');
  save('second-cold-repeated-click-refusal',refused);
  assert.equal(fixture.release(),true);
  const final=await until(state,x=>originalTurn(x.states[0])?.status==='completed'&&
    x.states[0].admissions.filter(a=>a.state==='claimed'||a.state==='unknown').length===0&&
    x.states[0].turns.every(t=>['completed','canceled','failed','interrupted'].includes(t.status)),'actual original completed and drain',75000);
  const exact=final.states[0].issues.filter(e=>JSON.parse(e.payload_json).actualTurnId===first.turn_id);
  assert(exact.length===1&&final.states[0].decisions.filter(d=>d.action==='continue').length===1);
  assert.deepEqual(final.states[1],before.states[1]);
  assert.deepEqual(final.states[2],before.states[2]);
  save('second-cold-selected-only-final',final);
  milestone('original-native-once-and-other-work-unchanged',{runId:all[0].runId,originalIssueCount:exact.length,lastResult:final.states[0].record.state});
}
let relay;
const note=value=>appendFileSync(join(evidence,'second-cold-transport.jsonl'),JSON.stringify(value)+'\n',{mode:0o600});
const fixture=createRestartFixture({note,shouldHold:(outcome,body)=>outcome.kind==='a005-context'
  &&body.messages.some(m=>m.role==='user'&&JSON.stringify(m.content).includes('原 Work 已受理。请从固定宿主入口读取当前正式合同'))});
try{
  relay=await localInventory(modelId,note,{port:3425,owned,document:fixture.document});
  await launch();
  await checkProfile();
  await tagNativeWindow();
  if(phase==='--before-exit')await beforeExit(fixture);
  else await coldContinue(fixture);
  assert.deepEqual(projectFiles(),projectBefore);
  result.outcome='completed phase with actual packaged App and fixed CLI, local response fixture';
}catch(error){
  result.outcome='incomplete or failed on original receipt';
  result.error={message:error.message,stack:error.stack};
  process.exitCode=1;
  if(app&&owner&&target)try{await shot('second-cold-failure-owned-view');}catch(e){result.failureScreenshotError=String(e);}
}finally{
  fixture.dispose();
  try{await closeOwner();}catch(error){result.cleanupError=String(error);process.exitCode=1;}
  if(relay){await relay.close();result.fixtureListener=await portClosed(3425);}
  result.finishedAt=new Date().toISOString();
  keep();
}
