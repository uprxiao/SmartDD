import Database from 'better-sqlite3';
import { afterEach, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { runBundledMigrations } from '../../db/migrations';
import { AgentStore } from './agent-store';
import { AgentRunService } from './agent-run-service';
import { AgentTaskService, type LaunchResolver } from './agent-task-service';
import { DriverError, Emitter, type AgentDriver, type DriverInstance, type DriverOpenOptions, type TurnInput } from './driver';
import type { DriverId } from './capabilities';
import { HandoffService, handoffBudget } from './handoff';
import { until } from './test-doubles';

class Instance implements DriverInstance {
  readonly events = new Emitter(); on = this.events.on.bind(this.events);
  readonly turns: TurnInput[] = []; readonly history: string[] = []; opened!: DriverOpenOptions; nativeId = ''; delayedExit = false;
  contextUsage?: DriverInstance['contextUsage'];
  constructor(readonly driverId: DriverId) {}
  async open(o: DriverOpenOptions) { this.opened = o; this.nativeId = o.resumeNativeId ?? randomUUID(); return { nativeId: this.nativeId, confirmed: true, defaultModel: 'native-default' }; }
  async modelCatalog() { return [{ id: 'native-default', name: 'Native model', efforts: ['low', 'high'], defaultEffort: 'low' }]; }
  async injectHistory(text: string) { this.history.push(text); }
  async startTurn(t: TurnInput) { this.turns.push(t); const nativeTurnId = `t${this.turns.length}`; this.events.emit({ type: 'turn.started', nativeTurnId, clientInputId: t.clientInputId }); return { nativeTurnId }; }
  finish(text: string) {
    const nativeTurnId = `t${this.turns.length}`;
    this.events.emit({ type: 'item.completed', nativeItemId: nativeTurnId, itemType: this.driverId === 'codex-app-server' ? 'agentMessage' : 'assistant', payload: this.driverId === 'codex-app-server' ? { id: nativeTurnId, type: 'agentMessage', text } : { content: [{ type: 'text', text }] } });
    this.events.emit({ type: 'turn.completed', nativeTurnId, status: 'completed' });
  }
  async respond() {} async interrupt() {}
  async close() { if (!this.delayedExit) this.events.emit({ type: 'exit', code: 0, signal: null }); }
}
const fixtures: { db: Database.Database; runs: AgentRunService; service: AgentTaskService }[] = [];
afterEach(async () => { for (const f of fixtures.splice(0)) { await f.service.closePrewarms(); await f.runs.closeAll(); await new Promise(r => setTimeout(r, 0)); f.db.close(); } });
function setup(resolve?: LaunchResolver, resume?: (options: DriverOpenOptions) => Promise<void>, decorate?: (instance: Instance) => void) {
  const db = new Database(':memory:'); db.pragma('foreign_keys=ON'); runBundledMigrations(db);
  const store = new AgentStore(db), instances: Instance[] = [];
  const make = (id: DriverId): AgentDriver => ({ id, command: 'fake', create: () => {
    const i = new Instance(id);
    const open = i.open.bind(i);
    i.open = async options => {
      i.opened = options;
      if (options.resumeNativeId) await resume?.(options);
      return open(options);
    };
    decorate?.(i);
    instances.push(i);
    return i;
  } });
  const runs = new AgentRunService({ store, drivers: new Map([['codex-app-server', make('codex-app-server')], ['claude-sdk', make('claude-sdk')]]), processes: { read: () => null, state: () => 'unknown' }, host: { instanceId: 'test', pid: process.pid, startedAt: null } });
  const driver = (id: string) => id === 'a' ? 'codex-app-server' as const : 'claude-sdk' as const;
  const service = new AgentTaskService({ store, runs, profileDriver: driver, resolveLaunch: resolve ?? (async i => ({ driverId: driver(i.profileId), executable: { path: '/synthetic', version: i.profileId === 'a' ? '0.169.0' : '2.1.326' }, env: {}, stateRoot: `/state/${i.profileId}`, compatibility: { account: i.profileId }, settingSources: ['project'], extraArgs: [] })) });
  const { taskId } = service.create({ projectId: null, dirId: null, cwd: '/work', title: 'switch test', profileId: 'a', tier: 'ask' });
  fixtures.push({ db, runs, service });
  const send = async (text: string) => { const r = await service.submit(taskId, { clientInputId: randomUUID(), text, expectedSelectionRevision: service.snapshot(taskId).selectionRevision }); await until(() => instances.at(-1)?.turns.at(-1)?.clientInputId === store.turn(r.turnId)?.client_input_id); return instances.at(-1)!; };
  const change = (profile: string) => service.switchProfile(taskId, profile, service.snapshot(taskId).selectionRevision);
  return { db, store, runs, service, instances, taskId, send, change };
}

async function visitClaude(s: ReturnType<typeof setup>) {
  const original = await s.send('original Codex input');
  original.finish('original reply');
  await s.change('b');
  const claude = await s.send('Claude input');
  claude.finish('Claude reply');
  return original;
}

it('commits an idle executor switch before native exit and sends new input only to the selected executor', async () => {
  const s = setup();
  const previous = await s.send('first');
  previous.finish('done');
  await until(() => s.service.status(s.taskId) === 'completed');
  previous.delayedExit = true;
  try {
    const changed = await s.change('b');
    expect(changed).toMatchObject({ ok: true, selection: { profileId: 'b' } });
    await until(() => !!s.runs.closingForTask(s.taskId));
    expect(s.service.saveDraft(s.taskId, { text: 'while closing' }, 0).ok).toBe(true);
    const { turnId } = await s.service.submit(s.taskId, {
      clientInputId: randomUUID(), text: 'next', expectedSelectionRevision: changed.revision,
    });
    expect(s.store.turn(turnId)?.status).toBe('accepted');
    expect(previous.turns.map(turn => turn.text)).toEqual(['first']);
    expect(s.instances).toHaveLength(1);
    previous.events.emit({ type: 'exit', code: 0, signal: null });
    await until(() => s.store.turn(turnId)?.status === 'started');
    expect(s.instances[1].driverId).toBe('claude-sdk');
    expect(s.instances[1].turns.map(turn => turn.text)).toEqual(['next']);
    const states = s.db.prepare("SELECT json_extract(payload,'$.switching') FROM agent_events WHERE task_id=? AND event_type='selection.switching' ORDER BY seq").pluck().all(s.taskId);
    expect(states).toEqual([1, 0]);
  } finally {
    previous.delayedExit = false;
    if (s.runs.closingForTask(s.taskId)) previous.events.emit({ type: 'exit', code: 0, signal: null });
  }
});

it('restores the existing Codex thread in the background and sends no input until the user continues', async () => {
  const s = setup();
  const original = await visitClaude(s);
  const event = (type: string) => s.db.prepare('SELECT COUNT(*) AS n FROM agent_events WHERE task_id=? AND event_type=?').pluck().get(s.taskId, type);
  const readyEvents = event('run.session_ready');
  await s.change('a');
  await until(() => event('run.session_ready') === Number(readyEvents) + 1);
  expect(s.instances[2].opened.resumeNativeId).toBe(original.nativeId);
  expect(s.instances[2].turns).toEqual([]);
  expect(s.instances[2].history).toEqual([]);
  expect(s.service.snapshot(s.taskId).status).toBe('completed');
  expect(await s.send('after background recovery')).toBe(s.instances[2]);
  expect(s.instances[2].history).toHaveLength(1);
  expect(s.instances[2].turns.map(turn => turn.text)).toEqual(['after background recovery']);
});

it('shares an in-flight background resume when the user sends immediately', async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const s = setup(undefined, () => gate);
  await visitClaude(s);
  await s.change('a');
  await until(() => !!s.instances[2]?.opened);
  const { turnId } = await s.service.submit(s.taskId, { clientInputId: randomUUID(), text: 'immediate', expectedSelectionRevision: s.service.snapshot(s.taskId).selectionRevision });
  expect(s.store.turn(turnId)?.status).toBe('accepted');
  expect(s.instances[2].turns).toEqual([]);
  release();
  await until(() => s.store.turn(turnId)?.status === 'started');
  expect(s.instances).toHaveLength(3);
  expect(s.instances[2].turns.map(turn => turn.text)).toEqual(['immediate']);
});

