from pathlib import Path
import hashlib,json,re,sqlite3,subprocess,sys
p=Path(sys.argv[1]).resolve()
assert p.parent==Path('/private/tmp') and re.fullmatch(r'willyou-a005-native-[A-Za-z0-9]+',p.name)
r=json.loads((p/'result.json').read_text())
assert (p/'host.exit').is_file()
assert r['closedNormally'] and 'setupFailure' not in r
report=r['current']
assert report['state'] in ('verified','failed','unknown')
d=p/'userData/will-qualification.sqlite'
assert d.is_file() and not d.with_name(d.name+'-wal').exists() and not d.with_name(d.name+'-shm').exists()
with sqlite3.connect(d.as_uri()+'?mode=ro&immutable=1',uri=True) as db:
 db.row_factory=sqlite3.Row
 assert db.execute('PRAGMA quick_check').fetchone()[0]=='ok'
 assert not db.execute('PRAGMA foreign_key_check').fetchall()
 rows=db.execute('SELECT request_id, profile_id, model, effort, host_contract, state, evidence_digest FROM bot_native_profile_probes').fetchall()
 assert len(rows)==1
 row=rows[0]
 assert row['request_id']==r['requestId']==report['requestId']
 assert row['profile_id']==r['profileId'] and row['host_contract']==r['hostContract']
 assert row['state']==report['state'] and (row['model'],row['effort'])==('claude-opus-5-5','high')
 assert (row['evidence_digest'] is not None)==(row['state']=='verified')
 if row['evidence_digest']:
  assert r['proof']['id']==row['request_id'] and r['proof']['digest']==row['evidence_digest']
 counts={n:db.execute('SELECT COUNT(*) FROM '+n).fetchone()[0] for n in ('ai_providers','app_secrets','agent_tasks','bot_works','bot_work_runs','capability_runs','bot_execution_attempts','bot_admissions')}
 assert counts['ai_providers']==counts['app_secrets']==1
 assert all(v==0 for k,v in counts.items() if k not in ('ai_providers','app_secrets'))
 missing_process=subprocess.run(['ps','-p',str(r['hostPid']),'-o','pid='],capture_output=True,text=True)
 assert missing_process.returncode==1 and not missing_process.stdout and not missing_process.stderr
out={'sourceCommit':r['sourceCommit'],'immutableDbSha256':hashlib.sha256(d.read_bytes()).hexdigest(),'quickCheck':'ok','foreignKeyViolations':0,
     'exactQualification':dict(row),'counts':counts,'isolatedHostPID':r['hostPid'],'hostAbsent':True,'nativeReceipt':report}
(p/'closed-audit.json').write_text(json.dumps(out,indent=2,ensure_ascii=False)+'\n')
print(json.dumps(out,ensure_ascii=False))
