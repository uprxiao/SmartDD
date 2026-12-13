import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,realpathSync,existsSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {freshProject,privateRoot} from './run-materials.mjs';

export const root=privateRoot;
export const bundle='/private/tmp/willyou-reviewed-integration-build.qb5t2j_q';
export const pins={
  manifest:'f6c1693cdd4ea29f40744b78e6c6a6deffe16964b7513ceddcfff47d9c0c88fc',
  input:'751efa58a3f880be4b48232669e3e577d26b4cfa235da97c6e90d04d0166e04a',
  asar:'8b653fa8ac2be0a360dbb798bab9c8525df05f4c40b1740ff0e4fcb5177c033f',
  main:'2229be000b23f29a23a006d5bd98b2145b28e49da34fcbaa2290d082679928bd',
  executable:'4d2cb7466e7240dbed5390e558570d98b74f04832fab8f5ec3e96fc3d0846120',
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
export function liveSpec(path){
  ownPrivate(path,true);
  assert.equal(dirname(path),root);
  const file=lstatSync(path);assert(file.size>0&&file.size<=4096);
  const spec=JSON.parse(readFileSync(path,'utf8'));
  validateLiveSpec(spec);
  return spec;
}
export function validateLiveSpec(spec){
  assert.deepEqual(Object.keys(spec).sort(),['cliHome','independent','manifestSha256','projectTag','version']);
  assert.equal(spec.version,1);assert.equal(spec.manifestSha256,pins.manifest);cliString(spec.cliHome);
  assert(/^[0-9a-z-]{1,39}$/.test(spec.projectTag)&&!['preflight','observer-offline'].includes(spec.projectTag));
  const p=spec.independent??{};
  assert.deepEqual(Object.keys(p).sort(),['effort','kind','model','profileDisplayName','readyWindowMs']);
  assert.equal(p.kind,'claude','F1 independent executor must be a separate Claude configured supplier');
  assert(/^I324 [0-9A-Za-z _-]{4,72}$/.test(p.profileDisplayName));
  assert(/^[0-9A-Za-z._:/-]{1,110}$/.test(p.model)&&!p.model.startsWith('REPLACE_'),'actual model ID must be selected from the approved applicable provider');
  assert(p.effort===null||['low','medium','high','xhigh','max'].includes(p.effort));
  assert(Number.isSafeInteger(p.readyWindowMs)&&p.readyWindowMs>=25000&&p.readyWindowMs<=900000);
  return spec;
}
export function verifyProfilePair(primary,secondary){
  for(const [value,kind] of [[primary,'codex'],[secondary,'claude']]){
    assert.equal(value.kind,kind);assert(uuid.test(value.target.profileId));assert(hex.test(value.reader.proofDigest));
    assert(uuid.test(value.reader.requestId)&&value.reader.state==='verified');
  }
  assert.equal(primary.source,'login');
  assert.equal(secondary.source,'provider');
  assert.notEqual(primary.target.profileId,secondary.target.profileId);
  assert.notEqual(primary.reader.requestId,secondary.reader.requestId);
  assert(primary.writer?.state==='verified'&&hex.test(primary.writer.proofDigest)&&uuid.test(primary.writer.requestId));
  assert.notEqual(primary.reader.requestId,primary.writer.requestId);
  return true;
}
export function verifyEmptyUserData(path){
  ownPrivate(path,false);
  for(const p of ['smartdd.db','smartdd.db-wal','smartdd.db-shm','smartdd.db-journal'])assert(!existsSync(join(path,p)));
}
export function projectFromTag(tag){
  assert(/^[0-9a-z-]{1,39}$/.test(tag)&&tag!=='preflight');
  return freshProject(join(root,'a045-f4-project-'+tag));
}
export function physicalProject(path){
  const pathSafe=freshProject(path);
  const seedPath=ownPrivate(join(root,pathSafe.split('/').at(-1)+'.initial.json'));
  const before=JSON.parse(readFileSync(seedPath,'utf8'));
  assert.equal(before.path,pathSafe);
  const git=(...args)=>execFileSync('/usr/bin/git',['--no-optional-locks','-C',pathSafe,'-c','core.hooksPath=/dev/null',...args],
    {encoding:'utf8',timeout:4000,env:{PATH:'/usr/bin:/bin',HOME:join(root,'fixture-home'),TMPDIR:join(root,'fixture-tmp'),LANG:'C',GIT_OPTIONAL_LOCKS:'0',
      GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0',GIT_ALLOW_PROTOCOL:'',GIT_NO_LAZY_FETCH:'1'}}).trimEnd();
  const after={path:pathSafe,head:git('rev-parse','HEAD'),tree:git('rev-parse','HEAD^{tree}'),branch:git('symbolic-ref','HEAD'),
    status:git('status','--porcelain=v1','--untracked-files=all'),index:fileSha(within(join(pathSafe,'.git/index'),pathSafe,true)),
    indexEntries:git('ls-files','--stage'),files:Object.fromEntries(Object.keys(before.files).map(name=>[name,fileSha(within(join(pathSafe,name),pathSafe,true))]))};
  assert.deepEqual(after,before);
  assert.equal(git('remote'),'');
  return after;
}
