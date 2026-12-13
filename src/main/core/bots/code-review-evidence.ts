import {z} from 'zod';
import {botArtifactRefSchema,botEvidenceProofSchema,botObserveCodeChangeSchema,type BotEvidenceProof} from '@shared/bot-execution';
import {botDigestSchema} from '@shared/bot-config';
import type {BotPlanActor} from '@shared/bot-plan';
import {managedContextIdentitySchema,type ManagedContextController} from '../agent/managed-context';
import {botActorContextIdentity,reviewInputRef} from './context-runtime';
import {assertArtifactReadable,type BotArtifactRepository} from './artifact-repository';
import type {BotAttemptService,ExecutionAttemptRow} from './attempt-service';
import type {BotQualityService} from './quality-service';
import type {ActualBotActor} from './actor-service';
import type {EvidenceAuthority} from './evidence-service';
import {botCanonicalDigest} from './content-store';
import {workEvent} from './work-ledger';
import {projectSnapshotFilePathSchema} from './project-snapshot-inputs';

const prefix='code-review:',eventKind='independent-code-review-observed';
const sourceSchema=managedContextIdentitySchema.pick({taskId:true,runId:true,turnId:true});
const readProofSchema=z.object({
  identity:managedContextIdentitySchema,effectReceiptId:z.uuid(),contextReceiptId:z.uuid(),inputReadReceiptId:z.uuid(),
  ref:z.string(),digest:botDigestSchema,inputReceiptDigest:botDigestSchema,totalBytes:z.number().int().positive(),
}).strict();
const changedFileSchema=z.object({path:projectSnapshotFilePathSchema,binary:z.boolean(),added:z.number().int().nonnegative().nullable(),removed:z.number().int().nonnegative().nullable()});
const impactSchema=z.object({files:z.array(changedFileSchema).max(20_480),writePaths:z.array(projectSnapshotFilePathSchema).max(128)}).strict();
const recordedSchema=z.object({
  input:botObserveCodeChangeSchema,read:readProofSchema,contract:botDigestSchema,inputDigest:botDigestSchema,
  commit:z.string(),gitReceipt:botDigestSchema,checkDigest:botDigestSchema,actorBindingId:z.uuid(),memberRevisionId:z.string(),
  impact:impactSchema.optional(),
}).strict();
type Check=z.infer<typeof botObserveCodeChangeSchema>;
type Record=z.infer<typeof recordedSchema>;
type Source=z.infer<typeof sourceSchema>;
const reviewObservationStatus={PASS:'pass',FAIL:'fail',BLOCKED:'blocked'} as const;
const same=(a:unknown,b:unknown)=>botCanonicalDigest(a)===botCanonicalDigest(b);
const checkDigest=(input:Check)=>botCanonicalDigest('kind' in input?{kind:input.kind,target:input.target}:{binding:input.binding,target:input.target});

/** Original professional judgment of the bound reviewer. The host verifies
 * the immutable report, exact Git citation and actual read, not the meaning
 * or behavior of arbitrary code. QA and author validation are separate. */
