from pathlib import Path
import json,hashlib,sqlite3,plistlib
r=Path('/private/tmp/willyou-bot-development.g3HVpS');d=r/'DEV20-E-B034-A081-B';run=d/'B034-DEV20-real-replay-1';old=r/'DEV19b-E-B034-A081-B';initial=old/'B034-sealed-attachment-real-1';rel=r/'DEV20-release/mac-arm64/WillYou.app'
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest();read=lambda p:json.loads(Path(p).read_text());ref=lambda p:{'path':str(p),'sha256':sha(p)}
f=run/'result.json';o=read(f);base=read(initial/'prepared-baseline.json');pre=read(d/'preflight.json')
assert sha(f)=='eda971262022c5cddddd9b5c91b7ee5926839d96291d1421252cafee6d130b09'
assert len(o['steps'])==11 and all(s['state']=='observed-pass' for s in o['steps']);assert not o.get('fatal') and not o['fullRendererExceptions'] and not o['fullRendererConsole']
assert o['exits'][0]['exit']=={'pid':59170,'code':0,'signal':None} and not o['exits'][0]['rendererErrors'];assert (d/'run.exit').read_text().strip()=='0'
assert all(sha(old/path)==h for path,h in pre['oldRawProofs'].items())
assert len(o['controlledIoFaults'])==3 and all(x['state']=='passed' and x['restoredExact'] for x in o['controlledIoFaults'])
assert len(o['observations'])==9 and len({x['observed']['actualBuffers'][0]['file']['ref']['id'] for x in o['observations']})==9 and len({x['observed']['actualBuffers'][0]['file']['ref']['lease'] for x in o['observations']})==9
assert len(o['readDiagnostics'])==20 and sum(x.get('denied') is True for x in o['readDiagnostics'])==11
data=initial/'private-data';db=sqlite3.connect('file:'+str(data/'smartdd.db')+'?mode=ro',uri=True);db.row_factory=sqlite3.Row
try:
 rows={t:[dict(x) for x in db.execute('SELECT * FROM '+t+' ORDER BY id')] for t in base['db']}
 counts={t:db.execute('SELECT count(*) FROM '+t).fetchone()[0] for t in base['safety']}
 foreign=db.execute('PRAGMA foreign_key_check').fetchall()
finally:db.close()
content=data/'bot-work-content';phy={str(x.relative_to(content)):sha(x) for x in content.rglob('*') if x.is_file()}
live={str(x):sha(x) for p in [Path(o['fixture']['p1']['root']),Path(o['fixture']['p2']['root'])] for x in p.rglob('*') if x.is_file()}
assert rows==base['db'] and phy==base['workBytes'] and live==base['rootFiles'] and counts==base['safety'] and not foreign and not list((run/'owned-fault-backups').iterdir())
(d/'post-data-check.json').write_text(json.dumps({'sameOriginalPhysicalRoot':str(data),'baseline':ref(initial/'prepared-baseline.json'),'actualAllOriginalRowsIdentical':{t:len(x) for t,x in rows.items()},'rootFilePathsAndHashesExact':live,'workObjectRelativePathsAndHashesExact':phy,'safetyCounts':counts,'foreignKeyCheck':[],'controlledFaultOriginalBytesRestored':True,'controlledFaultMetadataBoundary':'mtime/ctime intentionally affected by controlled IO; no claim timestamp identity unchanged. Original bytes/path and entire DB row/state remain exact. Backup directory empty after explicit guarded restore.'},ensure_ascii=False,indent=2)+'\n')
m=r/'DEV20-source-manifest.json';mf=read(m);assert sha(m)=='a068a774f5927d93e6000ed57c58688b3669134d9edf26c6f45b812af3874428';checked={}
for g in ['overlay','approvedAssets']:
 checked[g]={}
 for e in mf[g]:
  p=r/'DEV20-source'/e['path'];h=sha(p);assert h==e['sha256'];checked[g][e['path']]=h
