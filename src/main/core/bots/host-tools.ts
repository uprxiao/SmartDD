import {isDeepStrictEqual} from 'node:util';
import type {BotPreparationService} from './preparation-service';
import {preparationNoteSchema,prepareConfirmationSchema,requestMaterialsSchema,submitMaterialsSchema} from './preparation-materials';
import type { BotMemoryService } from './memory-service';
import {botMemoryIdSchema,botMemoryRevisionIdSchema,botMemoryProposalIdSchema} from '@shared/bot-memory';
import { z } from 'zod';
import type { BridgeTool } from '@shared/application-bridge';
import { ApplicationError } from '@shared/applications';
import {botPlanRefSchema} from '@shared/bot-work';
import { botPlanDocumentSchema,botPlanNodeKey,botPlanSubmissionSchema } from '@shared/bot-plan';
import { botReserveAttemptSchema,botSubmitArtifactSchema,botRegisterEvidenceSchema,botSubmitReviewSchema,botObserveCodeChangeSchema,botVerifyDocumentSchema,botRunSoftwareCheckSchema,botReadSoftwareCheckReportSchema,botAttemptIdSchema,botResultReceiptIdSchema,botProposeHandoffSchema,botUpstreamReworkSchema } from '@shared/bot-execution';
import type { AgentHostTools } from '../applications/agent-host-tools';
import type { RunContext } from '../applications/run-registry';
import type { AgentRunService } from '../agent/agent-run-service';
import type { DelegationService } from '../agent/delegation-service';
import type { ActualBotActor,BotActorService } from './actor-service';
import { botActorContextIdentity,gitReviewExcerptInstruction,type BotContextRuntime } from './context-runtime';
import type { BotPlanService } from './plan-service';
import type { BotAttemptService } from './attempt-service';
import type { BotArtifactService } from './artifact-service';
import type { BotEvidenceService } from './evidence-service';
import type { BotQualityService } from './quality-service';
import type { BotHostWorkRuntime } from './work-runtime';
import {groupHostToolNames,type BotGroupConversationService} from './group-conversation';
import type { BotPrivateWorkspaceService } from './private-workspace';
import type {BotResultService} from './result-service';
import type {DocumentEvidenceAuthority} from './document-evidence-authority';
import type {SoftwareEvidenceAuthority} from './software-evidence-authority';
import type {CodeReviewEvidence} from './code-review-evidence';
import {gitIntegrationRequestSchema,type BotGitIntegrationService} from './git-integration-service';
import {privateHostCarrierAccess} from './project-snapshot-inputs';
import {botCanonicalDigest} from './content-store';

const readInputSchema=z.object({ref:z.string().min(1).max(512),offset:z.number().int().nonnegative().optional()}).strict();
const reuseInputSchema=z.object({ref:z.string().min(1).max(512),previousReceiptId:z.string().min(1).max(512),digest:z.string().regex(/^[0-9a-f]{64}$/)}).strict();
const memoryLookup=z.object({id:botMemoryIdSchema,revisionId:botMemoryRevisionIdSchema,digest:z.string().regex(/^[0-9a-f]{64}$/)}).strict();
const memoryPropose=z.object({id:botMemoryIdSchema,revisionId:botMemoryRevisionIdSchema,clientRequestId:z.string().min(1).max(256)}).strict();
const memoryApprove=z.object({proposalId:botMemoryProposalIdSchema,sourceRevisionId:botMemoryRevisionIdSchema,digest:z.string().regex(/^[0-9a-f]{64}$/)}).strict();
const attemptLookup=z.object({attemptId:botAttemptIdSchema}).strict();
const documentReceipt=z.object({attemptId:botAttemptIdSchema,clientRequestId:z.string().min(1).max(256)}).strict();
const operationList=z.object({before:z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional()}).strict();
const resultLookup=z.object({resultId:botResultReceiptIdSchema}).strict();
const resultPart=resultLookup.extend({ref:z.string().min(1).max(256),offset:z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)}).strict();
const deliveryRequest=z.object({clientRequestId:z.string().min(1).max(256),summary:z.string().min(1).max(64*1024).refine(s=>s.trim().length>0&&!s.includes('\0'))}).strict();
const planToolSchema=botPlanSubmissionSchema.extend({document:botPlanDocumentSchema});
const currentReserveSchema=botReserveAttemptSchema.partial({workRunId:true,contractDigest:true});
const reattemptSchema=currentReserveSchema.extend({
  previousId:botAttemptIdSchema,reason:z.enum(['transient-retry','business-rework','verified-resume','verification-retry','missing-output-supplement']),
  upstreamRework:botUpstreamReworkSchema.optional(),
});

