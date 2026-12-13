import Database from 'better-sqlite3';
import { afterEach, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { lstatSync, mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { runBundledMigrations } from '../../db/migrations';
import type { RunContext } from '../applications/run-registry';
import { AgentStore } from './agent-store';
import { AgentRunService } from './agent-run-service';
import { AgentTaskService } from './agent-task-service';
import { DelegationService } from './delegation-service';
import { GitWorkspaces, runWorkspaceCommand } from './git-workspaces';
import { directoryIdentity } from './directory-queue';
import { HostBusinessRequests } from './host-business-requests';
import { HandoffService } from './handoff';
import { Emitter, type AgentDriver, type DriverInstance, type DriverOpenOptions, type TurnInput } from './driver';
import type { DriverId } from './capabilities';
import { until, tick } from './test-doubles';
import {ScheduleService} from '../schedules/service';
let pid = 50000;
const goals = new Map<string, { objective: string; status: string; createdAt: number; updatedAt: number }>();
class Instance implements DriverInstance {
  events = new Emitter(); on = this.events.on.bind(this.events); turns: TurnInput[] = []; history: string[] = []; options!: DriverOpenOptions; nativeId = ''; delayedExit = false;
  interrupts = 0;
  steers: TurnInput[] = [];
  constructor(readonly driverId: DriverId) {}
  async open(o: DriverOpenOptions) {
    this.options = o;
    this.nativeId = o.resumeNativeId ?? randomUUID();
    this.events.emit({ type: 'process', pid: ++pid });
    const goal = o.resumeNativeId ? goals.get(this.nativeId) : undefined;
    if (goal?.status === 'paused') this.events.emit({
      type: 'goal', objective: goal.objective, status: 'paused', nativeCreatedAt: goal.createdAt, nativeUpdatedAt: goal.updatedAt,
    });
    return { nativeId: this.nativeId, confirmed: true, defaultModel: 'test' };
  }
  async injectHistory(t: string) { this.history.push(t); }
  async startTurn(t: TurnInput) { this.turns.push(t); const id = `turn-${this.turns.length}`; this.events.emit({ type: 'turn.started', nativeTurnId: id, clientInputId: t.clientInputId }); return { nativeTurnId: id }; }
  async steer(t: TurnInput) { this.steers.push(t); }
  finish(text = 'done') { const id = `turn-${this.turns.length}`; this.events.emit({ type: 'item.completed', nativeItemId: id, itemType: 'agentMessage', payload: { id, type: 'agentMessage', text } }); this.events.emit({ type: 'turn.completed', nativeTurnId: id, status: 'completed' }); }
  async respond() {} async interrupt() { this.interrupts++; } async close() { if (!this.delayedExit) this.exit(); }
  exit() { this.events.emit({ type: 'exit', code: 0, signal: null }); }
  async goal(op: { kind: string; objective?: string }) {
    if (op.kind === 'clear') { goals.delete(this.nativeId); this.events.emit({ type: 'goal', objective: null, status: 'cleared' }); return; }
    const old = goals.get(this.nativeId), g = { objective: op.objective ?? old?.objective ?? 'goal', status: op.kind === 'pause' ? 'paused' : 'active', createdAt: old?.createdAt ?? Date.now(), updatedAt: (old?.updatedAt ?? 0) + 1 };
    goals.set(this.nativeId, g); this.events.emit({ type: 'goal', objective: g.objective, status: g.status as 'active' | 'paused', nativeCreatedAt: g.createdAt, nativeUpdatedAt: g.updatedAt });
  }
  async goalState() { return goals.get(this.nativeId) ?? null; }
}
const cleanups: (() => Promise<void>)[] = []; afterEach(async () => { for (const f of cleanups.splice(0)) await f(); });
function fixture(command?: typeof runWorkspaceCommand, managedModelOffered?: (profileId: string, model: string, effort?: string) => boolean) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'm14-delegation-'))), root = join(base, 'work'), home = join(base, 'home'), db = new Database(':memory:'); mkdirSync(root); mkdirSync(home); db.pragma('foreign_keys=ON'); runBundledMigrations(db);
  const store = new AgentStore(db), instances: Instance[] = [];
  const driver: AgentDriver = { id: 'codex-app-server', command: 'fixture', create: () => { const i = new Instance('codex-app-server'); instances.push(i); return i; } };
  const runs = new AgentRunService({ store, drivers: new Map([['codex-app-server', driver]]), processes: { read: p => ({ pid: p, startedAt: 'fixture-process-birth' }), state: () => 'unknown' }, host: { instanceId: 'fixture', pid: process.pid, startedAt: null } });
  let revision = 'r1', drained = true, trustedRead = false;
  const profile = (id: string) => { if (!['main', 'child'].includes(id)) throw Error('unknown profile'); return { profileId: id, driverId: 'codex-app-server' as const, name: id, revision, available: true, trustedRead, models: ['test'] }; };
  const tasks = new AgentTaskService({ store, runs, profileDriver: () => 'codex-app-server', resolveLaunch: async () => ({ driverId: 'codex-app-server', executable: { path: '/fixture', version: '0.169.0' }, env: {}, stateRoot: join(root, 'state'), compatibility: {}, extraArgs: [] }) });
  const git = new GitWorkspaces({ store, home, command });
  const co = new DelegationService({ store, runs, tasks, git, profile, profiles: () => [profile('main'), profile('child')], managedModelOffered, roots: id => [git.workspace(id)?.path ?? root], project: () => ({ id: 'fixture-project', name: 'Fixture' }), drained: async () => drained });
  const taskId = tasks.create({ projectId: null, dirId: null, cwd: root, title: 'parent', profileId: 'main', tier: 'ask' }).taskId; co.setMode(taskId, true);
  cleanups.push(async () => { await co.close(); for (const t of store.tasksWithQueue()) for (const q of store.queuedTurns(t)) tasks.cancelQueued(t, q.turn_id); instances.forEach(i => { i.delayedExit = false; }); await runs.closeAll(); await tick(20); db.close(); rmSync(base, { recursive: true, force: true }); });
  const send = async (text: string, id = taskId) => { const r = await tasks.submit(id, { text, clientInputId: randomUUID(), expectedSelectionRevision: tasks.snapshot(id).selectionRevision }); await until(() => instances.some(i => i.turns.some(t => t.clientInputId === store.turn(r.turnId)?.client_input_id)), 5000); return instances.find(i => i.turns.some(t => t.clientInputId === store.turn(r.turnId)?.client_input_id))!; };
  const delegate = (requestKey: string = randomUUID(), id = taskId, workspaceMode?: 'worktree') => co.delegate(runs.runForTask(id)!.runId, { requestKey, profileId: 'child', profileRevision: revision, title: 'child', instructions: 'child work', workspaceMode });
  return { root, db, store, runs, tasks, git, co, taskId, instances, send, delegate, setRead: (value: boolean) => { trustedRead = value; }, setRevision: (s: string) => { revision = s; }, setDrained: (b: boolean) => { drained = b; } };
}

// A switched parent owns portable history from an earlier binding; use the same
// native context receipt as the reported failure (not a mocked handoff budget).
async function contextPressureParent(f: ReturnType<typeof fixture>, genuineLateHistory = false) {
  const first = await f.send('EARLIER-BINDING-QUESTION');
  first.finish('EARLIER-BINDING-ANSWER');
  await until(() => f.tasks.status(f.taskId) === 'completed');
  const previousRun = f.runs.runForTask(f.taskId)!;
  const previousBinding = previousRun.bindingId;
  const changed = await f.tasks.switchProfile(f.taskId, 'child', f.tasks.snapshot(f.taskId).selectionRevision);
  expect(changed.ok).toBe(true);
  await until(() => !f.tasks.snapshot(f.taskId).switching, 5000);
  const parent = await f.send('PARENT-DELEGATION-QUESTION');
  const oldBinding = f.runs.runForTask(f.taskId)!.bindingId;
  expect(oldBinding).not.toBe(previousBinding);
  if (genuineLateHistory) {
    // A persisted historical item from the former binding that arrived after its initial transfer.
    // Unlike a future child-result card, it actually requires another history handoff.
    f.store.upsertItem({ taskId: f.taskId, turnId: null, runId: previousRun.runId, nativeKey: 'genuine-late-history',
      type: 'assistant_message', payload: { text: 'LATE-HISTORY-FROM-FORMER-BINDING' }, terminalState: 'completed' });
  }
  parent.events.emit({ type: 'native', name: 'thread/tokenUsage/updated',
    payload: { threadId: parent.nativeId, tokenUsage: { last: { totalTokens: 357_298 }, modelContextWindow: 475_000 } } });
  expect(f.db.prepare("SELECT json_extract(payload,'$.usedTokens') FROM agent_events WHERE task_id=? AND event_type='binding.context_usage' ORDER BY seq DESC LIMIT 1").pluck().get(f.taskId)).toBe(357_298);
  return { parent, oldBinding };
}

const portableResets = (f: ReturnType<typeof fixture>) => f.db.prepare(
  "SELECT COUNT(*) FROM agent_events WHERE task_id=? AND event_type='binding.portable_reset'").pluck().get(f.taskId);
const nativeInputCount = (f: ReturnType<typeof fixture>, id: string) =>
  f.instances.flatMap(instance => instance.turns).filter(turn => turn.clientInputId === id).length;
function nativeInstanceForTurn(f: Pick<ReturnType<typeof fixture>,'store'|'instances'>, turnId: string) {
  const clientInputId = f.store.turn(turnId)?.client_input_id;
  const instance = f.instances.find(value => value.turns.some(input => input.clientInputId === clientInputId));
  if (!instance) throw new Error('native input not found: ' + turnId);
  return instance;
}

it.each([false,true])('renews the original managed profile before claiming an existing turn (ended=%s)',async ended=>{
  const f=fixture();
  const {turn}=f.store.acceptTurn({taskId:f.taskId,clientInputId:'original-queued-work',text:'Continue the original Work',sourceKind:'system'});
  let release!:()=>void;
  const refresh=vi.fn(()=>new Promise<void>(resolve=>{release=resolve;}));
  const claim=vi.fn(()=>true);
  f.co.attachManagedWork({isManagedTask:id=>id===f.taskId,isWorkOwnedTask:id=>id===f.taskId,
    refreshWorkProfile:refresh,claim,hasCurrentClaim:()=>true,conflictsWithIdentity:()=>false,beforeNativeIssue:()=>true});
  const ready=f.co.beforeDispatch(f.taskId,turn.turn_id);
  expect(refresh).toHaveBeenCalledExactlyOnceWith(f.taskId);
  expect(claim).not.toHaveBeenCalled();
  if(ended)f.store.endTurn(turn.turn_id,'canceled','controlled-stop-during-recheck');
  release();
  expect(await ready).toBe(!ended);
  if(ended)expect(claim).not.toHaveBeenCalled();
  else expect(claim).toHaveBeenCalledExactlyOnceWith(f.taskId,turn.turn_id);
});

it('admits an exact live offering for managed delegation and rechecks it without admitting ordinary delegation', async () => {
  let available = true;
  const model = 'live-codex-model', effort = 'high';
  const f = fixture(undefined, (profileId, selected, selectedEffort) =>
    available && profileId === 'child' && selected === model && selectedEffort === effort);
  f.setRead(true);
  await f.send('parent source');
  const runId = f.runs.runForTask(f.taskId)!.runId;
  const input = { requestKey: 'live-offering', profileId: 'child', profileRevision: 'r1', title: 'reviewer',
    instructions: 'review current version', model, access: 'read' as const };
  await expect(f.co.delegate(runId, input)).rejects.toThrow('配置或模型已经变化');
  expect(() => f.co.managedTarget(input.profileId, model, 'low')).toThrow('配置或模型已经变化');
  const managed = new Set([f.taskId]);
  f.co.attachManagedWork({ isManagedTask: id => managed.has(id), isWorkOwnedTask: id => managed.has(id),
    claim: () => true, hasCurrentClaim: () => true, conflictsWithIdentity: () => false, beforeNativeIssue: () => true });
  expect(f.co.managedTarget(input.profileId, model, effort).revision).toBe('r1');
  const receipt = await f.co.delegateManaged(runId, input, { effort, assertAuthorized: () => {}, acceptOriginal: () => {
    const child = f.db.prepare('SELECT child_task_id FROM agent_delegations WHERE parent_task_id=? AND request_key=?')
      .pluck().get(f.taskId, input.requestKey) as string;
    managed.add(child);
  } });
  await until(() => !!f.runs.runForTask(receipt.childTaskId)?.turnId, 5000);
  expect(f.tasks.snapshot(receipt.childTaskId).selection).toMatchObject({ profileId: 'child', model, effort });
  available = false;
  expect(() => f.co.assertTargetCurrent(receipt.childTaskId)).toThrow('配置或模型已经变化');
  expect(() => f.co.managedTarget(input.profileId, model, effort)).toThrow('配置或模型已经变化');
}, 15000);

