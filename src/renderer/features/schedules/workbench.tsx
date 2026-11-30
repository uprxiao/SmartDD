import {useEffect,useRef,useState,type ReactNode} from 'react';
import {ArrowLeft,Check,ChevronRight,FileText,GitBranch,Play,Sparkles} from 'lucide-react';
import {rpc,events} from '@renderer/lib/ipc';
import {navigation} from '@renderer/core/navigation';
import {RequestFormView} from '@renderer/features/agent-tasks/agent-task-view';
import {requestForm} from '@renderer/features/agent-tasks/agent-timeline';
import {agentTaskLiveEvent,scheduleChangedEvent} from '@shared/events';
import {AgentModelPicker,type PickerProfile} from '@renderer/features/agent-tasks/agent-model-picker';
import {optimizationMarkdownPreview} from './optimization-preview';
import type {ScheduleWorkbenchDraft,ScheduleWorkbenchRun,ScheduleTrialEnvironment,ScheduleOptimizationCandidate,ScheduleOptimizationSelection} from '@shared/schedule-workbench';
import type {ScheduleRunState,SchedulePlan} from '@shared/schedule';
import {RunDetailHeader,SchedulePromptRead,ScheduleRunBody,fixedScheduleLabel,type NameResolver} from './run-detail';
import {associatedPlanId,draftStatus,draftStatusName,date,destinationName,effortName,frequency,stateName,tierName,workspaceName} from './presentation';

export {fixedScheduleLabel};
export const workbenchStates=stateName;
export const workbenchActive=(s:ScheduleRunState)=>['claimed','preparing','dispatching','running','waiting','unknown'].includes(s);
export const workbenchStoppable=(s:ScheduleRunState)=>workbenchActive(s)&&s!=='unknown';
const errorText=(e:unknown)=>e instanceof Error?e.message:String(e);
export type WorkbenchDetail=Awaited<ReturnType<typeof rpc.schedule.workbenchDetail>>;
export type WorkbenchList=Awaited<ReturnType<typeof rpc.schedule.listWorkbench>>;

/** One active read per view. Driver events may arrive faster than the IPC response. */
export function useWorkbenchDetail(runId:string|null){
  const [detail,setDetail]=useState<WorkbenchDetail|null>(null),[error,setError]=useState('');
  const request=useRef<()=>void>(()=>{});
  useEffect(()=>{
    setDetail(null);setError('');if(!runId)return;
    let alive=true,reading=false,dirty=false,queued:ReturnType<typeof setTimeout>|undefined;
    let liveScope:{taskId:string;agentRunId?:string}|null=null;
    const read=async()=>{
      queued=undefined;
      if(!alive)return;if(reading){dirty=true;return;}reading=true;dirty=false;
      try{const next=await rpc.schedule.workbenchDetail(runId);if(alive){liveScope=next.record.kind==='optimization'&&next.detail.run.taskId&&workbenchActive(next.detail.run.status)?{taskId:next.detail.run.taskId,agentRunId:next.optimizationProgress?.metrics?.agentRunId}:null;setDetail(next);setError('');}}
      catch(e){if(alive)setError(errorText(e));}
      finally{reading=false;if(alive&&dirty){clearTimeout(queued);queued=setTimeout(read,120);}}
    };
    const enqueue=(delay:number)=>{if(!alive)return;if(reading){dirty=true;return;}if(!queued)queued=setTimeout(read,delay);};
    const refresh=()=>enqueue(80);
    request.current=refresh;
    const unsubscribe=events.on(scheduleChangedEvent,refresh);
    // Reuse the existing coalesced stream as an invalidation signal. The scheduling
    // snapshot supplies a bounded cumulative preview even when the pane attaches late.
    const offLive=events.on(agentTaskLiveEvent,frame=>{if(liveScope&&frame?.taskId===liveScope.taskId&&frame.commandRevision===undefined&&(!liveScope.agentRunId||frame.runId===liveScope.agentRunId))enqueue(180);});
    void read();
    return()=>{alive=false;clearTimeout(queued);unsubscribe();offLive();request.current=()=>{};};
  },[runId]);
  return {detail:detail?.record.runId===runId?detail:null,error,refresh:()=>request.current()};
}

