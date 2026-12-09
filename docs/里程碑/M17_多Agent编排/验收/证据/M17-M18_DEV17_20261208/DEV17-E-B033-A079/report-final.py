from pathlib import Path
import json,hashlib,sqlite3,plistlib
r=Path('/private/tmp/willyou-bot-development.g3HVpS');d=r/'DEV17-E-B033-A079';prior=r/'DEV17-E-B032';release=r/'DEV17-release/mac-arm64/WillYou.app'
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest();read=lambda p:json.loads(Path(p).read_text());ref=lambda p:{'path':str(p),'sha256':sha(p)}
a=d/'B033-A079-run-1/result.json';b=d/'A079-targeted-run/result.json';first=read(a);target=read(b);f=read(d/'prepared.json');I=read(d/'a079-i-replay/evidence.json');orig=read(prior/'coverage-first.json');origRun=read(prior/'B032-B033-run-1/result.json')
assert sha(a)=='90fa6d30dd63ef9f6023ce1064e3d7e3f3e9d30ed2ef32ce9837e148927f2b44'
assert sha(b)=='c0467d8b50380607628dcd120468371dcc184228dac0ff7e18571e115fadb109'
assert sha(prior/'coverage-final.json')=='1fc7f6184035fbe99078bed243f15ec4644994d37f031078e92922b08ebdf58d'
assert [(x['exit']['pid'],x['exit']['code'],x['exit']['signal']) for x in first['exits']+target['exits']]==[(79680,0,None),(85686,0,None)]
assert all(not x['rendererErrors'] for x in first['exits']+target['exits'])
assert len(first['steps'])==7 and sum(x['state']=='observed-pass' for x in first['steps'])==4
assert len(target['steps'])==3 and all(x['state']=='observed-pass' for x in target['steps'])
assert read(d/'fixture-result.json')['numFailedTests']==1 and read(d/'fixture-recovery-result.json')['numPassedTests']==1
assert read(d/'a079-i/result.json')['numFailedTests']==1 and read(d/'a079-i-replay/result.json')['numPassedTests']==1
assert I['beforeManagedReject']==I['afterManagedReject'] and I['ordinaryFixtureBaseline']==I['afterOrdinaryNativeStubCall'] and len(I['denied'])==6 and I['externalRequestCount']==0
db=sqlite3.connect('file:'+str(d/'files-data/smartdd.db')+'?mode=ro',uri=True)
try:
 counts={k:db.execute('SELECT count(*) FROM '+k).fetchone()[0] for k in f['counts']}
 fk=db.execute('PRAGMA foreign_key_check').fetchall()
finally:db.close()
assert counts==f['counts'] and not fk and all(sha(p)==h for p,h in f['physicalHashes'].items())
manifest=r/'DEV17-source-manifest.json';asar=release/'Contents/Resources/app.asar';broker=release/'Contents/Resources/native/willyou-files';plist=release/'Contents/Info.plist'
assert sha(manifest)=='88423f30e65956dca9a6091ca29fc8d7b78670207b50a618d7be6af45a543bd2'
assert sha(asar)=='74d1744dc3bc652743320da2cbf9ad9a18cc464afdbd2ea22e8228276510ab9b'
assert sha(broker)=='870f4b99452aefa99a16ada9a5d28fc48b24a5b8b659b33fd7ff8a5270725ba3'
pl=plistlib.loads(plist.read_bytes());appVersion={k:pl[k] for k in ['CFBundleIdentifier','CFBundleShortVersionString','CFBundleVersion']}
plugin=next((d/'files-data/plugins/packages/zentao').glob('*/*/payload/.willyou-plugin/plugin.json'))
assert read(plugin)['version']=='2.0.0' and all(x['semantics']=='read' for x in read(plugin)['capabilities'].values())
raw=[p for p in d.iterdir() if p.is_file()]
for child in ['B033-A079-run-1','A079-targeted-run','a079-replay-prep','a079-i','a079-i-replay']:
 raw.extend(p for p in (d/child).iterdir() if p.is_file())
