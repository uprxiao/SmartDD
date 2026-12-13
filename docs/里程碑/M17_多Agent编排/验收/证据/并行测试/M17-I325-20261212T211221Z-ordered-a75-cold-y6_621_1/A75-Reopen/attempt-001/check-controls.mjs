import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { assertActualPlan,frozenNativeScope } from './actual-plan-contract.mjs';
import { firstPreflightCard,preparedConfirmationCard,assertFirstPrepare,initialLabel,confirmLabel } from './first-launch.mjs';

const base='/private/tmp/willyou-verified-release-plan.yw7hdwh0/evidence/';
function evidence(name,digest){const bytes=readFileSync(base+name);assert.equal(createHash('sha256').update(bytes).digest('hex'),digest);return JSON.parse(bytes);}
const owner=evidence('owned-app-result.json','5bc2681684d6df728af65e06efee261caa3c4b3e6ba28819c6108c2d2493d0db');
const actual=evidence('actual-ordered-plan-before-confirming.json','6fcd8971c6de9aeb0023aadf1ffb0088b085a30de7b8fd8eca19480f91e166e7');
const confirmed=owner.steps.find(step=>step.name==='sample-1-confirmed').data;
const work={current_revision_id:confirmed.revision,requirement_digest:confirmed.requirementDigest};
const members=owner.steps.find(step=>step.name==='UI316 fresh seven-role configuration').data.members;
const plan=actual.plan;
const entry=(copy,id)=>copy.entries.find(e=>e.id===id);
assertActualPlan(plan,work,members);frozenNativeScope(plan);
const withoutEquivalentExtras=structuredClone(plan);
entry(withoutEquivalentExtras,'integrate-second').integration.sources.shift();
entry(withoutEquivalentExtras,'integrate-second').inputs=entry(withoutEquivalentExtras,'integrate-second').inputs.filter(i=>i.source?.node.itemId!=='integrate-first');
withoutEquivalentExtras.delivery=withoutEquivalentExtras.delivery.slice(-1);
assertActualPlan(withoutEquivalentExtras,work,members);
const changes=[
 ['omit exact child candidate',copy=>{entry(copy,'integrate-second').integration.sources.pop();}],
 ['invent unrelated integration artifact',copy=>{entry(copy,'integrate-second').integration.sources.unshift({node:{itemId:'other'},outputKey:'artifact'});}],
 ['remove current former integration from declared inputs only',copy=>{entry(copy,'integrate-second').inputs=entry(copy,'integrate-second').inputs.filter(i=>i.source?.node.itemId!=='integrate-first');}],
 ['swap actual first B2 reviewer',copy=>{entry(copy,'review-integrate-first').ownerInstanceId=members['first-reviewer'].id;}],
 ['remove first B2 prerequisite',copy=>{entry(copy,'second').dependsOn=entry(copy,'second').dependsOn.filter(ref=>ref.itemId!=='review-integrate-first');}],
 ['replace required B2 handoff',copy=>{entry(copy,'second').inputs=entry(copy,'second').inputs.filter(i=>i.source?.node.itemId!=='review-integrate-first');}],
 ['replace last release by companions only',copy=>{copy.delivery.pop();}],
 ['include unexpected review evidence as deliverable',copy=>{copy.delivery.push({node:{itemId:'review-second'},outputKey:'report'});}],
 ['duplicate original delivery',copy=>{copy.delivery.push(copy.delivery[0]);}],
 ['leak unapproved project path',copy=>{entry(copy,'second').access.paths.push({path:'user-notes.txt',operation:'write'});}],
];
for(const [label,change] of changes){const copy=structuredClone(plan);change(copy);assert.throws(()=>assertActualPlan(copy,work,members),label);}
const stage={history:[],links:[],controls:[{text:initialLabel,disabled:false}]};
assert(firstPreflightCard(stage));
assert.equal(firstPreflightCard({...stage,controls:[{text:initialLabel,disabled:true}]}),false);
for(const choice of ['按原拒绝收据重新预检','查询原收据',confirmLabel])assert.throws(()=>firstPreflightCard({...stage,controls:[{text:choice}]}));
assert.throws(()=>firstPreflightCard({...stage,history:['old']}));
const candidate={id:actual.validation.latest.id,digest:actual.validation.latest.plan_digest};
const preparation={prepareId:'one-new-private-prepare',clientRequestId:'first-private-key'};
const row={id:preparation.prepareId,key:preparation.clientRequestId,previous:null,plan:candidate.id,digest:candidate.digest};
assertFirstPrepare(row,preparation,candidate);
assert.throws(()=>assertFirstPrepare({...row,previous:'old'},preparation,candidate));
assert.throws(()=>assertFirstPrepare({...row,plan:'other'},preparation,candidate));
const confirmStage={...stage,links:[preparation.clientRequestId],controls:[{text:confirmLabel,disabled:false}]};
assert(preparedConfirmationCard(confirmStage,preparation));
assert.equal(preparedConfirmationCard({...confirmStage,links:['not-original']},preparation),false);
assert.throws(()=>preparedConfirmationCard({...confirmStage,controls:[{text:initialLabel}]},preparation));
console.log(JSON.stringify({actualOriginalV3:candidate.id,acceptedActualAndSingleOutputShape:2,planRejections:changes.map(x=>x[0]),firstPrepareAndConfirmationControls:12,appStarted:false},null,2));
