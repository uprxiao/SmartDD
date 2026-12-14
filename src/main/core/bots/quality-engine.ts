import type { BotTeamRules } from '@shared/bot-config';
import type { BotArtifactRef,BotEvidenceProof,BotGateStatus,BotReviewDimension } from '@shared/bot-execution';

export type VerifiedChange={kind:'unknown'}|{kind:'new'|'update'|'read-only'|'ordinary-bug';evidenceIds:readonly string[]};
export type QualityFact={id:string;proof:BotEvidenceProof};
const sameArtifact=(a:BotArtifactRef|null,b:BotArtifactRef)=>!!a&&a.artifactId===b.artifactId&&a.versionId===b.versionId&&a.ordinal===b.ordinal&&a.digest===b.digest;
export function changeFactsForTarget(target:BotArtifactRef,proof:BotEvidenceProof){
  return proof.fullOutput?.complete===true?proof.observations.filter(o=>sameArtifact(o.target,target)&&o.kind==='change-fact'&&o.changeFact!==null):[];
}
/**
 * Change classification only consumes host-verified, current-version factual
 * evidence. A caller's label, old checks or one successful author test cannot
 * supply the four independent ordinary-Bug considerations.
 */
export function verifyChangeKind(target:BotArtifactRef,facts:readonly QualityFact[]):VerifiedChange{
  const current=facts.flatMap(({id,proof})=>changeFactsForTarget(target,proof).map(({changeFact,status})=>({id,changeFact,status})));
  const positive=new Map(current.filter(f=>f.status==='pass').map(f=>[f.changeFact,f.id]));
  // A retained failure for the same fact and candidate must prevent a review exemption.
  if(current.some(f=>f.status==='fail'&&positive.has(f.changeFact)))return {kind:'unknown'};
  const explicit=(['new','update','read-only'] as const).filter(kind=>positive.has(kind));
  const bugKeys=['ordinary-bug-reproduction','ordinary-bug-restoration','ordinary-bug-bounded-diff','ordinary-bug-author-self-test'] as const;
  const hasBug=bugKeys.every(key=>positive.has(key));
  if(explicit.length+(hasBug?1:0)!==1)return {kind:'unknown'};
  if(hasBug){
    const evidenceIds=bugKeys.flatMap(key=>{const id=positive.get(key);return id===undefined?[]:[id];});
    return {kind:'ordinary-bug',evidenceIds:[...new Set(evidenceIds)]};
  }
  const kind=explicit[0],id=kind?positive.get(kind):undefined;
  return kind&&id!==undefined?{kind,evidenceIds:[id]}:{kind:'unknown'};
}
export type Applicability='applicable'|'not-required'|'unknown';
export function ruleApplicability(rule:BotTeamRules['rules'][number],
  facts:{artifactType:string;templateKind?:string;workTypeId:string|null;participants:ReadonlySet<string>;participationComplete:boolean;change:VerifiedChange}):Applicability{
  if(!rule.enabled)return 'not-required';
  let unknown=false;
  for(const condition of rule.when){
    switch(condition.kind){
      case 'artifact-type':if(condition.value!==facts.artifactType)return 'not-required';break;
      case 'template-kind':if(!facts.templateKind)unknown=true;else if(condition.value!==facts.templateKind)return 'not-required';break;
      case 'work-type':if(condition.workTypeId!==facts.workTypeId)return 'not-required';break;
      case 'member-participation':
        if(!facts.participants.has(condition.instanceId)){if(facts.participationComplete)return 'not-required';unknown=true;}break;
      case 'change-kind':
        if(facts.change.kind==='unknown')unknown=true;else if(condition.value==='non-ordinary-bug'?facts.change.kind==='ordinary-bug':facts.change.kind!==condition.value)return 'not-required';break;
    }
  }
  return unknown?'unknown':'applicable';
}
export function ordinaryBugReviewApplicability(policy:BotTeamRules['ordinaryBugReview'],change:VerifiedChange):Applicability{
  if(change.kind==='unknown')return 'unknown';
  if(change.kind!=='ordinary-bug')return 'not-required';
  return policy.kind==='required'?'applicable':'not-required';
}
/** No aggregate PASS can be manufactured from one review dimension or a
 * blocked/unknown factual receipt. All required independent dimensions must
 * be present with current evidence, and remain distinct in storage. */
export function reviewVerdict(required:readonly string[],dimensions:readonly BotReviewDimension[]):'PASS'|'FAIL'|'BLOCKED'{
  if(required.length!==dimensions.length||new Set(dimensions.map(d=>d.name)).size!==required.length||required.some(key=>!dimensions.some(d=>d.name===key)))
    throw new Error('缺少冻结复核维度或存在无关维度');
  if(dimensions.some(d=>d.verdict==='FAIL'))return 'FAIL'; // preserve known business FAIL
  if(dimensions.some(d=>d.verdict==='BLOCKED'))return 'BLOCKED';
  return 'PASS';
}
export function checkGate(applicable:Applicability,verdict:'PASS'|'FAIL'|'BLOCKED'|null):BotGateStatus{
  if(applicable==='unknown')return 'BLOCKED';
  if(applicable==='not-required')return 'NOT_REQUIRED';
  return verdict??'NOT_EXECUTED';
}
export type ReviewCycleReceipt={targetVersionId:string;attemptId:string;receiptId:string;verdict:'PASS'|'FAIL'|'BLOCKED'};
export function consecutiveReviewFailures(history:readonly ReviewCycleReceipt[]){
  const seenVersions=new Set<string>(),seenAttempts=new Set<string>(),seenReceipts=new Set<string>();
  let count=0;
  for(const receipt of history){
    if(seenReceipts.has(receipt.receiptId)||receipt.verdict==='BLOCKED')continue;
    if(seenVersions.has(receipt.targetVersionId)||seenAttempts.has(receipt.attemptId))continue;
    seenVersions.add(receipt.targetVersionId);seenAttempts.add(receipt.attemptId);seenReceipts.add(receipt.receiptId);
    count=receipt.verdict==='PASS'?0:count+1;
  }
  return {count,automaticReworkAllowed:count>0&&count<4,executionFault:count>=4};
}
export function allGatesSatisfied(gates:readonly BotGateStatus[]){return gates.every(g=>g==='PASS'||g==='NOT_REQUIRED');}