function OptimizationComparison({original,candidate}:{original:string;candidate:ScheduleOptimizationCandidate}){
  const [view,setView]=useState<'compare'|'original'|'candidate'>('compare');
  return <>
    <div className="schedule-wb-compare-head"><strong>优化建议</strong><div className="schedule-wb-segments" aria-label="比较方式">{([['compare','对比'],['original','原文'],['candidate','优化后']] as const).map(([id,label])=><button key={id} type="button" aria-pressed={view===id} onClick={()=>setView(id)}>{label}</button>)}</div></div>
    <div className="schedule-wb-compare">
      {view!=='candidate'&&<section className="schedule-wb-doc"><header>原提示词</header><pre aria-label="原提示词内容">{original}</pre></section>}
      {view!=='original'&&<section className="schedule-wb-doc"><header><Sparkles size={14}/>优化后的 Markdown</header><pre aria-label="优化后的提示词内容">{candidate.prompt}</pre></section>}
    </div>
    <section className="schedule-wb-changes"><strong>本次优化</strong>{candidate.changes.length?<ul>{candidate.changes.map((change,i)=><li key={i}>{change}</li>)}</ul>:<p>未返回具体修改点，请核对优化后的文本。</p>}</section>
  </>;
}
const seconds=(ms:number)=>`${(Math.max(0,ms)/1000).toFixed(1)} 秒`;
function useOptimizationClock(active:boolean){
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{if(!active)return;setNow(Date.now());const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer);},[active]);
  return now;
}
function OptimizationPerformance({detail,elapsed}:{detail:WorkbenchDetail;elapsed:number}){
  const progress=detail.optimizationProgress,metrics=progress?.metrics;
  const first=metrics?.firstTextAt, last=metrics?.lastTextAt, started=progress?.turnStartedAt, ended=progress?.turnEndedAt;
  const rows:{label:string;value:string}[]=[{label:'已耗时',value:seconds(elapsed)}];
  if(started!=null&&ended!=null&&ended>=started)rows.push({label:'模型会话执行',value:seconds(ended-started)});
  if(first!==undefined&&started!=null&&first>=started)rows.push({label:'可见首字',value:seconds(first-started)});
  if(first!==undefined&&last!==undefined&&last>=first)rows.push({label:'流式正文接收',value:seconds(last-first)});
  if(metrics?.sdkDurationMs!==undefined)rows.push({label:'总耗时（SDK）',value:seconds(metrics.sdkDurationMs)});
  if(metrics?.sdkApiDurationMs!==undefined)rows.push({label:'API 耗时（SDK）',value:seconds(metrics.sdkApiDurationMs)});
  if(metrics?.sdkTtftMs!==undefined)rows.push({label:'首字延迟（SDK）',value:seconds(metrics.sdkTtftMs)});
  if(metrics?.sdkTtftStreamMs!==undefined)rows.push({label:'流式首字（SDK）',value:seconds(metrics.sdkTtftStreamMs)});
  if(metrics?.sdkTimeToRequestMs!==undefined)rows.push({label:'请求准备（SDK）',value:seconds(metrics.sdkTimeToRequestMs)});
  if(metrics?.inputTokens!==undefined)rows.push({label:'输入 Token',value:String(metrics.inputTokens)});
  if(metrics?.outputTokens!==undefined)rows.push({label:'输出 Token',value:String(metrics.outputTokens)});
  if(metrics?.cacheReadInputTokens!==undefined)rows.push({label:'缓存读取 Token',value:String(metrics.cacheReadInputTokens)});
  if(metrics?.cacheCreationInputTokens!==undefined)rows.push({label:'缓存写入 Token',value:String(metrics.cacheCreationInputTokens)});
  return <div className="schedule-wb-performance" aria-label="优化耗时与用量">{rows.map(row=><span key={row.label}><small>{row.label}</small><strong>{row.value}</strong></span>)}</div>;
}
function OptimizationRunning({detail,elapsed}:{detail:WorkbenchDetail|null;elapsed:number}){
  const progress=detail?.optimizationProgress,metrics=progress?.metrics;
  const preview=optimizationMarkdownPreview(progress?.preview??'');
  const generated=metrics?.streamedCharacters??0;
  const stage=generated>0?'正在生成优化内容…':progress?.turnStartedAt!=null?'等待模型返回…':'正在启动会话…';
  return <div className={'schedule-wb-progress '+(preview?'schedule-wb-progress-stream':'')}>
    <div className="schedule-wb-progress-status" role="status"><Sparkles size={25}/><strong>{stage}</strong><small>已耗时 {seconds(elapsed)}{generated>0?` · 已接收 ${generated} 字符`:''}</small>{detail?.detail.run.status==='unknown'&&<span>原运行结果待核对，不会自动重发。</span>}</div>
    {preview&&<section className="schedule-wb-doc schedule-wb-stream"><header>实时优化预览 · 尚未校验</header><pre aria-label="实时优化预览">{preview}</pre>{progress?.previewTruncated&&<small>预览达到显示上限，完整结果将在结束后显示。</small>}</section>}
  </div>;
}
export function ScheduleOptimizationPane({draft,runId,starting,launchError,profiles,selection,onSelection,onStart,onApply,onBack}:{draft:ScheduleWorkbenchDraft;runId:string|null;starting:boolean;launchError:string;profiles:PickerProfile[];selection:ScheduleOptimizationSelection|null;onSelection:(selection:ScheduleOptimizationSelection)=>void;onStart:(feedback?:string,previousRunId?:string)=>Promise<void>;onApply:(runId:string)=>Promise<void>;onBack:()=>void}){
  const {detail,error,refresh}=useWorkbenchDetail(runId);
  const [feedback,setFeedback]=useState(''),[busy,setBusy]=useState(false),[localError,setLocalError]=useState(''),[initiatedAt,setInitiatedAt]=useState<number|null>(null);
  const running=starting||!!runId&&!detail||!!detail&&workbenchActive(detail.detail.run.status);
  const candidate=detail?.candidate,now=useOptimizationClock(running);
  const elapsed=detail?Math.max(0,(detail.detail.run.finishedAt??now)-detail.record.createdAt):initiatedAt===null?0:Math.max(0,now-initiatedAt);
  const action=async(fn:()=>Promise<void>)=>{setBusy(true);setLocalError('');try{await fn();refresh();}catch(e){setLocalError(errorText(e));}finally{setBusy(false);}};
  const validSelection=!!selection&&profiles.some(p=>p.profileId===selection.profileId&&p.available);
  const begin=(feedback?:string,previousRunId?:string)=>void action(async()=>{setInitiatedAt(Date.now());await onStart(feedback,previousRunId);if(feedback)setFeedback('');});
  const finishStatus=detail?.detail.run.status;
  const canStop=!!runId&&(!detail||workbenchStoppable(detail.detail.run.status));
  return <section className="schedule-wb-pane" aria-label="AI 优化建议">
    <div className="schedule-wb-pane-head"><button className="schedule-wb-text" onClick={onBack} disabled={starting||busy}><ArrowLeft size={15}/>返回提示词</button><span><Sparkles size={14}/> AI 优化</span></div>
    <h3>让 AI 帮你梳理任务</h3><p className="schedule-wb-muted">独立整理提示词，不执行原任务。优化模型与正式任务分开，原文只在明确应用后才会更新。</p>
    <div className="schedule-wb-model" aria-label="优化模型"><div><strong>优化模型</strong><small>只用于本次文本优化；正式任务仍使用 {draft.config.model??'已配置的默认模型'}。</small></div>{selection&&profiles.length?<AgentModelPicker modalOverlay isolatedText scope={{kind:'standalone'}} profiles={profiles} profileId={selection.profileId} model={selection.model} effort={selection.effort} disabled={running||busy} onPick={(profileId,model,effort)=>{const profile=profiles.find(p=>p.profileId===profileId);if(!profile)return false;onSelection({profileId,model:model??profile.defaultModel??undefined,effort:effort??undefined});}} onExtensions={()=>{}}/>:<span>没有可用的 Claude Code 纯文本优化智能体</span>}</div>
    <div className="schedule-wb-notice"><Check size={15}/><span>正式调度入口固定为 {fixedScheduleLabel}，不需要额外调度配置。</span></div>
    {(launchError||error||localError)&&<div role="alert" className="schedule-error">{launchError||error||localError}</div>}
    {candidate&&detail?<><div className="schedule-wb-result-model">本次建议由 {detail.detail.run.actualConfig?.model??detail.record.snapshot.optimizer?.model??detail.detail.run.snapshot.config.model??'执行器默认模型'} 生成</div><OptimizationPerformance detail={detail} elapsed={elapsed}/><OptimizationComparison original={detail.record.snapshot.config.prompt} candidate={candidate}/>
      <label className="schedule-wb-feedback"><span>还想怎样调整？</span><div><input aria-label="追加优化要求" placeholder="例如：明确失败后的汇报格式" value={feedback} onChange={e=>setFeedback(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&feedback.trim()&&!busy&&!starting&&detail.canApply&&validSelection){e.preventDefault();begin(feedback.trim(),detail.record.runId);}}}/><button disabled={!feedback.trim()||busy||starting||!detail.canApply||!validSelection} onClick={()=>begin(feedback.trim(),detail.record.runId)}>继续调整</button></div></label>
      {!detail.canApply&&<div className="schedule-wb-notice warning">{detail.current?'实际执行与草稿配置不一致，或本建议不是最新版本；只供参考。':'草稿或模型配置已变化，旧优化建议只供参考。'}</div>}
    </>:running&&!launchError&&!error?<OptimizationRunning detail={detail} elapsed={elapsed}/>:!runId&&!launchError&&!localError?<div className="schedule-wb-progress"><Sparkles size={25}/><strong>准备优化提示词</strong><small>{validSelection?'已推荐较适合文本整理的模型，可单独更换后开始。':'当前仅支持已验证纯文本隔离的 Claude Code。'}</small></div>:<div className="schedule-wb-progress"><strong>尚无可应用的优化建议</strong><p>{detail?.detail.run.reason??'优化结果未通过文本格式检查，原提示词仍保留。'}</p>{detail&&<OptimizationPerformance detail={detail} elapsed={elapsed}/>}</div>}
    <div className="schedule-wb-pane-actions">
      {canStop&&<button disabled={busy||starting} onClick={()=>void action(()=>rpc.schedule.stopWorkbench(runId!))}>停止优化</button>}
      {finishStatus==='unknown'&&<button disabled={busy} onClick={()=>void action(async()=>{await rpc.schedule.reconcileWorkbenchRun(runId!);})}>核对原结果</button>}
      {!running&&(runId||launchError||localError)&&<button disabled={busy||!validSelection||finishStatus==='unknown'} onClick={()=>begin()}>{candidate?'重新优化':'重试优化'}</button>}
      <button disabled={starting||busy} onClick={()=>{if(canStop)void action(async()=>{await rpc.schedule.stopWorkbench(runId!);onBack();});else onBack();}}>取消优化</button>
      {!runId&&!running&&!candidate&&!launchError&&!localError?<button className="schedule-primary" disabled={busy||!validSelection} onClick={()=>begin()}><Sparkles size={15}/>开始优化</button>:<button className="schedule-primary" disabled={busy||starting||running||!detail?.canApply} onClick={()=>detail&&void action(()=>onApply(detail.record.runId))}><Check size={15}/>应用优化</button>}
    </div>
    <small>取消不应用任何建议；原记录保留在“草稿与优化”，结果待核对时不自动重发。</small>
  </section>;
}

