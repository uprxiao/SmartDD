import {standaloneKey} from './task-application-scope';
// M14 新表的读写（技术方案 T1.5 §2、§3.1）。投影、事件与递增 seq 同事务，提交后再通知订阅者。
import type BetterSqlite3 from 'better-sqlite3';
import { DriverError } from './driver';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { DriverId } from './capabilities';
import type { GoalInput } from '@shared/agent-goal';
import type { AgentModelChoice } from '@shared/agent-model-choice';
import type { ScheduleRunTrigger } from '@shared/schedule';
import {prepareClaudeEstimateConflict,prepareStoredClaudeEstimate} from './claude-client-estimate-ledger';
import type {ClaudeClientEstimate} from './claude-client-estimate';
import {prepareCodexUsageObservation,prepareStoredCodexUsage} from './codex-thread-usage-ledger';
import {codexUsageDispatchSchema,codexUsageNativeIdentitySchema,type CodexUsageDispatch,type CodexUsageNativeIdentity} from './codex-thread-usage';
import {SCHEDULE_QUESTION_CODE,type ScheduleQuestionRecord} from '../schedules/unattended';

export type QueuedGoal = GoalInput & { bindingId: string };

export const EVENT_PAYLOAD_LIMIT = 32 * 1024;
/** 历史正文与输入原文的上限（复核 CR06）：输入在接受前按文字预算校验，这里只防异常大对象。 */
export const BODY_LIMIT = 1024 * 1024;
export const INPUT_TEXT_LIMIT = 256 * 1024;
// Only this historical pre-dispatch rejection is eligible for B17 compatibility recovery.
export const LEGACY_PORTABLE_RECOVERY_REJECTION = '原生会话需要安全恢复，但仍有未收口工作或本轮命令不允许替换会话；请先完成或停止相关工作。';
/** 草稿存储上限：256 KiB 文字在最坏 JSON 转义（6 倍）下加 20 个附件元数据仍放得下。 */
export const DRAFT_STORE_LIMIT = 2 * 1024 * 1024;
const now = () => new Date().toISOString();
export const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

function removeArtifactFile(path: string) {
  try { rmSync(path, { force: true }); }
  catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== 'ENOTDIR') console.warn('[agent/artifacts] independent body cleanup failed:', code ?? 'UNKNOWN');
  }
}

/** 有界序列化：超过上限只保留前缀并标记截断（完整正文转产物属阶段 2 的容量合同）。 */
export function boundedJson(value: unknown, limit = EVENT_PAYLOAD_LIMIT): string {
  const text = JSON.stringify(value ?? null);
  if (Buffer.byteLength(text) <= limit) return text;
  // 前缀按字节截取并预留 JSON 转义余量，保证结果确实不超过上限（复核 FR02）。
  return JSON.stringify({ truncated: true, bytes: Buffer.byteLength(text), sha256: sha256(text), head: Buffer.from(text).subarray(0, Math.floor(limit / 4)).toString('utf8') });
}

/** 历史正文：上限 1 MiB，超限保留前缀并标记（完整产物存储属后续容量合同）。 */
export const bodyJson = (value: unknown) => boundedJson(value, BODY_LIMIT);

/** 按字符上限截短长字符串，保留对象结构。 */
function cutStrings(v: unknown, cap: number): unknown {
  return typeof v === 'string' ? (v.length > cap ? v.slice(0, cap) : v)
    : Array.isArray(v) ? v.map(x => cutStrings(x, cap)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cutStrings(x, cap)])) : v;
}
/** 结构化截短到上限内，附加 extra 字段。 */
function shortenedJson(value: unknown, extra: Record<string, unknown>, limit = BODY_LIMIT): string | null {
  for (const cap of [128 * 1024, 32 * 1024, 8 * 1024, 1024]) {
    const out = JSON.stringify({ ...(cutStrings(value, cap) as object), ...extra });
    if (Buffer.byteLength(out) <= limit) return out;
  }
  return null;
}
/** 最小引用：只留顶层短字段（长文字截到 500 字）与原文引用，保证远小于预览预算。 */
function minimalRef(value: unknown, artifact: { file: string; bytes: number; sha256: string }): string {
  const top = value && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value as Record<string, unknown>).slice(0, 40) : [];
  const fields = Object.fromEntries(top.filter(([, v]) => v === null || typeof v !== 'object').map(([k, v]) => [k.slice(0, 64), typeof v === 'string' ? v.slice(0, 500) : v]));
  return JSON.stringify({ ...fields, previewOmitted: true, artifact });
}
/** 单个条目原文的 artifact 上限；更大的只能结构化截短并标不完整。 */
export const ARTIFACT_LIMIT = 64 * 1024 * 1024;

/**
 * 时间线条目正文在没有 artifact 目录（或写入失败、超过 artifact 上限）时的降级（复核 T02）：保留条目结构，
 * 按需截短长字符串并标 storedTruncated，界面明确告知不完整，复制／下载会拒绝。
 */
export function itemJson(value: unknown): string {
  const text = JSON.stringify(value ?? null);
  const bytes = Buffer.byteLength(text);
  if (bytes <= BODY_LIMIT) return text;
  return shortenedJson(value, { storedTruncated: true, bytes, sha256: sha256(text) }) ?? boundedJson(value, BODY_LIMIT);
}

export interface AgentSelection { driverId: DriverId; profileId: string; model?: string; effort?: string; modelEfforts?: Record<string, string>; initialCodexDefault?: boolean; modelChangeRevision?: number; modelChangeAcknowledgedRevision?: number; tier: string; carryExtensions?: boolean; extensionPreferences?: Record<string, boolean>; profileChoices?: Record<string, AgentModelChoice>; pendingSwitch?: AgentModelChoice & { profileId: string } }
export interface CreateTaskInput { taskId?: string; projectId: string | null; dirId: string | null; cwd: string; title: string; selection: AgentSelection; parentTaskId?: string; scheduleOrigin?:{planId:string;occurrenceId:string} }
export interface BindingRow { binding_id: string; task_id: string; driver_id: string; profile_id: string; continuation_hash: string; state_root: string; cwd_identity: string; native_id: string | null; native_confirmed_at: string | null }
export interface TurnRow { turn_id: string; task_id: string; run_id: string | null; client_input_id: string; status: string; native_turn_id: string | null; source_kind: 'user' | 'delegation' | 'notification' | 'system' }
export interface RequestRow { request_id: string; task_id: string; class: 'native' | 'host_business'; origin_json: string; revision: number; kind: string; payload_ref: string; status: string }
export interface StoredEvent { taskId: string; seq: number; type: string; itemId: string | null; payload: unknown }
export type EventListener = (event: StoredEvent) => void;
type EmitEvent = (taskId: string, type: string, payload: unknown, itemId?: string | null, revision?: number | null) => void;
const TURN_SETTLED_TYPES = ['command_execution', 'file_change', 'file_search', 'web_search', 'tool_call', 'proposed_plan', 'assistant_message'];
type TimelineRow = { item_id: string; turn_id: string | null; run_id: string | null; type: string; ordinal: number; revision: number; payload_ref: string; terminal_state: string | null; created_at: string; updated_at: string; liked: 0 | 1 };

export const BRANCH_HISTORY_KEY = 'branch-history:';

function timelineItem(row: TimelineRow) {
  return {
    itemId: row.item_id, turnId: row.turn_id, runId: row.run_id, type: row.type, ordinal: row.ordinal, revision: row.revision,
    payload: JSON.parse(row.payload_ref), terminal: row.terminal_state, createdAt: row.created_at, updatedAt: row.updated_at,
    ...(row.liked === 1 ? { liked: true } : {}),
  };
}

export class AgentStore {
  private readonly transactionEvents: StoredEvent[][] = [];
  private readonly listeners = new Set<EventListener>();
  private eventSequenceQuery?: BetterSqlite3.Statement<[string], { seq: number }>;
  private eventInsertQuery?: BetterSqlite3.Statement<[string, number, string, string | null, number | null, string, string]>;
  private turnStatusQuery?: BetterSqlite3.Statement<{ taskId: string }, { has_active: 0 | 1; has_running: 0 | 1; turn_id: string | null; status: string | null }>;
  /** 超限正文的 artifact 目录（技术方案 §3.1“超限正文转 artifact”，复核 U01）；不设时降级为结构化截短。 */
  private readonly artifactDir?: string;
  /** 最近读过的一个原文（分段读取连续命中）；按文件身份与修改时间失效，改动或替换都会重新核对摘要。 */
  private artifactCache: { key: string; text: string } | null = null;
  constructor(readonly sqlite: BetterSqlite3.Database, opts: { artifactDir?: string } = {}) { this.artifactDir = opts.artifactDir; }

  /**
   * 条目正文：1 MiB 内直接入库；超限时把完整原文写成 artifact 文件（先写临时文件再改名），
   * 库里只存结构化预览与受任务／条目／修订约束的引用。写入失败或超过 artifact 上限时降级并标不完整，不冒充完整保存。
   */
  private itemBody(taskId: string, itemId: string, revision: number, value: unknown, written: string[]): string {
    const text = JSON.stringify(value ?? null);
    const bytes = Buffer.byteLength(text);
    if (bytes <= BODY_LIMIT) return text;
    if (this.artifactDir && bytes <= ARTIFACT_LIMIT) {
      const rel = `${taskId}/${itemId}.r${revision}.json`;
      const file = join(this.artifactDir, rel);
      // 临时文件路径在写入前确定；任何一步失败都删掉本次写出的临时／最终文件（复核 V03）。
      const tmp = `${file}.${randomUUID()}.tmp`;
      let renamed = false;
      try {
        mkdirSync(join(this.artifactDir, taskId), { recursive: true, mode: 0o700 });
        writeFileSync(tmp, text, { mode: 0o600, flag: 'wx' });
        renameSync(tmp, file);
        renamed = true;
        const artifact = { file: rel, bytes, sha256: sha256(text) };
        // 引用与预览分开（复核 V01）：结构化预览放不进预算时，只留顶层短字段与引用，绝不丢掉已保存的原文。
        const ref = shortenedJson(value, { artifact }, 256 * 1024) ?? minimalRef(value, artifact);
        written.push(file);
        return ref;
      } catch {
        removeArtifactFile(tmp);
        if (renamed) removeArtifactFile(file);
        /* 写入失败：降级为结构化截短，并如实标不完整 */
      }
    }
    return itemJson(value);
  }
  /** 带 artifact 的写事务：事务失败删除本次写出的文件；成功后删除被替换修订的旧文件。 */
  private itemTx<T>(fn: (written: string[], replaced: string[], emit: Parameters<Parameters<AgentStore['tx']>[0]>[0]) => T): T {
    const written: string[] = [], replaced: string[] = [];
    let result: T;
    try { result = this.tx(emit => fn(written, replaced, emit)); }
    catch (e) { for (const f of written) removeArtifactFile(f); throw e; }
    for (const ref of replaced) { const f = this.artifactPath(ref); if (f) removeArtifactFile(f); }
    return result;
  }
  private artifactPath(rel: string) {
    if (!this.artifactDir || typeof rel !== 'string') return null;
    const f = join(this.artifactDir, rel), r = relative(this.artifactDir, f);
    return !r || r.startsWith('..') || r.includes(`..${sep}`) ? null : f;
  }
  private static artifactOf(payloadJson: string): { file: string; bytes: number; sha256: string } | null {
    try { const a = JSON.parse(payloadJson)?.artifact; return a && typeof a.file === 'string' ? a : null; } catch { return null; }
  }
  /** 条目完整正文：有 artifact 的读文件并核对大小与摘要；文件丢失或被改动明确报错，不返回残缺内容。 */
  readItemBody(taskId: string, itemId: string,options:{verifyFresh?:boolean}={}) {
    const r = this.itemById(taskId, itemId);
    if (!r) return undefined;
    const a = AgentStore.artifactOf(r.payloadJson);
    if (!a) return { revision: r.revision, text: r.payloadJson };
    const file = this.artifactPath(a.file);
    // 引用只能指向本任务、本条目、当前修订的文件。
    if (!file || a.file !== `${taskId}/${itemId}.r${r.revision}.json`) throw new DriverError('REJECTED', '原文引用无效');
    let text: string, key: string;
    try {
      const real = realpathSync(file);
      if (relative(realpathSync(this.artifactDir!), real).startsWith('..')) throw new Error('outside');
      const st = statSync(real); key = `${real}:${st.ino}:${st.size}:${st.mtimeMs}:${st.ctimeMs}:${a.sha256}`;
      if (!options.verifyFresh&&this.artifactCache?.key === key) return { revision: r.revision, text: this.artifactCache.text };
      text = readFileSync(real, 'utf8');
    } catch { throw new DriverError('REJECTED', '原文文件丢失，无法读取全文'); }
    if (Buffer.byteLength(text) !== a.bytes || sha256(text) !== a.sha256) throw new DriverError('REJECTED', '原文文件已损坏，无法读取全文');
    this.artifactCache = { key, text };
    return { revision: r.revision, text };
  }

