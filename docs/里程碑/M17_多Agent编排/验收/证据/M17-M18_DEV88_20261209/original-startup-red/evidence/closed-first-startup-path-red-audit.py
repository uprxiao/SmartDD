from pathlib import Path
import sqlite3,json,hashlib,subprocess,re
p=Path('/private/tmp/willyou-b022-b024-dev87.SxdrM7');e=p/'evidence';dbp=p/'userData/smartdd.db'
dig=lambda f:hashlib.file_digest(f.open('rb'),'sha256').hexdigest()
load=lambda f:json.loads(f.read_text())
prefix=load(e/'actual-result.json');closed=load(e/'independent-closed-audit.json');baseline=load(e/'business-file-baseline.json');red=load(p/'actual-e1/root-result.json')
assert dig(e/'actual-result.json')=='2cd5748e2ef0e19853cde2b26be5ffb08d151ce15df75568173084a0c2fe3ebc' and dig(e/'independent-closed-audit.json')=='5346bd3b301b559796bd06a85abe438fe31eb34e7b765c8c53c643bb173270cb'
assert red['owner']['pid']==98197 and red['nativeHandoffs']==[] and red['actualProviderCalls']==red['actualNativeModelProcesses']==0 and red['normalExit']['code']==0
identity=red['owner'];reader=load(e/'worker-closed.json')
act=json.loads(subprocess.check_output([str(e/'willyou-process-identity'),'98197'],text=True));assert act=={'schema':1,'state':'stopped'}
files=[p/k for k in closed['physical']];phys={}
for x in files:
 st=x.stat();k=str(x.relative_to(p));old=closed['physical'][k]
 assert x.resolve()==x and x.is_file() and not x.is_symlink() and st.st_nlink==1 and str(st.st_ino)==old['ino'] and str(st.st_dev)==old['dev'] and not any(Path(str(x)+v).exists() for v in ('-wal','-shm','-journal'))
 phys[k]={'dev':str(st.st_dev),'ino':str(st.st_ino),'bytes':st.st_size,'sha256':dig(x)}
holder=subprocess.run(['/usr/sbin/lsof','-nP','-t','--',*map(str,files)],text=True,capture_output=True,timeout=5);assert holder.returncode==1 and not holder.stdout.strip() and not holder.stderr.strip()
def norm(x):
 if isinstance(x,bytes):return {'type':'Buffer','data':list(x)}
 if isinstance(x,float) and x.is_integer():return int(x)
 return x
compact=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
sha=lambda x:hashlib.sha256(x.encode()).hexdigest()
db=sqlite3.connect(dbp.as_uri()+'?mode=ro&immutable=1',uri=True);db.row_factory=sqlite3.Row;db.execute('PRAGMA query_only=ON')
q=lambda s:[dict(x) for x in db.execute(s)]
names=[x['name'] for x in q("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
def sig(t):
 assert re.fullmatch('[A-Za-z0-9_]+',t)
 rows=sorted([compact({k:norm(v) for k,v in row.items()}) for row in q('SELECT * FROM "'+t+'"')],key=lambda s:s.encode('utf-16be'))
 return {'count':len(rows),'sha256':sha(compact(rows))}
tables={t:sig(t) for t in names};assert len(tables)==170 and names==sorted(prefix['tables'])
diff={k:{'before':prefix['tables'][k],'after':v} for k,v in tables.items() if prefix['tables'][k]!=v}
assert set(diff)<=set(prefix['starterMetadata']),sorted(set(diff)-set(prefix['starterMetadata']))
rawBusiness={t:q('SELECT * FROM "'+t+'" ORDER BY rowid') for t in ['bot_works','bot_work_confirmations','bot_work_events','bot_requirement_revisions','bot_launch_preparations','bot_work_runs','ai_profiles','ai_run_configs']}
assert all(rawBusiness[t]==prefix['rawBusiness'][t] for t in rawBusiness)
safety={t:q('SELECT count(*) n FROM "'+t+'"')[0]['n'] for t in prefix['safety']};assert safety==prefix['safety'] and not any(safety.values())
catalog={t:q('SELECT * FROM "'+t+'" ORDER BY rowid') for t in prefix['starterMetadata']}
tools=catalog['ai_tools'];assert all(r['login']=='none' for r in tools)
codex=[r for r in tools if r['kind']=='codex'];assert len(codex)==1 and codex[0]['installed']==0
assert len(catalog['business_host_epochs'])==2 and catalog['business_host_epochs'][0]==prefix['rawBusiness']['business_host_epochs'][0] and catalog['business_host_epochs'][1]['owner_pid']==98197 and catalog['business_host_epochs'][1]['owner_started_at']==identity['birth']
assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and q('PRAGMA foreign_key_check')==[]
db.close()
assert all(dig(p/k)==v['sha256'] for k,v in phys.items())
allFiles={}
for folder in [p/'userData/bot-content',p/'userData/bot-methods',p/'userData/bot-work-content',p/'project-p1',p/'project-p2']:
 assert folder.resolve()==folder
 for x in sorted(folder.rglob('*')):
  assert x.resolve()==x and not x.is_symlink()
  if x.is_file():
   st=x.stat();assert st.st_nlink==1;allFiles[str(x.relative_to(p))]={'bytes':st.st_size,'dev':str(st.st_dev),'ino':str(st.st_ino),'sha256':dig(x)}
assert allFiles==baseline and len(allFiles)==142
out={'scope':'Old first actual launch stopped at exact known PATH discovery red, no business UI/native handoff; closed immutable evidence only, never reopen this old root.', 'root':str(p),'actualProcess':identity,'actualNormalExit':red['normalExit'],'actualStoppedState':act,'rootResultSHA':dig(p/'actual-e1/root-result.json'),'originalSeedSHA':dig(e/'actual-result.json'),'originalClosedSHA':dig(e/'independent-closed-audit.json'),'physical':phys,'exactHolder':{'exit':holder.returncode,'stdout':holder.stdout,'stderr':holder.stderr},'sameOriginalInodes':True,'noWalOrShm':True,'all170CanonicalTables':tables,'changedOnlyStartupMetadata':diff,'businessProtectedAllExact':True,'originalAllWorkRevisionAndEventsExact':True,'actualRawOriginalWork':rawBusiness,'all38SafetyRemainZero':safety,'all142OriginalFilesExact':True,'knownNonsecretToolMetadata':tools,'epochRows':catalog['business_host_epochs'],'clockRows':catalog['bot_launch_clock'],'knownRegistryCount':len(catalog['capability_registry']), 'knownInitializationLeaseCount':len(catalog['capability_resource_leases']),'allInitializationLeasesReleased':all(v['state']=='released' for v in catalog['capability_resource_leases']),'closedIntegrityAndForeignKeys':True,'originalNativeHandoffs':red['nativeHandoffs'],'priorError':red['errors']}
(e/'closed-first-startup-path-red-audit.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print('changes',len(diff),'tables',sorted(diff),'all protected exact, safety',len(safety),'files',len(allFiles),'pid',98197)
