import fs from 'node:fs';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {join} from 'node:path';import {root,source} from './contract.mjs';
const ts=createRequire(import.meta.url)('/Users/liubu/hx/4.uprxiao/SmartDD/node_modules/typescript');
const text=fs.readFileSync(join(root,'driver.mjs'),'utf8'),tree=ts.createSourceFile('driver.mjs',text,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
const checked=[],labels=[];const placeholders={data:'/private/tmp/synthetic-own/userData',exe:'/private/tmp/synthetic-own/WillYou.app/Contents/MacOS/WillYou',target:{targetId:'synthetic-target'}};
function staticString(n){
 if(ts.isStringLiteral(n)||ts.isNoSubstitutionTemplateLiteral(n))return n.text;
 if(ts.isBinaryExpression(n)&&n.operatorToken.kind===ts.SyntaxKind.PlusToken)return staticString(n.left)+staticString(n.right);
 if(ts.isCallExpression(n)&&n.expression.getText(tree)==='JSON.stringify'&&n.arguments.length===1){
  const k=n.arguments[0].getText(tree);assert(['target.targetId','data','exe'].includes(k));
  return JSON.stringify(k==='target.targetId'?placeholders.target.targetId:placeholders[k]);
 }
 throw Error('unreviewed dynamic CDP expression source');
}
function visit(n){
 if(ts.isVariableDeclaration(n)&&['baseIdentity','script','quit'].includes(n.name.getText(tree))){const name=n.name.getText(tree),v=staticString(n.initializer);new Function('return '+v);checked.push(name);}
 if(ts.isCallExpression(n)&&ts.isPropertyAccessExpression(n.expression)&&n.expression.name.text==='mainEvaluate'){const o=n.arguments[1];assert(o&&ts.isObjectLiteralExpression(o));const p=o.properties.find(x=>ts.isPropertyAssignment(x)&&x.name.getText(tree)==='label');assert(p&&ts.isStringLiteral(p.initializer)&&/^[a-z0-9-]{1,64}$/.test(p.initializer.text));labels.push(p.initializer.text);}
 ts.forEachChild(n,visit);
}
visit(tree);assert.deepEqual(checked,['baseIdentity','script','quit']);assert.deepEqual(labels,['owned-current-base-window-read','fresh-own-app-identity','private-normal-quit']);console.log(JSON.stringify({checked,labels,staticSyntaxOnly:true,executed:false},null,2));
