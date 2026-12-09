from pathlib import Path
import hashlib,json,sqlite3,plistlib
r=Path('/private/tmp/willyou-bot-development.g3HVpS');d=r/'DEV19b-E-B034-A081-B';a=d/'B034-sealed-attachment-real-1';b=d/'B034-targeted-real-1';c=d/'B034-rootcause-probe-1';rel=r/'DEV19b-release/mac-arm64/WillYou.app'
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest();read=lambda p:json.loads(Path(p).read_text());ref=lambda p:{'path':str(p),'sha256':sha(p)}
first=read(a/'result.json');second=read(b/'result.json');probe=read(c/'result.json');base=read(a/'prepared-baseline.json')
assert sha(a/'result.json')=='d6eb64bc251b57c5dd44a6d27667e5bb87b3e54ac4109dddde157aed345205d1';assert sha(b/'result.json')=='8de769166990c2253f436f25195a85029238d1adbb42bb50ec86fdf99a157b10';assert sha(c/'result.json')=='e097d6e6010c1882a5f2c781534167a9d80244837eb046e41b7ddb825ae7187e'
assert sha(c/'full-renderer-exceptions.json')=='31d986e25429987ae99bde5a8bd931a07d22ffb88c2a5e0517437d223f10b1a9'
assert all(not x['controlledIoFaults'] and not x['nativeOperations'] and not x['observations'] and not x['readDiagnostics'] for x in [first,second,probe])
assert first['exits'][0]['exit']=={'pid':48482,'code':0,'signal':None};assert second['exits'][0]['exit'] is None and second['exits'][0]['rendererErrors']==['Uncaught'];assert probe['exits'][0]['exit'] is None and probe['exits'][0]['rendererErrors']==['Uncaught']
assert len(second['steps'])==8 and second['steps'][0]['state']=='observed-pass' and second['steps'][1]['state']=='observed-fail'
assert probe['probe']['clickedExactlyOnce'] and len(probe['probe']['allExceptions'])==1
assert 'An object could not be cloned.' in probe['probe']['firstException']['description']
assert sha(c/'one-click-after.png')==sha(b/'failure-2.png')
data=a/'private-data';db=sqlite3.connect('file:'+str(data/'smartdd.db')+'?mode=ro',uri=True);db.row_factory=sqlite3.Row
try:
 rows={t:[dict(x) for x in db.execute('SELECT * FROM '+t+' ORDER BY id')] for t in base['db']}
 counts={t:db.execute('SELECT count(*) FROM '+t).fetchone()[0] for t in base['safety']}
 foreign=db.execute('PRAGMA foreign_key_check').fetchall()
finally:db.close()
content=data/'bot-work-content';phy={str(x.relative_to(content)):sha(x) for x in content.rglob('*') if x.is_file()}
live={str(x):sha(x) for p in [Path(first['fixture']['p1']['root']),Path(first['fixture']['p2']['root'])] for x in p.rglob('*') if x.is_file()}
assert rows==base['db'] and phy==base['workBytes'] and live==base['rootFiles'] and counts==base['safety'] and not foreign
assert all(not list((p/'owned-fault-backups').iterdir()) for p in [a,b,c])
(d/'post-data-check.json').write_text(json.dumps({'samePhysicalRoot':str(data),'actualAllOriginalWorkRowsIdentical':{t:len(x) for t,x in rows.items()},'rootFilesExact':live,'workObjectBytesExact':phy,'safetyCounts':counts,'noFaultWasExecuted':True,'foreignKeyCheck':[]},ensure_ascii=False,indent=2)+'\n')
m=r/'DEV19b-source-manifest.json';mf=read(m);assert sha(m)=='8267ca736120750fc0c5ed087fee853c61717823a42ad15f90c1e547f8d49efd';checked={}
for g in ['overlay','approvedAssets']:
 checked[g]={}
 for e in mf[g]:
  p=r/'DEV19b-source'/e['path'];h=sha(p);assert h==e['sha256'];checked[g][e['path']]=h
