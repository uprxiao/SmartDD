import { describe, expect, it, vi } from 'vitest';
import { mkdtempSync,realpathSync,rmSync,writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { freezeCodexSkillDiscovery,supportsCodexSkillOnlyDiscovery } from '../codex-skill-discovery';
import type { DriverEvent } from '../driver';
import { FakeAppServer, FakeChild, until } from '../test-doubles';
import { CodexAppServerInstance } from './codex-app-server';

const exe = { path: '/opt/codex', version: '0.169.0' };
function setup(extra?: (msg: any, s: FakeAppServer) => boolean) {
  const child = new FakeChild();
  let spawned: { command: string; args: string[]; options: any } | undefined;
  let turn = 0, threadId = 'thr-1';
  const server = new FakeAppServer(child, (msg, s) => {
    if (extra?.(msg, s)) return;
    if (msg.method === 'initialize') s.reply(msg.id, { userAgent: 'fake' });
    else if (msg.method === 'thread/start') s.reply(msg.id, { thread: { id: 'thr-1' } });
    else if (msg.method === 'thread/resume') { threadId = msg.params.threadId; s.reply(msg.id, { thread: { id: threadId } }); }
    else if (msg.method === 'turn/start') { const id = `turn-${++turn}`; s.notify('turn/started', { threadId, turn: { id } }); s.reply(msg.id, { turn: { id } }); }
    else if (msg.method === 'turn/interrupt') { s.reply(msg.id, {}); s.notify('turn/completed', { threadId, turn: { id: msg.params.turnId, status: 'interrupted' } }); }
  });
  const inst = new CodexAppServerInstance((command, args, options) => { spawned = { command, args, options }; return child.asChild(); });
  const events: DriverEvent[] = [];
  inst.on(e => events.push(e));
  return { child, server, inst, events, spawned: () => spawned! };
}

describe('Codex app-server 驱动', () => {
  it.skipIf(!supportsCodexSkillOnlyDiscovery('0.173.0')).each([false,true])('checks the exact selected ordinary Skill list before thread open (visible=%s)',async visible=>{
    const cwd=realpathSync(mkdtempSync(join(tmpdir(),'codex-skill-list-fixture-'))),path=join(cwd,'SKILL.md');
    writeFileSync(path,'---\nname: format-fixture\ndescription: Synthetic formatting\n---\n');
    const expectation=freezeCodexSkillDiscovery([{id:'selected',name:'format-fixture',sourcePath:path}],{configured:['selected'],references:[{name:'format-fixture',path}],issues:[]});
    let listed=visible;
    const f=setup((m,s)=>{
      if(m.method!=='skills/list')return false;
      s.reply(m.id,{data:[{cwd,skills:listed?[{name:'format-fixture',path,enabled:true,scope:'user'}]:[],errors:[]}]});return true;
    });
    try{
      const beforeThreadOpen=vi.fn(async()=>{expect(f.server.calls('skills/list')).toHaveLength(1);expect(f.server.calls('thread/start')).toHaveLength(0);});
      const opening=f.inst.open({executable:{...exe,version:'0.173.0'},cwd,env:{},tier:'ask',nativeSkillDiscovery:expectation,beforeThreadOpen});
      if(visible)await expect(opening).resolves.toMatchObject({nativeId:'thr-1',nativeSkillDiscovery:{kind:'listed',refs:[{id:'selected',nativePath:path}]}});
      else await expect(opening).rejects.toThrow('唯一发现');
      expect(f.server.calls('thread/start')).toHaveLength(visible?1:0);expect(beforeThreadOpen).toHaveBeenCalledTimes(visible?1:0);
      expect(f.server.calls('skills/extraRoots/set')).toHaveLength(0); // existing normal library projection, not new permission/tool configuration
      if(visible){
        await expect(f.inst.verifyNativeSkillDiscovery()).resolves.toMatchObject({kind:'listed',refs:[{id:'selected',nativePath:path,nativeScope:'user'}]});
        listed=false;
        await expect(f.inst.verifyNativeSkillDiscovery()).rejects.toThrow('唯一发现');
        expect(f.server.calls('skills/list').filter(m=>m.params.forceReload===true)).toHaveLength(3);
        expect(f.server.calls('turn/start')).toHaveLength(0);
      }
    }finally{await f.inst.close();rmSync(cwd,{recursive:true,force:true});}
  });
  it.skipIf(!supportsCodexSkillOnlyDiscovery('0.173.0')).each([false,true])('checks the actual repo scope in an ordinary standalone Codex even when native directory paths are canonical (enabled=%s)',async enabled=>{
    const cwd=realpathSync(mkdtempSync(join(tmpdir(),'codex-skill-scope-fixture-')));
    const f=setup((m,s)=>{
      if(m.method!=='skills/list')return false;
      s.reply(m.id,{data:[{cwd,errors:[],skills:[{name:'other-project',path:'/other-directory/SKILL.md',scope:'repo',enabled}]}]});return true;
    });
    try{
      const opening=f.inst.open({executable:{...exe,version:'0.173.0'},cwd,env:{},tier:'ask',nativeProjectSkillRoots:[]});
      if(enabled)await expect(opening).rejects.toThrow('原生项目 Skill 仍启用');
      else await expect(opening).resolves.toMatchObject({nativeId:'thr-1'});
      expect(f.server.calls('thread/start')).toHaveLength(enabled?0:1);
      expect(f.server.calls('skills/list').filter(m=>m.params.forceReload===true)).toHaveLength(1);
    }finally{await f.inst.close();rmSync(cwd,{recursive:true,force:true});}
  });
  it('refuses a selected ordinary Skill discovery on a read-only or unverified Codex before initializing',async()=>{
    const cwd=realpathSync(mkdtempSync(join(tmpdir(),'codex-skill-unsupported-fixture-'))),path=join(cwd,'SKILL.md');
    writeFileSync(path,'---\nname: format-fixture\ndescription: Synthetic formatting\n---\n');
    const expected=freezeCodexSkillDiscovery([{id:'selected',name:'format-fixture',sourcePath:path}],{configured:['selected'],references:[{name:'format-fixture',path}],issues:[]});
    try{
      for(const options of [{executable:{...exe,version:'0.173.0'},readOnly:true},{executable:{...exe,version:'0.174.0'}}]){
        const f=setup();
        try{
          await expect(f.inst.open({...options,cwd,env:{},tier:'ask',nativeSkillDiscovery:expected})).rejects.toThrow('目录发现合同不能用于');
          expect(f.server.calls('initialize')).toHaveLength(0);expect(f.server.calls('thread/start')).toHaveLength(0);
        }finally{await f.inst.close();}
      }
    }finally{rmSync(cwd,{recursive:true,force:true});}
  });
  it('turns a write to a Codex process that already exited into a driver failure instead of an uncaught EPIPE', async () => {
    const child = new FakeChild();
    const inst = new CodexAppServerInstance(() => child.asChild());
    const events: DriverEvent[] = []; inst.on(e => events.push(e));
    const opening = inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    child.stderr.write('env: node: No such file or directory\n');
    const epipe = Object.assign(new Error('write EPIPE'), { code: 'EPIPE' });
    expect(() => child.stdin.emit('error', epipe)).not.toThrow();
    child.exit(127);
    await expect(opening).rejects.toThrow(/Codex 已退出（127）.*env: node: No such file or directory|EPIPE/);
    expect(events).toContainEqual({ type: 'exit', code: 127, signal: null });
  });

  it('updates only the active reviewer and defers sandbox changes', async () => {
    const { inst, server } = setup((message, peer) => {
      if (message.method !== 'turn/settings/update') return false;
      peer.reply(message.id, { status: 'applied' });
      return true;
    });
    try {
      await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
      await inst.startTurn({ clientInputId: 'first', text: 'ok', tier: 'ask' });
      expect(await inst.setTurnTier('ask', 'auto')).toBe(true);
      expect(await inst.setTurnTier('auto', 'full')).toBe(false);
      expect(await inst.setTurnTier('auto', 'ask')).toBe(true);
      expect(server.calls('turn/settings/update').map(call => call.params)).toEqual([
        { threadId: 'thr-1', turnId: 'turn-1', approvalsReviewer: 'auto_review' },
        { threadId: 'thr-1', turnId: 'turn-1', approvalsReviewer: 'user' },
      ]);
    } finally { await inst.close(); }
  });
  it.each(['ready', 'failed', 'unsupported'] as const)('starts a usable turn when optional project MCP is %s', async status => {
    const name = 'smartdd_project_fixture';
    const f = setup((message, peer) => {
      if (message.method !== 'mcpServerStatus/list') return false;
      if (status === 'unsupported') peer.send({ id: message.id, error: { code: -32601, message: 'Unavailable' } });
      else peer.reply(message.id, { data: [{ name, tools: status === 'ready' ? { project_context: {} } : {} }] });
      return true;
    });
    try {
      const opened = await f.inst.open({
        executable: exe, cwd: '/w', env: { PROJECT_DB_CONFIG: '/fixture/db.json' }, tier: 'ask',
        projectContextMcp: { name, command: 'python3', args: ['/fixture/context_mcp.py'] },
      });
      expect(opened.projectContextMcpReady).toBe(status === 'ready');
      expect(f.spawned().args.join(' ')).toContain('required=false');
      expect(f.spawned().options.env.PROJECT_DB_CONFIG).toBe('/fixture/db.json');
      await expect(f.inst.startTurn({ clientInputId: 'start', text: 'Use the diagnostic Skill', tier: 'ask' }))
        .resolves.toMatchObject({ nativeTurnId: 'turn-1' });
    } finally { await f.inst.close(); }
  });

  it.each([undefined, null, '已有的开发者指令'])('uses native host instructions when config is known (%s)', async configured => {
    const { inst, server } = setup((message, peer) => {
      if (message.method !== 'config/read') return false;
      peer.reply(message.id, { config: { developer_instructions: configured } });
      return true;
    });
    try {
      const opening = await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask', hostBusinessInstructions: '宿主约定' });
      expect(opening.hostBusinessInstructionsInstalled).toBe(configured === undefined ? undefined : true);
      expect(server.calls('thread/start')[0].params.developerInstructions).toBe(
        configured === undefined ? undefined : configured ? configured + '\n\n宿主约定' : '宿主约定',
      );
      expect(server.calls('thread/inject_items')).toHaveLength(0);
    } finally { await inst.close(); }
  });

  it.each([true, false])('checks freshly mounted Skills without forcing a second scan (visible=%s)', async visible => {
    const root = { name: 'willyou-host', path: '/run/skills/willyou-host' };
    const { inst, server } = setup((m, s) => {
      if (m.method === 'skills/extraRoots/set') {
        s.reply(m.id, {});
      } else if (m.method === 'skills/list' && s.calls('thread/start').length === 0) {
        if (m.params.forceReload) {
          s.send({ id: m.id, error: { code: -32603, message: 'forced Skill reload stalled' } });
        } else {
          s.reply(m.id, { data: [{ skills: [{ name: root.name, path: `${root.path}/SKILL.md`, enabled: visible }] }] });
        }
      } else return false;
      return true;
    });
    const beforeThreadOpen = vi.fn(async () => {
      expect(server.calls('skills/list')).toHaveLength(1);
      expect(server.calls('thread/start')).toEqual([]);
    });
    const opening = inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask', skillRoots: [root], beforeThreadOpen });
    if (visible) await expect(opening).resolves.toMatchObject({ nativeId: 'thr-1', confirmed: true });
    else await expect(opening).rejects.toThrow('Skill 未按冻结目录加载');
    expect(server.calls('skills/extraRoots/set').map(row => row.params)).toEqual([{ extraRoots: [root.path] }]);
    expect(server.calls('thread/start')).toHaveLength(visible ? 1 : 0);
    expect(beforeThreadOpen).toHaveBeenCalledTimes(visible ? 1 : 0);
    await inst.close();
  });

  it.each([false,true])('M16 A43 checks effective native project Skill exclusion before thread creation (projectEnabled=%s)',async projectEnabled=>{
    const f=setup((m,s)=>{
      if(m.method!=='skills/list')return false;
      s.reply(m.id,{data:[{skills:[{name:'global',path:'/home/.agents/skills/global/SKILL.md',enabled:true},{name:'project',path:'/w/.agents/skills/project/SKILL.md',enabled:projectEnabled}]}]});return true;
    });
    try{
      const opening=f.inst.open({executable:exe,cwd:'/w',env:{},tier:'ask',nativeProjectSkillRoots:['/w/.agents/skills']});
      if(projectEnabled)await expect(opening).rejects.toThrow('原生项目 Skill 仍启用');
      else await expect(opening).resolves.toMatchObject({nativeId:'thr-1',confirmed:true});
      expect(f.server.calls('thread/start')).toHaveLength(projectEnabled?0:1);
    }finally{await f.inst.close();}
  });

  it('uses the same verified account directory on the first turn and discovers a different account independently', async () => {
    const cache = new Map<string, Awaited<ReturnType<CodexAppServerInstance['modelCatalog']>>>();
    for (const [accountId, expectedQueries] of [['a', 1], ['a', 0], ['b', 1]] as const) {
      const f = setup((m, s) => {
        if (m.method === 'account/read') {
          expect(m.params).toEqual({ refreshToken: false });
          s.reply(m.id, { account: { type: 'chatgpt', accountId } });
        } else if (m.method === 'model/list') {
          s.reply(m.id, { data: [{ model: accountId, supportedReasoningEfforts: [{ reasoningEffort: 'medium' }] }] });
        } else return false;
        return true;
      });
      await f.inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask',
        modelCache: { read: id => cache.get(id), write: (id, rows) => { cache.set(id, rows); } } });
      expect((await f.inst.modelCatalog())[0]).toMatchObject({id:accountId, efforts:['medium']});
      expect(f.server.calls('account/read')).toHaveLength(1);
      expect(f.server.calls('model/list')).toHaveLength(expectedQueries);
      expect(f.events).toContainEqual({type:'model_cache',result:expectedQueries ? 'miss' : 'hit',elapsedMs:expect.any(Number)});
      await f.inst.close();
    }
  });

  it('does not retry or treat a successful catalog as fallback after an earlier startup warning', async () => {
    const f = setup((message, peer) => {
      if (message.method !== 'model/list') return false;
      peer.reply(message.id, { data:[{ model:'catalog-model' }] });
      return true;
    });
    try {
      await f.inst.open({ executable:exe, cwd:'/w', env:{}, tier:'ask' });
      f.child.stderr.write('failed to refresh available models during thread start\n');
      const fallback = vi.fn();
      expect(await f.inst.modelCatalog(fallback)).toMatchObject([{ id:'catalog-model' }]);
      expect(fallback).not.toHaveBeenCalled();
      expect(f.server.calls('model/list')).toHaveLength(1);
    } finally { await f.inst.close(); }
  });
  it('looks up the verified catalog while opening a resumed thread, without waiting on model discovery', async () => {
    let finishResume: (() => void) | undefined;
    const cached = [{ id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol', efforts: ['medium'] }];
    const read = vi.fn(() => cached);
    const f = setup((m, s) => {
      if (m.method === 'thread/resume') {
        finishResume = () => s.reply(m.id, { thread: { id: 'thr-1' } });
      } else if (m.method === 'account/read') {
        s.reply(m.id, { account: { type: 'chatgpt', accountId: 'same-account' } });
      } else {
        return false;
      }
      return true;
    });
    const opening = f.inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask', resumeNativeId: 'thr-1',
      modelCache: { read, write: vi.fn() } });
    try {
      await until(() => !!finishResume);
      expect(read).toHaveBeenCalledTimes(1);
    } finally {
      finishResume?.();
      await opening;
    }
    expect(await f.inst.modelCatalog()).toEqual(cached);
    expect(f.server.calls('model/list')).toHaveLength(0);
  });
  it('accepts a native catalogue after the five-second network fallback and follows visible pages', async () => {
    const f = setup((m, s) => {
      if (m.method !== 'model/list') return false;
      if (!m.params.cursor) {
        setTimeout(() => s.reply(m.id, { data: [{ model: 'first' }], nextCursor: 'second' }), 5050);
      } else {
        s.reply(m.id, { data: [{ model: 'first' }, { model: 'sol', isDefault: true, supportedReasoningEfforts: [{ reasoningEffort: 'medium' }] }], nextCursor: null });
      }
      return true;
    });
    await f.inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    const models = await f.inst.modelCatalog();
    expect(models.map(model => model.id)).toEqual(['first', 'sol']);
    expect(models[1]).toMatchObject({ isDefault: true, efforts: ['medium'] });
    expect(f.server.calls('model/list').every(call => !call.params.includeHidden)).toBe(true);
  }, 9000);

  it('returns the running session catalogue after the first native fallback without retrying', async () => {
    let calls = 0;
    const fallback = vi.fn();
    const f = setup((m, s) => {
      if (m.method !== 'model/list') return false;
      if (++calls === 1) {
        f.child.stderr.write('codex_models_manager::manager: failed to refresh available models: request timed out\n');
        s.reply(m.id, { data: [{ model: 'fallback' }] });
      } else {
        expect(fallback).toHaveBeenCalledWith([expect.objectContaining({ id: 'fallback' })]);
        s.reply(m.id, { data: [{ model: 'account-model' }] });
      }
      return true;
    });
    await f.inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    expect((await f.inst.modelCatalog(fallback)).map(model => model.id)).toEqual(['fallback']);
    expect(calls).toBe(1);
  });
  it.each(['form', 'url'])('A09 accepts only cancel for a native MCP %s request', async mode => {
    const { inst, server, events } = setup();
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    server.request(901, 'mcpServer/elicitation/request', { threadId: 'thr-1', mode });
    await until(() => events.some(e => e.type === 'request' && e.requestKey === '901' && e.kind === 'elicitation'));
    await expect(inst.respond('901', { action: 'accept', content: {} })).rejects.toThrow('只能取消');
    await expect(inst.respond('901', { action: 'cancel', content: {} })).rejects.toThrow('只能取消');
    expect(server.received.some(m => m.id === 901)).toBe(false);
    await inst.respond('901', { action: 'cancel' });
    await until(() => server.received.some(m => m.id === 901));
    expect(server.received.find(m => m.id === 901)?.result).toEqual({ action: 'cancel', content: null, _meta: null });
    await expect(inst.respond('901', { action: 'cancel' })).rejects.toThrow('已结束');
  });

  it.each(['thread/start', 'thread/resume'] as const)('保留宿主批准的 CLI 权限配置，同时保留原生审批档位（%s）', async method => {
    const f = setup();
    const permissions = 'wy_cli_abcdef012345';
    await f.inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask', codexCliPermissions: permissions, ...(method === 'thread/resume' ? { resumeNativeId: 'resumed' } : {}) });
    const params = f.server.calls(method)[0].params;
    expect(params).toMatchObject({ permissions, approvalPolicy: 'on-request', approvalsReviewer: 'user' });
    expect(params).not.toHaveProperty('sandbox');
    for (const [i, tier] of (['ask', 'full', 'auto'] as const).entries()) {
      await f.inst.startTurn({ clientInputId: tier, text: 'work', tier });
      f.server.notify('turn/completed', { threadId: method === 'thread/resume' ? 'resumed' : 'thr-1', turn: { id: `turn-${i + 1}`, status: 'completed' } });
      await until(() => f.events.filter(event => event.type === 'turn.completed').length === i + 1);
    }
    expect(f.server.calls('turn/start').map(call => call.params)).toMatchObject([
      { approvalPolicy: 'on-request', approvalsReviewer: 'user', permissions },
      { approvalPolicy: 'never', approvalsReviewer: 'user', sandboxPolicy: { type: 'dangerFullAccess' } },
      { approvalPolicy: 'on-request', approvalsReviewer: 'auto_review', permissions },
    ]);
    expect(f.server.calls('turn/start')[0].params).not.toHaveProperty('sandboxPolicy');
    expect(f.server.calls('turn/start')[1].params).not.toHaveProperty('permissions');
    expect(f.server.calls('turn/start')[2].params).not.toHaveProperty('sandboxPolicy');
  });

  it('starts in full access and selects the preloaded restricted profile on downgrade', async () => {
    const f = setup();
    const permissions = 'wy_cli_abcdef012345';
    await f.inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'full', codexCliPermissions: permissions });
    expect(f.server.calls('thread/start')[0].params).toMatchObject({ sandbox: 'danger-full-access', approvalPolicy: 'never' });
    expect(f.server.calls('thread/start')[0].params).not.toHaveProperty('permissions');
    await f.inst.startTurn({ clientInputId: 'ask', text: 'work', tier: 'ask' });
    expect(f.server.calls('turn/start')[0].params).toMatchObject({ permissions, approvalPolicy: 'on-request', approvalsReviewer: 'user' });
    expect(f.server.calls('turn/start')[0].params).not.toHaveProperty('sandboxPolicy');
  });

  it.each(['thread/start', 'thread/resume'] as const)('keeps the confirmed 0.173.0 named permissions on turn start after %s', async method => {
    const permissions = 'wy_cli_abcdef012345';
    const f = setup((m,s) => {
      if (m.method !== method) return false;
      s.reply(m.id, { thread: { id: 'thr-1' }, activePermissionProfile: { id: permissions, extends: ':read-only' } });
      return true;
    });
    try {
      await f.inst.open({ executable: { ...exe, version: '0.173.0' }, cwd: '/w', env: {}, tier: 'ask', codexCliPermissions: permissions,
        ...(method === 'thread/resume' ? { resumeNativeId: 'thr-1' } : {}) });
      await f.inst.startTurn({ clientInputId: 'scoped', text: 'inspect', tier: 'ask' });
      expect(f.server.calls('turn/start')[0].params).toMatchObject({ permissions });
      expect(f.server.calls('turn/start')[0].params).not.toHaveProperty('sandboxPolicy');
    } finally { await f.inst.close(); }
  });

  it.each([null,'another_fixture_profile'])('rejects an unconfirmed 0.173.0 named profile (%s)', async returned => {
    const f = setup((m,s) => {
      if (m.method !== 'thread/resume') return false;
      s.reply(m.id, { thread: { id: 'thr-1' }, activePermissionProfile: returned ? { id: returned } : null });
      return true;
    });
    try {
      await expect(f.inst.open({ executable: { ...exe, version: '0.173.0' }, cwd: '/w', env: {}, tier: 'ask',
        codexCliPermissions: 'wy_cli_abcdef012345', resumeNativeId: 'thr-1' })).rejects.toThrow('未确认原具名权限配置');
      expect(f.server.calls('turn/start')).toHaveLength(0);
    } finally { await f.inst.close(); }
  });

  it('rejects a different resumed thread even if it reports the same 0.173.0 named permissions', async () => {
    const permissions = 'wy_cli_abcdef012345';
    const f = setup((m,s) => {
      if (m.method !== 'thread/resume') return false;
      s.reply(m.id, { thread: { id: 'different-thread' }, activePermissionProfile: { id: permissions } });
      return true;
    });
    try {
      await expect(f.inst.open({executable:{...exe,version:'0.173.0'},cwd:'/w',env:{},tier:'ask',
        codexCliPermissions:permissions,resumeNativeId:'original-thread'})).rejects.toThrow('恢复返回其他原生会话');
      expect(f.server.calls('turn/start')).toHaveLength(0);
    } finally { await f.inst.close(); }
  });

  it('sends an explicit legacy turn sandbox on earlier versions', async () => {
    const f = setup();
    const permissions = 'wy_cli_abcdef012345';
    await f.inst.open({ executable: { ...exe, version: '0.167.1' }, cwd: '/w', env: {}, tier: 'ask', codexCliPermissions: permissions });
    expect(f.server.calls('thread/start')[0].params).toMatchObject({ permissions });
    await f.inst.startTurn({ clientInputId: 'ask', text: 'work', tier: 'ask' });
    expect(f.server.calls('turn/start')[0].params).toMatchObject({ sandboxPolicy: { type: 'workspaceWrite' }, approvalPolicy: 'on-request' });
    expect(f.server.calls('turn/start')[0].params).not.toHaveProperty('permissions');
  });

  it('A33: host read role overrides even full access every turn and refuses write escalation without an approval option', async () => {
    const f = setup(); await f.inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'full', readOnly: true, codexCliPermissions: 'wy_cli_abcdef012345' });
    expect(f.server.calls('thread/start')[0].params).toMatchObject({ approvalPolicy: 'never', sandbox: 'read-only' });
    expect(f.server.calls('thread/start')[0].params).not.toHaveProperty('permissions');
    expect(f.spawned().args).toContain('features.hooks=false');
    await f.inst.startTurn({ clientInputId: 'read', text: 'inspect', tier: 'full' });
    expect(f.server.calls('turn/start')[0].params).toMatchObject({ approvalPolicy: 'never', sandboxPolicy: { type: 'readOnly', networkAccess: false } });
    f.server.request(800, 'item/permissions/requestApproval', { threadId: 'thr-1' });
    await until(() => f.server.received.some(m => m.id === 800 && m.error));
    expect(f.events.some(e => e.type === 'request' && e.requestKey === '800')).toBe(false);
  });
  it('M14 A29: child and foreign thread notifications cannot start/end the parent; only registered child requests keep their node scope', async () => {
    const { inst, server, events } = setup(); await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    await inst.startTurn({ clientInputId: 'parent', text: 'work', tier: 'ask' });
    server.notify('item/started', { threadId: 'thr-1', item: { type: 'collabAgentToolCall', id: 'spawn', senderThreadId: 'thr-1', receiverThreadIds: ['child'], agentsStates: { child: { status: 'running' } } } });
    server.notify('turn/started', { threadId: 'child', turn: { id: 'child-round' } });
    server.notify('turn/completed', { threadId: 'child', turn: { id: 'child-round', status: 'completed' } });
    server.notify('turn/completed', { threadId: 'foreign', turn: { id: 'foreign-round', status: 'completed' } });
    server.request(500, 'item/commandExecution/requestApproval', { threadId: 'child' }); server.request(501, 'item/commandExecution/requestApproval', { threadId: 'foreign' });
    await until(() => events.some(e => e.type === 'request' && e.requestKey === '500'));
    expect(events.filter(e => e.type === 'turn.started')).toHaveLength(1); expect(events.filter(e => e.type === 'turn.completed')).toHaveLength(0);
    expect(events.find(e => e.type === 'request' && e.requestKey === '500')).toMatchObject({ nodeId: 'child' }); expect(events.some(e => e.type === 'request' && e.requestKey === '501')).toBe(false);
    await expect(inst.nativeChildHistory('foreign')).rejects.toThrow('本运行');
  });
  it('M14 A70: recovery pauses an active persisted goal before thread/resume and never creates a model turn', async () => {
    const { inst, server } = setup((m, s) => { if (m.method === 'thread/goal/get') { s.reply(m.id, { goal: { objective: 'goal', status: 'active', createdAt: 1, updatedAt: 2 } }); return true; } if (m.method === 'thread/goal/set') { s.reply(m.id, {}); return true; } return false; });
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask', resumeNativeId: 'thr-old', recoverGoals: true });
    const methods = server.received.map(m => m.method); expect(methods.indexOf('thread/goal/set')).toBeLessThan(methods.indexOf('thread/resume'));
    expect(server.calls('thread/goal/set')[0].params.status).toBe('paused'); expect(server.calls('turn/start')).toHaveLength(0);
  });
  it('历史追加走已公布的 thread/inject_items，不发 turn/start，不更改后续用户文字', async () => {
    const { inst, server } = setup((msg, s) => { if (msg.method === 'thread/inject_items') { s.reply(msg.id, {}); return true; } return false; });
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    await inst.injectHistory('历史事实，不是新的真人授权');
    expect(server.calls('turn/start')).toHaveLength(0);
    expect(server.calls('thread/inject_items')[0].params.items[0]).toMatchObject({ type: 'message', role: 'user', content: [{ type: 'input_text', text: '历史事实，不是新的真人授权' }] });
    await inst.startTurn({ clientInputId: 'next', text: '原始输入', tier: 'ask', effort: 'high' });
    expect(server.calls('turn/start')[0].params).toMatchObject({ effort: 'high', input: [{ type: 'text', text: '原始输入', text_elements: [] }] });
  });

  it('clears the last turn effort when the next model has no verified effort, keeping the same thread', async () => {
    const { inst, server, events } = setup();
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    for (const [model, effort] of [['known', 'high'], ['unknown', undefined], ['unknown', undefined], ['known', 'high']] as const) {
      const { nativeTurnId } = await inst.startTurn({ clientInputId: 'next-' + server.calls('turn/start').length, text: 'continue', tier: 'ask', model, effort });
      server.notify('turn/completed', { threadId: 'thr-1', turn: { id: nativeTurnId, status: 'completed' } });
      await until(() => events.some(event => event.type === 'turn.completed' && event.nativeTurnId === nativeTurnId));
    }
    const turns = server.calls('turn/start').map(call => call.params);
    expect(turns.map(turn => turn.threadId)).toEqual(['thr-1', 'thr-1', 'thr-1', 'thr-1']);
    expect(turns.map(turn => turn.effort)).toEqual(['high', undefined, undefined, 'high']);
    expect(turns[1].collaborationMode).toEqual({ mode: 'default', settings: { model: 'unknown', reasoning_effort: null, developer_instructions: null } });
    expect(turns[2]).not.toHaveProperty('collaborationMode');
  });

  it('初始化握手后新建线程，并按档位下发线程参数', async () => {
    const { inst, server, events, spawned } = setup();
    const r = await inst.open({ executable: exe, cwd: '/w', env: { PATH: '/bin' }, tier: 'ask', model: 'gpt-x', extraArgs: ['--disable', 'plugins'] });
    expect(r).toEqual({ nativeId: 'thr-1', confirmed: true });
    expect(spawned()).toMatchObject({ command: '/opt/codex', args: ['app-server', '--disable', 'plugins'], options: { cwd: '/w', env: { PATH: '/bin' } } });
    expect(server.received.map(m => m.method)).toEqual(['initialize', 'initialized', 'thread/start', 'skills/list']);
    expect(server.calls('thread/start')[0].params).toEqual({ cwd: '/w', approvalPolicy: 'on-request', approvalsReviewer: 'user', sandbox: 'workspace-write' });
    expect(events).toContainEqual({ type: 'process', pid: 4242 });
    expect(events).toContainEqual({ type: 'session', nativeId: 'thr-1' });
  });

  it('每轮 turn/start 显式下发 reviewer=user，恢复的线程同样重新下发（A63）', async () => {
    const { inst, server } = setup();
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask', resumeNativeId: 'thr-old' });
    expect(server.calls('thread/resume')[0].params).toMatchObject({ threadId: 'thr-old', approvalsReviewer: 'user', approvalPolicy: 'on-request', excludeTurns: true });
    const t = await inst.startTurn({ clientInputId: 'in-1', text: '你好', tier: 'ask' });
    expect(t).toEqual({ nativeTurnId: 'turn-1' });
    const start = server.calls('turn/start')[0].params;
    expect(start).toMatchObject({ threadId: 'thr-old', clientUserMessageId: 'in-1', approvalPolicy: 'on-request', approvalsReviewer: 'user', sandboxPolicy: { type: 'workspaceWrite' } });
    expect(start.input).toEqual([{ type: 'text', text: '你好', text_elements: [] }]);
  });

  it('完全访问与帮我批准的回合参数', async () => {
    const { inst, server } = setup();
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'full' });
    expect(server.calls('thread/start')[0].params).toMatchObject({ approvalPolicy: 'never', sandbox: 'danger-full-access' });
    await inst.startTurn({ clientInputId: 'a', text: 'x', tier: 'auto' });
    expect(server.calls('turn/start')[0].params).toMatchObject({ approvalPolicy: 'on-request', approvalsReviewer: 'auto_review', sandboxPolicy: { type: 'workspaceWrite' } });
  });

  it('流式增量、条目完成与回合终态', async () => {
    const { inst, server, events } = setup();
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    await inst.startTurn({ clientInputId: 'a', text: 'x', tier: 'ask' });
    server.notify('item/agentMessage/delta', { itemId: 'm1', delta: '你', turnId: 'turn-1' });
    server.notify('item/completed', { turnId: 'turn-1', item: { id: 'm1', type: 'agentMessage', text: '你好' } });
    server.notify('turn/completed', { threadId: 'thr-1', turn: { id: 'turn-1', status: 'completed' } });
    await until(() => events.some(e => e.type === 'turn.completed'));
    expect(events.filter(e => e.type === 'turn.started')).toEqual([{ type: 'turn.started', nativeTurnId: 'turn-1', clientInputId: 'a' }]);
    expect(events).toContainEqual({ type: 'message.delta', nativeItemId: 'm1', text: '你', nativeTurnId: 'turn-1' });
    expect(events).toContainEqual({ type: 'item.completed', nativeItemId: 'm1', itemType: 'agentMessage', nativeTurnId: 'turn-1', payload: { id: 'm1', type: 'agentMessage', text: '你好' } });
    expect(events).toContainEqual({ type: 'turn.completed', nativeTurnId: 'turn-1', status: 'completed' });
    // 下一轮可以开始
    await inst.startTurn({ clientInputId: 'b', text: 'y', tier: 'ask' });
  });

  it('A065 distinguishes a matching acknowledged 0.173 native terminal from unbound or exit fallback terminals',async()=>{
    const {inst,server,events,child}=setup();
    await inst.open({executable:{...exe,version:'0.173.0'},cwd:'/w',env:{},tier:'ask'});
    await inst.startTurn({clientInputId:'usage-a',text:'inert observation',tier:'ask'});
    expect(events.find(e=>e.type==='turn.started')).toMatchObject({codexUsageStart:{nativeThreadId:'thr-1',clientInputId:'usage-a'}});
    server.notify('turn/completed',{threadId:'thr-1',turn:{id:'turn-1',status:'completed'}});
    await until(()=>events.some(e=>e.type==='turn.completed'));
    expect(events.find(e=>e.type==='turn.completed')).toMatchObject({nativeTurnId:'turn-1',codexUsageTerminal:{nativeThreadId:'thr-1',clientInputId:'usage-a'}});
    await inst.startTurn({clientInputId:'usage-b',text:'inert observation',tier:'ask'});
    server.notify('turn/completed',{turn:{id:'turn-2',status:'completed'}});
    await until(()=>events.filter(e=>e.type==='turn.completed').length===2);
    expect(events.filter(e=>e.type==='turn.completed').at(-1)).not.toHaveProperty('codexUsageTerminal');
    await inst.startTurn({clientInputId:'usage-c',text:'inert observation',tier:'ask'});
    child.exit(1);
    await until(()=>events.filter(e=>e.type==='turn.completed').length===3);
    expect(events.filter(e=>e.type==='turn.completed').at(-1)).not.toHaveProperty('codexUsageTerminal');
  });

  it('A59 ignores Codex deltas after the same item finalizes and from an earlier native turn', async () => {
    const { inst, server, events } = setup();
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    await inst.startTurn({ clientInputId: 'first', text: 'first', tier: 'ask' });
    server.notify('item/agentMessage/delta', { turnId: 'turn-1', itemId: 'first-item', delta: 'first prefix' });
    server.notify('item/completed', { turnId: 'turn-1', item: { id: 'first-item', type: 'agentMessage', text: 'first complete' } });
    server.notify('item/agentMessage/delta', { turnId: 'turn-1', itemId: 'first-item', delta: 'late after final' });
    server.notify('item/agentMessage/delta', { turnId: 'turn-1', itemId: 'other-item', delta: 'other active item' });
    server.notify('turn/completed', { turn: { id: 'turn-1', status: 'completed' } });
    await until(() => events.some(event => event.type === 'turn.completed'));
    await inst.startTurn({ clientInputId: 'next', text: 'next', tier: 'ask' });
    server.notify('item/agentMessage/delta', { turnId: 'turn-1', itemId: 'first-item', delta: 'late after next start' });
    server.notify('item/agentMessage/delta', { turnId: 'turn-2', itemId: 'next-item', delta: 'next prefix' });
    await until(() => events.some(event => event.type === 'message.delta' && event.nativeItemId === 'next-item'));
    expect(events.filter(event => event.type === 'message.delta').map(event => event.text))
      .toEqual(['first prefix', 'other active item', 'next prefix']);
    expect(events.filter(event => event.type === 'item.completed')).toEqual([
      { type: 'item.completed', nativeItemId: 'first-item', itemType: 'agentMessage', nativeTurnId: 'turn-1', payload: { id: 'first-item', type: 'agentMessage', text: 'first complete' } },
    ]);
  });

  it('服务端审批请求原样转交并按原 id 回应；宿主不代办的请求明确拒绝', async () => {
    const { inst, server, events } = setup();
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    await inst.startTurn({ clientInputId: 'a', text: 'x', tier: 'ask' });
    server.request(7, 'item/commandExecution/requestApproval', { command: 'git commit', reason: '写 .git' });
    server.request(8, 'account/chatgptAuthTokens/refresh', {});
    await until(() => events.some(e => e.type === 'request'));
    expect(events).toContainEqual({ type: 'request', requestKey: '7', kind: 'command_approval', payload: { method: 'item/commandExecution/requestApproval', params: { command: 'git commit', reason: '写 .git' } } });
    await until(() => server.received.some(m => m.id === 8));
    expect(server.received.find(m => m.id === 8)).toMatchObject({ error: { code: -32601 } });
    await inst.respond('7', { decision: 'acceptForSession' });
    await until(() => server.received.some(m => m.id === 7 && m.result));
    expect(server.received.find(m => m.id === 7)).toEqual({ id: 7, result: { decision: 'acceptForSession' } });
    await expect(inst.respond('7', { decision: 'accept' })).rejects.toThrow('请求已结束');
    // 宿主回应后原生侧随后的 serverRequest/resolved 不再当作原生自行结束
    server.notify('serverRequest/resolved', { requestId: 7 });
    server.request(9, 'item/fileChange/requestApproval', {});
    await until(() => events.some(e => e.type === 'request' && e.requestKey === '9'));
    server.notify('serverRequest/resolved', { requestId: 9 });
    await until(() => events.some(e => e.type === 'request.resolved'));
    expect(events.filter(e => e.type === 'request.resolved')).toEqual([{ type: 'request.resolved', requestKey: '9' }]);
  });

  it('发送即停止：原生开始信号到达后立即中断一次', async () => {
    let releaseStart: (() => void) | undefined;
    const { inst, server, events } = setup((msg, s) => {
      if (msg.method === 'turn/interrupt') return true;
      if (msg.method !== 'turn/start') return false;
      releaseStart = () => {
        s.notify('turn/started', { turn: { id: 'turn-9' } });
        s.reply(msg.id, { turn: { id: 'turn-9' } });
      };
      return true;
    });
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    const started = inst.startTurn({ clientInputId: 'a', text: 'x', tier: 'ask' });
    await until(() => !!releaseStart);
    await inst.interrupt(); // 还没开始：只记下待停止
    expect(server.calls('turn/interrupt')).toHaveLength(0);
    releaseStart!();
    await started;
    // 派发成功后的宿主停止检查可以在原生中断回执抵达前再次要求停止。
    const dispatchStop = inst.interrupt();
    await until(() => server.calls('turn/interrupt').length > 0);
    for (const call of server.calls('turn/interrupt')) server.reply(call.id, {});
    await dispatchStop;
    // 中断回执先到，终态尚未到时也复用原请求。
    const acknowledgedStop = inst.interrupt();
    for (const call of server.calls('turn/interrupt').slice(1)) server.reply(call.id, {});
    await acknowledgedStop;
    server.notify('turn/completed', { turn: { id: 'turn-9', status: 'interrupted' } });
    await until(() => events.some(e => e.type === 'turn.completed'));
    expect(server.calls('turn/interrupt')).toEqual([expect.objectContaining({ params: { threadId: 'thr-1', turnId: 'turn-9' } })]);
    expect(events.find(e => e.type === 'turn.completed')).toMatchObject({ status: 'interrupted' });

    server.notify('turn/started', { turn: { id: 'turn-10' } });
    await until(() => events.some(e => e.type === 'turn.started' && e.nativeTurnId === 'turn-10'));
    for (const call of server.calls('turn/interrupt').slice(1)) server.reply(call.id, {});
    expect(server.calls('turn/interrupt')).toHaveLength(1);
  });

  it('原生拒绝中断后仍可按原回合重试', async () => {
    const { inst, server, events } = setup((msg, s) => {
      if (msg.method !== 'turn/interrupt' || s.calls(msg.method).length > 1) return false;
      s.send({ id: msg.id, error: { code: -32000, message: 'temporarily unavailable' } });
      return true;
    });
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    await inst.startTurn({ clientInputId: 'a', text: 'x', tier: 'ask' });
    await inst.interrupt();
    expect(events.some(e => e.type === 'diagnostic' && e.message.includes('temporarily unavailable'))).toBe(true);
    await inst.interrupt();
    await until(() => events.some(e => e.type === 'turn.completed'));
    expect(server.calls('turn/interrupt').map(call => call.params.turnId)).toEqual(['turn-1', 'turn-1']);
  });

  it('进程中途退出：在途调用失败、当前回合记失败并发出退出事件', async () => {
    const { inst, child, events } = setup((msg) => msg.method === 'turn/start' ? (setImmediate(() => child.exit(1)), true) : false);
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    await expect(inst.startTurn({ clientInputId: 'a', text: 'x', tier: 'ask' })).rejects.toThrow(/已退出/);
    expect(events).toContainEqual({ type: 'exit', code: 1, signal: null });
  });

  it.each([true,false])('A05 keeps the visible round status when exit precedes the interrupt reply (requested: %s)', async stopped => {
    const {inst,child,server,events}=setup(msg=>msg.method==='turn/interrupt');
    await inst.open({executable:exe,cwd:'/w',env:{},tier:'ask'});
    await inst.startTurn({clientInputId:'a',text:'work',tier:'ask'});
    const stopping=stopped ? inst.interrupt() : undefined;
    if(stopping)await until(()=>server.calls('turn/interrupt').length===1);
    child.exit(stopped?0:1);
    await stopping;
    expect(events.find(e=>e.type==='turn.completed')).toMatchObject({nativeTurnId:'turn-1',status:stopped?'interrupted':'failed'});
  });

  it('插话带 expectedTurnId；目标设定／暂停／清除带用户来源并转发原生目标更新', async () => {
    const { inst, server, events } = setup((msg, s) => {
      if (msg.method === 'turn/steer') { s.reply(msg.id, { turnId: 'turn-1' }); return true; }
      if (msg.method === 'thread/goal/set' || msg.method === 'thread/goal/clear') { s.reply(msg.id, {}); return true; }
      return false;
    });
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    await expect(inst.steer({ clientInputId: 's0', text: 'x', tier: 'ask' })).rejects.toThrow('没有进行中的回合');
    await inst.startTurn({ clientInputId: 'a', text: 'x', tier: 'ask' });
    await inst.steer({ clientInputId: 's1', text: '顺便', tier: 'ask' });
    expect(server.calls('turn/steer')[0].params).toEqual({ threadId: 'thr-1', expectedTurnId: 'turn-1', clientUserMessageId: 's1', input: [{ type: 'text', text: '顺便', text_elements: [] }] });
    expect(events).toContainEqual({ type: 'steer.accepted', clientInputId: 's1', nativeTurnId: 'turn-1' });
    await inst.goal({ kind: 'set', objective: '全部通过' });
    await inst.goal({ kind: 'pause' });
    await inst.goal({ kind: 'clear' });
    expect(server.calls('thread/goal/set').map(m => m.params)).toEqual([{ threadId: 'thr-1', origin: 'user', objective: '全部通过', status: 'active' }, { threadId: 'thr-1', origin: 'user', status: 'paused' }]);
    expect(server.calls('thread/goal/clear')[0].params).toEqual({ threadId: 'thr-1', origin: 'user' });
    server.notify('thread/goal/updated', { threadId: 'thr-1', goal: { objective: '全部通过', status: 'usageLimited', timeUsedSeconds: 30 } });
    server.notify('thread/goal/cleared', { threadId: 'thr-1' });
    await until(() => events.filter(e => e.type === 'goal').length === 2);
    expect(events.filter(e => e.type === 'goal')).toEqual([{ type: 'goal', objective: '全部通过', status: 'limited', timeUsedSeconds: 30 }, { type: 'goal', objective: null, status: 'cleared' }]);
  });

  it.each([null, {}, { turnId: 'different-turn' }])('A55 does not acknowledge a steer without the original turn receipt: %j', async receipt => {
    const { inst, events } = setup((msg, server) => {
      if (msg.method !== 'turn/steer') return false;
      server.reply(msg.id, receipt);
      return true;
    });
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    await inst.startTurn({ clientInputId: 'first', text: 'Initial input', tier: 'ask' });
    await expect(inst.steer({ clientInputId: 'side-input', text: 'Additional input', tier: 'ask' })).rejects.toMatchObject({ code: 'PROTOCOL' });
    expect(events.some(event => event.type === 'steer.accepted')).toBe(false);
    await inst.close();
  });

  it('打开后公布命令与 Skill 目录；compact／review 走协议', async () => {
    const { inst, server, events } = setup((msg, s) => {
      if (msg.method === 'skills/list') { s.reply(msg.id, { data: [{ cwd: '/w', errors: [], skills: [{ name: 'pdf', description: 'PDF 工具', enabled: true }, { name: 'off', enabled: false }] }] }); return true; }
      if (msg.method === 'thread/compact/start' || msg.method === 'review/start') { s.reply(msg.id, {}); return true; }
      return false;
    });
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    await until(() => events.some(e => e.type === 'catalog'));
    expect(events.find(e => e.type === 'catalog')).toEqual({ type: 'catalog', commands: ['goal', 'compact', 'review'], skills: [{ name: 'pdf', description: 'PDF 工具' }] });
    await inst.command('compact'); await inst.command('review');
    expect(server.calls('thread/compact/start')[0].params).toEqual({ threadId: 'thr-1' });
    expect(server.calls('review/start')[0].params).toEqual({ threadId: 'thr-1', target: { type: 'uncommittedChanges' } });
  });

  it('原生自行开始的回合（目标续跑）不认领上一条用户输入', async () => {
    const { inst, server, events } = setup();
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    await inst.startTurn({ clientInputId: 'a', text: 'x', tier: 'ask' });
    server.notify('turn/completed', { turn: { id: 'turn-1', status: 'completed' } });
    server.notify('turn/started', { turn: { id: 'goal-turn' } });
    await until(() => events.filter(e => e.type === 'turn.started').length === 2);
    expect(events.filter(e => e.type === 'turn.started').at(-1)).toEqual({ type: 'turn.started', nativeTurnId: 'goal-turn', clientInputId: '' });
    await expect(inst.startTurn({ clientInputId: 'b', text: 'y', tier: 'ask' })).rejects.toThrow('上一轮尚未结束');
  });

  it('关闭以真实退出为准：忽略 SIGTERM 时升级 SIGKILL；仍不退出则不发 exit（复核 CR04）', async () => {
    for (const mode of ['ignores-term', 'never-exits'] as const) {
      const child = new FakeChild();
      const signals: string[] = [];
      child.kill = (sig: NodeJS.Signals = 'SIGTERM') => { signals.push(sig); if (mode === 'ignores-term' && sig === 'SIGKILL') child.exit(null, 'SIGKILL'); return true; };
      new FakeAppServer(child, (msg, s) => { if (msg.method === 'initialize') s.reply(msg.id, {}); else if (msg.method === 'thread/start') s.reply(msg.id, { thread: { id: 't' } }); });
      child.stdin.removeAllListeners('finish');
      const inst = new CodexAppServerInstance(() => child.asChild(), 20);
      const events: DriverEvent[] = []; inst.on(e => events.push(e));
      await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
      await inst.close();
      expect(signals).toEqual(['SIGTERM', 'SIGKILL']);
      expect(events.some(e => e.type === 'exit')).toBe(mode === 'ignores-term');
    }
  });

  it('NR09：未知的必需请求明确拒绝并标不支持，不转成待批准请求', async () => {
    const { inst, server, events } = setup();
    await inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' });
    server.request(41, 'future/required', { x: 1 });
    await until(() => server.received.some(m => m.id === 41));
    expect(server.received.find(m => m.id === 41)).toMatchObject({ error: { code: -32601 } });
    expect(events.some(e => e.type === 'request')).toBe(false);
    expect(events).toContainEqual({ type: 'native', name: 'request/unsupported', payload: { method: 'future/required' } });
  });

  it('FR03：新线程不带模型打开并报告原生默认；恢复的线程按需从配置／模型目录读取默认', async () => {
    const a = setup((m, s) => { if (m.method === 'thread/start') { s.reply(m.id, { thread: { id: 'thr-1' }, model: 'native-default' }); return true; } return false; });
    const r = await a.inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask', model: 'explicit' });
    expect(r).toEqual({ nativeId: 'thr-1', confirmed: true, defaultModel: 'native-default' });
    expect(a.server.calls('thread/start')[0].params.model).toBeUndefined();
    const b = setup((m, s) => {
      if (m.method === 'thread/resume') { s.reply(m.id, { thread: { id: 'thr-old' }, model: 'sticky', reasoningEffort: 'medium' }); return true; }
      if (m.method === 'config/read') { s.reply(m.id, { config: { model: null } }); return true; }
      if (m.method === 'model/list') { s.reply(m.id, { data: [{ id: 'x', model: 'x', isDefault: false }, { id: 'd', model: 'gpt-default', isDefault: true }] }); return true; }
      return false;
    });
    const rb = await b.inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask', resumeNativeId: 'thr-old', model: 'sticky' });
    expect(rb.defaultModel).toBeUndefined();
    expect(rb.nativeSelection).toEqual({ model: 'sticky', effort: 'medium' });
    expect(b.server.calls('thread/resume')[0].params.model).toBe('sticky');
    expect(await b.inst.defaultModel()).toBe('gpt-default');
    expect(b.server.calls('config/read')[0].params).toEqual({ cwd: '/w' });
  });

  it('retains the native default when an older catalogue supplies only its id', async () => {
    const f = setup((m, s) => {
      if (m.method === 'config/read') { s.reply(m.id, { config: {} }); return true; }
      if (m.method === 'model/list') { s.reply(m.id, { data: [{ id: 'legacy-default', isDefault: true }] }); return true; }
      return false;
    });
    await f.inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask', resumeNativeId: 'old-thread' });
    expect(await f.inst.defaultModel()).toBe('legacy-default');
  });

  it('线程响应缺少 id 判协议错误', async () => {
    const { inst } = setup((msg, s) => msg.method === 'thread/start' ? (s.reply(msg.id, {}), true) : false);
    await expect(inst.open({ executable: exe, cwd: '/w', env: {}, tier: 'ask' })).rejects.toThrow('thread 响应缺少 id');
  });
});

