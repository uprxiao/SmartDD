import fs from 'node:fs';
import ts from '/Users/liubu/hx/4.uprxiao/SmartDD-bugfix/node_modules/typescript/lib/typescript.js';
import assert from 'node:assert/strict';
const path=process.argv[2],source=ts.createSourceFile(path,fs.readFileSync(path,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
let checked=0;
function visit(n){
  if(ts.isCallExpression(n)&&ts.isIdentifier(n.expression)&&['q','main'].includes(n.expression.text)){
    assert(n.arguments.length);
    const fn=n.arguments[0];assert(ts.isArrowFunction(fn)||ts.isFunctionExpression(fn),'function argument '+fn.getText(source));
    new Function('return ('+fn.getText(source)+')')();
    checked++;
  }
  ts.forEachChild(n,visit);
}
visit(source);assert(checked>0);console.log(JSON.stringify({dynamicFunctionExpressions:checked,failures:0,executed:false}));
