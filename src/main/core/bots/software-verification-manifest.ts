import {z} from 'zod';
import {botDigestSchema} from '@shared/bot-config';
import {botContractKeySchema,type BotRequirementAttachment,type BotWorkOriginScope} from '@shared/bot-work';
import {botSoftwareApprovalCheckSchema} from '@shared/bot-execution';
import {botPlanDeferredFinalTests,botPlanNodeKey,botPlanNodeRefSchema,botPlanOutputKey,botPlanOutputRefSchema,type BotPlanDocument} from '@shared/bot-plan';
import {botCanonicalDigest} from './content-store';
import type {BotPreflightContext} from './launch-service';
import {projectSnapshotFilePathSchema} from './project-snapshot-inputs';
import {pythonContainerRecipeSchema,pythonObserverRecipeSchema} from './software-python-container';
import {trustedNodeRecipeSchema} from './software-test-runner';
import {softwareVerificationApprovalEvidence,type SoftwareVerificationApproval} from './software-verification-approvals';
import type {BotWorkService} from './work-service';

const source=z.object({entry:projectSnapshotFilePathSchema,files:z.array(z.object({path:projectSnapshotFilePathSchema,
  confirmedAttachment:z.object({name:z.string().min(1).max(120),digest:botDigestSchema,bytes:z.number().int().positive()}).strict(),
}).strict()).min(1).max(16)}).strict();
const observer=pythonContainerRecipeSchema.extend({runtime:z.literal('python-observer'),
  launcher:source,oracle:source,runs:pythonObserverRecipeSchema.shape.runs});
const bundledNode=trustedNodeRecipeSchema.omit({node:true,executableDigest:true,libraries:true}).extend({runtime:z.literal('bundled-node')});
const criterionIds=z.array(botContractKeySchema).max(128)
  .refine(ids=>new Set(ids).size===ids.length,'验证配方的验收编号不能重复');
const manifestSchema=z.object({schema:z.literal(1),recipes:z.array(z.object({
  node:botPlanNodeRefSchema,roleKey:botContractKeySchema,target:botPlanOutputRefSchema,
  check:botSoftwareApprovalCheckSchema,criterionIds,recipe:z.union([pythonContainerRecipeSchema,observer,bundledNode]),
  ordinaryBugSelfTest:z.literal(true).optional(),
}).strict()).min(1).max(256)}).strict();
const sameSet=(a:readonly string[],b:readonly string[])=>botCanonicalDigest([...a].sort())===botCanonicalDigest([...b].sort());
type Source=NonNullable<ReturnType<BotWorkService['readConfirmedVerificationManifest']>>;
type Manifest=z.infer<typeof manifestSchema>;

function parse(content:Source){
  try{
    const text=content.bytes.toString('utf8');
    if(!Buffer.from(text,'utf8').equals(content.bytes))throw Error('invalid UTF-8');
    return manifestSchema.parse(JSON.parse(text));
  }catch{throw Error('当前确认稿的验证配方 JSON 结构、相对路径或固定运行器不符');}
}

/** Only selectors help the planning role align its plan to the confirmation. */
export function verificationManifestPlanKeys(works:Pick<BotWorkService,'readConfirmedVerificationManifest'>,scope:BotWorkOriginScope){
  const current=works.readConfirmedVerificationManifest(scope);
  return current?parse(current).recipes.map(({recipe,ordinaryBugSelfTest,...selector})=>selector):null;
}

function bindSources(bundle:z.infer<typeof source>,attachments:readonly BotRequirementAttachment[]){
  return {entry:bundle.entry,files:bundle.files.map(({path,confirmedAttachment:a})=>{
    const candidates=attachments.filter(file=>file.name===a.name);
    const file=candidates[0];
    if(candidates.length!==1||file.access!=='verification-only'||file.content.digest!==a.digest||file.content.bytes!==a.bytes)
      throw Error('验证配方引用的独立材料缺失、重名或字节版本不符');
    return {path,content:file.content};
  })};
}

function bindRecipe(recipe:Manifest['recipes'][number]['recipe'],attachments:readonly BotRequirementAttachment[],nodeRuntime:()=>
    Pick<z.output<typeof trustedNodeRecipeSchema>,'node'|'executableDigest'|'libraries'>){
  if(recipe.runtime==='bundled-node'){
    const {runtime,...body}=recipe;return trustedNodeRecipeSchema.parse({...body,...nodeRuntime()});
  }
  if(recipe.runtime==='python-observer')return pythonObserverRecipeSchema.parse({...recipe,
    launcher:bindSources(recipe.launcher,attachments),oracle:bindSources(recipe.oracle,attachments)});
  return recipe;
}

