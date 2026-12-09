import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import { botDigestSchema,botInstanceIdSchema,botInstanceRevisionIdSchema,botReferenceIdSchema } from '@shared/bot-config';
import { botPlanRevisionIdSchema,botRequirementRevisionIdSchema,botWorkIdSchema,botWorkRunIdSchema } from '@shared/bot-work';
import { botPlanNodeKey,botPlanNodeRefSchema } from '@shared/bot-plan';
import { botAttemptIdSchema,botHandoffProposalOutputSchema,botProposeHandoffSchema,type BotInputVersion } from '@shared/bot-execution';
import type { ActualBotActor,BotActorService } from './actor-service';
import type { ExecutionAttemptRow } from './attempt-service';
import type { BotArtifactRepository } from './artifact-repository';
import type { BotPlanService } from './plan-service';
import { botCanonicalDigest } from './content-store';
import { markdownTemplate } from './work-markdown';
import { workEvent } from './work-ledger';

type Current=ReturnType<BotPlanService['hostNode']>;
type Frozen=ReturnType<BotActorService['snapshot']>;
type Node=Current['node'];
type Output=z.infer<typeof botHandoffProposalOutputSchema>;
type ProposalInput=z.infer<typeof botProposeHandoffSchema>;
const intentSchema=z.object({
  workId:botWorkIdSchema,workRunId:botWorkRunIdSchema,planRevisionId:botPlanRevisionIdSchema,requirementRevisionId:botRequirementRevisionIdSchema,
  clientRequestId:botReferenceIdSchema,
  source:z.object({attemptId:botAttemptIdSchema,planRevisionId:botPlanRevisionIdSchema,nodeKey:z.string(),contractDigest:botDigestSchema,
    memberId:botInstanceIdSchema,memberRevisionId:botInstanceRevisionIdSchema,actorBindingId:z.string().uuid(),
    taskId:botReferenceIdSchema,runId:botReferenceIdSchema,turnId:botReferenceIdSchema}).strict(),
  target:z.object({node:botPlanNodeRefSchema,nodeKey:z.string(),contractDigest:botDigestSchema,memberId:botInstanceIdSchema,memberRevisionId:botInstanceRevisionIdSchema}).strict(),
  outputs:botProposeHandoffSchema.shape.outputs,
}).strict();
const receiptSchema=z.object({schema:z.literal('member-handoff-proposal/v1'),id:z.string().uuid(),requestKey:botReferenceIdSchema,
  intentDigest:botDigestSchema,intent:intentSchema,createdAt:z.number().int()}).strict();
export type MemberHandoffProposal=z.infer<typeof receiptSchema>;
type Intent=z.infer<typeof intentSchema>;
export function memberHandoffProvenance(p:MemberHandoffProposal){
  // Do not forward the originating model's arbitrary client key. Only this
  // exact host-checked data projection is part of the recipient's handoff.
  return {id:p.id,intentDigest:p.intentDigest,planRevisionId:p.intent.planRevisionId,requirementRevisionId:p.intent.requirementRevisionId,
    source:p.intent.source,target:p.intent.target,outputs:p.intent.outputs};
}
export type MemberHandoffProvenance=ReturnType<typeof memberHandoffProvenance>;
const kind='member-handoff-proposed';
const linkedKind='member-handoff-linked';
const sourceOutputKeys=(source:ExecutionAttemptRow,target:Node)=>target.contract.task.inputs.flatMap(i=>i.kind==='output'&&botPlanNodeKey(i.source.node)===source.node_key?[i.source.outputKey]:[]);
const normalOutputs=(outputs:Output[])=>outputs.map(o=>({...o,focusSections:[...o.focusSections].sort()})).sort((a,b)=>a.outputKey.localeCompare(b.outputKey));
const requestKey=(i:Intent)=>'handoff-proposal-'+botCanonicalDigest({workRunId:i.workRunId,planRevisionId:i.planRevisionId,sourceAttemptId:i.source.attemptId,target:i.target.nodeKey});
const intentDigest=(i:Intent)=>botCanonicalDigest(i);

/** A proposal can only reference already authorized data edges in the current
 * sealed plan. No target scope, task, node state, or execution is created. */
export function memberHandoffTargets(actor:ActualBotActor,source:ExecutionAttemptRow,current:Current,frozen:Frozen){
  if(actor.phase!=='accepted'||actor.nodeKey!==source.node_key||!source.delegation_id||source.member_id!==actor.memberId||source.member_revision_id!==actor.memberRevisionId||
    actor.workRunId!==source.work_run_id||current.run.id!==source.work_run_id||current.node.row.contract_digest!==source.contract_digest)return [];
  return current.nodes.flatMap(n=>{
    if(n.row.instance_id===source.member_id||!n.contract.dependencies.includes(source.node_key))return [];
    const member=frozen.team.allMemberBindings.find(m=>m.id===n.row.instance_id&&m.state==='active');
    const outputKeys=sourceOutputKeys(source,n);
    if(!member||!outputKeys.length)return [];
    return [{node:n.contract.ref,nodeKey:n.row.node_key,contractDigest:n.row.contract_digest,memberId:member.id,memberRevisionId:member.revisionId,outputKeys}];
  });
}

