import { assertManagedTransport,managedContextSpecSchema,managedContextCapabilitySchema,managedContextTransportSchema,type ManagedContextSpec,type ManagedContextCapability,type ManagedContextTransport } from './managed-context';
import {assertManagedCapabilityMatches,assertManagedLaunchUnchanged,observeManagedEffectiveLaunch,observeManagedNativeLaunch,type ManagedEffectiveLaunchObservation,type ManagedLaunchObservation,type ManagedRunLaunchContext} from './managed-launch';
import {assertManagedGitSource,hasUnclosedNativeGitWorker,isPersistedWorkOwnedTask,type ManagedNativeGitResume,type ManagedTaskWorkDirectory} from './managed-work-boundary';
import type { GoalInput } from '@shared/agent-goal';
import {claimedWriterContinuation,interruptedWriterHistory,observeInterruptedWriter,type InterruptedWriter} from './interrupted-writer';
// M14 运行服务（技术方案 T1.5 §3）：打开／恢复绑定、登记真实运行身份、提交输入、转发原生请求与回应。
// 统一接口验证 task、binding、run、generation；客户端不得自报 PID、nativeId 或真人来源。
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import {z} from 'zod';
import { evaluateCapabilities, type CapabilityName, type CapabilityResult, type DriverId } from './capabilities';
import type { AgentDriver, DriverEvent, DriverExecutable, DriverInstance, DriverModel, DriverModelCache, DriverOpenOptions, NativeGitAuthorPermit } from './driver';
import { DriverError } from './driver';
import { AgentStore, sha256, type AgentSelection } from './agent-store';
import type { HandoffUsage } from './handoff';
import { resolveRegisteredTier, type Tier } from './permissions';
import { codexCommandItemKey, TimelineProjector, type ItemUpsert } from './timeline';
import type { ProcessIdentityReader } from '../applications/process-identity';
import { canonicalPath } from './identity';
import { browserInstructions, type RunIntegration, type RunIntegrationContext } from './run-integration';
import { assertCodexSkillDiscoveryReceipt,supportsCodexSkillOnlyDiscovery } from './codex-skill-discovery';
import {codexUsageVersion,codexUsageProtocol} from './codex-thread-usage';
import {codexSubscriptionBindingSchema,codexSubscriptionContinuationBinding,codexSubscriptionObservationSchema,type CodexSubscriptionBinding} from './codex-subscription-binding';
import {scheduleQuestionKind,scheduledQuestionDecline,questionSummary,SCHEDULE_QUESTION_CODE,type ScheduleQuestionKind,type ScheduleQuestionState} from '../schedules/unattended';

export interface HostIdentity { instanceId: string; pid: number; startedAt: string | null }
export interface OpenRunInput {
  taskId: string;
  modelCache?: DriverModelCache;
  codexSubscriptionBinding?:CodexSubscriptionBinding;
  hostBusinessInstructions?: string;
  managedContext?:ManagedRunLaunchContext;
  authorReworkResume?:ManagedNativeGitResume;
  workDirectory?:ManagedTaskWorkDirectory;
  /** Exact selected reasoning tier for a managed role (not the driver's
   * default). Native offering/usage must still be verified by the supplier. */
  managedEffort?:string;
  driverId: DriverId;
  profileId: string;
  executable: DriverExecutable;
  cwd: string;
  env: Record<string, string>;
  /** 配置根（CLAUDE_CONFIG_DIR／CODEX_HOME 或用户原生根）；计入兼容身份。 */
  stateRoot: string;
  /** 影响原生会话兼容性的冻结输入（扩展开关、托管配置修订等）。 */
  compatibility: Record<string, unknown>;
  tier: Tier;
  model?: string;
  extraArgs?: readonly string[];
  settingSources?: readonly ('user' | 'project' | 'local')[];
  nativeProjectSkillRoots?: readonly string[];
  /** 启动探测得到的逐项能力（复核 CR15）；缺省按版本计算。冻结进运行，供命令、界面与驱动共同判定。 */
  capabilities?: Record<CapabilityName, CapabilityResult>;
  /** 配置档案的默认模型（托管供应商为档案默认，订阅登录为空＝执行器默认）；“恢复默认”用它，不用最初的显式选择（复核 NR05）。 */
  defaultModel?: string;
  modelsWithoutImageInput?: ReadonlySet<string>;
  contextWindows?: Readonly<Record<string, number | null>>;
  assertCurrent?(): void;
  startCancelled?(): boolean;
  startupSignal?: AbortSignal;
  stopWhenWaiting?(): boolean;
  readOnly?: boolean;
  textOnly?: boolean;
  integrate?(context: RunIntegrationContext): Promise<RunIntegration | undefined>;
}
export interface RunHandle { runId: string; taskId: string; bindingId: string; generation: number; driverId: DriverId; tier: Tier; tierNotice?: string; version: string; capabilities: Record<CapabilityName, CapabilityResult>; model?: string; defaultModel?: string; models?: DriverModel[]; modelsWithoutImageInput?: ReadonlySet<string>; /** 线程上一次生效的档位（打开或最近一轮）。 */ appliedTier?: Tier; appliedModel?: string; appliedEffort?: string; /** 本运行已发过显式模型。 */ sentModel?: boolean; /** 恢复的原生会话（可能带着旧的模型覆盖）。 */ resumed?: boolean }
export type LiveListener = (e: { taskId: string; runId: string; event: DriverEvent }) => void;
type QueuedTurnInput={historyReceipt?:(state:'accepted'|'unknown'|'unsent')=>void;clientInputId:string;text:string;images?:{path:string;mime:string}[];tier?:Tier;model?:string;effort?:string;context?:string;goal?:GoalInput};
export interface RunHandle {
  hostBusinessInstructions?: string;
  hostBusinessInstructionsInstalled?: boolean;
  managedContext?:{spec:ManagedContextSpec;capability:ManagedContextCapability;readonly managedMcpTools?:readonly string[];
    readonly nativeGitAuthor?:Readonly<NativeGitAuthorPermit>;transport?:ManagedContextTransport};
  managedLaunch?:ManagedLaunchObservation;
  managedEffectiveLaunch?:ManagedEffectiveLaunchObservation;
  contextWindows?: Readonly<Record<string, number | null>>;
  nativeSelection?: { model: string; effort: string };
}
interface ActiveRun extends RunHandle { assertCurrent?(): void; openError?: string; catalog?: { commands: string[]; skills: { name: string; description?: string }[] }; instance: DriverInstance; projector: TimelineProjector; turnId: string | null; closing: boolean; ended: Promise<void>; markEnded(): void }

const FORCE_STOP_DELAY_MS = 10_000;
type ScheduledOwner=NonNullable<ReturnType<AgentStore['scheduledExecution']>>;
interface ActiveRun { readonly readOnly: boolean; readonly textOnly:boolean; scheduledQuestionKeys?: Set<string>; scheduledNodeOwners?:Map<string,ScheduledOwner>; nativeCommandNodes?:Set<string>; userStop?: { requestedAt: number; turnId: string | null }; integration?: RunIntegration; registration?: Promise<void>; exitFinishing?: Promise<void>; nodeReads?: Set<Promise<void>>; nativeNodes?: Set<string>; opening?: boolean; startingNativeWork?: number; nativeSkillDiscoveryCwd?:string }
type NativeNotice = Extract<DriverEvent, { type: 'native' }>;
const LIFECYCLE_NOTICES = new Set([
  'hook/started', 'hook/completed', 'mcpServer/startupStatus/updated',
  'system/hook_started', 'system/hook_progress', 'system/hook_response',
]);
interface ActiveRun {
  prepareNativeGitExecutor?:import('./managed-launch').ManagedRunLaunchContext['prepareNativeGitExecutor'];
  managedContextCompacting?:boolean;
  managedManualTurnId?:string;
  managedContextCompactions?:Map<string,{startKey?:string;completionKey?:string}>;
  stoppedManagedTurnId?:string;
  boundCodexSubscription?:boolean;
  futureModelChoice?: { model: string; effort?: string };
  turnTier?: Tier;
  tierChange?: Promise<void>;
  prewarmNativeId?: string;
  pendingNotices?: NativeNotice[];
  mcpFailures?: Map<string, ItemUpsert>;
  firstNativeTurnStarted?: boolean;
  claudeHookTurns?: Map<string, string | null>;
  modelCatalog?: Promise<DriverModel[] | undefined>;
  firstModelCatalog?: Promise<DriverModel[] | undefined>;
  assistantWrites?: Map<string, { turnId: string; itemKey: string; pending?: ItemUpsert }>;
  assistantTimer?: ReturnType<typeof setTimeout>;
}
const ASSISTANT_CHECKPOINT_MS = 100;
export class AgentRunService {
  private readonly runs = new Map<string, ActiveRun>();
  private readonly previousRecovery = new Map<string, Promise<void>>();
  private readonly live = new Set<LiveListener>();
  private managedContextInvalidation?: (source:{taskId:string;runId:string;turnId:string;event:Extract<DriverEvent,{type:'managed-context-discontinuity'}>})=>void;
  /** 正在由宿主回应的请求：期间原生侧的结束通知不当作“原生自行结束”。 */
  private readonly responding = new Set<string>();
  /** 用户已停止：迟到的原生自行开始回合（目标续跑）立即中断（复核 CR03）。 */
  private readonly held = new Set<string>();
  hold(taskId: string, on: boolean) { if (on) this.held.add(taskId); else this.held.delete(taskId); }
  withdrawManagedTurn(runId:string) {
    const run=this.runs.get(runId);
    if(run?.turnId)run.stoppedManagedTurnId=run.turnId;
  }
  isCurrentManagedActor(actor:{taskId:string;runId:string;turnId:string;nativeBindingId:string;generation:number}) {
    const run=this.runs.get(actor.runId);
    return !!run&&!run.closing&&!run.userStop&&run.stoppedManagedTurnId!==actor.turnId&&
      run.taskId===actor.taskId&&run.turnId===actor.turnId&&run.bindingId===actor.nativeBindingId&&run.generation===actor.generation;
  }
  constructor(private readonly deps: { store: AgentStore; drivers: ReadonlyMap<DriverId, AgentDriver>; processes: ProcessIdentityReader; host: HostIdentity }) {}

  /** Raw engine events are still available to telemetry and command previews;
   * chat text is projected separately into recoverable cumulative checkpoints. */
  onLive(listener: LiveListener) { this.live.add(listener); return () => { this.live.delete(listener); }; }
  attachManagedContextInvalidation(listener:NonNullable<AgentRunService['managedContextInvalidation']>) {
    if(this.managedContextInvalidation)throw new Error('受管原生上下文失效入口已接线');
    this.managedContextInvalidation=listener;
  }

  active(runId: string) { return this.runs.get(runId); }
  /** Future adapters are admitted through the registered contract, not a
   * vendor name or a requested permission string. */
  resolveTier(driverId:DriverId,permission:unknown){return resolveRegisteredTier(driverId,permission,this.deps.drivers.get(driverId)?.permissions);}

  private assertManagedSelection(taskId:string,observation:ManagedLaunchObservation,workDirectory?:ManagedTaskWorkDirectory){
    const task=this.deps.store.task(taskId);
    const selected=task&&!task.archived_at?JSON.parse(task.selection_json) as AgentSelection:null;
    if(!selected||!task||canonicalPath(task.cwd)!==(workDirectory?.source.path??observation.cwd.path)||selected.driverId!==observation.driverId||selected.profileId!==observation.profileId||
      selected.model!==observation.model||(selected.effort??null)!==observation.effort||selected.tier!==observation.tier||selected.pendingSwitch)
      throw new DriverError('REJECTED','原受管任务实际模型/档位/档案与冻结启动能力凭据已变化');
    if(workDirectory){
      const {execution,source}=workDirectory;
      if(task.parent_task_id||task.dir_id!==source.directoryId||execution.path===source.path||
        execution.path!==observation.cwd.path||execution.device!==observation.cwd.device||execution.inode!==observation.cwd.inode||
        !this.deps.store.sqlite.prepare(`SELECT 1 FROM bot_work_actor_bindings a JOIN bot_works w ON w.id=a.work_id
          WHERE a.id=? AND a.work_id=? AND a.task_id=? AND a.state='active' AND a.node_key IS NULL
          AND w.source_task_id=a.task_id AND w.entry_kind='task' AND w.directory_id=? AND w.project_id=? AND w.state<>'cancelled'`)
          .get(workDirectory.bindingId,workDirectory.workId,taskId,source.directoryId,task.project_id))
        throw new DriverError('REJECTED','原任务和实际私有运行目录无法同时核对');
      assertManagedGitSource(this.deps.store.sqlite,task.project_id,source);
    }
  }
  private assertManagedDispatchChoice(run:ActiveRun,input:QueuedTurnInput){
    const target=run.managedLaunch;
    const choice=input.tier?this.resolveTier(run.driverId,input.tier):{ok:true as const,tier:run.tier,downgraded:false as const};
    if(!target||!run.managedEffectiveLaunch||!choice.ok||choice.downgraded||choice.tier!==target.tier||
      input.model!==target.model||(input.effort??null)!==target.effort)
      throw new DriverError('REJECTED','受管回合实际模型/档位/权限与原核证配置不符');
  }
  private workOwned(run:ActiveRun){return !!run.managedContext||isPersistedWorkOwnedTask(this.deps.store.sqlite,run.taskId);}

