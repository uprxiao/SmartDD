// D20-RS02 coordinator: explicit one-turn authorization, two private worker
// processes, no automatic replay/retry. Deliberate phase-one crash is expected.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
if (process.env.D20_NATIVE_RESTART_APPROVAL !== 'one-real-turn' || !process.env.RJMODEL_API_KEY) {
  process.stderr.write('Only run with explicit one-turn authorization and existing provider environment.\n');
  process.exit(2);
}
const dir = fileURLToPath(new URL('.', import.meta.url));
const repo = realpathSync(resolve(dir, '../../../../../..'));
const root = realpathSync(mkdtempSync('/private/tmp/willyou-d20-restart-live.'));
const home = join(root, 'host-home'), tmp = join(root, 'tmp'), cache = join(root, 'cache'), evidence = join(root, 'evidence');
for (const path of [home, tmp, cache, evidence]) mkdirSync(path, { mode: 0o700 });
console.info('D20-RS02 evidence root:', root);
const key = process.env.RJMODEL_API_KEY;
const scrub = text => text.replaceAll(key, '[REDACTED]').replaceAll(Buffer.from(key).toString('base64'), '[REDACTED]');
const hostEnv = {
  HOME: home, TMPDIR: tmp + '/', XDG_CONFIG_HOME: join(home, 'config'), XDG_CACHE_HOME: join(home, 'cache'),
  CODEX_HOME: join(home, 'codex'), PATH: '/Users/liubu/.local/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin', LANG: 'en_US.UTF-8',
  WILLYOU_TEST_CACHE_DIR: cache, D20_NATIVE_RESTART_ROOT: root, D20_NATIVE_RESTART_APPROVAL: 'one-real-turn',
  ...(process.env.D20_HELPER ? { D20_HELPER: process.env.D20_HELPER } : {}),
  ...(process.env.D20_CODEX ? { D20_CODEX: process.env.D20_CODEX } : {}),
};
const phase = async name => {
  const child = spawn(process.execPath, [join(repo, 'scripts/run-tests.mjs'), '--config', join(dir, 'vitest.config.mjs'), '--pool=forks',
    join(dir, 'restart-native.probe.test.ts'), '--maxWorkers=1', '--reporter=verbose'], { cwd: repo,
    env: { ...hostEnv, D20_NATIVE_RESTART_PHASE: name, ...(name === 'prepare' ? { RJMODEL_API_KEY: key } : {}) }, stdio: ['ignore', 'pipe', 'pipe'] });
  const chunks = [];
  child.stdout.on('data', c => chunks.push(c)); child.stderr.on('data', c => chunks.push(c));
  const result = await new Promise((done, reject) => { child.once('error', reject); child.once('close', (code, signal) => done({ code, signal })); });
  writeFileSync(join(evidence, name + '.log'), scrub(Buffer.concat(chunks).toString('utf8')), { mode: 0o600 });
  return result;
};
const prepare = await phase('prepare');
const summary = { root, prepare, restore: null, passed: false, maxRealNativeTurns: 1 };
try {
  assert.ok(existsSync(join(evidence, 'crash-seam.json')), 'No valid persisted crash seam; no recovery replay is authorized');
  assert.notEqual(prepare.code, 0, 'First private host must have exited abnormally');
  summary.restore = await phase('restore');
  assert.equal(summary.restore.code, 0, 'Independent recovery worker failed');
  const restored = JSON.parse(readFileSync(join(evidence, 'restore-result.json'), 'utf8'));
  const seam = JSON.parse(readFileSync(join(evidence, 'crash-seam.json'), 'utf8'));
  assert.equal(restored.totalNativeStarted, 1);
  assert.equal(restored.recoveredNativeStarts, 0);
  assert.equal(restored.priorHostState, 'stopped');
  assert.notEqual(restored.newHostBirth.pid, seam.hostBirth.pid);
  assert.equal(restored.passed, true);
  summary.passed = true;
} catch (error) { summary.error = scrub(String(error)); process.exitCode = 1; }
finally { writeFileSync(join(evidence, 'driver-result.json'), JSON.stringify(summary, null, 2) + '\n', { mode: 0o600 }); console.info('D20-RS02', JSON.stringify(summary)); }
