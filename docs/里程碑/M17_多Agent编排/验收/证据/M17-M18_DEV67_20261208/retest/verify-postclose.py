"""Read only exact new A060 private DB after its own worker closed.
Run once per mode after Vitest has actually exited. A successful lsof/ps absence
requires actual status 1 and no diagnosis; no DB is touched before that point.
Never compatible with prior red/other private roots.
"""
from pathlib import Path
from datetime import datetime,timezone
import subprocess, re, hashlib, json, sqlite3, sys
ROOT=Path('/private/tmp/willyou-a060-retest-LwcJtF')
E=ROOT/'evidence'
assert ROOT.resolve()==ROOT and E.resolve()==E
MODE=sys.argv[1]
assert MODE in ('seed','successor') and len(sys.argv)==2
def sha(x):
    if isinstance(x,Path): x=x.read_bytes()
    if isinstance(x,str): x=x.encode()
    return hashlib.sha256(x).hexdigest()
def load(p):
    assert p.resolve()==p and p.is_file()
    return json.loads(p.read_text())
seedfile=E/'A060-original-seed.json'
seed=load(seedfile)
actual=Path(seed['fixtureRoot'])
assert actual.resolve()==actual and actual.parent.parent==ROOT/'tmp' and re.fullmatch('case-[A-Za-z0-9]+',actual.parent.name) and actual.name=='userData'
db=actual/'smartdd.db'
assert db.resolve()==db and db.is_file()
old_pid=seed['oldWorkerPid']
if MODE=='seed':
    worker=old_pid
    receipt_file=E/'A060-original-physical-release.json'
    cleanup=actual/'cleanup-original.json'
    report=ROOT/'vitest-seed.json'
    exit_file=ROOT/'vitest-seed.exit'
else:
    proof=load(E/'A060-successor-positive.json')
    old_release=load(E/'A060-original-physical-release.json')
    assert old_release['workerPID']==old_pid and old_release['actualWorkerExited'] and old_release['noFileHolder']
    assert proof['oldWorkerPID']==old_pid and proof['seedSHA256']==sha(seedfile) and proof['fixtureRoot']==seed['fixtureRoot'] and proof['physicalDb']==seed['physicalDb']
    worker=proof['newWorkerPID']
    assert worker!=old_pid
    receipt_file=E/'A060-successor-physical-release.json'
    cleanup=actual/'cleanup-successor.json'
    report=ROOT/'vitest-successor.json'
    exit_file=ROOT/'vitest-successor.exit'
assert not receipt_file.exists()
report_info=load(report)
assert report_info['success'] is True and report_info['numPassedTests']==1 and report_info['numFailedTests']==0 and report_info['numFailedTestSuites']==0
if MODE=='seed':
    # The actual two-phase runner completed and wrote original passing JSON;
    # a surrounding zsh assignment to its readonly 'status' variable lost
    # the exit code after the runner returned. Keep the raw wrapper failure,
    # require real closed physical owner below, never fabricate runner exit0.
    wrapper=load(ROOT/'vitest-seed-wrapper-observation.json')
    assert wrapper['outerShellExitCode']==1 and wrapper['rawToolOutput']=='zsh:5: read-only variable: status' and wrapper['runnerExitCodeCaptured'] is None
    assert wrapper['originalTestReportSHA256']==sha(report) and wrapper['originalTestLogSHA256']==sha(ROOT/'vitest-seed.log')
else:
    assert exit_file.read_text().strip()=='0'
c=load(cleanup)
assert c['root']==str(actual) and c['workerPid']==worker and c['databaseClosed'] and not c['walExists'] and not c['shmExists']
for name in ('explicitQueueCancellationCount','osNativeSpawnCount','actualAppLaunchCount','providerCalls'): assert c[name]==0
def absence(args):
    r=subprocess.run(args,capture_output=True,text=True,timeout=15)
    assert r.returncode==1 and not r.stderr.strip(), (args[0],r.returncode,r.stderr[:500])
    assert not r.stdout.strip(), (args[0],r.stdout[:500])
    return r.returncode