it('retries an unsuccessful background resume on send without losing or replaying the input', async () => {
  let attempts = 0;
  const s = setup(undefined, async () => { if (++attempts === 1) throw new DriverError('REJECTED', 'resume failed'); });
  const original = await visitClaude(s);
  await s.change('a');
  await until(() => s.db.prepare("SELECT 1 FROM agent_events WHERE task_id=? AND event_type='run.prewarm_failed'").get(s.taskId) !== undefined);
  const resumed = await s.send('send after speculative failure');
  expect(resumed.opened.resumeNativeId).toBe(original.nativeId);
  expect(attempts).toBe(2);
  expect(s.instances[2].turns).toEqual([]);
  expect(resumed.turns.map(turn => turn.text)).toEqual(['send after speculative failure']);
  expect(s.service.snapshot(s.taskId).items.filter(item => item.type === 'error')).toEqual([]);
});

it.each(['switch again', 'stop', 'archive'] as const)('closes an in-flight background resume on %s without sending a turn', async action => {
  const s = setup(undefined, options => {
    if (!options.startupSignal) return Promise.resolve();
    const signal = options.startupSignal;
    return new Promise<void>((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new DriverError('STATE', 'canceled')), { once: true });
    });
  });
  await visitClaude(s);
  await s.change('a');
  await until(() => !!s.instances[2]?.opened);
  if (action === 'switch again') await s.change('b');
  if (action === 'stop') await s.service.stop(s.taskId);
  if (action === 'archive') await s.service.archive(s.taskId);
  await until(() => !s.runs.runForTask(s.taskId) && !s.runs.closingForTask(s.taskId));
  expect(s.runs.runForTask(s.taskId)).toBeUndefined();
  expect(s.runs.closingForTask(s.taskId)).toBeUndefined();
  expect(s.instances[2].turns).toEqual([]);
  expect(s.instances[2].history).toEqual([]);
  if (action !== 'archive') {
    const next = await s.send('after ' + action);
    expect(next).not.toBe(s.instances[2]);
    expect(next.turns.map(turn => turn.text)).toEqual(['after ' + action]);
  } else expect(s.service.snapshot(s.taskId).archivedAt).toBeTruthy();
});

it('leaves a Codex profile with no native session unopened until its first input', async () => {
  const s = setup();
  await s.change('b');
  const claude = await s.send('first ever input');
  claude.finish('reply');
  await s.change('a');
  expect(s.instances).toHaveLength(1);
  const codex = await s.send('first Codex input');
  expect(codex.opened.resumeNativeId).toBeUndefined();
  expect(s.instances).toHaveLength(2);
});

it('does not background-resume a binding when the target account has changed', async () => {
  let account = 'original';
  const s = setup(async ({profileId}) => ({
    driverId: profileId === 'a' ? 'codex-app-server' : 'claude-sdk',
    executable: {path:'/synthetic', version:profileId === 'a' ? '0.169.0' : '2.1.326'},
    env: {}, stateRoot: `/state/${profileId}`,
    compatibility: {account: profileId === 'a' ? account : 'claude'}, extraArgs: [],
  }));
  const original = await visitClaude(s);
  account = 'changed';
  await s.change('a');
  expect(s.instances).toHaveLength(2);
  const next = await s.send('on the new account');
  expect(next.opened.resumeNativeId).toBeUndefined();
  expect(next.nativeId).not.toBe(original.nativeId);
});

it('reclaims an unused background process and can still resume when the user returns', async () => {
  const s = setup();
  const original = await visitClaude(s);
  vi.useFakeTimers({toFake:['setTimeout', 'clearTimeout']});
  try {
    await s.change('a');
    await vi.advanceTimersByTimeAsync(0);
    expect(s.instances[2].nativeId).toBe(original.nativeId);
    expect(s.runs.runForTask(s.taskId)).toBeDefined();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(s.runs.runForTask(s.taskId)).toBeUndefined();
    expect(s.instances[2].turns).toEqual([]);
  } finally {
    vi.useRealTimers();
  }
  const next = await s.send('after idle expiry');
  expect(next).not.toBe(s.instances[2]);
  expect(next.opened.resumeNativeId).toBe(original.nativeId);
});

it('A14/A15: A→B→A preserves task and draft; new B gets full history, returning A resumes and gets only missing B history', async () => {
  const s = setup();
  s.service.saveDraft(s.taskId, { text: 'unsent draft' }, 0);
  const a = await s.send('fact-alpha'); a.finish('answer-alpha');
  await s.change('b');
  const b = await s.send('fact-beta');
  expect(b.opened.resumeNativeId).toBeUndefined();
  expect(b.turns[0].text).toBe('fact-beta');
  expect(b.history[0]).toContain('fact-alpha');
  expect(b.history[0]).toContain('不是新的真人授权');
  b.finish('answer-beta');
  await s.change('a');
  const again = await s.send('continue');
  expect(again.opened.resumeNativeId).toBe(a.nativeId);
  expect(again.turns[0].text).toBe('continue');
  expect(again.history[0]).toContain('fact-beta');
  expect(again.history[0]).not.toContain('fact-alpha');
  expect(s.store.draft(s.taskId)?.draft).toEqual({ text: 'unsent draft' });
  expect(s.db.prepare('SELECT kind,delivery_state FROM agent_transfers ORDER BY rowid').all()).toEqual([{ kind: 'full', delivery_state: 'accepted' }, { kind: 'incremental', delivery_state: 'accepted' }]);
});

it('A14: a busy task, a stale revision, and a live goal cannot switch; models remain selectable under a goal', async () => {
  const s = setup(), a = await s.send('work');
  await expect(s.change('b')).resolves.toMatchObject({ ok: true, selection: { profileId: 'a', pendingSwitch: { profileId: 'b' } } });
  await s.change('a'); // Selecting the current profile cancels the pending request.
  a.finish('done');
  await expect(s.service.switchProfile(s.taskId, 'b', 0)).resolves.toMatchObject({ ok: false });
  s.store.upsertGoal({ taskId: s.taskId, bindingId: s.runs.runForTask(s.taskId)!.bindingId, objective: 'goal', status: 'paused', pausedReason: 'waiting_children' });
  await expect(s.change('b')).rejects.toThrow('清除目标');
  expect(s.service.setSelection(s.taskId, { model: 'another' }, s.service.snapshot(s.taskId).selectionRevision).ok).toBe(true);
  s.store.upsertGoal({ taskId: s.taskId, bindingId: s.runs.runForTask(s.taskId)!.bindingId, objective: null, status: 'cleared' });
  await expect(s.change('b')).resolves.toMatchObject({ ok: true });
});

it('A14: a busy selection is persisted, then applied only after the native turn ends', async () => {
  const s = setup(), a = await s.send('work');
  await s.change('b');
  expect(s.service.snapshot(s.taskId).selection.profileId).toBe('a');
  a.finish('done');
  await until(() => s.service.snapshot(s.taskId).selection.profileId === 'b');
  expect(s.service.snapshot(s.taskId).selection.pendingSwitch).toBeUndefined();
  expect(s.runs.runForTask(s.taskId)).toBeUndefined(); // Selecting a target does not start it.
});

it('A14 saves each profile selection on switch, including an explicit executor default', async () => {
  const s = setup();
  const snapshot = () => s.service.snapshot(s.taskId);
  s.service.setSelection(s.taskId, { model: 'native-default', effort: 'high' }, snapshot().selectionRevision);
  await s.change('b');
  expect(snapshot().selection.profileChoices?.a).toEqual({ model: 'native-default', effort: 'high' });
  await s.change('a');
  expect(snapshot().selection).toMatchObject({ profileId: 'a', model: 'native-default', effort: 'high' });
  await s.change('b');
  const active = await s.send('wait while switching');
  await s.service.switchProfile(s.taskId, 'a', snapshot().selectionRevision, null, null);
  active.finish('done');
  await until(() => snapshot().selection.profileId === 'a');
  expect(snapshot().selection.model).toBeUndefined();
  expect(snapshot().selection.effort).toBeUndefined();
});

it('A14: changing the selection again during shutdown keeps the latest target and does not open a second owner', async () => {
  const s = setup(), a = await s.send('work'); a.finish('done'); a.delayedExit = true;
  try {
    await expect(s.change('b')).resolves.toMatchObject({ ok: true, selection: { profileId: 'b' } });
    await expect(s.change('a')).resolves.toMatchObject({ ok: true, selection: { profileId: 'a' } });
    expect(s.instances).toHaveLength(1);
    a.events.emit({ type: 'exit', code: 0, signal: null });
    await until(() => s.instances.length === 2);
    expect(s.instances[1].driverId).toBe('codex-app-server');
    expect(s.instances[1].turns).toEqual([]);
  } finally {
    a.delayedExit = false;
    if (s.runs.closingForTask(s.taskId)) a.events.emit({ type: 'exit', code: 0, signal: null });
  }
});

it('A07: extension preferences belong to task/profile, not the last selected executor', async () => {
  const s = setup(); s.service.setSelection(s.taskId, { carryExtensions: false }, 1);
  await s.change('b'); expect(s.service.snapshot(s.taskId).selection.carryExtensions).toBe(true);
  await s.change('a'); expect(s.service.snapshot(s.taskId).selection.carryExtensions).toBe(false);
});

