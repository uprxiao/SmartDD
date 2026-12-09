import hashlib,json,pathlib,os
root=pathlib.Path(__file__).resolve().parent
def read(name):return json.loads((root/name).read_text())
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
runs=[]
for n in ('opus-manual','opus-auto','flash-manual','flash-auto'):
 s=read(n+'/summary.json');events=read(n+'/events.json')['events'];native=read(n+'/native-request-evidence.json')
 boundaries=[{k:x.get(k) for k in ('turn','trigger','preTokens','postTokens','nativeSession','uuid','preservedMessageCount','durationMs','seq')}for x in events if x['event']=='compact_boundary']
 fails=[{k:x.get(k) for k in ('turn','compactError','compactResult','seq')}for x in events if x.get('compactResult')=='failed']
 reqs=[x for rec in native['nativeRecords']for x in rec['requestRows']];replies=[x for rec in native['nativeRecords']for x in rec['visibleOutputs']]
 rr=[x for rec in native['nativeRecords']for x in rec['apiErrorMetadata']]
 fresh=read(n+'/resume-fresh-summary.json') if (root/n/'resume-fresh-summary.json').exists() else None
 freshProven=False
 if fresh:
  freshProven=bool(fresh['pass']and any(x['revision']==fresh['expectedHookRevision']and x['role']=='system'for x in reqs[-1]['referencedHookRevisions'])and replies[-1]['requestRef']==reqs[-1]['id'] and replies[-1]['outboundExactFrozenAppend'])
 for row in s['reports']:assert row['closed'] and row['exit']['code']==0 and row['outcome']=='success'
 if fresh:assert fresh['processExit']['code']==0
 assert all(x['outboundSystemHasExactFrozenAppend'] for x in reqs)
 assert all(x['effortInNativeRequestParams']==s['facts']['requestedEffort'] for x in reqs)
 assert all(x['effortNative']==s['facts']['requestedEffort'] and x['matchedRecordedRequest'] and x['outboundExactFrozenAppend'] for x in replies)
 runs.append({'case':n,'model':s['facts']['model'],'effortRequestedAndNativeRequestObserved':s['facts']['requestedEffort'],'boundaries':boundaries,'failedAttempts':fails,
              'roleAndContractObservedAfterRealCompact':s['compactionProbe']['roleAndContractObservedAfterRealCompact'],
              'compactHookFreshRevisionActual':s['compactionProbe']['actualCompactHookAdditionalContextObserved'],
              'sameActiveTurnAutoBeforeAssistant':s['compactionProbe']['sameActiveReviewTurnAutoBeforeAssistant'],
              'resumeSameSessionStaticAndOldContextReview':s['reports'][-1]['results'][-1].get('verdictPass') if fresh else None,
              'resumeFreshSDKCallbackProved':s['compactionProbe']['resumedSameSessionControlledReinjectionObserved'],
              'resumeFreshCommandHookProved':freshProven if fresh else None,
              'nativeClientRequestRecords':len(reqs),'allExactFrozenAppendInSystemShape':all(x['outboundSystemHasExactFrozenAppend'] for x in reqs),
              'uniqueSystemShapeDigestCountWithinRun':len({x['outboundSystemSha']for x in reqs}),
              'matchedPublicOutputRecords':len(replies),'nativeConnectionRetryNotices':rr,
              'noUnexpectedTools':s['compactionProbe']['unexpectedTools']==0 and not (fresh and any(x['event']=='unexpected_tool_denied'for x in fresh['events'])),
              'allOwnedProcessExitZero':s['compactionProbe']['allProcessesClosed'] and (fresh is None or fresh['processExit']['code']==0),
              'clientCumulativeEstimateUSD':fresh['terminal']['costEstimateUsd'] if fresh else s['reports'][-1]['results'][-1]['costEstimateUsd']})
