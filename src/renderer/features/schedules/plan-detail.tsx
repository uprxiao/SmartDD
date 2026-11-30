import {useEffect,useRef,useState,type ReactNode} from 'react';
import {ArrowLeft,Edit2,MoreHorizontal,Pause,Play,Trash2,ChevronRight,CalendarClock,ShieldCheck,Clock} from 'lucide-react';
import {scheduleGraceOptions,type SchedulePlan} from '@shared/schedule';
import type {SchedulePlanVerification} from '@shared/schedule-history';
import {useProject} from '@renderer/lib/hooks/useProjects';
import {date,destinationName,effortName,frequency,planState,stateName,reasonName,tierName,workspaceName} from './presentation';
import {fixedScheduleLabel,SchedulePromptRead,type NameResolver} from './run-detail';

export const planTabs=[['overview','概览'],['history','运行记录'],['config','计划配置'],['drafts','草稿与优化']] as const;
export type PlanTab=typeof planTabs[number][0];
type PlanWithRecent=SchedulePlan&{recent?:{id:string;status:string;claimedAt:number;summary:string|null}|null};

export function PlanHeader({plan,projectName,tab,onTab,onBack,onEdit,onTrial,onRun,onToggle,onDelete}:{plan:SchedulePlan;projectName:string;tab:PlanTab;onTab:(v:PlanTab)=>void;onBack:()=>void;onEdit:()=>void;onTrial:()=>void;onRun:()=>void;onToggle:()=>void;onDelete:()=>void}){
  const [menu,setMenu]=useState(false),root=useRef<HTMLDivElement>(null),button=useRef<HTMLButtonElement>(null);
  useEffect(()=>setMenu(false),[tab]);
  useEffect(()=>{if(!menu)return;const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setMenu(false);};const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){setMenu(false);button.current?.focus();}};document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};},[menu]);
  const handle=(fn:()=>void)=>{setMenu(false);fn();};
  return <><button className="schedule-back" onClick={onBack}><ArrowLeft size={15}/>全部计划</button>
    <div className="schedule-heading schedule-plan-heading"><div><div className="schedule-plan-title"><h1 title={plan.config.title}>{plan.config.title}</h1><span className={'schedule-plan-state '+(plan.enabled&&!plan.archived&&!plan.repair&&!plan.ended?'enabled':'')}><i/>{planState(plan)}</span></div><p>{frequency(plan.schedule)} · {projectName} · 下次执行：{date(plan.nextDue)}</p></div>
      {!plan.archived&&<div><button onClick={onEdit}><Edit2 size={15}/>编辑</button><button disabled={!!plan.repair} onClick={onTrial}><Play size={15}/>试运行</button><button className="schedule-primary" disabled={!!plan.repair} onClick={onRun}><Play size={15}/>立即运行</button><div className="schedule-more" ref={root}><button ref={button} aria-label="更多操作" aria-expanded={menu} aria-haspopup="menu" onClick={()=>setMenu(v=>!v)}><MoreHorizontal size={19}/></button>{menu&&<div role="menu" className="schedule-more-menu">{!plan.ended&&!plan.repair&&<button role="menuitem" onClick={()=>handle(onToggle)}>{plan.enabled?<Pause size={15}/>:<Play size={15}/>} {plan.enabled?'暂停':'启用'}计划</button>}<button role="menuitem" className="schedule-menu-danger" onClick={()=>handle(onDelete)}><Trash2 size={15}/>删除计划</button></div>}</div></div>}
    </div>
    <nav className="schedule-run-tabs schedule-plan-tabs" role="tablist" aria-label="计划详情">{planTabs.map(([id,label])=><button role="tab" key={id} aria-selected={tab===id} className={tab===id?'selected':''} onClick={()=>onTab(id)}>{label}</button>)}</nav>
  </>;
}

