import { describe, expect, it } from 'vitest';
import { buildTimeline, runDiagnostics, visibleRunDiagnostics, retainOlderTimeline, requestForm, requestOptions, requestTitle, summarizeTools, workSegments, workLabel, type TimelineItem } from './agent-timeline';

// M14-A52 统一时间线与工作折叠、A60 终态尾注、A11 请求选项（界面逻辑层）。
const item = (o: Partial<TimelineItem> & { type: string; ordinal: number }): TimelineItem => ({ itemId: `i${o.ordinal}`, turnId: 't1', revision: 1, payload: {}, terminal: 'completed', createdAt: '', updatedAt: '', ...o });
const turn = (status: string, s = '2026-11-17T00:00:00Z', e: string | null = '2026-11-17T00:00:12Z') => ({ turn_id: 't1', status, accepted_at: s, started_at: s, ended_at: e, error_code: null });

it('keeps a confirmed steer and later work in the same native turn', () => {
  const at = (second: string) => `2026-11-22T03:18:${second}Z`;
  const original = { ...turn('started', at('03'), null), run_id: 'r', native_turn_id: 'n' };
  const steer = { ...original, turn_id: 'steer', accepted_at: at('33'), started_at: at('36') };
  const groups = buildTimeline([
    item({ ordinal: 1, type: 'user_message', createdAt: at('03') }),
    item({ ordinal: 2, type: 'tool_call', createdAt: at('06') }),
    item({ ordinal: 3, type: 'user_message', turnId: 'steer', createdAt: at('33') }),
    item({ ordinal: 4, type: 'tool_call', createdAt: at('34') }),
    item({ ordinal: 5, type: 'tool_call', createdAt: at('37') }),
    item({ ordinal: 6, type: 'assistant_message', createdAt: at('52') }),
  ], [original, steer], Date.parse(at('55')));
  expect(groups).toHaveLength(1);
  expect(groups[0]).toMatchObject({ turnId: 't1', activeSeconds: 52, rows: [
    { item: { ordinal: 1 } },
    { items: [{ ordinal: 2 }, { ordinal: 4 }] },
    { item: { ordinal: 3 } },
    { items: [{ ordinal: 5 }] },
    { item: { ordinal: 6 } },
  ] });
});

const ordinals = (groups: ReturnType<typeof buildTimeline>) => groups.flatMap(g => g.rows.flatMap(r => r.kind === 'item' ? [r.item.ordinal] : r.kind === 'work' ? r.items.map(i => i.ordinal) : []));
const d41At = (time: string) => `2026-12-07T05:${time}Z`;
const d41Item = (ordinal: number, type: string, createdAt: string, fields: Partial<TimelineItem> = {}) =>
  item({ ordinal, type, createdAt: d41At(createdAt), updatedAt: d41At(createdAt), ...fields });

it('BUGFIX D41 timeline: a queued input anchors to native start, not the earlier acceptance before a host result', () => {
  const input = d41Item(24998, 'user_message', '09:35.210', { payload: { sourceKind: 'notification', text: 'queued child receipt' } });
  const earlierResult = d41Item(25052, 'notification', '11:14.707', { turnId: null, payload: { sourceKind: 'child_result', title: 'D04' } });
  const command = d41Item(25064, 'command_execution', '11:23.687');
  const compact = d41Item(25097, 'compaction', '12:22.171', { terminal: null, payload: { status: 'running' } });
  const active = { ...turn('started', d41At('09:35.210'), null), started_at: d41At('11:14.877'), source_kind: 'notification' };
  const groups = buildTimeline([input, earlierResult, command, compact], [active], Date.parse(d41At('13:00.000')));
  expect(ordinals(groups)).toEqual([25052,24998,25064,25097]);
  expect(groups.map(g=>g.turnId)).toEqual([null,'t1']);
  expect(groups[1].rows.at(-1)).toMatchObject({ kind: 'item', item: { itemId: compact.itemId, payload: { status: 'running' } } });
  const completed = { ...compact, terminal: 'completed', revision: 2, updatedAt: d41At('13:34.666'), payload: { status: 'completed' } };
  expect(ordinals(buildTimeline([input, earlierResult, command, completed], [active]))).toEqual([25052,24998,25064,25097]);
});