  subscribe(listener: EventListener) { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private notify(events: StoredEvent[]) { for (const e of events) for (const l of [...this.listeners]) { try { l(e); } catch { /* 订阅者自身负责 */ } } }

  private nextEventSequence(taskId: string) {
    return (this.eventSequenceQuery ??= this.sqlite.prepare<[string], { seq: number }>('SELECT COALESCE(MAX(seq),0)+1 AS seq FROM agent_events WHERE task_id=?')).get(taskId)!.seq;
  }
  /** 在事务内追加事件；返回已提交事件，由调用方在事务外 notify。 */
  private appendIn(taskId: string, type: string, payload: unknown, itemId: string | null = null, revision: number | null = null): StoredEvent {
    const seq = this.nextEventSequence(taskId);
    const stored = boundedJson(payload);
    (this.eventInsertQuery ??= this.sqlite.prepare<[string, number, string, string | null, number | null, string, string]>('INSERT INTO agent_events(task_id,seq,event_type,item_id,revision,payload,created_at) VALUES(?,?,?,?,?,?,?)')).run(taskId, seq, type, itemId, revision, stored, now());
    // 即时通知与持久事件同一有界形状：超过 32 KiB 的事件只带截断标记，订阅者按水位重读（复核 FR02）。
    return { taskId, seq, type, itemId, payload: stored === JSON.stringify(payload ?? null) ? payload : JSON.parse(stored) };
  }
  /** 写库与事件在同一事务；提交成功后才通知。 */
  tx<T>(fn: (emit: EmitEvent) => T): T {
    const pending: StoredEvent[] = [];
    this.transactionEvents.push(pending);
    try {
      const result = this.sqlite.transaction(() => fn((taskId, type, payload, itemId = null, revision = null) => { pending.push(this.appendIn(taskId, type, payload, itemId, revision)); }))();
      this.transactionEvents.pop();
      const parent = this.transactionEvents.at(-1); if (parent) parent.push(...pending); else this.notify(pending);
      return result;
    } catch (e) { this.transactionEvents.pop(); throw e; }
  }

  createTask(input: CreateTaskInput): string {
    const taskId = input.taskId ?? randomUUID(), at = now(), ms = Date.now();
    this.tx(emit => {
      this.sqlite.prepare('INSERT INTO tasks(id,project_id,dir_id,cwd,runner,title,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)')
        .run(taskId, input.projectId, input.dirId, input.cwd, input.selection.driverId === 'antigravity-acp' ? 'antigravity' : input.selection.driverId === 'codex-app-server' ? 'codex' : input.selection.driverId === 'claude-sdk' ? 'claude' : input.selection.driverId, input.title, ms, ms);
      this.sqlite.prepare('INSERT INTO agent_tasks(task_id,parent_task_id,selection_json,created_at,updated_at) VALUES(?,?,?,?,?)')
        .run(taskId, input.parentTaskId ?? null, JSON.stringify(input.selection), at, at);
      emit(taskId, 'task.created', { selection: input.selection, ...(input.scheduleOrigin?{scheduleOrigin:input.scheduleOrigin}:{}) });
    });
    return taskId;
  }

  private completedReply(taskId: string, itemId: string) {
    const reply = this.sqlite.prepare(`
      SELECT i.ordinal, i.turn_id, i.updated_at, i.liked, t.ended_at, t.run_id, t.native_turn_id
      FROM agent_items i JOIN agent_turns t ON t.turn_id=i.turn_id AND t.task_id=i.task_id
      WHERE i.task_id=? AND i.item_id=? AND i.node_id IS NULL AND i.type='assistant_message'
        AND i.terminal_state='completed' AND t.status='completed'
        AND json_extract(i.payload_ref,'$.phase') IS NOT 'commentary'
        AND NOT EXISTS (
          SELECT 1 FROM agent_items later JOIN agent_turns lt ON lt.turn_id=later.turn_id
          WHERE later.task_id=i.task_id AND later.ordinal>i.ordinal AND later.node_id IS NULL
            AND later.type='assistant_message' AND later.terminal_state='completed'
            AND json_extract(later.payload_ref,'$.phase') IS NOT 'commentary'
            AND (later.turn_id=i.turn_id OR (lt.run_id=t.run_id AND lt.native_turn_id=t.native_turn_id))
        )`).get(taskId, itemId) as {
      ordinal: number; turn_id: string; updated_at: string; liked: 0 | 1; ended_at: string | null;
      run_id: string | null; native_turn_id: string | null;
    } | undefined;
    if (!reply) throw new DriverError('REJECTED', '请从一条已完成的回复操作');
    return reply;
  }

  setReplyLiked(taskId: string, itemId: string, liked: boolean) {
    return this.tx(emit => {
      const reply = this.completedReply(taskId, itemId);
      if (Boolean(reply.liked) !== liked) {
        this.sqlite.prepare('UPDATE agent_items SET liked=? WHERE task_id=? AND item_id=?').run(Number(liked), taskId, itemId);
        emit(taskId, 'reply.liked', { liked }, itemId);
      }
      return { liked };
    });
  }

  branchFromReply(sourceTaskId: string, sourceItemId: string, input: CreateTaskInput) {
    return this.itemTx((written, _replaced, emit) => {
      const reply = this.completedReply(sourceTaskId, sourceItemId);
      const ended = reply.ended_at ?? reply.updated_at;
      // A queued user message can have an earlier ordinal and still belong to a later turn.
      const rows = this.sqlite.prepare(`
        SELECT i.item_id, i.type, i.created_at, i.updated_at, t.turn_id, t.run_id, t.native_turn_id,
          t.accepted_at, t.started_at, t.ended_at, t.status, t.error_code
        FROM agent_items i JOIN agent_turns t ON t.turn_id=i.turn_id AND t.task_id=i.task_id
        WHERE i.task_id=@taskId AND i.ordinal<=@ordinal AND i.node_id IS NULL
          AND i.type IN ('user_message','assistant_message') AND i.terminal_state='completed'
          AND (t.turn_id=@turnId OR (t.run_id=@runId AND t.native_turn_id=@nativeTurnId)
            OR t.ended_at<@ended OR (t.ended_at=@ended AND t.started_at<@ended))
        ORDER BY i.ordinal`).all({
        taskId: sourceTaskId, ordinal: reply.ordinal, turnId: reply.turn_id, ended,
        runId: reply.run_id, nativeTurnId: reply.native_turn_id,
      }) as Array<{
        item_id: string; type: 'user_message' | 'assistant_message'; created_at: string; updated_at: string;
        turn_id: string; run_id: string | null; native_turn_id: string | null;
        accepted_at: string; started_at: string | null; ended_at: string | null; status: string; error_code: string | null;
      }>;
      const taskId = this.createTask(input);
      const insertTurn = this.sqlite.prepare(`
        INSERT INTO agent_turns(turn_id,task_id,client_input_id,input_ref,source_kind,status,accepted_at,started_at,ended_at,error_code)
        VALUES(?,?,?,'{}','system',?,?,?,?,?)`);
      const insertItem = this.sqlite.prepare(`
        INSERT INTO agent_items(item_id,task_id,turn_id,type,ordinal,native_key,payload_ref,terminal_state,created_at,updated_at)
        VALUES(?,?,?,?,?,?,?,'completed',?,?)`);
      const groups = new Map<string, typeof rows>();
      for (const row of rows) {
        const key = row.run_id && row.native_turn_id ? JSON.stringify([row.run_id, row.native_turn_id]) : row.turn_id;
        const group = groups.get(key);
        if (group) group.push(row);
        else groups.set(key, [row]);
      }
      const waits = new Map(this.turnsWithNativeWait(sourceTaskId).map(turn => [turn.turn_id, turn.native_wait_ms ?? 0]));
      let ordinal = 0;
      for (const group of groups.values()) {
        const owner = group[0], turnId = randomUUID();
        const startedAt = owner.started_at;
        const waitingMs = waits.get(owner.turn_id) ?? 0;
        // Copied turns have an elapsed work clock, independent of the source run's requests.
        insertTurn.run(turnId, taskId, turnId, owner.status, owner.accepted_at,
          waitingMs && startedAt ? new Date(Date.parse(startedAt) + waitingMs).toISOString() : startedAt,
          owner.ended_at, owner.error_code);
        const visibleAt = (row: typeof owner) => row.type === 'user_message' && row.turn_id !== owner.turn_id
          ? row.started_at ?? row.created_at : row.created_at;
        if (group.some(row => row.turn_id !== owner.turn_id)) group.sort((a, b) => visibleAt(a).localeCompare(visibleAt(b)));
        for (const row of group) {
          const saved = this.readItemBody(sourceTaskId, row.item_id);
          if (!saved) throw new DriverError('REJECTED', '聊天历史原文不可用，无法创建分支');
          const itemId = randomUUID();
          const body = this.itemBody(taskId, itemId, 1, JSON.parse(saved.text), written);
          insertItem.run(itemId, taskId, turnId, row.type, ++ordinal, BRANCH_HISTORY_KEY + row.item_id, body, visibleAt(row), row.updated_at);
        }
      }
      emit(taskId, 'task.branched', { sourceTaskId, sourceItemId });
      return taskId;
    });
  }

  task(taskId: string) {
    return this.sqlite.prepare('SELECT t.id,t.project_id,t.dir_id,t.cwd,t.title,a.selection_json,a.selection_revision,a.archived_at,a.parent_task_id FROM tasks t JOIN agent_tasks a ON a.task_id=t.id WHERE t.id=?').get(taskId) as
      { id: string; project_id: string | null; dir_id: string | null; cwd: string; title: string; selection_json: string; selection_revision: number; archived_at: string | null; parent_task_id: string | null } | undefined;
  }

  /** 同一任务、执行器与兼容身份下最新的绑定；兼容身份变化（配置根、开关等）必须新建绑定。 */
  findBinding(taskId: string, driverId: string, continuationHash: string): BindingRow | undefined {
    return this.sqlite.prepare('SELECT * FROM agent_bindings WHERE task_id=? AND driver_id=? AND continuation_hash=? ORDER BY created_at DESC, rowid DESC LIMIT 1').get(taskId, driverId, continuationHash) as BindingRow | undefined;
  }
  binding(bindingId: string): BindingRow | undefined { return this.sqlite.prepare('SELECT * FROM agent_bindings WHERE binding_id=?').get(bindingId) as BindingRow | undefined; }
  /** 不含凭据的创建配置快照；恢复绑定沿用创建时扩展选择。 */
  bindingLaunch(taskId: string, profileId: string) {
    const row = this.sqlite.prepare("SELECT b.*,s.snapshot_json FROM agent_bindings b JOIN agent_capability_sessions s ON s.binding_id=b.binding_id WHERE b.task_id=? AND b.profile_id=? AND json_extract(s.snapshot_json,'$.kind')='launch' ORDER BY b.created_at DESC,b.rowid DESC,s.revision DESC LIMIT 1").get(taskId, profileId) as (BindingRow & { snapshot_json: string }) | undefined;
    return row ? { binding: row, frozen: JSON.parse(row.snapshot_json) as { compatibility: Record<string, unknown>; stateRoot: string; cwd: string } } : undefined;
  }
  freezeBinding(bindingId: string, value: { compatibility: Record<string, unknown>; stateRoot: string; cwd: string }) {
    if (this.sqlite.prepare("SELECT 1 FROM agent_capability_sessions WHERE binding_id=? AND json_extract(snapshot_json,'$.kind')='launch' LIMIT 1").get(bindingId)) return;
    const text = JSON.stringify({ kind: 'launch', ...value });
    const row = this.sqlite.prepare('SELECT COALESCE(MAX(revision),0)+1 AS revision FROM agent_capability_sessions WHERE binding_id=?').get(bindingId) as { revision: number };
    this.sqlite.prepare('INSERT INTO agent_capability_sessions(capability_session_id,binding_id,revision,content_hash,snapshot_json,created_at) VALUES(?,?,?,?,?,?)').run(randomUUID(), bindingId, row.revision, sha256(text), text, now());
  }
  recordTransfer(t: { id: string; taskId: string; bindingId: string; turnId: string | null; kind: 'full' | 'incremental'; text: string; covered: { itemId: string; revision: number }[]; omissions: { itemId: string; revision?: number; reason: string }[] }) {
    return this.itemTx((written, _replaced, emit) => {
      this.sqlite.prepare('INSERT INTO agent_transfers(transfer_id,task_id,target_binding_id,kind,through_seq,covered_ids_json,omissions_json,payload_hash,delivery_state,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
        .run(t.id, t.taskId, t.bindingId, t.kind, this.watermark(t.taskId), JSON.stringify(t.covered), JSON.stringify(t.omissions), sha256(t.text), 'pending', now());
      const itemId = randomUUID();
      const { ordinal } = this.sqlite.prepare('SELECT COALESCE(MAX(ordinal),0)+1 AS ordinal FROM agent_items WHERE task_id=?').get(t.taskId) as { ordinal: number };
      const payload = { transferId: t.id, inputTurnId: t.turnId, text: t.text, covered: t.covered, omissions: t.omissions, omittedCount: t.omissions.length, receiptVersion: 2, kind: t.kind, sourceKind: 'history' };
      this.sqlite.prepare("INSERT INTO agent_items(item_id,task_id,turn_id,type,ordinal,revision,native_key,payload_ref,terminal_state,created_at,updated_at) VALUES(?,?,?,'handoff',?,1,?,?,'completed',?,?)")
        .run(itemId, t.taskId, t.turnId, ordinal, `transfer:${t.id}`, this.itemBody(t.taskId, itemId, 1, payload, written), now(), now());
      emit(t.taskId, 'item.created', { type: 'handoff', ordinal, payload }, itemId, 1);
      return itemId;
    });
  }
  createBinding(b: Omit<BindingRow, 'binding_id' | 'native_id' | 'native_confirmed_at'>): string {
    const id = randomUUID();
    this.sqlite.prepare('INSERT INTO agent_bindings(binding_id,task_id,driver_id,profile_id,continuation_hash,state_root,cwd_identity,created_at) VALUES(?,?,?,?,?,?,?,?)')
      .run(id, b.task_id, b.driver_id, b.profile_id, b.continuation_hash, b.state_root, b.cwd_identity, now());
    return id;
  }
  /** 原生确认身份。已确认的绑定不能改指其他原生会话；新原生身份须新建绑定。 */
  confirmNative(bindingId: string, nativeId: string) {
    this.tx(emit => {
      const row = this.binding(bindingId);
      if (!row) throw new Error('绑定不存在');
      if (row.native_confirmed_at && row.native_id !== nativeId) throw new Error('绑定已确认为其他原生会话');
      if (row.native_confirmed_at) return;
      this.sqlite.prepare('UPDATE agent_bindings SET native_id=?,native_confirmed_at=? WHERE binding_id=?').run(nativeId, now(), bindingId);
      emit(row.task_id, 'binding.confirmed', { bindingId, nativeId });
      const creation = this.sqlite.prepare(`UPDATE agent_items
        SET payload_ref=json_set(payload_ref,'$.bindingId',?),revision=revision+1,updated_at=?
        WHERE task_id=(SELECT parent_task_id FROM agent_delegations WHERE child_task_id=?)
          AND type='thread_created' AND json_extract(payload_ref,'$.childTaskId')=?
          AND json_type(payload_ref,'$.bindingId')='null'
        RETURNING task_id,item_id,revision`).get(bindingId, now(), row.task_id, row.task_id) as
        { task_id: string; item_id: string; revision: number } | undefined;
      if (creation) emit(creation.task_id, 'item.updated', { type: 'thread_created', bindingId }, creation.item_id, creation.revision);
    });
  }

  nextGeneration(bindingId: string): number {
    return (this.sqlite.prepare('SELECT COALESCE(MAX(generation),0)+1 AS g FROM capability_runs WHERE binding_id=?').get(bindingId) as { g: number }).g;
  }
  insertRun(r: { runId: string; taskId: string; projectId: string | null; driverId: DriverId; bindingId: string; generation: number; owner: { instanceId: string; pid: number; startedAt: string | null }; launchPlanHash: string }) {
    this.tx(emit => {
      const sessionId = randomUUID(), text = JSON.stringify({ kind: 'run_preparing', runId: r.runId, launchPlanHash: r.launchPlanHash });
      const revision = (this.sqlite.prepare('SELECT COALESCE(MAX(revision),0)+1 AS n FROM agent_capability_sessions WHERE binding_id=?').get(r.bindingId) as { n: number }).n;
      this.sqlite.prepare('INSERT INTO agent_capability_sessions(capability_session_id,binding_id,revision,content_hash,snapshot_json,created_at) VALUES(?,?,?,?,?,?)').run(sessionId, r.bindingId, revision, sha256(text), text, now());
      this.sqlite.prepare("INSERT INTO capability_runs(run_id,task_id,project_id,runner,state,started_at,owner_instance_id,owner_pid,owner_started_at,binding_id,capability_session_id,driver_id,generation,launch_plan_hash,binding_mode) VALUES(?,?,?,?,'preparing',?,?,?,?,?,?,?,?,?,'run')")
        .run(r.runId, r.taskId, r.projectId ?? standaloneKey(r.taskId), r.driverId, now(), r.owner.instanceId, r.owner.pid, r.owner.startedAt, r.bindingId, sessionId, r.driverId, r.generation, r.launchPlanHash);
      emit(r.taskId, 'run.preparing', { runId: r.runId, bindingId: r.bindingId, generation: r.generation, driverId: r.driverId });
    });
  }
  freezeNativeRun(runId: string, value: unknown) {
    const r = this.run(runId); if (!r || r.pid || r.state !== 'preparing') throw new DriverError('STATE', '原生启动交付已经固定');
    const row = this.sqlite.prepare('SELECT snapshot_json FROM agent_capability_sessions WHERE capability_session_id=?').get(r.capability_session_id) as { snapshot_json: string };
    if (JSON.parse(row.snapshot_json).kind !== 'run_preparing') throw new DriverError('STATE', '不能替换已固定的运行能力');
    const text = JSON.stringify({ kind: 'native', runId, value }); this.sqlite.prepare('UPDATE agent_capability_sessions SET snapshot_json=?,content_hash=? WHERE capability_session_id=?').run(text, sha256(text), r.capability_session_id);
  }
  /** 只接受本宿主自己启动的原生进程 PID（来自 ChildProcess），不接受客户端或模型自报。 */
  attachRunProcess(runId: string, taskId: string, pid: number, processStartedAt: string | null) {
    this.tx(emit => {
      const changed = this.sqlite.prepare("UPDATE capability_runs SET pid=?,process_started_at=?,state='active' WHERE run_id=? AND state IN ('preparing','prepared') AND pid IS NULL").run(pid, processStartedAt, runId).changes;
      if (changed) emit(taskId, 'run.active', { runId, pid, processStartedAt });
    });
  }
  finishRun(runId: string, taskId: string, state: 'stopped' | 'failed', errorCode: string | null) {
    this.tx(emit => {
      if (this.sqlite.prepare("SELECT 1 FROM agent_events WHERE task_id=? AND event_type='run.ended' AND json_extract(payload,'$.runId')=?").get(taskId, runId)) return;
      const row = this.run(runId); if (!row || !['preparing','prepared','active','stopping','stopped','failed'].includes(row.state)) return;
      this.sqlite.prepare("UPDATE capability_runs SET state=?,error_code=?,ended_at=COALESCE(ended_at,?) WHERE run_id=?").run(state, errorCode, now(), runId);
      // 原生阻塞请求归属回合与运行：运行结束即退役（技术方案 §8.1 分类表）。
      const retired = this.sqlite.prepare("UPDATE agent_requests SET status='retired',updated_at=? WHERE class='native' AND status='pending' AND json_extract(origin_json,'$.runId')=?").run(now(), runId).changes;
      const open = this.sqlite.prepare("SELECT turn_id FROM agent_turns WHERE run_id=? AND status IN ('dispatching','started')").all(runId) as { turn_id: string }[];
      for (const t of open) {
        // 已开始但没有原生终态：状态未知，不自动重发。
        this.sqlite.prepare("UPDATE agent_turns SET status='unknown',ended_at=?,error_code='RUN_ENDED' WHERE turn_id=?").run(now(), t.turn_id);
        this.settleTurnItems(emit, { taskId, turnId: t.turn_id });
        emit(taskId, 'turn.ended', { turnId: t.turn_id, status: 'unknown' });
      }
      this.settleBackgroundTools(emit, runId);
      emit(taskId, 'run.ended', { runId, state, errorCode, retiredRequests: retired });
    });
  }
  run(runId: string) {
    return this.sqlite.prepare('SELECT * FROM capability_runs WHERE run_id=?').get(runId) as Record<string, any> | undefined;
  }

  /** 本地接受：同一 clientInputId 只接受一次，重复提交返回原收据（幂等只保证宿主接受）。 */
  acceptTurn(t: { taskId: string; clientInputId: string; text: string; sourceKind: 'user' | 'delegation' | 'notification' | 'system'; attachments?: unknown[]; goal?: QueuedGoal; managedContextCompaction?: true }): { turn: TurnRow; duplicate: boolean } {
    // 用户消息与其他条目同一正文合同：转义后超过内联上限也转 artifact，时间线能逐字读回（复核 V02）。
    return this.itemTx((written, _replaced, emit) => {
      const existing = this.sqlite.prepare('SELECT * FROM agent_turns WHERE task_id=? AND client_input_id=?').get(t.taskId, t.clientInputId) as TurnRow | undefined;
      if (existing) return { turn: existing, duplicate: true };
      const turnId = randomUUID();
      if (Buffer.byteLength(t.text) > INPUT_TEXT_LIMIT) throw new Error(`输入超过 ${INPUT_TEXT_LIMIT / 1024} KB，请拆分或改用附件`);
      // 输入原文完整保存，派发读回的就是接受时的原文（不复用事件的 32 KiB 预览限额）。
      if(t.managedContextCompaction&&(t.sourceKind!=='system'||t.goal||t.attachments?.length))
        throw new DriverError('REJECTED','手动压缩须为宿主批准的独立原生操作');
      this.sqlite.prepare("INSERT INTO agent_turns(turn_id,task_id,client_input_id,input_ref,source_kind,status,accepted_at) VALUES(?,?,?,?,?,'accepted',?)")
        .run(turnId, t.taskId, t.clientInputId, JSON.stringify({ text: t.text, ...(t.goal ? { goal: t.goal } : {}), ...(t.attachments?.length ? { attachments: t.attachments } : {}), ...(t.managedContextCompaction?{managedContextCompaction:true}:{}) }), t.sourceKind, now());
      emit(t.taskId, 'turn.accepted', { turnId, clientInputId: t.clientInputId, sourceKind: t.sourceKind });
      if(t.managedContextCompaction)return {turn:this.turn(turnId)!,duplicate:false};
      // 用户消息由宿主在本地接受时记录（可信出站来源），不取原生回显（技术方案 §4 user_message）。
      const { ordinal } = this.sqlite.prepare('SELECT COALESCE(MAX(ordinal),0)+1 AS ordinal FROM agent_items WHERE task_id=?').get(t.taskId) as { ordinal: number };
      const itemId = randomUUID();
      this.sqlite.prepare("INSERT INTO agent_items(item_id,task_id,turn_id,type,ordinal,revision,native_key,payload_ref,terminal_state,created_at,updated_at) VALUES(?,?,?,'user_message',?,1,?,?,'completed',?,?)")
        .run(itemId, t.taskId, turnId, ordinal, `input:${turnId}`, this.itemBody(t.taskId, itemId, 1, { text: t.text, sourceKind: t.sourceKind, ...(t.attachments?.length ? { attachments: (t.attachments as any[]).map(a => ({ name: a.name, kind: a.kind, image: a.image, relativePath: a.relativePath })) } : {}) }, written), now(), now());
      emit(t.taskId, 'item.created', { type: 'user_message', ordinal, payload: { text: t.text, sourceKind: t.sourceKind } }, itemId, 1);
      return { turn: this.sqlite.prepare('SELECT * FROM agent_turns WHERE turn_id=?').get(turnId) as TurnRow, duplicate: false };
    });
  }
  isManagedContextCompaction(turn: Pick<TurnRow,'turn_id'|'source_kind'>){
    return turn.source_kind==='system'&&this.sqlite.prepare(
      "SELECT json_type(input_ref,'$.managedContextCompaction') FROM agent_turns WHERE turn_id=?"
    ).pluck().get(turn.turn_id)==='true';
  }
  itemById(taskId: string, itemId: string) {
    const r = this.sqlite.prepare('SELECT item_id,type,revision,payload_ref FROM agent_items WHERE task_id=? AND item_id=?').get(taskId, itemId) as { item_id: string; type: string; revision: number; payload_ref: string } | undefined;
    return r ? { itemId: r.item_id, type: r.type, revision: r.revision, payloadJson: r.payload_ref } : undefined;
  }
  /** Update the immutable occurrence's actual dispatch choices only for its original
   * root turn after the existing native adapter accepted that turn. */
  recordScheduledDispatch(turnId:string,model:string|undefined,effort:string|undefined,tier:string):void{
    const row=this.scheduledOrigin(turnId);if(!row||row.root_turn_id!==turnId)return;
    const payload=JSON.stringify({model:model??null,effort:effort??null,tier});
    this.sqlite.prepare("UPDATE schedule_occurrences SET actual_config=json_patch(actual_config,?) WHERE id=? AND turn_id=? AND actual_config IS NOT NULL").run(payload,row.occurrence_id,turnId);
  }
  scheduledOrigin(turnId:string|null|undefined){if(!turnId)return undefined;return this.sqlite.prepare('SELECT occurrence_id,root_turn_id,task_id FROM scheduled_turn_origins WHERE turn_id=?').get(turnId) as {occurrence_id:string;root_turn_id:string;task_id:string}|undefined;}
  scheduledExecution(turnId:string|null|undefined){
    if(!turnId)return undefined;
    return this.sqlite.prepare('SELECT o.occurrence_id AS occurrenceId,o.root_turn_id AS rootTurnId,o.turn_id AS turnId,o.task_id AS taskId,r.trigger,r.status FROM scheduled_turn_origins o JOIN schedule_occurrences r ON r.id=o.occurrence_id WHERE o.turn_id=?').get(turnId) as {occurrenceId:string;rootTurnId:string;turnId:string;taskId:string;trigger:ScheduleRunTrigger;status:string}|undefined;
  }
  scheduledNativeOwner(taskId:string,runId:string,turnId:string|null,nodeId?:string){
    const owner=this.scheduledExecution(turnId);
    if(owner&&owner.taskId===taskId&&['running','waiting','unknown'].includes(owner.status))return owner;
    if(!nodeId||turnId)return undefined;
    const rows=this.sqlite.prepare(`SELECT o.occurrence_id AS occurrenceId,o.root_turn_id AS rootTurnId,o.turn_id AS turnId,o.task_id AS taskId,r.trigger,r.status FROM scheduled_turn_origins o JOIN schedule_occurrences r ON r.id=o.occurrence_id JOIN agent_turns t ON t.turn_id=o.turn_id WHERE t.run_id=? AND t.task_id=? AND r.status IN ('running','waiting') ORDER BY t.accepted_at DESC,t.rowid DESC LIMIT 2`).all(runId,taskId) as NonNullable<ReturnType<AgentStore['scheduledExecution']>>[];
    return rows.length===1||rows.length===2&&rows[0].occurrenceId===rows[1].occurrenceId?rows[0]:undefined;
  }
  scheduleWorkbenchTaskKind(taskId:string){return (this.sqlite.prepare("SELECT trigger FROM schedule_occurrences WHERE task_id=? AND trigger IN ('trial','optimization') ORDER BY claimed_at DESC LIMIT 1").get(taskId) as {trigger:'trial'|'optimization'}|undefined)?.trigger;}
  isScheduleOptimizationTask(taskId:string){return this.scheduleWorkbenchTaskKind(taskId)==='optimization';}
  scheduledNativeNodeStates(occurrenceId:string){
    return this.sqlite.prepare(`SELECT i.node_id AS nodeId,json_extract(i.payload_ref,'$.state') AS state,i.terminal_state AS terminal,i.updated_at AS updatedAt FROM agent_items i JOIN scheduled_turn_origins o ON o.turn_id=i.turn_id AND o.task_id=i.task_id
      WHERE o.occurrence_id=? AND i.type='system_notice' AND json_extract(i.payload_ref,'$.code')='schedule_native_node_state' AND json_extract(i.payload_ref,'$.state') IS NOT 'rebound'`).all(occurrenceId) as {nodeId:string;state:string;terminal:string|null;updatedAt:string}[];
  }
  scheduledQuestions(occurrenceId:string){
    const rows=this.sqlite.prepare(`SELECT i.payload_ref FROM agent_items i JOIN scheduled_turn_origins o ON o.turn_id=i.turn_id AND o.task_id=i.task_id WHERE o.occurrence_id=? AND i.type='system_notice' AND json_extract(i.payload_ref,'$.code')=? ORDER BY i.created_at,i.ordinal`).all(occurrenceId,SCHEDULE_QUESTION_CODE) as {payload_ref:string}[];
    return rows.map(r=>JSON.parse(r.payload_ref) as ScheduleQuestionRecord);
  }
  scheduledStopRequested(turnId:string|null|undefined){if(!turnId)return false;return !!this.sqlite.prepare("SELECT 1 FROM scheduled_turn_origins o JOIN schedule_occurrences r ON r.id=o.occurrence_id WHERE o.turn_id=? AND (r.reason='user_stop_requested' OR r.status='stopped')").get(turnId);}
  /** Only an actual, unexecuted host request being retired by task Stop can mark
   * its active scheduled occurrence. Call inside the request-retirement transaction. */
  stopScheduledHostRequest(taskId:string,requestId:string,turnId:string|null|undefined):string|undefined{
    if(!turnId)return undefined;
    const owned=this.sqlite.prepare(`SELECT o.occurrence_id AS id FROM scheduled_turn_origins o
      JOIN schedule_occurrences s ON s.id=o.occurrence_id
      JOIN agent_requests r ON r.task_id=o.task_id AND json_extract(r.origin_json,'$.turnId')=o.turn_id
      WHERE r.request_id=? AND r.task_id=? AND o.turn_id=? AND r.class='host_business'
        AND r.status IN ('pending','approved_pending_bind')
        AND json_extract(r.payload_ref,'$.phase') IN ('waiting_user','approved_pending_bind','queued_for_slot')
        AND s.status IN ('running','waiting')`).get(requestId,taskId,turnId) as {id:string}|undefined;
    if(!owned)return undefined;
    return this.sqlite.prepare("UPDATE schedule_occurrences SET reason='user_stop_requested' WHERE id=? AND status IN ('running','waiting')").run(owned.id).changes?owned.id:undefined;
  }
  inheritScheduledOrigin(turn:TurnRow,parentTurnId:string|null|undefined){
    const origin=this.scheduledOrigin(parentTurnId);if(!origin)return;
    this.sqlite.prepare('INSERT OR IGNORE INTO scheduled_turn_origins(turn_id,occurrence_id,task_id,input_id,root_turn_id,parent_turn_id) VALUES(?,?,?,?,?,?)').run(turn.turn_id,origin.occurrence_id,turn.task_id,turn.client_input_id,origin.root_turn_id,parentTurnId);
  }
  turnByClientInput(taskId: string, clientInputId: string) { return this.sqlite.prepare('SELECT * FROM agent_turns WHERE task_id=? AND client_input_id=?').get(taskId, clientInputId) as TurnRow | undefined; }
  inputForTurn(turnId: string) {
    return this.sqlite.prepare('SELECT * FROM agent_turns WHERE turn_id=?').get(turnId) as
      (TurnRow & { input_ref: string; accepted_at: string; started_at: string | null; ended_at: string | null; error_code: string | null }) | undefined;
  }

  editQueuedInput(taskId: string, turnId: string, version: string, text: string) {
    return this.itemTx((written, replaced, emit) => {
      const turn = this.inputForTurn(turnId);
      if (turn?.task_id !== taskId || turn.source_kind !== 'user' || turn.status !== 'accepted' || sha256(turn.input_ref) !== version) {
        throw new DriverError('STATE', '排队输入已变化，请重新读取');
      }
      const message = this.sqlite.prepare("SELECT item_id, revision, payload_ref FROM agent_items WHERE task_id=? AND native_key=? AND type='user_message'")
        .get(taskId, 'input:' + turnId) as { item_id: string; revision: number; payload_ref: string } | undefined;
      if (!message) throw new DriverError('STATE', '排队输入的历史记录不可用');
      const input = JSON.parse(turn.input_ref);
      const attachments = (input.attachments ?? []).map((a: any) => ({ name: a.name, kind: a.kind, image: a.image, relativePath: a.relativePath }));
      const payload = { text, sourceKind: 'user', ...(attachments.length ? { attachments } : {}) };
      const revision = message.revision + 1;
      const old = AgentStore.artifactOf(message.payload_ref);
      if (old) replaced.push(old.file);
      this.sqlite.prepare('UPDATE agent_turns SET input_ref=? WHERE turn_id=?').run(JSON.stringify({ ...input, text }), turnId);
      this.sqlite.prepare('UPDATE agent_items SET payload_ref=?, revision=?, updated_at=? WHERE item_id=?')
        .run(this.itemBody(taskId, message.item_id, revision, payload, written), revision, now(), message.item_id);
      emit(taskId, 'item.updated', { type: 'user_message' }, message.item_id, revision);
    });
  }
  turn(turnId: string) { return this.sqlite.prepare('SELECT * FROM agent_turns WHERE turn_id=?').get(turnId) as TurnRow | undefined; }
  turnByNative(runId: string, nativeTurnId: string) { return this.sqlite.prepare('SELECT * FROM agent_turns WHERE run_id=? AND native_turn_id=? ORDER BY started_at,rowid LIMIT 1').get(runId, nativeTurnId) as TurnRow | undefined; }
  latestDispatchedTurnForBinding(taskId: string, bindingId: string) {
    // A settled manual compaction records a native control turn. Cold
    // recovery still uses the latest actual business input as its anchor.
    return this.sqlite.prepare(`
      SELECT t.native_turn_id, t.status FROM agent_turns t JOIN capability_runs r ON r.run_id = t.run_id
      WHERE t.task_id = ? AND r.task_id = t.task_id AND r.binding_id = ?
      AND NOT (
        t.source_kind='system' AND json_type(t.input_ref,'$.managedContextCompaction') IS 'true'
        AND t.status IN ('completed','failed','interrupted')
        AND EXISTS (
          SELECT 1 FROM agent_events e JOIN agent_bindings b ON b.binding_id=r.binding_id
          WHERE e.task_id=t.task_id AND e.event_type='managed_context.manual_compaction'
          AND json_extract(e.payload,'$.turnId')=t.turn_id AND json_extract(e.payload,'$.runId')=r.run_id
          AND json_extract(e.payload,'$.bindingId')=b.binding_id AND json_extract(e.payload,'$.generation')=r.generation
          AND json_extract(e.payload,'$.nativeThreadId')=b.native_id AND json_extract(e.payload,'$.nativeSessionId')=b.native_id
          AND json_extract(e.payload,'$.nativeTurnId')=t.native_turn_id AND json_extract(e.payload,'$.outcome')=t.status
          AND (t.status<>'completed' OR length(json_extract(e.payload,'$.nativeCompactionId'))>0)
        )
      )
      ORDER BY r.generation DESC, t.rowid DESC LIMIT 1
    `).get(taskId, bindingId) as Pick<TurnRow, 'native_turn_id' | 'status'> | undefined;
  }
  dispatchTurn(turnId: string, runId: string,nativePromptUuid?:string,codexUsageChoice?:CodexUsageDispatch) {
    const turn = this.turn(turnId)!;
    this.tx(emit => {
      if (!this.sqlite.prepare("UPDATE agent_turns SET status='dispatching',run_id=? WHERE turn_id=? AND status='accepted'").run(runId, turnId).changes) throw new Error('该输入已在处理或已结束');
      const choice=codexUsageDispatchSchema.safeParse(codexUsageChoice);
      emit(turn.task_id, 'turn.dispatching', { turnId, runId,...(nativePromptUuid?{nativePromptUuid}:{}),
        ...(choice.success?{codexUsageChoice:choice.data}:{}) });
    });
  }
  startTurn(turnId: string, nativeTurnId: string,codexUsageStart?:CodexUsageNativeIdentity) {
    const turn = this.turn(turnId)!;
    this.tx(emit => {
      if (this.sqlite.prepare("UPDATE agent_turns SET status='started',native_turn_id=?,started_at=? WHERE turn_id=? AND status='dispatching'").run(nativeTurnId, now(), turnId).changes)
        emit(turn.task_id, 'turn.started', { turnId, nativeTurnId,
          ...(codexUsageNativeIdentitySchema.safeParse(codexUsageStart).success?{codexUsageStart}:{}) });
    });
  }
  endTurn(turnId: string, status: 'completed' | 'failed' | 'interrupted' | 'unknown' | 'canceled', errorCode: string | null = null,clientEstimate?:ClaudeClientEstimate,codexUsageTerminal?:CodexUsageNativeIdentity) {
    const turn = this.turn(turnId)!;
    this.tx(emit => {
      if (this.sqlite.prepare("UPDATE agent_turns SET status=?,ended_at=?,error_code=? WHERE turn_id=? AND status IN ('accepted','dispatching','started')").run(status, now(), errorCode, turnId).changes) {
        // Native subagents can outlive their parent turn. An exact scheduled
        // origin is provenance, not proof the child's own request has ended.
        this.sqlite.prepare("UPDATE agent_requests SET status='retired',updated_at=? WHERE class='native' AND status='pending' AND json_extract(origin_json,'$.turnId')=? AND json_extract(origin_json,'$.nodeId') IS NULL").run(now(), turnId);
        this.settleTurnItems(emit, { taskId: turn.task_id, turnId }, true);
        if(clientEstimate&&turn.status==='started'){
          const actual=prepareStoredClaudeEstimate(this.sqlite,turnId,clientEstimate);
          if(actual)emit(turn.task_id,'turn.client-estimate-observed',actual);
        }
        if(codexUsageTerminal&&turn.status==='started'&&status==='completed'){
          const actual=prepareStoredCodexUsage(this.sqlite,turnId,codexUsageTerminal);
          if(actual)emit(turn.task_id,'turn.codex-usage-sealed',actual);
        }
        emit(turn.task_id, 'turn.ended', { turnId, status, errorCode });
      }
    });
  }

  recordClaudeEstimateConflict(taskId:string,runId:string,original:ClaudeClientEstimate,candidateRawDigest:string){
    return this.tx(emit=>{
      const receipt=prepareClaudeEstimateConflict(this.sqlite,taskId,runId,original,candidateRawDigest);
      if(!receipt)return false;
      emit(taskId,'turn.client-estimate-conflict',receipt);return true;
    });
  }

  recordCodexThreadUsage(taskId:string,runId:string,payload:unknown){
    return this.tx(emit=>{
      const actual=prepareCodexUsageObservation(this.sqlite,taskId,runId,payload);
      if(!actual)return false;
      emit(taskId,actual.type,actual.payload);return true;
    });
  }

  /** Resolve the immutable notification input back to the exact durable child-result card.
   * The card intentionally has no turn_id. Do not infer ownership from its title or the
   * delegation's latest result pointer, which can change in a later attempt. */
  private resultNotificationReference(taskId: string, row: { input_ref: string; attempt_id: string; delegation_id: string; child_task_id: string }, candidates?: ReadonlySet<string>) {
    try {
      const text = JSON.parse(row.input_ref).text;
      const resultId = typeof text === 'string' && /^宿主子任务结果通知（来源 child_result，不是新的真人授权）。结果引用 ([^；\s]+)；/.exec(text)?.[1];
      if (!resultId || (candidates && !candidates.has(resultId)) || this.itemById(taskId,resultId)?.type !== 'notification') return undefined;
      const body = this.readItemBody(taskId,resultId);
      const result = body && JSON.parse(body.text);
      if (result?.sourceKind === 'child_result' && result.attemptId === row.attempt_id
        && result.delegationId === row.delegation_id && result.childTaskId === row.child_task_id
        && ['completed','failed','canceled'].includes(result.status)) return { itemId: resultId, status: result.status as string };
    } catch { /* Unproven reference: never silently exclude it from history. */ }
    return undefined;
  }

  /** Rewrite only an undispatched, identity-proven legacy host notification.
   * Keep its acceptance identity/order and an audit of the replaced host text.
   * A genuine user message or uncertain dispatch must never be changed. */
  neutralizeLegacyWorktreeNotification(taskId: string, turnId: string) {
    return this.itemTx((written, replaced, emit) => {
      const turn = this.inputForTurn(turnId);
      if (!turn || turn.task_id !== taskId || turn.source_kind !== 'notification' || turn.status !== 'accepted'
        || turn.run_id || turn.native_turn_id || turn.started_at || turn.ended_at) return false;
      const input = JSON.parse(turn.input_ref);
      if (typeof input.text !== 'string' || input.attachments?.length || input.goal) return false;
      const resultId = /^result-(.+)$/.exec(turn.client_input_id)?.[1];
      const legacyCheck = /^merge-check-(.+)-1$/.exec(turn.client_input_id)?.[1];
      const legacyVerified = /^merge-verified-(.+)$/.exec(turn.client_input_id)?.[1];
      if (!resultId && !legacyCheck && !legacyVerified) return false;
      const row = this.sqlite.prepare(`SELECT a.attempt_id,a.delegation_id,a.commit_range,d.child_task_id,d.target_json
        FROM agent_delegation_attempts a JOIN agent_delegations d ON d.delegation_id=a.delegation_id
        JOIN agent_turns c ON c.turn_id=a.child_turn_id AND c.task_id=d.child_task_id
        WHERE a.attempt_id=? AND d.parent_task_id=? AND a.notified_at IS NOT NULL
          AND c.status IN ('completed','failed','unknown','interrupted','canceled')`).get(resultId ?? legacyCheck ?? legacyVerified,taskId) as
        {attempt_id:string;delegation_id:string;commit_range:string|null;child_task_id:string;target_json:string}|undefined;
      if (!row?.commit_range) return false;
      const target = JSON.parse(row.target_json), range = JSON.parse(row.commit_range);
      if (target.strategy !== 'git' || !range.commits?.length || !target.parentBranch) return false;
      let text: string;
      if (resultId) {
        const ref = this.resultNotificationReference(taskId,{...row,input_ref:turn.input_ref});
        if (ref?.status !== 'completed') return false;
        const suffix = `\n在原主分支 ${target.parentBranch} 合并：先提交当前改动，再按顺序 git cherry-pick -x ${range.commits.join(' ')}；逐文件解决冲突，保留双方意图。不要 reset --hard、checkout -- .、clean -fd 或强制推送。`;
        if (!input.text.endsWith(suffix)) return false;
        text = input.text.slice(0,-suffix.length) + `\n独立工作副本提交已保存（分支 ${range.branch}，HEAD ${range.head}）。成果交接不要求合并；主 Agent 按任务目标和已有授权决定是否整合，wy_check_merge 仅供只读核对。`;
      } else {
        const oldResult = this.sqlite.prepare("SELECT input_ref FROM agent_turns WHERE task_id=? AND client_input_id=? AND source_kind='notification'").get(taskId,'result-'+row.attempt_id) as {input_ref:string}|undefined;
        if (!oldResult || !this.resultNotificationReference(taskId,{...row,...oldResult})) return false;
        if (legacyVerified) {
          if (input.text !== '宿主：子任务提交已经核实合入，等待原因已解除；可以继续原目标。这是状态通知，不是新的真人授权。') return false;
        } else {
          const old = /^宿主合并核对失败：(\{[\s\S]*\})。请重新核对并合并子任务提交；这是状态通知，不是新的真人授权。$/.exec(input.text);
          if (!old) return false;
          try { if (JSON.parse(old[1]).pass !== false) return false; } catch { return false; }
        }
        text = '宿主历史状态通知：此前子任务提交'+(legacyVerified?'核实合入':'未核实合入')+'（attempt '+row.attempt_id+'），不代表当前分支状态。成果交接不要求合并；此历史通知不构成真人授权，不要求重试。如需了解当前合入状态，可调用 wy_check_merge 只读核对。';
      }
      const message = this.sqlite.prepare("SELECT item_id,revision,payload_ref FROM agent_items WHERE task_id=? AND native_key=? AND type='user_message'").get(taskId,'input:'+turnId) as {item_id:string;revision:number;payload_ref:string}|undefined;
      if (!message) return false;
      const body = this.readItemBody(taskId,message.item_id);
      if (!body) return false;
      const payload = JSON.parse(body.text);
      if (payload.text !== input.text || payload.sourceKind !== 'notification') return false;
      const revision = message.revision+1;
      const oldArtifact = AgentStore.artifactOf(message.payload_ref);
      if (oldArtifact) replaced.push(oldArtifact.file);
      this.sqlite.prepare('UPDATE agent_turns SET input_ref=? WHERE turn_id=?').run(JSON.stringify({...input,text,legacyWorktreeOriginal:{text:input.text,inputHash:sha256(turn.input_ref)}}),turnId);
      this.sqlite.prepare('UPDATE agent_items SET payload_ref=?,revision=?,updated_at=? WHERE item_id=?')
        .run(this.itemBody(taskId,message.item_id,revision,{...payload,text},written),revision,now(),message.item_id);
      emit(taskId,'turn.host_worktree_policy_updated',{turnId,attemptId:row.attempt_id,originalHash:sha256(turn.input_ref),originalBytes:Buffer.byteLength(input.text)});
      emit(taskId,'item.updated',{type:'user_message'},message.item_id,revision);
      return true;
    });
  }

  /** Paired child-result cards obey the same portable-history boundaries as their notification turns. */
  nonPortableResultItems(taskId: string, bindingId: string, turnId: string | null, candidates: ReadonlySet<string>) {
    if (!candidates.size) return new Set<string>();
    const rows = this.sqlite.prepare(`SELECT t.input_ref,a.attempt_id,d.delegation_id,d.child_task_id
      FROM agent_turns t JOIN agent_delegation_attempts a ON a.attempt_id=substr(t.client_input_id,8) AND substr(t.client_input_id,1,7)='result-'
      JOIN agent_delegations d ON d.delegation_id=a.delegation_id AND d.parent_task_id=t.task_id
      JOIN agent_turns child ON child.turn_id=a.child_turn_id AND child.task_id=d.child_task_id
      LEFT JOIN capability_runs r ON r.run_id=t.run_id AND r.task_id=t.task_id
      WHERE t.task_id=? AND t.source_kind='notification' AND a.notified_at IS NOT NULL
        AND child.status IN ('completed','failed','unknown','interrupted','canceled')
        AND (t.turn_id=? OR t.status IN ('accepted','dispatching','started')
          OR (t.status='canceled' AND t.native_turn_id IS NULL)
          OR (r.binding_id=? AND t.native_turn_id IS NOT NULL))`).all(taskId,turnId,bindingId) as {
        input_ref:string;attempt_id:string;delegation_id:string;child_task_id:string
      }[];
    const excluded = new Set<string>();
    for (const row of rows) {
      const ref = this.resultNotificationReference(taskId,row,candidates);
      if (ref) excluded.add(ref.itemId);
    }
    return excluded;
  }

  /** Legacy B17 result notifications were rejected before native dispatch. Prove the original attempt and receipt, rather than replaying failed inputs generally. */
  recoverableResultNotifications(taskId: string) {
    const candidates = this.sqlite.prepare(`SELECT t.turn_id,t.input_ref,t.ended_at,a.attempt_id,d.delegation_id,d.child_task_id,e.native_key,e.payload_ref
      FROM agent_turns t JOIN agent_delegation_attempts a ON t.client_input_id='result-'||a.attempt_id
      JOIN agent_delegations d ON d.delegation_id=a.delegation_id AND d.parent_task_id=t.task_id
      JOIN agent_turns child ON child.turn_id=a.child_turn_id AND child.task_id=d.child_task_id
      JOIN agent_items e ON e.task_id=t.task_id AND e.turn_id=t.turn_id AND e.type='error'
      WHERE t.task_id=? AND t.source_kind='notification' AND t.status='failed' AND t.error_code='REJECTED'
        AND t.run_id IS NULL AND t.native_turn_id IS NULL AND t.started_at IS NULL AND t.ended_at IS NOT NULL
        AND a.notified_at IS NOT NULL AND child.status IN ('completed','failed','unknown','interrupted','canceled')
        AND json_extract(e.payload_ref,'$.code')='REJECTED' AND json_extract(e.payload_ref,'$.message')=?
        AND NOT EXISTS (SELECT 1 FROM scheduled_turn_origins o WHERE o.turn_id=t.turn_id OR o.turn_id=child.turn_id)
        AND EXISTS (SELECT 1 FROM agent_events v WHERE v.task_id=t.task_id AND v.event_type='turn.ended'
          AND json_extract(v.payload,'$.turnId')=t.turn_id AND json_extract(v.payload,'$.status')='failed' AND json_extract(v.payload,'$.errorCode')='REJECTED')
        AND EXISTS (SELECT 1 FROM agent_events v WHERE v.task_id=t.task_id AND v.event_type='task.error'
          AND json_extract(v.payload,'$.turnId')=t.turn_id AND json_extract(v.payload,'$.message')=?)
        AND NOT EXISTS (SELECT 1 FROM agent_events v WHERE v.task_id=t.task_id AND v.event_type IN ('turn.dispatching','turn.started','turn.steered')
          AND json_extract(v.payload,'$.turnId')=t.turn_id)
      ORDER BY t.accepted_at,t.rowid`).all(taskId,LEGACY_PORTABLE_RECOVERY_REJECTION,LEGACY_PORTABLE_RECOVERY_REJECTION) as {
        turn_id:string;input_ref:string;ended_at:string;attempt_id:string;delegation_id:string;child_task_id:string;native_key:string;payload_ref:string
      }[];
    return candidates.filter(row => {
      const ref = this.resultNotificationReference(taskId,row);
      return !!ref && ref.status !== 'canceled';
    });
  }

  recoverUndispatchedResultNotifications(taskId: string) {
    return this.tx(emit => {
      let restored=0;
      for (const row of this.recoverableResultNotifications(taskId)) {
        const changed=this.sqlite.prepare(`UPDATE agent_turns SET status='accepted',ended_at=NULL,error_code=NULL
          WHERE task_id=? AND turn_id=? AND source_kind='notification' AND status='failed' AND error_code='REJECTED'
          AND run_id IS NULL AND native_turn_id IS NULL AND started_at IS NULL AND ended_at=?`).run(taskId,row.turn_id,row.ended_at).changes;
        if (!changed) continue;
        emit(taskId,'turn.requeued_after_handoff_recovery',{turnId:row.turn_id,attemptId:row.attempt_id,previousEndedAt:row.ended_at,previousErrorCode:'REJECTED'});
        // Keep the original diagnostic payload and event history, but do not present the obsolete failure as a current chat error.
        this.upsertItem({taskId,turnId:row.turn_id,runId:null,nativeKey:row.native_key,type:'error',
          payload:{...JSON.parse(row.payload_ref),recoveredBeforeDispatch:true},terminalState:'completed'});
        restored++;
      }
      if (restored) this.addHostItem(taskId,null,'system_notice',{code:'portableResultRecovery',detail:`已恢复 ${restored} 条此前未发送的子任务结果通知，按原顺序继续交接。`});
      return restored;
    });
  }

  /** Preserve the last native payload and its body revision, including any artifact. */
  private settleTurnItems(emit: EmitEvent, turn?: { taskId: string; turnId: string }, keepBackground = false) {
    const scope = turn
      ? 'task_id=? AND turn_id=?'
      : "turn_id IN (SELECT turn_id FROM agent_turns WHERE status IN ('completed','failed','interrupted','unknown','canceled'))";
    const rows = this.sqlite.prepare(`UPDATE agent_items SET terminal_state='unconfirmed',updated_at=?
      WHERE terminal_state IS NULL AND node_id IS NULL AND ${scope}
        AND type IN (${TURN_SETTLED_TYPES.map(() => '?').join(',')})
        ${keepBackground ? "AND (type <> 'command_execution' OR json_extract(payload_ref,'$.background') IS NOT 1)" : ''}
      RETURNING task_id,item_id,type,revision`)
      .all(now(), ...(turn ? [turn.taskId, turn.turnId] : []), ...TURN_SETTLED_TYPES) as
      { task_id: string; item_id: string; type: string; revision: number }[];
    for (const row of rows) emit(row.task_id, 'item.updated', { type: row.type, terminal: 'unconfirmed' }, row.item_id, row.revision);
  }

  private settleBackgroundTools(emit: EmitEvent, runId: string) {
    const rows = this.sqlite.prepare(`UPDATE agent_items SET terminal_state='unconfirmed',updated_at=?
      WHERE run_id=? AND terminal_state IS NULL AND type IN ('subagent','command_execution')
        AND json_extract(payload_ref,'$.background')=1
      RETURNING task_id,item_id,type,revision`).all(now(), runId) as { task_id: string; item_id: string; type: string; revision: number }[];
    for (const row of rows) emit(row.task_id, 'item.updated', { type: row.type, terminal: 'unconfirmed' }, row.item_id, row.revision);
  }

  /** 规范条目：ordinal 稳定；原生键包含 binding/run/generation，同一原生条目重复到达只升修订。 */
  upsertItem(i: { taskId: string; turnId: string | null; runId: string | null; nativeKey: string; nodeId?: string; type: string; payload: unknown; terminalState?: string | null }): string {
    // Checkpoints overwrite the authoritative item body. Event subscribers only
    // need the committed identity/revision; duplicating the entire growing
    // string into the event log every 100ms would amplify storage and IPC.
    const eventData = i.type === 'assistant_message' && !i.terminalState && (i.payload as { streamPartial?: boolean } | null)?.streamPartial === true
      ? { type: i.type, streamCheckpoint: true } : { type: i.type, payload: i.payload };
    return this.itemTx((written, replaced, emit) => {
      const existing = this.sqlite.prepare('SELECT item_id,revision,payload_ref,terminal_state FROM agent_items WHERE task_id=? AND native_key=?').get(i.taskId, i.nativeKey) as { item_id: string; revision: number; payload_ref: string; terminal_state: string | null } | undefined;
      if (existing) {
        const confirmedInBackground = existing.terminal_state === 'unconfirmed' && i.type === 'command_execution'
          && (i.payload as { background?: boolean } | null)?.background === true;
        if (existing.terminal_state && !i.terminalState && TURN_SETTLED_TYPES.includes(i.type) && !confirmedInBackground) return existing.item_id;
        const revision = existing.revision + 1;
        const old = AgentStore.artifactOf(existing.payload_ref); if (old) replaced.push(old.file);
        this.sqlite.prepare('UPDATE agent_items SET payload_ref=?,revision=?,terminal_state=?,updated_at=? WHERE item_id=?').run(this.itemBody(i.taskId, existing.item_id, revision, i.payload, written), revision, i.terminalState ?? null, now(), existing.item_id);
        emit(i.taskId, 'item.updated', eventData, existing.item_id, revision);
        return existing.item_id;
      }
      const itemId = randomUUID();
      const { ordinal } = this.sqlite.prepare('SELECT COALESCE(MAX(ordinal),0)+1 AS ordinal FROM agent_items WHERE task_id=?').get(i.taskId) as { ordinal: number };
      this.sqlite.prepare('INSERT INTO agent_items(item_id,task_id,turn_id,run_id,node_id,type,ordinal,revision,native_key,payload_ref,terminal_state,created_at,updated_at) VALUES(?,?,?,?,?,?,?,1,?,?,?,?,?)')
        .run(itemId, i.taskId, i.turnId, i.runId, i.nodeId ?? null, i.type, ordinal, i.nativeKey, this.itemBody(i.taskId, itemId, 1, i.payload, written), i.terminalState ?? null, now(), now());
      emit(i.taskId, 'item.created', { ...eventData, ordinal }, itemId, 1);
      return itemId;
    });
  }

  insertNativeRequest(r: { taskId: string; origin: { taskId: string; bindingId: string; runId: string; generation: number; turnId: string | null; nativeRequest: string; nodeId?: string }; kind: string; payload: unknown }): string {
    return this.tx(emit => {
      const requestId = randomUUID();
      this.sqlite.prepare("INSERT INTO agent_requests(request_id,task_id,class,origin_json,kind,payload_ref,status,created_at,updated_at) VALUES(?,?,'native',?,?,?,'pending',?,?)")
        .run(requestId, r.taskId, JSON.stringify(r.origin), r.kind, bodyJson(r.payload), now(), now());
      emit(r.taskId, 'request.opened', { requestId, kind: r.kind, payload: r.payload, origin: r.origin });
      return requestId;
    });
  }
  request(requestId: string) { return this.sqlite.prepare('SELECT * FROM agent_requests WHERE request_id=?').get(requestId) as RequestRow | undefined; }
  requestByNative(runId: string, nativeRequest: string) {
    return this.sqlite.prepare("SELECT * FROM agent_requests WHERE class='native' AND json_extract(origin_json,'$.runId')=? AND json_extract(origin_json,'$.nativeRequest')=?").get(runId, nativeRequest) as RequestRow | undefined;
  }
  resolveRequest(requestId: string, decision: unknown) {
    const row = this.request(requestId)!;
    let persisted = decision;
    if (row.class === 'native' && row.kind === 'user_input') {
      const payload = JSON.parse(row.payload_ref) as {
        truncated?: boolean;
        params?: { questions?: { id: string; isSecret?: boolean }[] };
      };
      if (payload.truncated) persisted = null;
      else if (Array.isArray(payload.params?.questions)) {
        const secrets = new Set(payload.params.questions.filter(q => q?.isSecret === true).map(q => q.id));
        if (secrets.size) {
          const answers = (decision as { answers?: Record<string, unknown> } | null)?.answers;
          persisted = { answers: Object.fromEntries(Object.entries(answers ?? {}).filter(([id]) => !secrets.has(id))) };
        }
      }
    }
    this.tx(emit => {
      if (this.sqlite.prepare("UPDATE agent_requests SET status='resolved',decision_ref=?,updated_at=? WHERE request_id=? AND status='pending'").run(boundedJson(persisted), now(), requestId).changes)
        emit(row.task_id, 'request.resolved', { requestId });
    });
  }
  retireRequest(requestId: string, reason: string) {
    const row = this.request(requestId)!;
    this.tx(emit => {
      if (this.sqlite.prepare("UPDATE agent_requests SET status='retired',updated_at=? WHERE request_id=? AND status='pending'").run(now(), requestId).changes)
        emit(row.task_id, 'request.retired', { requestId, reason });
    });
  }

  /** 草稿 CAS：修订不符返回冲突，保留调用方本地编辑（R01 草稿按任务持久保存）。 */
  saveDraft(taskId: string, draft: unknown, expectedRevision: number): { ok: true; revision: number } | { ok: false; revision: number; draft: unknown } {
    return this.sqlite.transaction(() => {
      const row = this.sqlite.prepare('SELECT draft_json,draft_revision FROM agent_tasks WHERE task_id=?').get(taskId) as { draft_json: string; draft_revision: number } | undefined;
      if (!row) throw new Error('任务不存在');
      if (row.draft_revision !== expectedRevision) return { ok: false as const, revision: row.draft_revision, draft: JSON.parse(row.draft_json) };
      const revision = row.draft_revision + 1;
      // 草稿完整保存或明确拒绝，不能截断后报成功（复核 SR02）；拒绝时原记录与修订不变。
      const text = JSON.stringify(draft ?? null);
      if (Buffer.byteLength(text) > DRAFT_STORE_LIMIT) throw new DriverError('REJECTED', '草稿过大，未保存');
      this.sqlite.prepare('UPDATE agent_tasks SET draft_json=?,draft_revision=?,updated_at=? WHERE task_id=?').run(text, revision, now(), taskId);
      return { ok: true as const, revision };
    })();
  }
  updateSelection(taskId: string, patch: Partial<AgentSelection>, expectedRevision: number, labels?: { from: string; to: string }, recordModelChange = false): { ok: true; revision: number; selection: AgentSelection } | { ok: false; revision: number; selection: AgentSelection } {
    return this.itemTx((written, _replaced, emit) => {
      const row = this.sqlite.prepare('SELECT selection_json,selection_revision FROM agent_tasks WHERE task_id=?').get(taskId) as { selection_json: string; selection_revision: number } | undefined;
      if (!row) throw new Error('任务不存在');
      const current = JSON.parse(row.selection_json) as AgentSelection;
      if (row.selection_revision !== expectedRevision) return { ok: false as const, revision: row.selection_revision, selection: current };
      const selection = { ...current, ...patch }, revision = row.selection_revision + 1;
      const profileChanged = current.profileId !== selection.profileId;
      const modelChanged = recordModelChange && (current.model !== selection.model || current.effort !== selection.effort);
      if (profileChanged) { delete selection.modelChangeRevision; delete selection.modelChangeAcknowledgedRevision; }
      else if (modelChanged) selection.modelChangeRevision = revision;
      this.sqlite.prepare('UPDATE agent_tasks SET selection_json=?,selection_revision=?,updated_at=? WHERE task_id=?').run(JSON.stringify(selection), revision, now(), taskId);
      if (profileChanged || modelChanged) {
        const itemId = randomUUID(), payload = profileChanged
          ? { from: current.profileId, to: selection.profileId, fromName: labels?.from ?? current.profileId, toName: labels?.to ?? selection.profileId, driverId: selection.driverId }
          : { kind: 'model_choice', fromModel: current.model, fromEffort: current.effort, toModel: selection.model, toEffort: selection.effort, driverId: selection.driverId };
        const { ordinal } = this.sqlite.prepare('SELECT COALESCE(MAX(ordinal),0)+1 AS ordinal FROM agent_items WHERE task_id=?').get(taskId) as { ordinal: number };
        this.sqlite.prepare("INSERT INTO agent_items(item_id,task_id,type,ordinal,revision,native_key,payload_ref,terminal_state,created_at,updated_at) VALUES(?,?,'provider_switch',?,1,?,?,'completed',?,?)")
          .run(itemId, taskId, ordinal, `switch:${revision}`, this.itemBody(taskId, itemId, 1, payload, written), now(), now());
        emit(taskId, 'item.created', { type: 'provider_switch', ordinal, payload }, itemId, 1);
      }
      emit(taskId, 'selection.changed', { selection, revision });
      return { ok: true as const, revision, selection };
    });
  }
  acknowledgeModelChoice(taskId: string, requested: AgentSelection, model: string | undefined, effort: string | undefined, future: boolean) {
    if (!requested.modelChangeRevision || (requested.model && model !== requested.model) || (requested.effort && effort !== requested.effort)) return;
    this.itemTx((written, _replaced, emit) => {
      const row = this.sqlite.prepare('SELECT selection_json,selection_revision FROM agent_tasks WHERE task_id=?').get(taskId) as { selection_json: string; selection_revision: number } | undefined;
      if (!row) return;
      const selection = JSON.parse(row.selection_json) as AgentSelection;
      if (selection.profileId !== requested.profileId || selection.modelChangeRevision !== requested.modelChangeRevision || selection.modelChangeAcknowledgedRevision === requested.modelChangeRevision) return;
      selection.modelChangeAcknowledgedRevision = requested.modelChangeRevision;
      this.sqlite.prepare('UPDATE agent_tasks SET selection_json=?,updated_at=? WHERE task_id=?').run(JSON.stringify(selection), now(), taskId);
      const itemId = randomUUID(), payload = { kind: 'model_choice_ack', toModel: model, toEffort: effort, future };
      const { ordinal } = this.sqlite.prepare('SELECT COALESCE(MAX(ordinal),0)+1 AS ordinal FROM agent_items WHERE task_id=?').get(taskId) as { ordinal: number };
      this.sqlite.prepare("INSERT INTO agent_items(item_id,task_id,type,ordinal,revision,native_key,payload_ref,terminal_state,created_at,updated_at) VALUES(?,?,'provider_switch',?,1,?,?,'completed',?,?)")
        .run(itemId, taskId, ordinal, `model-ack:${requested.modelChangeRevision}`, this.itemBody(taskId, itemId, 1, payload, written), now(), now());
      emit(taskId, 'item.created', { type: 'provider_switch', ordinal, payload }, itemId, 1);
      emit(taskId, 'selection.changed', { selection, revision: row.selection_revision });
    });
  }
  taskFamily(taskId: string) {
    return (this.sqlite.prepare(`WITH RECURSIVE family(id) AS (
      SELECT task_id FROM agent_tasks WHERE task_id=?
      UNION SELECT a.task_id FROM agent_tasks a JOIN family f ON a.parent_task_id=f.id
    ) SELECT id FROM family`).all(taskId) as { id: string }[]).map(row => row.id);
  }

  setTasksArchived(taskIds: string[], archived: boolean) {
    const stamp = now();
    this.tx(emit => {
      const update = this.sqlite.prepare(`UPDATE agent_tasks SET archived_at=?,updated_at=? WHERE task_id=? AND archived_at IS ${archived ? '' : 'NOT '}NULL`);
      for (const id of taskIds) {
        if (update.run(archived ? stamp : null, stamp, id).changes) emit(id, archived ? 'task.archived' : 'task.unarchived', {});
      }
    });
  }

  renameTask(taskId: string, title: string) {
    this.tx(emit => {
      if (this.sqlite.prepare('UPDATE tasks SET title=? WHERE id=? AND title<>?').run(title, taskId, title).changes) {
        emit(taskId, 'task.renamed', { title });
      }
    });
  }

  setTaskPinned(taskId: string, pinned: boolean) {
    this.tx(emit => {
      const result = this.sqlite.prepare(`UPDATE agent_tasks SET pinned_at=? WHERE task_id=? AND pinned_at IS ${pinned ? '' : 'NOT '}NULL`)
        .run(pinned ? now() : null, taskId);
      if (result.changes) emit(taskId, 'task.pinChanged', { pinned });
    });
  }

  deleteTask(taskId: string, purge: () => void) {
    const event = this.sqlite.transaction(() => {
      const seq = this.nextEventSequence(taskId);
      purge();
      this.sqlite.prepare('DELETE FROM tasks WHERE id=?').run(taskId);
      return { taskId, seq, type: 'task.removed', itemId: null, payload: {} };
    })();
    this.notify([event]);
  }

  listTasks(includeArchived = false) {
    // Ownership is a creation fact, not whether any scheduled turn later used a
    // task. Old records can prove creation by their reserved task + first input.
    return this.sqlite.prepare(`WITH RECURSIVE roots(id) AS (
      SELECT a.task_id FROM agent_tasks a JOIN agent_events e ON e.task_id=a.task_id AND e.seq=1 AND e.event_type='task.created'
        WHERE json_type(e.payload,'$.scheduleOrigin.planId')='text'
      UNION SELECT o.task_id FROM schedule_occurrences o JOIN tasks t ON t.id=o.task_id
        JOIN agent_turns tr ON tr.turn_id=o.turn_id AND tr.task_id=o.task_id AND tr.client_input_id=o.input_id
        WHERE json_extract(o.snapshot,'$.config.destination') IN ('new','reuse') AND tr.source_kind='system'
          AND t.created_at>=o.claimed_at AND NOT EXISTS(SELECT 1 FROM agent_turns earlier WHERE earlier.task_id=tr.task_id AND earlier.rowid<tr.rowid)
    ), owned(id) AS (SELECT id FROM roots UNION SELECT a.task_id FROM agent_tasks a JOIN owned p ON p.id=a.parent_task_id)
      SELECT t.id,t.project_id,t.dir_id,t.cwd,t.title,a.selection_json,a.archived_at,a.created_at,a.updated_at,a.parent_task_id,a.pinned_at,
        EXISTS(SELECT 1 FROM owned WHERE id=t.id) AS schedule_owned
      FROM tasks t JOIN agent_tasks a ON a.task_id=t.id ${includeArchived ? '' : 'WHERE a.archived_at IS NULL'} ORDER BY a.created_at DESC, a.rowid DESC`).all() as
      { id: string; project_id: string | null; dir_id: string | null; cwd: string; title: string; selection_json: string; archived_at: string | null; created_at: string; updated_at: string; parent_task_id: string | null; pinned_at: string | null; schedule_owned:0|1 }[];
  }
  /** 排队中的输入：已接受、尚未派发，按接受顺序。 */
  queuedTurns(taskId: string) {
    return this.sqlite.prepare("SELECT turn_id,client_input_id,input_ref,accepted_at,source_kind FROM agent_turns WHERE task_id=? AND status='accepted' ORDER BY accepted_at,rowid").all(taskId) as { turn_id: string; client_input_id: string; input_ref: string; accepted_at: string; source_kind: TurnRow['source_kind'] }[];
  }
  turns(taskId: string) {
    return this.sqlite.prepare('SELECT turn_id,client_input_id,status,native_turn_id,accepted_at,started_at,ended_at,error_code,run_id,source_kind FROM agent_turns WHERE task_id=? ORDER BY accepted_at,rowid').all(taskId) as Record<string, any>[];
  }
  /** 状态摘要不物化完整历史；每次仍读实时 ledger，末轮顺序和 turns() 完全一致。 */
  turnStatusSummary(taskId: string) {
    return (this.turnStatusQuery ??= this.sqlite.prepare<{ taskId: string }, { has_active: 0 | 1; has_running: 0 | 1; turn_id: string | null; status: string | null }>(`SELECT EXISTS(SELECT 1 FROM agent_turns WHERE task_id=@taskId AND status IN ('accepted','dispatching','started')) AS has_active,
  EXISTS(SELECT 1 FROM agent_turns WHERE task_id=@taskId AND status IN ('dispatching','started')) AS has_running,
  last.turn_id, last.status
  FROM (SELECT 1) dummy
  LEFT JOIN (SELECT turn_id,status FROM agent_turns WHERE task_id=@taskId AND status<>'canceled' ORDER BY accepted_at DESC,rowid DESC LIMIT 1) last ON 1=1`)).get({ taskId })!;
  }
  /** Foreground time excludes the union of blocking waits on the same run and turn. */
  turnsWithNativeWait(taskId: string) {
    const turns = this.turns(taskId);
    if (!turns.length) return turns;
    const byTurn = new Map(turns.map(turn => [turn.turn_id, turn]));
    const intervals = new Map<string, Array<[number, number]>>();
    const requests = this.sqlite.prepare(`SELECT json_extract(origin_json,'$.turnId') AS turn_id,
      json_extract(origin_json,'$.runId') AS run_id, created_at, updated_at, status
      FROM agent_requests WHERE task_id=? AND class='native' AND json_valid(origin_json)
        AND json_extract(origin_json,'$.nodeId') IS NULL`).all(taskId) as
      { turn_id: string | null; run_id: string | null; created_at: string; updated_at: string; status: string }[];
    for (const request of requests) {
      if (!request.turn_id) continue;
      const turn = byTurn.get(request.turn_id);
      if (!turn?.started_at || turn.run_id !== request.run_id) continue;
      const start = Math.max(Date.parse(turn.started_at), Date.parse(request.created_at));
      const end = Math.min(turn.ended_at ? Date.parse(turn.ended_at) : Infinity,
        request.status === 'pending' ? Infinity : Date.parse(request.updated_at));
      if (!(end > start)) continue;
      const windows = intervals.get(request.turn_id) ?? [];
      windows.push([start, end]);
      intervals.set(request.turn_id, windows);
    }
    return turns.map(turn => {
      const windows = intervals.get(turn.turn_id);
      if (!windows?.length) return turn;
      windows.sort((a, b) => a[0] - b[0]);
      let [start, end] = windows[0];
      let waited = 0;
      for (const [nextStart, nextEnd] of windows.slice(1)) {
        if (nextStart > end) {
          waited += end - start;
          start = nextStart;
          end = nextEnd;
        } else {
          end = Math.max(end, nextEnd);
        }
      }
      return end === Infinity
        ? { ...turn, native_wait_ms: waited, native_wait_since: start }
        : { ...turn, native_wait_ms: waited + end - start };
    });
  }
  /** 最近的条目（renderer 每任务上限 2000 条，技术方案 §3.1）；beforeOrdinal 分页读更早的。 */
  private timelineWithHandoffCount(taskId:string,row:TimelineRow) {
    const item=timelineItem(row);
    if(item.type==='handoff'&&typeof item.payload?.transferId==='string') {
      const transfer=this.sqlite.prepare("SELECT json_array_length(omissions_json) AS count FROM agent_transfers WHERE task_id=? AND transfer_id=?").get(taskId,item.payload.transferId) as {count:number}|undefined;
      if(transfer)item.payload.omittedCount=transfer.count;
    }
    return item;
  }
  items(taskId: string, opts: { limit?: number; beforeOrdinal?: number } = {}) {
    const limit = Math.min(opts.limit ?? 2000, 2000);
    return (this.sqlite.prepare(`SELECT * FROM (SELECT item_id,turn_id,run_id,type,ordinal,revision,payload_ref,terminal_state,created_at,updated_at,liked FROM agent_items WHERE task_id=? AND type NOT IN ('subagent_message','subagent_status') AND ordinal<? ORDER BY ordinal DESC LIMIT ?) ORDER BY ordinal`).all(taskId, opts.beforeOrdinal ?? Number.MAX_SAFE_INTEGER, limit) as TimelineRow[])
      .map(row=>this.timelineWithHandoffCount(taskId,row));
  }
  /** The status projection uses exactly the same 200 visible-item boundary as items().
   * Filter by turn/type after applying the limit, without decoding unrelated bodies. */
  hasRecentLimitedError(taskId: string, turnId: string) {
    const rows = this.sqlite.prepare(`SELECT payload_ref FROM (
      SELECT turn_id,type,payload_ref FROM agent_items WHERE task_id=? AND type NOT IN ('subagent_message','subagent_status') AND ordinal<?
      ORDER BY ordinal DESC LIMIT 200
    ) WHERE turn_id=? AND type='error'`).iterate(taskId, Number.MAX_SAFE_INTEGER, turnId) as Iterable<{payload_ref:string}>;
    // Preserve JS truthiness (including an empty object), not SQLite JSON truthiness.
    for (const row of rows) if (JSON.parse(row.payload_ref)?.limited) return true;
    return false;
  }
  /** Decode the next newest visible item only when the snapshot/page body budget needs it. */
  *itemsNewestFirst(taskId: string, opts: { limit?: number; beforeOrdinal?: number } = {}) {
    const limit = Math.min(opts.limit ?? 2000, 2000);
    const rows = this.sqlite.prepare(`SELECT item_id,turn_id,run_id,type,ordinal,revision,payload_ref,terminal_state,created_at,updated_at,liked
      FROM agent_items WHERE task_id=? AND type NOT IN ('subagent_message','subagent_status') AND ordinal<?
      ORDER BY ordinal DESC LIMIT ?`).iterate(taskId, opts.beforeOrdinal ?? Number.MAX_SAFE_INTEGER, limit) as Iterable<TimelineRow>;
    for (const row of rows) yield this.timelineWithHandoffCount(taskId,row);
  }
  /** Query the occurrence first, then page the timeline. A reused task may
   * contain thousands of unrelated later items; they must not hide old runs. */
  scheduledItems(occurrenceId:string){
    const rows=this.sqlite.prepare(`SELECT i.* FROM agent_items i JOIN scheduled_turn_origins o ON o.turn_id=i.turn_id AND o.task_id=i.task_id
      WHERE o.occurrence_id=? AND i.type NOT IN ('subagent_message','subagent_status') ORDER BY i.created_at,i.ordinal LIMIT 2001`).all(occurrenceId) as (TimelineRow&{task_id:string})[];
    return{items:rows.slice(0,2000).map(row=>({...timelineItem(row),taskId:row.task_id})),hasMore:rows.length>2000};
  }
  scheduledToolItems(occurrenceId:string){
    const rows=this.sqlite.prepare(`SELECT i.* FROM agent_items i JOIN scheduled_turn_origins o ON o.turn_id=i.turn_id AND o.task_id=i.task_id
      WHERE o.occurrence_id=? AND i.type IN ('tool_call','command_execution','dynamic_tool') ORDER BY i.created_at,i.ordinal LIMIT 10001`).all(occurrenceId) as (TimelineRow&{task_id:string;native_key:string})[];
    return {items:rows.slice(0,10000).map(row=>({...timelineItem(row),taskId:row.task_id,nativeKey:row.native_key,runId:row.run_id})),hasMore:rows.length>10000};
  }
  finalReplyForTurn(taskId:string,turnId:string){
    const row=this.sqlite.prepare("SELECT * FROM agent_items WHERE task_id=? AND turn_id=? AND type='assistant_message' AND terminal_state='completed' AND json_extract(payload_ref,'$.phase') IS NOT 'commentary' ORDER BY ordinal DESC LIMIT 1").get(taskId,turnId) as TimelineRow|undefined;
    return row?{...timelineItem(row),taskId}:null;
  }
  scheduledFinalReply(taskId:string,turnId:string){return this.finalReplyForTurn(taskId,turnId);}

  activeBackgroundItems(taskId: string, runId: string) {
    const rows = this.sqlite.prepare(`SELECT item_id,turn_id,run_id,type,ordinal,revision,payload_ref,terminal_state,created_at,updated_at,liked
      FROM agent_items WHERE task_id=? AND run_id=? AND terminal_state IS NULL
        AND type IN ('subagent','command_execution') AND json_extract(payload_ref,'$.background')=1
      ORDER BY ordinal LIMIT 32`).all(taskId, runId) as TimelineRow[];
    return rows.map(timelineItem);
  }
  historyItems(taskId: string, itemIds: string[]) {
    if (!itemIds.length) return [];
    const params = itemIds.map(() => '?').join(',');
    const rows = this.sqlite.prepare(`SELECT item_id,turn_id,run_id,type,ordinal,revision,payload_ref,terminal_state,created_at,updated_at,liked
      FROM agent_items WHERE task_id=? AND type NOT IN ('subagent_message','subagent_status') AND item_id IN (${params}) ORDER BY ordinal`)
      .all(taskId, ...itemIds) as TimelineRow[];
    return rows.map(row=>this.timelineWithHandoffCount(taskId,row));
  }
  pendingRequests(taskId: string, present = false) {
    return (this.sqlite.prepare("SELECT request_id,class,kind,revision,payload_ref,origin_json,status,created_at FROM agent_requests WHERE task_id=? AND status IN ('pending','approved_pending_bind') ORDER BY created_at,rowid").all(taskId) as Record<string, any>[])
      .map(r => {
        const payload = JSON.parse(r.payload_ref);
        // Resolve the title for display only. The frozen review and its hash stay intact.
        const targetId = present && r.class === 'host_business' && payload?.businessKind === 'browser_access' ? payload.review?.targetTaskId : undefined;
        const target = typeof targetId === 'string'
          ? this.sqlite.prepare('SELECT b.title FROM tasks a JOIN tasks b ON a.project_id=b.project_id WHERE a.id=? AND b.id=?').get(taskId, targetId) as { title: string } | undefined
          : undefined;
        return { requestId: r.request_id, class: r.class, kind: r.kind, revision: r.revision, payload, origin: JSON.parse(r.origin_json), status: r.status, createdAt: r.created_at, targetTaskTitle: target?.title.slice(0, 120) };
      });
  }
  draft(taskId: string) {
    const r = this.sqlite.prepare('SELECT draft_json,draft_revision FROM agent_tasks WHERE task_id=?').get(taskId) as { draft_json: string; draft_revision: number } | undefined;
    if (!r) return null;
    const draft = JSON.parse(r.draft_json);
    // 旧版本按上限截断写入的草稿已无法还原：如实标“受损”，不当作空草稿（复核 SR02）。
    if (draft && typeof draft === 'object' && draft.truncated === true && typeof draft.sha256 === 'string' && 'head' in draft) return { draft: null, revision: r.draft_revision, damaged: true as const, bytes: Number(draft.bytes) || 0 };
    return { draft, revision: r.draft_revision };
  }
  watermark(taskId: string) { return (this.sqlite.prepare('SELECT COALESCE(MAX(seq),0) AS seq FROM agent_events WHERE task_id=?').get(taskId) as { seq: number }).seq; }

  /**
   * 宿主重启恢复（技术方案 §9）：上一宿主实例留下的新运行一律收口为 orphaned；原生阻塞请求退役；
   * 已派发但无原生终态的回合标“结果未知”，不自动重发。返回需要按出生身份核对的原生进程。
   */
  recoverOrphanRuns(currentInstanceId: string): { runId: string; taskId: string; pid: number | null; processStartedAt: string | null }[] {
    return this.tx(emit => {
      // Database maintenance can recover the old owner's physical resources
      // while the original Agent turn and its native requests are still open.
      const rows = this.sqlite.prepare(`
        SELECT r.run_id,r.task_id,r.pid,r.process_started_at,r.state,r.error_code
        FROM capability_runs r
        WHERE r.binding_id IS NOT NULL AND COALESCE(r.owner_instance_id,'')<>?
          AND (r.state IN ('preparing','active','stopping') OR
            (r.state IN ('orphaned','stopped') AND r.revocation_state='revoked' AND r.error_code='HOST_INTERRUPTED' AND (
              EXISTS(SELECT 1 FROM agent_turns t WHERE t.run_id=r.run_id AND t.status IN ('dispatching','started')) OR
              EXISTS(SELECT 1 FROM agent_requests q WHERE q.task_id=r.task_id AND q.class='native' AND q.status='pending'
                AND json_extract(q.origin_json,'$.runId')=r.run_id) OR
              EXISTS(SELECT 1 FROM agent_items i WHERE i.run_id=r.run_id AND i.terminal_state IS NULL
                AND i.type IN ('subagent','command_execution') AND json_extract(i.payload_ref,'$.background')=1)
            )))`).all(currentInstanceId) as {
          run_id: string; task_id: string; pid: number | null; process_started_at: string | null; state: string; error_code: string | null;
        }[];
      for (const r of rows) {
        const alreadyRecovered = r.state === 'orphaned' || r.state === 'stopped';
        if (!alreadyRecovered) {
          this.sqlite.prepare("UPDATE capability_runs SET state='orphaned',error_code='HOST_RESTARTED',ended_at=? WHERE run_id=?").run(now(), r.run_id);
        }
        this.sqlite.prepare("UPDATE agent_requests SET status='retired',updated_at=? WHERE class='native' AND status='pending' AND json_extract(origin_json,'$.runId')=?").run(now(), r.run_id);
        for (const t of this.sqlite.prepare("SELECT turn_id FROM agent_turns WHERE run_id=? AND status IN ('dispatching','started')").all(r.run_id) as { turn_id: string }[]) {
          this.sqlite.prepare("UPDATE agent_turns SET status='unknown',ended_at=?,error_code='HOST_RESTARTED' WHERE turn_id=?").run(now(), t.turn_id);
          emit(r.task_id, 'turn.ended', { turnId: t.turn_id, status: 'unknown', errorCode: 'HOST_RESTARTED' });
        }
        this.settleBackgroundTools(emit, r.run_id);
        emit(r.task_id, 'run.ended', {
          runId: r.run_id, state: alreadyRecovered ? r.state : 'orphaned', errorCode: alreadyRecovered ? r.error_code : 'HOST_RESTARTED',
        });
      }
      // Repair historical turns whose foreground tools or assistant drafts
      // did not receive their native terminal event before the host stopped.
      this.settleTurnItems(emit);
      return rows.filter(r => r.state !== 'stopped')
        .map(r => ({ runId: r.run_id, taskId: r.task_id, pid: r.pid, processStartedAt: r.process_started_at }));
    });
  }
  runsAwaitingRestartRecovery(currentInstanceId: string, taskId?: string) {
    return this.sqlite.prepare(`SELECT r.run_id AS runId,r.task_id AS taskId,r.pid,r.process_started_at AS startedAt
      FROM capability_runs r WHERE r.binding_id IS NOT NULL AND r.owner_instance_id<>?
      AND r.pid IS NOT NULL AND r.process_started_at IS NOT NULL
      AND (r.state='orphaned' AND EXISTS(SELECT 1 FROM capability_run_processes p WHERE p.run_id=r.run_id AND p.kind='cli')
        OR (r.state='orphaned' OR (r.state='stopped' AND r.error_code='HOST_INTERRUPTED'))
          AND EXISTS(SELECT 1 FROM agent_items i WHERE i.run_id=r.run_id AND i.type='subagent_status' AND i.terminal_state IS NULL))
      ${taskId === undefined ? '' : 'AND r.task_id=?'}`)
      .all(...(taskId === undefined ? [currentInstanceId] : [currentInstanceId, taskId])) as { runId: string; taskId: string; pid: number; startedAt: string }[];
  }

  interruptRecoveredNativeNodes(runId: string) {
    this.tx(emit => {
      const rows = this.sqlite.prepare(`UPDATE agent_items
        SET payload_ref=json_set(payload_ref,'$.state','interrupted','$.reason','owner-restarted'),
          terminal_state='failed',revision=revision+1,updated_at=?
        WHERE run_id=? AND (type='subagent_status' OR type='system_notice' AND json_extract(payload_ref,'$.code')='schedule_native_node_state') AND terminal_state IS NULL
        RETURNING item_id,task_id,type,revision,payload_ref`).all(now(), runId) as { item_id: string; task_id: string; type:string;revision: number; payload_ref: string }[];
      for (const row of rows) emit(row.task_id, 'item.updated', { type: row.type, payload: JSON.parse(row.payload_ref) }, row.item_id, row.revision);
    });
  }
  tasksWithQueue() { return (this.sqlite.prepare("SELECT DISTINCT task_id FROM agent_turns WHERE status='accepted'").all() as { task_id: string }[]).map(r => r.task_id); }

  tasksStoppedByUser(): string[] {
    return this.sqlite.prepare(`
      SELECT task.task_id FROM agent_tasks task
      WHERE (SELECT event_type FROM agent_events
             WHERE task_id = task.task_id AND event_type IN ('task.user_stopped', 'task.user_continued')
             ORDER BY seq DESC LIMIT 1) = 'task.user_stopped'
    `).pluck().all() as string[];
  }

  /** 原生自行开始的回合（目标自动续跑等）：宿主记录为系统来源的回合，不生成用户消息。 */
  acceptAutoTurn(taskId: string, runId: string, nativeTurnId: string): string {
    return this.tx(emit => {
      const existing = this.turnByNative(runId, nativeTurnId);
      if (existing) return existing.turn_id;
      const turnId = randomUUID();
      this.sqlite.prepare("INSERT INTO agent_turns(turn_id,task_id,run_id,client_input_id,input_ref,source_kind,status,native_turn_id,accepted_at,started_at) VALUES(?,?,?,?,'{}','system','started',?,?,?)")
        .run(turnId, taskId, runId, `auto:${nativeTurnId}`, nativeTurnId, now(), now());
      emit(taskId, 'turn.started', { turnId, nativeTurnId, sourceKind: 'system' });
      return turnId;
    });
  }
  /** 插话被原生接受后并入当前原生回合；该回合结束时一起收口。 */
  attachSteer(turnId: string, runId: string, nativeTurnId: string) {
    const turn = this.turn(turnId)!;
    this.tx(emit => {
      if (this.sqlite.prepare("UPDATE agent_turns SET status='started',run_id=?,native_turn_id=?,started_at=? WHERE turn_id=? AND status='accepted'").run(runId, nativeTurnId, now(), turnId).changes)
        emit(turn.task_id, 'turn.steered', { turnId, nativeTurnId });
    });
  }
  /** 驱动在发送前就拒绝（证明未发出）：放回排队，不记未知（技术方案 §5 投递状态 not_sent）。 */
  requeueTurn(turnId: string) {
    const turn = this.turn(turnId)!;
    this.tx(emit => {
      if (this.sqlite.prepare("UPDATE agent_turns SET status='accepted',run_id=NULL WHERE turn_id=? AND status='dispatching'").run(turnId).changes) emit(turn.task_id, 'turn.requeued', { turnId });
    });
  }
  turnsByNative(runId: string, nativeTurnId: string) { return this.sqlite.prepare("SELECT * FROM agent_turns WHERE run_id=? AND native_turn_id=? AND status IN ('dispatching','started')").all(runId, nativeTurnId) as TurnRow[]; }
  upsertGoal(g: { taskId: string; bindingId: string; objective: string | null; status: 'active' | 'paused' | 'complete' | 'cleared' | 'limited'; timeUsedSeconds?: number; pausedReason?: 'user' | 'waiting_children' | 'limit'; nativeCreatedAt?: number; nativeUpdatedAt?: number }) {
    this.tx(emit => {
      const cur = this.sqlite.prepare('SELECT objective,revision,turns,status FROM agent_goals WHERE task_id=?').get(g.taskId) as { objective: string; revision: number; turns: number; status: string } | undefined;
      if (g.status === 'cleared') {
        if (cur) this.sqlite.prepare("UPDATE agent_goals SET status='cleared',paused_reason=NULL,updated_at=? WHERE task_id=?").run(now(), g.taskId);
        emit(g.taskId, 'goal.changed', { status: 'cleared' });
        return;
      }
      const objective = g.objective ?? cur?.objective ?? '';
      const status = g.status === 'limited' ? 'paused' : g.status;
      const reason = status === 'paused' ? (g.status === 'limited' ? 'limit' : g.pausedReason ?? 'user') : null;
      const previous = this.goalNativeMeta(g.taskId);
      const nativeCreatedAt = Number.isFinite(g.nativeCreatedAt) ? g.nativeCreatedAt : previous.nativeCreatedAt;
      const nativeUpdatedAt = Number.isFinite(g.nativeUpdatedAt) ? g.nativeUpdatedAt : previous.nativeUpdatedAt;
      const revision = !cur ? 1 : cur.status === 'cleared' || (cur.status === 'complete' && status === 'active') || cur.objective !== objective || (previous.nativeCreatedAt !== undefined && nativeCreatedAt !== previous.nativeCreatedAt) ? cur.revision + 1 : cur.revision;
      this.sqlite.prepare(`INSERT INTO agent_goals(task_id,binding_id,objective,revision,status,paused_reason,turns,time_used_s,updated_at) VALUES(?,?,?,?,?,?,0,?,?)
        ON CONFLICT(task_id) DO UPDATE SET binding_id=excluded.binding_id,objective=excluded.objective,revision=excluded.revision,status=excluded.status,paused_reason=excluded.paused_reason,time_used_s=CASE WHEN agent_goals.revision<>excluded.revision THEN excluded.time_used_s ELSE MAX(agent_goals.time_used_s,excluded.time_used_s) END,turns=CASE WHEN agent_goals.revision<>excluded.revision THEN 0 ELSE agent_goals.turns END,updated_at=excluded.updated_at`)
        .run(g.taskId, g.bindingId, objective, revision, status, reason, Math.round(g.timeUsedSeconds ?? 0), now());
      emit(g.taskId, 'goal.changed', { objective, status, pausedReason: reason, revision, bindingId: g.bindingId, nativeCreatedAt, nativeUpdatedAt });
    });
  }
  /** 执行器不回报目标用时（Claude）时，由宿主按目标进行期间的回合用时累计。 */
  addGoalTime(taskId: string, seconds: number) { if (seconds > 0) this.sqlite.prepare("UPDATE agent_goals SET time_used_s=time_used_s+?,updated_at=? WHERE task_id=? AND status='active'").run(Math.round(seconds), now(), taskId); }
  countGoalTurn(taskId: string) { this.sqlite.prepare("UPDATE agent_goals SET turns=turns+1,updated_at=? WHERE task_id=? AND status='active'").run(now(), taskId); }
  private goalNativeMeta(taskId: string): { nativeCreatedAt?: number; nativeUpdatedAt?: number } {
    const r = this.sqlite.prepare("SELECT payload FROM agent_events WHERE task_id=? AND event_type='goal.changed' ORDER BY seq DESC LIMIT 1").get(taskId) as { payload: string } | undefined;
    if (!r) return {}; const p = JSON.parse(r.payload); return { ...(Number.isFinite(p.nativeCreatedAt) ? { nativeCreatedAt: p.nativeCreatedAt } : {}), ...(Number.isFinite(p.nativeUpdatedAt) ? { nativeUpdatedAt: p.nativeUpdatedAt } : {}) };
  }
  goal(taskId: string) {
    const r = this.sqlite.prepare('SELECT binding_id,objective,revision,status,paused_reason,turns,time_used_s,updated_at FROM agent_goals WHERE task_id=?').get(taskId) as Record<string, any> | undefined;
    return r && r.status !== 'cleared' ? { ...this.goalNativeMeta(taskId), bindingId: r.binding_id, objective: r.objective, revision: r.revision, status: r.status, pausedReason: r.paused_reason, turns: r.turns, timeUsedSeconds: r.time_used_s, updatedAt: r.updated_at } : null;
  }

  /** 宿主条目（启动失败等用户可见原因，复核 CR17）：不属于任何原生运行。 */
  addHostItem(taskId: string, turnId: string | null, type: 'error' | 'system_notice' | 'provider_switch' | 'handoff' | 'omission_notice' | 'thread_created' | 'notification' | 'files_changed', payload: Record<string, unknown>) {
    return this.itemTx((written, _replaced, emit) => {
      const itemId = randomUUID();
      const { ordinal } = this.sqlite.prepare('SELECT COALESCE(MAX(ordinal),0)+1 AS ordinal FROM agent_items WHERE task_id=?').get(taskId) as { ordinal: number };
      this.sqlite.prepare("INSERT INTO agent_items(item_id,task_id,turn_id,type,ordinal,revision,native_key,payload_ref,terminal_state,created_at,updated_at) VALUES(?,?,?,?,?,1,?,?,'completed',?,?)")
        .run(itemId, taskId, turnId, type, ordinal, `host:${itemId}`, this.itemBody(taskId, itemId, 1, payload, written), now(), now());
      emit(taskId, 'item.created', { type, ordinal, payload }, itemId, 1);
      return itemId;
    });
  }
  /** 已请求关闭但尚未观察到进程退出：保留占用（复核 CR04）。 */
  markRunStopping(runId: string, taskId: string) {
    this.tx(emit => { if (this.sqlite.prepare("UPDATE capability_runs SET state='stopping' WHERE run_id=? AND state IN ('preparing','active')").run(runId).changes) emit(taskId, 'run.stopping', { runId }); });
  }

  recordProbe(p: { driverId: string; binaryPath: string; realpath: string | null; version: string | null; capabilities: unknown; state: string; reason: string | null }) {
    const id = randomUUID();
    this.sqlite.prepare('INSERT INTO agent_driver_probes(probe_id,driver_id,binary_path,realpath,version,capabilities_json,state,reason,probed_at) VALUES(?,?,?,?,?,?,?,?,?)')
      .run(id, p.driverId, p.binaryPath, p.realpath, p.version, JSON.stringify(p.capabilities), p.state, p.reason, now());
    return id;
  }

  events(taskId: string, afterSeq = 0, limit = 128, throughSeq = Number.MAX_SAFE_INTEGER): StoredEvent[] {
    return (this.sqlite.prepare('SELECT task_id,seq,event_type,item_id,payload FROM agent_events WHERE task_id=? AND seq>? AND seq<=? ORDER BY seq LIMIT ?').all(taskId, afterSeq, throughSeq, limit) as { task_id: string; seq: number; event_type: string; item_id: string | null; payload: string }[])
      .map(r => ({ taskId: r.task_id, seq: r.seq, type: r.event_type, itemId: r.item_id, payload: JSON.parse(r.payload) }));
  }
}
