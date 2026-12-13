import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync, type BigIntStats } from 'node:fs';
import { join } from 'node:path';
import type { z } from 'zod';
import release from '@root/resources/software-verification/node-release.json';
import { probeSoftwareVerificationEnvironment, type trustedNodeRecipeSchema } from './software-test-runner';

let verifiedNode: { path: string; identity: BigIntStats } | undefined;

export function bundledSoftwareNodeIdentity(nativeResources:string){
  if(process.platform!=='darwin'||(process.arch!=='arm64'&&process.arch!=='x64'))
    throw Error('当前平台没有已获准的软件验证运行器');
  return {node:join(realpathSync(nativeResources),'software-node',process.arch,'node'),
    executableDigest:release.darwin[process.arch].executableSha256,libraries:[]};
}

function sameExecutable(a: BigIntStats, b: BigIntStats) {
  return a.dev === b.dev && a.ino === b.ino && a.size === b.size && a.mode === b.mode &&
    a.ctimeNs === b.ctimeNs && a.mtimeNs === b.mtimeNs;
}

export function assertBundledSoftwareNode(
  nativeResources: string,
  recipe: Pick<z.infer<typeof trustedNodeRecipeSchema>, 'node' | 'executableDigest' | 'libraries'>,
) {
  const {node,executableDigest}=bundledSoftwareNodeIdentity(nativeResources);
  if (recipe.node !== node || recipe.executableDigest !== executableDigest || recipe.libraries.length) {
    throw Error('软件验证配方没有绑定到本应用获准的固定运行器');
  }
  const file = lstatSync(node, { bigint: true });
  if (!file.isFile() || realpathSync(node) !== node || !(file.mode & 0o111n)) {
    throw Error('已获准的软件验证运行器文件身份不符');
  }
  if (verifiedNode?.path === node && sameExecutable(verifiedNode.identity, file)) return;

  const descriptor = openSync(node, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const opened = fstatSync(descriptor, { bigint: true });
    if (!sameExecutable(file, opened)) throw Error('已获准的软件验证运行器文件身份不符');
    const hash = createHash('sha256');
    const buffer = Buffer.allocUnsafe(1024 * 1024);
    let bytes: number;
    while ((bytes = readSync(descriptor, buffer, 0, buffer.length, null)) > 0) hash.update(buffer.subarray(0, bytes));
    if (!sameExecutable(opened, fstatSync(descriptor, { bigint: true })) ||
      !sameExecutable(opened, lstatSync(node, { bigint: true })) || realpathSync(node) !== node) {
      throw Error('软件验证运行器在核验期间发生变化');
    }
    if (hash.digest('hex') !== recipe.executableDigest) throw Error('软件验证运行器实际字节与锁定摘要不符');
    verifiedNode = { path: node, identity: opened };
  } finally {
    closeSync(descriptor);
  }
}

export function probeBundledSoftwareNode(
  nativeResources:string,privateRoot:string,
  recipe:Pick<z.infer<typeof trustedNodeRecipeSchema>,'node'|'executableDigest'|'libraries'|'workingDirectory'>,
){
  assertBundledSoftwareNode(nativeResources,recipe);
  const proof=probeSoftwareVerificationEnvironment(privateRoot,recipe.node,recipe.workingDirectory==='private-scratch');
  assertBundledSoftwareNode(nativeResources,recipe);
  if(proof.version!=='v'+release.version)throw Error('软件验证预检的实际运行器版本与锁定版本不符');
  return proof;
}
