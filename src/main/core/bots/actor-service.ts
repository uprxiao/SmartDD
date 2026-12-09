import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import { botInstanceIdSchema,botInstanceRevisionIdSchema,botReferenceIdSchema,botTeamIdSchema,botDigestSchema,botConfigStoredSchema,botReviewBindingSchema } from '@shared/bot-config';
import { botWorkIdSchema,botWorkRunIdSchema,botWorkScopeSchema } from '@shared/bot-work';
import { botPlanActorSchema,botPlanNodeRefSchema,botPlanNodeKey,type BotPlanActor } from '@shared/bot-plan';
import { BotWorkService } from './work-service';
import { BotTeamService } from './team-service';
import { botExecutionCandidateSchema } from './launch-service';
import { botCanonicalDigest } from './content-store';
import { workEvent } from './work-ledger';

const actorId=z.string().uuid().brand<'BotActorBindingId'>();
const phaseSchema=z.discriminatedUnion('phase',[
  z.object({phase:z.literal('preparation')}).strict(),
  z.object({phase:z.literal('accepted'),workRunId:botWorkRunIdSchema,node:botPlanNodeRefSchema.nullable()}).strict(),
]);
const registerActorSchema=botWorkScopeSchema.extend({instanceId:botInstanceIdSchema,instanceRevisionId:botInstanceRevisionIdSchema,taskId:botReferenceIdSchema,context:phaseSchema}).strict();
const rowSchema=z.object({id:actorId,work_id:botWorkIdSchema,instance_id:botInstanceIdSchema,instance_revision_id:botInstanceRevisionIdSchema,
  task_id:botReferenceIdSchema,phase:z.enum(['preparation','accepted']),work_run_id:botWorkRunIdSchema.nullable(),node_key:z.string().nullable(),
  state:z.enum(['active','revoked']),created_at:z.number().int(),revoked_at:z.number().int().nullable()});
const nativeRow=z.object({
  task_id:botReferenceIdSchema,project_id:botReferenceIdSchema,run_id:botReferenceIdSchema,turn_id:botReferenceIdSchema,
  binding_id:botReferenceIdSchema,generation:z.number().int().positive(),profile_id:botReferenceIdSchema,driver_id:botReferenceIdSchema,native_id:z.string().min(1),native_turn_id:z.string().min(1),
});
type BindingRow=z.infer<typeof rowSchema>;
export type ActualBotActor={
  bindingId:z.infer<typeof actorId>;workId:z.infer<typeof botWorkIdSchema>;projectId:string;teamId:z.infer<typeof botTeamIdSchema>;
  memberId:z.infer<typeof botInstanceIdSchema>;memberRevisionId:z.infer<typeof botInstanceRevisionIdSchema>;
  phase:'preparation'|'accepted';workRunId:z.infer<typeof botWorkRunIdSchema>|null;nodeKey:string|null;
  taskId:string;runId:string;turnId:string;nativeBindingId:string;generation:number;nativeSessionId:string;nativeTurnId:string;profileId:string;driverId:string;
};
export type CurrentActorProof=(actor:ActualBotActor)=>boolean;

/** Internal host associations only; no model or renderer route can register
 * somebody else's task or turn. Native live identity is checked against both
 * M14's persisted rows and the current in-process Run. Later role-continuity/
 * ACL admission adds its required proof at this same boundary. */
