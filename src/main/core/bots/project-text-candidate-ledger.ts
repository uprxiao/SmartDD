import {randomUUID} from 'node:crypto';
import {lstatSync,realpathSync} from 'node:fs';
import {z} from 'zod';
import {botDigestSchema,botReferenceIdSchema} from '@shared/bot-config';
import {botAttemptIdSchema} from '@shared/bot-execution';
import {botPlanActorSchema,type BotPlanActor} from '@shared/bot-plan';
import type {AgentStore} from '../agent/agent-store';
import {projectTextCandidateDependencies as candidateDependencies,projectTextCandidateKinds} from '../agent/host-artifact-workspace';
import type {ActualBotActor} from './actor-service';
import type {ExecutionAttemptRow} from './attempt-service';
import type {BotPlanService} from './plan-service';
import type {BotPrivateWorkspaceService} from './private-workspace';
import type {BotProjectTextWriteApprovals} from './project-text-write-approvals';
import {botCanonicalDigest} from './content-store';
import {workEvent} from './work-ledger';
import {BotProjectTextWorktree,projectTextCandidatePhysicalSchema,projectTextCandidateSchema,projectTextEditIntent,projectTextEditIntentSchema,projectTextEditsSchema,projectTextWriteGrantSchema,projectTextWorktreeAccess,type ProjectTextCandidate,type ProjectTextWriteGrant} from './project-text-worktree';

const requestSchema=z.object({attemptId:botAttemptIdSchema,clientRequestId:botReferenceIdSchema,edits:projectTextEditsSchema}).strict();
export const projectTextCarrierSchema=z.object({path:z.string().min(1),identity:z.string().min(1),device:z.string(),inode:z.string()}).strict();
const ownerSchema=z.object({
  attemptId:botAttemptIdSchema,workId:z.string(),workRunId:z.string(),nodeKey:z.string(),contractDigest:botDigestSchema,
  actorBindingId:z.string(),taskId:z.string(),runId:z.string(),turnId:z.string(),memberId:z.string(),memberRevisionId:z.string(),
  parentTaskId:z.string(),delegationId:z.string(),agentAttemptId:z.string(),grantDigest:botDigestSchema,
  writeApproval:z.object({id:z.string(),digest:botDigestSchema}).strict(),carrier:projectTextCarrierSchema,
}).strict();
const intentSchema=z.object({
  id:z.string().uuid(),requestId:botReferenceIdSchema,owner:ownerSchema,edits:projectTextEditIntentSchema,digest:botDigestSchema,
}).strict();
type Intent=z.infer<typeof intentSchema>;
type Approved=ReturnType<BotProjectTextWriteApprovals['forAttempt']>;
type AuthorizedTextCandidate={actor:ActualBotActor;row:ExecutionAttemptRow;grant:ProjectTextWriteGrant};
/** The native host authority must already prove THIS effect and its separate
 * original approved write grant. This is not a user/model-supplied token. */
export type ProjectTextCandidateAuthority=(source:BotPlanActor,attemptId:string)=>AuthorizedTextCandidate;
const equal=(a:unknown,b:unknown)=>botCanonicalDigest(a)===botCanonicalDigest(b);
const kind=projectTextCandidateKinds;
const message='WillYou managed text candidate';

function events(store:AgentStore,row:ExecutionAttemptRow,name:string,causation:string){
  return z.array(z.object({work_id:z.string(),authority:z.literal('host'),payload_json:z.string()})).parse(store.sqlite.prepare(
    'SELECT work_id,authority,payload_json FROM bot_work_events WHERE work_run_id=? AND kind=? AND causation_id=? ORDER BY seq').all(row.work_run_id,name,causation)).map(v=>{
      if(v.work_id!==row.work_id)throw Error('原项目候选事件所属 Work 不符');return JSON.parse(v.payload_json);
    });
}
/** The retained receipt has its own original write approval. No read-only
 * caller is allowed to reconstruct an authorization from a path or commit. */
