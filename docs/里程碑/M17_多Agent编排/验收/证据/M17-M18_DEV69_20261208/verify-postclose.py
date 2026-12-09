# Read-only evidence check limited to the exact newly created A061 physical DB,
# no historical test DB, user data, application, or provider. Actual owner and
# file-holder checks must pass before immutable SQLite is opened.
from pathlib import Path
from datetime import datetime,timezone
import hashlib,json,sqlite3,subprocess,sys,re
ROOT=Path('/private/tmp/willyou-a061-dev67a-OFF7oB'); E=ROOT/'evidence'
mode=sys.argv[1]; assert mode in ('seed','successor') and len(sys.argv)==2
def sha(x):
 if isinstance(x,Path): x=x.read_bytes()
 if isinstance(x,str): x=x.encode()
 return hashlib.sha256(x).hexdigest()
def load(p): assert p.resolve()==p and p.is_file(); return json.loads(p.read_text())
def canon(row):return sha(json.dumps(row,sort_keys=True,ensure_ascii=False,separators=(',',':')))
seedpath=E/'A061-seed.json';seed=load(seedpath)
data=Path(seed['fixtureRoot']); db=data/'smartdd.db'
assert data.resolve()==data and data.parent.parent==ROOT/'tmp' and data.name=='userData' and re.fullmatch('case-[A-Za-z0-9]+',data.parent.name)
assert db.resolve()==db and db.is_file()
old=seed['oldWorkerPid']; worker=old
if mode=='seed':
 cleanup=data/'cleanup-original.json';p=E/'A061-seed-physical-close.json'
else:
 positive=load(E/'A061-successor-positive.json'); oldclose=load(E/'A061-seed-physical-close.json'); worker=positive['newWorkerPid']
 assert worker!=old and oldclose['workerPID']==old and oldclose['actualWorkerExited'] and oldclose['noFileHolder']
 assert positive['seedSHA256']==sha(seedpath) and positive['fixtureRoot']==seed['fixtureRoot']
 cleanup=data/'cleanup-successor.json';p=E/'A061-successor-physical-close.json'
assert not p.exists()
report=ROOT/f'vitest-{mode}.json'; assert (ROOT/f'vitest-{mode}.exit').read_text().strip()=='0'
v=load(report); assert v['success'] and v['numPassedTests']==1 and v['numFailedTests']==0 and v['numFailedTestSuites']==0
c=load(cleanup)
assert c['root']==str(data) and c['workerPid']==worker and c['databaseClosed'] and not c['walExists'] and not c['shmExists'] and c['queueBeforeClose']==[]
assert not any(c['finalCounts'].values())
for k in ('explicitQueueCancellationCount','providerCalls','actualAppLaunchCount','osNativeSpawnCount'): assert c[k]==0
def absent_process(args):
 x=subprocess.run(args,capture_output=True,text=True,timeout=15)
 assert x.returncode==1 and not x.stdout.strip() and not x.stderr.strip(), (args[0],x.returncode,x.stderr[:500])
 return 1
assert isinstance(worker,int) and worker>0 and isinstance(old,int) and old>0
ps=absent_process(['/bin/ps','-p',str(worker),'-o','pid='])
if mode=='successor': absent_process(['/bin/ps','-p',str(old),'-o','pid='])
lf=absent_process(['/usr/sbin/lsof','-t',str(db)])
def no_sidecar():return not any(Path(str(db)+'-'+s).exists() for s in ('wal','shm','journal'))
def identity(path):return {'device':str(path.stat().st_dev),'inode':str(path.stat().st_ino)}
assert no_sidecar() and identity(db)==seed['physicalDb']; digest=sha(db)
# Exact inert Git source in the newly constructed own physical fixture only.
project=data/'project-A';g=seed['git'];assert project.resolve()==project and str(project)==g['root'] and g['noRemote']
assert sha(project/'count-source.txt')==g['workingBytesSHA256'] and sha(project/'.git/index')==g['indexSHA256']
assert (project/'.git/HEAD').read_text().strip()=='ref: refs/heads/fixture-main'
assert (project/'.git/refs/heads/fixture-main').read_text().strip()==g['head']
assert not (project/'.git/packed-refs').exists()
assert not (project/'.git/MERGE_HEAD').exists() and not (project/'.git/CHERRY_PICK_HEAD').exists()
con=sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True);con.row_factory=sqlite3.Row
allow={'bot_execution_attempts':'id','bot_artifacts':'id','bot_artifact_versions':'id','bot_review_receipts':'id','bot_operation_evidence':'id','bot_actual_results':'id','bot_budget_operations':'id','bot_admissions':'id','agent_turns':'turn_id','agent_delegations':'delegation_id','agent_delegation_attempts':'attempt_id','capability_runs':'run_id'}
def rows(s,*args):return [dict(x) for x in con.execute(s,args)]
def one(s,*args):return con.execute(s,args).fetchone()[0]
def row(s,*args):
 r=rows(s,*args); assert len(r)==1; return r[0]
