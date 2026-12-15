import { realpathSync } from 'node:fs';
import { z } from 'zod';
import { botDigestSchema,botReferenceIdSchema } from '@shared/bot-config';
import { botPlanTaskSchema,botPlanTicketSchema } from '@shared/bot-plan';
import { botAdmissionProofSchema,botAdmissionDrainSchema,botAdmissionRequestSchema,type BotAdmissionRequest,type BotAdmissionProof,type BotAdmissionDrain } from '@shared/bot-admission';
import type { AgentStore } from '../agent/agent-store';
import { DirectoryQueue,directoryIdentity,overlappingIdentity } from '../agent/directory-queue';
import {otherWorkspaceClaimsSql} from './work-ledger';
import type { AdmissionResourceAuthority } from './admission-service';
import { botCanonicalDigest } from './content-store';
import { isProjectTextCandidateRegistration } from '../agent/host-artifact-workspace';
import { hasUnclosedNativeGitWorker } from '../agent/managed-work-boundary';
import { assertRegisteredGitCheckout,exactWorkspaceDirectory,workspacePathsOverlap,workspacePathWithin } from '../agent/registered-workspace-cleanup';
import type { BotProjectTextCandidateProofs } from './project-text-candidate-proofs';
const policyProofSchema=z.object({
  id:botReferenceIdSchema,digest:botDigestSchema,kind:botAdmissionProofSchema.shape.kind,
  // Exact physical root evidence from the runtime's verified ACL supplier.
  allowedIdentity:z.string().nullable(),immutableInputs:z.boolean(),
  privateCwd:z.string().min(1).optional(),
}).strict().refine(p=>p.privateCwd===undefined||p.kind==='private-documents');
type Observed={projectId:string;cwd:string;projectRoots:string[];worktree:{workspaceId:string;path:string;repoRoot:string}|null};
const workspaceRowSchema=z.object({workspace_id:botReferenceIdSchema,task_id:z.string(),path:z.string(),repo_root:z.string(),base_commit:z.string(),state:z.string(),child_task_id:z.string().nullable()});
type ManagedCheckoutOwner={checkout:string|null;attemptId:string;memberId:string;attemptState:string;attemptSettledAt:number|null;
  attemptTurnId:string|null;attemptRunId:string|null;turnId:string;turnStatus:string;turnRunId:string|null;
  nativeTurnId:string|null;turnStartedAt:string|null;turnEndedAt:string|null;childCwd:string;repoRoot:string|null;
  claimId:string|null;claimAttemptId:string|null;claimState:string|null;claimRunId:string|null;claimBudgetId:string|null;
  terminalId:string|null;terminalKind:string|null;claimRequest:string|null;claimIntentDigest:string|null;claimProof:string|null;claimProofDigest:string|null};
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
    private readonly candidateProofs?:BotProjectTextCandidateProofs,
    private readonly retainedWorkspace?:(attemptId:string)=>string){}
  private get db(){return this.store.sqlite;}
  // Neither integration nor authorized supplementation arms a new writer. Require its sealed node,
  // the original M14 worktree creation and the matching physical admission.
  private hostOnlyCheckout(owner:ManagedCheckoutOwner,workspace:z.infer<typeof workspaceRowSchema>){
    const matches=this.db.prepare(`SELECT n.contract_json AS contract,n.contract_digest AS digest,a.reason,
        json_extract(i.result_json,'$.physicalCheckout.checkout') AS checkout
      FROM bot_execution_attempts a
      JOIN bot_plan_nodes n ON n.work_run_id=a.work_run_id AND n.plan_revision_id=a.plan_revision_id
        AND n.node_key=a.node_key AND n.instance_id=a.member_id AND n.contract_digest=a.contract_digest
      JOIN agent_workspaces w ON w.task_id=a.source_task_id AND w.child_task_id=a.agent_task_id AND w.workspace_id=?
      JOIN agent_intents i ON i.action='worktree_add' AND i.state='done' AND i.task_id=w.task_id
        AND i.target_ref=w.path AND i.head_before=w.base_commit AND json_extract(i.result_json,'$.workspaceId')=w.workspace_id
        AND json_extract(i.result_json,'$.childTaskId')=w.child_task_id
      JOIN bot_admissions c ON c.attempt_id=a.id AND c.task_id=w.child_task_id AND c.turn_id=?
        AND (c.state='claimed' OR (c.state='released' AND c.released_at IS NOT NULL AND c.run_id=a.agent_run_id))
      WHERE a.id=? AND (json_type(n.contract_json,'$.task.integration')='object' OR a.reason='missing-output-supplement') LIMIT 2`)
      .all(workspace.workspace_id,owner.turnId,owner.attemptId) as {contract:string;digest:string;checkout:string|null;reason:string}[];
    if(matches.length!==1)return null;
    const row=matches[0],contract=JSON.parse(row.contract);
    const task=z.union([botPlanTaskSchema,botPlanTicketSchema]).parse(contract.task);
    const supplement=row.reason==='missing-output-supplement';
    if(supplement?(!!task.integration||this.retainedWorkspace?.(owner.attemptId)!==workspace.workspace_id):!task.integration)return null;
    if(task.ownerInstanceId!==owner.memberId||task.access.workspace!=='isolated-worktree'||
      task.access.mode!=='write'||botCanonicalDigest(contract)!==row.digest)return null;
    return row.checkout;
  }
  private separateQueuedAuthorCheckout(input:BotAdmissionRequest,owner:ManagedCheckoutOwner,workspace:z.infer<typeof workspaceRowSchema>,cwd:string){
    const child=workspace.child_task_id;
    if(!child||workspace.task_id!==input.taskId||owner.checkout!==null||owner.attemptState!=='dispatched'||owner.attemptSettledAt!==null||
      owner.attemptRunId!==null||(owner.attemptTurnId!==null&&owner.attemptTurnId!==owner.turnId)||owner.turnStatus!=='accepted'||
      owner.turnRunId!==null||owner.nativeTurnId!==null||owner.turnStartedAt!==null||owner.turnEndedAt!==null||
      !owner.claimId||owner.claimAttemptId!==owner.attemptId||owner.claimRunId!==null||owner.claimBudgetId!==null||
      !owner.claimRequest||owner.claimProof!==null||owner.claimProofDigest!==null)return false;
    const request=botAdmissionRequestSchema.parse(JSON.parse(owner.claimRequest));
    if(request.workId!==input.workId||request.workRunId!==input.workRunId||request.attemptId!==owner.attemptId||
      request.memberId!==owner.memberId||request.taskId!==child||request.turnId!==owner.turnId||
      botCanonicalDigest(request)!==owner.claimIntentDigest)return false;
    const actual=exactWorkspaceDirectory(workspace.path);
    if(owner.childCwd!==actual.path||owner.repoRoot!==workspace.repo_root||workspacePathsOverlap(cwd,actual.path))return false;
    const matches=this.db.prepare(`SELECT n.contract_json AS contract,n.contract_digest AS digest
      FROM bot_execution_attempts a
      JOIN bot_work_runs r ON r.id=a.work_run_id AND r.current_plan_revision_id=a.plan_revision_id
      JOIN bot_plan_nodes n ON n.work_run_id=a.work_run_id AND n.plan_revision_id=a.plan_revision_id
        AND n.node_key=a.node_key AND n.instance_id=a.member_id AND n.contract_digest=a.contract_digest
      JOIN agent_intents i ON i.action='worktree_add' AND i.state='done' AND i.task_id=a.source_task_id
        AND i.target_ref=? AND i.head_before=? AND json_extract(i.result_json,'$.workspaceId')=?
        AND json_extract(i.result_json,'$.childTaskId')=a.agent_task_id
      WHERE a.id=? LIMIT 2`).all(actual.path,workspace.base_commit,workspace.workspace_id,owner.attemptId) as {contract:string;digest:string}[];
    if(matches.length!==1)return false;
    const {contract,digest}=matches[0],document=JSON.parse(contract);
    const task=z.union([botPlanTaskSchema,botPlanTicketSchema]).parse(document.task);
    if(task.ownerInstanceId!==owner.memberId||task.integration||task.access.workspace!=='isolated-worktree'||
      task.access.mode!=='write'||botCanonicalDigest(document)!==digest)return false;
    if(hasUnclosedNativeGitWorker(this.db,{taskId:child})||
      this.db.prepare('SELECT 1 FROM capability_runs WHERE task_id=? AND ended_at IS NULL').get(child)||
      this.db.prepare("SELECT 1 FROM bot_admissions WHERE task_id=? AND state IN ('claimed','unknown')").get(child)||
      this.db.prepare(`SELECT 1 FROM bot_work_events WHERE work_id=? AND work_run_id=? AND authority='host'
        AND kind='native-turn-issue-authorized' AND (causation_id=? OR json_extract(payload_json,'$.actualTurnId')=?)`)
        .get(input.workId,input.workRunId,owner.claimId,owner.turnId))return false;
    // This proves the registered checkout is separate from the lead's cwd.
    // The queued author's own permission still requires normal admission.
    assertRegisteredGitCheckout(this.db,{...workspace,child_task_id:child});
    return true;
  }
  private separateManagedCheckout(input:BotAdmissionRequest,workspace:z.infer<typeof workspaceRowSchema>,cwd:string){
    const child=workspace.child_task_id;
    if(!input.workRunId||input.attemptId||!child||child===input.taskId)return false;
    const found=this.db.prepare(`SELECT json_extract(prep.payload_json,'$.checkout') AS checkout,
        a.id AS attemptId,a.member_id AS memberId,a.state AS attemptState,a.settled_at AS attemptSettledAt,
        a.agent_turn_id AS attemptTurnId,a.agent_run_id AS attemptRunId,t.turn_id AS turnId,t.status AS turnStatus,
        t.run_id AS turnRunId,t.native_turn_id AS nativeTurnId,t.started_at AS turnStartedAt,t.ended_at AS turnEndedAt,childTask.cwd AS childCwd,
        json_extract(d.target_json,'$.repoRoot') AS repoRoot,terminal.id AS terminalId,terminal.kind AS terminalKind,
        claim.id AS claimId,claim.attempt_id AS claimAttemptId,claim.state AS claimState,claim.run_id AS claimRunId,
        claim.budget_operation_id AS claimBudgetId,claim.request_json AS claimRequest,claim.intent_digest AS claimIntentDigest,
        claim.resource_proof_json AS claimProof,claim.resource_proof_digest AS claimProofDigest
      FROM bot_execution_attempts a
      JOIN bot_work_actor_bindings lead ON lead.id=a.source_actor_id AND lead.task_id=a.source_task_id
        AND lead.work_id=a.work_id AND lead.work_run_id=a.work_run_id AND lead.phase='accepted' AND lead.node_key IS NULL AND lead.instance_id=?
      JOIN agent_delegations d ON d.delegation_id=a.delegation_id AND d.parent_task_id=a.source_task_id
        AND d.child_task_id=a.agent_task_id AND json_extract(d.target_json,'$.managed')=1
        AND json_extract(d.target_json,'$.strategy')='git'
      JOIN agent_delegation_attempts da ON da.attempt_id=a.agent_attempt_id AND da.delegation_id=d.delegation_id
      JOIN agent_turns t ON t.turn_id=da.child_turn_id AND t.task_id=a.agent_task_id
        AND (a.agent_turn_id IS NULL OR a.agent_turn_id=t.turn_id) AND (a.agent_run_id IS NULL OR a.agent_run_id=t.run_id)
      JOIN tasks childTask ON childTask.id=t.task_id
      LEFT JOIN bot_work_events prep ON prep.work_run_id=a.work_run_id AND prep.causation_id=a.id
        AND prep.kind='native-git-registration-prepared' AND prep.authority='host'
        AND json_extract(prep.payload_json,'$.workspaceId')=? AND json_extract(prep.payload_json,'$.turnId')=t.turn_id
      LEFT JOIN bot_work_events terminal ON terminal.work_run_id=a.work_run_id AND terminal.causation_id=a.id
        AND terminal.work_id=a.work_id AND terminal.authority='host'
        AND ((a.agent_run_id IS NOT NULL AND terminal.kind='native-terminal-verified') OR
          (a.agent_run_id IS NULL AND terminal.kind='native-not-issued-terminal-verified'
            AND t.native_turn_id IS NULL AND t.started_at IS NULL AND t.status IN ('failed','canceled')
            AND json_extract(terminal.payload_json,'$.actualTurn.kind')='not-issued'
            AND json_type(terminal.payload_json,'$.actualTurn.run_id')='null'))
        AND json_extract(terminal.payload_json,'$.attemptState')=a.state
        AND json_extract(terminal.payload_json,'$.actualTurn.task_id')=t.task_id
        AND json_extract(terminal.payload_json,'$.actualTurn.run_id') IS a.agent_run_id
        AND json_extract(terminal.payload_json,'$.actualTurn.turn_id')=a.agent_turn_id
        AND json_extract(terminal.payload_json,'$.actualTurn.status')=t.status
      LEFT JOIN bot_admissions claim ON claim.work_id=a.work_id AND claim.work_run_id=a.work_run_id AND claim.task_id=t.task_id
        AND claim.turn_id=t.turn_id AND claim.member_id=a.member_id AND claim.state IN ('queued','claimed','released')
      WHERE a.work_id=? AND a.work_run_id=? AND a.source_task_id=? AND a.agent_task_id=?
        AND a.ordinal=(SELECT MAX(newer.ordinal) FROM bot_execution_attempts newer
          WHERE newer.work_run_id=a.work_run_id AND newer.node_key=a.node_key AND newer.agent_task_id=a.agent_task_id)
      LIMIT 2`).all(input.memberId,workspace.workspace_id,input.workId,input.workRunId,input.taskId,child) as ManagedCheckoutOwner[];
    if(found.length!==1)return false;
    const owner=found[0];
    if(owner.claimState==='queued')return this.separateQueuedAuthorCheckout(input,owner,workspace,cwd);
    const hostOnly=owner.checkout===null;
    const original=owner.checkout??this.hostOnlyCheckout(owner,workspace);
    if(typeof original!=='string')return false;
    const checkout=z.object({path:z.string(),device:z.string(),inode:z.string()}).strict().parse(JSON.parse(original));
    const actual=exactWorkspaceDirectory(workspace.path);
    if(checkout.path!==actual.path||checkout.device!==actual.device||checkout.inode!==actual.inode||workspacePathWithin(actual.path,cwd))return false;
    const active=owner.attemptSettledAt===null&&owner.turnEndedAt===null&&['dispatched','active'].includes(owner.attemptState)&&
      ['accepted','dispatching','started'].includes(owner.turnStatus);
    const neverIssued=owner.terminalKind==='native-not-issued-terminal-verified';
    if(active||hostOnly||neverIssued){
      if(owner.claimState!==(active?'claimed':'released')||!owner.claimRequest||!owner.claimProof)return false;
      if(owner.childCwd!==actual.path||owner.repoRoot!==workspace.repo_root||workspacePathWithin(cwd,actual.path))return false;
      const request=botAdmissionRequestSchema.parse(JSON.parse(owner.claimRequest));
      const proof=botAdmissionProofSchema.parse(JSON.parse(owner.claimProof));
      const matches=request.attemptId===owner.attemptId&&request.memberId===owner.memberId&&request.workId===input.workId&&request.workRunId===input.workRunId&&
        request.taskId===child&&request.turnId===owner.turnId&&botCanonicalDigest(request)===owner.claimIntentDigest&&
        proof.kind==='isolated-worktree'&&proof.actualQueueId===null&&proof.resourceIdentity===directoryIdentity(actual.path,[actual.path]).identity&&
        botCanonicalDigest(proof)===owner.claimProofDigest;
      if(!matches||active)return matches;
    }
    return owner.attemptSettledAt!==null&&owner.turnEndedAt!==null&&owner.attemptTurnId===owner.turnId&&!!owner.terminalId&&
      ['completed','failed','cancelled'].includes(owner.attemptState)&&!hasUnclosedNativeGitWorker(this.db,{taskId:child})&&
      !this.db.prepare('SELECT 1 FROM capability_runs WHERE task_id=? AND ended_at IS NULL').get(child)&&
      !this.db.prepare("SELECT 1 FROM bot_admissions WHERE task_id=? AND state IN ('claimed','unknown')").get(child);
  }
  private observed(input:BotAdmissionRequest):Observed{
    const task=z.object({project_id:botReferenceIdSchema,cwd:z.string().min(1)}).parse(this.db.prepare('SELECT project_id,cwd FROM tasks WHERE id=?').get(input.taskId));
    if(!this.db.prepare('SELECT 1 FROM projects WHERE id=? AND archived_at IS NULL').get(task.project_id))throw new Error('项目真实权限已关闭');
    const projectRoots=z.array(z.string()).parse(this.db.prepare('SELECT path FROM project_dirs WHERE project_id=?').pluck().all(task.project_id));
    const cwd=realpathSync(task.cwd),rows=z.array(workspaceRowSchema).parse(this.db.prepare(
      "SELECT workspace_id,task_id,path,repo_root,base_commit,state,child_task_id FROM agent_workspaces WHERE (task_id=? OR child_task_id=?) AND kind='git_worktree' AND state<>'archived' ORDER BY rowid DESC").all(input.taskId,input.taskId));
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
      // A managed author or integrator may hold a separate checkout during execution
      // or retain it after drain. Neither makes it the lead's private cwd.
      if(w.state==='ready'&&!worktree&&!this.separateManagedCheckout(input,w,cwd))
        worktree={workspaceId:w.workspace_id,path:realpathSync(w.path),repoRoot:realpathSync(w.repo_root)};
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
    const claims=z.array(z.object({resource_proof_json:z.string(),resource_proof_digest:botDigestSchema})).parse(this.db.prepare(`SELECT resource_proof_json,resource_proof_digest FROM bot_admissions WHERE ${otherWorkspaceClaimsSql}`).all(input.taskId));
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
        const cwd=actual.privateCwd??observed.cwd;
        const root=directoryIdentity(cwd,[cwd]).identity;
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
