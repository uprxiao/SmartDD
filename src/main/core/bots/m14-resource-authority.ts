import { realpathSync } from 'node:fs';
import { z } from 'zod';
import { botDigestSchema,botReferenceIdSchema } from '@shared/bot-config';
import { botAdmissionProofSchema,botAdmissionDrainSchema,botAdmissionRequestSchema,type BotAdmissionRequest,type BotAdmissionProof,type BotAdmissionDrain } from '@shared/bot-admission';
import type { AgentStore } from '../agent/agent-store';
import { DirectoryQueue,directoryIdentity,overlappingIdentity } from '../agent/directory-queue';
import type { AdmissionResourceAuthority } from './admission-service';
import { botCanonicalDigest } from './content-store';
import { isProjectTextCandidateRegistration } from '../agent/host-artifact-workspace';
import type { BotProjectTextCandidateProofs } from './project-text-candidate-proofs';
const policyProofSchema=z.object({
  id:botReferenceIdSchema,digest:botDigestSchema,kind:botAdmissionProofSchema.shape.kind,
  // Exact physical root evidence from the runtime's verified ACL supplier.
  allowedIdentity:z.string().nullable(),immutableInputs:z.boolean(),
}).strict();
type Observed={projectId:string;cwd:string;projectRoots:string[];worktree:{workspaceId:string;path:string;repoRoot:string}|null};
export interface NativeResourcePolicy {
  inspect(input:BotAdmissionRequest,observed:Observed):{ready:true;proof:z.infer<typeof policyProofSchema>}|{ready:false;reason:string};
  drain(input:BotAdmissionRequest,proof:BotAdmissionProof,runId:string|null,receiptId:string):BotAdmissionDrain;
}
type ManualDirectory={taskId:string;projectId:string|null;initialCwd:string;currentCwdVerified:boolean};
/**
 * Uses M14's actual DirectoryQueue and registered physical roots. A native
 * ACL supplier must prove its effective permission boundary; a path hint,
 * model name or default provider cannot satisfy this adapter.
 */
