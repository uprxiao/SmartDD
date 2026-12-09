import { isAbsolute,relative,sep } from 'node:path';
import { z } from 'zod';
import type { BotAdmissionRequest } from '@shared/bot-admission';
import { botInstanceIdSchema,botInstanceRevisionIdSchema } from '@shared/bot-config';
import { botWorkIdSchema } from '@shared/bot-work';
import type { AgentStore } from '../agent/agent-store';
import { isProjectTextCandidateRegistration } from '../agent/host-artifact-workspace';
import type { BotAttemptService,ExecutionAttemptRow } from './attempt-service';
import type { BotPlanService } from './plan-service';
import type { BotPrivateLeadWorkspace } from './private-lead-workspace';
import type { BotPrivateWorkspaceService } from './private-workspace';
import type { BotProjectTextWorktree } from './project-text-worktree';
import type { BotProjectTextWriteApprovals } from './project-text-write-approvals';
import { botCanonicalDigest } from './content-store';
import { completedProjectTextCandidate,originalProjectTextCandidateIntent,projectTextCarrierSchema } from './project-text-candidate-ledger';

export type CandidateWorkspaceObservation={workspaceId:string;path:string;repoRoot:string};
export type CandidateWorkspaceDisposition={kind:'ordinary'}|{kind:'artifact';workspaceId:string;digest:string}|{kind:'unverified';reason:string};
const equal=(a:unknown,b:unknown)=>botCanonicalDigest(a)===botCanonicalDigest(b);
const inside=(root:string,path:string)=>{const r=relative(root,path);return r===''||!(isAbsolute(r)||r==='..'||r.startsWith('..'+sep));};
const bindingSchema=z.object({id:z.string(),work_id:botWorkIdSchema,work_run_id:z.string(),instance_id:botInstanceIdSchema,
  instance_revision_id:botInstanceRevisionIdSchema,task_id:z.string(),phase:z.literal('accepted'),node_key:z.string().nullable(),state:z.literal('active')});
const taskSchema=z.object({project_id:z.string(),cwd:z.string(),archived_at:z.null(),agent_archive:z.null(),parent_task_id:z.string().nullable()});
type Intent=NonNullable<ReturnType<typeof originalProjectTextCandidateIntent>>;


/** Classifies one retained workspace using only main-owned acceptance and
 * completed receipts, actual M14 provenance, and current physical identity.
 * It never calls live effect admission/receipt recovery (which can mutate
 * state or recursively request resource proof), and grants no native ACL. */
