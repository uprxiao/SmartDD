import {realpath,stat} from 'node:fs/promises';
import {isAbsolute,relative,resolve,sep} from 'node:path';
import {z} from 'zod';
import {botRequirementRevisionLookupSchema, type BotWorkScope} from '@shared/bot-work';
import {botPlanRunScopeSchema} from '@shared/bot-plan';
import {botGroupLookupSchema} from '@shared/bot-group';
import {botArtifactRefSchema,botAttemptIdSchema} from '@shared/bot-execution';
import {botDocumentLinks} from '@shared/bot-document-links';
import {parseMarkdownFileLink} from '@shared/t3-links/markdownLinks';
import type {FileScope} from '@shared/files';
import {isLocalPath,type SourceResolver} from '../files/roots';
import type {BotWorkService} from './work-service';
import type {BotGroupService} from './group-service';
import type {BotArtifactRepository} from './artifact-repository';
import type {BotAttemptService} from './attempt-service';
import type {BotPlanService} from './plan-service';
import type {IpcMainInvokeEvent} from 'electron';
import {createScopedRPCController} from '@shared/ipc/rpc';

const reference=z.discriminatedUnion('kind',[
  z.object({kind:z.literal('requirement'),scope:botRequirementRevisionLookupSchema}).strict(),
  z.object({kind:z.literal('group'),scope:botGroupLookupSchema,role:z.enum(['user','reply'])}).strict(),
  z.object({kind:z.literal('handoff'),scope:botPlanRunScopeSchema,attemptId:botAttemptIdSchema}).strict(),
  z.object({kind:z.literal('artifact'),scope:botPlanRunScopeSchema,ref:botArtifactRefSchema}).strict(),
]);
const request=z.object({document:reference,href:z.string().min(1).max(16*1024)}).strict();
export type BotDocumentReference=z.input<typeof reference>;
type Work=ReturnType<BotWorkService['hostWork']>;
type Origin={markdown:string;projectId:string;teamId:string;work:Work|null;taskId:string|null;historical:boolean;sealedArtifact:boolean;questionDirectory?:{id:string;path:string}|null};
const inside=(root:string,path:string)=>{const r=relative(root,path);return !r||!isAbsolute(r)&&r!=='..'&&!r.startsWith('..'+sep);};

/** Only links occurring in the exact stored body get an ordinary M14 route.
 * It never treats a live file tree as an immutable historical artifact. */
