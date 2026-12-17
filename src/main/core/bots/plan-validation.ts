import type {
  BotPlanDocument,BotPlanTask,BotPlanTicket,BotPlanNodeRef,BotPlanOutputRef,BotPlanQualityCheck,BotPlanDiagnostic,
} from '@shared/bot-plan';
import { botPlanNodeKey,botPlanOutputKey } from '@shared/bot-plan';
import type { BotTeamRules } from '@shared/bot-config';
import type { BotTeamService } from './team-service';
import type { BotWorkService } from './work-service';
import {markdownTemplate} from './work-markdown';
import {documentWorkPolicyId} from './private-lead-workspace';

export type PlanValidationContext={
  requirement:ReturnType<BotWorkService['current']>;
  softwareTargets?:readonly BotPlanOutputRef[];
  verifyMethod?:(capabilityId:string,packageDigest:string)=>string|null;
  team:{members:readonly {
    id:ReturnType<BotTeamService['getTeam']>['members'][number]['id'];
    state:ReturnType<BotTeamService['getTeam']>['members'][number]['state'];
    revision:{config:Pick<ReturnType<BotTeamService['getTeam']>['members'][number]['revision']['config'],'roleKeys'|'skills'>;
      review:ReturnType<BotTeamService['getTeam']>['members'][number]['revision']['review']};
  }[];ruleRevision:{rules:BotTeamRules}};
};
type Task=BotPlanTask|BotPlanTicket;
export type PlanTaskContract={ref:BotPlanNodeRef;task:Task;stageId:string;path:string};
type Output=Task['outputs'][number];
const sameSet=<T>(a:readonly T[],b:readonly T[])=>a.length===b.length&&a.every(value=>b.includes(value));
const overlaps=(a:string,b:string)=>a==='.'||b==='.'||a===b||a.startsWith(b+'/')||b.startsWith(a+'/');
const conditionApplies=(condition:BotTeamRules['rules'][number]['when'][number],output:Output,context:PlanValidationContext,participants:Set<string>)=>{
  switch(condition.kind){
    case 'artifact-type':return condition.value===output.artifactType;
    case 'template-kind':return condition.value===output.template.kind;
    case 'work-type':return condition.workTypeId===context.requirement.workTypeId;
    case 'member-participation':return participants.has(condition.instanceId);
    // Before actual work, a change-kind claim is NOT evidence of exemption.
    // Include all potentially applicable checks; final gate evaluates facts.
    case 'change-kind':return true;
  }
};
const checkBindingKey=(check:BotPlanQualityCheck)=>{
  switch(check.binding.kind){
    case 'team-rule':return 'rule:'+check.binding.ruleId+':'+check.binding.checkKey;
    case 'member-review':return 'member:'+check.binding.authorInstanceId;
    case 'ordinary-bug-review':return 'bug:'+check.binding.reviewerInstanceId;
  }
};

/**
 * Checks the leader's complete candidate. Graph nodes include private start/end
 * barriers for groups; those are NOT dispatchable tasks and never count as
 * Agents. A valid graph remains a candidate until the actual host seals it.
 * Path/method requests here are not native enforcement or actual grants.
 */
