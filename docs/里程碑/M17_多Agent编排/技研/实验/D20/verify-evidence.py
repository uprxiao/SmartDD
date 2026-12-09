#!/usr/bin/env python3
"""D20 independent read-only evidence cross-check; no provider calls or fixture mutation."""
import collections, hashlib, json, pathlib, sys
root = pathlib.Path(sys.argv[1])
def load(path): return json.loads(path.read_text())
def sha(path): return hashlib.sha256(path.read_bytes()).hexdigest()
def verify(mode):
    base = root / mode
    e = base / "evidence"
    setup, outcome, ledger, calls, events, usage = [load(e/f"{n}.json") for n in ('setup','result','ledger','calls','events','usage')]
    assert sha(base/'source/spec.txt') == setup['specDigest']
    expected = {'policy.py','ledger.py','report.py'} if mode == 'main' else {'policy.py'}
    assert {x['file'] for x in outcome['outputs']} == expected
    assert outcome['delivery'] and not outcome['error'] and not outcome['fatal']
    turn_by_id = {t['turn_id']: t for t in ledger['turns']}
    task_to_profile = {t['task_id']:json.loads(t['selection_json'])['profileId'] for t in ledger['tasks']}
    accepted = [c for c in calls if c['name']=='wy_delegate' and c['accepted']]
    denied = [c for c in calls if c['name']=='wy_delegate' and not c['accepted']]
    dbase = {d['request_key']:d for d in ledger['delegations']}
    receipts = {d['request_key']:d for d in ledger['receipts']}
    assert set(dbase)==set(receipts)=={c['args']['requestKey'] for c in accepted}
    for c in accepted:
        req=c['args']['requestKey'];d=dbase[req];r=receipts[req]
        assert r['state']=='accepted'
        assert c['runId']==d['parent_run_id'] and c['taskId']==d['parent_task_id']
        assert c['result']['childTaskId']==d['child_task_id'] and c['result']['delegationId']==d['delegation_id']
        assert c['contractDigest']==json.loads(r['contract_json'])['contractDigest']
        assert task_to_profile[d['child_task_id']]==c['args']['profileId']
        child_turns=[t for t in ledger['turns'] if t['task_id']==d['child_task_id']]
        assert len(child_turns)==1 and child_turns[0]['source_kind']=='delegation' and child_turns[0]['status']=='completed' and child_turns[0]['native_turn_id']
    for c in denied: assert c['args']['requestKey'] not in dbase
    neg_codes=[c['error'].split(':',1)[0] for c in denied]
    if mode=='main': assert set(neg_codes)=={'E_SELF_REVIEW','E_MEMBER','E_REVIEW_REQUIRED','E_INPUT_VERSION','E_SCOPE'}
    else:
        assert neg_codes==['E_INPUT_VERSION']
        assert len(accepted)==1
        wrong=denied[0]; corrected=accepted[0]
        a,b=(json.loads(c['args']['instructions']) for c in (wrong,corrected))
        assert a['ticket']==b['ticket'] and a['inputVersion']!=setup['specDigest'] and b['inputVersion']==setup['specDigest']
        assert calls.index(wrong)<calls.index(corrected)
        assert any(c['name']=='wy_close_delivery' and not c['accepted'] and 'E_REVIEW_REQUIRED' in c['error'] for c in calls)
    review_events={x['file']:x for x in events if x['event']=='review-created'}
    assert set(review_events)==expected
    for x in outcome['outputs']:
        filename=x['file'];author=x['author'];review=review_events[filename]
        assert x['state']=='passed' and x['digest']==sha(base/'source'/filename)
        assert author==task_to_profile[x['taskId']]==review['author']!=review['reviewer']
        assert review['reviewer']=='review-b' and review['digest']==x['digest'] and review['source']=='system'
        t=turn_by_id[review['turnId']]
        assert t['source_kind']=='system' and t['status']=='completed' and t['native_turn_id']
        assert task_to_profile[review['taskId']]=='review-b' and t['task_id']==review['taskId']
        r=next(r for r in outcome['reviews'] if r['filename']==filename)
        assert r['result']['digest']==x['digest'] and r['result']['verdict']=='PASS'
    oracle=load(e/'oracle-result.json');assert oracle['pass'] and oracle['status']==0
    assert setup['oracleDigest']==oracle['oracleDigest']==sha(base/'harness'/('oracle.py' if mode=='main' else 'oracle-policy.py'))
    assert {x['file']:x['digest'] for x in oracle['files']}=={f:sha(base/'source'/f) for f in expected}
    active={}; max_global=0; max_member=collections.Counter(); counts=collections.Counter()
    for event in events:
        if event['event']=='native-start':
            active[event['nativeTurnId']]=event['member'];counts[event['member']]+=1;max_global=max(max_global,len(active))
            for role,n in collections.Counter(active.values()).items():max_member[role]=max(max_member[role],n)
        elif event['event']=='native-terminal':
            active.pop(event['turn'],None)
    assert max(max_member.values())==1 and sum(counts.values())==outcome['starts']
    queue=[event for event in events if event['event']=='queue']
    if mode=='main':
        assert len(queue)>=1 and queue[0]['member']=='author-a' and queue[0]['m14State']=='queued'
        q=queue[0]; waiting_turn=next(i for i,x in enumerate(events) if x['event']=='native-start' and x['taskId']==q['waiting'])
        drained=next(i for i,x in enumerate(events) if x['event']=='drained' and x['taskId']==q['active'])
        assert drained<waiting_turn
    native_rows=ledger['nativeBindings']
    assert all(x['native_id'] for x in native_rows)
    assert all(p['state']=='stopped' and p['groupDrained'] for p in outcome['drainProofs'])
    assert len(outcome['drainProofs'])==len([r for r in ledger['runs'] if r['pid'] and r['process_started_at']])
    closes=[c for c in calls if c['name']=='wy_close_delivery' and c['accepted']]
    assert closes and set(x['file'] for x in closes[-1]['result']['files'])==expected
    last_parent=turn_by_id[closes[0]['turnId']]
    pending=[t['turn_id'] for t in ledger['turns'] if t['status'] in ['accepted','dispatching','started']]
    if mode!='main':
        assert last_parent['status']=='completed' and not pending and outcome['terminalClean']
    tokens_by_thread={}
    for u in usage: tokens_by_thread[u['payload']['threadId']] = (u['member'], u['payload']['tokenUsage']['total'])
    totals=collections.Counter();by_role=collections.defaultdict(collections.Counter)
    for role,tokens in tokens_by_thread.values():
        by_role[role].update(tokens);totals.update(tokens)
    return {'mode':mode,'nativeTurns':outcome['starts'],'nativeTurnsByRole':dict(counts),'usageEvents':len(usage),
        'nativeThreadUsageTotals':dict(totals),'byRoleUsage':{k:dict(v) for k,v in by_role.items()},'acceptedHandoffs':len(accepted),'rejectedHandoffs':len(denied),
        'negativeCodes':neg_codes,'reviewedOutputs':len(review_events),'oracleTests':10 if mode=='main' else 7,
        'maxSimultaneousActiveTurns':max_global,'perMemberMaxActive':dict(max_member),'observedQueue':len(queue),
        'm14States':{k:v['delivery_state'] for k,v in dbase.items()},'lastDeliveryToolTurnStatus':last_parent['status'],'remainingAcceptedTurns':pending,
        'processGroupsStoppedAndDrained':len(outcome['drainProofs']),'elapsedSeconds':outcome['elapsedSeconds'],
        'terminalClean':bool(outcome.get('terminalClean')),'unknownTokensOmitted':True}
