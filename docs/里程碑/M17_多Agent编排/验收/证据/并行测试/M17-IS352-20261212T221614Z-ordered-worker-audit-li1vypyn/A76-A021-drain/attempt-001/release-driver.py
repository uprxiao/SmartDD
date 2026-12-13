import json,os,signal,time,subprocess,sqlite3,shlex,hashlib
from pathlib import Path
p=Path(__file__).resolve().parent
assert p==Path('/private/tmp/willyou-ordered-worker-audit.li1vypyn')
q=Path('/private/tmp/willyou-ordered-source-retest.f8ducfuk')
rd=lambda f:json.loads(f.read_text())
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
def run(*args):
 return subprocess.run([str(x) for x in args],text=True,capture_output=True,timeout=4)
assert sha(q/'owner-a76.mjs')=='9a79fcc8469b30d17667a90d12534851aee37104808f7a6b082cff466894161e'
assert sha(q/'evidence/owned-app-result.json')=='8924a9ce6ab052b5b4aed1ae8cf42ddc027012471194dca8823d9e0d4b665fe2'
m=rd(q/'evidence/owned-app-result.json')
helper=Path(m['owned']['exact']['exe']).parents[1]/'Resources/native/willyou-process-identity'
assert sha(helper)=='9a411649c1ce197276ed73446ad55c1ca418c9a3b46ff5e2f7940f15f51882c5'
identity=lambda pid:json.loads(run(helper,pid).stdout)
def cold():
 db=q/'runtime.v9Oa3v/userData/smartdd.db'
 assert db.resolve()==db and db.stat().st_ino==123504160
 assert not any(Path(str(db)+s).exists() for s in ('-shm','-wal','-journal'))
 assert sha(db)=='de3b1c43e9e23d75abd0a9fa9de230cf7f143b9a744f8aa770d92b886a8182e3'
 con=sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True)
 assert con.execute('pragma quick_check').fetchall()==[('ok',)]
 assert con.execute("select count(*) from capability_runs where ended_at is null").fetchone()==(0,)
 assert con.execute("select status,count(*) from agent_turns group by status").fetchall()==[('completed',11)]
 assert con.execute("select state,turn_id from bot_admissions where state!='released'").fetchall()==[('claimed','1d25b0c8-8485-45ee-8e8c-c305a8a115df')]
 con.close();return sha(db)
def verify():
 assert rd(p/'confirmed-quit.json')['state']=='confirmed-original-normal-quit'
 assert rd(p/'exit-check.json')['wal']==False and rd(p/'exit-check.json')['shm']==False
 assert all(identity(pid)['state']=='stopped' for pid in (95851,95145,95615,97679))
 assert identity(14357)==m['owned']['identity']
 assert run('/bin/ps','-p',14357,'-o','ppid=').stdout.strip()=='14334'
 args=shlex.split(run('/bin/ps','-p',14334,'-o','command=').stdout)
 assert Path(args[0]).name=='node' and args[1:]==[str(q/'owner-a76.mjs'),'--live',m['build']['verificationSha256']]
 pairs=[x for x in run('/usr/sbin/lsof','-nP','-a','-p','14334,14357','-iTCP','-sTCP:ESTABLISHED','-Fpn').stdout.splitlines() if x.startswith(('p','n'))]
 assert pairs==['p14334','n127.0.0.1:61264->127.0.0.1:61241','p14357','n127.0.0.1:61241->127.0.0.1:61264']
 return pairs
before=cold()
pairs=verify()
driver=identity(14334);assert driver['state']=='running'
assert identity(14334)==driver and identity(14357)==m['owned']['identity']
os.kill(14334,signal.SIGTERM) # detached host test driver only, never the packaged App
end=time.monotonic()+18
while time.monotonic()<end and (identity(14357)['state']=='running' or identity(14334)['state']=='running'):time.sleep(.15)
assert all(identity(pid)['state']=='stopped' for pid in (14334,14357,95851,95145,95615,97679))
assert before==cold()
for port in (61234,61241):
 assert run('/usr/sbin/lsof','-nP','-iTCP:'+str(port),'-sTCP:LISTEN','-Fn').returncode==1
with (p/'released.json').open('x') as out:json.dump(dict(database=before,driver=driver,pairs=pairs,driverOnly='SIGTERM',appSignaled=False,observedAppExitCode=None,packagedAppStopped=True,noNativeProcess=True,portsClosed=[61234,61241],time=time.time(),knownResidualAdmission='claimed',work='running'),out,indent=2)
print(before,'app & test driver stopped; closed DB unmodified')
