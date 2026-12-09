import { z } from 'zod';
import { botContentIdSchema,botContentRefSchema,botDigestSchema,botInstanceIdSchema,botReferenceIdSchema } from './bot-config';
import { botContractKeySchema,botRequirementRevisionIdSchema,botWorkRunIdSchema } from './bot-work';
import { botPlanNodeRefSchema,botPlanOutputRefSchema,botMarkdownTemplateKindSchema,botDeferredMissingSchema,botPlanRunScopeSchema } from './bot-plan';

export const botAttemptIdSchema=z.string().uuid().brand<'BotAttemptId'>();
export const botHandoffIdSchema=z.string().uuid().brand<'BotHandoffId'>();
export const botArtifactIdSchema=z.string().uuid().brand<'BotArtifactId'>();
export const botArtifactVersionIdSchema=z.string().uuid().brand<'BotArtifactVersionId'>();
export const botEvidenceIdSchema=z.string().uuid().brand<'BotEvidenceId'>();
export const botReviewReceiptIdSchema=z.string().uuid().brand<'BotReviewReceiptId'>();
export const botResultReceiptIdSchema=z.string().uuid().brand<'BotResultReceiptId'>();
export const botAttemptStateSchema=z.enum(['prepared','waiting-resource','dispatching','dispatched','active','unknown','completed','failed','blocked','cancelled']);
export const botAttemptReasonSchema=z.enum(['initial','transient-retry','business-rework','verified-resume','verification-retry','missing-output-supplement']);
export const missingOutputSupplementInstruction='仅核对同一原任务已安全终态的完整原结果和当前获准材料，补登记冻结合同缺失的结构化成果及其真实核对；不得重做原任务、改变输入或权限、另建子任务、创建新提交或把原尾文当作证据。' as const;
export const botArtifactRefSchema=z.object({artifactId:botArtifactIdSchema,versionId:botArtifactVersionIdSchema,ordinal:z.number().int().positive(),digest:botDigestSchema}).strict();
export const botArtifactLookupSchema=z.object({scope:botPlanRunScopeSchema,ref:botArtifactRefSchema}).strict();
export const botArtifactTemplateSchema=z.object({kind:botMarkdownTemplateKindSchema,version:z.literal(1),schemaDigest:botDigestSchema}).strict();
export const botInputVersionSchema=z.discriminatedUnion('kind',[
  z.object({kind:z.literal('requirement'),revisionId:botRequirementRevisionIdSchema,digest:botDigestSchema,content:botContentRefSchema}).strict(),
  z.object({kind:z.literal('attachment'),revisionId:botRequirementRevisionIdSchema,content:botContentRefSchema,name:z.string().min(1).max(120),mime:z.string().min(1).max(120)}).strict(),
  z.object({kind:z.literal('artifact'),source:botPlanOutputRefSchema,artifact:botArtifactRefSchema,content:botContentRefSchema,artifactType:z.string().min(1).max(2000),template:botArtifactTemplateSchema}).strict(),
]);
export const botReserveAttemptSchema=z.object({
  workRunId:botWorkRunIdSchema,node:botPlanNodeRefSchema,contractDigest:botDigestSchema,
  instruction:z.string().trim().min(1).max(16000),
}).strict();
export const botHandoffProposalOutputSchema=z.object({
  outputKey:botContractKeySchema,artifact:botArtifactRefSchema,
  focusSections:z.array(botContractKeySchema).max(32).refine(keys=>new Set(keys).size===keys.length,'交接段落重复'),
}).strict();
/** A member's data-only handoff intent. No task, access, instructions, or
 * execution/approval claims can be supplied by the proposing member. */