it('A18: omissions are explicit and original content survives; unsent/unknown transfers do not claim coverage', async () => {
  const s = setup(), a = await s.send('fact-one'); a.finish('x'.repeat(10000));
  await s.change('b');
  // Open B with a normal turn, then use a fresh target binding to exercise zero-budget preparation.
  const b = await s.send('fact-two'); b.finish('fact-two-result');
  const binding = s.store.createBinding({ task_id: s.taskId, driver_id: 'codex-app-server', profile_id: 'other', continuation_hash: 'f'.repeat(64), state_root: '/other', cwd_identity: '/work' });
  const turn = s.store.acceptTurn({ taskId: s.taskId, clientInputId: randomUUID(), text: 'go', sourceKind: 'user' }).turn;
  const h = new HandoffService(s.store), transfer = h.prepare(s.taskId, binding, turn.turn_id, 0)!;
  expect(transfer.text).toBe(''); expect(transfer.omissions.length).toBeGreaterThan(0); expect(transfer.covered).toEqual([]);
  h.delivered(transfer.id, 'unknown');
  expect(s.db.prepare('SELECT delivery_state FROM agent_transfers WHERE transfer_id=?').get(transfer.id)).toEqual({ delivery_state: 'unknown' });
  expect(s.store.items(s.taskId).some(i => i.type === 'assistant_message' && i.payload.text === 'x'.repeat(10000))).toBe(true);
});

it('A18 describes the first handoff as full even when a fresh target has native startup notices', async () => {
  const s = setup();
  const a = await s.send('first source input');
  a.finish('first source response');
  const target = s.store.createBinding({ task_id: s.taskId, driver_id: 'codex-app-server', profile_id: 'new-target',
    continuation_hash: 'd'.repeat(64), state_root: '/fixture/target', cwd_identity: '/work' });
  const runId = 'new-target-run';
  s.store.insertRun({ runId, taskId: s.taskId, bindingId: target, generation: 1, projectId: null, driverId: 'codex-app-server',
    owner: { instanceId: 'test', pid: process.pid, startedAt: null }, launchPlanHash: 'c'.repeat(64) });
  s.store.upsertItem({ taskId: s.taskId, runId, turnId: null, nativeKey: 'startup-notice', type: 'system_notice',
    payload: { detail: 'Target process started' }, terminalState: 'completed' });
  const first = new HandoffService(s.store).prepare(s.taskId, target, null, 256 * 1024)!;
  expect(first.text).toContain('first source response');
  expect(first.text).not.toContain('Target process started');
  expect(s.db.prepare('SELECT kind FROM agent_transfers WHERE transfer_id=?').get(first.id)).toEqual({ kind: 'full' });
});

it('P2: a 30-round switch favors the newest history and preserves chronological order within the input budget', async () => {
  const s = setup();
  const answer = (round: number) => `handoff-answer-${round}: ` + 'x'.repeat(8 * 1024);
  for (let round = 0; round < 30; round++) {
    const a = await s.send(`question-${round}`);
    a.finish(answer(round));
    await until(() => s.service.status(s.taskId) === 'completed');
  }
  await s.change('b');
  const prompt = '新'.repeat(4096);
  const b = await s.send(prompt);
  const history = b.history[0] ?? '';
  const included = Array.from(history.matchAll(/handoff-answer-(\d+):/g), match => Number(match[1]));
  expect(included.at(-1)).toBe(29);
  expect(included[0]).toBeGreaterThan(0);
  expect(included).toEqual(Array.from({ length: 30 - included[0] }, (_, i) => included[0] + i));
  expect(history).toContain('question-0'); // Initial request and latest exchange have priority.
  expect(history).toContain('question-29');
  expect(Buffer.byteLength(history)).toBeGreaterThan(Buffer.byteLength(answer(29)));
  expect(Buffer.byteLength(history)).toBeLessThanOrEqual(16_000);
  expect(Buffer.byteLength(history) + Buffer.byteLength(prompt)).toBeLessThanOrEqual(256 * 1024);
  expect(history).toContain('遗漏');
  expect(history).toContain('wy_history');
});

it('A14: stop cancels an unapplied switch', async () => {
  const s = setup(), a = await s.send('work'); await s.change('b');
  await s.service.stop(s.taskId);
  a.finish('stopped result');
  await new Promise(r => setTimeout(r, 0));
  expect(s.service.snapshot(s.taskId).selection.profileId).toBe('a');
  expect(s.service.snapshot(s.taskId).selection.pendingSwitch).toBeUndefined();
});

it('A14: stopping cancels background recovery and keeps the selected executor and original input receipt', async () => {
  let hold = false;
  let release!: () => void;
  const s = setup(async i => {
    if (hold && i.profileId === 'a') await new Promise<void>(r => { release = r; });
    return { driverId: i.profileId === 'a' ? 'codex-app-server' : 'claude-sdk', executable: { path: '/synthetic', version: i.profileId === 'a' ? '0.169.0' : '2.1.326' }, env: {}, stateRoot: '/state', compatibility: {}, extraArgs: [] };
  });
  await visitClaude(s);
  const turn = s.store.turns(s.taskId)[0];
  hold = true;
  await expect(s.change('a')).resolves.toMatchObject({ ok: true, selection: { profileId: 'a' } });
  await until(() => !!release);
  await expect(s.service.submit(s.taskId, { clientInputId: turn.client_input_id, text: 'different', expectedSelectionRevision: -1 })).resolves.toMatchObject({ duplicate: true, turnId: turn.turn_id });
  await s.service.stop(s.taskId); release();
  await until(() => !s.service.snapshot(s.taskId).switching);
  expect(s.service.snapshot(s.taskId).selection.profileId).toBe('a');
  expect(s.instances).toHaveLength(2);
});

it('A14: a restored idle pending selection is applied before accepting a new input under the old selection', async () => {
  const s = setup();
  s.store.updateSelection(s.taskId, { pendingSwitch: { profileId: 'b' } }, 1);
  await expect(s.service.submit(s.taskId, { clientInputId: randomUUID(), text: 'new', expectedSelectionRevision: 2 })).rejects.toThrow('模型或权限已变化');
  expect(s.service.snapshot(s.taskId).selection.profileId).toBe('b');
  expect(s.store.turns(s.taskId)).toHaveLength(0);
});

it('A14: validation is repeated immediately before dispatch, so stale configuration never receives the new input', async () => {
  let current = true;
  const s = setup(async i => ({ driverId: 'codex-app-server', executable: { path: '/synthetic', version: '0.169.0' }, env: {}, stateRoot: '/state', compatibility: {}, extraArgs: [], assertCurrent() { if (!current) throw new Error('configuration changed'); } }));
  const a = await s.send('first'); a.finish('done'); current = false;
  const receipt = await s.service.submit(s.taskId, { clientInputId: randomUUID(), text: 'must not send', expectedSelectionRevision: 1 });
  await until(() => s.store.turn(receipt.turnId)?.status === 'failed');
  expect(a.turns).toHaveLength(1);
  expect(s.store.items(s.taskId).some(i => i.type === 'error' && i.payload.message.includes('configuration changed'))).toBe(true);
});

it('A03: only a published reasoning effort is dispatched; obsolete settings are visibly skipped', async () => {
  const s = setup(), a = await s.send('first'); a.finish('done');
  await until(() => !!s.service.snapshot(s.taskId).run?.models?.length);
  s.service.setSelection(s.taskId, { effort: 'high' }, 1);
  const b = await s.send('second'); expect(b.turns.at(-1)?.effort).toBe('high'); b.finish('done');
  s.service.setSelection(s.taskId, { effort: 'not-published' }, s.service.snapshot(s.taskId).selectionRevision);
  await s.send('third');
  expect(a.turns.at(-1)?.effort).toBe('low');
  expect(s.store.items(s.taskId).some(i => i.type === 'system_notice' && i.payload.code === 'settingSkipped')).toBe(true);
});

// Handoff regression: accepted budgeting decisions account for source revisions,
// not just the items that happened to fit in the first native prompt.
const handoffCap = 256 * 1024;
function handoffTarget(s: ReturnType<typeof setup>, taskId = s.taskId, name = 'target') {
  return s.store.createBinding({ task_id: taskId, driver_id: 'codex-app-server', profile_id: name,
    continuation_hash: 'f'.repeat(64), state_root: `/fixture/${name}`, cwd_identity: '/work' });
}
function handoffSources() {
  const s = setup();
  const bindingId = handoffTarget(s, s.taskId, 'source');
  const runId = randomUUID();
  s.store.insertRun({ runId, taskId: s.taskId, bindingId, generation: 1, projectId: null, driverId: 'codex-app-server',
    owner: { instanceId: 'test', pid: process.pid, startedAt: null }, launchPlanHash: 'c'.repeat(64) });
  const target = handoffTarget(s);
  const write = (key: string, text: string, terminalState: string | null = 'completed') => s.store.upsertItem({
    taskId: s.taskId, turnId: null, runId, nativeKey: `handoff-regression:${key}`, type: 'assistant_message', payload: { text }, terminalState,
  });
  const h = new HandoffService(s.store);
  return { ...s, target, sourceRunId: runId, write, h };
}

