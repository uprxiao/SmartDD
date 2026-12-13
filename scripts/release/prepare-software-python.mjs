import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, linkSync, lstatSync, mkdirSync, mkdtempSync, openSync, readSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { parseArgs } from 'node:util';
import { isMain, readJson, root } from './common.mjs';

const lock = readJson(join(root, 'resources/software-verification/python-release.json'));

function lockedArchive(path, target) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const before = fstatSync(fd, { bigint: true });
    if (!before.isFile() || before.size !== BigInt(target.bytes)) throw new Error('Python verifier archive size does not match the release lock');
    const bytes = Buffer.alloc(target.bytes);
    for (let offset = 0; offset < bytes.length;) {
      const count = readSync(fd, bytes, offset, bytes.length - offset, offset);
      if (!count) throw new Error('Python verifier archive ended before the locked size');
      offset += count;
    }
    const after = fstatSync(fd, { bigint: true });
    if (after.size !== before.size || after.mtimeNs !== before.mtimeNs || after.ctimeNs !== before.ctimeNs ||
      createHash('sha256').update(bytes).digest('hex') !== target.sha256) throw new Error('Python verifier archive digest does not match the release lock');
    return bytes;
  } finally {
    closeSync(fd);
  }
}

const probe = `import errno, http.client, json, platform, socket, sqlite3, ssl, sys, unittest
with sqlite3.connect(':memory:') as database:
    value = database.execute('select 1').fetchone()[0]
with socket.socket() as server:
    try:
        server.bind(('127.0.0.1', 0))
    except OSError as error:
        assert error.errno in (errno.EPERM, errno.EACCES), error
    else:
        raise RuntimeError('network restriction not active')
assert sys.flags.isolated and sys.flags.no_site and sys.dont_write_bytecode
assert 'site' not in sys.modules and 'sitecustomize' not in sys.modules and value == 1
print(json.dumps({'version': platform.python_version(), 'machine': platform.machine(), 'prefix': sys.prefix,
    'paths': sys.path, 'sqlite': sqlite3.sqlite_version, 'ssl': ssl.OPENSSL_VERSION, 'localBindDenied': True}))`;

/** Prepare and qualify the exact upstream tarball on the current macOS build host. */
export function prepareSoftwarePython({ arch = process.arch, cache = join(root, 'release/engine-cache/software-python'), archive, offline = false } = {}) {
  const target = lock.darwin[arch];
  if (!target || process.platform !== 'darwin' || process.arch !== arch) throw new Error('Python verifier requires a matching macOS host');
  const asset = `cpython-${lock.version}+${lock.release}-${target.target}-install_only.tar.gz`;
  const cached = archive ?? join(cache, asset);
  if (!isAbsolute(cached)) throw new Error('Python verifier archive must be an absolute path');
  const scratch = mkdtempSync(join(realpathSync(tmpdir()), 'willyou-software-python-'));
  const descriptor = lstatSync(scratch, { bigint: true });
  try {
    const env = { PATH: '/usr/bin:/bin', HOME: scratch, TMPDIR: scratch, LANG: 'C' };
    let bytes;
    try {
      bytes = lockedArchive(cached, target);
    } catch (error) {
      if (archive || offline || error.code !== 'ENOENT') throw error;
      mkdirSync(cache, { recursive: true });
      const staging = mkdtempSync(join(cache, `${arch}-`));
      try {
        const download = join(staging, 'python.tar.gz');
        const url = `https://github.com/${lock.distribution}/releases/download/${lock.release}/${encodeURIComponent(asset)}`;
        execFileSync('/usr/bin/curl', ['-q', '--fail', '--silent', '--show-error', '--location', '--proto', '=https', '--proto-redir', '=https',
          '--retry', '2', '--connect-timeout', '15', '--max-time', '120', '--output', download, url], { env, timeout: 150_000 });
        bytes = lockedArchive(download, target);
        try {
          linkSync(download, cached);
        } catch (race) {
          if (race.code !== 'EEXIST') throw race;
          bytes = lockedArchive(cached, target);
        }
      } finally {
        rmSync(staging, { recursive: true, force: true });
      }
    }
    // The extractor receives the exact bytes that passed the lock, not a subsequently reopened path.
    execFileSync('/usr/bin/tar', ['-xf', '-', '-C', scratch, 'python'], { input: bytes, env, timeout: 30_000 });
    const distribution = join(scratch, 'python');
    const minor = lock.version.split('.').slice(0, 2).join('.');
    const interpreter = join(distribution, 'bin', `python${minor}`);
    if (realpathSync(interpreter) !== interpreter || !lstatSync(interpreter).isFile() ||
      !lstatSync(join(distribution, 'lib', `python${minor}`, 'LICENSE.txt')).isFile()) throw new Error('Python verifier distribution layout does not match the release');
    const policy = `(version 1) (deny default) (allow process-exec (literal ${JSON.stringify(interpreter)}))
      (allow sysctl-read) (allow process-info* (target self)) (allow file-read-metadata)
      (allow file-read* (literal "/") (subpath "/System") (subpath "/usr/lib") (subpath "/Library/Apple")
        (subpath "/private/var/db/dyld") (literal "/dev/null") (literal "/dev/urandom") (subpath ${JSON.stringify(distribution)}))`;
    const evidence = JSON.parse(execFileSync('/usr/bin/sandbox-exec', ['-p', policy, interpreter, '-I', '-S', '-B', '-c', probe],
      { cwd: scratch, env, encoding: 'utf8', timeout: 12_000, maxBuffer: 8192 }));
    const expectedMachine = arch === 'arm64' ? 'arm64' : 'x86_64';
    const stdlib = join(distribution, 'lib', `python${minor}`);
    const paths = [join(distribution, 'lib', `python${minor.replace('.', '')}.zip`), stdlib, join(stdlib, 'lib-dynload')];
    if (evidence.version !== lock.version || evidence.machine !== expectedMachine || evidence.prefix !== distribution ||
      JSON.stringify(evidence.paths) !== JSON.stringify(paths) || evidence.localBindDenied !== true) throw new Error('Python verifier returned an unexpected runtime or isolation receipt');
    return { archive: cached, sha256: target.sha256, bytes: target.bytes, ...evidence, paths: evidence.paths.map(path => path.slice(distribution.length + 1)) };
  } finally {
    const current = lstatSync(scratch, { bigint: true });
    if (current.dev !== descriptor.dev || current.ino !== descriptor.ino) throw new Error('Python verifier scratch directory identity changed');
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (isMain(import.meta.url)) {
  const { values } = parseArgs({ options: { arch: { type: 'string' }, archive: { type: 'string' }, cache: { type: 'string' }, offline: { type: 'boolean' } } });
  console.log(JSON.stringify(prepareSoftwarePython(values), null, 2));
}
