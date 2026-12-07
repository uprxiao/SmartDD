// 新任务区时间线的纯函数（便于单测）：按回合分组，工作条目聚合为“工作了 Ns”，
// 用户消息、最终回答、待处理请求、错误与计划保持可见（技术方案 T1.5 §4、需求 R01）。

export interface TimelineItem { itemId: string; turnId: string | null; runId?: string | null; type: string; ordinal: number; revision: number; payload: any; terminal: string | null; createdAt: string; updatedAt: string; liked?: boolean }
export interface TurnInfo { turn_id: string; status: string; accepted_at: string; started_at: string | null; ended_at: string | null; error_code: string | null; source_kind?: string; run_id?: string | null; native_turn_id?: string | null; native_wait_ms?: number; native_wait_since?: number }
export interface TimelineRequest { requestId: string; kind: string; revision: number; payload: any; origin: { turnId?: string | null; nodeId?: string }; status: string; ownerTaskId?: string; ownerName?: string; driverId?: string; targetTaskTitle?: string }

interface TimelineSlice { items: TimelineItem[]; turns: TurnInfo[] }
/** Keep every explicitly loaded older preview, without duplicating the live snapshot. */
export function retainOlderTimeline(older: TimelineSlice, current: TimelineSlice) {
  const items: TimelineItem[] = [];
  const turns: TurnInfo[] = [];
  const itemIds = new Set(current.items.map(item => item.itemId));
  const turnIds = new Set(current.turns.map(turn => turn.turn_id));
  const olderTurns = new Map(older.turns.map(turn => [turn.turn_id, turn]));
  for (const item of older.items) {
    if (itemIds.has(item.itemId)) continue;
    itemIds.add(item.itemId);
    items.push(item);
    const turn = item.turnId && !turnIds.has(item.turnId) ? olderTurns.get(item.turnId) : undefined;
    if (turn) { turnIds.add(turn.turn_id); turns.push(turn); }
  }
  return { items, turns };
}

const VISIBLE = new Set(['user_message', 'assistant_message', 'proposed_plan', 'error', 'todo_list', 'compaction', 'system_notice']);
const WORK = new Set(['reasoning', 'command_execution', 'file_change', 'file_search', 'web_search', 'tool_call', 'subagent']);

export type Row =
  | { kind: 'item'; item: TimelineItem; finalReply?: boolean }
  | { kind: 'work'; id: string; items: TimelineItem[]; running: boolean; seconds: number }
  | { kind: 'footer'; id: string; label: string; failed: boolean };

export interface TurnGroup { key: string; turnId: string | null; status: string | null; completedAt: string | null; waitingForUser: boolean; rows: Row[]; seconds: number; activeSeconds: number; waitingSeconds: number; failed: boolean; failureCode: string | null }

/** The foreground clock counts observed work once, with blocking waits reported separately. */
function turnTiming(t: TurnInfo | undefined, now: number) {
  if (!t) return { seconds: 0, activeSeconds: 0, waitingSeconds: 0 };
  const end = t.ended_at ? Date.parse(t.ended_at) : now;
  const activeElapsed = Math.max(0, end - Date.parse(t.accepted_at));
  if (!t.started_at) return { seconds: 0, activeSeconds: Math.floor(activeElapsed / 1000), waitingSeconds: 0 };
  const elapsed = Math.max(0, end - Date.parse(t.started_at));
  const ongoingWait = t.native_wait_since === undefined ? 0 : Math.max(0, end - t.native_wait_since);
  const wait = Math.min(elapsed, (t.native_wait_ms ?? 0) + ongoingWait);
  return { seconds: Math.round((elapsed - wait) / 1000), activeSeconds: Math.floor(Math.max(0, activeElapsed - wait) / 1000), waitingSeconds: Math.round(wait / 1000) };
}
export function formatDuration(s: number) { return s < 60 ? `${s} 秒` : `${Math.floor(s / 60)} 分 ${s % 60} 秒`; }