it('managed rework uses the exact previous M14 child and one new original turn, retaining the native binding (synthetic driver and admission only)',async()=>{
  const f=fixture();f.setRead(true);
  await f.send('parent source');const parentRun=f.runs.runForTask(f.taskId)!;
  const managed=new Set([f.taskId]);
  f.co.attachManagedWork({isManagedTask:id=>managed.has(id),isWorkOwnedTask:id=>managed.has(id),claim:()=>true,hasCurrentClaim:()=>true,conflictsWithIdentity:()=>false,beforeNativeIssue:()=>true});
  const input={requestKey:'managed-initial',profileId:'child',profileRevision:'r1',title:'managed reader',instructions:'current contract',model:'test',access:'read' as const};
  const original=await f.co.delegateManaged(parentRun.runId,input,{assertAuthorized:()=>{},acceptOriginal:()=>{
    const id=f.db.prepare('SELECT child_task_id FROM agent_delegations WHERE parent_task_id=? AND request_key=?').pluck().get(f.taskId,input.requestKey) as string;
    expect(id).toBeTruthy();managed.add(id);
  }});
  await until(()=>!!f.runs.runForTask(original.childTaskId)?.turnId,5000);
  const firstRun=f.runs.runForTask(original.childTaskId)!,instance=nativeInstanceForTurn(f,firstRun.turnId!);
  const old=f.db.prepare('SELECT attempt_id,ordinal,child_turn_id FROM agent_delegation_attempts WHERE delegation_id=?').get(original.delegationId) as {attempt_id:string;ordinal:number;child_turn_id:string};
  const options={delegationId:original.delegationId,previousAttemptId:old.attempt_id,childTaskId:original.childTaskId,assertNoticeUnissued:vi.fn(),assertAuthorized:()=>{},acceptOriginal:()=>{}};
  const redo={...input,requestKey:'managed-rework',instructions:'new authorized contract'};
  expect(()=>f.co.reattemptManaged(parentRun.runId,redo,options)).toThrow('尚未安全结束');
  instance.finish('old original result');
  await until(()=>!f.runs.runForTask(original.childTaskId)&&!f.runs.closingForTask(original.childTaskId)&&!f.co.blocked(original.childTaskId)&&!!f.db.prepare("SELECT 1 FROM agent_delegation_attempts WHERE attempt_id=? AND notified_at IS NOT NULL").get(old.attempt_id),5000);
  expect(()=>f.co.reattemptManaged(parentRun.runId,{...redo,access:'write'},options)).toThrow('访问合同');
  const before=f.db.prepare('SELECT COUNT(*) FROM agent_tasks').pluck().get();
  const noticeId=f.store.turnByClientInput(f.taskId,'result-'+old.attempt_id)!.turn_id;
  const previous=()=>f.store.inputForTurn(noticeId);
  expect(previous()).toMatchObject({status:'accepted',source_kind:'notification',run_id:null,native_turn_id:null});
  options.assertNoticeUnissued.mockImplementationOnce(()=>{throw Error('notice already admitted');});
  expect(()=>f.co.reattemptManaged(parentRun.runId,redo,options)).toThrow('notice already admitted');
  expect(options.assertNoticeUnissued).toHaveBeenCalledWith(noticeId);
  expect(previous()?.status).toBe('accepted');
  expect(()=>f.co.reattemptManaged(parentRun.runId,redo,{...options,acceptOriginal:()=>{throw Error('binding failed');}})).toThrow('binding failed');
  expect(previous()?.status).toBe('accepted');
  expect(f.db.prepare('SELECT count(*) FROM agent_delegation_attempts WHERE delegation_id=?').pluck().get(original.delegationId)).toBe(1);
  const second=f.co.reattemptManaged(parentRun.runId,redo,options);
  expect(previous()).toMatchObject({status:'canceled',error_code:'BOT_RESULT_SUPERSEDED_BY_REWORK',run_id:null,native_turn_id:null});
  expect(second.childTaskId).toBe(original.childTaskId);expect(second.delegationId).toBe(original.delegationId);expect(second.attemptId).not.toBe(old.attempt_id);
  expect(f.co.reattemptManaged(parentRun.runId,redo,options)).toMatchObject({childTaskId:original.childTaskId,attemptId:second.attemptId,duplicate:true});
  expect(options.assertNoticeUnissued).toHaveBeenCalledTimes(3);
  expect(()=>f.co.reattemptManaged(parentRun.runId,{...redo,instructions:'different'},options)).toThrow('其他来源、合同或尝试');
  const next=f.db.prepare('SELECT ordinal,child_turn_id,input_ref FROM agent_delegation_attempts WHERE attempt_id=?').get(second.attemptId) as {ordinal:number;child_turn_id:string;input_ref:string};
  expect(next.ordinal).toBe(old.ordinal+1);expect(next.child_turn_id).not.toBe(old.child_turn_id);expect(JSON.parse(next.input_ref)).toMatchObject({requestKey:redo.requestKey,sourceTaskId:f.taskId,parentRunId:parentRun.runId,parentTurnId:parentRun.turnId});
  expect(f.db.prepare('SELECT COUNT(*) FROM agent_tasks').pluck().get()).toBe(before);
  await until(()=>f.store.turn(next.child_turn_id)?.status==='started',5000);
  const resumed=f.runs.runForTask(original.childTaskId)!;expect(resumed.bindingId).toBe(firstRun.bindingId);
  expect(nativeInstanceForTurn(f,next.child_turn_id).nativeId).toBe(instance.nativeId);
  expect(nativeInputCount(f,f.store.turn(next.child_turn_id)!.client_input_id)).toBe(1);
  nativeInstanceForTurn(f,next.child_turn_id).finish('second exact result');
  await until(()=>f.store.turn(next.child_turn_id)?.status==='completed',5000);
},15000);

it.each([false, true])('D41: child result references do not cause portable reset at low handoff budget (user stopped=%s)', async stopped => {
  const f = fixture(), { parent, oldBinding } = await contextPressureParent(f);
  const objective = 'D41 finish delegated work';
  await f.tasks.goal(f.taskId, { kind: 'set', objective });
  const children = [await f.delegate('D41-first'), ...(stopped ? [await f.delegate('D41-second')] : [])];
  parent.finish();
  await until(() => !!f.runs.runForTask(children[0].childTaskId)?.turnId, 5000);
  expect(f.store.goal(f.taskId)).toMatchObject({ objective, status: 'paused', pausedReason: 'waiting_children', bindingId: oldBinding });
  if (stopped) await f.tasks.stop(f.taskId);
  for (const child of children) {
    await until(() => !!f.runs.runForTask(child.childTaskId)?.turnId, 5000);
    nativeInstanceForTurn(f, f.runs.runForTask(child.childTaskId)!.turnId!).finish('D41-RESULT-' + child.childTaskId);
    await until(() => f.store.turns(f.taskId).some(row => row.client_input_id.startsWith('result-') &&
      f.store.turns(f.taskId).filter(t => t.client_input_id.startsWith('result-')).length === children.indexOf(child) + 1), 5000);
  }
  const notifications = f.store.turns(f.taskId).filter(row => row.source_kind === 'notification');
  const cards = f.store.items(f.taskId).filter(row => row.type === 'notification' && row.payload?.sourceKind === 'child_result');
  expect(notifications).toHaveLength(children.length);
  expect(cards).toHaveLength(children.length);
  const handoffs = new HandoffService(f.store);
  // The timeline card deliberately has no turn_id. The result reference nevertheless has a durable notification turn.
  expect(cards.every(card => card.turnId === null)).toBe(true);
  expect(handoffs.hasHistory(f.taskId, oldBinding, notifications[0].turn_id)).toBe(false);
  expect(handoffs.prepare(f.taskId, oldBinding, notifications[0].turn_id, 16000)).toBeNull();
  let userTurnId: string | undefined;
  if (stopped) {
    expect(f.store.goal(f.taskId)).toMatchObject({ status: 'paused', pausedReason: 'user' });
    userTurnId = (await f.tasks.submit(f.taskId, { text: 'D41 manual continuation', clientInputId: randomUUID(),
      expectedSelectionRevision: f.tasks.snapshot(f.taskId).selectionRevision })).turnId;
  }
  for (const row of notifications) {
    await until(() => f.store.turn(row.turn_id)?.status === 'started', 5000);
    expect(f.runs.runForTask(f.taskId)?.bindingId).toBe(oldBinding);
    expect(nativeInputCount(f, row.client_input_id)).toBe(1);
    expect(nativeInstanceForTurn(f, row.turn_id).nativeId).toBe(parent.nativeId);
    expect(handoffs.hasHistory(f.taskId, oldBinding, row.turn_id)).toBe(false);
    if (!stopped) await until(() => f.store.goal(f.taskId)?.status === 'active');
    nativeInstanceForTurn(f, row.turn_id).finish('D41 received ' + row.turn_id);
    await until(() => f.store.turn(row.turn_id)?.status === 'completed');
    expect(handoffs.hasHistory(f.taskId, oldBinding, null)).toBe(false);
  }
  if (userTurnId) {
    await until(() => f.store.turn(userTurnId!)?.status === 'started', 5000);
    nativeInstanceForTurn(f, userTurnId).finish('D41 received user');
    await until(() => f.store.turn(userTurnId!)?.status === 'completed');
    expect(f.store.goal(f.taskId)).toMatchObject({ status: 'paused', pausedReason: 'user' });
  }
  expect(portableResets(f)).toBe(0);
  expect(f.tasks.snapshot(f.taskId).portableRecovery).toBeNull();
  expect(f.co.view(f.taskId).children.map(row => row.state)).toEqual(children.map(() => 'delivered'));
  expect(f.store.queuedTurns(f.taskId)).toEqual([]);
  expect(f.store.items(f.taskId).filter(row => row.type === 'notification').map(row => row.itemId)).toEqual(cards.map(row => row.itemId));
  const newBinding = f.store.createBinding({ task_id: f.taskId, driver_id: 'codex-app-server', profile_id: 'external',
    continuation_hash: 'e'.repeat(64), state_root: '/fixture/external', cwd_identity: '/work' });
  const transferred = handoffs.prepare(f.taskId, newBinding, null, 16000)!;
  // Results delivered to the old native session remain actual history for a different session.
  for (const card of cards) expect(transferred.covered).toContainEqual({ itemId: card.itemId, revision: card.revision });
}, 20_000);

it.each(['unknown', 'canceled'] as const)('D41: exact reference excludes only the right card and respects terminal receipt %s', async terminal => {
  const f = fixture(), { parent, oldBinding } = await contextPressureParent(f);
  const r = await f.delegate('D41-exact-reference');
  const runId = f.runs.runForTask(f.taskId)!.runId;
  parent.finish();
  await until(() => !!f.runs.runForTask(r.childTaskId)?.turnId, 5000);
  await f.tasks.stop(f.taskId);
  nativeInstanceForTurn(f, f.runs.runForTask(r.childTaskId)!.turnId!).finish('D41-RESULT');
  await until(() => f.co.observe(f.taskId, r.childTaskId)[0]?.state === 'queued_for_parent', 5000);
  const pending = f.store.queuedTurns(f.taskId)[0];
  const card = f.store.items(f.taskId).find(item => item.type === 'notification' && item.payload?.sourceKind === 'child_result')!;
  const duplicate = f.store.addHostItem(f.taskId, null, 'notification', card.payload);
  const general = f.store.addHostItem(f.taskId, null, 'notification', { sourceKind: 'system', text: 'ordinary notice' });
  const handoffs = new HandoffService(f.store);
  const portableIds = () => {
    const receipt = handoffs.prepare(f.taskId, oldBinding, null, 16000)!;
    return [...receipt.covered, ...receipt.omissions].map(item => item.itemId);
  };
  expect(portableIds()).toEqual(expect.arrayContaining([duplicate,general]));
  expect(portableIds()).not.toContain(card.itemId);
  // A dispatching notification is still in flight and cannot be replayed as history.
  f.store.dispatchTurn(pending.turn_id, runId);
  expect(portableIds()).not.toContain(card.itemId);
  // Unknown delivery without native receipt stays historical; cancellation before native start stays excluded.
  f.store.endTurn(pending.turn_id, terminal);
  expect(portableIds().includes(card.itemId)).toBe(terminal === 'unknown');
  expect(f.store.itemById(f.taskId, card.itemId)).toBeDefined();
}, 10_000);

it('D41: real history still blocks unsafe goal migration and explicit native goal clear unlocks the original queued result', async () => {
  const f = fixture(), { parent, oldBinding } = await contextPressureParent(f);
  await f.tasks.goal(f.taskId, { kind: 'set', objective: 'D41 real history' });
  const history = f.store.addHostItem(f.taskId, null, 'notification', { sourceKind: 'system', text: 'Genuine new historical notice' });
  const child = await f.delegate('D41-real-history');
  parent.finish();
  await until(() => !!f.runs.runForTask(child.childTaskId)?.turnId, 5000);
  nativeInstanceForTurn(f, f.runs.runForTask(child.childTaskId)!.turnId!).finish('D41 REAL RESULT');
  await until(() => f.tasks.snapshot(f.taskId).portableRecovery?.phase === 'waiting' && !f.tasks.isDispatching(f.taskId), 5000);
  const pending = f.store.queuedTurns(f.taskId)[0];
  const card = f.store.items(f.taskId).find(item => item.type === 'notification' && item.payload?.sourceKind === 'child_result')!;
  expect(f.tasks.snapshot(f.taskId).portableRecovery?.reasons.join(' ')).toContain('目标卡片选择「清除」');
  expect(f.store.goal(f.taskId)).toMatchObject({ status: 'paused', pausedReason: 'waiting_children', bindingId: oldBinding });
  expect(f.store.turn(pending.turn_id)?.status).toBe('accepted');
  expect(nativeInputCount(f, pending.client_input_id)).toBe(0);
  expect(portableResets(f)).toBe(0);
  await f.tasks.goal(f.taskId, { kind: 'clear' });
  await until(() => f.store.turn(pending.turn_id)?.status === 'started', 5000);
  expect(f.store.goal(f.taskId)).toBeNull();
  expect(portableResets(f)).toBe(1);
  expect(f.runs.runForTask(f.taskId)?.bindingId).not.toBe(oldBinding);
  expect(nativeInputCount(f, pending.client_input_id)).toBe(1);
  const instance = nativeInstanceForTurn(f, pending.turn_id);
  expect(instance.history.join('\n')).toContain(history);
  expect(instance.history.join('\n')).not.toContain(card.itemId);
  expect(f.tasks.snapshot(f.taskId).portableRecovery).toBeNull();
  instance.finish('D41 received after clear');
  await until(() => f.store.turn(pending.turn_id)?.status === 'completed');
  expect(f.co.observe(f.taskId, child.childTaskId)[0].state).toBe('delivered');
  expect(f.store.goal(f.taskId)).toBeNull();
}, 15_000);

it('portable context recovery: completed child receipts keep FIFO and the directory slot until old native exit and proven drain', async () => {
  const f = fixture(), { parent, oldBinding } = await contextPressureParent(f, true);
  const children = [await f.delegate('portable-result-first'), await f.delegate('portable-result-second')];
  parent.finish();
  await until(() => !!f.runs.runForTask(children[0].childTaskId)?.turnId, 5000);
  // User-stopped main task accumulates completed results, without stopping its children.
  await f.tasks.stop(f.taskId);
  for (const [index, child] of children.entries()) {
    await until(() => !!f.runs.runForTask(child.childTaskId)?.turnId, 5000);
    nativeInstanceForTurn(f, f.runs.runForTask(child.childTaskId)!.turnId!).finish('COMPLETED-CHILD-' + index);
    await until(() => f.co.observe(f.taskId, child.childTaskId)[0]?.state === 'queued_for_parent'
      && !f.runs.runForTask(child.childTaskId) && !f.runs.closingForTask(child.childTaskId)
      && !f.co.blocked(child.childTaskId), 5000);
  }
  const notifications = f.store.queuedTurns(f.taskId);
  expect(notifications.map(row => row.source_kind)).toEqual(['notification', 'notification']);
  expect(f.co.hasUnfinishedChildren(f.taskId)).toBe(true);
  expect(f.runs.runForTask(f.taskId)).toBeUndefined();

  // The first continuation must resume the old binding to read its usage,
  // then retire it without releasing its directory slot before exit+drain proof.
  let retiring: Instance | undefined, retiringRunId: string | undefined;
  const open = f.runs.open.bind(f.runs);
  vi.spyOn(f.runs, 'open').mockImplementation(async options => {
    const handle = await open(options);
    if (options.taskId === f.taskId && handle.bindingId === oldBinding) {
      retiring = f.instances.find(instance => instance !== parent && instance.nativeId === parent.nativeId);
      expect(retiring).toBeDefined();
      retiring!.delayedExit = true;
      retiringRunId = handle.runId;
    }
    return handle;
  });
  f.setDrained(false);
  const user = await f.tasks.submit(f.taskId, { text: 'CONTINUE-AFTER-CHILDREN', clientInputId: randomUUID(),
    expectedSelectionRevision: f.tasks.snapshot(f.taskId).selectionRevision });
  const all = [...notifications.map(row => row.turn_id), user.turnId];
  await until(() => portableResets(f) === 1 || f.store.turn(all[0])?.status === 'failed', 5000);
  // Old behavior fails the first notification here with REJECTED, despite both child runs being closed.
  expect(f.store.turn(all[0])?.status).toBe('accepted');
  expect(portableResets(f)).toBe(1);
  await until(() => !!f.runs.closingForTask(f.taskId), 5000);
  expect(retiringRunId).toBeDefined();
  expect(f.co.queue.forTask(f.taskId)).toMatchObject({ state: 'active', run_id: retiringRunId });
  expect(f.instances).toHaveLength(5);
  for (const id of all) expect(nativeInputCount(f, f.store.turn(id)!.client_input_id)).toBe(0);

  retiring!.exit();
  await until(() => f.store.run(retiringRunId!)?.state === 'stopped', 5000);
  await tick(50);
  expect(f.co.queue.forTask(f.taskId)).toMatchObject({ state: 'active', run_id: retiringRunId });
  expect(f.instances).toHaveLength(5);
  expect(f.store.queuedTurns(f.taskId).map(row => row.turn_id)).toEqual(all);

  f.setDrained(true);
  let replacementBinding: string | undefined;
  for (const id of all) {
    await until(() => f.store.turn(id)?.status === 'started', 5000);
    const run = f.runs.runForTask(f.taskId)!;
    expect(run.bindingId).not.toBe(oldBinding);
    replacementBinding ??= run.bindingId;
    expect(run.bindingId).toBe(replacementBinding);
    expect(nativeInputCount(f, f.store.turn(id)!.client_input_id)).toBe(1);
    const instance = nativeInstanceForTurn(f, id);
    expect(instance.nativeId).not.toBe(parent.nativeId);
    if (id === all[0]) expect(instance.history.join('\n')).toContain('EARLIER-BINDING-ANSWER');
    instance.finish('PARENT-RECEIVED-' + id);
    await until(() => f.store.turn(id)?.status === 'completed');
  }
  expect(portableResets(f)).toBe(1);
  expect(f.co.view(f.taskId).children.map(child => child.state)).toEqual(['delivered', 'delivered']);
  expect(f.store.queuedTurns(f.taskId)).toEqual([]);
  for (const row of notifications) expect(f.store.turn(row.turn_id)?.source_kind).toBe('notification');
  for (const child of children) {
    expect(f.db.prepare('SELECT COUNT(*) FROM capability_runs WHERE task_id=?').pluck().get(child.childTaskId)).toBe(1);
  }
}, 20_000);

