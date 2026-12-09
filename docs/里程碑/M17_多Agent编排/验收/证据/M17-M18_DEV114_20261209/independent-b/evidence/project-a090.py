"""Static evidence projection; only public repository documents and frozen source."""
import hashlib,json,pathlib,sys,re,subprocess
p=pathlib.Path(sys.argv[1]); repo=pathlib.Path(sys.argv[2]); root=pathlib.Path(sys.argv[3]); source=root/'DEV113-source'
def sha(f): return hashlib.sha256(f.read_bytes()).hexdigest()
def rel(f): return str(f.relative_to(repo))
def pin(f): return {'path':rel(f),'sha256':sha(f),'bytes':f.stat().st_size}
def project(j,keys): return {k:j[k] for k in keys}
m17=repo/'docs/里程碑/M17_多Agent编排'; m18=repo/'docs/里程碑/M18_Bots数字员工'; ev=m17/'验收/证据'; tr=m17/'技研'
contract=m17/'验收/测试用例.md'; ledger=m17/'验收/执行与缺陷记录.md'
a090=[l for l in contract.read_text().splitlines() if l.startswith('| M17-A090 ')]
state=[l for l in ledger.read_text().splitlines() if l.startswith('| M17-A090 ')]
assert len(a090)==len(state)==1
a=[c.strip() for c in a090[0].split('|')]; s=[c.strip() for c in state[0].split('|')]
assert a[3]=='U/I/S' and s[3]=='部分' and 'Flash' in a[4]
assert 'Flash独立Profile' in s[5]
docs=[tr/n for n in [
 '前置实验与结果_D18_20261204.md','前置实验与结果_D19_20261204.md','前置实验与结果_D19补验_20261204.md',
 '前置实验与结果_D34_20261205.md','前置实验与结果_D39_20261205.md','前置实验与结果_D40_20261205.md',
 '前置实验与结果_D41_20261207.md','D41_结论与M17_M18落地建议_20261207.md','前置实验与结果_D42_20261207.md','技术方案.md'
]]
docs.append(m18/'需求.md')
approved_docs=[pin(x) for x in docs]
dev_readmes=[]
for n in ('30','31','32','32a','33','33a','36','37','41'):
 f=ev/f'M17-M18_DEV{n}_20261208'/'README.md'
 dev_readmes.append(pin(f))
for n in ('101','107','109'):
 dev_readmes.append(pin(ev/f'M17-M18_DEV{n}_20261209'/'README.md'))

d34=ev/'D34_Agent上下文保续_20261205/claude'
sum34file=d34/'summary.json'; sum34=json.loads(sum34file.read_text())
assert sum34['versions']=={'agentSdk':'0.3.321','nativeCLI':'2.1.334'}
runs=[]
for r in sum34['runs']:
 x=project(r,['case','model','effortRequestedAndNativeRequestObserved','roleAndContractObservedAfterRealCompact','compactHookFreshRevisionActual','sameActiveTurnAutoBeforeAssistant','resumeSameSessionStaticAndOldContextReview','resumeFreshSDKCallbackProved','resumeFreshCommandHookProved','noUnexpectedTools','allOwnedProcessExitZero'])
 x['actualBoundaries']=[project(b,['trigger','preTokens','postTokens']) for b in r['boundaries']]
 runs.append(x)
assert [x['case'] for x in runs]==['opus-manual','opus-auto','flash-manual','flash-auto']
assert [x['model'] for x in runs]==['claude-opus-5-5']*2+['deepseek-flash']*2
assert [x['effortRequestedAndNativeRequestObserved'] for x in runs]==['high']*2+['max']*2
for r in runs:
 assert r['roleAndContractObservedAfterRealCompact'] and r['noUnexpectedTools'] and r['allOwnedProcessExitZero']
assert runs[-1]['sameActiveTurnAutoBeforeAssistant'] and runs[-2]['resumeFreshSDKCallbackProved'] is False and runs[-2]['resumeFreshCommandHookProved'] is True
old34={'summary':pin(sum34file),'readme':pin(d34/'README.md'),'versions':sum34['versions'],'runs':runs,
 'limits':'Historical authorized development-stage real native synthetic text review; all tools disabled, temporary test threshold, no current production account/billing or current HostTools actual role/phase/ACL.'}

a41file=ev/'M17-M18_DEV41_20261208/independent-A/actual-review.json'; j=json.loads(a41file.read_text())
q=j['qualification'][0]; eq=q['actualEvidence']; assert q['state']=='verified' and q['model']=='claude-opus-5-5' and q['effort']=='high'
q41={'source':pin(a41file),'historicalActualQualification':project(q,['state','model','effort','host_contract','digestMatches']),
 'olderHostContract':j['historicalQualification'][0]['host_contract'],
 'numericBoundaries':{k:project(eq[k],['trigger','preTokens','postTokens']) for k in ('automatic','manual')},
 'safeFacts':project(eq,['pageCount','postEventReads','effectBeforeCurrentDenied','invalidatedPriorRead','restoredSession']),
 'scope':'Real host qualification in original build with the documented synthetic storage/limited independent relay; historical Opus, not Flash or current host.'}
