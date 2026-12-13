from pathlib import Path
from hashlib import sha256
import json, re

ROOT=Path('/private/tmp/willyou-two-engine-history.l149l72j')
REPO=Path('/Users/hx/hx/hxWork/SmartDD')
STAGE=REPO/'docs/里程碑/M17_多Agent编排'
EVIDENCE=STAGE/'验收/证据'
PARALLEL=EVIDENCE/'并行测试'
HEX=re.compile(r'[0-9a-f]{64}\Z')
UUID=re.compile(r'[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\Z')
touched={}
checks=[]
def safe(path,base):
    assert path.is_absolute() and path.is_relative_to(base) and path.resolve(strict=True)==path and path.is_file(),path
    return path
def read(path,base=EVIDENCE):
    path=safe(path,base)
    value=path.read_bytes()
    touched[str(path.relative_to(REPO))]=sha256(value).hexdigest()
    return value
def load(path):
    return json.loads(read(path))
def batch(prefix):
    matches=sorted(PARALLEL.glob(prefix+'-*'))
    assert len(matches)==1,(prefix,matches)
    return matches[0]
def one(items,key):
    assert len(items)==1,(key,len(items))
    return items[0]
def valid_uuid(s):
    assert UUID.fullmatch(s),s
    return s
def record(name,e):
    checks.append(name)
    return e
def verify_file(path,index=None):
    if index is None:
        index=path.with_name('manifest.json')
    receipt=load(index)
    if isinstance(receipt,dict):
        files=receipt.get('files',receipt)
    else:
        files=receipt
    relative=str(path.relative_to(index.parent))
    expected=files[relative] if isinstance(files,dict) else one([v['sha256'] for v in files if v['path']==relative],relative)
    assert HEX.fullmatch(expected)
    value=read(path)
    assert sha256(value).hexdigest()==expected,relative
    return json.loads(value)

case_ids=['M17-A007','M17-A010','M17-A030']
case_table=STAGE/'验收/测试用例.md'
ledger=STAGE/'验收/执行与缺陷记录.md'
requirements=STAGE/'需求.md'
table=read(case_table,STAGE).decode().splitlines()
book=read(ledger,STAGE).decode().splitlines()
require=read(requirements,STAGE).decode().splitlines()
contract={k:one([l for l in table if l.startswith('| '+k+' ')],k) for k in case_ids}
status={k:one([l for l in book if l.startswith('| '+k+' ')],k).split('|')[3].strip() for k in case_ids}
r7=one([l for l in require if l.startswith('| R07 |')],'R07')
f1=one([l for l in table if l.startswith('| F1 |')],'F1')
assert '含 Codex 与已证适用的另一执行器' in f1
assert '不要求模型不同' in r7
assert set(status.values())=={'部分'}
record('original A2.0 F1, R07 and unchanged unique formal ledger',None)

# I258 deliberately enumerates exactly the relevant immutable candidate sources.
p258=batch('M17-I258')/'F1-INSTANCE-SELECTION/attempt-001'
a258=verify_file(p258/'result.json')
archive=verify_file(p258/'offline-result.json')
assert a258['formalComplete'] is False and archive['currentDualVerified'] is False and archive['actualAppStarted'] is False
allowed={
 'dev101':EVIDENCE/'M17-M18_DEV101_20261209/A007-actual-E/independent/independent-postclose.json',
 'b011':batch('M18-EIS133')/'B011/attempt-006/official-independent-member-operations.json',
 'ui147':batch('M17-UI147')/'DEFAULT/attempt-004/result.json',
 'e148negative':batch('M17-E148')/'ROLES/attempt-001/result.json',
 'e148positive':batch('M17-E148')/'ROLES/attempt-002/result.json',
 'e55':batch('M17-E55')/'实际模型连接.json',
 'ies15':batch('M17-IES15')/'A005/修复后/closed-work-audit.json',
 'a010':batch('M17-IE138')/'WORK-OVERLAP/attempt-001/old-closed-observer-check.json',
}
assert set(archive['archived'])==set(allowed)
values={}
for tag,p in allowed.items():
    original=archive['archived'][tag]
    assert p==Path(original['path'])
    sample=read(p)
    assert sha256(sample).hexdigest()==original['sha256']
    values[tag]=json.loads(sample)
