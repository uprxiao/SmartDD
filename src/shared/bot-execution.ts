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
export const botUpstreamReworkSchema=z.object({
  downstreamAttemptId:botAttemptIdSchema,evidenceId:botEvidenceIdSchema,
}).strict();
export type BotUpstreamRework=z.infer<typeof botUpstreamReworkSchema>;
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
export const botGitCandidateSchema=z.object({
  workspaceId:botReferenceIdSchema,commitSha:z.string().regex(/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/),
  operationRef:botReferenceIdSchema.refine(v=>v.startsWith('m14-item:')&&z.uuid().safeParse(v.slice(9)).success).optional(),
}).strict();
export type BotGitCandidate=z.infer<typeof botGitCandidateSchema>;
export const botSubmitArtifactSchema=z.object({
  attemptId:botAttemptIdSchema,clientRequestId:botReferenceIdSchema,outputKey:botContractKeySchema,
  sections:z.record(botContractKeySchema,z.string().min(1).max(128*1024)),
  gitCandidate:botGitCandidateSchema.nullable(),
}).strict();
export const botEvidenceStatusSchema=z.enum(['pass','fail','blocked','unknown']);
export const botEvidenceKindSchema=z.enum([
  'validation','validation-deferred','review-observation','author-self-test','actual-test','final-integration-test','ordinary-bug-baseline','design-experiment','change-fact','input-read','git-state','runtime-terminal','other',
]);
export const botEvidenceObservationSchema=z.object({
  kind:botEvidenceKindSchema,key:botReferenceIdSchema,target:botArtifactRefSchema.nullable(),status:botEvidenceStatusSchema,
  changeFact:z.enum(['new','update','read-only','ordinary-bug-reproduction','ordinary-bug-restoration','ordinary-bug-bounded-diff','ordinary-bug-author-self-test']).nullable(),
  deferredMissing:z.array(botDeferredMissingSchema).min(1).max(64).optional(),
  detail:z.string().min(1).max(8000),
}).strict().refine(p=>p.changeFact===null||p.kind==='change-fact','变更事实必须由专用核验回执提供').refine(p=>p.kind==='validation-deferred'?p.status==='blocked'&&p.target!==null&&!!p.deferredMissing:p.deferredMissing===undefined,'延期必须由准确缺失依赖的阻塞证据提供');
export const botReviewBindingRefSchema=z.discriminatedUnion('kind',[
  z.object({kind:z.literal('team-rule'),ruleId:z.string().uuid(),checkKey:z.string().min(1).max(128)}).strict(),
  z.object({kind:z.literal('member-review'),authorInstanceId:botInstanceIdSchema}).strict(),
  z.object({kind:z.literal('ordinary-bug-review'),reviewerInstanceId:botInstanceIdSchema}).strict(),
]);
export const botEvidenceProofSchema=z.object({
  originalOperationId:botReferenceIdSchema,originalDigest:botDigestSchema,observedAt:z.number().int().nonnegative(),
  fullOutput:z.object({ref:botReferenceIdSchema,digest:botDigestSchema,complete:z.boolean()}).strict().nullable(),
  reviewScope:z.object({binding:botReviewBindingRefSchema,report:botArtifactRefSchema}).strict().optional(),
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
const codeObservationDimensionSchema=z.object({
    name:botReviewDimensionSchema.shape.name,verdict:botReviewDimensionSchema.shape.verdict,
    excerpt:z.string().min(4).max(3000).refine(value=>value.trim().length>=4,'须引用已读原差异的明确片段'),
    analysis:z.string().trim().min(1).max(4000),
}).strict();
export const botObserveCodeReviewSchema=z.object({
  attemptId:botAttemptIdSchema,clientRequestId:botReferenceIdSchema,target:botArtifactRefSchema,binding:botReviewBindingRefSchema,report:botArtifactRefSchema,
  dimensions:z.array(codeObservationDimensionSchema).min(1).max(16).refine(d=>new Set(d.map(v=>v.name)).size===d.length),
}).strict();
export const ordinaryBugImpactDimensions=['改动与影响范围','架构与公共接口','既有业务规则','数据结构与存储','权限与授权'] as const;
export const botObserveOrdinaryBugImpactSchema=botObserveCodeReviewSchema.omit({binding:true,dimensions:true}).extend({
  kind:z.literal('ordinary-bug-impact'),dimensions:z.array(codeObservationDimensionSchema.extend({name:z.enum(ordinaryBugImpactDimensions)}))
    .length(ordinaryBugImpactDimensions.length).refine(values=>new Set(values.map(value=>value.name)).size===ordinaryBugImpactDimensions.length),
}).strict();
export const botObserveCodeChangeSchema=z.union([botObserveCodeReviewSchema,botObserveOrdinaryBugImpactSchema]);
const documentVerificationSource={attemptId:botAttemptIdSchema,clientRequestId:botReferenceIdSchema};
export const botVerifyDocumentSchema=z.discriminatedUnion('kind',[
  z.object({...documentVerificationSource,kind:z.literal('validation'),validationKey:botContractKeySchema}).strict(),
  z.object({...documentVerificationSource,kind:z.literal('review'),target:botArtifactRefSchema,binding:botReviewBindingRefSchema,dimension:z.string().trim().min(1).max(2000)}).strict(),
]);
export const botSoftwareVerificationCheckSchema=z.discriminatedUnion('kind',[
  z.object({kind:z.literal('author-self-test'),key:botContractKeySchema}).strict(),
  z.object({kind:z.literal('actual-test'),binding:botReviewBindingRefSchema.options[0],dimension:z.string().trim().min(1).max(2000)}).strict(),
  z.object({kind:z.literal('final-integration-test'),key:botContractKeySchema}).strict(),
]);
export const botVerifySoftwareSchema=z.object({...documentVerificationSource,target:botArtifactRefSchema,check:botSoftwareVerificationCheckSchema}).strict();
export const botBugBaselineCheckSchema=z.object({kind:z.literal('ordinary-bug-baseline'),key:botContractKeySchema}).strict();
const baselineCheckSchema=z.union([botBugBaselineCheckSchema,
  z.object({kind:z.literal('design-experiment'),key:botContractKeySchema}).strict()]);
export const botSoftwareApprovalCheckSchema=z.union([botSoftwareVerificationCheckSchema,baselineCheckSchema]);
export const botVerifySoftwareBaselineSchema=z.object({...documentVerificationSource,baselineTarget:botPlanOutputRefSchema,check:baselineCheckSchema}).strict();
export const botRunSoftwareCheckSchema=z.union([botVerifySoftwareSchema,botVerifySoftwareBaselineSchema]);
export const botReadSoftwareReportSchema=z.object({attemptId:botAttemptIdSchema,target:botArtifactRefSchema,
  operationRef:botReferenceIdSchema.optional(),offset:z.number().int().nonnegative().max(2*1024*1024).optional(),reportKind:z.literal('restoration').optional(),
}).strict().refine(input=>input.offset===undefined&&input.reportKind===undefined||input.operationRef!==undefined,'读取报告分页或修复验证须指定准确操作引用');
export const botReadSoftwareCheckReportSchema=z.union([botReadSoftwareReportSchema,z.object({attemptId:botAttemptIdSchema,
  baselineTarget:botPlanOutputRefSchema,operationRef:botReferenceIdSchema,offset:z.number().int().nonnegative().max(2*1024*1024).optional(),
}).strict()]);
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
