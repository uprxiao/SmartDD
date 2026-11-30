import {useEffect,useLayoutEffect,useMemo,useRef,useState,type RefObject} from 'react';
import {observer} from 'mobx-react-lite';
import {ChevronLeft,ChevronRight,Search,X} from 'lucide-react';
import {rpc,events} from '@renderer/lib/ipc';
import {scheduleChangedEvent} from '@shared/events';
import {scheduleHistoryPageSize,scheduleHistoryStates,scheduleHistoryTriggers,type ScheduleHistoryPage,type ScheduleHistoryQuery,type ScheduleHistoryRow} from '@shared/schedule-history';
import type {SchedulePlan} from '@shared/schedule';
import {date,duration,stateName,triggerName} from './presentation';

export type HistorySelection={query:string;plan:string;project:string;trigger:string;status:string;from:string;to:string;page:number;scrollTop:number;scrollLeft:number};
export const emptyHistorySelection=():HistorySelection=>({query:'',plan:'',project:'',trigger:'',status:'',from:'',to:'',page:1,scrollTop:0,scrollLeft:0});
type ProjectOption={id:string;name:string};
const errorText=(e:unknown)=>e instanceof Error?e.message:String(e);

/** Event bursts invalidate one scoped read. Changes of route/query never publish an older result. */
export function useScheduleRead<T>(key:string|null,read:()=>Promise<T>){
  const [result,setResult]=useState<{key:string;value:T}|null>(null),[failure,setFailure]=useState<{key:string;message:string}|null>(null);
  const reader=useRef(read),request=useRef<()=>void>(()=>{});reader.current=read;
  useEffect(()=>{
    setResult(null);setFailure(null);if(key===null)return;
    let alive=true,running=false,dirty=false,timer:ReturnType<typeof setTimeout>|undefined;
    const poll=async()=>{
      timer=undefined;if(!alive)return;if(running){dirty=true;return;}
      running=true;dirty=false;
      try{const value=await reader.current();if(alive){setResult({key,value});setFailure(null);}}
      catch(e){if(alive)setFailure({key,message:errorText(e)});}
      finally{running=false;if(alive&&dirty&&!timer)timer=setTimeout(poll,80);}
    };
    const refresh=()=>{if(!alive)return;if(running){dirty=true;return;}if(!timer)timer=setTimeout(poll,80);};
    request.current=refresh;const off=events.on(scheduleChangedEvent,refresh);void poll();
    return()=>{alive=false;clearTimeout(timer);off();request.current=()=>{};};
  },[key]);
  return {value:result?.key===key?result.value:null,error:failure?.key===key?failure.message:'',refresh:()=>request.current()};
}

