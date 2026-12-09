from pathlib import Path
import json,hashlib,sqlite3,plistlib
r=Path('/private/tmp/willyou-bot-development.g3HVpS');d=r/'DEV18-E-B015-cancel-B';a=d/'B015-cancel-real-run-1';b=d/'B015-readonly-targeted-run';release=r/'DEV18-release/mac-arm64/WillYou.app'
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest();read=lambda p:json.loads(Path(p).read_text());ref=lambda p:{"path":str(p),"sha256":sha(p)}
first=read(a/'result.json');target=read(b/'result.json');pre=read(d/'preflight.json');base=read(a/'prepared-baseline.json');assert sha(a/'prepared-baseline.json')==first['preconditionSHA256']
assert sha(a/'result.json')=='829fa40d2795d26fe0fce73df938cfb4a097ee87fa55552096260651ed4ac048'
assert sha(b/'result.json')=='f2509eeaacf0dbe89c18ffefcbbf0c681c412d1af5a6c2a659a6dd2ce2d78f41'
assert len(first['steps'])==6 and sum(x['state']=='observed-pass' for x in first['steps'])==3
assert len(target['steps'])==3 and all(x['state']=='observed-pass' for x in target['steps'])
assert first['nativeOperations'] and len(first['nativeOperations'])==3 and len(target['nativeOperations'])==2
assert all(n['state']=='observed-pass' and n['receipt']['actualValueCommitted'] for n in first['nativeOperations']+target['nativeOperations'])
assert [(e['exit']['pid'],e['exit']['code'],e['exit']['signal']) for e in first['exits']+target['exits']]==[(7738,0,None),(12264,0,None),(13575,0,None)]
assert all(not e['rendererErrors'] for e in first['exits']+target['exits'])
data=a/'private-data';db=sqlite3.connect('file:'+str(data/'smartdd.db')+'?mode=ro',uri=True)
db.row_factory=sqlite3.Row
try:
 rows={t:[dict(x) for x in db.execute('SELECT * FROM '+t+' ORDER BY id')] for t in base['db']['tables']}
 counts={t:db.execute('SELECT count(*) FROM '+t).fetchone()[0] for t in base['db']['safety']}
 fk=db.execute('PRAGMA foreign_key_check').fetchall()
finally:db.close()
objects=data/'bot-content'
phy={str(p.relative_to(objects)):sha(p) for p in objects.rglob('*') if p.is_file()}
assert rows==base['db']['tables'];assert phy==base['db']['physical'];assert counts==base['db']['safety'];assert not fk
(d/'post-data-check.json').write_text(json.dumps({'originalBaseline':ref(a/'prepared-baseline.json'),'samePhysicalRoot':str(data),'actualConfigTableRowsExactlyEqual':{t:len(v) for t,v in rows.items()},'actualPhysicalFileSetAndSHAExactlyEqual':True,'actualPhysicalFileHashes':phy,'actualSafetyCountsExactlyEqual':counts,'foreignKeys':[],'noNewStageOrRevision':True},ensure_ascii=False,indent=2)+'\n')
m=r/'DEV18-source-manifest.json';mf=read(m);assert sha(m)==pre['manifest']=='0104587ab91d5a533c4eafab8094e1f2eca94f96597dbc290d2ee7b16f2a9b76'
verified={g:{e['path']:sha(r/'DEV18-source'/e['path']) for e in mf[g]} for g in ['overlay','approvedAssets']}
for g,v in verified.items():
 for e in mf[g]:assert e['sha256']==v[e['path']]
