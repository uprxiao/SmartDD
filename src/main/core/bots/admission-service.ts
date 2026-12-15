import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { botInstanceIdSchema,botDigestSchema,botReferenceIdSchema } from '@shared/bot-config';
import { botWorkIdSchema,botWorkRunIdSchema } from '@shared/bot-work';
import { botAttemptIdSchema } from '@shared/bot-execution';
import { botAdmissionRequestSchema,botAdmissionIdSchema,botAdmissionStateSchema,botAdmissionProofSchema,botAdmissionDrainSchema,botBudgetOperationIdSchema,
  type BotAdmissionRequest,type BotAdmissionProof,type BotAdmissionDrain } from '@shared/bot-admission';
import { AgentStore } from '../agent/agent-store';
import { DirectoryQueue,overlappingIdentity } from '../agent/directory-queue';
import {hasUnclosedNativeGitWorker,type ManagedNativeGitPreparation} from '../agent/managed-work-boundary';
import { BotActorService } from './actor-service';
import { BotPlanService } from './plan-service';
import { BotAttemptService } from './attempt-service';
import { BotQualityService } from './quality-service';
import { BotBudgetService } from './budget-service';
import { botCanonicalDigest } from './content-store';
import {managedMemberQueueOrderComplete,managedMemberQueueSequence} from './member-queue-order';
import { otherWorkspaceClaimsSql,requiredMethodBlock,workEvent } from './work-ledger';
import type {NativeGitPreparationRequest} from './native-git-registration';

