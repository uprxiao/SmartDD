"""A066 archival read-only numerical projection; no actual state roots."""
from pathlib import Path
import hashlib,json,sys
R=Path(sys.argv[1]).resolve()
E=R/'docs/里程碑/M17_多Agent编排/验收/证据'
assert (E/'M17-M18_DEV74_20261208/README.md').is_file()
out=Path(sys.argv[2]).resolve()
assert out.parent.name=='wy114-a066-audit.02MZlH'
sources={}
def j(relative):
    p=E/relative
    raw=p.read_bytes()
    sources[relative]=hashlib.sha256(raw).hexdigest()
    return json.loads(raw)
def sha(relative):
    p=E/relative
    sources[relative]=hashlib.sha256(p.read_bytes()).hexdigest()
a=j('M17-M18_DEV72_20261208/actual-I/evidence/A066-I-hard-rejection.json')
b=j('M17-M18_DEV72_20261208/actual-I/evidence/A066-I-finite-fulfilled.json')
c=j('M17-M18_DEV74_20261208/actual-e1/result.json')
d=j('M17-M18_DEV74_20261208/actual-e1/independent-postclose.json')
e=j('M17-M18_DEV74_20261208/immutable.json')
f=j('M17-M18_DEV76_20261208/actual-final/evidence/A065-E-precondition.json')
g=j('M17-M18_DEV76_20261208/actual-final/actual-e1/a065-usage-ui-result.json')
h=j('M17-M18_DEV94_20261209/adjudication.json')
i=j('M17-M18_DEV94_20261209/independent/independent-stage1-failure.json')
k=j('M17-M18_DEV109_20261209/codex-independent-login/probe/result.json')
l=j('M17-M18_DEV111_20261209/actual-subscription-v2/actual.json')
m=j('M17-M18_DEV33a_20261208/DEV33a-real-app-continue-run/actual-work-audit.json')
# Only approved, safe text and fixed numeric/boolean proof fields.  No raw
# project/task/account/model response, profile IDs, actual prompt or credentials.
hardCheck=next(x for x in a['blocked']['checks'] if x['key']=='budget')
uiChecks=[{'budgetState':s['budgetPreflight']['state'],'budgetExplanation':s['budgetPreflight']['actual'],
           'priorUsedManagedTurns':s['priorUsedManagedTurns'],'noWorkRun':s['workRunId'] is None,
           'newBusinessIssuance':s['newBusinessIssuance']} for s in d['actualChecks']]
