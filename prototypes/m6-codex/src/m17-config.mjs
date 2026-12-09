// Synthetic configuration and preflight; no real profile, permission or Skill lookup.
import {baseRoles,defaultTeam,inventories,fixtureSkills,projectSkills,requiresRole,kinds} from './m17-fixtures.mjs';
export {baseRoles,defaultTeam,inventories};
const splitSkills=s=>String(s??'').split(/[·,，\n]/u).map(x=>x.trim()).filter(Boolean);
const unique=items=>[...new Set(items)];
export const effortLabel=e=>({low:'低',medium:'中',high:'高',max:'最高',standard:'固定档'}[e]??'档位未知');
export function modelBinding(member,profiles){
  const profile=profiles.find(p=>p.id===member?.profileId);
  const model=profile?.models.find(m=>m.id===member?.modelId);
  return profile&&model?{profile,model,effort:member.effort??model.defaultEffort??null}:null;
}
export function bindAll(team,profile){
  return {...team,members:team.members.map(m=>({...m,profileId:profile.id,modelId:profile.models[0]?.id??'',effort:profile.models[0]?.defaultEffort??null}))};
}
export function updateMember(team,member){
  const members=team.members.some(m=>m.id===member.id)?team.members.map(m=>m.id===member.id?member:m):[...team.members,member];
  const defaults={...team.defaults};
  for(const [role,id] of Object.entries(defaults))if(id===member.id&&!member.roleIds.includes(role))delete defaults[role];
  for(const role of member.roleIds)if(!members.some(m=>m.id!==member.id&&m.roleIds.includes(role))&&!defaults[role])defaults[role]=member.id;
  return {...team,members,defaults};
}
export function setDefault(team,roleId,memberId){
  if(!memberId){
    const defaults={...team.defaults};delete defaults[roleId];
    return {...team,defaults};
  }
  if(!team.members.some(m=>m.id===memberId&&m.roleIds.includes(roleId)))return team;
  return {...team,defaults:{...team.defaults,[roleId]:memberId}};
}
export function resourcePlan(node,binding){
  if(!requiresRole(node))return {strategy:'host',label:'宿主 / 人工，不启动 Worker',reason:''};
  if(node.access==='read'){
    if(binding?.trustedRead)return {strategy:'read-parallel',label:'可信只读 · 稳定版本',reason:'合成能力：仅该配置可证明强制只读'};
    if(node.strictRead)return {strategy:'blocked',label:'阻塞 · 无可信只读',reason:'指定配置无法证明强制只读'};
    return {strategy:'serial',label:'提示只读 · 按写入型串行管理',reason:'未经宿主证明强制只读，仍须不修改目标文件，不增加授权',warning:true};
  }
  return node.workspace==='shared'?{strategy:'serial',label:'专属集成目录 · 串行',reason:'共享目录实际写入互斥'}:{strategy:'worktree',label:'独立 Worktree',reason:'使用冻结输入版本，合成独立工作副本'};
}
function snapshotMember(member,profiles){
  const resolved=modelBinding(member,profiles);
  return {...structuredClone(member),binding:resolved?{
    profileId:resolved.profile.id,profile:resolved.profile.name,profileRevision:resolved.profile.revision,
    trustedRead:resolved.profile.trustedRead,modelId:resolved.model.id,model:resolved.model.label,identity:resolved.model.identity,effort:resolved.effort,efforts:[...(resolved.model.efforts??[])]
  }:null};
}
export function candidatesFor(configuration,roleId){return configuration.members.filter(m=>m.roleIds.includes(roleId))}
export function resolveCandidate(configuration,roleId,memberId){
  const member=candidatesFor(configuration,roleId).find(m=>m.id===memberId);
  if(!member?.binding)return null;
  const role=configuration.catalog.find(r=>r.id===roleId);
  return {memberId:member.id,name:member.name,roleId,roleName:role?.name??roleId,
    memberSkills:member.skills,roleSkills:role?.skills??'',...member.binding};
}
function skillsFor(configuration,node,binding){
  const required=unique(splitSkills(node.skills)),optional=unique(splitSkills(node.optionalSkills));
  const choices=configuration.skillOptions?.[node.id]??[];
  const unknownOptions=choices.filter(c=>!optional.includes(c.skill)||!String(c.reason??'').trim());
  const selectedOptional=choices.filter(c=>optional.includes(c.skill)&&String(c.reason??'').trim());
  const layers={role:unique([...splitSkills(binding?.roleSkills),...splitSkills(binding?.memberSkills)]),node:required,project:configuration.projectSkills};
  const selected=unique([...layers.project,...layers.role,...required,...selectedOptional.map(c=>c.skill)]);
  return {...layers,primary:required[0]??null,companions:required.slice(1),optional,selectedOptional,unknownOptions,selected,missing:selected.filter(s=>!fixtureSkills.has(s))};
}
export function prepareBinding(configuration,node,memberId){
  const chosen=memberId||configuration.roleBindings[node.roleId]?.memberId;
  const binding=resolveCandidate(configuration,node.roleId,chosen);
  const errors=[];
  if(!binding)errors.push(`${node.name}：指定成员或本机模型不可用（不自动替换）`);
  if(binding?.efforts?.length&&!binding.efforts.includes(binding.effort))errors.push(`${node.name}：合成模型推理档位无效，须重新选择`);
  const resources=resourcePlan(node,binding);
  if(resources.strategy==='blocked')errors.push(`${node.name}：${resources.reason}`);
  const skills=skillsFor(configuration,node,binding);
  if(new Set(skills.selectedOptional.map(c=>c.skill)).size!==skills.selectedOptional.length||skills.optional.some(s=>skills.node.includes(s)))errors.push(`${node.name}：条件方法与必要方法重复或重复选择`);
  if(skills.unknownOptions.length)errors.push(`${node.name}：条件 Skill 未声明或缺少选择依据`);
  if(skills.missing.length)errors.push(`${node.name}：缺少合成 Skill 目录中的 ${skills.missing.join('、')}`);
  return {binding,resources,skills,errors};
}
export function compareModels(bindings){
  if(bindings.some(b=>!b?.identity))return 'unverifiable';
  return new Set(bindings.map(b=>b.identity)).size===bindings.length?'proven_different':'proven_same';
}
export function resolveConfig(template,team,profiles,overrides={},catalog=baseRoles){
  const configuration={teamId:team?.id,teamName:team?.name,members:(team?.members??[]).map(m=>snapshotMember(m,profiles)),catalog:structuredClone(catalog),skillOptions:structuredClone(overrides.skillOptions??{}),projectSkills:[...projectSkills],roleBindings:{},nodeBindings:{}};
  const errors=validateWorkflow(template,catalog),warnings=[],reviewChecks=[];
  const verify=template.nodes.find(n=>n.requiresVerification),prep=template.nodes.find(n=>n.verificationPrep);
  if(verify){
    const state=overrides.projectVerification??'ready';
    configuration.projectVerification={state,prepId:prep?.id,requiredBy:verify.id};
    if(!['ready','missing','stale','unapproved'].includes(state))errors.push('项目验证入口状态无效');
    if(state==='unapproved')errors.push('项目必需验证入口未就绪，且本次没有准备授权');
    if(prep&&(configuration.skillOptions[prep.id]??[]).some(c=>['create-verification-skill','maintain-verification-skill'].includes(c.skill)))errors.push('项目验证准备方法由入口状态和已批准条件选择，不允许同时或额外手工启用');
    if(['missing','stale'].includes(state)){
      const skill=state==='missing'?'create-verification-skill':'maintain-verification-skill';
      if(!prep||!splitSkills(prep.optionalSkills).includes(skill))errors.push('项目验证入口未就绪，定义缺少获准的准备方法');
      else configuration.skillOptions[prep.id]=[...(configuration.skillOptions[prep.id]??[]).filter(c=>c.skill!==skill),{skill,reason:state==='missing'?'项目入口缺失；本次准备用例阶段按已批准条件生成候选并自验':'项目入口漂移；本次准备用例阶段按已批准条件维护候选并自验',automatic:true}];
    }
  }
  if(!team)errors.push('请选择执行团队');
  const required=unique(template.nodes.filter(requiresRole).map(n=>n.roleId));
  for(const role of required){
    const memberId=overrides.roles?.[role]||team?.defaults?.[role];
    const chosen=resolveCandidate(configuration,role,memberId);
    if(!memberId&&template.nodes.some(n=>requiresRole(n)&&n.roleId===role&&!overrides.nodes?.[n.id]))errors.push(`未绑定角色：${catalog.find(r=>r.id===role)?.name??role}`);
    // Explicit node selections can satisfy static nodes even if the default is currently invalid;
    // the task group still needs a valid proposed default, unless explicitly selected for the group.
    configuration.roleBindings[role]=chosen??{memberId};
  }
  for(const node of template.nodes.filter(requiresRole)){
    const result=prepareBinding(configuration,node,overrides.nodes?.[node.id]);
    configuration.nodeBindings[node.id]={...result,errors:undefined};
    errors.push(...result.errors);
    if(result.resources.warning)warnings.push(`${node.name}：${result.resources.reason}`);
  }
  const reviews=reviewContracts(template,configuration);
  errors.push(...reviews.errors);reviewChecks.push(...reviews.checks);
  configuration.preflightErrors=unique(errors);
  return {configuration,errors:configuration.preflightErrors,warnings:unique(warnings),reviewChecks};
}

