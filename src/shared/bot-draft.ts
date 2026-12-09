import {z} from 'zod';
import {botReferenceIdSchema,botDigestSchema,botTemplateIdSchema} from './bot-config';
export const botDraftRequestSchema=z.object({
  requestId:z.string().uuid(),kind:z.enum(['bot','team']),profileId:botReferenceIdSchema,model:z.string().trim().min(1).max(256),
  prompt:z.string().trim().min(1).max(4000),
}).strict();
const text=z.string().trim().min(1).max(32*1024);
export const botDraftCandidateSchema=z.object({
  name:z.string().trim().min(1).max(120),description:z.string().trim().min(1).max(2000),
  soul:text,scope:text,sop:text,roleKeys:z.array(z.string().trim().min(1).max(120)).max(32).refine(v=>new Set(v).size===v.length),
}).strict();
export const botTeamDraftCandidateSchema=z.object({
  name:z.string().trim().min(1).max(120),description:z.string().trim().max(2000),
  templateIds:z.array(botTemplateIdSchema).max(24).refine(v=>new Set(v).size===v.length),
  leadTemplateId:botTemplateIdSchema.nullable(),missingRoles:z.array(z.string().trim().min(1).max(300)).max(16),
}).strict().refine(v=>v.leadTemplateId===null?v.templateIds.length===0:v.templateIds.includes(v.leadTemplateId),'草稿负责人必须来自候选模板');
export type BotDraftCandidate=z.infer<typeof botDraftCandidateSchema>;