record('eight exact source receipts cross-bound by I258',None)

# The two old independent native source qualifications retain the provider evidence
# boundaries. They cannot attest a different role, current host or original cohort.
dev41=EVIDENCE/'M17-M18_DEV41_20261208'
p=dev41/'independent-A/actual-review.json'
d41verify=dev41/'manifest.json'
dev=verify_file(p,d41verify)
post=verify_file(dev41/'independent-A/postclose-contract-review.json',d41verify)
raw=verify_file(dev41/'independent-A/actual/result.json',d41verify)
manifest=load(d41verify)
assert dev['actualResultSHA256']==sha256(read(dev41/'independent-A/actual/result.json')).hexdigest()
assert manifest['reusedSourceManifestSha256']==dev['sourceManifestSHA256']
assert manifest['reusedAsarSha256']==dev['asarSHA256']==raw['asarSHA256']
q41=one(dev['qualification'],'DEV41 real Opus qualification')
assert q41['state']=='verified' and q41['invalidated_at'] is None and q41['digestMatches']
assert [q41['model'],q41['effort'],q41['actualEvidence']['driverId']]==['claude-opus-5-5','high','claude-sdk']
assert any(x['stage']=='work-execution' and x['status']==200 and x['actualHTTP']>0 for x in dev['traffic']['counts'])
assert dev['traffic']['completeSSE200']>0 and dev['traffic']['scopeClosed'] is False
assert post['totalIndependentPass']==37 and post['totalIndependentFail']==0 and dev['driverExit']==1
assert post['literalDriverRedReproduced']['stillRed'] and post['missingPredicates']
assert one(dev['runs'],'DEV41 exact work run')['state']=='delivered'
assert dev['noRawProjectOrMethodReceipts'] is True
facts=[]
for ordinal in [1,2]:
    pair=[]
    for node,member_field in [('shelf-card','writerId'),('shelf-review','reviewerId')]:
        att=one([x for x in dev['attempts'] if x['node_key']==node and x['ordinal']==ordinal],node)
        assert att['member_id']==dev['fixtureIdentity'][member_field]
        turn=one([x for x in dev['turns'] if x['turn_id']==att['agent_turn_id']],node)
        binding=one([x for x in dev['nativeBindings'] if x['task_id']==att['agent_task_id']],node)
        assert turn['task_id']==att['agent_task_id'] and turn['run_id']==att['agent_run_id']
        assert att['state']==turn['status']=='completed' and turn['native_turn_id']
        assert binding['native_id'] and binding['native_confirmed_at'] and binding['profile_id']==q41['profile_id'] and binding['driver_id']=='claude-sdk'
        pair.append((att,binding,turn))
    writer,reviewer=pair
    assert all(writer[1][k]!=reviewer[1][k] for k in ['task_id','binding_id','native_id'])
    result=one([i for i in dev['reviews'] if i['attempt_id']==reviewer[0]['id']],'DEV41 exact review')
    version=one([i for i in dev['artifactVersions'] if i['node_key']=='shelf-card' and i['ordinal']==ordinal],'DEV41 exact current work version')
    assert result['target_version_id']==version['id'] and result['target_artifact_id']==version['artifact_id']
    evidence=[item for dimension in result['dimensions'] for item in dimension['evidenceIds']]
    witness=one([row for row in dev['proofs'] if row['id'] in evidence],'DEV41 exact authored review evidence')
    assert witness['attempt_id']==reviewer[0]['id'] and witness['digestMatches']
    observation=one(witness['observations'],'DEV41 exact evidence target')
    assert observation['target']=={'artifactId':version['artifact_id'],'versionId':version['id'],'ordinal':ordinal,'digest':version['digest']}
    assert result['verdict']==('FAIL' if ordinal==1 else 'PASS')
    facts.append({'ordinal':ordinal,'verdict':result['verdict'],'sameVersionProven':True,'engineBindings':['claude-sdk','claude-sdk']})
