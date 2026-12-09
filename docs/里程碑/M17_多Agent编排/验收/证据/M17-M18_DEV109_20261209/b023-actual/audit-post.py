"""Read-only adjudication of just this new B023 root after coordinator's owned App exits."""
from pathlib import Path
import os,sys,sqlite3,json,hashlib,subprocess,errno
p=Path(__file__).resolve().parent
assert p==Path('/private/tmp/willyou-dev109-b023.1NnA0Y')
f=json.loads((p/'fixture-result.json').read_text());e=json.loads((p/'fixture-execution.json').read_text());a=json.loads((p/'actual/result.json').read_text())
db=p/'userData/smartdd.db'
assert db.resolve(strict=True)==db and f['physicalData']==str(db.parent)
assert {'dev':str(db.stat().st_dev),'ino':str(db.stat().st_ino)}==e['dbIdentity']
assert a.get('exit',{}).get('exit',{}).get('code')==0 and a['exit']['exit']['signal'] is None
assert not a['exit']['rendererErrors'] and not a.get('cleanupError')
pid=a['target']['identity']['pid'];assert isinstance(pid,int) and pid>0
try:os.kill(pid,0)
except OSError as exc:assert exc.errno==errno.ESRCH
else:raise AssertionError('Original App PID still exists; do not open database')
assert not db.with_name(db.name+'-wal').exists() and not db.with_name(db.name+'-shm').exists()
holder=subprocess.run(['/usr/sbin/lsof','-t','--',str(db)],text=True,capture_output=True)
assert holder.returncode==1 and not holder.stdout.strip(), 'No holder required before immutable read'
sql=sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True);sql.row_factory=sqlite3.Row
try:
 q=lambda stmt,params=():[dict(x) for x in sql.execute(stmt,params)]
 count=lambda stmt,params=():sql.execute(stmt,params).fetchone()[0]
 quick=count('pragma quick_check');fk=q('pragma foreign_key_check');assert quick=='ok' and fk==[]
 safe={'workRuns':count('SELECT count(*) FROM bot_work_runs'),'agentTasks':count('SELECT count(*) FROM agent_tasks'),'capabilityRuns':count('SELECT count(*) FROM capability_runs'),'activeNative':count('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL'),'openTurns':count("SELECT count(*) FROM agent_turns WHERE status IN ('dispatching','started')"),'attempts':count('SELECT count(*) FROM bot_execution_attempts'),'delegations':count('SELECT count(*) FROM agent_delegations'),'secrets':count('SELECT count(*) FROM app_secrets'),'providers':count('SELECT count(*) FROM ai_providers'),'probes':count('SELECT count(*) FROM bot_native_profile_probes'),'admissions':count('SELECT count(*) FROM bot_admissions'),'budgetOps':count('SELECT count(*) FROM bot_budget_operations'),'newPlans':count('SELECT count(*) FROM bot_plan_nodes'),'usableProfiles':count("SELECT count(*) FROM ai_run_configs WHERE source!='legacy' OR provider_id IS NOT NULL")}
 assert safe=={'workRuns':0,'agentTasks':3,'capabilityRuns':3,'activeNative':0,'openTurns':0,'attempts':0,'delegations':0,'secrets':0,'providers':0,'probes':0,'admissions':0,'budgetOps':0,'newPlans':0,'usableProfiles':0}
 cases={c['label']:c for c in f['cases']};teams={t['label']:t for t in f['projects']}
 rows={};members={};checks={}
 steps={s['id']:s for s in a['steps']}
 amap={'M':'B023-M-real-physical-method','D':'B023-D-real-configuration-drift','U':'B023-U-real-accept-no-terminal-original-query'}
 for label,c in cases.items():
  rows[label]=q('SELECT id,work_id,client_request_id,intent_digest,state,receipt_id,reject_reason,work_run_id,input_json FROM bot_launch_preparations WHERE work_id=? ORDER BY prepared_at,id',(c['workId'],))
  assert all(x['work_run_id'] is None for x in rows[label])
  t=teams[label];members[label]=q('SELECT i.id,i.current_revision_id,r.revision_no,r.digest FROM bot_instances i JOIN bot_instance_revisions r ON r.id=i.current_revision_id WHERE i.id=? AND i.team_id=?',(t['workerId'],t['teamId']))
  assert len(members[label])==1
  team=q('SELECT config_revision,lead_instance_id FROM bot_teams WHERE id=? AND project_id=?',(t['teamId'],t['projectId']))
  assert len(team)==1 and team[0]['lead_instance_id']==t['leaderId']
  assert count('SELECT count(*) FROM bot_plan_revisions WHERE work_id=? AND id=? AND plan_digest=?',(c['workId'],c['plan']['id'],c['plan']['digest']))==1
  step=steps.get(amap[label])
  if step and step['state']=='observed-pass':
   detail=step['detail']
   if label=='M':
    missing=detail['receipt'];n=detail['successor']
    rr={r['client_request_id']:r for r in rows[label]}
    assert len(rr)==2 and rr[missing['clientRequestId']]['receipt_id']==missing['receipt']['id'] and rr[n['clientRequestId']]['receipt_id']==n['receipt']['id']
    assert all(r['state']=='rejected' for r in rr.values())
    assert json.loads(rr[n['clientRequestId']]['input_json'])['previousRejectedReceiptId']==missing['receipt']['id']
   elif label=='D':
    rr=rows[label][0];assert len(rows[label])==1 and rr['client_request_id']==c['history'][0]['clientRequestId'] and rr['state']=='rejected' and rr['reject_reason']=='configuration-drift'
    assert members[label][0]['current_revision_id']==detail['after']['workerRevision']!=t['workerRevisionId'];assert team[0]['config_revision']==detail['after']['teamRevision']
    assert count('SELECT count(*) FROM bot_instance_revisions WHERE instance_id=? AND id=?',(t['workerId'],t['workerRevisionId']))==1
   elif label=='U':
    rr=rows[label][0];assert len(rows[label])==1 and rr['client_request_id']==c['history'][0]['clientRequestId'] and rr['state']=='rejected' and rr['reject_reason']=='withdrawn'
    assert detail['actualLostPostCommit'] is False
    assert detail['preQuery']['state']=='prepared' and detail['actual']['run'] is None and detail['repeated']==detail['actual']
   checks[label]='independent closed physical checks of claimed actual local E subset passed'
  else:checks[label]='actual driver did not report this step passed; keep failed/unexecuted status'
  if label!='D':assert members[label][0]['current_revision_id']==t['workerRevisionId']
finally:sql.close()
sha=lambda x:hashlib.sha256(x.read_bytes()).hexdigest()
method=f['selectedPackage'];r=Path(method['root']);assert r.resolve()==r and r.parent.parent.parent==db.parent
assert {x.name:sha(x) for x in r.iterdir()}==method['files']
assert not (p/'evidence/owned-temporary-attachment').exists()
report={'schema':1,'readOnlyClosedDataIdentity':e['dbIdentity'],'DBSHA':sha(db),'size':db.stat().st_size,'actualAppPIDAbsent':pid,'dbHolderEmpty':True,'physicalSidecars':False,'quick_check':quick,'foreign_key_check':fk,'counts':safe,'steps':checks,'rows':rows,'members':members,'attachmentRestored':True,'nativeQualification':False,'trueEPostCommitAcceptLoss':False,'formalWholePassNotAdjudicated':True}
(p/'evidence/poststop-readonly-audit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'checks':checks,'counts':safe,'attachmentRestored':True,'formalWholePassNotAdjudicated':True},ensure_ascii=False))