export function originalProjectTextCandidateIntent(store:AgentStore,row:ExecutionAttemptRow,approved:Approved){
  const facts=events(store,row,kind.intent,row.id);
  if(facts.length>1)throw Error('原项目候选存在冲突的实际意图');
  if(!facts.length)return null;
  const i=intentSchema.parse(facts[0]),{digest,...rest}=i,o=i.owner;
  if(botCanonicalDigest(rest)!==digest||o.attemptId!==row.id||o.workId!==row.work_id||o.workRunId!==row.work_run_id||o.nodeKey!==row.node_key||o.contractDigest!==row.contract_digest||
    o.taskId!==row.agent_task_id||o.memberId!==row.member_id||o.memberRevisionId!==row.member_revision_id||o.parentTaskId!==row.source_task_id||
    o.delegationId!==row.delegation_id||o.agentAttemptId!==row.agent_attempt_id||(row.agent_run_id!==null&&o.runId!==row.agent_run_id)||
    (row.agent_turn_id!==null&&o.turnId!==row.agent_turn_id)||!equal(o.writeApproval,approved.receipt)||o.grantDigest!==botCanonicalDigest(approved.grant))
    throw Error('原候选请求的实际归属、冻结授权或摘要不符');
  return i;
}
function originalPhysical(store:AgentStore,row:ExecutionAttemptRow,intent:Intent){
  const facts=events(store,row,kind.physical,intent.id);
  if(facts.length>1)throw Error('原候选物理收据冲突');
  if(!facts.length)return null;
  const event=z.object({intentDigest:botDigestSchema,physical:projectTextCandidatePhysicalSchema}).strict().parse(facts[0]);
  if(event.intentDigest!==intent.digest)throw Error('原候选物理收据摘要不符');
  return event.physical;
}
/** Observe a previously completed original only. Unlike receipt recovery,
 * this cannot register a completion when any original row is missing. */
export function completedProjectTextCandidate(store:AgentStore,worktrees:BotProjectTextWorktree,row:ExecutionAttemptRow,intent:Intent,approved:Approved){
  const facts=events(store,row,kind.done,intent.id);
  if(facts.length>1)throw Error('原候选终结收据冲突');
  if(!facts.length)return null;
  const event=z.object({intentDigest:botDigestSchema,candidate:projectTextCandidateSchema}).strict().parse(facts[0]),o=intent.owner;
  if(event.intentDigest!==intent.digest||event.candidate.intentId!==intent.id||!equal(o.writeApproval,approved.receipt)||o.grantDigest!==botCanonicalDigest(approved.grant))
    throw Error('原候选终结收据摘要或写入授权不符');
  const physical=originalPhysical(store,row,intent),candidate=event.candidate;
  if(!physical||!equal(physical,{worktree:candidate.worktree,checkoutAuthority:candidate.checkoutAuthority})||
    !equal(intent.edits,candidate.edits.map(e=>({path:e.path,expectedDigest:e.oldDigest,digest:e.digest,bytes:e.bytes}))))
    throw Error('原候选物理收据或精确编辑意图不可核');
  const db=store.sqlite;
  const w=z.object({workspace_id:z.string(),task_id:z.string(),child_task_id:z.string(),kind:z.literal('git_worktree'),state:z.literal('ready'),path:z.string(),repo_root:z.string(),
    branch:z.string(),base_commit:z.string(),deps_result:z.string()}).parse(db.prepare('SELECT * FROM agent_workspaces WHERE workspace_id=?').get(intent.id));
  const commit=z.object({commit_sha:z.string(),workspace_id:z.string(),attempt_id:z.string(),intent_id:z.string(),kind:z.literal('child_result'),message:z.string()});
  const commits=z.array(commit).parse(db.prepare('SELECT * FROM agent_commit_provenance WHERE workspace_id=?').all(intent.id));
  const i=z.object({intent_id:z.string(),task_id:z.string(),action:z.literal('child_result_commit'),target_ref:z.string(),expected_parent:z.string(),head_before:z.string(),state:z.literal('done'),result_json:z.string()}).parse(
    db.prepare('SELECT * FROM agent_intents WHERE intent_id=?').get(intent.id));
  const result=z.object({kind:z.literal('child_result'),workspaceId:z.string(),attemptId:z.string(),message:z.string(),managedProjectText:z.literal(true),workIntentDigest:botDigestSchema,head:z.string()}).strict().parse(JSON.parse(i.result_json));
  if(w.task_id!==o.parentTaskId||w.child_task_id!==o.taskId||w.path!==candidate.worktree.path||w.repo_root!==candidate.projectRoot.path||w.branch!==candidate.branch||w.base_commit!==candidate.baseCommit||
    !equal(JSON.parse(w.deps_result),candidateDependencies)||commits.length!==1||!equal(commits[0],{commit_sha:candidate.commit,workspace_id:intent.id,attempt_id:o.agentAttemptId,intent_id:intent.id,kind:'child_result',message})||
    i.task_id!==o.taskId||i.target_ref!==w.path||i.expected_parent!==w.base_commit||i.head_before!==w.base_commit||
    !equal(result,{kind:'child_result',workspaceId:intent.id,attemptId:o.agentAttemptId,message,managedProjectText:true,workIntentDigest:intent.digest,head:candidate.commit}))
    throw Error('原 M14 候选版本登记不可核');
  return worktrees.verify(approved.grant,candidate);
}

