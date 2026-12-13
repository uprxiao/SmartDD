import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFileSync,realpathSync} from 'node:fs';
import {join,posix} from 'node:path';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const sourceOfA76='/private/tmp/willyou-ordered-base-build.4czt_dhr/source';
const loading=createRequire(join(sourceOfA76,'package.json'));

function renderer(asar,archive,entries){
 const index='out/renderer/index.html';
 assert(entries.has(index));
 const html=asar.extractFile(archive,index);
 const names=[...new Set([...html.toString('utf8').matchAll(/\b(?:src|href)=["']([^"']+\.(?:js|css))(?:\?[^"']*)?["']/g)]
   .map(match=>match[1]).filter(ref=>/^(?:\.\/)?assets\/[A-Za-z0-9._-]+\.(?:js|css)$/.test(ref))
   .map(ref=>posix.join('out/renderer',ref)))].sort();
 assert(names.some(name=>name.endsWith('.js'))&&names.length>=2,'renderer HTML must contain its actual built JS and CSS');
 assert(names.every(name=>entries.has(name)),'renderer entry refers to missing packed resources');
 return {indexSha256:hash(html),assets:Object.fromEntries(names.map(name=>[name,hash(asar.extractFile(archive,name))]))};
}
export function verifyCompiledPackage({archive,base,manifest,compareRendererTo}){
 const asar=loading('./node_modules/.pnpm/@electron+asar@3.4.1/node_modules/@electron/asar');
 const entries=new Set(asar.listPackage(archive).map(path=>path.substring(1)));
 assert.equal(hash(asar.getRawHeader(archive).headerString),manifest.signedAsarHeader);
 assert.equal(manifest.headerSha256,manifest.signedAsarHeader);
 assert.equal(manifest.compiledMainEntries,20);
 const verified=Object.entries(manifest.embeddedMainOutput);
 assert.equal(verified.length,20);
 for(const [path,digest] of verified){
   assert(/^out\/main\/(?:chunks\/)?[A-Za-z0-9_.-]+$/.test(path)&&entries.has(path));
   assert.equal(hash(asar.extractFile(archive,path)),digest,path);
 }
 assert.equal(manifest.embeddedMainOutput['out/main/index.js'],manifest.mainSha256);
 const auditPath=join(base,'audit-entries.json');
 assert.equal(realpathSync(auditPath),auditPath);
 const rawAudit=readFileSync(auditPath);
 assert.equal(hash(rawAudit),manifest.importAuditSha256);
 const audit=JSON.parse(rawAudit);
 assert(Array.isArray(audit)&&audit.length>0);
 const included=audit.filter(record=>record.asar===manifest.asarSha256&&record.main===manifest.mainSha256);
 assert.equal(included.length,1,'main import audit must include this exact ASAR once');
 const exact=included[0];
 assert.deepEqual(exact.unresolved,[]);
 assert.equal(exact.localReferences,manifest.verifiedLocalImports);
 assert(exact.localReferences>0&&exact.scripts===verified.filter(([path])=>path.endsWith('.js')).length);
 const actualRenderer=renderer(asar,archive,entries);
 let renderedEntries=0;
 if(compareRendererTo){
   const before=renderer(asar,compareRendererTo,new Set(asar.listPackage(compareRendererTo).map(path=>path.substring(1))));
   assert.notDeepEqual(actualRenderer,before,'A77 requires the newly rebuilt renderer in the packed archive');
   assert(Object.entries(actualRenderer.assets).some(([name,sha])=>name.endsWith('.js')&&before.assets[name]!==sha),
     'A77 must include new renderer JavaScript');
   const rebuilt=Object.entries(manifest.embeddedRendererOutput);
   renderedEntries=rebuilt.length;
   assert.equal(renderedEntries,manifest.compiledRendererEntries);
   assert(renderedEntries>0);
   for(const [path,digest] of rebuilt){
     assert(/^out\/renderer\/[A-Za-z0-9_.\/-]+$/.test(path)&&!path.split('/').some(part=>['.','..',''].includes(part))&&entries.has(path));
     assert.equal(hash(asar.extractFile(archive,path)),digest,path);
   }
   assert.equal(manifest.embeddedRendererOutput['out/renderer/index.html'],actualRenderer.indexSha256);
   assert(Object.entries(actualRenderer.assets).every(([name,digest])=>manifest.embeddedRendererOutput[name]===digest));
 }
 return {embeddedMainEntries:verified.length,auditedLocalImports:exact.localReferences,renderedEntries,renderer:actualRenderer};
}
