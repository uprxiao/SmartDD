import assert from 'node:assert/strict';

export const attemptObservationSql=`SELECT a.id,a.node_key,a.state,a.member_id,a.member_revision_id,a.input_digest,a.inputs_json,a.created_at,a.ordinal,
  a.request_key,a.settled_at,a.delegation_id,a.agent_attempt_id,a.source_task_id,a.source_run_id,a.source_turn_id,h.id AS handoff_id,
  a.agent_task_id,a.agent_run_id AS recorded_agent_run_id,a.agent_turn_id AS recorded_agent_turn_id,
  delegated.child_turn_id AS m14_original_turn_id,d.delegation_id AS m14_original_delegation_id,
  t.turn_id AS observed_turn_id,r.run_id AS observed_run_id,t.native_turn_id,t.started_at,t.ended_at,t.status AS turn_status,
  r.binding_id,b.native_id AS native_session,r.pid AS native_pid,r.process_started_at AS native_birth,r.ended_at AS run_ended_at,
  ad.id AS admission_id,ad.run_id AS admission_run_id,ad.state AS admission_state,ad.claimed_at,ad.released_at,
  w.workspace_id,w.path,w.repo_root,w.branch,w.base_commit,w.state AS workspace_state
  FROM bot_execution_attempts a
  LEFT JOIN agent_delegations d ON d.delegation_id=a.delegation_id AND d.child_task_id=a.agent_task_id
    AND d.parent_task_id=a.source_task_id AND d.request_key=a.request_key AND json_extract(d.target_json,'$.managed')=1
  LEFT JOIN agent_delegation_attempts delegated ON delegated.delegation_id=d.delegation_id AND delegated.attempt_id=a.agent_attempt_id
  LEFT JOIN agent_turns t ON t.task_id=a.agent_task_id AND t.turn_id=coalesce(a.agent_turn_id,delegated.child_turn_id)
    AND (delegated.child_turn_id IS NULL OR delegated.child_turn_id=t.turn_id)
  LEFT JOIN capability_runs r ON r.task_id=a.agent_task_id AND r.run_id=t.run_id AND (a.agent_run_id IS NULL OR a.agent_run_id=r.run_id)
  LEFT JOIN bot_admissions ad ON ad.attempt_id=a.id AND ad.work_run_id=a.work_run_id AND ad.work_id=a.work_id AND ad.member_id=a.member_id
    AND ad.task_id=a.agent_task_id AND ad.turn_id=t.turn_id
  LEFT JOIN agent_bindings b ON b.binding_id=r.binding_id AND b.task_id=a.agent_task_id
  LEFT JOIN bot_handoffs h ON h.attempt_id=a.id
  LEFT JOIN agent_workspaces w ON w.child_task_id=a.agent_task_id AND w.kind='git_worktree' AND w.state='ready'
  WHERE a.work_run_id='RUN_ID' ORDER BY a.created_at,a.id`;

export function exactAttemptObservation(row){
 const {recorded_agent_run_id:recordedRun,recorded_agent_turn_id:recordedTurn,m14_original_turn_id:originalChildTurn,
   m14_original_delegation_id:originalDelegation,observed_turn_id:actualTurn,observed_run_id:actualRun,
   admission_run_id:admissionRun,...actual}=row;
 if(recordedRun&&actualRun)assert.equal(recordedRun,actualRun);
 if(recordedTurn&&actualTurn)assert.equal(recordedTurn,actualTurn);
 const fromOriginal=recordedTurn===actualTurn&&!!recordedTurn;
 const fromM14=!!originalChildTurn&&originalChildTurn===actualTurn&&!!originalDelegation&&actual.delegation_id===originalDelegation&&!!actual.agent_attempt_id;
 const sameRun=!!actualRun&&actualRun===admissionRun&&!!actual.admission_id;
 const witnessed=!!actualTurn&&(fromOriginal||fromM14)&&sameRun;
 const effective={...actual,recorded_agent_run_id:recordedRun,recorded_agent_turn_id:recordedTurn,
  agent_run_id:witnessed?actualRun:recordedRun,agent_turn_id:witnessed?actualTurn:recordedTurn,
  turnObservation:witnessed?(recordedRun&&recordedTurn?'work-attempt':'original-m14-delegation-admission'):null};
 // An accepted or never-issued turn is a durable identity but supplies no
 // native claim. A conflicting run or a different owner must not donate one.
 if(!witnessed){
   for(const field of ['native_turn_id','started_at','ended_at','turn_status','binding_id','native_session','native_pid','native_birth','run_ended_at'])
     effective[field]=null;
 }
 return effective;
}

export function exactAttemptRows(rows){
 assert.equal(new Set(rows.map(row=>row.id)).size,rows.length,'ambiguous original attempts or resource registration');
 return rows.map(exactAttemptObservation);
}
