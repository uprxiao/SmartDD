import { randomUUID,createHash } from 'node:crypto';
import { z } from 'zod';
import { botDigestSchema,botReferenceIdSchema } from '@shared/bot-config';
import { botWorkRunIdSchema } from '@shared/bot-work';
import { botActualResultKeySchema,botActualResultProofSchema,botResultReceiptIdSchema,botAttemptIdSchema,type BotActualResultProof } from '@shared/bot-execution';
import { BotAttemptService,type ExecutionAttemptRow } from './attempt-service';
import { BotWorkService } from './work-service';
import { botCanonicalDigest } from './content-store';
import { workEvent } from './work-ledger';
import type {ActualBotActor} from './actor-service';

const rowSchema=z.object({
  id:botResultReceiptIdSchema,work_run_id:botWorkRunIdSchema,attempt_id:botAttemptIdSchema,task_id:botReferenceIdSchema,actual_attempt_id:botReferenceIdSchema,
  result_revision:z.number().int().positive(),proof_json:z.string(),proof_digest:botDigestSchema,state:z.enum(['unknown','received','consumed']),
  consumer_key:botReferenceIdSchema.nullable(),consumer_digest:botDigestSchema.nullable(),consumer_receipt_id:botResultReceiptIdSchema.nullable(),created_at:z.number().int(),
  consumed_at:z.number().int().nullable(),
});
type Row=z.infer<typeof rowSchema>;
export const resultConsumerSchema=z.object({key:botReferenceIdSchema,kind:z.enum(['artifact','quality-gate','attempt-terminal','decision']),
  targetId:botReferenceIdSchema,inputDigest:botDigestSchema}).strict();
export type ResultConsumer=z.infer<typeof resultConsumerSchema>;
export type ActualResultPart={ref:string;kind:'receipt'|'assistant-item';revision:number;digest:string;bytes:number};
export interface ResultAuthority {
  resolve(attempt:ExecutionAttemptRow,key:z.infer<typeof botActualResultKeySchema>):BotActualResultProof;
  verifyRetained(attempt:ExecutionAttemptRow,proof:BotActualResultProof):boolean;
  verifyConsumer(attempt:ExecutionAttemptRow,proof:BotActualResultProof,consumer:ResultConsumer):boolean;
  originalManifest?(attempt:ExecutionAttemptRow,proof:BotActualResultProof):ActualResultPart[];
  originalPart?(attempt:ExecutionAttemptRow,proof:BotActualResultProof,ref:string,offset:number):ActualResultPart&{offset:number;nextOffset:number|null;base64:string};
}
/** The actual M14 result revision is the identity, never the prose summary.
 * Observation, original unknown, receipt and consumption are separate. */
