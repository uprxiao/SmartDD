import type {AgentService} from '../ai/agent-service';
import type {CapabilityRegistryService} from '../capabilities/capability-registry';
import type {BotConfigurationService} from './configuration-service';
import type {OfficialBotMethods} from './official-methods';
import type {BotPlanService} from './plan-service';
import type {BotBudgetService} from './budget-service';
import type {BotPreparationAuthority} from './preparation-service';
import type {BotPreflightAuthority,BotPreflightContext} from './launch-service';
import type {VerifiedNativeManagedAuthority} from './context-runtime';
import type {NativeResourcePolicy} from './m14-resource-authority';
import type {WorkControlAuthority} from './work-control';
import type {EvidenceAuthority} from './evidence-service';
import type {BotGroupNativeAuthority} from './group-conversation';
import {softwareVerificationApprovalEvidence,type SoftwareVerificationApproval,type SoftwareVerificationApprovals} from './software-verification-approvals';
import type {SoftwareVerificationManifest} from './software-verification-manifest';
import {softwareVerificationRuntimeId} from './software-verification-runtime';
import type {BotConfigInput} from '@shared/bot-config';
import {codeAgentKindSchema} from '@shared/ai-agents';
import {providerModelOptions} from '@shared/agent-model-choice';
import {botLaunchCheckKeys,botLaunchCheckSchema,botPreflightProofSchema,type BotLaunchCheck,type BotPreflightProof} from '@shared/bot-work';
import {botCanonicalDigest} from './content-store';
import {codexSubscriptionTargetSubject,type CodexSubscriptionBinding} from '../agent/codex-subscription-binding';

/** One installation of an actual qualified native implementation supplies
 * all four boundaries. Never loaded from user settings, role documents,
 * model output, experiment JSON, or renderer IPC. In particular, the native
 * supplier must enforce the exact path/method/effect restrictions in the
 * actual executable, not just report a discovered Skill or system prompt. */
export interface QualifiedNativeRuntime {
  preparation:BotPreparationAuthority;
  launch:{
    inspect(context:BotPreflightContext,confirmedSoftware?:readonly SoftwareVerificationApproval[]):BotPreflightProof & {softwareVerifications?:readonly unknown[]};
    registerAdmission(context:BotPreflightContext,runId:string,snapshotId:string):void;
  };
  context:VerifiedNativeManagedAuthority;
  resources:NativeResourcePolicy;
  control?:WorkControlAuthority;
  evidence?:EvidenceAuthority;
  group?:BotGroupNativeAuthority;
}
type Model=BotConfigInput['model'];
type CheckKey=BotLaunchCheck['key'];
const blocked=(key:CheckKey,expected:string,actual:string):BotLaunchCheck=>({key,state:'blocked',expected,actual:actual.slice(0,4000),evidence:[]});
const verified=(key:CheckKey,expected:string,actual:string,id:string,value:unknown,state:'verified'|'not-required'='verified'):BotLaunchCheck=>({key,state,expected,actual,evidence:[{id,digest:botCanonicalDigest(value)}]});
const nativeMissing='实际原生自动压缩保续/ACL/角色及方法证明尚未安装，不能发行原生请求';
const expected:Record<CheckKey,string>={
  'goal-and-plan':'原确认稿、实际负责人计划及当前候选合同',
  'profile-and-model':'实际本机 Profile、执行器、模型 offering 与推理档位',
  'required-methods':'实际必要完整包、冻结字节与原生使用准入',
  authorization:'原项目责任及实际当前授权，不能借配置扩大权限',
  'enforced-access':'实际原生精确路径、动作、任务及独立性隔离证据',
  resources:'真实物理目录、工作区、成员/任务归属及准入资源',
  'independent-review':'当前计划必要复核配置、真实不同实例及适用责任',
  handoff:'实际当前交接、输入全文及动作前核实能力',
  'role-continuity':'实际静态通道、自然原生压缩保续及冻结恢复',
  budget:'当前实际预算、在途预留及所需可信计量/硬限',
};
type Catalog=Pick<AgentService,'configs'|'providers'|'tools'>;
type Registry=Pick<CapabilityRegistryService,'list'>;
export type CurrentSubscriptionBinding=(target:Extract<Model,{kind:'profile'}>)=>CodexSubscriptionBinding|null;
/** Read-only configured offering observation. This is deliberately NOT a
 * native runtime credential or proof that a provider actually used the
 * selected model and effort. */
