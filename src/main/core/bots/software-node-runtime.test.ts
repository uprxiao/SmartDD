import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import release from '@root/resources/software-verification/node-release.json';
import { assertBundledSoftwareNode } from './software-node-runtime';

const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
const isSupported = process.platform === 'darwin' && (process.arch === 'arm64' || process.arch === 'x64');

it.skipIf(!isSupported)('rejects a different runtime descriptor and a symlink at the packaged path before approval', () => {
  const resources = realpathSync(mkdtempSync(join(tmpdir(), 'willyou-node-pin-')));
  try {
    const root = join(resources, 'software-node', arch);
    const node = join(root, 'node');
    const sibling = join(resources, 'other-node');
    const pinned = { node, executableDigest: release.darwin[arch].executableSha256, libraries: [] };
    mkdirSync(root, { recursive: true });
    writeFileSync(sibling, 'test fixture', { mode: 0o500 });
    expect(() => assertBundledSoftwareNode(resources, { ...pinned, node: sibling })).toThrow('固定运行器');
    expect(() => assertBundledSoftwareNode(resources, { ...pinned, executableDigest: '0'.repeat(64) })).toThrow('固定运行器');
    expect(() => assertBundledSoftwareNode(resources, { ...pinned, libraries: [{ path: 'other.dylib', digest: '0'.repeat(64) }] })).toThrow('固定运行器');
    symlinkSync(sibling, node);
    expect(() => assertBundledSoftwareNode(resources, pinned)).toThrow('文件身份不符');
    rmSync(node);
    writeFileSync(node, 'test fixture', { mode: 0o400 });
    expect(() => assertBundledSoftwareNode(resources, pinned)).toThrow('文件身份不符');
    chmodSync(node, 0o500);
    expect(() => assertBundledSoftwareNode(resources, pinned)).toThrow('实际字节与锁定摘要不符');
  } finally {
    rmSync(resources, { recursive: true, force: true });
  }
});