  private originalWriterBinding(input:OpenRunInput,anchor:ManagedNativeGitResume,launch:ManagedLaunchObservation|undefined,cwd:string,stateRoot:string){
    const {store}=this.deps,writer=launch?.codexAuthor,context=input.managedContext;
    if(!writer||!context?.nativeGitAuthor?.codex||context.nativeGitAuthor.receiptDigest===anchor.preparedDigest)return;
    const binding=store.binding(anchor.bindingId),run=store.run(anchor.runId),turn=store.inputForTurn(anchor.turnId);
    if(!binding?.native_id||!binding.native_confirmed_at||binding.task_id!==input.taskId||binding.driver_id!==input.driverId||
      binding.profile_id!==input.profileId||binding.cwd_identity!==cwd||binding.state_root!==stateRoot||
      !run?.ended_at||run.state!=='stopped'||run.task_id!==input.taskId||run.binding_id!==binding.binding_id||run.generation!==anchor.generation||
      !turn?.ended_at||turn.status!==(anchor.interrupted?'unknown':'completed')||turn.run_id!==anchor.runId||turn.task_id!==input.taskId||!turn.native_turn_id)
      return;
    if(anchor.interrupted){
      const {nextTurnId,historyDigest,draftDigest}=anchor.interrupted;
      const grant=claimedWriterContinuation(store,input.taskId,nextTurnId);
      if(!grant||grant.owner!==this.deps.host.instanceId||grant.previousTurn!==anchor.turnId||grant.previousRun!==anchor.runId||
         grant.draftDigest!==draftDigest||grant.preparedDigest!==context.nativeGitAuthor.receiptDigest||
         interruptedWriterHistory(store,input.taskId,cwd,anchor)?.historyDigest!==historyDigest)return;
    }
    const latest=store.latestDispatchedTurnForBinding(input.taskId,binding.binding_id);
    if(latest?.native_turn_id!==turn.native_turn_id||latest.status!==turn.status)return;

    const records=store.sqlite.prepare(`SELECT event_type,payload FROM agent_events WHERE task_id=?
      AND event_type IN ('managed_context.launch_observed','managed_context.transport')
      AND json_extract(payload,'$.runId')=? AND json_extract(payload,'$.bindingId')=? AND json_extract(payload,'$.generation')=?`)
      .all(input.taskId,anchor.runId,binding.binding_id,anchor.generation) as {event_type:string;payload:string}[];
    if(records.length!==2)return;
    const previous=JSON.parse(records.find(record=>record.event_type==='managed_context.launch_observed')?.payload??'null');
    const transport=JSON.parse(records.find(record=>record.event_type==='managed_context.transport')?.payload??'null');
    const recordedRole=managedContextTransportSchema.safeParse(transport?.transport);
    if(previous?.effectiveConfigurationDigest!==anchor.effectiveDigest||previous?.executableDigest!==launch.executableDigest||
      previous?.writerResume?.schema!==1||previous.writerResume.preparedDigest!==anchor.preparedDigest||
      previous.writerResume.profileDigest!==writer.profileDigest||previous.writerResume.readerRuntimeFingerprint!==writer.readerRuntimeFingerprint||
      transport?.nativeConfirmed!==true||transport.nativeId!==binding.native_id||!recordedRole.success||
      recordedRole.data.channel!==context.capability.channel||recordedRole.data.roleBundleDigest!==context.spec.roleBundleDigest||
      recordedRole.data.payloadDigest!==context.spec.payloadDigest)
      return;
    return binding;
  }

