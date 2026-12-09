import { describe, expect, it, vi } from 'vitest';
import { appendFile, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { McpServerStatus } from '@anthropic-ai/claude-agent-sdk';
import type { DriverEvent } from '../driver';
import { until } from '../test-doubles';
import { ClaudeSdkInstance, previewClaudeModels, type SdkQuery, type SdkQueryFn } from './claude-sdk';

const exe = { path: '/Users/me/.local/bin/claude', version: '2.1.326' };
type Turn = (ctx: { options: any; emit: (m: any) => void; ask: (tool: string, input: any) => Promise<any>; interrupted: () => boolean }) => Promise<void>;

/** SDK 替身：读取流式输入，每条用户消息按脚本产生消息；记录 options 与权限模式切换。 */
function fakeSdk(turns: Turn[], mcpServerStatus?: () => Promise<McpServerStatus[]>) {
  const state = { options: undefined as any, modes: [] as string[], interrupts: 0, closed: false, prompts: [] as any[], stoppedTasks: [] as string[] };
  const fn: SdkQueryFn = ({ prompt, options }) => {
    state.options = options;
    const out: any[] = []; const waiters: ((v: IteratorResult<any>) => void)[] = []; let done = false; let interrupted = false;
    const emit = (m: any) => { const w = waiters.shift(); if (w) w({ value: m, done: false }); else out.push(m); };
    (async () => {
      let n = 0;
      for await (const msg of prompt) {
        state.prompts.push(msg);
        if (msg.shouldQuery === false) { emit({type:'result',subtype:'success',is_error:false,num_turns:0,user_message_uuid:msg.uuid,user_message_uuids:[msg.uuid]}); continue; }
        if (n === 0) emit({ type: 'system', subtype: 'init', session_id: options.resume ?? options.sessionId, slash_commands: ['compact', 'init', 'statusline', 'pdf'], terminal_slash_commands: ['statusline'], skills: ['pdf'],
          tools:options.permissionMode==='dontAsk'?Object.keys((options.mcpServers??{}) as object).flatMap(name=>[`mcp__${name}__wy_work_context`,`mcp__${name}__wy_work_input`]):undefined,
          permissionMode:options.permissionMode });
        interrupted = false;
        await turns[n++]?.({ options, emit, ask: (tool, input) => (options as any).canUseTool(tool, input, { signal: new AbortController().signal, title: `想用 ${tool}` }), interrupted: () => interrupted });
      }
      done = true; for (const w of waiters.splice(0)) w({ value: undefined, done: true });
    })();
    const q: SdkQuery = {
      [Symbol.asyncIterator]: () => ({ next: () => out.length ? Promise.resolve({ value: out.shift(), done: false }) : done ? Promise.resolve({ value: undefined, done: true }) : new Promise(r => waiters.push(r)) }),
      interrupt: async () => { state.interrupts++; interrupted = true; },
      stopTask: async taskId => {
        state.stoppedTasks.push(taskId);
        emit({ type: 'system', subtype: 'task_notification', task_id: taskId, tool_use_id: 'background-tool', status: 'stopped' });
      },
      setPermissionMode: async m => { state.modes.push(m); },
      setModel: async (m?: string) => { await (wrapper as any).setModelHook?.(m); },
      ...((wrapper as any).effortHook?{applyFlagSettings:async (settings:{effortLevel:string|null})=>{await (wrapper as any).effortHook(settings);}}:{}),
      mcpServerStatus,
      close: () => { state.closed = true; },
    };
    return q;
  };
  const wrapper = { fn, state } as any;
  return wrapper as { fn: SdkQueryFn; state: typeof state };
}
const ok = (text: string): Turn => async ({ emit }) => {
  emit({ type: 'stream_event', uuid: 'u1', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } } });
  emit({ type: 'assistant', uuid: 'a1', message: { role: 'assistant', content: [{ type: 'text', text }] } });
  emit({ type: 'result', subtype: 'success', is_error: false, session_id: 's' });
};
function make(turns: Turn[], mcpServerStatus?: () => Promise<McpServerStatus[]>) {
  const sdk = fakeSdk(turns, mcpServerStatus);
  const inst = new ClaudeSdkInstance(async () => sdk.fn);
  const events: DriverEvent[] = [];
  inst.on(e => events.push(e));
  return { inst, sdk, events };
}

it('initializes a Claude catalog without sending a prompt and retains the callable aliases and per-model efforts', async () => {
  const sdk = fakeSdk([]);
  const account = { email: 'fixture@example.test', organization: 'Fixture', subscriptionType: 'Claude Pro' };
  const onAccount = vi.fn();
  const models = await previewClaudeModels({ executable:exe, cwd:'/project', env:{}, settingSources:['user'], onAccount }, AbortSignal.timeout(1000),
    async () => args => ({
      ...sdk.fn(args),
      accountInfo: async () => account,
      supportedModels: async () => [
        {value:'default', resolvedModel:'claude-haiku-5-5', displayName:'Default (recommended)'},
        {value:'opus', resolvedModel:'claude-opus-5-5', displayName:'Opus', supportsEffort:true, supportedEffortLevels:['medium','high','medium','invalid']},
        {value:'haiku', displayName:'Haiku', supportsEffort:false, supportedEffortLevels:['high']},
      ],
      applyFlagSettings: async () => {},
    }));
  expect(models).toEqual([
    {id:'default', resolvedId:'claude-haiku-5-5', name:'Default (recommended)', efforts:[], isDefault:true},
    {id:'opus', resolvedId:'claude-opus-5-5', name:'Claude Opus 5.5', efforts:['medium','high']},
    {id:'haiku', name:'Haiku', efforts:[]},
  ]);
  expect(onAccount).toHaveBeenCalledExactlyOnceWith(account);
  expect(sdk.state.options).toMatchObject({ settingSources:['user'], persistSession:false, strictMcpConfig:true, tools:[], settings:{disableAllHooks:true} });
  expect(sdk.state.prompts).toEqual([]);
  expect(sdk.state.closed).toBe(true);
});

