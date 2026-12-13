import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stopOnIntegratedPolicy } from './observe-policy.mjs';
import { requireRepairOnly, reviewContract } from '/private/tmp/willyou-ordered-cold-inspect.a54h_zpe/plan-contract.mjs';

const root=dirname(fileURLToPath(import.meta.url));
const actual=JSON.parse(readFileSync(join(root,'closed-v7-projection.json')));
const prior=JSON.parse(readFileSync('/private/tmp/willyou-ordered-cold-inspect.a54h_zpe/evidence/owned-app-result.json')).originalClosedWitness;
const context={work:prior.work,members:prior.config.members};
assert.deepEqual(reviewContract(actual.actualPlan,context).missing,[]);
assert(requireRepairOnly(actual.actualPlan,prior.actualPlan));
const planControls=[[
  'same Plan still needs actual dependent version', 'second', task=>{task.inputs=task.inputs.filter(input=>input.source?.node.itemId!=='integrate-first');},
],['same Plan still needs structured integration source','integrate-first',task=>{delete task.integration;}],
  ['same Plan still needs original reviewer', 'review-first',task=>{task.ownerInstanceId='01111111-0000-4000-8000-000000000001';}]];
for (const [label,key,edit] of planControls) {
  const copy=structuredClone(actual.actualPlan);
  edit(copy.entries.find(entry=>entry.id===key));
  assert(reviewContract(copy,context).missing.length,label);
}
const scope={projectId:'sample-project',teamId:'sample-team',workId:'sample-work',workRunId:'sample-run'};
const artifact={node_key:'integrate-first',id:'integration-v1',artifact_id:'artifact',digest:'a'.repeat(64),ordinal:1,current_version_id:'integration-v1',git:{commitSha:'a'.repeat(40)},attempt_id:'original-attempt'};
const attempt={id:'original-attempt',state:'completed',admission_state:'released',ended_at:'fixture-time'};
const snapshot={versions:[artifact],attempts:[attempt],journal:[]};
const policy={key:'ordinary-bug-policy',status:'BLOCKED',applicability:'unknown',reason:'当前变更事实缺证，不能推断为普通 Bug 豁免'};
const validation=['self','author-self-test:integrated'].map(key=>({key,status:'PASS',evidenceIds:['fixture-proof']}));
const quality={state:'BLOCKED',gates:[policy],validation};
const observed=[];
const run=(data,state)=>stopOnIntegratedPolicy({scope,snapshot:data,inspect:(name,input)=>{
  assert.equal(name,'botExecution.artifactQuality');assert.deepEqual(input,{scope,ref:{artifactId:artifact.artifact_id,versionId:artifact.id,digest:artifact.digest,ordinal:artifact.ordinal}});
  return state;
},save:(...args)=>observed.push(['save',...args]),shot:()=>observed.push(['shot']),milestone:()=>observed.push(['milestone'])});
await assert.rejects(run(snapshot,quality),/ordinary-bug-policy is BLOCKED/);
assert.deepEqual(observed.map(call=>call[0]),['save','milestone','shot']);
assert.equal(observed[0][2].earlyIssue,false);
observed.length=0;
const issued={...snapshot,attempts:[attempt,{id:'second',node_key:'second',native_turn_id:'fixture-actual'}]};
await assert.rejects(run(issued,quality),/Downstream actual issue/);
assert.equal(observed[0][2].earlyIssue,true);
observed.length=0;
for (const [data,state] of [[snapshot,{...quality,state:'WAITING'}],
 [snapshot,{...quality,gates:[{...policy,reason:'different gate'}]}],
 [snapshot,{...quality,validation:validation.slice(1)}],
 [{...snapshot,attempts:[{...attempt,admission_state:'claimed'}]},quality],
 [{...snapshot,versions:[{...artifact,current_version_id:'other'}]},quality]]) assert.equal(await run(data,state),false);
assert.deepEqual(observed,[]);
console.log(JSON.stringify({actualPlan:'2789831d-51d2-4575-99bd-19b2171f7e97',actualPriorRepairOnlyPassed:true,liveOperations:0,actualPlanMutationNegatives:planControls.map(row=>row[0]),syntheticPolicyControls:{trueBlocker:1,earlyDispatchFailure:1,noMisclassification:5},AppStarted:false,portOperations:0},null,2));