export class M14BotResourceAuthority implements AdmissionResourceAuthority {
  constructor(private readonly store:AgentStore,private readonly queue:DirectoryQueue,private readonly policy:NativeResourcePolicy,
    private readonly terminals:()=>readonly ManualDirectory[]=()=>[],private readonly gitInputs?:(input:BotAdmissionRequest)=>string|null,
    private readonly candidateProofs?:BotProjectTextCandidateProofs){}
  private get db(){return this.store.sqlite;}
  private observed(input:BotAdmissionRequest):Observed{
    const task=z.object({project_id:botReferenceIdSchema,cwd:z.string().min(1)}).parse(this.db.prepare('SELECT project_id,cwd FROM tasks WHERE id=?').get(input.taskId));
    if(!this.db.prepare('SELECT 1 FROM projects WHERE id=? AND archived_at IS NULL').get(task.project_id))throw new Error('项目真实权限已关闭');
    const projectRoots=z.array(z.string()).parse(this.db.prepare('SELECT path FROM project_dirs WHERE project_id=?').pluck().all(task.project_id));
    const cwd=realpathSync(task.cwd),rows=z.array(z.object({workspace_id:botReferenceIdSchema,path:z.string(),repo_root:z.string(),state:z.string()})).parse(this.db.prepare(
      "SELECT workspace_id,path,repo_root,state FROM agent_workspaces WHERE (task_id=? OR child_task_id=?) AND kind='git_worktree' AND state<>'archived' ORDER BY rowid DESC").all(input.taskId,input.taskId));
    let worktree:Observed['worktree']=null;
    for(const w of rows){
      const raw={workspaceId:w.workspace_id,path:w.path,repoRoot:w.repo_root};
      if(isProjectTextCandidateRegistration(this.db,w.workspace_id)){
        const classification=this.candidateProofs?.classify(input,raw,cwd);
        if(classification?.kind!=='artifact')throw Error(classification?.kind==='unverified'?classification.reason:'原宿主候选缺独立完成证明，不能充当原生执行目录');
        // Its physical Git receipt is retained for artifact history and
        // cleanup; it is not the current native execution workspace.
        continue;
      }
      if(w.state==='ready'&&!worktree)worktree={workspaceId:w.workspace_id,path:realpathSync(w.path),repoRoot:realpathSync(w.repo_root)};
    }
    return {projectId:task.project_id,cwd,projectRoots,worktree};
  }
  private conflicts(input:BotAdmissionRequest,observed:Observed,identity:string){
    const active=z.array(z.object({task_id:z.string(),project_id:z.string().nullable(),cwd:z.string()})).parse(this.db.prepare(`SELECT DISTINCT r.task_id,t.project_id,t.cwd
      FROM capability_runs r JOIN tasks t ON t.id=r.task_id WHERE r.task_id<>? AND r.state IN ('preparing','prepared','active','stopping','orphaned') AND r.ended_at IS NULL`).all(input.taskId));
    for(const other of active){
      // A strictly private-document managed owner has no project-write
      // resource. Only already proved actual owner receipts can exempt it.
      const privateClaim=z.object({resource_proof_json:z.string(),resource_proof_digest:botDigestSchema,request_json:z.string()}).optional().parse(this.db.prepare("SELECT resource_proof_json,resource_proof_digest,request_json FROM bot_admissions WHERE task_id=? AND state='claimed'").get(other.task_id));
      if(privateClaim){
        const proof=botAdmissionProofSchema.parse(JSON.parse(privateClaim.resource_proof_json));
        if(botCanonicalDigest(proof)===privateClaim.resource_proof_digest&&['private-documents','proven-read'].includes(proof.kind)){
          try{const request=botAdmissionRequestSchema.parse(JSON.parse(privateClaim.request_json)),actual=this.evaluate(request,false);
            if(actual.ready&&botCanonicalDigest(actual.proof)===botCanonicalDigest(proof))continue;}
          catch{/* Unknown original owner is not exempt from a physical conflict. */}
        }
      }
      try{if(overlappingIdentity(identity,directoryIdentity(other.cwd,[other.cwd]).identity))return 'actual-other-native-owner';}
      catch{if(other.project_id===observed.projectId)return 'other-project-owner-path-unverified';}
    }
    for(const terminal of this.terminals()){
      if(terminal.taskId===input.taskId)continue;
      // Initial shell cwd isn't proof of current cwd; never kill an existing
      // user's shell. Same-project unknown shell location is conservative.
      if(!terminal.currentCwdVerified&&terminal.projectId===observed.projectId)return 'user-terminal-current-directory-unverified';
      try{if(overlappingIdentity(identity,directoryIdentity(terminal.initialCwd,[terminal.initialCwd]).identity))return 'user-terminal-resource-conflict';}
      catch{if(terminal.projectId===observed.projectId)return 'user-terminal-resource-unverified';}
    }
    const claims=z.array(z.object({resource_proof_json:z.string(),resource_proof_digest:botDigestSchema})).parse(this.db.prepare("SELECT resource_proof_json,resource_proof_digest FROM bot_admissions WHERE task_id<>? AND state IN ('claimed','unknown')").all(input.taskId));
    for(const row of claims){
      const proof=botAdmissionProofSchema.parse(JSON.parse(row.resource_proof_json));
      if(botCanonicalDigest(proof)!==row.resource_proof_digest)return 'other-managed-owner-unverified';
      if(proof.resourceIdentity&&['shared-write','isolated-worktree'].includes(proof.kind)&&overlappingIdentity(identity,proof.resourceIdentity))return 'actual-managed-resource-conflict';
    }
    return null;
  }
  private evaluate(input:BotAdmissionRequest,mayEnter:boolean,previewOnly=false):ReturnType<AdmissionResourceAuthority['inspect']>{
    try{
      const observed=this.observed(input),available=this.policy.inspect(input,observed);
      if(!available.ready)return available;
      const actual=policyProofSchema.parse(available.proof);
      const gitInputs=this.gitInputs?.(input)??null;
      let identity:string|null=null,queueId:string|null=null;
      if(actual.kind==='private-documents'||actual.kind==='proven-read'){
        if(!actual.immutableInputs)return {ready:false,reason:'native-read-version-or-isolation-unverified'};
        const root=directoryIdentity(observed.cwd,[observed.cwd]).identity;
        if(actual.allowedIdentity!==root)return {ready:false,reason:'actual-native-private-root-drift'};
        if(actual.kind==='proven-read')identity=root;
      }else{
        if(actual.kind==='isolated-worktree'){
          if(!observed.worktree)return {ready:false,reason:'actual-m14-worktree-not-ready'};
          identity=directoryIdentity(observed.cwd,[observed.worktree.path]).identity;
        }else identity=directoryIdentity(observed.cwd,observed.projectRoots).identity;
        if(actual.allowedIdentity!==identity)return {ready:false,reason:'actual-native-acl-root-drift'};
        const blocked=this.conflicts(input,observed,identity);if(blocked)return {ready:false,reason:blocked};
        if(actual.kind==='shared-write'){
          const original=this.queue.forTask(input.taskId),q=original??(mayEnter?this.queue.enter(input.taskId,identity):null);
          if(!q&&previewOnly){
            // Inspect the actual M14 conflict order without entering a
            // physical queue for a member that may not get admission.
            if(this.queue.writeView(new Set([identity])).length)return {ready:false,reason:'original-m14-directory-queue-wait'};
          }else{
            if(!q||q.directory_identity!==identity||q.kind!=='write'||!this.queue.canAcquire(q.queue_id))return {ready:false,reason:'original-m14-directory-queue-wait'};
            queueId=q.queue_id;
          }
        }
      }
      return {ready:true,proof:botAdmissionProofSchema.parse({actualQueueId:queueId,resourceIdentity:identity,evidenceId:actual.id,
        evidenceDigest:botCanonicalDigest({native:actual,identity,queueId,...(gitInputs?{gitInputs}: {})}),kind:actual.kind})};
    }catch(error){return {ready:false,reason:error instanceof Error?error.message:'实际物理资源不可核'};}
  }
  inspect(input:BotAdmissionRequest){return this.evaluate(input,true);}
  peek(input:BotAdmissionRequest){
    const result=this.evaluate(input,false,true);
    return result.ready?{ready:true}:{ready:false,reason:result.reason};
  }
  verifyCurrent(input:BotAdmissionRequest,proof:BotAdmissionProof){
    const actual=this.evaluate(input,false);return actual.ready&&botCanonicalDigest(actual.proof)===botCanonicalDigest(proof);
  }
  resolveDrain(input:BotAdmissionRequest,proof:BotAdmissionProof,runId:string|null,receiptId:string){
    const drain=botAdmissionDrainSchema.parse(this.policy.drain(input,proof,runId,receiptId));
    const released=proof.actualQueueId===null||this.queue.get(proof.actualQueueId)?.state==='released';
    return {...drain,actualQueueReleased:drain.actualQueueReleased&&released};
  }
}
