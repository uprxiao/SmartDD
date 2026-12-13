import {z} from 'zod';
import type Database from 'better-sqlite3';
import {botDigestSchema,botInstanceIdSchema,botInstanceRevisionIdSchema,botReferenceIdSchema,botTeamIdSchema} from '@shared/bot-config';
import {botConfirmationIdSchema,botPlanRevisionIdSchema,botSoftwareRuntimeReceiptSchema,botWorkIdSchema,type BotPreflightProof,type BotRequirementAttachment} from '@shared/bot-work';
import {botSoftwareVerificationCheckSchema} from '@shared/bot-execution';
import {botPlanDeferredFinalTests,botPlanNodeKey,botPlanOutputKey,botPlanOutputRefSchema,type BotPlanDocument} from '@shared/bot-plan';
import type {BotActorService} from './actor-service';
import type {BotPlanService} from './plan-service';
import type {ExecutionAttemptRow} from './attempt-service';
import {botExecutionCandidateSchema,type BotPreflightContext} from './launch-service';
import {botCanonicalDigest} from './content-store';
import {SoftwareVerificationBlocked,trustedNodeRecipeSchema,type SoftwareVerificationEnvironment} from './software-test-runner';
import {softwareVerificationEnvironmentReceipt,softwareVerificationRecipeSchema,softwareVerificationRequiresPrivateCwd,softwareVerificationRuntimeId} from './software-verification-runtime';
import {workEvent} from './work-ledger';
import {ruleApplicability} from './quality-engine';

const kind='software-verification-approved';
const coveredRecipe=trustedNodeRecipeSchema.omit({cases:true}).extend({caseSource:z.literal('approved-coverage')});
const approvalSchema=z.object({
  workId:botWorkIdSchema,projectId:botReferenceIdSchema,teamId:botTeamIdSchema,confirmationId:botConfirmationIdSchema,
  planId:botPlanRevisionIdSchema,planDigest:botDigestSchema,nodeKey:botReferenceIdSchema,memberId:botInstanceIdSchema,
  memberRevisionId:botInstanceRevisionIdSchema,target:botPlanOutputRefSchema,check:botSoftwareVerificationCheckSchema,recipe:z.union([softwareVerificationRecipeSchema,coveredRecipe]),
}).strict().refine(approval=>approval.check.kind==='actual-test'||'cases' in approval.recipe,
  {path:['recipe'],message:'只有独立 QA 可在实际覆盖后绑定用例'})
  .refine(({recipe,check})=>!('runtime' in recipe)||(
    recipe.runtime==='python-container'?check.kind==='author-self-test':
    check.kind==='actual-test'||check.kind==='final-integration-test'&&recipe.runs===2
  ),{path:['recipe'],message:'独立 QA 须有独立观察入口及获准复验次数，作者自测须使用作者配方'});
type Approval=z.infer<typeof approvalSchema>;
export type SoftwareVerificationApproval=Approval;
type SoftwareCheck=Approval['check'];
const retained=z.object({approval:approvalSchema,digest:botDigestSchema,snapshotId:botReferenceIdSchema,environment:botSoftwareRuntimeReceiptSchema.optional()}).strict();
const event=z.object({id:z.string().uuid(),payload_json:z.string()});
const same=(a:unknown,b:unknown)=>botCanonicalDigest(a)===botCanonicalDigest(b);
const isDeferredFinalTest=(document:BotPlanDocument,nodeKey:string,key:string,target:Approval['target'])=>
  botPlanDeferredFinalTests(document).some(final=>botPlanNodeKey(final.validator)===nodeKey&&final.validationKey===key&&
    botPlanOutputKey(final.integrated)===botPlanOutputKey(target));

export function softwareVerificationApprovalEvidence(raw:unknown){
  const a=approvalSchema.parse(raw);
  const id='software-verification:'+botCanonicalDigest({workId:a.workId,planId:a.planId,nodeKey:a.nodeKey,target:a.target,check:a.check});
  return {id,digest:botCanonicalDigest(a)};
}