it('BUGFIX D41 timeline: asynchronous child results during a native turn stay between the observed work and compaction', () => {
  const active = { ...turn('started', d41At('10:00.000'), null), run_id: 'native-run', native_turn_id: 'native-turn' };
  const result = d41Item(3,'notification','10:04.000',{turnId:null,payload:{sourceKind:'child_result',title:'asynchronous receipt'}});
  const records = [
    d41Item(1,'user_message','10:00.000'),
    d41Item(2,'command_execution','10:01.000'),
    result,
    d41Item(4,'error','10:05.000',{terminal:null,payload:{retry:{status:'running'}}}),
    d41Item(5,'compaction','10:06.000',{terminal:null,payload:{status:'running'}}),
  ];
  const groups = buildTimeline(records, [active]);
  expect(groups).toHaveLength(1);
  expect(ordinals(groups)).toEqual([1,2,3,4,5]);
  expect(groups[0].rows.find(r=>r.kind==='item'&&r.item.itemId===result.itemId)).toMatchObject({item:{turnId:null}});
  const later = d41Item(6,'notification','10:10.000',{turnId:null,payload:{sourceKind:'child_result',title:'later receipt'}});
  const done = { ...active, status: 'completed', ended_at: d41At('10:09.000') };
  const closed = buildTimeline([...records,later], [done]);
  expect(ordinals(closed)).toEqual([1,2,3,4,5,6]);
  expect(closed.map(g=>g.turnId)).toEqual(['t1',null]);
});

it('BUGFIX D41 timeline: an independent receipt is a boundary for trailing work after the final reply', () => {
  const closed = { ...turn('completed', d41At('10:00.000'), d41At('10:09.000')) };
  const records = [
    d41Item(1,'user_message','10:00.000'),
    d41Item(2,'assistant_message','10:02.000',{payload:{text:'final'}}),
    d41Item(3,'notification','10:03.000',{turnId:null,payload:{sourceKind:'child_result'}}),
    d41Item(4,'command_execution','10:04.000'),
    d41Item(5,'compaction','10:05.000',{payload:{status:'completed'}}),
  ];
  const groups = buildTimeline(records,[closed]);
  expect(ordinals(groups)).toEqual([1,2,3,4,5]);
  expect(groups[0].rows.find(r=>r.kind==='item'&&r.item.ordinal===2)).toMatchObject({finalReply:true});
});

it('BUGFIX D41 timeline: missing or ambiguous execution intervals never reassign host cards', () => {
  const a = { ...turn('started',d41At('10:00.000'),null) };
  const b = { ...a, turn_id:'t2' };
  const r = d41Item(3,'notification','10:03.000',{turnId:null,payload:{sourceKind:'child_result'}});
  const rows = [d41Item(1,'user_message','10:00.000'),d41Item(2,'user_message','10:00.000',{turnId:'t2'}),r];
  const groupOf = (groups: ReturnType<typeof buildTimeline>) => groups.find(g=>g.rows.some(row=>row.kind==='item'&&row.item.itemId===r.itemId));
  expect(groupOf(buildTimeline(rows,[a,b]))?.turnId).toBeNull();
  // The other turn's metadata can be present while its rows are outside the loaded page.
  expect(groupOf(buildTimeline([rows[0],r],[a,b]))?.turnId).toBeNull();
  expect(groupOf(buildTimeline(rows,[{...a,status:'completed'}]))?.turnId).toBeNull();
  expect(groupOf(buildTimeline([rows[0],{...r,createdAt:''}],[a]))?.turnId).toBeNull();
});

