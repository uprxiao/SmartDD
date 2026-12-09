import { describeManagedTransport, managedContextSpecSchema } from '../managed-context';
import { canConfigureGoal, type GoalInput } from '@shared/agent-goal';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { lstatSync, realpathSync } from 'node:fs';
import { mkdir, readFile, symlink } from 'node:fs/promises';
import { dirname, join, sep } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { z } from 'zod';
import { DriverError, Emitter, type AgentDriver, type DriverInstance, type DriverModel, type DriverOpenOptions, type TurnInput } from '../driver';
import { JsonlRpcPeer, type RpcHandlers } from '../jsonl-rpc';
import { startGeminiResponseRelay } from './gemini-response-relay';
import {readAntigravityJournal,readNativeCommandReceipts} from './antigravity-receipts';

const protocolVersion = 1;
const appDataDirectory = 'antigravity-acp';
const authMethod = 'gemini-api-key';
const goalComplete = '<!-- GOAL_COMPLETE -->';
const goalCancelled = '<!-- GOAL_CANCELLED -->';
const cancelGoalPrompt = 'The user explicitly requested to cancel the current goal. Cancel it now and emit ' + goalCancelled;
const initializeOptions = { protocolVersion, clientInfo: { name: 'WillYou', version: '1' }, clientCapabilities: {} };
const sessionIdSchema = z.string().regex(/^[a-zA-Z0-9_-]{1,256}$/);
const capabilitiesSchema = z.object({
  protocolVersion: z.literal(protocolVersion),
  authMethods: z.array(z.object({ id: z.string() })).default([]),
  agentCapabilities: z.object({
    mcpCapabilities: z.object({}).passthrough().optional(),
    sessionCapabilities: z.object({ resume: z.object({}).optional() }).optional(),
    _meta:z.object({antigravity:z.object({systemPrompt:z.object({append:z.boolean().optional()}).optional()}).optional()}).optional(),
  }).optional(),
});
const valueSchema = z.object({ value: z.string(), name: z.string().optional() });
const optionSchema = z.object({
  id: z.string(), category: z.string().optional(), type: z.literal('select'), currentValue: z.string(),
  options: z.array(z.union([valueSchema, z.object({ options: z.array(valueSchema) })])),
});
const permissionSchema = z.object({
  sessionId: z.string(),
  toolCall: z.object({ title: z.string().optional(), rawInput: z.unknown().optional() }),
  options: z.array(z.object({ optionId: z.string(), kind: z.string() })),
});
type ConfigOption = z.infer<typeof optionSchema>;
type Permission = z.infer<typeof permissionSchema>;
type ActiveTurn = { id: string; messageId:string; text: string; thoughts: string; model?: string; cancelling: boolean; nativeLogOffset: number; goal?: GoalInput; goalStarted?: boolean; relayOffset:number; tools:Map<string,Record<string,unknown>>; ended?:boolean; deadline?:number; poll?:ReturnType<typeof setTimeout>; settle?:ReturnType<typeof setTimeout>; progress?:number };
const BACKGROUND_DEADLINE_MS=60*60_000;
const object=(v:unknown)=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:undefined;
const pendingTools=(turn:ActiveTurn)=>[...turn.tools].filter(([,tool])=>!['completed','failed','cancelled'].includes(String(tool.status))&&object(tool.rawInput)?.IsDaemon!==true);
function normalizedTool(tool:Record<string,unknown>){const code=object(tool.rawOutput)?.exit_code;return tool.status==='completed'&&typeof code==='number'&&code!==0?{...tool,status:'failed'}:tool;}

export function antigravityArgs(configDir: string) {
  return ['acp', '--gemini-dir', configDir, '--app-data-dir', appDataDirectory,
    '--disable-telemetry=true', '--include-default-customizations=false', '--sandbox=true'];
}

