import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync,realpathSync } from 'node:fs';
import { join } from 'node:path';

export const packageRoot='/private/tmp/willyou-ordered-base-build.4czt_dhr';
export const manifestSha='79b3d51dfe88da820eec883bd5f8454e3bf31534f05cb7885df4af0fdc6e7741';
const frozenInputHash='ca23525e4f3153d4b0c6b109ad8a702edf34b3826c1dc77b220c997dec89b0a3';
const expected={commit:'8acea80a7f27a85499dd20c9b18f88c815c0c067',asarSha256:'31b96e6b2457191c028323446209a5774dc1a194d0c39fc40318ac633510be9d',
 mainSha256:'9285ab58e5dab2d42e5145efec3aa97cfa1eedbfd0e3c1d155ff1dd6d8549f53',
 appExecutableSha256:'9c6043574832963166ef96add5b7d6c83c0ab676b1cc5cb2ada06e5ab97e9c2e',
 nativeProcessIdentitySha256:'9a411649c1ce197276ed73446ad55c1ca418c9a3b46ff5e2f7940f15f51882c5'};
const sha=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
const files=['src/main/core/bots/host-tools.ts','src/main/core/bots/host-tools.test.ts','src/main/core/bots/native-document-work.ts',
 'src/main/core/bots/context-runtime.ts','src/main/core/bots/team-service.ts','src/main/core/bots/plan-validation.ts',
 'src/main/core/bots/attempt-service.ts','src/main/core/bots/software-evidence-authority.ts',
 'src/main/core/agent/agent-task-service.ts',
 'src/main/core/agent/turn-diff-worker.ts','src/main/core/agent/turn-diffs.ts','src/main/core/agent/git-workspaces.ts',
 'src/renderer/features/bots/work-group.tsx',
 'src/renderer/features/agent-tasks/agent-task-view.tsx','src/renderer/lib/layout/sidebar-projects.tsx',
 'src/renderer/lib/layout/workspace.tsx','scripts/lib/electron-harness.mjs'];
export function bindA76(path=packageRoot,digest=manifestSha){
 assert.equal(path,packageRoot,'Only this exact signed A76 package root may be used');
 assert.equal(digest,manifestSha,'Only the coordinator-supplied signed A76 manifest SHA may be used');
 const source=join(path,'source'),verificationFile=join(path,'package-verification.json');
 for(const target of [path,source,verificationFile])assert.equal(realpathSync(target),target);
 assert.equal(sha(verificationFile),digest);
 const manifest=JSON.parse(readFileSync(verificationFile));
 const appPath=join(path,'package/mac-arm64/WillYou.app');
 assert.deepEqual([manifest.appPath,manifest.sourceRoot,manifest.branch,manifest.codeSignatureVerified],[appPath,source,'feature/0.1.8',true]);
 for(const [field,value] of Object.entries(expected))assert.equal(manifest[field],value);
 assert(['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'].every(key=>manifest.checks[key]==='passed'));
 const inputPath=join(path,'inputs.json');
 assert.equal(sha(inputPath),frozenInputHash);
 const frozen=JSON.parse(readFileSync(inputPath));
 const sourceProof={};
 for(const name of files){
   const file=join(source,name);
   assert.equal(realpathSync(file),file);
   const actual=sha(file);assert.equal(actual,frozen[name],name);
   if(manifest.sourceInputs[name])assert.equal(actual,manifest.sourceInputs[name],name);
   sourceProof[name]=actual;
 }
 const appExe=join(appPath,'Contents/MacOS/WillYou'),asar=join(appPath,'Contents/Resources/app.asar');
 const processIdentity=join(appPath,'Contents/Resources/native/willyou-process-identity');
 for(const [file,wanted] of [[appExe,expected.appExecutableSha256],[asar,expected.asarSha256],[processIdentity,expected.nativeProcessIdentitySha256]]){
   assert.equal(realpathSync(file),file);assert.equal(sha(file),wanted);
 }
 return {source,verificationFile,manifest,appPath,appExe,asar,processIdentity,sourceProof,frozenInputHash};
}
export function packageNegatives(){
 const denied=[
  ['/private/tmp/willyou-reviewed-integration-build.qb5t2j_q',manifestSha],
  [packageRoot+'/../willyou-ordered-base-build.4czt_dhr',manifestSha],
  [packageRoot,'f6c1693cdd4ea29f40744b78e6c6a6deffe16964b7513ceddcfff47d9c0c88fc'],
  [packageRoot,'bad'],
 ];
 for(const input of denied)assert.throws(()=>bindA76(...input),/Only/);
 return denied.length;
}