def count(t,condition='TRUE'):return one(f'SELECT count(*) FROM {t} WHERE {condition}')
try:
 assert one('PRAGMA integrity_check')=='ok' and rows('PRAGMA foreign_key_check')==[]
 checked={}
 for t in seed['originalRows']:
  tab,pk=t['table'],t['idColumn'];assert allow.get(tab)==pk and tab not in checked
  for original in t['rows']:
   # Every value is own synthetic rows only. Do not retain any row body.
   x=row(f'SELECT * FROM {tab} WHERE {pk}=?',original['id'])
   assert canon(x)==original['digest'], (tab,pk,original['id'])
  if mode=='seed': assert count(tab)==len(t['rows'])
  checked[tab]=len(t['rows'])
 assert set(checked)==set(allow)
 safe={'activeRuns':count('capability_runs','ended_at IS NULL'),'nonterminalTurns':count('agent_turns',"status IN ('accepted','dispatching','started','unknown')"),'unresolvedAdmissions':count('bot_admissions',"state IN ('queued','claimed','unknown')"),'unresolvedBudget':count('bot_budget_operations',"state IN ('reserved','issued','unknown')"),'queuedDelegations':count('agent_delegations',"delivery_state IN ('queued','running','queued_for_parent')"),'requests':count('agent_requests'),'nativeProcesses':count('capability_run_processes'),'activities':count('capability_run_activities'),'secrets':count('app_secrets'),'providers':count('ai_providers'),'providerConfig':count('ai_run_configs')}
 assert not any(safe.values())
 work=row('SELECT id,work_id,state,version,ended_at,current_plan_revision_id FROM bot_work_runs WHERE id=?',seed['runId'])
 assert work['work_id']==seed['workId'] and work['current_plan_revision_id']==seed['planId']
 review=row('SELECT id,verdict,reviewer_id,target_version_id,target_digest,report_version_id FROM bot_review_receipts WHERE work_run_id=?',seed['runId'])
 assert review['id']==seed['reviewReceipt']['id'] and review['verdict']=='PASS' and review['target_version_id']==seed['authorArtifact']['versionId'] and review['report_version_id']==seed['reviewReport']['versionId'] and review['reviewer_id']==seed['reviewerInstanceId'] and review['target_digest']==seed['authorArtifact']['digest']
 counts={t:count(t) for t in ('bot_execution_attempts','bot_artifact_versions','bot_review_receipts','bot_actual_results','agent_delegations','agent_delegation_attempts')}
 assert all(val==(2 if mode=='seed' else 3) for key,val in counts.items() if key!='bot_review_receipts') and counts['bot_review_receipts']==1
 expected={'one':'complete','review':'complete','after':'pending' if mode=='seed' else 'complete'}
 nodes={n['node_key']:n['state'] for n in rows('SELECT node_key,state FROM bot_plan_nodes WHERE work_run_id=?',seed['runId'])}
 assert nodes==expected, nodes
 counts['deliveryRequested']=one("SELECT count(*) FROM bot_work_events WHERE work_id=? AND kind='work-delivery-requested'",seed['workId'])
 counts['deliveryVerified']=one("SELECT count(*) FROM bot_work_events WHERE work_id=? AND kind='work-delivery-verified'",seed['workId'])
 if mode=='seed':
  assert work['state']=='running' and work['ended_at'] is None and counts['deliveryRequested']==counts['deliveryVerified']==0
 else:
  assert work['state']=='delivered' and work['ended_at'] is not None and counts['deliveryRequested']==counts['deliveryVerified']==1
  assert count('bot_work_decisions',"action='continue'")==1
  original=one("SELECT count(*) FROM bot_work_events WHERE work_id=? AND kind='work-user-decision' AND authority='local-user' AND causation_id=?",seed['workId'],positive['decision']['id'])
  assert original==1
  assert one("SELECT count(*) FROM bot_actual_results WHERE work_run_id=? AND state='consumed'",seed['runId'])==3
  events=rows("SELECT seq,kind,authority,causation_id,persisted_at FROM bot_work_events WHERE work_id=? AND kind IN ('work-waits-explicit-continue','work-user-decision','work-delivery-requested','work-delivery-verified') ORDER BY seq",seed['workId'])
  assert len(events)==4 and [e['kind'] for e in events]==['work-waits-explicit-continue','work-user-decision','work-delivery-requested','work-delivery-verified']
finally:con.close()
assert no_sidecar() and identity(db)==seed['physicalDb'] and sha(db)==digest
out={'checkedAt':datetime.now(timezone.utc).isoformat(),'workerPID':worker,'actualWorkerExited':True,'psStatus':ps,'noFileHolder':True,'lsofStatus':lf,'dbSHA256':digest,'physicalDb':identity(db),'fixtureRoot':str(data),'seedSHA256':sha(seedpath),'cleanupSHA256':sha(cleanup),'actualResultSHA256':sha(report),'integrity':'ok','foreignKeys':'ok','sameBytesBeforeAfterIndependentRead':True,'allOriginalRowIdentitiesAndDigestsExact':True,'originalRowsChecked':checked,'safeZeroCounts':safe,'work':work,'review':review,'counts':counts,'planNodeStates':nodes,'frozenLocalReadOnlyGit':g,'mode':mode,'noOldUnknownReadOrAppBoot':True,'notActualIntegration':True}
if mode=='successor':out.update(oldWorkerPID=old,oldDbSHA256=oldclose['dbSHA256'],actualEventSequence=events,positiveSHA256=sha(E/'A061-successor-positive.json'))
p.write_text(json.dumps(out,indent=2)+'\n')
print(p,sha(p))
