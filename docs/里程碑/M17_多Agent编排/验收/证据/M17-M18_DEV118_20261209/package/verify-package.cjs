const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const [R,T]=process.argv.slice(2),P=path.join(T,'package'),B=fs.readFileSync(path.join(P,'build-source.txt'),'utf8').trim(),U=path.join(T,'unit3'),root='/Users/liubu/hx/4.uprxiao/SmartDD';
const current=path.join(P,'release/mac-arm64/WillYou.app'),previous=path.join(R,'DEV116-release/mac-arm64/WillYou.app'),relative='Contents/Resources/app.asar';
const a=path.join(current,relative),o=path.join(previous,relative),sha=data=>crypto.createHash('sha256').update(data).digest('hex'),hash=file=>sha(fs.readFileSync(file)),read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const pins=read(path.join(U,'pinned-source-files.json'));
assert.equal(pins.length,392);
for(const entry of pins){for(const repo of [root,B,path.join(U,'repo')])assert.equal(hash(path.join(repo,entry.path)),entry.sha256,entry.path);}
assert.equal(hash(o),'c90986ace4eead1f6f32f9c3d6228cc5cb4399966e20d077b603eb11d64c7186');assert.notEqual(hash(a),hash(o));
const asar=require(path.join(B,'node_modules/.pnpm/@electron+asar@3.4.1/node_modules/@electron/asar'));
const main='out/main/index.js',prevMain=sha(asar.extractFile(o,main)),currentMain=sha(asar.extractFile(a,main));
assert.equal(prevMain,'f3afc534c55dd40fc80b5f92cbc8448b2a7856ad0581b4cd879cb36ec5856cc1');assert.notEqual(currentMain,prevMain);
const currentBytes=asar.extractFile(a,main).toString('utf8');
for(const marker of ['原尝试缺唯一已接受项目文本写入授权','原候选缺唯一 M14 来源提交','宿主文本候选不是普通原生 Git 成果','宿主成果候选不是任务执行文件根','原宿主成果候选不可作为普通原生子任务提交'])assert(currentBytes.includes(marker),'compiled marker '+marker);
function inventory(archive,re){return Object.fromEntries(asar.listPackage(archive).filter(v=>re.test(v)).sort().flatMap(v=>{const p=v.slice(1),e=asar.statFile(archive,p);return e.files?[]:[[v,sha(asar.extractFile(archive,p))]];}));}
function changed(oldFiles,newFiles){return {added:Object.keys(newFiles).filter(k=>!(k in oldFiles)),removed:Object.keys(oldFiles).filter(k=>!(k in newFiles)),changed:Object.keys(oldFiles).filter(k=>k in newFiles&&oldFiles[k]!==newFiles[k])};}
const host=changed(inventory(o,/^\/out\/(main|preload)\//),inventory(a,/^\/out\/(main|preload)\//)),renderer=changed(inventory(o,/^\/out\/renderer\//),inventory(a,/^\/out\/renderer\//));
assert.deepEqual(renderer,{added:[],removed:[],changed:[]});
const natives={};for(const f of ['native/willyou-process-identity','native/willyou-files','native/smartdd-voice','native/willyou-app','native/willyou-foxmail','agent-browser/arm64/agent-browser']){const rel=path.join('Contents/Resources',f);natives[f]={sha256:hash(path.join(current,rel)),previousSha256:hash(path.join(previous,rel))};}
const smoke=JSON.parse(fs.readFileSync(path.join(P,'build-private.log'),'utf8').trim().split('\n').at(-1));assert.equal(fs.readFileSync(path.join(P,'build.exit'),'utf8').trim(),'0');for(const k of ['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'])assert.equal(smoke[k],'passed');
const out={scope:'offline isolated macOS arm64 candidate; packaged native smoke only (Electron run-as-node), no packaged UI, no provider',sourcePinsChecked:392,allCurrentWorkspaceFrozenAndPrivateBuildSourcesMatch:true,allPinsSha256:hash(path.join(U,'pinned-source-files.json')),previousAsarSha256:hash(o),asarSha256:hash(a),compiledMainSHA:currentMain,previousCompiledMainSHA:prevMain,hostArchiveDiff:host,rendererArchiveDiff:renderer,compiledMarkersVerified:5,smoke,buildLogSha256:hash(path.join(P,'build-private.log')),native:natives,bundleSizeBytes:fs.statSync(a).size,executableSha256:hash(path.join(current,'Contents/MacOS/WillYou')),installed:false,modelRequests:0};
fs.writeFileSync(path.join(P,'packaged-hashes.json'),JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify({asar:out.asarSha256,main:currentMain,host,renderer,smoke},null,2));
