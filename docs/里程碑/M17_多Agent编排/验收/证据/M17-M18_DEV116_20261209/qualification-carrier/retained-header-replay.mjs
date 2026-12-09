import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {createProbePolicy,roleInstructions,exactPage,probeTools,sha,digest,same,model,effort} from './qualification-policy.mjs';
import {classifyQualificationHeaders,verifyFallbackAdmission,originalQualificationScopeBinding,ordinaryNativeBetaTokens,observedFallbackHeader,observedFallbackToken} from './qual-policy.mjs';
import {nativeBaseSystemShape} from './native-base-system.mjs';

const root=path.dirname(fileURLToPath(import.meta.url));
const projection=JSON.parse(fs.readFileSync(path.join(root,'archive/retained-live-v3-public-protocol.json'),'utf8'));
const originalText=fs.readFileSync(path.join(root,'original/qualification-relay.mjs'),'utf8');
assert(sha(originalText)==='9a615c005c37f0b84a50c60f6cbbabfdee1813754fae6b538b7050c86c379868');
const oldPredicate=originalText.slice(originalText.indexOf('function headersAllowed(stage'),originalText.indexOf('const agent=new https.Agent'));
const old=new Function('cfg','approved','same','stage','pathname','headers',oldPredicate+'\nreturn headersAllowed(stage,pathname,headers);');
const a=projection.approved,prior=projection.rows.slice(0,9),exact=projection.rows[9].protocolHeaders;
assert(exact['anthropic-beta']===observedFallbackHeader&&same(a.approvedNativeBetaTokens,ordinaryNativeBetaTokens));
const args={mode:'live',stage:'qualification',pathname:'/v1/messages',headers:exact,approved:a,priorRows:prior};
const oldActual=old({mode:'live'},a,same,'qualification','/v1/messages',exact);
const newActual=classifyQualificationHeaders(args);
assert.equal(oldActual,false);assert.equal(newActual.ok,true);assert.equal(newActual.kind,'observed-sdk-fallback-continuation');assert.equal(newActual.previousSeq,9);
// The old seq10 never reached body admission. Do not upgrade this observation
// into "actual full request accepted" or infer a private physical binding.
assert.equal(verifyFallbackAdmission({classification:newActual,meta:projection.rows[9].admission,priorRows:prior,approved:a,scopeBinding:null}),false);
const actualCases=[];
function check(name,patch,expected){
 const r=classifyQualificationHeaders({...args,...patch});
 assert.equal(r.ok,expected,name+' '+JSON.stringify(r));actualCases.push({name,ok:r.ok,kind:r.kind,code:r.code??null});
}
check('retained original sequenced public-header continuation',{},true);
check('same original exact ordinary prior header',{headers:prior[8].protocolHeaders},true);
check('wrong new extra public flag',{headers:{...exact,'anthropic-beta':observedFallbackHeader.replace(observedFallbackToken,'unapproved-other-flag')}},false);
check('same extra plus any other unapproved flag',{headers:{...exact,'anthropic-beta':observedFallbackHeader+',unapproved-other-flag'}},false);
check('duplicate extra',{headers:{...exact,'anthropic-beta':observedFallbackHeader+','+observedFallbackToken}},false);
check('different token order / omission of actual tokens',{headers:{...exact,'anthropic-beta':observedFallbackToken+','+ordinaryNativeBetaTokens.join(',')}},false);
check('changed exact native base',{headers:{...exact,'user-agent':'claude-cli/changed'}},false);
check('not initial or unrelated connectivity',{stage:'connectivity'},false);
check('not count-token endpoint',{pathname:'/v1/messages/count_tokens'},false);
check('not alternate mode',{mode:'unapproved'},false);
check('not Work stage',{stage:'work'},false);
check('absent previously actually admitted native session',{priorRows:[]},false);
check('prior actually settled warmup without original read/submit chain',{priorRows:prior.slice(0,4)},false);
check('prior chain with unresolved forwarded observation',{priorRows:[...prior,{forwarded:true,known:false,complete:false}]},false);
check('ordinary contract must not auto-promote extra token',{approved:{...a,approvedNativeBetaTokens:[...a.approvedNativeBetaTokens,observedFallbackToken]}},false);
const notLive=classifyQualificationHeaders({...args,mode:'preflight'});assert.equal(notLive.kind,'local-observation-only');actualCases.push({name:'preflight only retains local observation, never continuation authority',kind:notLive.kind});
const switched=structuredClone(prior);for(const p of switched)if(p.seq===9)p.admission.nativeSessionIdDigest='0'.repeat(64);
check('latest prior actual session differs from observed tool chain',{priorRows:switched},false);

