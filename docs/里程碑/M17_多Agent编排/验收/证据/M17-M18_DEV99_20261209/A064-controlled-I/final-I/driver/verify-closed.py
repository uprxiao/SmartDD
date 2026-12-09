"""Read-only independent closure audit over this one fresh exact test root.
No product App, network, process termination or test evidence rewriting.
"""
from pathlib import Path
import sys,json,hashlib,sqlite3,subprocess,os,datetime
ROOT=Path('/private/tmp/willyou-a064-dev98-final-10qnk6xh')
DB=ROOT/'userData/smartdd.db'
E=ROOT/'evidence'
def read(p): return json.loads(p.read_text())
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def fileid(p):
 st=p.stat()
 return {'device':str(st.st_dev),'inode':str(st.st_ino)}
mode=sys.argv[1]
assert mode in ('seed','successor')
assert ROOT.resolve()==ROOT and DB.resolve()==DB and DB.is_file() and not DB.is_symlink()
seedp=E/'A064-original-seed.json';seed=read(seedp)
assert seed['fixtureRoot']==str(DB.parent)
phase=read(DB.parent/('cleanup-original.json' if mode=='seed' else 'cleanup-successor.json'))
assert phase['root']==str(DB.parent) and phase['databaseClosed'] is True
assert phase['actualAppLaunchCount']==phase['providerCalls']==phase['osNativeSpawnCount']==0
assert fileid(DB)==seed['physicalDb']
assert (E/f'vitest-{mode}.exit').read_text().strip()=='0'
report=read(E/f'vitest-{mode}.json')
assert report['numFailedTests']==0 and report['numPassedTests']==1
assert not Path(str(DB)+'-wal').exists() and not Path(str(DB)+'-shm').exists()
pid=phase['workerPid'];assert isinstance(pid,int) and pid>0
if mode=='seed': assert pid==seed['oldWorkerPid']
else: assert pid!=seed['oldWorkerPid']
receipt=E/f'coordinator-physical-{mode}.json'
assert receipt.is_file() and not receipt.is_symlink()
physical=read(receipt)
assert physical['workerPID']==pid and physical['dbPath']==str(DB)
assert physical['psStatus']==1 and physical['lsofStatus']==1
assert physical['psNoOutput'] is True and physical['lsofNoOutput'] is True
assert physical['dbSHA256']==sha(DB)
assert physical['physicalDb']==fileid(DB)
before=sha(DB)
c=sqlite3.connect(DB.as_uri()+'?mode=ro',uri=True)
c.row_factory=sqlite3.Row;c.execute('pragma query_only=on')
def rows(sql,*params): return [dict(r) for r in c.execute(sql,params)]
def scalar(sql,*params): return c.execute(sql,params).fetchone()[0]
def one(sql,*params):
 r=rows(sql,*params);assert len(r)==1,(sql,r);return r[0]
def key(t):
 return {'taskId':t['task_id'],'turnId':t['turn_id'],'clientInputId':t['client_input_id'],'sourceKind':t['source_kind'],'acceptedAt':t['accepted_at'],'inputSHA256':hashlib.sha256(t['input_ref'].encode()).hexdigest()}