/**
 * Durably ties a bounded Git text candidate to an actual Work/M14 owner.
 * The original request is committed before any physical effect. Recovery
 * may only observe a completed original candidate at its recorded physical
 * identities, never create a new branch, edit or repeat a pending intent.
 */
export class BotProjectTextCandidateLedger{
  constructor(private readonly store:AgentStore,private readonly plans:BotPlanService,private readonly privateWorkspaces:BotPrivateWorkspaceService,private readonly worktrees:BotProjectTextWorktree,
    private readonly authority:ProjectTextCandidateAuthority,private readonly approvals:BotProjectTextWriteApprovals,private readonly now:()=>number=Date.now){}
  private get db(){return this.store.sqlite;}
  private scope(source:BotPlanActor,attemptId:string){
    const s=this.authority(botPlanActorSchema.parse(source),attemptId),{actor,row}=s,approved=this.approvals.forAttempt(row),grant=approved.grant;
    if(!equal(projectTextWriteGrantSchema.parse(s.grant),grant))throw Error('实际写入请求不属于原已接受项目授权');
    if(row.id!==attemptId||actor.phase!=='accepted'||actor.nodeKey!==row.node_key||actor.workRunId!==row.work_run_id||actor.workId!==row.work_id||
      actor.memberId!==row.member_id||actor.memberRevisionId!==row.member_revision_id||actor.taskId!==row.agent_task_id||
      actor.taskId!==source.taskId||actor.runId!==source.runId||actor.turnId!==source.turnId||row.settled_at!==null||
      !['dispatched','active'].includes(row.state)||grant.nodeKey!==row.node_key||!row.delegation_id||!row.agent_attempt_id||
      (row.agent_run_id!==null&&row.agent_run_id!==actor.runId)||(row.agent_turn_id!==null&&row.agent_turn_id!==actor.turnId)||
      !this.db.prepare('SELECT 1 FROM agent_delegation_attempts a JOIN agent_delegations d ON a.delegation_id=d.delegation_id JOIN agent_turns t ON t.turn_id=a.child_turn_id WHERE a.attempt_id=? AND a.delegation_id=? AND a.child_turn_id=? AND d.child_task_id=? AND d.parent_task_id=? AND t.task_id=? AND t.run_id=? AND t.status=\'started\'')
        .get(row.agent_attempt_id,row.delegation_id,actor.turnId,actor.taskId,row.source_task_id,actor.taskId,actor.runId))
      throw Error('原实际文本写入候选的成员、能力、尝试或回合不可核');
    const current=this.plans.hostNode(row.work_run_id,row.node_key),access=current.node.contract.task.access;
    const registered=z.object({path:z.string()}).parse(this.db.prepare('SELECT p.path FROM bot_works w JOIN project_dirs p ON p.id=w.directory_id AND p.project_id=w.project_id JOIN projects j ON j.id=w.project_id AND j.archived_at IS NULL WHERE w.id=? AND w.project_id=?').get(row.work_id,actor.projectId));
    const carrier=this.privateWorkspaces.current(row),task=z.object({cwd:z.string()}).parse(this.db.prepare('SELECT cwd FROM tasks WHERE id=?').get(actor.taskId));
    const delegation=z.object({target_json:z.string(),access:z.literal('write'),request_key:z.string(),parent_run_id:z.string()}).parse(this.db.prepare('SELECT target_json,access,request_key,parent_run_id FROM agent_delegations WHERE delegation_id=?').get(row.delegation_id));
    const target=z.object({managed:z.literal(true),strategy:z.literal('private'),privateWorkspace:projectTextCarrierSchema}).parse(JSON.parse(delegation.target_json));
    if(!['running','waiting','needs-user'].includes(current.run.state)||current.node.row.contract_digest!==row.contract_digest||current.node.row.instance_id!==row.member_id||
      !projectTextWorktreeAccess(access)||!equal(access.paths.map(p=>p.path).sort(),[...grant.writePaths].sort())||
      realpathSync(registered.path)!==grant.snapshot.root.path||task.cwd!==carrier.path||realpathSync(task.cwd)!==carrier.path||lstatSync(carrier.path).mode&0o077||
      !equal(target.privateWorkspace,carrier)||delegation.request_key!==row.request_key||delegation.parent_run_id!==row.source_run_id)
      throw Error('当前封存计划与原明确项目文本写入范围或私有载体不符');
    const owner=ownerSchema.parse({attemptId:row.id,workId:row.work_id,workRunId:row.work_run_id,nodeKey:row.node_key,contractDigest:row.contract_digest,
      actorBindingId:actor.bindingId,taskId:actor.taskId,runId:actor.runId,turnId:actor.turnId,memberId:actor.memberId,memberRevisionId:actor.memberRevisionId,
      parentTaskId:row.source_task_id,delegationId:row.delegation_id,agentAttemptId:row.agent_attempt_id,grantDigest:botCanonicalDigest(grant),writeApproval:approved.receipt,carrier});
    return {...s,grant,approved,owner};
  }
  private original(s:ReturnType<BotProjectTextCandidateLedger['scope']>){
    const i=originalProjectTextCandidateIntent(this.store,s.row,s.approved);
    if(i&&!equal(i.owner,s.owner))throw Error('原候选请求的实际归属或摘要不符');
    return i;
  }
  private physical(s:ReturnType<BotProjectTextCandidateLedger['scope']>,intent:Intent){
    return originalPhysical(this.store,s.row,intent);
  }
  private done(s:ReturnType<BotProjectTextCandidateLedger['scope']>,intent:Intent){
    return completedProjectTextCandidate(this.store,this.worktrees,s.row,intent,s.approved);
  }
  private complete(source:BotPlanActor,attemptId:string,intent:Intent,candidate:ProjectTextCandidate){
    const s=this.scope(source,attemptId),verified=this.worktrees.verify(s.grant,candidate);
    return this.db.transaction(()=>{
      const current=this.scope(source,attemptId),i=this.original(current);
      if(!i||!equal(i,intent)||!equal(s.owner,current.owner)||verified.intentId!==i.id)throw Error('原候选终结时合同或意图已变化');
      const original=this.done(current,i);if(original)return original;
      const physical=this.physical(current,i);
      if(!physical||!equal(physical,{worktree:verified.worktree,checkoutAuthority:verified.checkoutAuthority})||
        !equal(i.edits,verified.edits.map(e=>({path:e.path,expectedDigest:e.oldDigest,digest:e.digest,bytes:e.bytes}))))throw Error('实际候选不属于原冻结物理收据及编辑意图');
      const time=this.now(),at=new Date(time).toISOString();
      if(this.db.prepare("SELECT 1 FROM agent_workspaces WHERE child_task_id=? AND kind='git_worktree' AND state<>'archived'").get(current.owner.taskId))throw Error('原实际成员已有其它未核 Git 工作副本');
      this.db.prepare("INSERT INTO agent_workspaces(workspace_id,task_id,child_task_id,kind,repo_root,path,branch,base_commit,state,deps_result,created_at,updated_at) VALUES(?,?,?,'git_worktree',?,?,?,?,'ready',?,?,?)")
        .run(verified.intentId,current.owner.parentTaskId,current.owner.taskId,verified.projectRoot.path,verified.worktree.path,verified.branch,verified.baseCommit,
          JSON.stringify(candidateDependencies),at,at);
      this.db.prepare("INSERT INTO agent_intents(intent_id,task_id,action,target_ref,expected_parent,head_before,state,result_json,created_at,updated_at) VALUES(?,?,'child_result_commit',?,?,?,'done',?,?,?)")
        .run(i.id,current.owner.taskId,verified.worktree.path,verified.baseCommit,verified.baseCommit,JSON.stringify({kind:'child_result',workspaceId:verified.intentId,attemptId:current.owner.agentAttemptId,
          message,managedProjectText:true,workIntentDigest:i.digest,head:verified.commit}),at,at);
      this.db.prepare("INSERT INTO agent_commit_provenance(commit_sha,workspace_id,attempt_id,intent_id,kind,message,created_at) VALUES(?,?,?,?,'child_result',?,?)")
        .run(verified.commit,verified.intentId,current.owner.agentAttemptId,i.id,message,at);
      workEvent(this.db,current.row.work_id,current.row.work_run_id,kind.done,'host',i.id,{intentDigest:i.digest,candidate:verified},time);
      return verified;
    }).immediate();
  }
  private recover(source:BotPlanActor,s:ReturnType<BotProjectTextCandidateLedger['scope']>,intent:Intent){
    const done=this.done(s,intent);if(done)return {state:'completed' as const,intentId:intent.id,candidate:done};
    const physical=this.physical(s,intent);if(!physical)return {state:'unknown' as const,intentId:intent.id};
    let receipt:ProjectTextCandidate;
    try{receipt=this.worktrees.observe(s.grant,intent.id,physical,intent.edits);}catch{return {state:'unknown' as const,intentId:intent.id};}
    return {state:'completed' as const,intentId:intent.id,candidate:this.complete(source,s.row.id,intent,receipt)};
  }
  execute(source:BotPlanActor,raw:unknown){
    const r=requestSchema.parse(raw),s=this.scope(source,r.attemptId),edits=projectTextEditIntent(r.edits);
    const prior=this.original(s);
    if(prior){
      if(prior.requestId!==r.clientRequestId||!equal(prior.edits,edits))throw Error('原候选请求键已绑定其它意图，不创建第二个 Git 候选');
      return this.recover(source,s,prior);
    }
    this.worktrees.inspect(s.grant,r.edits); // read-only BEFORE durable intent
    const decision=this.db.transaction(()=>{
      const current=this.scope(source,r.attemptId),original=this.original(current);
      if(!equal(s.owner,current.owner))throw Error('原候选授权在准备期间变化');
      if(original){
        if(original.requestId!==r.clientRequestId||!equal(original.edits,edits))throw Error('原候选请求键已绑定其它意图');
        return {intent:original,newEffect:false as const};
      }
      if(this.db.prepare("SELECT 1 FROM agent_workspaces WHERE child_task_id=? AND kind='git_worktree' AND state<>'archived'").get(current.owner.taskId))throw Error('原实际成员已存在 Git 工作副本');
      const fields={id:randomUUID(),requestId:r.clientRequestId,owner:current.owner,edits},intent=intentSchema.parse({...fields,digest:botCanonicalDigest(fields)});
      workEvent(this.db,current.row.work_id,current.row.work_run_id,kind.intent,'host',current.row.id,intent,this.now());
      return {intent,newEffect:true as const};
    }).immediate();
    if(!decision.newEffect)return this.recover(source,this.scope(source,r.attemptId),decision.intent);
    const guard=()=>{
      const current=this.scope(source,r.attemptId),original=this.original(current);
      if(!original||!equal(original,decision.intent)||!equal(current.owner,s.owner)||this.done(current,original))throw Error('原候选实际授权或效果意图已变化');
    };
    const recordPhysical=(physical:unknown)=>this.db.transaction(()=>{
      const current=this.scope(source,r.attemptId),original=this.original(current);
      if(!original||!equal(original,decision.intent)||this.physical(current,original))throw Error('原候选物理收据已变化');
      workEvent(this.db,current.row.work_id,current.row.work_run_id,kind.physical,'host',original.id,
        {intentDigest:original.digest,physical:projectTextCandidatePhysicalSchema.parse(physical)},this.now());
    }).immediate();
    // No catch replays the effect. Errors after the durable intent retain
    // the original request and any physical candidate for exact observation.
    const candidate=this.worktrees.create(s.grant,decision.intent.id,r.edits,guard,recordPhysical);
    return {state:'completed' as const,intentId:decision.intent.id,candidate:this.complete(source,r.attemptId,decision.intent,candidate)};
  }
  receipt(source:BotPlanActor,raw:unknown){
    const r=requestSchema.pick({attemptId:true,clientRequestId:true}).parse(raw),s=this.scope(source,r.attemptId),original=this.original(s);
    if(!original||original.requestId!==r.clientRequestId)throw Error('原项目候选请求键不存在或不属于当前角色');
    return this.recover(source,s,original);
  }
}
