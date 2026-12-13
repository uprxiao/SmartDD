import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, createReadStream, openSync } from 'node:fs';
import { chmod, lstat, mkdir, mkdtemp, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { readJson, root } from './common.mjs';

async function fileMatches(file, sha256, size) {
  try {
    const stat = await lstat(file);
    if (!stat.isFile() || (size !== undefined && stat.size !== size)) return false;
    const hash = createHash('sha256');
    for await (const bytes of createReadStream(file)) hash.update(bytes);
    return hash.digest('hex') === sha256;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

export async function prepareSoftwareNode(arch) {
  const lock = readJson(join(root, 'resources/software-verification/node-release.json'));
  const release = lock.darwin[arch];
  if (!release || process.platform !== 'darwin' || process.arch !== arch) throw new Error('Node verifier requires a matching macOS build host');
  const name = `node-v${lock.version}-darwin-${arch}`;
  const cache = join(root, 'release/engine-cache/software-node');
  const output = join(root, 'out/native/software-node', arch);
  const archive = join(cache, `${name}.tar.xz`);
  const executable = join(output, 'node');
  const license = join(output, 'LICENSE');
  if (await fileMatches(executable, release.executableSha256) && await fileMatches(license, lock.licenseSha256)) return;

  await mkdir(cache, { recursive: true });
  await mkdir(output, { recursive: true });
  const staging = await mkdtemp(join(cache, `${arch}-`));
  try {
    if (!await fileMatches(archive, release.archiveSha256, release.archiveBytes)) {
      const download = join(staging, 'node.tar.xz');
      execFileSync('/usr/bin/curl', ['--fail', '--silent', '--show-error', '--location', '--proto', '=https', '--proto-redir', '=https',
        '--retry', '2', '--connect-timeout', '15', '--max-time', '120', '--output', download, `https://nodejs.org/dist/v${lock.version}/${name}.tar.xz`]);
      if (!await fileMatches(download, release.archiveSha256, release.archiveBytes)) throw new Error('Node verifier archive does not match the release lock');
      await rename(download, archive);
    }
    for (const [member, destination, sha256, mode] of [
      ['bin/node', executable, release.executableSha256, 0o755],
      ['LICENSE', license, lock.licenseSha256, 0o644],
    ]) {
      const file = join(staging, member === 'bin/node' ? 'node' : 'LICENSE');
      const fd = openSync(file, 'wx', mode);
      try {
        execFileSync('/usr/bin/tar', ['-xOf', archive, `${name}/${member}`], { stdio: ['ignore', fd, 'pipe'], timeout: 60000 });
      } finally {
        closeSync(fd);
      }
      if (!await fileMatches(file, sha256)) throw new Error(`Node verifier ${member} does not match the release lock`);
      await chmod(file, mode);
      if (member === 'bin/node') {
        execFileSync('/usr/bin/codesign', ['--verify', '--strict', '-R', '=anchor apple generic and identifier "node" and certificate leaf[subject.OU] = "HX7739G8FX"', file]);
      }
      await rename(file, destination);
    }
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}
