// P0.6 synthetic workflow state machine. No real Agent, filesystem or external action.
import {baseRoles,templates,defaultTeam,inventories,workerKinds,requiresRole,sampleTickets,demoLimits} from './m17-fixtures.mjs';
import {resolveConfig,validatePlan,compareModels,compareReviewPair,reviewContracts,reviewedProducerIds} from './m17-config.mjs';
export {templates,baseRoles as roles};
export const stateNames={pending:'待执行',queued:'等待资源',running:'运行中',waiting:'待确认',passed:'已通过',failed:'未通过',unknown:'结果未知',stale:'证据过期',stopped:'已停止'};
const runnableStates=new Set(['pending','queued','stale']);
const nodeState=definition=>({...structuredClone(definition),state:'pending',attempts:[],result:null,failureKind:null,decision:null,retries:0,reworks:0});
const event=(run,kind,node,text,extra={})=>run.events.push({at:Date.now(),kind,nodeId:node?.id??null,text,...(kind==='passed'&&node?.result?.artifactType?{handoff:{type:node.result.artifactType,version:node.result.artifactVersion}}:{}),...(kind==='start'&&node?.attempts.at(-1)?.inputArtifactRefs?.length?{consumed:structuredClone(node.attempts.at(-1).inputArtifactRefs)}:{}),...extra});
export const allNodes=run=>[...run.nodes,...run.tickets];
export const findNode=(run,id)=>allNodes(run).find(n=>n.id===id);
export const activeWorkers=run=>allNodes(run).filter(n=>workerKinds.has(n.kind)&&n.state==='running');
export function runNeedsAttention(run){
  if(run.stopped)return allNodes(run).some(n=>n.state==='unknown');
  if(run.nodes.every(n=>n.state==='passed'))return false;
  const f=runFacts(run);return !!(f.waiting||f.unknown||f.failed||f.limited&&f.queued);
}
export const groupNode=run=>run.nodes.find(n=>n.kind==='group');
const passed=n=>n?.state==='passed';
const artifactOf=n=>n?.result?.artifactVersion;
const bindingOf=(run,node)=>node.parentGroupId?node.execution:run.configuration.nodeBindings[node.id];
export const executionFor=bindingOf;
export const currentAttempt=n=>n?.attempts.at(-1);
export function consecutiveReviewFailures(node){
 if(node?.kind!=='review')return 0;
 let count=0;
 for(const a of [...node.attempts].reverse()){
  if(a.reviewDecision==='PASS')break;
  if(a.reviewDecision==='FAIL')count++;
 }
 return count;
}
export const reviewExecutionFault=(run,node)=>Boolean(run.definition.botFirstV11&&node?.state==='failed'&&node.failureKind==='business'&&consecutiveReviewFailures(node)>=run.limits.maxRework+1);
// B0.12 A028: a synthetic known terminal with no structured output is
// distinct from a business FAIL, an incomplete review and UNKNOWN.
export const canDemoMissingOutput=(run,node)=>Boolean(run.definition.botFirstV12&&run.definition.b12?.scenario==='document'&&node?.id==='document'&&currentAttempt(node)?.memberId&&currentAttempt(node).memberId!==run.managerId);
export function missingOutputOffer(run,node){
  const a=currentAttempt(node);
  if(!run.stopped&&canDemoMissingOutput(run,node)&&node.state==='failed'&&node.failureKind==='missing-output'&&a?.terminalWithoutStructuredOutput===true&&!node.result?.artifactVersion)
    return {attemptId:a.id,outputType:node.outputArtifact,state:node.supplementDecision?'authorized':'awaiting-user'};
  return null;
}
export function authorizeOriginalOutputSupplement(input,id,attemptId,reason){
  const offer=missingOutputOffer(input,findNode(input,id));
  if(offer?.state!=='awaiting-user'||offer.attemptId!==attemptId||typeof reason!=='string'||!reason.trim())return input;
  const run=structuredClone(input),node=findNode(run,id);
  node.supplementDecision={attemptId,reason:reason.trim()};
  event(run,'question',node,'合成演示：仅授权一次同原任务补证；不自动派发、不通过质量门。',{attemptId});
  return run;
}