export function validateBotPlan(document:BotPlanDocument,context:PlanValidationContext){
  const diagnostics:BotPlanDiagnostic[]=[];
  const issue=(code:string,path:string,message:string)=>{if(diagnostics.length<2048)diagnostics.push({code,path,message});};
  const requirement=context.requirement;
  if(document.requirement.revisionId!==requirement.id||document.requirement.digest!==requirement.digest)
    issue('requirement-version','requirement','计划未绑定当前确认稿的精确修订和摘要');
  const criterionIds=new Set(requirement.acceptanceCriteria.map(c=>c.id));
  if(!criterionIds.size)issue('requirement-acceptance','requirement','当前确认稿没有可机器引用的验收条件');
  const stageIds=new Set<string>();
  document.stages.forEach((stage,i)=>{if(stageIds.has(stage.id))issue('duplicate-stage','stages.'+i+'.id','阶段 ID 重复');stageIds.add(stage.id);});
  const tasks=new Map<string,PlanTaskContract>(),top=new Map<string,BotPlanDocument['entries'][number]>();
  const graph=new Map<string,Set<string>>();
  const addGraph=(id:string)=>{if(!graph.has(id))graph.set(id,new Set());};
  function addTask(ref:BotPlanNodeRef,task:Task,stageId:string,path:string) {
    const id=botPlanNodeKey(ref);
    if(tasks.has(id)){issue('duplicate-node',path+'.id','稳定任务/票 ID 重复：'+id);return;}
    tasks.set(id,{ref,task,stageId,path});addGraph(id);
  }
  document.entries.forEach((entry,i)=>{
    const path='entries.'+i;
    if(top.has(entry.id)){issue('duplicate-node',path+'.id','计划顶层 ID 重复：'+entry.id);return;}
    top.set(entry.id,entry);
    if(!stageIds.has(entry.stageId))issue('missing-stage',path+'.stageId','阶段引用不存在');
    if(entry.kind==='task')addTask({itemId:entry.id},entry,entry.stageId,path);
    else{
      addGraph(entry.id+'#start');addGraph(entry.id+'#end');
      entry.tickets.forEach((ticket,t)=>addTask({itemId:entry.id,ticketId:ticket.id},ticket,entry.stageId,path+'.tickets.'+t));
    }
  });
  if(tasks.size>512){issue('plan-size','entries','本次计划超过宿主单次可安全验证的 512 个实际任务；请按真实阶段分修订');return {diagnostics,tasks:[] as PlanTaskContract[],dependencies:new Map<string,string[]>()};}
  const completion=(ref:BotPlanNodeRef,topOnly=false)=>{
    if(topOnly&&ref.ticketId!==undefined)return null;
    const entry=top.get(ref.itemId);
    if(!entry)return null;
    if(ref.ticketId!==undefined)return tasks.has(botPlanNodeKey(ref))?botPlanNodeKey(ref):null;
    return entry.kind==='group'?entry.id+'#end':entry.id;
  };
  function edge(target:string,dependency:string|null,path:string,correction='前置引用不存在或跨任务组边界'){
    if(!dependency||!graph.has(dependency)){issue('missing-dependency',path,correction);return;}
    if(target===dependency){issue('self-dependency',path,'任务不能依赖自身');return;}
    graph.get(target)?.add(dependency);
  }
  for(const [i,entry] of document.entries.entries()){
    if(top.get(entry.id)!==entry)continue;
    const path='entries.'+i,target=entry.kind==='group'?entry.id+'#start':entry.id;
    for(const [n,ref] of entry.dependsOn.entries())edge(target,completion(ref,true),path+'.dependsOn.'+n,
      '顶层前置须使用 {itemId: 顶层任务或任务组 ID}。依赖任务组时引用整组，等候其出口票。');
    if(entry.kind==='group'){
      const ticketIds=new Set(entry.tickets.map(ticket=>ticket.id));
      const actualEntry=new Set<string>(),hasSuccessor=new Set<string>();
      for(const [n,ticket] of entry.tickets.entries()){
        const ticketKey=entry.id+'/'+ticket.id;
        if(tasks.get(ticketKey)?.task!==ticket)continue;
        let internal=0;
        for(const [d,ref] of ticket.dependsOn.entries()){
          const dependency=ref.itemId===entry.id&&ref.ticketId!==undefined&&ticketIds.has(ref.ticketId)?botPlanNodeKey(ref):null;
          if(dependency&&ref.ticketId!==undefined){internal++;hasSuccessor.add(ref.ticketId);}
          edge(ticketKey,dependency,path+'.tickets.'+n+'.dependsOn.'+d,
            `组内前置须使用 {itemId: ${entry.id}, ticketId: 同组前置票 ID}。组外前置须登记在所属任务组层。`);
        }
        if(internal===0){actualEntry.add(ticket.id);edge(ticketKey,entry.id+'#start',path+'.entryTicketIds');}
      }
      const actualExit=[...ticketIds].filter(id=>!hasSuccessor.has(id));
      if(!sameSet([...actualEntry],entry.entryTicketIds))issue('group-entry',path+'.entryTicketIds','任务组入口须准确列出所有无组内前置的票');
      if(!sameSet(actualExit,entry.exitTicketIds))issue('group-exit',path+'.exitTicketIds','任务组完成边界须准确列出所有末端票');
      for(const [n,id] of entry.exitTicketIds.entries())edge(entry.id+'#end',ticketIds.has(id)?entry.id+'/'+id:null,path+'.exitTicketIds.'+n);
    }
  }
  const visiting=new Set<string>(),visited=new Set<string>();
  function visit(id:string){
    if(visited.has(id))return;
    if(visiting.has(id)){issue('dependency-cycle',tasks.get(id)?.path??'entries','依赖存在环：'+id);return;}
    visiting.add(id);for(const prev of graph.get(id)??[])visit(prev);visiting.delete(id);visited.add(id);
  }
  for(const id of graph.keys())visit(id);
  const ancestorCache=new Map<string,Set<string>>();
  function ancestors(id:string){
    const known=ancestorCache.get(id);if(known)return known;
    const seen=new Set<string>(),stack=[...(graph.get(id)??[])];
    while(stack.length){const prev=stack.pop();if(prev===undefined||seen.has(prev))continue;seen.add(prev);stack.push(...(graph.get(prev)??[]));}
    ancestorCache.set(id,seen);return seen;
  }
  const isBefore=(before:string,after:string)=>before!==after&&ancestors(after).has(before);
  function outputAt(ref:BotPlanOutputRef){const contract=tasks.get(botPlanNodeKey(ref.node));const output=contract?.task.outputs.find(o=>o.key===ref.outputKey);return contract&&output?{contract,output}:null;}
  const checkedTargets=new Set<string>();
  for(const ref of context.softwareTargets??[]){
    const key=botPlanOutputKey(ref);
    if(checkedTargets.has(key))continue;
    checkedTargets.add(key);
    const match=outputAt(ref);
    if(!match){
      issue('software-target-missing','entries','已确认的软件验证配方缺少对应产出：'+key);
    }else if(match.output.template.kind!=='implementation'){
      const index=match.contract.task.outputs.indexOf(match.output);
      issue('software-target-template',match.contract.path+'.outputs.'+index+'.template.kind',
        '已确认的软件验证目标 '+key+' 必须使用 implementation 模板。实际 Git 集成还需在任务的 integration 中声明 outputKey 和 sources。');
    }
  }
  const members=new Map(context.team.members.map(member=>[member.id,member])),participants=new Set<string>();
  const covered=new Set<string>();
  for(const [id,{task,path}] of tasks){
    participants.add(task.ownerInstanceId);
    const member=members.get(task.ownerInstanceId);
    if(!member||member.state!=='active')issue('member-unavailable',path+'.ownerInstanceId','具体成员不属于当前活跃团队');
    else if(!member.revision.config.roleKeys.includes(task.roleKey))issue('role-unavailable',path+'.roleKey','本成员没有此角色配置');
    const configuredDefault=context.team.ruleRevision.rules.roleDefaults?.find(v=>v.roleKey===task.roleKey);
    if(task.selection?.kind==='default'&&(!configuredDefault||configuredDefault.instanceId!==task.ownerInstanceId))
      issue('role-default',path+'.selection','原角色默认候选缺失或不匹配，不能静默换人');
    else if(configuredDefault&&configuredDefault.instanceId!==task.ownerInstanceId&&task.selection?.kind!=='explicit')
      issue('role-default',path+'.selection','存在本角色的原默认候选；选择其他成员须给出明确合法选择依据');

    for(const [n,criterion] of task.acceptanceCriteriaIds.entries()){
      if(!criterionIds.has(criterion))issue('missing-criterion',path+'.acceptanceCriteriaIds.'+n,'确认稿没有此验收编号：'+criterion);
      else covered.add(criterion);
      if(!task.validation.some(v=>v.criterionIds.includes(criterion)))issue('criterion-validation',path+'.validation','验收编号缺本任务的可判断验证：'+criterion);
    }
    for(const [n,val] of task.validation.entries())for(const criterion of val.criterionIds){
      if(!task.acceptanceCriteriaIds.includes(criterion)||!criterionIds.has(criterion))issue('validation-reference',path+'.validation.'+n,'验证引用不属于当前任务的确认稿验收：'+criterion);
    }
    for(const [n,val] of task.validation.entries())if(val.documentCheck){
      const check=val.documentCheck,output=task.outputs.find(o=>o.key===check.outputKey);
      if(val.defer||!output||output.template.kind==='implementation'||!markdownTemplate(output.template.kind).sections.some(([key])=>key===check.section))
        issue('document-check-contract',path+'.validation.'+n+'.documentCheck','文档核对须指向本票当前非实现产物的冻结模板段落，不能替代延期或真实测试');
    }
    for(const [n,input] of task.inputs.entries()){
      const where=path+'.inputs.'+n;
      if(input.kind==='requirement'){
        if(input.revisionId!==requirement.id||input.digest!==requirement.digest)issue('input-version',where,'输入需求版本/摘要不符');
      }else if(input.kind==='attachment'){
        if(input.revisionId!==requirement.id||!requirement.attachments.some(a=>!a.access&&a.content.id===input.contentId&&a.content.digest===input.digest))issue('input-attachment',where,'附件不属于当前确认稿可交接的准确版本');
      }else{
        const output=outputAt(input.source),before=botPlanNodeKey(input.source.node);
        if(!output)issue('input-output',where,'上游产出引用不存在');
        else if(output.output.artifactType!==input.artifactType)issue('input-artifact-type',where,'上游产出类型不符');
        if(!isBefore(before,id))issue('input-dependency',where,'引用的上游产出缺真实依赖');
      }
    }
    if(task.integration){
      const contract=task.integration,actual=task.inputs.flatMap(i=>i.kind==='output'&&outputAt(i.source)?.output.template.kind==='implementation'?[botPlanOutputKey(i.source)]:[]);
      if(task.access.mode!=='write'||task.access.workspace!=='isolated-worktree'||!task.outputs.some(o=>o.key===contract.outputKey&&o.template.kind==='implementation')||
        document.checks.some(c=>botPlanNodeKey(c.reviewer)===id)||
        !sameSet(actual,contract.sources.map(botPlanOutputKey))||contract.sources.some(s=>botPlanNodeKey(s.node)===id||!isBefore(botPlanNodeKey(s.node),id)||outputAt(s)?.output.template.kind!=='implementation'))
        issue('git-integration-contract',path+'.integration','实际集成须是明确独立 Git 写入任务，准确前置实现源与自身集成实现产物齐备；不得以复核报告或任意标签豁免前置基线');
      const write=task.access.paths.filter(p=>p.operation==='write').map(p=>p.path);
      // A dedicated integration starts from the registered HEAD. As in
      // M14GitInputAuthority.required, follow artifact inputs (including
      // review reports), not unrelated ordering dependencies.
      const pending=task.inputs.flatMap(i=>i.kind==='output'?[i.source]:[]);
      const visited=new Set<string>();
      while(pending.length){
        const ref=pending.pop()!,key=botPlanOutputKey(ref);
        if(visited.has(key))continue;
        visited.add(key);
        const upstream=outputAt(ref);
        if(!upstream)continue;
        const producer=upstream.contract.task;
        if(upstream.output.template.kind==='implementation'){
          const missing=producer.access.paths.find(p=>p.operation==='write'&&
            !write.some(root=>root==='.'||root===p.path||p.path.startsWith(root+'/')));
          if(missing){
            issue('git-integration-scope',path+'.access.paths','集成缺少前置实现 '+key+' 的写入范围：'+missing.path+'。请明确申请完整集成范围，不会自动扩大权限。');
            break;
          }
        }
        for(const input of producer.inputs)if(input.kind==='output')pending.push(input.source);
      }
    }
    for(const [n,method] of task.methods.entries()){
      if(!member?.revision.config.skills.some(s=>s.kind==='catalog'&&s.capabilityId===method.capabilityId))
        issue('method-binding',path+'.methods.'+n,'方法未挂载到实际选定成员；角色/SOP 不授予能力');
      else{
        const reason=context.verifyMethod?.(method.capabilityId,method.packageDigest);
        if(reason)issue('method-version',path+'.methods.'+n,reason);
      }
    }
    if(task.outputs.some(output=>output.template.kind==='implementation')&&
      (task.access.mode!=='write'||task.access.workspace!=='isolated-worktree'))
      issue('implementation-worktree',path+'.access','实现产物必须由原作者提交真实 Git 候选。请申请可写的独立工作树并列出准确写入路径，实际权限由启动预检确认。');
    if(task.access.mode!=='write'&&task.access.paths.some(p=>p.operation==='write'))issue('read-only-write',path+'.access','只读请求包含写操作');
    if(task.access.workspace==='private-work-documents'&&task.access.paths.length)issue('private-work-scope',path+'.access.paths','私有工作文档不能申领项目文件路径');
    if(task.access.workspace!=='private-work-documents'&&task.access.mode==='write'&&!task.access.paths.some(p=>p.operation==='write'))issue('write-scope-missing',path+'.access.paths','写入任务必须有明确的项目内路径范围');
  }
  for(const missing of criterionIds)if(!covered.has(missing))issue('criterion-uncovered','entries','计划没有覆盖已确认验收编号：'+missing);
  const list=[...tasks.entries()];
  for(let i=0;i<list.length;i++){
    const [a,first]=list[i],writes=first.task.access.paths.filter(p=>p.operation==='write');
    if(!writes.length)continue;
    for(let j=i+1;j<list.length;j++){
      const [b,second]=list[j];if(isBefore(a,b)||isBefore(b,a))continue;
      if(writes.some(p=>second.task.access.paths.some(q=>q.operation==='write'&&overlaps(p.path,q.path))))issue('write-overlap',second.path+'.access.paths','无依赖的写范围与 '+a+' 冲突');
    }
  }

  // Bind every requested check to a real output, actual reviewer task and
  // frozen rule. Unknown change facts never silently remove potential gates.
  const checkMap=new Map<string,BotPlanQualityCheck>(),checkTargets=new Map<string,BotPlanQualityCheck[]>();
  const rules=context.team.ruleRevision.rules;
  for(const [i,check] of document.checks.entries()){
    const path='checks.'+i,target=outputAt(check.target),reviewer=tasks.get(botPlanNodeKey(check.reviewer)),targetKey=botPlanOutputKey(check.target);
    const identity=targetKey+'|'+checkBindingKey(check);
    if(checkMap.has(identity))issue('duplicate-check',path,'同一产物及规则检查重复');
    checkMap.set(identity,check);checkTargets.set(targetKey,[...(checkTargets.get(targetKey)??[]),check]);
    if(!target)issue('check-target',path+'.target','复核目标产出不存在');
    if(!reviewer)issue('check-reviewer',path+'.reviewer','复核者必须是真实计划任务');
    if(!target||!reviewer)continue;
    const author=target.contract.task.ownerInstanceId,reviewerId=reviewer.task.ownerInstanceId;
    if(!isBefore(botPlanNodeKey(target.contract.ref),botPlanNodeKey(check.reviewer)))issue('check-dependency',path+'.reviewer','复核必须依赖指定当前产物的作者任务');
    if(!reviewer.task.inputs.some(input=>input.kind==='output'&&botPlanOutputKey(input.source)===targetKey&&input.artifactType===target.output.artifactType))issue('check-input',path+'.reviewer','复核合同必须读取指定产物的当前准确版本');
    if(check.documentChecks){
      if(!sameSet(check.dimensions,check.documentChecks.map(v=>v.dimension)))
        issue('review-document-dimensions',path+'.documentChecks','独立文档核对须逐项覆盖当前冻结复核维度，不能以作者自证或缺项替代');
      for(const [n,v] of check.documentChecks.entries()){
        if(v.check.outputKey!==check.target.outputKey||target.output.template.kind==='implementation'||
          !markdownTemplate(target.output.template.kind).sections.some(([key])=>key===v.check.section))
          issue('review-document-contract',path+'.documentChecks.'+n,'独立文档核对必须针对原准确非实现成果的模板段落，不能替代实际软件测试');
      }
      if(reviewerId===author)issue('review-document-independent',path+'.documentChecks','独立确定性文档观察不能由原作者代办');
    }
    if(check.binding.kind==='member-review'){
      const binding=members.get(author)?.revision.review;
      if(check.binding.authorInstanceId!==author||binding?.kind!=='required'||reviewerId!==binding.reviewerInstanceId||reviewerId===author)
        issue('member-review-binding',path,'必要独立成员复核不符或自审');
    }else if(check.binding.kind==='ordinary-bug-review'){
      const binding=rules.ordinaryBugReview;
      if(binding.kind!=='required'||binding.reviewerInstanceId!==check.binding.reviewerInstanceId||reviewerId!==binding.reviewerInstanceId||reviewerId===author||
        target.output.template.kind!=='implementation')issue('bug-review-binding',path,'普通 Bug 独立实现复核未使用有效实际绑定');
    }else{
      const binding=check.binding,rule=rules.rules.find(r=>r.id===binding.ruleId),required=rule?.checks.find(c=>c.key===binding.checkKey);
      if(!rule?.enabled||!required||!rule.when.every(c=>conditionApplies(c,target.output,context,participants)))issue('rule-reference',path,'检查不是当前冻结且可能适用的规则');
      else{
        if(reviewerId!==required.memberId)issue('rule-reviewer',path,'实际复核者与规则绑定不符');
        if(!sameSet(required.dimensions,check.dimensions))issue('rule-dimensions',path+'.dimensions','冻结规则要求的判决维度不完整或被更改');
        if(check.documentChecks&&required.kind==='test')issue('review-document-test',path+'.documentChecks','实际独立软件测试不能由文档文本核对代替');
        if((required.kind==='review'||required.independentOf.includes('author'))&&reviewerId===author)issue('independent-review',path,'独立检查不能由作者自审');
      }
    }
  }
  function reviewersFor(ref:BotPlanOutputRef){return checkTargets.get(botPlanOutputKey(ref))??[];}
  function reviewerTask(check:BotPlanQualityCheck){return tasks.get(botPlanNodeKey(check.reviewer));}
  function ruleFor(check:BotPlanQualityCheck){
    if(check.binding.kind!=='team-rule')return null;
    const binding=check.binding;
    return rules.rules.find(r=>r.id===binding.ruleId)?.checks.find(c=>c.key===binding.checkKey)??null;
  }
  for(const {ref,task,path} of tasks.values())for(const output of task.outputs){
    const target={node:ref,outputKey:output.key},where=path+'.outputs.'+output.key,checks=reviewersFor(target),binding=members.get(task.ownerInstanceId)?.revision.review;
    const reviewerFor=(memberId:string)=>checks.filter(c=>reviewerTask(c)?.task.ownerInstanceId===memberId&&(c.binding.kind==='member-review'||c.binding.kind==='ordinary-bug-review'||ruleFor(c)?.kind==='review'));
    // A review report cannot recursively create another member-review task.
    if(binding?.kind==='required-unassigned'&&output.template.kind!=='review'&&output.purpose!=='review-evidence')issue('member-review-unassigned',where,'缺必要独立复核角色：'+binding.expectedRole);
    if(binding?.kind==='required'&&output.template.kind!=='review'&&output.purpose!=='review-evidence'){
      const matching=reviewerFor(binding.reviewerInstanceId);
      if(!matching.length)issue('member-review-required',where,'缺成员配置要求的独立复核');
      else if(new Set(matching.map(c=>botPlanNodeKey(c.reviewer))).size>1)issue('duplicate-review-dispatch',where,'重合规则与成员复核应使用同一实际任务');
    }
    if(output.template.kind==='implementation'&&rules.ordinaryBugReview.kind==='required'&&!reviewerFor(rules.ordinaryBugReview.reviewerInstanceId).length)
      issue('bug-review-required',where,'项目已启用普通 Bug 独立实现复核；计划未保留该必要候选');
    for(const rule of rules.rules){
      if(!rule.enabled||!rule.when.every(c=>conditionApplies(c,output,context,participants)))continue;
      for(const required of rule.checks){
        const actual=checkMap.get(botPlanOutputKey(target)+'|rule:'+rule.id+':'+required.key);
        if(!actual){if(rule.deferForWorkTypeId!==context.requirement.workTypeId)issue('rule-check-required',where,'缺当前可能适用的冻结检查：'+rule.name+' / '+required.key);continue;}
        for(const predecessor of required.predecessorKeys){
          const previous=checkMap.get(botPlanOutputKey(target)+'|rule:'+rule.id+':'+predecessor);
          if(!previous){issue('check-predecessor',where,'缺检查前置：'+predecessor);continue;}
          const a=botPlanNodeKey(previous.reviewer),b=botPlanNodeKey(actual.reviewer);
          if(a!==b&&!isBefore(a,b))issue('check-predecessor',where,'不同实际检查任务缺前置依赖：'+predecessor);
        }
        for(const other of checks){
          if(other===actual||!required.waitForKinds?.includes(ruleFor(other)?.kind??'review'))continue;
          const a=botPlanNodeKey(other.reviewer),b=botPlanNodeKey(actual.reviewer);
          if(a===b||!isBefore(a,b))issue('required-check-order',where,'当前检查必须等待独立前置检查完成');
        }
        // assertSoftwareTestAllowed requires covered cases even for custom
        // implementation test rules without an explicit coverage dependency.
        const softwareTest=required.kind==='test'&&output.template.kind==='implementation';
        if(softwareTest||required.waitForKinds?.includes('coverage')){
          // Coverage normally targets a different output (the independently
          // prepared test cases), not the implementation itself. A QA task
          // must actually consume the exact covered output, and wait for its
          // independent coverage task. A plan that simply omits all cases
          // cannot make the frozen prerequisite disappear.
          const checking=reviewerTask(actual);
          const coveredInputs=checking?.task.inputs.flatMap(input=>{
            if(input.kind!=='output')return [];
            const candidate=outputAt(input.source);
            if(!candidate)return [];
            const gates=reviewersFor(input.source).filter(c=>ruleFor(c)?.kind==='coverage');
            return gates.length?[{input,candidate,gates}]:[];
          })??[];
          if(!coveredInputs.length)issue('required-coverage-input',where,'当前实际测试缺已受独立业务覆盖检查的用例输入；不能通过漏排用例省略必要关卡');
          for(const covered of coveredInputs){
            if(softwareTest&&covered.candidate.output.template.kind!=='test-cases')
              issue('required-coverage-input',where,'软件实际测试的覆盖检查必须对应测试用例产物');
            if(softwareTest&&covered.gates.some(g=>{
              const owner=reviewerTask(g)?.task.ownerInstanceId;
              return owner===checking?.task.ownerInstanceId||owner===covered.candidate.contract.task.ownerInstanceId;
            }))issue('independent-coverage-reviewer',where,'覆盖审核必须独立于用例作者和实际测试执行人');
            if(output.template.kind==='implementation'&&covered.candidate.output.template.kind==='test-cases'&&covered.candidate.contract.task.ownerInstanceId===task.ownerInstanceId)
              issue('independent-case-author',where,'需独立覆盖的用例不能由当前实现作者代替独立测试职责');
            const destination=botPlanNodeKey(actual.reviewer);
            if(covered.gates.some(g=>botPlanNodeKey(g.reviewer)===destination||!isBefore(botPlanNodeKey(g.reviewer),destination)))
              issue('required-coverage-order',where,'实际测试必须等待所读精确用例版本的独立覆盖检查完成');
          }
        }
        if(required.independentOf.includes('tester')||required.independentOf.includes('reviewer')){
          const actualOwner=reviewerTask(actual)?.task.ownerInstanceId;
          for(const other of checks){
            if(other===actual)continue;
            const otherKind=ruleFor(other)?.kind??'review',owner=reviewerTask(other)?.task.ownerInstanceId;
            if(actualOwner&&owner===actualOwner&&((otherKind==='review'&&required.independentOf.includes('reviewer'))||(otherKind==='test'&&required.independentOf.includes('tester'))))
              issue('independent-duties',where,'冻结规则要求不同实际责任人，不允许同一成员替代');
          }
        }
      }
    }
  }
  // Optional per-ticket deferral is a frozen dependency contract, not a
  // permission to omit a criterion. It must establish a real local
  // validation/review path and an independent final integrated test.
  const finalChecks=new Map<string,string>(),finalValidators=new Set<string>();
  for(const [id,{task,ref,path}] of tasks)for(const val of task.validation){
    const defer=val.defer;if(!defer)continue;
    const where=path+'.validation.'+val.key,source={node:ref,outputKey:defer.authoredOutputKey},sourceKey=botPlanOutputKey(source);
    const authored=outputAt(source),integrated=outputAt(defer.final.integrated),integrator=botPlanNodeKey(defer.final.integrated.node);
    const validator=tasks.get(botPlanNodeKey(defer.final.validator)),validatorKey=botPlanNodeKey(defer.final.validator);
    const finalValidation=validator?.task.validation.find(v=>v.key===defer.final.validationKey);
    if(!val.criterionIds.length||task.access.mode!=='write'||task.access.workspace!=='isolated-worktree'||authored?.output.template.kind!=='implementation'||
      !task.validation.some(v=>!v.defer)||document.checks.some(c=>botPlanNodeKey(c.reviewer)===id))
      issue('defer-local',where,'延期仅适用于有独立局部业务验证、明确 Git 实现产物且非复核任务的票');
    const producers=new Set<string>(),producerOwners=new Set<string>();
    for(const missing of defer.missing){
      const producer=outputAt(missing.producer),producerKey=botPlanNodeKey(missing.producer.node);
      if(!producer||producer.output.template.kind!=='implementation'||producerKey===id||isBefore(producerKey,id)||
        producer.contract.task.access.mode!=='write'||producer.contract.task.access.workspace!=='isolated-worktree'||
        !producer.contract.task.access.paths.some(p=>p.operation==='write'&&p.path===missing.path)||
        [...tasks].some(([other,{task:owner}])=>other!==producerKey&&other!==integrator&&owner.access.paths.some(p=>p.operation==='write'&&overlaps(p.path,missing.path))))
        issue('defer-producer',where,'缺失文件必须由唯一非当前且非本票前置的计划票明确负责：'+missing.path);
      if(producer){producers.add(producerKey);producerOwners.add(producer.contract.task.ownerInstanceId);}
    }
    const integrationInputs=integrated?.contract.task.inputs.flatMap(i=>i.kind==='output'?[botPlanOutputKey(i.source)]:[])??[];
    if(!integrated||integrated.output.template.kind!=='implementation'||integrated.contract.task.access.mode!=='write'||integrated.contract.task.access.workspace!=='isolated-worktree'||
      integrated.contract.task.integration?.outputKey!==defer.final.integrated.outputKey||integrator===id||producers.has(integrator)||
      [id,...producers].some(key=>!isBefore(key,integrator))||
      [sourceKey,...defer.missing.map(m=>botPlanOutputKey(m.producer))].some(key=>!integrationInputs.includes(key)))
      issue('defer-integration',where,'最终集成必须等待并读取本票与每个缺失依赖票的精确实现版本');
    const independentReview=reviewersFor(source).some(check=>{
      const reviewer=reviewerTask(check),reviewerKey=botPlanNodeKey(check.reviewer);
      const binding=check.binding;
      const unconditional=binding.kind==='member-review'||(binding.kind==='team-rule'&&ruleFor(check)?.kind==='review'&&
        rules.rules.some(r=>r.id===binding.ruleId&&r.when.every(c=>c.kind!=='change-kind'&&c.kind!=='member-participation')));
      return unconditional&&reviewer&&reviewer.task.ownerInstanceId!==task.ownerInstanceId&&
        !reviewer.task.validation.some(v=>v.defer)&&isBefore(reviewerKey,integrator)&&
        [...producers].every(p=>!isBefore(id,p)||isBefore(reviewerKey,p));
    });
    if(!independentReview)issue('defer-review',where,'缺集成前实际独立代码/契约复核；自证或可跳过检查不成立');
    if(!validator||!finalValidation||finalValidation.defer||finalValidation.documentCheck||validatorKey===id||!isBefore(integrator,validatorKey)||
      (validator.task.access.workspace==='private-work-documents'&&
        (validator.task.access.mode!=='enforced-read-only'||validator.task.access.policyRef!==documentWorkPolicyId||validator.task.access.paths.length>0))||
      (validator.task.access.workspace==='isolated-worktree'&&validator.task.access.mode!=='write')||
      validator.task.ownerInstanceId===task.ownerInstanceId||producerOwners.has(validator.task.ownerInstanceId)||
      validator.task.ownerInstanceId===integrated?.contract.task.ownerInstanceId||
      !val.criterionIds.every(c=>finalValidation.criterionIds.includes(c))||
      !validator.task.inputs.some(i=>i.kind==='output'&&botPlanOutputKey(i.source)===botPlanOutputKey(defer.final.integrated))||
      !validator.task.outputs.some(o=>o.template.kind==='test-report'&&o.purpose==='test-evidence'))
      issue('defer-final',where,'最终须由独立测试者基于当前集成实现实际检验全部延期验收编号，并提交测试证据报告');
    const finalKey=validatorKey+':'+defer.final.validationKey,finalTarget=botPlanOutputKey(defer.final.integrated);
    if(finalChecks.has(finalKey)&&finalChecks.get(finalKey)!==finalTarget)issue('defer-final-target',where,'同一最终验证键不可指向不同集成版本合同');
    finalChecks.set(finalKey,finalTarget);if(validator)finalValidators.add(validatorKey);
  }
  const deliveryNodes=new Set<string>();
  for(const [i,ref] of document.delivery.entries()){
    const target=outputAt(ref);
    if(!target)issue('delivery-output','delivery.'+i,'最终交付产出不存在');
    else{
      if(target.output.purpose!=='deliverable')issue('delivery-purpose','delivery.'+i,
        `最终交付只接受 purpose=deliverable 的成果。当前产出用途为 ${target.output.purpose}，请按已确认范围修正交付引用。`);
      deliveryNodes.add(botPlanNodeKey(ref.node));
    }
  }
  // Necessary quality tasks are also required for whole-work delivery. This
  // does not make them additional user-visible business tasks or fake runs.
  for(const check of document.checks)if(outputAt(check.target)&&reviewerTask(check))deliveryNodes.add(botPlanNodeKey(check.reviewer));
  for(const key of finalValidators)deliveryNodes.add(key);
  const contributing=new Set<string>();
  for(const id of deliveryNodes){contributing.add(id);for(const a of ancestors(id))contributing.add(a);}
  for(const [id,task] of tasks)if(!contributing.has(id))issue('unreachable-delivery',task.path,'任务未连接到最终交付或必要质量核验');
  const dependencies=new Map<string,string[]>();
  // Flatten group barriers to the actual predecessor tasks for persistence.
  for(const [id] of tasks){
    const real=new Set<string>(),seen=new Set<string>(),queue=[...(graph.get(id)??[])];
    while(queue.length){const prev=queue.pop();if(prev===undefined||seen.has(prev))continue;seen.add(prev);if(tasks.has(prev))real.add(prev);else queue.push(...(graph.get(prev)??[]));}
    dependencies.set(id,[...real].sort());
  }
  return {diagnostics,tasks:[...tasks.values()],dependencies};
}