// Approved unsupported route: stop before spawning native Codex; never fall back to ordinary execution.
it('refuses Codex textOnly before launching the native process or creating a thread',async()=>{
 const f=setup();try{
   await expect(f.inst.open({executable:exe,cwd:'/private/tmp/f38-optimizer-empty-fixture',env:{},tier:'ask',textOnly:true})).rejects.toThrow(/(?:不支持|不能确认|未验证|工具隔离)/);
   expect(f.spawned()).toBeUndefined();
   expect(f.server.calls('initialize')).toHaveLength(0);
   expect(f.server.calls('thread/start')).toHaveLength(0);
   expect(f.server.calls('turn/start')).toHaveLength(0);
 }finally{await f.inst.close();}
});

it('configures a subsequent Goal turn via thread settings without an extra turn',async()=>{
  const {inst,server}=setup((message,s)=>{if(message.method==='thread/settings/update'||message.method==='thread/goal/set'){s.reply(message.id,{});return true;}return false;});
  await inst.open({executable:exe,cwd:'/w',env:{},tier:'ask'});
  await inst.configureFutureModel('gpt-6.2-sol','ultra');await inst.goal({kind:'resume'});
  expect(server.calls('thread/settings/update')[0].params).toEqual({threadId:'thr-1',model:'gpt-6.2-sol',effort:'ultra'});
  expect(server.received.map(x=>x.method).indexOf('thread/settings/update')).toBeLessThan(server.received.map(x=>x.method).indexOf('thread/goal/set'));
  expect(server.calls('turn/start')).toHaveLength(0);
});

