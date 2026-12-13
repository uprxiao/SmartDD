from datetime import datetime
from hashlib import sha256
from pathlib import Path
import json
import re

HERE=Path(__file__).resolve().parent
assert str(HERE)=='/private/tmp/willyou-multiwork-queue-scope.szdm40z3'
ACCEPTANCE=Path('/Users/hx/hx/hxWork/SmartDD/docs/里程碑/M17_多Agent编排/验收')
ROOT=ACCEPTANCE/'证据/并行测试'
HEX=re.compile(r'[a-f0-9]{64}\Z')


def digest(file):
    h=sha256()
    with file.open('rb') as stream:
        while data:=stream.read(1024*1024): h.update(data)
    return h.hexdigest()


def read(path):
    assert path.resolve(strict=True)==path and path.is_relative_to(ACCEPTANCE)
    return json.loads(path.read_text())


def one(seq):
    values=list(seq)
    assert len(values)==1,values
    return values[0]


def package(tag):
    group=one(ROOT.glob('M17-'+tag+'-*'))
    return one(group.glob('*/attempt-001/package-verification.json'))


def archive(tag):
    path=one(one(ROOT.glob('M17-'+tag+'-*')).glob('*/attempt-001'))
    doc=path/'manifest.json'
    original=read(doc)['files']
    assert all(HEX.fullmatch(value) for value in original.values())
    for name,expected in original.items():
        actual=path/name
        assert actual.resolve(strict=True)==actual and actual.is_relative_to(path) and digest(actual)==expected,name
    return path,{'manifest':str(doc),'sha256':digest(doc),'filesVerified':len(original)}


def iso_ms(value):
    return int(round(datetime.fromisoformat(value.replace('Z','+00:00')).timestamp()*1000))


def in_archive(path,name):
    return read(path/(name+'.json'))


bases={tag:archive(tag) for tag in ('IES256','IES266','IES270','I250')}
q0,source0=bases['IES256'];q1,source1=bases['IES266'];q2,source2=bases['IES270'];i250,prior=bases['I250']
fresh=in_archive(q0,'result'); reopening=in_archive(q1,'result'); closing=in_archive(q2,'result')
assert fresh['baseline']==reopening['baseline']==closing['baseline']
a71=package('US249');a73=package('US289')
build71=read(a71); build73=read(a73)
assert digest(a71)==fresh['baseline']['packageVerification']
assert build71['asarSha256']==fresh['baseline']['asarSha256'] and build71['nativeProcessIdentitySha256']==fresh['baseline']['native']
assert all(build71[k]!=build73[k] for k in ('asarSha256','mainSha256','appExecutableSha256'))
assert build71['nativeProcessIdentitySha256']==build73['nativeProcessIdentitySha256']
assert all(v['host']=='darwin-arm64' and v['sourceRun']==fresh['sourceRun'] for v in (fresh,reopening,closing))

pre=in_archive(q1,'before-exit'); closed=in_archive(q1,'closed'); cold0=in_archive(q1,'cold-start'); cold=in_archive(q1,'cold-after-window')
claimed=in_archive(q1,'after-first-continue');repeat=in_archive(q1,'after-repeat');drain=in_archive(q1,'after-author-drain');final=in_archive(q2,'final-closed')
all_obs=[pre,closed,cold0,cold,claimed,repeat,drain,final]
assert fresh['timeBeforeExit']==pre['observedAtUnixMs']
assert all(obs['work']['X']==pre['work']['X'] for obs in all_obs)
assert pre['work']['X']['work']['state']=='delivered'
assert len({obs['work'][item]['work']['projectId'] for item in ('X','Y','Z') for obs in all_obs})==1
assert len({obs['work'][item]['work']['teamId'] for item in ('X','Y','Z') for obs in all_obs})==1

KEYS=('memberId','admissionSequence','commonSequence','admissionId','admissionDigest','taskId','turnId','attemptId','acceptedAt','clientInputId','queueSource','sourceKind')
WORK_KEYS=('workId','runId','projectId','teamId','confirmationId','requirementDigest','launchReceiptId','planId','planDigest')

def facts(view,label):
    work=view['work'][label]
    original=work['original']
    attempt=one(row for row in work['attempts'] if row['id']==original['attemptId'])
    assert attempt['taskId']==original['taskId'] and attempt['memberId']==original['memberId']
    return {**{key:original[key] for key in KEYS},**{key:work['work'][key] for key in WORK_KEYS},
        **{key:attempt[key] for key in ('memberRevisionId','requestKey','contractDigest')}}


