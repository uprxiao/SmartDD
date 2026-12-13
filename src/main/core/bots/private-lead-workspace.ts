import {accessSync,constants,lstatSync,mkdirSync,realpathSync} from 'node:fs';
import {basename,dirname,join} from 'node:path';
import {z} from 'zod';
import {botDigestSchema,botInstanceIdSchema,botInstanceRevisionIdSchema,botReferenceIdSchema} from '@shared/bot-config';
import {botWorkIdSchema,type BotWorkId} from '@shared/bot-work';
import type {AgentStore} from '../agent/agent-store';
import {directoryIdentity} from '../agent/directory-queue';
import {managedProjectSourceSchema} from '../agent/managed-work-boundary';
import {botCanonicalDigest} from './content-store';
import {workEvent} from './work-ledger';

export const documentWorkPolicyId='willyou-host-private-documents-v1';
export const leadMethodVersionSchema=z.object({capabilityId:botReferenceIdSchema,packageDigest:botDigestSchema}).strict();
export type LeadMethodVersion=z.infer<typeof leadMethodVersionSchema>;
const claimSchema=z.object({
  workId:botWorkIdSchema,taskId:z.string().uuid(),memberId:botInstanceIdSchema,revisionId:botInstanceRevisionIdSchema,
  path:z.string().min(1),identity:z.string().min(1),device:z.string(),inode:z.string(),
  methods:z.array(leadMethodVersionSchema).max(256),
  source:managedProjectSourceSchema.optional(),
}).strict();
type Owner=Pick<z.infer<typeof claimSchema>,'workId'|'taskId'|'memberId'|'revisionId'>;

/** A Work coordinator has one original private cwd from preparation
 * through the accepted Work. Canonical input and submissions remain in the
 * host content repository. A directory/event is not a native permission. */
export class BotPrivateLeadWorkspace{
  constructor(private readonly root:string,private readonly store:AgentStore,private readonly now:()=>number=Date.now){}
  private physical(path:string){
    const root=realpathSync(this.root),parent=lstatSync(root),p=realpathSync(path),s=lstatSync(p,{bigint:true});
    if(root!==this.root||!parent.isDirectory()||parent.isSymbolicLink()||(parent.mode&0o777)!==0o700||
      p!==path||dirname(p)!==root||!z.uuid().safeParse(basename(p)).success||
      !s.isDirectory()||s.isSymbolicLink()||(s.mode&0o777n)!==0o700n)throw Error('原负责人私有目录身份或权限不可核');
    accessSync(p,constants.R_OK|constants.W_OK|constants.X_OK);
    return {path:p,identity:directoryIdentity(p,[p]).identity,device:String(s.dev),inode:String(s.ino)};
  }
  private row(workId:BotWorkId,taskId?:string){
    const rows=taskId?this.store.sqlite.prepare(
      "SELECT id,causation_id,authority,payload_json FROM bot_work_events WHERE work_id=? AND kind='preparation-private-workspace-created' AND causation_id=?"
    ).all(workId,taskId):this.store.sqlite.prepare("SELECT id,causation_id,authority,payload_json FROM bot_work_events WHERE work_id=? AND kind='lead-private-workspace-created'").all(workId);
    if(rows.length>1)throw Error('原负责人私有目录身份冲突');
    return z.object({id:z.string().uuid(),causation_id:z.string(),authority:z.literal('host'),payload_json:z.string()}).optional().parse(rows[0]);
  }
  current(owner:Owner,specialist=false){
    const row=this.row(owner.workId,specialist?owner.taskId:undefined);if(!row)throw Error('原负责人私有目录记录不存在');
    const {claim,claimDigest}=z.object({claim:claimSchema,claimDigest:botDigestSchema}).strict().parse(JSON.parse(row.payload_json));
    if(claimDigest!==botCanonicalDigest(claim)||claim.workId!==owner.workId||claim.taskId!==owner.taskId||row.causation_id!==owner.taskId||
      claim.memberId!==owner.memberId||claim.revisionId!==owner.revisionId||claim.path!==join(this.root,owner.taskId)||
      new Set(claim.methods.map(m=>m.capabilityId)).size!==claim.methods.length)
      throw Error('原负责人工作归属、成员版本或资料合同不符');
    const p=this.physical(claim.path);
    if(p.identity!==claim.identity||p.device!==claim.device||p.inode!==claim.inode)throw Error('原负责人私有目录已被替换，保留原身份');
    return {...p,methods:claim.methods,source:claim.source,receipt:{id:row.id,digest:claimDigest}};
  }
  prepare(owner:Owner,methods:readonly LeadMethodVersion[],source?:z.infer<typeof managedProjectSourceSchema>,specialist=false){
    if(specialist&&source)throw Error('准备成员不能继承原任务的项目执行目录');
    if(!this.store.sqlite.inTransaction)throw Error('负责人目录和实际任务必须同事务登记');
    const existing=this.row(owner.workId,specialist?owner.taskId:undefined);
    if(existing){
      const current=this.current(owner,specialist);
      if(botCanonicalDigest(current.methods)!==botCanonicalDigest(methods)||botCanonicalDigest(current.source??null)!==botCanonicalDigest(source??null))
        throw Error('原准备方法版本或原任务目录身份已变化');
      return current;
    }
    if(!z.uuid().safeParse(owner.taskId).success)throw Error('负责人私有目录须绑定实际宿主任务 ID');
    mkdirSync(this.root,{recursive:true,mode:0o700});
    const directory=join(this.root,owner.taskId);
    // mkdir is exclusive; a prior unregistered/failed directory is never
    // silently adopted or cleaned as another Work's workspace.
    mkdirSync(directory,{mode:0o700});
    const p=this.physical(directory),claim=claimSchema.parse({...owner,...p,methods,...(source?{source}:{})});
    workEvent(this.store.sqlite,owner.workId,null,specialist?'preparation-private-workspace-created':'lead-private-workspace-created','host',owner.taskId,{claim,claimDigest:botCanonicalDigest(claim)},this.now());
    return this.current(owner,specialist);
  }
}
