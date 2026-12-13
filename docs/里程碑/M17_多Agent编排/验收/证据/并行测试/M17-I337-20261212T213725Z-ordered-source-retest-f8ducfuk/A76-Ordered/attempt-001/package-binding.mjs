import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync,realpathSync } from 'node:fs';
import { join } from 'node:path';

export const candidateRoot='/private/tmp/willyou-ordered-base-build.4czt_dhr';
const pathShape=/^src\/main\/core\/(?:agent|bots)\/[a-z0-9.-]+\.ts$/;
export const digest=/^[a-f0-9]{64}$/;
const expectedInput='ca23525e4f3153d4b0c6b109ad8a702edf34b3826c1dc77b220c997dec89b0a3';
const sha=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
const payloads=['src/main/core/bots/host-tools.ts','src/main/core/bots/host-tools.test.ts','src/main/core/bots/native-document-work.ts',
 'src/main/core/bots/attempt-service.ts','src/main/core/bots/m14-git-input-authority.ts','src/main/core/bots/git-integration-service.ts',
 'src/main/core/bots/code-review-evidence.ts','src/main/core/bots/plan-validation.ts','src/main/core/agent/delegation-service.ts'];
const expectedHost='725b0a9fd8be3ef5a650573e8e69c6c6aaae6a21836dd2276b38fec134c82dde';
export function validateTarget(path){
 assert.equal(path,candidateRoot,'Only the designated A76 signed package root is allowed');
 return path;
}
export function bindA76(phase,pinned,root=candidateRoot){
 validateTarget(root);
 assert.equal(realpathSync(root),root);
 const source=join(root,'source');
 assert.equal(realpathSync(source),source);
 const input=join(root,'inputs.json');
 assert.equal(sha(input),expectedInput);
 const fileDigests=JSON.parse(readFileSync(input));
 const payloadsMatched={};
 for(const child of payloads){
  assert(pathShape.test(child));const path=join(source,child);
  assert.equal(realpathSync(path),path);
  assert(digest.test(fileDigests[child]));assert.equal(sha(path),fileDigests[child]);
  payloadsMatched[child]=fileDigests[child];
 }
 assert.equal(payloadsMatched['src/main/core/bots/host-tools.ts'],expectedHost);
 const appPath=join(root,'package/mac-arm64/WillYou.app');
 const appExe=join(appPath,'Contents/MacOS/WillYou');
 const asar=join(appPath,'Contents/Resources/app.asar');
 const processIdentity=join(appPath,'Contents/Resources/native/willyou-process-identity');
 const verificationFile=join(root,'package-verification.json');
 if(phase==='--offline'){
  assert.equal(pinned,undefined);
  return {source,appPath,appExe,asar,processIdentity,payloadsMatched,build:{sourceInputsSha256:expectedInput,packageVerified:false}};
 }
 assert(['--verify-package','--live'].includes(phase)&&digest.test(pinned??''),'A76 requires the exact externally sealed manifest SHA256');
 assert.equal(realpathSync(verificationFile),verificationFile);
 assert.equal(sha(verificationFile),pinned);
 const manifest=JSON.parse(readFileSync(verificationFile));
 assert.equal(manifest.appPath,appPath);
 assert.equal(manifest.sourceRoot,source);
 assert.equal(manifest.branch,'feature/0.1.8');
 assert(/^[a-f0-9]{40}$/.test(manifest.commit));
 assert.equal(manifest.codeSignatureVerified,true);
 assert(['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'].every(key=>manifest.checks[key]==='passed'));
 for(const [path,wanted] of [[appExe,manifest.appExecutableSha256],[asar,manifest.asarSha256],[processIdentity,manifest.nativeProcessIdentitySha256]]){
   assert(digest.test(wanted));assert.equal(realpathSync(path),path);assert.equal(sha(path),wanted);
 }
 assert(digest.test(manifest.mainSha256));
 const build={commit:manifest.commit,asarSha256:manifest.asarSha256,executableSha256:manifest.appExecutableSha256,
  verificationSha256:pinned,sourceInputsSha256:expectedInput,packageVerified:true};
 return {source,appPath,appExe,asar,processIdentity,payloadsMatched,manifest,verificationFile,build};
}
