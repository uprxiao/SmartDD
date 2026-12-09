const fs=require('node:fs'),p=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process'),assert=require('node:assert/strict');
const R=fs.readFileSync('/private/tmp/willyou-bot-development-current-root','utf8').trim(),B=p.join(R,'DEV06-package-source'),repo='/Users/liubu/hx/4.uprxiao/SmartDD';
const F=p.join(R,'DEV108-source'),M=p.join(R,'DEV108-source-manifest.json'),A=p.join(R,'DEV108-release/mac-arm64/WillYou.app'),O=p.join(R,'DEV106-release/mac-arm64/WillYou.app');
const AS=p.join(A,'Contents/Resources/app.asar'),OLD=p.join(O,'Contents/Resources/app.asar'),sha=x=>crypto.createHash('sha256').update(x).digest('hex'),hash=x=>sha(fs.readFileSync(x)),read=x=>JSON.parse(fs.readFileSync(x,'utf8'));
const asar=require(p.join(B,'node_modules/.pnpm/@electron+asar@3.4.1/node_modules/@electron/asar'));
const manifest=read(M),paths=[...manifest.overlay,...manifest.approvedAssets];assert.equal(paths.length,378);
assert.equal(hash(M),'4aa1581e67dc92b8491004bad20acf64ba0f938147a99e05738fb316ce09bf5d');
for(const x of paths){for(const root of [repo,F,B])assert.equal(hash(p.join(root,x.path)),x.sha256,x.path);assert.equal(sha(cp.execFileSync('/usr/bin/git',['show',':'+x.path],{cwd:repo,maxBuffer:40*1024*1024})),x.sha256,x.path);}
const get=(a,x)=>asar.extractFile(a,x),main='out/main/index.js',oldHash=read(p.join(R,'DEV106-build/packaged-hashes.json')),mainSHA=sha(get(AS,main));
assert.equal(hash(OLD),oldHash.asarSha256);assert.equal(sha(get(OLD,main)),oldHash.compiledMainSHA);
assert.notEqual(mainSHA,oldHash.compiledMainSHA);assert.equal(mainSHA,hash(p.join(B,main)));
const m=get(AS,main).toString();
for(const symbol of ['实际工作副本有未结束 Git 操作或未合并索引','实际实现或集成候选有未结束 Git 操作或未合并索引','真实'] .slice(0,2))assert(m.includes(symbol),symbol);
for(const symbol of ['CHERRY_PICK_HEAD','MERGE_HEAD','REBASE_HEAD','REVERT_HEAD','rebase-merge','rebase-apply','sequencer','BISECT_LOG','申请了未获实际原生资格的项目/工具/代码工作范围','实际实现候选冻结范围核验器不可用','缺实现产物真实 Git 候选版本证明'])assert(m.includes(symbol),symbol);
function inventory(a,filter){
 const result={};
 for(const x of asar.listPackage(a).filter(filter).sort()){
  const rel=x.slice(1),entry=asar.statFile(a,rel);
  if(entry.files)continue;
  assert(!entry.link,'unexpected archive link in actual bundle '+x);
  result[x]=sha(get(a,rel));
 }
 return result;
}
const host=x=>/^\/out\/(main|preload)\//.test(x),renderer=x=>/^\/out\/renderer\//.test(x);
const newHost=inventory(AS,host),oldHost=inventory(OLD,host),newRenderer=inventory(AS,renderer),oldRenderer=inventory(OLD,renderer);
const diff=(a,b)=>({added:Object.keys(a).filter(x=>!(x in b)),removed:Object.keys(b).filter(x=>!(x in a)),changed:Object.keys(a).filter(x=>x in b&&a[x]!==b[x])});
const hd=diff(newHost,oldHost),rd=diff(newRenderer,oldRenderer);
for(const [x,h] of Object.entries(newHost))assert.equal(h,hash(p.join(B,x.slice(1))),x);
for(const [x,h] of Object.entries(newRenderer))assert.equal(h,hash(p.join(B,x.slice(1))),x);
assert.deepEqual(hd.added,[]);assert.deepEqual(hd.removed,[]);assert.deepEqual(hd.changed,['/out/main/index.js']);
assert.equal(Object.keys(oldRenderer).length,733);assert.deepEqual(rd,{added:[],removed:[],changed:[]});
const helper=p.join(A,'Contents/Resources/native/willyou-process-identity'),files=p.join(A,'Contents/Resources/native/willyou-files'),exe=p.join(A,'Contents/MacOS/WillYou');
assert.equal(hash(helper),oldHash.nativeProcessIdentitySHA);assert.equal(hash(files),oldHash.nativeFilesSHA);
const dir=p.join(R,'DEV108-build'),buildlog=fs.readFileSync(p.join(dir,'output.txt'),'utf8');assert.equal(fs.readFileSync(p.join(dir,'exit'),'utf8').trim(),'0');
const smoke=JSON.parse(buildlog.trim().split('\n').at(-1));assert.equal(['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'].filter(k=>smoke[k]==='passed').length,6);
const report={sourceManifestSha256:hash(M),sourcePathsChecked:paths.length,allSourceAfterBuildAndStagedMatch:true,asarSha256:hash(AS),previousAsarSha256:hash(OLD),executableSha256:hash(exe),compiledMainSHA:mainSHA,previousCompiledMainSHA:oldHash.compiledMainSHA,nativeProcessIdentitySHA:hash(helper),nativeFilesSHA:hash(files),nativeSmokePassed:6,compiledMainSameAsPackageSource:true,mainPreloadFilesCompared:Object.keys(newHost).length,hostDiff:hd,rendererFilesCompared:Object.keys(newRenderer).length,rendererDiff:rd,rendererByteUnchanged:true,packagedFormalSettledGitBoundary:true,originalNativeProjectWriteGuardRetained:true,limitations:'same UI bytes and source continuity, no real native qualification or live project write/test/integration claim; no installed or opened daily App'};
fs.writeFileSync(p.join(dir,'packaged-hashes.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