it('BUG handoff: a larger later budget never backfills accepted omissions, but includes fresh external items or revisions', () => {
  const s = handoffSources();
  const omittedBody = 'OLD-OMITTED-BODY-甲:' + '旧'.repeat(3000);
  const omitted = s.write('old', omittedBody);
  const alreadyDelivered = s.write('recent', 'MOST-RECENT-DELIVERED');
  s.store.addHostItem(s.taskId, null, 'provider_switch', { detail: 'DO-NOT-REPLAY-PROVIDER-SWITCH-META' });
  s.store.addHostItem(s.taskId, null, 'omission_notice', { detail: 'DO-NOT-REPLAY-OMISSION-META' });
  const first = s.h.prepare(s.taskId, s.target, null, 1_400)!;
  expect(Buffer.byteLength(first.text)).toBeLessThanOrEqual(1_400);
  expect(first.text).toContain('MOST-RECENT-DELIVERED');
  expect(first.text).not.toContain('OLD-OMITTED-BODY');
  expect(first.covered).toContainEqual({ itemId: alreadyDelivered, revision: 1 });
  expect(first.omissions).toContainEqual(expect.objectContaining({ itemId: omitted }));
  s.h.delivered(first.id, 'accepted');
  expect(s.h.prepare(s.taskId, s.target, null, handoffCap)).toBeNull();
  expect(JSON.parse(s.store.readItemBody(s.taskId, omitted)!.text)).toEqual({ text: omittedBody });

  expect(s.write('old', 'REVISED-EXTERNAL-BODY-乙')).toBe(omitted);
  const fresh = s.write('fresh', 'FRESH-EXTERNAL-BODY-丙');
  const next = s.h.prepare(s.taskId, s.target, null, handoffCap)!;
  expect(next.covered).toEqual([{ itemId: omitted, revision: 2 }, { itemId: fresh, revision: 1 }]);
  expect(next.text).toContain('REVISED-EXTERNAL-BODY-乙');
  expect(next.text).toContain('FRESH-EXTERNAL-BODY-丙');
  expect(next.text).not.toMatch(/MOST-RECENT-DELIVERED|OLD-OMITTED-BODY|DO-NOT-REPLAY/);
  expect(s.db.prepare('SELECT kind FROM agent_transfers WHERE transfer_id=?').get(next.id)).toEqual({ kind: 'incremental' });
  s.h.delivered(next.id, 'accepted');
  expect(s.h.prepare(s.taskId, s.target, null, handoffCap)).toBeNull();
});

it('BUG handoff: legacy accepted omission JSON without revisions does not swallow revisions after its through_seq watermark', () => {
  const s = handoffSources();
  const stable = s.write('stable', 'LEGACY-STABLE-OMISSION-r1:' + 'x'.repeat(6000));
  s.write('stable', 'LEGACY-STABLE-OMISSION-r2:' + 'x'.repeat(6000));
  const revised = s.write('changes', 'LEGACY-REVISED-OMISSION-r1:' + 'x'.repeat(6000));
  s.write('changes', 'LEGACY-REVISED-OMISSION-r2:' + 'x'.repeat(6000));
  s.write('recent', 'LEGACY-SMALL-DELIVERED');
  const first = s.h.prepare(s.taskId, s.target, null, 1_400)!;
  expect(first.omissions.map(o => o.itemId)).toEqual(expect.arrayContaining([stable, revised]));
  s.h.delivered(first.id, 'accepted');
  // Re-create old application storage, stripping new revision metadata from both the
  // transfer record and its visible audit item. Keep the real historical watermark.
  const legacy = first.omissions.map(({ itemId, reason }) => ({ itemId, reason }));
  s.db.prepare('UPDATE agent_transfers SET omissions_json=? WHERE transfer_id=?').run(JSON.stringify(legacy), first.id);
  const item = s.db.prepare("SELECT item_id,payload_ref FROM agent_items WHERE task_id=? AND native_key=?").get(s.taskId, `transfer:${first.id}`) as { item_id: string; payload_ref: string };
  const oldBody = { ...JSON.parse(item.payload_ref), omissions: legacy };
  s.db.prepare('UPDATE agent_items SET payload_ref=? WHERE item_id=?').run(JSON.stringify(oldBody), item.item_id);
  const audit = s.db.prepare("SELECT seq,payload FROM agent_events WHERE task_id=? AND item_id=? AND event_type='item.created'").get(s.taskId, item.item_id) as { seq: number; payload: string };
  const oldEvent = JSON.parse(audit.payload);
  if (oldEvent.payload) s.db.prepare('UPDATE agent_events SET payload=? WHERE task_id=? AND seq=?').run(JSON.stringify({ ...oldEvent, payload: { ...oldEvent.payload, omissions: legacy } }), s.taskId, audit.seq);

  expect(s.write('changes', 'LEGACY-ACTUAL-NEW-r3')).toBe(revised);
  const next = new HandoffService(s.store).prepare(s.taskId, s.target, null, handoffCap)!;
  expect(next.covered).toEqual([{ itemId: revised, revision: 3 }]);
  expect(next.text).toContain('LEGACY-ACTUAL-NEW-r3');
  expect(next.text).not.toMatch(/LEGACY-STABLE-OMISSION|LEGACY-REVISED-OMISSION|LEGACY-SMALL-DELIVERED/);
  s.h.delivered(next.id, 'accepted');
  expect(s.h.prepare(s.taskId, s.target, null, handoffCap)).toBeNull();
});

it.each(['pending', 'unsent', 'unknown'] as const)('BUG handoff: %s transfer never settles its covered or omitted source revisions', state => {
  const s = handoffSources();
  const omitted = s.write('large', 'UNCONFIRMED-OMITTED:' + 'x'.repeat(4500));
  const included = s.write('small', 'UNCONFIRMED-INCLUDED');
  const first = s.h.prepare(s.taskId, s.target, null, 1_400)!;
  expect(first.covered).toContainEqual({ itemId: included, revision: 1 });
  expect(first.omissions).toContainEqual(expect.objectContaining({ itemId: omitted }));
  if (state !== 'pending') s.h.delivered(first.id, state);
  const turn = s.store.acceptTurn({ taskId: s.taskId, clientInputId: randomUUID(), text: 'CURRENT-PROMPT-NOT-HISTORY', sourceKind: 'user' }).turn;
  const retry = s.h.prepare(s.taskId, s.target, turn.turn_id, handoffCap)!;
  expect(retry.id).not.toBe(first.id);
  expect(retry.covered).toEqual([{ itemId: omitted, revision: 1 }, { itemId: included, revision: 1 }]);
  expect(retry.text).toContain('UNCONFIRMED-OMITTED');
  expect(retry.text).toContain('UNCONFIRMED-INCLUDED');
  expect(retry.text).not.toContain('CURRENT-PROMPT-NOT-HISTORY');
  expect(s.db.prepare('SELECT kind FROM agent_transfers WHERE transfer_id=?').get(retry.id)).toEqual({ kind: 'full' });
  s.h.delivered(retry.id, 'accepted');
  // An accepted receipt cannot be downgraded by a delayed failure notification.
  s.h.delivered(retry.id, 'unknown');
  expect(s.db.prepare('SELECT delivery_state FROM agent_transfers WHERE transfer_id=?').get(retry.id)).toEqual({ delivery_state: 'accepted' });
  expect(s.h.prepare(s.taskId, s.target, turn.turn_id, handoffCap)).toBeNull();
});

