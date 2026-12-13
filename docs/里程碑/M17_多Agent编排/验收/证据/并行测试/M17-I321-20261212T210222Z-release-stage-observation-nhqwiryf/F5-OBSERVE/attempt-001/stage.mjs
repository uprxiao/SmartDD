import assert from 'node:assert/strict';
// Observe each independent role separately. An explicit terminal refusal with
// no effect must not wait for a version that can no longer be published.
export function noIntegrationEffect(snapshot,node) {
 const a=snapshot.attempts.findLast(row=>row.node_key===node);
 if(!a||a.state!=='completed'||a.admission_state!=='released'||!a.ended_at)return false;
 if(snapshot.journal.some(row=>row.kind==='git-integration-applied'&&row.causation_id===a.id))return false;
 return snapshot.nodes.some(row=>row.node_key===node&&row.state==='blocked')&&
  !snapshot.versions.some(row=>row.node_key===node&&row.attempt_id===a.id);
}
export async function waitForStage({until,read,save,attempt,version,integrationReview},part) {
 assert(['first','second'].includes(part));
 const integration='integrate-'+part;
 const steps=[
  [part,s=>!!version(s,part)],
  ['review-'+part,s=>s.reviews.some(r=>r.target_version_id===version(s,part)?.id&&r.verdict==='PASS')],
  [integration,s=>!!version(s,integration)],
  ['review-'+integration,s=>!!integrationReview(s,integration)]
 ];
 let final;
 for(const [node,done] of steps){
  final=await until(read,done,'accepted '+node+' current version and required receipt',660000,s=>{
   if(!noIntegrationEffect(s,integration))return false;
   save('stopped-integration-no-effect-'+integration,{attempt:attempt(s,integration),node:integration,receipt:false});
   return true;
  });
  save('progress-'+node,{observedAt:new Date().toISOString(),node,attempt:attempt(final,node)?.id,
   version:version(final,node)?.id,reviewReceipts:final.reviews.map(r=>r.id),lastEvent:final.journal.at(-1)?.seq});
 }
 return final;
}

