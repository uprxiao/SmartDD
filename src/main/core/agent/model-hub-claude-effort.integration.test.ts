// Opt-in native, loopback-only check. The synthetic provider catalog mimics a
// verified Model Hub catalog with no effort metadata; no real gateway/key is used.
import Database from 'better-sqlite3';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { providerModelOptions } from '@shared/agent-model-choice';
import { modelHubEndpoints } from '@shared/provider-catalog';
import type { ProviderView } from '@shared/ai-agents';
import { runBundledMigrations } from '../../db/migrations';
import { AgentStore } from './agent-store';
import { AgentRunService } from './agent-run-service';
import { AgentTaskService, type LaunchResolver } from './agent-task-service';
import { claudeSdkDriver } from './drivers/claude-sdk';
import { until } from './test-doubles';

it.skipIf(process.env.WY_MODEL_HUB_EFFORT_LOOPBACK !== '1')('Model Hub known-model effort reaches actual Claude Messages requests and survives native resume', async () => {
  const opus = 'claude-opus-5-5', sonnet = 'claude-sonnet-5-5', haiku = 'claude-haiku-5-5', fable = 'claude-fable-5-2';
  const models = [opus, sonnet, haiku, fable];
  const provider: ProviderView = { id: 'fixture-hub', name: 'Model Hub', preset: 'ultracloud', endpoints: modelHubEndpoints,
    authType: 'bearer', identityRevision: 1, hasKey: true, recommended: {}, refreshedAt: null,
    models: models.map(id => ({ id, name: id, contextWindow: null, offline: false, availability: { claude: 'available', codex: 'unavailable' } })) };
  const options = providerModelOptions(provider, { kind: 'claude', models });
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'wy-model-hub-effort-'))), home = join(root, 'home'), cwd = join(root, 'project'), stateRoot = join(home, '.claude');
  mkdirSync(stateRoot, { recursive: true }); mkdirSync(cwd);
  const executable = realpathSync(execFileSync('/usr/bin/which', ['claude'], { encoding: 'utf8' }).trim());
  const version = execFileSync(executable, ['--version'], { encoding: 'utf8' }).trim();
  const requests: { marker: string; model: string; effort?: string }[] = [], results: { marker: string; model: string; effort?: string; nativeId: string | null; status: string }[] = [];
  const validations: { model: string; stream: boolean }[] = [];
  let failure: string | undefined;
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = []; for await (const chunk of req) chunks.push(Buffer.from(chunk));
    if (req.method !== 'POST' || !req.url?.includes('/v1/messages')) { res.writeHead(404); res.end(); return; }
    const body = JSON.parse(Buffer.concat(chunks).toString());
    if (req.url.includes('count_tokens')) { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"input_tokens":1}'); return; }
    const marker = JSON.stringify(body.messages ?? []).match(/WY_HUB_EFFORT_NATIVE_\d+/g)?.at(-1);
    if (marker) requests.push({ marker, model: body.model, effort: body.output_config?.effort });
    const reply = marker ? `OK_${marker}` : 'FIXTURE_OK';
    // Native setModel independently validates the target via a non-streaming
    // Messages request before applying the model; it needs a full JSON usage.
    if (body.stream !== true) {
      validations.push({ model: body.model, stream: false });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ id: 'msg_' + randomUUID(), type: 'message', role: 'assistant', model: body.model,
        content: [{ type: 'text', text: reply }], stop_reason: 'end_turn', stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }));
      return;
    }
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'close' });
    const emit = (type: string, data: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    emit('message_start', { message: { id: 'msg_' + randomUUID(), type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 0 } } });
    emit('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
    emit('content_block_delta', { index: 0, delta: { type: 'text_delta', text: reply } });
    emit('content_block_stop', { index: 0 });
    emit('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 1 } });
    emit('message_stop', {}); res.end();
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  const env = { HOME: home, CLAUDE_CONFIG_DIR: stateRoot, TMPDIR: root, PATH: process.env.PATH ?? '/usr/bin:/bin',
    ANTHROPIC_BASE_URL: `http://127.0.0.1:${port}`, ANTHROPIC_API_KEY: '', ANTHROPIC_AUTH_TOKEN: 'LOCAL_SYNTHETIC_FIXTURE',
    ANTHROPIC_MODEL: opus, ANTHROPIC_DEFAULT_OPUS_MODEL: opus, ANTHROPIC_DEFAULT_SONNET_MODEL: sonnet, ANTHROPIC_DEFAULT_HAIKU_MODEL: haiku,
    DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', ENABLE_TOOL_SEARCH: 'false',
    NO_PROXY: '127.0.0.1,localhost', HTTP_PROXY: 'http://127.0.0.1:1', HTTPS_PROXY: 'http://127.0.0.1:1', ALL_PROXY: 'http://127.0.0.1:1' };
  const db = new Database(':memory:'); db.pragma('foreign_keys = ON'); runBundledMigrations(db);
  const store = new AgentStore(db);
  const runs = new AgentRunService({ store, drivers: new Map([['claude-sdk', claudeSdkDriver]]),
    processes: { read: () => null, state: () => 'unknown' }, host: { instanceId: 'loopback-effort', pid: process.pid, startedAt: null } });
  const diagnostics: unknown[] = [];
  runs.onLive(({ event }) => {
    if (['diagnostic', 'exit', 'unusable', 'turn.started', 'turn.completed'].includes(event.type)) diagnostics.push(event);
  });
  const resolveLaunch: LaunchResolver = async () => ({ driverId: 'claude-sdk', executable: { path: executable, version },
    env, stateRoot, compatibility: { synthetic: true }, extraArgs: [], settingSources: [], model: opus });
  const svc = new AgentTaskService({ store, runs, resolveLaunch, profileDriver: () => 'claude-sdk',
    profileModelSettings: () => ({ defaultModel: opus, providerBacked: true, options }) });
  const { taskId } = svc.create({ projectId: null, dirId: null, cwd, title: 'Native loopback effort', profileId: 'hub', tier: 'ask', model: opus, effort: 'medium' });
  const revision = () => svc.snapshot(taskId).selectionRevision;
  const choices = [{ model: opus, effort: 'medium', expected: 'medium' }, { model: sonnet, effort: 'xhigh', expected: 'xhigh' },
    { model: haiku, effort: 'low', expected: 'low' }, { model: fable, effort: 'max', expected: 'max' },
    { model: opus, effort: 'high', expected: 'high' }, { model: opus, expected: 'high' }];
  let firstNativeId: string | null = null;
  try {
    for (const [index, choice] of choices.entries()) {
      if (index) expect((await svc.switchProfile(taskId, 'hub', revision(), choice.model, choice.effort)).ok).toBe(true);
      const marker = `WY_HUB_EFFORT_NATIVE_${index + 1}`;
      const { turnId } = await svc.submit(taskId, { clientInputId: randomUUID(), text: marker, expectedSelectionRevision: revision() });
      await until(() => ['completed', 'failed', 'interrupted', 'unknown'].includes(store.turn(turnId)?.status ?? ''), 35_000);
      await until(() => !svc.isDispatching(taskId), 5000);
      const run = runs.runForTask(taskId)!; const nativeId = store.binding(run.bindingId)!.native_id;
      expect(store.turn(turnId)?.status).toBe('completed'); expect(nativeId).toBeTruthy();
      const actual = requests.filter(row => row.marker === marker);
      expect(actual.length).toBeGreaterThan(0);
      expect(actual.every(row => row.model === choice.model && row.effort === choice.expected)).toBe(true);
      firstNativeId ??= nativeId; expect(nativeId).toBe(firstNativeId);
      results.push({ marker, model: choice.model, effort: choice.expected, nativeId, status: store.turn(turnId)!.status });
      if (index === 4) await runs.close(run.runId);
    }
  } catch (error) { failure = String(error); throw error; }
  finally {
    const run = runs.runForTask(taskId); if (run) await runs.close(run.runId);
    server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve()));
    const errors = db.prepare("SELECT type,payload_ref FROM agent_items WHERE type='error' OR json_extract(payload_ref,'$.code')='settingSkipped'").all();
    const report = { layer: 'real Claude Code via AgentTaskService, synthetic catalog and loopback Messages', version, root, options, validations, requests, results, diagnostics, errors, failure };
    const evidence = process.env.WY_MODEL_HUB_EFFORT_OUT; if (evidence) writeFileSync(evidence, JSON.stringify(report, null, 2) + '\n');
    db.close();
  }
}, 240_000);
