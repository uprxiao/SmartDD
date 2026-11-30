import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {makeAutoObservable,runInAction,toJS} from 'mobx';
import {observer} from 'mobx-react-lite';
import {Bell,Clock,FileText,List,ListChecks,Pause,Play,Plus,Sparkles,X} from 'lucide-react';
import {rpc,events} from '@renderer/lib/ipc';
import {navigation} from '@renderer/core/navigation';
import {agentTasksStore} from '@renderer/core/agent-tasks-store';
import {useAgents} from '@renderer/lib/hooks/useAgents';
import {useProject,useProjectList} from '@renderer/lib/hooks/useProjects';
import {AgentModelPicker} from '@renderer/features/agent-tasks/agent-model-picker';
import {providerModelOptions,isClaudeSubscription} from '@shared/agent-model-choice';
import {scheduleConfigSchema,newScheduleConfig,newSchedule,defaultScheduleGrace,scheduleGraceOptions,scheduleGraceSchema,type ScheduleGrace,type Schedule,type ScheduleConfig,type SchedulePlan} from '@shared/schedule';
import {scheduleChangedEvent,scheduleOpenEvent} from '@shared/events';
import {ScheduleTimePicker} from './time-picker';
import {SchedulePromptEditor} from './prompt-editor';
import {preferredScheduleOptimizationModel,type ScheduleOptimizationSelection,type ScheduleWorkbenchDraft,type ScheduleTrialEnvironment} from '@shared/schedule-workbench';
import {ScheduleOptimizationPane,ScheduleTrialSetup,ScheduleWorkbenchHistory,ScheduleWorkbenchRunPage,type WorkbenchList} from './workbench';
import {PlanHeader,PlanOverview,PlanConfiguration,type PlanTab} from './plan-detail';
import {RunHistory,useScheduleRead,emptyHistorySelection,type HistorySelection} from './run-history';
import {RunDetailHeader,ScheduleRunBody,fixedScheduleLabel} from './run-detail';
import {date,effortName,frequency,planState,stateName,associatedPlanId,draftStatus} from './presentation';
import type {ScheduleHistoryRow} from '@shared/schedule-history';
import './workspace.css';

