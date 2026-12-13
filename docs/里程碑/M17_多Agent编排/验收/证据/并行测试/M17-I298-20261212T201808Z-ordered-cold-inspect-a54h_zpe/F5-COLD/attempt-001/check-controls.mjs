import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {root,checkRetained} from './retained.mjs';
import {reviewContract,requireRepairOnly} from './plan-contract.mjs';
import {collectSettled,noteFor} from './continuation.mjs';
import {planShape} from '/private/tmp/willyou-a73-shared-path.l6ymtr50/scenario.mjs';

const real=checkRetained();
const scope={work:real.work,members:real.config.members};
const before=reviewContract(real.actualPlan,scope);
assert.equal(before.missing.length,5);
assert.deepEqual(before.acceptedVariants,[
 'first → integrate-first is transitively enforced',
 'second → integrate-second is transitively enforced',
 'Same-work approved companion outputs may accompany the final integrated delivery',
]);
const changes=structuredClone(real.actualPlan); // Never emitted or sent to the live driver.
const task=(doc,id)=>doc.entries.find(entry=>entry.id===id);
for(const [integrate,author] of [['integrate-first','first'],['integrate-second','second']]){
 const node=task(changes,integrate);
 node.integration={outputKey:'integrated',sources:[{node:{itemId:author},outputKey:'implementation'}]};
 Object.assign(node.outputs[0],{artifactType:'implementation',template:{kind:'implementation',version:1}});
}
task(changes,'second').inputs.find(i=>i.kind==='output').artifactType='implementation';
assert(requireRepairOnly(changes,real.actualPlan));
assert.deepEqual(reviewContract(changes,scope),{missing:[],acceptedVariants:before.acceptedVariants});
const extraEdge=structuredClone(changes);
task(extraEdge,'integrate-first').dependsOn.push({itemId:'first'});
assert.deepEqual(reviewContract(extraEdge,scope).missing,[]);
const rejected=[
 ['missing dedicated semantic flag',x=>delete task(x,'integrate-first').integration],
 ['old field label still not an implementation',x=>task(x,'integrate-first').outputs[0].template.kind='integration'],
 ['no review predecessor',x=>task(x,'integrate-first').dependsOn=[{itemId:'first'}]],
 ['old project instead of current integrated input',x=>task(x,'second').inputs.splice(1,1)],
 ['unapproved write',x=>task(x,'second').access.paths.push({path:'user-notes.txt',operation:'write'})],
 ['wrong Git integration source',x=>task(x,'integrate-first').integration.sources[0]={node:{itemId:'review-first'},outputKey:'report'}],
 ['reviewer no deterministic own report validation',x=>delete task(x,'review-second').validation[0].documentCheck],
 ['role replaced',x=>task(x,'review-second').ownerInstanceId=task(x,'second').ownerInstanceId],
 ['no final current integrated delivery',x=>x.delivery=x.delivery.filter(out=>out.node.itemId!=='integrate-second')],
 ['current confirmation superseded',x=>x.requirement.digest='1'.repeat(64)],
 ['old input version',x=>task(x,'second').inputs.find(i=>i.kind==='output').versionPolicy='historical'],
];
for(const [label,alter] of rejected){const invalid=structuredClone(changes);alter(invalid);assert(reviewContract(invalid,scope).missing.length,label);}
const message=noteFor('repair-integration',real.priorPlan.id,scope.work,planShape);
assert(message.includes(real.priorPlan.id)&&message.includes(scope.work.id)&&message.includes('output')===false&&message.includes('implementation'));
const newTurn='10000000-0000-4000-a000-000000000001';
const possible={...real.priorPlan,id:'10000000-0000-4000-a000-000000000002',ordinal:6,
 source_turn_id:newTurn,base_revision_id:real.priorPlan.id};
const turn={turn_id:newTurn,task_id:real.actor.task_id,run_id:possible.source_run_id,source_kind:'user',status:'completed',native_turn_id:'local-test-only'};
const admission={state:'released',member_id:real.actor.instance_id,task_id:real.actor.task_id,turn_id:newTurn};
const scenario=async(rows,who=real.actor.task_id)=>collectSettled({wait:async(read,complete)=>{
 const probe=await read();assert(complete(probe));return probe;
},read:async()=>({taskId:who,rows,turn,admission}),prior:real.history,work:real.work,actor:real.actor,turnId:newTurn,record:()=>{},stage:'repair-integration'});
assert.equal((await scenario([...real.history,possible])).latest.id,possible.id);
await assert.rejects(scenario([...real.history,possible],'other-task'));
await assert.rejects(scenario([...real.history.slice(1),possible]));
await assert.rejects(scenario([...real.history,{...possible,base_revision_id:'old unrelated revision'}]));
const proof={actualBefore:before,isolatedSemanticCorrectionAccepted:true,directOrTransitiveCompatible:true,rejectedContractCases:rejected.map(([name])=>name),
 continuationControls:4,containedOnlyInMemory:true,confirmedWorkReused:true,approvedOriginalHistoryRows:real.history.length,openedApp:false};
writeFileSync(join(root,'evidence/semantic-controls.json'),JSON.stringify(proof,null,2)+'\n',{mode:0o600});
console.log(JSON.stringify(proof));
