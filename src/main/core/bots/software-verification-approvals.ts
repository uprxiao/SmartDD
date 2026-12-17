import {z} from 'zod';
import type Database from 'better-sqlite3';
import {botDigestSchema,botInstanceIdSchema,botInstanceRevisionIdSchema,botReferenceIdSchema,botTeamIdSchema,type BotTeamRules} from '@shared/bot-config';
import {botConfirmationIdSchema,botPlanRevisionIdSchema,botSoftwareRuntimeReceiptSchema,botWorkIdSchema,type BotPreflightProof,type BotRequirementAttachment} from '@shared/bot-work';
import {botSoftwareApprovalCheckSchema} from '@shared/bot-execution';
import {botPlanDeferredFinalTests,botPlanNodeKey,botPlanOutputKey,botPlanOutputRefSchema,type BotPlanDocument,type BotPlanOutputRef,type BotPlanQualityCheck} from '@shared/bot-plan';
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
  memberRevisionId:botInstanceRevisionIdSchema,target:botPlanOutputRefSchema,check:botSoftwareApprovalCheckSchema,recipe:z.union([softwareVerificationRecipeSchema,coveredRecipe]),
  ordinaryBugSelfTest:z.literal(true).optional(),
}).strict().refine(approval=>approval.check.kind==='actual-test'||'cases' in approval.recipe,
  {path:['recipe'],message:'只有独立 QA 可在实际覆盖后绑定用例'})
  .refine(approval=>!approval.ordinaryBugSelfTest||approval.check.kind==='author-self-test',
    {path:['ordinaryBugSelfTest'],message:'普通 Bug 自测事实只能由原实施作者的实际验证配方提供'})
  .refine(({recipe,check})=>!('runtime' in recipe)||(
    recipe.runtime==='python-container'?check.kind==='author-self-test':
    check.kind==='actual-test'||check.kind==='ordinary-bug-baseline'||check.kind==='final-integration-test'&&recipe.runs===2
  ),{path:['recipe'],message:'独立 QA 须有独立观察入口及获准复验次数，作者自测须使用作者配方'});
type Approval=z.infer<typeof approvalSchema>;
export type SoftwareVerificationApproval=Approval;
type SoftwareCheck=Approval['check'];
const retained=z.object({approval:approvalSchema,digest:botDigestSchema,snapshotId:botReferenceIdSchema,environment:botSoftwareRuntimeReceiptSchema.optional()}).strict();
const event=z.object({id:z.string().uuid(),payload_json:z.string()});
const same=(a:unknown,b:unknown)=>botCanonicalDigest(a)===botCanonicalDigest(b);
const planTasks=(document:BotPlanDocument)=>new Map(document.entries.flatMap(entry=>entry.kind==='task'?[[entry.id,entry] as const]:
  entry.tickets.map(ticket=>[entry.id+'/'+ticket.id,ticket] as const)));
const isDeferredFinalTest=(document:BotPlanDocument,nodeKey:string,key:string,target:Approval['target'])=>
  botPlanDeferredFinalTests(document).some(final=>botPlanNodeKey(final.validator)===nodeKey&&final.validationKey===key&&
    botPlanOutputKey(final.integrated)===botPlanOutputKey(target));

export function softwareVerificationApprovalEvidence(raw:unknown){
  const a=approvalSchema.parse(raw);
  const id='software-verification:'+botCanonicalDigest({workId:a.workId,planId:a.planId,nodeKey:a.nodeKey,target:a.target,check:a.check});
  return {id,digest:botCanonicalDigest(a)};
}

type SoftwareApprovalIdentity=Pick<ExecutionAttemptRow,
  'work_id'|'work_run_id'|'node_key'|'plan_revision_id'|'member_id'|'member_revision_id'>;

export function softwareBaselineChecks(db:Database.Database,row:SoftwareApprovalIdentity){
  const approvals=z.array(event).parse(db.prepare(`SELECT id,payload_json FROM bot_work_events WHERE work_id=? AND work_run_id=?
    AND kind=? AND authority='host' AND json_extract(payload_json,'$.approval.nodeKey')=?
    AND json_extract(payload_json,'$.approval.check.kind') IN ('ordinary-bug-baseline','design-experiment')`).all(row.work_id,row.work_run_id,kind,row.node_key));
  return approvals.map(({payload_json})=>{
    const {approval,digest}=retained.parse(JSON.parse(payload_json));
    if((approval.check.kind!=='ordinary-bug-baseline'&&approval.check.kind!=='design-experiment')||approval.planId!==row.plan_revision_id||approval.memberId!==row.member_id||
      approval.memberRevisionId!==row.member_revision_id||softwareVerificationApprovalEvidence(approval).digest!==digest)
      throw Error('冻结原版验证约定与当前成员合同不符');
    return {baselineTarget:approval.target,check:approval.check};
  });
}

