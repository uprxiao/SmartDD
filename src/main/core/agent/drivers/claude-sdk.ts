import { currentContextEntry, describeManagedTransport, managedContextSpecSchema } from '../managed-context';
// Claude 程序化驱动：锁定的 Claude Agent SDK＋本机 claude（pathToClaudeCodeExecutable），不使用 SDK 自带程序。
// 流式输入模式：一个 query 承载同一会话的多轮；canUseTool 挂起为宿主请求，所有档位下计划批准都交用户（V18）。
import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { AccountInfo, McpServerStatus, OnElicitation } from '@anthropic-ai/claude-agent-sdk';
import { claudeEffortSchema } from '@shared/ai-agents';
import { CLAUDE_LOGIN_MODEL } from '@shared/agent-model-choice';
import {isHostBusinessCli} from '../host-cli-command';
import { claudeBackgroundLaunch } from '../claude-background';
import { CLAUDE_TIERS } from '../permissions';
import { DriverError, Emitter, requireElicitationCancellation, type AgentDriver, type DriverEvent, type DriverInstance, type DriverOpenOptions, type DriverRequestKind, type TurnInput, type DriverModel } from '../driver';
import type { Tier } from '../permissions';
import { ClaudeTaskOutputs } from './claude-task-output';
import {startManagedClaudeRelay} from './claude-managed-relay';
import {ClaudeClientEstimateObserver} from '../claude-client-estimate';

// 只依赖 SDK 的最小形状，便于测试注入替身；生产由 loadSdk 动态加载锁定版本。
export interface SdkQuery extends AsyncIterable<any> {
  interrupt(): Promise<unknown>;
  stopTask?(taskId: string): Promise<void>;
  setPermissionMode(mode: string): Promise<void>;
  setModel?(model?: string): Promise<void>;
  supportedModels?(): Promise<{ value: string; resolvedModel?: string; displayName: string; supportsEffort?: boolean; supportedEffortLevels?: string[] }[]>;
  accountInfo?(): Promise<AccountInfo>;
  getContextUsage?(opts: { detail: 'summary' }): Promise<{ totalTokens: number; rawMaxTokens: number; model: string }>;
  mcpServerStatus?(): Promise<McpServerStatus[]>;
  applyFlagSettings?(settings: { effortLevel: string | null }): Promise<void>;
  close?(): void;
}
export type SdkQueryFn = (params: { prompt: AsyncIterable<any>; options: Record<string, unknown> }) => SdkQuery;
export const loadSdk = async (): Promise<SdkQueryFn> => (await import('@anthropic-ai/claude-agent-sdk')).query as unknown as SdkQueryFn;

type PermissionResult = { behavior: 'allow'; updatedInput?: Record<string, unknown> } | { behavior: 'deny'; message: string; interrupt?: boolean };
interface PendingRequest { resolve(r: PermissionResult): void; input: Record<string, unknown> }
type NodeEvent = Extract<DriverEvent, { type: 'node.state' }>;
type NativeTask = NonNullable<NodeEvent['nativeTask']>;
type ClaudeNodeState = { nodeId: string; runId?: string; state: NodeEvent['state']; task?: NativeTask };

/** 可推送的异步队列，作为 SDK 的流式输入。 */
class InputQueue<T> implements AsyncIterable<T> {
  private items: T[] = [];
  private waiters: ((r: IteratorResult<T>) => void)[] = [];
  private ended = false;
  push(item: T) { const w = this.waiters.shift(); if (w) w({ value: item, done: false }); else this.items.push(item); }
  end() { this.ended = true; for (const w of this.waiters.splice(0)) w({ value: undefined as never, done: true }); }
  [Symbol.asyncIterator](): AsyncIterator<T> {
    return { next: () => this.items.length ? Promise.resolve({ value: this.items.shift()!, done: false }) : this.ended ? Promise.resolve({ value: undefined as never, done: true }) : new Promise(r => this.waiters.push(r)) };
  }
}

