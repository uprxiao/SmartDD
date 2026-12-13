import { z } from 'zod';
import { botContentRefSchema,botDigestSchema,botInstanceIdSchema,botReferenceIdSchema,botTeamScopeSchema,botWorkTypeIdSchema } from './bot-config';

export const botWorkIdSchema=z.string().uuid().brand<'BotWorkId'>();
export const botRequirementRevisionIdSchema=z.string().uuid().brand<'BotRequirementRevisionId'>();
export const botConfirmationIdSchema=z.string().uuid().brand<'BotConfirmationId'>();
export const botPrepareIdSchema=z.string().uuid().brand<'BotPrepareId'>();
export const botLaunchReceiptIdSchema=z.string().uuid().brand<'BotLaunchReceiptId'>();
export const botWorkRunIdSchema=z.string().uuid().brand<'BotWorkRunId'>();
export const botSnapshotIdSchema=z.string().uuid().brand<'BotSnapshotId'>();
export const botPlanRevisionIdSchema=z.string().uuid().brand<'BotPlanRevisionId'>();
export const botWorkSourceSchema=z.discriminatedUnion('kind',[
  z.object({kind:z.literal('group'),groupId:z.string().uuid()}).strict(),
  z.object({kind:z.literal('task'),taskId:botReferenceIdSchema}).strict(),
]);
export const botWorkScopeSchema=botTeamScopeSchema.extend({workId:botWorkIdSchema}).strict();
export const botWorkOriginScopeSchema=botWorkScopeSchema.extend({origin:botWorkSourceSchema}).strict();
export const botWorkStateSchema=z.enum(['draft','confirmed','cancelled','accepted']);
export const botWorkRunStateSchema=z.enum(['awaiting-continue','running','waiting','paused','blocked','needs-user','unknown','delivered','cancelled','failed']);
const requestId=z.string().min(1).max(256).refine(value=>!/[\u0000-\u001f\u007f]/.test(value));
const attachmentName=z.string().trim().min(1).max(120).refine(value=>!/[\u0000-\u001f\u007f/\\]/.test(value)&&value!=='.'&&value!=='..','附件名无效');
const mime=z.string().regex(/^[\w.+-]+\/[\w.+-]+$/).max(120);
export const BOT_REQUIREMENT_ATTACHMENT_LIMIT=20*1024*1024;
const base64=z.string().min(4).max(Math.ceil(BOT_REQUIREMENT_ATTACHMENT_LIMIT/3)*4).regex(/^[A-Za-z0-9+/]+={0,2}$/).refine(value=>value.length%4===0,'附件编码无效');
const attachmentFields={name:attachmentName,mime,access:z.enum(['verification-only','verification-recipe']).optional()};
const uploadAttachment=z.object({kind:z.literal('upload'),...attachmentFields,base64}).strict();
export const botRequirementAttachmentSchema=z.object({...attachmentFields,content:botContentRefSchema}).strict();
const retainedAttachment=z.object({kind:z.literal('retained'),attachment:botRequirementAttachmentSchema}).strict();
export const botContractKeySchema=z.string().min(1).max(120).regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/,'合同 ID 格式无效');
export const botAcceptanceCriteriaSchema=z.array(z.object({id:botContractKeySchema,description:z.string().trim().min(1).max(4000)}).strict())
  .max(128).refine(criteria=>new Set(criteria.map(c=>c.id)).size===criteria.length,'需求验收编号重复');
const requirementFields={
  title:z.string().trim().min(1).max(160),
  markdown:z.string().min(1).max(2*1024*1024).refine(value=>value.trim().length>0&&!value.includes('\0'),'需求正文不能为空'),
  workTypeId:botWorkTypeIdSchema.nullable(),acceptanceCriteria:botAcceptanceCriteriaSchema.default([]),
};
export const botRequirementInputSchema=z.object({...requirementFields,attachments:z.array(z.discriminatedUnion('kind',[uploadAttachment,retainedAttachment])).max(20)}).strict();
export const botRequirementStoredSchema=z.object({
  title:requirementFields.title,workTypeId:requirementFields.workTypeId,acceptanceCriteria:requirementFields.acceptanceCriteria,content:botContentRefSchema,
  attachments:z.array(botRequirementAttachmentSchema).max(20),
}).strict();
export const botCreateWorkSchema=botTeamScopeSchema.extend({
  origin:botWorkSourceSchema,clientRequestId:requestId,directoryId:botReferenceIdSchema.nullable(),
  requirement:z.object({...requirementFields,attachments:z.array(uploadAttachment).max(20)}).strict(),
}).strict();
export const botReviseRequirementSchema=botWorkOriginScopeSchema.extend({
  expectedRevisionId:botRequirementRevisionIdSchema,requirement:botRequirementInputSchema,
}).strict();
export const botConfirmRequirementSchema=botWorkOriginScopeSchema.extend({
  revisionId:botRequirementRevisionIdSchema,contentDigest:botDigestSchema,
}).strict();
export const botCancelWorkSchema=botWorkOriginScopeSchema.extend({expectedRevisionId:botRequirementRevisionIdSchema}).strict();
export const botProposeAcceptedChangeSchema=botWorkOriginScopeSchema.extend({
  clientRequestId:requestId,expectedRevisionId:botRequirementRevisionIdSchema,expectedRunVersion:z.number().int().positive(),requirement:botRequirementInputSchema,
}).strict();
export const botDecideAcceptedChangeSchema=botWorkOriginScopeSchema.extend({
  clientRequestId:requestId,candidateRevisionId:botRequirementRevisionIdSchema,candidateDigest:botDigestSchema,decision:z.enum(['confirm','reject']),
}).strict();
export const botWorkListSchema=botTeamScopeSchema.extend({origin:botWorkSourceSchema.optional()}).strict();
export const botRequirementHistorySchema=botWorkOriginScopeSchema;
export const botRequirementRevisionLookupSchema=botWorkOriginScopeSchema.extend({revisionId:botRequirementRevisionIdSchema}).strict();
export const botRequirementAttachmentLookupSchema=botRequirementRevisionLookupSchema.extend({attachmentId:botContentRefSchema.shape.id}).strict();

