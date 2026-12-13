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
const profileView=()=>readonly('botNativeProfile.status',{profileId:seed.profileId,model:seed.model,effort:seed.effort});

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
 assert.equal(hash(db),seed.dbSha256);
 const {id:projectId,directoryId}=await newProject();
 await click({selector:'[data-testid="nav-bots"]'});await contains(library,'Bots');
 let typeId;const templates=[];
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
 await click({selector:projectTeam(earlier.projectId)});await contains(teamPanel,teamName);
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
