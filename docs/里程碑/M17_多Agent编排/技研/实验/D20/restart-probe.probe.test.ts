// D20 layered recovery experiment: actual current AgentStore, AgentRunService,
// AgentTaskService and real on-disk SQLite. The native driver and owner crash
// are deterministic fixtures; there is NO provider call, OS-process recovery,
// packaged App or production Bot-level recovery proof.
import Database from 'better-sqlite3';
import { expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { join, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { runBundledMigrations } from '@main/db/migrations';
import { AgentStore } from '@main/core/agent/agent-store';
import { AgentRunService } from '@main/core/agent/agent-run-service';
import { AgentTaskService } from '@main/core/agent/agent-task-service';
import { Emitter, type AgentDriver, type DriverInstance, type DriverOpenOptions, type TurnInput } from '@main/core/agent/driver';
import { tick, until } from '@main/core/agent/test-doubles';

let fixturePid = 55000;
class DeterministicInstance implements DriverInstance {
  readonly driverId = 'codex-app-server' as const;
  private readonly events = new Emitter();
  readonly on = this.events.on.bind(this.events);
  readonly started: TurnInput[] = [];
  async open(options: DriverOpenOptions) {
    // No OS process is created or signaled; this fixture explicitly supplies
    // the driver's process event so the actual host reaches active state.
    this.events.emit({ type: 'process', pid: ++fixturePid });
    return { nativeId: options.resumeNativeId ?? randomUUID(), confirmed: true, defaultModel: 'restart-fixture-model' };
  }
  async startTurn(input: TurnInput) {
    this.started.push(input);
    const nativeTurnId = 'deterministic-turn-' + randomUUID();
    this.nativeTurn = nativeTurnId;
    this.events.emit({ type: 'turn.started', nativeTurnId, clientInputId: input.clientInputId });
    return { nativeTurnId };
  }
  private nativeTurn: string | undefined;
  emitPending() {
    this.events.emit({ type: 'request', requestKey: 'fixture-pending', kind: 'command_approval', payload: {} });
  }
  finish() {
    const nativeTurnId = this.nativeTurn!;
    this.events.emit({ type: 'item.completed', nativeItemId: nativeTurnId + '-result', itemType: 'agentMessage', payload: { id: nativeTurnId, type: 'agentMessage', text: 'deterministic fixture completed' } });
    this.events.emit({ type: 'turn.completed', nativeTurnId, status: 'completed' });
  }
  async interrupt() { if (this.nativeTurn) this.events.emit({ type: 'turn.completed', nativeTurnId: this.nativeTurn, status: 'interrupted' }); }
  async respond() { /* fixture never answers an approval */ }
  async close() { this.events.emit({ type: 'exit', code: 0, signal: null }); }
}

function openDb(path: string) {
  const db = new Database(path);
  db.pragma('foreign_keys=ON');
  runBundledMigrations(db);
  return db;
}
function host(db: Database.Database, root: string, hostName: string) {
  const store = new AgentStore(db);
  const instances: DeterministicInstance[] = [];
  const launched: string[] = [];
  const driver: AgentDriver = {
    id: 'codex-app-server', command: 'never-spawn',
    create() { const instance = new DeterministicInstance(); instances.push(instance); return instance; },
  };
  const runs = new AgentRunService({
    store, drivers: new Map([['codex-app-server', driver]]),
    processes: { read: pid => ({ pid, startedAt: 'deterministic-fixture-birth' }), state: () => 'unknown' },
    host: { instanceId: hostName, pid: process.pid, startedAt: null },
  });
  const tasks = new AgentTaskService({
    store, runs, profileDriver: () => 'codex-app-server',
    resolveLaunch: async ({ taskId }) => {
      launched.push(taskId ?? '(none)');
      return {
        driverId: 'codex-app-server', executable: { path: '/synthetic-no-native-launch', version: '0.169.0' },
        env: {}, stateRoot: root, compatibility: {}, extraArgs: [], model: 'restart-fixture-model',
      };
    },
  });
  return { store, runs, tasks, instances, launched };
}

it('D20-RS01 on-disk reopen: previous owner active turn becomes unknown, accepted queue remains stopped, duplicate key never dispatches; explicit continuation sends only pending/new turns', async () => {
  const privateRoot = process.env.M17_PROBE_PRIVATE_ROOT;
  if (!privateRoot || !process.env.WILLYOU_TEST_CACHE_DIR
    || !realpathSync(tmpdir()).startsWith(realpathSync(privateRoot) + sep)) {
    throw new Error('D20 restart fixture requires an independently scoped TMPDIR and cache');
  }
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'willyou-d20-restart-')));
  const work = join(root, 'work'), dbPath = join(root, 'ledger.sqlite');
  mkdirSync(work);
  let db: Database.Database | undefined;
  let recovered: ReturnType<typeof host> | undefined;
  try {
    db = openDb(dbPath);
    let firstHost: ReturnType<typeof host> | undefined = host(db, root, 'd20-before-restart');
    const taskId = firstHost.tasks.create({
      clientTaskId: randomUUID(), projectId: null, dirId: null, cwd: work,
      title: 'D20 restart fixture', profileId: 'fixture', model: 'restart-fixture-model', tier: 'ask',
    }).taskId;
    const input = (key: string, text: string) => ({ clientInputId: key, text, expectedSelectionRevision: 1 });
    const original = input('d20-original-unknown-key', 'First accepted work; no terminal receipt');
    const pending = input('d20-existing-queued-key', 'Second accepted work; has not dispatched');
    const firstReceipt = await firstHost.tasks.submit(taskId, original);
    await until(() => firstHost!.store.turn(firstReceipt.turnId)?.status === 'started' && !firstHost!.tasks.isDispatching(taskId), 5000);
    const secondReceipt = await firstHost.tasks.submit(taskId, pending);
    expect(secondReceipt.status).toBe('queued');
    firstHost.instances[0].emitPending();
    await until(() => firstHost!.store.pendingRequests(taskId).length === 1, 5000);
    const previousRunId = firstHost.store.turn(firstReceipt.turnId)!.run_id!;
    const nativeRequestId = firstHost.store.pendingRequests(taskId)[0].requestId;
    expect(firstHost.store.run(previousRunId)?.state).toBe('active');
    expect(firstHost.instances[0].started.map(x => x.clientInputId)).toEqual([original.clientInputId]);

    // Inject loss of the old owner at this actual persisted state. The fake
    // driver has no spawned process or future events. Intentionally don't
    // cleanly close old runs (that would erase the very crash boundary).
    await tick(20);
    db.close();
    firstHost = undefined;

    db = openDb(dbPath);
    const reopenedStore = new AgentStore(db);
    const orphans = reopenedStore.recoverOrphanRuns('d20-after-restart');
    expect(orphans.map(x => x.runId)).toEqual([previousRunId]);
    recovered = host(db, root, 'd20-after-restart');
    expect(recovered.store.run(previousRunId)).toMatchObject({ state: 'orphaned', error_code: 'HOST_RESTARTED' });
    expect(recovered.store.turn(firstReceipt.turnId)).toMatchObject({ status: 'unknown', error_code: 'HOST_RESTARTED' });
    expect(recovered.store.request(nativeRequestId)?.status).toBe('retired');
    expect(recovered.store.pendingRequests(taskId)).toEqual([]);
    expect(recovered.tasks.snapshot(taskId).queued.map(x => x.text)).toEqual([pending.text]);
    expect(recovered.tasks.status(taskId)).toBe('stopped');
    // Explicit same-key receipt query/replay and an attempted pump are not
    // fresh authorization. Both old keys must resolve to the same rows.
    const unknownReplay = await recovered.tasks.submit(taskId, original);
    const queuedReplay = await recovered.tasks.submit(taskId, pending);
    expect(unknownReplay).toMatchObject({ duplicate: true, turnId: firstReceipt.turnId, status: 'unknown' });
    expect(queuedReplay).toMatchObject({ duplicate: true, turnId: secondReceipt.turnId, status: 'accepted' });
    recovered.tasks.kick(taskId);
    await tick(30);
    expect(recovered.launched).toEqual([]);
    expect(recovered.instances).toEqual([]);
    expect(recovered.store.turns(taskId)).toHaveLength(2);
    expect(recovered.tasks.status(taskId)).toBe('stopped');
    expect(recovered.store.recoverOrphanRuns('d20-after-restart')).toEqual([]);

    const continuation = input('d20-human-continue-new-key', 'Authorized fixture continuation');
    const continuationReceipt = await recovered.tasks.submit(taskId, continuation);
    expect(continuationReceipt.duplicate).toBe(false);
    await until(() => recovered!.store.turn(secondReceipt.turnId)?.status === 'started' && !recovered!.tasks.isDispatching(taskId), 5000);
    recovered.instances[0].finish();
    await until(() => recovered!.store.turn(continuationReceipt.turnId)?.status === 'started' && !recovered!.tasks.isDispatching(taskId), 5000);
    recovered.instances[0].finish();
    await until(() => recovered!.store.turn(continuationReceipt.turnId)?.status === 'completed', 5000);
    const actualDispatched = recovered.instances.flatMap(instance => instance.started.map(x => x.clientInputId));
    expect(actualDispatched).toEqual([pending.clientInputId, continuation.clientInputId]);
    expect(recovered.store.turn(firstReceipt.turnId)?.status).toBe('unknown');
    expect(recovered.store.turn(secondReceipt.turnId)?.status).toBe('completed');
    expect(recovered.store.turns(taskId)).toHaveLength(3);
    console.info('D20-RS01_FACTS ' + JSON.stringify({
      layer: 'real disk SQLite + existing M14 host services; deterministic driver/owner-loss injection, not real native crash or model', sqliteReopen: true,
      taskId, previousRunId, previousTurnId: firstReceipt.turnId, queuedTurnId: secondReceipt.turnId,
      unknownReplay, queuedReplay, recoveryStatusBeforeContinue: 'stopped',
      dispatchBeforeExplicitContinue: 0, actualDispatchedAfterContinue: actualDispatched,
      originalFinalStatus: recovered.store.turn(firstReceipt.turnId)?.status, retiredNativeRequest: nativeRequestId,
    }));
  } finally {
    if (recovered) { await recovered.runs.closeAll(); await tick(20); }
    if (db?.open) db.close();
    rmSync(root, { recursive: true, force: true });
  }
}, 20000);