export function ScheduleTrialSetup({gitAvailable,environment,setEnvironment,directory,baseRef,profile,full,busy,error,onStart,onBack}:{gitAvailable:boolean;environment:ScheduleTrialEnvironment;setEnvironment:(value:ScheduleTrialEnvironment)=>void;directory:string;baseRef:string;profile:string;full:boolean;busy:boolean;error:string;onStart:()=>void;onBack:()=>void}){
  return <section className="schedule-wb-pane schedule-wb-trial" aria-label="试运行设置">
    <div className="schedule-wb-pane-head"><button className="schedule-wb-text" onClick={onBack} disabled={busy}><ArrowLeft size={15}/>返回提示词</button><span><Play size={14}/> 试运行</span></div>
    <h3>先试跑一遍，再正式启用</h3><p className="schedule-wb-muted">立即使用所选 Agent 执行当前草稿的冻结版本。本次使用独立任务与回合，不会触发正式日程或修改正式任务的会话记录。</p>
    <div className="schedule-wb-notice"><Check size={15}/><div><strong>正式调度入口：{fixedScheduleLabel}</strong><small>试运行由此按钮发起，正式计划由 WillYou 调度；Agent 无需决定调度机制。</small></div></div>
    <div className="schedule-wb-notice"><FileText size={15}/><div><strong>本次智能体</strong><small>{profile}</small></div></div>
    <fieldset className="schedule-wb-environments"><legend>本次试运行工作区</legend>
      <label className={environment==='directory'?'selected':''}><input type="radio" name="trial-environment" value="directory" checked={environment==='directory'} onChange={()=>setEnvironment('directory')} disabled={busy}/><FileText size={18}/><div><strong>使用现有目录</strong><small title={directory}>{directory}</small><span>独立会话，真实文件操作仍作用于所选目录。</span></div></label>
      {gitAvailable&&<label className={environment==='worktree'?'selected':''}><input type="radio" name="trial-environment" value="worktree" checked={environment==='worktree'} onChange={()=>setEnvironment('worktree')} disabled={busy}/><GitBranch size={18}/><div><strong>独立试运行 Worktree</strong><small>基准引用：{baseRef}，创建独立工作树。</small><span>代码变更留在测试工作树，不会自动合入正式目录。</span></div></label>}
    </fieldset>
    {full&&<div className="schedule-wb-notice warning"><div><strong>本次试运行按完全访问权限执行</strong><small>独立任务不等于文件或外部服务隔离。真实授权仍遵守原机制。</small></div></div>}
    {error&&<div className="schedule-error" role="alert">{error}</div>}
    <div className="schedule-wb-pane-actions"><button disabled={busy} onClick={onBack}>返回修改</button><button className="schedule-primary" disabled={busy||environment==='worktree'&&!gitAvailable} onClick={onStart}><Play size={15}/>{busy?'正在启动…':'开始试运行'}</button></div>
  </section>;
}

