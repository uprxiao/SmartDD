import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {guardEnvelope,expectedConnectivity,same} from './fixture-copy/relay/policy.mjs';
// Pure extraction of unchanged source declarations. The request boundary is
// replaced with an in-memory response, and no actual HTTP/CLI/App runs.
const A=dirname(fileURLToPath(import.meta.url));
const R='/private/tmp/willyou-bot-development.g3HVpS';
const F=join(R,'DEV101-source');
const REPO='/Users/liubu/hx/4.uprxiao/SmartDD';
const sha=x=>createHash('sha256').update(x).digest('hex');
const read=p=>readFileSync(p,'utf8');
const manifest=read(join(R,'DEV101-source-manifest.json'));
assert.equal(sha(manifest),'a437c5b7ae07aed7e501d287a94eaa7909f937574581b3e73f037b229dd0bede');
const mf=JSON.parse(manifest);const index=new Map([...mf.overlay,...mf.approvedAssets].map(x=>[x.path,x.sha256]));
const ts=createRequire(import.meta.url)(join(REPO,'node_modules/typescript'));
const files=['src/shared/ai-provider-presets.ts','src/shared/ai-agents.ts','src/main/core/ai/provider-client.ts','src/main/core/ai/provider-service.ts','src/main/core/ai/provider-magpie.test.ts'];
const hashes={},sourceLocks={};for(const p of files){hashes[p]=sha(read(join(F,p)));if(index.has(p)){assert.equal(hashes[p],index.get(p));sourceLocks[p]='manifest overlay';}else{const base=execFileSync('/usr/bin/git',['-C',REPO,'show',mf.head+':'+p],{maxBuffer:8*1024*1024});assert.equal(hashes[p],sha(base));sourceLocks[p]='manifest exact baseline '+mf.head;}}
assert.equal(sha(read(join(A,'fixture-copy/relay/policy.mjs'))),'49a6f05ebb9af596c7df5a6b3b6d828e280b61968d28a52a6f0d91fd1eecd9bf');
function decl(path,names){const src=ts.createSourceFile(path,read(join(F,path)),ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);const got=[];
 for(const name of names){const found=src.statements.filter(s=>s.name?.text===name||ts.isVariableStatement(s)&&s.declarationList.declarations.some(d=>d.name.getText(src)===name));assert.equal(found.length,1,name);const n=found[0];got.push({name,text:n.getText(src),line:src.getLineAndCharacterOfPosition(n.getStart(src)).line+1,sha256:sha(n.getText(src))});}
 return got;
}
const declarations=[...decl(files[0],['verified','verifiedPresetProtocol','publicLocalMagpie']),...decl(files[1],['agentProtocol']),...decl(files[2],['CLAUDE_PROTOCOL_BETAS','PROBE_TOOL','ProviderRequestError','secretForms','redact','serviceUrl','auth','protocolUrl','responseError','providerTargetForTool','verifyProviderModel'])];
const unit=ts.transpileModule(declarations.map(x=>x.text).join('\n'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},reportDiagnostics:true});assert.deepEqual(unit.diagnostics,[]);
const callbacks=[];
async function request(target,url,init){
 const u=new URL(url);assert.equal(u.origin,'http://127.0.0.1:3425');assert.equal(init.method,'POST');assert.equal(target.preset,'magpie');assert.equal(target.authType,'api-key');assert.equal(target.key,'magpie-claude');const headers=Object.fromEntries(new Headers(init.headers));
 const headerExpectedPublicScoped=headers['x-api-key']==='magpie-claude'&&headers.authorization===undefined;
 assert(headerExpectedPublicScoped);assert.equal(headers['content-type'],'application/json');
 assert(same(JSON.parse(init.body),expectedConnectivity()));
 const meta={method:init.method,url:u.pathname+u.search,remoteAddress:'127.0.0.1',headers:{...headers,host:u.host,'content-length':String(Buffer.byteLength(init.body))}};
 const state={closing:false,scopeClosed:false,unknown:false,inFlight:false,rejects:[],traffic:[]};
 const decision=guardEnvelope(state,'connectivity',meta);assert.deepEqual(decision,{ok:false,code:'unexpected-local-route-or-auth-envelope'});
 callbacks.push({method:meta.method,path:meta.url,expectedLoopbackHost:true,expectedScopedPublicLiteral:true,headerName:'x-api-key',authorizationAbsent:true,exactExpectedBody:true,actualFixtureGuard:decision});
 // Synthetic in-memory status only, same independently observed safe 403
 // class; not a recovered wire capture, not a replay/network call.
 return {status:403,text:'{}',media:'application/json',leftOut:null};
}
const exports={};const api=new Function('exports','request','verifyGeminiTool','confirmsTool',unit.outputText+'\nreturn {verifiedPresetProtocol,publicLocalMagpie,providerTargetForTool,verifyProviderModel};')(exports,request,()=>{throw Error('non-Claude path prohibited');},()=>{throw Error('no success path for 403');});
const endpoints={anthropic:'http://127.0.0.1:3425/'};assert(api.publicLocalMagpie('magpie',endpoints));assert(api.verifiedPresetProtocol('magpie',endpoints,'claude'));
const original={endpoints,preset:'magpie',key:'magpie',authType:'api-key'};assert.equal(api.providerTargetForTool(original,'claude').key,'magpie-claude');assert.equal(original.key,'magpie');
const model=expectedConnectivity().model;const checked=await api.verifyProviderModel(original,'claude',model,{});assert.equal(callbacks.length,1);assert.equal(checked.status,'unavailable');assert.equal(checked.attempts,1);assert.equal(checked.failures[0].status,403);
const proof={schema:1,scope:'exact frozen production pure declarations with in-memory request seam; original fixture predicate unchanged; no wire capture, no live request/retry, no actual credentials',sourceManifestSHA:sha(manifest),sourceHashes:hashes,sourceLocks,declarationHashes:declarations.map(({name,line,sha256})=>({name,line,sha256})),fixturePolicySHA:'49a6f05ebb9af596c7df5a6b3b6d828e280b61968d28a52a6f0d91fd1eecd9bf',publicLiteralContract:'magpie -> magpie-claude, x-api-key for exact canonical local Claude preset; these are public local preset strings, not secrets',expectedRequest:callbacks[0],synthetic403Result:{status:checked.status,attempts:checked.attempts,failureHTTP:checked.failures[0].status},actualRequestFieldsObserved:false,statement:'Expected frozen production auth is incompatible with the original fixture predicate. The original retained composite rejection cannot identify every actual wire conjunct.',appStarted:false,listenerStarted:false,actualRequests:0,externalRequests:0,mutations:0};
writeFileSync(join(A,'expected-envelope-proof.json'),JSON.stringify(proof,null,2)+'\n',{mode:0o600,flag:'wx'});console.log(JSON.stringify({exactExpectedFixtureRejection:proof.expectedRequest.actualFixtureGuard,synthetic403Result:proof.synthetic403Result,actualRequests:0}));