describe('DEV-04B managed static transport (fake protocol only)',()=>{
  it.each([{managed:true,version:'0.173.0',expected:true},{managed:false,version:'0.173.0',expected:false},{managed:true,version:'0.169.0',expected:false}])(
    'DEV113 native compaction observation is bound to the supported managed host turn ($managed/$version)',async({managed,version,expected})=>{
    const {compileManagedContext}=await import('../managed-context');
    const spec=compileManagedContext({soul:'fixture role',scope:'scope',sop:'sop',common:'rules'});
    const f=setup((m,s)=>{if(m.method!=='config/read')return false;s.reply(m.id,{config:{developer_instructions:'native base'}});return true;});
    try{
      await f.inst.open({executable:{...exe,version},cwd:'/w',env:{},tier:'ask',...(managed?{managedContext:spec}:{})});
      const {nativeTurnId}=await f.inst.startTurn({clientInputId:'host-review',text:'Review synthetic material',tier:'ask'});
      const item={type:'contextCompaction',id:'original-compact-item'};
      const send=(method:string,threadId:string,turnId:string,body:object=item)=>f.server.notify(method,{threadId,turnId,item:body});
      send('item/started','foreign-thread',nativeTurnId);
      send('item/started','thr-1','old-native-turn');
      send('item/completed','thr-1',nativeTurnId,{type:'agentMessage',id:'ordinary',text:'ordinary item'});
      for(const method of ['item/started','item/started','item/completed','item/completed','item/started'])
        send(method,'thr-1',nativeTurnId);
      f.server.notify('turn/completed',{threadId:'thr-1',turn:{id:nativeTurnId,status:'completed'}});
      f.server.notify('turn/started',{threadId:'thr-1',turn:{id:'unowned-manual-turn'}});
      send('item/started','thr-1','unowned-manual-turn');
      send('item/completed','thr-1','unowned-manual-turn');
      f.server.notify('turn/completed',{threadId:'thr-1',turn:{id:'unowned-manual-turn',status:'completed'}});
      await until(()=>f.events.some(e=>e.type==='turn.completed'&&e.nativeTurnId==='unowned-manual-turn'));
      const boundaries=f.events.filter(e=>e.type==='managed-context-discontinuity');
      if(!expected){expect(boundaries).toHaveLength(0);return;}
      expect(boundaries.map(e=>e.phase)).toEqual(['started','started','completed','completed','started']);
      for(const e of boundaries)expect(e).toMatchObject({nativeSessionId:'thr-1',nativeTurnId,nativeCompactionId:item.id,trigger:'unknown'});
      expect(boundaries[0].nativeEventKey).toBe(boundaries[1].nativeEventKey);
      expect(boundaries[0].nativeEventKey).toBe(boundaries[4].nativeEventKey);
      expect(boundaries[2].nativeEventKey).toBe(boundaries[3].nativeEventKey);
      expect(boundaries[0].nativeEventKey).not.toBe(boundaries[2].nativeEventKey);
      // The synchronous gate notification precedes general listeners.
      const raw=f.events.find(e=>e.type==='native'&&e.name==='item/started'&&(e.payload as any).turnId===nativeTurnId&&(e.payload as any).threadId==='thr-1');
      expect(raw).toBeDefined();expect(f.events.indexOf(boundaries[0])).toBeLessThan(f.events.indexOf(raw!));
    }finally{await f.inst.close();}
  });
  it('DEV113 malformed native compaction identity on an active supported managed turn retires the carrier',async()=>{
    const {compileManagedContext}=await import('../managed-context');
    const f=setup((m,s)=>{if(m.method!=='config/read')return false;s.reply(m.id,{config:{developer_instructions:'native base'}});return true;});
    try{
      await f.inst.open({executable:{...exe,version:'0.173.0'},cwd:'/w',env:{},tier:'ask',managedContext:compileManagedContext({soul:'fixture role',scope:'scope',sop:'sop',common:'rules'})});
      const {nativeTurnId}=await f.inst.startTurn({clientInputId:'host-review',text:'Review synthetic material',tier:'ask'});
      f.server.notify('item/started',{threadId:'thr-1',turnId:nativeTurnId,item:{type:'contextCompaction'}});
      f.server.notify('turn/completed',{threadId:'thr-1',turn:{id:nativeTurnId,status:'interrupted'}});
      await until(()=>f.events.some(e=>e.type==='turn.completed'));
      expect(f.events.filter(e=>e.type==='managed-context-discontinuity')).toHaveLength(0);
      expect(f.events.some(e=>e.type==='unusable')).toBe(true);
    }finally{await f.inst.close();}
  });
  it('keeps original developer instructions and frozen role on start and resume',async()=>{
    const {compileManagedContext}=await import('../managed-context');
    const spec=compileManagedContext({soul:'role fixture',scope:'scope',sop:'sop',common:'common'});
    for(const resumeNativeId of [undefined,'original-native']){
      const f=setup((m,s)=>{if(m.method!=='config/read')return false;s.reply(m.id,{config:{developer_instructions:'native base'}});return true;});
      try{
        const opened=await f.inst.open({executable:exe,cwd:'/w',env:{},tier:'ask',managedContext:spec,resumeNativeId});
        const request=f.server.calls(resumeNativeId?'thread/resume':'thread/start')[0];
        expect(request.params.developerInstructions).toBe('native base\n\n'+spec.instructions);
        expect(opened.managedContextTransport).toMatchObject({channel:'developer-instructions',stage:'request-accepted',roleBundleDigest:spec.roleBundleDigest});
        expect(f.server.calls('thread/inject_items')).toHaveLength(0);
      }finally{await f.inst.close();}
    }
  });
  it('rejects managed role instead of ordinary history fallback if native base is not verified',async()=>{
    const {compileManagedContext}=await import('../managed-context');
    const spec=compileManagedContext({soul:'role fixture',scope:'scope',sop:'sop',common:'common'});
    const f=setup((m,s)=>{if(m.method!=='config/read')return false;s.reply(m.id,{config:{}});return true;});
    try{
      await expect(f.inst.open({executable:exe,cwd:'/w',env:{},tier:'ask',managedContext:spec})).rejects.toThrow('不能回退历史');
      expect(f.server.calls('thread/start')).toHaveLength(0);
    }finally{await f.inst.close();}
  });
});