// The model selects a stable node and supplies its professional instruction.
// After its required current read, bind omitted protocol fields to the actual
// host Work/plan. An explicitly supplied stale/different field still rejects.
// The common attempt service always receives its original strict contract.
export function resolveCurrentAttemptRequest(actor:ActualBotActor,plans:Pick<BotPlanService,'hostNode'>,input:z.input<typeof currentReserveSchema>){
  if(actor.phase!=='accepted'||!actor.workRunId||input.workRunId!==undefined&&input.workRunId!==actor.workRunId)
    throw Error('请求不属于当前实际正式 Work；不要猜测或切换 Run');
  const current=plans.hostNode(actor.workRunId,botPlanNodeKey(input.node));
  if(current.run.work_id!==actor.workId||input.contractDigest!==undefined&&input.contractDigest!==current.node.row.contract_digest)
    throw Error('指定 contractDigest 不是此节点的当前准确合同；重读当前入口后可仅提交 node 和 instruction，由宿主绑定准确值');
  return botReserveAttemptSchema.parse({...input,workRunId:actor.workRunId,contractDigest:current.node.row.contract_digest});
}
function tool<T extends z.ZodType>(name:string,description:string,schema:T,readOnlyHint:boolean):BridgeTool{
  const json=z.toJSONSchema(schema,{target:'draft-07',unrepresentable:'any'});
  return {name,description,inputSchema:{...json,type:'object'},outputSchema:{type:'object'},contractMajor:1,
    annotations:{readOnlyHint,destructiveHint:!readOnlyHint,idempotentHint:readOnlyHint,openWorldHint:false}};
}
const observerRounds='Python 独立观察器按冻结配方在一次操作内执行各轮。按同一原报告的 observation.runs 逐轮核对全量结果与进程回执，不为每轮另发请求或要求不同 operationRef。';
const managedTools=[
  tool('wy_work_memory_catalog','列出本实际成员获准且仍生效的本人私有及团队记忆摘要；不是权限或业务依据。',z.object({}).strict(),true),
  tool('wy_work_memory_read','读取获准当前确切记忆版本，不读取其他成员或旧的停止使用条目。',memoryLookup,true),
  tool('wy_work_memory_propose','明确提交本人私有记忆的当前版本共享建议，不直接发布。',memoryPropose,false),
  tool('wy_work_memory_pending','仅列当前有权负责人获准复核的已验证非敏感普通经验共享建议。',z.object({}).strict(),true),
  tool('wy_work_memory_approve','复核并仅批准当前精确普通经验建议；重要规则、偏好和敏感共享仍需用户明确批准。',memoryApprove,false),
  tool('wy_work_context','开启一次当前读取周期：1) 调用本工具一次；2) 按返回的 required 清单逐件完整读取。仅 reuseCandidate=true 且持有原全文回执时可尝试 wy_work_reuse_input，复用失败时重新全文读取；3) 直接调用一个受控业务动作。即使交接未变，再次调用本工具也会重置本周期读取记录，不要在步骤2与3之间重复调用它。动作后再开启新周期；required=false 附属资料按需。',z.object({}).strict(),true),
  tool('wy_work_input','按 ref 读取当前授权输入的不可变原字节。从 offset=0 开始，仅当成功返回的 nextOffset 是严格递增的整数时翻页，null 表示读完。遇到错误、缺少 nextOffset 或偏移未前进，立即停止循环并检查错误指引，禁止重复请求原页。文本资料有 text 时直接使用其中准确 UTF-8 原文，不要猜测或手工解码 base64；base64 是同页精确字节的无损编码，非文本时仅返回该编码。不可指定文件路径。',readInputSchema,true),
  tool('wy_work_reuse_input','仅在同一实际原生绑定、当前版本和授权均不变且有完整原读取回执时，核当前字节摘要并登记显式复用；不返回全文。',reuseInputSchema,true),
  tool('wy_work_prepare_materials','仅当前未确认需求的负责人可按需交接给具有指定职责的独立准备成员。提交原需求和成员版本、所需模板及任务说明，保持原请求键。',requestMaterialsSchema,false),
  tool('wy_work_prepare_confirmation','仅原负责人将当前提议和验收条件保存为新的待确认稿。使用原需求版本并引用当版全部材料摘要，保持用户的原始附件。不能代替用户确认或开工。',prepareConfirmationSchema,false),
  tool('wy_work_preparation_note','在当前准备工作中向另一位已受委派的成员发出专业补问、答复原问题或交接本人的建议稿。答复时使用原问题的 replyTo。用户业务决策由原负责人确认。',preparationNoteSchema,false),
  tool('wy_work_submit_materials','仅交接单指定的准备成员提交本版需求或原型建议稿。使用原交接请求键和全部模板段落，交给负责人汇总。',submitMaterialsSchema,false),
  tool('wy_work_submit_plan','实际负责人提交完整候选计划供宿主核验；不是自动受理或用户确认。',planToolSchema,false),
  tool('wy_work_apply_plan','仅原正式负责人申请应用已核当前候选修订的准确引用；宿主重新检查原合同、实际权限、冻结执行版本和已发行节点。',botPlanRefSchema,false),
  tool('wy_work_prepare_attempt','在当前封存计划内准备准确任务交接和原派发键，不启动原生任务。首选只传已读取的 node 和 instruction，宿主绑定当前实际 WorkRun 与节点合同摘要，不要手工猜测；若主动传 workRunId/contractDigest，必须与当前原值完全一致。'+observerRounds,currentReserveSchema,false),
  tool('wy_work_prepare_reattempt','仅为原已核尝试创建受权返工或补证意图。负责人选择实际下游失败的上游返工目标时，提供当前资料中精确的 upstreamRework 证据和上游原 previousId。missing-output-supplement 仅使用宿主已授权的原尝试、原合同和固定 instruction。提供原 previousId、reason、node、instruction；宿主核对当前 WorkRun 和节点合同。',reattemptSchema,false),
  tool('wy_work_dispatch','按照现有准确尝试的原派发键，核验并派发；未知只能查询原收据。',attemptLookup,false),
  tool('wy_work_dispatch_receipt','查询本实际派发来源的原受理回执；不重复发行。',attemptLookup,true),
  tool('wy_work_result_list','列出本实际派发来源可核的原子任务结果版本、完整性及已归账状态；不重复唤醒或自动判定业务。',z.object({}).strict(),true),
  tool('wy_work_result_manifest','读取本实际派发来源的指定完整原结果清单；列出确切原件引用、字节、修订及摘要。',resultLookup,true),
  tool('wy_work_result_part','读取本实际派发来源的指定原件分页字节（base64）；按清单精确引用，不可传文件路径；领取不是业务消费或通过。',resultPart,true),
  tool('wy_work_integrate_git','实际集成成员使用原尝试和固定请求键，申请宿主在专属工作副本快进当前已审核的 Git 版本。使用返回的 gitCandidate 提交集成成果。',gitIntegrationRequestSchema,false),
  tool('wy_work_submit_artifact','按当前合同提交完整成果和真实 Git 候选；候选可关联当前实际回合的原生命令回执。质量判据另行验证。',botSubmitArtifactSchema,false),
  tool('wy_work_propose_handoff','实际成员可对当前资料中的合法直接下游提出交接，提供本次已提交的全部相关准确产物版本及模板段落键。仅记录来源提案，不派发、不启动、不改计划、不替代独立审核或合同确认。',botProposeHandoffSchema,false),
  tool('wy_work_operation_receipts','以空对象或 before 分页列出本实际尝试的 M14 原生操作及回执状态。文档、软件和专业观察验证返回的 operationRef 可直接登记。',operationList,true),
  tool('wy_work_verify_document','执行当前冻结的确定性文档文本核对（作者验证或独立复核），只读实际现有封存字节；不接受期望/结果/判决覆盖，也不等于业务或软件测试。返回原操作引用供登记。',botVerifyDocumentSchema,false),
  tool('wy_work_document_receipt','只查询并校验本实际当前尝试的原确定性文档核对请求键和保留证据；不发行新动作。',documentReceipt,true),
  tool('wy_work_verify_software','执行当前尝试已获准的固定软件测试。验证交付候选提交 target 和冻结 check；原版验证提交已确认的 baselineTarget 和相应 ordinary-bug-baseline 或 design-experiment 验证键，由宿主读取受理时的原 Git 版本。结果未知时只查询原收据。'+observerRounds,botRunSoftwareCheckSchema,false),
  tool('wy_work_software_receipt','按原请求键查询本实际尝试的软件验证收据。found=false 仅表示此键无收据，不能推断其他请求未执行。同一检查已有原请求时查询原键，不换键重发。查询不启动测试。',documentReceipt,true),
  tool('wy_work_software_report','查看本人及当前获准复核范围内的实际软件报告。原作者直接返工时，用本次 attemptId 和仍为当前版的原 Git target 核对已登记的失败自测报告。不要使用旧 attemptId 查询回执或重发测试。本人原版实验或复现用 baselineTarget。指定设计独审用本人的 attemptId 和已领取设计的准确 target 查已登记的实验报告，再以同一 target 和 operationRef 分页读取，不使用作者的 attemptId。按候选目标查看报告列表，使用原 operationRef 与 reportKind=restoration 读取同候选的修复验证原件。',botReadSoftwareCheckReportSchema,true),
  tool('wy_work_register_evidence','以本次 attemptId 和宿主操作返回的 operationRef 登记实际证据。提交审核判决时使用登记响应的 id。',botRegisterEvidenceSchema,false),
  tool('wy_work_observe_code_review','记录本轮已全文读取的 Git 差异及独立专业判断。实现审提交原 binding。普通 Bug 的业务覆盖成员使用 kind=ordinary-bug-impact 核验范围与影响。提交本轮报告后给出各维判决，问题填 FAIL，材料不足填 BLOCKED。'+gitReviewExcerptInstruction+'返回原操作引用供登记。',botObserveCodeChangeSchema,false),
  tool('wy_work_submit_review','用已绑定独立质量规则和本人本轮报告，对当前精确目标提交逐维度专业判决。各维 evidenceIds 填对应登记返回的证据 ID。',botSubmitReviewSchema,false),
  tool('wy_work_request_delivery','原负责人提交当前真实成果及独立验收汇总；宿主重新核必要门与原实际收尾后才交付。',deliveryRequest,false),
];
export const managedHostToolNames=Object.freeze(managedTools.map(t=>t.name));
const managedCatalogue=(names:readonly string[]|undefined)=>
  names===undefined?managedTools:managedTools.filter(tool=>names.includes(tool.name));

