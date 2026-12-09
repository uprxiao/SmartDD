#!/usr/bin/env python3
"""Offline independent coordinator checks of sanitized D34 evidence only."""
from pathlib import Path
import hashlib,json,subprocess,tempfile
root=Path(__file__).resolve().parents[1]
def load(p):return json.loads(p.read_text())
manifest=load(root/'manifest.json')
for file in manifest['files']:
 p=root/file['path'];assert p.resolve().is_relative_to(root) and p.is_file()
 b=p.read_bytes();assert len(b)==file['bytes'] and hashlib.sha256(b).hexdigest()==file['sha256'],file['path']
with tempfile.TemporaryDirectory(prefix='d34-codex-replay-') as d:
 p=Path(d)/'replay.json'
 subprocess.run(['python3',str(root/'codex/verify_evidence.py'),'--out',str(p)],cwd=root/'codex',check=True,stdout=subprocess.DEVNULL)
 fresh=load(p);original=load(root/'codex/summary.json')
 assert len(fresh['cases'])==len(original['cases'])==6
 for a,b in zip(fresh['cases'],original['cases']):
  assert a['label']==b['label']
  assert all(a.get(k)==b.get(k) for k in b if k!='processes')
cx={x['label']:x for x in original['cases']}
for case in ('manual61-r1','manual62'):
 q=cx[case]['manual']
 assert all(q[k] for k in ('nativeCompactionCompleted','developerExactInReplacement','postManualMatchesContract','explicitResumeSameThread','postResumeMatchesFreshCaseContract'))
a=cx['auto61']['auto'];assert a['sameTurnCompactionBeforeAcceptedSubsequentReviewAction'] and a['developerExactInReplacement'] and a['finalMatchesContract'] and a['attemptedReadCount']==2 and a['appliedReadCount']==1
a=cx['auto62']['auto'];assert a['developerExactInReplacement'] and a['attemptedReadCount']==2 and a['appliedReadCount']==1 and a['completedButNoAcceptedReview'] and not a['finalMatchesContract']
a=cx['auto62-r1']['auto'];assert a['sameTurnCompactionBeforeAcceptedSubsequentReviewAction'] and a['verifiedSameOriginalOperationKeyAndNoSecondRead'] and a['appliedReadCount']==1 and a['finalMatchesContract']
cl=load(root/'claude/summary.json')
actual_request_count=0
for x in cl['runs']:
 assert x['roleAndContractObservedAfterRealCompact'] and x['compactHookFreshRevisionActual']
 if x['case'].endswith('manual'):assert x['resumeFreshCommandHookProved'] and not x['resumeFreshSDKCallbackProved']
 expect=x['effortRequestedAndNativeRequestObserved']
 raw=load(root/'claude'/x['case']/'native-request-evidence.json')
 for record in raw['nativeRecords']:
  for req in record['requestRows']:
   assert req['outboundSystemHasExactFrozenAppend'] and req['effortInNativeRequestParams']==expect
   actual_request_count+=1
 # Additional resume-fresh request facts are in same model's own evidence and summary.
 assert x['boundaries']
ag=load(root/'agy/summary.json')
assert len(ag['runs'])==3
for x in ag['runs']:
 assert x['manualCompact']==x['autoCompact']==x['resume']=='not-run' and x['processCleanup']=='verified'
assert sum(x.get('outboundSystemRoleContractRows',0) for x in ag['runs'])==3
assert all(x.get('roleAndContractAbsentFromChatInMainRows') is True for x in ag['runs'][:2])
print(json.dumps({'manifestChecked':len(manifest['files']),'codexStableOfflineCases':len(cx),'codexObservedDuplicateReadAndControlledRecovery':True,'claudeNativeCompactionCases':len(cl['runs']),'claudeRequestRowsInPerCaseEvidence':actual_request_count,'agyActualCandidateSystemInstructionRows':3,'agyWorkCompactionResumeNotProved':True,'formalAppAcceptedCases':0},ensure_ascii=False,indent=2))
