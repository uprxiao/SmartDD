import {createHash,randomUUID} from 'node:crypto';
import {lstatSync,mkdirSync,realpathSync,rmdirSync} from 'node:fs';
import {join} from 'node:path';
import {z} from 'zod';
import {botDigestSchema,botInstanceIdSchema,botInstanceRevisionIdSchema,botReferenceIdSchema,botTeamIdSchema,botModelBindingSchema} from '@shared/bot-config';
import type {AgentStore} from '../agent/agent-store';
import type {AgentTaskService} from '../agent/agent-task-service';
import type {AgentRunService} from '../agent/agent-run-service';
import {DriverError,type DriverExecutable,type DriverOpenOptions} from '../agent/driver';
import type {ManagedLaunchObservation,ManagedEffectiveLaunchObservation,ManagedRunLaunchContext} from '../agent/managed-launch';
import {ManagedContextController,compileManagedContext,managedContextCapabilitySchema,managedContextIdentitySchema,type ManagedContextAuthority,type ManagedContextCapability,type ManagedContextIdentity,type ManagedContextInput,type ManagedContextSpec} from '../agent/managed-context';
import type {BotTeamService} from './team-service';
import type {BotWorkService} from './work-service';
import {botCanonicalDigest} from './content-store';
import {originalM14TurnTerminal} from './m14-budget-authority';
import {managedMemberQueueOrderComplete,managedMemberQueueSequence} from './member-queue-order';

const sha=(b:string|Buffer)=>createHash('sha256').update(b).digest('hex');
type GroupModel=Extract<z.infer<typeof botModelBindingSchema>,{kind:'profile'}>;
const messageSchema=z.object({id:z.string().uuid(),project_id:botReferenceIdSchema,team_id:botTeamIdSchema,group_id:z.string().uuid(),
  recipient_instance_id:botInstanceIdSchema,recipient_revision_id:botInstanceRevisionIdSchema,body:z.string().min(1),state:z.string(),source_task_id:z.string().nullable(),source_turn_id:z.string().nullable(),created_at:z.number()});
const conversationSchema=z.object({id:z.string().uuid(),project_id:botReferenceIdSchema,team_id:botTeamIdSchema,group_id:z.string().uuid(),member_id:botInstanceIdSchema,member_revision_id:botInstanceRevisionIdSchema,
  task_id:botReferenceIdSchema,root_path:z.string(),root_dev:z.string(),root_ino:z.string(),created_at:z.number()});
const ownerSchema=z.object({message_id:z.string().uuid(),conversation_id:z.string().uuid(),member_id:botInstanceIdSchema,task_id:botReferenceIdSchema,turn_id:botReferenceIdSchema,
  state:z.enum(['queued','claimed','unknown','released']),owner_epoch:z.string().nullable(),proof_json:z.string().nullable(),proof_digest:botDigestSchema.nullable(),
  run_id:z.string().nullable(),issued_at:z.number().nullable(),drain_json:z.string().nullable(),drain_digest:botDigestSchema.nullable(),created_at:z.number(),released_at:z.number().nullable()});
export const groupQualificationSchema=z.object({driverId:z.enum(['codex-app-server','claude-sdk','antigravity-acp']),tier:z.literal('ask'),proof:z.object({id:botReferenceIdSchema,digest:botDigestSchema}).strict()}).strict();
const drainSchema=z.object({originalReceiptId:botReferenceIdSchema,digest:botDigestSchema,nativeSafe:z.literal(true),descendantsSafe:z.literal(true),businessSafe:z.literal(true),admissionFrozen:z.literal(true)}).strict();
type Message=z.infer<typeof messageSchema>;
type Conversation=z.infer<typeof conversationSchema>;
const unboundRecommendation='原负责人推荐模型未绑定真实本机 Profile';
type GroupOwner=z.infer<typeof ownerSchema>;
export type GroupTarget={projectId:string;teamId:string;groupId:string;memberId:string;revisionId:string;model:GroupModel;root:string;device:string;inode:string};
/** A real native supplier must prove the same role/session/ACL contract as
 * Work. Ordinary group answers are not a second direct-API reasoning mode. */
