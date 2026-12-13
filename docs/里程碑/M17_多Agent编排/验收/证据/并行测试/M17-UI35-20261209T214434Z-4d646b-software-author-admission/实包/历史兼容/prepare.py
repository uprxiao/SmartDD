import hashlib
import json
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
import sys

root = Path(__file__).resolve().parent
source = Path('/private/tmp/willyou-a033-recovery-code.qGaZtbav/environment-proof-final')
data = source/'BLOCKED'/'userData'
wanted = data/'smartdd.db'
appdata = root/'userData'
private_db = appdata/'smartdd.db'
out = root/'evidence'
files = ('smartdd.db', 'smartdd.db-wal', 'smartdd.db-shm')
digest = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
read = lambda folder,name: json.loads((folder/name).read_text())
old_seed, retry = read(source/'evidence','seed-BLOCKED.json'),read(source/'evidence','same-qa-retry.json')
assert Path(old_seed['data']).resolve(strict=True)==data
assert Path(old_seed['candidate']['path']).resolve(strict=True).is_relative_to(source/'BLOCKED' / '.willyou')
assert wanted.resolve(strict=True)==wanted and wanted.stat().st_nlink==1
assert not any((data/f).exists() for f in files[1:])
assert digest(wanted)==old_seed['dbSha256']
assert retry['authorVersion']==old_seed['candidate']['ref']
assert retry['sha']==old_seed['candidate']['commit']
assert retry['result']['reviewerId']==retry['originalReview']['reviewerId']
assert retry['result']['targetVersionId']==retry['originalReview']['targetVersionId']==retry['authorVersion']['versionId']
assert retry['result']['targetDigest']==retry['originalReview']['targetDigest']==retry['authorVersion']['digest']
assert retry['result']['targetArtifactId']==retry['originalReview']['targetArtifactId']==retry['authorVersion']['artifactId']
assert retry['result']['verdict']=='PASS' and retry['originalReview']['verdict']=='BLOCKED'
assert retry['previousTurn']!=retry['newTurn'] and retry['previousAttempt']!=retry['newAttempt']

def source_tree():
 result={}
 for n in ('bot-content','bot-work-content'):
  folder=data/n
  assert folder.resolve(strict=True)==folder
  for p in folder.rglob('*'):
   assert not p.is_symlink()
   if p.is_file():result[str(p.relative_to(data))]=digest(p)
 return result

def still_source():
 assert not subprocess.run(['/usr/sbin/lsof','-t','-nP',str(wanted)],capture_output=True,text=True,timeout=5).stdout
 assert digest(wanted)==old_seed['dbSha256']
 assert not any((data/f).exists() for f in files[1:])
 candidate=Path(old_seed['candidate']['path'])
 assert digest(candidate)==old_seed['candidate']['tallySha256']
 gitEnv={'PATH':'/usr/bin:/bin','HOME':str(root/'home'),'GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null',
         'GIT_ALLOW_PROTOCOL':'','GIT_TERMINAL_PROMPT':'0','TMPDIR':str(root/'tmp')}
 def git(*args):return subprocess.check_output(['/usr/bin/git','--no-optional-locks','-C',str(candidate.parent),
   '-c','core.hooksPath=/dev/null','-c','protocol.allow=never',*args],encoding='utf-8',timeout=5,env=gitEnv).strip()
 assert git('rev-parse','HEAD')==retry['sha'] and git('status','--porcelain=v1')==''
 return {'databaseSha256':digest(wanted),'contentTree':source_tree(),'sourceCandidateSha256':digest(candidate),'commit':retry['sha']}