it('portable context recovery: a live child blocks replacement until its result is persisted and execution drains', async () => {
  const f = fixture(), { parent, oldBinding } = await contextPressureParent(f, true);
  f.setRead(true);
  const reader = (requestKey: string) => f.co.delegate(f.runs.runForTask(f.taskId)!.runId, {
    requestKey, profileId: 'child', profileRevision: 'r1', title: 'reader',
    instructions: 'read-only review', access: 'read' });
  const done = await reader('portable-complete-reader'), live = await reader('portable-live-reader');
  await until(() => [done, live].every(child => !!f.runs.runForTask(child.childTaskId)?.turnId), 5000);
  parent.finish();
  await until(() => !f.runs.runForTask(f.taskId) && !f.runs.closingForTask(f.taskId) && !f.co.blocked(f.taskId), 5000);
  await f.tasks.stop(f.taskId);
  nativeInstanceForTurn(f, f.runs.runForTask(done.childTaskId)!.turnId!).finish('DONE-READER-RESULT');
  await until(() => f.co.observe(f.taskId, done.childTaskId)[0]?.state === 'queued_for_parent' && !f.co.blocked(done.childTaskId), 5000);
  const notification = f.store.queuedTurns(f.taskId)[0];
  expect(notification.source_kind).toBe('notification');
  expect(f.runs.runForTask(live.childTaskId)?.turnId).toBeTruthy();
  const user = await f.tasks.submit(f.taskId, { text: 'CONTINUE-WAITING-READER', clientInputId: randomUUID(),
    expectedSelectionRevision: f.tasks.snapshot(f.taskId).selectionRevision });
  await until(() => !!f.runs.runForTask(f.taskId) && !f.tasks.isDispatching(f.taskId), 5000);
  expect(f.runs.runForTask(f.taskId)?.bindingId).toBe(oldBinding);
  expect(portableResets(f)).toBe(0);
  expect(f.store.turn(notification.turn_id)?.status).toBe('accepted');
  expect(f.store.turn(user.turnId)?.status).toBe('accepted');
  expect(nativeInputCount(f, notification.client_input_id)).toBe(0);
  expect(nativeInputCount(f, f.store.turn(user.turnId)!.client_input_id)).toBe(0);

  nativeInstanceForTurn(f, f.runs.runForTask(live.childTaskId)!.turnId!).finish('LIVE-READER-RESULT');
  await until(() => f.store.turn(notification.turn_id)?.status === 'started', 5000);
  expect(portableResets(f)).toBe(1);
  expect(f.runs.runForTask(f.taskId)?.bindingId).not.toBe(oldBinding);
  expect(nativeInputCount(f, notification.client_input_id)).toBe(1);
  expect(f.co.observe(f.taskId, live.childTaskId)[0]?.state).toBe('queued_for_parent');
  nativeInstanceForTurn(f, notification.turn_id).finish('RECEIVED-READER-RESULT');
  await until(() => f.store.turn(user.turnId)?.status === 'started', 5000);
  expect(nativeInputCount(f, f.store.turn(user.turnId)!.client_input_id)).toBe(1);
  nativeInstanceForTurn(f, user.turnId).finish('RECEIVED-USER');
  await until(() => f.co.observe(f.taskId, live.childTaskId)[0]?.state === 'delivered', 5000);
  const last = f.store.turns(f.taskId).find(turn => turn.status === 'started');
  expect(last?.source_kind).toBe('notification');
  nativeInstanceForTurn(f, last!.turn_id).finish('RECEIVED-LIVE-RESULT');
  await until(() => f.store.turn(last!.turn_id)?.status === 'completed');
  expect(portableResets(f)).toBe(1);
}, 20_000);
it.each(['native approval', 'host business'] as const)('portable context recovery: %s must settle before the native binding is replaced', async kind => {
  const f = fixture(), parent = await f.send('REQUEST-GUARD-FIRST');
  const run = f.runs.runForTask(f.taskId)!;
  parent.finish('REQUEST-GUARD-HISTORY');
  await until(() => f.tasks.status(f.taskId) === 'completed');
  expect(await f.send('REQUEST-GUARD-CONTEXT-FAILURE')).toBe(parent);
  parent.events.emit({ type: 'turn.completed', nativeTurnId: 'turn-2', status: 'failed', error: 'Prompt is too long' });
  await until(() => f.tasks.status(f.taskId) === 'failed');
  expect(f.runs.runForTask(f.taskId)?.runId).toBe(run.runId);
  let requestId: string;
  if (kind === 'native approval') {
    parent.events.emit({ type: 'request', requestKey: 'recovery-approval', kind: 'command_approval',
      payload: { method: 'item/commandExecution/requestApproval', params: { command: 'git status' } } });
    requestId = f.store.pendingRequests(f.taskId)[0].requestId;
  } else {
    const requests = new HostBusinessRequests({ store: f.store, run: id => f.runs.runForTask(id),
      hasOwner: id => !!f.runs.runForTask(id) || !!f.runs.closingForTask(id), notify: () => {} });
    f.tasks.attachBusiness(requests);
    requests.register('fixture', { validate: async () => {}, execute: async () => ({ ok: true }) });
    cleanups.unshift(() => requests.close());
    requestId = requests.create({ ...run, taskId: f.taskId }, { operationId: randomUUID(), kind: 'fixture',
      title: 'Pending review', review: { frozen: true }, data: {} }).requestId;
  }
  const input = await f.tasks.submit(f.taskId, { text: 'REQUEST-GUARD-CONTINUE', clientInputId: randomUUID(),
    expectedSelectionRevision: f.tasks.snapshot(f.taskId).selectionRevision });
  await until(() => f.tasks.snapshot(f.taskId).portableRecovery?.phase === 'waiting' && !f.tasks.isDispatching(f.taskId), 5000);
  expect(f.tasks.snapshot(f.taskId).portableRecovery?.reasons.join(' ')).toContain('仍有待处理或正在响应的请求');
  expect(f.store.request(requestId)?.status).toBe('pending');
  expect(f.runs.runForTask(f.taskId)?.bindingId).toBe(run.bindingId);
  expect(portableResets(f)).toBe(0);
  expect(f.instances).toHaveLength(1);
  expect(f.store.turn(input.turnId)).toMatchObject({ status: 'accepted', native_turn_id: null });
  expect(nativeInputCount(f, f.store.turn(input.turnId)!.client_input_id)).toBe(0);
  if (kind === 'native approval') parent.events.emit({ type: 'request.resolved', requestKey: 'recovery-approval' });
  else expect(await f.tasks.respond(f.taskId, requestId, f.store.request(requestId)!.revision, { choice: 'cancel' })).toMatchObject({ state: 'retired' });
  await until(() => f.store.turn(input.turnId)?.status === 'started', 5000);
  expect(f.store.request(requestId)?.status).toBe('retired');
  expect(portableResets(f)).toBe(1);
  expect(f.runs.runForTask(f.taskId)?.bindingId).not.toBe(run.bindingId);
  expect(nativeInputCount(f, f.store.turn(input.turnId)!.client_input_id)).toBe(1);
  nativeInstanceForTurn(f, input.turnId).finish('after review');
  await until(() => f.store.turn(input.turnId)?.status === 'completed');
}, 20_000);

it('A20 refuses a stale listed target but keeps a prior request receipt across configuration changes', async () => {
  const f = fixture();
  await f.send('start');
  const run = f.runs.runForTask(f.taskId)!;
  const controller = new AbortController();
  const context = { run: { runId: run.runId, taskId: f.taskId }, signal: controller.signal } as RunContext;
  const call = (name: string, args: Record<string, unknown>) => f.co.call(context, name, args, controller.signal);
  const first = await call('wy_targets', {}) as { targets: { profileId: string; revision: string }[] };
  const revision = first.targets.find(target => target.profileId === 'child')!.revision;
  const request = { requestKey: 'a20-config-target', profileId: 'child', title: 'child', instructions: 'review fixture' };
  f.setRevision('r2');
  await expect(call('wy_delegate', request)).rejects.toThrow('profileRevision');
  await expect(call('wy_delegate', { ...request, profileRevision: revision })).rejects.toThrow('已经变化');
  expect(f.co.view(f.taskId).childrenTotal).toBe(0);
  const next = await call('wy_targets', {}) as typeof first;
  const freshRevision = next.targets.find(target => target.profileId === 'child')!.revision;
  const accepted = await call('wy_delegate', { ...request, profileRevision: freshRevision });
  f.setRevision('r3');
  await expect(call('wy_delegate', request)).resolves.toEqual(accepted);
  expect(f.co.view(f.taskId).childrenTotal).toBe(1);
});

it('A20 tells the parent that a child cannot see its conversation and must check handed-over findings', async () => {
  const f = fixture();
  await f.send('start');
  const run = f.runs.runForTask(f.taskId)!;
  const tools = f.co.list({ run: { runId: run.runId, taskId: f.taskId } } as RunContext);
  const delegate = tools.find(tool => tool.name === 'wy_delegate')!;
  expect(delegate.description).toContain('子任务看不到你的对话');
  expect(delegate.description).toContain('对照源码核对');
  expect((delegate.inputSchema.properties as Record<string, { description?: string }>).instructions.description).toContain('自包含');
});

it('A59 persists one delegated creation record with the selected target and later native binding', async () => {
  const f = fixture(), parent = await f.send('start');
  const request = { requestKey: 'a59-thread-created', profileId: 'child', profileRevision: 'r1', model: 'test', title: 'child', instructions: 'review fixture' };
  const parentRunId = f.runs.runForTask(f.taskId)!.runId;
  const accepted = await f.co.delegate(parentRunId, request);
  expect(await f.co.delegate(parentRunId, request)).toEqual(accepted);
  const creations = () => f.store.items(f.taskId).filter(item => item.type === 'thread_created');
  const [initial] = creations();
  expect(creations()).toHaveLength(1);
  expect(initial.payload).toMatchObject({ delegationId: accepted.delegationId, childTaskId: accepted.childTaskId,
    bindingId: null, target: { profileId: 'child', driverId: 'codex-app-server', name: 'child' }, model: 'test' });
  parent.finish();
  await until(() => f.instances.length === 2 && !!f.instances[1].turns.length, 5000);
  const bindingId = f.runs.runForTask(accepted.childTaskId)!.bindingId;
  expect(creations()).toHaveLength(1);
  expect(creations()[0]).toMatchObject({ itemId: initial.itemId, revision: initial.revision + 1, payload: { bindingId } });
});

it('BUGFIX-B01 resolves nested child-result wakeups to the original user round, not the next genuine user input', async () => {
  const f = fixture(), parent = await f.send('original delegation workflow');
  const origin = f.runs.runForTask(f.taskId)!.turnId!;
  const first = await f.delegate('anchor-first');
  const creation = f.store.items(f.taskId).find(item => item.type === 'thread_created')!;
  // The screenshots predate the explicit attempt provenance field. Their
  // persisted creation item must still anchor the notification chain.
  f.db.prepare("UPDATE agent_delegation_attempts SET input_ref=json_remove(input_ref,'$.parentTurnId') WHERE delegation_id=?").run(first.delegationId);
  parent.finish('waiting for first child');
  await until(() => !!f.runs.runForTask(first.childTaskId)?.turnId, 5000);
  (f.runs.runForTask(first.childTaskId)!.instance as Instance).finish('first done');
  await until(() => {
    const current = f.runs.runForTask(f.taskId)?.turnId;
    return !!current && f.store.turn(current)?.source_kind === 'notification';
  }, 5000);
  const notifyTurn = f.runs.runForTask(f.taskId)!.turnId!;
  const second = await f.delegate('anchor-second');
  f.db.prepare("UPDATE agent_delegation_attempts SET input_ref=json_remove(input_ref,'$.parentTurnId') WHERE delegation_id=?").run(second.delegationId);
  const secondCreation = f.store.items(f.taskId).find(item => item.type === 'thread_created' && item.payload.childTaskId === second.childTaskId)!;
  expect(secondCreation.turnId).toBe(notifyTurn);
  expect(f.co.view(f.taskId).children).toMatchObject([
    { childTaskId: first.childTaskId, originTurnId: origin, creationItemId: creation.itemId },
    { childTaskId: second.childTaskId, originTurnId: origin, creationItemId: secondCreation.itemId },
  ]);
  (f.runs.runForTask(f.taskId)!.instance as Instance).finish('waiting for second child');
  await until(() => !!f.runs.runForTask(second.childTaskId)?.turnId, 5000);
  (f.runs.runForTask(second.childTaskId)!.instance as Instance).finish('second done');
  await until(() => {
    const current = f.runs.runForTask(f.taskId)?.turnId;
    return !!current && current !== notifyTurn && f.store.turn(current)?.source_kind === 'notification';
  }, 5000);
  (f.runs.runForTask(f.taskId)!.instance as Instance).finish('workflow done');
  await f.send('unrelated new user request');
  const newTurn = f.runs.runForTask(f.taskId)!.turnId!;
  const third = await f.delegate('anchor-third');
  expect(f.co.view(f.taskId).children).toMatchObject([
    { childTaskId: first.childTaskId, originTurnId: origin },
    { childTaskId: second.childTaskId, originTurnId: origin },
    { childTaskId: third.childTaskId, originTurnId: newTurn },
  ]);
}, 25000);

it('A20 revalidates a listed target after the asynchronous Git preflight before accepting', async () => {
  const f = fixture();
  await f.send('start');
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const detect = vi.spyOn(f.git, 'detect').mockImplementation(async () => {
    await gate;
    return { root: f.root, cwd: f.root, branch: 'main' };
  });
  vi.spyOn(f.git, 'sourceSnapshot').mockResolvedValue({ baseCommit: 'a'.repeat(40), uncommittedFiles: 0 });
  const result = f.delegate(undefined, undefined, 'worktree');
  expect(detect).toHaveBeenCalled();
  f.setRevision('r2');
  release();
  await expect(result).rejects.toThrow('已经变化');
  expect(f.co.view(f.taskId).childrenTotal).toBe(0);
});