it('BUGFIX D41 timeline: a partial page beginning at an accepted steer anchors to its earliest actually displayed work', () => {
  const original = { ...turn('started',d41At('10:00.000'),null), run_id:'r',native_turn_id:'n' };
  const steer = { ...original,turn_id:'steer',accepted_at:d41At('10:02.000'),started_at:d41At('10:06.000') };
  const records = [
    d41Item(2,'user_message','10:02.000',{turnId:'steer'}),
    d41Item(3,'command_execution','10:03.000'),
    d41Item(4,'system_notice','10:04.000',{turnId:null,payload:{code:'standalone'}}),
    d41Item(5,'compaction','10:07.000'),
  ];
  const groups = buildTimeline(records,[original,steer]);
  expect(groups.map(g=>g.turnId)).toEqual(['t1',null]);
  expect(groups[0].rows.slice(0,2)).toMatchObject([{items:[{ordinal:3}]},{item:{ordinal:2}}]);
});

it('A59 retains startup and configuration diagnostics separately from actionable warnings', () => {
  const records = [
    item({ ordinal: 1, type: 'user_message' }),
    item({ ordinal: 2, type: 'command_execution' }),
    item({ ordinal: 3, type: 'system_notice', payload: { title: '钩子 · sessionStart', severity: 'info' } }),
    item({ ordinal: 4, type: 'system_notice', payload: { code: 'mcpStartup', diagnosticOnly: true, severity: 'warning' } }),
    item({ ordinal: 5, type: 'command_execution' }),
    item({ ordinal: 6, type: 'system_notice', payload: { code: 'mcpStartup', diagnosticOnly: false, severity: 'warning' } }),
    item({ ordinal: 7, type: 'system_notice', turnId: null, payload: { title: 'MCP 启动 · legacy', severity: 'warning' } }),
    item({ ordinal: 8, type: 'system_notice', turnId: null, payload: { code: 'configWarning', detail: 'Ignored configuration', severity: 'warning' } }),
    item({ ordinal: 9, type: 'system_notice', turnId: null, payload: { code: 'warning', detail: 'Ignored configuration', severity: 'warning' } }),
    item({ ordinal: 10, type: 'system_notice', payload: { code: 'guardianWarning', detail: 'Approval needs attention' } }),
    item({ ordinal: 11, type: 'system_notice', payload: { code: 'hookLifecycle', diagnosticOnly: false, severity: 'warning' } }),
    item({ ordinal: 12, type: 'system_notice', payload: { code: 'warning', detail: 'Different warning' } }),
    item({ ordinal: 13, type: 'assistant_message' }),
  ];
  expect(runDiagnostics(records).map(record => record.ordinal)).toEqual([3, 4, 6, 7, 8, 9, 12]);
  expect(buildTimeline(records, [turn('completed')]).flatMap(group => group.rows.map(row => row.kind === 'item' ? row.item.ordinal : row.kind === 'work' ? row.items.map(record => record.ordinal) : row.kind)))
    .toEqual([1, [2, 5], 10, 11, 13]);
});

it('deduplicates the same diagnostic in one run while retaining separate MCP failures', () => {
  const mcp = { code: 'mcpStartup', title: 'MCP 启动 · memex', status: 'failed', detail: 'handshake' };
  const notice = (ordinal: number, data: Partial<TimelineItem>) => item({ ordinal, type: 'system_notice', runId: 'a', payload: mcp, ...data });
  expect(visibleRunDiagnostics([
    notice(1, { turnId: null }), notice(2, {}), notice(3, { runId: 'b', turnId: null }),
    notice(4, { payload: { code: 'warning', detail: 'configuration' }, turnId: null }),
    notice(5, { payload: { code: 'configWarning', detail: 'configuration' }, turnId: null }),
    notice(6, { runId: 'b', turnId: null }), notice(7, { turnId: 't2' }),
  ]).map(record => record.ordinal)).toEqual([2, 3, 5, 7]);
});

it('keeps recovered retries in diagnostics only, while preserving active, failed and interrupted records in chat', () => {
  const retry = (ordinal: number, status: string) => item({ ordinal, type: 'error', terminal: status === 'running' ? null : status, payload: { retry: { status } } });
  const records = [item({ ordinal: 1, type: 'user_message' }), retry(2, 'completed'), retry(3, 'failed'),
    retry(4, 'interrupted'), retry(5, 'running'), { ...retry(6, 'completed'), payload: { retry: { status: 'completed' }, limited: { kind: 'rate' } } }];
  expect(visibleRunDiagnostics(records).map(record => record.ordinal)).toEqual([2]);
  expect(buildTimeline(records, [turn('started', '2026-11-17T00:00:00Z', null)])[0].rows
    .flatMap(row => row.kind === 'item' ? [row.item.ordinal] : [])).toEqual([1, 3, 4, 5, 6]);
});

