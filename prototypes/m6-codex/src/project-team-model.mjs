// D08 unified prototype. All projects, profiles, definitions and results are synthetic.
import {buildB12Plan} from './team-b12-model.mjs';
import {baseRoles,blankNode,defaultTeam,templates,inventories,fixtureSkills} from './m17-fixtures.mjs';
import {extensionExamples} from './m17-extension-fixtures.mjs';
import {validateWorkflow,resolveConfig} from './m17-config.mjs';
import {newRun,advance,allNodes,groupNode,planCheck,confirmPlan,reworkTargets,rework,retry,reviewExecutionFault,currentAttempt} from './m17-model.mjs';
import {launchKey,launchSignature,prepareLaunch,resolveLaunch} from './m17-launch.mjs';
const cp=x=>structuredClone(x);
export const projectFixtures=[{id:'will',name:'WILL',path:'/workspace/WILL'},{id:'ais',name:'AIS',path:'/workspace/AIS'},{id:'demo-content',name:'内容项目',path:'/workspace/content-demo'}];
export const extraRoles=[{id:'product',name:'产品经理',skills:''},{id:'doc-author',name:'文档作者',skills:'technical-writing'},{id:'deployment',name:'部署工程师',skills:''}];
export const roleCatalog=[...baseRoles.map(r=>r.id==='lead'?{...r,name:'负责人 / 调度员'}:r),...extraRoles];
export const profiles=inventories.full.profiles;
export const skillOptions=[...fixtureSkills].filter(Boolean).sort();
const palette=['#478c83','#7b84ba','#ac7850','#5c8eaf','#8c7bb7','#b2818d','#719358','#a48465'];
const avatar=(name,i)=>({glyph:name.slice(0,1),color:palette[i%palette.length]});
const botDef=(id,name,roleIds,profileId,modelId,skills='',i=0)=>({id,name,revision:1,roleIds,profileId,modelId,skills:skills.split(' · ').filter(Boolean),description:roleIds.map(x=>roleCatalog.find(r=>r.id===x)?.name??x).join('、'),sop:'核对任务目标、冻结输入和验收标准；按职责执行，提供版本化成果、证据及交接说明；在质量关卡通过后交接。',soul:'负责'+name+'的职责；按项目授权执行，必要时协作、验证与汇报。',memory:'',avatar:avatar(name,i)});
export function botDefinitions(){
 const base=defaultTeam().members.map((m,i)=>botDef('def-'+m.id,m.roleIds.includes('lead')?'研发经理':m.name,m.roleIds,m.profileId,m.modelId,m.skills,i));
 return [...base,botDef('def-product','产品经理',['product'],'claude-demo','opus-demo-v1','',8),botDef('def-doc','文档作者',['doc-author'],'claude-demo','opus-demo-v1','technical-writing',9),botDef('def-deploy','部署工程师',['deployment'],'codex-demo','gpt-demo-v1','',10)];
}
const n=(id,name,roleId,deps,fields)=>blankNode(id,{name,roleId,deps,...fields});
function developmentPolicy(){
 const rows=[
  ['quick','solo',n('quick','负责人轻量处理','lead',[],{workScope:'read-only',access:'read',workspace:'shared',outputArtifact:'处理结果',instructions:'仅限团队策略允许的非修改型简单工作：理解、整理与自检，给用户可核对的结果。',acceptance:'结果与自检记录'})],
  ['quick-delivery','solo',n('quick-delivery','负责人汇报','lead',['quick'],{kind:'delivery',access:'read',workspace:'shared',outputArtifact:'轻量交付',instructions:'汇报处理结果及限制，等待用户验收。',acceptance:'汇报与结果引用'})],
  ['tiny-change','solo-change',n('tiny-change','单人理解、实现及自测','developer',[],{skills:'implement · tdd',evidenceKind:'test',outputArtifact:'小改动与自测记录',instructions:'仅完成已明确的低风险文案/展示调整，检查现有逻辑并自测；发现跨模块、数据、权限或复杂影响须停止并升级计划。',acceptance:'明确变更范围及当前实现自测记录'})],
  ['tiny-check','solo-change',n('tiny-check','自测证据检查',null,['tiny-change'],{kind:'quality',outputArtifact:'自测质量收据',gate:{policy:'independent-sessions',reviewIds:[],testIds:['tiny-change']},acceptance:'有当前自测证据；非独立评审'})],
  ['tiny-delivery','solo-change',n('tiny-delivery','小改动交付','developer',['tiny-check','tiny-change'],{kind:'delivery',outputArtifact:'小改动交付记录',instructions:'汇总当前实现及自测，负责人转交用户验收；不冒充独立评审。',acceptance:'当前自测及实现引用'})],
  ['scope','normal',n('scope','理解需求','product',[],{skills:'grilling · domain-modeling',outputArtifact:'需求文档',instructions:'确认业务目标、边界及验收条件。',acceptance:'可核对需求文档'})],
  ['design','complex',n('design','技术方案','architect',['scope'],{skills:'architect',outputArtifact:'技术方案',instructions:'按影响分析技术方案。',acceptance:'技术方案与限制'})],
  ['work','simple',n('work','功能实现','developer',['design','scope'],{skills:'implement · tdd',outputArtifact:'实现成果',instructions:'按确认目标实现并自测。',acceptance:'实现及回归记录'})],
  ['group','complex',n('group','并行研发','developer',['design','scope'],{kind:'group',skills:'implement · tdd',outputArtifact:'研发组成果',ticketArtifact:'研发成果',instructions:'形成独立可验证切片并按依赖实施。',acceptance:'当前切片成果',examplePlans:{single:[{id:'T1',name:'实现需求',instructions:'实施确认范围',acceptance:'成果与测试',deps:[]}],multi:[{id:'T1',name:'独立切片 A',instructions:'实现独立范围 A',acceptance:'A 当前成果',deps:[]},{id:'T2',name:'独立切片 B',instructions:'实现独立范围 B',acceptance:'B 当前成果',deps:[]},{id:'T3',name:'汇合验证',instructions:'核对两个成果的接口与一致性',acceptance:'汇合结果',deps:['T1','T2']}]}})],
  ['integrate','complex',n('integrate','成果集成','lead',['group'],{kind:'integrate',workspace:'shared',outputArtifact:'集成版本',instructions:'在专属集成工作树合并当前成果。',acceptance:'独立集成版本'})],
  ['test','simple',n('test','功能验证','tester',['work'],{skills:'principle-prove-it-works',evidenceKind:'test',outputArtifact:'测试记录',instructions:'验证当前实现成果。',acceptance:'当前成果测试证据'})],
  ['review','simple',n('review','独立评审','spec',['work'],{kind:'review',skills:'code-review',access:'read',strictRead:true,workspace:'shared',targetProducerId:'work',outputArtifact:'评审记录',instructions:'独立评审当前实现。',acceptance:'当前版本评审意见'})],
  ['test-complex','complex',n('test-complex','独立测试','tester',['integrate'],{target:'integration',skills:'principle-prove-it-works',evidenceKind:'test',outputArtifact:'测试记录',instructions:'验证当前集成版本。',acceptance:'测试证据'})],
  ['review-complex','complex',n('review-complex','独立评审','spec',['integrate'],{kind:'review',target:'integration',access:'read',strictRead:true,workspace:'shared',skills:'code-review',outputArtifact:'评审记录',instructions:'独立评审当前集成版本。',acceptance:'评审记录'})],
  ['gate-simple','simple',n('gate-simple','质量关卡',null,['test','review'],{kind:'quality',outputArtifact:'质量收据',gate:{policy:'independent-sessions',reviewIds:['review'],testIds:['test']},acceptance:'测试与评审都具备当前证据'})],
  ['gate-complex','complex',n('gate-complex','质量关卡',null,['test-complex','review-complex'],{kind:'quality',target:'integration',outputArtifact:'质量收据',gate:{policy:'independent-sessions',reviewIds:['review-complex'],testIds:['test-complex']},acceptance:'集成版本测试与评审均通过'})],
  ['deliver','normal',n('deliver','交付与复核','lead',['gate-simple','gate-complex'],{kind:'delivery',outputArtifact:'交付报告',instructions:'汇总事实、证据与遗留限制，供用户最终验收。',acceptance:'可核对交付记录'})]
 ];
 return {name:'软件研发协作策略',revision:1,reviewRules:[{stageId:'design',roleId:'spec',policy:'different-models',enabled:true}],allowSoloChange:false,confirmPlan:true,autoRework:true,stages:rows.map(([id,when,node])=>({id,when,node,locked:!['design'].includes(id)})),limits:{maxWorkers:4,maxTickets:6,maxRetries:1,maxRework:1,maxDispatches:null}};
}
export function policyFromWorkflow(workflow){
 return {name:workflow.name+' · 协作策略',revision:1,confirmPlan:true,autoRework:true,stages:workflow.nodes.map(node=>({id:node.id,when:'always',node:cp(node),locked:node.kind==='quality'||node.kind==='review'||node.evidenceKind==='test'||(node.target==='integration'||node.kind==='integrate')})),limits:{maxWorkers:4,maxTickets:6,maxRetries:1,maxRework:1,maxDispatches:null,...workflow.limits}};
}
export function teamTemplates(){
 return [{id:'tt-dev',name:'AI 软件研发团队',revision:1,description:'研发经理、产品、架构、开发、测试与独立评审。',definitionIds:['def-member-lead','def-product','def-member-architect','def-member-developer','def-member-developer-codex','def-member-tester','def-member-standard','def-member-spec'],managerDef:'def-member-lead',policy:developmentPolicy(),flowIds:['feature','sample-review'],gates:[{roleId:'product',artifactType:'需求文档',enabled:true}]},
 {id:'tt-docs',name:'AI 文档团队（扩展示例）',revision:1,description:'非研发文档编写与独立审校。',definitionIds:['def-member-lead','def-doc','def-member-spec'],managerDef:'def-member-lead',policy:policyFromWorkflow(extensionExamples().workflows[1]),flowIds:['sample-docs'],gates:[]}];
}
export function templateFromTeam(team,id,name=team.name+'（副本）'){
 const memberConfigs=team.members.map((m,i)=>({slot:'slot-'+i,definitionId:m.definitionId,name:m.name,roleIds:cp(m.roleIds),profileId:m.profileId,modelId:m.modelId,effort:m.effort,skills:m.skills.split(' · ').filter(Boolean),avatar:cp(m.avatar),description:m.description,soul:m.soul,scope:m.scope,sop:m.sop,workflow:m.workflow,review:m.review}));
 const slotFor=id=>memberConfigs[team.members.findIndex(m=>m.id===id)]?.slot;
 const b12=team.botFirstV12?{botFirstV12:true,b12SeedKind:team.b12Rules.kind,b12RuleSlots:{independentReviewerSlot:slotFor(team.b12Rules.independentReviewerId),coverageReviewerSlot:slotFor(team.b12Rules.coverageReviewerId),bugReviewEnabled:team.b12Rules.bugReviewEnabled,bugReviewerSlot:slotFor(team.b12Rules.bugReviewerId),documentReviewEnabled:team.b12Rules.documentReviewEnabled,documentProducerSlot:slotFor(team.b12Rules.documentProducerId),documentReviewerSlot:slotFor(team.b12Rules.documentReviewerId)}}:{};
 return {id,name,revision:1,...b12,description:'复制配置，不复制实例、工作及私人记忆。',definitionIds:[...new Set(team.members.map(m=>m.definitionId))],managerDef:team.members.find(m=>m.id===team.managerId)?.definitionId??'',managerSlot:slotFor(team.managerId),memberConfigs,defaultSlots:Object.fromEntries(Object.entries(team.defaults).map(([r,id])=>[r,slotFor(id)])),defaultDefinitionIds:Object.fromEntries(Object.entries(team.defaults).map(([r,id])=>[r,team.members.find(m=>m.id===id)?.definitionId])),policy:cp(team.policy),flowIds:cp(team.flowIds),gates:team.gates.map(g=>({...(g.memberId?{memberSlot:slotFor(g.memberId)}:{roleId:g.roleId}),artifactType:g.artifactType,enabled:g.enabled}))};
}
export function instantiateMember(teamId,definition,override={},suffix=''){
 const def={...definition,...override};const roleIds=cp(def.roleIds);
 return {id:`${teamId}-${definition.id}${suffix}`,definitionId:definition.id,definitionRevision:definition.revision,name:def.name,roleIds,profileId:def.profileId,modelId:def.modelId,effort:def.effort??null,skills:(Array.isArray(def.skills)?def.skills:def.skills?.split(' · ')??[]).join(' · '),avatar:cp(def.avatar),description:def.description,soul:def.soul,scope:def.scope,sop:def.sop??'按角色职责执行，提交可核对成果及交接。',memory:'',memoryHistory:[]};
}
export function instantiateTeam(project,template,definitions,id){
 const configs=template.definitionIds.flatMap(definitionId=>{const saved=template.memberConfigs?.filter(m=>m.definitionId===definitionId);return saved?.length?saved:[{definitionId}]});
 const members=configs.map((c,i)=>{const d=definitions.find(x=>x.id===c.definitionId);if(!d)throw new Error('Bot 定义缺失');return instantiateMember(id,d,c,c.slot?'-'+c.slot:'')});
 const idForSlot=slot=>slot?members[configs.findIndex(c=>c.slot===slot)]?.id:undefined;
 const manager=members.find(m=>m.id===idForSlot(template.managerSlot)&&m.definitionId===template.managerDef)??members.find(m=>m.definitionId===template.managerDef);
 if(!manager||!manager.roleIds.includes('lead'))throw new Error('必须选择一名负责人');
 const defaults={};for(const m of members)for(const role of m.roleIds)if(!defaults[role])defaults[role]=m.id;
 for(const [r,d] of Object.entries(template.defaultDefinitionIds??{})){const m=members.find(x=>x.definitionId===d&&x.roleIds.includes(r));if(m)defaults[r]=m.id}
 for(const [r,slot] of Object.entries(template.defaultSlots??{})){const m=members.find(m=>m.id===idForSlot(slot)&&m.roleIds.includes(r));if(m)defaults[r]=m.id}
 defaults.lead=manager.id;
 return {id,projectId:project.id,name:template.name.replace(/（扩展示例）$/,''),managerId:manager.id,members,defaults,templateId:template.id,templateRevision:template.revision??1,policy:cp(template.policy),flowIds:cp(template.flowIds),gates:template.gates.flatMap(g=>g.memberSlot?(idForSlot(g.memberSlot)?[{memberId:idForSlot(g.memberSlot),artifactType:g.artifactType,enabled:g.enabled}]:[]):[cp(g)]),active:true,archivedMembers:[],revision:1,soul:'协作、证据与交付。',memory:'',memoryHistory:[],home:project.path+'/.will/teams/'+id};
}
export const syntheticComplexity=goal=>/^(查询|统计|总结|查看|梳理现有).*(仅查看|不改动|只读|不修改)$/.test(goal.trim())?'solo':/架构|跨模块|重构|全量|多模块|大型|看板|批量.*导出/.test(goal)?'complex':'simple';
export const isTinyPresentationChange=goal=>/^(修改|调整|更改|将|把).*(文案|按钮文字|按钮标题|提示文字|标题文字|显示文字|间距|字号).*$/.test(goal.trim())&&!/跨模块|架构|权限|安全|支付|数据库|接口|部署|批量|删除|登录|重构|并发|多模块|改逻辑/.test(goal);
export function adaptiveDefinition(policy,goal,complexity=policy.allowSoloChange&&isTinyPresentationChange(goal)?'solo-change':syntheticComplexity(goal)){
 if(complexity==='solo'&&!policy.stages.some(s=>s.when==='solo'))complexity='simple';
 const stages=policy.stages.filter(s=>s.when==='always'||s.when==='normal'&&!['solo','solo-change'].includes(complexity)||s.when===complexity||s.when==='optional'&&complexity==='complex');
 const selected=new Set(stages.map(s=>s.id));const byId=new Map(policy.stages.map(s=>[s.id,s]));
 const expand=(id,seen=new Set())=>selected.has(id)?[id]:seen.has(id)?[]:(byId.get(id)?.node.deps??[]).flatMap(d=>expand(d,new Set([...seen,id])));
 let nodes=stages.map(s=>({...cp(s.node),deps:[...new Set(s.node.deps.flatMap(d=>expand(d)))]}));
 // Insert independent reviewer and hard gate before every consumer of this stage.
 for(const rule of policy.reviewRules??[]){
  const p=nodes.find(n=>n.id===rule.stageId&&n.kind==='work');
  if(!rule.enabled||!p)continue;
  const reviewId='dual-review-'+p.id,checkId='dual-check-'+p.id;
  nodes=nodes.map(n=>n.deps.includes(p.id)?{...n,deps:[...new Set([...n.deps,checkId])]}:n);
  const review=n(reviewId,p.name+' · 独立复审',rule.roleId,[p.id],{kind:'review',targetProducerId:p.id,dualProducerId:p.id,access:'read',strictRead:true,workspace:'shared',skills:'code-review',outputArtifact:p.outputArtifact+'评审记录',instructions:'独立按当前产物、验收标准和证据复核；具体意见返回原执行者，不修改被评审产物。',acceptance:'独立复核当前版本并记录结论'});
  const check=n(checkId,p.name+' · 双人质量关卡',null,[p.id,reviewId],{kind:'quality',outputArtifact:p.outputArtifact+'质量收据',gate:{policy:rule.policy,reviewIds:[reviewId],testIds:[]},acceptance:'当前生产者和独立评审者的证据符合冻结策略'});
  nodes.splice(nodes.findIndex(n=>n.id===p.id)+1,0,review,check);
 }
 const starts=nodes.filter(n=>!n.deps.length).map(n=>n.id),ends=nodes.filter(n=>!nodes.some(m=>m.deps.includes(n.id))).map(n=>n.id);
 return {id:'adaptive-'+policy.revision,rev:'策略 R'+policy.revision,revisionNumber:policy.revision,name:'团队动态协作',desc:'冻结本次合成计划，不任意跳过必经阶段。',goal,tag:'动态',nodes,starts,ends,limits:cp(policy.limits),adaptive:{complexity,confirmPlan:policy.confirmPlan!==false,autoRework:policy.autoRework!==false,included:stages.map(s=>s.id),skipped:policy.stages.filter(s=>!selected.has(s.id)).map(s=>({id:s.id,name:s.node.name,reason:complexity==='solo-change'?'明确授权的低风险小改动单人路径；仅校验自测证据':complexity==='solo'?'仅限明确非修改型轻量工作':s.when==='solo'||s.when==='solo-change'?'需要独立验证的任务不能走单人路径':s.when==='simple'?'本次复杂任务走并行路径':s.when==='complex'?'本次轻量路径，不需要该阶段':'负责人按需未选（合成）'}))}};
}
export function withHumanGates(definition,team,overrides={}){
 const d=cp(definition),extra=[];
 for(const p of [...d.nodes]){
  const actual=overrides.nodes?.[p.id]||overrides.roles?.[p.roleId]||team.defaults[p.roleId];
  if(!team.gates.some(g=>g.enabled&&g.artifactType===p.outputArtifact&&(g.memberId?g.memberId===actual:g.roleId===p.roleId)))continue;
  if(d.nodes.some(n=>n.kind==='decision'&&n.deps.includes(p.id)))continue;
  const id='human-'+p.id;
  const pairCheck=d.nodes.find(n=>n.id==='dual-check-'+p.id);
  const gate=n(id,'审核 · '+p.outputArtifact,null,[p.id,...(pairCheck?[pairCheck.id]:[])],{kind:'decision',humanGateProducerId:p.id,outputArtifact:p.outputArtifact+'审核记录',instructions:'查看当前产物并确认，拒绝后原产物需返工。',acceptance:'用户审核记录'});
  d.nodes=d.nodes.map(n=>n.id!=='dual-review-'+p.id&&n.id!==pairCheck?.id&&(n.deps.includes(p.id)||pairCheck&&n.deps.includes(pairCheck.id))?{...n,deps:[...n.deps,id]}:n);
  d.nodes.splice(d.nodes.findIndex(n=>n.id===p.id)+1,0,gate);d.ends=d.ends.map(e=>e===p.id?id:e);
  extra.push({id,producer:p.id,memberId:actual,artifactType:p.outputArtifact});
 }
 d.humanGates=extra;return d;
}
export function materializeProjectBotPlan(definition,team,overrides={}){
 const d=cp(definition), selections=cp(overrides), errors=[];
 selections.nodes=selections.nodes??{}; selections.roles=selections.roles??{};
 // The demo expands a complex development phase into concrete jobs before attaching each owner's mandatory review.
 const group=d.nodes.find(n=>n.kind==='group');
 if(group){
  const devs=team.members.filter(m=>m.roleIds.includes(group.roleId)),first=team.defaults[group.roleId],second=devs.find(m=>m.id!==first)?.id??first;
  const jobs=[['slice-a','看板数据接口与状态',group.deps,first],['slice-b','看板交互与筛选',group.deps,second],['slice-c','汇合接口与页面',['slice-a','slice-b'],first]].map(([id,name,deps,memberId])=>({...group,id,name,kind:'work',deps,outputArtifact:name+'实现成果',instructions:'实施独立工作范围：'+name+'，提供自测结果及交接说明。',phaseId:'development',...(memberId?{selectedMemberId:memberId}:{})}));
  for(const j of jobs)if(j.selectedMemberId)selections.nodes[j.id]=j.selectedMemberId;
  d.nodes=d.nodes.flatMap(n=>n.id===group.id?jobs:[{...n,deps:n.deps.flatMap(x=>x===group.id?jobs.map(j=>j.id):[x])}]);
 }
 for(const r of d.nodes.filter(n=>n.kind==='review'))r.projectReview=true;
 for(const gate of d.nodes.filter(n=>n.kind==='quality'))if(gate.gate?.reviewIds?.length)gate.gate={...gate.gate,policy:'independent-sessions'};
 for(const p of [...d.nodes]){
  if(!['work','integrate','delivery'].includes(p.kind))continue;
  const ownerId=selections.nodes[p.id]??selections.roles[p.roleId]??team.defaults[p.roleId],owner=team.members.find(m=>m.id===ownerId);
  if(!owner?.review?.enabled)continue;
  const reviewer=team.members.find(m=>m.id===owner.review.reviewerId&&m.id!==ownerId);
  if(!reviewer){errors.push(owner.name+'：已启用成果复审，请选择同团队的另一位有效 Bot');continue}
  const rid='dual-review-'+p.id,cid='dual-check-'+p.id;
  const review=n(rid,p.name+' · 独立复审',reviewer.roleIds[0],[p.id],{kind:'review',targetProducerId:p.id,dualProducerId:p.id,projectReview:true,configuredReviewerId:reviewer.id,access:'read',strictRead:true,workspace:'shared',skills:'code-review',outputArtifact:p.outputArtifact+'复审记录',instructions:'核对当前产物版本和原任务验收条件；给出通过或具体问题清单，返回原执行者。',acceptance:'只确认本次产物版本；问题未闭合不得通过'});
  const check=n(cid,p.name+' · 复审确认',null,[p.id,rid],{kind:'quality',projectReview:true,gate:{policy:'independent-sessions',reviewIds:[rid],testIds:[]},outputArtifact:'复审确认记录',acceptance:'指定评审 Bot 的当前版本结论通过；无未关闭问题'});
  selections.nodes[rid]=reviewer.id;
  d.nodes=d.nodes.map(x=>x.deps.includes(p.id)?{...x,deps:[...new Set([...x.deps,cid])]}:x);
  d.nodes.splice(d.nodes.findIndex(x=>x.id===p.id)+1,0,review,check);
 }
 // A's configured review already fulfills the independent review of the same simple-work artifact.
 const direct=d.nodes.find(n=>n.id==='dual-review-work');
 if(direct&&d.nodes.some(n=>n.id==='review')){
  d.nodes=d.nodes.filter(n=>n.id!=='review').map(n=>({...n,deps:[...new Set(n.deps.flatMap(x=>x==='review'?[direct.id,'dual-check-work']:[x]))],...(n.gate?{gate:{...n.gate,reviewIds:(n.gate.reviewIds??[]).map(x=>x==='review'?direct.id:x)}}:{})}));
 }
 // Unconfigured necessary final review is arranged by the lead from the actual project roster.
 for(const r of d.nodes.filter(n=>n.kind==='review'&&!n.configuredReviewerId)){
  const producerIds=r.target==='integration'?d.nodes.filter(n=>n.kind==='integrate').map(n=>n.id):r.deps;
  const owners=new Set(producerIds.map(id=>{const n=d.nodes.find(x=>x.id===id);return n&&(selections.nodes[id]??team.defaults[n.roleId])}));
  const eligible=team.members.filter(m=>!owners.has(m.id)&&m.roleIds.some(id=>['spec','standard','tester'].includes(id)));
  const reviewer=eligible.find(m=>m.id===team.defaults[r.roleId])??eligible[0];
  if(reviewer){r.roleId=reviewer.roleIds[0];selections.nodes[r.id]=reviewer.id}
 }
 d.starts=d.nodes.filter(n=>!n.deps.length).map(n=>n.id);
 d.ends=d.nodes.filter(n=>!d.nodes.some(x=>x.deps.includes(n.id))).map(n=>n.id);
 d.botFirstV11=true;
 return {definition:d,overrides:selections,errors};
}
export function launchCandidate({team,project,mode,goal,workflow,complexity,overrides={},catalog=roleCatalog,inventory=profiles}){
 if(!goal?.trim()||!project||!team||mode==='fixed'&&!workflow)return {errors:['需要填写目标并选择项目团队'],warnings:[]};
 if(team.active===false)return {errors:['项目团队已暂停接收新工作'],warnings:[]};
 if(mode==='fixed'&&!workflow)return {errors:['请选择一个有效的固定工作流'],warnings:[]};
 // A solo path is allowed only for explicit synthetic non-modifying goals, never as a shortcut to skip code review.
 if(complexity==='solo-change'&&(!team.policy.allowSoloChange||!isTinyPresentationChange(goal)))return {errors:['只有团队明确启用且符合低风险展示/文案小改动规则，才可用单人修改路径'],warnings:[]};
 if(complexity==='solo'&&syntheticComplexity(goal)!=='solo')return {errors:['仅明确非修改型工作允许单人路径；修改任务必须保留必要评审'],warnings:[]};
 let definition,reviewErrors=[];
 if(team.botFirstV12&&mode==='adaptive'){const x=buildB12Plan(team,goal,overrides);definition=x.definition;overrides=x.overrides;reviewErrors=x.errors;}
 else{definition=withHumanGates(mode==='fixed'?workflow:adaptiveDefinition(team.policy,goal,complexity),team,overrides);if(team.botFirstV11){const x=materializeProjectBotPlan(definition,team,overrides);definition=x.definition;overrides=x.overrides;reviewErrors=x.errors;}}
 if(team.botFirst){definition.nodes=definition.nodes.map(n=>{const member=team.members.find(m=>m.id===(overrides.nodes?.[n.id]??overrides.roles?.[n.roleId]??team.defaults[n.roleId]));if(!member)return n;const mounted=(member.skills??'').split(' · ').filter(Boolean);return {...n,skills:(n.skills??'').split(' · ').filter(s=>mounted.includes(s)).join(' · '),optionalSkills:''};});}
 const resolved=resolveConfig(definition,team,inventory,overrides,catalog);
 const input={definition,goal,project:project.id,origin:{teamId:team.id,projectId:project.id,mode,teamRevision:team.revision,managerId:team.managerId},overrides};
 const signature=launchSignature(input,team,inventory,catalog);
 return {...resolved,errors:[...resolved.errors,...reviewErrors],definition,input,signature};
}
export function prepareCandidate(records,candidate,team,project,requestId,now){
 if(candidate.errors.length)throw new Error('预检阻塞');
 return prepareLaunch(records,{key:launchKey('project:'+project.id,requestId),requestId,prepareId:'prepare-'+requestId,source:'project:'+project.id,teamId:team.id,input:candidate.input,signature:candidate.signature,configuration:candidate.configuration,warnings:candidate.warnings},now);
}
export function acceptCandidate(records,record,candidate,{runId,now,ack,project,team,source,mode,taskId,externalActiveMemberIds=[]}){
 const errors=[...candidate.errors,...(candidate.warnings.length&&!ack?['提示未知悉']:[])];
 const out=resolveLaunch(records,record.key,{action:'accept',now,signature:candidate.signature,errors,runId});
 if(out.record?.status!=='accepted'||out.record.runId!==runId||record.status==='accepted')return {...out,run:null};
 const created=newRun(record.input.definition,record.input.goal,project.name,record.configuration,{id:runId,managerId:team.managerId,approvedWarnings:record.warnings,source,launchRequest:{requestId:record.requestId,prepareId:record.prepareId}});
 const run=advance(created.definition.botFirstV12?{...created,externalActiveMemberIds:[...externalActiveMemberIds]}:created);
 return {...out,run:{...run,mode:mode==='fixed'?'固定工作流':'动态团队协作',taskId,projectId:project.id,teamId:team.id,managerId:team.managerId,teamHome:team.home,displayName:record.input.goal,userAccepted:false}};
}

