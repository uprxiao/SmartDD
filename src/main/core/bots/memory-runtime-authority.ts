import type {BotMemoryScope,BotMemorySource,BotMemoryDraft} from '@shared/bot-memory';
import type {BotArtifactRef} from '@shared/bot-execution';
import type {ActualBotActor,BotActorService} from './actor-service';
import type {BotContextRuntime} from './context-runtime';
import {botActorContextIdentity} from './context-runtime';
import type {BotPlanService} from './plan-service';
import type {BotArtifactRepository} from './artifact-repository';
import type {BotAttemptService} from './attempt-service';
import type {BotEvidenceService} from './evidence-service';
import type {BotQualityService} from './quality-service';
import type {BotMemoryService,VerifiedMemoryAuthority} from './memory-service';
import {botCanonicalDigest} from './content-store';
type VerifiedSource=Extract<BotMemorySource,{kind:'verified-work'}>;

/** Automatically retain only a host-derived, non-sensitive process lesson
 * from an actual completed and currently verified artifact. Never copy
 * arbitrary model prose, project content, private files or new policy into
 * automatic memory. The source and actual evidence remain auditable. */
export class BotMemoryRuntimeAuthority implements VerifiedMemoryAuthority{
  constructor(private readonly d:{actors:BotActorService;runtime:Pick<BotContextRuntime,'authorize'>;plans:BotPlanService;artifacts:BotArtifactRepository;attempts:BotAttemptService;evidence:BotEvidenceService;quality:BotQualityService}){}
  private candidate(runId:string,ref:BotArtifactRef){
    const actual=this.d.plans.hostRun(runId),artifact=this.d.artifacts.exact(runId,ref,true),attempt=this.d.attempts.row(artifact.attemptId);
    if(attempt.work_run_id!==runId||attempt.member_id!==artifact.authorId||!this.d.attempts.terminalVerified(attempt))throw new Error('实际原作者终态不可核');
    const member=this.d.artifacts.db.prepare("SELECT 1 FROM bot_instances b JOIN bot_teams t ON t.id=b.team_id JOIN projects p ON p.id=t.project_id WHERE b.id=? AND t.id=? AND t.project_id=? AND b.state='active' AND t.state='active' AND p.archived_at IS NULL")
      .get(artifact.authorId,actual.run.team_id,actual.run.project_id);
    if(!member)throw new Error('实际成员或原项目授权已撤回');
    const gate=this.d.quality.nodeGate(runId,artifact.nodeKey);
    if(gate.status!=='PASS'||gate.attempt?.id!==attempt.id||!gate.artifacts.some(a=>a.ref.versionId===ref.versionId))throw new Error('当前原成果未取得实际验证通过');
    const evidenceIds=[...new Set([...gate.validation.flatMap(v=>v.evidenceIds),...gate.gates.flatMap(g=>g.evidenceIds)])].sort();
    if(!evidenceIds.length)throw new Error('没有实际原始验证证据，不产生自动经验');
    const evidence=evidenceIds.map(id=>this.d.evidence.currentEvidence(runId,id));
    if(evidence.some(e=>e.proof.fullOutput?.complete!==true))throw new Error('实际验证原件不完整');
    const proofDigest=botCanonicalDigest({target:artifact.ref,attemptId:attempt.id,evidence:evidence.map(e=>({id:e.id,proof:e.proof})),validation:gate.validation,checks:gate.gates});
    const count=gate.validation.filter(v=>v.status==='PASS').length,dimensions=gate.gates.flatMap(g=>g.dimensions??[]).filter(d=>d.verdict==='PASS').length;
    const memory:BotMemoryDraft={title:'已验证执行经验 '+artifact.ref.versionId.slice(0,12),category:'experience',
      markdown:'# 可复用的检查顺序\n本次准确版本通过 '+count+' 项宿主验证；取得 '+dimensions+' 个独立复核通过维度（没有适用维度时为 0）。\n\n后续类似任务先核当前输入与目标版本，保存实际执行原件，再确认每个适用验收与独立维度；不把历史通过、无适用复核或本经验视为新工作授权。\n\n本条仅提炼实际可复用检查顺序，不保存原业务内容、凭据、个人信息、项目规则或供应商输出。'};
    const source:VerifiedSource={kind:'verified-work',workRunId:actual.run.id,artifact:artifact.ref,sourceMemberId:artifact.authorId,proofId:evidence[0].id,proofDigest};
    const scope:BotMemoryScope={projectId:actual.run.project_id,teamId:actual.run.team_id,owner:{kind:'private',instanceId:artifact.authorId}};
    return {scope,source,memory};
  }
  verifyExperience(scope:BotMemoryScope,source:VerifiedSource,draft:BotMemoryDraft){
    try{const c=this.candidate(source.workRunId,source.artifact);return botCanonicalDigest(c)===botCanonicalDigest({scope,source,memory:draft});}catch{return false;}
  }
  private current(actor:ActualBotActor,action:string){
    try{const actual=this.d.actors.resolve({taskId:actor.taskId,runId:actor.runId,turnId:actor.turnId});
      return botCanonicalDigest(actual)===botCanonicalDigest(actor)&&this.d.runtime.authorize(botActorContextIdentity(actual),action);
    }catch{return false;}
  }
  stillAuthorized(actor:ActualBotActor,scope:BotMemoryScope,_reference:{id:string;revisionId:string;digest:string}){
    return scope.projectId===actor.projectId&&scope.teamId===actor.teamId&&(scope.owner.kind==='team'||scope.owner.instanceId===actor.memberId)&&this.current(actor,'read-memory');
  }
  verifyLeadPublication(actor:ActualBotActor,proposal:{id:string;source:BotMemorySource;draft:BotMemoryDraft}){
    if(proposal.source.kind!=='verified-work'||proposal.draft.category!=='experience'||!this.current(actor,'publish-memory'))return false;
    if(this.d.artifacts.db.prepare('SELECT lead_instance_id FROM bot_teams WHERE id=? AND project_id=? AND state=\'active\'').pluck().get(actor.teamId,actor.projectId)!==actor.memberId)return false;
    return this.verifyExperience({projectId:actor.projectId,teamId:actor.teamId,owner:{kind:'private',instanceId:proposal.source.sourceMemberId}},proposal.source,proposal.draft);
  }
  captureReady(runId:string,memory:BotMemoryService){
    const result=[];
    for(const artifact of this.d.artifacts.listCurrent(runId)){
      try{const c=this.candidate(runId,artifact.ref);result.push(memory.captureVerified(c.scope,c.memory,c.source));}
      catch{/* Missing eligibility or a racing revision retains its original source and never invents a memory. */}
    }
    return result;
  }
}