it('A20 keeps the accepted receipt but never starts a child whose target changed during worktree preparation', async () => {
  const f = fixture();
  await f.send('start');
  vi.spyOn(f.git, 'detect').mockResolvedValue({ root: f.root, cwd: f.root, branch: 'main' });
  const baseCommit = 'a'.repeat(40);
  vi.spyOn(f.git, 'sourceSnapshot').mockResolvedValue({ baseCommit, uncommittedFiles: 0 });
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const prepare = vi.spyOn(f.git, 'create').mockImplementation(async ({ parentTaskId, childTaskId }) => {
    await gate;
    return { cwd: f.root, workspace: {
      workspace_id: 'worktree', task_id: parentTaskId, child_task_id: childTaskId, kind: 'git_worktree',
      repo_root: f.root, path: f.root, branch: 'fixture-worktree', base_commit: baseCommit,
      state: 'ready', deps_result: null,
    } };
  });
  const accepted = await f.delegate('a20-worktree-prepare', undefined, 'worktree');
  try {
    await until(() => prepare.mock.calls.length === 1, 5000);
    f.setRevision('r2');
  } finally {
    release();
  }
  await until(() => f.co.view(f.taskId).children[0]?.state === 'failed', 5000);
  const repeated = await f.delegate('a20-worktree-prepare', undefined, 'worktree');
  expect(repeated.childTaskId).toBe(accepted.childTaskId);
  expect(repeated.delegationId).toBe(accepted.delegationId);
  expect(f.instances).toHaveLength(1);
  expect(f.co.view(f.taskId).childrenTotal).toBe(1);
});

it('A20 rejects a delegated input when the target changes while the native owner is being opened', async () => {
  const f = fixture();
  const parent = await f.send('start');
  const accepted = await f.delegate('a20-native-open');
  const open = f.runs.open.bind(f.runs);
  vi.spyOn(f.runs, 'open').mockImplementation(async options => {
    const handle = await open(options);
    if (options.taskId === accepted.childTaskId) f.setRevision('r2');
    return handle;
  });
  parent.finish();
  await until(() => f.store.turns(accepted.childTaskId).some(turn => turn.status === 'failed'), 5000);
  expect(f.instances[1].turns).toEqual([]);
  expect((await f.co.observe(f.taskId, accepted.childTaskId))[0]?.delegationId).toBe(accepted.delegationId);
  await until(() => !f.runs.runForTask(accepted.childTaskId) && !f.runs.closingForTask(accepted.childTaskId), 5000);
});