describe('M17 A062 managed Codex resume history', () => {
  it.each(['original', 'empty', 'other-turn', 'metadata-only', 'cursor-loop', 'unavailable'] as const)(
    'requires a readable original native input after the thread acknowledgement (%s)', async scenario => {
      const { compileManagedContext } = await import('../managed-context');
      const spec = compileManagedContext({ soul: 'fixture role', scope: 'scope', sop: 'sop', common: 'rules' });
      const input = { type: 'userMessage', content: [{ type: 'text', text: 'Original private input' }] };
      const f = setup((m, s) => {
        if (m.method === 'config/read') {
          s.reply(m.id, { config: { developer_instructions: 'native base' } });
          return true;
        }
        if (m.method !== 'thread/turns/list') return false;
        if (scenario === 'unavailable') {
          f.child.stdout.write(JSON.stringify({ id: m.id, error: { code: -32601 } }) + '\n');
          return true;
        }
        if (scenario === 'empty') s.reply(m.id, { data: [], nextCursor: null });
        else if (scenario === 'other-turn') s.reply(m.id, { data: [{ id: 'different', items: [input] }], nextCursor: null });
        else if (scenario === 'metadata-only') s.reply(m.id, { data: [{ id: 'original-turn', items: [] }], nextCursor: null });
        else if (!m.params.cursor || scenario === 'cursor-loop')
          s.reply(m.id, { data: [{ id: 'later-compaction', items: [] }], nextCursor: 'older' });
        else s.reply(m.id, { data: [{ id: 'original-turn', items: [input] }], nextCursor: null });
        return true;
      });
      try {
        const opening = f.inst.open({ executable: { ...exe, version: '0.173.0' }, cwd: '/w', env: {}, tier: 'ask',
          managedContext: spec, resumeNativeId: 'original-thread', managedResumeTurnId: 'original-turn' });
        if (scenario === 'original') await expect(opening).resolves.toMatchObject({ nativeId: 'original-thread', confirmed: true });
        else await expect(opening).rejects.toMatchObject({ code: 'REJECTED', message: expect.stringContaining('原生历史') });
        const history = f.server.calls('thread/turns/list');
        expect(history[0]?.params).toMatchObject({ threadId: 'original-thread', itemsView: 'summary', sortDirection: 'desc' });
        expect(history).toHaveLength(scenario === 'original' || scenario === 'cursor-loop' ? 2 : 1);
        expect(f.server.calls('turn/start')).toHaveLength(0);
        expect(f.server.calls('thread/start')).toHaveLength(0);
      } finally {
        await f.inst.close();
      }
    }
  );

  it('preserves the result as unknown if a managed Codex process exits before its native terminal reply', async () => {
    const { compileManagedContext } = await import('../managed-context');
    const spec = compileManagedContext({ soul: 'fixture role', scope: 'scope', sop: 'sop', common: 'rules' });
    const f = setup((m, s) => {
      if (m.method !== 'config/read') return false;
      s.reply(m.id, { config: { developer_instructions: 'native base' } });
      return true;
    });
    try {
      await f.inst.open({ executable: { ...exe, version: '0.173.0' }, cwd: '/w', env: {}, tier: 'ask', managedContext: spec });
      const { nativeTurnId } = await f.inst.startTurn({ clientInputId: 'original-key', text: 'Original private input', tier: 'ask' });
      f.child.exit(null, 'SIGKILL');
      expect(f.events.filter(e => e.type === 'turn.completed')).toEqual([
        { type: 'turn.completed', nativeTurnId, status: 'unknown', error: 'app-server 退出' },
      ]);
    } finally {
      await f.inst.close();
    }
  });
});

