import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {createReadStream,readFileSync,readdirSync,renameSync,rmSync} from 'node:fs';
import {join,posix} from 'node:path';
import {Readable} from 'node:stream';
import {finished} from 'node:stream/promises';

const [root,parent]=process.argv.slice(2);
assert.match(root,/^\/private\/tmp\/willyou-review-runtime-bundle\.[A-Za-z0-9_]+$/);
assert.equal(parent,'/private/tmp/willyou-review-dispatch-package.pjq2vjfz');
const bundle=directory=>join(directory,'package/mac-arm64/WillYou.app/Contents/Resources/app.asar');
assert.equal(root,'/private/tmp/willyou-review-runtime-bundle.g46zw5o3');
const original=bundle(parent),destination=bundle(root),source=join(root,'source');
const require=createRequire(join(source,'package.json'));
const asar=require('./node_modules/.pnpm/@electron+asar@3.4.1/node_modules/@electron/asar');
const ts=require('typescript');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const originalManifest=JSON.parse(readFileSync(join(parent,'package-verification.json')));
assert.equal(sha(readFileSync(original)),originalManifest.asarSha256);
assert.equal(sha(readFileSync(destination)),originalManifest.asarSha256);
const header=asar.getRawHeader(original);
const previous=asar.listPackage(original).map(path=>path.slice(1));
const retained=previous.filter(path=>path!=='out/applications'&&!path.startsWith('out/applications/'));
const entries=retained.map(path=>{
  const current=asar.statFile(original,path,false),unpacked=!!current.unpacked;
  if(current.files)return {path,type:'directory',unpacked};
  assert(!current.link,path);
  const start=header.headerSize+8+Number(current.offset),size=current.size;
  return {path,type:'file',stat:{size,mode:current.executable?0o755:0o644},unpacked,
    streamGenerator:unpacked?()=>createReadStream(join(original+'.unpacked',path)):
      size===0?()=>Readable.from([]):()=>createReadStream(original,{start,end:start+size-1})};
});
const output=new Map();
function addFolder(path){
  entries.push({path,type:'directory',unpacked:false});
  for(const node of readdirSync(join(source,path),{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
    const name=posix.join(path,node.name),filename=join(source,name);
    assert(!node.isSymbolicLink(),filename);
    if(node.isDirectory()){addFolder(name);continue;}
    assert(node.isFile()); const bytes=readFileSync(filename);
    output.set(name,bytes);
    entries.push({path:name,type:'file',stat:{size:bytes.length,mode:0o644},unpacked:false,streamGenerator:()=>createReadStream(filename)});
  }
}
addFolder('out/applications');
const valid=new Set(entries.filter(e=>e.type==='file').map(e=>e.path));
let localImports=0;
for(const [path,bytes] of output){
 if(!path.endsWith('.js'))continue;
 const syntax=ts.createSourceFile(path,bytes.toString('utf8'),ts.ScriptTarget.Latest,false,ts.ScriptKind.JS);
 const references=new Set();
 function visit(node){
   const call=ts.isCallExpression(node)&&(node.expression.kind===ts.SyntaxKind.ImportKeyword||
     ts.isIdentifier(node.expression)&&node.expression.text==='require');
   const specifier=call?node.arguments[0]:ts.isImportDeclaration(node)||ts.isExportDeclaration(node)?node.moduleSpecifier:undefined;
   if(specifier&&ts.isStringLiteralLike(specifier)&&/^(?:\.\/|\.\.\/)/.test(specifier.text))references.add(specifier.text);
   ts.forEachChild(node,visit);
 }
 visit(syntax);
 for(const specifier of references){
   const dependency=posix.normalize(posix.join(posix.dirname(path),specifier));
   assert(valid.has(dependency), `${path} is missing its compiled dependency ${dependency}`);
   localImports++;
 }
}
assert.equal(output.size,1);
const changed='out/applications/mcp-bridge.cjs';
const bridge=output.get(changed);
assert(bridge && bridge.toString().includes('Math.min(15e3, remaining)'));
assert.notEqual(sha(asar.extractFile(original,changed)),sha(bridge));
assert.equal(sha(bridge),sha(readFileSync(join(root,'package/mac-arm64/WillYou.app/Contents/Resources/capability-bundles/runtimes/d4bf3723f6f3089555416c7d4916e5eaafd5f6193ef81f3986f8f26e9551b679/mcp-bridge.cjs'))));
const temporary=join(root,'fresh-archive/app.asar');
await finished(await asar.createPackageFromStreams(temporary,entries));
assert.deepEqual(asar.listPackage(temporary).map(path=>path.slice(1)).sort(),entries.map(e=>e.path).sort());
for(const entry of entries){
 const {path}=entry,observed=asar.statFile(temporary,path,false);
 if(entry.type==='directory'){assert(observed.files);continue;}
 const expected=output.get(path)??asar.extractFile(original,path);
 assert.equal(sha(asar.extractFile(temporary,path)),sha(expected),path);
 assert.equal(!!observed.unpacked,entry.unpacked,path);
 if(entry.unpacked)assert.equal(sha(readFileSync(join(destination+'.unpacked',path))),sha(expected),path);
}
renameSync(temporary,destination); asar.uncache(destination);
const finalHeader=asar.getRawHeader(destination);
const main=asar.extractFile(destination,'out/main/index.js');assert.equal(sha(main),originalManifest.mainSha256); assert.match(main.toString(),/wy_work_integrate_git/); assert.match(main.toString(),/selfTestEvidence/); assert.match(main.toString(),/observeIntegration/);for(const needle of ['host-review-registered','独立代码复核任务的 access','hostOnlyCheckout','supplementCandidate','failureStage','原作者执行器尚未核实退出','订阅账号身份、路由核对超时'])assert(main.toString().includes(needle),needle);assert.match(main.toString(),/受管 Git 工作副本的私有根目录或权限已变化/);
for(const [path,bytes] of output)assert.equal(sha(asar.extractFile(destination,path)),sha(bytes),path);
rmSync(temporary+'.unpacked',{recursive:true});
console.log(JSON.stringify({asarSha256:sha(readFileSync(destination)),mainSha256:sha(main),headerSha256:sha(finalHeader.headerString),
  parentHeaderSha256:sha(header.headerString),verifiedUnchangedArchiveEntries:retained.length,embeddedRuntimeSha256:sha(bridge),compiledMainEntries:originalManifest.compiledMainEntries,
  embeddedMainOutput:originalManifest.embeddedMainOutput,copyMode:'A72 verified unchanged ASAR entries except newly built mcp-bridge.cjs'}));
