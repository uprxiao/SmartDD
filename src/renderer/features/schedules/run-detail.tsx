import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {ArrowLeft} from 'lucide-react';
import {rpc} from '@renderer/lib/ipc';
import {navigation} from '@renderer/core/navigation';
import {ScheduledReply} from '@renderer/features/agent-tasks/agent-task-view';
import {panelsFor} from '@renderer/features/agent-tasks/workspace-panels-store';
import type {ScheduleConfig,ScheduleRun,SchedulePlan} from '@shared/schedule';
import {date,duration,effortName,stateName,reasonName,tierName,triggerName,workspaceName,destinationName} from './presentation';
import {renderPromptMarkdown} from './prompt-markdown';

export const fixedScheduleLabel='WillYou 内置定时任务';
export type RunDetail=Awaited<ReturnType<typeof rpc.schedule.run>>;
export type NameResolver=(id:string)=>string;

export function SchedulePromptRead({value,onEdit}:{value:string;onEdit?:()=>void}){
  const [expanded,setExpanded]=useState(false),[overflow,setOverflow]=useState(false),container=useRef<HTMLDivElement>(null);
  const html=useMemo(()=>renderPromptMarkdown(value),[value]);
  useEffect(()=>{setExpanded(false);},[value]);
  useEffect(()=>{const el=container.current;if(!el||expanded)return;const check=()=>setOverflow(el.scrollHeight>el.clientHeight+1);check();if(typeof ResizeObserver==='undefined')return;const observer=new ResizeObserver(check);observer.observe(el);return()=>observer.disconnect();},[value,expanded]);
  return <div className="schedule-prompt-read"><div ref={container} className={'schedule-markdown-preview schedule-prompt-markdown '+(expanded?'expanded':'')} role="region" aria-label="提示词 Markdown">{value.trim()?<div dangerouslySetInnerHTML={{__html:html}}/>:<span>暂无提示词内容</span>}</div><div className="schedule-prompt-read-actions">{(overflow||value.length>420||value.split('\n').length>8||expanded)&&<button aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?'收起提示词':'展开提示词'}</button>}{onEdit&&<button onClick={onEdit}>编辑提示词</button>}</div></div>;
}

export function RunDetailHeader({run,title,plan,onPlan,onBack,backLabel='返回运行记录',profileName,actions,independent=false}:{run:ScheduleRun;title:string;plan?:SchedulePlan;onPlan?:()=>void;onBack:()=>void;backLabel?:string;profileName:NameResolver;actions?:ReactNode;independent?:boolean}){
  const live=run.startedAt!==null&&run.finishedAt===null&&['claimed','preparing','dispatching','running','waiting','unknown'].includes(run.status);
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{if(!live)return;setNow(Date.now());const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer);},[live]);
  const actual=run.actualConfig,model=actual?.model??run.snapshot.config.model??'执行器默认模型',profile=actual?.profileName??profileName(actual?.profileId??run.snapshot.config.profileId);
  return <><button className="schedule-back" onClick={onBack}><ArrowLeft size={15}/><span className="schedule-back-title" title={plan?.config.title??title}>{backLabel}</span></button>
    <div className="schedule-heading schedule-run-heading"><div><h1 title={title}>{title}</h1><p>{run.trigger==='trial'&&independent?'独立试运行':triggerName[run.trigger]} · {stateName[run.status]} · {profile} · {model}{actual?.providerName?' · '+actual.providerName:''}{actual?.effort?' · '+effortName(actual.effort):''}</p><small>{date(run.startedAt??run.claimedAt)}{run.startedAt!==null&&(live||run.finishedAt!==null)?' · '+duration(run.startedAt,run.finishedAt,now):''}{!actual?' · 模型为计划配置，实际执行尚未确认':''}</small></div><div>{onPlan&&<button onClick={onPlan}>返回所属计划</button>}{actions}</div></div>
    <div className="schedule-run-association"><span>所属计划：{plan?.config.title??(onPlan?'原计划（已保留）':'未发布计划')}</span><span>运行类型：{triggerName[run.trigger]}</span></div>
  </>;
}

