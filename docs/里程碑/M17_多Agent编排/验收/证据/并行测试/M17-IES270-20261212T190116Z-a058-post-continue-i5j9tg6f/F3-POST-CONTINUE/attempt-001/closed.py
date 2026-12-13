import sqlite3,subprocess,socket,json,hashlib,errno,datetime,os
from pathlib import Path
p=Path('/private/tmp/willyou-a058-post-continue.i5j9tg6f')
f=Path('/private/tmp/willyou-a071-f3-start.5ceuwt4k')
run=f/'owned-node-a058'
tool=Path('/private/tmp/willyou-supplement-package.ms1rdqtf/package/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity')
db=run/'userData/smartdd.db'
sha=lambda path:hashlib.sha256(path.read_bytes()).hexdigest()
rd=lambda path:json.loads(path.read_bytes())
def save(path,x):
 with path.open('x') as fs:json.dump(x,fs,indent=2);fs.write('\n')
assert Path(__file__).resolve().parent==p and run.resolve()==run
os.umask(0o077)
assert sha(tool)=='9a411649c1ce197276ed73446ad55c1ca418c9a3b46ff5e2f7940f15f51882c5'
h=run/'handoff.json'
assert sha(h)=='138f329db6242d07a461a45b7e896435e0f2792c1898220e46fe874d1276500c'
ctrl=rd(h)
a=rd(p/'outcome.json')
normal=rd(p/'normal-quit.json')
c=rd(p/'confirmation.json')
assert normal['ack'] and normal['owner']==a['owner']['app'] and normal['ports']==[64261,64266]
assert c['phase']=='a058-f3-final-cleanup' and c['pid']==85481 and c['birth']==normal['owner']['startedAt']=='darwin-proc-v1:1797101343:126262'
assert c['axResult']==0 and c['callCount']==1 and c['stableMilliseconds']>=3000
assert a['event']['pid']==85481 and a['event']['code']==0 and a['event']['signal'] is None
assert not a['timedOut'] and a['owner']==rd(p/'registered.json')['owner']
assert (db.stat().st_dev,db.stat().st_ino)==(16777234,122831564)
assert db.resolve()==db and sha(db)=='40d21afe2c4344cef6f054d26498ab6b8b54825d9b568a8494fef936ea920ce9'
def verify():
 assert all(not Path(str(db)+ext).exists() for ext in ('-wal','-shm','-journal'))
 for pid in (85481,85479,4951):
  assert json.loads(subprocess.check_output([str(tool),str(pid)]))['state']=='stopped'
verify()
con=sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True)
assert con.execute('pragma quick_check').fetchone()==('ok',) and not con.execute('pragma foreign_key_check').fetchone()
assert con.execute('select count(*) from capability_runs where ended_at is null').fetchone()==(0,)
assert not con.execute("select 1 from agent_turns where status in ('started','unknown','dispatching')").fetchone()
assert con.execute("select turn_id from agent_turns where status='accepted' and run_id is null order by 1").fetchall()==[('471a07f1-1cf7-428c-8f4d-9c6cc4638b16',),('d58e92d1-d95a-4d27-8437-cf6a996c2892',)]
assert con.execute('select state,count(*) from bot_work_runs group by 1 order by 1').fetchall()==[('awaiting-continue',2),('delivered',2)]
con.close()
ports={}
for port in normal['ports']:
 with socket.socket() as sock:
  sock.settimeout(1)
  status=sock.connect_ex(('127.0.0.1',port))
  assert status==errno.ECONNREFUSED,status
  ports[str(port)]=errno.errorcode[status]
verify()
receipt=run/'normal-final-closed.json'
save(receipt,dict(commandObservation='normal-app-quit-requested',asarSha256=ctrl['asarSha256'],exit={k:a['event'][k] for k in ('pid','code','signal')},ports=ports,quitAcknowledged=True,ownerBirth=c['birth'],nativeQuit=c,device=db.stat().st_dev,inode=db.stat().st_ino,databaseSha256=sha(db),ownedActiveNative=0,exitSource='macOS EVFILT_PROC NOTE_EXITSTATUS',originalDriverExit=143,observerSha256=sha(p/'outcome.json'),quitAt=normal['at'],observedAt=a['time'],controllerTimeout=True,sqlite='ok',foreignKeyErrors=0,appSignalSent=False))
ctrl['normalCloseReceipts']['final-closed']=sha(receipt)
save(p/'prior-handoff.json',rd(h))
save(p/'handoff-new.json',ctrl)
assert sha(h)=='138f329db6242d07a461a45b7e896435e0f2792c1898220e46fe874d1276500c'
os.replace(p/'handoff-new.json',h)
def oracle(*args):
 return subprocess.check_output(['/usr/bin/python3','-IB',str(f/'observe-node.py'),*args],timeout=8)
oracle('--snapshot','final-closed')
out=json.loads(oracle('--compare'))
save(p/'compared.json',out)
print(out)