it('B17 hides the obsolete pre-dispatch rejection only after the exact recovered marker is stored', () => {
  const records = [
    item({ ordinal: 1, type: 'user_message', payload: { sourceKind: 'notification', text: 'child result' } }),
    item({ ordinal: 2, type: 'error', payload: { code: 'REJECTED', recoveredBeforeDispatch: true, message: 'old failure' } }),
    item({ ordinal: 3, type: 'error', payload: { code: 'REJECTED', message: 'unrecovered failure' } }),
    item({ ordinal: 4, type: 'assistant_message', payload: { text: 'result received' } }),
  ];
  expect(visibleRunDiagnostics(records).map(record => record.ordinal)).toEqual([2]);
  expect(buildTimeline(records,[turn('completed')])[0].rows.flatMap(row=>row.kind==='item'?[row.item.ordinal]:[])).toEqual([1,3,4]);
});

it('B19 classifies only directory handoff notices as diagnostics, retaining recovery and actionable notices', () => {
  const records = [
    item({ordinal:1,type:'user_message'}),
    item({ordinal:2,type:'system_notice',turnId:null,payload:{code:'directoryHandoff',sourceKind:'system',detail:'previous writer files'}}),
    item({ordinal:3,type:'system_notice',turnId:null,payload:{code:'directoryHandoff',sourceKind:'system',detail:'another handoff'}}),
    item({ordinal:4,type:'system_notice',payload:{code:'guardianWarning',detail:'approval required'}}),
    item({ordinal:5,type:'system_notice',payload:{code:'portableContextRecovery',detail:'context recovery'}}),
    item({ordinal:6,type:'system_notice',payload:{code:'portableResultRecovery',detail:'result recovery'}}),
    item({ordinal:7,type:'system_notice',payload:{code:'unexpected',detail:'unknown fact'}}),
    item({ordinal:8,type:'error',payload:{code:'REJECTED',message:'real failure'}}),
    item({ordinal:9,type:'system_notice',payload:{code:'directoryHandoff',severity:'error',detail:'unusual directory failure'}}),
  ];
  expect(visibleRunDiagnostics(records).map(record=>record.ordinal)).toEqual([2,3]);
  expect(buildTimeline(records,[turn('completed')]).flatMap(group=>group.rows.flatMap(row=>row.kind==='item'?[row.item.ordinal]:[]))).toEqual([1,4,5,6,7,8,9]);
});

it('A59 keeps incomplete captures out of chat and anchors real changes after the final reply', () => {
  const rows = buildTimeline([
    item({ ordinal: 1, type: 'user_message' }),
    item({ ordinal: 2, type: 'reasoning', payload: { text: '' } }),
    item({ ordinal: 3, type: 'assistant_message' }),
    item({ ordinal: 4, type: 'files_changed', payload: { status: 'complete', fileCount: 0 } }),
  ], [turn('completed')])[0].rows;
  expect(rows).toMatchObject([{ item: { ordinal: 1 } }, { item: { ordinal: 3 } }]);
  const meaningful = buildTimeline([
    item({ ordinal: 5, type: 'reasoning', payload: { text: '', truncated: true } }),
    item({ ordinal: 6, type: 'files_changed', payload: { status: 'complete', fileCount: 1 } }),
    item({ ordinal: 7, type: 'files_changed', payload: { status: 'incomplete', fileCount: 0, reason: '首次快照仍在后台准备' } }),
    item({ ordinal: 8, type: 'assistant_message', payload: { phase: 'commentary', text: '我先检查' } }),
    item({ ordinal: 9, type: 'assistant_message', payload: { text: '处理完了' } }),
    item({ ordinal: 10, type: 'files_changed', payload: { status: 'none', fileCount: 0 } }),
  ], [turn('completed')])[0].rows;
  expect(meaningful).toMatchObject([
    { items: [{ ordinal: 5 }, { ordinal: 8 }] },
    { item: { ordinal: 9 }, finalReply: true },
    { item: { ordinal: 6 } },
  ]);
});

