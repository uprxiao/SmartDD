import {z} from 'zod';
import {botDocumentCheckSchema,botPlanNodeKey,type BotPlanActor} from '@shared/bot-plan';
import {botArtifactRefSchema,botEvidenceProofSchema,botVerifyDocumentSchema,type BotEvidenceProof,type BotArtifactRef} from '@shared/bot-execution';
import type {ActualBotActor,BotActorService} from './actor-service';
import type {BotAttemptService,ExecutionAttemptRow} from './attempt-service';
import type {BotArtifactRepository,BotArtifactView} from './artifact-repository';
import type {BotPlanService} from './plan-service';
import type {EvidenceAuthority} from './evidence-service';
import {botCanonicalDigest} from './content-store';
import {markdownTemplate} from './work-markdown';
import {workEvent} from './work-ledger';

type VerifyInput=z.infer<typeof botVerifyDocumentSchema>;
type Check=z.infer<typeof botDocumentCheckSchema>;
type Source={taskId:string;runId:string;turnId:string};
const same=(a:unknown,b:unknown)=>botCanonicalDigest(a)===botCanonicalDigest(b);
const sourceSchema=z.object({taskId:z.string(),runId:z.string(),turnId:z.string()}).strict();
const factSchema=z.object({target:botArtifactRefSchema,contractDigest:z.string(),check:botDocumentCheckSchema,
  kind:z.enum(['validation','review-observation']),key:z.string(),actual:z.string().nullable(),status:z.enum(['pass','fail']),detail:z.string()}).strict();
const retainedSchema=z.object({source:sourceSchema,input:botVerifyDocumentSchema,attemptId:z.string(),fact:factSchema}).strict();
const prefix='document-check:';

/** Verify exact text in a sealed, host-constructed Markdown section. This
 * is deliberately NOT a validator of general professional correctness.
 * Ambiguous, missing or injected headings do not produce a false PASS. */
export function observeDocumentText(artifact:Pick<BotArtifactView,'template'|'markdown'>,check:Check){
  const boundary=artifact.markdown.indexOf('\n---\n',4);
  const headings=markdownTemplate(artifact.template.kind).sections.map(([key,title])=>({key,marker:'\n## '+title+'\n\n'}));
  const body=boundary<0?'':artifact.markdown.slice(boundary+5),positions=headings.map(h=>body.indexOf(h.marker));
  const valid=artifact.markdown.startsWith('---\n')&&boundary>=0&&positions[0]===0&&positions.every((p,i)=>p>=0&&(i===0||p>positions[i-1])&&
    body.indexOf(headings[i].marker,p+1)===-1);
  const i=headings.findIndex(h=>h.key===check.section);
  if(!valid||i<0)return {actual:null,status:'fail' as const,detail:'原冻结文档段落缺失、重复或顺序不可唯一核对'};
  const sectionBytes=body.slice(positions[i]+headings[i].marker.length,positions[i+1]??body.length);
  // renderArtifact ensures a terminal LF for the section framing. Remove
  // exactly that one framing LF; whitespace that belongs to the actual
  // document must not be silently trimmed into an equality PASS.
  const actual=sectionBytes.endsWith('\n')?sectionBytes.slice(0,-1):sectionBytes;
  const literal=check.text.replace(/\r\n?/g,'\n'),matches=check.match==='equals'?actual===literal:actual.includes(literal);
  return {actual,status:matches?'pass' as const:'fail' as const,detail:matches?'宿主核对原封存当前段落与冻结文本判据相符；不外推业务语义':'宿主核对原封存当前段落与冻结文本判据不符'};
}

/** A real semantic-adapter operation for a narrow, approved deterministic
 * verifier, not data supplied by a model declaring its own test passed.
 * The caller identifies the frozen check; the host reads actual bytes and
 * records one immutable original operation before it can be registered. */
