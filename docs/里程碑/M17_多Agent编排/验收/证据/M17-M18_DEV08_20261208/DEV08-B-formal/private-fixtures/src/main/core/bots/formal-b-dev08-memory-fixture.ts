// Explicit synthetic proof adapter over actual SQLite/file/result services. Not production native authorization.
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {expect} from 'vitest';
import {executionFixture} from './formal-b-next-execution-fixture';
import {BotMemoryService,type VerifiedMemoryAuthority} from './memory-service';
import {BotBudgetService} from './budget-service';
import {BotAdmissionService} from './admission-service';
import {BotWorkControl} from './work-control';
import {DirectoryQueue} from '../agent/directory-queue';
import {botCanonicalDigest} from './content-store';
import type {ActualBotActor} from './actor-service';
export const stableDraft={title:'合成已核可复用文档经验',category:'experience' as const,markdown:'稳定经验：文档验收应保留实际确认版摘要及完整结果。'};
export function memoryActor(team:any,m:any):ActualBotActor{return {bindingId:randomUUID(),workId:randomUUID(),projectId:team.projectId,teamId:team.id,memberId:m.id,memberRevisionId:m.revision.id,phase:'accepted',workRunId:randomUUID(),nodeKey:null,taskId:'private-synthetic-task-'+m.id,runId:'private-synthetic-run-'+m.id,turnId:'private-synthetic-turn-'+m.id,nativeBindingId:'private-synthetic-binding-'+m.id,generation:1,nativeSessionId:'private-synthetic-session-'+m.id,nativeTurnId:'private-synthetic-turn-'+m.id,profileId:'fixture',driverId:'codex-app-server'} as ActualBotActor;}
export const memoryScope=(t:any,m:any)=>({projectId:t.projectId,teamId:t.id,owner:{kind:'private' as const,instanceId:m.id}});
export const teamMemoryScope=(t:any)=>({projectId:t.projectId,teamId:t.id,owner:{kind:'team' as const}});
export function verifiedMemoryFixture(){
 const g=executionFixture({withReview:false}),a=g.reserve('one'),child=g.childFor(a.id,g.author),art=g.publish(a.id,child),ev=g.validation(a.id,child,art.ref);expect(g.finish(a.id,child).status).toBe('PASS');const budget=new BotBudgetService(g.works),admissions=new BotAdmissionService(g.store,new DirectoryQueue(g.store),g.actors,g.plans,g.attempts,g.quality,budget,'private-fixture'),control=new BotWorkControl(g.works,g.plans,admissions,g.quality,{canContinue:()=>({ready:false,reason:'not actual native'}),verifyCancellation:()=>null,verifyDelivery:()=>({receiptId:'synthetic-delivery-proof',digest:botCanonicalDigest('synthetic delivery only')})});expect(g.quality.deliveryReadiness(g.runId).ready).toBe(true);const delivered=control.finalizeDelivery(g.runId);expect(delivered.state).toBe('delivered');const s=memoryScope(g.team,g.author),shared=teamMemoryScope(g.team),source={kind:'verified-work' as const,workRunId:g.runId,artifact:art.ref,sourceMemberId:g.author.id,proofId:ev.id,proofDigest:botCanonicalDigest(ev.proof)},flags={read:true,source:true,publish:true};
 const checkSource=(scope:any,src:any,draft:any)=>{try{return flags.source&&scope.projectId===s.projectId&&scope.teamId===s.teamId&&scope.owner.kind==='private'&&scope.owner.instanceId===g.author.id&&botCanonicalDigest(src)===botCanonicalDigest(source)&&draft.title===stableDraft.title&&draft.markdown===stableDraft.markdown&&g.works.getWork(g.originScope).run?.state==='delivered'&&g.repo.exact(g.runId,art.ref).authorId===g.author.id&&botCanonicalDigest(g.evidence.currentEvidence(g.runId,src.proofId).proof)===src.proofDigest&&g.quality.deliveryReadiness(g.runId).ready;}catch{return false;}};
 const authority:VerifiedMemoryAuthority={verifyExperience:checkSource,stillAuthorized:(actor,scope,ref)=>flags.read&&actor.projectId===scope.projectId&&actor.teamId===scope.teamId&&(scope.owner.kind==='team'||scope.owner.instanceId===actor.memberId)&&g.db.prepare("SELECT 1 FROM bot_instances WHERE id=? AND team_id=? AND state='active'").get(actor.memberId,actor.teamId)!==undefined,verifyLeadPublication:(actor,proposal)=>flags.publish&&actor.projectId===g.team.projectId&&actor.teamId===g.team.id&&actor.memberId===g.team.leadInstanceId&&checkSource(s,proposal.source,proposal.draft)};
 const path=join(g.root,'private-memory'),storage=new BotMemoryService(g.db,path,authority),productionLike=new BotMemoryService(g.db,path);return {g,a,child,art,ev,delivered,s,shared,source,flags,authority,storage,productionLike,path,lead:memoryActor(g.team,g.leader),author:memoryActor(g.team,g.author),reviewer:memoryActor(g.team,g.reviewer)};
}