it.each([
  ['pending', true, true],
  ['connected', true, true],
  ['connected', false, false],
  ['failed', false, false],
] as const)('checks the expected browser tools before a Claude prompt (%s, names present=%s)', async (status, complete, ready) => {
  const serverName = 'wy_browser_fixture';
  const toolNames = ['smartdd_browser_tab_create_v2', 'smartdd_browser_nav_goto_v2', 'smartdd_browser_nav_snapshot_v2'];
  const host = { command: '/host/electron', args: ['bridge.cjs'] };
  const other = { command: '/user/other', args: [] };
  let checks = 0;
  const { inst, sdk, events } = make([ok('继续对话')], async () => {
    checks++;
    if (status === 'pending' && checks === 1) return [{ name: serverName, status }];
    return [{
      name: serverName,
      status: status === 'pending' ? 'connected' : status,
      tools: (complete ? toolNames : toolNames.slice(1)).map(name => ({
        name: status === 'pending' ? name : `mcp__${serverName}__${name}`,
      })),
    }];
  });
  try {
    const opened = await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask', browserMcp: { serverName, toolNames, alwaysLoad: true },
      mcpServers: { [serverName]: host, other } });
    expect(opened.browserMcpReady).toBe(ready);
    expect(sdk.state.prompts).toHaveLength(0);
    expect(sdk.state.options.mcpServers).toEqual({ [serverName]: { ...host, alwaysLoad: true }, other });
    expect(checks).toBe(status === 'pending' ? 2 : 1);
    await inst.startTurn({ clientInputId: 'plain-after-inspection', text: '继续对话', tier: 'ask' });
    await until(() => events.some(e => e.type === 'turn.completed' && e.status === 'completed'));
  } finally {
    await inst.close();
  }
});

it('A09 routes Claude MCP elicitation to its own request and only sends cancellation', async () => {
  const { inst, sdk, events } = make([]);
  await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
  try {
    const signal = new AbortController();
    const form = { serverName: 'mcp-fixture', message: 'Form', mode: 'form', requestedSchema: { type: 'object' } };
    const pending = sdk.state.options.onElicitation(form, { requestId: 'form-id', signal: signal.signal });
    const url = { serverName: 'mcp-fixture', message: 'URL', mode: 'url', elicitationId: 'url-id', url: 'http://127.0.0.1/' };
    const pendingUrl = sdk.state.options.onElicitation(url, { requestId: 'url-id', signal: signal.signal });
    expect(events).toContainEqual({ type: 'request', kind: 'elicitation', requestKey: 'elicitation:form-id', payload: { params: form } });
    expect(events).toContainEqual({ type: 'request', kind: 'elicitation', requestKey: 'elicitation:url-id', payload: { params: url } });
    await expect(inst.respond('elicitation:form-id', { action: 'accept' })).rejects.toThrow('只能取消');
    await inst.respond('elicitation:form-id', { action: 'cancel' });
    await expect(pending).resolves.toEqual({ action: 'cancel' });
    expect(events).not.toContainEqual({ type: 'request.resolved', requestKey: 'elicitation:form-id' });
    signal.abort();
    await expect(pendingUrl).resolves.toEqual({ action: 'cancel' });
    expect(events).toContainEqual({ type: 'request.resolved', requestKey: 'elicitation:url-id' });
    await expect(inst.respond('elicitation:url-id', { action: 'cancel' })).rejects.toThrow('已结束');
  } finally {
    await inst.close();
  }
});

it('keeps Claude commands available after project context MCP fails its handshake', async () => {
  const name = 'smartdd_project_fixture';
  const { inst, sdk, events } = make([ok('继续诊断')], async () => [{ name, status: 'failed' }]);
  try {
    const opened = await inst.open({
      executable: exe, cwd: '/w', env: { REMOTE_SERVERS_CONFIG: '/fixture/servers.json' }, tier: 'ask',
      projectContextMcp: { name, command: 'python3', args: ['/fixture/context_mcp.py'] },
    });
    expect(opened.projectContextMcpReady).toBe(false);
    expect(sdk.state.options.env.REMOTE_SERVERS_CONFIG).toBe('/fixture/servers.json');
    expect(sdk.state.options.mcpServers[name]).toEqual({ command: 'python3', args: ['/fixture/context_mcp.py'], alwaysLoad: true });
    await inst.startTurn({ clientInputId: 'start', text: '继续诊断', tier: 'ask' });
    await until(() => events.some(e => e.type === 'turn.completed' && e.status === 'completed'));
  } finally { await inst.close(); }
});

describe('复核 1755：目标确认只认目标命令那一轮', () => {
  it('历史交接用 synthetic/shouldQuery=false 追加，不触发回合，也不改写随后 /goal 命令', async () => {
    const { inst, sdk, events } = make([ok('Goal set: exact goal')]);
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    await inst.injectHistory('历史事实，只作为上下文');
    await until(() => sdk.state.prompts.length === 1);
    expect(events.some(e => e.type === 'turn.started' || e.type === 'turn.completed')).toBe(false);
    await inst.startTurn({ clientInputId: 'goal-input', text: '/goal exact goal', tier: 'ask' });
    await until(() => events.some(e => e.type === 'turn.completed'));
    expect(sdk.state.prompts[0]).toMatchObject({ isSynthetic: true, shouldQuery: false });
    expect(sdk.state.prompts[1].message.content).toBe('/goal exact goal');
    expect(events).toContainEqual({ type: 'goal', objective: 'exact goal', status: 'active' });
  });
  it('NR13：普通回答引用 Goal set／Goal cleared 不改变目标；/goal 那一轮的确认才生效', async () => {
    const { inst, events } = make([
      async ({ emit }) => { emit({ type: 'assistant', uuid: 'a', message: { content: [{ type: 'text', text: 'Goal set: quoted example only' }] } }); emit({ type: 'result', subtype: 'success' }); },
      async ({ emit }) => { emit({ type: 'assistant', uuid: 'b', message: { content: [{ type: 'text', text: 'Goal set: 真目标' }] } }); emit({ type: 'result', subtype: 'success' }); },
      async ({ emit }) => { emit({ type: 'assistant', uuid: 'c', message: { content: [{ type: 'text', text: 'Goal cleared: fake' }] } }); emit({ type: 'result', subtype: 'success' }); },
    ]);
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    await inst.startTurn({ clientInputId: '1', text: '讲讲 goal 怎么用', tier: 'ask' });
    await until(() => events.filter(e => e.type === 'turn.completed').length === 1);
    await inst.startTurn({ clientInputId: '2', text: '/goal 真目标', tier: 'ask' });
    await until(() => events.filter(e => e.type === 'turn.completed').length === 2);
    await inst.startTurn({ clientInputId: '3', text: '随便聊聊', tier: 'ask' });
    await until(() => events.filter(e => e.type === 'turn.completed').length === 3);
    expect(events.filter(e => e.type === 'goal')).toEqual([{ type: 'goal', objective: '真目标', status: 'active' }]);
  });
});

