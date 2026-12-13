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
 await click({selector:'[data-testid="nav-home"]'});
 await click({selector:'[data-testid="sidebar-new-project"]'});
 await btn('新建项目','[role="menuitem"]');
 await enter({selector:'#project-name'},projectName);
 await enter({selector:'#project-dir'},project);
 await btn('创建','[role="dialog"] button');
 const all=await until(()=>readOnly('projects.list',{includeArchived:false}),xs=>xs.some(p=>p.name===projectName),'actual standalone project created');
 const projectId=all.find(p=>p.name===projectName).id;
 const p=await readOnly('projects.get',projectId);
 assert(p.dirs.some(x=>x.path===project));
 await screenshot('01-real-independent-project');
 await click({selector:'[data-testid="nav-bots"]'});
 await textAt(lib,'Bots');await btn('新建 Bot',lib+' header button');
 await enter(label('名称','input'),workerName);
 await enter(label('职责简介','textarea'),'单人修订轻量私有文档，逐条核对已确认的验收条件。');
 await enter(label('角色标签','input'),'lead');
 await enter({selector:'[aria-label="新工作类型"]'},workType);
 await btn('添加',lib+' .wy-bot-inline button');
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
 const profile=await until(()=>readOnly('botNativeProfile.status',{profileId:seed.profileId,model:seed.model,effort:seed.effort}),v=>v.state==='unavailable'&&v.detail===expectedText,'exact bound profile lacks verified offering');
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
 assert.equal(member.sourceTemplateId,worker.id);
 assert.deepEqual(member.revision.config.model,exactModel);
 assert.equal(member.revision.review.kind,'none');
 assert(team.ruleRevision.rules.rules.every(rule=>!rule.enabled));
 await screenshot('03-actual-single-lead-and-own-project-member');
 step('Created actual normal project in UI and saved one-member independent configuration',{projectId,templateId:worker.id,memberId:member.id,
  teamId:team.id,groupId:team.groupId,typeId,model:exactModel,profile,review:member.revision.review});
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
 const config=await configure(),out=await confirmScope(config);
 await guard();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});current.focusEmulated=false;
 await stop();
 const closed=inspect();verifyClosedReport(closed,out);saveJSON('closed',closed);
 result.status='passed-observed-preparation-e';
}catch(error){
 result.status='failed-observed-e';result.failure={message:String(error),stack:error.stack};
 if(app&&current)try{await screenshot('failure');}catch(e){result.screenshotError=String(e);}
 throw error;
}finally{
 if(app){
   if(current?.focusEmulated)try{await guard();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});current.focusEmulated=false;}catch(e){result.restoreError=String(e);}
   try{await stop();}catch(e){result.cleanupError=String(e);process.exitCode=1;}
 }
 result.finishedAt=new Date().toISOString();save();
}
