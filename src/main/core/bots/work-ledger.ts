import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import { botDigestSchema,botReferenceIdSchema } from '@shared/bot-config';
import { botWorkIdSchema,botWorkRunIdSchema,botPrepareIdSchema,botLaunchReceiptIdSchema, type BotWorkId,type BotWorkRunId,type BotLaunchRejectReason,type BotLaunchCheck } from '@shared/bot-work';
import type { LaunchClockSample } from './launch-clock';

// An interrupted Git draft still owns its original directory after the
// physical member slot drains. Other tasks cannot claim overlapping paths.
export const otherWorkspaceClaimsSql=`task_id<>? AND (state IN ('claimed','unknown') OR
  (state='released' AND json_extract(drain_proof_json,'$.unknownPrivateDrain.writer') IS NOT NULL))`;

export const directDocumentCompletionKey='bot-direct-document-completed:';

export function workEvent(db:Database.Database,workId:BotWorkId,workRunId:BotWorkRunId|null,kind:string,
  authority:'local-user'|'host',causationId:string,payload:unknown,time:number){
  if(!db.inTransaction)throw new Error('Work 事件须与状态变更同事务提交');
  db.prepare('INSERT INTO bot_work_events(id,work_id,work_run_id,kind,authority,causation_id,payload_json,persisted_at) VALUES(?,?,?,?,?,?,?,?)')
    .run(randomUUID(),workId,workRunId,kind,authority,causationId,JSON.stringify(payload),time);
}
const methodBlockDetails=z.object({nodeKey:botReferenceIdSchema,capabilityId:botReferenceIdSchema,packageDigest:botDigestSchema}).strict();
export function requiredMethodBlock(db:Database.Database,workId:BotWorkId,runId:BotWorkRunId){
  const event=z.object({id:z.string().uuid(),kind:z.string(),payload_json:z.string()}).optional().parse(db.prepare(`
    SELECT id,kind,payload_json FROM bot_work_events WHERE work_id=? AND work_run_id=?
    AND ((kind='required-method-unavailable' AND authority='host') OR (kind='required-method-rechecked' AND authority='local-user'))
    ORDER BY seq DESC LIMIT 1`).get(workId,runId));
  return event?.kind==='required-method-unavailable'?{id:event.id,...methodBlockDetails.parse(JSON.parse(event.payload_json))}:null;
}
export function recordRequiredMethodBlock(db:Database.Database,workId:BotWorkId,runId:BotWorkRunId,planId:string,
  detail:z.infer<typeof methodBlockDetails>,time:number){
  db.transaction(()=>{
    if(requiredMethodBlock(db,workId,runId))return;
    const changed=db.prepare(`UPDATE bot_work_runs SET state=CASE WHEN state IN ('running','waiting') THEN 'needs-user' ELSE state END,version=version+1
      WHERE id=? AND work_id=? AND current_plan_revision_id=? AND ended_at IS NULL`).run(runId,workId,planId);
    if(changed.changes===1)workEvent(db,workId,runId,'required-method-unavailable','host',planId,methodBlockDetails.parse(detail),time);
  }).immediate();
}
const pendingRow=z.object({id:botPrepareIdSchema,work_id:botWorkIdSchema,expires_at:z.number().int()});
export function rejectPrepared(db:Database.Database,id:string,requestedReason:BotLaunchRejectReason,sample:LaunchClockSample,authority:'local-user'|'host'='host',actualChecks?:readonly BotLaunchCheck[]){
  if(!db.inTransaction)throw new Error('启动收据须与事件同事务终结');
  const raw=db.prepare("SELECT id,work_id,expires_at FROM bot_launch_preparations WHERE id=? AND state='prepared'").get(id);
  if(!raw)return;
  const pending=pendingRow.parse(raw);
  const reason=!sample.trusted?'clock-unverified':sample.time>=pending.expires_at?'expired':requestedReason;
  const receiptId=botLaunchReceiptIdSchema.parse(randomUUID());
  const changed=db.prepare("UPDATE bot_launch_preparations SET state='rejected',receipt_id=?,reject_reason=?,settled_at=? WHERE id=? AND state='prepared' AND work_run_id IS NULL").run(receiptId,reason,sample.time,pending.id);
  if(changed.changes!==1)throw new Error('启动原请求终结冲突');
  workEvent(db,pending.work_id,null,'launch-rejected',reason===requestedReason?authority:'host',pending.id,{receiptId,reason,...(reason===requestedReason&&actualChecks?{actualChecks}:{})},sample.time);
}
export function rejectPendingWork(db:Database.Database,workId:BotWorkId,reason:BotLaunchRejectReason,sample:LaunchClockSample){
  const rows=z.array(pendingRow).parse(db.prepare("SELECT id,work_id,expires_at FROM bot_launch_preparations WHERE work_id=? AND state='prepared'").all(workId));
  for(const row of rows)rejectPrepared(db,row.id,reason,sample,'local-user');
}