describe('复核 2251：停止只作用于正在开始的这一轮', () => {
  it.each([true,false])('A27 labels process exit after user interrupt=%s with the corresponding round status', async stopped => {
    const {inst,sdk,events}=make([async ({emit})=>emit({type:'assistant',uuid:'start',message:{content:[]}})]);
    await inst.open({executable:exe,cwd:'/w',env:{},tier:'ask'});
    const child=sdk.state.options.spawnClaudeCodeProcess({command:'/bin/sh',args:['-c','read -r line'],env:{}});
    try {
      await inst.startTurn({clientInputId:'input',text:'start',tier:'ask'});
      if(stopped)await inst.interrupt();
      child.stdin.end('exit\n');
      await until(()=>events.some(e=>e.type==='exit'));
      expect(events.find(e=>e.type==='turn.completed')).toMatchObject({status:stopped?'interrupted':'failed'});
    } finally {
      child.stdin.end();
      await inst.close();
    }
  });

  it('SR01：切换模型期间按停止，输入不写出、按未发出退回；空闲时的停止不中断下一轮', async () => {
    const { inst, sdk, events } = make([ok('一'), ok('二')]);
    let release!: () => void;
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    await inst.interrupt(); // 空闲时按停止
    await inst.startTurn({ clientInputId: '1', text: 'a', tier: 'ask' });
    await until(() => events.filter(e => e.type === 'turn.completed').length === 1);
    expect(events.find(e => e.type === 'turn.completed')).toMatchObject({ status: 'completed' });
    expect(sdk.state.interrupts).toBe(0);
    (sdk as any).setModelHook = () => new Promise<void>(r => { release = r; });
    const pending = inst.startTurn({ clientInputId: '2', text: 'b', tier: 'ask', model: 'other' });
    await until(() => !!release);
    await inst.interrupt();
    release();
    await expect(pending).rejects.toMatchObject({ code: 'STATE' });
    expect(sdk.state.prompts).toHaveLength(1);
  });
});

describe('复核 2127：结构化目标事实优先', () => {
  it('FR07：同一 /goal 轮次先到 active_goal，后到的兼容文字不覆盖；较晚的结构化清除仍生效', async () => {
    const { inst, events } = make([
      async ({ emit }) => {
        emit({ type: 'active_goal', value: { condition: 'native canonical target' } });
        emit({ type: 'assistant', uuid: 'a', message: { content: [{ type: 'text', text: 'Goal set: other target' }] } });
        emit({ type: 'active_goal', value: null });
        emit({ type: 'result', subtype: 'success' });
      },
      async ({ emit }) => { emit({ type: 'assistant', uuid: 'b', message: { content: [{ type: 'text', text: 'Goal set: 文字后备' }] } }); emit({ type: 'result', subtype: 'success' }); },
    ]);
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    await inst.startTurn({ clientInputId: '1', text: '/goal native canonical target', tier: 'ask' });
    await until(() => events.filter(e => e.type === 'turn.completed').length === 1);
    await inst.startTurn({ clientInputId: '2', text: '/goal 文字后备', tier: 'ask' });
    await until(() => events.filter(e => e.type === 'turn.completed').length === 2);
    expect(events.filter(e => e.type === 'goal')).toEqual([
      { type: 'goal', objective: 'native canonical target', status: 'active' },
      { type: 'goal', objective: null, status: 'cleared' },
      { type: 'goal', objective: '文字后备', status: 'active' },
    ]);
  });
});

