import { BotBudgetService } from './budget-service';
import { createHash,randomUUID } from 'node:crypto';
import {lstatSync} from 'node:fs';
import {join} from 'node:path';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import { botContentRefSchema,botDigestSchema,botReferenceIdSchema,botTeamIdSchema,botWorkTypeIdSchema } from '@shared/bot-config';
import {
  BOT_REQUIREMENT_ATTACHMENT_LIMIT,botWorkIdSchema,botRequirementRevisionIdSchema,botConfirmationIdSchema,
  botWorkStateSchema,botWorkRunIdSchema,botWorkRunStateSchema,botPlanRevisionIdSchema,botWorkOriginScopeSchema,botWorkListSchema,botRequirementRevisionLookupSchema,botCreateWorkSchema,
  botReviseRequirementSchema,botConfirmRequirementSchema,botCancelWorkSchema,botRequirementStoredSchema,
  botProposeAcceptedChangeSchema,botDecideAcceptedChangeSchema,botRequirementAttachmentLookupSchema,
  type BotWorkOriginScope,type BotWorkScope,type BotWorkSource,type BotRequirementInput,type BotRequirementStored,type BotRequirementAttachment,
  type BotRequirementRevisionId,type BotWorkId,
} from '@shared/bot-work';
import { BotContentStore,botCanonicalDigest,type BotContentOwner,type PreparedBotContent } from './content-store';
import { BotLaunchClock } from './launch-clock';
import { rejectPendingWork,requiredMethodBlock,workEvent } from './work-ledger';

const checked=<S extends z.ZodTypeAny>(schema:S,input:unknown):z.output<S>=>schema.parse(input);
const workRow=z.object({
  id:botWorkIdSchema,project_id:botReferenceIdSchema,team_id:botTeamIdSchema,
  entry_kind:z.enum(['group','task']),origin_id:botReferenceIdSchema,source_task_id:botReferenceIdSchema.nullable(),directory_id:botReferenceIdSchema.nullable(),
  create_request_id:botReferenceIdSchema,create_intent_digest:botDigestSchema,state:botWorkStateSchema,
  current_revision_id:botRequirementRevisionIdSchema.nullable(),confirmation_id:botConfirmationIdSchema.nullable(),created_at:z.number().int(),
});
const requirementRow=z.object({id:botRequirementRevisionIdSchema,work_id:botWorkIdSchema,revision_no:z.number().int().positive(),
  saved_at:z.number().int(),content_id:botContentRefSchema.shape.id,content_json:z.string(),digest:botDigestSchema});
const confirmationRow=z.object({id:botConfirmationIdSchema,work_id:botWorkIdSchema,requirement_revision_id:botRequirementRevisionIdSchema,
  requirement_digest:botDigestSchema,actor_ref:z.literal('local-user'),confirmed_at:z.number().int()});
const changeProposal=z.object({intentDigest:botDigestSchema,baseRevisionId:botRequirementRevisionIdSchema,baseConfirmationId:botConfirmationIdSchema,
  candidateRevisionId:botRequirementRevisionIdSchema,candidateDigest:botDigestSchema,priorRunState:botWorkRunStateSchema,proposalVersion:z.number().int().positive()}).strict();
const changeSettlement=z.object({decision:z.enum(['confirm','reject']),candidateRevisionId:botRequirementRevisionIdSchema,candidateDigest:botDigestSchema,confirmationId:botConfirmationIdSchema.nullable()}).strict();
const sourceTaskRow=z.object({id:botReferenceIdSchema,project_id:botReferenceIdSchema.nullable(),dir_id:botReferenceIdSchema.nullable(),
  cwd:z.string().min(1),archived_at:z.number().nullable(),agent_archive:z.string().nullable()});
const teamRow=z.object({id:botTeamIdSchema,group_id:z.string().uuid(),state:z.enum(['active','archived']),project_archive:z.number().nullable()});
const sha=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex');
type WorkRow=z.infer<typeof workRow>;
type RequirementRow=z.infer<typeof requirementRow>;
type IntentAttachment={name:string;mime:string;digest:string;bytes:number;access?:BotRequirementAttachment['access']};
type InputAttachment={kind:'upload';identity:IntentAttachment;bytes:Buffer}|{kind:'retained';identity:IntentAttachment;attachment:BotRequirementAttachment};
type NormalizedRequirement={title:string;workTypeId:BotRequirementInput['workTypeId'];markdown:string;body:Buffer;acceptanceCriteria:BotRequirementInput['acceptanceCriteria'];attachments:InputAttachment[];digest:string};
const identity=(attachment:BotRequirementAttachment):IntentAttachment=>({name:attachment.name,mime:attachment.mime,digest:attachment.content.digest,bytes:attachment.content.bytes,
  ...(attachment.access?{access:attachment.access}:{})});
const requirementDigest=(title:string,workTypeId:BotRequirementInput['workTypeId'],bodyDigest:string,attachments:readonly IntentAttachment[],acceptanceCriteria:BotRequirementInput['acceptanceCriteria'])=>
  // Empty legacy drafts keep their DEV-02 digest; meaningful criteria become
  // part of the exact confirmation. Old drafts are readable, not launchable.
  botCanonicalDigest({title,workTypeId,bodyDigest,attachments,...(acceptanceCriteria.length?{acceptanceCriteria}:{})});
export const workOriginId=(origin:BotWorkSource)=>origin.kind==='group'?origin.groupId:origin.taskId;
const workOwner=(id:BotWorkId,projectId:string):BotContentOwner=>({kind:'work',id,projectId});
const source=(row:WorkRow):BotWorkSource=>row.entry_kind==='group'?{kind:'group',groupId:row.origin_id}:{kind:'task',taskId:row.origin_id};

