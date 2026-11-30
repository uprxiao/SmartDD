import type Database from 'better-sqlite3';
import {scheduleHistoryQuerySchema,type ScheduleHistoryPage,type ScheduleHistoryQuery,type ScheduleHistoryRow} from '@shared/schedule-history';

// Keep the same historical-status rule as ScheduleService.detail. An old, prematurely
// completed occurrence is listed and filterable as unknown without rewriting its ledger.
const unresolvedToolRows=`FROM agent_items i JOIN scheduled_turn_origins o ON o.turn_id=i.turn_id AND o.task_id=i.task_id
  WHERE o.occurrence_id=`;
const unresolvedToolConditions=`AND i.type IN ('tool_call','command_execution','dynamic_tool') AND (i.terminal_state IS NULL OR i.terminal_state='unconfirmed')
  AND json_extract(i.payload_ref,'$.input.IsDaemon') IS NOT 1 AND json_extract(i.payload_ref,'$.daemon') IS NOT 1`;
export const legacyUnverifiedSql=`SELECT 1 ${unresolvedToolRows}? ${unresolvedToolConditions} LIMIT 1`;

// The projection intentionally does not return prompts, tool payloads or internal plan IDs.
// Only explicit workbench links are used; names are for display/search, never for joins.
const historyProjection=`WITH links AS (
  SELECT r.id AS runId,r.plan_id AS planId,r.trigger,r.status,r.claimed_at,r.started_at,r.finished_at,
    json_extract(r.snapshot,'$.config.title') AS snapshotTitle,json_extract(r.snapshot,'$.config.projectId') AS projectId
  FROM schedule_occurrences r JOIN schedule_plans p ON p.id=r.plan_id
  WHERE p.purpose='formal' AND r.trigger IN ('manual','scheduled')
  UNION ALL
  SELECT r.id,COALESCE(d.published_plan_id,d.base_plan_id),r.trigger,r.status,r.claimed_at,r.started_at,r.finished_at,
    json_extract(w.snapshot,'$.config.title'),json_extract(w.snapshot,'$.config.projectId')
  FROM schedule_workbench_runs w JOIN schedule_workbench_drafts d ON d.id=w.draft_id
    JOIN schedule_occurrences r ON r.id=w.run_id JOIN schedule_plans anchor ON anchor.id=r.plan_id
  WHERE w.kind='trial' AND r.trigger='trial' AND anchor.purpose='trial'
), history AS (
  SELECT l.runId,l.planId,json_extract(p.config,'$.title') AS planName,COALESCE(l.snapshotTitle,'') AS snapshotTitle,
    l.projectId,j.name AS projectName,l.trigger,
    CASE WHEN l.status='completed' AND EXISTS(SELECT 1 ${unresolvedToolRows}l.runId ${unresolvedToolConditions}) THEN 'unknown' ELSE l.status END AS status,
    COALESCE(l.started_at,l.claimed_at) AS runTime,l.started_at AS startedAt,l.finished_at AS finishedAt
  FROM links l LEFT JOIN schedule_plans p ON p.id=l.planId AND p.purpose='formal'
  LEFT JOIN projects j ON j.id=l.projectId
)`;

export function queryScheduleHistory(db:Database.Database,raw:ScheduleHistoryQuery={}):ScheduleHistoryPage{
  const input=scheduleHistoryQuerySchema.parse(raw),filters:string[]=[],params:Record<string,string|number>={};
  if(input.planId===null)filters.push('planId IS NULL');
  else if(input.planId){filters.push('planId=@planId');params.planId=input.planId;}
  if(input.projectId===null)filters.push('projectId IS NULL');
  else if(input.projectId){filters.push('projectId=@projectId');params.projectId=input.projectId;}
  if(input.trigger){filters.push('trigger=@trigger');params.trigger=input.trigger;}
  if(input.status){filters.push('status=@status');params.status=input.status;}
  if(input.from!==undefined){filters.push('runTime>=@from');params.from=input.from;}
  if(input.to!==undefined){filters.push('runTime<@to');params.to=input.to;}
  if(input.query){
    filters.push("(instr(lower(COALESCE(planName,'')),lower(@query))>0 OR instr(lower(snapshotTitle),lower(@query))>0 OR instr(lower(COALESCE(projectName,'')),lower(@query))>0 OR (planId IS NULL AND instr('未发布计划',@query)>0))");
    params.query=input.query;
  }
  const where=filters.length?' WHERE '+filters.join(' AND '):'';
  return db.transaction(()=>{
    const count=db.prepare(`${historyProjection} SELECT COUNT(*) AS total FROM history${where}`);
    const total=((filters.length?count.get(params):count.get()) as {total:number}).total;
    const rows=db.prepare(`${historyProjection} SELECT * FROM history${where} ORDER BY runTime DESC,runId DESC LIMIT @limit OFFSET @offset`).all({...params,limit:input.pageSize,offset:(input.page-1)*input.pageSize}) as ScheduleHistoryRow[];
    return {rows,total,page:input.page,pageSize:input.pageSize};
  })();
}