export function observeBotProfile(agents:Catalog,model:Model,subscriptionBinding?:CurrentSubscriptionBinding){
  const no=(reason:string)=>({ready:false as const,reason,digest:botCanonicalDigest({target:model,reason})});
  if(model.kind!=='profile')return no('推荐模型 '+model.model+' 尚未绑定本机 Profile');
  const p=agents.configs().find(v=>v.id===model.profileId),kind=codeAgentKindSchema.safeParse(p?.kind);
  if(!p||!p.available||p.loggedOut||p.source==='legacy'||!kind.success)return no('原实际 Profile 不存在或不可用：'+model.profileId);
  const tool=agents.tools().find(t=>t.id===p.toolId);
  if(!tool?.installed||!tool.version||tool.kind!==kind.data)return no('原执行器尚不可用或版本未核：'+p.toolId);
  if(p.source==='provider'){
    if(!p.models.includes(model.model)&&p.defaultModel!==model.model)return no('原 Profile 未登记目标模型：'+model.model+'；不自动使用默认模型');
    const provider=agents.providers().find(v=>v.id===p.providerId),offering=provider?.models.find(m=>m.id===model.model);
    if(!provider||!offering||offering.offline||offering.availability[kind.data]!=='available')return no('原供应商目标 offering 未确认可用：'+model.model);
    const levels=providerModelOptions(provider,{kind:kind.data,models:[model.model]}).find(m=>m.id===model.model)?.efforts??offering[kind.data]?.reasoningLevels;
    if(model.effort!==null&&(!levels||!levels.some(x=>x===model.effort)))return no('原供应商没有核实目标档位：'+model.model+' / '+model.effort);
    const observation={target:model,profileId:p.id,toolId:tool.id,toolVersion:tool.version,toolPath:tool.customPath??tool.executable,
      providerId:provider.id,providerRevision:provider.identityRevision,offering:model.model,efforts:levels??[]};
    return {ready:true as const,digest:botCanonicalDigest(observation),detail:'当前登记供应商模型/档位与原目标一致，尚需实际原生证明'};
  }
  if(tool.login==='none')return no('原登录配置已不可用，不自动改用其他账号');
  // Login profiles intentionally persist no model list. Only a main-owned
  // live observation can corroborate their exact target, not the UI cache
  // or an arbitrary saved model string.
  const binding=kind.data==='codex'&&tool.login==='subscription'?subscriptionBinding?.(model):null;
  if(!binding||binding.profileId!==p.id||binding.version!==tool.version||binding.model!==model.model||binding.requestedEffort!==model.effort)
    return no('原登录 Profile 尚缺当前真实账号、模型目录与精确档位核验；不使用静态默认或旧目录');
  return {ready:true as const,digest:codexSubscriptionTargetSubject(binding),detail:'原订阅账号路由及实际 offering/档位已单独核对；尚需真实原生资格、权限和当前发行证明'};
}

/** Shared production preflight; local authoritative facts and native
 * qualification cannot be substituted for each other. */