export class SoftwareVerificationManifest{
  constructor(private readonly works:Pick<BotWorkService,'readConfirmedVerificationManifest'>,
    private readonly nodeRuntime:Parameters<typeof bindRecipe>[2]){}

  bind(context:BotPreflightContext,document:BotPlanDocument){
    const current=this.works.readConfirmedVerificationManifest(context.input);
    if(!current)return null;
    const {input,work,configuration}=context;
    if(current.confirmationId!==input.confirmationId||current.requirementDigest!==input.requirementDigest)
      throw Error('验证配方与当前 Work 的原确认稿不符');
    const nodes=new Map(document.entries.flatMap(entry=>entry.kind==='task'?[[entry.id,entry] as const]:
      entry.tickets.map(ticket=>[entry.id+'/'+ticket.id,ticket] as const)));
    const finals=botPlanDeferredFinalTests(document);
    const approvalIds=new Set<string>();
    const approvals=parse(current).recipes.map(({node:ref,roleKey,target,check,criterionIds,recipe,ordinaryBugSelfTest}):SoftwareVerificationApproval=>{
      const nodeKey=botPlanNodeKey(ref),node=nodes.get(nodeKey),targetKey=botPlanNodeKey(target.node);
      const output=nodes.get(targetKey)?.outputs.find(o=>o.key===target.outputKey);
      const member=configuration.bindings.find(m=>m.id===node?.ownerInstanceId&&m.state==='active');
      if(!node||!member||node.roleKey!==roleKey||output?.template.kind!=='implementation'||
        criterionIds.some(id=>!work.requirement.acceptanceCriteria.some(ac=>ac.id===id)))
        throw Error('验证配方与当前计划的角色、实现产物或验收编号不符');
      if(check.kind==='author-self-test'){
        const validation=node.validation.find(v=>v.key===check.key&&!v.defer&&!v.documentCheck);
        if(nodeKey!==targetKey||!validation||!sameSet(criterionIds,validation.criterionIds))
          throw Error('作者配方未覆盖本实施任务的原验证项');
      }else if(check.kind==='ordinary-bug-baseline'||check.kind==='design-experiment'){
        const validation=node.validation.find(v=>v.key===check.key&&!v.defer&&!v.documentCheck);
        if(!criterionIds.length||!validation||!sameSet(criterionIds,validation.criterionIds)||!sameSet(criterionIds,recipe.cases.map(c=>c.id)))
          throw Error(check.kind==='design-experiment'?'设计实验配方未覆盖冻结的验收编号':'普通 Bug 原版复现配方未覆盖冻结的实际复现验收编号');
      }else{
        if(!criterionIds.length)throw Error('独立验收配方缺原验收编号');
        const final=finals.find(v=>botPlanNodeKey(v.validator)===nodeKey&&botPlanOutputKey(v.integrated)===botPlanOutputKey(target)&&
          v.validationKey===(check.kind==='final-integration-test'?check.key:check.dimension));
        if(check.kind==='actual-test'){
          if(!document.checks.some(v=>botPlanNodeKey(v.reviewer)===nodeKey&&botPlanOutputKey(v.target)===botPlanOutputKey(target)&&
            botCanonicalDigest(v.binding)===botCanonicalDigest(check.binding)&&v.dimensions.includes(check.dimension))||
            criterionIds.some(id=>!node.acceptanceCriteriaIds.includes(id)))
            throw Error('独立配方未匹配当前计划的团队测试及原验收项');
        }else if(!final)throw Error('最终验收配方未绑定原冻结集成目标');
        if(final){
          const validation=node.validation.find(v=>v.key===final.validationKey&&!v.defer&&!v.documentCheck);
          if(!validation||!sameSet(criterionIds,validation.criterionIds)||recipe.runtime==='python-observer'&&recipe.runs!==2)
            throw Error('最终验收配方的完整判据或复验次数与原计划不符');
        }
        if(!sameSet(criterionIds,recipe.cases.map(c=>c.id)))throw Error('独立配方的实际用例与已确认验收编号不符');
      }
      const approval={workId:input.workId,projectId:input.projectId,teamId:input.teamId,confirmationId:input.confirmationId,
        planId:input.plan.id,planDigest:input.plan.digest,nodeKey,memberId:member.id,memberRevisionId:member.revisionId,
        target,check,recipe:bindRecipe(recipe,work.requirement.attachments,this.nodeRuntime),...(ordinaryBugSelfTest?{ordinaryBugSelfTest}:{})};
      const {id}=softwareVerificationApprovalEvidence(approval);
      if(approvalIds.has(id))throw Error('当前计划的同一软件验证配方重复');
      approvalIds.add(id);
      return approval;
    });
    return {approvals,source:{id:'software-manifest:'+current.content.id,digest:current.content.digest}};
  }
}
