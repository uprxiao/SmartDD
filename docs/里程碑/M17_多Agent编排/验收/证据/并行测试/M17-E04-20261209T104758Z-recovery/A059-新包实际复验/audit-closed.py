from hashlib import sha256
from pathlib import Path
import json
import re
import sqlite3
import subprocess
import shutil
import tempfile
import sys

root=Path(sys.argv[1]).resolve()
assert root.parent==Path('/private/tmp/willyou-m17-full-cd4lle9o')
assert re.fullmatch(r'a059-[A-Za-z0-9]+',root.name)
ref=json.loads((root/'fixture-contract.json').read_text())
a=json.loads((root/'actual-a059.json').read_text())
assert a['status']=='passed'
assert a['actualCrash']['signal']=='SIGKILL'
normal=a.get('normalExit',{})
normal_confirmed=normal.get('code')==0 and normal.get('signal') is None
assert normal_confirmed or a['normalExitError']=='Isolated App did not finish its normal exit'
assert len(a['owners'])==2
assert a['owners'][0]['pid']!=a['owners'][1]['pid'] and a['owners'][0]['instanceId']!=a['owners'][1]['instanceId']
for owner in a['owners']:
    check=subprocess.run(['/bin/ps','-p',str(owner['pid']),'-o','pid='],capture_output=True)
    assert check.returncode==1 and not check.stdout and not check.stderr
db=Path(ref['userData'])/'smartdd.db'
assert db.resolve()==db and str(db).startswith('/private/tmp/willyou-')
files=[db,*[p for p in (db.with_suffix('.db-wal'),db.with_suffix('.db-shm')) if p.exists()]]
digests={p.name:sha256(p.read_bytes()).hexdigest() for p in files}
lsof=subprocess.run(['/usr/sbin/lsof','-F','p','--',*(str(p) for p in files)],capture_output=True,timeout=8)
assert lsof.returncode in (0,1) and not lsof.stdout and not lsof.stderr
with tempfile.TemporaryDirectory(dir=root,prefix='cold-audit-') as temp:
    copy=Path(temp)/db.name
    for p in files:
        if p==db or p.name.endswith('-wal'):
            shutil.copyfile(p,copy.parent/p.name)
    conn=sqlite3.connect(copy)
    conn.execute('PRAGMA query_only=1')
    conn.row_factory=sqlite3.Row
    assert conn.execute('PRAGMA quick_check').fetchone()[0]=='ok'
    assert not conn.execute('PRAGMA foreign_key_check').fetchall()
    owner_rows=conn.execute('SELECT instance_id,owner_pid,owner_started_at FROM business_host_epochs ORDER BY rowid').fetchall()
    assert len(owner_rows)>=2
    last=owner_rows[-2:]
    assert [(r['instance_id'],r['owner_pid'],r['owner_started_at']) for r in last]==[(r['instanceId'],r['pid'],r['startedAt']) for r in a['owners']]
    run=conn.execute('SELECT id,state,version FROM bot_work_runs WHERE id=?',(ref['workRunId'],)).fetchone()
    assert run['state']=='awaiting-continue'
    turns=conn.execute('SELECT turn_id,task_id,client_input_id,input_ref,source_kind,run_id,native_turn_id,status,error_code FROM agent_turns WHERE turn_id IN (?,?) ORDER BY turn_id',(ref['yTurnId'],ref['zTurnId'])).fetchall()
    assert len(turns)==2
    assert {r['turn_id']:r['status'] for r in turns}=={ref['yTurnId']:'unknown',ref['zTurnId']:'accepted'}
    def safe_key(row):
        v=dict(row)
        v['inputSha256']=sha256(v.pop('input_ref').encode()).hexdigest()
        return v
    exact=[safe_key(row) for row in turns]
    assert [{k:v for k,v in row.items() if k not in ('status','error_code')} for row in exact]==a['originalKeys']['turns']
    admission=conn.execute('SELECT id,sequence,state,turn_id FROM bot_admissions WHERE turn_id IN (?,?) ORDER BY sequence',(ref['yTurnId'],ref['zTurnId'])).fetchall()
    assert len(admission)==2 and [r['turn_id'] for r in admission]==[ref['yTurnId'],ref['zTurnId']]
    assert dict(admission[1])==next(r for r in a['originalKeys']['admissions'] if r['turn_id']==ref['zTurnId'])
    artifacts=conn.execute('SELECT id,artifact_id,digest FROM bot_artifact_versions ORDER BY rowid').fetchall()
    assert [dict(r) for r in artifacts]==a['originalKeys']['artifacts']
    final_by_phase=a['recoveryRecords'][-1]['dbState']
    count_queries={'decisions':'bot_work_decisions','runs':'bot_work_runs','tasks':'agent_tasks','turns':'agent_turns','reviews':'bot_review_receipts','providers':'ai_providers','secrets':'app_secrets'}
    counts={n:conn.execute('SELECT count(*) FROM '+table).fetchone()[0] for n,table in count_queries.items()}
    counts['charged']=conn.execute('SELECT count(*) FROM bot_budget_operations WHERE issued_at IS NOT NULL').fetchone()[0]
    assert all(v==final_by_phase[k] for k,v in counts.items())
    assert counts['providers']==counts['secrets']==0
    cap=conn.execute('SELECT count(*) FROM capability_runs').fetchone()[0]
    assert cap==ref['seedCapabilityRuns']
    events=conn.execute("SELECT COUNT(*) FROM bot_work_events WHERE work_run_id=? AND kind='work-waits-explicit-continue'",(ref['workRunId'],)).fetchone()[0]
    assert events==1
    conn.close()
assert digests=={p.name:sha256(p.read_bytes()).hexdigest() for p in files}
out={'caseId':'M17-A059','work':dict(run),'samePhysicalDatabaseDigests':sha256(db.read_bytes()).hexdigest(),
     'processesAbsent':True,'sameOriginalTurnKeysAndBytes':exact,'originalQueueAndAdmission': [dict(r) for r in admission],
     'originalArtifacts': len(artifacts),'verifiedDbOwners':[dict(r) for r in last],'counts':counts,
     'sqliteCheck':'ok','foreignKeyViolations':0,'databaseHolderAbsent':True,
     'originalExitSignal':a['actualCrash']['signal'],'normalExitConfirmed':normal_confirmed,
     'fallbackUsed':not normal_confirmed,'originalUnchangedFiles':digests,
     'realAppCapabilityRunCount':cap,'workWaitsContinueEventCount':events}
(root/'closed-a059-audit.json').write_text(json.dumps(out,indent=2,ensure_ascii=False)+'\n')
print(json.dumps({k:out[k] for k in ('processesAbsent','originalArtifacts','counts','sqliteCheck','databaseHolderAbsent')},ensure_ascii=False))
