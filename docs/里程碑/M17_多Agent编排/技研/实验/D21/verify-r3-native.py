#!/usr/bin/env python3
"""Offline evidence verification for D21-R3 controlled live supplement."""
import collections
import hashlib
import json
import pathlib
import sys
root=pathlib.Path(sys.argv[1]);root=root/'evidence' if (root/'evidence').is_dir() else root
def load(name):return json.loads((root/name).read_text())
initial=load('initial-history.json')
events=load('events.json')
turns=load('actual-native-turns.json') if (root/'actual-native-turns.json').exists() else []
reviews=load('reviews.json')
versions=load('versions.json')
roll={'historicalFixtureNotNative':True,'oldHistoryGitVersions':3,'oldLimitedPassReceipts':3,'actualNativeStarts':sum(e['event']=='native-start' for e in events),
      'actualCompletedNativeTurns':len(turns),'historicalOldPassNotComprehensive':True,'actualOldVersionFail':False,'actualSameUpstreamRework':False,
      'actualCurrentUpstreamPass':False,'downstreamRebuiltOnActualNewInput':False,'actualCurrentDownstreamPass':False,'finalOraclePassed':False,'R3':False}
assert roll['actualNativeStarts']<=6
assert initial['historicalScope']=='DETERMINISTIC_INITIAL_GIT_AND_LIMITED_PASS_NOT_NATIVE'
initial_snap=initial['tickets']
assert len(initial_snap['tickets'])==3
assert all(t['state']=='integrated' for t in initial_snap['tickets'])
assert len(initial_snap['reviews'])==3 and all(r['verdict']=='PASS' for r in initial_snap['reviews'])
assert all(r['receipt_id'].startswith('r3-initial-deterministic-limited-pass-') for r in initial_snap['reviews'])
if (root/'actual-fail-stale.json').exists():
    fail=load('actual-fail-stale.json')
    assert fail['strictFail']['status']==1 and not fail['strictFail']['data']['checks']['weekend']['pass']
    assert fail['actualFail']['actual'] and fail['actualFail']['sha']==initial['up']
    assert fail['actualFail']['v']['verdict']=='FAIL'
    assert fail['invalidated']==['downstream'] and fail['unrelatedUnaffected']
    stale=fail['stale']
    st={t['ticket']:t for t in stale['tickets']}
    assert st['upstream']['state']=='rework' and st['downstream']['state']=='stale' and st['unrelated']['state']=='integrated'
    assert any(r['ticket']=='downstream' and r['sha']==initial['down'] and r['state']=='expired' for r in stale['reviews'])
    assert any(r['ticket']=='upstream' and r['sha']==initial['up'] and r['verdict']=='PASS' and r['state']=='expired' for r in stale['reviews'])
    roll['actualOldVersionFail']=True;roll['downstreamOldEvidenceExpired']=True
real_versions={x['ticket']:x for x in versions if x.get('actualNativeTurn')}
real_reviews=[r for r in reviews if r.get('actual')]
if 'upstream' in real_versions:
    u=real_versions['upstream'];t=next(t for t in turns if t['turn']['turn_id']==u['actualNativeTurn']);baseline=next(t for t in turns if t['key']=='r3-old-upstream-native-inspect')
    assert u['sha']!=initial['up'] and u['sameOriginalBinding'] and t['bindingId']==baseline['bindingId'] and t['nativeSessionId']==baseline['nativeSessionId'] and t['taskId']==baseline['taskId']
    roll['actualSameUpstreamRework']=True
    roll['actualCurrentUpstreamPass']=any(r['ticket']=='upstream' and r['sha']==u['sha'] and r['v']['verdict']=='PASS' for r in real_reviews)
if 'downstream' in real_versions:
    d=real_versions['downstream'];pre=load('downstream-original-idle-binding.json');inputs=load('actual-downstream-new-input.json');u=real_versions['upstream']
    t=next(t for t in turns if t['turn']['turn_id']==d['actualNativeTurn'])
    assert pre['realModelTurnsDispatched']==0 and pre['taskId']==t['taskId'] and pre['bindingId']==t['bindingId'] and pre['nativeSessionId']==t['nativeSessionId']
    assert d['startInputs']['ticket:upstream']==u['sha']==inputs['newUpstream'] and inputs['actualReady']['ready']
    assert d['sha']!=initial['down']
    roll['downstreamRebuiltOnActualNewInput']=True;roll['downstreamIdleBindingPreserved']=True
    roll['actualCurrentDownstreamPass']=any(r['ticket']=='downstream' and r['sha']==d['sha'] and r['v']['verdict']=='PASS' for r in real_reviews)
