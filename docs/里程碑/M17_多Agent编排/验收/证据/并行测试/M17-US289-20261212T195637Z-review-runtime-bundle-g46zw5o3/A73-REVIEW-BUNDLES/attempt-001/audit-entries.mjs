import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {join,posix} from 'node:path';
import assert from 'node:assert/strict';
const [a66,a67]=process.argv.slice(2);
const req=createRequire(join(a67,'source/package.json'));
const asar=req('./node_modules/.pnpm/@electron+asar@3.4.1/node_modules/@electron/asar');
const ts=req('typescript');
const hash=data=>createHash('sha256').update(data).digest('hex');
const results=[];
for (const path of [a66,a67]) {
 const file=join(path,'package/mac-arm64/WillYou.app/Contents/Resources/app.asar');
 const reported=JSON.parse(readFileSync(join(path,'rebuilt-asar.json')));
 assert.equal(hash(readFileSync(file)),reported.asarSha256);
 assert.equal(hash(asar.getRawHeader(file).headerString),reported.headerSha256);
 const all=asar.listPackage(file).map(f=>f.substring(1));
 const scripts=all.filter(k=>k.startsWith('out/main/')&&k.endsWith('.js'));
 const dependencies=[],unresolved=[];
 for (const s of scripts) {
   const data=asar.extractFile(file,s);
   const ast=ts.createSourceFile(s,data.toString(),ts.ScriptTarget.Latest,false,ts.ScriptKind.JS);
   const refs=new Set();
   function inspect(n){
     const spec=(ts.isCallExpression(n)&&(n.expression.kind===ts.SyntaxKind.ImportKeyword||ts.isIdentifier(n.expression)&&n.expression.text==='require'))?n.arguments[0]:(ts.isImportDeclaration(n)||ts.isExportDeclaration(n))?n.moduleSpecifier:null;
     if(spec&&ts.isStringLiteralLike(spec)&&/^\.\.?\//.test(spec.text))refs.add(spec.text);
     ts.forEachChild(n,inspect);
   }
   inspect(ast);
   for(const r of refs){
     const target=posix.join(posix.dirname(s),r);
     dependencies.push({source:s,target});
     if(!all.includes(target))unresolved.push({source:s,target});
   }
 }
 for(const [p,h] of Object.entries(reported.embeddedMainOutput||{}))assert.equal(hash(asar.extractFile(file,p)),h);
 results.push({asar:reported.asarSha256,main:hash(asar.extractFile(file,'out/main/index.js')),scripts:scripts.length,localReferences:dependencies.length,unresolved});
}
assert.equal(results[0].main,results[1].main);assert.notEqual(results[0].asar,results[1].asar);assert.equal(results[1].localReferences,42);
assert(results[0].unresolved.length===0&&results[1].unresolved.length===0);
console.log(JSON.stringify(results,null,2));
