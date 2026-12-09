#!/usr/bin/env python3
"""Read only exact fresh private A017 controlled I database; no real S/Native/credential."""
from pathlib import Path
import json,sqlite3,hashlib
r=Path(__file__).resolve().parent;assert r==Path('/private/tmp/willyou-dev72-a017-I.oDc4oI')
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
p=r/'userData/smartdd.db';resultPath=r/'evidence/A017-local-I.json';a=json.loads(resultPath.read_text());cl=json.loads((r/'cleanup-original.json').read_text())
assert cl['databaseClosed'] and not cl['walExists'] and not cl['shmExists'] and not cl['activeControlledSources']
assert cl['workerPid']==52097 and cl['osNativeProcesses']==cl['actualApps']==cl['providerCalls']==0
assert not any(Path(str(p)+s).exists() for s in ('-wal','-shm','-journal'));before=sha(p)
mf=Path('/private/tmp/willyou-bot-development.g3HVpS/DEV72-source-manifest.json');assert sha(mf)=='590da5e6c82012e182aedde6058bbb8e7111ffeae3b64ae957ecc30f085f0cac'
m=json.loads(mf.read_text());entries=m['overlay']+m['approvedAssets'];assert len(entries)==349
for x in entries:assert sha(r/'source'/x['path'])==x['sha256'],x['path']
assert (r/'vitest.exit').read_text().strip()=='0'
db=sqlite3.connect(p.as_uri()+'?mode=ro&immutable=1',uri=True);db.row_factory=sqlite3.Row;db.execute('PRAGMA query_only=ON')
q=lambda s,v=():[dict(x) for x in db.execute(s,v)]
assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and q('PRAGMA foreign_key_check')==[]
zero={
 'nonterminalWorkRun':'SELECT count(*) n FROM bot_work_runs WHERE ended_at IS NULL',
 'preparedLaunch':"SELECT count(*) n FROM bot_launch_preparations WHERE state='prepared'",
 'activeOrUnknownRun':'SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL',
 'openOrUnknownTurn':"SELECT count(*) n FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')",
 'attempts':'SELECT count(*) n FROM bot_execution_attempts','admissions':'SELECT count(*) n FROM bot_admissions','budgetOps':'SELECT count(*) n FROM bot_budget_operations','delegations':'SELECT count(*) n FROM agent_delegations','directoryQueue':'SELECT count(*) n FROM agent_directory_queue','secrets':'SELECT count(*) n FROM app_secrets','providers':'SELECT count(*) n FROM ai_providers','nativeProbe':'SELECT count(*) n FROM bot_native_profile_probes','secretChanges':'SELECT count(*) n FROM application_secret_changes','pendingCleanup':'SELECT count(*) n FROM agent_pending_cleanup'}
s={k:q(v)[0]['n'] for k,v in zero.items()};assert not any(s.values()),s
prep=q('SELECT * FROM bot_launch_preparations ORDER BY rowid');assert len(prep)==4
runs=q('SELECT id,work_id,state,ended_at,snapshot_id FROM bot_work_runs ORDER BY rowid');assert len(runs)==2 and all(x['state']=='cancelled' and x['ended_at'] for x in runs)
assert q('SELECT count(*) n FROM capability_runs')[0]['n']==q('SELECT count(*) n FROM agent_turns')[0]['n']==4
assert q('SELECT count(*) n FROM agent_turns WHERE status=?',('completed',))[0]['n']==4
actual={}
for label,expected in a['afterRawPreparations'].items():
 row=next(x for x in prep if x['id']==expected['id']);assert row==expected
 old=a['beforeRawPreparations'][label]
 for k in ('id','work_id','client_request_id','input_json','candidate_json','candidate_digest','checks_json','expected_config_digest','intent_digest','prepared_at','expires_at'):assert row[k]==old[k],(label,k)
 if label in ('B','C'):assert row==old
 if label in ('A','C'):
  assert row['state']=='accepted' and any(x['id']==row['work_run_id'] and x['work_id']==row['work_id'] for x in runs)
 else:assert row['state']=='rejected' and row['work_run_id'] is None
 assert row['receipt_id'] and row['settled_at']
 actual[label]={k:row[k] for k in ('id','work_id','client_request_id','state','receipt_id','reject_reason','work_run_id')}
d=actual['D'];assert d['reject_reason']=='team-archived';assert a['actualOrdinaryTeamArchive']['terminal']['receipt']['id']==d['receipt_id'];assert q('SELECT state FROM bot_teams WHERE id=?',(a['actualOrdinaryTeamArchive']['teamId'],))==[{'state':'archived'}]
ev=q("SELECT kind,authority,payload_json FROM bot_work_events WHERE work_id=? AND causation_id=? AND kind='launch-rejected'",(d['work_id'],d['id']));assert len(ev)==1 and ev[0]['authority']=='local-user' and json.loads(ev[0]['payload_json'])['reason']=='team-archived'
assert a['oldContextGuard']['beforeAfterAllDomainExact'] and len(a['oldContextGuard']['deny'])==5
db.close();assert sha(p)==before
z={'kind':'A017 independent closed same fresh private SQLite; local I only, no S','sourceManifestSHA256':sha(mf),'all349SourceExact':True,'actualResultSHA256':sha(resultPath),'vitestSHA256':sha(r/'vitest.json'),'fixtureSHA256':sha(r/'fixture.test.ts'),'cleanupSHA256':sha(r/'cleanup-original.json'),'dbSHA256':before,'sameReadOnlyHashBeforeAfter':True,'integrity':'ok','foreignKeyViolations':[],'physicalDbIdentity':{'device':str(p.stat().st_dev),'inode':str(p.stat().st_ino)},'actualTerminalHistory':actual,'workRuns':runs,'fourControlledSourcesTerminal':True,'safetyCountsZero':s,'originalB_CAndAllInputProofsUnchanged':True,'exactOwnWorkerAndHolder':{'workerPID':52097,'psExit':1,'lsofExit':1},'appLaunches':0,'nativeProcesses':0,'providerCalls':0,'actualS':False,'bootEligible':False}
out=r/'immutable.json';assert not out.exists();out.write_text(json.dumps(z,ensure_ascii=False,indent=2)+'\n')
print(str(out),sha(out));print(json.dumps({"safety":s,"actual":actual,"dbSHA":before},indent=2))
