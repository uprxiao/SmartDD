import {createRequire} from 'node:module';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
const d=dirname(fileURLToPath(import.meta.url)),pack='/private/tmp/willyou-bot-development.g3HVpS/DEV47-source',ts=createRequire(pack+'/package.json')('typescript');
const root=join(d,'driver.mjs');
const p=ts.createProgram([root],{allowJs:true,checkJs:true,noEmit:true,skipLibCheck:true,module:ts.ModuleKind.NodeNext,moduleResolution:ts.ModuleResolutionKind.NodeNext,target:ts.ScriptTarget.ES2022,types:['node'],typeRoots:[join(pack,'node_modules/@types')],lib:['lib.es2022.d.ts','lib.dom.d.ts']});
const source=p.getSourceFile(root),diagnostics=p.getSemanticDiagnostics(source).filter(x=>x.code===2304||x.code===2552).map(x=>({code:x.code,line:source.getLineAndCharacterOfPosition(x.start).line+1,message:ts.flattenDiagnosticMessageText(x.messageText,'\n')}));
console.log(JSON.stringify({scope:'read-only static lexical unresolved names in original frozen actual driver; no code run or App/provider',messages:diagnostics},null,2));
