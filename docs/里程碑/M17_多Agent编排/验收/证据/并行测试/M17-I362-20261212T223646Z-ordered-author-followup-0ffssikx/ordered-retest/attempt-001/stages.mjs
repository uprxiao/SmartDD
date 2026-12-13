import assert from 'node:assert/strict';

const terminalTurn=new Set(['completed','failed','canceled','cancelled','interrupted']);
const deniedAttempt=new Set(['failed','cancelled','canceled','blocked']);
const phases=['first','review-first','integrate-first','review-integrate-first','second-claim','second','review-second','integrate-second','review-integrate-second','delivery'];
const at=(snapshot,node)=>snapshot.attempts.findLast(entry=>entry.node_key===node);
const effect=(snapshot,row,kind)=>snapshot.journal.find(e=>e.kind===kind&&e.causation_id===row?.id);

export class PhaseTerminal extends Error {
 constructor(details){
   super('Original A021 '+details.node+' paused or ended with '+details.classification);
   this.details=details;
 }
}

export function identifyTerminal(snapshot,phase){
 assert(phases.includes(phase));
 const key=phase==='second-claim'?'second':phase;
 if(phase==='delivery')return ['failed','cancelled','canceled'].includes(snapshot.workState)?
   {node:'delivery',classification:'exact-work-terminal',state:snapshot.workState}:null;
 const row=at(snapshot,key);
 if(!row)return null;
 const nodeState=snapshot.nodes.find(entry=>entry.node_key===key)?.state;
 const attempts=snapshot.attempts.filter(entry=>entry.node_key===key);
 const review=snapshot.reviews.findLast(entry=>entry.attempt_id===row.id);
 const output=snapshot.versions.find(entry=>entry.node_key===key&&entry.current_version_id===entry.id&&entry.attempt_id===row.id);
 const terminal=effect(snapshot,row,'native-terminal-verified')??effect(snapshot,row,'native-not-issued-terminal-verified');
 const active=row.agent_turn_id&&(!row.ended_at&&!terminalTurn.has(row.turn_status));
 const startIntent=effect(snapshot,row,'native-dispatch-intent');
 const data={node:key,attemptId:row.id,attemptOrdinal:row.ordinal,attemptState:row.state,requestKey:row.request_key,
  taskId:row.agent_task_id,turnId:row.agent_turn_id,turnState:row.turn_status,nativeTurnId:row.native_turn_id,
  nodeState,admissionState:row.admission_state,settledAt:row.settled_at,nativeIntent:startIntent?.id??null,
  terminalEvent:terminal?.id??null,originalReview:review?.id??null,originalVersion:output?.id??null,
  previousAttempts:attempts.length-1,lastEvent:snapshot.journal.at(-1)?.seq??null};
 // Unknown means hosts cannot assert business outcome. Its state is preserved
 // on the original attempt, whether or not an actual issued child is known.
 if(row.state==='unknown'&&!active)return {...data,classification:'original-attempt-unknown'};
 if(active)return null;
 if(deniedAttempt.has(row.state)&&(row.settled_at||row.ended_at||terminal))
  return {...data,classification:'original-attempt-terminal-denial'};
 if(row.state==='completed'&&row.admission_state==='released'&&row.ended_at){
  if(review&&['FAIL','BLOCKED'].includes(review.verdict)&&['blocked','failed','waiting-gate'].includes(nodeState))
   return {...data,classification:'original-independent-rejection'};
  if(!output&&(nodeState==='blocked'||terminal?.payload?.actualTurn?.status==='completed')&&!effect(snapshot,row,'git-integration-applied'))
   return {...data,classification:'original-attempt-terminal-without-required-output'};
 }
 return null;
}

export async function observeStep({until,read,save},stage,complete,ms=420000){
 const started=Date.now();
 let latest;
 try{
   return await until(async()=>{
     const snapshot=await read();
     if(!snapshot)return null;
     latest=snapshot;
     if(complete(snapshot))return snapshot;
     const terminal=identifyTerminal(snapshot,stage);
     if(terminal){
       save('stopped-'+stage,{...terminal,elapsedMs:Date.now()-started,resendIssued:false},'wx');
       throw new PhaseTerminal(terminal);
     }
     return null;
   },Boolean,'original phase '+stage,ms);
 }catch(error){
   if(!(error instanceof PhaseTerminal)){
     save('observation-stopped-'+stage,{stage,elapsedMs:Date.now()-started,
       state:latest?.workState??null,attempt:latest?at(latest,stage==='second-claim'?'second':stage):null,
       lastEvent:latest?.journal.at(-1)?.seq??null,message:error.message,inputAfterObservation:false});
   }
   throw error;
 }
}

export async function waitForStage(surface,part){
 assert(['first','second'].includes(part));
 const {save,attempt,version,integrationReview}=surface;
 const integration='integrate-'+part;
 const order=[
  [part,s=>(surface.authorComplete?.(s,part)??!!version(s,part))],
  ['review-'+part,s=>{
    const author=version(s,part),review=attempt(s,'review-'+part);
    return !!author&&review?.admission_state==='released'&&review?.state==='completed'&&
      s.reviews.some(row=>row.attempt_id===review.id&&row.target_version_id===author.id&&row.target_digest===author.digest&&row.verdict==='PASS');
  }],
  [integration,s=>!!version(s,integration)],
  ['review-'+integration,s=>!!integrationReview(s,integration)],
 ];
 let final;
 for(const [node,done] of order){
   final=await observeStep(surface,node,done);
   surface.stageObserved?.(final,node);
   save('progress-'+node,{observedAt:new Date().toISOString(),node,attempt:attempt(final,node)?.id,
     version:version(final,node)?.id,reviewReceipts:final.reviews.map(row=>row.id),lastEvent:final.journal.at(-1)?.seq},'wx');
 }
 return final;
}

// A retained unknown row can coexist with a normal process shutdown only
// when its original turn is absent or physically drained. Never alter it.
export function closeableTurns({turns,active,queued},allowedPrior,stop){
 assert(Array.isArray(turns)&&Array.isArray(active)&&Array.isArray(queued));
 if(active.some(run=>run.state!=='active'||!(run.pid>1)))return false;
 if(queued.some(row=>!allowedPrior.includes(row.turn_id)))return false;
 return turns.every(turn=>{
  if(allowedPrior.includes(turn.turn_id)&&turn.status==='accepted'&&turn.source_kind==='notification'&&!turn.run_id&&!turn.native_turn_id&&!turn.started_at)return true;
  if(stop?.classification!=='original-attempt-unknown'||!stop.turnId||stop.turnId!==turn.turn_id)return false;
  return turn.status==='unknown'&&turn.ended_at!==null&&turn.ended_at!==undefined&&
    (!turn.run_id||turn.run_ended_at!==null&&turn.run_ended_at!==undefined)&&!active.some(run=>run.run_id===turn.run_id);
 });
}
