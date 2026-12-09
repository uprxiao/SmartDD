import {z} from 'zod';
import {botReferenceIdSchema,botTeamScopeSchema,botInstanceIdSchema,botDigestSchema,botContentRefSchema} from './bot-config';
import {botWorkRunIdSchema} from './bot-work';
import {botArtifactRefSchema} from './bot-execution';

export const botMemoryIdSchema=z.string().uuid().brand<'BotMemoryId'>();
export const botMemoryRevisionIdSchema=z.string().uuid().brand<'BotMemoryRevisionId'>();
export const botMemoryProposalIdSchema=z.string().uuid().brand<'BotMemoryProposalId'>();
export const botMemoryOwnerSchema=z.discriminatedUnion('kind',[
  z.object({kind:z.literal('private'),instanceId:botInstanceIdSchema}).strict(),
  z.object({kind:z.literal('team')}).strict(),
]);
export const botMemoryScopeSchema=botTeamScopeSchema.extend({owner:botMemoryOwnerSchema}).strict();
export const botMemoryStateSchema=z.enum(['active','stopped']);
export const botMemoryCategorySchema=z.enum(['experience','preference','project-fact','policy']);
const memoryFields={title:z.string().trim().min(1).max(120),category:botMemoryCategorySchema,
  markdown:z.string().min(1).max(64*1024).refine(v=>v.trim().length>0&&!v.includes('\0'),'记忆正文不能为空')};
export const botMemoryDraftSchema=z.object(memoryFields).strict();
export const botMemoryMetadataSchema=z.object({title:memoryFields.title,category:botMemoryCategorySchema,content:botContentRefSchema}).strict();
export const botMemoryCreateSchema=botMemoryScopeSchema.extend({clientRequestId:botReferenceIdSchema,memory:botMemoryDraftSchema}).strict();
export const botMemoryReviseSchema=botMemoryScopeSchema.extend({memoryId:botMemoryIdSchema,expectedRevisionId:botMemoryRevisionIdSchema,memory:botMemoryDraftSchema}).strict();
export const botMemoryLookupSchema=botMemoryScopeSchema.extend({memoryId:botMemoryIdSchema}).strict();
export const botMemoryHistorySchema=botMemoryLookupSchema;
export const botMemoryListSchema=botMemoryScopeSchema.extend({includeStopped:z.boolean().optional()}).strict();
export const botMemorySetStateSchema=botMemoryLookupSchema.extend({expectedRevisionId:botMemoryRevisionIdSchema,expectedState:botMemoryStateSchema,state:botMemoryStateSchema}).strict();
const verifiedWork=z.object({kind:z.literal('verified-work'),workRunId:botWorkRunIdSchema,artifact:botArtifactRefSchema,sourceMemberId:botInstanceIdSchema,proofId:botReferenceIdSchema,proofDigest:botDigestSchema}).strict();
export const botMemorySourceSchema=z.discriminatedUnion('kind',[
  z.object({kind:z.literal('user'),actorRef:z.literal('trusted-main-renderer')}).strict(),
  verifiedWork,
  z.object({kind:z.literal('shared-proposal'),proposalId:botMemoryProposalIdSchema,memoryId:botMemoryIdSchema,revisionId:botMemoryRevisionIdSchema,approval:z.enum(['user','verified-lead'])}).strict(),
]);
export const botMemoryProposeSchema=botTeamScopeSchema.extend({sourceInstanceId:botInstanceIdSchema,memoryId:botMemoryIdSchema,revisionId:botMemoryRevisionIdSchema,clientRequestId:botReferenceIdSchema}).strict();
export const botMemoryProposalDecisionSchema=botTeamScopeSchema.extend({proposalId:botMemoryProposalIdSchema,decision:z.enum(['publish','reject']),
  target:z.object({memoryId:botMemoryIdSchema,expectedRevisionId:botMemoryRevisionIdSchema}).strict().nullable()}).strict();
export type BotMemoryScope=z.infer<typeof botMemoryScopeSchema>;
export type BotMemoryDraft=z.infer<typeof botMemoryDraftSchema>;
export type BotMemorySource=z.infer<typeof botMemorySourceSchema>;
