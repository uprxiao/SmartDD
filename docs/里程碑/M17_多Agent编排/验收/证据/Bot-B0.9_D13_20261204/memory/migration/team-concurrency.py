"""Isolation-only concurrent team memory publication hypothesis using real SQLite/processes/files.
Not a production migration, OS account sandbox, model, or permission authority."""
import hashlib,json,multiprocessing as mp,sqlite3,tempfile
from pathlib import Path
def sha(s):return hashlib.sha256(s).hexdigest()
def conn(path):
 db=sqlite3.connect(path,timeout=10,isolation_level=None)
 db.row_factory=sqlite3.Row
 return db
def worker(path,root,actor,go,q):
 db=conn(path)
 content=f'candidate shared decision from {actor}'.encode();digest=sha(content)
 go.wait()
 try:
  db.execute('begin immediate')
  row=db.execute("select current_rev,digest from memory where scope='team' and owner='P' and key='rule'").fetchone()
  if row['current_rev']!=1:
   db.rollback();q.put((actor,'conflict',row['current_rev']));return
  final=Path(root)/f'{actor}-v2.json';final.write_bytes(content)
  db.execute('INSERT INTO revisions VALUES (?,?,?,?,?,?)',('team','P','rule',2,digest,str(final)))
  n=db.execute("UPDATE memory SET current_rev=2,digest=? WHERE scope='team' AND owner='P' AND key='rule' AND current_rev=1",(digest,)).rowcount
  assert n==1
  db.commit();q.put((actor,'published',2))
 except Exception as e:
  db.rollback();q.put((actor,'failure',str(e)))
 finally:db.close()
def main():
 with tempfile.TemporaryDirectory(prefix='d13-team-memory-') as tmp:
  path=Path(tmp)/'sqlite';db=conn(path)
  db.executescript("CREATE TABLE memory(scope TEXT,owner TEXT,key TEXT,current_rev INT,digest TEXT,PRIMARY KEY(scope,owner,key));CREATE TABLE revisions(scope TEXT,owner TEXT,key TEXT,revision INT,digest TEXT,path TEXT,PRIMARY KEY(scope,owner,key,revision));")
  v1=b'approved project decision v1';f=Path(tmp)/'v1.json';f.write_bytes(v1)
  db.execute("INSERT INTO memory VALUES ('team','P','rule',1,?)",(sha(v1),));db.execute("INSERT INTO revisions VALUES ('team','P','rule',1,?,?)",(sha(v1),str(f)))
  ctx=mp.get_context('spawn');go=ctx.Event();q=ctx.Queue()
  children=[ctx.Process(target=worker,args=(path,tmp,actor,go,q)) for actor in ['A','B']]
  for p in children:p.start()
  go.set();r=[q.get(timeout=15) for _ in children]
  for p in children:p.join(15);assert p.exitcode==0
  assert sorted(x[1] for x in r)==['conflict','published'],r
  db.close();db=conn(path)
  row=db.execute("SELECT * FROM memory WHERE scope='team' AND owner='P' AND key='rule'").fetchone();assert row['current_rev']==2
  revs=db.execute('SELECT * FROM revisions ORDER BY revision').fetchall();assert len(revs)==2 and revs[0]['digest']==sha(v1)
  assert all(sha(Path(x['path']).read_bytes())==x['digest'] for x in revs)
  assert row['digest']==revs[1]['digest'] and db.execute('pragma integrity_check').fetchone()[0]=='ok'
  db.close()
  result={'observations':r,'actualTwoProcesses':True,'reopen':True,'currentRevision':2,'oldRetained':True,'fileDigestsVerified':True,'integrity':'ok','boundary':'candidate concurrent approval after authorization; not production ACL, no crash injection'}
  print(json.dumps(result,indent=2))
if __name__=='__main__':main()
