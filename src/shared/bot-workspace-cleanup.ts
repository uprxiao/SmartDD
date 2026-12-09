import {z} from 'zod';
import {botDigestSchema,botReferenceIdSchema} from './bot-config';
import {botWorkOriginScopeSchema,botWorkRunIdSchema} from './bot-work';

// The user explicitly confirms a single original registered workspace.
// No path, command, process, force flags or claimed permissions cross IPC.
export const botWorkspaceCleanupSchema=botWorkOriginScopeSchema.extend({
  workRunId:botWorkRunIdSchema,workspaceId:botReferenceIdSchema,expectedVersion:z.number().int().positive(),
  previewDigest:botDigestSchema,clientRequestId:botReferenceIdSchema,reason:z.string().trim().min(1).max(1000),
  confirm:z.literal(true),
}).strict();
export type BotWorkspaceCleanupInput=z.infer<typeof botWorkspaceCleanupSchema>;