describe('B09 按需加载的历史连续性', () => {
  it('超过原 2000 条限制时仍保留全部已加载记录，与当前快照去重', () => {
    const items = Array.from({ length: 2110 }, (_, i) => item({ type: 'assistant_message', ordinal: i + 1 }));
    const current = { items: items.slice(-110), turns: [turn('completed')] };
    const result = retainOlderTimeline({ items, turns: [turn('started')] }, current);
    expect(result.items.map(row => row.ordinal)).toEqual(items.slice(0, -110).map(row => row.ordinal));
    expect(result.turns).toEqual([]);
  });

  it('超过原 8 MiB 限制后依然保留完整的已加载预览及所属回合，不形成中间缺口', () => {
    const payload = { text: '甲😀'.repeat(1600) };
    const items = Array.from({ length: 1000 }, (_, i) => item({ type: 'assistant_message', ordinal: i + 1, payload, turnId: `t${i}` }));
    const turns = items.map(row => ({ ...turn('completed'), turn_id: row.turnId! }));
    const current = { items: items.slice(-10), turns: turns.slice(-10) };
    const result = retainOlderTimeline({ items, turns }, current);
    expect(result.items.map(row => row.ordinal)).toEqual(items.slice(0, -10).map(row => row.ordinal));
    expect(result.turns).toEqual(turns.slice(0, -10));
    expect(new TextEncoder().encode(JSON.stringify(result)).byteLength).toBeGreaterThan(8 * 1024 * 1024);
  });
});