it('BUG handoff: a known-unsent same-turn payload respects the revised byte budget and cannot be re-used after a newer receipt', () => {
  const s = handoffSources();
  const large = s.write('large', 'BUDGET-LARGE-多:' + '多'.repeat(1900));
  const small = s.write('small', 'BUDGET-SMALL');
  const first = s.h.prepare(s.taskId, s.target, null, 12_000)!;
  expect(first.covered).toEqual([{ itemId: large, revision: 1 }, { itemId: small, revision: 1 }]);
  s.h.delivered(first.id, 'unsent');
  const reduced = s.h.prepare(s.taskId, s.target, null, 1_400)!;
  expect(reduced.id).not.toBe(first.id);
  expect(Buffer.byteLength(reduced.text)).toBeLessThanOrEqual(1_400);
  expect(reduced.text).toContain('BUDGET-SMALL');
  expect(reduced.text).not.toContain('BUDGET-LARGE');
  expect(reduced.omissions).toContainEqual(expect.objectContaining({ itemId: large }));
  expect(s.db.prepare('SELECT delivery_state FROM agent_transfers WHERE transfer_id=?').get(first.id)).toEqual({ delivery_state: 'unsent' });
  s.h.delivered(reduced.id, 'accepted');
  expect(s.h.prepare(s.taskId, s.target, null, handoffCap)).toBeNull();
});

it('BUG handoff: A→B→A→B only moves new history and never backfills the original accepted omission on ordinary B follow-up', async () => {
  const s = setup();
  const a = await s.send('SOURCE-A-FIRST-PROMPT');
  a.finish('SOURCE-A-OLD-OMITTED:' + 'x'.repeat(180 * 1024));
  await until(() => s.service.status(s.taskId) === 'completed');
  await s.change('b');
  // Both the old 256 KiB transport ceiling and the new context-aware budget omit this large reply.
  const largePrompt = 'B-FIRST:' + 'p'.repeat(90 * 1024 - 'B-FIRST:'.length);
  const b = await s.send(largePrompt);
  expect(b.turns[0].text).toBe(largePrompt);
  expect(b.history).toHaveLength(1);
  expect(Buffer.byteLength(b.history[0]) + Buffer.byteLength(largePrompt)).toBeLessThanOrEqual(handoffCap);
  expect(b.history[0]).toContain('SOURCE-A-FIRST-PROMPT');
  expect(b.history[0]).not.toContain('SOURCE-A-OLD-OMITTED');
  b.finish('SOURCE-B-FIRST-RESULT');
  await until(() => s.service.status(s.taskId) === 'completed');

  expect(await s.send('B-ORDINARY-FOLLOWUP')).toBe(b);
  expect(b.history).toHaveLength(1);
  b.finish('SOURCE-B-SECOND-RESULT');
  await until(() => s.service.status(s.taskId) === 'completed');
  await s.change('a');
  const aAgain = await s.send('A-RETURN-PROMPT');
  expect(aAgain.opened.resumeNativeId).toBe(a.nativeId);
  expect(aAgain.history).toHaveLength(1);
  expect(aAgain.history[0]).toContain('SOURCE-B-FIRST-RESULT');
  expect(aAgain.history[0]).toContain('SOURCE-B-SECOND-RESULT');
  expect(aAgain.history[0]).not.toMatch(/SOURCE-A-FIRST-PROMPT|SOURCE-A-OLD-OMITTED/);
  aAgain.finish('SOURCE-A-RETURN-RESULT');
  await until(() => s.service.status(s.taskId) === 'completed');
  await s.change('b');
  const bAgain = await s.send('B-RETURN-PROMPT');
  expect(bAgain.opened.resumeNativeId).toBe(b.nativeId);
  expect(bAgain.history).toHaveLength(1);
  expect(bAgain.history[0]).toContain('SOURCE-A-RETURN-RESULT');
  expect(bAgain.history[0]).not.toMatch(/SOURCE-A-OLD-OMITTED|SOURCE-A-FIRST-PROMPT|SOURCE-B-(FIRST|SECOND)-RESULT/);
});

it.each([false, true])('BUG handoff: first reply branch binding accounts for omitted copied history (legacy receipts=%s)', async legacyReceipts => {
  const s = setup();
  const first = await s.send('BRANCH-OLD-PROMPT');
  first.finish('BRANCH-OLD-OMITTED:' + 'x'.repeat(6000));
  await until(() => s.service.status(s.taskId) === 'completed');
  const same = await s.send('BRANCH-NEW-PROMPT');
  same.finish('BRANCH-NEW-REPLY');
  await until(() => s.service.status(s.taskId) === 'completed');
  const anchor = s.service.snapshot(s.taskId).items.find(item => item.type === 'assistant_message' && item.payload.text === 'BRANCH-NEW-REPLY')!;
  const branch = s.service.branchFromReply(s.taskId, anchor.itemId).taskId;
  const target = handoffTarget(s, branch, 'branch-target');
  const omitted = s.store.items(branch).find(item => item.type === 'assistant_message' && String(item.payload.text).includes('BRANCH-OLD-OMITTED'))!.itemId;
  const h = new HandoffService(s.store);
  const transfer = h.prepare(branch, target, null, 1_400)!;
  expect(transfer.text).toContain('BRANCH-NEW-PROMPT');
  expect(transfer.text).toContain('BRANCH-NEW-REPLY');
  expect(transfer.text).not.toContain('BRANCH-OLD-OMITTED');
  expect(transfer.omissions).toContainEqual(expect.objectContaining({ itemId: omitted }));
  expect(s.db.prepare('SELECT kind FROM agent_transfers WHERE transfer_id=?').get(transfer.id)).toEqual({ kind: 'full' });
  h.delivered(transfer.id, 'accepted');
  if (legacyReceipts) {
    // A copied source item has no individual creation event in the branch.
    expect(s.db.prepare('SELECT COUNT(*) FROM agent_events WHERE task_id=? AND item_id=?').pluck().get(branch, omitted)).toBe(0);
    const legacy = transfer.omissions.map(({itemId, reason}) => ({itemId, reason}));
    s.db.prepare('UPDATE agent_transfers SET omissions_json=? WHERE transfer_id=?').run(JSON.stringify(legacy), transfer.id);
    const audit = s.db.prepare('SELECT item_id,payload_ref FROM agent_items WHERE task_id=? AND native_key=?').get(branch, `transfer:${transfer.id}`) as {item_id:string;payload_ref:string};
    s.db.prepare('UPDATE agent_items SET payload_ref=? WHERE item_id=?').run(JSON.stringify({...JSON.parse(audit.payload_ref), omissions:legacy}), audit.item_id);
  }
  expect(h.prepare(branch, target, null, handoffCap)).toBeNull();
  expect(s.db.prepare('SELECT COUNT(*) FROM agent_transfers WHERE task_id=?').pluck().get(s.taskId)).toBe(0);
});


it('BUG handoff: only actual historical conversation is imported, never pending/canceled prompts, native reasoning or attachment metadata', () => {
  const s = handoffSources();
  const done = s.store.acceptTurn({taskId:s.taskId,clientInputId:randomUUID(),text:'HISTORY-COMPLETED-PROMPT',sourceKind:'user',attachments:[{name:'NO-REPLAY-ATTACHMENT-META-041', relativePath:'fixture/past.png'}]}).turn;
  s.store.dispatchTurn(done.turn_id,s.sourceRunId);s.store.startTurn(done.turn_id,'native-done');
  const item = (key:string,type:string,payload:unknown,terminalState = 'completed') => s.store.upsertItem({taskId:s.taskId,turnId:done.turn_id,runId:s.sourceRunId,nativeKey:`history-boundary:${key}`,type,payload,terminalState});
  item('answer','assistant_message',{text:'HISTORY-COMPLETED-ANSWER',runtimeExtra:'NO-REPLAY-INTERNAL-FIELD'});
  item('tool','tool_call',{detail:'NO-REPLAY-NATIVE-TOOL'});
  item('thinking','reasoning',{text:'NO-REPLAY-REASONING'});
  s.store.endTurn(done.turn_id,'completed');
  const interrupted = s.store.acceptTurn({taskId:s.taskId,clientInputId:randomUUID(),text:'HISTORY-INTERRUPTED-AFTER-SENDING',sourceKind:'user'}).turn;
  s.store.dispatchTurn(interrupted.turn_id,s.sourceRunId);s.store.startTurn(interrupted.turn_id,'native-interrupted');s.store.endTurn(interrupted.turn_id,'interrupted');
  s.store.acceptTurn({taskId:s.taskId,clientInputId:randomUUID(),text:'NO-REPLAY-FUTURE-QUEUED',sourceKind:'user'});
  const canceled = s.store.acceptTurn({taskId:s.taskId,clientInputId:randomUUID(),text:'NO-REPLAY-CANCELED-UNSENT',sourceKind:'user'}).turn;
  s.store.endTurn(canceled.turn_id,'canceled');
  const transfer = s.h.prepare(s.taskId,s.target,null,handoffCap)!;
  expect(transfer.text).toContain('HISTORY-COMPLETED-PROMPT');
  expect(transfer.text).toContain('HISTORY-COMPLETED-ANSWER');
  expect(transfer.text).toContain('HISTORY-INTERRUPTED-AFTER-SENDING');
  expect(transfer.text).not.toMatch(/NO-REPLAY-/);
  // Nothing was removed from the host's actual timeline or attachment records.
  expect(s.store.items(s.taskId).map(i=>JSON.stringify(i.payload)).join('\n')).toContain('NO-REPLAY-ATTACHMENT-META-041');
  expect(s.store.items(s.taskId).map(i=>JSON.stringify(i.payload)).join('\n')).toContain('NO-REPLAY-FUTURE-QUEUED');
});

