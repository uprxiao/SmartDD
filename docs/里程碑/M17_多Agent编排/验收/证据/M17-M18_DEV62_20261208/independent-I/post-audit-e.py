# Coordinator only, AFTER the exact new isolated genuine App has normally exited and its original pid/ports were independently released. Read only. Never use if result unknown.
from pathlib import Path
import hashlib,json,sqlite3,subprocess
ROOT=Path('/private/tmp/willyou-a069-dev60-2YYu5b');beforePath=ROOT/'A069-E-immutable.json'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
can=lambda v:hashlib.sha256(json.dumps(v,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode('utf8')).hexdigest()
assert sha(beforePath)=='47a0d36dea10bedacad11e22d7fed544c836d200b3c1bd91e5310a6cc08efd4e'
b=json.loads(beforePath.read_text());assert b['safeClosedDB'] and b['safelyPausedPlanOnlyPending'];data=Path(b['physicalUserData']);db=Path(b['physicalDB']);assert data.resolve()==data and data.parent.parent==ROOT/'tmp' and data.parent.name=='case-gY1oT9' and db==data/'smartdd.db'
assert db.is_file() and not db.is_symlink() and str(db.stat().st_dev)==b['physicalDBIdentity']['device'] and str(db.stat().st_ino)==b['physicalDBIdentity']['inode'] and list(data.glob('smartdd.db*'))==[db]
q=subprocess.run(['/usr/sbin/lsof','--',str(db)],capture_output=True,text=True,env={'PATH':'/usr/bin:/bin:/usr/sbin:/sbin'});assert q.returncode==1 and not q.stdout.strip() and not q.stderr.strip(),'Original database not demonstrably closed; stop without reading'
s=sha(db);c=sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True);c.row_factory=sqlite3.Row;c.execute('pragma query_only=ON')
rows=lambda sql,*args:[dict(x) for x in c.execute(sql,args)]
one=lambda sql,*args:c.execute(sql,args).fetchone()[0]
assert one('PRAGMA integrity_check')=='ok' and not rows('PRAGMA foreign_key_check')
safety={k:one(sql) for k,sql in b['safetyCheckSql'].items()};assert safety==b['safetyCounts'] and all(x==0 for x in safety.values()),safety
newProtection={t:{'count':len(rs),'sha256':can(rs)} for t in b['protectedTableHashes'] for rs in [rows('SELECT * FROM '+t+' ORDER BY rowid')]};assert newProtection==b['protectedTableHashes'],{k:(b['protectedTableHashes'][k],newProtection[k])for k in newProtection if newProtection[k]!=b['protectedTableHashes'][k]}
p=rows('SELECT * FROM bot_budget_revisions ORDER BY rowid');old=b['appendOnlyTableBefore']['bot_budget_revisions'];assert len(p)==old['count']+1 and p[:-1]==old['rows'] and can(p[:-1])==old['sha256']
assert p[1]['ordinal']==2 and p[1]['id']!=p[0]['id'] and p[1]['work_id']==b['workScope']['workId'] and p[1]['actor_ref']=='local-user';assert json.loads(p[1]['policy_json'])=={'maxManagedTurns':7,'estimateLimit':None,'hardMoneyLimit':None};assert p[1]['reason']==b['actualUiExpected']['reason'];assert p[1]['digest']=='7434fd538fbf645da03a78250c36071bbbe7e017b0a7ea00d1f02af13434d879'
e=rows('SELECT * FROM bot_work_events ORDER BY rowid');before=b['appendOnlyTableBefore']['bot_work_events'];assert len(e)==before['count']+1 and can(e[:-1])==before['sha256'];latest=e[-1];assert latest['seq']>before['lastSeq'] and latest['kind']=='budget-policy-revised' and latest['authority']=='local-user' and latest['causation_id']==p[1]['id'] and latest['work_id']==b['workScope']['workId'] and latest['work_run_id']==b['workScope']['workRunId'];assert json.loads(latest['payload_json'])=={'oldRevisionId':p[0]['id'],'newRevisionId':p[1]['id'],'policyDigest':p[1]['digest'],'reason':p[1]['reason']}
for a in b['allArtifacts']:
 f=Path(a['physicalOriginal']['path']);assert f.resolve()==f and not f.is_symlink() and f.is_relative_to(data) and f.stat().st_size==a['physicalOriginal']['bytes'] and sha(f)==a['physicalOriginal']['sha256']
c.close();assert sha(db)==s and list(data.glob('smartdd.db*'))==[db]
out={'scope':'Independent immutable AFTER genuine UI save. Requires coordinator exact actual original App exit and ports proof separately; this is only physical database adjudication, does not create E evidence.','samePhysicalDB':str(db),'inode':str(db.stat().st_ino),'priorDBSHA256':b['dbSHA256'],'postDBSHA256':s,'postImmutableUnchanged':True,'originalAllProtectedRowsUnchanged':True,'protectedTableHashes':newProtection,'safetyCounts':safety,'priorPolicy':p[0],'newUserPolicy':p[1],'soleNewWorkEvent':latest,'originalV1':b['originalV1']['physicalOriginal'],'oldIssuedOperations':len(b['originalBudgetOperations']),'pauseUnchanged':True,'noNewBusinessOrNativeActions':True}
path=ROOT/'A069-E-after-immutable.json';path.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n');print(json.dumps({k:out[k] for k in ['samePhysicalDB','inode','priorDBSHA256','postDBSHA256','originalAllProtectedRowsUnchanged','newUserPolicy','soleNewWorkEvent','oldIssuedOperations','pauseUnchanged','noNewBusinessOrNativeActions']},ensure_ascii=False,indent=2))
