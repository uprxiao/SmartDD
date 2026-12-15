import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { botDigestSchema,botReferenceIdSchema } from '@shared/bot-config';
import { botWorkRunIdSchema,botWorkRunStateSchema } from '@shared/bot-work';
import { botPlanRunScopeSchema } from '@shared/bot-plan';
import { botDecisionIdSchema } from '@shared/bot-admission';
import {botAttemptIdSchema} from '@shared/bot-execution';
import type { BotWorkService } from './work-service';
import type { BotPlanService } from './plan-service';
import type { BotAdmissionService } from './admission-service';
import type { BotQualityService } from './quality-service';
import { botCanonicalDigest } from './content-store';
import { requiredMethodBlock,workEvent } from './work-ledger';

export const botWorkDecisionSchema=botPlanRunScopeSchema.extend({
  clientRequestId:botReferenceIdSchema,expectedVersion:z.number().int().positive(),action:z.enum(['pause','continue','cancel','review-recovery','missing-output-supplement']),reason:z.string().trim().min(1).max(2000),
  reviewFaultId:z.string().uuid().optional(),missingAttemptId:botAttemptIdSchema.optional(),
}).strict();
const decisionReceipt=z.object({id:botDecisionIdSchema,workRunId:botWorkRunIdSchema,action:botWorkDecisionSchema.shape.action,
  state:botWorkRunStateSchema,version:z.number().int().positive(),pendingDrain:z.boolean(),reason:z.string(),createdAt:z.number().int()}).strict();