export function ordinaryBugSelfTestApproved(db:Database.Database,row:SoftwareApprovalIdentity,outputKey:string){
  const rows=z.array(event).parse(db.prepare(`SELECT id,payload_json FROM bot_work_events WHERE work_id=? AND work_run_id=?
    AND kind=? AND authority='host' AND json_extract(payload_json,'$.approval.nodeKey')=?
    AND json_extract(payload_json,'$.approval.ordinaryBugSelfTest')=1`).all(row.work_id,row.work_run_id,kind,row.node_key));
  return rows.some(({payload_json})=>{
    const {approval,digest}=retained.parse(JSON.parse(payload_json));
    return approval.check.kind==='author-self-test'&&approval.ordinaryBugSelfTest&&approval.target.outputKey===outputKey&&
      botPlanNodeKey(approval.target.node)===row.node_key&&approval.planId===row.plan_revision_id&&approval.memberId===row.member_id&&
      approval.memberRevisionId===row.member_revision_id&&softwareVerificationApprovalEvidence(approval).digest===digest;
  });
}

export function ordinaryBugCoverageNodes(document:BotPlanDocument,rules:BotTeamRules['rules'],target:BotPlanOutputRef,casesTarget?:BotPlanOutputRef){
  const nodes=planTasks(document),author=nodes.get(botPlanNodeKey(target.node));
  if(!author)return [];
  const policy=(check:BotPlanQualityCheck)=>{
    const binding=check.binding;
    return binding.kind==='team-rule'?rules.find(rule=>rule.enabled&&rule.id===binding.ruleId)?.checks.find(item=>item.key===binding.checkKey):undefined;
  };
  const qa=document.checks.filter(check=>botPlanOutputKey(check.target)===botPlanOutputKey(target)&&policy(check)?.kind==='test');
  return [...new Set(document.checks.flatMap(coverage=>{
    if(casesTarget&&botPlanOutputKey(coverage.target)!==botPlanOutputKey(casesTarget))return [];
    const rule=policy(coverage),key=botPlanNodeKey(coverage.reviewer),member=nodes.get(key),cases=nodes.get(botPlanNodeKey(coverage.target.node));
    if(rule?.kind!=='coverage'||!member||!cases||rule.memberId!==member.ownerInstanceId||
      member.ownerInstanceId===author.ownerInstanceId||member.ownerInstanceId===cases.ownerInstanceId||cases.ownerInstanceId===author.ownerInstanceId||
      !cases.outputs.some(output=>output.key===coverage.target.outputKey&&output.template.kind==='test-cases'))return [];
    const expectedQa=qa.some(check=>{
      const tester=nodes.get(botPlanNodeKey(check.reviewer));
      return tester?.ownerInstanceId===cases.ownerInstanceId&&policy(check)?.memberId===tester.ownerInstanceId&&
        tester.inputs.some(input=>input.kind==='output'&&botPlanOutputKey(input.source)===botPlanOutputKey(coverage.target));
    });
    if(!expectedQa)return [];
    // An already approved coverage result stays reusable. The same frozen
    // business owner can read the new implementation in a separate task.
    return [...nodes].flatMap(([nodeKey,task])=>{
      const inputs=task.inputs.flatMap(input=>input.kind==='output'?[botPlanOutputKey(input.source)]:[]);
      return task.ownerInstanceId===member.ownerInstanceId&&task.access.mode==='enforced-read-only'&&task.access.workspace==='private-work-documents'&&
        inputs.includes(botPlanOutputKey(target))&&inputs.includes(botPlanOutputKey(coverage.target))?[nodeKey]:[];
    });
  }))];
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

function baselineDetector(recipe:Approval['recipe']){
  if(!('cases' in recipe))return null;
  const {cases,...runner}=recipe;
  return {...runner,cases:cases.map(({id,stdin,args})=>({id,stdin,args}))};
}
function matchesRepairDetector(baseline:Approval,repair:Approval){
  return repair.check.kind==='actual-test'&&repair.memberId===baseline.memberId&&repair.nodeKey!==baseline.nodeKey&&
    botPlanOutputKey(repair.target)===botPlanOutputKey(baseline.target)&&
    same(baselineDetector(baseline.recipe),baselineDetector(repair.recipe))&&!same(baseline.recipe,repair.recipe);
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
    const nodes=planTasks(document);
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
    const registered=new Set<string>(),baselineValidations=new Set<string>();
    for(const approval of approvals){
      const member=configuration.bindings.find(item=>item.id===approval.memberId);
      const node=nodes.get(approval.nodeKey);
      const requiredKey=key(approval.nodeKey,approval.check,approval.target),registration=softwareVerificationApprovalEvidence(approval).id;
      if(approval.workId!==input.workId||approval.projectId!==input.projectId||approval.teamId!==input.teamId||
        approval.confirmationId!==input.confirmationId||approval.planId!==input.plan.id||approval.planDigest!==input.plan.digest||
        member?.state!=='active'||member.revisionId!==approval.memberRevisionId||
        node?.ownerInstanceId!==approval.memberId||outputAt(approval.target)?.template.kind!=='implementation'||
        (approval.check.kind==='author-self-test'&&approval.nodeKey!==botPlanNodeKey(approval.target.node))||
        (approval.check.kind!=='ordinary-bug-baseline'&&approval.check.kind!=='design-experiment'&&!required.has(requiredKey))||registered.has(registration)){
        throw Error('当前计划的软件验证配方、具体成员或目标不符');
      }
      if(approval.check.kind==='ordinary-bug-baseline'||approval.check.kind==='design-experiment'){
        const validationId=botCanonicalDigest([approval.nodeKey,approval.check.key]);
        if(baselineValidations.has(validationId))throw Error('同一原版验证键不可绑定多个目标');
        baselineValidations.add(validationId);
      }
      if(approval.check.kind==='design-experiment'){
        const checkKey=approval.check.key,writer=nodes.get(botPlanNodeKey(approval.target.node));
        const validation=node.validation.find(v=>v.key===checkKey&&!v.defer&&!v.documentCheck);
        const gate=document.checks.find(c=>c.binding.kind==='member-review'&&c.binding.authorInstanceId===approval.memberId&&
          botPlanNodeKey(c.target.node)===approval.nodeKey&&outputAt(c.target)?.template.kind==='design'&&
          writer?.inputs.some(i=>i.kind==='output'&&botPlanOutputKey(i.source)===botPlanOutputKey(c.target)));
        const reviewer=gate&&nodes.get(botPlanNodeKey(gate.reviewer));
        if(!writer||writer.ownerInstanceId===approval.memberId||!gate||!reviewer||
          approvals.some(other=>other.nodeKey===approval.nodeKey&&other.check.kind==='ordinary-bug-baseline')||
          reviewer.ownerInstanceId===approval.memberId||reviewer.ownerInstanceId===writer.ownerInstanceId||
          !writer.dependsOn.some(dep=>botPlanNodeKey(dep)===botPlanNodeKey(gate.reviewer))||
          node.access.mode!=='enforced-read-only'||node.access.workspace!=='private-work-documents'||node.access.paths.length||
          !validation?.criterionIds.length||'runtime' in approval.recipe||!('cases' in approval.recipe)||
          !same([...validation.criterionIds].sort(),approval.recipe.cases.map(c=>c.id).sort()))
          throw Error('设计实验须绑定只读原版、完整验收项及独立设计复核，研发须消费该方案并等待复核');
      }
      if(approval.check.kind==='ordinary-bug-baseline'){
        const checkKey=approval.check.key,author=nodes.get(botPlanNodeKey(approval.target.node));
        const ids=node.validation.find(check=>check.key===checkKey&&!check.defer&&!check.documentCheck)?.criterionIds;
        const takesDefect=author?.inputs.some(input=>input.kind==='output'&&botPlanNodeKey(input.source.node)===approval.nodeKey&&
          node.outputs.some(output=>output.key===input.source.outputKey&&output.template.kind==='defect'));
        const itsFixedCheck=approvals.some(fixed=>matchesRepairDetector(approval,fixed));
        if(!author||author.ownerInstanceId===approval.memberId||!takesDefect||node.access.mode!=='enforced-read-only'||
          node.access.workspace!=='private-work-documents'||!ids?.length||!('cases' in approval.recipe)||
          !same([...ids].sort(),approval.recipe.cases.map(test=>test.id).sort())||!itsFixedCheck)
          throw Error('普通 Bug 原版复现须由同一独立 QA 在研发前按已确认配方复现，并绑定使用同一检测器的修复版测试');
      }
      if(approval.ordinaryBugSelfTest&&approval.check.kind==='author-self-test'){
        const key=approval.check.key;
        const validation=node.validation.find(item=>item.key===key);
        const ids=validation?.criterionIds??[];
        if(node.integration||node.validation.some(item=>item.defer)||!ids.length||!('cases' in approval.recipe)||
          !same([...ids].sort(),[...node.acceptanceCriteriaIds].sort())||
          !same([...ids].sort(),approval.recipe.cases.map(test=>test.id).sort()))
          throw Error('普通 Bug 作者自测须覆盖本实施任务已确认的全部验收编号，且不可延期或用于集成成果');
        if(approvals.some(original=>original.check.kind==='ordinary-bug-baseline'&&botPlanOutputKey(original.target)===botPlanOutputKey(approval.target))&&
          !ordinaryBugCoverageNodes(document,configuration.team.ruleRevision.rules.rules,approval.target).length)
          throw Error('普通 Bug 的独立业务覆盖任务须领取当前实现和原 QA 用例，以核验实际变更影响');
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

  private scope(runId:string,snapshotId:string,approval:Approval,accepting:boolean,attempt?:ExecutionAttemptRow){
    this.d.validateRuntime?.(approval.recipe);
    const current=this.d.plans.hostNode(runId,approval.nodeKey),{run,work}=current;
    // The approval stays attached to its original launch. A later operation
    // can use it only when the host proves the confirmed change was type-only.
    const equivalent=attempt&&attempt.plan_revision_id===current.plan.id&&current.plan.id!==approval.planId&&
      !approval.ordinaryBugSelfTest&&['author-self-test','actual-test'].includes(approval.check.kind)&&
      this.d.plans.priorEquivalentVerificationPlan(current,{id:approval.planId,digest:approval.planDigest,confirmationId:approval.confirmationId});
    const {plan,node}=equivalent||current,frozen=this.d.actors.snapshot(runId,approval.workId);
    const boundary=z.object({snapshot_id:z.string(),confirmation_id:botConfirmationIdSchema,launch_id:z.string(),launch_receipt_id:z.string()}).parse(
      this.d.db.prepare('SELECT snapshot_id,confirmation_id,launch_id,launch_receipt_id FROM bot_work_runs WHERE id=?').get(runId));
    const launch=z.object({state:z.string(),receipt_id:z.string().nullable(),work_run_id:z.string().nullable(),candidate_json:z.string(),candidate_digest:botDigestSchema}).parse(
      this.d.db.prepare('SELECT state,receipt_id,work_run_id,candidate_json,candidate_digest FROM bot_launch_preparations WHERE id=? AND work_id=?').get(boundary.launch_id,approval.workId));
    const prepared=botExecutionCandidateSchema.parse(JSON.parse(launch.candidate_json));
    const member=frozen.team.allMemberBindings.find(m=>m.id===approval.memberId);
    if(run.work_id!==approval.workId||run.project_id!==approval.projectId||run.team_id!==approval.teamId||plan.id!==approval.planId||plan.digest!==approval.planDigest||
      (!equivalent&&work.confirmation?.id!==approval.confirmationId)||boundary.confirmation_id!==approval.confirmationId||boundary.snapshot_id!==snapshotId||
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
    }else if(check.kind==='ordinary-bug-baseline'||check.kind==='design-experiment'){
      const validation=node.contract.task.validation.find(v=>v.key===check.key);
      if(!validation||validation.defer||validation.documentCheck||node.contract.task.access.mode!=='enforced-read-only'||
        node.contract.task.access.workspace!=='private-work-documents')throw Error('原版验证缺冻结的验证键与只读资格');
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
    return {node:current.node,planId:current.plan.id,repository:frozen.directory.actual,environment};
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
      const {node,planId,...grant}=this.retainedGrant(row.work_run_id,original,row),{approval}=grant;
      if(row.reason==='missing-output-supplement'&&(approval.check.kind!=='author-self-test'||!this.d.retainedAuthor?.(row))||
        row.plan_revision_id!==planId||row.member_id!==approval.memberId||
        row.member_revision_id!==approval.memberRevisionId||node.row.contract_digest!==row.contract_digest)
        throw Error('该实际尝试不属于原软件验证配方');
      return grant;
    });
  }
  repairForBaseline(row:ExecutionAttemptRow,baseline:Approval){
    const rows=z.array(event).parse(this.d.db.prepare(`SELECT id,payload_json FROM bot_work_events WHERE work_id=? AND work_run_id=?
      AND kind=? AND authority='host' AND json_extract(payload_json,'$.approval.memberId')=?
      AND json_extract(payload_json,'$.approval.check.kind')='actual-test'`).all(row.work_id,row.work_run_id,kind,row.member_id));
    const matches=rows.filter(({payload_json})=>matchesRepairDetector(baseline,retained.parse(JSON.parse(payload_json)).approval));
    return matches.length===1?this.retainedGrant(row.work_run_id,matches[0]):undefined;
  }
  private retainedGrant(runId:string,original:z.infer<typeof event>,attempt?:ExecutionAttemptRow){
    const {approval,digest,snapshotId,environment}=retained.parse(JSON.parse(original.payload_json));
    const {node,planId,repository,environment:frozen}=this.scope(runId,snapshotId,approval,false,attempt);
    if(softwareVerificationApprovalEvidence(approval).digest!==digest||
      environment&&(environment.id!==softwareVerificationRuntimeId(approval.recipe)||frozen&&!same(environment,frozen)))
      throw Error('软件验证配方或运行环境不属于原受理收据');
    return {id:original.id,digest,approval,node,planId,repository,environment:environment??frozen};
  }
}
