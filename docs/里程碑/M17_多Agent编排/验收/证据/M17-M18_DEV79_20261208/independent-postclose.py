from pathlib import Path
import json,hashlib,subprocess,sqlite3,os
D=Path('/private/tmp/willyou-bot-development.g3HVpS/DEV72-A009-retest.fo0uyy')
def sha(p):return hashlib.file_digest(p.open('rb'),'sha256').hexdigest()
seed=json.loads((D/'immutable.json').read_text());p=D/'actual-e1/result.json';r=json.loads(p.read_text());db=Path(seed['physicalDB'])
assert r['localReadOnlyE'] and r['sevenActualObservations'] and r['neverConfirmOrExecute'] and not r['driverErrors']
assert [x['state'] for x in r['steps']]==['observed-pass']*7 and len(r['inputs'])==27
assert r['exits']==[{'label':'A009 readonly actual histories normal exit','requestError':None,'exit':{'pid':48376,'code':0,'signal':None},'rendererErrors':[]}]
assert len(r['launches'])==1 and r['launches'][0]['info']['pid']==48376
assert {k: str(v) for k,v in zip(('device','inode'),(db.stat().st_dev,db.stat().st_ino))}==seed['dbIdentity']
assert {k: str(v) for k,v in zip(('device','inode'),(db.parent.stat().st_dev,db.parent.stat().st_ino))}==seed['dataIdentity']
assert all(not Path(str(db)+x).exists() for x in ('-wal','-shm','-journal'))
before=sha(db)
def q(sql):
 result=subprocess.check_output(['/usr/bin/sqlite3','-readonly','-json',db.as_uri()+'?mode=ro&immutable=1',sql],text=True,timeout=10).strip()
 return json.loads(result) if result else []
protected={}
for table,s in seed['protectedTables'].items():
 assert table.replace('_','').isalnum()
 rows=q('SELECT * FROM "'+table+'" ORDER BY rowid')
 v={'count':len(rows),'sha256':hashlib.sha256(json.dumps(rows,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()}
 assert v==s,(table,v,s);protected[table]=v
safety={k:q(sql)[0]['n'] for k,sql in seed['safetySQL'].items()}
assert safety==seed['safetyCounts'] and not any(safety.values()) and len(protected)==68
ci=q('PRAGMA integrity_check');fk=q('PRAGMA foreign_key_check');assert ci==[{'integrity_check':'ok'}] and fk==[]
assert sha(db)==before
artifacts=[]
for a in seed['fourPhysicalOriginalArtifacts']:
 x=Path(a['contentPath']);assert x.resolve()==x and str(x).startswith(str(db.parent)+'/bot-work-content/')
 assert sha(x)==a['sha256'] and x.stat().st_size==a['bytes'];artifacts.append({'ref':a['ref'],'sha256':sha(x),'bytes':a['bytes']})
cmds=[['/bin/ps','-p','48376','-o','pid=,lstart=,comm='],['/usr/sbin/lsof','-nP','-iTCP:57811','-sTCP:LISTEN'],['/usr/sbin/lsof','-nP','-iTCP:57815','-sTCP:LISTEN'],['/usr/sbin/lsof','-nP','+D',str(db.parent)]]
observed=[]
for cmd in cmds:
 a=subprocess.run(cmd,text=True,capture_output=True,timeout=15);assert a.returncode==1 and not a.stdout.strip(),(cmd,a.returncode,a.stdout,a.stderr)
 observed.append({'query':cmd,'exit':a.returncode,'empty':True})
rpt={'actualResultSha256':sha(p),'sourceManifestSHA256':r['manifestSHA256'],'asarSHA256':r['asarSHA256'],'stepCount':7,'inputs':27,
 'normalExit':r['exits'][0]['exit'],'errors':0,'exactProtectedTables':len(protected),'protectedDigest':hashlib.sha256(json.dumps(protected,sort_keys=True).encode()).hexdigest(),
 'safetyCounts':safety,'dataIdentity':seed['dataIdentity'],'dbIdentity':seed['dbIdentity'],'independentImmutableHashUnchanged':True,'postDbSHA256':before,
 'integrity':ci,'foreignKeys':fk,'fourPhysicalOriginalArtifacts':artifacts,'exactPIDAndLocalPortsAndOwnDataHolderClear':observed,'providerCalls':0,'wholeA009Evidence':'prior U/I and DEV29 actual upgrade E + new actual old/new versions I & read-only App E after closure'}
out=D/'actual-e1/independent-postclose.json';out.write_text(json.dumps(rpt,ensure_ascii=False,indent=2)+'\n');print(out,sha(out))
