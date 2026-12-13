import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {botTeamIdSchema,botContentRefSchema,botDigestSchema,botInstanceIdSchema,botInstanceRevisionIdSchema} from '@shared/bot-config';
import type {BotPlanActor} from '@shared/bot-plan';
import {botRequirementInputSchema,botAcceptanceCriteriaSchema,botRequirementRevisionIdSchema,botWorkIdSchema,type BotWorkOriginScope} from '@shared/bot-work';
import type {ActualBotActor} from './actor-service';
import type {BotPreparationAuthority,PreparationHost} from './preparation-service';
import {botCanonicalDigest} from './content-store';
import {markdownTemplate,renderArtifact} from './work-markdown';
import {workEvent} from './work-ledger';

export const requestMaterialsSchema=z.object({
  requestId:z.string().uuid(),memberId:botInstanceIdSchema,memberRevisionId:botInstanceRevisionIdSchema,
  requirementRevisionId:botRequirementRevisionIdSchema,roleKey:z.string().trim().min(1).max(100),
  template:z.enum(['requirements','prototype']),instruction:z.string().trim().min(1).max(8000),
}).strict();
export const submitMaterialsSchema=z.object({
  requestId:z.string().uuid(),sections:z.record(z.string(),z.string().max(64000)),
}).strict();
export const prepareConfirmationSchema=z.object({
  requirementRevisionId:botRequirementRevisionIdSchema,markdown:botRequirementInputSchema.shape.markdown,
  acceptanceCriteria:botAcceptanceCriteriaSchema.refine(rows=>rows.length>0,'确认稿须包含可验证的验收条件'),
  materials:z.array(z.object({versionId:z.string().uuid(),digest:botDigestSchema}).strict()),
}).strict();
const sourceSchema=z.object({
  taskId:z.string().min(1),runId:z.string().min(1),turnId:z.string().min(1),bindingId:z.string().uuid(),
  memberId:botInstanceIdSchema,memberRevisionId:botInstanceRevisionIdSchema,
}).strict();
const sourceOf=(a:ActualBotActor)=>sourceSchema.parse({taskId:a.taskId,runId:a.runId,turnId:a.turnId,
  bindingId:a.bindingId,memberId:a.memberId,memberRevisionId:a.memberRevisionId});
export const preparationJobSchema=requestMaterialsSchema.extend({
  workId:botWorkIdSchema,requirementDigest:botDigestSchema,source:sourceSchema,
  taskId:z.string().uuid(),turnId:z.string().uuid(),handoff:botContentRefSchema,
  templateDigest:botDigestSchema,qualification:botDigestSchema,
});
export const preparationNoteSchema=z.object({
  requestId:z.string().uuid(),targetRequestId:z.string().uuid(),kind:z.enum(['question','answer','handoff']),
  text:z.string().trim().min(1).max(8000),replyTo:z.string().uuid().optional(),
}).strict();
const sentNote=preparationNoteSchema.extend({
  workId:botWorkIdSchema,source:sourceSchema,sourceRequestId:z.string().uuid(),notificationTurnId:z.string().uuid(),
  managerTurnId:z.string().uuid().nullable(),material:z.object({versionId:z.string().uuid(),digest:botDigestSchema}).strict().nullable(),
});
const noteKind='preparation-note-sent';
export function isPreparationTurn(store:PreparationHost['store'],job:Job,turnId:string){
  if(job.turnId===turnId)return true;
  const turn=store.inputForTurn(turnId);
  if(!turn||turn.task_id!==job.taskId||turn.source_kind!=='notification'||!turn.client_input_id?.startsWith('preparation-note:'))return false;
  const id=turn.client_input_id.slice('preparation-note:'.length);
  const entry=store.sqlite.prepare(`SELECT payload_json FROM bot_work_events WHERE work_id=? AND work_run_id IS NULL
    AND kind=? AND authority='host' AND causation_id=?`).pluck().get(job.workId,noteKind,id);
  if(typeof entry!=='string')return false;
  const note=sentNote.parse(JSON.parse(entry));
  return note.requestId===id&&note.workId===job.workId&&note.targetRequestId===job.requestId&&note.notificationTurnId===turnId;
}
const submitted=z.object({
  requestId:z.string().uuid(),source:sourceSchema,workId:botWorkIdSchema,handoffDigest:botDigestSchema,
  content:botContentRefSchema,versionId:z.string().uuid(),notificationTurnId:z.string().uuid(),
}).strict();
type Job=z.infer<typeof preparationJobSchema>;
type Work=ReturnType<PreparationHost['works']['getWork']>;
const owner=(work:Work)=>({kind:'work' as const,id:work.id,projectId:work.projectId});
const assignedKind='preparation-materials-assigned',submittedKind='preparation-materials-submitted';