assert scalar('PRAGMA integrity_check')=='ok' and not rows('PRAGMA foreign_key_check')
safety={
 'app_secrets':scalar('SELECT count(*) FROM app_secrets'),
 'ai_providers':scalar('SELECT count(*) FROM ai_providers'),
 'persistedNativeQualification':scalar('SELECT count(*) FROM bot_native_profile_probes'),
 'activeNativeRows':scalar('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL'),
 'unknownTurns':scalar("SELECT count(*) FROM agent_turns WHERE status='unknown'"),
 'unknownAdmissions':scalar("SELECT count(*) FROM bot_admissions WHERE state='unknown'"),
 'unknownAttempts':scalar("SELECT count(*) FROM bot_execution_attempts WHERE state='unknown'"),
}
assert all(v==0 for v in safety.values()),safety
turns=[]
for name in ('W1','W2','O'):
 ref=seed[name]
 t=one('SELECT task_id,turn_id,client_input_id,source_kind,status,run_id,native_turn_id,started_at,ended_at,accepted_at,input_ref FROM agent_turns WHERE task_id=? AND turn_id=?',ref['originalKey']['taskId'],ref['originalKey']['turnId'])
 assert key(t)==ref['originalKey']
 assert t['status']==(('completed' if name=='W1' else 'canceled') if mode=='successor' else 'accepted')
 if mode=='seed' or name!='W1':
  assert t['run_id'] is t['native_turn_id'] is t['started_at'] is None
  assert scalar('SELECT count(*) FROM capability_runs WHERE task_id=?',t['task_id'])==0
 if mode=='seed': assert t['ended_at'] is None
 else: assert t['ended_at']
 result={'key':key(t),'status':t['status'],'runId':t['run_id'],'nativeTurnId':t['native_turn_id'],'startedAt':t['started_at'],'endedAt':t['ended_at']}
 if name!='O':
  w=one('SELECT id,work_id,state,version,current_plan_revision_id,ended_at FROM bot_work_runs WHERE id=? AND work_id=?',ref['runId'],ref['workId'])
  assert w['current_plan_revision_id']==ref['planId']
  assert w['state']==(('delivered' if name=='W1' else 'cancelled') if mode=='successor' else 'running')
  a=one('SELECT id,sequence,state,reason,task_id,turn_id,run_id,budget_operation_id FROM bot_admissions WHERE id=?',ref['admission']['id'])
  assert a['sequence']==ref['admission']['sequence'] and a['task_id']==ref['childTaskId'] and a['turn_id']==ref['turnId']
  assert a['state']==(('released' if name=='W1' else 'cancelled') if mode=='successor' else ('claimed' if name=='W1' else 'queued'))
  at=one('SELECT id,work_id,work_run_id,state,request_key,agent_task_id,agent_attempt_id,delegation_id,agent_turn_id,settled_at FROM bot_execution_attempts WHERE id=?',ref['attemptId'])
  assert at['request_key']==ref['attemptRequestKey'] and at['agent_task_id']==ref['childTaskId'] and at['agent_attempt_id']==ref['agentAttemptId'] and at['delegation_id']==ref['delegationId']
  decisions=rows('SELECT id,request_key,action,receipt_json FROM bot_work_decisions WHERE work_run_id=? ORDER BY rowid',ref['runId'])
  assert len(decisions)==(1 if mode=='successor' else 0)
  if decisions: assert decisions[0]['action']==('continue' if name=='W1' else 'cancel')
  result.update(work=w,admission=a,attempt=at,decisions=decisions)
 else:
  assert scalar('SELECT count(*) FROM bot_work_actor_bindings WHERE task_id=?',t['task_id'])==0
  assert scalar('SELECT count(*) FROM bot_admissions WHERE task_id=?',t['task_id'])==0
 turns.append(result)
open_turns=rows("SELECT task_id,turn_id,status,run_id,native_turn_id FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown') ORDER BY rowid")
open_admissions=rows("SELECT id,state,task_id,turn_id,owner_epoch,run_id FROM bot_admissions WHERE state IN ('queued','claimed','unknown') ORDER BY sequence")
open_work=rows("SELECT id,work_id,state FROM bot_work_runs WHERE ended_at IS NULL ORDER BY rowid")
pending_delegations=rows("SELECT delegation_id,parent_task_id,child_task_id,delivery_state FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent') ORDER BY rowid")
if mode=='seed':
 assert {r['turn_id'] for r in open_turns}==set(seed['expectedAccepted'])
 assert len(open_admissions)==2 and {r['id'] for r in open_admissions}=={seed['W1']['admission']['id'],seed['W2']['admission']['id']}
 assert set(r['id'] for r in open_work)=={seed['W1']['runId'],seed['W2']['runId']}
 assert not any(r['run_id'] or r['native_turn_id'] for r in open_turns)
 assert all(r['child_task_id'] in {seed['W1']['childTaskId'],seed['W2']['childTaskId']} for r in pending_delegations)
else:
 assert not open_turns and not open_admissions and not open_work and not pending_delegations
c.close()
after=sha(DB);assert after==before
assert not Path(str(DB)+'-wal').exists() and not Path(str(DB)+'-shm').exists()
record={'checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'phase':mode,'scope':'controlled I only; no actual native history or qualification; no actual App','workerPID':pid,'actualWorkerExited':True,'noFileHolder':True,'dbSHA256':before,'dbSameBeforeAfter':True,'physicalDb':fileid(DB),'originalSeedSHA':sha(seedp),'coordinatorPhysicalProofSHA':sha(receipt),'cleanupSHA':sha(DB.parent/('cleanup-original.json' if mode=='seed' else 'cleanup-successor.json')),'testReportSHA':sha(E/f'vitest-{mode}.json'),'testLogSHA':sha(E/f'vitest-{mode}.log'),'safety':safety,'originalTurns':turns,'pendingKnownNeverIssuedAtSeed':open_turns,'openAdmissionsAtSeed':open_admissions,'openWorkAtSeed':open_work,'pendingDelegationsAtSeed':pending_delegations,'retainedPhysicalDB':str(DB),'reopenAllowedOnlySuccessorControlledIfSeed':mode=='seed','neverAppQualification':True}
out=E/('A064-old-close.json' if mode=='seed' else 'A064-final-close.json')
assert not out.exists()
out.write_text(json.dumps(record,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'output':str(out),'sha256':sha(out),'workerPID':pid,'physicalDb':record['physicalDb'],'safety':safety,'phase':mode},indent=2))
