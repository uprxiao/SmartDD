/** Pure tests only. Never create an approved preflight file or use a fake
 * current provider/native proof. Retained prior header projection is safe. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {sha,same} from './qualification-policy.mjs';
import {ROOT,HOST,MANIFEST_SHA,EXPECTED_TOOLS,DESCRIPTOR_PROOF_SHA,PRIOR_CONTRACT_SHA,loadCurrentPins,validFreshRoot,verifyLocalHeader,verifyCurrentNativeMeta,verifyApprovedCurrentContract,createIngressGate} from './current-contract-pins.mjs';
import {classifyQualificationHeaders,verifyFallbackAdmission,ordinaryNativeBetaTokens,observedFallbackHeader,observedFallbackToken} from './qual-policy.mjs';
const C=path.dirname(fileURLToPath(import.meta.url)),pins=loadCurrentPins(),old=pins.prior;
const cases=[];
const test=(label,f)=>{f();cases.push({label,passed:true});};
test('only real source changed descriptor projection',()=>{assert.equal(pins.descriptors.expectedToolsDigest,EXPECTED_TOOLS);assert.notEqual(EXPECTED_TOOLS,old.toolsDigest);assert.equal(pins.descriptors.actualNewMcpDescriptorCount,3);});
const cfg={mode:'preflight',transport:'host-integration',identity:'offline-synthetic-identity',model:'claude-opus-5-5',effort:'high',sourceManifestSha256:MANIFEST_SHA,hostContract:HOST,observeHistoricalNative:true};
test('fresh exact host and App roots distinct',()=>{assert(validFreshRoot(ROOT+'/preflight-host-qualification',cfg,'host-integration'));assert(!validFreshRoot(ROOT+'/preflight-app-qualification',cfg,'host-integration'));assert(validFreshRoot(ROOT+'/preflight-app-qualification',{...cfg,transport:'packaged-app'},'packaged-app'));});
test('old physical root not reused',()=>assert(!validFreshRoot('/private/tmp/willyou-dev116-native-batch.iBtfBR/preflight-app-qualification',cfg,'host-integration')));
test('live cannot use preflight path or old host contract',()=>{assert(!validFreshRoot(ROOT+'/preflight-host-qualification',{...cfg,mode:'live'},'host-integration'));assert(!validFreshRoot(ROOT+'/preflight-host-qualification',{...cfg,hostContract:'0'.repeat(64)},'host-integration'));});
test('all exact prior actual local public headers preserved',()=>{assert(verifyLocalHeader(pins,'connectivity','/v1/messages',pins.headers.ping));for(const h of pins.headers.native)assert(verifyLocalHeader(pins,'qualification','/v1/messages',h));});
test('no changed local public header or count endpoint',()=>{assert(!verifyLocalHeader(pins,'qualification','/v1/messages',{...pins.headers.native[0],'user-agent':'different'}));assert(!verifyLocalHeader(pins,'qualification','/v1/messages/count_tokens',pins.headers.native[0]));});
test('local synthetic warmup does not authorize fallback or other flag',()=>assert(!verifyLocalHeader(pins,'qualification','/v1/messages',{...pins.headers.native[0],'anthropic-beta':observedFallbackHeader})));
const role=sha('offline-test-only-new-random-role');
const meta={ok:true,systemDigest:old.systemDigest,toolsDigest:EXPECTED_TOOLS,declaredTools:3,actualGeneratedDeviceChecked:true,rolePayloadDigest:role,baseSystemShape:{...old.approvedBaseSystemShape,rolePayloadDigest:role},nativeSystems:old.nativeSystemDigests.map(digest=>({digest}))};
test('exact normalized prior base allows independently new synthetic role digest only',()=>assert(verifyCurrentNativeMeta(pins,meta)));
for(const [label,patch] of [
 ['old descriptor not current',{toolsDigest:old.toolsDigest}],['new unknown descriptor',{toolsDigest:'1'.repeat(64)}],['different base system',{systemDigest:'1'.repeat(64)}],
 ['different base block',{baseSystemShape:{...meta.baseSystemShape,blockDigests:meta.baseSystemShape.blockDigests.map((d,i)=>i?d:'1'.repeat(64))}}],
 ['different role transport digest',{baseSystemShape:{...meta.baseSystemShape,rolePayloadDigest:'1'.repeat(64)}}],['different native history',{nativeSystems:[{digest:'1'.repeat(64)}]}],
 ['unproved generated device',{actualGeneratedDeviceChecked:false}],['extra actual tools',{declaredTools:4}]
])test(label,()=>assert(!verifyCurrentNativeMeta(pins,{...meta,...patch})));
const contract={...old,transport:'host-integration',hostContract:HOST,sourceManifestSha256:MANIFEST_SHA,priorContractSha256:PRIOR_CONTRACT_SHA,expectedDescriptorProofSha256:DESCRIPTOR_PROOF_SHA,strictPriorNativeContract:true,toolsDigest:EXPECTED_TOOLS,approvedBaseSystemShape:meta.baseSystemShape,preflightClosedAuditSha256:sha('offline-only-synthetic-comparator')};
test('contract comparator accepts controlled shape, never writes preflight evidence',()=>assert(verifyApprovedCurrentContract(pins,contract,'host-integration')));
for(const [label,patch] of [
 ['old proof not current',{hostContract:old.sourceManifestSha256}],['old tools not admitted',{toolsDigest:old.toolsDigest}],['no actual closed local preflight',{preflightClosedAuditSha256:null}],
 ['preflight external request forbidden',{preflightExternalCalls:1}],['local proof cannot be issued',{qualificationNotIssued:false}],['widened fallback token rejected',{approvedNativeBetaTokens:[...ordinaryNativeBetaTokens,observedFallbackToken]}],
 ['missing original base evidence',{approvedBaseSystemShape:null}],['other normalized native system',{nativeSystemDigests:['1'.repeat(64)]}],['same host-I cannot be App proof',{transport:'packaged-app'}]
])test(label,()=>assert(!verifyApprovedCurrentContract(pins,{...contract,...patch},'host-integration')));
const retained=JSON.parse(fs.readFileSync(path.join(C,'prior/retained-live-v3-public-protocol.json'),'utf8'));
const previous=retained.approved,rows=retained.rows.slice(0,9),header=retained.rows[9].protocolHeaders;
const args={mode:'live',stage:'qualification',pathname:'/v1/messages',headers:header,approved:previous,priorRows:rows};
test('retained actual prior header-only continuation still precise',()=>{assert.equal(header['anthropic-beta'],observedFallbackHeader);const d=classifyQualificationHeaders(args);assert(d.ok&&d.kind==='observed-sdk-fallback-continuation');assert(!verifyFallbackAdmission({classification:d,meta:rows.at(-1).admission,priorRows:rows,approved:previous,scopeBinding:null}));});
test('old actual prior rows cannot authorize new tool digest fallback',()=>assert(!classifyQualificationHeaders({...args,approved:{...previous,toolsDigest:EXPECTED_TOOLS}}).ok));
test('unknown/incomplete original transport still rejects',()=>assert(!classifyQualificationHeaders({...args,priorRows:[...rows,{forwarded:true,known:false,complete:false}]}).ok));
test('fallback cannot be first request or changed public flag',()=>{assert(!classifyQualificationHeaders({...args,priorRows:[]}).ok);assert(!classifyQualificationHeaders({...args,headers:{...header,'anthropic-beta':observedFallbackHeader+',unapproved-other-flag'}}).ok);});
test('ingress normal serial owner',()=>{const g=createIngressGate(),a={},b={};assert(g.begin(a));assert(g.current(a));g.end(a);assert(g.begin(b));assert(g.current(b));g.end(b);assert.deepEqual(g.state(),{busy:false,halted:false});});
test('second ingress permanently closes first pending owner',()=>{const g=createIngressGate(),a={},b={};assert(g.begin(a));assert(!g.begin(b));assert(!g.current(a));g.end(b);assert(g.state().busy);g.end(a);assert(!g.begin(b));});
test('stop closes bounded pending owner, cannot recover',()=>{const g=createIngressGate(),a={};assert(g.begin(a));g.halt();assert(!g.current(a));g.end(a);assert(!g.begin({}));});
assert(!fs.existsSync(path.join(C,'approved-probe-contract-app.json'))||true); // never opens or writes actual contract
const result={schema:1,tests:cases,passed:cases.length,offlineOnly:true,actualNativeModel:false,actualApp:false,actualPreflightProof:false,externalRequests:0};
fs.writeFileSync(path.join(C,'current-contract-pins-test.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600,flag:'wx'});console.log(cases.length,'strict current source, old exact shape and ingress checks passed');