method_by_turn={}
if (root/'methods.json').exists():
    method_by_turn={m['turnId']:m for m in load('methods.json')}
def commands(turnid):
    return [(str(i.get('payload',{}).get('command','')),i.get('payload',{}).get('exitCode')) for i in method_by_turn.get(turnid,{}).get('items',[]) if i.get('type')=='command_execution']
actual_fail=[r for r in real_reviews if r['ticket']=='upstream' and r['v']['verdict']=='FAIL']
if actual_fail:
    cmds=commands(actual_fail[0]['receiptId'])
    assert any('python' in cmd.lower() and 'weekday' in cmd and code==0 for cmd,code in cmds)
    assert any('python' in cmd.lower() and 'weekend' in cmd and code==1 for cmd,code in cmds)
    roll['oldNativeReviewerActuallyRanWeekdayAndWeekend']=True
for ticket,v in real_versions.items():
    cmds=commands(v['actualNativeTurn'])
    roll['actualAuthor'+ticket.title()+'PythonTest']=any('python' in c.lower() and code==0 for c,code in cmds)
    roll['actualAuthor'+ticket.title()+'GitCommit']=any('git commit' in c.lower() and code==0 for c,code in cmds)
if (root/'result.json').exists():
    result=load('result.json');assert result['pass'] and result['nativeTurns']==6 and result['oldHistoryIsDeterministic']
    assert result['actualGate']['ready'] and result['finalOracle']['data']['pass']
    assert all(check['pass'] for check in result['finalOracle']['data']['checks'].values())
    assert result['originalAuthorBindingSame'] and result['originalDownstreamBindingSame']
    assert result['downstreamUsedCurrentInputCommit']==result['newUpstream'] and result['unrelatedUnchanged']
    own=result['final'];assert all(t['state']=='integrated' for t in own['tickets'])
    assert len([r for r in own['reviews'] if r['ticket']=='unrelated'])==1
    assert len([r for r in own['reviews'] if r['state']=='expired'])==3
    assert not any(q['state'] in ('queued','active','unknown') for q in own['queue'])
    assert all(x['methodPass'] for x in turns)
    assert all(roll[k] for k in ['actualAuthorUpstreamPythonTest','actualAuthorUpstreamGitCommit','actualAuthorDownstreamPythonTest','actualAuthorDownstreamGitCommit'])
    roll['finalOraclePassed']=True;roll['finalOracleChecks']=len(result['finalOracle']['data']['checks'])
    roll['unrelatedFileAndReceiptUnchanged']=True;roll['R3']=all(roll[k] for k in ['actualOldVersionFail','actualSameUpstreamRework','actualCurrentUpstreamPass','downstreamRebuiltOnActualNewInput','actualCurrentDownstreamPass','finalOraclePassed'])
if (root/'cleanup.json').exists():
    c=load('cleanup.json');assert c['started']==roll['actualNativeStarts']
    assert all(p['state']=='stopped' and p['drained'] for p in c['proof'])
    roll['allOwnedPhysicalProcessesDrained']=True;roll['physicalRunCount']=len(c['proof'])
if (root/'known-startup-failure.json').exists():
    f=load('known-startup-failure.json');old=f['failedM14Input']
    assert f['knownStartupFailure'] and f['actualModelTurnNotDispatched']
    assert old['status']=='failed' and old['native_turn_id'] is None and old['run_id'] is None and old['error_code']=='REJECTED'
    assert 'thread not found' in f['actualNativeError']['message']
    assert f['priorPreopen']['realModelTurnsDispatched']==0
    roll['oldIdleHandshakeNotRecoverable']=True;roll['knownFailureWasNotDispatched']=True