def read_start(view,label):
    sample=view['work'][label]
    return one(row for row in sample['starts'] if row['turnId']==sample['original']['turnId'])


def queued(view,label):
    x=view['work'][label]['original']
    assert x['turnState']=='accepted' and x['admissionState']=='queued' and x['queueSource']=='actual-accepted'
    assert all(x[field] is None for field in ('startedAt','endedAt','nativeTurnId','nativeRunId','admissionRunId','budgetId'))
    assert read_start(view,label)['originalNativeStarts']==0
    return True


y=facts(pre,'Y');z=facts(pre,'Z')
assert y['memberId']==z['memberId'] and y['memberRevisionId']==z['memberRevisionId']
assert (y['admissionSequence'],z['admissionSequence'])==(14,15) and (y['commonSequence'],z['commonSequence'])==(14,15)
assert all(y[field]!=z[field] for field in ('workId','runId','confirmationId','launchReceiptId','taskId','turnId','attemptId','admissionId','clientInputId','requestKey'))
for label, original in (('Y',y),('Z',z)):
    assert fresh['work'][label]['original']==pre['work'][label]['original']
    assert fresh['work'][label]['nativeStartsBeforeExit']==0
    assert all(facts(obs,label)==original for obs in all_obs)
    assert all(queued(obs,label) for obs in (pre,closed,cold0,cold))
assert all(queued(obs,'Z') for obs in all_obs)
assert pre['work']['Y']['original']['reason']==pre['work']['Z']['original']['reason']=='stable-member-busy-or-unknown'
assert fresh['holder']['status']=='started' and fresh['holder']['native_turn_id'] and fresh['holder']['pid']>1
assert reopening['observed']['coldWindowMs']==2403
assert cold['observedAtUnixMs']-cold0['observedAtUnixMs']==2403
assert cold['work']['Y']['work']['state']==cold['work']['Z']['work']['state']=='awaiting-continue'
waiting_ms={label:pre['observedAtUnixMs']-iso_ms(record['acceptedAt']) for label,record in (('Y',y),('Z',z))}
assert waiting_ms=={'Y':61489,'Z':537}
assert all(obs['work']['X']['original'] is None for obs in all_obs)
assert pre['work']['X']['attempts'][0]['memberId']!=y['memberId']

assert y['turnId']==read_start(claimed,'Y')['turnId']
for obs in [claimed,repeat,drain,final]:
    start=read_start(obs,'Y')
    assert start['originalNativeStarts']==1 and start['nativeTurnId'] and start['runId']
    assert start==read_start(claimed,'Y')
for obs in (drain,final):
    author=obs['work']['Y']['original']
    assert author['admissionState']=='released' and author['reason']=='actual-drain-verified' and author['turnState']=='completed'
    assert author['nativeTurnId']==read_start(obs,'Y')['nativeTurnId'] and author['driverId']=='codex-app-server'
    assert iso_ms(author['startedAt'])<iso_ms(author['endedAt'])<obs['observedAtUnixMs']
assert final['work']['Y']['work']['state']=='delivered' and final['work']['Z']['work']['state']=='awaiting-continue'
assert reopening['observed']['Y']['localUserDecisions']==1 and reopening['observed']['Y']['budgetIssues']==1
assert reopening['observed']['Z']['durableActionChanges']==0
comp=in_archive(q2,'compared')
assert comp['sameAcceptedTurnContinuedOnce']==y['turnId'] and comp['sameQueue']==14 and comp['unchangedAcceptedOther']==z['turnId']
assert comp['unchangedDelivered']==pre['work']['X']['work']['workId']
external_controls=in_archive(q2,'controls-final')
assert external_controls['rejected']==6 and not external_controls['appInput'] and not external_controls['appObserved']
assert [phase['parentReported'] for phase in external_controls['controls']]==[0,7]
assert all(phase['observed']['code']==phase['parentReported'] for phase in external_controls['controls'])
review=in_archive(q2,'a71-origin-y-actual-software-gate-and-delivery')
assert review['review']['verdict']=='PASS' and review['review']['target_version_id']==review['version']['id'] and review['review']['target_digest']==review['version']['digest']
assert review['report']['cases']==[{'id':'AC03','status':'pass','exitCode':0},{'id':'AC04','status':'pass','exitCode':0}]
assert review['review']['attempt_id']==one(a for a in final['work']['Y']['attempts'] if a['node']=='review')['id']

