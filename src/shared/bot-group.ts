import {z} from 'zod';
import {botTeamScopeSchema,botReferenceIdSchema} from './bot-config';
import {botCreateWorkSchema,botWorkIdSchema} from './bot-work';
export const botGroupScopeSchema=botTeamScopeSchema.extend({groupId:z.string().uuid()}).strict();
const original=botGroupScopeSchema.extend({requestId:z.string().uuid()}).strict();
const base=original.extend({text:z.string().min(1).max(64*1024).refine(v=>!!v.trim()&&!v.includes('\0'))}).strict();
export const botGroupSendSchema=z.discriminatedUnion('kind',[
  base.extend({kind:z.literal('question'),directoryId:botReferenceIdSchema.nullable().optional()}).strict(),
  base.extend({kind:z.literal('goal'),directoryId:botReferenceIdSchema.nullable(),attachments:botCreateWorkSchema.shape.requirement.shape.attachments}).strict(),
  base.extend({kind:z.literal('reply'),workId:botWorkIdSchema}).strict(),
]);
export const botGroupLookupSchema=original;
export const botGroupListSchema=botGroupScopeSchema.extend({workId:botWorkIdSchema.optional(),before:z.number().int().positive().optional()}).strict();
export type BotGroupSend=z.infer<typeof botGroupSendSchema>;
