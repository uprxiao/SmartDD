#!/usr/bin/env python3
"""DEV33 independent static/source and already-completed evidence review.
No App, DB read, active resume2 access, provider or production/shared writes.
"""
import pathlib,hashlib,json,datetime,collections,re
R=pathlib.Path('/private/tmp/willyou-bot-development.g3HVpS')
B=pathlib.Path('/private/tmp/willyou-dev33-b-FH1wPx/evidence')
D=pathlib.Path(__file__).resolve().parent
A=pathlib.Path('/private/tmp/willyou-dev32a-review-DlCKXZ/audit.json')
def sha(p):
 h=hashlib.sha256()
 with p.open('rb') as f:
  for b in iter(lambda:f.read(1024*1024),b''):h.update(b)
 return h.hexdigest()
def obj(p):return json.loads(p.read_text())
def meta(p):return {'path':str(p),'bytes':p.stat().st_size,'sha256':sha(p)}
def output(p,j):p.write_text(json.dumps(j,ensure_ascii=False,indent=2)+'\n')
def test_report(jp,exitp):
 x=obj(jp)
 a=[{'name':a['fullName'],'state':a['status']} for t in x['testResults'] for a in t['assertionResults'] if a['status'] not in ('pending','skipped','todo')]
 return {'evidence':meta(jp),'exit':int(exitp.read_text().strip()),'totalDiscovered':x['numTotalTests'],'passed':x['numPassedTests'],'failed':x['numFailedTests'],'skipped':x['numPendingTests'],'executed':a}
m=obj(R/'DEV33-source-manifest.json');old=obj(R/'DEV32a-source-manifest.json')
p={v['path']:v['sha256'] for v in m['overlay']+m['approvedAssets']}; prev={v['path']:v['sha256'] for v in old['overlay']+old['approvedAssets']}
assert sha(R/'DEV33-source-manifest.json')=='b0cad41422fed91cc4c814f40a5d38b51964fc9c71b2631f3ba13c277c9a960f'
assert len(p)==337 and len(m['overlay'])==318 and len(m['approvedAssets'])==19
assert m['previousManifestSha256']==sha(R/'DEV32a-source-manifest.json')
assert all(sha(R/'DEV33-source'/name)==digest for name,digest in p.items())
delta=sorted(n for n in p.keys()|prev.keys() if p.get(n)!=prev.get(n));assert len(delta)==22
pack=obj(R/'DEV33-package-overlay.json');stage=obj(R/'DEV33-source-staging.json')
assert pack['sourceManifestSha256']==sha(R/'DEV33-source-manifest.json')
assert pack['count']==337 and p=={v['path']:v['sha256'] for v in pack['checkedSourcePaths']}
assert sorted(pack['changed'])==sorted(stage['paths'])==delta and stage['verifiedIndexInputs']==337 and stage['unrelatedChanges']==0
app=R/'DEV33-release/mac-arm64/WillYou.app/Contents'
asar=app/'Resources/app.asar';exe=app/'MacOS/WillYou'
assert (R/'DEV33-build/exit').read_text().strip()=='0'
report_a=R/'DEV33-real-document-work/result.json';report_b=R/'DEV33-real-document-work-resume/result.json'
a=obj(report_a);b=obj(report_b)
runs=[]
for i,(r,rp,wrapped) in enumerate(((a,report_a,'DEV33-real-app-run'),(b,report_b,'DEV33-real-app-resume-run'))):
 assert pathlib.Path(r['executable'])==exe and r['asarSHA256']==sha(asar)==(R/wrapped/'asar.sha256').read_text().strip()
 assert len(r['launches'])==len(r['exits'])==1
 l=r['launches'][0];e=r['exits'][0]
 assert l['info']['packaged'] is True and pathlib.Path(l['info']['exec'])==exe
 assert l['info']['data']=='/private/tmp/willyou-bot-development.g3HVpS/DEV32-real-group-bridge/isolated-app-data'
 assert e['exit']['pid']==l['info']['pid'] and e['exit']['code']==0 and e['exit']['signal'] is None and e['rendererErrors']==[] and e['requestError'] is None
 q=r['externalSyntheticBridge']
 assert q['traffic']==[] and q['fixture']['stage']=='precondition' and q['fixture']['proxyClosed'] is True and q['fixture']['cipherRestored']==1
 assert r['steps'][0]['state']=='observed-pass' and r['steps'][-1]['state']=='observed-fail'
 assert (R/wrapped/'exit').read_text().strip()=='1'
 runs.append({'evidence':meta(rp),'launch':l,'appExit':e,'runnerExit':1,'steps':[{'id':s['id'],'state':s['state'],'label':s['label'],**({'error':s['message']} if 'message' in s else {})} for s in r['steps']],'traffic':0,'fixture':q['fixture'],'noNativeQualificationAttemptReached':True})