export function PlanOverview({plan,verification,loading,onHistory,onVerifiedRun,history}:{plan:PlanWithRecent;verification:SchedulePlanVerification|null;loading:boolean;onHistory:()=>void;onVerifiedRun:(id:string)=>void;history:ReactNode}){
  return <><div className="schedule-plan-overview-grid">
    <section className="schedule-card schedule-overview-tile"><span><Clock size={16}/>最近正式执行</span><strong>{plan.recent?stateName[plan.recent.status as keyof typeof stateName]??plan.recent.status:'尚未运行'}</strong>{plan.recent?<><small>{date(plan.recent.claimedAt)}</small><small className="schedule-summary" title={plan.recent.summary??undefined}>{plan.recent.summary?reasonName(plan.recent.summary):'—'}</small></>:<small>试运行不计入正式执行统计</small>}</section>
    <section className="schedule-card schedule-overview-tile"><span><CalendarClock size={16}/>下次执行</span><strong>{date(plan.nextDue)}</strong><small>{frequency(plan.schedule)} · {plan.zone||'本机时区'}</small></section>
    <section className="schedule-card schedule-overview-tile"><span><ShieldCheck size={16}/>当前版本 · v{plan.revision}</span><strong className={verification?'schedule-verified':undefined}>{loading?'正在核对试运行…':verification?'已验证无人值守':'未验证无人值守'}</strong>{verification?<><small>{date(verification.verifiedAt)} · 通过不保证未来无需人工</small><button onClick={()=>onVerifiedRun(verification.runId)}>查看验证记录 <ChevronRight size={13}/></button></>:<small>仅匹配当前配置且无人工干预的完整试运行有效。</small>}</section>
  </div><div className="schedule-history-heading"><h2>最近运行记录</h2><button onClick={onHistory}>查看全部 <ChevronRight size={15}/></button></div>{history}</>;
}

export function PlanConfiguration({plan,projectName,profileName,providerName,onEdit}:{plan:SchedulePlan;projectName:string;profileName:NameResolver;providerName:(id:string)=>string|undefined;onEdit?:()=>void}){
  const c=plan.config,{data:project}=useProject(c.projectId);
  const directory=c.cwd??project?.dirs.find(d=>d.id===c.dirId)?.path??(c.dirId?'原项目目录':'自动分配目录');
  return <div className="schedule-plan-config-grid">
    <section className="schedule-card schedule-plan-config"><strong>计划配置</strong><dl>
      <dt>正式调度入口</dt><dd>{fixedScheduleLabel}</dd><dt>所属项目</dt><dd>{projectName}</dd><dt>执行频率</dt><dd>{frequency(plan.schedule)}</dd><dt>下次执行</dt><dd>{date(plan.nextDue)}</dd><dt>时区</dt><dd>{plan.schedule.zone||'跟随本机'}{!plan.schedule.zone&&plan.zone?`（${plan.zone}）`:''}</dd><dt>宽限期</dt><dd>{scheduleGraceOptions.find(([value])=>value===plan.grace)?.[1]??`${plan.grace} 分钟`}</dd>
      <dt>智能体</dt><dd>{profileName(c.profileId)}{providerName(c.profileId)?' · '+providerName(c.profileId):''}</dd><dt>模型</dt><dd>{c.model??'执行器默认模型'}</dd><dt>推理强度</dt><dd>{effortName(c.effort)}</dd><dt>权限</dt><dd>{tierName(c.tier)}</dd><dt>运行方式</dt><dd>{c.delegation?'多 Agent':'单 Agent'}</dd>
      <dt>任务去向</dt><dd>{destinationName(c.destination)}{plan.boundTask&&<small>关联任务：{plan.boundTask}</small>}</dd><dt>工作区</dt><dd>{workspaceName(c.workspace)}{c.baseRef&&<small>基准引用：{c.baseRef}</small>}</dd><dt>工作目录</dt><dd>{directory}</dd><dt>Git 失败自动重试</dt><dd>{c.retrySafeGit?'已启用 · 最多 2 次（间隔 1 分钟）':'未启用'}</dd><dt>完成时通知</dt><dd>{c.notifyCompleted?'已开启':'已关闭'}</dd>
    </dl></section>
    <section className="schedule-card schedule-plan-prompt"><strong>提示词</strong><SchedulePromptRead value={c.prompt} onEdit={onEdit}/></section>
  </div>;
}
