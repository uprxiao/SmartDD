# Authorized F4 isolated local transaction contention; no table or file-content mutation.
from pathlib import Path
import sqlite3,sys,os,time,select,json
assert len(sys.argv)==5
p=Path(sys.argv[1]).resolve(strict=True)
assert str(p)=='/private/tmp/willyou-bot-development.g3HVpS/DEV51-A016-offline/userData/smartdd.db'
prepare,key,ms=sys.argv[2],sys.argv[3],int(sys.argv[4]);assert 1000<=ms<=9000
db=sqlite3.connect(p,timeout=1)
try:
 row=db.execute('SELECT id,client_request_id,state FROM bot_launch_preparations WHERE id=? AND client_request_id=?',(prepare,key)).fetchone()
 assert row==(prepare,key,'prepared')
 assert db.execute('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').fetchone()[0]==0
 assert db.execute('SELECT count(*) FROM app_secrets').fetchone()[0]==0
 assert db.execute('SELECT count(*) FROM ai_providers').fetchone()[0]==0
 db.execute('BEGIN IMMEDIATE') # acquire write reservation, NO INSERT/UPDATE/DELETE
 t=time.time_ns()//1000000;print(json.dumps({'state':'LOCKED','pid':os.getpid(),'prepare':prepare,'clientRequestId':key,'time':t,'limitMs':ms,'mutations':0}),flush=True)
 r,_,_=select.select([sys.stdin],[],[],ms/1000)
 message=sys.stdin.readline().strip() if r else 'timeout'
 db.rollback();print(json.dumps({'state':'RELEASED','pid':os.getpid(),'time':time.time_ns()//1000000,'reason':message,'mutations':0}),flush=True)
finally:
 if db.in_transaction:db.rollback()
 db.close()
