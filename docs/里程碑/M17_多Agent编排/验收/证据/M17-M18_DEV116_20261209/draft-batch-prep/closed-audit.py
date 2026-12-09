"""Controller-only actual exited fresh root audit. Explicit safe counts/
identities and immutable SQLite, never read app_secrets/credential contents."""
import pathlib,sys,json,sqlite3,hashlib,re,subprocess
from contextlib import closing
r=pathlib.Path(sys.argv[1]);shared=pathlib.Path('/private/tmp/willyou-dev116-native-batch.iBtfBR')
m=re.fullmatch(r'draft-(preflight|live)-[A-Za-z0-9-]+',r.name);assert m and r.parent==shared and r.resolve()==r
mode=m.group(1);p=r/'userData/smartdd.db'
result=json.loads((r/'actual/result.json').read_text());relay=json.loads((r/'relay-receipt.json').read_text());ready=json.loads((r/'relay-ready.json').read_text())
assert result['exit']['normal']['code']==0 and result['exit']['pidAfter'] is None and relay['listenerClosed']
assert p.resolve()==p and p.is_file() and not pathlib.Path(str(p)+'-wal').exists() and not pathlib.Path(str(p)+'-shm').exists()
pid=result['exit']['pid'];rpid=ready['pid'];port=int(ready['endpoint'].split(':')[-1])
def no_process(pid):return subprocess.run(['/bin/ps','-p',str(pid),'-o','pid='],capture_output=True,text=True).stdout.strip()==''
assert no_process(pid) and no_process(rpid)
def no_lsof(args):return subprocess.run(['/usr/sbin/lsof','-nP',*args],capture_output=True,text=True).stdout.strip()==''
assert no_lsof([str(p)]) and no_lsof(['-iTCP:'+str(port),'-sTCP:LISTEN'])
def fp(q):
 st=q.stat();return {'dev':st.st_dev,'ino':st.st_ino,'bytes':st.st_size,'sha256':hashlib.sha256(q.read_bytes()).hexdigest()}
before=fp(p)
tables=['ai_providers','ai_run_configs','app_secrets','projects','bot_templates','bot_team_templates','bot_teams','bot_instances','bot_works','bot_work_runs','bot_execution_attempts','bot_native_profile_probes','bot_admissions','bot_memories','tasks','agent_tasks','agent_turns','capability_runs','bot_budget_operations']
with closing(sqlite3.connect(p.as_uri()+'?mode=ro&immutable=1',uri=True)) as db:
 db.execute('PRAGMA query_only=ON')
 q=db.execute('PRAGMA quick_check').fetchall();fk=db.execute('PRAGMA foreign_key_check').fetchall()
 counts={t:db.execute('SELECT count(*) FROM '+t).fetchone()[0] for t in tables}
 states=db.execute('SELECT state,count(*) FROM bot_works GROUP BY state').fetchall()
 leases=db.execute('SELECT state,count(*) FROM capability_resource_leases GROUP BY state').fetchall()
 ops=db.execute('SELECT state,count(*) FROM capability_resource_operations GROUP BY state').fetchall()
 official=db.execute("SELECT count(*) FROM bot_templates WHERE json_extract(origin_json,'$.kind')='official'").fetchone()[0]
assert q==[('ok',)] and not fk and fp(p)==before
zero=['bot_work_runs','bot_execution_attempts','bot_native_profile_probes','bot_admissions','tasks','agent_tasks','agent_turns','capability_runs','bot_budget_operations']
assert all(counts[t]==0 for t in zero),'unexpected formal execution'
assert official==6
completed=not result.get('failure') and not result.get('closedFailure')
formal=False
if mode=='preflight':
 assert relay['outboundCount']==0
 if result.get('keyboardPreflightCompleted'):
  assert completed and relay['localCheckCount']==1 and len(relay['events'])==1 and relay['events'][0]['syntheticLocalOnly']
  assert counts['ai_providers']==counts['ai_run_configs']==counts['app_secrets']==1
  assert counts['projects']==2 and counts['bot_templates']==6 and counts['bot_teams']==1 and counts['bot_instances']==3 and counts['bot_memories']==2 and states==[('cancelled',1)]
  assert len(result.get('keyboardSteps',[]))==5 and not result.get('nativeSteps')
else:
 assert relay['outboundCount']<=4
 if all(x=='actual E passed closed App' for x in result['caseStatus'].values()):
  assert completed and relay['outboundCount']==4 and len(relay['events'])==4 and all(e['status']==200 and e['responseComplete'] and e['delivered'] and not e['unknown'] for e in relay['events'])
  assert counts['ai_providers']==counts['ai_run_configs']==counts['app_secrets']==1
  assert counts['projects']==2 and counts['bot_templates']==7 and counts['bot_teams']==2 and counts['bot_instances']==6 and counts['bot_memories']==2 and states==[('cancelled',1)]
  formal=True
report={'schema':1,'mode':mode,'actualAppExited':True,'actualRelayExited':True,'actualDbNoHolder':True,'relayNoListener':True,'sqliteSingleImmutableFile':before,'quickCheck':'ok','foreignKeyViolationCount':0,'safeCounts':counts,'officialTemplateCount':official,'workStates':states,'leaseStates':leases,'operationStates':ops,'outboundCount':relay['outboundCount'],'localCheckCount':relay.get('localCheckCount',0),'knownPhaseCount':sum(e['responseComplete'] and not e['unknown'] for e in relay['events']),'driverCaseStatus':result['caseStatus'],'keyboardPreflightCompleted':bool(result.get('keyboardPreflightCompleted')),'actualLiveECompleted':formal,'scope':'read-only physical closure/counts; no app_secrets content, no raw body, no new native clearance'}
o=r/'actually-closed-audit.json'
with o.open('x') as f:f.write(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'physicalClosed':True,'formalLiveECompleted':formal,'outboundCount':relay['outboundCount'],'localChecks':relay.get('localCheckCount',0)},indent=2))
