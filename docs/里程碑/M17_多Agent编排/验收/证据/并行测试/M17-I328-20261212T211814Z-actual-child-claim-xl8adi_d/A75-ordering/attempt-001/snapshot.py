from pathlib import Path
import datetime,json,sqlite3,hashlib,re
base=Path(__file__).resolve().parent
assert base==Path('/private/tmp/willyou-actual-child-claim.xl8adi_d')
p=Path('/private/tmp/willyou-ordered-a75-cold.y6_621_1/evidence')
rd=lambda f:json.loads(f.read_text())
m=rd(p/'owned-app-result.json')
assert m['owned']['identity']==dict(schema=1,state='running',pid=94580,startedAt='darwin-proc-v1:1797110177:382846')
q=Path('/private/tmp/willyou-verified-release-plan.yw7hdwh0')
src=q/'observe-a021.mjs'
assert hashlib.sha256(src.read_bytes()).hexdigest()=='c98baac7c6b5f177b032648931a66602bff1489f0401178f61c5308ac7621177'
f=q/'runtime.DqORfk/userData/smartdd.db'
assert f.resolve()==f and f.stat().st_ino==123351865
run='64b9f9c2-c981-4cd8-bde5-aa9be83d4cee'
sqls=dict(re.findall(r'const (\w+)=q\([`"](.+?)[`"]\)',src.read_text(),re.S)[:7])
assert list(sqls)==['nodes','attempts','reviews','journal','versions','results','delegations']
db=sqlite3.connect(f.as_uri()+'?mode=ro'+('&immutable=1' if m.get('appExit') else ''),uri=True,timeout=3)
db.row_factory=sqlite3.Row
db.execute('pragma query_only=1');db.execute('begin')
assert db.execute('select id from bot_work_runs').fetchall()[0][0]==run
seq=db.execute('select max(seq) from bot_work_events').fetchone()[0]
data={}
for k,sql in sqls.items():
 assert sql.startswith('SELECT') and 'RUN_ID' in sql
 rows=[dict(r) for r in db.execute(sql.replace('RUN_ID',run))]
 if k=='journal':
  for r in rows:r['payload']=json.loads(r.pop('payload_json'))
 if k=='versions':
  for r in rows:r['git']=json.loads(r.pop('git_proof_json') or 'null')
 data[k]=rows
db.close()
snap=rd(p/'latest-observed-original-work.json')
same=data==snap
target=base/('transaction-%d.json'%seq)
if not target.exists():
 with target.open('x') as out:json.dump(data,out,ensure_ascii=False,indent=2);out.write('\n')
print('seq',seq,'sameAsAppObserver',same,'differ',[(k,len(v),len(snap[k])) for k,v in data.items() if v!=snap[k]])
