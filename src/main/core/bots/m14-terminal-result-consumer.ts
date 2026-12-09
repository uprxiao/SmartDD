import {z} from 'zod';
import type {AgentStore} from '../agent/agent-store';
import type {BotActualResultProof} from '@shared/bot-execution';
import type {ExecutionAttemptRow} from './attempt-service';
import type {ResultConsumer,ResultAuthority} from './result-service';
import type {M14AttemptLifecycleAuthority} from './m14-attempt-lifecycle-authority';
import {botCanonicalDigest} from './content-store';

const issued=z.object({task_id:z.string(),run_id:z.string(),turn_id:z.string(),status:z.enum(['completed','failed','canceled','interrupted'])}).strict();
const unissued=z.object({kind:z.literal('not-issued'),task_id:z.string(),run_id:z.null(),turn_id:z.string(),status:z.enum(['failed','canceled'])}).strict();
const terminalSchema=z.union([issued,unissued]);

/** Mechanical accounting of the result against its actual terminal.
 * Separate from an Agent reading or adopting its prose, and from every
 * business/quality decision. No caller supplies a self-reported consumer. */
export function m14TerminalResultConsumer(attempt:ExecutionAttemptRow,proof:BotActualResultProof):ResultConsumer|null{
  try{
    if(!attempt.terminal_json||attempt.settled_at===null||!['completed','failed','cancelled'].includes(attempt.state)||
      proof.status!=='received'||proof.fullOutput?.complete!==true||proof.key.taskId!==attempt.agent_task_id||proof.key.attemptId!==attempt.agent_attempt_id)return null;
    const terminal=terminalSchema.parse(JSON.parse(attempt.terminal_json));
    const state=terminal.status==='completed'?'completed':terminal.status==='failed'?'failed':'cancelled';
    if(terminal.task_id!==attempt.agent_task_id||terminal.run_id!==attempt.agent_run_id||terminal.turn_id!==attempt.agent_turn_id||state!==attempt.state)return null;
    return {key:'m14-terminal:'+attempt.id,kind:'attempt-terminal',targetId:attempt.id,
      inputDigest:botCanonicalDigest({attemptId:attempt.id,terminal,settledAt:attempt.settled_at,key:proof.key,originalDigest:proof.originalDigest,fullOutput:proof.fullOutput})};
  }catch{return null;}
}
export class M14TerminalResultConsumerAuthority{
  constructor(private readonly store:AgentStore,private readonly lifecycle:M14AttemptLifecycleAuthority){}
  verify:ResultAuthority['verifyConsumer']=(attempt,proof,consumer)=>{
    try{
      const expected=m14TerminalResultConsumer(attempt,proof);if(!expected||botCanonicalDigest(expected)!==botCanonicalDigest(consumer))return false;
      const terminal=terminalSchema.parse(JSON.parse(attempt.terminal_json!));
      const never='kind'in terminal;
      if(never?!this.lifecycle.neverIssuedTerminal(attempt,terminal):!this.lifecycle.terminal(attempt,terminal))return false;
      const event=z.object({payload_json:z.string()}).optional().parse(this.store.sqlite.prepare(`
        SELECT payload_json FROM bot_work_events WHERE work_run_id=? AND work_id=? AND kind=? AND authority='host' AND causation_id=? ORDER BY seq DESC LIMIT 1`).get(attempt.work_run_id,attempt.work_id,never?'native-not-issued-terminal-verified':'native-terminal-verified',attempt.id));
      if(!event)return false;
      const body=z.object({actualTurn:terminalSchema,attemptState:z.string()}).parse(JSON.parse(event.payload_json));
      return body.attemptState===attempt.state&&botCanonicalDigest(body.actualTurn)===botCanonicalDigest(terminal);
    }catch{return false;}
  };
}
