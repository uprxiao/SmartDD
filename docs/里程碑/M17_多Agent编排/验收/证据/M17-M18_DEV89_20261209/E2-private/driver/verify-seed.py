from pathlib import Path
import sys,json,sqlite3,hashlib,subprocess
p=Path(sys.argv[1]);u=p/'userData';d=u/'smartdd.db';seed=json.loads((p/'evidence/actual-seed.json').read_text());h=lambda b:hashlib.sha256(b).hexdigest();sha=lambda f:hashlib.file_digest(f.open('rb'),'sha256').hexdigest()
assert p.resolve()==p and seed['root']==str(p) and seed['sourceManifestSHA']=='581abaa461b219bffcc139e7cf57ae3e64af7bf68a4488c67a5e43ab13c6eb95'
gates=[u/s for s in ('smartdd.db','.business-host-owner.sqlite','.database-access.sqlite')];assert all(f.is_file() and f.resolve()==f and f.stat().st_nlink==1 for f in gates)
assert all(not Path(str(f)+s).exists() for f in gates for s in ('-wal','-shm','-journal'))
def call(args):
 r=subprocess.run(args,encoding='utf-8',errors='replace',capture_output=True,timeout=12);return {'code':r.returncode,'stdout':r.stdout,'stderr':r.stderr}
hold=call(['/usr/sbin/lsof','-nP','-t','--',*map(str,gates)]);assert hold['code']==1 and not hold['stdout'] and not hold['stderr']
ports=call(['/usr/sbin/lsof','-nP','-iTCP:3425','-sTCP:LISTEN']);assert ports['code']==1 and not ports['stdout'] and not ports['stderr']
worker=json.loads((p/'evidence/worker-closed.json').read_text());pid=worker['processIdentity']['pid'];ps=call(['/bin/ps','-p',str(pid),'-o','pid=,stat=']);assert ps['code']==1 and not ps['stdout'].strip()
before=sha(d);c=sqlite3.connect(d.as_uri()+'?mode=ro&immutable=1',uri=True);c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON')
q=lambda sql:[dict(r) for r in c.execute(sql)]
compact=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
def norm(v):
 if isinstance(v,bytes):return {'type':'Buffer','data':list(v)}
 if isinstance(v,float) and v.is_integer():return int(v)
 return v
def signature(t):
 rows=sorted([compact({k:norm(x) for k,x in r.items()}) for r in q('SELECT * FROM "'+t+'"')],key=lambda x:x.encode('utf-16be'));return {'count':len(rows),'sha256':h(compact(rows).encode())}
names=[r['name'] for r in q("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")];assert len(names)==170
allTables={t:signature(t) for t in names};assert allTables==seed['allTables'],[k for k in names if allTables[k]!=seed['allTables'][k]]
assert q('pragma integrity_check')==[{'integrity_check':'ok'}] and not q('pragma foreign_key_check')
safety={k:q('SELECT count(*) n FROM "'+k+'"')[0]['n'] for k in seed['counts']};assert safety==seed['counts'] and not any(safety.values())
prov=q('SELECT id,preset,secret_ref FROM ai_providers');assert len(prov)==1 and prov[0]['id']==seed['provider']['id'] and prov[0]['secret_ref'] is None
c.close();assert sha(d)==before and not list((p/'home').iterdir())
files=[]
for f in sorted(x for x in u.rglob('*') if x.is_file() and x not in gates):
 assert f.resolve()==f and f.stat().st_nlink==1
 st=f.stat();files.append({'path':f.relative_to(u).as_posix(),'dev':str(st.st_dev),'ino':str(st.st_ino),'bytes':st.st_size,'sha256':sha(f)})
own=[{'path':str(f),'dev':str(f.stat().st_dev),'ino':str(f.stat().st_ino),'sha256':sha(f)} for f in gates]
res={'passed':True,'root':str(p),'sourceManifestSHA':seed['sourceManifestSHA'],'workerStopped':pid,'exactDataFiles':own,'all170Tables':allTables,'originalUserDataFiles':files,'knownPublicLoopbackProviderOnly':True,'zeroCredential':True,'safety':safety,'dbSHA':before,'noHolder':hold,'localPortVacant':ports,'noSidecars':True,'integrityFK':True,'homeEmpty':True}
f=p/'evidence/independent-closed-E-seed.json';f.write_text(json.dumps(res,ensure_ascii=False,indent=2)+'\n');print('PASS',len(files),'source',seed['sourceManifestSHA'],'DB',before,'audit',sha(f))
