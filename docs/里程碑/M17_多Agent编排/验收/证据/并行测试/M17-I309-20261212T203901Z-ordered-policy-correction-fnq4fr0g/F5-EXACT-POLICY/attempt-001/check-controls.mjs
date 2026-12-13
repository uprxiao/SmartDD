import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { bundle } from './retained.mjs';
import { assertCorrectedHistory, assertOnlyPolicyCorrection, assertStrictPlan, frozenScope, invalidPolicies, oldPolicy, projectPolicyOnly } from './policy-contract.mjs';

const old='/private/tmp/willyou-ordered-plan-accepted-v7.0nhmstk7/evidence/owned-app-result.json';
const compact=readFileSync(old);
assert.equal(createHash('sha256').update(compact).digest('hex'),'e8987f521090f9ef9afcbac63166da410efd4b672a233fd62505c4123c5651d9');
const frozen=JSON.parse(compact);
const retained={...frozen.originalClosedWitness,oldLaunch:{id:'feba5c7c-948d-4fb6-8227-4f2e628aa961',receipt_id:frozen.steps.find(step=>step.name==='actual-software-preflight').data.receipt.id}};
const scope={work:retained.work,members:retained.config.members};
const original=retained.actualPlan;
const priorId=retained.priorPlan.id;
const runtime=frozenScope(bundle);
const candidate=projectPolicyOnly(original,priorId,'Offline control — only approved reviewer policy identifier');
assert.equal(invalidPolicies(original).length,2);
assert.throws(()=>runtime(original),/必要软件复核须由独立成员在受准私有范围/);
assert.deepEqual(assertStrictPlan(candidate,scope).missing,[]);
assert.equal(runtime(candidate).length,0);
assertOnlyPolicyCorrection(candidate,original,priorId);
const controls=[
 ['wrong policy still present on either exact reviewer', copy=>{copy.entries.find(x=>x.id==='review-first').access.policyRef=oldPolicy;}],
 ['author changes',copy=>{copy.entries.find(x=>x.id==='first').ownerInstanceId='other';}],
 ['business goal text changes',copy=>{copy.entries.find(x=>x.id==='first').goal+=' changed';}],
 ['changed prerequisites',copy=>{copy.entries.find(x=>x.id==='review-second').dependsOn=[];}],
 ['extra write path',copy=>{copy.entries.find(x=>x.id==='review-first').access.paths=[{path:'state.mjs',operation:'write'}];}],
 ['old approved delivery removed',copy=>{copy.delivery.pop();}],
 ['old output contract changes',copy=>{copy.entries.find(x=>x.id==='integrate-first').outputs[0].key='out';}],
 ['current confirmation changes',copy=>{copy.requirement.digest='0'.repeat(64);}],
 ['wrong base revision',copy=>{copy.baseRevisionId=retained.history[5].id;}],
];
for(const [label,alter] of controls){const copy=structuredClone(candidate);alter(copy);assert.throws(()=>assertOnlyPolicyCorrection(copy,original,priorId),label);}
const before=retained.history;
const turn='new-synthetic-turn';
const next={...structuredClone(before.at(-1)),id:'new-synthetic-plan',ordinal:8,source_turn_id:turn,base_revision_id:priorId};
const co=(rows)=>assertCorrectedHistory(rows,before,retained.work,retained.actor,turn);
assert.equal(co(before),null);
const after=[...before.slice(0,-1),{...before.at(-1),state:'superseded'},next];
assert.equal(co(after).id,next.id);
assert.throws(()=>co([...before,next]),'old V7 now should supersede on validation');
assert.throws(()=>co(after.map((row,index)=>index===0?{...row,diagnostics_json:'[]'}:row)),'original rejection lost');
assert.throws(()=>co([...after,{...next,id:'additional-copy',ordinal:9}]),'extra unexpected new revision');
assert.throws(()=>co([...after.slice(0,-1),{...next,source_turn_id:'unrelated'}]),'wrong actual source turn');
console.log(JSON.stringify({actualRejectedPlan:priorId,actualRejectedPrepare:retained.oldLaunch.id,actualRejectedReceipt:retained.oldLaunch.receipt_id,
 policyScopeControls:{actualRejected:1,correctedPass:1,forbiddenAmendmentsRejected:controls.map(control=>control[0])},historyControls:{positive:2,negative:4},appStarted:false},null,2));
