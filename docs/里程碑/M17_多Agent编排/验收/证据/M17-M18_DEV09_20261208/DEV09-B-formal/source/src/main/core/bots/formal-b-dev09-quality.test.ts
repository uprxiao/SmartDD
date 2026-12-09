// Private DEV09 U/I actual production service/SQLite/files tests; synthetic native receipts, no model/process.
import {it,expect} from 'vitest';
import {randomUUID} from 'node:crypto';
import {renameSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {botCanonicalDigest} from './content-store';
import {executionFixture,reviewRounds} from './formal-b-dev09-quality-fixture';
import {record,sha} from './formal-b-fixture';

it('B037 independent A to B review is one nonrecursive exact current-version gate despite B requiring C for its own deliverables',()=>{
 const g=executionFixture({nestedReviewer:true}),a=g.reserve('one'),author=g.childFor(a.id,g.author),v=g.publish(a.id,author);
 const frozen=g.replicaLaunch.frozenMembers(g.originScope)!;expect(frozen.members.find(m=>m.id===g.reviewer.id)?.review).toEqual({kind:'required',reviewerInstanceId:g.tester.id});
 g.validation(a.id,author,v.ref);const waiting=g.finish(a.id,author);expect(waiting.status).toBe('WAITING');expect(()=>g.reserve('after')).toThrow('前置');
 const r=g.reserve('review'),reviewer=g.childFor(r.id,g.reviewer),report=g.publish(r.id,reviewer,'report','review');
 expect(r.inputs.some(x=>x.kind==='artifact'&&x.artifact.versionId===v.ref.versionId)).toBe(true);
 g.validation(r.id,reviewer,report.ref);const {receipt}=g.reviewOutcome(r.id,reviewer,v.ref,report.ref,'PASS');
 expect(g.quality.artifactGates(g.runId,v.ref)[0].status).toBe('WAITING');
 expect(()=>g.reserve('after')).toThrow('前置');g.finish(r.id,reviewer);
 const before=g.attempts.listInternal(g.runId);expect(before.map(x=>x.memberId).sort()).toEqual([g.author.id,g.reviewer.id].sort());
 const gate=g.quality.refreshNode(g.runId,'one');expect(gate.status).toBe('PASS');const reviewGate=g.quality.refreshNode(g.runId,'review');expect(reviewGate.status).toBe('PASS');
 const downstream=g.reserve('after');expect(downstream.inputs.some(x=>x.kind==='artifact'&&x.artifact.digest===v.ref.digest)).toBe(true);
 expect(g.attempts.listInternal(g.runId)).toHaveLength(3);
 record('B037-nonrecursive-current-review',{frozen,waiting,author:v.ref,reviewReport:report.ref,receipt,gate,reviewGate,before,downstream,boundary:'actual registered Work/plan/attempt/artifact/review; explicit synthetic native readiness/evidence; scheduling not auto initiated by real runtime'});
});
it('B034 B038 exact changed V1/V2 bytes, old FAIL and new PASS, same original actors new turns, downstream only current; missing original and wrong Work scope never substitute',()=>{
 const g=executionFixture(),rounds=reviewRounds(g,['FAIL','PASS']),[old,current]=rounds;const ref1=old.art.ref,ref2=current.art.ref;
 expect(ref1.artifactId).toBe(ref2.artifactId);expect(ref1.digest).not.toBe(ref2.digest);expect(ref1.versionId).not.toBe(ref2.versionId);
 const r1=g.repo.exact(g.runId,ref1),r2=g.repo.exact(g.runId,ref2);expect(r1.markdown).toContain(old.resultMarker);expect(r2.markdown).toContain(current.resultMarker);
 expect(r1.current).toBe(false);expect(r2.current).toBe(true);expect(r1.source.taskId).toBe(r2.source.taskId);expect(r1.source.turnId).not.toBe(r2.source.turnId);
 expect(old.reviewer.taskId).toBe(current.reviewer.taskId);expect(old.reviewer.turnId).not.toBe(current.reviewer.turnId);
 expect(g.quality.recordedReviewsForAttempt(g.runId,old.authorAttempt.id).some(r=>r.id===old.receipt.id&&r.verdict==='FAIL')).toBe(true);
 expect(g.quality.recordedReviewsForAttempt(g.runId,current.authorAttempt.id).some(r=>r.id===current.receipt.id&&r.verdict==='PASS')).toBe(true);
 expect(()=>g.repo.exact(g.runId,ref1,true)).toThrow();expect(()=>g.repo.exact(randomUUID(),ref1)).toThrow('不属于');expect(()=>g.repo.exact(g.runId,{...ref1,digest:ref2.digest})).toThrow('准确');
 const p1=join(g.root,'work-content','objects',botCanonicalDigest(g.repo.owner(g.work.id)),r1.content.id),p2=join(g.root,'work-content','objects',botCanonicalDigest(g.repo.owner(g.work.id)),r2.content.id);expect(p1.startsWith(g.root+'/')).toBe(true);expect(p2.startsWith(g.root+'/')).toBe(true);
 const hash1=sha(readFileSync(p1)),hash2=sha(readFileSync(p2));expect(hash1).toBe(ref1.digest);expect(hash2).toBe(ref2.digest);expect(hash1).not.toBe(hash2);
 renameSync(p1,p1+'.private-missing-fixture');try{expect(()=>g.repo.exact(g.runId,ref1)).toThrow();expect(g.repo.exact(g.runId,ref2).ref).toEqual(ref2);}finally{renameSync(p1+'.private-missing-fixture',p1);}
 const downstream=g.reserve('after');expect(downstream.inputs.some(x=>x.kind==='artifact'&&x.artifact.versionId===ref2.versionId&&x.artifact.digest===ref2.digest)).toBe(true);
 expect(g.db.prepare('SELECT count(*) FROM agent_delegations').pluck().get()).toBe(2);
 record('B034-B038-exact-changed-retention',{rounds,old:{ref:ref1,hash:hash1,storedPath:p1,logical:r1.relativePath},current:{ref:ref2,hash:hash2,storedPath:p2,logical:r2.relativePath},downstream,missingOriginalBlocked:true,wrongRunBlocked:true,forgedDigestBlocked:true,formatBoundary:'production exact Markdown artifact physical objects, V1/V2 same logical artifact but separate immutable version files; attachment and diff/native views not claimed'});
});
it('B039 four distinct current FAILs stop at three reworks, exact failure event, no fifth or downstream',()=>{
 const g=executionFixture(),rounds=reviewRounds(g,['FAIL','FAIL','FAIL','FAIL']),last=rounds[3],all=rounds.map(x=>x.art.ref);
 expect(new Set(all.map(x=>x.versionId)).size).toBe(4);expect(new Set(all.map(x=>x.digest)).size).toBe(4);
 expect(rounds.map(x=>x.cycle.count)).toEqual([1,2,3,4]);expect(last.cycle).toEqual({count:4,automaticReworkAllowed:false,executionFault:true});
 expect(new Set(rounds.map(x=>x.author.taskId)).size).toBe(1);expect(new Set(rounds.map(x=>x.reviewer.taskId)).size).toBe(1);expect(new Set(rounds.map(x=>x.author.turnId)).size).toBe(4);
 const ev=g.db.prepare("SELECT payload_json,causation_id FROM bot_work_events WHERE work_run_id=? AND kind='execution-fault-review-limit'").all(g.runId) as any[];
 expect(ev).toHaveLength(1);expect(JSON.parse(ev[0].payload_json)).toMatchObject({targetArtifactId:last.art.artifactId,affectedNode:'one',failures:4});
 expect(g.plans.hostRun(g.runId).run.state).toBe('needs-user');
 expect(()=>g.attempts.reserveReattempt(g.source(g.actor),g.input('one','不应出现的第五次自动返工'),last.authorAttempt.id,'business-rework')).toThrow();
 expect(()=>g.reserve('after')).toThrow();expect(g.attempts.listInternal(g.runId)).toHaveLength(8);
 record('B039-exact-four-fail-limit',{rounds,executionFault:ev,run:g.plans.hostRun(g.runId).run,count:8,fifthBlocked:true,downstreamBlocked:true});
});
it('B040 BLOCKED same-version verification retry does not increment clear-fail count, authority absent/unknown denied, original same input transient at most once',()=>{
 const g=executionFixture(),a=g.reserve('one'),author=g.childFor(a.id,g.author),art=g.publish(a.id,author);
 g.validation(a.id,author,art.ref);g.finish(a.id,author);const r=g.reserve('review'),reviewer=g.childFor(r.id,g.reviewer),report=g.publish(r.id,reviewer,'report','review');
 g.validation(r.id,reviewer,report.ref);const blocked=g.reviewOutcome(r.id,reviewer,art.ref,report.ref,'BLOCKED');g.finish(r.id,reviewer);
 expect(g.quality.refreshNode(g.runId,'one').status).toBe('BLOCKED');expect(g.quality.failureCycle(art.artifactId,'member:'+g.author.id).count).toBe(0);
 g.authority.reattempt=false;expect(()=>g.attempts.reserveReattempt(g.source(g.actor),g.input('review','精确受阻解除'),r.id,'verification-retry')).toThrow();g.authority.reattempt=true;
 const next=g.attempts.reserveReattempt(g.source(g.actor),g.input('review','精确受阻解除'),r.id,'verification-retry'),second=g.childFor(next.id,g.reviewer,reviewer);
 expect(next.inputs.some(x=>x.kind==='artifact'&&x.artifact.versionId===art.ref.versionId)).toBe(true);
 expect(second.taskId).toBe(reviewer.taskId);const nextReport=g.publish(next.id,second,'report','review');g.validation(next.id,second,nextReport.ref);const pass=g.reviewOutcome(next.id,second,art.ref,nextReport.ref,'PASS');g.finish(next.id,second);expect(g.quality.refreshNode(g.runId,'one').status).toBe('PASS');expect(g.repo.history(g.runId,art.artifactId)).toHaveLength(1);
 const t=executionFixture({withReview:false}),initial=t.reserve('one'),first=t.childFor(initial.id,t.author);t.store.endTurn(first.turnId,'failed');const terminal=t.attempts.settleTerminal(initial.id);expect(terminal.state).toBe('failed');
 t.authority.reattempt=false;expect(()=>t.attempts.reserveReattempt(t.source(t.actor),t.input('one'),initial.id,'transient-retry')).toThrow();t.authority.reattempt=true;
 expect(()=>t.attempts.reserveReattempt(t.source(t.actor),t.input('one','changed unauthorized input'),initial.id,'transient-retry')).toThrow('相同输入');
 const retry=t.attempts.reserveReattempt(t.source(t.actor),t.input('one'),initial.id,'transient-retry'),child=t.childFor(retry.id,t.author,first);expect(initial.inputDigest).toBe(retry.inputDigest);expect(first.taskId).toBe(child.taskId);expect(first.turnId).not.toBe(child.turnId);
 t.store.endTurn(child.turnId,'failed');expect(t.attempts.settleTerminal(retry.id).state).toBe('failed');expect(()=>t.attempts.reserveReattempt(t.source(t.actor),t.input('one'),retry.id,'transient-retry')).toThrow('最多自动重试一次');
 const u=executionFixture({withReview:false}),lost=u.reserve('one'),unknown=u.childFor(lost.id,u.author);u.store.endTurn(unknown.turnId,'unknown');
 const held=u.attempts.settleTerminal(lost.id);expect(held.state).toBe('unknown');expect(()=>u.attempts.reserveReattempt(u.source(u.actor),u.input('one'),lost.id,'transient-retry')).toThrow();
 record('B040-blocked-transient-unknown',{blocked:blocked.receipt,pass:pass.receipt,target:art.ref,verificationRetry:next,transient:{initial,terminal,retry,child,deniedSecond:true},unknown:held,boundary:'explicit fixture permission to continue; actual classifier and native drain not exercised'});
});
it('B040 fourth distinct version PASS resets three prior FAILs and permits downstream instead of execution fault',()=>{
 const g=executionFixture(),rounds=reviewRounds(g,['FAIL','FAIL','FAIL','PASS']),last=rounds[3];
 expect(rounds.slice(0,3).map(r=>r.cycle.count)).toEqual([1,2,3]);expect(last.cycle.count).toBe(0);expect(last.cycle.executionFault).toBe(false);
 expect(g.plans.hostRun(g.runId).run.state).not.toBe('needs-user');const downstream=g.reserve('after');expect(downstream.inputs.some(x=>x.kind==='artifact'&&x.artifact.digest===last.art.ref.digest)).toBe(true);
 record('B040-fourth-pass-independent',{rounds,downstream,run:g.plans.hostRun(g.runId).run});
});