export class BotActorService {
  constructor(private readonly works:BotWorkService,private readonly teams:BotTeamService,private readonly isCurrent:CurrentActorProof=()=>false,
    private readonly now:()=>number=Date.now){}
  private get db():Database.Database{return this.works.sqlite;}
  private binding(taskId:string){
    const raw=this.db.prepare('SELECT * FROM bot_work_actor_bindings WHERE task_id=?').get(taskId);
    return raw?rowSchema.parse(raw):null;
  }
  private scope(row:BindingRow){
    return z.object({id:botWorkIdSchema,project_id:botReferenceIdSchema,team_id:botTeamIdSchema,state:z.enum(['draft','confirmed','cancelled','accepted'])}).parse(
      this.db.prepare('SELECT id,project_id,team_id,state FROM bot_works WHERE id=?').get(row.work_id));
  }
  snapshot(workRunId:string,workId:string){
    const row=z.object({snapshot_json:z.string(),digest:botDigestSchema}).parse(this.db.prepare('SELECT s.snapshot_json,s.digest FROM bot_team_execution_snapshots s JOIN bot_work_runs w ON w.id=s.work_run_id AND w.snapshot_id=s.id WHERE w.id=? AND w.work_id=?').get(workRunId,workId));
    const snapshot=botExecutionCandidateSchema.parse(JSON.parse(row.snapshot_json));
    if(botCanonicalDigest(snapshot)!==row.digest)throw new Error('冻结团队快照摘要不符');
    return snapshot;
  }
  private revisionConfig(instanceId:string,revisionId:string){
    const raw=z.object({config_json:z.string(),review_json:z.string()}).parse(this.db.prepare('SELECT config_json,review_json FROM bot_instance_revisions WHERE instance_id=? AND id=?').get(instanceId,revisionId));
    return {config:botConfigStoredSchema.parse(JSON.parse(raw.config_json)),review:botReviewBindingSchema.parse(JSON.parse(raw.review_json))};
  }
  private executionVersionDigest(instanceId:string,revisionId:string){
    const {config,review}=this.revisionConfig(instanceId,revisionId),{name,description,avatar,soul,scope,sop,...rest}=config;
    return botCanonicalDigest({config:{...rest,soul:soul.digest,scope:scope.digest,sop:sop.digest},review});
  }
  private sameExecutionRevision(instanceId:string,first:string,second:string){
    return first===second||this.executionVersionDigest(instanceId,first)===this.executionVersionDigest(instanceId,second);
  }
  private validateBinding(row:BindingRow,projectId:string,teamId:string,workState:string){
    if(row.state!=='active')throw new Error('成员执行绑定已撤回');
    if(!this.db.prepare('SELECT 1 FROM projects WHERE id=? AND archived_at IS NULL').get(projectId))throw new Error('项目实际授权已关闭');
    if(row.phase==='preparation'){
      if(workState!=='draft'&&workState!=='confirmed')throw new Error('准备阶段已终结');
      const team=this.teams.getTeam({projectId,teamId}),member=team.members.find(m=>m.id===row.instance_id);
      if(team.state!=='active'||member?.state!=='active'||!this.sameExecutionRevision(row.instance_id,member.revision.id,row.instance_revision_id))throw new Error('准备成员当前配置或身份已变化');
    }else{
      if(workState!=='accepted'||!row.work_run_id)throw new Error('正式运行绑定不符');
      const frozen=this.snapshot(row.work_run_id,row.work_id),member=frozen.team.allMemberBindings.find(m=>m.id===row.instance_id);
      const run=z.object({state:z.string(),ended_at:z.number().nullable(),current_plan_revision_id:z.string()}).parse(this.db.prepare('SELECT state,ended_at,current_plan_revision_id FROM bot_work_runs WHERE id=?').get(row.work_run_id));
      if(run.ended_at!==null||['delivered','cancelled','failed'].includes(run.state))throw new Error('当前正式工作已终结');
      if(frozen.project.id!==projectId||frozen.team.id!==teamId||member?.state!=='active'||!this.sameExecutionRevision(row.instance_id,member.revisionId,row.instance_revision_id))throw new Error('成员不属于原冻结执行版本');
      if(row.node_key!==null){
        if(!this.db.prepare('SELECT 1 FROM bot_plan_nodes WHERE work_run_id=? AND plan_revision_id=? AND node_key=? AND instance_id=?').get(row.work_run_id,run.current_plan_revision_id,row.node_key,row.instance_id))
          throw new Error('成员任务不属于当前已封存计划');
      }else if(frozen.team.leadInstanceId!==row.instance_id)throw new Error('只有冻结负责人可以持有本 Work 的协调绑定');
    }
  }
  register(input:unknown){
    const d=registerActorSchema.parse(input);
    return this.db.transaction(()=>{
      const task=z.object({project_id:botReferenceIdSchema,archived_at:z.string().nullable(),selection_json:z.string()}).parse(this.db.prepare('SELECT t.project_id,a.archived_at,a.selection_json FROM tasks t JOIN agent_tasks a ON a.task_id=t.id WHERE t.id=? AND t.archived_at IS NULL').get(d.taskId));
      if(task.project_id!==d.projectId||task.archived_at!==null)throw new Error('原生任务未归属本项目或已归档');
      const work=this.works.hostWork(d).row;
      const owner=this.binding(d.taskId);
      const inputRow={id:owner?.id??actorId.parse(randomUUID()),work_id:d.workId,instance_id:d.instanceId,instance_revision_id:d.instanceRevisionId,
        task_id:d.taskId,phase:d.context.phase,work_run_id:d.context.phase==='accepted'?d.context.workRunId:null,
        node_key:d.context.phase==='accepted'&&d.context.node?botPlanNodeKey(d.context.node):null,state:'active',created_at:owner?.created_at??this.now(),revoked_at:null};
      const row=rowSchema.parse(inputRow);
      if(owner&&botCanonicalDigest(owner)!==botCanonicalDigest(row))throw new Error('原任务已有其他成员/工作绑定');
      this.validateBinding(row,d.projectId,d.teamId,work.state);
      const target=this.revisionConfig(row.instance_id,row.instance_revision_id).config.model,selection=z.object({profileId:botReferenceIdSchema}).parse(JSON.parse(task.selection_json));
      if(target.kind!=='profile'||selection.profileId!==target.profileId)throw new Error('实际原生任务没有选定成员的 Profile');
      if(owner)return owner;
      this.db.prepare('INSERT INTO bot_work_actor_bindings(id,work_id,instance_id,instance_revision_id,task_id,phase,work_run_id,node_key,state,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
        .run(row.id,row.work_id,row.instance_id,row.instance_revision_id,row.task_id,row.phase,row.work_run_id,row.node_key,row.state,row.created_at);
      workEvent(this.db,row.work_id,row.work_run_id,'actor-bound','host',row.id,{taskId:row.task_id,instanceId:row.instance_id,instanceRevisionId:row.instance_revision_id,nodeKey:row.node_key},row.created_at);
      return row;
    }).immediate();
  }
  // Register is separate from resolving a live native operation. A row alone
  // confers no action authority without the current native run+turn proof.
  resolve(rawSource:BotPlanActor):ActualBotActor{
    const source=botPlanActorSchema.parse(rawSource),row=this.binding(source.taskId);
    if(!row)throw new Error('当前原生任务不是受管 Work 成员');
    const work=this.scope(row);this.validateBinding(row,work.project_id,work.team_id,work.state);
    const raw=this.db.prepare(`SELECT t.id AS task_id,t.project_id,r.run_id,a.turn_id,r.binding_id,r.generation,b.profile_id,b.driver_id,b.native_id,a.native_turn_id
      FROM tasks t JOIN agent_tasks m ON m.task_id=t.id
      JOIN capability_runs r ON r.task_id=t.id JOIN agent_bindings b ON b.binding_id=r.binding_id AND b.task_id=t.id
      JOIN agent_turns a ON a.task_id=t.id AND a.run_id=r.run_id
      WHERE t.id=? AND r.run_id=? AND a.turn_id=? AND m.archived_at IS NULL AND t.archived_at IS NULL
      AND r.state='active' AND r.ended_at IS NULL AND r.project_id=t.project_id AND r.revocation_state='open' AND r.driver_id=b.driver_id AND b.native_confirmed_at IS NOT NULL
      AND a.status='started' AND a.ended_at IS NULL`).get(source.taskId,source.runId,source.turnId);
    if(!raw)throw new Error('原生 Task/Run/turn 当前身份不可核');
    const native=nativeRow.parse(raw);
    if(native.project_id!==work.project_id)throw new Error('原生会话跨项目');
    const model=this.revisionConfig(row.instance_id,row.instance_revision_id).config.model;
    if(model.kind!=='profile'||native.profile_id!==model.profileId)throw new Error('实际会话未绑定冻结成员 Profile');
    const actor:ActualBotActor={bindingId:row.id,workId:row.work_id,projectId:work.project_id,teamId:work.team_id,memberId:row.instance_id,
      memberRevisionId:row.instance_revision_id,phase:row.phase,workRunId:row.work_run_id,nodeKey:row.node_key,taskId:native.task_id,runId:native.run_id,
      turnId:native.turn_id,nativeBindingId:native.binding_id,generation:native.generation,nativeSessionId:native.native_id,nativeTurnId:native.native_turn_id,profileId:native.profile_id,driverId:native.driver_id};
    if(!this.isCurrent(actor))throw new Error('实际宿主原生会话或角色许可不可核');
    return actor;
  }
  hostBindingForTask(taskId:string){
    const binding=this.binding(taskId);if(!binding)return null;
    const scope=this.scope(binding);
    this.validateBinding(binding,scope.project_id,scope.team_id,scope.state);
    const model=this.revisionConfig(binding.instance_id,binding.instance_revision_id).config.model;
    if(model.kind!=='profile')throw new Error('实际成员尚未绑定 Profile');
    return {binding,scope,model};
  }
  isManagedTask(taskId:string){
    return this.db.prepare('SELECT 1 FROM bot_work_actor_bindings WHERE task_id=?').get(taskId)!==undefined;
  }
  checkPreparationSource(bindingId:string,workId:string){
    const row=rowSchema.parse(this.db.prepare('SELECT * FROM bot_work_actor_bindings WHERE id=? AND work_id=?').get(bindingId,workId)),work=this.scope(row);
    if(row.phase!=='preparation')throw new Error('启动计划来源不是原准备成员');
    this.validateBinding(row,work.project_id,work.team_id,work.state);
    const current=this.teams.getTeam({projectId:work.project_id,teamId:work.team_id});
    if(current.leadInstanceId!==row.instance_id)throw new Error('候选来源已不是当前负责人');
    return row;
  }
  /** Promote the same real preparation task only at the original acceptance
   * transaction, preserving its actual native identity and historical source. */
  promotePreparationLead(bindingId:string,workId:string,workRunId:string){
    if(!this.db.inTransaction)throw new Error('负责人交接须与启动受理同事务');
    const row=this.checkPreparationSource(bindingId,workId),frozen=this.snapshot(workRunId,workId);
    const member=frozen.team.allMemberBindings.find(m=>m.id===row.instance_id);
    if(frozen.team.leadInstanceId!==row.instance_id||member?.state!=='active'||!this.sameExecutionRevision(row.instance_id,member.revisionId,row.instance_revision_id))
      throw new Error('原负责人角色与冻结执行版本不符');
    if(this.db.prepare("UPDATE bot_work_actor_bindings SET phase='accepted',work_run_id=? WHERE id=? AND phase='preparation' AND state='active'").run(workRunId,row.id).changes!==1)
      throw new Error('负责人正式绑定竞争');
    workEvent(this.db,row.work_id,botWorkRunIdSchema.parse(workRunId),'preparation-lead-transferred','host',row.id,{taskId:row.task_id,instanceId:row.instance_id,instanceRevisionId:row.instance_revision_id},this.now());
  }
  revoke(taskId:string){
    return this.db.transaction(()=>{
      const row=this.binding(taskId);if(!row||row.state==='revoked')return;
      const time=this.now();this.db.prepare("UPDATE bot_work_actor_bindings SET state='revoked',revoked_at=? WHERE id=? AND state='active'").run(time,row.id);
      workEvent(this.db,row.work_id,row.work_run_id,'actor-revoked','host',row.id,{taskId:row.task_id},time);
    }).immediate();
  }
}
