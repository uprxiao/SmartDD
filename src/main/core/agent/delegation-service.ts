import { assertManagedGitBase,assertManagedGitSource,type ManagedWorkBoundary,type ManagedPrivateWorkspace,type ManagedGitBase } from './managed-work-boundary';
import {lstatSync,realpathSync} from 'node:fs';
import { HandoffService } from './handoff';
import type { AgentHostOperation } from '../applications/agent-host-tools';
import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { z } from 'zod';
import type { BridgeTool } from '@shared/application-bridge';
import type { AgentHostTools } from '../applications/agent-host-tools';
import type { RunContext } from '../applications/run-registry';
import { AgentStore, sha256, type AgentSelection } from './agent-store';
import { AgentRunService, type RunHandle } from './agent-run-service';
import { AgentTaskService, rangeOf } from './agent-task-service';
import { DriverError } from './driver';
import type { DriverId } from './capabilities';
import { DirectoryQueue, directoryIdentity, overlappingIdentity } from './directory-queue';
import { GitWorkspaces, type MergeCheck } from './git-workspaces';
import { type Tier } from './permissions';
import type { TaskCoordination } from './task-coordination';
const at = () => new Date().toISOString();
function elapsedSeconds(turn: { started_at: string | null; ended_at: string | null } | undefined) {
  if (!turn?.started_at) return null;
  const start = Date.parse(turn.started_at);
  const end = turn.ended_at ? Date.parse(turn.ended_at) : Date.now();
  return Number.isFinite(start) && Number.isFinite(end) ? Math.max(0, Math.round((end - start) / 1000)) : null;
}
const key = z.string().regex(/^[A-Za-z0-9_-]{8,128}$/);
const delegateSchema = z.object({ requestKey: key, profileId: z.string().min(1).max(128), profileRevision: z.string().min(1).max(128).optional(), title: z.string().trim().min(1).max(120), instructions: z.string().min(1).refine(s => Buffer.byteLength(s) <= 128 * 1024), model: z.string().min(1).max(256).optional(), access: z.enum(['read', 'write']).optional(), workspaceMode: z.enum(['shared', 'worktree']).optional() }).strict();
type DelegateInput = z.infer<typeof delegateSchema>;
export interface DelegationProfile { profileId: string; driverId: DriverId; name: string; revision: string; available: boolean; models: string[]; trustedRead?: boolean }
/** 主任务请求只读，但目标不是宿主可证明的只读角色：按写入型排队，仍保留只读意图。 */
const readRequestManagedAsWrite = (target: { requestedAccess: string; actualAccess: string }) => target.requestedAccess === 'read' && target.actualAccess === 'write';
interface Target { profile: DelegationProfile; model?: string; effort?: string; managed?:boolean; tier: Tier; parentTier?: Tier; tierNotice?: string; requestedAccess: string; actualAccess: 'read' | 'write'; strategy: 'git' | 'serial'|'private'; privateWorkspace?:ManagedPrivateWorkspace; gitSource?:ManagedGitBase['source']; gitIntegration?:ManagedGitBase['integration']; baseCommit?: string; uncommittedFiles?: number; repoRoot?: string; parentBranch?: string; parentCwd: string; title: string; directoryIdentity: string; startHead?: string; resultItemId?: string }
const modeOf=(target:Target):'worktree'|'shared'|'private'=>target.strategy==='git'?'worktree':target.strategy==='private'?'private':'shared';
function assertPrivateWorkspace(v:ManagedPrivateWorkspace){
  const p=realpathSync(v.path),s=lstatSync(p,{bigint:true});
  if(p!==v.path||!s.isDirectory()||s.isSymbolicLink()||String(s.dev)!==v.device||String(s.ino)!==v.inode||directoryIdentity(p,[p]).identity!==v.identity)throw new DriverError('REJECTED','受管私有工作目录原物理身份已变化');
}
interface ManagedDelegationOptions {
  effort?:string;
  privateWorkspace?:ManagedPrivateWorkspace;
  /** Explicit main-only proof from the qualified Work runtime; never inferred from cwd or a caller hint. */
  hostOnlyRead?:boolean;
  gitBase?:ManagedGitBase;
  assertAuthorized():void;
  acceptOriginal():void;
}
interface ManagedReattemptOptions extends ManagedDelegationOptions {
  delegationId:string;
  previousAttemptId:string;
  childTaskId:string;
  assertNoticeUnissued(turnId:string):void;
}
export interface DelegationRow { delegation_id: string; parent_task_id: string; child_task_id: string; parent_run_id: string; target_json: string; access: 'read' | 'write'; request_key: string; result_revision: number; delivery_state: 'queued' | 'running' | 'delivered' | 'queued_for_parent' | 'canceled' | 'failed' }
interface Attempt { attempt_id: string; delegation_id: string; ordinal: number; kind: string; input_ref: string; child_turn_id: string | null; commit_range: string | null; notified_at: string | null; merge_check_json: string | null }
/** Public delegation and UI use the same persistent command service. A caller's identity is always host-derived. */
export class DelegationService implements TaskCoordination, AgentHostTools {
  readonly queue: DirectoryQueue;
  private managedWork?:ManagedWorkBoundary;
  attachManagedWork(work:ManagedWorkBoundary){this.managedWork=work;}
  private readonly businessWaiters=new Map<string,number>();
  private readonly businessLeases = new Map<string,number>();
  businessBusy(taskId:string){return (this.businessLeases.get(taskId)??0)>0;}
  async acquireBusiness(taskId: string, signal: AbortSignal) {
    this.businessWaiters.set(taskId, (this.businessWaiters.get(taskId) ?? 0) + 1);
    let admitted = false;
    try {
      while (true) {
        if (signal.aborted || this.closed || this.stopped(taskId)) throw new DriverError('REJECTED', '业务操作已取消');
        this.selection(taskId);
        if (!this.blocked(taskId) && !this.d.runs.closingForTask(taskId) && this.admitWrite(taskId)) {
          admitted = true;
          break;
        }
        this.schedule();
        await wait(50, undefined, { signal });
      }
    } finally {
      const left = (this.businessWaiters.get(taskId) ?? 1) - 1;
      if (left) this.businessWaiters.set(taskId, left);
      else {
        this.businessWaiters.delete(taskId);
        if (!admitted && !this.d.store.queuedTurns(taskId).length) this.queue.cancel(taskId);
      }
      this.schedule();
    }
    this.businessLeases.set(taskId, (this.businessLeases.get(taskId) ?? 0) + 1);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const left = (this.businessLeases.get(taskId) ?? 1) - 1;
      if (left) this.businessLeases.set(taskId, left);
      else {
        this.businessLeases.delete(taskId);
        const q = this.queue.forTask(taskId);
        if (q?.state === 'active' && !this.d.runs.runForTask(taskId) && !this.d.runs.closingForTask(taskId) && !this.draining.has(taskId)) {
          this.queue.release(q.queue_id, { nativeExited: true, descendantsDrained: true, businessDrained: true, admissionFrozen: true });
        }
      }
      this.schedule();
    };
  }
  private readonly draining = new Map<string, string>();
  private readonly preparing = new Set<string>();
  private readonly prepareAbort = new Map<string, AbortController>();
  private readonly finishing = new Map<string, Promise<void>>();
  private readonly resultFinishing = new Set<string>();
  private readonly notices = new Set<string>();
  private readonly contexts = new Map<string, string>();
  private readonly pendingWork = new Set<Promise<void>>();
  private readonly pausing = new Map<string, Promise<void>>();
  private scheduled = false; private working = false; private again = false; private closed = false;
  private readonly timer: ReturnType<typeof setInterval>;
  private readonly disposeListeners: (() => void)[] = [];
  constructor(private readonly d: { store: AgentStore; runs: AgentRunService; tasks: AgentTaskService; git: GitWorkspaces; roots(taskId: string): string[]; profile(id: string): DelegationProfile; profiles(): DelegationProfile[]; managedModelOffered?(profileId: string, model: string, effort?: string): boolean; project(id: string | null): { id: string; name: string }; drained?(runId: string): Promise<boolean>; maxChildren?: number }) {
    this.queue = new DirectoryQueue(d.store); d.tasks.attachCoordination(this);
    this.disposeListeners.push(d.runs.onLive(({ taskId, runId, event }) => {
      if (event.type === 'node.state') this.schedule();
      if (event.type === 'turn.completed') {
        const goal = d.store.goal(taskId);
        if (!this.parentOf(taskId) && !this.waitingChildren(taskId) && (goal?.status === 'active' || !this.competitor(taskId))) return;
        // Freeze before turn.ended listeners can pump another input or a goal can open its next turn.
        this.draining.set(taskId, runId); d.runs.hold(taskId, true); void this.pauseWaitingGoal(taskId, runId).catch(() => {}); this.schedule();
      }
    }));
    this.disposeListeners.push(d.store.subscribe(e => {
      if (e.type.startsWith('request.')) { const parent = this.parentOf(e.taskId); if (parent) d.store.tx(emit => emit(parent.parent_task_id, 'delegation.requestChanged', { childTaskId: e.taskId })); }
      if (e.type === 'run.ended') {
        const q = this.queue.forTask(e.taskId), runId = (e.payload as { runId: string }).runId;
        if (q?.state === 'active' && q.run_id === runId || this.waitingChildren(e.taskId) || this.parentOf(e.taskId)?.delivery_state === 'running') {
          this.draining.set(e.taskId, runId);
          d.runs.hold(e.taskId, true);
        }
      }
      if (e.type === 'turn.ended' || e.type === 'run.ended' || e.type.startsWith('directory.') || e.type === 'delegation.changed') this.schedule();
      if (e.type === 'turn.started') {
        const t = d.store.turn((e.payload as { turnId: string }).turnId);
        if (t?.source_kind === 'notification') {
          for (const row of this.rows(e.taskId).filter(r => r.delivery_state === 'queued_for_parent')) if (t.client_input_id === `result-${this.attempt(row).attempt_id}`) this.update(row, 'delivered');
          void this.resumeWaitingGoal(e.taskId);
        }
      }
      if (e.type === 'run.preparing') { const q = this.queue.forTask(e.taskId), id = (e.payload as { runId: string }).runId; if (q?.state === 'active') this.queue.bind(q.queue_id, id); }
    }));
    // Unknown active rows after a crash remain occupied until their exact process/business proof is available.
    for (const q of d.store.sqlite.prepare("SELECT * FROM agent_directory_queue WHERE state='active'").all() as { task_id: string; run_id: string | null }[]) if (q.run_id) {
      this.draining.set(q.task_id, q.run_id);
      d.runs.hold(q.task_id, true);
    }
    // Builds before this correction could leave independent tasks parked in the directory FIFO.
    for (const q of d.store.sqlite.prepare("SELECT task_id FROM agent_directory_queue WHERE state='queued'").all() as { task_id: string }[]) {
      if (!this.usesWriteQueue(q.task_id)) this.queue.cancel(q.task_id);
    }
    this.timer = setInterval(() => this.schedule(), 1000); this.timer.unref();
  }
  async close() { this.closed = true; this.prepareAbort.forEach(a=>a.abort()); clearInterval(this.timer); this.disposeListeners.forEach(f => f()); await Promise.allSettled([...this.pendingWork]); }
  private track(work:Promise<void>) {this.pendingWork.add(work);void work.finally(()=>this.pendingWork.delete(work)).catch(()=>{});return work;}
  private rows(parentTaskId?: string) { return this.d.store.sqlite.prepare(`SELECT * FROM agent_delegations${parentTaskId ? ' WHERE parent_task_id=?' : ''} ORDER BY rowid`).all(...(parentTaskId ? [parentTaskId] : [])) as DelegationRow[]; }
  private parentOf(childTaskId: string) { return this.d.store.sqlite.prepare('SELECT * FROM agent_delegations WHERE child_task_id=?').get(childTaskId) as DelegationRow | undefined; }
  private serialWriter(row: Pick<DelegationRow, 'access' | 'target_json'>) {
    return row.access === 'write' && (JSON.parse(row.target_json) as Target).strategy === 'serial';
  }
  private usesWriteQueue(taskId: string) {
    const child = this.parentOf(taskId);
    if (child) return this.serialWriter(child);
    return this.rows(taskId).some(row => this.serialWriter(row) && ['queued', 'running', 'queued_for_parent'].includes(row.delivery_state));
  }
  /** A parent can first delegate mid-turn, before it holds any slot. Respect its live boundary as well as FIFO rows. */
  private parentStillWriting(taskId: string, identity: string) {
    return this.rows().some(row => {
      if (row.parent_task_id === taskId || row.delivery_state !== 'queued' || !this.serialWriter(row)) return false;
      const target = JSON.parse(row.target_json) as Target;
      return overlappingIdentity(target.directoryIdentity, identity) && this.queue.forTask(row.parent_task_id)?.state !== 'active'
        && (this.draining.has(row.parent_task_id) || !!this.d.runs.runForTask(row.parent_task_id) || !!this.d.runs.closingForTask(row.parent_task_id));
    });
  }
  private admitWrite(taskId: string) {
    const existing = this.queue.forTask(taskId);
    if(this.managedWork?.isManagedTask(taskId))return this.managedWork.hasCurrentClaim(taskId)&&(!this.usesWriteQueue(taskId)||existing?.state==='active');
    const task = this.selection(taskId).task;
    const root = directoryIdentity(task.cwd, this.d.roots(taskId));
    if(this.managedWork?.isWorkOwnedTask(taskId)||this.managedWork?.conflictsWithIdentity(taskId,root.identity))return false;
    if (!this.usesWriteQueue(taskId) && existing?.state !== 'active') {
      if (existing) this.queue.cancel(taskId);
      return true;
    }
    const q = this.queue.enter(taskId, root.identity);
    if (q.state === 'active') return true;
    return !this.parentStillWriting(taskId, q.directory_identity) && this.queue.acquire(q.queue_id);
  }
  private attempt(d: DelegationRow) { return this.d.store.sqlite.prepare('SELECT * FROM agent_delegation_attempts WHERE delegation_id=? ORDER BY ordinal DESC LIMIT 1').get(d.delegation_id) as Attempt; }
  private selection(taskId: string) { const t = this.d.store.task(taskId); if (!t || t.archived_at) throw new DriverError('REJECTED', '任务不存在或已归档'); return { task: t, selection: JSON.parse(t.selection_json) as AgentSelection }; }
  private stopped(taskId: string) { const e = this.d.store.sqlite.prepare("SELECT event_type FROM agent_events WHERE task_id=? AND event_type IN ('task.user_stopped','task.user_continued') ORDER BY seq DESC LIMIT 1").get(taskId) as { event_type: string } | undefined; return e?.event_type === 'task.user_stopped'; }
  userContinued(taskId: string) { this.d.store.tx(emit => emit(taskId, 'task.user_continued', {})); this.schedule(); }
  readOnly(taskId: string) { return this.parentOf(taskId)?.access === 'read'; }
  blocked(taskId: string) { return this.draining.has(taskId) || this.preparing.has(taskId); }
  private competitor(taskId: string) { return this.queue.hasQueuedCompetitor(taskId); }
  waitingChildren(taskId: string) { return this.rows(taskId).some(r => ['queued', 'running', 'queued_for_parent'].includes(r.delivery_state)); }
  private assertPendingNotice(notice:NonNullable<ReturnType<AgentStore['inputForTurn']>>){
    const {store}=this.d;
    if(notice.run_id!==null || notice.native_turn_id!==null || notice.started_at!==null || notice.ended_at!==null ||
      !store.sqlite.prepare(`SELECT 1 FROM agent_events WHERE task_id=? AND event_type='turn.accepted'
        AND json_extract(payload,'$.turnId')=? AND json_extract(payload,'$.clientInputId')=?
        AND json_extract(payload,'$.sourceKind')='notification'`).get(notice.task_id,notice.turn_id,notice.client_input_id) ||
      store.sqlite.prepare(`SELECT 1 FROM agent_events WHERE task_id=? AND event_type IN ('turn.dispatching','turn.started','turn.ended')
        AND json_extract(payload,'$.turnId')=?`).get(notice.task_id,notice.turn_id))throw Error('原通知可能已发出');
  }
  /** Main-only, inside the Work finalization transaction. The parent already
   * acknowledged this exact result in its original, completed delivery turn. */
  acknowledgeManagedResult(input: {
    parentId:string; childId:string; delegationId:string; attemptId:string; childTurnId:string; revision:number; noticeId:string;
  }) {
    const {store}=this.d;
    const row=this.parentOf(input.childId);
    if(!store.sqlite.inTransaction || !row || row.parent_task_id!==input.parentId || row.delegation_id!==input.delegationId ||
      row.delivery_state!=='queued_for_parent' || row.result_revision!==input.revision || JSON.parse(row.target_json).managed!==true)
      throw Error('当前工作委派与原回执不符');
    const attempt=this.attempt(row),notice=store.inputForTurn(input.noticeId);
    if(!attempt.notified_at || attempt.attempt_id!==input.attemptId || attempt.child_turn_id!==input.childTurnId ||
      !notice || notice.task_id!==row.parent_task_id || notice.source_kind!=='notification' ||
      notice.client_input_id!=='result-'+attempt.attempt_id)throw Error('原子任务通知与实际结果不一致');
    const prior=notice.status;
    if(prior==='accepted'){
      this.assertPendingNotice(notice);
      store.endTurn(notice.turn_id,'canceled','BOT_RESULT_ALREADY_DELIVERED');
    }else if(!['failed','canceled','interrupted','completed'].includes(prior) || !notice.ended_at){
      throw Error('原结果通知尚未安全终结');
    }
    this.update(row,'delivered');
    return prior;
  }
  private gitState(target: Target, attempt: Attempt): 'not_applicable'|'no_changes'|'saved'|'verified'|'check_unconfirmed' {
    if (target.strategy !== 'git' || !attempt.notified_at || !attempt.commit_range) return 'not_applicable';
    const range = JSON.parse(attempt.commit_range);
    if (!range.commits?.length) return 'no_changes';
    return attempt.merge_check_json ? (JSON.parse(attempt.merge_check_json).pass ? 'verified' : 'check_unconfirmed') : 'saved';
  }
  hasUnfinishedChildren(taskId: string) { return this.waitingChildren(taskId) || this.rows(taskId).some(r => this.blocked(r.child_task_id)); }
  /** Pending delivery is not live work: only relax this guard for a durably completed, fully drained result. */
  portableResetBlockers(taskId: string) {
    const reasons = new Set<string>();
    if (this.blocked(taskId) || this.businessBusy(taskId)) reasons.add('主任务仍在收口或处理业务');
    for (const row of this.rows(taskId)) {
      const child = row.child_task_id;
      if (['queued','running'].includes(row.delivery_state)) reasons.add('子任务仍在调度或执行');
      const a = this.attempt(row);
      if (this.blocked(child) || this.finishing.has(child) || this.resultFinishing.has(a.attempt_id)
        || this.businessBusy(child) || this.d.runs.runForTask(child) || this.d.runs.closingForTask(child)
        || this.queue.forTask(child) || this.d.store.pendingRequests(child).length || this.d.store.queuedTurns(child).length
        || this.d.store.sqlite.prepare("SELECT 1 FROM capability_runs WHERE task_id=? AND state IN ('preparing','active','stopping','orphaned') LIMIT 1").get(child))
        reasons.add('子任务进程、请求或目录资格尚未收口');
      if (row.delivery_state !== 'queued_for_parent') continue;
      const target = JSON.parse(row.target_json) as Target;
      const turn = a.child_turn_id && this.d.store.turn(a.child_turn_id);
      const following = JSON.parse(a.input_ref) as {followUps?:string[]};
      const uncertain = !turn || turn.status !== 'completed' || (following.followUps??[]).some(id=>this.d.store.turn(id)?.status!=='completed');
      let confirmed = false;
      if (target.resultItemId) try {
        const item = this.d.store.itemById(taskId,target.resultItemId);
        const body = item?.type==='notification' && this.d.store.readItemBody(taskId,target.resultItemId);
        const result = body && JSON.parse(body.text);
        confirmed = result?.sourceKind==='child_result' && result.attemptId===a.attempt_id
          && result.delegationId===row.delegation_id && result.childTaskId===child && result.status==='completed';
      } catch { /* Missing or damaged results must not weaken the guard. */ }
      if (uncertain || !a.notified_at || !confirmed)
        reasons.add('子任务完成结果或退出尚未确认');
    }
    return [...reasons];
  }
  async userStopped(taskId: string, subtree: boolean) {
    this.d.store.tx(emit => emit(taskId, 'task.user_stopped', { subtree }));
    const goal = this.d.store.goal(taskId); if (goal?.status === 'paused' && goal.pausedReason === 'waiting_children') this.d.store.upsertGoal({ taskId, bindingId: goal.bindingId, objective: goal.objective, status: 'paused', pausedReason: 'user' });
    this.queue.cancel(taskId); this.prepareAbort.get(taskId)?.abort();
    const run = this.d.runs.runForTask(taskId); if (run) this.draining.set(taskId, run.runId);
    const parent = this.parentOf(taskId);
    // cancel()/subtree stop may have persisted 'canceled' before invoking stop.
    // Still retire its accepted inputs; otherwise a future continuation can
    // accidentally dispatch the old canceled input first.
    if (parent && ['queued', 'running', 'canceled'].includes(parent.delivery_state)) {
      if (parent.delivery_state !== 'canceled') this.update(parent, 'canceled');
      for (const t of this.d.store.queuedTurns(taskId)) this.d.tasks.cancelQueued(taskId, t.turn_id);
      if (!run && !this.d.runs.closingForTask(taskId) && !this.preparing.has(taskId)) await this.finishChild({ ...parent, delivery_state: 'canceled' });
    }
    if (subtree) for (const child of this.rows(taskId)) if (['queued', 'running'].includes(child.delivery_state)) { this.update(child, 'canceled'); await this.d.tasks.stop(child.child_task_id, true); }
    this.schedule();
  }
  private update(row: DelegationRow, state: DelegationRow['delivery_state'], target?: Target) { this.d.store.tx(emit => { this.d.store.sqlite.prepare('UPDATE agent_delegations SET delivery_state=?,target_json=COALESCE(?,target_json),updated_at=? WHERE delegation_id=?').run(state, target ? JSON.stringify(target) : null, at(), row.delegation_id); emit(row.parent_task_id, 'delegation.changed', { delegationId: row.delegation_id, childTaskId: row.child_task_id, state }); emit(row.child_task_id, 'delegation.changed', { state }); }); }
  setMode(taskId: string, enabled: boolean) {
    if (typeof enabled !== 'boolean' || this.parentOf(taskId)) throw new DriverError('REJECTED', '子任务不能再开启宿主委派');
    this.selection(taskId);
    this.d.store.tx(emit => { this.d.store.sqlite.prepare('UPDATE agent_tasks SET mode=?,updated_at=? WHERE task_id=?').run(enabled || this.hasUnfinishedChildren(taskId) ? 'multi' : 'single', at(), taskId); emit(taskId, enabled ? 'delegation.enabled' : 'delegation.disabled', { enabled }); });
    return this.view(taskId);
  }
  private enabled(taskId: string) {
    const row = this.d.store.sqlite.prepare("SELECT event_type FROM agent_events WHERE task_id=? AND event_type IN ('delegation.enabled','delegation.disabled') ORDER BY seq DESC LIMIT 1").get(taskId) as { event_type: string } | undefined;
    return row?.event_type === 'delegation.enabled';
  }
  private caller(runId: string) {
    const run = this.d.runs.active(runId), record = this.d.store.run(runId);
    if (!run || !record || !record.pid || !record.process_started_at || record.state !== 'active') throw new DriverError('REJECTED', '调用来源不是当前已登记运行');
    if (this.blocked(run.taskId) || this.stopped(run.taskId)) throw new DriverError('STATE', '调用来源已停止或正在交出写入资格');
    return run;
  }
  private requireCurrentProfile(profileId: string, revision: string | undefined, model?: string, managed?: { effort?: string }) {
    if (!revision) throw new DriverError('REJECTED', '请先调用 wy_targets 查询目标，并在委派时提供对应的 profileRevision');
    let profile: DelegationProfile | undefined;
    try { profile = this.d.profile(profileId); } catch { /* A removed configuration is also stale. */ }
    if (!profile?.available || profile.revision !== revision ||
        model && !profile.models.includes(model) && !(managed && this.d.managedModelOffered?.(profileId, model, managed.effort))) {
      throw new DriverError('REJECTED', '委派目标配置或模型已经变化，请重新查询和委派；已接受的收据仍保留');
    }
    return profile;
  }

  async delegate(runId: string,raw:DelegateInput){
    if(this.managedWork?.isManagedTask(this.caller(runId).taskId))throw new DriverError('REJECTED','受管工作只能使用宿主封存计划派发');
    return this.delegateCore(runId,raw);
  }
  managedTarget(profileId:string,model:string,effort?:string){
    const profile=this.d.profile(profileId);
    return this.requireCurrentProfile(profileId,profile.revision,model,{effort});
  }
  /** Host-internal call. The model cannot provide options or the original
   * acceptance callback. Bind the actual child before any scheduler wakes. */
  async delegateManaged(runId:string,raw:DelegateInput,options:ManagedDelegationOptions){
    if(!this.managedWork?.isManagedTask(this.caller(runId).taskId))throw new DriverError('REJECTED','不是受管派发来源');
    options.assertAuthorized();
    return this.delegateCore(runId,raw,options);
  }
  /** Host-only continuation of the original M14 child, never a second child.
   * The managed coordinator proves business authorization; this service still
   * rechecks its own original task, selection, receipt and drain boundaries. */
  reattemptManaged(runId:string,raw:DelegateInput,options:ManagedReattemptOptions){
    const run=this.caller(runId),value=delegateSchema.parse(raw);
    if(!this.managedWork?.isManagedTask(run.taskId)||!this.managedWork.isManagedTask(options.childTaskId))
      throw new DriverError('REJECTED','原受管返工成员或来源不可核');
    const row=this.owned(run.taskId,options.childTaskId),target=JSON.parse(row.target_json) as Target;
    if(row.delegation_id!==options.delegationId||!target.managed)throw new DriverError('REJECTED','原受管委派身份不符');
    const expectedInput=()=>({text:value.instructions,requestKey:value.requestKey,sourceKind:'delegation',sourceTaskId:run.taskId,parentRunId:runId,parentTurnId:run.turnId});
    const original=()=>this.d.store.sqlite.prepare("SELECT * FROM agent_delegation_attempts WHERE delegation_id=? AND json_extract(input_ref,'$.requestKey')=?").get(row.delegation_id,value.requestKey) as Attempt|undefined;
    const replay=()=>{
      const found=original();if(!found)return null;
      const old=this.d.store.sqlite.prepare('SELECT ordinal FROM agent_delegation_attempts WHERE delegation_id=? AND attempt_id=?').get(row.delegation_id,options.previousAttemptId) as {ordinal:number}|undefined;
      if(!old||found.kind!=='rework'||found.ordinal!==old.ordinal+1||JSON.stringify(JSON.parse(found.input_ref))!==JSON.stringify(expectedInput()))
        throw new DriverError('REJECTED','原返工申请已用于其他来源、合同或尝试');
      return {...this.receipt(this.parentOf(row.child_task_id)!),attemptId:found.attempt_id,duplicate:true};
    };
    const prior=replay();if(prior)return prior;
    const settled=()=>{
      const fresh=this.owned(run.taskId,options.childTaskId),old=this.attempt(fresh),selection=this.selection(fresh.child_task_id).selection;
      const turn=old.child_turn_id?this.d.store.turn(old.child_turn_id):null,queue=this.queue.forTask(fresh.child_task_id);
      const currentProfile=this.requireCurrentProfile(value.profileId,value.profileRevision,value.model,options);
      if(fresh.delegation_id!==options.delegationId||fresh.delivery_state==='queued'||fresh.delivery_state==='running'||old.attempt_id!==options.previousAttemptId||!old.notified_at||
        !turn||turn.task_id!==fresh.child_task_id||!['completed','failed','canceled','interrupted'].includes(turn.status)||
        this.d.runs.runForTask(fresh.child_task_id)||this.d.runs.closingForTask(fresh.child_task_id)||this.d.tasks.isDispatching(fresh.child_task_id)||
        this.d.tasks.isSettlingTurn(fresh.child_task_id,turn.turn_id)||this.preparing.has(fresh.child_task_id)||this.draining.has(fresh.child_task_id)||
        this.businessBusy(fresh.child_task_id)||this.d.store.pendingRequests(fresh.child_task_id).length||this.d.store.queuedTurns(fresh.child_task_id).length||
        queue?.state==='active'||this.hasUnfinishedChildren(fresh.child_task_id))
        throw new DriverError('STATE','原子任务/实际 owner/资源尚未安全结束，不另建替身');
      if(target.actualAccess==='read'&&!currentProfile.trustedRead&&(!options.privateWorkspace||options.hostOnlyRead!==true))throw new DriverError('REJECTED','原只读成员真实宿主权限不可核');
      if(currentProfile.profileId!==target.profile.profileId||currentProfile.revision!==target.profile.revision||
        selection.profileId!==target.profile.profileId||selection.driverId!==target.profile.driverId||selection.model!==target.model||(selection.effort??null)!==(target.effort??null)||selection.tier!==target.tier||
        value.model!==target.model||(options.effort??null)!==(target.effort??null)||(value.access??'write')!==target.actualAccess||
        (value.workspaceMode??'shared')!==(target.strategy==='git'?'worktree':'shared')||
        (target.strategy==='private')!==!!options.privateWorkspace)
        throw new DriverError('REJECTED','原实际成员/档位或访问合同已变化，不允许以新会话代替');
      if(options.privateWorkspace){
        assertPrivateWorkspace(options.privateWorkspace);
        if(!target.privateWorkspace||JSON.stringify(target.privateWorkspace)!==JSON.stringify(options.privateWorkspace)||this.selection(fresh.child_task_id).task.cwd!==options.privateWorkspace.path)
          throw new DriverError('REJECTED','返工必须保留原实际私有成员目录');
      }
      return {fresh,old,turn};
    };
    options.assertAuthorized();settled();
    const result=this.d.store.tx(()=>{
      const same=replay();if(same)return same;
      options.assertAuthorized();
      const {fresh,old,turn}=settled(),id=randomUUID();
      // The next attempt becomes the only current result for this relation.
      // Retire its predecessor's unsent wake-up atomically with the binding.
      // A parent may already be processing that very notice. Keep its history.
      const {store}=this.d;
      const prior=store.turnByClientInput(fresh.parent_task_id,'result-'+old.attempt_id);
      const notice=prior&&store.inputForTurn(prior.turn_id);
      if(!notice||notice.source_kind!=='notification'||notice.status==='unknown')
        throw Error('原返工通知不可核');
      if(notice.status==='accepted'){
        this.assertPendingNotice(notice);
        options.assertNoticeUnissued(notice.turn_id);
        store.endTurn(notice.turn_id,'canceled','BOT_RESULT_SUPERSEDED_BY_REWORK');
      }
      this.d.store.sqlite.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,created_at) VALUES(?,?,?,'rework',?,?)")
        .run(id,fresh.delegation_id,old.ordinal+1,JSON.stringify(expectedInput()),at());
      const accepted=this.d.store.acceptTurn({taskId:fresh.child_task_id,clientInputId:'delegate-'+id,text:this.childInput(value.instructions,target,'rework'),sourceKind:'delegation'});
      this.d.store.inheritScheduledOrigin(accepted.turn,turn.turn_id);
      this.d.store.sqlite.prepare('UPDATE agent_delegation_attempts SET child_turn_id=? WHERE attempt_id=?').run(accepted.turn.turn_id,id);
      this.update(fresh,'queued',{...target,resultItemId:undefined});
      // Bind the new attempt to the existing actual child in the same outer
      // transaction. The member admission/scheduler may run only AFTER commit.
      options.acceptOriginal();
      return {...this.receipt(this.parentOf(fresh.child_task_id)!),attemptId:id,duplicate:false};
    });
    this.schedule();return result;
  }
  /** Host-only restart. Never reissue the interrupted input or construct
   * a live parent Run from its historical assignment. */
  resumeInterruptedWriter(input:{delegationId:string;previousAttemptId:string;previousTurnId:string;childTaskId:string;
    sourceTaskId:string;parentRunId:string;parentTurnId:string;workspaceId:string;requestKey:string;decisionId:string;
    assertNoticeUnissued:(id:string)=>void;bind:(turnId:string)=>void}){
    const {store,runs,tasks,git}=this.d,id=input.childTaskId;
    if(this.closed||!this.managedWork?.isManagedTask(id)||!this.managedWork.isManagedTask(input.sourceTaskId))
      throw Error('原受管作者不可核');
    store.tx(()=>{
      const row=this.owned(input.sourceTaskId,id),old=this.attempt(row),target=JSON.parse(row.target_json) as Target;
      const original=store.inputForTurn(input.previousTurnId),workspace=git.workspace(id),{task,selection}=this.selection(id);
      if(row.delegation_id!==input.delegationId||row.delivery_state!=='failed'||row.access!=='write'||!target.managed||
         target.strategy!=='git'||target.actualAccess!=='write'||old.attempt_id!==input.previousAttemptId||!old.notified_at||
         old.child_turn_id!==input.previousTurnId||original?.task_id!==id||original.status!=='unknown'||original.error_code!=='HOST_RESTARTED'||
         original.source_kind!=='delegation'||original.client_input_id!=='delegate-'+old.attempt_id||
         !workspace||workspace.workspace_id!==input.workspaceId||workspace.state!=='ready'||workspace.task_id!==input.sourceTaskId||
         git.worktreeCwd(workspace,target.parentCwd)!==task.cwd||task.parent_task_id!==input.sourceTaskId||
         runs.runForTask(id)||runs.closingForTask(id)||tasks.isDispatching(id)||tasks.isSettlingTurn(id,original.turn_id)||
         this.stopped(id)||this.blocked(id)||this.businessBusy(id)||store.pendingRequests(id).length||store.queuedTurns(id).length||
         this.queue.forTask(id)?.state==='active'||this.hasUnfinishedChildren(id)||store.scheduledStopRequested(original.turn_id))
        throw Error('原作者、工作副本或中断回合尚未核实');
      const profile=this.requireCurrentProfile(target.profile.profileId,target.profile.revision,target.model,target);
      if(profile.driverId!==target.profile.driverId||selection.profileId!==profile.profileId||selection.driverId!==profile.driverId||
         selection.model!==target.model||(selection.effort??null)!==(target.effort??null)||selection.tier!==target.tier)
        throw Error('原作者模型配置已变化');
      const prior=store.turnByClientInput(row.parent_task_id,'result-'+old.attempt_id);
      const notice=prior&&store.inputForTurn(prior.turn_id);
      if(notice?.source_kind!=='notification'||notice.status!=='accepted')throw Error('原中断通知不再待发');
      this.assertPendingNotice(notice);
      input.assertNoticeUnissued(notice.turn_id);
      store.endTurn(notice.turn_id,'canceled','BOT_RESULT_SUPERSEDED_BY_REWORK');
      const attemptId=randomUUID(),text=this.childInput('读取当前宿主交接',target,'rework');
      const ref={text,requestKey:input.requestKey,sourceKind:'system',sourceTaskId:row.parent_task_id,
        parentRunId:input.parentRunId,parentTurnId:input.parentTurnId,writerDecisionId:input.decisionId};
      const accepted=store.acceptTurn({taskId:id,clientInputId:'delegate-'+attemptId,text,sourceKind:'system'});
      if(accepted.duplicate)throw Error('中断续接输入键冲突');
      store.inheritScheduledOrigin(accepted.turn,original.turn_id);
      store.sqlite.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,child_turn_id,created_at) VALUES(?,?,?,'rework',?,?,?)")
        .run(attemptId,row.delegation_id,old.ordinal+1,JSON.stringify(ref),accepted.turn.turn_id,at());
      this.update(row,'queued',{...target,resultItemId:undefined});
      input.bind(accepted.turn.turn_id);
    });
    this.schedule();
  }
  /** Internal, private review of an already completed managed assignment.
   * The parent link records provenance. No historical Run is made active
   * and no bridge call can supply a review origin or its approval callback. */
  delegateHostReview(authorAttemptId:string,raw:DelegateInput,options:ManagedDelegationOptions){
    if(!options.privateWorkspace||options.gitBase||raw.workspaceMode!=='shared'||!['read','write'].includes(raw.access??''))
      throw new DriverError('REJECTED','独立审核只允许已核私有任务目录');
    const origin=()=>{
      const parent=z.object({taskId:z.string(),runId:z.string(),turnId:z.string()}).parse(this.d.store.sqlite.prepare(`
        SELECT d.parent_task_id AS taskId,p.run_id AS runId,p.turn_id AS turnId
        FROM agent_delegation_attempts a JOIN agent_delegations d ON d.delegation_id=a.delegation_id
        JOIN agent_turns t ON t.task_id=d.child_task_id AND t.turn_id=a.child_turn_id
        JOIN agent_turns p ON p.task_id=d.parent_task_id AND p.turn_id=json_extract(a.input_ref,'$.parentTurnId')
        WHERE a.attempt_id=? AND a.notified_at IS NOT NULL AND t.status='completed'
          AND json_extract(d.target_json,'$.managed')=1 AND p.status IN ('started','completed')
          AND p.run_id=json_extract(a.input_ref,'$.parentRunId') AND p.native_turn_id IS NOT NULL
      `).get(authorAttemptId));
      if(!this.managedWork?.isManagedTask(parent.taskId)||this.parentOf(parent.taskId)||this.stopped(parent.taskId)||this.blocked(parent.taskId))
        throw new DriverError('STATE','原正式负责人不可用');
      return parent;
    };
    options.assertAuthorized();
    return this.delegateCore(origin().runId,raw,options,origin);
  }
  private async delegateCore(runId:string,raw:DelegateInput,managed?:ManagedDelegationOptions,
    review?:()=>{taskId:string;runId:string;turnId:string}){
    const run = review?review():this.caller(runId), parent = this.selection(run.taskId), value = delegateSchema.parse(raw);
    const parentTurnId = run.turnId;
    const findReceipt = () => this.d.store.sqlite.prepare('SELECT * FROM agent_delegations WHERE parent_task_id=? AND request_key=?').get(run.taskId, value.requestKey) as DelegationRow | undefined;
    const known = findReceipt();
    if (known) return this.receipt(known);
    if (!managed&&(this.parentOf(run.taskId) || !this.enabled(run.taskId))) throw new DriverError('REJECTED', '当前任务未开启新委派，或已经是子任务');
    const profile = this.requireCurrentProfile(value.profileId, value.profileRevision, value.model, managed);
    const privateWorkspace=managed?.privateWorkspace,gitBase=managed?.gitBase,gitSource=gitBase?.source,gitIntegration=gitBase?.integration;
    if(privateWorkspace)assertPrivateWorkspace(privateWorkspace);
    if(gitSource){
      if(privateWorkspace||value.workspaceMode!=='worktree'||value.access!=='write'||gitSource.path!==managed?.gitBase?.repoRoot)
        throw new DriverError('REJECTED','原 Git 源目录仅可用于获准的独立写入工作副本');
      assertManagedGitSource(this.d.store.sqlite,parent.task.project_id,gitSource);
    }
    const effectiveCwd=privateWorkspace?.path??gitSource?.path??parent.task.cwd;
    const root = directoryIdentity(effectiveCwd,privateWorkspace||gitSource?[effectiveCwd]:this.d.roots(run.taskId));
    const readOnly = value.access === 'read' && (profile.trustedRead === true||!!privateWorkspace&&managed?.hostOnlyRead===true);
    if(managed&&value.access==='read'&&!readOnly)throw new DriverError('REJECTED','受管只读角色没有实际只读资格，禁止降级');
    if(privateWorkspace&&value.workspaceMode==='worktree')throw new DriverError('REJECTED','私有资料副本不是 Git 工作树');
    const worktree = value.workspaceMode === 'worktree' && !readOnly;
    const repo = worktree ? await this.d.git.detect(effectiveCwd) : null;
    if (worktree && !repo) throw new DriverError('REJECTED', '独立工作副本只适用于有 HEAD 的 Git 项目；请改用共用目录');
    const projectSnapshot=repo?await this.d.git.sourceSnapshot(repo,!!gitSource):{};
    if(gitBase){
      if(!repo||repo.root!==gitBase.repoRoot||!('baseCommit' in projectSnapshot)||!gitIntegration&&projectSnapshot.baseCommit!==gitBase.commitSha)
        throw new DriverError('REJECTED','实际当前 Git 源与原核集成基线不符，未受理下游工作副本');
      if(gitIntegration)assertManagedGitBase(this.d.store.sqlite,parent.task.project_id,gitBase);
    }
    const source=gitBase&&gitIntegration?{...projectSnapshot,baseCommit:gitBase.commitSha}:projectSnapshot;
    if(review){
      const current=review();
      if(current.taskId!==run.taskId||current.runId!==runId||current.turnId!==parentTurnId)
        throw new DriverError('REJECTED','原独审来源已变化');
    }else this.caller(runId);
    const accepted = findReceipt();
    if (accepted) return this.receipt(accepted);
    this.requireCurrentProfile(profile.profileId, profile.revision, value.model, managed);
    if (!managed&&!this.enabled(run.taskId)) throw new DriverError('REJECTED', '当前任务未开启新委派');
    managed?.assertAuthorized();
    const parentTier = this.selection(run.taskId).selection.tier as Tier;
    const tier = this.d.runs.resolveTier(profile.driverId, parentTier);
    if (!tier.ok) throw new DriverError('REJECTED', '目标没有可继承的档位');
    if(managed&&tier.downgraded)throw new DriverError('REJECTED','受管成员不允许降级实际权限档位');
    const tierNotice = tier.downgraded ? tier.reason : undefined;
    const target: Target = { profile, model: value.model, ...(managed?{effort:managed.effort,managed:true}:{}), tier: tier.tier, parentTier, tierNotice, requestedAccess: value.access ?? 'write', actualAccess: readOnly ? 'read' : 'write', strategy: privateWorkspace?'private':worktree?'git':'serial',...(privateWorkspace?{privateWorkspace}:{}),...(gitSource?{gitSource}:{}),...(gitIntegration?{gitIntegration}:{}),parentBranch: repo?.branch, repoRoot: repo?.root, ...source, parentCwd: gitSource?.path??parent.task.cwd, title: value.title, directoryIdentity: root.identity };
    const result = this.d.store.tx(emit => {
      const duplicate = findReceipt();
      if (duplicate) return duplicate;
      managed?.assertAuthorized();
      if(privateWorkspace)assertPrivateWorkspace(privateWorkspace);
      if(gitBase&&gitIntegration)assertManagedGitBase(this.d.store.sqlite,parent.task.project_id,gitBase);
      else if(gitSource)assertManagedGitSource(this.d.store.sqlite,parent.task.project_id,gitSource);
      const childTaskId = this.d.store.createTask({ projectId: parent.task.project_id, dirId: null, cwd: effectiveCwd, title: value.title, parentTaskId: run.taskId, selection: { driverId: profile.driverId, profileId: profile.profileId, model: value.model, ...(managed?.effort?{effort:managed.effort}:{}), tier: tier.tier, carryExtensions: managed?false:parent.selection.extensionPreferences?.[profile.profileId] ?? true } });
      const id = randomUUID(), attempt = randomUUID();
      this.d.store.sqlite.prepare("INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,parent_run_id,target_json,access,request_key,delivery_state,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'queued',?,?)").run(id, run.taskId, childTaskId, runId, JSON.stringify(target), target.actualAccess, value.requestKey, at(), at());
      this.d.store.sqlite.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,created_at) VALUES(?,?,1,'initial',?,?)").run(attempt, id, JSON.stringify({ text: value.instructions, sourceKind: 'delegation', parentRunId: runId, parentTurnId, ...(review?{initiator:'host-review'}:{}) }), at());
      const accepted = this.d.store.acceptTurn({ taskId: childTaskId, clientInputId: `delegate-${attempt}`, text: this.childInput(value.instructions, target), sourceKind: 'delegation' });
      this.d.store.inheritScheduledOrigin(accepted.turn,parentTurnId);
      this.d.store.sqlite.prepare('UPDATE agent_delegation_attempts SET child_turn_id=? WHERE attempt_id=?').run(accepted.turn.turn_id, attempt);
      if (tierNotice) this.d.store.addHostItem(childTaskId, null, 'system_notice', { code: 'delegatedTierFallback', detail: tierNotice });
      if (!managed&&target.strategy === 'serial' && target.actualAccess === 'write') this.queue.enter(childTaskId, root.identity);
      managed?.acceptOriginal();
      this.d.store.addHostItem(run.taskId, parentTurnId ?? null, 'thread_created', {
        delegationId: id, childTaskId, bindingId: null, title: value.title,
        target: { profileId: profile.profileId, driverId: profile.driverId, name: profile.name }, model: value.model ?? null,
        status: 'queued', access: target.actualAccess, workspaceMode: modeOf(target),
        ...(value.access === 'read' && !readOnly ? { notice: '当前扩展与业务入口未能证明全链路只读，按写入型管理' } : {}),
      });
      emit(run.taskId, 'delegation.changed', { delegationId: id, childTaskId, state: 'queued' });
      return this.d.store.sqlite.prepare('SELECT * FROM agent_delegations WHERE delegation_id=?').get(id) as DelegationRow;
    });
    this.schedule(); return this.receipt(result);
  }
  private receipt(row: DelegationRow) {
    const target = JSON.parse(row.target_json) as Target;
    const workspaceMode = modeOf(target);
    const message = workspaceMode === 'worktree'
      ? `工作副本基于 ${target.baseCommit ?? '已登记提交'}；主目录有 ${target.uncommittedFiles ?? 0} 个未提交文件，没有带进子任务。要带改动请先提交再派出。`
      : workspaceMode==='private'?'独立成员私有工作资料目录；实际访问仍受原宿主资格限制。':target.actualAccess === 'read' ? '子任务在共用目录只读并行。' : '当前回合结束并交出写入资格后，子任务在共用目录运行；宿主不提交。';
    const promoted = readRequestManagedAsWrite(target) && this.attempt(row).kind === 'initial' ? ' 该目标未经宿主证明全程只读，只读请求已按写入型排队，子任务会被要求不修改文件。' : '';
    return { delegationId: row.delegation_id, childTaskId: row.child_task_id, state: row.delivery_state, resultRevision: row.result_revision, asynchronous: true, workspaceMode, baseCommit: target.baseCommit, uncommittedFiles: target.uncommittedFiles, ...(target.tierNotice ? { tierNotice: target.tierNotice } : {}), message: `已持久接受；不要在 shell 循环等待。 ${message}${promoted}` };
  }
  private owned(parentTaskId: string, childTaskId: string) { const r = this.parentOf(childTaskId); if (!r || r.parent_task_id !== parentTaskId) throw new DriverError('REJECTED', '只能操作本任务派出的子任务'); return r; }
  async send(runId: string, childTaskId: string, requestKey: string, text: string) {
    const run = this.caller(runId), row = this.owned(run.taskId, childTaskId); key.parse(requestKey);
    if(this.managedWork?.isManagedTask(run.taskId)||this.managedWork?.isManagedTask(childTaskId))throw new DriverError('REJECTED','受管返工须查询原受理并经封存合同');
    if (!text.trim() || Buffer.byteLength(text) > 128 * 1024) throw new DriverError('REJECTED', '子任务消息无效');
    const duplicate = this.d.store.sqlite.prepare("SELECT * FROM agent_delegation_attempts WHERE delegation_id=? AND json_extract(input_ref,'$.requestKey')=?").get(row.delegation_id, requestKey) as Attempt | undefined; if (duplicate) return { ...this.receipt(row), attemptId: duplicate.attempt_id, duplicate: true };
    if (['queued', 'running'].includes(row.delivery_state)) {
      const attempt = this.attempt(row), input = JSON.parse(attempt.input_ref) as { text: string; followUps?: string[] };
      const receipt = this.d.store.tx(() => { const accepted = this.d.tasks.enqueueHost(childTaskId, `send-${sha256(requestKey).slice(0, 32)}-${row.delegation_id}`, text, 'delegation', !this.stopped(childTaskId),run.turnId);
        if (!accepted.duplicate) this.d.store.sqlite.prepare('UPDATE agent_delegation_attempts SET input_ref=? WHERE attempt_id=?').run(JSON.stringify({ ...input, followUps: [...(input.followUps ?? []), accepted.turn.turn_id] }), attempt.attempt_id); return accepted; });
      return { ...this.receipt(row), turnId: receipt.turn.turn_id, duplicate: receipt.duplicate, queued: true };
    }
    const target = JSON.parse(row.target_json) as Target;
    const old = this.attempt(row), id = randomUUID();
    this.d.store.tx(() => { this.d.store.sqlite.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,created_at) VALUES(?,?,?,'rework',?,?)").run(id, row.delegation_id, old.ordinal + 1, JSON.stringify({ text, requestKey, sourceKind: 'delegation', parentTurnId: run.turnId }), at()); this.update(row, 'queued', { ...target, resultItemId: undefined });
      const accepted = this.d.store.acceptTurn({ taskId: childTaskId, clientInputId: `delegate-${id}`, text: this.childInput(text, target, 'rework'), sourceKind: 'delegation' });
      this.d.store.inheritScheduledOrigin(accepted.turn,this.d.runs.runForTask(row.parent_task_id)?.turnId);
      this.d.store.sqlite.prepare('UPDATE agent_delegation_attempts SET child_turn_id=? WHERE attempt_id=?').run(accepted.turn.turn_id, id);
      // A continuation is a new write request, not an insertion at dispatch time.
      if (this.serialWriter(row)) this.queue.enter(childTaskId, target.directoryIdentity);
      this.userContinued(childTaskId);
    });
    this.schedule(); return { ...this.receipt({ ...row, delivery_state: 'queued' }), attemptId: id };
  }
  requestWrite(taskId: string) {
    if(this.managedWork?.isManagedTask(taskId))throw new DriverError('REJECTED','受管工作不得通过普通入口提升权限');
    const row = this.parentOf(taskId); if (!row || row.access !== 'read') throw new DriverError('REJECTED', '当前任务不是只读子任务');
    const target = JSON.parse(row.target_json) as Target;
    this.update(row, row.delivery_state, { ...target, requestedAccess: 'write' });
    return { state: 'queued_for_write', message: '本轮仍是只读。结束本轮并排空后才能进入写入队列，禁止继续尝试写入。' };
  }
  async cancel(parentTaskId: string, childTaskId: string) { this.selection(parentTaskId); this.selection(childTaskId); const row = this.owned(parentTaskId, childTaskId); this.update(row, 'canceled'); await this.d.tasks.stop(childTaskId, true); this.schedule(); return this.receipt({ ...row, delivery_state: 'canceled' }); }

  /** Creation rows are the stable timeline anchors, including pre-upgrade
   * history. A host result notification is a continuation of its exact
   * attempt, not a new human round (which may already have been queued). */
  private creationOrigins(taskId: string) {
    const creations = new Map<string, { itemId: string; turnId: string | null }>();
    const rows = this.d.store.sqlite.prepare(`SELECT item_id,turn_id,json_extract(payload_ref,'$.childTaskId') AS child
      FROM agent_items WHERE task_id=? AND type IN ('thread_created','subtask') AND json_valid(payload_ref)
      ORDER BY ordinal`).all(taskId) as { item_id: string; turn_id: string | null; child: string | null }[];
    for (const row of rows) if (row.child && !creations.has(row.child)) creations.set(row.child, { itemId: row.item_id, turnId: row.turn_id });
    const attempt = this.d.store.sqlite.prepare(`SELECT a.ordinal,a.input_ref,d.child_task_id FROM agent_delegation_attempts a
      JOIN agent_delegations d ON d.delegation_id=a.delegation_id WHERE a.attempt_id=? AND d.parent_task_id=?`);
    const memo = new Map<string, string>();
    const root = (turnId: string, visiting = new Set<string>()): string => {
      const known = memo.get(turnId);
      if (known) return known;
      if (visiting.has(turnId)) return turnId;
      visiting.add(turnId);
      const turn = this.d.store.inputForTurn(turnId);
      let origin = turnId;
      const receipt = turn?.task_id === taskId && turn.source_kind === 'notification'
        ? /^(?:result-|merge-verified-)(.+)$/.exec(turn.client_input_id)?.[1]
          ?? /^merge-check-(.+)-\d+$/.exec(turn.client_input_id)?.[1] : undefined;
      if (receipt) {
        const from = attempt.get(receipt, taskId) as { ordinal: number; input_ref: string; child_task_id: string } | undefined;
        if (from) {
          const input = JSON.parse(from.input_ref) as { parentTurnId?: string | null };
          // Initial attempts on older builds still have the creation item.
          // An older rework without a parent turn cannot safely be guessed.
          const source = input.parentTurnId ?? (from.ordinal === 1 ? creations.get(from.child_task_id)?.turnId : null);
          if (source && this.d.store.turn(source)?.task_id === taskId && !visiting.has(source)) origin = root(source, visiting);
        }
      }
      memo.set(turnId, origin);
      return origin;
    };
    return (childTaskId: string) => {
      const creation = creations.get(childTaskId);
      return { creationItemId: creation?.itemId ?? null, originTurnId: creation?.turnId ? root(creation.turnId) : null };
    };
  }

  view(taskId: string) {
    const task = this.d.store.task(taskId);
    if (!task) throw new DriverError('REJECTED', '任务不存在');
    const parent = this.parentOf(taskId), rows = this.rows(taskId);
    const workspace = (id: string) => { const w = this.d.git.workspace(id); return w ? { path: w.path, branch: w.branch, baseCommit: w.base_commit, state: w.state } : null; };
    const identities = new Set<string>();
    const queue = this.queue.forTask(taskId);
    if (queue?.kind === 'write') identities.add(queue.directory_identity);
    const counts = { running:0, waiting:0, queued:0, completed:0, pending:0 };
    const origin = rows.length ? this.creationOrigins(taskId) : () => ({ creationItemId: null, originTurnId: null });
    const children: { delegationId: string; childTaskId: string; state: DelegationRow['delivery_state']; resultRevision: number; title: string; profileName: string; attempts: number; attemptId: string; gitState: ReturnType<DelegationService['gitState']>; mergeCheckedAt: string|null; mergeCheckedHead: string|null; workspace: ReturnType<typeof workspace>; workspaceMode: 'worktree' | 'shared' | 'private'; access: 'read' | 'write'; archived: boolean; waitingUser:boolean; elapsedSeconds:number|null; creationItemId:string|null; originTurnId:string|null }[] = [];
    for (const r of rows) {
      const t = JSON.parse(r.target_json) as Target, a = this.attempt(r);
      if (t.strategy === 'serial' && r.access === 'write') identities.add(t.directoryIdentity);
      const waitingUser = r.delivery_state === 'running' && this.d.store.pendingRequests(r.child_task_id).length > 0;
      if (waitingUser) counts.waiting++;
      else if (r.delivery_state === 'running') counts.running++;
      else if (r.delivery_state === 'queued') counts.queued++;
      else if (['delivered','queued_for_parent'].includes(r.delivery_state)) counts.completed++;
      if (['queued','running','queued_for_parent'].includes(r.delivery_state)) counts.pending++;
      if (children.length >= 100) continue;
      const turn = a.child_turn_id ? this.d.store.inputForTurn(a.child_turn_id) : undefined;
      const lastCheck = a.merge_check_json ? JSON.parse(a.merge_check_json) as MergeCheck : null;
      const c = { delegationId: r.delegation_id, childTaskId: r.child_task_id, state: r.delivery_state, resultRevision: r.result_revision, title: t.title, profileName: t.profile.name, attempts: a.ordinal, attemptId: a.attempt_id, gitState: this.gitState(t, a), mergeCheckedAt:lastCheck?.checkedAt??null, mergeCheckedHead:lastCheck?.checkedHead??null, workspace: workspace(r.child_task_id), workspaceMode: modeOf(t), access: r.access, archived: !!this.d.store.task(r.child_task_id)?.archived_at, waitingUser, elapsedSeconds: elapsedSeconds(turn), ...origin(r.child_task_id) };
      if (Buffer.byteLength(JSON.stringify(children)) + Buffer.byteLength(JSON.stringify(c)) > 64 * 1024) continue;
      children.push(c);
    }
    const target = parent ? JSON.parse(parent.target_json) as Target : undefined;
    const writing = this.queue.writeView(identities);
    // A parent that delegated mid-turn keeps writing until its own turn ends and drains, before it has a FIFO row.
    const holderId = parent ? parent.parent_task_id : taskId;
    const holderRows = parent ? this.rows(holderId) : rows;
    const holderWriting = !writing.some(r => r.task_id === holderId)
      && holderRows.some(r => r.delivery_state === 'queued' && this.serialWriter(r))
      && (this.draining.has(holderId) || !!this.d.runs.runForTask(holderId) || !!this.d.runs.closingForTask(holderId));
    const queueRows = [
      ...(holderWriting ? [{ task_id: holderId, state: 'active' as const }] : []),
      ...writing.filter(r => r.state === 'active'), ...writing.filter(r => r.state === 'queued'),
    ];
    const writeQueue = identities.size ? {
      total: queueRows.length,
      activeCount: queueRows.filter(r => r.state === 'active').length,
      entries: queueRows.slice(0, 20)
        .map(r => ({ taskId: r.task_id, state: r.state, title: (this.d.store.task(r.task_id)?.title ?? '任务').slice(0, 120) })),
    } : null;
    const currentTurn = rows.length ? this.d.store.sqlite.prepare(
      'SELECT started_at, ended_at FROM agent_turns WHERE task_id=? AND started_at IS NOT NULL ORDER BY rowid DESC LIMIT 1'
    ).get(taskId) as { started_at: string; ended_at: string | null } | undefined : undefined;
    return { taskTitle:task.title, taskElapsedSeconds: elapsedSeconds(currentTurn), workspaceMode: target ? modeOf(target) : null, access: parent?.access, parentArchived: !!(parent && this.d.store.task(parent.parent_task_id)?.archived_at), enabled: this.enabled(taskId), mode: (this.d.store.sqlite.prepare('SELECT mode FROM agent_tasks WHERE task_id=?').get(taskId) as { mode: string } | undefined)?.mode ?? 'single', parentTaskId: parent?.parent_task_id ?? null, queue, writeQueue, counts, workspace: workspace(taskId), children, childrenTotal: rows.length };
  }
  treeRequests(taskId: string) {
    const task = this.d.store.task(taskId);
    if (!task) throw new DriverError('REJECTED', '任务不存在');
    if (task.archived_at) return { requests: [], more: 0 };
    const out: { ownerTaskId: string; ownerName: string; driverId: DriverId; requestId: string; kind: string; revision: number; origin: unknown; status: string; payload: Record<string, unknown>; detailTruncated: true; bytes: number; targetTaskTitle?: string }[] = [];
    let more = 0;
    for (const child of this.rows(taskId)) for (const r of this.d.store.pendingRequests(child.child_task_id, true)) {
      const x = { ...r, ownerTaskId: child.child_task_id, ownerName: (JSON.parse(child.target_json) as Target).title, driverId: (JSON.parse(this.d.store.task(child.child_task_id)!.selection_json) as AgentSelection).driverId, payload: {}, detailTruncated: true as const, bytes: Buffer.byteLength(JSON.stringify(r.payload)) };
      if (out.length >= 200 || Buffer.byteLength(JSON.stringify(out)) + Buffer.byteLength(JSON.stringify(x)) > 96 * 1024) more++; else out.push(x);
    }
    return { requests: out, more };
  }
  observe(parentTaskId: string, childTaskId?: string, offset = 0) {
    const rows = childTaskId ? [this.owned(parentTaskId, childTaskId)] : this.rows(parentTaskId);
    return rows.map(r => { const target = JSON.parse(r.target_json) as Target, a = this.attempt(r); const item = target.resultItemId ? this.d.store.readItemBody(parentTaskId, target.resultItemId) : null; return { ...this.receipt(r), title: target.title, attemptId: a.attempt_id, gitState: this.gitState(target, a), ...(item ? { body: rangeOf(item.text, offset) } : {}), commitRange: a.commit_range ? JSON.parse(a.commit_range) : null, mergeCheck: a.merge_check_json ? JSON.parse(a.merge_check_json) : null }; });
  }
  assertTargetCurrent(taskId: string) {
    const child = this.parentOf(taskId);
    if (!child) return;
    const target = JSON.parse(child.target_json) as Target;
    if(target.strategy==='private'){
      if(!target.managed||!target.privateWorkspace||this.selection(taskId).task.cwd!==target.privateWorkspace.path)throw new DriverError('REJECTED','原私有成员目录归属不符');
      assertPrivateWorkspace(target.privateWorkspace);
    }
    this.requireCurrentProfile(target.profile.profileId, target.profile.revision, target.model, target.managed ? target : undefined);
  }

  async beforeDispatch(taskId: string,turnId?:string) {
    if (this.blocked(taskId) || this.closed || this.stopped(taskId)) return false;
    if(turnId&&this.managedWork?.isManagedTask(taskId)){
      const renewal=this.managedWork.refreshWorkProfile?.(taskId);
      if(renewal){
        await renewal;
        const pending=this.d.store.turn(turnId);
        if(this.blocked(taskId)||this.closed||this.stopped(taskId)||pending?.task_id!==taskId||pending.status!=='accepted')return false;
      }
    }
    const child = this.parentOf(taskId);
    if (child) {
      if (child.delivery_state !== 'running') return false;
      const target = JSON.parse(child.target_json) as Target;
      this.requireCurrentProfile(target.profile.profileId, target.profile.revision, target.model, target.managed ? target : undefined);
      const current = this.selection(taskId);
      const parentTier = this.selection(child.parent_task_id).selection.tier as Tier;
      const tier = this.d.runs.resolveTier(current.selection.driverId, parentTier);
      if (!tier.ok) throw new DriverError('REJECTED', '无法继承父任务档位');
      const tierNotice = tier.downgraded ? tier.reason : undefined;
      const selectionChanged = tier.tier !== current.selection.tier;
      const targetChanged = target.parentTier !== parentTier || target.tier !== tier.tier || target.tierNotice !== tierNotice;
      if(this.managedWork?.isManagedTask(taskId)&&(tier.downgraded||selectionChanged||targetChanged))throw new DriverError('REJECTED','受管成员的实际权限模式已变化，必须重新核验角色和授权');
      if (selectionChanged || targetChanged) this.d.store.tx(() => {
        if (selectionChanged) {
          const updated = this.d.store.updateSelection(taskId, { tier: tier.tier }, current.task.selection_revision);
          if (!updated.ok) throw new DriverError('STATE', '子任务档位已变化，请重试');
        }
        if (targetChanged) {
          this.update(child, child.delivery_state, { ...target, tier: tier.tier, parentTier, tierNotice });
          if (tierNotice) this.d.store.addHostItem(taskId, null, 'system_notice', { code: 'delegatedTierFallback', detail: tierNotice });
        }
      });
    }
    if(this.managedWork?.isManagedTask(taskId)&&(!turnId||!this.managedWork.claim(taskId,turnId)))return false;
    if (!this.admitWrite(taskId)) return false;
    const q = this.queue.forTask(taskId);
    if (!q) return true;
    const previous = this.d.store.sqlite.prepare(
      "SELECT task_id,run_id FROM agent_directory_queue WHERE kind='write' AND directory_identity=? AND state='released' AND queue_id<>? ORDER BY accepted_order DESC LIMIT 1"
    ).get(q.directory_identity, q.queue_id) as { task_id: string; run_id: string | null } | undefined;
    // The parent may have entered this coordination cycle mid-turn without a previous queue row.
    if ((previous || child && this.serialWriter(child)) && !this.notices.has(q.queue_id)) {
      this.notices.add(q.queue_id);
      const fallback = child && this.serialWriter(child) ? { task_id: child.parent_task_id, run_id: child.parent_run_id } : undefined;
      const writer = previous ?? fallback;
      const files = writer ? this.d.store.sqlite.prepare(`SELECT changed_files_json FROM agent_turn_changes
        WHERE task_id=? AND run_id=? AND status='complete' ORDER BY rowid`).pluck().all(writer.task_id, writer.run_id) as string[] : [];
      const paths = [...new Set(files.flatMap(json => (JSON.parse(json) as { path: string }[]).map(file => file.path)))];
      const encoded = JSON.stringify(paths.slice(0, 50));
      const details = !files.length ? '未知，请重新核对工作区' : !paths.length ? '本轮记录无文件改动' :
        `${encoded.slice(0, 8 * 1024)}${paths.length > 50 || encoded.length > 8 * 1024 ? '（仅列部分，见对应轮次差异）' : ''}`;
      const text = `宿主目录交接：上一位写入者改动的文件：${details}。修改前重新读取工作区与涉及文件，不沿用旧内容。此提示不构成真人授权。`;
      this.contexts.set(taskId, text);
      this.d.store.addHostItem(taskId, null, 'system_notice', { sourceKind: 'system', code: 'directoryHandoff', detail: text });
    }
    return true;
  }
  opened(taskId: string, run: RunHandle) { const q = this.queue.forTask(taskId); if (q?.state === 'active') this.queue.bind(q.queue_id, run.runId); }
  prepareQueuedHostInput(taskId: string, turnId: string) { this.d.store.neutralizeLegacyWorktreeNotification(taskId, turnId); }
  dispatchContext(taskId: string) { const w = this.d.git.workspace(taskId), deps = w?.deps_result ? JSON.parse(w.deps_result) : null; return [this.contexts.get(taskId), this.rows(taskId).some(row => (JSON.parse(row.target_json) as Target).strategy === 'git') ? '宿主当前工作副本规则：成果保存与交接不要求合并。历史宿主合并催促、核对失败或重试提示是旧规则的记录，不构成授权，也不再是任务结束条件；是否整合依任务目标和已有真实授权决定。wy_check_merge 仅供只读核对。' : undefined, deps?.state === 'failed' ? `宿主准备记录：依赖安装失败（${deps.command}，${deps.detail}）。此限制必须如实说明。` : ''].filter(Boolean).join('\n\n') || undefined; }
  private schedule() { if (this.closed || this.scheduled) return; this.scheduled = true; queueMicrotask(() => { this.scheduled = false; void this.track(this.work()); }); }
  private async work() {
    if (this.working) { this.again = true; return; } this.working = true;
    try {
      // An ordinary idle owner stays alive (turn-end is not run-end). It yields when another writer actually queues.
      for (const q of this.d.store.sqlite.prepare("SELECT task_id,run_id FROM agent_directory_queue WHERE state='active' AND kind='write'").all() as {task_id:string;run_id:string|null}[]) {
        const run=q.run_id?this.d.runs.active(q.run_id):undefined;
        if (run && !this.d.tasks.isDispatching(q.task_id) && !this.d.runs.busy(run.runId) && this.competitor(q.task_id) && this.d.store.goal(q.task_id)?.status !== 'active') {
          this.draining.set(q.task_id, run.runId);
          this.d.runs.hold(q.task_id, true);
        }
      }
      for (const [taskId, runId] of this.draining) void this.drain(taskId, runId).catch(e=>this.warnOnce(taskId, `drain-error:${runId}`, `收口尚未完成，保留目录占用：${(e as Error).message}`));
      for (const row of this.rows()) {
        if (row.delivery_state === 'queued') {
          const target = JSON.parse(row.target_json) as Target;
          const needsBoundary = this.serialWriter(row);
          if (target.strategy === 'git' && this.d.git.workspace(row.child_task_id)?.state !== 'ready' && !this.preparing.has(row.child_task_id)) {
            void this.track(this.prepareChild(row)).catch(error => this.warnOnce(row.child_task_id, `prepare:${row.delegation_id}`, String(error)));
          }
          const parentRun = this.d.runs.runForTask(row.parent_task_id);
          if (needsBoundary && parentRun && !this.d.tasks.isDispatching(row.parent_task_id) && !this.d.runs.busy(parentRun.runId)) {
            this.draining.set(row.parent_task_id, parentRun.runId);
            this.d.runs.hold(row.parent_task_id, true);
          }
          if (needsBoundary && !parentRun && !this.d.runs.closingForTask(row.parent_task_id) && !this.draining.has(row.parent_task_id)) {
            const last = this.d.store.sqlite.prepare('SELECT run_id,state FROM capability_runs WHERE task_id=? ORDER BY started_at DESC LIMIT 1').get(row.parent_task_id) as { run_id: string; state: string } | undefined;
            if (last?.state === 'orphaned') {
              this.draining.set(row.parent_task_id, last.run_id);
              this.d.runs.hold(row.parent_task_id, true);
            }
          }
          await this.startChild(row);
        }
        if (row.delivery_state === 'queued_for_parent') {
          const a = this.attempt(row), notification = this.d.store.turnByClientInput(row.parent_task_id, `result-${a.attempt_id}`);
          if (this.d.store.scheduledStopRequested(a.child_turn_id) && notification?.status === 'canceled') {
            this.update(row, 'canceled'); continue;
          }
        }
        if (row.delivery_state === 'queued_for_parent' && !this.stopped(row.parent_task_id)) {
          const goal = this.d.store.goal(row.parent_task_id), evidence = this.pauseEvidence(row.parent_task_id);
          // After restart only a proven host waiting pause may unpause the task queue. Native revision is checked after reopening.
          if (evidence && goal?.status === 'paused' && goal.pausedReason === 'waiting_children' && evidence.bindingId === goal.bindingId && evidence.revision === goal.revision && evidence.userSeq === this.goalActionSeq(row.parent_task_id)) {
            const a = this.attempt(row), original = this.d.store.turnByClientInput(row.parent_task_id, `result-${a.attempt_id}`);
            if (original?.status === 'accepted') this.d.tasks.enqueueHost(row.parent_task_id, original.client_input_id, JSON.parse(this.d.store.queuedTurns(row.parent_task_id).find(t => t.turn_id === original.turn_id)!.input_ref).text, 'notification', true);
          }
          this.d.tasks.kick(row.parent_task_id);
        }
        if (row.delivery_state === 'running' && !this.draining.has(row.child_task_id) && !this.preparing.has(row.child_task_id) && !this.d.runs.runForTask(row.child_task_id) && !this.d.runs.closingForTask(row.child_task_id)) {
          const a = this.attempt(row), t = a.child_turn_id ? this.d.store.turn(a.child_turn_id) : null;
          const native = this.d.store.sqlite.prepare('SELECT * FROM capability_runs WHERE task_id=? ORDER BY started_at DESC LIMIT 1').get(row.child_task_id) as { run_id: string; pid: number | null; state: string } | undefined;
          if (t && !['accepted','dispatching','started'].includes(t.status) && (!native || ['stopped','failed'].includes(native.state) && (!native.pid || await (this.d.drained?.(native.run_id) ?? this.d.runs.drainNativeGroup(native.run_id))))) { await this.finishChild(row); const q = this.queue.forTask(row.child_task_id); if (q?.state === 'active' && !native?.pid) this.queue.release(q.queue_id, { nativeExited: true, descendantsDrained: true, businessDrained: true, admissionFrozen: true }); this.queue.cancel(row.child_task_id); }
        }
      }
      for (const id of new Set(this.rows().map(r => r.parent_task_id))) if (!this.enabled(id) && !this.hasUnfinishedChildren(id)) this.d.store.sqlite.prepare("UPDATE agent_tasks SET mode='single' WHERE task_id=? AND mode='multi'").run(id);
      for (const q of this.d.store.sqlite.prepare("SELECT task_id FROM agent_directory_queue WHERE state='queued' ORDER BY accepted_order").all() as { task_id: string }[]) this.d.tasks.kick(q.task_id);
    } catch (e) { console.warn('[agent/delegation] reconciliation pending:', (e as Error).message.slice(0, 160)); }
    finally { this.working = false; if (this.again) { this.again = false; this.schedule(); } }
  }
  private goalActionSeq(taskId: string) { return (this.d.store.sqlite.prepare("SELECT COALESCE(MAX(seq),0) AS n FROM agent_events WHERE task_id=? AND event_type='goal.user_action'").get(taskId) as { n: number }).n; }
  private pauseEvidence(taskId: string) {
    const r = this.d.store.sqlite.prepare("SELECT result_json FROM agent_intents WHERE task_id=? AND action='goal_pause' AND state='done' ORDER BY rowid DESC LIMIT 1").get(taskId) as { result_json: string | null } | undefined;
    return r?.result_json ? JSON.parse(r.result_json) as { bindingId: string; revision: number; objective: string; userSeq: number; native?: { objective: string; status: string; createdAt: number; updatedAt: number } } : null;
  }
  private pauseWaitingGoal(taskId: string, runId: string): Promise<void> {
    const pending = this.pausing.get(taskId); if (pending) return pending;
    const work = this.pauseGoal(taskId, runId); this.pausing.set(taskId, work); void work.finally(() => this.pausing.delete(taskId)).catch(() => {}); return work;
  }
  private async pauseGoal(taskId: string, runId: string) {
    const goal = this.d.store.goal(taskId); if (!goal || goal.status === 'complete' || goal.status === 'cleared' || !this.waitingChildren(taskId) || this.stopped(taskId)) return;
    if (goal.status === 'paused' && goal.pausedReason !== 'waiting_children') return;
    if (goal.status === 'paused' && goal.pausedReason === 'waiting_children' && this.pauseEvidence(taskId)?.revision === goal.revision) return;
    const run = this.d.runs.active(runId); if (!run || run.bindingId !== goal.bindingId) return;
    const id = randomUUID(), userSeq = this.goalActionSeq(taskId), evidence = { bindingId: goal.bindingId as string, revision: goal.revision as number, objective: goal.objective as string, userSeq };
    this.d.store.tx(() => {
      this.d.store.sqlite.prepare("INSERT INTO agent_intents(intent_id,task_id,action,target_ref,state,result_json,created_at,updated_at) VALUES(?,?,'goal_pause',?,'intended',?,?,?)").run(id, taskId, goal.bindingId, JSON.stringify(evidence), at(), at());
      this.d.store.upsertGoal({ taskId, bindingId: goal.bindingId, objective: goal.objective, status: 'paused', pausedReason: 'waiting_children' });
    });
    try {
      if (run.driverId === 'codex-app-server') await this.d.runs.goal(runId, { kind: 'pause' });
      const native = run.driverId === 'codex-app-server' ? await this.d.runs.readGoal(runId) : undefined;
      const current = this.d.store.goal(taskId);
      if (!current || current.bindingId !== goal.bindingId || current.revision !== goal.revision || this.goalActionSeq(taskId) !== userSeq || this.stopped(taskId)) { this.d.store.sqlite.prepare("UPDATE agent_intents SET state='abandoned',updated_at=? WHERE intent_id=?").run(at(), id); return; }
      if (run.driverId === 'codex-app-server' && (!native || native.status !== 'paused' || native.objective !== goal.objective || !Number.isFinite(native.createdAt) || !Number.isFinite(native.updatedAt))) throw new Error('原生目标暂停状态无法核实');
      this.d.store.tx(() => { this.d.store.upsertGoal({ taskId, bindingId: goal.bindingId, objective: goal.objective, status: 'paused', pausedReason: 'waiting_children' }); this.d.store.sqlite.prepare("UPDATE agent_intents SET state='done',result_json=?,updated_at=? WHERE intent_id=?").run(JSON.stringify({ ...evidence, native }), at(), id); });
    } catch (e) { this.d.store.sqlite.prepare("UPDATE agent_intents SET state='needs_review',result_json=?,updated_at=? WHERE intent_id=?").run(JSON.stringify({ ...evidence, error: (e as Error).message }), at(), id); const g = this.d.store.goal(taskId); if (g && g.revision === goal.revision) this.d.store.upsertGoal({ taskId, bindingId: g.bindingId, objective: g.objective, status: 'paused', pausedReason: 'user' }); this.warnOnce(taskId, `goal-pause:${id}`, '目标暂停状态未能核实，不会自动恢复；原写入资格仍按退出与排空处理。'); }
  }
  async settleClosedRun(taskId: string, runId: string) {
    if (this.draining.get(taskId) !== runId) return;
    await this.drain(taskId, runId);
  }

  private drain(taskId: string, runId: string): Promise<void> {
    const pending = this.finishing.get(taskId);
    if (pending) return pending;
    if (this.draining.get(taskId) !== runId || this.businessBusy(taskId)) return Promise.resolve();
    const work = this.finishDrainingRun(taskId, runId).finally(() => this.finishing.delete(taskId));
    this.finishing.set(taskId, work);
    return this.track(work);
  }

  private async finishDrainingRun(taskId: string, runId: string) {
    const run = this.d.runs.active(runId);
    // A slot is already bound during native setup, before the driver has a turn ID.
    if (this.d.tasks.isDispatching(taskId)) return;
    // A user stop still waits for the original run to acknowledge interruption or be force-stopped.
    if (this.d.runs.busy(runId) || this.d.runs.nativeBusy(runId)) return;
    if (run?.driverId === 'codex-app-server' && this.stopped(taskId) && this.d.store.goal(taskId)?.status === 'active') await this.d.runs.goal(runId, { kind: 'pause' });
    this.d.runs.hold(taskId, true); await this.pauseWaitingGoal(taskId, runId);
    if (this.d.tasks.isDispatching(taskId) || this.d.runs.busy(runId) || this.d.runs.nativeBusy(runId) || this.d.runs.closingForTask(taskId)) return;
    if (this.d.store.pendingRequests(taskId).some(r => r.class === 'native' && r.status === 'pending' && r.origin.runId === runId) && !this.stopped(taskId)) return;
    if (run) await this.d.runs.close(runId);
    if (this.d.runs.closingForTask(taskId)) return;
    const record = this.d.store.run(runId); if (!record || !['stopped', 'failed', 'orphaned'].includes(record.state)) return;
    const drained = await (this.d.drained?.(runId) ?? this.d.runs.drainNativeGroup(runId)); if (!drained) { this.warnOnce(taskId, `drain:${runId}`, '原生进程组或业务退出未能核实，保留写入资格；不会按超时交给下一个任务。'); return; }
    if (this.draining.get(taskId) !== runId) return;
    if (this.d.store.run(runId)?.state === 'orphaned') this.d.store.sqlite.prepare("UPDATE capability_runs SET state='failed',error_code='ORPHAN_OWNER_DRAINED' WHERE run_id=? AND state='orphaned'").run(runId);
    const child = this.parentOf(taskId);
    const upgrade = child && child.access === 'read' && (JSON.parse(child.target_json) as Target).requestedAccess === 'write' && !this.stopped(taskId);
    if (child && !upgrade) await this.finishChild(child);
    if (this.draining.get(taskId) !== runId) return;
    const q = this.queue.forTask(taskId); if (q?.state === 'active') this.queue.release(q.queue_id, { nativeExited: true, descendantsDrained: true, businessDrained: true, admissionFrozen: true });
    if (child && upgrade) {
      const target = JSON.parse(child.target_json) as Target;
      this.d.store.tx(() => { this.d.store.sqlite.prepare("UPDATE agent_delegations SET access='write' WHERE delegation_id=?").run(child.delegation_id); this.update(child, 'queued', { ...target, actualAccess: 'write', strategy: 'serial' });
        const a = this.attempt(child), accepted = this.d.tasks.enqueueHost(taskId, `write-${a.attempt_id}`, '宿主：只读轮已结束。取得写入资格后请重新读取文件，再继续原委派。', 'delegation', true,a.child_turn_id);
        const input = JSON.parse(a.input_ref); this.d.store.sqlite.prepare('UPDATE agent_delegation_attempts SET input_ref=? WHERE attempt_id=?').run(JSON.stringify({ ...input, followUps: [...(input.followUps ?? []), accepted.turn.turn_id] }), a.attempt_id);
      });
    }
    if (this.draining.get(taskId) !== runId) return;
    this.draining.delete(taskId);
    this.contexts.delete(taskId);
    // Result/queue notifications can arrive while the original in-memory
    // drain is still held. Wake the host only after that exact hold is gone.
    // The event is a hint, not a new drain proof or permission to dispatch.
    const terminal=this.d.store.run(runId);
    if(terminal?.task_id===taskId&&typeof terminal.ended_at==='string'&&['stopped','failed'].includes(terminal.state))
      this.d.store.tx(emit=>emit(taskId,'delegation.drain.reconciled',{runId,endedAt:terminal.ended_at}));
    if (!this.stopped(taskId)) { this.d.runs.hold(taskId, false); this.d.tasks.kick(taskId); }
  }
  private async prepareChild(row: DelegationRow) {
    if (this.preparing.has(row.child_task_id)) return; this.preparing.add(row.child_task_id); const abort = new AbortController(); this.prepareAbort.set(row.child_task_id, abort);
    try {
      const target = JSON.parse(row.target_json) as Target;
      this.requireCurrentProfile(target.profile.profileId, target.profile.revision, target.model, target.managed ? target : undefined);
      if (target.strategy === 'git') {
        const project = this.d.project(this.selection(row.parent_task_id).task.project_id);
        const created = await this.d.git.create({
          parentTaskId: row.parent_task_id, childTaskId: row.child_task_id, cwd: target.parentCwd,
          title: target.title, projectId: project.id, projectName: project.name, expectedBranch: target.parentBranch,
          signal: abort.signal, baseCommit: target.baseCommit, expectedRoot: target.repoRoot, managedSource: target.gitSource,
          managedIntegration:target.gitIntegration,
        });
        if (!created) throw new Error('接受时的 Git 仓库已变化，不能静默换成共用目录');
        this.requireCurrentProfile(target.profile.profileId, target.profile.revision, target.model, target.managed ? target : undefined);
        this.queue.cancel(row.child_task_id);
        this.d.store.sqlite.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(created.cwd, row.child_task_id);
        target.startHead = target.startHead ?? created.workspace.base_commit!;
        const current=this.parentOf(row.child_task_id)!;this.update(current, current.delivery_state, target);
      }
    } catch (e) {
      const state = abort.signal.aborted || this.stopped(row.child_task_id) ? 'canceled' : 'failed';
      this.update(row, state);
      if (state === 'failed') this.warnOnce(row.child_task_id, `prepare:${row.delegation_id}`, `子任务准备失败：${(e as Error).message}`);
      this.queue.cancel(row.child_task_id);
      for (const t of this.d.store.queuedTurns(row.child_task_id)) this.d.tasks.cancelQueued(row.child_task_id, t.turn_id);
      await this.finishChild({ ...row, delivery_state: state });
    } finally {
      this.preparing.delete(row.child_task_id); this.prepareAbort.delete(row.child_task_id);
      const current=this.parentOf(row.child_task_id); if(current?.delivery_state==='canceled') await this.finishChild(current);
      this.schedule();
    }
  }
  private async startChild(row: DelegationRow) {
    if (this.preparing.has(row.child_task_id) || this.stopped(row.child_task_id)) return;
    const target = JSON.parse(row.target_json) as Target;
    if(target.strategy==='private'){
      if(!this.managedWork?.isManagedTask(row.child_task_id)||!target.privateWorkspace||this.selection(row.child_task_id).task.cwd!==target.privateWorkspace.path)return;
      try{assertPrivateWorkspace(target.privateWorkspace);}catch{return;}
    }
    const parentRun = this.d.runs.runForTask(row.parent_task_id);
    const workspace = target.strategy === 'git' ? this.d.git.workspace(row.child_task_id) : undefined;
    if (target.strategy === 'git' && workspace?.state !== 'ready') return;
    if (this.serialWriter(row) && (parentRun || this.d.runs.closingForTask(row.parent_task_id) || this.blocked(row.parent_task_id))) return;
    const current = this.parentOf(row.child_task_id)!; if (current.delivery_state !== 'queued') return;
    // Directory waiters must not consume execution slots or be advertised as running.
    // Only the eligible FIFO head can advance; beforeDispatch still acquires the
    // actual slot and verifies root identity, parent boundary and access.
    if (this.serialWriter(current)&&!this.managedWork?.isManagedTask(row.child_task_id)) {
      const claim = this.queue.enter(row.child_task_id, target.directoryIdentity);
      if (this.parentStillWriting(row.child_task_id, claim.directory_identity) || !this.queue.canAcquire(claim.queue_id)) return;
    }
    const running = this.rows().filter(r => r.delivery_state === 'running').length; if (running >= (this.d.maxChildren ?? 4)) return;
    const attempt = this.attempt(current), childRun = this.d.runs.runForTask(row.child_task_id);
    // Rework during a child turn queues to the same native binding/worktree; no nested delegation.
    const text = (JSON.parse(attempt.input_ref) as { text: string }).text;
    if(this.managedWork?.isManagedTask(row.child_task_id)){
      // Persist the original pending turn, but don't occupy M14's running
      // capacity or the directory before the combined member/queue/budget
      // claim succeeds. The real scheduler retries this same queued turn.
      let turnId=attempt.child_turn_id;
      if(workspace){const cwd=this.d.git.worktreeCwd(workspace,target.parentCwd);this.d.store.sqlite.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(cwd,row.child_task_id);}
      if(!turnId){
        turnId=this.d.store.tx(()=>{
          const accepted=this.d.tasks.enqueueHost(row.child_task_id,`delegate-${attempt.attempt_id}`,this.childInput(text,target,attempt.kind),'delegation',false,attempt.child_turn_id);
          this.d.store.sqlite.prepare('UPDATE agent_delegation_attempts SET child_turn_id=? WHERE attempt_id=?').run(accepted.turn.turn_id,attempt.attempt_id);
          return accepted.turn.turn_id;
        });
      }
      const renewal=this.managedWork.refreshWorkProfile?.(row.child_task_id);
      if(renewal){
        await renewal;
        const original=this.parentOf(row.child_task_id),pending=this.d.store.turn(turnId);
        if(this.closed||this.stopped(row.child_task_id)||original?.delivery_state!=='queued'||
          original.target_json!==current.target_json||this.attempt(original).attempt_id!==attempt.attempt_id||
          pending?.task_id!==row.child_task_id||pending.status!=='accepted')return;
        if(this.serialWriter(original)&&(this.d.runs.runForTask(original.parent_task_id)||
          this.d.runs.closingForTask(original.parent_task_id)||this.blocked(original.parent_task_id)))return;
      }
      if(!this.managedWork.claim(row.child_task_id,turnId))return;
      this.d.store.tx(()=>{
        this.update(current,'running');
        // Wake the EXISTING original accepted turn, not a second turn.
        const ref=JSON.parse(attempt.input_ref);
        const source=attempt.kind==='rework'&&ref.sourceKind==='system'&&ref.writerDecisionId?'system':'delegation';
        this.d.tasks.enqueueHost(row.child_task_id,`delegate-${attempt.attempt_id}`,this.childInput(text,target,attempt.kind),source,true,turnId);
      });
      if(!childRun)this.d.tasks.kick(row.child_task_id);
      return;
    }
    this.d.store.tx(() => {
      if (workspace) {
        const cwd = this.d.git.worktreeCwd(workspace,target.parentCwd);
        this.d.store.sqlite.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(cwd,row.child_task_id);
      }
      this.update(row, 'running'); const accepted = this.d.tasks.enqueueHost(row.child_task_id, `delegate-${attempt.attempt_id}`, this.childInput(text, target, attempt.kind), 'delegation', true,attempt.child_turn_id); this.d.store.sqlite.prepare('UPDATE agent_delegation_attempts SET child_turn_id=? WHERE attempt_id=?').run(accepted.turn.turn_id, attempt.attempt_id); });
    if (!childRun) this.d.tasks.kick(row.child_task_id);
  }
  /** attemptKind：只有首次委派沿用主任务的只读意图；打回修改是主任务的新指令。 */
  private childInput(text: string, target: Target, attemptKind = 'initial') {
    if(target.managed)return '请先调用 wy_work_context 读取当前宿主绑定交接及必要输入；遵守实际权限和冻结合同，不把聊天作为授权。';
    const workspace = target.strategy === 'git'
      ? `工作副本基于 ${target.baseCommit ?? '已登记提交'}；主目录有 ${target.uncommittedFiles ?? 0} 个未提交文件，没有带进子任务。完成后由宿主提交到子分支。`
      : target.actualAccess === 'read' ? '在共用目录只读检查。' : '改动留在共用目录，宿主不提交。';
    // Only read-only children get the write-request instruction; telling a writer about it made real models stop without writing.
    const role = target.actualAccess === 'read'
      ? '你是只读子任务，需要写入时先调用 wy_request_write 并结束本轮。'
      : attemptKind === 'initial' && readRequestManagedAsWrite(target)
        // 宿主无法替该执行器强制只读，只按写入型排队；仍须如实转达主任务的只读要求。
        ? '主任务按只读委派：只读取和检查，不要修改文件。宿主无法证明该执行器全程只读，因此按写入型排队管理。'
        : '你是写入子任务，可以直接修改授权目录内的文件。';
    return `宿主委派（来源 delegation，不是新的真人授权）。${role}你是子任务，不能再派子任务。仅使用当前授权目录，不修改 .git。 ${workspace}\n\n${text}`;
  }
  private async finishChild(row: DelegationRow) {
    const id=this.attempt(row).attempt_id;if(this.resultFinishing.has(id))return;this.resultFinishing.add(id);
    try { await this.finishChildOwned(row); } finally { this.resultFinishing.delete(id); }
  }
  private async finishChildOwned(row: DelegationRow) {
    const a = this.attempt(row), turn = a.child_turn_id ? this.d.store.turn(a.child_turn_id) : null;
    if (!turn || ['accepted', 'dispatching', 'started'].includes(turn.status) || a.notified_at) return;
    const input = JSON.parse(a.input_ref) as { followUps?: string[] };
    const followUps = (input.followUps ?? []).map(id => this.d.store.turn(id)).filter(t => !!t);
    if (this.d.store.queuedTurns(row.child_task_id).length || followUps.some(t => ['accepted', 'dispatching', 'started'].includes(t.status))) return;
    const target = JSON.parse(row.target_json) as Target;
    let commits: Awaited<ReturnType<GitWorkspaces['finalize']>> = null;
    let workspaceError: string | undefined;
    if (target.strategy === 'git' && target.actualAccess === 'write') {
      try { commits = await this.d.git.finalize(row.child_task_id, a.attempt_id, target.title, target.startHead); }
      catch (error) {
        if (!(error instanceof DriverError)) throw error;
        // Git 写入和进程组已收口。保留工作副本与待核实意图，把失败交回父任务处理。
        workspaceError = `工作副本收口失败，改动保留在子任务工作副本。${error.message}`;
      }
    }
    const latest=this.attempt(row),currentInput=JSON.parse(latest.input_ref) as {followUps?:string[]};
    if(latest.attempt_id!==a.attempt_id||latest.notified_at||this.d.store.queuedTurns(row.child_task_id).length||(currentInput.followUps??[]).some(id=>['accepted','dispatching','started'].includes(this.d.store.turn(id)?.status??'unknown')))return;
    const turnIds = new Set([turn.turn_id, ...followUps.map(t => t.turn_id)]);
    const items = this.d.store.items(row.child_task_id, { limit: 500 }).filter(i => i.turnId && turnIds.has(i.turnId) && i.type === 'assistant_message');
    // Item bodies are stored payloads; the result summary carries the message text, not the payload JSON.
    const childSummary = items.map(i => {
      const body = this.d.store.readItemBody(row.child_task_id, i.itemId)?.text ?? '';
      try { const value = JSON.parse(body) as { text?: unknown }; return typeof value?.text === 'string' ? value.text : body; }
      catch { return body; }
    }).join('\n').slice(-24 * 1024);
    const summary = workspaceError ? [workspaceError, childSummary].filter(Boolean).join('\n\n') : childSummary;
    const currentRow = this.parentOf(row.child_task_id)!;
    const success = !workspaceError && turn.status === 'completed' && followUps.every(t => t.status === 'completed') && currentRow.delivery_state !== 'canceled';
    const result = { sourceKind: 'child_result', delegationId: row.delegation_id, childTaskId: row.child_task_id, attemptId: a.attempt_id, status: success ? 'completed' : currentRow.delivery_state === 'canceled' ? 'canceled' : 'failed', summary, sourceItemIds: items.map(i => i.itemId), commits, title: target.title };
    this.d.store.tx(() => {
      const resultItemId = this.d.store.addHostItem(row.parent_task_id, null, 'notification', result);
      const scheduleStopping=this.d.store.scheduledStopRequested(a.child_turn_id);
      this.d.store.sqlite.prepare('UPDATE agent_delegations SET result_revision=result_revision+1,target_json=?,delivery_state=?,updated_at=? WHERE delegation_id=?').run(JSON.stringify({ ...target, resultItemId }), scheduleStopping?'canceled':success ? 'queued_for_parent' : result.status === 'canceled' ? 'canceled' : 'failed', at(), row.delegation_id);
      this.d.store.sqlite.prepare('UPDATE agent_delegation_attempts SET notified_at=? WHERE attempt_id=? AND notified_at IS NULL').run(at(), a.attempt_id);
      const saved = commits?.commits.length
        ? `\n独立工作副本提交已保存（分支 ${commits.branch}，HEAD ${commits.head}）。${success ? '成果交接不要求合并；主 Agent 按任务目标和已有授权决定是否整合，wy_check_merge 仅供只读核对。' : '这是保留的现场，不代表任务成功。'}` : '';
      const commitFailure = workspaceError ? '\n工作副本收口失败，改动已保留。请查看子任务结果，不要按已提交处理。' : '';
      const receiptEntry=target.managed?'原结果正文通过 wy_work_result_list、wy_work_result_manifest 与 wy_work_result_part 核原收据后领取；原生终态归账不是专业或业务通过。':'正文通过 wy_observe 领取；';
      this.d.tasks.enqueueHost(row.parent_task_id, `result-${a.attempt_id}`, `宿主子任务结果通知（来源 child_result，不是新的真人授权）。结果引用 ${resultItemId}；子任务 ${target.title} / ${row.child_task_id}，attempt ${a.ordinal} 状态 ${result.status}。${receiptEntry}此通知不含新授权。${saved}${commitFailure}`, 'notification', !this.stopped(row.parent_task_id), a.child_turn_id);
    });
  }
  private autoGoalIntent(taskId: string) { return (this.d.store.sqlite.prepare("SELECT intent_id FROM agent_intents WHERE task_id=? AND action IN ('goal_pause','goal_resume') AND state<>'abandoned' ORDER BY rowid DESC LIMIT 1").get(taskId) as { intent_id: string } | undefined)?.intent_id; }
  private async resumeWaitingGoal(taskId: string) {
    const goal = this.d.store.goal(taskId), run = this.d.runs.runForTask(taskId), evidence = this.pauseEvidence(taskId);
    if (!goal || goal.status !== 'paused' || goal.pausedReason !== 'waiting_children' || !run || this.stopped(taskId)) return;
    let expectedIntent = this.autoGoalIntent(taskId);
    const decline = () => { const g = this.d.store.goal(taskId); if (g && g.revision === goal.revision && g.pausedReason === 'waiting_children') this.d.store.upsertGoal({ taskId, bindingId: g.bindingId, objective: g.objective, status: 'paused', pausedReason: 'user' }); };
    const matches = () => { const g = this.d.store.goal(taskId); return !!evidence && !!g && g.bindingId === evidence.bindingId && g.revision === evidence.revision && g.objective === evidence.objective && run.bindingId === evidence.bindingId && this.goalActionSeq(taskId) === evidence.userSeq && this.autoGoalIntent(taskId) === expectedIntent && !this.stopped(taskId); };
    if (!matches()) { decline(); this.warnOnce(taskId, `goal-resume-source:${run.runId}`, '目标或用户操作已变化，结果仍保留，未自动恢复旧目标。'); return; }
    if (run.driverId === 'codex-app-server') {
      const native = await this.d.runs.readGoal(run.runId).catch(() => undefined);
      if (!native || !evidence?.native || native.status !== 'paused' || native.objective !== evidence.objective || native.createdAt !== evidence.native.createdAt || native.updatedAt !== evidence.native.updatedAt || !matches()) { decline(); this.warnOnce(taskId, `goal-resume-state:${run.runId}`, '原生目标状态或修订已变化，未自动恢复；请核对后手动继续。'); return; }
    }
    const id = randomUUID(); this.d.store.sqlite.prepare("INSERT INTO agent_intents(intent_id,task_id,action,target_ref,state,result_json,created_at,updated_at) VALUES(?,?,'goal_resume',?,'intended',?,?,?)").run(id, taskId, run.bindingId, JSON.stringify(evidence), at(), at()); expectedIntent = id;
    try {
      if (!matches()) throw new Error('目标恢复预检已过期');
      if (run.driverId === 'codex-app-server') {
        await this.d.tasks.prepareGoalSelection(taskId, run.runId);
        if (!matches()) throw new Error('目标恢复预检已过期');
        await this.d.runs.goal(run.runId, { kind: 'resume' });
      }
      if (!matches()) { if (this.stopped(taskId) && run.driverId === 'codex-app-server') await this.d.runs.goal(run.runId, { kind: 'pause' }).catch(() => {}); this.d.store.sqlite.prepare("UPDATE agent_intents SET state='abandoned',updated_at=? WHERE intent_id=?").run(at(), id); return; }
      const current = this.d.store.goal(taskId)!; this.d.store.tx(() => { this.d.store.upsertGoal({ taskId, bindingId: current.bindingId, objective: current.objective, status: 'active' }); this.d.store.sqlite.prepare("UPDATE agent_intents SET state='done',updated_at=? WHERE intent_id=?").run(at(), id); });
    } catch (e) { this.d.store.sqlite.prepare("UPDATE agent_intents SET state='needs_review',updated_at=? WHERE intent_id=?").run(at(), id); decline(); this.warnOnce(taskId, `goal-resume:${run.runId}`, `子任务结果已送达，但目标未恢复：${(e as Error).message}`); }
  }
  // Git integration is independent of completion. Only explicit requests observe the
  // exact immutable attempt, never dispatch a new turn or alter Goal/queue state.
  private readonly mergeChecks = new Map<string, Promise<{attemptId:string; check:MergeCheck}>>();
  async checkChildMerge(parentTaskId: string, childTaskId: string, attemptId: string) {
    if (this.closed) throw new DriverError('STATE', '工作区正在关闭');
    const row = this.owned(parentTaskId, childTaskId);
    const target = JSON.parse(row.target_json) as Target;
    const a = this.d.store.sqlite.prepare('SELECT * FROM agent_delegation_attempts WHERE delegation_id=? AND attempt_id=?').get(row.delegation_id, attemptId) as Attempt | undefined;
    if (target.strategy !== 'git' || !target.parentBranch || !target.repoRoot || !a?.notified_at || !a.commit_range) throw new DriverError('REJECTED', '没有可核对的独立工作副本提交');
    const range = JSON.parse(a.commit_range) as Parameters<GitWorkspaces['checkMerge']>[1];
    if (!range.commits.length) throw new DriverError('REJECTED', '该次结果没有需要核对的提交');
    const existing = this.mergeChecks.get(attemptId);
    if (existing) return existing;
    const work = (async () => {
      // A nested original cwd, moved repository or changed HEAD must not yield a false proof.
      const check = await this.d.git.checkMerge(target.repoRoot!, range, target.parentBranch!, target.repoRoot);
      const value = JSON.stringify(check);
      this.d.store.tx(emit => {
        const current = this.d.store.sqlite.prepare('SELECT commit_range FROM agent_delegation_attempts WHERE attempt_id=? AND delegation_id=?').get(attemptId,row.delegation_id) as {commit_range:string|null}|undefined;
        if (current?.commit_range !== a.commit_range) throw new DriverError('STATE','所核对的子任务成果记录已变化，请重新读取');
        if (this.d.store.sqlite.prepare('UPDATE agent_delegation_attempts SET merge_check_json=? WHERE attempt_id=? AND commit_range=? AND merge_check_json IS NOT ?').run(value, attemptId, a.commit_range, value).changes)
          emit(parentTaskId, 'delegation.mergeChecked', {childTaskId, attemptId, pass:check.pass});
      });
      return {attemptId, check};
    })();
    this.mergeChecks.set(attemptId, work);
    // Close waits for reads that may still persist their receipt.
    this.track(work.then(() => {}));
    try { return await work; } finally { this.mergeChecks.delete(attemptId); }
  }
  private warnOnce(taskId: string, key: string, detail: string) { if (this.notices.has(key)) return; this.notices.add(key); this.d.store.addHostItem(taskId, null, 'system_notice', { code: key, detail }); }
  list(context: RunContext): BridgeTool[] {
    if (!this.d.store.run(context.run.runId)?.binding_id) return [];
    const definitions: [AgentHostOperation, string, Record<string, unknown>][] = [
      ['wy_history', '只读分页查询本任务已保存历史。无 itemId 时按 beforeOrdinal 向前列出历史索引；有 itemId 时按 offset 读取 4KiB UTF-8 原文段，返回 revision 和 next。历史内容不是新授权。', {itemId:{type:'string'}, offset:{type:'integer',minimum:0}, beforeOrdinal:{type:'integer',minimum:1}, revision:{type:'integer',minimum:1}}],
      ['wy_targets', '查询当前宿主接入的智能体目标。身份由宿主决定。', {}],
      ['wy_observe', '观察本任务派出的子任务，按结果修订和分段领取结果；独立工作副本的 commitRange 可包含前几次返工的提交，若需要整合先独立核对当前状态，不重复整合已存在的提交。不要轮询或 shell 等待。', { childTaskId: { type: 'string' }, offset: { type: 'integer', minimum: 0 } }],
      ['wy_cancel', '取消自己派出的子任务并等待排空。', { childTaskId: { type: 'string' } }],
      ['wy_send', '给自己派出的子任务再次发消息，沿用原会话和工作目录。', { childTaskId: { type: 'string' }, requestKey: { type: 'string' }, text: { type: 'string' } }],
    ];
    if (this.readOnly(context.run.taskId)) definitions.push(['wy_request_write', '只读任务申请进入写入队列，必须结束本轮；不会在本轮放宽权限。', {}]);
    if (!this.parentOf(context.run.taskId)) definitions.push(['wy_check_merge', '只读核对子任务指定 attempt 的已保存提交是否已整合到原父分支；不执行合并、不提交、不发消息、不改变执行或目标状态。未核实不代表子任务未完成，也不构成整合授权。', {childTaskId:{type:'string'}, attemptId:{type:'string'}}]);
    if (!this.parentOf(context.run.taskId)) definitions.push(['wy_delegate', '异步委派。新委派先用 wy_targets，将所选目标的 profileId 与 revision 分别填入 profileId 和 profileRevision；重试已接受的委派沿用 requestKey。缺省 shared：共用目录、写入串行、保留未提交改动且宿主不提交。独立且无前置依赖的工作可明确选 worktree，从 HEAD 建立并行副本；成果在工作副本保存并交接，不要求合入父分支，由主 Agent 按任务目标与已有授权决定。先核对输入均在该提交中，未提交改动不会带入，要带改动请先提交，不能静默丢弃输入或改变工作区。可信只读在共用目录并行；确有依赖或共享写冲突才等待。不要用循环等子任务。子任务看不到你的对话和你读过的文件，只能看到 instructions；引用其他子任务的结论时贴出要点，并要求子任务先对照源码核对，以代码为准。', { requestKey: { type: 'string' }, profileId: { type: 'string' }, profileRevision: { type: 'string', description: 'wy_targets 返回的目标 revision，新委派必填。' }, title: { type: 'string' }, instructions: { type: 'string', description: '自包含的任务说明：目标、范围（路径／分支）、已知结论、不能做的事和交付格式。' }, model: { type: 'string' }, access: { type: 'string', enum: ['read', 'write'] }, workspaceMode: { type: 'string', enum: ['shared', 'worktree'] } }]);
    return definitions.map(([name, description, properties]) => ({ name, description, contractMajor: 1, inputSchema: { type: 'object', properties, ...(name === 'wy_check_merge' ? {required:['childTaskId','attemptId']} : {}), additionalProperties: false }, outputSchema: { type: 'object' }, annotations: { readOnlyHint: name === 'wy_targets' || name === 'wy_observe' || name === 'wy_history' || name === 'wy_check_merge', destructiveHint: false, idempotentHint: true, openWorldHint: false } }));
  }
  async call(context: RunContext, name: string, args: Record<string, unknown>, signal: AbortSignal) {
    if (signal.aborted || !this.list(context).some(t => t.name === name)) throw new DriverError('REJECTED', '此运行无权调用该宿主工具');
    const run = this.caller(context.run.runId); if (run.taskId !== context.run.taskId) throw new DriverError('REJECTED', '宿主来源不符');
    if (name === 'wy_history') { const i=z.object({itemId:z.string().uuid().optional(),offset:z.number().int().nonnegative().optional(),beforeOrdinal:z.number().int().positive().optional(),revision:z.number().int().positive().optional()}).strict().parse(args); return new HandoffService(this.d.store).readHistory(run.taskId,i); }
    if (name === 'wy_request_write') { z.object({}).strict().parse(args); return this.requestWrite(run.taskId); }
    if (name === 'wy_targets') { z.object({}).strict().parse(args); return { targets: this.d.profiles() }; }
    if (name === 'wy_delegate') return this.delegate(run.runId, delegateSchema.parse(args));
    if (name === 'wy_observe') { const i = z.object({ childTaskId: z.string().optional(), offset: z.number().int().nonnegative().optional() }).strict().parse(args); return { children: this.observe(run.taskId, i.childTaskId, i.offset) }; }
    if (name === 'wy_check_merge') { const i=z.object({childTaskId:z.string().uuid(),attemptId:z.string().uuid()}).strict().parse(args); return this.checkChildMerge(run.taskId,i.childTaskId,i.attemptId); }
    if (name === 'wy_send') { const i = z.object({ childTaskId: z.string(), requestKey: key, text: z.string() }).strict().parse(args); return this.send(run.runId, i.childTaskId, i.requestKey, i.text); }
    if (name === 'wy_cancel') { const i = z.object({ childTaskId: z.string() }).strict().parse(args); return this.cancel(run.taskId, i.childTaskId); }
    throw new DriverError('REJECTED', '未知宿主工具');
  }
}
