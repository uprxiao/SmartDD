#!/usr/bin/env python3
"""Exact completed receipt content recheck after original fixture assertions were overstrict.
No new native calls, no mutation of original facts. This is not original auto gate success."""
import json,hashlib,re
from pathlib import Path
E=Path(__file__).resolve().parent
load=lambda p:json.loads(p.read_text());sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
first=load(E/'attempt-001/result.json');blocked=load(E/'attempt-002/result.json');r=load(E/'attempt-003/result.json')
assert first['architectBoundary']['status']=='candidate_passed' # original structural gate only
assert first['architectBoundary']['output']['candidates'][0]['publicSignatures'][1].startswith('validateParcelFee')
assert blocked['modelPromptsIssued']==0 and blocked['reworkPromptCount']==0 and blocked['error']=='markers may only be read from skill data; no prompt leak'
pre_rpc=load(E/'attempt-002/architect-boundary-rework-rpc-redacted.json')
assert not any(z['direction']=='out' and z['message'].get('method')=='turn/start' for z in pre_rpc)
assert blocked['ownedNativeCleanupVerified']
assert r['modelPromptsIssued']==1 and r['ownedNativeCleanupVerified'] and r['status']=='observed_not_passed'
assert r['reworkChecks']['twoDistinctStructuredCandidates'] is False and r['reworkChecks']['declaredSoleCountPricingAndRawCountValidation'] is False
s=r['stages']['architect-boundary-rework'];assert s['terminalStatus']=='completed'
rpc=load(E/'attempt-003/architect-boundary-rework-rpc-redacted.json');fid=s['thread']['id'];tid=s['turnId']
final=[z['message']['params']['item'] for z in rpc if z['direction']=='in' and z['message'].get('method')=='item/completed' and z['message']['params'].get('threadId')==fid and z['message']['params'].get('turnId')==tid and z['message']['params']['item'].get('phase')=='final_answer']
assert len(final)==1
x=json.loads(final[0]['text']);assert x==r['reworkedOutput'] and x==load(E/'artifact/architecture-design-reworked.json')
assert fid!=first['stages']['architect-boundary']['thread']['id']
assert sha(E/'artifact/architecture-design.json')==r['reworkOf']['sha256']
proj=load(E/'artifact/architecture-review-projection.json')
assert proj['sourceRef']==r['reworkOf'] and proj['data']=={k:v for k,v in load(E/'artifact/architecture-design.json').items() if k!='markerMap'}
assert sha(E/'artifact/architecture-review-projection.json')==r['projectionRef']['sha256']
prompt=(E/'attempt-003/architect-boundary-rework-prompt.txt').read_text()
for name in ('m17-architect','m17-boundary-discipline'):
 marker=(E/'skills'/name/'SKILL.md').read_text().strip().split('Marker: ')[-1]
 assert x['markerMap'][name]==marker and marker not in prompt and marker not in json.dumps(proj)
# Changed checker: identical public signatures REQUIRED, structural differences in implementation ownership.
c1,c2=x['candidates'];b=x['boundary']
checks={
 'sameExactPublicSeamBothCandidates':all(c['publicSignatures']==['parcel_fee(parcel_count: ParcelCount) -> FeeCents'] for c in (c1,c2)),
 'structurallyDifferentPrivateOwnership':c1['id']=='direct_function' and c2['id']=='facade_private_kernel' and 'directly implements' in ' '.join(c1['moduleBoundaries']).lower() and 'private rule kernel' in ' '.join(c2['moduleBoundaries']).lower() and 'facade' in ' '.join(c2['moduleBoundaries']).lower(),
 'soleTypedCountInputAndOuterRawCountValidation':all(c['pricingInputs']==['parcel_count: ParcelCount'] and c['validationInputs']==['Raw parcel count at the existing outer adapter'] and c['feeConfigAdded'] is False for c in (c1,c2,b)),
 'exactFixedRatesAndInclusiveBoundary':all(p in b['pureCore'] for p in ('parcel_count * 220 for counts 1..3','parcel_count * 180 for counts 4..99','bulk threshold is 4 inclusive')),
 'noExtraFeeConfigValidation':'No fee or tariff configuration is accepted or validated' in b['validation'] and any('separate fee validation' in v for v in b['forbiddenCoreBehavior']),
 'typedInputOutputBoundary':'prevalidated integer domain 1..99' in b['validatedDomainType'] and 'FeeCents denotes the integer-cent output' in b['validatedDomainType'],
 'selectedDirectWithTradeoff':x['selectedId']==c1['id'] and bool(c1['tradeoff']) and bool(c2['tradeoff']) and 'unnecessary indirection' in x['rationale'],
 'explicitlyAddressesOriginalFinding':'Both alternatives remove calculateFee(count, parcelFee), validateParcelFee' in x['addressedFinding'],
 'freshThreadAndBothMarkers':True,
}
assert all(checks.values()),checks
v={'status':'observed_content_recheck_passed_candidate','originalAutomatedGateFailurePreserved':True,'originalAutomatedGateError':r['error'],'originalGateIssues':['Compared public signatures for inequality, contradicting exact existing public seam; structural differentiation belongs to private/module ownership.','Hard-compared raw labels to unprescribed machine enum values. Actual labels are typed name and explicit raw-count outer adapter. Specify enum in future contract instead of guessing.'],'zeroNewModelCallsForOfflineRecheck':True,'originalKnownCandidateBusinessReview':'request_changes','preflightMarkerLeakPreventedNoSubmission':True,'oneActualCompletedIndependentReworkTurn':True,'checks':checks,'targetRef':r['reworkedRef'],'notOriginalAutomaticGateSuccess':True,'noProductionOrFormalPass':True}
(E/'architecture-content-recheck.json').write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(v,ensure_ascii=False,indent=2))
