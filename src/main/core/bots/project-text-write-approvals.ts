import { z } from 'zod';
import { botDigestSchema,botInstanceIdSchema,botInstanceRevisionIdSchema,botReferenceIdSchema,botTeamIdSchema } from '@shared/bot-config';
import { botConfirmationIdSchema,botPlanRevisionIdSchema,botWorkIdSchema,botWorkRunIdSchema } from '@shared/bot-work';
import type { AgentStore } from '../agent/agent-store';
import type { BotActorService } from './actor-service';
import type { ExecutionAttemptRow } from './attempt-service';
import type { BotPlanService } from './plan-service';
import { botCanonicalDigest } from './content-store';
import { botExecutionCandidateSchema } from './launch-service';
import { BotProjectSnapshotInputs,projectTextWorktreeAccess } from './project-snapshot-inputs';
import { projectTextWriteGrantSchema } from './project-text-worktree';
import { workEvent } from './work-ledger';

const approvalSchema=z.object({
  workId:botWorkIdSchema,projectId:botReferenceIdSchema,teamId:botTeamIdSchema,
  planId:botPlanRevisionIdSchema,planDigest:botDigestSchema,confirmationId:botConfirmationIdSchema,
  nodeKey:botReferenceIdSchema,memberId:botInstanceIdSchema,memberRevisionId:botInstanceRevisionIdSchema,
  grant:projectTextWriteGrantSchema,
}).strict();
type Approval=z.infer<typeof approvalSchema>;
const equal=(a:unknown,b:unknown)=>botCanonicalDigest(a)===botCanonicalDigest(b);
const eventKind='project-text-write-approved';
const digestRecord=z.object({approval:approvalSchema,digest:botDigestSchema,snapshotId:z.string()}).strict();

/** The host preflight must independently establish this exact WRITE scope
 * in both authorization and enforced-access. This is not a renderer/model
 * grant and a plan's requested paths alone never imply it. */
export function projectTextWriteApprovalEvidence(raw:unknown){
  const a=approvalSchema.parse(raw);
  return {id:'project-text-write:'+botCanonicalDigest({work:a.workId,plan:a.planId,node:a.nodeKey,member:a.memberId}),digest:botCanonicalDigest(a)};
}

/** Original accepted write scope. Registration is only possible inside the
 * original Work acceptance transaction; observing a retained scope is read
 * only and cannot approve a new node, revision, request or native permission. */
