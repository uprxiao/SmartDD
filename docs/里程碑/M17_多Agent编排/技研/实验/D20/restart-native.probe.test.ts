// D20-RS02: actual Codex app-server and real M14 task/Run/SQLite services.
// Phase one runs in a private Vitest host process and crashes ONLY itself at
// a persisted started native turn with visible model output. Phase two runs
// in a NEW host process, observes/drains the original owned native group,
// opens the same disk database and proves no original-key re-dispatch.
import Database from 'better-sqlite3';
import { expect, it } from 'vitest';
import { randomUUID, createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, realpathSync, existsSync, openSync, fsyncSync, closeSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { runBundledMigrations } from '@main/db/migrations';
import { AgentStore } from '@main/core/agent/agent-store';
import { AgentRunService } from '@main/core/agent/agent-run-service';
import { AgentTaskService } from '@main/core/agent/agent-task-service';
import { DRIVERS } from '@main/core/agent/registry';
import { MacProcessIdentityReader, type ProcessIdentity } from '@main/core/applications/process-identity';

const model = 'gpt-6.1-sol', baseURL = 'https://rjmodel.rjupc.com/v1';
const original = { clientInputId: 'd20-rs02-original-unknown', text: '仅文字写作、不调用任何工具、不读取或写入任何文件。请立即用普通中文写 24 个公共图书馆读书活动的安全、温和、独立主题，每条约 60 字。为验证文本流，不要省略或将条目压缩为一行。', expectedSelectionRevision: 1 };
const queued = { clientInputId: 'd20-rs02-accepted-not-sent', text: '第二轮排队请求：撰写普通图书馆活动摘要。只有本实验确认才可派发。', expectedSelectionRevision: 1 };
const digest = (s: string) => createHash('sha256').update(s).digest('hex');
const delay = (ms: number) => new Promise<void>(done => setTimeout(done, ms));
const iso = () => new Date().toISOString();
const identityOf = (row: { pid: number | null, process_started_at: string | null }) => {
  if (!row.pid || !row.process_started_at) throw Error('Native process birth identity is unknown');
  return { pid: row.pid, startedAt: row.process_started_at };
};
function context() {
  const rootEnv = process.env.D20_NATIVE_RESTART_ROOT;
  if (!rootEnv || process.env.D20_NATIVE_RESTART_APPROVAL !== 'one-real-turn'
    || !process.env.WILLYOU_TEST_CACHE_DIR || !process.env.D20_NATIVE_RESTART_PHASE) {
    throw Error('Explicit private D20 native restart context and single-turn authorization required');
  }
  const root = realpathSync(rootEnv);
  if (!root.startsWith('/private/tmp/willyou-d20-restart-live.') || !realpathSync(tmpdir()).startsWith(root + sep)
    || !process.env.HOME || !realpathSync(process.env.HOME).startsWith(root + sep)) {
    throw Error('Unsafe or unscoped restart context');
  }
  const evidence = join(root, 'evidence'), work = join(root, 'work'), stateRoot = join(root, 'native-codex');
  for (const path of [evidence, work, stateRoot]) mkdirSync(path, { recursive: true });
  const write = (name: string, obj: unknown) => {
    const target = join(evidence, name);
    writeFileSync(target, JSON.stringify(obj, null, 2) + '\n', { mode: 0o600 });
    const fd = openSync(target, 'r'); try { fsyncSync(fd); } finally { closeSync(fd); }
  };
  const helper = realpathSync(process.env.D20_HELPER ?? resolve('out/native/willyou-process-identity'));
  const processes = new MacProcessIdentityReader(helper);
  const hostBirth = processes.read(process.pid);
  if (!hostBirth) throw Error('Cannot verify private host process birth');
  return { root, evidence, work, stateRoot, write, processes, hostBirth,
    dbPath: join(root, 'ledger.sqlite'), model };
}
type Context = ReturnType<typeof context>;
function openDb(path: string) {
  const db = new Database(path);
  db.pragma('foreign_keys=ON'); db.pragma('journal_mode=WAL'); runBundledMigrations(db);
  return db;
}
async function prepare(c: Context) {
  const providerKey = process.env.RJMODEL_API_KEY;
  if (!providerKey) throw Error('Existing approved provider environment missing');
  if (existsSync(c.dbPath) || existsSync(join(c.evidence, 'crash-seam.json'))) throw Error('Never reuse an earlier preparation root');
  const db = openDb(c.dbPath), store = new AgentStore(db);
  const hostId = 'd20-rs02-before-' + randomUUID();
  const runs = new AgentRunService({ store, drivers: DRIVERS, processes: c.processes,
    host: { instanceId: hostId, pid: c.hostBirth.pid, startedAt: c.hostBirth.startedAt } });
  const native = realpathSync(process.env.D20_CODEX ?? '/Users/liubu/.local/lib/node_modules/@openai/codex/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex');
  const version = execFileSync(native, ['--version'], { encoding: 'utf8' }).trim();
  const h = join(c.stateRoot, 'home');
  for (const path of [h, join(h, 'tmp'), join(h, 'config'), join(h, 'cache')]) mkdirSync(path, { recursive: true });
  const env = { HOME: h, CODEX_HOME: c.stateRoot, TMPDIR: join(h, 'tmp') + '/', XDG_CONFIG_HOME: join(h, 'config'), XDG_CACHE_HOME: join(h, 'cache'),
    PATH: '/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin', LANG: 'en_US.UTF-8', OPENAI_API_KEY: providerKey,
    DISABLE_AUTOUPDATER: '1', DISABLE_TELEMETRY: '1', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' };
  const extraArgs = ['-c', 'model_provider="d20_research"', '-c', `model_providers.d20_research={name="D20",base_url="${baseURL}",wire_api="responses",env_key="OPENAI_API_KEY",requires_openai_auth=false}`,
    '-c', `model="${model}"`, '-c', 'model_reasoning_effort="low"', '-c', 'features.hooks=false', '-c', 'features.plugins=false', '-c', 'features.remote_plugin=false',
    '-c', 'analytics.enabled=false', '-c', 'web_search="disabled"', '--disable', 'plugins', '--disable', 'apps', '-c', 'features.multi_agent=false'];
  let nativeStarts = 0, launchResolutions = 0;
  const tasks = new AgentTaskService({ store, runs, profileDriver: () => 'codex-app-server',
    resolveLaunch: async () => {
      launchResolutions++;
      if (launchResolutions > 1) throw Error('D20 RS02 admits at most one native launch');
      return { driverId: 'codex-app-server', executable: { path: native, version }, env, stateRoot: c.stateRoot, compatibility: { rs02: 'private', model },
        extraArgs, model };
    } });
  // Single-turn experiment cap at the real task dispatch boundary (called
  // twice during opening); block the second accepted turn even if the model
  // unexpectedly completes before the crash seam.
  tasks.attachCoordination({
    beforeDispatch: async (taskId) => store.queuedTurns(taskId)[0]?.client_input_id === original.clientInputId && nativeStarts === 0,
    opened() {}, async settleClosedRun() {}, assertTargetCurrent() {}, blocked: () => false, waitingChildren: () => false,
    hasUnfinishedChildren: () => false, userContinued() {}, async userStopped() {}, readOnly: () => true,
  });
  const taskId = tasks.create({ clientTaskId: randomUUID(), projectId: null, dirId: null, cwd: c.work, title: 'D20 RS02 isolated native restart', profileId: 'rs02', model, tier: 'ask' }).taskId;
  c.write('prepare-identity.json', { hostId, hostBirth: c.hostBirth, taskId, native, version, model, provider: baseURL, limit: 1,
    environment: Object.keys(env).sort(), work: c.work, stateRoot: c.stateRoot, authorization: 'one native turn only', timestamp: iso() });
  let received: { nativeTurnId: string, runId: string, textDigest: string, textLength: number, at: string } | undefined;
  let started: { runId: string, nativeTurnId: string, at: string } | undefined;
  let terminalBeforeCrash = false, diagnostic = '';
  let signalVisible!: () => void;
  const visible = new Promise<void>(done => { signalVisible = done; });
  const stopLive = runs.onLive(({ taskId: observedTask, runId, event }) => {
    if (observedTask !== taskId) return;
    if (event.type === 'turn.started') {
      nativeStarts++;
      started = { runId, nativeTurnId: event.nativeTurnId, at: iso() };
    } else if (event.type === 'message.delta' && event.text.trim() && started && !received) {
      received = { runId, nativeTurnId: started.nativeTurnId, textDigest: digest(event.text), textLength: event.text.length, at: iso() };
      signalVisible();
    } else if (event.type === 'turn.completed') {
      terminalBeforeCrash = true;
      signalVisible();
    } else if (event.type === 'diagnostic') {
      // Keep diagnostics bounded and avoid writing provider responses or secrets.
      diagnostic = event.message.replaceAll(providerKey, '[REDACTED]').slice(-400);
    }
  });
  let secondReceipt: Awaited<ReturnType<typeof tasks.submit>> | undefined;
  try {
    const firstReceipt = await tasks.submit(taskId, original);
    secondReceipt = await tasks.submit(taskId, queued);
    expect(secondReceipt.status).toBe('queued');
    expect(store.turn(secondReceipt.turnId)?.status).toBe('accepted');
    const deadline = setTimeout(signalVisible, 120_000);
    try { await visible; } finally { clearTimeout(deadline); }
    // Resume only after the event handler returns and persisted M14 state is
    // observable. No provider call is dispatched from the test itself.
    const first = store.turn(firstReceipt.turnId)!;
    if (!received || terminalBeforeCrash || !started || first.status !== 'started') {
      c.write('preparation-red.json', { nativeStarts, hadVisibleDelta: Boolean(received), terminalBeforeCrash, persistedStatus: first.status, diagnostic, limit: 1, timestamp: iso() });
      throw Error('No valid crash seam: native visible output absent, prior terminal, or elapsed timeout');
    }
    expect(nativeStarts).toBe(1);
    expect(launchResolutions).toBe(1);
    expect(first.native_turn_id).toBe(started.nativeTurnId);
    expect(first.run_id).toBe(received.runId);
    const row = store.run(first.run_id!)!;
    const nativeBirth = identityOf(row);
    expect(row.state).toBe('active');
    expect(c.processes.state(c.hostBirth)).toBe('running');
    expect(c.processes.state(nativeBirth)).toBe('running');
    const group = c.processes.ownedGroup(nativeBirth);
    expect(group?.state).toBe('running');
    expect(group?.processes.some(p => p.pid === nativeBirth.pid && p.startedAt === nativeBirth.startedAt)).toBe(true);
    const pending = store.turn(secondReceipt.turnId)!;
    expect(pending).toMatchObject({ status: 'accepted', run_id: null, source_kind: 'user' });
    expect(store.turns(taskId)).toHaveLength(2);
    db.pragma('wal_checkpoint(FULL)');
    c.write('crash-seam.json', {
      timestamp: iso(), hostId, hostBirth: c.hostBirth, hostPid: process.pid, nativeBirth, nativeGroup: group,
      nativeStarts, launchResolutions, taskId, runId: row.run_id, bindingId: row.binding_id,
      firstReceipt, secondReceipt, nativeTurnId: started.nativeTurnId, firstStatus: first.status, secondStatus: pending.status,
      firstInputDigest: digest(original.text), secondInputDigest: digest(queued.text), nativeVisibleDelta: received,
      native, version, model, provider: baseURL, nextAction: 'SIGKILL only this original isolated host worker, no graceful close',
    });
    // Deliberate real crash of the current private host child itself. Unlike
    // tasks.stop() / runs.closeAll(), this must leave an active database row.
    process.kill(process.pid, 'SIGKILL');
    throw Error('Private worker crash was not effected');
  } finally {
    // Executed only on a prep failure or unsupported kill, never for the
    // expected abrupt crash. Close only this experiment's native process(es).
    stopLive();
    if (secondReceipt && store.turn(secondReceipt.turnId)?.status === 'accepted') tasks.cancelQueued(taskId, secondReceipt.turnId);
    await runs.closeAll();
    const own = (db.prepare('SELECT run_id FROM capability_runs').all() as { run_id: string }[]);
    const proof = [];
    for (const row of own) {
      const nativeRow = store.run(row.run_id)!;
      proof.push({ runId: row.run_id, state: nativeRow.state, drained: await runs.drainNativeGroup(row.run_id) });
    }
    c.write('prepare-failure-cleanup.json', { timestamp: iso(), proof, nativeStarts });
    db.close();
  }
}
async function restore(c: Context) {
  const seam = JSON.parse(readFileSync(join(c.evidence, 'crash-seam.json'), 'utf8'));
  expect(seam.nativeStarts).toBe(1);
  expect(seam.hostBirth.pid).not.toBe(c.hostBirth.pid);
  expect(c.processes.state(seam.hostBirth)).toBe('stopped');
  expect(seam.nextAction).toMatch(/^SIGKILL only this original isolated host worker/);
  const nativeBirth = seam.nativeBirth as ProcessIdentity;
  const groupBefore = c.processes.ownedGroup(nativeBirth);
  if (!groupBefore) throw Error('Original native group identity cannot be recovered');
  const signalProof: unknown[] = [];
  // The app-server often exits naturally when its host closes stdin. Observe
  // the exact group first; if it hasn't, stop only the proven original root.
  const naturalDeadline = Date.now() + 5000;
  while (c.processes.state(nativeBirth) === 'running' && Date.now() < naturalDeadline) await delay(50);
  const signalRoot = (signal: NodeJS.Signals) => {
    const group = c.processes.ownedGroup(nativeBirth);
    if (group?.state !== 'running' || !group.processes.some(p => p.pid === nativeBirth.pid && p.startedAt === nativeBirth.startedAt)
      || c.processes.state(nativeBirth) !== 'running') throw Error('Refuse signaling an unverified native root');
    process.kill(nativeBirth.pid, signal);
    signalProof.push({ timestamp: iso(), signal, root: nativeBirth, group });
  };
  if (c.processes.state(nativeBirth) === 'running') {
    signalRoot('SIGTERM');
    const termDeadline = Date.now() + 3000;
    while (c.processes.state(nativeBirth) === 'running' && Date.now() < termDeadline) await delay(50);
  }
  if (c.processes.state(nativeBirth) === 'running') signalRoot('SIGKILL');
  const stopDeadline = Date.now() + 3000;
  while (c.processes.state(nativeBirth) === 'running' && Date.now() < stopDeadline) await delay(50);
  expect(c.processes.state(nativeBirth)).toBe('stopped');

  // A genuinely new host process, fresh SQLite connection, fresh services.
  const db = openDb(c.dbPath), store = new AgentStore(db);
  const hostId = 'd20-rs02-after-' + randomUUID();
  const runs = new AgentRunService({ store, drivers: DRIVERS, processes: c.processes,
    host: { instanceId: hostId, pid: c.hostBirth.pid, startedAt: c.hostBirth.startedAt } });
  let launchResolutions = 0, nativeStarts = 0;
  const stopLive = runs.onLive(({ event }) => { if (event.type === 'turn.started') nativeStarts++; });
  try {
    const previous = store.run(seam.runId)!;
    expect(previous).toMatchObject({ state: 'active', owner_instance_id: seam.hostId, binding_id: seam.bindingId, pid: nativeBirth.pid, process_started_at: nativeBirth.startedAt });
    expect(store.turn(seam.firstReceipt.turnId)).toMatchObject({ status: 'started', run_id: seam.runId, native_turn_id: seam.nativeTurnId });
    expect(store.turn(seam.secondReceipt.turnId)).toMatchObject({ status: 'accepted', run_id: null });
    const drained = await runs.drainNativeGroup(seam.runId);
    const groupAfter = c.processes.ownedGroup(nativeBirth);
    c.write('native-cleanup.json', { timestamp: iso(), groupBefore, signals: signalProof, groupAfter, rootState: c.processes.state(nativeBirth), exactGroupDrained: drained });
    expect(drained).toBe(true);
    expect(groupAfter).toEqual({ state: 'stopped', processes: [] });
    const orphans = store.recoverOrphanRuns(hostId);
    expect(orphans).toEqual([{ runId: seam.runId, taskId: seam.taskId, pid: nativeBirth.pid, processStartedAt: nativeBirth.startedAt }]);
    expect(store.run(seam.runId)).toMatchObject({ state: 'orphaned', error_code: 'HOST_RESTARTED' });
    expect(store.turn(seam.firstReceipt.turnId)).toMatchObject({ status: 'unknown', error_code: 'HOST_RESTARTED' });
    const tasks = new AgentTaskService({ store, runs, profileDriver: () => 'codex-app-server',
      resolveLaunch: async () => { launchResolutions++; throw Error('Recovery must never start another native process'); } });
    expect(tasks.status(seam.taskId)).toBe('stopped');
    expect(tasks.snapshot(seam.taskId).queued.map(x => x.text)).toEqual([queued.text]);
    const oldReplay = await tasks.submit(seam.taskId, original);
    const queuedReplay = await tasks.submit(seam.taskId, queued);
    expect(oldReplay).toMatchObject({ duplicate: true, turnId: seam.firstReceipt.turnId, status: 'unknown' });
    expect(queuedReplay).toMatchObject({ duplicate: true, turnId: seam.secondReceipt.turnId, status: 'accepted' });
    tasks.kick(seam.taskId);
    await delay(100);
    // The pending work stays untouched because no new genuine authorization
    // occurred; querying a receipt is not a continuation command.
    expect(launchResolutions).toBe(0);
    expect(nativeStarts).toBe(0);
    expect(store.turns(seam.taskId)).toHaveLength(2);
    expect(store.turn(seam.firstReceipt.turnId)?.status).toBe('unknown');
    expect(store.turn(seam.secondReceipt.turnId)?.status).toBe('accepted');
    expect(tasks.status(seam.taskId)).toBe('stopped');
    expect(db.prepare('SELECT COUNT(*) AS count FROM capability_runs').get()).toEqual({ count: 1 });
    expect(store.recoverOrphanRuns(hostId)).toEqual([]);
    c.write('restore-result.json', { timestamp: iso(), passed: true, hostId, newHostBirth: c.hostBirth, priorHostState: c.processes.state(seam.hostBirth),
      priorRun: { runId: seam.runId, status: store.run(seam.runId)?.state, error: store.run(seam.runId)?.error_code },
      oldReplay, queuedReplay, statusAfterRecovery: tasks.status(seam.taskId), taskQueue: [seam.secondReceipt.turnId],
      totalNativeStarted: seam.nativeStarts + nativeStarts, recoveredNativeStarts: nativeStarts, recoveredLaunchResolutions: launchResolutions,
      groupAfter, originalFinalStatus: store.turn(seam.firstReceipt.turnId)?.status, terminalEvidence: 'incomplete original; no resend, not business acceptance' });
    console.info('D20-RS02 recovered: zero native starts, original unknown, queued paused, exact prior group stopped');
  } finally { stopLive(); await runs.closeAll(); db.close(); }
}

it('D20-RS02 genuine native turn and deliberate private-host crash/reopen', async () => {
  const c = context();
  const phase = process.env.D20_NATIVE_RESTART_PHASE;
  if (phase === 'prepare') await prepare(c);
  else if (phase === 'restore') await restore(c);
  else throw Error('Unknown restart phase');
}, 160000);