summary=[verify(mode) for mode in ('main','repair') if (root/mode/'evidence/result.json').exists()]
report={'experiments':summary}
if (root/'resume-main/result.json').exists():
    p=root/'resume-main';r=load(p/'result.json');b=load(p/'before.json');events=load(p/'events.json');calls=load(p/'calls.json');u=load(p/'usage.json')
    main=load(root/'main/evidence/ledger.json');old_u=load(root/'main/evidence/usage.json')
    assert b['status']=='stopped' and b['starts']==0 and len(b['queued'])==2
    assert r['pass'] and not r['failed'] and r['starts']==3 and r['oldCounts']==r['countsAfter']=={'delegations':3,'receipts':3,'tasks':7}
    assert r['oldQueue']==b['queued']
    assert len(r['bindings'])==1 and r['bindings'][0]['binding_id']==r['originalBinding']['bindingId'] and r['bindings'][0]['native_id']==r['originalBinding']['nativeId']
    turns={t['turn_id']:t for t in r['turnsAfter']}
    assert all(turns[t]['status']=='completed' for t in r['oldQueue'])
    assert turns[r['originalFailedTurn']]['status']=='failed' and turns[r['newContinuation']['turnId']]['status']=='completed'
    assert not any(t['status'] in ['accepted','dispatching','started'] for t in turns.values())
    assert all(d['delivery_state']=='delivered' for d in r['delegations'])
    assert all(x['state']=='stopped' and x['drained'] for x in r['drains'])
    assert len([x for x in events if x['event']=='start'])==len([x for x in events if x['event']=='terminal' and x['status']=='completed'])==3
    duplicates=[c for c in calls if c['name']=='wy_close_delivery']
    assert duplicates and all(c['result']['duplicate'] and c['result']['files']==r['originalDelivery']['files'] and c['result']['originalAcceptedTurn']==r['originalFailedTurn'] for c in duplicates)
    assert not any(c['name']=='wy_delegate' for c in calls)
    lead=r['originalBinding']['nativeId']
    before=next(x for x in reversed(old_u) if x['payload']['threadId']==lead)['payload']['tokenUsage']['total']
    assert u[0]['payload']['tokenUsage']['total']==before # native resume echoes prior cumulative usage; don't double count.
    after=u[-1]['payload']['tokenUsage']['total']
    usage_delta={k:v-before.get(k,0) for k,v in after.items()}
    assert all(v>=0 for v in usage_delta.values())
    assert load(p/'native-identity.json')['verifiedNativeTurns']==3
    report['sameMainResume']={'nativeTurns':3,'nativeTurnsAllCompleted':True,'priorReceiptReused':True,'originalFailedNotResent':True,'remainingAcceptedTurns':0,'newDelegations':0,
        'oldQueueCompleted':len(r['oldQueue']),'sameNativeBinding':True,'deltaTokens':usage_delta,'usageEvents':len(u),'elapsedSeconds':r['elapsedSeconds'],
        'delegationsDelivered':3,'processGroupsStoppedAndDrained':len(r['drains'])}