function assertObserverSources(recipe:Approval['recipe'],attachments:readonly BotRequirementAttachment[]){
  if(!('runtime' in recipe)||recipe.runtime!=='python-observer')return;
  const frozen=new Map(attachments.filter(a=>a.access==='verification-only').map(({content})=>[content.id,content]));
  if([...recipe.launcher.files,...recipe.oracle.files].some(({content})=>!same(frozen.get(content.id)??null,content)))
    throw Error('独立验证的脚本不属于当前已确认的独立验证材料版本');
}

function hasSoftwareProof(proof:BotPreflightProof,approval:Approval){
  const agreed=softwareVerificationApprovalEvidence(approval);
  return ['authorization','enforced-access'].every(key=>{
    const check=proof.checks.find(entry=>entry.key===key);
    return check?.state==='verified'&&check.evidence.filter(e=>e.id===agreed.id).length===1&&check.evidence.some(e=>same(e,agreed));
  });
}

/** Original host-approved recipe, scoped to the same accepted plan and actual member. */
export class SoftwareVerificationApprovals{
  constructor(private readonly d:{db:Database.Database;actors:BotActorService;plans:BotPlanService;retainedAuthor?:(row:ExecutionAttemptRow)=>boolean;validateRuntime?:(recipe:Approval['recipe'])=>void;
    probeEnvironment:(recipe:Approval['recipe'])=>SoftwareVerificationEnvironment},private readonly now=Date.now){}

  probeApprovedEnvironment(recipe: Approval['recipe'],expectedDigest?:string) {
    this.d.validateRuntime?.(recipe);
    const observed=this.d.probeEnvironment(recipe);
    if(expectedDigest!==undefined&&softwareVerificationEnvironmentReceipt(recipe,observed).digest!==expectedDigest)
      throw new SoftwareVerificationBlocked('isolation-not-proven');
    return observed;
  }

