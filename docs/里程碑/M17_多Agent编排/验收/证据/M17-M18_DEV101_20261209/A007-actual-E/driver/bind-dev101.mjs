import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,readdirSync,realpathSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import * as T from './target.mjs';
assert.equal(process.argv.length,3);assert.equal(process.argv[2],'--bind');
const read=p=>JSON.parse(readFileSync(p)),H=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
assert.equal(realpathSync(T.ROOT),T.ROOT);assert(!existsSync(T.BINDING)&&!existsSync(join(T.E,'actual-result.json')));
for(const p of [T.HOME,T.DATA,T.TMP]){assert.equal(realpathSync(p),p);assert.deepEqual(readdirSync(p),[]);}
assert.equal(H(T.FM),T.sourceSHA);const f=read(T.FM),files=[...f.overlay,...f.approvedAssets];assert.equal(files.length,T.sourcePaths);for(const x of files)assert.equal(H(join(T.F,x.path)),x.sha256,x.path);
const buildPath=join(T.R,'DEV101-build/packaged-hashes.json'),b=read(buildPath);assert.equal(b.sourceManifestSha256,T.sourceSHA);assert.equal(b.sourcePathsChecked,T.sourcePaths);assert(b.allSourceAfterBuildAndStagedMatch&&b.compiledMainSameAsPackageSource&&b.nativeSmokePassed===6);for(const [path,key] of [[T.ASAR,'asarSha256'],[T.EXE,'executableSha256'],[T.HELPER,'nativeProcessIdentitySHA']]){assert.equal(realpathSync(path),path);assert.equal(H(path),b[key]);}
assert(/^[a-f0-9]{64}$/.test(b.compiledMainSHA));const out={schema:1,root:T.ROOT,sourceManifestSHA:T.sourceSHA,sourcePaths:T.sourcePaths,buildReceiptSHA:H(buildPath),pack:T.PACK,exe:T.EXE,asar:T.ASAR,helper:T.HELPER,SHAS:{manifest:T.sourceSHA,asar:b.asarSha256,exe:b.executableSha256,main:b.compiledMainSHA,helper:b.nativeProcessIdentitySHA},sixNativeSmoke:true,verifiedAllCurrentSourceAndPackageHashes:true,appLaunched:false,modelCalled:false,listenerStarted:false};
writeFileSync(T.BINDING,JSON.stringify(out,null,2)+'\n',{flag:'wx',mode:0o600});console.log(JSON.stringify({bindingSHA:H(T.BINDING),...out},null,2));