function acpProcess(executable: string, args: readonly string[], cwd: string, env: NodeJS.ProcessEnv,
  handlers: RpcHandlers, onExit?: (code: number | null, signal: NodeJS.Signals | null) => void) {
  const child = spawn(executable, args, { cwd, env, detached: process.platform !== 'win32', stdio: ['pipe', 'pipe', 'pipe'] });
  const peer = new JsonlRpcPeer(child.stdout, child.stdin, handlers, 12_000, '2.0');
  const started = new Promise<number>((resolve, reject) => {
    child.once('spawn', () => resolve(child.pid!));
    child.once('error', reject);
  });
  let closed = false;
  const ended = new Promise<void>(resolve => child.once('close', (code, signal) => {
    closed = true;
    peer.close(new DriverError('EXITED', 'Antigravity ACP 进程已退出'));
    onExit?.(code, signal);
    resolve();
  }));
  child.once('error', error => peer.close(error));
  child.stdin.on('error', error => peer.close(error));
  child.stderr.resume();
  let closing: Promise<void> | undefined;
  const stop = async () => {
    if (closed) return;
    child.stdin.end();
    if (await Promise.race([ended.then(() => true), wait(350, false, { ref: false })])) return;
    if (!closed) child.kill('SIGTERM');
    if (await Promise.race([ended.then(() => true), wait(900, false, { ref: false })])) return;
    if (!closed) child.kill('SIGKILL');
    await ended;
  };
  return {
    peer, started,
    close: () => closing ??= stop(),
  };
}

export async function inspectAntigravity(executable: string, home: string, env: NodeJS.ProcessEnv) {
  const process = acpProcess(executable, antigravityArgs(home), home, env, { request() {}, notification() {} });
  try {
    await process.started;
    const init = capabilitiesSchema.safeParse(await process.peer.call('initialize', initializeOptions, 3500));
    if (!init.success) throw new DriverError('PROTOCOL', 'Antigravity ACP 协议不兼容');
    // A malformed request exercises dispatch without creating a session or sending any model input.
    const recognizes = async (method: string) => {
      try { await process.peer.call(method, { cwd: 42 }, 2200); return false; }
      catch (error) { return error instanceof DriverError && error.nativeCode !== undefined && error.nativeCode !== -32601; }
    };
    const mcp = process.peer.call('session/new', { cwd: home, mcpServers: 42 }, 2200)
      .then(() => false, error => error instanceof DriverError && error.nativeCode === -32602 && /mcpServers/i.test(error.message));
    const [basic, resume, typedMcp] = await Promise.all([recognizes('session/new'), recognizes('session/resume'), mcp]);
    if (!basic) throw new DriverError('UNSUPPORTED', 'Antigravity 缺少新建会话能力');
    if (!init.data.authMethods.some(method => method.id === authMethod)) {
      throw new DriverError('UNSUPPORTED', 'Antigravity 未提供 Gemini API Key 认证');
    }
    return { basic, resume, mcp: typedMcp || init.data.agentCapabilities?.mcpCapabilities !== undefined };
  } finally {
    await process.close();
  }
}

function configValues(option: ConfigOption): string[] {
  return option.options.flatMap(value => 'options' in value ? value.options.map(item => item.value) : [value.value]);
}

class AntigravityInstance implements DriverInstance {
  readonly driverId = 'antigravity-acp' as const;
  private readonly events = new Emitter();
  private opening?: AbortController;
  private process?: ReturnType<typeof acpProcess>;
  private session?: string;
  private turn?: ActiveTurn;
  private activeGoal?: string;
  private goalSupported = false;
  private openingCatalogs = new Map<string, boolean>();
  private catalogueReady?: () => void;
  private config: ConfigOption[] = [];
  private history?: string;
  private geminiDirectory?: string;
  private tier: TurnInput['tier'] = 'ask';
  private managed=false;
  private managedChoice?:{model:string;effort:string|null};
  private relayDiagnostics?:Awaited<ReturnType<typeof startGeminiResponseRelay>>['diagnostics'];
  private readonly requests = new Map<string, { id: string | number; options: Permission['options'] }>();

  on(listener: Parameters<DriverInstance['on']>[0]) { return this.events.on(listener); }