usageRows=[x['usage'] for x in m['budgets'] if isinstance(x['usage'],dict) and x['usage'].get('outcome')=='issued-terminal']
usageFields=['tokens','estimateMicros','chargedMicros','currency']
summary={
 'scope':'Only previously archived evidence; numerical/provenance projection. No new runtime/U/I/E/S.',
 'dev72':{'hard':{'policy':a['hardResult']['policy']['policy']['hardMoneyLimit'],'budgetState':hardCheck['state'],
                    'rejected':a['blocked']['state']=='rejected','noWorkRun':a['blocked']['run'] is None,
                    'sameOriginalRejection':a['blocked']['receipt']==a['originalRejection']['receipt'],
                    'originalBudgetRowsUnchanged':a['originalBudgetRowsUnchanged'],
                    'formalWorkRunsAfter':a['ordinaryWorkRuns'],'existingTasks':a['tasks'],'existingNativeRunRecords':a['nativeRunCount']},
          'finite':{'used':b['finalBudget']['usedManagedTurns'],'reserved':b['finalBudget']['reservedManagedTurns'],'uniqueWorkRunCount':b['uniqueWorkRunCount'],
                    'originalBudgetRowsUnchanged':b['originalBudgetRowsUnchanged'],'controlledCarrierOnly':b['controlledCarrierOnly'],
                    'providerCalls':b['providerCalls'],'allActualAmountsUnknown':all((op.get('usage') or {}).get('chargedMicros') is None for op in b['finalBudget']['operations'])}},
 'dev74':{'realFiveObservationsPassed':c['allFiveActualObservationsPassed'],
          'fullA066':c['fullA066'],'independentWholeA066Passed':d['wholeA066Passed'],
          'profilesWithoutQualification':[{'source':x['source'],'hasProvider':x['provider_id'] is not None} for x in e['profilesWithoutQualification']],
          'realUiBudgetChecks':uiChecks,'securityCountersAllZero':all(x==0 for x in d['all15SafetyCountersZero'].values()),'protectedExact':d['protectedExact']},
 'dev76':{'controlledCarrierOnly':f['controlledCarrierOnly'],'actualProviderCalls':f['actualProviderCalls'],
          'actualNativeModelProcesses':f['actualNativeModelProcesses'],'finalObservedUsage':f['final']['observedUsage'],
          'hardEnforced':f['hardEnforced'],'quote':{key:f['quote'][key] for key in ['currency','estimateMicros','hardMaximumMicros','hardEnforcement']},
          'realUiStepStates':[x['state'] for x in g['steps']],'realUiProviderCalls':g['actualProviderCalls'],'realUiNativeModelProcesses':g['actualNativeModelProcesses']},
 'dev94':{'onlyStageAttempted':i['actualStage1']['onlyStageAttempted'],'actualStageExitCode':i['actualStage1']['exitCode'],
          'actualNativeEstimatorWitness':i['actualNativeEstimatorWitness'],'actualLocalEndpointWitness':i['actualLocalEndpointWitness'],
          'actualNativeCli':h['actualNativeCli'],'actualExternalSuppliers':h['actualExternalSuppliers'],'actualApp':h['actualApp'],'actualListener':h['actualListener'],
          'formalA066Passed':i['formalA066Passed'],'noPolicyFallbackOrRetry':h['noPolicyFallbackOrRetry']},
 'dev109':{'realCodexModel':k['model'],'effort':k['effort'],'requestsIssued':k['requestsIssued'],
           'providerReportedTokenOnly':k['observedAdjacent'],'exactTwoTokenObservations':len(k['usageObservations'])==2,
           'budgetEstimateFieldsPresent':any(any(key in x['normalized']['sample'] for key in ['costUsd','total_cost_usd','estimateMicros','chargedMicros']) for x in k['usageObservations'])},
 'dev111':{'realCodexModel':l['binding']['model'],'requestedEffort':l['binding']['requestedEffort'],'effectiveEffort':l['binding']['effectiveEffort'],
           'actualAccountDigestBound':l['binding']['realAccountDigestBound'],'actualScopeDigestBound':l['binding']['scopeDigestBound'],
           'actualProfileIdPresent':bool(l['binding']['profileId']),'actualStrictBindingLiveOnly':l['binding']['liveOnly'],
           'nativeQualificationStillUnavailable':l['nativeQualificationRemainsUnavailable'],'actualReportedTokens':l['turn']['actualUsage'],
           'zeroFormalBudgetAndWorkRows':all(l['counts'][key]==0 for key in ['bot_works','bot_work_runs','bot_execution_attempts','bot_admissions','bot_budget_operations']),
           'budgetEstimateFieldsPresent':any(key in l['turn']['actualUsage'] for key in ['costUsd','total_cost_usd','estimateMicros','chargedMicros'])},
 'dev33a':{'actualIssuedTerminalRows':len(usageRows),'fourMeasurementFieldsAllNull':all(all(x.get(key) is None for key in usageFields) for x in usageRows),
            'additionalNonterminalBudgetRows':len(m['budgets'])-len(usageRows)},
 'rawSourcesSHA256':sources
}
# Fail if archived facts differ from the contract review; no mutating state.
assert summary['dev72']['hard']['sameOriginalRejection'] and summary['dev72']['hard']['noWorkRun']
assert summary['dev72']['finite']['used']==4 and summary['dev72']['finite']['reserved']==0 and summary['dev72']['finite']['providerCalls']==0
assert summary['dev74']['realFiveObservationsPassed'] and not summary['dev74']['independentWholeA066Passed']
assert uiChecks[0]['budgetState']=='blocked' and uiChecks[1]['budgetState']=='verified' and all(x['noWorkRun'] and not x['newBusinessIssuance'] for x in uiChecks)
assert summary['dev76']['actualNativeModelProcesses']==0 and summary['dev76']['actualProviderCalls']==0
assert summary['dev76']['finalObservedUsage']['clientEstimates']['totals']==[{'currency':'USD','knownMicros':1000,'knownOperations':1}]
assert summary['dev94']['actualStageExitCode']==65 and not summary['dev94']['formalA066Passed']
assert summary['dev109']['providerReportedTokenOnly']['firstTotal']==12304 and summary['dev109']['providerReportedTokenOnly']['totalDelta']==12347
assert summary['dev111']['actualReportedTokens']['total']['totalTokens']==12479 and summary['dev111']['zeroFormalBudgetAndWorkRows']
assert not summary['dev109']['budgetEstimateFieldsPresent'] and not summary['dev111']['budgetEstimateFieldsPresent']
assert summary['dev33a']['actualIssuedTerminalRows']==5 and summary['dev33a']['fourMeasurementFieldsAllNull']
out.write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
print('safe archived A066 projection verified; no current real price receipt, no new tests')

