#!/usr/bin/env python3
"""Closed independent physical audit of exactly one unknown connectivity probe.
Not a native qualification, not an App, no platform storage proof; never replay.
"""
from pathlib import Path
import json,hashlib,sqlite3,subprocess,sys,os,stat,datetime
root=Path('/private/tmp/willyou-dev117-native-contract.WftDEX/live-host-qualification')
assert len(sys.argv)==2 and Path(sys.argv[1])==root and root.resolve(strict=True)==root
st=root.lstat();assert stat.S_ISDIR(st.st_mode) and st.st_uid==os.getuid() and not st.st_mode&0o077
read=lambda f:json.loads((root/f).read_text()); sh=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
d,s=read('driver-safe-result.json'),read('relay-state.json')
assert d['identity']==s['identity'] and d['mode']==s['mode']=='live' and d['sourceManifestSha256']=='c94668c90723f562ef1efd5798e5e1b0e8b9b624465b1fe5d55d15c68a9ce9fa' and d['hostContract']=='f3afc534c55dd40fc80b5f92cbc8448b2a7856ad0581b4cd879cb36ec5856cc1'
assert d['profileStartCount']==0 and d['failureStage']=='actual-provider-connect' and d['closed']['qualification'] and d['closed']['workspace'] and d['closed']['database'] and d['closed']['activeCapabilityRuns']==0
assert s['closed'] and s['scopeClosed'] and s['unknown'] and not s['inFlight'] and s['root']==str(root) and s['upstreamCount']==1 and s['localReplays']==0 and s['stage']=='connectivity'
assert len(s['requests'])==len(s['rejects'])==1
r=s['requests'][0]; rr=s['rejects'][0]
assert r['stage']==rr['stage']=='connectivity' and r['path']=='/v1/messages' and r['forwarded'] and r['status'] is None and not r['known'] and not r['complete'] and r['failureCode']=='upstream-idle-timeout' and rr['reason']=='concurrent-original-ingress' and not rr['forwarded']
parse=lambda t:datetime.datetime.fromisoformat(t.replace('Z','+00:00'));retryDelay=(parse(rr['at'])-parse(r['startedAt'])).total_seconds();deadlineDelay=(parse(r['finishedAt'])-parse(r['startedAt'])).total_seconds()
assert 55<=retryDelay<=65 and 115<=deadlineDelay<=125
assert (root/'relay.exit').read_text().strip()=='0' and (root/'driver.exit').read_text().strip()=='1'
pid=d['hostIdentity']['pid']; assert isinstance(pid,int) and pid>0
ps=subprocess.run(['/bin/ps','-p',str(pid),'-o','pid='],capture_output=True,text=True);assert ps.returncode==1 and not ps.stdout.strip()
port=s['port'];assert isinstance(port,int) and 1024<=port<=65535
ll=subprocess.run(['/usr/sbin/lsof','-nP','-iTCP:'+str(port),'-sTCP:LISTEN','-Fp'],capture_output=True,text=True);assert ll.returncode==1 and not ll.stdout.strip()
db=root/'synthetic.sqlite'; assert db.resolve(strict=True)==db
st=db.lstat();assert stat.S_ISREG(st.st_mode) and st.st_uid==os.getuid() and not st.st_mode&0o022
before=sh(db);assert not any(Path(str(db)+x).exists() for x in ('-wal','-shm','-journal'))
ll=subprocess.run(['/usr/sbin/lsof','-nP','--',str(db)],capture_output=True,text=True);assert ll.returncode==1 and not ll.stdout.strip()
con=sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True)
try:
 con.execute('PRAGMA query_only=ON')
 names=['projects','app_secrets','ai_providers','ai_run_configs','bot_native_profile_probes','bot_works','bot_work_runs','bot_execution_attempts','tasks','agent_tasks','agent_turns','agent_delegations','capability_runs']
 counts={t:con.execute('SELECT count(*) FROM '+t).fetchone()[0] for t in names}
 assert all(counts[t]==0 for t in ['ai_run_configs','bot_native_profile_probes','bot_works','bot_work_runs','bot_execution_attempts','tasks','agent_tasks','agent_turns','agent_delegations','capability_runs'])
 assert [tuple(x) for x in con.execute('PRAGMA quick_check')]==[('ok',)] and con.execute('PRAGMA foreign_key_check').fetchall()==[]
finally: con.close()
assert sh(db)==before and (db.stat().st_dev,db.stat().st_ino,db.stat().st_size)==(st.st_dev,st.st_ino,st.st_size)
out={'schema':1,'mode':'live','transport':'host-integration','rootIdentity':d['identity'],'sourceManifestSha256':d['sourceManifestSha256'],'hostContract':d['hostContract'],'qualificationIssued':False,'nativeQualificationVerified':False,'actualApp':False,'actualSystemStorage':False,'actualSyntheticCipherOnly':True,'actualHostProviderConnectAttempted':True,'profileStartCount':0,'originalRequest':{'result':'unknown','forwarded':1,'httpStatus':None,'startedAt':r['startedAt'],'finishedAt':r['finishedAt'],'idleTimeoutSeconds':deadlineDelay,'notReissued':True},'localSecondAttempt':{'afterSeconds':retryDelay,'rejectedBeforeForwarding':True,'upstreamRequests':s['upstreamCount'],'reason':rr['reason']},'actualTestExitCode':1,'normalRelayExitCode':0,'workerPid':pid,'workerBirth':d['hostIdentity']['startedAt'],'noOwnedWorker':True,'noDbHolder':True,'noSidecars':True,'noOriginalRelayListener':True,'quickCheck':'ok','foreignKeys':0,'database':{'device':st.st_dev,'inode':st.st_ino,'size':st.st_size,'sha256BeforeAfter':before},'ordinaryBusinessRows':counts,'rawDiagnosticsOrSecretArchived':False}
f=root/'closed-host-connect-unknown-audit.json';fd=os.open(f,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
with os.fdopen(fd,'w') as o: json.dump(out,o,ensure_ascii=False,indent=2);o.write('\n')
print('closed original unknown connection; exact 1 upstream; no qualification, no Work, no reissue',sh(f))
