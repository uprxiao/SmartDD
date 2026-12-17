import { createHash, randomUUID } from 'node:crypto';
import { describeManagedTransport, managedContextSpecSchema } from '../managed-context';
// Codex 程序化驱动：本机 codex app-server（stdio JSON-RPC）。每轮在 turn/start 显式下发档位参数，
// 恢复线程也重新下发，不依赖创建时默认值（技术方案 T1.5 §7.2，V08／V09）。
import { spawn, type ChildProcess } from 'node:child_process';
import { isAbsolute, relative, sep } from 'node:path';
import { CODEX_TIERS, codexPermissionProfileReceiptVersion, codexSupportsTurnPermissions, type CodexTierParams } from '../permissions';
import { DriverError, Emitter, requireElicitationCancellation, type AgentDriver, type DriverEvent, type DriverInstance, type DriverOpenOptions, type DriverRequestKind, type TurnInput, type DriverModel,type DriverExecutable,type ManagedSubscriptionTurnChoice,type ManagedSubscriptionTurnPreparation,type NativeGitAuthorExecutor } from '../driver';
import type { ManagedManualCompactionReceipt } from '../driver';
import { JsonlRpcPeer } from '../jsonl-rpc';
import { redact } from '../../connections/redact';
import { catalogAccount, CodexCatalogReader, type CatalogObserver } from './codex-catalog';
import { assertCodexNoProjectSkills,confirmCodexSkillDiscovery,supportsCodexSkillOnlyDiscovery,type CodexSkillDiscoveryExpectation,type CodexSkillDiscoveryReceipt } from '../codex-skill-discovery';
import {codexUsageVersion} from '../codex-thread-usage';
import {codexHostOnlyAppsDisabledConfig,codexManagedMcpExpectation,observeCodexManagedMcpCatalog,type CodexManagedMcpExpectation} from '../codex-managed-mcp-catalog';
import {approvedCodexWriterBridgeEnvironment,assertCodexWriterMergedConfig,assertCodexWriterThread,codexManagedWriterPolicy,type CodexManagedWriterOptions} from '../codex-managed-writer-policy';
import {boundCodexAccount,codexAccountIdentityChanged,codexSubscriptionBindingSchema,codexSubscriptionBindingVersion,readCodexSubscriptionAccount,type CodexSubscriptionBinding,type CodexSubscriptionFailureReason,type LiveCodexSubscriptionCatalog} from '../codex-subscription-binding';

const SANDBOX_MODE: Record<CodexTierParams['sandboxPolicy']['type'], string> = { workspaceWrite: 'workspace-write', dangerFullAccess: 'danger-full-access' };
const REQUEST_KIND: Record<string, DriverRequestKind> = {
  'item/commandExecution/requestApproval': 'command_approval',
  'item/fileChange/requestApproval': 'file_approval',
  'item/permissions/requestApproval': 'permission_approval',
  'item/tool/requestUserInput': 'user_input',
  'mcpServer/elicitation/request': 'elicitation',
  execCommandApproval: 'command_approval',
  applyPatchApproval: 'file_approval',
};
// 宿主不代办的服务端请求：明确拒绝，不让原生侧一直挂起（认证刷新、动态工具等不属于本期）。
const REFUSED = new Set(['account/chatgptAuthTokens/refresh', 'attestation/generate', 'item/tool/call']);
const writerApprovalFailure='Codex 作者出现未获准的原生审批请求，原运行权限已失效';
const managedStartupTimeoutMs=35_000;
const codexManualCompactionTimeoutMs=90_000;
const codexManualCompactionReceiptGraceMs=10_000;
export const codexManualCompactionMaxMs=codexManualCompactionTimeoutMs+codexManualCompactionReceiptGraceMs;

export interface CodexSpawn { (command: string, args: string[], options: { cwd: string; env: Record<string, string> }): ChildProcess }
// The native catalogue may refresh before initialize; use the same WillYou client for both paths.
const clientInfo = { name: 'willyou', version: '1' };
const codexEnv = (env: Record<string, string>) => ({ ...env, CODEX_INTERNAL_ORIGINATOR_OVERRIDE: clientInfo.name });
type WriterExecutor={id:string;lease:NativeGitAuthorExecutor};
type PreparedManagedTurn={choice:ManagedSubscriptionTurnChoice;threadId:string;revision?:number;mcpRevision?:number;executor?:WriterExecutor};
type ActiveCodexTurn={
  nativeTurnId:string;clientInputId:string;requestAcknowledged:boolean;interrupted:boolean;
  interrupt?:Promise<void>;finalizedMessages:Set<string>;
};
type CodexThreadOpenReply = {
  thread: { id: string; environments?: unknown };
  model?: string;
  reasoningEffort?: string | null;
  cwd?: unknown;
  approvalPolicy?: unknown;
  sandbox?: { type?: unknown; networkAccess?: unknown } | null;
  activePermissionProfile?: { id?: unknown } | null;
};

/** Query an account's model capabilities without creating a native thread or sending input. */
async function preview(executable: string, cwd: string, env: Record<string, string>, extraArgs: string[], observer: CatalogObserver, signal: AbortSignal|undefined, strictSubscription=false) {
  signal?.throwIfAborted();
  const child = spawn(executable, ['app-server', ...extraArgs, '-c', 'features.hooks=false', '-c', 'features.plugins=false', '-c', 'features.remote_plugin=false',
    ...(strictSubscription?['-c',codexHostOnlyAppsDisabledConfig]:[])],
    { cwd, env: codexEnv(env), stdio: ['pipe', 'pipe', 'pipe'] });
  const closed = new Promise<void>(resolve => child.once('close', () => resolve()));
  let accountRevision=0;
  const peer = new JsonlRpcPeer(child.stdout, child.stdin, {
    notification(name) {if(strictSubscription&&codexAccountIdentityChanged(name))accountRevision++;},
    request(id) { peer.replyError(id, -32601, '仅查询模型目录'); },
  }, 10_000);
  const catalog = new CodexCatalogReader(peer, child.stderr);
  const abort = () => peer.close(new DriverError('EXITED', '模型目录读取已取消'));
  signal?.addEventListener('abort', abort, { once: true });
  child.once('error', error => peer.close(error));
  child.once('exit', () => peer.close(new Error('目录查询已退出')));
  child.stdin.on('error', error => peer.close(error));
  try {
    await peer.call('initialize', { clientInfo, capabilities: { experimentalApi: true } });
    peer.notify('initialized');
    if(strictSubscription){
      const first=await readCodexSubscriptionAccount(peer,'open'),revision=accountRevision;
      if(!first)throw new DriverError('REJECTED','原订阅账号身份或路由尚未核证');
      const result=await catalog.read(undefined,{attempts:1,strict:true});
      const last=await readCodexSubscriptionAccount(peer);
      signal?.throwIfAborted();
      if(!result.confirmed||first!==last||revision!==accountRevision)throw new DriverError('REJECTED','原订阅账号或当前模型目录未取得一致真实回执');
      return {...result,accountFingerprint:first};
    }
    const identity = observer.account && catalogAccount(peer).then(observer.account, () => {});
    const [result] = await Promise.all([catalog.read(observer.fallback), identity]);
    return result;
  } finally {
    signal?.removeEventListener('abort', abort);
    child.stdin.end();
    const terminate = setTimeout(() => child.kill('SIGTERM'), strictSubscription?3000:250);
    const force = setTimeout(() => child.kill('SIGKILL'), strictSubscription?6000:900);
    let timeout: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([closed, new Promise<void>(resolve => { timeout = setTimeout(resolve, strictSubscription?8000:1500); })]);
    clearTimeout(terminate);
    clearTimeout(force);
    clearTimeout(timeout);
    child.stdout.destroy();
    child.stderr.destroy();
    if(strictSubscription&&(child.exitCode!==0||child.signalCode!==null))throw new DriverError('EXITED','原订阅目录进程未证实正常收口');
    if(strictSubscription)signal?.throwIfAborted();
  }
}

export async function previewCodexModels(executable:string,cwd:string,env:Record<string,string>,extraArgs:string[],observer:CatalogObserver={},signal?:AbortSignal){
  return preview(executable,cwd,env,extraArgs,observer,signal);
}

/** Fresh, same-peer account -> exact directory -> account observation. It
 * neither opens a thread nor sends a turn, and never restores display cache. */
export async function previewLiveCodexSubscription(executable:string,cwd:string,env:Record<string,string>,extraArgs:string[],signal?:AbortSignal):Promise<LiveCodexSubscriptionCatalog>{
  const result=await preview(executable,cwd,env,extraArgs,{},signal,true);
  if(!result.confirmed||!('accountFingerprint' in result)||!result.accountFingerprint)throw new DriverError('REJECTED','当前订阅账号目录不可核');
  return {accountFingerprint:result.accountFingerprint,models:result.models};
}

export class CodexAppServerInstance implements DriverInstance {
  readonly driverId = 'codex-app-server' as const;
  private child?: ChildProcess;
  private rpc?: JsonlRpcPeer;
  private catalog?: CodexCatalogReader;
  private modelCache?: DriverOpenOptions['modelCache'];
  private savedCatalog?: Promise<{ account: string; models: DriverModel[] | undefined } | undefined>;
  private catalogRequest?: Promise<DriverModel[]>;
  private threadId?: string;
  private cwd = '';
  private readOnly = false;
  private turnCliPermissions?: string;
  private hasTurnEffort = false;
  private observedUsageProtocol = false;
  private observesManagedCompaction = false;
  private activeTurn:ActiveCodexTurn|null=null;
  private pendingInputId = '';
  private stopPending = false;
  private readonly startedTurns = new Set<string>();
  private readonly openRequests = new Map<string, DriverRequestKind>();
  private readonly childThreads = new Set<string>();
  private readonly childTurns = new Map<string, string>();
  private readonly completedChildTurns = new Set<string>();
  private readonly finishedChildren = new Set<string>();
  private readonly emitter = new Emitter();
  private exited = false;
  private stderrTail = '';
  private secrets: string[] = [];
  private nativeSkillDiscoveryContext?:{expected:CodexSkillDiscoveryExpectation;excludeProject:boolean};
  private managedMcpExpectation?:CodexManagedMcpExpectation;
  private hostOnlyReader=false;
  private managedMcpCatalog?:{threadId:string;catalogDigest:string};
  private managedMcpChecking=false;
  private managedMcpObservationRevision=0;
  private managedMcpHardRevision=0;
  private subscription?:{binding:CodexSubscriptionBinding;executable:DriverExecutable};
  private subscriptionRevision=0;
  private subscriptionConfirmed=false;
  private subscriptionInvalid=false;
  private boundManagedModel=false;
  private managedSelectionFailure?:string;
  private preparingTurn=false;
  private manualCompactionUnconfirmed=false;
  private manualCompactionRequestPending=false;
  private readonly manualCompactionTurns = new Set<string>();
  private preparedTurn?:PreparedManagedTurn;
  private writer?:{policy:CodexManagedWriterOptions;server:NonNullable<DriverOpenOptions['mcpServers']>[string]};
  private writerApprovalInvalid=false;
  private writerExecutor?:WriterExecutor;
  private issuedWriterEnvironment?:string;
  private readonly writerDrains=new Set<Promise<unknown>>();
  private readonly usedWriterEndpoints=new Set<string>();