  /** Check which confirmed recipes cover the frozen plan before considering runtime permissions. */
  checkPlanContract(context:BotPreflightContext,document:BotPlanDocument,raw:readonly unknown[]){
    const {input,configuration,work}=context;
    const nodes=new Map(document.entries.flatMap(entry=>entry.kind==='task'?[[entry.id,entry] as const]:
      entry.tickets.map(ticket=>[entry.id+'/'+ticket.id,ticket] as const)));
    const outputAt=(target:Approval['target'])=>nodes.get(botPlanNodeKey(target.node))?.outputs.find(output=>output.key===target.outputKey);
    const key=(nodeKey:string,check:SoftwareCheck,target?:Approval['target'])=>botCanonicalDigest({nodeKey,check,
      ...(check.kind!=='author-self-test'&&target?{target:botPlanOutputKey(target)}:{})});
    const required=new Set<string>();
    const missingOutputs=new Map<string,Set<string>>();
    for(const [nodeKey,node] of nodes){
      const outputs=node.outputs.filter(output=>output.template.kind==='implementation').map(output=>output.key);
      if(!outputs.length)continue;
      missingOutputs.set(nodeKey,new Set(outputs));
      for(const check of node.validation){
        if(!check.defer&&!check.documentCheck)required.add(key(nodeKey,{kind:'author-self-test',key:check.key}));
      }
    }
    const independentTargets=new Set<string>(),softwareReviewers=new Set<string>();
    const finalTests=botPlanDeferredFinalTests(document);
    const integrationTarget=(nodeKey:string,dimension:string,target:Approval['target'])=>
      botCanonicalDigest({nodeKey,dimension,target:botPlanOutputKey(target)});
    for(const planned of document.checks){
      const output=outputAt(planned.target);
      if(output?.template.kind!=='implementation')continue;
      const nodeKey=botPlanNodeKey(planned.reviewer),reviewer=nodes.get(nodeKey);
      if(reviewer?.access.workspace==='private-work-documents'&&reviewer.access.mode==='enforced-read-only')softwareReviewers.add(nodeKey);
      if(planned.binding.kind!=='team-rule')continue;
      const binding=planned.binding,policy=configuration.team.ruleRevision.rules.rules.find(rule=>rule.id===binding.ruleId&&rule.enabled);
      if(!policy||policy.checks.find(check=>check.key===binding.checkKey)?.kind!=='test')continue;
      const guaranteed=ruleApplicability(policy,{artifactType:output.artifactType,templateKind:output.template.kind,
        workTypeId:work.requirement.workTypeId,participants:new Set(),participationComplete:false,change:{kind:'unknown'}})==='applicable';
      for(const dimension of planned.dimensions){
        required.add(key(nodeKey,{kind:'actual-test',binding,dimension},planned.target));
        if(guaranteed)independentTargets.add(integrationTarget(nodeKey,dimension,planned.target));
      }
    }
    for(const final of finalTests){
      const nodeKey=botPlanNodeKey(final.validator);
      // An existing independent team test of the same key, validator and
      // output supplies the original observation without a second grant.
      if(!independentTargets.has(integrationTarget(nodeKey,final.validationKey,final.integrated)))
        required.add(key(nodeKey,{kind:'final-integration-test',key:final.validationKey},final.integrated));
    }
    // The implementation's independent verdict is checked against its Git
    // artifact. The reviewer node's own validation needs its own supported
    // evidence, or the plan can never release the reviewer's PASS.
    const missingReviewValidation=[...softwareReviewers].flatMap(nodeKey=>
      (nodes.get(nodeKey)?.validation??[]).filter(validation=>!validation.documentCheck&&
        !finalTests.some(final=>botPlanNodeKey(final.validator)===nodeKey&&final.validationKey===validation.key))
        .map(validation=>nodeKey+'/'+validation.key));
    if(missingReviewValidation.length)
      throw Error('当前计划的软件复核项缺可执行验证 '+missingReviewValidation.join('、')+'。专业判断保留在独立复核维度。另需任务验证时，指定当前报告的确定性核对或已绑定的正式集成验证。');

    const approvals=z.array(approvalSchema).max(256).parse(raw);
    const missing=new Set(required);
    const registered=new Set<string>();
    for(const approval of approvals){
      const member=configuration.bindings.find(item=>item.id===approval.memberId);
      const requiredKey=key(approval.nodeKey,approval.check,approval.target),registration=softwareVerificationApprovalEvidence(approval).id;
      if(approval.workId!==input.workId||approval.projectId!==input.projectId||approval.teamId!==input.teamId||
        approval.confirmationId!==input.confirmationId||approval.planId!==input.plan.id||approval.planDigest!==input.plan.digest||
        member?.state!=='active'||member.revisionId!==approval.memberRevisionId||
        nodes.get(approval.nodeKey)?.ownerInstanceId!==approval.memberId||outputAt(approval.target)?.template.kind!=='implementation'||
        (approval.check.kind==='author-self-test'&&approval.nodeKey!==botPlanNodeKey(approval.target.node))||
        !required.has(requiredKey)||registered.has(registration)){
        throw Error('当前计划的软件验证配方、具体成员或目标不符');
      }
      assertObserverSources(approval.recipe,work.requirement.attachments);
      registered.add(registration);
      missing.delete(requiredKey);
      if(approval.check.kind==='author-self-test')missingOutputs.get(approval.nodeKey)?.delete(approval.target.outputKey);
    }
    if(missing.size||[...missingOutputs.values()].some(outputs=>outputs.size))
      throw Error('当前计划缺原作者或独立 QA 的获准软件验证配方');
    return approvals;
  }

  /** Recipes also require two actual authorization proofs from the qualified main-process adapter. */
  preflight(context:BotPreflightContext,document:BotPlanDocument,proof:BotPreflightProof,raw:readonly unknown[]){
    const approvals=this.checkPlanContract(context,document,raw);
    if(approvals.some(approval=>!hasSoftwareProof(proof,approval)))
      throw Error('当前计划的软件验证配方、具体成员或双授权证据不符');
    for(const {recipe} of approvals)this.d.validateRuntime?.(recipe);
    const runtimes=new Map<string,(typeof approvals)[number]['recipe']>();
    for(const {recipe} of approvals){
      const id=softwareVerificationRuntimeId(recipe);
      if(!runtimes.has(id)||softwareVerificationRequiresPrivateCwd(recipe))runtimes.set(id,recipe);
    }
    const environment=[...runtimes.values()].map(recipe=>softwareVerificationEnvironmentReceipt(recipe,this.d.probeEnvironment(recipe)));
    return {approvals,environment};
  }

