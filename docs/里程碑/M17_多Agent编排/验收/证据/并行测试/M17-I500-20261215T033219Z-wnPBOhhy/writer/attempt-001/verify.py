import os,json,sqlite3,hashlib,subprocess,random,sys,pathlib
from pathlib import Path
D=Path(__file__).parent
T=Path('/private/tmp/willyou-codex-file-enrollment.dHHBjUuu/runtime/home/.willyou/worktrees/m17-a059-ccdce3/main_willyou_category-totals-rows-grand-total-rows-python-uni')
G=Path('/private/tmp/willyou-a059-r496-review-gate-owner.Ze0FFL55/carrier/runtime/userData/bot-native-git/1650f9f2-62ca-4328-bab2-df0b69c7bb34/writer.git')
db=sqlite3.connect('file:/private/tmp/willyou-a059-r496-review-gate-owner.Ze0FFL55/carrier/runtime/userData/smartdd.db?mode=ro',uri=True)
db.execute('begin')
def event(kind):
 return [json.loads(r[0]) for r in db.execute("select payload_json from bot_work_events e join bot_admissions a on a.attempt_id=e.causation_id where a.work_run_id='3b158d80-59ca-4b4c-a4c9-8d074f2c1825' and a.state='unknown' and e.authority='host' and e.kind=? order by e.seq",(kind,))]
prep,=event('native-git-registration-prepared')
scope,=event('native-git-registration-scope')
def identity(path,expected):
 assert path.resolve()==path and str(path)==expected['path']
 assert (str(path.stat().st_dev),str(path.stat().st_ino))==(expected['device'],expected['inode'])
identity(T,prep['checkout'])
identity(G/'objects',prep['objects'])
assert prep['sourceHead']==scope['sourceHead']=='0b6dab640b52c8dcbd31b879617ecee76374c4e1'
files=['f3-batch-totals.mjs','f3-batch-totals.test.mjs']
assert prep['writeRoots']==scope['writeRoots']==files
issued=event('native-git-author-effect-issued')
done=event('native-git-author-effect-observed')
assert len(issued)==len(done)==7
for a in issued:
 b,=[p for p in done if p['operation']==a['operation']]
 assert b.pop('result')=='native-terminal' and len(b.pop('observationDigest'))==64 and a==b
 assert all(a[k]==scope['issued'][k] for k in ('runId','turnId','generation','bindingId'))
assert not event('native-git-registration-intent') and not event('native-git-registration-done')
db.close()
def git(*args,private=True):
 return subprocess.check_output(['/usr/bin/git','--no-optional-locks']+(['--git-dir='+str(G)] if private else [])+list(args),cwd=T,env={'PATH':'/usr/bin:/bin','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','GIT_NO_REPLACE_OBJECTS':'1'})
candidate='dbdbbd743961763feaeac8309330758a4d166039'
assert (G/'willyou-candidate').read_bytes()==(candidate+'\n').encode()
def verify():
 for mode in [True,False]: assert git('rev-parse','HEAD',private=mode).decode().strip()==prep['sourceHead']
 assert git('show','-s','--format=%P',candidate).decode().strip()==prep['sourceHead']
 assert git('diff-tree','-r','--no-commit-id','--name-status',candidate).decode().splitlines()==['A\t'+p for p in files]
 assert git('status','--porcelain=v1','-uall',private=False).decode().splitlines()==['?? '+p for p in files]
 for path in files:
  w,=[i['checkoutWrite'] for i in issued if i.get('checkoutWrite',{}).get('path')==path]
  f=T/path
  assert f.resolve()==f and f.stat().st_nlink==1
  blob=git('show',candidate+':'+path)
  assert f.read_bytes()==blob and hashlib.sha256(blob).hexdigest()==w['digest'] and len(blob)==w['bytes']
  if not (D/path).exists(): (D/path).write_bytes(blob)
  assert (D/path).read_bytes()==blob
verify()
rng=random.Random(590500)
valid=[]
for n in range(101):
 rows=[[rng.choice(['A','a','a b','a\u0085b','𐀀','\ue000','中','á','á','\ufeff','ß','Ω']),str(rng.choice([0,1,rng.getrandbits(300)]))] for _ in range(n)]
 sums={}
 for k,v in rows:sums[k]=sums.get(k,0)+int(v)
 valid.append(dict(rows=rows,expected=[[k,str(v)] for k,v in sorted(sums.items())],total=str(sum(sums.values()))))
invalid=[v for i in range(sys.maxunicode+1) if chr(i).isspace() for v in (chr(i)+'x','x'+chr(i),chr(i))]
(D/'cases.json').write_text(json.dumps(dict(valid=valid,invalid=invalid)))
def node(*args):return subprocess.check_output(['/opt/homebrew/bin/node',*args],cwd=D,env={'PATH':'/usr/bin:/bin'},timeout=15,text=True).strip()
author=[node(files[1],i) for i in ['AC03','AC04']]
assert author==['AC03 PASS','AC04 PASS']
independent=json.loads(node('oracle.mjs'))
verify()
print(json.dumps(dict(sourceHead=prep['sourceHead'],candidate=candidate,unpublished=True,observations=len(issued),files=[i['checkoutWrite'] for i in issued if 'checkoutWrite' in i],author=author,independent=independent,node=node('-v'),python=sys.version.split()[0],unchanged=True)))