export class BotNativeQualification{
  constructor(private readonly d:{agents:Catalog;registry:Registry;methods:OfficialBotMethods;plans:BotPlanService;budget:BotBudgetService;subscriptionBinding?:CurrentSubscriptionBinding;softwareApprovals?:SoftwareVerificationApprovals;
    softwareManifest?:SoftwareVerificationManifest},private readonly qualified?:QualifiedNativeRuntime,private readonly qualifiedGroup?:BotGroupNativeAuthority){}
  private packageError(id:string,digest?:string){
    try{
      if(this.d.methods.owns(id)){
        const current=this.d.methods.status(id);
        if(!current?.available)return '官方完整方法包不可用：'+id;
        this.d.methods.read(id,digest??current.packageDigest,false);
        return null;
      }
      const item=this.d.registry.list().items.find(i=>i.id===id);
      if(!item||item.kind!=='skill'||!item.managed||!item.enabled||!item.present||item.status!=='managed')return '原纳管方法不可用：'+id;
      // Non-official versions and native load/access still depend on the
      // qualified supplier; a registry version string is not a tree digest.
      return null;
    }catch(error){return error instanceof Error?error.message:'原必要方法不可核';}
  }
  readonly preparation:BotPreparationAuthority={inspectSpecialist:(work,member,cwd)=>{
    const status=observeBotProfile(this.d.agents,member.revision.config.model,this.d.subscriptionBinding);
    if(!status.ready)return {ready:false,reason:status.reason};
    const proof=this.qualified?.preparation.inspectSpecialist?.(work,member,cwd);
    if(!proof||proof.ready&&proof.tier!=='ask')return {ready:false,reason:'此成员尚无受控的确认前资料范围'};
    return proof;
  },inspect:(work,lead,cwd)=>{
    const p=observeBotProfile(this.d.agents,lead.revision.config.model,this.d.subscriptionBinding);
    if(!p.ready)return {ready:false,reason:p.reason+'；'+nativeMissing};
    if(!this.qualified){
      const method=lead.revision.config.skills.find(s=>s.kind==='catalog'&&this.packageError(s.capabilityId));
      return {ready:false,reason:method?.kind==='catalog'?(this.packageError(method.capabilityId)??nativeMissing)+'；'+nativeMissing:p.detail+'；'+nativeMissing};
    }
    const actual=this.qualified.preparation.inspect(work,lead,cwd);
    if(actual.ready&&actual.tier!=='ask')return {ready:false,reason:'准备阶段只准使用受控的原授权模式，不能自动扩大档位'};
    return actual;
  }};
  private inspect(context:BotPreflightContext){
    const checks=new Map<CheckKey,BotLaunchCheck>(botLaunchCheckKeys.map(key=>[key,blocked(key,expected[key],nativeMissing)]));
    const set=(value:BotLaunchCheck)=>checks.set(value.key,value);
    const planCheck=this.d.plans.checkForLaunch(context);set(planCheck);
    const plan=this.d.plans.getCurrentPlan({projectId:context.input.projectId,teamId:context.input.teamId,workId:context.input.workId}).candidate;
    const tasks=plan?.document?.entries.flatMap(e=>e.kind==='task'?[e]:e.tickets)??[];
    const wanted=new Set([context.configuration.team.leadInstanceId,...tasks.map(t=>t.ownerInstanceId)]);
    const selected=context.configuration.team.members.filter(m=>wanted.has(m.id));
    const profiles=selected.map(m=>({id:m.id,state:m.state,profile:observeBotProfile(this.d.agents,m.revision.config.model,this.d.subscriptionBinding)}));
    const badProfiles=profiles.filter(m=>m.state!=='active'||!m.profile.ready);
    const selectedMethods=tasks.flatMap(t=>t.methods.map(m=>({memberId:t.ownerInstanceId,id:m.capabilityId,digest:m.packageDigest,reason:this.packageError(m.capabilityId,m.packageDigest)})));
    const badMethods=selectedMethods.filter(m=>m.reason!==null);
    const budget=this.d.budget.getForUser({projectId:context.input.projectId,teamId:context.input.teamId,workId:context.input.workId,origin:context.input.origin}),limit=budget.policy.policy.maxManagedTurns,overLimit=limit!==null&&budget.usedManagedTurns+budget.reservedManagedTurns>=limit;
    const money=!!budget.policy.policy.estimateLimit||!!budget.policy.policy.hardMoneyLimit;
    let confirmedSoftware:ReturnType<SoftwareVerificationManifest['bind']>|undefined,manifestFailure:string|undefined;
    if(planCheck.state==='verified'&&plan?.document&&this.d.softwareManifest){
      try{
        confirmedSoftware=this.d.softwareManifest.bind(context,plan.document);
        this.d.softwareApprovals?.checkPlanContract(context,plan.document,confirmedSoftware?.approvals??[]);
      }
      catch(error){manifestFailure=error instanceof Error?error.message:'当前确认稿的验证配方不可核';}
    }
    const {softwareVerifications,...nativeProof}=this.qualified?.launch.inspect(context,confirmedSoftware?.approvals)??{};
    const native=this.qualified?botPreflightProofSchema.parse(nativeProof):null;
    if(native)for(const c of native.checks)if(c.key!=='goal-and-plan')set(c);
    if(badProfiles.length||selected.length!==wanted.size)set(blocked('profile-and-model',expected['profile-and-model'],badProfiles.map(m=>m.id+'：'+(m.profile.ready?'原成员不可用':m.profile.reason)).join('；')||'当前计划引用非本团队实际成员'));
    else if(!native)set(blocked('profile-and-model',expected['profile-and-model'],profiles.map(m=>m.profile.ready?m.profile.detail:'').join('；')||nativeMissing));
    if(badMethods.length)set(blocked('required-methods',expected['required-methods'],badMethods.map(m=>m.reason).join('；')));
    else if(planCheck.state==='verified'&&!selectedMethods.length)set(verified('required-methods',expected['required-methods'],'已核计划未申请必要方法；不因模板推荐自动注入其他能力',context.input.plan.id,context.input.plan,'not-required'));
    else if(!native&&selectedMethods.length)set(blocked('required-methods',expected['required-methods'],'当前配置包已检查；原生完整加载、实际消费和权限尚未核证'));
    else if(selectedMethods.length&&checks.get('required-methods')?.state==='not-required')set(blocked('required-methods',expected['required-methods'],'已申请的必要方法不能标为不适用'));
    if(!context.directory.actual)set(blocked('resources',expected.resources,'原登记实际工作目录不可核'));
    if(planCheck.state==='verified'&&plan?.document&&!native)set(verified('independent-review',expected['independent-review'],'宿主结构核验已核当前必要具体成员和计划约束；实际独立原生执行另按对应门控制',context.input.plan.id,{plan:context.input.plan,checks:plan.document.checks}));
    if(plan?.document?.checks.length&&checks.get('independent-review')?.state==='not-required')set(blocked('independent-review',expected['independent-review'],'计划必要独立审核不能标为不适用'));
    if(overLimit)set(blocked('budget',expected.budget,'原 Work 宿主管理回合预算已到限，不能预留新派发'));
    else if(money&&!native)set(blocked('budget',expected.budget,'实际金额估算/硬限供应商证据不可核，不把估算当扣费保证'));
    else if(!money&&!native)set(verified('budget',expected.budget,'当前实际宿主回合预算未到限；未设置估算/硬金额承诺',budget.policy.id??'default-budget:'+context.input.workId,{policy:budget.policy.digest,used:budget.usedManagedTurns,reserved:budget.reservedManagedTurns}));
    if(manifestFailure)set(blocked('authorization',expected.authorization,manifestFailure));
    const recipeEvidence=(recipes:readonly unknown[])=>recipes.map(softwareVerificationApprovalEvidence).sort((a,b)=>a.id.localeCompare(b.id));
    let software:ReturnType<SoftwareVerificationApprovals['preflight']>={approvals:[],environment:[]};
    if(!manifestFailure&&native&&planCheck.state==='verified'&&plan?.document&&checks.get('authorization')?.state!=='blocked'&&checks.get('enforced-access')?.state!=='blocked'){
      try{
        if(confirmedSoftware&&botCanonicalDigest(recipeEvidence(confirmedSoftware.approvals))!==botCanonicalDigest(recipeEvidence(softwareVerifications??[])))
          throw Error('本机原生资格尚未批准同一份已确认的软件验证配方');
        if(this.d.softwareApprovals)software=this.d.softwareApprovals.preflight(context,plan.document,native,softwareVerifications??[]);
        else if(softwareVerifications?.length||tasks.some(task=>task.outputs.some(output=>output.template.kind==='implementation')))
          throw Error('宿主没有实际软件验证配方的受理服务');
        if(software.environment.length){
          const access=checks.get('enforced-access')!;
          const annotated=botLaunchCheckSchema.safeParse({...access,evidence:[...access.evidence,...software.environment]});
          // Keep all native grant references in the visible check. The full
          // runtime receipts are persisted separately in the launch proof.
          if(annotated.success)set(annotated.data);
        }
      }catch(error){
        set(blocked('enforced-access',expected['enforced-access'],error instanceof Error?error.message:'当前软件验证配方不可核'));
      }
    }
    if(confirmedSoftware&&!manifestFailure){
      const authorization=checks.get('authorization')!;
      const annotated=botLaunchCheckSchema.safeParse({...authorization,
        actual:authorization.actual.slice(0,3800)+'；当前确认稿已绑定 '+confirmedSoftware.approvals.length+' 项软件验证配方',
        evidence:[...authorization.evidence,confirmedSoftware.source]});
      if(annotated.success)set(annotated.data);
    }
    const softwareEnvironment=[...software.environment].sort((a,b)=>a.id.localeCompare(b.id));
    const state={plan:context.input.plan,configuration:context.configuration.team.executionDigest,directory:context.directory,rules:context.rules,profiles:profiles.map(p=>({id:p.id,digest:p.profile.digest})),selectedMethods,
      budget:{digest:budget.policy.digest,used:budget.usedManagedTurns,reserved:budget.reservedManagedTurns,unknown:budget.unknownOperations},native:native?.executionFactsDigest??null,
      ...(confirmedSoftware?{softwareManifest:confirmedSoftware.source}:{}),
      ...(software.approvals.length?{
        softwareApprovals:recipeEvidence(software.approvals),
        softwareEnvironment,
      }:{})};
    return {proof:botPreflightProofSchema.parse({executionFactsDigest:botCanonicalDigest(state),checks:botLaunchCheckKeys.map(k=>checks.get(k)),
      ...(softwareEnvironment.length?{softwareEnvironment}:{})}),software};
  }
  readonly launch:BotPreflightAuthority={
    inspect:context=>this.inspect(context).proof,
    accept:(context,runId,snapshotId,acceptedProof)=>{
      const {proof,software}=this.inspect(context);
      if(!this.qualified||proof.checks.some(c=>!['verified','not-required'].includes(c.state)))throw new Error('真实完整宿主准入尚不可核');
      if(proof.executionFactsDigest!==acceptedProof.executionFactsDigest)throw new Error('实际原生或软件验证事实在受理期间已变化');
      // Seal the real plan and transfer its original lead; the qualified
      // adapter adds only durable admission intent in the same transaction.
      this.d.plans.sealForRun(context,runId);this.qualified.launch.registerAdmission(context,runId,snapshotId);
      const authority=this.d.softwareApprovals;
      if(authority){
        const environments=new Map(software.environment.map(receipt=>[receipt.id,receipt]));
        for(const approval of software.approvals)
          authority.registerAccepted(runId,snapshotId,approval,environments.get(softwareVerificationRuntimeId(approval.recipe)));
      }
    },
  };
  readonly context:VerifiedNativeManagedAuthority={
    capabilityForLaunch:(...a)=>this.qualified?.context.capabilityForLaunch(...a)??null,
    verifyEffectiveLaunch:(...a)=>this.qualified?.context.verifyEffectiveLaunch?.(...a)===true,
    managedToolsForLaunch:(...a)=>this.qualified?.context.managedToolsForLaunch?.(...a),
    nativeGitAuthorForLaunch:(...a)=>this.qualified?.context.nativeGitAuthorForLaunch?.(...a),
    verifyIssue:(...a)=>this.qualified?.context.verifyIssue?.(...a)===true,
    planRevisionAllowed:(...a)=>this.qualified?.context.planRevisionAllowed?.(...a)===true,
    hostReviewAllowed:(...a)=>this.qualified?.context.hostReviewAllowed?.(...a)===true,
    hostOnlyReadTarget:(...a)=>this.qualified?.context.hostOnlyReadTarget?.(...a)===true,
    projectInputs:(...a)=>this.qualified?.context.projectInputs?.(...a)??[],
    currentCapability:(...a)=>this.qualified?.context.currentCapability(...a)??null,
    authorize:(...a)=>this.qualified?.context.authorize(...a)===true,
    dispatchAllowed:(...a)=>this.qualified?.context.dispatchAllowed(...a)===true,
    terminal:(...a)=>this.qualified?.context.terminal(...a)===true,
    reattempt:(...a)=>this.qualified?.context.reattempt?.(...a)===true,
    verifyReattempt:(...a)=>this.qualified?.context.verifyReattempt?.(...a)===true,
  };
  readonly resources:NativeResourcePolicy={
    inspect:(...a)=>this.qualified?.resources.inspect(...a)??{ready:false,reason:nativeMissing},
    drain:(...a)=>{if(!this.qualified)throw new Error('原原生排空证明尚不可核');return this.qualified.resources.drain(...a);},
  };
  readonly control:WorkControlAuthority={
    canContinue:(runId)=>this.qualified?.control?.canContinue(runId)??{ready:false,reason:nativeMissing},
    verifyCancellation:(...a)=>this.qualified?.control?.verifyCancellation(...a)??null,
    verifyDelivery:(...a)=>this.qualified?.control?.verifyDelivery(...a)??null,
  };
  readonly evidence:EvidenceAuthority={
    resolve:(...a)=>{if(!this.qualified?.evidence)throw new Error('实际原工具/验证器证据适配尚未核证');return this.qualified.evidence.resolve(...a);},
    verifyRetained:(...a)=>this.qualified?.evidence?.verifyRetained?.(...a)===true,
  };
  private get nativeGroup(){return this.qualifiedGroup??this.qualified?.group;}
  readonly group:BotGroupNativeAuthority={
    available:()=>this.nativeGroup?.available()===true,
    inspect:(target,spec)=>{
      const profile=observeBotProfile(this.d.agents,target.model,this.d.subscriptionBinding);
      return profile.ready?this.nativeGroup?.inspect(target,spec)??{ready:false,reason:nativeMissing}:{ready:false,reason:profile.reason};
    },
    capabilityForLaunch:(...a)=>this.nativeGroup?.capabilityForLaunch(...a)??null,
    verifyEffectiveLaunch:(...a)=>this.nativeGroup?.verifyEffectiveLaunch?.(...a)===true,
    verifyIssue:(...a)=>this.nativeGroup?.verifyIssue?.(...a)===true,
    currentCapability:(...a)=>this.nativeGroup?.currentCapability(...a)??null,
    authorize:(...a)=>this.nativeGroup?.authorize(...a)===true,
    drain:(...a)=>this.nativeGroup?.drain(...a)??null,
    drainUnissued:(...a)=>this.nativeGroup?.drainUnissued?.(...a)??null,
  };
}