it('BUG handoff: budget clamps the separate history payload by the global service cap, current context usage, user bytes and images', () => {
  const base = { requestedBytes:handoffCap, usedTokens:0, currentBytes:0 };
  expect(handoffBudget(base)).toBe(16_000);
  expect(handoffBudget({...base,requestedBytes:1_234})).toBe(1_234);
  const small = {...base,windowTokens:32_768,usedTokens:13_000,currentBytes:1_000};
  const plain = handoffBudget(small);
  expect(plain).toBeGreaterThan(0);
  expect(plain).toBeLessThan(16_000);
  expect(handoffBudget({...small,imageCount:1})).toBeLessThan(plain);
  expect(handoffBudget({...small,currentBytes:small.currentBytes+1_000})).toBeLessThan(plain);
  expect(handoffBudget({...small,usedTokens:small.windowTokens})).toBe(0);
  expect(handoffBudget({...base,requestedBytes:0})).toBe(0);
});

const handoffRecoveryReceipts = (s: ReturnType<typeof setup>) => s.db.prepare('SELECT transfer_id,target_binding_id,kind,delivery_state FROM agent_transfers WHERE task_id=? ORDER BY rowid').all(s.taskId) as Array<{transfer_id:string;target_binding_id:string;kind:string;delivery_state:string}>;
const handoffResetCount = (s: ReturnType<typeof setup>) => s.db.prepare("SELECT COUNT(*) FROM agent_events WHERE task_id=? AND event_type='binding.portable_reset'").pluck().get(s.taskId);
async function handoffFailedSubmit(s: ReturnType<typeof setup>, text: string) {
  const receipt = await s.service.submit(s.taskId, {clientInputId:randomUUID(),text,expectedSelectionRevision:s.service.snapshot(s.taskId).selectionRevision});
  await until(() => s.store.turn(receipt.turnId)?.status === 'failed' && !s.service.isDispatching(s.taskId));
  return receipt.turnId;
}
function handoffNativeFailure(s: ReturnType<typeof setup>, instance: Instance, error: string, compact = false) {
  const turnId = s.store.turns(s.taskId).at(-1)!.turn_id;
  const nativeTurnId = s.store.turn(turnId)!.native_turn_id!;
  if(compact) instance.events.emit({type:'activity',nativeTurnId,activity:{kind:'compaction',id:'fixture-compact',status:'failed',message:error}});
  instance.events.emit({type:'turn.completed',nativeTurnId,status:'failed',error});
  return until(() => s.store.turn(turnId)?.status === 'failed' && !s.service.isDispatching(s.taskId));
}

it('BUG handoff service: native append acceptance survives a later, explicitly rejected startTurn without repeating the accepted old history', async () => {
  let fail = true;
  const s = setup(undefined, undefined, instance => {
    if(instance.driverId !== 'claude-sdk') return;
    const start = instance.startTurn.bind(instance);
    instance.startTurn = async turn => {
      if(fail) {
        fail=false;
        expect(handoffRecoveryReceipts(s).at(-1)?.delivery_state).toBe('accepted');
        throw new DriverError('REJECTED','Fixture API Error 400: request explicitly rejected before start');
      }
      return start(turn);
    };
  });
  const a = await s.send('APPEND-ACCEPTED-FIRST-A');a.finish('APPEND-ACCEPTED-OLD-ANSWER');
  await until(()=>s.service.status(s.taskId)==='completed');
  await s.change('b');
  const failedTurnId = await handoffFailedSubmit(s,'APPEND-START-REJECTED-B');
  const b = s.instances.at(-1)!;
  expect(b.turns).toHaveLength(0);
  expect(b.history).toHaveLength(1);
  expect(b.history[0]).toContain('APPEND-ACCEPTED-OLD-ANSWER');
  const original = handoffRecoveryReceipts(s)[0];
  expect(original.delivery_state).toBe('accepted');
  expect(s.store.turn(failedTurnId)?.native_turn_id).toBeNull();
  const follow = await s.send('APPEND-EXPLICIT-NEXT-B');
  expect(follow).toBe(b);
  expect(follow.turns.map(t=>t.text)).toEqual(['APPEND-EXPLICIT-NEXT-B']);
  expect(follow.history.slice(1).join('\n')).not.toMatch(/APPEND-ACCEPTED-(FIRST-A|OLD-ANSWER)/);
  expect(handoffRecoveryReceipts(s).find(row=>row.transfer_id===original.transfer_id)?.delivery_state).toBe('accepted');
  expect(handoffResetCount(s)).toBe(0);
});

it('BUG handoff service: an unknown native append is never replayed to that native id; explicit later input establishes a fresh binding', async () => {
  let loseReceipt = true;
  const s=setup(undefined,undefined,instance=>{
    if(instance.driverId!=='claude-sdk')return;
    const append=instance.injectHistory.bind(instance);
    instance.injectHistory=async text=>{
      await append(text); // Native side exercised the possible write before losing its receipt.
      if(loseReceipt){
        loseReceipt=false;
        expect(handoffRecoveryReceipts(s).at(-1)?.delivery_state).toBe('unknown');
        throw new DriverError('TIMEOUT','Fixture append receipt lost');
      }
    };
  });
  const a=await s.send('UNKNOWN-OLD-A-REQUEST');a.finish('UNKNOWN-OLD-A-ANSWER');
  await until(()=>s.service.status(s.taskId)==='completed');await s.change('b');
  const failedTurnId=await handoffFailedSubmit(s,'UNKNOWN-B-UNSENT-REQUEST');
  const old=s.instances.at(-1)!;
  const first=handoffRecoveryReceipts(s)[0];
  expect(first.delivery_state).toBe('unknown');expect(old.history).toHaveLength(1);expect(old.turns).toHaveLength(0);
  expect(s.instances).toHaveLength(2);expect(handoffResetCount(s)).toBe(0);
  const follow=await s.send('UNKNOWN-USER-DECIDED-NEXT');
  expect(follow).not.toBe(old);expect(follow.opened.resumeNativeId).toBeUndefined();expect(follow.nativeId).not.toBe(old.nativeId);
  expect(follow.history.join('\n')).toContain('UNKNOWN-OLD-A-ANSWER');
  expect(follow.turns.map(t=>t.text)).toEqual(['UNKNOWN-USER-DECIDED-NEXT']);
  expect(old.history).toHaveLength(1);expect(old.turns).toHaveLength(0);
  const receipts=handoffRecoveryReceipts(s);
  expect(receipts[0]).toEqual(first);expect(receipts.at(-1)?.delivery_state).toBe('accepted');expect(receipts.at(-1)?.target_binding_id).not.toBe(first.target_binding_id);expect(receipts.at(-1)?.kind).toBe('full');
  expect(handoffResetCount(s)).toBe(1);
  expect(s.store.turn(failedTurnId)?.status).toBe('failed');
  expect(s.store.items(s.taskId).map(i=>i.payload.text)).toContain('UNKNOWN-OLD-A-ANSWER');
});

it.each([{ error:'Prompt is too long', compact:false, resets:true },{ error:'Automatic compaction failed', compact:true, resets:true },{ error:'API Error 400: invalid request', compact:false, resets:false }])('BUG handoff service: recovery recognizes proven context failure ("$error") without treating generic 400 as context loss', async ({error,compact,resets})=>{
  const s=setup();const a=await s.send('RECOVERY-HISTORY-PROMPT');a.finish('RECOVERY-HISTORY-ANSWER');
  await until(()=>s.service.status(s.taskId)==='completed');
  expect(await s.send('RECOVERY-FAILURE-PROMPT')).toBe(a);
  const previousBinding=s.runs.runForTask(s.taskId)!.bindingId;
  await handoffNativeFailure(s,a,error,compact);
  const next=await s.send('RECOVERY-EXPLICIT-CONTINUE');
  if(resets){
    expect(next).not.toBe(a);expect(next.opened.resumeNativeId).toBeUndefined();expect(next.nativeId).not.toBe(a.nativeId);
    expect(s.runs.runForTask(s.taskId)?.bindingId).not.toBe(previousBinding);
    expect(next.history.join('\n')).toContain('RECOVERY-HISTORY-ANSWER');expect(handoffResetCount(s)).toBe(1);
  }else{
    expect(next).toBe(a);expect(s.runs.runForTask(s.taskId)?.bindingId).toBe(previousBinding);
    expect(next.history).toEqual([]);expect(handoffResetCount(s)).toBe(0);
  }
  expect(next.turns.at(-1)?.text).toBe('RECOVERY-EXPLICIT-CONTINUE');
  expect(s.store.items(s.taskId).map(i=>i.payload.text)).toContain('RECOVERY-HISTORY-ANSWER');
});