if (root/'restart-native/restore-result.json').exists():
    p=root/'restart-native';seam=load(p/'crash-seam.json');r=load(p/'restore-result.json');cleanup=load(p/'native-cleanup.json');driver=load(p/'driver-result.json')
    assert driver['passed'] and driver['maxRealNativeTurns']==1 and seam['nativeStarts']==1 and seam['firstStatus']=='started' and seam['secondStatus']=='accepted'
    assert seam['nativeVisibleDelta']['textLength']>0 and r['priorHostState']=='stopped' and cleanup['exactGroupDrained'] and not cleanup['signals']
    assert r['priorRun']['status']=='orphaned' and r['priorRun']['error']=='HOST_RESTARTED' and r['originalFinalStatus']=='unknown'
    assert r['oldReplay']['duplicate'] and r['oldReplay']['turnId']==seam['firstReceipt']['turnId'] and r['oldReplay']['status']=='unknown'
    assert r['queuedReplay']['duplicate'] and r['queuedReplay']['turnId']==seam['secondReceipt']['turnId'] and r['queuedReplay']['status']=='accepted'
    assert r['statusAfterRecovery']=='stopped' and r['taskQueue']==[seam['secondReceipt']['turnId']] and r['recoveredNativeStarts']==r['recoveredLaunchResolutions']==0
    assert all(load(p/'native-identity.json')['checked'].values())
    report['actualInterruptedNativeRestart']={'nativeTurns':1,'priorHostStopped':True,'nativeGroupDrained':True,'oldFinalStatus':'unknown','oldRunStatus':'orphaned','queuedStillAccepted':1,'taskStatus':'stopped','recoveredNativeStarts':0,'originalResends':0,'completeUsageReceipt':False}
report['totalNativeTurns']=sum(x['nativeTurns'] for x in summary)+report.get('sameMainResume',{}).get('nativeTurns',0)+report.get('actualInterruptedNativeRestart',{}).get('nativeTurns',0)
report['knownReportedTokens']=sum(x['nativeThreadUsageTotals']['totalTokens'] for x in summary)+report.get('sameMainResume',{}).get('deltaTokens',{}).get('totalTokens',0)
print(json.dumps(report,ensure_ascii=False,indent=2))
