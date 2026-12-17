import {lstatSync,realpathSync} from 'node:fs';
import {z} from 'zod';
import {botModelBindingSchema,botDigestSchema,botInstanceIdSchema,botInstanceRevisionIdSchema} from '@shared/bot-config';
import {botLaunchCheckKeys,botWorkIdSchema,botWorkRunIdSchema,type BotLaunchCheck,type BotPreflightProof,type BotWorkSource} from '@shared/bot-work';
import {botPlanDeferredFinalTests,botPlanNodeKey,type BotPlanDocument,type BotPlanTask,type BotPlanTicket} from '@shared/bot-plan';
import {botBudgetUsageProofSchema,type BotAdmissionDrain,type BotAdmissionRequest,type BotAdmissionProof} from '@shared/bot-admission';
import type {AgentStore} from '../agent/agent-store';
import type {AgentRunService} from '../agent/agent-run-service';
import {assertManagedNativeGitCheckout,hasUnclosedNativeGitWorker,type ManagedNativeGitPreparation,type ManagedTaskWorkDirectory} from '../agent/managed-work-boundary';
import type {ManagedLaunchObservation} from '../agent/managed-launch';
import {directoryIdentity} from '../agent/directory-queue';
import type {BotActorService,ActualBotActor} from './actor-service';
import type {BotWorkService} from './work-service';
import type {BotTeamService} from './team-service';
import type {BotPlanService} from './plan-service';
import type {BotAttemptService,ExecutionAttemptRow} from './attempt-service';
import type {OfficialBotMethods} from './official-methods';
import type {BotBudgetService} from './budget-service';
import type {BotPrivateWorkspaceService} from './private-workspace';
import type {ManagedContextSpec} from '../agent/managed-context';
import type {NativeHostOnlyScope,NativeProfileQualificationService} from './native-profile-qualification';
import type {BotPreflightContext} from './launch-service';
import type {QualifiedNativeRuntime} from './native-qualification';
import type {DocumentEvidenceAuthority} from './document-evidence-authority';
import type {SoftwareEvidenceAuthority} from './software-evidence-authority';
import {softwareBaselineChecks,softwareVerificationApprovalEvidence,type SoftwareVerificationApprovals,type SoftwareVerificationApproval} from './software-verification-approvals';
import type {BotNativeGitRegistration} from './native-git-registration';
import type {M14GitInputAuthority} from './m14-git-input-authority';
import {nativeCommandExecutableDigest} from './native-git-author-command';
import {BotPrivateLeadWorkspace,documentWorkPolicyId} from './private-lead-workspace';
import {managedHostToolNames} from './host-tools';
import {botCanonicalDigest} from './content-store';
import {recordRequiredMethodBlock,requiredMethodBlock,workEvent} from './work-ledger';
import {originalM14NeverIssued,originalM14TurnTerminal} from './m14-budget-authority';
import {projectSnapshotReadAccess,projectSnapshotReadGrantSchema,projectTextWorktreeAccess,type BotProjectSnapshotInputs} from './project-snapshot-inputs';
import {markdownTemplate} from './work-markdown';

type Model=z.infer<typeof botModelBindingSchema.options[0]>;
type ProfileProof=NonNullable<ReturnType<NativeProfileQualificationService['profileProof']>>;
type Task=BotPlanTask|BotPlanTicket;
type HostBinding=NonNullable<ReturnType<BotActorService['hostBindingForTask']>>;
type NativeAuthorProfile=Pick<NativeProfileQualificationService,'authorFileProof'|'canRenewAuthorFileProof'|'capabilityForGitAuthor'|'currentGitAuthorRun'|'verifyGitAuthorProjection'>;
const authorProofSchema=z.object({id:z.string().uuid(),digest:botDigestSchema}).strict();
const profileSchema=z.object({memberId:botInstanceIdSchema,revisionId:botInstanceRevisionIdSchema,model:botModelBindingSchema.options[0],
  proof:z.object({id:z.string(),digest:botDigestSchema,driverId:z.enum(['claude-sdk','codex-app-server']),tier:z.literal('ask'),profileDigest:botDigestSchema,runtimeFingerprint:botDigestSchema,executableDigest:botDigestSchema,version:z.string()}).strict(),
  author:authorProofSchema.optional()}).strict();
const physicalDirectorySchema=z.object({path:z.string(),device:z.string(),inode:z.string()}).strict();
const originalGitSchema=z.object({root:z.string(),head:z.string().regex(/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/),common:physicalDirectorySchema}).strict();
const grantSchema=z.object({policy:z.literal(documentWorkPolicyId),workId:botWorkIdSchema,runId:botWorkRunIdSchema,snapshotId:z.string(),planId:z.string(),planDigest:botDigestSchema,
  lead:z.object({taskId:z.string(),memberId:botInstanceIdSchema,revisionId:botInstanceRevisionIdSchema,receipt:z.object({id:z.string(),digest:botDigestSchema}).strict()}).strict(),
  registered:physicalDirectorySchema,profiles:z.array(profileSchema).min(1),projectReads:projectSnapshotReadGrantSchema.optional(),originalGit:originalGitSchema.optional()}).strict();
type Grant=z.infer<typeof grantSchema>;
const same=(a:unknown,b:unknown)=>botCanonicalDigest(a)===botCanonicalDigest(b);
import {isPreparationTurn,preparationJobSchema} from './preparation-materials';
const proofIdentity=(p:ProfileProof)=>({profileDigest:p.profileDigest,runtimeFingerprint:p.runtimeFingerprint,executableDigest:p.executableDigest,version:p.version,driverId:p.driverId,tier:p.tier});
const planTasks=(document:BotPlanDocument):{key:string;task:Task}[]=>document.entries.flatMap(e=>e.kind==='task'?[{key:e.id,task:e}]:e.tickets.map(t=>({key:e.id+'/'+t.id,task:t})));
const authorTask=(task:Task)=>task.access.workspace==='isolated-worktree'&&task.access.mode==='write'&&
  task.outputs.some(o=>o.template.kind==='implementation')&&!task.integration;
const gitTask=(task:Task)=>authorTask(task)||!!task.integration;
const privateDocuments=(task:Task)=>task.access.workspace==='private-work-documents'&&task.access.policyRef===documentWorkPolicyId&&!task.access.paths.length;
const projectRequests=(document:BotPlanDocument)=>planTasks(document).filter(t=>projectSnapshotReadAccess(t.task.access)).map(t=>({nodeKey:t.key,paths:t.task.access.paths.map(p=>p.path)}));
const registeredPhysical=(p:string)=>{
  const path=realpathSync(p),s=lstatSync(path,{bigint:true});if(!s.isDirectory()||s.isSymbolicLink())throw Error('原登记项目目录不可核');
  return {path,device:String(s.dev),inode:String(s.ino)};
};
const readyCheck=(key:BotLaunchCheck['key'],actual:string,id:string,value:unknown):BotLaunchCheck=>({key,state:'verified',expected:'原真实宿主合同与具体权限事实',actual,evidence:[{id,digest:botCanonicalDigest(value)}]});
const budgetFact='仅可证宿主管理回合预算；未承诺供应商计量/金额硬限';
const blockedProof=(reason:string,budget:BotLaunchCheck):BotPreflightProof=>({executionFactsDigest:botCanonicalDigest({policy:documentWorkPolicyId,reason,budget}),checks:botLaunchCheckKeys.map(key=>key==='budget'?budget:({key,state:'blocked',expected:'当前实际宿主专用文档权限与合同',actual:reason.slice(0,4000),evidence:[]}))});
class RequiredMethodUnavailable extends Error{
  constructor(readonly capabilityId:string,readonly packageDigest:string,cause:unknown){
    super(cause instanceof Error?cause.message:'必需方法包无法核验',{cause});
  }
}

/** Native qualification for private Work, committed project reads and
 * separately approved authors in exact M14 Git worktrees. */