export class BotPreparationMaterials{
  constructor(private readonly h:PreparationHost,private readonly authority?:BotPreparationAuthority){}
  private current(source:BotPlanActor){
    const actor=this.h.actors.resolve(source);
    if(actor.phase!=='preparation'||actor.workRunId!==null||actor.nodeKey!==null)throw Error('仅未确认的准备任务可处理材料');
    const scope={projectId:actor.projectId,teamId:actor.teamId,workId:actor.workId};
    const {origin}=this.h.works.hostWork(scope);
    const work=this.h.works.getWork({...scope,origin});
    if(work.state!=='draft'||work.confirmation||work.run)throw Error('原准备阶段已结束');
    const team=this.h.teams.getTeam({projectId:scope.projectId,teamId:scope.teamId});
    return {actor,work,team};
  }
  private events<T>(work:Work,kind:string,schema:z.ZodType<T>){
    const rows=this.h.store.sqlite.prepare(`SELECT causation_id,payload_json FROM bot_work_events WHERE work_id=?
      AND work_run_id IS NULL AND kind=? AND authority='host' ORDER BY seq`).all(work.id,kind);
    const entries=new Map<string,T>();
    for(const raw of rows){
      const row=z.object({causation_id:z.string(),payload_json:z.string()}).parse(raw);
      const payload=JSON.parse(row.payload_json);
      if(entries.has(row.causation_id)||payload.requestId!==row.causation_id||payload.workId!==work.id)
        throw Error('原准备记录与工作归属不一致');
      entries.set(row.causation_id,schema.parse(payload));
    }
    return entries;
  }
  private notes(work:Work){return this.events(work,noteKind,sentNote);}
  note(source:BotPlanActor,raw:unknown){
    const input=preparationNoteSchema.parse(raw);
    const {store,tasks,actors}=this.h;
    const queued:string[]=[];
    const result=store.tx(()=>{
      const {work,actor,team}=this.current(source);
      const jobs=Array.from(this.jobs(work).values()).filter(j=>j.requirementRevisionId===work.requirement.id&&j.requirementDigest===work.requirement.digest);
      const from=jobs.find(j=>j.taskId===actor.taskId),to=jobs.find(j=>j.requestId===input.targetRequestId);
      if(!from||!to||from.memberId!==actor.memberId||from.memberRevisionId!==actor.memberRevisionId||
        to.memberId===actor.memberId||from.source.bindingId!==to.source.bindingId||
        from.source.memberId!==team.leadInstanceId||!isPreparationTurn(store,from,actor.turnId))
        throw Error('专业沟通仅限本版已交接的不同准备成员');
      const lead=actors.hostBindingForTask(from.source.taskId)?.binding;
      const target=actors.hostBindingForTask(to.taskId)?.binding;
      if(!lead||lead.id!==from.source.bindingId||lead.phase!=='preparation'||lead.work_id!==work.id||
        !target||target.work_id!==work.id||target.phase!=='preparation'||target.instance_id!==to.memberId||
        target.instance_revision_id!==to.memberRevisionId)throw Error('准备成员或负责人绑定已变化');
      const notes=this.notes(work),old=notes.get(input.requestId);
      const payload={...input,source:sourceOf(actor),workId:work.id,sourceRequestId:from.requestId};
      if(old){
        const {notificationTurnId,managerTurnId,material,...original}=old;
        if(botCanonicalDigest(original)!==botCanonicalDigest(payload))throw Error('原专业沟通请求已用于其他内容');
        return old;
      }
      const question=input.replyTo&&notes.get(input.replyTo);
      if(input.kind==='answer'){
        if(!question||question.kind!=='question'||question.sourceRequestId!==to.requestId||question.targetRequestId!==from.requestId||
          (from.turnId!==actor.turnId&&question.notificationTurnId!==actor.turnId)||
          Array.from(notes.values()).some(n=>n.replyTo===question.requestId))throw Error('答复须对应原始未回复的问题');
      }else if(input.replyTo||from.turnId!==actor.turnId)throw Error('通知不能发起新的专业任务');
      const doc=input.kind==='handoff'?this.result(work,from):null;
      if(input.kind==='handoff'&&!doc)throw Error('请先提交本人的准备稿');
      const notify=(taskId:string,key:string,text:string)=>{
        const x=store.acceptTurn({taskId,sourceKind:'notification',clientInputId:key+input.requestId,text});
        if(x.duplicate)throw Error('准备通知与原记录不匹配');
        queued.push(taskId);return x.turn.turn_id;
      };
      const note=sentNote.parse({...payload,material:doc?{versionId:doc.versionId,digest:doc.content.digest}:null,
        notificationTurnId:notify(to.taskId,'preparation-note:','有新的专业沟通，请核对本次准备资料。业务取舍由原负责人向用户确认。'),
        managerTurnId:input.kind==='answer'?notify(lead.task_id,'preparation-answer:','专业补问已答复，请结合原资料汇总仍需用户确认的事项。'):null});
      workEvent(store.sqlite,work.id,null,noteKind,'host',note.requestId,note,Date.now());
      return note;
    });
    for(const task of queued)tasks.kick(task);
    return result;
  }
  private jobs(work:Work){return this.events(work,assignedKind,preparationJobSchema);}
  private receipts(work:Work){return this.events(work,submittedKind,submitted);}
  private result(work:Work,job:Job){
    const item=this.receipts(work).get(job.requestId);
    if(!item)return null;
    if(item.source.taskId!==job.taskId||item.source.turnId!==job.turnId||item.source.memberId!==job.memberId||
      item.source.memberRevisionId!==job.memberRevisionId||item.handoffDigest!==job.handoff.digest)
      throw Error('准备材料来源与原成员不一致');
    return {...item,markdown:this.h.works.content.read(owner(work),'artifact',item.content).toString('utf8')};
  }
  // Retire only the exact unpublished inputs generated by this Work.
  // An issued, claimed or uncertain operation keeps its original owner.
  retire(work:Work,reason:'requirement-changed'|'draft-cancelled'|'requirement-confirmed'){
    const {store}=this.h,db=store.sqlite;
    if(!db.inTransaction)throw Error('准备状态须与原工作一起保存');
    const cancel=(taskId:string,turnId:string,key:string,kind:'system'|'notification')=>{
      const turn=store.inputForTurn(turnId);
      if(!turn||turn.task_id!==taskId||turn.client_input_id!==key||turn.source_kind!==kind)throw Error('准备回合与原任务不一致');
      if(turn.status!=='accepted'||turn.run_id||turn.native_turn_id||turn.started_at||turn.ended_at)return;
      const admission=db.prepare('SELECT id,state,work_id,work_run_id,attempt_id,run_id FROM bot_admissions WHERE task_id=? AND turn_id=?')
        .get(taskId,turnId) as {id:string;state:string;work_id:string;work_run_id:string|null;attempt_id:string|null;run_id:string|null}|undefined;
      if(admission){
        if(admission.work_id!==work.id||admission.work_run_id||admission.attempt_id)throw Error('原准备资格非本次工作');
        if(admission.run_id||admission.state!=='queued')return;
        if(db.prepare("UPDATE bot_admissions SET state='cancelled',reason=? WHERE id=? AND state='queued' AND run_id IS NULL")
          .run(reason,admission.id).changes!==1)throw Error('原准备资格已变化');
        workEvent(db,work.id,null,'member-admission-cancelled','host',admission.id,{turnId,reason},Date.now());
      }
      store.endTurn(turnId,'canceled','BOT_PREPARATION_CLOSED_BEFORE_ISSUE');
    };
    const receipts=this.receipts(work),notes=this.notes(work);
    for(const job of this.jobs(work).values()){
      if(job.requirementRevisionId!==work.requirement.id||job.requirementDigest!==work.requirement.digest)continue;
      for(const note of notes.values())if(note.targetRequestId===job.requestId){
        cancel(job.taskId,note.notificationTurnId,'preparation-note:'+note.requestId,'notification');
        if(note.managerTurnId)cancel(job.source.taskId,note.managerTurnId,'preparation-answer:'+note.requestId,'notification');
      }
      cancel(job.taskId,job.turnId,'preparation-materials:'+job.requestId,'system');
      const notice=receipts.get(job.requestId)?.notificationTurnId;
      if(notice)cancel(job.source.taskId,notice,'preparation-result:'+job.requestId,'notification');
      const failureKey='preparation-failure:'+job.requestId;
      const failure=store.turnByClientInput(job.source.taskId,failureKey);
      if(failure)cancel(job.source.taskId,failure.turn_id,failureKey,'notification');
    }
  }
  private outcome(job:Job){
    const turn=this.h.store.turn(job.turnId);
    if(!turn||turn.task_id!==job.taskId||turn.client_input_id!=='preparation-materials:'+job.requestId)
      throw Error('准备任务与原回合不符');
    if(turn.status==='failed'||turn.status==='interrupted'||turn.status==='completed')return 'failed' as const;
    if(turn.status==='unknown')return 'blocked' as const;
    return null;
  }
  reconcile(workId:string){
    const {store,works,actors}=this.h;
    const row=store.sqlite.prepare("SELECT project_id,team_id FROM bot_works WHERE id=? AND state='draft'").get(workId) as {project_id:string;team_id:string}|undefined;
    if(!row)return;
    const scope={projectId:row.project_id,teamId:botTeamIdSchema.parse(row.team_id),workId:botWorkIdSchema.parse(workId)};
    const work=works.getWork({...scope,origin:works.hostWork(scope).origin});
    const receipts=this.receipts(work);
    for(const job of this.jobs(work).values()){
      if(job.requirementRevisionId!==work.requirement.id||job.requirementDigest!==work.requirement.digest||
        receipts.has(job.requestId)||this.outcome(job)!=='failed')continue;
      const taskId=job.source.taskId,clientInputId='preparation-failure:'+job.requestId;
      const binding=actors.hostBindingForTask(taskId)?.binding;
      if(!binding||binding.id!==job.source.bindingId||binding.work_id!==work.id||binding.phase!=='preparation'||
        binding.instance_id!==job.source.memberId||store.turnByClientInput(taskId,clientInputId))continue;
      if(!store.sqlite.prepare(`SELECT 1 FROM bot_admissions a JOIN agent_turns t ON t.task_id=a.task_id AND t.turn_id=a.turn_id AND t.run_id=a.run_id
          WHERE a.task_id=? AND a.turn_id=? AND a.work_id=? AND a.work_run_id IS NULL AND a.state='released'
          AND a.released_at IS NOT NULL AND t.ended_at IS NOT NULL`).get(job.taskId,job.turnId,work.id))continue;
      store.acceptTurn({taskId,clientInputId,sourceKind:'notification',text:'准备任务 '+job.requestId+' 已结束，未提交建议稿。请核实原因并向用户说明，勿自动重发。'});
      this.h.tasks.kick(taskId);
    }
  }
  list(scope:BotWorkOriginScope){
    const work=this.h.works.getWork(scope);
    const notes=Array.from(this.notes(work).values());
    return Array.from(this.jobs(work).values(),job=>({...job,
      sent:notes.filter(n=>n.sourceRequestId===job.requestId),
      current:work.requirement.id===job.requirementRevisionId&&work.requirement.digest===job.requirementDigest,
      handoffMarkdown:this.h.works.content.read(owner(work),'handoff',job.handoff).toString('utf8'),
      outcome:this.outcome(job),result:this.result(work,job)}));
  }
  prepareConfirmation(source:BotPlanActor,raw:unknown){
    const draft=prepareConfirmationSchema.parse(raw);
    const inspect=()=>{
      const {work,actor,team}=this.current(source);
      if(team.leadInstanceId!==actor.memberId)throw Error('仅负责人可以汇总待确认稿');
      if(work.requirement.id!==draft.requirementRevisionId)throw Error('需求稿已过版');
      const scope={projectId:work.projectId,teamId:work.teamId,workId:work.id,origin:work.origin};
      const jobs=this.list(scope).filter(j=>j.current);
      if(jobs.some(j=>j.source.taskId!==actor.taskId||j.source.bindingId!==actor.bindingId))
        throw Error('准备材料与当前负责人不匹配');
      if(jobs.some(j=>!j.result&&j.outcome!=='failed'))throw Error('还有准备材料待处理，请先核实原任务');
      const notes=jobs.flatMap(j=>j.sent);
      if(notes.some(q=>q.kind==='question'&&!notes.some(a=>a.replyTo===q.requestId)))
        throw Error('尚有待答复的专业补问');
      // Revising a draft retires its unsent notifications. Wait for the
      // specialists' original deliveries before replacing this revision.
      // The manager's own answer alert may be this very summary turn.
      const {store}=this.h;
      const released=store.sqlite.prepare(`SELECT 1 FROM bot_admissions
        WHERE work_id=? AND work_run_id IS NULL AND attempt_id IS NULL AND member_id=?
        AND task_id=? AND turn_id=? AND run_id=? AND state='released' AND released_at IS NOT NULL`);
      for(const note of notes){
        const target=jobs.find(job=>job.requestId===note.targetRequestId);
        const turn=store.inputForTurn(note.notificationTurnId);
        if(!target||!turn||turn.client_input_id!=='preparation-note:'+note.requestId||
          !isPreparationTurn(store,target,note.notificationTurnId)||
          turn.status!=='completed'||!turn.run_id||!turn.native_turn_id||!turn.started_at||!turn.ended_at||
          !released.get(work.id,target.memberId,target.taskId,turn.turn_id,turn.run_id))
          throw Error('当前专业沟通尚未实际送达并收尾，请核对原通知回执');
      }
      const materials=jobs.flatMap(j=>j.result?[{versionId:j.result.versionId,digest:j.result.content.digest}]:[]);
      if(materials.length!==draft.materials.length||materials.some(m=>!draft.materials.some(d=>d.versionId===m.versionId&&d.digest===m.digest)))
        throw Error('需引用当前版本的全部准备稿及原摘要');
      return {work,scope,provenance:{source:sourceOf(actor),materials}};
    };
    const {work,scope,provenance}=inspect();
    const {title,workTypeId,attachments}=work.requirement;
    const revised=this.h.works.revisePreparation({...scope,expectedRevisionId:draft.requirementRevisionId,
      requirement:{title,workTypeId,attachments:attachments.map(attachment=>({kind:'retained',attachment})),
        markdown:draft.markdown,acceptanceCriteria:draft.acceptanceCriteria}},()=>{
          const fresh=inspect().provenance;
          if(botCanonicalDigest(fresh)!==botCanonicalDigest(provenance))throw Error('负责人或准备材料已变化');
          return fresh;
        });
    return {workId:work.id,revisionId:revised.requirement.id,digest:revised.requirement.digest,confirmed:false};
  }
  request(source:BotPlanActor,raw:unknown){
    const input=requestMaterialsSchema.parse(raw);
    const inspect=()=>{
      const {work,actor,team}=this.current(source);
      if(team.leadInstanceId!==actor.memberId||actor.memberId===input.memberId)
        throw Error('仅原负责人可以委派另一位准备成员');
      if(work.requirement.id!==input.requirementRevisionId||!work.directoryId)throw Error('原需求版本或登记范围已变化');
      const member=team.members.find(m=>m.id===input.memberId);
      if(!member||member.state!=='active'||member.revision.id!==input.memberRevisionId||
         !member.revision.config.roleKeys.includes(input.roleKey))throw Error('准备角色或成员版本不符');
      const model=member.revision.config.model;
      if(model.kind!=='profile')throw Error('准备成员没有绑定模型');
      const cwd=z.string().parse(this.h.store.sqlite.prepare('SELECT path FROM project_dirs WHERE id=? AND project_id=?')
        .pluck().get(work.directoryId,work.projectId));
      const proof=this.authority?.inspectSpecialist?.(work,member,cwd);
      if(!proof?.ready)throw Error(proof&&!proof.ready?proof.reason:'准备成员资格不可核');
      if(!proof.privateDocuments||proof.privateDocuments.source||proof.tier!=='ask')throw Error('准备只允许独立资料目录');
      const frozen={...input,workId:work.id,requirementDigest:work.requirement.digest,source:sourceOf(actor),
        templateDigest:markdownTemplate(input.template).schemaDigest,qualification:botCanonicalDigest(proof.proof)};
      return {work,model,frozen,proof,methods:proof.privateDocuments.methods};
    };
    const {work,frozen}=inspect();
    const old=this.jobs(work).get(input.requestId);
    if(old){
      const {taskId,turnId,handoff,...prior}=old;
      if(botCanonicalDigest(frozen)!==botCanonicalDigest(prior))throw Error('准备交接原键已用于其他内容');
      this.h.works.content.read(owner(work),'handoff',handoff);
      return old;
    }
    const taskId=randomUUID();
    const bytes=Buffer.from(['---',JSON.stringify({schema:'willyou-work-markdown/v1',metadata:{...frozen,taskId}},null,2),
      '---','# 确认前的准备任务','## 目标与验收',input.instruction,'## 指定资料',work.requirement.title,
      work.requirement.id+' / '+work.requirement.digest,'## 范围与约束','仅依据指定版本的资料准备建议稿，待负责人汇总。不得修改项目或开始正式研发。',
      '## 产物',input.template+' v1',''].join('\n'));
    const content=this.h.works.content,op=content.prepare(owner(work),[{kind:'handoff',bytes}]);
    let created:Job;
    try{
      created=this.h.store.tx(()=>{
        const fresh=inspect();
        if(botCanonicalDigest(fresh.frozen)!==botCanonicalDigest(frozen)||this.jobs(work).has(input.requestId))
          throw Error('准备交接在登记前已变化');
        const dir=this.h.privateLeads?.prepare({workId:work.id,taskId,memberId:input.memberId,
          revisionId:input.memberRevisionId},fresh.methods,undefined,true);
        if(!dir)throw Error('缺少准备资料目录');
        const {model,proof}=fresh;
        this.h.store.createTask({taskId,projectId:work.projectId,dirId:null,cwd:dir.path,title:work.requirement.title,
          selection:{driverId:proof.driverId,profileId:model.profileId,model:model.model,effort:model.effort??undefined,
            tier:proof.tier,carryExtensions:false}});
        this.h.actors.register({projectId:work.projectId,teamId:work.teamId,workId:work.id,
          instanceId:input.memberId,instanceRevisionId:input.memberRevisionId,taskId,context:{phase:'preparation'}});
        const turn=this.h.store.acceptTurn({taskId,sourceKind:'system',clientInputId:'preparation-materials:'+input.requestId,
          text:'读取本次准备交接和指定资料，按模板向负责人提交准备稿。'});
        content.register(op);
        const job=preparationJobSchema.parse({...frozen,taskId,turnId:turn.turn.turn_id,handoff:op.objects[0].ref});
        workEvent(this.h.store.sqlite,work.id,null,assignedKind,'host',job.requestId,job,Date.now());
        return job;
      });
    }catch(e){content.abort(op.operationId);throw e;}
    this.h.tasks.kick(created.taskId);
    return created;
  }
  submit(source:BotPlanActor,raw:unknown){
    const input=submitMaterialsSchema.parse(raw);
    const inspect=()=>{
      const {work,actor,team}=this.current(source);
      const job=this.jobs(work).get(input.requestId);
      if(!job||job.source.memberId!==team.leadInstanceId||actor.memberId!==job.memberId||
         actor.memberRevisionId!==job.memberRevisionId||actor.taskId!==job.taskId||actor.turnId!==job.turnId||
         work.requirement.id!==job.requirementRevisionId||work.requirement.digest!==job.requirementDigest)
        throw Error('材料只能由原准备任务在对应需求版本提交');
      const lead=this.h.actors.hostBindingForTask(job.source.taskId);
      if(!lead||lead.binding.phase!=='preparation'||lead.binding.id!==job.source.bindingId||
        lead.binding.work_id!==work.id||lead.binding.instance_id!==job.source.memberId)throw Error('原负责人准备任务已变化');
      this.h.works.content.read(owner(work),'handoff',job.handoff);
      const metadata={workId:work.id,requestId:job.requestId,source:sourceOf(actor),handoffDigest:job.handoff.digest};
      const body=renderArtifact(job.template,metadata,input.sections);
      if(body.template.schemaDigest!==job.templateDigest)throw Error('准备模板已变化');
      return {work,job,metadata,body};
    };
    const {work,job,body,metadata}=inspect();
    const old=this.receipts(work).get(job.requestId),content=this.h.works.content;
    if(old){
      if(!content.read(owner(work),'artifact',old.content).equals(body.bytes))throw Error('该交接已有不同的准备稿');
      return old;
    }
    const op=content.prepare(owner(work),[{kind:'artifact',bytes:body.bytes}]);
    let result:z.infer<typeof submitted>;
    try{
      result=this.h.store.tx(()=>{
        const fresh=inspect();
        if(!fresh.body.bytes.equals(body.bytes)||this.receipts(work).has(job.requestId))throw Error('准备稿登记期间原件已变化');
        content.register(op);
        const notice=this.h.store.acceptTurn({taskId:job.source.taskId,sourceKind:'notification',
          clientInputId:'preparation-result:'+job.requestId,text:'准备成员已提交建议稿。读取原件，汇总需要用户确认的范围和问题。'});
        const receipt=submitted.parse({...metadata,content:op.objects[0].ref,versionId:randomUUID(),notificationTurnId:notice.turn.turn_id});
        workEvent(this.h.store.sqlite,work.id,null,submittedKind,'host',job.requestId,receipt,Date.now());
        return receipt;
      });
    }catch(e){content.abort(op.operationId);throw e;}
    this.h.tasks.kick(job.source.taskId);
    return result;
  }
}