# Compare old independent audited DEV32a identities/bytes; no original DB access while resume2 runs.
hist=a['steps'][1];assert hist['state']=='observed-pass'
previous=obj(A)['database']
expected=[{'text':previous['blocked']['body'],'state':'blocked','requestId':previous['blocked']['client_request_id'],'reply':None},
          {'text':previous['oldFailedBeforeIssue']['message']['body'],'state':'failed','requestId':previous['oldFailedBeforeIssue']['message']['client_request_id'],'reply':None}]
expected += [{'text':z['message']['body'],'state':'completed','requestId':z['message']['client_request_id'],'reply':z['reply']['text']} for z in previous['successfulQuestions']]
actual=hist['details'];assert actual['expected']==expected
labels={'blocked':'受阻','failed':'失败','completed':'原执行完成'}
assert actual['shown']==[{'text':c['text'],'state':c['state'],'label':labels[c['state']]} for c in expected]
images=[R/'DEV33-real-document-work/history-failed-status.png',R/'DEV33-real-document-work/history-last-completed-status.png']
assert [sha(s) for s in images]==actual['separateVisualHashes'] and sha(images[0])!=sha(images[1])
# Read completed B results directly, count unique executed names; no reruns.
bcover=obj(B/'coverage-dev33-b.json')
assert sha(B/'source-manifest.json')==sha(R/'DEV33-source-manifest.json')
assert obj(B/'source-verified.json')['manifestSha256']==sha(R/'DEV33-source-manifest.json')
assert sha(B/'final-fixture.test.ts')==bcover['fixtureSha256']
names=['initial-one','initial-full','fixture-retest','supplement','supplement-timeout-diagnosis']
bresults=[test_report(B/(n+'.json'),B/(n+'.exit')) for n in names]
history=collections.defaultdict(list)
for n,x in zip(names,bresults):
 for v in x['executed']:history[v['name']].append({'run':n,'state':v['state']})
assert len(history)==22 and all(any(a['state']=='passed' for a in x) for x in history.values())
assert sum(x['passed'] for x in bresults)==23 and sum(x['failed'] for x in bresults)==14
assert (bcover['distinctFinalPassed'],bcover['distinctFinalFailed'],bcover['officialWholeCasesNewlyPassed'])==(22,0,0)
clean=obj(B/'cleanup.json');assert clean['remainingFixtureDirectories']==[] and clean['finalSourceVerified']==337 and clean['finalSourceMismatch']==[]
# Root controlled tests retain the original red, not combined with independent B executions.
tresults=[]
for n in ('DEV33-targeted','DEV33-targeted-electron','DEV33-targeted-electron-retest','DEV33-frozen-regression'):
 x=test_report(R/n/'vitest.json',R/n/'exit')
 # Include only DEV33 relevant and failed names, not every old unrelated result.
 x['executed']=[y for y in x['executed'] if y['state']=='failed' or 'DEV33 deterministic document Work facts' in y['name']]
 x['run']=n;tresults.append(x)