const isConfigNotice = (code: unknown) => code === 'configWarning' || code === 'deprecationNotice';
const isMcpStartup = (p: TimelineItem['payload']) => p?.code === 'mcpStartup'
  || (typeof p?.title === 'string' && p.title.startsWith('MCP 启动 · '));

export function runDiagnostics(items: TimelineItem[]): TimelineItem[] {
  return items.filter(({type, payload}) => {
    // Successful reconnects are diagnostic facts, not live chat activity.
    if (type === 'error' && payload?.retry?.status === 'completed' && !payload?.limited) return true;
    if (type === 'error' && payload?.recoveredBeforeDispatch === true) return true;
    if (type !== 'system_notice') return false;
    // Routine directory admission context is useful for diagnosis, not a chat event.
    if (payload?.code === 'directoryHandoff' && payload?.severity !== 'warning' && payload?.severity !== 'error') return true;
    if (isMcpStartup(payload) || isConfigNotice(payload?.code) || payload?.code === 'warning'
      || payload?.code === 'businessCapabilitiesUnverified') return true;
    return payload?.diagnosticOnly ?? (payload?.severity === 'info' && /^钩子 · /.test(payload.title ?? ''));
  });
}

export function visibleRunDiagnostics(items: TimelineItem[]): TimelineItem[] {
  const diagnostics = runDiagnostics(items);
  const configKey = (item: TimelineItem) => JSON.stringify([item.runId, item.payload.detail]);
  const mcpKey = (item: TimelineItem) => JSON.stringify([item.runId, item.payload.title, item.payload.status, item.payload.detail]);
  const configuration = new Set(diagnostics.filter(item => isConfigNotice(item.payload.code)).map(configKey));
  const reportedInTurn = new Set(diagnostics.filter(item => item.runId && item.turnId && isMcpStartup(item.payload)).map(mcpKey));
  const seenMcp = new Set<string>();
  return diagnostics.filter(item => {
    if (item.payload.code === 'warning' && configuration.has(configKey(item))) return false;
    if (!item.runId || !isMcpStartup(item.payload)) return true;
    const notice = mcpKey(item);
    if (!item.turnId && reportedInTurn.has(notice)) return false;
    const slot = JSON.stringify([notice, item.turnId]);
    if (seenMcp.has(slot)) return false;
    seenMcp.add(slot);
    return true;
  });
}
function eventTime(value?: string | null) {
  const time = value ? Date.parse(value) : NaN;
  return Number.isFinite(time) ? time : undefined;
}

/** A child result's card belongs to the task, not to the native turn that
 * happens to be running. Only its visual placement can follow that turn. */
export function independentChildResult(item: TimelineItem) {
  return item.turnId === null && item.type === 'notification' && item.payload?.sourceKind === 'child_result';
}