  async open(input: OpenRunInput): Promise<RunHandle>;
  async open(input: OpenRunInput, mode: 'resume-only', expectedBindingId?:string): Promise<RunHandle | undefined>;
  async open(input: OpenRunInput, mode?: 'resume-only', expectedBindingId?:string): Promise<RunHandle | undefined> {
    const { store } = this.deps;
    const task = store.task(input.taskId);
    if (!task) throw new DriverError('REJECTED', '任务不存在或不是新任务');
    if (task.archived_at) throw new DriverError('REJECTED', '任务已归档');
    if(input.authorReworkResume&&mode!=='resume-only')throw new DriverError('REJECTED','原作者返工只能续接已核原生会话');
    if(!input.managedContext&&isPersistedWorkOwnedTask(store.sqlite,input.taskId))
      throw new DriverError('REJECTED','受管 Work 原任务不能以普通原生配置打开');
    const driver = this.deps.drivers.get(input.driverId);
    if (!driver) throw new DriverError('UNSUPPORTED', `未登记的执行器：${input.driverId}`);
    if(input.textOnly&&input.driverId!=='claude-sdk')throw new DriverError('UNSUPPORTED','当前执行器尚不能确认纯文本工具隔离');
    const tier = this.resolveTier(input.driverId, input.tier);
    if (!tier.ok) throw new DriverError('REJECTED', `不支持的权限档位：${String(input.tier)}`);
    if(input.managedContext&&tier.downgraded)throw new DriverError('REJECTED','受管角色不得静默降低权限档位');
    // 正在关闭但尚未观察到退出的运行仍占用该任务（复核 CR04）。
    for (const r of this.runs.values()) if (r.taskId === input.taskId) throw new DriverError('STATE', r.closing ? '上一运行仍在退出，请稍后' : '该任务已有运行中的执行器');

    const permit=input.managedContext?.nativeGitAuthor;
    const managedContext=input.managedContext&&{
      spec:managedContextSpecSchema.parse(input.managedContext.spec),
      capability:managedContextCapabilitySchema.parse(input.managedContext.capability),
      managedMcpTools:input.managedContext.managedMcpTools&&Object.freeze([...input.managedContext.managedMcpTools]),
      nativeGitAuthor:permit&&Object.freeze({...permit,...(permit.codex?{codex:Object.freeze({...permit.codex,filesystem:Object.freeze({...permit.codex.filesystem})})}:{})}),
    };
    if(managedContext?.nativeGitAuthor&&(input.readOnly||tier.tier==='full'||permit?.codex&&input.driverId!=='codex-app-server'||
      !/^[a-f0-9]{64}$/.test(managedContext.nativeGitAuthor.receiptDigest)||!/^[a-f0-9]{64}$/.test(managedContext.nativeGitAuthor.commandDigest)))
      throw new DriverError('REJECTED','作者执行环境没有准确的 Git 授权或权限档位不符');
    if(managedContext&&(managedContext.capability.driverId!==input.driverId||managedContext.capability.version!==input.executable.version||input.textOnly))
      throw new DriverError('REJECTED','受管上下文原生配置与实际能力凭据不符');
    const subscription=input.codexSubscriptionBinding&&codexSubscriptionBindingSchema.parse(input.codexSubscriptionBinding);
    const boundLogin=!!managedContext&&input.driverId==='codex-app-server'&&input.compatibility.source==='login';
    if(boundLogin!==!!subscription||subscription&&(subscription.profileId!==input.profileId||subscription.version!==input.executable.version||
      subscription.model!==input.model||subscription.requestedEffort!==(input.managedEffort??null)||
      JSON.stringify(codexSubscriptionContinuationBinding(subscription))!==JSON.stringify(codexSubscriptionBindingSchema.parse(input.compatibility.codexSubscriptionBinding))))
      throw new DriverError('REJECTED','受管原生订阅账号、模型和冻结绑定不可核');
    const managedLaunch=managedContext?observeManagedNativeLaunch(input):undefined;
    if(input.workDirectory){
      const qualifiedReader=input.driverId==='claude-sdk'||boundLogin&&!!subscription?.profileScopeDigest;
      if(!qualifiedReader||!managedContext||!input.assertCurrent||input.readOnly!==true)
        throw new DriverError('REJECTED','原任务的独立运行目录仅限已核宿主只读会话');
    }
    if(managedContext&&managedLaunch){
      assertManagedCapabilityMatches(managedContext.capability,managedLaunch);
      this.assertManagedSelection(input.taskId,managedLaunch,input.workDirectory);
      if(!input.managedContext?.verifyEffectiveLaunch)throw new DriverError('REJECTED','受管原生最终启动参数及真实权限尚未核证');
    }
    const cwdIdentity = canonicalPath(input.cwd), stateIdentity = canonicalPath(input.stateRoot);
    const continuationHash = sha256(JSON.stringify({ driver: input.driverId, profile: input.profileId, stateRoot: stateIdentity, cwd: cwdIdentity, compatibility: input.compatibility, ...(input.readOnly ? { readOnly: true } : {}), ...(input.textOnly ? { textOnly: true } : {}), ...(managedContext?{managedRole:managedContext.spec.roleBundleDigest,channel:managedContext.capability.channel}: {}),
      nativeGitAuthor:managedContext?.nativeGitAuthor }));
    let existing = input.authorReworkResume
      ? this.originalWriterBinding(input,input.authorReworkResume,managedLaunch,cwdIdentity,stateIdentity)
      : store.findBinding(input.taskId,input.driverId,continuationHash);
    if (existing && store.sqlite.prepare("SELECT 1 FROM agent_events WHERE task_id=? AND event_type='binding.portable_reset' AND json_extract(payload,'$.bindingId')=? LIMIT 1").get(input.taskId,existing.binding_id)) existing=undefined;
    const capabilities = input.capabilities ?? driver.capabilities?.(input.executable) ?? evaluateCapabilities(input.driverId, input.executable.version).capabilities;
    if(driver.permissions&&capabilities.basic?.state!=='enabled')throw new DriverError('UNSUPPORTED','注册执行器的实际核心协议能力未核证');
    const resumeNativeId = existing?.native_confirmed_at ? existing.native_id ?? undefined : undefined;
    if (mode === 'resume-only' && (!resumeNativeId || capabilities.resume.state !== 'enabled' ||
        expectedBindingId!==undefined&&existing?.binding_id!==expectedBindingId)) return;
    if (resumeNativeId && capabilities.resume.state !== 'enabled') throw new DriverError('UNSUPPORTED', '当前执行器不支持恢复原生会话');
    let managedResumeTurnId: string | undefined;
    if (managedContext && input.driverId === 'codex-app-server' && existing && resumeNativeId) {
      const previous = store.latestDispatchedTurnForBinding(input.taskId, existing.binding_id);
      // An interrupted writer can reach this point only through the exact
      // claimed successor verified by originalWriterBinding above.
      const verifiedRestart=previous?.status==='unknown'&&!!input.authorReworkResume?.interrupted;
      if (!previous?.native_turn_id || (!verifiedRestart&&!['completed', 'failed', 'interrupted'].includes(previous.status)))
        throw new DriverError('REJECTED', '原受管 Codex 回合未核实，不能恢复原生历史');
      managedResumeTurnId = previous.native_turn_id;
    }
    const bindingId = existing?.binding_id ?? store.createBinding({ task_id: input.taskId, driver_id: input.driverId, profile_id: input.profileId, continuation_hash: continuationHash, state_root: stateIdentity, cwd_identity: cwdIdentity });
    store.freezeBinding(bindingId, { compatibility: input.compatibility, stateRoot: stateIdentity, cwd: cwdIdentity });
    const generation = store.nextGeneration(bindingId);
    const runId = randomUUID();
    const launchPlanHash = sha256(JSON.stringify({ driver: input.driverId, executable: input.executable, cwd: input.cwd, tier: tier.tier, model: input.model ?? null, extraArgs: input.extraArgs ?? [], settingSources: input.settingSources ?? null, readOnly: input.readOnly === true, textOnly: input.textOnly===true, envNames: Object.keys(input.env).sort() }));
    store.insertRun({ runId, taskId: input.taskId, projectId: task.project_id, driverId: input.driverId, bindingId, generation, owner: this.deps.host, launchPlanHash });

    const instance = driver.create();
    let markEnded!: () => void;
    const ended = new Promise<void>(r => { markEnded = r; });
    // The pure-text schedule optimizer has a separate, ephemeral preview contract.
    const run: ActiveRun = { runId, taskId: input.taskId, bindingId, generation, driverId: input.driverId, tier: tier.tier, version: input.executable.version, capabilities, model: input.model, defaultModel: input.defaultModel, modelsWithoutImageInput: input.modelsWithoutImageInput, contextWindows: input.contextWindows ? {...input.contextWindows} : undefined, appliedTier: tier.tier, sentModel: !!(resumeNativeId && input.model && input.driverId === 'codex-app-server'), resumed: !!resumeNativeId, readOnly: input.readOnly === true, textOnly:input.textOnly===true, ...(tier.downgraded ? { tierNotice: tier.reason } : {}), instance, projector: new TimelineProjector(input.driverId, Date.now, !input.textOnly,!!managedContext), turnId: null, closing: false, ended, markEnded };
    run.managedContext=managedContext;run.managedLaunch=managedLaunch;run.boundCodexSubscription=!!subscription;
    run.prepareNativeGitExecutor=input.managedContext?.prepareNativeGitExecutor;
    this.runs.set(runId, run);
    run.opening = true;
    if (mode === 'resume-only') run.prewarmNativeId = resumeNativeId;
    run.assertCurrent = managedLaunch?()=>{
      input.assertCurrent?.();run.integration?.assertCurrent?.();
      assertManagedLaunchUnchanged(input,managedLaunch);
      this.assertManagedSelection(run.taskId,managedLaunch,input.workDirectory);
    }:input.assertCurrent;
    instance.on(e => this.onDriverEvent(run, e));
    const startupCancelled = () => run.opening === true && (run.closing || input.startCancelled?.() === true);
    const assertStarting = () => {
      if (startupCancelled()) throw new DriverError('STATE', '启动已停止');
    };
    let forkAttempted = false;
    try {
      run.integration = await input.integrate?.({ runId, bindingId, generation, nativeId: resumeNativeId, startupCancelled });
      const authorPermissions=managedContext?.nativeGitAuthor?.codex?.profile;
      const integrationPermissions=run.integration?.codexCliPermissions;
      if(authorPermissions&&integrationPermissions!==undefined&&integrationPermissions!==authorPermissions)
        throw new DriverError('REJECTED','Codex 作者具名权限与宿主集成配置冲突');
      const codexCliPermissions=authorPermissions??integrationPermissions;
      const skillDiscovery=run.integration?.nativeSkillDiscovery;
      if(skillDiscovery){
        if(managedContext||input.readOnly||input.textOnly||input.driverId!=='codex-app-server'||capabilities.skills.state!=='enabled'||
          !supportsCodexSkillOnlyDiscovery(input.executable.version)||!run.integration?.assertNativeSkillDiscoveryCurrent||!instance.verifyNativeSkillDiscovery)
          throw new DriverError('REJECTED','普通 Skill 目录发现的实际启动资格不符');
        run.integration.assertNativeSkillDiscoveryCurrent();
      }
      if (input.hostBusinessInstructions) {
        run.hostBusinessInstructions = input.hostBusinessInstructions + '\n' + browserInstructions(run.integration?.browserEntry, run.readOnly);
      }
      assertStarting();
      const extraArgs = [...(input.extraArgs ?? []), ...(run.integration?.extraArgs ?? [])];
      const env = { ...input.env, ...run.integration?.env };
      const finalLaunchHash = sha256(JSON.stringify({ initial: launchPlanHash, extraArgs, envNames: Object.keys(env).sort(), mcp: run.integration?.mcpServers, projectContextMcp: run.integration?.projectContextMcp, browserMcp: run.integration?.browserMcp, claudeMcp: run.integration?.claudeMcp, skills: run.integration?.skillRoots, nativeSkillDiscovery:skillDiscovery,plugins: run.integration?.plugins,hostBusinessCli:run.integration?.hostBusinessCli,claudeSettings:run.integration?.claudeSettings,codexCliPermissions,
        managedMcpTools:managedContext?.managedMcpTools,nativeGitAuthor:managedContext?.nativeGitAuthor }));
      if (store.sqlite.prepare("UPDATE capability_runs SET launch_plan_hash=? WHERE run_id=? AND launch_plan_hash=? AND state IN ('preparing','prepared') AND pid IS NULL").run(finalLaunchHash, runId, launchPlanHash).changes !== 1) throw new DriverError('REJECTED', '启动计划已变化或已经启动');
      if (!run.integration?.attached) store.freezeNativeRun(runId, { version: input.executable.version, capabilities, launchPlanHash: finalLaunchHash });
      await run.integration?.beforeFork?.();
      assertStarting();
      const storedGoal = !managedContext&&input.driverId === 'antigravity-acp' && resumeNativeId ? store.goal(run.taskId) : null;
      const resumedGoal = storedGoal?.bindingId === bindingId && storedGoal?.status === 'active' ? storedGoal.objective : undefined;
      const openOptions:DriverOpenOptions={
        resumedGoal,
        executable: input.executable, modelCache: input.modelCache, hostBusinessInstructions: run.hostBusinessInstructions, managedContext:run.managedContext?.spec,
        managedEffort:managedLaunch?.effort??undefined,
        codexSubscriptionBinding:subscription,
        cwd: input.cwd, env, model: input.model, tier: tier.tier, resumeNativeId, managedResumeTurnId, extraArgs, settingSources: input.settingSources,nativeProjectSkillRoots:input.nativeProjectSkillRoots,
        mcpServers: run.integration?.mcpServers, projectContextMcp: run.integration?.projectContextMcp,
        browserMcp: run.integration?.browserMcp, claudeMcp: run.integration?.claudeMcp,
        skillRoots: capabilities.skills.state === 'enabled' ? run.integration?.skillRoots : undefined,
        nativeSkillDiscovery:skillDiscovery,
        plugins: run.integration?.plugins, hostBusinessCli: run.integration?.hostBusinessCli,
        claudeSettings: run.integration?.claudeSettings, codexCliPermissions,
        stopWhenWaiting: input.stopWhenWaiting, recoverGoals: !input.textOnly&&!managedContext&&capabilities.goal.state === 'enabled', readOnly: input.readOnly, textOnly:input.textOnly,
        requiredMcpServers: Object.keys(run.integration?.mcpServers ?? {}), managedMcpTools:managedContext?.managedMcpTools,nativeGitAuthor:managedContext?.nativeGitAuthor,
        assertStarting, startupSignal: input.startupSignal,
        beforeThreadOpen: skillDiscovery?async()=>{run.integration?.assertNativeSkillDiscoveryCurrent?.();await run.integration?.beforeThreadOpen?.();run.integration?.assertNativeSkillDiscoveryCurrent?.();assertStarting();}:run.integration?.beforeThreadOpen,
        beforeInitialize: async () => { await run.registration; assertStarting(); },
      };
      if(managedLaunch&&managedContext){
        run.assertCurrent?.();
        const observation=observeManagedEffectiveLaunch(managedLaunch,{runId,bindingId,generation},openOptions);
        if(input.managedContext?.verifyEffectiveLaunch?.(observation,openOptions)!==true)
          throw new DriverError('REJECTED','受管原生最终启动参数及真实权限尚未核证');
        // A host adapter must not change the actual final projection while
        // approving it. This is an observation receipt, not actual ACL proof.
        run.assertCurrent?.();
        if(observeManagedEffectiveLaunch(managedLaunch,{runId,bindingId,generation},openOptions).effectiveConfigurationDigest!==observation.effectiveConfigurationDigest)
          throw new DriverError('REJECTED','受管原生最终启动配置在核证期间已变化');
        run.managedEffectiveLaunch=observation;
        const writer=managedLaunch.codexAuthor;
        store.tx(emit=>emit(run.taskId,'managed_context.launch_observed',{runId,bindingId,generation,driverId:input.driverId,version:input.executable.version,
          executableDigest:managedLaunch.executableDigest,configurationDigest:managedLaunch.configurationDigest,effectiveConfigurationDigest:observation.effectiveConfigurationDigest,
          profileRuntimeFingerprint:managedLaunch.profileRuntimeFingerprint,capabilityProofId:managedContext.capability.proofId,capabilityProofDigest:managedContext.capability.proofDigest,
          ...(writer&&managedContext.nativeGitAuthor?.codex?{writerResume:{schema:1,preparedDigest:managedContext.nativeGitAuthor.receiptDigest,
            profileDigest:writer.profileDigest,readerRuntimeFingerprint:writer.readerRuntimeFingerprint}}:{})}));
      }
      forkAttempted = true;
      const opened = await instance.open(openOptions);
      await run.registration;
      assertStarting();
      if (run.closing || this.runs.get(runId) !== run) throw new DriverError('EXITED', '执行器在会话就绪前退出');
      if (mode === 'resume-only' && (!opened.confirmed || opened.nativeId !== resumeNativeId)) throw new DriverError('PROTOCOL', '预恢复未确认原会话');
      if(skillDiscovery){
        run.integration?.assertNativeSkillDiscoveryCurrent?.();
        try{assertCodexSkillDiscoveryReceipt(skillDiscovery,input.cwd,opened.nativeSkillDiscovery);}
        catch(error){throw new DriverError('REJECTED',(error as Error).message);}
        run.nativeSkillDiscoveryCwd=opened.nativeSkillDiscovery!.cwd;
        store.tx(emit=>emit(run.taskId,'skill.native_discovery',{runId,bindingId,generation,nativeId:opened.nativeId,driverId:input.driverId,version:input.executable.version,
          receipt:opened.nativeSkillDiscovery,consumption:'not-proven',authorization:'unchanged'}));
        store.addHostItem(input.taskId,null,'system_notice',{code:'ordinarySkillNativeDirectoryReady',title:'本次已选 Skill 已由原生目录发现',detail:'仅核准确目录和来源；不代表已经读取方法正文，也不增加 MCP、CLI 或其他权限。'});
      }else if(opened.nativeSkillDiscovery)throw new DriverError('REJECTED','未申请的原生 Skill 发现回执');
      if(managedContext){
        if(subscription&&(!opened.nativeSelection||opened.nativeSelection.model!==subscription.model||opened.nativeSelection.effort!==subscription.effectiveEffort))
          throw new DriverError('REJECTED','原订阅执行器未确认准确实际模型及推理档位');
        if(resumeNativeId&&opened.nativeId!==resumeNativeId)throw new DriverError('PROTOCOL','受管角色原生恢复返回非原会话');
        if(opened.nativeSelection&&managedLaunch&&(opened.nativeSelection.model!==managedLaunch.model||
          managedLaunch.effort!==null&&opened.nativeSelection.effort!==managedLaunch.effort))
          throw new DriverError('REJECTED','受管原生已公布的实际模型/档位与原核证配置不同');
        const transport=assertManagedTransport(opened.managedContextTransport,managedContext.spec);
        if(transport.channel!==managedContext.capability.channel)throw new DriverError('REJECTED','实际原生角色通道与经核能力不符');
        run.managedContext={...managedContext,transport};
        store.tx(emit=>emit(run.taskId,'managed_context.transport',{runId,bindingId,generation,nativeId:opened.nativeId,nativeConfirmed:opened.confirmed,
          driverId:input.driverId,version:input.executable.version,capabilityProofId:managedContext.capability.proofId,capabilityProofDigest:managedContext.capability.proofDigest,transport}));
      }
      if (opened.confirmed) store.confirmNative(bindingId, opened.nativeId);
      run.opening = false;
      run.prewarmNativeId = undefined;
      const optional = [['mcp', 'MCP 业务通道'], ['resume', '原生会话恢复'], ['steer', '插话'], ['skills', 'Skill 目录'], ['approvalsReviewer', '审批审阅档位']] as const;
      const unavailable = optional.filter(([name]) => capabilities[name].reason === 'probe-unavailable').map(([, label]) => label);
      if (unavailable.length) store.addHostItem(input.taskId, null, 'system_notice', { severity: 'warning', code: 'optionalProtocolUnavailable', title: `当前执行器不支持${unavailable.join('、')}`, detail: '基本对话仍可使用。' });
      if (opened.browserMcpReady === false) {
        if (input.hostBusinessInstructions) {
          run.hostBusinessInstructions = input.hostBusinessInstructions + '\n' + browserInstructions(undefined, run.readOnly);
        }
        store.addHostItem(input.taskId, null, 'system_notice', {
          severity: 'warning', code: 'browserMcpUnavailable', title: '内置浏览器工具尚未就绪', detail: 'Claude Code 启动时未确认浏览器 MCP 工具。基本对话仍可使用。',
        });
      }
      if (opened.projectContextMcpReady === false) {
        store.addHostItem(input.taskId, null, 'system_notice', {
          severity: 'warning', code: 'projectContextMcpUnavailable', title: '项目上下文 MCP 不可用',
          detail: '启动时未确认项目上下文工具。可使用已启用的数据库和 SSH 诊断 Skill。',
        });
      }
      // 档案没有指定默认模型时，用执行器报告的原生默认（复核 FR03）。
      if (!run.defaultModel && opened.defaultModel) run.defaultModel = opened.defaultModel;
      run.nativeSelection = opened.nativeSelection;
      run.hostBusinessInstructionsInstalled = opened.hostBusinessInstructionsInstalled;
      store.tx(emit => emit(run.taskId, 'run.session_ready', { runId, bindingId, resumed: !!resumeNativeId, background: mode === 'resume-only',
        ...(managedResumeTurnId ? { verifiedManagedResumeTurnId: managedResumeTurnId } : {}),
        ...(run.driverId==='codex-app-server'&&run.version===codexUsageVersion?{codexUsageProtocol}:{}),
        ...(opened.browserMcpReady !== undefined ? { browserMcp: opened.browserMcpReady ? 'ready' : 'unavailable' } : {}),
        ...(input.hostBusinessInstructions ? { businessContext: opened.hostBusinessInstructionsInstalled ? 'developer' : 'history' } : {}) }));
      if (instance.modelCatalog&&!managedContext) {
        const catalogStarted = performance.now();
        let publishFirst!: (models: DriverModel[] | undefined) => void;
        run.firstModelCatalog = new Promise(resolve => { publishFirst = resolve; });
        run.modelCatalog = instance.modelCatalog(publishFirst).then(models => {
          if (this.runs.get(runId) !== run || run.closing) return undefined;
          run.models = models.slice(0, 200).map(model => ({
            id: model.id.slice(0, 256), name: model.name.slice(0, 160),
            ...(model.resolvedId ? { resolvedId: model.resolvedId.slice(0, 256) } : {}),
            efforts: model.efforts.slice(0, 12).map(effort => effort.slice(0, 24)),
            defaultEffort: model.defaultEffort?.slice(0, 24),
            ...(model.isDefault ? { isDefault: true } : {}),
          }));
          store.tx(emit => emit(run.taskId, 'run.models', { runId, elapsedMs: Math.round(performance.now() - catalogStarted) }));
          return run.models;
        }).catch(() => undefined);
        void run.modelCatalog.then(publishFirst);
      }
    } catch (e) {
      // 已启动原生进程时，取消和打开失败都按真实退出收口（复核 NR02）。
      run.closing = true;
      const cancelled = input.startCancelled?.() === true;
      run.openError = cancelled ? undefined : !forkAttempted ? 'OPEN_FAILED_UNFORKED' : e instanceof DriverError ? e.code : 'OPEN_FAILED';
      await instance.close().catch(() => {});
      if (run.exitFinishing) await run.exitFinishing.catch(() => {});
      if (!store.run(runId)?.pid) {
        await run.integration?.cancelBeforeFork?.().catch(() => {});
        run.integration?.projectRuntime?.release();
      }
      if (this.runs.has(runId)) {
        if (!store.run(runId)?.pid) { store.finishRun(runId, input.taskId, cancelled ? 'stopped' : 'failed', run.openError ?? null); this.runs.delete(runId); run.markEnded(); }
        else store.markRunStopping(runId, input.taskId);
      }
      throw e;
    }
    return { runId, taskId: input.taskId, bindingId, generation, driverId: input.driverId, tier: tier.tier, version: input.executable.version, capabilities, model: input.model, defaultModel: run.defaultModel, ...(run.tierNotice ? { tierNotice: run.tierNotice } : {}) };
  }