rawEvidence={str(p.relative_to(d)):sha(p) for p in raw if p.name not in ('coverage-final.json','coverage-final.md')}
rawEvidence[str(plugin.relative_to(d))]=sha(plugin)
step=lambda o,p:[x for x in o['steps'] if x['id'].startswith(p)]
coverage={
 'scope':'DEV17 exact packaged actual private E plus local production-service I. M18-B032 first/target evidence linked; M18-B033 actual independent physical Git worktree supplemental; M17-A079 local excluded authorization + existing ordinary feature UI. No external request/native model or daily App.',
 'source':{'head':read(manifest)['head'],'manifest':ref(manifest),'fullSourcePostVerified':ref(d/'source-postcheck.json'),'overlayCount':275,'approvedAssetsCount':19},
 'actualPackage':{'bundle':str(release),'appVersion':appVersion,'asar':ref(asar),'broker':ref(broker),'plist':ref(plist)},
 'firstFileGroup':{'coverage':ref(prior/'coverage-first.json'),'exactReplayCoverage':ref(prior/'coverage-final.json'),'allFourAppPids':[66344,68710,74551,75900]},
 'actualRuns':{'B033_A079_raw':{'raw':ref(a),'pass':4,'fail':3,'skip':0,'runnerExit':1,'pids':first['launches'],'exitReceipts':first['exits']},'A079_targeted':{'raw':ref(b),'pass':3,'fail':0,'skip':0,'runnerExit':0,'pids':target['launches'],'exitReceipts':target['exits']}},
 'fixtureCounts':{'firstGitFixture':{'pass':0,'fail':1,'cause':'Actual legitimate guard refused new Work from delegated child; physical GitWorkspaces.create itself had succeeded before guard; initial original error and code preserved.'},'sameRootLegalOrdinaryTaskRecovery':{'pass':1,'fail':0,'scope':'Production registered same real worktree path as project source and used separate ordinary top-level Task; no child identity takeover, no artificial ready metadata.'}},
 'actualPhysicalUnchanged':{'GitBefore':{'realReady':f['workspace'],'durableIntent':f['intent'],'worktreeList':f['registered'],'sameBase':f['base'],'rootStatus':f['rootStatus'],'childStatus':f['childStatus'],'docHashes':f['physicalHashes']},'GitAfter':'Every actual file UI test and each A079 actual UI step compares original git HEAD/branches/worktree list/root and worktree status; no changed actual files and post DB counts verified','countsBefore':f['counts'],'countsAfter':counts,'foreignKeyCheck':fk},
 'cases':[
 {'id':'M18-B032','layers':'U/I/E','evidence':ref(prior/'coverage-final.json'),'formalCompleteCandidate':True,'remainingBoundary':'Actual original Electron menu reference, trusted file-target drag and tab reorder; native clipboard/external/Save As not invoked, no eligible manual PTY target in group and no claim of system-level positive native drag.'},
 {'id':'M18-B033','layers':'I/E','originalTarget':'Open original P1 confirmation, another Work/P2 and physical worktree same relative docs/spec.md, exact root lease/source/content/tab, close/reopen from original, no new Task/Run',
  'priorIandE':orig['cases'][1],
  'firstGroupActual':step(origRun,'B033'),'physicalGitSupplementActual':step(first,'B033'),
  'actual':'First real app three independently distinct P1/P2/task-snapshot roots and close/reopen/missing negative all 4/4. Additional same-version actual product-created physical Git worktree with real git worktree list, exact registered ready intent and base, independent SHA c7906e... vs e03275...; main confirmed Work link opens main tab, actual separate ordinary Task rooted at real worktree opens exact different sourceId, exact actual Git branch/path/active tab/persisted data hash; closes/reopens original, missing path rejected inside actual original worktree. All 3/3. All physical and counts unchanged. Prior I FileService/native root lease and distinct ready child scope proof applies; DEV17 actual final root service/path and content reproof.',
  'formalCompleteCandidate':True,
  'boundary':'No claim actual managed child handoff E or native Bot role; attempting Work takeover from delegated child is explicitly safety-rejected and preserved, so supplemental E uses an existing regular Task rooted in genuinely created Git worktree explicitly registered as project source. This is actual Git worktree, not naming a plain folder. Coordinator may count original I/E C1/C2 contract; no implied model/S.'},
 {'id':'M17-A079','layers':'I/E','actualE':step(first,'A079-global')+step(target,'A079'),
  'originalEFailures':[{k:x.get(k) for k in ['id','message','stack']} for x in first['steps'] if x['state']=='observed-fail'],
  'actualI':{'originalEvidence':ref(r/'DEV09-A-next/formal-dev09-a-next-results.json'),'firstNewRaw':ref(d/'a079-i/result.json'),'fixedNewRaw':ref(d/'a079-i-replay/result.json'),'fixedNewEvidence':ref(d/'a079-i-replay/evidence.json'),'managedProductionHostRejections':I,'firstFailureCause':'Synthetic ordinary fixture f.live creates one capability_run legitimately; actual rejected calls already preserved counts, separate precondition baseline for ordinary fixture and post ordinary benign call verified. 1 selected passed, 63 deselected intentional. First raw 1 fail+63 deselected kept.'},
  'actual':'Actual final sole six-official-role list and one official template, actual empty project launch source one official AI software engineering team plus custom/AI/copy, no additional Zentao/release team. Existing old Zentao v2.0.0 globally present but disabled/unconnected, actual manifest and UI exactly 3 read-only capabilities and two existing Skills; ordinary task legitimate project plugin dialog → actual management → external project configuration retains Zentao settings, explicitly unconnected and disabled. I actual SQLite-managed actor catalog through production BotHostTools rejects three actual old read capability IDs and inert unsupported write/publish/delegation labels before any bridge call; zero actual external requests or invocation; ordinary benign controlled callback remains. Actual UI no connection/enable/example invocation. No product failures observed after isolated local driver corrections.',
  'formalCompleteCandidate':True,'boundary':'A079 original explicitly does not connect external systems. Local I tests real product permission branch with synthetic actor/run qualification and controlled ordinary callback only; ordinary actual UI entry and disabled config retained, not external protocol or real account acceptance. No exploit or bypass workflow.'}
 ],
 'rawEvidenceSHA256':rawEvidence,
 'formalCount':'Coordinator unique ledger. No additional pass count automatically; three IDs candidate context disclosed, no repeated themes/steps/attempts count as new ID.',
 'resourceRelease':'All six exact private E PIDs across two groups (66344,68710,74551,75900,79680,85686) original ChildProcess code0 signal=null, independently ps absent; last B033 inspector context disappeared before original exit, recorded not killed. Local Vitest subprocesses all exited; no App/PTY/provider/browser/connection/shared UI retained. No public production/Git/ledger changes; root took UI after explicit release. Private test repo Git registration retained as evidence, no processes.'
}
(d/'coverage-final.json').write_text(json.dumps(coverage,ensure_ascii=False,indent=2)+'\n')
