// Private U/I local production context projection and fail-closed gate. Native identities are synthetic SQLite rows only; no process launch.
import {it,expect} from 'vitest';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {readFileSync,renameSync} from 'node:fs';
import {executionFixture,planFixture} from './formal-b-next-execution-fixture';
import {officialPlanFixture,activateOfficial} from './formal-b-dev09-official-fixture';
import {BotContextRuntime} from './context-runtime';
import {AgentRunService} from '../agent/agent-run-service';
import {DirectoryQueue} from '../agent/directory-queue';
import {BotBudgetService} from './budget-service';
import {BotAdmissionService} from './admission-service';
import {record,sha} from './formal-b-fixture';

function runtime(g:any,officialMethods=g.methodStore){
 const runs=new AgentRunService({store:g.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'only-private-no-process',pid:process.pid,startedAt:null}});
 const budget=new BotBudgetService(g.works);
 const admissions=new BotAdmissionService(g.store,new DirectoryQueue(g.store),g.actors,g.plans,g.attempts,g.quality,budget,'no-native-authority');
 return {runs,admissions,ctx:new BotContextRuntime({store:g.store,runs,actors:g.actors,teams:g.teams,works:g.works,plans:g.plans,attempts:g.attempts,artifacts:g.repo,admissions,officialMethods})};
}
it('B060 B061 B071 B072 B080 actual selected package bytes and exact current handoff projection, missing support during work blocks and restoring exact original never creates new attempt',()=>{
 const f=officialPlanFixture(),selected=f.methodStore.officialId('tdd'),optional=f.methodStore.officialId('implement'),status=f.methodStore.status(selected)!,opt=f.methodStore.status(optional)!;
 const g=activateOfficial(f,f.doc([f.task('one',f.author,{methods:[{capabilityId:selected,packageDigest:status.packageDigest,reason:'仅本任务实际需要 TDD 主文及附属'}]})]));
 const a=g.reserve('one'),child=g.childFor(a.id,g.author),{ctx,admissions}=runtime(g),identity=ctx.identity(g.source(child));
 const original=ctx.current(identity),spec=ctx.staticRole(identity),prefix='method:'+selected+':'+status.packageDigest+':',refs=original.inputs.map(i=>i.ref);
 expect(refs.filter(x=>x.startsWith('method:')).sort()).toEqual([prefix+'CHECKS.md',prefix+'SKILL.md']);
 expect(refs.some(x=>x.startsWith('method:'+optional+':'))).toBe(false);
 const pkg=f.methodStore.read(selected,status.packageDigest,true);
 for(const file of pkg.files.filter(x=>['SKILL.md','CHECKS.md'].includes(x.name))){
  const data=ctx.readInput(identity,prefix+file.name);expect(data.digest).toBe(file.sha256);expect(sha(data.bytes)).toBe(file.sha256);expect(data.bytes.equals(file.bytes)).toBe(true);
 }
 const handoff=g.attempts.handoffForUser(g.runId,a.id);
 expect(refs).toContain('handoff:'+a.handoff.id);expect(ctx.readInput(identity,'handoff:'+a.handoff.id).bytes.toString()).toBe(handoff.markdown);
 expect(refs).toContain('requirement:'+g.work.requirement.id);expect(ctx.readInput(identity,'requirement:'+g.work.requirement.id).bytes.toString()).toBe(g.work.requirement.markdown);
 expect(()=>ctx.readInput(identity,'method:'+optional+':'+opt.packageDigest+':SKILL.md')).toThrow('当前真实输入版本不存在');
 expect(spec.entry).toBe('wy_work_context');expect(spec.instructions).not.toContain(handoff.markdown);
 expect(ctx.capability(identity)).toBeNull();expect(ctx.authorize(identity,'submit-artifact')).toBe(false);expect(()=>ctx.context.readCurrent(identity)).toThrow();
 expect(()=>ctx.contextForLaunch(child.taskId,{path:'unlaunched-fixture',version:'fiction'} as any)).toThrow('尚未核证');
 const support=join(pkg.root,'CHECKS.md'),old=readFileSync(support),count=g.attempts.listInternal(g.runId).length;
 expect(support.startsWith(g.root+'/')).toBe(true);renameSync(support,support+'.private-original');try{expect(()=>ctx.current(identity)).toThrow();expect(ctx.authorize(identity,'submit-artifact')).toBe(false);expect(g.attempts.listInternal(g.runId)).toHaveLength(count);}finally{renameSync(support+'.private-original',support);}
 expect(sha(readFileSync(support))).toBe(sha(old));const recovered=ctx.current(identity);expect(recovered.digest).toBe(original.digest);expect(g.attempts.listInternal(g.runId)).toHaveLength(count);
 record('B060-B061-B071-B072-B080-exact-context-package',{original,spec:{entry:spec.entry,payloadDigest:spec.payloadDigest,roleBundleDigest:spec.roleBundleDigest},method:{id:selected,digest:status.packageDigest,files:pkg.files.map(x=>({name:x.name,digest:x.sha256}))},optionalNotProjected:optional,child:{taskId:child.taskId,runId:child.runId,turnId:child.turnId},actualNoNativeCapability:true,failedClosedMissingSupport:true,recoveredExactDigest:recovered.digest,attemptCount:count,boundary:'direct internal host projection only, no actual authority/read through managed gate, no native loading or scripts; after loss still blocked until native proof'});
},15000);
it('B071 B074 actual frozen V1 static role remains while current accepted requirement changes V2; a new Work takes explicit new role and no native grant exists',()=>{
 const g=executionFixture({withReview:false}),{ctx}=runtime(g),identity=ctx.identity(g.source(g.actor)),before=ctx.staticRole(identity),oldDoc=ctx.current(identity);
 const current=g.teams.getMember({projectId:g.team.projectId,teamId:g.team.id,instanceId:g.leader.id}),roleV2='仅限合成已确认资料 · explicit-role-V2';
 const changed=g.teams.updateMember({projectId:g.team.projectId,teamId:g.team.id,instanceId:current.id,expectedRevisionId:current.revision.id,config:{...current.revision.config,soul:roleV2},review:current.revision.review});
 expect(ctx.staticRole(identity)).toEqual(before);expect(before.instructions).not.toContain(roleV2);
 const liveWork=g.works.getWork(g.originScope),proposal=g.works.proposeAcceptedRequirementChange({...g.originScope,clientRequestId:randomUUID(),expectedRevisionId:liveWork.requirement.id,expectedRunVersion:liveWork.run!.version,requirement:{title:'Current requirement V2',markdown:'# Actual requirement H2 ordinary changed confirmed text',workTypeId:null,acceptanceCriteria:liveWork.requirement.acceptanceCriteria,attachments:[]}});
 const decided=g.works.decideAcceptedRequirementChange({...g.originScope,clientRequestId:proposal.clientRequestId,candidateRevisionId:proposal.candidateRevisionId,candidateDigest:proposal.candidateDigest,decision:'confirm'});
 expect(decided.state).toBe('confirmed');const newDoc=ctx.current(identity),v2=g.works.getWork(g.originScope);expect(newDoc.digest).not.toBe(oldDoc.digest);expect(newDoc.inputs.map(x=>x.ref)).toContain('requirement:'+v2.requirement.id);
 expect(()=>ctx.readInput(identity,'requirement:'+liveWork.requirement.id)).toThrow();expect(ctx.staticRole(identity)).toEqual(before);
 const draft=g.works.createDraft({projectId:g.team.projectId,teamId:g.team.id,origin:{kind:'group',groupId:g.team.groupId},directoryId:'dir',clientRequestId:randomUUID(),requirement:{title:'Explicit later Work',markdown:'New independent draft',workTypeId:null,acceptanceCriteria:[],attachments:[]}});
 const live=g.live(changed,'profile');g.actors.register({projectId:draft.projectId,teamId:draft.teamId,workId:draft.id,instanceId:changed.id,instanceRevisionId:changed.revision.id,taskId:live.taskId,context:{phase:'preparation'}});
 const second=ctx.identity(g.source(live)),newRole=ctx.staticRole(second),secondDoc=ctx.current(second);
 expect(newRole.instructions).toContain(roleV2);expect(newRole.payloadDigest).not.toBe(before.payloadDigest);expect(secondDoc.inputs.some(x=>x.ref==='requirement:'+draft.requirement.id)).toBe(true);
 expect(secondDoc.inputs.some(x=>x.ref==='requirement:'+v2.requirement.id)).toBe(false);
 expect(g.works.getWork({projectId:draft.projectId,teamId:draft.teamId,workId:draft.id,origin:draft.origin}).run).toBeNull();
 expect(ctx.capability(second)).toBeNull();expect(()=>ctx.context.readCurrent(second)).toThrow();
 g.current.active=false;expect(()=>ctx.current(identity)).toThrow();expect(ctx.authorize(identity,'submit-artifact')).toBe(false);g.current.active=true;
 expect(g.count('bot_work_runs')).toBe(1);
 record('B071-B074-frozen-role-current-h2',{old:{role:before.roleBundleDigest,payload:before.payloadDigest,document:oldDoc},retainedFrozen:{role:ctx.staticRole(identity).roleBundleDigest,current:newDoc,requirement:v2.requirement},later:{role:newRole.roleBundleDigest,payload:newRole.payloadDigest,document:secondDoc,workId:draft.id},withdrawnNativeProofBlocked:true,oldWorkRunCount:1,boundary:'actual frozen role and exact dynamic context projection, not model reading, automatic compression, app restart or actual role authority. Prepared new Work has no formal Run'});
});