  async open(options: DriverOpenOptions) {
    const managedContext=options.managedContext&&managedContextSpecSchema.parse(options.managedContext);
    if(managedContext&&(options.tier!=='ask'||options.claudeMcp||options.hostBusinessCli||options.codexCliPermissions||
      options.skillRoots?.length||options.plugins?.length||options.projectContextMcp||options.browserMcp||
      options.extraArgs?.some(arg=>/^--(?:dangerously-skip-permissions|no-sandbox)(?:=|$)/.test(arg)||arg==='--sandbox=false')))
      throw new DriverError('REJECTED','受管 Antigravity 不允许普通原生完全权限或外部能力投射');
    if (this.opening || this.process) throw new DriverError('STATE', 'Antigravity 会话已经启动');
    this.managed=!!managedContext;this.managedChoice=managedContext&&options.model?{model:options.model,effort:options.managedEffort??null}:undefined;
    if (options.readOnly) throw new DriverError('UNSUPPORTED', 'Antigravity 尚无已验证的只读执行能力');
    options.assertStarting?.();
    const args = [...(options.extraArgs ?? ['acp'])];
    const directoryFlag = args.indexOf('--gemini-dir');
    this.geminiDirectory = directoryFlag < 0 ? undefined : args[directoryFlag + 1];
    const opening = this.opening = new AbortController();
    const abort = () => { void this.close(); };
    let relay: Awaited<ReturnType<typeof startGeminiResponseRelay>> | undefined;
    options.startupSignal?.addEventListener('abort', abort, { once: true });
    try {
      options.startupSignal?.throwIfAborted();
      if (options.skillRoots?.length) {
        const skillDir = dirname(options.skillRoots[0].path);
        if (!this.geminiDirectory || options.skillRoots.some(skill => dirname(skill.path) !== skillDir))
          throw new DriverError('STATE', 'Antigravity 纳管技能目录无效');
        const appData = join(this.geminiDirectory, appDataDirectory);
        await mkdir(appData, { recursive: true, mode: 0o700 });
        if (!lstatSync(appData).isDirectory() || dirname(realpathSync(appData)) !== realpathSync(this.geminiDirectory))
          throw new DriverError('STATE', 'Antigravity 会话数据目录无效');
        // Give each process its own skills. Keep the conversation database
        // and its native evidence in the profile directory across runs.
        const geminiDir = dirname(skillDir);
        await symlink(appData, join(geminiDir, appDataDirectory), 'dir');
        args[directoryFlag + 1] = geminiDir;
      }
      if (options.env.GOOGLE_GEMINI_BASE_URL && options.env.GEMINI_API_KEY) {
        relay = await startGeminiResponseRelay(options.env.GOOGLE_GEMINI_BASE_URL, options.env);
        this.relayDiagnostics=relay.diagnostics;
      }
      opening.signal.throwIfAborted();
      options.assertStarting?.();
      const env = relay ? { ...options.env, GOOGLE_GEMINI_BASE_URL: relay.endpoint } : options.env;
      const process = this.process = acpProcess(options.executable.path, args, options.cwd, env, {
        request: (id, method, params) => this.request(id, method, params),
        notification: (method, params) => this.notification(method, params),
      }, (code, signal) => {
        relay?.close();
        if(this.turn?.ended)this.finish(this.turn,undefined,new DriverError('EXITED','后台工具结果未确认，Antigravity 进程已退出'));
        this.events.emit({ type: 'exit', code, signal });
      });
      this.events.emit({ type: 'process', pid: await process.started });
      await options.beforeInitialize?.();
      options.assertStarting?.();
      const init = capabilitiesSchema.safeParse(await process.peer.call('initialize', initializeOptions));
      if (!init.success) throw new DriverError('UNSUPPORTED', 'Antigravity 未确认可用的 ACP v1 协议');
      if(managedContext&&init.data.agentCapabilities?._meta?.antigravity?.systemPrompt?.append!==true)throw new DriverError('UNSUPPORTED','当前 ACP 未声明原生会话静态系统 append 通道');
      if (!options.env.GEMINI_API_KEY || !init.data.authMethods.some(method => method.id === authMethod)) {
        throw new DriverError('UNSUPPORTED', '当前 Antigravity 会话无法使用供应商 Gemini API Key');
      }
      await process.peer.call('authenticate', { methodId: authMethod });
      await options.beforeThreadOpen?.();
      options.assertStarting?.();
      const mcpServers = Object.entries(options.mcpServers ?? {}).map(([name, server]) => ({
        name, command: server.command, args: server.args,
        env: Object.entries(server.env ?? {}).map(([name, value]) => ({ name, value })),
      }));
      const previous = options.resumeNativeId && sessionIdSchema.parse(options.resumeNativeId);
      const reply = await process.peer.call<{ sessionId?: string; configOptions?: unknown[] }>(
        previous ? 'session/resume' : 'session/new',
        { cwd: options.cwd, mcpServers, ...(previous ? { sessionId: previous } : {}),
          ...(managedContext?{_meta:{antigravity:{systemPrompt:{append:managedContext.instructions}}}}:{}) },
      );
      this.session = sessionIdSchema.parse(reply.sessionId ?? previous);
      if (previous && previous !== this.session) throw new DriverError('PROTOCOL', 'Antigravity 恢复返回了其他会话');
      this.activeGoal = previous ? options.resumedGoal : undefined;
      const initialGoal = this.openingCatalogs.get(this.session);
      this.openingCatalogs.clear();
      if (initialGoal !== undefined) this.publishCatalogue(initialGoal);
      else if (canConfigureGoal('antigravity', options.executable.version)) {
        // agy may advertise commands in the message following session/new or session/resume.
        const catalogue = new Promise<void>(resolve => { this.catalogueReady = resolve; });
        await Promise.race([catalogue, wait(1000, undefined, { ref: false, signal: opening.signal })]);
        this.catalogueReady = undefined;
      }
      this.updateConfig(reply.configOptions);
      const model = this.option('model');
      if (options.model) await this.selectModel(options.model);
      if(this.managedChoice?.effort){
        const effort=this.option('thought_level');
        if(!effort||!configValues(effort).includes(this.managedChoice.effort))
          throw new DriverError('REJECTED','Antigravity 未公布原受管推理档位，不能使用默认档位');
        await this.select(effort,this.managedChoice.effort);
      }
      const actualModel=this.option('model')?.currentValue,actualEffort=this.option('thought_level')?.currentValue;
      this.events.emit({ type: 'session', nativeId: this.session });
      return { nativeId: this.session, confirmed: true, defaultModel: options.model ?? model?.currentValue,
        ...(this.managedChoice&&actualModel&&actualEffort?{nativeSelection:{model:actualModel,effort:actualEffort}}:{}),
        ...(managedContext?{managedContextTransport:describeManagedTransport(managedContext,'session-system-append','request-accepted')}: {}) };
    } catch (error) {
      relay?.close();
      await this.process?.close();
      throw error;
    } finally {
      this.opening = undefined;
      options.startupSignal?.removeEventListener('abort', abort);
    }
  }

