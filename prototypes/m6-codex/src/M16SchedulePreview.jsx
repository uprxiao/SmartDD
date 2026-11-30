import { useEffect, useMemo, useRef, useState } from 'react';
import { Archive, ArrowLeft, ArrowUpRight, Bell, CalendarClock, ChevronLeft, ChevronRight, Clock3, Edit3, FileText, List, Monitor, Pause, Play, Plus, Search, ShieldCheck, Trash2, X, AlertCircle, Hourglass, ListChecks, Sparkles, CheckCircle2, MessageCircle, MoreHorizontal } from 'lucide-react';
import { AgentIcon } from './m13-icons.jsx';
import { M14RecordedOutput, M14RecordedTimeline } from './M14TaskArea.jsx';
import { ACTIVE_RUNS, DESTINATIONS, GRACE_OPTIONS, RUN_STATUS, SCHEDULE_TYPES, WEEKDAYS, WORKSPACES, usableAgents, agentById, permissionsFor, permissionLabel, defaultDraft, defaultDir, formatRunTime, formatDuration, nextOccurrence, schedulePreview, scheduleLabel, seedPlans, validateDraft, taskConfig, workspacePath, saveDraft, planDate, planEnded, planStatus, busyReason, launchDemo, settleDemo, recheckDemo, projectKey } from './m16-model.mjs';
import { REVIEW_RUNS, confirmedTurn, defaultRunTab, initialPreviewRecord, orderedPlanRuns, runRecord, runResultSummary } from './m16-run-view.mjs';
import { SchedulePromptEditor } from '../../../src/renderer/features/schedules/prompt-editor';
import { ScheduleTimePicker } from '../../../src/renderer/features/schedules/time-picker';
import './m16.css';
import { PromptOptimizationPanel, TrialSetupPanel, TrialQuestionCard, TrialReceipts } from './M16DraftWorkbench.jsx';
import {HistoryTable, PlanPrompt, DraftHistory, OptimizationRecord, draftPlanId, previewVerification} from './M16RunHistory.jsx';
import { emptyWorkbench, exampleDraft, createDraftSession, resumeDraftSession, updateDraftSession, closeDraftSession, openTrialHistory, leaveTrialHistory, openTrialRecord, currentDraft, pendingDrafts, latestTrial, trialsForDraft, startTrialRun, settleTrialRun, answerTrialQuestion, applyTrialDecision, trialIsCurrent, canAdoptTrial, markDraftPublished, validateTrialDraft, simulateUnattendedQuestion, attachPlanExecutionContext, defaultTrialOutcome, SCHEDULE_SOURCE_LABEL, TRIAL_ACTIVE } from './m16-trial-model.mjs';

const provider = agent => agent.providerBadge ?? (agent.provider ? { catalog: 'deepseek', name: 'DeepSeek' } : null);
const agentTitle = id => agentById(id)?.name ?? '智能体不可用';
const modelTitle = (agentId, modelId) => agentById(agentId)?.models.find(model => model.id === modelId)?.name ?? modelId;
const projectName = (projects, id) => id ? projects.find(p => p.id === id)?.name ?? '项目不可用' : '未关联项目';
const workspaceTitle = p=>WORKSPACES.find(([id])=>id===p.workspace)?.[1]??'现有目录';
const effortTitle=e=>({low:'低',medium:'中等',high:'高',xhigh:'更高',max:'最高',auto:'自动'}[e]??'执行器默认');
const stamp = () => Math.random().toString(36).slice(2, 10);
const isBound = d=>d.destination==='existing'||d.destination==='reuse'&&!!d.boundTask;

function AgentCaption({ agentId, modelId, effort }) {
  const agent = agentById(agentId);
  return <span className="m16-agent-caption">{agent && <AgentIcon tool={agent.tool} provider={provider(agent)} size={17}/>}<span>{agentTitle(agentId)}{modelId&&<small>{modelTitle(agentId,modelId)}{effort?` · ${effortTitle(effort)}`:''}</small>}</span></span>;
}

function initialReviewData(projects,scenario){
  const data=seedPlans(projects);
  if(!['running','partial','unknown'].includes(scenario))return data;
  const original=data.runs.find(r=>r.id==='seed-4'),id=REVIEW_RUNS[scenario];
  const status=scenario==='partial'?'failed':scenario==='unknown'?'unknown':'running';
  const run={...original,id,status,approval:null,finishedAt:status==='failed'?original.startedAt+7000:null,turnId:status==='unknown'?null:`demo-turn-${id}`,startedAt:status==='unknown'?null:original.startedAt,reason:status==='failed'?'连接中断，已保留执行期间的输出':status==='unknown'?'提交回执未知，等待核对原任务，不能重发':''};
  run.previewRecord=initialPreviewRecord(run);
  const notifications=data.notifications.filter(n=>n.runId!==original.id);
  if(['failed','unknown'].includes(run.status))notifications.unshift({key:`${run.id}:${run.status}`,runId:run.id,planId:run.planId,text:`${run.title} · ${RUN_STATUS[run.status]}`,at:run.finishedAt??run.scheduledFor});
  return {...data,runs:data.runs.map(r=>r.id===original.id?run:r),notifications};
}

