import {z} from 'zod';
import {scheduleConfigFields,scheduleGraceSchema,type Schedule,type ScheduleConfig,type ScheduleGrace,type ScheduleRun} from './schedule';

const uuid=z.string().uuid(),revision=z.number().int().positive();
const draftConfig=scheduleConfigFields.extend({title:z.string().max(120),prompt:z.string().max(240000),profileId:z.string().max(256)});
const zone=z.string().max(128).default(''),time=z.string().max(16);
const draftSchedule=z.discriminatedUnion('type',[
  z.strictObject({type:z.literal('interval'),minutes:z.number().int(),anchor:z.number().int().optional(),zone}),
  z.strictObject({type:z.literal('daily'),zone,time}),z.strictObject({type:z.literal('workdays'),zone,time}),
  z.strictObject({type:z.literal('weekly'),zone,time,days:z.array(z.number().int().min(0).max(6)).max(7)}),
  z.strictObject({type:z.literal('monthly'),zone,time,monthDay:z.union([z.literal('last'),z.number().int().min(1).max(31)])}),
  z.strictObject({type:z.literal('once'),zone,time,date:z.string().max(32),onceAt:z.number().int().optional()}),
  z.strictObject({type:z.literal('cron'),zone,cron:z.string().max(256)})
]);
export const scheduleWorkbenchContentSchema=z.strictObject({config:draftConfig,schedule:draftSchedule,grace:scheduleGraceSchema,enabled:z.boolean()});
export type ScheduleWorkbenchContent={config:ScheduleConfig;schedule:Schedule;grace:ScheduleGrace;enabled:boolean};
export const scheduleWorkbenchDraftSaveSchema=scheduleWorkbenchContentSchema.extend({id:uuid.optional(),revision:revision.optional(),basePlanId:uuid.nullable().optional(),baseRevision:revision.nullable().optional()});
export type ScheduleWorkbenchDraftSave=z.input<typeof scheduleWorkbenchDraftSaveSchema>;
export type ScheduleWorkbenchDraft=ScheduleWorkbenchContent&{id:string;revision:number;basePlanId:string|null;baseRevision:number|null;publishedPlanId:string|null;adoptedTrialId:string|null;createdAt:number;updatedAt:number};
export type ScheduleWorkbenchKind='trial'|'optimization';
export const scheduleTrialEnvironmentSchema=z.enum(['directory','worktree']);
export type ScheduleTrialEnvironment=z.output<typeof scheduleTrialEnvironmentSchema>;
/** Optimizer selection is independent of the formal plan and frozen per run. */
export const scheduleOptimizationSelectionSchema=z.strictObject({
  profileId:z.string().min(1).max(256),model:z.string().min(1).max(256).optional(),effort:z.string().regex(/^[a-z][a-z0-9_-]{0,23}$/).optional()
});
export type ScheduleOptimizationSelection=z.output<typeof scheduleOptimizationSelectionSchema>;
export const scheduleWorkbenchRunSnapshotSchema=scheduleWorkbenchContentSchema.extend({optimizer:scheduleOptimizationSelectionSchema.optional()});
export type ScheduleWorkbenchRunSnapshot=ScheduleWorkbenchContent&{optimizer?:ScheduleOptimizationSelection};
export type ScheduleWorkbenchRun={runId:string;draftId:string;kind:ScheduleWorkbenchKind;draftRevision:number;signature:string;snapshot:ScheduleWorkbenchRunSnapshot;environment:ScheduleTrialEnvironment|null;previousRunId:string|null;feedback:string|null;createdAt:number;run:ScheduleRun};

/** Pick only from the selected profile's known catalog; never invent a model or switch accounts. */
export function preferredScheduleOptimizationModel(profile:{models?:readonly string[];defaultModel?:string|null;modelOptions?:readonly {id:string;resolvedId?:string}[]}):string|undefined{
  const models=[...new Set([...(profile.models??[]),...(profile.modelOptions??[]).map(m=>m.id)])].filter(Boolean);
  const configured=profile.defaultModel&&(!models.length||models.includes(profile.defaultModel))?profile.defaultModel:undefined;
  const isSonnet=(id:string)=>/(?:^|[-_.\/])sonnet(?:$|[-_.\/])/i.test(id);
  const sonnet=(id:string)=>isSonnet(id)||!!profile.modelOptions?.some(m=>m.id===id&&m.resolvedId&&isSonnet(m.resolvedId));
  return configured&&sonnet(configured)?configured:models.find(sonnet)??configured??models[0];
}

const metric=z.number().int().nonnegative();
export const scheduleOptimizationMetricsSchema=z.strictObject({
  agentRunId:z.string().min(1).max(256),firstTextAt:metric.optional(),lastTextAt:metric.optional(),streamedCharacters:metric.optional(),
  sdkDurationMs:metric.optional(),sdkApiDurationMs:metric.optional(),sdkTtftMs:metric.optional(),sdkTtftStreamMs:metric.optional(),sdkTimeToRequestMs:metric.optional(),inputTokens:metric.optional(),outputTokens:metric.optional(),
  cacheReadInputTokens:metric.optional(),cacheCreationInputTokens:metric.optional()
});
export type ScheduleOptimizationMetrics=z.output<typeof scheduleOptimizationMetricsSchema>;
export type ScheduleOptimizationProgress={turnStartedAt:number|null;turnEndedAt:number|null;metrics:ScheduleOptimizationMetrics|null;preview:string;previewTruncated:boolean};
export type ScheduleWorkbenchDecision={requestId:string;taskId:string;question:string;answer:string;rule:string};
export const scheduleOptimizationCandidateSchema=z.strictObject({
  prompt:z.string().refine(v=>!!v.trim(),'优化结果为空').max(240000),
  changes:z.array(z.string().trim().min(1).max(1000)).max(12)
});
export type ScheduleOptimizationCandidate=z.output<typeof scheduleOptimizationCandidateSchema>;
