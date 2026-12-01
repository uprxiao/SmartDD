// Opt-in real local Claude CLI + loopback only (WY_RETRY_NATIVE=1). Synthetic key, isolated HOME, no online model.
// Verifies the real CLI api_retry payload and the host's recorded wait for two upstream failure shapes.
// A missing-headers (no_response) case is not reproducible here: the CLI arms its first-byte watchdog only for
// specific gateway/provider routes, so that field stays covered by the projector unit test and the SDK contract.
import { describe, expect, it } from 'vitest';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, mkdir, rm, realpath, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { ClaudeSdkInstance } from './drivers/claude-sdk';
import { TimelineProjector, type ItemUpsert } from './timeline';
import { until } from './test-doubles';
import type { DriverEvent } from './driver';

type Shape = 'slow-529' | 'stalled-stream';
const MODEL = 'claude-sonnet-4-6', KEY = 'WY_RETRY_NATIVE_SYNTHETIC_NOT_REAL';

function sse(res: ServerResponse, model: string) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  const event = (type: string, data: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  event('message_start', { message: { id: 'm_' + randomUUID(), type: 'message', role: 'assistant', model, content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 0 } } });
  return event;
}
function answer(res: ServerResponse, model: string, text: string) {
  const event = sse(res, model);
  event('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
  event('content_block_delta', { index: 0, delta: { type: 'text_delta', text } });
  event('content_block_stop', { index: 0 });
  event('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 1 } });
  event('message_stop', {}); res.end();
}

async function run(shape: Shape, env: Record<string, string>, waitMs = 120_000) {
  let failure: string | undefined;
  const root = await mkdtemp('/private/tmp/willyou-retry-native-'), home = join(root, 'home'), state = join(home, '.claude'), cwd = join(root, 'cwd');
  await mkdir(state, { recursive: true }); await mkdir(cwd);
  const exe = await realpath(execFileSync('/usr/bin/which', ['claude'], { encoding: 'utf8' }).trim());
  const version = execFileSync(exe, ['--version'], { encoding: 'utf8' }).trim();
  const marker = 'WY_RETRY_NATIVE_' + randomUUID();
  const main: { at: number; shape: string; stream: boolean }[] = [];
  const open = new Set<ServerResponse>();
  const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    let raw = ''; for await (const chunk of req) raw += chunk;
    if (!req.url?.includes('/messages')) { res.writeHead(404).end(); return; }
    const body = JSON.parse(raw);
    if (!raw.includes(marker)) { answer(res, body.model, 'aux'); return; }
    main.push({ at: Date.now(), shape: main.length ? 'answer' : shape, stream: body.stream !== false });
    if (main.length > 1) {
      // The CLI may fall back to a non-streaming retry after a stream watchdog; answer in the requested form.
      if (body.stream === false) { res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ id: 'm_' + randomUUID(), type: 'message', role: 'assistant', model: body.model, content: [{ type: 'text', text: 'RECOVERED' }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } })); return; }
      answer(res, body.model, 'RECOVERED'); return;
    }
    open.add(res);
    if (shape === 'slow-529') {
      await delay(31_000);
      if (!res.destroyed) res.writeHead(529, { 'Content-Type': 'application/json' }).end(JSON.stringify({ type: 'error', error: { type: 'overloaded_error', message: 'synthetic overloaded' } }));
      return;
    }
    sse(res, body.model); // stalled-stream: headers and message_start, then nothing
  });
  const started = Date.now();
  const instance = new ClaudeSdkInstance(), events: DriverEvent[] = [];
  const projector = new TimelineProjector('claude-sdk');
  const latest = new Map<string, ItemUpsert>();
  const retryFrames: unknown[] = [];
  const timeline: { s: number; type: string; name?: string; sub?: string }[] = [];
  instance.on(e => {
    events.push(e);
    if (e.type !== 'message.delta') timeline.push({ s: Math.round((Date.now() - started) / 100) / 10, type: e.type, ...(e.type === 'native' ? { name: e.name, sub: (e.payload as { event?: { type?: string } })?.event?.type } : {}) });
    if (e.type === 'native' && e.name === 'system/api_retry') retryFrames.push(e.payload);
    for (const item of projector.project(e)) latest.set(item.key, item);
  });
  try {
    server.listen(0, '127.0.0.1'); await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + (server.address() as { port: number }).port;
    await instance.open({ executable: { path: exe, version }, cwd, tier: 'ask', textOnly: true, readOnly: true, model: MODEL, settingSources: [],
      env: { HOME: home, PATH: process.env.PATH ?? '/usr/bin:/bin', TMPDIR: root, USER: 'fixture', HTTP_PROXY: 'http://127.0.0.1:1', HTTPS_PROXY: 'http://127.0.0.1:1', ALL_PROXY: 'http://127.0.0.1:1', NO_PROXY: 'localhost,127.0.0.1', DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', CLAUDE_CONFIG_DIR: state, ANTHROPIC_API_KEY: KEY, ANTHROPIC_AUTH_TOKEN: '', ANTHROPIC_BASE_URL: origin, ...env } });
    await instance.startTurn({ clientInputId: 'retry-' + shape, text: marker + '\n回复一个词。', model: MODEL, tier: 'ask' });
    await until(() => events.some(e => e.type === 'turn.completed'), waitMs);
  } catch (error) { failure = String(error); } finally {
    for (const res of open) res.destroy();
    await instance.close();
    if (server.listening) { server.closeAllConnections(); await new Promise<void>(r => server.close(() => r())); }
  }
  const items = [...latest.values()];
  const result = { shape, failure, version, elapsedMs: Date.now() - started, mainRequests: main.map(m => ({ ...m, offsetMs: m.at - started })), retryFrames, timeline,
    retryItems: items.filter(i => i.key.startsWith('retry:')), answers: items.filter(i => i.type === 'assistant_message').map(i => i.payload.text),
    turn: events.filter(e => e.type === 'turn.completed') };
  if (process.env.WY_RETRY_NATIVE_OUT) { await mkdir(process.env.WY_RETRY_NATIVE_OUT, { recursive: true }); await writeFile(join(process.env.WY_RETRY_NATIVE_OUT, shape + '.json'), JSON.stringify(result, null, 2)); }
  await rm(root, { recursive: true, force: true });
  if (failure) throw new Error(failure + ' ' + JSON.stringify(result).slice(0, 2000));
  return result;
}

describe.skipIf(process.env.WY_RETRY_NATIVE !== '1')('real Claude CLI retry after upstream silence', () => {
  it('B: HTTP 529 after 31 s → host-timed wait ≥ 31 s and HTTP status are kept after recovery', async () => {
    const r = await run('slow-529', { CLAUDE_STREAM_FIRST_BYTE_TIMEOUT_MS: '90000' });
    expect(r.turn).toMatchObject([{ status: 'completed' }]);
    expect(r.answers).toContain('RECOVERED');
    expect(r.retryFrames[0]).toMatchObject({ subtype: 'api_retry', error_status: 529 });
    expect(r.retryFrames[0]).not.toHaveProperty('no_response');
    const retry = r.retryItems[0].payload.retry as Record<string, unknown>;
    expect(retry).toMatchObject({ status: 'completed', httpStatus: 529, attempt: 1 });
    expect(retry).not.toHaveProperty('noResponse');
    expect(retry.waitedMs as number).toBeGreaterThanOrEqual(31_000);
    expect(retry.waitedMs as number).toBeLessThan(45_000);
  }, 150_000);

  // The CLI floors its stream idle timeout at 300 s, so this reproduces the reported "several minutes, no output" case with defaults.
  it('C: stream started then stalled → default idle watchdog retries after ≥ 5 min and the host keeps that wait', async () => {
    const r = await run('stalled-stream', {}, 420_000);
    expect(r.turn).toMatchObject([{ status: 'completed' }]);
    expect(r.answers).toContain('RECOVERED');
    expect(r.retryFrames.length).toBeGreaterThan(0);
    const retry = r.retryItems[0].payload.retry as Record<string, unknown>;
    expect(retry).toMatchObject({ status: 'completed' });
    expect(retry).not.toHaveProperty('noResponse');
    expect(retry.waitedMs as number).toBeGreaterThanOrEqual(295_000);
    expect(retry.waitedMs as number).toBeLessThan(330_000);
  }, 450_000);
});