  private writeNotice(run: ActiveRun, item: ItemUpsert, turnId: string | null) {
    this.deps.store.upsertItem({
      taskId: run.taskId, runId: run.runId, turnId,
      nativeKey: `${run.bindingId}:${run.generation}:${item.key}`,
      type: item.type, payload: item.payload, terminalState: item.terminal ?? null,
    });
  }

  private writeProjected(run: ActiveRun, item: ItemUpsert, turnId: string | null) {
    const key = item.type === 'assistant_message' && turnId ? `assistant:${turnId}:${item.key}` : item.key;
    this.deps.store.upsertItem({ taskId: run.taskId, turnId, runId: run.runId,
      nativeKey: `${run.bindingId}:${run.generation}:${key}`, type: item.type, payload: item.payload, terminalState: item.terminal ?? null });
  }

  private flushAssistantWrites(run: ActiveRun) {
    clearTimeout(run.assistantTimer);
    run.assistantTimer = undefined;
    if (this.runs.get(run.runId) !== run) return;
    for (const entry of run.assistantWrites?.values() ?? []) {
      const pending = entry.pending;
      if (!pending) continue;
      try {
        this.writeProjected(run, pending, entry.turnId);
        entry.pending = undefined;
      } catch (error) {
        // Keep the cumulative draft for the next update/finalization. A timer
        // must not surface an unhandled main-process exception.
        for (const listener of this.live) try { listener({ taskId: run.taskId, runId: run.runId,
          event: { type: 'diagnostic', message: `流式正文保存失败：${(error as Error).message}` } }); } catch { /* subscriber owns failure */ }
      }
    }
  }

  private projectItem(run: ActiveRun, event: DriverEvent, item: ItemUpsert) {
    if (run.driverId === 'codex-app-server' && item.type === 'command_execution') {
      const started = event.type === 'native' && event.name === 'item/started'
        ? event.payload as { threadId?: unknown; turnId?: unknown } | null : null;
      const nativeTurnId = event.type === 'item.completed' ? event.nativeTurnId : started?.turnId;
      const nativeThreadId = event.type === 'item.completed' ? event.nativeThreadId : started?.threadId;
      const { store } = this.deps;
      const binding = store.binding(run.bindingId);
      if (nativeThreadId && (!binding?.native_confirmed_at || nativeThreadId !== binding.native_id)) return;
      const owner = typeof nativeTurnId === 'string' && nativeTurnId ? store.turnByNative(run.runId, nativeTurnId) : undefined;
      if (owner && nativeThreadId) {
        this.writeProjected(run, { ...item, key: codexCommandItemKey(owner.turn_id, item.key) }, owner.turn_id);
      } else if (!nativeThreadId && !run.managedContext && (owner || !nativeTurnId)) {
        // Legacy ordinary events may omit their thread identity. Keep their display rows paired.
        this.writeProjected(run, item, owner?.turn_id ?? run.turnId);
      }
      return;
    }
    if (item.type !== 'assistant_message') { this.writeProjected(run, item, run.turnId); return; }
    let turnId = run.turnId;
    if (event.type === 'item.completed' && event.nativeTurnId) {
      const owner = this.deps.store.turnByNative(run.runId, event.nativeTurnId);
      if (!owner) return; // never attach an unowned native reply to a newer turn
      turnId = owner.turn_id;
    }
    const writes = run.assistantWrites ??= new Map();
    if (item.terminal === 'unconfirmed' && item.payload.streamPartial) {
      // A terminal event can arrive during a turn handoff. The captured
      // checkpoint identity, not the currently selected turn, owns its text.
      const previous = [...writes.values()].find(entry => entry.itemKey === item.key);
      if (previous) turnId = previous.turnId;
    }
    if (!turnId) return; // a foreground text item needs its recorded turn
    const slot = JSON.stringify([turnId, item.key]);
    const entry = writes.get(slot);
    if (!item.terminal && item.payload.streamPartial) {
      if (!entry) {
        // Establish the timeline position synchronously before tools or other
        // messages get an ordinal, then coalesce cumulative revisions.
        this.writeProjected(run, item, turnId);
        writes.set(slot, { turnId, itemKey: item.key });
      } else {
        entry.pending = item;
        if (!run.assistantTimer) {
          run.assistantTimer = setTimeout(() => this.flushAssistantWrites(run), ASSISTANT_CHECKPOINT_MS);
          run.assistantTimer.unref();
        }
      }
      return;
    }
    this.writeProjected(run, item, turnId);
    writes.delete(slot);
    if (!writes.size) { clearTimeout(run.assistantTimer); run.assistantTimer = undefined; }
  }

  private projectLifecycleNotice(run: ActiveRun, event: NativeNotice, discardUnresolved = false) {
    const { store } = this.deps;
    const payload = event.payload as {threadId?: string; turnId?: string; session_id?: string; parent_tool_use_id?: string} | null;
    const codex = run.driverId === 'codex-app-server';
    const binding = store.binding(run.bindingId);
    const reportedId = codex ? payload?.threadId : payload?.session_id;
    const confirmedId = binding?.native_confirmed_at ? binding.native_id : null;
    if (payload?.parent_tool_use_id || reportedId && confirmedId && reportedId !== confirmedId) return true;
    if (reportedId && !confirmedId && !discardUnresolved) return false;
    const owned = !!confirmedId && reportedId === confirmedId;
    const nativeTurn = codex && owned && payload?.turnId ? store.turnByNative(run.runId, payload.turnId) : undefined;
    if (codex && owned && payload?.turnId && !nativeTurn && !discardUnresolved) return false;

    for (const item of run.projector.project(event)) {
      if (item.payload.code === 'mcpStartup') {
        this.writeNotice(run, { ...item, payload: { ...item.payload, diagnosticOnly: true } }, null);
        if (!owned || (payload?.turnId && !nativeTurn)) continue;
        if (nativeTurn || run.firstNativeTurnStarted) {
          if (item.payload.status === 'failed') {
            const turnId = nativeTurn?.turn_id ?? null;
            this.writeNotice(run, { ...item, key: `${item.key}:warning:${turnId ?? 'session'}` }, turnId);
          }
          continue;
        }
        const failures = run.mcpFailures ??= new Map();
        if (item.payload.status === 'failed') {
          if (failures.size < 200 || failures.has(item.key)) failures.set(item.key, item);
        } else failures.delete(item.key);
        this.publishMcpFailures(run);
      } else {
        let turnId = nativeTurn?.turn_id ?? null;
        if (!codex && owned) {
          const origins = run.claudeHookTurns ??= new Map();
          if (origins.size < 200 && !origins.has(item.key)) origins.set(item.key, run.turnId);
          turnId = origins.get(item.key) ?? null;
          if (item.terminal) origins.delete(item.key);
        }
        const scoped = turnId || (!codex && owned);
        this.writeNotice(run, scoped ? item : { ...item, payload: { ...item.payload, diagnosticOnly: true } }, turnId);
      }
    }
    return true;
  }

  private publishMcpFailures(run: ActiveRun) {
    if (!run.mcpFailures?.size || !run.turnId || !this.deps.store.turn(run.turnId)?.native_turn_id) return;
    for (const item of run.mcpFailures.values()) {
      this.writeNotice(run, { ...item, key: `${item.key}:warning:${run.turnId}` }, run.turnId);
    }
    run.mcpFailures.clear();
  }

  private flushLifecycleNotices(run: ActiveRun, discardUnresolved = false) {
    run.pendingNotices = run.pendingNotices?.filter(event => !this.projectLifecycleNotice(run, event, discardUnresolved));
    if (!discardUnresolved) this.publishMcpFailures(run);
  }

  private scheduleOwner(run:ActiveRun,nodeId?:string):ScheduledOwner|undefined{
    const store=this.deps.store,known=nodeId?run.scheduledNodeOwners?.get(nodeId):undefined;
    if(known){
      const current=store.scheduledExecution(known.turnId);
      if(current&&current.occurrenceId===known.occurrenceId&&['running','waiting','unknown'].includes(current.status))return current;
      if(!run.turnId||run.nativeNodes?.has(nodeId!))return;
    }
    const owner=store.scheduledNativeOwner(run.taskId,run.runId,run.turnId,nodeId);
    if(owner&&nodeId)(run.scheduledNodeOwners??=new Map()).set(nodeId,owner);
    return owner;
  }
  private retireScheduledNodeRequests(run:ActiveRun,owner:ScheduledOwner,nodeId:string){
    const {store}=this.deps;
    for(const request of store.pendingRequests(run.taskId)){
      if(request.class!=='native'||!request.origin.nodeId||request.origin.runId!==run.runId||this.responding.has(request.requestId))continue;
      if(store.scheduledExecution(request.origin.turnId)?.occurrenceId!==owner.occurrenceId)continue;
      if(request.origin.nodeId===nodeId)store.retireRequest(request.requestId,'native-node-ended');
    }
  }
  private recordScheduledNativeNode(run:ActiveRun,owner:ScheduledOwner,nodeId:string,state:string,nativeRunId?:string,reason?:string){
    this.deps.store.upsertItem({taskId:run.taskId,turnId:owner.turnId,runId:run.runId,nativeKey:`${run.bindingId}:${run.generation}:schedule-node:${owner.occurrenceId}:${nodeId}`,nodeId,type:'system_notice',payload:{code:'schedule_native_node_state',title:'定时任务原生子 Agent',state,nativeRunId,reason,detail:state==='running'?'原生子 Agent 执行中':state==='completed'?'原生子 Agent 已完成':state==='rebound'?'原生子 Agent 标识已更新':'原生子 Agent 未成功结束'},terminalState:state==='running'?null:state==='completed'?'completed':state==='rebound'?'unconfirmed':'failed'});
  }