export function useM16SchedulePreview(projects,tasks,scenario='',enabled=true) {
  const [data,setData]=useState(()=>enabled?initialReviewData(projects,scenario):{plans:[],runs:[],notifications:[]});
  const [selected,changeSelected]=useState(()=>scenario==='detail'?'daily-digest':scenario==='standalone'?'monthly-common':data.runs.find(r=>r.id===REVIEW_RUNS[scenario])?.planId??null);
  const [filter,setFilter]=useState('all'),[historyOpen,setHistoryOpen]=useState(false),[planTab,setPlanTab]=useState('overview'),[historyFilters,setHistoryFilters]=useState({}),[runOrigin,setRunOrigin]=useState(null),[optimizationId,setOptimizationId]=useState(null);
  const [workbench,setWorkbench]=useState(()=>{
    const base=emptyWorkbench();
    if(!enabled)return base;
    if(scenario==='create')return createDraftSession(base,'demo-create',defaultDraft(projects));
    if(['prompt-trial','prompt-trial-question','prompt-trial-business-question'].includes(scenario))return createDraftSession(base,'demo-prompt-trial',exampleDraft(projects));
    if(scenario==='prompt-trial-edit'){const plan=data.plans.find(p=>p.id==='daily-digest');if(plan)return createDraftSession(base,'demo-edit-trial',plan,plan)}
    return base;
  });
  const editor=currentDraft(workbench),[trialError,setTrialError]=useState('');
  const [deleteId,setDeleteId]=useState(null),[runId,changeRunId]=useState(()=>REVIEW_RUNS[scenario]??null),[noticeOpen,setNoticeOpen]=useState(false),[repairId,setRepairId]=useState(null),[taskView,setTaskView]=useState(false);
  const currentRunStatus=data.runs.find(r=>r.id===runId)?.status;
  const [runTab,setRunTab]=useState(()=>defaultRunTab(currentRunStatus));
  useEffect(()=>setRunTab(defaultRunTab(currentRunStatus)),[runId,currentRunStatus]);
  useEffect(()=>{const timers=workbench.trials.filter(run=>run.status==='running'&&run.autoOutcome&&run.readyAt!=null).map(run=>setTimeout(()=>setWorkbench(old=>settleTrialRun(old,run.id,run.autoOutcome,Date.now())),Math.max(0,run.readyAt-Date.now())));return()=>timers.forEach(clearTimeout)},[workbench.trials]);
  const leaveTests=()=>setWorkbench(old=>leaveTrialHistory(old));
  const route=()=>({selected,historyOpen,planTab,workbench:workbench.showHistory,noticeOpen});
  const setSelected=id=>{leaveTests();setNoticeOpen(false);setOptimizationId(null);setHistoryOpen(false);setPlanTab('overview');changeSelected(id);changeRunId(null);setTaskView(false);setRunOrigin(null)};
  const backFromRecord=()=>{changeRunId(null);setOptimizationId(null);setTaskView(false);if(runOrigin){changeSelected(runOrigin.selected);setHistoryOpen(runOrigin.historyOpen);setNoticeOpen(!!runOrigin.noticeOpen);setPlanTab(runOrigin.planTab);setWorkbench(old=>runOrigin.workbench?openTrialHistory(old):leaveTrialHistory(old));}else{leaveTests();setPlanTab('history');}setRunOrigin(null);};
  const setRunId=id=>{if(!id){backFromRecord();return;}if(!runId)setRunOrigin(route());leaveTests();const run=data.runs.find(r=>r.id===id);if(run&&!historyOpen)changeSelected(run.planId);changeRunId(id);setTaskView(false)};
  const openHistory=()=>{setSelected(null);setHistoryOpen(true);};
  const openHistoryRecord=row=>{setRunOrigin(route());setOptimizationId(null);setTaskView(false);if(row.trigger==='trial'){changeRunId(null);setWorkbench(old=>openTrialRecord(old,row.id));}else{leaveTests();changeRunId(row.id);}};
  const openOptimizationRecord=id=>{setRunOrigin(route());setOptimizationId(id);changeRunId(null);};
  const create=()=>{setTrialError('');setWorkbench(old=>createDraftSession(old,`draft-${stamp()}`,defaultDraft(projects)))};
  const edit=(plan,view='edit')=>{setTrialError('');setWorkbench(old=>{const existing=view==='edit'&&pendingDrafts(old).find(s=>s.id===plan.id&&s.baseRevision===plan.revision);return existing?resumeDraftSession(old,existing.key):createDraftSession(old,`draft-${stamp()}`,plan,plan,view)})};
  const updateDraft=update=>{if(editor)setWorkbench(old=>updateDraftSession(old,editor.key,update));setTrialError('')};
  const setEditorView=view=>{setTrialError('');setWorkbench(old=>({...old,editorView:view}))};
  const closeEditor=(keep=false)=>{setTrialError('');setWorkbench(old=>closeDraftSession(old,keep))};
  const retainDraft=()=>{setTrialError('');setHistoryOpen(false);changeSelected(null);setWorkbench(old=>openTrialHistory(closeDraftSession(old,true)))};
  const resumeDraft=(key,view='edit')=>{setTrialError('');setWorkbench(old=>resumeDraftSession(old,key,view))};
  const openTrials=()=>{setTrialError('');setNoticeOpen(false);setHistoryOpen(false);setOptimizationId(null);changeSelected(null);changeRunId(null);setWorkbench(old=>openTrialHistory(old))};
  const openTrial=id=>{setTrialError('');setRunOrigin(route());setWorkbench(old=>openTrialRecord(old,id))};
  const recordOptimization=record=>{if(!editor)return;setWorkbench(old=>{const item={...record,draftKey:editor.key,createdAt:Date.now()};const prior=old.optimizations.find(r=>r.snapshot.id===item.snapshot.id);return {...old,optimizations:[{...item,createdAt:prior?.createdAt??item.createdAt},...old.optimizations.filter(r=>r.snapshot.id!==item.snapshot.id)]}});};
  const startTrial=(environment,outcome)=>{if(!editor)return;const result=startTrialRun(workbench,editor.key,{id:`trial-${stamp()}`,environment,outcome,projects,tasks:[...tasks,...Object.values(data.reuseTasks??{})]});if(result.error){setTrialError(result.error);return}setRunOrigin({selected:editor.id,historyOpen:!editor.id,planTab:'history',workbench:false});setWorkbench(result.state);setTrialError('')};
  const settleTrial=(id,status)=>setWorkbench(old=>settleTrialRun(old,id,status));
  const answerQuestion=(id,answer)=>setWorkbench(old=>answerTrialQuestion(old,id,answer));
  const useTrialDecision=id=>setWorkbench(old=>{const run=old.trials.find(r=>r.id===id);const next=applyTrialDecision(old,id);return run&&next!==old?resumeDraftSession(next,run.draftKey):old});
  const publish=(key,draft,trialId=null)=>{
    const session=workbench.sessions[key],previous=session?.id?data.plans.find(p=>p.id===session.id):undefined;
    if(!session||session.publishedPlanId||session.id&&(!previous||previous.archived||previous.revision!==session.baseRevision)){setTrialError('正式计划已变化，请重新打开当前版本编辑。');return false}
    if(trialsForDraft(workbench,key).some(r=>TRIAL_ACTIVE.has(r.status))){setTrialError('当前草稿有未结束的试运行，请先查看原记录。');return false}
    if(trialId&&!canAdoptTrial(workbench.trials.find(r=>r.id===trialId),session,projects,data.plans,workbench.trials)){setTrialError('本次试运行不能作为当前草稿的无人值守验收。');return false}
    const err=validateDraft(draft,projects,[...tasks,...Object.values(data.reuseTasks??{})]);if(err){setTrialError(err);return false}
    const id=previous?.id??stamp(),saved=saveDraft(draft,id,previous);
    setData(old=>({...old,hint:trialId?'已采用试运行配置并正式启用（合成）':'计划已保存（合成）',plans:previous?old.plans.map(p=>p.id===id?saved:p):[saved,...old.plans]}));
    setWorkbench(old=>markDraftPublished(old,key,id,trialId));setTrialError('');setSelected(id);setFilter('all');return true;
  };
  const save=draft=>editor&&publish(editor.key,draft);
  const adoptTrial=id=>{const run=workbench.trials.find(r=>r.id===id),session=run&&workbench.sessions[run.draftKey];return !!session&&publish(session.key,{...session.draft,enabled:true},id)};
  const toggle=plan=>setData(old=>{
    const p=old.plans.find(x=>x.id===plan.id);
    if(!p||p.archived||p.ended||p.needsRepair)return old;
    const next=p.enabled?null:nextOccurrence(p.schedule);
    if(!p.enabled&&next===null)return {...old,hint:'没有未来执行时间，请编辑日程'};
    return {...old,hint:p.enabled?'已暂停自动调度，本次运行不受影响':'已恢复未来调度',plans:old.plans.map(x=>x.id===p.id?{...x,enabled:!p.enabled,nextAt:next,revision:p.revision+1}:x)};
  });
  const remove=()=>{
    setData(old=>({...old,hint:'计划已删除，历史和任务仍保留',plans:old.plans.map(p=>p.id===deleteId?{...p,archived:true,enabled:false,nextAt:null}:p)}));
    setDeleteId(null);setSelected(null);setFilter('deleted');
  };
  const launch=(plan,trigger,scenario='due')=>{
    const id=stamp();
    setData(old=>{const now=Date.now(),unattended=scenario==='unattended-question'||scenario==='unattended-resolved',result=launchDemo(old,plan.id,trigger,id,now,unattended?'due':scenario,projects,tasks);const data=attachPlanExecutionContext({...result.data,hint:result.hint},id,now);return unattended?simulateUnattendedQuestion(data,id,now,scenario==='unattended-resolved'):data});
  };
  const settle=(id,status,kind)=>setData(old=>({...settleDemo(old,id,status,Date.now(),kind),hint:''}));
  const reconfirm=()=>{setData(old=>({...recheckDemo(old,repairId),hint:'已重新确认绑定（合成）'}));setRepairId(null)};
  function openNotice(n){if(n.runId){setRunOrigin(route());changeRunId(n.runId);leaveTests();setNoticeOpen(false);}else setSelected(n.planId)}
  const demoDefault=defaultTrialOutcome(scenario,!!editor&&trialsForDraft(workbench,editor.key).length>0);
  const sidebar=(runId||workbench.trialId||optimizationId)&&runOrigin?runOrigin:route();
  return {...data,projects,tasks,selected,setSelected,filter,setFilter,sidebar,historyOpen,openHistory,historyFilters,setHistoryFilters,planTab,setPlanTab,openHistoryRecord,backFromRecord,optimizationId,openOptimizationRecord,recordOptimization,editor,editorView:workbench.editorView,workbench,trialError,demoDefault,updateDraft,setEditorView,closeEditor,retainDraft,resumeDraft,openTrials,openTrial,startTrial,settleTrial,answerQuestion,useTrialDecision,adoptTrial,deleteId,setDeleteId,runId,setRunId,runTab,setRunTab,taskView,setTaskView,noticeOpen,setNoticeOpen,repairId,setRepairId,openNotice,reconfirm,create,edit,save,toggle,remove,launch,settle};
}

function Status({ value }) { return <span className={`m16-run-status ${value??''}`}><i/>{RUN_STATUS[value]??value}</span> }