  async injectHistory(text: string) { this.history = text; }

  async inspectModels(ids: readonly string[]): Promise<DriverModel[]> {
    const catalog = this.option('model');
    if (!catalog) return [];
    if(this.managed){
      const choice=this.managedChoice,effort=this.option('thought_level');
      return choice&&catalog.currentValue===choice.model&&ids.includes(choice.model)?[{id:choice.model,name:choice.model,efforts:effort?configValues(effort):[],defaultEffort:effort?.currentValue,isDefault:true}]:[];
    }
    const allowed = new Set(configValues(catalog));
    const results: DriverModel[] = [];
    for (const id of ids) {
      if (!allowed.has(id)) continue;
      await this.selectModel(id);
      const effort = this.option('thought_level');
      results.push({ id, name: id, efforts: effort ? configValues(effort).filter(value => value.length <= 24).slice(0, 12) : [],
        defaultEffort: effort?.currentValue, isDefault: id === catalog.currentValue });
    }
    return results;
  }

  async startTurn(input: TurnInput) {
    if (!this.process || !this.session || this.turn) throw new DriverError('STATE', 'Antigravity 会话尚未就绪');
    if(this.managed&&(!this.managedChoice||input.model!==this.managedChoice.model||(input.effort??null)!==this.managedChoice.effort))
      throw new DriverError('REJECTED','原受管 Antigravity 模型或档位与冻结配置不同');
    if(this.managed&&input.tier!=='ask')throw new DriverError('REJECTED','受管 Antigravity 权限档位不得扩大');
    const goal = input.goal;
    if (goal && !this.goalSupported) throw new DriverError('UNSUPPORTED', '当前 Gemini 会话未公布 /goal');
    if (goal && input.images?.length) throw new DriverError('REJECTED', '目标命令不能带附件');
    if (input.model) await this.selectModel(input.model);
    const effort = this.option('thought_level');
    const availableEfforts = effort ? configValues(effort) : [];
    const requestedEffort = input.effort;
    const effortUnavailable = !!requestedEffort && !availableEfforts.includes(requestedEffort);
    if(this.managed&&effortUnavailable)throw new DriverError('REJECTED','原受管 Antigravity 档位当前不可用，未发送原生提示');
    if (effort && requestedEffort && !effortUnavailable) await this.select(effort, requestedEffort);
    // agy concatenates all prompt blocks before extracting the objective.
    const text = goal?.kind === 'set' ? `/goal ${goal.objective}`
      : goal?.kind === 'clear' ? cancelGoalPrompt
      : this.history ? `${this.history}\n\n${input.text}` : input.text;
    const prompt: Record<string, string>[] = [{ type: 'text', text }];
    for (const image of input.images ?? []) {
      prompt.push({ type: 'image', mimeType: image.mime, data: (await readFile(image.path)).toString('base64') });
    }
    this.history = undefined;
    this.tier = input.tier;
    const turnId=randomUUID();
    const turn = this.turn = { id:turnId,messageId:turnId,tools:new Map(),relayOffset:this.relayDiagnostics?.().count??0, model: this.option('model')?.currentValue ?? input.model, text: '', thoughts: '', cancelling: false,
      nativeLogOffset: this.latestNativeStep()?.idx ?? -1, goal };
    this.events.emit({ type: 'turn.started', nativeTurnId: turn.id, clientInputId: input.clientInputId });
    if (effortUnavailable) {
      const nativeEffort = effort && availableEfforts.includes(effort.currentValue) ? effort.currentValue : undefined;
      const detail = nativeEffort
        ? `当前模型未公布所选档位 ${requestedEffort}，本轮使用原生档位 ${nativeEffort}。可以重新选择。`
        : `当前模型未公布所选档位 ${requestedEffort}，也没有可用的原生默认档位，本轮未设置推理档位。`;
      this.events.emit({ type: 'item.completed', nativeItemId: `${turn.id}:effort`, itemType: 'acpEffortFallback', payload: { detail } });
    }
    const timeout = goal?.kind === 'set' || (this.activeGoal && !goal) ? null : 15 * 60_000;
    void this.process.peer.call<{ stopReason?: string }>('session/prompt', { sessionId: this.session, prompt }, timeout)
      .then(reply => this.promptEnded(turn, reply.stopReason), error => this.finish(turn, undefined, error));
    return { nativeTurnId: turn.id };
  }