it.each(['preparing', 'registered'] as const)('A74 does not drain a directory writer while its first turn is %s', async phase => {
  const f = fixture();
  const parent = await f.send('start');
  const child = await f.delegate('a74-first-turn');
  let arrived!: () => void, release!: () => void;
  const entered = new Promise<void>(resolve => { arrived = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  const open = f.runs.open.bind(f.runs);
  vi.spyOn(f.runs, 'open').mockImplementation(async options => {
    if (options.taskId !== child.childTaskId) return open(options);
    if (phase === 'preparing') return open({ ...options, integrate: async input => {
      arrived();
      await gate;
      return options.integrate?.(input);
    } });
    const handle = await open(options);
    arrived();
    await gate;
    return handle;
  });
  parent.finish();
  try {
    await entered;
    const owner = f.co.queue.forTask(child.childTaskId)!;
    expect(owner.state).toBe('active');
    expect(owner.run_id).toBeTruthy();
    // The parent has a different result to consume and queues while the writer has the slot.
    f.co.queue.enter(f.taskId, owner.directory_identity);
    await tick(80);
    expect(f.co.queue.forTask(child.childTaskId)?.state).toBe('active');
    expect(f.runs.runForTask(child.childTaskId)?.runId).toBe(owner.run_id);
    expect(f.runs.closingForTask(child.childTaskId)).toBeUndefined();
  } finally {
    release();
  }
  await until(() => f.instances.some(instance => instance !== parent && instance.turns.length === 1), 5000);
});

it('A74 an idle directory owner still hands off to a queued competitor', async () => {
  const f = fixture();
  const parent = await f.send('start');
  const run = f.runs.runForTask(f.taskId)!;
  const identity = directoryIdentity(f.root, [f.root]).identity;
  const owner = f.co.queue.enter(f.taskId, identity);
  expect(f.co.queue.acquire(owner.queue_id)).toBe(true);
  f.co.opened(f.taskId, run);
  parent.finish();
  await until(() => !f.runs.busy(run.runId), 2000);
  const other = f.tasks.create({ projectId: null, dirId: null, cwd: f.root, title: 'next writer', profileId: 'main', tier: 'ask' }).taskId;
  f.co.queue.enter(other, identity);
  await until(() => f.co.queue.get(owner.queue_id)?.state === 'released', 5000);
  expect(f.runs.runForTask(f.taskId)).toBeUndefined();
});

it('A19/A24/A32: delegation is durable/idempotent and returns before the child starts; release requires actual exit plus independent drain', async () => {
  const f = fixture(), parent = await f.send('start'); parent.delayedExit = true; f.setDrained(false);
  const receipt = await f.delegate('same-request-123'); expect(receipt.state).toBe('queued');
  expect(await f.delegate('same-request-123')).toEqual(receipt);
  expect(f.co.view(f.taskId).children).toHaveLength(1); expect(f.instances).toHaveLength(1);
  parent.finish(); await tick(30); expect(f.instances).toHaveLength(1);
  parent.exit(); await tick(30); expect(f.instances).toHaveLength(1);
  f.setDrained(true); await until(() => f.instances.length === 2, 4000);
  expect(f.instances[1].turns[0].text).toContain('来源 delegation');
  expect(f.co.view(receipt.childTaskId).parentTaskId).toBe(f.taskId);
  expect(() => f.co.setMode(receipt.childTaskId, true)).toThrow('子任务');
});
it('A056 publishes the original drain wake only after exit, independent drain and the internal block are cleared', async () => {
  const f=fixture(),parent=await f.send('safe original resource handoff'),run=f.runs.runForTask(f.taskId)!;
  parent.delayedExit=true;f.setDrained(false);
  const seen:Array<{taskId:string;payload:unknown;blocked:boolean}>=[];
  const off=f.store.subscribe(e=>{if(e.type==='delegation.drain.reconciled'&&e.taskId===f.taskId)seen.push({taskId:e.taskId,payload:e.payload,blocked:f.co.blocked(e.taskId)});});
  try {
    await f.delegate('a056-original-safe-wait');parent.finish();
    await until(()=>f.co.blocked(f.taskId));await tick(30);expect(seen).toEqual([]);
    parent.exit();await tick(30);expect(f.co.blocked(f.taskId)).toBe(true);expect(seen).toEqual([]);
    f.setDrained(true);await until(()=>!f.co.blocked(f.taskId)&&f.instances.length===2,5000);
    const ended=f.store.run(run.runId)!;expect(ended.state).toBe('stopped');expect(ended.ended_at).toBeTruthy();
    expect(seen).toEqual([{taskId:f.taskId,payload:{runId:run.runId,endedAt:ended.ended_at},blocked:false}]);
    await f.co.settleClosedRun(f.taskId,run.runId);await tick(20);expect(seen).toHaveLength(1);
  } finally { off(); }
},10000);
it('M16 A49 keeps the scheduled occurrence open across the real delegation queue, child and final parent result notification',async()=>{
  const f=fixture();const schedules=new ScheduleService({agent:{store:f.store,runs:f.runs,tasks:f.tasks,delegations:f.co} as unknown as import('./wiring').AgentWorkspace,home:f.root,userData:f.root,profile:()=>({available:true,compatibility:'fixture'}),changed:()=>{}});
  try{
    schedules.start();const plan=await schedules.save({schedule:{type:'interval',zone:'UTC',minutes:60},config:{title:'scheduled parent',prompt:'root prompt',projectId:null,dirId:null,cwd:f.root,workspace:'directory',baseRef:null,destination:'existing',boundTask:f.taskId,profileId:'main',tier:'ask',delegation:true,notifyCompleted:false},grace:60,enabled:false});
    const claim=schedules.runNow(plan.id,plan.revision,'scheduled-parent');if(!('run'in claim))throw Error();
    await until(()=>f.instances[0]?.turns.length===1);const occurrence=schedules.store.run(claim.run.id)!;const root=occurrence.turnId!;
    const child=await f.delegate('scheduled-child');f.instances[0].finish('EARLY PARENT');await until(()=>f.instances.length===2&&!!f.instances[1].turns.length,5000);
    const childTurn=f.store.turns(child.childTaskId)[0];expect(f.store.scheduledOrigin(childTurn.turn_id)?.occurrence_id).toBe(occurrence.id);
    expect(schedules.store.run(occurrence.id)?.status).toBe('running');expect(schedules.runNow(plan.id,plan.revision,'tree-busy').kind).toBe('busy');
    f.instances[1].finish('CHILD ACTUAL RESULT');await until(()=>f.instances.length===3&&!!f.instances[2].turns.length,5000);
    expect(f.instances[2].turns[0].text).toContain('结果通知');const follow=f.store.turns(f.taskId).at(-1)!;expect(f.store.scheduledOrigin(follow.turn_id)?.root_turn_id).toBe(root);
    expect(schedules.store.run(occurrence.id)?.status).toBe('running');f.instances[2].finish('FINAL OWNED PARENT');
    await until(()=>schedules.store.run(occurrence.id)?.status==='completed',6000);
    const result=schedules.detail(occurrence.id);expect(result.result?.payload.text).toBe('FINAL OWNED PARENT');expect(result.items.some(i=>i.payload.text==='CHILD ACTUAL RESULT')).toBe(true);expect(schedules.history(plan.id)[0].summary).toBe('FINAL OWNED PARENT');
  }finally{await schedules.stop();}
});
it('M16 A36 stops an accepted occurrence’s delegated work without launching a stale parent continuation or stopping later ordinary input',async()=>{
  const f=fixture();const schedules=new ScheduleService({agent:{store:f.store,runs:f.runs,tasks:f.tasks,delegations:f.co} as unknown as import('./wiring').AgentWorkspace,home:f.root,userData:f.root,profile:()=>({available:true,compatibility:'fixture'}),changed:()=>{}});
  try{
    schedules.start();const plan=await schedules.save({schedule:{type:'interval',zone:'UTC',minutes:60},config:{title:'scheduled parent',prompt:'root prompt',projectId:null,dirId:null,cwd:f.root,workspace:'directory',baseRef:null,destination:'existing',boundTask:f.taskId,profileId:'main',tier:'ask',delegation:true,notifyCompleted:false},grace:60,enabled:true});
    const claim=schedules.runNow(plan.id,plan.revision,'scheduled-parent-stop');if(!('run'in claim))throw Error();await until(()=>f.instances[0]?.turns.length===1);
    const occurrence=schedules.store.run(claim.run.id)!;const child=await f.delegate('owned-child-stop');f.instances[0].finish('EARLY PARENT');await until(()=>f.instances.length===2&&!!f.instances[1].turns.length,5000);
    const stop=schedules.stopRun(occurrence.id);await until(()=>f.instances[1].interrupts>0);f.instances[1].events.emit({type:'turn.completed',nativeTurnId:'turn-1',status:'interrupted'});await stop;
    await until(()=>schedules.store.run(occurrence.id)?.status==='stopped'||f.instances.length>2,5000);expect(schedules.store.run(occurrence.id)?.status).toBe('stopped');
    expect(f.store.turns(child.childTaskId).at(-1)?.status).toBe('interrupted');expect(f.instances.length).toBe(2);
    const ordinary=await f.send('later unrelated ordinary input');await expect(schedules.stopRun(occurrence.id)).rejects.toThrow();expect(ordinary.interrupts).toBe(0);ordinary.finish('ordinary remains available');
    expect(schedules.store.plan(plan.id)?.enabled).toBe(true);
  }finally{await schedules.stop();}
},15000);
it('M16 A36 cancels a queued owned child before native launch while stopping the actual root',async()=>{
  const f=fixture();const schedules=new ScheduleService({agent:{store:f.store,runs:f.runs,tasks:f.tasks,delegations:f.co} as unknown as import('./wiring').AgentWorkspace,home:f.root,userData:f.root,profile:()=>({available:true,compatibility:'fixture'}),changed:()=>{}});
  try{
    schedules.start();const plan=await schedules.save({schedule:{type:'interval',zone:'UTC',minutes:60},config:{title:'scheduled root',prompt:'root prompt',projectId:null,dirId:null,cwd:f.root,workspace:'directory',baseRef:null,destination:'existing',boundTask:f.taskId,profileId:'main',tier:'ask',delegation:true,notifyCompleted:false},grace:60,enabled:true});
    const claim=schedules.runNow(plan.id,plan.revision,'root-stop');if(!('run'in claim))throw Error();await until(()=>f.instances[0]?.turns.length===1);
    const c=await f.delegate('queued-owned-child');const stop=schedules.stopRun(claim.run.id);await until(()=>f.instances[0].interrupts>0);f.instances[0].events.emit({type:'turn.completed',nativeTurnId:'turn-1',status:'interrupted'});await stop;
    await until(()=>schedules.store.run(claim.run.id)?.status==='stopped',5000);expect(f.instances).toHaveLength(1);
    expect(f.store.turns(c.childTaskId).every(t=>t.status==='canceled')).toBe(true);expect(schedules.store.plan(plan.id)?.enabled).toBe(true);
  }finally{await schedules.stop();}
},15000);
it('M16 A36 retires only the owned result delivery when stopping its already queued parent notification',async()=>{
  const f=fixture();const schedules=new ScheduleService({agent:{store:f.store,runs:f.runs,tasks:f.tasks,delegations:f.co} as unknown as import('./wiring').AgentWorkspace,home:f.root,userData:f.root,profile:()=>({available:true,compatibility:'fixture'}),changed:()=>{}});
  try{
    schedules.start();const plan=await schedules.save({schedule:{type:'interval',zone:'UTC',minutes:60},config:{title:'scheduled parent',prompt:'root prompt',projectId:null,dirId:null,cwd:f.root,workspace:'directory',baseRef:null,destination:'existing',boundTask:f.taskId,profileId:'main',tier:'ask',delegation:true,notifyCompleted:false},grace:60,enabled:true});
    const claim=schedules.runNow(plan.id,plan.revision,'queued-result-stop');if(!('run'in claim))throw Error();await until(()=>f.instances[0]?.turns.length===1);
    const c=await f.delegate('owned-child-result');f.instances[0].finish('EARLY PARENT');await until(()=>f.instances.length===2&&!!f.instances[1].turns.length,5000);
    // Hold only the test fixture dispatch notification at its natural boundary.
    const kick=f.tasks.kick.bind(f.tasks),gate=vi.spyOn(f.tasks,'kick').mockImplementation(id=>{if(id!==f.taskId)kick(id);});
    try{
      f.instances[1].finish('CHILD FINISHED');await until(()=>f.store.queuedTurns(f.taskId).some(t=>t.source_kind==='notification'),5000);
      await schedules.stopRun(claim.run.id);
      await until(()=>schedules.store.run(claim.run.id)?.status==='stopped',1500);
      expect(f.co.view(f.taskId).children.find(ch=>ch.childTaskId===c.childTaskId)?.state).toBe('canceled');
      expect(f.store.turns(f.taskId).at(-1)?.status).toBe('canceled');
      expect(f.store.turns(c.childTaskId).at(-1)?.status).toBe('completed');
    }finally{gate.mockRestore();}
    expect(f.instances).toHaveLength(2);const ordinary=await f.send('ordinary after queue stop');expect(ordinary.interrupts).toBe(0);ordinary.finish('ordinary still works');
  }finally{await schedules.stop();}
},15000);
it('A24/A31/A32: two children and a new parent input share FIFO; the parent cannot reacquire ahead of either child', async () => {
  const f = fixture(), p = await f.send('start'); const c1 = await f.delegate(), c2 = await f.delegate();
  await f.tasks.submit(f.taskId, { clientInputId: randomUUID(), text: 'parent later', expectedSelectionRevision: f.tasks.snapshot(f.taskId).selectionRevision });
  p.finish(); await until(() => f.instances.length === 2, 5000); expect(f.instances[1].turns[0].text).toContain('child work');
  f.instances[1].finish('child one'); await until(() => f.instances.length === 3, 5000);
  expect(f.runs.runForTask(c2.childTaskId)).toBeTruthy(); expect(f.runs.runForTask(f.taskId)).toBeUndefined();
  f.instances[2].finish('child two'); await until(() => f.instances.length === 4, 5000);
  expect(f.instances[3].turns[0].text).toBe('parent later'); expect(f.instances[3].history[0]).toContain('重新读取');
  expect(f.co.observe(f.taskId, c1.childTaskId)[0].resultRevision).toBe(1);
});
it('A25/A27/A28: stop cancels queued children, mode closes only after children drain, and unrelated tasks cannot observe results', async () => {
  const f = fixture(), p = await f.send('start'), c = await f.delegate();
  f.co.setMode(f.taskId, false); expect(f.co.view(f.taskId).mode).toBe('multi');
  await f.co.cancel(f.taskId, c.childTaskId); expect(f.co.observe(f.taskId, c.childTaskId)[0].state).toBe('canceled');
  expect(() => f.co.observe('unrelated', c.childTaskId)).toThrow('本任务');
  await expect(f.delegate()).rejects.toThrow('未开启'); p.finish();
});

it.each([['ask', 'full'], ['full', 'ask']] as const)('A26 applies parent tier %s → %s on the delegated child’s next round', async (initial, next) => {
  const f = fixture();
  f.setRead(true);
  f.tasks.setSelection(f.taskId, { tier: initial }, f.tasks.snapshot(f.taskId).selectionRevision);
  await f.send('Start an isolated parent round');
  const parentRun = f.runs.runForTask(f.taskId)!;
  const { childTaskId } = await f.co.delegate(parentRun.runId, { requestKey: randomUUID(), profileId: 'child', profileRevision: 'r1', title: 'Child', instructions: 'Inspect the fixture', access: 'read' });
  await until(() => f.instances[1]?.turns.length === 1);
  const child = f.instances[1];
  expect(child.turns[0].tier).toBe(initial);
  expect(() => f.tasks.setSelection(childTaskId, { tier: next }, f.tasks.snapshot(childTaskId).selectionRevision)).toThrow('主任务决定');
  f.tasks.setSelection(f.taskId, { tier: next }, f.tasks.snapshot(f.taskId).selectionRevision);
  expect(child.turns).toHaveLength(1);
  expect(child.turns[0].tier).toBe(initial);
  child.finish();
  await until(() => f.co.observe(f.taskId, childTaskId)[0].resultRevision === 1);
  await f.co.send(parentRun.runId, childTaskId, randomUUID(), 'Continue in the same child task');
  const childTurns = () => f.instances.slice(1).flatMap(instance => instance.turns);
  await until(() => childTurns().length === 2);
  expect(childTurns()[1].tier).toBe(next);
});

it('A27 stops the original parent round before its tree can drain the native run', async () => {
  const f = fixture(), parent = await f.send('start a round');
  const child = await f.delegate();
  const run = f.runs.runForTask(f.taskId)!;
  const turnId = run.turnId!;
  await f.tasks.stop(f.taskId, true);
  await tick(35);
  expect(parent.interrupts).toBe(1);
  expect(f.runs.runForTask(f.taskId)?.runId).toBe(run.runId);
  expect(f.runs.stopProgress(f.taskId)).toMatchObject({runId:run.runId,closing:false});
  expect(f.co.observe(f.taskId,child.childTaskId)[0].state).toBe('canceled');
  parent.events.emit({type:'turn.completed',nativeTurnId:'turn-1',status:'interrupted'});
  await until(() => !f.runs.runForTask(f.taskId) && !f.runs.closingForTask(f.taskId),4000);
  expect(f.store.turn(turnId)?.status).toBe('interrupted');
});
it('A66/A68: Git child runs in the mapped host worktree; child result is committed by the host and only its attempt commits are advertised', async () => {
  const f = fixture(); const git = async (...args: string[]) => { const r = await runWorkspaceCommand(f.root, 'git', args); if (r.code) throw Error(r.stderr); return r.stdout.trim(); };
  await git('init', '-q', '-b', 'main'); await git('config', 'user.name', 'Fixture'); await git('config', 'user.email', 'fixture@example.invalid'); writeFileSync(join(f.root, 'a.txt'), 'base\n'); await git('add', '-A'); await git('commit', '-qm', 'base');
  const p = await f.send('start'); writeFileSync(join(f.root, 'dirty.txt'), 'parent dirty\n'); const c = await f.delegate(undefined,undefined,'worktree'); p.finish();
  await until(() => f.instances.length === 2, 8000); const child = f.instances[1], workspace = f.git.workspace(c.childTaskId)!;
  expect(child.options.cwd).toBe(workspace.path); expect(workspace.path).toContain('.willyou/worktrees/fixture-fixtur/main_willyou_child');
  expect(await git('status', '--porcelain')).toBe('?? dirty.txt');
  expect(c.uncommittedFiles).toBe(1);
  expect(c.message).toContain('1 个未提交文件');
  expect(child.turns[0].text).toContain(c.baseCommit!);
  writeFileSync(join(child.options.cwd, 'child.txt'), 'result\n'); child.finish('child result');
  await until(() => f.co.observe(f.taskId, c.childTaskId)[0].resultRevision === 1, 8000);
  const observed = f.co.observe(f.taskId, c.childTaskId)[0]; expect(observed.commitRange.commits).toHaveLength(1); expect(observed.commitRange.files).toContain('child.txt'); expect(observed.body?.chunk).toContain('child result');
}, 20_000);

it('managed Git delegate binds the actual source commit snapshot, never a stale or different source before child creation',async()=>{
  const f=fixture(),git=async(...args:string[])=>{const r=await runWorkspaceCommand(f.root,'git',args);expect(r.code,r.stderr).toBe(0);return r.stdout.trim();};
  await git('init','-q','-b','main');await git('config','user.name','Fixture');await git('config','user.email','fixture@example.invalid');
  writeFileSync(join(f.root,'a.txt'),'base');await git('add','a.txt');await git('commit','-qm','base');const old=await git('rev-parse','HEAD');
  writeFileSync(join(f.root,'a.txt'),'integrated');await git('add','a.txt');await git('commit','-qm','integrated');const current=await git('rev-parse','HEAD');
  await f.send('actual original source');const run=f.runs.runForTask(f.taskId)!,managed=new Set([f.taskId]);
  f.co.attachManagedWork({isManagedTask:id=>managed.has(id),isWorkOwnedTask:id=>managed.has(id),claim:()=>false,hasCurrentClaim:()=>false,conflictsWithIdentity:()=>false,beforeNativeIssue:()=>false});
  const input={requestKey:'managed-git-input',profileId:'child',profileRevision:'r1',title:'Original exact source',instructions:'current contract',model:'test',access:'write' as const,workspaceMode:'worktree' as const};
  let accepted=0;const options={assertAuthorized:()=>{},acceptOriginal:()=>{accepted++;const id=f.db.prepare('SELECT child_task_id FROM agent_delegations WHERE request_key=?').pluck().get(input.requestKey) as string;expect(id).toBeTruthy();managed.add(id);}};
  await expect(f.co.delegateManaged(run.runId,input,{...options,gitBase:{repoRoot:f.root,commitSha:old}})).rejects.toThrow('集成基线不符');
  expect(f.db.prepare('SELECT count(*) FROM agent_delegations').pluck().get()).toBe(0);expect(accepted).toBe(0);
  const receipt=await f.co.delegateManaged(run.runId,input,{...options,gitBase:{repoRoot:f.root,commitSha:current}});expect(receipt.baseCommit).toBe(current);expect(accepted).toBe(1);
  await until(()=>f.git.workspace(receipt.childTaskId)?.state==='ready',8000);const worktree=f.git.workspace(receipt.childTaskId)!;
  expect(worktree.base_commit).toBe(current);expect(readFileSync(join(worktree.path,'a.txt'),'utf8')).toBe('integrated');
  expect(f.instances).toHaveLength(1);expect(await git('rev-parse','HEAD')).toBe(current);
},20000);

it('A027 managed Git source resolves the registered project from a private lead and rechecks it before preparation',async()=>{
  const attemptedInstalls:string[]=[];
  const f=fixture((cwd,command,args,timeout,options)=>{
    if(command==='git')return runWorkspaceCommand(cwd,command,args,timeout,options);
    attemptedInstalls.push(command);
    return Promise.resolve({code:0,stdout:'',stderr:''});
  });
  const project=join(f.root,'registered'),git=async(...args:string[])=>{
    const result=await runWorkspaceCommand(project,'git',args);expect(result.code,result.stderr).toBe(0);return result.stdout.trim();
  };
  const privateLead=join(f.root,'lead-documents');mkdirSync(project);mkdirSync(privateLead);
  f.db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('fixture-project','Fixture',1,1)");
  f.db.prepare("INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES('registered-dir','fixture-project',?,1,1)").run(project);
  f.db.prepare("UPDATE tasks SET cwd=?,project_id='fixture-project' WHERE id=?").run(privateLead,f.taskId);
  await git('init','-q','-b','main');await git('config','user.name','Fixture');await git('config','user.email','fixture@example.invalid');
  writeFileSync(join(project,'a.txt'),'approved source\n');
  writeFileSync(join(project,'package-lock.json'),'{}\n');
  await git('add','a.txt','package-lock.json');await git('commit','-qm','base');
  const head=await git('rev-parse','HEAD'),stat=lstatSync(project,{bigint:true});
  await f.send('lead in its own physical directory');
  const run=f.runs.runForTask(f.taskId)!,managed=new Set([f.taskId]);
  f.co.attachManagedWork({isManagedTask:id=>managed.has(id),isWorkOwnedTask:id=>managed.has(id),claim:()=>false,hasCurrentClaim:()=>false,conflictsWithIdentity:()=>false,beforeNativeIssue:()=>false});
  const input={requestKey:'managed-group-source',profileId:'child',profileRevision:'r1',title:'Actual author',instructions:'current contract',model:'test',access:'write' as const,workspaceMode:'worktree' as const};
  const source={directoryId:'registered-dir',path:project,device:String(stat.dev),inode:String(stat.ino)};
  const options={assertAuthorized:()=>{},acceptOriginal:()=>{managed.add(String(f.db.prepare('SELECT child_task_id FROM agent_delegations WHERE request_key=?').pluck().get(input.requestKey)));}};
  const wrong={...source,inode:String(stat.ino+1n)};
  await expect(f.co.delegateManaged(run.runId,input,{...options,gitBase:{repoRoot:project,commitSha:head,source:wrong}})).rejects.toThrow('原登记 Git 源目录');
  expect(f.db.prepare('SELECT count(*) FROM agent_delegations').pluck().get()).toBe(0);
  const receipt=await f.co.delegateManaged(run.runId,input,{...options,gitBase:{repoRoot:project,commitSha:head,source}});
  await until(()=>f.git.workspace(receipt.childTaskId)?.state==='ready',8000);
  const worktree=f.git.workspace(receipt.childTaskId)!;
  expect(worktree).toMatchObject({repo_root:project,base_commit:head});
  expect(readFileSync(join(worktree.path,'a.txt'),'utf8')).toBe('approved source\n');
  expect(JSON.parse(worktree.deps_result!)).toMatchObject({state:'skipped'});
  expect(attemptedInstalls).toEqual([]);
  expect(f.store.task(f.taskId)!.cwd).toBe(privateLead);
  expect(f.instances).toHaveLength(1);
},20000);

it('F35 A21: four worktree children occupy the host limit, and a child cannot create another delegation', async () => {
  const f = fixture();
  const git = async (...args: string[]) => {
    const result = await runWorkspaceCommand(f.root, 'git', args);
    expect(result.code, result.stderr).toBe(0);
  };
  await git('init', '-q', '-b', 'main');
  await git('config', 'user.name', 'Fixture');
  await git('config', 'user.email', 'fixture@example.invalid');
  await git('commit', '--allow-empty', '-qm', 'baseline');
  await f.send('keep the parent running while worktree children start');

  const firstFour: Awaited<ReturnType<typeof f.delegate>>[] = [];
  for (let index = 0; index < 4; index++) firstFour.push(await f.delegate(undefined, undefined, 'worktree'));
  await until(() => firstFour.every(child => f.runs.runForTask(child.childTaskId)?.turnId), 8000);
  const first = firstFour[0].childTaskId;
  await expect(f.delegate(undefined, first, 'worktree')).rejects.toThrow('子任务');
  expect(f.co.view(first).childrenTotal).toBe(0);

  const fifth = await f.delegate(undefined, undefined, 'worktree');
  await until(() => f.git.workspace(fifth.childTaskId)?.state === 'ready', 8000);
  expect(f.co.observe(f.taskId, fifth.childTaskId)[0].state).toBe('queued');
  expect(f.runs.runForTask(fifth.childTaskId)).toBeUndefined();

  (f.runs.runForTask(first)!.instance as Instance).finish('release one slot');
  await until(() => !!f.runs.runForTask(fifth.childTaskId)?.turnId, 8000);
  expect(f.co.observe(f.taskId, fifth.childTaskId)[0].state).toBe('running');
  expect(f.co.view(f.taskId).childrenTotal).toBe(5);
}, 25_000);

it('D06-64 reports an unsuccessful worktree commit to the parent once and preserves the child changes', async () => {
  const commit = vi.fn(async () => ({ stdout: '', stderr: 'Author identity unknown', code: 128 }));
  const f = fixture((cwd, command, args, timeout, options) =>
    options?.taskId && args[0] === 'commit' ? commit() : runWorkspaceCommand(cwd, command, args, timeout, options));
  const git = async (...args: string[]) => {
    const result = await runWorkspaceCommand(f.root, 'git', args);
    if (result.code) throw Error(result.stderr);
    return result.stdout.trim();
  };
  await git('init', '-q', '-b', 'main');
  await git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '--allow-empty', '-qm', 'base');
  const base = await git('rev-parse', 'HEAD');
  const parent = await f.send('start');
  const child = await f.delegate(undefined, undefined, 'worktree');
  parent.finish();
  await until(() => !!f.instances[1]?.turns.length, 6000);
  const worktree = f.instances[1].options.cwd;
  writeFileSync(join(worktree, 'child.txt'), 'child change');
  f.instances[1].finish('child result');
  await until(() => f.store.items(f.taskId).some(item => item.type === 'notification'), 3500);
  await tick(1100);
  expect(commit).toHaveBeenCalledTimes(1);
  expect(f.store.items(f.taskId).filter(item => item.type === 'notification')).toMatchObject([
    { payload: { status: 'failed', summary: expect.stringContaining('Author identity unknown'), commits: null } },
  ]);
  expect(f.db.prepare("SELECT state FROM agent_intents WHERE action='child_result_commit'").all()).toEqual([{ state: 'needs_review' }]);
  expect(readFileSync(join(worktree, 'child.txt'), 'utf8')).toBe('child change');
  expect(await git('rev-parse', 'HEAD')).toBe(base);
}, 12_000);

it('A29/A32: native background work outlives the parent turn and retains the write slot until its own terminal event', async () => {
  const f = fixture(), p = await f.send('start'); await f.delegate();
  p.events.emit({ type: 'node.state', nodeId: 'native-child', state: 'running' }); p.finish();
  await tick(30); expect(f.instances).toHaveLength(1); expect(f.runs.nativeBusy(f.runs.runForTask(f.taskId)!.runId)).toBe(true);
  p.events.emit({ type: 'node.state', nodeId: 'native-child', state: 'completed' });
  await until(() => f.instances.length === 2, 4000);
});
it('A70: reopening the same paused goal preserves the wait and resumes it after the notification starts', async () => {
  const f = fixture(), p = await f.send('start'); await f.tasks.goal(f.taskId, { kind: 'set', objective: 'finish children' }); const c = await f.delegate(); p.finish();
  await until(() => f.instances.length === 2, 5000);
  expect(f.store.goal(f.taskId)).toMatchObject({ status: 'paused', pausedReason: 'waiting_children' });
  expect(f.db.prepare("SELECT state FROM agent_intents WHERE action='goal_pause'").get()).toEqual({ state: 'done' });
  f.instances[1].finish('result');
  await until(() => !!f.instances[2]?.turns.length, 4000);
  expect(f.store.goal(f.taskId)?.pausedReason).not.toBe('user');
  await until(() => f.store.goal(f.taskId)?.status === 'active', 4000);
  expect(f.instances[2].nativeId).toBe(p.nativeId); expect(f.db.prepare('SELECT source_kind FROM agent_turns WHERE task_id=? ORDER BY rowid DESC LIMIT 1').get(f.taskId)).toEqual({ source_kind: 'notification' });
  expect(f.co.observe(f.taskId, c.childTaskId)[0].state).toBe('delivered');
  expect(f.db.prepare("SELECT state FROM agent_intents WHERE action='goal_resume'").get()).toEqual({ state: 'done' });
});
it('A70: user stop while waiting preserves the result without waking or restoring the goal', async () => {
  const f = fixture(), p = await f.send('start'); await f.tasks.goal(f.taskId, { kind: 'set', objective: 'goal' }); await f.delegate(); p.finish(); await until(() => f.instances.length === 2, 5000);
  await f.tasks.stop(f.taskId); f.instances[1].finish('late result'); await tick(100);
  expect(f.instances).toHaveLength(2); expect(f.store.goal(f.taskId)).toMatchObject({ status: 'paused', pausedReason: 'user' }); expect(f.store.items(f.taskId).some(i => i.type === 'notification')).toBe(true);
});
it('A70: a different native revision declines automatic recovery and leaves a manual continuation', async () => {
  const f = fixture(), p = await f.send('start'); await f.tasks.goal(f.taskId, { kind: 'set', objective: 'goal' }); await f.delegate(); p.finish(); await until(() => f.instances.length === 2, 5000);
  const g = goals.get(p.nativeId)!; goals.set(p.nativeId, { ...g, updatedAt: g.updatedAt + 1 });
  f.instances[1].finish('result'); await until(() => f.store.goal(f.taskId)?.pausedReason === 'user', 5000);
  expect(f.store.goal(f.taskId)?.status).toBe('paused'); expect(f.db.prepare("SELECT 1 FROM agent_intents WHERE action='goal_resume' AND state='done'").get()).toBeUndefined();
});

it('A33: only host-verified read roles run beside a writer; promotion closes read ownership before FIFO write admission', async () => {
  const f = fixture(); f.setRead(true); const p = await f.send('parent writer');
  const c = await f.co.delegate(f.runs.runForTask(f.taskId)!.runId, { requestKey: 'read-verified-123', profileId: 'child', profileRevision: 'r1', title: 'reader', instructions: 'inspect', access: 'read' });
  await until(() => f.instances.length === 2, 4000);
  const child = f.instances[1]; expect(child.options.readOnly).toBe(true); expect(f.co.queue.forTask(c.childTaskId)).toBeUndefined();
  f.co.requestWrite(c.childTaskId); child.finish(); await tick(40);
  expect(f.instances).toHaveLength(2); expect(f.runs.busy(f.runs.runForTask(f.taskId)!.runId)).toBe(true);
  p.finish(); await until(() => f.instances.length >= 3, 5000);
  expect(f.instances[2].options.readOnly).toBe(false); expect(f.co.queue.forTask(c.childTaskId)?.kind).toBe('write');
});
it('A33: a read request the host cannot prove read-only is queued as a writer without telling the child it may edit', async () => {
  const f = fixture(), p = await f.send('parent writer');
  const c = await f.co.delegate(f.runs.runForTask(f.taskId)!.runId, { requestKey: 'read-unverified-1', profileId: 'child', profileRevision: 'r1', title: 'reader', instructions: 'only inspect, do not modify', access: 'read' });
  expect(c.message).toContain('按写入型排队');
  expect(f.co.queue.forTask(c.childTaskId)?.kind).toBe('write');
  p.finish(); await until(() => f.instances.length === 2, 5000);
  const text = f.instances[1].turns[0].text;
  expect(f.instances[1].options.readOnly).toBe(false);
  expect(text).toContain('主任务按只读委派');
  expect(text).toContain('不要修改文件');
  expect(text).not.toContain('可以直接修改');
  expect(text).not.toContain('wy_request_write');
  // 打回修改是主任务的新指令：不再沿用初次委派的只读意图。
  f.instances[1].finish('inspected'); await until(() => f.instances.length === 3, 5000);
  const parentRun = f.runs.runForTask(f.taskId)!;
  const reworkReceipt = await f.co.send(parentRun.runId, c.childTaskId, 'rework-read-0001', 'now fix the issue');
  expect(reworkReceipt.message).not.toContain('按写入型排队');
  f.instances[2].finish(); await until(() => f.instances.length === 4, 5000);
  const rework = f.instances[3].turns[0].text;
  expect(rework).toContain('now fix the issue');
  expect(rework).toContain('你是写入子任务，可以直接修改授权目录内的文件');
  expect(rework).not.toContain('主任务按只读委派');
});
it('A33: a plain write delegation keeps the writer wording', async () => {
  const f = fixture(), p = await f.send('parent'), c = await f.delegate();
  expect(c.message).not.toContain('按写入型排队');
  p.finish(); await until(() => f.instances.length === 2, 5000);
  expect(f.instances[1].turns[0].text).toContain('你是写入子任务，可以直接修改授权目录内的文件');
});
it('A28: terminal child rework is atomic, reuses its native binding, and explicitly clears an earlier stop', async () => {
  const f = fixture(), p = await f.send('start'), c = await f.delegate(); p.finish(); await until(() => f.instances.length === 2, 5000);
  const child = f.instances[1]; child.finish('done'); await until(() => f.instances.length === 3, 5000);
  await f.tasks.stop(c.childTaskId);
  const parentRun = f.runs.runForTask(f.taskId)!;
  const receipt = await f.co.send(parentRun.runId, c.childTaskId, 'rework-12345678', 'fix again');
  expect(await f.co.send(parentRun.runId, c.childTaskId, 'rework-12345678', 'fix again')).toMatchObject({ duplicate: true });
  f.instances[2].finish(); await until(() => f.instances.length === 4, 5000);
  expect(f.instances[3].nativeId).toBe(child.nativeId); expect(receipt).toHaveProperty('attemptId'); expect(f.instances[3].turns[0].text).toContain('fix again');
});

it('B20: a continued writer enters FIFO at acceptance, ahead of a later new child, without starting before its parent drains', async () => {
  const f = fixture(), p = await f.send('first round'), original = await f.delegate();
  p.finish(); await until(() => f.instances.length === 2, 5000);
  const firstChild = f.instances[1];
  firstChild.finish('first result'); await until(() => f.instances.length === 3 && !!f.instances[2].turns.length, 5000);
  const parent = f.instances[2], parentRun = f.runs.runForTask(f.taskId)!;
  const rework = await f.co.send(parentRun.runId, original.childTaskId, 'b20-rework-first', 'continue original');
  if (!('attemptId' in rework)) throw Error('expected rework receipt');
  expect(await f.co.send(parentRun.runId, original.childTaskId, 'b20-rework-first', 'continue original')).toMatchObject({ attemptId: rework.attemptId, duplicate: true });
  const next = await f.delegate('b20-new-second');
  const firstQueue = f.co.queue.forTask(original.childTaskId), secondQueue = f.co.queue.forTask(next.childTaskId);
  expect(firstQueue?.state).toBe('queued');
  expect(firstQueue!.accepted_order).toBeLessThan(secondQueue!.accepted_order);
  expect(f.co.view(f.taskId).writeQueue?.entries.map(e => e.taskId)).toEqual([f.taskId, original.childTaskId, next.childTaskId]);
  expect(f.runs.runForTask(original.childTaskId)).toBeUndefined();
  expect(f.runs.runForTask(next.childTaskId)).toBeUndefined();
  parent.finish();
  await until(() => !!f.runs.runForTask(original.childTaskId)?.turnId, 5000);
  expect(f.runs.runForTask(next.childTaskId)).toBeUndefined();
  expect(f.co.observe(f.taskId, next.childTaskId)[0].state).toBe('queued');
  const continued = f.runs.runForTask(original.childTaskId)!.instance as Instance;
  expect(continued.nativeId).toBe(firstChild.nativeId);
  expect(continued.turns[0].text).toContain('continue original');
  continued.finish('second result');
  await until(() => !!f.runs.runForTask(next.childTaskId)?.turnId, 5000);
  expect(f.runs.runForTask(original.childTaskId)).toBeUndefined();
});

it('B20: canceling a waiting continuation releases its position; a new continuation joins the tail', async () => {
  const f = fixture(), p = await f.send('first round'), original = await f.delegate();
  p.finish(); await until(() => !!f.runs.runForTask(original.childTaskId)?.turnId, 5000);
  (f.runs.runForTask(original.childTaskId)!.instance as Instance).finish();
  await until(() => !!f.runs.runForTask(f.taskId)?.turnId, 5000);
  const parentRun = f.runs.runForTask(f.taskId)!;
  const a = await f.co.send(parentRun.runId, original.childTaskId, 'b20-cancel-first', 'first continuation');
  if (!('attemptId' in a)) throw Error('expected rework receipt');
  const canceledTurnId = f.db.prepare('SELECT child_turn_id FROM agent_delegation_attempts WHERE attempt_id=?').pluck().get(a.attemptId) as string;
  const oldClaim = f.co.queue.forTask(original.childTaskId)!;
  const next = await f.delegate('b20-next-queued');
  await f.co.cancel(f.taskId, original.childTaskId);
  expect(f.co.queue.get(oldClaim.queue_id)?.state).toBe('canceled');
  expect(f.store.turn(canceledTurnId)?.status).toBe('canceled');
  expect(f.co.queue.forTask(original.childTaskId)).toBeUndefined();
  expect(await f.co.send(parentRun.runId, original.childTaskId, 'b20-cancel-first', 'first continuation')).toMatchObject({ attemptId: a.attemptId, duplicate: true });
  expect(f.co.queue.forTask(original.childTaskId)).toBeUndefined();
  await f.co.send(parentRun.runId, original.childTaskId, 'b20-retry-after-cancel', 'new continuation');
  expect(f.co.queue.forTask(original.childTaskId)!.accepted_order).toBeGreaterThan(f.co.queue.forTask(next.childTaskId)!.accepted_order);
  (parentRun.instance as Instance).finish();
  await until(() => !!f.runs.runForTask(next.childTaskId)?.turnId, 5000);
  expect(f.runs.runForTask(original.childTaskId)).toBeUndefined();
  (f.runs.runForTask(next.childTaskId)!.instance as Instance).finish();
  await until(() => !!f.runs.runForTask(original.childTaskId)?.turnId, 5000);
  expect((f.runs.runForTask(original.childTaskId)!.instance as Instance).turns[0].text).toContain('new continuation');
  expect(nativeInputCount(f, f.store.turn(canceledTurnId)!.client_input_id)).toBe(0);
});

it('B20: five older children continued in reverse order do not exhaust capacity before the FIFO head can execute', async () => {
  const f = fixture(), p = await f.send('initial round');
  const children: Awaited<ReturnType<typeof f.delegate>>[] = [];
  for (let i = 0; i < 5; i++) children.push(await f.delegate());
  p.finish();
  for (const child of children) {
    await until(() => !!f.runs.runForTask(child.childTaskId)?.turnId, 5000);
    (f.runs.runForTask(child.childTaskId)!.instance as Instance).finish('initial result');
  }
  await until(() => !!f.runs.runForTask(f.taskId)?.turnId, 5000);
  const parentRun = f.runs.runForTask(f.taskId)!;
  const reverse = [...children].reverse();
  for (const child of reverse) await f.co.send(parentRun.runId, child.childTaskId, randomUUID(), 'continue in receipt order');
  expect(f.co.view(f.taskId).writeQueue?.entries.filter(e => e.state === 'queued').map(e => e.taskId)).toEqual(reverse.map(c => c.childTaskId));
  (parentRun.instance as Instance).finish();
  for (const child of reverse) {
    await until(() => !!f.runs.runForTask(child.childTaskId)?.turnId, 5000);
    expect(children.filter(c => !!f.runs.runForTask(c.childTaskId)).map(c => c.childTaskId)).toEqual([child.childTaskId]);
    (f.runs.runForTask(child.childTaskId)!.instance as Instance).finish('continued result');
  }
  await until(() => reverse.every(c => f.co.observe(f.taskId, c.childTaskId)[0].resultRevision === 2), 5000);
}, 30_000);

it('B20: directory waiters do not take the available execution slots of an independently ready worktree', async () => {
  const f = await gitWithHeldInstall(), p = await f.send('independent and shared children');
  const shared: Awaited<ReturnType<typeof f.delegate>>[] = [];
  for (let i = 0; i < 4; i++) shared.push(await f.delegate());
  const isolated = await f.delegate(undefined, undefined, 'worktree');
  await until(f.installStarted, 5000);
  p.finish();
  await until(() => !!f.runs.runForTask(shared[0].childTaskId)?.turnId, 5000);
  expect(f.co.view(f.taskId).counts).toMatchObject({ running: 1, queued: 4 });
  f.releaseInstall();
  await until(() => !!f.runs.runForTask(isolated.childTaskId)?.turnId, 5000);
  expect(f.runs.runForTask(shared[0].childTaskId)?.turnId).toBeTruthy();
  expect(f.co.view(f.taskId).counts).toMatchObject({ running: 2, queued: 3 });
  for (const child of shared.slice(1)) expect(f.runs.runForTask(child.childTaskId)).toBeUndefined();
  expect(f.git.workspace(isolated.childTaskId)?.path).not.toBe(f.root);
  expect(f.co.queue.forTask(isolated.childTaskId)).toBeUndefined();
}, 20_000);
async function gitChildFixture(goal=false, stopped=false, changes=true, successful=true) {
 const f=fixture(),git=async(...args:string[])=>{const r=await runWorkspaceCommand(f.root,'git',args);if(r.code)throw Error(r.stderr);return r.stdout.trim();};
 await git('init','-q','-b','main');await git('config','user.name','Fixture');await git('config','user.email','fixture@example.invalid');writeFileSync(join(f.root,'base.txt'),'base');await git('add','-A');await git('commit','-qm','base');
 const parent=await f.send('start');if(goal)await f.tasks.goal(f.taskId,{kind:'set',objective:'merge and continue'});const child=await f.delegate(undefined,undefined,'worktree');parent.finish();await until(()=>f.instances.length===2,6000);
 if(stopped) await f.tasks.stop(f.taskId);
 if(changes) writeFileSync(join(f.instances[1].options.cwd,'result.txt'),'child change');
 if(successful) f.instances[1].finish('child done');
 else f.instances[1].events.emit({type:'turn.completed',nativeTurnId:'turn-1',status:'failed',error:'isolated fixture failure'});
 if(stopped) await until(()=>f.co.observe(f.taskId,child.childTaskId)[0]?.state==='queued_for_parent',6000);
 else await until(()=>f.instances.length===3,6000);
 return {...f,git,child};
}
it('A67/A70: a saved but unmerged result completes delivery and resumes an active goal without forced Git integration',async()=>{
 const f=await gitChildFixture(true),result=f.co.observe(f.taskId,f.child.childTaskId)[0],range=result.commitRange;
 expect(result.state).toBe('delivered');
 expect(range.commits).toHaveLength(1);
 expect(await f.git('rev-parse','HEAD')).toBe(range.base);
 expect(await f.git('status','--porcelain')).toBe('');
 expect(f.instances[2].turns[0].text).toContain('不要求合并');
 expect(f.instances[2].turns[0].text).not.toContain('cherry-pick -x');
 await until(()=>f.store.goal(f.taskId)?.status==='active',6000);
 f.instances[2].finish('retained for review');
 await until(()=>!f.co.blocked(f.taskId),6000);
 await tick(80);
 expect(f.co.view(f.taskId).counts.pending).toBe(0);
 expect(f.co.view(f.taskId).children[0].gitState).toBe('saved');
 expect(f.co.portableResetBlockers(f.taskId)).not.toContain('子任务工作副本尚未确认合并');
 expect(f.co.waitingChildren(f.taskId)).toBe(false);
 expect(f.store.goal(f.taskId)?.status).toBe('active');
 expect(f.instances).toHaveLength(3);
 expect(f.db.prepare("SELECT COUNT(*) FROM agent_turns WHERE client_input_id LIKE 'merge-%'").pluck().get()).toBe(0);
 await f.runs.goal(f.runs.runForTask(f.taskId)!.runId,{kind:'clear'});
},20_000);
it('A67: explicit read-only check observes both unmerged and integrated states without submitting any turns or blocking completion',async()=>{
 const f=await gitChildFixture(),result=f.co.observe(f.taskId,f.child.childTaskId)[0],range=result.commitRange;
 const args={childTaskId:f.child.childTaskId,attemptId:result.attemptId};
 const run=f.runs.runForTask(f.taskId)!;
 const signal=new AbortController().signal;
 const context={run:{runId:run.runId,taskId:f.taskId},signal} as RunContext;
 const before=f.db.prepare('SELECT count(*) FROM agent_turns').pluck().get();
 expect(f.co.list(context).find(t=>t.name==='wy_check_merge')?.annotations?.readOnlyHint).toBe(true);
 await expect(f.co.checkChildMerge('unknown',args.childTaskId,args.attemptId)).rejects.toThrow();
 await expect(f.co.checkChildMerge(f.taskId,args.childTaskId,'wrong-attempt')).rejects.toThrow();
 const [first,repeat]=await Promise.all([f.co.call(context,'wy_check_merge',args,signal), f.co.checkChildMerge(f.taskId,args.childTaskId,args.attemptId)]);
 expect(first).toMatchObject({attemptId:result.attemptId,check:{pass:false,missingCommits:range.commits}});
 expect(repeat).toEqual(first);
 expect(await f.git('rev-parse','HEAD')).toBe(range.base);
 expect(f.co.view(f.taskId).children[0].gitState).toBe('check_unconfirmed');
 f.instances[2].finish('not merged');
 await until(()=>f.tasks.snapshot(f.taskId).status==='completed',6000);
 expect(f.co.view(f.taskId).counts.pending).toBe(0);
 await f.git('cherry-pick','-x',...range.commits);
 expect(await f.co.checkChildMerge(f.taskId,args.childTaskId,args.attemptId)).toMatchObject({check:{pass:true}});
 expect(f.co.view(f.taskId).children[0].gitState).toBe('verified');
 expect(f.db.prepare('SELECT count(*) FROM agent_turns').pluck().get()).toBe(before);
 expect(f.tasks.snapshot(f.taskId).status).toBe('completed');
 expect(await f.git('status','--porcelain')).toBe('');
},20_000);
it('A67: a no-change worktree completes normally without a fabricated merge receipt',async()=>{
 const f=await gitChildFixture(false,false,false),result=f.co.observe(f.taskId,f.child.childTaskId)[0];
 expect(result.state).toBe('delivered');
 expect(result.commitRange.commits).toEqual([]);
 expect(f.co.view(f.taskId).children[0].gitState).toBe('no_changes');
 await expect(f.co.checkChildMerge(f.taskId,f.child.childTaskId,result.attemptId)).rejects.toThrow('没有需要核对的提交');
 expect(f.co.view(f.taskId).counts.pending).toBe(0);
 f.instances[2].finish('review finished');
 await until(()=>f.tasks.snapshot(f.taskId).status==='completed');
 expect(f.co.observe(f.taskId,f.child.childTaskId)[0].mergeCheck).toBeNull();
},20_000);
it('A67: a failed worktree with partial changes retains evidence but does not become a success or require integration',async()=>{
 const f=await gitChildFixture(false,false,true,false),result=f.co.observe(f.taskId,f.child.childTaskId)[0];
 expect(result.state).toBe('failed');
 expect(result.commitRange.commits).toHaveLength(1);
 expect(f.instances[2].turns[0].text).toContain('不代表任务成功');
 expect(f.instances[2].turns[0].text).not.toContain('cherry-pick -x');
 expect(f.co.view(f.taskId).children[0].gitState).toBe('saved');
 expect(await f.co.checkChildMerge(f.taskId,f.child.childTaskId,result.attemptId)).toMatchObject({check:{pass:false}});
 expect(f.co.observe(f.taskId,f.child.childTaskId)[0].state).toBe('failed');
 f.instances[2].finish('failure evidence received');
 await until(()=>f.tasks.snapshot(f.taskId).status==='completed',6000);
 expect(f.co.view(f.taskId).counts.pending).toBe(0);
 expect(await f.git('rev-parse','HEAD')).toBe(result.commitRange.base);
},20_000);
it('A67: rework after explicit integration keeps cumulative saved evidence and old-attempt checks cannot change the latest result',async()=>{
 const f=await gitChildFixture(),first=f.co.observe(f.taskId,f.child.childTaskId)[0];
 await f.git('cherry-pick','-x',...first.commitRange.commits);
 expect(await f.co.checkChildMerge(f.taskId,f.child.childTaskId,first.attemptId)).toMatchObject({check:{pass:true}});
 await f.co.send(f.runs.runForTask(f.taskId)!.runId,f.child.childTaskId,'rework-after-check','another change');
 await until(()=>f.instances.length===4,6000);
 writeFileSync(join(f.instances[3].options.cwd,'second.txt'),'second change');
 f.instances[3].finish('second saved');
 await until(()=>f.co.observe(f.taskId,f.child.childTaskId)[0].resultRevision===2,6000);
 const latest=f.co.observe(f.taskId,f.child.childTaskId)[0];
 expect(latest.commitRange.commits).toHaveLength(2);
 expect(latest.commitRange.commits[0]).toBe(first.commitRange.commits[0]);
 expect(latest.gitState).toBe('saved');
 expect(await f.co.checkChildMerge(f.taskId,f.child.childTaskId,first.attemptId)).toMatchObject({check:{pass:true}});
 expect(f.co.observe(f.taskId,f.child.childTaskId)[0].gitState).toBe('saved');
 expect(await f.co.checkChildMerge(f.taskId,f.child.childTaskId,latest.attemptId)).toMatchObject({check:{pass:false,missingCommits:[latest.commitRange.commits[1]]}});
 f.instances[2].finish('retain second saved branch');
},20_000);
it('A67: legacy queued worktree notifications are neutralized at dispatch using the exact durable attempt, not user text',async()=>{
 const f=await gitChildFixture(true,true),result=f.co.observe(f.taskId,f.child.childTaskId)[0],range=result.commitRange;
 const queued=f.store.queuedTurns(f.taskId)[0],message=f.store.items(f.taskId).find(i=>i.turnId===queued.turn_id&&i.type==='user_message')!;
 const original=JSON.parse(queued.input_ref).text.split('\n独立工作副本提交')[0]+
   `\n在原主分支 main 合并：先提交当前改动，再按顺序 git cherry-pick -x ${range.commits.join(' ')}；逐文件解决冲突，保留双方意图。不要 reset --hard、checkout -- .、clean -fd 或强制推送。`;
 // Simulate a prior version's frozen host input and timeline; retain all actual identities.
 f.db.prepare('UPDATE agent_turns SET input_ref=? WHERE turn_id=?').run(JSON.stringify({text:original}),queued.turn_id);
 f.db.prepare('UPDATE agent_items SET payload_ref=? WHERE item_id=?').run(JSON.stringify({text:original,sourceKind:'notification'}),message.itemId);
 const checkText='宿主合并核对失败：'+JSON.stringify({pass:false,conflictMarkers:'legacy fixture '.repeat(3000)})+'。请重新核对并合并子任务提交；这是状态通知，不是新的真人授权。';
 const oldCheck=f.store.acceptTurn({taskId:f.taskId,clientInputId:'merge-check-'+result.attemptId+'-1',sourceKind:'notification',text:checkText}).turn;
 const verifiedText='宿主：子任务提交已经核实合入，等待原因已解除；可以继续原目标。这是状态通知，不是新的真人授权。';
 const oldVerified=f.store.acceptTurn({taskId:f.taskId,clientInputId:'merge-verified-'+result.attemptId,sourceKind:'notification',text:verifiedText}).turn;
 const user=f.store.acceptTurn({taskId:f.taskId,clientInputId:'merge-check-'+result.attemptId+'-user',sourceKind:'user',text:checkText}).turn;
 expect(f.store.neutralizeLegacyWorktreeNotification(f.taskId,user.turn_id)).toBe(false);
 expect(f.store.neutralizeLegacyWorktreeNotification('foreign',queued.turn_id)).toBe(false);
 const resume=await f.tasks.submit(f.taskId,{text:'continue observation only',clientInputId:randomUUID(),expectedSelectionRevision:f.tasks.snapshot(f.taskId).selectionRevision});
 for(const id of [queued.turn_id,oldCheck.turn_id,oldVerified.turn_id,user.turn_id,resume.turnId]) {
   await until(()=>f.store.turn(id)?.status==='started',6000);
   const instance=nativeInstanceForTurn(f,id), actual=instance.turns.find(i=>i.clientInputId===f.store.turn(id)?.client_input_id)!;
   if(id===queued.turn_id){expect(actual.text).toContain('不要求合并');expect(actual.text).not.toContain('cherry-pick -x');}
   if(id===oldCheck.turn_id){expect(actual.text).toContain('历史状态通知');expect(actual.text).not.toContain('请重新核对并合并');}
   if(id===oldVerified.turn_id){expect(actual.text).toContain('不代表当前分支状态');expect(actual.text).not.toContain('可以继续原目标');}
   if(id===user.turn_id)expect(actual.text).toBe(checkText);
   expect(f.store.neutralizeLegacyWorktreeNotification(f.taskId,id)).toBe(false);
   instance.finish('received');await until(()=>f.store.turn(id)?.status==='completed');
 }
 expect(f.store.turn(queued.turn_id)?.client_input_id).toBe(queued.client_input_id);
 expect(f.store.inputForTurn(queued.turn_id)?.accepted_at).toBe(queued.accepted_at);
 expect(f.store.itemById(f.taskId,message.itemId)?.revision).toBe(message.revision+1);
 expect(JSON.parse(f.store.inputForTurn(queued.turn_id)!.input_ref).legacyWorktreeOriginal.text).toBe(original);
 expect(JSON.parse(f.store.inputForTurn(oldCheck.turn_id)!.input_ref).legacyWorktreeOriginal.text).toBe(checkText);
 expect(JSON.parse(f.store.inputForTurn(oldVerified.turn_id)!.input_ref).legacyWorktreeOriginal.text).toBe(verifiedText);
 expect(JSON.parse(f.store.inputForTurn(user.turn_id)!.input_ref).legacyWorktreeOriginal).toBeUndefined();
 expect(f.db.prepare("SELECT COUNT(*) FROM agent_events WHERE event_type='turn.host_worktree_policy_updated'").pluck().get()).toBe(3);
 expect(f.store.goal(f.taskId)).toMatchObject({status:'paused',pausedReason:'user'});
 expect(f.co.view(f.taskId).counts.pending).toBe(0);
 expect(await f.git('rev-parse','HEAD')).toBe(range.base);
},25_000);
it('A70: a real pending delivery remains blocked for manual goal resume',async()=>{
 const f=await gitChildFixture(true,true),g=f.store.goal(f.taskId)!;
 f.store.upsertGoal({taskId:f.taskId,bindingId:g.bindingId,objective:g.objective,status:'paused',pausedReason:'waiting_children'});
 await expect(f.tasks.goal(f.taskId,{kind:'resume'})).rejects.toThrow('子任务仍在执行或结果待交接');
},20_000);
it('A70: historical merge-only wait without an unfinished child is explicitly resumable',async()=>{
 const f=await gitChildFixture(true);
 await until(()=>f.store.goal(f.taskId)?.status==='active',6000);
 f.instances[2].finish('received');
 await until(()=>!f.co.blocked(f.taskId),6000);
 await f.tasks.goal(f.taskId,{kind:'pause'});
 const g=f.store.goal(f.taskId)!;
 f.store.upsertGoal({taskId:f.taskId,bindingId:g.bindingId,objective:g.objective,status:'paused',pausedReason:'waiting_children'});
 expect(f.co.waitingChildren(f.taskId)).toBe(false);
 await f.tasks.goal(f.taskId,{kind:'resume'});
 await until(()=>f.store.goal(f.taskId)?.status==='active',6000);
 expect(f.co.view(f.taskId).children[0].gitState).toBe('saved');
 await f.tasks.goal(f.taskId,{kind:'clear'});
},20_000);
it('E12/A05: a normal round end keeps the actual owner and binding alive when no directory handoff is needed',async()=>{
 const f=fixture(),first=await f.send('first'),run=f.runs.runForTask(f.taskId)!;first.finish();await tick(40);
 expect(f.runs.runForTask(f.taskId)?.runId).toBe(run.runId);expect(f.co.queue.forTask(f.taskId)).toBeUndefined();
 const second=await f.send('second');expect(second).toBe(first);expect(f.instances).toHaveLength(1);second.finish();
});
it.each(['Git', 'SVN', 'plain'] as const)('P1: independent tasks in the same %s directory overlap and retain their native sessions',async(kind)=>{
 const f=fixture();
 if(kind==='Git') expect((await runWorkspaceCommand(f.root,'git',['init','-q','-b','main'])).code).toBe(0);
 if(kind==='SVN') mkdirSync(join(f.root,'.svn'));
 const first=await f.send('first'), owner=f.runs.runForTask(f.taskId)!;
 const other=f.tasks.create({projectId:null,dirId:null,cwd:f.root,title:'other writer',profileId:'main',tier:'ask'}).taskId;
 const input=await f.tasks.submit(other,{text:'second writer',clientInputId:randomUUID(),expectedSelectionRevision:1});
 await until(()=>f.store.turn(input.turnId)?.status==='started',1200);
 expect(f.runs.busy(owner.runId)).toBe(true);
 expect(f.co.queue.forTask(f.taskId)).toBeUndefined();
 expect(f.co.queue.forTask(other)).toBeUndefined();
 first.finish();f.instances[1].finish();
 const next=await f.send('return');expect(next).toBe(first);expect(f.instances).toHaveLength(2);next.finish();
});

it('P1: another independent task can answer while a related parent and child hand off the same SVN directory', async () => {
  const f = fixture();
  mkdirSync(join(f.root, '.svn'));
  const parent = await f.send('parent');
  const childReceipt = await f.delegate();
  const otherId = f.tasks.create({ projectId: null, dirId: null, cwd: f.root, title: 'independent', profileId: 'main', tier: 'ask' }).taskId;
  const other = await f.send('independent', otherId), otherRunId = f.runs.runForTask(otherId)!.runId;
  expect(f.co.queue.forTask(childReceipt.childTaskId)?.state).toBe('queued');
  expect(f.co.queue.forTask(otherId)).toBeUndefined();
  parent.finish();
  await until(() => f.runs.runForTask(childReceipt.childTaskId)?.turnId != null, 5000);
  const child = f.instances[2];
  expect(f.runs.busy(otherRunId)).toBe(true);
  expect(f.co.queue.forTask(childReceipt.childTaskId)?.state).toBe('active');
  expect(child.history.join('\n')).toContain('修改前重新读取工作区与涉及文件');
  expect(other.history.join('\n')).not.toContain('宿主目录交接');
  child.finish('child complete');
  await until(() => f.runs.runForTask(f.taskId)?.turnId != null, 5000);
  expect(f.runs.runForTask(otherId)?.runId).toBe(otherRunId);
  other.finish();
  expect(f.instances[3].nativeId).toBe(parent.nativeId);
  f.instances[3].finish();
});

it('P1: concurrent Git parents with identically named delegations get two distinct worktrees', async () => {
  const f = fixture();
  const git = async (...args: string[]) => {
    const result = await runWorkspaceCommand(f.root, 'git', args);
    expect(result.code, result.stderr).toBe(0);
  };
  await git('init','-q','-b','main');
  await git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','--allow-empty','-qm','base');
  const otherId = f.tasks.create({ projectId: null, dirId: null, cwd: f.root, title: 'second parent', profileId: 'main', tier: 'ask' }).taskId;
  f.co.setMode(otherId, true);
  const first = await f.send('first parent'), second = await f.send('second parent', otherId);
  const [a, b] = await Promise.all([f.delegate(undefined,undefined,'worktree'), f.delegate(randomUUID(), otherId,'worktree')]);
  first.finish(); second.finish();
  await until(() => [a, b].every(c => f.runs.runForTask(c.childTaskId)?.turnId), 8000);
  expect(f.git.workspace(a.childTaskId)?.path).not.toBe(f.git.workspace(b.childTaskId)?.path);
  expect([f.git.workspace(a.childTaskId)?.branch, f.git.workspace(b.childTaskId)?.branch].sort()).toEqual(['main_willyou_child', 'main_willyou_child-2']);
  expect(f.db.prepare('SELECT COUNT(*) AS count FROM agent_directory_queue').get()).toEqual({ count: 0 });
}, 20_000);

async function gitWithHeldInstall() {
  let releaseInstall!: () => void;
  const installing = new Promise<void>(resolve => { releaseInstall = resolve; });
  let installStarted = false;
  const f = fixture(async (cwd, command, args, timeout, options) => {
    if (command !== 'pnpm') return runWorkspaceCommand(cwd, command, args, timeout, options);
    installStarted = true;
    await installing;
    return { stdout: '', stderr: '', code: 0 };
  });
  cleanups.unshift(async () => releaseInstall());
  const git = async (...args: string[]) => {
    const result = await runWorkspaceCommand(f.root, 'git', args);
    expect(result.code, result.stderr).toBe(0);
    return result.stdout.trim();
  };
  await git('init', '-qb', 'main');
  await git('config', 'user.name', 'Fixture');
  await git('config', 'user.email', 'fixture@example.invalid');
  writeFileSync(join(f.root, 'pnpm-lock.yaml'), 'lockfileVersion: 9\n');
  await git('add', '-A');
  await git('commit', '-qm', 'baseline');
  return { ...f, gitCommand: git, base: await git('rev-parse', 'HEAD'), releaseInstall, installStarted: () => installStarted };
}

it.each([false,true])('G3: explicit worktree prepares while an independent turn is running (active goal=%s)',async activeGoal=>{
  const f=await gitWithHeldInstall();
  const otherId=f.tasks.create({projectId:null,dirId:null,cwd:f.root,title:'independent',profileId:'main',tier:'ask'}).taskId;
  const other=await f.send('existing turn',otherId),owner=f.runs.runForTask(otherId)!;
  if(activeGoal)await f.tasks.goal(otherId,{kind:'set',objective:'Independent goal'});
  const parent=await f.send('delegate explicitly');
  writeFileSync(join(f.root,'uncommitted.txt'),'PARENT_ONLY');
  const receipt=await f.delegate(undefined,undefined,'worktree');
  await until(f.installStarted,4000);
  expect(await f.co.beforeDispatch(otherId)).toBe(true);
  expect(f.runs.runForTask(f.taskId)?.turnId).toBeTruthy();
  const input=await f.tasks.submit(otherId,{text:'later',clientInputId:randomUUID(),expectedSelectionRevision:1});
  other.finish();
  await until(()=>f.store.turn(input.turnId)?.status==='started',4000);
  expect(f.runs.runForTask(otherId)?.runId).toBe(owner.runId);
  if(activeGoal)expect(f.store.goal(otherId)?.status).toBe('active');
  f.releaseInstall();
  await until(()=>!!f.runs.runForTask(receipt.childTaskId)?.turnId,4000);
  expect(receipt.baseCommit).toBe(f.base);
  expect(receipt.uncommittedFiles).toBe(1);
  expect(await f.gitCommand('rev-parse','HEAD')).toBe(f.base);
  expect(await f.gitCommand('status','--porcelain')).toBe('?? uncommitted.txt');
  parent.finish();
},15_000);

it('G3: Git defaults to serial shared writing, with visible uncommitted input and stable child session on rework',async()=>{
  const f=await gitWithHeldInstall(),parent=await f.send('parent');
  writeFileSync(join(f.root,'design.txt'),'UNCOMMITTED_DESIGN');
  const receipt=await f.delegate();
  expect(receipt.workspaceMode).toBe('shared');
  expect(f.runs.runForTask(receipt.childTaskId)).toBeUndefined();
  // The parent still holds the directory mid-turn, before it has a FIFO row; the card must not say nobody is writing.
  for (const id of [f.taskId, receipt.childTaskId]) {
    expect(f.co.view(id).writeQueue).toMatchObject({ activeCount:1, total:2,
      entries:[{ taskId:f.taskId, state:'active' }, { taskId:receipt.childTaskId, state:'queued' }] });
  }
  const parentRun=f.runs.runForTask(f.taskId)!;
  f.db.prepare("INSERT INTO agent_turn_changes(turn_id,task_id,run_id,changed_files_json,status) VALUES(?,?,?,?,'complete')").run(parentRun.turnId,f.taskId,parentRun.runId,JSON.stringify([{path:'design.txt'}]));
  parent.finish();
  await until(()=>!!f.runs.runForTask(receipt.childTaskId)?.turnId,4000);
  const first=f.instances[1];
  expect(first.options.cwd).toBe(f.root);
  expect(readFileSync(join(first.options.cwd,'design.txt'),'utf8')).toBe('UNCOMMITTED_DESIGN');
  expect(first.turns[0].text).toContain('宿主不提交');
  expect(first.turns[0].text).toContain('你是写入子任务');
  expect(first.turns[0].text).not.toContain('wy_request_write');
  const handoff=f.store.items(receipt.childTaskId).find(item=>item.payload?.code==='directoryHandoff');
  expect(handoff?.payload.detail).toContain('design.txt');
  first.finish('M14_REVIEW_TEXT');
  await until(()=>!!f.runs.runForTask(f.taskId)?.turnId,4000);
  // The parent's result card shows the child's message text, not the stored payload JSON.
  const notice=f.store.items(f.taskId).find(item=>item.type==='notification'&&item.payload?.sourceKind==='child_result');
  expect(notice?.payload.summary).toBe('M14_REVIEW_TEXT');
  await f.co.send(f.runs.runForTask(f.taskId)!.runId,receipt.childTaskId,'review-again','round two');
  expect(f.runs.runForTask(receipt.childTaskId)).toBeUndefined();
  f.instances[2].finish();
  await until(()=>!!f.runs.runForTask(receipt.childTaskId)?.turnId,4000);
  expect(f.instances[3].nativeId).toBe(first.nativeId);
  expect(await f.gitCommand('rev-parse','HEAD')).toBe(f.base);
  expect(f.git.workspace(receipt.childTaskId)).toBeUndefined();
},15_000);

async function waitingBusinessSlot() {
  const f = fixture(), parent = await f.send('parent');
  const origin = f.runs.runForTask(f.taskId)!;
  const requests = new HostBusinessRequests({ store: f.store, run: id => f.runs.runForTask(id), hasOwner: id => !!f.runs.runForTask(id) || !!f.runs.closingForTask(id), notify: () => {}, acquire: (id, _operation, signal) => f.co.acquireBusiness(id, signal) });
  f.tasks.attachBusiness(requests);
  let effects = 0, budgetAtEffect = 0;
  requests.register('fixture', { validate: async () => {}, execute: async (_record, _decision, context) => {
    effects++;
    budgetAtEffect = context.deadline - Date.now();
    return { ok: true };
  } });
  cleanups.unshift(() => requests.close());
  const request = requests.create({ ...origin, taskId: f.taskId }, { operationId: randomUUID(), kind: 'fixture', title: 'test write', review: { frozen: true }, data: {} });
  const child = await f.delegate(); parent.finish();
  await until(() => f.co.queue.forTask(child.childTaskId)?.state === 'active' && !!f.runs.runForTask(child.childTaskId)?.turnId, 5000);
  const start = performance.now();
  const approval = requests.respond(f.taskId, request.requestId, 1, { choice: 'allow' });
  void approval.catch(() => {});
  await until(() => f.co.queue.forTask(f.taskId)?.state === 'queued', 2000);
  return { ...f, child, requests, start, approval, request, effects: () => effects, budgetAtEffect: () => budgetAtEffect };
}

it.each(['stop', 'revoke'])('P3: %s releases the canceled business reservation from the real directory FIFO', async action => {
  const f = await waitingBusinessSlot();
  if (action === 'stop') await f.tasks.stop(f.taskId);
  else {
    const request = f.store.request(f.request.requestId)!;
    expect(await f.tasks.respond(f.taskId, request.request_id, request.revision, { choice: 'cancel' })).toMatchObject({ state: 'retired' });
  }
  expect(await f.approval).toMatchObject({ state: 'retired' });
  expect(f.co.queue.forTask(f.taskId)).toBeUndefined();
  expect(f.co.queue.forTask(f.child.childTaskId)?.state).toBe('active');
  f.instances[1].finish();
  await until(() => !f.co.queue.forTask(f.child.childTaskId), 5000);
  expect(f.effects()).toBe(0);
});

it.skipIf(process.env.M14_REVIEW_WALL_CLOCK !== '1')('P3: actual FIFO holds a business approval over 61 seconds and then starts a full execution budget', async () => {
  const f = await waitingBusinessSlot();
  await tick(61_050);
  const waitedMs = Math.round(performance.now() - f.start);
  expect(f.effects()).toBe(0);
  expect(f.co.queue.forTask(f.taskId)?.state).toBe('queued');
  expect(JSON.parse(f.store.request(f.request.requestId)!.payload_ref).phase).toBe('queued_for_slot');
  f.instances[1].finish();
  expect(await f.approval).toMatchObject({ state: 'finished' });
  expect(f.effects()).toBe(1);
  expect(f.budgetAtEffect()).toBeGreaterThan(59_000);
  const evidence = process.env.M14_REVIEW_WALL_CLOCK_RESULT;
  if (evidence) writeFileSync(evidence, JSON.stringify({ waitedMs, budgetAtEffect: f.budgetAtEffect(), effects: f.effects() }, null, 2) + '\n');
}, 80_000);
it('A28/A67: rework before the first result is merged includes the previous unmerged commits in its final range',async()=>{
 const f=await gitChildFixture(),first=f.co.observe(f.taskId,f.child.childTaskId)[0].commitRange;
 await f.co.send(f.runs.runForTask(f.taskId)!.runId,f.child.childTaskId,'rework-before-merge','fix the result');
 await until(()=>f.instances.length===4,6000);writeFileSync(join(f.instances[3].options.cwd,'second.txt'),'second change');f.instances[3].finish('fixed');
 await until(()=>f.co.observe(f.taskId,f.child.childTaskId)[0].resultRevision===2,6000);
 const second=f.co.observe(f.taskId,f.child.childTaskId)[0].commitRange;expect(second.commits).toHaveLength(2);expect(second.commits[0]).toBe(first.commits[0]);expect(second.base).toBe(first.base);
},20_000);

it('B07 publishes a read-only task-scoped history tool and rejects foreign run/task/item ids', async () => {
  const f = fixture();
  await f.send('current task history');
  const run = f.runs.runForTask(f.taskId)!;
  const signal = new AbortController().signal;
  const context = {run:{runId:run.runId,taskId:f.taskId},signal} as RunContext;
  const tool = f.co.list(context).find(t=>t.name==='wy_history');
  expect(tool?.annotations?.readOnlyHint).toBe(true);
  const local = f.store.items(f.taskId).find(i=>i.type==='user_message')!;
  const foreignTask=f.store.createTask({projectId:null,dirId:null,cwd:f.root,title:'other',selection:{driverId:'codex-app-server',profileId:'parent',tier:'ask'}});
  const foreign=f.store.upsertItem({taskId:foreignTask,turnId:null,runId:null,nativeKey:'private-other',type:'assistant_message',payload:{text:'OTHER TASK CONTENT'},terminalState:'completed'});
  const listing=await f.co.call(context,'wy_history',{},signal) as {items:{itemId:string}[]};
  expect(listing.items.map(i=>i.itemId)).toContain(local.itemId);
  expect(listing.items.map(i=>i.itemId)).not.toContain(foreign);
  const result=await f.co.call(context,'wy_history',{itemId:local.itemId},signal) as {chunk:string};
  expect(result.chunk).toContain('current task history');
  await expect(f.co.call(context,'wy_history',{itemId:foreign},signal)).rejects.toThrow('本任务没有');
  await expect(f.co.call(context,'wy_history',{taskId:foreignTask,itemId:foreign},signal)).rejects.toThrow();
  await expect(f.co.call({...context,run:{...context.run,taskId:foreignTask}},'wy_history',{},signal)).rejects.toThrow('宿主来源不符');
});