export function ScheduleWorkbenchHistory({value,planId,plans,onCreate,onEdit,onRun,projectName}:{value:WorkbenchList;planId:string|null;plans:readonly SchedulePlan[];onCreate:()=>void;onEdit:(draft:ScheduleWorkbenchDraft)=>void;onRun:(id:string)=>void;projectName:(id:string|null)=>string}){
  const [viewId,setViewId]=useState<string|null>(null),[copyStatus,setCopyStatus]=useState('');
  const drafts=value.drafts.filter(d=>!planId||associatedPlanId(d)===planId);
  const planName=(d:ScheduleWorkbenchDraft)=>{const id=associatedPlanId(d);return id?plans.find(p=>p.id===id)?.config.title??'原计划不可用':'未发布计划';};
  const selected=drafts.find(d=>d.id===viewId),current=selected&&draftStatus(selected,plans);
  const copy=async(text:string)=>{setCopyStatus('');try{await navigator.clipboard.writeText(text);setCopyStatus('已复制');}catch(e){setCopyStatus('复制失败，请手动选择文本。');}};
  if(selected)return <section aria-label="草稿详情"><button className="schedule-back" onClick={()=>{setViewId(null);setCopyStatus('');}}><ArrowLeft size={15}/>返回草稿与优化</button><div className="schedule-heading"><div><h1 title={selected.config.title}>{selected.config.title||'未命名计划'}</h1><p>{planName(selected)} · {draftStatusName[current!]} · 草稿 v{selected.revision}</p></div><div>{current==='editing'&&<button onClick={()=>onEdit(selected)}>继续编辑</button>}<button onClick={()=>void copy(selected.config.prompt)}>复制提示词</button><button onClick={()=>void copy(JSON.stringify({config:selected.config,schedule:selected.schedule,grace:selected.grace,enabled:selected.enabled},null,2))}>复制配置</button></div></div>
    {copyStatus&&<p role="status">{copyStatus}</p>}{current!=='editing'&&<p className="schedule-wb-notice warning">此版本仅供查看和复制，不能覆盖当前正式计划。请从当前计划重新编辑。</p>}
    <section className="schedule-card"><strong>草稿配置</strong><dl><dt>所属项目</dt><dd>{projectName(selected.config.projectId)}</dd><dt>基于计划版本</dt><dd>{selected.baseRevision??'新建草稿'}</dd><dt>执行频率</dt><dd>{frequency(selected.schedule)}</dd><dt>工作区</dt><dd>{workspaceName(selected.config.workspace)}</dd><dt>任务去向</dt><dd>{destinationName(selected.config.destination)}</dd><dt>模型</dt><dd>{selected.config.model??'默认模型'}</dd><dt>推理强度</dt><dd>{effortName(selected.config.effort)}</dd><dt>权限</dt><dd>{tierName(selected.config.tier)}</dd><dt>更新时间</dt><dd>{date(selected.updatedAt)}</dd></dl></section>
    <section className="schedule-card"><strong>提示词</strong><SchedulePromptRead value={selected.config.prompt}/></section></section>;
  const pending=drafts.filter(d=>!d.publishedPlanId),published=drafts.filter(d=>!!d.publishedPlanId),records=value.runs.filter(r=>r.kind==='optimization'&&drafts.some(d=>d.id===r.draftId));
  const draftRow=(d:ScheduleWorkbenchDraft)=>{
    const status=draftStatus(d,plans),latest=value.runs.find(r=>r.draftId===d.id&&r.kind==='trial');
    return <div className="schedule-wb-history-row" key={d.id}><FileText size={18}/><div><strong>{d.config.title||'未命名计划'}</strong><small>{planName(d)} · {draftStatusName[status]}{d.baseRevision!==null?` · 基于 v${d.baseRevision}`:''}</small><small>{d.publishedPlanId?(d.adoptedTrialId?'发布时已采用试运行验证':'发布时未采用试运行验证'):latest?`最近试运行 · ${workbenchStates[latest.run.status]}`:'尚未试运行'} · 更新于 {date(d.updatedAt)}</small></div><button onClick={()=>{setViewId(d.id);setCopyStatus('');}}>查看草稿</button>{status==='editing'&&<button onClick={()=>onEdit(d)}>继续编辑 <ChevronRight size={14}/></button>}</div>;
  };
  return <section aria-label="草稿与优化">{!planId&&<div className="schedule-heading"><div><h1>草稿与优化</h1><p>管理未发布草稿、已发布的历史版本和独立 AI 优化记录；试运行已统一至运行记录。</p></div><button className="schedule-primary" onClick={onCreate}>新建计划</button></div>}
    <section className="schedule-card"><h2>待处理草稿 <small>{pending.length}</small></h2>{pending.length?pending.map(draftRow):<p className="schedule-wb-muted">暂无待处理草稿。</p>}</section>
    <section className="schedule-card"><h2>已发布的历史版本</h2>{published.length?published.map(draftRow):<p className="schedule-wb-muted">暂无已发布的历史草稿。</p>}</section>
    <section className="schedule-card"><h2>AI 优化记录</h2>{records.length?records.map(r=>{const draft=drafts.find(d=>d.id===r.draftId)!;return <div className="schedule-wb-history-row" key={r.runId}><Sparkles size={18}/><div><strong>{r.snapshot.config.title||'未命名计划'}</strong><small>{planName(draft)} · {date(r.createdAt)} · {workbenchStates[r.run.status]} · 草稿 v{r.draftRevision}</small></div><button onClick={()=>onRun(r.runId)}>查看记录 <ChevronRight size={14}/></button></div>;}):<p className="schedule-wb-muted">暂无 AI 优化记录。</p>}</section>
  </section>;
}