buildfile=root/'DEV113-build/packaged-hashes.json'; build=json.loads(buildfile.read_text())
cur=project(build,['sourceManifestSha256','sourcePathsChecked','allSourceAfterBuildMatch','asarSha256','compiledMainSHA'])
assert cur['compiledMainSHA']!=q['host_contract'] and cur['compiledMainSHA']!=q41['olderHostContract']

f109=ev/'M17-M18_DEV109_20261209/closed-independent-audit.json'; j109=json.loads(f109.read_text())
assert j109['noCredentialContents'] is True
a109=j109['audit']['DEV109-actual-auth-root.txt']
keys=['ai_providers','ai_run_configs','app_secrets','bot_native_profile_probes','bot_work_runs','agent_tasks','agent_turns','capability_runs']
counts=project(a109['counts'],keys); assert not any(counts.values())
relay=project(a109['relay'],['exited','noListener','externalIssued','listenerClosed'])
assert relay['exited'] and relay['noListener'] and relay['externalIssued']==0 and relay['listenerClosed']
r109=ev/'M17-M18_DEV109_20261209/manual-keychain/relay-receipt.json'; r=json.loads(r109.read_text())
assert r['outboundCount']==r['rejectedCount']==0 and r['listenerClosed']
s109={'source':pin(f109),'readme':pin(ev/'M17-M18_DEV109_20261209/README.md'),'relayReceipt':pin(r109),
 'safeClosedFacts':project(a109,['verifiedExited','noDBHolder','integrity','foreignKeyViolationCount']),'counts':counts,
 'relay':relay,'relayReceiptFacts':project(r,['outboundCount','rejectedCount','listenerClosed']),
 'limit':'Actual macOS safeStorage unavailable / cannot find keychain for SmartDD Key; ordinary secure storage refused. No changes to system security permitted; no usable current provider/profile credential saved.'}

manifest=root/'DEV113-source-manifest.json'; jm=json.loads(manifest.read_text())
assert sha(manifest)==cur['sourceManifestSha256']
expected={x['path']:x['sha256'] for x in jm['overlay']}
srcs=[
 'src/shared/provider-catalog.ts','src/shared/ai-provider-presets.ts','src/shared/agent-model-choice.ts',
 'src/main/core/ai/provider-service.ts','src/main/core/ai/provider-client.ts','src/main/core/ai/agent-service.ts','src/main/core/ai/agent-launch-plan.ts','src/main/core/ai/agent-launch-files.ts',
 'src/main/core/agent/profile-launch.ts','src/main/core/agent/wiring.ts','src/main/core/agent/managed-launch.ts','src/main/core/agent/drivers/claude-sdk.ts',
 'src/main/core/bots/native-qualification.ts','src/main/core/bots/native-profile-qualification.ts','src/main/core/bots/native-profile-probe.ts',
 'src/main/core/bots/native-profile-controller.ts','src/shared/bot-native-profile.ts','src/main/safe-storage-cipher.ts','src/main/secrets.ts','src/main/index.ts'
]
pins=[]
for path in srcs:
 f=source/path; h=sha(f)
 exp=expected.get(path)
 basis='changed overlay'
 if exp is None:
  blob=subprocess.check_output(['git','show',jm['head']+':'+path],cwd=repo)
  exp=hashlib.sha256(blob).hexdigest()
  basis='exact immutable manifest base HEAD blob'
 assert exp==h,(path,exp,h)
 pins.append({'path':path,'sha256':h,'manifestOrBaseMatch':True,'basis':basis})
o={
 'scope':'DEV114 read-only comparison. No old runtime roots, credential files, actual account/config data, network, login, App or model. No source/ledger/Git modifications.',
 'target':{'case':'M17-A090','currentStatus':s[3],'requiredLayers':a[3],'originalFixture':a[4],'originalMissing':s[5],
  'flashHistoricalActual':{'driver':'Claude Agent SDK','providerIdentity':'official DeepSeek Anthropic-compatible API, exact registered offering deepseek-flash','displayModelHistorical':'DeepSeek-V4.1-Flash','effortHistoricalActual':'max'},
  'billingVerifiedNow':False,'currentIndependentFlashProfileVerified':False,'secureStorageCurrentUsableForProviderProved':False,'lastDEV109ActualSaveFailedSecurely':True,
  'note':'No evidence of a usable current independent authorized subscription route; do not infer subscription from historical API or general unlimited test spending authorization.'},
 'ledger':pin(ledger),'originalContract':pin(contract),'researchDocuments':approved_docs,'devReadmes':dev_readmes,
 'D34':old34,'DEV41':q41,'DEV109':s109,
 'DEV113':{'sourceManifestSHA256':sha(manifest),'packagedHashReceiptSHA256':sha(buildfile),'packageIdentity':cur,'selectedSourcePaths':pins,'oldDEV41HostMatchesCurrent':False},
 'newWholePass':False,'newActualCaseRun':False
}
out=p/'evidence/review-projection.json'; out.write_text(json.dumps(o,ensure_ascii=False,indent=2)+'\n')
print('projection',len(pins),'source paths',len(dev_readmes),'safe historical README',sha(out))
