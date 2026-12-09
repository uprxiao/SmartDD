// Private DEV09. Host services and SQLite real, all native/ACL validations supplied as synthetic isolated fixture receipts; no process action.
import {it,expect} from 'vitest';
import {randomUUID} from 'node:crypto';
import {admissionFixture} from './formal-b-dev09-admission-fixture';
import {record} from './formal-b-fixture';
import {BotAdmissionService} from './admission-service';
import {BotWorkControl} from './work-control';

it('B041 B042 three accepted Work share same stable member slot, same template same project/other project separate stable ids; release FIFO and cancel only target',()=>{
 const g=admissionFixture(),a=g.pendingOriginalLeader(),W2=g.makeAccepted('dir','W2 same-A',g.team,g.leader),b=g.pendingAccepted(W2),W3=g.makeAccepted('second-dir','W3 same-A',g.team,g.leader),c=g.pendingAccepted(W3);
 const before=g.teams.getTeam({projectId:g.team.projectId,teamId:g.team.id}),updated=g.teams.addMember({projectId:before.projectId,teamId:before.id,expectedTeamRevision:before.configRevision,templateId:g.leader.templateId,templateRevisionId:g.leader.revision.sourceTemplateRevisionId});
 const a2=updated.members.find(m=>!before.members.some(x=>x.id===m.id))!,a3=g.other.members.find(m=>m.templateId===g.leader.templateId)!;expect(a2.id).not.toBe(g.leader.id);expect(a3.id).not.toBe(g.leader.id);expect(a3.id).not.toBe(a2.id);
 // Only the actual leader of each original accepted Work owns its coordination binding. A2 uses independent Work preparation; A3 original own project.
 const otherDraft=g.makeWork('dir','W4 independent A2',updated),d=g.pending(otherDraft,a2),W5=g.makeAccepted('other-dir','W5 other project A3',g.other,a3),e=g.pendingAccepted(W5);
 const claimA=g.claim(a),waitingB=g.claim(b),waitingC=g.claim(c),claimD=g.claim(d),claimE=g.claim(e);
 expect(claimA.granted).toBe(true);expect(waitingB.granted).toBe(false);expect(waitingC.granted).toBe(false);expect(waitingB.admission?.reason).toContain('stable-member');expect(waitingC.admission?.reason).toContain('stable-member');expect(waitingB.admission!.sequence).toBeLessThan(waitingC.admission!.sequence);
 expect(claimD.granted).toBe(true);expect(claimE.granted).toBe(true);expect(g.budget.summary(W2.work.id).operations).toHaveLength(0);expect(g.budget.summary(W3.work.id).operations).toHaveLength(0);
 const refreshed=g.teams.getMember({projectId:g.team.projectId,teamId:g.team.id,instanceId:g.leader.id});
 const edited=g.teams.updateMember({projectId:g.team.projectId,teamId:g.team.id,instanceId:g.leader.id,expectedRevisionId:refreshed.revision.id,config:{...refreshed.revision.config,name:'Updated display only'},review:refreshed.revision.review});
 expect(g.admissions.activeForMember(g.leader.id)?.id).toBe(claimA.admission!.id);expect(g.claim(b).admission?.id).toBe(waitingB.admission!.id);
 // Private document fixture has no shared M14 queue; explicit synthetic drain proves actual qualification release.
 g.flags.drain=false;expect(()=>g.admissions.release(a.taskId,a.turnId,'unsafe-fixture-drain')).toThrow();g.flags.drain=true;
 const released=g.admissions.release(a.taskId,a.turnId,'safe-fixture-drain');expect(released.state).toBe('released');
 expect(g.claim(c).admission?.reason).toBe('earlier-ready-member-request');const next=g.claim(b);expect(next.granted).toBe(true);
 // Cancel only accepted W3 queued original. Work W2's claim and independent slots remain live.
 const target={projectId:W3.work.projectId,teamId:W3.work.teamId,workId:W3.work.id,workRunId:W3.runId};const cancel=g.control.decide({...target,clientRequestId:randomUUID(),expectedVersion:g.plans.hostRun(W3.runId).run.version,action:'cancel',reason:'Explicitly cancel only W3'});
 expect(cancel.pendingDrain).toBe(true);expect(g.control.finalizeCancellation(W3.runId,cancel.id).state).toBe('cancelled');
 expect(g.admissions.listForWork(W3.work.id)[0].state).toBe('cancelled');expect(g.admissions.activeForMember(g.leader.id)?.input.workId).toBe(W2.work.id);
 expect(g.admissions.activeForMember(a2.id)?.input.workId).toBe(otherDraft.id);expect(g.admissions.activeForMember(a3.id)?.input.workId).toBe(W5.work.id);
 record('B041-B042-exact-stable-slots-fifo-cancel',{member:g.leader.id,a2:{id:a2.id,template:a2.templateId,project:a2.projectId,profile:a2.revision.config.model},a3:{id:a3.id,template:a3.templateId,project:a3.projectId,profile:a3.revision.config.model},claims:[claimA,waitingB,waitingC,claimD,claimE],edited:edited.revision,release:released,next,cancel,cancelled:g.admissions.listForWork(W3.work.id),independent:[g.admissions.activeForMember(a2.id),g.admissions.activeForMember(a3.id)],boundary:'actual Work/plan/owner/admission/durable queue with synthetic native/ACL and explicit synthetic drain/cancel proofs; A2 preparation (not full accepted native work); no actual PID or model; W1 wait-for-review business phase not auto wired'});
});
it('B043 B044 accepted Work exact budget counters, unknown receipt retained and original key cannot reissue; separate Work advances after approved scoped adjustment only',()=>{
 const g=admissionFixture(),scope=g.originScope,mine=g.pendingOriginalLeader(),w2=g.makeAccepted('second-dir','Budget independent other Work',g.team,g.leader),other=g.pendingAccepted(w2);
 const saved=g.budget.savePolicy({...scope,expectedRevisionId:null,policy:{maxManagedTurns:1,estimateLimit:{currency:'USD',maxMicros:80},hardMoneyLimit:null},reason:'User isolated W1 limit'});
 const first=g.claim(mine);expect(first.granted).toBe(true);expect(g.budget.summary(g.work.id).reservedManagedTurns).toBe(1);expect(g.budget.summary(g.work.id).estimate).toMatchObject({knownMicros:40,unknown:false});
 const run=g.issue(mine);expect(g.budget.summary(g.work.id).usedManagedTurns).toBe(1);
 const op=first.admission!.budgetOperationId!;g.usage('original-usage-unknown','unknown');const receipt=g.budget.settle(op,'original-usage-unknown');expect(receipt.state).toBe('unknown');expect(g.budget.summary(g.work.id).unknownOperations).toBe(1);
 g.admissions.markUnknown(mine.taskId,mine.turnId,'original-owner-outcome-unknown');
 expect(g.claim(mine).granted).toBe(false);expect(()=>g.admissions.beforeNativeIssue(mine.taskId,mine.turnId,run,{model:'sample',effort:'high',tier:'ask'})).toThrow();g.flags.drain=false;expect(()=>g.admissions.release(mine.taskId,mine.turnId,'not-safe-yet')).toThrow();
 // Another instance in a distinct Work with no conflicted active slot progresses despite first Work's ceiling.
 const w3=g.makeWork('second-dir','Independent separate member preparation'),otherMember=g.pending(w3,g.tester);
 expect(g.claim(otherMember).granted).toBe(true);expect(g.budget.summary(w3.id).reservedManagedTurns).toBe(1);expect(g.budget.summary(w2.work.id).operations).toHaveLength(0);expect(g.claim(other).granted).toBe(false);
 // Explicit policy update only, original unknown unchanged and no guessed zero. New requests retain exact previous operation.
 expect(()=>g.budget.savePolicy({...scope,expectedRevisionId:null,policy:{maxManagedTurns:2,estimateLimit:null,hardMoneyLimit:null},reason:'stale'})).toThrow('已变化');
 const adjusted=g.budget.savePolicy({...scope,expectedRevisionId:saved.policy.id,policy:{maxManagedTurns:2,estimateLimit:{currency:'USD',maxMicros:120},hardMoneyLimit:null},reason:'User explicit exact W1 budget adjustment'});
 const updated=g.budget.summary(g.work.id);expect(updated.unknownOperations).toBe(1);expect(updated.usedManagedTurns).toBe(1);expect(updated.policy.id).toBe(adjusted.policy.id);expect(updated.operations).toHaveLength(1);expect(updated.operations[0].id).toBe(op);expect(g.claim(mine).granted).toBe(false);
 // Hard amount with no enforcement proof is rejected before any claim/usage reservation.
 const hardWork=g.makeWork('second-dir','Hard amount without proof'),candidate=g.pending(hardWork,g.reviewer);
 g.budget.savePolicy({...g.scope(hardWork),expectedRevisionId:null,policy:{maxManagedTurns:null,estimateLimit:null,hardMoneyLimit:{currency:'USD',maxMicros:1000}},reason:'Require trustworthy hard enforcement'});
 const denied=g.claim(candidate);expect(denied.granted).toBe(false);expect(denied.admission?.reason).toContain('硬金额');expect(g.budget.summary(hardWork.id).operations).toHaveLength(0);
 expect(g.db.prepare('SELECT count(*) FROM capability_runs WHERE task_id=?').pluck().get(candidate.taskId)).toBe(0);
 record('B043-B044-budget-accepted-unknown-independent',{original:mine,claim:first,syntheticRun:run,receipt,summary:updated,adjusted,blockedOriginalStillUnknown:g.admissions.activeForMember(g.leader.id),independent:g.budget.summary(w3.id),hardDenied:denied,hardSummary:g.budget.summary(hardWork.id),boundary:'actual accepted W1 policy+operation/admission, synthetic provider quote and unknown receipt/owner; no actual bill, model, external request, no promise of hard amount; native preflight separate frozen test A011'});
});
it('B045 B046 new-host recovery preserves exact accepted old identity and original FIFO/unknown, explicit continue cannot resurrect unknown request',()=>{
 const g=admissionFixture(),W2=g.makeAccepted('second-dir','Recovery exact W2',g.team,g.leader),W3=g.makeAccepted('second-dir','Recovery exact W3',g.team,g.leader);
 const a=g.pendingOriginalLeader(),b=g.pendingAccepted(W2),c=g.pendingAccepted(W3),first=g.claim(a),q2=g.claim(b),q3=g.claim(c);
 expect(first.granted).toBe(true);expect(q2.granted).toBe(false);expect(q3.granted).toBe(false);const r=g.issue(a);
 const fresh=new BotAdmissionService(g.store,g.queue,g.actors,g.plans,g.attempts,g.quality,g.budget,'independent-new-host-epoch',g.resource);
 const flags={allow:false};const control=new BotWorkControl(g.works,g.plans,fresh,g.quality,{canContinue:()=>flags.allow?{ready:true,proof:{receiptId:'explicit-synthetic-continue',digest:'c'.repeat(64)}}:{ready:false,reason:'actual original owner unknown'},verifyCancellation:()=>null,verifyDelivery:()=>null});
 const previous=g.store.turn(a.turnId),snapshot=control.recoverAtStartup();expect(snapshot.unknown).toBe(1);expect(snapshot.waiting).toBe(3);
 expect(fresh.activeForMember(g.leader.id)?.id).toBe(first.admission!.id);expect(fresh.activeForMember(g.leader.id)?.state).toBe('unknown');expect(g.store.turn(a.turnId)).toEqual(previous);
 expect(fresh.listForWork(W2.work.id)[0].id).toBe(q2.admission!.id);expect(fresh.listForWork(W2.work.id)[0].sequence).toBe(q2.admission!.sequence);expect(fresh.listForWork(W3.work.id)[0].sequence).toBe(q3.admission!.sequence);
 const runScope={...g.scope(g.work),workRunId:g.runId};delete (runScope as any).origin;
 expect(g.plans.hostRun(g.runId).run.state).toBe('awaiting-continue');
 expect(()=>control.decide({...runScope,clientRequestId:randomUUID(),expectedVersion:g.plans.hostRun(g.runId).run.version,action:'continue',reason:'Unknown original still not proved'})).toThrow('unknown');
 expect(fresh.tryClaim(a.taskId,a.turnId).granted).toBe(false);expect(fresh.tryClaim(b.taskId,b.turnId).granted).toBe(false);expect(fresh.tryClaim(c.taskId,c.turnId).granted).toBe(false);
 // Explicit user continuation proof at W2 does not release or reissue the original unknown owner automatically.
 flags.allow=true;const resume=control.decide({projectId:W2.work.projectId,teamId:W2.work.teamId,workId:W2.work.id,workRunId:W2.runId,clientRequestId:randomUUID(),expectedVersion:g.plans.hostRun(W2.runId).run.version,action:'continue',reason:'Explicitly continue original W2 when safe'});
 expect(resume.state).toBe('running');expect(fresh.tryClaim(b.taskId,b.turnId).granted).toBe(false);
 expect(fresh.activeForMember(g.leader.id)?.state).toBe('unknown');expect(g.store.run(r)?.binding_id).toBe(g.actor.bindingId);
 expect(g.store.turn(a.turnId)).toEqual(previous);expect(g.db.prepare('SELECT count(*) FROM capability_runs WHERE task_id=?').pluck().get(a.taskId)).toBe(2);
 record('B045-B046-exact-startup-owner-fifo-unknown',{recovery:snapshot,original:{task:a.taskId,turn:a.turnId,binding:g.actor.bindingId,run:r,stored:previous,admission:fresh.activeForMember(g.leader.id)},queues:[fresh.listForWork(W2.work.id),fresh.listForWork(W3.work.id)],resume,states:[g.plans.hostRun(g.runId).run.state,g.plans.hostRun(W2.runId).run.state,g.plans.hostRun(W3.runId).run.state],boundary:'actual startup service with new host epoch on same private SQLite, synthetic native row; does not actually stop/restart App, crash or OS process; unknown original cannot reissue, actual safe drain/restart proof execution pending'});
});
