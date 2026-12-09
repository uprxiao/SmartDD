/** Offline absence/deny checks only. No fabricated actual authority,
 * no provider response, no native process, no socket or sqlite. */
import assert from 'node:assert/strict';
import {checkB050ReaderRequest,policyFacts} from './b050-read-policy.mjs';
const basic={model:'claude-opus-5-5',stream:true,max_tokens:128,output_config:{effort:'high'},system:[],messages:[],tools:[],metadata:{}};
assert.equal(policyFacts.markdownBytes,122);
assert(/^[a-f0-9]{64}$/.test(policyFacts.markdownSHA));
const cases=[
 ['missing-entire-authority',{}],
 ['unproved-local-correct-model',{path:'/v1/messages',body:basic}],
 ['wrong-path',{path:'/v1/models',body:basic}],
 ['other-model',{path:'/v1/messages',body:{...basic,model:'other'}}],
 ['other-effort',{path:'/v1/messages',body:{...basic,output_config:{effort:'low'}}}],
 ['new-field',{path:'/v1/messages',body:{...basic,extra:true}}],
 ['unknown-qualification-envelope',{path:'/v1/messages',body:{...basic,tools:[{name:'wy_probe_status'}]},expectedEnvelope:{source:'qualification-only'}}],
 ['empty-fake-catalog-does-not-grant',{path:'/v1/messages',body:basic,assertOwnerScope:()=>true,expectedEnvelope:{source:'offline-test'},current:{catalog:{source:'offline-test',tools:[]}}}],
];
for(const [name,arg] of cases){
 const v=checkB050ReaderRequest(arg);assert.equal(v.ok,false,name);assert.equal(v.localResponseAllowed,false,name);assert.equal(v.forwardAllowed,false,name);
}
console.log(JSON.stringify({scope:'offline deny checks only; no actual authority fixture or native execution',checks:cases.map(x=>x[0]),passed:cases.length,policyFacts,externalRequests:0,nativeProcesses:0,appRuns:0,qualificationProofs:0},null,2));