const selectedRole=z.object({roleKey:z.string().trim().min(1).max(120),instanceId:botInstanceIdSchema}).strict();
export const botPlanRefSchema=z.object({id:botPlanRevisionIdSchema,digest:botDigestSchema}).strict();
export const botPrepareWorkSchema=botWorkOriginScopeSchema.extend({
  clientRequestId:requestId,requirementRevisionId:botRequirementRevisionIdSchema,requirementDigest:botDigestSchema,
  confirmationId:botConfirmationIdSchema,plan:botPlanRefSchema,
  selectedRoles:z.array(selectedRole).max(128).refine(roles=>new Set(roles.map(r=>r.roleKey)).size===roles.length,'显式角色选择重复'),
  previousRejectedReceiptId:botLaunchReceiptIdSchema.nullable(),
}).strict();
export const botLaunchLookupSchema=botWorkOriginScopeSchema.extend({clientRequestId:requestId}).strict();
export const botLaunchSettleSchema=botLaunchLookupSchema.extend({prepareId:botPrepareIdSchema,intentDigest:botDigestSchema}).strict();
export const botLaunchStateSchema=z.enum(['prepared','accepted','rejected']);
export const botLaunchRejectReasonSchema=z.enum([
  'withdrawn','expired','clock-unverified','requirement-changed','draft-cancelled','team-archived',
  'confirmation-mismatch','configuration-unavailable','configuration-drift','preflight-blocked','source-unavailable',
]);
export const botLaunchCheckKeys=[
  'goal-and-plan','profile-and-model','required-methods','authorization','enforced-access','resources','independent-review','handoff','role-continuity','budget',
] as const;
export const botPlanDiagnosticSchema=z.object({code:botContractKeySchema,path:z.string().max(4000),message:z.string().max(8000)}).strict();
export type BotPlanDiagnostic=z.infer<typeof botPlanDiagnosticSchema>;
export const botLaunchCheckSchema=z.object({
  key:z.enum(botLaunchCheckKeys),state:z.enum(['verified','blocked','needs-confirmation','not-required']),
  expected:z.string().min(1).max(4000),actual:z.string().min(1).max(4000),
  evidence:z.array(z.object({id:botReferenceIdSchema,digest:botDigestSchema}).strict()).max(256),
  planDiagnostics:z.array(botPlanDiagnosticSchema).min(1).max(2048).optional(),
}).strict().refine(check=>!['verified','not-required'].includes(check.state)||check.evidence.length>0,'结论缺实际核验依据')
  .refine(check=>!check.planDiagnostics||check.key==='goal-and-plan'&&check.state==='blocked','计划诊断须来自阻塞的计划检查');
export const botSoftwareRuntimeReceiptSchema=z.object({
  id:z.string().regex(/^software-runtime:[a-f0-9]{64}$/),digest:botDigestSchema,
}).strict();
export const botPreflightProofSchema=z.object({
  // Host's digest of stable, actual execution evidence; never supplied by IPC.
  executionFactsDigest:botDigestSchema,
  checks:z.array(botLaunchCheckSchema).length(botLaunchCheckKeys.length).refine(checks=>new Set(checks.map(c=>c.key)).size===botLaunchCheckKeys.length,'预检检查项不完整'),
  softwareEnvironment:z.array(botSoftwareRuntimeReceiptSchema).min(1).max(256)
    .refine(receipts=>new Set(receipts.map(receipt=>receipt.id)).size===receipts.length,'软件验证运行环境收据重复').optional(),
}).strict().refine(proof=>proof.checks.every(check=>check.state!=='not-required'||check.key==='independent-review'||check.key==='required-methods'),'必要预检不得标为不适用');
export type BotWorkId=z.infer<typeof botWorkIdSchema>;
export type BotRequirementRevisionId=z.infer<typeof botRequirementRevisionIdSchema>;
export type BotConfirmationId=z.infer<typeof botConfirmationIdSchema>;
export type BotPrepareId=z.infer<typeof botPrepareIdSchema>;
export type BotLaunchReceiptId=z.infer<typeof botLaunchReceiptIdSchema>;
export type BotWorkRunId=z.infer<typeof botWorkRunIdSchema>;
export type BotSnapshotId=z.infer<typeof botSnapshotIdSchema>;
export type BotWorkSource=z.infer<typeof botWorkSourceSchema>;
export type BotWorkScope=z.infer<typeof botWorkScopeSchema>;
export type BotWorkOriginScope=z.infer<typeof botWorkOriginScopeSchema>;
export type BotRequirementInput=z.infer<typeof botRequirementInputSchema>;
export type BotRequirementStored=z.infer<typeof botRequirementStoredSchema>;
export type BotRequirementAttachment=z.infer<typeof botRequirementAttachmentSchema>;
export type BotPrepareWork=z.infer<typeof botPrepareWorkSchema>;
export type BotPlanRef=z.infer<typeof botPlanRefSchema>;
export type BotLaunchCheck=z.infer<typeof botLaunchCheckSchema>;
export type BotPreflightProof=z.infer<typeof botPreflightProofSchema>;
export type BotLaunchRejectReason=z.infer<typeof botLaunchRejectReasonSchema>;