asar=release/'Contents/Resources/app.asar';exe=release/'Contents/MacOS/WillYou';broker=release/'Contents/Resources/native/willyou-files';post=read(r/'DEV18-postbuild.json')
assert sha(asar)==post['packageAsar']==first['asarSHA256']==target['asarSHA256'];assert sha(exe)==post['executable']==first['executableSHA256']==target['executableSHA256'];assert sha(broker)==post['nativeFilesBroker']==first['nativeBrokerSHA256']==target['nativeBrokerSHA256']
(d/'source-postcheck.json').write_text(json.dumps({'manifest':sha(m),'verified':{k:len(v) for k,v in verified.items()},'allExact':True,'paths':verified,'actualAsar':sha(asar),'actualExe':sha(exe),'actualBroker':sha(broker)},ensure_ascii=False,indent=2)+'\n')
nativeActions=[]
# Exact observed AX indices from the native tool interaction transcript. They
# describe the real actions, not generated/replayed event payloads.
for run,ops,indices,raiseUsed in [(a,first['nativeOperations'],[(98,223),(69,235),(82,263)],True),(b,target['nativeOperations'],[(69,235),(82,263)],True)]:
 for op,(control,option) in zip(ops,indices):
  seq=op['sequence'];req=run/f'native-{seq:02d}-ready.json';receipt=run/f'native-{seq:02d}-settled.json'
  assert read(req)==op['request'];assert read(receipt)==op['receipt']
  nativeActions.append({'actualRun':run.name,'pid':op['request']['pid'],'stage':op['stage'],'nativeAXTargetURL':op['request']['sourceTarget']['url'],'privateAppPath':str(release),'requestedNativeControl':op['request']['exactControlLabel'],'nativeControlIndexFromFreshAX':control,'actualMenuOptionIndexFromFreshAX':option,'actualMenuLabel':op['request']['desiredMenuLabel'],'actualOperatorSequence':'getApp exact bundle at ready; Raise only on first native stage per private PID; fresh AX each select click; actual native menu item click; no CUA calls after final click before driver readback; same private PID checked by driver', 'raiseOnFirstStage':raiseUsed and seq==1,'before':op['receipt']['before']['value'],'after':op['receipt']['observedAfter']['value'],'actualCommitted':True,'request':ref(req),'receipt':ref(receipt)})
(d/'native-operator-observation.json').write_text(json.dumps({'boundary':'Observed CUA native AX click actions recorded from this execution; first idle kernel reset did not execute. Actual value verification comes from exact owned PID leased renderer and independent readback. No setValue, clipboard, system permission prompt, external or daily app. No inferred native results.', 'actions':nativeActions},ensure_ascii=False,indent=2)+'\n')
old=Path(pre['oldOriginalRawResult']['path']);assert sha(old)==pre['oldOriginalRawResult']['sha256'];prior=read(old);assert all(e['exit']['code']==0 and e['exit']['signal'] is None for e in prior['exits'])
rootold=old.parent.parent
for rel,h in pre['oldOriginalRawResult']['oldEvidenceSHA256'].items():assert sha(rootold/rel)==h
names=['archive.py','preflight.json','driver-before-final-exe-hash.mjs','B015-explicit-cancel-driver.mjs','B015-readonly-targeted-driver.mjs','node-check.txt','cdp-check.txt','short-tmp.txt','launch.log','run.exit','owned-process-post-check.txt','post-data-check.json','source-postcheck.json','native-operator-observation.json']
raw=[d/n for n in names]
for dir_ in [d/'preflight-red',d/'readonly-replay-prep',a,b]:
 raw.extend(p for p in dir_.iterdir() if p.is_file())