// Only an explicitly frozen dynamic policy can auto-confirm a clean plan. Warnings, ambiguities,
// human decisions and unknown receipts always require explicit handling; fixed flow unchanged.
export function applyTeamAutomation(input,currentProfiles=profiles){
 let run=input;
 if(!run.definition.adaptive||run.paused||run.stopped)return run;
 if(run.definition.adaptive.autoRework){
  for(const n of allNodes(run).filter(n=>n.state==='failed')){
   if(n.kind==='decision'||n.kind==='quality')continue;
   if(reviewExecutionFault(run,n)){
    // All four distinct current-version failures remain; only the affected work stops automatic rework.
    const attemptId=currentAttempt(n)?.id;
    if(!run.events.some(e=>e.kind==='review-exhausted'&&e.nodeId===n.id&&e.attemptId===attemptId)){
     run=cp(run);run.events.push({at:Date.now(),kind:'review-exhausted',nodeId:n.id,attemptId,text:'执行故障：首次评审及三次返工复审均未通过。负责人汇总问题和版本后反馈给你；不再自动返工，不跳过必要评审。'});
    }
    continue;
   }
   if(n.failureKind==='temporary'&&n.retries<run.limits.maxRetries){run=retry(run,n.id);continue}
   const targets=reworkTargets(run,n.id).filter(t=>t.reworks<run.limits.maxRework);
   const explicit=n.targetProducerId??(n.target==='integration'?run.nodes.find(x=>x.kind==='integrate')?.id:null);
   const target=explicit?targets.find(t=>t.id===explicit):targets.length===1?targets[0]:null;
   if(target)run=rework(run,n.id,target.id)
  }
 }
 if(groupNode(run)?.state==='waiting'&&run.plan?.state==='draft'&&run.definition.adaptive.confirmPlan===false){
  const check=planCheck(run,currentProfiles);
  if(!check.errors.length&&!check.warnings.length)run=confirmPlan(run,run.plan.revision,false,currentProfiles,{automatic:true})
 }
 return run
}