describe('时间线分组', () => {
  it('任务级切换条目保持各自的时间顺序，不把后一次切换提前到第一次', () => {
    const groups = buildTimeline([
      item({ type: 'provider_switch', ordinal: 1, turnId: null }),
      item({ type: 'user_message', ordinal: 2, turnId: 'a' }),
      item({ type: 'handoff', ordinal: 3, turnId: 'a' }),
      item({ type: 'assistant_message', ordinal: 4, turnId: 'a' }),
      item({ type: 'provider_switch', ordinal: 5, turnId: null }),
      item({ type: 'user_message', ordinal: 6, turnId: 'b' }),
    ], []);
    expect(groups.map(g => g.rows[0].kind === 'item' ? g.rows[0].item.ordinal : -1)).toEqual([1, 2, 5, 6]);
    expect(new Set(groups.map(g => g.key)).size).toBe(4);
  });
  it('工作条目聚合为一行，用户消息与最终回答保持可见；commentary 归入工作', () => {
    const g = buildTimeline([
      item({ type: 'user_message', ordinal: 1, payload: { text: '跑测试' } }),
      item({ type: 'assistant_message', ordinal: 2, payload: { text: '我先看看', phase: 'commentary' } }),
      item({ type: 'command_execution', ordinal: 3, payload: { command: 'pnpm test', status: 'completed' } }),
      item({ type: 'file_change', ordinal: 4, payload: { changes: [{ path: 'a.ts' }], status: 'completed' } }),
      item({ type: 'assistant_message', ordinal: 5, payload: { text: '通过了', phase: 'final_answer' } }),
    ], [turn('completed')]);
    expect(g).toHaveLength(1);
    expect(g[0].rows.map(r => r.kind === 'item' ? r.item.type : r.kind)).toEqual(['user_message', 'work', 'assistant_message']);
    const work = g[0].rows[1];
    expect(work.kind === 'work' && work.items.length).toBe(3);
    expect(work.kind === 'work' && work.seconds).toBe(12);
    expect(work.kind === 'work' && work.running).toBe(false);
  });
  it('运行中的回合最后一段工作显示为工作中', () => {
    const g = buildTimeline([item({ type: 'user_message', ordinal: 1 }), item({ type: 'command_execution', ordinal: 2, terminal: null, payload: { status: 'running', command: 'ls' } })], [turn('started', '2026-11-17T00:00:00Z', null)], Date.parse('2026-11-17T00:00:05Z'));
    expect(g[0].rows[1]).toMatchObject({ kind: 'work', running: true, seconds: 5 });
  });
  it('A59 keeps work time still during a native wait and preserves separate totals after the round', () => {
    const tool = item({ type: 'command_execution', ordinal: 1, terminal: null });
    const started = '2026-11-17T00:00:00Z';
    const clock = Date.parse(started);
    const waiting = { ...turn('started', started, null), native_wait_ms: 2000, native_wait_since: clock + 5000 };
    const live = buildTimeline([tool], [waiting], clock + 12000)[0];
    expect(live).toMatchObject({ seconds: 3, waitingSeconds: 9, rows: [{ kind: 'work', running: false, seconds: 3 }] });
    const further = buildTimeline([tool], [waiting], clock + 14000)[0];
    expect(further).toMatchObject({ seconds: 3, waitingSeconds: 11 });
    const finished = { ...turn('interrupted'), native_wait_ms: 9000 };
    const stopped = buildTimeline([{ ...tool, terminal: 'interrupted' }], [finished], clock + 15000)[0];
    expect(stopped).toMatchObject({ seconds: 3, waitingSeconds: 9 });
    expect(stopped.rows.at(-1)).toMatchObject({ label: '已停止 · 共工作 3 秒' });
  });
  it('停止、失败与结果未知的回合写尾注，正常完成不写', () => {
    expect(buildTimeline([item({ type: 'user_message', ordinal: 1 })], [turn('interrupted')])[0].rows.at(-1)).toEqual({ kind: 'footer', id: 'footer:t1', label: '已停止 · 共工作 12 秒', failed: false });
    expect(buildTimeline([item({ type: 'user_message', ordinal: 1 })], [turn('failed')])[0].rows.at(-1)).toMatchObject({ label: '已失败 · 共工作 12 秒', failed: true });
    expect(buildTimeline([item({ type: 'user_message', ordinal: 1 })], [turn('unknown')])[0].rows.at(-1)).toMatchObject({ label: expect.stringContaining('结果未知') });
    expect(buildTimeline([item({ type: 'user_message', ordinal: 1 })], [turn('completed')])[0].rows.some(r => r.kind === 'footer')).toBe(false);
  });
  it('额度或限流暂停与输出上限分别呈现，保留部分回答', () => {
    for (const kind of ['usage','rate','output']) {
      const rows = buildTimeline([
        item({type:'assistant_message',ordinal:1,payload:{text:'部分回答'}}),
        item({type:'error',ordinal:2,payload:{limited:{kind}}}),
      ],[turn('failed')])[0].rows;
      expect(rows[0]).toMatchObject({kind:'item',item:{payload:{text:'部分回答'}}});
      expect(rows.at(-1)).toMatchObject({label:expect.stringContaining(kind === 'output' ? '已达到输出长度上限' : '已暂停'),failed:false});
    }
  });
  it('工作行摘要', () => {
    expect(workLabel(item({ type: 'command_execution', ordinal: 1, payload: { command: 'ls', status: 'running' } }))).toBe('正在运行 ls');
    expect(workLabel(item({ type: 'file_change', ordinal: 1, payload: { input: { file_path: 'a.ts' }, status: 'failed' } }))).toBe('未能修改 a.ts');
    expect(workLabel(item({ type: 'tool_call', ordinal: 1, payload: { name: 'mcp/x', status: 'completed' } }))).toBe('调用了 mcp/x');
  });
  it('BUGFIX imageView: 图片查看与普通文件读取分别汇总，保留原始路径和运行／失败状态', () => {
    const image = (ordinal: number, status = 'completed', terminal: TimelineItem['terminal'] = 'completed', path: string | null = `/fixture/图 ${ordinal}.png`) => item({
      ordinal, type: 'file_search', terminal, payload: { nativeType: 'imageView', name: 'ViewImage', input: { file_path: path }, status },
    });
    const first = image(1), second = image(2);
    const read = item({ ordinal: 3, type: 'file_search', payload: { name: 'Read', input: { file_path: '/fixture/a.txt' }, status: 'completed' } });
    const running = image(4, 'running', null), failed = image(5, 'failed', 'failed'), declined = image(6, 'declined', 'failed');
    const uncertain = image(7, 'running', 'unconfirmed'), absent = image(8, 'completed', 'completed', null);
    expect(summarizeTools([first, second])).toBe('查看了 2 张图片');
    expect(summarizeTools([first, second, read])).toBe('查看了 2 张图片，读取了 1 个文件');
    expect(workSegments([first, second, read, running, failed, declined, uncertain])).toEqual([
      { kind: 'tools', items: [first, second, read] }, ...[running, failed, declined, uncertain].map(item => ({ kind: 'single', item })),
    ]);
    expect([first, running, failed, declined, uncertain, absent].map(it => workLabel(it))).toEqual([
      '查看了图片 /fixture/图 1.png', '正在查看图片 /fixture/图 4.png', '查看图片失败 /fixture/图 5.png',
      '已拒绝查看图片 /fixture/图 6.png', '未收到工具结果 · /fixture/图 7.png', '查看了图片',
    ]);
    expect(workLabel(read)).toBe('查看了 /fixture/a.txt');
  });
});