describe('Claude SDK 驱动', () => {
  it('delivers managed MCP definitions without giving them the host bridge wildcard', async () => {
    const { inst, sdk } = make([]);
    const bridge = { command: '/willyou', args: ['owned-bridge'] };
    const projected = { command: '/willyou', args: ['managed-launcher'], env: { ELECTRON_RUN_AS_NODE: '1' } };
    const settings = { permissions: { deny: ['Bash'], ask: ['Write'] }, sandbox: { enabled: true } };
    try {
      await inst.open({
        executable: exe, cwd: '/w', tier: 'ask', env: {},
        mcpServers: { host: bridge }, claudeSettings: settings,
        claudeMcp: {
          servers: { third_party: projected },
          allowTools: ['mcp__third_party__read'],
          denyTools: ['mcp__third_party__write'],
          askTools: ['mcp__third_party__send'],
        },
      });
      expect(sdk.state.options.mcpServers).toEqual({ host: bridge, third_party: projected });
      expect(sdk.state.options.allowedTools).toEqual(['mcp__third_party__read', 'mcp__host__*']);
      expect(sdk.state.options.disallowedTools).toEqual(['mcp__third_party__write']);
      expect(sdk.state.options.settings).toEqual({
        permissions: { deny: ['Bash'], ask: ['Write', 'mcp__third_party__send'] },
        sandbox: { enabled: true },
      });
      expect(settings.permissions.ask).toEqual(['Write']);
    } finally {
      await inst.close();
    }
  });

  it('使用本机 claude、预分配会话 ID，等 system/init 才确认原生身份', async () => {
    const { inst, sdk, events } = make([ok('好')]);
    const r = await inst.open({ executable: exe, cwd: '/w', env: { HOME: '/h' }, tier: 'ask', model: 'opus', settingSources: ['project', 'local'] });
    expect(r.confirmed).toBe(false);
    expect(r.nativeId).toMatch(/^[0-9a-f-]{36}$/);
    expect(sdk.state.options).toMatchObject({ pathToClaudeCodeExecutable: exe.path, cwd: '/w', env: { HOME: '/h' }, model: 'opus', permissionMode: 'default', settingSources: ['project', 'local'], includePartialMessages: true, sessionId: r.nativeId });
    expect(sdk.state.options.allowDangerouslySkipPermissions).toBe(true);
    expect(events.some(e => e.type === 'session')).toBe(false);
    const t = await inst.startTurn({ clientInputId: 'in-1', text: '你好', tier: 'ask', model: 'opus' });
    expect(t.nativeTurnId).toBe(`${r.nativeId}:1`);
    await until(() => events.some(e => e.type === 'turn.completed'));
    expect(events).toContainEqual({ type: 'session', nativeId: r.nativeId });
    expect(events).toContainEqual({ type: 'catalog', commands: ['compact', 'init'], skills: [{ name: 'pdf' }] });
    expect(events).toContainEqual({ type: 'message.delta', nativeItemId: 'u1', text: '好' });
    expect(events).toContainEqual(expect.objectContaining({ type: 'item.completed', nativeItemId: 'a1', itemType: 'assistant' }));
    expect(events).toContainEqual({ type: 'turn.completed', nativeTurnId: t.nativeTurnId, status: 'completed' });
    expect(sdk.state.prompts[0]).toEqual({ type: 'user', message: { role: 'user', content: '你好' }, parent_tool_use_id: null });
  });

  it.each([false,true])('A065: exact SDK client cost receipts are cumulative, not billable per-turn totals (resume=%s)', async resumed => {
    const prompts=['36ca9deb-d36d-4037-8756-7bcbd497ade1','36ca9deb-d36d-4037-8756-7bcbd497ade2'];
    const results=['a03b95df-be15-4a61-8f28-6201b2a9bc71','a03b95df-be15-4a61-8f28-6201b2a9bc72'];
    const amounts=[0.001,0.0016],inputs=[100,160],outputs=[20,35];
    const {inst,sdk,events}=make(prompts.map((_id,index)=>async ({options,emit})=>{
      emit({type:'assistant',uuid:'fixture-text-'+index,message:{content:[{type:'text',text:'Original synthetic local answer'}]}});
      emit({type:'result',subtype:'success',is_error:false,num_turns:1,session_id:options.resume??options.sessionId,
        uuid:results[index],result_index:index,user_message_uuid:prompts[index],user_message_uuids:[prompts[index]],queued_turn_count:0,
        total_cost_usd:amounts[index],modelUsage:{'claude-fixture-model':{
          inputTokens:inputs[index],outputTokens:outputs[index],cacheReadInputTokens:0,cacheCreationInputTokens:0,
          costUSD:amounts[index],costBasis:'list',
        }}});
    }));
    try{
      const opened=await inst.open({executable:exe,cwd:'/w',env:{HOME:'/h'},tier:'ask',model:'opus',
        ...(resumed?{resumeNativeId:'64db5b7a-76d8-4654-b604-5be6ba6a5e31'}:{})});
      for(let i=0;i<2;i++){
        const t=await inst.startTurn({clientInputId:'estimate-input-'+i,nativePromptUuid:prompts[i],text:'Synthetic local test',tier:'ask',model:'opus'} as Parameters<typeof inst.startTurn>[0]);
        await until(()=>events.some(e=>e.type==='turn.completed'&&e.nativeTurnId===t.nativeTurnId));
        const completion=events.find(e=>e.type==='turn.completed'&&e.nativeTurnId===t.nativeTurnId);
        expect(completion).toMatchObject({clientEstimate:{nativeSessionId:opened.nativeId,nativePromptUuid:prompts[i],nativeResultUuid:results[i],resultIndex:i,
          usage:i===0?(resumed?null:{estimateMicros:1000,tokens:120,currency:'USD'}):{estimateMicros:600,tokens:75,currency:'USD'}}});
        expect(sdk.state.prompts[i].uuid).toBe(prompts[i]);
      }
    }finally{await inst.close();}
  });

  it('恢复会话用 resume；完全访问显式允许绕过；帮我批准拒绝', async () => {
    const a = make([]);
    await a.inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'full', resumeNativeId: 'sess-1' });
    expect(a.sdk.state.options).toMatchObject({ resume: 'sess-1', permissionMode: 'bypassPermissions', allowDangerouslySkipPermissions: true });
    expect(a.sdk.state.options.sessionId).toBeUndefined();
    const b = make([]);
    await expect(b.inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'auto' })).rejects.toThrow('Claude 不支持该档位');
  });

  it('同一会话不切换权限档位（须重开，复核 CR12）；换模型在下一轮前用 setModel 应用（复核 CR11）', async () => {
    const { inst, sdk, events } = make([ok('1'), ok('2'), ok('3')]);
    const models: (string | undefined)[] = [];
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask', model: 'opus' });
    (sdk as any).setModelHook = (m: string | undefined) => models.push(m);
    await inst.startTurn({ clientInputId: 'a', text: 'x', tier: 'ask', model: 'opus' });
    await until(() => events.filter(e => e.type === 'turn.completed').length === 1);
    await expect(inst.startTurn({ clientInputId: 'b', text: 'y', tier: 'full', model: 'opus' })).rejects.toThrow('需要重开会话');
    expect(sdk.state.modes).toEqual([]);
    await inst.startTurn({ clientInputId: 'c', text: 'z', tier: 'ask', model: 'sonnet' });
    await until(() => events.filter(e => e.type === 'turn.completed').length === 2);
    await inst.startTurn({ clientInputId: 'd', text: 'w', tier: 'ask' });
    expect(models).toEqual(['sonnet', undefined]);
  });

  it('开始信号前流失败：startTurn 被拒绝而不是一直挂起（复核 CR07）', async () => {
    const sdk = fakeSdk([]);
    const failing: SdkQueryFn = (p) => { const q = sdk.fn(p); return { ...q, [Symbol.asyncIterator]: () => ({ next: () => new Promise((_, reject) => setTimeout(() => reject(new Error('boom')), 5)) }) } as SdkQuery; };
    const inst = new ClaudeSdkInstance(async () => failing);
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    await expect(inst.startTurn({ clientInputId: 'a', text: 'x', tier: 'ask' })).rejects.toThrow('回合开始前失败');
    await expect(inst.startTurn({ clientInputId: 'b', text: 'y', tier: 'ask' })).rejects.toThrow('已结束');
  });

  it('子 Agent 消息带父工具身份，流式增量不进主任务；目标以原生确认为准（复核 CR13、CR14）', async () => {
    const { inst, events } = make([async ({ emit }) => {
      emit({ type: 'stream_event', uuid: 'c', parent_tool_use_id: 'agent-1', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: '子过程' } } });
      emit({ type: 'assistant', uuid: 'ca', parent_tool_use_id: 'agent-1', message: { content: [{ type: 'text', text: 'CHILD' }] } });
      emit({ type: 'assistant', uuid: 'g', message: { content: [{ type: 'text', text: 'Goal set: 修完断言' }] } });
      emit({ type: 'active_goal', value: null, uuid: 'x', session_id: 's' });
      emit({ type: 'result', subtype: 'success', is_error: false });
    }]);
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    await inst.startTurn({ clientInputId: 'a', text: '/goal 修完断言', tier: 'ask' });
    await until(() => events.some(e => e.type === 'turn.completed'));
    expect(events.some(e => e.type === 'message.delta')).toBe(false);
    expect(events.find(e => e.type === 'item.completed' && e.nativeItemId === 'ca')).toMatchObject({ payload: { parentToolUseId: 'agent-1' } });
    expect(events.filter(e => e.type === 'goal')).toEqual([{ type: 'goal', objective: '修完断言', status: 'active' }, { type: 'goal', objective: null, status: 'cleared' }]);
  });

  it('canUseTool 挂起为宿主请求；回应原样交回 SDK（含计划批准）', async () => {
    let answer: any;
    const { inst, events } = make([async ({ emit, ask }) => {
      emit({ type: 'assistant', uuid: 'a0', message: { content: [] } });
      answer = await ask('ExitPlanMode', { plan: '1. 改 a\n2. 改 b' });
      emit({ type: 'result', subtype: 'success', is_error: false });
    }]);
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'full' });
    await inst.startTurn({ clientInputId: 'a', text: 'x', tier: 'full' });
    await until(() => events.some(e => e.type === 'request'));
    const req = events.find(e => e.type === 'request') as Extract<DriverEvent, { type: 'request' }>;
    expect(req).toMatchObject({ kind: 'plan_approval', payload: { tool: 'ExitPlanMode', input: { plan: '1. 改 a\n2. 改 b' }, title: '想用 ExitPlanMode' } });
    await expect(inst.respond(req.requestKey, { behavior: 'maybe' })).rejects.toThrow('回应格式不正确');
    await expect(inst.respond(req.requestKey, { behavior: 'deny' })).rejects.toThrow('拒绝须附原因');
    await inst.respond(req.requestKey, { behavior: 'deny', message: '先别改 b' });
    await until(() => !!answer);
    expect(answer).toEqual({ behavior: 'deny', message: '先别改 b' });
    expect(events).not.toContainEqual({ type: 'request.resolved', requestKey: req.requestKey });
    await expect(inst.respond(req.requestKey, { behavior: 'allow' })).rejects.toThrow('请求已结束');
  });

  it('acknowledges a live mode switch while leaving the pending approval open', async () => {
    let answer: unknown;
    const { inst, sdk, events } = make([async ({ emit, ask }) => {
      emit({ type: 'assistant', uuid: 'a0', message: { content: [] } });
      answer = await ask('Bash', { command: 'printf marker' });
      emit({ type: 'result', subtype: 'success', is_error: false });
    }, ok('next')]);
    try {
      await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
      await inst.startTurn({ clientInputId: '1', text: 'first', tier: 'ask' });
      await until(() => events.some(event => event.type === 'request'));
      const request = events.find(event => event.type === 'request')!;
      if (request.type !== 'request') throw new Error('Missing pending approval');
      expect(await inst.setTurnTier('ask', 'full')).toBe(true);
      expect(sdk.state.modes).toEqual(['bypassPermissions']);
      expect(answer).toBeUndefined();
      await inst.respond(request.requestKey, { behavior: 'allow' });
      await until(() => events.some(event => event.type === 'turn.completed'));
      await inst.startTurn({ clientInputId: '2', text: 'next', tier: 'full' });
    } finally { await inst.close(); }
  });

  it('批准时未改输入则沿用原输入', async () => {
    let answer: any;
    const { inst, events } = make([async ({ emit, ask }) => { emit({ type: 'assistant', uuid: 'a', message: {} }); answer = await ask('Bash', { command: 'ls' }); emit({ type: 'result', subtype: 'success' }); }]);
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    await inst.startTurn({ clientInputId: 'a', text: 'x', tier: 'ask' });
    await until(() => events.some(e => e.type === 'request'));
    const req = events.find(e => e.type === 'request') as Extract<DriverEvent, { type: 'request' }>;
    expect(req.kind).toBe('command_approval');
    await inst.respond(req.requestKey, { behavior: 'allow' });
    await until(() => !!answer);
    expect(answer).toEqual({ behavior: 'allow', updatedInput: { command: 'ls' } });
  });

  it('中断：已开始的回合调用 SDK interrupt，终态记为中断', async () => {
    const { inst, sdk, events } = make([async ({ emit, interrupted }) => {
      emit({ type: 'assistant', uuid: 'a', message: {} });
      await until(() => interrupted());
      emit({ type: 'result', subtype: 'error_during_execution', is_error: true });
    }]);
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    await inst.startTurn({ clientInputId: 'a', text: 'x', tier: 'ask' });
    await inst.interrupt();
    await until(() => events.some(e => e.type === 'turn.completed'));
    expect(sdk.state.interrupts).toBe(1);
    expect(events.find(e => e.type === 'turn.completed')).toMatchObject({ status: 'interrupted' });
  });

  it('A05 stops a reported native background task independently after stopping the foreground', async () => {
    const { inst, sdk, events } = make([async ({ emit, interrupted }) => {
      emit({ type: 'system', subtype: 'task_started', task_id: 'native-background-id', tool_use_id: 'background-tool' });
      emit({ type: 'assistant', uuid: 'foreground', message: {} });
      await until(interrupted);
      emit({ type: 'result', subtype: 'error_during_execution', is_error: true });
    }, ok('continued')]);
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    await inst.startTurn({ clientInputId: 'first', text: 'run', tier: 'ask' });
    await inst.interrupt();
    await until(() => events.some(event => event.type === 'turn.completed'));
    expect(sdk.state.stoppedTasks).toEqual([]);
    expect(events.filter(event => event.type === 'node.state')).toEqual([
      expect.objectContaining({ nodeId: 'background-tool', state: 'running' }),
    ]);
    await inst.interrupt();
    await until(() => events.some(event => event.type === 'node.state' && event.state === 'interrupted'));
    expect(sdk.state.stoppedTasks).toEqual(['native-background-id']);
    expect(sdk.state.interrupts).toBe(1);
    await inst.startTurn({ clientInputId: 'next', text: 'continue', tier: 'ask' });
    await until(() => events.some(event => event.type === 'turn.completed' && event.status === 'completed'));
    expect(sdk.state.interrupts).toBe(1);
    await inst.close();
  });

  it.skipIf(!process.getuid)('streams the native Bash output file before its outcome and resolves outcomes without tool_use_id', async () => {
    const root = await mkdtemp(join(tmpdir(), 'willyou-bash-output-'));
    let release!: () => void;
    const released = new Promise<void>(resolve => { release = resolve; });
    const { inst, events } = make([async ({ options, emit }) => {
      const session_id = options.sessionId;
      emit({ type: 'assistant', uuid: 'start', message: { content: [{ type: 'tool_use', id: 'bash-tool', name: 'Bash', input: { command: 'printf test', run_in_background: true } }] } });
      emit({ type: 'system', subtype: 'task_started', session_id, task_id: 'bash-task', tool_use_id: 'bash-tool', task_type: 'local_bash', is_backgrounded: true });
      emit({ type: 'result', subtype: 'success' });
      await released;
      emit({ type: 'system', subtype: 'task_notification', session_id, task_id: 'bash-task', status: 'completed' });
    }]);
    try {
      const { nativeId } = await inst.open({ executable: exe, cwd: root, env: { CLAUDE_CODE_TMPDIR: root }, tier: 'ask' });
      const out = join(root, `claude-${process.getuid!()}`, '-workspace', nativeId, 'tasks');
      await mkdir(out, { recursive: true });
      const file = join(out, 'bash-task.output');
      await writeFile(file, 'stdout 首行\n');
      await inst.startTurn({ clientInputId: 'first', text: 'run', tier: 'ask' });
      await until(() => events.some(event => event.type === 'command.output'));
      expect(events).toContainEqual(expect.objectContaining({ type: 'command.output', nativeItemId: 'bash-tool', preview: expect.objectContaining({ text: 'stdout 首行\n' }) }));
      await appendFile(file, 'stderr 末行\n');
      release();
      await until(() => events.some(event => event.type === 'node.state' && event.state === 'completed'));
      expect(events).toContainEqual(expect.objectContaining({ type: 'node.state', nodeId: 'bash-tool', state: 'completed',
        nativeTask: expect.objectContaining({ kind: 'command', output: 'stdout 首行\nstderr 末行\n' }) }));
    } finally {
      release();
      await inst.close();
      await rm(root, { recursive: true, force: true });
    }
  });

  it.skipIf(!process.getuid)('declines a Bash output link to a file outside the native task directory', async () => {
    const root = await mkdtemp(join(tmpdir(), 'willyou-bash-linked-output-'));
    const { inst, events } = make([async ({ options, emit }) => {
      const session_id = options.sessionId;
      emit({ type: 'system', subtype: 'task_started', session_id, tool_use_id: 'call', task_id: 'bash', task_type: 'local_bash' });
      emit({ type: 'system', subtype: 'task_notification', session_id, task_id: 'bash', status: 'completed' });
      emit({ type: 'result', subtype: 'success' });
    }]);
    try {
      const { nativeId } = await inst.open({ executable: exe, cwd: root, env: { CLAUDE_CODE_TMPDIR: root }, tier: 'ask' });
      const tasks = join(root, `claude-${process.getuid!()}`, '-workspace', nativeId, 'tasks');
      const outside = join(root, 'outside.txt');
      await mkdir(tasks, { recursive: true });
      await writeFile(outside, '只能在任务目录外读取的合成内容');
      await symlink(outside, join(tasks, 'bash.output'));
      await inst.startTurn({ clientInputId: 'linked', text: 'run', tier: 'ask' });
      await until(() => events.some(event => event.type === 'turn.completed'));
      const status = events.find(event => event.type === 'node.state' && event.state === 'completed');
      expect(status).toMatchObject({ nodeId: 'call', nativeTask: { kind: 'command' } });
      expect(status).not.toHaveProperty('nativeTask.output');
      expect(events.some(event => event.type === 'command.output')).toBe(false);
    } finally {
      await inst.close();
      await rm(root, { recursive: true, force: true });
    }
  });

  it('uses the launch receipt to bind older Bash task frames missing their tool use ID', async () => {
    const { inst, events } = make([async ({ options, emit }) => {
      const session_id = options.sessionId;
      emit({ type: 'assistant', uuid: 'start', message: { content: [{ type: 'tool_use', id: 'bash-tool', name: 'Bash', input: { command: 'printf fixture' } }] } });
      emit({ type: 'system', subtype: 'task_started', session_id, task_id: 'bash-task', task_type: 'local_bash', is_backgrounded: true });
      emit({ type: 'user', session_id, tool_use_result: { backgroundTaskId: 'bash-task', stdout: '', stderr: '' },
        message: { content: [{ type: 'tool_result', tool_use_id: 'bash-tool', content: 'Background command launched.' }] } });
      emit({ type: 'result', subtype: 'success' });
      emit({ type: 'system', subtype: 'task_notification', session_id, task_id: 'bash-task', status: 'completed' });
    }]);
    try {
      await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
      await inst.startTurn({ clientInputId: 'older', text: 'run', tier: 'ask' });
      await until(() => events.some(event => event.type === 'node.state' && event.state === 'completed'));
      expect(events.filter(event => event.type === 'node.state')).toEqual([
        expect.objectContaining({ nodeId: 'bash-task', state: 'running' }),
        expect.objectContaining({ nodeId: 'bash-tool', replacesNodeId: 'bash-task', state: 'running' }),
        expect.objectContaining({ nodeId: 'bash-tool', state: 'completed' }),
      ]);
    } finally { await inst.close(); }
  });

  it('失败结果映射为失败；上一轮未结束时拒绝新输入', async () => {
    let release!: () => void;
    const gate = new Promise<void>(r => { release = r; });
    const { inst, events } = make([async ({ emit }) => { emit({ type: 'assistant', uuid: 'a', message: {} }); await gate; emit({ type: 'result', subtype: 'error_max_turns', is_error: true }); }]);
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    await inst.startTurn({ clientInputId: 'a', text: 'x', tier: 'ask' });
    await expect(inst.startTurn({ clientInputId: 'b', text: 'y', tier: 'ask' })).rejects.toThrow('上一轮尚未结束');
    release();
    await until(() => events.some(e => e.type === 'turn.completed'));
    expect(events.find(e => e.type === 'turn.completed')).toMatchObject({ status: 'failed', error: 'error_max_turns' });
  });
});