export function teamCapabilityDirectory(team){
 return {teamId:team.id,revision:team.revision,members:team.members.map(m=>({id:m.id,name:m.name,roles:[...m.roleIds],description:m.description??'',sopPath:team.home+'/members/'+m.id+'/SOP.md',sop:m.sop??'',definitionRevision:m.definitionRevision,modelId:m.modelId,profileId:m.profileId,skills:m.skills}))};
}


// B12 synthetic multi-Work projection: one active or unknown attempt per project member.
// It is deliberately memory-only (not a production resource manager or durable queue).
export function activeMembersElsewhere(runs,teamId,excludeRunId){
 return [...new Set(runs.filter(r=>r.id!==excludeRunId&&r.teamId===teamId).flatMap(r=>allNodes(r)
  .filter(n=>['running','unknown'].includes(n.state))
  .map(n=>r.configuration.nodeBindings[n.id]?.binding?.memberId).filter(Boolean)))];
}
export function withB12Busy(run,runs){
 return run.definition.botFirstV12?{...run,externalActiveMemberIds:activeMembersElsewhere(runs,run.teamId,run.id)}:run;
}
export function wakeB12Runs(runs){
 let result=[...runs];
 // Existing Work list inserts new entries at the front; wake oldest eligible first.
 for(let i=result.length-1;i>=0;i--)if(result[i].definition.botFirstV12)result[i]=advance(withB12Busy(result[i],result));
 return result;
}