export function M16ScheduleSidebar({state}){
  const upcoming=state.plans.filter(p=>planDate(p)!=null).sort((a,b)=>a.nextAt-b.nextAt);
  const commonTasks=state.runs.filter(r=>!r.projectId&&r.taskId).filter((r,i,all)=>all.findIndex(x=>x.taskId===r.taskId)===i);
  return <aside className="sidebar scheduled-sidebar m16-sidebar" aria-label="定时任务导航"><h2>定时任务</h2>
    <button className="m16-side-new" type="button" onClick={state.create}><Plus size={17}/>新建计划</button>
    <button type="button" className={`m16-side-link ${!state.sidebar.noticeOpen&&!state.sidebar.historyOpen&&!state.sidebar.workbench&&state.sidebar.selected===null&&state.filter!=='deleted'?'selected':''}`} onClick={()=>{state.setSelected(null);state.setFilter('all')}}><List size={16}/>全部计划<span>{state.plans.filter(p=>!p.archived).length}</span></button>
    <button type="button" className={`m16-side-link ${!state.sidebar.noticeOpen&&state.sidebar.historyOpen?'selected':''}`} onClick={state.openHistory}><ListChecks size={16}/>运行记录</button>
    <button type="button" className={`m16-side-link ${state.sidebar.workbench&&!!state.sidebar.noticeOpen&&state.sidebar.historyOpen?'selected':''}`} onClick={state.openTrials}><FileText size={16}/>草稿与优化<span>{pendingDrafts(state.workbench).length}</span></button>
    <p>即将执行</p>{upcoming.length===0&&<span className="scheduled-empty">暂无待执行计划</span>}
    {upcoming.map(p=><button className={`m16-side-plan ${!state.sidebar.noticeOpen&&!state.sidebar.workbench&&!state.sidebar.historyOpen&&state.sidebar.selected===p.id?'selected':''}`} type="button" key={p.id} onClick={()=>state.setSelected(p.id)}><Clock3 size={15}/><span title={p.name}>{p.name}<small>{formatRunTime(p.nextAt,p.schedule.zone)}</small></span></button>)}
    {commonTasks.length>0&&<><p>未关联项目 · 通用任务（合成）</p>{commonTasks.map(r=><button className="m16-side-plan" type="button" key={r.taskId} onClick={()=>{state.setSelected(r.planId);state.setRunId(r.id)}}><Clock3 size={15}/><span title={r.title}>{r.title}<small>{RUN_STATUS[r.status]}</small></span></button>)}</>}
    <button className={`m16-side-link ${state.sidebar.noticeOpen?'selected':''}`} onClick={()=>{state.setSelected(null);state.setNoticeOpen(true)}}><Bell size={16}/>通知与待处理<span>{state.notifications?.length??0}</span></button>
    <p>计划与历史</p>{state.plans.filter(p=>!p.archived&&planDate(p)==null).map(p=><button className={`m16-side-plan ${!state.sidebar.noticeOpen&&!state.sidebar.workbench&&!state.sidebar.historyOpen&&state.sidebar.selected===p.id?'selected':''}`} key={p.id} onClick={()=>state.setSelected(p.id)}><Clock3 size={15}/><span title={p.name}>{p.name}<small>{planStatus(p)}</small></span></button>)}
    {state.plans.some(p=>p.archived)&&<button className="m16-side-link m16-side-archived" type="button" onClick={()=>{state.setSelected(null);state.setFilter('deleted')}}><Archive size={16}/>已删除计划</button>}
  </aside>;
}
function Field({label,children,note}){return <label className="m16-field"><span>{label}</span>{children}{note&&<small>{note}</small>}</label>}
function ScheduleFields({draft,setSchedule}){
  const s=draft.schedule;
  const zones=[['','跟随本机时区'],['Asia/Shanghai','Asia/Shanghai · 北京'],['Asia/Singapore','Asia/Singapore · 新加坡'],['UTC','UTC'],['America/New_York','America/New_York'],['America/Los_Angeles','America/Los_Angeles']];
  const custom=!!s.customZone||!!s.zone&&!zones.some(([id])=>id===s.zone);
  const preview=useMemo(()=>schedulePreview(s),[s]);
  return <section className="m16-form-section">
    <h3><CalendarClock size={17}/>执行时间</h3><p className="m16-form-note">{SCHEDULE_SOURCE_LABEL}负责触发，无需另外设置触发方式。</p>
    <Field label="频率"><select value={s.type} onChange={e=>setSchedule({type:e.target.value})}>{SCHEDULE_TYPES.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></Field>
    {s.type==='interval'?<Field label="间隔" note="从保存日程的时点起算，不因手动运行改变。"><div className="m16-input-unit"><input type="number" min="1" step="1" value={s.minutes} onChange={e=>setSchedule({minutes:e.target.value})}/><span>分钟</span></div></Field>:s.type==='cron'?<Field label="Cron 表达式" note="5 字段：分钟 小时 日 月 星期；支持列表、范围、步长。"><input value={s.cron} onChange={e=>setSchedule({cron:e.target.value})} placeholder="0 9 * * 1-5"/></Field>:<>
      {s.type==='once'&&<Field label="日期"><input type="date" value={s.date} onChange={e=>setSchedule({date:e.target.value})}/></Field>}
      {s.type==='weekly'&&<div className="m16-field"><span>星期</span><div className="m16-days">{[1,2,3,4,5,6,0].map(n=><button type="button" key={n} aria-pressed={s.days.includes(n)} onClick={()=>setSchedule({days:s.days.includes(n)?s.days.filter(d=>d!==n):[...s.days,n]})}>{WEEKDAYS[n]}</button>)}</div></div>}
      {s.type==='monthly'&&<Field label="每月日期" note="选择 29–31 日时，没有该日的月份自动跳过。"><select value={s.monthDay} onChange={e=>setSchedule({monthDay:e.target.value})}><option value="last">每月最后一天</option>{Array.from({length:31},(_,i)=><option key={i+1} value={i+1}>{i+1} 日</option>)}</select></Field>}
      <div className="m16-field"><span>时间</span><ScheduleTimePicker value={s.time} onChange={time=>setSchedule({time})} popupLayer={1510}/></div>
    </>}
    <Field label="时区" note={s.type==='once'?'保存后固定为具体时刻。':s.type==='interval'?'仅影响时间展示，间隔按实际经过时间计算。':'夏令时不存在的时刻跳过；重复时刻只运行第一次。'}><select value={custom?'custom':s.zone} onChange={e=>{const z=e.target.value;setSchedule(z==='custom'?{customZone:true,zone:s.zone||'UTC'}:{zone:z,customZone:false})}}>{zones.map(([id,name])=><option key={id} value={id}>{name}</option>)}<option value="custom">其他 IANA 时区</option></select></Field>
    {custom&&<Field label="IANA 时区"><input value={s.zone} onChange={e=>setSchedule({zone:e.target.value,customZone:true})} placeholder="Europe/London"/></Field>}
    <div className="m16-next-box m16-next-preview"><Clock3 size={15}/><div><span>接下来{preview.times.length>1?' '+preview.times.length+' 次':'的'}执行</span>{preview.error?<small className="m16-warn">{preview.error}</small>:preview.times.map(t=><b key={t}>{formatRunTime(t,s.zone)}</b>)}</div></div>
  </section>;
}
function Editor({state}){
  const draft=state.editor.draft,view=state.editorView;
  const [submitted,setSubmitted]=useState(false),[confirmTier,setConfirmTier]=useState(false),[confirmUnverified,setConfirmUnverified]=useState(false);
  const priorTier=state.editor.priorTier;
  const set=patch=>state.updateDraft(patch);
  const setSchedule=patch=>state.updateDraft(old=>{
    const changed={...old.schedule,...patch};
    if('type'in patch||'minutes'in patch)delete changed.anchor;
    if(['type','date','time','zone'].some(k=>k in patch&&patch[k]!==old.schedule[k]))delete changed.onceAt;
    return {...old,schedule:changed,ended:old.ended&&changed.type==='once'&&Number.isSafeInteger(changed.onceAt)};
  });
  const projects=state.projects.filter(p=>!p.archived),project=projects.find(p=>p.id===draft.projectId),dirs=project?.dirs?.filter(d=>d.available!==false)??[],dir=dirs.find(d=>d.id===draft.dirId);
  const sourceTasks=[...state.tasks,...Object.values(state.reuseTasks??{}).filter(t=>!state.tasks.some(x=>x.id===t.id))];
  const tasks=sourceTasks.filter(t=>projectKey(t.project)===projectKey(draft.projectId)&&!t.archived);
  const bound=isBound(draft),reuseBound=draft.destination==='reuse'&&!!draft.boundTask;
  const boundAgent=agentById(draft.agent),selectedAgent=boundAgent??usableAgents[0],efforts=selectedAgent.models.find(m=>m.id===draft.model)?.efforts??selectedAgent.efforts??[];
  const error=validateDraft(draft,projects,sourceTasks),trialValidation=validateTrialDraft(draft,projects,sourceTasks);
  const last=latestTrial(state.workbench,state.editor.key),active=trialsForDraft(state.workbench,state.editor.key).find(r=>TRIAL_ACTIVE.has(r.status));
  const fresh=trialIsCurrent(last,state.editor,projects);
  const verified=canAdoptTrial(last,state.editor,projects,state.plans,state.workbench.trials);
  const status=!last?'尚未试运行':!fresh?'草稿已修改 · 前次测试不再匹配':last.questionCount||last.approvalCount?`第 ${last.trialNumber} 次需要人工处理 · 未验证无人值守`:last.status==='completed'?`第 ${last.trialNumber} 次已完成 · 待你确认`:`第 ${last.trialNumber} 次 · ${RUN_STATUS[last.status]}`;
  const statusClass=last&&fresh&&last.status==='completed'&&!last.questionCount&&!last.approvalCount?'valid':last&&(!fresh||last.questionCount||last.approvalCount||['failed','partial','unknown','waiting'].includes(last.status))?'warning':'';
  const close=()=>state.closeEditor();
  const confirmSave=()=>{if(error||active)return;if((state.editor.id&&draft.permission!==priorTier)||(!state.editor.id&&draft.permission==='full'))setConfirmTier(true);else state.save(draft)};
  function selectProject(id){const p=projects.find(x=>x.id===id);set({projectId:id,dirId:defaultDir(p)?.id??'',taskId:'',boundTask:null,cwd:null,workspace:'existing'})}
  function bindTask(id){
    const t=tasks.find(x=>x.id===id);
    set({taskId:id,workspace:'existing',...(t?taskConfig(t,projects):{cwd:null})});
  }
  function changeAgent(id){const a=agentById(id);if(!a)return;const m=a.models[0],permission=permissionsFor(id).some(p=>p.id===draft.permission)?draft.permission:'ask';set({agent:id,model:m.id,effort:m.defaultEffort??a.defaultEffort??'',permission,...(permission!=='full'?{retrySafeGit:false}:{})})}
  function changeModel(id){const m=selectedAgent.models.find(m=>m.id===id);set({model:id,effort:m?.defaultEffort??selectedAgent.defaultEffort??''})}
  useEffect(()=>{const handle=e=>{if(e.key==='Escape'&&!e.defaultPrevented&&!e.isComposing){if(confirmTier)setConfirmTier(false);else if(confirmUnverified)setConfirmUnverified(false);else if(view!=='edit')state.setEditorView('edit');else close()}};addEventListener('keydown',handle);return()=>removeEventListener('keydown',handle)},[view,confirmTier,confirmUnverified]);
  return <div className="m16-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}>
    <form className="m16-dialog m16-workbench-form" role="dialog" aria-modal="true" aria-label={state.editor.id?'编辑计划':'新建计划'} onSubmit={e=>{e.preventDefault();if(view!=='edit')return;setSubmitted(true);if(!error&&!active){if(draft.enabled&&last&&!verified)setConfirmUnverified(true);else confirmSave()}}}>
      <header className="m16-dialog-head"><div><h2>{state.editor.id?'编辑计划':'新建计划'}</h2><p>先设计、试运行，再启用。交互原型 · 不调用真实 AI 或任务。</p></div><button type="button" className="m16-icon-button" aria-label="关闭" onClick={close}><X size={20}/></button></header>
      <div className="m16-dialog-grid">
        <div className="m16-form-main">
          {view==='edit'&&<Field label="计划名称"><input autoFocus value={draft.name} onChange={e=>set({name:e.target.value})} placeholder="例如：每日研发摘要" maxLength={100}/></Field>}
          {view==='optimize'?<PromptOptimizationPanel draft={draft} projects={projects} onBack={()=>state.setEditorView('edit')} onRecord={state.recordOptimization} onApply={prompt=>{set({prompt});state.setEditorView('edit')}}/>:view==='trial'?<TrialSetupPanel draft={draft} projects={projects} error={trialValidation||state.trialError} defaultOutcome={state.demoDefault} active={active} onBack={()=>state.setEditorView('edit')} onStart={state.startTrial} onViewActive={state.openTrial}/>:<div className="m16-prompt-field"><div className="m16-prompt-holder"><SchedulePromptEditor label="任务提示词" placeholder="每次运行时，希望智能体做什么？" value={draft.prompt} onChange={prompt=>set({prompt})}/><button type="button" className="m16-prompt-ai-button" disabled={!draft.prompt.trim()||!boundAgent} onClick={()=>state.setEditorView('optimize')}><Sparkles size={14}/>AI 优化</button></div><small className="m16-prompt-support">支持普通任务的 Skill、@ 文件引用和工具能力。WillYou 负责定时触发；优化不会执行正式任务。</small></div>}
        </div>
        <div className="m16-form-settings">
          <section className="m16-form-section"><h3><Monitor size={17}/>任务配置</h3>
            <div className="m16-field"><span>运行主机</span><div className="m16-readonly"><Monitor size={16}/>此计算机</div></div>
            <Field label="项目（可选）" note={!draft.projectId?'归入未关联项目，使用适用的全局 Skill/MCP 和独立浏览器身份。':null}><select disabled={reuseBound} value={draft.projectId} onChange={e=>selectProject(e.target.value)}><option value="">不关联项目</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
            <Field label="任务去向"><select value={draft.destination} onChange={e=>{const dest=e.target.value;set({destination:dest,taskId:'',boundTask:null,cwd:null,...(dest==='existing'||dest==='reuse'&&draft.workspace==='per_run'?{workspace:'existing'}:{})})}}>{DESTINATIONS.map(([id,name])=><option value={id} key={id} disabled={draft.workspace==='per_run'&&id!=='new'}>{name}</option>)}</select></Field>
            {draft.destination==='existing'&&<Field label="继续的任务" note="沿用真实任务的当前配置与目录；重要配置变化需要重新确认。"><select value={draft.taskId} onChange={e=>bindTask(e.target.value)}><option value="">请选择任务</option>{tasks.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></Field>}
            {reuseBound&&<div className="m16-field"><span>已绑定任务</span><div className="m16-readonly">{draft.boundTask}</div></div>}
            {bound?<div className="m16-field"><span>实际工作目录</span><div className="m16-readonly m16-wrap">{workspacePath(draft,projects)}</div><small>沿用绑定目录，不迁移工作树。</small></div>:project?<><Field label="工作目录"><select value={draft.dirId} onChange={e=>set({dirId:e.target.value,workspace:'existing'})}>{dirs.map(d=><option key={d.id} value={d.id}>{d.label} · {d.vcs??'普通目录'}</option>)}</select></Field>{dir&&<div className="m16-dir-path" title={dir.path}>{dir.path}</div>}
              <Field label="工作区" note={draft.workspace==='dedicated'?'第一次实际运行时创建并保留，后续使用同一工作树。':draft.workspace==='per_run'?'每次运行从选定分支建立独立工作树。':null}><select value={draft.workspace} onChange={e=>set({workspace:e.target.value})}>{WORKSPACES.filter(([id])=>id==='existing'||dir?.vcs==='Git').map(([id,name])=><option key={id} value={id} disabled={id==='per_run'&&draft.destination!=='new'}>{name}</option>)}</select></Field>
              {draft.workspace!=='existing'&&<Field label="基准分支"><select value={draft.branch} onChange={e=>set({branch:e.target.value})}>{['main','develop','feature/0.1.7'].map(b=><option key={b}>{b}</option>)}</select></Field>}
            </>:<><Field label="通用工作目录"><select value={draft.standaloneMode} onChange={e=>set({standaloneMode:e.target.value})}><option value="managed">系统分配独立目录</option><option value="local">选择本机已有目录</option></select></Field>{draft.standaloneMode==='local'?<Field label="本机目录（合成路径）"><input value={draft.localPath} onChange={e=>set({localPath:e.target.value})} placeholder="/workspace/我的资料"/></Field>:<div className="m16-dir-path">首次运行时分配独立目录（合成）</div>}</>}
            <Field label="智能体"><div className="m16-select-icon">{boundAgent&&<AgentIcon tool={selectedAgent.tool} provider={provider(selectedAgent)} size={18}/>}<select value={draft.agent} disabled={bound} onChange={e=>changeAgent(e.target.value)}>{!boundAgent&&<option value="">智能体或供应商不可用</option>}{usableAgents.map(a=><option value={a.id} key={a.id}>{a.name}</option>)}</select></div></Field>
            <div className="m16-form-pair"><Field label="模型"><select value={draft.model} disabled={bound} onChange={e=>changeModel(e.target.value)}>{selectedAgent.models.map(m=><option value={m.id} key={m.id}>{m.name}</option>)}</select></Field><Field label="推理强度"><select value={draft.effort} disabled={bound||!efforts.length} onChange={e=>set({effort:e.target.value})}>{(!efforts.includes(draft.effort)||!efforts.length)&&<option value={draft.effort}>由执行器／供应商决定</option>}{efforts.map(e=><option key={e}>{e}</option>)}</select></Field></div>
          </section>
          <section className="m16-form-section m16-policy"><h3><ShieldCheck size={17}/>执行与通知</h3>
            <Field label="权限" note="沿用普通任务及插件最高允许档位；邮件发送始终需本人批准。"><select disabled={bound} value={draft.permission} onChange={e=>set({permission:e.target.value,...(e.target.value!=='full'?{retrySafeGit:false}:{})})}>{permissionsFor(draft.agent).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
            <label className="m16-checkbox"><input disabled={bound} type="checkbox" checked={draft.delegation} onChange={e=>set({delegation:e.target.checked})}/>启用多 Agent 委派</label>
            <label className="m16-checkbox"><input type="checkbox" disabled={draft.permission!=='full'} checked={!!draft.retrySafeGit} onChange={e=>set({retrySafeGit:e.target.checked})}/>Git 网络失败自动重试（完全访问，最多 2 次）</label>
            <label className="m16-checkbox"><input type="checkbox" checked={draft.successNotify} onChange={e=>set({successNotify:e.target.checked})}/>完成时也通知我</label>
            <small className="m16-form-note">失败、待处理和配置异常默认通知；开始、正常跳过不通知。</small>
            <label className="m16-checkbox"><input type="checkbox" checked={draft.enabled} onChange={e=>set({enabled:e.target.checked})}/>保存后启用</label>
          </section>
          <ScheduleFields draft={draft} setSchedule={setSchedule}/>
          <div className="m16-policy-inline"><Field label="错过执行后的宽限期" note="唤醒、重开时仅补最近一次；超过宽限则跳过。"><select value={draft.grace} onChange={e=>set({grace:Number(e.target.value)})}>{GRACE_OPTIONS.map(([n,label])=><option key={n} value={n}>{label}</option>)}</select></Field><div className="m16-detail-rule"><Clock3 size={14}/>前次或绑定任务尚未完成时跳过，不积压执行。</div></div>
        </div>
      </div>
      <footer className="m16-dialog-foot">{confirmTier?<><span className="m16-form-error m16-warn" role="status">请确认权限：{permissionLabel(priorTier)} → {permissionLabel(draft.permission)}。仅影响未来运行，不代替业务审批。</span><button type="button" className="m16-button" onClick={()=>{set({permission:priorTier,...(priorTier!=='full'?{retrySafeGit:false}:{})});setConfirmTier(false)}}>取消权限变更</button><button type="button" className="m16-button primary" onClick={()=>{if(!error&&!active)state.save(draft)}}>确认并保存</button></>:confirmUnverified?<><span className="m16-form-error m16-warn" role="status">当前版本未验证无人值守；仍启用将按未经验证的配置运行。</span><button type="button" className="m16-button" onClick={()=>{setConfirmUnverified(false);state.setEditorView('trial')}}>继续试运行</button><button type="button" className="m16-button primary" onClick={()=>{setConfirmUnverified(false);confirmSave()}}>仍然启用</button></>:<>{view!=='edit'?<><span className="m16-form-error">当前草稿尚未生效，优化和试运行均不改变正式计划。</span><button type="button" className="m16-button" onClick={()=>state.setEditorView('edit')}>返回编辑</button></>:<><span className={`m16-form-error ${submitted&&error||state.trialError?'m16-warn':''}`} role="status">{state.trialError||(submitted&&error?error:<><span className={`m16-wb-status ${statusClass}`}>{statusClass==='valid'?<CheckCircle2 size={15}/>:statusClass==='warning'?<AlertCircle size={15}/>:<Clock3 size={15}/>} {status}</span>{last&&<button className="m16-text-button" type="button" onClick={()=>state.openTrial(last.id)}>查看记录</button>}</>)}</span><button type="button" className="m16-button" onClick={close}>{last?'关闭草稿':'取消'}</button><button type="button" className="m16-text-button" onClick={state.retainDraft}>保留草稿</button><button type="button" className="m16-button" onClick={()=>active?state.openTrial(active.id):state.setEditorView('trial')}><Play size={15}/>{active?'查看试运行':'试运行'}</button><button className="m16-button primary" type="submit" disabled={!!active}>{draft.enabled?'保存并启用':state.editor.id?'保存修改':'创建计划'}</button></>}</>}</footer>
    </form>
  </div>;
}
function PlanList({state}){
  const [query,setQuery]=useState('');
  const all=state.plans.filter(p=>!p.archived),plans=state.plans.filter(p=>state.filter==='deleted'?p.archived:!p.archived&&(state.filter==='all'||state.filter==='enabled'&&p.enabled&&!p.ended&&!p.needsRepair||state.filter==='paused'&&!p.enabled&&!p.ended&&!p.needsRepair||state.filter==='ended'&&p.ended||state.filter==='repair'&&p.needsRepair)).filter(p=>[p.name,projectName(state.projects,p.projectId),agentTitle(p.agent)].join(' ').toLowerCase().includes(query.toLowerCase()));
  return <><div className="m16-page-head"><div><h1>全部计划</h1><p>使用普通智能体在计划时间执行任务，随时查看运行和结果。</p></div><button className="m16-button primary" onClick={state.create}><Plus size={17}/>新建计划</button></div>
    <div className="m16-overview"><div><span>启用的计划</span><b>{all.filter(p=>planDate(p)!=null).length}</b></div><div><span>进行中的运行</span><b>{state.runs.filter(r=>ACTIVE_RUNS.has(r.status)).length}</b></div><div><span>需处理或核对</span><b>{all.filter(p=>p.needsRepair).length+state.runs.filter(r=>['waiting','unknown'].includes(r.status)).length}</b></div></div>
    <div className="m16-list-tools"><div className="m16-filter">{[['all','全部'],['enabled','已启用'],['paused','已暂停'],['ended','已结束'],['repair','需确认'],['deleted','已删除']].map(([id,name])=><button key={id} className={state.filter===id?'selected':''} onClick={()=>state.setFilter(id)}>{name}</button>)}</div><label className="m16-search"><Search size={16}/><input aria-label="搜索计划" placeholder="搜索计划" value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
    <div className="m16-plan-list">{plans.length?plans.map(p=>{
      const last=state.runs.find(r=>r.planId===p.id);
      return <article className="m16-plan-row" key={p.id}><button className="m16-plan-main" onClick={()=>state.setSelected(p.id)}><span className="m16-clock-icon"><CalendarClock size={20}/></span><span><strong title={p.name}>{p.name}</strong><small>{projectName(state.projects,p.projectId)} · {scheduleLabel(p.schedule)}</small></span></button><div className="m16-plan-agent"><AgentCaption agentId={p.agent} modelId={p.model} effort={p.effort}/></div><div className="m16-next"><small>下次执行</small>{formatRunTime(planDate(p),p.schedule.zone)}</div><div className="m16-last"><small>最近运行</small>{last?<Status value={last.status}/>:'尚未运行'}</div>{p.archived||p.ended||p.needsRepair?<span className="m16-state-text">{planStatus(p)}</span>:<button className={`m16-switch ${p.enabled?'on':''}`} role="switch" aria-label={`${p.name}启用`} aria-checked={p.enabled} onClick={()=>state.toggle(p)}><i/></button>}<button className="m16-icon-button" aria-label={`查看${p.name}`} onClick={()=>state.setSelected(p.id)}><ChevronRight size={16}/></button></article>
    }):<div className="m16-empty"><CalendarClock size={32}/><h3>{query?'没有匹配的计划':'暂无计划'}</h3>{!query&&state.filter==='all'&&<button className="m16-button" onClick={state.create}>创建第一个计划</button>}</div>}</div>
  </>;
}
function PlanDetail({state,plan}){
  const busy=busyReason(state,plan,state.tasks),[simulation,setSimulation]=useState('due'),tab=state.planTab,verified=previewVerification(state,plan);
  const [more,setMore]=useState(false),menu=useRef(null),menuButton=useRef(null);
  useEffect(()=>setMore(false),[tab]);
  useEffect(()=>{if(!more)return;const outside=e=>{if(!menu.current?.contains(e.target))setMore(false)};const escape=e=>{if(e.key==='Escape'){setMore(false);menuButton.current?.focus()}};document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)};},[more]);
  const menuAction=fn=>{setMore(false);fn()};
  const planRuns=state.runs.filter(r=>r.planId===plan.id),latest=planRuns.slice().sort((a,b)=>(b.startedAt??b.scheduledFor)-(a.startedAt??a.scheduledFor))[0];
  return <><button className="m16-back" onClick={()=>state.setSelected(null)}><ArrowLeft size={15}/>全部计划</button>
    <div className="m16-page-head m16-detail-head"><div><div className="m16-plan-heading"><h1 title={plan.name}>{plan.name}</h1><span className="m16-plan-state"><span className={`m16-plan-dot ${planDate(plan)!=null?'enabled':''}`}/>{planStatus(plan)}</span></div><p>{scheduleLabel(plan.schedule)} · {projectName(state.projects,plan.projectId)} · 下次执行：{formatRunTime(planDate(plan),plan.schedule.zone)}</p></div>{!plan.archived&&<div className="m16-actions"><button className="m16-button" onClick={()=>state.edit(plan)}><Edit3 size={15}/>编辑</button><button className="m16-button" disabled={!!plan.needsRepair} onClick={()=>state.edit(plan,'trial')}><Play size={15}/>试运行</button><button className="m16-button primary" disabled={!!plan.needsRepair} title={busy||''} onClick={()=>state.launch(plan,'manual')}><Play size={15}/>立即运行</button><div className="m16-more-menu" ref={menu}><button ref={menuButton} className="m16-icon-button" aria-label="更多操作" aria-expanded={more} onClick={()=>setMore(v=>!v)}><MoreHorizontal size={18}/></button>{more&&<div>{!planEnded(plan)&&!plan.needsRepair&&<button className="m16-button" onClick={()=>menuAction(()=>state.toggle(plan))}>{plan.enabled?'暂停':'启用'}</button>}<button className="m16-button danger" onClick={()=>menuAction(()=>state.setDeleteId(plan.id))}>删除计划</button></div>}</div></div>}</div>
    <div className="m16-run-tabs m16-plan-tabs" role="tablist" aria-label="计划详情">{[['overview','概览'],['history','运行记录'],['config','计划配置'],['drafts','草稿与优化']].map(([id,label])=><button key={id} role="tab" aria-selected={tab===id} onClick={()=>state.setPlanTab(id)}>{label}</button>)}</div>
    {plan.needsRepair&&<div className="m16-repair"><div><b>需要重新确认计划配置</b><p>{plan.needsRepair.reason}。新触发已暂停，历史不变。</p></div><button className="m16-button" onClick={()=>plan.needsRepair.unavailable?state.edit(plan):state.setRepairId(plan.id)}>{plan.needsRepair.unavailable?'编辑并修正':'查看并重新确认'}</button></div>}
    {busy&&<p className="m16-inline-note">{busy}。立即运行不会重复启动。</p>}
    {tab==='overview'&&<><div className="m16-plan-overview-grid"><div className="m16-detail-card"><small>最近正式执行</small><h3>{latest?<Status value={latest.status}/>:'尚未运行'}</h3>{latest&&<p>{formatRunTime(latest.startedAt??latest.scheduledFor,latest.zone)}</p>}</div><div className="m16-detail-card"><small>下次执行</small><h3>{formatRunTime(planDate(plan),plan.schedule.zone)}</h3><p>{scheduleLabel(plan.schedule)}</p></div><div className="m16-detail-card"><small>当前版本 · v{plan.revision}</small><h3>{verified?'已验证无人值守':'未验证无人值守'}</h3><p>{verified?'历史试运行可查看；通过不保证未来无需人工。':'需对当前配置完成有效试运行。'}</p></div></div><div className="m16-history-head"><h2>最近运行记录</h2><button className="m16-text-button" onClick={()=>state.setPlanTab('history')}>查看全部<ChevronRight size={14}/></button></div><HistoryTable state={state} planId={plan.id} compact/></>}
    {tab==='history'&&<HistoryTable state={state} planId={plan.id}/>}
    {tab==='config'&&<div className="m16-detail-grid"><section className="m16-detail-card"><h3>计划配置</h3><dl>
      <dt>调度入口</dt><dd>{SCHEDULE_SOURCE_LABEL}（固定）</dd><dt>执行频率</dt><dd>{scheduleLabel(plan.schedule)}</dd><dt>下次执行</dt><dd>{formatRunTime(planDate(plan),plan.schedule.zone)}</dd><dt>时区</dt><dd>{plan.schedule.zone||'跟随本机'}</dd><dt>宽限期</dt><dd>{GRACE_OPTIONS.find(([n])=>n===plan.grace)?.[1]}</dd><dt>项目</dt><dd>{projectName(state.projects,plan.projectId)}</dd>
      <dt>任务去向</dt><dd>{DESTINATIONS.find(([id])=>id===plan.destination)?.[1]}</dd><dt>工作区</dt><dd>{workspaceTitle(plan)}{plan.workspace!=='existing'?` · 基准 ${plan.branch}`:''}<small>{workspacePath(plan,state.projects)}</small></dd><dt>权限</dt><dd>{permissionLabel(plan.permission)}</dd><dt>智能体</dt><dd><AgentCaption agentId={plan.agent} modelId={plan.model} effort={plan.effort}/></dd><dt>多 Agent 委派</dt><dd>{plan.delegation?'开启':'关闭'}</dd><dt>失败重试</dt><dd>{plan.retrySafeGit?'已启用 Git 自动重试':'未启用'}</dd><dt>完成通知</dt><dd>{plan.successNotify?'开启':'关闭'}</dd>
    </dl></section><section className="m16-detail-card"><h3>任务提示词</h3><PlanPrompt value={plan.prompt} onEdit={plan.archived?null:()=>state.edit(plan)}/><p className="m16-form-note">WillYou 内置调度是固定入口；本人授权仍保留待处理。</p></section></div>}
    {tab==='drafts'&&<DraftHistory state={state} planId={plan.id}/>}
    {(tab==='overview'||tab==='history')&&planDate(plan)!=null&&<div className="m16-sim-controls m16-plan-simulation"><select aria-label="模拟调度场景" value={simulation} onChange={e=>setSimulation(e.target.value)}>{[['due','准时到达'],['within','宽限期内唤醒'],['outside','长时间离线后唤醒'],['startup','启动失败后安全重试'],['unknown','提交结果未知'],['binding','绑定配置失效'],['unattended-resolved','已知业务规则 · 自动继续'],['unattended-question','缺少业务规则 · 汇报结果']].map(([id,name])=><option key={id} value={id}>{name}</option>)}</select><button className="m16-button m16-sim-button" onClick={()=>state.launch(plan,'scheduled',simulation)}>模拟触发</button></div>}
  </>;
}
function RecordedArtifact({artifact}){
  const [open,setOpen]=useState(false);
  return <div className="m16-artifact"><button className="m16-artifact-link" aria-expanded={open} onClick={()=>setOpen(!open)}><span className="m16-artifact-icon"><FileText size={19}/></span><span><b>{artifact.name}</b><small>{artifact.path} · 合成文件</small></span><span className="m16-artifact-action">{open?'收起':'查看文件'}<ChevronRight size={14}/></span></button>{open&&<pre>{artifact.text}</pre>}</div>;
}
function RunOutput({run}){
  const {result}=runRecord(run);
  const final=run.status==='completed'&&result?.kind==='final';
  const {status}=run;
  const messages={
    claimed:['等待派发','任务尚未开始，暂时没有执行结果。'],
    running:['任务正在执行','完成后可在这里查看最终结果。'],
    waiting:['等待你处理','完成本人操作后，智能体将继续本次任务。'],
    partial:['部分工具操作成功',run.reason||'部分工具已失败，不能认定整个目标完成。'],
    failed:['本次运行失败',run.reason||'执行失败，暂无最终结果。'],
    skipped:['本次未执行',run.reason||'本次计划未派发任务。'],
    stopped:['本次运行已停止',run.reason||'不会继续执行本次任务。'],
    unknown:['运行结果待核对',run.reason||'需先核对原提交结果，不能重复派发。'],
    completed:['任务已完成','本次运行暂无可显示的结果。可前往原任务核对记录。'],
  };
  return <section className="m16-run-output" aria-label="本次运行结果">
    {!final&&<div className={'m16-output-state '+status}><div className="m16-output-state-icon">{status==='failed'?<AlertCircle size={21}/>:<Hourglass size={21}/>}</div><div><b>{(messages[status]??[])[0]}</b><p>{(messages[status]??[])[1]}</p></div></div>}
    {result?.markdown?.length>0&&<><div className="m16-output-title"><h2>{final?'最终回复':'执行期间输出'}</h2><span>{final?'本次回合 · 最终结果':'部分内容 · 非最终结论'}</span></div><div className="m16-output-message"><M14RecordedOutput lines={result.markdown}/></div></>}
    {run.status==='partial'&&<div className="m16-output-state"><div><b>执行回执汇总</b><p>{run.reason??'部分成功、部分失败；请核对实际回执。'}</p></div></div>}
    {result?.artifacts?.length>0&&<div className="m16-run-artifacts"><h3>成果文件 <span>{result.artifacts.length}</span></h3>{result.artifacts.map(artifact=><RecordedArtifact artifact={artifact} key={artifact.path}/>)}</div>}
  </section>;
}
function RunProcess({run}){
  const {events,result}=runRecord(run);
  const confirmed=confirmedTurn(run);
  return <div className="m16-run-process" aria-label="本次执行过程">
    {!confirmed&&<p className="m16-inline-note">尚无已确认的任务回合，以下只显示调度记录，不把计划提示词当作已发送的消息。</p>}
    <M14RecordedTimeline prompt={confirmed?run.prompt:null} startedLabel={formatRunTime(run.startedAt,run.zone)} events={events.map(e=>{const timeLabel=e.at==null?null:new Intl.DateTimeFormat('zh-CN',{timeZone:run.zone||undefined,hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(e.at);return {...e,timeLabel}})} lines={result?.markdown??[]} partial={result?.kind==='partial'}/>
    {!events.length&&<div className="m16-empty">暂无执行过程</div>}
  </div>;
}
function RunConfiguration({run}){
  return <details className="m16-run-config"><summary><ChevronRight size={15}/>本次运行配置 <span>时间、工作区、权限等</span></summary><div><dl>
    <dt>{run.trigger==='trial'?'试运行提交时间':'计划触发时间'}</dt><dd>{formatRunTime(run.scheduledFor,run.zone)}</dd><dt>实际开始</dt><dd>{formatRunTime(run.startedAt,run.zone)}</dd><dt>结束时间</dt><dd>{formatRunTime(run.finishedAt,run.zone)}</dd><dt>运行身份</dt><dd>{run.id} · 尝试 {run.attempts} 次</dd><dt>关联任务</dt><dd>{confirmedTurn(run)?run.taskId:run.taskId?'尚无确认回执':'未派发任务'}</dd><dt>本次回合</dt><dd>{run.turnId??'尚无确认回执'}</dd><dt>工作目录</dt><dd>{run.cwd??'—'}</dd>{run.branch&&<><dt>工作树分支</dt><dd>{run.branch}</dd><dt>基准提交</dt><dd>{run.baseCommit}</dd></>}<dt>权限</dt><dd>{permissionLabel(run.permission)} · {run.delegation?'委派开启':'单 Agent'}</dd>{run.runtimeContext&&<><dt>调度入口</dt><dd>{SCHEDULE_SOURCE_LABEL}（固定）</dd><dt>宿主执行上下文</dt><dd>{run.runtimeContext}</dd></>}<dt>提示词快照</dt><dd>{run.prompt}</dd>
    </dl>{run.missedFrom&&<p className="m16-form-note">离线期间更早时点合并跳过：{formatRunTime(run.missedFrom,run.zone)} 起</p>}</div></details>;
}
function RunActions({run,state,plan}){
  const safeRetry=!!plan&&run.status==='failed'&&!plan.archived&&!plan.needsRepair&&!busyReason(state,plan,state.tasks);
  return <div className="m16-actions">
    {ACTIVE_RUNS.has(run.status)&&run.status!=='unknown'&&<button className="m16-button" onClick={()=>state.settle(run.id,'stopped')}><X size={15}/>停止本次运行</button>}
    {safeRetry&&<button className="m16-button" onClick={()=>{state.launch(plan,'manual');state.setRunId(null)}}><Play size={15}/>再次运行（新记录）</button>}
    {confirmedTurn(run)&&<button className="m16-button primary" onClick={()=>state.setTaskView(true)}>查看完整任务<ArrowUpRight size={16}/></button>}
  </div>;
}
function RunInteraction({state,run}){
  return <>
    {run.status==='waiting'&&<div className="m16-repair m16-run-wait"><div><b>{run.approval?.text??'待用户处理'}</b><p>未处理前不会自行批准或执行等待中的操作。</p></div><button className="m16-button primary" onClick={()=>state.settle(run.id,'running')}>本人处理完成（合成）</button></div>}
    {run.status==='unknown'&&<div className="m16-repair m16-run-wait"><div><b>核对原提交结果</b><p>只查询原回执，不能再次派发原请求。</p></div><div className="m16-actions"><button className="m16-button" onClick={()=>state.settle(run.id,'running')}>原回执已确认</button><button className="m16-button" onClick={()=>state.settle(run.id,'failed')}>已核明终态失败</button></div></div>}
  </>;
}
function RunSimulation({state,run}){
  if(!['claimed','running'].includes(run.status))return null;
  return <details className="m16-run-config m16-simulation-panel"><summary><ChevronRight size={15}/>原型演示控制 <span>仅改变合成记录</span></summary><div className="m16-actions">
    <button className="m16-button" onClick={()=>state.settle(run.id,'waiting','plugin')}>插件审批</button><button className="m16-button" onClick={()=>state.settle(run.id,'waiting','mail')}>邮件审批</button><button className="m16-button" onClick={()=>state.settle(run.id,'waiting','login')}>等待本人登录</button><button className="m16-button" onClick={()=>state.settle(run.id,'completed')}>完成</button><button className="m16-button" onClick={()=>state.settle(run.id,'failed')}>失败</button>
  </div></details>;
}
function RunDetail({state,run}){
  const tab=state.runTab,setTab=state.setRunTab;
  const plan=state.plans.find(p=>p.id===run.planId),history=orderedPlanRuns(state.runs,run.planId),index=history.findIndex(r=>r.id===run.id),running=ACTIVE_RUNS.has(run.status);
  return <section className="m16-run-page" aria-label="运行详情">
    <div className="m16-run-navigation"><button className="m16-back" onClick={state.backFromRecord}><ArrowLeft size={15}/>返回运行记录</button><div className="m16-run-pagination"><button aria-label="上一条运行记录" title="较新的运行记录" className="m16-icon-button" disabled={index<=0} onClick={()=>state.setRunId(history[index-1].id)}><ChevronLeft size={18}/></button><span>第 {index+1} / {history.length} 条</span><button aria-label="下一条运行记录" title="较早的运行记录" className="m16-icon-button" disabled={index>=history.length-1} onClick={()=>state.setRunId(history[index+1].id)}><ChevronRight size={18}/></button></div></div>
    <div className="m16-run-heading"><div><div className="m16-run-kicker">运行详情 · {run.trigger==='manual'?'手动运行':'定时运行'}</div><h1 title={run.title}>{run.title}</h1><div className="m16-run-summary"><Status value={run.status}/><span>{formatRunTime(run.scheduledFor,run.zone)}</span>{run.startedAt!=null&&<span>{running?'尚未结束':formatDuration(run)}</span>}</div></div><div className="m16-actions">{plan&&<button className="m16-button" onClick={()=>state.setSelected(plan.id)}>返回所属计划</button>}<RunActions run={run} state={state} plan={plan}/></div></div>
    <div className="m16-run-facts"><div><small>智能体 · 模型</small><AgentCaption agentId={run.agent} modelId={run.model} effort={run.effort}/></div><div><small>实际开始</small><b>{formatRunTime(run.startedAt,run.zone)}</b></div><div><small>结束时间</small><b>{formatRunTime(run.finishedAt,run.zone)}</b></div></div>
    <RunInteraction state={state} run={run}/>
    <div role="tablist" aria-label="查看本次运行" className="m16-run-tabs">
      <button type="button" role="tab" id="m16-result-tab" aria-controls="m16-run-panel" aria-selected={tab==='result'} onClick={()=>setTab('result')}><FileText size={16}/>运行结果</button>
      <button type="button" role="tab" id="m16-process-tab" aria-controls="m16-run-panel" aria-selected={tab==='process'} onClick={()=>setTab('process')}><ListChecks size={16}/>执行过程</button>
      <span>本次运行 · 合成示例</span>
    </div>
    <div role="tabpanel" id="m16-run-panel" aria-labelledby={tab==='result'?'m16-result-tab':'m16-process-tab'} className="m16-run-panel">{tab==='result'?<RunOutput run={run}/>:<RunProcess run={run}/>}</div>
    <RunConfiguration run={run}/><RunSimulation state={state} run={run}/>
  </section>;
}
function LinkedRunTask({state,run}){
  return <section className="m16-run-page m16-linked-task" aria-label="本次任务回合预览"><button className="m16-back" onClick={()=>state.setTaskView(false)}><ArrowLeft size={15}/>返回运行记录</button><div className="m16-run-heading"><div><div className="m16-run-kicker">统一任务区 · 本次回合预览（合成）</div><h1 title={run.title}>{run.title}</h1><div className="m16-run-summary"><Status value={run.status}/><span>{projectName(state.projects,run.projectId)}</span></div></div></div><div className="m16-inline-note">定位到原任务中的本次定时运行。这里展示同一回合的原消息与结果，不是新建会话。</div><RunProcess run={run}/><RunConfiguration run={run}/></section>;
}
function TrialDetail({state,run}) {
  const session=state.workbench.sessions[run.draftKey],fresh=trialIsCurrent(run,session,state.projects),active=TRIAL_ACTIVE.has(run.status);
  const [tab,setTab]=useState(()=>defaultRunTab(run.status)),[showTask,setShowTask]=useState(false),[confirm,setConfirm]=useState(false);
  useEffect(()=>{setTab(defaultRunTab(run.status));setConfirm(false)},[run.id,run.status]);
  const interaction=run.questionCount+run.approvalCount;
  const eligible=canAdoptTrial(run,session,state.projects,state.plans,state.workbench.trials);
  const saveError=session?validateDraft({...session.draft,enabled:true},state.projects,[...state.tasks,...Object.values(state.reuseTasks??{})]):'草稿不可用';
  const valid=eligible&&!saveError;
  const previous=session?.id?state.plans.find(p=>p.id===session.id):null;
  const stalePlan=!!session?.id&&(!previous||previous.archived||previous.revision!==session.baseRevision);
  const canEdit=!!session&&!session.publishedPlanId&&!stalePlan;
  const attendance=interaction?'warning':run.status==='completed'?'valid':'';
  const historical=!!session?.publishedPlanId||stalePlan||!fresh,adopted=session?.adoptedTrialId===run.id;
  const attendanceTitle=historical?(adopted?'本次试运行曾被采用验证':run.status==='completed'&&!interaction?'历史试运行 · 无人工干预':'历史试运行 · 未验证无人值守'):interaction?'尚未验证无人值守':run.status==='completed'?'本轮无人工干预 · 待你确认':'等待本轮执行结果';
  const attendanceText=interaction?`本轮有 ${run.questionCount} 次业务问答、${run.approvalCount} 次本人授权。完成任务不等于已验证无人值守；补齐规则后重新试跑，必要授权仍保留。`:run.status==='completed'?'本轮合成试跑由 WillYou 提供固定调度信息，未出现业务问答或审批；请审阅实际结果。本次通过不保证以后每次都不需要人工处理。':'正式实现中，只有实际工具和 Agent 回执收口才认定执行完成。';
  return <section className="m16-run-page m16-trial-page" aria-label="试运行详情">
    <div className="m16-run-navigation"><button type="button" className="m16-back" onClick={showTask?()=>setShowTask(false):state.backFromRecord}><ArrowLeft size={15}/>{showTask?'返回试运行记录':'返回运行记录'}</button><span className="m16-wb-badge"><Play size={13}/>第 {run.trialNumber} 次试运行 · {draftPlanId(session)?'已关联计划':'未发布计划'} · 合成</span></div>
    <div className="m16-run-heading"><div><div className="m16-run-kicker">{showTask?'独立测试会话':'试运行详情'} · 未计入正式计划</div><h1 title={run.title}>{run.title}</h1><div className="m16-run-summary"><Status value={run.status}/><span>{formatRunTime(run.startedAt,run.zone)}</span><span>{active?'尚未结束':formatDuration(run)}</span></div></div><div className="m16-actions">
      {active&&run.status!=='unknown'&&<button type="button" className="m16-button" onClick={()=>state.settleTrial(run.id,'stopped')}><X size={15}/>停止试运行</button>}
      {canEdit&&<button type="button" className="m16-button" onClick={()=>state.resumeDraft(run.draftKey)}><Edit3 size={15}/>返回修改</button>}
      {!active&&canEdit&&<button type="button" className="m16-button" onClick={()=>state.resumeDraft(run.draftKey,'trial')}><Play size={15}/>再次试运行</button>}
      {draftPlanId(session)&&<button type="button" className="m16-button" onClick={()=>state.setSelected(draftPlanId(session))}>返回所属计划</button>}
      {!showTask&&<button type="button" className="m16-button" onClick={()=>setShowTask(true)}>查看完整测试任务<ArrowUpRight size={15}/></button>}
    </div></div>
    <div className="m16-run-facts"><div><small>智能体 · 模型</small><AgentCaption agentId={run.agent} modelId={run.model} effort={run.effort}/></div><div><small>试运行工作区</small><b>{run.environment==='worktree'?'独立 Git Worktree':'当前配置的项目／本机目录'}</b><small title={run.cwd}>{run.cwd}</small></div><div><small>实际开始 / 结束</small><b>{formatRunTime(run.startedAt,run.zone)}</b><small>{formatRunTime(run.finishedAt,run.zone)}</small></div></div>
    <p className="m16-wb-trial-note">正式触发入口固定为 WillYou 内置定时任务。本次为冻结草稿的独立即时试跑，不创建或启用正式计划；原型不调用模型或修改文件。</p>
    {run.status==='waiting'&&run.awaiting==='question'&&<TrialQuestionCard key={run.id} run={run} onAnswer={answer=>state.answerQuestion(run.id,answer)} onSkip={()=>state.settleTrial(run.id,'failed')}/>}
    {run.status==='waiting'&&run.awaiting==='approval'&&<div className="m16-wb-notice warning"><ShieldCheck size={18}/><div><b>等待本人授权（合成）</b><small>这不是可以自动代答的普通问题。须由本人处理，试跑结果会注明人工授权次数。</small></div><button type="button" className="m16-button primary" onClick={()=>state.settleTrial(run.id,'running')}>本人批准继续（合成）</button></div>}
    {run.status==='unknown'&&<div className="m16-wb-notice warning"><AlertCircle size={18}/><div><b>原试运行回执待核对</b><small>只有核明原结果才可以继续，不自动重复提交。</small></div><button type="button" className="m16-button" onClick={()=>state.settleTrial(run.id,'failed')}>核明失败（合成）</button></div>}
    <div className={`m16-wb-attendance ${attendance}`}><div>{attendance==='valid'?<CheckCircle2 size={20}/>:attendance==='warning'?<AlertCircle size={20}/>:<Clock3 size={20}/>}<div><b>{attendanceTitle}</b><p>{historical?'本记录保留当时的配置及执行结果。当前正式版本是否已验证，请返回计划概览查看。':attendanceText}</p>{run.answer&&<small>已回答：{run.answer.text}</small>}{run.decisionApplied&&<p>本次决定已补入草稿；需要按新提示词重新试跑。</p>}{!fresh&&canEdit&&<p>当前草稿的执行配置已修改，不能直接采用这次测试结果。</p>}{stalePlan&&canEdit&&<p>正式计划已更新，请重新打开当前版本编辑，避免覆盖其他变更。</p>}{eligible&&saveError&&<p role="status">正式启用前请完善设置：{saveError}</p>}{!eligible&&fresh&&canEdit&&run.status==='completed'&&!interaction&&!stalePlan&&<p>请先查看最新试运行记录，再确认启用。</p>}</div></div>{valid&&!showTask&&<button type="button" className="m16-button primary" onClick={()=>setConfirm(true)}><CheckCircle2 size={15}/>采用此版本并启用</button>}</div>
    {run.answer&&!run.decisionApplied&&canEdit&&!active&&<div className="m16-wb-notice"><MessageCircle size={18}/><div><b>将试跑决定加入提示词</b><small>{run.answer.rule}</small><small>加入规则后，前次试跑结果不再适用于新草稿。</small></div><button type="button" className="m16-button primary" onClick={()=>state.useTrialDecision(run.id)}>补入草稿</button></div>}
    {confirm&&<section className="m16-wb-trial-confirm" aria-label="确认启用本次试运行版本"><h3>确认保存并启用正式计划</h3><p>采用当前匹配的第 {run.trialNumber} 次试跑配置：{session?.draft.name} · {session&&scheduleLabel(session.draft.schedule)} · {permissionLabel(run.permission)}。正式执行仍使用计划配置，试运行工作区不会自动合入正式目录。</p>{session&&session.priorTier!==run.permission&&<p>本次还将确认权限变更：{permissionLabel(session.priorTier)} → {permissionLabel(run.permission)}。</p>}{saveError||state.trialError?<p role="alert">{state.trialError||saveError}</p>:null}<div className="m16-actions"><button type="button" className="m16-button" onClick={()=>setConfirm(false)}>取消</button><button type="button" className="m16-button primary" disabled={!valid} onClick={()=>state.adoptTrial(run.id)}>确认启用</button></div></section>}
    {showTask?<><div className="m16-inline-note">查看本次独立测试会话的同一回合；不会出现在普通项目任务列表。</div><RunProcess run={run}/><RunConfiguration run={run}/></>:<><div role="tablist" aria-label="查看试运行" className="m16-run-tabs"><button type="button" role="tab" aria-selected={tab==='result'} onClick={()=>setTab('result')}><FileText size={16}/>运行结果</button><button type="button" role="tab" aria-selected={tab==='process'} onClick={()=>setTab('process')}><ListChecks size={16}/>执行过程</button><span>原型合成 · 独立记录</span></div>
    <div role="tabpanel" className="m16-run-panel">{tab==='result'?<><RunOutput run={run}/><TrialReceipts run={run}/></>:<RunProcess run={run}/>}</div><RunConfiguration run={run}/></>}
  </section>;
}
function Notices({state}){
  return <section aria-label="通知与待处理"><div className="m16-page-head"><div><h1>通知与待处理</h1><p>合成通知记录；关闭通知不会删除运行历史。</p></div></div>{state.notifications?.length?state.notifications.map(n=><button key={n.key} className="m16-notice-row" onClick={()=>state.openNotice(n)}><Bell size={15}/><span>{n.text}<small>{formatRunTime(n.at)}</small></span><ChevronRight size={15}/></button>):<p>暂无通知或待处理事项</p>}</section>;
}
export function M16ScheduleWorkspace({state,dark,onTheme}){
  const plan=state.plans.find(p=>p.id===state.selected),run=state.runs.find(r=>r.id===state.runId),repair=state.plans.find(p=>p.id===state.repairId),trial=state.workbench.trials.find(r=>r.id===state.workbench.trialId),optimization=state.workbench.optimizations.find(r=>r.snapshot.id===state.optimizationId);
  return <section className="m16-workspace" aria-label="M16 定时任务原型"><div className="m16-topline"><span>定时任务 · 计划与运行记录优化原型（合成）</span><button className="m16-text-button" onClick={onTheme}>{dark?'浅色':'深色'}主题</button></div><div className="m16-content">{state.hint&&<div className="m16-hint" role="status">{state.hint}</div>}{optimization?<OptimizationRecord state={state} record={optimization}/>:trial?<TrialDetail key={trial.id} state={state} run={trial}/>:run?(state.taskView&&confirmedTurn(run)?<LinkedRunTask key={run.id} state={state} run={run}/>:<RunDetail key={run.id} state={state} run={run}/>):state.noticeOpen?<Notices state={state}/>:state.historyOpen?<><div className="m16-page-head"><div><h1>运行记录</h1><p>查看所有计划的定时执行、立即运行及独立试运行。</p></div></div><HistoryTable state={state}/></>:state.workbench.showHistory?<DraftHistory state={state}/>:plan?<PlanDetail key={plan.id} state={state} plan={plan}/>:<PlanList state={state}/>}</div>
    {state.editor&&<Editor key={state.editor.key} state={state}/>}
    {repair&&<div className="m16-backdrop"><section className="m16-dialog m16-delete-dialog" role="alertdialog" aria-label="重新确认计划"><header className="m16-dialog-head"><h2>重新确认计划配置</h2></header><p>当前绑定配置已变化（合成）。原智能体：{agentTitle(repair.needsRepair.previous)}；新智能体：{agentTitle(repair.needsRepair.pendingAgent)}；权限：{permissionLabel(repair.permission)} → {permissionLabel(repair.needsRepair.pending?.permission??'ask')}。目录：{repair.cwd??workspacePath(repair,state.projects)} → {repair.needsRepair.pending?.cwd??workspacePath(repair,state.projects)}。确认后按新配置和未来日程运行，不改写历史。</p><footer className="m16-dialog-foot"><button className="m16-button" onClick={()=>state.setRepairId(null)}>暂不确认</button><button className="m16-button primary" onClick={state.reconfirm}>确认变化</button></footer></section></div>}
    {state.deleteId&&<div className="m16-backdrop"><section className="m16-dialog m16-delete-dialog" role="alertdialog" aria-label="删除定时计划"><header className="m16-dialog-head"><h2>删除定时计划？</h2></header><p>停止未来触发，不中断已开始的运行。历史、实际任务、文件及工作树保留。</p><footer className="m16-dialog-foot"><button className="m16-button" onClick={()=>state.setDeleteId(null)}>取消</button><button className="m16-button danger-fill" onClick={state.remove}>删除计划</button></footer></section></div>}
  </section>;
}