// OPT01 Claude SDK: actual driver options + negative tool response, all synthetic.
it('refuses full-tier or resumed Claude optimization before starting an SDK session',async()=>{
  const f=make([]);
  try{
    await expect(f.inst.open({executable:exe,cwd:'/private/tmp/f38-optimizer-empty-fixture',env:{},tier:'full',textOnly:true})).rejects.toThrow(/全新的纯文本/);
    await expect(f.inst.open({executable:exe,cwd:'/private/tmp/f38-optimizer-empty-fixture',env:{},tier:'ask',textOnly:true,resumeNativeId:'old-native-session'})).rejects.toThrow(/全新的纯文本/);
    expect(f.sdk.state.options).toBeUndefined();
  }finally{await f.inst.close();}
});
it('Claude text-only optimizer sends selected model and refuses permission, business and MCP inputs despite ordinary profile integrations',async()=>{
 const attempts:any[]=[];
 const f=make([async({ask,emit})=>{
  for(const tool of ['Read','Bash','AskUserQuestion','mcp__fixture__noop'])attempts.push(await ask(tool,{command:'printf fixture-only'}));
  await ok('{"prompt":"只整理文本","changes":["结构"]}')({options:{},ask,emit,interrupted:()=>false});
 }]);try{
  // Profile integrations never make text-only optimisation become a general agent run.
  await f.inst.open({executable:exe,cwd:'/private/tmp/f38-optimizer-empty-fixture',env:{},tier:'ask',readOnly:true,textOnly:true,model:'chosen-fixture-model',settingSources:['user','project'],mcpServers:{fixture:{command:'/usr/bin/false',args:[]}}});
  expect(f.sdk.state.options).toMatchObject({model:'chosen-fixture-model',tools:[],strictMcpConfig:true,settingSources:[],mcpServers:{},plugins:[],allowedTools:[],settings:{disableAllHooks:true,syncClaudeAiPlugins:false},persistSession:false});
  expect(f.sdk.state.options.allowDangerouslySkipPermissions).not.toBe(true);
  await f.inst.startTurn({clientInputId:'opt',text:'仅编辑文字',tier:'ask',model:'chosen-fixture-model'});
  await until(()=>f.events.some(e=>e.type==='turn.completed'));
  expect(attempts).toHaveLength(4);for(const response of attempts)expect(response).toMatchObject({behavior:'deny'});
  expect(f.events.filter(e=>e.type==='request')).toHaveLength(0);
 }finally{await f.inst.close();}
});

