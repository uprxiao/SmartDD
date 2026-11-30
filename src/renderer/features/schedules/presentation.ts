import type {Schedule,SchedulePlan,ScheduleRunState} from '@shared/schedule';
import type {ScheduleWorkbenchDraft} from '@shared/schedule-workbench';

export const stateName:Record<ScheduleRunState,string>={claimed:'待派发',preparing:'准备中',dispatching:'待受理',running:'运行中',waiting:'等待处理',unknown:'待核对',completed:'已完成',partial:'部分成功',failed:'失败',skipped:'已跳过',stopped:'已停止'};
const dateFormat=new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export const date=(value:number|null|undefined)=>value==null?'—':dateFormat.format(value);
export const triggerName={scheduled:'定时执行',manual:'立即运行',trial:'试运行',optimization:'AI 优化'};
const label=(values:Record<string,string>,value:string,fallback:string)=>values[value]??fallback;
export function reasonName(value:string){return label({plan_busy:'前次运行尚未结束',task_busy:'关联任务正在运行',missed_grace:'已超过补跑宽限期',plan_changed_before_accept:'派发前计划配置已变化',user_stop_requested:'用户请求停止',retry_before_submit:'提交前重试',tier_changed:'执行器权限档位已变化',profile_unavailable:'智能体不可用',profile_changed:'智能体或供应商配置已变化'},value,value);}
export const tierName=(value:string)=>label({ask:'请求批准',auto:'帮我批准',full:'完全访问'},value,'执行器配置');
export const workspaceName=(value:string)=>label({directory:'使用现有目录', 'plan-worktree':'每个计划使用独立工作树','run-worktree':'每次运行创建工作树'},value,'未记录');
export const destinationName=(value:string)=>label({new:'每次新建任务',reuse:'持续复用任务',existing:'指定已有任务'},value,'未记录');
export const effortName=(value?:string|null)=>value?label({minimal:'极低',low:'低',medium:'中等',high:'高',xhigh:'更高',max:'最高',ultra:'极高',none:'不使用推理',auto:'自动'},value,'由执行器配置'):'执行器默认';
export const frequency=(s:Schedule)=>s.type==='interval'?`每 ${s.minutes} 分钟`:s.type==='cron'?`Cron · ${s.cron}`:s.type==='once'?`${s.date} ${s.time}`:s.type==='weekly'?`每周 ${s.days.map(n=>'日一二三四五六'[n]).join('、')} ${s.time}`:s.type==='monthly'?`每月 ${s.monthDay==='last'?'最后一天':s.monthDay+' 日'} ${s.time}`:`${s.type==='workdays'?'工作日':'每天'} ${s.time}`;
export const planState=(p:SchedulePlan)=>p.archived?'已删除':p.repair?'需修正':p.ended?'已结束':p.enabled?'已启用':'已暂停';

export function duration(startedAt:number|null,finishedAt:number|null,now=Date.now()){
  if(startedAt==null)return '—';
  const seconds=Math.max(0,Math.floor(((finishedAt??now)-startedAt)/1000)),hours=Math.floor(seconds/3600),minutes=Math.floor(seconds%3600/60);
  const value=[hours?`${hours} 小时`:'',minutes?`${minutes} 分`:'',seconds%60||!hours&&!minutes?`${seconds%60} 秒`:''].filter(Boolean).join(' ');
  return finishedAt==null?value+'（进行中）':value;
}
export const associatedPlanId=(draft:ScheduleWorkbenchDraft)=>draft.publishedPlanId??draft.basePlanId;
export function draftStatus(draft:ScheduleWorkbenchDraft,plans:readonly SchedulePlan[]){
  if(draft.publishedPlanId)return 'published';
  if(draft.basePlanId&&!plans.some(p=>p.id===draft.basePlanId&&!p.archived&&p.revision===draft.baseRevision))return 'stale';
  return 'editing';
}
export const draftStatusName={published:'已发布的历史版本',stale:'基于旧版本的草稿',editing:'正在编辑的草稿'};