assert all(x['sameTask'] and x['sameDelegation'] and x['newTurn'] for x in dev['actualReworkPairs'])
old_claude=record('DEV41 old actual Opus role qualification, two independent bound Claude sessions and exact V1/V2 review', {
 'profileModel':q41['model'],'effort':q41['effort'],'hostContract':q41['host_contract'],'originalPackageAsar':dev['asarSHA256'],
 'driverExit':dev['driverExit'],'oldIndependentVerified':post['totalIndependentPass'],'sameVersionFacts':facts,
 'uses':['capability and eligibility of a distinct historically approved driver','actual separated old Claude review and negative-to-positive version facts'],
 'missingForCurrent':['current exact host qualification','target actual case role/attempt/scoped relation','mixed original case cohort'],
})
e55=values['e55']
assert e55['model']=='claude-opus-5-5'
assert e55['status']['state']=='unverified'
assert e55['connectivity']['status']=='available'
eg=one(e55['forwarded'],'E55 controlled real HTTP ping')
assert eg['status']==200 and eg['classification']=='ping' and eg['disposition']=='terminal-sse'
assert all(e55['closedCounts'][n]==0 for n in ['bot_native_profile_probes','bot_work_runs','bot_execution_attempts','agent_turns'])
a005=values['ies15']; q15=one(a005['observed']['qualification'],'IES15 actual A005 Opus qualification')
assert a005['qualified'] and a005['actualDelivered'] and a005['quickCheck']=='ok' and q15['state']=='verified'
assert q15['model']==e55['model'] and q15['host_contract']!=q41['host_contract']
history=record('old E55 is connection-only and A005 is a different verified case',{'E55':{'httpStatus':200,'phase':e55['phase'],'nativeQualification':'unverified','formalAttempts':0},
 'IES15_A005':{'verified':True,'delivered':True,'model':q15['model'],'hostContract':q15['host_contract']}})

# IES286 is the boundary precedent for a single same-model case. The old companion
# is a separate verified capability witness and never a mixed-case execution.
i286=batch('M17-IES286')/'HOST-REVIEW-DOCUMENT/attempt-001'
d286=verify_file(i286/'result.json')
assert d286['priorCompanion']=='DEV41' and d286['currentCompanion'] is False and d286['formalComplete'] is False
proof286=verify_file(i286/'actual-proof-before-close.json')
assert proof286['companionVerified'] is False
record('same-model A029 companion precedent remains separate',None)

# A007 actual original default, revoked exact attempted launch, and reselected native case.
positive=verify_file(allowed['e148positive']);negative=verify_file(allowed['e148negative'])
first_default=verify_file(allowed['ui147'])
mixed=values['b011']
assert mixed['sameTemplateAndSourceRevisionVerified'] and mixed['sameDisplayNameAndConfigurationVerified']
assert len(mixed['settled'])==2
for field in ['attempt_id','member_id','member_revision_id','task_id','run_id','turn_id','native_id','native_turn_id']:
    assert len(set(valid_uuid(r[field]) for r in mixed['settled']))==2
assert mixed['roleRuntimeChoice'].startswith('GPT')
assert mixed['workState']=='delivered'
assert first_default['workStatus']=='delivered' and first_default['olderAttemptsSha256Before']==first_default['olderAttemptsSha256After']
reselect=negative['explicitRuleReselection']
assert reselect['priorHistory']==reselect['afterReselection']
r0=negative['originalRejection'];r1=positive['originalRejection']
assert [r0['workId'],r0['originalRequestId'],r0['rejectedReceiptId']]==[r1['workId'],r1['requestId'],r1['receiptId']]
assert r0['reason']=='configuration-drift' and all(n==0 for n in r0['counts'].values())
assert r1['negativeWorkRunsAfterNewDelivery']==r1['negativeExecutionAttemptsAfterNewDelivery']==0
act=positive['actualNativeAttempt']
assert positive['qualification']['state']=='verified' and positive['newWorkStatus']=='delivered'
assert reselect['newDefault']==act['memberId']==negative['revocation']['activeAlternateId']
assert reselect['priorDefault']==negative['revocation']['disabledMemberId']!=act['memberId']
assert [act['driver'],act['resource'],act['state']]==['codex-app-server','private-documents','completed']
assert positive['verifiedDeliveryCount']==positive['artifactCount']==1 and positive['olderWorkHistoryAfterDeliveryEqual']
assert act['modelQualification']['model']=='gpt-6.2-sol'
assert positive['newFormalPasses']==0
record('A007 exact old same-name and default positive/negative, original history, actual reselected Codex',None)