it('DEV-04B uses the original Claude preset plus only frozen static role; SDK submission is not native confirmation',async()=>{
  const {compileManagedContext}=await import('../managed-context');
  const spec=compileManagedContext({soul:'fixture role',scope:'scope',sop:'sop',common:'common'});
  for(const resumeNativeId of [undefined,'fixture-session']){
    const sdk=fakeSdk([ok('ordinary data')]);const inst=new ClaudeSdkInstance(async()=>sdk.fn);
    try{
      const opened=await inst.open({executable:exe,cwd:'/w',env:{},tier:'ask',managedContext:spec,resumeNativeId});
      expect(opened.confirmed).toBe(false);
      expect(opened.managedContextTransport).toMatchObject({channel:'system-preset-append',stage:'sdk-options-issued',payloadDigest:spec.payloadDigest});
      expect(sdk.state.options.systemPrompt).toEqual({type:'preset',preset:'claude_code',append:spec.instructions,snapshot:true});
      expect(sdk.state.prompts).toHaveLength(0);
    }finally{await inst.close();}
  }
});

it('managed Claude exposes only the bound host bridge, not the native tools or inherited settings',async()=>{
  const {compileManagedContext}=await import('../managed-context');
  const spec=compileManagedContext({soul:'fixture role',scope:'scope',sop:'sop',common:'rules'});
  const results:unknown[]=[];
  const f=make([async({ask,emit})=>{
    for(const name of ['Read','Write','Bash','EnterWorktree','CronCreate','Workflow','mcp__external__read','mcp__host_fixture__wy_work_context'])
      results.push(await ask(name,{}));
    await ok('ordinary fixture result')({options:{},ask,emit,interrupted:()=>false});
  }],async()=>[{name:'host_fixture',status:'connected',tools:[{name:'wy_work_context'},{name:'wy_work_input'}]} as any]);
  try {
    const bridge={command:'/host/runtime',args:['bridge']};
    await f.inst.open({executable:exe,cwd:'/w',env:{},tier:'ask',managedContext:spec,model:'fixture-exact',
      settingSources:['user','project','local'],mcpServers:{host_fixture:bridge}});
    expect(f.sdk.state.options).toMatchObject({permissionMode:'dontAsk',tools:[],strictMcpConfig:true,settingSources:[],plugins:[],skills:[],
      mcpServers:{host_fixture:{...bridge,alwaysLoad:true}},allowedTools:['mcp__host_fixture__*'],
      persistSession:true,settings:{disableAllHooks:true,syncClaudeAiPlugins:false}});
    await f.inst.startTurn({clientInputId:'native-work',text:'ordinary fixture',tier:'ask',model:'fixture-exact'});
    await until(()=>f.events.some(e=>e.type==='turn.completed'));
    for(const result of results.slice(0,-1))expect(result).toMatchObject({behavior:'deny'});
    expect(results.at(-1)).toMatchObject({behavior:'allow'});
    expect(f.events.filter(e=>e.type==='request')).toHaveLength(0);
  } finally {await f.inst.close();}
});