class ViewState{
  plans:Awaited<ReturnType<typeof rpc.schedule.list>>=[];notices:Awaited<ReturnType<typeof rpc.schedule.notices>>=[];
  showNotices=false;showWorkbench=false;showHistory=false;workbenchRunId:string|null=null;runPlanId:string|null=null;
  workbench:WorkbenchList={drafts:[],runs:[]};editingDraft:ScheduleWorkbenchDraft|null=null;selectedPlan:SchedulePlan|null=null;
  planId:string|null=null;planTab:PlanTab='overview';runId:string|null=null;editing:SchedulePlan|null|undefined=undefined;editMode:'edit'|'trial'='edit';
  error='';workbenchError='';historySelections:Record<string,HistorySelection>={};historyPage:ScheduleHistoryRow[]=[];
  private refreshPromise?:Promise<void>;private refreshQueued=false;
  constructor(){makeAutoObservable<this,'refreshPromise'|'refreshQueued'>(this,{refreshPromise:false,refreshQueued:false});}
  async refresh(){
    if(this.refreshPromise){this.refreshQueued=true;return this.refreshPromise;}
    this.refreshPromise=(async()=>{
      do{
        this.refreshQueued=false;
        const [plans,notices,workbench]=await Promise.allSettled([rpc.schedule.list(true),rpc.schedule.notices(),rpc.schedule.listWorkbench()]);
        runInAction(()=>{
          if(plans.status==='fulfilled')this.plans=plans.value;
          if(notices.status==='fulfilled')this.notices=notices.value;
          this.error=plans.status==='rejected'?String(plans.reason):notices.status==='rejected'?String(notices.reason):'';
          if(workbench.status==='fulfilled'){this.workbench=workbench.value;this.workbenchError='';}
          else this.workbenchError=String(workbench.reason);
        });
      }while(this.refreshQueued);
    })().finally(()=>{this.refreshPromise=undefined;});
    return this.refreshPromise;
  }
  open(id:string|null,runId:string|null=null){
    this.showNotices=false;this.showWorkbench=false;this.showHistory=false;this.workbenchRunId=null;this.planId=id;
    this.historyPage=[];this.planTab=runId?'history':'overview';this.runId=runId;this.runPlanId=runId?id:null;this.editing=undefined;this.editingDraft=null;this.selectedPlan=null;
    if(id&&!this.plans.some(p=>p.id===id))void rpc.schedule.get(id,false).then(r=>runInAction(()=>{if(this.planId===id)this.selectedPlan=r.plan;})).catch(()=>runInAction(()=>{if(this.planId===id)this.error='原计划已不可用';}));
  }
  selectTab(tab:PlanTab){this.planTab=tab;this.backFromRun();}
  openHistory(){this.open(null);this.showHistory=true;}
  openNotices(){this.open(null);this.showNotices=true;}
  openWorkbench(runId:string|null=null){this.open(null);this.showWorkbench=true;this.workbenchRunId=runId;void this.refresh();}
  openDraftsFor(draft:ScheduleWorkbenchDraft){const id=associatedPlanId(draft);if(id){this.open(id);this.planTab='drafts';void this.refresh();}else this.openWorkbench();}
  openTrialResult(runId:string,draft:ScheduleWorkbenchDraft){const id=associatedPlanId(draft);if(id){this.open(id);this.planTab='history';}else this.openHistory();this.openWorkbenchRecord(runId);}
  openRun(row:ScheduleHistoryRow,rows?:ScheduleHistoryRow[]){if(rows)this.historyPage=rows;this.runPlanId=row.planId;this.runId=row.trigger==='trial'?null:row.runId;this.workbenchRunId=row.trigger==='trial'?row.runId:null;this.dismiss();}
  adjacentRun(offset:number){const id=this.runId??this.workbenchRunId,index=this.historyPage.findIndex(row=>row.runId===id);return index>=0?this.historyPage[index+offset]:undefined;}
  openNoticeRun(planId:string,runId:string){this.historyPage=[];this.runId=runId;this.runPlanId=planId;this.workbenchRunId=null;}
  openWorkbenchRecord(runId:string){this.historyPage=[];this.workbenchRunId=runId;this.runId=null;this.runPlanId=null;this.dismiss();}
  backFromRun(){this.historyPage=[];this.runId=null;this.workbenchRunId=null;this.runPlanId=null;}
  historySelection(id:string|null,compact=false):HistorySelection{return this.historySelections[(compact?'overview:':'history:')+(id??'all')]??emptyHistorySelection();}
  updateHistory(id:string|null,compact:boolean,patch:Partial<HistorySelection>){const key=(compact?'overview:':'history:')+(id??'all');this.historySelections[key]={...this.historySelection(id,compact),...patch};}
  edit(p:SchedulePlan|null,mode:'edit'|'trial'='edit'){this.editing=p;this.editMode=mode;this.editingDraft=null;this.error='';}
  editDraft(draft:ScheduleWorkbenchDraft){
    const plans=this.selectedPlan&&!this.plans.some(p=>p.id===this.selectedPlan?.id)?[...this.plans,this.selectedPlan]:this.plans;
    if(draftStatus(draft,plans)!=='editing'){this.error='该草稿属于旧版本，只能查看或复制；请重新编辑当前正式计划。';return;}
    this.editingDraft=draft;this.editing=plans.find(p=>p.id===draft.basePlanId)??null;this.editMode='edit';this.error='';
  }
  dismiss(){this.editing=undefined;this.editingDraft=null;this.editMode='edit';}
}
export const scheduleView=new ViewState();
export function useScheduleEvents(){useEffect(()=>{const off=events.on(scheduleChangedEvent,()=>void scheduleView.refresh()),open=events.on(scheduleOpenEvent,value=>{if(value.taskId&&value.turnId&&agentTasksStore.tasks.some(t=>t.taskId===value.taskId)){navigation.openAgentTask(value.taskId,false,{turnId:value.turnId,requestId:value.requestId});}else{scheduleView.open(value.planId,value.runId??null);navigation.navigate('scheduled');}});return()=>{off();open();};},[]);}
export const ScheduleSidebar=observer(function ScheduleSidebar(){
  useEffect(()=>{void scheduleView.refresh();},[]);
  const openPlan=(p:SchedulePlan,description:string)=> <button className="schedule-side-entry" aria-current={scheduleView.planId===p.id?'page':undefined} key={p.id} onClick={()=>scheduleView.open(p.id)}><Clock size={17}/><span className="schedule-side-copy"><span className="schedule-side-name" title={p.config.title}>{p.config.title}</span><small>{description}</small></span></button>;
  return <aside className="sidebar scheduled-sidebar">
    <div className="reference-sidebar-head"><h2 className="workspace-picker">定时任务</h2></div>
    <nav className="reference-primary" aria-label="计划导航">
      <button className="nav-row" onClick={()=>scheduleView.edit(null)}><Plus size={17}/>新建计划</button>
      <button className="nav-row" aria-current={!scheduleView.showNotices&&!scheduleView.showWorkbench&&!scheduleView.showHistory&&!scheduleView.planId?'page':undefined} onClick={()=>scheduleView.open(null)}><List size={17}/>全部计划 <span className="schedule-nav-count">{scheduleView.plans.filter(p=>!p.archived).length}</span></button>
      <button className="nav-row" aria-current={scheduleView.showHistory?'page':undefined} onClick={()=>scheduleView.openHistory()}><ListChecks size={17}/>运行记录</button>
      <button className="nav-row" aria-current={scheduleView.showWorkbench?'page':undefined} onClick={()=>scheduleView.openWorkbench()}><FileText size={17}/>草稿与优化 <span className="schedule-nav-count">{scheduleView.workbench.drafts.filter(d=>!d.publishedPlanId).length}</span></button>
    </nav>
    <div className="reference-projects schedule-sidebar-scroll">
      <p className="reference-project-heading">即将执行</p>
      {[...scheduleView.plans].filter(p=>!p.archived&&p.enabled&&p.nextDue!==null).sort((a,b)=>a.nextDue!-b.nextDue!).map(p=>openPlan(p,date(p.nextDue)))}
      <nav className="reference-primary schedule-notice-nav" aria-label="通知导航"><button className="nav-row" aria-current={scheduleView.showNotices?'page':undefined} onClick={()=>scheduleView.openNotices()}><Bell size={17}/>通知与待处理 <span className="schedule-nav-count">{scheduleView.notices.length}</span></button></nav>
      <p className="reference-project-heading">计划与历史</p>
      {scheduleView.plans.filter(p=>!p.archived&&(!p.enabled||p.nextDue===null)).map(p=>openPlan(p,planState(p)))}
    </div>
  </aside>;
});
type ScheduleConfirmation={message:string;title:string;destructive:boolean;resolve:(allowed:boolean)=>void};
function useScheduleConfirmation(){
  const [value,setValue]=useState<ScheduleConfirmation|null>(null),pending=useRef<ScheduleConfirmation|null>(null);
  const answer=(allowed:boolean)=>{const q=pending.current;pending.current=null;setValue(null);q?.resolve(allowed);};
  useEffect(()=>()=>{pending.current?.resolve(false);pending.current=null;},[]);
  const ask=(message:string,title='确认操作',destructive=false)=>new Promise<boolean>(resolve=>{
    pending.current?.resolve(false);const q={message,title,destructive,resolve};pending.current=q;setValue(q);
  });
  const dialog=value&&<div className="schedule-confirm-overlay" onClick={e=>{if(e.target===e.currentTarget)answer(false);}}>
    <section className="schedule-confirm" role="alertdialog" aria-modal="true" aria-label={value.title} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();answer(false);}}}>
      <h3>{value.title}</h3><p>{value.message}</p><footer><button autoFocus onClick={()=>answer(false)}>取消</button><button className={value.destructive?'schedule-danger':'schedule-primary'} onClick={()=>answer(true)}>确认</button></footer>
    </section>
  </div>;
  return{ask,dialog};
}
function ScheduleForm({plan,initialDraft,initialMode,onSaved}:{plan:SchedulePlan|null;initialDraft:ScheduleWorkbenchDraft|null;initialMode:'edit'|'trial';onSaved:(p:SchedulePlan)=>void}){
  const confirmation=useScheduleConfirmation();
  const {data:projects}=useProjectList(),{data:agents}=useAgents();
  const [config,setConfig]=useState<ScheduleConfig>(()=>initialDraft?toJS(initialDraft.config):plan?toJS(plan.config):newScheduleConfig());
  const [schedule,setSchedule]=useState<Schedule>(()=>initialDraft?toJS(initialDraft.schedule):plan?toJS(plan.schedule):newSchedule());
  const [grace,setGrace]=useState<ScheduleGrace>(initialDraft?.grace??plan?.grace??defaultScheduleGrace);const [enabled,setEnabled]=useState(initialDraft?.enabled??plan?.enabled??true),[error,setError]=useState(''),[busy,setBusy]=useState(false),[preview,setPreview]=useState<number[]>([]);
  const [draft,setDraft]=useState<ScheduleWorkbenchDraft|null>(initialDraft?toJS(initialDraft):null);
  const [mode,setMode]=useState<'edit'|'optimization'|'trial'>(initialMode),[optimizationRun,setOptimizationRun]=useState<string|null>(null),[optimizationError,setOptimizationError]=useState(''),[environment,setEnvironment]=useState<ScheduleTrialEnvironment>('directory');
  const [optimizationSelection,setOptimizationSelection]=useState<ScheduleOptimizationSelection|null>(null);
  const {data:project}=useProject(config.projectId);const profiles=agents?.configs.filter(p=>p.source!=='legacy'&&p.available)??[];
  const modelProfiles=profiles.map(p=>{const provider=agents?.providers.find(v=>v.id===p.providerId);return{profileId:p.id,name:p.name,kind:p.kind,source:p.source,models:p.models,defaultModel:p.defaultModel,available:p.available,codexSubscription:p.kind==='codex'&&p.source==='login',claudeSubscription:isClaudeSubscription(p,agents?.tools.find(t=>t.id===p.toolId)?.login),provider:provider?{name:provider.name,catalog:provider.preset}:undefined,modelOptions:providerModelOptions(provider,p)};});
  const optimizerProfiles=modelProfiles.filter(p=>p.kind==='claude');
  const patch=(v:Partial<ScheduleConfig>)=>setConfig(c=>({...c,...v,...(v.tier&&v.tier!=='full'?{retrySafeGit:false}:{})}));
  const gitAvailable=project?.dirs.find(d=>d.id===config.dirId)?.status.vcs==='git';
  const bindingLocked=(config.destination==='existing'&&!!config.boundTask)||(config.destination==='reuse'&&plan?.config.destination==='reuse'&&!!plan.boundTask);
  const profile=profiles.find(p=>p.id===config.profileId),profileId=config.profileId||profiles[0]?.id||'';
  useEffect(()=>{if(!config.profileId&&profileId)patch({profileId});},[profileId]);
  useEffect(()=>{let current=true;rpc.schedule.preview({schedule,planId:plan?.id,revision:plan?.revision}).then(v=>{if(current){setPreview(v);setError('');}}).catch(error=>{if(current){setPreview([]);setError(String(error));}});return()=>{current=false;};},[schedule,plan?.id,plan?.revision]);
  const selectType=(type:Schedule['type'])=>{const zone=schedule.zone;const time='time'in schedule?schedule.time:'09:00';switch(type){case'interval':setSchedule({type,zone,minutes:60});break;case'once':setSchedule({type,zone,time,date:new Date(Date.now()+86400000).toLocaleDateString('en-CA')});break;case'weekly':setSchedule({type,zone,time,days:[1]});break;case'monthly':setSchedule({type,zone,time,monthDay:1});break;case'cron':setSchedule({type,zone,cron:'0 9 * * 1-5'});break;default:setSchedule({type,zone,time});}};
  const persistDraft=async()=>{
    const current=await rpc.schedule.saveWorkbenchDraft({id:draft?.id,revision:draft?.revision,basePlanId:draft?.basePlanId??plan?.id??null,baseRevision:draft?.baseRevision??plan?.revision??null,config,schedule,grace,enabled});
    setDraft(current);return current;
  };
  const retain=async()=>{setBusy(true);setError('');try{const saved=await persistDraft();scheduleView.openDraftsFor(saved);}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
  const openOptimization=async()=>{
    setBusy(true);setError('');setOptimizationError('');
    try{
      await persistDraft();
      const suggested=optimizerProfiles.find(p=>p.profileId===config.profileId)??optimizerProfiles[0];
      setOptimizationSelection(suggested?{profileId:suggested.profileId,model:preferredScheduleOptimizationModel(suggested)}:null);
      setOptimizationRun(null);setMode('optimization');
    }catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}
  };
  const startOptimization=async(feedback?:string,previousRunId?:string)=>{
    if(!draft||!optimizationSelection||!optimizerProfiles.some(p=>p.profileId===optimizationSelection.profileId))throw new Error('请选择可用的 Claude Code 优化模型');
    setBusy(true);setError('');setOptimizationError('');setOptimizationRun(null);
    try{
      const result=await rpc.schedule.startWorkbenchOptimization(draft.id,draft.revision,crypto.randomUUID(),feedback,previousRunId,optimizationSelection);setOptimizationRun(result.runId);
    }catch(e){setOptimizationError(e instanceof Error?e.message:String(e));throw e;}
    finally{setBusy(false);}
  };
  const applyOptimization=async(runId:string)=>{
    if(!draft)return;
    const next=await rpc.schedule.applyWorkbenchOptimization(draft.id,draft.revision,runId);
    setDraft(next);setConfig(c=>({...c,prompt:next.config.prompt}));setMode('edit');setOptimizationRun(null);setOptimizationError('');
  };
  const startTrial=async()=>{
    setBusy(true);setError('');
    try{
      scheduleConfigSchema.parse(config);
      if(config.tier==='full'&&!await confirmation.ask('本次试运行使用完全访问权限，可能真实修改所选目录或调用外部服务。是否确认启动独立试运行？','确认试运行权限'))return;
      const current=await persistDraft();
      const result=await rpc.schedule.startWorkbenchTrial(current.id,current.revision,crypto.randomUUID(),environment,config.tier==='full');
      scheduleView.openTrialResult(result.runId,current);
    }catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}
  };
  const save=async()=>{setBusy(true);setError('');try{
    const checked=scheduleConfigSchema.parse(config);const confirmTier=(!plan&&checked.tier==='full'||!!plan&&plan.config.tier!==checked.tier);if(confirmTier&&!await confirmation.ask(`确认本次权限：${checked.tier==='full'?'完全访问':checked.tier==='auto'?'帮我批准':'请求批准'}？`,'确认执行权限'))return;
    if(draft){
      const current=await persistDraft();const list=await rpc.schedule.listWorkbench();
      const requires=enabled&&list.runs.some(r=>r.draftId===current.id&&r.kind==='trial');
      if(requires&&!await confirmation.ask('当前版本没有采用一条已验证无人值守的试运行记录。仍要保存并按日程启用吗？','未经验证的启用'))return;
      onSaved(await rpc.schedule.publishWorkbenchDraft(current.id,current.revision,null,confirmTier,requires));
    }else onSaved(await rpc.schedule.save({id:plan?.id,revision:plan?.revision,schedule,config:checked,grace,enabled},confirmTier));
  }catch(error){setError(error instanceof Error?error.message:String(error));}finally{setBusy(false);}};
  return <div className="schedule-modal-overlay"><section className="schedule-form" role="dialog" aria-label={plan?'编辑定时任务':'新建定时任务'}><header><strong>{plan?'编辑计划':'新建计划'}</strong><button aria-label="关闭" disabled={busy} onClick={()=>scheduleView.dismiss()}><X size={16}/></button></header><div className={'schedule-form-body '+(mode!=='edit'?'schedule-wb-mode':'')}>
    {mode==='optimization'&&draft?<ScheduleOptimizationPane draft={draft} runId={optimizationRun} starting={busy} launchError={optimizationError} profiles={optimizerProfiles} selection={optimizationSelection} onSelection={setOptimizationSelection} onStart={startOptimization} onApply={applyOptimization} onBack={()=>{setMode('edit');setError('');setOptimizationError('');}}/>:mode==='trial'?<ScheduleTrialSetup gitAvailable={!!gitAvailable} environment={environment} setEnvironment={setEnvironment} directory={(bindingLocked?config.cwd:null)??(config.projectId?project?.dirs.find(d=>d.id===config.dirId)?.path:config.cwd)??'自动分配独立目录'} baseRef={config.baseRef??'HEAD'} profile={profile?[profile.name,config.model??profile.defaultModel??'默认模型',effortName(config.effort)].filter(Boolean).join(' · '):'未选择智能体'} full={config.tier==='full'} busy={busy} error={error} onStart={()=>void startTrial()} onBack={()=>{setMode('edit');setError('');}}/>:<><div className="schedule-prompt"><label>计划名称<input value={config.title} placeholder="例如：每日研发摘要" onChange={e=>patch({title:e.target.value})}/></label><SchedulePromptEditor value={config.prompt} onChange={prompt=>patch({prompt})} actions={<button type="button" className="schedule-wb-ai" disabled={busy||!config.prompt.trim()||!config.profileId} onClick={()=>void openOptimization()}><Sparkles size={14}/>AI 优化</button>}/><small>支持普通任务的 Skill、@文件引用和工具能力。</small></div><div className="schedule-fields">
      <label>智能体{profileId?<AgentModelPicker modalOverlay profileId={profileId} model={config.model} effort={config.effort} locked={bindingLocked} disabled={bindingLocked} scope={config.boundTask||bindingLocked&&plan?.boundTask?{kind:'task',taskId:(config.boundTask??plan!.boundTask)!}:config.projectId&&config.dirId?{kind:'project',projectId:config.projectId,dirId:config.dirId}:{kind:'standalone'}} profiles={modelProfiles} onPick={(profileId,model,effort)=>setConfig(c=>({...c,profileId,model:model??undefined,effort:effort??undefined,tier:c.tier==='auto'&&profiles.find(p=>p.id===profileId)?.kind!=='codex'?'ask':c.tier}))} onExtensions={()=>{}}/>:<span>请先配置智能体</span>}</label>
      <label>权限<select disabled={bindingLocked} value={config.tier} onChange={e=>patch({tier:e.target.value as ScheduleConfig['tier'],...(e.target.value!=='full'?{retrySafeGit:false}:{})})}><option value="ask">请求批准</option>{profile?.kind==='codex'&&<option value="auto">帮我批准</option>}<option value="full">完全访问</option></select></label>
      <label>项目<select disabled={bindingLocked} value={config.projectId??''} onChange={e=>patch({projectId:e.target.value||null,dirId:null,cwd:null,workspace:'directory',baseRef:null,boundTask:null,destination:'new'})}><option value="">未关联项目</option>{projects?.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select></label>
      {config.projectId?<label>项目目录<select disabled={bindingLocked} value={config.dirId??''} onChange={e=>patch({dirId:e.target.value||null,workspace:'directory',baseRef:null})}><option value="">选择目录</option>{project?.dirs.map(d=><option key={d.id} value={d.id}>{d.path}</option>)}</select></label>:<label>工作目录<button disabled={bindingLocked} onClick={async()=>{const path=await rpc.dialog.pickDirectory(config.cwd??undefined);if(path)patch({cwd:path});}}>{config.cwd??'自动分配独立目录'}</button>{config.cwd&&!bindingLocked&&<button onClick={()=>patch({cwd:null})}>使用自动目录</button>}</label>}
      <label>任务去向<select value={config.destination} onChange={e=>patch({destination:e.target.value as ScheduleConfig['destination'],boundTask:null,workspace:e.target.value==='new'?config.workspace:'directory'})}><option value="new">每次新建任务</option><option value="reuse">持续复用同一任务</option><option value="existing">继续指定任务</option></select></label>
      {config.destination==='existing'&&<label>指定任务<select value={config.boundTask??''} onChange={e=>{const t=agentTasksStore.tasks.find(t=>t.taskId===e.target.value);patch({boundTask:e.target.value||null,...(t?{cwd:t.cwd,dirId:t.dirId,profileId:t.selection.profileId,model:t.selection.model,effort:t.selection.effort,tier:t.selection.tier as ScheduleConfig['tier']}: {})});if(t)void rpc.agentTasks.relations(t.taskId).then(r=>setConfig(c=>c.boundTask===t.taskId?{...c,delegation:r.enabled}:c)).catch(()=>{});}}><option value="">选择任务</option>{agentTasksStore.tasks.filter(t=>t.projectId===config.projectId&&!t.parentTaskId&&(!t.scheduleOwned||t.taskId===config.boundTask)).map(t=><option key={t.taskId} value={t.taskId}>{t.title}</option>)}</select></label>}
      {config.projectId&&config.destination!=='existing'&&<label>工作区<select disabled={bindingLocked} value={config.workspace} onChange={e=>patch({workspace:e.target.value as ScheduleConfig['workspace'],baseRef:e.target.value==='directory'?null:'HEAD'})}><option value="directory">使用现有目录</option>{gitAvailable&&<option value="plan-worktree">计划专属 Worktree</option>}{gitAvailable&&config.destination==='new'&&<option value="run-worktree">每次新建 Worktree</option>}</select></label>}
      {config.workspace!=='directory'&&<label>基准引用<input disabled={bindingLocked} value={config.baseRef??''} onChange={e=>patch({baseRef:e.target.value})}/></label>}
      <label>运行方式<select disabled={bindingLocked} value={String(config.delegation)} onChange={e=>patch({delegation:e.target.value==='true'})}><option value="false">单 Agent</option><option value="true">多 Agent</option></select></label>
      <div className="schedule-fixed-context"><span>正式调度入口</span><small>{fixedScheduleLabel}</small></div><label>日程<select value={schedule.type} onChange={e=>selectType(e.target.value as Schedule['type'])}>{[['interval','固定间隔'],['daily','每天'],['workdays','工作日'],['weekly','每周'],['monthly','每月'],['once','指定日期'],['cron','Cron']].map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label>
      {'time'in schedule&&<div className="schedule-time-field"><span>时间</span><ScheduleTimePicker value={schedule.time} onChange={time=>setSchedule(s=>({...s,time}) as Schedule)}/></div>}
      {schedule.type==='interval'&&<label>间隔（分钟）<input type="number" min="1" value={schedule.minutes} onChange={e=>setSchedule({...schedule,minutes:Number(e.target.value)})}/></label>}
      {schedule.type==='once'&&<label>日期<input type="date" value={schedule.date} onChange={e=>setSchedule({...schedule,date:e.target.value,onceAt:undefined})}/></label>}
      {schedule.type==='weekly'&&<div className="schedule-days">{[0,1,2,3,4,5,6].map(n=><label key={n}><input type="checkbox" checked={schedule.days.includes(n)} onChange={e=>setSchedule({...schedule,days:e.target.checked?[...schedule.days,n]:schedule.days.filter(d=>d!==n)})}/>{'日一二三四五六'[n]}</label>)}</div>}
      {schedule.type==='monthly'&&<label>月日<select value={schedule.monthDay} onChange={e=>setSchedule({...schedule,monthDay:e.target.value==='last'?'last':Number(e.target.value)})}>{Array.from({length:31},(_,i)=>i+1).map(n=><option key={n}>{n}</option>)}<option value="last">最后一天</option></select></label>}
      {schedule.type==='cron'&&<label>Cron<input value={schedule.cron} onChange={e=>setSchedule({...schedule,cron:e.target.value})}/></label>}
      <label>时区<input placeholder="跟随本机（留空）" value={schedule.zone} onChange={e=>setSchedule({...schedule,zone:e.target.value})}/></label>
      <label>宽限期<select value={grace} onChange={e=>setGrace(scheduleGraceSchema.parse(Number(e.target.value)))}>{scheduleGraceOptions.map(([minutes,label])=><option key={minutes} value={minutes}>{label}</option>)}</select></label>
      <div className="schedule-preview"><strong>接下来执行时间</strong>{preview.length?preview.map(n=><small key={n}>{date(n)}</small>):<small>暂无有效时间</small>}</div>
      <label className="schedule-check"><input type="checkbox" disabled={config.tier!=='full'} checked={config.retrySafeGit===true} onChange={e=>patch({retrySafeGit:e.target.checked})}/>Git 网络失败自动重试（完全访问，最多 2 次）</label><label className="schedule-check"><input type="checkbox" checked={enabled} onChange={e=>setEnabled(e.target.checked)}/>保存后启用</label><label className="schedule-check"><input type="checkbox" checked={config.notifyCompleted} onChange={e=>patch({notifyCompleted:e.target.checked})}/>完成时通知</label>
    </div></>}</div>{mode==='edit'&&error&&<div className="schedule-error">{error}</div>}{mode==='edit'&&<footer className="schedule-wb-editor-footer"><button disabled={busy} onClick={()=>scheduleView.dismiss()}>取消</button><button disabled={busy} onClick={()=>void retain()}>保留草稿</button><button disabled={busy||!config.title.trim()||!config.prompt.trim()||!config.profileId} onClick={()=>{setEnvironment('directory');setMode('trial');setError('');}}><Play size={14}/>试运行</button><button className="schedule-primary" disabled={busy||!config.title.trim()||!config.prompt.trim()||!config.profileId} onClick={()=>void save()}>{busy?'处理中…':plan?'保存':'创建'}</button></footer>}</section>{confirmation.dialog}</div>;
}
export const ScheduleWorkspace=observer(function ScheduleWorkspace(){
  const confirmation=useScheduleConfirmation();
  const {data:agentData}=useAgents(),{data:projects}=useProjectList(true);
  const profileName=(id:string)=>agentData?.configs.find(p=>p.id===id)?.name??'智能体不可用';
  const providerName=(id:string)=>{const profile=agentData?.configs.find(p=>p.id===id);return agentData?.providers.find(p=>p.id===profile?.providerId)?.name??(profile?.source==='login'?'订阅':undefined);};
  const projectName=(id:string|null)=>id?projects?.find(p=>p.id===id)?.name??'原项目不可用':'未关联项目';
  const scroller=useRef<HTMLElement>(null);
  const [query,setQuery]=useState(''),[filter,setFilter]=useState('all'),[error,setError]=useState('');
  const plan=scheduleView.plans.find(p=>p.id===scheduleView.planId)??(scheduleView.selectedPlan?.id===scheduleView.planId?scheduleView.selectedPlan:undefined);
  const runId=scheduleView.runId,workbenchRunId=scheduleView.workbenchRunId,tab=scheduleView.planTab;
  const planKey=plan&&!runId&&!workbenchRunId&&(tab==='overview'||tab==='config')?plan.id+':'+plan.revision:null;
  const planRead=useScheduleRead(planKey,()=>rpc.schedule.get(plan!.id,false));
  const formalRead=useScheduleRead(runId,()=>rpc.schedule.run(runId!));
  const detail=formalRead.value,workspaces=planRead.value?.workspaces??[];
  const backLabel=scheduleView.showNotices?'返回通知与待处理':scheduleView.showWorkbench||plan&&tab==='drafts'?'返回草稿与优化':plan&&tab==='overview'?'返回计划概览':'返回运行记录';
  useEffect(()=>{void scheduleView.refresh();},[]);
  useEffect(()=>setError(''),[scheduleView.planId,runId,workbenchRunId,scheduleView.showNotices,scheduleView.showWorkbench,scheduleView.showHistory,tab]);
  useLayoutEffect(()=>{if(scroller.current&&(runId||workbenchRunId||scheduleView.showNotices||scheduleView.showWorkbench||plan&&tab!=='history'&&tab!=='overview'||!plan&&!scheduleView.showHistory))scroller.current.scrollTop=0;},[scheduleView.planId,runId,workbenchRunId,tab,scheduleView.showNotices,scheduleView.showWorkbench,scheduleView.showHistory]);
  const action=async(fn:()=>Promise<unknown>)=>{setError('');try{await fn();await scheduleView.refresh();planRead.refresh();formalRead.refresh();}catch(error){setError(error instanceof Error?error.message:String(error));}};
  const confirmBinding=async()=>{if(!plan)return;await action(async()=>{
    const preview=await rpc.schedule.bindingPreview(plan.id,plan.revision);
    const keys=['profileId','compatibility','cwd','tier','delegation'] as const;
    const tierLabel={ask:'请求批准',auto:'帮我批准',full:'完全访问'};
    const lines=keys.filter(key=>preview.before[key]!==preview.after[key]).map(key=>{
      if(key==='compatibility')return '供应商连接身份发生变化（不显示凭据）';
      if(key==='profileId')return `智能体：${profileName(preview.before.profileId)} · ${providerName(preview.before.profileId)??'未关联供应商'} → ${profileName(preview.after.profileId)} · ${providerName(preview.after.profileId)??'未关联供应商'}`;
      if(key==='cwd')return `工作目录：${preview.before.cwd??'自动目录'} → ${preview.after.cwd??'自动目录'}`;
      if(key==='tier')return `权限：${tierLabel[preview.before.tier]} → ${tierLabel[preview.after.tier]}`;
      return `任务委派：${preview.before.delegation?'多 Agent':'单 Agent'} → ${preview.after.delegation?'多 Agent':'单 Agent'}`;
    });
    if(!await confirmation.ask('确认使用绑定任务的当前配置？\n'+lines.join('\n'),'重新确认绑定'))return;
    await rpc.schedule.reconfirm(plan.id,plan.revision,preview.token);
  });};
  const history=(id:string|null,compact=false)=><RunHistory key={(compact?'overview:':'history:')+(id??'all')} planId={id} compact={compact} selection={scheduleView.historySelection(id,compact)} onSelection={v=>scheduleView.updateHistory(id,compact,v)} plans={scheduleView.plans} projects={projects??[]} scroller={scroller} onRun={(row,rows)=>scheduleView.openRun(row,rows)}/>;
  const draftHistory=(id:string|null)=><ScheduleWorkbenchHistory key={id??'global'} value={scheduleView.workbench} planId={id} plans={scheduleView.plans} onCreate={()=>scheduleView.edit(null)} onEdit={d=>scheduleView.editDraft(d)} onRun={runId=>scheduleView.openWorkbenchRecord(runId)} projectName={projectName}/>;
  const worktreePanel=plan&&workspaces.length>0&&<details className="schedule-card"><summary>计划工作树</summary>{workspaces.map(w=><div key={w.id}><p>{w.path}<small>{w.branch} · {w.status}</small></p>{!plan.enabled&&w.status==='ready'&&<button onClick={()=>void action(async()=>{if(await confirmation.ask('仅移除这一个已登记工作树（不会强制删除、不会删除分支）。确认清理？','清理工作树',true))await rpc.schedule.cleanupWorkspace(plan.id,plan.revision,w.id);})}>清理工作树</button>}</div>)}</details>;
  const shown=scheduleView.plans.filter(p=>p.config.title.toLowerCase().includes(query.toLowerCase())&&(filter==='all'?!p.archived:planState(p)===filter));
  const formalPlan=detail&&scheduleView.plans.find(p=>p.id===detail.run.planId);
  const result=detail&&detail.run.id===runId;
  const newer=scheduleView.adjacentRun(-1),older=scheduleView.adjacentRun(1);
  const adjacentActions=<>{newer&&<button onClick={()=>scheduleView.openRun(newer)}>较新一条</button>}{older&&<button onClick={()=>scheduleView.openRun(older)}>较早一条</button>}</>;
  return <main ref={scroller} className="schedule-content"><div className="schedule-route-content" aria-hidden={scheduleView.editing!==undefined?true:undefined} inert={scheduleView.editing!==undefined}>{error&&<div className="schedule-error">{error}</div>}{scheduleView.error&&<div className="schedule-error">{scheduleView.error}</div>}
    {(scheduleView.showWorkbench||plan&&tab==='drafts')&&scheduleView.workbenchError&&<div className="schedule-error">{scheduleView.workbenchError}</div>}
    {workbenchRunId?<ScheduleWorkbenchRunPage key={workbenchRunId} runId={workbenchRunId} plans={scheduleView.plans} profileName={profileName} backLabel={backLabel} adjacentActions={adjacentActions} onBack={()=>scheduleView.backFromRun()} onPlan={id=>scheduleView.open(id)} onEdit={d=>scheduleView.editDraft(d)} onPublished={id=>{void scheduleView.refresh();scheduleView.open(id);}} confirm={confirmation.ask}/>:
    runId?(result?<section className="schedule-run-detail">
      <RunDetailHeader run={detail.run} title={detail.run.snapshot.config.title} plan={formalPlan??plan} onPlan={()=>scheduleView.open(detail.run.planId)} onBack={()=>scheduleView.backFromRun()} backLabel={backLabel} profileName={profileName} actions={<>{adjacentActions}
        {['running','waiting'].includes(detail.run.status)&&<button onClick={()=>void action(()=>rpc.schedule.stop(runId))}>停止</button>}
        {detail.run.status==='unknown'&&!detail.historicalUnverified&&<button onClick={()=>void action(()=>rpc.schedule.reconcile(runId))}>核对原结果</button>}
        {detail.target&&<button className="schedule-primary" onClick={()=>navigation.openAgentTask(detail.target!.taskId,detail.target!.archived,{turnId:detail.target!.turnId})}>查看完整任务</button>}
      </>}/>
      {detail.requests.map(r=><div className="schedule-card" key={r.requestId}><strong>等待你处理</strong><p>{r.kind}</p><button onClick={()=>navigation.openAgentTask(r.taskId,false,{turnId:r.turnId,requestId:r.requestId})}>查看原待处理请求</button></div>)}
      <ScheduleRunBody key={runId} detail={detail} profileName={profileName}/>
    </section>:<><button className="schedule-back" onClick={()=>scheduleView.backFromRun()}>{backLabel}</button>{formalRead.error?<p className="schedule-error">{formalRead.error}</p>:<p role="status">读取运行记录…</p>}</>):
    scheduleView.showHistory?<><div className="schedule-heading"><div><h1>运行记录</h1><p>全部计划的定时执行、立即运行与独立试运行。AI 优化不计入业务运行记录。</p></div></div>{history(null)}</>:
    scheduleView.showWorkbench?draftHistory(null):
    scheduleView.showNotices?<><div className="schedule-heading"><h1>通知与待处理</h1></div>{!scheduleView.notices.length&&<p className="schedule-empty">暂无通知或待处理事项</p>}{scheduleView.notices.map(n=><div key={n.key} className="schedule-card"><strong>{n.title}</strong><p>{stateName[n.status as keyof typeof stateName]??'配置需修正'} · {date(n.createdAt)}</p><button onClick={()=>{if(n.runId){scheduleView.openNoticeRun(n.planId,n.runId);}else scheduleView.open(n.planId);}}>查看{n.runId?'运行记录':'计划修正'}</button></div>)}</>:
    plan?<><PlanHeader plan={plan} projectName={projectName(plan.config.projectId)} tab={tab} onTab={v=>scheduleView.selectTab(v)} onBack={()=>scheduleView.open(null)} onEdit={()=>scheduleView.edit(plan)} onTrial={()=>scheduleView.edit(plan,'trial')} onRun={()=>void action(async()=>{const c=await rpc.schedule.runNow(plan.id,plan.revision,crypto.randomUUID());if(!('run' in c))throw new Error(c.reason??c.kind);scheduleView.open(plan.id,c.run.id);})} onToggle={()=>void action(()=>rpc.schedule.setEnabled(plan.id,plan.revision,!plan.enabled))} onDelete={()=>void action(async()=>{if(await confirmation.ask('删除计划后停止未来触发，已接受运行及历史将保留。','删除计划',true)){await rpc.schedule.archive(plan.id,plan.revision);scheduleView.open(null);}})}/>
      {plan.repair&&<section className="schedule-card schedule-plan-repair"><strong>需要重新确认计划配置</strong><p className="schedule-error">{plan.repair}</p>{plan.boundTask&&<button onClick={()=>void confirmBinding()}>查看差异并重新确认</button>}</section>}
      {planRead.error&&<p className="schedule-error">{planRead.error}</p>}
      {tab==='overview'&&<PlanOverview plan={plan} verification={planRead.value?.verification?.revision===plan.revision?planRead.value.verification:null} loading={!planRead.value&&!planRead.error} onHistory={()=>scheduleView.selectTab('history')} onVerifiedRun={id=>{scheduleView.updateHistory(plan.id,true,{scrollTop:scroller.current?.scrollTop??0});scheduleView.openWorkbenchRecord(id);}} history={history(plan.id,true)}/>}
      {tab==='history'&&history(plan.id)}
      {tab==='config'&&<><PlanConfiguration plan={plan} projectName={projectName(plan.config.projectId)} profileName={profileName} providerName={providerName} onEdit={plan.archived?undefined:()=>scheduleView.edit(plan)}/>{worktreePanel}</>}
      {tab==='drafts'&&draftHistory(plan.id)}
    </>:scheduleView.planId?<p role="status">读取计划…</p>:
    <><div className="schedule-heading"><div><h1>全部计划</h1><p>按指定时间自动执行 Agent 任务</p></div><button className="schedule-primary" onClick={()=>scheduleView.edit(null)}><Plus size={15}/> 新建计划</button></div><div className="schedule-filter"><input placeholder="搜索计划" value={query} onChange={e=>setQuery(e.target.value)}/><select value={filter} onChange={e=>setFilter(e.target.value)}>{['all','已启用','已暂停','需修正','已结束','已删除'].map(v=><option key={v} value={v}>{v==='all'?'全部状态':v}</option>)}</select></div><table><thead><tr><th>名称</th><th>执行频率</th><th>智能体</th><th>下次执行</th><th>最近结果</th><th>状态</th></tr></thead><tbody>{shown.map(p=><tr key={p.id} onClick={()=>scheduleView.open(p.id)} tabIndex={0} onKeyDown={e=>{if(e.key==='Enter'&&e.target===e.currentTarget)scheduleView.open(p.id);}}><td>{p.config.title}<small>{projectName(p.config.projectId)}</small></td><td>{frequency(p.schedule)}</td><td>{profileName(p.config.profileId)}{providerName(p.config.profileId)?' · '+providerName(p.config.profileId):''}<small>{p.config.model??'默认模型'} · {effortName(p.config.effort)}</small></td><td>{date(p.nextDue)}</td><td>{p.recent?<><span>{stateName[p.recent.status as keyof typeof stateName]??p.recent.status}</span><small className="schedule-summary" title={p.recent.summary??undefined}>{p.recent.summary??date(p.recent.claimedAt)}</small></>: '—'}</td><td>{planState(p)}{!p.archived&&!p.ended&&!p.repair&&<button className="schedule-list-toggle" aria-label={`${p.enabled?'暂停':'启用'} ${p.config.title}`} onClick={e=>{e.stopPropagation();void action(()=>rpc.schedule.setEnabled(p.id,p.revision,!p.enabled));}}>{p.enabled?<Pause size={13}/>:<Play size={13}/>}</button>}</td></tr>)}</tbody></table>{!shown.length&&<div className="schedule-empty">还没有计划。点击“新建计划”开始。</div>}</>}
    </div>{confirmation.dialog}
    {scheduleView.editing!==undefined&&<ScheduleForm key={scheduleView.editingDraft?.id??scheduleView.editing?.id??'new'} plan={scheduleView.editing} initialDraft={scheduleView.editingDraft} initialMode={scheduleView.editMode} onSaved={p=>{void scheduleView.refresh();scheduleView.open(p.id);}}/>}
  </main>;
});
