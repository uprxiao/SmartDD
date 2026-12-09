/** Compile renderer/main expressions without opening an App or executing one. */
import fs from 'node:fs';import ts from '/private/tmp/willyou-bot-development.g3HVpS/DEV116-source/node_modules/typescript/lib/typescript.js';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';import path from 'node:path';import {locate,expression} from './geometry.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),f=path.join(root,'app-qualification-driver.mjs'),s=ts.createSourceFile(f,fs.readFileSync(f,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
const cases=[];function compile(label,text){new Function('return ('+text+')');cases.push(label);}
function walk(n){
 if(ts.isVariableDeclaration(n)&&ts.isIdentifier(n.name)&&n.name.text==='identityCode'){assert(ts.isStringLiteral(n.initializer));compile('exact main identityCode',n.initializer.text);}
 if(ts.isVariableDeclaration(n)&&ts.isIdentifier(n.name)&&n.name.text==='code'&&n.initializer&&ts.isTemplateExpression(n.initializer)){
  const known={'pid':'123','JSON.stringify(data)':'"/private/tmp/offline-synthetic-userData"','JSON.stringify(exe)':'"/private/tmp/offline-synthetic-App"','JSON.stringify(home)':'"/private/tmp/offline-synthetic-home"'};
  let text=n.initializer.head.text;for(const sp of n.initializer.templateSpans){const k=sp.expression.getText(s);assert(Object.hasOwn(known,k),k);text+=known[k]+sp.literal.text;}compile('exact owned normal quit expression',text);
 }
 if(ts.isCallExpression(n)&&ts.isIdentifier(n.expression)&&n.expression.text==='obs'&&[ts.isArrowFunction,ts.isFunctionExpression].some(pred=>n.arguments[0]&&pred(n.arguments[0])))compile('renderer observer line '+(s.getLineAndCharacterOfPosition(n.getStart(s)).line+1),n.arguments[0].getText(s));
 ts.forEachChild(n,walk);
}
walk(s);
compile('exact locate serialization',expression(locate,{selector:'button[role=tab]',text:'合成标签'},{x:1,y:2}));
assert(cases.includes('exact main identityCode')&&cases.includes('exact owned normal quit expression'));
console.log(JSON.stringify({schema:1,compiled:cases.length,cases,executed:false,actualApp:false,failures:0},null,2));
