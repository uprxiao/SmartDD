import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {verifyCompiledPackage} from './compiled-package.mjs';

export const candidateRoot='/private/tmp/willyou-preparation-candidate-build.uwwo3quq';
export const offlineSourceRoot='/private/tmp/willyou-ordered-base-build.4czt_dhr';
const a76Inputs='ca23525e4f3153d4b0c6b109ad8a702edf34b3826c1dc77b220c997dec89b0a3';
const a76Asar='31b96e6b2457191c028323446209a5774dc1a194d0c39fc40318ac633510be9d';
const a76Archive=join(offlineSourceRoot,'package/mac-arm64/WillYou.app/Contents/Resources/app.asar');
export const digest=/^[a-f0-9]{64}$/;
const sha=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
const runtimeInputs=[
 'scripts/lib/electron-harness.mjs',
 'src/main/core/bots/host-tools.ts','src/main/core/bots/native-document-work.ts','src/main/core/bots/attempt-service.ts',
 'src/main/core/bots/m14-git-input-authority.ts','src/main/core/bots/git-integration-service.ts','src/main/core/bots/code-review-evidence.ts',
 'src/main/core/bots/plan-validation.ts','src/main/core/bots/context-runtime.ts','src/main/core/bots/native-profile-qualification.ts',
 'src/main/core/agent/delegation-service.ts','src/main/core/agent/wiring.ts','src/main/core/agent/managed-context.ts',
 'src/main/core/applications/agent-host-tools.ts','src/main/core/bots/work-controller.ts','src/main/core/bots/work-runtime.ts',
 'src/main/core/bots/work-service.ts','src/main/index.ts','src/renderer/features/bots/work-group.tsx'];
const checks=['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'];
function ownedPath(path,file){
 assert.equal(realpathSync(path),path,'physical package path changed');
 const stat=lstatSync(path);
 assert(!stat.isSymbolicLink()&&(file?stat.isFile():stat.isDirectory()),'unexpected package filesystem object');
 return path;
}
export function validateTarget(path){
 assert.equal(path,candidateRoot,'Only the specifically reserved A77 signed package root is allowed');
 return path;
}
export function validateManifest({manifest,basedir,source,appPath}){
 assert.equal(basedir,candidateRoot);
 assert.equal(manifest.sourceRoot,source);
 assert.equal(manifest.appPath,appPath);
 assert.equal(manifest.branch,'feature/0.1.8');
 assert(/^[a-f0-9]{40}$/.test(manifest.commit));
 assert.equal(manifest.codeSignatureVerified,true);
 assert.equal(manifest.nativeSmokeExitCode,0);
 assert(checks.every(key=>manifest.checks?.[key]==='passed'));
 for(const key of ['asarSha256','mainSha256','appExecutableSha256','nativeProcessIdentitySha256'])
   assert(digest.test(manifest[key]));
 assert.notEqual(manifest.asarSha256,a76Asar,'refusing old A76 ASAR as A77');
 assert(digest.test(manifest.frozenInputManifests?.['inputs.json']??''));
 assert.notEqual(manifest.frozenInputManifests['inputs.json'],a76Inputs,'refusing old A76 source snapshot as A77');
}
export function bindA77(phase,suppliedSha,expected=candidateRoot){
 validateTarget(expected);
 const offline=phase==='--offline';
 assert(offline?suppliedSha===undefined:['--verify-package','--live'].includes(phase)&&digest.test(suppliedSha??''),
   'Only offline is unbound; live or verification requires the exact coordinator-supplied A77 manifest SHA256');
 const basedir=ownedPath(offline?offlineSourceRoot:expected,false);
 const source=ownedPath(join(basedir,'source'),false);
 const appPath=join(basedir,'package/mac-arm64/WillYou.app');
 const appExe=join(appPath,'Contents/MacOS/WillYou');
 const asar=join(appPath,'Contents/Resources/app.asar');
 const processIdentity=join(appPath,'Contents/Resources/native/willyou-process-identity');
 const verificationFile=join(basedir,'package-verification.json');
 let manifest;
 if(!offline){
   ownedPath(appPath,false);
   assert.equal(sha(ownedPath(verificationFile,true)),suppliedSha);
   manifest=JSON.parse(readFileSync(verificationFile,'utf8'));
   validateManifest({manifest,basedir,source,appPath});
 }
 const inputsFile=ownedPath(join(basedir,'inputs.json'),true);
 const sourceInputsSha256=sha(inputsFile);
 assert.equal(sourceInputsSha256,offline?a76Inputs:manifest.frozenInputManifests['inputs.json']);
 const fileDigests=JSON.parse(readFileSync(inputsFile,'utf8'));
 const payloadsMatched={};
 for(const relative of runtimeInputs){
   const expectedDigest=fileDigests[relative];
   assert(digest.test(expectedDigest??''),relative);
   assert.equal(sha(ownedPath(join(source,relative),true)),expectedDigest,relative);
   if(!offline&&Object.hasOwn(manifest.sourceInputs,relative))assert.equal(manifest.sourceInputs[relative],expectedDigest);
   payloadsMatched[relative]=expectedDigest;
 }
 if(offline)return {source,appPath,appExe,asar,processIdentity,payloadsMatched,build:{sourceInputsSha256,packageVerified:false}};
 for(const [path,wanted] of [[appExe,manifest.appExecutableSha256],[asar,manifest.asarSha256],[processIdentity,manifest.nativeProcessIdentitySha256]])
   assert.equal(sha(ownedPath(path,true)),wanted);
 assert.equal(sha(ownedPath(a76Archive,true)),a76Asar);
 const compiled=verifyCompiledPackage({archive:asar,base:basedir,manifest,compareRendererTo:a76Archive});
 const build={commit:manifest.commit,asarSha256:manifest.asarSha256,executableSha256:manifest.appExecutableSha256,
   mainSha256:manifest.mainSha256,verificationSha256:suppliedSha,sourceInputsSha256,compiled,packageVerified:true};
 return {source,appPath,appExe,asar,processIdentity,payloadsMatched,manifest,verificationFile,build};
}