export const groupHostToolNames=['wy_work_context','wy_work_input'] as const;
export interface BotGroupNativeAuthority{
  available():boolean;
  inspect(target:GroupTarget,spec:ManagedContextSpec):{ready:true;qualification:z.infer<typeof groupQualificationSchema>}|{ready:false;reason:string};
  capabilityForLaunch(target:GroupTarget,spec:ManagedContextSpec,executable:DriverExecutable,observation:ManagedLaunchObservation):ManagedContextCapability|null;
  verifyIssue?(target:GroupTarget,spec:ManagedContextSpec,runId:string):boolean;
  verifyEffectiveLaunch?(target:GroupTarget,spec:ManagedContextSpec,capability:ManagedContextCapability,observation:ManagedEffectiveLaunchObservation,options:Readonly<DriverOpenOptions>):boolean;
  currentCapability(target:GroupTarget,spec:ManagedContextSpec,identity:ManagedContextIdentity):ManagedContextCapability|null;
  authorize(target:GroupTarget,identity:ManagedContextIdentity,action:'read-current'|'read-input'):boolean;
  drain(target:GroupTarget,original:{taskId:string;runId:string;turnId:string;receiptId:string}):z.infer<typeof drainSchema>|null;
  drainUnissued?(target:GroupTarget,original:{taskId:string;turnId:string;receiptId:string}):z.infer<typeof drainSchema>|null;
}
function physical(path:string){
  const real=realpathSync(path),st=lstatSync(real,{bigint:true});
  if(!st.isDirectory()||st.isSymbolicLink()||real!==path)throw Error('群会话原私有目录身份不可核');
  return {root:real,device:String(st.dev),inode:String(st.ino)};
}
/** Long-lived group leader carrier: the only answer is an actual M14
 * Task/Run/Turn. There is no Work/WorkRun for a question, no hidden Work
 * creation, no ordinary task mutation or model/API fallback. */
