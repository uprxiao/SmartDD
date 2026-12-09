import type { BotMemoryService } from './memory-service';
import {botMemoryIdSchema,botMemoryRevisionIdSchema,botMemoryProposalIdSchema} from '@shared/bot-memory';
import { z } from 'zod';
import type { BridgeTool } from '@shared/application-bridge';
import {botPlanRefSchema} from '@shared/bot-work';
import { botPlanDocumentSchema,botPlanNodeKey,botPlanSubmissionSchema } from '@shared/bot-plan';
import { botReserveAttemptSchema,botSubmitArtifactSchema,botRegisterEvidenceSchema,botSubmitReviewSchema,botVerifyDocumentSchema,botAttemptIdSchema,botResultReceiptIdSchema,botProposeHandoffSchema } from '@shared/bot-execution';
import type { AgentHostTools } from '../applications/agent-host-tools';
import type { RunContext } from '../applications/run-registry';
import type { AgentRunService } from '../agent/agent-run-service';
import type { DelegationService } from '../agent/delegation-service';
import type { ActualBotActor,BotActorService } from './actor-service';
import { botActorContextIdentity,type BotContextRuntime } from './context-runtime';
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
import {privateHostCarrierAccess} from './project-snapshot-inputs';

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
const reattemptSchema=currentReserveSchema.extend({previousId:botAttemptIdSchema,reason:z.enum(['transient-retry','business-rework','verified-resume','verification-retry','missing-output-supplement'])});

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
const managedTools=[
  tool('wy_work_memory_catalog','列出本实际成员获准且仍生效的本人私有及团队记忆摘要；不是权限或业务依据。',z.object({}).strict(),true),
  tool('wy_work_memory_read','读取获准当前确切记忆版本，不读取其他成员或旧的停止使用条目。',memoryLookup,true),
  tool('wy_work_memory_propose','明确提交本人私有记忆的当前版本共享建议，不直接发布。',memoryPropose,false),
  tool('wy_work_memory_pending','仅列当前有权负责人获准复核的已验证非敏感普通经验共享建议。',z.object({}).strict(),true),
  tool('wy_work_memory_approve','复核并仅批准当前精确普通经验建议；重要规则、偏好和敏感共享仍需用户明确批准。',memoryApprove,false),
  tool('wy_work_context','开启一次当前读取周期：1) 调用本工具一次；2) 按返回的 required 清单逐件完整读取或显式核同绑定复用；3) 直接调用一个受控业务动作。即使交接未变，再次调用本工具也会重置本周期读取记录，不要在步骤2与3之间重复调用它。动作后再开启新周期；required=false 附属资料按需。',z.object({}).strict(),true),
  tool('wy_work_input','按 ref 读取当前授权输入的不可变原字节。从 offset=0 开始按 nextOffset 完整读取。文本资料有 text 时直接使用其中准确 UTF-8 原文，不要猜测或手工解码 base64；base64 是同页精确字节的无损编码，非文本时仅返回该编码。不可指定文件路径。',readInputSchema,true),
  tool('wy_work_reuse_input','仅在同一实际原生绑定、当前版本和授权均不变且有完整原读取回执时，核当前字节摘要并登记显式复用；不返回全文。',reuseInputSchema,true),
  tool('wy_work_submit_plan','实际负责人提交完整候选计划供宿主核验；不是自动受理或用户确认。',planToolSchema,false),
  tool('wy_work_apply_plan','仅原正式负责人申请应用已核当前候选修订的准确引用；宿主重新检查原合同、实际权限、冻结执行版本和已发行节点。',botPlanRefSchema,false),
  tool('wy_work_prepare_attempt','在当前封存计划内准备准确任务交接和原派发键，不启动原生任务。首选只传已读取的 node 和 instruction，宿主绑定当前实际 WorkRun 与节点合同摘要，不要手工猜测；若主动传 workRunId/contractDigest，必须与当前原值完全一致。',currentReserveSchema,false),
  tool('wy_work_prepare_reattempt','仅为原已核尝试创建受权返工或补证意图，不能创建无关任务。missing-output-supplement 仅可使用宿主当前已授权的准确原尝试、原合同和固定补证 instruction，不自动发行。提供准确原 previousId、reason、node、instruction；宿主绑定当前 WorkRun/节点合同，提供的旧摘要或异 Run 则硬拒。',reattemptSchema,false),
  tool('wy_work_dispatch','按照现有准确尝试的原派发键，核验并派发；未知只能查询原收据。',attemptLookup,false),
  tool('wy_work_dispatch_receipt','查询本实际派发来源的原受理回执；不重复发行。',attemptLookup,true),
  tool('wy_work_result_list','列出本实际派发来源可核的原子任务结果版本、完整性及已归账状态；不重复唤醒或自动判定业务。',z.object({}).strict(),true),
  tool('wy_work_result_manifest','读取本实际派发来源的指定完整原结果清单；列出确切原件引用、字节、修订及摘要。',resultLookup,true),
  tool('wy_work_result_part','读取本实际派发来源的指定原件分页字节（base64）；按清单精确引用，不可传文件路径；领取不是业务消费或通过。',resultPart,true),
  tool('wy_work_submit_artifact','按照当前合同提交完整成果模板和真实版本引用；不是质量通过。',botSubmitArtifactSchema,false),
  tool('wy_work_propose_handoff','实际成员可对当前资料中的合法直接下游提出交接，提供本次已提交的全部相关准确产物版本及模板段落键。仅记录来源提案，不派发、不启动、不改计划、不替代独立审核或合同确认。',botProposeHandoffSchema,false),
  tool('wy_work_operation_receipts','分页列出本实际尝试已完成的原生原操作引用及回执状态；不是业务验收判决。',operationList,true),
  tool('wy_work_verify_document','执行当前冻结的确定性文档文本核对（作者验证或独立复核），只读实际现有封存字节；不接受期望/结果/判决覆盖，也不等于业务或软件测试。返回原操作引用供登记。',botVerifyDocumentSchema,false),
  tool('wy_work_document_receipt','只查询并校验本实际当前尝试的原确定性文档核对请求键和保留证据；不发行新动作。',documentReceipt,true),
  tool('wy_work_register_evidence','关联实际宿主原操作证据，使用原操作引用，不接受自报输出或判决。',botRegisterEvidenceSchema,false),
  tool('wy_work_submit_review','对当前精确目标按已绑定独立质量规则提交逐维度专业判决。',botSubmitReviewSchema,false),
  tool('wy_work_request_delivery','原负责人提交当前真实成果及独立验收汇总；宿主重新核必要门与原实际收尾后才交付。',deliveryRequest,false),
];
export const managedHostToolNames=Object.freeze(managedTools.map(t=>t.name));

