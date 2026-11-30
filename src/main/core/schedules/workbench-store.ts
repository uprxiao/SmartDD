import {randomUUID,createHash} from 'node:crypto';
import type {ScheduleConfig,ScheduleGrace,SchedulePlan} from '@shared/schedule';
import {scheduleWorkbenchContentSchema,scheduleWorkbenchDraftSaveSchema,scheduleWorkbenchRunSnapshotSchema,type ScheduleWorkbenchContent,type ScheduleWorkbenchDraft,type ScheduleWorkbenchDraftSave,type ScheduleWorkbenchKind,type ScheduleWorkbenchRun,type ScheduleTrialEnvironment,type ScheduleOptimizationSelection} from '@shared/schedule-workbench';
import type {ScheduleStore} from './store';

const ACTIVE="'claimed','preparing','dispatching','running','waiting','unknown'";
const draftColumns='id,revision,base_plan_id AS basePlanId,base_revision AS baseRevision,content,published_plan_id AS publishedPlanId,adopted_trial_id AS adoptedTrialId,created_at AS createdAt,updated_at AS updatedAt';
const recordColumns='run_id AS runId,draft_id AS draftId,kind,draft_revision AS draftRevision,signature,snapshot,environment,previous_run_id AS previousRunId,feedback,created_at AS createdAt';
type DraftRow=Omit<ScheduleWorkbenchDraft,keyof ScheduleWorkbenchContent>&{content:string};
type RecordRow=Omit<ScheduleWorkbenchRun,'snapshot'|'run'>&{snapshot:string};
const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const workbenchExecutionSignature=(content:ScheduleWorkbenchContent,actualIdentity?:unknown)=>{
  const {title:_title,notifyCompleted:_notify,compatibility:_compat,...config}=content.config;
  return hash([config,actualIdentity??null]);
};
export const workbenchOptimizationSignature=(content:ScheduleWorkbenchContent)=>{
  const {compatibility:_compat,notifyCompleted:_notify,...config}=content.config;
  return hash([config,content.schedule]);
};