export class BotGroupConversationService implements ManagedContextAuthority{
  readonly context:ManagedContextController;
  private unsubscribe:()=>void;
  private closed=false;
  constructor(private readonly d:{store:AgentStore;tasks:Pick<AgentTaskService,'kick'>;runs:AgentRunService;teams:BotTeamService;works:BotWorkService;root:string;ownerEpoch:string;
    earlierWorkReady?:(memberId:string,sequence:number)=>boolean},private readonly native?:BotGroupNativeAuthority,private readonly now:()=>number=Date.now){
    this.context=new ManagedContextController(d.store,this);
    this.unsubscribe=d.store.subscribe(e=>{
      if(e.type==='run.ended'&&this.owns(e.taskId)){const runId=(e.payload as {runId?:string}).runId;if(runId)this.context.forgetRun(runId);}
      if(['turn.ended','run.ended','directory.released'].includes(e.type)&&this.owns(e.taskId))queueMicrotask(()=>{if(!this.closed)this.reconcile(e.taskId);});
      if(e.type==='bot.admission.released')queueMicrotask(()=>{if(!this.closed)this.wakeQueued();});
    });
  }
  close(){this.closed=true;this.unsubscribe();}
  private get db(){return this.d.store.sqlite;}
  owns(taskId:string){return !!this.db.prepare('SELECT 1 FROM bot_group_conversations WHERE task_id=?').get(taskId);}
  private message(id:string){return messageSchema.parse(this.db.prepare("SELECT * FROM bot_group_messages WHERE id=? AND kind='question'").get(id));}
  private conversation(taskId:string){return conversationSchema.parse(this.db.prepare('SELECT * FROM bot_group_conversations WHERE task_id=?').get(taskId));}
  private owner(taskId:string,turnId:string){return ownerSchema.optional().parse(this.db.prepare('SELECT * FROM bot_group_question_admissions WHERE task_id=? AND turn_id=?').get(taskId,turnId));}
  private member(m:Message){
    const scope={projectId:m.project_id,teamId:m.team_id,groupId:m.group_id};this.d.works.authorizeGroup(scope,true);
    const team=this.d.teams.getTeam({projectId:scope.projectId,teamId:scope.teamId}),lead=team.members.find(v=>v.id===m.recipient_instance_id&&v.revision.id===m.recipient_revision_id);
    if(!lead||team.state!=='active'||team.leadInstanceId!==lead.id||lead.state!=='active')throw Error('原群负责人身份/版本或当前权限已变化');
    const config=lead.revision.config;
    return {scope,config,model:botModelBindingSchema.parse(config.model)};
  }
  private target(m:Message,p:ReturnType<typeof physical>,member=this.member(m)){
    const {scope,config,model}=member;
    if(model.kind!=='profile')throw Error(unboundRecommendation);
    const spec=compileManagedContext({soul:config.soul,scope:config.scope,sop:config.sop,
      common:'当前是普通群问答（非 Work）。仅处理当前用户提供的问答资料；不执行、委派、写项目、读取项目私有资料、访问外部业务工具或授予工作权限。动态普通问题从宿主当前交接入口读取。不得借普通问答替代明确的新目标/需求确认。'});
    return {target:{...scope,...p,memberId:m.recipient_instance_id,revisionId:m.recipient_revision_id,model},spec};
  }
  private checked(taskId:string,turnId:string){
    const c=this.conversation(taskId),o=this.owner(taskId,turnId);
    if(!o||o.conversation_id!==c.id||o.member_id!==c.member_id)throw Error('没有原群问答回合资格');
    const m=this.message(o.message_id),p=physical(c.root_path);
    if(m.project_id!==c.project_id||m.team_id!==c.team_id||m.group_id!==c.group_id||m.recipient_instance_id!==c.member_id||m.recipient_revision_id!==c.member_revision_id||
      m.source_task_id!==taskId||m.source_turn_id!==turnId||p.device!==c.root_dev||p.inode!==c.root_ino)throw Error('群原问答/私有目录身份变化');
    const turn=this.d.store.inputForTurn(turnId),task=this.d.store.task(taskId),r=this.target(m,p);
    if(!task||task.archived_at||task.project_id!==c.project_id||task.cwd!==c.root_path||task.dir_id!==null||!turn||turn.task_id!==taskId||
      turn.client_input_id!=='bot-group-question:'+m.id||turn.source_kind!=='user'||JSON.parse(turn.input_ref).text!==m.body)
      throw Error('原群问答 M14 任务、回合或输入字节不符');
    const proof=this.native?.inspect(r.target,r.spec);
    if(!proof?.ready)throw Error(proof?.reason??'群问答原生资格尚未核证');
    const q=groupQualificationSchema.parse(proof.qualification),selection=JSON.parse(task.selection_json);
    if(selection.driverId!==q.driverId||selection.profileId!==r.target.model.profileId||selection.model!==r.target.model.model||(selection.effort??null)!==r.target.model.effort||selection.tier!==q.tier)
      throw Error('原群答疑的冻结实际模型/档位已变化');
    return {...r,c,o,m,turn,q};
  }
  accept(id:string):{ready:true;taskId:string;turnId:string}|{ready:false;reason:string}{
    if(this.closed||!this.native?.available())return {ready:false,reason:'普通群问答的真实负责人会话权限尚未核证；未建立正式 Work 或调用模型'};
    const m=this.message(id);if(m.state!=='recorded')return {ready:false,reason:'原群问答已记录，禁止另发'};
    const member=this.member(m);
    if(member.model.kind!=='profile')return {ready:false,reason:unboundRecommendation};
    let c=conversationSchema.optional().parse(this.db.prepare('SELECT * FROM bot_group_conversations WHERE group_id=? AND member_id=? AND member_revision_id=?').get(m.group_id,m.recipient_instance_id,m.recipient_revision_id));
    const conversationId=c?.id??randomUUID(),base=this.d.root;mkdirSync(base,{recursive:true,mode:0o700});
    if(realpathSync(base)!==base)throw Error('原群会话根路径不可核');
    const root=c?.root_path??join(base,conversationId);
    if(!c)mkdirSync(root,{mode:0o700});
    const p=physical(root),r=this.target(m,p,member),approved=this.native.inspect(r.target,r.spec);
    if(!approved.ready){
      if(!c)rmdirSync(root);
      return {ready:false,reason:approved.reason};
    }
    const q=groupQualificationSchema.parse(approved.qualification);
    const receipt=this.d.store.tx(emit=>{
      const current=this.message(id);if(current.state!=='recorded')throw Error('原群输入已记录');
      const fresh=this.target(current,physical(root)),v=this.native!.inspect(fresh.target,fresh.spec);
      if(!v.ready||botCanonicalDigest(v.qualification)!==botCanonicalDigest(q)||fresh.spec.payloadDigest!==r.spec.payloadDigest)throw Error('原群答疑准备期间实际权限或角色已变化');
      if(!c){
        const taskId=this.d.store.createTask({projectId:m.project_id,dirId:null,cwd:root,title:'团队普通问答',selection:{driverId:q.driverId,profileId:r.target.model.profileId,model:r.target.model.model,effort:r.target.model.effort??undefined,tier:q.tier,carryExtensions:false}});
        this.db.prepare('INSERT INTO bot_group_conversations(id,project_id,team_id,group_id,member_id,member_revision_id,task_id,root_path,root_dev,root_ino,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
          .run(conversationId,m.project_id,m.team_id,m.group_id,m.recipient_instance_id,m.recipient_revision_id,taskId,root,p.device,p.inode,this.now());c=this.conversation(taskId);
      }else if(c.root_path!==root||c.root_dev!==p.device||c.root_ino!==p.inode||c.project_id!==m.project_id||c.team_id!==m.team_id)throw Error('原群会话作用域已变化');
      const accepted=this.d.store.acceptTurn({taskId:c.task_id,clientInputId:'bot-group-question:'+id,text:m.body,sourceKind:'user'}).turn;
      this.db.prepare("INSERT INTO bot_group_question_admissions(message_id,conversation_id,member_id,task_id,turn_id,state,owner_epoch,created_at) VALUES(?,?,?,?,?,'queued',?,?)")
        .run(id,c.id,c.member_id,c.task_id,accepted.turn_id,this.d.ownerEpoch,this.now());
      if(this.db.prepare("UPDATE bot_group_messages SET state='queued',detail='原群问答已由真实 M14 任务接收；不是 Work 或正式研发 Run',source_task_id=?,source_turn_id=?,updated_at=? WHERE id=? AND state='recorded'").run(c.task_id,accepted.turn_id,this.now(),id).changes!==1)throw Error('原群消息接受冲突');
      this.checked(c.task_id,accepted.turn_id);
      emit(c.task_id,'bot.group.question.accepted',{messageId:id,turnId:accepted.turn_id,conversationId:c.id,memberId:c.member_id});
      return {ready:true as const,taskId:c.task_id,turnId:accepted.turn_id};
    });
    this.d.tasks.kick(receipt.taskId);return receipt;
  }
  claim(taskId:string,turnId:string){
    if(this.closed)return false;
    try{return this.d.store.tx(emit=>{
      const r=this.checked(taskId,turnId),o=r.o;
      if(o.owner_epoch!==this.d.ownerEpoch||r.turn.status!=='accepted')return false;
      if(o.state==='claimed')return o.run_id===null&&o.proof_digest===botCanonicalDigest(r.q);
      const order=managedMemberQueueSequence(this.db,o.member_id,'group',o.message_id);
      if(!order.success||!managedMemberQueueOrderComplete(this.db,o.member_id))return false;
      if(o.state!=='queued'||this.db.prepare("SELECT 1 FROM bot_admissions WHERE member_id=? AND state IN ('claimed','unknown')").get(o.member_id)||
        this.db.prepare("SELECT 1 FROM bot_group_question_admissions WHERE member_id=? AND state IN ('claimed','unknown')").get(o.member_id)||
        this.earlierReady(o.member_id,order.data)||this.d.earlierWorkReady?.(o.member_id,order.data))return false;
      this.db.prepare("UPDATE bot_group_question_admissions SET state='claimed',proof_json=?,proof_digest=? WHERE message_id=? AND state='queued'").run(JSON.stringify(r.q),botCanonicalDigest(r.q),o.message_id);
      emit(taskId,'bot.group.admission.claimed',{messageId:o.message_id,turnId,memberId:o.member_id});return true;
    });}catch{return false;}
  }
  earlierReady(memberId:string,sequence:number){
    if(!managedMemberQueueOrderComplete(this.db,memberId))return true;
    const rows=z.array(z.object({task_id:z.string(),turn_id:z.string(),message_id:z.string()})).parse(this.db.prepare("SELECT a.task_id,a.turn_id,a.message_id FROM bot_group_question_admissions a JOIN bot_member_queue_order q ON q.group_message_id=a.message_id AND q.member_id=a.member_id WHERE a.member_id=? AND a.state='queued' AND a.owner_epoch=? AND q.sequence<? ORDER BY q.sequence").all(memberId,this.d.ownerEpoch,sequence));
    return rows.some(o=>{try{return this.checked(o.task_id,o.turn_id).turn.status==='accepted';}catch{return false;}});
  }
  hasCurrentClaim(taskId:string){
    const o=ownerSchema.optional().parse(this.db.prepare("SELECT * FROM bot_group_question_admissions WHERE task_id=? AND state='claimed'").get(taskId));
    if(!o||o.owner_epoch!==this.d.ownerEpoch)return false;
    try{return this.checked(taskId,o.turn_id).o.proof_digest===botCanonicalDigest(this.checked(taskId,o.turn_id).q);}catch{return false;}
  }
  beforeNativeIssue(taskId:string,turnId:string,runId:string,choice:{model?:string;effort?:string;tier:string}){
    return this.d.store.tx(emit=>{
      const r=this.checked(taskId,turnId),o=r.o;
      if(o.state!=='claimed'||o.owner_epoch!==this.d.ownerEpoch||o.run_id||o.proof_digest!==botCanonicalDigest(r.q)||choice.model!==r.target.model.model||(choice.effort??null)!==r.target.model.effort||choice.tier!==r.q.tier||
        !this.db.prepare("SELECT 1 FROM capability_runs WHERE run_id=? AND task_id=? AND owner_instance_id=? AND state='active' AND ended_at IS NULL").get(runId,taskId,this.d.ownerEpoch))throw Error('原群答疑实际角色、回合、权限或发行意图不可核');
      if(this.native?.verifyIssue&&this.native.verifyIssue(r.target,r.spec,runId)!==true)throw Error('原群答疑实际运行资格已失效，不能发行');
      this.db.prepare("UPDATE bot_group_question_admissions SET run_id=?,issued_at=? WHERE message_id=? AND run_id IS NULL").run(runId,this.now(),o.message_id);
      emit(taskId,'bot.group.native.issue',{messageId:o.message_id,turnId,runId});return true;
    });
  }
  nativeText(taskId:string,turnId:string){
    const r=this.checked(taskId,turnId);if(r.o.state!=='claimed'||r.o.owner_epoch!==this.d.ownerEpoch)throw Error('原群普通问答尚未实际准入');
    return '普通群问答。使用 wy_work_context 读取本次当前交接，使用 wy_work_input 从 offset=0 逐页获取全部原问题；使用返回的准确 UTF-8 text，从 nextOffset 继续，base64 仅为同页原字节编码。不要根据本次提示猜测用户问题，不使用其他项目资料、原生工具或业务动作。读取完成后按当前负责人角色直接回答用户。';
  }
  /** Historical reply proof is bound to the exact original question and
   * run/binding/generation, not the member's future profile or new role. */
  verifiedQuestionRead(taskId:string,turnId:string){
    try{
      const o=this.owner(taskId,turnId),terminal=originalM14TurnTerminal(this.d.store,taskId,turnId);
      if(!o||!o.run_id||!o.proof_json||!o.proof_digest||!terminal||terminal.turn.status!=='completed'||terminal.turn.run_id!==o.run_id)return false;
      const qualification=groupQualificationSchema.parse(JSON.parse(o.proof_json));if(botCanonicalDigest(qualification)!==o.proof_digest)return false;
      const m=this.message(o.message_id),run=this.d.store.run(o.run_id),body=Buffer.from(m.body,'utf8');if(!run||run.task_id!==taskId)return false;
      const session=this.db.prepare('SELECT native_id FROM agent_bindings WHERE binding_id=? AND task_id=? AND native_confirmed_at IS NOT NULL').pluck().get(run.binding_id,taskId);if(typeof session!=='string')return false;
      const facts=this.db.prepare(`SELECT seq,event_type,payload FROM agent_events WHERE task_id=? AND event_type IN ('managed_context.receipt','managed_context.native_discontinuity') AND json_extract(payload,'$.runId')=? AND json_extract(payload,'$.turnId')=? ORDER BY seq`).all(taskId,o.run_id,turnId) as {seq:number;event_type:string;payload:string}[];
      let current:string|null=null,read=false;
      for(const fact of facts){const p=JSON.parse(fact.payload);
        if(p.taskId!==undefined&&p.taskId!==taskId||p.bindingId!==run.binding_id||p.generation!==run.generation||p.nativeSessionId!==session||p.nativeTurnId!==terminal.turn.native_turn_id)continue;
        if(fact.event_type==='managed_context.native_discontinuity'||p.source==='invalidated'){current=null;read=false;continue;}
        if(p.source==='current-read'){
          current=null;read=false;if(p.capabilityProofId===qualification.proof.id&&p.capabilityProofDigest===qualification.proof.digest&&p.contractRef==='group-context:'+turnId&&p.requiredInputs?.length===1&&p.requiredInputs[0].ref==='group-question:'+m.id&&p.requiredInputs[0].digest===sha(body)&&p.requiredInputs[0].fullReadRequired===true)current=p.receiptId;
        }else if(p.source==='input-read'&&current&&p.contextReceiptId===current&&p.inputRef==='group-question:'+m.id&&p.inputDigest===sha(body)&&p.totalBytes===body.length&&p.complete===true&&p.mode==='full-read')read=true;
      }
      return !!current&&read;
    }catch{return false;}
  }
  contextForLaunch(taskId:string,executable:DriverExecutable,observation:ManagedLaunchObservation):ManagedRunLaunchContext{
    const o=ownerSchema.parse(this.db.prepare("SELECT * FROM bot_group_question_admissions WHERE task_id=? AND state='claimed'").get(taskId)),r=this.checked(taskId,o.turn_id);
    if(!this.hasCurrentClaim(taskId))throw new DriverError('UNSUPPORTED','原群问答实际负责人准入不可核');
    const capability=this.native?.capabilityForLaunch(r.target,r.spec,executable,observation);
    if(!capability)throw new DriverError('UNSUPPORTED','原群问答真实原生角色保续/权限尚未核证');
    const proof=managedContextCapabilitySchema.parse(capability);
    return {spec:r.spec,capability:proof,managedMcpTools:groupHostToolNames,verifyEffectiveLaunch:(effective,options)=>this.native?.verifyEffectiveLaunch?.(r.target,r.spec,proof,effective,options)===true};
  }
  identity(taskId:string,runId:string,turnId:string){
    const live=this.d.runs.active(runId),r=this.checked(taskId,turnId);
    const binding=z.object({native_id:z.string()}).parse(this.db.prepare("SELECT b.native_id FROM capability_runs r JOIN agent_bindings b ON b.binding_id=r.binding_id WHERE r.task_id=? AND r.run_id=? AND r.state='active' AND r.ended_at IS NULL AND b.native_confirmed_at IS NOT NULL").get(taskId,runId));
    if(!live||live.taskId!==taskId||live.turnId!==turnId||live.closing||live.userStop||r.o.state!=='claimed'||r.o.run_id!==runId||r.turn.status!=='started')throw Error('原普通群真实活动回合不可核');
    return managedContextIdentitySchema.parse({taskId,runId,turnId,bindingId:live.bindingId,generation:live.generation,nativeSessionId:binding.native_id,nativeTurnId:r.turn.native_turn_id});
  }
  private live(raw:ManagedContextIdentity){
    if(botCanonicalDigest(this.identity(raw.taskId,raw.runId,raw.turnId))!==botCanonicalDigest(raw))throw Error('实际群答疑绑定已变化');
    return this.checked(raw.taskId,raw.turnId);
  }
  staticRole(i:ManagedContextIdentity){return this.live(i).spec;}
  capability(i:ManagedContextIdentity){
    const r=this.live(i),run=this.d.runs.active(i.runId);run?.assertCurrent?.();
    const proof=this.native?.currentCapability(r.target,r.spec,i),actual=run?.managedContext?.capability;
    return proof&&actual&&botCanonicalDigest(proof)===botCanonicalDigest(actual)?proof:null;
  }
  transport(i:ManagedContextIdentity){this.live(i);return this.d.runs.active(i.runId)?.managedContext?.transport;}
  authorize(i:ManagedContextIdentity,action:string){
    try{const r=this.live(i),run=this.d.runs.active(i.runId);if(!run||run.managedContextCompacting)return false;
      run.assertCurrent?.();return (action==='read-current'||action==='read-input')&&r.o.proof_digest===botCanonicalDigest(r.q)&&this.native?.authorize(r.target,i,action)===true;}catch{return false;}
  }
  private input(i:ManagedContextIdentity):ManagedContextInput{const m=this.live(i).m,bytes=Buffer.from(m.body,'utf8');return {ref:'group-question:'+m.id,digest:sha(bytes),mime:'text/plain',bytes,fullReadRequired:true};}
  current(i:ManagedContextIdentity){const {ref,digest,mime,fullReadRequired}=this.input(i),markdown='# 当前普通群问答（非 Work）\n只读取本次原用户输入，不执行任何项目动作。\n'+JSON.stringify({ref,digest,mime},null,2);return {ref:'group-context:'+i.turnId,digest:sha(markdown),markdown,inputs:[{ref,digest,mime,fullReadRequired}]};}
  readInput(i:ManagedContextIdentity,ref:string){const v=this.input(i);if(v.ref!==ref)throw Error('原群资料不属于当前问题');return v;}
  recover(){this.db.prepare("UPDATE bot_group_question_admissions SET state='unknown' WHERE state='claimed' AND owner_epoch<>?").run(this.d.ownerEpoch);
    for(const r of this.db.prepare("SELECT DISTINCT task_id FROM bot_group_question_admissions WHERE state IN ('claimed','unknown')").pluck().all())queueMicrotask(()=>{if(!this.closed)this.reconcile(String(r));});}
  /** Drain is observation of the original frozen ownership, not an ability
   * to issue a new action. A newer profile/lead must not strand the old slot. */
  private drainTarget(o:GroupOwner):GroupTarget{
    const c=this.conversation(o.task_id),m=this.message(o.message_id),p=physical(c.root_path),task=this.d.store.task(o.task_id);
    if(c.id!==o.conversation_id||m.source_task_id!==o.task_id||m.source_turn_id!==o.turn_id||c.member_id!==o.member_id||m.recipient_instance_id!==c.member_id||m.recipient_revision_id!==c.member_revision_id||p.device!==c.root_dev||p.inode!==c.root_ino||task?.cwd!==c.root_path||task.project_id!==c.project_id||!o.proof_json||!o.proof_digest)throw Error('原群排空身份不可核');
    const prior=groupQualificationSchema.parse(JSON.parse(o.proof_json));if(botCanonicalDigest(prior)!==o.proof_digest)throw Error('原群准入凭据变化');
    const member=this.d.teams.hostMemberRevision({projectId:c.project_id,teamId:c.team_id,instanceId:c.member_id,revisionId:c.member_revision_id}),model=botModelBindingSchema.parse(member.config.model),selection=JSON.parse(task.selection_json);
    if(model.kind!=='profile'||selection.driverId!==prior.driverId||selection.profileId!==model.profileId||selection.model!==model.model||(selection.effort??null)!==model.effort||selection.tier!==prior.tier)throw Error('原群排空所选执行身份不符');
    return {projectId:c.project_id,teamId:c.team_id,groupId:c.group_id,memberId:c.member_id,revisionId:c.member_revision_id,model,...p};
  }
  private wakeQueued(memberId?:string){
    const rows=z.array(z.string()).parse(this.db.prepare("SELECT DISTINCT task_id FROM bot_group_question_admissions WHERE owner_epoch=? AND state='queued' AND (? IS NULL OR member_id=?)").pluck().all(this.d.ownerEpoch,memberId??null,memberId??null));
    for(const taskId of rows)this.d.tasks.kick(taskId);
  }
  private reconcile(taskId:string){
    for(const o of z.array(ownerSchema).parse(this.db.prepare("SELECT * FROM bot_group_question_admissions WHERE task_id=? AND state IN ('claimed','unknown')").all(taskId))){
      try{
        const terminal=originalM14TurnTerminal(this.d.store,taskId,o.turn_id);if(!terminal)continue;
        if(terminal.turn.status==='unknown'||o.run_id&&terminal.turn.run_id!==o.run_id){this.db.prepare("UPDATE bot_group_question_admissions SET state='unknown' WHERE message_id=? AND state='claimed'").run(o.message_id);continue;}
        const target=this.drainTarget(o);let observed:unknown;
        if(!o.run_id){
          // Original failed before durable native issuance. Retire only its
          // own idle native startup, never send another input or mark success.
          const noIssue=terminal.turn.run_id===null&&terminal.turn.native_turn_id===null&&terminal.turn.started_at===null&&['failed','canceled'].includes(terminal.turn.status)&&!this.db.prepare("SELECT 1 FROM agent_events WHERE task_id=? AND event_type IN ('bot.group.native.issue','turn.dispatching','turn.started') AND json_extract(payload,'$.turnId')=?").get(taskId,o.turn_id);
          if(!noIssue){this.db.prepare("UPDATE bot_group_question_admissions SET state='unknown' WHERE message_id=? AND state='claimed'").run(o.message_id);continue;}
          const live=this.d.runs.runForTask(taskId);if(live){if(!live.turnId&&!live.closing)void this.d.runs.close(live.runId).catch(()=>{});continue;}
          observed=this.native?.drainUnissued?.(target,{taskId,turnId:o.turn_id,receiptId:terminal.receiptId});
        }else observed=this.native?.drain(target,{taskId,runId:o.run_id,turnId:o.turn_id,receiptId:terminal.receiptId});
        const drain=drainSchema.safeParse(observed);
        if(!drain.success||drain.data.originalReceiptId!==terminal.receiptId)continue;
        this.d.store.tx(emit=>{
          this.db.prepare("UPDATE bot_group_question_admissions SET state='released',drain_json=?,drain_digest=?,released_at=? WHERE message_id=? AND state IN ('claimed','unknown')").run(JSON.stringify(drain.data),botCanonicalDigest(drain.data),this.now(),o.message_id);
          emit(taskId,'bot.group.admission.released',{messageId:o.message_id,turnId:o.turn_id,memberId:o.member_id,receiptId:terminal.receiptId});
        });
        this.wakeQueued(o.member_id);
        for(const id of this.db.prepare("SELECT DISTINCT task_id FROM bot_admissions WHERE member_id=? AND state='queued'").pluck().all(o.member_id))this.d.tasks.kick(String(id));
      }catch{/* Keep original owner when actual drain or scope cannot be verified. */}
    }
  }
}
