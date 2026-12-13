from pathlib import Path
import datetime,json,sqlite3,hashlib,re
base=Path(__file__).resolve().parent
assert base==Path('/private/tmp/willyou-received-base.lip34_rv')
p=Path('/private/tmp/willyou-ordered-source-retest.f8ducfuk/evidence')
rd=lambda f:json.loads(f.read_text())
m=rd(p/'owned-app-result.json')
assert m['owned']['identity']==dict(schema=1,state='running',pid=14357,startedAt='darwin-proc-v1:1797111893:784065')
q=Path('/private/tmp/willyou-ordered-source-retest.f8ducfuk')
src=q/'observe-stages.mjs'
assert hashlib.sha256(src.read_bytes()).hexdigest()=='679cc8441cbcb094a8668b69d19622f9bb1ab0e53f74407965cde2f3fd5c2ec2'
f=q/'runtime.v9Oa3v/userData/smartdd.db'
assert f.resolve()==f and f.stat().st_ino==123504160
run='11831668-80b0-42c7-b364-8ef5c5212c3e'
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
same=all(v==snap[k] for k,v in data.items())
target=base/('transaction-%d.json'%seq)
if not target.exists():
 with target.open('x') as out:json.dump(data,out,ensure_ascii=False,indent=2);out.write('\n')
print('seq',seq,'sameAsAppObserver',same,'differ',[(k,len(v),len(snap[k])) for k,v in data.items() if v!=snap[k]])
