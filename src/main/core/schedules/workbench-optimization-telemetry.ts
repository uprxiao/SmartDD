import type {AgentStore} from '../agent/agent-store';
import type {LiveListener} from '../agent/agent-run-service';
import type {ScheduleRun} from '@shared/schedule';
import {scheduleOptimizationMetricsSchema,type ScheduleOptimizationMetrics,type ScheduleOptimizationProgress} from '@shared/schedule-workbench';
import type {ScheduleStore} from './store';

const EVENT='schedule.optimization.metrics';
const PREVIEW_LIMIT=16_000;
type Active={occurrenceId:string;metrics:ScheduleOptimizationMetrics|null;preview:string;previewTruncated:boolean;terminal:boolean};
const timestamp=(value:string|null|undefined)=>{const n=value?Date.parse(value):NaN;return Number.isFinite(n)?n:null;};
const metric=(value:unknown)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?value:undefined;
const record=(value:unknown)=>value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
function nativeMetrics(payload:unknown):Partial<ScheduleOptimizationMetrics>{
  const source=record(payload),usage=record(source.usage);
  const values={sdkDurationMs:metric(source.duration_ms),sdkApiDurationMs:metric(source.duration_api_ms),sdkTtftMs:metric(source.ttft_ms),sdkTtftStreamMs:metric(source.ttft_stream_ms),sdkTimeToRequestMs:metric(source.time_to_request_ms),inputTokens:metric(usage.input_tokens),outputTokens:metric(usage.output_tokens),cacheReadInputTokens:metric(usage.cache_read_input_tokens),cacheCreationInputTokens:metric(usage.cache_creation_input_tokens)};
  return Object.fromEntries(Object.entries(values).filter(([,v])=>v!==undefined));
}

/** Schedule-local observer of existing driver events. Never changes the Agent runtime,
 * persists only measurements (not incomplete text), and never buffers ordinary task output. */
export class WorkbenchOptimizationTelemetry{
  private readonly tasks=new Map<string,Active>();
  constructor(private readonly ledger:ScheduleStore,private readonly agent:AgentStore,private readonly changed:()=>void){}
  watch(run:ScheduleRun){
    if(run.trigger!=='optimization'||!run.taskId||run.finishedAt!==null||this.tasks.get(run.taskId)?.occurrenceId===run.id)return;
    this.tasks.set(run.taskId,{occurrenceId:run.id,metrics:null,preview:'',previewTruncated:false,terminal:false});
  }
  release(run:ScheduleRun){
    if(run.taskId&&this.tasks.get(run.taskId)?.occurrenceId===run.id)this.tasks.delete(run.taskId);
  }
  clear(){this.tasks.clear();}
  private persist(taskId:string,state:Active){
    if(!state.metrics)return;
    this.agent.tx(emit=>emit(taskId,EVENT,{occurrenceId:state.occurrenceId,metrics:state.metrics}));
    this.changed();
  }
  observe:LiveListener=({taskId,runId,event})=>{
    const state=this.tasks.get(taskId);if(!state||state.terminal)return;
    const delta=event.type==='message.delta'&&!!event.text;
    const result=event.type==='native'&&event.name==='result'&&!record(event.payload).parent_tool_use_id&&!record(event.payload).parentToolUseId;
    const terminal=event.type==='turn.completed'||event.type==='exit';
    if(!delta&&!result&&!terminal)return;
    try{
      if(!state.metrics){
        const run=this.ledger.run(state.occurrenceId),turn=run?.turnId&&this.agent.inputForTurn(run.turnId);
        if(!run||run.trigger!=='optimization'||run.taskId!==taskId||run.finishedAt!==null||!turn||turn.task_id!==taskId||turn.run_id!==runId)return;
        state.metrics={agentRunId:runId};
      }
      if(state.metrics.agentRunId!==runId)return;
      if(delta&&event.type==='message.delta'){
        const now=Date.now(),first=state.metrics.firstTextAt===undefined;
        state.metrics={...state.metrics,firstTextAt:state.metrics.firstTextAt??now,lastTextAt:now,streamedCharacters:(state.metrics.streamedCharacters??0)+event.text.length};
        if(!state.previewTruncated){
          const available=PREVIEW_LIMIT-state.preview.length;
          let end=Math.min(event.text.length,available);
          if(end>0&&end<event.text.length&&/[\uD800-\uDBFF]/.test(event.text[end-1])&&/[\uDC00-\uDFFF]/.test(event.text[end]))end--;
          state.preview+=event.text.slice(0,end);state.previewTruncated=end<event.text.length;
        }
        if(first)this.persist(taskId,state);
      }else if(result&&event.type==='native'){
        state.metrics={...state.metrics,...nativeMetrics(event.payload)};
        state.terminal=true;this.persist(taskId,state);
      }else if(terminal){state.terminal=true;this.persist(taskId,state);}
    }catch(error){/* Metrics must never alter actual dispatch or final result. */console.warn('[schedule] optimization metrics unavailable',error instanceof Error?error.name:'Error');}
  };
  read(run:ScheduleRun):ScheduleOptimizationProgress|null{
    if(run.trigger!=='optimization')return null;
    const turn=run.turnId?this.agent.inputForTurn(run.turnId):undefined;
    const state=run.taskId&&this.tasks.get(run.taskId);
    const active=state&&state.occurrenceId===run.id?state:undefined;
    let metrics=active?.metrics??null;
    if(!metrics&&run.taskId){
      const row=this.ledger.db.prepare("SELECT payload FROM agent_events WHERE task_id=? AND event_type=? AND json_extract(payload,'$.occurrenceId')=? ORDER BY seq DESC LIMIT 1").get(run.taskId,EVENT,run.id) as {payload:string}|undefined;
      if(row)try{const parsed=scheduleOptimizationMetricsSchema.safeParse(JSON.parse(row.payload).metrics);if(parsed.success&&parsed.data.agentRunId===turn?.run_id)metrics=parsed.data;}catch{/* Older rows may not contain measurements. */}
    }
    return{turnStartedAt:timestamp(turn?.started_at),turnEndedAt:timestamp(turn?.ended_at),metrics:metrics?{...metrics}:null,preview:run.finishedAt===null?active?.preview??'':'',previewTruncated:run.finishedAt===null&&!!active?.previewTruncated};
  }
}