# A010 open/close snapshots are read from sanitized historical reports only.
p120=batch('M17-IE120')/'WORK-OVERLAP/attempt-003'
ie120=verify_file(p120/'result.json')
cleanup=verify_file(p120/'cleanup.json')
assert ie120['localThreeActorOverlapAndControls'] is True and ie120['outcome'].startswith('incomplete:')
obs={x['name']:x['data'] for x in ie120['observations']}
live=obs['observed-three-actually-live-native-roles']['before']
assert live['allThreeLive'] and live['independentOwners'] and live['dualActualDrivers'] is False
assert len(live['roster'])==3
assert len({(x['pid'],x['process_started_at']) for x in live['roster']})==3
assert obs['exact-original-W1-source-history-visible']['readOnly'] is True
assert obs['scope-locked-W3-confirmation']['accepted']
old_overlap=values['a010']['observed']
assert set(old_overlap['drivers'].values())=={'claude-sdk'}
interval=old_overlap['closedIntervalIntersection']
assert interval['end']-interval['start']==interval['durationMs']==38967
assert interval['start']<old_overlap['w1PauseEvent']['persisted_at']<old_overlap['w3CancellationEvent']['persisted_at']<interval['end']
assert old_overlap['databaseChecks']['w2_original_turn_published_after_both_controls']
assert old_overlap['databaseChecks']['required_w1_w2_f1_driver_pair'] is False
assert old_overlap['databaseChecks']['three_exact_original_work_runs']
p259=batch('M17-I259')/'F1-ORIGINAL-FOCUS/attempt-001'
d259=verify_file(p259/'result.json'); pre259=verify_file(p259/'preflight.final.json')
assert d259['formalComplete'] is False and pre259['newAppStarted'] is False and pre259['modelRequested'] is False
assert pre259['status']=='blocked-current-isolated-opus-provider-enrollment-and-proof'
record('A010 original single Claude cohort, 38.967 s, original UI scope and W2 continuation; earlier cleanup defect retained',None)

# A030 true physical E/S in old local native route and exact same original B.
p119=batch('M17-UIES119')/'ORIGINAL-REVIEW-PERMISSION/attempt-001'
real=verify_file(p119/'result.json')
verify_file(p119/'cleanup.json')
assert real['qualification']['state']=='verified'
assert 'actual native CLI' in real['environment']['interaction']
assert 'private deterministic loopback' in real['environment']['interaction']
unavailable,restored=real['revoked'],real['restored']
for k in ['device','inode','fixtureDigest']:
    assert unavailable[k]==restored[k]
assert [unavailable['mode'],unavailable['kernelCode'],restored['mode']]==['0000','EACCES','0700']
names=['current-b-rejected-stale-v1','current-b-rejected-wrong-digest','current-b-rejected-missing-evidence','revoked-b-rejected-read-current','revoked-b-rejected-submit-review']
assert [x['scenario'] for x in real['rejections']]==names
for attempt in real['rejections']:
    assert attempt['error']['effectState']=='not-started' and len(attempt['unchanged']['reviews'])==1
b=real['reviewer']
terminal=one([x for x in real['terminal']['attempts'] if x['attemptId']==b['attemptId']],'old original reviewer')
for k in ['taskId','runId','turnId','memberId','memberRevisionId','delegationId']:
    assert b[k]==terminal[k]
