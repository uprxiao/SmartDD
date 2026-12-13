import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { botDigestSchema,botReferenceIdSchema } from '@shared/bot-config';
import { botWorkRunIdSchema } from '@shared/bot-work';
import { botAttemptIdSchema,botEvidenceIdSchema,botEvidenceProofSchema,botRegisterEvidenceSchema,type BotEvidenceProof } from '@shared/bot-execution';
import type { BotPlanActor } from '@shared/bot-plan';
import { BotAttemptService,type ExecutionAttemptRow } from './attempt-service';
import { BotArtifactRepository,type BotArtifactView } from './artifact-repository';
import { botCanonicalDigest } from './content-store';
import { workEvent } from './work-ledger';
import type { ActualBotActor } from './actor-service';
import type { NativeCommandObservation } from './native-command-observation';
const rowSchema=z.object({
  id:botEvidenceIdSchema,work_run_id:botWorkRunIdSchema,attempt_id:botAttemptIdSchema,origin_task_id:botReferenceIdSchema,
  origin_run_id:botReferenceIdSchema,origin_turn_id:botReferenceIdSchema,operation_ref:botReferenceIdSchema,original_operation_id:botReferenceIdSchema,
  proof_json:z.string(),proof_digest:botDigestSchema,created_at:z.number().int(),
});
type EvidenceRow=z.infer<typeof rowSchema>;
export interface EvidenceAuthority {
  // Must resolve the original actual host/native tool receipt and its
  // complete output in this exact attempt. Model text or a caller hash is
  // not evidence. No production adapter is inferred from a desired outcome.
  resolve(actor:ActualBotActor,attempt:ExecutionAttemptRow,operationRef:string):BotEvidenceProof;
  verifyRetained?(source:{taskId:string;runId:string;turnId:string},attempt:ExecutionAttemptRow,proof:BotEvidenceProof):boolean;
  list?(actor:ActualBotActor,attempt:ExecutionAttemptRow,before:number):{
    entries:{operationRef:string;type:string;ordinal:number;status:string;complete:boolean;detail:string;command?:NativeCommandObservation}[];before:number|null
  };
}
export class BotEvidenceService {
  private deferredMissing?:(attempt:ExecutionAttemptRow,target:BotArtifactView,paths:readonly string[])=>void;
  constructor(private readonly attempts:BotAttemptService,private readonly repository:BotArtifactRepository,
    private authority?:EvidenceAuthority,private readonly now:()=>number=Date.now){}
  attachAuthority(authority:EvidenceAuthority){if(this.authority)throw new Error('原证据适配已装配');this.authority=authority;}
  attachDeferredMissing(verifier:(attempt:ExecutionAttemptRow,target:BotArtifactView,paths:readonly string[])=>void){
    if(this.deferredMissing)throw Error('延期物理核验器已装配');this.deferredMissing=verifier;
  }
  private get db(){return this.repository.db;}
  private view(row:EvidenceRow){
    const proof=botEvidenceProofSchema.parse(JSON.parse(row.proof_json));
    if(proof.originalOperationId!==row.original_operation_id||botCanonicalDigest(proof)!==row.proof_digest)throw new Error('原实际证据摘要不符');
    return {id:row.id,workRunId:row.work_run_id,attemptId:row.attempt_id,
      source:{taskId:row.origin_task_id,runId:row.origin_run_id,turnId:row.origin_turn_id},operationRef:row.operation_ref,proof,createdAt:row.created_at};
  }
  get(runId:string,id:string){
    const raw=this.db.prepare('SELECT * FROM bot_operation_evidence WHERE id=? AND work_run_id=?').get(id,runId);
    if(!raw)throw new Error('证据不属于指定 WorkRun');return this.view(rowSchema.parse(raw));
  }
  list(runId:string){
    return z.array(rowSchema).parse(this.db.prepare('SELECT * FROM bot_operation_evidence WHERE work_run_id=? ORDER BY created_at,rowid').all(runId)).map(row=>this.view(row));
  }
  currentEvidence(runId:string,id:string){
    const row=this.get(runId,id),attempt=this.attempts.row(row.attemptId);
    if(!this.authority?.verifyRetained?.(row.source,attempt,row.proof))throw new Error('原实际证据或完整原件目前不可核');
    return row;
  }
  registeredOperation(runId:string,attemptId:string,operationRef:string){
    const row=this.db.prepare('SELECT * FROM bot_operation_evidence WHERE work_run_id=? AND attempt_id=? AND operation_ref=?').get(runId,attemptId,operationRef);
    return row?this.view(rowSchema.parse(row)):null;
  }
  forAttempt(runId:string,attemptId:string){return this.list(runId).filter(row=>row.attemptId===attemptId);}
  originalOperations(actor:ActualBotActor,before=Number.MAX_SAFE_INTEGER){
    const attempt=this.attempts.hostCurrentAttempt(actor);
    if(!Number.isSafeInteger(before)||before<1||!attempt||!this.authority?.list)throw Error('本实际尝试原操作目录不可核');
    return this.authority.list(actor,attempt.row,before);
  }
  register(source:BotPlanActor,input:unknown){
    const d=botRegisterEvidenceSchema.parse(input);
    return this.db.transaction(()=>{
      const {actor,row,current}=this.attempts.activate(source,d.attemptId,'register-evidence');
      const prior=this.db.prepare('SELECT * FROM bot_operation_evidence WHERE attempt_id=? AND operation_ref=?').get(row.id,d.operationRef);
      if(prior)return this.view(rowSchema.parse(prior));
      if(!this.authority)throw new Error('实际证据来源尚不可核');
      const proof=botEvidenceProofSchema.parse(this.authority.resolve(actor,row,d.operationRef));
      if(proof.observations.some(o=>o.status==='pass'||o.status==='fail')&&proof.fullOutput?.complete!==true)throw new Error('缺完整原始证据，不得产生明确通过或失败');
      if(new Set(proof.observations.map(o=>botCanonicalDigest({kind:o.kind,key:o.key,target:o.target,changeFact:o.changeFact}))).size!==proof.observations.length)
        throw new Error('同一原操作中的逻辑证据重复或冲突');
      for(const observation of proof.observations){
        const target=observation.target?this.repository.exact(row.work_run_id,observation.target,true):null;
        if(observation.kind==='validation-deferred'){
          const contract=current.node.contract.task.validation.find(v=>v.key===observation.key)?.defer;
          if(proof.fullOutput?.complete!==true||!contract||!target||target.attemptId!==row.id||target.authorId!==actor.memberId||
            target.outputKey!==contract.authoredOutputKey||target.template.kind!=='implementation'||
            botCanonicalDigest(observation.deferredMissing)!==botCanonicalDigest(contract.missing))
            throw new Error('延期须具备完整实际原证、当前本票实现及完全匹配的冻结未来依赖');
          if(!this.deferredMissing)throw Error('延期实际物理工作副本缺失事实不可核');
          this.deferredMissing(row,target,contract.missing.map(m=>m.path));
        }
      }
      const digest=botCanonicalDigest(proof);
      const existing=this.db.prepare('SELECT * FROM bot_operation_evidence WHERE work_run_id=? AND original_operation_id=?').get(row.work_run_id,proof.originalOperationId);
      if(existing){
        const original=rowSchema.parse(existing);
        if(original.attempt_id!==row.id||original.proof_digest!==digest)throw new Error('原实际操作已经绑定其他尝试或证据');
        return this.view(original);
      }
      const id=botEvidenceIdSchema.parse(randomUUID()),time=this.now();
      this.db.prepare('INSERT INTO bot_operation_evidence(id,work_run_id,attempt_id,origin_task_id,origin_run_id,origin_turn_id,operation_ref,original_operation_id,proof_json,proof_digest,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
        .run(id,row.work_run_id,row.id,actor.taskId,actor.runId,actor.turnId,d.operationRef,proof.originalOperationId,JSON.stringify(proof),digest,time);
      workEvent(this.db,row.work_id,row.work_run_id,'actual-evidence-registered','host',id,{attemptId:row.id,originalOperationId:proof.originalOperationId,proofDigest:digest},time);
      return this.get(row.work_run_id,id);
    }).immediate();
  }
}
