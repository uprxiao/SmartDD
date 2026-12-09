import { compileManagedContext,describeManagedTransport,type ManagedContextCapability } from './managed-context';
import Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runBundledMigrations } from '../../db/migrations';
import { AgentStore, sha256 } from './agent-store';
import { AgentRunService, type OpenRunInput } from './agent-run-service';
import { DriverError, Emitter, type AgentDriver, type DriverInstance, type DriverOpenOptions, type TurnInput } from './driver';
import { evaluateCapabilities, type DriverId } from './capabilities';
import type { ProcessIdentityReader } from '../applications/process-identity';
import { applicationRunsForAgent } from './application-runs';
import type { AgentTaskService } from './agent-task-service';

// M14-A04 启动门闩与实际 owner、A13 新绑定、A16 发送前失败与接收未知、A64 运行身份接口（阶段 1：U／I 层）。
class ScriptedInstance implements DriverInstance {
  readonly emitter = new Emitter();
  opened?: DriverOpenOptions; turns: TurnInput[] = []; responses: [string, unknown][] = []; closed = false; interrupted = 0;
  startError?: Error; nativeId = 'native-1'; confirmed = true;
  constructor(readonly driverId: DriverId) {}
  on = this.emitter.on.bind(this.emitter);
  emit = this.emitter.emit.bind(this.emitter);
  async open(o: DriverOpenOptions) { this.opened = o; this.emit({ type: 'process', pid: 777 }); const id = o.resumeNativeId ?? this.nativeId; if (this.confirmed) this.emit({ type: 'session', nativeId: id }); return { nativeId: id, confirmed: this.confirmed,...(o.managedContext?{managedContextTransport:describeManagedTransport(o.managedContext,'developer-instructions','request-accepted')}: {}) }; }
  async startTurn(t: TurnInput) { if (this.startError) throw this.startError; this.turns.push(t); const id = `nt-${this.turns.length}`; this.emit({ type: 'turn.started', nativeTurnId: id, clientInputId: t.clientInputId }); return { nativeTurnId: id }; }
  async respond(k: string, r: unknown) { this.responses.push([k, r]); }
  async interrupt() { this.interrupted++; }
  async close() { this.closed = true; this.emit({ type: 'exit', code: 0, signal: null }); }
}

const open: Database.Database[] = [];
afterEach(() => open.splice(0).forEach(d => d.close()));
function setup() {
  const db = new Database(':memory:'); open.push(db); db.pragma('foreign_keys=ON'); runBundledMigrations(db);
  db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('p1','项目',1,1)");
  const store = new AgentStore(db);
  const instances: ScriptedInstance[] = [];
  const driver = (id: DriverId): AgentDriver => ({ id, command: id, create: () => { const i = new ScriptedInstance(id); instances.push(i); return i; } });
  const processes: ProcessIdentityReader = { read: pid => ({ pid, startedAt: `darwin-proc-v1:${pid}:1` }), state: () => 'running' };
  const service = new AgentRunService({ store, drivers: new Map([['claude-sdk', driver('claude-sdk')], ['codex-app-server', driver('codex-app-server')]]), processes, host: { instanceId: 'host-1', pid: process.pid, startedAt: 'darwin-proc-v1:1:1' } });
  const taskId = store.createTask({ projectId: 'p1', dirId: null, cwd: '/w', title: '新任务', selection: { driverId: 'codex-app-server', profileId: 'cx', tier: 'ask' } });
  const base: OpenRunInput = { taskId, driverId: 'codex-app-server', profileId: 'cx', executable: { path: '/opt/codex', version: '0.169.0' }, cwd: '/w', env: { PATH: '/bin' }, stateRoot: '/h/.codex', compatibility: { extensions: true }, tier: 'ask' };
  return { db, store, service, instances, taskId, base };
}