  async setTurnTier(_current: TurnInput['tier'], next: TurnInput['tier']) {
    if (!this.turn || this.turn.cancelling || this.managed || next === 'auto') return false;
    this.tier = next;
    return true;
  }

  private publishProgress(turn:ActiveTurn){
    if(!turn.text)return;
    this.events.emit({type:'item.completed',nativeItemId:turn.messageId,nativeTurnId:turn.id,itemType:'agentMessage',payload:{text:turn.text,model:turn.model,phase:'commentary'}});
    turn.text='';turn.messageId=`${turn.id}:after-tools:${turn.progress=(turn.progress??0)+1}`;
  }
  private promptEnded(turn:ActiveTurn,reason?:string){
    if(this.turn!==turn)return;
    if(reason!=='end_turn'||turn.cancelling||!pendingTools(turn).length){this.finish(turn,reason);return;}
    turn.ended=true;turn.deadline=Date.now()+BACKGROUND_DEADLINE_MS;this.publishProgress(turn);this.observeBackground(turn);
  }
  private emitTool(turn:ActiveTurn,id:string,update:Record<string,unknown>){
    const tool=normalizedTool({...turn.tools.get(id),...update});turn.tools.set(id,tool);
    this.events.emit({type:'item.completed',nativeItemId:`${turn.id}:tool:${id}`,itemType:'acpToolCall',payload:tool});
  }
  private observeBackground(turn:ActiveTurn){
    if(this.turn!==turn||!turn.ended)return;clearTimeout(turn.poll);clearTimeout(turn.settle);
    const ids=new Set(pendingTools(turn).map(([id])=>id));
    for(const receipt of readNativeCommandReceipts(this.geminiDirectory,this.session,turn.nativeLogOffset,ids)){
      this.emitTool(turn,receipt.toolCallId,{status:receipt.exitCode===0?'completed':'failed',rawOutput:{output:receipt.output,exit_code:receipt.exitCode,source:'native_receipt'}});
    }
    if(!pendingTools(turn).length){
      // Let an already-arriving late final message finish streaming. No further
      // model request is submitted: without a final reply the host reports facts.
      turn.settle=setTimeout(()=>{if(this.turn!==turn)return;this.finish(turn,turn.cancelling?'cancelled':turn.text.trim()?'end_turn':'background_no_final');},500);return;
    }
    if(Date.now()>=(turn.deadline??0)){this.finish(turn,undefined,new DriverError('TIMEOUT','后台工具未取得完整回执，结果待核对'));return;}
    turn.poll=setTimeout(()=>this.observeBackground(turn),1000);
  }