  private scope(runId:string,snapshotId:string,approval:Approval,accepting:boolean){
    this.d.validateRuntime?.(approval.recipe);
    const {run,plan,work,node}=this.d.plans.hostNode(runId,approval.nodeKey),frozen=this.d.actors.snapshot(runId,approval.workId);
    const boundary=z.object({snapshot_id:z.string(),confirmation_id:botConfirmationIdSchema,launch_id:z.string(),launch_receipt_id:z.string()}).parse(
      this.d.db.prepare('SELECT snapshot_id,confirmation_id,launch_id,launch_receipt_id FROM bot_work_runs WHERE id=?').get(runId));
    const launch=z.object({state:z.string(),receipt_id:z.string().nullable(),work_run_id:z.string().nullable(),candidate_json:z.string(),candidate_digest:botDigestSchema}).parse(
      this.d.db.prepare('SELECT state,receipt_id,work_run_id,candidate_json,candidate_digest FROM bot_launch_preparations WHERE id=? AND work_id=?').get(boundary.launch_id,approval.workId));
    const prepared=botExecutionCandidateSchema.parse(JSON.parse(launch.candidate_json));
    const member=frozen.team.allMemberBindings.find(m=>m.id===approval.memberId);
    if(run.work_id!==approval.workId||run.project_id!==approval.projectId||run.team_id!==approval.teamId||plan.id!==approval.planId||plan.digest!==approval.planDigest||
      work.confirmation?.id!==approval.confirmationId||boundary.confirmation_id!==approval.confirmationId||boundary.snapshot_id!==snapshotId||
      !same(frozen.plan,{id:approval.planId,digest:approval.planDigest})||!same(prepared.plan,frozen.plan)||!frozen.directory.actual||
      !same(frozen.directory.actual,frozen.directory.registered)||!same(prepared.directory,frozen.directory)||prepared.requirement.confirmationId!==approval.confirmationId||
      botCanonicalDigest(prepared)!==launch.candidate_digest||!hasSoftwareProof(frozen.proof,approval)||!hasSoftwareProof(prepared.proof,approval)||
      member?.state!=='active'||member.revisionId!==approval.memberRevisionId||node.row.instance_id!==approval.memberId)
      throw Error('原软件验证的封存范围、实际成员或宿主授权不符');
    if(accepting){
      if(run.state!=='awaiting-continue'||launch.state!=='prepared'||launch.receipt_id!==null||launch.work_run_id!==null)
        throw Error('软件验证配方须在原正式受理中登记');
    }else{
      const accepted=this.d.db.prepare("SELECT 1 FROM bot_work_events WHERE work_id=? AND work_run_id=? AND kind='launch-accepted' AND authority='host' AND causation_id=? AND json_extract(payload_json,'$.receiptId')=? AND json_extract(payload_json,'$.snapshotId')=?").get(approval.workId,runId,boundary.launch_id,boundary.launch_receipt_id,snapshotId);
      if(launch.state!=='accepted'||launch.receipt_id!==boundary.launch_receipt_id||launch.work_run_id!==runId||!accepted)
        throw Error('原软件验证缺正式受理收据');
    }
    assertObserverSources(approval.recipe,work.requirement.attachments);
    const check=approval.check;
    if(check.kind==='author-self-test'){
      const validation=node.contract.task.validation.find(v=>v.key===check.key);
      if(botPlanNodeKey(approval.target.node)!==approval.nodeKey||!validation||validation.defer||validation.documentCheck||
        !node.contract.task.outputs.some(o=>o.key===approval.target.outputKey&&o.template.kind==='implementation'))
        throw Error('原软件自验与该实施节点的冻结判据不符');
    }else if(check.kind==='final-integration-test'){
      if(!plan.document||!isDeferredFinalTest(plan.document,approval.nodeKey,check.key,approval.target))
        throw Error('原软件验证与冻结延期的最终集成目标或独立验证键不符');
    }else{
      const rule=frozen.team.ruleRevision.rules.rules.find(r=>r.id===check.binding.ruleId&&r.enabled),policy=rule?.checks.find(c=>c.key===check.binding.checkKey);
      if(policy?.kind!=='test'||policy.memberId!==approval.memberId||!node.contract.checks.some(c=>same(c.binding,check.binding)&&
        botPlanNodeKey(c.reviewer)===approval.nodeKey&&botPlanOutputKey(c.target)===botPlanOutputKey(approval.target)&&c.dimensions.includes(check.dimension)))
        throw Error('原独立软件验证的冻结规则、目标或维度不符');
    }
    const runtimeId=softwareVerificationRuntimeId(approval.recipe);
    const frozenReceipt=(proof:BotPreflightProof)=>{
      const inline=proof.checks.find(check=>check.key==='enforced-access')?.evidence.filter(record=>record.id===runtimeId)??[];
      const receipt=proof.softwareEnvironment?.find(record=>record.id===runtimeId);
      if(inline.length>1||receipt&&inline[0]&&!same(receipt,inline[0]))throw Error('原软件验证运行环境收据冲突');
      if(proof.softwareEnvironment&&!receipt)throw Error('原软件验证运行环境缺对应受理收据');
      return receipt??inline[0];
    };
    const environment=frozenReceipt(frozen.proof),before=frozenReceipt(prepared.proof);
    // Before the dedicated field, a full check could omit the inline receipt.
    // Its actual runtime was still part of the original launch facts digest.
    if(frozen.proof.executionFactsDigest!==prepared.proof.executionFactsDigest||
      before&&(!environment||!same(environment,before)))
      throw Error('原软件验证运行环境与受理前封存收据不符');
    return {node,repository:frozen.directory.actual,environment};
  }
  registerAccepted(runId:string,snapshotId:string,raw:unknown,environmentReceipt:unknown){
    if(!this.d.db.inTransaction)throw Error('软件验证配方须在原正式受理事务登记');
    const approval=approvalSchema.parse(raw),{id,digest}=softwareVerificationApprovalEvidence(approval);
    const {environment:frozen}=this.scope(runId,snapshotId,approval,true);
    const environment=botSoftwareRuntimeReceiptSchema.parse(environmentReceipt);
    if(environment.id!==softwareVerificationRuntimeId(approval.recipe)||frozen&&!same(environment,frozen))
      throw Error('原软件验证运行环境不属于当前受理配方');
    if(this.d.db.prepare('SELECT 1 FROM bot_work_events WHERE work_run_id=? AND kind=? AND causation_id=?').get(runId,kind,id))
      throw Error('该原软件验证配方已有登记');
    const run=this.d.plans.hostRun(runId).run;
    workEvent(this.d.db,approval.workId,run.id,kind,'host',id,{approval,digest,snapshotId,environment},this.now());
  }
  forAttempt(row:ExecutionAttemptRow){
    const rows=z.array(event).parse(this.d.db.prepare("SELECT id,payload_json FROM bot_work_events WHERE work_id=? AND work_run_id=? AND kind=? AND authority='host' AND json_extract(payload_json,'$.approval.nodeKey')=?")
      .all(row.work_id,row.work_run_id,kind,row.node_key));
    return rows.map(original=>{
      const {approval,digest,snapshotId,environment}=retained.parse(JSON.parse(original.payload_json));
      const {node,repository,environment:frozen}=this.scope(row.work_run_id,snapshotId,approval,false);
      if(row.reason==='missing-output-supplement'&&(approval.check.kind!=='author-self-test'||!this.d.retainedAuthor?.(row))||
        row.plan_revision_id!==approval.planId||row.member_id!==approval.memberId||
        row.member_revision_id!==approval.memberRevisionId||node.row.contract_digest!==row.contract_digest||softwareVerificationApprovalEvidence(approval).digest!==digest)
        throw Error('该实际尝试不属于原软件验证配方');
      if(environment&&(environment.id!==softwareVerificationRuntimeId(approval.recipe)||frozen&&!same(environment,frozen)))
        throw Error('软件验证运行环境不属于原受理收据');
      return {id:original.id,digest,approval,repository,environment:environment??frozen};
    });
  }
}