function assertOutputs(artifacts:BotArtifactRepository,source:ExecutionAttemptRow,actorBindingId:string,target:Node,outputs:Output[]){
  const required=sourceOutputKeys(source,target);
  if(!required.length||new Set(required).size!==outputs.length||outputs.some(o=>!required.includes(o.outputKey)))throw Error('交接必须包含此目标合同实际需要的本节点产物');
  for(const value of outputs){
    const artifact=artifacts.exact(source.work_run_id,value.artifact,true);
    if(artifact.workId!==source.work_id||artifact.nodeKey!==source.node_key||artifact.outputKey!==value.outputKey||artifact.attemptId!==source.id||
      artifact.authorId!==source.member_id||artifact.actorBindingId!==actorBindingId||artifact.source.taskId!==source.agent_task_id||
      artifact.source.runId!==source.agent_run_id||artifact.source.turnId!==source.agent_turn_id)throw Error('不能交接非本人本次实际提交的当前产物');
    const input=target.contract.task.inputs.find(i=>i.kind==='output'&&botPlanNodeKey(i.source.node)===source.node_key&&i.source.outputKey===value.outputKey);
    if(!input||input.kind!=='output'||input.artifactType!==artifact.artifactType||value.focusSections.some(key=>!markdownTemplate(artifact.template.kind).sections.some(([id])=>id===key)))
      throw Error('交接产物类型或说明段落不属于冻结合同');
  }
}

function parseReceipt(raw:unknown,key:string){
  const r=receiptSchema.parse(raw);
  if(r.requestKey!==key||requestKey(r.intent)!==key||intentDigest(r.intent)!==r.intentDigest)throw Error('直接交接提案原键或摘要不符');
  return r;
}

/** Existing Work event ledger is the immutable authority. One transaction
 * records one intent; a different client key cannot replace its facts. */
export function recordMemberHandoff(db:Database.Database,artifacts:BotArtifactRepository,actor:ActualBotActor,source:ExecutionAttemptRow,current:Current,
  frozen:Frozen,input:ProposalInput,targetPrior:ExecutionAttemptRow|null,priorInputs:BotInputVersion[],time:number){
  if(!db.inTransaction||input.attemptId!==source.id||source.state!=='active'||source.agent_task_id!==actor.taskId||source.agent_run_id!==actor.runId||source.agent_turn_id!==actor.turnId)throw Error('交接提案须来自已提交产物的实际活动成员');
  const key=botPlanNodeKey(input.target),target=memberHandoffTargets(actor,source,current,frozen).find(t=>t.nodeKey===key),node=current.nodes.find(n=>n.row.node_key===key);
  if(!target||!node)throw Error('目标不是本成员在当前计划中的合法直接下游');
  const outputs=normalOutputs(input.outputs);
  assertOutputs(artifacts,source,actor.bindingId,node,outputs);
  const intent=intentSchema.parse({workId:source.work_id,workRunId:source.work_run_id,planRevisionId:current.run.current_plan_revision_id,requirementRevisionId:current.work.requirement.id,
    clientRequestId:input.clientRequestId,source:{attemptId:source.id,planRevisionId:source.plan_revision_id,nodeKey:source.node_key,contractDigest:source.contract_digest,
      memberId:source.member_id,memberRevisionId:source.member_revision_id,actorBindingId:actor.bindingId,taskId:actor.taskId,runId:actor.runId,turnId:actor.turnId},
    target:{node:target.node,nodeKey:target.nodeKey,contractDigest:target.contractDigest,memberId:target.memberId,memberRevisionId:target.memberRevisionId},outputs});
  const originalKey=requestKey(intent),digest=intentDigest(intent);
  const previous=db.prepare("SELECT payload_json FROM bot_work_events WHERE work_id=? AND work_run_id=? AND kind=? AND authority='host' AND causation_id=?").all(source.work_id,source.work_run_id,kind,originalKey) as {payload_json:string}[];
  if(previous.length>1)throw Error('直接交接提案原键不唯一');
  if(previous.length){
    const old=parseReceipt(JSON.parse(previous[0].payload_json),originalKey);
    if(old.intentDigest!==digest)throw Error('目标已有本成员原交接提案，不能替换版本或意图');
    return old;
  }
  if(db.prepare(`SELECT 1 FROM bot_work_events WHERE work_id=? AND work_run_id=? AND kind=? AND authority='host'
      AND json_extract(payload_json,'$.intent.source.attemptId')=? AND json_extract(payload_json,'$.intent.clientRequestId')=?`).get(source.work_id,source.work_run_id,kind,source.id,input.clientRequestId))throw Error('原交接请求已关联其他意图');
  if(targetPrior&&(targetPrior.settled_at===null||!['completed','failed','blocked','cancelled'].includes(targetPrior.state)||outputs.every(o=>priorInputs.some(i=>i.kind==='artifact'&&botPlanNodeKey(i.source.node)===source.node_key&&i.source.outputKey===o.outputKey&&botCanonicalDigest(i.artifact)===botCanonicalDigest(o.artifact)))))
    throw Error('目标已拥有此交接或尚未安全收尾，不能补造派发前提案');
  const receipt:MemberHandoffProposal={schema:'member-handoff-proposal/v1',id:randomUUID(),requestKey:originalKey,intentDigest:digest,intent,createdAt:time};
  workEvent(db,source.work_id,source.work_run_id,kind,'host',originalKey,receipt,time);
  return receipt;
}

