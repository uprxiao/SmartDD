import { z } from 'zod';
import { botContentIdSchema,botDigestSchema,botInstanceIdSchema,botReferenceIdSchema,botTeamIdSchema } from './bot-config';
import { botContractKeySchema,botPlanRevisionIdSchema,botRequirementRevisionIdSchema,botWorkIdSchema,botWorkRunIdSchema } from './bot-work';

const key=botContractKeySchema,detail=z.string().trim().min(1).max(16000),short=z.string().trim().min(1).max(2000);
const distinct=<T>(values:readonly T[])=>new Set(values).size===values.length;
const keys=z.array(key).max(256).refine(distinct,'编号重复');
export const botPlanNodeRefSchema=z.object({itemId:key,ticketId:key.optional()}).strict();
export type BotPlanNodeRef=z.infer<typeof botPlanNodeRefSchema>;
export const botPlanNodeKey=(ref:BotPlanNodeRef)=>ref.ticketId===undefined?ref.itemId:ref.itemId+'/'+ref.ticketId;
const refs=z.array(botPlanNodeRefSchema).max(256).refine(values=>distinct(values.map(botPlanNodeKey)),'依赖引用重复');
export const botPlanOutputRefSchema=z.object({node:botPlanNodeRefSchema,outputKey:key}).strict();
export type BotPlanOutputRef=z.infer<typeof botPlanOutputRefSchema>;
export const botPlanOutputKey=(ref:BotPlanOutputRef)=>botPlanNodeKey(ref.node)+':'+ref.outputKey;
export const botMarkdownTemplateKinds=[
  'requirements','prototype','research','experiment','design','spec','plan','ticket','implementation','review','test-cases','test-report','defect','integration','delivery','generic',
] as const;
export const botMarkdownTemplateKindSchema=z.enum(botMarkdownTemplateKinds);
export const botOutputContractSchema=z.object({
  key,artifactType:short,template:z.object({kind:botMarkdownTemplateKindSchema,version:z.literal(1)}).strict(),
  purpose:z.enum(['deliverable','support','review-evidence','test-evidence']),
}).strict();
export const botInputContractSchema=z.discriminatedUnion('kind',[
  z.object({kind:z.literal('requirement'),revisionId:botRequirementRevisionIdSchema,digest:botDigestSchema}).strict(),
  z.object({kind:z.literal('attachment'),revisionId:botRequirementRevisionIdSchema,contentId:botContentIdSchema,digest:botDigestSchema}).strict(),
  z.object({kind:z.literal('output'),source:botPlanOutputRefSchema,artifactType:short,versionPolicy:z.literal('current')}).strict(),
]);
export const botProjectRelativePathSchema=z.string().min(1).max(4096).refine(value=>{
  if(value==='.')return true;
  return !value.startsWith('/')&&!value.includes('\\')&&!value.includes('\0')&&!/^[a-zA-Z]:/.test(value)&&
    value.split('/').every(part=>part.length>0&&part!=='.'&&part!=='..'&&!/[\u0000-\u001f\u007f]/.test(part));
},'路径必须为已登记资源内的规范相对路径');
const safeRelativePath=botProjectRelativePathSchema;
const pathGrantRequest=z.object({path:safeRelativePath,operation:z.enum(['read','write'])}).strict();
export const botDeferredMissingSchema=z.object({path:safeRelativePath.refine(p=>p!=='.','延期必须指向精确缺失文件'),producer:botPlanOutputRefSchema}).strict();
const deferredValidation=z.object({
  authoredOutputKey:key,
  missing:z.array(botDeferredMissingSchema).min(1).max(64).refine(v=>distinct(v.map(m=>m.path)),'延期缺失文件重复'),
  final:z.object({integrated:botPlanOutputRefSchema,validator:botPlanNodeRefSchema,validationKey:key}).strict(),
}).strict();
// A bounded deterministic document verification contract. It evaluates
// the exact approved current section against a literal, not the model's
// conclusion or a general semantic/business correctness oracle.
export const botDocumentCheckSchema=z.object({
  kind:z.literal('section-text'),outputKey:key,section:key,match:z.enum(['equals','contains']),
  text:z.string().min(1).max(16000).refine(v=>!!v.trim()&&!v.includes('\0'),'文档核对须有明确文本'),
}).strict();
const taskFields={
  id:key,ownerInstanceId:botInstanceIdSchema,roleKey:short,goal:detail,
  selection:z.discriminatedUnion('kind',[z.object({kind:z.literal('default')}).strict(),z.object({kind:z.literal('explicit'),reason:short}).strict()]).optional(),
  dependsOn:refs,
  acceptanceCriteriaIds:keys,
  inputs:z.array(botInputContractSchema).min(1).max(256),
  outputs:z.array(botOutputContractSchema).min(1).max(64).refine(values=>distinct(values.map(v=>v.key)),'产出键重复'),
  // Requests and references to a real host policy are NOT grants. Actual
  // absolute path identity, authorization and enforcement are host facts.
  access:z.object({mode:z.enum(['enforced-read-only','read-intent','write']),policyRef:botReferenceIdSchema,
    workspace:z.enum(['shared-directory','isolated-worktree','private-work-documents']),
    paths:z.array(pathGrantRequest).max(128).refine(paths=>distinct(paths.map(p=>p.path+'|'+p.operation)),'访问请求重复')}).strict(),
  methods:z.array(z.object({capabilityId:botReferenceIdSchema,packageDigest:botDigestSchema,reason:short}).strict()).max(64)
    .refine(methods=>distinct(methods.map(m=>m.capabilityId)),'方法重复'),
  // Explicit integration is a distinct task contract. It may start from
  // not-yet-merged reviewed commits, but can never submit a candidate that
  // does not physically contain every exact current source.
  integration:z.object({outputKey:key,sources:z.array(botPlanOutputRefSchema).min(1).max(64).refine(v=>distinct(v.map(botPlanOutputKey)),'集成源重复')}).strict().optional(),
  validation:z.array(z.object({key,criterionIds:keys,expected:detail,defer:deferredValidation.optional(),documentCheck:botDocumentCheckSchema.optional()}).strict()).min(1).max(128).refine(values=>distinct(values.map(v=>v.key)),'验证键重复'),
  failurePolicy:z.object({automaticTransientRetry:z.union([z.literal(0),z.literal(1)]),onBusinessFailure:z.enum(['rework','block'])}).strict(),
};
export const botPlanTaskSchema=z.object({kind:z.literal('task'),stageId:key,...taskFields}).strict();
export const botPlanTicketSchema=z.object(taskFields).strict();
export const botPlanGroupSchema=z.object({
  kind:z.literal('group'),id:key,stageId:key,goal:detail,dependsOn:refs,
  entryTicketIds:z.array(key).min(1).max(128).refine(distinct),exitTicketIds:z.array(key).min(1).max(128).refine(distinct),
  tickets:z.array(botPlanTicketSchema).min(1).max(128),
}).strict();
export const botPlanQualityCheckSchema=z.object({
  binding:z.discriminatedUnion('kind',[
    z.object({kind:z.literal('team-rule'),ruleId:z.string().uuid(),checkKey:z.string().min(1).max(128)}).strict(),
    z.object({kind:z.literal('member-review'),authorInstanceId:botInstanceIdSchema}).strict(),
    z.object({kind:z.literal('ordinary-bug-review'),reviewerInstanceId:botInstanceIdSchema}).strict(),
  ]),
  target:botPlanOutputRefSchema,reviewer:botPlanNodeRefSchema,
  dimensions:z.array(short).min(1).max(16).refine(distinct),
  // An independent deterministic document observation may have its own
  // frozen criterion. It is not the author's self-check or a software test.
  documentChecks:z.array(z.object({dimension:short,check:botDocumentCheckSchema}).strict()).min(1).max(16)
    .refine(values=>distinct(values.map(v=>v.dimension)),'独立文档核对维度重复').optional(),
}).strict();
export const botPlanDocumentSchema=z.object({
  requirement:z.object({revisionId:botRequirementRevisionIdSchema,digest:botDigestSchema}).strict(),
  stages:z.array(z.object({id:key,title:short}).strict()).min(1).max(64),
  entries:z.array(z.discriminatedUnion('kind',[botPlanTaskSchema,botPlanGroupSchema])).min(1).max(128),
  checks:z.array(botPlanQualityCheckSchema).max(256),
  delivery:z.array(botPlanOutputRefSchema).min(1).max(128).refine(values=>distinct(values.map(botPlanOutputKey)),'最终产物重复'),
  // Plan is a candidate, not a declaration of authority/no-change/fee limit.
  purpose:detail,revisionReason:short.nullable(),baseRevisionId:botPlanRevisionIdSchema.nullable(),
}).strict();
export const botPlanSubmissionSchema=z.object({
  workId:botWorkIdSchema,clientRequestId:botReferenceIdSchema,document:z.unknown(),
}).strict();
export const botPlanActorSchema=z.object({
  taskId:botReferenceIdSchema,runId:botReferenceIdSchema,turnId:botReferenceIdSchema,
}).strict();
export {botPlanDiagnosticSchema,type BotPlanDiagnostic} from './bot-work';
export const botPlanStateSchema=z.enum(['rejected','validated','sealed','superseded']);
export const botPlanItemStateSchema=z.enum(['pending','claimed','in-flight','unknown','waiting-gate','complete','blocked','failed','cancelled']);
export const botPlanScopeSchema=z.object({projectId:botReferenceIdSchema,teamId:botTeamIdSchema,workId:botWorkIdSchema}).strict();
export const botPlanRunScopeSchema=botPlanScopeSchema.extend({workRunId:botWorkRunIdSchema}).strict();
export type BotPlanDocument=z.infer<typeof botPlanDocumentSchema>;
export function botPlanDeferredFinalTests(document:BotPlanDocument){
  return document.entries.flatMap(entry=>entry.kind==='task'?[entry]:entry.tickets)
    .flatMap(task=>task.validation.flatMap(validation=>validation.defer?[validation.defer.final]:[]));
}
export type BotPlanTask=z.infer<typeof botPlanTaskSchema>;
export type BotPlanTicket=z.infer<typeof botPlanTicketSchema>;
export type BotPlanQualityCheck=z.infer<typeof botPlanQualityCheckSchema>;
export type BotPlanActor=z.infer<typeof botPlanActorSchema>;
