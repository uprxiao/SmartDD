#!/usr/bin/env python3
"""Independent physical closed qualification-only host I. Never App/E or OS
storage proof. For coordinator's newly selected *closed* exact root only."""
from pathlib import Path
import json,hashlib,sqlite3,subprocess,sys,os,stat
base=Path('/private/tmp/willyou-dev117-native-contract.WftDEX')
root=Path(sys.argv[1]);assert root.resolve(strict=True)==root and root.parent==base and root.name in ['preflight-host-qualification','live-host-qualification']
s0=root.lstat();assert stat.S_ISDIR(s0.st_mode) and s0.st_uid==os.getuid() and not s0.st_mode&0o077
read=lambda f:json.loads(f.read_text())
j=read(root/'driver-safe-result.json');s=read(root/'relay-state.json')
assert j['schema']==1 and s['schema']==1 and j['identity']==s['identity'] and j['mode']==s['mode'] and j['sourceManifestSha256']=='c94668c90723f562ef1efd5798e5e1b0e8b9b624465b1fe5d55d15c68a9ce9fa' and j['hostContract']=='f3afc534c55dd40fc80b5f92cbc8448b2a7856ad0581b4cd879cb36ec5856cc1'
assert root.name==j['mode']+'-host-qualification' and s['root']==str(root) and s['closed'] and not s['inFlight'] and j['failureStage'] is None and j['profileStartCount']==1 and j['resolveCount']==1
assert (root/'relay.exit').read_text().strip()=='0' and (root/'driver.exit').read_text().strip()=='0'
pid=j['hostIdentity']['pid'];assert isinstance(pid,int) and pid>1
ps=subprocess.run(['/bin/ps','-p',str(pid),'-o','pid='],capture_output=True,text=True);assert ps.returncode==1 and not ps.stdout.strip()
db=root/'synthetic.sqlite';assert db.resolve(strict=True)==db
st=db.lstat();assert stat.S_ISREG(st.st_mode) and st.st_uid==os.getuid() and not st.st_mode&0o022
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();before=sha(db)
assert not any(Path(str(db)+x).exists() for x in ('-wal','-shm','-journal'))
ll=subprocess.run(['/usr/sbin/lsof','-nP','--',str(db)],capture_output=True,text=True);assert ll.returncode==1 and not ll.stdout.strip()
port=s['port'];assert isinstance(port,int) and 1024<=port<=65535
ll=subprocess.run(['/usr/sbin/lsof','-nP','-iTCP:'+str(port),'-sTCP:LISTEN','-Fp'],capture_output=True,text=True);assert ll.returncode==1 and not ll.stdout.strip()
con=sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True)
try:
 con.row_factory=sqlite3.Row;con.execute('PRAGMA query_only=ON')
 names=['projects','app_secrets','ai_providers','ai_run_configs','bot_native_profile_probes','bot_works','bot_work_runs','bot_execution_attempts','tasks','agent_tasks','agent_turns','agent_delegations','capability_runs']
 counts={t:con.execute('SELECT count(*) FROM '+t).fetchone()[0] for t in names}
 assert counts['bot_native_profile_probes']==1 and all(counts[t]==0 for t in ['bot_works','bot_work_runs','bot_execution_attempts','tasks','agent_tasks','agent_turns','agent_delegations','capability_runs'])
 rows=[dict(r) for r in con.execute('SELECT request_id,profile_id,model,effort,state,evidence_digest,host_contract,profile_digest,invalidated_at FROM bot_native_profile_probes')]
 assert len(rows)==1;row=rows[0];assert row['request_id']==j['requestId']==j['receipt']['requestId'] and row['profile_id']==j['profile']['profileId'] and row['model']=='claude-opus-5-5' and row['effort']=='high' and row['host_contract']==j['hostContract'] and row['profile_digest']==j['originalRow']['profile_digest'] and row['state']==j['receipt']['state'] and row['evidence_digest']==j['originalRow']['evidence_digest']
 if j['mode']=='preflight':assert s['upstreamCount']==0 and row['state']=='failed' and row['evidence_digest'] is None and j['profileProof'] is None and j['nativeQualificationVerified'] is False
 else:
  assert row['state'] in ('verified','failed','unknown')
  assert bool(row['evidence_digest'])==bool(j['nativeQualificationVerified'])
 assert [tuple(x) for x in con.execute('PRAGMA quick_check')]==[('ok',)] and con.execute('PRAGMA foreign_key_check').fetchall()==[]
finally:con.close()
assert sha(db)==before and (db.stat().st_dev,db.stat().st_ino,db.stat().st_size)==(st.st_dev,st.st_ino,st.st_size)
out={'schema':1,'mode':j['mode'],'transport':'host-integration','rootIdentity':j['identity'],'sourceManifestSha256':j['sourceManifestSha256'],'hostContract':j['hostContract'],'nativeQualificationVerified':j['nativeQualificationVerified'],'originalReceipt':j['receipt'],'actualHostServiceI':True,'actualApp':False,'actualSystemStorage':False,'actualSyntheticCipherOnly':True,'normalOwnedWorkerExit':True,'workerPid':pid,'workerBirth':j['hostIdentity']['startedAt'],'noDbHolder':True,'noSidecars':True,'noOriginalRelayListener':True,'quickCheck':'ok','foreignKeys':0,'database':{'device':st.st_dev,'inode':st.st_ino,'size':st.st_size,'sha256BeforeAfter':before},'ordinaryBusinessRows':counts,'externalCalls':s['upstreamCount'],'unknownTransport':s['unknown'],'localPreForwardRejects':[x['reason'] for x in s['rejects']]}
f=root/'closed-host-audit-safe.json'
fd=os.open(f,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
with os.fdopen(fd,'w') as o:json.dump(out,o,ensure_ascii=False,indent=2);o.write('\n')
print('closed actual host-I only',root.name,row['state'],sha(f))