/** Called only inside the existing target preparation flow, after the real
 * quality/dependency gates have resolved the complete current input set. */
export function currentMemberHandoffs(db:Database.Database,artifacts:BotArtifactRepository,actors:BotActorService,current:Current,frozen:Frozen,inputs:BotInputVersion[],
  attempt:(id:string)=>ExecutionAttemptRow,latest:(id:string,key:string)=>ExecutionAttemptRow|null){
  const {run,node}=current,receiver=frozen.team.allMemberBindings.find(m=>m.id===node.row.instance_id&&m.state==='active');
  if(!receiver)return [];
  const rows=db.prepare(`SELECT causation_id,payload_json FROM bot_work_events WHERE work_id=? AND work_run_id=? AND kind=? AND authority='host'
    AND json_extract(payload_json,'$.intent.planRevisionId')=? AND json_extract(payload_json,'$.intent.target.nodeKey')=? ORDER BY seq`).all(run.work_id,run.id,kind,run.current_plan_revision_id,node.row.node_key) as {causation_id:string;payload_json:string}[];
  const result:MemberHandoffProposal[]=[];
  for(const row of rows){
    const r=parseReceipt(JSON.parse(row.payload_json),row.causation_id),i=r.intent,s=i.source;
    if(i.workId!==run.work_id||i.workRunId!==run.id||i.requirementRevisionId!==current.work.requirement.id||i.target.contractDigest!==node.row.contract_digest||
      i.target.memberId!==receiver.id||i.target.memberRevisionId!==receiver.revisionId||botPlanNodeKey(i.target.node)!==node.row.node_key||!node.contract.dependencies.includes(s.nodeKey))continue;
    const source=attempt(s.attemptId),sourceNode=current.nodes.find(n=>n.row.node_key===s.nodeKey);
    if(!sourceNode||sourceNode.row.contract_digest!==s.contractDigest||sourceNode.row.instance_id!==s.memberId||source.work_id!==run.work_id||source.work_run_id!==run.id||source.plan_revision_id!==s.planRevisionId||
      source.node_key!==s.nodeKey||source.contract_digest!==s.contractDigest||source.member_id!==s.memberId||source.member_revision_id!==s.memberRevisionId||source.state!=='completed'||source.settled_at===null||
      source.agent_task_id!==s.taskId||source.agent_run_id!==s.runId||source.agent_turn_id!==s.turnId||latest(run.id,s.nodeKey)?.id!==source.id)continue;
    // Historical execution is not a new live source. It can provide data
    // provenance only while its exact original actor binding is still valid.
    try{
      const owner=actors.hostBindingForTask(s.taskId);
      if(!owner||owner.binding.id!==s.actorBindingId||owner.binding.work_id!==run.work_id||owner.binding.work_run_id!==run.id||owner.binding.node_key!==s.nodeKey||
        owner.binding.instance_id!==s.memberId||owner.binding.instance_revision_id!==s.memberRevisionId||
        !db.prepare('SELECT 1 FROM tasks t JOIN agent_tasks a ON t.id=a.task_id WHERE t.id=? AND t.project_id=? AND t.archived_at IS NULL AND a.archived_at IS NULL').get(s.taskId,run.project_id))continue;
    }catch{continue;}
    if(!i.outputs.every(o=>inputs.some(v=>v.kind==='artifact'&&botPlanNodeKey(v.source.node)===s.nodeKey&&v.source.outputKey===o.outputKey&&botCanonicalDigest(v.artifact)===botCanonicalDigest(o.artifact))))continue;
    assertOutputs(artifacts,source,s.actorBindingId,node,i.outputs);
    result.push(r);
  }
  return result;
}

export function linkMemberHandoffs(db:Database.Database,workId:ExecutionAttemptRow['work_id'],runId:ExecutionAttemptRow['work_run_id'],attemptId:string,
  handoffId:string,proposals:readonly MemberHandoffProposal[],time:number){
  for(const r of proposals){
    // A legitimate subsequent attempt can inherit the identical current
    // provenance. One target attempt can consume it only once.
    if(db.prepare(`SELECT 1 FROM bot_work_events WHERE work_id=? AND work_run_id=? AND kind=? AND authority='host' AND causation_id=?
        AND json_extract(payload_json,'$.attemptId')=?`).get(workId,runId,linkedKind,r.id,attemptId))throw Error('原尝试已关联该成员交接提案');
    workEvent(db,workId,runId,linkedKind,'host',r.id,{proposalId:r.id,proposalDigest:r.intentDigest,attemptId,handoffId},time);
  }
}