export function ScheduleRunBody({detail,config=detail.run.snapshot.config,revisionLabel='计划修订',revision=detail.run.revision,profileName,processExtra,showResult=true,promptLabel}:{detail:RunDetail;config?:ScheduleConfig;revisionLabel?:string;revision?:number;profileName:NameResolver;processExtra?:ReactNode;showResult?:boolean;promptLabel?:string}){
  const run=detail.run,report=detail.report, [tab,setTab]=useState<'result'|'process'|null>(null);
  const resultTab=tab??(run.status==='completed'||report&&['partial','failed','stopped','unknown','skipped'].includes(run.status)?'result':'process');
  return <>
    {detail.missingTarget&&<p className="schedule-error">原任务或回合已不可用；以下仅为仍存在的运行记录。</p>}
    {detail.historicalUnverified&&<div className="schedule-card"><strong>历史运行核对</strong><p>原记录在部分工具结束前标记为完成。下方为核对到的真实工具回执；不能据此补造当时未收到的最终回复。</p></div>}
    <nav className="schedule-run-tabs" aria-label="运行详情"><button className={resultTab==='result'?'selected':''} aria-pressed={resultTab==='result'} onClick={()=>setTab('result')}>运行结果</button><button className={resultTab==='process'?'selected':''} aria-pressed={resultTab==='process'} onClick={()=>setTab('process')}>执行过程</button></nav>
    {run.reason&&<div className="schedule-wb-notice warning" role="status">{reasonName(run.reason)}</div>}
    {report&&(report.total>0||report.incomplete)&&<section className="schedule-card schedule-tool-report" aria-label="执行回执汇总"><strong>执行回执汇总</strong><p>{report.succeeded} 成功 · {report.failed} 失败 · {report.unconfirmed} 待核对 · {report.running} 执行中{report.daemon?` · ${report.daemon} 常驻`:''}</p><small>同一原始调用的宿主重试合并展示最近结果；不同原始调用分别展示，不代表全部任务目标已达成。</small><div className="schedule-tool-report-list">{report.entries.map(row=><div key={row.itemId} className="schedule-tool-report-row"><span title={row.label}>{row.label}</span><span className={row.outcome==='failed'?'schedule-error':''}>{({succeeded:'成功',failed:'失败',unconfirmed:'待核对',running:'执行中',daemon:'常驻'} as const)[row.outcome]}{row.exitCode!==null?` · 退出码 ${row.exitCode}`:''}{row.attempts>1?` · ${row.attempts} 次操作`:''}</span>{row.reason&&<small>{row.reason}</small>}</div>)}</div>{report.incomplete&&<small>完整回执请查看执行过程或原任务。</small>}</section>}
    {resultTab==='result'?(showResult&&<>{detail.result?<article className="schedule-card"><ScheduledReply taskId={detail.result.taskId} itemId={detail.result.itemId} archived={!!detail.target?.archived||!detail.target} text={typeof detail.result.payload?.text==='string'?detail.result.payload.text:JSON.stringify(detail.result.payload??'')}/></article>:<div className="schedule-card"><strong>暂无最终回复</strong><p>{run.status==='completed'?'本次运行没有可读取的最终父回合回复。':'本次运行尚无确认的最终结果，已知内容请查看执行过程。'}</p></div>}
      <section className="schedule-card"><strong>成果文件</strong>{detail.changes.length===0?<p>没有可读取的本次文件改动记录。</p>:detail.changes.map(c=><div className="schedule-output-files" key={c.turnId}>{c.files.map(file=><p key={file} title={file}>{file}</p>)}{c.status!=='complete'&&<small>{c.reason??'本轮文件差异尚未完整确认'}</small>}{c.total===0&&c.status==='complete'&&<small>本轮没有文件改动</small>}{c.total>0&&<button onClick={()=>{const panel=panelsFor({kind:'task',taskId:c.taskId});panel.diffTurn=c.turnId;panel.open('diff');navigation.openAgentTask(c.taskId,c.archived,{turnId:c.turnId});}}>查看本轮 {c.total} 个文件改动</button>}</div>)}</section></>):<>
      <div className="schedule-card"><strong>{promptLabel??(run.turnId?'本次运行提示词':'计划提示词快照（尚无确认的任务输入）')}</strong><SchedulePromptRead value={config.prompt}/></div>
      {processExtra}{detail.items.length===0?<p>尚无可读取的实际执行记录。</p>:detail.items.map(i=><details key={i.itemId} className="schedule-item"><summary>{i.type} · {i.terminal??'执行中'}{run.status!=='completed'?' · 非最终结果':''}</summary><pre>{JSON.stringify(i.payload,null,2)}</pre></details>)}{detail.hasMore&&<p>本次运行记录较多，完整内容可进入原任务查看对应回合。</p>}
    </>}
    <details className="schedule-card"><summary>本次运行配置</summary><dl>
      <dt>{revisionLabel}</dt><dd>{revision}</dd><dt>触发来源</dt><dd>{triggerName[run.trigger]}</dd><dt>调度入口</dt><dd>{fixedScheduleLabel}</dd>
      <dt>计划时间</dt><dd>{date(run.due)}</dd><dt>实际开始</dt><dd>{date(run.startedAt)}</dd><dt>结束</dt><dd>{date(run.finishedAt)}</dd><dt>尝试次数</dt><dd>{run.attempts}</dd>
      <dt>智能体</dt><dd>{run.actualConfig?.profileName??profileName(run.actualConfig?.profileId??config.profileId)}</dd><dt>供应商</dt><dd>{run.actualConfig?.providerName??'未记录／订阅'}</dd><dt>模型</dt><dd>{run.actualConfig?.model??config.model??'执行器默认'}</dd><dt>推理强度</dt><dd>{effortName(run.actualConfig?.effort??config.effort)}</dd>
      <dt>权限</dt><dd>{tierName(run.actualConfig?.tier??config.tier)}</dd><dt>委派</dt><dd>{(run.actualConfig?.delegation??config.delegation)?'多 Agent':'单 Agent'}</dd><dt>工作区</dt><dd>{workspaceName(run.snapshot.config.workspace)}</dd><dt>任务去向</dt><dd>{destinationName(run.snapshot.config.destination)}</dd>
      <dt>实际目录</dt><dd>{run.actualConfig?.cwd??'尚未受理'}</dd>{detail.workspace&&<><dt>工作树</dt><dd>{detail.workspace.path}</dd><dt>基准引用</dt><dd>{detail.workspace.baseRef} · {detail.workspace.baseCommit}</dd><dt>分支</dt><dd>{detail.workspace.branch}</dd></>}
      <dt>实际任务</dt><dd>{run.turnId?run.taskId:'尚未受理'}</dd><dt>回合</dt><dd>{run.turnId??'尚未受理'}</dd><dt>输入</dt><dd>{run.turnId?run.inputId:'尚未受理'}</dd>
      <dt>提示词快照</dt><dd><SchedulePromptRead value={config.prompt}/></dd>
    </dl></details>
  </>;
}