assert [x['passed'] for x in tresults]==[0,4,6,147] and [x['failed'] for x in tresults]==[3,2,0,1]
risks=[
 {'id':'DEV33-A-01','classification':'confirmed static contract mismatch, not fresh test red','scope':'bounded safe reattempt for private-document accepted coordinator',
  'source':['native-document-work.ts:288–296','host-tools.ts:143–145','context-runtime.ts:187–190','attempt-service.ts:331–354'],
  'fact':'prepare-reattempt operation exposed and safeTransientRetry descriptor provided, while accepted lead allowlist omits prepare-reattempt; legitimate existing safety service unreachable through this qualified authority.',
  'recommendation':'Add only the already explicitly bounded/original lead host action and retain existing original lifecycle, same input, one retry, quality and before-effect checks; exact positive plus negative role/unknown/budget/permission/no extra issuance tests. Parent reports successor fix started; this frozen version unchanged.'},
 {'id':'DEV33-A-02','classification':'source wiring verified; previous suspected mismatch withdrawn; actual final native projection gap',
  'scope':'business write vs native read-only private document author',
  'source':['native-document-work.ts:80–85,222–255,279–285','src/main/index.ts:342','agent-task-service.ts:863','host-tools.ts:188–194','native-profile-qualification.ts:161–176'],
  'fact':'M14 business delegation may be write for own document while main managedBoundary.readOnlyTask identifies validated private Task and actual run.open uses OR to enforce native readOnly. Qualified transport also has no raw native tools/skills/project apps.',
  'recommendation':'Retain distinction and check actual final native write-intent author options/catalog/host submit-artifact on selected qualified profile; never broaden raw ACL or label private cwd as OS sandbox. B has default write business task and separately read-intent document tests; projection stub remains.'},
 {'id':'DEV33-A-03','classification':'unexecuted bounded budget edge; possible conservative false block',
  'scope':'one actual already-admitted leader turn with a direct logical task and exact maxManagedTurns',
  'source':['native-document-work.ts:108–114,265–275','attempt-service.ts:371–377','budget-service.ts:73–101','M17 R05/R31'],
  'fact':'Current dispatchContract rechecks remaining turn budget even when direct logical attempt uses same admitted native turn and mayIssueNative=false. This can stop a direct logical action at exact cap; unclear whether intended to count new logical dispatch as new turn. Current budget accounting counts actual issued/reserved turns.',
  'recommendation':'Add exact controlled boundary with current admitted turn at cap and no new physical issue; retain explicit separate new child denied at same cap, original issued operation/settlement unchanged. Do not relax actual new issuance or money limits.'},
 {'id':'DEV33-A-04','classification':'document verifier intentionally limited, unevaluated agreement with formal semantics',
  'scope':'literal contract versus user-confirmed actual quality/acceptance',
  'source':['bot-plan.ts:43–46,65','plan-validation.ts:145–156','native-document-work.ts:86–98','document-evidence-authority.ts:23–36,46–75','work-group.tsx:261–265'],
  'fact':'Current host seals exact section and check; structure verifies AC IDs, valid output/section and independent dimension, but never infers semantic equivalence of a free-text confirmed criterion and plan documentCheck literal. contains checks only lexical presence; not software/QA or general fact truth.',
  'recommendation':'Only count user-explicit exact-text synthetic criteria. Review exact confirmed criteria, literal, match and plan as separate facts (UI shows current literal/expected/IDs); if criterion requires semantic, independent fact source or actual software proof, leave blocked/not proven. Root controlled independent reviewer test passes, distinct native/actual project ACL remains missing.'},
 {'id':'DEV33-A-05','classification':'specific scope limitation, not requested raw capability expansion',
  'scope':'authorized professional direct collaboration and dynamic plan members',
  'source':['native-document-work.ts:207–219,288–307','attempt-service.ts:230–237','M17-A026','M18-B026/B037/B079'],
  'fact':'Private-doc scope currently restricts dispatch/apply/prepare to accepted leader; child role can submit artifact/evidence/review/propose-memory, not direct new native delegation. Revised plan members must belong to exact accepted grant selection. One leader/child software test is not all direct collaboration or dynamic reassignment.',
  'recommendation':'Record original upstream/downstream versioned handoff and independent review separately; do not claim authorized direct cross-member E unless actual contract/adapter evidence exists. Preserve fixed granted member scope.'}
]
report={'scope':'DEV33 static read-only and completed evidence post-hoc review; no App/provider/DB/active resume2 touch; no shared code/index/ledger writes.', 'checkedAtUtc':datetime.datetime.now(datetime.timezone.utc).isoformat(),
 'source':{'manifest':meta(R/'DEV33-source-manifest.json'),'currentPathsRehashed':337,'mismatches':[],'delta':delta,'packageOverlay':meta(R/'DEV33-package-overlay.json'),'recordedStaging':meta(R/'DEV33-source-staging.json'),'asar':meta(asar),'exe':meta(exe),'buildExit':0},
 'ui':{'priorIndependentAudit':meta(A),'completedRuns':runs,'originalMessages':expected,'shownLabels':actual['shown'],'screenshots':[meta(p) for p in images],
 'visualInspection':'First top picture shows blocked, red failure and first completed; second distinct scrolled picture shows 6−4 answer and 8+1 original completed; actual lower last answer itself partially below viewport. Exact read-only original replies and all five DOM statuses already in result. Original message state remains acceptance receipt, separate turnState drives badge; no new provider requests. Setup failure 1 selector value empty; setup failure 2 trusted IPC preparation followed by UI timeout; not successful custom team UI creation.'},
 'independentB':{'coverage':meta(B/'coverage-dev33-b.json'),'sourceProof':meta(B/'source-verified.json'),'exactFixture':meta(B/'final-fixture.test.ts'),'distinctPassed':22,'distinctFailed':0,'executions':37,'passedExecutions':23,'failedExecutions':14,'runs':bresults,'cleanup':meta(B/'cleanup.json'),'boundaries':bcover['boundaries']},
 'rootPriorTargetedAndFrozen':tresults,'rootFailureClassification':[
 'DEV33-targeted: three native SQLite ABI 146 vs Node127 precondition failures, retained.',
 'DEV33-targeted-electron: 2 documentValidation fixture ReferenceErrors, retained; targeted electron recheck 6/6 selected.',
 'DEV33-frozen-regression: 147/148 (six files), B027 synthetic RPC fixture omits required task.validation; new PlanningView reads it, production plan schema requires validation min1. Root reports successor fix; original exact red and uncaught console error preserved, actual App document path not adjudicated by fixture.'],
 'findings':risks,'formalWholeCasePassAdded':0,
 'cleanupBoundary':'Own review did not spawn App/native child/listener or open original database. Both completed raw App results observe exact normal exits, proxy close and cipher restore; do not inspect shared 55440 during current resume2.'}
output(D/'audit.json',report)
print('source 337 exact, delta 22; original history five mapped from prior independent observations; screenshots distinct; two setup failures zero provider.')
print('B unique 22/22, execution 23 green/14 retained red; root targeted and frozen preserved; whole formal +0.')