it.each(['native busy','active goal','paused goal'] as const)('BUG handoff service: %s prevents unsafe native reset after proven context failure',async guard=>{
  const s=setup();const a=await s.send('GUARDED-FIRST-REQUEST');a.finish('GUARDED-OLD-ANSWER');
  await until(()=>s.service.status(s.taskId)==='completed');await s.send('GUARDED-FAILURE-REQUEST');
  const bindingId=s.runs.runForTask(s.taskId)!.bindingId;
  if(guard==='native busy')a.events.emit({type:'node.state',nodeId:'fixture-live-child',state:'running',nativeTask:{kind:'subagent',background:true}});
  await handoffNativeFailure(s,a,'Prompt is too long');
  if(guard!=='native busy')s.store.upsertGoal({taskId:s.taskId,bindingId,objective:'GUARDED-GOAL',status:guard==='active goal'?'active':'paused'});
  const waiting=await s.service.submit(s.taskId,{clientInputId:randomUUID(),text:'GUARDED-UNSAFE-CONTINUE',expectedSelectionRevision:s.service.snapshot(s.taskId).selectionRevision});
  await until(()=>s.service.snapshot(s.taskId).portableRecovery?.phase==='waiting'&&!s.service.isDispatching(s.taskId));
  expect(s.store.turn(waiting.turnId)).toMatchObject({status:'accepted',native_turn_id:null});
  expect(s.instances).toHaveLength(1);expect(a.turns).toHaveLength(2);
  expect(handoffResetCount(s)).toBe(0);expect(s.runs.runForTask(s.taskId)?.bindingId).toBe(bindingId);
  expect(s.service.snapshot(s.taskId).portableRecovery?.reasons.join(' ')).toContain(guard==='native busy'?'原生工作':'原生目标');
  if(guard==='native busy'){
    expect(s.runs.nativeBusy(s.runs.runForTask(s.taskId)!.runId)).toBe(true);
    a.events.emit({type:'node.state',nodeId:'fixture-live-child',state:'completed',nativeTask:{kind:'subagent',background:true}});
  }else{
    expect(s.store.goal(s.taskId)).toMatchObject({bindingId,objective:'GUARDED-GOAL',status:guard==='active goal'?'active':'paused'});
    s.store.upsertGoal({taskId:s.taskId,bindingId,objective:null,status:'cleared'});
  }
  await until(()=>s.instances.length===2&&s.instances[1].turns.length===1);
  expect(s.instances[1].turns[0].text).toBe('GUARDED-UNSAFE-CONTINUE');
  expect(s.store.turn(waiting.turnId)?.status).toBe('started');expect(handoffResetCount(s)).toBe(1);
  expect(s.service.snapshot(s.taskId).portableRecovery).toBeNull();
});

it('B17 stop during portable reset keeps the original input queued until the next explicit continuation',async()=>{
  const s=setup();const a=await s.send('STOP-RECOVERY-FIRST');a.finish('STOP-RECOVERY-HISTORY');
  await until(()=>s.service.status(s.taskId)==='completed');await s.send('STOP-RECOVERY-FAILURE');
  await handoffNativeFailure(s,a,'Prompt is too long');a.delayedExit=true;
  const receipt=await s.service.submit(s.taskId,{clientInputId:randomUUID(),text:'STOP-RECOVERY-CONTINUE',expectedSelectionRevision:s.service.snapshot(s.taskId).selectionRevision});
  await until(()=>!!s.runs.closingForTask(s.taskId)&&!s.service.isDispatching(s.taskId));
  expect(s.service.snapshot(s.taskId).portableRecovery?.phase).toBe('closing');
  expect(s.store.turn(receipt.turnId)?.status).toBe('accepted');
  await s.service.stop(s.taskId);
  a.events.emit({type:'exit',code:0,signal:null});await until(()=>!s.runs.closingForTask(s.taskId));
  await new Promise(r=>setTimeout(r,10));
  expect(s.instances).toHaveLength(1);expect(s.service.status(s.taskId)).toBe('stopped');expect(s.store.turn(receipt.turnId)?.native_turn_id).toBeNull();
  const snap=s.service.snapshot(s.taskId);
  const head=snap.queued[0];
  await s.service.resumeQueued(s.taskId,snap.selectionRevision,head.turnId,head.version,{} as never);
  await until(()=>s.instances.length===2&&s.instances[1].turns.length===1);
  expect(s.instances[1].turns[0].text).toBe('STOP-RECOVERY-CONTINUE');
  expect(handoffResetCount(s)).toBe(1);
  expect(s.instances[1].opened.resumeNativeId).toBeUndefined();
});

it('B17 bounds portable recovery to one retirement for a queued input even if the replacement has no space',async()=>{
  let reportFull=false;
  const s=setup(undefined,undefined,instance=>{
    instance.contextUsage=async()=>reportFull?{usedTokens:95_000,windowTokens:100_000}:undefined;
  });
  const old=await s.send('RESET-LIMIT-FIRST');old.finish('RESET-LIMIT-HISTORY');
  await until(()=>s.service.status(s.taskId)==='completed');await s.send('RESET-LIMIT-FAILURE');
  await handoffNativeFailure(s,old,'Prompt is too long');reportFull=true;
  const receipt=await s.service.submit(s.taskId,{clientInputId:randomUUID(),text:'RESET-LIMIT-CONTINUE',expectedSelectionRevision:s.service.snapshot(s.taskId).selectionRevision});
  await until(()=>!!s.service.snapshot(s.taskId).portableRecovery?.reasons.some(r=>r.includes('新会话仍需恢复'))&&!s.service.isDispatching(s.taskId));
  expect(s.instances).toHaveLength(2);expect(s.instances[1].turns).toHaveLength(0);
  expect(s.store.turn(receipt.turnId)).toMatchObject({status:'accepted',native_turn_id:null});
  expect(handoffResetCount(s)).toBe(1);
  reportFull=false;
  s.store.tx(emit=>emit(s.taskId,'directory.released',{}));
  await until(()=>s.store.turn(receipt.turnId)?.status==='started');
  expect(s.instances).toHaveLength(2);expect(s.instances[1].turns.map(t=>t.text)).toEqual(['RESET-LIMIT-CONTINUE']);
  expect(handoffResetCount(s)).toBe(1);
});

it.each([false,true])('BUG handoff service: 95k/100k occupied native context preflights capacity before sending (oversized current=%s)',async oversized=>{
  const s=setup(undefined,undefined,instance=>{
    if(instance.driverId==='codex-app-server')instance.contextUsage=async()=>instance.opened.resumeNativeId?{usedTokens:95_000,windowTokens:100_000}:undefined;
  });
  const original=await visitClaude(s);await until(()=>s.service.status(s.taskId)==='completed');
  await s.change('a');await until(()=>!!s.instances[2]?.opened?.resumeNativeId);
  const resumed=s.instances[2];expect(resumed.opened.resumeNativeId).toBe(original.nativeId);
  const large='CAPACITY-CURRENT-BEGIN:'+ '中'.repeat(31_000)+ ':CAPACITY-CURRENT-END';
  if(oversized){
    const failed=await handoffFailedSubmit(s,large);
    expect(JSON.parse(s.store.inputForTurn(failed)!.input_ref).text).toBe(large);
    expect(s.instances).toHaveLength(3);expect(resumed.turns).toHaveLength(0);expect(resumed.history).toHaveLength(0);
    expect(handoffResetCount(s)).toBe(0);
    expect(s.store.items(s.taskId).map(i=>JSON.stringify(i.payload)).join('\n')).toContain('原请求未被截断');
  }else{
    const fresh=await s.send('CAPACITY-EXPLICIT-CONTINUE');
    expect(fresh).not.toBe(resumed);expect(fresh.opened.resumeNativeId).toBeUndefined();expect(fresh.nativeId).not.toBe(original.nativeId);
    expect(resumed.turns).toHaveLength(0);expect(resumed.history).toHaveLength(0);
    expect(fresh.history.join('\n')).toContain('Claude reply');expect(fresh.history.join('\n')).toContain('original reply');
    expect(fresh.turns.map(t=>t.text)).toEqual(['CAPACITY-EXPLICIT-CONTINUE']);expect(handoffRecoveryReceipts(s).at(-1)?.kind).toBe('full');expect(handoffResetCount(s)).toBe(1);
  }
});

