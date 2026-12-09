from pathlib import Path
import subprocess,json,sqlite3,hashlib,re,datetime
p=Path('/private/tmp/willyou-b022-b024-dev87.SxdrM7');e=p/'evidence';dbp=p/'userData/smartdd.db'
assert p.resolve()==p and dbp.resolve()==dbp
load=lambda f:json.loads(f.read_text())
dig=lambda f:hashlib.file_digest(f.open('rb'),'sha256').hexdigest()
d=load(e/'actual-result.json');c=load(e/'worker-closed.json');assert d['passed'] and c['dbClosed'] and c['gateReleased'] and d['owner']==c['owner']
identity=d['processIdentity'];native=json.loads(subprocess.check_output([str(e/'willyou-process-identity'),str(identity['pid'])],text=True))
assert native=={'schema':1,'state':'stopped'}
files=[p/'userData'/n for n in ('smartdd.db','.business-host-owner.sqlite','.database-access.sqlite')]
def fact(x):
 s=x.stat();assert x.resolve()==x and x.is_file() and not x.is_symlink() and s.st_nlink==1
 return {'dev':str(s.st_dev),'ino':str(s.st_ino),'bytes':s.st_size,'sha256':dig(x)}
for x in files:assert not any(Path(str(x)+s).exists() for s in ('-wal','-shm','-journal'))
physical={str(x.relative_to(p)):fact(x) for x in files}
holder=subprocess.run(['/usr/sbin/lsof','-nP','-t','--',*map(str,files)],text=True,capture_output=True,timeout=5);assert holder.returncode==1 and not holder.stdout.strip() and not holder.stderr.strip()
assert physical['userData/smartdd.db']['ino']==d['db']['ino'] and physical['userData/.business-host-owner.sqlite']['ino']==d['gate']['ino']
compact=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
sha=lambda x:hashlib.sha256(x.encode()).hexdigest()
def norm(x):
 if isinstance(x,bytes):return {'type':'Buffer','data':list(x)}
 if isinstance(x,float) and x.is_integer():return int(x)
 return x
db=sqlite3.connect(dbp.as_uri()+'?mode=ro&immutable=1',uri=True);db.row_factory=sqlite3.Row;db.execute('PRAGMA query_only=ON')
q=lambda s:[dict(x) for x in db.execute(s)]
names=[x['name'] for x in q("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
def sig(t):
 assert re.fullmatch('[A-Za-z0-9_]+',t)
 rows=sorted([compact({k:norm(v) for k,v in row.items()}) for row in q('SELECT * FROM "'+t+'"')],key=lambda s:s.encode('utf-16be'))
 return {'count':len(rows),'sha256':sha(compact(rows))}
tables={t:sig(t) for t in names};assert len(names)==170 and tables==d['tables']
safety={k:q('SELECT count(*) n FROM "'+k+'"')[0]['n'] for k in d['safety']};assert safety==d['safety'] and all(n==0 for n in safety.values())
rawBusiness={t:q('SELECT * FROM "'+t+'" ORDER BY rowid') for t in d['rawBusiness']};assert rawBusiness==d['rawBusiness']
assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and q('PRAGMA foreign_key_check')==[]
catalog={t:q('SELECT * FROM "'+t+'" ORDER BY rowid') for t in d['rawStartup']};assert catalog==d['rawStartup']
db.close();assert all(fact(x)==physical[str(x.relative_to(p))] for x in files)
assert not list((p/'home').iterdir())
profiles=rawBusiness['ai_profiles'];configs=rawBusiness['ai_run_configs'];tools=rawBusiness['ai_tools']
assert len(profiles)==len(configs)==len(tools)==1 and profiles[0]['id']=='profile-local' and profiles[0]['is_default']==0 and profiles[0]['executable'] in (None,'') and json.loads(profiles[0]['env'])==[] and json.loads(profiles[0]['args'])==[] and tools[0]['login']=='none' and tools[0]['installed']==0 and configs[0]['logged_out']==1 and configs[0]['home_visible']==0
allFiles={}
for folder in [p/'userData/bot-content',p/'userData/bot-methods',p/'userData/bot-work-content',p/'project-p1',p/'project-p2']:
 assert folder.resolve()==folder
 for x in sorted(folder.rglob('*')):
  assert x.resolve()==x and not x.is_symlink()
  if x.is_file():allFiles[str(x.relative_to(p))]=fact(x)
# Ensure each original requirement and attachment exact content SHA exists only
# among our immutable owned materialized objects, not some daily resource.
refs=[]
for case in ('B022','B024','control'):
 for rev in d[case]['history']:
  for ref in [rev['content'],*[v['content'] for v in rev['attachments']]]:
   matches=[k for k,v in allFiles.items() if k.startswith('userData/bot-work-content/') and v['sha256']==ref['digest'] and v['bytes']==ref['bytes']]
   assert len(matches)==1,(case,ref,matches)
   refs.append({'case':case,'revisionId':rev['id'],'ref':ref,'file':matches[0]})
m=load(e/'DEV87-source-manifest.json');paths=m['overlay']+m['approvedAssets'];assert len(paths)==363 and all(dig(p/'source'/v['path'])==v['sha256'] for v in paths)
report={'passed':True,'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'root':str(p),'sourceManifestSHA':dig(e/'DEV87-source-manifest.json'),'sourcePathsVerified':363,'nativeIdentityHelperSHA':dig(e/'willyou-process-identity'),'worker':identity,'physicalProcessState':native,'physical':physical,'lsof':{'exit':holder.returncode,'stdout':holder.stdout,'stderr':holder.stderr},'noWalOrShm':True,'closedIntegrityAndForeignKey':True,'wholeCanonicalTables':tables,'safety':safety,'noCredentials':True,'homeEmpty':True,'immutableFileCount':len(allFiles),'requirementAndAttachmentFiles':refs,'originalBusinessRows':rawBusiness,'startupCatalogMetadata':catalog}
(e/'business-file-baseline.json').write_text(json.dumps(allFiles,ensure_ascii=False,indent=2)+'\n')
(e/'independent-closed-audit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print('closed',len(names),'tables',len(safety),'zero safety',len(allFiles),'files',len(refs),'exact requirement/attachment refs',physical['userData/smartdd.db']['sha256'])
