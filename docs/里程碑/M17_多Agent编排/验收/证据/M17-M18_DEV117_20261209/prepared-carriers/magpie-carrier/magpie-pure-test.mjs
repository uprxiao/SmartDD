/** Independent static/pure checks only. No port check, socket, App, native
 * model, credential, OS permission, daily data or actual provider request. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {sha,digest,same,model,effort} from './qualification-policy.mjs';
import {APP_SCOPE_PIN,validActualAppRoot,actualProfileObservation} from './actual-app-scope.mjs';
import {verifyMagpieLocalRequest} from './magpie-route.mjs';
import {ROOT,HOST,MANIFEST_SHA,loadCurrentPins,validFreshRoot,verifyLocalHeader} from './current-contract-pins.mjs';
const M=path.dirname(fileURLToPath(import.meta.url)),rq=createRequire(import.meta.url),source=rq(path.join(M,'magpie-source.cjs')),pins=loadCurrentPins();
const R='/private/tmp/willyou-bot-development.g3HVpS/DEV116-source',ep='http://127.0.0.1:3425/';
const cfg={transport:'packaged-app-magpie',mode:'preflight',model,effort,identity:'offline-magpie-only',helper:APP_SCOPE_PIN.helper,executable:'/Users/liubu/.local/share/claude/versions/2.1.334',hostContract:HOST,sourceManifestSha256:MANIFEST_SHA,port:3425,localToken:'magpie-claude',observeHistoricalNative:true};
const tests=[],test=(name,fn)=>{fn();tests.push({name,passed:true});};
test('real frozen source explicitly public canonical local Magpie',()=>{assert(source.publicLocalMagpie('magpie',{anthropic:ep}));assert(source.verifiedPresetProtocol('magpie',{anthropic:ep},'claude'));});
test('actual real providerTargetForTool selects only public identity',()=>{const x=source.providerTargetForTool({preset:'magpie',endpoints:{anthropic:ep},authType:'api-key',key:'magpie'},'claude');assert.equal(x.key,'magpie-claude');assert.equal(x.authType,'api-key');assert.deepEqual(x.endpoints,{anthropic:ep});});
test('different ordinary local port not public preset',()=>{assert(!source.publicLocalMagpie('magpie',{anthropic:'http://127.0.0.1:3426/'}));assert.throws(()=>source.providerTargetForTool({preset:'magpie',endpoints:{anthropic:'http://127.0.0.1:3426/'},authType:'api-key',key:'magpie'},'claude'));});
test('production API-key HTTP/header and native env selection exact source',()=>{const pc=fs.readFileSync(path.join(R,'src/main/core/ai/provider-client.ts'),'utf8'),pl=fs.readFileSync(path.join(R,'src/main/core/ai/agent-launch-plan.ts'),'utf8');assert(pc.includes("kind === 'claude' && target.authType === 'api-key' ? { 'x-api-key': target.key }"));assert(pl.includes("provider.authType === 'api-key' ? 'ANTHROPIC_API_KEY' : 'ANTHROPIC_AUTH_TOKEN'"));});
test('fresh same root/transport and exact port only',()=>{assert(validFreshRoot(ROOT+'/preflight-magpie-app-qualification',cfg,'packaged-app-magpie'));assert(validActualAppRoot(ROOT+'/preflight-magpie-app-qualification',cfg));assert(!validFreshRoot(ROOT+'/preflight-host-qualification',cfg,'packaged-app-magpie'));assert(!validActualAppRoot(ROOT+'/preflight-app-qualification',cfg));assert(!validActualAppRoot(ROOT+'/preflight-magpie-app-qualification',{...cfg,port:3426}));assert(!validActualAppRoot(ROOT+'/preflight-magpie-app-qualification',{...cfg,localToken:'other-public-fixture'}));});
const profileId='11111111-1111-1111-1111-111111111111',providerId='22222222-2222-2222-2222-222222222222';
const offering={id:model,name:'Synthetic public model',offline:false,availability:{claude:'available',codex:'untested'},claude:{reasoningLevels:['high'],defaultReasoning:'high'}};
const row={profile_id:profileId,provider_id:providerId,source:'provider',tool_kind:'claude',installed:1,logged_out:0,tool_id:'tool-claude',
 tool_version:'2.1.334 (Claude Code)',identity_revision:1,preset:'magpie',auth_type:'api-key',no_secret_ref:1,selected_models:JSON.stringify([model]),default_model:model,
 provider_models:JSON.stringify([offering]),endpoints:JSON.stringify({anthropic:ep}),custom_path:'/private/tmp/synthetic-approved-native-link',tool_executable:'/private/tmp/synthetic-approved-native'};
const input={row,profileId,providerId,expectedEndpoint:ep,nativeExecutableSHA256:APP_SCOPE_PIN.nativeExecutableSHA256,configuredNativeRealpath:'/private/tmp/synthetic-approved-native'};
test('actual frozen model options and exact safe profile digest agree',()=>{const options=source.providerModelOptions({preset:'magpie',endpoints:{anthropic:ep},models:[offering]},{kind:'claude',models:[model]});assert(same(options[0].efforts,['high']));const o=actualProfileObservation(input);assert.equal(o.observationDigest,digest({target:{kind:'profile',profileId,model,effort},profileId,toolId:row.tool_id,toolVersion:row.tool_version,toolPath:row.custom_path,providerId,providerRevision:1,offering:model,efforts:options[0].efforts}));});
for(const [name,patch] of [
 ['stored secret not allowed',{no_secret_ref:0}],['different preset',{preset:null}],['different auth type',{auth_type:'bearer'}],
 ['different ordinary local port',{endpoints:JSON.stringify({anthropic:'http://127.0.0.1:3426/'})}],['extra endpoint not allowed',{endpoints:JSON.stringify({anthropic:ep,responses:'http://127.0.0.1:3425/v1'})}],
 ['unverified actual offering',{provider_models:JSON.stringify([{...offering,availability:{claude:'untested'}}])}],
 ['wrong actual identity',{profile_id:'33333333-3333-3333-3333-333333333333'}]
])test(name,()=>assert.throws(()=>actualProfileObservation({...input,row:{...row,...patch}})));
const req={method:'POST',socket:{remoteAddress:'127.0.0.1',localAddress:'127.0.0.1'},headers:{host:'127.0.0.1:3425','x-api-key':'magpie-claude'}},url=new URL('/v1/messages?beta=true','http://127.0.0.1');
test('exact public API-key route only (pure, no listener)',()=>assert(verifyMagpieLocalRequest(req,url,3425)));
for(const [name,patch] of [
 ['wrong public identity',{headers:{...req.headers,'x-api-key':'other-fixture'}}],
 ['bearer not this keyless mode',{headers:{...req.headers,authorization:'Bearer magpie-claude'}}],
 ['localhost alias not exact canonical host',{headers:{...req.headers,host:'localhost:3425'}}],
 ['ordinary method mismatch',{method:'GET'}],
 ['wrong local interface',{socket:{...req.socket,localAddress:'127.0.0.2'}}]
])test(name,()=>assert(!verifyMagpieLocalRequest({...req,...patch},url,3425)));
test('wrong path/port rejected without connection',()=>{assert(!verifyMagpieLocalRequest(req,url,3426));assert(!verifyMagpieLocalRequest(req,new URL('/v1/models','http://127.0.0.1'),3425));});
test('actual prior exact local public body-independent headers preserved',()=>{assert(verifyLocalHeader(pins,'connectivity','/v1/messages',pins.headers.ping));for(const h of pins.headers.native)assert(verifyLocalHeader(pins,'qualification','/v1/messages',h));});
const report={schema:1,passed:tests.length,tests,sourceManifestSha256:MANIFEST_SHA,actualApp:false,actualSystemStorage:false,actualNativeModel:false,actualToolCall:false,externalRequests:0,listenerStarted:false,canonicalLocalProductModeOnly:true,sourcePaths:['src/shared/ai-provider-presets.ts','src/main/core/ai/provider-client.ts','src/main/core/ai/provider-service.ts','src/main/core/ai/agent-service.ts','src/main/core/ai/agent-launch-plan.ts','src/shared/agent-model-choice.ts','src/main/core/agent/drivers/claude-managed-relay.ts'].map(p=>({path:p,sha256:sha(fs.readFileSync(path.join(R,p)))}))};
fs.writeFileSync(path.join(M,'magpie-pure-test.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600,flag:'wx'});console.log(tests.length,'strict keyless public selection/shape tests passed');