targets={'asar':rel/'Contents/Resources/app.asar','exe':rel/'Contents/MacOS/WillYou','broker':rel/'Contents/Resources/native/willyou-files','processIdentity':rel/'Contents/Resources/native/willyou-process-identity'}
assert [sha(p) for p in targets.values()]==['119663c865ba0cb920d6e1f1f6740032b6f6318ea5ae0a99b4b0df1815875059','131cef436ed492cb40ae0b0a00ea674fe2e552127cf09a58f1e138410a381232','870f4b99452aefa99a16ada9a5d28fc48b24a5b8b659b33fd7ff8a5270725ba3','5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080']
(d/'source-postcheck.json').write_text(json.dumps({'manifest':sha(m),'pathsChecked':{k:len(v) for k,v in checked.items()},'allExact':True,'hashes':checked,'actualPackage':{k:ref(v) for k,v in targets.items()}},ensure_ascii=False,indent=2)+'\n')
raw=[p for p in d.iterdir() if p.is_file() and p.name not in ['coverage-red.json','coverage-red.md','evidence-whitelist-red.json']]
for q in [a,b,c,d/'targeted-prep',d/'rootcause-prep']:raw.extend(x for x in q.iterdir() if x.is_file())
wl=d/'evidence-whitelist-red.json';wl.write_text(json.dumps({'ownedRoot':str(d),'scope':'raw files only, no test userData/home/temp or backup resources','entries':[{'relativePath':str(p.relative_to(d)),'sha256':sha(p),'bytes':p.stat().st_size} for p in sorted(set(raw))]},ensure_ascii=False,indent=2)+'\n')
pre=read(d/'preflight.json');plist=plistlib.loads((rel/'Contents/Info.plist').read_bytes())
critical=[x for x in second['inputs'] if (x.get('spec') or {}).get('selector')=='[data-testid=bot-requirement-card] button[aria-label="打开需求 V2 附件 spec.txt（只读）"]'];assert len(critical)==1
coverage={'scope':'DEV19b actual sealed requirement attachment E attempt and separately authorized minimal one-click detailed root cause; product red preserved. B034/A081 affected partial, no formal complete.',
 'cases':['M18-B034','M17-A081'],'source':{'manifest':ref(m),'postAll308Exact':ref(d/'source-postcheck.json')},'package':{k:ref(v) for k,v in targets.items()},'actualAppVersion':{k:plist[k] for k in ['CFBundleIdentifier','CFBundleShortVersionString','CFBundleVersion']},
 'priorApplicableOriginalEvidence':pre,
 'actualFixture':{'actualProductionServiceFixture':True,'projects':2,'works':3,'requirementVersions':4,'fiveDistinctPhysicalHashes':{k:first['fixture'][k]['attachment']['content']['digest'] for k in ['A1','A2','B1','C1']}|{'liveSameName':live[first['fixture']['expectedCurrentPath']]},'actualExactUIReadOnlyFixture':False,'noNativeProviderOrRun':True},
 'firstRaw':{'result':ref(a/'result.json'),'runnerExit':1,'steps':first['steps'],'actualObservedPass':0,'observedFail':8,'businessTestPrereqOnly':'Both initial Home queries stale after direct legitimate RPC fixture, screenshot initial Home no projects despite exact persisted DB, two original UI navigation failures. Six dependent assertions not actual product tests, controlled faults not run. PID48482 normal code0.'},
 'targetedRaw':{'result':ref(b/'result.json'),'runnerExit':1,'steps':second['steps'],'actualObservedPass':1,'observedFail':7,'businessRed':1,'dependentAssertionsUnexecuted':6,'controlledFaultStepsUnexecuted':3,'actualLiveSameNamePositive':second['steps'][0]['details'],'criticalActualClick':critical[0],'actualBlankScreenshot':ref(b/'failure-2.png'),'rawMainLog':ref(b/'instance-1.log'),'rendererErrors':second['exits'][0]['rendererErrors'],'normalQuitFailed':second['exits'][0]['requestError'],'actualOldRef':None,'actualGrantBoundary':'No rendered attachment FileBuffer/ref existed in failing observation; do not claim actual lease issued, no diagnostic read or native history action.'},
 'rootCauseProbe':{'scope':'one exact original current V2 actual UI click only, no follow-up/fault/native history, stop first real exception','result':ref(c/'result.json'),'fullExceptionEvidence':ref(c/'full-renderer-exceptions.json'),'sameActualBlankSHA':ref(c/'one-click-after.png'),'actualException':probe['probe']['firstException']['description'],'actualExceptionStack':probe['probe']['firstException']['stackTrace'],'normalQuitFailed':probe['exits'][0]['requestError'],'actualUncaughtCount':1,'actualConsoleCapturedCount':probe['probe']['observedConsole']},
 'rootCauseEvidence':'Actual visible correct current V2 attachment button then UI blank. Original harness captured Uncaught only. Independent exact one-click probe captures actual renderer Error: An object could not be cloned, window.electronAPI.invoke -> Proxy RPC -> open -> useEffect passive mount. Identical blank image hash. Coordinator confirmed matching actual observable Proxy clone error and synchronous throw regression using private component tests. No production edit by this tester.',
 'remaining':'Actual positive sealed attachment V2→V1→same-version new grant, read-only input/save negative, actual old owner isolated same-byte replacement/missing/tamper/restore/fresh grant, Work and project switch no old view/lease, legal current return, blocked by crash. Historical Git diff and A081 actual system permission layer additionally not covered. Await coordinator DEV20 exact new package.',
 'postDataCheck':ref(d/'post-data-check.json'),'rawEvidenceWhitelist':ref(wl),'formalComplete':False,
 'resourceRelease':'All exact App PIDs 48482, 49529, 51651 absent via exact authorized ps. First normally code0; latter two normal quit requested, 25-second timeout, exact child-owned harness fallback close, no normal exit claim; original exit=null/rendererErrors Uncaught preserved. All private runners ended exit1. Shared UI released. Public source/Git/ledger untouched.'}
(d/'coverage-red.json').write_text(json.dumps(coverage,ensure_ascii=False,indent=2)+'\n')
