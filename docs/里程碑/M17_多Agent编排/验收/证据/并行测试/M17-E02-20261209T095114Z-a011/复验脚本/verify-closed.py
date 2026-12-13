import errno
import hashlib
import json
import os
from pathlib import Path
import re
import socket
import sqlite3
import subprocess
import sys

r = Path(sys.argv[1]).resolve()
assert r.parent == Path('/private/tmp/willyou-m17-full-cd4lle9o')
assert re.fullmatch(r'a011-[A-Za-z0-9_]+', r.name)
d = json.loads((r / 'actual.json').read_text())
f = json.loads((r / 'fixture-result.json').read_text())
db = r / 'userData/smartdd.db'
assert d['status'] == 'passed' and d['exit'] == {'pid': d['processId'], 'code': 0, 'signal': None}
assert not any(p.exists() for p in [db.with_name(db.name + '-wal'), db.with_name(db.name + '-shm')])
pid = d['processId']
ps = subprocess.run(['ps','-p',str(pid),'-o','pid='],capture_output=True,text=True)
assert ps.returncode == 1 and not ps.stdout and not ps.stderr
ports = {int(p) for p in re.findall(r'ws://127\.0\.0\.1:([0-9]+)',(r/'electron.log').read_text())}
assert len(ports) == 2
for port in ports:
    with socket.socket() as c:
        c.settimeout(1)
        assert c.connect_ex(('127.0.0.1',port)) == errno.ECONNREFUSED

directory = r / 'project-R'
st = directory.stat()
assert d['physicalFault']['restored'] and not (r / 'project-R-owned-offline').exists()
assert {'dev': str(st.st_dev),'ino':str(st.st_ino)} == d['physicalFault']['directoryIdentity']
a,b = d['checks']
records = [a['first'],a['second'],b['receipt']]
names = {'workRuns':'bot_work_runs','attempts':'bot_execution_attempts','delegations':'agent_delegations',
         'admissions':'bot_admissions','budgetOps':'bot_budget_operations','providers':'ai_providers',
         'secrets':'app_secrets','nativeProbes':'bot_native_profile_probes','allAgentTasks':'agent_tasks',
         'allCapabilityRuns':'capability_runs','planNodes':'bot_plan_nodes','allWorks':'bot_works'}

with sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True) as s:
    s.row_factory=sqlite3.Row
    assert s.execute('PRAGMA quick_check').fetchone()[0]=='ok'
    assert not s.execute('PRAGMA foreign_key_check').fetchall()
    counts={key:s.execute('SELECT COUNT(*) FROM '+table).fetchone()[0] for key,table in names.items()}
    assert counts=={key:f['counts'][key] for key in names}
    assert s.execute('SELECT COUNT(*) FROM bot_launch_preparations').fetchone()[0]==len(records)
    rows=[]
    for index,received in enumerate(records):
        row=dict(s.execute('SELECT * FROM bot_launch_preparations WHERE client_request_id=?',(received['clientRequestId'],)).fetchone())
        assert row['id']==received['prepareId'] and row['intent_digest']==received['intentDigest']
        assert row['state']=='rejected' and row['receipt_id']==received['receipt']['id'] and row['work_run_id'] is None
        assert row['reject_reason']==received['receipt']['reason']
        previous=json.loads(row['input_json'])['previousRejectedReceiptId']
        assert previous==(records[0]['receipt']['id'] if index==1 else None)
        rows.append({k:row[k] for k in ('id','client_request_id','work_id','receipt_id','reject_reason','state')} | {'previousRejectedReceiptId':previous})
    policies=s.execute('SELECT work_id,policy_json FROM bot_budget_revisions').fetchall()
    assert len(policies)==1 and policies[0]['work_id']==rows[2]['work_id']
    assert json.loads(policies[0]['policy_json'])=={'maxManagedTurns':None,'estimateLimit':None,'hardMoneyLimit':{'currency':'USD','maxMicros':10000}}
    event_rows=s.execute("SELECT kind,causation_id,work_run_id FROM bot_work_events WHERE kind LIKE 'launch-%'").fetchall()
    assert len(event_rows)==6 and all(row['work_run_id'] is None for row in event_rows)

data={'caseId':'M17-A011','commit':d['commit'],'closedProcess':d['exit'],'closedDebugPorts':sorted(ports),
      'sqliteQuickCheck':'ok','sqliteForeignKeyViolations':0,'dbSha256':hashlib.sha256(db.read_bytes()).hexdigest(),
      'independentColdCounts':counts,'rows':rows,'budget':json.loads(policies[0]['policy_json']),
      'launchEventKinds':[row['kind'] for row in event_rows],'samePhysicalDirectoryRestored':True}
(r/'closed-audit.json').write_text(json.dumps(data,indent=2)+'\n')
print(json.dumps(data,ensure_ascii=False))