// Fictional effort order is supplied by each model fixture, never inferred from unlike labels.
export function compareReviewPair(review,producer,strict=false,projectReview=false){
  if(!review||!producer)return {state:'missing',error:'评审或研发成员未绑定'};
  if(projectReview)return review.memberId&&producer.memberId&&review.memberId!==producer.memberId?{state:'independent-bot',error:null}:{state:'same',error:'独立复审必须由另一位 Bot 执行'};
  const known=!!review.identity&&!!producer.identity;
  if(known&&review.identity!==producer.identity)return {state:'different',error:null};
  const same=known&&review.identity===producer.identity||!!review.profileId&&review.profileId===producer.profileId&&review.modelId===producer.modelId;
  if(strict)return {state:same?'same':'unverifiable',error:'严格跨模型评审不满足（'+(same?'存在同一模型':'底层模型身份无法确认')+'），不得在启动时降低要求'};
  if(!same)return {state:'unverifiable',error:null,note:'底层模型身份无法确认；只认独立会话，不称跨模型'};
  const r=review.efforts??[],p=producer.efforts??[];
  if(!r.length||JSON.stringify(r)!==JSON.stringify(p)||!r.includes(review.effort)||!p.includes(producer.effort))
    return {state:'effort-unknown',error:'同模型评审推理等级无法核实'};
  return r.indexOf(review.effort)>=p.indexOf(producer.effort)?{state:'same',error:null}:{state:'effort-low',error:'同模型评审推理等级低于研发（'+effortLabel(producer.effort)+' → '+effortLabel(review.effort)+'）'};
}
// For the integration review, compare with the actual group Tickets and integration producer;
// for a design/specialized review, compare the explicit directly produced input.
export function reviewedProducerIds(nodes,review){
  if(review.b12TargetOnly&&review.targetProducerId)return [review.targetProducerId];
  if(review.target==='integration')return nodes.filter(n=>(n.kind==='group'||n.kind==='integrate')&&hasAncestor(nodes,review.id,x=>x.id===n.id)).map(n=>n.id);
  return review.deps.filter(id=>nodes.some(n=>n.id===id&&['group','work','integrate'].includes(n.kind)));
}
export function reviewContracts(template,configuration,groupSelections={}){
  const errors=[],checks=[],nodes=template.nodes,pairsByReview={};
  for(const review of nodes.filter(n=>n.kind==='review')){
    const strict=nodes.some(n=>n.kind==='quality'&&n.gate?.policy==='different-models'&&n.gate.reviewIds?.includes(review.id));
    const binding=configuration.nodeBindings[review.id]?.binding;
    pairsByReview[review.id]=[];
    for(const id of reviewedProducerIds(nodes,review)){
      const selections=groupSelections[id]??[configuration.nodeBindings[id]?.binding];
      for(const producer of selections){
        if(review.dualProducerId===id&&binding?.memberId&&binding.memberId===producer?.memberId)errors.push(review.name+'：双人闭环要求不同 Bot 实例');
        const pair=compareReviewPair(binding,producer,strict,review.projectReview===true);pairsByReview[review.id].push(pair);
        if(pair.error)errors.push(review.name+'：'+pair.error);
      }
    }
  }
  for(const node of nodes.filter(n=>n.kind==='quality'&&n.gate?.reviewIds?.length)){
    const bindings=node.gate.reviewIds.map(id=>configuration.nodeBindings[id]?.binding);
    const slotState=compareModels(bindings),pairs=node.gate.reviewIds.flatMap(id=>pairsByReview[id]??[]);
    const state=slotState==='unverifiable'||pairs.some(p=>['unverifiable','missing'].includes(p.state))?'unverifiable':slotState==='proven_same'||pairs.some(p=>['same','effort-unknown','effort-low'].includes(p.state))?'proven_same':'proven_different';
    const missing=bindings.some(b=>!b);
    const duplicate=node.gate.distinctMembers&&new Set(bindings.map(b=>b?.memberId)).size!==bindings.length;
    if(missing||duplicate)errors.push(node.name+'：评审槽位成员不满足独立性要求');
    if(node.gate.policy==='different-models'&&state!=='proven_different')errors.push(node.name+'：严格跨模型评审不满足（'+(state==='unverifiable'?'底层模型身份无法确认':'存在同一模型')+'），不得在启动时降低要求');
    checks.push({nodeId:node.id,policy:node.gate.policy,state,duplicate});
  }
  return {errors:unique(errors),checks};
}
// Validate a graph against declared scope, not inferred entry points.
export function graphErrors(nodes,starts,ends,name='流程'){
  const errors=[],ids=new Set(nodes.map(n=>n.id)),byId=new Map(nodes.map(n=>[n.id,n]));
  if(!nodes.length)errors.push(`${name}不能为空`);
  if(ids.size!==nodes.length||nodes.some(n=>!n.id))errors.push(`${name}标识重复或缺失`);
  if(!starts.length||starts.some(id=>!ids.has(id)))errors.push(`${name}缺少有效的明确起点`);
  if(!ends.length||ends.some(id=>!ids.has(id)))errors.push(`${name}缺少有效的完成边界`);
  for(const n of nodes){
    if(n.deps.some(d=>d===n.id||!ids.has(d))||unique(n.deps).length!==n.deps.length)errors.push(`${n.name||n.id}：依赖无效或悬空`);
    if((n.deps.length===0)!==starts.includes(n.id))errors.push(`${n.name||n.id}：无前置节点必须显式声明为起点，起点不能有前置`);
    if(!nodes.some(x=>x.deps.includes(n.id))!==ends.includes(n.id))errors.push(`${n.name||n.id}：叶节点必须显式声明完成边界`);
  }
  const active=new Set(),done=new Set();
  function visit(id){
    if(active.has(id))return true;
    if(done.has(id)||!byId.has(id))return false;
    active.add(id);
    if(byId.get(id).deps.some(visit))return true;
    active.delete(id);done.add(id);return false;
  }
  if(nodes.some(n=>visit(n.id)))errors.push(`${name}存在循环依赖，不能保存或确认`);
  const reachable=new Set(starts.filter(id=>ids.has(id)));
  for(let i=0;i<nodes.length;i++)for(const n of nodes)if(n.deps.length&&n.deps.every(d=>reachable.has(d)))reachable.add(n.id);
  if(nodes.some(n=>!reachable.has(n.id)))errors.push(`${name}存在不可达节点`);
  const reachesEnd=new Set(ends.filter(id=>ids.has(id)));
  for(let i=0;i<nodes.length;i++)for(const n of nodes)if(nodes.some(x=>reachesEnd.has(x.id)&&x.deps.includes(n.id)))reachesEnd.add(n.id);
  if(nodes.some(n=>!reachesEnd.has(n.id)))errors.push(`${name}存在无法到达完成边界的节点`);
  return unique(errors);
}
export function validateWorkflow(template,catalog){
  const nodes=template.nodes??[],errors=graphErrors(nodes,template.starts??[],template.ends??[]);
  if(!template.name?.trim())errors.push('请输入工作流名称');
  if(template.limits){
    for(const [key,label,min] of [['maxWorkers','最大并发 Worker',1],['maxTickets','任务组容量',1],['maxRetries','重试上限',0],['maxRework','返工上限',0],['maxDispatches','派发次数上限',1]]){
      if(!Object.hasOwn(template.limits,key)||key==='maxDispatches'&&template.limits[key]===null)continue;
      if(!Number.isInteger(template.limits[key])||template.limits[key]<min)errors.push(label+'须为大于等于 '+min+' 的整数');
    }
  }
  for(const n of nodes){
    if(!n.name.trim())errors.push('请填写每个步骤的名称');
    if(!Object.hasOwn(kinds,n.kind))errors.push(`${n.name}：未知节点类型`);
    if(requiresRole(n)&&!catalog.some(r=>r.id===n.roleId))errors.push(`${n.name}：缺少角色`);
    if(n.kind==='quality'){
      const g=n.gate??{reviewIds:[],testIds:[]};
      for(const id of g.reviewIds??[])if(!n.deps.includes(id)||!nodes.some(x=>x.id===id&&x.kind==='review'))errors.push(`${n.name}：评审槽位必须是明确前置评审节点`);
      for(const id of g.testIds??[])if(!n.deps.includes(id)||!nodes.some(x=>x.id===id&&x.evidenceKind==='test'))errors.push(`${n.name}：测试凭据槽位无效`);
      if(g.policy==='different-models'&&(g.reviewIds??[]).length<2&&!(g.reviewIds??[]).some(id=>{const review=nodes.find(x=>x.id===id);return review&&reviewedProducerIds(nodes,review).length;}))errors.push(`${n.name}：严格跨模型需可比较的生产者与评审槽位，或两个独立评审槽位`);
      if(!n.deps.length)errors.push(`${n.name}：宿主关卡至少需要一项前置证据`);
    }
    if(n.targetProducerId&&!n.deps.includes(n.targetProducerId))errors.push(`${n.name}：证据目标生产节点必须是明确前置`);
    if(n.target==='integration'&&n.kind!=='integrate'&&!hasAncestor(nodes,n.id,x=>x.kind==='integrate'))errors.push(`${n.name}：缺少前置集成版本`);
  }
  if(nodes.filter(n=>n.kind==='group').length>1)errors.push('首期每个工作流最多一个动态任务组（演示边界）');
  return unique(errors);
}
function hasAncestor(nodes,id,test,seen=new Set()){
  if(seen.has(id))return false;seen.add(id);
  return (nodes.find(n=>n.id===id)?.deps??[]).some(dep=>{
    const node=nodes.find(n=>n.id===dep);return node&&(test(node)||hasAncestor(nodes,dep,test,seen));
  });
}
export function validatePlan(plan,group,configuration,maxTickets,currentProfiles){
  const tickets=plan.tickets??[],errors=[],resolved=[];
  if(!tickets.length||tickets.length>maxTickets)errors.push(`任务清单须包含 1–${maxTickets} 项（合成限额）`);
  if(tickets.some(t=>!t.name.trim()||!t.instructions.trim()||!t.acceptance.trim()))errors.push('每项 Ticket 必须有名称、目标及交付要求');
  // Within an explicitly proposed plan, all declared roots/leaves are part of the confirmation.
  errors.push(...graphErrors(tickets,tickets.filter(t=>!t.deps.length).map(t=>t.id),tickets.filter(t=>!tickets.some(x=>x.deps.includes(t.id))).map(t=>t.id),'任务组'));
  for(const ticket of tickets){
    if(ticket.roleId!==group.roleId)errors.push(`${ticket.name}：不属于任务组允许角色`);
    const proposed={...group,...ticket,id:group.id,kind:'work',access:group.access,workspace:group.workspace,strictRead:group.strictRead,skills:group.skills};
    const memberId=ticket.memberId||configuration.nodeBindings[group.id]?.binding?.memberId||configuration.roleBindings[group.roleId]?.memberId;
    const result=prepareBinding(configuration,proposed,memberId);
    if(currentProfiles&&result.binding){
      const profile=currentProfiles.find(p=>p.id===result.binding.profileId);
      const model=profile?.models.find(m=>m.id===result.binding.modelId);
      if(!model||profile.revision!==result.binding.profileRevision||profile.trustedRead!==result.binding.trustedRead||model.identity!==result.binding.identity||JSON.stringify(model.efforts??[])!==JSON.stringify(result.binding.efforts??[])||!!model.efforts?.length&&!model.efforts.includes(result.binding.effort)){
        result.errors.push(`${ticket.name}：启动时冻结的 Profile / 模型能力已变化，待重新配置或新运行；不自动换人`);
      }
    }
    errors.push(...result.errors);
    resolved.push({...ticket,...result});
  }
  return {errors:unique(errors),resolved,warnings:resolved.filter(t=>t.resources.warning).map(t=>`${t.name}：${t.resources.reason}`)};
}