if (root/'recovery-cleanup.json').exists():
    cleanup=load('recovery-cleanup.json');assert cleanup['started']<=2 and all(p['state']=='stopped' and p['drained'] for p in cleanup['proof'])
    roll['actualNativeStarts']+=cleanup['started'];assert roll['actualNativeStarts']<=6
    roll['physicalRunCount']+=len(cleanup['proof'])
    newturns=load('recovery-native-turns.json') if (root/'recovery-native-turns.json').exists() else []
    roll['actualCompletedNativeTurns']+=len(newturns)
    if (root/'recovery-result.json').exists():
        result=load('recovery-result.json');old=load('known-startup-failure.json');d=load('recovery-new-downstream-version.json');review=load('recovery-actual-review.json')
        assert result['pass'] and result['cumulativeNativeTurns']==6==roll['actualNativeStarts']
        assert result['sameOriginalDownstreamTask'] and result['sameOriginalDownstreamWorktree']
        assert not result['sameOldIdleNativeBinding']
        assert result['oldFailedInputNeverDispatched']['turn_id']==old['failedM14Input']['turn_id'] and result['oldFailedInputNeverDispatched']['native_turn_id'] is None
        assert result['oldIdleBindingRetained']['binding_id']==old['priorPreopen']['bindingId']
        assert d['author']['bindingId']!=d['oldIdleBinding'] and d['author']['taskId']==d['originalTask']==old['failedM14Input']['task_id']
        assert d['inputSha']==result['declaredInputSha']==result['actualNewInputSha']==real_versions['upstream']['sha']
        assert d['ver']['version']==2 and result['currentDownstream']!=initial['down']
        assert d['author']['turn']['client_input_id']==result['explicitNewInputKey'] and result['explicitNewInputKey']!=old['failedM14Input']['client_input_id']
        assert review['result']['sha']==result['currentDownstream'] and review['result']['verdict']=='PASS'
        assert result['actualGitCheck']['pass'] and result['finalOracle']['data']['pass'] and result['gate']['ready']
        assert result['unrelatedUnchanged']
        olddown=next(t for t in initial['tickets']['tickets'] if t['ticket']=='downstream')
        finaldown=next(t for t in result['final']['tickets'] if t['ticket']=='downstream')
        assert olddown['contract']['contractDigest']==finaldown['contract']['contractDigest']==d['contractDigest']
        assert finaldown['startInputs']['ticket:upstream']==d['inputSha']
        assert all(t['state']=='integrated' for t in result['final']['tickets'])
        assert not any(q['state'] in ('queued','active','unknown') for q in result['final']['queue'])
        assert any(x['ticket']=='downstream' and x['sha']==initial['down'] and x['state']=='expired' for x in result['final']['reviews'])
        mm={m['turnId']:m for m in load('recovery-methods.json')};assert all(t['methodPass'] for t in newturns)
        author_cmds=[(str(x.get('payload',{}).get('command','')),x.get('payload',{}).get('exitCode')) for x in mm[d['author']['turn']['turn_id']]['items'] if x.get('type')=='command_execution']
        assert any('python' in cmd.lower() and rc==0 for cmd,rc in author_cmds)
        assert any('git commit' in cmd.lower() and rc==0 for cmd,rc in author_cmds)
        roll.update(downstreamRebuiltOnActualNewInput=True,actualCurrentDownstreamPass=True,finalOraclePassed=True,finalOracleChecks=len(result['finalOracle']['data']['checks']),unrelatedFileAndReceiptUnchanged=True,
            sameOriginalDownstreamTask=True,sameOriginalDownstreamWorktree=True,sameOldDownstreamNativeBinding=False,downstreamNewCompatibilityBinding=True,
            actualAuthorDownstreamPythonTest=True,actualAuthorDownstreamGitCommit=True)
        roll['R3']=all(roll[k] for k in ['actualOldVersionFail','actualSameUpstreamRework','actualCurrentUpstreamPass','downstreamRebuiltOnActualNewInput','actualCurrentDownstreamPass','finalOraclePassed'])
if (root/'native-identities.json').exists():
    n=load('native-identities.json');assert n['codexVerifiedTurns']==roll['actualNativeStarts'] and not n['codexMissingTurns'];roll['actualNativeIdentityVerified']=n['codexVerifiedTurns']
usage={}
for name in ['usage.json','recovery-usage.json']:
    if (root/name).exists():
        for u in load(name):
            p=u['payload'];total=p.get('tokenUsage',{}).get('total')
            if p.get('threadId') and total:usage[p['threadId']]=total
counts=collections.Counter()
for v in usage.values():counts.update(v)
roll['nativeReportedUsageTotals']=dict(counts)
print(json.dumps(roll,ensure_ascii=False,indent=2))