summary={'experiment':'D34 Claude SDK system prompt and real compaction continuation (isolated developer research, not production E2E)',
 'versions':{'agentSdk':'0.3.321','nativeCLI':'2.1.334'},'runs':runs,
 'totals':{'recordedNativeClientRequestShapes':sum(r['nativeClientRequestRecords']for r in runs),'matchedPublicOutputRecords':sum(r['matchedPublicOutputRecords']for r in runs),'cumulativeClientEstimateUSD':sum(r['clientCumulativeEstimateUSD']for r in runs),'nativeConnectionRetryNotices':sum(len(r['nativeConnectionRetryNotices'])for r in runs)},
 'conclusions':['Both exact local model offerings/efforts passed real manual compaction, same active-turn auto compaction before public business verdict, same-native-session reopen preserving role and contract.',
 'Native SDK SessionStart compact callback supplied fresh authoritative context to the subsequent query. SDK SessionStart startup/resume callback not observed in these subprocess runs; initial fresh resume evidence therefore failed.',
 'A native command hook declared in per-session flag settings and scoped to SessionStart resume, with no user restating role or contract, then independently supplied a new work-note revision at resume for BOTH models. Private CLI request record contained both the old and fresh context in system-role messages; public review selected fresh revision. Frozen system append remained exact.',
 'Private CLI JSONL outbound request-preparation records matched to actual assistant public output by requestRef and verified exact frozen append in system shape, request model/effort, and dynamic revision references. This is stronger than model self-report, still not packet capture or hidden physical upstream identity.',
 'Both auto tests used 100000 auto compact window and 8% threshold, 260 synthetic filler lines. The first automatic attempt failed too_few_groups; genuine failure retained, next distinct review turn compacted automatically before output. Native connection retries under Opus ended in terminal success; no host blindly resubmitted unknown operations.',
 'All tools disabled and OS scope write isolation; no actual product files or project content. Synthetic text behavior verifies bounded family, not arbitrary runtime effect gating, permissions, or full role/MD/task production integration. Actual host hard gate and failure handling still need design and actual acceptance.',
 'Role/task contract stable from versioned system append. Current dynamic context must be host-authoritative and reloaded before first effect when required; hook text alone does not authorize tools or permit manual bypass. Native hook missing or receipts wrong => block affected managed execution, not ordinary tasks.',
 'Client estimates are cumulative per session; not actual cost nor hard amount guarantee. No new production capability asserted.'],
 'officialReferences':['https://code.claude.com/docs/en/env-vars (CLAUDE_CODE_AUTO_COMPACT_WINDOW, CLAUDE_AUTOCOMPACT_PCT_OVERRIDE)','https://code.claude.com/docs/en/hooks (SessionStart source=compact/resume and additionalContext; PostCompact not decision control)'],
 'sourceBoundary':'Pinned local SDK sdk.d.ts + native CLI 2.1.334; Model Hub approved Anthropic env token and DeepSeek approved Anthropic env key, credentials not stored; only existing proxy environment passed through. Private raw session transcripts not archived.'
}
(root/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
files=['review-context-v1.mjs','review-context.mjs','resume-fresh.mjs','resume-fresh-hook.mjs','resume-fresh-flash.mjs','resume-fresh-flash-hook.mjs','audit-native.py','aggregate.py','summary.json','README.md']
for n in ('opus-manual','opus-auto','flash-manual','flash-auto'):
 files.extend(n+'/'+x for x in ('events.json','summary.json','native-request-evidence.json'))
 if n.endswith('manual'): files.extend(n+'/'+x for x in ('resume-fresh-summary.json','resume-fresh-hook-receipt.json'))
secrets=[os.environ[k].encode() for k in ('RJMODEL_API_KEY','DEEPSEEK_API_KEY','GEMINI_API_KEY','ANTHROPIC_API_KEY','ANTHROPIC_AUTH_TOKEN','OPENAI_API_KEY','HTTP_PROXY','HTTPS_PROXY','http_proxy','https_proxy') if len(os.environ.get(k,''))>=8]
for name in files:
 p=root/name
 if not p.is_file() or p.is_symlink():raise RuntimeError('missing/invalid '+name)
 b=p.read_bytes()
 if any(s in b for s in secrets):raise RuntimeError('secret-like actual configured value present: '+name)
(root/'archive-sha256.txt').write_text('\n'.join(f'{sha(root/name)}  {name}'for name in files)+'\n')
print(json.dumps(summary['totals']))
print('archive allowlist',len(files)+1,'files')