  private finish(turn: ActiveTurn, reason?: string, error?: Error) {
    if (this.turn !== turn) return;
    clearTimeout(turn.poll);clearTimeout(turn.settle);
    if(turn.ended&&pendingTools(turn).length)this.publishProgress(turn);
    if (turn.text) this.events.emit({ type: 'item.completed', nativeItemId: turn.messageId, nativeTurnId: turn.id, itemType: 'agentMessage', payload: { text: turn.text, model: turn.model } });
    if (turn.thoughts) this.events.emit({ type: 'item.completed', nativeItemId: `${turn.id}:thoughts`, itemType: 'reasoning', payload: { text: turn.thoughts } });
    for (const key of this.requests.keys()) this.events.emit({ type: 'request.resolved', requestKey: key });
    this.requests.clear();
    this.turn = undefined;
    const step = this.latestNativeStep();
    const nativeFailure = step?.type === 17 && step.idx > turn.nativeLogOffset;
    const httpStatus = nativeFailure ? step.httpStatus : undefined;
    const limited = reason === 'max_tokens' || (nativeFailure && step.outputRetriesExhausted) ? 'output' :
      httpStatus === 429 ? 'rate' : undefined;
    const relay=this.relayDiagnostics?.();
    const checked=relay&&relay.count>turn.relayOffset&&relay.httpStatus===httpStatus?relay.credentialMatched:null;
    const authMessage=checked===false?'Gemini 本地转发凭据不匹配，已拒绝请求':nativeFailure&&step.authenticationRejected?
      `Gemini 上游鉴权拒绝（HTTP ${httpStatus??'未知'}；${checked===true?'本地凭据与转发一致':'请求凭据未能核验'}${step.requestId?'；request id: '+step.requestId:''}）`:undefined;
    const failureMessage = limited === 'output' ? '已达到模型输出上限，可继续发送' :
      limited === 'rate' ? 'Gemini 请求受限（HTTP 429）' :
      nativeFailure ? authMessage??`Gemini 上游请求失败${httpStatus ? `（HTTP ${httpStatus}）` : ''}` :
      reason==='background_no_final'?'后台操作已回执，但未收到最终汇报': error?.message ?? `Antigravity：${reason ?? '未确认回合结束'}`;
    const unknown = error instanceof DriverError && ['TIMEOUT', 'EXITED'].includes(error.code);
    const status = reason === 'cancelled' ? 'interrupted' : reason === 'end_turn' && !nativeFailure && !pendingTools(turn).length ? 'completed' : unknown||pendingTools(turn).length ? 'unknown' : 'failed';
    if (limited && status === 'failed') this.events.emit({ type: 'item.completed', nativeItemId: `${turn.id}:limit`, itemType: 'acpError',
      payload: { code: limited === 'output' ? 'max_output_tokens' : 'rate_limit_rejected', message: failureMessage, limited: { kind: limited } } });
    if (status === 'completed' && (this.activeGoal || turn.goal?.kind === 'clear')) {
      if (turn.text.includes(goalCancelled)) {
        this.activeGoal = undefined;
        this.events.emit({ type: 'goal', objective: null, status: 'cleared' });
      } else if (this.activeGoal && turn.goal?.kind !== 'clear' && turn.text.includes(goalComplete)) {
        this.events.emit({ type: 'goal', objective: this.activeGoal, status: 'complete' });
        this.activeGoal = undefined;
      }
    }
    this.events.emit({ type: 'turn.completed', nativeTurnId: turn.id, status, error: status === 'failed' || status === 'unknown' ? failureMessage : undefined });
    if (error instanceof DriverError && error.code === 'TIMEOUT') this.events.emit({ type: 'unusable', reason: 'Antigravity 回合未返回终态' });
  }

