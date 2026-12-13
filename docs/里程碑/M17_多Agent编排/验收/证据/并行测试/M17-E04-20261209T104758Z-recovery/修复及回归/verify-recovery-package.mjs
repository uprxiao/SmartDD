import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';

const root=realpathSync(dirname(process.argv[1]));
assert.match(root,/^\/private\/tmp\/willyou-m17-full-cd4lle9o\/a059-[A-Za-z0-9]+$/);
const parent=dirname(root),source=join(parent,'source');
const json=p=>JSON.parse(readFileSync(p,'utf8'));
const digest=(v)=>createHash('sha256').update(v).digest('hex');
const h=p=>digest(readFileSync(p));
const pins=json(join(root,'build-source-pin.json'));
const old=json(join(parent,'a005-fixed-package-verification.json'));
assert.equal(readFileSync(join(root,'package.exit'),'utf8').trim(),'0');
assert.equal(execFileSync('git',['-C',source,'rev-parse','HEAD']).toString().trim(),pins.commit);
assert.deepEqual(execFileSync('git',['-C',source,'diff','HEAD','--name-only'],{encoding:'utf8'}).trim().split('\n').sort(),Object.keys(pins.sourceFiles).sort());
for(const [p,expected] of Object.entries(pins.sourceFiles))assert.equal(h(join(source,p)),expected,p);
assert.equal(h(join(root,'source-recovery.patch')),pins.sourcePatchSha256);
const name='mac-arm64/WillYou.app/Contents/Resources';
const previous=join(parent,'a005-fixed-package',name);
const resources=realpathSync(join(root,'recovery-package',name));
const oldPack=join(previous,'app.asar'), newPack=join(resources,'app.asar');
assert.equal(h(oldPack),old.asarSha256);
assert.notEqual(h(newPack),old.asarSha256);
const require=createRequire(join(source,'package.json'));
const asar=require(join(source,'node_modules/.pnpm/@electron+asar@3.4.1/node_modules/@electron/asar'));
const files=p=>asar.listPackage(p).map(f=>f.replace(/^\//,'')).filter(f=>/^out\/(main|preload|renderer)\/.+\.[a-z0-9]+$/.test(f)).sort();
const oldFiles=files(oldPack),newFiles=files(newPack);
assert.deepEqual(oldFiles,newFiles);
const changed=[],same=[];
for(const name of oldFiles) {
  const before=digest(asar.extractFile(oldPack,name)), after=digest(asar.extractFile(newPack,name));
  if(before===after)same.push(name);
  else changed.push({path:name,before,after});
}
assert.deepEqual(changed.map(x=>x.path),['out/main/index.js']);
const verifiedNative=Object.fromEntries(Object.keys(old.native).map(n=>[n,h(join(resources,n))]));
assert.deepEqual(verifiedNative,old.native);
const log=readFileSync(join(root,'package.log'),'utf8');
const summary=log.split('\n').filter(line=>line.startsWith('{"version":')&&line.includes('"sqlite":')).map(JSON.parse).at(-1);
assert(summary&&['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'].every(x=>summary[x]==='passed'));
const result={...pins,asarSha256:h(newPack),executableSha256:h(join(dirname(resources),'MacOS/WillYou')),
              resources,oldAsarSha256:h(oldPack),native:verifiedNative,nativeSmoke:summary,
              sameCompiledFiles:same.length,changedCompiledFiles:changed};
writeFileSync(join(root,'recovery-package-verification.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({asarSha256:result.asarSha256,same:result.sameCompiledFiles,changed:changed.map(x=>x.path),native:6}));