export class NativeDocumentWorkRuntime implements QualifiedNativeRuntime{
  constructor(private readonly d:{store:AgentStore;runs:AgentRunService;works:BotWorkService;teams:BotTeamService;actors:BotActorService;
    plans:BotPlanService;attempts:BotAttemptService;methods:OfficialBotMethods;budget:BotBudgetService;
    profiles:Pick<NativeProfileQualificationService,'profileProof'|'status'|'capabilityForHostOnly'|'verifyHostOnlyProjection'|'currentHostOnlyRun'>;
    privateLeads:BotPrivateLeadWorkspace;privateWorkspaces:BotPrivateWorkspaceService;businessBusy:(taskId:string)=>boolean;documentEvidence:DocumentEvidenceAuthority;
    softwareEvidence?:SoftwareEvidenceAuthority;projectInputs?:BotProjectSnapshotInputs;
    nativeAuthor?:{profiles:NativeAuthorProfile;git:Pick<BotNativeGitRegistration,'projectLaunch'> &
      Partial<Pick<BotNativeGitRegistration,'retainedCandidate'|'supplementCandidate'|'interruptedDraft'>>;
      inputs:Pick<M14GitInputAuthority,'sourceBeforeLaunch'|'assertAuthorBase'|'softwareBaseline'>;approvals:Pick<SoftwareVerificationApprovals,'checkPlanContract'>}},private readonly now=Date.now){}
  private get db(){return this.d.store.sqlite;}
  private profile(model:Model){
    const p=this.d.profiles.profileProof(model);if(!p||p.tier!=='ask')throw Error(this.d.profiles.status(model).detail||'原具体原生 Profile 未建立宿主专用资格');
    return p;
  }
  private authorProfile(model:Model,profile:ProfileProof){
    const author=this.d.nativeAuthor?.profiles.authorFileProof(model);
    if(profile.driverId!=='codex-app-server'||profile.executableDigest!==nativeCommandExecutableDigest||!author||
      author.evidence.profileDigest!==profile.profileDigest||author.evidence.executableDigest!==profile.executableDigest||author.evidence.version!==profile.version)
      throw Error('原作者缺同订阅、模型及固定执行器的独立文件资格');
    return {id:author.id,digest:author.digest};
  }
  private registered(projectId:string,directoryId:string|null){
    if(!directoryId)throw Error('原 Work 无登记项目目录');
    const row=z.object({path:z.string()}).parse(this.db.prepare('SELECT path FROM project_dirs WHERE project_id=? AND id=?').get(projectId,directoryId));
    return registeredPhysical(row.path);
  }
  private originalSource(origin:BotWorkSource,projectId:string,directoryId:string|null):ManagedTaskWorkDirectory['source']|undefined{
    if(origin.kind==='group')return undefined;
    const task=this.d.store.task(origin.taskId);
    if(!directoryId||!task||task.archived_at||task.parent_task_id||task.project_id!==projectId||task.dir_id!==directoryId)
      throw Error('原任务实际项目、登记目录或身份已变化');
    const registered=this.registered(projectId,directoryId);
    if(!same(registeredPhysical(task.cwd),registered))throw Error('原任务实际目录与登记物理身份不符');
    return {...registered,directoryId};
  }
  private leadLocation(binding:Pick<HostBinding['binding'],'work_id'|'task_id'|'instance_id'|'instance_revision_id'>,origin:BotWorkSource,projectId:string,directoryId:string|null){
    const lead=this.d.privateLeads.current({workId:binding.work_id,taskId:binding.task_id,memberId:binding.instance_id,revisionId:binding.instance_revision_id});
    const source=this.originalSource(origin,projectId,directoryId);
    if(origin.kind==='task'?origin.taskId!==binding.task_id||!same(lead.source??null,source??null)||lead.path===source?.path:
      !!lead.source||this.d.store.task(binding.task_id)?.cwd!==lead.path)throw Error('原负责人资料目录与实际任务来源不符');
    return lead;
  }
  private checkTaskSelection(taskId:string,model:Model,driverId:ProfileProof['driverId'],original:boolean){
    const task=this.d.store.task(taskId);
    const selection=z.object({profileId:z.string(),driverId:z.string(),model:z.string(),effort:z.string().optional(),tier:z.string(),
      carryExtensions:z.boolean().optional(),pendingSwitch:z.unknown().optional()}).parse(JSON.parse(task?.selection_json??'null'));
    if(selection.profileId!==model.profileId||selection.driverId!==driverId||selection.model!==model.model||(selection.effort??null)!==model.effort||selection.tier!=='ask'||
      selection.pendingSwitch||!original&&selection.carryExtensions!==false)throw Error('原实际任务没有精确私有资料原生配置');
  }
  private method(id:string,digest:string,frozen:boolean){
    if(!this.d.methods.owns(id))throw Error('此宿主专用作用域不能执行未核原生方法：'+id);
    const p=this.d.methods.read(id,digest,frozen);
    return {id:p.id,digest:p.packageDigest,files:p.files.map(f=>({name:f.name,digest:f.sha256}))};
  }
  private leadMethods(skills:ReturnType<BotTeamService['getTeam']>['members'][number]['revision']['config']['skills']){
    return skills.flatMap(s=>{
      if(s.kind!=='catalog'||!this.d.methods.owns(s.capabilityId))return [];
      const p=this.d.methods.status(s.capabilityId);if(!p?.available)return [];
      try{this.method(s.capabilityId,p.packageDigest,false);return [{capabilityId:s.capabilityId,packageDigest:p.packageDigest}];}
      catch{return [];}// Unchosen optional methods are neither required proof nor permission.
    });
  }
  private taskContract(task:Task,frozen:boolean,softwareReview=false,baselineKeys:readonly string[]=[]){
    const documents=privateDocuments(task),git=gitTask(task),integration=task.integration;
    if(git){
      if(projectTextWorktreeAccess(task.access))
        throw Error('任务 '+task.id+' 需要正式 Git 作者的独立工作副本，宿主文本候选使用私有资料副本');
      if(!this.d.nativeAuthor||!task.access.paths.some(p=>p.operation==='write'))
        throw Error('任务 '+task.id+' 缺独立作者和精确写入文件范围');
      if(integration&&(task.access.mode!=='write'||task.access.workspace!=='isolated-worktree'||
        !task.outputs.some(o=>o.key===integration.outputKey&&o.template.kind==='implementation')))
        throw Error('任务 '+task.id+' 缺正式独立 Git 集成合同');
    }else if((!documents&&!(this.d.projectInputs&&projectSnapshotReadAccess(task.access)))||task.outputs.some(o=>o.template.kind==='implementation'))
      throw Error('任务 '+task.id+' 申请了未获实际原生资格的项目/工具/代码工作范围');
    if(!git&&!softwareReview&&task.validation.some(v=>v.defer||!v.documentCheck&&
      !(documents&&task.access.mode==='enforced-read-only'&&baselineKeys.includes(v.key))))
      throw Error('任务 '+task.id+' 的实际必要验证器未核；宿主专用文档需要冻结的文本核对或原版复现批准');
    return task.methods.map(m=>{
      try{return this.method(m.capabilityId,m.packageDigest,frozen);}
      catch(error){throw new RequiredMethodUnavailable(m.capabilityId,m.packageDigest,error);}
    });
  }
  private supportedPlan(document:BotPlanDocument,rules:BotPreflightContext['configuration']['team']['ruleRevision']['rules'],frozen:boolean,
    baselineKeys?:(nodeKey:string,task:Task)=>readonly string[],
    onUnavailable?:(nodeKey:string,error:RequiredMethodUnavailable)=>void){
    const tasks=planTasks(document),softwareReviewers=new Set<string>();
    for(const c of document.checks){
      const producer=tasks.find(t=>t.key===botPlanNodeKey(c.target.node)),reviewer=tasks.find(t=>t.key===botPlanNodeKey(c.reviewer));
      const output=producer?.task.outputs.find(o=>o.key===c.target.outputKey);
      if(output?.template.kind==='implementation'){
        if(reviewer?.task.access.workspace==='private-work-documents'&&reviewer.task.access.policyRef!==documentWorkPolicyId)
          throw Error('软件复核任务 '+reviewer.key+' 的 access.policyRef 必须为 '+documentWorkPolicyId);
        if(!producer||!gitTask(producer.task)||!reviewer||!privateDocuments(reviewer.task)||reviewer.task.access.mode!=='enforced-read-only'||
          producer.task.ownerInstanceId===reviewer.task.ownerInstanceId||c.documentChecks||reviewer.task.validation.some(v=>v.defer))
          throw Error('必要软件复核须由独立成员在受准私有范围读取当前 Git 候选');
        if(c.binding.kind==='team-rule'){
          const b=c.binding,check=rules.rules.find(r=>r.id===b.ruleId&&r.enabled)?.checks.find(k=>k.key===b.checkKey);
          if(!check||(check.kind!=='review'&&check.kind!=='test'))throw Error('软件复核与当前批准规则不符');
        }
        softwareReviewers.add(reviewer.key);
        continue;
      }
      const exactCheck=c.documentChecks;
      const hasVerifier=exactCheck?
        exactCheck.length===c.dimensions.length&&c.dimensions.every(k=>exactCheck.some(v=>v.dimension===k&&v.check.outputKey===c.target.outputKey&&
          !!output&&output.template.kind!=='implementation'&&markdownTemplate(output.template.kind).sections.some(([key])=>key===v.check.section))):
        c.dimensions.every(k=>producer?.task.validation.some(v=>v.key===k&&v.documentCheck?.outputKey===c.target.outputKey));
      if(!producer||!reviewer||producer.task.ownerInstanceId===reviewer.task.ownerInstanceId||
        !hasVerifier)
        throw Error('必要专业复核未具备可执行的原文档确定性判据；不把结构或角色自报当通过');
      if(c.binding.kind==='team-rule'){
        const b=c.binding,check=rules.rules.find(r=>r.id===b.ruleId&&r.enabled)?.checks.find(k=>k.key===b.checkKey);
        if(!check||check.kind==='test')throw Error('实际软件测试或非当前规则不能由文档核对代替');
      }
    }
    // A deferred final test can be assigned without a separate team review.
    // The verifier reads the actual Git candidate. QA itself stays read-only.
    const finals=botPlanDeferredFinalTests(document);
    for(const final of finals){
      const key=botPlanNodeKey(final.validator),qa=tasks.find(t=>t.key===key)?.task;
      if(!qa||!privateDocuments(qa)||qa.access.mode!=='enforced-read-only'||
        !qa.validation.some(v=>v.key===final.validationKey&&!v.documentCheck&&!v.defer)||
        qa.validation.some(v=>v.defer||(!v.documentCheck&&!finals.some(f=>botPlanNodeKey(f.validator)===key&&f.validationKey===v.key))))
        throw Error('最终集成验证须使用独立只读成员及已绑定的软件验证键');
      softwareReviewers.add(key);
    }
    return tasks.flatMap(t=>{
      try{return this.taskContract(t.task,frozen,softwareReviewers.has(t.key),baselineKeys?.(t.key,t.task));}
      catch(error){
        if(error instanceof RequiredMethodUnavailable)onUnavailable?.(t.key,error);
        throw error;
      }
    });
  }
  private frozenBaselineKeys(grant:Grant,planId:ExecutionAttemptRow['plan_revision_id'],nodeKey:string,task:Task){
    const member=grant.profiles.find(p=>p.memberId===task.ownerInstanceId);
    if(!member||!privateDocuments(task)||task.validation.every(v=>v.documentCheck))return [];
    return softwareBaselineChecks(this.db,{work_id:grant.workId,work_run_id:grant.runId,node_key:nodeKey,
      plan_revision_id:planId,member_id:member.memberId,member_revision_id:member.revisionId}).map(receipt=>receipt.check.key);
  }
  private captureProjectReads(document:BotPlanDocument,registered:Grant['registered']){
    const requests=projectRequests(document);
    if(!requests.length)return undefined;
    if(!this.d.projectInputs)throw Error('实际宿主项目原提交只读权威未接入');
    const facts=this.d.projectInputs.capture(registered.path,requests);
    if(!same(facts.root,registered))throw Error('原项目冻结源码与实际登记根不符');
    return facts;
  }
  private verifyProjectReads(document:BotPlanDocument,grant:Grant){
    const requests=projectRequests(document);
    if(!requests.length&&!grant.projectReads)return;
    if(!requests.length||!grant.projectReads||!this.d.projectInputs||!same(grant.projectReads.root,grant.registered))throw Error('计划项目文件范围或原授权已变化');
    this.d.projectInputs.verifyRequests(grant.projectReads,requests);
  }
  private selected(document:BotPlanDocument,leadId:string,bindings:readonly {id:string;state:string;revisionId:string;config:{model:z.infer<typeof botModelBindingSchema>}}[]){
    const tasks=planTasks(document),ids=new Set([leadId,...tasks.map(t=>t.task.ownerInstanceId)]);
    const authors=new Set<string>(tasks.filter(({task})=>authorTask(task)).map(({task})=>task.ownerInstanceId));
    return [...ids].sort().map(id=>{
      const m=bindings.find(b=>b.id===id);
      if(!m||m.state!=='active'||m.config.model.kind!=='profile')throw Error('原计划具体成员没有真实激活 Profile：'+id);
      const proof=this.profile(m.config.model);
      return profileSchema.parse({memberId:m.id,revisionId:m.revisionId,model:m.config.model,proof,
        ...(authors.has(id)?{author:this.authorProfile(m.config.model,proof)}:{})});
    });
  }
  private budget(workId:string,checkLimit=true,onSpent?:(revision:string)=>void,runId?:string,writerOperationId?:string){
    const b=this.d.budget.summary(workId),p=b.policy.policy;
    if(p.hardMoneyLimit)throw Error('当前实际执行端没有可核强制硬金额上限及在途金额证明；不能以客户端估算或次数保证最终费用封顶');
    if(p.estimateLimit)throw Error('可查看已报告的历史客户端估算，但当前待发估算及在途余额没有可核预留证明；客户端估算不是硬费用保证');
    const counted=b.unknownOperations&&runId?this.d.budget.releasedWriterCapacity(workId,runId,writerOperationId):null;
    if((b.unknownOperations||writerOperationId!==undefined)&&!counted)throw Error('原预算操作结果未知或冲突，不能用新发行替代');
    if(checkLimit&&p.maxManagedTurns!==null&&b.usedManagedTurns+b.reservedManagedTurns>=p.maxManagedTurns){
      if(b.policy.id&&b.usedManagedTurns>=p.maxManagedTurns)onSpent?.(b.policy.id);
      throw Error('原 Work 宿主管理回合已到限');
    }
    return {policy:b.policy.digest,used:b.usedManagedTurns,reserved:b.reservedManagedTurns,unknown:b.unknownOperations,...(counted?{counted}:{})};
  }
  private inspectBudget(context:BotPreflightContext):BotLaunchCheck{
    // A native preparation failure is not itself a budget fact. Inspect only
    // the authorized original ledger; this does not grant native admission.
    try{
      this.d.works.authorized(context.input);
      return readyCheck('budget',budgetFact,context.input.workId,this.budget(context.input.workId));
    }catch(e){return {key:'budget',state:'blocked',expected:'当前实际宿主回合预算与可核金额上限/在途',actual:(e instanceof Error?e.message:'当前实际预算不可核').slice(0,4000),evidence:[]};}
  }
  private specialistProof(profile:ProfileProof,registered:ReturnType<NativeDocumentWorkRuntime['registered']>,methods:readonly unknown[]){
    return {id:profile.id,digest:botCanonicalDigest({profile:proofIdentity(profile),registered,methods,policy:documentWorkPolicyId})};
  }
  readonly preparation:QualifiedNativeRuntime['preparation']={inspectSpecialist:(work,member,cwd)=>{
    try{
      const model=member.revision.config.model;
      if(work.state!=='draft'||work.run||work.confirmation||model.kind!=='profile')throw Error('准备角色或状态不符');
      const registered=this.registered(work.projectId,work.directoryId);
      if(registered.path!==cwd)throw Error('原登记项目目录已变化');
      this.budget(work.id);
      const profile=this.profile(model),methods=this.leadMethods(member.revision.config.skills);
      return {ready:true,driverId:profile.driverId,tier:profile.tier,
        proof:this.specialistProof(profile,registered,methods),privateDocuments:{methods}};
    }catch(e){return {ready:false,reason:e instanceof Error?e.message:'准备成员资料资格不可核'};}
  },inspect:(work,lead,_cwd)=>{
    try{
      const model=lead.revision.config.model;if(model.kind!=='profile')throw Error('原负责人未绑定实际 Profile');
      const profile=this.profile(model),registered=this.registered(work.projectId,work.directoryId);
      if(registered.path!==_cwd)throw Error('原登记项目目录已变化');
      const source=this.originalSource(work.origin,work.projectId,work.directoryId);
      if(work.origin.kind==='task'){
        this.checkTaskSelection(work.origin.taskId,model,profile.driverId,true);
      }
      let methods=this.leadMethods(lead.revision.config.skills);this.budget(work.id);
      const existing=this.db.prepare("SELECT task_id FROM bot_work_actor_bindings WHERE work_id=? AND phase='preparation' AND instance_id=?").all(work.id,lead.id);
      if(existing.length>1)throw Error('原准备负责人身份冲突');
      if(existing.length){
        const taskId=z.object({task_id:z.string()}).parse(existing[0]).task_id,t=this.target(taskId);
        const physical=this.d.privateLeads.current({workId:work.id,taskId,memberId:lead.id,revisionId:t.owner.binding.instance_revision_id});
        // target() already validates the original execution-equivalent member
        // revision, allowing presentation-only edits without replacing it.
        if(t.owner.binding.instance_id!==lead.id||!same(t.owner.model,model))throw Error('原负责人资料或实例版本已变化');
        // Keep the original offered versions. An optional package may later
        // become unavailable; this must not grant its replacement or block
        // an unrelated action. Selected required methods are checked below.
        methods=physical.methods;
      }
      return {ready:true,driverId:profile.driverId,tier:profile.tier,proof:{id:profile.id,digest:botCanonicalDigest({profile,registered,methods,policy:documentWorkPolicyId,...(source?{source}:{})})},privateDocuments:{methods,...(source?{source}:{})}};
    }catch(e){return {ready:false,reason:e instanceof Error?e.message:'实际负责人准备资格不可核'};}
  }};
  private leadFromPlan(context:BotPreflightContext,confirmedSoftware?:readonly SoftwareVerificationApproval[]){
    if(!context.directory.actual||!context.directory.registered||!context.directory.registeredId||!same(context.directory.actual,context.directory.registered))throw Error('原项目登记目录和来源身份不可核');
    this.d.works.authorized(context.input,true);
    const check=this.d.plans.checkForLaunch(context);if(check.state!=='verified')throw Error(check.actual);
    const plan=this.d.plans.getPlan({projectId:context.input.projectId,teamId:context.input.teamId,workId:context.input.workId,revisionId:context.input.plan.id});
    if(!plan.document||plan.digest!==context.input.plan.digest)throw Error('原候选计划不可核');
    const owner=this.d.actors.hostBindingForTask(plan.source.taskId);
    if(!owner||owner.binding.phase!=='preparation'||owner.binding.id!==plan.source.actorBindingId||owner.binding.work_id!==context.input.workId||
      owner.binding.instance_id!==context.configuration.team.leadInstanceId)throw Error('原候选不是同一个实际准备负责人');
    const lead=this.leadLocation(owner.binding,context.input.origin,context.input.projectId,context.directory.registeredId);
    const terminal=originalM14TurnTerminal(this.d.store,plan.source.taskId,plan.source.turnId);
    const admission=z.object({id:z.string(),state:z.literal('released'),run_id:z.string(),drain_proof_json:z.string(),drain_proof_digest:botDigestSchema}).parse(this.db.prepare(
      "SELECT id,state,run_id,drain_proof_json,drain_proof_digest FROM bot_admissions WHERE task_id=? AND turn_id=? AND work_id=? AND run_id=?").get(plan.source.taskId,plan.source.turnId,context.input.workId,plan.source.runId));
    const drain=z.object({originalReceiptId:z.string(),nativeSafe:z.literal(true),descendantsSafe:z.literal(true),businessSafe:z.literal(true),admissionFrozen:z.literal(true),actualQueueReleased:z.literal(true)}).passthrough().parse(JSON.parse(admission.drain_proof_json));
    if(!terminal||terminal.turn.status!=='completed'||terminal.turn.run_id!==plan.source.runId||drain.originalReceiptId!==terminal.receiptId||botCanonicalDigest(drain)!==admission.drain_proof_digest||
      this.db.prepare("SELECT 1 FROM bot_admissions WHERE task_id=? AND state IN ('queued','claimed','unknown')").get(plan.source.taskId)||this.d.store.queuedTurns(plan.source.taskId).length||this.d.runs.runForTask(plan.source.taskId)?.turnId)
      throw Error('原准备负责人的真实回合或资源未安全结束');
    const effect=this.db.prepare("SELECT 1 FROM agent_events WHERE task_id=? AND event_type='managed_context.receipt' AND json_extract(payload,'$.turnId')=? AND json_extract(payload,'$.runId')=? AND json_extract(payload,'$.source')='before-effect' AND json_extract(payload,'$.action')='submit-plan'").get(plan.source.taskId,plan.source.turnId,plan.source.runId);
    if(!effect)throw Error('原候选缺实际原生负责人动作前读取收据');
    const writers=planTasks(plan.document).filter(({task})=>gitTask(task));
    if(writers.some(({task})=>task.ownerInstanceId===context.configuration.team.leadInstanceId))throw Error('原负责人不能用私有准备会话直接领取 Git 执行工作副本');
    const profiles=this.selected(plan.document,context.configuration.team.leadInstanceId!,context.configuration.bindings);
    const approvals=writers.length&&this.d.nativeAuthor?this.d.nativeAuthor.approvals.checkPlanContract(context,plan.document,confirmedSoftware??[]):[];
    if(writers.length&&!approvals.length)throw Error('当前软件 Work 缺与原确认稿一致的验证配方');
    const methods=this.supportedPlan(plan.document,context.configuration.team.ruleRevision.rules,false,nodeKey=>
      approvals.flatMap(approval=>approval.nodeKey===nodeKey&&(approval.check.kind==='ordinary-bug-baseline'||approval.check.kind==='design-experiment')?[approval.check.key]:[]));
    const budget=this.budget(context.input.workId);
    const originalGit=writers.length?this.d.nativeAuthor?.inputs.sourceBeforeLaunch(context.directory.actual.path):undefined;
    const projectReads=this.captureProjectReads(plan.document,context.directory.actual);
    return {plan,lead,owner,profiles,methods,budget,terminal,admission,registered:context.directory.actual,projectReads,approvals,originalGit};
  }
  readonly launch:QualifiedNativeRuntime['launch']={
    inspect:(context,confirmedSoftware)=>{
      try{
        const f=this.leadFromPlan(context,confirmedSoftware),planId=f.plan.id,leadId=f.lead.receipt.id;
        const recipes=f.approvals.map(softwareVerificationApprovalEvidence).sort((a,b)=>a.id.localeCompare(b.id));
        const known={
          plan:{id:planId,digest:f.plan.digest},lead:f.lead.receipt,terminal:f.terminal.receiptId,profiles:f.profiles,methods:f.methods,
          directory:f.registered,policy:documentWorkPolicyId,rules:context.rules,budget:f.budget,checks:f.plan.document!.checks,
          ...(f.projectReads?{projectReads:f.projectReads}:{}),
          ...(f.originalGit?{originalGit:f.originalGit}:{}),
          ...(recipes.length?{recipes}:{}),
        };
        const checks:BotLaunchCheck[]=[
          this.d.plans.checkForLaunch(context),
          readyCheck('profile-and-model','本计划具体成员的当前真实 Profile、模型、档位及已核运行内核',planId,f.profiles),
          readyCheck('required-methods','本计划必要官方完整文档包已核；真实执行时逐文件读取门独立验证',planId,f.methods),
          readyCheck('authorization','原用户需求确认、当前来源/团队及本计划只申请已核宿主专用边界',context.input.confirmationId,known),
          readyCheck('enforced-access',f.projectReads?'仅授权所列普通文件的已提交冻结版本 '+f.projectReads.commit+'；不读取未提交改动或其他路径，不授予原生文件/命令或写入权限。':'不授予原项目路径、原生工具或应用；具体角色/输入/成果由真实宿主门约束',leadId,{policy:documentWorkPolicyId,profiles:f.profiles,...(f.projectReads?{projectReads:f.projectReads}:{})}),
          readyCheck('resources','原登记目录已核且实际准备任务持有独立私有物理 cwd；子尝试各自实际目录另核',leadId,{lead:f.lead.receipt,directory:f.registered,...(f.originalGit?{originalGit:f.originalGit}:{})}),
          readyCheck('independent-review','本计划相应文档核对判据、具体独立成员及原冻结规则结构已核；结果另验',planId,f.plan.document!.checks),
          readyCheck('handoff','原候选来源真实完成回合及原读取门已核；实际子交接和核对判据各自发行时校验',f.terminal.receiptId,{plan:planId,admission:f.admission.id,methods:f.methods}),
          readyCheck('role-continuity','原生系统通道及自然/手动压缩、宿主输入回执、原生冻结恢复资格；各任务实际角色及最终投影逐次核对',planId,f.profiles),
          readyCheck('budget',budgetFact,context.input.workId,f.budget),
        ];
        if(recipes.length){
          const authorization=checks.find(c=>c.key==='authorization')!,access=checks.find(c=>c.key==='enforced-access')!;
          authorization.actual='同一用户确认稿、冻结成员和验证配方均已核对；每票仍须取得当前派发授权';
          access.actual='原作者的真实文件作用域已验证；原工作副本及固定 Git 命令在实际领取时核对，独立验证环境由批准配方实测';
          authorization.evidence.push(...recipes);access.evidence.push(...recipes);
        }
        return {executionFactsDigest:botCanonicalDigest(known),checks,...(recipes.length?{softwareVerifications:f.approvals}:{})};
      }catch(e){return blockedProof(e instanceof Error?e.message:'实际宿主专用文档预检不可核',this.inspectBudget(context));}
    },
    registerAdmission:(context,runId,snapshotId)=>{
      if(!this.db.inTransaction)throw Error('Work 实际宿主专用准入必须同正式受理事务');
      const frozen=this.d.actors.snapshot(runId,context.input.workId),plan=this.d.plans.getPlan({projectId:context.input.projectId,teamId:context.input.teamId,workId:context.input.workId,revisionId:context.input.plan.id});
      if(!plan.document||plan.state!=='sealed'||plan.workRunId!==runId||plan.digest!==context.input.plan.digest||!context.directory.actual)throw Error('原封存 Work 与当前计划不符');
      const member=frozen.team.allMemberBindings.find(m=>m.id===frozen.team.leadInstanceId);
      if(!member)throw Error('原冻结负责人不可核');
      const owner=z.object({id:z.string(),instance_revision_id:botInstanceRevisionIdSchema,task_id:z.string()}).parse(this.db.prepare("SELECT id,instance_revision_id,task_id FROM bot_work_actor_bindings WHERE work_id=? AND work_run_id=? AND instance_id=? AND phase='accepted' AND node_key IS NULL AND state='active'").get(context.input.workId,runId,member.id));
      if(owner.id!==plan.source.actorBindingId||owner.task_id!==plan.source.taskId)throw Error('正式负责人不是原准备计划实际任务');
      const lead=this.leadLocation({...owner,work_id:context.input.workId,instance_id:member.id},context.input.origin,context.input.projectId,context.directory.registeredId);
      const profiles=this.selected(plan.document,frozen.team.leadInstanceId,frozen.team.allMemberBindings);
      if(profiles.some(p=>p.author)&&!frozen.proof.checks.find(c=>c.key==='profile-and-model')?.evidence.some(e=>e.digest===botCanonicalDigest(profiles)))
        throw Error('受理期间原冻结作者资格已变化');
      const projectReads=this.captureProjectReads(plan.document,context.directory.actual);
      const usesGit=planTasks(plan.document).some(({task})=>gitTask(task));
      const originalGit=usesGit?this.d.nativeAuthor?.inputs.sourceBeforeLaunch(context.directory.actual.path):undefined;
      // Compare the new local read-only observation to the actual accepted
      // preflight receipt before registering any new scope.
      if(projectReads&&!frozen.proof.checks.find(c=>c.key==='enforced-access')?.evidence.some(e=>e.digest===botCanonicalDigest({policy:documentWorkPolicyId,profiles,projectReads})))throw Error('接受期间原批准项目提交或文件摘要漂移');
      if(usesGit&&(!originalGit||!frozen.proof.checks.find(c=>c.key==='resources')?.evidence.some(e=>e.digest===botCanonicalDigest({lead:lead.receipt,directory:context.directory.actual,originalGit}))))
        throw Error('受理期间原登记软件项目的 Git 基线已变化');
      const grant=grantSchema.parse({policy:documentWorkPolicyId,workId:context.input.workId,runId,snapshotId,planId:plan.id,planDigest:plan.digest,
        lead:{taskId:owner.task_id,memberId:member.id,revisionId:owner.instance_revision_id,receipt:lead.receipt},registered:context.directory.actual,profiles,
        ...(projectReads?{projectReads}:{}),...(originalGit?{originalGit}:{})});
      workEvent(this.db,grant.workId,grant.runId,'private-document-launch-authority','host',runId,{grant,digest:botCanonicalDigest(grant)},this.now());
    },
  };
  private grant(runId:string,workId:string){
    const rows=this.db.prepare("SELECT id,authority,payload_json FROM bot_work_events WHERE work_id=? AND work_run_id=? AND kind='private-document-launch-authority' AND causation_id=?").all(workId,runId,runId);
    if(rows.length!==1)throw Error('原正式 Work 缺唯一实际私有资料准入意图');
    const event=z.object({id:z.string(),authority:z.literal('host'),payload_json:z.string()}).parse(rows[0]),{grant,digest}=z.object({grant:grantSchema,digest:botDigestSchema}).strict().parse(JSON.parse(event.payload_json));
    if(grant.workId!==workId||grant.runId!==runId||botCanonicalDigest(grant)!==digest||!this.db.prepare('SELECT 1 FROM bot_work_runs WHERE id=? AND work_id=? AND snapshot_id=?').get(runId,workId,grant.snapshotId))throw Error('原正式私有资料准入身份或摘要不符');
    return {grant,receipt:{id:event.id,digest}};
  }
  softwareBaseline(row:ExecutionAttemptRow,registered:Grant['registered']){
    const {grant}=this.grant(row.work_run_id,row.work_id);
    if(!grant.originalGit||!this.d.nativeAuthor||!same(grant.registered,registered)||grant.planId!==row.plan_revision_id)
      throw Error('当前独立复现缺原正式受理的 Git 基线');
    return this.d.nativeAuthor.inputs.softwareBaseline(registered,grant.originalGit);
  }
  private permittedProfile(grant:Grant,memberId:string,model:Model,requiresAuthor=false){
    const original=grant.profiles.find(p=>p.memberId===memberId);
    const current=this.profile(model);
    if(!original||!same(original.model,model)||!same(proofIdentity(original.proof),proofIdentity(current)))throw Error('原已受理成员的冻结实际 Profile/运行配置未核或已变化');
    if(!requiresAuthor)return {profile:current};
    const author=this.authorProfile(model,current);
    if(!original.author)throw Error('冻结原作者的文件资格已变化');
    if(same(original.author,author))return {profile:current};
    if(!this.d.nativeAuthor?.profiles.canRenewAuthorFileProof(model,original.proof,original.author))throw Error('冻结原作者的文件资格已变化');
    return {profile:current,renewedAuthor:{memberId,original:original.author,current:author}};
  }
  private currentPlan(runId:string,workId:string,grant:Grant,recheckRequiredMethod=false){
    const cur=this.d.plans.hostRun(runId),frozen=this.d.actors.snapshot(runId,workId);
    if(cur.run.work_id!==workId||cur.run.ended_at!==null||!cur.plan.document||
      !same(frozen.plan,{id:grant.planId,digest:grant.planDigest})||!same(frozen.directory.actual,grant.registered)||
      !same(this.registered(cur.run.project_id,cur.work.row.directory_id),grant.registered))throw Error('原正式私有资料 Work 作用域已变化');
    if(cur.work.origin.kind==='task'){
      const lead=this.leadLocation({work_id:grant.workId,task_id:grant.lead.taskId,instance_id:grant.lead.memberId,instance_revision_id:grant.lead.revisionId},
        cur.work.origin,cur.run.project_id,cur.work.row.directory_id);
      if(!same(lead.receipt,grant.lead.receipt))throw Error('原正式工作负责人目录凭据已变化');
    }
    const tasks=planTasks(cur.plan.document);
    if(recheckRequiredMethod){
      if(!requiredMethodBlock(this.db,cur.run.work_id,cur.run.id))throw Error('原 Work 缺必需方法中断回执');
      for(const {task} of tasks)for(const method of task.methods)
        this.d.methods.recheckFrozenRegistration(method.capabilityId,method.packageDigest);
    }
    this.supportedPlan(cur.plan.document,frozen.team.ruleRevision.rules,true,(nodeKey,task)=>this.frozenBaselineKeys(grant,cur.plan.id,nodeKey,task),
      (nodeKey,error)=>recordRequiredMethodBlock(this.db,cur.run.work_id,cur.run.id,cur.plan.id,
        {nodeKey,capabilityId:error.capabilityId,packageDigest:error.packageDigest},Date.now()));
    this.verifyProjectReads(cur.plan.document,grant);
    const selected=new Set([frozen.team.leadInstanceId,...tasks.map(t=>t.task.ownerInstanceId)]);
    const authors=new Set(tasks.filter(({task})=>authorTask(task)).map(({task})=>task.ownerInstanceId));
    const renewedAuthors=[];
    for(const memberId of selected){
      const m=frozen.team.allMemberBindings.find(m=>m.id===memberId);
      if(!m||m.state!=='active'||m.config.model.kind!=='profile')throw Error('当前计划成员不属于原冻结团队');
      if(grant.profiles.find(p=>p.memberId===m.id)?.revisionId!==m.revisionId)throw Error('原已受理成员版本不符');
      const {renewedAuthor}=this.permittedProfile(grant,m.id,m.config.model,authors.has(m.id));
      if(renewedAuthor)renewedAuthors.push(renewedAuthor);
    }
    return {cur,frozen,renewedAuthors};
  }
  private target(taskId:string){
    const owner=this.d.actors.hostBindingForTask(taskId);if(!owner)throw Error('当前任务没有真实 Work 成员绑定');
    const {binding,scope,model}=owner,work=this.d.works.hostWork({workId:scope.id,projectId:scope.project_id,teamId:scope.team_id});
    const task=this.d.store.task(taskId);if(!task||task.archived_at||task.project_id!==scope.project_id)throw Error('原实际任务归属不可核');
    const original=work.origin.kind==='task'&&work.origin.taskId===taskId&&binding.node_key===null;
    const assigned=binding.phase==='preparation'?this.db.prepare(
      "SELECT payload_json FROM bot_work_events WHERE work_id=? AND work_run_id IS NULL AND kind='preparation-materials-assigned' AND authority='host' AND json_extract(payload_json,'$.taskId')=?"
    ).pluck().all(binding.work_id,taskId):[];
    if(assigned.length>1)throw Error('准备成员存在冲突记录');
    const assignment=assigned.length?preparationJobSchema.parse(JSON.parse(z.string().parse(assigned[0]))):undefined;
    let profile=this.profile(model),grant:Grant|null=null,attempt:ExecutionAttemptRow|null=null,worktreeId:string|undefined,integration=false,
      root:{path:string;identity:string;device:string;inode:string},workDirectory:ManagedTaskWorkDirectory|undefined;
    this.checkTaskSelection(taskId,model,profile.driverId,original);
    if(binding.work_run_id){
      grant=this.grant(binding.work_run_id,binding.work_id).grant;this.currentPlan(binding.work_run_id,binding.work_id,grant);
      profile=this.permittedProfile(grant,binding.instance_id,model).profile;
    }else this.registered(scope.project_id,work.row.directory_id);
    if(binding.node_key!==null){
      if(!grant||!binding.work_run_id)throw Error('正式成员未绑定原 Work');
      attempt=this.d.attempts.latestForNode(binding.work_run_id,binding.node_key);
      if(!attempt||attempt.agent_task_id!==taskId||attempt.member_id!==binding.instance_id||attempt.member_revision_id!==binding.instance_revision_id||
        !attempt.delegation_id||!['dispatched','active'].includes(attempt.state))throw Error('当前成员未绑定真实私有尝试');
      const {node}=this.d.plans.hostNode(binding.work_run_id,binding.node_key);
      if(node.row.contract_digest!==attempt.contract_digest)throw Error('原私有尝试当前合同变化');
      // currentPlan above has checked the complete frozen task and review contract.
      if(gitTask(node.contract.task)){
        integration=!!node.contract.task.integration;
        if(!integration)this.permittedProfile(grant,binding.instance_id,model,true);
        if(!grant.originalGit)throw Error('原 Git 执行缺冻结项目 Git 基线');
        const records=z.array(z.object({workspace_id:z.string(),path:z.string()})).length(1).parse(this.db.prepare(
          "SELECT workspace_id,path FROM agent_workspaces WHERE child_task_id=? AND kind='git_worktree' AND state='ready' LIMIT 2").all(taskId));
        const physical=registeredPhysical(records[0].path);
        if(physical.path!==records[0].path||physical.path!==task.cwd||physical.path===grant.registered.path)throw Error('原实际作者工作副本不可核');
        root={...physical,identity:directoryIdentity(physical.path,[physical.path]).identity};
        worktreeId=records[0].workspace_id;
      }else{
        root=this.d.privateWorkspaces.current(attempt);
        if(Number(lstatSync(root.path).mode)&0o077)throw Error('原私有成员目录权限变化');
      }
    }else if(assignment){
      const team=this.d.teams.getTeam({projectId:scope.project_id,teamId:scope.team_id});
      const lead=this.d.actors.hostBindingForTask(assignment.source.taskId)?.binding;
      if(original||grant||work.row.state!=='draft'||assignment.workId!==work.row.id||
        assignment.memberId!==binding.instance_id||assignment.memberRevisionId!==binding.instance_revision_id||
        !lead||lead.id!==assignment.source.bindingId||lead.work_id!==work.row.id||lead.phase!=='preparation'||
        lead.instance_id!==team.leadInstanceId||lead.instance_id===binding.instance_id||
        assignment.requirementRevisionId!==work.requirement.id||assignment.requirementDigest!==work.requirement.digest)
        throw Error('原准备交接、成员或需求版本已变化');
      const dir=this.d.privateLeads.current({workId:binding.work_id,taskId,memberId:binding.instance_id,
        revisionId:binding.instance_revision_id},true);
      if(dir.source||assignment.qualification!==botCanonicalDigest(this.specialistProof(profile,
        this.registered(scope.project_id,work.row.directory_id),dir.methods)))throw Error('准备成员资格或实际目录已变化');
      root=dir;
    }else{
      const lead=this.leadLocation(binding,work.origin,scope.project_id,work.row.directory_id);
      if(grant&&(grant.lead.taskId!==taskId||grant.lead.memberId!==binding.instance_id||grant.lead.revisionId!==binding.instance_revision_id||!same(grant.lead.receipt,lead.receipt)))
        throw Error('原冻结领导工作区变化');
      root=lead;
      if(original&&lead.source)workDirectory={workId:binding.work_id,bindingId:binding.id,source:lead.source,
        execution:{path:lead.path,device:lead.device,inode:lead.inode},receiptDigest:lead.receipt.digest};
    }
    if(!workDirectory&&task.cwd!==root.path)throw Error('原任务实际 cwd 与独立物理资料范围不符');
    const native:NativeHostOnlyScope={model,root:root.path,device:root.device,inode:root.inode};
    const supplement=!!worktreeId&&attempt?.reason==='missing-output-supplement';
    if(supplement&&(!attempt||integration||this.d.nativeAuthor?.git.supplementCandidate?.(attempt)?.workspaceId!==worktreeId))
      throw Error('原补交 Git 候选已变化或未获授权');
    return {owner,attempt,profile,root,native,grant,assignment,workDirectory,worktreeId,integration,supplement,writer:!!worktreeId&&!integration&&!supplement};
  }
  privateWorkDirectory(taskId:string){
    const owner=this.d.actors.hostBindingForTask(taskId);
    if(!owner||!this.db.prepare('SELECT 1 FROM bot_works WHERE id=? AND source_task_id=?').get(owner.binding.work_id,taskId))return undefined;
    return this.target(taskId).workDirectory;
  }
  isPrivateTask(taskId:string){try{return !this.target(taskId).writer;}catch{return false;}}
  private authorPermit(t:ReturnType<NativeDocumentWorkRuntime['target']>,observation:ManagedLaunchObservation,prepared:ManagedNativeGitPreparation){
    const grant=t.grant,source=grant?.originalGit,authority=this.d.nativeAuthor;
    if(!authority||!grant||!source||!t.writer||prepared.workspaceId!==t.worktreeId||prepared.taskId!==t.owner.binding.task_id||prepared.attemptId!==t.attempt?.id||
      prepared.workRunId!==grant.runId||prepared.contractDigest!==t.attempt.contract_digest||!same(source.common,prepared.sharedGit))
      throw Error('原生作者启动不属于冻结工作副本或 Git 基线');
    assertManagedNativeGitCheckout(prepared,t.root.path);
    authority.inputs.assertAuthorBase(t.attempt,grant.registered.path,source,prepared.sourceHead);
    return authority.git.projectLaunch(prepared,observation).permit;
  }
  private runCapability(t:ReturnType<NativeDocumentWorkRuntime['target']>,spec:ManagedContextSpec,taskId:string,runId:string){
    if(!t.writer)return this.d.profiles.currentHostOnlyRun(t.native,spec,taskId,runId);
    const permit=this.d.runs.active(runId)?.managedContext?.nativeGitAuthor;
    return permit?this.d.nativeAuthor?.profiles.currentGitAuthorRun(t.native,spec,taskId,runId,permit):null;
  }
  private active(actor:ActualBotActor,spec?:ManagedContextSpec){
    const t=this.target(actor.taskId),b=t.owner.binding,run=this.d.runs.active(actor.runId);
    if(b.id!==actor.bindingId||b.instance_id!==actor.memberId||b.instance_revision_id!==actor.memberRevisionId||b.work_id!==actor.workId||
      b.work_run_id!==actor.workRunId||b.phase!==actor.phase||b.node_key!==actor.nodeKey||!run||run.taskId!==actor.taskId||run.turnId!==actor.turnId||
      run.bindingId!==actor.nativeBindingId||run.generation!==actor.generation||!run.managedContext)throw Error('当前实际原生成员、回合或冻结角色不符');
    const capability=this.runCapability(t,spec??run.managedContext.spec,actor.taskId,actor.runId);
    if(!capability)throw Error('当前实际原生宿主专用请求资格不可核');
    return {...t,capability};
  }
  private missingOutputPrior(row:ExecutionAttemptRow){
    if(row.state!=='completed'||!row.delegation_id||!row.agent_attempt_id||!row.agent_task_id||row.settled_at===null)
      throw Error('补证仅限已安全终态的原实际委派成员');
    const {grant}=this.grant(row.work_run_id,row.work_id),{frozen}=this.currentPlan(row.work_run_id,row.work_id,grant);
    const node=this.d.plans.hostNode(row.work_run_id,row.node_key).node,member=frozen.team.allMemberBindings.find(m=>m.id===row.member_id);
    const task=node.contract.task;
    if(!member||member.state!=='active'||member.revisionId!==row.member_revision_id||member.config.model.kind!=='profile'||node.row.contract_digest!==row.contract_digest||
      node.row.instance_id!==row.member_id||task.integration||task.outputs.some(o=>o.template.kind==='review')||
      node.contract.checks.some(c=>botPlanNodeKey(c.reviewer)===row.node_key))
      throw Error('原补证成员、合同或成果类型不符');
    const git=authorTask(task);
    if(git){
      if(task.outputs.length!==1||!this.d.nativeAuthor?.git.retainedCandidate?.(row))
        throw Error('补交只允许能核实的原作者单一 Git 成果');
    }else if(!privateDocuments(task)||task.outputs.some(o=>o.template.kind==='implementation'))
      throw Error('原补证只允许当前已核宿主专用私有文档合同，不新增软件/原生文件权限');
    this.permittedProfile(grant,member.id,member.config.model,git);this.taskContract(task,true);
    return task;
  }
  private dispatchContract(actor:ActualBotActor,row:ExecutionAttemptRow,direct:boolean){
    const t=this.active(actor);
    if(!t.grant||actor.phase!=='accepted'||actor.nodeKey!==null||row.work_run_id!==actor.workRunId||row.work_id!==actor.workId||row.source_actor_id!==actor.bindingId||
      row.source_task_id!==actor.taskId||row.source_run_id!==actor.runId||row.source_turn_id!==actor.turnId||direct!==(row.member_id===actor.memberId))
      throw Error('原派发来源或正式私有资料工作归属不符');
    const cur=this.d.plans.hostNode(row.work_run_id,row.node_key),member=this.d.actors.snapshot(row.work_run_id,row.work_id).team.allMemberBindings.find(m=>m.id===row.member_id);
    if(!member||member.state!=='active'||member.config.model.kind!=='profile'||member.revisionId!==row.member_revision_id||
      cur.node.row.instance_id!==member.id||cur.node.row.contract_digest!==row.contract_digest)throw Error('原派发不是当前冻结成员合同');
    const nativeAuthor=authorTask(cur.node.contract.task);
    if(gitTask(cur.node.contract.task)){
      const source=t.grant.originalGit,authority=this.d.nativeAuthor;
      if(direct||!source||!authority)throw Error('原 Git 执行须从已受理的项目基线领取独立工作副本');
      authority.inputs.assertAuthorBase(row,t.grant.registered.path,source);
    }
    this.permittedProfile(t.grant,member.id,member.config.model,nativeAuthor);
    if(row.reason==='missing-output-supplement'){
      const previous=row.previous_attempt_id?this.d.attempts.row(row.previous_attempt_id):null;
      if(direct||!previous||previous.node_key!==row.node_key||previous.work_run_id!==row.work_run_id||previous.member_id!==row.member_id||previous.member_revision_id!==row.member_revision_id||
        previous.contract_digest!==row.contract_digest||previous.input_digest!==row.input_digest)throw Error('补证不是原已核同任务合同');
      if(!authorTask(this.missingOutputPrior(previous))){
        try{this.d.privateWorkspaces.current(row);}catch{this.d.privateWorkspaces.current(previous);}
      }
    }
    // A direct logical node uses the already admitted current native
    // turn; only a distinct member dispatch needs capacity for a new turn.
    this.budget(row.work_id,!direct,undefined,row.work_run_id);return cur.node.contract.task;
  }
  readonly context:QualifiedNativeRuntime['context']={
    capabilityForLaunch:(taskId,executable,spec,observation,nativeGitPreparation)=>{try{
      if(executable.path!==observation.executablePath||executable.version!==observation.version)return null;
      const t=this.target(taskId);
      if(!nativeGitPreparation)return t.writer?null:this.d.profiles.capabilityForHostOnly(t.native,spec,observation);
      const permit=this.authorPermit(t,observation,nativeGitPreparation);
      return permit?this.d.nativeAuthor?.profiles.capabilityForGitAuthor(t.native,spec,observation,permit)??null:null;
    }catch{return null;}},
    nativeGitAuthorForLaunch:(taskId,_spec,observation,nativeGitPreparation)=>this.authorPermit(this.target(taskId),observation,nativeGitPreparation),
    verifyEffectiveLaunch:(taskId,spec,cap,obs,options,nativeGitPreparation)=>{try{
      const t=this.target(taskId);
      if(nativeGitPreparation){
        const permit=this.authorPermit(t,obs.target,nativeGitPreparation);
        return !!permit&&this.d.nativeAuthor?.profiles.verifyGitAuthorProjection(t.native,t.owner.scope.project_id,id=>id===taskId,managedHostToolNames,spec,cap,obs,options,permit)===true;
      }
      if(t.writer)return false;
      return this.d.profiles.verifyHostOnlyProjection(t.native,t.owner.scope.project_id,id=>id===taskId,managedHostToolNames,spec,cap,obs,options);
    }catch{return false;}},
    managedToolsForLaunch:taskId=>{try{this.target(taskId);return managedHostToolNames;}catch{return undefined;}},
    verifyIssue:(taskId,spec,runId)=>{try{return !!this.runCapability(this.target(taskId),spec,taskId,runId);}catch{return false;}},
    currentCapability:(actor,spec)=>{try{return this.active(actor,spec).capability;}catch{return null;}},
    authorize:(actor,action)=>{try{
      const t=this.active(actor);
      if(actor.phase==='accepted'&&actor.nodeKey!==null&&this.d.attempts.hostCurrentAttempt(actor)?.row.reason==='missing-output-supplement'){
        if(t.supplement&&action==='verify-software')return this.d.softwareEvidence?.canVerify(actor)===true;
        return ['read-current','read-input','submit-artifact','verify-document','register-evidence'].includes(action);
      }
      if(['read-current','read-input','read-memory'].includes(action))return true;
      if(actor.phase==='preparation'){
        if(actor.nodeKey!==null||actor.workRunId)return false;
        if(t.assignment)return action==='preparation-note'?isPreparationTurn(this.d.store,t.assignment,actor.turnId):
          t.assignment.turnId===actor.turnId&&action==='submit-materials';
        if(action==='submit-plan')return true;
        if(action!=='prepare-materials'&&action!=='prepare-confirmation')return false;
        const scope={projectId:actor.projectId,teamId:actor.teamId};
        return this.d.teams.getTeam(scope).leadInstanceId===actor.memberId&&
          this.d.works.hostWork({...scope,workId:actor.workId}).row.state==='draft';
      }
      if(actor.phase!=='accepted'||!actor.workRunId)return false;
      if(action==='native-author-effect')return t.writer;
      if(action==='integrate-git')return t.integration;
      if(action==='observe-code-review')return !!this.d.attempts.hostCurrentAttempt(actor);
      if(action==='verify-software')return this.d.softwareEvidence?.canVerify(actor)===true;
      if(action==='propose-memory')return true; // original memory source remains verified by its service
      if(actor.nodeKey!==null)return ['submit-artifact','propose-handoff','verify-document','register-evidence','submit-review'].includes(action);
      return ['submit-plan','apply-plan','prepare-attempt','prepare-reattempt','dispatch','read-dispatch-receipt','request-delivery','publish-memory','submit-artifact','verify-document','register-evidence','submit-review'].includes(action);
    }catch{return false;}},
    dispatchAllowed:(actor,row,direct)=>{try{this.dispatchContract(actor,row,direct);return true;}catch{return false;}},
    reattempt: (row, reason) => {
      if (reason === 'verification-retry') return this.d.softwareEvidence?.canRetryBlockedEnvironment(row) === true;
      try {
        if (reason !== 'missing-output-supplement') return false;
        if(!authorTask(this.missingOutputPrior(row)))this.d.privateWorkspaces.current(row);
        return true;
      } catch {
        return false;
      }
    },
    planRevisionAllowed:(actor,ref)=>{try{
      const t=this.active(actor);
      const grant=t.grant;
      if(!grant||actor.phase!=='accepted'||actor.nodeKey!==null||!actor.workRunId)return false;
      const head=this.d.plans.getCurrentPlan({projectId:actor.projectId,teamId:actor.teamId,workId:actor.workId}).candidate;
      if(!head?.document||head.id!==ref.id||head.digest!==ref.digest||head.state!=='validated')return false;
      const frozen=this.d.actors.snapshot(actor.workRunId,actor.workId);
      this.supportedPlan(head.document,frozen.team.ruleRevision.rules,true,(nodeKey,task)=>this.frozenBaselineKeys(grant,head.id,nodeKey,task));
      this.verifyProjectReads(head.document,grant);
      for(const m of this.selected(head.document,frozen.team.leadInstanceId,frozen.team.allMemberBindings))
        this.permittedProfile(grant,m.memberId,m.model,!!m.author);
      return true;
    }catch{return false;}},
    // This is a frozen Work obligation. It grants neither a new lead tool
    // call nor access to the author's checkout. The reviewer has to qualify
    // for its own real private launch and each of its subsequent actions.
    hostReviewAllowed:(runId,key,leadTaskId)=>{
      const {grant,owner}=this.target(leadTaskId);
      if(!grant||grant.runId!==runId||grant.lead.taskId!==leadTaskId||owner.binding.node_key!==null)return false;
      const {node,run}=this.d.plans.hostNode(runId,key),task=node.contract.task;
      if(run.state!=='running'||run.ended_at!==null||!privateDocuments(task)||task.integration||
         !task.outputs.length||task.outputs.some(o=>o.purpose!=='review-evidence'||o.template.kind!=='review')||
         !node.contract.checks.some(c=>botPlanNodeKey(c.reviewer)===key))return false;
      const member=this.d.actors.snapshot(runId,run.work_id).team.allMemberBindings.find(m=>m.id===node.row.instance_id);
      if(member?.state!=='active'||member.id===grant.lead.memberId||member.config.model.kind!=='profile')return false;
      this.permittedProfile(grant,member.id,member.config.model);
      this.budget(run.work_id,true,revision=>{
        // Automatic review can stop before creating either an attempt or a queue row.
        if(node.row.state!=='pending')return;
        const cause=botCanonicalDigest({plan:run.current_plan_revision_id,key,revision});
        this.db.transaction(()=>{
          if(!this.db.prepare("SELECT 1 FROM bot_work_events WHERE work_run_id=? AND kind='review-turn-limit' AND causation_id=?").get(runId,cause))
            workEvent(this.db,run.work_id,run.id,'review-turn-limit','host',cause,{plan:run.current_plan_revision_id,key,revision},this.now());
        }).immediate();
      },run.id);
      return true;
    },
    hostOnlyReadTarget:(actor,row)=>{try{return this.dispatchContract(actor,row,false).access.mode!=='write';}catch{return false;}},
    projectInputs:(actor,row)=>{
      const t=this.active(actor);
      if(!t.grant||actor.workRunId!==row.work_run_id||actor.workId!==row.work_id||actor.memberId!==row.member_id||actor.taskId!==row.agent_task_id||
        (actor.nodeKey!==null&&actor.nodeKey!==row.node_key))throw Error('当前项目资料不是原实际成员尝试');
      const node=this.d.plans.hostNode(row.work_run_id,row.node_key).node;
      if(node.row.contract_digest!==row.contract_digest)throw Error('当前项目资料合同已变化');
      if(!projectSnapshotReadAccess(node.contract.task.access))return [];
      if(!this.d.projectInputs||!t.grant.projectReads)throw Error('原确切项目只读权限未核');
      return this.d.projectInputs.inputs(t.grant.projectReads,row.node_key,node.contract.task.access.paths.map(p=>p.path));
    },
    // Actual attempt terminal/rework authority is installed at the common
    // M14 lifecycle service, not inferred from this profile proof.
    terminal:()=>false,
  };
  private drained(input:BotAdmissionRequest,proof:BotAdmissionProof,runId:string|null,receiptId:string){
    const none=runId===null,terminal=originalM14TurnTerminal(this.d.store,input.taskId,input.turnId)??(none?originalM14NeverIssued(this.d.store,input.taskId,input.turnId):null);
    const writer=proof.kind==='isolated-worktree',interrupted=writer&&terminal?.turn.status==='unknown';
    if(!terminal||terminal.receiptId!==receiptId||terminal.turn.run_id!==runId||(!writer&&proof.kind!=='private-documents')||proof.actualQueueId||
      writer!==!!proof.resourceIdentity||writer&&!input.attemptId||
      (!interrupted&&hasUnclosedNativeGitWorker(this.db,{taskId:input.taskId})))
      throw Error('原 M14 回合或专用工作区排空收据不可核');
    const admission=z.object({id:z.string(),budget_operation_id:z.string(),resource_proof_digest:botDigestSchema,owner_epoch:z.string()}).parse(this.db.prepare("SELECT id,budget_operation_id,resource_proof_digest,owner_epoch FROM bot_admissions WHERE task_id=? AND turn_id=? AND work_id=? AND member_id=? AND run_id IS ? AND state IN ('claimed','unknown')").get(input.taskId,input.turnId,input.workId,input.memberId,runId));
    if(admission.resource_proof_digest!==botCanonicalDigest(proof)||this.d.store.pendingRequests(input.taskId).length||this.d.businessBusy(input.taskId))
      throw Error('原成员/业务调用或资源证明未收口');
    if(writer){
      const {path}=z.object({path:z.string()}).parse(this.db.prepare("SELECT path FROM agent_workspaces WHERE child_task_id=? AND kind='git_worktree' AND state='ready'").get(input.taskId));
      if(directoryIdentity(path,[path]).identity!==proof.resourceIdentity)throw Error('原 Git 作者工作副本的物理身份已变化');
    }
    if(none){
      const issued=this.db.prepare("SELECT 1 FROM bot_work_events WHERE work_id=? AND kind='native-turn-issue-authorized' AND causation_id=?").get(input.workId,admission.id);
      if(issued||terminal.turn.native_turn_id!==null||terminal.turn.started_at!==null||!['accepted','failed','canceled'].includes(terminal.turn.status)||
        this.db.prepare("SELECT 1 FROM bot_budget_operations WHERE id=? AND issued_at IS NOT NULL").get(admission.budget_operation_id)||
        this.db.prepare("SELECT 1 FROM agent_events WHERE task_id=? AND event_type IN ('turn.dispatching','turn.started') AND json_extract(payload,'$.turnId')=?").get(input.taskId,input.turnId))
        throw Error('原实际请求是否曾发行尚不可核');
    }else{
      if(!terminal.turn.native_turn_id||!terminal.turn.started_at||
        !this.db.prepare("SELECT 1 FROM bot_work_events WHERE work_id=? AND kind='native-turn-issue-authorized' AND causation_id=? AND json_extract(payload_json,'$.actualRunId')=? AND json_extract(payload_json,'$.actualTurnId')=?").get(input.workId,admission.id,runId,input.turnId))
        throw Error('原实际发行/终态身份不可核');
    }
    const all=z.array(z.object({run_id:z.string(),state:z.string(),ended_at:z.string().nullable()})).parse(this.db.prepare('SELECT run_id,state,ended_at FROM capability_runs WHERE task_id=?').all(input.taskId));
    const actual=none?all.filter(r=>r.ended_at===null||!['stopped','failed'].includes(r.state)):all.filter(r=>r.run_id===runId);
    if(!none&&actual.length!==1)throw Error('原实际运行不存在');
    for(const r of actual){
      const active=this.d.runs.active(r.run_id),processes=z.array(z.object({kind:z.string(),state:z.string()})).parse(this.db.prepare('SELECT kind,state FROM capability_run_processes WHERE run_id=?').all(r.run_id));
      // nativeBusy includes the very worker whose final receipt we must
      // verify below. No in-memory run can participate in restart recovery.
      if((interrupted?!!active:this.d.runs.nativeBusy(r.run_id))||this.db.prepare("SELECT 1 FROM capability_run_activities WHERE run_id=? AND state='active'").get(r.run_id)||
        this.db.prepare("SELECT 1 FROM application_invocations WHERE run_id=? AND ended_at IS NULL").get(r.run_id))throw Error('原实际原生或业务活动仍在途');
      if(active){
        if(!['preparing','prepared','active'].includes(r.state)||input.attemptId||active.taskId!==input.taskId||active.closing||active.turnId||!active.readOnly||!active.managedContext||!active.managedEffectiveLaunch||
          processes.some(p=>!['cli','bridge'].includes(p.kind)||!['active','exited','canceled'].includes(p.state)))throw Error('原实际成员执行器或后代未安全结束');
      }else if(!r.ended_at||!['stopped','failed'].includes(r.state)||processes.some(p=>!['exited','canceled'].includes(p.state)))throw Error('原实际进程退出不可核');
    }
    // Orphan active activities/processes in earlier runs are not ignored.
    if(this.db.prepare("SELECT 1 FROM capability_run_processes p JOIN capability_runs r ON r.run_id=p.run_id WHERE r.task_id=? AND r.ended_at IS NOT NULL AND p.state NOT IN ('canceled','exited')").get(input.taskId)||
      this.db.prepare("SELECT 1 FROM capability_run_activities a JOIN capability_runs r ON r.run_id=a.run_id WHERE r.task_id=? AND a.state='active'").get(input.taskId))throw Error('原任务仍有未核的历史活动');
    let unknownPrivateDrain:BotAdmissionDrain['unknownPrivateDrain'];
    if(terminal.turn.status==='unknown'){
      // An unresolved issued result stays unresolved. Only an exact previous
      // delegated private actor, positively drained by the native owner
      // observer, can relinquish its physical slot for independent work.
      if(!runId||!input.attemptId||!input.workRunId||terminal.turn.source_kind!=='delegation'||terminal.turn.error_code!=='HOST_RESTARTED')throw Error('原实际结果仍未知，暂无可核私有排空');
      const attempt=this.d.attempts.row(input.attemptId);
      if(attempt.work_id!==input.workId||attempt.work_run_id!==input.workRunId||attempt.member_id!==input.memberId||attempt.agent_task_id!==input.taskId||
        (attempt.agent_run_id!==null&&attempt.agent_run_id!==runId)||(attempt.agent_turn_id!==null&&attempt.agent_turn_id!==input.turnId)||
        !attempt.delegation_id||!attempt.agent_attempt_id||!this.db.prepare('SELECT 1 FROM agent_delegation_attempts a JOIN agent_delegations d ON a.delegation_id=d.delegation_id WHERE a.attempt_id=? AND a.delegation_id=? AND a.child_turn_id=? AND d.child_task_id=?')
          .get(attempt.agent_attempt_id,attempt.delegation_id,input.turnId,input.taskId))throw Error('原未知子任务的实际 M14 身份不可核');
      const budget=z.object({usage_json:z.string(),usage_digest:botDigestSchema}).optional().parse(this.db.prepare("SELECT usage_json,usage_digest FROM bot_budget_operations WHERE id=? AND work_id=? AND work_run_id=? AND attempt_id=? AND task_id=? AND turn_id=? AND state='unknown' AND issued_at IS NOT NULL AND settled_at IS NULL")
        .get(admission.budget_operation_id,input.workId,input.workRunId,input.attemptId,input.taskId,input.turnId));
      const usage=budget?botBudgetUsageProofSchema.parse(JSON.parse(budget.usage_json)):null;
      if(!budget||!usage||usage.outcome!=='unknown'||usage.originalReceiptId!==terminal.receiptId||usage.originalDigest!==terminal.digest||botCanonicalDigest(usage)!==budget.usage_digest)
        throw Error('原未知实际发行及预算收据不可核');
      const observed=this.d.runs.observeStoppedPreviousNativeOwner(runId,input.taskId);
      if(!observed||observed.ownerInstanceId!==admission.owner_epoch)throw Error('原未知结果的实际进程/独立资源尚未核证排空');
      unknownPrivateDrain=observed;
      if(writer){
        // Only the supervisor's original exit and a complete unpublished
        // draft permit relinquishing the member. Never replay this turn.
        if(!this.db.prepare(`SELECT 1 FROM bot_work_events WHERE work_id=? AND work_run_id=? AND causation_id=?
          AND authority='host' AND kind='native-git-author-worker-attached' AND json_type(payload_json,'$.receipt')='object'`)
          .get(input.workId,input.workRunId,input.attemptId))throw Error('旧作者缺独立退出凭据');
        const stopped=this.d.runs.observePreviousWriterProcesses({workId:input.workId,workRunId:input.workRunId,
          taskId:input.taskId,turnId:input.turnId,runId,attemptId:input.attemptId},admission.owner_epoch);
        if(!stopped?.verifiedExit)throw Error('原作者缺独立退出回执或仍有活动进程');
        const draft=this.d.nativeAuthor?.git.interruptedDraft?.(input.attemptId,stopped.workerId);
        if(!draft||draft.resourceIdentity!==proof.resourceIdentity||
          !this.db.prepare("SELECT 1 FROM agent_workspaces WHERE workspace_id=? AND child_task_id=? AND kind='git_worktree' AND state='ready'")
            .get(draft.workspaceId,input.taskId))throw Error('原作者工作副本或未发布草稿不一致');
        unknownPrivateDrain={...observed,writer:{workerId:stopped.workerId,workspaceId:draft.workspaceId,
          resourceIdentity:draft.resourceIdentity,draftDigest:botCanonicalDigest(draft),root:stopped.root,descendants:stopped.descendants}};
      }
    }
    return {originalReceiptId:receiptId,originalDigest:botCanonicalDigest({terminal:terminal.digest,admission:admission.id,resource:proof,actual,none,...(unknownPrivateDrain?{unknownPrivateDrain}: {})}),actualQueueReleased:true,nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true,
      ...(unknownPrivateDrain?{unknownPrivateDrain}: {})};
  }
  readonly resources:QualifiedNativeRuntime['resources']={
    inspect:(input,observed)=>{
      try{
        const t=this.target(input.taskId),b=t.owner.binding,m=t.owner.model;
        if(b.work_id!==input.workId||b.work_run_id!==input.workRunId||b.instance_id!==input.memberId||(t.attempt?.id??null)!==input.attemptId||
          m.profileId!==input.profileId||m.model!==input.model||m.effort!==input.effort||observed.projectId!==t.owner.scope.project_id||
          observed.cwd!==(t.workDirectory?.source.path??t.root.path))
          throw Error('当前真实私有资源或成员请求不属于原作用域');
        if(t.worktreeId){
          if(observed.worktree?.workspaceId!==t.worktreeId||observed.worktree.path!==t.root.path||!t.attempt||
            observed.worktree.repoRoot!==t.grant?.originalGit?.root)
            throw Error('当前实际 M14 工作副本与作者领取不符');
          const capability=t.writer?this.authorProfile(m,t.profile):{id:t.profile.id,digest:t.profile.digest};
          const authority=t.supplement?{supplement:capability}:t.integration?{integration:capability}:{author:capability};
          return {ready:true,proof:{id:capability.id,digest:botCanonicalDigest({...authority,work:input.workId,attempt:t.attempt.id,
              contract:t.attempt.contract_digest,workspace:t.worktreeId,root:t.root,repoRoot:observed.worktree.repoRoot}),
            kind:'isolated-worktree',allowedIdentity:t.root.identity,immutableInputs:true}};
        }
        if(observed.worktree)throw Error('原私有角色不能使用 Git 作者工作副本');
        const cap={policy:documentWorkPolicyId,proof:t.profile.id,digest:t.profile.digest,work:input.workId,member:input.memberId,
          revision:b.instance_revision_id,attempt:input.attemptId,contract:t.attempt?.contract_digest??null,root:{path:t.root.path,device:t.root.device,inode:t.root.inode},
          ...(t.workDirectory?{source:t.workDirectory.source,receiptDigest:t.workDirectory.receiptDigest}:{})};
        return {ready:true,proof:{id:t.profile.id,digest:botCanonicalDigest(cap),kind:'private-documents',allowedIdentity:t.root.identity,immutableInputs:true,
          ...(t.workDirectory?{privateCwd:t.root.path}:{})}};
      }catch(e){return {ready:false,reason:e instanceof Error?e.message:'实际私有资源不可核'};}
    },
    drain:(...args)=>this.drained(...args),
  };
  readonly control:NonNullable<QualifiedNativeRuntime['control']>={
    canContinue:(runId,recheckRequiredMethod,inspectWriter,writerOperationId)=>{try{
      const workId=botWorkIdSchema.parse(this.db.prepare('SELECT work_id FROM bot_work_runs WHERE id=?').pluck().get(runId)),g=this.grant(runId,workId);
      const {cur,renewedAuthors}=this.currentPlan(runId,workId,g.grant,recheckRequiredMethod),target=this.target(g.grant.lead.taskId),
        budget=this.budget(workId,true,undefined,runId,inspectWriter?writerOperationId:undefined);
      return {ready:true,proof:{receiptId:g.receipt.id,digest:botCanonicalDigest({grant:g.receipt,plan:cur.plan.digest,profile:target.profile,root:target.root.identity,budget,
        ...(renewedAuthors.length?{renewedAuthors}:{})})}};
    }catch(e){return {ready:false,reason:e instanceof Error?e.message:'冻结正式工作当前实际权限不可核'};}},
    // BotHostWorkRuntime verifies actual original terminal/delivery facts.
    verifyCancellation:()=>null,verifyDelivery:()=>null,
  };
  get evidence(){return this.d.documentEvidence;}
}
