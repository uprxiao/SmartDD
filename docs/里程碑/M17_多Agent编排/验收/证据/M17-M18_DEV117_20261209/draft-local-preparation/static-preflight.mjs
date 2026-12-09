/** Source-based pure verification. No App, process identity, listener, native,
 * supplier, system account, OS secure storage or network. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {rootMode,spec,phases,model,schemas,bodyFor,authority,sha,validateCatalog,beta} from './contract.mjs';
import {localReply,candidateFixtures,currentDraftSchemas,canonical} from './local-candidates.mjs';
import {publicEndpoint,validateRequestHead,validateAuthority,validateExactBody} from './request-contract.mjs';
import {parseDraftLsof} from './owner-guard.mjs';
const rq=createRequire(import.meta.url),{providerTargetForTool,verifyProviderModel,generateProviderDraftText,publicLocalMagpie,verifiedPresetProtocol}=rq('./provider-static.cjs');
let count=0,rejections=0;const ok=(condition)=>{assert(condition);count++},denied=(f)=>{assert.throws(f);rejections++};
assert(rootMode==='prep'||rootMode==='local');
assert.deepEqual(currentDraftSchemas,schemas);
const catalog=spec.allowedOfficialCatalog.map((t,i)=>({...t,revisionId:'10000000-0000-4000-8000-'+String(i+1).padStart(12,'0')}));
assert.deepEqual(validateCatalog(catalog),catalog);count+=2;
for(const bad of [catalog.slice(1),[...catalog,catalog[0]],catalog.map((t,i)=>i===0?{...t,soul:'synthetic-not-approved-extra'}:t),catalog.map((t,i)=>i===0?{...t,description:'different synthetic summary'}:t),catalog.map((t,i)=>i===0?{...t,roleKeys:['different']}:t),catalog.map((t,i)=>i===1?{...t,revisionId:catalog[0].revisionId}:t)])denied(()=>validateCatalog(bad));
const configured={preset:'magpie',endpoints:{anthropic:publicEndpoint},authType:'api-key',key:'magpie'};
ok(publicLocalMagpie(configured.preset,configured.endpoints));ok(verifiedPresetProtocol(configured.preset,configured.endpoints,'claude'));
const t=providerTargetForTool(configured,'claude');ok(t.key==='magpie-claude'&&t.authType==='api-key');
const replies=[];
for(let index=0;index<phases.length;index++){
 const phase=phases[index],c=phase.kind==='team'?catalog:null,expected=bodyFor(phase,c),raw=JSON.stringify(expected),fixed=localReply(phase);let calls=0;
 const a=authority(index,c,{syntheticPureOnly:true},{syntheticPureOnly:true});
 assert.equal(validateAuthority(a,index),raw);count++;
 let capture;
 const fetch=async(url,options)=>{
  calls++;assert.equal(String(url),publicEndpoint+'v1/messages');const h=Object.fromEntries(new Headers(options.headers));assert.equal(options.method,'POST');assert.equal(options.body,raw);
  capture={method:'POST',url:'/v1/messages',remoteAddress:'127.0.0.1',localAddress:'127.0.0.1',localPort:3425,headers:{...h,host:'127.0.0.1:3425','content-length':String(Buffer.byteLength(raw))}};
  assert(validateRequestHead(capture,index));assert(validateExactBody(Buffer.from(raw),raw,a,capture.headers));count+=4;
  return new Response(fixed.body,{status:200,headers:{'content-type':fixed.media}});
 };
 if(index===0){const r=await verifyProviderModel(configured,'claude',model,{fetch});assert(r.status==='available'&&r.attempts===1&&r.failures.length===0);}
 else{const r=await generateProviderDraftText(t,'claude',model,expected.system,expected.messages[0].content,{fetch});assert(r.actualModel===model&&canonical(JSON.parse(r.text))===fixed.facts.normalizedCandidateCanonicalSha256);}
 ok(calls===1);ok(index===0?expected.tools.length===1:!Object.hasOwn(expected,'tools')&&expected.stream===false);
 for(const bad of [
  {...capture,url:'/v1/messages?beta=true'}, {...capture,remoteAddress:'192.0.2.1'}, {...capture,localPort:3426},
  {...capture,headers:{...capture.headers,'x-api-key':'magpie'}},
  {...capture,headers:{...capture.headers,authorization:'Bearer fixture-unapproved-synthetic'}},
  {...capture,headers:{...capture.headers,'anthropic-beta':index?'unexpected':'different'}},
  {...capture,headers:{...capture.headers,accept:'text/plain'}},
  {...capture,headers:{...capture.headers,'content-length':'40000'}}
 ])denied(()=>validateRequestHead(bad,index));
 denied(()=>validateAuthority({...a,bodySha256:'0'.repeat(64)},index));
 denied(()=>validateAuthority({...a,index:(index+1)%phases.length},index));
 denied(()=>validateExactBody(Buffer.from(raw+'\n'),raw,a,{...capture.headers,'content-length':String(Buffer.byteLength(raw)+1)}));
 denied(()=>validateExactBody(Buffer.from(raw),raw,a,{...capture.headers,'content-length':'1'}));
 replies.push({phase:phase.id,inMemoryFetchCalls:calls,exactSourceBody:true,requestSha256:sha(raw),responseSha256:sha(fixed.body),noRealModel:true});
}
const known={pid:123,dbPath:'/private/tmp/synthetic/own.db',device:42n,inode:99n},ls='p123\nf12\nD0x2a\ni99\nn/private/tmp/synthetic/own.db\n';ok(parseDraftLsof(ls,known));
for(const s of [ls.replace('p123','p124'),ls.replace('i99','i100'),ls.replace('own.db','other.db'),ls+'f13\nD0x2a\ni100\nn/private/tmp/synthetic/own.db\n'])ok(!parseDraftLsof(s,known));
console.log(JSON.stringify({schema:1,source:spec.sourceManifestSha256,asar:spec.asarSha256,host:spec.hostContract,positives:count,rejections,exactProductionProviderFetchShape:true,currentDraftSchemas:true,exactSixSummaryOnly:true,actualPublicCanonicalProfile:'magpie',actualSourcePublicHeader:'x-api-key, magpie-claude',fixedResponses:replies,supplierCalls:0,nativeCalls:0,appLaunches:0,listenerStarts:0,actualNetworkCalls:0,formalAiClaims:0},null,2));