type PreparationOrigin={
  source:{taskId:string;runId:string;turnId:string;bindingId:string;memberId:string;memberRevisionId:string};
  materials:readonly {versionId:string;digest:string}[];
};
export class BotWorkService {
  readonly content:BotContentStore;
  readonly clock:BotLaunchClock;
  private preparation?:{
    transaction<T>(fn:()=>T):T;
    retire(work:ReturnType<BotWorkService['getWork']>,reason:'requirement-changed'|'draft-cancelled'|'requirement-confirmed'):void;
  };
  attachPreparation(preparation:NonNullable<BotWorkService['preparation']>){this.preparation=preparation;}
  private draftTransaction<T>(fn:()=>T):T{
    // Delay M14 events until the revision, admissions and Work ledger commit.
    return this.preparation?this.preparation.transaction(fn):this.sqlite.transaction(fn).immediate();
  }
  constructor(readonly sqlite:Database.Database,root:string,private readonly d:{now?:()=>number;monotonic?:()=>number;assertProjectWritable?:(projectId:string)=>void}={}){
    this.content=new BotContentStore(sqlite,root,d.now);this.clock=new BotLaunchClock(sqlite,d.now,d.monotonic);
  }
  private time(){
    const t=(this.d.now??Date.now)();if(!Number.isSafeInteger(t)||t<0)throw new Error('无法核实 Work 保存时间');return t;
  }
  private team(scope:{projectId:string;teamId:BotWorkScope['teamId']},writable=false){
    const raw=this.sqlite.prepare('SELECT t.id,t.group_id,t.state,p.archived_at AS project_archive FROM bot_teams t JOIN projects p ON p.id=t.project_id WHERE p.id=? AND t.id=?').get(scope.projectId,scope.teamId);
    if(!raw)throw new Error('Work 团队或项目归属不符');
    const team=teamRow.parse(raw);
    if(writable){
      if(team.state!=='active'||team.project_archive!==null)throw new Error('已归档项目或团队不可变更工作');
      this.d.assertProjectWritable?.(scope.projectId);
    }
    return team;
  }
  private checkOrigin(scope:Pick<BotWorkOriginScope,'projectId'|'teamId'|'origin'>,writable=false){
    const team=this.team(scope,writable);
    if(scope.origin.kind==='group'){
      if(team.group_id!==scope.origin.groupId)throw new Error('长期群来源不符');
      return null;
    }
    const raw=this.sqlite.prepare('SELECT t.id,t.project_id,t.dir_id,t.cwd,t.archived_at,a.archived_at AS agent_archive FROM tasks t JOIN agent_tasks a ON a.task_id=t.id WHERE t.id=? AND t.project_id=?').get(scope.origin.taskId,scope.projectId);
    if(!raw)throw new Error('原 Agent 任务不存在或项目归属不符');
    const task=sourceTaskRow.parse(raw);
    if(writable&&(task.archived_at!==null||task.agent_archive!==null))throw new Error('原任务已归档');
    return task;
  }
  // Directory IDs refer to actual registered project records, not caller paths.
  // Historical Work keeps the selected ID even when the user changes directories.
  private checkDirectory(projectId:string,dirId:string|null){
    if(dirId!==null&&!this.sqlite.prepare('SELECT 1 FROM project_dirs WHERE id=? AND project_id=?').get(dirId,projectId))
      throw new Error('工作目录不属于当前项目');
  }
  private row(scope:BotWorkScope):WorkRow{
    this.team(scope);
    const raw=this.sqlite.prepare('SELECT * FROM bot_works WHERE id=? AND project_id=? AND team_id=?').get(scope.workId,scope.projectId,scope.teamId);
    if(!raw)throw new Error('Work 不存在或作用域不符');return workRow.parse(raw);
  }
  authorized(scope:BotWorkOriginScope,writable=false):WorkRow{
    const row=this.row(scope);
    if(row.entry_kind!==scope.origin.kind||row.origin_id!==workOriginId(scope.origin)||
      row.source_task_id!==(scope.origin.kind==='task'?scope.origin.taskId:null))throw new Error('Work 原入口身份不符');
    const task=this.checkOrigin(scope,writable);
    if(writable){
      this.checkDirectory(scope.projectId,row.directory_id);
      if(task&&task.dir_id!==row.directory_id)throw new Error('原任务目录选择已变化');
    }
    return row;
  }
  private revision(row:WorkRow,id:BotRequirementRevisionId){
    const raw=this.sqlite.prepare('SELECT * FROM bot_requirement_revisions WHERE work_id=? AND id=?').get(row.id,id);
    if(!raw)throw new Error('需求修订不存在或不属于该 Work');
    const rev=requirementRow.parse(raw),stored=botRequirementStoredSchema.parse(JSON.parse(rev.content_json));
    if(stored.content.id!==rev.content_id)throw new Error('需求正文引用不符');
    const owner=workOwner(row.id,row.project_id),body=this.content.read(owner,'requirement',stored.content);
    const markdown=body.toString('utf8');
    if(!Buffer.from(markdown,'utf8').equals(body))throw new Error('需求正文编码不符');
    for(const a of stored.attachments)this.content.read(owner,'attachment',a.content);
    if(requirementDigest(stored.title,stored.workTypeId,stored.content.digest,stored.attachments.map(identity),stored.acceptanceCriteria)!==rev.digest)
      throw new Error('需求修订摘要不符');
    return {id:rev.id,number:rev.revision_no,savedAt:rev.saved_at,digest:rev.digest,title:stored.title,markdown,workTypeId:stored.workTypeId,acceptanceCriteria:stored.acceptanceCriteria,content:stored.content,attachments:stored.attachments};
  }
  // Host-internal access after its native actor/source verifier has bound the
  // scoped Work. Never exposed as an Agent or renderer mutation route.
  hostWork(scope:BotWorkScope){const row=this.row(scope);return {row,requirement:this.current(row),confirmation:this.confirmation(row),origin:source(row)};}
  current(row:WorkRow){
    if(!row.current_revision_id)throw new Error('Work 缺少有效需求版本');return this.revision(row,row.current_revision_id);
  }
  confirmation(row:WorkRow){
    if(!row.confirmation_id)return null;
    const c=confirmationRow.parse(this.sqlite.prepare('SELECT * FROM bot_work_confirmations WHERE id=? AND work_id=?').get(row.confirmation_id,row.id));
    if(c.requirement_revision_id!==row.current_revision_id)throw new Error('当前确认引用与需求版本不符');
    return {id:c.id,revisionId:c.requirement_revision_id,requirementDigest:c.requirement_digest,actorRef:c.actor_ref,confirmedAt:c.confirmed_at};
  }
  private view(row:WorkRow){
    const requirement=this.current(row),confirmation=this.confirmation(row);
    if((row.state==='confirmed'||row.state==='accepted')&&(!confirmation||confirmation.requirementDigest!==requirement.digest))
      throw new Error('Work 确认收据与需求版本不符');
    const run=z.object({id:botWorkRunIdSchema,state:z.string(),version:z.number().int(),ended_at:z.number().nullable()}).optional()
      .parse(this.sqlite.prepare('SELECT id,state,version,ended_at FROM bot_work_runs WHERE work_id=?').get(row.id));
    if((row.state==='accepted')!==Boolean(run))throw new Error('Work 受理账不一致');
    return {id:row.id,projectId:row.project_id,teamId:row.team_id,origin:source(row),directoryId:row.directory_id,
      state:row.state,createdAt:row.created_at,requirement,confirmation,run:run?{id:run.id,state:run.state,version:run.version,
        turnLimitBlock:run.ended_at===null?new BotBudgetService(this).turnLimitBlock(row.id,run.id):null,
        requiredMethodBlock:run.ended_at===null?requiredMethodBlock(this.sqlite,row.id,run.id):null}:null};
  }
  getWork(input:unknown){return this.view(this.authorized(checked(botWorkOriginScopeSchema,input)));}
  authorizeGroup(scope:{projectId:string;teamId:BotWorkScope['teamId'];groupId:string},writable=false){
    this.checkOrigin({...scope,origin:{kind:'group',groupId:scope.groupId}},writable);
  }
  listWorks(input:unknown){
    const d=checked(botWorkListSchema,input);
    this.team(d);if(d.origin)this.checkOrigin({projectId:d.projectId,teamId:d.teamId,origin:d.origin});
    const all=d.origin?this.sqlite.prepare('SELECT * FROM bot_works WHERE project_id=? AND team_id=? AND entry_kind=? AND origin_id=? ORDER BY created_at DESC,rowid DESC').all(d.projectId,d.teamId,d.origin.kind,workOriginId(d.origin)):
      this.sqlite.prepare('SELECT * FROM bot_works WHERE project_id=? AND team_id=? ORDER BY created_at DESC,rowid DESC').all(d.projectId,d.teamId);
    return z.array(workRow).parse(all).map(row=>this.view(row));
  }
  listRequirements(input:unknown){
    const row=this.authorized(checked(botWorkOriginScopeSchema,input));
    return z.array(requirementRow).parse(this.sqlite.prepare('SELECT * FROM bot_requirement_revisions WHERE work_id=? ORDER BY revision_no DESC').all(row.id)).map(rev=>this.revision(row,rev.id));
  }
  getRequirement(input:unknown){const d=checked(botRequirementRevisionLookupSchema,input);return this.revision(this.authorized(d),d.revisionId);}
  readAttachment(scope:BotWorkOriginScope,revisionId:BotRequirementRevisionId,attachmentId:string){
    const row=this.authorized(scope),rev=this.revision(row,revisionId),a=rev.attachments.find(a=>!a.access&&a.content.id===attachmentId);
    if(!a)throw new Error('附件不属于指定需求版本');
    return {name:a.name,mime:a.mime,bytes:this.content.read(workOwner(row.id,row.project_id),'attachment',a.content)};
  }
  /** The main process consumes only this user's currently confirmed recipe. */
  readConfirmedVerificationManifest(scope:BotWorkOriginScope){
    const row=this.authorized(scope),confirmation=this.confirmation(row);
    if(!confirmation||!['confirmed','accepted'].includes(row.state))return null;
    const current=this.current(row),manifests=current.attachments.filter(a=>a.access==='verification-recipe');
    if(!manifests.length)return null;
    const [manifest]=manifests;
    if(manifests.length!==1||confirmation.requirementDigest!==current.digest||manifest.content.bytes>512*1024||manifest.mime!=='application/json')
      throw Error('当前确认稿的验证配方文件不符');
    return {confirmationId:confirmation.id,requirementDigest:current.digest,content:manifest.content,
      bytes:this.content.read(workOwner(row.id,row.project_id),'attachment',manifest.content)};
  }
  attachmentPreviewSource(input:unknown){
    const d=checked(botRequirementAttachmentLookupSchema,input);
    const metadata=()=>{
      const row=this.authorized(d),team=this.team(d),task=this.checkOrigin(d);
      if(team.state!=='active'||team.project_archive!==null||task&&(task.archived_at!==null||task.agent_archive!==null))
        throw Error('原附件的项目、团队或入口任务已撤权或归档');
      const rev=requirementRow.parse(this.sqlite.prepare('SELECT * FROM bot_requirement_revisions WHERE work_id=? AND id=?').get(row.id,d.revisionId));
      const stored=botRequirementStoredSchema.parse(JSON.parse(rev.content_json));
      if(stored.content.id!==rev.content_id||requirementDigest(stored.title,stored.workTypeId,stored.content.digest,stored.attachments.map(identity),stored.acceptanceCriteria)!==rev.digest)
        throw Error('原需求修订摘要不符');
      const attachment=stored.attachments.find(a=>a.content.id===d.attachmentId);
      if(!attachment)throw Error('附件不属于指定需求版本');
      const owner=workOwner(row.id,row.project_id),location=this.content.attachmentLocation(owner,attachment.content);
      return {attachment,location,revisionDigest:rev.digest,owner};
    };
    const original=metadata(),a=original.attachment;
    const identityOfOriginal=()=>{
      const stat=lstatSync(join(original.location.root,original.location.relativePath),{bigint:true});
      if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1n||stat.size!==BigInt(a.content.bytes))
        throw Error('原封存附件物理身份或长度已变化');
      return [stat.dev,stat.ino,stat.size,stat.mtimeNs,stat.ctimeNs].map(String).join(':');
    };
    const originalIdentity=identityOfOriginal();
    // The immutable object itself is checked before issuing the private
    // single-document lease; subsequent reads bind its original hash.
    this.content.read(original.owner,'attachment',a.content);
    if(identityOfOriginal()!==originalIdentity)throw Error('读取期间原封存附件已变化');
    return {...original.location,name:a.name,mimeType:a.mime,hash:a.content.digest,bytes:a.content.bytes,
      scope:d.origin.kind==='task'?{kind:'task' as const,taskId:d.origin.taskId}:{kind:'project' as const,projectId:d.projectId},
      authorize:()=>{const fresh=metadata();
        if(fresh.revisionDigest!==original.revisionDigest||botCanonicalDigest(fresh.attachment)!==botCanonicalDigest(a)||
           fresh.location.root!==original.location.root||fresh.location.relativePath!==original.location.relativePath||
           identityOfOriginal()!==originalIdentity)
          throw Error('原附件版本或归属已变化，请重新核对');
      }};
  }

  private normalize(req:BotRequirementInput,row?:WorkRow):NormalizedRequirement{
    if(req.workTypeId!==null&&!this.sqlite.prepare('SELECT 1 FROM bot_work_types WHERE id=?').get(req.workTypeId))throw new Error('工作类型不存在');
    const body=Buffer.from(req.markdown,'utf8');
    if(body.length>2*1024*1024||body.toString('utf8')!==req.markdown)throw new Error('需求正文长度或 UTF-8 编码无效');
    const past=row?z.array(requirementRow).parse(this.sqlite.prepare('SELECT * FROM bot_requirement_revisions WHERE work_id=?').all(row.id)).flatMap(r=>botRequirementStoredSchema.parse(JSON.parse(r.content_json)).attachments):[];
    const attachments:InputAttachment[]=req.attachments.map(a=>{
      if(a.kind==='upload'){
        const bytes=Buffer.from(a.base64,'base64');
        if(!bytes.length||bytes.length>BOT_REQUIREMENT_ATTACHMENT_LIMIT||bytes.toString('base64')!==a.base64)throw new Error('附件字节长度或编码无效');
        return {kind:'upload',bytes,identity:{name:a.name,mime:a.mime,digest:sha(bytes),bytes:bytes.length,...(a.access?{access:a.access}:{})}};
      }
      if(!row||!past.some(old=>botCanonicalDigest(old)===botCanonicalDigest(a.attachment)))throw new Error('保留附件不属于该 Work 的历史修订');
      this.content.read(workOwner(row.id,row.project_id),'attachment',a.attachment.content);
      return {kind:'retained',attachment:a.attachment,identity:identity(a.attachment)};
    });
    if(attachments.reduce((sum,a)=>sum+a.identity.bytes,0)>80*1024*1024)throw new Error('本次需求附件总量超过 80 MB');
    const manifests=attachments.filter(a=>a.identity.access==='verification-recipe');
    if(manifests.length>1||manifests.some(a=>a.identity.mime!=='application/json'||a.identity.bytes>512*1024))
      throw Error('每份需求最多选一份 512 KiB 内的验证配方 JSON');
    const ordinary=new Set(attachments.filter(a=>!a.identity.access).map(a=>a.identity.digest));
    if(attachments.some(a=>a.identity.access&&ordinary.has(a.identity.digest)))throw Error('相同附件内容不能同时作为普通资料和独立验证材料');
    if(new Set(attachments.map(a=>botCanonicalDigest(a.identity))).size!==attachments.length)throw new Error('需求附件重复');
    return {title:req.title,workTypeId:req.workTypeId,markdown:req.markdown,body,acceptanceCriteria:req.acceptanceCriteria,attachments,digest:requirementDigest(req.title,req.workTypeId,sha(body),attachments.map(a=>a.identity),req.acceptanceCriteria)};
  }
  private prepareRequirement(owner:BotContentOwner,req:NormalizedRequirement){
    const operations:PreparedBotContent[]=[];
    try{
      const body=this.content.prepare(owner,[{kind:'requirement',bytes:req.body}]);operations.push(body);
      const attachments:BotRequirementAttachment[]=req.attachments.map(a=>{
        if(a.kind==='retained')return a.attachment;
        const prepared=this.content.prepare(owner,[{kind:'attachment',bytes:a.bytes}]);operations.push(prepared);
        return {name:a.identity.name,mime:a.identity.mime,content:prepared.objects[0].ref,...(a.identity.access?{access:a.identity.access}:{})};
      });
      const stored=botRequirementStoredSchema.parse({title:req.title,workTypeId:req.workTypeId,acceptanceCriteria:req.acceptanceCriteria,content:body.objects[0].ref,attachments});
      return {operations,stored};
    }catch(error){for(const op of operations)this.content.abort(op.operationId);throw error;}
  }
  private insertRequirement(id:BotWorkId,n:number,stored:BotRequirementStored,digest:string,time:number){
    const rev=botRequirementRevisionIdSchema.parse(randomUUID());
    this.sqlite.prepare('INSERT INTO bot_requirement_revisions(id,work_id,revision_no,saved_at,content_id,content_json,digest) VALUES(?,?,?,?,?,?,?)')
      .run(rev,id,n,time,stored.content.id,JSON.stringify(stored),digest);
    return rev;
  }
  createDraft(input:unknown,onInsert?:(workId:BotWorkId,revisionId:BotRequirementRevisionId)=>void){
    const d=checked(botCreateWorkSchema,input);
    // Only an explicit new-work action reaches this method; normal chat does not.
    this.checkOrigin(d);const req=this.normalize(d.requirement),originId=workOriginId(d.origin);
    const createDigest=botCanonicalDigest({projectId:d.projectId,teamId:d.teamId,origin:d.origin,directoryId:d.directoryId,requirementDigest:req.digest});
    const original=()=>{
      const raw=this.sqlite.prepare('SELECT * FROM bot_works WHERE entry_kind=? AND origin_id=? AND create_request_id=?').get(d.origin.kind,originId,d.clientRequestId);
      if(!raw)return null;
      const row=workRow.parse(raw);
      if(row.project_id!==d.projectId||row.team_id!==d.teamId||row.create_intent_digest!==createDigest)throw new Error('原新建请求键已用于其他意图');
      return row;
    };
    const existing=original();if(existing)return this.view(existing);
    const verify=()=>{
      const task=this.checkOrigin(d,true);this.checkDirectory(d.projectId,d.directoryId);
      if(task&&task.dir_id!==d.directoryId)throw new Error('原任务工作目录不符');
      if(task&&(this.sqlite.prepare('SELECT parent_task_id FROM agent_tasks WHERE task_id=?').pluck().get(task.id)!==null||this.sqlite.prepare('SELECT 1 FROM bot_work_actor_bindings WHERE task_id=?').get(task.id)))throw new Error('原任务已是委派或受管成员，不能另建 Work 夺取其身份');
      if(task&&this.sqlite.prepare("SELECT 1 FROM bot_works WHERE source_task_id=? AND state<>'cancelled'").get(task.id))throw new Error('原任务已有团队工作');
    };
    verify();
    const id=botWorkIdSchema.parse(randomUUID()),prepared=this.prepareRequirement(workOwner(id,d.projectId),req);
    try{
      const row=this.sqlite.transaction(()=>{
        const prior=original();if(prior)return prior;
        verify();const time=this.time();
        this.sqlite.prepare('INSERT INTO bot_works(id,project_id,team_id,entry_kind,origin_id,source_task_id,directory_id,create_request_id,create_intent_digest,state,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
          .run(id,d.projectId,d.teamId,d.origin.kind,originId,d.origin.kind==='task'?d.origin.taskId:null,d.directoryId,d.clientRequestId,createDigest,'draft',time);
        for(const op of prepared.operations)this.content.register(op);
        const rev=this.insertRequirement(id,1,prepared.stored,req.digest,time);
        this.sqlite.prepare('UPDATE bot_works SET current_revision_id=? WHERE id=?').run(rev,id);
        workEvent(this.sqlite,id,null,'draft-created','local-user',d.clientRequestId,{revisionId:rev,digest:req.digest,origin:d.origin},time);
        onInsert?.(id,rev);
        return this.row({projectId:d.projectId,teamId:d.teamId,workId:id});
      }).immediate();
      return this.view(row);
    }finally{for(const op of prepared.operations)this.content.abort(op.operationId);}
  }
  reviseRequirement(input:unknown){return this.reviseDraft(input);}
  // A manager may offer a revision. Only the existing local-user route confirms it.
  revisePreparation(input:unknown,verify:()=>PreparationOrigin){return this.reviseDraft(input,verify);}
  private reviseDraft(input:unknown,manager?:()=>PreparationOrigin){
    const d=checked(botReviseRequirementSchema,input),row=this.authorized(d,true);
    const verify=()=>{
      const fresh=this.authorized(d,true);
      if(!['draft','confirmed'].includes(fresh.state))throw new Error('此工作不允许直接修订需求');
      if(manager&&(fresh.state!=='draft'||fresh.confirmation_id))throw Error('已确认需求不能由负责人改写');
      if(fresh.current_revision_id!==d.expectedRevisionId)throw new Error('需求版本已变化');
      return fresh;
    };
    verify();const old=this.current(row),req=this.normalize(d.requirement,row);
    if(old.digest===req.digest)return this.view(row);
    const prepared=this.prepareRequirement(workOwner(row.id,row.project_id),req);
    try{
      return this.draftTransaction(()=>{
        const fresh=verify();const time=this.time(),before=this.current(fresh);
        const preparation=manager?.();
        this.preparation?.retire(this.view(fresh),'requirement-changed');
        for(const op of prepared.operations)this.content.register(op);
        const revisionId=this.insertRequirement(row.id,before.number+1,prepared.stored,req.digest,time);
        this.sqlite.prepare("UPDATE bot_works SET current_revision_id=?,state='draft',confirmation_id=NULL WHERE id=?").run(revisionId,row.id);
        rejectPendingWork(this.sqlite,row.id,'requirement-changed',this.clock.sample());
        workEvent(this.sqlite,row.id,null,'requirement-revised',preparation?'host':'local-user',revisionId,{previousRevisionId:before.id,previousConfirmationId:fresh.confirmation_id,digest:req.digest,...(preparation?{preparation}:{})},time);
        return this.view(this.row(d));
      });
    }finally{for(const op of prepared.operations)this.content.abort(op.operationId);}
  }
  private changeRow(row:WorkRow){
    const run=z.object({id:botWorkRunIdSchema,state:botWorkRunStateSchema,version:z.number().int().positive(),current_plan_revision_id:botPlanRevisionIdSchema,ended_at:z.number().int().nullable()}).parse(
      this.sqlite.prepare('SELECT id,state,version,current_plan_revision_id,ended_at FROM bot_work_runs WHERE work_id=? AND project_id=? AND team_id=?').get(row.id,row.project_id,row.team_id));
    if(row.state!=='accepted'||run.ended_at!==null||['delivered','cancelled','failed'].includes(run.state))throw new Error('此正式 Work 已终结或不可修改需求');
    if(this.sqlite.prepare("SELECT 1 FROM bot_work_decisions WHERE work_run_id=? AND action='cancel'").get(run.id))throw new Error('原取消正在收尾，不能变更需求');
    return run;
  }
  private proposal(row:WorkRow,key:string){
    const raw=this.sqlite.prepare("SELECT work_run_id,payload_json,persisted_at FROM bot_work_events WHERE work_id=? AND kind='requirement-change-proposed' AND causation_id=?").get(row.id,key) as {work_run_id:string;payload_json:string;persisted_at:number}|undefined;
    if(!raw)return null;
    const p=changeProposal.parse(JSON.parse(raw.payload_json)),candidate=this.revision(row,p.candidateRevisionId);
    if(candidate.digest!==p.candidateDigest)throw new Error('原候选需求摘要不符');
    const result=this.sqlite.prepare("SELECT payload_json,persisted_at FROM bot_work_events WHERE work_id=? AND work_run_id=? AND kind='requirement-change-settled' AND causation_id=?").get(row.id,raw.work_run_id,key) as {payload_json:string;persisted_at:number}|undefined;
    const settled=result?changeSettlement.parse(JSON.parse(result.payload_json)):null;
    if(settled&&(settled.candidateRevisionId!==p.candidateRevisionId||settled.candidateDigest!==p.candidateDigest))throw new Error('原变更处置记录与候选版本不符');
    return {clientRequestId:key,workRunId:raw.work_run_id,...p,candidate,createdAt:raw.persisted_at,settledAt:result?.persisted_at??null,
      state:settled?.decision==='confirm'?'confirmed' as const:settled?.decision==='reject'?'rejected' as const:'pending' as const,confirmationId:settled?.confirmationId??null};
  }
  private pendingChange(row:WorkRow){
    const raw=this.sqlite.prepare(`SELECT p.causation_id FROM bot_work_events p
      WHERE p.work_id=? AND p.kind='requirement-change-proposed' AND NOT EXISTS(
        SELECT 1 FROM bot_work_events q WHERE q.work_id=p.work_id AND q.work_run_id=p.work_run_id AND q.causation_id=p.causation_id AND q.kind='requirement-change-settled')
      ORDER BY p.seq DESC LIMIT 1`).get(row.id) as {causation_id:string}|undefined;
    return raw?this.proposal(row,raw.causation_id):null;
  }
  pendingAcceptedRequirementChange(input:unknown){return this.pendingChange(this.authorized(checked(botWorkOriginScopeSchema,input)));}
  hasPendingAcceptedChange(scope:BotWorkScope){return !!this.pendingChange(this.row(scope));}
  // Explicit user revision is a new effective requirement within the same
  // accepted Work. Original launch/snapshot/receipt stay immutable.
  proposeAcceptedRequirementChange(input:unknown){
    const d=checked(botProposeAcceptedChangeSchema,input),row=this.authorized(d,true),req=this.normalize(d.requirement,row);
    const intentDigest=botCanonicalDigest({workId:d.workId,expectedRevisionId:d.expectedRevisionId,expectedRunVersion:d.expectedRunVersion,requirementDigest:req.digest});
    const original=()=>{const old=this.proposal(row,d.clientRequestId);if(old&&old.intentDigest!==intentDigest)throw new Error('原需求变更键已用于其他意图');return old;};
    const prior=original();if(prior)return prior;
    const verify=()=>{
      const fresh=this.authorized(d,true),run=this.changeRow(fresh);
      if(fresh.current_revision_id!==d.expectedRevisionId||run.version!==d.expectedRunVersion||!fresh.confirmation_id||this.pendingChange(fresh))throw new Error('原运行/需求版本已变化或存在待确认变更');
      if(this.current(fresh).digest===req.digest)throw new Error('需求未变化，无需提出新版本');
      return {fresh,run};
    };
    verify();const prepared=this.prepareRequirement(workOwner(row.id,row.project_id),req);
    try{
      return this.sqlite.transaction(()=>{
        const old=original();if(old)return old;
        const {fresh,run}=verify(),time=this.time(),n=Number(this.sqlite.prepare('SELECT COALESCE(MAX(revision_no),0) FROM bot_requirement_revisions WHERE work_id=?').pluck().get(row.id))+1;
        for(const op of prepared.operations)this.content.register(op);
        const candidateRevisionId=this.insertRequirement(row.id,n,prepared.stored,req.digest,time);
        if(this.sqlite.prepare("UPDATE bot_work_runs SET state='paused',version=version+1 WHERE id=? AND version=? AND ended_at IS NULL").run(run.id,run.version).changes!==1)throw new Error('工作变更暂停竞争');
        const event=changeProposal.parse({intentDigest,baseRevisionId:fresh.current_revision_id,baseConfirmationId:fresh.confirmation_id,candidateRevisionId,candidateDigest:req.digest,priorRunState:run.state,proposalVersion:run.version+1});
        workEvent(this.sqlite,row.id,run.id,'requirement-change-proposed','local-user',d.clientRequestId,event,time);
        return this.proposal(row,d.clientRequestId)!;
      }).immediate();
    }finally{for(const op of prepared.operations)this.content.abort(op.operationId);}
  }
  decideAcceptedRequirementChange(input:unknown){
    const d=checked(botDecideAcceptedChangeSchema,input);
    return this.sqlite.transaction(()=>{
      const row=this.authorized(d,true),p=this.proposal(row,d.clientRequestId);
      if(!p||p.candidateRevisionId!==d.candidateRevisionId||p.candidateDigest!==d.candidateDigest)throw new Error('原候选需求版本或摘要不符');
      if(p.state!=='pending'){
        if((d.decision==='confirm'&&p.state==='confirmed')||(d.decision==='reject'&&p.state==='rejected'))return p;
        throw new Error('原需求变更已终结，不能改写决定');
      }
      const run=this.changeRow(row);
      if(run.id!==p.workRunId||run.state!=='paused'||row.current_revision_id!==p.baseRevisionId||row.confirmation_id!==p.baseConfirmationId||this.pendingChange(row)?.clientRequestId!==p.clientRequestId)
        throw new Error('原需求变更的运行或确认版本已变化');
      let confirmationId:null|z.infer<typeof botConfirmationIdSchema>=null;
      const time=this.time();
      if(d.decision==='confirm'){
        if(!p.candidate.acceptanceCriteria.length)throw new Error('新需求须包含明确可判验收条件');
        if(p.priorRunState==='unknown'||this.sqlite.prepare("SELECT 1 FROM bot_admissions WHERE work_id=? AND state IN ('claimed','unknown')").get(row.id)||
          this.sqlite.prepare("SELECT 1 FROM bot_execution_attempts WHERE work_run_id=? AND (settled_at IS NULL OR state='unknown')").get(run.id)||
          this.sqlite.prepare("SELECT 1 FROM bot_plan_nodes WHERE work_run_id=? AND plan_revision_id=? AND state IN ('claimed','in-flight','unknown')").get(run.id,run.current_plan_revision_id))
          throw new Error('原执行、待核回执或成员资源尚未安全收尾；保留候选但不改变当前需求');
        confirmationId=botConfirmationIdSchema.parse(randomUUID());
        this.sqlite.prepare('INSERT INTO bot_work_confirmations(id,work_id,requirement_revision_id,requirement_digest,actor_ref,confirmed_at) VALUES(?,?,?,?,?,?)')
          .run(confirmationId,row.id,p.candidateRevisionId,p.candidateDigest,'local-user',time);
        if(this.sqlite.prepare("UPDATE bot_works SET current_revision_id=?,confirmation_id=? WHERE id=? AND state='accepted' AND current_revision_id=?")
          .run(p.candidateRevisionId,confirmationId,row.id,p.baseRevisionId).changes!==1)throw new Error('原工作需求指针竞争');
      }
      const nextState=d.decision==='confirm'?'awaiting-continue':(['running','waiting','needs-user'].includes(p.priorRunState)?'awaiting-continue':p.priorRunState);
      if(this.sqlite.prepare('UPDATE bot_work_runs SET state=?,version=version+1 WHERE id=? AND state=\'paused\' AND version=?').run(nextState,run.id,run.version).changes!==1)
        throw new Error('需求确认与运行处置竞争');
      workEvent(this.sqlite,row.id,run.id,'requirement-change-settled','local-user',p.clientRequestId,changeSettlement.parse({decision:d.decision,candidateRevisionId:p.candidateRevisionId,candidateDigest:p.candidateDigest,confirmationId}),time);
      return this.proposal(row,p.clientRequestId)!;
    }).immediate();
  }
  isCurrentAcceptedChange(scope:BotWorkScope,runId:string){
    const row=this.row(scope);
    if(row.state!=='accepted'||!row.current_revision_id||!row.confirmation_id)return false;
    return !!this.sqlite.prepare(`SELECT 1 FROM bot_work_events WHERE work_id=? AND work_run_id=? AND kind='requirement-change-settled'
      AND json_extract(payload_json,'$.decision')='confirm' AND json_extract(payload_json,'$.candidateRevisionId')=? AND json_extract(payload_json,'$.confirmationId')=?`)
      .get(row.id,runId,row.current_revision_id,row.confirmation_id);
  }
  confirmedWorkTypeChange(scope:BotWorkScope,runId:string,previousConfirmationId:string,previousRevisionId:BotRequirementRevisionId){
    const row=this.row(scope),confirmation=this.confirmation(row);
    if(row.state!=='accepted'||!confirmation||confirmation.id===previousConfirmationId)return false;
    const proof=this.sqlite.prepare(`SELECT prior.requirement_digest FROM bot_work_events settled JOIN bot_work_events proposed
      ON proposed.work_id=settled.work_id AND proposed.work_run_id=settled.work_run_id AND proposed.causation_id=settled.causation_id
      JOIN bot_work_confirmations prior ON prior.work_id=settled.work_id AND prior.id=? AND prior.requirement_revision_id=? AND prior.actor_ref='local-user'
      WHERE settled.work_id=? AND settled.work_run_id=? AND settled.kind='requirement-change-settled' AND settled.authority='local-user'
      AND proposed.kind='requirement-change-proposed' AND proposed.authority='local-user' AND proposed.seq<settled.seq
      AND json_extract(proposed.payload_json,'$.baseRevisionId')=prior.requirement_revision_id
      AND json_extract(proposed.payload_json,'$.baseConfirmationId')=prior.id
      AND json_extract(proposed.payload_json,'$.candidateRevisionId')=? AND json_extract(proposed.payload_json,'$.candidateDigest')=?
      AND json_extract(settled.payload_json,'$.candidateRevisionId')=? AND json_extract(settled.payload_json,'$.candidateDigest')=?
      AND json_extract(settled.payload_json,'$.decision')='confirm' AND json_extract(settled.payload_json,'$.confirmationId')=?`)
      .pluck().get(previousConfirmationId,previousRevisionId,row.id,runId,confirmation.revisionId,confirmation.requirementDigest,
        confirmation.revisionId,confirmation.requirementDigest,confirmation.id);
    if(!proof)return false;
    const previous=this.revision(row,previousRevisionId),current=this.current(row);
    const material=(r:typeof current)=>({title:r.title,markdown:r.markdown,acceptanceCriteria:r.acceptanceCriteria,attachments:r.attachments});
    return previous.digest===proof&&current.digest===confirmation.requirementDigest&&current.workTypeId!==previous.workTypeId&&
      botCanonicalDigest(material(current))===botCanonicalDigest(material(previous))&&current.attachments.some(a=>a.access==='verification-recipe');
  }
  confirmRequirement(input:unknown){
    const d=checked(botConfirmRequirementSchema,input);
    return this.draftTransaction(()=>{
      const row=this.authorized(d,true),req=this.current(row);
      if(row.state==='cancelled'||req.id!==d.revisionId||req.digest!==d.contentDigest)throw new Error('不能确认取消、过时或摘要不符的需求稿');
      const prior=this.confirmation(row);
      if(prior){if(prior.requirementDigest!==req.digest)throw new Error('原确认摘要不符');return this.view(row);}
      if(row.state!=='draft')throw new Error('当前 Work 不允许确认');
      if(!req.acceptanceCriteria.length)throw new Error('确认稿须包含可判验收条件，请先完成需求澄清');
      this.preparation?.retire(this.view(row),'requirement-confirmed');
      const id=botConfirmationIdSchema.parse(randomUUID()),time=this.time();
      this.sqlite.prepare('INSERT INTO bot_work_confirmations(id,work_id,requirement_revision_id,requirement_digest,actor_ref,confirmed_at) VALUES(?,?,?,?,?,?)')
        .run(id,row.id,req.id,req.digest,'local-user',time);
      this.sqlite.prepare("UPDATE bot_works SET confirmation_id=?,state='confirmed' WHERE id=?").run(id,row.id);
      workEvent(this.sqlite,row.id,null,'requirement-confirmed','local-user',id,{revisionId:req.id,digest:req.digest},time);
      return this.view(this.row(d));
    });
  }
  cancelDraft(input:unknown){
    const d=checked(botCancelWorkSchema,input);
    return this.draftTransaction(()=>{
      const row=this.authorized(d);
      if(row.current_revision_id!==d.expectedRevisionId)throw new Error('取消所依据的需求已变化');
      if(row.state==='cancelled')return this.view(row);
      if(row.state==='accepted')throw new Error('已受理工作须走运行停止，不可取消草案');
      this.preparation?.retire(this.view(row),'draft-cancelled');
      this.sqlite.prepare("UPDATE bot_works SET state='cancelled' WHERE id=?").run(row.id);
      const sample=this.clock.sample();rejectPendingWork(this.sqlite,row.id,'draft-cancelled',sample);
      workEvent(this.sqlite,row.id,null,'draft-cancelled','local-user',d.expectedRevisionId,{revisionId:row.current_revision_id},sample.time);
      return this.view(this.row(d));
    });
  }
  // Internal host-only launch preparation input. Requires the actual source,
  // active project and exact immutable confirmation bytes before any admission.
  confirmedForLaunch(scope:BotWorkOriginScope){
    const row=this.authorized(scope,true);
    if(row.state!=='confirmed')throw new Error('工作尚未以当前需求稿明确确认或已受理');
    const requirement=this.current(row),confirmation=this.confirmation(row);
    if(!confirmation||confirmation.revisionId!==requirement.id||confirmation.requirementDigest!==requirement.digest)throw new Error('需求确认收据不符');
    const originalTask=scope.origin.kind==='task'?this.checkOrigin(scope,true):null;
    const directory=row.directory_id?z.object({id:botReferenceIdSchema,path:z.string().min(1)}).parse(this.sqlite.prepare('SELECT id,path FROM project_dirs WHERE id=? AND project_id=?').get(row.directory_id,row.project_id)):null;
    return {workId:row.id,projectId:row.project_id,teamId:row.team_id,origin:source(row),directory,originalTask,requirement,confirmation};
  }
}