export class BotDocumentLinks {
  constructor(private readonly d:{works:BotWorkService;groups:BotGroupService;plans:BotPlanService;attempts:BotAttemptService;artifacts:BotArtifactRepository;roots:SourceResolver}){}
  private get db(){return this.d.works.sqlite;}
  private currentLead(work:Work){
    const rows=this.db.prepare('SELECT task_id FROM bot_work_actor_bindings WHERE work_id=? AND node_key IS NULL AND state=\'active\'').all(work.row.id) as {task_id:string}[];
    return rows.length===1?rows[0].task_id:null;
  }
  private run(scope:z.output<typeof botPlanRunScopeSchema>){
    const current=this.d.plans.hostRun(scope.workRunId);
    if(current.run.project_id!==scope.projectId||current.run.team_id!==scope.teamId||current.run.work_id!==scope.workId)throw Error('原 WorkRun 归属不符');
    return current;
  }
  private origin(doc:z.output<typeof reference>):Origin{
    const {projectId,teamId}=doc.scope;
    const project=this.db.prepare('SELECT p.archived_at,t.state FROM bot_teams t JOIN projects p ON p.id=t.project_id WHERE p.id=? AND t.id=?').get(projectId,teamId) as {archived_at:number|null;state:string}|undefined;
    if(!project||project.archived_at!==null||project.state!=='active')throw Error('原项目或团队已失效，不能打开当前文件/网页');
    if(doc.kind==='requirement'){
      const body=this.d.works.getRequirement(doc.scope),scope:BotWorkScope={projectId,teamId,workId:doc.scope.workId},work=this.d.works.hostWork(scope);
      return {markdown:body.markdown,projectId,teamId,work,taskId:work.row.source_task_id??this.currentLead(work),historical:body.id!==work.requirement.id,sealedArtifact:false};
    }
    if(doc.kind==='group'){
      const message=this.d.groups.receipt(doc.scope);
      if(!message||doc.role==='reply'&&!message.reply)throw Error('原群消息或实际回复不存在');
      if(message.kind==='question')return {markdown:doc.role==='user'?message.text:message.reply!.text,projectId,teamId,work:null,taskId:null,
        questionDirectory:this.d.groups.questionDirectory(doc.scope),historical:false,sealedArtifact:false};
      const work=message.workId?this.d.works.hostWork({projectId,teamId,workId:message.workId}):null;
      return {markdown:doc.role==='user'?message.text:message.reply!.text,projectId,teamId,work,
        taskId:message.taskId??work?.row.source_task_id??(work?this.currentLead(work):null),historical:false,sealedArtifact:false};
    }
    const run=this.run(doc.scope),work=run.work;
    if(doc.kind==='handoff'){
      const row=this.d.attempts.row(doc.attemptId),handoff=this.d.attempts.handoffForUser(run.run.id,row.id);
      const latest=this.d.attempts.listInternal(run.run.id).filter(a=>a.nodeKey===row.node_key).sort((a,b)=>b.ordinal-a.ordinal)[0];
      return {markdown:handoff.markdown,projectId,teamId,work,taskId:row.agent_task_id,historical:latest?.id!==row.id,sealedArtifact:false};
    }
    const artifact=this.d.artifacts.exact(run.run.id,doc.ref);
    return {markdown:artifact.markdown,projectId,teamId,work,taskId:artifact.source.taskId,historical:!artifact.current,sealedArtifact:true};
  }
  private task(origin:Origin){
    if(!origin.taskId)return null;
    const current=this.db.prepare('SELECT t.id,t.project_id,t.dir_id,t.cwd,t.archived_at,a.archived_at AS agent_archive FROM tasks t JOIN agent_tasks a ON a.task_id=t.id WHERE t.id=?').get(origin.taskId) as {id:string;project_id:string|null;dir_id:string|null;cwd:string;archived_at:number|null;agent_archive:string|null}|undefined;
    if(!current||current.project_id!==origin.projectId||current.archived_at!==null||current.agent_archive!==null)throw Error('原文件/网页所属任务已失效或项目归属不符');
    if(origin.work){
      const binding=this.db.prepare('SELECT work_id,state,node_key FROM bot_work_actor_bindings WHERE task_id=?').get(current.id) as {work_id:string;state:string;node_key:string|null}|undefined;
      if(binding?(binding.work_id!==origin.work.row.id||binding.state!=='active'):origin.work.row.source_task_id!==current.id)throw Error('原文件/网页实际任务不属于当前 Work 或已撤权');
      if((!binding||binding.node_key===null)&&current.dir_id!==origin.work.row.directory_id)throw Error('原负责人/入口任务的工作目录选择已变化');
    }
    return current;
  }
  async resolve(input:z.input<typeof request>){
    const value=request.parse(input),original=this.origin(value.document),href=value.href;
    if(/[\x00-\x1f\x7f]/.test(href)||!botDocumentLinks(original.markdown).has(href))throw Error('链接不是此精确原件中的有效目标');
    if(original.historical)throw Error('历史原件为只读；没有可证的历史关联文件/网页快照，不打开同名当前来源');
    const task=this.task(original),directoryId=original.work?.row.directory_id??original.questionDirectory?.id??null;
    if(/^https?:\/\//i.test(href)){
      const url=new URL(href);
      if(url.username||url.password)throw Error('网页链接不能包含账号或密码');
      if(!task)throw Error('当前草案/消息没有可核的项目浏览器 owner；等待原服务接线，不创建临时 Task 或 Run');
      return {kind:'web' as const,projectId:original.projectId,teamId:original.teamId,directoryId,taskId:task.id,url:url.href};
    }
    if(original.sealedArtifact)throw Error('封存成果原文已按精确版本显示；外部文件没有逐文件历史字节凭证，不以可变文件冒充成果版本');
    const parsed=parseMarkdownFileLink(href);
    let decoded:string;try{decoded=decodeURIComponent(href);}catch{throw Error('链接编码无效');}
    if(!parsed||parsed.path.includes('\0')||/^[/\\]{2}/.test(parsed.path)||parsed.path.startsWith('~/')||/:(?:0|-\d+)(?::|$)/.test(decoded)||/#L(?:0|-\d+)(?:\D|$)/i.test(decoded)||
      [parsed.line,parsed.column,parsed.endLine].some(n=>n!==undefined&&(!Number.isSafeInteger(n)||n<1)))throw Error('目标路径或行列无效');
    if(!task&&!directoryId)throw Error('原 Work/消息未登记可证的工作目录，不能借用其他项目根');
    const scope:FileScope=task?{kind:'task',taskId:task.id}:{kind:'project',projectId:original.projectId};
    const sources=this.d.roots.sources(scope);
    const root=sources.find(r=>r.projectId===original.projectId&&(task?r.kind==='task-cwd'&&r.id===task.id:r.kind==='project-directory'&&r.id===directoryId));
    if(!root||!isLocalPath(root.path))throw Error('原登记的本机项目或工作副本目录不可用');
    const actualRoot=await realpath(root.path);
    if(original.questionDirectory&&actualRoot!==original.questionDirectory.path)throw Error('原群问答目录已变化');
    if(!(await stat(actualRoot)).isDirectory())throw Error('原文件根不可用');
    const logical=resolve(root.path,parsed.path);
    if(!inside(root.path,logical)&&!inside(actualRoot,logical))throw Error('文件链接越出原工作目录');
    const actual=await realpath(logical);
    if(!inside(actualRoot,actual))throw Error('文件链接越出原工作目录（包括符号链接）');
    const info=await stat(actual);
    if(!info.isFile()&&!info.isDirectory())throw Error('链接不是可访问的普通文件或目录');
    // Re-check original body/authorization after the filesystem round trip.
    const fresh=this.origin(value.document),freshTask=this.task(fresh);
    if(fresh.historical||fresh.markdown!==original.markdown||fresh.work?.row.directory_id!==original.work?.row.directory_id||fresh.questionDirectory?.id!==original.questionDirectory?.id||fresh.questionDirectory?.path!==original.questionDirectory?.path||fresh.taskId!==original.taskId||
      freshTask?.cwd!==task?.cwd||!this.d.roots.sources(scope).some(r=>r.id===root.id&&r.kind===root.kind&&r.path===root.path&&r.projectId===root.projectId))
      throw Error('打开期间原件、目录或任务授权已变化');
    return {kind:'file' as const,projectId:original.projectId,teamId:original.teamId,directoryId,taskId:task?.id??null,scope,source:root,relativePath:relative(actualRoot,actual),
      directory:info.isDirectory(),line:parsed.line,column:parsed.column,endLine:parsed.endLine};
  }
}
export function createBotDocumentController(links:BotDocumentLinks,trusted:(event:IpcMainInvokeEvent)=>boolean){
  return createScopedRPCController({resolve:(event,input:z.input<typeof request>)=>{
    if(!trusted(event))throw Error('仅可信主界面可以打开原工作文档链接');
    return links.resolve(input);
  }});
}