export function buildTimeline(items: TimelineItem[], turns: TurnInfo[], now = Date.now()): TurnGroup[] {
  const diagnostics = new Set(runDiagnostics(items));
  const turnMap = new Map(turns.map(t => [t.turn_id, t]));
  const nativeOwners = new Map<string, TurnInfo>();
  const owners = new Map<string, TurnInfo>();
  const nativeTurns = turns.filter(turn => turn.run_id && turn.native_turn_id && turn.started_at)
    .sort((a, b) => a.started_at!.localeCompare(b.started_at!) || a.accepted_at.localeCompare(b.accepted_at));
  for (const turn of nativeTurns) {
    const nativeKey = JSON.stringify([turn.run_id, turn.native_turn_id]);
    const owner = nativeOwners.get(nativeKey) ?? turn;
    nativeOwners.set(nativeKey, owner);
    owners.set(turn.turn_id, owner);
  }
  const visibleItems = [...items].sort((a, b) => a.ordinal - b.ordinal).filter(it =>
    !diagnostics.has(it)
    && !(it.type === 'files_changed' && !(it.payload?.status === 'complete' && it.payload.fileCount > 0))
    && !(it.type === 'reasoning' && it.terminal === 'completed' && it.payload?.text === ''
      && !it.payload.truncated && !it.payload.storedTruncated));
  const ownerId = (it: TimelineItem) => it.turnId ? owners.get(it.turnId)?.turn_id ?? it.turnId : null;
  const visibleOwners = new Set(visibleItems.map(ownerId));
  // Only a uniquely proven execution interval may contain independently
  // delivered host cards. No attribution in the persisted history is changed.
  const intervals = turns.flatMap(t => {
    if ((owners.get(t.turn_id)?.turn_id ?? t.turn_id) !== t.turn_id) return [];
    const start = eventTime(t.started_at);
    const end = eventTime(t.ended_at) ?? (['started', 'dispatching'].includes(t.status) ? Infinity : undefined);
    return start !== undefined && end !== undefined && start <= end ? [{ turnId: t.turn_id, start, end }] : [];
  });
  const byTurn = new Map<string, { turnId: string | null; items: TimelineItem[] }>();
  for (const it of visibleItems) {
    let turnId = ownerId(it);
    if (independentChildResult(it)) {
      const time = eventTime(it.createdAt);
      const matches = time === undefined ? [] : intervals.filter(interval => interval.start <= time && time < interval.end);
      if (matches.length === 1 && visibleOwners.has(matches[0].turnId)) turnId = matches[0].turnId;
    }
    const k = turnId ?? `host:${it.itemId}`;
    if (!byTurn.has(k)) byTurn.set(k, { turnId, items: [] });
    byTurn.get(k)!.items.push(it);
  }
  // Resolve steers before calculating group anchors as a loaded history page
  // can begin with a queued steer whose native receipt comes after later work.
  for (const { items: list, turnId } of byTurn.values()) {
    const receipts = new Map(list.flatMap(it => {
      if (it.type !== 'user_message' || !it.turnId || it.turnId === turnId) return [];
      const received = turnMap.get(it.turnId)?.started_at;
      return received ? [[it.itemId, received] as const] : [];
    }));
    if (receipts.size && list.every(it => it.createdAt)) {
      list.sort((a, b) => (receipts.get(a.itemId) ?? a.createdAt).localeCompare(receipts.get(b.itemId) ?? b.createdAt)
        || a.ordinal - b.ordinal);
    }
  }
  // A queued input's ordinal records acceptance, not native execution. Anchor
  // the turn at its first evidenced display event, using receipt time for
  // inputs. Keep the original ordinal slots for undated/legacy records.
  const anchored = [...byTurn].map(([key, group], index) => {
    const first = group.items[0];
    const time = eventTime(first.createdAt);
    const started = first.type === 'user_message' && first.turnId ? eventTime(turnMap.get(first.turnId)?.started_at) : undefined;
    const anchor = time !== undefined && started !== undefined && started > time ? started : time;
    return { key, index, anchor };
  });
  const timed = anchored.filter(entry => entry.anchor !== undefined)
    .sort((a, b) => a.anchor! - b.anchor! || a.index - b.index);
  let timedIndex = 0;
  const order = anchored.map(entry => entry.anchor === undefined ? entry.key : timed[timedIndex++].key);
  const groups: TurnGroup[] = [];
  for (const key of order) {
    const { items: list, turnId } = byTurn.get(key)!;
    const turn = turnId ? turnMap.get(turnId) : undefined;
    const live = !!turn && ['dispatching', 'started'].includes(turn.status);
    const timing = turnTiming(turn, now);
    const rows: Row[] = [];
    const changes: Row[] = [];
    let work: TimelineItem[] = [];
    const flush = (last: boolean) => {
      if (!work.length) return;
      const running = turn?.native_wait_since === undefined && (work.some(w => !w.terminal) || (last && live));
      rows.push({ kind: 'work', id: `work:${work[0].itemId}`, items: work, running, seconds: timing.seconds });
      work = [];
    };
    for (const it of list) {
      if (it.type === 'files_changed') { changes.push({ kind: 'item', item: it }); continue; }
      if (WORK.has(it.type)) { work.push(it); continue; }
      // 过程正文随回合展开，但会隔开工具分组；最终回答独立显示。
      if (it.type === 'assistant_message' && it.payload?.phase === 'commentary' && it.terminal !== 'unconfirmed') { work.push(it); continue; }
      flush(false);
      if (VISIBLE.has(it.type) || !WORK.has(it.type)) rows.push({ kind: 'item', item: it });
    }
    flush(true);
    const lastReply = rows.findLastIndex(row => row.kind === 'item' && row.item.type === 'assistant_message');
    const reply = rows[lastReply];
    if (reply?.kind === 'item' && reply.item.terminal === 'completed' && turn?.status === 'completed') {
      reply.finalReply = true;
      // Some executors report buffered reasoning immediately after the reply.
      // Do not move later work across independently visible events, including
      // a child result, retry or compaction separator.
      const trailing = rows.slice(lastReply + 1);
      const boundary = trailing.findIndex(row => row.kind !== 'work');
      const bufferedCount = boundary < 0 ? trailing.length : boundary;
      rows.splice(lastReply, trailing.length + 1, ...trailing.slice(0, bufferedCount),
        reply, ...changes, ...trailing.slice(bufferedCount));
    } else {
      rows.splice(lastReply < 0 ? rows.length : lastReply + 1, 0, ...changes);
    }
    const limited = list.find(it => it.type === 'error' && it.payload?.limited)?.payload.limited.kind;
    if (turn && (turn.status === 'interrupted' || turn.status === 'failed' || turn.status === 'unknown' || turn.status === 'completed' && limited && limited !== 'output')) {
      // An output limit leaves a partial answer. An exhausted quota pauses work.
      const label = turn.status === 'interrupted' ? '已停止'
        : turn.status === 'unknown' ? '接收结果未知'
          : limited === 'output' ? '已达到输出长度上限' : limited ? '已暂停' : '已失败';
      rows.push({ kind: 'footer', id: `footer:${key}`, label: `${label} · 共工作 ${formatDuration(timing.seconds)}`, failed: !limited && turn.status !== 'interrupted' });
    }
    groups.push({ key, turnId, status: turn?.status ?? null, completedAt: turn?.ended_at ?? null,
      waitingForUser: turn?.native_wait_since !== undefined, rows, ...timing, failed: turn?.status === 'failed' && !limited, failureCode: turn?.error_code ?? null });
  }
  return groups;
}