async function readClaudeModels(query: SdkQuery, signal: AbortSignal, onAccount?: (account: AccountInfo) => void): Promise<DriverModel[]> {
  if (!query.supportedModels) return [];
  signal.throwIfAborted();
  let cancel!: () => void;
  const cancelled = new Promise<never>((_, reject) => {
    cancel = () => reject(signal.reason);
    signal.addEventListener('abort', cancel, { once: true });
  });
  try {
    // Both SDK calls use the same initialized process. Missing identity still permits a live directory.
    const accountInfo = onAccount && query.accountInfo ? query.accountInfo().catch(() => undefined) : undefined;
    const [rows, account] = await Promise.race([Promise.all([query.supportedModels(), accountInfo]), cancelled]);
    if (account && onAccount) onAccount(account);
    const models = new Map<string, DriverModel>();
    for (const row of rows) {
      if (typeof row?.value !== 'string' || !row.value || row.value.length > 256 || models.has(row.value)) continue;
      const resolvedId = typeof row.resolvedModel === 'string' && row.resolvedModel.length <= 256 ? row.resolvedModel || undefined : undefined;
      const isDefault = row.value === 'default';
      const label = typeof row.displayName === 'string' && row.displayName ? row.displayName : row.value;
      const name = row.value === CLAUDE_LOGIN_MODEL || (row.value === 'opus' && resolvedId === CLAUDE_LOGIN_MODEL)
        ? 'Claude Opus 5.5' : label;
      const efforts = row.supportsEffort && query.applyFlagSettings && Array.isArray(row.supportedEffortLevels)
        ? [...new Set(row.supportedEffortLevels.filter(level => claudeEffortSchema.safeParse(level).success))] : [];
      models.set(row.value, { id: row.value, resolvedId, name: name.slice(0, 160), efforts, ...(isDefault ? { isDefault: true } : {}) });
      if (models.size === 200) break;
    }
    return [...models.values()];
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}

/** Initialize a catalog-only SDK process without submitting a user turn or persisting a session. */
export async function previewClaudeModels(
  options: Pick<DriverOpenOptions, 'executable' | 'cwd' | 'env' | 'settingSources'> & { onAccount?: (account: AccountInfo) => void },
  signal: AbortSignal,
  sdk: () => Promise<SdkQueryFn> = loadSdk,
) {
  const queryFn = await sdk();
  signal.throwIfAborted();
  const input = new InputQueue<never>();
  const active = queryFn({ prompt: input, options: {
    pathToClaudeCodeExecutable: options.executable.path, cwd: options.cwd, env: options.env,
    settingSources: options.settingSources, persistSession: false, strictMcpConfig: true,
    tools: [], settings: { disableAllHooks: true, syncClaudeAiPlugins: false },
  } });
  const drain = (async () => { for await (const _ of active) { /* Initialization output has no user content. */ } })().catch(() => {});
  try {
    return await readClaudeModels(active, signal, options.onAccount);
  } finally {
    input.end();
    active.close?.();
    await drain;
  }
}

/** 有图片时用内容块（base64 图片）；只有文字时保持字符串。 */
const userContent = (input: TurnInput) => input.images?.length
  ? [{ type: 'text', text: input.text }, ...input.images.map(i => ({ type: 'image', source: { type: 'base64', media_type: i.mime, data: readFileSync(i.path).toString('base64') } }))]
  : input.text;

const requestKind = (tool: string): DriverRequestKind =>
  tool === 'ExitPlanMode' ? 'plan_approval' : tool === 'AskUserQuestion' ? 'user_input' : tool === 'Bash' ? 'command_approval' : /^(Edit|Write|MultiEdit|NotebookEdit)$/.test(tool) ? 'file_approval' : 'tool_approval';

export class ClaudeSdkInstance implements DriverInstance {
  private openOptions?:DriverOpenOptions;
  private managedBridgeNames:readonly string[]=[];
  private managedProtocolFault=false;
  private managedRelay?:Awaited<ReturnType<typeof startManagedClaudeRelay>>;
  private readonly nodeStates = new Map<string, ClaudeNodeState>();
  private readonly nativeCalls = new Map<string, NativeTask['kind']>();
  private readonly commandOutputs = new ClaudeTaskOutputs((nativeItemId, preview) => this.emitter.emit({ type: 'command.output', nativeItemId, preview }));
  readonly driverId = 'claude-sdk' as const;
  private readonly emitter = new Emitter();
  private query?: SdkQuery;
  private input?: InputQueue<any>;
  private child?: ChildProcess;
  private sessionId?: string;
  private confirmed = false;
  private tier: Tier = 'ask';
  private turnSerial = 0;
  private activeTurn: { nativeTurnId: string; clientInputId: string; nativePromptUuid?:string;started: boolean; interrupted: boolean; resolveStart?: (id: string) => void; rejectStart?: (e: Error) => void } | null = null;
  private clientEstimates?:ClaudeClientEstimateObserver;
  private model: string | undefined;
  private effort: string | undefined;
  private goalCommandTurn: string | null = null;
  private configuringTurn = false;
  private stopPending = false;
  private readonly pending = new Map<string, PendingRequest>();
  private readonly pendingElicitations = new Map<string, (native: boolean) => void>();
  private pump?: Promise<void>;
  private exited = false;
  private historyPending?: { id: string; resolve(): void; reject(error: Error): void };
  private historyBroken = false;

  constructor(private readonly sdk: () => Promise<SdkQueryFn> = loadSdk) {}

  on = this.emitter.on.bind(this.emitter);
  commandPreview(nativeItemId: string) { return this.commandOutputs.preview(nativeItemId); }

  async modelCatalog(): Promise<DriverModel[]> {
    return this.query ? readClaudeModels(this.query, AbortSignal.timeout(5000)) : [];
  }
  async contextUsage() {
    if (!this.query?.getContextUsage || this.activeTurn || this.historyPending) return undefined;
    // Summary uses native local estimates, not a separate model request.
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const usage = await Promise.race([this.query.getContextUsage({detail:'summary'}),
        new Promise<undefined>(resolve => { timer=setTimeout(()=>resolve(undefined), 2000); })]);
      if (usage && Number.isFinite(usage.totalTokens) && usage.totalTokens>=0
        && Number.isFinite(usage.rawMaxTokens) && usage.rawMaxTokens>0)
        return {usedTokens:usage.totalTokens,windowTokens:usage.rawMaxTokens,model:usage.model};
    } catch { /* Older/unsupported CLI: the host uses saved history estimates. */ }
    finally { if(timer) clearTimeout(timer); }
    return undefined;
  }
  async injectHistory(text: string) {
    if (!this.input || this.activeTurn || this.ended || this.exited) throw new DriverError('STATE', '历史交接需要空闲会话');
    if (this.historyPending || this.historyBroken) throw new DriverError('STATE', '历史追加尚未确认或已失效');
    this.clientEstimates?.invalidate();
    const id = randomUUID();
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => { this.historyPending = undefined; this.historyBroken = true; reject(new DriverError('TIMEOUT', '历史追加未收到原生确认，未发送新输入')); this.emitter.emit({ type: 'unusable', reason: '历史追加确认超时' }); }, 20_000);
      this.historyPending = { id, resolve: () => { clearTimeout(timer); this.historyPending = undefined; resolve(); }, reject: error => { clearTimeout(timer); this.historyPending = undefined; this.historyBroken = true; reject(error); } };
      this.input!.push({ type: 'user', message: { role: 'user', content: text }, parent_tool_use_id: null, uuid: id, isSynthetic: true, shouldQuery: false });
    });
  }

  async open(o: DriverOpenOptions) {
    const managedContext=o.managedContext&&managedContextSpecSchema.parse(o.managedContext);
    if(managedContext&&o.textOnly)throw new DriverError('REJECTED','受管角色不能进入提示词优化会话');
    // The current managed Claude transport is exclusively the host-owned MCP
    // bridge. Native tools, user/project settings and arbitrary MCP/CLI
    // projections are NOT an implementation of the managed admission gate.
    if(managedContext&&(o.tier!=='ask'||o.claudeMcp||o.projectContextMcp||o.browserMcp||
        o.plugins?.length||o.skillRoots?.length||o.hostBusinessCli||o.codexCliPermissions||
        Object.keys(o.claudeSettings??{}).length))
      throw new DriverError('REJECTED','受管 Claude 仅支持当前宿主专用桥，不允许完全权限、普通 CLI 或外部能力投射');
    const managedBridgeNames=managedContext?Object.keys(o.mcpServers??{}):[];
    if(managedBridgeNames.some(name=>!/^[A-Za-z0-9_-]{1,128}$/.test(name)||name.includes('__')))
      throw new DriverError('REJECTED','受管 Claude 宿主桥名称无法核验');
    if(managedContext&&o.requiredMcpServers&&
      (new Set(o.requiredMcpServers).size!==o.requiredMcpServers.length||
       o.requiredMcpServers.length!==managedBridgeNames.length||
       o.requiredMcpServers.some(name=>!managedBridgeNames.includes(name))))
      throw new DriverError('REJECTED','受管 Claude 原宿主桥列表与实际启动投射不符');
    if(o.managedMcpTools&&(!managedContext||!managedBridgeNames.length||new Set(o.managedMcpTools).size!==o.managedMcpTools.length||o.managedMcpTools.some(name=>!/^wy_[a-z0-9_]+$/.test(name))||![currentContextEntry,'wy_work_input'].every(name=>o.managedMcpTools!.includes(name))))
      throw new DriverError('REJECTED','受管 Claude 原精确宿主工具合同无效');
    this.managedBridgeNames=Object.freeze(managedBridgeNames);
    if(o.textOnly&&(o.tier!=='ask'||o.resumeNativeId))throw new DriverError('REJECTED','提示词优化必须使用全新的纯文本会话');
    this.openOptions=o;
    if (this.query) throw new DriverError('STATE', '实例已打开');
    const params = CLAUDE_TIERS[o.tier];
    if (!params) throw new DriverError('REJECTED', 'Claude 不支持该档位');
    this.tier = o.tier;
    this.model = o.model;
    const queryFn = await this.sdk();
    o.assertStarting?.();
    if(managedContext&&o.env.ANTHROPIC_BASE_URL){
      if(!o.model)throw new DriverError('REJECTED','受管 Claude API 启动缺少明确原模型');
      this.managedRelay=await startManagedClaudeRelay(o.env.ANTHROPIC_BASE_URL,o.env,
        {model:o.model,effort:o.managedEffort??null,instructions:managedContext.instructions,bridgeNames:this.managedBridgeNames,exactTools:o.managedMcpTools});
    }
    const localNoProxy=[o.env.NO_PROXY,o.env.no_proxy,'127.0.0.1','localhost'].filter(Boolean).join(',');
    const runtimeEnv=this.managedRelay?{...o.env,ANTHROPIC_BASE_URL:this.managedRelay.endpoint,NO_PROXY:localNoProxy,no_proxy:localNoProxy}:o.env;
    this.input = new InputQueue();
    const nativeId = o.resumeNativeId ?? randomUUID();
    this.sessionId = nativeId;
    this.clientEstimates=new ClaudeClientEstimateObserver(!o.resumeNativeId);
    const managed = o.claudeMcp;
    const browserMcp = o.browserMcp;
    const projectContext = o.projectContextMcp;
    const browserServer = browserMcp && o.mcpServers?.[browserMcp.serverName];
    const mcpServers = {
      ...managed?.servers, ...o.mcpServers,
      ...(browserMcp?.alwaysLoad && browserServer ? { [browserMcp.serverName]: { ...browserServer, alwaysLoad: true } } : {}),
      ...(projectContext ? { [projectContext.name]: { command: projectContext.command, args: projectContext.args, alwaysLoad: true } } : {}),
    };
    const allowedTools = [...(managed?.allowTools ?? []), ...Object.keys(o.mcpServers ?? {}).map(name => `mcp__${name}__*`)];
    if (projectContext) allowedTools.push(`mcp__${projectContext.name}__project_context`);
    const settings = { ...o.claudeSettings };
    if (managed?.askTools.length) {
      const permissions = (settings.permissions ?? {}) as { ask?: string[] };
      settings.permissions = { ...permissions, ask: [...(permissions.ask ?? []), ...managed.askTools] };
    }
    const options: Record<string, unknown> = {
      pathToClaudeCodeExecutable: o.executable.path,
      cwd: o.cwd,
      env: runtimeEnv,
      ...(o.model ? { model: o.model } : {}),
      ...(managedContext?{systemPrompt:{type:'preset',preset:'claude_code',append:managedContext.instructions,snapshot:true}}:{}),
      ...(Object.keys(settings).length ? { settings } : {}),
      permissionMode: o.textOnly?'default':params.permissionMode,
      // Keep the initial mode explicit. This only makes a later user-requested switch available.
      ...(!managedContext&&!o.readOnly&&!o.textOnly ? { allowDangerouslySkipPermissions: true } : {}),
      settingSources: [...(o.settingSources ?? ['user', 'project', 'local'])],
      ...(Object.keys(mcpServers).length ? { mcpServers } : {}),
      ...(allowedTools.length ? { allowedTools } : {}),
      ...(managed?.denyTools.length ? { disallowedTools: managed.denyTools } : {}),
      ...(o.plugins ? { plugins: o.plugins } : {}),
      ...(o.stopWhenWaiting ? { hooks: { Stop: [{ hooks: [async () => o.stopWhenWaiting?.() ? { continue: false } : {}] }] } } : {}),
      includeHookEvents: true,
      includePartialMessages: true,
      ...(o.resumeNativeId ? { resume: o.resumeNativeId } : { sessionId: nativeId }),
      canUseTool: (tool: string, input: Record<string, unknown>, ctx: { signal: AbortSignal; title?: string; decisionReason?: string; blockedPath?: string; agentID?: string }) => this.onPermission(tool, input, ctx),
      onElicitation: this.onElicitation,
      ...(managedContext?{
        // This is a restrictive native mode, not the ordinary 'ask' tier.
        // The host bridge rechecks the current Work and authorization for
        // each operation; no native local tool can grant permissions here.
        permissionMode:'dontAsk',tools:[],strictMcpConfig:true,settingSources:[],
        mcpServers:Object.fromEntries(Object.entries(o.mcpServers??{}).map(([name,server])=>[name,{...server,alwaysLoad:true}])),
        allowedTools:this.managedBridgeNames.map(name=>`mcp__${name}__*`),
        plugins:[],skills:[],persistSession:true,
        settings:{disableAllHooks:true,syncClaudeAiPlugins:false},
      }:{}),
      ...(o.textOnly?{tools:[],strictMcpConfig:true,settingSources:[],mcpServers:{},plugins:[],allowedTools:[],settings:{disableAllHooks:true,syncClaudeAiPlugins:false},persistSession:false}:{}),
      stderr: (data: string) => this.emitter.emit({ type: 'diagnostic', message: data.slice(0, 4000) }),
      spawnClaudeCodeProcess: (s: { command: string; args: string[]; cwd?: string; env: Record<string, string | undefined>; signal?: AbortSignal }) => {
        o.assertStarting?.();
        const child = spawn(s.command, s.args, { cwd: s.cwd, env: s.env as NodeJS.ProcessEnv, signal: s.signal, detached: process.platform !== 'win32', stdio: ['pipe', 'pipe', 'pipe'] });
        this.child = child;
        child.stderr?.on('data', (b: Buffer) => this.emitter.emit({ type: 'diagnostic', message: b.toString('utf8').slice(0, 4000) }));
        child.once('exit', (code, signal) => this.onExit(code, signal));
        if (child.pid) this.emitter.emit({ type: 'process', pid: child.pid });
        return child;
      },
    };
    this.query = queryFn({ prompt: this.input, options });
    this.pump = this.consume();
    if (browserMcp || projectContext || this.managedBridgeNames.length) await o.beforeInitialize?.();
    if(this.managedBridgeNames.length&&!await this.checkManagedBridge()){
      await this.close();
      throw new DriverError('REJECTED','受管 Claude 原宿主桥未连接、缺当前资料入口或发现其他桥；未发送原生输入');
    }
    const [browserMcpReady, projectContextMcpReady] = await Promise.all([
      browserMcp && this.checkMcpTools(browserMcp.serverName, browserMcp.toolNames),
      projectContext && this.checkMcpTools(projectContext.name, ['project_context']),
    ]);
    // 新会话的预分配 ID 与恢复的 ID 都等 system/init 确认后才算原生身份（技术方案 §2）。
    return { nativeId, confirmed: false, browserMcpReady, projectContextMcpReady,
      ...(managedContext?{managedContextTransport:describeManagedTransport(managedContext,'system-preset-append','sdk-options-issued')}: {}) };
  }

  private async checkMcpTools(serverName: string, toolNames: readonly string[]): Promise<boolean> {
    const query = this.query;
    if (!query?.mcpServerStatus || toolNames.length === 0) return false;
    const budget = 2_500;
    const deadline = performance.now() + budget;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const inspect = async () => {
      while (!this.exited && !this.ended && performance.now() < deadline) {
        const servers = await query.mcpServerStatus!();
        const status = Array.isArray(servers) ? servers.find(server => server.name === serverName) : undefined;
        if (status?.status === 'connected') {
          const tools = new Set(status.tools?.map(tool => tool.name));
          return toolNames.every(name => tools.has(name) || tools.has(`mcp__${serverName}__${name}`));
        }
        if (status?.status !== 'pending') return false;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      return false;
    };
    try {
      return await Promise.race([inspect(), new Promise<false>(resolve => { timer = setTimeout(() => resolve(false), budget); })]);
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  private async checkManagedBridge():Promise<boolean>{
    const query=this.query;
    if(!query?.mcpServerStatus)return false;
    const expected=this.managedBridgeNames;
    const deadline=performance.now()+7500;
    let timer:ReturnType<typeof setTimeout>|undefined;
    const inspect=async()=>{
      while(!this.exited&&!this.ended&&performance.now()<deadline){
        const rows=await query.mcpServerStatus!();
        if(!Array.isArray(rows)||new Set(rows.map(row=>row.name)).size!==rows.length||
          rows.some(row=>!expected.includes(row.name)))return false;
        if(rows.some(row=>row.status!=='connected'&&row.status!=='pending'))return false;
        if(rows.length===expected.length&&rows.every(row=>row.status==='connected')){
          return rows.every(row=>{
            const names=new Set(row.tools?.map(tool=>tool.name));
            const exact=this.openOptions?.managedMcpTools;
            const wanted=exact??[currentContextEntry,'wy_work_input'];
            return (!exact||names.size===exact.length)&&wanted.every(name=>names.has(name)||names.has(`mcp__${row.name}__${name}`));
          });
        }
        await new Promise(resolve=>setTimeout(resolve,100));
      }
      return false;
    };
    try{return await Promise.race([inspect(),new Promise<false>(resolve=>{timer=setTimeout(()=>resolve(false),7500);})]);}
    catch{return false;}
    finally{clearTimeout(timer);}
  }

  private onExit(code: number | null, signal: string | null) {
    if (this.exited) return;
    this.managedRelay?.close();
    this.managedRelay=undefined;
    this.commandOutputs.close();
    this.exited = true; this.historyPending?.reject(new DriverError('EXITED', '历史追加期间执行器退出'));
    for (const [key, p] of this.pending) { p.resolve({ behavior: 'deny', message: '执行器已退出' }); this.pending.delete(key); this.emitter.emit({ type: 'request.resolved', requestKey: key }); }
    for (const finish of this.pendingElicitations.values()) finish(true);
    this.failTurn('执行器退出', this.activeTurn?.interrupted ? 'interrupted' : 'failed');
    this.emitter.emit({ type: 'exit', code, signal });
  }

  private async consume() {
    try {
      for await (const m of this.query!) await this.onMessage(m);
    } catch (e) {
      this.historyPending?.reject(new DriverError('EXITED', '历史追加期间 SDK 流异常'));
      this.emitter.emit({ type: 'diagnostic', message: `SDK 流异常：${(e as Error).message}` });
      this.failTurn((e as Error).message.slice(0, 2000), this.activeTurn?.interrupted ? 'interrupted' : 'failed');
    }
    // 流结束后本实例不可再用（复核 CR07／NR04）：结束原生进程，退出事件让宿主把这次运行退役；下一次提交会恢复会话。
    this.ended = true;
    this.commandOutputs.close();
    if (!this.exited) this.emitter.emit({ type: 'unusable', reason: 'SDK 流已结束' });
  }

  private ended = false;
  /** 回合在开始信号前失败：拒绝等待中的 startTurn（输入已写入流、是否被消费不能证明，由调用方记为未知）；已开始则发终态。 */
  private failTurn(error: string, status: 'failed' | 'interrupted') {
    const t = this.activeTurn; if (!t) return;
    this.activeTurn = null;
    if (!t.started) { t.rejectStart?.(new DriverError('EXITED', `回合开始前失败：${error}`)); return; }
    this.emitter.emit({ type: 'turn.completed', nativeTurnId: t.nativeTurnId, status, ...(status === 'failed' ? { error } : {}) });
  }

  private markStarted() {
    const t = this.activeTurn;
    if (!t || t.started) return;
    t.started = true;
    this.emitter.emit({ type: 'turn.started', nativeTurnId: t.nativeTurnId, clientInputId: t.clientInputId });
    t.resolveStart?.(t.nativeTurnId);
    if (this.stopPending) { this.stopPending = false; void this.interrupt(); }
  }

  private publishNode(node: ClaudeNodeState, previousNodeId?: string) {
    this.emitter.emit({ type: 'node.state', nodeId: node.nodeId, nativeRunId: node.runId, state: node.state,
      ...(node.task ? { nativeTask: node.task } : {}),
      ...(previousNodeId && previousNodeId !== node.nodeId ? { replacesNodeId: previousNodeId } : {}) });
  }

  private followCommand(nodeId: string, taskId: string) {
    if (this.openOptions && this.sessionId) this.commandOutputs.start(nodeId, this.sessionId, taskId, this.openOptions.cwd, this.openOptions.env);
  }

  private async onNativeTask(m: any) {
    if (this.exited || typeof m.task_id !== 'string' || typeof m.session_id === 'string' && m.session_id !== this.sessionId) return;
    const old = this.nodeStates.get(m.task_id);
    const runId = typeof m.run_id === 'string' ? m.run_id : old?.runId;
    if (old?.runId && runId && runId < old.runId) return;
    const toolId = typeof m.tool_use_id === 'string' ? m.tool_use_id : undefined;
    const nodeId = old && old.nodeId !== m.task_id ? old.nodeId : toolId ?? m.task_id;
    const kind = old?.task?.kind ?? (m.task_type === 'local_bash' ? 'command'
      : ['local_agent', 'remote_agent', 'in_process_teammate', 'local_workflow'].includes(m.task_type) ? 'subagent' : this.nativeCalls.get(nodeId));
    if (m.subtype === 'task_updated') {
      const background = m.patch?.is_backgrounded;
      if (!old || old.state !== 'running' || !old.task || typeof background !== 'boolean' || background === old.task.background) return;
      old.task = { ...old.task, background };
      this.publishNode(old);
      return;
    }
    const running = m.subtype === 'task_started';
    if (old && old.state !== 'running' && (running || old.nodeId === nodeId) && (!runId || runId === old.runId)) return;
    if (!running && !['completed', 'failed', 'stopped'].includes(m.status)) return;
    const background = typeof m.is_backgrounded === 'boolean' ? m.is_backgrounded : old?.task?.background;
    const task: NativeTask | undefined = kind ? { kind, background } : undefined;
    const state = running ? 'running' : m.status === 'failed' ? 'failed' : m.status === 'stopped' ? 'interrupted' : 'completed';
    const node = { nodeId, runId, state, task } as const;
    this.nodeStates.set(m.task_id, node);
    if (task?.kind === 'command') {
      if (running && nodeId !== m.task_id && !m.parent_task_id && !m.parent_tool_use_id) {
        this.followCommand(nodeId, m.task_id);
      } else if (!running) {
        const preview = await this.commandOutputs.finish(nodeId);
        if (this.exited) return;
        if (preview) { task.output = preview.text; task.outputTruncated = preview.truncated; }
      }
    }
    if (task && typeof m.summary === 'string') task.summary = m.summary;
    this.publishNode(node, old?.nodeId);
    this.emitter.emit({ type: 'node.message', nodeId, key: String(m.uuid ?? `${m.subtype}:${runId ?? m.task_id}`), payload: m });
  }

  private onNativeToolResults(m: any) {
    const content = m.message?.content;
    if (!Array.isArray(content)) return;
    const results = content.filter(block => block?.type === 'tool_result');
    for (const block of results) {
      const nodeId = block.tool_use_id;
      if (typeof nodeId !== 'string') continue;
      const known = [...this.nodeStates].find(([, state]) => state.nodeId === nodeId);
      const kind = known?.[1].task?.kind ?? this.nativeCalls.get(nodeId);
      this.nativeCalls.delete(nodeId);
      if (!kind) continue;
      const output = typeof block.content === 'string' ? block.content
        : Array.isArray(block.content) ? block.content.map((entry: { text?: string }) => entry?.text ?? '').join('\n') : '';
      const launch = !block.is_error && claudeBackgroundLaunch(kind, results.length === 1 ? m.tool_use_result : undefined, output);
      if (launch) {
        const taskId = known?.[0] ?? launch.taskId;
        if (!taskId) continue;
        const old = this.nodeStates.get(taskId);
        if (old && old.nodeId !== taskId && old.nodeId !== nodeId) continue;
        if (old && old.nodeId === nodeId && old.task?.background === true) continue;
        const node: ClaudeNodeState = { nodeId, runId: old?.runId, state: old?.state ?? 'running', task: { ...old?.task, kind, background: true } };
        this.nodeStates.set(taskId, node);
        if (kind === 'command' && node.state === 'running' && !m.parent_tool_use_id) this.followCommand(nodeId, taskId);
        this.publishNode(node, old?.nodeId);
      } else if (known?.[1].state === 'running' && (known[1].task?.background !== true || block.is_error)) {
        const node = known[1];
        node.state = block.is_error ? 'failed' : 'completed';
        this.commandOutputs.stop(nodeId);
        this.publishNode(node);
      }
    }
  }

  private async onMessage(m: any) {
    if(this.managedProtocolFault)return;
    if(m?.type==='conversation_reset'||m?.type==='system'&&m.subtype==='conversation_reset')this.clientEstimates?.invalidate();
    if(this.openOptions?.managedContext&&m?.type==='system'&&m.subtype==='init'){
      if(m.session_id!==this.sessionId||!Array.isArray(m.tools)||
        m.tools.some((tool:unknown)=>typeof tool!=='string'||!this.managedBridgeNames.some(name=>tool.startsWith(`mcp__${name}__`)))||
        (this.openOptions.managedMcpTools&&(!this.managedBridgeNames.every(name=>this.openOptions!.managedMcpTools!.every(tool=>m.tools.includes(`mcp__${name}__${tool}`)))||m.tools.length!==this.managedBridgeNames.length*this.openOptions.managedMcpTools.length))||
        (m.permissionMode!==undefined&&m.permissionMode!=='dontAsk')){
        const reason='受管 Claude 原生会话身份、有效工具目录或受限权限模式未核证';
        this.managedProtocolFault=true;this.historyBroken=true;this.failTurn(reason,'failed');
        this.emitter.emit({type:'unusable',reason});this.input?.end();
        try{this.query?.close?.();}catch{/* preserve the original failure */}
        return;
      }
    }
    if (m?.type === 'tool_progress' && typeof m.session_id === 'string' && m.session_id !== this.sessionId) return;
    // Auto-compaction or a retry can be the first frame of a resumed turn.
    if (m?.type === 'system' && !m.parent_tool_use_id && !this.historyPending
      && (m.subtype === 'compact_boundary' || m.subtype === 'api_retry'
        || m.subtype === 'status' && (m.status === 'compacting' || m.compact_result)))
      this.markStarted();
    if(this.openOptions?.managedContext&&m?.type==='system'&&m.subtype==='compact_boundary'&&
      !m.parent_tool_use_id&&this.activeTurn&&m.session_id===this.sessionId&&typeof m.uuid==='string'&&m.uuid){
      this.emitter.emit({type:'managed-context-discontinuity',nativeSessionId:m.session_id,
        nativeTurnId:this.activeTurn.nativeTurnId,nativeEventKey:m.uuid,
        trigger:m.compact_metadata?.trigger==='manual'?'manual':m.compact_metadata?.trigger==='auto'?'automatic':'unknown'});
    }
    // A message_start can be the very first model event. Establish the active
    // turn before projecting its native block identity, not after that frame.
    if (m?.type === 'stream_event' && !m.parent_tool_use_id && this.activeTurn && !this.historyPending) this.markStarted();
    this.emitter.emit({ type: 'native', name: m?.type === 'system' ? `system/${m.subtype}` : String(m?.type ?? 'unknown'),
      payload: m, ...(this.activeTurn?.interrupted ? { turnInterrupted: true } : {}) });
    if (m?.type === 'tool_progress') return;
    if (m?.type === 'system' && ['task_started', 'task_updated', 'task_notification'].includes(m.subtype)) await this.onNativeTask(m);
    if (m?.type === 'user') this.onNativeToolResults(m);
    if (typeof m?.parent_tool_use_id === 'string' && m.parent_tool_use_id) {
      if (m.type !== 'stream_event') this.emitter.emit({ type: 'node.message', nodeId: m.parent_tool_use_id, key: String(m.uuid ?? `${m.type}:${JSON.stringify(m).slice(0, 80)}`), payload: m });
      if (m.type === 'assistant') this.emitter.emit({ type: 'item.completed', nativeItemId: String(m.uuid ?? randomUUID()), itemType: 'assistant', payload: { content: m.message?.content, model: m.message?.model, parentToolUseId: m.parent_tool_use_id } });
      return; // Native child messages never start/end the parent's pending turn or enter its answer stream.
    }
    if (m?.type === 'system' && m.subtype === 'init' && typeof m.session_id === 'string') {
      if (!this.confirmed) { this.confirmed = true; this.sessionId = m.session_id; this.emitter.emit({ type: 'session', nativeId: m.session_id }); }
      const terminalOnly = new Set<string>(Array.isArray(m.terminal_slash_commands) ? m.terminal_slash_commands : []);
      const skills = new Set<string>(Array.isArray(m.skills) ? m.skills : []);
      this.emitter.emit({ type: 'catalog', commands: (Array.isArray(m.slash_commands) ? m.slash_commands as string[] : []).filter(c => !terminalOnly.has(c) && !skills.has(c)), skills: [...skills].map(name => ({ name })) });
    }
    if (this.historyPending && m?.type === 'result') {
      if(this.confirmed&&this.sessionId){
        const previous=this.clientEstimates?.observe(m,this.sessionId);
        if(previous?.kind==='conflict')this.emitter.emit({type:'client-estimate-conflict',original:previous.original,candidateRawDigest:previous.candidateRawDigest});
        if(previous?.kind==='duplicate'||previous?.kind==='conflict')return;
      }
      const pending = this.historyPending;
      if (m.user_message_uuid === pending.id || m.user_message_uuids?.includes(pending.id)) {
        if (m.is_error || m.subtype !== 'success') { pending.reject(new DriverError('PROTOCOL', '原生历史追加未成功，无法确认是否已经保存')); this.emitter.emit({type:'unusable',reason:'原生历史追加结果未确认'}); } else pending.resolve();
      }
      return; // shouldQuery=false has a zero-turn result; it cannot end the next real turn.
    }
    if (this.activeTurn && !this.historyPending && m?.type !== 'result' && m?.type !== 'active_goal') this.markStarted();
    // 目标以原生事实为准（复核 CR14）：SDK active_goal 与 CLI 回复的 Goal set／cleared 文字（研究 V14／V17 已验）。
    if (m?.type === 'active_goal') {
      // 结构化事实到达后，本轮的兼容文字解析失效，不能再覆盖原生事实（复核 FR07）。
      this.goalCommandTurn = null;
      this.emitter.emit(m.value ? { type: 'goal', objective: String(m.value.condition ?? ''), status: 'active' } : { type: 'goal', objective: null, status: 'cleared' });
      return;
    }
    const parent = typeof m?.parent_tool_use_id === 'string' ? m.parent_tool_use_id : null;
    if (m?.type === 'stream_event' && m.event?.type === 'content_block_delta' && m.event.delta?.type === 'text_delta') {
      // 原生子 Agent 的流式正文不进主任务（复核 CR13）。
      if (!parent) this.emitter.emit({ type: 'message.delta', nativeItemId: String(m.uuid ?? m.event.index ?? 'text'), text: String(m.event.delta.text ?? '') });
    } else if (m?.type === 'assistant' && m.message) {
      for (const block of Array.isArray(m.message.content) ? m.message.content : []) {
        if (block?.type !== 'tool_use' || typeof block.id !== 'string') continue;
        if (block.name === 'Bash') this.nativeCalls.set(block.id, 'command');
        if (block.name === 'Agent' || block.name === 'Task') this.nativeCalls.set(block.id, 'subagent');
      }
      // 兼容 CLI 的目标确认文字：只认宿主发出 /goal 命令的那一轮、该轮第一段回复；普通回答不能改变目标状态（复核 NR13）。
      const trusted = !parent && !!this.activeTurn && this.goalCommandTurn === this.activeTurn.nativeTurnId;
      if (trusted) this.goalCommandTurn = null;
      if (trusted) for (const b of (m.message.content ?? []).slice(0, 1)) {
        const text = b?.type === 'text' ? String(b.text ?? '') : '';
        const set = /^Goal set: ([\s\S]+)/.exec(text), active = /^Goal active: ([\s\S]+?) \(/.exec(text);
        if (set) this.emitter.emit({ type: 'goal', objective: set[1].trim(), status: 'active' });
        else if (active) this.emitter.emit({ type: 'goal', objective: active[1].trim(), status: 'active' });
        else if (/^(Goal cleared|No goal set)/.test(text)) this.emitter.emit({ type: 'goal', objective: null, status: 'cleared' });
      }
      this.emitter.emit({ type: 'item.completed', nativeItemId: String(m.uuid ?? randomUUID()), itemType: 'assistant', payload: { ...m.message, parentToolUseId: parent },
        ...(this.activeTurn && !parent ? { nativeTurnId: this.activeTurn.nativeTurnId } : {}) });
    } else if (m?.type === 'result') {
      const t = this.activeTurn;
      const estimate=this.confirmed&&this.sessionId?this.clientEstimates?.observe(m,this.sessionId,t?.nativePromptUuid):undefined;
      if(estimate?.kind==='duplicate')return;
      if(estimate?.kind==='conflict'){
        this.emitter.emit({type:'client-estimate-conflict',original:estimate.original,candidateRawDigest:estimate.candidateRawDigest});return;
      }
      if(estimate?.kind==='unmatched'&&t?.nativePromptUuid){
        this.emitter.emit({type:'diagnostic',message:'原生用量结果属于另一原输入，保留当前回合等待实际结果'});return;
      }
      if (!t) return;
      if(this.managedRelay)this.emitter.emit({type:'native',name:'host/managed-claude-provider-relay',
        payload:{source:'host-transport',...this.managedRelay.diagnostics()}});
      this.markStarted();
      this.activeTurn = null;
      const status = t.interrupted ? 'interrupted' : m.subtype === 'success' && !m.is_error ? 'completed' : 'failed';
      this.emitter.emit({ type: 'turn.completed', nativeTurnId: t.nativeTurnId, status,
        ...(estimate?.kind==='observed'?{clientEstimate:estimate.receipt}:{}),
        ...(status === 'failed' ? { error: String(m.is_error && typeof m.result === 'string' ? m.result : m.subtype).slice(0, 2000) } : {}) });
    }
  }

  private onPermission(tool: string, input: Record<string, unknown>, ctx: { signal: AbortSignal; title?: string; decisionReason?: string; blockedPath?: string; agentID?: string }): Promise<PermissionResult> {
    if(this.openOptions?.textOnly)return Promise.resolve({behavior:'deny',message:'提示词优化仅允许文本生成，不执行工具'});
    if(this.openOptions?.managedContext){
      const allowed=!ctx.signal.aborted&&!ctx.agentID&&this.managedBridgeNames.some(name=>tool.startsWith(`mcp__${name}__`)&&tool.length>`mcp__${name}__`.length);
      return Promise.resolve(allowed?{behavior:'allow',updatedInput:input}:{behavior:'deny',message:'受管角色仅允许原宿主桥，原生工具和权限扩大未获允许'});
    }
    if(tool==='Bash'&&isHostBusinessCli(input,this.openOptions?.hostBusinessCli,this.openOptions?.env??{}))return Promise.resolve({behavior:'allow',updatedInput:input});
    const key = randomUUID();
    return new Promise<PermissionResult>(resolve => {
      this.pending.set(key, { resolve, input });
      ctx.signal.addEventListener('abort', () => { if (this.pending.delete(key)) { resolve({ behavior: 'deny', message: '已取消' }); this.emitter.emit({ type: 'request.resolved', requestKey: key }); } }, { once: true });
      this.emitter.emit({ type: 'request', requestKey: key, kind: requestKind(tool), nodeId: ctx.agentID, payload: { tool, input, title: ctx.title, decisionReason: ctx.decisionReason, blockedPath: ctx.blockedPath } });
    });
  }

  private readonly onElicitation: OnElicitation = async (request, { signal, requestId }) => {
    const key = `elicitation:${requestId}`;
    if (this.openOptions?.textOnly || this.openOptions?.managedContext || signal.aborted || this.exited || this.ended || this.pendingElicitations.has(key)) return { action: 'cancel' };
    return new Promise(resolve => {
      const finish = (native: boolean) => {
        if (!this.pendingElicitations.delete(key)) return;
        signal.removeEventListener('abort', abort);
        resolve({ action: 'cancel' });
        if (native) this.emitter.emit({ type: 'request.resolved', requestKey: key });
      };
      const abort = () => finish(true);
      this.pendingElicitations.set(key, finish);
      signal.addEventListener('abort', abort, { once: true });
      this.emitter.emit({ type: 'request', requestKey: key, kind: 'elicitation', payload: { params: request } });
    });
  };

  async setTurnTier(_current: Tier, next: Tier) {
    if (!this.query || !this.activeTurn || this.activeTurn.interrupted || this.openOptions?.readOnly||this.openOptions?.textOnly||this.openOptions?.managedContext) return false;
    const mode = CLAUDE_TIERS[next]?.permissionMode;
    if (!mode) return false;
    await this.query.setPermissionMode(mode);
    this.tier = next;
    return true;
  }

  async startTurn(input: TurnInput) {
    if (!this.query || !this.input) throw new DriverError('STATE', '会话尚未打开');
    if(this.openOptions?.managedContext&&(!this.openOptions.model||input.model!==this.openOptions.model||
      (input.effort??null)!==(this.openOptions.managedEffort??null)))
      throw new DriverError('REJECTED','原受管 Claude 模型或档位与冻结配置不同');
    // 已结束的会话不能再派发；输入尚未写出，按未发出处理（复核 NR04）。
    if (this.historyPending || this.historyBroken) throw new DriverError('STATE', '历史追加尚未确认，不能发送新输入');
    if (this.exited || this.ended) throw new DriverError('STATE', '会话已结束，将恢复后发送');
    if (this.activeTurn || this.configuringTurn) throw new DriverError('STATE', '上一轮尚未结束');
    const params = CLAUDE_TIERS[input.tier];
    if (!params) throw new DriverError('REJECTED', 'Claude 不支持该档位');
    // An idle change or a refused live update is applied by opening a session at the chosen tier.
    if (input.tier !== this.tier) throw new DriverError('UNSUPPORTED', '权限档位变化需要重开会话');
    this.stopPending = false;
    this.configuringTurn = true;
    try {
      // 下一轮显式应用选择，undefined 恢复执行器默认。
      if (input.model !== this.model) {
        if (!this.query.setModel) throw new DriverError('UNSUPPORTED', '该 SDK 不支持切换模型');
        await this.query.setModel(input.model); this.model = input.model;
        if (this.stopPending) throw new DriverError('STATE', '已停止，输入保留在排队');
      }
      if (input.effort !== this.effort) {
        if (!this.query.applyFlagSettings) throw new DriverError('UNSUPPORTED', '该 SDK 未公布会话推理强度设置');
        await this.query.applyFlagSettings({ effortLevel: input.effort ?? null }); this.effort = input.effort;
        if (this.stopPending) throw new DriverError('STATE', '已停止，输入保留在排队');
      }
    } finally {
      this.configuringTurn = false;
    }
    if (this.historyPending || this.historyBroken) throw new DriverError('STATE', '历史追加尚未确认，不能发送新输入');
    if (this.exited || this.ended) throw new DriverError('STATE', '会话已结束，将恢复后发送');
    const nativeTurnId = `${this.sessionId}:${++this.turnSerial}`;
    if(/^\/clear(?:\s|$)/.test(input.text.trimStart()))this.clientEstimates?.invalidate();
    this.goalCommandTurn = /^\/goal(\s|$)/.test(input.text.trimStart()) ? nativeTurnId : null;
    const nativePromptUuid=input.nativePromptUuid;
    const started = new Promise<string>((resolve, reject) => { this.activeTurn = { nativeTurnId, clientInputId: input.clientInputId,nativePromptUuid, started: false, interrupted: false, resolveStart: resolve, rejectStart: reject }; });
    this.input.push({ type: 'user', message: { role: 'user', content: userContent(input) }, parent_tool_use_id: null,...(nativePromptUuid?{uuid:nativePromptUuid}:{}) });
    return { nativeTurnId: await started };
  }

  // 插话：Claude 流式输入写入成功不等于原生接受，当前没有本次输入的接受关联，暂不提供（复核 CR02）。

  /** Claude 目标通过 /goal 文字设定与清除；不能暂停（需求 R02）。由调用方作为普通输入发送。 */
  async goal(op: { kind: 'set'; objective: string } | { kind: 'pause' } | { kind: 'resume' } | { kind: 'clear' }): Promise<void> {
    throw new DriverError('UNSUPPORTED', op.kind === 'pause' || op.kind === 'resume' ? 'Claude 目标不能暂停，只能清除' : 'Claude 目标以 /goal 输入设定');
  }

  async respond(requestKey: string, result: unknown) {
    const finishElicitation = this.pendingElicitations.get(requestKey);
    if (finishElicitation) {
      requireElicitationCancellation(result);
      finishElicitation(false);
      return;
    }
    const p = this.pending.get(requestKey);
    if (!p) throw new DriverError('STATE', '请求已结束或不存在');
    const r = result as PermissionResult;
    if (!r || (r.behavior !== 'allow' && r.behavior !== 'deny')) throw new DriverError('REJECTED', '回应格式不正确');
    if (r.behavior === 'deny' && typeof r.message !== 'string') throw new DriverError('REJECTED', '拒绝须附原因');
    this.pending.delete(requestKey);
    p.resolve(r.behavior === 'allow' ? { behavior: 'allow', updatedInput: r.updatedInput ?? p.input } : r);
    // 宿主自己的回应不发 request.resolved（只表示原生侧自行结束）。
  }

  async interrupt() {
    const t = this.activeTurn;
    if (this.configuringTurn) { this.stopPending = true; return; }
    if (!t) {
      const stopTask = this.query?.stopTask?.bind(this.query);
      if (!stopTask) return;
      const background = [...this.nodeStates].filter(([, node]) => node.state === 'running').map(([taskId]) => taskId);
      const outcomes = await Promise.allSettled([...background].map(taskId => stopTask(taskId)));
      for (const outcome of outcomes) {
        if (outcome.status === 'rejected') this.emitter.emit({ type: 'diagnostic', message: `后台工作中断失败：${(outcome.reason as Error).message}` });
      }
      return;
    }
    if (!t.started) { this.stopPending = true; return; }
    t.interrupted = true;
    try { await this.query?.interrupt(); } catch (e) { this.emitter.emit({ type: 'diagnostic', message: `中断失败：${(e as Error).message}` }); }
  }

  async close() {
    this.commandOutputs.close();
    this.managedRelay?.close();
    this.managedRelay=undefined;
    if (!this.query) return;
    for (const finish of this.pendingElicitations.values()) finish(true);
    this.input?.end();
    try { this.query.close?.(); } catch { /* 已关闭 */ }
    const child = this.child;
    if (child && !this.exited) {
      // 以真实退出为准（复核 CR04）：超时依次 SIGTERM、SIGKILL，仍未退出不冒充已退出。
      const waitExit = (ms: number) => new Promise<boolean>(resolve => {
        if (this.exited) return resolve(true);
        const t = setTimeout(() => { child.off('exit', on); resolve(this.exited); }, ms);
        const on = () => { clearTimeout(t); resolve(true); };
        child.once('exit', on);
      });
      if (!(await waitExit(5000))) { child.kill('SIGTERM'); if (!(await waitExit(5000))) { child.kill('SIGKILL'); await waitExit(5000); } }
    }
    await this.pump?.catch(() => {});
  }
}

export const claudeSdkDriver: AgentDriver = { id: 'claude-sdk', command: 'claude', create: () => new ClaudeSdkInstance() };