describe('运行服务', () => {
  it('BUGFIX-B02 journals the complete cumulative Codex draft, replaces it in place, and retains an interrupted reply', async () => {
    const f = setup(), run = await f.service.open(f.base), instance = f.instances[0];
    const submit = (clientInputId: string) => f.service.submit(run.runId, { clientInputId, text: 'fixture' });
    const delta = (nativeItemId: string, text: string) => instance.emit({ type: 'message.delta', nativeItemId, text });
    const replies = () => f.store.items(f.taskId).filter(item => item.type === 'assistant_message');
    const first = await submit('stream-first');
    vi.useFakeTimers();
    try {
      delta('reply-1', '开头不会被吞掉。');
      expect(replies()).toMatchObject([{ turnId: first.turnId, terminal: null, payload: { text: '开头不会被吞掉。' } }]);
      const firstId = replies()[0].itemId;
      delta('reply-1', '\n\n# 标题');
      f.store.addHostItem(f.taskId, first.turnId, 'system_notice', { code: 'fixture', detail: 'unrelated refresh' });
      for (let i = 0; i < 80; i++) delta('reply-1', '字');
      await vi.advanceTimersByTimeAsync(250);
      expect(replies()).toMatchObject([{ itemId: firstId, terminal: null, payload: { text: '开头不会被吞掉。\n\n# 标题' + '字'.repeat(80) } }]);
      expect(replies()[0].revision).toBeLessThan(10); // no database write per token
      const checkpoints = f.db.prepare("SELECT payload FROM agent_events WHERE item_id=? ORDER BY seq").all(firstId) as { payload: string }[];
      expect(checkpoints.length).toBeGreaterThanOrEqual(2);
      expect(checkpoints.every(event => JSON.parse(event.payload).streamCheckpoint === true && !event.payload.includes('开头不会被吞掉'))).toBe(true);
      instance.emit({ type: 'item.completed', nativeItemId: 'reply-1', itemType: 'agentMessage',
        payload: { id: 'reply-1', type: 'agentMessage', text: '完整的最终正文。', phase: 'final_answer' } });
      delta('reply-1', '迟到正文');
      instance.emit({ type: 'turn.completed', nativeTurnId: 'nt-1', status: 'completed' });
      await vi.advanceTimersByTimeAsync(250);
      expect(replies()).toMatchObject([{ itemId: firstId, terminal: 'completed', payload: { text: '完整的最终正文。' } }]);
      const second = await submit('stream-second');
      delta('reply-2', '中断前的');
      delta('reply-2', '最后一段。');
      instance.emit({ type: 'turn.completed', nativeTurnId: 'nt-2', status: 'interrupted' });
      await vi.advanceTimersByTimeAsync(250);
      expect(replies()).toMatchObject([
        { itemId: firstId, terminal: 'completed' },
        { turnId: second.turnId, terminal: 'unconfirmed', payload: { text: '中断前的最后一段。' } },
      ]);
      const third = await submit('stream-third');
      delta('reply-3', '下一轮独立正文');
      instance.emit({ type: 'exit', code: 1, signal: null });
      await vi.advanceTimersByTimeAsync(250);
      expect(replies().at(-1)).toMatchObject({ turnId: third.turnId, terminal: 'unconfirmed', payload: { text: '下一轮独立正文' } });
    } finally { vi.useRealTimers(); await f.service.closeAll(); }
  });
  it('BUGFIX-B02 keeps old native completions in their own turn even when an item key is reused, and recovers a saved draft after a lost run', async () => {
    const f = setup(), run = await f.service.open(f.base), instance = f.instances[0];
    const first = await f.service.submit(run.runId, { text: 'one', clientInputId: 'one' });
    const delta = (nativeTurnId: string, text: string) => instance.emit({ type: 'message.delta', nativeItemId: 'same-item', nativeTurnId, text });
    const complete = (nativeTurnId: string, text: string) => instance.emit({ type: 'item.completed', nativeItemId: 'same-item', nativeTurnId,
      itemType: 'agentMessage', payload: { id: 'same-item', type: 'agentMessage', text } });
    delta('nt-1', 'first prefix');
    instance.emit({ type: 'turn.completed', nativeTurnId: 'nt-1', status: 'interrupted' });
    const second = await f.service.submit(run.runId, { text: 'two', clientInputId: 'two' });
    delta('nt-2', 'second prefix');
    delta('nt-1', 'wrong late text');
    complete('nt-1', 'first terminal received late');
    const replies = () => f.store.items(f.taskId).filter(item => item.type === 'assistant_message');
    expect(replies()).toMatchObject([
      { turnId: first.turnId, terminal: 'completed', payload: { text: 'first terminal received late' } },
      { turnId: second.turnId, terminal: null, payload: { text: 'second prefix' } },
    ]);
    f.store.recoverOrphanRuns('new-host-after-fixture-crash');
    expect(replies().at(-1)).toMatchObject({ turnId: second.turnId, terminal: 'unconfirmed', payload: { text: 'second prefix' } });
    expect(f.store.turn(second.turnId)?.status).toBe('unknown');
    await f.service.closeAll();
  });

  it('A59 binds early MCP failures and late hooks by native identity across two turns', async () => {
    const f = setup();
    const run = await f.service.open(f.base);
    const instance = f.instances[0];
    const mcp = (threadId: string, name: string, status: string, turnId?: string) => instance.emit({
      type: 'native', name: 'mcpServer/startupStatus/updated', payload: { threadId, name, status, turnId },
    });
    const start = async (clientInputId: string) => {
      const {turn} = f.store.acceptTurn({taskId:f.taskId, clientInputId, text:'test', sourceKind:'user'});
      await f.service.dispatch(run.runId, turn.turn_id, {clientInputId, text:'test', tier:'ask'});
      return turn.turn_id;
    };
    mcp('foreign', 'wrong-thread', 'failed');
    mcp('native-1', 'recovered', 'failed');
    mcp('native-1', 'recovered', 'ready');
    mcp('native-1', 'missing', 'failed');
    const first = await start('early-lifecycle');
    instance.emit({type:'turn.completed',nativeTurnId:'nt-1',status:'completed'});
    mcp('native-1', 'idle-failure', 'failed');
    const second = await start('late-lifecycle');
    mcp('native-1', 'missing', 'failed', 'nt-2');
    mcp('native-1', 'late-failure', 'failed', 'nt-1');
    instance.emit({type:'native',name:'hook/completed',payload:{threadId:'native-1',turnId:'nt-1',
      run:{id:'one',eventName:'stop',status:'stopped',entries:[{kind:'stop',text:'fixture reason'}]}}});
    const rows = (f.db.prepare("SELECT turn_id,payload_ref FROM agent_items WHERE type = 'system_notice' ORDER BY ordinal").all() as
      {turn_id:string|null;payload_ref:string}[]).map(row => ({turnId:row.turn_id, ...JSON.parse(row.payload_ref)}));
    expect(rows.map(row=>row.title)).not.toContain('MCP 启动 · wrong-thread');
    expect(rows.filter(row=>!row.diagnosticOnly)).toEqual([
      expect.objectContaining({turnId:first,title:'MCP 启动 · missing'}),
      expect.objectContaining({turnId:null,title:'MCP 启动 · idle-failure'}),
      expect.objectContaining({turnId:second,title:'MCP 启动 · missing'}),
      expect.objectContaining({turnId:first,title:'MCP 启动 · late-failure'}),
      expect.objectContaining({turnId:first,title:'钩子 · stop',detail:'fixture reason'}),
    ]);
  });

  it('A61 drains only the matching owned Agent run before a project application source switch', async () => {
    const f = setup();
    const run = await f.service.open(f.base);
    const hash = 'a'.repeat(64);
    const snapshot = {
      schema: 3, taskId: f.taskId, projectId: 'p1', createdAt: new Date().toISOString(),
      runner: 'codex', adapterBinding: { id: 'codex', version: '1.0.0', hash, projectionFormatVersion: 1, nativeToolNames: {} },
      native: { sessionId: null, stateRoot: '/h/.codex', cwd: '/w' },
      agentAtCreation: { version: '0.169.0', adapterRevision: 1 }, catalogGeneration: 'library',
      packages: [{
        appId: 'zentao', version: '1.0.0', packageHash: hash, hashAlgorithm: 'app-manifest-v1',
        hostApi: { min: 1, max: 1 }, dataApi: 1, runtimeHash: hash,
        toolContractMajors: {}, capabilityContractMajors: {}, skills: [], bindings: [], allowedOperations: [], entry: 'mcp',
      }],
      standardSkills: [], mcp: [], provenance: 'created',
    };
    const data = JSON.stringify({ kind: 'business', runId: run.runId, snapshot });
    f.db.prepare('UPDATE agent_capability_sessions SET snapshot_json=?, content_hash=? WHERE capability_session_id=(SELECT capability_session_id FROM capability_runs WHERE run_id=?)')
      .run(data, sha256(data), run.runId);
    const stop = vi.fn(async () => {});
    const task = { stop } as unknown as AgentTaskService;
    const processes: ProcessIdentityReader = { read: () => null, state: vi.fn(() => 'running' as const) };
    const foreign = applicationRunsForAgent(f.store, f.service, task, processes, 'another host');
    expect(await foreign.stopProject('p1', 'zentao')).toBe(false);
    expect(stop).not.toHaveBeenCalled();

    const policy = applicationRunsForAgent(f.store, f.service, task, processes, 'host-1');
    expect(policy.runningInProject('p1', 'mail')).toBe(0);
    expect(policy.runningInProject('p2', 'zentao')).toBe(0);
    expect(policy.runningInProject('p1', 'zentao')).toBe(1);
    expect(await policy.stopProject('p1', 'zentao')).toBe(true);
    expect(stop).toHaveBeenCalledExactlyOnceWith(f.taskId, false, run.runId);
    expect(processes.state).toHaveBeenCalledWith({ pid: 777, startedAt: 'darwin-proc-v1:777:1' });
    expect(policy.runningInProject('p1', 'zentao')).toBe(0);
    expect(f.instances[0].closed).toBe(true);
  });

  it.each([true, false])('A04 exposes startup cancellation to business admission only while opening (stop while opening=%s)', async stopWhileOpening => {
    const f = setup();
    let stopped = false;
    let releaseRegistration!: () => void;
    let registrationReached!: () => void;
    const gate = new Promise<void>(resolve => { releaseRegistration = resolve; });
    const reached = new Promise<void>(resolve => { registrationReached = resolve; });
    let startupCancelled!: () => boolean;
    const opened = f.service.open({
      ...f.base,
      startCancelled: () => stopped,
      integrate: async context => {
        startupCancelled = context.startupCancelled;
        return {
          beforeFork: async () => {},
          attached: async () => { registrationReached(); await gate; },
          exited: async () => {},
          cancelBeforeFork: async () => {},
        };
      },
    });
    const outcome = opened.catch(error => error);
    await reached;
    expect(startupCancelled()).toBe(false);
    if (stopWhileOpening) stopped = true;
    expect(startupCancelled()).toBe(stopWhileOpening);
    releaseRegistration();
    if (stopWhileOpening) {
      expect(await outcome).toMatchObject({ code: 'STATE' });
      expect(f.service.runForTask(f.taskId)).toBeUndefined();
    } else {
      const run = await opened;
      stopped = true;
      expect(startupCancelled()).toBe(false);
      expect(f.service.runForTask(f.taskId)?.runId).toBe(run.runId);
      await f.service.close(run.runId);
    }
  });

  it('A05 closes only old native nodes confirmed gone by their precise launch-group identity', async () => {
    const f = setup();
    const run = await f.service.open(f.base);
    const put = (nodeId: string, state: 'running' | 'completed') => f.instances[0].emit({ type: 'node.state', nodeId, nativeRunId: 'original', state });
    put('left-open', 'running');
    put('completed-earlier', 'completed');
    f.db.prepare("UPDATE capability_runs SET state='orphaned',error_code='HOST_INTERRUPTED' WHERE run_id=?").run(run.runId);
    const ownedGroup = vi.fn<NonNullable<ProcessIdentityReader['ownedGroup']>>();
    const restarted = new AgentRunService({ store: f.store, drivers: new Map(), processes: { read: () => null, state: () => 'unknown', ownedGroup },
      host: { instanceId: 'new-host', pid: process.pid, startedAt: null } });
    const incomplete = new AbortController();
    const row = (nodeId: string) => f.db.prepare('SELECT revision,terminal_state,payload_ref FROM agent_items WHERE node_id=?').get(nodeId);
    ownedGroup.mockImplementationOnce(() => { incomplete.abort(); return null; });
    await restarted.recoverPreviousNativeNodes(incomplete.signal);
    expect(row('left-open')).toMatchObject({ revision: 1, terminal_state: null });
    const signal = new AbortController().signal;
    ownedGroup.mockReturnValueOnce(null)
      .mockReturnValueOnce({ state: 'running', processes: [{ pid: 800, startedAt: 'different-child-birth' }] })
      .mockReturnValue({ state: 'stopped', processes: [] });
    const reconcile = vi.fn(async () => true).mockResolvedValueOnce(false);
    const recovered = restarted.recoverPreviousNativeNodes(signal, reconcile);
    const sameTaskRecovery = restarted.recoverPreviousNativeNodes(signal, reconcile, f.taskId);
    await restarted.recoverPreviousNativeNodes(signal, reconcile, 'other-task');
    expect(reconcile).not.toHaveBeenCalled();
    await Promise.all([recovered, sameTaskRecovery]);
    expect(reconcile.mock.calls).toEqual([[run.runId], [run.runId]]);
    expect(ownedGroup).toHaveBeenLastCalledWith({ pid: 777, startedAt: 'darwin-proc-v1:777:1' });
    expect(row('left-open')).toEqual({ revision: 2, terminal_state: 'failed',
      payload_ref: JSON.stringify({ state: 'interrupted', nativeRunId: 'original', reason: 'owner-restarted' }) });
    expect(row('completed-earlier')).toMatchObject({ revision: 1, terminal_state: 'completed' });
    await restarted.recoverPreviousNativeNodes(signal);
    expect(row('left-open')).toMatchObject({ revision: 2, terminal_state: 'failed' });
  });

  it('A15/A33: ordinary bindings keep the phase-3 identity, while a read role cannot resume a writable native binding', async () => {
    const f=setup(), hash=sha256(JSON.stringify({driver:f.base.driverId,profile:f.base.profileId,stateRoot:f.base.stateRoot,cwd:f.base.cwd,compatibility:f.base.compatibility}));
    const binding=f.store.createBinding({task_id:f.taskId,driver_id:f.base.driverId,profile_id:f.base.profileId,continuation_hash:hash,state_root:f.base.stateRoot,cwd_identity:f.base.cwd});
    f.store.freezeBinding(binding,{compatibility:f.base.compatibility,stateRoot:f.base.stateRoot,cwd:f.base.cwd});f.store.confirmNative(binding,'original-thread');
    const write=await f.service.open(f.base);expect(write.bindingId).toBe(binding);expect(f.instances[0].opened?.resumeNativeId).toBe('original-thread');await f.service.close(write.runId);
    const read=await f.service.open({...f.base,readOnly:true});expect(read.bindingId).not.toBe(binding);expect(f.instances[1].opened?.readOnly).toBe(true);await f.service.close(read.runId);
  });
  it('A04/A32: an integration failure before any native open has an explicit unforked drain receipt', async () => {
    const f=setup();await expect(f.service.open({...f.base,integrate:async()=>{throw Error('prepare failed before fork');}})).rejects.toThrow('prepare failed');
    const row=f.db.prepare('SELECT run_id,error_code,pid FROM capability_runs').get() as {run_id:string;error_code:string;pid:null};
    expect(row.error_code).toBe('OPEN_FAILED_UNFORKED');expect(row.pid).toBeNull();expect(await f.service.drainNativeGroup(row.run_id)).toBe(true);
  });
  it('新任务在同一事务写 tasks 与 agent_tasks，旧列表不受影响', () => {
    const { db, taskId } = setup();
    expect(db.prepare('SELECT runner,title FROM tasks WHERE id=?').get(taskId)).toEqual({ runner: 'codex', title: '新任务' });
    expect(db.prepare('SELECT mode,selection_revision FROM agent_tasks WHERE task_id=?').get(taskId)).toEqual({ mode: 'single', selection_revision: 1 });
    expect(db.prepare("SELECT event_type FROM agent_events WHERE task_id=?").all(taskId)).toEqual([{ event_type: 'task.created' }]);
  });

  it('打开运行：登记绑定、代次与本宿主 owner，原生 PID 只取自本宿主启动的进程', async () => {
    const { db, service, base, taskId } = setup();
    const h = await service.open(base);
    expect(h).toMatchObject({ taskId, generation: 1, driverId: 'codex-app-server', tier: 'ask' });
    const run = db.prepare('SELECT * FROM capability_runs WHERE run_id=?').get(h.runId) as any;
    expect(run).toMatchObject({ task_id: taskId, binding_id: h.bindingId, generation: 1, driver_id: 'codex-app-server', state: 'active', pid: 777, process_started_at: 'darwin-proc-v1:777:1', owner_instance_id: 'host-1', owner_pid: process.pid, binding_mode: 'run' });
    expect(run.launch_plan_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(db.prepare('SELECT native_id,native_confirmed_at IS NOT NULL AS c FROM agent_bindings WHERE binding_id=?').get(h.bindingId)).toEqual({ native_id: 'native-1', c: 1 });
    await expect(service.open(base)).rejects.toThrow('该任务已有运行中的执行器');
  });

  it('同一兼容身份再次打开恢复原生会话并升代次；兼容身份变化新建绑定', async () => {
    const { service, base, instances } = setup();
    const a = await service.open(base);
    await service.close(a.runId);
    const b = await service.open(base);
    expect(b.bindingId).toBe(a.bindingId);
    expect(b.generation).toBe(2);
    expect(instances[1].opened?.resumeNativeId).toBe('native-1');
    await service.close(b.runId);
    const c = await service.open({ ...base, compatibility: { extensions: false } });
    expect(c.bindingId).not.toBe(a.bindingId);
    expect(c.generation).toBe(1);
    expect(instances[2].opened?.resumeNativeId).toBeUndefined();
  });

  it('A62: 缺少可选协议方法时可以聊天，恢复旧绑定时保留原生会话身份', async () => {
    const { db, store, service, base, instances } = setup();
    const { capabilities } = evaluateCapabilities(base.driverId, base.executable.version, name => name !== 'resume' && name !== 'mcp');
    const input = { ...base, capabilities };
    const run = await service.open(input);
    await service.submit(run.runId, { clientInputId: 'basic-input', text: '基本对话' });
    expect(instances[0].turns).toEqual([expect.objectContaining({ text: '基本对话' })]);
    await service.close(run.runId);

    await expect(service.open(input)).rejects.toThrow('当前执行器不支持恢复原生会话');
    expect(instances).toHaveLength(1);
    expect(store.binding(run.bindingId)).toMatchObject({ native_id: 'native-1' });
    expect(db.prepare('SELECT run_id FROM capability_runs').all()).toEqual([{ run_id: run.runId }]);
  });

  it('预分配身份未确认前不恢复：只确认后才写入原生身份', async () => {
    const { service, base, instances, store } = setup();
    const svcDrivers = (service as any).deps.drivers as Map<DriverId, AgentDriver>;
    svcDrivers.set('claude-sdk', { id: 'claude-sdk', command: 'claude', create: () => { const i = new ScriptedInstance('claude-sdk'); i.confirmed = false; instances.push(i); return i; } });
    const h = await service.open({ ...base, driverId: 'claude-sdk', profileId: 'cc', tier: 'ask' });
    expect(store.binding(h.bindingId)).toMatchObject({ native_id: null, native_confirmed_at: null });
    instances[0].emit({ type: 'session', nativeId: 'sess-9' });
    expect(store.binding(h.bindingId)).toMatchObject({ native_id: 'sess-9' });
    expect(() => store.confirmNative(h.bindingId, 'other')).toThrow('绑定已确认为其他原生会话');
  });

  it('Claude 选帮我批准：降为请求批准并返回说明', async () => {
    const { service, base, instances } = setup();
    const h = await service.open({ ...base, driverId: 'claude-sdk', profileId: 'cc', tier: 'auto' });
    expect(h.tier).toBe('ask');
    expect(h.tierNotice).toContain('帮我批准不适用');
    expect(instances[0].opened?.tier).toBe('ask');
    await expect(service.open({ ...base, taskId: base.taskId, tier: 'edits' as never })).rejects.toThrow('不支持的权限档位');
  });

  it('提交输入：持久接受后派发，重复提交返回原收据', async () => {
    const { db, service, base, instances } = setup();
    const h = await service.open(base);
    const r1 = await service.submit(h.runId, { clientInputId: 'in-1', text: '你好' });
    expect(r1).toMatchObject({ duplicate: false, status: 'started', nativeTurnId: 'nt-1' });
    const r2 = await service.submit(h.runId, { clientInputId: 'in-1', text: '你好' });
    expect(r2).toMatchObject({ duplicate: true, turnId: r1.turnId });
    expect(instances[0].turns).toHaveLength(1);
    await expect(service.submit(h.runId, { clientInputId: 'in-2', text: '再来' })).rejects.toThrow('上一轮尚未结束');
    expect(db.prepare("SELECT status,error_code FROM agent_turns WHERE client_input_id='in-2'").get()).toEqual({ status: 'canceled', error_code: 'BUSY' });
    instances[0].emit({ type: 'item.completed', nativeItemId: 'm1', itemType: 'agentMessage', payload: { id: 'm1', type: 'agentMessage', text: '你好呀' } });
    instances[0].emit({ type: 'item.completed', nativeItemId: 'm1', itemType: 'agentMessage', payload: { id: 'm1', type: 'agentMessage', text: '你好呀！' } });
    instances[0].emit({ type: 'turn.completed', nativeTurnId: 'nt-1', status: 'completed' });
    expect(db.prepare('SELECT status,native_turn_id FROM agent_turns WHERE turn_id=?').get(r1.turnId)).toEqual({ status: 'completed', native_turn_id: 'nt-1' });
    expect(db.prepare('SELECT ordinal,revision,type,payload_ref FROM agent_items ORDER BY ordinal').all()).toEqual([
      { ordinal: 1, revision: 1, type: 'user_message', payload_ref: JSON.stringify({ text: '你好', sourceKind: 'user' }) },
      { ordinal: 2, revision: 1, type: 'user_message', payload_ref: JSON.stringify({ text: '再来', sourceKind: 'user' }) },
      { ordinal: 3, revision: 2, type: 'assistant_message', payload_ref: JSON.stringify({ text: '你好呀！', phase: null }) },
    ]);
    const seqs = (db.prepare('SELECT seq FROM agent_events ORDER BY seq').all() as { seq: number }[]).map(r => r.seq);
    expect(seqs).toEqual(seqs.map((_, i) => i + 1));
  });

  it('发送前协议拒绝记失败；超时或断开记未知且不自动重发（A16）', async () => {
    const { db, service, base, instances } = setup();
    const h = await service.open(base);
    instances[0].startError = new DriverError('REJECTED', 'turn/start: bad');
    await expect(service.submit(h.runId, { clientInputId: 'a', text: 'x' })).rejects.toThrow('bad');
    instances[0].startError = new DriverError('TIMEOUT', 'turn/start 超时');
    await expect(service.submit(h.runId, { clientInputId: 'b', text: 'y' })).rejects.toThrow('超时');
    expect(db.prepare('SELECT client_input_id,status,error_code FROM agent_turns ORDER BY accepted_at,rowid').all()).toEqual([
      { client_input_id: 'a', status: 'failed', error_code: 'REJECTED' },
      { client_input_id: 'b', status: 'unknown', error_code: 'TIMEOUT' },
    ]);
    // 同一 clientInputId 不会被当作新输入再次发送
    const again = await service.submit(h.runId, { clientInputId: 'b', text: 'y' });
    expect(again).toMatchObject({ duplicate: true, status: 'unknown' });
  });

  it('原生请求：按来源核对运行与代次，旧代次回应拒绝，运行结束请求退役', async () => {
    const { db, service, base, instances, taskId } = setup();
    const h = await service.open(base);
    await service.submit(h.runId, { clientInputId: 'a', text: 'x' });
    instances[0].emit({ type: 'request', requestKey: '7', kind: 'command_approval', payload: { method: 'item/commandExecution/requestApproval', params: { command: 'git commit' } } });
    const req = db.prepare('SELECT request_id,origin_json,status FROM agent_requests').get() as any;
    expect(JSON.parse(req.origin_json)).toMatchObject({ taskId, runId: h.runId, generation: 1, nativeRequest: '7' });
    await expect(service.respond(req.request_id, { taskId, runId: h.runId, generation: 2, revision: 1 }, { decision: 'accept' })).rejects.toThrow('已结束的运行');
    await expect(service.respond(req.request_id, { taskId, runId: h.runId, generation: 1, revision: 9 }, { decision: 'accept' })).rejects.toThrow('请求已更新');
    await service.respond(req.request_id, { taskId, runId: h.runId, generation: 1, revision: 1 }, { decision: 'accept' });
    expect(instances[0].responses).toEqual([['7', { decision: 'accept' }]]);
    expect(db.prepare('SELECT status FROM agent_requests').get()).toEqual({ status: 'resolved' });
    await expect(service.respond(req.request_id, { taskId, runId: h.runId, generation: 1, revision: 1 }, { decision: 'accept' })).rejects.toThrow('请求已结束');
    // 第二个请求在运行退出时退役，进行中的回合记未知
    instances[0].emit({ type: 'request', requestKey: '8', kind: 'file_approval', payload: {} });
    instances[0].emit({ type: 'exit', code: 1, signal: null });
    expect(db.prepare("SELECT status FROM agent_requests WHERE json_extract(origin_json,'$.nativeRequest')='8'").get()).toEqual({ status: 'retired' });
    expect(db.prepare("SELECT state,error_code FROM capability_runs WHERE run_id=?").get(h.runId)).toEqual({ state: 'failed', error_code: 'EXIT_1' });
    expect(db.prepare("SELECT status,error_code FROM agent_turns").get()).toEqual({ status: 'unknown', error_code: 'RUN_ENDED' });
  });

  it('A11 forwards a Codex form answer to the native session without persisting the secret field', async () => {
    const { db, service, base, instances, taskId } = setup();
    const run = await service.open(base);
    await service.submit(run.runId, { clientInputId: 'form', text: 'Ask me' });
    instances[0].emit({ type: 'request', requestKey: 'form', kind: 'user_input', payload: {
      method: 'item/tool/requestUserInput', params: { questions: [{ id: 'plain' }, { id: 'secret', isSecret: true }] },
    } });
    const { request_id } = db.prepare('SELECT request_id FROM agent_requests').get() as { request_id: string };
    const result = { answers: { plain: { answers: ['ordinary answer'] }, secret: { answers: ['synthetic-secret'] } } };
    await service.respond(request_id, { taskId, runId: run.runId, generation: 1, revision: 1 }, result);
    expect(instances[0].responses).toEqual([['form', result]]);
    const row = db.prepare('SELECT status,decision_ref FROM agent_requests').get() as { status: string; decision_ref: string };
    expect(row.status).toBe('resolved');
    expect(row.decision_ref).toContain('ordinary answer');
    expect(row.decision_ref).not.toContain('synthetic-secret');
    expect(db.serialize().includes(Buffer.from('synthetic-secret'))).toBe(false);
  });

  it('宿主回应期间原生侧发出的结束通知不把请求记成退役', async () => {
    const { db, service, base, instances, taskId } = setup();
    const h = await service.open(base);
    await service.submit(h.runId, { clientInputId: 'a', text: 'x' });
    instances[0].respond = async (k: string) => { instances[0].emit({ type: 'request.resolved', requestKey: k }); };
    instances[0].emit({ type: 'request', requestKey: '5', kind: 'command_approval', payload: {} });
    const { request_id } = db.prepare('SELECT request_id FROM agent_requests').get() as { request_id: string };
    await service.respond(request_id, { taskId, runId: h.runId, generation: 1, revision: 1 }, { decision: 'decline' });
    expect(db.prepare('SELECT status,decision_ref FROM agent_requests').get()).toEqual({ status: 'resolved', decision_ref: JSON.stringify({ decision: 'decline' }) });
  });

  it('回合结束时本回合挂起的原生请求退役；原生自行结束的请求不算用户回应', async () => {
    const { db, service, base, instances } = setup();
    const h = await service.open(base);
    await service.submit(h.runId, { clientInputId: 'a', text: 'x' });
    instances[0].emit({ type: 'request', requestKey: '1', kind: 'command_approval', payload: {} });
    instances[0].emit({ type: 'request', requestKey: '2', kind: 'command_approval', payload: {} });
    instances[0].emit({ type: 'request.resolved', requestKey: '1' });
    instances[0].emit({ type: 'turn.completed', nativeTurnId: 'nt-1', status: 'interrupted' });
    expect(db.prepare("SELECT json_extract(origin_json,'$.nativeRequest') AS k,status FROM agent_requests ORDER BY k").all()).toEqual([{ k: '1', status: 'retired' }, { k: '2', status: 'retired' }]);
  });

  it.each(['completed', 'interrupted', 'failed', 'exit', 'restart'] as const)(
    'A60 settles foreground tools without a native outcome when the turn ends (%s)', async ending => {
      const { db, store, service, base, instances, taskId } = setup();
      const run = await service.open(base);
      const native = instances[0];
      await service.submit(run.runId, { clientInputId: 'a60-turn', text: '开始' });
      const turn = store.turnByClientInput(taskId, 'a60-turn')!;
      const start = (item: object) => native.emit({ type: 'native', name: 'item/started', payload: { turnId: 'nt-1', item } });
      start({ id: 'foreground', type: 'commandExecution', command: 'ls', aggregatedOutput: 'partial' });
      start({ id: 'mcp', type: 'mcpToolCall', tool: 'inspect' });
      native.emit({ type: 'item.completed', nativeItemId: 'done', itemType: 'commandExecution', payload: { id: 'done', type: 'commandExecution', command: 'pwd', status: 'completed', exitCode: 0 } });
      native.emit({ type: 'node.state', nodeId: 'background', state: 'running' });
      native.emit({ type: 'request', requestKey: 'approval', kind: 'command_approval', payload: {} });
      const request = store.requestByNative(run.runId, 'approval') as { request_id: string };
      const before = store.items(taskId).find(i => i.payload.command === 'ls')!;
      expect(before).toMatchObject({ terminal: null, payload: { status: 'running', output: 'partial' } });
      const changes: unknown[] = [];
      store.subscribe(event => { if (event.itemId === before.itemId) changes.push(event); });

      if (ending === 'exit') native.emit({ type: 'exit', code: 1, signal: null });
      else if (ending === 'restart') store.recoverOrphanRuns('host-after-crash');
      else native.emit({ type: 'turn.completed', nativeTurnId: 'nt-1', status: ending });

      expect(store.turn(turn.turn_id)?.status).toBe(ending === 'exit' || ending === 'restart' ? 'unknown' : ending);
      expect(store.request(request.request_id)?.status).toBe('retired');
      expect(store.items(taskId)).toEqual(expect.arrayContaining([
        expect.objectContaining({ itemId: before.itemId, terminal: 'unconfirmed', payload: before.payload }),
        expect.objectContaining({ type: 'tool_call', terminal: 'unconfirmed' }),
        expect.objectContaining({ terminal: 'completed', payload: expect.objectContaining({ command: 'pwd', exitCode: 0 }) }),
      ]));
      expect(changes).toEqual([expect.objectContaining({ type: 'item.updated', itemId: before.itemId })]);
      if (ending === 'exit') return; // The original native group has exited.
      expect(db.prepare("SELECT terminal_state FROM agent_items WHERE node_id='background'").get()).toEqual({ terminal_state: null });
      if (ending === 'restart') return; // Detached node recovery waits for verified process exit.

      start({ id: 'foreground', type: 'commandExecution', command: 'ls' });
      expect(store.items(taskId).find(i => i.itemId === before.itemId)).toMatchObject({ terminal: 'unconfirmed', payload: before.payload });
      native.emit({ type: 'item.completed', nativeItemId: 'foreground', itemType: 'commandExecution', payload: { id: 'foreground', type: 'commandExecution', command: 'ls', status: 'completed', exitCode: 0 } });
      expect(store.items(taskId).find(i => i.itemId === before.itemId)).toMatchObject({ terminal: 'completed', payload: { exitCode: 0 } });
    },
  );

  it('A60 repairs a legacy terminal turn without changing or deleting its tool artifact', async () => {
    const { db, service, base, taskId } = setup();
    const run = await service.open(base);
    await service.submit(run.runId, { clientInputId: 'legacy-tool', text: '开始' });
    const dir = mkdtempSync(join(tmpdir(), 'agent-terminal-item-'));
    try {
      const store = new AgentStore(db, { artifactDir: dir });
      const turn = store.turnByClientInput(taskId, 'legacy-tool')!;
      const payload = { name: 'inspect', status: 'running', output: '原文'.repeat(200_000) };
      const itemId = store.upsertItem({ taskId, turnId: turn.turn_id, runId: run.runId,
        nativeKey: 'legacy', type: 'tool_call', payload });
      const before = store.itemById(taskId, itemId)!;
      expect(JSON.parse(before.payloadJson)).toHaveProperty('artifact.file');
      db.prepare("UPDATE agent_turns SET status='interrupted' WHERE turn_id=?").run(turn.turn_id);

      store.recoverOrphanRuns('host-1');

      expect(store.items(taskId).find(i => i.itemId === itemId)).toMatchObject({ terminal: 'unconfirmed' });
      expect(store.itemById(taskId, itemId)).toEqual(before);
      expect(store.readItemBody(taskId, itemId)).toEqual({ revision: before.revision, text: JSON.stringify(payload) });
      const watermark = store.watermark(taskId);
      store.recoverOrphanRuns('host-1');
      expect(store.watermark(taskId)).toBe(watermark);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it.each(['completed', 'forced'] as const)('父回合停止后，继续等待原生子收口或由用户强制停止（%s）', async childEnd => {
    const { store, service, base, instances } = setup();
    const h = await service.open(base);
    const native = instances[0];
    await service.submit(h.runId, { clientInputId: 'parent-input', text: '开始' });
    native.emit({ type: 'node.state', nodeId: 'active-child', state: 'running' });
    await service.interrupt(h.runId, true);
    const stop = service.stopProgress(base.taskId)!;
    native.emit({ type: 'turn.completed', nativeTurnId: 'nt-1', status: 'interrupted' });
    expect(service.stopProgress(base.taskId)).toEqual(stop);
    expect(service.nativeBusy(h.runId)).toBe(true);
    expect(native.closed).toBe(false);
    if (childEnd === 'completed') {
      native.emit({ type: 'node.state', nodeId: 'active-child', state: 'completed' });
      expect(service.stopProgress(base.taskId)).toBeNull();
      expect(native.closed).toBe(false);
      return;
    }
    const clock = vi.spyOn(Date, 'now');
    try {
      clock.mockReturnValue(stop.forceAt - 1);
      await expect(service.forceStop(base.taskId, h.runId, stop.requestedAt)).rejects.toThrow('仍在等待原生响应');
      clock.mockReturnValue(stop.forceAt);
      expect(native.closed).toBe(false);
      await service.forceStop(base.taskId, h.runId, stop.requestedAt);
      expect(native.closed).toBe(true);
      expect(store.run(h.runId)?.state).toBe('stopped');
      expect(service.stopProgress(base.taskId)).toBeNull();
    } finally {
      clock.mockRestore();
    }
  });

  it('正常关闭：运行记 stopped；打开失败记 failed 且不留在线运行', async () => {
    const { db, service, base, instances } = setup();
    const h = await service.open(base);
    await service.close(h.runId);
    expect(instances[0].closed).toBe(true);
    expect(db.prepare('SELECT state,error_code,ended_at IS NOT NULL AS e FROM capability_runs WHERE run_id=?').get(h.runId)).toEqual({ state: 'stopped', error_code: null, e: 1 });
    const drivers = (service as any).deps.drivers as Map<DriverId, AgentDriver>;
    drivers.set('codex-app-server', { id: 'codex-app-server', command: 'codex', create: () => { const i = new ScriptedInstance('codex-app-server'); i.open = async () => { throw new DriverError('EXITED', '无法启动 Codex'); }; return i; } });
    await expect(service.open(base)).rejects.toThrow('无法启动 Codex');
    expect(db.prepare("SELECT state,error_code FROM capability_runs WHERE generation=2").get()).toEqual({ state: 'failed', error_code: 'EXITED' });
    expect(service.active(h.runId)).toBeUndefined();
  });

  it('NR02：打开失败但原生进程已启动且未退出时保留占用，不准同任务新开运行', async () => {
    const { db, service, base } = setup();
    const drivers = (service as any).deps.drivers as Map<DriverId, AgentDriver>;
    drivers.set('codex-app-server', { id: 'codex-app-server', command: 'codex', create: () => { const i = new ScriptedInstance('codex-app-server'); i.open = async () => { i.emit({ type: 'process', pid: 555 }); throw new DriverError('PROTOCOL', 'thread 响应缺少 id'); }; i.close = async () => {}; return i; } });
    await expect(service.open(base)).rejects.toThrow('thread 响应缺少 id');
    expect(db.prepare('SELECT state FROM capability_runs').get()).toEqual({ state: 'stopping' });
    await expect(service.open(base)).rejects.toThrow('上一运行仍在退出');
  });

  it('已归档任务与旧任务不能打开运行', async () => {
    const { db, service, base } = setup();
    db.prepare("UPDATE agent_tasks SET archived_at='2026-11-17' WHERE task_id=?").run(base.taskId);
    await expect(service.open(base)).rejects.toThrow('任务已归档');
    db.exec("INSERT INTO tasks(id,cwd,runner,title,created_at,updated_at) VALUES('legacy','/w','claude','旧任务',1,1)");
    await expect(service.open({ ...base, taskId: 'legacy' })).rejects.toThrow('不是新任务');
  });
});

describe('DEV-04B AgentRunService managed transport (scripted native driver only)',()=>{
  const spec=compileManagedContext({soul:'fixture core',scope:'scope',sop:'sop',common:'rules'});
  const capability:ManagedContextCapability={proofId:'synthetic',proofDigest:sha256('synthetic'),driverId:'codex-app-server',executableDigest:sha256('executable'),version:'0.169.0',
    configurationDigest:sha256('config'),channel:'developer-instructions',continuity:'native-persistent',staticProof:sha256('role'),manualCompressionProof:sha256('manual'),automaticCompressionProof:sha256('auto'),
    currentReadProof:sha256('read'),effectBoundaryProof:sha256('effect'),frozenRestoreProof:sha256('restore'),notification:{kind:'none'}};
  it('keeps managed role distinct from ordinary native history and requires host dispatch receipt',async()=>{
    const f=setup();const ordinary=await f.service.open(f.base);await f.service.close(ordinary.runId);
    const run=await f.service.open({...f.base,managedContext:{spec,capability}});
    try{
      expect(run.bindingId).not.toBe(ordinary.bindingId);
      expect(f.instances.at(-1)?.opened?.managedContext?.roleBundleDigest).toBe(spec.roleBundleDigest);
      const queued=f.store.acceptTurn({taskId:f.taskId,clientInputId:'host-test',text:'read fixed current context',sourceKind:'system'});
      const input={clientInputId:'host-test',text:'read fixed current context'};
      await expect(f.service.dispatch(run.runId,queued.turn.turn_id,input)).rejects.toThrow('原宿主准入');
      await expect(f.service.dispatch(run.runId,queued.turn.turn_id,{...input,context:'not static'},async()=>true)).rejects.toThrow('历史');
      expect(f.instances.at(-1)?.turns).toHaveLength(0);
      expect(await f.service.dispatch(run.runId,queued.turn.turn_id,input,async()=>false)).toBeNull();
      expect(f.instances.at(-1)?.turns).toHaveLength(0);
      expect(await f.service.dispatch(run.runId,queued.turn.turn_id,input,async()=>true)).toMatchObject({nativeTurnId:'nt-1'});
    }finally{await f.service.close(run.runId);}
  });
  it('rejects unverified native version and incompatible actual role channel',async()=>{
    const f=setup();
    await expect(f.service.open({...f.base,managedContext:{spec,capability:{...capability,version:'other-version'}}})).rejects.toThrow('能力凭据');
    expect(f.instances).toHaveLength(0);
    await expect(f.service.open({...f.base,managedContext:{spec,capability:{...capability,channel:'session-system-append'}}})).rejects.toThrow('通道');
  });
  it('R35/A094 a fourth independent registered fixture adapter declares its actual tier and common context; no vendor fallback or undeclared grant',async()=>{
    const f=setup(),id='independent-text-fixture' as DriverId,instances:ScriptedInstance[]=[];
    const declared={...evaluateCapabilities('codex-app-server','0.169.0').capabilities};
    const make=(permissions:boolean)=>new AgentRunService({store:f.store,drivers:new Map([[id,{id,command:'fixture-only',
      ...(permissions?{permissions:{supportedTiers:['ask'] as const},capabilities:()=>declared}:{}),
      create:()=>{const i=new ScriptedInstance(id);instances.push(i);return i;}}]]),
      processes:{read:pid=>({pid,startedAt:'fixture-native-process'}),state:()=> 'running'},host:{instanceId:'fixture-host',pid:process.pid,startedAt:null}});
    const taskId=f.store.createTask({projectId:'p1',dirId:null,cwd:'/fixture',title:'Independent fixture',selection:{driverId:id,profileId:'fixture-profile',tier:'ask'}});
    const input={...f.base,taskId,driverId:id,profileId:'fixture-profile',executable:{path:'/fixture/driver',version:'1.0.0'},cwd:'/fixture',
      managedContext:{spec,capability:{...capability,driverId:id,version:'1.0.0'}}};
    await expect(make(false).open(input)).rejects.toThrow('权限档位');expect(instances).toHaveLength(0);
    const service=make(true);await expect(service.open({...input,tier:'full'})).rejects.toThrow('权限档位');expect(instances).toHaveLength(0);
    const run=await service.open(input);
    try{
      expect(run.driverId).toBe(id);expect(f.store.task(taskId)?.selection_json).toContain(id);
      expect(service.active(run.runId)?.managedContext?.transport?.roleBundleDigest).toBe(spec.roleBundleDigest);
      const turn=f.store.acceptTurn({taskId,clientInputId:'fixture-current',text:'read current contract',sourceKind:'system'});
      await expect(service.dispatch(run.runId,turn.turn.turn_id,{clientInputId:'fixture-current',text:'read current contract'})).rejects.toThrow('原宿主准入');
      expect(await service.dispatch(run.runId,turn.turn.turn_id,{clientInputId:'fixture-current',text:'read current contract'},async()=>true)).toMatchObject({nativeTurnId:'nt-1'});
    }finally{await service.close(run.runId);}
  });

});

it.each([['native-persistent',true],['native-persistent',false],['controlled-reload',true],['controlled-reload',false]] as const)('M17-A094 independent fourth registered runtime + current MD %s notice=%s',async(continuity,verified)=>{
  const f=setup(),{DRIVERS}=await import('./registry'),{ManagedContextController}=await import('./managed-context'),{readFileSync,writeFileSync}=await import('node:fs');
  type Identity=import('./managed-context').ManagedContextIdentity;
  type Capabilities=Record<import('./capabilities').CapabilityName,import('./capabilities').CapabilityResult>;
  const id='formal-independent-fourth' as unknown as DriverId;
  const root=mkdtempSync(join(tmpdir(),'wy-fourth-formal-'));
  const executablePath=join(root,'inert-fixture-adapter-marker');writeFileSync(executablePath,'independent scripted adapter; not executed');
  const executable={path:executablePath,version:'1.0.0'},exeDigest=sha256(readFileSync(executablePath));
  const spec=compileManagedContext({soul:'frozen fixture role',scope:'current work only',sop:'use fixed entry',common:'actual authority only'});
  const cap:ManagedContextCapability={proofId:'fourth-declaration-fixture',proofDigest:sha256('synthetic independent proof'),driverId:id,executableDigest:exeDigest,version:executable.version,
    configurationDigest:sha256('fixed configuration'),channel:'verified-native-channel',continuity,staticProof:sha256('static'),manualCompressionProof:sha256('fixture manual'),automaticCompressionProof:sha256('fixture auto'),currentReadProof:sha256('current'),effectBoundaryProof:sha256('gate'),frozenRestoreProof:sha256('fixture restore'),notification:verified?{kind:'verified',evidence:sha256('fixture notice')}:{kind:'none'}};
  const independent=(available:boolean):Capabilities=>({basic:available?{state:'enabled'}:{state:'disabled',reason:'probe-unavailable'},resume:available?{state:'enabled'}:{state:'disabled',reason:'probe-unavailable'},mcp:{state:'enabled'},skills:{state:'disabled',reason:'not-declared'},nativeSubagents:{state:'disabled',reason:'not-declared'},steer:{state:'disabled',reason:'not-declared'},approvalsReviewer:{state:'disabled',reason:'not-declared'},goal:{state:'disabled',reason:'not-declared'},plan:{state:'disabled',reason:'not-declared'}});
  class ScriptedFourth extends ScriptedInstance{
    commandCalls:string[]=[];spontaneousCompactions=0;
    constructor(){super(id);}
    override async open(o:DriverOpenOptions){const opened=await super.open(o);return {...opened,...(o.managedContext?{managedContextTransport:describeManagedTransport(o.managedContext,'verified-native-channel','request-accepted')}: {})};}
    async command(name:'compact'|'review'){this.commandCalls.push(name);}
    compactFromFixture(){this.spontaneousCompactions++;if(verified)this.emit({type:'native',name:'fixture.independent-compact',payload:{receipt:'notice-'+this.spontaneousCompactions}});}
  }
  const instances:ScriptedFourth[]=[];let probes=0;
  const adapter:AgentDriver={id,command:'fixture-only',permissions:{supportedTiers:['ask']},capabilities:actual=>{probes++;return independent(actual.path===executablePath&&actual.version===executable.version&&sha256(readFileSync(actual.path))===exeDigest);},create(){const inst=new ScriptedFourth();instances.push(inst);return inst;}};
  const registry=new Map(DRIVERS);registry.set(id,adapter);expect(registry.get(id)).toBe(adapter);
  const host={instanceId:'independent-fixture-host',pid:process.pid,startedAt:null},processes:ProcessIdentityReader={read:pid=>({pid,startedAt:'synthetic-fixture-birth'}),state:()=> 'running'};
  const service=new AgentRunService({store:f.store,drivers:registry,processes,host});
  const taskId=f.store.createTask({projectId:'p1',dirId:null,cwd:root,title:'Fourth registered structural Work',selection:{driverId:id,profileId:'fixture-profile',tier:'ask'}});
  const input={...f.base,taskId,driverId:id,profileId:'fixture-profile',executable,cwd:root,stateRoot:join(root,'fixture-state'),model:'fixed-fixture-model',compatibility:{frozen:true},managedContext:{spec,capability:cap}};
  const undeclaredRegistry=new Map(DRIVERS);undeclaredRegistry.set(id,{id,command:'undeclared-fixture',create:adapter.create});
  const undeclared=new AgentRunService({store:f.store,drivers:undeclaredRegistry,processes,host});
  let unsubscribe:undefined|(()=>void);
  try{
    await expect(undeclared.open(input)).rejects.toThrow('权限档位');expect(instances).toHaveLength(0);
    await expect(service.open({...input,tier:'full'})).rejects.toThrow('权限档位');expect(instances).toHaveLength(0);
    const noCoreRegistry=new Map(registry);noCoreRegistry.set(id,{...adapter,capabilities:()=>independent(false)});
    const noCore=new AgentRunService({store:f.store,drivers:noCoreRegistry,processes,host});await expect(noCore.open(input)).rejects.toThrow('核心协议');expect(instances).toHaveLength(0);
    const r=await service.open(input);expect(r.driverId).toBe(id);expect(instances).toHaveLength(1);expect(probes).toBe(1);
    expect(service.active(r.runId)?.managedContext?.transport).toMatchObject({roleBundleDigest:spec.roleBundleDigest,channel:'verified-native-channel',payloadDigest:spec.payloadDigest});
    expect(instances[0].opened?.managedContext).toEqual(spec);
    const nativeId=f.store.binding(r.bindingId)?.native_id;expect(nativeId).toBeTruthy();
    const first=f.store.acceptTurn({taskId,clientInputId:'managed-one',text:'use fixed current contract fixture',sourceKind:'system'}).turn;
    await expect(service.dispatch(r.runId,first.turn_id,{clientInputId:first.client_input_id,text:'current'})).rejects.toThrow('原宿主准入');
    expect(instances[0].turns).toHaveLength(0);await service.dispatch(r.runId,first.turn_id,{clientInputId:first.client_input_id,text:'current'},async()=>true);
    const identity=(run:typeof r,turnId:string):Identity=>({taskId:run.taskId,runId:run.runId,bindingId:run.bindingId,generation:run.generation,nativeSessionId:f.store.binding(run.bindingId)!.native_id!,turnId,nativeTurnId:f.store.turn(turnId)!.native_turn_id!});
    const activeIdentity=identity(r,first.turn_id),docFile=join(root,'current.md'),inputFile=join(root,'input.md');
    writeFileSync(docFile,'# current contract h1');writeFileSync(inputFile,'x'.repeat(40000));let allowed=true,currentIdentity=activeIdentity;
    const matches=(raw:Identity)=>{const live=service.active(raw.runId);return !!live&&live.runId===currentIdentity.runId&&live.bindingId===raw.bindingId&&live.generation===raw.generation&&live.turnId===raw.turnId&&f.store.turn(raw.turnId)?.native_turn_id===raw.nativeTurnId&&f.store.binding(raw.bindingId)?.native_id===raw.nativeSessionId;};
    const controller=new ManagedContextController(f.store,{staticRole:()=>spec,capability(raw){return matches(raw)?cap:null;},transport(raw){return matches(raw)?service.active(raw.runId)?.managedContext?.transport:undefined;},
      current(){const markdown=readFileSync(docFile,'utf8'),bytes=readFileSync(inputFile);return {ref:'fixed-current-fixture',digest:sha256(markdown),markdown,inputs:[{ref:'fixture-input',digest:sha256(bytes),mime:'text/plain'}]};},
      readInput(_raw,ref){const bytes=readFileSync(inputFile);return {ref,digest:sha256(bytes),mime:'text/plain',bytes};},authorize:raw=>matches(raw)&&allowed});
    let noticeCount=0;
    unsubscribe=service.onLive(e=>{if(e.runId===currentIdentity.runId&&e.event.type==='native'&&e.event.name==='fixture.independent-compact'){
      noticeCount++;expect(controller.invalidate(currentIdentity,'known-native-event','fixture-fourth-verified-event-'+noticeCount)).toBe(true);
    }});
    const readAll=(raw:Identity)=>{const d=controller.readCurrent(raw),head=controller.readInput(raw,'fixture-input');expect(head.nextOffset).toBeTruthy();const tail=controller.readInput(raw,'fixture-input',head.nextOffset!);expect(tail.nextOffset).toBeNull();expect(Buffer.concat([Buffer.from(head.base64,'base64'),Buffer.from(tail.base64,'base64')]).equals(readFileSync(inputFile))).toBe(true);return d;};
    const d1=readAll(activeIdentity);instances[0].compactFromFixture();expect(instances[0].spontaneousCompactions).toBe(1);expect(noticeCount).toBe(verified?1:0);
    if(verified)expect(()=>controller.beforeEffect(activeIdentity,'submit')).toThrow('重新读取');
    else expect(controller.invalidate(activeIdentity,'known-native-event','no-verified-notice')).toBe(false);
    controller.readCurrent(activeIdentity);expect(()=>controller.beforeEffect(activeIdentity,'submit')).toThrow('尚未实际读取');
    readAll(activeIdentity);allowed=false;expect(()=>controller.beforeEffect(activeIdentity,'submit')).toThrow('授权');allowed=true;
    const effectTask=f.store.createTask({projectId:'p1',dirId:null,cwd:root,title:'Local original receipt ledger',selection:{driverId:id,profileId:'fixture-profile',tier:'ask'}}),op={taskId:effectTask,clientInputId:'original-safe-business-key',text:'exact harmless fixture operation',sourceKind:'system' as const};
    readAll(activeIdentity);const original=await controller.withEffect(activeIdentity,'submit',async()=>f.store.acceptTurn(op));expect(original.duplicate).toBe(false);
    readAll(activeIdentity);writeFileSync(docFile,'# current contract h2');
    expect(()=>controller.beforeEffect(activeIdentity,'submit')).toThrow('重新读取');const d2=readAll(activeIdentity);expect(d2.digest).not.toBe(d1.digest);
    const replay=await controller.withEffect(activeIdentity,'submit',async()=>f.store.acceptTurn(op));expect(replay.duplicate).toBe(true);expect(replay.turn.turn_id).toBe(original.turn.turn_id);
    instances[0].emit({type:'turn.completed',nativeTurnId:activeIdentity.nativeTurnId,status:'completed'});await service.close(r.runId);
    expect(service.active(r.runId)).toBeUndefined();expect(()=>controller.readCurrent(activeIdentity)).toThrow();
    const resumed=await service.open(input);expect(resumed.bindingId).toBe(r.bindingId);expect(resumed.generation).toBe(r.generation+1);expect(probes).toBe(2);
    expect(instances[1].opened?.resumeNativeId).toBe(nativeId);expect(instances[1].opened?.managedContext).toEqual(spec);expect(instances[1].opened?.model).toBe('fixed-fixture-model');
    expect(f.store.binding(resumed.bindingId)?.native_id).toBe(nativeId);expect(service.active(resumed.runId)?.managedContext?.transport?.roleBundleDigest).toBe(spec.roleBundleDigest);
    const newTurn=f.store.acceptTurn({taskId,clientInputId:'managed-two',text:'continue fixture current contract',sourceKind:'system'}).turn;await service.dispatch(resumed.runId,newTurn.turn_id,{clientInputId:newTurn.client_input_id,text:'current'},async()=>true);
    currentIdentity=identity(resumed,newTurn.turn_id);expect(()=>controller.beforeEffect(currentIdentity,'submit')).toThrow('重新读取');expect(readAll(currentIdentity).digest).toBe(d2.digest);
    const again=await controller.withEffect(currentIdentity,'submit',async()=>f.store.acceptTurn(op));expect(again.duplicate).toBe(true);
    expect(f.db.prepare('SELECT count(*) FROM agent_turns WHERE task_id=? AND client_input_id=?').pluck().get(effectTask,op.clientInputId)).toBe(1);
    expect(instances.flatMap(i=>i.commandCalls)).toEqual([]);expect(instances.every(i=>!i.opened?.managedContext?.instructions.includes('current contract h1')&&!i.opened?.managedContext?.instructions.includes('current contract h2'))).toBe(true);
    const transportRows=(f.db.prepare("SELECT payload FROM agent_events WHERE task_id=? AND event_type='managed_context.transport' ORDER BY seq").pluck().all(taskId) as string[]).map(v=>JSON.parse(v));
    expect(transportRows).toHaveLength(2);expect(transportRows.map(v=>[v.runId,v.generation,v.transport.roleBundleDigest])).toEqual([[r.runId,r.generation,spec.roleBundleDigest],[resumed.runId,resumed.generation,spec.roleBundleDigest]]);
    const receiptRows=(f.db.prepare("SELECT payload FROM agent_events WHERE task_id=? AND event_type='managed_context.receipt' ORDER BY seq").pluck().all(taskId) as string[]).map(v=>JSON.parse(v));
    expect(receiptRows.every(v=>v.contextEpoch===undefined)).toBe(true);expect(receiptRows.filter(v=>v.source==='invalidated')).toHaveLength(verified?1:0);
    instances[1].emit({type:'turn.completed',nativeTurnId:currentIdentity.nativeTurnId,status:'completed'});await service.close(resumed.runId);
    // Ordinary fourth path is still a normal registered task and has no
    // managed payload nor the managed beforeNative callback requirement.
    const normalTask=f.store.createTask({projectId:'p1',dirId:null,cwd:root,title:'Ordinary independent fixture',selection:{driverId:id,profileId:'fixture-profile',tier:'ask'}});
    const ordinary=await service.open({...input,taskId:normalTask,managedContext:undefined});expect(service.active(ordinary.runId)?.managedContext).toBeUndefined();expect(instances[2].opened?.managedContext).toBeUndefined();
    const ordinaryTurn=f.store.acceptTurn({taskId:normalTask,clientInputId:'ordinary-original',text:'ordinary',sourceKind:'user'}).turn;
    await service.dispatch(ordinary.runId,ordinaryTurn.turn_id,{clientInputId:ordinaryTurn.client_input_id,text:'ordinary'});expect(instances[2].turns).toHaveLength(1);
    console.info('M17-A094-replay-data',JSON.stringify({driver:id,declaredTiers:adapter.permissions?.supportedTiers,continuity,verified,probes,run:r.runId,restoredRun:resumed.runId,binding:r.bindingId,generation:[r.generation,resumed.generation],transportRows,receiptSources:receiptRows.map(v=>v.source),originalBusinessEffectRows:1,hostCompactCalls:0,frontier:'actual SQLite and AgentRunService with scripted fourth adapter/explicit synthetic event/effect authority; never external native'}));
  }finally{unsubscribe?.();await service.closeAll();await undeclared.closeAll();rmSync(root,{recursive:true,force:true});}
});

// Fourth fixture absent proof and ambiguous native reply exercise the same
// common Host path, without inventing or replaying a real native operation.
it('M17-A094 independent registered fourth preserves unknown original receipt and missing proof refuses launch',async()=>{
  const f=setup(),{DRIVERS}=await import('./registry'),id='fourth-unknown-receipt-fixture' as unknown as DriverId;
  const digest=sha256('synthetic fourth local fixture'),spec=compileManagedContext({soul:'fixed',scope:'allow one local fixture',sop:'read current entrance',common:'no duplicate'});
  const capability:ManagedContextCapability={proofId:'fixture-only',proofDigest:digest,driverId:id,executableDigest:digest,version:'1.0.0',configurationDigest:digest,channel:'developer-instructions',continuity:'native-persistent',staticProof:digest,manualCompressionProof:digest,automaticCompressionProof:digest,currentReadProof:digest,effectBoundaryProof:digest,frozenRestoreProof:digest,notification:{kind:'none'}};
  let issueCount=0,creates=0;
  class UnknownFourth extends ScriptedInstance{constructor(){super(id);}override async startTurn(_input:TurnInput){issueCount++;throw new DriverError('TIMEOUT','controlled fixture original delivery unknown');return {nativeTurnId:'unreachable'};}}
  const adapter:AgentDriver={id,command:'fixture-only',permissions:{supportedTiers:['ask']},capabilities:()=>({basic:{state:'enabled'},resume:{state:'enabled'},mcp:{state:'enabled'},skills:{state:'disabled',reason:'not-declared'},nativeSubagents:{state:'disabled',reason:'not-declared'},steer:{state:'disabled',reason:'not-declared'},approvalsReviewer:{state:'disabled',reason:'not-declared'},goal:{state:'disabled',reason:'not-declared'},plan:{state:'disabled',reason:'not-declared'}}),create(){creates++;return new UnknownFourth();}};
  const registry=new Map(DRIVERS);registry.set(id,adapter);
  const service=new AgentRunService({store:f.store,drivers:registry,processes:{read:pid=>({pid,startedAt:'fixture-birth'}),state:()=> 'running'},host:{instanceId:'unknown-fourth-fixture',pid:process.pid,startedAt:null}});
  const taskId=f.store.createTask({projectId:'p1',dirId:null,cwd:'/fixture',title:'Fourth original unknown',selection:{driverId:id,profileId:'fixture',tier:'ask'}}),input={...f.base,taskId,driverId:id,profileId:'fixture',executable:{path:'/inert-fixture-marker',version:'1.0.0'},managedContext:{spec,capability}};
  try{
    for(const field of ['staticProof','automaticCompressionProof','currentReadProof','effectBoundaryProof','frozenRestoreProof'] as const){
      await expect(service.open({...input,managedContext:{spec,capability:{...capability,[field]:''}}})).rejects.toThrow();
    }
    expect(creates).toBe(0);const run=await service.open(input),original={taskId,clientInputId:'original-unknown-fourth',text:'one controlled fixture intent',sourceKind:'system' as const},accepted=f.store.acceptTurn(original);
    await expect(service.dispatch(run.runId,accepted.turn.turn_id,{clientInputId:original.clientInputId,text:original.text},async()=>true)).rejects.toThrow('original delivery unknown');
    const duplicate=f.store.acceptTurn(original);expect(duplicate.duplicate).toBe(true);expect(duplicate.turn.turn_id).toBe(accepted.turn.turn_id);expect(duplicate.turn.status).toBe('unknown');
    await expect(service.dispatch(run.runId,accepted.turn.turn_id,{clientInputId:original.clientInputId,text:original.text},async()=>true)).rejects.toThrow('状态已变化');
    expect(issueCount).toBe(1);expect(f.db.prepare('SELECT count(*) FROM agent_turns WHERE task_id=? AND client_input_id=?').pluck().get(taskId,original.clientInputId)).toBe(1);
    console.info('M17-A094-unknown-data',JSON.stringify({id,original:accepted.turn.turn_id,status:duplicate.turn.status,issueCount,proofNegatives:5}));
  }finally{await service.closeAll();}
});