const toolSummaryLabels: Record<string, (n: number) => string> = {
  read: n => `读取了 ${n} 个文件`,
  image_view: n => `查看了 ${n} 张图片`,
  file_search: n => `搜索了 ${n} 次文件`,
  command_execution: n => `运行了 ${n} 条命令`,
  file_change: n => `修改了 ${n} 次文件`,
  web_search: n => `搜索了 ${n} 次网页`,
  tool_call: n => `调用了 ${n} 次工具`,
};

/** Consecutive successful tools form one expandable row. Prose, live and failed work are boundaries. */
export function workSegments(items: readonly TimelineItem[]) {
  const segments: Array<{ kind:'tools'; items:TimelineItem[] } | { kind:'single'; item:TimelineItem }> = [];
  for (const item of items) {
    const p = item.payload;
    const successfulTool = Object.hasOwn(toolSummaryLabels, item.type) && item.terminal === 'completed'
      && (!p?.status || p.status === 'completed') && (p?.exitCode == null || p.exitCode === 0);
    if (!successfulTool) {
      segments.push({ kind:'single', item });
      continue;
    }
    const previous = segments.at(-1);
    if (previous?.kind === 'tools') previous.items.push(item);
    else segments.push({ kind:'tools', items:[item] });
  }
  return segments;
}

