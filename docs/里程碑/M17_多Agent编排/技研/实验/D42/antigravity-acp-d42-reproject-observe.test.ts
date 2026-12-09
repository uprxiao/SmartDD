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

test.skipIf(!executable)('D42 C5 diagnostic: distinguish restored inventory from explicit file and fresh session controls', async () => {
  const home = await mkdtemp(join(tmpdir(), 'willyou-agy-skill-test-'));
  const cwd = join(home, 'project');
  const nativeDir = join(home, '.gemini');
  const origin = join(home, 'skill-source');
  const name = 'willyou-test-projection';
  const target = join(home, 'run-one', 'agy-gemini', 'skills', name);
  let targetFile = join(target, 'SKILL.md');
  const description = 'WY-FIXTURE-DESCRIPTION-903';
  const instruction = 'WY-FIXTURE-INSTRUCTION-903';
  const requests: { latest: string; advertised: boolean; nameInSystem: boolean; newRootInSystem: boolean; driftInSystem: boolean; systemChars: number }[] = [];
  const server = createServer(async (req, res) => {
    let raw = '';
    for await (const bytes of req) raw += bytes;
    const payload = JSON.parse(raw);
    const latest = JSON.stringify(payload.contents.at(-1));
    const system = JSON.stringify(payload.systemInstruction ?? payload.system_instruction ?? {});
    const advertised = system.includes(description);
    requests.push({ latest, advertised, nameInSystem: system.includes(name), newRootInSystem: system.includes('run-two') || system.includes('run-three'), driftInSystem: system.includes('ordinary synthetic source changed'), systemChars: system.length });
    const part = latest.includes('functionResponse')
      ? { text: latest.includes(instruction) ? 'fixture read' : 'fixture missed' }
      : (advertised && /(?:natural|explicit)-probe/.test(latest) || latest.includes('D42-EXPLICIT-READ-FROZEN'))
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
      console.info('D42-C5D SAME_SESSION_REPROJECT', JSON.stringify({ result: restoredResult, sameNativeId: restored.nativeId === opened.nativeId, requests: actual, approvals: actualApprovals, toolEvents: restoredReadEvents, frozenBytesMatch: (await readFile(targetFile)).equals(frozenBytes) }));
      // Diagnostic only: a known explicit file tool call is independent of native Skill advertisement.
      const explicitOffset = requests.length;
      const explicitTurn = finished(driver);
      await driver.startTurn({ clientInputId: 'explicit-read-frozen-control', text: 'D42-EXPLICIT-READ-FROZEN use the permitted file', tier: 'ask' });
      const explicit = await explicitTurn;
      const eActual = requests.slice(explicitOffset);
      console.info('D42-C5D EXPLICIT_READ_CONTROL', JSON.stringify({ result: explicit, requests: eActual, approvals: actualApprovals, toolEvents: restoredReadEvents }));
      // Separate positive control: same bytes and same kind of private copied
      // projection, but a NEW native session. Not a substitute for the original.
      await driver.close();
      driver = antigravityAcpDriver.create();
      const newSessionRoot = join(home, 'run-three', 'agy-gemini', 'skills', name);
      await mkdir(newSessionRoot, { recursive: true });
      targetFile = join(newSessionRoot, 'SKILL.md');
      await writeFile(targetFile, frozenBytes);
      const fresh = await driver.open({ ...options, skillRoots: [{ name, path: newSessionRoot }] });
      const freshDriver = driver;
      const freshApprovals: string[] = [];
      const freshReadEvents: unknown[] = [];
      const releaseFresh = driver.on(event => {
        if (event.type === 'request' && event.kind === 'tool_approval') {
          const payload = JSON.stringify(event.payload);
          freshApprovals.push(payload);
          void freshDriver.respond(event.requestKey, { behavior: payload.includes(targetFile) ? 'allow' : 'deny' }).catch(() => {});
        }
        if (event.type === 'item.completed' && event.itemType === 'acpToolCall') freshReadEvents.push(event.payload);
      });
      try {
        const freshOffset = requests.length;
        const freshTurn = finished(driver);
        await driver.startTurn({ clientInputId: 'fresh-copied-skill-control', text: 'explicit-probe-fresh: read my frozen fixture', tier: 'ask' });
        const freshResult = await freshTurn;
        const fActual = requests.slice(freshOffset);
        console.info('D42-C5D FRESH_SESSION_CONTROL', JSON.stringify({ result: freshResult, differentNativeId: fresh.nativeId !== opened.nativeId, requests: fActual, approvals: freshApprovals, toolEvents: freshReadEvents, frozenBytesMatch: (await readFile(targetFile)).equals(frozenBytes) }));
        expect(fresh.nativeId).not.toBe(opened.nativeId);
        expect(freshResult).toMatchObject({ status: 'completed', answer: 'fixture read' });
        expect(fActual.some(request => request.latest.includes('explicit-probe-fresh') && request.advertised)).toBe(true);
        expect(fActual.some(request => request.latest.includes('functionResponse') && request.latest.includes(instruction))).toBe(true);
      } finally { releaseFresh(); }
      // Original C5 expected behavior retained: a fresh session or direct read
      // cannot make the same-native-session Skill re-advertisement PASS.
      expect(restoredResult).toMatchObject({ status: 'completed', answer: 'fixture read' });
      expect(actual.some(request => request.latest.includes('explicit-probe-restored') && request.advertised)).toBe(true);
      expect(actual.some(request => request.latest.includes('functionResponse') && request.latest.includes(instruction))).toBe(true);
    } finally { release(); }
  } finally {
    await driver?.close();
    server.close();
    await rm(home, { recursive: true, force: true });
  }
}, 45_000);

