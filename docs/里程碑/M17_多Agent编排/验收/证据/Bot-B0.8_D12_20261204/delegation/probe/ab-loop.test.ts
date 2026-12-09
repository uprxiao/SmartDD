import Database from 'better-sqlite3';
import { afterEach, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { runBundledMigrations } from '@main/db/migrations';
import type { RunContext } from '@main/core/applications/run-registry';
import { AgentStore } from '@main/core/agent/agent-store';
import { AgentRunService } from '@main/core/agent/agent-run-service';
import { AgentTaskService } from '@main/core/agent/agent-task-service';
import { DelegationService } from '@main/core/agent/delegation-service';
import { GitWorkspaces, runWorkspaceCommand } from '@main/core/agent/git-workspaces';
import { directoryIdentity } from '@main/core/agent/directory-queue';
import { HostBusinessRequests } from '@main/core/agent/host-business-requests';
import { Emitter, type AgentDriver, type DriverInstance, type DriverOpenOptions, type TurnInput } from '@main/core/agent/driver';
import type { DriverId } from '@main/core/agent/capabilities';
import { until, tick } from '@main/core/agent/test-doubles';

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
function fixture(command?: typeof runWorkspaceCommand) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'm14-delegation-'))), root = join(base, 'work'), home = join(base, 'home'), db = new Database(':memory:'); mkdirSync(root); mkdirSync(home); db.pragma('foreign_keys=ON'); runBundledMigrations(db);
  const store = new AgentStore(db), instances: Instance[] = [];
  const driver: AgentDriver = { id: 'codex-app-server', command: 'fixture', create: () => { const i = new Instance('codex-app-server'); instances.push(i); return i; } };
  const runs = new AgentRunService({ store, drivers: new Map([['codex-app-server', driver]]), processes: { read: p => ({ pid: p, startedAt: 'fixture-process-birth' }), state: () => 'unknown' }, host: { instanceId: 'fixture', pid: process.pid, startedAt: null } });
  let revision = 'r1', drained = true, trustedRead = false;
  const profile = (id: string) => { if (!['main', 'child'].includes(id)) throw Error('unknown profile'); return { profileId: id, driverId: 'codex-app-server' as const, name: id, revision, available: true, trustedRead, models: ['test'] }; };
  const tasks = new AgentTaskService({ store, runs, profileDriver: () => 'codex-app-server', resolveLaunch: async () => ({ driverId: 'codex-app-server', executable: { path: '/fixture', version: '0.169.0' }, env: {}, stateRoot: join(root, 'state'), compatibility: {}, extraArgs: [] }) });
  const git = new GitWorkspaces({ store, home, command });
  const co = new DelegationService({ store, runs, tasks, git, profile, profiles: () => [profile('main'), profile('child')], roots: id => [git.workspace(id)?.path ?? root], project: () => ({ id: 'fixture-project', name: 'Fixture' }), drained: async () => drained });
  const taskId = tasks.create({ projectId: null, dirId: null, cwd: root, title: 'parent', profileId: 'main', tier: 'ask' }).taskId; co.setMode(taskId, true);
  cleanups.push(async () => { await co.close(); for (const t of store.tasksWithQueue()) for (const q of store.queuedTurns(t)) tasks.cancelQueued(t, q.turn_id); instances.forEach(i => { i.delayedExit = false; }); await runs.closeAll(); await tick(20); db.close(); rmSync(base, { recursive: true, force: true }); });
  const send = async (text: string, id = taskId) => { const r = await tasks.submit(id, { text, clientInputId: randomUUID(), expectedSelectionRevision: tasks.snapshot(id).selectionRevision }); await until(() => instances.some(i => i.turns.some(t => t.clientInputId === store.turn(r.turnId)?.client_input_id)), 5000); return instances.find(i => i.turns.some(t => t.clientInputId === store.turn(r.turnId)?.client_input_id))!; };
  const delegate = (requestKey: string = randomUUID(), id = taskId, workspaceMode?: 'worktree') => co.delegate(runs.runForTask(id)!.runId, { requestKey, profileId: 'child', profileRevision: revision, title: 'child', instructions: 'child work', workspaceMode });
  return { root, db, store, runs, tasks, git, co, taskId, instances, send, delegate, setRead: (value: boolean) => { trustedRead = value; }, setRevision: (s: string) => { revision = s; }, setDrained: (b: boolean) => { drained = b; } };
}
// D12 targeted host integration probe. Root coordinates siblings; driver and outcomes are fixture.
it('D12 A/B sibling tasks retain distinct same-model sessions, and raw child completion cannot be interpreted as review pass', async () => {
  const f = fixture(); f.setRead(true);
  const facts: Record<string, unknown> = {};
  const root1 = await f.send('start team work fixture');
  const dispatch = (title: string, requestKey: string, instructions: string, access: 'read'|'write') =>
    f.co.delegate(f.runs.runForTask(f.taskId)!.runId, { requestKey, profileId: 'child', profileRevision:'r1', model:'test', title, instructions, access });
  const a = await dispatch('A producer', 'producer-receipt-1', 'Produce V1', 'write');
  // Current idempotency receipt ignores whether replay carries different intent. Do not treat as D12 intent-digest proof.
  const replay = await dispatch('A changed description', 'producer-receipt-1', 'Different intent', 'write');
  expect(replay.delegationId).toBe(a.delegationId);
  expect(f.co.view(f.taskId).childrenTotal).toBe(1);
  root1.finish();
  await until(() => f.instances[1]?.turns.length === 1,5000);
  const a1 = f.instances[1]; a1.finish('V1 result');
  await until(() => f.instances[2]?.turns.length===1,5000);
  const root2=f.instances[2];
  const b=await dispatch('B reviewer','reviewer-receipt-1','Independently review exact V1 result','read');
  await until(() => f.instances[3]?.turns.length===1,5000);
  const b1=f.instances[3];
  expect(a1.nativeId).not.toEqual(b1.nativeId);
  const bRun=f.runs.runForTask(b.childTaskId)!;
  // Peer delegation is intentionally not supported by M14; typed review is host-owned.
  expect(f.co.list({run:{runId:bRun.runId,taskId:b.childTaskId}} as RunContext).some(t=>t.name==='wy_delegate')).toBe(false);
  expect(()=>f.co.observe(b.childTaskId,a.childTaskId)).toThrow('本任务');
  b1.finish('FAIL: V1 must be revised');
  await until(()=>f.co.observe(f.taskId,b.childTaskId)[0].resultRevision===1,5000);
  const verdict1=f.co.observe(f.taskId,b.childTaskId)[0];
  const payload1=JSON.parse(verdict1.body!.chunk);
  expect(payload1.status).toBe('completed'); // transport completion is not business PASS
  expect(payload1.summary).toContain('FAIL: V1 must be revised');
  const aRework=await f.co.send(f.runs.runForTask(f.taskId)!.runId,a.childTaskId,'producer-rework-2','Revise V1 following B feedback, produce V2');
  expect((await f.co.send(f.runs.runForTask(f.taskId)!.runId,a.childTaskId,'producer-rework-2','Revise V1 following B feedback, produce V2')).attemptId).toBe(aRework.attemptId);
  root2.finish();
  // Parent may finish an already accepted B notification before the writer is admitted; finish only the root's own running turn.
  let a2: Instance|undefined;
  const completedRoots=new Set([root1,root2]);
  await until(()=>{
    a2=f.instances.find(i=>i.nativeId===a1.nativeId&&i.turns.some(t=>t.text.includes('produce V2')));
    if(a2)return true;
    const root=f.instances.findLast(i=>i.nativeId===root1.nativeId&&!completedRoots.has(i)&&i.turns.length>0);
    if(root){completedRoots.add(root);root.finish();}
    return false;
  },8000);
  expect(a2!.nativeId).toBe(a1.nativeId); a2!.finish('V2 result');
  await until(()=>!!f.runs.runForTask(f.taskId)?.turnId && f.co.observe(f.taskId,a.childTaskId)[0].resultRevision===2,6000);
  const rootRun3=f.runs.runForTask(f.taskId)!;
  const br=await f.co.send(rootRun3.runId,b.childTaskId,'reviewer-rework-2','Review V2, not stale V1');
  expect(br.attemptId).toBeTruthy();
  let b2: Instance|undefined;
  await until(()=>{b2=f.instances.find(i=>i.nativeId===b1.nativeId&&i.turns.some(t=>t.text.includes('Review V2')));return !!b2;},6000);
  expect(b2!.nativeId).toBe(b1.nativeId);b2!.finish('PASS: V2');
  await until(()=>f.co.observe(f.taskId,b.childTaskId)[0].resultRevision===2,6000);
  const verdict2=f.co.observe(f.taskId,b.childTaskId)[0];
  const payload2=JSON.parse(verdict2.body!.chunk);
  expect(payload2.status).toBe('completed');
  expect(payload2.summary).toContain('PASS: V2');
  expect(f.co.view(f.taskId).childrenTotal).toBe(2);
  expect(f.co.view(a.childTaskId).parentTaskId).toBe(f.taskId);
  expect(f.co.view(b.childTaskId).parentTaskId).toBe(f.taskId);
  const attempts=f.db.prepare('SELECT delegation_id,ordinal,kind,notified_at FROM agent_delegation_attempts ORDER BY delegation_id,ordinal').all();
  expect(attempts).toHaveLength(4);
  expect(attempts.every((x:any)=>x.notified_at)).toBe(true);
  console.info('D12_A_B_FACTS',JSON.stringify({producerTaskId:a.childTaskId,reviewerTaskId:b.childTaskId,producerNative:a1.nativeId,reviewerNative:b1.nativeId,model:'test',sameProfile:true,producerRevision:2,reviewerRevision:2,firstVerdict:payload1,secondVerdict:payload2,attempts,replayChangedIntent:'same original receipt',peerDelegation:'not exposed',peerObserve:'rejected',driver:'fixture'}));
},25000);