export function summarizeTools(items: readonly TimelineItem[]) {
  const counts = new Map<string, number>();
  for (const item of items) {
    const action = item.type === 'file_search' && item.payload?.nativeType === 'imageView' ? 'image_view'
      : item.type === 'file_search' && (item.payload?.input?.file_path || item.payload?.name === 'Read') ? 'read' : item.type;
    counts.set(action, (counts.get(action) ?? 0) + 1);
  }
  return [...counts].map(([action, count]) => toolSummaryLabels[action](count)).join('，');
}

/** 工作条目的单行摘要。 */
export function workLabel(it: TimelineItem, summarizeCommand = false): string {
  const p = it.payload ?? {};
  const toolLabel = (action: string, target: string) => {
    if (it.terminal === 'unconfirmed') return target ? `未收到工具结果 · ${target}` : '未收到工具结果';
    return target ? `${action} ${target}` : action;
  };
  switch (it.type) {
    case 'command_execution': {
      const action = p.status === 'running' ? '正在运行' : p.status === 'declined' ? '已拒绝运行'
        : p.status === 'failed' ? '运行失败' : '运行了';
      if (!summarizeCommand) return toolLabel(action, p.command ?? p.input?.command ?? '');
      if (it.terminal === 'unconfirmed') return '1 条命令未收到结果';
      return action === '运行失败' ? '1 条命令运行失败' : `${action} 1 条命令`;
    }
    case 'file_change': {
      const paths: string[] = p.changes?.map((c: any) => c.path) ?? (p.input?.file_path ? [p.input.file_path] : []);
      return toolLabel(p.status === 'running' ? '正在修改' : p.status === 'declined' ? '已拒绝修改' : p.status === 'failed' ? '未能修改' : '修改了', paths.join('、'));
    }
    case 'file_search': {
      if (p.nativeType === 'imageView') {
        const action = p.status === 'running' ? '正在查看图片' : p.status === 'declined' ? '已拒绝查看图片'
          : p.status === 'failed' ? '查看图片失败' : '查看了图片';
        return toolLabel(action, p.input?.file_path ?? '');
      }
      return toolLabel(p.status === 'running' ? '正在查看' : '查看了', p.input?.file_path ?? p.input?.pattern ?? p.input?.path ?? '');
    }
    case 'web_search': return toolLabel('搜索', p.query ?? p.input?.query ?? p.input?.url ?? '');
    case 'reasoning': return '思考';
    case 'subagent': return `子 Agent ${p.input?.description ?? p.tool ?? ''}`.trim();
    case 'assistant_message': return String(p.text ?? '').split('\n')[0].slice(0, 120);
    default: return toolLabel(p.status === 'running' ? '正在调用' : '调用了', p.name ?? '工具');
  }
}

