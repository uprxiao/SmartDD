# Only independent B023 local test database: temporary write reservation, no row/file-content mutation.
from pathlib import Path
import sqlite3,sys,os,time,select,json
assert len(sys.argv)==6
p=Path(sys.argv[1]).resolve(strict=True)
assert str(p)=='/private/tmp/willyou-dev109-b023.1NnA0Y/userData/smartdd.db'
prepare,key,work,ms=sys.argv[2],sys.argv[3],sys.argv[4],int(sys.argv[5])
assert 1000<=ms<=9000
db=sqlite3.connect(p,timeout=1)
try:
 row=db.execute('SELECT id,client_request_id,work_id,state FROM bot_launch_preparations WHERE id=? AND client_request_id=?',(prepare,key)).fetchone()
 assert row==(prepare,key,work,'prepared')
 for table,where in [('bot_work_runs',''),('capability_runs',' WHERE ended_at IS NULL'),('app_secrets',''),('ai_providers',''),('bot_native_profile_probes',''),('bot_admissions','')]:
  assert db.execute('SELECT count(*) FROM '+table+where).fetchone()[0]==0
 db.execute('BEGIN IMMEDIATE') # acquire reservation only, NEVER mutate rows
 t=time.time_ns()//1000000;print(json.dumps({'state':'LOCKED','pid':os.getpid(),'prepare':prepare,'clientRequestId':key,'work':work,'time':t,'limitMs':ms,'mutations':0}),flush=True)
 r,_,_=select.select([sys.stdin],[],[],ms/1000)
 message=sys.stdin.readline().strip() if r else 'timeout'
 db.rollback();print(json.dumps({'state':'RELEASED','pid':os.getpid(),'time':time.time_ns()//1000000,'reason':message,'mutations':0}),flush=True)
finally:
 if db.in_transaction:db.rollback()
 db.close()