assert terminal['state']=='completed'
before,after=real['terminal']['reviews']
assert before['verdict']=='FAIL' and before['targetVersionId']!=real['currentV2']['versionId']
assert after['verdict']=='PASS' and after['reviewerId']==b['memberId'] and after['attemptId']==b['attemptId']
assert [after['targetVersionId'],after['targetDigest']]==[real['currentV2']['versionId'],real['currentV2']['digest']]
assert real['delivery']['artifactRef']==real['currentV2']
p225=batch('M17-I225')/'F1-REVIEW/attempt-001'
review_plan=verify_file(p225/'result.json')
assert review_plan['frozenPlanOnly'] and review_plan['actualRolesPending'] and review_plan['formalComplete'] is False
u104=batch('M17-M18-UIES104')/'原角色权限与复核.json'
physical_and_review=load(u104)
integration=physical_and_review['A030/final.vitest.json']
names_checked=integration['tests']
assert integration['passed']==7 and len(names_checked)==7
assert HEX.fullmatch(integration['sha256'])
assert any('wrong frozen identities, cross-Work B' in x for x in names_checked)
assert any('wrong source, digest, missing evidence, withdrawn action and stale V1' in x for x in names_checked)
historic=physical_and_review['A030/historic-pass-no-carry-over.json']['summary']
assert historic['originalVerdict']=='PASS' and historic['oldTarget']['ordinal']==1 and historic['currentTarget']['ordinal']==2
assert historic['oldTarget']['artifactId']==historic['currentTarget']['artifactId']
assert historic['oldTarget']['digest']!=historic['currentTarget']['digest']
assert historic['bothOldTargetAndOldEvidenceRejected'] and historic['priorHistoryReadable'] and historic['downstreamOnlyCurrent']
assert historic['originalActualHostReceipt']!=historic['currentReceipt']
persisted=physical_and_review['A030/persisted-host-actor-revocation.json']['summary']
assert persisted['reviewRows']==0 and persisted['downstreamBlocked'] and persisted['formerBindingCannotBeRestored']
record('A030 wrong actor/cross-Work and actual old PASS in controlled frozen U/I; true physical E/S and mixed I225 plan boundary',None)

report={
 'scope':'I300 read-only archived facts and role/status matching; no business rerun',
 'originalContracts':contract,
 'currentBookStatus':status,
 'formalPassesAdded':0,
 'assertionGroups':checks,
 'oldAlternateEngine':{'DEV41':old_claude,'otherChecks':history,'IES286':{'newMixedRun':False,'historicalCompanionCapabilityOnly':True}},
 'caseFindings':{
    'M17-A007':{'priority':1,'acceptedOldEvidence':['DEV101 label and default configuration','B011 exact same-name Codex operation','UI147 exact default','E148 original rejection with zero effect, explicit reselect and actual Codex delivery'],
                'remaining':'verified second engine must actually execute/deliver a relevant explicit/default candidate under the frozen same-team selection contract; the two original Work selections can run sequentially',
                'resumeBasis':'I258 paired role qualification and selection adapter'},
    'M17-A010':{'priority':3,'oldOverlapMilliseconds':interval['durationMs'],'archivedDrivers':old_overlap['drivers'],'wholeScope':'exact same active overlap of W1, W2 and another project while actual focal actions occur',
                'remaining':'real eligible mixed cohort during those actions, including Codex and the other driver in the W1/W2 active window; reuse original CDP sequence, not old unrelated windows',
                'resumeBasis':'IE120 exact original UI sequence and I224/I259 mixed focus staged driver'},
    'M17-A030':{'priority':2,'archivedSameBPermissionRoundTrip':True,'permissionFailure':'same inode EACCES, then restore same B/Task/Run/Turn/Attempt with exact current V2 PASS',
                'remaining':'actual qualified mixed role author/reviewer under one original Work and exact V2 role gate; reapply or substantiate the escrowed OS and wrong-identity proof only within unchanged compatible scope',
                'resumeBasis':'UIES119 actual physical and native proof, I225 pinned mixed role plan and observation adapter'},
 },
 'archivesHashed':touched,
}
print(json.dumps(report,indent=2,ensure_ascii=False))