it.each([
  {status:[{name:'host_fixture',status:'failed',tools:[]}]},
  {status:[{name:'host_fixture',status:'connected',tools:[{name:'unrelated'}]}]},
  {status:[{name:'host_fixture',status:'connected',tools:[{name:'wy_work_context'},{name:'wy_work_input'}]},{name:'external',status:'connected',tools:[]}]},
])('managed Claude must see the original current-input bridge and no other server before native input (%j)',async ({status})=>{
  const {compileManagedContext}=await import('../managed-context');
  const spec=compileManagedContext({soul:'fixture role',scope:'scope',sop:'sop',common:'rules'});
  const f=make([],async()=>status as any);
  try{
    await expect(f.inst.open({executable:exe,cwd:'/w',env:{},tier:'ask',managedContext:spec,model:'fixture-exact',
      mcpServers:{host_fixture:{command:'/host/runtime',args:['bridge']}},requiredMcpServers:['host_fixture']}))
      .rejects.toThrow('原宿主桥');
    expect(f.sdk.state.prompts).toHaveLength(0);
  }finally{await f.inst.close();}
});

it('managed Claude refuses an unqualified full tier or external projection before starting a native SDK',async()=>{
  const {compileManagedContext}=await import('../managed-context');
  const spec=compileManagedContext({soul:'fixture role',scope:'scope',sop:'sop',common:'rules'});
  const sdk=fakeSdk([]);
  const inputs=[
    {tier:'full' as const},
    {tier:'ask' as const,plugins:[{type:'local' as const,path:'/fixture/external'}]},
    {tier:'ask' as const,projectContextMcp:{name:'external',command:'/fixture/bridge',args:[]}},
    {tier:'ask' as const,claudeSettings:{permissions:{allow:['Write']}}},
  ];
  for(const input of inputs){
    const inst=new ClaudeSdkInstance(async()=>sdk.fn);
    try {
      await expect(inst.open({executable:exe,cwd:'/w',env:{},managedContext:spec,...input})).rejects.toThrow('受管');
      expect(sdk.state.options).toBeUndefined();
    } finally {await inst.close();}
  }
});