  private latestNativeStep(): { idx: number; type: number; httpStatus?: number; outputRetriesExhausted: boolean; authenticationRejected:boolean; requestId?:string } | undefined {
    return readAntigravityJournal(this.geminiDirectory,this.session,database=>{
      const step=database.prepare('SELECT idx, step_type AS type, CASE WHEN step_type=17 THEN substr(step_payload,1,16384) END AS failure FROM steps ORDER BY idx DESC LIMIT 1').get() as {idx:number;type:number;failure:Buffer|null}|undefined;
      if(!step)return;
      const failure=step.failure?.toString('utf8')??'',http=/\b(?:Error|HTTP) ([45][0-9]{2})\b/.exec(failure);
      const outputRetriesExhausted=failure.includes('exceeded the output token limit')&&/\bOutput retries exhausted after \d+ attempts\b/.test(failure);
      const authenticationRejected=!!http&&(Number(http[1])===401||Number(http[1])===403||/API key expired|API key not valid|UNAUTHENTICATED|configured Gemini credential did not match/i.test(failure));
      const requestId=/request id:\s*([A-Za-z0-9_-]{1,100})/i.exec(failure)?.[1];
      return {idx:step.idx,type:step.type,outputRetriesExhausted,authenticationRejected,...(requestId?{requestId}:{}),...(http?{httpStatus:Number(http[1])}:{})};
    });
  }

  private updateConfig(options: unknown[] | undefined) {
    if (!Array.isArray(options)) return;
    this.config = options.flatMap(value => {
      const option = optionSchema.safeParse(value);
      return option.success ? [option.data] : [];
    });
  }
  private option(category: string) { return this.config.find(option => option.id === category || option.category === category); }
  private async selectModel(model: string) {
    const option = this.option('model');
    if (!option || !configValues(option).includes(model)) throw new DriverError('REJECTED', '当前 Antigravity 会话未提供选定模型，请重新选择');
    await this.select(option, model);
  }
  private async select(option: ConfigOption, value: string) {
    if (option.currentValue === value) return;
    const reply = await this.process!.peer.call<{ configOptions?: unknown[] }>('session/set_config_option',
      { sessionId: this.session, configId: option.id, value });
    this.updateConfig(reply.configOptions);
    if (this.config.find(item => item.id === option.id)?.currentValue !== value) throw new DriverError('PROTOCOL', 'Antigravity 未确认所选模型或档位');
  }
  private publishCatalogue(goal: boolean) {
    this.goalSupported = goal;
    this.events.emit({ type: 'catalog', commands: goal ? ['goal'] : [], skills: [] });
    this.catalogueReady?.();
  }
  private confirmGoalActivity(turn: ActiveTurn) {
    if (turn.goal?.kind !== 'set' || turn.goalStarted || turn.cancelling) return;
    turn.goalStarted = true;
    this.activeGoal = turn.goal.objective;
    this.events.emit({ type: 'goal', objective: this.activeGoal, status: 'active' });
  }
  private notification(method: string, params: unknown) {
    if (method !== 'session/update') return;
    const payload = params as { sessionId?: string; update?: Record<string, unknown> } | null;
    const update = payload?.update;
    if (!update || !payload?.sessionId) return;
    if (update.sessionUpdate === 'available_commands_update' && Array.isArray(update.availableCommands)) {
      const goal = update.availableCommands.some(item => item?.name === 'goal');
      if (payload.sessionId === this.session) this.publishCatalogue(goal);
      else if (!this.session && this.openingCatalogs.size < 8) this.openingCatalogs.set(payload.sessionId, goal);
      return;
    }
    if (payload.sessionId !== this.session) return;
    if (update.sessionUpdate === 'config_option_update') this.updateConfig(update.configOptions as unknown[]);
    const turn = this.turn;
    if (!turn) return;
    const content = update.content as { type?: string; text?: string } | undefined;
    if (update.sessionUpdate === 'agent_message_chunk' && content?.type === 'text' && typeof content.text === 'string') {
      if (content.text) this.confirmGoalActivity(turn);
      turn.text += content.text;
      this.events.emit({ type: 'message.delta', nativeItemId: turn.messageId, text: content.text, nativeTurnId: turn.id });
      if(turn.ended&&!pendingTools(turn).length)this.observeBackground(turn);
    } else if (update.sessionUpdate === 'agent_thought_chunk' && typeof content?.text === 'string') {
      if (content.text) this.confirmGoalActivity(turn);
      turn.thoughts += content.text;
    } else if ((update.sessionUpdate === 'tool_call' || update.sessionUpdate === 'tool_call_update') && typeof update.toolCallId === 'string') {
      this.confirmGoalActivity(turn);
      if(update.sessionUpdate==='tool_call_update'&&!turn.tools.has(update.toolCallId))return;
      if(turn.text&&(update.sessionUpdate==='tool_call'||pendingTools(turn).length))this.publishProgress(turn);
      this.emitTool(turn,update.toolCallId,update);
      if(turn.ended)this.observeBackground(turn);
    }
  }
  private request(id: string | number, method: string, params: unknown) {
    const peer = this.process!.peer;
    if (method !== 'session/request_permission') {
      peer.replyError(id, -32601, 'WillYou does not implement this ACP client method');
      return;
    }
    const result = permissionSchema.safeParse(params);
    const key = this.turn ? `${this.turn.id}:${id}` : '';
    if (!key || this.turn?.cancelling || !result.success || result.data.sessionId !== this.session || this.requests.has(key)) {
      peer.reply(id, { outcome: { outcome: 'cancelled' } });
      return;
    }
    this.confirmGoalActivity(this.turn!);
    const { toolCall, options } = result.data;
    if(this.managed){
      // The authoritative Work bridge checks each scoped business operation.
      // ACP native tool approval is not that authorization. Do not forward
      // an unknown raw permission prompt or auto-approve it on a managed run.
      const deny=options.find(option=>option.kind==='reject_once');
      peer.reply(id,{outcome:deny?{outcome:'selected',optionId:deny.optionId}:{outcome:'cancelled'}});
      return;
    }
    const allow = options.find(option => option.kind === 'allow_once');
    if (this.tier === 'full' && allow) {
      peer.reply(id, { outcome: { outcome: 'selected', optionId: allow.optionId } });
      return;
    }
    this.requests.set(key, { id, options });
    this.events.emit({ type: 'request', requestKey: key, kind: 'tool_approval', payload: {
      name: toolCall.title ?? 'Antigravity', input: toolCall.rawInput, canApprove: !!allow,
    } });
  }

