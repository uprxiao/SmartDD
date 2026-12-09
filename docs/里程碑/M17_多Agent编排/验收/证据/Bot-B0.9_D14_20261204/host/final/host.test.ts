import Database from 'better-sqlite3';
import { spawn } from 'node:child_process';
import { afterEach, expect, it, vi } from 'vitest';
import { randomUUID, createHash } from 'node:crypto';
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
function fixture(command?: typeof runWorkspaceCommand, existing?: {base:string,taskId:string}) {
  const base = existing?.base ?? realpathSync(mkdtempSync(join(tmpdir(), 'm14-delegation-'))), root = join(base, 'work'), home = join(base, 'home'), db = new Database(join(base,'host.sqlite')); mkdirSync(root,{recursive:true}); mkdirSync(home,{recursive:true}); db.pragma('foreign_keys=ON'); runBundledMigrations(db);
  const store = new AgentStore(db), instances: Instance[] = [];
  const driver: AgentDriver = { id: 'codex-app-server', command: 'fixture', create: () => { const i = new Instance('codex-app-server'); instances.push(i); return i; } };
  const runs = new AgentRunService({ store, drivers: new Map([['codex-app-server', driver]]), processes: { read: p => ({ pid: p, startedAt: 'fixture-process-birth' }), state: () => 'unknown' }, host: { instanceId: randomUUID(), pid: process.pid, startedAt: null } });
  let revision = 'r1', drained = true, trustedRead = false;
  const profile = (id: string) => { if (!['main', 'child'].includes(id)) throw Error('unknown profile'); return { profileId: id, driverId: 'codex-app-server' as const, name: id, revision, available: true, trustedRead, models: ['test'] }; };
  const tasks = new AgentTaskService({ store, runs, profileDriver: () => 'codex-app-server', resolveLaunch: async () => ({ driverId: 'codex-app-server', executable: { path: '/fixture', version: '0.169.0' }, env: {}, stateRoot: join(root, 'state'), compatibility: {}, extraArgs: [] }) });
  const git = new GitWorkspaces({ store, home, command });
  const co = new DelegationService({ store, runs, tasks, git, profile, profiles: () => [profile('main'), profile('child')], roots: id => [git.workspace(id)?.path ?? root], project: () => ({ id: 'fixture-project', name: 'Fixture' }), drained: async () => drained });
  const taskId = existing?.taskId ?? tasks.create({ projectId: null, dirId: null, cwd: root, title: 'parent', profileId: 'main', tier: 'ask' }).taskId; if(!existing)co.setMode(taskId, true);
  let closed=false; const shutdown=async()=>{if(closed)return;closed=true;await co.close(); for (const t of store.tasksWithQueue()) for (const q of store.queuedTurns(t)) tasks.cancelQueued(t, q.turn_id); instances.forEach(i => { i.delayedExit = false; }); await runs.closeAll(); await tick(20); db.close();}; cleanups.unshift(async()=>{await shutdown();rmSync(base,{recursive:true,force:true});});
  const send = async (text: string, id = taskId) => { const r = await tasks.submit(id, { text, clientInputId: randomUUID(), expectedSelectionRevision: tasks.snapshot(id).selectionRevision }); await until(() => instances.some(i => i.turns.some(t => t.clientInputId === store.turn(r.turnId)?.client_input_id)), 5000); return instances.find(i => i.turns.some(t => t.clientInputId === store.turn(r.turnId)?.client_input_id))!; };
  const delegate = (requestKey: string = randomUUID(), id = taskId, workspaceMode?: 'worktree') => co.delegate(runs.runForTask(id)!.runId, { requestKey, profileId: 'child', profileRevision: revision, title: 'child', instructions: 'child work', workspaceMode });
  return { base, root, shutdown, db, store, runs, tasks, git, co, taskId, instances, send, delegate, setRead: (value: boolean) => { trustedRead = value; }, setRevision: (s: string) => { revision = s; }, setDrained: (b: boolean) => { drained = b; } };
}

