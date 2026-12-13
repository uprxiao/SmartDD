import {noIntegrationEffect,waitForStage} from './stage.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const prior=JSON.parse(readFileSync(new URL('previous-terminal.json',import.meta.url)));
assert(noIntegrationEffect(prior,'integrate-first'));
const running=structuredClone(prior);running.attempts.at(-1).state='active';
assert(!noIntegrationEffect(running,'integrate-first'));
const receipt=structuredClone(prior);
receipt.journal.push({kind:'git-integration-applied',causation_id:prior.attempts.at(-1).id});
assert(!noIntegrationEffect(receipt,'integrate-first'));
const saved=[];
const controls={until:async(read,done,label,ms,reject)=>{const s=await read();if(reject(s))throw Error('blocked');assert(done(s));return s},
  save:(name,value)=>saved.push(name),attempt:(s,k)=>s.attempts.find(r=>r.node_key===k),
  version:(s,k)=>s.versions.find(r=>r.node_key===k),integrationReview:(s,k)=>s.reviews.find(r=>r.target_version_id===s.versions.find(v=>v.node_key===k)?.id)};
const red={...prior,reviews:[{verdict:'PASS',target_version_id:prior.versions.find(r=>r.node_key==='first').id}]};
await assert.rejects(waitForStage({...controls,read:async()=>red},'first'),/blocked/);
assert.deepEqual(saved,['stopped-integration-no-effect-integrate-first']);
saved.length=0;
for(const part of ['first','second']){
 const nodes=[part,'review-'+part,'integrate-'+part,'review-integrate-'+part];
 const views=nodes.map((node_key,id)=>({id,node_key}));
 const snapshot={attempts:views,versions:views,reviews:[{verdict:'PASS',target_version_id:0},{verdict:'PASS',target_version_id:2}],journal:[]};
 assert.equal(await waitForStage({...controls,read:async()=>snapshot},part),snapshot);
}
assert.equal(saved.length,8);
console.log(JSON.stringify({actualReleasedNoIntegrationStopped:true,runningStopped:false,appliedStopped:false,syntheticOnly:saved}));