assert isinstance(worker,int) and worker>0 and isinstance(old_pid,int) and old_pid>0
pstat=absence(['/bin/ps','-p',str(worker),'-o','pid='])
if MODE=='successor': absence(['/bin/ps','-p',str(old_pid),'-o','pid='])
lstat=absence(['/usr/sbin/lsof','-t',str(db)])
def no_sidecar(): return all(not (actual/f'smartdd.db-{ext}').exists() for ext in ('wal','shm','journal'))
assert no_sidecar()
phys=lambda p:{'device':str(p.stat().st_dev),'inode':str(p.stat().st_ino)}
assert phys(db)==seed['physicalDb']
digest=sha(db)
con=sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True)
con.row_factory=sqlite3.Row
def allrows(sql,*args):return [dict(r) for r in con.execute(sql,args)]
def row(sql,*args):
    r=allrows(sql,*args); assert len(r)==1; return r[0]
def one(sql,*args):return con.execute(sql,args).fetchone()[0]
def count(tab,condition='TRUE'): return one(f'SELECT count(*) FROM {tab} WHERE {condition}')
try:
    assert one('PRAGMA integrity_check')=='ok'
    assert not allrows('PRAGMA foreign_key_check')
    turn=row('SELECT task_id,turn_id,client_input_id,status,source_kind,run_id,native_turn_id,started_at,ended_at,accepted_at,input_ref FROM agent_turns WHERE turn_id=?',seed['originalTurn']['turnId'])
    turn['inputRefSHA256']=sha(turn.pop('input_ref'))
    assert turn['task_id']==seed['childTaskId'] and turn['client_input_id']==seed['originalTurn']['clientInputId'] and turn['accepted_at']==seed['originalTurn']['acceptedAt'] and turn['inputRefSHA256']==seed['originalTurn']['inputRefSHA256'] and turn['source_kind']=='delegation'
    ad=row('SELECT id,sequence,task_id,turn_id,state,reason,owner_epoch,run_id,budget_operation_id FROM bot_admissions WHERE id=?',seed['originalAdmission']['id'])
    assert ad['sequence']==seed['originalAdmission']['sequence'] and ad['task_id']==turn['task_id'] and ad['turn_id']==turn['turn_id'] and ad['budget_operation_id']==seed['originalBudget']['id']
    budget=row('SELECT id,task_id,turn_id,state,issued_at,operation_key,settled_at,usage_json FROM bot_budget_operations WHERE id=?',seed['originalBudget']['id'])
    assert budget['task_id']==turn['task_id'] and budget['turn_id']==turn['turn_id'] and budget['operation_key']==seed['originalBudget']['operationKey']
    usage=budget.pop('usage_json'); budget['outcome']=json.loads(usage).get('outcome') if usage else None
    work=row('SELECT id,work_id,state,version,current_plan_revision_id FROM bot_work_runs WHERE id=?',seed['runId'])
    assert work['work_id']==seed['workId'] and work['current_plan_revision_id']==seed['planId']
    attempt=row('SELECT id,state,agent_task_id,agent_attempt_id,agent_turn_id,agent_run_id,request_key,delegation_id FROM bot_execution_attempts WHERE id=?',seed['attemptId'])
    assert attempt['agent_task_id']==turn['task_id'] and attempt['agent_attempt_id']==seed['actualOriginalAgentAttempt']['attempt_id'] and attempt['request_key']==seed['attemptRequestKey']
    issue=one("SELECT count(*) FROM bot_work_events WHERE work_id=? AND kind='native-turn-issue-authorized' AND causation_id=?",seed['workId'],ad['id'])
    zero={n:count(n) for n in ('app_secrets','ai_providers','ai_run_configs','capability_run_processes','capability_run_activities','agent_requests')}
    assert not any(zero.values())
    safety={'activeRuns':count('capability_runs','ended_at IS NULL'),'openTurns':count('agent_turns',"status IN ('accepted','dispatching','started')"),'unknownTurns':count('agent_turns',"status='unknown'"),'queuedDelegations':count('agent_delegations',"delivery_state IN ('queued','running','queued_for_parent')"),'unresolvedAdmissions':count('bot_admissions',"state IN ('queued','claimed','unknown')"),'unresolvedBudget':count('bot_budget_operations',"state IN ('reserved','issued','unknown')")}
    if MODE=='seed':
        assert turn['status']=='accepted' and all(turn[k] is None for k in ('run_id','native_turn_id','started_at','ended_at')) and ad['state']=='claimed' and ad['owner_epoch']==seed['oldEpoch'] and ad['run_id'] is None and budget['state']=='reserved' and budget['issued_at'] is None and issue==0
        assert work['state']=='running' and safety=={'activeRuns':0,'openTurns':1,'unknownTurns':0,'queuedDelegations':1,'unresolvedAdmissions':1,'unresolvedBudget':1}
        assert c['queueBeforeClose']==[{'taskId':turn['task_id'],'turnId':turn['turn_id'],'clientInputId':turn['client_input_id']}]
    else:
        assert turn['status']=='completed' and turn['started_at'] and turn['ended_at'] and turn['native_turn_id'] and turn['run_id'] and ad['state']=='released' and budget['state']=='settled' and budget['issued_at'] and budget['settled_at'] and budget['outcome']=='issued-terminal' and issue==1
        assert work['state']=='delivered' and not any(safety.values()) and c['queueBeforeClose']==[]
        assert attempt['state']=='completed' and attempt['agent_turn_id']==turn['turn_id'] and attempt['agent_run_id']==turn['run_id']
        assert one('SELECT count(*) FROM agent_delegation_attempts')==1 and one('SELECT count(*) FROM agent_delegations')==1
        assert one('SELECT count(*) FROM bot_work_decisions WHERE work_run_id=? AND id=? AND action=?',seed['runId'],proof['decision']['id'],'continue')==1
        assert one('SELECT count(*) FROM bot_actual_results WHERE work_run_id=? AND task_id=? AND actual_attempt_id=? AND state=?',seed['runId'],turn['task_id'],attempt['agent_attempt_id'],'consumed')==1
        assert one("SELECT count(*) FROM agent_turns WHERE task_id=? AND client_input_id=? AND status='completed'",seed['leadTaskId'],'result-'+attempt['agent_attempt_id'])==1