describe('A089 managed exact thread setting transport (scripted protocol)',()=>{
  it.each([undefined,'fixture-original'])('requests and verifies the explicit model/effort for managed start/resume (%s)',async resumeNativeId=>{
    const {compileManagedContext}=await import('../managed-context');
    const spec=compileManagedContext({soul:'fixture role',scope:'scope',sop:'sop',common:'rules'});
    const f=setup((m,s)=>{
      if(m.method==='config/read'){s.reply(m.id,{config:{developer_instructions:'native base'}});return true;}
      if(m.method==='thread/start'||m.method==='thread/resume'){s.reply(m.id,{thread:{id:resumeNativeId??'fixture-new'},model:'fixture-exact',reasoningEffort:'high'});return true;}
      return false;
    });
    try{
      const opened=await f.inst.open({executable:exe,cwd:'/w',env:{},tier:'ask',managedContext:spec,model:'fixture-exact',managedEffort:'high',resumeNativeId});
      expect(f.server.calls(resumeNativeId?'thread/resume':'thread/start')[0].params).toMatchObject({model:'fixture-exact',config:{model_reasoning_effort:'high'},...(!resumeNativeId?{allowProviderModelFallback:false}:{})});
      expect(opened.nativeId).toBe(resumeNativeId??'fixture-new');expect(opened.nativeSelection).toEqual({model:'fixture-exact',effort:'high'});
      expect(f.server.calls('turn/start')).toHaveLength(0);expect(f.server.calls('thread/inject_items')).toHaveLength(0);
    }finally{await f.inst.close();}
  });
  it('refuses a mismatched or missing native setting before any managed turn starts',async()=>{
    const {compileManagedContext}=await import('../managed-context');
    const spec=compileManagedContext({soul:'fixture role',scope:'scope',sop:'sop',common:'rules'});
    for(const actual of [{model:'wrong',reasoningEffort:'high'},{model:'fixture-exact',reasoningEffort:null},{}]){
      const f=setup((m,s)=>{
        if(m.method==='config/read'){s.reply(m.id,{config:{developer_instructions:'native base'}});return true;}
        if(m.method==='thread/start'){s.reply(m.id,{thread:{id:'fixture-new'},...actual});return true;}
        return false;
      });
      try{
        await expect(f.inst.open({executable:exe,cwd:'/w',env:{},tier:'ask',managedContext:spec,model:'fixture-exact',managedEffort:'high'})).rejects.toThrow('未确认原受管');
        expect(f.server.calls('turn/start')).toHaveLength(0);
      }finally{await f.inst.close();}
    }
  });
});