export class ScheduleWorkbenchStore{
  constructor(private readonly ledger:ScheduleStore){}
  private get db(){return this.ledger.db;}
  private tx<T>(fn:()=>T):T{return this.db.transaction(fn).immediate();}
  draft(id:string):ScheduleWorkbenchDraft|undefined{
    const row=this.db.prepare(`SELECT ${draftColumns} FROM schedule_workbench_drafts WHERE id=?`).get(id) as DraftRow|undefined;
    return row&&this.decodeDraft(row);
  }
  private decodeDraft(row:DraftRow):ScheduleWorkbenchDraft{
    const {content,...rest}=row;return {...rest,...scheduleWorkbenchContentSchema.parse(JSON.parse(content))};
  }
  requireDraft(id:string,revision:number):ScheduleWorkbenchDraft{
    const draft=this.draft(id);
    if(!draft||draft.publishedPlanId||draft.revision!==revision)throw new Error('草稿已变化或已经启用，请重新读取');
    return draft;
  }
  base(draft:ScheduleWorkbenchDraft){
    if(!draft.basePlanId)return undefined;
    const p=this.ledger.plan(draft.basePlanId);
    if(!p||p.archived||p.revision!==draft.baseRevision)throw new Error('正式计划已变化，请重新打开当前版本编辑');
    return p;
  }
  save(raw:ScheduleWorkbenchDraftSave,now=Date.now()):ScheduleWorkbenchDraft{
    const {id,revision,basePlanId,baseRevision,...fields}=scheduleWorkbenchDraftSaveSchema.parse(raw);
    const content=scheduleWorkbenchContentSchema.parse(fields),json=JSON.stringify(content);
    if(Buffer.byteLength(json)>1024*1024)throw new Error('草稿过大，请缩短提示词');
    return this.tx(()=>{
      if(id){
        const prior=this.requireDraft(id,revision??-1);
        if(basePlanId!==undefined&&basePlanId!==prior.basePlanId||baseRevision!==undefined&&baseRevision!==prior.baseRevision)throw new Error('草稿来源不能修改');
        const previousContent=scheduleWorkbenchContentSchema.parse({config:prior.config,schedule:prior.schedule,grace:prior.grace,enabled:prior.enabled});
        if(JSON.stringify(previousContent)===json)return prior;
        this.db.prepare('UPDATE schedule_workbench_drafts SET content=?,revision=revision+1,updated_at=? WHERE id=?').run(json,now,id);
        return this.draft(id)!;
      }
      if(revision!==undefined||!!basePlanId!==!!baseRevision)throw new Error('草稿来源或修订不匹配');
      if(basePlanId){const p=this.ledger.plan(basePlanId);if(!p||p.archived||p.revision!==baseRevision)throw new Error('正式计划已变化，请重新打开当前版本');}
      const draftId=randomUUID();
      this.db.prepare('INSERT INTO schedule_workbench_drafts(id,revision,base_plan_id,base_revision,content,created_at,updated_at) VALUES(?,1,?,?,?,?,?)').run(draftId,basePlanId??null,baseRevision??null,json,now,now);
      return this.draft(draftId)!;
    });
  }
  record(runId:string):ScheduleWorkbenchRun|undefined{
    const row=this.db.prepare(`SELECT ${recordColumns} FROM schedule_workbench_runs WHERE run_id=?`).get(runId) as RecordRow|undefined;
    return row&&this.decodeRecord(row);
  }
  private decodeRecord(row:RecordRow):ScheduleWorkbenchRun{
    const run=this.ledger.run(row.runId);if(!run)throw new Error('独立运行记录缺失');
    return {...row,snapshot:scheduleWorkbenchRunSnapshotSchema.parse(JSON.parse(row.snapshot)),run};
  }
  list(){
    const drafts=(this.db.prepare(`SELECT ${draftColumns} FROM schedule_workbench_drafts ORDER BY updated_at DESC,rowid DESC`).all() as DraftRow[]).map(row=>this.decodeDraft(row));
    const runs=(this.db.prepare(`SELECT ${recordColumns} FROM schedule_workbench_runs ORDER BY created_at DESC,rowid DESC`).all() as RecordRow[]).map(row=>this.decodeRecord(row));
    return {drafts,runs};
  }
  runsForDraft(draftId:string,kind?:ScheduleWorkbenchKind):ScheduleWorkbenchRun[]{
    const rows=(kind?this.db.prepare(`SELECT ${recordColumns} FROM schedule_workbench_runs WHERE draft_id=? AND kind=? ORDER BY created_at DESC,rowid DESC`).all(draftId,kind):this.db.prepare(`SELECT ${recordColumns} FROM schedule_workbench_runs WHERE draft_id=? ORDER BY created_at DESC,rowid DESC`).all(draftId)) as RecordRow[];
    return rows.map(row=>this.decodeRecord(row));
  }
  /** Latest evidence of the same execution identity, linked only by formal plan ID.
   * A published draft contributes only the explicitly adopted trial. */
  verificationRecord(planId:string,signature:string):ScheduleWorkbenchRun|undefined{
    const columns=recordColumns.split(',').map(column=>'w.'+column).join(',');
    const row=this.db.prepare(`SELECT ${columns} FROM schedule_workbench_runs w
      JOIN schedule_workbench_drafts d ON d.id=w.draft_id
      WHERE COALESCE(d.published_plan_id,d.base_plan_id)=? AND w.kind='trial' AND w.signature=?
        AND (d.published_plan_id IS NULL OR d.adopted_trial_id=w.run_id)
      ORDER BY w.created_at DESC,w.rowid DESC LIMIT 1`).get(planId,signature) as RecordRow|undefined;
    return row&&this.decodeRecord(row);
  }
  latestRun(draftId:string,kind:ScheduleWorkbenchKind):ScheduleWorkbenchRun|undefined{
    const row=this.db.prepare(`SELECT ${recordColumns} FROM schedule_workbench_runs WHERE draft_id=? AND kind=? ORDER BY created_at DESC,rowid DESC LIMIT 1`).get(draftId,kind) as RecordRow|undefined;
    return row&&this.decodeRecord(row);
  }
  active(draftId:string){
    return !!this.db.prepare(`SELECT 1 FROM schedule_workbench_runs w JOIN schedule_occurrences r ON r.id=w.run_id WHERE w.draft_id=? AND r.status IN (${ACTIVE}) LIMIT 1`).get(draftId);
  }
  existingRequest(draftId:string,requestId:string,semantic:string):ScheduleWorkbenchRun|undefined{
    const previous=this.db.prepare('SELECT run_id,semantic FROM schedule_workbench_runs WHERE draft_id=? AND request_id=?').get(draftId,requestId) as {run_id:string;semantic:string}|undefined;
    if(!previous)return;
    if(previous.semantic!==semantic)throw new Error('请求标识已用于其他试运行或优化配置');
    return this.record(previous.run_id);
  }
  start(input:{draftId:string;revision:number;requestId:string;kind:ScheduleWorkbenchKind;signature:string;runtimeConfig:ScheduleConfig;grace:ScheduleGrace;environment?:ScheduleTrialEnvironment;previousRunId?:string;feedback?:string;optimizer?:ScheduleOptimizationSelection;semantic:string},now=Date.now()):ScheduleWorkbenchRun{
    return this.tx(()=>{
      const old=this.existingRequest(input.draftId,input.requestId,input.semantic);if(old)return old;
      const draft=this.requireDraft(input.draftId,input.revision);this.base(draft);
      if(this.active(draft.id))throw new Error('当前草稿有未结束的独立运行，请先核对原记录');
      const snapshot=scheduleWorkbenchRunSnapshotSchema.parse({config:draft.config,schedule:draft.schedule,grace:draft.grace,enabled:draft.enabled,...(input.kind==='optimization'&&input.optimizer?{optimizer:input.optimizer}:{})});
      const run=this.ledger.createInternalRun(input.kind,input.runtimeConfig,input.grace,now);
      this.db.prepare('INSERT INTO schedule_workbench_runs(run_id,draft_id,request_id,kind,draft_revision,signature,snapshot,environment,previous_run_id,feedback,semantic,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(run.id,draft.id,input.requestId,input.kind,draft.revision,input.signature,JSON.stringify(snapshot),input.environment??null,input.previousRunId??null,input.feedback??null,input.semantic,now);
      return this.record(run.id)!;
    });
  }
  updatePrompt(draft:ScheduleWorkbenchDraft,prompt:string){
    return this.save({id:draft.id,revision:draft.revision,config:{...draft.config,prompt},schedule:draft.schedule,grace:draft.grace,enabled:draft.enabled});
  }
  publish(draftId:string,revision:number,trialId:string|null,save:(draft:ScheduleWorkbenchDraft)=>SchedulePlan){
    return this.tx(()=>{
      const draft=this.requireDraft(draftId,revision);this.base(draft);
      if(this.active(draft.id))throw new Error('当前草稿仍有未结束的运行');
      const plan=save(draft);
      this.db.prepare('UPDATE schedule_workbench_drafts SET published_plan_id=?,adopted_trial_id=?,updated_at=? WHERE id=?').run(plan.id,trialId,Date.now(),draftId);
      return plan;
    });
  }
}