/** 请求面板的选项：原生选项原样回传，不压成布尔值（技术方案 §3 respond）。 */
export interface RequestOption { key: string; label: string; result: (reason: string) => unknown; deny?: boolean }
export function requestOptions(r: TimelineRequest, driverId: string): RequestOption[] {
  // Agent 提问由 requestForm 处理，外部 MCP 请求没有可信的原始约束。
  if (r.kind === 'elicitation') return [{ key: 'cancel', label: '取消 MCP 请求', result: () => ({ action: 'cancel' }), deny: true }];
  if (r.kind === 'host_business') {
    if (r.payload.phase === 'executing') return [];
    if (r.payload.phase === 'queued_for_slot') return [{ key: 'revoke', label: '撤销批准', result: () => ({ choice: 'cancel' }), deny: true }];
    const deny = { key: 'deny', label: r.status === 'approved_pending_bind' ? '撤销授权' : '拒绝', result: (reason: string) => reason.trim() ? { choice: 'deny', instructions: reason.trim() } : { choice: 'deny' }, deny: true };
    if (r.status === 'approved_pending_bind') return [{ ...deny, key: 'revoke' }];
    return [...(r.payload.options ?? [{ label: '批准', value: 'allow' }]).map((o: { label: string; value: string }) => ({ key: o.value, label: o.label, result: () => ({ choice: o.value }) })), deny];
  }
  if (requestForm(r, driverId)) return [];
  // 未知种类的请求不给通用批准，只能拒绝（复核 NR09）。
  if (r.kind === 'other') return [{ key: 'deny', label: '拒绝（WillYou 不支持该请求）', result: () => (driverId === 'claude-sdk' ? { behavior: 'deny', message: 'WillYou 不支持该请求' } : { decision: 'decline' }), deny: true }];
  if (driverId === 'antigravity-acp') return [
    ...(r.payload?.canApprove ? [{ key: 'once', label: '批准一次', result: () => ({ behavior: 'allow' }) }] : []),
    { key: 'deny', label: '拒绝', result: () => ({ behavior: 'deny' }), deny: true },
  ];
  if (driverId === 'claude-sdk') {
    const input = r.payload?.input;
    if (r.kind === 'plan_approval') return [
      { key: 'approve', label: '批准并开始', result: () => ({ behavior: 'allow', updatedInput: input }) },
      { key: 'revise', label: '继续修改（须写意见）', result: reason => ({ behavior: 'deny', message: reason ? `请按意见修改计划：${reason}` : '请修改计划' }), deny: true },
      { key: 'deny', label: '拒绝', result: reason => ({ behavior: 'deny', message: reason || '用户拒绝了计划' }), deny: true },
    ];
    return [
      { key: 'once', label: '批准', result: () => ({ behavior: 'allow', updatedInput: input }) },
      { key: 'deny', label: '拒绝', result: reason => ({ behavior: 'deny', message: reason || '用户拒绝' }), deny: true },
    ];
  }
  const method = r.payload?.method as string | undefined;
  if (r.kind === 'permission_approval') return [
    { key: 'turn', label: '本轮允许', result: () => ({ permissions: r.payload?.params?.permissions ?? {}, scope: 'turn' }) },
    { key: 'deny', label: '拒绝', result: () => ({ permissions: {}, scope: 'turn' }), deny: true },
  ];
  // 原生给出的可选决定按顺序原样列出（复核 CR16）；“拒绝并中断本轮”不提供（需求 R01，停止统一用停止键）。
  const available = r.payload?.params?.availableDecisions;
  if (Array.isArray(available) && available.length) {
    const label = (d: unknown) => typeof d === 'string'
      ? ({ accept: '批准一次', acceptForSession: '本会话内同类都允许', decline: '拒绝' } as Record<string, string>)[d] ?? d
      : d && typeof d === 'object' && 'acceptWithExecpolicyAmendment' in d ? '批准并记住这条命令规则'
        : d && typeof d === 'object' && 'applyNetworkPolicyAmendment' in d ? '批准并更新网络规则' : '其他选项';
    const listed = available.filter(d => d !== 'cancel').map((d, i) => ({ key: `d${i}:${typeof d === 'string' ? d : Object.keys(d as object)[0]}`, label: label(d), result: () => ({ decision: d }), deny: d === 'decline' }));
    // Codex 0.169 对提升权限的命令只列 cancel（拒绝并中断本轮）。需求不提供“拒绝并停止”，而 decline 已在真实冒烟中被接受（命令不执行、回合继续），
    // 所以原生只给 cancel 时仍提供“拒绝”＝decline；停止本轮用停止键。
    if (!available.includes('decline') && available.includes('cancel')) listed.push({ key: 'decline', label: '拒绝', result: () => ({ decision: 'decline' }), deny: true });
    return listed;
  }
  if (method === 'execCommandApproval' || method === 'applyPatchApproval') return [
    { key: 'once', label: '批准一次', result: () => ({ decision: 'approved' }) },
    { key: 'session', label: '本会话内同类都允许', result: () => ({ decision: 'approved_for_session' }) },
    { key: 'deny', label: '拒绝', result: () => ({ decision: 'denied' }), deny: true },
  ];
  return [
    { key: 'once', label: '批准一次', result: () => ({ decision: 'accept' }) },
    { key: 'session', label: '本会话内同类都允许', result: () => ({ decision: 'acceptForSession' }) },
    { key: 'deny', label: '拒绝', result: () => ({ decision: 'decline' }), deny: true },
  ];
}
export function requestTitle(r: TimelineRequest): { title: string; detail: string } {
  const p = r.payload ?? {}, params = p.params ?? {};
  if (r.kind === 'elicitation') {
    const request = params.request ?? params;
    const mode = request.mode ?? params.mode;
    const title = mode === 'url' ? 'MCP 服务请求打开网页' : 'MCP 服务请求填写表单';
    const detail = [
      params.serverName ?? request.serverName,
      request.message ?? params.message,
      mode === 'url' ? request.url ?? params.url : undefined,
      mode === 'url' ? '此版本无法完成 MCP 网页请求，只能取消。' : '无法核验原始表单约束，只能取消。',
    ].filter(value => typeof value === 'string' && value).join('\n');
    return { title, detail };
  }
  if (r.kind === 'plan_approval') return { title: 'Claude 交出了计划，是否开始执行？', detail: String(p.input?.plan ?? '') };
  if (r.kind === 'command_approval') return { title: '是否允许运行命令？', detail: String(params.command ?? p.input?.command ?? '') + (params.reason ? `\n原因：${params.reason}` : '') };
  const input = p.params ?? p.input;
  const detail = input === undefined ? '' : JSON.stringify(input, null, 1);
  if (r.kind === 'file_approval') return { title: '是否允许修改文件？', detail };
  if (r.kind === 'user_input') return { title: 'Agent 有问题要问你', detail };
  return { title: p.title ?? '是否允许这项操作？', detail };
}

