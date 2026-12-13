import assert from 'node:assert/strict';

export const monitoredAuthors=['first','second'];
const gitEffects=new Set(['native-git-author-effect-issued','native-git-author-effect-observed']);
const coordinationEvents=new Set(['native-dispatch-intent','native-git-registration-prepared','native-git-registration-done',
 'native-terminal-verified','native-not-issued-terminal-verified','member-admission-released']);

function isFor(row,event,artifact){
 if(event.authority!=='host')return false;
 const {kind,payload,causation_id:id}=event;
 if(kind==='member-admission-released')return !!row.admission_id&&id===row.admission_id;
 if(coordinationEvents.has(kind))return id===row.id;
 if(gitEffects.has(kind))return id===row.id&&payload.taskId===row.agent_task_id&&payload.turnId===row.agent_turn_id&&payload.runId===row.agent_run_id;
 if(kind==='artifact-version-submitted')return payload.attemptId===row.id&&artifact?.id===id;
 if(kind==='software-verification-started')return payload.input?.attemptId===row.id&&payload.input.target?.versionId===artifact?.id;
 return false;
}

export function collectAuthorCheckpoints(snapshot,node){
 assert(monitoredAuthors.includes(node));
 const row=snapshot.attempts.findLast(r=>r.node_key===node);
 if(!row)return null;
 const artifact=snapshot.versions.find(v=>v.node_key===node&&v.current_version_id===v.id&&v.attempt_id===row.id);
 const selected=snapshot.journal.filter(event=>isFor(row,event,artifact));
 const software=new Set(selected.filter(event=>event.kind==='software-verification-started').map(event=>event.id));
 const receipts=snapshot.journal.filter(e=>selected.includes(e)||e.authority==='host'&&e.kind==='software-verification-finished'&&software.has(e.causation_id));
 const safeRelease=receipts.find(e=>e.kind==='member-admission-released');
 const terminal=receipts.find(e=>e.kind==='native-terminal-verified');
 const sealedFacts=artifact?{id:artifact.id,digest:artifact.digest,git:artifact.git,attemptId:artifact.attempt_id}:null;
 return {node,attempt:row,artifact:sealedFacts,hostReceipts:receipts,
  exactHostTerminal:!!terminal&&terminal.payload.actualTurn?.turn_id===row.agent_turn_id&&terminal.payload.actualTurn?.run_id===row.agent_run_id,
  resourceReleased:!!safeRelease&&row.admission_state==='released',
  lastEvent:snapshot.journal.at(-1)?.seq??null};
}

export function makeAuthorRecorder(save){
 const checkpoints=new Map();
 return snapshot=>{
   for(const node of monitoredAuthors){
     const found=collectAuthorCheckpoints(snapshot,node);
     if(!found)continue;
     const previous=checkpoints.get(node);
     const seen=JSON.stringify([found.attempt.id,found.attempt.state,found.attempt.turn_status,found.attempt.native_turn_id,
       found.attempt.admission_state,found.artifact?.id,found.hostReceipts.map(r=>r.id)]);
     if(previous?.seen===seen)continue;
     const index=(previous?.index??0)+1;
     save('author-'+node+'-step-'+String(index).padStart(3,'0'),{observedAt:new Date().toISOString(),...found},'wx');
     checkpoints.set(node,{seen,index});
   }
 };
}
