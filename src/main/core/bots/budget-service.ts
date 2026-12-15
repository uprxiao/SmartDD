import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { botDigestSchema,botReferenceIdSchema } from '@shared/bot-config';
import { botWorkIdSchema,botWorkRunIdSchema,botWorkOriginScopeSchema } from '@shared/bot-work';
import { botAttemptIdSchema } from '@shared/bot-execution';
import { botAdmissionDrainSchema,botAdmissionRequestSchema,botBudgetOperationIdSchema,botBudgetRevisionIdSchema,botBudgetPolicySchema,botBudgetQuoteSchema,botBudgetUsageProofSchema,botBudgetSaveSchema,
  type BotAdmissionRequest,type BotBudgetPolicy,type BotBudgetQuote,type BotBudgetUsageProof } from '@shared/bot-admission';
import type { BotWorkService } from './work-service';
import { botCanonicalDigest } from './content-store';
import { workEvent } from './work-ledger';

const revisionRow=z.object({id:botBudgetRevisionIdSchema,work_id:botWorkIdSchema,ordinal:z.number().int().positive(),policy_json:z.string(),digest:botDigestSchema,reason:z.string(),actor_ref:z.literal('local-user'),created_at:z.number().int()});
const opRow=z.object({id:botBudgetOperationIdSchema,work_id:botWorkIdSchema,work_run_id:botWorkRunIdSchema.nullable(),attempt_id:botAttemptIdSchema.nullable(),
  task_id:botReferenceIdSchema,turn_id:botReferenceIdSchema,operation_key:botReferenceIdSchema,intent_digest:botDigestSchema,input_json:z.string(),
  budget_revision_id:botBudgetRevisionIdSchema.nullable(),quote_json:z.string(),quote_digest:botDigestSchema,state:z.enum(['reserved','issued','settled','unknown','cancelled']),
  usage_json:z.string().nullable(),usage_digest:botDigestSchema.nullable(),created_at:z.number().int(),issued_at:z.number().int().nullable(),settled_at:z.number().int().nullable()});
