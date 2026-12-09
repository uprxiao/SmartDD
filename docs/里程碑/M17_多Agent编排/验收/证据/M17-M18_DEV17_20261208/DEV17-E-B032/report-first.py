import json,hashlib,sqlite3
from pathlib import Path
r=Path('/private/tmp/willyou-bot-development.g3HVpS');d=r/'DEV17-E-B032';run=d/'B032-B033-run-1'
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
read=lambda p:json.loads(Path(p).read_text())
o=read(run/'result.json');f=read(d/'prepared.json');pre=read(d/'preflight.json')
paths=list(pre['sourceHistory'])+['src/main/core/bots/document-links.ts','src/main/core/files/roots.ts','src/main/rpc.ts','src/renderer/features/bots/document-markdown.tsx','src/renderer/features/bots/work-group.tsx','src/renderer/features/bots/group-messages.tsx','src/shared/files.ts']
source_history={rel:{tag:sha(r/tag/rel) if (r/tag/rel).is_file() else None for tag in ('DEV09-source','DEV10-source','DEV11-source','DEV12-source','DEV17-source')} for rel in paths}
db=sqlite3.connect('file:'+str(d/'files-data/smartdd.db')+'?mode=ro',uri=True)
try:
 after={k:db.execute('SELECT count(*) FROM '+k).fetchone()[0] for k in f['counts']}
 foreign_keys=db.execute('PRAGMA foreign_key_check').fetchall()
