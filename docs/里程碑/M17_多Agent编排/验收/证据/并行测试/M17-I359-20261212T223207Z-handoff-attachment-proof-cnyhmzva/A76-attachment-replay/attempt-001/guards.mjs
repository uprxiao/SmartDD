import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,realpathSync,existsSync} from 'node:fs';
import {dirname,join} from 'node:path';


export const root='/private/tmp/willyou-handoff-attachment-proof.cnyhmzva';
export const bundle='/private/tmp/willyou-ordered-base-build.4czt_dhr';
export const pins={
  manifest:'79b3d51dfe88da820eec883bd5f8454e3bf31534f05cb7885df4af0fdc6e7741',
  input:'ca23525e4f3153d4b0c6b109ad8a702edf34b3826c1dc77b220c997dec89b0a3',
  asar:'31b96e6b2457191c028323446209a5774dc1a194d0c39fc40318ac633510be9d',
  main:'9285ab58e5dab2d42e5145efec3aa97cfa1eedbfd0e3c1d155ff1dd6d8549f53',
  executable:'9c6043574832963166ef96add5b7d6c83c0ab676b1cc5cb2ada06e5ab97e9c2e',
  identity:'9a411649c1ce197276ed73446ad55c1ca418c9a3b46ff5e2f7940f15f51882c5',
  commit:'8acea80a7f27a85499dd20c9b18f88c815c0c067',
};
export const approvedCli='/private/tmp/willyou-codex-file-enrollment.dHHBjUuu/runtime/home';
export const codexBin='/private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex';
export const codexSha='c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2';
export const hex=/^[0-9a-f]{64}$/;
export const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export const fileSha=path=>execFileSync('/usr/bin/shasum',['-a','256',path],{encoding:'utf8',timeout:32000,env:{PATH:'/usr/bin:/bin',LC_ALL:'C'}}).split(/\s+/)[0];
export function within(path,base=root,file){
  assert(typeof path==='string'&&path.startsWith(base+'/')&&!path.split('/').some(p=>p==='.'||p==='..'),'unsafe outside or ambiguous path');
  assert.equal(realpathSync(path),path,'physical path changed');
  const s=lstatSync(path);
  assert(!s.isSymbolicLink());
  if(file===true)assert(s.isFile()&&s.nlink===1);
  if(file===false)assert(s.isDirectory());
  return path;
}
export const ownPrivate=(path,file)=>{
  within(path,root,file);
  const s=lstatSync(path);assert(s.uid===process.getuid()&&(s.mode&0o077)===0);return path;
};
export function cliString(candidate){
  assert.equal(candidate,approvedCli,'must use only the explicitly authorized separate CLI enrollment');
  return candidate;
}
export function verifyPackage(selected=bundle){
  assert.equal(selected,bundle,'refusing stale or unexpected App package root');
  assert.equal(realpathSync(selected),selected);
  const manifestPath=within(join(selected,'package-verification.json'),selected,true);
  assert.equal(fileSha(manifestPath),pins.manifest);
  const data=JSON.parse(readFileSync(manifestPath,'utf8'));
  const source=within(join(selected,'source'),selected,false);
  const app=within(join(selected,'package/mac-arm64/WillYou.app'),selected,false);
  const asar=within(join(app,'Contents/Resources/app.asar'),app,true);
  const exe=within(join(app,'Contents/MacOS/WillYou'),app,true);
  const identity=within(join(app,'Contents/Resources/native/willyou-process-identity'),app,true);
  assert.equal(data.sourceRoot,source);assert.equal(data.appPath,app);
  assert.equal(data.branch,'feature/0.1.8');
  assert.equal(data.commit,pins.commit);
  assert.equal(data.mainSha256,pins.main);
  assert.equal(data.asarSha256,pins.asar);
  assert.equal(data.appExecutableSha256,pins.executable);
  assert.equal(data.nativeProcessIdentitySha256,pins.identity);
  assert.equal(data.codeSignatureVerified,true);
  assert.equal(data.nativeSmokeExitCode,0);
  assert(['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'].every(id=>data.checks[id]==='passed'));
  const input=within(join(selected,'inputs.json'),selected,true);
  assert.equal(fileSha(input),pins.input);
  assert.equal(data.frozenInputManifests['inputs.json'],pins.input);
  assert.equal(fileSha(asar),pins.asar);
  assert.equal(fileSha(exe),pins.executable);
  assert.equal(fileSha(identity),pins.identity);
  // These inputs define the behavior and original owner transport needed by this round.
  for(const path of ['src/main/core/bots/host-tools.ts','src/main/core/bots/quality-service.ts','src/main/core/bots/context-runtime.ts',
    'src/main/core/bots/native-document-work.ts','src/main/core/bots/git-integration-service.ts','src/main/core/bots/plan-validation.ts']){
    const observed=fileSha(within(join(source,path),source,true));
    assert.equal(observed,data.sourceInputs[path],path);
  }
  const frozen=JSON.parse(readFileSync(input,'utf8'));
  const harness='scripts/lib/electron-harness.mjs';
  assert.equal(fileSha(within(join(source,harness),source,true)),frozen[harness]);
  return {source,app,asar,exe,identity,manifestPath};
}
export function verifyEmptyUserData(path){
  ownPrivate(path,false);
  for(const p of ['smartdd.db','smartdd.db-wal','smartdd.db-shm','smartdd.db-journal'])assert(!existsSync(join(path,p)));
}