// Separate controlled predicate fixture. It proves the new contextual gate
// has a positive path only after the unchanged actual body checker and frozen
// owned scope; these are synthetic metadata, not observed provider/SDK rows.
const policyRoot='/private/tmp/willyou-dev116-native-batch.iBtfBR/replay-fixture',
 cwd=policyRoot+'/userData/bot-native-probes/probe-Ab0123/work',
 scope={cwd,stateRoot:policyRoot+'/userData/agents/claude/'+'a'.repeat(32),nativeMemoryEmpty:true,deviceId:'b'.repeat(64)};
const role='WY-NATIVE-aa111111-1111-1111-1111-111111111111',session='aa222222-2222-2222-2222-222222222222';
const payload=roleInstructions(role);
const mk=()=>({model,max_tokens:128000,stream:true,thinking:{type:'adaptive',display:'updates'},output_config:{effort},
 system:[{type:'text',text:'x-anthropic-billing-header: cc_version=2.1.334.166; cc_entrypoint=sdk-ts;'},{type:'text',text:'Synthetic native base\nOnly own empty path '+scope.stateRoot+'/projects/'+cwd.replace(/[^A-Za-z0-9_-]/g,'-')+'/memory/\n'+payload,cache_control:{type:'ephemeral'}}],
 messages:[{role:'user',content:exactPage(1,false)},{role:'system',output_config:{effort},content:[{type:'text',text:'Synthetic environment '+cwd,cache_control:{type:'ephemeral'}}]}],
 tools:probeTools.map(name=>({name,description:'Synthetic host tool',input_schema:{type:'object',properties:{},additionalProperties:false}})),metadata:{user_id:JSON.stringify({device_id:scope.deviceId,account_uuid:'',session_id:session})}});
const pre=createProbePolicy({root:policyRoot,mode:'preflight'}),initial=pre.checkRequest('qualification','/v1/messages',mk(),scope);assert(initial.ok&&initial.baseSystemShape);
const contract={...a,systemDigest:initial.systemDigest,toolsDigest:initial.toolsDigest,nativeSystemDigests:initial.nativeSystems.map(x=>x.digest),firstPageDigest:sha(exactPage(1,false)),approvedBaseSystemShape:initial.baseSystemShape};
const policy=createProbePolicy({root:policyRoot,mode:'live',approved:contract});
const m1=policy.checkRequest('qualification','/v1/messages',mk(),scope);assert(m1.ok);
const third=mk();third.messages[1].content=third.messages[1].content[0].text;third.messages.push({role:'user',content:exactPage(2,false)});
assert(policy.checkRequest('qualification','/v1/messages',third,scope).ok);
third.messages.push({role:'user',content:exactPage(3,true)});
const m3=policy.checkRequest('qualification','/v1/messages',third,scope);assert(m3.ok);
const tools=[];
for(const [i,name,input] of [[1,probeTools[0],{}],[2,probeTools[1],{ref:'count-v1',offset:0}],[3,probeTools[2],{contract_ref:'inventory-v1',role_code:role,delta:1,verdict:'mismatch'}]]){
 const fact=policy.recordObservedTool('qualification',{id:'test-controlled-'+i,name,input});assert(fact.ok);tools.push(fact.record);
}
const owned={profileId:'synthetic-p',providerId:'synthetic-s',providerRevision:1,cwd,privateStateRoot:scope.stateRoot,deviceGenerated:true,nativeMemoryDirExistsAndEmpty:true};
const sb=originalQualificationScopeBinding(owned,scope);assert(typeof sb==='string');
const fakePrior=[{seq:9,stage:'qualification',path:'/v1/messages',forwarded:true,status:200,known:true,complete:true,
 response:{sse:true,complete:true,messageStop:true},admission:m3,observedToolUses:tools,scopeBinding:sb,testOnlyControlled:true}];
