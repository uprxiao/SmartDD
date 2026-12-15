import { z } from 'zod';
import { botReferenceIdSchema,botDigestSchema,botInstanceIdSchema } from './bot-config';
import { botWorkOriginScopeSchema,botWorkIdSchema,botWorkRunIdSchema } from './bot-work';
import { botAttemptIdSchema } from './bot-execution';
export const botBudgetRevisionIdSchema=z.string().uuid().brand<'BotBudgetRevisionId'>();
export const botBudgetOperationIdSchema=z.string().uuid().brand<'BotBudgetOperationId'>();
export const botAdmissionIdSchema=z.string().uuid().brand<'BotAdmissionId'>();
export const botDecisionIdSchema=z.string().uuid().brand<'BotDecisionId'>();
const amount=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const currency=z.string().regex(/^[A-Z]{3}$/);
const money=z.object({currency,maxMicros:amount.positive()}).strict();
export const botBudgetPolicySchema=z.object({
  maxManagedTurns:z.number().int().positive().max(1000000).nullable(),
  estimateLimit:money.nullable(),hardMoneyLimit:money.nullable(),
}).strict().refine(p=>!p.estimateLimit||!p.hardMoneyLimit||p.estimateLimit.currency===p.hardMoneyLimit.currency,'估算与硬限币种必须一致');
export const botBudgetSaveSchema=botWorkOriginScopeSchema.extend({
  expectedRevisionId:botBudgetRevisionIdSchema.nullable(),policy:botBudgetPolicySchema,reason:z.string().trim().min(1).max(2000),
}).strict();
export const botBudgetQuoteSchema=z.object({currency:currency.nullable(),estimateMicros:amount.nullable(),hardMaximumMicros:amount.nullable(),
  hardEnforcement:z.object({id:botReferenceIdSchema,digest:botDigestSchema}).strict().nullable(),
  source:z.string().min(1).max(2000),
}).strict().refine(q=>(q.estimateMicros===null&&q.hardMaximumMicros===null)||q.currency!==null,'计量币种缺失');
export const botBudgetUsageProofSchema=z.object({
  originalReceiptId:botReferenceIdSchema,originalDigest:botDigestSchema,outcome:z.enum(['not-issued','issued-terminal','unknown']),
  tokens:amount.nullable(),estimateMicros:amount.nullable(),chargedMicros:amount.nullable(),currency:currency.nullable(),
  source:z.string().min(1).max(2000),
  clientEstimate:z.object({kind:z.literal('claude-sdk-client-estimate-v1'),eventSeq:z.number().int().positive(),digest:botDigestSchema,
    nativeResultUuid:z.string().uuid(),previousDigest:botDigestSchema.nullable(),status:z.enum(['known','partial','unknown','conflicted']),
    reportedModels:z.array(z.object({model:z.string().min(1).max(256),provider:z.string().min(1).max(128).nullable(),
      canonicalModel:z.string().min(1).max(256).nullable(),costBasis:z.enum(['list','managed','unknown','unreported'])}).strict()).max(64),
  }).strict().optional(),
  codexUsage:z.object({
    kind:z.literal('codex-reported-thread-delta-v1'),eventSeq:z.number().int().positive(),digest:botDigestSchema,
    nativeThreadId:botReferenceIdSchema,nativeTurnId:botReferenceIdSchema,previousDigest:botDigestSchema.nullable(),
    baseline:z.enum(['fresh-zero','previous-endpoint','unproven']),status:z.enum(['known','unknown','conflicted']),
    unit:z.literal('reported-thread-tokens'),coverage:z.literal('observed-cumulative-delta'),
  }).strict().optional(),
}).strict().refine(p=>(p.estimateMicros===null&&p.chargedMicros===null)||p.currency!==null,'计量币种缺失')
  .refine(p=>!p.codexUsage||(!p.clientEstimate&&p.outcome==='issued-terminal'&&
    p.estimateMicros===null&&p.chargedMicros===null&&p.currency===null&&
    (p.codexUsage.status==='known'?p.tokens!==null&&p.tokens>0&&p.codexUsage.baseline!=='unproven':p.tokens===null)&&
    (p.codexUsage.baseline==='previous-endpoint')===(p.codexUsage.previousDigest!==null)),
  'Codex 报告差额不能作为金额或其它原计量回执');
export const botAdmissionRequestSchema=z.object({
  workId:botWorkIdSchema,workRunId:botWorkRunIdSchema.nullable(),attemptId:botAttemptIdSchema.nullable(),
  memberId:botInstanceIdSchema,taskId:botReferenceIdSchema,turnId:botReferenceIdSchema,
  profileId:botReferenceIdSchema,model:z.string().min(1).max(256),effort:z.string().min(1).max(64).nullable(),
}).strict();
export const botAdmissionStateSchema=z.enum(['queued','claimed','unknown','released','cancelled']);
export const botAdmissionProofSchema=z.object({
  actualQueueId:botReferenceIdSchema.nullable(),resourceIdentity:z.string().min(1).max(8192).nullable(),
  evidenceId:botReferenceIdSchema,evidenceDigest:botDigestSchema,kind:z.enum(['shared-write','proven-read','isolated-worktree','private-documents']),
}).strict();
const nativeProcessIdentitySchema=z.object({pid:z.number().int().positive().max(2147483647),startedAt:z.string().min(1).max(256)}).strict();
const interruptedWriterDrain=z.object({
  workerId:z.string().uuid(),workspaceId:botReferenceIdSchema,resourceIdentity:z.string().min(1).max(8192),
  draftDigest:botDigestSchema,root:nativeProcessIdentitySchema,descendants:z.array(nativeProcessIdentitySchema).min(1).max(256),
}).strict();
const unknownPrivateDrainSchema=z.object({
  writer:interruptedWriterDrain.optional(),
  runId:botReferenceIdSchema,taskId:botReferenceIdSchema,ownerInstanceId:botReferenceIdSchema,root:nativeProcessIdentitySchema,
  groupState:z.literal('stopped'),processes:z.array(nativeProcessIdentitySchema.extend({kind:z.enum(['cli','bridge'])}).strict()).min(1).max(64),
}).strict();
export const botAdmissionDrainSchema=z.object({
  originalReceiptId:botReferenceIdSchema,originalDigest:botDigestSchema,actualQueueReleased:z.boolean(),nativeSafe:z.boolean(),descendantsSafe:z.boolean(),businessSafe:z.boolean(),admissionFrozen:z.boolean(),
  // In this narrow private-resource case, drain does not settle the original
  // business result or budget. It only releases the physically stopped slot.
  unknownPrivateDrain:unknownPrivateDrainSchema.optional(),
}).strict();
export type BotBudgetPolicy=z.infer<typeof botBudgetPolicySchema>;
export type BotBudgetQuote=z.infer<typeof botBudgetQuoteSchema>;
export type BotBudgetUsageProof=z.infer<typeof botBudgetUsageProofSchema>;
export type BotAdmissionRequest=z.infer<typeof botAdmissionRequestSchema>;
export type BotAdmissionProof=z.infer<typeof botAdmissionProofSchema>;
export type BotAdmissionDrain=z.infer<typeof botAdmissionDrainSchema>;
