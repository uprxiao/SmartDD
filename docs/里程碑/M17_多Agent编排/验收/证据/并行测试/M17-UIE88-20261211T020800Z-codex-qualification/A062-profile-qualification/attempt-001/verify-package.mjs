import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname,join} from 'node:path';

const root=dirname(import.meta.filename);
const previous='/private/tmp/willyou-writer-cold.H2MDIKMu/package/mac-arm64/WillYou.app/Contents/Resources';
const bundle=join(root,'package/mac-arm64/WillYou.app'),actual=join(bundle,'Contents/Resources');
const source=join(root,'build-source');
const asar=createRequire(join(source,'package.json'))(join(source,'node_modules/.pnpm/@electron+asar@3.4.1/node_modules/@electron/asar'));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const hashFile=file=>hash(readFileSync(file));
const compiled=file=>new Map(asar.listPackage(file).map(name=>name.replace(/^\//,''))
  .filter(name=>/^out\/(main|preload|renderer)\/.+\.[a-z0-9]+$/.test(name))
  .map(name=>[name,hash(asar.extractFile(file,name))]));
const previousAsar=join(previous,'app.asar'),actualAsar=join(actual,'app.asar');
const before=hashFile(previousAsar),after=hashFile(actualAsar);
assert.equal(before,'437e07bc53030e2697f1a392e908fe3b0e26f8a0e8dd230822b0494d56fcf2ba');
assert.notEqual(after,before);
const old=compiled(previousAsar),current=compiled(actualAsar);
const changes=[...new Set([...old.keys(),...current.keys()])].filter(name=>old.get(name)!==current.get(name)).sort();
assert.deepEqual(changes,['out/main/index.js']);
for(const [name,digest] of current)assert.equal(hashFile(join(source,name)),digest,name);
const main=asar.extractFile(actualAsar,'out/main/index.js').toString();
for(const label of ['先核对真实 Codex 订阅账号及所选模型档位','原 Codex 回合的发行结果未核','重开前复验当前原订阅绑定','原生发']) {
  assert.ok(main.includes(label),label);
}
const index=JSON.parse(readFileSync(join(actual,'capability-bundles/index.json'),'utf8'));
const nativeNames=['native/willyou-process-identity',join('capability-bundles',index.runtimes[0].path,'mcp-bridge.cjs')];
const native=Object.fromEntries(nativeNames.map(name=>[name,{before:hashFile(join(previous,name)),after:hashFile(join(actual,name))}]));
assert.ok(Object.values(native).every(v=>v.before===v.after));
const inputNames=['native-profile-probe.ts','native-profile-qualification.ts','native-profile-qualification.test.ts'];
const productionSource=Object.fromEntries(inputNames.map(n=>[n,hashFile(join(source,'src/main/core/bots',n))]));
const manifest={before,after,changes,fileCount:current.size,sourceMatches:true,native,productionSource,
  executableSha256:hashFile(join(bundle,'Contents/MacOS/WillYou'))};
writeFileSync(join(root,'package-verified.json'),JSON.stringify(manifest,null,2)+'\n',{mode:0o600});
console.log(JSON.stringify(manifest));