/** Route only the actual M14 bridge identity. Ordinary M14 tools cannot be
 * used by a managed role, and management/user authorization is not a tool. */
export class BotHostTools implements AgentHostTools{
  constructor(private readonly d:{actors:BotActorService;runs:AgentRunService;runtime:BotContextRuntime;plans:BotPlanService;attempts:BotAttemptService;
    artifacts:BotArtifactService;evidence:BotEvidenceService;quality:BotQualityService;delegations:DelegationService;memory:BotMemoryService;results?:BotResultService;workRuntime?:BotHostWorkRuntime;groups?:BotGroupConversationService;privateWorkspaces?:BotPrivateWorkspaceService;documentEvidence?:DocumentEvidenceAuthority}){}
  list(context:RunContext){
    if(this.d.groups?.owns(context.run.taskId))return managedTools.filter(t=>(groupHostToolNames as readonly string[]).includes(t.name));
    return this.d.actors.isManagedTask(context.run.taskId)?managedTools:this.d.delegations.list(context);
  }
  private actual(context:RunContext,signal:AbortSignal){
    if(signal.aborted||context.signal.aborted)throw new Error('原调用已取消');
    const run=this.d.runs.active(context.run.runId);
    if(!run||run.closing||run.taskId!==context.run.taskId||!run.turnId)throw new Error('没有当前实际受管 Run/turn');
    const source={taskId:run.taskId,runId:run.runId,turnId:run.turnId},actor=this.d.actors.resolve(source),identity=botActorContextIdentity(actor);
    return {source,actor,identity};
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
    if(!managedTools.some(t=>t.name===name))throw new Error('受管工作拒绝普通委派或权限提升旁路');
    const {actor,source,identity}=this.actual(context,signal),gate=this.d.runtime.context;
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
      case 'wy_work_context': z.object({}).strict().parse(args);return gate.readCurrent(identity);
      case 'wy_work_input': {const d=readInputSchema.parse(args);return gate.readInput(identity,d.ref,d.offset);}
      case 'wy_work_reuse_input': {const d=reuseInputSchema.parse(args);return gate.reuseInput(identity,d.ref,d.previousReceiptId,d.digest);}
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
        const {previousId,reason,...input}=reattemptSchema.parse(args);
        return effect('prepare-reattempt',()=>this.d.attempts.reserveReattempt(source,resolveCurrentAttemptRequest(actor,this.d.plans,input),previousId,reason));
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
          const check=()=>{
            signal.throwIfAborted();context.signal.throwIfAborted();
            const pending=this.d.attempts.assertNativeIntent(source,attemptId);
            if(!gate.hasEffectBinding(identity,'dispatch'))throw new Error('原派发执行前身份/实际授权已变化');
            if(JSON.stringify(pending.gitBase)!==JSON.stringify(decision.gitBase))throw new Error('实际前置 Git 集成基线在原派发期间已变化');
            return pending;
          };
          try{
            const pending=check(),node=pending.current.node.contract.task;
            const member=this.d.actors.snapshot(row.work_run_id,row.work_id).team.allMemberBindings.find(m=>m.id===row.member_id);
            if(!member||member.config.model.kind!=='profile')throw new Error('当前封存成员实际模型未绑定');
            const model=member.config.model,profile=this.d.delegations.managedTarget(model.profileId,model.model);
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
              return this.d.delegations.reattemptManaged(source.runId,input,{...options,delegationId:previous.delegation_id,previousAttemptId:previous.agent_attempt_id,childTaskId:previous.agent_task_id});
            }
            return await this.d.delegations.delegateManaged(source.runId,input,options);
          }catch(error){
            // Before a native effect, a failed original transaction still
            // cannot authorize a second issuance. Preserve/query the key.
            this.d.attempts.reconcileDelegation(attemptId);throw error;
          }
        });
      }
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
      case 'wy_work_register_evidence': return effect('register-evidence',()=>this.d.evidence.register(source,args));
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
