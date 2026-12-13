import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { botArtifactIdSchema,botArtifactVersionIdSchema,botSubmitArtifactSchema,botInputVersionSchema,type BotArtifactRef,type BotGitCandidate } from '@shared/bot-execution';
import type { BotPlanActor } from '@shared/bot-plan';
import { BotAttemptService,type ExecutionAttemptRow } from './attempt-service';
import { BotArtifactRepository,artifactLogicalPath,gitArtifactProofSchema,type GitArtifactProof } from './artifact-repository';
import { renderArtifact } from './work-markdown';
import { botCanonicalDigest } from './content-store';
import { workEvent } from './work-ledger';
import type { ActualBotActor } from './actor-service';

export interface ArtifactAuthority {
  prepareGit?(actor:ActualBotActor,attempt:ExecutionAttemptRow,candidate:BotGitCandidate,writeRoots:readonly string[]):void;
  verifyGit(actor:ActualBotActor,attempt:ExecutionAttemptRow,candidate:BotGitCandidate):GitArtifactProof;
}
export class BotArtifactService {
  private gitInputs?:(row:ExecutionAttemptRow,proof:GitArtifactProof)=>void;
  private gitIntegration?:(actor:ActualBotActor,row:ExecutionAttemptRow,candidate:BotGitCandidate,proof:GitArtifactProof)=>void;
  constructor(private readonly attempts:BotAttemptService,private readonly repository:BotArtifactRepository,
    private readonly authority?:ArtifactAuthority,private readonly now:()=>number=Date.now){}
  private get db(){return this.repository.db;}
  attachGitInputs(verify:(row:ExecutionAttemptRow,proof:GitArtifactProof)=>void){
    if(this.gitInputs)throw Error('实际集成候选核验器已装配');this.gitInputs=verify;
  }
  attachGitIntegration(verify:NonNullable<BotArtifactService['gitIntegration']>){
    if(this.gitIntegration)throw Error('原宿主 Git 集成核验器已装配');
    this.gitIntegration=verify;
  }
  private proof(actor:ActualBotActor,row:ExecutionAttemptRow,candidate:BotGitCandidate|null,implementation:boolean,integration=false){
    if(!implementation){
      if(candidate!==null)throw new Error('非实现产物不能提交 Git 版本证明');
      return null;
    }
    if(!candidate||!this.authority)throw new Error('缺实现产物真实 Git 候选版本证明');
    const workspace=this.db.prepare("SELECT 1 FROM agent_workspaces WHERE workspace_id=? AND state='ready' AND (task_id=? OR child_task_id=?)").get(candidate.workspaceId,actor.taskId,actor.taskId);
    if(!workspace)throw new Error('实现候选不属于当前实际 M14 工作区');
    const proof=gitArtifactProofSchema.parse(this.authority.verifyGit(actor,row,candidate));
    if(proof.workspaceId!==candidate.workspaceId||proof.commitSha!==candidate.commitSha)throw new Error('真实候选 commit 与请求不符');
    if(proof.nativeCommand?.originalOperationId!==candidate.operationRef)throw Error('原生 Git 命令回执与候选请求不符');
    if(!this.gitInputs)throw Error(integration?'实际集成候选前置版本核验器不可用':'实际实现候选冻结范围核验器不可用');
    this.gitInputs(row,proof);
    if(integration)this.gitIntegration?.(actor,row,candidate,proof);
    return proof;
  }
  submit(source:BotPlanActor,input:unknown){
    const d=botSubmitArtifactSchema.parse(input),{actor,row,current}=this.attempts.verifyActor(source,d.attemptId,'submit-artifact');
    const output=current.node.contract.task.outputs.find(o=>o.key===d.outputKey);
    if(!output)throw new Error('产物不在当前冻结合同中');
    const intentDigest=botCanonicalDigest({outputKey:d.outputKey,sections:d.sections,gitCandidate:d.gitCandidate,attemptId:d.attemptId,inputDigest:row.input_digest,contractDigest:row.contract_digest});
    const original=()=>{
      const existing=this.repository.byRequest(row.id,d.clientRequestId);
      if(existing&&existing.row.intent_digest!==intentDigest)throw new Error('产物原提交键已用于异意图');
      return existing;
    };
    const old=original();if(old)return old.view;
    const logical={node:current.node.contract.ref,outputKey:output.key},artifact=this.repository.output(row.work_run_id,logical),
      prior=artifact?.current_version_id?this.repository.versionRow(artifact,artifact.current_version_id):null;
    if(prior?.attempt_id===row.id)throw new Error('同一尝试的已封存产物不可覆盖；查原提交收据');
    const integration=current.node.contract.task.integration?.outputKey===output.key;
    const access=current.node.contract.task.access;
    if(d.gitCandidate&&output.template.kind==='implementation'&&access.mode==='write'&&access.workspace==='isolated-worktree'&&!integration&&this.authority?.prepareGit){
      renderArtifact(output.template.kind,{},d.sections);
      this.authority.prepareGit(actor,row,d.gitCandidate,access.paths.filter(path=>path.operation==='write').map(path=>path.path));
    }
    const git=this.proof(actor,row,d.gitCandidate,output.template.kind==='implementation',integration);
    const artifactId=artifact?.id??botArtifactIdSchema.parse(randomUUID()),versionId=botArtifactVersionIdSchema.parse(randomUUID()),ordinal=(prior?.ordinal??0)+1,time=this.now();
    const inputs=this.attempts.inputs(row),metadata={
      projectId:current.run.project_id,teamId:current.run.team_id,workId:row.work_id,workRunId:row.work_run_id,planRevisionId:row.plan_revision_id,
      node:current.node.contract.ref,attemptId:row.id,artifactId,versionId,ordinal,outputKey:d.outputKey,artifactType:output.artifactType,
      authorInstanceId:actor.memberId,authorInstanceRevisionId:actor.memberRevisionId,actualActorBindingId:actor.bindingId,actualTaskId:actor.taskId,actualRunId:actor.runId,
      actualTurnId:actor.turnId,nativeBindingId:actor.nativeBindingId,nativeSessionId:actor.nativeSessionId,nativeTurnId:actor.nativeTurnId,
      template:output.template,contractDigest:row.contract_digest,inputDigest:row.input_digest,inputs,gitProof:git,
    };
    const rendered=renderArtifact(output.template.kind,metadata,d.sections),prepared=this.repository.content.prepare(this.repository.owner(row.work_id),[{kind:'artifact',bytes:rendered.bytes}]);
    try{
      return this.db.transaction(()=>{
        const active=this.attempts.activate(source,row.id,'submit-artifact');
        const duplicate=original();if(duplicate)return duplicate.view;
        const currentArtifact=this.repository.output(row.work_run_id,logical);
        if(currentArtifact?.id!==artifact?.id||currentArtifact?.current_version_id!==artifact?.current_version_id)throw new Error('产物当前版本已变化');
        if(botCanonicalDigest(this.proof(active.actor,active.row,d.gitCandidate,output.template.kind==='implementation',integration))!==botCanonicalDigest(git))throw new Error('真实 Git 候选在提交时已变化');
        this.repository.content.register(prepared);const ref=prepared.objects[0].ref;
        if(!artifact)this.db.prepare('INSERT INTO bot_artifacts(id,work_id,work_run_id,node_key,output_key,created_at) VALUES(?,?,?,?,?,?)').run(artifactId,row.work_id,row.work_run_id,row.node_key,d.outputKey,time);
        this.db.prepare('INSERT INTO bot_artifact_versions(id,artifact_id,ordinal,attempt_id,author_id,actor_binding_id,source_task_id,source_run_id,source_turn_id,client_request_id,intent_digest,artifact_type,template_json,content_id,content_ref_json,relative_path,digest,inputs_json,git_proof_json,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
          .run(versionId,artifactId,ordinal,row.id,actor.memberId,actor.bindingId,actor.taskId,actor.runId,actor.turnId,d.clientRequestId,intentDigest,output.artifactType,
            JSON.stringify(rendered.template),ref.id,JSON.stringify(ref),artifactLogicalPath(output.template.kind,artifactId,ordinal),ref.digest,JSON.stringify(inputs),git===null?null:JSON.stringify(git),time);
        this.db.prepare('UPDATE bot_artifacts SET current_version_id=? WHERE id=?').run(versionId,artifactId);
        workEvent(this.db,row.work_id,row.work_run_id,'artifact-version-submitted','host',versionId,{artifactId,ordinal,attemptId:row.id,digest:ref.digest,previousVersionId:prior?.id??null},time);
        // Already completed downstream evidence is stale when its exact
        // input chain contains the former version. Never rewrite an active
        // or unknown attempt to "complete"; its original operation remains.
        if(prior)this.invalidateSettledConsumers(row,prior.id,versionId,time);
        return this.repository.exact(row.work_run_id,{artifactId,versionId,ordinal,digest:ref.digest},true);
      }).immediate();
    }finally{this.repository.content.abort(prepared.operationId);}
  }
  private invalidateSettledConsumers(row:ExecutionAttemptRow,oldVersionId:string,newVersionId:string,time:number){
    const candidates=z.array(z.object({id:z.string(),node_key:z.string(),inputs_json:z.string(),state:z.string()})).parse(this.db.prepare(`SELECT a.id,a.node_key,a.inputs_json,a.state FROM bot_execution_attempts a
      JOIN (SELECT node_key,MAX(ordinal) AS n FROM bot_execution_attempts WHERE work_run_id=? GROUP BY node_key) latest ON latest.node_key=a.node_key AND latest.n=a.ordinal
      WHERE a.work_run_id=? AND a.id<>?`).all(row.work_run_id,row.work_run_id,row.id));
    const inputsSchema=z.array(botInputVersionSchema);
    const run=z.object({current_plan_revision_id:z.string()}).parse(this.db.prepare('SELECT current_plan_revision_id FROM bot_work_runs WHERE id=?').get(row.work_run_id));
    for(const candidate of candidates){
      const inputs=inputsSchema.parse(JSON.parse(candidate.inputs_json));
      try{this.repository.assertInputsCurrent(row.work_run_id,inputs);}catch{
        const changed=this.db.prepare("UPDATE bot_plan_nodes SET state='blocked',version=version+1 WHERE plan_revision_id=? AND node_key=? AND state IN ('complete','waiting-gate')").run(run.current_plan_revision_id,candidate.node_key);
        // Active/unknown remains its real execution identity; event records
        // stale dependency without asserting safe stopping or re-dispatch.
        workEvent(this.db,row.work_id,row.work_run_id,'artifact-input-stale','host',newVersionId,{affectedAttemptId:candidate.id,nodeKey:candidate.node_key,blockedSettled:changed.changes===1,oldVersionId,newVersionId},time);
      }
    }
  }
  getExactForUser(workRunId:string,ref:BotArtifactRef){return this.repository.exact(workRunId,ref);}
}