export const dispatchedCount=run=>new Set([...allNodes(run),...run.archivedTickets].flatMap(n=>n.attempts.filter(a=>a.sessionId).map(a=>a.id))).size;
export const dispatchLimitReached=run=>Number.isInteger(run.limits.maxDispatches)&&dispatchedCount(run)>=run.limits.maxDispatches;
export const runFacts=run=>{
  const nodes=allNodes(run),readyIds=new Set(getReady(run).map(n=>n.id));
  return {active:activeWorkers(run).length,waiting:nodes.filter(n=>n.state==='waiting').length,failed:nodes.filter(n=>n.state==='failed').length,unknown:nodes.filter(n=>n.state==='unknown').length,queued:nodes.filter(n=>n.state==='queued').length,dependencies:nodes.filter(n=>['pending','stale'].includes(n.state)&&!readyIds.has(n.id)).length,dispatches:dispatchedCount(run),limited:dispatchLimitReached(run),usage:'未知'};
};
export function newRun(template,goal,project,configuration,options={}){
  const resolved=configuration??resolveConfig(template,defaultTeam(),inventories.full.profiles).configuration;
  if(resolved.preflightErrors?.length)throw new Error('合成启动预检未通过：'+resolved.preflightErrors.join('；'));
  return {
    id:options.id??'demo-run',template:template.id,name:template.name,revision:template.rev,
    goal,project,managerId:options.managerId??null,source:options.source??'用户手工',botOrigin:options.botOrigin?structuredClone(options.botOrigin):null,mode:'标准工作流',definition:structuredClone(template),configuration:structuredClone(resolved),
    projectVerification:resolved.projectVerification?{...resolved.projectVerification,initial:resolved.projectVerification.state}:null,teamName:resolved.teamName,nodes:template.nodes.map(nodeState),tickets:[],archivedTickets:[],plan:null,planHistory:[],planSequence:0,
    approvedWarnings:[...(options.approvedWarnings??[])],launchRequest:options.launchRequest?structuredClone(options.launchRequest):null,
    limits:{...demoLimits,...template.limits,...options.limits},baseVersion:'demo-base-v1',integrationVersion:null,integrationCounter:0,
    integrationWorkspace:'演示 / '+(options.id??'demo-run')+' / integration',planShape:options.planShape??'multi',
    paused:false,stopped:false,events:[{at:Date.now(),kind:'launch',nodeId:null,text:'标准工作流已冻结；仅合成运行，宿主按依赖推进。'}]
  };
}
function expectedArtifact(run,id){
  const producer=findNode(run,id);
  return producer?.parentGroupId?run.definition.nodes.find(n=>n.id===producer.parentGroupId)?.ticketArtifact:run.definition.nodes.find(n=>n.id===id)?.outputArtifact;
}
function artifactIsCurrent(run,id,seen=new Set()){
  const producer=findNode(run,id),result=producer?.result,expected=expectedArtifact(run,id);
  if(seen.has(id)||!passed(producer)||!result?.artifactVersion||result.status!=='passed')return false;
  if(expected&&result.artifactType!==expected)return false;
  if(producer.parentGroupId&&result.planReceipt!==run.plan?.receipt)return false;
  if(currentAttempt(producer)?.result?.artifactVersion!==result.artifactVersion)return false;
  const next=new Set([...seen,id]);
  if(producer.kind==='group'){const tickets=run.tickets.filter(t=>t.parentGroupId===id);if(!tickets.length||JSON.stringify(result.ticketVersions)!==JSON.stringify(tickets.map(t=>t.result?.artifactVersion))||!tickets.every(t=>artifactIsCurrent(run,t.id,next)))return false;}
  if(expected){
    const refs=result.inputArtifactRefs??[];
    if(refs.length!==producer.deps.length||producer.deps.some(d=>!refs.some(ref=>ref.producerId===d&&ref.artifactType===(expectedArtifact(run,d)??'通用产物')&&ref.version===findNode(run,d)?.result?.artifactVersion&&artifactIsCurrent(run,d,next))))return false;
  }
  return true;
}
export function inputArtifactRefs(run,node){
  return node.deps.map(id=>({producerId:id,artifactType:expectedArtifact(run,id)??'通用产物',version:findNode(run,id)?.result?.artifactVersion??null,ready:artifactIsCurrent(run,id)}));
}
function dependenciesPassed(run,node){
  return node.deps.every(d=>artifactIsCurrent(run,d))&&(!node.parentGroupId||findNode(run,node.parentGroupId)?.state==='running');
}
export function getReady(run){
  if(run.stopped||run.paused)return [];
  return allNodes(run).filter(n=>runnableStates.has(n.state)&&dependenciesPassed(run,n));
}
function canStart(run,node){
  // Unknown receipt does not prove that the previous attempt released its resources.
  const active=allNodes(run).filter(n=>workerKinds.has(n.kind)&&['running','unknown'].includes(n.state));
  if(dispatchLimitReached(run)||active.length>=run.limits.maxWorkers)return false;
  if(run.definition.botFirstV12){const member=bindingOf(run,node)?.binding?.memberId;if(member&&(run.externalActiveMemberIds?.includes(member)||active.some(other=>bindingOf(run,other)?.binding?.memberId===member)))return false;}
  const strategy=bindingOf(run,node)?.resources?.strategy;
  if(!strategy||strategy==='blocked'||strategy==='host')return false;
  if(node.requiresVerification&&run.projectVerification?.state!=='ready')return false;
  if(strategy==='worktree')return true;
  return !active.some(other=>{
    const s=bindingOf(run,other)?.resources?.strategy;
    return s==='serial'||(strategy==='serial'&&s==='read-parallel');
  });
}
const dependencyRefs=(run,node)=>node.deps.flatMap(id=>{
  const n=findNode(run,id);
  return n?.result?[n.result.artifactVersion,...(n.kind==='group'?n.result.ticketVersions??[]:[])].filter(Boolean):[];
});
function startWorker(run,node){
  const config=bindingOf(run,node);
  const ordinal=node.attempts.length+1;
  const id=`${run.id}/${node.id}/a${ordinal}`;
  const sourceMembers=[...new Set(node.deps.map(d=>findNode(run,d)?.result?.memberId).filter(Boolean))];
  const reviewIds=run.nodes.filter(n=>n.kind==='review'&&(n.targetProducerId===node.id||n.dualProducerId===node.id)).map(n=>bindingOf(run,n)?.binding?.memberId).filter(Boolean);
  const downstreamIds=allNodes(run).filter(n=>n.deps.includes(node.id)).map(n=>bindingOf(run,n)?.binding?.memberId).filter(Boolean);
  const refs=[...new Set([run.baseVersion,...(node.parentGroupId?[run.plan.receipt]:[]),...dependencyRefs(run,node),...(node.target==='integration'&&run.integrationVersion?[run.integrationVersion]:[])])];
  node.state='running';node.failureKind=null;
  node.attempts.push({
    id,ordinal,status:'running',memberId:config.binding.memberId,model:config.binding.model,identity:config.binding.identity,modelId:config.binding.modelId,profileId:config.binding.profileId,effort:config.binding.effort,efforts:[...config.binding.efforts],
    sessionId:'synthetic-session:'+id,planReceipt:node.parentGroupId?run.plan.receipt:null,inputRefs:refs,inputArtifactRefs:inputArtifactRefs(run,node),skillPlan:structuredClone(config.skills),targetVersion:node.target==='integration'?run.integrationVersion:node.targetProducerId?findNode(run,node.targetProducerId)?.result?.artifactVersion:dependencyRefs(run,node).at(-1)??run.baseVersion,
    handoff: {taskId:node.id,attemptId:id,senderId:sourceMembers.length===1?sourceMembers[0]:run.managerId,receiverId:config.binding.memberId,goal:node.instructions??node.name,input:inputArtifactRefs(run,node),output:node.outputArtifact,acceptance:node.acceptance??'',constraints:config.resources.label,reviewerIds:reviewIds,acceptorIds:[...new Set(reviewIds.length?reviewIds:downstreamIds.length?downstreamIds:[run.managerId].filter(Boolean))],feedback:node.reworkContext?structuredClone(node.reworkContext):null},
    workspace:config.resources.strategy==='worktree'?`演示 / ${run.id} / ${node.id} / a${ordinal}`:run.integrationWorkspace
  });
  event(run,'start',node,'已分派合成 Worker；已冻结本次输入和成员。',{attemptId:id});
}
function createDraft(run,group,shape=run.planShape){
  const revision=++run.planSequence;
  run.plan={groupId:group.id,revision,state:'draft',shape,tickets:sampleTickets(group,shape,run.configuration)};
  event(run,'question',group,'已提出任务清单，等待二次预检与一次确认；尚未派发研发 Ticket。');
}
function finishGroup(run,group){
  if(group.state!=='running'||run.plan?.state!=='confirmed')return false;
  const tickets=run.tickets.filter(t=>t.parentGroupId===group.id);
  if(!tickets.length||!tickets.every(t=>artifactIsCurrent(run,t.id)))return false;
  const versions=tickets.map(t=>t.result.artifactVersion);
  group.state='passed';
  group.result={status:'passed',kind:'group',artifactType:expectedArtifact(run,group.id),inputArtifactRefs:inputArtifactRefs(run,group),artifactVersion:`${run.id}/plan-r${run.plan.revision}/group-v${group.attempts.length+1}`,ticketVersions:versions};
  group.attempts.push({id:group.result.artifactVersion,ordinal:group.attempts.length+1,status:'passed',result:structuredClone(group.result)});
  event(run,'passed',group,'任务组所有当前成果已齐备，宿主允许进入后续集成。');
  return true;
}
export function inspectGate(run,node){
  const gate=node.gate??{reviewIds:[],testIds:[],policy:'independent-sessions'};
  const errors=[];
  const inputs=node.deps.map(id=>findNode(run,id));
  for(const input of inputs){
    if(!passed(input)||input.result?.status!=='passed'||!input.result?.artifactVersion)errors.push(`${input?.name??'前置节点'}：当前证据未齐备`);
    if(node.target==='integration'&&(!run.integrationVersion||input?.result?.targetVersion!==run.integrationVersion))errors.push(`${input?.name??'前置节点'}：证据不属于当前集成版本`);
    if(input&&workerKinds.has(input.kind)&&input.result?.attemptId!==currentAttempt(input)?.id)errors.push(`${input.name}：证据不属于当前尝试`);
    if(input?.kind==='review'&&input.target!=='integration'){
      const expected=input.targetProducerId?artifactOf(findNode(run,input.targetProducerId)):dependencyRefs(run,input).at(-1)??run.baseVersion;
      if(input.result?.targetVersion!==expected)errors.push(`${input.name}：评审不属于当前输入版本`);
    }
  }
  const reviewers=(gate.reviewIds??[]).map(id=>findNode(run,id)?.result);
  if(reviewers.some(r=>r?.kind!=='review'||!r.sessionId)||new Set(reviewers.map(r=>r?.sessionId)).size!==reviewers.length)errors.push('缺少独立评审会话证据');
  const producerSessions=new Set(allNodes(run).filter(n=>n.kind==='integrate'||n.parentGroupId).map(n=>n.result?.sessionId).filter(Boolean));
  if(reviewers.some(r=>producerSessions.has(r?.sessionId)))errors.push('实施者会话不得充当独立评审');
  if(gate.distinctMembers&&new Set(reviewers.map(r=>r?.memberId)).size!==reviewers.length)errors.push('评审成员重复');
  if(gate.policy==='different-models'&&compareModels(reviewers)!=='proven_different')errors.push('严格跨模型证据不足');
  for(const rid of gate.reviewIds??[]){
    const review=findNode(run,rid),result=review?.result;
    if(!review)continue;
    if(node.b12Gate&&review.dimensions?.some(d=>result?.dimensionVerdicts?.[d]!=='PASS'))errors.push(review.name+'：必要独立评审维度缺项或未通过（合成）');
    for(const pid of reviewedProducerIds(run.definition.nodes,review)){
      const producers=findNode(run,pid)?.kind==='group'?run.tickets.filter(t=>t.parentGroupId===pid):[findNode(run,pid)];
      for(const producer of producers){
        if(producer?.result?.sessionId&&producer.result.sessionId===result?.sessionId)errors.push(review.name+'：实施会话不能充当独立评审');
        const pair=compareReviewPair(result,producer?.result,gate.policy==='different-models',review.projectReview===true);
        if(pair.error)errors.push(review.name+'：'+pair.error);
      }
    }
  }
  for(const id of gate.testIds??[]){
    const test=findNode(run,id);
    if(test?.result?.kind!=='test')errors.push('缺少实际测试类型证据（合成）');
    if(node.b12Gate&&test?.targetProducerId){const producer=findNode(run,test.targetProducerId);if(test.result?.targetVersion!==producer?.result?.artifactVersion||test.result?.memberId===producer?.result?.memberId)errors.push('当前代码目标版本或独立测试者不匹配（合成）');}
  }
  return [...new Set(errors)];
}
function checkGate(run,node){
  const errors=inspectGate(run,node);
  const id=`${run.id}/${node.id}/check-${node.attempts.length+1}`;
  node.state=errors.length?'failed':'passed';node.failureKind=errors.length?'quality':null;
  node.result={status:node.state,kind:'gate',artifactType:expectedArtifact(run,node.id),inputArtifactRefs:inputArtifactRefs(run,node),artifactVersion:errors.length?null:id,targetVersion:run.integrationVersion,errors,refs:dependencyRefs(run,node)};
  node.attempts.push({id,ordinal:node.attempts.length+1,status:node.state,result:structuredClone(node.result)});
  event(run,node.state==='passed'?'passed':'failed',node,errors.length?'宿主检查未通过：'+errors.join('；'):'宿主依据当前合成证据自动通过；不是真实质量验收。');
}
export function advance(input){
  if(input.stopped||input.paused)return input;
  const run=structuredClone(input);
  let changed=true;
  while(changed){
    changed=false;
    const group=groupNode(run);
    if(group&&finishGroup(run,group))changed=true;
    for(const node of getReady(run)){
      if(node.kind==='decision'){
        node.state='waiting';event(run,'question',node,'等待用户确认业务决定。');changed=true;
      }else if(node.kind==='group'){
        if(run.plan?.state==='confirmed'){node.state='running';changed=true;}
        else{node.state='waiting';if(!run.plan)createDraft(run,node);changed=true;}
      }else if(node.kind==='quality'){
        checkGate(run,node);changed=true;
      }else if(canStart(run,node)){
        startWorker(run,node);changed=true;
      }else if(node.state==='pending'||node.state==='stale'){
        node.state='queued';changed=true;
        event(run,'queued',node,dispatchLimitReached(run)?'已达派发次数上限，阻止后续派发。':'具备依赖条件，等待宿主资源资格。');
      }
    }
  }
  return run;
}
export function confirmDecision(input,id,ok){
  const node=findNode(input,id);
  if(input.paused||input.stopped||node?.kind!=='decision'||node.state!=='waiting'||!dependenciesPassed(input,node))return input;
  const run=structuredClone(input),n=findNode(run,id);
  n.state=ok?'passed':'failed';n.failureKind=ok?null:'business';
  n.decision=ok?'用户确认合成业务范围':'需要调整范围';
  n.result=ok?{status:'passed',kind:'decision',artifactType:expectedArtifact(run,id),inputArtifactRefs:inputArtifactRefs(run,n),artifactVersion:`${run.id}/${id}/decision-${n.attempts.length+1}`}:null;
  n.attempts.push({id:`${run.id}/${id}/decision-attempt-${n.attempts.length+1}`,ordinal:n.attempts.length+1,status:n.state,result:n.result});
  event(run,ok?'passed':'failed',n,n.decision);
  return advance(run);
}
export function patchPlan(input,tickets,shape=input.plan?.shape){
  const group=groupNode(input);
  if(input.paused||input.stopped||group?.state!=='waiting'||input.plan?.state!=='draft')return input;
  return {...input,planSequence:input.planSequence+1,plan:{...input.plan,revision:input.planSequence+1,shape,tickets:structuredClone(tickets)}};
}
export function choosePlanShape(run,shape){
  const group=groupNode(run);
  if(!group)return run;
  return patchPlan(run,sampleTickets(group,shape,run.configuration),shape);
}
export function planCheck(run,currentProfiles){
  const group=groupNode(run);
  if(!group||!run.plan)return {errors:['没有候选任务清单'],resolved:[],warnings:[]};
  const result=validatePlan(run.plan,group,run.configuration,run.limits.maxTickets,currentProfiles);
  const checks=reviewContracts(run.definition,run.configuration,{[group.id]:result.resolved.map(t=>t.binding)});
  return {...result,errors:[...new Set([...result.errors,...checks.errors])]};
}
export function confirmPlan(input,expectedRevision,acknowledged=false,currentProfiles,options={}){
  const group=groupNode(input),plan=input.plan;
  if(input.paused||input.stopped||group?.state!=='waiting'||plan?.state!=='draft'||expectedRevision!==plan.revision||!dependenciesPassed(input,group))return input;
  const check=planCheck(input,currentProfiles);
  const automatic=options.automatic===true;
  if(automatic&&(input.definition.adaptive?.confirmPlan!==false||check.warnings.length))return input;
  if(check.errors.length||check.warnings.length&&!acknowledged)return input;
  const run=structuredClone(input),g=groupNode(run);
  run.plan={...run.plan,state:'confirmed',tickets:structuredClone(check.resolved),receipt:`${run.id}/plan-r${plan.revision}`,approvedWarnings:[...check.warnings],...(automatic?{confirmedBy:'frozen-team-policy'}:{})};
  run.planHistory.push(structuredClone(run.plan));
  run.tickets=check.resolved.map(t=>nodeState({
    ...g,id:`${g.id}/r${plan.revision}/${t.id}`,name:t.name,kind:'work',target:'inputs',roleId:t.roleId,
    parentGroupId:g.id,ticketId:t.id,deps:[...g.deps,...t.deps.map(d=>`${g.id}/r${plan.revision}/${d}`)],
    instructions:t.instructions,acceptance:t.acceptance,execution:{binding:t.binding,resources:t.resources,skills:t.skills}
  }));
  g.state='running';event(run,'plan',g,`任务清单 R${plan.revision} ${automatic?'按已批准策略自动核验':'已确认'}并封存：${run.tickets.length} 项；宿主按依赖和资源派发。`,{receipt:run.plan.receipt});
  return advance(run);
}
function finishWorker(run,node,outcome,details={}){
  const a=currentAttempt(node);
  if(outcome==='unknown'){
    a.status='unknown';node.state='unknown';node.failureKind='unknown';
    event(run,'unknown',node,'执行回执结果未知；先核实同一尝试，不自动重派。',{attemptId:a.id});return;
  }
  if(outcome==='pass'&&node.kind==='review'&&node.target!=='integration'){
    const producers=reviewedProducerIds(run.definition.nodes,node).map(id=>findNode(run,id)?.result);
    if(producers.some(x=>x?.sessionId===a.sessionId||compareReviewPair(a,x,false,node.projectReview===true).error))outcome='missing';
  }
  if(outcome==='pass'&&(!dependenciesPassed(run,node)||(node.parentGroupId&&a.planReceipt!==run.plan?.receipt)||JSON.stringify(inputArtifactRefs(run,node))!==JSON.stringify(a.inputArtifactRefs)))outcome='missing';
  if(outcome==='pass'&&node.verificationPrep&&run.projectVerification?.state!=='ready'){
    const state=run.projectVerification?.state;
    const required=state==='missing'?'create-verification-skill':state==='stale'?'maintain-verification-skill':null;
    if(run.projectVerification){
      if(!required||!a.skillPlan.selectedOptional.some(c=>c.skill===required&&c.automatic))outcome='missing';
      else run.projectVerification.state='ready';
    }
  }
  const requiredDimensions=node.b12TargetOnly?node.dimensions??[]:[];
  const dimensionVerdicts=requiredDimensions.length?Object.fromEntries(requiredDimensions.map(d=>[d,details.dimensionVerdicts?details.dimensionVerdicts[d]??'NOT_EXECUTED':outcome==='pass'?'PASS':'NOT_EXECUTED'])):null;
  if(outcome==='pass'&&dimensionVerdicts&&requiredDimensions.some(d=>dimensionVerdicts[d]!=='PASS'))outcome=requiredDimensions.some(d=>dimensionVerdicts[d]==='FAIL')?'fail':'missing';
  const ok=outcome==='pass';
  node.state=ok?'passed':'failed';
  node.failureKind=ok?null:outcome==='temporary'?'temporary':outcome==='missing-output'?'missing-output':outcome==='missing'?'missing':'business';
  let artifactVersion=ok?`${a.id}/artifact`:null;
  if(ok&&node.kind==='integrate'){
    artifactVersion=`${run.id}/integration-v${++run.integrationCounter}`;
    run.integrationVersion=artifactVersion;
  }
  const kind=node.kind==='review'?'review':node.evidenceKind==='test'?'test':node.kind;
  node.result={status:ok?'passed':'failed',kind,planReceipt:a.planReceipt,artifactType:expectedArtifact(run,node.id),inputArtifactRefs:structuredClone(a.inputArtifactRefs),artifactVersion,targetVersion:a.targetVersion,inputRefs:[...a.inputRefs],
    attemptId:a.id,memberId:a.memberId,model:a.model,identity:a.identity,modelId:a.modelId,profileId:a.profileId,effort:a.effort,efforts:[...a.efforts],sessionId:a.sessionId};
  if(dimensionVerdicts)node.result.dimensionVerdicts=dimensionVerdicts;
  if(node.kind==='review'&&!ok)node.result.feedback={targetVersion:a.targetVersion,reason:outcome==='fail'?'合成评审意见：当前版本的验收边界或证据说明不充分，请补充后复审。':outcome==='missing'?'合成证据不足：补充可核验评审记录。':'合成临时失败：同输入可按策略重试。'};
  a.status=node.state;a.result=structuredClone(node.result);
  if(outcome==='missing-output')a.terminalWithoutStructuredOutput=true;
  if(run.definition.botFirstV11&&node.kind==='review')a.reviewDecision=outcome==='fail'?'FAIL':outcome==='pass'?'PASS':null;
  event(run,ok?'passed':'failed',node,ok?'已登记合成产物与凭据。':outcome==='temporary'?'合成临时失败：输入未变，可有界重试。':outcome==='missing-output'?'合成原任务已终态但缺结构化成果，保持受阻并等待明确补证授权。':outcome==='missing'?'合成结果缺少必要证据，不计通过。':'合成业务检查未通过：需要针对成果返工。',{attemptId:a.id,feedback:node.result.feedback});
}
export function recordOutcome(input,id,attemptId,outcome,details={}){
  const n=findNode(input,id);
  if(input.stopped||!workerKinds.has(n?.kind)||n.state!=='running'||currentAttempt(n)?.id!==attemptId||!['pass','fail','temporary','missing','missing-output','unknown'].includes(outcome)||outcome==='missing-output'&&!canDemoMissingOutput(input,n))return input;
  const run=structuredClone(input);finishWorker(run,findNode(run,id),outcome,details);
  return advance(run);
}
export function reconcileUnknown(input,id,attemptId,outcome){
  const n=findNode(input,id);
  if(n?.state!=='unknown'||currentAttempt(n)?.id!==attemptId||!['pass','temporary'].includes(outcome))return input;
  const run=structuredClone(input),node=findNode(run,id);
  event(run,'reconcile',node,'已模拟核实原收据；未创建新尝试。',{attemptId});
  finishWorker(run,node,outcome);
  return advance(run);
}
export function retry(input,id){
  const node=findNode(input,id);
  if(input.paused||input.stopped||node?.state!=='failed'||node.failureKind!=='temporary'||node.retries>=input.limits.maxRetries)return input;
  const run=structuredClone(input),n=findNode(run,id);
  n.retries++;n.state='pending';n.result=null;n.failureKind=null;
  event(run,'retry',n,'同一冻结输入的下一次合成尝试，旧失败保留。');
  return advance(run);
}
function ancestors(run,id){
  const found=new Set();
  function walk(key){
    const n=findNode(run,key);
    for(const dep of [...(n?.deps??[]),...(n?.kind==='group'?run.tickets.filter(t=>t.parentGroupId===key).map(t=>t.id):[])]){
      if(found.has(dep))continue;
      found.add(dep);walk(dep);
    }
  }
  walk(id);return found;
}
function affectedBy(run,id){
  const affected=new Set([id]);
  for(let i=0;i<allNodes(run).length;i++){
    for(const n of allNodes(run)){
      if(n.deps.some(d=>affected.has(d)))affected.add(n.id);
      if(n.parentGroupId&&affected.has(n.id))affected.add(n.parentGroupId);
    }
  }
  return affected;
}
export function reworkTargets(run,id){
  const failed=findNode(run,id);
  if(failed?.state!=='failed'||['temporary','missing-output'].includes(failed.failureKind))return [];
  if(failed.failureKind==='missing'&&workerKinds.has(failed.kind))return [failed];
  if(failed.kind==='decision'&&failed.humanGateProducerId){const p=findNode(run,failed.humanGateProducerId);return p&&p.state==='passed'?[p]:[];}
  if(failed.kind==='decision'||(failed.kind==='work'&&failed.evidenceKind!=='test')||failed.kind==='integrate'||failed.kind==='delivery')return [failed];
  const upstream=ancestors(run,id);
  // Put specific Tickets and integration first, while retaining explicit valid upstream targets.
  return [...run.tickets,...run.nodes].filter(n=>upstream.has(n.id)&&workerKinds.has(n.kind)&&n.kind!=='delivery'&&n.state==='passed');
}
export function rework(input,failedId,targetId){
  const target=reworkTargets(input,failedId).find(n=>n.id===targetId);
  if(input.paused||input.stopped||!target||target.reworks>=input.limits.maxRework)return input;
  const affected=affectedBy(input,targetId);
  if(allNodes(input).some(n=>affected.has(n.id)&&n.state==='unknown'))return input;
  const run=structuredClone(input),g=groupNode(run);
  const planInputChanged=g?.deps.some(d=>affected.has(d));
  for(const n of allNodes(run).filter(n=>affected.has(n.id))){
    if(n.attempts.length){
      const a=currentAttempt(n);
      a.stale=true;
      if(a.status==='running')a.status='stopped'; // synthetic only; real runtime must drain before re-dispatch
    }
    if(n.result)n.result=null;
    n.state=n.id===targetId?'pending':'stale';n.failureKind=null;n.decision=null;
    n.retries=0;
    if(n.id===targetId){n.reworks++;const failed=findNode(input,failedId),fa=currentAttempt(failed);n.reworkContext={failedNodeId:failedId,failedAttemptId:fa?.id??null,targetVersion:fa?.targetVersion??null,reason:fa?.result?.feedback?.reason??'依据已确认的失败或审核反馈定向返工。'};}
  }
  if(g&&affected.has(g.id)&&run.plan?.state==='confirmed'&&!planInputChanged)g.state='running';
  if(planInputChanged&&run.plan){
    run.archivedTickets.push(...run.tickets.map(t=>structuredClone(t)));
    run.tickets=[];
    run.plan=null;
  }
  if(run.nodes.some(n=>n.kind==='integrate'&&affected.has(n.id)))run.integrationVersion=null;
  if(run.projectVerification&&affected.has(run.projectVerification.prepId))run.projectVerification.state=run.projectVerification.initial;
  event(run,'rework',findNode(run,targetId),'已打回指定源头；受影响的旧证据过期，未受影响的 Ticket 保留。',{failedId,feedbackAttemptId:currentAttempt(findNode(input,failedId))?.id});
  return advance(run);
}
export function togglePause(run){
  if(run.stopped||runStatus(run).startsWith('已完成'))return run;
  const next=structuredClone(run);next.paused=!next.paused;
  event(next,next.paused?'pause':'resume',null,next.paused?'暂停新派发；当前合成运行不冒充进程已退出。':'继续就绪任务。');
  return next.paused?next:advance(next);
}
export function stopRun(run){
  if(run.stopped||runStatus(run).startsWith('已完成'))return run;
  const next=structuredClone(run);next.stopped=true;
  for(const n of allNodes(next))if(!['passed','failed','unknown'].includes(n.state)){
    if(currentAttempt(n)?.status==='running')currentAttempt(n).status='stopped';
    n.state='stopped';
  }
  event(next,'stop',null,'合成运行已停止；真实进程排空将在正式实现验收。');
  return next;
}
export function addNote(input,text){
  if(input.stopped||!text.trim())return input;
  const run=structuredClone(input);
  event(run,'note',null,text.trim()+'（备注；不修改已冻结计划或权限）');
  return run;
}
export function runStatus(run){
  if(run.stopped)return allNodes(run).some(n=>n.state==='unknown')?'停止待核实 · 结果未知':'已停止';
  if(run.paused)return '已暂停';
  const nodes=allNodes(run);
  if(nodes.some(n=>n.state==='unknown'))return '结果未知 · 待核实';
  if(nodes.some(n=>reviewExecutionFault(run,n)))return '执行故障 · 连续四轮审核未通过';
  if(nodes.some(n=>n.state==='failed'&&(n.failureKind==='temporary'?n.retries>=run.limits.maxRetries:reworkTargets(run,n.id).length>0&&reworkTargets(run,n.id).every(t=>t.reworks>=run.limits.maxRework))))return '超限 · 待处理';
  if(nodes.some(n=>n.state==='failed'))return '待返工 / 处理';
  if(run.nodes.every(passed))return '已完成（合成）';
  if(nodes.some(n=>n.state==='waiting'))return '需要你';
  if(activeWorkers(run).length)return '运行中';
  if(nodes.some(n=>n.state==='queued'))return dispatchLimitReached(run)?'派发上限 · 待处理':'等待资源';
  return '待推进';
}
export function demoRuns(){
  const {configuration:config,warnings}=resolveConfig(templates[0],defaultTeam(),inventories.full.profiles);
  function getDraft(id){
    let r=advance(newRun(templates[0],templates[0].goal,'WillYou 演示项目',config,{id,approvedWarnings:warnings}));
    r=recordOutcome(r,'clarify',currentAttempt(findNode(r,'clarify'))?.id,'pass');
    r=confirmDecision(r,'align',true);
    for(const id of ['research','design','design-review','spec','ticket-plan']){
      const n=findNode(r,id);
      r=recordOutcome(r,id,currentAttempt(n)?.id,'pass');
    }
    return r;
  }
  const draft=getDraft('demo-01');
  const liveInput=getDraft('demo-02');
  const live=confirmPlan(liveInput,liveInput.plan.revision,true);
  return [{...live,displayName:'多任务研发演示'},{...draft,displayName:'研发计划演示'}];
}
