import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {assertAutomaticReview} from './automatic-review-i290.mjs';
import {qaDimensions,finalCases} from './scenario.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const one=(xs,label)=>{assert.equal(xs.length,1,label);return xs[0];};
const sorted=xs=>[...xs].sort();
const exact=(ref,artifact)=>assert.deepEqual(ref,{artifactId:artifact.artifact_id,versionId:artifact.id,ordinal:artifact.ordinal,digest:artifact.digest});
const events=(snapshot,kind)=>snapshot.journal.filter(e=>e.kind===kind&&e.authority==='host');
const eventFor=(snapshot,kind,id)=>one(events(snapshot,kind).filter(e=>e.causation_id===id),kind);

// Pure observation over the exact owner's already-redacted, read-only
// snapshots. The caller supplies full bytes read through the real report
// operation or exact scoped content verification. This function never
// accesses an app endpoint, file, database, account, or network.
export function inspectRelease(snapshot,{workRunId,member,closed=false,readFullReport,toolCalls,originalProject}){
  assert.equal(snapshot.run.id,workRunId);
  assert.equal(new Set(['L','A','B','I','B2','C','P','Q'].map(key=>member[key])).size,8);
  const node=key=>one(snapshot.attempts.filter(a=>a.node_key===key&&a.is_current===true),key);
  const actor={A:node('author'),B:node('review-code'),I:node('integrate'),B2:node('review-release'),
    C:node('cases'),P:node('product-coverage'),Q:node('qa-final')};
  for(const [role,attempt] of Object.entries(actor))assert.equal(attempt.member_id,member[role]);
  const current=(owner)=>one(snapshot.artifacts.filter(a=>a.attempt_id===actor[owner].id&&a.current===true),owner+' exact artifact');
  const author=current('A'),release=current('I'),cases=current('C');
  assert.notEqual(author.id,release.id);
  const review=(role,target,dimensions)=>{
    const receipt=one(snapshot.reviews.filter(x=>x.attempt_id===actor[role].id&&x.target_version_id===target.id),role);
    assert.equal(receipt.reviewer_id,member[role]);assert.equal(receipt.target_digest,target.digest);assert.equal(receipt.verdict,'PASS');
    assert.deepEqual(sorted(receipt.dimensions.map(d=>({'技术':'technical','业务':'business'}[d.name]??d.name))),sorted(dimensions));
    assert(receipt.dimensions.every(d=>d.verdict==='PASS'&&d.evidenceIds.length>0));
    return receipt;
  };
  const aReview=review('B',author,['technical','business']);
  const iReview=review('B2',release,['technical','business']);
  const cReview=review('P',cases,['full-contract']);
  const qReview=review('Q',release,qaDimensions);
  const autoA=assertAutomaticReview(snapshot,{authorNode:'author',reviewNode:'review-code',artifact:author,reviewerId:member.B,reviewReceipt:aReview});
  const autoRelease=assertAutomaticReview(snapshot,{authorNode:'integrate',reviewNode:'review-release',artifact:release,reviewerId:member.B2,reviewReceipt:iReview});
  const cRegistered=eventFor(snapshot,'host-review-registered',actor.P.id);
  assert.deepEqual(cRegistered.payload.authors,[actor.C.id]);
  assert.equal(actor.P.admission_state,'released');
  const pResult=one(snapshot.results.filter(r=>r.attempt_id===actor.P.id&&r.state==='consumed'),'real P result');
  const pDone=eventFor(snapshot,'actual-result-consumed',pResult.consumer_receipt_id);
  const iIntent=eventFor(snapshot,'git-integration-intent',actor.I.id),iApplied=eventFor(snapshot,'git-integration-applied',actor.I.id);
  assert.equal(iIntent.payload.operationId,iApplied.payload.operationId);
  assert.equal(iApplied.payload.candidate.workspaceId,release.git.workspaceId);
  assert.equal(iApplied.payload.candidate.commitSha,release.git.commitSha);
  assert.notEqual(iApplied.payload.observation.before,iApplied.payload.observation.after);
  assert.equal(iApplied.payload.observation.after,release.git.commitSha);
  assert.equal(iApplied.payload.observation.before,release.git.baseCommit);
  const releasePublished=eventFor(snapshot,'artifact-version-submitted',release.id);
  assert(iIntent.seq<iApplied.seq&&iApplied.seq<releasePublished.seq&&releasePublished.seq<autoRelease.registered.seq);
  const qaStart=eventFor(snapshot,'native-dispatch-intent',actor.Q.id);
  assert(pDone.seq<qaStart.seq);
  assert(eventFor(snapshot,'native-terminal-verified',actor.B2.id).seq<qaStart.seq);
  const software=events(snapshot,'software-verification-started').filter(e=>e.payload.input.attemptId===actor.Q.id);
  assert.equal(software.length,qaDimensions.length);
  assert.deepEqual(sorted(software.map(e=>e.payload.input.check.dimension)),sorted(qaDimensions));
  assert.equal(new Set(software.map(e=>e.payload.approvalId)).size,2);
  assert.equal(new Set(software.map(e=>e.payload.checkId)).size,2);
  assert.equal(new Set(software.map(e=>e.payload.source.turnId)).size,1);
  const verified=[];
  for(const start of software){
    const payload=start.payload;
    assert.equal(payload.input.check.kind,'actual-test');
    exact(payload.input.target,release);
    assert.equal(payload.commit,release.git.commitSha);
    assert.equal(typeof payload.environmentDigest,'string');
    const coverage=one(payload.caseCoverage,'actual independently covered case binding');
    exact(coverage.artifact,cases);
    assert.deepEqual(sorted(coverage.cases),sorted(finalCases.map(x=>x.id)));
    const cover=one(coverage.reviews,'original P receipt');
    assert.equal(cover.receiptId,cReview.id);assert.equal(cover.memberId,member.P);
    const end=eventFor(snapshot,'software-verification-finished',start.id);
    assert.equal(end.payload.status,'pass');
    assert(qaStart.seq<start.seq&&start.seq<end.seq);
    const bytes=readFullReport(end.payload.report);
    assert(Buffer.isBuffer(bytes));assert.equal(bytes.length,end.payload.report.bytes);
    assert.equal(sha(bytes),end.payload.report.digest);
    const report=JSON.parse(bytes);
    assert(report.complete&&report.isolation.scratchRoundTrip&&!report.isolation.snapshotWritable&&!report.isolation.originalReadable);
    assert.equal(report.command,'node-permission-macos-seatbelt');
    assert.equal(report.workingDirectory,'private-scratch');
    assert.equal(report.snapshot.commit,release.git.commitSha);
    assert.equal(report.snapshot.tree,payload.tree);
    assert.equal(report.environmentDigest,payload.environmentDigest);
    assert.deepEqual(report.caseCoverage,payload.caseCoverage);
    assert.equal(report.cases.length,finalCases.length);
    for(const expected of finalCases){
      const actual=one(report.cases.filter(c=>c.id===expected.id),expected.id);
      assert.equal(actual.exitCode,0);assert.equal(actual.status,'pass');
      assert.equal(Buffer.from(actual.stdout,'base64').toString('utf8'),expected.expectedStdout);
      assert.equal(Buffer.from(actual.stderr,'base64').toString('utf8'),expected.expectedStderr);
      assert.equal(actual.stdoutDigest,sha(Buffer.from(expected.expectedStdout)));
    }
    verified.push({dimension:payload.input.check.dimension,start:start.id,finish:end.id,reportDigest:end.payload.report.digest,commit:payload.commit});
  }
  const early=one(toolCalls.filter(x=>x.stage==='author-complete-independent-review-waiting'&&x.tool==='wy_work_request_delivery'),'actual early L call');
  assert(early.originalTaskId&&early.originalTurnId&&early.actualToolError?.includes('不得交付')&&!early.receiptId);
  assert.equal(early.authorAttemptId,actor.A.id);
  assert.equal(early.workRunId,workRunId);
  assert(early.whileIndependentReviewPending);
  const delivery=one(events(snapshot,'work-delivery-requested'),'unique original Host delivery intent');
  const calls=toolCalls.filter(x=>x.stage==='same-turn-original-delivery'&&x.tool==='wy_work_request_delivery');
  assert.equal(calls.length,2,'actual original same-key tool receipt and replay');
  for(const call of calls){
    assert.equal(call.originalTaskId,delivery.payload.source.taskId);assert.equal(call.originalTurnId,delivery.payload.source.turnId);
    assert.equal(call.workRunId,workRunId);
    assert.equal(call.clientRequestId,delivery.causation_id);
    assert.equal(call.receiptId,delivery.id);
    assert(call.fullReadReceiptId);
  }
  assert.notEqual(calls[0].fullReadReceiptId,calls[1].fullReadReceiptId);
  assert.deepEqual(originalProject.after,originalProject.before);
  let final;
  if(closed){
    final=eventFor(snapshot,'work-delivery-verified',delivery.id);
    assert.equal(snapshot.run.state,'delivered');assert(snapshot.run.ended_at);
    assert.equal(final.payload.proof.receiptId,delivery.id);
    assert.equal(snapshot.activity.activeNative,0);
    assert.equal(snapshot.activity.activeAdmissions,0);
    assert.equal(snapshot.activity.activeDirectories,0);
    assert.equal(snapshot.activity.openNativeProcesses,0);
    assert.deepEqual(snapshot.originalFailedUnknownAfter,snapshot.originalFailedUnknownBefore);
    for(const attempt of Object.values(actor)){
      const relation=one(snapshot.delegations.filter(d=>d.delegation_id===attempt.delegation_id),'original relation');
      assert.equal(relation.delivery_state,'delivered');
      const result=one(snapshot.results.filter(r=>r.attempt_id===attempt.id),'original result');
      assert.equal(result.state,'consumed');
      assert.equal(result.retained_verified,true);assert.equal(result.closed_original_notice,true);
    }
  }
  return {workRunId,author:{version:author.id,review:autoA},release:{version:release.id,review:autoRelease,gitOperation:iApplied.payload.operationId},
    productCoverage:cReview.id,independentQA:{receipt:qReview.id,verified},early,delivery:{id:delivery.id,sameRequestTwice:true,final:final?.id??null}};
}
