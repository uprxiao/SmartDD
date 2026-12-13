import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { bindA77,validateTarget,candidateRoot } from './package-binding.mjs';
import { fixture,offlineIds,planFor,roles } from './scenario.mjs';
import { assertActualPlan,frozenNativeScope } from './actual-plan-contract.mjs';
import { closeableTurns,identifyTerminal,observeStep,PhaseTerminal,waitForStage } from './stages.mjs';

const fake=(node,state,fields={})=>({id:randomUUID(),node_key:node,state,ordinal:1,request_key:randomUUID(),...fields});
const caseOf=(a,fields={})=>({attempts:[a],nodes:[{node_key:a.node_key,state:'blocked'}],journal:[],
  versions:[],reviews:[],workState:'running',...fields});
const c=fake('second','unknown',{agent_turn_id:null,start_at:null});
const cUnknown=caseOf(c,{journal:[{id:'original-intent',kind:'native-dispatch-intent',causation_id:c.id,seq:108}]});
assert.deepEqual(identifyTerminal(cUnknown,'second-claim')?.nativeIntent,'original-intent');
const Cstop=identifyTerminal(cUnknown,'second-claim');
assert.equal(Cstop.classification,'original-attempt-unknown');
const unsettled=fake('second','unknown',{agent_turn_id:randomUUID(),turn_status:'started',ended_at:null});
assert.equal(identifyTerminal(caseOf(unsettled),'second-claim'),null);
const cNoEffect=fake('second','completed',{admission_state:'released',ended_at:'2026-12-12T22:00:00Z',turn_status:'completed'});
assert.equal(identifyTerminal(caseOf(cNoEffect),'second')?.classification,'original-attempt-terminal-without-required-output');
assert.equal(identifyTerminal(caseOf(cNoEffect,{nodes:[{node_key:'second',state:'waiting-gate'}]}),'second'),null);
const b=fake('review-first','completed',{admission_state:'released',ended_at:'2026-12-12T22:00:00Z',turn_status:'completed'});
assert.equal(identifyTerminal(caseOf(b,{reviews:[{id:'original-fail',attempt_id:b.id,verdict:'FAIL'}]}),'review-first')?.classification,'original-independent-rejection');
assert.equal(identifyTerminal(caseOf(b,{workState:'failed'}),'delivery')?.classification,'exact-work-terminal');
assert.equal(identifyTerminal(caseOf(b,{workState:'waiting'}),'delivery'),null);

const turn={turn_id:randomUUID(),run_id:randomUUID(),status:'unknown',ended_at:'terminal',
 run_ended_at:'closed',native_turn_id:'retained native'};
const passive={...Cstop,turnId:turn.turn_id};
assert(closeableTurns({active:[],queued:[],turns:[turn]},[],passive));
assert(closeableTurns({active:[],queued:[],turns:[]},[],Cstop));
assert(!closeableTurns({active:[],queued:[],turns:[turn]},[],null));
assert(!closeableTurns({active:[],queued:[],turns:[{...turn,ended_at:null}]},[],passive));
assert(!closeableTurns({active:[{run_id:turn.run_id,state:'active',pid:123}],queued:[],turns:[turn]},[],passive));
assert(!closeableTurns({active:[],queued:[{turn_id:randomUUID(),state:'claimed'}],turns:[]},[],Cstop));
assert(!closeableTurns({active:[],queued:[],turns:[{...turn,turn_id:randomUUID()}]},[],passive));
assert(!closeableTurns({active:[],queued:[],turns:[{...turn,status:'accepted'}]},[],passive));
const baseline={turn_id:randomUUID(),status:'accepted',source_kind:'notification',run_id:null,native_turn_id:null,started_at:null};
assert(closeableTurns({turns:[baseline],queued:[{turn_id:baseline.turn_id,state:'queued'}],active:[]},[baseline.turn_id],null));
assert(!closeableTurns({turns:[{...baseline,run_id:randomUUID()}],queued:[],active:[]},[baseline.turn_id],null));