/** 两个执行器的原生提问按各自协议回答。 */
export interface FormQuestion { id: string; header: string; question: string; options: { label: string; description?: string }[]; multi: boolean; allowOther: boolean; secret?: boolean }
export type RequestForm = { kind: 'questions'; questions: FormQuestion[]; toResult: (answers: Record<string, string[]>) => unknown; decline: () => unknown };

export function requestForm(r: TimelineRequest, driverId: string): RequestForm | null {
  const p = r.payload ?? {};
  if (driverId === 'claude-sdk' && r.kind === 'user_input' && Array.isArray(p.input?.questions)) {
    const input = p.input;
    const questions: FormQuestion[] = input.questions.map((q: any, i: number) => ({ id: String(q.question ?? i), header: String(q.header ?? ''), question: String(q.question ?? ''), options: (q.options ?? []).map((o: any) => ({ label: String(o.label), description: o.description })), multi: !!q.multiSelect, allowOther: true }));
    // AskUserQuestion：答案按问题原文为键、多选以逗号分隔，随原入参交回（锁定 SDK 合同）。
    return { kind: 'questions', questions, toResult: answers => ({ behavior: 'allow', updatedInput: { ...input, answers: Object.fromEntries(questions.map(q => [q.question, (answers[q.id] ?? []).join(', ')])) } }), decline: () => ({ behavior: 'deny', message: '用户没有回答' }) };
  }
  if (driverId === 'codex-app-server' && r.kind === 'user_input' && Array.isArray(p.params?.questions)) {
    const questions: FormQuestion[] = p.params.questions.map((q: any) => ({ id: String(q.id), header: String(q.header ?? ''), question: String(q.question ?? ''), options: (q.options ?? []).map((o: any) => ({ label: String(o.label), description: o.description })), multi: false, allowOther: !!q.isOther || !(q.options ?? []).length, secret: !!q.isSecret }));
    return { kind: 'questions', questions, toResult: answers => ({ answers: Object.fromEntries(questions.map(q => [q.id, { answers: answers[q.id] ?? [] }])) }), decline: () => ({ answers: {} }) };
  }
  return null;
}