export const botProposeHandoffSchema=z.object({
  attemptId:botAttemptIdSchema,clientRequestId:botReferenceIdSchema,target:botPlanNodeRefSchema,
  outputs:z.array(botHandoffProposalOutputSchema).min(1).max(64).refine(outputs=>new Set(outputs.map(o=>o.outputKey)).size===outputs.length,'交接产物重复'),
}).strict();
export const botSubmitArtifactSchema=z.object({
  attemptId:botAttemptIdSchema,clientRequestId:botReferenceIdSchema,outputKey:botContractKeySchema,
  sections:z.record(botContractKeySchema,z.string().min(1).max(128*1024)),
  gitCandidate:z.object({workspaceId:botReferenceIdSchema,commitSha:z.string().regex(/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/)}).strict().nullable(),
}).strict();
export const botEvidenceStatusSchema=z.enum(['pass','fail','blocked','unknown']);
export const botEvidenceKindSchema=z.enum([
  'validation','validation-deferred','review-observation','author-self-test','actual-test','change-fact','input-read','git-state','runtime-terminal','other',
]);
export const botEvidenceObservationSchema=z.object({
  kind:botEvidenceKindSchema,key:botReferenceIdSchema,target:botArtifactRefSchema.nullable(),status:botEvidenceStatusSchema,
  changeFact:z.enum(['new','update','read-only','ordinary-bug-reproduction','ordinary-bug-restoration','ordinary-bug-bounded-diff','ordinary-bug-author-self-test']).nullable(),
  deferredMissing:z.array(botDeferredMissingSchema).min(1).max(64).optional(),
  detail:z.string().min(1).max(8000),
}).strict().refine(p=>p.changeFact===null||p.kind==='change-fact','变更事实必须由专用核验回执提供').refine(p=>p.kind==='validation-deferred'?p.status==='blocked'&&p.target!==null&&!!p.deferredMissing:p.deferredMissing===undefined,'延期必须由准确缺失依赖的阻塞证据提供');
export const botEvidenceProofSchema=z.object({
  originalOperationId:botReferenceIdSchema,originalDigest:botDigestSchema,observedAt:z.number().int().nonnegative(),
  fullOutput:z.object({ref:botReferenceIdSchema,digest:botDigestSchema,complete:z.boolean()}).strict().nullable(),
  // One original actual operation may contain separately verified observations
  // for multiple logical checks. Store/count the original operation only once.
  observations:z.array(botEvidenceObservationSchema).min(1).max(256),
}).strict();
export const botRegisterEvidenceSchema=z.object({attemptId:botAttemptIdSchema,operationRef:botReferenceIdSchema}).strict();
export const botReviewDimensionSchema=z.object({
  name:z.string().trim().min(1).max(2000),verdict:z.enum(['PASS','FAIL','BLOCKED']),
  evidenceIds:z.array(botEvidenceIdSchema).min(1).max(128).refine(ids=>new Set(ids).size===ids.length),
  findings:z.array(z.object({id:botContractKeySchema,location:z.string().min(1).max(4000),description:z.string().min(1).max(8000)}).strict()).max(256),
}).strict();
export const botReviewBindingRefSchema=z.discriminatedUnion('kind',[
  z.object({kind:z.literal('team-rule'),ruleId:z.string().uuid(),checkKey:z.string().min(1).max(128)}).strict(),
  z.object({kind:z.literal('member-review'),authorInstanceId:botInstanceIdSchema}).strict(),
  z.object({kind:z.literal('ordinary-bug-review'),reviewerInstanceId:botInstanceIdSchema}).strict(),
]);
const documentVerificationSource={attemptId:botAttemptIdSchema,clientRequestId:botReferenceIdSchema};
export const botVerifyDocumentSchema=z.discriminatedUnion('kind',[
  z.object({...documentVerificationSource,kind:z.literal('validation'),validationKey:botContractKeySchema}).strict(),
  z.object({...documentVerificationSource,kind:z.literal('review'),target:botArtifactRefSchema,binding:botReviewBindingRefSchema,dimension:z.string().trim().min(1).max(2000)}).strict(),
]);
export const botSubmitReviewSchema=z.object({
  attemptId:botAttemptIdSchema,clientRequestId:botReferenceIdSchema,target:botArtifactRefSchema,
  binding:botReviewBindingRefSchema,report:botArtifactRefSchema,
  dimensions:z.array(botReviewDimensionSchema).min(1).max(16).refine(d=>new Set(d.map(v=>v.name)).size===d.length),
}).strict();
export const botGateStatusSchema=z.enum(['NOT_EXECUTED','WAITING','PASS','FAIL','BLOCKED','NOT_REQUIRED','STALE','DEFERRED']);
export const botActualResultKeySchema=z.object({taskId:botReferenceIdSchema,attemptId:botReferenceIdSchema,resultRevision:z.number().int().positive()}).strict();
export const botActualResultProofSchema=z.object({
  key:botActualResultKeySchema,originalDigest:botDigestSchema,receiptRef:botReferenceIdSchema,status:z.enum(['received','unknown']),
  fullOutput:z.object({ref:botReferenceIdSchema,digest:botDigestSchema,complete:z.boolean()}).strict().nullable(),
  observedAt:z.number().int().nonnegative(),
}).strict();
export type BotAttemptId=z.infer<typeof botAttemptIdSchema>;
export type BotHandoffId=z.infer<typeof botHandoffIdSchema>;
export type BotArtifactId=z.infer<typeof botArtifactIdSchema>;
export type BotArtifactVersionId=z.infer<typeof botArtifactVersionIdSchema>;
export type BotArtifactRef=z.infer<typeof botArtifactRefSchema>;
export type BotInputVersion=z.infer<typeof botInputVersionSchema>;
export type BotEvidenceProof=z.infer<typeof botEvidenceProofSchema>;
export type BotEvidenceId=z.infer<typeof botEvidenceIdSchema>;
export type BotReviewDimension=z.infer<typeof botReviewDimensionSchema>;
export type BotReviewBindingRef=z.infer<typeof botReviewBindingRefSchema>;
export type BotGateStatus=z.infer<typeof botGateStatusSchema>;
export type BotActualResultProof=z.infer<typeof botActualResultProofSchema>;