export class DocumentEvidenceAuthority implements EvidenceAuthority{
  constructor(private readonly d:{attempts:BotAttemptService;plans:BotPlanService;actors:BotActorService;artifacts:BotArtifactRepository},private readonly now=Date.now){}
  private get db(){return this.d.artifacts.db;}
  private facts(row:ExecutionAttemptRow,input:VerifyInput){
    const current=this.d.plans.hostNode(row.work_run_id,row.node_key);
    if(current.node.row.contract_digest!==row.contract_digest||input.attemptId!==row.id)throw Error('原确定性核对不属于当前尝试合同');
    this.d.artifacts.assertInputsCurrent(row.work_run_id,this.d.attempts.inputs(row));
    let target:BotArtifactView,check:Check,key:string,kind:'validation'|'review-observation';
    if(input.kind==='validation'){
      const val=current.node.contract.task.validation.find(v=>v.key===input.validationKey);
      if(!val?.documentCheck||val.defer)throw Error('当前冻结验证没有确定性文档核对合同');
      check=val.documentCheck;key=val.key;kind='validation';
      const artifact=this.d.artifacts.current(row.work_run_id,{node:current.node.contract.ref,outputKey:check.outputKey});
      if(!artifact||artifact.attemptId!==row.id||artifact.authorId!==row.member_id)throw Error('原本票当前真实成果尚不存在');
      target=artifact;
    }else{
      target=this.d.artifacts.exact(row.work_run_id,input.target,true);
      const own=current.node.contract.checks.filter(c=>botPlanNodeKey(c.reviewer)===row.node_key&&botPlanNodeKey(c.target.node)===target.nodeKey&&
        c.target.outputKey===target.outputKey&&same(c.binding,input.binding)&&c.dimensions.includes(input.dimension));
      if(own.length!==1||target.authorId===row.member_id||target.source.taskId===row.agent_task_id||
        !this.d.attempts.inputs(row).some(v=>v.kind==='artifact'&&same(v.artifact,target.ref)))throw Error('原独立文档核对目标、成员或准确输入不可核');
      const frozen=this.d.actors.snapshot(row.work_run_id,row.work_id),binding=input.binding;
      if(binding.kind==='team-rule'){
        const rule=frozen.team.ruleRevision.rules.rules.find(r=>r.id===binding.ruleId&&r.enabled),contract=rule?.checks.find(c=>c.key===binding.checkKey);
        if(!contract||contract.kind==='test'||contract.memberId!==row.member_id)throw Error('确定性文档核对不是实际软件测试或其他成员的复核');
      }
      const explicit=own[0].documentChecks;
      if(explicit){
        const selected=explicit.find(v=>v.dimension===input.dimension)?.check;
        if(!selected||selected.outputKey!==target.outputKey||!markdownTemplate(target.template.kind).sections.some(([key])=>key===selected.section))
          throw Error('该独立维度没有当前冻结的原目标文本判据');
        check=selected;
      }else{
        // Historical contracts that used the author's literal remain
        // verifiable byte-for-byte. A newly specified independent criterion
        // must never silently fall back to the author's self-check.
        const producer=this.d.plans.hostNode(row.work_run_id,target.nodeKey),val=producer.node.contract.task.validation.find(v=>v.key===input.dimension&&v.documentCheck?.outputKey===target.outputKey);
        if(!val?.documentCheck||val.defer)throw Error('该维度没有明确冻结的原目标文本判据；不能自动推断专业结论');
        check=val.documentCheck;
      }
      key=input.dimension;kind='review-observation';
    }
    if(target.gitProof||target.template.kind==='implementation')throw Error('确定性文档适配不能验证实际代码或运行测试');
    this.d.artifacts.assertInputsCurrent(row.work_run_id,target.inputs);
    return factSchema.parse({target:target.ref,contractDigest:row.contract_digest,check,kind,key,...observeDocumentText(target,check)});
  }
  private event(row:ExecutionAttemptRow,ref:string){
    if(!ref.startsWith(prefix)||!z.uuid().safeParse(ref.slice(prefix.length)).success)throw Error('原确定性文档核对引用非法');
    return z.object({id:z.string().uuid(),authority:z.literal('host'),payload_json:z.string(),persisted_at:z.number().int().nonnegative()}).parse(this.db.prepare(
      "SELECT id,authority,payload_json,persisted_at FROM bot_work_events WHERE id=? AND work_run_id=? AND work_id=? AND kind='document-validation-executed'").get(ref.slice(prefix.length),row.work_run_id,row.work_id));
  }
  private proof(source:Source,row:ExecutionAttemptRow,ref:string):BotEvidenceProof{
    const ev=this.event(row,ref),retained=retainedSchema.parse(JSON.parse(ev.payload_json));
    if(retained.attemptId!==row.id||retained.input.attemptId!==row.id||!same(retained.source,source)||row.agent_task_id!==source.taskId||
      row.agent_run_id!==source.runId||row.agent_turn_id!==source.turnId||!same(this.facts(row,retained.input),retained.fact))
      throw Error('原确定性文档实际证据、目标或实际尝试已变化');
    const fact=retained.fact;
    return botEvidenceProofSchema.parse({originalOperationId:ref,originalDigest:botCanonicalDigest({event:ev.id,time:ev.persisted_at,retained}),observedAt:ev.persisted_at,
      fullOutput:{ref,digest:botCanonicalDigest(fact),complete:true},observations:[{kind:fact.kind,key:fact.key,target:fact.target,status:fact.status,changeFact:null,detail:fact.detail}]});
  }
  verify(source:BotPlanActor,raw:unknown){
    const input=botVerifyDocumentSchema.parse(raw);
    return this.db.transaction(()=>{
      const {actor,row}=this.d.attempts.activate(source,input.attemptId,'verify-document'),origin={taskId:actor.taskId,runId:actor.runId,turnId:actor.turnId};
      const causation='document:'+botCanonicalDigest({attemptId:row.id,key:input.clientRequestId});
      const prior=this.db.prepare("SELECT id,payload_json FROM bot_work_events WHERE work_id=? AND work_run_id=? AND kind='document-validation-executed' AND causation_id=?").get(row.work_id,row.work_run_id,causation) as {id:string;payload_json:string}|undefined;
      if(prior){
        const old=retainedSchema.parse(JSON.parse(prior.payload_json));
        if(!same(old.input,input)||!same(old.source,origin))throw Error('原确定性文档核对键用于其他实际意图');
        const operationRef=prefix+prior.id;return {operationRef,proof:this.proof(origin,row,operationRef),duplicate:true};
      }
      const fact=this.facts(row,input),retained=retainedSchema.parse({source:origin,input,attemptId:row.id,fact});
      workEvent(this.db,row.work_id,row.work_run_id,'document-validation-executed','host',causation,retained,this.now());
      const id=this.db.prepare("SELECT id FROM bot_work_events WHERE work_id=? AND work_run_id=? AND kind='document-validation-executed' AND causation_id=?").pluck().get(row.work_id,row.work_run_id,causation) as string;
      const operationRef=prefix+id;return {operationRef,proof:this.proof(origin,row,operationRef),duplicate:false};
    }).immediate();
  }
  receipt(source:BotPlanActor,attemptId:string,clientRequestId:string){
    const {actor,row}=this.d.attempts.verifyActor(source,attemptId,'read-handoff'),origin={taskId:actor.taskId,runId:actor.runId,turnId:actor.turnId};
    const causation='document:'+botCanonicalDigest({attemptId:row.id,key:clientRequestId});
    const id=this.db.prepare("SELECT id FROM bot_work_events WHERE work_id=? AND work_run_id=? AND kind='document-validation-executed' AND causation_id=?").pluck().get(row.work_id,row.work_run_id,causation);
    if(typeof id!=='string')return null;
    const operationRef=prefix+id;return {operationRef,proof:this.proof(origin,row,operationRef)};
  }
  resolve(actor:ActualBotActor,row:ExecutionAttemptRow,ref:string){
    if(actor.workRunId!==row.work_run_id||actor.memberId!==row.member_id||actor.memberRevisionId!==row.member_revision_id)throw Error('原确定性文档核对不属于本成员版本');
    return this.proof({taskId:actor.taskId,runId:actor.runId,turnId:actor.turnId},row,ref);
  }
  verifyRetained(source:Source,row:ExecutionAttemptRow,proof:BotEvidenceProof){
    try{return same(this.proof(source,row,proof.originalOperationId),proof);}catch{return false;}
  }
}
