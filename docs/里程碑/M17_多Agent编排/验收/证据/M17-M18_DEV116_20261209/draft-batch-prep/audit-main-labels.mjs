import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {sha} from './contract.mjs';
const ts=createRequire(import.meta.url)('/Users/liubu/hx/4.uprxiao/SmartDD/node_modules/typescript');
const root=path.dirname(fileURLToPath(import.meta.url)),harness='/private/tmp/willyou-bot-development.g3HVpS/DEV116-source/scripts/lib/electron-harness.mjs';
const h=fs.readFileSync(harness,'utf8');assert(h.includes('label === undefined || /^[a-z0-9-]{1,64}$/.test(label)'));
const labels=[];
function inspect(filename,scope){
 const text=fs.readFileSync(path.join(root,filename),'utf8'),sf=ts.createSourceFile(filename,text,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
 function visit(n){
  if(ts.isCallExpression(n)&&ts.isPropertyAccessExpression(n.expression)&&n.expression.name.text==='mainEvaluate'){
   const arg=n.arguments[1];assert(arg&&ts.isObjectLiteralExpression(arg),'unreviewed dynamic mainEvaluate options');
   const fields=arg.properties.filter(p=>ts.isPropertyAssignment(p)&&p.name.getText(sf)==='label');
   assert(fields.length===1&&ts.isStringLiteral(fields[0].initializer),'unreviewed dynamic mainEvaluate label');
   const label=fields[0].initializer.text;labels.push({scope,file:filename,line:sf.getLineAndCharacterOfPosition(n.getStart(sf)).line+1,label,valid:/^[a-z0-9-]{1,64}$/.test(label)});
  }
  ts.forEachChild(n,visit);
 }
 visit(sf);
}
inspect('archive/driver-first-local-label-red.mjs','actual old driver startup red');
for(const p of ['driver.mjs','geometry.mjs','reload-stability.mjs','keyboard-select.mjs'])inspect(p,'current');
const old=labels.filter(v=>v.scope.includes('old')),now=labels.filter(v=>v.scope==='current');
assert(old.filter(v=>!v.valid).length===1&&old.find(v=>!v.valid).label==='actual-original-safeStorage-nonsecret-roundtrip');
assert(now.length===old.length&&now.every(v=>v.valid));
fs.writeFileSync(path.join(root,'archive/main-labels-replay.json'),JSON.stringify({schema:1,actualHarnessSha256:sha(h),oldPredicateRed:true,currentAllPass:true,labels,scope:'static actual harness name predicate only; no App/storage or network'},null,2)+'\n',{mode:0o600});
console.log(old.length+' old labels; one actual invalid; '+now.length+' current all valid');
