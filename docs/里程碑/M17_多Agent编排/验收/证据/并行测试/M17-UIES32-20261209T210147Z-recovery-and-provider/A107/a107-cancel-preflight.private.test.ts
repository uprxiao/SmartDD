import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { expect, it } from 'vitest';
import release from '@root/resources/software-verification/node-release.json';
import { probeBundledSoftwareNode } from './software-node-runtime';
import { runApprovedNodeVerification } from './software-test-runner';

const root = process.env.WILLYOU_A107_PRIVATE!;
const resources = process.env.WILLYOU_A107_PACKAGED_RESOURCES!;
const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');
const save = (name: string, data: unknown) =>
  writeFileSync(join(root, name), JSON.stringify(data, null, 2) + '\n', { mode: 0o600 });

type Witness = { pid: number; executable: string; version: string; cwd: string };

function usedDirectory(directory: string) {
  return readdirSync(directory, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => join(directory, entry.name));
}

function processAlive(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error;
    return false;
  }
}

it('A107 approved packaged Node cannot promote already written successful stdout after cancellation', async () => {
  const taskRoot = realpathSync(mkdtempSync(join(root, 'scratch', 'task-')));
  const candidate = join(taskRoot, 'repo'), runRoot = join(taskRoot, 'exec'), preflightRoot = join(taskRoot, 'preflight');
  for (const path of [candidate, runRoot, preflightRoot]) mkdirSync(path, { mode: 0o700 });

  const git = (...args: string[]) => execFileSync('/usr/bin/git',
    ['--no-optional-locks', '-c', 'core.hooksPath=/dev/null', '-c', 'protocol.allow=never', '-C', candidate, ...args],
    { encoding: 'utf8', timeout: 4000, env: {
      HOME: join(root, 'home'), PATH: '/usr/bin:/bin', LANG: 'C', GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: '/dev/null', GIT_ALLOW_PROTOCOL: '', GIT_TERMINAL_PROMPT: '0', GIT_NO_LAZY_FETCH: '1',
      GIT_AUTHOR_DATE: '2026-12-09T13:00:00Z', GIT_COMMITTER_DATE: '2026-12-09T13:00:00Z',
    }}).trim();
  const candidateBytes = readFileSync(join(root, 'candidate.mjs'));
  const report = JSON.stringify({ total: 42, label: '固定合成样例 🧪' }) + '\n';
  const entry = 'candidate.mjs', native = realpathSync(join(resources, 'native'));
  const node = join(native, 'software-node', 'arm64', 'node');
  const executableDigest = release.darwin.arm64.executableSha256;
  const executable = lstatSync(node, { bigint: true });
  const executableIdentity = { path: node, dev: String(executable.dev), inode: String(executable.ino), digest: sha256(readFileSync(node)) };
  const recipe = { node, executableDigest, libraries: [], entry, requiredFiles: [], cases:
    ['normal-exit', 'await-cancel', 'must-not-issue'].map(id => ({
      id, args: [id], stdin: '', expectedStdout: report, expectedStderr: '', expectedExitCode: 0,
    })),
  };
  const controller = new AbortController();
  let witness: Witness | undefined;
  let settle: Promise<unknown> | undefined;

  try {
    expect(executableIdentity.digest).toBe(executableDigest);
    git('init', '--initial-branch=main');
    git('config', 'user.name', 'A107 isolation fixture');
    git('config', 'user.email', 'fixture@example.invalid');
    writeFileSync(join(candidate, entry), candidateBytes, { mode: 0o600 });
    git('add', '--', entry); git('commit', '-m', 'Approved synthetic A107 exact exit fixture');
    const state = () => ({
      head: git('rev-parse', 'HEAD'), tree: git('rev-parse', 'HEAD^{tree}'),
      status: git('status', '--porcelain=v1'), entry: sha256(readFileSync(join(candidate, entry))),
    });
    const before = state(), stat = lstatSync(candidate, { bigint: true });
    const ref = { cwd: candidate, workTree: candidate, gitDir: git('rev-parse', '--absolute-git-dir'),
      dev: String(stat.dev), ino: String(stat.ino), ref: before.head, commit: before.head, tree: before.tree, private: false };
    const preflight = probeBundledSoftwareNode(native, preflightRoot, recipe);
    expect(preflight).toMatchObject({ version: 'v' + release.version,
      isolation: { snapshotWritable: false, originalReadable: false, scratchRoundTrip: true } });
    expect(readdirSync(preflightRoot)).toEqual([]);
    const packagedAsarSHA256 = execFileSync('/usr/bin/shasum', ['-a', '256', join(resources, 'app.asar')], {encoding:'utf8'}).split(/\s+/, 1)[0];
    save('start.json', { packagedAsarSHA256,
      executable: executableIdentity, preflight, ref, candidateInputSHA256: before.entry, hostPid: process.pid });

    const pending = runApprovedNodeVerification(runRoot, ref, recipe, controller.signal)
      .then(result => ({ result } as const), error => ({ error } as const));
    settle = pending;

    const readinessDeadline = AbortSignal.timeout(5000);
    while (!witness && !readinessDeadline.aborted) {
      for (const run of usedDirectory(runRoot)) {
        for (const scratch of usedDirectory(run)) {
          if (!scratch.split('/').at(-1)?.startsWith('scratch-')) continue;
          const readyPath = join(scratch, 'cancel-ready.json');
          if (!existsSync(readyPath)) continue;
          const bytes = readFileSync(readyPath, 'utf8');
          if (!bytes.endsWith('}')) continue;
          witness = JSON.parse(bytes) as Witness;
        }
      }
      if (!witness) await setTimeout(15);
    }
    if (!witness) {
      controller.abort();
      const ended = await pending;
      if ('error' in ended) throw ended.error;
      throw new Error('Expected witnessed process to emit readiness after exact stdout');
    }
    expect(witness.executable).toBe(node);
    expect(witness.version).toBe(preflight.version);
    expect(witness.cwd).toMatch(/\/verification-[^/]+\/candidate$/);
    expect(processAlive(witness.pid)).toBe(true);
    const processCommand = execFileSync('/bin/ps', ['-p', String(witness.pid), '-o', 'command='], { encoding:'utf8' }).trim();
    expect(processCommand.startsWith(node + ' ')).toBe(true);
    expect(processCommand.endsWith('candidate.mjs await-cancel')).toBe(true);
    const cancelIssuedAt = new Date().toISOString();
    controller.abort(new DOMException('A107 controlled user cancellation after exact output', 'AbortError'));
    const outcome = await pending;
    if ('error' in outcome) throw outcome.error;
    const actual = outcome.result;
    const after = state();
    const raw = actual.cases.map((observed) => {
      const stdout = Buffer.from(observed.stdout, 'base64'), stderr = Buffer.from(observed.stderr, 'base64');
      writeFileSync(join(root, observed.id + '.stdout'), stdout, { mode: 0o600 });
      writeFileSync(join(root, observed.id + '.stderr'), stderr, { mode: 0o600 });
      return { ...observed, stdout: stdout.toString('utf8'), stderr: stderr.toString('utf8') };
    });
    const observed = { cancelIssuedAt, actual, raw, witness, processCommand, candidateBefore: before,
      candidateAfter: after, processExited: !processAlive(witness.pid), remainingRunEntries: readdirSync(runRoot),
      remainingPreflightEntries: readdirSync(preflightRoot), thirdCaseIssued: actual.cases.some(caseResult => caseResult.id === 'must-not-issue') };
    save('observation.json', observed);
    expect(raw).toEqual([
      { id: 'normal-exit', status: 'pass', exitCode: 0, stdout: report, stderr: '', stdoutDigest: sha256(report), stderrDigest: sha256('') },
      { id: 'await-cancel', status: 'unknown', exitCode: null, stdout: report, stderr: '', stdoutDigest: sha256(report), stderrDigest: sha256('') },
    ]);
    expect(actual).toMatchObject({ snapshot: {commit: before.head, tree: before.tree},
      runtimeVersion: preflight.version, command: 'node-permission-macos-seatbelt', complete: false, isolation: preflight.isolation });
    expect(observed.processExited).toBe(true);
    expect(observed.remainingRunEntries).toEqual([]);
    expect(observed.remainingPreflightEntries).toEqual([]);
    expect(observed.thirdCaseIssued).toBe(false);
    expect(after).toEqual(before);
  } finally {
    if (!controller.signal.aborted) controller.abort();
    await settle;
    rmSync(taskRoot, { recursive: true, force: true });
  }
}, 20000);
