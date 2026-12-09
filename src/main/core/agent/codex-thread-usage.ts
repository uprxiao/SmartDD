import {createHash} from 'node:crypto';
import {z} from 'zod';

// Actual offline-generated app-server 0.173.0 notification contract. These
// are native-reported counters, not provider charges or a final usage flag.
export const codexUsageVersion='0.173.0' as const;
export const codexUsageProtocol='codex-app-server-0.173.0' as const;
export const codexUsageKey=z.string().min(1).max(512);
export const codexUsageDigestSchema=z.string().regex(/^[a-f0-9]{64}$/);
const count=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const requiredCounters={
  totalTokens:count,inputTokens:count,outputTokens:count,cachedInputTokens:count,reasoningOutputTokens:count,
};
const rawBreakdown=z.object({...requiredCounters,cacheWriteInputTokens:count.optional()}).strict();
export const codexUsageBreakdownSchema=z.object({...requiredCounters,cacheWriteInputTokens:count.nullable()}).strict();
export const codexUsageSampleSchema=z.object({last:codexUsageBreakdownSchema,total:codexUsageBreakdownSchema}).strict();
const notificationSchema=z.object({threadId:codexUsageKey,turnId:codexUsageKey,
  tokenUsage:z.object({last:rawBreakdown,total:rawBreakdown,modelContextWindow:count.nullable().optional()}).strict(),
}).strict();
export const codexUsageDispatchSchema=z.object({clientInputId:codexUsageKey,model:z.string().min(1).max(256).nullable(),effort:z.string().min(1).max(64).nullable()}).strict();
export const codexUsageNativeIdentitySchema=z.object({nativeThreadId:codexUsageKey,clientInputId:codexUsageKey}).strict();
export type CodexUsageDispatch=z.infer<typeof codexUsageDispatchSchema>;
export type CodexUsageNativeIdentity=z.infer<typeof codexUsageNativeIdentitySchema>;
export type CodexUsageBreakdown=z.infer<typeof codexUsageBreakdownSchema>;
export type CodexUsageSample=z.infer<typeof codexUsageSampleSchema>;
const canonical=(v:unknown):unknown=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'
  ?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,x])=>[k,canonical(x)])):v;
export const codexUsageDigest=(v:unknown)=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');

export function normalizeCodexUsage(value:unknown){
  const r=notificationSchema.safeParse(value);if(!r.success)return null;
  const {threadId,turnId,tokenUsage}=r.data;
  const counters=(v:z.infer<typeof rawBreakdown>)=>({...v,cacheWriteInputTokens:v.cacheWriteInputTokens??null});
  // The window is a separate context-size hint, not an accounting counter.
  const sample=codexUsageSampleSchema.parse({last:counters(tokenUsage.last),total:counters(tokenUsage.total)});
  return {nativeThreadId:threadId,nativeTurnId:turnId,sample,digest:codexUsageDigest(sample)};
}
const coreKeys=['totalTokens','inputTokens','outputTokens','cachedInputTokens','reasoningOutputTokens'] as const;
/** Exact reported counter increment. Do not add cache/reasoning fields to
 * totalTokens; they are overlapping native fields. Missing cache-write is
 * unreported rather than zero and never changes the reported total. */
export function codexUsageIncrement(previous:CodexUsageBreakdown|undefined,current:CodexUsageSample){
  const {last,total}=current;
  if(!coreKeys.every(k=>total[k]>= (previous?.[k]??0)&&total[k]-(previous?.[k]??0)===last[k]))return false;
  const p=previous?previous.cacheWriteInputTokens:0;
  return p===null||total.cacheWriteInputTokens===null||last.cacheWriteInputTokens===null||
    total.cacheWriteInputTokens>=p&&total.cacheWriteInputTokens-p===last.cacheWriteInputTokens;
}
export function codexUsageSampleFeasible({last,total}:CodexUsageSample){
  return coreKeys.every(k=>last[k]<=total[k])&&
    (last.cacheWriteInputTokens===null||total.cacheWriteInputTokens===null||last.cacheWriteInputTokens<=total.cacheWriteInputTokens);
}
