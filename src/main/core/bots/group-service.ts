import {randomUUID} from 'node:crypto';
import {lstatSync,realpathSync} from 'node:fs';
import {z} from 'zod';
import {botDigestSchema,botInstanceIdSchema,botInstanceRevisionIdSchema,botReferenceIdSchema,botTeamIdSchema} from '@shared/bot-config';
import {botRequirementRevisionIdSchema,botWorkIdSchema} from '@shared/bot-work';
import {botGroupListSchema,botGroupLookupSchema,botGroupSendSchema,type BotGroupSend} from '@shared/bot-group';
import type {AgentStore} from '../agent/agent-store';
import {botCanonicalDigest} from './content-store';
import {preparationInputKey,preparationPrompt,type BotPreparationService} from './preparation-service';
import type {BotTeamService} from './team-service';
import type {BotWorkService} from './work-service';
import type {BotGroupConversationService} from './group-conversation';

type Scope=z.infer<typeof botGroupLookupSchema>;
type GroupScope=Pick<Scope,'projectId'|'teamId'|'groupId'>;
const rowSchema=z.object({
  sequence:z.number().int().positive(),id:z.string().uuid(),project_id:botReferenceIdSchema,team_id:botTeamIdSchema,group_id:z.string().uuid(),
  work_id:botWorkIdSchema.nullable(),client_request_id:z.string().uuid(),intent_digest:botDigestSchema,kind:z.enum(['question','goal','reply']),
  recipient_instance_id:botInstanceIdSchema,recipient_revision_id:botInstanceRevisionIdSchema,body:z.string().min(1),
  initial_revision_id:botRequirementRevisionIdSchema.nullable(),source_task_id:botReferenceIdSchema.nullable(),source_turn_id:botReferenceIdSchema.nullable(),
  state:z.enum(['recorded','blocked','queued','unknown']),detail:z.string(),created_at:z.number().int(),updated_at:z.number().int(),
});
type Row=z.infer<typeof rowSchema>;
const textTitle=(text:string)=>Array.from(text.split(/\r?\n/).find(v=>v.trim())?.trim()??'').slice(0,78).join('');
const replyKey=(id:string)=>'bot-group-'+id;
export class BotGroupService {
  constructor(private readonly works:BotWorkService,private readonly teams:BotTeamService,private readonly store:AgentStore,
    private readonly preparation:BotPreparationService,private readonly now:()=>number=Date.now,private readonly conversations?:BotGroupConversationService){}
  private get db(){return this.works.sqlite;}
  private authorization(scope:GroupScope,writable=false){this.works.authorizeGroup(scope,writable);}
  private find(scope:Scope){
    const row=this.db.prepare('SELECT rowid AS sequence,* FROM bot_group_messages WHERE project_id=? AND team_id=? AND group_id=? AND client_request_id=?').get(scope.projectId,scope.teamId,scope.groupId,scope.requestId);
    return row?rowSchema.parse(row):null;
  }
  private messageKey(row:Row){
    if(row.kind==='goal'&&row.work_id&&row.initial_revision_id)return preparationInputKey(row.work_id,row.initial_revision_id);
    return row.kind==='reply'?replyKey(row.id):null;
  }
  private originalTurn(row:Row){
    if(row.kind==='question'){
      if(!row.source_task_id||!row.source_turn_id)return null;
      const q=this.db.prepare(`SELECT c.task_id,t.turn_id,t.status,t.input_ref,t.source_kind FROM bot_group_conversations c
        JOIN bot_group_question_admissions a ON a.conversation_id=c.id AND a.task_id=c.task_id
        JOIN agent_turns t ON t.task_id=c.task_id AND t.turn_id=a.turn_id
        WHERE c.project_id=? AND c.team_id=? AND c.group_id=? AND c.member_id=? AND c.member_revision_id=? AND a.message_id=? AND c.task_id=? AND t.turn_id=? AND t.client_input_id=?`)
        .get(row.project_id,row.team_id,row.group_id,row.recipient_instance_id,row.recipient_revision_id,row.id,row.source_task_id,row.source_turn_id,'bot-group-question:'+row.id);
      const original=z.object({task_id:botReferenceIdSchema,turn_id:botReferenceIdSchema,status:z.string(),input_ref:z.string(),source_kind:z.literal('user')}).parse(q);
      if(JSON.parse(original.input_ref).text!==row.body)throw Error('原普通群消息与真实接收回合字节不符');
      return original;
    }
    const key=this.messageKey(row);if(!row.work_id||!key)return null;
    const raw=this.db.prepare(`SELECT b.task_id,a.turn_id,a.status,a.input_ref,a.source_kind FROM bot_work_actor_bindings b
      JOIN agent_turns a ON a.task_id=b.task_id WHERE b.work_id=? AND b.instance_id=? AND b.instance_revision_id=?
      AND b.node_key IS NULL AND a.client_input_id=?`).get(row.work_id,row.recipient_instance_id,row.recipient_revision_id,key);
    if(!raw)return null;
    const actual=z.object({task_id:botReferenceIdSchema,turn_id:botReferenceIdSchema,status:z.string(),input_ref:z.string(),source_kind:z.string()}).parse(raw);
    if(row.kind==='reply'&&(actual.source_kind!=='user'||JSON.parse(actual.input_ref).text!==row.body))throw new Error('群原消息与实际接收内容不符');
    if(row.kind==='goal'&&(actual.source_kind!=='system'||JSON.parse(actual.input_ref).text!==preparationPrompt))throw new Error('原目标与实际准备输入不符');
    if(row.source_task_id!==null&&(row.source_task_id!==actual.task_id||row.source_turn_id!==actual.turn_id))throw new Error('群原消息与已保存实际接收身份不符');
    return actual;
  }
  private view(row:Row){
    const actual=this.originalTurn(row),recipient=this.teams.hostMemberRevision({projectId:row.project_id,teamId:row.team_id,instanceId:row.recipient_instance_id,revisionId:row.recipient_revision_id});
    if(row.state==='queued'&&!actual)throw new Error('原群消息实际接收记录缺失');
    const readVerified=row.kind!=='question'||!!actual&&this.conversations?.verifiedQuestionRead(actual.task_id,actual.turn_id)===true;
    const reply=actual&&readVerified?this.store.finalReplyForTurn(actual.task_id,actual.turn_id):null;
    const preview=reply&&typeof reply.payload?.text==='string'?{itemId:reply.itemId,text:reply.payload.text.slice(0,12000)}:null;
    // Persisted message.state is the original acceptance receipt, not the
    // mutable M14 terminal/result projection. Never label an answered or
    // failed original turn as waiting for a resource.
    const turnState=actual?(actual.status==='accepted'?'queued':actual.status==='dispatching'||actual.status==='started'?'running':
      actual.status==='completed'?(row.kind==='question'&&!preview?'unknown':'completed'):
      actual.status==='failed'?'failed':actual.status==='canceled'?'canceled':actual.status==='interrupted'?'interrupted':'unknown'):null;
    return {id:row.id,requestId:row.client_request_id,sequence:row.sequence,kind:row.kind,workId:row.work_id,initialRevisionId:row.initial_revision_id,
      text:row.body,recipient:{id:row.recipient_instance_id,revisionId:row.recipient_revision_id,name:recipient.config.name},
      state:actual?'queued' as const:row.state,turnState,detail:actual?'原任务已接受输入；实际回合：'+actual.status+(row.kind==='question'&&actual.status==='completed'&&!readVerified?'；未核原问题全文读取，答复只保留在原会话':''):row.detail,
      taskId:actual?.task_id??null,turnId:actual?.turn_id??null,reply:preview,createdAt:row.created_at};
  }
  private insert(d:BotGroupSend,id:string,digest:string,workId:Row['work_id'],initial:Row['initial_revision_id']){
    this.authorization(d,true);
    let recipient:{id:string;revisionId:string}|null=null;
    if(d.kind==='reply'&&workId){
      const scope={projectId:d.projectId,teamId:d.teamId,workId},work=this.works.hostWork(scope);
      if(work.row.state==='accepted'){
        const lead=this.preparation.acceptedLeadIdentity({...scope,origin:work.origin});
        recipient={id:lead.memberId,revisionId:lead.revisionId};
      }else{
        const lead=this.preparation.preparationLeadIdentity({...scope,origin:work.origin});
        if(lead)recipient={id:lead.memberId,revisionId:lead.revisionId};
      }
    }
    if(!recipient){
      const team=this.teams.getTeam({projectId:d.projectId,teamId:d.teamId}),lead=team.members.find(m=>m.id===team.leadInstanceId&&m.state==='active');
      if(!lead)throw new Error('没有可指向的当前真实负责人');
      recipient={id:lead.id,revisionId:lead.revision.id};
    }
    const time=this.now();
    this.db.prepare(`INSERT INTO bot_group_messages(id,project_id,team_id,group_id,work_id,client_request_id,intent_digest,kind,recipient_instance_id,recipient_revision_id,body,initial_revision_id,state,detail,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id,d.projectId,d.teamId,d.groupId,workId,d.requestId,digest,d.kind,recipient.id,recipient.revisionId,d.text,initial,'recorded','原用户消息已记录，实际接收尚未核对',time,time);
    if(d.kind==='question'&&d.directoryId){
      const p=z.object({path:z.string()}).parse(this.db.prepare('SELECT path FROM project_dirs WHERE project_id=? AND id=?').get(d.projectId,d.directoryId));
      const path=realpathSync(p.path),stat=lstatSync(path,{bigint:true});
      if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('普通问答原项目目录身份不可核');
      this.db.prepare('INSERT INTO bot_group_message_roots(message_id,directory_id,absolute_path,device,inode) VALUES(?,?,?,?,?)').run(id,d.directoryId,path,String(stat.dev),String(stat.ino));
    }
  }
  private settle(row:Row,state:'blocked'|'unknown',detail:string){
    this.db.prepare("UPDATE bot_group_messages SET state=?,detail=?,updated_at=? WHERE id=? AND state='recorded'").run(state,detail.slice(0,2000),this.now(),row.id);
  }
  private route(row:Row){
    try{
      if(row.kind==='question'){
        const result=this.conversations?.accept(row.id);
        if(result?.ready)return; // actual M14 acceptance, already committed with original group receipt
        this.settle(row,'blocked',result?.reason??'普通群问答的真实负责人会话权限尚未核证；未建立正式 Work 或调用模型');return;
      }
      if(!row.work_id)throw new Error('原工作消息缺失 Work 关联');
      const work=this.works.hostWork({projectId:row.project_id,teamId:row.team_id,workId:row.work_id}),scope={projectId:row.project_id,teamId:row.team_id,workId:row.work_id,origin:work.origin};
      let status;
      if(work.row.state==='accepted'&&row.kind==='reply')
        status=this.preparation.enqueueAcceptedGroupUserInput(scope,replyKey(row.id),row.body,{memberId:row.recipient_instance_id,revisionId:row.recipient_revision_id});
      else{
        if(!['draft','confirmed'].includes(work.row.state)){this.settle(row,'blocked','此工作不在准备阶段；原消息已保留，未改既有确认、权限或计划');return;}
        const team=this.teams.getTeam({projectId:row.project_id,teamId:row.team_id}),original=row.kind==='reply'?this.preparation.preparationLeadIdentity(scope):null;
        if(team.leadInstanceId!==row.recipient_instance_id||(original?(original.memberId!==row.recipient_instance_id||original.revisionId!==row.recipient_revision_id):
          !team.members.some(m=>m.id===row.recipient_instance_id&&m.revision.id===row.recipient_revision_id&&m.state==='active'))){
          this.settle(row,'blocked','原负责人版本已变化，未将原消息自动交给其他成员');return;
        }
        status=row.kind==='goal'?this.preparation.start(scope):this.preparation.enqueueGroupUserInput(scope,replyKey(row.id),row.body);
      }
      const actual=this.originalTurn(row);
      if(actual){
        this.db.prepare("UPDATE bot_group_messages SET state='queued',detail=?,source_task_id=?,source_turn_id=?,updated_at=? WHERE id=? AND state='recorded'")
          .run('原任务真实接受',actual.task_id,actual.turn_id,this.now(),row.id);return;
      }
      if(status.state==='blocked'){this.settle(row,'blocked',status.checks.filter(c=>c.state!=='verified').map(c=>c.detail).join('；')||'真实负责人准备权限不可用');return;}
      this.settle(row,'unknown','未取得原任务和回合的实际接收收据；只查询原键');
    }catch(error){
      this.settle(row,'unknown','原消息接收结果待核：'+(error instanceof Error?error.message:'未知')); 
    }
  }
  send(input:unknown){
    const d=botGroupSendSchema.parse(input);this.authorization(d);
    if(Buffer.byteLength(d.text)>64*1024)throw new Error('群消息超出 64 KiB，请拆分或添加参考资料');
    const digest=botCanonicalDigest(d),previous=this.find(d);
    const same=(row:Row)=>{if(row.intent_digest!==digest)throw new Error('原群消息请求已用于其他意图');return this.view(row);};
    if(previous)return same(previous);
    this.authorization(d,true);
    const id=randomUUID();
    if(d.kind==='goal'){
      // Work body, exact initial attachments and message receipt are committed
      // together by the existing Work creation transaction. No second form.
      this.works.createDraft({projectId:d.projectId,teamId:d.teamId,origin:{kind:'group',groupId:d.groupId},
        clientRequestId:'group-goal:'+d.requestId,directoryId:d.directoryId,requirement:{title:textTitle(d.text),markdown:d.text,workTypeId:null,acceptanceCriteria:[],attachments:d.attachments}},
        (workId,revisionId)=>this.insert(d,id,digest,workId,revisionId));
    }else{
      this.db.transaction(()=>{
        const existing=this.find(d);if(existing){if(existing.intent_digest!==digest)throw new Error('原群消息请求已用于其他意图');return;}
        if(d.kind==='reply')this.works.hostWork({projectId:d.projectId,teamId:d.teamId,workId:d.workId});
        this.insert(d,id,digest,d.kind==='reply'?d.workId:null,null);
      }).immediate();
    }
    const inserted=this.find(d);
    if(!inserted)throw new Error('原群消息未登记；禁止替换已创建的 Work');
    if(inserted.id!==id)return same(inserted);
    this.route(inserted);return this.view(this.find(d)!);
  }
  receipt(input:unknown){const d=botGroupLookupSchema.parse(input);this.authorization(d);const row=this.find(d);return row?this.view(row):null;}
  questionDirectory(input:unknown){
    const d=botGroupLookupSchema.parse(input);this.authorization(d);const row=this.find(d);
    if(!row||row.kind!=='question')return null;
    const saved=z.object({directory_id:botReferenceIdSchema,absolute_path:z.string(),device:z.string(),inode:z.string()}).optional().parse(this.db.prepare('SELECT * FROM bot_group_message_roots WHERE message_id=?').get(row.id));
    if(!saved)return null;
    const current=z.object({path:z.string()}).parse(this.db.prepare('SELECT path FROM project_dirs WHERE project_id=? AND id=?').get(row.project_id,saved.directory_id));
    const path=realpathSync(current.path),stat=lstatSync(path,{bigint:true});
    if(path!==saved.absolute_path||String(stat.dev)!==saved.device||String(stat.ino)!==saved.inode||!stat.isDirectory())throw Error('原群问答项目目录物理身份已改变');
    return {id:saved.directory_id,path};
  }
  list(input:unknown){
    const d=botGroupListSchema.parse(input);this.authorization(d);if(d.workId)this.works.hostWork({projectId:d.projectId,teamId:d.teamId,workId:d.workId});
    const rows=z.array(rowSchema).parse(this.db.prepare(`SELECT rowid AS sequence,* FROM bot_group_messages
      WHERE project_id=? AND team_id=? AND group_id=? AND rowid<? AND (? IS NULL OR work_id=?)
      ORDER BY rowid DESC LIMIT 101`).all(d.projectId,d.teamId,d.groupId,d.before??Number.MAX_SAFE_INTEGER,d.workId??null,d.workId??null));
    const page=rows.slice(0,100),oldest=page.at(-1);
    return {items:page.reverse().map(row=>this.view(row)),before:rows.length>100?oldest?.sequence??null:null};
  }
}