  constructor(private readonly spawnFn: CodexSpawn = (c, a, o) => spawn(c, a, { ...o, detached: process.platform !== 'win32', stdio: ['pipe', 'pipe', 'pipe'] }), private readonly closeGraceMs = 5000) {}

  on = this.emitter.on.bind(this.emitter);

  async open(o: DriverOpenOptions) {
    const managedContext=o.managedContext&&managedContextSpecSchema.parse(o.managedContext);
    if(o.textOnly)throw new DriverError('UNSUPPORTED','当前 Codex 执行器不能确认纯文本工具与用户指令隔离');
    if(o.nativeSkillDiscovery&&(managedContext||o.readOnly||!supportsCodexSkillOnlyDiscovery(o.executable.version)))throw new DriverError('REJECTED','普通 Skill 目录发现合同不能用于当前受管、只读或未核执行器');
    if (this.child) throw new DriverError('STATE', '实例已打开');
    if(o.codexSubscriptionBinding){
      const binding=codexSubscriptionBindingSchema.parse(o.codexSubscriptionBinding);
      if(!managedContext||o.executable.version!==binding.version||o.model!==binding.model||(o.managedEffort??null)!==binding.requestedEffort||o.tier!=='ask'||o.resumedGoal)
        throw new DriverError('REJECTED','原受管订阅目标及真实执行器绑定不符');
      this.subscription={binding,executable:{...o.executable}};
    }
    const writer=o.nativeGitAuthor&&codexManagedWriterPolicy(o);
    const expectation=codexManagedMcpExpectation(o,!!writer);
    if(writer){
      if(!expectation)throw new DriverError('REJECTED','Codex 作者缺少专用原生工具目录');
      const approved=o.mcpServers![expectation.serverName];
      if(!approvedCodexWriterBridgeEnvironment(approved.env))throw new DriverError('REJECTED','Codex 作者工具不得继承其他作用域环境注入');
      this.writer={policy:writer,server:{command:approved.command,args:[...approved.args],env:approved.env&&{...approved.env}}};
    }
    this.managedMcpExpectation=expectation;
    this.hostOnlyReader=!!expectation&&!writer;
    this.modelCache = this.subscription?undefined:o.modelCache;
    this.secrets = Object.entries(o.env).filter(([name]) => /KEY|TOKEN|PASSWORD|SECRET/.test(name)).map(([,value]) => value).filter(Boolean);
    this.cwd = o.cwd; this.readOnly = o.readOnly === true;
    this.observedUsageProtocol=o.executable.version===codexUsageVersion;
    this.observesManagedCompaction=!!managedContext&&o.executable.version==='0.173.0';
    this.boundManagedModel=!!managedContext&&!!o.model&&o.executable.version===codexSubscriptionBindingVersion;
    this.turnCliPermissions = !this.readOnly && codexSupportsTurnPermissions(o.executable.version) ? o.codexCliPermissions : undefined;
    o.assertStarting?.();
    const extraArgs = [...(o.extraArgs ?? [])];
    const projectContext = o.projectContextMcp;
    if (projectContext) extraArgs.push('-c', `mcp_servers.${projectContext.name}={command=${JSON.stringify(projectContext.command)},args=${JSON.stringify(projectContext.args)},default_tools_approval_mode="approve",startup_timeout_sec=3,required=false}`);
    if (this.readOnly||writer) extraArgs.push('-c', 'features.hooks=false', '-c', 'features.plugins=false', '-c', 'features.remote_plugin=false');
    if(writer||this.hostOnlyReader)extraArgs.push('-c','features.shell_snapshot=false','-c','allow_login_shell=false','-c','web_search="disabled"');
    // This final explicit override also protects direct managed launches
    // after a host integration appends its own local MCP registration.
    if(managedContext)extraArgs.push('-c',codexHostOnlyAppsDisabledConfig);
    const child = this.spawnFn(o.executable.path, ['app-server', ...extraArgs], { cwd: o.cwd, env: codexEnv(o.env) });
    this.child = child;
    child.stderr?.on('data', (b: Buffer) => { const message = redact(b.toString('utf8'), this.secrets); this.stderrTail = (this.stderrTail + message).slice(-2000); this.emitter.emit({ type: 'diagnostic', message: message.slice(0, 4000) }); });
    const spawnError = new Promise<never>((_, reject) => child.once('error', e => reject(new DriverError('EXITED', `无法启动 Codex：${e.message}`))));
    spawnError.catch(() => {});
    child.once('exit', (code, signal) => {
      this.exited = true;
      this.releaseWriterExecutor();
      this.rpc?.close(new DriverError('EXITED', `Codex 已退出（${code ?? signal}）${this.stderrTail ? `：${this.stderrTail.trim()}` : ''}`));
      const turn = this.activeTurn;
      if (turn) {
        this.activeTurn = null;
        const error=this.managedSelectionFailure;
        // The managed Work may have issued effects before transport loss.
        // A process exit without a native terminal does not settle them.
        const unknown = !!managedContext || !!error;
        this.emitter.emit({type:'turn.completed',nativeTurnId:turn.nativeTurnId,status:unknown?'unknown':turn.interrupted?'interrupted':'failed',
          ...(unknown||!turn.interrupted?{error:error??'app-server 退出'}:{})});
      }
      this.emitter.emit({ type: 'exit', code, signal });
    });
    if (child.pid) this.emitter.emit({ type: 'process', pid: child.pid });
    this.rpc = new JsonlRpcPeer(child.stdout!, child.stdin!, {
      notification: (m, p) => this.onNotification(m, p),
      request: (id, m, p) => this.onRequest(id, m, p),
      invalid: line => this.emitter.emit({ type: 'diagnostic', message: `无法解析的输出：${line.slice(0, 500)}` }),
    });
    this.catalog = new CodexCatalogReader(this.rpc, child.stderr);
    // A write after the process exited (e.g. it failed to start) raises EPIPE on stdin; fail the session, not the main process.
    child.stdin?.on('error', error => this.rpc?.close(new DriverError('EXITED', `Codex 输入通道已关闭（${(error as NodeJS.ErrnoException).code ?? error.message}）${this.stderrTail ? `：${this.stderrTail.trim()}` : ''}`)));
    const abort = () => this.rpc?.close(new DriverError('STATE', '会话预恢复已取消'));
    o.startupSignal?.addEventListener('abort', abort, { once: true });
    if (o.startupSignal?.aborted) abort();
    const tier = CODEX_TIERS[o.tier];
    const work = (async () => {
      await o.beforeInitialize?.();
      await this.rpc!.call('initialize', { clientInfo, capabilities: { experimentalApi: true } });
      o.assertStarting?.();
      this.rpc!.notify('initialized');
      this.savedCatalog = this.readSavedCatalog(this.rpc!);
      const staticInstructions=[o.hostBusinessInstructions,managedContext?.instructions].filter(Boolean).join('\n\n');
      const instructions=staticInstructions?this.readDeveloperInstructions(this.rpc!,o.cwd,staticInstructions):undefined;
      if (o.resumeNativeId && o.recoverGoals) {
        const state = await this.rpc!.call<{ goal?: { objective: string; status: string; createdAt: number; updatedAt: number } | null }>('thread/goal/get', { threadId: o.resumeNativeId });
        if (state.goal?.status === 'active') {
          await this.rpc!.call('thread/goal/set', { threadId: o.resumeNativeId, origin: 'user', status: 'paused' });
          this.emitter.emit({ type: 'diagnostic', message: '恢复前发现原生目标仍在进行，已先暂停；不会因恢复会话自动续轮。' });
        }
      }
      let nativeSkillDiscovery:CodexSkillDiscoveryReceipt|undefined;
      const verifiedScopeObservation=supportsCodexSkillOnlyDiscovery(o.executable.version)&&o.nativeProjectSkillRoots!==undefined;
      if (o.skillRoots?.length||o.nativeProjectSkillRoots?.length||o.nativeSkillDiscovery||verifiedScopeObservation) {
        if(o.skillRoots?.length)await this.rpc!.call('skills/extraRoots/set', { extraRoots: o.skillRoots.map(s => s.path) });
        // Updating the extra roots already invalidates the native Skill cache.
        const listed = await this.rpc!.call<{ data?: { skills?: { name: string; path: string; enabled: boolean }[] }[] }>('skills/list', { cwds: [o.cwd],...(o.nativeSkillDiscovery||verifiedScopeObservation?{forceReload:true}:{}) });
        const skills = listed.data?.flatMap(d => d.skills ?? []) ?? [];
        for (const root of o.skillRoots??[]) if (skills.filter(s => s.name === root.name && s.enabled).length !== 1 || !skills.some(s => s.name === root.name && s.path === root.path + '/SKILL.md' && s.enabled)) throw new DriverError('REJECTED', `Skill 未按冻结目录加载：${root.name}`);
        if(o.nativeProjectSkillRoots?.length){
          if(!Array.isArray(listed?.data))throw new DriverError('REJECTED','无法核对通用任务的原生 Skill 目录');
          for(const skill of skills.filter(s=>s.enabled!==false)){
            if(typeof skill.path!=='string'||!isAbsolute(skill.path)||o.nativeProjectSkillRoots.some(root=>{const rel=relative(root,skill.path);return !isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep);}))
              throw new DriverError('REJECTED','通用任务检测到原生项目 Skill 仍启用，已停止本次启动以保留原项目作用域');
          }
        }
        if(verifiedScopeObservation){
          try{assertCodexNoProjectSkills(o.cwd,listed);}catch(error){throw new DriverError('REJECTED',(error as Error).message);}
        }
        if(o.nativeSkillDiscovery){
          try{nativeSkillDiscovery=confirmCodexSkillDiscovery(o.nativeSkillDiscovery,o.cwd,listed,o.nativeProjectSkillRoots!==undefined);}
          catch(error){throw new DriverError('REJECTED',(error as Error).message);}
          this.nativeSkillDiscoveryContext={expected:o.nativeSkillDiscovery,excludeProject:o.nativeProjectSkillRoots!==undefined};
        }
      }
      // 新线程不带模型打开，响应里的 model 即执行器默认；所选模型随每轮显式发送（模型覆盖对后续轮次持续生效，复核 FR03）。
      const sandbox = !this.readOnly && o.tier !== 'full' && o.codexCliPermissions
        ? { permissions: o.codexCliPermissions }
        : { sandbox: this.readOnly ? 'read-only' : SANDBOX_MODE[tier.sandboxPolicy.type] };
      const developerInstructions = await instructions;
      if(managedContext&&!developerInstructions)throw new DriverError('REJECTED','无法核对原 developer 指令，受管角色不能回退历史');
      const common = { cwd: o.cwd, ...this.turnApproval(tier), ...sandbox,
        ...(developerInstructions ? { developerInstructions } : {}) };
      // Ordinary M14 still learns the native default on first open. A
      // managed role must apply the explicit frozen model/effort at the
      // native thread boundary (including resume), not learn a replacement.
      const exactEffort=this.subscription?.binding.effectiveEffort??o.managedEffort;
      const managedChoice=managedContext&&o.model?{model:o.model,
        ...(exactEffort?{config:{model_reasoning_effort:exactEffort}}:{})}:{};
      o.assertStarting?.();
      if (o.beforeThreadOpen) {
        await o.beforeThreadOpen();
        o.assertStarting?.();
      }
      if(this.subscription){
        await this.verifySubscriptionAccount(true);o.assertStarting?.();this.assertSubscriptionCurrent();
      }
      if(writer){
        await this.verifyWriterConfig('open');
        o.assertStarting?.();
        if(this.subscription)this.assertSubscriptionCurrent();
      }
      const r = o.resumeNativeId
        ? await this.rpc!.call<CodexThreadOpenReply>('thread/resume', { threadId: o.resumeNativeId, excludeTurns: true, ...common, ...(o.model ? { model: o.model } : {}),...managedChoice })
        : await this.rpc!.call<CodexThreadOpenReply>('thread/start', { ...common,...managedChoice,...(writer||this.hostOnlyReader?{environments:[]}:{}),...(managedContext&&o.model?{allowProviderModelFallback:false}:{}) });
      o.assertStarting?.();
      if (!r?.thread?.id) throw new DriverError('PROTOCOL', 'thread 响应缺少 id');
      const namedPermissions = o.executable.version === codexPermissionProfileReceiptVersion ? sandbox.permissions : undefined;
      if ((managedContext || namedPermissions) && o.resumeNativeId && r.thread.id !== o.resumeNativeId)
        throw new DriverError('PROTOCOL', '恢复返回其他原生会话，无法核对原权限');
      if (o.managedResumeTurnId) {
        if (!managedContext || !o.resumeNativeId) throw new DriverError('REJECTED', '缺少原受管会话，不能核对原生历史');
        await this.verifyManagedResumeTurn(r.thread.id, o.managedResumeTurnId);
        o.assertStarting?.();
      }
      if(this.subscription)this.assertSubscriptionCurrent();
      if(managedContext&&o.model&&(r.model!==o.model||(exactEffort&&r.reasoningEffort!==exactEffort)))
        throw new DriverError('REJECTED','Codex 未确认原受管模型或推理档位；不能进入普通默认配置');
      if (namedPermissions && r.activePermissionProfile?.id !== namedPermissions)
        throw new DriverError('REJECTED', 'Codex 未确认原具名权限配置');
      if (writer){writer.assertConfigFile();assertCodexWriterThread(r,writer);}
      else if (this.managedMcpExpectation && (r.cwd !== o.cwd || r.approvalPolicy !== 'never' ||
        r.sandbox?.type !== 'readOnly' || r.sandbox.networkAccess !== false))
        throw new DriverError('REJECTED', 'Codex 未确认原受管只读权限、审批模式或工作目录');
      this.threadId = r.thread.id;
      if(writer||this.hostOnlyReader){
        if(o.resumeNativeId){
          await this.clearExecutionEnvironments();
          await this.verifyHostOnlyEnvironments(r.thread.id);
        }
        else if(!Array.isArray(r.thread.environments)||r.thread.environments.length)
          throw new DriverError('REJECTED','Codex 原宿主专用执行环境未清空');
      }
      if(this.managedMcpExpectation){
        const seen=await this.requireManagedMcpCatalog(r.thread.id,this.managedMcpExpectation,true,o.assertStarting);
        if(seen.observationRevision!==this.managedMcpObservationRevision)throw new DriverError('REJECTED','Codex 原专用目录观察已失效');
        this.managedMcpCatalog={threadId:r.thread.id,catalogDigest:seen.catalogDigest};
        this.emitter.emit({type:'native',name:'host/managed-codex-mcp-catalog',payload:{schema:1,threadId:r.thread.id,phase:'open',...seen,qualification:'not-established'}});
        if(seen.observationRevision!==this.managedMcpObservationRevision){this.managedMcpCatalog=undefined;throw new DriverError('REJECTED','Codex 原专用目录观察已失效');}
      }else for (const name of o.requiredMcpServers ?? []) {
        const deadline = Date.now() + 35_000;
        while (true) {
          o.assertStarting?.();
          const status = await this.rpc!.call<{ data?: { name: string; runtimeStatus?: string; toolsError?: string; tools?: Record<string, unknown> }[] }>('mcpServerStatus/list', { threadId: r.thread.id, serverName: name, detail: 'full' }, 30_000);
          const server = status.data?.find(s => s.name === name);
          if (!server) throw new DriverError('REJECTED', `宿主 MCP 未进入原生配置：${name}`);
          if (server.tools && Object.keys(server.tools).length) break;
          if (['failed','disabled','cancelled','authenticationRequired'].includes(server.runtimeStatus ?? '') || server.toolsError || Date.now() >= deadline) throw new DriverError('REJECTED', `宿主 MCP 未就绪：${name} / ${server.runtimeStatus ?? 'unknown'} / ${redact(server.toolsError ?? '', this.secrets).slice(0, 1000)}`);
          await new Promise(resolve => setTimeout(resolve, 100));
        }
      }
      const projectContextMcpReady = projectContext && await this.checkProjectContext(r.thread.id, projectContext.name);
      o.assertStarting?.();
      this.assertManagedNativeCurrent();
      if(this.subscription)this.assertSubscriptionCurrent();
      this.assertWriterApprovalCurrent();
      this.emitter.emit({ type: 'session', nativeId: r.thread.id });
      // Skill 目录：协议探测失败只让 $Skill 菜单为空，不影响会话。
      if(writer||this.hostOnlyReader)this.emitter.emit({type:'catalog',commands:['compact'],skills:[]});
      else void this.rpc!.call<{ data?: { skills?: { name: string; description?: string; enabled?: boolean }[] }[] }>('skills/list', { cwds: [o.cwd] }, 15_000)
        .then(s => this.emitter.emit({ type: 'catalog', commands: ['goal', 'compact', 'review'], skills: (s?.data ?? []).flatMap(e => e.skills ?? []).filter(k => k.enabled !== false).map(k => ({ name: k.name, description: k.description })) }))
        .catch(() => this.emitter.emit({ type: 'catalog', commands: ['goal', 'compact', 'review'], skills: [] }));
      // 恢复的线程带着上次的模型覆盖，不能当默认；需要时再经 defaultModel() 从配置与模型目录读取。
      const defaultModel = !o.resumeNativeId && typeof r.model === 'string' && r.model ? r.model : undefined;
      const nativeSelection = (!o.resumeNativeId || r.thread.id === o.resumeNativeId) && typeof r.model === 'string' && r.model
        && typeof r.reasoningEffort === 'string' && r.reasoningEffort
        ? { model: r.model, effort: r.reasoningEffort } : undefined;
      return { nativeId: r.thread.id, confirmed: true, projectContextMcpReady, ...(defaultModel ? { defaultModel } : {}),
        ...(nativeSelection ? { nativeSelection } : {}), ...(developerInstructions ? { hostBusinessInstructionsInstalled: true } : {}),
        ...(nativeSkillDiscovery?{nativeSkillDiscovery}:{}),
        ...(managedContext?{managedContextTransport:describeManagedTransport(managedContext,'developer-instructions','request-accepted')}: {}) };
    })();
    try {
      return await Promise.race([work, spawnError]);
    } finally {
      o.startupSignal?.removeEventListener('abort', abort);
    }
  }

  private turnApproval(tier:CodexTierParams){
    return {approvalPolicy:this.readOnly||this.writer?'never':tier.approvalPolicy,approvalsReviewer:this.writer?'user':tier.approvalsReviewer};
  }

  private assertWriterApprovalCurrent(){
    if(this.writerApprovalInvalid)throw new DriverError('REJECTED',writerApprovalFailure);
  }

  private async verifyManagedResumeTurn(threadId: string, nativeTurnId: string) {
    const failure = () => new DriverError('REJECTED', '无法核对原受管 Codex 回合的原生历史');
    const deadline = performance.now() + 5000;
    const seen = new Set<string>();
    let cursor: string | undefined;
    do {
      const remaining = Math.ceil(deadline - performance.now());
      if (remaining <= 0) throw failure();
      type HistoryPage = { data?: { id?: string; items?: { type?: string; content?: unknown }[] }[]; nextCursor?: unknown };
      const page = await this.rpc!.call<HistoryPage>('thread/turns/list', {
        threadId, cursor, limit: 16, sortDirection: 'desc', itemsView: 'summary',
      }, remaining).catch(() => { throw failure(); });
      if (!Array.isArray(page?.data)) throw failure();
      const turn = page.data.find(candidate => candidate?.id === nativeTurnId);
      if (turn) {
        if (Array.isArray(turn.items) && turn.items.some(item =>
          item?.type === 'userMessage' && Array.isArray(item.content) && item.content.length > 0)) return;
        throw failure();
      }
      if (typeof page.nextCursor !== 'string' || !page.nextCursor || seen.has(page.nextCursor)) throw failure();
      cursor = page.nextCursor;
      seen.add(cursor);
    } while (cursor);
  }

  private async clearExecutionEnvironments(){
    await this.rpc!.call('thread/settings/update',{threadId:this.threadId,environments:[]},5000);
  }

  private async readExecutionEnvironments(threadId:string):Promise<unknown[]>{
    const actual=await this.rpc!.call<Pick<CodexThreadOpenReply,'thread'>>('thread/read',{threadId,includeTurns:false},5000);
    if(this.exited||this.threadId!==threadId||actual?.thread?.id!==threadId||
      !Array.isArray(actual.thread.environments))
      throw new DriverError('REJECTED','Codex 原宿主专用执行环境未清空');
    return actual.thread.environments;
  }

  private async verifyHostOnlyEnvironments(threadId:string){
    if((await this.readExecutionEnvironments(threadId)).length)
      throw new DriverError('REJECTED','Codex 原宿主专用执行环境未清空');
  }

  private async restoreWriterHostOnlyEnvironments(threadId:string){
    const environments=await this.readExecutionEnvironments(threadId);
    if(!environments.length){this.issuedWriterEnvironment=undefined;return;}
    // Codex retains a turn's selected environment after the host revokes its worker.
    // Clear only that exact selection. Any other environment is a scope change.
    const [retired]=environments as ({environmentId?:unknown;cwd?:unknown}|null)[];
    if(this.stopPending||this.writerExecutor||environments.length!==1||!this.issuedWriterEnvironment||
      retired?.environmentId!==this.issuedWriterEnvironment||retired.cwd!==this.cwd)
      throw new DriverError('REJECTED','Codex 原宿主专用执行环境未清空');
    await this.clearExecutionEnvironments();
    await this.verifyHostOnlyEnvironments(threadId);
    this.issuedWriterEnvironment=undefined;
  }

  private releaseWriterExecutor(executor=this.writerExecutor){
    if(!executor||executor!==this.writerExecutor)return;
    this.writerExecutor=undefined;
    try{
      executor.lease.revoke();
      if(executor.lease.drained){
        const drain:Promise<unknown>=executor.lease.drained.catch(()=>false);
        this.writerDrains.add(drain);
        void drain.then(()=>this.writerDrains.delete(drain));
      }
    }
    catch{
      this.writerApprovalInvalid=true;
      this.emitter.emit({type:'unusable',reason:'未能确认原作者执行器撤权'});
    }
  }

  private async registerWriterExecutor(acquire:()=>Promise<NativeGitAuthorExecutor>){
    const lease=await acquire();
    const executor={id:'wy-author-'+randomUUID(),lease};
    this.writerExecutor=executor;
    try{
      const {url,token}=lease;
      const endpointUrl=/^ws:\/\/127\.0\.0\.1:([1-9]\d{0,4})\/?$/.exec(url);
      if(!endpointUrl||Number(endpointUrl[1])>65535||!/^[A-Za-z0-9_-]{32,256}$/.test(token))
        throw new DriverError('REJECTED','原作者执行器地址或凭据不符');
      const endpoint=createHash('sha256').update(token).digest('hex');
      if(this.usedWriterEndpoints.has(endpoint))throw new DriverError('REJECTED','原作者执行器凭据已经使用');
      if(this.stopPending||this.exited)throw new DriverError('STATE','原作者执行器准备期间已停止');
      this.assertWriterApprovalCurrent();
      lease.assertCurrent();
      this.usedWriterEndpoints.add(endpoint);
      this.secrets.push(token);
      try{await this.rpc!.call('environment/add',{environmentId:executor.id,execServerUrl:url,authBearerToken:token},5000);}
      catch{throw new DriverError('REJECTED','原作者执行器未获原生注册确认');}
      const ready=await lease.ready;
      if(this.writerExecutor!==executor||this.stopPending||this.exited)throw new DriverError('STATE','原作者执行器注册期间已停止');
      if(!ready)throw new DriverError('REJECTED','原作者执行器未完成实际连接与初始化');
      lease.assertCurrent();
      return executor;
    }catch(error){
      this.releaseWriterExecutor(executor);
      throw error;
    }
  }

  private async verifyWriterConfig(phase:'open'|'active'='active'){
    const writer=this.writer,expected=this.managedMcpExpectation,peer=this.rpc;
    if(!writer)return;
    this.assertWriterApprovalCurrent();
    if(!expected||!peer||this.exited)throw new DriverError('STATE','Codex 作者会话不可核');
    const original=this.threadId;
    writer.policy.assertConfigFile();
    // Initial merged config can compete with other Work I/O. Use the same
    // bound as catalogue startup, without retrying or changing active turns.
    const actual=await peer.call<unknown>('config/read',{cwd:this.cwd,includeLayers:false},phase==='open'?managedStartupTimeoutMs:5_000);
    this.assertWriterApprovalCurrent();
    if(this.exited||this.rpc!==peer||this.threadId!==original)throw new DriverError('STATE','Codex 作者会话已变化');
    writer.policy.assertConfigFile();
    assertCodexWriterMergedConfig(actual,writer.policy,expected,writer.server);
  }

  private async requireManagedMcpCatalog(threadId:string,expected:CodexManagedMcpExpectation,waitForStartup:boolean,assertCurrent?:()=>void){
    const deadline=Date.now()+(waitForStartup?managedStartupTimeoutMs:10_000);
    while(true){
      const revision=this.managedMcpObservationRevision,hardRevision=this.managedMcpHardRevision;
      if(waitForStartup&&hardRevision!==0)throw new DriverError('REJECTED','Codex 原专用目录发生未确认的启动失败或注册变化；不进入原生回合');
      const seen=await observeCodexManagedMcpCatalog(threadId,expected,async params=>{
        assertCurrent?.();const remaining=deadline-Date.now();
        if(!this.rpc||this.exited||this.threadId!==threadId||remaining<=0)throw new DriverError('REJECTED','Codex 原专用目录观察已失效');
        return this.rpc.call<unknown>('mcpServerStatus/list',params,Math.min(remaining,10_000));
      },waitForStartup?'open':'before-turn');
      assertCurrent?.();
      if(!this.rpc||this.exited||this.threadId!==threadId)throw new DriverError('REJECTED','Codex 原专用目录观察已失效');
      if(revision!==this.managedMcpObservationRevision){
        // An initial expected local 'starting' transition is not readiness.
        // Discard the entire observed page set and obtain a fresh complete
        // catalogue within the original deadline. Never do this for a
        // failure, foreign registration, or after a confirmed session.
        if(waitForStartup&&!this.managedMcpCatalog&&hardRevision===this.managedMcpHardRevision&&Date.now()<deadline){
          await new Promise(resolve=>setTimeout(resolve,100));continue;
        }
        throw new DriverError('REJECTED','Codex 原专用目录在观察期间发生状态变化；不进入原生回合');
      }
      if(seen.state==='ready')return {...seen,observationRevision:revision};
      if(!waitForStartup||Date.now()>=deadline)throw new DriverError('REJECTED','Codex 原专用目录未确认连接；不进入原生回合');
      await new Promise(resolve=>setTimeout(resolve,100));
    }
  }

  private async checkProjectContext(threadId: string, serverName: string): Promise<boolean> {
    try {
      const status = await this.rpc!.call<{ data?: { name: string; tools?: Record<string, unknown> }[] }>(
        'mcpServerStatus/list', { threadId, serverName, detail: 'full' }, 3_500,
      );
      const server = status.data?.find(item => item.name === serverName);
      return Boolean(server?.tools && Object.hasOwn(server.tools, 'project_context'));
    } catch {
      return false;
    }
  }

  /** 执行器默认模型：用户配置的 model，否则模型目录里标记为默认的那个；读不到返回 undefined。 */
  async defaultModel(): Promise<string | undefined> {
    if (!this.rpc) return undefined;
    try {
      const c = await this.rpc.call<{ config?: { model?: string | null } }>('config/read', { cwd: this.cwd }, 5_000);
      if (c?.config?.model) return c.config.model;
      return (await this.modelCatalog()).find(m => m.isDefault)?.id;
    } catch { return undefined; }
  }

  async modelCatalog(onFallback?: (models: DriverModel[]) => void): Promise<DriverModel[]> {
    if (!this.catalog || !this.rpc) return [];
    this.catalogRequest ??= this.readModels(this.catalog, onFallback).finally(() => { this.catalogRequest = undefined; });
    return this.catalogRequest;
  }

  private async readDeveloperInstructions(peer: JsonlRpcPeer, cwd: string, hostInstructions: string) {
    try {
      const { config } = await peer.call<{ config?: { developer_instructions?: unknown } }>('config/read', { cwd }, 750);
      const configured = config?.developer_instructions;
      // Avoid overriding a setting when the native configuration could not be verified.
      if (configured === null || typeof configured === 'string') {
        return configured ? configured + '\n\n' + hostInstructions : hostInstructions;
      }
    } catch { /* Use the existing turn-time context path. */ }
    return undefined;
  }

  private async readSavedCatalog(peer: JsonlRpcPeer) {
    if (!this.modelCache) return undefined;
    const started = performance.now();
    const report = (result: Extract<DriverEvent, { type: 'model_cache' }>['result']) =>
      this.emitter.emit({ type: 'model_cache', result, elapsedMs: Math.round(performance.now() - started) });
    let account: string | undefined;
    try { account = await catalogAccount(peer); }
    catch (error) {
      report(error instanceof DriverError && error.code === 'TIMEOUT' ? 'account_timeout' : 'account_failed');
      return undefined;
    }
    if (!account) { report('account_unavailable'); return undefined; }
    try {
      const models = await this.modelCache.read(account);
      report(models ? 'hit' : 'miss');
      return { account, models };
    }
    catch { report('read_failed'); return { account, models: undefined }; }
  }

  private async readModels(catalog: CodexCatalogReader, onFallback?: (models: DriverModel[]) => void) {
    const lookup = this.savedCatalog ?? this.readSavedCatalog(this.rpc!);
    this.savedCatalog = undefined;
    const saved = await lookup;
    if (saved?.models) return saved.models;
    // The chooser can refresh its independent catalogue. The running session
    // needs one bounded native read so retries cannot hold a user's turn.
    const result = await catalog.read(onFallback, { attempts: 1, timeoutMs: 6_000 });
    if (saved && result.confirmed) this.modelCache?.write(saved.account, result.models);
    return result.models;
  }
  async injectHistory(text: string) {
    if(this.subscription||this.writer||this.hostOnlyReader)throw new DriverError('REJECTED','受管会话仅接受原宿主当前交接');
    if (!this.rpc || !this.threadId || this.activeTurn) throw new DriverError('STATE', '历史交接需要空闲会话');
    await this.rpc.call('thread/inject_items', { threadId: this.threadId, items: [{ type: 'message', role: 'user', content: [{ type: 'input_text', text }] }] });
  }

  async verifyNativeSkillDiscovery(){
    const context=this.nativeSkillDiscoveryContext;
    if(!context||!this.rpc||this.exited)throw new DriverError('STATE','没有本次实际原生 Skill 发现会话');
    const listed=await this.rpc.call<unknown>('skills/list',{cwds:[this.cwd],forceReload:true},15000);
    try{return confirmCodexSkillDiscovery(context.expected,this.cwd,listed,context.excludeProject);}
    catch(error){throw new DriverError('REJECTED',(error as Error).message);}
  }

  private assertSubscriptionCurrent(revision?:number){
    if(!this.subscription||!this.subscriptionConfirmed||this.subscriptionInvalid||this.exited||
      revision!==undefined&&revision!==this.subscriptionRevision)
      throw new DriverError('REJECTED','原实际订阅账号已变化或不可核；不发行新的原生请求');
  }
  private async verifySubscriptionAccount(initial=false){
    const bound=this.subscription,peer=this.rpc;
    if(!bound||!peer||this.subscriptionInvalid||this.exited)throw new DriverError('REJECTED','原实际订阅账号已不可核');
    if(!initial)this.assertSubscriptionCurrent();
    const phase=initial?'open':'before-issue';
    let revision=this.subscriptionRevision;
    let reason:CodexSubscriptionFailureReason='account-read-failed';
    const validate=(account:string|undefined)=>{
      if(!account){reason='account-unverified';throw Error('unverified account');}
      if(boundCodexAccount(account,bound.executable)!==bound.binding.accountDigest){reason='account-mismatch';throw Error('different account');}
      if(this.subscriptionInvalid||this.exited){reason='native-ended';throw Error('invalid native owner');}
    };
    try{
      const account=await readCodexSubscriptionAccount(peer,initial?'open':'current');
      validate(account);
      if(initial){
        // Routing may still publish its initial account notification during
        // initialization/the first read. The first exact match is only a
        // candidate, not admission. Require a second same-peer observation
        // of the original identity and no change across that observation.
        revision=this.subscriptionRevision;reason='account-read-failed';
        validate(await readCodexSubscriptionAccount(peer));
      }
      if(revision!==this.subscriptionRevision){reason='account-revision-changed';throw Error('account changed');}
    }catch(error){
      const sameOwner=peer===this.rpc&&bound===this.subscription&&!this.subscriptionInvalid&&
        !this.exited&&revision===this.subscriptionRevision;
      this.subscriptionInvalid=true;
      if(reason==='account-read-failed'&&error instanceof DriverError){
        if(error.code==='TIMEOUT')reason='account-read-timeout';
        if(error.code==='EXITED')reason='native-ended';
      }
      this.emitter.emit({type:'codex-subscription-check',observation:{phase,matched:false,reason}});
      // A startup timeout is a pre-thread failure. M14 independently checks
      // that nothing was issued and the original attempt has drained before
      // considering its one bounded retry. Never retry a turn here.
      if(initial&&sameOwner&&reason==='account-read-timeout')
        throw new DriverError('TIMEOUT','订阅账号身份、路由核对超时，未启动原生会话');
      throw new DriverError('REJECTED','原实际订阅账号身份、路由或当前绑定不可核；不会改用其他账号');
    }
    this.subscriptionConfirmed=true;
    this.emitter.emit({type:'codex-subscription-check',observation:{phase,matched:true}});
    return revision;
  }
  private assertSubscriptionChoice(input:ManagedSubscriptionTurnChoice){
    const b=this.subscription?.binding;
    if(!b||!input.clientInputId||input.model!==b.model||(input.effort??null)!==b.requestedEffort||input.tier!=='ask')
      throw new DriverError('REJECTED','原受管回合模型、档位或输入身份已变化');
  }
  private assertManagedTurnChoice(input:ManagedSubscriptionTurnChoice){
    this.assertWriterApprovalCurrent();
    if(this.subscription)this.assertSubscriptionChoice(input);
    const policy=this.writer?.policy;
    if(policy&&(!input.clientInputId||input.model!==policy.choice.model||(input.effort??null)!==policy.choice.effort||input.tier!=='ask'))
      throw new DriverError('REJECTED','原 Codex 作者回合模型、档位或输入身份已变化');
  }

  private assertPreparedTurn(choice:ManagedSubscriptionTurnChoice){
    this.assertManagedTurnChoice(choice);const p=this.preparedTurn;
    if(this.stopPending||this.exited||this.activeTurn||this.pendingInputId||this.preparingTurn||!p||p.threadId!==this.threadId||p.choice.clientInputId!==choice.clientInputId)
      throw new DriverError('STATE','原受管回合未完成当前发行前核验或已停止');
    if(this.subscription)this.assertSubscriptionCurrent(p.revision);
    if(p.mcpRevision!==undefined&&p.mcpRevision!==this.managedMcpObservationRevision)
      throw new DriverError('REJECTED','原专用工具目录观察已失效');
    this.writer?.policy.assertConfigFile();
    if(this.writer){
      if(!p.executor||this.writerExecutor!==p.executor)throw new DriverError('STATE','原作者执行器权限已失效');
      p.executor.lease.assertCurrent();
    }
  }

  async prepareManagedSubscriptionTurn(input:ManagedSubscriptionTurnChoice):Promise<ManagedSubscriptionTurnPreparation>{
    if(!this.subscription||this.writer)throw new DriverError('REJECTED','原会话未提供当前订阅发行前核验');
    return this.prepareManagedTurn(input);
  }

  async prepareNativeGitAuthorTurn(input:ManagedSubscriptionTurnChoice,acquire:()=>Promise<NativeGitAuthorExecutor>):Promise<ManagedSubscriptionTurnPreparation>{
    if(!this.writer)throw new DriverError('REJECTED','原会话未提供 Codex 作者发行前核验');
    return this.prepareManagedTurn(input,acquire);
  }

  needsNativeGitAuthorColdResume(){
    return !!this.writer&&!!this.issuedWriterEnvironment;
  }

  /** Bind current native observations to one input before the durable host
   * gate. Account, tool and file changes can invalidate the same preparation. */
  private async prepareManagedTurn(input:ManagedSubscriptionTurnChoice,acquire?:()=>Promise<NativeGitAuthorExecutor>):Promise<ManagedSubscriptionTurnPreparation>{
    this.assertManagedNativeCurrent();
    this.assertManagedTurnChoice(input);
    if(this.subscription)this.assertSubscriptionCurrent();
    if(!this.threadId||this.exited||this.activeTurn||this.pendingInputId||this.preparingTurn||this.managedMcpChecking)
      throw new DriverError('STATE','原受管会话尚未空闲');
    this.releaseWriterExecutor();
    this.preparedTurn=undefined;this.stopPending=false;this.preparingTurn=true;
    const threadId=this.threadId;
    const choice={clientInputId:input.clientInputId,model:input.model,effort:input.effort,tier:input.tier};
    const initialMcpRevision=this.managedMcpObservationRevision;
    let prepared:PreparedManagedTurn;
    try{
      if(this.writer)await this.verifyWriterConfig();
      const revision=this.subscription?await this.verifySubscriptionAccount():undefined;
      if(this.writer&&initialMcpRevision!==this.managedMcpObservationRevision)
        throw new DriverError('REJECTED','Codex 作者核验期间专用工具目录已变化');
      const mcpRevision=await this.verifyMcpForNewTurn(false);
      if(this.writer&&!acquire)throw new DriverError('REJECTED','缺原独立作者执行器');
      const executor=acquire?await this.registerWriterExecutor(acquire):undefined;
      if(this.subscription)this.assertSubscriptionCurrent(revision);
      if(this.stopPending||this.exited||this.activeTurn||this.pendingInputId||this.threadId!==threadId)throw new DriverError('STATE','原核验期间已停止或回合变化');
      this.writer?.policy.assertConfigFile();
      prepared={choice,threadId,revision,mcpRevision,executor};this.preparedTurn=prepared;
    }catch(error){this.releaseWriterExecutor();throw error;}
    finally{this.preparingTurn=false;}
    return {assertCurrent:()=>{
      if(this.preparedTurn!==prepared)throw new DriverError('STATE','原发行前核验已消费或失效');
      this.assertPreparedTurn(choice);
    },discard:()=>{
      if(this.preparedTurn!==prepared)return;
      this.preparedTurn=undefined;
      this.releaseWriterExecutor(prepared.executor);
    }};
  }

  private async verifyMcpForNewTurn(resetStop:boolean){
    if(!this.managedMcpExpectation)return undefined;
    const original=this.managedMcpCatalog;
    if(!original||original.threadId!==this.threadId||this.managedMcpChecking||this.pendingInputId)throw new DriverError('REJECTED','Codex 原专用目录尚未确认或正在核原回合');
    if(resetStop)this.stopPending=false;
    this.managedMcpChecking=true;
    let observedRevision:number|undefined;
    try{
      if(this.writer)await this.restoreWriterHostOnlyEnvironments(original.threadId);
      const seen=await this.requireManagedMcpCatalog(original.threadId,this.managedMcpExpectation,false);
      if(this.writer||this.hostOnlyReader)await this.verifyHostOnlyEnvironments(original.threadId);
      if(this.stopPending)throw new DriverError('STATE','Codex 原专用目录核验期间已停止；不发行新回合');
      if(seen.catalogDigest!==original.catalogDigest||seen.observationRevision!==this.managedMcpObservationRevision||this.activeTurn||this.threadId!==original.threadId)throw new DriverError('REJECTED','Codex 原专用工具目录已变化；不进入新回合');
      observedRevision=seen.observationRevision;
      this.emitter.emit({type:'native',name:'host/managed-codex-mcp-catalog',payload:{schema:1,threadId:original.threadId,phase:'before-turn',...seen,qualification:'not-established'}});
    }finally{this.managedMcpChecking=false;}
    if(this.stopPending)throw new DriverError('STATE','Codex 原专用目录核验期间已停止；不发行新回合');
    if(observedRevision!==this.managedMcpObservationRevision)throw new DriverError('REJECTED','Codex 原专用目录观察已失效');
    return observedRevision;
  }
  async startTurn(input: TurnInput) {
    if (!this.rpc || !this.threadId) throw new DriverError('STATE', '会话尚未打开');
    this.assertManagedNativeCurrent();
    if(this.observesManagedCompaction&&this.preparingTurn)throw new DriverError('STATE','原手动压缩或回合核验尚未完成');
    if (this.activeTurn) throw new DriverError('STATE', '上一轮尚未结束');
    if(this.writer&&(input.goal||input.images?.length))throw new DriverError('REJECTED','Codex 作者须使用原获准输入，不接受附件或原生目标旁路');
    if(this.hostOnlyReader&&(input.goal||input.images?.length))throw new DriverError('REJECTED','Codex 宿主专用会话须通过宿主资料入口读取附件，不接受原生目标');
    const executor=this.preparedTurn?.executor;
    if(this.subscription||this.writer){this.assertPreparedTurn(input);this.preparedTurn=undefined;}
    else if(this.managedMcpExpectation)await this.verifyMcpForNewTurn(true);
    this.assertManagedNativeCurrent();
    const tier = CODEX_TIERS[input.tier];
    const sandbox = this.turnCliPermissions && input.tier !== 'full'
      ? { permissions: this.turnCliPermissions }
      : { sandboxPolicy: this.readOnly ? { type: 'readOnly', networkAccess: false } : tier.sandboxPolicy };
    // Omitting effort (or passing null directly) preserves the previous override. The
    // default-mode settings clear it while keeping the thread and its developer context.
    const actualEffort=this.subscription?.binding.effectiveEffort??input.effort;
    const clearEffort = !this.subscription&&this.hasTurnEffort && !input.effort && input.model
      ? { mode: 'default', settings: { model: input.model, reasoning_effort: null, developer_instructions: null } }
      : undefined;
    this.stopPending = false;
    this.pendingInputId = input.clientInputId;
    const threadId=this.threadId;
    let nativeAccepted=false;
    try{
      if(executor)this.issuedWriterEnvironment=executor.id;
      const r = await this.rpc.call<{ turn: { id: string } }>('turn/start', {
        threadId, cwd: this.cwd,
        input: [{ type: 'text', text: input.text, text_elements: [] }, ...(input.images ?? []).map(i => ({ type: 'localImage', path: i.path }))],
        clientUserMessageId: input.clientInputId,
        ...this.turnApproval(tier), ...sandbox,
        ...(executor?{environments:[{environmentId:executor.id,cwd:this.cwd}]}:this.hostOnlyReader?{environments:[]}:{}),
        ...(input.model ? { model: input.model } : {}),
        ...(actualEffort ? { effort: actualEffort } : {}),
        ...(clearEffort ? { collaborationMode: clearEffort } : {}),
      });
      nativeAccepted=true;
      const nativeTurnId = r?.turn?.id;
      if (!nativeTurnId) throw new DriverError('PROTOCOL', 'turn/start 响应缺少 turn.id');
      if(executor&&this.activeTurn&&(this.activeTurn as ActiveCodexTurn).nativeTurnId!==nativeTurnId)
        throw new DriverError('PROTOCOL','原作者回合通知与发行应答不一致');
      if (actualEffort || clearEffort) this.hasTurnEffort = !!actualEffort;
      this.markStarted(nativeTurnId, input.clientInputId,threadId,true);
      this.pendingInputId = '';
      if(this.managedSelectionFailure)throw new DriverError('PROTOCOL',this.managedSelectionFailure);
      if(this.writerApprovalInvalid)throw new DriverError('PROTOCOL',writerApprovalFailure);
      // The native notification handler may have updated the active turn
      // while the RPC was pending.
      if(executor&&(this.activeTurn as ActiveCodexTurn|null)?.nativeTurnId===nativeTurnId){
        if(this.writerExecutor!==executor||(this.activeTurn as unknown as ActiveCodexTurn).interrupted)
          throw new DriverError('PROTOCOL','原作者回合已发行，但执行器权限已撤销');
        this.writer?.policy.assertConfigFile();
        executor.lease.assertCurrent();
        executor.lease.activate({threadId,turnId:nativeTurnId});
      }
      return { nativeTurnId };
    }catch(error){
      if(!executor)throw error;
      this.pendingInputId='';
      this.releaseWriterExecutor(executor);
      if(this.activeTurn&&!(this.activeTurn as ActiveCodexTurn).interrupted)void this.sendInterrupt((this.activeTurn as ActiveCodexTurn).nativeTurnId);
      if(error instanceof DriverError&&error.code==='REJECTED'&&!nativeAccepted&&!this.activeTurn)throw error;
      throw new DriverError('PROTOCOL',this.writerApprovalInvalid?writerApprovalFailure:'原作者回合已发送，独立执行器状态待核实');
    }
  }

  async setTurnTier(current: TurnInput['tier'], next: TurnInput['tier']) {
    if(this.subscription||this.writer)return false;
    const turn = this.activeTurn;
    if (!turn || turn.interrupted || !this.rpc || !this.threadId || this.readOnly || current === 'full' || next === 'full') return false;
    const result = await this.rpc.call<{ status: string }>('turn/settings/update', {
      threadId: this.threadId,
      turnId: turn.nativeTurnId,
      approvalsReviewer: CODEX_TIERS[next].approvalsReviewer,
    });
    return result?.status === 'applied';
  }

  private markStarted(nativeTurnId: string, clientInputId: string,confirmedThread?:string,acknowledged=false) {
    if (this.startedTurns.has(nativeTurnId)) {
      if(acknowledged&&this.activeTurn?.nativeTurnId===nativeTurnId&&this.activeTurn.clientInputId===clientInputId)
        this.activeTurn.requestAcknowledged=true;
      return;
    }
    this.startedTurns.add(nativeTurnId);
    this.activeTurn = { nativeTurnId, clientInputId, requestAcknowledged:acknowledged,interrupted: false, finalizedMessages: new Set() };
    const stopPending = this.stopPending;
    this.stopPending = false;
    if(!this.manualCompactionTurns.has(nativeTurnId))this.emitter.emit({ type: 'turn.started', nativeTurnId, clientInputId,
      ...(this.observedUsageProtocol&&confirmedThread&&confirmedThread===this.threadId&&clientInputId?
        {codexUsageStart:{nativeThreadId:confirmedThread,clientInputId}}:{}) });
    // 发送即停止：原生开始信号到达后立即中断（技术方案 §3）。
    if (stopPending) void this.sendInterrupt(nativeTurnId);
  }

  private invalidateManagedSelection(reason:string){
    if(this.managedSelectionFailure)return;
    this.managedSelectionFailure=reason;
    this.preparedTurn=undefined;
    this.stopPending=true;
    this.releaseWriterExecutor();
    if(this.activeTurn)void this.sendInterrupt(this.activeTurn.nativeTurnId);
    this.emitter.emit({type:'unusable',reason});
  }

  private onNotification(method: string, params: unknown) {
    if(this.subscription&&method.startsWith('account/')){
      // An account notification is invalidation, not another credential or
      // stable proof. Never forward its raw identity fields into history.
      if(codexAccountIdentityChanged(method)){
        this.subscriptionRevision++;
        if(this.subscriptionConfirmed&&!this.subscriptionInvalid){
          this.subscriptionInvalid=true;
          this.invalidateManagedSelection('实际原订阅账号状态已变化，须重新核证');
        }
      }
      return;
    }
    const p = (params ?? {}) as Record<string, any>;
    if(method==='model/rerouted'&&this.boundManagedModel&&this.threadId&&
      (typeof p.threadId!=='string'||!p.threadId||p.threadId===this.threadId)){
      this.invalidateManagedSelection('原受管 Codex 模型已重新路由，当前结果待核');
      return;
    }
    if(method==='mcpServer/startupStatus/updated'&&this.managedMcpExpectation&&this.threadId&&
      (p.threadId===this.threadId||p.threadId==null&&p.name===this.managedMcpExpectation.serverName)){
      // A ready notification alone is not catalogue proof. Only the exact
      // local initial starting state can trigger a fresh, bounded open-time
      // observation; a later restart/failure/foreign/unknown state is hard
      // invalidation even if an older connected page returns afterwards.
      const expectedLocal=p.name===this.managedMcpExpectation.serverName&&p.environmentId==null&&p.error==null&&p.failureReason==null;
      if(!expectedLocal||p.status!=='ready'){
        this.managedMcpObservationRevision++;
        if(!(expectedLocal&&p.status==='starting'&&!this.managedMcpCatalog))this.managedMcpHardRevision++;
      }
    }
    if (p.item?.type === 'collabAgentToolCall' && (!p.threadId || p.threadId === this.threadId) && p.item.senderThreadId === this.threadId) for (const id of p.item.receiverThreadIds ?? []) if (typeof id === 'string' && id.length <= 128) {
      this.childThreads.add(id); const state = p.item.agentsStates?.[id]?.status;
      if (['pendingInit','running'].includes(state) && !this.finishedChildren.has(id)) this.emitter.emit({ type: 'node.state', nodeId: id, state: 'running' });
      if (['completed','errored','interrupted','shutdown','notFound'].includes(state)) { this.finishedChildren.add(id); this.emitter.emit({ type: 'node.state', nodeId: id, state: state === 'completed' ? 'completed' : state === 'errored' || state === 'notFound' ? 'failed' : 'interrupted' }); }
    }
    if (!p.threadId && p.goal?.threadId) p.threadId = p.goal.threadId;
    if (p.threadId && this.threadId && p.threadId !== this.threadId) {
      if (this.childThreads.has(p.threadId)) {
        if (method === 'turn/started' && p.turn?.id && !this.completedChildTurns.has(p.turn.id)) { this.childTurns.set(p.threadId, p.turn.id); this.finishedChildren.delete(p.threadId); this.emitter.emit({ type: 'node.state', nodeId: p.threadId, nativeRunId: p.turn.id, state: 'running' }); }
        if (method === 'turn/completed' && p.turn?.id) { this.completedChildTurns.add(p.turn.id); if (!this.childTurns.has(p.threadId) || this.childTurns.get(p.threadId) === p.turn.id) { this.finishedChildren.add(p.threadId); this.emitter.emit({ type: 'node.state', nodeId: p.threadId, nativeRunId: p.turn.id, state: p.turn.status === 'completed' ? 'completed' : p.turn.status === 'interrupted' ? 'interrupted' : 'failed' }); } }
        if (!method.endsWith('/delta')) this.emitter.emit({ type: 'node.message', nodeId: p.threadId, key: `${method}:${p.item?.id ?? p.turn?.id ?? p.itemId ?? JSON.stringify(p).slice(0, 100)}`, payload: { method, ...p } });
      }
      else this.emitter.emit({ type: 'diagnostic', message: `忽略未归属主任务的原生线程事件：${method}` });
      return;
    }
    // The observed 0.173.0 native item represents one compaction lifecycle.
    // Emit the synchronous managed boundary before general timeline consumers;
    // the host still requires an independently verified actual capability.
    if(this.observesManagedCompaction&&(method==='item/started'||method==='item/completed')&&p.item?.type==='contextCompaction'){
      const turn=this.activeTurn;
      if(turn?.clientInputId&&this.threadId){
        if(p.threadId===this.threadId&&p.turnId===turn.nativeTurnId&&typeof p.item.id==='string'&&p.item.id.length>0&&p.item.id.length<=512){
          const phase=method==='item/started'?'started':'completed';
          const id=createHash('sha256').update(JSON.stringify([this.threadId,turn.nativeTurnId,p.item.id])).digest('hex');
          this.emitter.emit({type:'managed-context-discontinuity',nativeSessionId:this.threadId,nativeTurnId:turn.nativeTurnId,
            nativeEventKey:`codex-compact:${id}:${phase}`,trigger:'unknown',phase,nativeCompactionId:p.item.id});
        }else if((p.threadId==null||p.threadId===this.threadId)&&(p.turnId==null||p.turnId===turn.nativeTurnId)){
          this.emitter.emit({type:'unusable',reason:'实际受管原生压缩通知缺少准确线程、回合或 item 身份'});
        }
      }
    }
    if(this.writer&&method==='turn/completed'&&p.threadId===this.threadId&&typeof p.turn?.id==='string'&&
      (this.activeTurn?.nativeTurnId===p.turn.id||!this.activeTurn&&this.pendingInputId&&!this.startedTurns.has(p.turn.id)))
      this.releaseWriterExecutor();
    this.emitter.emit({ type: 'native', name: method, payload: params });
    const id=method==='turn/started'||method==='turn/completed'?p.turn?.id:p.turnId;
    if(p.threadId===this.threadId&&typeof id==='string'&&this.manualCompactionTurns.has(id)){
      // Keep interruption bound to the native operation without admitting a
      // business turn or projecting the compaction as its business output.
      if(method==='turn/started'){
        this.markStarted(id,'',this.threadId);
        return;
      }
      if(method.startsWith('item/'))return;
      if(method==='turn/completed'){
        if(this.activeTurn?.nativeTurnId===id)this.activeTurn=null;
        return;
      }
    }
    switch (method) {
      case 'turn/started': {
        const id = p.turn?.id;
        // 只有宿主正在发起的 turn/start 才认领；原生自行开始的回合（目标续跑）clientInputId 为空。
        if (typeof id === 'string' && !this.startedTurns.has(id)) { this.markStarted(id, this.pendingInputId,p.threadId===this.threadId?this.threadId:undefined); this.pendingInputId = ''; }
        break;
      }
      case 'item/agentMessage/delta': {
        if(this.writerApprovalInvalid)break;
        const turn = this.activeTurn;
        // A delayed preview must not reopen a finished item or appear in a later turn.
        if (turn && p.turnId === turn.nativeTurnId && typeof p.itemId === 'string' && typeof p.delta === 'string'
          && !turn.finalizedMessages.has(p.itemId)) {
          this.emitter.emit({ type: 'message.delta', nativeItemId: p.itemId, text: p.delta, nativeTurnId: turn.nativeTurnId });
        }
        break;
      }
      case 'item/completed': {
        if(this.writerApprovalInvalid)break;
        const item = p.item;
        if (!item || typeof item.id !== 'string') break;
        const turn = this.activeTurn;
        if (turn && p.turnId === turn.nativeTurnId && item.type === 'agentMessage') turn.finalizedMessages.add(item.id);
        this.emitter.emit({ type: 'item.completed', nativeItemId: item.id, itemType: String(item.type ?? 'unknown'), payload: item,
          ...((item.type === 'agentMessage' || item.type === 'commandExecution') && typeof p.turnId === 'string' ? { nativeTurnId: p.turnId } : {}),
          ...(item.type === 'commandExecution' && typeof p.threadId === 'string' ? { nativeThreadId: p.threadId } : {}) });
        break;
      }
      case 'serverRequest/resolved': {
        const key = p.requestId !== undefined ? String(p.requestId) : null;
        if (key && this.openRequests.delete(key)) this.emitter.emit({ type: 'request.resolved', requestKey: key });
        break;
      }
      case 'thread/goal/updated': {
        const g = p.goal; if (!g) break;
        const st = g.status === 'active' || g.status === 'paused' || g.status === 'complete' ? g.status : 'limited';
        this.emitter.emit({ type: 'goal', objective: typeof g.objective === 'string' ? g.objective : null, status: st, timeUsedSeconds: Number(g.timeUsedSeconds ?? 0), ...(Number.isFinite(g.createdAt) ? { nativeCreatedAt: g.createdAt } : {}), ...(Number.isFinite(g.updatedAt) ? { nativeUpdatedAt: g.updatedAt } : {}) });
        break;
      }
      case 'thread/goal/cleared':
        this.emitter.emit({ type: 'goal', objective: null, status: 'cleared' });
        break;
      case 'turn/completed': {
        const id = p.turn?.id; const status = p.turn?.status;
        if (typeof id !== 'string') break;
        const active=this.activeTurn;
        if(this.writerApprovalInvalid&&active?.nativeTurnId!==id)break;
        const mapped = this.managedSelectionFailure ? 'unknown' : status === 'interrupted' ? 'interrupted' : status === 'completed'&&!this.writerApprovalInvalid ? 'completed' : 'failed';
        const codexUsageTerminal=this.observedUsageProtocol&&mapped==='completed'&&p.threadId===this.threadId&&this.threadId&&
          active?.nativeTurnId===id&&active.clientInputId&&active.requestAcknowledged&&!active.interrupted?
          {nativeThreadId:this.threadId,clientInputId:active.clientInputId}:undefined;
        if (this.activeTurn?.nativeTurnId === id) this.activeTurn = null;
        this.emitter.emit({ type: 'turn.completed', nativeTurnId: id, status: mapped, ...(mapped === 'unknown' ? {error:this.managedSelectionFailure} : mapped === 'failed' ? { error: this.writerApprovalInvalid?writerApprovalFailure:
          p.turn?.error ? JSON.stringify(p.turn.error).slice(0, 2000) : String(status) } : {}),
          ...(codexUsageTerminal?{codexUsageTerminal}:{}) });
        break;
      }
    }
  }

  private onRequest(id: string | number, method: string, params: unknown) {
    if(this.manualCompactionRequestPending){
      this.rpc?.replyError(id,-32001,'原生手动压缩不接受其他操作或输入请求');
      this.invalidateManagedSelection('原生手动压缩发出了未经核准的操作或输入请求');
      return;
    }
    if(this.writer){
      const kind=Object.hasOwn(REQUEST_KIND,method)?REQUEST_KIND[method]:undefined;
      const lostPolicy=!this.writerApprovalInvalid&&(kind==='command_approval'||kind==='file_approval'||kind==='permission_approval');
      if(lostPolicy){
        // The dedicated writer was opened with approvalPolicy never. Any
        // approval callback means we can no longer trust this carrier.
        this.writerApprovalInvalid=true;
        this.managedMcpObservationRevision++;
        this.managedMcpHardRevision++;
        this.preparedTurn=undefined;
        this.stopPending=true;
        this.releaseWriterExecutor();
      }
      this.rpc?.replyError(id,-32001,'受管作者不得变更权限或请求原宿主代办原生操作');
      if(lostPolicy){
        if(this.activeTurn)void this.sendInterrupt(this.activeTurn.nativeTurnId);
        this.emitter.emit({type:'unusable',reason:writerApprovalFailure});
      }
      return;
    }
    if(this.subscription&&method.startsWith('account/')){
      this.rpc?.replyError(id,-32601,'受管订阅会话不处理账号或凭据变更');return;
    }
    const source = params as { threadId?: string } | null;
    if (source?.threadId && this.threadId && source.threadId !== this.threadId && !this.childThreads.has(source.threadId)) { this.rpc?.replyError(id, -32602, '请求不属于当前任务或已登记原生子线程'); return; }
    this.emitter.emit({ type: 'native', name: method, payload: { id, params } });
    const kind = Object.hasOwn(REQUEST_KIND, method) ? REQUEST_KIND[method] : undefined;
    if (this.readOnly && kind && ['command_approval', 'file_approval', 'permission_approval'].includes(kind)) { this.rpc?.replyError(id, -32001, 'Read-only role: write/escalation denied; request wy_request_write and end this turn to enter the write queue.'); return; }
    if (REFUSED.has(method)) { this.rpc?.replyError(id, -32601, 'WillYou 不处理该请求'); return; }
    // 未知的必需请求：明确拒绝并标协议不兼容，不套通用批准（复核 NR09，技术方案 §4）。
    if (!kind) { this.rpc?.replyError(id, -32601, 'WillYou 不支持该请求'); this.emitter.emit({ type: 'native', name: 'request/unsupported', payload: { method } }); return; }
    const key = String(id);
    this.openRequests.set(key, kind);
    this.emitter.emit({ type: 'request', requestKey: key, kind, payload: { method, params }, nodeId: source?.threadId !== this.threadId ? source?.threadId : undefined });
  }

  async respond(requestKey: string, result: unknown) {
    if (!this.rpc) throw new DriverError('STATE', '会话尚未打开');
    const kind = this.openRequests.get(requestKey);
    if (!kind) throw new DriverError('STATE', '请求已结束或不存在');
    if (kind === 'elicitation') requireElicitationCancellation(result);
    const id = /^\d+$/.test(requestKey) ? Number(requestKey) : requestKey;
    this.rpc.reply(id, kind === 'elicitation' ? { action: 'cancel', content: null, _meta: null } : result);
    // 宿主自己的回应不再发 request.resolved：该事件只表示原生侧自行结束（超时、回合结束等）。
    this.openRequests.delete(requestKey);
  }

  async steer(input: TurnInput) {
    if(this.subscription||this.writer||this.hostOnlyReader)throw new DriverError('REJECTED','受管会话不能绕过原宿主回合准入');
    if (!this.rpc || !this.threadId) throw new DriverError('STATE', '会话尚未打开');
    const t = this.activeTurn;
    if (!t) throw new DriverError('STATE', '当前没有进行中的回合');
    // expectedTurnId 不匹配当前回合时原生拒绝：不自动改成新回合发送（技术方案 §5）。
    const receipt = await this.rpc.call<{ turnId?: unknown } | null>('turn/steer', { threadId: this.threadId, expectedTurnId: t.nativeTurnId, clientUserMessageId: input.clientInputId, input: [{ type: 'text', text: input.text, text_elements: [] }, ...(input.images ?? []).map(i => ({ type: 'localImage', path: i.path }))] });
    if (receipt?.turnId !== t.nativeTurnId) throw new DriverError('PROTOCOL', '原生插话回执无法关联到当前回合');
    this.emitter.emit({ type: 'steer.accepted', clientInputId: input.clientInputId, nativeTurnId: t.nativeTurnId });
  }

  private assertManagedNativeCurrent(){
    if(this.managedSelectionFailure)throw new DriverError('REJECTED',this.managedSelectionFailure);
    if(this.manualCompactionUnconfirmed)throw new DriverError('STATE','原手动压缩结果不可核，请重新建立原会话');
  }

  private async completeManagedManualCompaction(peer:JsonlRpcPeer,threadId:string):Promise<ManagedManualCompactionReceipt>{
    let turnId:string|undefined,itemId:string|undefined,itemCompleted=false;
    let finish!:(status:'completed'|'interrupted'|'failed'|'unknown')=>void;
    const terminal=new Promise<'completed'|'interrupted'|'failed'|'unknown'>(resolve=>{finish=resolve;});
    const stopObserving=this.on(event=>{
      if(event.type==='exit'||event.type==='unusable'){finish('unknown');return;}
      if(event.type!=='native')return;
      const native=event.payload as {threadId?:unknown;turnId?:unknown;turn?:{id?:unknown;status?:unknown};item?:{type?:unknown;id?:unknown}}|undefined;
      if(native?.threadId!==threadId)return;
      if(event.name==='turn/started'){
        const candidate=native.turn?.id;
        if(typeof candidate!=='string'||!candidate||candidate.length>512){finish('unknown');return;}
        if(this.startedTurns.has(candidate))return;
        if(turnId&&turnId!==candidate){finish('unknown');return;}
        turnId=candidate;
        this.manualCompactionTurns.add(candidate);
      }
      if(!turnId)return;
      if((event.name==='item/started'||event.name==='item/completed')&&native.turnId===turnId&&native.item?.type==='contextCompaction'){
        const candidate=native.item.id;
        if(typeof candidate!=='string'||!candidate||candidate.length>512||itemId&&itemId!==candidate){finish('unknown');return;}
        if(event.name==='item/started')itemId=candidate;
        else if(itemId===candidate)itemCompleted=true;
      }
      if(event.name==='turn/completed'&&native.turn?.id===turnId){
        const status=native.turn.status;
        if(status==='interrupted'||status==='failed')finish(status);
        else finish(status==='completed'&&itemCompleted?'completed':'unknown');
      }
    });
    let receiptGrace:ReturnType<typeof setTimeout>|undefined;
    const timeout=setTimeout(()=>{
      if(!turnId){finish('unknown');return;}
      // The exact native turn can finish at the operation deadline while its
      // completion notifications are still crossing the local transport.
      receiptGrace=setTimeout(()=>finish('unknown'),codexManualCompactionReceiptGraceMs);
      receiptGrace.unref();
    },codexManualCompactionTimeoutMs);
    timeout.unref();
    let status:'completed'|'interrupted'|'failed'|'unknown';
    this.manualCompactionRequestPending=true;
    try{
      const result=await Promise.all([terminal,peer.call('thread/compact/start',{threadId})]);
      status=result[0];
    }catch(error){
      if(error instanceof DriverError&&error.nativeCode!==undefined&&!turnId)throw error;
      status='unknown';
    }finally{this.manualCompactionRequestPending=false;clearTimeout(timeout);clearTimeout(receiptGrace);stopObserving();}
    if(this.managedSelectionFailure)throw new DriverError('PROTOCOL',this.managedSelectionFailure);
    if(status==='unknown'||!turnId||status==='completed'&&!itemId){
      this.manualCompactionUnconfirmed=true;
      const reason='原手动压缩未取得可核对的原生终态';
      this.emitter.emit({type:'unusable',reason});
      throw new DriverError('PROTOCOL','原手动压缩结果不可核');
    }
    if(status==='completed'&&itemId)return {outcome:status,nativeThreadId:threadId,nativeTurnId:turnId,nativeCompactionId:itemId};
    if(status==='failed'||status==='interrupted')return {outcome:status,nativeThreadId:threadId,nativeTurnId:turnId};
    throw new DriverError('PROTOCOL','原手动压缩结果不可核');
  }

  async compactManagedContext(beforeIssue:()=>void){
    if(!this.rpc||!this.threadId)throw new DriverError('STATE','会话尚未打开');
    if(!this.subscription&&!this.writer&&!this.observesManagedCompaction)
      throw new DriverError('REJECTED','当前会话没有已核原生管理模式');
    this.assertManagedNativeCurrent();
    this.assertWriterApprovalCurrent();
    if(this.activeTurn||this.pendingInputId||this.preparingTurn||this.preparedTurn||this.managedMcpChecking)
      throw new DriverError('STATE','原受管会话尚未空闲');
    this.stopPending=false;
    this.preparingTurn=true;
    const thread=this.threadId;
    try{
      const observation=this.managedMcpObservationRevision;
      if(this.writer)await this.verifyWriterConfig();
      const revision=this.subscription?await this.verifySubscriptionAccount():undefined;
      if(this.writer&&observation!==this.managedMcpObservationRevision)
        throw new DriverError('REJECTED','Codex 作者核验期间专用工具目录已变化');
      await this.verifyMcpForNewTurn(false);
      if(this.subscription)this.assertSubscriptionCurrent(revision);
      this.writer?.policy.assertConfigFile();
      if(this.writer||this.hostOnlyReader){
        await this.clearExecutionEnvironments();
        await this.verifyHostOnlyEnvironments(thread);
      }
      this.assertManagedNativeCurrent();
      this.assertWriterApprovalCurrent();
      if(this.subscription)this.assertSubscriptionCurrent(revision);
      if(this.stopPending||this.exited||this.activeTurn||this.pendingInputId||this.threadId!==thread)
        throw new DriverError('STATE','原手动压缩已停止或会话变化');
      beforeIssue();
      const receipt=await this.completeManagedManualCompaction(this.rpc,thread);
      this.assertManagedNativeCurrent();
      if(this.subscription)this.assertSubscriptionCurrent(revision);
      this.assertWriterApprovalCurrent();
      if(receipt.outcome==='completed'){
        const {nativeThreadId,nativeTurnId,nativeCompactionId}=receipt;
        this.emitter.emit({type:'native',name:'host/codex-managed-manual-compaction',payload:{
          schema:1,nativeThreadId,nativeTurnId,nativeCompactionId,
        }});
      }
      return receipt;
    }finally{this.preparingTurn=false;}
  }

  async command(name: 'compact' | 'review') {
    if (!this.rpc || !this.threadId) throw new DriverError('STATE', '会话尚未打开');
    if(this.subscription||this.writer||this.observesManagedCompaction){
      if(name!=='compact')throw new DriverError('REJECTED','受管会话不发行普通原生审核');
      const receipt=await this.compactManagedContext(()=>{});
      if(receipt.outcome!=='completed')throw new DriverError('STATE','原手动压缩已结束，未成功完成');
      return;
    }
    if (name === 'compact') await this.rpc.call('thread/compact/start', { threadId: this.threadId });
    else await this.rpc.call('review/start', { threadId: this.threadId, target: { type: 'uncommittedChanges' } });
  }

  async configureFutureModel(model: string, effort?: string) {
    if(this.subscription||this.writer||this.hostOnlyReader)throw new DriverError('REJECTED','受管目标只能由原宿主冻结选择');
    if (!this.rpc || !this.threadId) throw new DriverError('STATE', '会话尚未打开');
    try {
      await this.rpc.call('thread/settings/update', { threadId: this.threadId, model,
        ...(effort ? { effort } : { collaborationMode: { mode: 'default', settings: { model, reasoning_effort: null, developer_instructions: null } } }) });
      this.hasTurnEffort = !!effort;
    } catch (error) {
      if (error instanceof DriverError && error.nativeCode === -32601) throw new DriverError('UNSUPPORTED', '此版本不支持更新目标后续模型配置；请先发送普通回合应用新配置。');
      throw error;
    }
  }
  async goal(op: { kind: 'set'; objective: string } | { kind: 'pause' } | { kind: 'resume' } | { kind: 'clear' }) {
    if(this.subscription||this.writer||this.hostOnlyReader)throw new DriverError('REJECTED','受管会话不自行配置原生目标续跑');
    if (!this.rpc || !this.threadId) throw new DriverError('STATE', '会话尚未打开');
    if (op.kind === 'clear') { await this.rpc.call('thread/goal/clear', { threadId: this.threadId, origin: 'user' }); return; }
    const params = op.kind === 'set' ? { objective: op.objective, status: 'active' } : { status: op.kind === 'pause' ? 'paused' : 'active' };
    await this.rpc.call('thread/goal/set', { threadId: this.threadId, origin: 'user', ...params });
  }
  async goalState() {
    if (!this.rpc || !this.threadId) throw new DriverError('STATE', '会话尚未打开');
    const r = await this.rpc.call<{ goal: { objective: string; status: string; createdAt: number; updatedAt: number } | null }>('thread/goal/get', { threadId: this.threadId });
    return r.goal;
  }
  async nativeChildHistory(nodeId: string) {
    if (!this.rpc || !this.childThreads.has(nodeId)) throw new DriverError('REJECTED', '线程不是本运行创建的原生子 Agent');
    const value = await this.rpc.call<{ thread: { turns?: { id: string; items?: { id: string }[] }[] } }>('thread/read', { threadId: nodeId, includeTurns: true }, 5000);
    return (value.thread.turns ?? []).flatMap(t => (t.items ?? []).map(item => ({ key: `${t.id}:${item.id}`, payload: item })));
  }

  private sendInterrupt(nativeTurnId: string) {
    const turn = this.activeTurn;
    if (turn?.nativeTurnId !== nativeTurnId || !this.rpc) return;
    if (turn.interrupt) return turn.interrupt;
    this.releaseWriterExecutor();
    turn.interrupted = true;
    // 原生开始和宿主派发完成可能同时处理同一次停止，直到回合结束都共用原请求。
    turn.interrupt = this.rpc.call<void>('turn/interrupt', { threadId: this.threadId, turnId: nativeTurnId }, 15_000)
      .catch(error => {
        turn.interrupt = undefined;
        this.emitter.emit({ type: 'diagnostic', message: `中断失败：${(error as Error).message}` });
      });
    return turn.interrupt;
  }

  async interrupt() {
    if (this.activeTurn) return this.sendInterrupt(this.activeTurn.nativeTurnId);
    this.stopPending = true;
    this.releaseWriterExecutor();
  }

  /** 关闭以真实退出为准（复核 CR04）：结束输入后等待；超时依次 SIGTERM、SIGKILL，仍未退出则返回而不冒充已退出（不发 exit）。 */
  async close() {
    if(this.subscription)this.subscriptionInvalid=true;
    if(this.writer)this.stopPending=true;
    this.preparedTurn=undefined;
    this.releaseWriterExecutor();
    try { await this.closeNativeServer(); }
    finally { await Promise.all(this.writerDrains); }
  }

  private async closeNativeServer() {
    const child = this.child;
    if (!child || this.exited) return;
    child.stdin?.end();
    const waitExit = (ms: number) => new Promise<boolean>(resolve => {
      if (this.exited) return resolve(true);
      const t = setTimeout(() => { child.off('exit', on); resolve(this.exited); }, ms);
      const on = () => { clearTimeout(t); resolve(true); };
      child.once('exit', on);
    });
    if (await waitExit(this.closeGraceMs)) return;
    child.kill('SIGTERM');
    if (await waitExit(this.closeGraceMs)) return;
    child.kill('SIGKILL');
    await waitExit(this.closeGraceMs);
  }
}

export const codexAppServerDriver: AgentDriver = { id: 'codex-app-server', command: 'codex', create: () => new CodexAppServerInstance() };
