from pathlib import Path
import json,collections,hashlib,subprocess,sys,re,os
D=Path(__file__).resolve().parent;R=D.parent;B=R/'DEV17-full-regression';S=B/'source';MF=R/'DEV17-source-manifest.json';M=json.loads(MF.read_bytes());head=M['head']
def sha(p):
 h=hashlib.sha256()
 with p.open('rb') as f:
  for b in iter(lambda:f.read(1<<20),b''):h.update(b)
 return h.hexdigest()
def headbytes(p):
 q=subprocess.run(['git','show',head+':'+p],cwd='/Users/liubu/hx/4.uprxiao/SmartDD',capture_output=True)
 if q.returncode:return None
 return q.stdout
def headsame(p):
 b=headbytes(p);return {'path':p,'headTracked':b is not None,'headSHA256':hashlib.sha256(b).hexdigest() if b else None,'frozenSHA256':sha(S/p) if (S/p).is_file() else None,'sameAsFrozenHead':b is not None and (S/p).is_file() and hashlib.sha256(b).hexdigest()==sha(S/p)}
j=json.loads((B/'vitest.json').read_bytes());raw=re.sub(r'\x1b\[[0-9;]*m','',(B/'output.txt').read_text());lines=raw.splitlines()
fileOnly={'src/renderer/features/files/classification-registry-acceptance.test.ts':'docs/里程碑/M9_文件浏览工作区/调研/证据/m9-viewers-source.json','src/renderer/features/files/code/grammar-coverage.test.ts':'docs/里程碑/M9_文件浏览工作区/调研/证据/m9-viewers-source.json','src/main/core/files/office/pages.test.ts':'docs/里程碑/M9_文件浏览工作区/验收/证据/predev-office/final/rich-edited.pptx','src/main/core/files/office/parser.test.ts':'docs/里程碑/M9_文件浏览工作区/验收/证据/predev-office/final/rich-source.xlsx','src/main/core/files/office/pptx-service.test.ts':'docs/里程碑/M9_文件浏览工作区/验收/证据/predev-office/final/rich-edited.pptx','src/main/core/files/office/service.test.ts':'docs/里程碑/M9_文件浏览工作区/验收/证据/predev-office/final/rich-source.xlsx'}
def firstmsg(a):return '\n'.join(a['failureMessages']).split('\n')[0]
def eno(a):
 m=re.search(r"(?:open|stat|lstat|scandir|readlink|access) ['\"]([^'\"]+)['\"]",firstmsg(a)); assert m,firstmsg(a);return m.group(1).replace(str(S)+'/','')
def rawfail(p):
 xs=[]
 for i,l in enumerate(lines):
  if l.startswith(' FAIL ') and p in l:
   xs.extend(lines[i:i+10])
 return '\n'.join(xs)[:12000]
files=[]; assertions=collections.Counter(); classfiles=collections.defaultdict(set);missing=collections.Counter();hookfiles=collections.Counter();other=[]
for r in j['testResults']:
 if r['status']!='failed':continue
 p=str(Path(r['name']).relative_to(S));f=[x for x in r.get('assertionResults',[]) if x['status']=='failed'];data={'file':p,'testSource':headsame(p),'assertionStatusCounts':dict(collections.Counter(x['status'] for x in r['assertionResults'])),'failedAssertions':[]}
 for a in f:
  first=firstmsg(a)
  if 'ENOENT' in first:
   path=eno(a);missing[path]+=1;group='M9_OMITTED_TRACKED_FIXTURE';reason='Frozen source fixture path missing, check exact HEAD original.'
  elif 'Command failed: python3' in first:
   path=None;group='ENV_PYTHON_DEPENDENCY_MISSING';reason='pymysql missing' if 'pymysql' in '\n'.join(a['failureMessages']) else 'psycopg2 missing'
  elif 'STACK_TRACE_ERROR' in first:
   path=None
   if p=='src/main/quit-flow.test.ts':
    group='M17_AFFECTED_STALE_TEST_CONTEXT';reason='Raw confirmed teardown ReferenceError botDrafts is not defined; old AST fixture misses new production bindings botDrafts/botHostRuntime/botGroupConversations; dialog.showErrorBox absent on caught error; timeout and 1 unhandled rejection are causally same fixture defect, not proved production failure.'
   else:
    group='TIMEOUT_5000_PENDING_EXACT_REPLAY';reason='Raw original runner confirms 5000ms Test timed out; no business assertion underlying; exact replay needed (current local binding EPERM blocks two ZenTao ones).'
  else:raise Exception(first)
  assertions[group]+=1;classfiles[group].add(p)
  data['failedAssertions'].append({'name':a['fullName'],'category':group,'reason':reason,'missingPath':path,'duration':a.get('duration'),'messages':a['failureMessages']})
 if not f:
  if p in fileOnly:
   group='M9_OMITTED_TRACKED_FIXTURE_FILE_HOOK';path=fileOnly[p];hookfiles[path]+=1;reason='Raw actual suite import/beforeAll failure due missing exact fixture, not deliberate skip; contained tests may be marked skipped.'
  else:
   assert p=='src/renderer/features/files/pdf/wheel-prototype.test.tsx';group='ENV_VITE_SHARED_REALPATH_DENY';path=None;reason='Actual module exists at shared node_modules realpath outside frozen private root; raw Vite Denied ID during module load, no assertion executed.'
  classfiles[group].add(p);data['fileOnlyFailure']={'category':group,'reason':reason,'path':path,'message':r.get('message'),'rawOriginal':rawfail(p)}
 elif any(x['category']!='M9_OMITTED_TRACKED_FIXTURE' for x in data['failedAssertions']):data['rawOriginal']=rawfail(p)
 files.append(data)