  private handleScheduledQuestion(run:ActiveRun,e:Extract<DriverEvent,{type:'request'}>,owner:NonNullable<ReturnType<AgentStore['scheduledExecution']>>,kind:ScheduleQuestionKind){
    const {store}=this.deps;
    const key=`${owner.turnId}:${e.requestKey}`,seen=run.scheduledQuestionKeys??=new Set();
    if(seen.has(key))return;seen.add(key);
    const prior=store.scheduledQuestions(owner.occurrenceId);
    const repeated=prior.length>=1;
    const identity={taskId:run.taskId,turnId:owner.turnId,runId:run.runId,nativeKey:`${run.bindingId}:${run.generation}:schedule-question:${key}`,nodeId:e.nodeId,type:'system_notice'};
    const question=questionSummary(e.payload);
    const write=(state:ScheduleQuestionState)=>store.upsertItem({...identity,payload:{code:SCHEDULE_QUESTION_CODE,kind,state,question,nativeRequest:e.requestKey,severity:state==='unconfirmed'||state==='stopped'?'warning':'info',title:kind==='fixed_context'?'已按 WillYou 内置调度规则处理':kind==='optimization'?'提示词优化不需要执行问答':'正式计划已处理业务澄清',detail:state==='stopped'?'重复请求，已停止并保留本轮结果':state==='unconfirmed'?'原生回应未确认，请核对本轮结果':state==='declining'?'正在通知执行器沿用已确认规则':'已通知执行器继续，缺少必要规则时汇报'},terminalState:state==='declining'?null:state==='declined'?'completed':'failed'});
    write('declining');
    const sameTurn=()=>{try{return this.runs.get(run.runId)===run&&(run.turnId===owner.turnId||run.turnId===null&&!!e.nodeId&&this.scheduledNativeBusy(run.runId,owner.occurrenceId)&&['running','waiting'].includes(store.scheduledExecution(owner.turnId)?.status??''));}catch{return false;}};
    const stop=()=>{
      if(!sameTurn())return;
      void run.instance.interrupt().catch(()=>{if(sameTurn())void this.close(run.runId).catch(()=>{});});
      const timer=setTimeout(()=>{if(sameTurn())void this.close(run.runId).catch(()=>{});},5_000);timer.unref();
    };
    let timer:ReturnType<typeof setTimeout>|undefined;
    void Promise.race([Promise.resolve().then(()=>run.instance.respond(e.requestKey,scheduledQuestionDecline(run.driverId,kind))),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('native request response timeout')),5_000);timer.unref();})]).then(()=>{
      if(repeated){write('stopped');stop();}else write('declined');
    },()=>{write('unconfirmed');stop();}).catch(()=>{try{stop();}catch{/* Storage may already be closed during shutdown. */}}).finally(()=>clearTimeout(timer));
  }

  private onDriverEvent(run: ActiveRun, e: DriverEvent) {
    const { store } = this.deps;
    try {
      if(e.type==='codex-subscription-check'){
        if(run.driverId!=='codex-app-server'||!run.boundCodexSubscription||run.closing||this.runs.get(run.runId)!==run)return;
        const observation=codexSubscriptionObservationSchema.safeParse(e.observation);
        if(observation.success)store.tx(emit=>emit(run.taskId,'run.codex_subscription_checked',{
          schema:1,runId:run.runId,bindingId:run.bindingId,generation:run.generation,turnId:run.turnId,...observation.data,
        }));
        return;
      }
      if(e.type==='managed-context-discontinuity'){
        if(run.managedContext?.capability.notification.kind!=='verified'||run.closing||this.runs.get(run.runId)!==run)return;
        const turn=run.turnId&&store.turn(run.turnId),binding=store.binding(run.bindingId);
        try{
          const phase=e.phase,compactionId=e.nativeCompactionId;
          if(!binding?.native_confirmed_at||binding.native_id!==e.nativeSessionId||
            !e.nativeEventKey||e.nativeEventKey.length>512||!this.managedContextInvalidation||
            ((phase!==undefined||compactionId!==undefined)&&
              ((phase!=='started'&&phase!=='completed')||typeof compactionId!=='string'||!compactionId||compactionId.length>512)))
            throw Error('受管原生压缩通知身份或失效入口不可核');
          const previous=store.sqlite.prepare("SELECT payload FROM agent_events WHERE task_id=? AND event_type='managed_context.native_discontinuity' AND json_extract(payload,'$.nativeEventKey')=? ORDER BY seq LIMIT 1").pluck().get(run.taskId,e.nativeEventKey);
          if(typeof previous==='string'){
            const old=JSON.parse(previous) as {bindingId?:string;nativeSessionId?:string;nativeTurnId?:string;trigger?:string;phase?:string;nativeCompactionId?:string};
            if(old.bindingId!==run.bindingId||old.nativeSessionId!==e.nativeSessionId||old.nativeTurnId!==e.nativeTurnId||
              old.trigger!==e.trigger||old.phase!==phase||old.nativeCompactionId!==compactionId)
              throw Error('原生压缩通知原键与先前实际收据冲突');
            return; // An already consumed native event must not erase a subsequent valid read.
          }
          if(!turn||turn.run_id!==run.runId||turn.native_turn_id!==e.nativeTurnId){
            const terminal=store.sqlite.prepare("SELECT 1 FROM agent_turns WHERE task_id=? AND run_id=? AND native_turn_id=? AND status IN ('completed','failed','canceled','interrupted')").get(run.taskId,run.runId,e.nativeTurnId);
            if(terminal)return; // Late notice for a provably ended turn of this exact run.
            throw Error('受管原生压缩通知不属于当前实际回合');
          }
          const record=(lateStart=false)=>store.tx(emit=>emit(run.taskId,'managed_context.native_discontinuity',{runId:run.runId,bindingId:run.bindingId,generation:run.generation,
            turnId:turn.turn_id,nativeSessionId:e.nativeSessionId,nativeTurnId:e.nativeTurnId,nativeEventKey:e.nativeEventKey,trigger:e.trigger,
            ...(phase?{phase,nativeCompactionId:compactionId,...(lateStart?{lateStart:true}:{})}:{})}));
          if(phase&&compactionId){
            const progress=run.managedContextCompactions??=new Map();
            const boundary=progress.get(compactionId)??{};
            if(phase==='started'?boundary.startKey:boundary.completionKey)throw Error('同一原生压缩边界出现不同事件原键');
            if(phase==='started'&&boundary.completionKey){
              // A late start cannot reopen an already completed boundary or
              // discard a subsequent valid read.
              record(true);progress.set(compactionId,{...boundary,startKey:e.nativeEventKey});return;
            }
            // Hold both reads and effects through the synchronous invalidation
            // and durable observation. Completion releases only this boundary.
            run.managedContextCompacting=true;
            this.managedContextInvalidation({taskId:run.taskId,runId:run.runId,turnId:turn.turn_id,event:e});
            record();
            progress.set(compactionId,{...boundary,...(phase==='started'?{startKey:e.nativeEventKey}:{completionKey:e.nativeEventKey})});
            run.managedContextCompacting=[...progress.values()].some(b=>!!b.startKey&&!b.completionKey);
          }else{
            // Single-boundary adapters retain the same synchronous behavior.
            this.managedContextInvalidation({taskId:run.taskId,runId:run.runId,turnId:turn.turn_id,event:e});
            record();
          }
        }catch(error){
          run.managedContextCompacting=true;
          void this.close(run.runId).catch(()=>{});
          store.addHostItem(run.taskId,run.turnId,'error',{message:'受管原生上下文保续确认失败，已停止本次运行：'+(error as Error).message});
        }
        return;
      }
      const owner=e.type==='request'?this.scheduleOwner(run,e.nodeId):undefined;
      if(e.type==='request'&&e.kind==='user_input'&&owner){
        const kind=scheduleQuestionKind(owner.trigger,run.driverId,e.payload);
        if(kind){try{this.handleScheduledQuestion(run,e,owner,kind);}catch(error){void run.instance.interrupt().catch(()=>{});throw error;}return;}
      }
      for (const l of [...this.live]) { try { l({ taskId: run.taskId, runId: run.runId, event: e }); } catch { /* 订阅者自身负责 */ } }
      if (e.type === 'native' && run.driverId==='codex-app-server' && e.name==='thread/tokenUsage/updated') {
        const p=e.payload as {threadId?:string;tokenUsage?:{last?:{totalTokens?:number};modelContextWindow?:number}};
        const binding=store.binding(run.bindingId), used=p?.tokenUsage?.last?.totalTokens, window=p?.tokenUsage?.modelContextWindow;
        if(binding?.native_confirmed_at && p?.threadId===binding.native_id && typeof used==='number'&&Number.isFinite(used)&&used>=0) {
          store.tx(emit=>emit(run.taskId,'binding.context_usage',{bindingId:run.bindingId,nativeId:binding.native_id,usedTokens:used,windowTokens:typeof window==='number'&&window>0?window:undefined, model:run.appliedModel??run.model}));
        }
        if(run.version===codexUsageVersion)store.recordCodexThreadUsage(run.taskId,run.runId,e.payload);
        return;
      }
      if (e.type === 'native' && LIFECYCLE_NOTICES.has(e.name)) {
        if (!this.projectLifecycleNotice(run, e)) {
          const pending = run.pendingNotices ??= [];
          if (pending.length >= 200) this.projectLifecycleNotice(run, pending.shift()!, true);
          pending.push(e);
        }
        return;
      }
      // Partial Claude blocks belong only to the turn that dispatched the query.
      if (run.driverId === 'claude-sdk' && !run.turnId && e.type === 'native' && e.name === 'stream_event') return;
      for (const item of run.projector.project(e)) {
        this.projectItem(run, e, item);
        if (item.type === 'subagent' && item.payload.nativeNodeIds && run.instance.nativeChildHistory) for (const nodeId of item.payload.nativeNodeIds as string[]) this.captureNode(run, nodeId);
      }
      switch (e.type) {
        case 'process': {
          // PID 来自本宿主自己启动的 ChildProcess；出生身份由进程身份读取器核对（取不到时只记 PID）。
          const identity = this.deps.processes.read(e.pid);
          store.attachRunProcess(run.runId, run.taskId, e.pid, identity?.pid === e.pid ? identity.startedAt : null);
          if (run.integration?.attached) {
            run.registration = run.integration.attached(e.pid);
            void run.registration.catch(error => {
              run.openError = 'IDENTITY_REGISTRATION_FAILED';
              if (run.opening && run.prewarmNativeId) return; // The speculative open owns its cleanup.
              store.addHostItem(run.taskId, run.turnId, 'error', { message: `业务运行身份登记失败：${(error as Error).message}` });
              void this.close(run.runId);
            });
          }
          break;
        }
        case 'model_cache':
          store.tx(emit => emit(run.taskId, 'run.model_cache_checked', { runId: run.runId, result: e.result, elapsedMs: e.elapsedMs }));
          break;
        case 'session':
          if (run.prewarmNativeId && e.nativeId !== run.prewarmNativeId) break;
          store.confirmNative(run.bindingId, e.nativeId);
          this.flushLifecycleNotices(run);
          break;
        case 'turn.started':
          if (run.turnId) store.startTurn(run.turnId, e.nativeTurnId,
            run.driverId==='codex-app-server'&&run.version===codexUsageVersion&&e.clientInputId===e.codexUsageStart?.clientInputId?
              e.codexUsageStart:undefined);
          else if (!e.clientInputId) {
            if(run.managedContext){
              store.tx(emit=>emit(run.taskId,'managed_context.unexpected_native_turn',{runId:run.runId,bindingId:run.bindingId,generation:run.generation,nativeTurnId:e.nativeTurnId}));
              void this.close(run.runId).catch(()=>{});break;
            }
            if (run.futureModelChoice) { run.appliedModel=run.futureModelChoice.model; run.appliedEffort=run.futureModelChoice.effort; run.futureModelChoice=undefined; }
            run.turnId = store.acceptAutoTurn(run.taskId, run.runId, e.nativeTurnId);
            if (this.held.has(run.taskId)) void run.instance.interrupt().catch(() => {});
          }
          if (store.goal(run.taskId)?.status === 'active') store.countGoalTurn(run.taskId);
          this.flushLifecycleNotices(run);
          run.firstNativeTurnStarted = true;
          break;
        case 'catalog': run.catalog = { commands: e.commands.slice(0, 200), skills: e.skills.slice(0, 500) }; break;
        case 'goal': {
          const before = store.goal(run.taskId);
          const heldActive = this.held.has(run.taskId) && e.status === 'active' && run.driverId === 'codex-app-server';
          if (heldActive) void run.instance.goal?.({ kind: 'pause' }).catch(() => {});
          // Codex replays the current paused goal when resuming the thread. Keep the host's
          // waiting reason only when the binding and native goal version are unchanged.
          const sameWaitingPause = run.driverId === 'codex-app-server' && e.status === 'paused'
            && before?.status === 'paused' && before.pausedReason === 'waiting_children'
            && before.bindingId === run.bindingId && before.objective === e.objective
            && Number.isFinite(e.nativeCreatedAt) && e.nativeCreatedAt === before.nativeCreatedAt
            && Number.isFinite(e.nativeUpdatedAt) && e.nativeUpdatedAt === before.nativeUpdatedAt;
          const pausedReason = sameWaitingPause ? 'waiting_children' : heldActive ? before?.pausedReason ?? 'user' : undefined;
          if (run.driverId === 'antigravity-acp' && before?.status === 'active' && e.status === 'complete' && run.turnId) {
            const startedAt = store.inputForTurn(run.turnId)?.started_at;
            if (startedAt) store.addGoalTime(run.taskId, (Date.now() - Date.parse(startedAt)) / 1000);
          }
          store.upsertGoal({ taskId: run.taskId, bindingId: run.bindingId, objective: e.objective, status: heldActive ? 'paused' : e.status, pausedReason, timeUsedSeconds: e.timeUsedSeconds, nativeCreatedAt: e.nativeCreatedAt, nativeUpdatedAt: e.nativeUpdatedAt });
          // 目标在回合进行中设定：这一轮计入目标轮次（宿主计数）。
          const after = store.goal(run.taskId);
          if (after?.status === 'active' && run.turnId && (!before || before.status !== 'active' || before.revision !== after.revision)) store.countGoalTurn(run.taskId);
          break;
        }
        case 'request':
          store.insertNativeRequest({ taskId: run.taskId, kind: e.kind, payload: e.payload, origin: { taskId: run.taskId, bindingId: run.bindingId, runId: run.runId, generation: run.generation, turnId: owner?.turnId??(e.nodeId ? null : run.turnId), nativeRequest: e.requestKey, nodeId: e.nodeId } });
          break;
        case 'node.message': store.upsertItem({ taskId: run.taskId, turnId: run.turnId, runId: run.runId, nativeKey: `${run.bindingId}:${run.generation}:node:${e.nodeId}:${e.key}`, nodeId: e.nodeId, type: 'subagent_message', payload: e.payload, terminalState: 'completed' }); break;
        case 'node.state': {
          if(e.nativeTask?.kind==='command')(run.nativeCommandNodes??=new Set()).add(e.nodeId);
          const earlier=e.replacesNodeId?run.scheduledNodeOwners?.get(e.replacesNodeId):undefined;
          if(earlier)(run.scheduledNodeOwners??=new Map()).set(e.nodeId,earlier);
          // Long-running native commands keep their existing receipt semantics;
          // finite native subagents have a separate exact occurrence lifetime.
          const nodeOwner=e.nativeTask?.kind==='command'?undefined:this.scheduleOwner(run,e.nodeId);
          if (e.replacesNodeId) {
            run.nativeNodes?.delete(e.replacesNodeId);
            store.upsertItem({ taskId: run.taskId, turnId: null, runId: run.runId, nativeKey: `${run.bindingId}:${run.generation}:node-state:${e.replacesNodeId}`,
              nodeId: e.replacesNodeId, type: 'subagent_status', payload: { state: 'rebound' }, terminalState: 'unconfirmed' });
            if(earlier)this.recordScheduledNativeNode(run,earlier,e.replacesNodeId,'rebound');
          }
          if (e.state === 'running') (run.nativeNodes ??= new Set()).add(e.nodeId); else run.nativeNodes?.delete(e.nodeId);
          if (run.userStop && !run.userStop.turnId && !run.nativeNodes?.size) run.userStop = undefined;
          store.upsertItem({ taskId: run.taskId, turnId: null, runId: run.runId, nativeKey: `${run.bindingId}:${run.generation}:node-state:${e.nodeId}`, nodeId: e.nodeId, type: 'subagent_status', payload: { state: e.state, nativeRunId: e.nativeRunId }, terminalState: e.state === 'running' ? null : e.state === 'completed' ? 'completed' : 'failed' });
          if(nodeOwner)this.recordScheduledNativeNode(run,nodeOwner,e.nodeId,e.state,e.nativeRunId);
          if(nodeOwner&&e.state!=='running'){
            this.retireScheduledNodeRequests(run,nodeOwner,e.nodeId);
            store.tx(emit=>emit(run.taskId,'schedule.native_node_settled',{occurrenceId:nodeOwner.occurrenceId,turnId:nodeOwner.turnId}));
          }
          break;
        }
        case 'request.resolved': {
          const row = store.requestByNative(run.runId, e.requestKey);
          // 原生侧自行结束的请求（超时、回合结束等）不算用户回应。
          if (row?.status === 'pending' && !this.responding.has(row.request_id)) store.retireRequest(row.request_id, 'native-resolved');
          break;
        }
        case 'turn.completed': {
          // Claude 和 Gemini 按运行目标的回合用时累计。Codex 直接读取原生用时。
          if (run.driverId !== 'codex-app-server' && store.goal(run.taskId)?.status === 'active' && run.turnId) {
            const t = store.inputForTurn(run.turnId);
            if (t?.started_at) store.addGoalTime(run.taskId, (Date.now() - Date.parse(t.started_at)) / 1000);
          }
          const turns = store.turnsByNative(run.runId, e.nativeTurnId);
          const own = run.turnId ? store.turn(run.turnId) : undefined;
          if (own && !turns.some(t => t.turn_id === own.turn_id) && !own.native_turn_id) turns.push(own);
          for (const turn of turns) store.endTurn(turn.turn_id, e.status, e.error ? e.error.slice(0, 200) : null,
            run.driverId==='claude-sdk'&&run.turnId===turn.turn_id&&turn.native_turn_id===e.nativeTurnId?e.clientEstimate:undefined,
            run.driverId==='codex-app-server'&&run.version===codexUsageVersion&&turns.length===1&&run.turnId===turn.turn_id&&
              turn.native_turn_id===e.nativeTurnId?e.codexUsageTerminal:undefined);
          if (run.turnId && turns.some(t => t.turn_id === run.turnId)) {
            const incomplete=[...(run.managedContextCompactions??[])].filter(([,boundary])=>boundary.startKey&&!boundary.completionKey).map(([id])=>id);
            run.managedContextCompactions?.clear();
            if(incomplete.length){
              // Preserve the native terminal fact above, but do not reuse
              // this carrier when its compaction lifecycle did not finish.
              store.tx(emit=>emit(run.taskId,'managed_context.native_discontinuity_incomplete',{runId:run.runId,bindingId:run.bindingId,generation:run.generation,
                turnId:run.turnId,nativeTurnId:e.nativeTurnId,nativeCompactionIds:incomplete}));
              void this.close(run.runId).catch(()=>{});
            }
            run.turnId = null;
            run.turnTier = undefined;
            if (run.userStop?.turnId) {
              // Claude's foreground interrupt and SDK stopTask are separate operations.
              if (run.nativeNodes?.size && run.driverId !== 'claude-sdk') run.userStop.turnId = null;
              else run.userStop = undefined;
            }
          }
          break;
        }
        case 'client-estimate-conflict':
          if(run.driverId==='claude-sdk')store.recordClaudeEstimateConflict(run.taskId,run.runId,e.original,e.candidateRawDigest);
          break;
        case 'unusable':
          // 不可再用的运行退役（复核 NR04）：不再接受派发，关闭进程；观察到退出后释放，下次提交恢复会话。
          if (!run.closing) {
            run.closing = true;
            store.addHostItem(run.taskId, run.turnId, 'system_notice', { severity: 'warning', code: 'runUnusable', detail: `${e.reason}，会话将在下次发送时恢复` });
            void run.instance.close().then(() => { if (this.runs.has(run.runId)) store.markRunStopping(run.runId, run.taskId); }).catch(() => {});
          }
          break;
        case 'exit': {
          const closing = run.closing; run.closing = true;
          this.flushLifecycleNotices(run, true);
          const finish = () => { for (const nodeId of run.nativeNodes ?? []) {store.upsertItem({ taskId: run.taskId, turnId: null, runId: run.runId, nativeKey: `${run.bindingId}:${run.generation}:node-state:${nodeId}`, nodeId, type: 'subagent_status', payload: { state: 'interrupted', reason: 'owner-exited' }, terminalState: 'failed' });const owner=run.scheduledNodeOwners?.get(nodeId);if(owner&&!run.nativeCommandNodes?.has(nodeId))this.recordScheduledNativeNode(run,owner,nodeId,'interrupted',undefined,'owner-exited');} run.nativeNodes?.clear(); store.finishRun(run.runId, run.taskId, run.openError ? 'failed' : closing ? 'stopped' : 'failed', run.openError ?? (closing ? null : `EXIT_${e.code ?? e.signal}`)); this.runs.delete(run.runId); run.markEnded(); };
          const integration = run.integration;
          if (!integration?.exited && !integration?.projectRuntime) finish();
          else if (!run.exitFinishing) {
            const cleanup = Promise.resolve(run.registration).catch(() => {}).then(async () => {
              // Hosts without process-group inspection can retire a standalone session
              // after the native exit event, while leaving its files for verified cleanup.
              if (!integration.exited && process.platform !== 'darwin') { finish(); return; }
              if (!await this.drainNativeGroup(run.runId)) throw new Error('原生进程组退出不明');
              await integration.exited?.();
              integration.projectRuntime?.release();
              finish();
            });
            // Bound the caller's wait, never the original exit proof. Late bridge
            // completion must still retire this exact run and publish run.ended.
            let timer: ReturnType<typeof setTimeout>;
            const deadline = new Promise<void>(resolve => { timer = setTimeout(resolve, 20_000); });
            const observed = cleanup.catch(error => {
              store.markRunStopping(run.runId, run.taskId);
              store.addHostItem(run.taskId, run.turnId, 'error', { message: `进程已退出，业务或后代尚未排空，保留占用：${(error as Error).message}` });
            });
            run.exitFinishing = Promise.race([observed, deadline]).finally(() => clearTimeout(timer));
          }
          break;
        }
      }
    } catch (err) {
      for (const l of [...this.live]) { try { l({ taskId: run.taskId, runId: run.runId, event: { type: 'diagnostic', message: `持久化失败：${(err as Error).message}` } }); } catch { /* ignore */ } }
    }
  }

  /** 提交输入：先持久接受（幂等），再派发；原生开始信号到达后才确认开始。 */
  async submit(runId: string, input: { clientInputId: string; text: string; tier?: Tier; model?: string; sourceKind?: 'user' | 'delegation' | 'notification' | 'system' }) {
    const run = this.runs.get(runId);
    if (!run || run.closing) throw new DriverError('STATE', '运行不存在或正在关闭');
    if(this.workOwned(run))throw new DriverError('REJECTED','受管输入只能由原工作入口接受并经宿主准入');
    const { store } = this.deps;
    const accepted = store.acceptTurn({ taskId: run.taskId, clientInputId: input.clientInputId, text: input.text, sourceKind: input.sourceKind ?? 'user' });
    if (accepted.duplicate) return { turnId: accepted.turn.turn_id, duplicate: true as const, status: accepted.turn.status };
    if (run.turnId) { store.endTurn(accepted.turn.turn_id, 'canceled', 'BUSY'); throw new DriverError('STATE', '上一轮尚未结束；排队与插话在阶段 2 接入'); }
    const turnId = accepted.turn.turn_id;
    const { nativeTurnId } = await this.dispatch(runId, turnId, input);
    return { turnId, duplicate: false as const, status: 'started', nativeTurnId };
  }

  /** 派发一条已接受（排队中）的输入；原生开始信号到达后才确认开始。 */
  async dispatch(runId:string,turnId:string,input:QueuedTurnInput):Promise<{nativeTurnId:string}>;
  async dispatch(runId:string,turnId:string,input:QueuedTurnInput,beforeNative:((assertNativeCurrent?:()=>void)=>Promise<boolean>)|undefined):Promise<{nativeTurnId:string}|null>;
  async dispatch(runId:string,turnId:string,input:QueuedTurnInput,beforeNative?:(assertNativeCurrent?:()=>void)=>Promise<boolean>) {
    const run = this.runs.get(runId);
    if (!run || run.closing) throw new DriverError('STATE', '运行不存在或正在关闭');
    if (run.turnId) throw new DriverError('STATE', '上一轮尚未结束');
    if(!run.managedContext&&isPersistedWorkOwnedTask(this.deps.store.sqlite,run.taskId))
      throw new DriverError('REJECTED','原 Work 不能使用历史普通会话发行');
    if(run.managedContext&&(!beforeNative||input.context||input.goal))
      throw new DriverError('REJECTED','受管原生派发须原宿主准入并使用固定当前交接入口，不接受历史或原生目标旁路');
    const { store } = this.deps;
    const original=store.turn(turnId);
    if(original&&store.isManagedContextCompaction(original))
      throw new DriverError('REJECTED','手动压缩须走原生控制入口');
    this.assertIdleRunCurrent(run);
    // Check the exact choice BEFORE a durable issuance receipt. A changed
    // choice cannot consume budget or mark the original input terminal.
    if(run.managedContext)this.assertManagedDispatchChoice(run,input);
    if (input.context) {
      input.historyReceipt?.('unknown'); // write-ahead: crash/timeout cannot imply unsent
      try {
        await this.injectHistory(runId, input.context);
        if(run.driverId!=='antigravity-acp') input.historyReceipt?.('accepted');
      } catch(e) {
        if(e instanceof DriverError && ['STATE','REJECTED','UNSUPPORTED'].includes(e.code)) input.historyReceipt?.('unsent');
        throw e;
      }
    }
    if (this.runs.get(runId) !== run || run.closing || this.held.has(run.taskId)) throw new DriverError('STATE', '已停止或会话已退出，输入保留在排队');
    if (input.context) this.assertIdleRunCurrent(run);
    const writer=run.driverId==='codex-app-server'&&!!run.managedContext?.nativeGitAuthor;
    if(writer&&input.images?.length)throw new DriverError('REJECTED','Codex 作者输入须经过原获准交接入口');
    let nativePreparation:import('./driver').ManagedSubscriptionTurnPreparation|undefined;
    const assertOriginalCurrent=()=>{
      if(this.runs.get(runId)!==run||run.closing||run.turnId||this.held.has(run.taskId)||store.turn(turnId)?.status!=='accepted')
        throw new DriverError('STATE','接续确认后原运行状态已变化');
      this.assertIdleRunCurrent(run);
      if(run.managedContext)this.assertManagedDispatchChoice(run,input);
      nativePreparation?.assertCurrent();
    };
    try{
      const choice={clientInputId:input.clientInputId,model:input.model,effort:input.effort,tier:input.tier??run.tier};
      if(writer){
        const managed=run.managedContext;
        const binding=store.binding(run.bindingId);
        const prepare=run.prepareNativeGitExecutor,permit=managed?.nativeGitAuthor;
        const nativeSessionId=binding?.native_confirmed_at?binding.native_id:undefined;
        if(!prepare||!permit||!nativeSessionId||!run.instance.prepareNativeGitAuthorTurn)
          throw new DriverError('REJECTED','原作者缺已确认会话或独立执行器授权');
        nativePreparation=await run.instance.prepareNativeGitAuthorTurn(choice,()=>{
          assertOriginalCurrent();
          return prepare({taskId:run.taskId,runId,bindingId:run.bindingId,generation:run.generation,turnId,
            clientInputId:choice.clientInputId,nativeSessionId,permit});
        });
        assertOriginalCurrent();
      }else if(run.boundCodexSubscription){
        if(!run.instance.prepareManagedSubscriptionTurn)throw new DriverError('REJECTED','原执行器未提供当前受管发行前核验');
        nativePreparation=await run.instance.prepareManagedSubscriptionTurn(choice);
        assertOriginalCurrent();
      }
      if(beforeNative){
        if(!await beforeNative(nativePreparation?assertOriginalCurrent:undefined)){nativePreparation?.discard();return null;}
        assertOriginalCurrent();
      }
      if(run.integration?.nativeSkillDiscovery){
        await this.verifyCurrentNativeSkillDiscovery(run,'turn',turnId);
        if(run.turnId||this.held.has(run.taskId)||store.turn(turnId)?.status!=='accepted')throw new DriverError('STATE','原生 Skill 核对期间输入或回合状态变化');
      }
    }catch(error){
      nativePreparation?.discard();
      const managedChild=run.managedContext&&original?.source_kind==='delegation';
      if((writer||run.boundCodexSubscription||managedChild)&&!(error instanceof DriverError&&error.code==='STATE')&&this.runs.get(runId)===run&&
        !run.closing&&!run.turnId&&store.turn(turnId)?.status==='accepted'){
        // An unissued delegated turn cannot release its admission while the
        // child carrier remains open. Normal shutdown supplies the exit proof.
        await this.close(runId).catch(()=>{});
      }
      throw error;
    }
    const tier = input.tier ? this.resolveTier(run.driverId, input.tier) : { ok: true as const, tier: run.tier,downgraded:false as const };
    if (!tier.ok||run.managedContext&&(tier.downgraded||tier.tier!==run.tier)) { nativePreparation?.discard();store.endTurn(turnId, 'canceled', 'TIER'); throw new DriverError('REJECTED', '不支持的权限档位'); }
    const nativePromptUuid=run.driverId==='claude-sdk'?randomUUID():undefined;
    try{
      if(nativePreparation)assertOriginalCurrent();
      store.dispatchTurn(turnId, runId,nativePromptUuid,run.driverId==='codex-app-server'&&run.version===codexUsageVersion?
        {clientInputId:input.clientInputId,model:input.model??null,effort:input.effort??null}:undefined);
    }catch(error){nativePreparation?.discard();throw error;}
    run.turnId = turnId;
    run.turnTier = tier.tier;
    try {
      const names = new Set(Array.from((input.goal ? '' : input.text).matchAll(/(?:^|\s)\$([\w.-]+)(?=\s|$)/g), match => match[1]));
      const skills = run.integration?.managedSkills?.filter(skill => names.has(skill.name)) ?? [];
      const text = skills.length
        ? `用户选用了这些 WillYou 技能。请先读取对应的 SKILL.md，再按说明处理请求。\n${skills.map(skill => `${skill.name} ${JSON.stringify(skill.path)}`).join('\n')}\n\n${input.text}`
        : input.text;
      const { nativeTurnId } = await run.instance.startTurn({ clientInputId: input.clientInputId, text, images: input.images, tier: tier.tier, model: input.model, effort: input.effort,
        ...(nativePromptUuid?{nativePromptUuid}:{}),...(input.goal ? { goal: input.goal } : {}) });
      run.futureModelChoice = undefined; run.appliedTier = tier.tier; run.appliedModel = input.model; run.appliedEffort = input.effort; if (input.model) run.sentModel = true;
      store.startTurn(turnId, nativeTurnId);
      input.historyReceipt?.('accepted');
      return { nativeTurnId };
    } catch (e) {
      if (run.turnId === turnId) {
        run.turnId = null;
        run.turnTier = undefined;
      }
      // STATE：驱动在写出前拒绝（如原生仍有回合在跑），输入未发出，放回排队；REJECTED：协议明确拒绝记失败；其余记未知。
      if (e instanceof DriverError && e.code === 'STATE') store.requeueTurn(turnId);
      else { this.flushAssistantWrites(run); store.endTurn(turnId, e instanceof DriverError && e.code === 'REJECTED' ? 'failed' : 'unknown', e instanceof DriverError ? e.code : 'START_FAILED'); }
      throw e;
    }finally{nativePreparation?.discard();}
  }

  /** Serialize native acknowledgements so rapid picks cannot leave the engine on an older choice. */
  changeTurnTier(runId: string, tier: Tier) {
    const run = this.runs.get(runId);
    const turnId = run?.turnId;
    if (!run || !turnId || this.workOwned(run) || run.readOnly || run.userStop || !run.instance.setTurnTier) return;
    const previous = run.tierChange;
    const apply = async () => {
      await previous;
      if (this.runs.get(runId) !== run || run.closing || run.userStop || run.turnId !== turnId) return;
      const current = run.turnTier ?? run.appliedTier ?? run.tier;
      if (current === tier || !await run.instance.setTurnTier!(current, tier)) return;
      if (run.turnId === turnId) run.turnTier = tier;
      // Claude updates the SDK session. Codex's reviewer update is scoped to one turn.
      if (run.driverId === 'claude-sdk') run.appliedTier = tier;
    };
    const change = apply().catch(() => {
      // A refused or unsupported update leaves the saved choice for the next dispatch.
    }).finally(() => {
      if (run.tierChange === change) {
        run.tierChange = undefined;
        if (this.runs.get(runId) === run && !run.closing) {
          this.deps.store.tx(emit => emit(run.taskId, 'run.permission_updated', { runId }));
        }
      }
    });
    run.tierChange = change;
    return change;
  }

  private assertIdleRunCurrent(run: ActiveRun) {
    if(run.managedContextCompacting||run.managedManualTurnId)throw new DriverError('STATE','原受管原生上下文边界尚未确认收口');
    try { run.assertCurrent?.();run.integration?.assertNativeSkillDiscoveryCurrent?.(); }
    catch (error) {
      if (!this.busy(run.runId)) void this.close(run.runId).catch(() => {});
      throw error;
    }
  }
  private async verifyCurrentNativeSkillDiscovery(run:ActiveRun,action:'turn'|'steer'|'native-work',turnId?:string){
    const expected=run.integration?.nativeSkillDiscovery;if(!expected)return;
    run.integration?.assertNativeSkillDiscoveryCurrent?.();
    if(!run.nativeSkillDiscoveryCwd||!run.instance.verifyNativeSkillDiscovery)throw new DriverError('REJECTED','缺本次原生 Skill 当前目录核对能力');
    const receipt=await run.instance.verifyNativeSkillDiscovery();
    if(this.runs.get(run.runId)!==run||run.closing)throw new DriverError('STATE','原生 Skill 核对期间运行已变化');
    run.assertCurrent?.();run.integration?.assertNativeSkillDiscoveryCurrent?.();
    try{assertCodexSkillDiscoveryReceipt(expected,run.nativeSkillDiscoveryCwd,receipt);}
    catch(error){throw new DriverError('REJECTED',(error as Error).message);}
    this.deps.store.tx(emit=>emit(run.taskId,'skill.native_discovery_checked',{runId:run.runId,bindingId:run.bindingId,generation:run.generation,action,turnId:turnId??null,receipt,consumption:'not-proven',authorization:'unchanged'}));
  }

  /** 插话：只在执行器支持且有进行中的回合时可用；否则抛错由调用方改为排队。 */
  async steer(runId: string, turnId: string, input: { clientInputId: string; text: string; images?: { path: string; mime: string }[] }) {
    const run = this.runs.get(runId);
    if (!run || run.closing || !run.turnId) throw new DriverError('STATE', '当前没有进行中的回合');
    if(this.workOwned(run))throw new DriverError('REJECTED','受管输入不能从普通会话插话旁路发行');
    if(run.integration?.nativeSkillDiscovery){const activeTurn=run.turnId;await this.verifyCurrentNativeSkillDiscovery(run,'steer',turnId);if(run.turnId!==activeTurn)throw new DriverError('STATE','原生 Skill 核对期间回合已变化');}
    if (run.userStop) throw new DriverError('STATE', '正在停止本轮，不能插话');
    if (!run.instance.steer) throw new DriverError('UNSUPPORTED', '该执行器不支持插话');
    const current = this.deps.store.turn(run.turnId);
    if (!current?.native_turn_id) throw new DriverError('STATE', '回合尚未开始');
    await run.instance.steer({ clientInputId: input.clientInputId, text: input.text, images: input.images, tier: run.turnTier ?? run.appliedTier ?? run.tier });
    this.deps.store.attachSteer(turnId, runId, current.native_turn_id);
    // A native completion may arrive before the steer acknowledgement.
    const finished = this.deps.store.turn(current.turn_id)?.status;
    if (finished === 'completed' || finished === 'failed' || finished === 'interrupted' || finished === 'unknown') {
      this.deps.store.endTurn(turnId, finished);
    }
  }
  async command(runId: string, name: 'compact' | 'review') {
    const run = this.runs.get(runId);
    if (!run) throw new DriverError('STATE', '运行不存在');
    if(this.workOwned(run))throw new DriverError('REJECTED','受管原生压缩或评审不能由普通宿主命令旁路发起');
    if (!run.instance.command) throw new DriverError('UNSUPPORTED', '该执行器不支持此命令');
    await this.startNativeWork(run, () => run.instance.command!(name));
  }
  managedCompactionBinding(runId:string){
    const run=this.runs.get(runId);
    if(!run||run.closing||run.opening||run.turnId||!run.managedContext?.capability.manualCompressionProof||
      !run.instance.compactManagedContext||this.held.has(run.taskId))return null;
    const binding=this.deps.store.binding(run.bindingId);
    if(!binding?.native_confirmed_at||!binding.native_id)return null;
    return {bindingId:run.bindingId,generation:run.generation,nativeSessionId:binding.native_id};
  }
  async dispatchManagedCompaction(runId:string,turnId:string,beforeIssue:()=>void){
    const {store}=this.deps,run=this.runs.get(runId),anchor=this.managedCompactionBinding(runId),turn=store.turn(turnId);
    if(!run||!anchor||!run.instance.compactManagedContext||!turn||turn.task_id!==run.taskId||turn.status!=='accepted'||
      !store.isManagedContextCompaction(turn)||this.nativeBusy(runId)||store.pendingRequests(run.taskId).length)
      throw new DriverError('REJECTED','实际原受管会话或手动压缩请求不可核');
    this.assertIdleRunCurrent(run);
    const current=()=>{
      const now=this.managedCompactionBinding(runId);
      if(!now||now.bindingId!==anchor.bindingId||now.generation!==anchor.generation||now.nativeSessionId!==anchor.nativeSessionId||
        run.managedContextCompacting||this.nativeBusy(runId)||store.pendingRequests(run.taskId).length)
        throw new DriverError('STATE','原手动压缩会话或权限边界已变化');
      run.assertCurrent?.();
      run.integration?.assertNativeSkillDiscoveryCurrent?.();
    };
    run.managedManualTurnId=turnId;
    let issued=false;
    try{
      const receipt=await run.instance.compactManagedContext(()=>{
        if(issued)throw new DriverError('STATE','手动压缩原请求已发行');
        current();
        store.tx(()=>{
          beforeIssue();
          store.dispatchTurn(turnId,runId);
        });
        issued=true;
      });
      if(!issued||receipt.nativeThreadId!==anchor.nativeSessionId||!receipt.nativeTurnId||
        store.turnByNative(runId,receipt.nativeTurnId)||(receipt.outcome==='completed'&&!receipt.nativeCompactionId))
        throw new DriverError('PROTOCOL','原生手动压缩缺同一线程终态');
      current();
      store.tx(emit=>{
        store.startTurn(turnId,receipt.nativeTurnId);
        emit(run.taskId,'managed_context.manual_compaction',{turnId,runId,...anchor,...receipt});
        store.endTurn(turnId,receipt.outcome);
      });
      return receipt;
    }catch(error){
      const refused=error instanceof DriverError&&error.nativeCode!==undefined;
      const uncertain=issued&&!refused;
      store.endTurn(turnId,uncertain?'unknown':'failed',uncertain?'MANUAL_COMPACTION_UNKNOWN':'MANUAL_COMPACTION_REJECTED');
      if(uncertain)void this.close(runId).catch(()=>{});
      throw error;
    }finally{
      run.managedManualTurnId=undefined;
    }
  }
  async handoffContextUsage(runId:string):Promise<HandoffUsage|undefined> {
    const run=this.runs.get(runId); if(!run||run.closing||run.turnId) return;
    const binding=this.deps.store.binding(run.bindingId);
    if(!binding?.native_confirmed_at) return;
    if(run.instance.contextUsage) return run.instance.contextUsage();
    const row=this.deps.store.sqlite.prepare("SELECT payload FROM agent_events WHERE task_id=? AND event_type='binding.context_usage' AND json_extract(payload,'$.bindingId')=? AND json_extract(payload,'$.nativeId')=? ORDER BY seq DESC LIMIT 1").get(run.taskId,run.bindingId,binding.native_id) as {payload:string}|undefined;
    if(row) return JSON.parse(row.payload) as HandoffUsage;
  }
  async injectHistory(runId: string, text: string) {
    const run = this.runs.get(runId);
    if (!run || run.closing || run.turnId) throw new DriverError('STATE', '历史交接需要空闲会话');
    if(this.workOwned(run))throw new DriverError('REJECTED','受管角色只能使用原固定当前交接入口');
    if (!run.instance.injectHistory) throw new DriverError('UNSUPPORTED', '该执行器未公布历史追加接口，无法安全交接');
    this.assertIdleRunCurrent(run);
    const started = performance.now();
    await run.instance.injectHistory(text);
    this.deps.store.tx(emit => emit(run.taskId, 'run.history_injected', { runId, elapsedMs: Math.round(performance.now() - started) }));
  }
  goalAvailable(runId: string) {
    const run = this.runs.get(runId);
    return !!run&&!this.workOwned(run)&&run.capabilities.goal.state === 'enabled'
      && (run.driverId !== 'antigravity-acp' || run.catalog?.commands.includes('goal') === true);
  }

  async configureGoalModel(runId: string, model: string, effort?: string) {
    const run = this.runs.get(runId);
    if (!run || run.closing) throw new DriverError('STATE', '运行已变化');
    if(this.workOwned(run))throw new DriverError('REJECTED','受管模型不可由普通目标配置变更');
    const current = run.futureModelChoice ?? (run.appliedModel ? {model:run.appliedModel,effort:run.appliedEffort} : run.nativeSelection);
    if (current?.model === model && current.effort === effort) return;
    if (!run.instance.configureFutureModel) throw new DriverError('UNSUPPORTED', '执行器不支持更新目标后续模型配置');
    await run.instance.configureFutureModel(model, effort);
    if (this.runs.get(runId) !== run || run.closing) throw new DriverError('STATE', '运行已变化');
    run.futureModelChoice = {model,effort}; run.sentModel = true;
  }
  async goal(runId: string, op: Parameters<NonNullable<DriverInstance['goal']>>[0]) {
    const run = this.runs.get(runId);
    if (!run) throw new DriverError('STATE', '运行不存在');
    if(this.workOwned(run))throw new DriverError('REJECTED','受管 Work 不从普通原生目标旁路派发');
    if (!run.instance.goal) throw new DriverError('UNSUPPORTED', '该执行器不支持目标');
    if (op.kind === 'set' || op.kind === 'resume') await this.startNativeWork(run, () => run.instance.goal!(op));
    else await run.instance.goal(op);
  }

  private async startNativeWork(run: ActiveRun, start: () => Promise<void>) {
    if(run.integration?.nativeSkillDiscovery)await this.verifyCurrentNativeSkillDiscovery(run,'native-work');
    run.startingNativeWork = (run.startingNativeWork ?? 0) + 1;
    try { await start(); } finally { run.startingNativeWork--; }
  }

  busy(runId: string) { const r = this.runs.get(runId); return !!(r?.turnId||r?.managedManualTurnId); }
  nativeBusy(runId: string) { return !!this.runs.get(runId)?.nativeNodes?.size||hasUnclosedNativeGitWorker(this.deps.store.sqlite,{runId}); }
  scheduledNativeBusy(runId:string,occurrenceId?:string){
    const run=this.runs.get(runId);if(!run?.nativeNodes?.size)return false;
    return [...run.nativeNodes].some(id=>{const owner=run.scheduledNodeOwners?.get(id);return !run.nativeCommandNodes?.has(id)&&!!owner&&(!occurrenceId||owner.occurrenceId===occurrenceId);});
  }
  async readGoal(runId: string) { return this.runs.get(runId)?.instance.goalState?.(); }
  respondingForTask(taskId: string) { return [...this.responding].some(id => this.deps.store.request(id)?.task_id === taskId); }
  /** 运行的默认模型：档案或打开时得到的优先，否则向执行器查询并缓存（复核 FR03）。 */
  async resolveDefaultModel(runId: string) {
    const run = this.runs.get(runId);
    if (!run) return undefined;
    if(run.managedContext)return run.managedLaunch?.model;
    if (!run.defaultModel && run.instance.defaultModel) run.defaultModel = await run.instance.defaultModel();
    return run.defaultModel;
  }
  async resolveModelCatalog(runId: string, model: string | undefined, effort: string) {
    const run = this.runs.get(runId);
    if(run?.managedContext)return run.models; // Some native catalog probes actively change the selected model.
    if (run?.models) {
      if (run.models.some(item=>item.id===model&&item.efforts.includes(effort)) || !run.instance.modelCatalog) return run.models;
      try {
        const models=await run.instance.modelCatalog();
        if (this.runs.get(runId)===run&&!run.closing&&models.length) {
          run.models=models.slice(0,200).map(m=>({...m,id:m.id.slice(0,256),name:m.name.slice(0,160),efforts:m.efforts.slice(0,12).map(e=>e.slice(0,24))}));
          this.deps.store.tx(emit=>emit(run.taskId,'run.models',{runId}));
        }
      } catch { /* Retain last confirmed directory on refresh failure. */ }
      return run.models;
    }
    const first = await run?.firstModelCatalog;
    if (first?.some(item => item.id === model && item.efforts.includes(effort))) return first;
    return run?.modelCatalog;
  }
  runForTask(taskId: string) { for (const r of this.runs.values()) if (r.taskId === taskId && !r.closing) return r; return undefined; }
  closingForTask(taskId: string) { for (const r of this.runs.values()) if (r.taskId === taskId && r.closing) return r; return undefined; }

  /** 原生阻塞请求的回应：按发起来源核对运行与代次，旧代次回应拒绝（技术方案 §8.1）。 */
  async respond(requestId: string, scope: { taskId: string; runId: string; generation: number; revision: number }, result: unknown) {
    const { store } = this.deps;
    const row = store.request(requestId);
    if (!row || row.task_id !== scope.taskId) throw new DriverError('REJECTED', '请求不存在');
    if (row.class !== 'native') throw new DriverError('REJECTED', '宿主业务请求由业务服务裁定（阶段 5）');
    if (row.status !== 'pending') throw new DriverError('REJECTED', '请求已结束');
    if (row.revision !== scope.revision) throw new DriverError('REJECTED', '请求已更新，请按最新内容处理');
    const origin = JSON.parse(row.origin_json) as { runId: string; generation: number; nativeRequest: string };
    if (origin.runId !== scope.runId || origin.generation !== scope.generation) throw new DriverError('REJECTED', '请求属于已结束的运行');
    const run = this.runs.get(origin.runId);
    if (!run || run.generation !== origin.generation) { store.retireRequest(requestId, 'run-gone'); throw new DriverError('REJECTED', '请求属于已结束的运行'); }
    if(this.workOwned(run))throw new DriverError('REJECTED','受管 Work 的原生审批必须由原工作授权入口核证');
    this.responding.add(requestId);
    try {
      await run.instance.respond(origin.nativeRequest, result);
      store.resolveRequest(requestId, result);
    } finally { this.responding.delete(requestId); }
  }

  async interrupt(runId: string, showProgress = false) {
    const run = this.runs.get(runId);
    if (!run) throw new DriverError('STATE', '运行不存在');
    if (showProgress && (run.turnId || run.nativeNodes?.size)) {
      if (run.userStop) return;
      run.userStop = { requestedAt: Date.now(), turnId: run.turnId };
      this.deps.store.tx(emit => emit(run.taskId, 'run.interrupt_requested', { runId }));
    }
    try { await run.instance.interrupt(); }
    catch (error) {
      if (showProgress && run.userStop && !run.closing) {
        run.userStop = undefined;
        this.deps.store.tx(emit => emit(run.taskId, 'run.interrupt_failed', { runId }));
      }
      throw error;
    }
  }

  stopProgress(taskId: string) {
    const run=this.runForTask(taskId)??this.closingForTask(taskId);
    return run?.userStop ? { runId:run.runId, requestedAt:run.userStop.requestedAt,
      forceAt:run.userStop.requestedAt+FORCE_STOP_DELAY_MS, closing:run.closing } : null;
  }

  async forceStop(taskId: string, runId: string, requestedAt: number) {
    const stop=this.stopProgress(taskId);
    if (!stop || stop.runId!==runId || stop.requestedAt!==requestedAt || stop.closing || Date.now()<stop.forceAt) {
      throw new DriverError('STATE', '正在停止的运行已变化，或仍在等待原生响应');
    }
    await this.close(runId);
  }

  async close(runId: string) {
    const run = this.runs.get(runId);
    if (!run) return;
    if (!run.closing) this.deps.store.tx(emit => emit(run.taskId, 'run.close_requested', { runId }));
    run.closing = true;
    if(run.userStop)this.deps.store.tx(emit=>emit(run.taskId,'run.force_stopping',{runId}));
    await Promise.allSettled([...(run.nodeReads ?? [])]);
    await run.instance.close();
    if (run.exitFinishing) await run.exitFinishing.catch(() => {});
    // 只有观察到真实退出（exit 事件）才收口；仍未退出则保留占用并标 stopping，不冒充已退出（复核 CR04）。
    if (this.runs.has(runId)) this.deps.store.markRunStopping(runId, run.taskId);
  }

  async closeAll() { await Promise.all([...this.runs.keys()].map(id => this.close(id))); }

  async waitForPreviousRecoveries() { await Promise.allSettled(this.previousRecovery.values()); }

  async recoverPreviousNativeNodes(signal: AbortSignal, reconcileRun: (runId: string) => Promise<boolean> = async () => true, taskId?: string) {
    const { store, processes, host } = this.deps;
    const inspectGroup = processes.ownedGroup?.bind(processes);
    if (!inspectGroup || signal.aborted) return;
    const alreadyRecovering = taskId === undefined ? undefined : this.previousRecovery.get(taskId);
    if (alreadyRecovering) return alreadyRecovering;
    const candidates = store.runsAwaitingRestartRecovery(host.instanceId, taskId);
    const groups = new Map<string, typeof candidates>();
    for (const run of candidates) {
      const group = groups.get(run.taskId);
      if (group) group.push(run);
      else groups.set(run.taskId, [run]);
    }
    const work: Promise<void>[] = [];
    for (const [taskId, candidates] of groups) {
      const existing = this.previousRecovery.get(taskId);
      if (existing) { work.push(existing); continue; }
      const recovering = (async () => {
        const deadline = Date.now() + 10_000;
        let pending = candidates;
        for (let wait = 0; pending.length && !signal.aborted && Date.now() < deadline; wait = 250) {
          await delay(wait, undefined, { signal }).catch(error => { if (!signal.aborted) throw error; });
          const unfinished = [];
          for (const run of pending) {
            if (signal.aborted) return;
            if (inspectGroup({ pid: run.pid, startedAt: run.startedAt })?.state !== 'stopped') {
              unfinished.push(run);
              continue;
            }
            store.interruptRecoveredNativeNodes(run.runId);
            if (!await reconcileRun(run.runId).catch(() => false)) unfinished.push(run);
          }
          pending = unfinished;
        }
      })().finally(() => this.previousRecovery.delete(taskId));
      this.previousRecovery.set(taskId, recovering);
      work.push(recovering);
    }
    await Promise.all(work);
  }

  private captureNode(run: ActiveRun, nodeId: string) {
    const read = run.instance.nativeChildHistory!(nodeId).then(items => { for (const i of items) this.deps.store.upsertItem({ taskId: run.taskId, turnId: null, runId: run.runId, nativeKey: `${run.bindingId}:${run.generation}:node:${nodeId}:history:${i.key}`, nodeId, type: 'subagent_message', payload: i.payload, terminalState: 'completed' }); }).catch(() => { /* missing native messages remain explicit; never invent content */ });
    (run.nodeReads ??= new Set()).add(read); void read.finally(() => run.nodeReads?.delete(read));
  }
  /** Positive, read-only observation of a previously recovered launch. A
   * stopped process group is not a statement about its original turn result. */
  observeStoppedPreviousNativeOwner(runId:string,taskId:string){
    const row=this.deps.store.run(runId);
    if(row?.error_code!=='HOST_INTERRUPTED'||row.owner_instance_id===this.deps.host.instanceId)return null;
    return this.observeStoppedRunOwner(runId,taskId);
  }
  observePreviousWriterProcesses(input:Omit<InterruptedWriter,'bindingId'|'generation'>,owner:string){
    const {store,processes}=this.deps,run=store.run(input.runId),turn=store.inputForTurn(input.turnId);
    if(!run?.binding_id||run.driver_id!=='codex-app-server'||run.owner_instance_id!==owner||
      turn?.task_id!==input.taskId||turn.run_id!==input.runId||turn.status!=='unknown'||
      turn.error_code!=='HOST_RESTARTED'||turn.source_kind!=='delegation'||
      !this.observeStoppedPreviousNativeOwner(input.runId,input.taskId))return null;
    return observeInterruptedWriter(store.sqlite,{...input,bindingId:run.binding_id,generation:run.generation},processes);
  }
  observeStoppedUnissuedNativeCarrier(runId:string,taskId:string){
    const {store}=this.deps;
    if(this.nativeBusy(runId)||store.sqlite.prepare('SELECT 1 FROM agent_turns WHERE run_id=?').get(runId)||
      store.sqlite.prepare("SELECT 1 FROM capability_run_activities WHERE run_id=? AND state='active'").get(runId)||
      store.sqlite.prepare('SELECT 1 FROM application_invocations WHERE run_id=? AND ended_at IS NULL').get(runId)||
      !store.sqlite.prepare(`SELECT 1 FROM agent_events WHERE task_id=? AND event_type='run.ended'
        AND json_extract(payload,'$.runId')=? AND json_extract(payload,'$.state')='stopped'`).get(taskId,runId))return null;
    return this.observeStoppedRunOwner(runId,taskId);
  }
  private observeStoppedRunOwner(runId:string,taskId:string){
    const {store,processes}=this.deps,row=store.run(runId);
    if(!row||row.task_id!==taskId||!row.binding_id||row.state!=='stopped'||!row.ended_at||
      typeof row.owner_instance_id!=='string'||!row.owner_instance_id||
      !Number.isSafeInteger(row.pid)||row.pid<1||typeof row.process_started_at!=='string'||!row.process_started_at||
      this.runForTask(taskId)||this.closingForTask(taskId)||!processes.ownedGroup)return null;
    const root={pid:row.pid as number,startedAt:row.process_started_at as string};
    const records=store.sqlite.prepare('SELECT kind,state,pid,process_started_at,attached_at,ended_at FROM capability_run_processes WHERE run_id=? ORDER BY rowid').all(runId) as
      {kind:'cli'|'bridge';state:string;pid:number|null;process_started_at:string|null;attached_at:string|null;ended_at:string|null}[];
    if(!records.length||records.length>64||records.some(r=>!['cli','bridge'].includes(r.kind)||!['exited','canceled'].includes(r.state)||
      r.pid===null||!Number.isSafeInteger(r.pid)||r.pid<1||!r.process_started_at||!r.attached_at||!r.ended_at))return null;
    const cli=records.filter(r=>r.kind==='cli');
    if(cli.length!==1||cli[0].pid!==root.pid||cli[0].process_started_at!==root.startedAt)return null;
    const identities=records.map(r=>({kind:r.kind,pid:r.pid!,startedAt:r.process_started_at!}));
    if(new Set(identities.map(r=>r.pid+':'+r.startedAt)).size!==identities.length)return null;
    try{
      const group=processes.ownedGroup(root);if(group?.state!=='stopped'||group.processes.length)return null;
      const states=processes.states?.(identities)??identities.map(p=>processes.state(p));
      if(states.length!==identities.length||states.some(s=>s!=='stopped'))return null;
    }catch{return null;}
    return {runId,taskId,ownerInstanceId:row.owner_instance_id,root,groupState:'stopped' as const,processes:identities};
  }
  /** Exact detached launch group only. Unknown proof retains ownership; never release on a timer. */
  async drainNativeGroup(runId: string): Promise<boolean> {
    const row = this.deps.store.run(runId);
    if (row && row.pid === null && row.error_code === 'OPEN_FAILED_UNFORKED') return true;
    if (!row?.pid || !row.process_started_at || !this.deps.processes.ownedGroup) return false;
    const root = { pid: row.pid as number, startedAt: row.process_started_at as string };
    const deadline = Date.now() + 10_000;
    do {
      const group = this.deps.processes.ownedGroup(root); if (!group) return false;
      if (group.state === 'stopped') return true;
      for (const p of group.processes) if (p.pid !== root.pid && this.deps.processes.state(p) === 'running') { try { process.kill(p.pid, 'SIGTERM'); } catch { /* independently observe below */ } }
      if (Date.now() >= deadline) return false;
      await new Promise(r => setTimeout(r, 50));
    } while (true);
  }
}
