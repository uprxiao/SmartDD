import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { botDigestSchema,botInstanceIdSchema,botReferenceIdSchema } from '@shared/bot-config';
import { botWorkRunIdSchema } from '@shared/bot-work';
import { botPlanDeferredFinalTests,botPlanNodeKey,botPlanOutputKey,type BotPlanQualityCheck,type BotPlanActor } from '@shared/bot-plan';
import { botReviewReceiptIdSchema,botReviewDimensionSchema,botSubmitReviewSchema,botArtifactRefSchema,botArtifactIdSchema,botArtifactVersionIdSchema,botAttemptIdSchema,missingOutputSupplementInstruction,
  type BotArtifactRef,type BotReviewBindingRef,type BotReviewDimension,type BotGateStatus,type BotUpstreamRework } from '@shared/bot-execution';
import { BotAttemptService,type ExecutionAttemptRow } from './attempt-service';
import { BotArtifactRepository,assertArtifactReadable,type BotArtifactView } from './artifact-repository';
import { BotEvidenceService } from './evidence-service';
import type {BotResultService} from './result-service';
import { BotActorService,type ActualBotActor } from './actor-service';
import { BotPlanService } from './plan-service';
import { botCanonicalDigest } from './content-store';
import { ruleApplicability,verifyChangeKind,changeFactsForTarget,ordinaryBugReviewApplicability,reviewVerdict,checkGate,consecutiveReviewFailures,allGatesSatisfied,type Applicability } from './quality-engine';
import { workEvent } from './work-ledger';
import { documentWorkPolicyId } from './private-lead-workspace';
import { ordinaryBugCoverageNodes,ordinaryBugSelfTestApproved,softwareBaselineChecks } from './software-verification-approvals';

const reviewRow=z.object({
  id:botReviewReceiptIdSchema,work_run_id:botWorkRunIdSchema,attempt_id:botAttemptIdSchema,target_artifact_id:botArtifactIdSchema,target_version_id:botArtifactVersionIdSchema,
  target_digest:botDigestSchema,binding_key:z.string(),reviewer_id:botInstanceIdSchema,report_version_id:botArtifactVersionIdSchema,
  request_id:botReferenceIdSchema,intent_digest:botDigestSchema,input_json:z.string(),dimensions_json:z.string(),verdict:z.enum(['PASS','FAIL','BLOCKED']),created_at:z.number().int(),
});
type ReviewRow=z.infer<typeof reviewRow>;
const faultPayload=z.object({targetArtifactId:botArtifactIdSchema,bindingKey:z.string(),affectedNode:z.string(),failures:z.number().int().min(4)});
const recoveryPayload=z.object({faultId:z.string().uuid(),receiptId:botReviewReceiptIdSchema,targetArtifactId:botArtifactIdSchema,targetVersionId:botArtifactVersionIdSchema,
  targetDigest:botDigestSchema,bindingKey:z.string(),previousAuthorAttemptId:botAttemptIdSchema,reviewerAttemptId:botAttemptIdSchema});
type RecoveryFact=z.infer<typeof recoveryPayload>;
const directReviewReworkPayload=z.object({
  previousAttemptId:botAttemptIdSchema,
  receipts:z.array(z.object({id:botReviewReceiptIdSchema,intentDigest:botDigestSchema}).strict()).min(1),
}).strict();
const missingOutputFactSchema=z.object({
  previousAttemptId:botAttemptIdSchema,workRunId:botWorkRunIdSchema,planRevisionId:z.string(),nodeKey:z.string(),
  contractDigest:botDigestSchema,inputDigest:botDigestSchema,memberId:botInstanceIdSchema,memberRevisionId:z.string(),
  taskId:z.string(),delegationId:z.string(),agentAttemptId:z.string(),runId:z.string(),turnId:z.string(),
  terminalDigest:botDigestSchema,resultReceiptId:z.string(),resultRevision:z.number().int().positive(),resultDigest:botDigestSchema,consumerReceiptId:z.string(),
  missingOutputKeys:z.array(z.string()).min(1),
}).strict();
type MissingOutputFact=z.infer<typeof missingOutputFactSchema>;
const missingOutputGrantSchema=z.object({fact:missingOutputFactSchema,digest:botDigestSchema}).strict();

export const reviewBindingKey=(binding:BotReviewBindingRef)=>binding.kind==='team-rule'?'rule:'+binding.ruleId+':'+binding.checkKey:
  binding.kind==='member-review'?'member:'+binding.authorInstanceId:'bug:'+binding.reviewerInstanceId;
const sameRef=(a:BotArtifactRef|null,b:BotArtifactRef)=>a!==null&&botCanonicalDigest(a)===botCanonicalDigest(b);
const reviewObservationKinds=(kind:'review'|'test'|'coverage')=>kind==='test'?['actual-test']:kind==='coverage'?['review-observation','validation']:['review-observation'];
type GateEntry={key:string;status:BotGateStatus;applicability:Applicability;receiptId:string|null;evidenceIds:string[];reason:string;
  dimensions?:BotReviewDimension[];reviewerInstanceId?:string;reportVersionId?:string;targetVersionId?:string;clearFailureCount?:number};
type BaseNode={status:BotGateStatus;attempt:ExecutionAttemptRow|null;artifacts:BotArtifactView[];reason:string;validation:{key:string;status:BotGateStatus;evidenceIds:string[]}[]};
export class BotQualityService {
  private results?:Pick<BotResultService,'list'|'supplementOriginalInputs'>;
  private retainedIntegration?: (target:BotArtifactView)=>boolean;
  constructor(private readonly attempts:BotAttemptService,private readonly artifacts:BotArtifactRepository,private readonly evidence:BotEvidenceService,
    private readonly actors:BotActorService,private readonly plans:BotPlanService,private readonly now:()=>number=Date.now){
    attempts.attachDependencyValidator((runId,node,dependency)=>this.dependencyReady(runId,node,dependency));
    attempts.attachReattemptValidator(
      (previous,reason,upstreamRework)=>this.reattemptAllowed(previous,reason,upstreamRework),
      (previous,next,upstreamRework)=>this.recordRecoveryReservation(previous,next,upstreamRework),
      next=>this.verifyDirectReviewReworkReservation(next),
    );
  }
  private get db(){return this.artifacts.db;}
  attachGitIntegration(verify:(target:BotArtifactView)=>boolean){
    if(this.retainedIntegration)throw Error('原集成版本核验器不可替换');
    this.retainedIntegration=verify;
  }
  private hasImplementationProof(target:BotArtifactView,integrationOutput:string|undefined){
    if(!target.gitProof)return false;
    if(integrationOutput===undefined)return !!target.gitProof.nativeCommand;
    if(integrationOutput!==target.outputKey||target.gitProof.nativeCommand)return false;
    try{return this.retainedIntegration?.(target)===true;}catch{return false;}
  }
  attachMissingOutputResults(results:Pick<BotResultService,'list'|'supplementOriginalInputs'>){
    if(this.results)throw Error('原结果补证核验器不可替换');this.results=results;
  }
  // This is a current host observation, not permission to issue. The
  // first supported supplement is the original delegated, scoped task
  // with no current structured outputs at all; preserve partial results.
  private missingOutputFact(previous:ExecutionAttemptRow,requireCurrentPermission=true):MissingOutputFact|null{
    try{
      if(!this.results||!previous.delegation_id||!previous.agent_task_id||!previous.agent_attempt_id||!previous.agent_run_id||!previous.agent_turn_id||!previous.terminal_json||
        previous.state!=='completed'||previous.settled_at===null)return null;
      // Any published version rules out a missing-output supplement. Reject it
      // before repeating native Git checks on every lead context/input read.
      if(this.db.prepare('SELECT 1 FROM bot_artifact_versions WHERE attempt_id=?').get(previous.id))return null;
      if(this.attempts.latestForNode(previous.work_run_id,previous.node_key)?.id!==previous.id||
        !(requireCurrentPermission?this.attempts.canSupplementMissingOutput(previous):this.attempts.terminalVerified(previous)))return null;
      const cur=this.plans.hostNode(previous.work_run_id,previous.node_key),task=cur.node.contract.task;
      if(cur.run.ended_at!==null||['unknown','cancelled','failed','delivered'].includes(cur.run.state)||cur.run.current_plan_revision_id!==previous.plan_revision_id||
        cur.plan.requirementRevisionId!==cur.work.requirement.id||cur.node.row.contract_digest!==previous.contract_digest||cur.node.row.instance_id!==previous.member_id||!task.outputs.length||
        task.outputs.some(o=>o.template.kind==='review')||cur.node.contract.checks.some(c=>botPlanNodeKey(c.reviewer)===previous.node_key))return null;
      // A partly submitted, stale, or ambiguous version has a different
      // recovery contract. Never overwrite an existing current version.
      if(task.outputs.some(o=>this.artifacts.current(previous.work_run_id,{node:cur.node.contract.ref,outputKey:o.key})!==null)||
        this.evidence.forAttempt(previous.work_run_id,previous.id).length||this.recordedReviewsForAttempt(previous.work_run_id,previous.id).length)return null;
      this.artifacts.assertInputsCurrent(previous.work_run_id,this.attempts.inputs(previous));
      const actual=this.results.list(previous.work_run_id).filter(x=>x.attemptId===previous.id);
      if(actual.length!==1)return null;
      const result=actual[0],key=result.proof.key;
      if(result.state!=='consumed'||!result.retainedVerified||!result.consumer?.verified||result.consumer.kind!=='attempt-terminal'||result.proof.fullOutput?.complete!==true||
        key.taskId!==previous.agent_task_id||key.attemptId!==previous.agent_attempt_id)return null;
      if(this.db.prepare("SELECT 1 FROM bot_budget_operations WHERE work_run_id=? AND attempt_id=? AND state IN ('reserved','issued','unknown')").get(previous.work_run_id,previous.id)||
        this.db.prepare("SELECT 1 FROM bot_admissions WHERE work_run_id=? AND attempt_id=? AND state IN ('queued','claimed','unknown')").get(previous.work_run_id,previous.id))return null;
      if(this.nodeGate(previous.work_run_id,previous.node_key).status!=='BLOCKED')return null;
      return missingOutputFactSchema.parse({previousAttemptId:previous.id,workRunId:previous.work_run_id,planRevisionId:previous.plan_revision_id,nodeKey:previous.node_key,
        contractDigest:previous.contract_digest,inputDigest:previous.input_digest,memberId:previous.member_id,memberRevisionId:previous.member_revision_id,
        taskId:previous.agent_task_id,delegationId:previous.delegation_id,agentAttemptId:previous.agent_attempt_id,runId:previous.agent_run_id,turnId:previous.agent_turn_id,
        terminalDigest:botCanonicalDigest(JSON.parse(previous.terminal_json)),resultReceiptId:result.id,resultRevision:key.resultRevision,resultDigest:botCanonicalDigest(result.proof),consumerReceiptId:result.consumer.receiptId,
        missingOutputKeys:task.outputs.map(o=>o.key)});
    }catch{return null;}
  }
  private missingOutputGrant(previous:ExecutionAttemptRow){
    const raw=this.db.prepare(`SELECT e.causation_id,e.payload_json,d.input_json FROM bot_work_events e
      JOIN bot_work_decisions d ON d.id=e.causation_id AND d.work_run_id=e.work_run_id AND d.action='missing-output-supplement'
      WHERE e.work_run_id=? AND e.kind='missing-output-supplement-authorized' AND e.authority='local-user' AND json_extract(e.payload_json,'$.fact.previousAttemptId')=?`).all(previous.work_run_id,previous.id);
    if(!raw.length)return null;if(raw.length!==1)throw Error('原补证决定不唯一');
    const row=z.object({causation_id:z.string(),payload_json:z.string(),input_json:z.string()}).parse(raw[0]),value=missingOutputGrantSchema.parse(JSON.parse(row.payload_json)),decision=z.object({action:z.literal('missing-output-supplement'),workRunId:botWorkRunIdSchema,missingAttemptId:botAttemptIdSchema}).parse(JSON.parse(row.input_json));
    if(value.digest!==botCanonicalDigest(value.fact)||value.fact.previousAttemptId!==previous.id||decision.missingAttemptId!==previous.id||decision.workRunId!==previous.work_run_id)throw Error('原补证授权摘要或目标不符');
    const reserved=this.db.prepare("SELECT payload_json FROM bot_work_events WHERE work_run_id=? AND kind='missing-output-supplement-reserved' AND authority='host' AND causation_id=?").all(previous.work_run_id,row.causation_id);
    if(reserved.length>1)throw Error('原补证使用记录不唯一');
    const reservation=reserved.length?z.object({previousAttemptId:botAttemptIdSchema,nextAttemptId:botAttemptIdSchema,factDigest:botDigestSchema,originalResultReceiptId:z.string()}).strict().parse(JSON.parse(z.object({payload_json:z.string()}).parse(reserved[0]).payload_json)):null;
    if(reservation&&(reservation.previousAttemptId!==previous.id||reservation.factDigest!==value.digest||reservation.originalResultReceiptId!==value.fact.resultReceiptId))throw Error('原补证使用记录摘要不符');
    return {decisionId:row.causation_id,fact:value.fact,digest:value.digest,reserved:reservation!==null,reservation};
  }
  missingOutputSupplements(runId:string){
    const run=this.plans.hostRun(runId);
    return run.nodes.flatMap(n=>{
      const previous=this.attempts.latestForNode(runId,n.row.node_key);if(!previous)return [];
      const fact=this.missingOutputFact(previous,false);if(!fact)return [];
      const grant=this.missingOutputGrant(previous);if(grant&&(grant.reserved||grant.digest!==botCanonicalDigest(fact)))return [];
      let allowed=false;
      try{allowed=this.attempts.canSupplementMissingOutput(previous);}catch{/* Current permission could not be established. */}
      return [{...fact,decisionId:grant?.decisionId??null,
        state:!allowed?'blocked' as const:grant?'authorized' as const:'awaiting-user' as const}];
    });
  }
  authorizeMissingOutputSupplement(runId:string,attemptId:string,decisionId:string){
    if(!this.db.inTransaction)throw Error('原补证决定须同事务登记');
    const previous=this.attempts.row(attemptId);
    if(previous.work_run_id!==runId||!this.db.prepare("SELECT 1 FROM bot_work_decisions WHERE work_run_id=? AND id=? AND action='missing-output-supplement' AND json_extract(input_json,'$.missingAttemptId')=?").get(runId,decisionId,attemptId)||this.missingOutputGrant(previous))
      throw Error('原缺成果补证决定不存在或已登记');
    const fact=this.missingOutputFact(previous);if(!fact)throw Error('原终态、缺成果、已消费完整原结果或当前权限不可核');
    workEvent(this.db,previous.work_id,botWorkRunIdSchema.parse(runId),'missing-output-supplement-authorized','local-user',decisionId,{fact,digest:botCanonicalDigest(fact)},this.now());
  }
  safeMissingOutputSupplementInput(attemptId:string){
    try{
      const previous=this.attempts.row(attemptId),fact=this.missingOutputFact(previous),grant=this.missingOutputGrant(previous);
      if(!fact||!grant||grant.reserved||grant.digest!==botCanonicalDigest(fact))return null;
      const {node,run}=this.plans.hostNode(previous.work_run_id,previous.node_key);
      if(!['running','waiting','needs-user'].includes(run.state))return null;
      return {workRunId:run.id,node:node.contract.ref,contractDigest:fact.contractDigest,previousId:previous.id,reason:'missing-output-supplement' as const,instruction:missingOutputSupplementInstruction};
    }catch{return null;}
  }

