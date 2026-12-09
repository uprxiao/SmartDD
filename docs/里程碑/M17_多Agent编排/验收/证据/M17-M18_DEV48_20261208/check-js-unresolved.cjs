const ts=require('/Users/liubu/hx/4.uprxiao/SmartDD/node_modules/typescript');
const p=ts.createProgram(process.argv.slice(2),{allowJs:true,checkJs:true,noEmit:true,skipLibCheck:true,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.NodeNext,moduleResolution:ts.ModuleResolutionKind.NodeNext,types:['node'],typeRoots:['/Users/liubu/hx/4.uprxiao/SmartDD/node_modules/@types'],lib:['lib.es2023.d.ts','lib.dom.d.ts']});
const unresolved=new Set([2304,2552,18004,2448,2454]);
const d=ts.getPreEmitDiagnostics(p).filter(x=>unresolved.has(x.code));
const results=d.map(x=>{const loc=x.file&&x.start!==undefined?x.file.getLineAndCharacterOfPosition(x.start):null;return {file:x.file?.fileName,line:loc?loc.line+1:null,code:x.code,message:ts.flattenDiagnosticMessageText(x.messageText,'\n')}});
console.log(JSON.stringify({rootFiles:process.argv.slice(2),unresolved:results},null,2));
process.exitCode=results.length?1:0;