const approvalProof=z.object({receiptId:botReferenceIdSchema,digest:botDigestSchema}).strict();
const workContinueInputPrefix='bot-continue:';
export const workContinueInputKey=(decisionId:string)=>workContinueInputPrefix+decisionId;
export interface WorkControlAuthority {
  canContinue(runId:string,recheckRequiredMethod?:boolean,inspectWriter?:boolean,writerOperationId?:string):{ready:true;proof:{receiptId:string;digest:string}}|{ready:false;reason:string};
  verifyCancellation(runId:string,originalDecisionId:string):{receiptId:string;digest:string}|null;
  verifyDelivery(runId:string):{receiptId:string;digest:string}|null;
  reconcileDelivery?(runId:string,receiptId:string):void;
}
export class BotWorkControl {
  private afterDecision?:(receipt:z.infer<typeof decisionReceipt>)=>void;
  constructor(private readonly works:BotWorkService,private readonly plans:BotPlanService,private readonly admissions:BotAdmissionService,private readonly quality:BotQualityService,
    private readonly authority?:WorkControlAuthority,private readonly now:()=>number=Date.now){}
  private get db(){return this.works.sqlite;}
  attachDecisionListener(listener:NonNullable<BotWorkControl['afterDecision']>){if(this.afterDecision)throw new Error('工作处置已接线');this.afterDecision=listener;}
  private cancelPending(runId:string){
    const raw=this.db.prepare("SELECT id FROM bot_work_decisions WHERE work_run_id=? AND action='cancel' ORDER BY rowid DESC LIMIT 1").get(runId);
    return raw?z.object({id:botDecisionIdSchema}).parse(raw).id:null;
  }
  private originalContinuePending(runId:string,version:number){
    // R09: a fresh UI request key is not a second right to wake the same
    // already-running Work. Match the exact durable user decision and its
    // own accepted lead's original M14 system input, not another Work or
    // a display state. UNKNOWN remains pending. If the current decision
    // is durable but its wake has not yet been registered, only its old
    // key may recover that gap; a new key cannot create a second wake.
    return !!this.db.prepare(`SELECT 1 FROM bot_work_decisions d
      JOIN bot_work_events e ON e.work_run_id=d.work_run_id AND e.causation_id=d.id
        AND e.kind='work-user-decision' AND e.authority='local-user'
      JOIN bot_work_actor_bindings b ON b.work_run_id=d.work_run_id AND b.work_id=e.work_id
        AND b.phase='accepted' AND b.state='active' AND b.node_key IS NULL
      LEFT JOIN agent_turns t ON t.task_id=b.task_id AND t.source_kind='system' AND t.client_input_id=?||d.id
      WHERE d.work_run_id=? AND d.action IN ('continue','review-recovery')
        AND (t.status IN ('accepted','dispatching','started','unknown') OR
          (t.turn_id IS NULL AND json_extract(d.receipt_json,'$.version')=?)) LIMIT 1`).get(workContinueInputPrefix,runId,version);
  }
  decide(input:unknown){
    const d=botWorkDecisionSchema.parse(input),intent=botCanonicalDigest(d);
    if((d.action==='review-recovery')!==!!d.reviewFaultId||(d.action==='missing-output-supplement')!==!!d.missingAttemptId)throw Error('有界复核恢复或缺成果补证须指定唯一原事件／尝试；其他处置不得带入');
    const receipt=this.db.transaction(()=>{
      const current=this.plans.hostRun(d.workRunId),run=current.run;
      if(run.work_id!==d.workId||run.project_id!==d.projectId||run.team_id!==d.teamId)throw new Error('工作处置归属不符');
      this.works.authorized({projectId:run.project_id,teamId:run.team_id,workId:run.work_id,origin:current.work.origin},true);
      const old=this.db.prepare('SELECT intent_digest,input_json,receipt_json FROM bot_work_decisions WHERE work_run_id=? AND request_key=?').get(run.id,d.clientRequestId);
      if(old){
        const prior=z.object({intent_digest:botDigestSchema,input_json:z.string(),receipt_json:z.string()}).parse(old);
        if(prior.intent_digest!==intent||botCanonicalDigest(botWorkDecisionSchema.parse(JSON.parse(prior.input_json)))!==intent)throw new Error('原工作处置键已用于异意图');
        return decisionReceipt.parse(JSON.parse(prior.receipt_json));
      }
      if(run.version!==d.expectedVersion)throw new Error('工作状态已变化，请核原实际事实');
      if(run.ended_at!==null||['delivered','cancelled','failed'].includes(run.state))throw new Error('原工作已终结');
      const pendingCancel=this.cancelPending(run.id);
      if(pendingCancel)throw new Error('取消原请求仍待核实际收尾，不可再发行工作动作');
      let state:z.infer<typeof botWorkRunStateSchema>=d.action==='missing-output-supplement'?botWorkRunStateSchema.parse(run.state):'paused';
      let pendingDrain=false,proof:null|z.infer<typeof approvalProof>=null;
      let methodBlockId:string|undefined;
      if(d.action==='continue'||d.action==='review-recovery'||d.action==='missing-output-supplement'){
        if(this.works.hasPendingAcceptedChange({projectId:run.project_id,teamId:run.team_id,workId:run.work_id}))throw new Error('原需求范围变更仍待本人确认或拒绝；不能继续旧合同');
        if(d.action==='continue'&&this.quality.executionFaults(run.id).some(f=>f.recoveryState==='awaiting-user'))throw Error('原执行故障需要针对具体审核失败的有界本人授权，普通继续不解除复核限制');
        if(d.action==='continue'&&run.state==='running'&&this.originalContinuePending(run.id,run.version))
          throw Error('原继续请求仍在运行或唤醒待核；请查看原状态，不重复发行');
        methodBlockId=requiredMethodBlock(this.db,run.work_id,run.id)?.id;
        if(methodBlockId&&d.action==='missing-output-supplement')throw new Error('请先恢复原必需方法并重新核验');
        const permitted=this.authority?.canContinue(run.id,!!methodBlockId,d.action==='continue');
        if(!permitted?.ready)throw new Error(permitted&&!permitted.ready?permitted.reason:'实际恢复权限及原收尾不可核');
        proof=approvalProof.parse(permitted.proof);if(d.action!=='missing-output-supplement')state='running';
      }
      if(d.action==='cancel')pendingDrain=true; // never claim a requested cancel is native termination
      const id=botDecisionIdSchema.parse(randomUUID()),time=this.now(),version=run.version+1;
      if(this.db.prepare('UPDATE bot_work_runs SET state=?,version=? WHERE id=? AND version=?').run(state,version,run.id,run.version).changes!==1)throw new Error('工作处置版本冲突');
      const receipt=decisionReceipt.parse({id,workRunId:run.id,action:d.action,state,version,pendingDrain,reason:d.reason,createdAt:time});
      this.db.prepare('INSERT INTO bot_work_decisions(id,work_run_id,request_key,intent_digest,action,input_json,receipt_json,created_at) VALUES(?,?,?,?,?,?,?,?)').run(id,run.id,d.clientRequestId,intent,d.action,JSON.stringify(d),JSON.stringify(receipt),time);
      if(d.action==='review-recovery')this.quality.authorizeReviewRecovery(run.id,d.reviewFaultId!,id);
      if(d.action==='missing-output-supplement')this.quality.authorizeMissingOutputSupplement(run.id,d.missingAttemptId!,id);
      workEvent(this.db,run.work_id,run.id,'work-user-decision','local-user',id,{action:d.action,state,pendingDrain,proof,reason:d.reason},time);
      if(methodBlockId)workEvent(this.db,run.work_id,run.id,'required-method-rechecked','local-user',id,{blockId:methodBlockId,proof},time);
      if(d.action==='continue')this.admissions.rearmReleasedForRun(run.id);
      return receipt;
    }).immediate();
    try{this.afterDecision?.(receipt);}catch{/* Original user decision is durable, never replace its key. */}
    return receipt;
  }
  // On explicit Cancel, only the real host may close the original owner
  // after actual native/queue/business cleanup. Unknown holds remain.
  finalizeCancellation(runId:string,decisionId:string){
    return this.admissions.cancellationTransaction(()=>this.db.transaction(()=>{
      const {run}=this.plans.hostRun(runId);
      if(run.state==='cancelled'&&run.ended_at!==null)return {state:'cancelled' as const,endedAt:run.ended_at};
      if(this.cancelPending(runId)!==decisionId||this.admissions.activeForRun(runId).length)throw new Error('原取消或实际资源收尾仍未核实');
      const proof=this.authority?.verifyCancellation(runId,decisionId);if(!proof)throw new Error('真实取消收尾证明缺失');
      const checked=approvalProof.parse(proof),time=this.now();
      // Queued admissions retained in history but never treated as issued.
      this.admissions.cancelQueued(runId,decisionId);
      this.db.prepare("UPDATE bot_work_runs SET state='cancelled',ended_at=?,version=version+1 WHERE id=? AND ended_at IS NULL").run(time,runId);
      workEvent(this.db,run.work_id,run.id,'work-cancelled-after-drain','host',decisionId,{proof:checked},time);
      return {state:'cancelled' as const,endedAt:time};
    }).immediate());
  }
  finalizeDelivery(runId:string){
    return this.db.transaction(()=>{
      const {run}=this.plans.hostRun(runId);
      if(run.state==='delivered'&&run.ended_at!==null)return {state:'delivered' as const,endedAt:run.ended_at};
      if(run.ended_at!==null||this.cancelPending(runId)||this.admissions.activeForRun(runId).length||!this.quality.deliveryReadiness(runId).ready)
        throw new Error('当前实际成果/必要质量门/资源未全部安全完成');
      const proof=this.authority?.verifyDelivery(runId);if(!proof)throw new Error('缺真实负责人交付与原运行收尾回执');
      const checked=approvalProof.parse(proof),time=this.now();
      this.authority?.reconcileDelivery?.(runId,checked.receiptId);
      this.db.prepare("UPDATE bot_work_runs SET state='delivered',ended_at=?,version=version+1 WHERE id=? AND ended_at IS NULL").run(time,runId);
      workEvent(this.db,run.work_id,run.id,'work-delivery-verified','host',checked.receiptId,{proof:checked},time);
      return {state:'delivered' as const,endedAt:time};
    }).immediate();
  }
  recoverAtStartup(){
    // Must be called once by app host during recovery, not on UI focus.
    // Preserve users' existing pause/cancel decisions and UNKNOWN identities.
    const unknown=this.admissions.recoverPreviousOwners();
    const waiting=this.db.transaction(()=>{
      const rows=z.array(z.object({id:botWorkRunIdSchema,work_id:z.string().uuid(),state:z.string()})).parse(this.db.prepare("SELECT id,work_id,state FROM bot_work_runs WHERE ended_at IS NULL AND state IN ('running','waiting','needs-user')").all());
      for(const row of rows){
        const current=this.plans.hostRun(row.id),time=this.now();
        this.db.prepare("UPDATE bot_work_runs SET state='awaiting-continue',version=version+1 WHERE id=?").run(row.id);
        workEvent(this.db,current.run.work_id,row.id,'work-waits-explicit-continue','host','restart:'+row.id,{priorState:row.state},time);
      }
      return rows.length;
    }).immediate();
    return {unknown,waiting};
  }
}