entries=[{'relativePath':str(p.relative_to(d)),'sha256':sha(p),'bytes':p.stat().st_size} for p in sorted(set(raw))]
assert all(not x['relativePath'].startswith(('private-data/','private-home/')) and '..' not in Path(x['relativePath']).parts for x in entries)
wl=d/'evidence-whitelist.json';wl.write_text(json.dumps({'ownedRoot':str(d),'scope':'exact evidence only; excludes private userData/HOME/temp directories; all synthetic test data','entries':entries},ensure_ascii=False,indent=2)+'\n')
oldSource=pre['changedSourceFromDEV17'];assert set(oldSource)=={'src/renderer/features/bots/bots-workspace.test.tsx','src/renderer/features/bots/config-editor.tsx','src/renderer/features/bots/library.tsx','src/renderer/features/bots/project-bots.tsx'}
plist=plistlib.loads((release/'Contents/Info.plist').read_bytes())
coverage={
 'id':'M18-B015','scope':'DEV18 targeted actual explicit Cancel E plus official/historical negative and same physical normal restart. No repeating original unaffected DEV17 no-op/CAS/controlled DB failure/target stale checks.',
 'requiredLayers':'U/I/E','actualAppVersion':{k:plist[k] for k in ['CFBundleIdentifier','CFBundleShortVersionString','CFBundleVersion']},
 'source':{'manifest':ref(m),'head':mf['head'],'all294Exact':ref(d/'source-postcheck.json'),'actualChangedProdPaths':[p for p in oldSource if not p.endswith('.test.tsx')],'oldProofApplicability':'Only three renderer explicit cancellation bindings and one test file diff; previous configuration service/migrations/DB/CAS/B018 stale upgrade/reviewer logic, other paths unchanged, all prior original raw SHA verified. Coordinator owns unique formal ledger.'},
 'package':{'asar':ref(asar),'executable':ref(exe),'nativeBroker':ref(broker),'postbuild':ref(r/'DEV18-postbuild.json')},
 'oldOriginalEvidence':pre['oldOriginalRawResult'],
 'actualNew':{'firstRaw':ref(a/'result.json'),'firstRawCounts':{'pass':3,'fail':3,'skip':0,'exit':1},'firstRawSteps':first['steps'],'targetRaw':ref(b/'result.json'),'targetCounts':{'pass':3,'fail':0,'skip':0,'exit':0},'targetSteps':target['steps'],'nativeRealSelections':nativeActions,'firstLaunches':first['launches'],'firstExits':first['exits'],'targetLaunches':target['launches'],'targetExits':target['exits']},
 'originalRedsRetained':[
 {'red':'B015-official-no-cancel','classification':'driver read-only hit-test mistaken for value observation','raw':'actual selected original template: undefined','proof':'original failure-3.png shows exact disabled original official field, later exact same readonly DOM field observation and hidden Cancel/save passed.'},
 {'red':'B015-template-history-no-cancel','classification':'same read-only disabled value observation driver','raw':'actual immutable original V1 title/description: undefined','proof':'original native exact V1 selected; actual immutable historical template visible; targeted actual native same V1 selection and all exact original read-only values plus hidden Cancel/save passed.'},
 {'red':'B015-member-history-no-cancel','classification':'same read-only disabled value observation driver','raw':'actual immutable original member V1 SOP: undefined','proof':'original native exact V1 selected; targeted actual native same V1 selector, exact old SOP and review none, disabled and hidden Cancel/save passed.'}],
 'actualSummary':'Actual existing custom template V2 original description/roles/SOUL/scope modified using real CDP input and explicitly Cancel clicked. All original config fields, template pointer and V1/V2 history unchanged. Actual member V2 SOP changed and actual native dropdown reviewer B→another active C committed in draft; explicit Cancel restored original B by exact ID and original SOP; member current revision/team revision and V1/V2 historic metadata unchanged. Official and both historical modes read-only original fields verified with native selections, no edit Cancel/save. Real same physical DB restart shows original V2 values and original B. All config DB tables and physical content file set/hash unchanged; zero application/task/run/account populations. No staged objects created.',
 'actualDataPostcheck':ref(d/'post-data-check.json'),'evidenceWhitelist':ref(wl),
 'formalCompleteCandidate':True,'formalBoundary':'B015 current explicit cancel delta all real E predicates now exercised. Old original unaffected no-op/CAS/transaction-failure B015 and B018 prior result applicability recorded, not rerun; coordinator aggregates original U/I and unique ID. Native select receipt only actual local native dropdown, not model or OS/general security permissions. No real accounts/providers.',
 'resourceRelease':'All exactly owned ChildProcess 7738,12264,13575 normal code0 signal=null, rendererErrors=[]; exact ps PID absent; last CUA activity completed before any further tool calls, no getApp on exited bundle. UI released to coordinator, no active listener/PTY/model. No daily App/real accounts/production code/Git/ledger modifications.'
}
(d/'coverage-final.json').write_text(json.dumps(coverage,ensure_ascii=False,indent=2)+'\n')
