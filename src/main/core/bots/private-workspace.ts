import {randomUUID} from 'node:crypto';
import {lstatSync,mkdirSync,realpathSync} from 'node:fs';
import {join,relative,isAbsolute} from 'node:path';
import {z} from 'zod';
import {botDigestSchema} from '@shared/bot-config';
import type {BotAttemptService,ExecutionAttemptRow} from './attempt-service';
import type {BotPlanService} from './plan-service';
import {botCanonicalDigest} from './content-store';
import {directoryIdentity} from '../agent/directory-queue';
import {workEvent} from './work-ledger';
import type {ManagedPrivateWorkspace} from '../agent/managed-work-boundary';
import {privateHostCarrierAccess} from './project-snapshot-inputs';

const saved=z.object({id:z.string().uuid(),work_run_id:z.string(),node_key:z.string(),member_id:z.string(),first_attempt_id:z.string(),current_attempt_id:z.string(),
  physical_path:z.string(),device:z.string(),inode:z.string(),identity_digest:botDigestSchema,created_at:z.number()});
/** Physical private work area, not a grant of native access. Canonical Work
 * versions remain in the sealed content repository and are only returned by
 * the exact current host input tools. No project/user files are copied or
 * linked into this directory. Native enforcement still has to prove the
 * exact current permitted root and actions. */
export class BotPrivateWorkspaceService{
  constructor(private readonly root:string,private readonly db:import('better-sqlite3').Database,private readonly attempts:BotAttemptService,private readonly plans:BotPlanService,private readonly now:()=>number=Date.now){}
  private physical(path:string):ManagedPrivateWorkspace{
    const root=realpathSync(this.root),p=realpathSync(path),rel=relative(root,p),s=lstatSync(p,{bigint:true});
    if(root!==this.root||(lstatSync(root).mode&0o077)||p!==path||!rel||rel.startsWith('..')||isAbsolute(rel)||!s.isDirectory()||s.isSymbolicLink()||(Number(s.mode)&0o077))throw Error('原私有工作根或物理身份不可核');
    return {path:p,identity:directoryIdentity(p,[p]).identity,device:String(s.dev),inode:String(s.ino)};
  }
  private original(attempt:ExecutionAttemptRow){
    return saved.optional().parse(this.db.prepare('SELECT * FROM bot_private_workspaces WHERE work_run_id=? AND node_key=? AND member_id=?').get(attempt.work_run_id,attempt.node_key,attempt.member_id));
  }
  private verified(row:z.infer<typeof saved>){
    const p=this.physical(row.physical_path);
    const drafts=join(p.path,'drafts'),s=lstatSync(drafts);
    if(p.device!==row.device||p.inode!==row.inode||botCanonicalDigest(p)!==row.identity_digest||!s.isDirectory()||s.isSymbolicLink()||(s.mode&0o077)||realpathSync(drafts)!==drafts)throw Error('原私有工作目录物理身份变化，保留原件并阻塞');
    return p;
  }
  prepare(row:ExecutionAttemptRow){
    const actual=this.attempts.row(row.id),{node,run}=this.plans.hostNode(row.work_run_id,row.node_key);
    if(actual.state!=='dispatching'||node.row.contract_digest!==row.contract_digest||!privateHostCarrierAccess(node.contract.task.access)||node.row.instance_id!==row.member_id)
      throw Error('原派发意图不是当前受管私有资料工作合同');
    const existing=this.original(row);
    if(existing){
      const path=this.verified(existing);
      if(existing.current_attempt_id===row.id)return path;
      const previous=row.previous_attempt_id?this.attempts.row(row.previous_attempt_id):null;
      if(!previous||existing.current_attempt_id!==previous.id||previous.settled_at===null||previous.member_id!==row.member_id)
        throw Error('原私有工作副本只能由安全收尾的同一实际成员返工复用');
      this.db.transaction(()=>{
        if(this.db.prepare('UPDATE bot_private_workspaces SET current_attempt_id=? WHERE id=? AND current_attempt_id=?').run(row.id,existing.id,previous.id).changes!==1)throw Error('原私有工作副本竞争');
        workEvent(this.db,run.work_id,run.id,'private-workspace-current-attempt','host',row.id,{workspaceId:existing.id,previousAttempt:previous.id,identity:botCanonicalDigest(path)},this.now());
      }).immediate();
      return path;
    }
    if(row.previous_attempt_id)throw Error('原返工缺同一实际私有工作副本，不另建替身');
    mkdirSync(this.root,{recursive:true,mode:0o700});
    if(realpathSync(this.root)!==this.root)throw Error('原私有工作区域不可核');
    const id=randomUUID(),directory=join(this.root,id);
    mkdirSync(directory,{mode:0o700});mkdirSync(join(directory,'drafts'),{mode:0o700});
    const path=this.physical(directory),digest=botCanonicalDigest(path);
    this.db.transaction(()=>{
      if(this.original(row)||this.attempts.row(row.id).state!=='dispatching')throw Error('原私有副本派发已变化');
      this.db.prepare('INSERT INTO bot_private_workspaces(id,work_run_id,node_key,member_id,first_attempt_id,current_attempt_id,physical_path,device,inode,identity_digest,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
        .run(id,run.id,row.node_key,row.member_id,row.id,row.id,path.path,path.device,path.inode,digest,this.now());
      workEvent(this.db,run.work_id,run.id,'private-workspace-prepared','host',row.id,{workspaceId:id,identity:digest,canonicalInput:'host-current-context-only'},this.now());
    }).immediate();
    return path;
  }
  current(row:ExecutionAttemptRow){
    const orig=this.original(row);if(!orig||orig.current_attempt_id!==row.id)throw Error('原私有工作副本不属于当前尝试');
    return this.verified(orig);
  }
}