stop256=in_archive(q0,'cleanup');stop266=in_archive(q1,'normal-closed');stop270=in_archive(q2,'cleanup')
assert stop256['sessionLocked'] and not stop256['confirmationClicked'] and not stop256['childProcessExited']
for stop in (stop266,stop270):
    assert stop['exit']['code']==0 and stop['exit']['signal'] is None and stop['nativeQuit']['callCount']==1
    assert stop['nativeQuit']['stableMilliseconds']>=3000 and stop['nativeQuit']['axResult']==0
    assert stop['ownedActiveNative']==0 and set(stop['ports'].values())=={'ECONNREFUSED'}
    assert (stop['device'],stop['inode'])==(stop256['database']['device'],stop256['database']['inode'])
assert stop266['exit']['pid']==stop256['original']['pid']==reopening['previousOwner']
assert stop270['exit']['pid']==reopening['owner']['pid'] and stop266['exit']['pid']!=stop270['exit']['pid']
assert stop266['databaseSha256']!=stop270['databaseSha256']
assert stop266['observerSha']==digest(q1/'system-exit.json')
assert stop270['observerSha256']==digest(q2/'outcome.json')
assert not stop266['originalChildProcessCallback'] and stop270['controllerTimeout'] and not stop270['appSignalSent']

prep=in_archive(i250,'private-proof')
executed={'owner':fresh['prior']['owner-a71-idle.mjs'],'coldOwner':reopening['drivers']['owner-continue.mjs'],
          'repeat':reopening['drivers']['repeat.mjs'],'observer':reopening['drivers']['observe-node.py']}
assert prep['files']['observe-node.py']==executed['observer']==closing['observer']
assert reopening['drivers']['watch-after-repeat.mjs']==digest(q2/'watch-after-repeat.mjs')
sealed=Path('/private/tmp/willyou-a071-f3-start.5ceuwt4k')
reuse={name:{'path':str(sealed/name),'sha256':digest(sealed/name)} for name in ('owner-a71-idle.mjs','queue-a71.mjs','holder-q2.mjs','observe-node.py')}
assert reuse['owner-a71-idle.mjs']['sha256']==executed['owner']
for name in ('queue-a71.mjs','holder-q2.mjs','observe-node.py'):assert reuse[name]['sha256']==prep['files'][name]

summary={'caseGroup':'M17-I301','verifiedArchives':{tag:value[1] for tag,value in bases.items()},'appBasis':{'A71':{'path':str(a71),'manifest':digest(a71),'asar':build71['asarSha256'],'main':build71['mainSha256'],'binary':build71['appExecutableSha256']},
  'A73':{'path':str(a73),'manifest':digest(a73),'asar':build73['asarSha256'],'main':build73['mainSha256'],'binary':build73['appExecutableSha256']},
  'sameNativeIdentityHelper':True,'claimBoundary':'Actual execution remains on A71. Archived A73 package differs. No cross-build queue code equivalence inferred.'},
 'archiveObservations':{'stableMemberSame':True,'futureMemberRevisionChangeRealApp':False,'actualSameRevision':True,'waitBeforeShutdownMs':waiting_ms,
  'sequences':[y['commonSequence'],z['commonSequence']],'Y':y,'Z':z,'XDeliveryUnchanged':True,
  'YNativeClaimCount':1,'YReleased':True,'YDelivered':True,'ZNativeClaimCount':0,'ZAwaitingItsOwnContinue':True,
  'Q2NativeActiveObservation':fresh['holder'],'coldWindowMs':2403,'systemQuitEvidence':'independent macOS original PID exit receipts, original driver callback unavailable',
  'workProjectsObserved':1,'queuedActuallyNeverIssuedThroughCut':['Y','Z'],'noComparativeExecutorSample':True},
 'drivers':{'I250PreparationOwnerDigest':prep['files']['owner-a71.mjs'],'I250QueueDigest':prep['files']['queue-a71.mjs'],
   'I250HolderDigest':prep['files']['holder-q2.mjs'],'executedDriverDigests':executed,'privateSealedEntryFilesWithHashes':reuse,
   'archiveDriverSources':{name:{'path':str(q2/name),'sha256':digest(q2/name)} for name in ('observer.py','watch-after-repeat.mjs','reconnect.mjs','confirm.mjs','release.mjs')}},
 'formalPassesAdded':0}
print(json.dumps(summary,indent=2,ensure_ascii=False))