finally:db.close()
physical={str(p):sha(p) for root in [f['rootA'],f['rootB'],f['rootC'],f['rootD']] for p in Path(root).rglob('*') if p.is_file()}
assert physical==f['physicalFileHashes'] and after==f['counts'] and not foreign_keys
assert sha(r/'DEV17-source-manifest.json')==pre['manifest']
asar=r/'DEV17-release/mac-arm64/WillYou.app/Contents/Resources/app.asar'
broker=r/'DEV17-release/mac-arm64/WillYou.app/Contents/Resources/native/willyou-files'
assert sha(asar)==pre['asar'] and sha(broker)==pre['broker']
assert [(e['exit']['pid'],e['exit']['code'],e['exit']['signal']) for e in o['exits']]==[(66344,0,None),(68710,0,None)]
old_paths=[r/p for p in ['DEV09-B-formal/evidence/B031-B046-coverage.json','DEV09-B-formal/evidence/B032-real-tree-shared-component.json','DEV09-B-formal/evidence/B033-real-source-roots-file.json','DEV09-B-formal/evidence/B033-confirmation-link-ui-observation.json','DEV10-B-replay/evidence/DEV10-B-replay-coverage.json','DEV10-B-replay/evidence/B033-exact-host-link-ui-files-dev10.json','DEV10-B-replay/evidence/B033-group-message-and-history-dev10.json','DEV10-B-replay/evidence/B033-real-source-roots-file.json','DEV11-B-replay/evidence/DEV11-B-replay-coverage.json','DEV12-B-replay/evidence/DEV12-B-replay-coverage.json',*pre['priorRealEProofSHA'].keys()]]
old_hashes={str(p):sha(p) for p in old_paths if p.is_file()}
for p,h in pre['priorRealEProofSHA'].items():assert old_hashes.get(str(r/p))==h,(p,old_hashes.get(str(r/p)),h)
raw=[p for p in run.iterdir() if p.is_file()]
raw+=list(p for dir_ in [d/'driver-preflight-red',d/'fixture-preflight-red',d/'replay-prep'] for p in dir_.rglob('*') if p.is_file() and not any(x in p.relative_to(d).parts for x in ['node_modules','tmp','home','cache','config']))
raw += [d/n for n in ['B032-B033-driver.mjs','B032-targeted-replay-driver.mjs','fixture-result.json','fixture-output.txt','fixture.exit','preflight.json','prepared.json','node-check.txt','cdp-check.txt','launch.log','run.exit','owned-process-post-check.txt','report-first.py']]
raw += [d/'fixture-source/src/main/core/bots/formal-b032-e-private.test.ts']
raw_hashes={str(p.relative_to(d)):sha(p) for p in raw if p.is_file()}
step=lambda prefix,keys:[{k:x.get(k) for k in keys} for x in o['steps'] if x['id'].startswith(prefix)]
coverage={
 'scope':'DEV17 packaged actual B032/B033 local E first run only; all original red preserved, targeted replay prepared not started.',
 'sourceManifestSHA256':pre['manifest'],'packageAsarSHA256':pre['asar'],'nativeBrokerSHA256':pre['broker'],'manifestEntries':pre['counts'],
 'contractSHA256':sha('/Users/liubu/hx/4.uprxiao/SmartDD/docs/里程碑/M18_Bots数字员工/验收/测试用例.md'),
 'productionSourceHistory':source_history,'priorEvidenceSHA256':old_hashes,
 'preflight':{'fixturePass':1,'fixtureFail':0,'fixtureInitialSyntaxFailurePreserved':True,'driverInitialSyntaxAndCheckerWrongPathPreserved':True,'finalNodeCheck':0,'cdpStaticLiteralCount':42,'cdpStaticFailures':0,'nodeAndDynamicExpressionsActuallyExecuted':'raw result; static preflight is not proof'},
 'actualRealAppRun':{'steps':20,'pass':17,'fail':3,'skip':0,'runnerExit':1,'launchIdentities':o['launches'],'exitReceipt':o['exits'],'postPsExactPidsAbsent':True,'path':'B032-B033-run-1/result.json','sha256':sha(run/'result.json')},
 'actualPhysical':{'fileCountBeforeAndAfter':len(physical),'physicalFileSetAndHashesEqual':True,'countsBefore':f['counts'],'countsAfter':after,'foreignKeyCheck':foreign_keys,'scopeRoots':{x:f['root'+x] for x in 'ABCD'}},
 'cases':[
 {'id':'M18-B032','required':'U/I/E','prior':'DEV09 real FileService+native+SQLite shared WorkspaceTree component source/ARIA/root lease test; DEV12 actual four size/theme pairs plus interactions. All old red preserved.',
  'actual':'Four actual DEV17 1440/980 light/dark ordinary-task and bot-group same-root seven nodes + root computed style, indent, arrows/icons/selection/font/spacing/border/geometry and screenshots exactly equal. Both actual modes tooltip, ArrowDown, filter, nested collapse/reopen, same-name alternate root physical content, right-click exact terminal-reference with actual file hash; ordinary draft insertion not sent, group no eligible target message/disabled and clear. Both actual horizontal wheel long-name scroll/restore. Ordinary captured Chromium terminal-file payload onto directory does not move/change file; group trusted cancelled dragstart without target keeps files unchanged. Both actual pinned 3 tab reorder via captured Chromium file-tab MIME; exact persisted ordered routes; root folding, drag resize 250→295, collapse+restore. Both restart tab order, pinned status and source route compared successfully before subsequent raw-width assertion failed.',
  'actualSteps':step('B032',['id','state','message']),
  'failures':[{'original':'B032-task-tree-drag','class':'automation occlusion safety stop','observed':'Actual drag control occluded at electron-drag point function; failure-8.png shows directory path tooltip still overlaying file source after preceding actual directory drop. Negative captured payload preserved; positive composer drag not executed; original menu insertion separately proven.'},{'original':'B032-task-restart','class':'driver assertion misunderstood existing display clamp','observed':'Actual aria-valuenow 200 vs raw persisted 123.125 rounded 123 after UI gesture approaching <100; workspace-panel.tsx:112 clamps displayed value using Math.max(Math.min(200,width*.6),Math.min(store.treeWidth||250,width*.6)). Prior saved preference and actual root/tab state were not rewritten. Original red kept.'},{'original':'B032-group-restart','class':'same exact driver assertion mismatch','observed':'200 vs 123 and same persisted route order/pinned comparisons before failing; actual normal exits 0.'}],
  'remaining':'Repeat original positive actual ordinary file→composer drag after explicit actual pointer away/dismiss tooltip; replay exact raw saved treeWidth + clamped render geometry + nested expand and exact tab order after normal restart (driver prepared, not executed); external app/OS clipboard/actual native Save As were not invoked, menu available only. Group manual PTY target not registered in current production; actual safe lack-target negative is not positive group-terminal drop. No system clipboard, physical OS drag or external app claims.',
  'formalComplete':False},
 {'id':'M18-B033','required':'I/E','prior':'DEV09 initial UI missing link red → DEV10 actual confirmation link to production BotDocumentLinks/SQLite/FileService/native roots, actual ordinary task cwd exact, two projects and separate physical child directory under ready git-workspace metadata exact root leases; DEV11a real two project confirmation-link E; subsequent renderer parser repair and source history recorded.',
  'actual':'DEV17 actual confirm-card links P1 A, P2 C, separate already-existing ordinary Task D launch snapshot: active tab correct absolute path, visible unique original marker, exact persisted source kind/sourceId/path/relativePath and disk hash all pass. Close exact D tab, reopen from same original confirmation link, same D bytes/hash/route. Missing original D file explicit ENOENT from actual botLinks.resolve, no mutated route or new Task/Run. No model/provider, zero task dispatch. Independent D is actual task cwd; original ready worktree metadata fixture only in prior I, not claimed native Git worktree lifecycle or active Bot child handoff.',
  'actualSteps':step('B033',['id','state','message','details']),
  'remaining':'Formal original C1/C2 distinct physical project/task source roots and exact original links covered with prior I lease path; no requirement to invoke model or Git native lifecycle for this file-view E. Coordinator may count B033 after checking prior root-lease I applicability; actual Git worktree creation/active child link E is not claimed.',
  'formalCompleteCandidate':True,'formalComplete':False,'reasonFormalCount':'Coordinator owns unique formal ledger and remaining interpretation of original Git workspace boundary.'}
 ],
 'rawEvidenceSHA256':raw_hashes,
 'release':'Both exact own ChildProcesses code0, signal=null; identity checked before input, no rendererErrors; exact authorized ps after release returned code1 for both (absent). Runner exit1 for raw assertion errors only; no window/listener/terminal/provider held, root authorized UI again. No public code/Git/ledger modifications.',
 'noUnapprovedActions':['No daily application/account','No external network or model','No system foreground input','No native clipboard or external app','No direct store/DOM/business RPC mutation for test actions','No database access gate copy or rewrite']
}
(d/'coverage-first.json').write_text(json.dumps(coverage,ensure_ascii=False,indent=2)+'\n')
