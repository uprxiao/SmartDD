import type {AgentWorkspace} from '../agent/wiring';
import type {AgentSelection} from '../agent/agent-store';
import type {AgentModelOption} from '@shared/agent-model-choice';
import type {ScheduleConfig,SchedulePlan,ScheduleRun,ScheduleSave} from '@shared/schedule';
import {scheduleSaveSchema,scheduleConfigSchema,newSchedule,newScheduleConfig,defaultScheduleGrace} from '@shared/schedule';
import {preferredScheduleOptimizationModel,scheduleOptimizationSelectionSchema,type ScheduleOptimizationSelection,type ScheduleWorkbenchDraft,type ScheduleWorkbenchDraftSave,type ScheduleTrialEnvironment,type ScheduleWorkbenchRun} from '@shared/schedule-workbench';
import {ScheduleWorkbenchStore,workbenchExecutionSignature,workbenchOptimizationSignature} from './workbench-store';
import {actualBusinessDecision,optimizationInput,parseOptimizationCandidate} from './workbench-runtime';
import {WorkbenchOptimizationTelemetry} from './workbench-optimization-telemetry';
import {FIXED_SCHEDULE_CONTEXT,isSecretQuestion,scheduleResultMarker,scheduleResultBody} from './unattended';
import {INPUT_TEXT_LIMIT} from '../agent/agent-store';
import {ScheduleStore} from './store';
import {queryScheduleHistory,legacyUnverifiedSql} from './run-history';
import type {ScheduleHistoryQuery,SchedulePlanVerification} from '@shared/schedule-history';
import {ScheduleWorkspaces} from './workspace';
import {effectiveZone,assessDeadline} from '@shared/schedule-engine.mjs';
import {realpathSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {occurrenceStopReason} from './stop-reason';
import {buildScheduleToolReport,unresolvedTool} from './run-evidence';
import {readNativeCommandReceipts} from '../agent/drivers/antigravity-receipts';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {retryScheduledGitPull,SCHEDULE_GIT_RETRY_LIMIT,SCHEDULE_GIT_RETRY_DELAY_MS,type GitRecoveryExecutor} from './git-recovery';
export type ScheduleNotice={key:string;planId:string;runId:string|null;taskId:string|null;turnId:string|null;requestId:string|null;status:string;title:string;createdAt:number;deliveredAt:number|null};
export class ScheduleService{
  readonly store:ScheduleStore;readonly workspaces:ScheduleWorkspaces;readonly workbench:ScheduleWorkbenchStore;
  private readonly optimizationTelemetry:WorkbenchOptimizationTelemetry;private unobserveOptimization?:()=>void;
  private active=false;private frozen=false;private timer?:ReturnType<typeof setTimeout>;private zone='';private pending=new Map<string,Promise<void>>();private unobserve?:()=>void;private reconcileQueued=false;private readonly cleaningPlans=new Set<string>();private readonly recovering=new Map<string,{controller:AbortController;work:Promise<void>}>();private readonly recoverySuppressed=new Set<string>();
  constructor(private readonly options:{agent:AgentWorkspace;home:string;userData:string;profile:(id:string)=>{available:boolean;compatibility:string;kind?:string;providerBacked?:boolean;models?:string[];modelOptions?:AgentModelOption[];defaultModel?:string};changed:()=>void;retryGit?:GitRecoveryExecutor;retryDelayMs?:number;notify?:(notice:ScheduleNotice,shown:()=>void)=>void}){
    this.store=new ScheduleStore(options.agent.store.sqlite);this.workspaces=new ScheduleWorkspaces(this.store.db,options.home,options.userData);this.workbench=new ScheduleWorkbenchStore(this.store);
    this.optimizationTelemetry=new WorkbenchOptimizationTelemetry(this.store,options.agent.store,()=>this.changed());
  }
  private get agent(){return this.options.agent;}
  private changed(){this.options.changed();}
  listNotices():ScheduleNotice[]{return this.store.db.prepare("SELECT n.key,n.plan_id AS planId,n.run_id AS runId,n.task_id AS taskId,n.turn_id AS turnId,n.request_id AS requestId,n.status,n.created_at AS createdAt,n.delivered_at AS deliveredAt,COALESCE(json_extract(o.snapshot,'$.config.title'),json_extract(p.config,'$.title')) AS title FROM schedule_notification_events n JOIN schedule_plans p ON p.id=n.plan_id LEFT JOIN schedule_occurrences o ON o.id=n.run_id WHERE p.purpose='formal' ORDER BY n.created_at DESC LIMIT 200").all() as ScheduleNotice[];}
  setNotifyEnabled(enabled:boolean){this.store.db.prepare("INSERT INTO app_settings(key,value,updated_at) VALUES('schedule-system-notify',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at").run(String(enabled),Date.now());}
  private notice(input:Omit<ScheduleNotice,'createdAt'|'deliveredAt'|'title'>){
    if(!this.store.plan(input.planId))return;
    const now=Date.now();const r=this.store.db.prepare('INSERT OR IGNORE INTO schedule_notification_events(key,plan_id,run_id,task_id,turn_id,request_id,status,created_at) VALUES(?,?,?,?,?,?,?,?)').run(input.key,input.planId,input.runId,input.taskId,input.turnId,input.requestId,input.status,now);
    if(!r.changes)return;
    const pref=this.store.db.prepare("SELECT value FROM app_settings WHERE key='schedule-system-notify'").get() as {value:string}|undefined;
    const plan=this.store.plan(input.planId), run=input.runId?this.store.run(input.runId):undefined;
    if(pref?.value!=='false'&&this.options.notify&&plan){
      try{this.options.notify({...input,title:run?.snapshot.config.title??plan.config.title,createdAt:now,deliveredAt:null},()=>{try{this.store.db.prepare('UPDATE schedule_notification_events SET delivered_at=COALESCE(delivered_at,?) WHERE key=?').run(Date.now(),input.key);}catch{/* Shutdown may have already closed storage. */}});}catch{/* History/requests remain authoritative. */}
    }
    this.changed();
  }
  private repair(planId:string,reason:string){
    if(this.store.markRepair(planId,reason)){const p=this.store.plan(planId)!;this.notice({key:planId+':repair:'+p.revision,planId,runId:null,taskId:null,turnId:null,requestId:null,status:'repair'});}
  }
  /** Inspect configured identities only on actual configuration changes/startup,
   * not an idle timer or repeated renderer polling. No task or model is launched. */
  auditConfigurations(taskId?:string){
    for(const p of this.store.list()){
      if(p.repair||taskId&&p.boundTask!==taskId)continue;
      const cfg=p.config;
      try{
        const profile=this.options.profile(cfg.profileId);
        if(!profile.available||profile.compatibility!==cfg.compatibility)throw new Error('智能体或供应商配置变化，需要重新确认');
        if(p.boundTask){
          const stored=this.agent.store.task(p.boundTask);
          if(stored||cfg.destination==='existing'||this.store.history(p.id).some(r=>r.taskId===p.boundTask&&r.turnId))this.assertBinding(cfg,p.boundTask);
        }else if(cfg.projectId){
          const source=this.store.db.prepare('SELECT d.path FROM project_dirs d JOIN projects p ON p.id=d.project_id WHERE d.id=? AND p.id=? AND p.archived_at IS NULL').get(cfg.dirId,cfg.projectId) as {path:string}|undefined;
          if(!source||!statSync(realpathSync(source.path)).isDirectory())throw new Error('原项目工作目录已失效');
        }else if(cfg.cwd&&!statSync(realpathSync(cfg.cwd)).isDirectory())throw new Error('原工作目录已失效');
        if(!p.boundTask&&cfg.model&&profile.providerBacked&&profile.models&&!profile.models.includes(cfg.model)&&!profile.modelOptions?.some(m=>m.id===cfg.model))throw new Error('所选模型已不可用');
      }catch(error){this.repair(p.id,error instanceof Error?error.message:'计划配置不可用');}
    }
  }

  private async prepareSave(raw:ScheduleSave,confirmedTier=false,repairOnInvalid=true){
    const input=scheduleSaveSchema.parse(raw),old=input.id?this.store.plan(input.id):undefined;
    if(Buffer.byteLength(input.config.prompt)>INPUT_TEXT_LIMIT)throw new Error('提示词超过输入上限，请缩短后继续');
    if(input.id&&this.cleaningPlans.has(input.id))throw new Error('正在清理工作区');
    if((input.config.tier==='full'&&!old||old&&old.config.tier!==input.config.tier)&&!confirmedTier)throw new Error('请确认本次权限配置');
    const retained=old?.boundTask&&((input.config.destination==='existing'&&input.config.boundTask===old.boundTask)||(input.config.destination==='reuse'&&old.config.destination==='reuse'))?old.boundTask:null;
    if(retained&&old){
      try{this.assertBinding(old.config,retained);}catch(error){if(repairOnInvalid)this.repair(old.id,error instanceof Error?error.message:'绑定已变化');throw new Error('请先查看差异并重新确认原绑定');}
      const bound=this.assertBinding({...input.config,compatibility:old.config.compatibility},retained);
      if(input.config.workspace!==old.config.workspace||input.config.baseRef!==old.config.baseRef||input.config.dirId!==old.config.dirId||input.config.cwd!==old.config.cwd)throw new Error('已绑定任务应沿用原工作区');
      input.config.model=bound.selection.model;input.config.effort=bound.selection.effort;
    }
    if(input.config.destination!=='existing'&&!retained)await this.workspaces.validate(input.config);
    const profile=this.options.profile(input.config.profileId);if(!profile.available)throw new Error('智能体不可用');
    const chosen=input.config;
    if(chosen.tier==='auto'&&profile.kind&&profile.kind!=='codex')throw new Error('当前执行器不支持帮我批准');
    input.config.compatibility=profile.compatibility;
    if(input.config.destination==='existing'){
      const bound=this.assertBinding(input.config,input.config.boundTask!);
      input.config.cwd=bound.task.cwd;input.config.dirId=bound.task.dir_id;
      input.config.model=bound.selection.model;input.config.effort=bound.selection.effort;
    }
    if(chosen.model&&profile.models){
      let option=profile.modelOptions?.find(m=>m.id===chosen.model);let available=profile.models.includes(chosen.model)||!!option;
      const scope=chosen.boundTask?{kind:'task' as const,taskId:chosen.boundTask}:chosen.projectId&&chosen.dirId?{kind:'project' as const,projectId:chosen.projectId,dirId:chosen.dirId}:{kind:'standalone' as const};
      if(!profile.providerBacked){const catalog=await this.agent.modelCatalog(scope,chosen.profileId,'wait');const resolved=catalog.models.find(m=>m.id===chosen.model);if(resolved){available=true;option=resolved;}}
      if(!available)throw new Error('所选模型不在智能体当前可用目录');
      if(chosen.effort&&option&&!option.efforts.includes(chosen.effort))throw new Error('所选推理档位不受当前模型支持');
    }
    return input;
  }
  async save(raw:ScheduleSave,confirmedTier=false){
    const input=await this.prepareSave(raw,confirmedTier);
    const result=this.store.save(input);this.changed();this.tick();return result;
  }
  listWorkbench(){return this.workbench.list();}
  saveWorkbenchDraft(raw:ScheduleWorkbenchDraftSave){const draft=this.workbench.save(raw);this.changed();return draft;}
  private draftSave(draft:ScheduleWorkbenchDraft,schedule=draft.schedule,enabled=draft.enabled):ScheduleSave{
    return {id:draft.basePlanId??undefined,revision:draft.baseRevision??undefined,config:draft.config,schedule,grace:draft.grace,enabled};
  }
  private effectiveDraftIdentity(draft:ScheduleWorkbenchDraft){
    const base=this.workbench.base(draft),c=draft.config;
    const profile=this.options.profile(c.profileId);if(!profile.available)throw new Error('智能体不可用');
    const retained=c.destination==='existing'?c.boundTask:c.destination==='reuse'&&base?.config.destination==='reuse'?base.boundTask:null;
    const bound=retained?this.assertBinding({...c,compatibility:profile.compatibility},retained):null;
    const registered=c.projectId&&c.dirId?this.store.db.prepare('SELECT d.path FROM project_dirs d JOIN projects p ON p.id=d.project_id WHERE d.id=? AND p.id=? AND p.archived_at IS NULL').get(c.dirId,c.projectId) as {path:string}|undefined:undefined;
    const source=bound?.task.cwd??registered?.path??(!c.projectId?c.cwd:null);
    if(c.projectId&&!source)throw new Error('原项目目录已失效');
    const cwd=source?realpathSync(source):null;
    if(cwd&&!statSync(cwd).isDirectory())throw new Error('工作目录已失效');
    const selectedModel=bound?bound.selection.model:c.model;
    return {identity:{profile:profile.compatibility,model:selectedModel??profile.defaultModel??null,effort:bound?bound.selection.effort??null:c.effort??null,cwd,boundTask:retained??null},bound};
  }
  private trialSignature(draft:ScheduleWorkbenchDraft){
    return workbenchExecutionSignature(draft,this.effectiveDraftIdentity(draft).identity);
  }
  private optimizationSignature(draft:ScheduleWorkbenchDraft,optimizer?:ScheduleOptimizationSelection){
    const profile=this.options.profile(optimizer?.profileId??draft.config.profileId);if(!profile.available)throw new Error('智能体不可用');
    if(optimizer){
      if(profile.kind!=='claude'||optimizer.model&&profile.providerBacked&&profile.models&&!profile.models.includes(optimizer.model)&&!profile.modelOptions?.some(m=>m.id===optimizer.model))throw new Error('本次优化模型已不可用');
      return createHash('sha256').update(JSON.stringify([workbenchOptimizationSignature(draft),'optimizer-v2',optimizer.profileId,profile.compatibility,optimizer.model??profile.defaultModel??null,optimizer.effort??null])).digest('hex');
    }
    // Existing R1.0 records predate a separate selection; retain their original signature.
    return createHash('sha256').update(JSON.stringify([workbenchOptimizationSignature(draft),profile.compatibility,draft.config.model??profile.defaultModel??null])).digest('hex');
  }
  private executionMatches(draft:ScheduleWorkbenchDraft,record:ScheduleWorkbenchRun,detail:ReturnType<ScheduleService['detail']>){
    const actual=detail.run.actualConfig;if(!actual)return false;
    try{
      if(record.kind==='optimization'){
        const optimizer=record.snapshot.optimizer,profileId=optimizer?.profileId??draft.config.profileId;
        if(actual.profileId!==profileId)return false;
        const profile=this.options.profile(profileId),expected=(optimizer?optimizer.model:draft.config.model)??profile.defaultModel;
        const effort=optimizer?optimizer.effort:draft.config.effort;
        return (!expected||actual.model===expected)&&(!effort||actual.effort===effort)&&actual.tier==='ask'&&!actual.delegation;
      }
      if(actual.profileId!==draft.config.profileId)return false;
      const {identity,bound}=this.effectiveDraftIdentity(draft),c=draft.config;
      if(actual.tier!==c.tier||actual.delegation!==c.delegation||actual.projectId!==c.projectId||actual.dirId!==(bound?.task.dir_id??c.dirId))return false;
      if(identity.model&&actual.model!==identity.model||identity.effort&&actual.effort!==identity.effort)return false;
      if(record.environment==='worktree')return !!detail.workspace&&detail.workspace.status==='ready'&&realpathSync(actual.cwd)===realpathSync(detail.workspace.path);
      return !identity.cwd||realpathSync(actual.cwd)===identity.cwd;
    }catch{return false;}
  }
  async startWorkbenchTrial(draftId:string,revision:number,requestId:string,environment:ScheduleTrialEnvironment,confirmedFull=false){
    const semantic=JSON.stringify(['trial',revision,environment,confirmedFull]);
    const existing=this.workbench.existingRequest(draftId,requestId,semantic);if(existing)return{runId:existing.runId};
    if(!this.active||this.frozen)throw new Error('调度器暂不可用');
    const draft=this.workbench.requireDraft(draftId,revision);this.workbench.base(draft);
    if(draft.config.tier==='full'&&!confirmedFull)throw new Error('请明确确认本次试运行的完全访问权限');
    const signature=this.trialSignature(draft);
    const validated=await this.prepareSave(this.draftSave(draft,newSchedule(),false),true,false);
    const c=validated.config,{identity,bound}=this.effectiveDraftIdentity(draft);
    const runtimeConfig=scheduleConfigSchema.parse({...c,destination:'new',boundTask:null,workspace:environment==='worktree'?'run-worktree':'directory',baseRef:environment==='worktree'?c.baseRef??'HEAD':null,cwd:environment==='directory'?(bound?.task.cwd??(!c.projectId?identity.cwd:null)):null,notifyCompleted:false});
    await this.workspaces.validate(runtimeConfig);
    if(signature!==this.trialSignature(draft))throw new Error('执行配置已变化，请重新核对');
    const record=this.workbench.start({draftId,revision,requestId,kind:'trial',signature,runtimeConfig,grace:draft.grace,environment,semantic});
    this.dispatch(record.run);this.changed();return{runId:record.runId};
  }
  async startWorkbenchOptimization(draftId:string,revision:number,requestId:string,feedback?:string,previousRunId?:string,selection?:ScheduleOptimizationSelection){
    const chosen=scheduleOptimizationSelectionSchema.optional().parse(selection);
    // Omitted-choice requests retain the previous idempotence wire shape.
    const semantic=JSON.stringify(['optimization',revision,feedback??null,previousRunId??null,...(chosen?[chosen]:[])]);
    const existing=this.workbench.existingRequest(draftId,requestId,semantic);if(existing)return{runId:existing.runId};
    if(!this.active||this.frozen)throw new Error('调度器暂不可用');
    const draft=this.workbench.requireDraft(draftId,revision);this.workbench.base(draft);
    if(!draft.config.prompt.trim())throw new Error('请先填写提示词');
    const profileId=chosen?.profileId??draft.config.profileId,profile=this.options.profile(profileId);
    if(!profile.available||profile.kind!=='claude')throw new Error('当前智能体尚不能确认纯文本优化的工具隔离；第一阶段支持 Claude Code，也可直接编辑和试运行');
    const optimizer=scheduleOptimizationSelectionSchema.parse({profileId,model:chosen?chosen.model??(profile.defaultModel||undefined):preferredScheduleOptimizationModel(profile),effort:chosen?.effort});
    if(optimizer.effort&&profile.providerBacked&&!profile.modelOptions?.find(m=>m.id===optimizer.model)?.efforts.includes(optimizer.effort))throw new Error('所选推理档位不受当前优化模型支持');
    const signature=this.optimizationSignature(draft,optimizer);
    let previous;
    if(previousRunId){
      const detail=this.workbenchDetail(previousRunId);
      if(detail.record.draftId!==draftId||!detail.canApply||!detail.candidate||!feedback?.trim())throw new Error('原优化建议或追加要求已失效，请重新优化');
      previous=detail.candidate;
    }else if(feedback?.trim())throw new Error('追加要求须关联原优化建议');
    const config={...newScheduleConfig(),title:('提示词优化 · '+(draft.config.title||'新计划')).slice(0,120),prompt:optimizationInput(draft,previous,feedback),...optimizer,tier:'ask' as const};
    const validated=await this.prepareSave({config,schedule:newSchedule(),grace:defaultScheduleGrace,enabled:false},true,false);
    if(signature!==this.optimizationSignature(draft,optimizer))throw new Error('优化配置已变化，请重新核对');
    const record=this.workbench.start({draftId,revision,requestId,kind:'optimization',signature,runtimeConfig:validated.config,grace:defaultScheduleGrace,previousRunId,feedback,optimizer,semantic});
    this.dispatch(record.run);this.changed();return{runId:record.runId};
  }
  private finalText(result:ReturnType<ScheduleService['detail']>['result']):string|undefined{
    if(!result)return;
    try{const raw=this.agent.store.readItemBody(result.taskId,result.itemId);if(raw){const value=JSON.parse(raw.text);if(typeof value.text==='string')return value.text;}}
    catch{return undefined;}
    return typeof result.payload?.text==='string'&&!result.payload.artifact?result.payload.text:undefined;
  }
  private workbenchInteractions(runId:string){
    const rows=this.store.db.prepare(`SELECT r.request_id AS requestId,r.task_id AS taskId,r.class,r.kind,r.status,r.payload_ref AS payload,r.decision_ref AS decision
        FROM agent_requests r JOIN scheduled_turn_origins o ON r.task_id=o.task_id AND json_extract(r.origin_json,'$.turnId')=o.turn_id WHERE o.occurrence_id=? ORDER BY r.created_at,r.rowid`).all(runId) as {requestId:string;taskId:string;class:string;kind:string;status:string;payload:string;decision:string|null}[];
    const business=rows.filter(r=>r.class==='native'&&r.kind==='user_input'&&!isSecretQuestion(JSON.parse(r.payload)));
    const decisions=business.filter(r=>r.status==='resolved'&&r.decision).flatMap(r=>{const decision=actualBusinessDecision({...r,payload:JSON.parse(r.payload),decision:JSON.parse(r.decision!)});return decision?[decision]:[];});
    const pendingQuestions=business.filter(r=>r.status==='pending').flatMap(r=>{
      const request=this.agent.store.pendingRequests(r.taskId).find(v=>v.requestId===r.requestId);
      const task=this.agent.store.task(r.taskId);const selection=task&&JSON.parse(task.selection_json) as AgentSelection|undefined;
      return request&&selection?[{...request,taskId:r.taskId,driverId:selection.driverId}]:[];
    });
    return {questionCount:business.length,approvalCount:rows.length-business.length,decisions,pendingQuestions};
  }
  workbenchDetail(runId:string){
    const record=this.workbench.record(runId);if(!record)throw new Error('独立运行不存在');
    const draft=this.workbench.draft(record.draftId);if(!draft)throw new Error('草稿不存在');
    const detail=this.detail(runId),interactions=this.workbenchInteractions(runId),questions=this.agent.store.scheduledQuestions(runId);
    let current=false;
    if(!draft.publishedPlanId)try{this.workbench.base(draft);current=record.signature===(record.kind==='trial'?this.trialSignature(draft):this.optimizationSignature(draft,record.snapshot.optimizer));}catch{/* Comparison failed; old records stay inspectable. */}
    const latest=this.workbench.latestRun(draft.id,record.kind)?.runId===runId;
    const result=this.finalText(detail.result);
    const matchingExecution=current&&this.executionMatches(draft,record,detail);
    const adoptable=record.kind==='trial'&&matchingExecution&&latest&&!this.workbench.active(draft.id)&&detail.run.status==='completed'&&!!scheduleResultBody(result)&&!interactions.questionCount&&!interactions.approvalCount;
    const candidate=record.kind==='optimization'&&detail.run.status==='completed'&&!detail.report.total&&!interactions.questionCount&&!interactions.approvalCount&&!questions.length?parseOptimizationCandidate(result):null;
    return {record:{...record,run:detail.run},draft,detail,...interactions,questions,current,matchingExecution,adoptable,candidate,canApply:!!candidate&&matchingExecution&&latest&&!this.workbench.active(draft.id),fixedScheduleContext:FIXED_SCHEDULE_CONTEXT,optimizationProgress:this.optimizationTelemetry.read(detail.run)};
  }
  runHistory(input:ScheduleHistoryQuery={}){return queryScheduleHistory(this.store.db,input);}
  planVerification(plan:SchedulePlan):SchedulePlanVerification|null{
    if(plan.archived||plan.repair)return null;
    // Reuse the already-confirmed F38 execution identity, not merely the most
    // recent successful run. Title, calendar and notification changes do not
    // change that identity; prompt, provider/model, permission and workspace do.
    const current:ScheduleWorkbenchDraft={id:plan.id,revision:plan.revision,basePlanId:plan.id,baseRevision:plan.revision,publishedPlanId:null,adoptedTrialId:null,createdAt:plan.createdAt,updatedAt:plan.updatedAt,config:plan.config,schedule:plan.schedule,grace:plan.grace,enabled:plan.enabled};
    try{
      const record=this.workbench.verificationRecord(plan.id,this.trialSignature(current));
      if(!record)return null;
      const detail=this.detail(record.runId),interactions=this.workbenchInteractions(record.runId);
      if(detail.run.status==='completed'&&this.executionMatches(current,record,detail)&&!!scheduleResultBody(this.finalText(detail.result))&&!interactions.questionCount&&!interactions.approvalCount)
        return {runId:record.runId,revision:plan.revision,verifiedAt:detail.run.finishedAt};
    }catch{/* Changed provider, workspace or missing historical evidence cannot prove a pass. */}
    return null;
  }
  applyWorkbenchOptimization(draftId:string,revision:number,runId:string){
    const draft=this.workbench.requireDraft(draftId,revision),detail=this.workbenchDetail(runId);
    if(detail.record.draftId!==draftId||!detail.canApply||!detail.candidate)throw new Error('优化建议已失效或尚未完成');
    const updated=this.workbench.updatePrompt(draft,detail.candidate.prompt);this.changed();return updated;
  }
  applyWorkbenchDecision(draftId:string,revision:number,runId:string,requestId:string){
    const draft=this.workbench.requireDraft(draftId,revision),detail=this.workbenchDetail(runId);
    this.workbench.base(draft);
    const decision=detail.decisions.find(d=>d.requestId===requestId);
    if(detail.record.kind!=='trial'||detail.record.draftId!==draftId||!decision)throw new Error('没有已确认的业务回答');
    const rules=decision.rule.split('\n'),lines=new Set(draft.config.prompt.split('\n'));
    const addition=rules.filter(line=>!lines.has(line));
    const original=draft.config.prompt,separator=original.endsWith('\n\n')?'':original.endsWith('\n')?'\n':'\n\n';
    const prompt=addition.length?original+separator+'## 已确认的执行规则\n'+addition.join('\n'):original;
    if(Buffer.byteLength(prompt)>INPUT_TEXT_LIMIT)throw new Error('草稿超过输入上限');
    const updated=this.workbench.updatePrompt(draft,prompt);this.changed();return updated;
  }
  async publishWorkbenchDraft(draftId:string,revision:number,trialId:string|null,confirmedTier=false,allowUnverified=false){
    const draft=this.workbench.requireDraft(draftId,revision);
    const input=await this.prepareSave(this.draftSave(draft,draft.schedule,trialId?true:draft.enabled),confirmedTier,false);
    const result=this.workbench.publish(draftId,revision,trialId,()=>{
      if(trialId){
        const detail=this.workbenchDetail(trialId);
        if(detail.record.draftId!==draftId||!detail.adoptable||!input.enabled)throw new Error('该试运行不能作为当前版本的无人值守验证');
      }else if(input.enabled&&this.workbench.runsForDraft(draftId,'trial').length&&!allowUnverified)throw new Error('试运行未作为无人值守验证采用，请明确确认未经验证的启用');
      return this.store.save(input);
    });
    this.changed();this.tick();return result;
  }
  async stopWorkbench(runId:string){
    if(!this.workbench.record(runId))throw new Error('独立运行不存在');
    const run=this.store.run(runId)!;
    if(!run.turnId&&['claimed','preparing','dispatching'].includes(run.status)){this.store.finish(runId,'stopped',Date.now(),'用户停止独立运行');this.optimizationTelemetry.release(run);this.changed();return;}
    await this.stopRun(runId);
  }
  reconcileWorkbenchRun(runId:string){
    if(!this.workbench.record(runId))throw new Error('独立运行不存在');
    this.reconcileRun(runId);return this.workbenchDetail(runId);
  }
  assertFormalRun(id:string){
    const run=this.store.run(id);if(!run||!['manual','scheduled'].includes(run.trigger))throw new Error('正式运行不存在');
    return run;
  }
  async cleanupWorkspace(planId:string,revision:number,workspaceId:string){
    const p=this.store.plan(planId);if(!p||p.revision!==revision||p.enabled&&!p.archived||this.cleaningPlans.has(planId)||this.store.active().some(r=>r.planId===planId))throw new Error('请先暂停计划并等待原运行完成，再清理工作树');
    this.cleaningPlans.add(planId);try{await this.workspaces.cleanup(planId,workspaceId);this.changed();}finally{this.cleaningPlans.delete(planId);}
  }
  setEnabled(id:string,revision:number,enabled:boolean){if(this.cleaningPlans.has(id))throw new Error('正在清理工作区');const result=this.store.setEnabled(id,revision,enabled);this.changed();this.tick();return result;}
  archive(id:string,revision:number){const result=this.store.archive(id,revision);this.changed();this.tick();return result;}
  runNow(id:string,revision:number,requestId:string){if(this.cleaningPlans.has(id))throw new Error('正在清理工作区');if(!this.active||this.frozen)throw new Error('调度器暂不可用');const p=this.store.plan(id),c=this.store.claim(id,{now:Date.now(),trigger:'manual',expected:revision,requestId,hostBusy:!!p?.boundTask&&this.agent.tasks.taskBlockers(p.boundTask).length>0});if(c.kind==='claimed'){const actual=this.store.run(c.run.id);if(actual?.status==='claimed')this.dispatch(actual);}this.changed();return c;}
  start(){if(this.active)return;this.active=true;this.unobserveOptimization=this.agent.runs?.onLive?.(this.optimizationTelemetry.observe);this.unobserve=this.agent.store.subscribe(event=>{this.queueReconcile();if(['selection.changed','task.archived','task.removed','delegation.enabled','delegation.disabled'].includes(event.type))queueMicrotask(()=>{if(this.active)this.auditConfigurations(event.taskId);});});for(const run of this.store.active()){
    this.optimizationTelemetry.watch(run);
    if(run.status==='claimed'){
      if(run.trigger==='scheduled'&&assessDeadline(run.due,Date.now(),run.snapshot.grace,'resume')==='missed')this.store.finish(run.id,'skipped',Date.now(),'missed_before_dispatch');else this.dispatch(run);
    }else if(run.status==='dispatching'&&!run.turnId&&run.attempts===1){
      if(run.trigger==='scheduled'&&assessDeadline(run.due,Date.now(),run.snapshot.grace,'resume')==='missed')this.store.finish(run.id,'skipped',Date.now(),'missed_before_dispatch');else{this.store.retryUnaccepted(run.id);this.dispatch(this.store.run(run.id)!);}
    }else if(!run.turnId){this.store.setRunningState(run.id,'unknown','无法核对原受理记录');this.notify(this.store.run(run.id)!);}
  }this.reconcile();this.auditConfigurations();this.tick('resume');}
  pauseClaims(){this.frozen=true;clearTimeout(this.timer);this.timer=undefined;}
  resumeClaims(){if(!this.active)return;this.frozen=false;for(const run of this.store.active())if(run.status==='claimed')this.dispatch(run);this.tick('resume');}
  async stop(){this.active=false;this.pauseClaims();this.unobserve?.();this.unobserveOptimization?.();this.optimizationTelemetry.clear();for(const recovery of this.recovering.values())recovery.controller.abort();await Promise.allSettled([...this.pending.values(),...[...this.recovering.values()].map(r=>r.work)]);}
  tick(reason='tick'){
    clearTimeout(this.timer);this.timer=undefined;if(!this.active||this.frozen)return;
    try{const now=Date.now(),zone=effectiveZone();if(zone!==this.zone){this.store.reconcileZones(now);this.zone=zone;}
      for(const p of this.store.due(now)){const plan=this.store.plan(p.id)!;const c=this.store.claim(p.id,{now,expected:p.revision,reason,hostBusy:!!plan.boundTask&&this.agent.tasks.taskBlockers(plan.boundTask).length>0});if(c.kind==='claimed')this.dispatch(c.run);this.changed();}
    }catch(error){console.warn('[schedule] tick failed',error instanceof Error?error.name:'Error');}
    const next=this.store.nextDue();if(next!==null&&this.active&&!this.frozen)this.timer=setTimeout(()=>this.tick(),Math.max(1,Math.min(5000,next-Date.now())));
  }
  private dispatch(run:ScheduleRun){if(!this.active||this.frozen||run.status!=='claimed'||this.pending.has(run.id))return;
    this.optimizationTelemetry.watch(run);
    const work=Promise.resolve().then(()=>this.prepareAndAccept(run)).catch(error=>{
      const current=this.store.run(run.id),plan=this.store.executionPlan(run.planId);if(!current||current.turnId||!['dispatching','claimed'].includes(current.status))return;
      const text=error instanceof Error?error.message.slice(0,500):'准备失败';
      const linked=this.store.db.prepare("SELECT 1 FROM schedule_workspace_links WHERE (owner_id=? OR owner_id=?) AND status='needs_review'").get(run.id,run.planId);
      const stillValid=plan&&!plan.archived&&plan.revision===current.revision&&!plan.repair&&(current.trigger!=='scheduled'||plan.enabled&&!plan.ended&&assessDeadline(current.due,Date.now(),current.snapshot.grace,'resume')!=='missed');
      if(!linked&&stillValid&&this.store.retryUnaccepted(run.id))return;
      if(linked)this.repair(run.planId,'工作区准备结果待核对');
      this.notify(this.store.finish(run.id,'failed',Date.now(),text));
    }).finally(()=>{this.pending.delete(run.id);this.changed();this.queueReconcile();const next=this.store.run(run.id);if(next?.finishedAt!==null)this.optimizationTelemetry.release(run);if(next?.status==='claimed'&&this.active&&!this.frozen)this.dispatch(next);});this.pending.set(run.id,work);
  }
  private binding(taskId:string){
    const task=this.agent.store.task(taskId);if(!task||task.archived_at||task.parent_task_id)throw new Error('绑定任务已失效');
    const selection=JSON.parse(task.selection_json) as AgentSelection;
    const profile=this.options.profile(selection.profileId);
    if(!profile.available||selection.pendingSwitch||!statSync(realpathSync(task.cwd)).isDirectory())throw new Error('绑定目录或智能体不可用');
    if(task.project_id&&!this.store.db.prepare('SELECT 1 FROM projects WHERE id=? AND archived_at IS NULL').get(task.project_id))throw new Error('原项目已失效');
    const event=this.store.db.prepare("SELECT event_type FROM agent_events WHERE task_id=? AND event_type IN ('delegation.enabled','delegation.disabled') ORDER BY seq DESC LIMIT 1").get(taskId) as {event_type:string}|undefined;
    return {task,selection,profile,delegation:event?.event_type==='delegation.enabled'};
  }
  bindingPreview(id:string,revision:number){
    const plan=this.store.plan(id);if(!plan||plan.archived||plan.revision!==revision||!plan.boundTask)throw new Error('绑定计划已变化');
    const {task,selection,profile,delegation}=this.binding(plan.boundTask);
    if(task.project_id!==plan.config.projectId||!['ask','auto','full'].includes(selection.tier))throw new Error('绑定项目或权限失效，请重新选择任务');
    const before=plan.config;
    const after:ScheduleConfig={...before,dirId:task.dir_id,cwd:task.cwd,profileId:selection.profileId,model:selection.model,effort:selection.effort,tier:selection.tier as ScheduleConfig['tier'],retrySafeGit:selection.tier==='full'&&before.retrySafeGit===true,compatibility:profile.compatibility,delegation};
    const token=createHash('sha256').update(JSON.stringify([plan.id,plan.revision,plan.boundTask,task.selection_revision,after])).digest('hex');
    return {before,after,token};
  }
  reconfirm(id:string,revision:number,token:string){
    const {after,token:latest}=this.bindingPreview(id,revision);if(latest!==token)throw new Error('绑定配置已变化，请重新核对');
    const p=this.store.plan(id)!;if(!p.repair)throw new Error('计划没有需要确认的变化');
    const result=this.store.save({id,revision,config:after,schedule:p.schedule,grace:p.grace,enabled:p.enabled});
    this.changed();this.tick();return result;
  }
  private assertBinding(config:ScheduleConfig,taskId:string){
    const t=this.agent.store.task(taskId);if(!t||t.archived_at||t.parent_task_id)throw new Error('绑定任务已失效');
    const selection=JSON.parse(t.selection_json) as AgentSelection;
    const current=this.options.profile(selection.profileId);
    if(!current.available||t.project_id!==config.projectId||(!config.projectId&&t.dir_id!==null))throw new Error('绑定任务或智能体已失效');
    if(t.project_id&&!this.store.db.prepare('SELECT 1 FROM projects WHERE id=? AND archived_at IS NULL').get(t.project_id))throw new Error('原绑定项目已失效或归档');
    if(selection.model&&current.providerBacked&&current.models&&!current.models.includes(selection.model)&&!current.modelOptions?.some(m=>m.id===selection.model))throw new Error('绑定任务的当前模型已失效');
    const mode=this.store.db.prepare("SELECT event_type FROM agent_events WHERE task_id=? AND event_type IN ('delegation.enabled','delegation.disabled') ORDER BY seq DESC LIMIT 1").get(taskId) as {event_type:string}|undefined;
    if(selection.profileId!==config.profileId||selection.tier!==config.tier||config.compatibility!==current.compatibility||config.delegation!==(mode?.event_type==='delegation.enabled')||config.cwd&&realpathSync(config.cwd)!==realpathSync(t.cwd)||config.destination==='existing'&&config.dirId!==t.dir_id)throw new Error('绑定配置发生变化，需要重新确认');
    if(!statSync(t.cwd).isDirectory())throw new Error('绑定目录失效');
    return{task:t,selection};
  }
  private async prepareAndAccept(claimed:ScheduleRun){
    if(!this.active||this.frozen)return;const run=this.store.begin(claimed.id,Date.now()),c=run.snapshot.config;if(!run.taskId)throw new Error('未预留任务身份');
    const p=this.store.executionPlan(run.planId);if(!p||p.archived||p.revision!==run.revision){this.store.finish(run.id,'skipped',Date.now(),'plan_changed_before_prepare');return;}
    let profile:ReturnType<ScheduleService['options']['profile']>;
    try{profile=this.options.profile(c.profileId);}catch{this.repair(p.id,'智能体或供应商已不可用');this.notify(this.store.finish(run.id,'failed',Date.now(),'profile_unavailable'));return;}
    if(!profile.available||profile.compatibility!==c.compatibility){this.repair(p.id,'智能体配置变化，需要重新确认');this.notify(this.store.finish(run.id,'failed',Date.now(),'profile_changed'));return;}
    if(c.model&&profile.providerBacked&&profile.models&&!profile.models.includes(c.model)&&!profile.modelOptions?.some(m=>m.id===c.model)&&!p.boundTask){this.repair(p.id,'所选模型已不可用');this.notify(this.store.finish(run.id,'failed',Date.now(),'model_unavailable'));return;}
    const prior=this.agent.store.task(run.taskId);
    if(!prior&&(c.destination==='existing'||c.destination==='reuse'&&this.store.history(p.id).some(old=>old.taskId===run.taskId&&old.turnId))){this.repair(p.id,'原绑定任务已不存在');this.notify(this.store.finish(run.id,'failed',Date.now(),'bound_task_missing'));return;}
    if(prior){try{this.assertBinding(c,run.taskId);}catch(error){this.repair(p.id,error instanceof Error?error.message:'绑定任务已失效');throw error;}}
    let cwd:string;try{cwd=prior?c.workspace==='plan-worktree'?await this.workspaces.reuseBoundPlan(run,prior.cwd):prior.cwd:await this.workspaces.prepare(run);}catch(error){if(prior||c.workspace==='directory'&&(c.projectId||c.cwd))this.repair(p.id,'工作目录或原绑定工作树已失效，请修正');throw error;}
    if(!this.active||this.frozen){if(!this.store.retryUnaccepted(run.id))this.store.setRunningState(run.id,'unknown','第二次准备已中断，请核对原受理记录');return;}
    // User pause/edit/archive can race the asynchronous Git/directory work.
    // Reject that old occurrence before creating even an empty task; the
    // existing atomic accepted-input check still guards the final boundary.
    if(!this.store.beforeAccept(run.id,Date.now()))return;
    if(c.projectId&&!this.store.db.prepare('SELECT 1 FROM projects WHERE id=? AND archived_at IS NULL').get(c.projectId)){
      this.repair(p.id,'原项目已失效或归档');this.notify(this.store.finish(run.id,'failed',Date.now(),'project_unavailable'));return;
    }
    if(!prior){this.agent.tasks.create({clientTaskId:run.taskId,projectId:c.projectId,dirId:c.dirId,cwd,title:c.title,profileId:c.profileId,tier:c.tier,model:c.model,effort:c.effort,...(run.trigger==='optimization'?{carryExtensions:false}:{})},{planId:run.planId,occurrenceId:run.id});this.agent.delegations.setMode(run.taskId,c.delegation);}
    const t=this.agent.store.task(run.taskId)!;
    if((JSON.parse(t.selection_json) as AgentSelection).tier!==c.tier){this.repair(p.id,'当前执行器不支持已选择的权限档位');this.notify(this.store.finish(run.id,'failed',Date.now(),'tier_changed'));return;}
    let confirmed:ReturnType<ScheduleService['options']['profile']>;try{confirmed=this.options.profile(c.profileId);}catch{this.repair(p.id,'智能体或供应商已不可用');this.notify(this.store.finish(run.id,'failed',Date.now(),'profile_unavailable'));return;}if(!confirmed.available||confirmed.compatibility!==c.compatibility){this.repair(p.id,'智能体配置变化，需要重新确认');this.notify(this.store.finish(run.id,'failed',Date.now(),'profile_changed'));return;}
    this.agent.tasks.acceptScheduledOccurrence(this.store,run.id,t.selection_revision);
  }
  private queueReconcile(){if(!this.active||this.reconcileQueued)return;this.reconcileQueued=true;queueMicrotask(()=>{this.reconcileQueued=false;if(this.active)this.reconcile();});}
  private ownedTurns(runId:string){return this.store.db.prepare(`SELECT t.turn_id,t.task_id,t.status,t.run_id,t.accepted_at FROM scheduled_turn_origins o JOIN agent_turns t ON t.turn_id=o.turn_id WHERE o.occurrence_id=? ORDER BY t.accepted_at,t.rowid`).all(runId) as {turn_id:string;task_id:string;status:string;run_id:string|null;accepted_at:string}[];}
  private toolReport(run:ScheduleRun,readHistoricalReceipts=false){
    const {items,hasMore}=this.agent.store.scheduledToolItems(run.id);
    if(readHistoricalReceipts){
      for(const item of items){if(!unresolvedTool(item)||!item.runId||!item.turnId)continue;
        const id=item.nativeKey.split(':tool:').at(-1);if(!id||!/^call_[a-zA-Z0-9_-]+$/.test(id))continue;
        const retained=this.store.db.prepare('SELECT binding_id FROM agent_retained_run_identity WHERE run_id=?').get(item.runId) as {binding_id:string}|undefined;
        const bindingId=this.agent.store.run(item.runId)?.binding_id??retained?.binding_id,binding=bindingId&&this.agent.store.binding(bindingId);
        if(!binding||binding.driver_id!=='antigravity-acp'||binding.task_id!==item.taskId||!binding.native_id)continue;
        const result=readNativeCommandReceipts(join(binding.state_root,'.gemini'),binding.native_id,-1,new Set([id]))[0];
        if(result&&result.completedAt+999>=(run.startedAt??run.claimedAt)){item.terminal=result.exitCode===0?'completed':'failed';item.payload={...item.payload,status:item.terminal,output:{exit_code:result.exitCode,output:result.output,source:'native_receipt'}};}
      }
    }
    return{report:buildScheduleToolReport(items,hasMore),unresolved:hasMore||items.some(unresolvedTool),items};
  }
  private legacyUnverified(runId:string){return !!this.store.db.prepare(legacyUnverifiedSql).get(runId);}
  private effectiveStatus(id:string,status:string){return status==='completed'&&this.legacyUnverified(id)?'unknown':status;}
  /** A history/list summary must be taken from the same final parent turn as
   * the result screen. Never use the latest message from a reused task. Keep
   * the query projection small; list refreshes do not load full timelines. */
  private summary(runId:string,status:string,reason:string|null){
    if(status==='unknown'&&this.legacyUnverified(runId))return reason??'历史运行存在未核对的工具回执';
    if(status!=='completed')return reason;
    const row=this.store.db.prepare(`SELECT substr(json_extract(i.payload_ref,'$.text'),1,240) AS text
      FROM schedule_occurrences r JOIN agent_items i ON i.task_id=r.task_id
      WHERE r.id=? AND i.type='assistant_message' AND i.terminal_state='completed' AND json_extract(i.payload_ref,'$.phase') IS NOT 'commentary' AND i.turn_id=(
        SELECT t.turn_id FROM scheduled_turn_origins o JOIN agent_turns t ON t.turn_id=o.turn_id
        WHERE o.occurrence_id=r.id AND t.task_id=r.task_id ORDER BY t.accepted_at DESC,t.rowid DESC LIMIT 1)
      ORDER BY i.ordinal DESC LIMIT 1`).get(runId) as {text:string|null}|undefined;
    return row?.text?.replace(/\s+/g,' ').trim()||'暂无最终回复';
  }
  list(includeArchived=false){
    const latest=this.store.db.prepare(`SELECT p.id AS planId,r.id,r.status,r.reason,r.claimed_at AS claimedAt
      FROM schedule_plans p JOIN schedule_occurrences r ON r.id=(SELECT id FROM schedule_occurrences WHERE plan_id=p.id ORDER BY claimed_at DESC,rowid DESC LIMIT 1)
      WHERE p.purpose='formal' ${includeArchived?'':'AND p.archived=0'}`).all() as {planId:string;id:string;status:string;reason:string|null;claimedAt:number}[];
    const byPlan=new Map(latest.map(r=>{const status=this.effectiveStatus(r.id,r.status);return [r.planId,{id:r.id,status,claimedAt:r.claimedAt,summary:this.summary(r.id,status,r.reason)}] as const;}));
    return this.store.list(includeArchived).map(p=>({...p,recent:byPlan.get(p.id)??null}));
  }
  history(planId:string){return this.store.history(planId).map(run=>{const status=this.effectiveStatus(run.id,run.status) as ScheduleRun['status'];return {...run,status,summary:this.summary(run.id,status,run.reason)};});}
  private startGitRecovery(run:ScheduleRun,evidence:ReturnType<ScheduleService['toolReport']>){
    if(!this.active||this.frozen||this.recoverySuppressed.has(run.id)||!run.snapshot.config.retrySafeGit||run.snapshot.config.tier!=='full'||run.actualConfig?.tier!=='full'||!run.actualConfig?.cwd||!run.turnId||!run.taskId)return false;
    const plan=this.store.executionPlan(run.planId);if(!plan||plan.archived||plan.revision!==run.revision||run.trigger==='scheduled'&&!plan.enabled)return false;
    // Retry only commands from the root task with a known transient non-zero result.
    const safeDirectory=(cwd:string|null)=>{try{return !cwd||realpathSync(cwd)===realpathSync(run.actualConfig!.cwd);}catch{return false;}};
    const eligible=evidence.report.entries.filter(row=>row.taskId===run.taskId&&row.recoveryEligible&&safeDirectory(row.workingDirectory)&&evidence.items.filter(item=>item.taskId===row.taskId&&item.payload?.hostRecovery===true&&item.payload?.recoveryOf===row.itemId).length<SCHEDULE_GIT_RETRY_LIMIT);
    if(!eligible.length)return false;
    try{this.assertBinding(run.snapshot.config,run.taskId);}catch{return false;}
    const release=this.agent.tasks.holdScheduledRecovery(run.taskId);if(!release)return false;
    const controller=new AbortController(),signal=controller.signal;
    const work=Promise.resolve().then(async()=>{
      for(const row of eligible){
        let retryCount=evidence.items.filter(item=>item.taskId===row.taskId&&item.payload?.hostRecovery===true&&item.payload?.recoveryOf===row.itemId).length;
        while(retryCount<SCHEDULE_GIT_RETRY_LIMIT&&!signal.aborted){
          try{await delay(this.options.retryDelayMs??SCHEDULE_GIT_RETRY_DELAY_MS,undefined,{signal});}catch{break;}
          const current=this.store.run(run.id),currentPlan=this.store.executionPlan(run.planId);
          if(!current||current.reason==='user_stop_requested'||!currentPlan||currentPlan.archived||currentPlan.revision!==run.revision||run.trigger==='scheduled'&&!currentPlan.enabled)break;
          // Recheck configuration and task ownership immediately before writing.
          try{this.assertBinding(run.snapshot.config,run.taskId!);}catch{break;}
          retryCount++;
          const nativeKey=`schedule-recovery:${run.id}:${row.itemId}:${retryCount}`,payload={name:row.label,input:{CommandLine:row.label},hostRecovery:true,recoveryOf:row.itemId,attempt:retryCount,status:'in_progress'};
          const item={taskId:run.taskId!,turnId:run.turnId!,runId:null,nativeKey,type:'tool_call'};
          this.agent.store.upsertItem({...item,payload,terminalState:null});
          let result:Awaited<ReturnType<GitRecoveryExecutor>>;
          try{result=await (this.options.retryGit??retryScheduledGitPull)(run.actualConfig!.cwd,row.label,signal);}catch{result={exitCode:null,output:'重试回执未知',uncertain:true};}
          const terminal=result.uncertain?'unconfirmed':result.exitCode===0?'completed':'failed';
          this.agent.store.upsertItem({...item,payload:{...payload,status:terminal,output:{output:result.output,exit_code:result.exitCode}},terminalState:terminal});
          if(terminal==='completed'||terminal==='unconfirmed'||result.skipped||!(/\b(?:curl (?:18|28|56)|early EOF|connection reset by peer|connection timed out|HTTP (?:502|503|504))\b/i.test(result.output)))break;
        }
      }
    }).catch(()=>{this.recoverySuppressed.add(run.id);}).finally(()=>{this.recoverySuppressed.add(run.id);this.recovering.delete(run.id);this.queueReconcile();release();});
    this.recovering.set(run.id,{controller,work});return true;
  }
  reconcile(){for(const run of this.store.active()){
    if(this.recovering.has(run.id))continue;
    if(!run.turnId||!run.taskId)continue;const root=this.agent.store.turn(run.turnId);
    if(!root||root.task_id!==run.taskId||root.client_input_id!==run.inputId){if(run.status!=='unknown'){this.store.setRunningState(run.id,'unknown','原任务回合无法核对');this.notify(this.store.run(run.id)!);}continue;}
    const owned=this.ownedTurns(run.id),turnIds=new Set(owned.map(t=>t.turn_id));
    const taskIds=new Set(owned.map(t=>t.task_id));
    const pending=[...taskIds].flatMap(id=>this.agent.store.pendingRequests(id)).filter(r=>{try{return ['pending','approved_pending_bind'].includes(r.status)&&turnIds.has(r.origin?.turnId);}catch{return false;}});
    const treeOpen=!!this.store.db.prepare(`SELECT 1 FROM agent_delegations d JOIN scheduled_turn_origins o ON o.task_id=d.child_task_id WHERE o.occurrence_id=? AND d.delivery_state IN ('queued','running','queued_for_parent') LIMIT 1`).get(run.id);
    if(pending.length){
      if(run.status!=='waiting')this.store.setRunningState(run.id,'waiting');
      for(const r of pending)this.notice({key:run.id+':request:'+r.requestId,planId:run.planId,runId:run.id,taskId:owned.find(t=>t.turn_id===r.origin.turnId)?.task_id??run.taskId,turnId:r.origin.turnId??run.turnId,requestId:r.requestId,status:'waiting'});
      continue;
    }
    const questions=this.agent.store.scheduledQuestions(run.id),nodeStates=this.agent.store.scheduledNativeNodeStates(run.id);
    const nativeOpen=owned.some(t=>t.run_id&&this.agent.runs.scheduledNativeBusy(t.run_id,run.id));
    if(treeOpen||nativeOpen||owned.some(t=>['accepted','dispatching','started'].includes(t.status)||this.agent.tasks.isSettlingTurn(t.task_id,t.turn_id))){if(run.status!=='running')this.store.setRunningState(run.id,'running');continue;}
    if(questions.some(q=>q.state==='declining')&&owned.some(t=>t.run_id&&this.agent.runs.active(t.run_id)))continue;
    if(owned.some(t=>t.status==='unknown')||questions.some(q=>q.state==='declining'||q.state==='unconfirmed')||nodeStates.some(n=>!n.terminal||n.terminal==='unconfirmed')){
      if(run.status!=='unknown'){this.store.setRunningState(run.id,'unknown',questions.some(q=>q.state==='declining'||q.state==='unconfirmed')?'原生业务澄清回应未确认':nodeStates.some(n=>!n.terminal||n.terminal==='unconfirmed')?'所属原生子 Agent 结果待核对':'所属原回合结果未知');this.notify(this.store.run(run.id)!);}continue;
    }
    const finalParent=owned.filter(t=>t.task_id===run.taskId).at(-1)??root;
    const retiredOwnedRequest=run.reason==='user_stop_requested'&&!!this.store.db.prepare(`SELECT 1 FROM scheduled_turn_origins o
      JOIN agent_requests r ON r.task_id=o.task_id AND json_extract(r.origin_json,'$.turnId')=o.turn_id
      JOIN agent_events e ON e.task_id=r.task_id AND e.event_type='request.retired' AND json_extract(e.payload,'$.requestId')=r.request_id
      WHERE o.occurrence_id=? AND r.status='retired' AND json_extract(e.payload,'$.reason')=? LIMIT 1`).get(run.id,occurrenceStopReason(run.id));
    const stopped=run.reason==='user_stop_requested'&&(retiredOwnedRequest||owned.some(t=>t.status==='interrupted'||t.status==='canceled')||!owned.some(t=>['accepted','dispatching','started'].includes(t.status)));
    const evidence=this.toolReport(run);
    if(!stopped&&evidence.unresolved){if(run.status!=='unknown'){this.store.setRunningState(run.id,'unknown','所属工具未取得完整回执');this.notify(this.store.run(run.id)!);}continue;}
    const reply=this.agent.store.scheduledFinalReply(finalParent.task_id,finalParent.turn_id);
    const marker=scheduleResultMarker(this.finalText(reply));
    const nativeFailure=nodeStates.some(n=>n.terminal==='failed');
    const lateNode=nodeStates.some(n=>reply&&n.terminal==='completed'&&Date.parse(n.updatedAt)>Date.parse(reply.updatedAt));
    const optimizationFailure=run.trigger==='optimization'&&(!parseOptimizationCandidate(this.finalText(reply))||evidence.report.total>0||questions.length>0||pending.length>0);
    const questionFailure=questions.some(q=>q.state==='stopped'||q.kind==='optimization')||questions.some(q=>q.kind==='business')&&(marker!=='completed'||!scheduleResultBody(this.finalText(reply)))||marker==='needs_rule';
    if(!stopped&&!questionFailure&&!nativeFailure&&!lateNode&&this.startGitRecovery(run,evidence))continue;
    // Do not turn an earlier failed/recovered operation into a verdict on the whole goal.
    // A final parent reply is necessary to call a tool-using run completed.
    const missingReport=(evidence.report.total>0||run.trigger==='trial'||run.trigger==='optimization'||questions.length>0||nodeStates.length>0)&&!scheduleResultBody(this.finalText(reply));
    const mixed=evidence.report.succeeded>0&&evidence.report.failed>0;
    const state=stopped?'stopped':optimizationFailure?'failed':questionFailure||nativeFailure||lateNode?(evidence.report.succeeded>0||nodeStates.some(n=>n.terminal==='completed')?'partial':'failed'):finalParent.status==='canceled'||finalParent.status==='interrupted'?'stopped':mixed?'partial':finalParent.status==='completed'&&!missingReport&&!evidence.report.failed?'completed':'failed';
    const receiptReason=evidence.report.failed?`工具回执：${evidence.report.succeeded} 成功，${evidence.report.failed} 失败${missingReport?'；未收到最终汇报':''}`:null;
    const reason=optimizationFailure&&!stopped?'优化未返回安全、可应用的文本结果，原提示词已保留':questionFailure&&!stopped?'需补充执行规则：本轮未取得确认的完整业务结果'+(receiptReason?'；'+receiptReason:''):!stopped&&(nativeFailure||lateNode)?nativeFailure?'所属原生子 Agent 未全部成功':'所属原生子 Agent 后续才结束，未取得完整的父回合最终汇报':state==='partial'?receiptReason:state==='failed'?(this.agent.store.turn(finalParent.turn_id) as {error_code?:string}|undefined)?.error_code??receiptReason??(missingReport?'未收到最终汇报':'原回合失败'):state==='stopped'?'本次运行已停止':null;
    this.store.finish(run.id,state,Date.now(),reason);this.recoverySuppressed.delete(run.id);this.notify(this.store.run(run.id)!);
    if(run.trigger==='optimization'){
      this.optimizationTelemetry.release(run);const live=this.agent.runs.runForTask(run.taskId);
      if(live&&!this.agent.runs.busy(live.runId)&&!this.agent.runs.nativeBusy(live.runId))void this.agent.runs.close(live.runId).catch(()=>{});
    }
  }this.changed();}
  private notify(run:ScheduleRun){
    if(run.trigger==='trial'||run.trigger==='optimization')return;
    if(run.status==='completed'&&!run.snapshot.config.notifyCompleted||!['completed','partial','failed','unknown'].includes(run.status))return;
    this.notice({key:run.id+':'+run.status,planId:run.planId,runId:run.id,taskId:run.taskId,turnId:run.turnId,requestId:null,status:run.status});
  }
  async stopRun(id:string){
    const r=this.store.run(id);if(!r||!r.taskId||!r.turnId||!['running','waiting'].includes(r.status))throw new Error('运行已结束或未受理');
    const recovery=this.recovering.get(id);if(recovery){if(!this.store.requestStop(id))throw new Error('运行已结束或未受理');recovery.controller.abort();await recovery.work;this.reconcile();return;}
    const owned=this.ownedTurns(id),turnIds=new Set(owned.map(t=>t.turn_id));
    const active=owned.filter(t=>['accepted','dispatching','started'].includes(t.status));
    const nativeOwned=[...new Map(owned.filter(t=>t.run_id&&this.agent.runs.scheduledNativeBusy(t.run_id,id)).map(t=>[t.run_id!,t])).values()];
    const unexecuted=[...new Set(owned.map(t=>t.task_id))].flatMap(taskId=>this.agent.store.pendingRequests(taskId))
      .filter(req=>req.class==='host_business'&&turnIds.has(req.origin?.turnId)&&['waiting_user','approved_pending_bind','queued_for_slot'].includes(req.payload?.phase));
    if(!active.length&&!nativeOwned.length&&(!unexecuted.length||!this.agent.requests))throw new Error('原运行身份已变化，请查看任务');
    for(const t of nativeOwned){
      const live=this.agent.runs.runForTask(t.task_id);
      if(!live||live.runId!==t.run_id||live.turnId&&!turnIds.has(live.turnId))throw new Error('原运行身份已变化，请核对任务');
    }
    if(!this.store.requestStop(id))throw new Error('运行已结束或未受理');
    for(const req of unexecuted)this.agent.requests?.retire(req.requestId,occurrenceStopReason(id),false);
    for(const t of active){
      const current=this.agent.store.turn(t.turn_id);if(!current||current.task_id!==t.task_id||!['accepted','dispatching','started'].includes(current.status))continue;
      if(current.status==='accepted'){this.agent.tasks.cancelQueued(t.task_id,t.turn_id);continue;}
      const live=this.agent.runs.runForTask(t.task_id);if(current.run_id&&live?.runId===current.run_id&&(current.status==='dispatching'||this.agent.runs.active(live.runId)?.turnId===t.turn_id))await this.agent.tasks.stop(t.task_id,false,live.runId);
      else throw new Error('原运行身份已变化，请核对任务');
    }
    for(const t of nativeOwned)if(!active.some(a=>a.run_id===t.run_id))await this.agent.tasks.stop(t.task_id,false,t.run_id!);
    this.reconcile();
  }
  reconcileRun(id:string){
    const run=this.store.run(id);if(run?.status==='unknown'&&run.turnId&&run.taskId&&!this.recovering.has(id)){
      const owned=this.ownedTurns(id);
      if(!owned.some(t=>['accepted','dispatching','started'].includes(t.status))&&!this.agent.tasks.taskBlockers(run.taskId).length){
        const evidence=this.toolReport(run,true);
        if(!evidence.unresolved&&evidence.report.total>0){
          const recovered=evidence.items.filter(i=>i.payload?.output?.source==='native_receipt');
          if(recovered.length){
            for(const i of recovered)this.agent.store.upsertItem({taskId:i.taskId,turnId:i.turnId,runId:i.runId,nativeKey:i.nativeKey,type:i.type,payload:i.payload,terminalState:i.terminal});
            this.store.finish(run.id,evidence.report.succeeded&&evidence.report.failed?'partial':'failed',Date.now(),'已核对原工具回执，原运行没有确认的最终汇报');this.notify(this.store.run(run.id)!);
          }
        }
      }
    }
    this.reconcile();return this.detail(id);
  }
  detail(id:string){
    const stored=this.store.run(id);if(!stored)throw new Error('运行不存在');
    const historicalUnverified=stored.status==='completed'&&this.legacyUnverified(id);
    const run:ScheduleRun=historicalUnverified?{...stored,status:'unknown',reason:'历史运行过早结束，最终汇报未经确认'}:stored;
    const turns=this.ownedTurns(id),{items,hasMore}=this.agent.store.scheduledItems(id);
    const evidence=this.toolReport(run,historicalUnverified);
    if(historicalUnverified){for(const item of items){const matched=evidence.items.find(x=>x.itemId===item.itemId);if(matched){item.terminal=matched.terminal;item.payload=matched.payload;}}}
    const finalParent=turns.filter(t=>t.task_id===run.taskId).at(-1);
    const result=(['completed','partial','failed'].includes(run.status))&&finalParent?this.agent.store.scheduledFinalReply(finalParent.task_id,finalParent.turn_id):null;
    const task=run.taskId?this.agent.store.task(run.taskId):undefined;
    const target=task&&run.turnId&&this.agent.store.turn(run.turnId)?{taskId:task.id,turnId:run.turnId,archived:!!task.archived_at}:null;
    const requests=turns.flatMap(t=>this.agent.store.pendingRequests(t.task_id).filter(r=>['pending','approved_pending_bind'].includes(r.status)&&r.origin?.turnId===t.turn_id).map(r=>({taskId:t.task_id,turnId:t.turn_id,requestId:r.requestId,kind:r.kind})));
    const workspace=run.workspaceId?this.store.db.prepare('SELECT path,base_ref AS baseRef,base_commit AS baseCommit,branch,status FROM schedule_workspace_links WHERE id=?').get(run.workspaceId) as {path:string;baseRef:string|null;baseCommit:string|null;branch:string|null;status:string}|undefined:undefined;
    const changes=(this.store.db.prepare(`SELECT c.task_id AS taskId,c.turn_id AS turnId,c.status,c.incomplete_reason AS reason,c.changed_files_json AS files,a.archived_at AS archived
      FROM scheduled_turn_origins o JOIN agent_turn_changes c ON c.turn_id=o.turn_id AND c.task_id=o.task_id JOIN agent_tasks a ON a.task_id=c.task_id
      WHERE o.occurrence_id=? ORDER BY c.rowid`).all(id) as {taskId:string;turnId:string;status:string;reason:string|null;files:string;archived:string|null}[]).map(row=>{
      const files=JSON.parse(row.files) as {path:string}[];return {taskId:row.taskId,turnId:row.turnId,status:row.status,reason:row.reason,archived:!!row.archived,total:files.length,files:files.slice(0,8).map(f=>f.path)};
    });
    return{run,items,hasMore,result,report:evidence.report,historicalUnverified,requests,target,workspace,changes,missingTarget:!!run.turnId&&!target};
  }
}
