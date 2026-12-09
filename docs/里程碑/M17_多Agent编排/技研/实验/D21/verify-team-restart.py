#!/usr/bin/env python3
"""Independently cross-check D21-S allowlisted evidence. Never dispatches work."""
import collections
import hashlib
import json
import pathlib
import sys

root=pathlib.Path(sys.argv[1])
if (root/'evidence').is_dir():
    root=root/'evidence'
def load(name):
    return json.loads((root/name).read_text())
def relevant(queue,task):
    return next(q for q in queue if q['task_id']==task and q['state'] in ('queued','active','unknown'))
def validate():
    seam=load('prepare-crash-seam.json')
    prep_events=load('prepare-events.json')
    assert seam['nativeStarts']==3
    assert seam['condition']==dict(actualAuthorActive=True,actualSameInstanceQueued=True,actualReviewPending=True)
    unknown,queued,review=seam['unknown'],seam['queued'],seam['review']
    snapshot=seam['snapshot']
    ua,qa,ra=(relevant(snapshot['queue'],x['taskId']) for x in (unknown,queued,review))
    assert ua['state']=='active' and qa['state']==ra['state']=='queued'
    assert ua['member_id']==qa['member_id'] and ua['ordinal']<qa['ordinal']
    assert unknown['visible']['length']>0 and unknown['visible']['runId']==unknown['runId']
    assert unknown['group']['state']=='running'
    assert any(e['event']=='native-start' and e['runId']==unknown['runId'] and e['nativeTurnId']==unknown['nativeTurnId'] for e in prep_events)
    assert not any(e['event']=='native-terminal' and e['runId']==unknown['runId'] for e in prep_events)
    first=next(t for t in snapshot['tickets'] if t['ticket']==review['ticket'])
    assert first['state']=='review_pending' and first['current_sha']==review['sha']
    assert len(snapshot['requests'])==3==len(seam['requests'])
    assert {r['request_key'] for r in snapshot['requests']}=={r['raw']['requestKey'] for r in seam['requests']}
    assert all(r['state']=='accepted' for r in snapshot['requests'])
    assert all(r['receipt']['childTaskId']==r['taskId'] and r['gate']=='new' for r in seam['requests'])
    before=load('restore-before-drain.json')
    prior=load('restore-prior-native-cleanup.json')
    assert before['oldHost']=='stopped' and before['snapshot']['state']['paused']==1
    ub=relevant(before['snapshot']['queue'],unknown['taskId'])
    assert ub['state']=='unknown' and ub['ordinal']==ua['ordinal'] and ub['member_id']==ua['member_id']
    assert relevant(before['snapshot']['queue'],queued['taskId'])==qa
    assert relevant(before['snapshot']['queue'],review['taskId'])==ra
    assert before['queued']['status']==before['review']['status']=='accepted'
    assert all(p['drained'] and p['status']=='stopped' and p['groupAfter']['state']=='stopped' for p in prior)
    assert any(p['runId']==unknown['runId'] for p in prior)
    paused=load('restore-paused-result.json')
    assert paused['passedS1'] and paused['passedS2'] and paused['passedS3'] and paused['newStartsBeforeContinue']==0
    assert paused['statuses']==dict(queued='stopped',review='stopped')
    assert paused['oldUnknown']['status']=='unknown' and paused['oldUnknown']['turn_id']==unknown['turnId']
    assert paused['oldReplay']['duplicate'] and paused['oldReplay']['turn']['turn_id']==unknown['turnId']
    assert paused['oldReplay']['turn']['status']=='unknown'
    assert paused['queuedReplay']['duplicate'] and paused['queuedReplay']['turn']['turn_id']==queued['turnId']
    assert paused['reviewReplay']['duplicate'] and paused['reviewReplay']['turn']['turn_id']==review['turnId']
    assert all(r['action']['action']=='reuse-original' and r['action']['receipt']==r['original'] for r in paused['replays'])
    result={'S1':True,'S2':True,'S3':True,'S4':False,'continuedAuthorQueue':False,'candidateDeliveryAccepted':False,
      'seamNativeStarts':seam['nativeStarts'],'originalPendingReview':review['ticket'],'originalUnknownTurn':unknown['turnId'],
      'originalQueuedTurn':queued['turnId'],'originalKeysReused':len(paused['replays']),'recoveredStartsBeforeContinue':0,
      'originalPhysicalGroupsDrained':len(prior),'originalMemberQueueOrdinals':[ua['ordinal'],qa['ordinal'],ra['ordinal']]}
    cleanup_path=root/'restore-cleanup.json'
    if cleanup_path.exists():
        cleanup=load('restore-cleanup.json')
        result['nativeTurns']=seam['nativeStarts']+cleanup['starts']
        assert result['nativeTurns']<=10
        result['newPhysicalGroupsDrained']=all(x['drained'] and x['state']=='stopped' for x in cleanup['proof'])
    if (root/'restore-continued-result.json').exists():
        continued=load('restore-continued-result.json')
        disposition=continued['continuedDisposition']
        assert disposition['taskId']==unknown['taskId'] and disposition['oldTurnId']==unknown['turnId']
        assert disposition['oldOrdinal']==ua['ordinal'] and disposition['queueOrdinal']>qa['ordinal']
        assert disposition['newInputKey']!=disposition['oldInputKey'] and disposition['replayedOriginal'] is False
        assert continued['oldOriginalStillUnknown']['status']=='unknown'
        assert len(continued['postContinue']['requests'])==len(snapshot['requests'])
        assert {r['request_key'] for r in continued['postContinue']['requests']}=={r['request_key'] for r in snapshot['requests']}
        assert len(continued['postContinue']['tickets'])==len(snapshot['tickets'])
        result['continuedAuthorQueue']=bool(continued['continuedQueue'])
        if result['continuedAuthorQueue']:
            assert continued['queuedActual']['turn_id']==queued['turnId'] and continued['queuedActual']['status']=='completed'
            assert continued['continuedOriginal']['turn_id']!=unknown['turnId']
            assert continued['continuedOriginal']['task_id']==unknown['taskId'] and continued['continuedOriginal']['source_kind']=='system'
            assert continued['continuedOriginal']['status']=='completed'
            assert [e['taskId'] for e in continued['actualStartOrder']]==[queued['taskId'],unknown['taskId']]
        result['actualCurrentReviewCount']=len(continued.get('reviewOutcomes',[]))
        result['teamQueueClear']=bool(continued.get('teamQueueClear'))
        result['candidateDeliveryAccepted']=bool(continued.get('deliveryAccepted'))
        result['remainingOriginalParentNotifications']=continued.get('remainingParentNotifications',[])
        if result['candidateDeliveryAccepted']:
            actual=load('restore-mini-oracle-and-delivery-gate.json')
            frozen=load('prepare-frozen-mini-oracle.json')
            assert hashlib.sha256(frozen['source'].encode()).hexdigest()==frozen['digest']==seam['miniOracleDigest']==actual['observed']['oracleDigest']
            assert actual['observed']['pass'] and actual['deliveryGate']['ready'] and len(actual['observed']['checks'])==9
            lead=load('restore-actual-lead-report.json')
            assert lead['verified'] and lead['value']['integrationSha']==actual['observed']['integrationSha']
            assert len(continued['postContinue']['reviews'])==3
            assert all(r['verdict']=='PASS' and r['state']=='current' for r in continued['postContinue']['reviews'])
        result['S4']=bool(continued['allDelivery'])
        if result['S4']:
            assert result['continuedAuthorQueue'] and result['candidateDeliveryAccepted'] and result['teamQueueClear']
            assert not result['remainingOriginalParentNotifications']
    # A genuine negative fixture closure can preserve a read-only independent seam
    # even if the original worker was stopped after all native processes drained.
    if (root/'restore-safe-partial.json').exists():
        partial=load('restore-safe-partial.json')
        assert partial['S1'] and partial['S2'] and partial['S3'] and partial['continuedQueue'] and not partial['S4']
        old=partial['originalUnknown']; pending=partial['originalQueued']; new=partial['explicitNewOriginalTaskContinuation']
        assert old['turn_id']==unknown['turnId'] and old['status']=='unknown'
        assert pending['turn_id']==queued['turnId'] and pending['status']=='completed'
        assert new['task_id']==old['task_id'] and new['turn_id']!=old['turn_id'] and new['client_input_id']!=old['client_input_id']
        assert new['status']=='completed' and new['source_kind']=='system'
        assert [x['taskId'] for x in partial['actualAuthorStartOrder']]==[queued['taskId'],unknown['taskId']]
        assert len(partial['candidateRequests'])==len(partial['candidateTickets'])==3
        assert {r['request_key'] for r in partial['candidateRequests']}=={r['request_key'] for r in snapshot['requests']}
        assert all(x['state']=='released' for x in partial['candidateQueue'] if x['kind'] in ('author','rework'))
        assert sum(x['state']=='queued' and x['kind']=='review' for x in partial['candidateQueue'])==partial['remainingAcceptedSystemReviews']==2
        assert all(x['group']['state']=='stopped' and not x['group']['processes'] for x in partial['allNativeGroups'])
        assert partial['hostAfterStop']['state']=='stopped' or partial['hostAfterStop'].get('startedAt')!=partial['hostBirth']['startedAt']
        assert partial['nativeTurns']<=10
        assert partial['actualReviews'][0]['verdict']=='FAIL'
        old_binding=next(x['run']['binding_id'] for x in partial['allNativeGroups'] if x['run']['run_id']==old['run_id'])
        new_binding=next(x['run']['binding_id'] for x in partial['allNativeGroups'] if x['run']['run_id']==new['run_id'])
        result.update(S4=False,continuedAuthorQueue=True,candidateDeliveryAccepted=False,nativeTurns=partial['nativeTurns'],
            newPhysicalGroupsDrained=True,actualCurrentReviewCount=len(partial['actualReviews']),remainingAcceptedSystemReviewsAtOriginalPartial=2,
            sameOriginalTask=True,sameNativeBinding=bool(old_binding and old_binding==new_binding),
            safePartialClosureReason=partial['reason'])
    if (root/'finish-cleanup.json').exists():
        cleanup=load('finish-cleanup.json')
        assert cleanup['starts']<=4
        assert all(p['state']=='stopped' and p['drained'] for p in cleanup['proof'])
        result['nativeTurns']=result.get('nativeTurns',seam['nativeStarts'])+cleanup['starts']
        assert result['nativeTurns']<=14
        result['newPhysicalGroupsDrained']=True
        result['followupNativeTurns']=cleanup['starts']
        if (root/'finish-result.json').exists():
            finish=load('finish-result.json')
            assert finish['originalUnknownStillUnknown']['status']=='unknown'
            assert finish['originalFailedReviewWasNotRewritten'] and finish['originalTicketUnchanged']
            assert finish['additionalNativeTurns']==cleanup['starts']
            assert finish['cumulativeNativeTurns']==result['nativeTurns']
            assert finish['sameNativeBinding'] and finish['currentAuthorRework']['source_kind']=='system'
            assert len(finish['after']['requests'])==3 and len(finish['after']['tickets'])==3
            assert {q['contract']['contractDigest'] for q in finish['after']['tickets']}=={q['contract']['contractDigest'] for q in snapshot['tickets']}
            old_fail=finish['originalFailedReview']
            assert any(x['receipt_id']==old_fail['receipt_id'] and x['verdict']=='FAIL' and x['state']=='expired' for x in finish['after']['reviews'])
            result['failedReviewRetainedExpired']=True
            result['successfulNewAuthorVersion']=finish['currentAuthorRework']['status']=='completed'
            result['sameAuthorReworkNativeBinding']=finish['sameNativeBinding']
            result['actualCurrentReviewCount']=sum(r['state']=='current' for r in finish['after']['reviews'])
            result['teamQueueClear']=not any(q['state'] in ('queued','active','unknown') for q in finish['after']['queue'])
            result['remainingAcceptedSystemReviews']=sum(q['state']=='queued' and q['kind']=='review' for q in finish['after']['queue'])
            result['hostCurrentDeliveryGatePassed']=bool(finish['currentGate'] and finish['currentGate']['ready'])
            if result['hostCurrentDeliveryGatePassed']:
                observed=finish['oracleResult'];frozen=load('prepare-frozen-mini-oracle.json')
                assert hashlib.sha256(frozen['source'].encode()).hexdigest()==observed['oracleDigest']==seam['miniOracleDigest']
                assert observed['pass'] and len(observed['checks'])==9 and all(x['pass'] for x in observed['checks'])
                assert all(t['state']=='integrated' for t in finish['after']['tickets'])
                assert all(r['verdict']=='PASS' for r in finish['after']['reviews'] if r['state']=='current')
                assert len(finish['actualReviews'])==3 and all(x.get('methodPass') for x in finish['actualReviews'])
                assert all(x['integration']['exact'] and x['integration']['check']['pass'] for x in finish['actualReviews'])
                result['miniOraclePassed']=9
            result['remainingOriginalParentNotifications']=len(finish['remainingParentNotifications'])
            result['nativeLeadFinalReport']=bool(finish['completeNativeLeadReport'])
            result['S4']=bool(finish['allS4Delivery'])
            # Keep current host gate separate from original native lead delivery.
            assert not result['S4'] or result['nativeLeadFinalReport']
    if (root/'final-cleanup.json').exists():
        cleanup=load('final-cleanup.json')
        assert cleanup['starts']<=5
        assert all(p['state']=='stopped' and p['drained'] for p in cleanup['proof'])
        result['nativeTurns']=result.get('nativeTurns',seam['nativeStarts'])+cleanup['starts']
        assert result['nativeTurns']<=15
        result['finalNativeTurns']=cleanup['starts']
        if (root/'final-result.json').exists():
            last=load('final-result.json');before=load('final-paused-before-final.json');finish=load('finish-result.json')
            assert last['starts']==cleanup['starts']==5 and last['cumulativeNativeTurns']==result['nativeTurns']
            assert before['starts']==0 and before['taskStatus']=='stopped'
            assert len(before['originalParentQueue'])==4
            original=[t['turn_id'] for t in before['originalParentQueue']]
            assert last['expectedIds'][:4]==original and last['expectedIds']==last['actualOrder']
            assert last['expectedIds'][-1]==last['finalTurn']['turn_id']
            assert last['finalTurn']['source_kind']=='system' and last['finalTurn']['status']=='completed'
            assert all(t['status']=='completed' for t in last['actualTurns'])
            assert all(b==last['oldLeadBinding'] for b in last['bindings'])
            assert last['originalOwnerTask']==seam['leadId']
            assert last['originalUnknownStillUnknown']['turn_id']==unknown['turnId'] and last['originalUnknownStillUnknown']['status']=='unknown'
            assert last['inventoryBefore']==last['inventoryAfter']==before['inventory']
            assert len(last['m14MergeChecks'])==3 and all(x['delivery_state']=='delivered' and x['mergeCheck']['pass'] for x in last['m14MergeChecks'])
            assert not last['remainingParentNotifications'] and last['ownerTaskStatus']=='completed'
            assert last['afterGate']['ready'] and last['afterGate']['tickets']==finish['currentGate']['tickets']
            assert last['integrationShaBeforeAndAfter']==finish['oracleResult']['integrationSha']
            assert last['previousOldFail']['verdict']=='FAIL' and last['previousOldFail']['state']=='expired'
            assert all(q['state'] not in ('queued','active','unknown') for q in last['teamQueue'])
            result['nativeLeadFinalReport']=last['finalNativeLeadReportVerified']
            result['remainingOriginalParentNotifications']=0
            result['sameOriginalLeadBinding']=True
            result['originalParentNotificationsCompletedFIFO']=4
            result['actualM14CurrentMergeChecksPassed']=3
            result['ownerTaskStatus']='completed'
            result['newWorkDuplicates']=0
            result['candidateDeliveryAccepted']=bool(last['finalNativeLeadReportVerified'])
            result['S4']=bool(last['allS4Delivery'])
            assert result['S4']==result['nativeLeadFinalReport']
    # Model usage source is native thread totals; resume may repeat cumulative values.
    last={}
    for file in ['prepare-usage.json','restore-usage.json','finish-usage.json','final-usage.json']:
        p=root/file
        if p.exists():
            for event in load(file):
                payload=event['payload']; total=payload.get('tokenUsage',{}).get('total')
                if payload.get('threadId') and total: last[payload['threadId']]=total
    totals=collections.Counter()
    for value in last.values():totals.update(value)
    result['nativeThreadsWithUsage']=len(last)
    result['nativeReportedUsageTotals']=dict(totals)
    return result
print(json.dumps(validate(),ensure_ascii=False,indent=2))