export class CodeReviewEvidence implements EvidenceAuthority {
  constructor(private readonly d:{attempts:BotAttemptService;artifacts:BotArtifactRepository;quality:BotQualityService;
    context:Pick<ManagedContextController,'originalEffectInput'>},private readonly now=Date.now){}
  private get db(){return this.d.artifacts.db;}
  owns(ref:string){return ref.startsWith(prefix);}
  private targets(row:ExecutionAttemptRow,input:Check,source:Source,retained=false){
    const target=this.d.artifacts.exact(row.work_run_id,input.target,true),report=this.d.artifacts.exact(row.work_run_id,input.report,true);
    if(input.attemptId!==row.id||!target.gitProof||report.attemptId!==row.id||report.authorId!==row.member_id||
      report.template.kind!=='review'||!same(report.source,source))throw Error('原代码审阅缺当前 Git 成果或本实际回合的独立报告');
    this.d.artifacts.assertInputsCurrent(row.work_run_id,target.inputs);
    this.d.artifacts.assertInputsCurrent(row.work_run_id,report.inputs);
    const scope='kind' in input?this.d.quality.ordinaryBugImpactForAttempt(row,target):this.d.quality.codeReviewDimensions(row,target,input.binding,retained);
    if(!scope)throw Error('普通 Bug 影响核验只对当前已领取成果的独立业务覆盖成员开放');
    assertArtifactReadable(this.db,target,scope.projectId,scope.teamId);
    assertArtifactReadable(this.db,report,scope.projectId,scope.teamId);
    if('dimensions' in scope&&(input.dimensions.length!==scope.dimensions.length||!scope.dimensions.every(key=>input.dimensions.some(d=>d.name===key))))
      throw Error('原代码审阅必须覆盖同一冻结检查的各个维度');
    return {target,report,git:target.gitProof,writePaths:'writePaths' in scope?scope.writePaths:undefined};
  }
  private verifyRead(read:Record['read']){
    const get=(id:string)=>{
      const event=z.object({seq:z.number().int(),payload:z.string()}).parse(this.db.prepare(
        "SELECT seq,payload FROM agent_events WHERE task_id=? AND event_type='managed_context.receipt' AND json_extract(payload,'$.receiptId')=?").get(read.identity.taskId,id));
      const payload=z.object({...managedContextIdentitySchema.shape,receiptId:z.uuid()}).passthrough().parse(JSON.parse(event.payload));
      if(!same(managedContextIdentitySchema.strip().parse(payload),read.identity)||payload.receiptId!==id)
        throw Error('原代码审阅的读取收据身份已变化');
      return {...event,payload};
    };
    const current=get(read.contextReceiptId),input=get(read.inputReadReceiptId),effect=get(read.effectReceiptId);
    const offered=z.array(z.object({ref:z.string(),digest:botDigestSchema,fullReadRequired:z.boolean().optional()})).parse(current.payload.requiredInputs);
    if(current.payload.source!=='current-read'||input.payload.source!=='input-read'||input.payload.mode!=='full-read'||input.payload.complete!==true||
      input.payload.contextReceiptId!==read.contextReceiptId||input.payload.inputRef!==read.ref||input.payload.inputDigest!==read.digest||
      input.payload.totalBytes!==read.totalBytes||effect.payload.source!=='before-effect'||effect.payload.action!=='observe-code-review'||
      effect.payload.contextReceiptId!==read.contextReceiptId||effect.payload.inputReceiptDigest!==read.inputReceiptDigest||
      !offered.some(item=>item.ref===read.ref&&item.digest===read.digest&&item.fullReadRequired)||
      !(current.seq<input.seq&&input.seq<effect.seq))throw Error('原代码审阅缺同一受控动作的已读完整差异');
  }
  private proof(source:Source,row:ExecutionAttemptRow,ref:string,retained=false){
    if(!this.owns(ref))throw Error('原代码审阅引用不可核');
    const id=z.uuid().parse(ref.slice(prefix.length));
    const event=z.object({payload_json:z.string(),persisted_at:z.number().int().nonnegative()}).parse(this.db.prepare(
      "SELECT payload_json,persisted_at FROM bot_work_events WHERE id=? AND work_id=? AND work_run_id=? AND kind=? AND authority='host'").get(id,row.work_id,row.work_run_id,eventKind));
    const record=recordedSchema.parse(JSON.parse(event.payload_json)),{input,read}=record;
    const {report,git,writePaths}=this.targets(row,input,source,retained);
    if(!same(sourceSchema.strip().parse(read.identity),source)||
      row.agent_task_id!==source.taskId||row.agent_run_id!==source.runId||row.agent_turn_id!==source.turnId||
      report.actorBindingId!==record.actorBindingId||row.member_revision_id!==record.memberRevisionId||
      record.contract!==row.contract_digest||record.inputDigest!==row.input_digest||record.commit!==git.commitSha||
      record.gitReceipt!==git.receiptDigest||record.checkDigest!==checkDigest(input)||read.ref!==reviewInputRef(input.target.versionId))
      throw Error('原代码审阅的实际尝试、报告或 Git 权限已变化');
    this.verifyRead(read);
    const original={originalOperationId:ref,originalDigest:botCanonicalDigest({id,record,time:event.persisted_at}),observedAt:event.persisted_at,
      fullOutput:{ref,digest:botCanonicalDigest({report:report.ref,statement:input.dimensions,material:read.digest}),complete:true}};
    if('kind' in input){
      const impact=record.impact;
      if(!impact||!writePaths||!same(writePaths,impact.writePaths))throw Error('当前候选实际差异的原授权写入范围已变化');
      const escaped=impact.files.some(file=>!writePaths.some(path=>file.path===path||file.path.startsWith(path+'/')));
      const unknown=!impact.files.length||!writePaths.length||impact.files.some(file=>file.binary||file.added===null||file.removed===null);
      const decision=(writePaths.length>0&&escaped)||input.dimensions.some(d=>d.verdict==='FAIL')?'fail':
        unknown||input.dimensions.some(d=>d.verdict==='BLOCKED')?'blocked':'pass';
      return botEvidenceProofSchema.parse({...original,observations:[{kind:'change-fact',key:'ordinary-bug-impact',target:input.target,status:decision,
        changeFact:'ordinary-bug-bounded-diff',detail:decision==='pass'?'已核实际 Git 差异全部在冻结授权范围内，独立业务影响核验通过：'+report.ref.versionId:
          decision==='fail'?'实际 Git 差异超出冻结范围或独立业务影响核验指出不符合普通 Bug 条件':'实际差异范围或独立业务影响尚有未证实项目'}]});
    }
    if(record.impact)throw Error('原代码审阅记录含不属于原检查的影响数据');
    return botEvidenceProofSchema.parse({...original,
      reviewScope:{binding:input.binding,report:input.report},
      observations:input.dimensions.map(d=>({kind:'review-observation',key:d.name,target:input.target,status:reviewObservationStatus[d.verdict],
        changeFact:null,detail:'独立审阅判断（已核准确 Git 资料及报告）：'+d.analysis}))});
  }
  observe(source:BotPlanActor,raw:unknown){
    const input=botObserveCodeChangeSchema.parse(raw);
    return this.db.transaction(()=>{
      const {actor,row}=this.d.attempts.activate(source,input.attemptId,'observe-code-review');
      const actual=sourceSchema.strip().parse(actor),causation=prefix+botCanonicalDigest({attemptId:row.id,key:input.clientRequestId});
      const previous=z.object({id:z.uuid(),payload_json:z.string()}).optional().parse(this.db.prepare(
        "SELECT id,payload_json FROM bot_work_events WHERE work_id=? AND work_run_id=? AND kind=? AND authority='host' AND causation_id=?").get(row.work_id,row.work_run_id,eventKind,causation));
      if(previous){
        if(!same(recordedSchema.parse(JSON.parse(previous.payload_json)).input,input))throw Error('原独立代码审阅键已用于其他意图');
        const operationRef=prefix+previous.id;
        return {operationRef,proof:this.proof(actual,row,operationRef),duplicate:true};
      }
      const exactCheck=checkDigest(input);
      if(this.db.prepare(`SELECT 1 FROM bot_work_events WHERE work_id=? AND work_run_id=? AND kind=? AND authority='host'
        AND json_extract(payload_json,'$.input.attemptId')=? AND json_extract(payload_json,'$.checkDigest')=?`)
        .get(row.work_id,row.work_run_id,eventKind,row.id,exactCheck))
        throw Error('该版本的原独立判断已记录，请使用原请求读取回执');
      const {git,report,writePaths}=this.targets(row,input,actual);
      if(report.actorBindingId!==actor.bindingId)throw Error('原代码审阅报告不属于当前实际绑定');
      const {bytes,...grant}=this.d.context.originalEffectInput(botActorContextIdentity(actor),'observe-code-review',reviewInputRef(input.target.versionId));
      const material=z.object({target:botArtifactRefSchema,baseCommit:z.string(),commit:z.string(),patch:z.string().min(1),files:z.unknown().optional()}).parse(JSON.parse(bytes.toString('utf8')));
      if(!same(material.target,input.target)||material.baseCommit!==git.baseCommit||material.commit!==git.commitSha)
        throw Error('已读代码差异与当前准确成果不符');
      const sourceMaterial=material.patch.split(/^diff --git /m).flatMap(file=>[
        ...file.split(/^@@ [^\n]+\n/m).slice(1),
        ...(file.match(/^(?:old mode|new mode|new file mode|deleted file mode) \d{6}$/gm)??[]),
      ]);
      if(input.dimensions.some(d=>!sourceMaterial.some(hunk=>hunk.includes(d.excerpt))))
        throw Error('审阅引用不在已读准确差异原文，请在每维引用单个变更段正文内的连续片段或一行文件模式变更');
      const impact=writePaths?impactSchema.parse({files:material.files,writePaths}):undefined;
      const record=recordedSchema.parse({input,read:{...grant,totalBytes:bytes.length},contract:row.contract_digest,inputDigest:row.input_digest,
        commit:git.commitSha,gitReceipt:git.receiptDigest,checkDigest:exactCheck,actorBindingId:actor.bindingId,memberRevisionId:actor.memberRevisionId,
        ...(impact?{impact}:{})});
      workEvent(this.db,row.work_id,row.work_run_id,eventKind,'host',causation,record,this.now());
      const id=z.uuid().parse(this.db.prepare("SELECT id FROM bot_work_events WHERE work_id=? AND work_run_id=? AND kind=? AND authority='host' AND causation_id=?")
        .pluck().get(row.work_id,row.work_run_id,eventKind,causation));
      const operationRef=prefix+id;
      return {operationRef,proof:this.proof(actual,row,operationRef),duplicate:false};
    }).immediate();
  }
  resolve(actor:ActualBotActor,row:ExecutionAttemptRow,ref:string){
    if(actor.workRunId!==row.work_run_id||actor.memberId!==row.member_id||actor.memberRevisionId!==row.member_revision_id)
      throw Error('原代码审阅不属于当前实际成员版本');
    return this.proof(sourceSchema.strip().parse(actor),row,ref);
  }
  verifyRetained(source:Source,row:ExecutionAttemptRow,proof:BotEvidenceProof){
    try{return same(this.proof(source,row,proof.originalOperationId,true),proof);}catch{return false;}
  }
}