describe('请求面板选项', () => {
  const codex = { requestId: 'r', kind: 'command_approval', revision: 1, payload: { method: 'item/commandExecution/requestApproval', params: { command: 'git commit', reason: '写 .git' } }, origin: {}, status: 'pending' };
  it('Codex 命令审批：原生决定原样回传，没有“拒绝并停止”', () => {
    const o = requestOptions(codex, 'codex-app-server');
    expect(o.map(x => x.label)).toEqual(['批准一次', '本会话内同类都允许', '拒绝']);
    expect(o.map(x => x.result(''))).toEqual([{ decision: 'accept' }, { decision: 'acceptForSession' }, { decision: 'decline' }]);
    expect(requestTitle(codex)).toEqual({ title: '是否允许运行命令？', detail: 'git commit\n原因：写 .git' });
  });
  it('Claude 计划批准：批准并开始／继续修改（带意见）／拒绝', () => {
    const plan = { requestId: 'p', kind: 'plan_approval', revision: 1, payload: { tool: 'ExitPlanMode', input: { plan: '1. 改 a' } }, origin: {}, status: 'pending' };
    const o = requestOptions(plan, 'claude-sdk');
    expect(o.map(x => x.key)).toEqual(['approve', 'revise', 'deny']);
    expect(o[0].result('')).toEqual({ behavior: 'allow', updatedInput: { plan: '1. 改 a' } });
    expect(o[1].result('先别改 b')).toEqual({ behavior: 'deny', message: '请按意见修改计划：先别改 b' });
    expect(requestTitle(plan).detail).toBe('1. 改 a');
  });
  it('Codex 权限提升请求：本轮允许或拒绝', () => {
    const r = { requestId: 'x', kind: 'permission_approval', revision: 1, payload: { method: 'item/permissions/requestApproval', params: { permissions: { network: true } } }, origin: {}, status: 'pending' };
    expect(requestOptions(r, 'codex-app-server').map(x => x.result(''))).toEqual([{ permissions: { network: true }, scope: 'turn' }, { permissions: {}, scope: 'turn' }]);
  });
  it('A45: 权限审批完整显示原文，Claude 工具和文件审批显示实际全量入参', () => {
    const scope = { fileSystem: { read: ['目录😀'.repeat(40_000), '最后一项审阅目标'] } };
    const base = { requestId: 'long-request', revision: 1, origin: {}, status: 'pending' };
    const native = { ...base, kind: 'permission_approval', payload: { params: { permissions: scope } } };
    expect(JSON.parse(requestTitle(native).detail)).toEqual(native.payload.params);
    const input = { file_path: './受控测试.txt', content: '正文😀'.repeat(40_000) + '正文末尾' };
    for (const kind of ['tool_approval', 'file_approval']) {
      const claude = { ...base, kind, payload: { input } };
      expect(JSON.parse(requestTitle(claude).detail)).toEqual(input);
    }
  });
});

