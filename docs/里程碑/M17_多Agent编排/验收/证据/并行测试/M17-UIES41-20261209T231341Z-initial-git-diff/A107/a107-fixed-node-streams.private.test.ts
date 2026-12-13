import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import release from '@root/resources/software-verification/node-release.json';
import { probeBundledSoftwareNode } from './software-node-runtime';
import { runApprovedNodeVerification } from './software-test-runner';

const root = realpathSync(process.env.WILLYOU_A107_PRIVATE!);
const resources = realpathSync(process.env.WILLYOU_A107_PACKAGED_RESOURCES!);
const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');
const save = (name: string, data: unknown) =>
  writeFileSync(join(root, 'evidence', name), JSON.stringify(data, null, 2) + '\n', { flag: 'wx', mode: 0o600 });

it('A107 pinned Node distinguishes legitimate nonzero output, exact stderr failure, and per-case scratch', async () => {
  expect(root).toBe('/private/tmp/willyou-a107-nonzero-streams.yg3VLK70');
  expect(resources).toBe('/private/tmp/M17-A004-original-reply.1bo6lREf/package/mac-arm64/WillYou.app/Contents/Resources');
  const packageMetadata = JSON.parse(readFileSync('/private/tmp/M17-A004-original-reply.1bo6lREf/package-verification.json','utf8'));
  const asar = execFileSync('/usr/bin/shasum', ['-a','256',join(resources,'app.asar')],{encoding:'utf8'}).split(/\s+/,1)[0];
  expect(asar).toBe(packageMetadata.asarSha256);
  expect(asar).toBe('85dd25c75f528b842e3c56386e5222fe179dddf037177b423ee7facafef79bec');

  const taskRoot = realpathSync(mkdtempSync(join(root, 'tmp', 'task-')));
  const candidate = join(taskRoot, 'repo'), verifyRoot = join(taskRoot, 'verify'), preflightRoot = join(taskRoot, 'preflight');
  for (const path of [candidate, verifyRoot, preflightRoot]) mkdirSync(path, { mode: 0o700 });
  const git = (...args: string[]) => execFileSync('/usr/bin/git',
    ['--no-optional-locks', '-c', 'core.hooksPath=/dev/null', '-c', 'protocol.allow=never', '-C', candidate, ...args],
    { encoding: 'utf8', timeout: 4000, env: {
      HOME: join(root, 'home'), PATH: '/usr/bin:/bin', LANG: 'C', GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: '/dev/null', GIT_ALLOW_PROTOCOL: '', GIT_TERMINAL_PROMPT: '0', GIT_NO_LAZY_FETCH: '1',
      GIT_AUTHOR_DATE: '2026-12-09T13:00:00Z', GIT_COMMITTER_DATE: '2026-12-09T13:00:00Z',
    }}).trim();
  const entry = 'case.mjs', native = realpathSync(join(resources, 'native'));
  const node = join(native, 'software-node', 'arm64', 'node');
  const executableDigest = release.darwin.arm64.executableSha256;
  const executable = lstatSync(node, { bigint: true });
  const identity = { path: node, dev: String(executable.dev), inode: String(executable.ino), digest: sha256(readFileSync(node)) };
  const input = '前两行 🧪\n带引号 "原值" 和 TAB\t尾部\\\n';
  const args = ['', '前置 argv 🧪', '第二行\n "原值" \\'];
  const expectedStdout = JSON.stringify({ argv: args, stdin: input, fromPreviousCase: false, scratch: '真实当前用例的合成暂存' }) + '\n';
  const expectedStderr = '应用诊断 🧪\t原始内容\n本行不应被启动前导裁剪\n';
  const cases = ['known-nonzero', 'stderr-byte-mismatch', 'new-scratch-same-input'].map((id, index) => ({
    id, args, stdin: input, expectedStdout, expectedStderr: expectedStderr + (index === 1 ? '!' : ''), expectedExitCode: 7,
  }));
  const recipe = { node, executableDigest, libraries: [], entry, requiredFiles: [], cases };

  let cleared = false;
  try {
    expect(identity.digest).toBe(executableDigest);
    git('init', '--initial-branch=main');
    git('config', 'user.name', 'A107 local fixture');
    git('config', 'user.email', 'fixture@example.invalid');
    writeFileSync(join(candidate, entry), readFileSync(join(root, entry)), { mode: 0o600 });
    git('add', '--', entry);
    git('commit', '-m', 'Frozen synthetic approved A107 exact stream fixture');
    const state = () => ({ head: git('rev-parse', 'HEAD'), tree: git('rev-parse', 'HEAD^{tree}'),
      status: git('status', '--porcelain=v1'), remotes: git('remote'), fileDigest: sha256(readFileSync(join(candidate, entry))) });
    const before = state(), stat = lstatSync(candidate, { bigint: true });
    expect(before).toMatchObject({ status: '', remotes: '' });
    const ref = { cwd: candidate, workTree: candidate, gitDir: git('rev-parse', '--absolute-git-dir'), dev: String(stat.dev), ino: String(stat.ino),
      ref: before.head, commit: before.head, tree: before.tree, private: false };
    save('start.json',{ asar, identity, ref, before, recipe, hostPid: process.pid });

    const preflight = probeBundledSoftwareNode(native, preflightRoot, recipe);
    expect(preflight).toMatchObject({ version: 'v' + release.version,
      isolation: { snapshotWritable: false, originalReadable: false, scratchRoundTrip: true } });
    expect(readdirSync(preflightRoot)).toEqual([]);
    const actual = await runApprovedNodeVerification(verifyRoot, ref, recipe, new AbortController().signal);
    const after = state();
    const raw = actual.cases.map(row => ({
      ...row, stdout: Buffer.from(row.stdout, 'base64').toString('utf8'), stderr: Buffer.from(row.stderr, 'base64').toString('utf8'),
    }));
    save('observation.json',{ preflight, actual, raw, after, verifierEntries: readdirSync(verifyRoot), preflightEntries: readdirSync(preflightRoot) });
    expect(actual.runtimeVersion).toBe(preflight.version);
    expect(actual.complete).toBe(true);
    expect(raw.map(row => row.status)).toEqual(['pass', 'fail', 'pass']);
    for (const row of raw) {
      expect(row).toMatchObject({ exitCode: 7, stdout: expectedStdout, stderr: expectedStderr,
        stdoutDigest: sha256(expectedStdout), stderrDigest: sha256(expectedStderr) });
      expect(JSON.parse(row.stdout).fromPreviousCase).toBe(false);
    }
    expect(after).toEqual(before);
    expect(readdirSync(verifyRoot)).toEqual([]);
    expect(readdirSync(preflightRoot)).toEqual([]);
    cleared = true;
  } finally {
    if(cleared) rmSync(taskRoot, {recursive:true,force:true});
    save('cleanup.json',{ taskRootResidual: readdirSync(join(root,'tmp')).filter(name=>name.startsWith('task-')), removed: cleared,
      usedExternalNetwork:false, providerInvoked:false, realUserFiles:false });
  }
}, 26000);
