import {z} from 'zod';
import type {AgentStore} from '../agent/agent-store';
import type {DirectoryQueue} from '../agent/directory-queue';
import type {AttemptAuthority,ExecutionAttemptRow} from './attempt-service';
import type {BotAdmissionService} from './admission-service';
import {originalM14TurnTerminal} from './m14-budget-authority';
import {botCanonicalDigest} from './content-store';
import {botBudgetUsageProofSchema} from '@shared/bot-admission';

/** Historical host facts are not a native adapter qualification. Read the
 * exact already issued turn and its released, retained admission; never
 * infer a drain from the absence of a current process or a result card. */
export class M14AttemptLifecycleAuthority {
  constructor(private readonly store:AgentStore,private readonly queue:DirectoryQueue,private readonly admissions:BotAdmissionService){}
  private get db(){return this.store.sqlite;}
  private originalOwner(attempt:ExecutionAttemptRow,turn:{task_id:string;run_id:string|null;turn_id:string}){
    if(turn.task_id!==attempt.agent_task_id||attempt.agent_run_id!==null&&turn.run_id!==attempt.agent_run_id||attempt.agent_turn_id!==null&&turn.turn_id!==attempt.agent_turn_id)return false;
    if(attempt.delegation_id)return !!attempt.agent_attempt_id&&!!this.db.prepare(`
      SELECT 1 FROM agent_delegation_attempts a JOIN agent_delegations d ON d.delegation_id=a.delegation_id
      WHERE a.attempt_id=? AND a.delegation_id=? AND a.child_turn_id=? AND d.child_task_id=?`).get(attempt.agent_attempt_id,attempt.delegation_id,turn.turn_id,turn.task_id);
    return attempt.source_task_id===turn.task_id&&attempt.source_turn_id===turn.turn_id&&attempt.source_run_id===turn.run_id;
  }
  private releasedOriginal(attempt:ExecutionAttemptRow,turn:{task_id:string;run_id:string|null;turn_id:string},receiptId:string){
    const a=this.admissions.listForWork(attempt.work_id).find(v=>v.input.taskId===turn.task_id&&v.input.turnId===turn.turn_id&&v.runId===turn.run_id);
    if(!a||a.state!=='released'||a.input.memberId!==attempt.member_id||a.input.workRunId!==attempt.work_run_id||
      (attempt.delegation_id?a.input.attemptId!==attempt.id:a.input.attemptId!==null)||!a.resource||!a.drain||a.releasedAt===null||
      a.drain.originalReceiptId!==receiptId||!a.drain.nativeSafe||!a.drain.descendantsSafe||!a.drain.businessSafe||!a.drain.admissionFrozen||!a.drain.actualQueueReleased)return null;
    if(a.resource.actualQueueId){
      const q=this.queue.get(a.resource.actualQueueId);
      if(!q||q.task_id!==turn.task_id||q.state!=='released'||!this.db.prepare("SELECT 1 FROM agent_directory_queue WHERE queue_id=? AND ended_at IS NOT NULL").get(q.queue_id))return null;
    }
    const event=z.object({payload_json:z.string()}).optional().parse(this.db.prepare("SELECT payload_json FROM bot_work_events WHERE work_id=? AND kind='member-admission-released' AND authority='host' AND causation_id=? ORDER BY seq DESC LIMIT 1").get(attempt.work_id,a.id));
    return !!event&&botCanonicalDigest(JSON.parse(event.payload_json).drain)===botCanonicalDigest(a.drain)&&
      !!this.db.prepare("SELECT 1 FROM agent_events WHERE task_id=? AND event_type='bot.admission.released' AND json_extract(payload,'$.admissionId')=? AND json_extract(payload,'$.actualDrainReceiptId')=?").get(turn.task_id,a.id,receiptId)?a:null;
  }
  terminal:AttemptAuthority['verifyTerminal']=(attempt,turn)=>{
    try{
      if(turn.task_id!==attempt.agent_task_id||turn.run_id!==attempt.agent_run_id||turn.turn_id!==attempt.agent_turn_id||
        !['completed','failed','canceled','interrupted'].includes(turn.status))return false;
      const terminal=originalM14TurnTerminal(this.store,turn.task_id,turn.turn_id);
      if(!terminal||terminal.turn.run_id!==turn.run_id||terminal.turn.status!==turn.status||!terminal.turn.native_turn_id||!terminal.turn.started_at)return false;
      return this.originalOwner(attempt,turn)&&!!this.releasedOriginal(attempt,turn,terminal.receiptId);
    }catch{return false;}
  };
  neverIssuedTerminal:NonNullable<AttemptAuthority['verifyNeverIssuedTerminal']>=(attempt,turn)=>{
    try{
      if(!attempt.delegation_id||attempt.agent_run_id!==null||turn.run_id!==null||!['failed','canceled'].includes(turn.status)||!this.originalOwner(attempt,turn))return false;
      const terminal=originalM14TurnTerminal(this.store,turn.task_id,turn.turn_id);
      if(!terminal||terminal.turn.status!==turn.status||terminal.turn.run_id!==null||terminal.turn.native_turn_id!==null||terminal.turn.started_at!==null)return false;
      const a=this.releasedOriginal(attempt,turn,terminal.receiptId);
      if(!a?.budgetOperationId||this.db.prepare("SELECT 1 FROM bot_work_events WHERE work_id=? AND kind='native-turn-issue-authorized' AND causation_id=?").get(attempt.work_id,a.id)||
        this.db.prepare("SELECT 1 FROM agent_events WHERE task_id=? AND event_type IN ('turn.dispatching','turn.started') AND json_extract(payload,'$.turnId')=?").get(turn.task_id,turn.turn_id)||
        this.db.prepare("SELECT 1 FROM bot_work_events WHERE work_id=? AND kind='budget-receipt-conflict' AND causation_id=?").get(attempt.work_id,a.budgetOperationId))return false;
      const budget=z.object({usage_json:z.string(),usage_digest:z.string(),settled_at:z.number().int()}).optional().parse(this.db.prepare(`
        SELECT usage_json,usage_digest,settled_at FROM bot_budget_operations WHERE id=? AND work_id=? AND work_run_id=? AND attempt_id=?
        AND task_id=? AND turn_id=? AND state='cancelled' AND issued_at IS NULL`).get(a.budgetOperationId,attempt.work_id,attempt.work_run_id,attempt.id,turn.task_id,turn.turn_id));
      if(!budget)return false;
      const usage=botBudgetUsageProofSchema.parse(JSON.parse(budget.usage_json));
      return usage.outcome==='not-issued'&&usage.originalReceiptId===terminal.receiptId&&usage.originalDigest===terminal.digest&&botCanonicalDigest(usage)===budget.usage_digest;
    }catch{return false;}
  };
  completed(row:ExecutionAttemptRow){
    if(row.state!=='completed'||row.settled_at===null||!row.terminal_json)return false;
    try{return this.terminal(row,z.object({task_id:z.string(),run_id:z.string(),turn_id:z.string(),status:z.literal('completed')}).parse(JSON.parse(row.terminal_json)));}catch{return false;}
  }
  authorizeBusinessRework:NonNullable<AttemptAuthority['authorizeReattempt']>=(row,reason)=>reason==='business-rework'&&this.completed(row);
  private originalResultNotified(row: ExecutionAttemptRow) {
    return !!this.db.prepare(`SELECT 1 FROM agent_delegation_attempts
      WHERE attempt_id=? AND delegation_id=? AND child_turn_id=? AND notified_at IS NOT NULL`)
      .get(row.agent_attempt_id, row.delegation_id, row.agent_turn_id);
  }
  authorizeVerificationRetry: NonNullable<AttemptAuthority['authorizeReattempt']> = (row, reason) =>
    reason === 'verification-retry' && !!row.delegation_id && !!row.agent_attempt_id &&
    this.completed(row) && this.originalResultNotified(row);
  // An unissued, drained native startup TIMEOUT/EXITED is demonstrably safe
  // to retry. A failed issued turn, arbitrary tool failure, permission,
  // budget restriction, or unknown outcome is not in this class.
  authorizeSafeTransientRetry:NonNullable<AttemptAuthority['authorizeReattempt']>=(row,reason)=>{
    if(reason!=='transient-retry'||row.state!=='failed'||row.settled_at===null||!row.terminal_json||!row.agent_turn_id)return false;
    try{
      const terminal=z.object({kind:z.literal('not-issued'),task_id:z.string(),run_id:z.null(),turn_id:z.string(),status:z.literal('failed')}).parse(JSON.parse(row.terminal_json));
      if(!this.neverIssuedTerminal(row,terminal))return false;
      const actual=originalM14TurnTerminal(this.store,terminal.task_id,terminal.turn_id);
      return !!actual&&['TIMEOUT','EXITED'].includes(actual.turn.error_code??'')&&this.originalResultNotified(row);
    }catch{return false;}
  };
  verifyReattempt:NonNullable<AttemptAuthority['verifyReattemptReceipt']>=(previous,next,actual)=>{
    try{
      if(next.previous_attempt_id!==previous.id||next.work_id!==previous.work_id||next.work_run_id!==previous.work_run_id||next.node_key!==previous.node_key||
        next.member_id!==previous.member_id||next.member_revision_id!==previous.member_revision_id||next.ordinal!==previous.ordinal+1||
        actual.delegationId!==previous.delegation_id||actual.childTaskId!==previous.agent_task_id||actual.agentAttemptId===previous.agent_attempt_id)return false;
      const old=this.db.prepare("SELECT ordinal,child_turn_id,notified_at FROM agent_delegation_attempts WHERE delegation_id=? AND attempt_id=?").get(actual.delegationId,previous.agent_attempt_id) as {ordinal:number;child_turn_id:string;notified_at:string|null}|undefined;
      const row=z.object({kind:z.literal('rework'),ordinal:z.number().int().positive(),input_ref:z.string(),child_turn_id:z.string(),parent_task_id:z.string(),child_task_id:z.string(),target_json:z.string()}).optional().parse(this.db.prepare(`
        SELECT a.kind,a.ordinal,a.input_ref,a.child_turn_id,d.parent_task_id,d.child_task_id,d.target_json
        FROM agent_delegation_attempts a JOIN agent_delegations d ON d.delegation_id=a.delegation_id
        WHERE a.delegation_id=? AND a.attempt_id=?`).get(actual.delegationId,actual.agentAttemptId));
      if(!old?.notified_at||old.child_turn_id!==previous.agent_turn_id||!row||row.ordinal!==old.ordinal+1||row.ordinal!==actual.ordinal||
        row.parent_task_id!==next.source_task_id||row.child_task_id!==actual.childTaskId||JSON.parse(row.target_json).managed!==true)return false;
      const resume=next.reason==='verified-resume'&&previous.state==='unknown';
      const input=z.object({sourceKind:z.literal(resume?'system':'delegation'),writerDecisionId:z.string().optional(),requestKey:z.string(),sourceTaskId:z.string(),parentRunId:z.string(),parentTurnId:z.string(),text:z.string().min(1)}).parse(JSON.parse(row.input_ref)),
        turn=this.store.inputForTurn(row.child_turn_id);
      if(resume){
        if(!turn||!input.writerDecisionId||JSON.parse(turn.input_ref).text!==input.text||
          !this.db.prepare(`SELECT 1 FROM bot_work_events WHERE work_run_id=? AND work_id=? AND authority='host'
            AND kind='host-writer-resume-reserved' AND causation_id=? AND json_extract(payload_json,'$.decisionId')=?
            AND json_extract(payload_json,'$.previousAttemptId')=?`).get(next.work_run_id,next.work_id,next.id,input.writerDecisionId,previous.id))return false;
      }
      return input.requestKey===next.request_key&&input.sourceTaskId===next.source_task_id&&input.parentRunId===next.source_run_id&&input.parentTurnId===next.source_turn_id&&
        !!turn&&turn.task_id===actual.childTaskId&&turn.source_kind===input.sourceKind&&turn.client_input_id==='delegate-'+actual.agentAttemptId&&
        !!this.db.prepare("SELECT 1 FROM agent_tasks WHERE task_id=? AND parent_task_id=?").get(actual.childTaskId,next.source_task_id);
    }catch{return false;}
  };
}
