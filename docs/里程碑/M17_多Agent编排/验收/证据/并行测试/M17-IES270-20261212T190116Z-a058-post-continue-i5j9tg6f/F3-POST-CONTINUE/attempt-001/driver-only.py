import subprocess,os,signal,hashlib,sqlite3,json,time
from pathlib import Path
base=Path('/private/tmp/willyou-a058-post-continue.i5j9tg6f')
db=Path('/private/tmp/willyou-a071-f3-start.5ceuwt4k/owned-node-a058/userData/smartdd.db')
identity=Path('/private/tmp/willyou-supplement-package.ms1rdqtf/package/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity')
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
assert sha(identity)=='9a411649c1ce197276ed73446ad55c1ca418c9a3b46ff5e2f7940f15f51882c5'
def proc(*args):
 return subprocess.run([str(a) for a in args],capture_output=True,text=True,timeout=5)
def pid(n):
 return json.loads(proc(identity,n).stdout)
def confirm():
 assert pid(85479)==dict(schema=1,state='running',pid=85479,startedAt='darwin-proc-v1:1797101342:949018')
 assert pid(85481)==dict(schema=1,state='running',pid=85481,startedAt='darwin-proc-v1:1797101343:126262')
 assert proc('/bin/ps','-o','args=','-p',85479).stdout.strip()=='node '+'/private/tmp/willyou-a071-f3-start.5ceuwt4k/owner-continue.mjs --live'
 assert proc('/bin/ps','-o','ppid=','-p',85481).stdout.strip()=='85479'
 assert proc('/bin/ps','-o','ppid=','-p',85479).stdout.strip()=='66335'
 def sockets(n):return [a for a in proc('/usr/sbin/lsof','-a','-p',n,'-nP','-iTCP','-Fn').stdout.splitlines() if a.startswith('n')]
 assert sockets(85479)==['n127.0.0.1:64291->127.0.0.1:64266']
 assert sorted(sockets(85481))==sorted(['n127.0.0.1:64261','n127.0.0.1:64266->127.0.0.1:64291'])
 assert proc('/usr/sbin/lsof','-a','-p',85481,'-Fn','--',db).returncode==1
def closed():
 assert db.stat().st_ino==122831564 and not any(Path(str(db)+k).exists() for k in ['-wal','-shm','-journal'])
 assert sha(db)=='40d21afe2c4344cef6f054d26498ab6b8b54825d9b568a8494fef936ea920ce9'
 con=sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True)
 assert con.execute('pragma quick_check').fetchone()==('ok',)
 assert not con.execute("select 1 from agent_turns where status in ('started','unknown','dispatching')").fetchone()
 assert con.execute("select count(*) from agent_turns where status='accepted' and source_kind='notification' and run_id is null").fetchone()==(1,)
 assert not con.execute("select 1 from capability_runs where ended_at is null").fetchone()
 con.close()
from datetime import datetime,timezone
record=Path('/private/tmp/willyou-a071-f3-start.5ceuwt4k/live-evidence/after-unlock-cold-result.json')
assert sha(record)=='2a5f70750eae0ab12757016a8a3fcb022aefddf875eefe8bb54c31f81aa71208'
assert json.loads(record.read_bytes())['finishedAt']
quit=json.loads((base/'normal-quit.json').read_bytes())
ack=json.loads((base/'confirmation.json').read_bytes())
assert quit['ack'] and quit['owner']['pid']==85481 and ack['pid']==85481 and ack['callCount']==1 and ack['axResult']==0
assert (datetime.now(timezone.utc)-datetime.fromisoformat(quit['at'].replace('Z','+00:00'))).total_seconds()>40
assert pid(4951)['state']=='stopped'
assert proc('/usr/sbin/lsof','-a','-p',85479,'-Fn','--',db).returncode==1
confirm();closed();confirm()
os.kill(85479,signal.SIGTERM)
for i in range(60):
 if pid(85481)['state']=='stopped' and pid(85479)['state']=='stopped':break
 time.sleep(0.2)
closed()
print(pid(85481),pid(85479))
