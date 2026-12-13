import assert from 'node:assert/strict';

export async function stopOnIntegratedPolicy({snapshot,scope,inspect,save,shot,milestone}) {
  if (!snapshot?.versions) return false;
  for (const [node,downstream] of [['integrate-first','second'],['integrate-second',null]]) {
    const artifact=snapshot.versions.find(item=>item.node_key===node&&item.current_version_id===item.id&&item.git);
    const attempt=artifact&&snapshot.attempts.find(item=>item.id===artifact.attempt_id);
    if (!attempt||attempt.state!=='completed'||attempt.admission_state!=='released'||!attempt.ended_at) continue;
    const ref={artifactId:artifact.artifact_id,versionId:artifact.id,ordinal:artifact.ordinal,digest:artifact.digest};
    const quality=await inspect('botExecution.artifactQuality',{scope,ref});
    const rule=quality.gates?.find(gate=>gate.key==='ordinary-bug-policy');
    if (quality.state!=='BLOCKED'||rule?.status!=='BLOCKED'||rule.applicability!=='unknown'||
        rule.reason!=='当前变更事实缺证，不能推断为普通 Bug 豁免') continue;
    const self=quality.validation?.filter(item=>['self','author-self-test:integrated'].includes(item.key));
    if (self?.length!==2||self.some(item=>item.status!=='PASS'||!item.evidenceIds.length)) continue;
    const next=downstream?snapshot.attempts.findLast(item=>item.node_key===downstream):null;
    const earlyIssue=!!(next?.native_turn_id||next?.started_at||next&&snapshot.journal.some(item=>item.kind==='native-dispatch-intent'&&item.causation_id===next.id));
    const after={scope,node,ref,artifact,attempt,quality,earlyIssue,next:next??null,observedAt:new Date().toISOString()};
    save('original-'+node+'-ordinary-bug-policy-blocked',after,'wx');
    milestone('original-'+node+'-ordinary-bug-policy-blocked',{ref,status:rule.status,reason:rule.reason,earlyIssue});
    await shot('original-'+node+'-ordinary-bug-policy-blocked');
    assert(!earlyIssue,'Downstream actual issue was observed despite the prerequisite blocker');
    throw Error('Original '+node+' ordinary-bug-policy is BLOCKED after actual drain and both software evidence checks; existing candidate and original scope preserved');
  }
  return false;
}