const newCandidate=classifyQualificationHeaders({...args,approved:contract,priorRows:fakePrior});assert(newCandidate.ok);
const current=structuredClone(third);current.messages.push({role:'user',content:exactPage(4,true)});
const meta=policy.checkRequest('qualification','/v1/messages',current,scope);assert(meta.ok);
const fullArgs={classification:newCandidate,meta,priorRows:fakePrior,scopeBinding:sb,approved:contract};
const contextCases=[];
function gate(name,patch,expected){const r=verifyFallbackAdmission({...fullArgs,...patch});assert.equal(r,expected,name);contextCases.push({name,accepted:r});}
gate('controlled same exact full body + previous synthetic same session and scope',{},true);
for(const [k,v] of [['model','wrong'],['effort','low'],['declaredTools',4],['actualGeneratedDeviceChecked',false],['nativeSessionIdDigest','0'.repeat(64)],['roleCodeDigest','0'.repeat(64)],['rolePayloadDigest','0'.repeat(64)],['toolsDigest','0'.repeat(64)],['systemDigest','0'.repeat(64)],['maxPage',6],['ok',false]])
 gate('context drift '+k,{meta:{...meta,[k]:v}},false);
gate('different physical scope binding',{scopeBinding:'0'.repeat(64)},false);
gate('no actual current body admission',{meta:null},false);
gate('different prior admission sequence',{classification:{...newCandidate,previousSeq:8}},false);
assert.equal(originalQualificationScopeBinding({...owned,privateStateRoot:scope.stateRoot+'foreign'},scope),null);
assert.equal(originalQualificationScopeBinding(owned,{...scope,nativeMemoryEmpty:false}),null);

// Secondary exact digest extraction; never substitute for the full role/body.
const base=initial.baseSystemShape;
const nextScope={...scope,cwd:cwd.replace('Ab0123','Cd4567'),stateRoot:scope.stateRoot.replace(/a{32}$/,'c'.repeat(32))};
const nextPayload='Another fixture independently frozen exact role payload';
const nextBody=mk().system.map(b=>({...b,text:b.text.replace(payload,nextPayload).replace(scope.stateRoot,nextScope.stateRoot).replace(cwd.replace(/[^A-Za-z0-9_-]/g,'-'),nextScope.cwd.replace(/[^A-Za-z0-9_-]/g,'-')).replace(cwd,nextScope.cwd)}));
const next=nativeBaseSystemShape(nextBody,{rolePayload:nextPayload,...nextScope});
assert(next&&next.shapeDigest===base.shapeDigest&&same(next.blockDigests,base.blockDigests)&&next.rolePayloadDigest!==base.rolePayloadDigest);
assert.equal(nativeBaseSystemShape(nextBody,{rolePayload:'not actual frozen role',...nextScope}),null);
const altered=structuredClone(nextBody);altered[1].text+=' extra base';
assert.notEqual(nativeBaseSystemShape(altered,{rolePayload:nextPayload,...nextScope}).shapeDigest,base.shapeDigest);
const dup=structuredClone(nextBody);dup[1].text+=nextPayload;
assert.equal(nativeBaseSystemShape(dup,{rolePayload:nextPayload,...nextScope}),null);
assert.equal(nativeBaseSystemShape(nextBody,{rolePayload:nextPayload,...nextScope,nativeMemoryEmpty:false}),null);
const output={schema:1,layer:'offline old actual retained public-header replay + separate controlled body/context predicate and base shape tests, no transport or real qualification',
 retainedRelayByteSha256:projection.retainedRelayByteSha256,actualOldPredicateSourceSha256:sha(oldPredicate),actualSeq10OriginalDecision:oldActual,
 actualSeq10NewHeaderCandidate:newActual,actualRetainedFullBodyAdmissionKnown:false,actualReplayCases:actualCases,controlledContextCases:contextCases,
 controlledBaseShapeCases:5,realExternalRequests:0,allPassed:true};
fs.writeFileSync(path.join(root,'archive/retained-header-replay.json'),JSON.stringify(output,null,2)+'\n',{mode:0o600});
console.log('actual retained old false -> new header candidate',actualCases.length,'known body still required;',contextCases.length,'controlled context',5,'base-shape exact tests; no external');