finally:
    con.close()
assert sha(db)==digest and phys(db)==seed['physicalDb'] and no_sidecar()
result={'checkedAt':datetime.now(timezone.utc).isoformat(),'workerPID':worker,'actualWorkerExited':True,'psStatus':pstat,'noFileHolder':True,'lsofStatus':lstat,'dbSHA256':digest,'physicalDb':phys(db),'fixtureRoot':str(actual),'originalSeedSHA256':sha(seedfile),'oldCleanupSHA256':sha(cleanup),'integrity':'ok','foreignKeys':'ok','originalAccepted':turn,'originalAdmission':ad,'originalBudget':budget,'originalAttempt':attempt,'workState':work,'safety':safety,'safetyZeroCounts':zero,'exactOriginalIssueCount':issue,'mode':MODE,'noOldUnknownOrAppBoot':True,'sameBytesBeforeAfterIndependentRead':True,'resultSHA256':sha(report)}
if MODE=='seed':
    result.update(zeroOldChildIssuanceOrProcess=True,onlyCurrentNewFixtureAllowedForSuccessor=True,originalClaim=ad,originalReservedBudget=budget)
else:
    result.update(oldWorkerPID=old_pid,oldDBSHA256=old_release['dbSHA256'],successorResultSHA256=sha(E/'A060-successor-positive.json'),allExactOriginalIdentity=True)
receipt_file.write_text(json.dumps(result,indent=2)+'\n')
print(receipt_file,sha(receipt_file))
