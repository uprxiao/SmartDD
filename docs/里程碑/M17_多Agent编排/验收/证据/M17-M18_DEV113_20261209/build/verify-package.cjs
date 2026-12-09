const fs=require('node:fs'),p=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process'),assert=require('node:assert/strict');
const R=fs.readFileSync('/private/tmp/willyou-bot-development-current-root','utf8').trim(),B=p.join(R,'DEV06-package-source'),repo='/Users/liubu/hx/4.uprxiao/SmartDD';
const F=p.join(R,'DEV113-source'),M=p.join(R,'DEV113-source-manifest.json'),A=p.join(R,'DEV113-release/mac-arm64/WillYou.app'),O=p.join(R,'DEV112-release/mac-arm64/WillYou.app');
const AS=p.join(A,'Contents/Resources/app.asar'),OLD=p.join(O,'Contents/Resources/app.asar'),sha=x=>crypto.createHash('sha256').update(x).digest('hex'),hash=x=>sha(fs.readFileSync(x)),read=x=>JSON.parse(fs.readFileSync(x,'utf8'));
const asar=require(p.join(B,'node_modules/.pnpm/@electron+asar@3.4.1/node_modules/@electron/asar'));
const manifest=read(M),overlayFile=p.join(R,'DEV113-package-overlay.json'),overlay=read(overlayFile),paths=[...manifest.overlay,...manifest.approvedAssets],staged=process.argv.includes('--staged');
assert.equal(paths.length,387);assert.equal(hash(overlayFile),'d7effbdbf7ee3f36127083e0d8fe3b543f070c90fff10ee644b365e1fb32547d');assert.equal(hash(M),overlay.sourceManifestSha256);
assert.deepEqual(overlay.changed,manifest.changedOwnedPaths);
for(const x of paths){
 for(const root of [repo,F,B])assert.equal(hash(p.join(root,x.path)),x.sha256,x.path);
 if(staged||!manifest.changedOwnedPaths.includes(x.path))assert.equal(sha(cp.execFileSync('/usr/bin/git',['show',':'+x.path],{cwd:repo,maxBuffer:40*1024*1024})),x.sha256,x.path);
}
const prototype=manifest.prototypeSeparate;
for(const root of [repo,F])assert.equal(hash(p.join(root,prototype.path)),prototype.sha256,prototype.path);
if(staged)assert.equal(sha(cp.execFileSync('/usr/bin/git',['show',':'+prototype.path],{cwd:repo,maxBuffer:40*1024*1024})),prototype.sha256,prototype.path);
const get=(a,x)=>asar.extractFile(a,x),main='out/main/index.js',oldHash=read(p.join(R,'DEV112-build/packaged-hashes.json')),mainSHA=sha(get(AS,main));
assert.equal(hash(OLD),oldHash.asarSha256);assert.equal(sha(get(OLD,main)),oldHash.compiledMainSHA);
assert.notEqual(mainSHA,oldHash.compiledMainSHA);assert.equal(mainSHA,hash(p.join(B,main)));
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
assert.deepEqual(hd,{added:[],removed:[],changed:["/out/main/index.js"]});
assert.equal(Object.keys(oldRenderer).length,733);assert.deepEqual(rd,{added:[],removed:[],changed:[]});
const rendererIndex=get(AS,'out/renderer/index.html').toString();
const mainBundle=rendererIndex.match(/\.\/assets\/(index-[^"']+\.js)/)?.[1];
assert(mainBundle,'actual packaged renderer entry not located');
const source=get(AS,'out/renderer/assets/'+mainBundle).toString();
for(const str of ['搜索模型目录','bot-target','目标推理档位','选择档位'])assert(source.includes(str),str);
const compiled=get(AS,main).toString();for(const str of ['host/codex-subscription-binding','features.apps=false','host/managed-codex-mcp-catalog','managedMcpHardRevision','Codex 原专用目录发生未确认','managedContextCompacting','nativeCompactionId','managed_context.native_discontinuity_incomplete','codex-compact:'])assert(compiled.includes(str),str);
const helper=p.join(A,'Contents/Resources/native/willyou-process-identity'),files=p.join(A,'Contents/Resources/native/willyou-files'),exe=p.join(A,'Contents/MacOS/WillYou');
assert.equal(hash(helper),oldHash.nativeProcessIdentitySHA);assert.equal(hash(files),oldHash.nativeFilesSHA);
const dir=p.join(R,'DEV113-build'),buildlog=fs.readFileSync(p.join(dir,'output.txt'),'utf8');assert.equal(fs.readFileSync(p.join(dir,'exit'),'utf8').trim(),'0');
const smoke=JSON.parse(buildlog.trim().split('\n').at(-1));assert.equal(['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'].filter(k=>smoke[k]==='passed').length,6);
const report={sourceManifestSha256:hash(M),sourcePathsChecked:paths.length,allSourceAfterBuildMatch:true,allSourceAndPrototypeStagedMatch:staged,previousUnchangedStageChecked:paths.length-manifest.changedOwnedPaths.length,prototypeSha256:prototype.sha256,asarSha256:hash(AS),previousAsarSha256:hash(OLD),executableSha256:hash(exe),compiledMainSHA:mainSHA,previousCompiledMainSHA:oldHash.compiledMainSHA,nativeProcessIdentitySHA:hash(helper),nativeFilesSHA:hash(files),nativeSmokePassed:6,compiledMainSameAsPackageSource:true,mainPreloadFilesCompared:Object.keys(newHost).length,hostDiff:hd,rendererFilesCompared:Object.keys(newRenderer).length,rendererDiff:rd,actualRendererEntry:mainBundle,rendererExistingTargetFieldsPresent:true,rendererByteUnchanged:true,boundSubscriptionHostMarkersPresent:true,managedCompactionHostMarkersPresent:true,compiledHostByteUnchanged:false,limitations:'main-only managed native compaction observation and verified-authority hold; no real Codex qualification, no relaxation of App isolation, no daily installation, no new packaged App E/S'};
fs.writeFileSync(p.join(dir,staged?'packaged-hashes-staged.json':'packaged-hashes.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