it('BUG handoff service: readHistory is paginated and bound to the task/current revision with byte-exact UTF-8 chunks',()=>{
  const s=handoffSources();
  const body='HISTORY-READER-BEGIN-甲'+ '历史😀'.repeat(1800)+':HISTORY-READER-END';
  const id=s.write('reader',body);
  for(let i=0;i<25;i++)s.write(`list-${i}`,`READER-LIST-${i}`);
  const transfer=s.h.prepare(s.taskId,s.target,null,900)!;
  const handoffRow=s.db.prepare('SELECT item_id FROM agent_items WHERE task_id=? AND native_key=?').pluck().get(s.taskId,`transfer:${transfer.id}`) as string;
  const first=s.h.readHistory(s.taskId,{}) as {items:Array<{itemId:string;ordinal:number}>;nextBeforeOrdinal:number|null};
  expect(first.items).toHaveLength(20);expect(first.nextBeforeOrdinal).not.toBeNull();
  const second=s.h.readHistory(s.taskId,{beforeOrdinal:first.nextBeforeOrdinal!}) as typeof first;
  expect(second.items.length).toBeGreaterThan(0);expect(second.nextBeforeOrdinal).toBeNull();
  expect([...first.items,...second.items].map(item=>item.itemId)).toContain(id);
  expect(new Set([...first.items,...second.items].map(item=>item.itemId)).size).toBe(first.items.length+second.items.length);
  expect([...first.items,...second.items].map(item=>item.itemId)).not.toContain(handoffRow);
  const other=s.service.create({projectId:null,dirId:null,cwd:'/work',title:'private unrelated task',profileId:'a',tier:'ask'}).taskId;
  expect(()=>s.h.readHistory(other,{itemId:id})).toThrow(/本任务/);
  expect(()=>s.h.readHistory(s.taskId,{itemId:handoffRow})).toThrow();
  const readChunk=(offset=0,revision=1)=>s.h.readHistory(s.taskId,{itemId:id,offset,revision}) as {chunk:string;next:number|null;totalBytes:number;revision:number;sourceKind:string};
  const original=s.store.readItemBody(s.taskId,id)!.text;
  const chunks:string[]=[];let offset:number|null=0;
  while(offset!==null){const page=readChunk(offset);expect(page.revision).toBe(1);expect(page.sourceKind).toBe('history');expect(Buffer.byteLength(page.chunk)).toBeLessThanOrEqual(4096);chunks.push(page.chunk);offset=page.next;}
  expect(chunks.length).toBeGreaterThan(1);expect(chunks.join('')).toBe(original);expect(JSON.parse(chunks.join(''))).toEqual({text:body});
  expect(()=>readChunk(Buffer.from(original).indexOf(Buffer.from('甲'))+1)).toThrow(/偏移/);
  expect(s.write('reader','HISTORY-READER-REVISION-2')).toBe(id);
  expect(()=>readChunk(0,1)).toThrow(/修订/);
  expect(JSON.parse(readChunk(0,2).chunk)).toEqual({text:'HISTORY-READER-REVISION-2'});
});

it('B07 preserves the authoritative omission total through a legacy long-history preview', () => {
  const s = handoffSources(), id = randomUUID();
  const omissions = Array.from({length:334},()=>({itemId:randomUUID(),reason:'old history exceeded budget'}));
  const itemId = s.store.recordTransfer({id,taskId:s.taskId,bindingId:s.target,turnId:null,kind:'full',
    text:'long-history '.repeat(4000),covered:[],omissions});
  const old = JSON.parse(s.store.itemById(s.taskId,itemId)!.payloadJson);
  delete old.omittedCount; delete old.receiptVersion;
  s.db.prepare('UPDATE agent_items SET payload_ref=? WHERE item_id=?').run(JSON.stringify(old),itemId);
  const preview = s.service.historyItems(s.taskId,[itemId])[0].payload;
  expect(preview.omittedCount).toBe(334);
  expect(preview.omissions.length).toBeLessThanOrEqual(20);
  expect(JSON.parse(s.store.readItemBody(s.taskId,itemId)!.text).omissions).toHaveLength(334);
});

/**
 * B21 frozen windows test, requires the launch/run map named contextWindows
 * (adjust private test fixture property only if final implementation uses a different name).
 */
it('B21 uses the opening Provider window for an old run and the new window only on a new run',async()=>{
  let configured=20_000;
  const s=setup(async i=>({
    driverId:'codex-app-server',executable:{path:'/synthetic',version:'0.169.0'},env:{},
    stateRoot:'/state/a',compatibility:{account:i.profileId},settingSources:['project'],extraArgs:[],
    model:'native-default',contextWindows:{'native-default':configured},
  }),undefined,instance=>{instance.contextUsage=async()=>({usedTokens:0,model:'native-default'});});
  const a=await s.send('WINDOW-SNAPSHOT-FIRST');
  const oldRun=s.runs.runForTask(s.taskId)!.runId;
  a.finish('OLD-RUN-FIRST-DONE');
  await until(()=>s.service.status(s.taskId)==='completed');
  configured=1_000_000;
  // Put independently completed external items on the task. New history must be measured
  // against the old RUN's real/frozen window, not against the live Provider setting.
  const sourceBinding=handoffTarget(s,s.taskId,'external-source');
  const sourceRun=randomUUID();
  s.store.insertRun({runId:sourceRun,taskId:s.taskId,projectId:null,driverId:'codex-app-server',bindingId:sourceBinding,generation:1,
    owner:{instanceId:'test',pid:process.pid,startedAt:null},launchPlanHash:'c'.repeat(64)});
  s.store.finishRun(sourceRun,s.taskId,'stopped',null);
  const write=(key:string,text:string)=>s.store.upsertItem({taskId:s.taskId,turnId:null,runId:sourceRun,
    nativeKey:'capacity-external:'+key,type:'assistant_message',payload:{text},terminalState:'completed'});
  write('large-old','OLD-LARGE-EXTERNAL:'+ 'x'.repeat(13_000));write('small-old','OLD-SMALL-EXTERNAL');
  expect(await s.send('WINDOW-SNAPSHOT-OLD-RUN')).toBe(a);
  expect(s.runs.runForTask(s.taskId)!.runId).toBe(oldRun);
  expect(a.history.join('\n')).toContain('OLD-SMALL-EXTERNAL');
  expect(a.history.join('\n')).not.toContain('OLD-LARGE-EXTERNAL');
  a.finish('OLD-RUN-FINISHED');
  await until(()=>s.service.status(s.taskId)==='completed');
  await s.runs.close(oldRun);
  await until(()=>!s.runs.closingForTask(s.taskId));
  write('large-new','NEW-LARGE-EXTERNAL:'+ 'y'.repeat(13_000));write('small-new','NEW-SMALL-EXTERNAL');
  const b=await s.send('WINDOW-SNAPSHOT-NEW-RUN');
  expect(b).not.toBe(a);
  expect(b.history.join('\n')).toContain('NEW-LARGE-EXTERNAL');
  expect(b.history.join('\n')).toContain('NEW-SMALL-EXTERNAL');
  // Previously accepted omission is not backfilled when a later run has more capacity.
  expect(b.history.join('\n')).not.toContain('OLD-LARGE-EXTERNAL');
});

it('records an explicit same-profile model effort change once, not repeated selections', async () => {
  const s = setup(); const revision = () => s.service.snapshot(s.taskId).selectionRevision;
  await s.service.switchProfile(s.taskId, 'a', revision(), 'm1', 'high');
  await s.service.switchProfile(s.taskId, 'a', revision(), 'm1', 'high');
  const notices = s.store.items(s.taskId).filter(i => i.type === 'provider_switch' && i.payload.kind === 'model_choice');
  expect(notices).toHaveLength(1);
  expect(notices[0].payload).toMatchObject({ toModel: 'm1', toEffort: 'high' });
});

it('records one accepted configuration acknowledgement for repeated ordinary dispatches',async()=>{
  const s=setup(),a=await s.send('first');a.finish('done');await until(()=>!!s.service.snapshot(s.taskId).run?.models?.length);
  await s.service.switchProfile(s.taskId,'a',s.service.snapshot(s.taskId).selectionRevision,'native-default','high');
  const b=await s.send('second');expect(b.turns.at(-1)?.effort).toBe('high');b.finish('done');
  const c=await s.send('third');expect(c.turns.at(-1)?.effort).toBe('high');
  const acknowledgements=s.store.items(s.taskId).filter(i=>i.type==='provider_switch'&&i.payload.kind==='model_choice_ack');
  expect(acknowledgements).toHaveLength(1);expect(acknowledgements[0].payload).toMatchObject({toModel:'native-default',toEffort:'high',future:false});
});
