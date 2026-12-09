#!/usr/bin/env python3
"""Link immutable existing non-sensitive evidence; never opens physical run databases."""
import pathlib,json,hashlib
A=pathlib.Path(__file__).resolve().parent;R=pathlib.Path('/private/tmp/willyou-bot-development.g3HVpS/DEV87-A051-run.sd5fQ9');D=pathlib.Path('/private/tmp/willyou-a051-dev87-E.Akqu8i');X1=pathlib.Path('/private/tmp/willyou-a051-E1-observer-7BRtLD');X2=pathlib.Path('/private/tmp/willyou-a051-E2-observer-7nP1gQ');D1=pathlib.Path('/private/tmp/willyou-a051-dev87-E.xXvqmx');D2=pathlib.Path('/private/tmp/willyou-a051-dev87-E.H1z4RZ')
j=lambda p:json.loads(p.read_text());h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
i=R/'evidence/closed-independent.json';e=A/'green-E3-independent-readonly.json';r1=X1/'failed-E1-independent-readonly.json';r1f=X1/'failed-E1-independent-fileonly.json';r2=X2/'failed-E2-independent-readonly.json';r2s=X2/'failed-E2-independent-observer-supplement.json'
assert h(i)=='b24194d8769f36a6bc57bf681061c62d1f67391ef0a68320dcf5a519a7b72ae7'
assert h(e)=='70dca3fc166e847e9a7a1df5a290e5fbe527f53067fb3902b2f4a67b38f5e064'
assert h(r1)=='96c53613c39dc3128e03670e64a4bf7a4341ec46e728f186bb8f8545e0dfd7aa' and h(r1f)=='ddd6cf8889c205ae4c80e1d82c31ecb63c994641109a41d4ae083f41085ae0d3'
assert h(r2)=='41067b7c378d7b632434eee3c0cca3834dd79f6300c8932321e43d28eaaba314' and h(r2s)=='10e6311b271264a33b582bf392dc1587b8defbe7425ebd9568242ad00876c94b'
iv=j(i);ev=j(e);assert ev['allIndependentAuditAssertionsPass'] and ev['realAppEComplete'] and iv['vitestPassed']==1 and iv['all363SourcePathsIdentical'] and iv['sourceManifestSHA256']==ev['manifestSHA']
assert ev['actualAppStagesPassed']==6 and all(x['originalTurn']['status']=='completed' for x in ev['closedOriginals'])
assert j(r1)['realAppEComplete'] is False and j(r1f)['prelistedFilesPreserved'] and j(r2)['realAppEComplete'] is False and j(r2s)['allIndependentPreservationAssertionsSatisfiedByCombinedEvidence']
test=pathlib.Path('/Users/liubu/hx/4.uprxiao/SmartDD/docs/里程碑/M17_多Agent编排/验收/测试用例.md');line=next(x for x in test.read_text().splitlines() if x.startswith('| M17-A051 '));fields=[x.strip() for x in line.split('|') if x.strip()]
assert fields[2]=='I/E/S' and fields[3].startswith('F5 两个既有普通独立 O/Q')
steps=fields[4];expected=fields[5];assert all(x in steps for x in ('普通任务入口启动 O 和 Q','真实活动重叠','无关 Work 加 Bot 请求','正常结束后查原会话与收据'))
out={'case':'M17-A051','classification':'All four unchanged A2.0 F5 steps, I/S and genuine packaged App E, exact current DEV87. Complete one original case. No real external supplier or specialized native role/ACL qualification. Actual local fixed text and controlled I/S clearly separate.','sourceManifestSHA256':iv['sourceManifestSHA256'],'packagedAsarSHA256':ev['asar'],'originalContract':{'caseTitle':fields[0],'requirementsAndPrototype':fields[1],'levels':fields[2],'fixture':fields[3],'steps':steps,'expected':expected},'result':'passed I/E/S','oneOriginalCaseIncrement':1,'layerEvidence':[
 {'step':1,'I/S':iv['originalContract']['1'],'E':'True packaged App independent ordinary M14 UI creation/send of O/Q; exact two original native input/turn/run/session ids and same ordinary profile and root, genuine local fixed transport. No Bot bindings.'},
 {'step':2,'I/S':iv['originalContract']['2'],'I/SObservedActualOverlapMs':iv['overlap']['positiveObservedOverlapLowerBoundMs'],'E':'True native two independent CLI/bridge identities and exact same cwd; actual UI asks approval; two original local requests held concurrently. No external/tool execution on E. I/S provides actual independent fixed file writes as required, not pretended E tool writes.','EObservedHeldOverlapMs':ev['realLocalOverlap']['heldLowerBoundMs']},
 {'step':3,'I/S':iv['originalContract']['3'],'E':'Another physically independent P2 original Work: actual trusted UI click once; real enabled→busy disabled→enabled, official read-only planning status before/after same honest role-and-access blocker; no managed qualification/task/turn issued; same O/Q original native runs both working. I/S supplies actual lawful accepted/claimed managed request within that same ordinary-overlap business scene.'},
 {'step':4,'I/S':iv['originalContract']['4'],'E':'Original O fixed local reply and true completed assistant result while original Q remains working, then Q original fixed reply and true completed assistant result. Both true original session histories shown, run/turn/native bindings retained, normal App exit and exact physical drain; 0 ordinary Bot quota or unrelated resource effects.'}
],'evidence':{'I/S':{'path':str(i),'sha256':h(i)},'E3':{'path':str(e),'sha256':h(e)},'retainedFailedE1':{'path':str(r1),'sha256':h(r1),'separateOriginalFileProof':{'path':str(r1f),'sha256':h(r1f)},'notTerminal':'Original O started persisted, physical exact stop; first external observer omitted two legal ordinary capability tables; one actual held, never Q/Work/reply. SQLite RO changed SHM read marker, DB/WAL bytes unchanged, no retry or restoration.'},'retainedFailedE2':{'path':str(r2),'sha256':h(r2),'exactObserverSupplement':{'path':str(r2s),'sha256':h(r2s)},'notTerminal':'Two actual held and click; external observer incorrectly required a new error/text instead of valid unchanged blocked result. Both cleanup-only interrupted; no original replies. All original data and actual known resources preserved. E3 new independent root resolves it.'}},'boundary':{'controlledI/SCarrierNotRealNativeSupplierQualification':True,'EActualOrdinaryNativeCLIAndLocalFixedTextNotExternalModel':True,'EBlockedIndependentRequestNotAcceptedManagedRun':True,'noActualExternalSupplierCalls':True,'noCredentialDataOrRealNativeRolloutArchived':True,'noActualProductionAppInstalledOrOldRequestReissued':True}}
white={}
def add(root,label,files):
 for path in files:
  f=root/path;assert f.is_file() and f.resolve()==f
  assert f.name not in ('smartdd.db','smartdd.db-wal','smartdd.db-shm') and '/home/' not in str(f) and '/raw-native/' not in str(f)
  white[(label,str(path))]={'source':str(f),'group':label,'archivePath':str(path),'sha256':h(f)}
