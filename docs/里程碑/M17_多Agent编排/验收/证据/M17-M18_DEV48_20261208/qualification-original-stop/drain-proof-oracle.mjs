import assert from 'node:assert/strict';
import {digest,same,audit} from './original-scope.mjs';
/** Reconstruct actual release-time physical host proof facts; the raw M14 terminal
 * digest and the admission's composite drain digest are distinct. The later
 * normal App quit's stopped row is not substituted for the original release-time
 * active/idle native Run. */
export function proveDrain({admission,term,resource,drain,releaseEvent,runLifecycle,runAtObservation}){
 assert.equal(admission.state,'released');assert.equal(admission.run_id,term.runId);assert.equal(admission.turn_id,term.turnId);assert.equal(admission.task_id,term.taskId);
 assert.equal(digest(resource),admission.resource_proof_digest);assert.equal(digest(drain),admission.drain_proof_digest);
 assert.equal(drain.originalReceiptId,term.receiptId);assert(drain.nativeSafe&&drain.descendantsSafe&&drain.businessSafe&&drain.admissionFrozen&&drain.actualQueueReleased);
 assert.equal(releaseEvent.event_type,'bot.admission.released');assert.equal(releaseEvent.payload.admissionId,admission.id);assert.equal(releaseEvent.payload.actualDrainReceiptId,term.receiptId);assert(releaseEvent.seq>term.eventSeq);
 const active=runLifecycle.find(e=>e.event_type==='run.active'&&e.runId===term.runId);
 assert(active&&active.seq<term.eventSeq);
 const ending=runLifecycle.find(e=>e.event_type==='run.ended'&&e.runId===term.runId);
 let originalRun;
 if(ending&&ending.seq<releaseEvent.seq){
   assert(['stopped','failed'].includes(ending.runState));assert.equal(runAtObservation.run_id,term.runId);assert.equal(runAtObservation.state,ending.runState);assert(runAtObservation.ended_at);
   originalRun={run_id:term.runId,state:ending.runState,ended_at:runAtObservation.ended_at};
 }else{
   assert(!ending||ending.seq>releaseEvent.seq);
   originalRun={run_id:term.runId,state:'active',ended_at:null};
 }
 const computed=digest({terminal:term.digest,admission:admission.id,resource,actual:[originalRun],none:false});
 assert.equal(drain.originalDigest,computed,'Actual production composite drain digest mismatch');
 return {receiptId:term.receiptId,terminalDigest:term.digest,compositeDigest:computed,originalRun,releaseEvent:releaseEvent.seq,resourceDigest:admission.resource_proof_digest,drainDigest:admission.drain_proof_digest};
}
export function preflightDrain(){
 const p=audit.preparation,a=p.actualAdmission,events=a.lifecycleEvents;
 const releaseEvent={...events.find(e=>e.event_type==='bot.admission.released'),payload:{admissionId:a.id,actualDrainReceiptId:p.terminal.receiptId}};
 const input={admission:a,term:p.terminal,resource:a.resource,drain:a.drain,releaseEvent,runLifecycle:events,runAtObservation:p.nativeRun};
 const positive=proveDrain(input);assert.equal(positive.compositeDigest,a.exactCompositeDigest);assert.notEqual(positive.compositeDigest,positive.terminalDigest);
 let declinedRaw=false;try{proveDrain({...input,drain:{...a.drain,originalDigest:p.terminal.digest},admission:{...a,drain_proof_digest:digest({...a.drain,originalDigest:p.terminal.digest})}});}catch{declinedRaw=true;}
 let declinedDifferent=false;try{proveDrain({...input,releaseEvent:{...releaseEvent,payload:{...releaseEvent.payload,actualDrainReceiptId:'other-original-turn'}}});}catch{declinedDifferent=true;}
 assert(declinedRaw&&declinedDifferent);
 return {positiveActualPriorComposite:positive,rawTerminalSubstitutionRejected:declinedRaw,differentOriginalReceiptRejected:declinedDifferent,actualPriorOriginalDataOnly:true,noApp:true,noProvider:true};
}