targets={'asar':rel/'Contents/Resources/app.asar','exe':rel/'Contents/MacOS/WillYou','nativeFiles':rel/'Contents/Resources/native/willyou-files','processIdentity':rel/'Contents/Resources/native/willyou-process-identity'}
assert [sha(p) for p in targets.values()]==['1ca81b24a16279a5cefc0333be87bf17c16d91224bca516144b896a26e669574','41af8a6383933f2dc1e823a7284ade134817ec6733c649b0ca2640593d12db0c','870f4b99452aefa99a16ada9a5d28fc48b24a5b8b659b33fd7ff8a5270725ba3','5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080']
(d/'source-postcheck.json').write_text(json.dumps({'manifest':sha(m),'pathsChecked':{k:len(v) for k,v in checked.items()},'allExact':True,'hashes':checked,'actualPackage':{k:ref(v) for k,v in targets.items()}},ensure_ascii=False,indent=2)+'\n')
ready=read(run/'native-01-ready.json');settled=read(run/'native-01-settled.json');assert settled['actualValueCommitted'] and settled['observedAfter']['value']==o['fixture']['A1']['revisionId']
(d/'native-operator-observation.json').write_text(json.dumps({'scope':'Exact actual current PID/private URL and AX native control; one real menu selection, no setValue/no direct DOM or programmatic business mutation. First inactive kernel call not executed; getApp bound exact active private bundle, Raise only once, actual AX control 91, fresh actual menu item 285, click, CUA activity ended; readback from own renderer. No CUA call after actual final click.','pid':59170,'url':ready['sourceTarget']['url'],'control':'需求修订','observedAXControlIndex':91,'observedAXMenuItemIndex':285,'desiredLabel':'V1','before':ready['before'],'after':settled['observedAfter'],'actual':True,'ready':ref(run/'native-01-ready.json'),'settled':ref(run/'native-01-settled.json')},ensure_ascii=False,indent=2)+'\n')
# Explicit owned raw whitelist, not DB/HOME or copies of previous private raw.
raw=[p for p in d.iterdir() if p.is_file() and p.name not in ['coverage-final.json','coverage-final.md','evidence-whitelist.json']]
raw.extend(x for x in run.iterdir() if x.is_file())
wl=d/'evidence-whitelist.json';wl.write_text(json.dumps({'root':str(d),'entries':[{'relativePath':str(p.relative_to(d)),'sha256':sha(p),'bytes':p.stat().st_size} for p in sorted(set(raw))],'scope':'raw files, no userData/HOME, no fault backups; earlier red preserved in separate prior whitelist'},ensure_ascii=False,indent=2)+'\n')
plist=plistlib.loads((rel/'Contents/Info.plist').read_bytes())
steps=o['steps']
case='M18-B034 sealed requirement attachment part and M17-A081 actual scope/path/lease part'
coverage={'scope':case,'requiredLayersOriginal':{'M18-B034':'U/I/E','M17-A081':'I/E/S'},'actualAppVersion':{k:plist[k] for k in ['CFBundleIdentifier','CFBundleShortVersionString','CFBundleVersion']},
 'source':{'manifest':ref(m),'all309Exact':ref(d/'source-postcheck.json'),'actualProductionDelta':pre['actualSourceDiff']},'actualPackage':{k:ref(v) for k,v in targets.items()}|{'postbuild':ref(r/'DEV20-postbuild.json')},
 'previousDEV19bRed':{'coverage':ref(old/'coverage-red.json'),'rawWhitelist':ref(old/'evidence-whitelist-red.json'),'originalThreeRawPreserved':pre['oldRawProofs'],'failure':'Actual structured-clone synchronous error (An object could not be cloned.) -> React passive effect blank; detailed old actual stack and same screenshot retained. New actual App all renderer exceptions/console errors absent.'},
 'actualExecution':{'result':ref(f),'pass':11,'fail':0,'skip':0,'runnerExit':0,'steps':steps,'nativeSelections':o['nativeOperations'],'actualUIModelObservations':o['observations'],'verifiedReadOnlyDiagnosticReceipts':o['readDiagnostics'],'controlledPrivateFaults':o['controlledIoFaults'],'fullRendererEvents':ref(run/'full-renderer-events.json'),'actualLaunch':o['launches'],'actualExit':o['exits']},
 'originalCriteriaEvidence':[
 {'step':'V2/V1 actual open','actual':'P1 live same-name file third SHA from ordinary actual file UI; current confirmed V2 attachment exact source label, original FileBuffer/actual immutable source SHA and private UI ref; user-visible real native historical dropdown selection V1, actual attachment click same name distinct V1 bytes/label and ref. V2 ref denied after switch; V1 same click again produces new actual UI ref.id, lease, instance.'},
 {'step':'Read-only edit/save','actual':'Actual CodeMirror focused within attachment content, contenteditable=false/aria-readonly=true; CDP Input.insertText and page-level Save key attempted. Actual original document model/byte hash/DB unchanged, no Save control.'},
 {'step':'Old grant invalidation after exact source identity loss','actual':'Controlled physical same-byte replacement (new inode) and missing path both deny actual previously open UI ref. Even after restoring original physical file, before any UI re-open the exact old grant remains UNTRUSTED; actual fresh same-version click gives new ref and original exact file bytes. Different-byte tamper triggers actual original file ref rejection and UI attempt shows Bot 内容对象摘要不符 / 重新读取, no live-root fallback. Restore exact bytes, previous ref still fails, fresh UI works. Explicit private fault only, all restored.'},
 {'step':'Scope isolation and legal return','actual':'Real UI click from P1 Work A to P1 other Work B, previous preview+tab absent and old exact ref rejected, other Work own same name exact hash. Actual P2 switch similarly old no view/grant; P2 own exact same-name attachment. Return P1 Work A current V2, no foreign previously visible attachment, exact original current file bytes and new ref. No execution Run, tasks, providers, external invocation.'}],
 'dataProof':ref(d/'post-data-check.json'),'nativeActualOperator':ref(d/'native-operator-observation.json'),'evidenceWhitelist':ref(wl),
 'formalComplete':False,'remainingOriginal':['M18-B034 historical exact Artifact Git Diff/file-difference positive still separate; this actual proof is confirmed requirement sealed attachments, not a real completed artifact/diff','M17-A081 original overall I/E/S still includes actual authority retirement/operating-system permission layer and historical artifact/file-difference scope where specified. Actual native file proof and grant revocation for source identity loss verified; no OS ACL/system permission change claimed.'],'resourceRelease':'Exactly owned PID59170 normal code0 signal=null, rendererErrors=[], exact ps absent. Shared UI already released, normal final CUA activity completed. Prior three PIDs 48482/49529/51651 separately absent (two old clone-crash normal timeout fallbacks retained). No project public source/Git/ledger or daily account/network/model operations.'}
(d/'coverage-final.json').write_text(json.dumps(coverage,ensure_ascii=False,indent=2)+'\n')
