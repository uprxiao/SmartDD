from hashlib import sha256
import json
from pathlib import Path

out=Path(__file__).parent
repo=Path('/Users/hx/hx/hxWork/SmartDD')
evidence=repo/'docs/里程碑/M17_多Agent编排/验收/证据'
parallel=evidence/'并行测试'
archive=parallel/'M17-UIE26-20261209T192045Z-method-binding'
a073=archive/'A073/真实会话'
current=Path('/private/tmp/M17-A027-author-scope.1p9MAU1a')
historical=Path('/private/tmp/willyou-a027-git-source.7wgseCP4')

def load(p):
    return json.loads(p.read_text())

def sha(p):
    return sha256(p.read_bytes()).hexdigest()

manifest=load(archive/'阶段证据校验.json')
archived={}
for name in ('independent-live-methods.json','closed-work-audit.json','actual-method-observation.json','result.json'):
    p=a073/name
    ref=str(p.relative_to(archive))
    archived[ref]=sha(p)
    assert archived[ref]==manifest[ref]

old=load(a073/'independent-live-methods.json')
closed=load(a073/'closed-work-audit.json')
run=load(a073/'result.json')
assert run['asarSha256']==load(historical/'package-verification.json')['asarSha256']
assert load(current/'package-verification.json')['asarSha256'].startswith('b4c4922')
assert run['work']['genuineHostBridge'] and run['work']['noExtraReview'] and run['work']['independentNoDelegations']
assert old['genuineDelivery']=='delivered' and old['fixtureExit']==0
assert closed['hostAbsent'] and closed['originalHolderAbsent'] and closed['actualDelivered']
assert closed['witnessEntries']==189 and closed['foreignKeyViolations']==0
assert old['original']['generation']==1 and old['observedCurrent']['generation']==2
assert old['original']['sessionId']==old['restored']['sessionId']
assert old['original']['projection']['binding_id']==old['restored']['projection']['binding_id']
assert old['original']['afterClose']['state']=='stopped'
assert old['restored']['projection']['capability_session_id']!=old['original']['projection']['capability_session_id']
assert old['observedCurrent']['oldReceiptRejected'] and old['observedCurrent']['visibleWithoutReadDenied']
assert {k:len(v) for k,v in old['receipts'].items()}=={'preparation':4,'work-execution':4}

method_root=Path('resources/bot-methods')
methods={}
method_paths=[]
for slug in ('code-review','principle-prove-it-works'):
    method_paths.extend(method_root/slug/name for name in ('CHECKS.md','SKILL.md','NOTICE.json','LICENSE'))
method_paths.append(method_root/'manifest.json')
for file in method_paths:
    a=sha(historical/'source'/file)
    b=sha(current/'source'/file)
    assert a==b
    methods[str(file)]=b
retained_four=set(old['sameExactFourFiles'].values())
assert len(retained_four)==4
assert retained_four=={value for file,value in methods.items() if file.endswith(('/CHECKS.md','/SKILL.md'))}

paths='''
src/main/core/bots/official-methods.ts
src/main/core/bots/context-runtime.ts
src/main/core/bots/native-document-work.ts
src/main/core/bots/native-profile-qualification.ts
src/main/core/bots/native-qualification.ts
src/main/core/bots/launch-service.ts
src/main/core/bots/host-tools.ts
src/main/core/agent/managed-context.ts
src/main/core/agent/managed-launch.ts
src/main/core/agent/agent-run-service.ts
src/main/core/agent/agent-task-service.ts
src/main/core/agent/drivers/claude-sdk.ts
src/main/core/applications/task-capability-launcher.ts
src/main/index.ts
'''.split()
source={}
for rel in paths:
    a=sha(historical/'source'/rel)
    b=sha(current/'source'/rel)
    source[rel]={'old':a,'current':b,'identical':a==b}
assert source['src/main/core/agent/managed-context.ts']['identical']
assert source['src/main/core/bots/official-methods.ts']['identical']
assert not source['src/main/core/bots/host-tools.ts']['identical']
assert not source['src/main/core/agent/agent-run-service.ts']['identical']

older=evidence/'M17-M18_DEV41_20261208/README.md'
older_body=older.read_text()
assert '空 Skill/无方法' in older_body and 'business-rework' in older_body and '同 native session' in older_body
latest=parallel/'M17-UIES27-20261209T194516Z-method-projection/README.md'
latest_body=latest.read_text()
assert 'HTTP 400' in latest_body and '正式 Work、任务、委派及项目均为零' in latest_body
controlled=load(parallel/'M17-UIES27-20261209T194516Z-method-projection/A073/投影/summary.json')
assert controlled['businessCountsUnchanged'] and controlled['sameTask']

stage=parallel/'M17-UIES46-20261210T002052Z-native-git-issue/回归/regression.json'
regression=load(stage)
assert regression['numPassedTests']==486 and regression['numFailedTests']==0
entries=[a['title'] for t in regression['testResults'] for a in t['assertionResults']
         if 'same launch selection' in a['title']]
assert len(entries)==1

result={
 'scope':'A073 archival identity and source applicability only',
 'currentAsar':load(current/'package-verification.json')['asarSha256'],
 'oldAsar':run['asarSha256'],
 'archivedFiles':archived,
 'identicalMethodFiles':methods,
 'methodReadProof':{'originalGeneration':1,'restoredGeneration':2,'newProductionProjection':True,
    'sameTaskBindingAndNativeSession':True,'fourExactFilesEachGeneration':True,
    'oldSameVersionReceiptsRejected':True,'visibleWithoutReadEffectRejected':True,
    'closedWitnessEntries':closed['witnessEntries'],'actualDelivery':True,'sameProfessionalBusinessRework':False},
 'sourceMatrix':source,
 'newPackageExistingRegression':{'totalPassed':486,'focusedTest':entries[0],'sha256':sha(stage)},
 'nonSubstitutablePriorEvidence':{'DEV41':{'reason':'actual same-session rework used no Skill/method','sha256':sha(older)},
    'UIES27':{'reason':'provider qualifier returned HTTP400 before creating Work or Task','sha256':sha(latest)},
    'controlledProjection':{'sameTask':controlled['sameTask'],'businessCountsUnchanged':controlled['businessCountsUnchanged']}},
 'stillRequired':['Same production professional task rework after actual business failure with exact approved method bytes',
                  'Missing new projection through the same actual provider lifecycle',
                  'Actual changed binding or approved bundle version with original and new method receipts'],
 'formalNewPass':0,'noNativeOrGuiStarted':True}
(out/'actual.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print('verified archive files',len(archived),'equal method assets',len(methods),'source modules',len(source),
      'same',sum(x['identical'] for x in source.values()),'changed',sum(not x['identical'] for x in source.values()))