type Binding = {taskId:string; attemptId:string; turnId:string; runId:string; bindingId:string; nativeId:string; ordinal:number; status:string; notifiedAt:string};
type Verdict = {key:string; work:string; artifactDigest:string; version:number; actorBotId:string; actual:Binding; decision:'PASS'|'FAIL'; issues:string[]};
const sha = (s:string|Buffer) => createHash('sha256').update(s).digest('hex');
const json = (x:unknown) => JSON.stringify(x);
function actualReceipt(host:Database.Database, taskId:string, attemptId:string): Binding | undefined {
  return host.prepare(`SELECT d.child_task_id AS taskId,a.attempt_id AS attemptId,a.child_turn_id AS turnId,
    t.run_id AS runId, b.binding_id AS bindingId,b.native_id AS nativeId,a.ordinal,t.status,a.notified_at AS notifiedAt
    FROM agent_delegations d JOIN agent_delegation_attempts a ON a.delegation_id=d.delegation_id
    JOIN agent_turns t ON t.turn_id=a.child_turn_id JOIN capability_runs r ON r.run_id=t.run_id
    JOIN agent_bindings b ON b.binding_id=r.binding_id WHERE d.child_task_id=? AND a.attempt_id=? AND b.task_id=d.child_task_id AND t.task_id=d.child_task_id AND b.native_confirmed_at IS NOT NULL`).get(taskId,attemptId) as Binding|undefined;
}
// Research-only SQLite candidate. Synthetic A/B instance IDs and explicit structured verdict input.
function gate(path:string,host:Database.Database){
  const db=new Database(path);
  db.pragma('journal_mode = WAL');
  db.exec(`CREATE TABLE IF NOT EXISTS work(id TEXT PRIMARY KEY, producer TEXT, reviewer TEXT, a_task TEXT,b_task TEXT,current_v INT NOT NULL DEFAULT 0,state TEXT NOT NULL DEFAULT 'await_artifact');
    CREATE TABLE IF NOT EXISTS artifact(work TEXT,v INT,digest TEXT,bytes BLOB,producer_receipt TEXT NOT NULL,review_attempt TEXT,PRIMARY KEY(work,v));
    CREATE TABLE IF NOT EXISTS verdict(work TEXT,key TEXT,intent TEXT,body TEXT,PRIMARY KEY(work,key));
    CREATE TABLE IF NOT EXISTS approval(work TEXT,v INT,digest TEXT,review_attempt TEXT,body TEXT,PRIMARY KEY(work,v));`);
  const fetchW=(w:string)=>db.prepare('SELECT * FROM work WHERE id=?').get(w) as any;
  const fetchA=(w:string,v:number)=>db.prepare('SELECT * FROM artifact WHERE work=? AND v=?').get(w,v) as any;
  const authority=(c:Binding,taskId:string,finished=true)=>{
    if(c.taskId!==taskId)throw Error('wrong task');
    const actual=actualReceipt(host,c.taskId,c.attemptId);
    if(!actual||json(actual)!==json(c))throw Error('actual receipt mismatch');
    if(finished&&(actual.status!=='completed'||!actual.notifiedAt))throw Error('actual attempt incomplete');
    return actual;
  };
  return { db, read:fetchW,
    create(work:string,a:string,b:string,aTask:string,bTask:string){
      if(a===b||aTask===bTask)throw Error('not independent');db.prepare('INSERT INTO work(id,producer,reviewer,a_task,b_task)VALUES(?,?,?,?,?)').run(work,a,b,aTask,bTask);
    },
    submit(work:string,v:number,bytes:Buffer,producer:Binding){ return db.transaction(()=>{
      const w=fetchW(work);authority(producer,w.a_task);
      if(w.state==='delivered'||w.current_v+1!==v||producer.ordinal!==v)throw Error('invalid producer version');
      const digest=sha(bytes);
      db.prepare('INSERT INTO artifact VALUES(?,?,?,?,?,NULL)').run(work,v,digest,bytes,json(producer));
      db.prepare("UPDATE work SET current_v=?,state='await_review' WHERE id=?").run(v,work);return digest;
    })();},
    bindReview(work:string,v:number,attemptId:string){return db.transaction(()=>{
      const w=fetchW(work), a=fetchA(work,v), actual=actualReceipt(host,w.b_task,attemptId);
      if(v!==w.current_v||w.state!=='await_review'||!actual||actual.ordinal!==v||actual.taskId===w.a_task||actual.nativeId===JSON.parse(a.producer_receipt).nativeId)throw Error('wrong review binding');
      const count=db.prepare('SELECT COUNT(*) AS n FROM artifact WHERE work=? AND review_attempt=?').get(work,attemptId) as any;
      if(count.n||a.review_attempt)throw Error('attempt already bound');
      db.prepare('UPDATE artifact SET review_attempt=? WHERE work=? AND v=?').run(attemptId,work,v);
    })();},
    review(e:Verdict,fault?:'before_commit'|'after_commit'){const result=db.transaction(()=>{
      const w=fetchW(e.work), intent=sha(json(e)), old=db.prepare('SELECT intent,body FROM verdict WHERE work=? AND key=?').get(e.work,e.key) as any;
      if(old){if(old.intent!==intent)throw Error('same key different intent');return {duplicate:true,state:JSON.parse(old.body).decision==='PASS'?'reviewed':'rework'};}
      if(!w||w.state!=='await_review'||e.version!==w.current_v)throw Error('stale or invalid state');
      const a=fetchA(e.work,e.version), producer=JSON.parse(a.producer_receipt) as Binding;
      if(!a||a.digest!==e.artifactDigest||sha(a.bytes)!==a.digest)throw Error('artifact mismatch');
      if(e.actorBotId!==w.reviewer||e.actorBotId===w.producer)throw Error('wrong reviewer');
      authority(e.actual,w.b_task);
      if(e.actual.attemptId!==a.review_attempt||e.actual.nativeId===producer.nativeId||e.actual.bindingId===producer.bindingId)throw Error('wrong or non-independent attempt');
      if(e.decision!=='PASS'&&e.decision!=='FAIL'||e.decision==='FAIL'&&!e.issues.length)throw Error('invalid verdict');
      db.prepare('INSERT INTO verdict VALUES(?,?,?,?)').run(e.work,e.key,intent,json(e));
      if(e.decision==='PASS'){db.prepare('INSERT INTO approval VALUES(?,?,?,?,?)').run(e.work,e.version,e.artifactDigest,e.actual.attemptId,json(e));db.prepare("UPDATE work SET state='reviewed' WHERE id=?").run(e.work);}
      else db.prepare("UPDATE work SET state='rework' WHERE id=?").run(e.work);
      if(fault==='before_commit')throw Error('FAULT_BEFORE_COMMIT');
      return {duplicate:false,state:fetchW(e.work).state};
    })();if(fault==='after_commit')throw Error('FAULT_AFTER_COMMIT');return result;},
    deliver(work:string,actor:string,producer:Binding){ return db.transaction(()=>{
      const w=fetchW(work), a=fetchA(work,w.current_v);
      if(w.state!=='reviewed'||actor!==w.producer)throw Error('review gate closed');
      authority(producer,w.a_task);
      const pass=db.prepare('SELECT * FROM approval WHERE work=? AND v=? AND digest=? AND review_attempt=?').get(work,w.current_v,a.digest,a.review_attempt);
      if(!pass||json(producer)!==a.producer_receipt||sha(a.bytes)!==a.digest)throw Error('current review proof missing');
      db.prepare("UPDATE work SET state='delivered' WHERE id=?").run(work);return {version:w.current_v,digest:a.digest};
    })();}
  }
}
// D12 targeted host integration probe. Root coordinates siblings; driver and outcomes are fixture.
it('D14 A/B regression sibling tasks retain distinct same-model sessions, and raw child completion cannot be interpreted as review pass', async () => {
  const f = fixture(); f.setRead(true);
  const facts: Record<string, unknown> = {}; const ledgerPath=join(f.root,'candidate-review.sqlite'); let g=gate(ledgerPath,f.db); cleanups.push(async()=>{if(g.db.open)g.db.close()});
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
  const aV1=f.co.observe(f.taskId,a.childTaskId)[0];
  const ar1=actualReceipt(f.db,a.childTaskId,aV1.attemptId)!;
  const b=await dispatch('B reviewer','reviewer-receipt-1','Independently review exact V1 result','read');
  await until(() => f.instances[3]?.turns.length===1,5000);
  const b1=f.instances[3];
  const bytes1=Buffer.from('fixture-result V1: blue'); writeFileSync(join(f.root,'frozen-v1.txt'),bytes1);
  g.create('work-1','bot-A','bot-B',a.childTaskId,b.childTaskId);
  const digest1=g.submit('work-1',1,readFileSync(join(f.root,'frozen-v1.txt')),ar1);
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
  const bR1=actualReceipt(f.db,b.childTaskId,verdict1.attemptId)!;
  g.bindReview('work-1',1,bR1.attemptId);
  expect(()=>g.deliver('work-1','bot-A',ar1)).toThrow('review gate closed');
  const fail1:Verdict={key:'v1-review',work:'work-1',artifactDigest:digest1,version:1,actorBotId:'bot-B',actual:bR1,decision:'FAIL',issues:['fixture issue: revise blue']};
  expect(()=>g.review(fail1,'before_commit')).toThrow('FAULT_BEFORE_COMMIT');
  expect(g.read('work-1').state).toBe('await_review');
  expect(g.db.prepare('SELECT COUNT(*) n FROM verdict').get()).toEqual({n:0});
  expect(g.db.prepare('SELECT COUNT(*) n FROM approval').get()).toEqual({n:0});
  expect(()=>g.review(fail1,'after_commit')).toThrow('FAULT_AFTER_COMMIT');
  g.db.close();g=gate(ledgerPath,f.db);
  expect(g.review(fail1)).toEqual({duplicate:true,state:'rework'});
  facts.verdict_fail_before_commit_rollback_after_commit_replay=true;
  expect(()=>g.review({...fail1,decision:'PASS',issues:[]})).toThrow('same key different intent');
  expect(()=>g.deliver('work-1','bot-A',ar1)).toThrow('review gate closed');
  // Real candidate ledger close/reopen (the actual host fixture continues).
  g.db.close();g=gate(ledgerPath,f.db);expect(g.read('work-1').state).toBe('rework');
  facts.fail_completed_blocks_delivery=true;facts.same_key_conflict_rejected=true;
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
  const aV2=f.co.observe(f.taskId,a.childTaskId)[0];
  const ar2=actualReceipt(f.db,a.childTaskId,aV2.attemptId)!;
  const bytes2=Buffer.from('fixture-result V2: green'); writeFileSync(join(f.root,'frozen-v2.txt'),bytes2);
  const digest2=g.submit('work-1',2,readFileSync(join(f.root,'frozen-v2.txt')),ar2);
  expect(digest2).not.toBe(digest1);
  expect(()=>g.review({...fail1,key:'stale-pass',decision:'PASS',issues:[]})).toThrow('stale or invalid state');
  expect(()=>g.deliver('work-1','bot-A',ar2)).toThrow('review gate closed');
  facts.old_version_approval_rejected=true;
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
  const bR2=actualReceipt(f.db,b.childTaskId,verdict2.attemptId)!;
  expect(bR2.nativeId).toBe(bR1.nativeId);expect(bR2.attemptId).not.toBe(bR1.attemptId);
  g.bindReview('work-1',2,bR2.attemptId);
  expect(()=>g.deliver('work-1','bot-A',ar2)).toThrow('review gate closed'); // PASS text not sufficient
  const pass2:Verdict={key:'v2-review',work:'work-1',artifactDigest:digest2,version:2,actorBotId:'bot-B',actual:bR2,decision:'PASS',issues:[]};
  expect(()=>g.review({...pass2,key:'wrong-native',actual:{...bR2,nativeId:ar2.nativeId}})).toThrow('actual receipt mismatch');
  expect(()=>g.review({...pass2,key:'wrong-attempt',actual:bR1})).toThrow('wrong or non-independent attempt');
  expect(()=>g.review({...pass2,key:'wrong-digest',artifactDigest:digest1})).toThrow('artifact mismatch');
  expect(()=>g.review({...pass2,key:'self-review',actorBotId:'bot-A',actual:ar2})).toThrow('wrong reviewer');
  expect(()=>g.review(pass2,'before_commit')).toThrow('FAULT_BEFORE_COMMIT');
  expect(g.read('work-1').state).toBe('await_review');
  expect(g.db.prepare('SELECT COUNT(*) n FROM verdict').get()).toEqual({n:1});
  expect(g.db.prepare('SELECT COUNT(*) n FROM approval').get()).toEqual({n:0});
  expect(()=>g.deliver('work-1','bot-A',ar2)).toThrow('review gate closed');
  expect(()=>g.review(pass2,'after_commit')).toThrow('FAULT_AFTER_COMMIT');
  g.db.close();g=gate(ledgerPath,f.db);
  expect(g.review(pass2)).toEqual({duplicate:true,state:'reviewed'});
  facts.verdict_pass_before_commit_rollback_after_commit_replay=true;
  expect(()=>g.review({...pass2,issues:['changed intent']})).toThrow('same key different intent');
  expect(()=>g.deliver('work-1','bot-B',ar2)).toThrow('review gate closed');
  expect(g.deliver('work-1','bot-A',ar2)).toEqual({version:2,digest:digest2});
  expect(g.read('work-1').state).toBe('delivered');
  expect(g.db.prepare('SELECT COUNT(*) AS n FROM verdict').get()).toEqual({n:2});
  expect(g.db.prepare('SELECT COUNT(*) AS n FROM approval').get()).toEqual({n:1});
  facts.wrong_native_attempt_actor_and_digest_rejected=true;facts.pass_text_alone_blocks=true;facts.explicit_exact_verdict_releases_a=true;facts.ledger_reopened=true;
  console.info('D14_BRIDGE_FACTS',json({facts,digest1,digest2,producerV1:ar1,reviewerV1:bR1,producerV2:ar2,reviewerV2:bR2,gate:g.read('work-1'),verdicts:g.db.prepare('SELECT v.body FROM verdict v ORDER BY key').all(),approvals:g.db.prepare('SELECT work,v,digest,review_attempt FROM approval').all()}));
  g.db.close();
  expect(f.co.view(f.taskId).childrenTotal).toBe(2);
  expect(f.co.view(a.childTaskId).parentTaskId).toBe(f.taskId);
  expect(f.co.view(b.childTaskId).parentTaskId).toBe(f.taskId);
  const attempts=f.db.prepare('SELECT delegation_id,ordinal,kind,notified_at FROM agent_delegation_attempts ORDER BY delegation_id,ordinal').all();
  expect(attempts).toHaveLength(4);
  expect(attempts.every((x:any)=>x.notified_at)).toBe(true);
  console.info('D14_A_B_FACTS',JSON.stringify({producerTaskId:a.childTaskId,reviewerTaskId:b.childTaskId,producerNative:a1.nativeId,reviewerNative:b1.nativeId,model:'test',sameProfile:true,producerRevision:2,reviewerRevision:2,firstVerdict:payload1,secondVerdict:payload2,attempts,replayChangedIntent:'same original receipt',peerDelegation:'not exposed',peerObserve:'rejected',driver:'fixture'}));
},25000);
type OpResponse={pid:number;state:string;dispatch:boolean;error?:string;receipt?:any;reason?:string};
async function worker(f:ReturnType<typeof fixture>, action:string, a:any, expectedCode=0):Promise<OpResponse> {
  return new Promise((resolve,reject)=>{
    const c=spawn('python3',['/tmp/d14-host/operation.py',join(f.base,'host.sqlite'),action,JSON.stringify(a)],{stdio:['ignore','pipe','pipe']});let out='',err='';
    c.stdout.on('data',x=>out+=x); c.stderr.on('data',x=>err+=x);
    c.on('error',reject);c.on('close',code=>{ if(code!==expectedCode)reject(Error('Unexpected python exit '+code+' '+err+' '+out)); else resolve(expectedCode?{pid:c.pid!,state:'FAULT_EXIT_'+code,dispatch:false}:JSON.parse(out)); });
  });
}
it('D14 candidate process race, committed M14 acceptance, original key reconciliation and stale/stop/revoke protections with two Work and one ordinary task',async()=>{
  const f=fixture(), parent2=f.tasks.create({projectId:null,dirId:null,cwd:f.root,title:'Team work two',profileId:'main',tier:'ask'}).taskId,
    ordinary=f.tasks.create({projectId:null,dirId:null,cwd:f.root,title:'Ordinary M14',profileId:'main',tier:'ask'}).taskId;
  f.co.setMode(parent2,true);
  const i1=await f.send('team one'), i2=await f.send('team two',parent2), iOrd=await f.send('normal ordinary task',ordinary);
  await worker(f,'create',{work:'w1',parent:f.taskId}); await worker(f,'create',{work:'w2',parent:parent2});
  const e={work:'w1',key:'d14-host-key-1',version:1,intent:{title:'work 1 child',instructions:'Review fixture document',model:'test'}};
  const race=await Promise.all([worker(f,'prepare',e),worker(f,'prepare',e)]);
  expect(race[0].pid).not.toBe(race[1].pid);expect(race.filter(r=>r.dispatch)).toHaveLength(1);
  expect(await worker(f,'prepare',{...e,intent:{...e.intent,instructions:'changed'}})).toMatchObject({error:'SAME_KEY_DIFFERENT_INTENT',dispatch:false});
  expect(await worker(f,'reconcile',e)).toMatchObject({state:'WAITING_RECONCILIATION',dispatch:false,reason:'HOST_ACCEPTANCE_UNKNOWN'});
  const dispatch=(id:string,e:any)=>f.co.delegate(f.runs.runForTask(id)!.runId,{requestKey:e.key,profileId:'child',profileRevision:'r1',model:'test',title:e.intent.title,instructions:e.intent.instructions,access:'write'});
  const a=await dispatch(f.taskId,e); // lost response: simulate no acknowledgement in candidate ledger
  expect(await worker(f,'reconcile',{...e,claimed:{child:'wrong-task'}})).toMatchObject({error:'WRONG_RECEIPT',dispatch:false});
  await worker(f,'reconcile',{...e,fault:'before_commit'},86);
  expect(f.db.prepare('SELECT state,receipt FROM d14_operation WHERE work=?').get(e.work)).toEqual({state:'PENDING',receipt:null});
  await worker(f,'reconcile',{...e,fault:'after_commit'},87); // commit succeeded but result lost
  const first=await worker(f,'reconcile',e), again=await worker(f,'prepare',e);
  expect(first.state).toBe('ACCEPTED');expect(first.receipt.child).toBe(a.childTaskId);expect(first.receipt.delegation).toBe(a.delegationId);
  expect(first.receipt.parent).toBe(f.taskId);expect(first.receipt.key).toBe(e.key);expect(again.receipt).toEqual(first.receipt);expect(again.dispatch).toBe(false);
  expect((await dispatch(f.taskId,e)).delegationId).toBe(a.delegationId); // production same-key contract independently
  const e2={...e,work:'w2',intent:{...e.intent,title:'work 2 child'}};
  expect(await worker(f,'prepare',e2)).toMatchObject({state:'PENDING',dispatch:true});
  const b=await dispatch(parent2,e2);
  expect(a.childTaskId).not.toBe(b.childTaskId);
  await worker(f,'control',{work:'w2',control:'REVOKED'});
  const retired=await worker(f,'reconcile',e2);expect(retired).toMatchObject({state:'RETIRED',dispatch:false});
  expect(retired.receipt.child).toBe(b.childTaskId);
  expect(await worker(f,'prepare',{...e2,key:'d14-host-key-2'})).toMatchObject({error:'REVOKED',dispatch:false});
  expect(await worker(f,'prepare',e2)).toMatchObject({state:'RETIRED',dispatch:false});
  await worker(f,'control',{work:'w1',control:'STOPPED',version:2});
  expect(await worker(f,'prepare',e)).toMatchObject({state:'ACCEPTED',dispatch:false,effective:false});
  expect(await worker(f,'prepare',{...e,key:'d14-host-key-3',version:2})).toMatchObject({error:'STOPPED',dispatch:false});
  await worker(f,'control',{work:'w1',control:'ACTIVE',version:2});
  expect(await worker(f,'prepare',{...e,key:'d14-host-key-4'})).toMatchObject({error:'STALE_VERSION',dispatch:false});
  // Actual host queue semantics, not candidate revocation propagation; already accepted work is not canceled by research ledger.
  const qA=f.co.queue.forTask(a.childTaskId)!,qB=f.co.queue.forTask(b.childTaskId)!;
  expect(qA.state).toBe('queued');expect(qB.state).toBe('queued');
  expect(qA.directory_identity).toBe(qB.directory_identity);expect(qA.accepted_order).toBeLessThan(qB.accepted_order);
  expect(f.co.queue.forTask(ordinary)).toBeUndefined();
  i1.finish('parent 1 suspended');i2.finish('parent 2 suspended');
  await until(()=>!!f.runs.runForTask(a.childTaskId)?.turnId,8000);
  const queueAtFirst={A:f.co.queue.get(qA.queue_id)?.state,B:f.co.queue.get(qB.queue_id)?.state};
  expect(queueAtFirst).toEqual({A:'active',B:'queued'});
  expect(f.runs.busy(f.runs.runForTask(ordinary)!.runId)).toBe(true);
  expect(()=>f.co.queue.release(qA.queue_id,{nativeExited:false,descendantsDrained:true,businessDrained:true,admissionFrozen:true})).toThrow('仍未排空');
  const childA=f.instances.find(i=>i.turns.some(t=>t.text.includes(e.intent.instructions)))!;expect(childA).toBeTruthy();childA.finish('work 1 done');
  // Parent result-notification turns can be admitted between sibling Work; release by finishing only matching root native ids.
  const rootSeen=new Set([i1,i2]);await until(()=>{
    if(f.runs.runForTask(b.childTaskId)?.turnId)return true;
    for(const i of f.instances)if([i1.nativeId,i2.nativeId].includes(i.nativeId)&&!rootSeen.has(i)&&i.turns.length){rootSeen.add(i);i.finish('parent notification');}
    return false;
  },9000);
  const queueAtSecond={A:f.co.queue.get(qA.queue_id)?.state,B:f.co.queue.get(qB.queue_id)?.state};
  expect(queueAtSecond).toEqual({A:'released',B:'active'});
  const rB=f.runs.runForTask(b.childTaskId)!;
  const childB=f.instances.find(i=>i.nativeId===f.store.binding(rB.bindingId)?.native_id)!;
  expect(childB).toBeTruthy();expect(childB.nativeId).not.toBe(childA.nativeId);childB.finish('work 2 done');
  iOrd.finish('ordinary complete');
  await until(()=>!f.co.queue.forTask(b.childTaskId),8000);
  expect(f.co.queue.get(qB.queue_id)?.state).toBe('released');
  const actualRows=f.db.prepare('SELECT parent_task_id,child_task_id,delegation_id,request_key FROM agent_delegations ORDER BY parent_task_id').all();
  expect(actualRows).toHaveLength(2);
  expect(f.db.prepare('SELECT COUNT(*) n FROM agent_delegation_attempts').get()).toEqual({n:2});
  const ordinaryAgain=await f.send('ordinary again',ordinary);expect(ordinaryAgain).toBe(iOrd);ordinaryAgain.finish('ordinary again done');
  const facts={race,first,retired,actualRows,queueAtFirst,queueAtSecond,after:{A:f.co.queue.get(qA.queue_id)?.state,B:f.co.queue.get(qB.queue_id)?.state},ordinaryRetainedNative:ordinaryAgain.nativeId,ordinaryQueued:false,beforeCommitRolledBack:true,afterCommitRecovered:true,staleStoppedRevokedRejected:true,wrongReceiptRejected:true,unknownAcceptanceBlocked:true,partialDrainRejected:true};
  console.info('D14_OPERATION_FACTS',json(facts));
},45000);
it('D14 reopens real M14 services and disk store, retains canceled original receipt, rejects disabled fresh delegate and mismatched host intent',async()=>{
  const f=fixture(); const root=await f.send('start work before stop');
  await worker(f,'create',{work:'restart-w',parent:f.taskId});
  const e={work:'restart-w',version:1,key:'restart-key-1',intent:{title:'before stop',instructions:'expected work',model:'test'}};
  expect(await worker(f,'prepare',e)).toMatchObject({dispatch:true});
  const old=await f.co.delegate(f.runs.runForTask(f.taskId)!.runId,{requestKey:e.key,profileId:'child',profileRevision:'r1',title:e.intent.title,instructions:'actual different work',model:'test',access:'write'});
  expect(await worker(f,'reconcile',e)).toMatchObject({error:'HOST_INTENT_MISMATCH',dispatch:false});
  f.co.setMode(f.taskId,false);await f.co.cancel(f.taskId,old.childTaskId);
  expect(f.co.observe(f.taskId,old.childTaskId)[0].state).toBe('canceled');root.finish();
  await until(()=>!f.co.queue.forTask(old.childTaskId),6000);
  await f.shutdown();
  const reopened=fixture(undefined,{base:f.base,taskId:f.taskId});
  expect(reopened.store.task(old.childTaskId)).toBeTruthy();
  expect(reopened.co.observe(reopened.taskId,old.childTaskId)[0].state).toBe('canceled');
  const newRoot=await reopened.send('new ordinary input after reopening');
  expect(newRoot.nativeId).toBe(root.nativeId);
  const oldReceipt=await reopened.co.delegate(reopened.runs.runForTask(reopened.taskId)!.runId,{requestKey:e.key,profileId:'child',profileRevision:'r1',title:e.intent.title,instructions:'actual different work',model:'test',access:'write'});
  expect(oldReceipt.delegationId).toBe(old.delegationId);expect(oldReceipt.childTaskId).toBe(old.childTaskId);expect(oldReceipt.state).toBe('canceled');
  await expect(reopened.delegate('restart-new-key')).rejects.toThrow('未开启');
  expect(reopened.db.prepare('SELECT COUNT(*) n FROM agent_delegation_attempts').get()).toEqual({n:1});
  expect(reopened.instances).toHaveLength(1);expect(reopened.instances[0].turns).toHaveLength(1);newRoot.finish();
  console.info('D14_REAL_REOPEN_FACTS',json({oldReceipt,reopenedReceipt:oldReceipt,rootNative:root.nativeId,reopenedNative:newRoot.nativeId,attempts:1,wrongHostIntentRejected:true,canceledChildRetained:true,newDisabledDelegateRejected:true,driver:'fixture',scope:'service instances and disk store reopened; no actual app restart'}));
},20000);