function later(){
 let count=0;
 const receipts=[];
 const snapshots=[caseOf(unsettled),cUnknown];
 const until=async(read,judge)=>{for(;;){const value=await read();if(judge(value))return value;}};
 return {receipts,surface:{until,read:()=>snapshots[count++],save:(name,body)=>receipts.push({name,body})},
  observed:()=>count};
}
const delayed=later();
await assert.rejects(observeStep(delayed.surface,'second-claim',()=>false),error=>{
 assert(error instanceof PhaseTerminal);
 assert.equal(error.details.attemptId,c.id);
 return true;
});
assert.equal(delayed.observed(),2);
assert.deepEqual(delayed.receipts.map(row=>[row.name,row.body.resendIssued]),[['stopped-second-claim',false]]);
const noInput=[];
await assert.rejects(observeStep({until:async()=>{throw Error('Synthetic observer deadline');},read:()=>null,
 save:(name,body)=>noInput.push({name,body})},'delivery',()=>false),/deadline/);
assert.equal(noInput[0].body.inputAfterObservation,false);
assert.equal(noInput[0].name,'observation-stopped-delivery');

const members=Object.fromEntries(roles.map(role=>[role,{id:offlineIds[role]}]));
const work={current_revision_id:offlineIds.revision,digest:offlineIds.requirementDigest,requirement_digest:offlineIds.requirementDigest};
const fresh=()=>planFor(offlineIds);
assertActualPlan(fresh(),work,members);
const all=fresh();
const by=id=>all.entries.find(task=>task.id===id);
by('integrate-second').dependsOn.push({itemId:'integrate-first'});
by('integrate-second').inputs.push({kind:'output',source:{node:{itemId:'integrate-first'},outputKey:'integrated'},artifactType:'implementation',versionPolicy:'current'});
by('integrate-second').integration.sources.push({node:{itemId:'integrate-first'},outputKey:'integrated'});
for(const id of ['first','integrate-first','second']){
 const task=by(id),output=task.outputs[0];output.purpose='deliverable';
 all.delivery.push({node:{itemId:id},outputKey:output.key});
}
assert.equal(assertActualPlan(all,work,members).delivery.length,4);
frozenNativeScope(all,bindA77('--offline').source);
for(const mutate of [
 p=>p.entries.find(task=>task.id==='first').access.policyRef='',
 p=>p.entries.find(task=>task.id==='second').dependsOn=p.entries.find(task=>task.id==='second').dependsOn.filter(ref=>ref.itemId!=='review-integrate-first'),
 p=>p.entries.find(task=>task.id==='second').inputs=p.entries.find(task=>task.id==='second').inputs.filter(ref=>ref.source?.node.itemId!=='integrate-first'),
 p=>p.entries.find(task=>task.id==='review-integrate-first').access.policyRef='willyou-host-private-documents',
 p=>p.entries.find(task=>task.id==='review-integrate-first').validation[0].documentCheck=undefined,
 p=>p.entries.find(task=>task.id==='integrate-second').integration.sources=[{node:{itemId:'first'},outputKey:'implementation'}],
 p=>p.delivery=[{node:{itemId:'first'},outputKey:'implementation'}],
]){
 const bad=fresh();mutate(bad);assert.throws(()=>assertActualPlan(bad,work,members));
}
assert.equal(validateTarget(candidateRoot),candidateRoot);
assert.throws(()=>validateTarget('/private/tmp/willyou-reviewed-integration-build.qb5t2j_q'));
assert.throws(()=>bindA77('--live','not-a-valid-sha'));
assert.throws(()=>bindA77('--offline','f'.repeat(64)));
const base=bindA77('--offline').build;
console.log(JSON.stringify({phaseAndTerminalControls:8,originalUnknownRetainedWithoutReplay:true,
 closurePositive:3,closureNegative:7,phaseSaveControls:2,planPositive:2,planNegative:7,packagePathAndShaNegatives:3,
 sourceInputsSha256:base.sourceInputsSha256,newGitHead:fixture.head,appStarted:false,listenerOpened:false,providerCalls:0}));
