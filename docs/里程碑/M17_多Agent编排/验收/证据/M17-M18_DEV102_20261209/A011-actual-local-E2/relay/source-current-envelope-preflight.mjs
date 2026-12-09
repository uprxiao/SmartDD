import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {join,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {guardEnvelope,expectedConnectivity,same} from './policy.mjs';
import * as f from '../driver/fixture-spec.mjs';
import * as T from '../driver/target.mjs';
// Only current frozen production pure declarations and a fixed in-memory
// request seam. No listener/HTTP/CLI/App, no actual historical root reads.
const A=dirname(fileURLToPath(import.meta.url));
const {R,F,REPO,E}=T;
const archive=join(REPO,'docs/里程碑/M17_多Agent编排/验收/证据/M17-M18_DEV101_20261209/A011-actual-local-red');
const sha=x=>createHash('sha256').update(x).digest('hex');
const read=p=>readFileSync(p,'utf8');
const manifest=read(join(R,'DEV101-source-manifest.json'));
assert.equal(sha(manifest),T.SHAS.manifest);
const mf=JSON.parse(manifest),index=new Map([...mf.overlay,...mf.approvedAssets].map(x=>[x.path,x.sha256]));
const ts=createRequire(import.meta.url)(join(REPO,'node_modules/typescript'));
const files=['src/shared/ai-provider-presets.ts','src/shared/ai-agents.ts','src/main/core/ai/provider-client.ts','src/main/core/ai/provider-service.ts','src/main/core/ai/provider-magpie.test.ts','src/main/core/ai/agent-launch-plan.ts','src/main/core/agent/wiring.ts','src/main/core/agent/drivers/claude-managed-relay.ts'];
const hashes={},sourceLocks={};for(const p of files){hashes[p]=sha(read(join(F,p)));if(index.has(p)){assert.equal(hashes[p],index.get(p));sourceLocks[p]='manifest overlay';}else{const base=execFileSync('/usr/bin/git',['-C',REPO,'show',mf.head+':'+p],{maxBuffer:8*1024*1024});assert.equal(hashes[p],sha(base));sourceLocks[p]='manifest exact baseline '+mf.head;}}
const oldPolicyPath=join(archive,'relay/policy.mjs');assert.equal(sha(read(oldPolicyPath)),'49a6f05ebb9af596c7df5a6b3b6d828e280b61968d28a52a6f0d91fd1eecd9bf');assert.equal(sha(read(join(archive,'independent/expected-envelope-proof.json'))),'9678a4e3d85eef227655bb62726f0a046fa043d9d06456d33b2427b1de32c9db');
// The archived module is only pure static code, never original E1 data.
const {guardEnvelope:oldGuard}=await import(pathToFileURL(oldPolicyPath).href);
function decl(path,names,root=F,kind=ts.ScriptKind.TS){const src=ts.createSourceFile(path,read(join(root,path)),ts.ScriptTarget.Latest,true,kind);const got=[];
 for(const name of names){const found=src.statements.filter(s=>s.name?.text===name||ts.isVariableStatement(s)&&s.declarationList.declarations.some(d=>d.name.getText(src)===name));assert.equal(found.length,1,name);const n=found[0];got.push({name,text:n.getText(src),line:src.getLineAndCharacterOfPosition(n.getStart(src)).line+1,sha256:sha(n.getText(src))});}
 return got;
}
const declarations=[...decl(files[0],['verified','verifiedPresetProtocol','publicLocalMagpie']),...decl(files[1],['agentProtocol']),...decl(files[2],['CLAUDE_PROTOCOL_BETAS','PROBE_TOOL','ProviderRequestError','secretForms','redact','serviceUrl','auth','protocolUrl','responseError','sse','confirmsTool','providerTargetForTool','verifyProviderModel'])];
const unit=ts.transpileModule(declarations.map(x=>x.text).join('\n'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},reportDiagnostics:true});assert.deepEqual(unit.diagnostics,[]);
const pingDecl=decl('run-local-fixture.mjs',['event','pingBody'],A,ts.ScriptKind.JS);
const pingBody=new Function('f',pingDecl.map(x=>x.text).join('\n')+'\nreturn pingBody;')(f);assert.equal(typeof pingBody,'string');
const callbacks=[];
async function request(target,url,init){
 const u=new URL(url);assert.equal(u.origin,'http://127.0.0.1:3425');assert.equal(init.method,'POST');assert.equal(target.preset,'magpie');assert.equal(target.authType,'api-key');assert.equal(target.key,'magpie-claude');const headers=Object.fromEntries(new Headers(init.headers));
 assert.equal(headers['x-api-key'],'magpie-claude');assert.equal(headers.authorization,undefined);assert.equal(headers['content-type'],'application/json');assert(same(JSON.parse(init.body),expectedConnectivity()));
 // Host/address/length are the deterministic transport metadata for this
 // generated URL, not a recovered E1 wire capture or guessed SDK history.
 const meta={method:init.method,url:u.pathname+u.search,remoteAddress:'127.0.0.1',headers:{...headers,host:u.host,'content-length':String(Buffer.byteLength(init.body))}};
 const state={closing:false,scopeClosed:false,unknown:false,inFlight:false,rejects:[],traffic:[]};
 const before=oldGuard(state,'connectivity',meta),after=guardEnvelope(state,'connectivity',meta);
 assert.deepEqual(before,{ok:false,code:'unexpected-local-route-or-auth-envelope'});assert.deepEqual(after,{ok:true,route:'/v1/messages',declaredLength:Buffer.byteLength(init.body)});
 const bare={...meta,headers:{...meta.headers,'x-api-key':'magpie'}};assert.equal(guardEnvelope(state,'connectivity',bare).ok,false);
 const bearer={...meta,headers:{...meta.headers,'x-api-key':undefined,authorization:'Bearer magpie-claude'}};assert.equal(guardEnvelope(state,'connectivity',bearer).ok,false);
 const dual={...meta,headers:{...meta.headers,authorization:'Bearer magpie-claude'}};assert.equal(guardEnvelope(state,'connectivity',dual).ok,false);
 callbacks.push({method:meta.method,path:meta.url,expectedLoopbackHost:true,expectedScopedPublicLiteral:true,headerName:'x-api-key',authorizationAbsent:true,exactExpectedBody:true,unchangedOldGuard:before,newGuard:after,oldBareRejected:true,bearerRejected:true,dualRejected:true});
 // Exact new fixture 200 SSE, purely in memory: current actual production
 // confirmsTool parser must accept the original one wy_ping tool and stop.
 return {status:200,text:pingBody,media:'text/event-stream',leftOut:null};
}
const exports={};const api=new Function('exports','request','verifyGeminiTool',unit.outputText+'\nreturn {verifiedPresetProtocol,publicLocalMagpie,providerTargetForTool,verifyProviderModel};')(exports,request,()=>{throw Error('non-Claude path prohibited');});
const endpoints={anthropic:'http://127.0.0.1:3425/'};assert(api.publicLocalMagpie('magpie',endpoints));assert(api.verifiedPresetProtocol('magpie',endpoints,'claude'));
const original={endpoints,preset:'magpie',key:'magpie',authType:'api-key'};assert.equal(api.providerTargetForTool(original,'claude').key,'magpie-claude');assert.equal(original.key,'magpie');const model=expectedConnectivity().model;const checked=await api.verifyProviderModel(original,'claude',model,{});assert.equal(callbacks.length,1);assert.equal(checked.status,'available');assert.equal(checked.attempts,1);assert.deepEqual(checked.failures,[]);
// Qualification expected auth is traced to the unchanged real launch/relay
// wiring, not obtained by actual native calls or broadening the SDK parser.
const launch=read(join(F,files[5])),wiring=read(join(F,files[6])),nativeRelay=read(join(F,files[7]));
assert(launch.includes("[provider.authType === 'api-key' ? 'ANTHROPIC_API_KEY' : 'ANTHROPIC_AUTH_TOKEN']: input.key"));
assert(wiring.includes('d.providers.runtimeConnection(provider.id, kind)')&&wiring.includes('key: connection?.target.key')&&wiring.includes('resolveQualificationLaunch:')&&wiring.includes('qualification:true'));
assert(nativeRelay.includes('const key=env.ANTHROPIC_API_KEY,token=env.ANTHROPIC_AUTH_TOKEN;')&&nativeRelay.includes("const a=req.headers.authorization,k=req.headers['x-api-key'];")&&nativeRelay.includes("(a!==undefined&&(!token||a!=='Bearer '+token))||(k!==undefined&&(!key||k!==key))||(a===undefined&&k===undefined)")&&nativeRelay.includes("const outgoing=headers(req.headers);delete outgoing.host;outgoing['content-length']="));
const proof={schema:1,scope:'exact current frozen production source declarations; pure in-memory request seam; E1 archived static guard compared; no actual App/listener/CLI/wire',identity:f.identity,sourceManifestSHA:sha(manifest),sourceHashes:hashes,sourceLocks,declarationHashes:declarations.map(({name,line,sha256})=>({name,line,sha256})),oldFixturePolicySHA:sha(read(oldPolicyPath)),newFixturePolicySHA:sha(read(join(A,'policy.mjs'))),pingBodySHA:sha(pingBody),publicLiteralContract:'canonical local public tool-scoped magpie-claude only; Claude api-key uses x-api-key, no bearer/dual',expectedRequest:callbacks[0],pureExpectedPingResult:{status:checked.status,attempts:checked.attempts,failures:checked.failures.length,notActualConnectivity:true},nativeExpectedAuthSourceChain:{runtimeConnectionScopedTool:true,agentLaunchPlanApiKeyEnv:true,nativeRelayRequiresOriginalApiKeyAndNoUnboundBearer:true,nativeRelayForwardsOriginalHeaders:true,actualSDKShapeNotObserved:true},actualApp:false,actualListener:false,actualNative:false,actualRequests:0,externalRequests:0,oldRootRead:false,mutations:0};
writeFileSync(join(E,'current-source-envelope-preflight.json'),JSON.stringify(proof,null,2)+'\n',{mode:0o600,flag:'wx'});console.log(JSON.stringify({oldExpectedEnvelopeRejected:true,newExpectedEnvelopeAccepted:true,exactPureSSEConfirmed:proof.pureExpectedPingResult,actualRequests:0}));
