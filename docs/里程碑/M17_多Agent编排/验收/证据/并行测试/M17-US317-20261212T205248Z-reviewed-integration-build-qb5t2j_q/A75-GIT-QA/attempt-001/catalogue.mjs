import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=dirname(fileURLToPath(import.meta.url));
const require=createRequire(join(root,'source/package.json'));
const asar=require('./node_modules/.pnpm/@electron+asar@3.4.1/node_modules/@electron/asar');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function catalogue(folder){
 const manifest=JSON.parse(readFileSync(join(folder,'package-verification.json')));
 const file=join(folder,'package/mac-arm64/WillYou.app/Contents/Resources/app.asar');
 assert.equal(sha(readFileSync(file)),manifest.asarSha256);
 const bytes=asar.extractFile(file,'out/main/index.js');
 assert.equal(sha(bytes),manifest.mainSha256);
 const source=bytes.toString('utf8'),pos=source.indexOf('  "wy_work_result_part",');
 assert(pos>0);
 const names=[...source.slice(source.lastIndexOf('[',pos),source.indexOf(']',pos)).matchAll(/"(wy_work_[a-z_]+)"/g)].map(m=>m[1]).sort();
 assert.equal(names.length,new Set(names).size);
 return {asarSha256:manifest.asarSha256,mainSha256:manifest.mainSha256,names};
}
const before=catalogue('/private/tmp/willyou-review-runtime-bundle.g46zw5o3'),after=catalogue(root);
assert.equal(before.names.length,29);
assert.deepEqual([...before.names,'wy_work_integrate_git'].sort(),after.names);
console.log(JSON.stringify({before,after},null,2));