def names(*s):return [pathlib.Path(x)for x in s]
for x in iv['allowedEvidenceFiles']:assert h(R/x['path'])==x['sha256']
add(R,'I-S',[pathlib.Path(x['path']) for x in iv['allowedEvidenceFiles']]+names('evidence/closed-independent.json','closed.stdout','closed.exit','observer-sandbox-ps-denied.stdout','observer-sandbox-ps-denied.exit'))
for x in ev['safeE3EvidenceWhitelist']:assert h(D/x['path'])==x['sha256']
ds=j(D/'actual-e/root-result.json')['driverHashes']
for f,s in ds.items():
 assert h(D/'driver'/f)==s
add(D,'E3',[pathlib.Path(x['path']) for x in ev['safeE3EvidenceWhitelist']]+[pathlib.Path('driver')/f for f in ds])
add(A,'E3-independent',names('green-E3-independent-readonly.json','audit-green-e3.py','audit.stdout','audit.stderr','audit.exit','assemble-contract-proof.py'))
add(D1,'E1-retained-original',names('actual-e/root-result.json','actual-e/local-fixed-trace.json','actual-e/actual-ordinary-O-from-project-home-failure.png','evidence/actual-seed.json','evidence/independent-closed-E-seed.json','driver/audit-a051.py'))
add(X1,'E1-independent',names('failed-E1-independent-readonly.json','failed-E1-independent-fileonly.json','audit-failed-e1.py','audit-failed-e1-finaltrace.py','audit.stderr','audit.exit','finaltrace.stdout','finaltrace.exit','verify-physical-only.py','verify-physical-only-filename-guard.py','fileonly.stderr','fileonly.exit','fileonly-final.stdout','fileonly-final.exit'))
add(D2,'E2-retained-original',names('actual-e/root-result.json','actual-e/local-fixed-trace.json','actual-e/ordinary-O-active.png','actual-e/ordinary-Q-active.png','actual-e/bot-independent-preparation-before.png','actual-e/actual-independent-Bot-request-while-both-ordinary-active-failure.png','evidence/actual-seed.json','evidence/independent-closed-E-seed.json','driver/audit-a051.py'))
add(X2,'E2-independent',names('failed-E2-independent-readonly.json','failed-E2-independent-observer-supplement.json','audit-failed-e2.py','audit-failed-e2-preview-guard.py','audit.stderr','audit.exit','previewguard.stdout','previewguard.exit','resolve-observer-only.py','supplement.stdout','supplement.exit'))
w=A/'A051-safe-evidence-whitelist.json';v=A/'A051-original-contract-adjudication.json';assert not w.exists() and not v.exists()
w.write_text(json.dumps({'classification':'Explicit synthetic test evidence only; no physical databases/WAL/SHM/HOME/real credentials/raw native/app packages','files':list(white.values())},ensure_ascii=False,indent=2)+'\n')
out['evidenceWhitelist']={'path':str(w),'sha256':h(w),'count':len(white)}
v.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print('01 complete original I/E/S:',v,h(v),'files',len(white),'whitelist',h(w))
