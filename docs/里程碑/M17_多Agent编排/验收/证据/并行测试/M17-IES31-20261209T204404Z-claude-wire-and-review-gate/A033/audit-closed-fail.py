import errno
import hashlib
import json
import pathlib
import shutil
import socket
import sqlite3
import subprocess
import sys

root = pathlib.Path(__file__).resolve().parent
evidence = root/'evidence'
run = json.loads((evidence/'minimal-result-FAIL.json').read_text())
seed = json.loads((evidence/'seed-FAIL.json').read_text())
pre = json.loads((evidence/'preflight-FAIL.json').read_text())
assert len(run['sessions'])==1
session=run['sessions'][0]
pid,port=session['owner']['pid'],session['port']
assert session['launch']['userData']==str(root/'FAIL'/'userData')
assert session['launch']['pid']==pid
loc=pathlib.Path(session['launch']['userData'])
db=loc/'smartdd.db'
names = ('smartdd.db','smartdd.db-wal','smartdd.db-shm')
files=[loc/name for name in names if (loc/name).exists()]
helper='/private/tmp/willyou-a095-qualification.RLiipfQc/package/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity'
stopped=json.loads(subprocess.check_output([helper,str(pid)],text=True,timeout=5))
assert stopped['state']=='stopped'
with socket.socket() as s:
 s.settimeout(2)
 assert s.connect_ex(('127.0.0.1',port))==errno.ECONNREFUSED
assert subprocess.run(['/usr/sbin/lsof','-t','-nP',*map(str,files)],capture_output=True,text=True,timeout=6).stdout==''
digest=lambda data:hashlib.sha256(data).hexdigest()
def physical():
 return {p.name:{'sha256':digest(p.read_bytes()),'bytes':p.stat().st_size} for p in files}
before=physical()
audit=root/'fail-closed-readonly'
audit.mkdir(mode=0o700)
for file in files: shutil.copyfile(file,audit/file.name)
isolated_db=audit/db.name
c=sqlite3.connect(isolated_db.as_uri()+'?mode=ro',uri=True)
c.row_factory=sqlite3.Row
def get(sql,bind=()):return [dict(r) for r in c.execute(sql,bind)]
def one(sql,bind=()):return c.execute(sql,bind).fetchone()[0]
review=seed['review']['qa']
receipts=get("SELECT id,verdict,target_version_id,report_version_id,reviewer_id FROM bot_review_receipts WHERE target_artifact_id=? AND binding_key=?",
 (seed['candidate']['ref']['artifactId'],review['key']))
assert receipts==pre['baseline']['review']
counter=get("SELECT causation_id,json_extract(payload_json,'$.verdict') verdict,json_extract(payload_json,'$.failures.count') count FROM bot_work_events "
 "WHERE work_run_id=? AND kind='independent-review-receipt' AND causation_id=?",(seed['workRunId'],review['receipt']['id']))
assert counter==pre['baseline']['failureCycle']
actual_terminal=get("SELECT json_extract(payload_json,'$.status') AS status,json_extract(payload_json,'$.report.digest') AS reportDigest "
 "FROM bot_work_events WHERE work_run_id=? AND kind='software-verification-finished' AND causation_id=?",
 (seed['workRunId'],review['receipt']['operationRef'].split(':')[-1] if 'operationRef' in review['receipt'] else review['evidence']['operationRef'].split(':')[-1]))
if not actual_terminal:
 actual_terminal=get("SELECT json_extract(payload_json,'$.status') AS status,json_extract(payload_json,'$.report.digest') AS reportDigest "
  "FROM bot_work_events WHERE work_run_id=? AND kind='software-verification-finished' AND json_extract(payload_json,'$.status')='fail'",
  (seed['workRunId'],))
assert actual_terminal==[{'status':'fail','reportDigest':review['termination']['report']['digest']}]
version=get("SELECT a.current_version_id,v.id,v.ordinal,v.digest FROM bot_artifacts a JOIN bot_artifact_versions v "
 "ON v.artifact_id=a.id WHERE a.id=? ORDER BY v.ordinal",(seed['candidate']['ref']['artifactId'],))
assert version==pre['baseline']['authors']
tracked=['bot_execution_attempts','bot_artifacts','bot_operation_evidence','bot_review_receipts','bot_work_decisions']
retained={}
for table in tracked:
 rows=get('SELECT * FROM '+table+' WHERE work_run_id=? ORDER BY rowid',(seed['workRunId'],))
 got={'count':len(rows),'sha256':digest(json.dumps(rows,ensure_ascii=False,sort_keys=True).encode())}
 assert got==pre['baseline']['rowHashes'][table],table
 retained[table]=got
run_state=get("SELECT id,state,version FROM bot_work_runs WHERE id=?",(seed['workRunId'],))
owners=one('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL')
secrets=one('SELECT count(*) FROM app_secrets')
qc=one('PRAGMA quick_check')
foreign=get('PRAGMA foreign_key_check')
assert qc=='ok' and foreign==[] and owners==0 and secrets==0
c.close()
assert physical()==before
answer={'scope':'Stopped process, loopback released, read-only SQLite observer on an independently copied private DB (including original WAL and SHM if present).',
 'pid':pid,'port':port,'process':stopped,'closedPort':'ECONNREFUSED','holders':[],'physicalOriginal':before,'originalUnchanged':True,
 'quickCheck':qc,'foreignKeys':foreign,'run':run_state,'actualReceipt':receipts,'failureCount':counter,'currentVersion':version,
 'softwareOriginal':actual_terminal,'businessTables':retained}
(evidence/'fail-readonly-audit.json').write_text(json.dumps(answer,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(answer,ensure_ascii=False))