/** Route only the actual M14 bridge identity. Ordinary M14 tools cannot be
 * used by a managed role, and management/user authorization is not a tool. */
export class BotHostTools implements AgentHostTools{
  constructor(private readonly d:{preparation?:BotPreparationService;actors:BotActorService;runs:AgentRunService;runtime:BotContextRuntime;plans:BotPlanService;attempts:BotAttemptService;
    artifacts:BotArtifactService;evidence:BotEvidenceService;quality:BotQualityService;delegations:DelegationService;memory:BotMemoryService;results?:BotResultService;workRuntime?:BotHostWorkRuntime;groups?:BotGroupConversationService;privateWorkspaces?:BotPrivateWorkspaceService;documentEvidence?:DocumentEvidenceAuthority;softwareEvidence?:SoftwareEvidenceAuthority;codeReview?:CodeReviewEvidence;gitIntegration?:BotGitIntegrationService;
    refreshWorkProfile?:(taskId:string)=>Promise<void>|undefined}){
    if(d.privateWorkspaces&&d.workRuntime)d.workRuntime.attachReviewDispatcher((run,key)=>this.dispatchReview(run,key));
  }
  private async dispatchReview(runId:string,key:string){
    const workspaces=this.d.privateWorkspaces;
    if(!workspaces)return;
    const id=this.d.attempts.registerHostReview(runId,key);
    if(!id)return;
    try{
      const {row,review}=this.d.attempts.hostReviewIntent(id);
      const author=this.d.attempts.row(review.authors[0]);
      const task=review.current.node.contract.task;
      const member=review.frozen.team.allMemberBindings.find(m=>m.id===row.member_id);
      if(!author.agent_attempt_id||!member||member.revisionId!==row.member_revision_id||member.config.model.kind!=='profile')
        throw Error('独审目标或来源不可核');
      const model=member.config.model,effort=model.effort??undefined;
      const profile=this.d.delegations.managedTarget(model.profileId,model.model,effort);
      const privateWorkspace=workspaces.prepare(row);
      const access=task.access.mode==='write'?'write':'read';
      const assertAuthorized=()=>{
        const actual=this.d.attempts.hostReviewIntent(row.id);
        if(workspaces.current(actual.row).identity!==privateWorkspace.identity)throw Error('审核目录已变化');
      };
      await this.d.delegations.delegateHostReview(author.agent_attempt_id,{
        requestKey:row.request_key,profileId:model.profileId,profileRevision:profile.revision,model:model.model,
        title:task.goal.trim().replace(/\s+/g,' ').slice(0,120)||task.id,instructions:'读取当前宿主交接',access,workspaceMode:'shared',
      },{effort,privateWorkspace,hostOnlyRead:access==='read',assertAuthorized,acceptOriginal:()=>{
        if(this.d.attempts.reconcileDelegation(row.id).state!=='dispatched')throw Error('未能绑定独审的原 M14 回执');
      }});
    }catch(error){
      this.d.attempts.reconcileDelegation(id);
      throw error;
    }
  }
  list(context:RunContext){
    if(this.d.groups?.owns(context.run.taskId))return managedTools.filter(t=>(groupHostToolNames as readonly string[]).includes(t.name));
    if(!this.d.actors.isManagedTask(context.run.taskId))return this.d.delegations.list(context);
    const run=this.d.runs.active(context.run.runId);
    if(!run?.managedContext||run.closing||run.taskId!==context.run.taskId||context.signal.aborted)return [];
    return managedCatalogue(run.managedContext.managedMcpTools);
  }
  private actual(context:RunContext,signal:AbortSignal){
    if(signal.aborted||context.signal.aborted)throw new Error('原调用已取消');
    const run=this.d.runs.active(context.run.runId);
    if(!run?.managedContext||run.closing||run.taskId!==context.run.taskId||!run.turnId)throw new Error('没有当前实际受管 Run/turn');
    const source={taskId:run.taskId,runId:run.runId,turnId:run.turnId},actor=this.d.actors.resolve(source),identity=botActorContextIdentity(actor);
    return {source,actor,identity,tools:managedCatalogue(run.managedContext.managedMcpTools)};
  }
  async call(context:RunContext,name:string,args:Record<string,unknown>,signal:AbortSignal){
    if(this.d.groups?.owns(context.run.taskId)){
      if(signal.aborted||context.signal.aborted||!(groupHostToolNames as readonly string[]).includes(name))throw Error('普通群问答只允许读取本次原问题，不允许执行或开放其他宿主能力');
      const run=this.d.runs.active(context.run.runId);
      if(!run||run.taskId!==context.run.taskId||!run.turnId||run.closing)throw Error('原普通群实际回合不可核');
      const identity=this.d.groups.identity(run.taskId,run.runId,run.turnId),gate=this.d.groups.context;
      if(name==='wy_work_context'){z.object({}).strict().parse(args);return gate.readCurrent(identity);}
      const input=readInputSchema.parse(args);return gate.readInput(identity,input.ref,input.offset);
    }
    if(!this.d.actors.isManagedTask(context.run.taskId))return this.d.delegations.call(context,name,args,signal);
    const original=this.actual(context,signal),gate=this.d.runtime.context;
    if(!original.tools.some(t=>t.name===name))throw new Error('受管工作拒绝普通委派或权限提升旁路');
    let current=original;
    const renewal=this.d.refreshWorkProfile?.(original.source.taskId);
    if(renewal){
      await renewal;
      current=this.actual(context,signal);
      if(botCanonicalDigest(current.actor)!==botCanonicalDigest(original.actor)||
        !current.tools.some(t=>t.name===name))throw new Error('续核期间原受管回合或权限已变化');
    }
    const {actor,source,identity}=current;
    const effect=<T>(action:string,work:()=>T)=>gate.withEffect(identity,action,work);
    switch(name){
      case 'wy_work_memory_catalog':
        z.object({}).strict().parse(args);
        if(!this.d.runtime.authorize(identity,'read-memory'))throw new Error('当前角色没有实际记忆读取授权');
        return {entries:this.d.memory.agentCatalog(actor)};
      case 'wy_work_memory_read':{
        const v=memoryLookup.parse(args);
        if(!this.d.runtime.authorize(identity,'read-memory'))throw new Error('当前角色没有实际记忆读取授权');
        return this.d.memory.readForActor(actor,v.id,v.revisionId,v.digest);
      }
      case 'wy_work_memory_propose':{
        const v=memoryPropose.parse(args);
        return effect('propose-memory',()=>{
          // Re-read the current authorised private source; caller cannot
          // designate a different member or invent a permission grant.
          const entry=this.d.memory.agentCatalog(actor).find(e=>e.owner.kind==='private'&&e.id===v.id&&e.revisionId===v.revisionId);
          if(!entry)throw new Error('共享建议不属于当前成员获准私有记忆');
          this.d.memory.readForActor(actor,entry.id,entry.revisionId,entry.digest);
          return this.d.memory.propose({projectId:actor.projectId,teamId:actor.teamId,sourceInstanceId:actor.memberId,memoryId:v.id,revisionId:v.revisionId,clientRequestId:v.clientRequestId});
        });
      }
      case 'wy_work_memory_pending':
        z.object({}).strict().parse(args);
        if(!this.d.runtime.authorize(identity,'publish-memory'))throw new Error('缺实际负责人记忆审批权限');
        return {proposals:this.d.memory.proposalsForLead(actor)};
      case 'wy_work_memory_approve':{
        const v=memoryApprove.parse(args);
        return effect('publish-memory',()=>{
          const original=this.d.memory.proposalsForLead(actor).find(p=>p.proposalId===v.proposalId&&p.sourceRevisionId===v.sourceRevisionId&&p.digest===v.digest);
          if(!original)throw new Error('原普通经验建议或当前授权不可核');
          return this.d.memory.decide({projectId:actor.projectId,teamId:actor.teamId,proposalId:original.proposalId,decision:'publish',target:null},actor);
        });
      }
      case 'wy_work_context':
        z.object({}).strict().parse(args);
        return this.d.runtime.readCurrent(identity,AbortSignal.any([signal,context.signal]));
      case 'wy_work_input': {const d=readInputSchema.parse(args);return gate.readInput(identity,d.ref,d.offset);}
      case 'wy_work_reuse_input': {const d=reuseInputSchema.parse(args);return gate.reuseInput(identity,d.ref,d.previousReceiptId,d.digest);}
      case 'wy_work_prepare_materials':
        return effect('prepare-materials',()=>{
          if(!this.d.preparation)throw Error('专业准备服务不可用');
          return this.d.preparation.requestMaterials(source,args);
        });
      case 'wy_work_prepare_confirmation':
        return effect('prepare-confirmation',()=>{
          if(!this.d.preparation)throw Error('准备材料服务不可用');
          return this.d.preparation.prepareConfirmation(source,args);
        });
      case 'wy_work_preparation_note':
        return effect('preparation-note',()=>{
          if(!this.d.preparation)throw Error('专业准备服务不可用');
          return this.d.preparation.preparationNote(source,args);
        });
      case 'wy_work_submit_materials':
        return effect('submit-materials',()=>{
          if(!this.d.preparation)throw Error('准备材料服务不可用');
          return this.d.preparation.submitMaterials(source,args);
        });
      case 'wy_work_submit_plan': return effect('submit-plan',()=>this.d.plans.submitPlan(source,args));
      case 'wy_work_apply_plan': {
        const plan=botPlanRefSchema.parse(args);
        return effect('apply-plan',()=>{
          if(!this.d.runtime.planRevisionAllowed(actor,plan))throw Error('当前候选修订的实际冻结权限不可核');
          return this.d.plans.applyRevision(source,plan);
        });
      }
      case 'wy_work_prepare_attempt': {
        const input=currentReserveSchema.parse(args);
        return effect('prepare-attempt',()=>this.d.attempts.reserve(source,resolveCurrentAttemptRequest(actor,this.d.plans,input)));
      }
      case 'wy_work_prepare_reattempt': {
        const {previousId,reason,upstreamRework,...input}=reattemptSchema.parse(args);
        return effect('prepare-reattempt',()=>this.d.attempts.reserveReattempt(source,resolveCurrentAttemptRequest(actor,this.d.plans,input),previousId,reason,upstreamRework));
      }
      case 'wy_work_dispatch_receipt': {
        const {attemptId}=attemptLookup.parse(args),row=this.d.attempts.row(attemptId);
        if(row.source_actor_id!==actor.bindingId||row.source_task_id!==actor.taskId||!this.d.runtime.authorize(identity,'read-dispatch-receipt'))throw new Error('原派发回执不属于本绑定');
        return this.d.attempts.reconcileDelegation(attemptId);
      }
      case 'wy_work_result_list':{
        z.object({}).strict().parse(args);
        if(!this.d.results||!this.d.runtime.authorize(identity,'read-current'))throw Error('本实际派发结果读取授权不可核');
        return {results:this.d.results.recipientResults(actor)};
      }
      case 'wy_work_result_manifest':{
        const v=resultLookup.parse(args);
        if(!this.d.results||!this.d.runtime.authorize(identity,'read-current'))throw Error('本实际派发结果读取授权不可核');
        return this.d.results.recipientManifest(actor,v.resultId);
      }
      case 'wy_work_result_part':{
        const v=resultPart.parse(args);
        if(!this.d.results||!this.d.runtime.authorize(identity,'read-current'))throw Error('本实际派发结果读取授权不可核');
        return this.d.results.recipientPart(actor,v.resultId,v.ref,v.offset);
      }
      case 'wy_work_dispatch': {
        const {attemptId}=attemptLookup.parse(args);
        return effect('dispatch',async()=>{
          const row=this.d.attempts.row(attemptId);
          const previous=row.previous_attempt_id?this.d.attempts.row(row.previous_attempt_id):null;
          const decision=this.d.attempts.beginDispatch(source,attemptId);
          if(!decision.mayIssueNative)return decision;
          let dispatchCalled=false;
          const check=()=>{
            signal.throwIfAborted();context.signal.throwIfAborted();
            const pending=this.d.attempts.assertNativeIntent(source,attemptId);
            if(!gate.hasEffectBinding(identity,'dispatch'))throw new Error('原派发执行前身份/实际授权已变化');
            // Reading the persisted intent through the schema can reorder the
            // directory fields. Compare the full base, including physical identity.
            if(!isDeepStrictEqual(pending.gitBase,decision.gitBase))throw new Error('实际前置 Git 集成基线在原派发期间已变化');
            return pending;
          };
          try{
            const pending=check(),node=pending.current.node.contract.task;
            const member=this.d.actors.snapshot(row.work_run_id,row.work_id).team.allMemberBindings.find(m=>m.id===row.member_id);
            if(!member||member.config.model.kind!=='profile')throw new Error('当前封存成员实际模型未绑定');
            const model=member.config.model,profile=this.d.delegations.managedTarget(model.profileId,model.model,model.effort??undefined);
            const privateCarrier=privateHostCarrierAccess(node.access),privateWorkspace=privateCarrier?this.d.privateWorkspaces?.prepare(pending.row):undefined;
            if(privateCarrier&&!privateWorkspace)throw new Error('实际私有工作目录的原生启动接线尚不可核');
            // Read intent may never silently become write authorization.
            const access=node.access.mode==='write'?'write':'read';
            const input={
              requestKey:row.request_key,profileId:model.profileId,profileRevision:profile.revision,title:(node.goal.trim().replace(/\s+/g,' ').slice(0,120)||node.id),
              model:model.model,instructions:'读取当前宿主交接',access,workspaceMode:node.access.workspace==='isolated-worktree'?'worktree' as const:'shared' as const,
            } as const;
            const options={effort:model.effort??undefined,privateWorkspace,hostOnlyRead:access==='read'&&this.d.runtime.hostOnlyReadTarget(actor,pending.row),gitBase:decision.gitBase??undefined,assertAuthorized:()=>{const p=check();if(privateWorkspace&&this.d.privateWorkspaces?.current(p.row).identity!==privateWorkspace.identity)throw Error('原私有工作目录已变化');},acceptOriginal:()=>{
              const accepted=this.d.attempts.reconcileDelegation(attemptId);
              if(accepted.state!=='dispatched')throw new Error('实际原受理未绑定到冻结成员');
            }};
            if(previous?.delegation_id){
              if(!previous.agent_attempt_id||!previous.agent_task_id)throw new Error('原实际 M14 返工身份不全；拒绝另建子任务');
              const runtime=this.d.workRuntime;
              if(!runtime)throw Error('无法核对返工前的原结果通知');
              dispatchCalled=true;
              return await this.d.delegations.reattemptManaged(source.runId,input,{
                ...options,delegationId:previous.delegation_id,previousAttemptId:previous.agent_attempt_id,childTaskId:previous.agent_task_id,
                assertNoticeUnissued:turnId=>runtime.assertNoticeUnissued(turnId)
              });
            }
            dispatchCalled=true;
            return await this.d.delegations.delegateManaged(source.runId,input,options);
          }catch(error){
            let receipt:ReturnType<BotAttemptService['reconcileDelegation']>|undefined;
            try{receipt=this.d.attempts.reconcileDelegation(attemptId);}
            catch(reconcileError){if(!dispatchCalled)throw reconcileError;}
            // M14 publishes its accepted child before scheduling. A checked
            // absence preserves the original preflight error. An accepted
            // child or an unreadable receipt requires the original key.
            if(dispatchCalled&&(!receipt||receipt.actual.delegationId!==null))
              throw new ApplicationError('UPSTREAM_RESULT_UNKNOWN',`原派发结果待核，请用 wy_work_dispatch_receipt 查询尝试 ${attemptId}`);
            throw error;
          }
        });
      }
      case 'wy_work_integrate_git': return effect('integrate-git',()=>{
        if(!this.d.gitIntegration)throw Error('宿主实际 Git 集成未启用');
        return this.d.gitIntegration.integrate(source,args,AbortSignal.any([signal,context.signal]));
      });
      case 'wy_work_submit_artifact': return effect('submit-artifact',()=>this.d.artifacts.submit(source,args));
      case 'wy_work_propose_handoff': return effect('propose-handoff',()=>this.d.attempts.proposeHandoff(source,args));
      case 'wy_work_operation_receipts':{
        const {before}=operationList.parse(args);
        if(!this.d.runtime.authorize(identity,'read-current'))throw Error('当前原操作读取授权不可核');
        return this.d.evidence.originalOperations(actor,before);
      }
      case 'wy_work_verify_document': {
        if(!this.d.documentEvidence)throw Error('当前实际确定性文档核对适配不可用');
        return effect('verify-document',()=>this.d.documentEvidence!.verify(source,args));
      }
      case 'wy_work_document_receipt':{
        const v=documentReceipt.parse(args);
        if(!this.d.documentEvidence||!this.d.runtime.authorize(identity,'read-current'))throw Error('原确定性文档核对收据授权不可核');
        return this.d.documentEvidence.receipt(source,v.attemptId,v.clientRequestId);
      }
      case 'wy_work_verify_software':{
        const software=this.d.softwareEvidence;
        if(!software)throw Error('当前实际软件验证适配不可用');
        return effect('verify-software',()=>software.verify(source,args,AbortSignal.any([signal,context.signal])));
      }
      case 'wy_work_software_receipt':{
        const v=documentReceipt.parse(args);
        if(!this.d.softwareEvidence||!this.d.runtime.authorize(identity,'read-current'))throw Error('原软件验证收据授权不可核');
        // MCP structured results must be objects. A missing key says nothing
        // about a different request for the same frozen software check.
        return this.d.softwareEvidence.receipt(source,v.attemptId,v.clientRequestId)??
          {found:false,clientRequestId:v.clientRequestId};
      }
      case 'wy_work_software_report':{
        if(!this.d.softwareEvidence||!this.d.runtime.authorize(identity,'read-current'))throw Error('原软件报告读取授权不可核');
        return this.d.softwareEvidence.readReport(source,args);
      }
      case 'wy_work_register_evidence': return effect('register-evidence',()=>this.d.evidence.register(source,args));
      case 'wy_work_observe_code_review': {
        const review=this.d.codeReview;
        if(!review)throw Error('当前软件审阅的原判断记录不可用');
        return effect('observe-code-review',()=>review.observe(source,args));
      }
      case 'wy_work_submit_review': return effect('submit-review',()=>this.d.quality.submitReview(source,args));
      case 'wy_work_request_delivery':{
        const v=deliveryRequest.parse(args);
        if(!this.d.workRuntime)throw new Error('实际原交付处理尚不可用');
        return effect('request-delivery',()=>this.d.workRuntime!.requestDelivery(actor,v.clientRequestId,v.summary));
      }
      default: throw new Error('未知受管宿主操作');
    }
  }
}