  missingOutputSupplementInputs(actor:import('./actor-service').ActualBotActor,next:ExecutionAttemptRow){
    if(next.reason!=='missing-output-supplement'||!next.previous_attempt_id||!this.results)throw Error('无原补证上下文');
    const previous=this.attempts.row(next.previous_attempt_id),grant=this.missingOutputGrant(previous);
    if(!grant?.reservation||grant.reservation.nextAttemptId!==next.id||next.agent_task_id!==actor.taskId||actor.taskId!==grant.fact.taskId||
      actor.nodeKey!==next.node_key||actor.workRunId!==next.work_run_id||actor.memberId!==grant.fact.memberId||actor.memberRevisionId!==grant.fact.memberRevisionId||
      next.member_id!==previous.member_id||next.member_revision_id!==previous.member_revision_id||next.contract_digest!==grant.fact.contractDigest||next.input_digest!==grant.fact.inputDigest||
      next.delegation_id!==grant.fact.delegationId||!this.attempts.terminalVerified(previous))throw Error('补证只读取同一受权原成员任务的确切原结果');
    const originals=this.results.supplementOriginalInputs(previous,grant.fact.resultReceiptId);
    if(originals.proofDigest!==grant.fact.resultDigest)throw Error('原补证结果版本或摘要已变化');
    return originals;
  }
  private viewReview(row:ReviewRow){
    const dimensions=z.array(botReviewDimensionSchema).parse(JSON.parse(row.dimensions_json));
    const original=botSubmitReviewSchema.parse(JSON.parse(row.input_json));
    if(botCanonicalDigest(original)!==row.intent_digest||original.attemptId!==row.attempt_id||original.clientRequestId!==row.request_id||
       original.target.artifactId!==row.target_artifact_id||original.target.versionId!==row.target_version_id||original.target.digest!==row.target_digest||
       original.report.versionId!==row.report_version_id||reviewBindingKey(original.binding)!==row.binding_key||botCanonicalDigest(original.dimensions)!==botCanonicalDigest(dimensions)||
       reviewVerdict(dimensions.map(d=>d.name),dimensions)!==row.verdict)throw new Error('复核原输入、维度与判决不一致');
    return {id:row.id,workRunId:row.work_run_id,attemptId:row.attempt_id,targetArtifactId:row.target_artifact_id,targetVersionId:row.target_version_id,
      targetDigest:row.target_digest,bindingKey:row.binding_key,reviewerId:row.reviewer_id,reportVersionId:row.report_version_id,dimensions,verdict:row.verdict,createdAt:row.created_at};
  }
  private reviewHistory(artifactId:string,key:string){
    return z.array(reviewRow).parse(this.db.prepare('SELECT * FROM bot_review_receipts WHERE target_artifact_id=? AND binding_key=? ORDER BY created_at,rowid').all(artifactId,key));
  }
  recordedReviewsForArtifact(runId:string,ref:BotArtifactRef){
    this.artifacts.exact(runId,ref);
    return z.array(reviewRow).parse(this.db.prepare('SELECT * FROM bot_review_receipts WHERE work_run_id=? AND target_artifact_id=? AND target_version_id=? AND target_digest=? ORDER BY created_at,rowid')
      .all(runId,ref.artifactId,ref.versionId,ref.digest)).map(r=>this.viewReview(r));
  }
  recordedReviewsForAttempt(runId:string,attemptId:string){
    const row=this.attempts.row(attemptId);if(row.work_run_id!==runId)throw new Error('复核历史不属于原 Work');
    return z.array(reviewRow).parse(this.db.prepare(`SELECT DISTINCT r.* FROM bot_review_receipts r WHERE r.work_run_id=? AND
      (r.attempt_id=? OR r.target_version_id IN (SELECT id FROM bot_artifact_versions WHERE attempt_id=?)) ORDER BY r.created_at,r.rowid`)
      .all(runId,attemptId,attemptId)).map(r=>this.viewReview(r));
  }
  private reportFor(runId:string,versionId:string){
    const row=z.object({artifact_id:botArtifactIdSchema,ordinal:z.number().int().positive(),digest:botDigestSchema}).parse(this.db.prepare('SELECT artifact_id,ordinal,digest FROM bot_artifact_versions WHERE id=?').get(versionId));
    return this.artifacts.exact(runId,{artifactId:row.artifact_id,versionId:botArtifactVersionIdSchema.parse(versionId),ordinal:row.ordinal,digest:row.digest});
  }
  private checkContract(runId:string,target:BotArtifactView,binding:BotReviewBindingRef){
    const run=this.plans.hostRun(runId),frozen=this.actors.snapshot(runId,run.run.work_id),producer=run.nodes.find(n=>n.row.node_key===target.nodeKey);
    if(!producer)throw new Error('复核目标不属于当前正式计划');
    const key=reviewBindingKey(binding),check=producer.contract.checks.find(c=>botPlanNodeKey(c.target.node)===target.nodeKey&&c.target.outputKey===target.outputKey&&reviewBindingKey(c.binding)===key);
    if(!check)throw new Error('该产物没有此冻结复核合同');
    const reviewer=run.nodes.find(n=>n.row.node_key===botPlanNodeKey(check.reviewer));
    if(!reviewer)throw new Error('复核任务已不可核');
    let independent=true,checkKind:'review'|'test'|'coverage'='review';
    if(check.binding.kind==='team-rule'){
      const b=check.binding,rule=frozen.team.ruleRevision.rules.rules.find(r=>r.id===b.ruleId),required=rule?.checks.find(c=>c.key===b.checkKey);
      if(!rule?.enabled||!required||required.memberId!==reviewer.row.instance_id)throw new Error('复核与原冻结规则不符');
      independent=required.kind==='review'||required.independentOf.includes('author');checkKind=required.kind;
    }
    if(independent&&reviewer.row.instance_id===target.authorId)throw new Error('独立复核不能由原作者代签');
    return {run,frozen,reviewer,check,independent,checkKind,key};
  }
  requiresCodeReviewMaterial(row:ExecutionAttemptRow,target:BotArtifactView){
    if(target.template.kind!=='implementation'||target.workRunId!==row.work_run_id||target.workId!==row.work_id)return false;
    const {node}=this.plans.hostNode(row.work_run_id,row.node_key);
    const checks=node.contract.checks.filter(c=>botPlanNodeKey(c.reviewer)===row.node_key&&
      botPlanNodeKey(c.target.node)===target.nodeKey&&c.target.outputKey===target.outputKey);
    return checks.some(({binding})=>{
      const {reviewer,checkKind,independent}=this.checkContract(row.work_run_id,target,binding);
      if(checkKind!=='review')return false;
      if(!independent||reviewer.row.instance_id!==row.member_id||reviewer.row.contract_digest!==row.contract_digest||
        target.authorId===row.member_id||target.source.taskId===row.agent_task_id||
        !this.attempts.inputs(row).some(input=>input.kind==='artifact'&&sameRef(input.artifact,target.ref)))
        throw Error('原代码差异不属于当前独立审阅尝试的已领取成果');
      return true;
    });
  }
  codeReviewDimensions(row:ExecutionAttemptRow,target:BotArtifactView,binding:BotReviewBindingRef,retained=false){
    const {node}=this.plans.hostNode(row.work_run_id,row.node_key);
    const {check,checkKind,reviewer,run}=this.checkContract(row.work_run_id,target,binding);
    if(checkKind!=='review'||reviewer.row.node_key!==node.row.node_key||!this.requiresCodeReviewMaterial(row,target))
      throw Error('该合同不属于当前实际独立代码审阅');
    // Retained evidence still concerns the exact author of the current
    // version when a fresh attempt has only been reserved.
    const author=this.baseNode(row.work_run_id,target.nodeKey,retained?this.attempts.row(target.attemptId):undefined);
    if(!['PASS','DEFERRED'].includes(author.status)||!author.artifacts.some(a=>sameRef(a.ref,target.ref)))
      throw Error('原作者的当前成果、必要自测或真实终态尚不可核');
    return {dimensions:check.dimensions,projectId:run.run.project_id,teamId:run.run.team_id};
  }
  ordinaryBugImpactScope(runId:string,nodeKey:string,target:BotArtifactView){
    if(target.template.kind!=='implementation'||!target.gitProof||target.workRunId!==runId)return null;
    const {node,run,nodes,plan}=this.plans.hostNode(runId,nodeKey),author=this.attempts.row(target.attemptId);
    const parent=nodes.find(item=>item.row.node_key===target.nodeKey);
    if(run.work_id!==target.workId||!plan.document||!parent||parent.row.contract_digest!==author.contract_digest||
      author.work_run_id!==runId||author.work_id!==run.work_id||author.member_id!==target.authorId||
      !ordinaryBugSelfTestApproved(this.db,author,target.outputKey))return null;
    const rules=this.actors.snapshot(runId,run.work_id).team.ruleRevision.rules.rules;
    if(!ordinaryBugCoverageNodes(plan.document,rules,{node:parent.contract.ref,outputKey:target.outputKey}).includes(nodeKey))return null;
    const writePaths=parent.contract.task.access.paths.filter(path=>path.operation==='write'&&path.path!=='.').map(path=>path.path).sort();
    return {projectId:run.project_id,teamId:run.team_id,memberId:node.row.instance_id,contractDigest:node.row.contract_digest,writePaths};
  }
  ordinaryBugImpactForAttempt(row:ExecutionAttemptRow,target:BotArtifactView){
    const scope=this.ordinaryBugImpactScope(row.work_run_id,row.node_key,target);
    if(!scope||scope.memberId!==row.member_id||scope.contractDigest!==row.contract_digest||target.source.taskId===row.agent_task_id||
      !this.attempts.inputs(row).some(input=>input.kind==='artifact'&&sameRef(input.artifact,target.ref)))return null;
    return scope;
  }
  private verifyDimensions(runId:string,attemptId:string,target:BotArtifactRef,required:readonly string[],dimensions:readonly BotReviewDimension[],checkKind:'review'|'test'|'coverage',binding:BotReviewBindingRef,report:BotArtifactRef){
    const kinds=reviewObservationKinds(checkKind);
    const verdict=reviewVerdict(required,dimensions),actual=this.evidence.forAttempt(runId,attemptId);
    const blockedReasons=new Set<string>();
    const inScope=(proof:typeof actual[number]['proof'])=>!proof.reviewScope||
      checkKind==='review'&&botCanonicalDigest(proof.reviewScope.binding)===botCanonicalDigest(binding)&&sameRef(proof.reviewScope.report,report);
    for(const dimension of dimensions){
      const observations=dimension.evidenceIds.flatMap(id=>{
        const receipt=this.evidence.currentEvidence(runId,id);
        if(receipt.attemptId!==attemptId||!inScope(receipt.proof))throw new Error('复核证据不属于实际独立尝试、检查或报告版本');
        return receipt.proof.observations.filter(o=>o.key===dimension.name&&sameRef(o.target,target)&&kinds.includes(o.kind));
      });
      if(!observations.length)throw new Error('缺对应维度及当前目标的真实证据：'+dimension.name);
      // Known actual negative fact must not be hidden by changing the text
      // to PASS or BLOCKED, even if the submission omitted that evidence ID.
      const knownFail=actual.some(receipt=>receipt.proof.fullOutput?.complete===true&&
        (!receipt.proof.reviewScope||botCanonicalDigest(receipt.proof.reviewScope.binding)===botCanonicalDigest(binding))&&receipt.proof.observations.some(o=>o.key===dimension.name&&sameRef(o.target,target)&&
        kinds.includes(o.kind)&&o.status==='fail'));
      if(knownFail&&dimension.verdict!=='FAIL')throw new Error('已知明确失败不能改报通过或受阻');
      if(dimension.verdict==='PASS'&&!observations.every(o=>o.status==='pass'))throw new Error('通过维度包含失败、受阻或未知证据');
      if(dimension.verdict==='FAIL'&&(!dimension.findings.length||!observations.some(o=>o.status==='fail')))throw new Error('明确失败缺实际负证与问题定位');
      if(dimension.verdict==='BLOCKED'){
        const blockers=observations.filter(o=>o.status==='blocked'||o.status==='unknown');
        if(!blockers.length){
          const statuses=[...new Set(observations.map(o=>o.status))].join('、');
          throw new Error(`受阻维度缺真实受阻原因：${dimension.name}。当前观察为 ${statuses}，需同一目标和维度的 blocked 或 unknown 证据`);
        }
        for(const blocker of blockers){
          const detail=blocker.detail.trim();
          if(detail)blockedReasons.add(detail);
        }
      }
    }
    return {verdict,blockedReasons:[...blockedReasons]};
  }
  private coveredInputs(runId:string,check:BotPlanQualityCheck,requiresActualCases=false){
    if(check.binding.kind!=='team-rule')return [];
    const current=this.plans.hostRun(runId),frozen=this.actors.snapshot(runId,current.run.work_id),rules=frozen.team.ruleRevision.rules.rules;
    const binding=check.binding,required=rules.find(r=>r.id===binding.ruleId)?.checks.find(c=>c.key===binding.checkKey);
    if(!required)return null;
    if(!requiresActualCases&&!required.waitForKinds?.includes('coverage'))return [];
    const consumer=current.nodes.find(n=>n.row.node_key===botPlanNodeKey(check.reviewer)),producer=current.nodes.find(n=>n.row.node_key===botPlanNodeKey(check.target.node));
    if(!consumer||!producer)return null;
    const planned=current.plan.document?.checks??[];
    const relevant=consumer.contract.task.inputs.flatMap(i=>{
      if(i.kind!=='output')return [];
      const matches=planned.filter(c=>{
        if(c.binding.kind!=='team-rule'||botPlanOutputKey(c.target)!==botPlanOutputKey(i.source))return false;
        const b=c.binding;return rules.find(r=>r.id===b.ruleId&&r.enabled)?.checks.find(k=>k.key===b.checkKey)?.kind==='coverage';
      });
      return matches.length?[{source:i.source,matches}]:[];
    });
    if(!relevant.length)return null;
    const covered=[];
    for(const input of relevant){
      const candidate=this.artifacts.current(runId,input.source);
      if(!candidate||producer.contract.task.outputs.find(o=>o.key===check.target.outputKey)?.template.kind==='implementation'&&candidate.template.kind==='test-cases'&&candidate.authorId===producer.row.instance_id)return null;
      this.artifacts.assertInputsCurrent(runId,candidate.inputs);
      const reviews=[];
      for(const gate of input.matches){
        // Check the current exact independent coverage receipt directly.
        // Its own completed task/self-evidence and frozen inputs are checked
        // by checkOnArtifact without recursively inferring an unrelated gate.
        if(botPlanNodeKey(gate.reviewer)===consumer.row.node_key)return null;
        const exact=this.checkOnArtifact(candidate,gate,'applicable',[]);
        if(exact.status!=='PASS'||!exact.receiptId||!exact.reviewerInstanceId)return null;
        reviews.push({receiptId:exact.receiptId,memberId:exact.reviewerInstanceId,evidenceIds:exact.evidenceIds});
      }
      covered.push({artifact:candidate,reviews});
    }
    return covered;
  }
  private coverageReady(runId:string,check:BotPlanQualityCheck){return this.coveredInputs(runId,check)!==null;}
  softwareTestPrerequisites(row:ExecutionAttemptRow,target:BotArtifactView,binding:BotReviewBindingRef){
    if(target.template.kind!=='implementation'||!target.current||target.workRunId!==row.work_run_id||
      !this.attempts.inputs(row).some(i=>i.kind==='artifact'&&sameRef(i.artifact,target.ref)))return;
    const {checkKind,reviewer}=this.checkContract(row.work_run_id,target,binding);
    if(checkKind!=='test'||reviewer.row.node_key!==row.node_key||reviewer.row.instance_id!==row.member_id||
      reviewer.row.contract_digest!==row.contract_digest||target.authorId===row.member_id||
      target.source.taskId===row.agent_task_id)return;
    const author=this.attempts.row(target.attemptId);
    const authorTerminalVerified=author.work_run_id===row.work_run_id&&author.agent_task_id===target.source.taskId&&
      author.agent_run_id===target.source.runId&&author.agent_turn_id===target.source.turnId&&this.attempts.terminalVerified(author);
    return {authorTerminalVerified,authorAttemptId:author.id,implementationReviews:this.verifiedImplementationReviews(target)};
  }
  verifiedImplementationReviews(target:BotArtifactView){
    if(!target.current||target.template.kind!=='implementation')return [];
    const run=this.plans.hostRun(target.workRunId);
    // Project only current, independently verified verdicts. Findings and other
    // members' private reports are not part of the tester's handoff.
    const gates=this.artifactGates(target.workRunId,target.ref);
    return (run.plan.document?.checks??[]).flatMap(c=>{
      if(botPlanNodeKey(c.target.node)!==target.nodeKey||c.target.outputKey!==target.outputKey)return [];
      const contract=this.checkContract(target.workRunId,target,c.binding);
      if(contract.checkKind!=='review'||!contract.independent)return [];
      const gate=gates.find(g=>g.key===contract.key);
      if(!gate?.receiptId||gate.targetVersionId!==target.ref.versionId||!gate.dimensions||gate.status!=='PASS')return [];
      return [{nodeKey:contract.reviewer.row.node_key,receiptId:gate.receiptId,targetVersionId:gate.targetVersionId,
        dimensions:gate.dimensions.map(({name,verdict})=>({name,verdict}))}];
    });
  }
  assertSoftwareTestAllowed(row:ExecutionAttemptRow,target:BotArtifactView,binding:BotReviewBindingRef,dimension:string){
    const {check,checkKind,reviewer}=this.checkContract(row.work_run_id,target,binding);
    const inputs=this.attempts.inputs(row);
    if(checkKind!=='test'||reviewer.row.node_key!==row.node_key||reviewer.row.instance_id!==row.member_id||
      target.authorId===row.member_id||target.source.taskId===row.agent_task_id||!check.dimensions.includes(dimension)||
      !inputs.some(i=>i.kind==='artifact'&&sameRef(i.artifact,target.ref)))throw Error('当前实际软件验证的成员或已领取目标不符');
    const covered=this.coveredInputs(row.work_run_id,check,true);
    if(!covered?.length||covered.some(({artifact,reviews})=>artifact.template.kind!=='test-cases'||
      !inputs.some(i=>i.kind==='artifact'&&sameRef(i.artifact,artifact.ref))||
      reviews.some(review=>review.memberId===artifact.authorId||review.memberId===row.member_id)))
      throw Error('当前软件验证缺本任务已领取用例的实际独立覆盖');
    return covered;
  }
  assertFinalIntegrationSoftwareTarget(row:ExecutionAttemptRow,target:BotArtifactView,key:string){
    const {node,plan}=this.plans.hostNode(row.work_run_id,row.node_key);
    const final=plan.document&&botPlanDeferredFinalTests(plan.document).find(check=>
      botPlanNodeKey(check.validator)===row.node_key&&check.validationKey===key&&
      botPlanNodeKey(check.integrated.node)===target.nodeKey&&check.integrated.outputKey===target.outputKey);
    if(!final||node.row.instance_id!==row.member_id||node.row.contract_digest!==row.contract_digest||
      target.authorId===row.member_id||target.source.taskId===row.agent_task_id||!target.gitProof||
      !sameRef(this.artifacts.current(row.work_run_id,final.integrated)?.ref??null,target.ref)||
      !this.attempts.inputs(row).some(input=>input.kind==='artifact'&&
        botPlanOutputKey(input.source)===botPlanOutputKey(final.integrated)&&sameRef(input.artifact,target.ref)))
      throw Error('最终软件验证缺当前正式集成版本、原独立验证契约或实际领取');
  }
  assertSoftwareReportAccess(row:ExecutionAttemptRow,target:BotArtifactView,actor?:ActualBotActor){
    if(target.template.kind==='design'){
      const {reviewer,check,run}=this.checkContract(row.work_run_id,target,{kind:'member-review',authorInstanceId:target.authorId});
      // Experiment approvals identify a producing node, not one of several designs.
      const designs=run.nodes.find(n=>n.row.node_key===target.nodeKey)?.contract.task.outputs.filter(o=>o.template.kind==='design');
      if(designs?.length!==1||designs[0].key!==target.outputKey||!target.current||target.workId!==row.work_id||target.workRunId!==row.work_run_id||
        reviewer.row.node_key!==row.node_key||reviewer.row.instance_id!==row.member_id||
        reviewer.row.contract_digest!==row.contract_digest||run.run.current_plan_revision_id!==row.plan_revision_id||
        target.source.taskId===row.agent_task_id||!this.attempts.inputs(row).some(i=>i.kind==='artifact'&&
          sameRef(i.artifact,target.ref)&&botPlanOutputKey(i.source)===botPlanOutputKey(check.target)))
        throw Error('仅当前设计的指定独立复核者可核对原实验');
      this.artifacts.assertInputsCurrent(row.work_run_id,this.attempts.inputs(row));
      this.artifacts.assertInputsCurrent(row.work_run_id,target.inputs);
      return;
    }
    if(target.attemptId===row.id&&target.authorId===row.member_id)return;
    // A new turn cannot query the old attempt's receipt. Only its own registered
    // failed self-test can follow a direct rework of the same current Git output.
    if(actor&&row.reason==='business-rework'&&row.previous_attempt_id===target.attemptId&&target.gitProof&&
      target.current&&target.authorId===row.member_id&&target.actorBindingId===actor.bindingId&&
      target.workId===row.work_id&&target.workRunId===row.work_run_id&&target.nodeKey===row.node_key){
      const previous=this.reworkPrevious(actor,row);
      if(previous.plan_revision_id!==row.plan_revision_id||previous.contract_digest!==row.contract_digest||
        previous.input_digest!==row.input_digest||previous.agent_turn_id!==target.source.turnId||
        previous.agent_task_id!==target.source.taskId||previous.agent_run_id!==target.source.runId)
        throw Error('返工自测与原版本合同或来源不符');
      assertArtifactReadable(this.db,target,actor.projectId,actor.teamId);
      this.artifacts.assertInputsCurrent(row.work_run_id,target.inputs);
      const failedAuthorOperations=new Set<string>();
      for(const evidence of this.evidence.forAttempt(row.work_run_id,previous.id)){
        if(!evidence.proof.observations.some(o=>o.kind==='author-self-test'&&o.status==='fail'&&sameRef(o.target,target.ref)))continue;
        const original=this.evidence.currentEvidence(row.work_run_id,evidence.id);
        if(original.source.taskId===target.source.taskId&&original.source.turnId===target.source.turnId&&original.source.runId===target.source.runId)
          failedAuthorOperations.add(original.operationRef);
      }
      if(!failedAuthorOperations.size)throw Error('原作者返工缺有效的当版失败自测证据');
      return {failedAuthorOperations};
    }
    const {node,plan}=this.plans.hostNode(row.work_run_id,row.node_key);
    const check=node.contract.checks.find(c=>botPlanNodeKey(c.reviewer)===row.node_key&&botPlanNodeKey(c.target.node)===target.nodeKey&&c.target.outputKey===target.outputKey);
    if(check&&target.authorId!==row.member_id&&target.source.taskId!==row.agent_task_id&&
      this.checkContract(row.work_run_id,target,check.binding).reviewer.row.instance_id===row.member_id&&
      this.attempts.inputs(row).some(i=>i.kind==='artifact'&&sameRef(i.artifact,target.ref)))return;
    const finalKeys=plan.document?botPlanDeferredFinalTests(plan.document).filter(check=>
      botPlanNodeKey(check.validator)===row.node_key&&
      botPlanNodeKey(check.integrated.node)===target.nodeKey&&check.integrated.outputKey===target.outputKey
    ).map(check=>check.validationKey):[];
    if(!finalKeys.length)throw Error('软件原始报告仅对当前目标的原作者及获准独立复核者开放');
    for(const key of finalKeys)this.assertFinalIntegrationSoftwareTarget(row,target,key);
    return finalKeys;
  }
  submitReview(source:BotPlanActor,input:unknown){
    const d=botSubmitReviewSchema.parse(input);
    return this.db.transaction(()=>{
      const {actor,row}=this.attempts.activate(source,d.attemptId,'submit-review'),
        target=this.artifacts.exact(row.work_run_id,d.target,true),report=this.artifacts.exact(row.work_run_id,d.report,true),
        contract=this.checkContract(row.work_run_id,target,d.binding);
      if(contract.reviewer.row.node_key!==row.node_key||contract.reviewer.row.instance_id!==actor.memberId||
        (contract.independent&&(target.authorId===actor.memberId||target.source.taskId===actor.taskId||target.actorBindingId===actor.bindingId)))
        throw new Error('实际复核者与冻结独立合同不符');
      if(report.attemptId!==row.id||report.authorId!==actor.memberId||!['review','test-report'].includes(report.template.kind))
        throw new Error('复核报告不是本实际尝试的规定产物');
      if(contract.checkKind==='test'&&!this.coverageReady(row.work_run_id,contract.check))throw new Error('当前实际测试缺精确、已独立覆盖的用例版本或原覆盖收据');
      if(!this.attempts.inputs(row).some(i=>i.kind==='artifact'&&sameRef(i.artifact,target.ref)))throw new Error('复核尝试未绑定此准确目标版本');
      const intentDigest=botCanonicalDigest(d),existing=this.db.prepare('SELECT * FROM bot_review_receipts WHERE attempt_id=? AND request_id=?').get(row.id,d.clientRequestId);
      if(existing){const prior=reviewRow.parse(existing);if(prior.intent_digest!==intentDigest)throw new Error('复核原键已用于异意图');return this.viewReview(prior);}
      const history=this.reviewHistory(target.artifactId,contract.key),prior=history.filter(r=>r.target_version_id===target.ref.versionId).at(-1);
      if(prior&&(prior.verdict!=='BLOCKED'||prior.attempt_id===row.id||row.reason!=='verification-retry')&&
        !(row.reason==='business-rework'&&row.previous_attempt_id===prior.attempt_id&&
          this.canRepeatStaleCoverage(this.attempts.row(prior.attempt_id),prior)))
        throw new Error('当前版本已有明确判决或未取得合法复验尝试；保留原收据');
      const {verdict}=this.verifyDimensions(row.work_run_id,row.id,target.ref,contract.check.dimensions,d.dimensions,contract.checkKind,d.binding,report.ref);
      const id=botReviewReceiptIdSchema.parse(randomUUID()),time=this.now();
      this.db.prepare('INSERT INTO bot_review_receipts(id,work_run_id,attempt_id,target_artifact_id,target_version_id,target_digest,binding_key,reviewer_id,report_version_id,request_id,intent_digest,input_json,dimensions_json,verdict,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(id,row.work_run_id,row.id,target.artifactId,target.ref.versionId,target.ref.digest,contract.key,actor.memberId,report.ref.versionId,d.clientRequestId,intentDigest,JSON.stringify(d),JSON.stringify(d.dimensions),verdict,time);
      const failures=this.failureCycle(target.artifactId,contract.key);
      workEvent(this.db,row.work_id,row.work_run_id,'independent-review-receipt','host',id,{target:target.ref,bindingKey:contract.key,reviewer:actor.memberId,attemptId:row.id,verdict,dimensions:d.dimensions,failures},time);
      if(verdict==='FAIL'&&failures.executionFault){
        this.db.prepare("UPDATE bot_work_runs SET state='needs-user',version=version+1 WHERE id=? AND state IN ('running','waiting')").run(row.work_run_id);
        workEvent(this.db,row.work_id,row.work_run_id,'execution-fault-review-limit','host',id,{targetArtifactId:target.artifactId,bindingKey:contract.key,affectedNode:target.nodeKey,failures:failures.count},time);
      }
      return this.viewReview(reviewRow.parse(this.db.prepare('SELECT * FROM bot_review_receipts WHERE id=?').get(id)));
    }).immediate();
  }
  failureCycle(artifactId:string,key:string){
    return consecutiveReviewFailures(this.reviewHistory(artifactId,key).map(r=>{const v=this.viewReview(r);return {targetVersionId:v.targetVersionId,attemptId:v.attemptId,receiptId:v.id,verdict:v.verdict};}));
  }
  private faultRows(runId:string){
    const rows=z.array(z.object({id:z.string().uuid(),causation_id:botReviewReceiptIdSchema,payload_json:z.string(),persisted_at:z.number()})).parse(this.db.prepare("SELECT id,causation_id,payload_json,persisted_at FROM bot_work_events WHERE work_run_id=? AND kind='execution-fault-review-limit' AND authority='host' ORDER BY seq DESC").all(runId));
    return rows.map(row=>{
      const fact=faultPayload.parse(JSON.parse(row.payload_json)),artifact=this.artifacts.byId(runId,fact.targetArtifactId);
      const receipt=reviewRow.parse(this.db.prepare("SELECT * FROM bot_review_receipts WHERE id=? AND work_run_id=? AND target_artifact_id=? AND binding_key=? AND verdict='FAIL'").get(row.causation_id,runId,artifact.id,fact.bindingKey));
      if(artifact.node_key!==fact.affectedNode)throw Error('执行故障与原目标不符');
      this.viewReview(receipt);
      const target=this.artifacts.view(artifact,this.artifacts.versionRow(artifact,receipt.target_version_id));
      if(target.ref.digest!==receipt.target_digest)throw Error('执行故障原目标摘要不符');
      return {...fact,id:row.id,receiptId:receipt.id,createdAt:row.persisted_at,targetVersionId:receipt.target_version_id,
        targetDigest:receipt.target_digest,previousAuthorAttemptId:target.attemptId,reviewerAttemptId:receipt.attempt_id};
    });
  }
  private grant(runId:string,faultId:string){
    const row=z.object({causation_id:z.string().uuid(),payload_json:z.string(),input_json:z.string()}).optional().parse(this.db.prepare(`
      SELECT e.causation_id,e.payload_json,d.input_json FROM bot_work_events e JOIN bot_work_decisions d ON d.id=e.causation_id AND d.work_run_id=e.work_run_id
      WHERE e.work_run_id=? AND e.kind='review-recovery-authorized' AND e.authority='local-user' AND d.action='review-recovery'
      AND json_extract(e.payload_json,'$.faultId')=?`).get(runId,faultId));
    if(!row)return null;
    const fact=recoveryPayload.parse(JSON.parse(row.payload_json)),decision=z.object({reviewFaultId:z.string().uuid(),workRunId:z.string(),action:z.literal('review-recovery')}).parse(JSON.parse(row.input_json));
    if(fact.faultId!==faultId||decision.reviewFaultId!==faultId||decision.workRunId!==runId)throw Error('原有界处置身份不符');
    const started=z.object({payload_json:z.string()}).optional().parse(this.db.prepare("SELECT payload_json FROM bot_work_events WHERE work_run_id=? AND kind='review-recovery-rework-started' AND authority='host' AND causation_id=?").get(runId,row.causation_id));
    const next=started?z.object({faultId:z.string().uuid(),authorAttemptId:botAttemptIdSchema,previousAuthorAttemptId:botAttemptIdSchema}).parse(JSON.parse(started.payload_json)):null;
    if(next&&(next.faultId!==fact.faultId||next.previousAuthorAttemptId!==fact.previousAuthorAttemptId))throw Error('原有界返工使用记录不符');
    return {decisionId:row.causation_id,fact,next};
  }
  executionFaults(runId:string){
    this.plans.hostRun(runId);const seen=new Set<string>();
    return this.faultRows(runId).map(f=>{
      const key=f.targetArtifactId+'\0'+f.bindingKey,latest=!seen.has(key);seen.add(key);
      const active=latest&&this.failureCycle(f.targetArtifactId,f.bindingKey).executionFault;
      const grant=this.grant(runId,f.id),artifact=this.artifacts.byId(runId,f.targetArtifactId);
      const recoveryState=!active?'historical' as const:grant?.next?'in-progress' as const:grant?'authorized' as const:artifact.current_version_id===f.targetVersionId?'awaiting-user' as const:'awaiting-current-review' as const;
      return {id:f.id,receiptId:f.receiptId,createdAt:f.createdAt,targetArtifactId:f.targetArtifactId,bindingKey:f.bindingKey,affectedNode:f.affectedNode,failures:f.failures,active,recoveryState,decisionId:grant?.decisionId??null};
    });
  }
  authorizeReviewRecovery(runId:string,faultId:string,decisionId:string){
    if(!this.db.inTransaction)throw Error('有界恢复必须与本人原处置同事务');
    const fault=this.faultRows(runId).find(f=>f.id===faultId),status=this.executionFaults(runId).find(f=>f.id===faultId);
    if(!fault||status?.recoveryState!=='awaiting-user')throw Error('该原故障已处理、过期或当前不是可授权的明确失败');
    const previous=this.attempts.row(fault.previousAuthorAttemptId),reviewer=this.attempts.row(fault.reviewerAttemptId);
    if(!this.attempts.terminalVerified(previous)||!this.attempts.terminalVerified(reviewer)||this.attempts.latestForNode(runId,previous.node_key)?.id!==previous.id||this.attempts.latestForNode(runId,reviewer.node_key)?.id!==reviewer.id)
      throw Error('原作者或独立评审的实际终态/收尾仍待核');
    const {run}=this.plans.hostRun(runId);
    if(!this.db.prepare("SELECT 1 FROM bot_work_decisions WHERE work_run_id=? AND id=? AND action='review-recovery' AND json_extract(input_json,'$.reviewFaultId')=?").get(runId,decisionId,faultId))throw Error('缺原本人有界处置');
    const fact:RecoveryFact=recoveryPayload.parse({...fault,faultId:fault.id});
    workEvent(this.db,run.work_id,run.id,'review-recovery-authorized','local-user',decisionId,fact,this.now());
  }
  private authorRecovery(previous:ExecutionAttemptRow){
    return this.executionFaults(previous.work_run_id).filter(f=>f.active&&f.affectedNode===previous.node_key).map(f=>{
      const grant=this.grant(previous.work_run_id,f.id),artifact=this.artifacts.byId(previous.work_run_id,f.targetArtifactId);
      return {grant,valid:!!grant&&!grant.next&&grant.fact.previousAuthorAttemptId===previous.id&&grant.fact.targetVersionId===artifact.current_version_id};
    });
  }
  private recordRecoveryReservation(previous:ExecutionAttemptRow,next:ExecutionAttemptRow,upstreamRework?:BotUpstreamRework){
    if(next.reason==='missing-output-supplement'){
      const grant=this.missingOutputGrant(previous);
      if(!grant||grant.reserved||grant.fact.previousAttemptId!==previous.id||next.previous_attempt_id!==previous.id||next.contract_digest!==grant.fact.contractDigest||next.input_digest!==grant.fact.inputDigest||
        next.member_id!==grant.fact.memberId||next.member_revision_id!==grant.fact.memberRevisionId||next.source_actor_id!==previous.source_actor_id||next.source_task_id!==previous.source_task_id)
        throw Error('原补证授权或新预留不属于同一冻结合同');
      workEvent(this.db,previous.work_id,previous.work_run_id,'missing-output-supplement-reserved','host',grant.decisionId,
        {previousAttemptId:previous.id,nextAttemptId:next.id,factDigest:grant.digest,originalResultReceiptId:grant.fact.resultReceiptId},this.now());
      return;
    }
    if(next.reason!=='business-rework')return;
    if(!upstreamRework&&next.plan_revision_id===previous.plan_revision_id&&next.contract_digest===previous.contract_digest){
      const receipts=this.directReviewReworkReceipts(previous);
      if(receipts.length)workEvent(this.db,next.work_id,next.work_run_id,'direct-review-rework-reserved','host',next.id,
        {previousAttemptId:previous.id,receipts},this.now());
    }
    const recoveries=this.authorRecovery(previous);
    for(const {grant,valid} of recoveries){
      if(!valid||!grant)continue;
      workEvent(this.db,previous.work_id,previous.work_run_id,'review-recovery-rework-started','host',grant.decisionId,
        {faultId:grant.fact.faultId,previousAuthorAttemptId:previous.id,authorAttemptId:next.id},this.now());
    }
  }
  private recoveredReviewer(previous:ExecutionAttemptRow,old:ReviewRow){
    const fault=this.faultRows(previous.work_run_id).find(f=>f.targetArtifactId===old.target_artifact_id&&f.bindingKey===old.binding_key);
    if(!fault||fault.receiptId!==old.id||fault.reviewerAttemptId!==previous.id)return false;
    const grant=this.grant(previous.work_run_id,fault.id),artifact=this.artifacts.byId(previous.work_run_id,old.target_artifact_id);
    if(!grant?.next||!artifact.current_version_id||artifact.current_version_id===old.target_version_id)return false;
    const target=this.artifacts.view(artifact,this.artifacts.versionRow(artifact,artifact.current_version_id));
    return target.attemptId===grant.next.authorAttemptId&&grant.fact.targetVersionId===old.target_version_id&&
      this.attempts.terminalVerified(this.attempts.row(target.attemptId));
  }
  private currentChangeFacts(runId:string,target:BotArtifactRef){
    // Missing or no-longer-readable original receipts cannot support positive
    // applicability. Receipts for other versions cannot classify this target.
    return this.evidence.list(runId).flatMap(row=>{
      if(!changeFactsForTarget(target,row.proof).length)return [];
      try{
        const current=this.evidence.currentEvidence(runId,row.id);
        if(current.proof.observations.some(o=>o.changeFact==='ordinary-bug-bounded-diff'&&o.status==='pass')){
          const origin=this.attempts.row(current.attemptId);
          if(origin.state!=='completed'||!this.attempts.terminalVerified(origin))return [];
        }
        return [current];
      }catch{return [];}
    });
  }
  private checkOnArtifact(target:BotArtifactView,check:BotPlanQualityCheck,applicability:Applicability,applicabilityEvidence:string[],requireFullReview=false):GateEntry{
    const key=reviewBindingKey(check.binding);
    const base={key,applicability,receiptId:null,evidenceIds:applicabilityEvidence};
    // Missing facts never grant an exemption. A strict review must still
    // prove its exact receipt, independent dimensions and terminal state.
    const pending={...base,status:checkGate(applicability,null),reason:applicability==='unknown'?'实际适用事实待核':'冻结规则与实际事实不适用'};
    if(applicability==='not-required'||(applicability==='unknown'&&target.template.kind!=='implementation'))return pending;
    const history=this.reviewHistory(target.artifactId,key),row=history.filter(r=>r.target_version_id===target.ref.versionId).at(-1);
    if(applicability==='unknown'&&row?.verdict!=='FAIL'&&!(requireFullReview&&row?.verdict==='PASS'))return pending;
    if(!row)return {...base,status:'NOT_EXECUTED',reason:'当前目标缺独立检查原收据'};
    try{
      const contract=this.checkContract(target.workRunId,target,check.binding),review=this.viewReview(row),attempt=this.attempts.row(row.attempt_id),report=this.reportFor(target.workRunId,row.report_version_id);
      if(applicability==='unknown'&&(!contract.independent||contract.checkKind!=='review'||!this.attempts.terminalVerified(attempt)))return pending;
      if(row.target_digest!==target.ref.digest||row.reviewer_id!==contract.reviewer.row.instance_id||attempt.member_id!==row.reviewer_id||
        attempt.node_key!==contract.reviewer.row.node_key||report.attemptId!==attempt.id||report.authorId!==row.reviewer_id||
        !this.attempts.inputs(attempt).some(i=>i.kind==='artifact'&&sameRef(i.artifact,target.ref)))
        throw new Error('原复核与当前实际合同不符');
      this.artifacts.assertInputsCurrent(target.workRunId,report.inputs);
      const {verdict,blockedReasons}=this.verifyDimensions(target.workRunId,attempt.id,target.ref,check.dimensions,review.dimensions,contract.checkKind,check.binding,report.ref);
      const evidenceIds=[...new Set([...applicabilityEvidence,...review.dimensions.flatMap(d=>d.evidenceIds)])];
      const exact={...base,receiptId:row.id,evidenceIds,dimensions:review.dimensions,reviewerInstanceId:review.reviewerId,reportVersionId:review.reportVersionId,targetVersionId:review.targetVersionId};
      if(verdict==='PASS'&&(!this.attempts.terminalVerified(attempt)||this.baseNode(target.workRunId,attempt.node_key).status!=='PASS'))return {...exact,status:'WAITING',reason:'独立判决已提交，原真实尝试尚未核实收尾'};
      if(verdict==='BLOCKED')return {...exact,status:verdict,reason:blockedReasons.slice(0,3).join('、')||'实际证据或审核环境受阻',
        clearFailureCount:this.failureCycle(target.artifactId,key).count};
      return {...exact,status:verdict,reason:verdict==='PASS'?'当前目标、独立维度及真实终态均已核':'当前目标有明确独立失败'};
    }catch(error){if(applicability==='unknown')return pending;
      return {...base,receiptId:row.id,status:row.verdict==='FAIL'?'FAIL':'BLOCKED',reason:error instanceof Error?error.message:'原复核证据不可核'};}
  }
  artifactGates(runId:string,ref:BotArtifactRef):GateEntry[]{
    const target=this.artifacts.exact(runId,ref,true),run=this.plans.hostRun(runId),frozen=this.actors.snapshot(runId,run.run.work_id),
      producer=run.nodes.find(n=>n.row.node_key===target.nodeKey);
    if(!producer)throw new Error('产物不属于当前正式合同');
    try{this.artifacts.assertInputsCurrent(runId,target.inputs);}catch(error){return [{key:'input-current',status:'STALE',applicability:'applicable',receiptId:null,evidenceIds:[],reason:error instanceof Error?error.message:'原输入已失效'}];}
    const change=verifyChangeKind(target.ref,this.currentChangeFacts(runId,target.ref)),changeIds=change.kind==='unknown'?[]:[...change.evidenceIds],
      rules=frozen.team.ruleRevision.rules;
    const bugReview=rules.ordinaryBugReview;
    const bugReviewer=bugReview.kind==='required'?bugReview.reviewerInstanceId:null;
    const bugKey=bugReviewer?reviewBindingKey({kind:'ordinary-bug-review',reviewerInstanceId:bugReviewer}):null;
    const failedReviews=target.template.kind==='implementation'?z.array(reviewRow.pick({id:true,binding_key:true,reviewer_id:true})).parse(
      this.db.prepare("SELECT id,binding_key,reviewer_id FROM bot_review_receipts WHERE work_run_id=? AND target_artifact_id=? AND target_version_id<>? AND verdict='FAIL' ORDER BY created_at,rowid")
        .all(runId,target.artifactId,target.ref.versionId)):[];
    // Preserve the original failed Bug review without reclassifying a
    // bounded repair. Other failed checks still prevent a Bug exemption.
    const bugReviewFailed=failedReviews.some(r=>r.binding_key===bugKey&&r.reviewer_id===bugReviewer);
    const priorFailure=failedReviews.find(r=>r.binding_key!==bugKey||r.reviewer_id!==bugReviewer);
    const noBugExemption=!!priorFailure&&change.kind==='ordinary-bug';
    const policyChange=noBugExemption?{kind:'update' as const,evidenceIds:changeIds}:change;
    const actualParticipants=new Set<string>(this.attempts.listInternal(runId).filter(a=>a.actual.taskId!==null&&a.actual.runId!==null).map(a=>a.memberId));
    // At plan completion absence is proven. During execution, lack of a
    // participant's receipt is unknown, not a false applicability predicate.
    const participationComplete=run.nodes.every(n=>['complete','cancelled','failed'].includes(n.row.state));
    const facts={artifactType:target.artifactType,templateKind:target.template.kind,workTypeId:run.work.requirement.workTypeId,participants:actualParticipants,participationComplete,change:policyChange};
    const checks=producer.contract.checks.filter(c=>botPlanNodeKey(c.target.node)===target.nodeKey&&c.target.outputKey===target.outputKey);
    const outstandingFailures=new Map(failedReviews.map(review=>[review.binding_key,review]));
    const missingRecheck=(failure:typeof failedReviews[number]):GateEntry=>({
      key:failure.binding_key,status:'BLOCKED',applicability:'applicable',receiptId:null,evidenceIds:[],
      reviewerInstanceId:failure.reviewer_id,reason:'原独立 FAIL 缺当前版本的同一复核合同或原评审者',
    });
    const result:GateEntry[]=[];
    const strictTeamReviews:{key:string;reviewerId:string}[]=[];
    for(const check of checks){
      const key=reviewBindingKey(check.binding),failure=outstandingFailures.get(key);
      if(failure){
        outstandingFailures.delete(key);
        const reviewer=run.nodes.find(node=>node.row.node_key===botPlanNodeKey(check.reviewer));
        if(reviewer?.row.instance_id!==failure.reviewer_id){
          result.push(missingRecheck(failure));
          continue;
        }
      }
      let applies:Applicability='applicable',ids:string[]=[];
      let requireFullReview=false;
      if(check.binding.kind==='team-rule'){
        const binding=check.binding,rule=rules.rules.find(r=>r.id===binding.ruleId);
        if(!rule){result.push({key,status:'BLOCKED',applicability:'unknown',receiptId:null,evidenceIds:[],reason:'冻结规则缺失'});continue;}
        applies=ruleApplicability(rule,facts);if(rule.when.some(c=>c.kind==='change-kind'))ids=changeIds;
        // With no classification at all, enforce the full non-Bug path
        // even on a first submission. Narrower or deferred rules stay pending.
        if(!failure&&applies==='unknown'&&bugReview.kind==='default-skip'&&target.template.kind==='implementation'&&
          rule.enabled&&rule.deferForWorkTypeId!==facts.workTypeId&&rule.when.length===2&&
          rule.when.some(c=>c.kind==='template-kind'&&c.value==='implementation')&&
          rule.when.some(c=>c.kind==='change-kind'&&c.value==='non-ordinary-bug')){
          const required=rule.checks.find(c=>c.key===binding.checkKey);
          if(required?.kind==='review'&&required.memberId&&new Set(required.dimensions).size>=2&&
            !this.evidence.list(runId).some(row=>changeFactsForTarget(target.ref,row.proof).length)&&
            this.hasImplementationProof(target,producer.contract.task.integration?.outputKey)){
            requireFullReview=true;
            strictTeamReviews.push({key,reviewerId:required.memberId});
          }
        }
      }else if(check.binding.kind==='ordinary-bug-review'){
        applies=ordinaryBugReviewApplicability(bugReview,policyChange);
        ids=changeIds;
      }
      const applicability=failure?'applicable':applies;
      const decision=this.checkOnArtifact(target,check,applicability,ids,requireFullReview);
      if(applicability!=='not-required'&&!this.coverageReady(runId,check)&&decision.status!=='FAIL')
        result.push({...decision,status:'BLOCKED',reason:'当前实际测试必须取得所读用例版本的独立业务覆盖通过；缺失或待核'});
      else result.push(decision);
    }
    for(const failure of outstandingFailures.values())result.push(missingRecheck(failure));
    // Re-derive the expected rule set from the snapshot and actual facts.
    // No candidate omission or caller's artifact label can mint a PASS.
    for(const rule of rules.rules){
      if(!rule.enabled)continue;
      const applies=ruleApplicability(rule,facts);
      if(applies==='not-required'&&!(rule.deferForWorkTypeId===run.work.requirement.workTypeId&&policyChange.kind==='ordinary-bug'&&rule.when.some(c=>c.kind==='template-kind'&&c.value===target.template.kind)))continue;
      for(const required of rule.checks){
        const key='rule:'+rule.id+':'+required.key;
        if(!result.some(r=>r.key===key))result.push({key,status:applies==='not-required'?'NOT_REQUIRED':'BLOCKED',applicability:applies,receiptId:null,evidenceIds:changeIds,
          reason:applies==='not-required'?'当前普通 Bug 四事实支持该冻结条件检查不适用':'当前真实事实触发的冻结必要检查未在计划合同中'});
      }
    }
    const author=frozen.team.allMemberBindings.find(m=>m.id===target.authorId),binding=author?.review;
    if(binding?.kind==='required-unassigned'&&target.template.kind!=='review')result.push({key:'member:'+target.authorId,status:'BLOCKED',applicability:'applicable',receiptId:null,evidenceIds:[],reason:'缺必要独立复核角色：'+binding.expectedRole});
    if(binding?.kind==='required'&&target.template.kind!=='review'){
      const matches=checks.filter(c=>{
        const reviewer=run.nodes.find(n=>n.row.node_key===botPlanNodeKey(c.reviewer));
        if(reviewer?.row.instance_id!==binding.reviewerInstanceId)return false;
        if(c.binding.kind!=='team-rule')return true;
        const ruleBinding=c.binding;return rules.rules.find(r=>r.id===ruleBinding.ruleId)?.checks.find(k=>k.key===ruleBinding.checkKey)?.kind==='review';
      });
      // Matching rule and member review can share one actual review, but a
      // conditional NOT_REQUIRED rule cannot silently exempt unconditional SOP.
      const matchingGates=result.filter(g=>matches.some(c=>reviewBindingKey(c.binding)===g.key));
      const valid=matchingGates.find(g=>g.status==='PASS');
      if(!valid&&!matchingGates.length)result.push({key:'member:'+target.authorId,status:'BLOCKED',applicability:'applicable',receiptId:null,evidenceIds:[],reason:'独立成员复核缺冻结绑定'});
      else if(!valid&&matchingGates.every(g=>g.status==='NOT_REQUIRED'))result.push({key:'member:'+target.authorId,status:'BLOCKED',applicability:'applicable',receiptId:null,evidenceIds:[],reason:'条件门不适用不能豁免成员必需复核'});
    }
    if(target.template.kind==='implementation'){
      const applies=ordinaryBugReviewApplicability(bugReview,policyChange);
      if(applies==='unknown'){
        const memberKey=reviewBindingKey({kind:'member-review',authorInstanceId:target.authorId});
        // A retained team-rule failure can require the same full review
        // even when the current change classification is still unknown.
        const requiredReview=binding?.kind==='required'?{key:memberKey,reviewerId:binding.reviewerInstanceId}:undefined;
        const retainedReview=priorFailure&&rules.rules.some(rule=>rule.enabled&&rule.checks.some(check=>
          check.kind==='review'&&check.memberId===priorFailure.reviewer_id&&
          reviewBindingKey({kind:'team-rule',ruleId:rule.id,checkKey:check.key})===priorFailure.binding_key))
          ?{key:priorFailure.binding_key,reviewerId:priorFailure.reviewer_id}:undefined;
        const fullReview=bugReview.kind==='default-skip'?result.find(gate=>
          [requiredReview,retainedReview,...strictTeamReviews].some(review=>review&&gate.key===review.key&&gate.reviewerInstanceId===review.reviewerId&&
            failedReviews.every(old=>old.binding_key===review.key&&old.reviewer_id===review.reviewerId))&&
          gate.status==='PASS'&&gate.targetVersionId===target.ref.versionId&&(gate.dimensions?.length??0)>=2):undefined;
        result.push(fullReview&&this.hasImplementationProof(target,producer.contract.task.integration?.outputKey)
          ?{...fullReview,key:'ordinary-bug-policy',applicability:applies,reason:'当前变更分类待核，原冻结的完整独立实施审已通过'}
          :{key:'ordinary-bug-policy',status:'BLOCKED',applicability:applies,receiptId:null,evidenceIds:[],reason:'当前变更事实缺证，不能推断为普通 Bug 豁免'});
      }
      else if(applies==='not-required'&&!bugReviewFailed)result.push({key:'ordinary-bug-policy',status:'NOT_REQUIRED',applicability:applies,receiptId:null,evidenceIds:changeIds,
        reason:noBugExemption?'原独立 FAIL 收据 '+priorFailure.id+' 后的候选返工不能走普通 Bug 豁免；仍须当前必要复核':change.kind==='ordinary-bug'?'四项实际事实与冻结默认 OFF；独立实现审不适用（非 PASS）':'实际变更并非普通 Bug；本条件门不适用'});
      else{
        const matching=checks.filter(c=>bugReviewFailed?reviewBindingKey(c.binding)===bugKey:
          run.nodes.find(n=>n.row.node_key===botPlanNodeKey(c.reviewer))?.row.instance_id===bugReviewer);
        const gate=result.find(g=>g.status==='PASS'&&matching.some(c=>reviewBindingKey(c.binding)===g.key));
        if(!gate)result.push({key:'ordinary-bug-policy',status:'BLOCKED',applicability:'applicable',receiptId:null,evidenceIds:changeIds,reason:'普通 Bug 开启独立实现审时必须有当前真实合资格 PASS'});
      }
    }
    return result;
  }
  private baseNode(runId:string,nodeKey:string,originalAttempt?:ExecutionAttemptRow):BaseNode{
    const {node,nodes}=this.plans.hostNode(runId,nodeKey),attempt=originalAttempt??this.attempts.latestForNode(runId,nodeKey);
    const empty={attempt,artifacts:[],validation:[]};
    if(!attempt)return {...empty,status:'NOT_EXECUTED',reason:'尚无实际尝试'};
    if(attempt.state==='unknown')return {...empty,status:'BLOCKED',reason:'原尝试未知，只核原键'};
    if(!this.attempts.terminalVerified(attempt))return {...empty,status:attempt.state==='failed'?'FAIL':attempt.state==='blocked'||attempt.state==='cancelled'?'BLOCKED':'WAITING',reason:'原真实运行/安全收尾尚未全部通过'};
    if(attempt.work_run_id!==runId||attempt.node_key!==nodeKey||attempt.contract_digest!==node.row.contract_digest)
      return {...empty,status:'STALE',reason:'原尝试不属于当前合同'};
    let artifacts:BotArtifactView[];
    try{
      this.artifacts.assertInputsCurrent(runId,this.attempts.inputs(attempt));
      artifacts=node.contract.task.outputs.map(output=>{
        const a=this.artifacts.current(runId,{node:node.contract.ref,outputKey:output.key});
        if(!a||a.attemptId!==attempt.id||a.artifactType!==output.artifactType||a.template.kind!==output.template.kind)throw new Error('缺当前实际尝试的约定产物 '+output.key);
        this.artifacts.assertInputsCurrent(runId,a.inputs);return a;
      });
    }catch(error){return {...empty,status:'BLOCKED',reason:error instanceof Error?error.message:'当前产物不可核'};}
    const receipts=this.evidence.forAttempt(runId,attempt.id),inputs=this.attempts.inputs(attempt);
    let baselineKeys:Map<string,string>;
    try{baselineKeys=new Map(softwareBaselineChecks(this.db,attempt).map(({check})=>[check.key,check.kind]));}
    catch{return {...empty,status:'BLOCKED',reason:'当前成员的冻结原版验证约定不可核'};}
    const finalTargets=nodes.flatMap(n=>n.contract.task.validation.flatMap(v=>v.defer&&botPlanNodeKey(v.defer.final.validator)===nodeKey?[v.defer.final]:[]));
    const validation=node.contract.task.validation.map(contract=>{
      const results:{id:string;status:BotGateStatus}[]=[];
      const finalTarget=finalTargets.find(f=>f.validationKey===contract.key);
      let integrated:BotArtifactView|null=null;
      if(finalTarget){
        try{
          integrated=this.artifacts.current(runId,finalTarget.integrated);
          const ref=integrated?.ref;
          if(!integrated?.gitProof||!ref||!inputs.some(i=>i.kind==='artifact'&&botPlanOutputKey(i.source)===botPlanOutputKey(finalTarget.integrated)&&sameRef(i.artifact,ref)))
            integrated=null;
        }catch{integrated=null;}
        if(!integrated)return {key:contract.key,status:'BLOCKED' as const,evidenceIds:[]};
      }
      for(const receipt of receipts){
        const observations=receipt.proof.observations.filter(o=>o.key===contract.key&&(baselineKeys.has(contract.key)?
          o.kind===baselineKeys.get(contract.key)&&o.target===null:finalTarget?
          (o.kind==='actual-test'||o.kind==='final-integration-test')&&integrated!==null&&sameRef(o.target,integrated.ref):
          ['validation','author-self-test','actual-test'].includes(o.kind)&&(o.target===null||artifacts.some(a=>sameRef(o.target,a.ref)))));
        if(!observations.length)continue;
        try{
          this.evidence.currentEvidence(runId,receipt.id);
          for(const o of observations)results.push({id:receipt.id,status:o.status==='pass'?'PASS':o.status==='fail'?'FAIL':'BLOCKED'});
        }catch{results.push({id:receipt.id,status:'BLOCKED'});}
      }
      // Only a wholly separate, retained, actual missing-dependency
      // observation may defer an otherwise unexecuted local criterion.
      // A real FAIL/BLOCKED/unknown on this criterion cannot be hidden by it.
      if(!results.length&&contract.defer){
        const deferred=contract.defer,authored=artifacts.find(a=>a.outputKey===deferred.authoredOutputKey&&a.gitProof!==null);
        for(const receipt of receipts){
          if(!authored||!receipt.proof.observations.some(o=>o.kind==='validation-deferred'&&o.key===contract.key&&sameRef(o.target,authored.ref)))continue;
          try{
            this.evidence.currentEvidence(runId,receipt.id);
            const exact=receipt.proof.fullOutput?.complete===true&&receipt.proof.observations.some(o=>o.kind==='validation-deferred'&&
              o.key===contract.key&&sameRef(o.target,authored.ref)&&botCanonicalDigest(o.deferredMissing)===botCanonicalDigest(deferred.missing));
            results.push({id:receipt.id,status:exact?'DEFERRED':'BLOCKED'});
          }catch{results.push({id:receipt.id,status:'BLOCKED'});}
        }
      }
      const status:BotGateStatus=results.some(r=>r.status==='FAIL')?'FAIL':results.at(-1)?.status??'NOT_EXECUTED';
      return {key:contract.key,status,evidenceIds:[...new Set(results.map(r=>r.id))]};
    });
    // Software implementation must have actual author self-test separately;
    // a generic validation label, review or QA receipt cannot substitute.
    for(const artifact of artifacts.filter(a=>a.template.kind==='implementation')){
      const results:{id:string;status:BotGateStatus}[]=[];
      for(const receipt of receipts){
        const observations=receipt.proof.observations.filter(o=>o.kind==='author-self-test'&&sameRef(o.target,artifact.ref));
        if(!observations.length)continue;
        try{this.evidence.currentEvidence(runId,receipt.id);for(const o of observations)results.push({id:receipt.id,status:o.status==='pass'?'PASS':o.status==='fail'?'FAIL':'BLOCKED'});}
        catch{results.push({id:receipt.id,status:'BLOCKED'});}
      }
      const status:BotGateStatus=results.some(r=>r.status==='FAIL')?'FAIL':results.at(-1)?.status??'NOT_EXECUTED';
      validation.push({key:'author-self-test:'+artifact.outputKey,status,evidenceIds:[...new Set(results.map(r=>r.id))]});
    }
    const status:BotGateStatus=validation.some(v=>v.status==='FAIL')?'FAIL':validation.some(v=>v.status==='BLOCKED')?'BLOCKED':validation.some(v=>v.status==='NOT_EXECUTED')?'NOT_EXECUTED':validation.some(v=>v.status==='DEFERRED')?'DEFERRED':'PASS';
    return {status,attempt,artifacts,validation,reason:status==='PASS'?'当前版本、原终态及全部任务验证已核':status==='DEFERRED'?'局部自测已核；指定验收延期到最终集成，仍非通过':'任务自证、实际测试或可判验证仍缺项'};
  }
  private conditionalNotNeeded(runId:string,nodeKey:string){
    const {node}=this.plans.hostNode(runId,nodeKey),checks=node.contract.checks.filter(c=>botPlanNodeKey(c.reviewer)===nodeKey);
    if(!checks.length||node.contract.task.acceptanceCriteriaIds.length||!node.contract.task.outputs.every(o=>['review-evidence','test-evidence'].includes(o.purpose)))return false;
    return checks.every(c=>{
      const target=this.artifacts.current(runId,c.target);
      return !!target&&this.artifactGates(runId,target.ref).some(g=>g.key===reviewBindingKey(c.binding)&&g.status==='NOT_REQUIRED');
    });
  }
  nodeGate(runId:string,nodeKey:string){
    const base=this.baseNode(runId,nodeKey);
    if(!base.attempt&&this.conditionalNotNeeded(runId,nodeKey))return {...base,status:'NOT_REQUIRED' as const,gates:[],reason:'实际事实证明条件核验任务不适用，无 Worker 事实'};
    if(base.status!=='PASS'&&base.status!=='DEFERRED')return {...base,gates:[] as GateEntry[]};
    const gates=base.artifacts.flatMap(a=>this.artifactGates(runId,a.ref));
    const status:BotGateStatus=allGatesSatisfied(gates.map(g=>g.status))?base.status:gates.some(g=>g.status==='FAIL')?'FAIL':gates.some(g=>g.status==='BLOCKED'||g.status==='STALE')?'BLOCKED':'WAITING';
    return {...base,status,gates,reason:status==='PASS'?'当前版本全部适用的必要关卡通过':status==='DEFERRED'?'局部自测及独立质量关卡已核；延期项仍须当前集成版本最终实际测试（非 PASS）':'当前产物质量关卡未齐备'};
  }
  /** A valid historical coverage report can become stale solely because the
   * same author published the successor implementation. Keep the old PASS
   * as history and identify the exact active work that can resolve it. */
  private staleCoverageImplementation(runId:string,receiptId:string){
    const {row,review,original}=this.directReviewReceipt(runId,receiptId);
    if(review.verdict!=='PASS')return null;
    const cases=this.artifacts.exact(runId,original.target,true);
    if(cases.template.kind!=='test-cases')return null;
    const contract=this.checkContract(runId,cases,original.binding),checker=this.attempts.row(review.attemptId);
    const report=this.reportFor(runId,review.reportVersionId);
    if(contract.checkKind!=='coverage'||!contract.independent||review.reviewerId!==contract.reviewer.row.instance_id||
      checker.member_id!==review.reviewerId||checker.node_key!==botPlanNodeKey(contract.check.reviewer)||
      checker.contract_digest!==contract.reviewer.row.contract_digest||
      !this.attempts.terminalVerified(checker)||!sameRef(original.report,report.ref)||report.attemptId!==checker.id)return null;
    const changed=report.inputs.flatMap(input=>{
      if(input.kind!=='artifact')return [];
      const candidate=this.artifacts.current(runId,input.source);
      return candidate&&!sameRef(candidate.ref,input.artifact)?[{input,candidate}]:[];
    });
    if(changed.length!==1)return null;
    const {input,candidate}=changed[0],old=this.artifacts.exact(runId,input.artifact),author=this.attempts.row(candidate.attemptId);
    const previous=this.attempts.row(old.attemptId);
    if(candidate.template.kind!=='implementation'||old.template.kind!=='implementation'||candidate.ref.artifactId!==old.ref.artifactId||
      candidate.ref.ordinal!==old.ref.ordinal+1||author.reason!=='business-rework'||author.previous_attempt_id!==previous.id||
      checker.plan_revision_id!==author.plan_revision_id||previous.plan_revision_id!==author.plan_revision_id||previous.contract_digest!==author.contract_digest||
      previous.work_run_id!==runId||previous.node_key!==author.node_key||previous.member_id!==author.member_id||
      previous.member_revision_id!==author.member_revision_id||previous.agent_task_id!==author.agent_task_id||
      previous.delegation_id!==author.delegation_id||!this.attempts.terminalVerified(previous))return null;
    this.artifacts.assertInputsCurrent(runId,report.inputs.filter(value=>value!==input));
    const originalPass=this.db.prepare(`SELECT 1 FROM bot_work_events e,json_each(json_extract(e.payload_json,'$.gates')) g
      WHERE e.work_run_id=? AND e.work_id=? AND e.kind='node-gate-observed' AND e.authority='host'
      AND json_extract(e.payload_json,'$.nodeKey')=? AND json_extract(g.value,'$.key')=? AND json_extract(g.value,'$.receiptId')=?
      AND json_extract(g.value,'$.targetVersionId')=? AND json_extract(g.value,'$.status')='PASS' LIMIT 1`)
      .get(runId,author.work_id,cases.nodeKey,row.binding_key,review.id,cases.ref.versionId);
    return originalPass?{candidate,author,cases,checker,bindingKey:row.binding_key}:null;
  }

  private canRepeatStaleCoverage(previous:ExecutionAttemptRow,receipt:z.infer<typeof reviewRow>){
    try{
      const stale=this.staleCoverageImplementation(previous.work_run_id,receipt.id);
      if(!stale||stale.checker.id!==previous.id)return false;
      const current=this.baseNode(previous.work_run_id,stale.author.node_key);
      return current.status==='PASS'&&current.artifacts.some(artifact=>sameRef(artifact.ref,stale.candidate.ref));
    }catch{return false;}
  }
  private ordinaryBugDefectDependencyReady(runId:string,dependencyKey:string,current:ReturnType<BotPlanService['hostNode']>,parent:BaseNode,
    activeEffect?:ExecutionAttemptRow){
    const {node,run,nodes,plan}=current,attempt=parent.attempt;
    if(!plan.document||!attempt||attempt.plan_revision_id!==run.current_plan_revision_id||
      !node.contract.dependencies.includes(dependencyKey)||attempt.member_id===node.row.instance_id)return false;

    const inputs=node.contract.task.inputs.flatMap(input=>input.kind==='output'&&botPlanNodeKey(input.source.node)===dependencyKey?[input]:[]);
    const input=inputs[0],defect=parent.artifacts.find(artifact=>artifact.outputKey===input?.source.outputKey);
    if(inputs.length!==1||!input||defect?.template.kind!=='defect'||defect.artifactType!==input.artifactType||
      !sameRef(this.artifacts.current(runId,input.source)?.ref??null,defect.ref)||
      !allGatesSatisfied(this.artifactGates(runId,defect.ref).map(gate=>gate.status)))return false;

    const implementations=node.contract.task.outputs.filter(output=>output.template.kind==='implementation');
    if(implementations.length!==1)return false;
    const target={node:node.contract.ref,outputKey:implementations[0].key};
    const frozen=this.actors.snapshot(runId,run.work_id);
    const author=frozen.team.allMemberBindings.find(member=>member.id===node.row.instance_id&&member.state==='active');
    if(!author||!ordinaryBugSelfTestApproved(this.db,{
      work_id:run.work_id,work_run_id:run.id,node_key:node.row.node_key,plan_revision_id:run.current_plan_revision_id,
      member_id:author.id,member_revision_id:author.revisionId,
    },target.outputKey)||
      !softwareBaselineChecks(this.db,attempt).some(({baselineTarget,check})=>check.kind==='ordinary-bug-baseline'&&botPlanOutputKey(baselineTarget)===botPlanOutputKey(target)&&
        parent.validation.some(result=>result.key===check.key&&result.status==='PASS'&&result.evidenceIds.length)))return false;

    // Only the scoped repair can proceed while its own output is still needed by the frozen coverage step.
    const pending=parent.artifacts.filter(artifact=>artifact!==defect).flatMap(artifact=>
      this.artifactGates(runId,artifact.ref).filter(gate=>gate.status!=='PASS').map(gate=>({artifact,gate})));
    const waiting=pending[0],producer=nodes.find(item=>item.row.node_key===dependencyKey);
    if(pending.length!==1||!waiting||!producer||waiting.artifact.template.kind!=='test-cases'||waiting.gate.applicability!=='applicable')return false;
    const cases={node:producer.contract.ref,outputKey:waiting.artifact.outputKey};
    const coverage=producer.contract.checks.find(check=>check.binding.kind==='team-rule'&&
      reviewBindingKey(check.binding)===waiting.gate.key&&botPlanOutputKey(check.target)===botPlanOutputKey(cases));
    if(!coverage)return false;
    const candidate=this.artifacts.current(runId,target);
    // A published candidate cannot open a new admission. The original
    // active author still needs this exact defect to verify that candidate.
    if(candidate){
      if(!activeEffect||activeEffect.state!=='active'||activeEffect.settled_at!==null||activeEffect.id!==candidate.attemptId||
        activeEffect.work_run_id!==runId||activeEffect.work_id!==run.work_id||activeEffect.plan_revision_id!==run.current_plan_revision_id||
        activeEffect.node_key!==node.row.node_key||activeEffect.member_id!==author.id||activeEffect.member_revision_id!==author.revisionId||
        activeEffect.contract_digest!==node.row.contract_digest||candidate.authorId!==author.id||
        candidate.source.taskId!==activeEffect.agent_task_id||candidate.source.runId!==activeEffect.agent_run_id||candidate.source.turnId!==activeEffect.agent_turn_id||
        this.attempts.latestForNode(runId,node.row.node_key)?.id!==activeEffect.id)return false;
      const heldInputs=this.attempts.inputs(activeEffect);
      if(botCanonicalDigest(candidate.inputs)!==botCanonicalDigest(heldInputs)||
        !heldInputs.some(held=>held.kind==='artifact'&&botPlanOutputKey(held.source)===botPlanOutputKey(input.source)&&sameRef(held.artifact,defect.ref)))return false;
    }
    const reviewerKey=botPlanNodeKey(coverage.reviewer),reviewer=nodes.find(item=>item.row.node_key===reviewerKey);
    if(!reviewer?.contract.dependencies.includes(node.row.node_key)||
      !ordinaryBugCoverageNodes(plan.document,frozen.team.ruleRevision.rules.rules,target,cases).includes(reviewerKey))return false;
    if(waiting.gate.status==='NOT_EXECUTED'&&waiting.gate.receiptId===null)return !this.attempts.latestForNode(runId,reviewerKey);
    if(!candidate||!activeEffect||waiting.gate.status!=='BLOCKED'||!waiting.gate.receiptId)return false;
    const stale=this.staleCoverageImplementation(runId,waiting.gate.receiptId);
    return !!stale&&stale.bindingKey===waiting.gate.key&&sameRef(stale.cases.ref,waiting.artifact.ref)&&
      sameRef(stale.candidate.ref,candidate.ref)&&stale.author.id===activeEffect.id&&this.attempts.latestForNode(runId,reviewerKey)?.id===stale.checker.id;
  }
  dependencyReady(runId:string,nodeKey:string,dependencyKey:string,activeEffect?:ExecutionAttemptRow){
    try{
      const current=this.plans.hostNode(runId,nodeKey),gate=this.nodeGate(runId,dependencyKey);
      if(gate.status==='PASS'||gate.status==='NOT_REQUIRED'||gate.status==='DEFERRED'){
        // A completed reviewer report says the reviewer performed its own
        // work, NOT that the reviewed design/implementation passed. A
        // consumer who depends only on that report must still respect the
        // current target gate. A different designated check on that same
        // target may proceed once the specifically preceding check is valid
        // (it need not wait for its own future verdict).
        const checks=current.plan.document?.checks??[];
        for(const prior of checks.filter(c=>botPlanNodeKey(c.reviewer)===dependencyKey)){
          const target=this.artifacts.current(runId,prior.target);if(!target)return false;
          const actual=this.artifactGates(runId,target.ref).find(g=>g.key===reviewBindingKey(prior.binding));
          if(!actual||!['PASS','NOT_REQUIRED'].includes(actual.status))return false;
          const sameTargetCheck=checks.some(c=>botPlanNodeKey(c.reviewer)===nodeKey&&botPlanOutputKey(c.target)===botPlanOutputKey(prior.target));
          if(!sameTargetCheck&&!['PASS','NOT_REQUIRED','DEFERRED'].includes(this.nodeGate(runId,target.nodeKey).status))return false;
        }
        return true;
      }
      // Reviewer/QA may read the current author output after its real
      // terminal/local validation while ordinary downstream must wait all
      // applicable gates; a frozen deferral never means AC PASS.
      const parent=this.baseNode(runId,dependencyKey);
      if(parent.status!=='PASS'&&parent.status!=='DEFERRED')return false;
      if(parent.status==='PASS'&&parent.artifacts.some(target=>this.ordinaryBugImpactScope(runId,nodeKey,target)))return true;
      if((gate.status==='WAITING'||gate.status==='BLOCKED'&&activeEffect)&&parent.status==='PASS'&&this.ordinaryBugDefectDependencyReady(runId,dependencyKey,current,parent,activeEffect))return true;
      const checks=current.node.contract.checks.filter(c=>botPlanNodeKey(c.reviewer)===nodeKey&&botPlanNodeKey(c.target.node)===dependencyKey);
      const frozen=this.actors.snapshot(runId,current.run.work_id);
      return checks.some(check=>{
        const artifact=this.artifacts.current(runId,check.target);if(!artifact)return false;
        const targetGates=this.artifactGates(runId,artifact.ref),key=reviewBindingKey(check.binding),own=targetGates.find(g=>g.key===key);
        if(!own||['PASS','FAIL','NOT_REQUIRED'].includes(own.status))return false;
        if(check.binding.kind==='team-rule'){
          const binding=check.binding,required=frozen.team.ruleRevision.rules.rules.find(r=>r.id===binding.ruleId)?.checks.find(c=>c.key===binding.checkKey);
          if(!required||!required.predecessorKeys.every(k=>targetGates.some(g=>g.key==='rule:'+binding.ruleId+':'+k&&['PASS','NOT_REQUIRED'].includes(g.status))))return false;
          // A QA check can read author's result only after all other
          // applicable review/coverage prerequisites, even across rules.
          if(required.waitForKinds?.length){
            const kindFor=(key:string)=>{
              if(key.startsWith('rule:')){
                const r=frozen.team.ruleRevision.rules.rules.flatMap(r=>r.checks.map(c=>({key:'rule:'+r.id+':'+c.key,kind:c.kind}))).find(c=>c.key===key);
                return r?.kind;
              }
              return 'review' as const;
            };
            if(targetGates.some(g=>g.key!==key&&required.waitForKinds!.includes(kindFor(g.key)??'review')&&!['PASS','NOT_REQUIRED'].includes(g.status)))return false;
            if(!this.coverageReady(runId,check))return false;
          }
        }
        return true;
      });
    }catch{return false;}
  }
  private retainedFailure(runId:string,gate:ReturnType<BotQualityService['nodeGate']>,id:string){
    try{
      const evidence=this.evidence.currentEvidence(runId,id);
      const actualFailures=evidence.proof.observations.filter(observation=>observation.status==='fail');
      const validationFailed=evidence.attemptId===gate.attempt?.id&&gate.validation.some(entry=>
        entry.status==='FAIL'&&entry.evidenceIds.includes(evidence.id)&&actualFailures.some(observation=>
          (observation.key===entry.key&&['validation','actual-test','author-self-test'].includes(observation.kind))||
          (observation.kind==='author-self-test'&&gate.artifacts.some(artifact=>
            entry.key==='author-self-test:'+artifact.outputKey&&sameRef(observation.target,artifact.ref)))));
      if(validationFailed)return true;
      const reviewer=this.attempts.row(evidence.attemptId);
      if(this.attempts.latestForNode(runId,reviewer.node_key)?.id!==reviewer.id||!this.attempts.terminalVerified(reviewer))return false;
      return gate.gates.some(entry=>{
        if(entry.status!=='FAIL'||!entry.evidenceIds.includes(evidence.id))return false;
        const target=gate.artifacts.find(artifact=>artifact.ref.versionId===entry.targetVersionId);
        if(!target)return false;
        const check=this.plans.hostNode(runId,target.nodeKey).node.contract.checks.find(item=>
          reviewBindingKey(item.binding)===entry.key&&botPlanNodeKey(item.target.node)===target.nodeKey&&item.target.outputKey===target.outputKey);
        if(!check)return false;
        const kinds=reviewObservationKinds(this.checkContract(runId,target,check.binding).checkKind);
        return actualFailures.some(observation=>kinds.includes(observation.kind)&&sameRef(observation.target,target.ref)&&
          entry.dimensions?.some(dimension=>dimension.name===observation.key&&dimension.verdict==='FAIL'&&dimension.evidenceIds.includes(evidence.id)));
      });
    }catch{return false;}
  }
  upstreamReworkEvidence(runId:string,nodeKey:string){
    const gate=this.nodeGate(runId,nodeKey),attempt=gate.attempt;
    if(!attempt||gate.status!=='FAIL'||!this.attempts.terminalVerified(attempt))return [];
    const ids=new Set(gate.validation.concat(gate.gates).filter(entry=>entry.status==='FAIL').flatMap(entry=>entry.evidenceIds));
    return [...ids].filter(id=>this.retainedFailure(runId,gate,id)).map(evidenceId=>({downstreamAttemptId:attempt.id,evidenceId}));
  }

  private reworkPrevious(actor:ActualBotActor,next:ExecutionAttemptRow){
    const previous=next.previous_attempt_id?this.attempts.row(next.previous_attempt_id):null;
    if(!previous||actor.phase!=='accepted'||actor.workRunId!==next.work_run_id||actor.workId!==next.work_id||
      actor.nodeKey!==next.node_key||actor.taskId!==next.agent_task_id||actor.memberId!==next.member_id||
      actor.memberRevisionId!==next.member_revision_id||previous.work_run_id!==next.work_run_id||previous.work_id!==next.work_id||
      previous.node_key!==next.node_key||previous.member_id!==next.member_id||previous.member_revision_id!==next.member_revision_id||
      previous.agent_task_id!==actor.taskId||previous.delegation_id!==next.delegation_id||!this.attempts.terminalVerified(previous))
      throw new Error('返工资料不属于原作者的实际任务');
    return previous;
  }

  private directReviewReceipt(runId:string,id:string){
    const row=reviewRow.parse(this.db.prepare('SELECT * FROM bot_review_receipts WHERE work_run_id=? AND id=?').get(runId,id));
    return {row,review:this.viewReview(row),original:botSubmitReviewSchema.parse(JSON.parse(row.input_json))};
  }

  private directReviewReworkReceipts(previous:ExecutionAttemptRow){
    const runId=previous.work_run_id;
    return this.artifacts.forAttempt(runId,previous.id).flatMap(target=>{
      if(this.artifacts.byId(runId,target.artifactId).current_version_id!==target.ref.versionId)return [];
      return this.artifactGates(runId,target.ref).flatMap(gate=>{
        if(gate.status!=='FAIL'||!gate.receiptId)return [];
        const {row,review,original}=this.directReviewReceipt(runId,gate.receiptId);
        const {independent,checkKind}=this.checkContract(runId,target,original.binding);
        if(!independent||checkKind!=='review')return [];
        const reviewer=this.attempts.row(review.attemptId);
        if(!gate.dimensions?.some(d=>d.verdict==='FAIL')||review.verdict!=='FAIL'||!sameRef(original.target,target.ref)||
          reviewer.work_run_id!==runId||reviewer.member_id===previous.member_id||!this.attempts.terminalVerified(reviewer))
          throw Error('当前原独立失败判决、证据或审核实际终态不可核');
        return [{id:review.id,intentDigest:row.intent_digest}];
      });
    }).sort((a,b)=>a.id.localeCompare(b.id));
  }

  private directReviewReworkReservation(next:ExecutionAttemptRow){
    if(next.reason!=='business-rework')return null;
    const raw=this.db.prepare(`SELECT payload_json FROM bot_work_events
      WHERE work_run_id=? AND work_id=? AND kind='direct-review-rework-reserved' AND authority='host' AND causation_id=?`)
      .get(next.work_run_id,next.work_id,next.id);
    if(!raw)return null;
    const {payload_json}=z.object({payload_json:z.string()}).parse(raw);
    const reservation=directReviewReworkPayload.parse(JSON.parse(payload_json));
    if(reservation.previousAttemptId!==next.previous_attempt_id||this.attempts.upstreamReworkCause(next))
      throw Error('原独立审核资料与本次返工预留不符');
    return reservation;
  }

  private verifyDirectReviewReworkReservation(next:ExecutionAttemptRow){
    const reservation=this.directReviewReworkReservation(next);
    if(!reservation)return;
    const previous=this.attempts.row(reservation.previousAttemptId);
    if(!this.attempts.terminalVerified(previous)||
      botCanonicalDigest(this.directReviewReworkReceipts(previous))!==botCanonicalDigest(reservation.receipts))
      throw Error('原独立失败判决与返工预留已不一致');
  }

  directReviewReworkMaterials(actor:ActualBotActor,next:ExecutionAttemptRow){
    const reservation=this.directReviewReworkReservation(next);
    if(!reservation)return [];
    const previous=this.reworkPrevious(actor,next),runId=previous.work_run_id;
    return reservation.receipts.map(pin=>{
      const {row,review,original}=this.directReviewReceipt(runId,pin.id);
      const target=this.artifacts.exact(runId,original.target),report=this.artifacts.exact(runId,original.report);
      assertArtifactReadable(this.db,target,actor.projectId,actor.teamId);
      assertArtifactReadable(this.db,report,actor.projectId,actor.teamId);
      if(row.intent_digest!==pin.intentDigest||review.verdict!=='FAIL'||target.attemptId!==previous.id||
        target.actorBindingId!==actor.bindingId||report.attemptId!==review.attemptId||report.authorId!==review.reviewerId||
        report.authorId===actor.memberId||!this.attempts.terminalVerified(this.attempts.row(review.attemptId)))
        throw Error('返工的原版本与独立审核报告不可核');
      return {target,report,failureRef:'review-rework:'+review.id,
        failure:{receiptId:review.id,reviewerAttemptId:review.attemptId,target:target.ref,report:report.ref,
          dimensions:review.dimensions.filter(d=>d.verdict==='FAIL')}};
    });
  }

  reviewerReworkMaterials(actor:ActualBotActor,next:ExecutionAttemptRow){
    if(next.reason!=='business-rework'&&next.reason!=='verification-retry')return [];
    const {node}=this.plans.hostNode(next.work_run_id,next.node_key);
    if(!node.contract.checks.some(check=>botPlanNodeKey(check.reviewer)===next.node_key))return [];
    let recheck=next;
    while(recheck.reason==='verification-retry'){
      const previous=this.reworkPrevious(actor,recheck);
      if(previous.ordinal>=recheck.ordinal)throw Error('原复验尝试顺序不可核');
      recheck=previous;
    }
    if(recheck.reason!=='business-rework')return [];

    const previous=this.reworkPrevious(actor,recheck),runId=next.work_run_id;
    const oldInputs=this.attempts.inputs(previous),currentInputs=this.attempts.inputs(next);
    const failures=z.array(reviewRow).parse(this.db.prepare(`SELECT * FROM bot_review_receipts
      WHERE work_run_id=? AND attempt_id=? AND reviewer_id=? AND verdict='FAIL' ORDER BY rowid`)
      .all(runId,previous.id,actor.memberId));
    return failures.flatMap(row=>{
      const review=this.viewReview(row),original=botSubmitReviewSchema.parse(JSON.parse(row.input_json));
      const input=currentInputs.find(value=>value.kind==='artifact'&&value.artifact.artifactId===original.target.artifactId&&
        value.artifact.ordinal>original.target.ordinal);
      if(input?.kind!=='artifact')return [];
      const target=this.artifacts.exact(runId,input.artifact,true);
      if(!node.contract.checks.some(check=>botPlanNodeKey(check.reviewer)===next.node_key&&check.target.outputKey===target.outputKey&&
        botPlanNodeKey(check.target.node)===target.nodeKey&&reviewBindingKey(check.binding)===review.bindingKey))return [];
      const {reviewer,independent,checkKind}=this.checkContract(runId,target,original.binding);
      if(!independent||checkKind!=='review')return [];
      const report=this.artifacts.exact(runId,original.report);
      assertArtifactReadable(this.db,target,actor.projectId,actor.teamId);
      assertArtifactReadable(this.db,report,actor.projectId,actor.teamId);
      if(reviewer.row.node_key!==next.node_key||reviewer.row.instance_id!==actor.memberId||reviewer.row.contract_digest!==next.contract_digest||
        target.authorId===actor.memberId||target.source.taskId===actor.taskId||report.attemptId!==previous.id||report.authorId!==actor.memberId||
        report.source.taskId!==actor.taskId||!oldInputs.some(value=>value.kind==='artifact'&&sameRef(value.artifact,original.target)))
        throw Error('原失败报告不属于当前独立复审的同一任务及目标');
      return [{target:target.ref,report,failureRef:'review-rework:'+review.id,
        failure:{receiptId:review.id,reviewerAttemptId:review.attemptId,target:original.target,report:report.ref,
          dimensions:review.dimensions.filter(d=>d.verdict==='FAIL')}}];
    });
  }

  upstreamReworkMaterials(actor:ActualBotActor,next:ExecutionAttemptRow){
    const cause=this.attempts.upstreamReworkCause(next);
    if(!cause)return null;
    const previous=this.reworkPrevious(actor,next);

    const downstream=this.attempts.row(cause.downstreamAttemptId);
    const evidence=this.evidence.get(next.work_run_id,cause.evidenceId);
    const failures=evidence.proof.observations.filter(observation=>observation.status==='fail');
    if(downstream.work_run_id!==next.work_run_id||downstream.work_id!==next.work_id||downstream.node_key===next.node_key||
      evidence.attemptId!==downstream.id||!this.attempts.terminalVerified(downstream)||!evidence.proof.fullOutput?.complete||!failures.length)
      throw new Error('上游返工的原下游失败证据不可核');

    const originals=this.artifacts.forAttempt(next.work_run_id,previous.id);
    if(!originals.length||originals.some(artifact=>artifact.nodeKey!==next.node_key||artifact.authorId!==actor.memberId||
      artifact.source.taskId!==actor.taskId||artifact.source.runId!==previous.agent_run_id||artifact.source.turnId!==previous.agent_turn_id))
      throw new Error('上游返工的原作者封存版本不可核');
    // Keep the specific authorization as provenance. This is historical
    // material for the assigned revision, not a current downstream gate.
    return {originals,failureRef:'upstream-rework:'+evidence.id,
      failure:{evidenceId:evidence.id,downstreamAttemptId:downstream.id,nodeKey:downstream.node_key,
        originalDigest:evidence.proof.originalDigest,observations:failures.map(({kind,key,target,detail})=>({kind,key,target,detail}))}};
  }
  private upstreamReworkAllowed(previous:ExecutionAttemptRow,cause:BotUpstreamRework){
    const runId=previous.work_run_id;
    try{
      const downstream=this.attempts.row(cause.downstreamAttemptId);
      if(downstream.work_run_id!==runId||downstream.node_key===previous.node_key||
        !this.attempts.terminalVerified(previous)||!this.attempts.terminalVerified(downstream))return false;
      const gate=this.nodeGate(runId,downstream.node_key);
      if(gate.attempt?.id!==downstream.id||gate.status!=='FAIL'||!this.retainedFailure(runId,gate,cause.evidenceId))return false;
      if(this.authorRecovery(previous).length)return false;
      const pending=[...this.attempts.inputs(downstream)];
      const visited=new Set<string>();
      while(pending.length){
        const input=pending.pop()!;
        if(input.kind!=='artifact'||visited.has(input.artifact.versionId))continue;
        visited.add(input.artifact.versionId);
        const artifact=this.artifacts.exact(runId,input.artifact,true);
        if(artifact.attemptId===previous.id&&artifact.nodeKey===previous.node_key)return true;
        for(const upstream of artifact.inputs)pending.push(upstream);
      }
      return false;
    }catch{return false;}
  }
  private canReworkStaleInputs(previous:ExecutionAttemptRow){
    const runId=previous.work_run_id;
    try{
      const recordedChange=this.db.prepare(`SELECT 1 FROM bot_work_events e
        JOIN bot_artifact_versions v ON v.id=e.causation_id AND v.artifact_id=?
        WHERE e.work_run_id=? AND e.authority='host' AND e.kind='artifact-input-stale'
        AND json_extract(e.payload_json,'$.affectedAttemptId')=?
        AND json_extract(e.payload_json,'$.oldVersionId')=? AND v.ordinal<=?`);
      return this.attempts.inputs(previous).some(input=>{
        if(input.kind!=='artifact')return false;
        const current=this.artifacts.current(runId,input.source);
        return !!current&&current.ref.artifactId===input.artifact.artifactId&&current.ref.ordinal>input.artifact.ordinal&&
          !!recordedChange.get(current.ref.artifactId,runId,previous.id,input.artifact.versionId,current.ref.ordinal)&&
          this.dependencyReady(runId,previous.node_key,current.nodeKey);
      });
    }catch{return false;}
  }
  canReworkInterruptedDependency(previous:ExecutionAttemptRow){
    try{
      if(this.attempts.latestForNode(previous.work_run_id,previous.node_key)?.id!==previous.id||
        !this.attempts.interruptedTerminalVerified(previous))return false;
      const {node}=this.plans.hostNode(previous.work_run_id,previous.node_key);
      return node.row.state==='cancelled'&&node.contract.task.failurePolicy.onBusinessFailure==='rework'&&
        node.row.contract_digest===previous.contract_digest&&node.row.instance_id===previous.member_id&&
        !this.db.prepare('SELECT 1 FROM bot_review_receipts WHERE attempt_id=?').get(previous.id)&&
        !this.authorRecovery(previous).length&&this.canReworkStaleInputs(previous);
    }catch{return false;}
  }
  verificationRetryBlockages(previous: ExecutionAttemptRow) {
    try {
      const { run, plan, work, node } = this.plans.hostNode(previous.work_run_id, previous.node_key);
      if (previous.state !== 'completed' || previous.settled_at === null ||
        run.ended_at !== null || !['running', 'waiting', 'needs-user'].includes(run.state) ||
        run.current_plan_revision_id !== previous.plan_revision_id || plan.requirementRevisionId !== work.requirement.id ||
        node.row.contract_digest !== previous.contract_digest || node.row.instance_id !== previous.member_id) return null;

      const reviews = z.array(reviewRow).parse(this.db.prepare(
        'SELECT * FROM bot_review_receipts WHERE work_run_id=? AND attempt_id=?').all(previous.work_run_id, previous.id));
      const blockages: {
        target: BotArtifactRef; binding: BotReviewBindingRef; dimension: string;
        evidence: ReturnType<BotEvidenceService['get']>[];
      }[] = [];
      for (const review of reviews) {
        if (review.verdict !== 'BLOCKED' || review.reviewer_id !== previous.member_id) return null;
        const original = botSubmitReviewSchema.parse(JSON.parse(review.input_json));
        const target = this.artifacts.exact(previous.work_run_id, original.target, true);
        const contract = this.checkContract(previous.work_run_id, target, original.binding);
        const gate = this.checkOnArtifact(target, contract.check, 'applicable', []);
        if (gate.status !== 'BLOCKED' || gate.receiptId !== review.id || !gate.dimensions) return null;

        const kinds = reviewObservationKinds(contract.checkKind);
        for (const dimension of gate.dimensions.filter(d => d.verdict === 'BLOCKED')) {
          const evidence = dimension.evidenceIds.map(id => this.evidence.get(previous.work_run_id, id)).filter(receipt =>
            receipt.proof.observations.some(observation => observation.key === dimension.name &&
              sameRef(observation.target, target.ref) && kinds.includes(observation.kind) &&
              (observation.status === 'blocked' || observation.status === 'unknown')));
          if (!evidence.length) return null;
          blockages.push({ target: target.ref, binding: original.binding, dimension: dimension.name, evidence });
        }
      }
      return blockages.length ? blockages : null;
    } catch {
      return null;
    }
  }
  private reattemptAllowed(previous:ExecutionAttemptRow,reason:string,upstreamRework?:BotUpstreamRework){
    if(previous.settled_at===null||previous.state==='unknown')return false;
    if(reason==='missing-output-supplement')return this.safeMissingOutputSupplementInput(previous.id)!==null;
    if(reason==='transient-retry')return previous.state==='failed';
    if(reason==='verification-retry')return this.verificationRetryBlockages(previous)!==null;
    if(reason==='business-rework'){
      const current=this.plans.hostNode(previous.work_run_id,previous.node_key),node=current.node;
      // Re-executing a settled node under a user-confirmed new contract is
      // distinct from retrying a business failure under the same contract.
      if(!upstreamRework&&['failed','blocked','completed'].includes(previous.state)&&
        node.row.state==='pending'&&node.row.instance_id===previous.member_id&&previous.plan_revision_id!==current.run.current_plan_revision_id&&
        current.work.confirmation?.requirementDigest===current.plan.requirementDigest&&current.plan.requirementRevisionId===current.work.requirement.id&&
        this.db.prepare("SELECT 1 FROM bot_work_events WHERE work_run_id=? AND kind='plan-revised' AND authority='host' AND causation_id=? AND EXISTS(SELECT 1 FROM json_each(json_extract(payload_json,'$.affectedRequirementNodes')) WHERE value=?)").get(previous.work_run_id,current.run.current_plan_revision_id,previous.node_key))
        return true;
      if(node.contract.task.failurePolicy.onBusinessFailure!=='rework')return false;
      if(upstreamRework)return this.upstreamReworkAllowed(previous,upstreamRework);
      if(previous.state==='cancelled')return this.canReworkInterruptedDependency(previous);
      const oldReviews=z.array(reviewRow).parse(this.db.prepare('SELECT * FROM bot_review_receipts WHERE attempt_id=?').all(previous.id));
      if(oldReviews.length){
        const newTargets=oldReviews.every(r=>this.artifacts.byId(previous.work_run_id,r.target_artifact_id).current_version_id!==r.target_version_id&&
          (!this.failureCycle(r.target_artifact_id,r.binding_key).executionFault||this.recoveredReviewer(previous,r)));
        if(newTargets)return true; // same actual reviewer, genuinely newer author version
        if(oldReviews.every(r=>this.canRepeatStaleCoverage(previous,r)))return true;
      }
      const gate=this.nodeGate(previous.work_run_id,previous.node_key);
      if(gate.status!=='FAIL'){
        return !oldReviews.length&&['blocked','failed'].includes(node.row.state)&&node.row.contract_digest===previous.contract_digest&&
          node.row.instance_id===previous.member_id&&!this.authorRecovery(previous).length&&
          this.attempts.terminalVerified(previous)&&this.canReworkStaleInputs(previous);
      }
      const recoveries=this.authorRecovery(previous);
      if(recoveries.length)return recoveries.every(r=>r.valid);
      return gate.artifacts.every(a=>this.artifactGates(previous.work_run_id,a.ref).every(g=>!this.failureCycle(a.artifactId,g.key).executionFault));
    }
    return reason==='verified-resume'&&['failed','blocked'].includes(previous.state);
  }
  refreshNode(runId:string,nodeKey:string){
    return this.db.transaction(()=>{
      const current=this.plans.hostNode(runId,nodeKey),gate=this.nodeGate(runId,nodeKey);
      if(gate.attempt?.state==='completed'&&gate.attempt.settled_at!==null){
        const state=gate.status==='PASS'||gate.status==='DEFERRED'?'complete':gate.status==='FAIL'?'failed':gate.status==='BLOCKED'||gate.status==='STALE'?'blocked':'waiting-gate';
        if(current.node.row.state!==state)this.attempts.setGateState(gate.attempt.id,state);
      }
      const payload={nodeKey,attemptId:gate.attempt?.id??null,status:gate.status,validation:gate.validation,
        artifacts:gate.artifacts.map(a=>a.ref),gates:gate.gates,reason:gate.reason},digest=botCanonicalDigest(payload);
      const prior=this.db.prepare("SELECT json_extract(payload_json,'$.digest') AS digest FROM bot_work_events WHERE work_run_id=? AND kind='node-gate-observed' AND json_extract(payload_json,'$.nodeKey')=? ORDER BY seq DESC LIMIT 1").get(runId,nodeKey);
      if(!prior||z.object({digest:z.string()}).parse(prior).digest!==digest)
        workEvent(this.db,current.run.work_id,current.run.id,'node-gate-observed','host',gate.attempt?.id??nodeKey,{...payload,digest},this.now());
      return payload;
    }).immediate();
  }
  deliveryReadiness(runId:string){
    const run=this.plans.hostRun(runId);
    const nodes=run.nodes.map(n=>({nodeKey:n.row.node_key,...this.nodeGate(runId,n.row.node_key)}));
    const artifacts=(run.plan.document?.delivery??[]).map(source=>{
      try{const a=this.artifacts.current(runId,source);if(a)this.artifacts.assertInputsCurrent(runId,a.inputs);return {source,artifact:a?.ref??null};}
      catch{return {source,artifact:null};}
    });
    const deferrals=run.nodes.flatMap(n=>{
      const local=nodes.find(g=>g.nodeKey===n.row.node_key);
      if(local?.status!=='DEFERRED')return [];
      return n.contract.task.validation.flatMap(v=>{
        const defer=v.defer;
        if(!defer||local.validation.find(a=>a.key===v.key)?.status!=='DEFERRED')return [];
        const validator=nodes.find(g=>g.nodeKey===botPlanNodeKey(defer.final.validator)),integration=nodes.find(g=>g.nodeKey===botPlanNodeKey(defer.final.integrated.node));
        const integrated=integration?.artifacts.find(a=>a.outputKey===defer.final.integrated.outputKey&&a.gitProof!==null);
        const finalValidation=validator?.validation.find(a=>a.key===defer.final.validationKey);
        const ready=integration?.status==='PASS'&&!!integrated&&validator?.status==='PASS'&&finalValidation?.status==='PASS';
        return [{nodeKey:local.nodeKey,validationKey:v.key,criterionIds:v.criterionIds,missing:defer.missing,final:defer.final,
          integrated:integrated?.ref??null,evidenceIds:finalValidation?.evidenceIds??[],ready}];
      });
    });
    const resolved=(n:typeof nodes[number])=>n.status==='PASS'||n.status==='NOT_REQUIRED'||n.status==='DEFERRED'&&
      n.validation.filter(v=>v.status==='DEFERRED').every(v=>deferrals.some(d=>d.nodeKey===n.nodeKey&&d.validationKey===v.key&&d.ready));
    return {ready:run.plan.requirementRevisionId===run.work.requirement.id&&nodes.every(resolved)&&artifacts.length>0&&artifacts.every(a=>a.artifact!==null),nodes,artifacts,deferrals};
  }

  completedDirectDocumentDelivery(actor:ActualBotActor,attemptId:string){
    if(actor.phase!=='accepted'||actor.nodeKey!==null||!actor.workRunId)return null;
    const runId=actor.workRunId,{run,nodes,plan}=this.plans.hostRun(runId),node=nodes[0],task=node?.contract.task;
    if(run.work_id!==actor.workId||run.state!=='running'||run.ended_at!==null||nodes.length!==1||
      !task||task.access.workspace!=='private-work-documents'||task.access.policyRef!==documentWorkPolicyId||
      (task.access.mode!=='write'&&task.access.mode!=='enforced-read-only')||task.access.paths.length||task.integration||
      task.outputs.some(output=>output.template.kind==='implementation')||task.validation.some(check=>!check.documentCheck||check.defer)||
      !plan.document||plan.document.checks.length)return null;
    const readiness=this.deliveryReadiness(runId),gate=readiness.nodes[0],row=gate?.attempt;
    if(!readiness.ready||readiness.deferrals.length||gate?.status!=='PASS'||!row||row.id!==attemptId||
      row.plan_revision_id!==run.current_plan_revision_id||row.source_actor_id!==actor.bindingId||
      row.source_task_id!==actor.taskId||row.member_id!==actor.memberId||row.member_revision_id!==actor.memberRevisionId||
      row.delegation_id!==null||row.agent_attempt_id!==null||row.agent_task_id!==row.source_task_id||
      row.agent_run_id!==row.source_run_id||row.agent_turn_id!==row.source_turn_id||!this.attempts.terminalVerified(row))return null;
    const artifacts:BotArtifactView[]=[];
    for(const {artifact} of readiness.artifacts){
      const view=gate.artifacts.find(value=>artifact&&sameRef(value.ref,artifact));
      if(!view||view.attemptId!==row.id||view.actorBindingId!==actor.bindingId||view.gitProof)return null;
      artifacts.push(view);
    }
    const evidenceIds=[...new Set(gate.validation.flatMap(value=>value.evidenceIds))];
    const receipts=evidenceIds.map(id=>this.evidence.currentEvidence(runId,id));
    if(receipts.some(receipt=>receipt.attemptId!==row.id||receipt.source.taskId!==row.source_task_id||
      receipt.source.runId!==row.source_run_id||receipt.source.turnId!==row.source_turn_id))return null;
    return {attemptId:row.id,originalTurnId:row.source_turn_id,artifacts,validation:gate.validation,
      receipts:receipts.map(({id,operationRef,proof})=>({id,operationRef,digest:proof.originalDigest,observations:proof.observations}))};
  }
}
