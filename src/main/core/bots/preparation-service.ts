import {realpathSync,statSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import type {BotWorkOriginScope} from '@shared/bot-work';
import {botWorkOriginScopeSchema} from '@shared/bot-work';
import type {DriverId} from '../agent/capabilities';
import type {Tier} from '../agent/permissions';
import type {AgentStore} from '../agent/agent-store';
import type {AgentTaskService} from '../agent/agent-task-service';
import type {ManagedTaskWorkDirectory} from '../agent/managed-work-boundary';
import type {BotWorkService} from './work-service';
import type {BotTeamService} from './team-service';
import type {BotActorService} from './actor-service';
import type {BotPrivateLeadWorkspace,LeadMethodVersion} from './private-lead-workspace';
import {botCanonicalDigest} from './content-store';
import {z} from 'zod';
import {BotPreparationMaterials} from './preparation-materials';
import type {BotPlanActor} from '@shared/bot-plan';

type Lead=ReturnType<BotTeamService['getTeam']>['members'][number];
type Check={key:string;state:'verified'|'blocked'|'needs-confirmation';detail:string};
export interface BotPreparationAuthority{
  inspectSpecialist?:BotPreparationAuthority['inspect'];
  // Exact actual native profile/permission, method package, context and
  // resource proof. A stored recommendation is not a grant.
  inspect(work:ReturnType<BotWorkService['getWork']>,lead:Lead,cwd:string):{ready:true;driverId:DriverId;tier:Tier;proof:{id:string;digest:string};privateDocuments?:{methods:readonly LeadMethodVersion[];source?:ManagedTaskWorkDirectory['source']}}|{ready:false;reason:string};
}
export interface PreparationHost{store:AgentStore;tasks:AgentTaskService;works:BotWorkService;teams:BotTeamService;actors:BotActorService;privateLeads?:BotPrivateLeadWorkspace;
    ordinaryTaskBusy?:(taskId:string)=>boolean;
    refreshLead?:(model:import('@shared/bot-native-profile').BotNativeProfileTarget)=>Promise<void>|undefined;
}
export class BotPreparationService{
  private readonly specialist:BotPreparationMaterials;
  constructor(private readonly host:PreparationHost,private readonly authority?:BotPreparationAuthority){
    this.specialist=new BotPreparationMaterials(host,authority);
    host.works.attachPreparation({transaction:fn=>host.store.tx(fn),retire:(work,reason)=>this.specialist.retire(work,reason)});
  }
  prepareConfirmation(source:BotPlanActor,input:unknown){return this.specialist.prepareConfirmation(source,input);}
  requestMaterials(source:BotPlanActor,input:unknown){return this.specialist.request(source,input);}
  preparationNote(source:BotPlanActor,input:unknown){return this.specialist.note(source,input);}
  submitMaterials(source:BotPlanActor,input:unknown){return this.specialist.submit(source,input);}
  reconcile(workId:string){this.specialist.reconcile(workId);}
  materials(scope:BotWorkOriginScope){return this.specialist.list(scope);}
  materialViews(input:unknown){
    const scope=botWorkOriginScopeSchema.parse(input);
    const jobs=this.materials(scope);
    // Show historical material on a manager revision only when that exact
    // content and the originating revision are explicitly referenced.
    const links=this.host.store.sqlite.prepare(`
      SELECT r.id, json_extract(e.payload_json,'$.previousRevisionId') AS previous,
             json_extract(e.payload_json,'$.preparation.source.taskId') AS manager,
             json_extract(m.value,'$.versionId') AS version, json_extract(m.value,'$.digest') AS digest
      FROM bot_work_events e JOIN bot_requirement_revisions r ON r.work_id=e.work_id AND r.id=e.causation_id
        AND r.digest=json_extract(e.payload_json,'$.digest')
      JOIN json_each(e.payload_json,'$.preparation.materials') m
      WHERE e.work_id=? AND e.kind='requirement-revised' AND e.work_run_id IS NULL AND e.authority='host'
      ORDER BY e.seq`).all(scope.workId) as {id:string;previous:string;manager:string;version:string;digest:string}[];
    return jobs.map(job=>{
      const member=this.host.teams.hostMemberRevision({projectId:scope.projectId,teamId:scope.teamId,
        instanceId:job.memberId,revisionId:job.memberRevisionId});
      return {requestId:job.requestId,requirementRevisionId:job.requirementRevisionId,memberName:member.config.name,
        sent:job.sent.map(note=>{
          const recipient=jobs.find(j=>j.requestId===note.targetRequestId);
          if(!recipient||recipient.requirementRevisionId!==job.requirementRevisionId)throw Error('缺少原专业沟通对象');
          const original=this.host.teams.hostMemberRevision({projectId:scope.projectId,teamId:scope.teamId,
            instanceId:recipient.memberId,revisionId:recipient.memberRevisionId});
          return {requestId:note.requestId,kind:note.kind,recipient:original.config.name,text:note.text,material:note.material};
        }),
        summaryRevisions:job.result?links.filter(v=>v.previous===job.requirementRevisionId&&v.manager===job.source.taskId&&
          v.version===job.result?.versionId&&v.digest===job.result.content.digest).map(v=>v.id):[],
        state:job.result?'submitted' as const:job.outcome,template:job.template,instruction:job.instruction,taskId:job.taskId,
        result:job.result?{digest:job.result.content.digest,versionId:job.result.versionId,markdown:job.result.markdown}:null};
    });
  }
  private evaluate(scope:BotWorkOriginScope){
    const work=this.host.works.getWork(scope),team=this.host.teams.getTeam({projectId:scope.projectId,teamId:scope.teamId}),lead=team.members.find(m=>m.id===team.leadInstanceId),checks:Check[]=[];
    const put=(key:string,ready:boolean,success:string,blocked:string)=>checks.push({key,state:ready?'verified':'blocked',detail:ready?success:blocked});
    put('work',work.state==='draft'||work.state==='confirmed','原 Work 仍为准备态','原 Work 已受理或取消，不能新建准备任务');
    put('lead',team.state==='active'&&lead?.state==='active','当前真实负责人已选定','当前负责人未启用或团队已归档');
    const bound=lead?.revision.config.model.kind==='profile';
    put('profile',!!bound,'有明确本机 Profile 目标；实际值另核','负责人尚未绑定本机 Profile/模型');
    const unresolved=lead?.referenceIssues.filter(i=>['skill-unbound','skill-unavailable','skill-version-unverified'].includes(i.kind))??[];
    // Optional methods may be unused, but a required one must have real
    // package proof supplied by the native preparation authority.
    checks.push({key:'methods',state:unresolved.length?'blocked':'verified',detail:unresolved.length?`${unresolved.length} 个当前配置方法的完整包/实际加载待核`:'未发现缺失配置引用，仍须真实方法准入'});
    let cwd:string|null=null;
    if(work.directoryId){
      try{const row=z.object({path:z.string()}).parse(this.host.store.sqlite.prepare('SELECT path FROM project_dirs WHERE project_id=? AND id=?').get(scope.projectId,work.directoryId));
        const actual=realpathSync(row.path);if(statSync(actual).isDirectory())cwd=actual;}catch{/* report actual unavailable */}
    }
    put('directory',!!cwd,'原登记目录实际可见','请选择可用的当前项目工作目录');
    const proof=lead&&cwd?this.authority?.inspect(work,lead,cwd):undefined;
    if(proof?.ready){const methods=checks.find(c=>c.key==='methods');if(methods){methods.state='verified';methods.detail='实际必要方法已由本次权限证据核验；未使用推荐不会扩大范围';}}
    put('role-and-access',!!proof?.ready,'实际宿主已核原生静态通道、方法、权限及配置',proof&&!proof.ready?proof.reason:'实际原生自动压缩保续/ACL/角色及方法证明尚未安装，不能发行原生请求');
    return {work,team,lead,checks,cwd,proof};
  }
  status(input:unknown){
    const scope=botWorkOriginScopeSchema.parse(input),state=this.evaluate(scope);
    const existing=this.host.store.sqlite.prepare("SELECT task_id FROM bot_work_actor_bindings WHERE work_id=? AND phase='preparation' AND state='active'").get(scope.workId) as {task_id:string}|undefined;
    const turn=existing&&z.object({turn_id:z.string(),status:z.string(),error_code:z.string().nullable()}).optional().parse(this.host.store.sqlite.prepare(
      `SELECT turn_id,status,error_code FROM agent_turns WHERE task_id=? AND rowid >=
        (SELECT rowid FROM agent_turns WHERE task_id=? AND client_input_id=?) ORDER BY rowid DESC LIMIT 1`)
      .get(existing.task_id,existing.task_id,preparationInputKey(state.work.id,state.work.requirement.id)));
    return {state:state.checks.every(c=>c.state==='verified')?'ready' as const:'blocked' as const,checks:state.checks,taskId:existing?.task_id??null,
      // Provider errors can contain authentication diagnostics. Only expose
      // a bounded classification here; retain the original in M14's ledger.
      originalTurn:turn?{id:turn.turn_id,status:turn.status,errorCode:turn.error_code?
        (/^(?:API Error:\s*)?stream interrupted$/i.test(turn.error_code.trim())?'stream-interrupted':'original-executor-error'):null}:null};
  }
  private intent({work,lead,team,cwd,proof}:ReturnType<BotPreparationService['evaluate']>){
    return botCanonicalDigest({revision:work.requirement.id,lead:lead?.revision.id,configuration:team.executionDigest,cwd,
      proof:proof?.ready?proof.proof:null,privateDocuments:proof?.ready?proof.privateDocuments??null:null});
  }
  async startByUser(input:unknown){
    const scope=botWorkOriginScopeSchema.parse(input);
    let evaluated=this.evaluate(scope);
    const model=evaluated.lead?.revision.config.model;
    if(model?.kind==='profile'&&evaluated.checks.every(c=>c.state==='verified'||c.key==='role-and-access'||c.key==='methods')){
      // Cold sessions have durable probe evidence but no live subscription binding.
      // A refresh may restore proof, never change the user's planning target.
      const pending=this.host.refreshLead?.(model);
      if(pending){
        const original=this.intent({...evaluated,proof:undefined}),state=evaluated.work.state;
        await pending;
        evaluated=this.evaluate(scope);
        if(state!==evaluated.work.state||original!==this.intent({...evaluated,proof:undefined}))
          throw Error('核验期间，准备合同或实际目录已变化');
      }
    }
    const {work,checks,proof}=evaluated;
    if(work.origin.kind==='task'&&proof?.ready&&proof.privateDocuments?.source&&checks.every(c=>c.state==='verified')&&
      !this.host.actors.hostBindingForTask(work.origin.taskId)){
      this.host.works.authorized(scope,true);
      this.assertNoOrdinaryTerminal(work.origin.taskId);
      await this.host.tasks.drainOrdinaryWorkRun(work.origin.taskId);
      return this.start(scope,this.intent(evaluated));
    }
    return this.start(scope);
  }
  private assertNoOrdinaryTerminal(taskId:string){
    if(this.host.ordinaryTaskBusy?.(taskId))throw Error('原普通任务的终端或业务尚未排空');
  }
  start(input:unknown,originalIntent?:string){
    const scope=botWorkOriginScopeSchema.parse(input),evaluated=this.evaluate(scope);
    const expected=this.intent(evaluated);
    if(originalIntent&&expected!==originalIntent)throw Error('原任务在排空期间，准备合同或实际目录已变化');
    if(evaluated.checks.some(c=>c.state!=='verified')||!evaluated.proof?.ready||!evaluated.lead||!evaluated.cwd)return this.status(scope);
    const {work,lead,cwd,proof}=evaluated,model=lead.revision.config.model;
    if(model.kind!=='profile')throw new Error('实际负责人模型未绑定');
    const {taskId,newPreparationTurn}=this.host.store.tx(()=>{
      const fresh=this.evaluate(scope);
      if(!fresh.proof?.ready||fresh.checks.some(c=>c.state!=='verified')||this.intent(fresh)!==expected)
        throw new Error('准备阶段真实配置已变化');
      const prior=this.host.store.sqlite.prepare("SELECT task_id,state FROM bot_work_actor_bindings WHERE work_id=? AND phase='preparation' ORDER BY rowid LIMIT 1").get(work.id) as {task_id:string;state:string}|undefined;
      if(prior&&prior.state!=='active')throw new Error('原准备任务已结束或待核，不能另建替身任务');
      if(work.origin.kind==='task'&&prior&&prior.task_id!==work.origin.taskId)throw new Error('原任务准备绑定身份不符');
      const taskId=work.origin.kind==='task'?work.origin.taskId:prior?.task_id??randomUUID();
      const owner=this.host.actors.hostBindingForTask(taskId);
      if(owner&&(owner.binding.work_id!==work.id||owner.binding.phase!=='preparation'||owner.binding.instance_id!==lead.id))throw new Error('原任务已有其他受管 Work 或负责人');
      const bindingRevision=owner?.binding.instance_revision_id??lead.revision.id;
      const existing=this.host.store.task(taskId);
      const inputKey=preparationInputKey(work.id,work.requirement.id);
      const priorInput=this.host.store.sqlite.prepare('SELECT input_ref,source_kind FROM agent_turns WHERE task_id=? AND client_input_id=?').get(taskId,inputKey) as {input_ref:string;source_kind:string}|undefined;
      const confirmed=work.state==='confirmed'&&work.confirmation?.requirementDigest===work.requirement.digest;
      // Confirmation does not change the revision key. Reuse the exact draft
      // or legacy prompt already accepted for this revision, never resend it.
      const prompt=priorInput?JSON.parse(priorInput.input_ref).text:confirmed?confirmedPlanningPrompt:preparationPrompt;
      if(priorInput&&(priorInput.source_kind!=='system'||(prompt!==preparationPrompt&&
        !(confirmed&&prompt===confirmedPlanningPrompt))))throw new Error('原准备输入键已用于其他真实意图');
      if(work.origin.kind==='task'){
        if(!existing||existing.dir_id!==work.directoryId||existing.parent_task_id)throw Error('原普通任务或登记目录已变化');
        if(!owner){
          this.assertNoOrdinaryTerminal(taskId);
          this.host.tasks.assertOrdinaryWorkDrained(taskId);
        }
      }
      const directoryOwner={workId:work.id,taskId,memberId:lead.id,revisionId:bindingRevision};
      let taskCwd=cwd;
      if(proof.privateDocuments&&work.origin.kind==='group'){
        if(!this.host.privateLeads)throw Error('原准备任务缺独立资料目录');
        taskCwd=this.host.privateLeads.prepare(directoryOwner,proof.privateDocuments.methods).path;
      }
      if(existing){
        const selected=z.object({profileId:z.string(),driverId:z.string(),model:z.string().optional(),effort:z.string().optional(),tier:z.string()}).parse(JSON.parse(existing.selection_json));
        if(existing.project_id!==scope.projectId||existing.archived_at||existing.cwd!==taskCwd||selected.profileId!==model.profileId||selected.driverId!==proof.driverId||selected.model!==model.model||(selected.effort??null)!==model.effort||selected.tier!==proof.tier)
          throw new Error('原任务实际目录/模型/档位不符，需要本人明确调整；不创建替身任务');
      }else{
        if(work.origin.kind==='task')throw new Error('原任务不再可用');
        if(proof.privateDocuments){
          this.host.store.createTask({taskId,projectId:scope.projectId,dirId:null,cwd:taskCwd,title:work.requirement.title,
            selection:{driverId:proof.driverId,profileId:model.profileId,model:model.model,effort:model.effort??undefined,tier:proof.tier,carryExtensions:false}});
        }else this.host.tasks.create({clientTaskId:taskId,projectId:scope.projectId,dirId:work.directoryId,cwd,title:work.requirement.title,profileId:model.profileId,model:model.model,effort:model.effort??undefined,tier:proof.tier,carryExtensions:false});
      }
      if(!owner&&this.host.store.sqlite.prepare("SELECT 1 FROM capability_runs WHERE task_id=? AND state IN ('preparing','prepared','active','stopping','orphaned') AND ended_at IS NULL").get(taskId))
        throw new Error('原普通任务还未安全排空');
      if(!owner&&this.host.store.queuedTurns(taskId).length)throw new Error('原普通任务有待执行输入');
      this.host.actors.register({projectId:scope.projectId,teamId:scope.teamId,workId:scope.workId,instanceId:lead.id,instanceRevisionId:bindingRevision,taskId,context:{phase:'preparation'}});
      if(proof.privateDocuments&&work.origin.kind==='task'){
        if(!this.host.privateLeads||!proof.privateDocuments.source)throw Error('原普通任务缺独立资料目录及来源凭据');
        this.host.privateLeads.prepare(directoryOwner,proof.privateDocuments.methods,proof.privateDocuments.source);
      }
      const accepted=this.host.store.acceptTurn({taskId,clientInputId:inputKey,text:prompt,sourceKind:'system'});
      return {taskId,newPreparationTurn:originalIntent&&!owner&&!accepted.duplicate?accepted.turn.turn_id:null};
    });
    if(newPreparationTurn)this.host.tasks.wakeNewWorkPreparation(taskId,work.id,newPreparationTurn);
    this.host.tasks.kick(taskId);
    return {state:'queued' as const,checks:evaluated.checks,taskId};
  }
  async enqueueGroupUserInput(input:BotWorkOriginScope,originalKey:string,text:string,expected:{memberId:string;revisionId:string}){
    const scope=botWorkOriginScopeSchema.parse(input),status=await this.startByUser(scope);
    if(status.state!=='queued'||!status.taskId)return status;
    const taskId=status.taskId;
    this.host.store.tx(()=>{
      const current=this.evaluate(scope),binding=this.host.actors.hostBindingForTask(taskId);
      if(current.checks.some(c=>c.state!=='verified')||binding?.binding.work_id!==scope.workId||binding.binding.phase!=='preparation'||
        binding.binding.instance_id!==current.lead?.id||binding.binding.instance_id!==expected.memberId||binding.binding.instance_revision_id!==expected.revisionId)
        throw new Error('原负责人会话或当前权限已变化，未另派任务');
      const old=this.host.store.sqlite.prepare('SELECT input_ref,source_kind FROM agent_turns WHERE task_id=? AND client_input_id=?').get(taskId,originalKey) as {input_ref:string;source_kind:string}|undefined;
      if(old&&(old.source_kind!=='user'||JSON.parse(old.input_ref).text!==text))throw new Error('原群消息键已用于其他输入');
      this.host.store.acceptTurn({taskId,clientInputId:originalKey,text,sourceKind:'user'});
    });
    this.host.tasks.kick(taskId);return status;
  }
  // A reply to an already prepared Work is addressed to the original
  // preparation binding. A presentation-only edit is not a new recipient.
  preparationLeadIdentity(input:BotWorkOriginScope){
    const scope=botWorkOriginScopeSchema.parse(input),work=this.host.works.getWork(scope);
    if(!['draft','confirmed'].includes(work.state))return null;
    const original=z.object({instance_id:z.string().uuid(),instance_revision_id:z.string().uuid()}).optional().parse(
      this.host.store.sqlite.prepare("SELECT instance_id,instance_revision_id FROM bot_work_actor_bindings WHERE work_id=? AND phase='preparation' ORDER BY rowid LIMIT 1").get(work.id));
    return original?{memberId:original.instance_id,revisionId:original.instance_revision_id}:null;
  }
  // For an accepted Work the lead and version come from its frozen
  // original binding, not the team's subsequently edited configuration.
  acceptedLeadIdentity(input:BotWorkOriginScope){
    const scope=botWorkOriginScopeSchema.parse(input),work=this.host.works.getWork(scope);
    if(work.state!=='accepted'||!work.run)throw new Error('没有原正式工作');
    const snapshot=this.host.actors.snapshot(work.run.id,work.id),frozen=snapshot.team.allMemberBindings.find(m=>m.id===snapshot.team.leadInstanceId);
    if(!frozen||frozen.state!=='active')throw new Error('原封存负责人不可核');
    const raw=this.host.store.sqlite.prepare("SELECT task_id,instance_id,instance_revision_id,state FROM bot_work_actor_bindings WHERE work_id=? AND work_run_id=? AND node_key IS NULL AND phase='accepted'").all(work.id,work.run.id);
    if(raw.length>1)throw new Error('原负责人绑定冲突，拒绝猜测');
    const binding=z.object({task_id:z.string(),instance_id:z.string().uuid(),instance_revision_id:z.string().uuid(),state:z.string()}).optional().parse(raw[0]);
    if(binding&&binding.instance_id!==frozen.id)throw new Error('原负责人身份不符');
    return {work,runId:work.run.id,memberId:frozen.id,revisionId:binding?.instance_revision_id??frozen.revisionId,taskId:binding?.task_id??null,active:binding?.state==='active'};
  }
  enqueueAcceptedGroupUserInput(input:BotWorkOriginScope,originalKey:string,text:string,expected:{memberId:string;revisionId:string}){
    const scope=botWorkOriginScopeSchema.parse(input);
    const lead=this.acceptedLeadIdentity(scope);
    const blocked=(detail:string)=>({state:'blocked' as const,taskId:null,checks:[{key:'accepted-lead',state:'blocked' as const,detail}]});
    if(!lead.taskId||!lead.active||lead.memberId!==expected.memberId||lead.revisionId!==expected.revisionId||!lead.work.run||['delivered','cancelled','failed'].includes(lead.work.run.state))
      return blocked('原冻结负责人已结束或不可核；不把消息交给另一个实例');
    const taskId=lead.taskId;
    this.host.store.tx(()=>{
      this.host.works.authorized(scope,true);
      const fresh=this.acceptedLeadIdentity(scope),binding=this.host.actors.hostBindingForTask(taskId);
      if(fresh.taskId!==taskId||fresh.runId!==lead.runId||fresh.memberId!==expected.memberId||fresh.revisionId!==expected.revisionId||!fresh.active||
        !binding||binding.binding.work_id!==scope.workId||binding.binding.work_run_id!==lead.runId||binding.binding.node_key!==null||
        this.host.store.sqlite.prepare("SELECT 1 FROM bot_work_decisions WHERE work_run_id=? AND action='cancel'").get(lead.runId))
        throw new Error('原正式工作负责人已变化或正在取消');
      const old=this.host.store.sqlite.prepare('SELECT input_ref,source_kind FROM agent_turns WHERE task_id=? AND client_input_id=?').get(taskId,originalKey) as {input_ref:string;source_kind:string}|undefined;
      if(old&&(old.source_kind!=='user'||JSON.parse(old.input_ref).text!==text))throw new Error('原补充输入键已经用于其他消息');
      this.host.store.acceptTurn({taskId,clientInputId:originalKey,text,sourceKind:'user'});
    });
    // The existing admission gate decides whether a real turn may issue.
    // A paused Work remains paused; this is data, not new authorization.
    if(['running','waiting','needs-user'].includes(lead.work.run.state))this.host.tasks.kick(taskId);
    return {state:'queued' as const,taskId,checks:[{key:'accepted-lead',state:'verified' as const,detail:'原冻结负责人已准确接受；当前宿主运行与权限门仍适用'}]};
  }
}
export const preparationInputKey=(workId:string,revisionId:string)=>'bot-prep-'+botCanonicalDigest({workId,requirement:revisionId}).slice(0,40);
export const preparationPrompt='请从固定当前交接入口读取业务资料，整理当前需求与候选计划；未经确认和宿主受理不得开展正式实现。';
export const confirmedPlanningPrompt='请从固定当前交接入口读取当前需求、确认状态和必要资料。若当前版本已确认且尚无有效候选，请在本轮按 candidatePlanning 调用 wy_work_submit_plan 提交结构化候选并核对宿主回执。若校验未通过，按诊断修订。仅列文字计划不能完成提交。未经确认和宿主受理不得开展正式实现。';