export function ScheduleWorkbenchRunPage({runId,plans,profileName,backLabel,adjacentActions,onBack,onPlan,onEdit,onPublished,confirm}:{runId:string;plans:readonly SchedulePlan[];profileName:NameResolver;backLabel:string;adjacentActions?:ReactNode;onBack:()=>void;onPlan:(id:string)=>void;onEdit:(d:ScheduleWorkbenchDraft)=>void;onPublished:(planId:string)=>void;confirm:(message:string,title?:string)=>Promise<boolean>}){
  const {detail,error,refresh}=useWorkbenchDetail(runId),[localError,setLocalError]=useState(''),[busy,setBusy]=useState(false);
  const now=useOptimizationClock(!!detail&&detail.record.kind==='optimization'&&workbenchActive(detail.detail.run.status));
  useEffect(()=>setLocalError(''),[runId]);
  const action=async(fn:()=>Promise<unknown>)=>{setBusy(true);setLocalError('');try{await fn();refresh();}catch(e){setLocalError(errorText(e));}finally{setBusy(false);}};
  if(!detail)return <><button className="schedule-back" onClick={onBack}><ArrowLeft size={15}/>{backLabel}</button>{error?<div role="alert" className="schedule-error">{error}</div>:<p role="status">读取独立运行记录…</p>}</>;
  const {record,draft,detail:runDetail}=detail,run=runDetail.run,active=workbenchActive(run.status),trial=record.kind==='trial';
  const questionIds=new Set(detail.pendingQuestions.map(r=>r.requestId)),id=associatedPlanId(draft),plan=plans.find(p=>p.id===id),editable=draftStatus(draft,plans)==='editing';
  const title=record.snapshot.config.title||'未命名计划',historicallyAdopted=draft.adoptedTrialId===runId&&!!draft.publishedPlanId,historical=!detail.current||!editable;
  const adopt=async()=>{
    const tier=tierName(draft.config.tier);
    if(!await confirm('确认采用此版本并启用？将保存当前草稿、按已配置的日程开始执行。正式执行权限：'+tier+'。','采用此版本并启用'))return;
    const plan=await rpc.schedule.publishWorkbenchDraft(draft.id,draft.revision,runId,true,false);onPublished(plan.id);
  };
  const questions=detail.questions.map((q,i)=><div className="schedule-wb-notice" key={i}>{q.kind==='fixed_context'?'已按 WillYou 内置调度规则处理':q.kind==='business'?'宿主已处理业务澄清':'文本优化不执行问答'} · {q.state==='declined'?'已处理':q.state==='stopped'?'已停止':q.state==='declining'?'处理中':'结果未确认'}</div>);
  return <section className="schedule-run-detail schedule-wb-run" aria-label={trial?'试运行详情':'AI 优化记录'}>
    <RunDetailHeader run={run} title={title} plan={plan} onPlan={id?()=>onPlan(id):undefined} onBack={onBack} backLabel={backLabel} profileName={profileName} independent={trial} actions={<>{adjacentActions}
      {editable&&<button onClick={()=>onEdit(draft)}>返回草稿</button>}
      {workbenchStoppable(run.status)&&<button disabled={busy} onClick={()=>void action(()=>rpc.schedule.stopWorkbench(runId))}>{trial?'停止试运行':'停止优化'}</button>}
      {run.status==='unknown'&&<button disabled={busy} onClick={()=>void action(()=>rpc.schedule.reconcileWorkbenchRun(runId))}>核对原结果</button>}
      {trial&&runDetail.target&&<button onClick={()=>navigation.openAgentTask(runDetail.target!.taskId,runDetail.target!.archived,{turnId:runDetail.target!.turnId})}>查看完整任务</button>}
      {detail.adoptable&&editable&&<button className="schedule-primary" disabled={busy} onClick={()=>void action(adopt)}>采用此版本并启用</button>}
    </>}/>
    {(localError||error)&&<div className="schedule-error" role="alert">{localError||error}</div>}
    <div className="schedule-wb-meta"><span><strong>正式调度入口</strong><small>{fixedScheduleLabel}</small></span><span><strong>本次执行工作区</strong><small>{run.actualConfig?.cwd??(record.environment==='worktree'?'准备独立 Worktree':'尚未受理')}</small></span><span><strong>配置快照</strong><small>草稿修订 {record.draftRevision} · {detail.current&&editable?'当前草稿版本':'历史版本'}</small></span></div>
    <div className="schedule-wb-notice"><small>{trial?'本次独立试运行拥有自己的任务、回合和工具回执；不会推进正式计划的日程或复用会话。':'AI 优化仅整理文本，不进入业务运行记录。'}</small></div>
    {!trial&&(active?<OptimizationRunning detail={detail} elapsed={Math.max(0,now-record.createdAt)}/>:<OptimizationPerformance detail={detail} elapsed={Math.max(0,(run.finishedAt??now)-record.createdAt)}/>)}
    {trial&&<>
      {detail.pendingQuestions.map(r=>{
        const form=requestForm(r,r.driverId);
        return <section className="schedule-card schedule-wb-question" key={r.requestId}><strong>Agent 有问题要问你</strong><small>需要补充业务规则 · 试运行。不会自动替你回答。</small>{form?<RequestFormView form={form} busy={busy} onSubmit={response=>void action(()=>rpc.agentTasks.respond(r.taskId,r.requestId,r.revision,response))}/>:<button onClick={()=>navigation.openAgentTask(r.taskId,false,{turnId:r.origin.turnId??run.turnId??undefined,requestId:r.requestId})}>查看原待处理请求</button>}</section>;
      })}
      {runDetail.requests.filter(r=>!questionIds.has(r.requestId)).map(r=><section className="schedule-card schedule-wb-question" key={r.requestId}><strong>等待本人授权或处理</strong><p>使用原权限和授权机制，不会自动批准。</p><button onClick={()=>navigation.openAgentTask(r.taskId,false,{turnId:r.turnId,requestId:r.requestId})}>查看原待处理请求</button></section>)}
      <div className={'schedule-wb-notice '+(historicallyAdopted||detail.adoptable&&editable?'':'warning')}><div><strong>{historicallyAdopted?'本次试运行曾被采用验证':historical?(run.status==='completed'&&!detail.questionCount&&!detail.approvalCount?'历史试运行 · 本轮无人工干预':'历史试运行 · 未验证无人值守'):detail.adoptable&&editable?'已验证本次无人值守':'尚未验证无人值守'}</strong><small>本轮有 {detail.questionCount} 次业务问答、{detail.approvalCount} 次本人授权。{historicallyAdopted||historical?'此处保留当时的执行证据。当前正式版本是否已验证，请在计划概览查看。':detail.adoptable&&editable?'本次有最终结果且当前草稿配置匹配。':'需最新无人工干预的完整结果；旧记录仍可查看。'} </small></div></div>
      {!active&&detail.current&&detail.matchingExecution===false&&<div className="schedule-wb-notice warning">本次实际模型、推理强度、权限或目录未与草稿配置匹配，请检查后重新试运行。</div>}
      {detail.decisions.map(d=><section className="schedule-card" key={d.requestId}><strong>已确认的业务规则</strong><p>{d.rule}</p><button disabled={busy||!editable} onClick={()=>void action(async()=>{const next=await rpc.schedule.applyWorkbenchDecision(draft.id,draft.revision,runId,d.requestId);onEdit(next);})}>补入草稿</button></section>)}
    </>}
    {!trial&&detail.candidate&&<section className="schedule-card"><OptimizationComparison original={record.snapshot.config.prompt} candidate={detail.candidate}/><button onClick={()=>void action(()=>navigator.clipboard.writeText(detail.candidate!.prompt))}>复制优化内容</button><button className="schedule-primary" disabled={!editable||!detail.canApply||busy} onClick={()=>void action(async()=>onEdit(await rpc.schedule.applyWorkbenchOptimization(draft.id,draft.revision,runId)))}>应用优化</button></section>}
    <ScheduleRunBody detail={runDetail} config={record.snapshot.config} revisionLabel="草稿修订" revision={record.draftRevision} profileName={profileName} processExtra={questions} showResult={trial} promptLabel="本次冻结的提示词"/>
  </section>;
}
