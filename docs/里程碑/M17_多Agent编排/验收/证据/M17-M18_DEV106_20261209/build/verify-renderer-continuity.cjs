const fs=require('node:fs'),p=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const R=fs.readFileSync('/private/tmp/willyou-bot-development-current-root','utf8').trim(),B=p.join(R,'DEV06-package-source'),asar=require(p.join(B,'node_modules/.pnpm/@electron+asar@3.4.1/node_modules/@electron/asar'));
const archive=n=>p.join(R,'DEV'+n+'-release/mac-arm64/WillYou.app/Contents/Resources/app.asar'),old=archive(104),current=archive(106),sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const mapping=new Map([
 ['core-CXBpxpoM.js','core-BcoQgULG.js'],
 ['highlights-Bw-Ptoce.js','highlights-0yo75X-V.js'],
 ['index-CK9EuJn_.js','index-Ba44H1TA.js'],
 ['shiki-33wnlHjQ.js','shiki-BIB0Cp_G.js'],
 ['stream-tokenizer-CHTFDkXI.js','stream-tokenizer-eIql5ISA.js'],
 ['themes-wovPWA0Y.js','themes-CXGgfSZ7.js'],
 ['turn-patch-view-CT2ZJcWS.js','turn-patch-view-rGMcrxOP.js'],
]);
function inventory(a){
 const files=asar.listPackage(a).filter(x=>x.startsWith('/out/renderer/'));return files.filter(f=>{const st=asar.statFile(a,f.slice(1),false);if(st.files)return false;assert(!st.link,'unexpected renderer symbolic link '+f);return true;}).sort();
}
const before=inventory(old),after=inventory(current),renamed=f=>{
 const at=f.lastIndexOf('/'),name=f.slice(at+1);return f.slice(0,at+1)+(mapping.get(name)??name);
};
assert.deepEqual(before.map(renamed).sort(),after);
const beforeBindings='const safeRelativePath = string$1().min(1).max(4096).refine((value) => {';
const afterBindings='const botProjectRelativePathSchema = string$1().min(1).max(4096).refine((value) => {';
const anchor='}, "路径必须为已登记资源内的规范相对路径");\nconst pathGrantRequest';
const withAlias='}, "路径必须为已登记资源内的规范相对路径");\nconst safeRelativePath = botProjectRelativePathSchema;\nconst pathGrantRequest';
let equalRaw=0,rewrites=0,aliasFiles=0,bytes=0,totalAliases=0;const changes=[];
function replaceExactlyOne(s,a,b){assert.equal(s.split(a).length,2,'expected single schema binding location');return s.replace(a,()=>b);}
for(const oldPath of before){
 const newPath=renamed(oldPath),a=asar.extractFile(old,oldPath.slice(1)),b=asar.extractFile(current,newPath.slice(1));bytes+=a.length;
 if(a.equals(b)){assert.equal(oldPath,newPath);equalRaw++;continue;}
 assert(/\.(js|html)$/.test(oldPath),oldPath);
 let s=a.toString('utf8');assert(Buffer.from(s,'utf8').equals(a),'non-UTF8 renderer text');
 const refs=[];
 for(const [oldName,newName] of mapping){const n=s.split(oldName).length-1;if(n){s=s.split(oldName).join(newName);refs.push({oldName,newName,count:n});rewrites+=n;}}
 let alias=false;
 if(oldPath==='/out/renderer/assets/index-CK9EuJn_.js'){
  s=replaceExactlyOne(s,beforeBindings,afterBindings);s=replaceExactlyOne(s,anchor,withAlias);
  alias=true;aliasFiles++;totalAliases+=2;
 }
 assert(Buffer.from(s,'utf8').equals(b),'unexplained compiled renderer bytes '+oldPath);
 changes.push({oldPath,newPath,oldSha256:sha(a),newSha256:sha(b),oldBytes:a.length,newBytes:b.length,hashedDependencyReferenceReplacements:refs,sharedSchemaOnlyAlias:alias,normalizedOldExactNew:true});
}
assert.equal(aliasFiles,1);assert.equal(changes.length,8);assert.equal(changes.filter(x=>x.oldPath!==x.newPath).length,7);
const report={sourceOnlySharedSchemaExportAlias:true,allRendererFilesCompared:before.length,beforeBytes:bytes,unchangedRendererBytesFiles:equalRaw,exactNormalizedFiles:changes.length,hashedFilenameChanges:7,hashedPathReferenceReplacements:rewrites,sharedSchemaAliasReplacementParts:totalAliases,noUnexpectedRendererDifferences:true,rawRendererIndexChanges:true,changes,oldAsarSha256:sha(fs.readFileSync(old)),newAsarSha256:sha(fs.readFileSync(current)),limitations:'Byte equality after only the explicitly verified identical schema object alias and build-generated hashed dependency names; no UI interaction or E inferred.'};
fs.writeFileSync(p.join(R,'DEV106-build/renderer-continuity.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({...report,changes:changes.map(x=>({oldPath:x.oldPath,newPath:x.newPath,refs:x.hashedDependencyReferenceReplacements.length,alias:x.sharedSchemaOnlyAlias}))},null,2));
