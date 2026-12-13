import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { botDigestSchema, botReferenceIdSchema } from '@shared/bot-config';
import { botAttemptIdSchema, botGitCandidateSchema, type BotGitCandidate } from '@shared/bot-execution';
import type { BotPlanActor } from '@shared/bot-plan';
import type { AgentStore } from '../agent/agent-store';
import type { GitWorkspaces } from '../agent/git-workspaces';
import type { ActualBotActor } from './actor-service';
import type { BotArtifactView, GitArtifactProof } from './artifact-repository';
import type { M14GitArtifactAuthority } from './m14-git-artifact-authority';
import type { BotAttemptService, ExecutionAttemptRow } from './attempt-service';
import { botCanonicalDigest } from './content-store';
import type { M14GitInputAuthority } from './m14-git-input-authority';
import { workEvent } from './work-ledger';

export const gitIntegrationRequestSchema=z.object({attemptId:botAttemptIdSchema,clientRequestId:botReferenceIdSchema}).strict();
const intentKind='git-integration-intent',receiptKind='git-integration-applied';
const intentSchema=z.object({operationId:z.uuid(),clientRequestId:botReferenceIdSchema,digest:botDigestSchema,facts:z.unknown()}).strict();
const receiptSchema=z.object({operationId:z.uuid(),intentDigest:botDigestSchema,candidate:botGitCandidateSchema,
  proofDigest:botDigestSchema,observation:z.unknown(),observationDigest:botDigestSchema}).strict();
const originalSource=z.object({projectId:botReferenceIdSchema,taskId:botReferenceIdSchema,runId:botReferenceIdSchema,
  turnId:botReferenceIdSchema,bindingId:z.uuid(),nativeBindingId:botReferenceIdSchema,nativeTurnId:z.string().min(1),generation:z.number().int().positive()});

/** One host-owned Git operation for a frozen integration attempt. The native
 * member supplies an idempotency key. The host selects the actual commits. */
