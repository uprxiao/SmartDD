import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {pack} from './continuation-preflight.mjs';
import {DATA} from '/private/tmp/willyou-dev40b-shelf-prep-WDEmc9/old-profile-audit.mjs';
const d=dirname(fileURLToPath(import.meta.url)),source=readFileSync(join(d,'driver.mjs'),'utf8'),ts=createRequire(join(pack,'package.json'))('typescript'),tree=ts.createSourceFile('driver.mjs',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
const functions={},literalVariables={},calls=[],schemaQueries=[];
function inspect(n){
 if(ts.isFunctionDeclaration(n)&&['expression','locate'].includes(n.name?.text))functions[n.name.text]=n.getText(tree);
 if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='selectExpression'&&ts.isStringLiteral(n.initializer))literalVariables.selectExpression=n.initializer.text;
 if(ts.isCallExpression(n)&&ts.isPropertyAccessExpression(n.expression)&&['evaluate','waitFor','mainEvaluate'].includes(n.expression.name.text))calls.push({kind:n.expression.name.text,expression:n.arguments[0].getText(tree),line:tree.getLineAndCharacterOfPosition(n.getStart(tree)).line+1});
 if(ts.isCallExpression(n)&&n.expression.getText(tree)==='rowsForTable'&&n.arguments.length===2&&ts.isStringLiteral(n.arguments[0])&&ts.isStringLiteral(n.arguments[1]))schemaQueries.push('SELECT '+n.arguments[1].text+' FROM '+n.arguments[0].text+" WHERE work_id='00000000-0000-4000-8000-000000000001' ORDER BY rowid");
 ts.forEachChild(n,inspect);
}
inspect(tree);assert(functions.expression&&functions.locate);
const {expression,locate}=new Function(functions.expression+'\n'+functions.locate+'\nreturn {expression,locate};')();
const spec={selector:'label input',label:'需求正文（Markdown）'},syntheticResult={actualDirectProof:{artifact:{ref:{versionId:'00000000-0000-4000-8000-000000000001'}}}};
const exprs=calls.map(c=>{
 const args=['expression','locate','spec','text','data','identity','publicToken','fixtureCipher','selectExpression','result'];
 const values=[expression,locate,spec,'合成文本 "引号" \n检验',DATA,DATA,'only-public-synthetic-fixture','only-public-synthetic-cipher',literalVariables.selectExpression,syntheticResult];
 // Only generate known source's JavaScript expression STRING, never invoke
 // it against DOM, Electron, native processes, or a provider.
 const generated=new Function(...args,'return ('+c.expression+');')(...values);
 assert.equal(typeof generated,'string');new Function('return ('+generated+')');
 return {line:c.line,kind:c.kind,compilePassed:true};
});
assert(exprs.length>=10);
const db='file:'+join(DATA,'smartdd.db')+'?mode=ro&immutable=1';
for(const q of schemaQueries)execFileSync('/usr/bin/sqlite3',['-readonly',db,'EXPLAIN QUERY PLAN '+q],{encoding:'utf8',timeout:5000});
const catalog=readFileSync(join(pack,'src/renderer/features/bots/work-group.tsx'),'utf8')+readFileSync(join(pack,'src/renderer/features/bots/group-messages.tsx'),'utf8')+readFileSync(join(pack,'src/renderer/features/bots/project-bots.tsx'),'utf8')+readFileSync(join(pack,'src/renderer/features/bots/config-editor.tsx'),'utf8');
const labels=['原负责人交付回执及安全收尾已核','条件检查合同','确定性文档验证合同','运行启动预检','确认启动','工作信息','Work 预算','无已登记占用','私有记忆','打开团队群'];
for(const label of labels)assert(catalog.includes(label),label);
assert(!source.includes('Page.bringToFront'));assert(!source.includes('dispatchEvent('));assert(!/app\.invoke\('botWorks\.(createDraft|confirmRequirement|reviseRequirement|prepare|accept)'/.test(source));assert(!/app\.invoke\('botGroup\.send'/.test(source));assert(source.includes("assert.notEqual(before.tag,'SELECT'"));assert(!source.includes('Input.insertText'));assert(!source.includes('确认实际调用并验证')&&!source.includes('验证原生能力'));for(const word of ['projects.create','botConfig.create','botTeams.create','botWorks.startPlanning','botWorks.createDraft','botWorks.reviseRequirement','botWorks.confirmRequirement','botGroup.send'])assert(!source.includes(word),'No original business reissue API '+word);
console.log(JSON.stringify({scope:'static literal and generated CDP expression compile, readonly SQLite schema planning, exact frozen visible label/source contract; no UI execution or network',expressions:exprs,schemaQueries:schemaQueries.length,labels,allExpressionsCompile:true,onlyRealInputForTestActions:true,noNativeSelectBypass:true,noNewBusinessOrPreparationRpc:true,noNewQualificationUI:true,appLaunched:false,providerCalled:false},null,2));