  async respond(key: string, decision: unknown) {
    const request = this.requests.get(key);
    if (!request || !this.turn || this.turn.cancelling) throw new DriverError('REJECTED', 'Antigravity 审批已失效');
    const behavior = (decision as { behavior?: unknown } | null)?.behavior;
    if (behavior !== 'allow' && behavior !== 'deny') throw new DriverError('REJECTED', 'Antigravity 审批决定不可用');
    const option = request.options.find(item => item.kind === (behavior === 'allow' ? 'allow_once' : 'reject_once'));
    if (!option && behavior === 'allow') throw new DriverError('REJECTED', 'Antigravity 未提供批准一次的选项');
    this.process!.peer.reply(request.id, { outcome: option ? { outcome: 'selected', optionId: option.optionId } : { outcome: 'cancelled' } });
    this.requests.delete(key);
  }
  async interrupt() {
    if (!this.turn || this.turn.cancelling) return;
    this.turn.cancelling = true;
    if(this.turn.ended){const turn=this.turn;this.finish(turn,'cancelled');}
    this.process!.peer.notify('session/cancel', { sessionId: this.session });
    for (const [key, request] of this.requests) {
      this.process!.peer.reply(request.id, { outcome: { outcome: 'cancelled' } });
      this.events.emit({ type: 'request.resolved', requestKey: key });
    }
    this.requests.clear();
  }
  async close() {
    this.opening?.abort();
    await this.process?.close();
  }
}

export const antigravityAcpDriver: AgentDriver = {
  id: 'antigravity-acp', command: 'agy', create: () => new AntigravityInstance(),
};

export async function previewAntigravityModels(options: DriverOpenOptions, models: readonly string[]) {
  const driver = new AntigravityInstance();
  const signal = options.startupSignal;
  const abort = () => { void driver.close(); };
  signal?.addEventListener('abort', abort, { once: true });
  try {
    if (signal?.aborted) throw new DriverError('STATE', 'Antigravity 模型查询已取消');
    await driver.open(options);
    return await driver.inspectModels(models);
  } finally {
    signal?.removeEventListener('abort', abort);
    await driver.close();
  }
}