export class BotProjectTextCandidateProofs{
  constructor(private readonly d:{store:AgentStore;plans:BotPlanService;attempts:BotAttemptService;approvals:BotProjectTextWriteApprovals;
    privateWorkspaces:BotPrivateWorkspaceService;privateLeads:BotPrivateLeadWorkspace;worktrees:BotProjectTextWorktree}){}
  private get db(){return this.d.store.sqlite;}
  private binding(taskId:string){return bindingSchema.parse(this.db.prepare('SELECT * FROM bot_work_actor_bindings WHERE task_id=?').get(taskId));}
  private task(taskId:string){return taskSchema.parse(this.db.prepare('SELECT t.project_id,t.cwd,t.archived_at,a.archived_at AS agent_archive,a.parent_task_id FROM tasks t JOIN agent_tasks a ON a.task_id=t.id WHERE t.id=?').get(taskId));}
  private assertOwner(row:ExecutionAttemptRow,i:Intent,projectId:string){
    const o=i.owner,owner=this.binding(o.taskId),child=this.task(o.taskId),carrier=this.d.privateWorkspaces.current(row);
    const delegation=z.object({parent_task_id:z.string(),child_task_id:z.string(),parent_run_id:z.string(),access:z.literal('write'),request_key:z.string(),target_json:z.string()}).parse(
      this.db.prepare('SELECT * FROM agent_delegations WHERE delegation_id=?').get(o.delegationId));
    const target=z.object({managed:z.literal(true),strategy:z.literal('private'),privateWorkspace:projectTextCarrierSchema}).parse(JSON.parse(delegation.target_json));
    const turn=z.object({status:z.string(),ended_at:z.string().nullable(),run_state:z.string()}).parse(this.db.prepare(`SELECT t.status,t.ended_at,r.state AS run_state FROM agent_delegation_attempts a
      JOIN agent_turns t ON t.turn_id=a.child_turn_id JOIN capability_runs r ON r.run_id=t.run_id
      JOIN agent_bindings b ON b.binding_id=r.binding_id AND b.task_id=t.task_id
      WHERE a.attempt_id=? AND a.delegation_id=? AND t.turn_id=? AND t.task_id=? AND t.run_id=? AND r.task_id=t.task_id AND r.project_id=?
      AND r.driver_id=b.driver_id AND b.native_confirmed_at IS NOT NULL AND t.native_turn_id IS NOT NULL`).get(o.agentAttemptId,o.delegationId,o.turnId,o.taskId,o.runId,projectId));
    const active=['dispatched','active'].includes(row.state),knownTerminal=['completed','failed','cancelled'].includes(row.state);
    const expectedTerminal=turn.status==='completed'?'completed':turn.status==='failed'?'failed':['canceled','interrupted'].includes(turn.status)?'cancelled':null;
    if(knownTerminal){
      const actual={task_id:o.taskId,run_id:o.runId,turn_id:o.turnId,status:turn.status};
      const settled=z.array(z.object({work_id:z.string(),authority:z.literal('host'),payload_json:z.string()})).parse(this.db.prepare(
        "SELECT work_id,authority,payload_json FROM bot_work_events WHERE work_run_id=? AND kind='native-terminal-verified' AND causation_id=?").all(row.work_run_id,row.id));
      if(!row.terminal_json||row.state!==expectedTerminal||!equal(JSON.parse(row.terminal_json),actual)||settled.length!==1||settled[0].work_id!==row.work_id||
        !equal(JSON.parse(settled[0].payload_json),{actualTurn:actual,attemptState:row.state}))throw Error('原候选成员缺确切实际终态收据');
    }
    if(owner.id!==o.actorBindingId||owner.work_id!==o.workId||owner.work_run_id!==o.workRunId||owner.node_key!==o.nodeKey||owner.instance_id!==o.memberId||owner.instance_revision_id!==o.memberRevisionId||
      child.project_id!==projectId||child.parent_task_id!==o.parentTaskId||child.cwd!==carrier.path||!equal(carrier,o.carrier)||!equal(target.privateWorkspace,o.carrier)||
      delegation.parent_task_id!==o.parentTaskId||delegation.child_task_id!==o.taskId||delegation.parent_run_id!==row.source_run_id||delegation.request_key!==row.request_key||
      !['active','stopped','failed'].includes(turn.run_state)||!(active&&row.settled_at===null&&turn.run_state==='active'&&turn.status==='started'&&turn.ended_at===null||
        knownTerminal&&row.settled_at!==null&&expectedTerminal!==null&&turn.ended_at!==null))
      throw Error('原候选与实际私有成员、委派、回合或收尾身份不符');
  }
  private requestedCarrier(input:BotAdmissionRequest,row:ExecutionAttemptRow,i:Intent,cwd:string,projectId:string){
    const o=i.owner,caller=this.binding(input.taskId),task=this.task(input.taskId);
    if(input.workId!==o.workId||input.workRunId!==o.workRunId||caller.work_id!==o.workId||caller.work_run_id!==o.workRunId||caller.instance_id!==input.memberId||
      task.project_id!==projectId||task.cwd!==cwd||!this.db.prepare('SELECT 1 FROM agent_turns WHERE turn_id=? AND task_id=?').get(input.turnId,input.taskId))throw Error('原候选不属于当前资源请求');
    if(input.taskId===o.taskId){
      if(caller.id!==o.actorBindingId||input.attemptId!==row.id||input.turnId!==o.turnId||cwd!==o.carrier.path)throw Error('当前原生子成员不是原候选的独立私有载体');
      return;
    }
    if(input.taskId!==o.parentTaskId||caller.id!==row.source_actor_id||caller.node_key!==null||input.attemptId!==null)throw Error('当前资源请求不是原候选负责人');
    const parent=this.d.privateLeads.current({workId:caller.work_id,taskId:input.taskId,memberId:caller.instance_id,revisionId:caller.instance_revision_id});
    if(parent.path!==cwd)throw Error('原负责人实际私有目录不符');
  }
  classify(input:BotAdmissionRequest,workspace:CandidateWorkspaceObservation,cwd:string):CandidateWorkspaceDisposition{
    try{
      if(!isProjectTextCandidateRegistration(this.db,workspace.workspaceId))return {kind:'ordinary'};
      const commits=z.array(z.object({attempt_id:z.string()})).parse(this.db.prepare('SELECT attempt_id FROM agent_commit_provenance WHERE workspace_id=?').all(workspace.workspaceId));
      if(commits.length!==1)throw Error('原候选缺唯一 M14 来源提交');
      const origins=z.array(z.object({id:z.string()})).parse(this.db.prepare('SELECT id FROM bot_execution_attempts WHERE agent_attempt_id=?').all(commits[0].attempt_id));
      if(origins.length!==1)throw Error('原候选的真实尝试来源不唯一');
      const row=this.d.attempts.row(origins[0].id),approved=this.d.approvals.forAttempt(row),intent=originalProjectTextCandidateIntent(this.d.store,row,approved);
      if(!intent||intent.id!==workspace.workspaceId)throw Error('原候选意图与登记工作副本不符');
      const {run}=this.d.plans.hostNode(row.work_run_id,row.node_key);
      this.assertOwner(row,intent,run.project_id);
      this.requestedCarrier(input,row,intent,cwd,run.project_id);
      const candidate=completedProjectTextCandidate(this.d.store,this.d.worktrees,row,intent,approved);
      if(!candidate||candidate.worktree.path!==workspace.path||candidate.projectRoot.path!==workspace.repoRoot||
        [candidate.worktree.path,candidate.checkoutAuthority.path].some(p=>inside(p,cwd)||inside(cwd,p)))throw Error('原已完成宿主候选与当前独立执行目录不可区分');
      return {kind:'artifact',workspaceId:workspace.workspaceId,digest:botCanonicalDigest({intent:intent.digest,approval:approved.receipt,candidate})};
    }catch(error){return {kind:'unverified',reason:error instanceof Error?error.message:'原宿主候选证据不可核'};}
  }
}