type OpRow=z.infer<typeof opRow>;
const managedTurnLimitReason='宿主可控制的启动/派发次数已到限';
const emptyPolicy:BotBudgetPolicy={maxManagedTurns:null,estimateLimit:null,hardMoneyLimit:null};
const stableKey=(input:BotAdmissionRequest)=>'turn:'+botCanonicalDigest({taskId:input.taskId,turnId:input.turnId});
const moneyAdd=(a:number,b:number)=>{const result=a+b;if(!Number.isSafeInteger(result))throw new Error('计量溢出，不能准入');return result;};
export interface BudgetAuthority {
  quote(input:BotAdmissionRequest,policy:BotBudgetPolicy):BotBudgetQuote;
  // A hard amount requires real enforceable provider/operation proof, not
  // a client estimate or a model's promises.
  verifyHardEnforcement(input:BotAdmissionRequest,quote:BotBudgetQuote,policy:BotBudgetPolicy):boolean;
  usage(operation:ReturnType<BotBudgetService['view']>,actualReceiptId:string):BotBudgetUsageProof;
  /** A later conflicting/missing original measurement does not rewrite the
   * settled receipt. Keep the original operation uncertain. */
  uncertainUsage?(operation:ReturnType<BotBudgetService['view']>):boolean;
}
export class BotBudgetService {
  constructor(private readonly works:BotWorkService,private readonly authority?:BudgetAuthority,private readonly now:()=>number=Date.now){}
  private get db(){return this.works.sqlite;}
  current(workId:string){
    const raw=this.db.prepare('SELECT * FROM bot_budget_revisions WHERE work_id=? ORDER BY ordinal DESC LIMIT 1').get(workId);
    if(!raw)return {id:null,ordinal:0,policy:emptyPolicy,digest:botCanonicalDigest(emptyPolicy),savedAt:null};
    const row=revisionRow.parse(raw),policy=botBudgetPolicySchema.parse(JSON.parse(row.policy_json));
    if(botCanonicalDigest(policy)!==row.digest)throw new Error('预算配置摘要不符');
    return {id:row.id,ordinal:row.ordinal,policy,digest:row.digest,savedAt:row.created_at};
  }
  getForUser(input:unknown){const scope=botWorkOriginScopeSchema.parse(input);this.works.authorized(scope);return this.summary(scope.workId);}
  savePolicy(input:unknown){
    const d=botBudgetSaveSchema.parse(input);
    return this.db.transaction(()=>{
      const row=this.works.authorized(d,true);
      if(row.state==='cancelled')throw new Error('已取消工作不可变更预算');
      const current=this.current(d.workId),digest=botCanonicalDigest(d.policy);
      if(current.id!==d.expectedRevisionId)throw new Error('预算配置已变化，请核对原事实');
      if(current.digest===digest)return this.summary(d.workId);
      const id=botBudgetRevisionIdSchema.parse(randomUUID()),time=this.now();
      this.db.prepare('INSERT INTO bot_budget_revisions(id,work_id,ordinal,policy_json,digest,reason,actor_ref,created_at) VALUES(?,?,?,?,?,?,?,?)').run(id,d.workId,current.ordinal+1,JSON.stringify(d.policy),digest,d.reason,'local-user',time);
      const run=z.object({id:botWorkRunIdSchema}).optional().parse(this.db.prepare('SELECT id FROM bot_work_runs WHERE work_id=?').get(d.workId));
      workEvent(this.db,d.workId,run?.id??null,'budget-policy-revised','local-user',id,{oldRevisionId:current.id,newRevisionId:id,policyDigest:digest,reason:d.reason},time);
      return this.summary(d.workId);
    }).immediate();
  }
  view(row:OpRow){
    const input=botAdmissionRequestSchema.parse(JSON.parse(row.input_json)),quote=botBudgetQuoteSchema.parse(JSON.parse(row.quote_json)),usage=row.usage_json?botBudgetUsageProofSchema.parse(JSON.parse(row.usage_json)):null;
    if(input.workId!==row.work_id||input.workRunId!==row.work_run_id||input.attemptId!==row.attempt_id||input.taskId!==row.task_id||input.turnId!==row.turn_id||stableKey(input)!==row.operation_key||
      botCanonicalDigest(input)!==row.intent_digest||botCanonicalDigest(quote)!==row.quote_digest||(usage?botCanonicalDigest(usage)!==row.usage_digest:row.usage_digest!==null))
        throw new Error('预算原操作账摘要不符');
    return {id:row.id,workId:row.work_id,workRunId:row.work_run_id,attemptId:row.attempt_id,operationKey:row.operation_key,input,quote,usage,policyRevisionId:row.budget_revision_id,
      state:row.state,createdAt:row.created_at,issuedAt:row.issued_at,settledAt:row.settled_at};
  }
  private row(id:string){
    const raw=this.db.prepare('SELECT * FROM bot_budget_operations WHERE id=?').get(id);if(!raw)throw new Error('原预算操作不存在');return opRow.parse(raw);
  }
  private rows(workId:string){
    return z.array(opRow).parse(this.db.prepare('SELECT * FROM bot_budget_operations WHERE work_id=? ORDER BY created_at,rowid').all(workId)).map(row=>this.view(row));
  }
  canRearmNeverIssued(id:string){
    const row=this.row(id),op=this.view(row);
    return row.state==='cancelled'&&row.issued_at===null&&op.usage?.outcome==='not-issued'&&
      !this.db.prepare("SELECT 1 FROM bot_work_events WHERE work_id=? AND kind='budget-receipt-conflict' AND causation_id=?").get(row.work_id,id);
  }
  summary(workId:string){
    const policy=this.current(workId),operations=this.rows(workId);
    const conflictIds=new Set(z.array(z.string()).parse(this.db.prepare("SELECT DISTINCT causation_id FROM bot_work_events WHERE work_id=? AND kind='budget-receipt-conflict'").pluck().all(workId)));
    for(const op of operations)if(this.authority?.uncertainUsage?.(op))conflictIds.add(op.id);
    const counted=operations.filter(o=>o.state!=='cancelled'||conflictIds.has(o.id)),usedTurns=counted.filter(o=>o.issuedAt!==null||o.state==='unknown'||o.usage?.outcome==='issued-terminal'||conflictIds.has(o.id)).length,reservedTurns=counted.filter(o=>o.state==='reserved').length;
    function totals(kind:'estimate'|'hard',currency:string){
      let amount=0,unknown=false;
      for(const op of counted){
        const actual=op.state==='settled'?(kind==='estimate'?op.usage?.estimateMicros:op.usage?.chargedMicros):null;
        const reserved=op.state==='reserved'||op.state==='issued'||op.state==='unknown'?(kind==='estimate'?op.quote.estimateMicros:op.quote.hardMaximumMicros):null;
        const n=actual??reserved,unit=actual!==null&&actual!==undefined?op.usage?.currency:op.quote.currency;
        if(n===null||n===undefined||unit!==currency||op.state==='unknown'||conflictIds.has(op.id)){unknown=true;continue;}
        amount=moneyAdd(amount,n);
      }return {knownMicros:amount,unknown,currency};
    }
    const estimate=policy.policy.estimateLimit?totals('estimate',policy.policy.estimateLimit.currency):null;
    const hard=policy.policy.hardMoneyLimit?totals('hard',policy.policy.hardMoneyLimit.currency):null;
    // Measurements already reported by the original execution are separate
    // from an optional admission limit. Unknown is not an amount of zero.
    const tracked=counted.filter(o=>o.issuedAt!==null||o.state==='unknown'||o.usage?.outcome==='issued-terminal'||conflictIds.has(o.id));
    const observedMoney=(kind:'estimateMicros'|'chargedMicros')=>{
      const groups=new Map<string,{currency:string;knownMicros:number;knownOperations:number}>();let unknownOperations=0;
      for(const o of tracked){
        const value=o.state==='settled'&&!conflictIds.has(o.id)?o.usage?.[kind]:null,currency=o.usage?.currency;
        if(value===null||value===undefined||!currency){unknownOperations++;continue;}
        const v=groups.get(currency)??{currency,knownMicros:0,knownOperations:0};v.knownMicros=moneyAdd(v.knownMicros,value);v.knownOperations++;groups.set(currency,v);
      }
      return {totals:[...groups.values()].sort((a,b)=>a.currency.localeCompare(b.currency)),unknownOperations};
    };
    const tokens={knownTokens:0,knownOperations:0,unknownOperations:0};
    for(const o of tracked){
      const value=o.state==='settled'&&!conflictIds.has(o.id)?o.usage?.tokens:null;
      if(value===null||value===undefined){tokens.unknownOperations++;continue;}
      tokens.knownTokens=moneyAdd(tokens.knownTokens,value);tokens.knownOperations++;
    }
    const observedUsage={trackedOperations:tracked.length,clientEstimates:observedMoney('estimateMicros'),actualCharges:observedMoney('chargedMicros'),tokens};
    return {policy,usedManagedTurns:usedTurns,reservedManagedTurns:reservedTurns,estimate,hard,observedUsage,unknownOperations:counted.filter(o=>o.state==='unknown'||conflictIds.has(o.id)).length,conflictingOperations:[...conflictIds],operations};
  }
  /** Count one interrupted dispatch against the current Work policy. This is
   * not a reservation, a settlement, or permission to replay its key. */
  interruptedTurnCapacity(prior:{workId:string;workRunId:string;attemptId:string;taskId:string;turnId:string;runId:string;budgetOperationId:string}){
    const b=this.summary(prior.workId),policy=b.policy.policy,limit=policy.maxManagedTurns;
    if(!this.authority||policy.estimateLimit||policy.hardMoneyLimit||b.conflictingOperations.length||
      b.unknownOperations!==1||limit!==null&&b.usedManagedTurns+b.reservedManagedTurns>=limit)return null;
    const op=b.operations.find(o=>o.id===prior.budgetOperationId);
    if(!op||op.state!=='unknown'||op.issuedAt===null||op.settledAt!==null||op.usage?.outcome!=='unknown'||
      op.workRunId!==prior.workRunId||op.attemptId!==prior.attemptId||op.input.taskId!==prior.taskId||op.input.turnId!==prior.turnId)return null;
    const claim=this.db.prepare(`SELECT a.id,a.state,a.owner_epoch,a.drain_proof_json,a.drain_proof_digest FROM bot_admissions a JOIN agent_turns t ON t.turn_id=a.turn_id AND t.task_id=a.task_id AND t.run_id=a.run_id
      WHERE a.budget_operation_id=? AND a.work_id=? AND a.work_run_id=? AND a.attempt_id=? AND a.task_id=? AND a.turn_id=? AND a.run_id=?
        AND a.state IN ('unknown','released') AND a.intent_digest=? AND t.status='unknown' AND t.error_code='HOST_RESTARTED'
        AND t.source_kind='delegation' AND t.native_turn_id IS NOT NULL AND t.started_at IS NOT NULL`)
      .all(op.id,prior.workId,prior.workRunId,prior.attemptId,prior.taskId,prior.turnId,prior.runId,botCanonicalDigest(op.input)) as
        {id:string;state:string;owner_epoch:string;drain_proof_json:string|null;drain_proof_digest:string|null}[];
    if(claim.length!==1)return null;
    const slot=claim[0];
    if(slot.state==='released'){
      if(!slot.drain_proof_json)return null;
      const drain=botAdmissionDrainSchema.parse(JSON.parse(slot.drain_proof_json)),owner=drain.unknownPrivateDrain;
      if(!owner?.writer||owner.taskId!==prior.taskId||owner.runId!==prior.runId||owner.ownerInstanceId!==slot.owner_epoch||
        drain.originalReceiptId!==op.usage.originalReceiptId||botCanonicalDigest(drain)!==slot.drain_proof_digest||
        !drain.nativeSafe||!drain.descendantsSafe||!drain.actualQueueReleased||!drain.admissionFrozen||!drain.businessSafe)return null;
      const releases=this.db.prepare(`SELECT payload_json FROM bot_work_events WHERE work_id=? AND work_run_id=?
        AND causation_id=? AND kind='member-admission-released' AND authority='host' LIMIT 2`)
        .pluck().all(prior.workId,prior.workRunId,slot.id);
      if(releases.length!==1||typeof releases[0]!=='string'||botCanonicalDigest(JSON.parse(releases[0]))!==botCanonicalDigest({drain}))return null;
    }
    const events=this.db.prepare(`SELECT kind,payload_json FROM bot_work_events WHERE work_id=? AND work_run_id=? AND authority='host'
      AND ((causation_id=? AND kind IN ('budget-issued','budget-actual-receipt')) OR
           (causation_id=? AND kind='native-turn-issue-authorized')) ORDER BY seq LIMIT 4`)
      .all(prior.workId,prior.workRunId,op.id,slot.id) as {kind:string;payload_json:string}[];
    if(events.length!==3||events[0].kind!=='budget-issued'||events[1].kind!=='native-turn-issue-authorized'||
      events[2].kind!=='budget-actual-receipt')return null;
    const usageDigest=botCanonicalDigest(op.usage),operationKey=op.operationKey;
    if(botCanonicalDigest(JSON.parse(events[0].payload_json))!==botCanonicalDigest({operationKey})||
      botCanonicalDigest(JSON.parse(events[1].payload_json))!==botCanonicalDigest({actualRunId:prior.runId,actualTurnId:prior.turnId})||
      botCanonicalDigest(JSON.parse(events[2].payload_json))!==botCanonicalDigest({operationKey,state:'unknown',usageDigest})||
      botCanonicalDigest(this.authority.usage(op,op.usage.originalReceiptId))!==usageDigest)return null;
    return {operationId:op.id,usageDigest,policyDigest:b.policy.digest,used:b.usedManagedTurns,reserved:b.reservedManagedTurns,limit};
  }
  // Only the explicit writer preflight may name an operation before the
  // decision. Later dispatches need the matching durable reservation as well.
  releasedWriterCapacity(workId:string,runId:string,requestedOperationId?:string){
    const rows=this.db.prepare(`SELECT a.attempt_id,a.run_id,a.task_id,a.turn_id,a.budget_operation_id,a.drain_proof_digest
      FROM bot_admissions a JOIN bot_execution_attempts old ON old.id=a.attempt_id AND old.work_run_id=a.work_run_id
      JOIN bot_work_runs r ON r.id=a.work_run_id AND r.work_id=a.work_id
      WHERE a.work_id=? AND a.work_run_id=? AND r.ended_at IS NULL AND r.current_plan_revision_id=old.plan_revision_id
        AND a.state='released' AND old.state='unknown' AND old.settled_at IS NULL AND old.work_id=a.work_id
        AND old.agent_task_id=a.task_id AND old.agent_run_id=a.run_id AND old.agent_turn_id=a.turn_id
        AND json_extract(a.drain_proof_json,'$.unknownPrivateDrain.writer.workerId') IS NOT NULL LIMIT 2`).all(workId,runId);
    if(rows.length!==1)return null;
    const a=z.object({attempt_id:botAttemptIdSchema,run_id:botReferenceIdSchema,task_id:botReferenceIdSchema,turn_id:botReferenceIdSchema,
      budget_operation_id:botBudgetOperationIdSchema,drain_proof_digest:botDigestSchema}).parse(rows[0]);
    if(requestedOperationId!==undefined){
      if(requestedOperationId!==a.budget_operation_id)return null;
    }else{
      const grants=this.db.prepare(`SELECT 1 FROM bot_execution_attempts n
        JOIN bot_work_events e ON e.causation_id=n.id AND e.work_run_id=n.work_run_id AND e.work_id=n.work_id
        JOIN bot_work_decisions d ON d.id=json_extract(e.payload_json,'$.decisionId') AND d.work_run_id=n.work_run_id
        JOIN bot_work_events u ON u.causation_id=d.id AND u.work_run_id=d.work_run_id AND u.work_id=e.work_id
        JOIN bot_work_runs r ON r.id=n.work_run_id AND r.current_plan_revision_id=n.plan_revision_id
        WHERE n.work_id=? AND n.work_run_id=? AND n.previous_attempt_id=? AND n.reason='verified-resume'
          AND r.state='running' AND d.action='continue' AND d.id=(SELECT id FROM bot_work_decisions WHERE work_run_id=r.id ORDER BY rowid DESC LIMIT 1)
          AND u.kind='work-user-decision' AND u.authority='local-user' AND u.seq<e.seq
          AND e.kind='host-writer-resume-reserved' AND e.authority='host'
          AND json_extract(e.payload_json,'$.previousAttemptId')=n.previous_attempt_id
          AND json_extract(e.payload_json,'$.drainDigest')=? AND json_extract(e.payload_json,'$.inputDigest')=n.input_digest
          AND json_extract(e.payload_json,'$.proof.digest')=json_extract(u.payload_json,'$.proof.digest')
          AND json_extract(e.payload_json,'$.proof.receiptId')=json_extract(u.payload_json,'$.proof.receiptId') LIMIT 2`)
        .all(workId,runId,a.attempt_id,a.drain_proof_digest);
      if(grants.length!==1)return null;
    }
    return this.interruptedTurnCapacity({workId,workRunId:runId,attemptId:a.attempt_id,taskId:a.task_id,
      turnId:a.turn_id,runId:a.run_id,budgetOperationId:a.budget_operation_id});
  }
  // Only a real pending dispatch can need a decision. A fully reserved
  // budget may still free up, and the last wait can predate a policy edit.
  turnLimitBlock(workId:string,runId:string){
    // Native preflight can refuse before an admission is created. Count
    // only the current plan's prepared attempts and deduplicate by attempt.
    const policy=this.current(workId),limit=policy.policy.maxManagedTurns;
    if(limit===null||!policy.id)return null;
    const pending=this.db.prepare(`SELECT count(*) FROM (
      SELECT COALESCE(attempt_id,id) FROM bot_admissions
        WHERE work_id=? AND work_run_id=? AND state='queued' AND reason=?
      UNION
      SELECT a.id FROM bot_execution_attempts a JOIN bot_work_runs r ON r.id=a.work_run_id
        WHERE a.work_id=? AND a.work_run_id=? AND a.plan_revision_id=r.current_plan_revision_id
          AND a.state='prepared' AND a.agent_task_id IS NULL AND r.ended_at IS NULL
      UNION
      SELECT 'review:'||n.node_key FROM bot_plan_nodes n JOIN bot_work_runs r ON r.id=n.work_run_id
        WHERE r.work_id=? AND r.id=? AND n.plan_revision_id=r.current_plan_revision_id AND n.state='pending'
          AND EXISTS (SELECT 1 FROM bot_work_events e WHERE e.work_run_id=r.id AND e.authority='host'
            AND e.kind='review-turn-limit' AND json_extract(e.payload_json,'$.plan')=n.plan_revision_id
            AND json_extract(e.payload_json,'$.key')=n.node_key AND json_extract(e.payload_json,'$.revision')=?)
    )`).pluck().get(workId,runId,managedTurnLimitReason,workId,runId,workId,runId,policy.id) as number;
    if(!pending)return null;
    // Uncertain holds alone do not establish that the user must raise the cap.
    const used=this.rows(workId).filter(op=>op.state!=='cancelled'&&op.issuedAt!==null).length;
    return used>=limit?{used,limit,pending}:null;
  }
  preview(rawInput:BotAdmissionRequest){
    const input=botAdmissionRequestSchema.parse(rawInput),summary=this.summary(input.workId),policy=summary.policy.policy;
    const quote=this.authority?botBudgetQuoteSchema.parse(this.authority.quote(input,policy)):botBudgetQuoteSchema.parse({currency:null,estimateMicros:null,hardMaximumMicros:null,hardEnforcement:null,source:'未配置可核实际金额，不承诺硬限'});
    const blocked=(reason:string)=>({ready:false as const,reason,quote,summary});
    if(policy.maxManagedTurns!==null&&summary.usedManagedTurns+summary.reservedManagedTurns>=policy.maxManagedTurns)return blocked(managedTurnLimitReason);
    if(policy.estimateLimit&&(summary.estimate?.unknown||quote.estimateMicros===null||quote.currency!==policy.estimateLimit.currency||
      moneyAdd(summary.estimate?.knownMicros??0,quote.estimateMicros)>policy.estimateLimit.maxMicros))return blocked('客户端估算额度或在途余额不可核／到限，非硬费用保证');
    if(policy.hardMoneyLimit&&(summary.hard?.unknown||quote.hardMaximumMicros===null||quote.currency!==policy.hardMoneyLimit.currency||!quote.hardEnforcement||
      !this.authority?.verifyHardEnforcement(input,quote,policy)||moneyAdd(summary.hard?.knownMicros??0,quote.hardMaximumMicros)>policy.hardMoneyLimit.maxMicros))
      return blocked('硬金额上限缺真实执行端约束、余额或在途预留证明');
    return {ready:true as const,reason:'当前适用宿主预算可预留；实际模型费用按原收据单独核',quote,summary};
  }
  reserve(rawInput:BotAdmissionRequest){
    if(!this.db.inTransaction)throw new Error('预算预留必须与实际成员/资源领取同事务');
    const input=botAdmissionRequestSchema.parse(rawInput),key=stableKey(input),intentDigest=botCanonicalDigest(input);
    const prior=this.db.prepare('SELECT * FROM bot_budget_operations WHERE operation_key=?').get(key);
    if(prior){
      const row=opRow.parse(prior);
      if(row.intent_digest!==intentDigest)throw new Error('原预算操作异意图；禁止重发');
      if(row.state==='reserved')return this.view(row);
      // Only a positively never-issued original accepted turn, rearmed by
      // the host from the original admission and a later explicit continue,
      // can reuse its stable accounting key. Old receipts are kept in the
      // append-only event before replacing the active reservation.
      const rearmed=this.db.prepare("SELECT id FROM bot_work_events WHERE work_id=? AND kind='member-admission-rearmed-original' AND json_extract(payload_json,'$.prior.budgetOperationId')=? ORDER BY seq DESC LIMIT 1").pluck().get(row.work_id,row.id) as string|undefined;
      if(!rearmed||!this.canRearmNeverIssued(row.id)||this.db.prepare("SELECT 1 FROM bot_work_events WHERE work_id=? AND kind='budget-rearmed-after-not-issued' AND json_extract(payload_json,'$.admissionRearmId')=?").get(row.work_id,rearmed))
        throw new Error('原预算操作已发行、终结或未获原键恢复；禁止重发');
      const decision=this.preview(input);if(!decision.ready)throw new Error(decision.reason);
      const old=this.view(row),quote=decision.quote,time=this.now();
      workEvent(this.db,row.work_id,row.work_run_id,'budget-rearmed-after-not-issued','host',row.id,{admissionRearmId:rearmed,prior:old,newPolicyRevisionId:decision.summary.policy.id,newQuoteDigest:botCanonicalDigest(quote)},time);
      if(this.db.prepare("UPDATE bot_budget_operations SET state='reserved',budget_revision_id=?,quote_json=?,quote_digest=?,usage_json=NULL,usage_digest=NULL,issued_at=NULL,settled_at=NULL WHERE id=? AND state='cancelled' AND issued_at IS NULL")
        .run(decision.summary.policy.id,JSON.stringify(quote),botCanonicalDigest(quote),row.id).changes!==1)throw new Error('原预算预留恢复竞争');
      return this.view(this.row(row.id));
    }
    const decision=this.preview(input);if(!decision.ready)throw new Error(decision.reason);
    const id=botBudgetOperationIdSchema.parse(randomUUID()),time=this.now(),quote=decision.quote;
    this.db.prepare('INSERT INTO bot_budget_operations(id,work_id,work_run_id,attempt_id,task_id,turn_id,operation_key,intent_digest,input_json,budget_revision_id,quote_json,quote_digest,state,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(id,input.workId,input.workRunId,input.attemptId,input.taskId,input.turnId,key,intentDigest,JSON.stringify(input),decision.summary.policy.id,JSON.stringify(quote),botCanonicalDigest(quote),'reserved',time);
    workEvent(this.db,input.workId,input.workRunId,'budget-reserved','host',id,{operationKey:key,policyRevisionId:decision.summary.policy.id,quoteDigest:botCanonicalDigest(quote)},time);
    return this.view(this.row(id));
  }
  reservationCurrent(id:string){
    const row=this.row(id),op=this.view(row),current=this.current(row.work_id);
    if(row.state!=='reserved'||current.id!==row.budget_revision_id)return false;
    if(current.policy.hardMoneyLimit&&(!op.quote.hardEnforcement||!this.authority?.verifyHardEnforcement(op.input,op.quote,current.policy)))return false;
    if(this.authority){const quote=botBudgetQuoteSchema.parse(this.authority.quote(op.input,current.policy));if(botCanonicalDigest(quote)!==row.quote_digest)return false;}
    return true;
  }
  markIssued(id:string){
    if(!this.db.inTransaction)throw new Error('原派发须与预算发行同事务');
    const row=this.row(id);
    if(row.state==='issued')return this.view(row);
    if(row.state!=='reserved')throw new Error('原预算操作不是未发行的预留');
    const time=this.now();this.db.prepare("UPDATE bot_budget_operations SET state='issued',issued_at=? WHERE id=? AND state='reserved'").run(time,id);
    workEvent(this.db,row.work_id,row.work_run_id,'budget-issued','host',id,{operationKey:row.operation_key},time);
    return this.view(this.row(id));
  }
  settle(id:string,actualReceiptId:string){
    const result=this.db.transaction(()=>{
      const row=this.row(id),operation=this.view(row);
      if(!this.authority)throw new Error('实际使用量/未发行证明不可核');
      const usage=botBudgetUsageProofSchema.parse(this.authority.usage(operation,actualReceiptId));
      if(usage.originalReceiptId!==actualReceiptId)throw new Error('原预算用量回执不符');
      const archived=this.db.prepare("SELECT payload_json FROM bot_work_events WHERE work_id=? AND kind='budget-rearmed-after-not-issued' AND causation_id=? AND json_extract(payload_json,'$.prior.usage.originalReceiptId')=? ORDER BY seq DESC LIMIT 1").pluck().get(row.work_id,row.id,actualReceiptId) as string|undefined;
      if(archived){
        const old=botBudgetUsageProofSchema.parse(JSON.parse(archived).prior.usage),candidateDigest=botCanonicalDigest(usage);
        if(botCanonicalDigest(old)!==candidateDigest&&!this.db.prepare("SELECT 1 FROM bot_work_events WHERE work_id=? AND kind='budget-receipt-conflict' AND causation_id=? AND json_extract(payload_json,'$.candidateDigest')=?").get(row.work_id,row.id,candidateDigest))
          workEvent(this.db,row.work_id,row.work_run_id,'budget-receipt-conflict','host',row.id,{originalDigest:botCanonicalDigest(old),candidateDigest,originalReceiptId:old.originalReceiptId,competingReceiptId:usage.originalReceiptId,competingUsage:usage},this.now());
        return {historical:true as const};
      }
      if(row.state==='settled'||row.state==='cancelled'){
        if(!operation.usage)throw new Error('原预算终结状态缺实际回执');
        const candidateDigest=botCanonicalDigest(usage);
        if(candidateDigest===row.usage_digest)return {operation};
        // Keep the original amount/receipt immutable. Persist a competing
        // independently resolved value before telling the caller to verify it;
        // never return an ordinary successful replay for divergent data.
        if(!this.db.prepare("SELECT 1 FROM bot_work_events WHERE work_id=? AND kind='budget-receipt-conflict' AND causation_id=? AND json_extract(payload_json,'$.candidateDigest')=?").get(row.work_id,row.id,candidateDigest))
          workEvent(this.db,row.work_id,row.work_run_id,'budget-receipt-conflict','host',row.id,{originalDigest:row.usage_digest,candidateDigest,originalReceiptId:operation.usage.originalReceiptId,competingReceiptId:usage.originalReceiptId,competingUsage:usage},this.now());
        return {conflict:true as const};
      }
      // A durable issue intent is not proof a native request was delivered. Only the trusted exact original not-issued receipt can release it.
      const state=usage.outcome==='not-issued'?'cancelled':usage.outcome==='unknown'?'unknown':'settled',time=this.now();
      if(row.state==='unknown'&&usage.outcome==='unknown')return {operation};
      this.db.prepare('UPDATE bot_budget_operations SET state=?,usage_json=?,usage_digest=?,settled_at=? WHERE id=?')
        .run(state,JSON.stringify(usage),botCanonicalDigest(usage),state==='unknown'?null:time,id);
      workEvent(this.db,row.work_id,row.work_run_id,'budget-actual-receipt','host',id,{operationKey:row.operation_key,state,usageDigest:botCanonicalDigest(usage)},time);
      return {operation:this.view(this.row(id))};
    }).immediate();
    if('conflict'in result)throw new Error('原计量回执异值冲突，保留原账等待核实');
    if('historical'in result)throw new Error('已保留旧代未发行回执，不终结当前原键的新预留');
    return result.operation;
  }
}