export class BotGitIntegrationService {
  constructor(private readonly d:{store:AgentStore;attempts:BotAttemptService;inputs:M14GitInputAuthority;
    git:Pick<GitWorkspaces,'applyManagedFastForward'>;artifacts:Pick<M14GitArtifactAuthority,'verifyGit'|'observeIntegration'>},private readonly now=Date.now){}
  private get db(){return this.d.store.sqlite;}
  private event(row:ExecutionAttemptRow,kind:string){
    const entries=z.array(z.object({payload_json:z.string()})).max(1).parse(this.db.prepare(`SELECT payload_json FROM bot_work_events
      WHERE work_id=? AND work_run_id=? AND causation_id=? AND kind=? AND authority='host'`).all(row.work_id,row.work_run_id,row.id,kind));
    return entries.length?JSON.parse(entries[0].payload_json):null;
  }
  private record(row:ExecutionAttemptRow,kind:string,payload:unknown){
    workEvent(this.db,row.work_id,row.work_run_id,kind,'host',row.id,payload,this.now());
  }
  private facts(actor:z.infer<typeof originalSource>,row:ExecutionAttemptRow){
    return {attemptId:row.id,contractDigest:row.contract_digest,inputDigest:row.input_digest,
      actor:{taskId:actor.taskId,runId:actor.runId,turnId:actor.turnId,bindingId:actor.bindingId,nativeBindingId:actor.nativeBindingId,
        nativeTurnId:actor.nativeTurnId,generation:actor.generation},target:this.d.inputs.integrationCandidate(row)};
  }
  private original(row:ExecutionAttemptRow,digest:string){
    const saved=this.event(row,intentKind);
    if(!saved)return null;
    const intent=intentSchema.parse(saved);
    if(intent.digest!==digest||botCanonicalDigest(intent.facts)!==digest)throw Error('原 Git 集成意图与当前实际版本不符');
    return intent;
  }
  private applied(row:ExecutionAttemptRow,intent:z.infer<typeof intentSchema>){
    const saved=this.event(row,receiptKind);
    if(!saved)throw Error('实际 Git 集成原结果待核，保留原工作副本和原键');
    const receipt=receiptSchema.parse(saved);
    if(receipt.operationId!==intent.operationId||receipt.intentDigest!==intent.digest||receipt.candidate.operationRef||
      receipt.observationDigest!==botCanonicalDigest(receipt.observation))throw Error('原 Git 集成效果收据不可核');
    return receipt;
  }
  // This is historical attribution only. Never reconstitute a live actor,
  // release a held admission or infer a successful turn from a Git operation.
  private interruptedSource(row:ExecutionAttemptRow){
    return originalSource.parse(this.db.prepare(`SELECT w.project_id AS projectId,b.id AS bindingId,b.task_id AS taskId,
      r.run_id AS runId,r.binding_id AS nativeBindingId,r.generation,t.turn_id AS turnId,t.native_turn_id AS nativeTurnId
      FROM bot_work_runs w JOIN bot_work_actor_bindings b ON b.work_run_id=w.id AND b.work_id=w.work_id
      JOIN capability_runs r ON r.task_id=b.task_id AND r.project_id=w.project_id
      JOIN agent_turns t ON t.task_id=b.task_id AND t.run_id=r.run_id
      JOIN bot_admissions a ON a.work_run_id=w.id AND a.task_id=b.task_id AND a.turn_id=t.turn_id AND a.run_id=r.run_id
      WHERE w.work_id=? AND w.id=? AND w.current_plan_revision_id=? AND w.ended_at IS NULL AND w.state='awaiting-continue'
        AND b.phase='accepted' AND b.state='active' AND b.node_key=? AND b.instance_id=? AND b.instance_revision_id=?
        AND b.task_id=? AND r.run_id=? AND t.turn_id=? AND a.attempt_id=? AND a.state='unknown'
        AND r.state='orphaned' AND r.ended_at IS NOT NULL AND t.status='unknown' AND t.error_code='HOST_RESTARTED'
        AND NOT EXISTS (SELECT 1 FROM capability_runs live WHERE live.task_id=b.task_id AND live.ended_at IS NULL)`)
      .get(row.work_id,row.work_run_id,row.plan_revision_id,row.node_key,row.member_id,row.member_revision_id,
        row.agent_task_id,row.agent_run_id,row.agent_turn_id,row.id));
  }
  /** A crash may leave a completed ref update between the durable intent and
   * its receipt. Only observe the old operation. Never run a Git write here. */
  recover(){
    const pending=this.db.prepare(`SELECT DISTINCT i.causation_id FROM bot_work_events i
      WHERE i.kind=? AND i.authority='host' AND NOT EXISTS (
        SELECT 1 FROM bot_work_events d WHERE d.kind=? AND d.authority='host'
        AND d.work_id=i.work_id AND d.work_run_id=i.work_run_id AND d.causation_id=i.causation_id)`)
      .pluck().all(intentKind,receiptKind);
    for(const id of pending){
      try{
        const row=this.d.attempts.row(botAttemptIdSchema.parse(id));
        const source=this.interruptedSource(row),facts=this.facts(source,row),digest=botCanonicalDigest(facts);
        const intent=this.original(row,digest);
        if(!intent||facts.target.baseCommit===facts.target.commitSha)continue;
        const {workspaceId,commitSha,baseCommit,physical}=facts.target;
        const candidate={workspaceId,commitSha};
        const {proof,branch}=this.d.artifacts.observeIntegration(source.projectId,row,candidate,intent.operationId);
        if(proof.baseCommit!==baseCommit||proof.commitSha!==commitSha||proof.workspaceId!==workspaceId)continue;
        this.d.inputs.verifyCandidate(row,proof);
        const observation={before:baseCommit,after:commitSha,branch,...physical,recovered:true};
        this.db.transaction(()=>{
          const latest=this.d.attempts.row(row.id);
          if(this.event(latest,receiptKind)||this.original(latest,digest)?.operationId!==intent.operationId||
            botCanonicalDigest(this.facts(this.interruptedSource(latest),latest))!==digest)return;
          this.record(latest,receiptKind,{operationId:intent.operationId,intentDigest:digest,candidate,
            proofDigest:proof.receiptDigest,observation,observationDigest:botCanonicalDigest(observation)});
        }).immediate();
      }catch{/* Keep an unverifiable result pending under its original key. */}
    }
  }
  async integrate(source:BotPlanActor,input:unknown,signal?:AbortSignal){
    const request=gitIntegrationRequestSchema.parse(input);
    const current=()=>{
      signal?.throwIfAborted();
      const {actor,row}=this.d.attempts.verifyActor(source,request.attemptId,'integrate-git');
      const facts=this.facts(actor,row);
      return {actor,row,facts,digest:botCanonicalDigest(facts)};
    };
    const {actor,row,facts,digest}=current(),target=facts.target;
    const candidate={workspaceId:target.workspaceId,commitSha:target.commitSha};
    const old=this.original(row,digest);
    if(old){
      if(old.clientRequestId!==request.clientRequestId)throw Error('集成尝试已有原请求键');
      const receipt=this.applied(row,old);
      const proof=this.d.artifacts.verifyGit(actor,row,candidate);
      this.d.inputs.verifyCandidate(row,proof);
      this.assertReceipt(receipt,candidate,proof);
      return {operationId:old.operationId,gitCandidate:candidate,proofDigest:receipt.proofDigest};
    }
    const operationId=randomUUID();
    this.db.transaction(()=>{
      this.d.attempts.activate(source,request.attemptId,'integrate-git');
      if(this.event(row,intentKind))throw Error('实际集成原请求已登记');
      this.record(row,intentKind,{operationId,clientRequestId:request.clientRequestId,digest,facts});
    }).immediate();
    const authorize=()=>{
      if(current().digest!==digest)throw Error('实际集成输入或实际回合在动作前已变化');
    };
    const observation=await this.d.git.applyManagedFastForward({taskId:actor.taskId,workspaceId:target.workspaceId,before:target.baseCommit,
      after:target.commitSha,operationId,authorize,signal});
    authorize();
    const proof=this.d.artifacts.verifyGit(actor,row,candidate);
    this.d.inputs.verifyCandidate(row,proof);
    const proofDigest=proof.receiptDigest;
    this.db.transaction(()=>{
      this.d.attempts.verifyActor(source,request.attemptId,'integrate-git');
      this.record(row,receiptKind,{operationId,intentDigest:digest,candidate,proofDigest,observation,observationDigest:botCanonicalDigest(observation)});
    }).immediate();
    return {operationId,gitCandidate:candidate,proofDigest};
  }
  private assertReceipt(receipt:z.infer<typeof receiptSchema>,candidate:BotGitCandidate,proof:GitArtifactProof){
    if(candidate.operationRef||botCanonicalDigest(receipt.candidate)!==botCanonicalDigest(candidate)||receipt.proofDigest!==proof.receiptDigest)
      throw Error('真实 Git 候选与原宿主集成效果不符');
  }
  /** Read-only attribution for a completed integration. The publisher is no
   * longer a live actor. A matching SHA or upstream review alone cannot prove
   * that the host moved this branch for the current, reviewed version. */
  verifyRetained(target:BotArtifactView):boolean{
    try{
      const proof=target.gitProof;
      if(!target.current||target.template.kind!=='implementation'||!proof||proof.nativeCommand||proof.baseCommit===proof.commitSha)return false;
      const row=this.d.attempts.row(target.attemptId);
      if(row.work_id!==target.workId||row.work_run_id!==target.workRunId||row.node_key!==target.nodeKey||
        row.member_id!==target.authorId||row.agent_task_id!==target.source.taskId||row.agent_run_id!==target.source.runId||
        row.agent_turn_id!==target.source.turnId||row.input_digest!==botCanonicalDigest(target.inputs)||
        this.d.attempts.latestForNode(row.work_run_id,row.node_key)?.id!==row.id||!this.d.attempts.terminalVerified(row))return false;
      const source=originalSource.parse(this.db.prepare(`SELECT w.project_id AS projectId,b.id AS bindingId,b.task_id AS taskId,
        r.run_id AS runId,r.binding_id AS nativeBindingId,r.generation,t.turn_id AS turnId,t.native_turn_id AS nativeTurnId
        FROM bot_work_runs w JOIN bot_work_actor_bindings b ON b.work_run_id=w.id AND b.work_id=w.work_id
        JOIN capability_runs r ON r.task_id=b.task_id AND r.project_id=w.project_id
        JOIN agent_turns t ON t.task_id=b.task_id AND t.run_id=r.run_id
        JOIN bot_admissions a ON a.work_run_id=w.id AND a.task_id=b.task_id AND a.turn_id=t.turn_id AND a.run_id=r.run_id
        WHERE w.work_id=? AND w.id=? AND w.current_plan_revision_id=? AND b.id=? AND b.phase='accepted' AND b.state='active'
          AND b.node_key=? AND b.instance_id=? AND b.instance_revision_id=? AND b.task_id=? AND r.run_id=? AND t.turn_id=?
          AND a.attempt_id=? AND a.member_id=b.instance_id AND a.state='released' AND t.status='completed'`)
        .get(row.work_id,row.work_run_id,row.plan_revision_id,target.actorBindingId,row.node_key,row.member_id,row.member_revision_id,
          row.agent_task_id,row.agent_run_id,row.agent_turn_id,row.id));
      const events=z.array(z.object({kind:z.string(),payload_json:z.string()})).length(3).parse(this.db.prepare(`
        SELECT kind,payload_json FROM bot_work_events WHERE work_id=? AND work_run_id=? AND authority='host'
          AND ((causation_id=? AND kind IN (?,?)) OR (causation_id=? AND kind='artifact-version-submitted')) ORDER BY seq`)
        .all(row.work_id,row.work_run_id,row.id,intentKind,receiptKind,target.ref.versionId));
      if(events[0].kind!==intentKind||events[1].kind!==receiptKind||events[2].kind!=='artifact-version-submitted')return false;
      const published=JSON.parse(events[2].payload_json);
      if(published.attemptId!==row.id||published.artifactId!==target.artifactId||published.ordinal!==target.ref.ordinal||
        published.digest!==target.ref.digest)return false;
      const facts=this.facts(source,row),expected=facts.target;
      if(expected.outputKey!==target.outputKey||expected.workspaceId!==proof.workspaceId||
        expected.baseCommit!==proof.baseCommit||expected.commitSha!==proof.commitSha)return false;
      const intent=this.original(row,botCanonicalDigest(facts));
      if(!intent)return false;
      const receipt=this.applied(row,intent),candidate={workspaceId:proof.workspaceId,commitSha:proof.commitSha};
      this.assertReceipt(receipt,candidate,proof);
      const observed=this.d.artifacts.observeIntegration(source.projectId,row,candidate,intent.operationId,true);
      return botCanonicalDigest(observed.proof)===botCanonicalDigest(proof)&&
        receipt.observationDigest===botCanonicalDigest({before:proof.baseCommit,after:proof.commitSha,branch:observed.branch,...expected.physical});
    }catch{return false;}
  }
  verifyPublication(actor:ActualBotActor,row:ExecutionAttemptRow,candidate:BotGitCandidate,proof:GitArtifactProof){
    const digest=botCanonicalDigest(this.facts(actor,row)),intent=this.original(row,digest);
    if(!intent)throw Error('实际集成产物缺原宿主集成意图');
    this.assertReceipt(this.applied(row,intent),candidate,proof);
  }
}