export const ScheduleStatus=({status}:{status:ScheduleHistoryRow['status']})=><span className={'schedule-status '+status}><i/>{stateName[status]}</span>;
const day=(value:string,next=false)=>{if(!value)return undefined;const d=new Date(value+'T00:00:00');if(!Number.isFinite(d.getTime()))return undefined;if(next)d.setDate(d.getDate()+1);return d.getTime();};
const scopeValue=(value:string)=>value===''?undefined:value==='none'?null:value;
export const RunHistory=observer(function RunHistory({planId,compact=false,selection,onSelection,plans,projects,scroller,onRun}:{planId:string|null;compact?:boolean;selection:HistorySelection;onSelection:(patch:Partial<HistorySelection>)=>void;plans:readonly SchedulePlan[];projects:readonly ProjectOption[];scroller:RefObject<HTMLElement|null>;onRun:(row:ScheduleHistoryRow,rows:ScheduleHistoryRow[])=>void}){
  const [clock,setClock]=useState(Date.now),restore=useRef(true),tableWrap=useRef<HTMLDivElement>(null);
  const input=useMemo<ScheduleHistoryQuery>(()=>compact?{planId:planId??undefined,pageSize:5}:{planId:planId??scopeValue(selection.plan),projectId:scopeValue(selection.project),query:selection.query||undefined,trigger:selection.trigger as ScheduleHistoryQuery['trigger']||undefined,status:selection.status as ScheduleHistoryQuery['status']||undefined,from:day(selection.from),to:day(selection.to,true),page:selection.page,pageSize:scheduleHistoryPageSize},[compact,planId,selection.plan,selection.project,selection.query,selection.trigger,selection.status,selection.from,selection.to,selection.page]);
  const key=JSON.stringify(input),{value,error}=useScheduleRead<ScheduleHistoryPage>(key,()=>rpc.schedule.history(input));
  const hasLive=!!value?.rows.some(r=>r.startedAt!==null&&r.finishedAt===null&&!['completed','failed','skipped','partial','stopped'].includes(r.status));
  useEffect(()=>{if(!hasLive)return;setClock(Date.now());const timer=setInterval(()=>setClock(Date.now()),1000);return()=>clearInterval(timer);},[hasLive]);
  useLayoutEffect(()=>{if(value&&restore.current&&scroller.current){scroller.current.scrollTop=selection.scrollTop;if(tableWrap.current)tableWrap.current.scrollLeft=selection.scrollLeft;restore.current=false;}},[value,selection.scrollTop,selection.scrollLeft,scroller]);
  const change=(patch:Partial<HistorySelection>,page=1)=>{onSelection({...patch,page,scrollTop:0,scrollLeft:0});if(scroller.current)scroller.current.scrollTop=0;if(tableWrap.current)tableWrap.current.scrollLeft=0;};
  const open=(row:ScheduleHistoryRow)=>{onSelection({scrollTop:scroller.current?.scrollTop??0,scrollLeft:tableWrap.current?.scrollLeft??0});onRun(row,value?.rows??[]);};
  const pages=Math.max(1,Math.ceil((value?.total??0)/scheduleHistoryPageSize));
  const planSuffix=(id:string|null)=>{const p=plans.find(v=>v.id===id);return p&&plans.some(v=>v.id!==p.id&&v.config.title===p.config.title&&v.config.projectId===p.config.projectId)?' · 编号 '+p.id.slice(-6):'';};
  return <section className="schedule-history" aria-label={compact?'最近运行记录':'运行记录'}>
    {!compact&&<div className="schedule-filter schedule-history-filters">
      <label className="schedule-history-search"><Search size={15}/><input aria-label="搜索运行记录" placeholder="搜索计划或项目" value={selection.query} maxLength={240} onChange={e=>change({query:e.target.value})}/></label>
      {!planId&&<select aria-label="按计划筛选" value={selection.plan} onChange={e=>change({plan:e.target.value})}><option value="">全部计划</option><option value="none">未发布计划</option>{plans.map(p=><option key={p.id} value={p.id}>{p.config.title}{p.archived?'（已删除）':''} · {projects.find(x=>x.id===p.config.projectId)?.name??(p.config.projectId?'原项目不可用':'未关联项目')}{planSuffix(p.id)}</option>)}</select>}
      <select aria-label="按项目筛选" value={selection.project} onChange={e=>change({project:e.target.value})}><option value="">全部项目</option><option value="none">未关联项目</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
      <select aria-label="按运行类型筛选" value={selection.trigger} onChange={e=>change({trigger:e.target.value})}><option value="">全部运行类型</option>{scheduleHistoryTriggers.map(t=><option key={t} value={t}>{triggerName[t]}</option>)}</select>
      <select aria-label="按状态筛选" value={selection.status} onChange={e=>change({status:e.target.value})}><option value="">全部状态</option>{scheduleHistoryStates.map(s=><option key={s} value={s}>{stateName[s]}</option>)}</select>
      <label className="schedule-history-date">开始日期<input aria-label="开始日期" type="date" value={selection.from} onChange={e=>change({from:e.target.value})}/></label>
      <label className="schedule-history-date">结束日期<input aria-label="结束日期" type="date" value={selection.to} onChange={e=>change({to:e.target.value})}/></label>
      <button className="schedule-clear-filters" onClick={()=>change(emptyHistorySelection())}><X size={14}/>清空筛选</button>
    </div>}
    {error?<div className="schedule-error" role="alert">{error}</div>:!value?<p className="schedule-history-loading" role="status">读取运行记录…</p>:<>
      <div className="schedule-history-table-wrap" ref={tableWrap}><table className="schedule-history-table"><thead><tr><th>执行时间</th><th>计划名称</th><th>运行类型</th><th>状态</th><th>耗时</th><th><span className="schedule-sr-only">操作</span></th></tr></thead><tbody>{value.rows.map(r=><tr key={r.runId} tabIndex={0} onClick={()=>open(r)} onKeyDown={e=>{if(e.target===e.currentTarget&&e.key==='Enter')open(r);}}>
        <td>{date(r.runTime)}</td><td><span className="schedule-history-title" title={r.planName??r.snapshotTitle}>{r.planId?(r.planName??'原计划不可用'):'未发布计划'}</span>{(!r.planId||r.snapshotTitle!==r.planName)&&<small title={r.snapshotTitle}>{r.snapshotTitle||'未命名计划'}</small>}<small>{r.projectId?(r.projectName??'原项目不可用'):'未关联项目'}{planSuffix(r.planId)}</small></td>
        <td><span className={'schedule-trigger '+r.trigger}>{triggerName[r.trigger]}</span></td><td><ScheduleStatus status={r.status}/></td><td>{r.startedAt!==null&&r.finishedAt===null&&['completed','failed','skipped','partial','stopped'].includes(r.status)?'—':duration(r.startedAt,r.finishedAt,clock)}</td><td><button onClick={e=>{e.stopPropagation();open(r);}} aria-label={compact?'查看运行记录 ›':`查看运行记录：${r.snapshotTitle||'未命名计划'} · ${triggerName[r.trigger]} · ${date(r.runTime)}`}>查看记录 <ChevronRight size={14}/></button></td>
      </tr>)}</tbody></table></div>
      {!value.rows.length&&<p className="schedule-empty">暂无匹配运行记录</p>}
      {!compact&&<footer className="schedule-history-paging"><small>共 {value.total} 条 · 每页 {value.pageSize} 条 · 最近执行优先</small><button disabled={selection.page<=1} onClick={()=>change({},selection.page-1)}><ChevronLeft size={14}/>上一页</button><span>第 {selection.page} / {pages} 页</span><button disabled={selection.page>=pages} onClick={()=>change({},selection.page+1)}>下一页<ChevronRight size={14}/></button></footer>}
    </>}
  </section>;
});
