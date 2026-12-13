import errno
import hashlib
import json
from pathlib import Path
import re
import socket
import sqlite3
import subprocess
import sys

r=Path(sys.argv[1]).resolve()
assert r.parent==Path('/private/tmp') and re.fullmatch(r'willyou-a011-matrix\.[A-Za-z0-9]+',r.name)
def read(name):return json.loads((r/name).read_text())
d=read('actual.json')
f=read('fixture-result.json')
db=r/'userData/smartdd.db'
assert d['status']=='passed' and d['exit']=={'pid':d['processId'],'code':0,'signal':None}
assert not any(Path(str(db)+ext).exists() for ext in ['-wal','-shm','-journal'])
assert subprocess.run(['ps','-p',str(d['processId']),'-o','pid='],capture_output=True).returncode==1
log=(r/'electron.log').read_text()
if d.get('originalAppExit'):
    original=d['originalAppExit']
    assert original['code']==0 and original['signal'] is None and original['pid']!=d['processId']
    assert subprocess.run(['ps','-p',str(original['pid']),'-o','pid='],capture_output=True).returncode==1
    log+='\n'+(r/'first-signed-electron.log').read_text()
ports={int(value) for value in re.findall(r'ws://127\.0\.0\.1:([0-9]+)',log)}
assert len(ports)==(4 if d.get('originalAppExit') else 2),ports
for port in ports:
    with socket.socket() as c:
        c.settimeout(1)
        assert c.connect_ex(('127.0.0.1',port))==errno.ECONNREFUSED
def identity(path):
    st=path.stat()
    return {'dev':str(st.st_dev),'ino':str(st.st_ino)}
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
assert identity(r/'project-R')==d['physicalFault']['directoryIdentity']
assert not (r/'project-R-owned-offline').exists() and d['physicalFault']['restored']
method=Path(f['method']['file'])
assert method.is_relative_to(r/'userData')
assert identity(method)==d['method']['originalMethodIdentity'] and sha(method)==f['method']['digest']
assert not (r/'owned-checks-md-held').exists() and d['method']['restored']
results=d['checks']
assert len(results)==5 and len(d['originalReceiptReplays'])==7
assert results[3]['exactReasonNamesReviewer']
assert '独立复核者未启用' in d['reviewer']['independence']['actual']
expected=[results[0]['first'],results[0]['second'],results[1]['receipt'],results[2]['missing'],results[2]['restored'],results[3]['receipt'],results[4]['receipt']]
labels=['R','R','H','S','S','B','P']
expected_work={c['label']:c for c in f['cases']}
assert all(row['workId']==expected_work[label]['workId'] for row,label in zip(expected,labels))
assert d['originalReceiptReplays']==[{'label':label,'key':returned['clientRequestId'],'receiptId':returned['receipt']['id'],
  'state':'rejected'} for label,returned in zip(labels,expected)]
names={'workRuns':'bot_work_runs','attempts':'bot_execution_attempts','delegations':'agent_delegations',
'admissions':'bot_admissions','budgetOps':'bot_budget_operations','providers':'ai_providers',
'secrets':'app_secrets','nativeProbes':'bot_native_profile_probes','allAgentTasks':'agent_tasks',
'allCapabilityRuns':'capability_runs','planNodes':'bot_plan_nodes','allWorks':'bot_works'}
with sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True) as s:
    s.row_factory=sqlite3.Row
    assert s.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
    assert not s.execute('PRAGMA foreign_key_check').fetchall()
    count={label:s.execute('SELECT count(*) FROM '+table).fetchone()[0] for label,table in names.items()}
    assert count=={label:f['counts'][label] for label in names}
    assert s.execute("SELECT count(*) FROM capability_runs WHERE ended_at IS NULL").fetchone()[0]==0
    assert s.execute('SELECT count(*) FROM bot_launch_preparations').fetchone()[0]==len(expected)
    rows=[]
    for i,returned in enumerate(expected):
        row=dict(s.execute('SELECT * FROM bot_launch_preparations WHERE client_request_id=?',(returned['clientRequestId'],)).fetchone())
        assert row['id']==returned['prepareId'] and row['intent_digest']==returned['intentDigest']
        assert row['state']=='rejected' and row['receipt_id']==returned['receipt']['id'] and row['work_run_id'] is None
        previous=json.loads(row['input_json'])['previousRejectedReceiptId']
        assert previous==(expected[i-1]['receipt']['id'] if i in (1,4) else None)
        rows.append({'scenario':labels[i], 'request':row['client_request_id'], 'receipt':row['receipt_id'],
          'state':row['state'], 'reason':row['reject_reason'], 'previousRejectedReceiptId':previous})
    reviewer=expected_work['B']['reviewerState']
    assert s.execute('SELECT state FROM bot_instances WHERE id=?',(reviewer['id'],)).fetchone()[0]=='disabled'
    events=s.execute("SELECT kind,causation_id,work_run_id FROM bot_work_events WHERE kind LIKE 'launch-%'").fetchall()
    assert len(events)==len(expected)*2 and all(event['work_run_id'] is None for event in events)
    policies=s.execute('SELECT work_id,policy_json FROM bot_budget_revisions').fetchall()
    assert len(policies)==1 and policies[0]['work_id']==expected_work['H']['workId']
    hard=json.loads(policies[0]['policy_json'])
    assert hard['hardMoneyLimit']=={'currency':'USD','maxMicros':10000}
data={'caseId':'M17-A011','dbSha256':sha(db),'state':'verified','integrity':'ok','assetRestored':True,
      'productionSqliteCounts':count,'hardBudget':hard,'events':len(events),'closedDebugPorts':sorted(ports),'appExit':d['exit'],'originalAppExit':d.get('originalAppExit'),
      'reviewerState':reviewer,'rows':rows}
(r/'closed-audit.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(data,ensure_ascii=False))
