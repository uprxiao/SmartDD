import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, test } from 'vitest';
import { antigravityAcpDriver, antigravityArgs, inspectAntigravity, previewAntigravityModels } from './antigravity-acp';
import type { DriverEvent, DriverInstance, DriverOpenOptions, TurnStatus } from '../driver';
import { until } from '../test-doubles';

const executable = process.env.SMARTDD_F35_AGY_BIN;
const carbon = 'gemini-4-carbon';
const argon = 'gemini-4-argon';

function finished(driver: DriverInstance) {
  return new Promise<{ status: TurnStatus; answer: string; error?: string; limitNotice?: unknown }>((resolve, reject) => {
    let answer = '';
    let limitNotice: unknown;
    const release = driver.on((event: DriverEvent) => {
      if (event.type === 'message.delta') answer += event.text;
      if (event.type === 'item.completed' && event.itemType === 'acpError') limitNotice = event.payload;
      if (event.type === 'turn.completed') {
        clearTimeout(timer);
        release();
        resolve({ status: event.status, answer, error: event.error, limitNotice });
      }
    });
    const timer = setTimeout(() => { release(); reject(new Error('ACP 回合未返回终态')); }, 12_000);
  });
}

test.skipIf(!executable)('D42 C5R same native session restores frozen Skill after fixing only synthetic request selection', async () => {
  const home = await mkdtemp(join(tmpdir(), 'willyou-agy-skill-test-'));
  const cwd = join(home, 'project');
  const nativeDir = join(home, '.gemini');
  const origin = join(home, 'skill-source');
  const name = 'willyou-test-projection';
  const target = join(home, 'run-one', 'agy-gemini', 'skills', name);
  let targetFile = join(target, 'SKILL.md');
  const description = 'WY-FIXTURE-DESCRIPTION-903';
  const instruction = 'WY-FIXTURE-INSTRUCTION-903';
  const requests: { latest: string; advertised: boolean; rawLatest: string; nativeTrailingNotice: boolean }[] = [];
  const server = createServer(async (req, res) => {
    let raw = '';
    for await (const bytes of req) raw += bytes;
    const payload = JSON.parse(raw);
    const rawLatest = JSON.stringify(payload.contents.at(-1));
    // Actual native resume may append a <SYSTEM_MESSAGE> restart notice AFTER
    // the new <USER_REQUEST>. Select the real latest user request in that
    // observed fixture case, never a system notice or function response.
    const nativeTrailingNotice = rawLatest.includes('<SYSTEM_MESSAGE>') && !rawLatest.includes('<USER_REQUEST>') && !rawLatest.includes('functionResponse');
    const latest = nativeTrailingNotice ? JSON.stringify(payload.contents.findLast((message: { role?: string }) =>
      message.role === 'user' && JSON.stringify(message).includes('<USER_REQUEST>') &&
      !JSON.stringify(message).includes('functionResponse')) ?? {}) : rawLatest;
    const advertised = JSON.stringify(payload.systemInstruction ?? payload.system_instruction ?? {}).includes(description);
    requests.push({ latest, advertised, rawLatest, nativeTrailingNotice });
    const part = latest.includes('functionResponse')
      ? { text: latest.includes(instruction) ? 'fixture read' : 'fixture missed' }
      : advertised && /(?:natural|explicit)-probe/.test(latest)
        ? { functionCall: { name: 'read_file', args: { Path: targetFile, StartLine: 1, EndLine: 6 } },
          thoughtSignature: 'd2lsbHlvdS1za2lsbC10ZXN0' }
        : { text: 'fixture done' };
    const response = { candidates: [{ index: 0, content: { role: 'model', parts: [part] }, finishReason: 'STOP' }], modelVersion: carbon };
    res.writeHead(200, { 'content-type': 'text/event-stream' }).end(`data: ${JSON.stringify(response)}\n\n`);
  });
  let driver: DriverInstance | undefined;
  try {
    await Promise.all([cwd, origin, dirname(target)].map(path => mkdir(path, { recursive: true })));
    await writeFile(join(origin, 'SKILL.md'), `---\nname: ${name}\ndescription: ${description}\n---\n\n${instruction}\n`);
    await symlink(origin, target, 'dir');
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('测试服务没有 TCP 地址');
    const options: DriverOpenOptions = {
      executable: { path: executable!, version: '1.5.14' }, cwd, model: carbon, tier: 'ask',
      extraArgs: antigravityArgs(nativeDir),
      env: { HOME: home, TMPDIR: home, PATH: '/usr/bin:/bin', HTTP_PROXY: 'http://127.0.0.1:1',
        HTTPS_PROXY: 'http://127.0.0.1:1', NO_PROXY: '127.0.0.1', GEMINI_API_KEY: 'WY-LOCAL-ONLY',
        GOOGLE_GEMINI_BASE_URL: `http://127.0.0.1:${address.port}` },
    };
    driver = antigravityAcpDriver.create();
    const opened = await driver.open({ ...options, skillRoots: [{ name, path: target }] });
    const current = driver;
    current.on(event => {
      if (event.type === 'request' && event.kind === 'tool_approval') {
        const approved = JSON.stringify(event.payload).includes(targetFile);
        void current.respond(event.requestKey, { behavior: approved ? 'allow' : 'deny' }).catch(() => {});
      }
    });
    for (const text of ['natural-probe: use the fixture skill', `explicit-probe: read "${targetFile}"\n$${name}`]) {
      const requestOffset = requests.length;
      const turn = finished(driver);
      await driver.startTurn({ clientInputId: text.slice(0, 8), text, tier: 'ask' });
      expect(await turn).toMatchObject({ status: 'completed', answer: 'fixture read' });
      expect(requests.slice(requestOffset)).toContainEqual(expect.objectContaining({ latest: expect.stringContaining(text.slice(0, 8)), advertised: true }));
    }
    await driver.close();
    driver = antigravityAcpDriver.create();
    const resumed = await driver.open({ ...options, resumeNativeId: opened.nativeId });
    expect(resumed.nativeId).toBe(opened.nativeId);
    const requestOffset = requests.length;
    const turn = finished(driver);
    await driver.startTurn({ clientInputId: 'resumed', text: 'after-resume', tier: 'ask' });
    expect(await turn).toMatchObject({ status: 'completed', answer: 'fixture done' });
    const resumedRequests = requests.slice(requestOffset);
    expect(resumedRequests.length).toBeGreaterThan(0);
    expect(resumedRequests.every(request => !request.advertised)).toBe(true);
    // C5: preserve the original negative control, then reproject a private copied
    // frozen package under a fresh per-process directory, never the shared origin.
    const frozenBytes = await readFile(join(origin, 'SKILL.md'));
    const nextRoot = join(home, 'run-two', 'agy-gemini', 'skills', name);
    await mkdir(nextRoot, { recursive: true });
    targetFile = join(nextRoot, 'SKILL.md');
    await writeFile(targetFile, frozenBytes);
    await writeFile(join(origin, 'SKILL.md'), 'ordinary synthetic source changed; old fixture must not be read');
    expect(await readFile(targetFile)).toEqual(frozenBytes);
    expect(await readFile(join(origin, 'SKILL.md'))).not.toEqual(frozenBytes);
    await driver.close();
    driver = antigravityAcpDriver.create();
    const restored = await driver.open({ ...options, resumeNativeId: opened.nativeId, skillRoots: [{ name, path: nextRoot }] });
    expect(restored.nativeId).toBe(opened.nativeId);
    const restoredDriver = driver;
    const actualApprovals: string[] = [];
    const restoredReadEvents: unknown[] = [];
    const release = driver.on(event => {
      if (event.type === 'request' && event.kind === 'tool_approval') {
        const payload = JSON.stringify(event.payload);
        actualApprovals.push(payload);
        void restoredDriver.respond(event.requestKey, { behavior: payload.includes(targetFile) ? 'allow' : 'deny' }).catch(() => {});
      }
      if (event.type === 'item.completed' && event.itemType === 'acpToolCall') restoredReadEvents.push(event.payload);
    });
    try {
      const offset = requests.length;
      const restoredTurn = finished(driver);
      await driver.startTurn({ clientInputId: 'restored-frozen-skill', text: 'explicit-probe-restored: read my frozen fixture', tier: 'ask' });
      const restoredResult = await restoredTurn;
      const actual = requests.slice(offset);
      console.info('D42-C5R actual requests', JSON.stringify({ result: restoredResult, requests: actual, toolEvents: restoredReadEvents, approvals: actualApprovals }));
      expect(restoredResult).toMatchObject({ status: 'completed', answer: 'fixture read' });
      expect(actual.some(request => request.latest.includes('explicit-probe-restored') && request.advertised)).toBe(true);
      expect(actual.some(request => request.latest.includes('functionResponse') && request.latest.includes(instruction))).toBe(true);
      expect(actualApprovals.some(value => value.includes(targetFile)) || JSON.stringify(restoredReadEvents).includes(targetFile)).toBe(true);
      expect(await readFile(targetFile)).toEqual(frozenBytes);
      console.info('D42-C5 actual recovery', JSON.stringify({ sameNativeId: restored.nativeId === opened.nativeId,
        absentWithoutProjection: resumedRequests.every(request => !request.advertised),
        newRoot: nextRoot, oldSourceChanged: true, frozenBytesMatch: true,
        restoredRequestCount: actual.length, actualAdvertised: actual.some(r => r.advertised),
        actualFunctionResponseContainsOriginalInstruction: actual.some(r => r.latest.includes('functionResponse') && r.latest.includes(instruction)),
        actualApprovalOrToolPath: actualApprovals.some(v => v.includes(targetFile)) || JSON.stringify(restoredReadEvents).includes(targetFile) }));
    } finally { release(); }
  } finally {
    await driver?.close();
    server.close();
    await rm(home, { recursive: true, force: true });
  }
}, 45_000);

