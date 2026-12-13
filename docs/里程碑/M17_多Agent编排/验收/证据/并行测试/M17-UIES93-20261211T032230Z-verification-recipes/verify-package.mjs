import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname,join} from 'node:path';

const root=dirname(import.meta.filename);
const previous='/private/tmp/willyou-verification-materials.5qOyUXSq/package/mac-arm64/WillYou.app/Contents/Resources';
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
assert.equal(before,'b49b4f1b3f71c1fc706a5ecb9ab7b7e4f888a91629e718a24f980b1cb96f1659');
assert.notEqual(after,before);
const old=compiled(previousAsar),current=compiled(actualAsar);
const changes=[...new Set([...old.keys(),...current.keys()])].filter(name=>old.get(name)!==current.get(name)).sort();
assert.ok(changes.includes('out/main/index.js'));
assert.ok(changes.some(name=>name.startsWith('out/renderer/')));
assert.ok(changes.every(name=>name==='out/main/index.js'||name.startsWith('out/renderer/')));
for(const [name,digest] of current)assert.equal(hashFile(join(source,name)),digest,name);
const main=asar.extractFile(actualAsar,'out/main/index.js').toString();
for(const label of ['当前确认稿已绑定 ','本机原生资格尚未批准同一份已确认的软件验证配方','verification-recipe']) {
  assert.ok(main.includes(label),label);
}
const ui=[...current.keys()].filter(name=>name.startsWith('out/renderer/')&&name.endsWith('.js'));
assert.ok(ui.some(name=>asar.extractFile(actualAsar,name).toString().includes('添加验证配方')));
const index=JSON.parse(readFileSync(join(actual,'capability-bundles/index.json'),'utf8'));
const nativeNames=['native/willyou-process-identity',join('capability-bundles',index.runtimes[0].path,'mcp-bridge.cjs')];
const native=Object.fromEntries(nativeNames.map(name=>[name,{before:hashFile(join(previous,name)),after:hashFile(join(actual,name))}]));
assert.ok(Object.values(native).every(v=>v.before===v.after));
const productionSource=JSON.parse(readFileSync(join(root,'source-digests.json'),'utf8'));
for(const [name,digest] of Object.entries(productionSource))assert.equal(hashFile(join(source,name)),digest,name);
const manifest={before,after,changes,fileCount:current.size,sourceMatches:true,native,productionSource,
  executableSha256:hashFile(join(bundle,'Contents/MacOS/WillYou'))};
writeFileSync(join(root,'package-verified.json'),JSON.stringify(manifest,null,2)+'\n',{mode:0o600});
console.log(JSON.stringify(manifest));