it('managed Claude retires a native binding when the runtime actually advertises a raw tool',async()=>{
  const {compileManagedContext}=await import('../managed-context');
  const spec=compileManagedContext({soul:'fixture role',scope:'scope',sop:'sop',common:'rules'});
  const f=make([async({options,emit})=>{
    emit({type:'system',subtype:'init',session_id:options.sessionId,tools:['Read'],permissionMode:'dontAsk'});
  }]);
  try{
    await f.inst.open({executable:exe,cwd:'/w',env:{},tier:'ask',managedContext:spec,model:'fixture-exact'});
    await f.inst.startTurn({clientInputId:'fixture-first',text:'ordinary fixture',tier:'ask',model:'fixture-exact'});
    await until(()=>f.events.some(e=>e.type==='unusable'));
    expect(f.events).toContainEqual(expect.objectContaining({type:'turn.completed',status:'failed'}));
    expect(f.events.filter(e=>e.type==='request')).toHaveLength(0);
    await expect(f.inst.startTurn({clientInputId:'fixture-later',text:'not issued',tier:'ask',model:'fixture-exact'})).rejects.toThrow();
    expect(f.sdk.state.prompts).toHaveLength(1);
  }finally{await f.inst.close();}
});

it('managed Claude exposes the exact actual compact boundary in the same native turn, not a host compact request',async()=>{
  const {compileManagedContext}=await import('../managed-context');
  const spec=compileManagedContext({soul:'fixture role',scope:'scope',sop:'sop',common:'rules'});
  const f=make([async({options,emit,ask})=>{
    emit({type:'system',subtype:'compact_boundary',session_id:options.sessionId,uuid:'original-compact-fixture',compact_metadata:{trigger:'auto',pre_tokens:1000}});
    await ok('new input result')({options,ask,emit,interrupted:()=>false});
  }]);
  try{
    const opened=await f.inst.open({executable:exe,cwd:'/w',env:{},tier:'ask',managedContext:spec,model:'fixture-exact'});
    const turn=await f.inst.startTurn({clientInputId:'fixture-auto',text:'ordinary long review',tier:'ask',model:'fixture-exact'});
    await until(()=>f.events.some(e=>e.type==='turn.completed'));
    const event=f.events.find(e=>e.type==='managed-context-discontinuity');
    expect(event).toEqual({type:'managed-context-discontinuity',nativeSessionId:opened.nativeId,nativeTurnId:turn.nativeTurnId,nativeEventKey:'original-compact-fixture',trigger:'automatic'});
    expect(f.events.indexOf(event!)).toBeLessThan(f.events.findIndex(e=>e.type==='turn.completed'));
    expect(f.sdk.state.prompts).toHaveLength(1);
  }finally{await f.inst.close();}
});

it('A090 managed Claude uses the frozen explicit effort before any prompt and cannot fall back through the ordinary SDK mode',async()=>{
  const {compileManagedContext}=await import('../managed-context');
  const spec=compileManagedContext({soul:'fixture role',scope:'scope',sop:'sop',common:'rules'});
  const sdk=fakeSdk([ok('local synthetic reply')]),flags:unknown[]=[];
  (sdk as any).effortHook=async (setting:unknown)=>{expect(sdk.state.prompts).toHaveLength(0);flags.push(setting);};
  const inst=new ClaudeSdkInstance(async()=>sdk.fn);
  try{
    await inst.open({executable:exe,cwd:'/w',env:{},tier:'ask',managedContext:spec,model:'fixture-exact',managedEffort:'high'});
    expect(sdk.state.options).not.toHaveProperty('allowDangerouslySkipPermissions');
    expect(sdk.state.options.model).toBe('fixture-exact');
    await expect(inst.startTurn({clientInputId:'wrong',text:'must not issue',tier:'ask',model:'fixture-exact',effort:'low'})).rejects.toThrow('原受管');
    expect(sdk.state.prompts).toHaveLength(0);expect(flags).toHaveLength(0);
    await inst.startTurn({clientInputId:'exact',text:'local fixture only',tier:'ask',model:'fixture-exact',effort:'high'});
    await until(()=>sdk.state.prompts.length===1);expect(flags).toEqual([{effortLevel:'high'}]);
  }finally{await inst.close();}
});
