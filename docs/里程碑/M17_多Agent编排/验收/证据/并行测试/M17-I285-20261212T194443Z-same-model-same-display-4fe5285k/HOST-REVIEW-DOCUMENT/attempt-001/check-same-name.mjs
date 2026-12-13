import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {roleInputs,verifyRoster} from './same-name-live.mjs';
const keys=['L','A','A2','B','C','D','PM'];
const ids=Object.fromEntries([...keys,'teamId','projectId','groupId'].map(k=>[k,randomUUID()]));
const q={target:{model:'synthetic',effort:'high',profileId:randomUUID()}};
const common=randomUUID();
const t={id:ids.teamId,projectId:ids.projectId,groupId:ids.groupId,leadInstanceId:ids.L,ruleRevision:{id:randomUUID()},members:keys.map(key=>({
 id:ids[key],state:'active',templateId:['A','A2'].includes(key)?common:randomUUID(),
 revision:{id:randomUUID(),review:{kind:'required',reviewerInstanceId:ids[({A:'B',B:'C',C:'D'})[key]]},
 config:{model:structuredClone(q.target),roleKeys:[key==='B'?'reviewer':'author'],name:'same',soul:roleInputs[key]}}
}))};
assert.equal(verifyRoster(t,ids,q),t.ruleRevision.id);
const mutations=[x=>x[1].revision.review.reviewerInstanceId=ids.A2,x=>x[3].revision.config.name='other',x=>x[1].revision.config.roleKeys=['reviewer'],x=>x[3].revision.config.roleKeys=['author'],x=>x[3].revision.config.model.effort='low',x=>x[3].revision.id=x[1].revision.id,x=>x[3].id=ids.A,x=>x[3].revision.review.reviewerInstanceId=ids.L];
for(const mutate of mutations){const sample=structuredClone(t);mutate(sample.members);assert.throws(()=>verifyRoster(sample,ids,q));}
console.log(JSON.stringify({controlled:true,positive:1,rejected:mutations.length,appOpened:false}));