assert len(files)==55 and sum(assertions.values())==367
paths=[]
for p in sorted(missing.keys()|hookfiles.keys()):
 b=headbytes(p);assert b is not None and not (S/p).exists();paths.append({'path':p,'failedAssertions':missing[p],'failedFileHooksOrImports':hookfiles[p],'presentInBroadFreeze':False,'exactTrackedHead':True,'headSHA256':hashlib.sha256(b).hexdigest(),'bytes':len(b)})
rootChanged=[]
for x in M['overlay']:
 p=x['path']
 if p.startswith(('src/main/core/applications/','src/main/core/capabilities/','src/main/index.ts','src/main/quit-flow','src/main/db','src/main/core/files/','src/renderer/features/files/','src/shared/application')):
  h=headsame(p)
  if not h['sameAsFrozenHead']:rootChanged.append(h)
# Actual file categories: JSON passed status includes all-skipped files;
# terminal reporter prints independent file counts.
fullCounts={'files':874,'failedFiles':55,'passedFiles':666,'allSkippedFiles':153,'tests':9074,'passedTests':7625,'failedTests':367,'skippedTests':1082,'unhandledErrors':1}
assert 'Test Files  55 failed | 666 passed | 153 skipped (874)' in raw
assert 'Tests  367 failed | 7625 passed | 1082 skipped (9074)' in raw
botFiles=[];counts=collections.Counter()
for r in j['testResults']:
 p=str(Path(r['name']).relative_to(S))
 if p.startswith(('src/main/core/bots/','src/renderer/features/bots/','src/shared/bot-')):
  c=collections.Counter(x['status'] for x in r['assertionResults']);counts.update(c);botFiles.append({'path':p,'assertions':dict(c),'fileStatus':r['status']})
fixtureInput=json.loads((B/'input-manifest.json').read_bytes())['originalTrackedRegressionFixtures'];assert len(fixtureInput)==9
for q in fixtureInput:assert sha(S/q['path'])==q['sha256']
pdf=Path('/Users/liubu/hx/4.uprxiao/SmartDD/node_modules/.pnpm/pdfjs-dist@5.4.296/node_modules/pdfjs-dist/build/pdf.worker.min.mjs')
unhandled='\n'.join(lines[3199:3230]) if len(lines)>3230 else 'see output'
report={'scope':'Read-only audit actual DEV17 broad original, no new passes by classification','frozenManifestSHA':sha(MF),'head':head,'original':{'json':str(B/'vitest.json'),'sha256':sha(B/'vitest.json'),'output':str(B/'output.txt'),'outputSHA256':sha(B/'output.txt'),'counts':fullCounts,'jsonCounts':{k:j.get(k) for k in ['numTotalTestSuites','numFailedTestSuites','numPassedTestSuites','numTotalTests','numPassedTests','numFailedTests','numPendingTests']},'terminalSummary':raw[-450:]},'classificationByFailedAssertion':dict(assertions),'classificationByFiles':{g:len(s) for g,s in classfiles.items()},'missingM9Fixtures':paths,'historical9M13AlreadyRestoredInBroad':fixtureInput,'pdfDependency':{'path':str(pdf),'exists':pdf.is_file(),'sha256':sha(pdf),'sourceBoundary':'actual external shared node_modules realpath; Vite denial, not absent module or product output'},'unhandledError':{'source':'same quit-flow stale fixture','raw':unhandled},'affectedProductionChangesComparedToFrozenHEAD':rootChanged,'botDirectFiles':botFiles,'botDirectAssertionCounts':dict(counts),'failedFiles':files}
out=D/'evidence'/'broad-classification-initial.json';out.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print('initial report',sha(out),'assertions',assertions,'classes files',{k:len(v) for k,v in classfiles.items()},'direct bots counts',counts)