def observe(db, *, immutable):
 conn=sqlite3.connect(db.as_uri()+'?mode=ro'+('&immutable=1' if immutable else ''),uri=True)
 conn.row_factory=sqlite3.Row
 def rows(sql,args=()):return [dict(row) for row in conn.execute(sql,args)]
 def count(sql,args=()):return conn.execute(sql,args).fetchone()[0]
 run=old_seed['workRunId']
 refs=(retry['originalReview'],retry['result'])
 reviews=[]
 for ref in refs:
  actual=rows('SELECT id,work_run_id,attempt_id,target_version_id,target_digest,reviewer_id,report_version_id,verdict FROM bot_review_receipts WHERE id=?',(ref['id'],))
  assert actual==[{'id':ref['id'],'work_run_id':run,'attempt_id':ref['attemptId'],'target_version_id':ref['targetVersionId'],
    'target_digest':ref['targetDigest'],'reviewer_id':ref['reviewerId'],'report_version_id':ref['reportVersionId'],'verdict':ref['verdict']}]
  reviews.extend(actual)
 attempts=rows("SELECT id,ordinal,reason,agent_task_id,agent_turn_id,member_id,member_revision_id,contract_digest,plan_revision_id,previous_attempt_id,state FROM bot_execution_attempts WHERE work_run_id=? AND node_key='qa' ORDER BY ordinal",(run,))
 assert len(attempts)==2 and [a['id'] for a in attempts]==[retry['previousAttempt'],retry['newAttempt']]
 assert all(a['agent_task_id']==retry['sameReviewTask'] and a['member_id']==ref['reviewerId'] for a,ref in zip(attempts,refs))
 assert [a['agent_turn_id'] for a in attempts]==[retry['previousTurn'],retry['newTurn']]
 assert attempts[1]['reason']=='verification-retry' and attempts[1]['previous_attempt_id']==attempts[0]['id']
 assert all(attempts[0][field]==attempts[1][field] for field in ('member_revision_id','contract_digest','plan_revision_id'))
 target=rows('SELECT a.current_version_id,v.id,v.ordinal,v.digest FROM bot_artifacts a JOIN bot_artifact_versions v ON v.artifact_id=a.id WHERE a.id=? ORDER BY v.ordinal',(retry['authorVersion']['artifactId'],))
 assert target==[{'current_version_id':retry['authorVersion']['versionId'],'id':retry['authorVersion']['versionId'],'ordinal':1,'digest':retry['authorVersion']['digest']}]
 failures=rows("SELECT causation_id,json_extract(payload_json,'$.failures.count') AS count FROM bot_work_events WHERE work_run_id=? AND kind='independent-review-receipt' AND causation_id IN (?,?) ORDER BY seq",(run,*[ref['id'] for ref in refs]))
 assert failures==[{'causation_id':ref['id'],'count':0} for ref in refs]
 table_hashes={}
 for table in ('bot_execution_attempts','bot_review_receipts','bot_artifacts','bot_operation_evidence','bot_work_decisions'):
  rows_here=rows('SELECT * FROM '+table+' WHERE work_run_id=? ORDER BY rowid',(run,))
  table_hashes[table]={'count':len(rows_here),'sha256':hashlib.sha256(json.dumps(rows_here,ensure_ascii=False,sort_keys=True).encode()).hexdigest()}
 issuance={'agentTasks':count('SELECT count(*) FROM agent_tasks'),'agentTurns':count('SELECT count(*) FROM agent_turns'),
  'delegations':count('SELECT count(*) FROM agent_delegations'),'capabilityRuns':count('SELECT count(*) FROM capability_runs'),
  'nativeProfileProbes':count('SELECT count(*) FROM bot_native_profile_probes'),
  'verificationStarted':count("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='software-verification-started'",(run,)),
  'verificationFinished':count("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='software-verification-finished'",(run,)),
  'authorizedNativeTurns':count("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='native-turn-issue-authorized'",(run,))}
 qcheck,foreign=count('PRAGMA quick_check'),rows('PRAGMA foreign_key_check')
 status=rows('SELECT id,state,version FROM bot_work_runs WHERE id=?',(run,))
 no_credentials=count('SELECT count(*) FROM ai_providers')+count('SELECT count(*) FROM app_secrets')==0
 no_active=count('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL')==0
 no_open_turn=count("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')")==0
 assert qcheck=='ok' and foreign==[] and no_credentials and no_active and no_open_turn
 conn.close()
 return {'run':status,'actualReviews':reviews,'attempts':attempts,'authorV1':target,'failureCycles':failures,'tables':table_hashes,'issuanceCounts':issuance,
         'quickCheck':qcheck,'foreignKeyProblems':foreign,'noCredentials':no_credentials,'noActiveNativeTurn':no_active and no_open_turn}

if sys.argv[1]=='--prepare':
 assert not private_db.exists()
 snapshot=still_source()
 original=observe(wanted,immutable=True)
 shutil.copyfile(wanted,private_db)
 private_db.chmod(0o600)
 for n in ('bot-content','bot-work-content'):
  shutil.copytree(data/n,appdata/n,copy_function=shutil.copyfile)
 assert digest(private_db)==snapshot['databaseSha256']
 assert snapshot==still_source()
 assert observe(private_db,immutable=True)==original
 seed={'root':str(root),'data':str(appdata),'input':str(wanted),'projectRoot':old_seed['project'],'heads':snapshot,
       'seed':old_seed,'retry':retry,'baseline':original}
 (out/'seed.json').write_text(json.dumps(seed,ensure_ascii=False,indent=2)+'\n')
 print(json.dumps({'root':str(root),'work':old_seed['workId'],'run':old_seed['workRunId'],'authorV1':retry['authorVersion']['versionId'],
   'reviewerTask':retry['sameReviewTask'],'sha':retry['sha'],'dbSha256':snapshot['databaseSha256'],'originalReviews':original['actualReviews'],
   'appStarted':False},ensure_ascii=False))
elif sys.argv[1]=='--preflight':
 seed=read(out,'seed.json')
 assert seed['heads']==still_source()
 assert seed['baseline']==observe(private_db,immutable=True)
 assert digest(private_db)==seed['heads']['databaseSha256']
 print(json.dumps(seed['baseline']))
elif sys.argv[1]=='--closed':
 seed=read(out,'seed.json')
 assert seed['heads']==still_source()
 assert not subprocess.run(['/usr/sbin/lsof','-t','-nP',str(private_db)],capture_output=True,text=True,timeout=5).stdout
 originals={name:digest(appdata/name) for name in files if (appdata/name).exists()}
 backup=root/'isolated-shutdown-readonly'
 backup.mkdir(mode=0o700)
 for name in originals:shutil.copyfile(appdata/name,backup/name)
 actual=observe(backup/'smartdd.db',immutable=False)
 assert {name:digest(appdata/name) for name in originals}==originals
 a,b=(dict(x) for x in (actual,seed['baseline']))
 a.pop('run');b.pop('run')
 assert a==b
 print(json.dumps({'closedAppClone':actual,'sourceTreeBeforeAfter':seed['heads'],'cloneFilesBeforeAfter':originals},ensure_ascii=False))
else:raise SystemExit('Unrecognized protected read-only preparation mode')
