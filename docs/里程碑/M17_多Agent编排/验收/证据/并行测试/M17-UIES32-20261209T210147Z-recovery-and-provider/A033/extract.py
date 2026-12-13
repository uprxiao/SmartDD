from pathlib import Path
import hashlib
import json
import sqlite3
import subprocess

older=Path('/private/tmp/willyou-a033-review.50krW9IJ')
target=Path(__file__).resolve().parent
final=older/'evidence/manifest-FINAL.json'
assert hashlib.sha256(final.read_bytes()).hexdigest()=='25c2adc751558d0de3d08622305f53a3521db97e88ed675a4ca78fdbc92de550'
old_audit=json.loads((older/'evidence/blocked-readonly-audit.json').read_text())
assert old_audit['listenerReleased'] and not old_audit['hasHolder']
data=older/'BLOCKED/userData'
def trio():
 return {p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in (data/'smartdd.db',data/'smartdd.db-wal',data/'smartdd.db-shm')}
assert trio()==old_audit['physicalSha256']
files=[data/'smartdd.db',data/'smartdd.db-wal',data/'smartdd.db-shm']
assert not subprocess.run(['/usr/sbin/lsof','-t',*map(str,files)],capture_output=True,text=True,timeout=4).stdout
old_seed=json.loads((older/'evidence/seed-BLOCKED.json').read_text())
qa=old_seed['review']['qa']; exact=qa['evidence']['operationRef'].split(':')[-1]
# The sealed approval, WorkRun, candidate and receipt were all present in the
# checkpoint before the prior E opening. This view deliberately ignores the
# WAL; the earlier immutable evidence contains the separate post-E WAL audit.
db=sqlite3.connect((data/'smartdd.db').as_uri()+'?mode=ro&immutable=1',uri=True)
db.row_factory=sqlite3.Row
def rows(sql,args):
 return [dict(r) for r in db.execute(sql,args)]
def only(sql,args):
 records=rows(sql,args)
 assert len(records)==1
 return records[0]
a=only('SELECT * FROM bot_execution_attempts WHERE id=?',(qa['attemptId'],))
o=only("SELECT id,payload_json FROM bot_work_events WHERE work_run_id=? AND id=? AND kind='software-verification-started'",(old_seed['workRunId'],exact))
intent=json.loads(o['payload_json'])
c=only("SELECT id,payload_json FROM bot_work_events WHERE work_run_id=? AND causation_id=? AND kind='software-verification-finished'",(old_seed['workRunId'],exact))
original_end=json.loads(c['payload_json'])
assert original_end==qa['termination']
v=only("SELECT id,payload_json FROM bot_work_events WHERE work_run_id=? AND id=? AND kind='software-verification-approved'",(old_seed['workRunId'],intent['approvalId']))
approved=json.loads(v['payload_json'])
assert approved['digest']==intent['approvalDigest']
receipt=only('SELECT * FROM bot_review_receipts WHERE id=?',(qa['receipt']['id'],))
assert receipt['verdict']=='BLOCKED'
assert receipt['target_version_id']==old_seed['candidate']['ref']['versionId']
assert a['id']==receipt['attempt_id']
assert not rows("SELECT id FROM bot_work_events WHERE work_run_id=? AND kind IN ('private-document-launch-authority','member-admission-released')",(old_seed['workRunId'],))
assert not rows('SELECT id FROM bot_admissions WHERE work_run_id=?',(old_seed['workRunId'],))
assert not rows("SELECT id FROM bot_execution_attempts WHERE work_run_id=? AND reason='verification-retry'",(old_seed['workRunId'],))
artifact=only('SELECT * FROM bot_artifacts WHERE id=?',(receipt['target_artifact_id'],))
assert artifact['current_version_id']==receipt['target_version_id']
db.close()
assert trio()==old_audit['physicalSha256']
answer={
 'scope':'Explicit selected facts from pre-UI immutable checkpoint; post-E run state from independently retained WAL-inclusive audit.',
 'olderManifest':str(final),'beforeAndAfterPhysicalSha256':old_audit['physicalSha256'],
 'terminalAfterApp':old_audit['run'][1],
 'root':old_seed['root'],'run':old_seed['workRunId'],'work':old_seed['workId'],'project':old_seed['project'],
 'physicalCandidate':old_seed['candidate'],'attempt':a,'softwareIntent':intent,'originalEnd':original_end,'approved':approved,
 'review':receipt,'artifact':artifact,'recordedFailCount':qa['count'],'productionGrantCount':0,'productionAdmissionCount':0,'productionReattemptCount':0
}
(target/'evidence/original.json').write_text(json.dumps(answer,ensure_ascii=False,indent=2)+'\n')
print(answer['run'],answer['review']['id'],answer['originalEnd']['blockedReason'],answer['approved']['approval']['recipe']['requiredFiles'])