export class BotProjectTextWriteApprovals{
  constructor(private readonly store:AgentStore,private readonly plans:BotPlanService,private readonly actors:BotActorService,
    private readonly snapshots=new BotProjectSnapshotInputs(),private readonly now:()=>number=Date.now){}
  private get db(){return this.store.sqlite;}
  private scope(runId:string,snapshotId:string,a:Approval,accepting:boolean){
    const run=z.object({id:botWorkRunIdSchema,work_id:botWorkIdSchema,project_id:botReferenceIdSchema,team_id:botTeamIdSchema,
      snapshot_id:z.string(),launch_id:z.string(),launch_receipt_id:z.string(),confirmation_id:botConfirmationIdSchema,
      requirement_revision_id:z.string(),requirement_digest:botDigestSchema,state:z.string(),ended_at:z.number().nullable()}).parse(
      this.db.prepare('SELECT * FROM bot_work_runs WHERE id=?').get(runId));
    const launch=z.object({id:z.string(),work_id:botWorkIdSchema,state:z.enum(['prepared','accepted','rejected']),receipt_id:z.string().nullable(),work_run_id:z.string().nullable(),
      candidate_json:z.string(),candidate_digest:botDigestSchema}).parse(
      this.db.prepare('SELECT * FROM bot_launch_preparations WHERE id=?').get(run.launch_id));
    const work=z.object({state:z.enum(['confirmed','accepted']),confirmation_id:botConfirmationIdSchema,directory_id:botReferenceIdSchema,project_id:botReferenceIdSchema,team_id:botTeamIdSchema}).parse(
      this.db.prepare('SELECT * FROM bot_works WHERE id=?').get(a.workId));
    if(run.work_id!==a.workId||run.project_id!==a.projectId||run.team_id!==a.teamId||run.snapshot_id!==snapshotId||run.confirmation_id!==a.confirmationId||
      work.project_id!==a.projectId||work.team_id!==a.teamId||work.confirmation_id!==a.confirmationId||launch.work_id!==a.workId||
      !this.db.prepare("SELECT 1 FROM bot_work_confirmations WHERE id=? AND work_id=? AND requirement_revision_id=? AND requirement_digest=? AND actor_ref='local-user'")
        .get(a.confirmationId,a.workId,run.requirement_revision_id,run.requirement_digest))throw Error('原项目文本写入的用户确认、项目、团队或运行范围不符');
    if(accepting){
      if(work.state!=='confirmed'||run.state!=='awaiting-continue'||launch.state!=='prepared'||launch.receipt_id!==null||launch.work_run_id!==null||run.ended_at!==null)
        throw Error('项目文本授权必须在原正式受理边界登记');
    }else{
      if(work.state!=='accepted'||launch.state!=='accepted'||launch.receipt_id!==run.launch_receipt_id||launch.work_run_id!==run.id)
        throw Error('原项目文本写入缺实际接受收据');
      const events=this.db.prepare("SELECT payload_json FROM bot_work_events WHERE work_id=? AND work_run_id=? AND kind='launch-accepted' AND authority='host' AND causation_id=?").all(a.workId,run.id,launch.id);
      const event=z.object({receiptId:z.string(),snapshotId:z.string(),plan:z.object({id:z.string(),digest:botDigestSchema}).strict(),confirmationId:botConfirmationIdSchema}).strict();
      if(events.length!==1||!equal(event.parse(JSON.parse(z.object({payload_json:z.string()}).parse(events[0]).payload_json)),
        {receiptId:run.launch_receipt_id,snapshotId,plan:{id:a.planId,digest:a.planDigest},confirmationId:a.confirmationId}))throw Error('原项目文本写入缺唯一原受理事件');
    }
    const frozen=this.actors.snapshot(run.id,a.workId),prepared=botExecutionCandidateSchema.parse(JSON.parse(launch.candidate_json)),member=frozen.team.allMemberBindings.find(m=>m.id===a.memberId),
      current=this.plans.hostNode(run.id,a.nodeKey),access=current.node.contract.task.access;
    const {proof:preparedProof,...preparedConfig}=prepared,{proof:frozenProof,...frozenConfig}=frozen;
    const evidence=projectTextWriteApprovalEvidence(a),root=a.grant.snapshot.root,paths=[...a.grant.writePaths].sort();
    const explicitlyApproved=(proof:typeof frozenProof)=>(['authorization','enforced-access'] as const).every(key=>{
      const check=proof.checks.find(c=>c.key===key);return check?.state==='verified'&&check.evidence.filter(e=>e.id===evidence.id).length===1&&check.evidence.some(e=>equal(e,evidence));
    });
    if(frozen.project.id!==a.projectId||frozen.team.id!==a.teamId||frozen.requirement.confirmationId!==a.confirmationId||frozen.requirement.revisionId!==run.requirement_revision_id||
      frozen.requirement.digest!==run.requirement_digest||!equal(frozen.plan,{id:a.planId,digest:a.planDigest})||!equal(frozen.directory.actual,root)||!equal(frozen.directory.registered,root)||
      frozen.directory.registeredId!==work.directory_id||member?.state!=='active'||member.revisionId!==a.memberRevisionId||current.plan.id!==a.planId||current.plan.digest!==a.planDigest||
      current.node.row.instance_id!==a.memberId||!projectTextWorktreeAccess(access)||a.grant.nodeKey!==a.nodeKey||!equal(paths,access.paths.map(p=>p.path).sort())||
      a.grant.snapshot.files.some(f=>f.nodeKey!==a.nodeKey)||!equal(paths,a.grant.snapshot.files.map(f=>f.path).sort())||
      botCanonicalDigest(prepared)!==launch.candidate_digest||!equal(preparedConfig,frozenConfig)||preparedProof.executionFactsDigest!==frozenProof.executionFactsDigest||
      !explicitlyApproved(preparedProof)||!explicitlyApproved(frozenProof)||
      !this.db.prepare('SELECT 1 FROM project_dirs d JOIN projects p ON d.project_id=p.id WHERE d.id=? AND d.project_id=? AND d.path=? AND p.archived_at IS NULL').get(work.directory_id,a.projectId,root.path))
      throw Error('原封存计划、实际成员、冻结项目或独立写入授权证明不可核');
    return {run,current};
  }
  registerAccepted(runId:string,snapshotId:string,raw:unknown){
    if(!this.db.inTransaction)throw Error('项目文本授权须与原 Work 受理同事务');
    const approval=approvalSchema.parse(raw),{run}=this.scope(runId,snapshotId,approval,true),evidence=projectTextWriteApprovalEvidence(approval);
    if(this.db.prepare('SELECT 1 FROM bot_work_events WHERE work_run_id=? AND kind=? AND causation_id=?').get(run.id,eventKind,approval.nodeKey))throw Error('原项目文本写入授权已有登记');
    const actual=this.snapshots.capture(approval.grant.snapshot.root.path,[{nodeKey:approval.nodeKey,paths:approval.grant.writePaths}]);
    if(!equal(actual,approval.grant.snapshot))throw Error('受理期间原项目文本写入基线已变化');
    workEvent(this.db,approval.workId,run.id,eventKind,'host',approval.nodeKey,{approval,digest:evidence.digest,snapshotId},this.now());
  }
  forAttempt(row:ExecutionAttemptRow){
    const events=this.db.prepare('SELECT id,authority,payload_json FROM bot_work_events WHERE work_id=? AND work_run_id=? AND kind=? AND causation_id=?').all(row.work_id,row.work_run_id,eventKind,row.node_key);
    if(events.length!==1)throw Error('原尝试缺唯一已接受项目文本写入授权');
    const event=z.object({id:z.string(),authority:z.literal('host'),payload_json:z.string()}).parse(events[0]),{approval,digest,snapshotId}=digestRecord.parse(JSON.parse(event.payload_json));
    const {current}=this.scope(row.work_run_id,snapshotId,approval,false);
    if(projectTextWriteApprovalEvidence(approval).digest!==digest||approval.workId!==row.work_id||approval.planId!==row.plan_revision_id||approval.nodeKey!==row.node_key||
      approval.memberId!==row.member_id||approval.memberRevisionId!==row.member_revision_id||current.node.row.contract_digest!==row.contract_digest)
      throw Error('原尝试与冻结项目文本写入授权不符');
    return {receipt:{id:event.id,digest},grant:approval.grant};
  }
}
