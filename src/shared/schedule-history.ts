import {z} from 'zod';
import type {ScheduleRunState} from './schedule';

export const scheduleHistoryTriggers=['scheduled','manual','trial'] as const;
export const scheduleHistoryStates=['claimed','preparing','dispatching','running','waiting','unknown','completed','partial','failed','skipped','stopped'] as const;
export const scheduleHistoryPageSize=50;
export const scheduleHistoryQuerySchema=z.strictObject({
  // null means unassociated; undefined means all plans/projects.
  planId:z.string().uuid().nullable().optional(),
  projectId:z.string().min(1).max(256).nullable().optional(),
  trigger:z.enum(scheduleHistoryTriggers).optional(),
  status:z.enum(scheduleHistoryStates).optional(),
  query:z.string().trim().max(240).optional(),
  from:z.number().int().nonnegative().optional(),
  to:z.number().int().nonnegative().optional(),
  page:z.number().int().min(1).max(1000000).default(1),
  pageSize:z.number().int().min(1).max(100).default(scheduleHistoryPageSize)
}).refine(v=>v.from===undefined||v.to===undefined||v.from<v.to,{message:'开始日期必须早于结束日期',path:['to']});
export type ScheduleHistoryQuery=z.input<typeof scheduleHistoryQuerySchema>;
export type ScheduleHistoryTrigger=typeof scheduleHistoryTriggers[number];

export type ScheduleHistoryRow={
  runId:string;
  // Always the formal plan ID, never the internal trial execution anchor.
  planId:string|null;
  planName:string|null;
  snapshotTitle:string;
  projectId:string|null;
  projectName:string|null;
  trigger:ScheduleHistoryTrigger;
  status:ScheduleRunState;
  runTime:number;
  startedAt:number|null;
  finishedAt:number|null;
};
export type ScheduleHistoryPage={rows:ScheduleHistoryRow[];total:number;page:number;pageSize:number};
export type SchedulePlanVerification={runId:string;revision:number;verifiedAt:number|null};
