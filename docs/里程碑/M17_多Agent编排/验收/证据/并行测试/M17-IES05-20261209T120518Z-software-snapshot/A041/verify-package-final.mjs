import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFileSync,realpathSync,writeFileSync} from 'node:fs';
import path from 'node:path';
const root='/private/tmp/willyou-a041-run.NuTGnpmv';
const source=path.join(root,'package-source');
const prior='/private/tmp/willyou-a040-stale.3zuYesfa';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const fileDigest=p=>digest(readFileSync(p));
const previous=read(path.join(prior,'package-verification.json'));
assert.equal(readFileSync(path.join(root,'evidence/package-final.exit'),'utf8').trim(),'0');
const appPath=realpathSync(path.join(root,'package-final/mac-arm64/WillYou.app'));
const res=path.join(appPath,'Contents/Resources');
const original=path.join(prior,'package/mac-arm64/WillYou.app/Contents/Resources/app.asar');
const archive=path.join(res,'app.asar');
const compiled=createRequire(path.join(source,'package.json'))(path.join(source,'node_modules/.pnpm/@electron+asar@3.4.1/node_modules/@electron/asar'));
const entries=asar=>compiled.listPackage(asar).map(s=>s.replace(/^\//,'')).filter(s=>/^out\/(main|preload|renderer)\/.+\.[a-z0-9]+$/.test(s)).sort();
assert.equal(fileDigest(original),previous.asarSha256);
assert.notEqual(fileDigest(archive),previous.asarSha256);
const before=entries(original),after=entries(archive);
assert.deepEqual(before,after);
const changedCompiledFiles=before.flatMap(name=>{
  const from=digest(compiled.extractFile(original,name)),to=digest(compiled.extractFile(archive,name));
  return from===to?[]:[{name,from,to}];
});
const builtin=compiled.extractFile(archive,'out/main/index.js').toString();
assert(builtin.includes('interruptedDependencyRework')&&builtin.includes('标识与完整对象字节不符'));
assert.deepEqual(changedCompiledFiles.map(entry=>entry.name),['out/main/index.js']);
const native=Object.fromEntries(Object.keys(previous.native).map(file=>[file,fileDigest(path.join(res,file))]));
const nativeSmoke=readFileSync(path.join(root,'evidence/package-final.txt'),'utf8').split('\n').filter(line=>line.startsWith('{"version":')&&line.includes('"sqlite":')).map(JSON.parse).at(-1);
assert(nativeSmoke&&['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'].every(name=>nativeSmoke[name]==='passed'));
const verification={commit:previous.commit,asarSha256:fileDigest(archive),executableSha256:fileDigest(path.join(appPath,'Contents/MacOS/WillYou')),
 appPath,previousAsarSha256:previous.asarSha256,compiledCount:after.length,changedCompiledFiles,native,nativeSmoke,
 changedNative:Object.keys(native).filter(name=>native[name]!==previous.native[name]),
 frozenInputsSha256:fileDigest(path.join(root,'evidence/package-final-inputs.sha256')),
 currentSourceSha256:fileDigest(path.join(root,'evidence/final-package-source-delta.sha256'))};
writeFileSync(path.join(root,'package-verification.json'),JSON.stringify(verification,null,2)+'\n',{mode:0o600});
console.log(JSON.stringify({asar:verification.asarSha256,changedCompiled:changedCompiledFiles.map(x=>x.name),checked:after.length,changedNative:verification.changedNative,nativeSmoke}));