const rowSchema=z.object({
  sequence:z.number().int().positive(),id:botAdmissionIdSchema,work_id:botWorkIdSchema,work_run_id:botWorkRunIdSchema.nullable(),attempt_id:botAttemptIdSchema.nullable(),
  member_id:botInstanceIdSchema,task_id:botReferenceIdSchema,turn_id:botReferenceIdSchema,request_json:z.string(),intent_digest:botDigestSchema,
  state:botAdmissionStateSchema,reason:z.string(),owner_epoch:botReferenceIdSchema.nullable(),resource_proof_json:z.string().nullable(),resource_proof_digest:botDigestSchema.nullable(),
  budget_operation_id:botBudgetOperationIdSchema.nullable(),run_id:botReferenceIdSchema.nullable(),drain_proof_json:z.string().nullable(),drain_proof_digest:botDigestSchema.nullable(),
  created_at:z.number().int(),claimed_at:z.number().int().nullable(),released_at:z.number().int().nullable(),
});
type AdmissionRow=z.infer<typeof rowSchema>;
export interface AdmissionResourceAuthority {
  // Only host-observed physical identities, actual current ACL/profile and
  // possibly the ORIGINAL M14 queue can produce a resource proof.
  inspect(input:BotAdmissionRequest):{ready:false;reason:string}|{ready:true;proof:BotAdmissionProof};
  // A read-only readiness probe for queue ordering; must not enter/acquire
  // a physical directory queue or reserve another resource.
  peek?(input:BotAdmissionRequest):{ready:boolean;reason?:string};
  verifyCurrent(input:BotAdmissionRequest,proof:BotAdmissionProof):boolean;
  resolveDrain(input:BotAdmissionRequest,proof:BotAdmissionProof,runId:string|null,receiptId:string):BotAdmissionDrain;
}
class ClaimChanged extends Error {}
export class BotAdmissionService {
  private earlierGroupReady?:(memberId:string,sequence:number)=>boolean;
  private nativeGit?:{
    prepare(input:NativeGitPreparationRequest):ManagedNativeGitPreparation;
    issue(input:NativeGitPreparationRequest,run:{runId:string;bindingId:string;generation:number}):void;
  };
  constructor(private readonly store:AgentStore,private readonly queue:DirectoryQueue,private readonly actors:BotActorService,
    private readonly plans:BotPlanService,private readonly attempts:BotAttemptService,private readonly quality:BotQualityService,
    private readonly budget:BotBudgetService,private readonly ownerEpoch:string,private readonly resources?:AdmissionResourceAuthority,
    private readonly now:()=>number=Date.now){}
  private get db(){return this.store.sqlite;}
  attachGroupQueue(earlierReady:(memberId:string,sequence:number)=>boolean){if(this.earlierGroupReady)throw Error('群问答成员队列已接线');this.earlierGroupReady=earlierReady;}
  attachNativeGit(authority:NonNullable<BotAdmissionService['nativeGit']>){
    if(this.nativeGit)throw Error('原生 Git 作者签发已接线');
    this.nativeGit=authority;
  }
  hasEarlierReady(memberId:string,sequence:number){
    if(!managedMemberQueueOrderComplete(this.db,memberId))return true;
    const rows=z.array(rowSchema).parse(this.db.prepare("SELECT a.* FROM bot_admissions a JOIN bot_member_queue_order q ON q.work_admission_id=a.id AND q.member_id=a.member_id WHERE a.member_id=? AND a.state='queued' AND q.sequence<? ORDER BY q.sequence").all(memberId,sequence));
    return rows.some(r=>this.priorReady(r));
  }
  private row(id:string){const raw=this.db.prepare('SELECT * FROM bot_admissions WHERE id=?').get(id);if(!raw)throw new Error('原准入请求不存在');return rowSchema.parse(raw);}
  private forTurn(taskId:string,turnId:string){const raw=this.db.prepare('SELECT * FROM bot_admissions WHERE task_id=? AND turn_id=?').get(taskId,turnId);return raw?rowSchema.parse(raw):null;}
  private input(row:AdmissionRow){
    const value=botAdmissionRequestSchema.parse(JSON.parse(row.request_json));
    if(value.workId!==row.work_id||value.workRunId!==row.work_run_id||value.attemptId!==row.attempt_id||value.taskId!==row.task_id||value.turnId!==row.turn_id||value.memberId!==row.member_id||botCanonicalDigest(value)!==row.intent_digest)
      throw new Error('原准入请求身份或摘要不符');
    return value;
  }
  private proof(row:AdmissionRow){
    if(row.resource_proof_json===null)return null;
    const value=botAdmissionProofSchema.parse(JSON.parse(row.resource_proof_json));
    if(botCanonicalDigest(value)!==row.resource_proof_digest)throw new Error('原资源资格摘要不符');return value;
  }
  view(row:AdmissionRow){
    const input=this.input(row),resource=this.proof(row),drain=row.drain_proof_json?botAdmissionDrainSchema.parse(JSON.parse(row.drain_proof_json)):null;
    if(drain&&botCanonicalDigest(drain)!==row.drain_proof_digest)throw new Error('原资格释放证明摘要不符');
    if(['claimed','unknown','released'].includes(row.state)&&(!resource||!row.budget_operation_id||!row.owner_epoch||row.claimed_at===null))throw new Error('已领取资格缺原 owner 和预算/资源');
    return {id:row.id,sequence:row.sequence,input,state:row.state,reason:row.reason,ownerEpoch:row.owner_epoch,resource,budgetOperationId:row.budget_operation_id,runId:row.run_id,
      drain,createdAt:row.created_at,claimedAt:row.claimed_at,releasedAt:row.released_at};
  }
  private actualRequest(taskId:string,turnId:string):BotAdmissionRequest|null{
    const binding=this.actors.hostBindingForTask(taskId);
    if(!binding)return null;
    const turn=z.object({task_id:botReferenceIdSchema,status:z.string()}).parse(this.db.prepare('SELECT task_id,status FROM agent_turns WHERE turn_id=? AND task_id=?').get(turnId,taskId));
    if(turn.status!=='accepted')throw new Error('仅实际宿主待派发的原回合可以请求新准入');
    const selection=z.object({profileId:botReferenceIdSchema,model:z.string().optional(),effort:z.string().optional()}).parse(JSON.parse(z.object({selection_json:z.string()}).parse(this.db.prepare('SELECT selection_json FROM agent_tasks WHERE task_id=?').get(taskId)).selection_json));
    if(selection.profileId!==binding.model.profileId||selection.model!==binding.model.model||(selection.effort??null)!==binding.model.effort)
      throw new Error('实际待派发回合未绑定冻结成员模型/档位；禁止静默切换');
    let attemptId:null|z.infer<typeof botAttemptIdSchema>=null;
    if(binding.binding.phase==='accepted'&&binding.binding.node_key!==null){
      if(!binding.binding.work_run_id)throw new Error('实际成员缺正式 WorkRun');
      const attempt=this.attempts.latestForNode(binding.binding.work_run_id,binding.binding.node_key);
      if(!attempt||attempt.agent_task_id!==taskId||!['dispatched','active'].includes(attempt.state))throw new Error('实际任务不是当前原受理尝试');
      attemptId=attempt.id;
    }
    return botAdmissionRequestSchema.parse({workId:binding.binding.work_id,workRunId:binding.binding.work_run_id,attemptId,memberId:binding.binding.instance_id,taskId,turnId,
      profileId:binding.model.profileId,model:binding.model.model,effort:binding.model.effort});
  }
  private enqueue(taskId:string,turnId:string){
    const original=this.forTurn(taskId,turnId);
    if(original){
      const input=this.input(original),binding=this.actors.hostBindingForTask(taskId);
      if(!binding||binding.binding.work_id!==input.workId||binding.binding.instance_id!==input.memberId)throw new Error('原资格归属已变化');
      return original; // retain original preparation phase even if lead was promoted
    }
    const input=this.actualRequest(taskId,turnId);if(!input)return null;
    const id=botAdmissionIdSchema.parse(randomUUID()),time=this.now();
    this.db.prepare('INSERT INTO bot_admissions(id,work_id,work_run_id,attempt_id,member_id,task_id,turn_id,request_json,intent_digest,state,reason,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(id,input.workId,input.workRunId,input.attemptId,input.memberId,taskId,turnId,JSON.stringify(input),botCanonicalDigest(input),'queued','waiting-admission',time);
    const row=this.row(id),digest=this.queuedDelegationDigest(row);
    workEvent(this.db,input.workId,input.workRunId,'member-admission-queued','host',id,
      {taskId,turnId,memberId:input.memberId,...(digest?{original:digest}:{})},time);
    return row;
  }
  enqueueWriterContinuation(taskId:string,turnId:string,attemptId:string){
    if(!this.db.inTransaction||this.store.turn(turnId)?.source_kind!=='system')throw Error('续接必须与系统输入一同入队');
    const row=this.enqueue(taskId,turnId);
    if(!row||row.state!=='queued'||row.attempt_id!==attemptId||!this.queuedDelegationDigest(row))
      throw Error('原作者续接队列身份不符');
  }
  // Bind the exact accepted bytes and both sequence numbers before a crash.
  // An admission that never acquired a slot has no release receipt to rearm.
  private queuedDelegationDigest(row:AdmissionRow){
    if(!row.attempt_id||!row.work_run_id)return null;
    const turn=this.store.inputForTurn(row.turn_id),order=managedMemberQueueSequence(this.db,row.member_id,'work',row.id);
    if(!order.success||!turn||turn.status!=='accepted'||turn.task_id!==row.task_id||
      turn.run_id!==null||turn.native_turn_id!==null||turn.started_at!==null||turn.ended_at!==null||turn.error_code!==null)return null;
    const attempt=this.attempts.row(row.attempt_id);
    if(turn.source_kind!=='delegation'&&(turn.source_kind!=='system'||attempt.reason!=='verified-resume'||
      !this.db.prepare(`SELECT 1 FROM bot_work_events e JOIN agent_delegation_attempts a ON a.child_turn_id=?
        WHERE e.work_run_id=? AND e.kind='host-writer-resume-reserved' AND e.authority='host' AND e.causation_id=?
          AND json_extract(e.payload_json,'$.decisionId')=json_extract(a.input_ref,'$.writerDecisionId')
          AND json_extract(a.input_ref,'$.sourceKind')='system'`).get(turn.turn_id,row.work_run_id,attempt.id)))return null;
    if(attempt.state!=='dispatched'||attempt.agent_task_id!==row.task_id||attempt.agent_run_id||attempt.agent_turn_id||
      attempt.work_run_id!==row.work_run_id||attempt.work_id!==row.work_id||!attempt.agent_attempt_id||
      turn.client_input_id!=='delegate-'+attempt.agent_attempt_id||!this.db.prepare(`SELECT 1 FROM agent_delegation_attempts a
        JOIN agent_delegations d ON d.delegation_id=a.delegation_id WHERE a.attempt_id=? AND d.delegation_id=?
        AND d.child_task_id=? AND a.child_turn_id=? AND a.notified_at IS NULL`)
        .get(attempt.agent_attempt_id,attempt.delegation_id,row.task_id,row.turn_id))return null;
    return botCanonicalDigest({id:row.id,sequence:row.sequence,memberSequence:order.data,intent:row.intent_digest,
      turnId:row.turn_id,key:turn.client_input_id,source:turn.source_kind,body:turn.input_ref,acceptedAt:turn.accepted_at,
      delegation:attempt.delegation_id,attempt:attempt.agent_attempt_id});
  }
  private queuedDelegationCurrent(row:AdmissionRow){
    if(!row.work_run_id||!row.attempt_id)return true;
    const restart=this.db.prepare(`SELECT MAX(seq) FROM bot_work_events WHERE work_id=? AND work_run_id=?
      AND authority='host' AND kind='work-waits-explicit-continue'`).pluck().get(row.work_id,row.work_run_id);
    if(restart===null)return true;
    const events=this.db.prepare(`SELECT seq,kind,payload_json FROM bot_work_events WHERE work_id=? AND work_run_id=?
      AND authority='host' AND causation_id=? AND kind IN ('member-admission-queued','member-admission-acquired',
      'native-turn-issue-authorized','member-admission-released','member-admission-rearmed-original') ORDER BY seq LIMIT 2`)
      .all(row.work_id,row.work_run_id,row.id) as {seq:number;kind:string;payload_json:string}[];
    if(typeof restart!=='number'||!events.length||events[0].kind!=='member-admission-queued')return false;
    if(events[0].seq>restart)return true;
    // A previously claimed input has a separate release/rearm proof.
    if(events.length!==1)return this.db.prepare(`SELECT 1 FROM bot_work_events WHERE work_id=? AND work_run_id=?
      AND authority='host' AND causation_id=? AND kind='member-admission-rearmed-original'`).get(row.work_id,row.work_run_id,row.id)!==undefined;
    if(row.claimed_at!==null||row.released_at!==null||row.owner_epoch||row.run_id||row.budget_operation_id||
      row.resource_proof_json||row.drain_proof_json||!managedMemberQueueOrderComplete(this.db,row.member_id))return false;
    const original=JSON.parse(events[0].payload_json).original;
    if(!original&&this.store.turn(row.turn_id)?.source_kind!=='delegation'&&
      !this.db.prepare('SELECT 1 FROM agent_delegation_attempts WHERE child_turn_id=?').get(row.turn_id))return true;
    const digest=this.queuedDelegationDigest(row);
    if(!digest||original!==digest||botCanonicalDigest(this.actualRequest(row.task_id,row.turn_id))!==row.intent_digest)return false;
    const decision=this.db.prepare(`SELECT id FROM bot_work_decisions WHERE work_run_id=? ORDER BY rowid DESC LIMIT 1`)
      .pluck().get(row.work_run_id);
    if(typeof decision!=='string')return false;
    const seq=this.continueSequence(row,decision,this.plans.hostRun(row.work_run_id).run.version);
    return seq!==null&&seq>restart;
  }
  private readyInput(row:AdmissionRow):{ready:false;reason:string}|{ready:true;input:BotAdmissionRequest}{
    const input=this.input(row);
    try{
      const binding=this.actors.hostBindingForTask(input.taskId);
      if(!binding||binding.binding.work_id!==input.workId||binding.binding.instance_id!==input.memberId||binding.binding.work_run_id!==input.workRunId)return {ready:false,reason:'actor-invalid-or-old-phase'};
      const turn=z.object({status:z.string()}).parse(this.db.prepare('SELECT status FROM agent_turns WHERE task_id=? AND turn_id=?').get(input.taskId,input.turnId));
      if(turn.status!=='accepted')return {ready:false,reason:'original-turn-not-pending'};
      if(input.workRunId){
        const runId=input.workRunId,current=this.plans.hostRun(runId);
        if(!['running','waiting','needs-user'].includes(current.run.state)||current.run.ended_at!==null)return {ready:false,reason:'work-paused-or-terminal'};
        if(requiredMethodBlock(this.db,current.run.work_id,runId))return {ready:false,reason:'required-method-recheck-needed'};
        if(input.attemptId){
          if(!this.queuedDelegationCurrent(row))return {ready:false,reason:'original-queued-delegation-unverified'};
          const attempt=this.attempts.row(input.attemptId),node=this.plans.hostNode(input.workRunId,attempt.node_key);
          if(node.node.row.contract_digest!==attempt.contract_digest||attempt.agent_task_id!==input.taskId||!['dispatched','active'].includes(attempt.state))
            return {ready:false,reason:'current-attempt-unverified'};
          if(node.node.contract.dependencies.some(dep=>!this.quality.dependencyReady(runId,attempt.node_key,dep)))return {ready:false,reason:'current-dependency-blocked'};
        }
      }
      const budget=this.budget.preview(input);
      if(!budget.ready)return {ready:false,reason:budget.reason};
      if(!this.resources)return {ready:false,reason:'actual-resource-permission-unverified'};
      return {ready:true,input};
    }catch(error){return {ready:false,reason:error instanceof Error?error.message:'当前准入事实不可核'};}
  }
  private priorReady(row:AdmissionRow){
    try{
      const candidate=this.readyInput(row);
      if(!candidate.ready||!this.resources)return false;
      return this.resources.peek?this.resources.peek(candidate.input).ready:this.ready(row).ready;
    }catch{return false;}
  }
  private ready(row:AdmissionRow):{ready:false;reason:string}|{ready:true;proof:BotAdmissionProof;input:BotAdmissionRequest}{
    const candidate=this.readyInput(row);
    if(!candidate.ready)return candidate;
    const {input}=candidate;
    try{
      if(!this.resources)return {ready:false,reason:'actual-resource-permission-unverified'};
      const resource=this.resources.inspect(input);
      if(!resource.ready)return resource;
      const proof=botAdmissionProofSchema.parse(resource.proof);
      if(!this.resources.verifyCurrent(input,proof))return {ready:false,reason:'actual-resource-proof-drift'};
      if(proof.kind==='shared-write'&&(!proof.actualQueueId||!proof.resourceIdentity))return {ready:false,reason:'original-m14-write-queue-missing'};
      if(proof.actualQueueId){
        const q=this.queue.get(proof.actualQueueId);
        if(!q||q.task_id!==input.taskId||q.directory_identity!==proof.resourceIdentity||!this.queue.canAcquire(q.queue_id))
          return {ready:false,reason:'actual-m14-resource-wait'};
      }
      return {ready:true,proof,input};
    }catch(error){return {ready:false,reason:error instanceof Error?error.message:'当前准入事实不可核'};}
  }
  private setReason(row:AdmissionRow,reason:string){
    if(row.state!=='queued'||row.reason===reason)return;
    this.db.prepare("UPDATE bot_admissions SET reason=? WHERE id=? AND state='queued'").run(reason,row.id);
    workEvent(this.db,row.work_id,row.work_run_id,'member-admission-wait','host',row.id,{reason},this.now());
  }
  private rearmNeverIssued(row:AdmissionRow){
    if(row.state!=='released'||row.run_id!==null||!row.work_run_id||!row.budget_operation_id||!row.drain_proof_json||
      !this.budget.canRearmNeverIssued(row.budget_operation_id))return row;
    const prior=this.view(row),turn=this.store.inputForTurn(row.turn_id);
    if(!turn||turn.task_id!==row.task_id||turn.status!=='accepted'||turn.run_id!==null||turn.native_turn_id!==null||turn.started_at!==null||
      !prior.drain?.nativeSafe||!prior.drain.descendantsSafe||!prior.drain.businessSafe||!prior.drain.admissionFrozen||!prior.drain.actualQueueReleased||
      !this.workAllowsNewAction(prior.input))return row;
    const decision=this.db.prepare(`SELECT w.causation_id FROM bot_work_events w JOIN bot_work_decisions d ON d.id=w.causation_id
      WHERE w.work_run_id=? AND w.kind='work-user-decision' AND d.action='continue' AND w.authority='local-user'
      AND w.seq>(SELECT COALESCE(MAX(seq),0) FROM bot_work_events WHERE work_id=? AND kind='member-admission-released' AND causation_id=?)
      ORDER BY w.seq DESC LIMIT 1`).pluck().get(row.work_run_id,row.work_id,row.id) as string|undefined;
    if(!decision)return row;
    workEvent(this.db,row.work_id,row.work_run_id,'member-admission-rearmed-original','host',row.id,{decisionId:decision,prior},this.now());
    if(this.db.prepare("UPDATE bot_admissions SET state='queued',reason='original-never-issued-explicit-continue',owner_epoch=NULL,resource_proof_json=NULL,resource_proof_digest=NULL,budget_operation_id=NULL,drain_proof_json=NULL,drain_proof_digest=NULL,claimed_at=NULL,released_at=NULL WHERE id=? AND state='released' AND run_id IS NULL")
      .run(row.id).changes!==1)throw new ClaimChanged('原未发行资格恢复竞争');
    return this.row(row.id);
  }
  /** Restore the original common queue position in the same transaction as
   * explicit continuation. Waiting until that task asks to claim would let
   * a later ready Work/group input take the member between the decision
   * commit and the asynchronous task kick. Rearming grants no resource or
   * budget: those are independently checked when the original is claimed. */
  rearmReleasedForRun(runId:string){
    if(!this.db.inTransaction)throw new Error('原未发行资格恢复须与明确继续决定同事务');
    const rows=z.array(rowSchema).parse(this.db.prepare(
      "SELECT * FROM bot_admissions WHERE work_run_id=? AND state='released' AND run_id IS NULL ORDER BY sequence").all(runId));
    for(const row of rows)this.rearmNeverIssued(row);
  }
  private continueSequence(row:AdmissionRow,decisionId:string,version:number){
    const decision=this.db.prepare(`SELECT d.receipt_json,w.seq,w.payload_json FROM bot_work_decisions d JOIN bot_work_events w ON w.causation_id=d.id
      WHERE d.id=? AND d.work_run_id=? AND d.action='continue' AND w.work_id=? AND w.work_run_id=d.work_run_id
      AND w.kind='work-user-decision' AND w.authority='local-user'
      AND d.id=(SELECT id FROM bot_work_decisions WHERE work_run_id=? ORDER BY rowid DESC LIMIT 1)`).get(decisionId,row.work_run_id,row.work_id,row.work_run_id) as {receipt_json:string;seq:number;payload_json:string}|undefined;
    if(!decision)return null;
    const receipt=z.object({id:botReferenceIdSchema,workRunId:botWorkRunIdSchema,action:z.literal('continue'),state:z.literal('running'),version:z.number().int(),pendingDrain:z.literal(false)}).parse(JSON.parse(decision.receipt_json));
    z.object({action:z.literal('continue'),state:z.literal('running'),pendingDrain:z.literal(false),proof:z.object({receiptId:botReferenceIdSchema,digest:botDigestSchema})}).parse(JSON.parse(decision.payload_json));
    if(receipt.id!==decisionId||receipt.workRunId!==row.work_run_id||receipt.version!==version)return null;
    return decision.seq;
  }
  /** Read-only authority for the M14 startup queue hold, not an admission.
   * Check the current local-user continue and archived original release in
   * addition to the already restored common queue position. */
  canWakeRearmedOriginal(taskId:string,turnId:string,decisionId:string):boolean{
    try{
      const row=this.forTurn(taskId,turnId);if(!row||!row.work_run_id||row.state!=='queued'||row.reason!=='original-never-issued-explicit-continue'||
        row.owner_epoch!==null||row.run_id!==null||row.budget_operation_id!==null||row.resource_proof_json!==null||row.drain_proof_json!==null)return false;
      const input=this.input(row),turn=this.store.inputForTurn(turnId),run=this.plans.hostRun(row.work_run_id).run;
      if(!turn||turn.task_id!==taskId||turn.status!=='accepted'||turn.run_id!==null||turn.native_turn_id!==null||turn.started_at!==null||turn.ended_at!==null||
        !this.workAllowsNewAction(input)||run.state!=='running'||run.ended_at!==null)return false;
      const actual=this.actualRequest(taskId,turnId);if(!actual||botCanonicalDigest(actual)!==row.intent_digest)return false;
      const decisionSeq=this.continueSequence(row,decisionId,run.version);
      if(decisionSeq===null)return false;
      const event=this.db.prepare(`SELECT seq,payload_json FROM bot_work_events WHERE work_id=? AND work_run_id=? AND kind='member-admission-rearmed-original'
        AND authority='host' AND causation_id=? ORDER BY seq DESC LIMIT 1`).get(row.work_id,row.work_run_id,row.id) as {seq:number;payload_json:string}|undefined;
      if(!event||event.seq<=decisionSeq)return false;
      const rearm=z.object({decisionId:botReferenceIdSchema,prior:z.object({id:botAdmissionIdSchema,sequence:z.number().int().positive(),input:botAdmissionRequestSchema,
        state:z.literal('released'),runId:z.null(),budgetOperationId:botBudgetOperationIdSchema,drain:botAdmissionDrainSchema})}).parse(JSON.parse(event.payload_json)),prior=rearm.prior;
      if(rearm.decisionId!==decisionId||prior.id!==row.id||prior.sequence!==row.sequence||botCanonicalDigest(prior.input)!==row.intent_digest||
        !prior.drain.nativeSafe||!prior.drain.descendantsSafe||!prior.drain.businessSafe||!prior.drain.admissionFrozen||!prior.drain.actualQueueReleased)return false;
      return !!this.db.prepare('SELECT 1 FROM bot_budget_operations WHERE id=? AND work_id=? AND work_run_id=? AND task_id=? AND turn_id=?')
        .get(prior.budgetOperationId,row.work_id,row.work_run_id,taskId,turnId)&&this.budget.canRearmNeverIssued(prior.budgetOperationId);
    }catch{return false;}
  }
  /** The actual M14 DirectoryQueue, budget reservation and stable member
   * slot are acquired in a single AgentStore transaction. No partial lease
   * or global serialization is needed while any prerequisite is not ready. */
  tryClaim(taskId:string,turnId:string){
    if(!this.actors.isManagedTask(taskId))return {managed:false as const,granted:true as const,admission:null};
    // Queue intent is durable even if no current resource can be acquired.
    const queued=this.store.tx(()=>this.enqueue(taskId,turnId));
    if(!queued)throw new Error('受管任务无实际准入请求');
    try{
      return this.store.tx(emit=>{
        const row=this.rearmNeverIssued(this.row(queued.id));
        if(row.state==='claimed'){
          const proof=this.proof(row),input=this.input(row);
          return {managed:true as const,granted:row.run_id===null&&row.owner_epoch===this.ownerEpoch&&this.workAllowsNewAction(input)&&!!proof&&this.resources?.verifyCurrent(input,proof)===true,admission:this.view(row)};
        }
        if(row.state!=='queued')return {managed:true as const,granted:false,admission:this.view(row)};
        const active=this.db.prepare("SELECT 1 FROM bot_admissions WHERE member_id=? AND state IN ('claimed','unknown') LIMIT 1").get(row.member_id)||
          this.db.prepare("SELECT 1 FROM bot_group_question_admissions WHERE member_id=? AND state IN ('claimed','unknown') LIMIT 1").get(row.member_id);
        if(active){this.setReason(row,'stable-member-busy-or-unknown');return {managed:true as const,granted:false,admission:this.view(this.row(row.id))};}
        const order=managedMemberQueueSequence(this.db,row.member_id,'work',row.id);
        if(!order.success||!managedMemberQueueOrderComplete(this.db,row.member_id)){this.setReason(row,'original-member-order-unverified');return {managed:true as const,granted:false,admission:this.view(this.row(row.id))};}
        if(this.earlierGroupReady?.(row.member_id,order.data)){this.setReason(row,'earlier-ready-group-question');return {managed:true as const,granted:false,admission:this.view(this.row(row.id))};}
        const older=z.array(rowSchema).parse(this.db.prepare("SELECT * FROM bot_admissions WHERE member_id=? AND state='queued' AND sequence<? ORDER BY sequence").all(row.member_id,row.sequence));
        if(older.some(prior=>this.priorReady(prior))){this.setReason(row,'earlier-ready-member-request');return {managed:true as const,granted:false,admission:this.view(this.row(row.id))};}
        const decision=this.ready(row);
        if(!decision.ready){this.setReason(row,decision.reason);return {managed:true as const,granted:false,admission:this.view(this.row(row.id))};}
        const reserved=this.budget.reserve(decision.input);
        if(!this.resources?.verifyCurrent(decision.input,decision.proof)||(decision.proof.actualQueueId&&!this.queue.acquire(decision.proof.actualQueueId)))
          throw new ClaimChanged('实际资源取得时发生变化');
        const time=this.now(),proof=decision.proof;
        if(this.db.prepare("UPDATE bot_admissions SET state='claimed',reason='complete-admission',owner_epoch=?,resource_proof_json=?,resource_proof_digest=?,budget_operation_id=?,claimed_at=? WHERE id=? AND state='queued'")
          .run(this.ownerEpoch,JSON.stringify(proof),botCanonicalDigest(proof),reserved.id,time,row.id).changes!==1)throw new ClaimChanged('成员准入竞争');
        emit(taskId,'bot.admission.acquired',{admissionId:row.id,workId:row.work_id,memberId:row.member_id,actualQueueId:proof.actualQueueId});
        workEvent(this.db,row.work_id,row.work_run_id,'member-admission-acquired','host',row.id,{ownerEpoch:this.ownerEpoch,budgetOperationId:reserved.id,resource:proof},time);
        return {managed:true as const,granted:true,admission:this.view(this.row(row.id))};
      });
    }catch(error){
      if(!(error instanceof ClaimChanged))throw error;
      return this.store.tx(()=>{const row=this.row(queued.id);this.setReason(row,error.message);return {managed:true as const,granted:false,admission:this.view(this.row(row.id))};});
    }
  }
  private workAllowsNewAction(input:BotAdmissionRequest,effectRunId?:string){
    try{
      const binding=this.actors.hostBindingForTask(input.taskId);
      if(!binding||binding.binding.work_id!==input.workId||binding.binding.instance_id!==input.memberId||binding.binding.work_run_id!==input.workRunId)return false;
      if(!input.workRunId)return true;
      const runId=input.workRunId,current=this.plans.hostRun(runId);
      if(!['running','waiting','needs-user'].includes(current.run.state)||current.run.ended_at!==null)return false;
      if(requiredMethodBlock(this.db,current.run.work_id,runId))return false;
      if(input.attemptId){
        if(current.plan.requirementRevisionId!==current.work.requirement.id)return false;
        const attempt=this.attempts.row(input.attemptId),node=this.plans.hostNode(runId,attempt.node_key);
        if(node.node.row.contract_digest!==attempt.contract_digest)return false;
        const activeEffect=effectRunId&&attempt.state==='active'&&attempt.settled_at===null&&attempt.agent_run_id===effectRunId&&
          attempt.agent_turn_id===input.turnId&&attempt.agent_task_id===input.taskId?attempt:undefined;
        if(node.node.contract.dependencies.some(dep=>!this.quality.dependencyReady(runId,attempt.node_key,dep,activeEffect)))return false;
      }
      return true;
    }catch{return false;}
  }
  isManagedTask(taskId:string){return this.actors.isManagedTask(taskId);}
  hasCurrentClaim(taskId:string){
    const raw=this.db.prepare("SELECT * FROM bot_admissions WHERE task_id=? AND state='claimed'").get(taskId);
    if(!raw)return false;const row=rowSchema.parse(raw),proof=this.proof(row),input=this.input(row);
    return row.owner_epoch===this.ownerEpoch&&!!proof&&this.resources?.verifyCurrent(input,proof)===true;
  }
  currentEffect(taskId:string,turnId:string,runId:string){
    try{
      const row=this.forTurn(taskId,turnId);if(!row||row.state!=='claimed'||row.run_id!==runId||row.owner_epoch!==this.ownerEpoch)return false;
      const input=this.input(row),proof=this.proof(row);
      return this.workAllowsNewAction(input,runId)&&!!proof&&this.resources?.verifyCurrent(input,proof)===true&&
        !!this.db.prepare("SELECT 1 FROM bot_budget_operations WHERE id=? AND state='issued'").get(row.budget_operation_id);
    }catch{return false;}
  }
  /** Exclusive claims and retained interrupted drafts block overlapping roots. */
  conflictsWithIdentity(taskId:string,identity:string){
    const rows=z.array(rowSchema).parse(this.db.prepare(`SELECT * FROM bot_admissions WHERE ${otherWorkspaceClaimsSql}`).all(taskId));
    return rows.some(row=>{const proof=this.proof(row);return !!proof?.resourceIdentity&&['shared-write','isolated-worktree'].includes(proof.kind)&&overlappingIdentity(identity,proof.resourceIdentity);});
  }
  activeForRun(runId:string){
    return z.array(rowSchema).parse(this.db.prepare("SELECT * FROM bot_admissions WHERE (work_run_id=? OR (work_run_id IS NULL AND work_id=(SELECT work_id FROM bot_work_runs WHERE id=?))) AND state IN ('claimed','unknown')").all(runId,runId)).map(row=>this.view(row));
  }

  private nativeGitRequest(row:AdmissionRow,proof:BotAdmissionProof):NativeGitPreparationRequest|undefined{
    if(proof.kind!=='isolated-worktree'||!row.attempt_id)return;
    const attempt=this.attempts.row(row.attempt_id);
    const {node}=this.plans.hostNode(attempt.work_run_id,attempt.node_key),task=node.contract.task;
    if(attempt.reason==='missing-output-supplement'||!task.outputs.some(output=>output.template.kind==='implementation')||task.integration)return;
    if(attempt.work_id!==row.work_id||attempt.work_run_id!==row.work_run_id||attempt.agent_task_id!==row.task_id||
       attempt.contract_digest!==node.row.contract_digest||!attempt.delegation_id||
       task.access.mode!=='write'||task.access.workspace!=='isolated-worktree')
      throw Error('原生 Git 作者缺当前真实隔离尝试或已核冻结合同');
    const writeRoots=task.access.paths.filter(path=>path.operation==='write').map(path=>path.path);
    if(!writeRoots.length)throw Error('原生 Git 作者缺实际路径授权');
    return {attempt,taskId:row.task_id,turnId:row.turn_id,writeRoots,readRoots:[...new Set(task.access.paths.map(path=>path.path))]};
  }

  prepareNativeGit(taskId:string,turnId:string){
    if(!this.nativeGit)return;
    const row=this.forTurn(taskId,turnId),proof=row&&this.proof(row);
    if(!row||!proof)return;
    const target=this.nativeGitRequest(row,proof);
    if(!target)return;
    const input=this.input(row);
    if(row.state!=='claimed'||row.owner_epoch!==this.ownerEpoch||row.run_id!==null||!row.budget_operation_id||
      !this.resources?.verifyCurrent(input,proof)||!this.workAllowsNewAction(input)||!this.budget.reservationCurrent(row.budget_operation_id))
      throw Error('原生 Git 作者缺当前实际未发行的准入');
    return this.nativeGit.prepare(target);
  }

  beforeNativeIssue(taskId:string,turnId:string,runId:string,choice?:{model?:string;effort?:string;tier:string}){
    if(!this.actors.isManagedTask(taskId))return true;
    return this.store.tx(()=>{
      const row=this.forTurn(taskId,turnId);
      if(!row||row.state!=='claimed'||row.owner_epoch!==this.ownerEpoch||!row.budget_operation_id)throw new Error('真实回合尚无完整成员准入');
      if(row.run_id!==null)throw new Error('原回合已有发行意图；只能核原键');
      const input=this.input(row),proof=this.proof(row);
      if(!proof||!this.resources?.verifyCurrent(input,proof)||!this.workAllowsNewAction(input)||!this.budget.reservationCurrent(row.budget_operation_id)){
        // A pause or cancellation can arrive while the claimed turn is opening its driver.
        const decision=input.workRunId&&this.db.prepare(`SELECT d.action FROM bot_work_runs r
          JOIN bot_work_decisions d ON d.work_run_id=r.id
          WHERE r.id=? AND r.work_id=? AND r.state='paused' AND r.ended_at IS NULL
          ORDER BY d.rowid DESC LIMIT 1`).pluck().get(input.workRunId,input.workId);
        if(decision==='pause')throw new Error('工作已暂停，本次输入未发送给模型');
        if(decision==='cancel')throw new Error('工作正在取消，本次输入未发送给模型');
        throw new Error('实际资源/权限/预算或 Work 在原生动作前已变化');
      }
      if(choice&&(choice.model!==input.model||(choice.effort??null)!==input.effort))throw new Error('实际选档与冻结成员模型不符，不允许降级或静默切换');
      const run=this.db.prepare("SELECT binding_id,generation FROM capability_runs WHERE run_id=? AND task_id=? AND owner_instance_id=? AND state='active' AND ended_at IS NULL AND binding_id IS NOT NULL").get(runId,taskId,this.ownerEpoch) as {binding_id:string;generation:number}|undefined;
      if(!run)
        throw new Error('实际原生 Run 归属不符');
      if(this.nativeGit){
        const target=this.nativeGitRequest(row,proof);
        if(target)this.nativeGit.issue(target,{runId,bindingId:run.binding_id,generation:run.generation});
      }
      this.budget.markIssued(row.budget_operation_id);
      this.db.prepare('UPDATE bot_admissions SET run_id=? WHERE id=? AND run_id IS NULL').run(runId,row.id);
      workEvent(this.db,row.work_id,row.work_run_id,'native-turn-issue-authorized','host',row.id,{actualRunId:runId,actualTurnId:turnId},this.now());
      return true;
    });
  }
  markUnknown(taskId:string,turnId:string,reason:string){
    return this.store.tx(()=>{
      const row=this.forTurn(taskId,turnId);if(!row||row.state!=='claimed')return;
      this.db.prepare("UPDATE bot_admissions SET state='unknown',reason=? WHERE id=? AND state='claimed'").run(reason,row.id);
      workEvent(this.db,row.work_id,row.work_run_id,'member-admission-unknown','host',row.id,{reason},this.now());
    });
  }
  release(taskId:string,turnId:string,actualDrainReceiptId:string){
    return this.store.tx(emit=>{
      const row=this.forTurn(taskId,turnId);if(!row)throw new Error('原成员资格不存在');
      if(row.state==='released')return this.view(row);
      if(!['claimed','unknown'].includes(row.state))throw new Error('没有可安全释放的实际活动资格');
      const input=this.input(row),proof=this.proof(row);
      if(!proof||!this.resources)throw new Error('实际 owner/排空证据不可核');
      const drain=botAdmissionDrainSchema.parse(this.resources.resolveDrain(input,proof,row.run_id,actualDrainReceiptId));
      if(drain.originalReceiptId!==actualDrainReceiptId||!drain.nativeSafe||!drain.descendantsSafe||!drain.businessSafe||!drain.admissionFrozen||!drain.actualQueueReleased)
        throw new Error('原真实活动、后代、业务或资源仍未安全收口');
      if(drain.unknownPrivateDrain){
        const d=drain.unknownPrivateDrain,turn=this.store.inputForTurn(turnId);
        const matchingResource=d.writer?proof.kind==='isolated-worktree'&&proof.resourceIdentity===d.writer.resourceIdentity:
          proof.kind==='private-documents'&&!proof.resourceIdentity;
        if(row.state!=='unknown'||!matchingResource||proof.actualQueueId||!row.attempt_id||
          d.runId!==row.run_id||d.taskId!==row.task_id||d.ownerInstanceId!==row.owner_epoch||!turn||turn.task_id!==taskId||
          turn.run_id!==row.run_id||turn.status!=='unknown'||turn.error_code!=='HOST_RESTARTED')
          throw Error('原未知私有资源排空与实际归属不符');
        if(d.writer){
          const writer=d.writer;
          const launch=this.db.prepare(`SELECT payload_json FROM bot_work_events WHERE work_id=? AND work_run_id=?
            AND causation_id=? AND authority='host' AND kind='native-git-author-worker-armed'
            AND json_extract(payload_json,'$.workerId')=? AND json_extract(payload_json,'$.turnId')=?
            AND json_extract(payload_json,'$.taskId')=? AND json_extract(payload_json,'$.runId')=?`)
            .pluck().get(row.work_id,row.work_run_id,row.attempt_id,writer.workerId,turnId,taskId,row.run_id);
          if(typeof launch!=='string')throw Error('原作者执行器与收尾回执不符');
          workEvent(this.db,row.work_id,row.work_run_id,'native-git-author-worker-closed','host',row.attempt_id,
            {...JSON.parse(launch),kind:'drained',root:writer.root,descendants:writer.descendants,recovered:true},this.now());
          if(hasUnclosedNativeGitWorker(this.db,{taskId}))throw Error('仍有未收尾的原作者执行器');
          emit(taskId,'run.native_git_worker_closed',{runId:d.runId,turnId,workerId:writer.workerId});
        }
      }
      if(proof.actualQueueId){
        const q=this.queue.get(proof.actualQueueId);if(!q||q.task_id!==taskId||q.state!=='released')throw new Error('原 M14 实际目录资格尚未释放');
      }
      const time=this.now();
      this.db.prepare("UPDATE bot_admissions SET state='released',reason=?,drain_proof_json=?,drain_proof_digest=?,released_at=? WHERE id=? AND state IN ('claimed','unknown')")
        .run(drain.unknownPrivateDrain?'actual-drain-verified-original-result-unknown':'actual-drain-verified',JSON.stringify(drain),botCanonicalDigest(drain),time,row.id);
      emit(taskId,'bot.admission.released',{admissionId:row.id,actualDrainReceiptId});
      workEvent(this.db,row.work_id,row.work_run_id,'member-admission-released','host',row.id,{drain},time);
      return this.view(this.row(row.id));
    });
  }
  recoverPreviousOwners(){
    return this.store.tx(()=>{
      const rows=z.array(rowSchema).parse(this.db.prepare("SELECT * FROM bot_admissions WHERE state='claimed' AND owner_epoch<>?").all(this.ownerEpoch));
      for(const row of rows){
        this.db.prepare("UPDATE bot_admissions SET state='unknown',reason='previous-owner-unverified' WHERE id=?").run(row.id);
        workEvent(this.db,row.work_id,row.work_run_id,'member-admission-unknown','host',row.id,{previousOwner:row.owner_epoch},this.now());
      }
      return rows.length; // never release or re-dispatch a previous owner
    });
  }
  cancellationTransaction<T>(action:()=>T){return this.store.tx(()=>action());}
  cancelQueued(runId:string,decisionId:string){
    return this.store.tx(()=>{
      if(!this.db.prepare("SELECT 1 FROM bot_work_decisions WHERE id=? AND work_run_id=? AND action='cancel'").get(decisionId,runId)||this.activeForRun(runId).length)throw new Error('原取消决定或实际活动资格尚未安全终结');
      const rows=z.array(rowSchema).parse(this.db.prepare("SELECT a.* FROM bot_admissions a JOIN agent_turns t ON t.turn_id=a.turn_id AND t.task_id=a.task_id WHERE (a.work_run_id=? OR (a.work_run_id IS NULL AND a.work_id=(SELECT work_id FROM bot_work_runs WHERE id=?))) AND (a.state='queued' OR (a.state='released' AND a.run_id IS NULL AND t.status='accepted'))").all(runId,runId));
      const tasks=z.array(z.object({task_id:z.string(),created_at:z.number()})).parse(this.db.prepare("SELECT task_id,created_at FROM bot_work_actor_bindings WHERE work_run_id=?").all(runId));
      const targets=new Map<string,string>();
      for(const row of rows)targets.set(row.turn_id,row.task_id);
      for(const binding of tasks)for(const turn of this.store.queuedTurns(binding.task_id)){
        if(Date.parse(turn.accepted_at)<binding.created_at&&!targets.has(turn.turn_id))throw new Error('工作绑定前的原普通输入仍待核，不自动取消');
        targets.set(turn.turn_id,binding.task_id);
      }
      for(const [turnId,taskId] of targets){
        const turn=this.store.inputForTurn(turnId);
        if(!turn||turn.task_id!==taskId||turn.run_id!==null||turn.native_turn_id!==null||turn.started_at!==null||!['accepted','canceled','failed'].includes(turn.status))
          throw new Error('原待取消回合已发行或身份不可核');
        if(turn.status==='accepted')this.store.endTurn(turnId,'canceled','BOT_WORK_CANCELLED_BEFORE_ISSUE');
      }
      for(const row of rows){
        this.db.prepare("UPDATE bot_admissions SET state='cancelled',reason='explicit-work-cancel' WHERE id=?").run(row.id);
        workEvent(this.db,row.work_id,row.work_run_id,'member-admission-cancelled','local-user',row.id,{reason:'explicit-work-cancel',decisionId,turnId:row.turn_id},this.now());
      }
      this.attempts.cancelNeverIssuedForWork(runId,decisionId);
      return rows.length;
    });
  }
  listForWork(workId:string){return z.array(rowSchema).parse(this.db.prepare('SELECT * FROM bot_admissions WHERE work_id=? ORDER BY sequence').all(workId)).map(row=>this.view(row));}
  activeForMember(memberId:string){
    const raw=this.db.prepare("SELECT * FROM bot_admissions WHERE member_id=? AND state IN ('claimed','unknown')").get(memberId);
    return raw?this.view(rowSchema.parse(raw)):null;
  }
}