describe('复核 1620：请求表单与原生决定', () => {
  const base = { requestId: 'r', revision: 1, origin: {}, status: 'pending' };
  it('CR09：Codex 提问按 questions→answers 回传，Claude AskUserQuestion 带 answers 交回原入参', () => {
    const cx = requestForm({ ...base, kind: 'user_input', payload: { method: 'item/tool/requestUserInput', params: { questions: [{ id: 'q1', header: 'Pick', question: 'Which?', options: [{ label: 'A', description: 'a' }] }] } } }, 'codex-app-server')!;
    expect(cx.kind).toBe('questions');
    expect(cx.kind === 'questions' && cx.toResult({ q1: ['A'] })).toEqual({ answers: { q1: { answers: ['A'] } } });
    const input = { questions: [{ header: 'Pick', question: 'Which?', options: [{ label: 'A' }, { label: 'B' }], multiSelect: true }] };
    const cc = requestForm({ ...base, kind: 'user_input', payload: { tool: 'AskUserQuestion', input } }, 'claude-sdk')!;
    expect(cc.kind === 'questions' && cc.toResult({ 'Which?': ['A', 'B'] })).toEqual({ behavior: 'allow', updatedInput: { ...input, answers: { 'Which?': 'A, B' } } });
    expect(requestOptions({ ...base, kind: 'user_input', payload: { tool: 'AskUserQuestion', input } }, 'claude-sdk')).toEqual([]);
  });
  it.each(['claude-sdk', 'codex-app-server'])('A09 %s 原生表单和 URL 请求只提供取消', driverId => {
    const url = 'http://127.0.0.1/private-form';
    const request = { ...base, kind: 'elicitation', payload: { params: { serverName: 'MCP fixture', mode: 'url', message: 'External input', url } } };
    const form = { ...request, payload: { params: { serverName: 'MCP fixture', mode: 'form', message: 'Provide name', requestedSchema: { type: 'object' } } } };
    for (const item of [request, form]) {
      expect(requestForm(item, driverId)).toBeNull();
      const options = requestOptions(item, driverId);
      expect(options.map(option => option.label)).toEqual(['取消 MCP 请求']);
      expect(options[0]?.result('')).toEqual({ action: 'cancel' });
      expect(requestTitle(item).detail).toContain('只能取消');
    }
    expect(requestTitle(request)).toEqual({ title: 'MCP 服务请求打开网页', detail: `MCP fixture\nExternal input\n${url}\n此版本无法完成 MCP 网页请求，只能取消。` });
  });
  it('CR16：只列原生给出的决定（不含“拒绝并中断”），修订型决定原样回传', () => {
    const amend = { acceptWithExecpolicyAmendment: { execpolicy_amendment: ['git', 'status'] } };
    const o = requestOptions({ ...base, kind: 'command_approval', payload: { method: 'item/commandExecution/requestApproval', params: { availableDecisions: ['accept', amend, 'decline', 'cancel'] } } }, 'codex-app-server');
    expect(o.map(x => x.label)).toEqual(['批准一次', '批准并记住这条命令规则', '拒绝']);
    expect(o.map(x => x.result(''))).toEqual([{ decision: 'accept' }, { decision: amend }, { decision: 'decline' }]);
    // 真实 Codex 0.169：只列 accept、修订型与 cancel 时，仍提供“拒绝”＝decline，不提供 cancel
    const real = requestOptions({ ...base, kind: 'command_approval', payload: { params: { availableDecisions: ['accept', amend, 'cancel'] } } }, 'codex-app-server');
    expect(real.map(x => x.result(''))).toEqual([{ decision: 'accept' }, { decision: amend }, { decision: 'decline' }]);
    expect(requestOptions({ ...base, kind: 'command_approval', payload: { params: { availableDecisions: ['decline'] } } }, 'codex-app-server').map(x => x.result(''))).toEqual([{ decision: 'decline' }]);
  });
});