export class BotResultService {
  constructor(private readonly works:BotWorkService,private readonly attempts:BotAttemptService,
    private readonly authority?:ResultAuthority,private readonly now:()=>number=Date.now){}
  private get db(){return this.works.sqlite;}
  private view(row:Row){
    const proof=botActualResultProofSchema.parse(JSON.parse(row.proof_json));
    if(proof.key.taskId!==row.task_id||proof.key.attemptId!==row.actual_attempt_id||proof.key.resultRevision!==row.result_revision||botCanonicalDigest(proof)!==row.proof_digest)
      throw new Error('实际结果原身份或摘要不符');
    if(row.state==='consumed'&&(!row.consumer_key||!row.consumer_digest||!row.consumer_receipt_id||row.consumed_at===null))throw new Error('消费事实缺原收据');
    if(row.state!=='consumed'&&(row.consumer_key||row.consumer_digest||row.consumer_receipt_id||row.consumed_at!==null))throw new Error('未消费结果状态冲突');
    if((row.state==='unknown')!==(proof.status==='unknown'))throw new Error('实际结果与接收状态不符');
    let retainedVerified=false;try{retainedVerified=this.authority?.verifyRetained(this.attempts.row(row.attempt_id),proof)===true;}catch{/* Stored historical receipt stays visible, without a current completeness assertion. */}
    let consumerKind:ResultConsumer['kind']|null=null,consumerVerified=false;
    if(row.consumer_receipt_id){
      const event=this.db.prepare("SELECT payload_json FROM bot_work_events WHERE work_run_id=? AND kind='actual-result-consumed' AND authority='host' AND causation_id=?").pluck().get(row.work_run_id,row.consumer_receipt_id);
      if(typeof event==='string')try{
        const parsed=resultConsumerSchema.parse(JSON.parse(event).consumer);
        if(parsed.key===row.consumer_key&&botCanonicalDigest(parsed)===row.consumer_digest){
          consumerKind=parsed.kind;
          consumerVerified=retainedVerified&&this.authority?.verifyConsumer(this.attempts.row(row.attempt_id),proof,parsed)===true;
        }
      }catch{/* Keep the historical row, do not infer its consumer class. */}
    }
    return {id:row.id,workRunId:row.work_run_id,attemptId:row.attempt_id,proof,state:row.state,retainedVerified,
      consumer:row.consumer_receipt_id?{key:row.consumer_key,digest:row.consumer_digest,receiptId:row.consumer_receipt_id,consumedAt:row.consumed_at,kind:consumerKind,verified:consumerVerified}:null,createdAt:row.created_at};
  }
  private lookup(key:z.infer<typeof botActualResultKeySchema>){
    const raw=this.db.prepare('SELECT * FROM bot_actual_results WHERE task_id=? AND actual_attempt_id=? AND result_revision=?').get(key.taskId,key.attemptId,key.resultRevision);
    return raw?rowSchema.parse(raw):null;
  }
  private assertActual(attempt:ExecutionAttemptRow,key:z.infer<typeof botActualResultKeySchema>){
    if(attempt.agent_task_id!==key.taskId||attempt.agent_attempt_id!==key.attemptId||!attempt.delegation_id)throw new Error('结果不属于原实际 M14 尝试');
    const real=z.object({result_revision:z.number().int().nonnegative()}).optional().parse(this.db.prepare(`SELECT d.result_revision FROM agent_delegations d JOIN agent_delegation_attempts a ON a.delegation_id=d.delegation_id
      WHERE d.delegation_id=? AND d.child_task_id=? AND a.attempt_id=?`).get(attempt.delegation_id,key.taskId,key.attemptId));
    if(!real||real.result_revision<key.resultRevision)throw new Error('M14 尚无此实际结果修订');
  }
  observe(attemptId:string,input:unknown){
    const key=botActualResultKeySchema.parse(input);
    return this.db.transaction(()=>{
      const attempt=this.attempts.row(attemptId);this.assertActual(attempt,key);
      const prior=this.lookup(key);
      if(prior){
        if(prior.attempt_id!==attempt.id)throw new Error('原结果已绑定另一业务尝试');
        const current=this.view(prior);
        if(prior.state==='consumed'||(prior.state==='received'&&current.proof.fullOutput?.complete===true&&current.retainedVerified))return current;
        // An unknown is queried by the same original key. Only actual
        // evidence resolving that exact receipt may advance it.
        if(!this.authority)return current;
        const proof=botActualResultProofSchema.parse(this.authority.resolve(attempt,key));
        if(botCanonicalDigest(proof.key)!==botCanonicalDigest(key)||proof.originalDigest!==current.proof.originalDigest)throw new Error('原未知结果身份已变化');
        if(!this.authority.verifyRetained(attempt,proof))throw new Error('实际原件不可核');
        const nextDigest=botCanonicalDigest(proof);if(nextDigest===prior.proof_digest)return current;
        const lost=prior.state==='received'&&(proof.status==='unknown'||current.proof.fullOutput?.complete===true&&proof.fullOutput?.complete!==true);
        this.db.prepare("UPDATE bot_actual_results SET proof_json=?,proof_digest=?,state=? WHERE id=? AND state IN ('unknown','received')").run(JSON.stringify(proof),nextDigest,proof.status,prior.id);
        workEvent(this.db,attempt.work_id,attempt.work_run_id,lost?'actual-result-integrity-revised':'actual-result-recovered','host',prior.id,
          {key,priorDigest:prior.proof_digest,priorProof:current.proof,proofDigest:nextDigest,status:proof.status},this.now());
        return this.view(rowSchema.parse(this.lookup(key)));
      }
      if(!this.authority)throw new Error('实际原结果尚无可靠适配');
      const proof=botActualResultProofSchema.parse(this.authority.resolve(attempt,key));
      if(botCanonicalDigest(proof.key)!==botCanonicalDigest(key)||!this.authority.verifyRetained(attempt,proof))throw new Error('实际原请求或结果证明不符');
      const id=botResultReceiptIdSchema.parse(randomUUID()),time=this.now();
      this.db.prepare('INSERT INTO bot_actual_results(id,work_run_id,attempt_id,task_id,actual_attempt_id,result_revision,proof_json,proof_digest,state,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
        .run(id,attempt.work_run_id,attempt.id,key.taskId,key.attemptId,key.resultRevision,JSON.stringify(proof),botCanonicalDigest(proof),proof.status,time);
      workEvent(this.db,attempt.work_id,attempt.work_run_id,'actual-result-observed','host',id,{key,proofDigest:botCanonicalDigest(proof),status:proof.status},time);
      return this.view(rowSchema.parse(this.lookup(key)));
    }).immediate();
  }
  consume(workRunId:string,rawKey:unknown,rawConsumer:unknown){
    const key=botActualResultKeySchema.parse(rawKey),consumer=resultConsumerSchema.parse(rawConsumer),digest=botCanonicalDigest(consumer);
    return this.db.transaction(()=>{
      const row=this.lookup(key);
      if(!row||row.work_run_id!==workRunId)throw new Error('尚未接收指定原结果');
      const current=this.view(row);
      if(row.state==='consumed'){
        if(row.consumer_key!==consumer.key||row.consumer_digest!==digest)throw new Error('原结果已有不同消费回执');
        return current;
      }
      if(row.state!=='received'||current.proof.fullOutput?.complete!==true)throw new Error('原结果未知或必要完整原件缺失，只核原键');
      const attempt=this.attempts.row(row.attempt_id);this.assertActual(attempt,key);
      if(!this.authority?.verifyRetained(attempt,current.proof)||!this.authority.verifyConsumer(attempt,current.proof,consumer))
        throw new Error('当前实际消费目标或证据不符');
      const receiptId=botResultReceiptIdSchema.parse(randomUUID()),time=this.now();
      const changed=this.db.prepare("UPDATE bot_actual_results SET state='consumed',consumer_key=?,consumer_digest=?,consumer_receipt_id=?,consumed_at=? WHERE id=? AND state='received'").run(consumer.key,digest,receiptId,time,row.id);
      if(changed.changes!==1)throw new Error('实际结果消费竞争');
      workEvent(this.db,attempt.work_id,attempt.work_run_id,'actual-result-consumed','host',receiptId,{key,resultReceiptId:row.id,consumer,proofDigest:row.proof_digest},time);
      return this.view(rowSchema.parse(this.lookup(key)));
    }).immediate();
  }
  list(runId:string){
    return z.array(rowSchema).parse(this.db.prepare('SELECT * FROM bot_actual_results WHERE work_run_id=? ORDER BY created_at,rowid').all(runId)).map(row=>this.view(row));
  }
  private assertRecipient(actor:ActualBotActor,row:Row){
    const attempt=this.attempts.row(row.attempt_id);
    if(actor.phase!=='accepted'||actor.workRunId!==row.work_run_id||actor.workId!==attempt.work_id||
      actor.taskId!==attempt.source_task_id||actor.bindingId!==attempt.source_actor_id)throw Error('原结果不属于本实际派发来源');
    return attempt;
  }
  recipientResults(actor:ActualBotActor){
    if(actor.phase!=='accepted'||!actor.workRunId)throw Error('当前不是原正式派发来源');
    const rows=z.array(rowSchema).parse(this.db.prepare(`
      SELECT r.* FROM bot_actual_results r JOIN bot_execution_attempts a ON a.id=r.attempt_id
      WHERE r.work_run_id=? AND a.source_task_id=? AND a.source_actor_id=? ORDER BY r.created_at,r.rowid`).all(actor.workRunId,actor.taskId,actor.bindingId));
    return rows.map(row=>{this.assertRecipient(actor,row);return this.view(row);});
  }
  private recipientResult(actor:ActualBotActor,id:string){
    const row=rowSchema.parse(this.db.prepare('SELECT * FROM bot_actual_results WHERE id=? AND work_run_id=?').get(botResultReceiptIdSchema.parse(id),actor.workRunId)),attempt=this.assertRecipient(actor,row),current=this.view(row);
    this.assertActual(attempt,current.proof.key);
    if(!current.retainedVerified||current.proof.fullOutput?.complete!==true)throw Error('原结果未取得当前完整原件，只能继续核原键');
    return {row,attempt,current};
  }
  // Main-only original-result carrier for an already authorized supplement.
  // Callers must separately bind the new actual child to the original
  // one-shot decision. No renderer/tool may supply an arbitrary part ref.
  supplementOriginalInputs(previous:ExecutionAttemptRow,id:string){
    const row=rowSchema.parse(this.db.prepare('SELECT * FROM bot_actual_results WHERE id=? AND work_run_id=? AND attempt_id=?').get(botResultReceiptIdSchema.parse(id),previous.work_run_id,previous.id));
    const current=this.view(row);this.assertActual(previous,current.proof.key);
    if(current.state!=='consumed'||!current.retainedVerified||!current.consumer?.verified||current.consumer.kind!=='attempt-terminal'||current.proof.fullOutput?.complete!==true||
      !this.authority?.originalManifest||!this.authority.originalPart)throw Error('原补证结果缺完整原件和真实消费收据');
    const manifest=this.authority.originalManifest(previous,current.proof);
    if(!manifest.length||manifest.length>128||new Set(manifest.map(m=>m.ref)).size!==manifest.length||
      manifest.some(m=>!Number.isSafeInteger(m.bytes)||m.bytes<0)||manifest.reduce((n,m)=>n+m.bytes,0)>4*1024*1024)throw Error('原补证全文超出当前私有文档载体，保持待核不截断');
    const parts=manifest.map(m=>{
      const chunks:Buffer[]=[];let offset=0;
      while(true){
        const page=this.authority!.originalPart!(previous,current.proof,m.ref,offset),bytes=Buffer.from(page.base64,'base64');
        if(page.ref!==m.ref||page.kind!==m.kind||page.revision!==m.revision||page.digest!==m.digest||page.bytes!==m.bytes||page.offset!==offset||
          offset+bytes.length>m.bytes||page.nextOffset!==null&&(!bytes.length||page.nextOffset!==offset+bytes.length))
          throw Error('原补证原件页身份或覆盖范围不符');
        chunks.push(bytes);offset+=bytes.length;
        if(page.nextOffset===null)break;
      }
      const bytes=Buffer.concat(chunks);if(bytes.length!==m.bytes||createHash('sha256').update(bytes).digest('hex')!==m.digest)
        throw Error('原补证原件全文摘要不符');
      return {ref:'supplement-result:'+id+':'+m.ref,originalRef:m.ref,kind:m.kind,revision:m.revision,digest:m.digest,bytes,mime:'text/plain'};
    });
    return {resultId:id,proofDigest:botCanonicalDigest(current.proof),parts};
  }
  recipientManifest(actor:ActualBotActor,id:string){
    const {attempt,current}=this.recipientResult(actor,id);
    if(!this.authority?.originalManifest)throw Error('原始结果读取适配不可核');
    return {resultId:id,key:current.proof.key,proof:current.proof.fullOutput,parts:this.authority.originalManifest(attempt,current.proof)};
  }
  recipientPart(actor:ActualBotActor,id:string,ref:string,offset:number){
    const {attempt,current}=this.recipientResult(actor,id);
    if(!this.authority?.originalPart)throw Error('原始结果读取适配不可核');
    const part=this.authority.originalPart(attempt,current.proof,ref,offset),receiptId=randomUUID();
    this.db.transaction(()=>{
      // A read/delivery receipt is not a verified consumer or business
      // pass. It retains exact original part and actual recipient.
      workEvent(this.db,attempt.work_id,attempt.work_run_id,'actual-result-part-delivered','host',receiptId,{
        resultId:id,key:current.proof.key,proofDigest:botCanonicalDigest(current.proof),ref,partDigest:part.digest,offset:part.offset,
        bytes:Buffer.from(part.base64,'base64').length,totalBytes:part.bytes,nextOffset:part.nextOffset,recipient:{taskId:actor.taskId,runId:actor.runId,turnId:actor.turnId,bindingId:actor.bindingId}
      },this.now());
    }).immediate();
    return {...part,resultId:id,receiptId};
  }
}