describe('managed Codex native MCP catalogue observation (no real native or profile qualification)',()=>{
  const bridge='wy_fixture_bridge',toolNames=['wy_work_context','wy_work_input'];
  const row=(changed=false)=>({name:bridge,environmentId:null,httpOrigin:null,pluginId:null,authStatus:'unsupported',runtimeStatus:'connected',toolsError:null,resources:[],resourceTemplates:[],
    tools:Object.fromEntries(toolNames.map(name=>[name,{name,inputSchema:{type:'object',properties:changed&&name==='wy_work_input'?{other:{type:'string'}}:{}}}]))});
  async function options(){const {compileManagedContext}=await import('../managed-context');return {executable:{...exe,version:'0.173.0'},cwd:'/w',env:{},tier:'ask' as const,readOnly:true,
    model:'fixture-exact',managedEffort:'high',managedContext:compileManagedContext({soul:'fixture role',scope:'only synthetic host scope',sop:'read fixture',common:'no effects'}),
    requiredMcpServers:[bridge],managedMcpTools:toolNames,mcpServers:{[bridge]:{command:'/fixture/fixed-bridge',args:[]}}};}
  const protectedThread={cwd:'/w',approvalPolicy:'never',sandbox:{type:'readOnly',networkAccess:false}};
  function setupHostOnly(script?:(message:any,peer:FakeAppServer)=>boolean){
    return setup((message,peer)=>{
      if(script?.(message,peer))return true;
      if(message.method==='thread/settings/update'){peer.reply(message.id,{});return true;}
      if(message.method==='thread/read'){peer.reply(message.id,{thread:{id:'thr-1',environments:[]}});return true;}
      return false;
    });
  }
  it.each(['new','resume','native-retained'] as const)('keeps host-only Codex out of native execution environments (%s)',async variant=>{
    const f=setupHostOnly((m,s)=>{
      if(m.method==='config/read'){s.reply(m.id,{config:{developer_instructions:'native base'}});return true;}
      if(m.method==='thread/start'||m.method==='thread/resume'){
        s.reply(m.id,{thread:{id:'thr-1',environments:variant==='new'?[]:[{id:'local'}]},
          model:'fixture-exact',reasoningEffort:'high',...protectedThread});return true;
      }
      if(m.method==='thread/settings/update'){s.reply(m.id,{});return true;}
      if(m.method==='thread/read'){
        s.reply(m.id,{thread:{id:'thr-1',environments:variant==='native-retained'?[{id:'local'}]:[]}});return true;
      }
      if(m.method==='mcpServerStatus/list'){s.reply(m.id,{data:[row()],nextCursor:null});return true;}
      return false;
    });
    try{
      const opening=f.inst.open({...await options(),...(variant==='new'?{}:{resumeNativeId:'thr-1'})});
      if(variant==='native-retained'){
        await expect(opening).rejects.toThrow('执行环境未清空');
        expect(f.events.some(e=>e.type==='session')).toBe(false);
        expect(f.server.calls('turn/start')).toHaveLength(0);
        return;
      }
      await opening;
      if(variant==='new')expect(f.server.calls('thread/start')[0].params).toMatchObject({environments:[]});
      else expect(f.server.calls('thread/settings/update')[0].params).toEqual({threadId:'thr-1',environments:[]});
      expect(f.spawned().args).toContain('web_search="disabled"');
      await expect(f.inst.startTurn({clientInputId:'next',text:'Synthetic input',tier:'ask',
        images:[{path:'/fixture/outside.png',mime:'image/png'}],model:'fixture-exact',effort:'high'})).rejects.toThrow('宿主资料入口');
      expect(f.server.calls('turn/start')).toHaveLength(0);
      await f.inst.startTurn({clientInputId:'next',text:'Synthetic input',tier:'ask',model:'fixture-exact',effort:'high'});
      expect(f.server.calls('turn/start')[0].params).toMatchObject({environments:[],approvalPolicy:'never'});
    }finally{await f.inst.close();}
  });
  it.each(['complete','missing-item','interrupted','late-terminal','no-terminal'] as const)('holds the next managed input until the original manual compaction finishes (%s)',async outcome=>{
    let acknowledged=false;
    const waitForEvent=async(predicate:()=>boolean)=>{
      if(!vi.isFakeTimers())return until(predicate);
      for(let i=0;i<30&&!predicate();i++)await vi.advanceTimersByTimeAsync(5);
      expect(predicate()).toBe(true);
    };
    const f=setupHostOnly((m,s)=>{
      if(m.method==='config/read'){s.reply(m.id,{config:{developer_instructions:'native base'}});return true;}
      if(m.method==='thread/start'){s.reply(m.id,{thread:{id:'thr-1',environments:[]},model:'fixture-exact',reasoningEffort:'high',...protectedThread});return true;}
      if(m.method==='mcpServerStatus/list'){s.reply(m.id,{data:[row()],nextCursor:null});return true;}
      if(m.method==='thread/compact/start'){
        s.reply(m.id,{});
        s.notify('fixture/compaction-acknowledged',{threadId:'thr-1'});
        return true;
      }
      if(m.method==='turn/interrupt'){s.reply(m.id,{});return true;}
      return false;
    });
    const itemEvent=(method:string,threadId:string,turnId:string,id:string)=>
      f.server.notify(method,{threadId,turnId,item:{type:'contextCompaction',id}});
    const input={clientInputId:'next-input',text:'Only after the native terminal',tier:'ask' as const,model:'fixture-exact',effort:'high'};
    try{
      await f.inst.open(await options());
      await expect(f.inst.compactManagedContext(()=>{throw Error('original host authorization was withdrawn');}))
        .rejects.toThrow('original host authorization was withdrawn');
      expect(f.server.calls('thread/compact/start')).toHaveLength(0);
      if(outcome==='late-terminal'||outcome==='no-terminal')vi.useFakeTimers({toFake:['setTimeout','clearTimeout']});
      const operation=f.inst.command('compact').then(()=>{acknowledged=true;return null;},(error:Error)=>error);
      await waitForEvent(()=>f.events.some(e=>e.type==='native'&&e.name==='fixture/compaction-acknowledged'));
      expect(acknowledged).toBe(false);
      await expect(f.inst.startTurn(input)).rejects.toThrow('手动压缩');
      expect(f.server.calls('turn/start')).toHaveLength(0);
      f.server.notify('turn/started',{threadId:'thr-1',turn:{id:'manual-turn'}});
      await waitForEvent(()=>f.events.some(e=>e.type==='native'&&e.name==='turn/started'));
      if(outcome==='interrupted'){
        await f.inst.interrupt();
        expect(f.server.calls('turn/interrupt')).toMatchObject([{params:{threadId:'thr-1',turnId:'manual-turn'}}]);
      }
      itemEvent('item/started','thr-1','manual-turn','original-item');
      itemEvent('item/completed','another-thread','manual-turn','original-item');
      itemEvent('item/completed','thr-1','other-turn','other-item');
      if(outcome==='late-terminal')await vi.advanceTimersByTimeAsync(90_010);
      if(outcome==='no-terminal'){
        await vi.advanceTimersByTimeAsync(100_000);
        expect((await operation)?.message).toMatch(/手动压缩.*不可核/);
        await expect(f.inst.startTurn(input)).rejects.toThrow('手动压缩');
        expect(f.server.calls('thread/compact/start')).toHaveLength(1);
        expect(f.server.calls('turn/start')).toHaveLength(0);
        return;
      }
      if(outcome==='complete'||outcome==='late-terminal')itemEvent('item/completed','thr-1','manual-turn','original-item');
      if(outcome==='missing-item')itemEvent('item/completed','thr-1','manual-turn','wrong-item');
      f.server.notify('turn/completed',{threadId:'thr-1',turn:{id:'other-turn',status:'completed'}});
      await waitForEvent(()=>f.events.some(e=>e.type==='turn.completed'&&e.nativeTurnId==='other-turn'));
      expect(acknowledged).toBe(false);
      f.server.notify('turn/completed',{threadId:'thr-1',turn:{id:'manual-turn',status:outcome==='interrupted'?'interrupted':'completed'}});
      const error=await operation;
      itemEvent('item/completed','thr-1','manual-turn','original-item');
      f.server.notify('turn/completed',{threadId:'thr-1',turn:{id:'manual-turn',status:'completed'}});
      f.server.notify('fixture/late-duplicate-processed',{threadId:'thr-1'});
      await waitForEvent(()=>f.events.some(e=>e.type==='native'&&e.name==='fixture/late-duplicate-processed'));
      expect(f.events.some(e=>(e.type==='turn.started'||e.type==='turn.completed')&&e.nativeTurnId==='manual-turn')).toBe(false);
      expect(f.events.some(e=>e.type==='item.completed'&&e.nativeItemId==='original-item')).toBe(false);
      if(outcome==='complete'||outcome==='late-terminal'){
        expect(error).toBeNull();
        expect(f.events).toContainEqual({type:'native',name:'host/codex-managed-manual-compaction',payload:{
          schema:1,nativeThreadId:'thr-1',nativeTurnId:'manual-turn',nativeCompactionId:'original-item',
        }});
      }else if(outcome==='missing-item'){
        expect(error?.message).toMatch(/手动压缩.*不可核/);
        await expect(f.inst.startTurn(input)).rejects.toThrow('手动压缩');
        expect(f.server.calls('turn/start')).toHaveLength(0);
        return;
      }else expect(error?.message).toMatch(/手动压缩.*结束/);
      await expect(f.inst.startTurn(input)).resolves.toMatchObject({nativeTurnId:'turn-1'});
      expect(f.server.calls('turn/start')).toHaveLength(1);
    }finally{if(vi.isFakeTimers())vi.useRealTimers();await f.inst.close();}
  });
  it.each([
    ['thread/start',{}],
    ['thread/start',{...protectedThread,cwd:'/another-scope'}],
    ['thread/resume',{...protectedThread,approvalPolicy:'on-request'}],
    ['thread/resume',{...protectedThread,sandbox:{type:'readOnly',networkAccess:true}}],
    ['thread/resume',{...protectedThread,sandbox:{type:'workspaceWrite',networkAccess:false}}],
  ] as const)('rejects unconfirmed host-only native protection before loading tools on %s (%o)',async(method,observed)=>{
    const f=setupHostOnly((m,s)=>{
      if(m.method==='config/read'){s.reply(m.id,{config:{developer_instructions:'native base'}});return true;}
      if(m.method===method){s.reply(m.id,{thread:{id:'thr-1',environments:[]},model:'fixture-exact',reasoningEffort:'high',...observed});return true;}
      if(m.method==='mcpServerStatus/list'){s.reply(m.id,{data:[row()],nextCursor:null});return true;}
      return false;
    });
    try{
      await expect(f.inst.open({...await options(),...(method==='thread/resume'?{resumeNativeId:'thr-1'}:{})})).rejects.toThrow('未确认原受管只读权限');
      expect(f.server.calls(method)).toHaveLength(1);
      expect(f.server.calls('mcpServerStatus/list')).toHaveLength(0);
      expect(f.server.calls('turn/start')).toHaveLength(0);
    }finally{await f.inst.close();}
  });
  it('closes automatic account app/connector discovery at managed process launch without changing ordinary read-only startup',async()=>{
    const exact=await options();
    const f=setupHostOnly((m,s)=>{
      if(m.method==='config/read'){s.reply(m.id,{config:{developer_instructions:'native base'}});return true;}
      if(m.method==='thread/start'){s.reply(m.id,{thread:{id:'thr-1',environments:[]},model:'fixture-exact',reasoningEffort:'high',...protectedThread});return true;}
      if(m.method==='mcpServerStatus/list'){s.reply(m.id,{data:[row()],nextCursor:null});return true;}
      return false;
    });
    try{
      await f.inst.open({...exact,extraArgs:['-c','features.apps=true']});
      const args=f.spawned().args;
      expect(args.slice(-2)).toEqual(['-c','features.apps=false']);
      expect(args.indexOf('features.apps=false')).toBeGreaterThan(args.indexOf('features.apps=true'));
      expect(f.server.calls('turn/start')).toHaveLength(0);
    }finally{await f.inst.close();}
    const ordinary=setupHostOnly();
    try{
      await ordinary.inst.open({executable:exact.executable,cwd:'/w',env:{},tier:'ask',readOnly:true,extraArgs:['-c','features.apps=true']});
      expect(ordinary.spawned().args).toContain('features.apps=true');
      expect(ordinary.spawned().args).not.toContain('features.apps=false');
    }finally{await ordinary.inst.close();}
  });
  it('requires a fresh complete initial catalogue after an expected local startup transition, not the stale connected page',async()=>{
    let pending:(()=>void)|undefined,reads=0;
    const f=setupHostOnly((m,s)=>{
      if(m.method==='config/read'){s.reply(m.id,{config:{developer_instructions:'native base'}});return true;}
      if(m.method==='thread/start'){s.reply(m.id,{thread:{id:'thr-1',environments:[]},model:'fixture-exact',reasoningEffort:'high',...protectedThread});return true;}
      if(m.method==='mcpServerStatus/list'){
        const reply=()=>s.reply(m.id,{data:[row()],nextCursor:null});
        if(++reads===1)pending=reply;else reply();return true;
      }
      return false;
    });
    try{
      const opening=f.inst.open(await options());
      await until(()=>!!pending);
      f.server.notify('mcpServer/startupStatus/updated',{threadId:'thr-1',name:bridge,environmentId:null,status:'starting',error:null,failureReason:null});
      await until(()=>f.events.some(e=>e.type==='native'&&e.name==='mcpServer/startupStatus/updated'));
      pending!();
      await expect(opening).resolves.toMatchObject({nativeId:'thr-1'});
      expect(f.server.calls('mcpServerStatus/list')).toHaveLength(2);
      expect(f.server.calls('turn/start')).toHaveLength(0);
    }finally{await f.inst.close();}
  });
  it.each([
    {status:'failed',error:'fixture startup failure'},
    {status:'cancelled'},
    {status:'starting',environmentId:'fixture-other-scope'},
    {status:'starting',failureReason:'reauthenticationRequired'},
    {status:'ready',name:'another-fixture-server'},
  ])('does not treat a hard initial MCP state or registration conflict as normal startup (%o)',async fault=>{
    let pending:(()=>void)|undefined;
    const f=setupHostOnly((m,s)=>{
      if(m.method==='config/read'){s.reply(m.id,{config:{developer_instructions:'native base'}});return true;}
      if(m.method==='thread/start'){s.reply(m.id,{thread:{id:'thr-1',environments:[]},model:'fixture-exact',reasoningEffort:'high',...protectedThread});return true;}
      if(m.method==='mcpServerStatus/list'){pending=()=>s.reply(m.id,{data:[row()],nextCursor:null});return true;}
      return false;
    });
    try{
      const opening=f.inst.open(await options());
      await until(()=>!!pending);
      f.server.notify('mcpServer/startupStatus/updated',{threadId:'thr-1',name:bridge,environmentId:null,error:null,failureReason:null,...fault});
      await until(()=>f.events.some(e=>e.type==='native'&&e.name==='mcpServer/startupStatus/updated'));
      pending!();
      await expect(opening).rejects.toThrow('观察期间发生状态变化');
      expect(f.server.calls('mcpServerStatus/list')).toHaveLength(1);
      expect(f.server.calls('turn/start')).toHaveLength(0);
    }finally{await f.inst.close();}
  });
  it('invalidates the original in-flight pre-issue observation on a later native restart, rather than using the stale connected page',async()=>{
    let hold=false,pending:(()=>void)|undefined;
    const f=setupHostOnly((m,s)=>{
      if(m.method==='config/read'){s.reply(m.id,{config:{developer_instructions:'native base'}});return true;}
      if(m.method==='thread/start'){s.reply(m.id,{thread:{id:'thr-1',environments:[]},model:'fixture-exact',reasoningEffort:'high',...protectedThread});return true;}
      if(m.method==='mcpServerStatus/list'){
        const reply=()=>s.reply(m.id,{data:[row()],nextCursor:null});
        if(hold)pending=reply;else reply();return true;
      }
      return false;
    });
    try{
      await f.inst.open(await options());hold=true;
      const original=f.inst.startTurn({clientInputId:'unissued',text:'Never send',tier:'ask',model:'fixture-exact',effort:'high'});
      await until(()=>!!pending);
      f.server.notify('mcpServer/startupStatus/updated',{threadId:'thr-1',name:bridge,environmentId:null,status:'starting',error:null,failureReason:null});
      await until(()=>f.events.some(e=>e.type==='native'&&e.name==='mcpServer/startupStatus/updated'));
      pending!();
      await expect(original).rejects.toThrow('观察期间发生状态变化');
      expect(f.server.calls('turn/start')).toHaveLength(0);
    }finally{await f.inst.close();}
  });
  it('verifies full catalogue before ready, rechecks before a native turn and rejects a changed schema without issuing a new turn',async()=>{
    let changed=false;
    const f=setupHostOnly((m,s)=>{
      if(m.method==='config/read'){s.reply(m.id,{config:{developer_instructions:'native base'}});return true;}
      if(m.method==='thread/start'){s.reply(m.id,{thread:{id:'thr-1',environments:[]},model:'fixture-exact',reasoningEffort:'high',...protectedThread});return true;}
      if(m.method==='mcpServerStatus/list'){s.reply(m.id,m.params.cursor?{data:[],nextCursor:null}:{data:[row(changed)],nextCursor:'next'});return true;}
      return false;
    });
    try{
      await expect(f.inst.open(await options())).resolves.toMatchObject({nativeId:'thr-1',managedContextTransport:{stage:'request-accepted'}});
      expect(f.server.calls('mcpServerStatus/list').map(c=>c.params)).toEqual([{threadId:'thr-1',detail:'full',limit:32},{threadId:'thr-1',detail:'full',limit:32,cursor:'next'}]);
      expect(f.events).toContainEqual(expect.objectContaining({type:'native',name:'host/managed-codex-mcp-catalog',payload:expect.objectContaining({phase:'open',toolCount:2,qualification:'not-established'})}));
      await expect(f.inst.startTurn({clientInputId:'first',text:'Synthetic input',tier:'ask',model:'fixture-exact',effort:'high'})).resolves.toMatchObject({nativeTurnId:'turn-1'});
      expect(f.server.calls('mcpServerStatus/list')).toHaveLength(4);
      expect(f.server.calls('turn/start')[0].params).toMatchObject({approvalPolicy:'never',sandboxPolicy:{type:'readOnly',networkAccess:false}});
      f.server.notify('turn/completed',{threadId:'thr-1',turn:{id:'turn-1',status:'completed'}});
      await until(()=>f.events.some(e=>e.type==='turn.completed'&&e.nativeTurnId==='turn-1'));
      changed=true;
      await expect(f.inst.startTurn({clientInputId:'second',text:'Do not issue',tier:'ask'})).rejects.toThrow('目录已变化');
      expect(f.server.calls('turn/start')).toHaveLength(1);expect(f.server.calls('mcpServerStatus/list')).toHaveLength(6);
    }finally{await f.inst.close();}
  });
  it('rejects extra later-page server before a ready session or turn, leaving ordinary optional MCP path separate',async()=>{
    const f=setupHostOnly((m,s)=>{
      if(m.method==='config/read'){s.reply(m.id,{config:{developer_instructions:'native base'}});return true;}
      if(m.method==='thread/resume'){s.reply(m.id,{thread:{id:'thr-1',environments:[]},model:'fixture-exact',reasoningEffort:'high',...protectedThread});return true;}
      if(m.method==='mcpServerStatus/list'){s.reply(m.id,m.params.cursor?{data:[{...row(),name:'other'}],nextCursor:null}:{data:[row()],nextCursor:'next'});return true;}
      return false;
    });
    try{
      await expect(f.inst.open({...await options(),resumeNativeId:'thr-1'})).rejects.toThrow('其他或重复');
      expect(f.server.calls('mcpServerStatus/list')).toHaveLength(2);expect(f.server.calls('turn/start')).toHaveLength(0);
      expect(f.events.some(e=>e.type==='session')).toBe(false);
    }finally{await f.inst.close();}
  });
  it('cannot send a turn during the pending catalogue check and rejects an unverified version before initialization',async()=>{
    const old=setupHostOnly();try{
      const opts=await options();await expect(old.inst.open({...opts,executable:{...opts.executable,version:'0.174.0'}})).rejects.toThrow('目录合同未核');expect(old.server.calls('initialize')).toHaveLength(0);
    }finally{await old.inst.close();}
    let pending:()=>void=()=>{};
    const f=setupHostOnly((m,s)=>{
      if(m.method==='config/read'){s.reply(m.id,{config:{developer_instructions:'native base'}});return true;}
      if(m.method==='thread/start'){s.reply(m.id,{thread:{id:'thr-1',environments:[]},model:'fixture-exact',reasoningEffort:'high',...protectedThread});return true;}
      if(m.method==='mcpServerStatus/list'){pending=()=>s.reply(m.id,{data:[row()],nextCursor:null});return true;}
      return false;
    });
    try{
      const opening=f.inst.open(await options());await until(()=>f.server.calls('mcpServerStatus/list').length===1);
      await expect(f.inst.startTurn({clientInputId:'premature',text:'Must not send',tier:'ask'})).rejects.toThrow('目录尚未确认');
      expect(f.server.calls('turn/start')).toHaveLength(0);pending();await expect(opening).resolves.toMatchObject({nativeId:'thr-1'});
    }finally{await f.inst.close();}
  });
  it('a stop during the pending pre-issue catalogue read cancels only that explicitly unsent turn',async()=>{
    let hold=false,pending:()=>void=()=>{};
    const f=setupHostOnly((m,s)=>{
      if(m.method==='config/read'){s.reply(m.id,{config:{developer_instructions:'native base'}});return true;}
      if(m.method==='thread/start'){s.reply(m.id,{thread:{id:'thr-1',environments:[]},model:'fixture-exact',reasoningEffort:'high',...protectedThread});return true;}
      if(m.method==='mcpServerStatus/list'){const send=()=>s.reply(m.id,{data:[row()],nextCursor:null});if(hold)pending=send;else send();return true;}
      return false;
    });
    try{
      await f.inst.open(await options());hold=true;
      const turn=f.inst.startTurn({clientInputId:'stop-before-issue',text:'Synthetic unsent input',tier:'ask'});
      await until(()=>f.server.calls('mcpServerStatus/list').length===2);await f.inst.interrupt();pending();
      await expect(turn).rejects.toThrow('核验期间已停止');expect(f.server.calls('turn/start')).toHaveLength(0);expect(f.server.calls('turn/interrupt')).toHaveLength(0);
      hold=false;await expect(f.inst.startTurn({clientInputId:'new-explicit-input',text:'Separate new input',tier:'ask'})).resolves.toMatchObject({nativeTurnId:'turn-1'});
      expect(f.server.calls('turn/start')).toHaveLength(1);expect(f.server.calls('turn/interrupt')).toHaveLength(0);
    }finally{await f.inst.close();}
  });
  it('does not use an older connected page after the exact thread reports connection failure during pagination',async()=>{
    let hold=false,pending:()=>void=()=>{};
    const f=setupHostOnly((m,s)=>{
      if(m.method==='config/read'){s.reply(m.id,{config:{developer_instructions:'native base'}});return true;}
      if(m.method==='thread/start'){s.reply(m.id,{thread:{id:'thr-1',environments:[]},model:'fixture-exact',reasoningEffort:'high',...protectedThread});return true;}
      if(m.method==='mcpServerStatus/list'){
        if(hold&&m.params.cursor)pending=()=>s.reply(m.id,{data:[],nextCursor:null});
        else s.reply(m.id,{data:[row()],nextCursor:hold?'next':null});return true;
      }
      return false;
    });
    try{
      await f.inst.open(await options());hold=true;
      const turn=f.inst.startTurn({clientInputId:'not-issued-after-directory-failure',text:'Synthetic input',tier:'ask'});
      await until(()=>f.server.calls('mcpServerStatus/list').length===3);
      f.server.notify('mcpServer/startupStatus/updated',{threadId:'thr-1',name:bridge,environmentId:null,status:'failed',error:'synthetic failure'});
      await until(()=>f.events.some(e=>e.type==='native'&&e.name==='mcpServer/startupStatus/updated'));pending();
      await expect(turn).rejects.toThrow('观察期间发生状态变化');expect(f.server.calls('turn/start')).toHaveLength(0);
      hold=false;await expect(f.inst.startTurn({clientInputId:'separate-after-known-reject',text:'Explicit separate fixture',tier:'ask'})).resolves.toMatchObject({nativeTurnId:'turn-1'});
      expect(f.server.calls('turn/start')).toHaveLength(1);
    }finally{await f.inst.close();}
  });
});
