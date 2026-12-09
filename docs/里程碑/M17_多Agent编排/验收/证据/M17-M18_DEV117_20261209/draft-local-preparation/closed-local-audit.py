"""Post-run only: independent no-holder/PID/port and safe closed test DB projection.
Do not run on old, unknown, active, or daily data."""
import pathlib,sys,json,sqlite3,hashlib,re,subprocess
from contextlib import closing
r=pathlib.Path(sys.argv[1]);shared=pathlib.Path('/private/tmp/willyou-dev117-draft-local.5lo9GM')
assert r.parent==shared and r.resolve()==r and re.fullmatch(r'local-draft-[A-Za-z0-9-]+',r.name)
p=r/'userData/smartdd.db'
result=json.loads((r/'actual/result.json').read_text());relay=json.loads((r/'relay-receipt.json').read_text());ready=json.loads((r/'relay-ready.json').read_text())
assert result['localDraftOnly'] and result['notFormalAiE'] and not result['actualUpstreamModel'] and not result['productionNativeQualification'] and not result['systemStorageClaimed']
assert result['exit']['normal']['code']==0 and result['exit']['pidAfter'] is None and relay['listenerClosed'] and ready['endpoint']=='http://127.0.0.1:3425/' and relay['outboundCount']==0
assert p.resolve()==p and p.is_file() and all(not pathlib.Path(str(p)+s).exists() for s in ['-wal','-shm','-journal'])
def absent(args):
 x=subprocess.run(args,capture_output=True,text=True,timeout=10)
 return x.returncode==1 and x.stdout.strip()=='' and x.stderr.strip()==''
assert absent(['/bin/ps','-p',str(result['exit']['pid']),'-o','pid=']) and absent(['/bin/ps','-p',str(ready['pid']),'-o','pid='])
assert absent(['/usr/sbin/lsof','-nP',str(p)]) and absent(['/usr/sbin/lsof','-nP','-iTCP:3425','-sTCP:LISTEN'])
def fp(q):
 st=q.stat();return {'dev':st.st_dev,'ino':st.st_ino,'bytes':st.st_size,'sha256':hashlib.sha256(q.read_bytes()).hexdigest()}
before=fp(p)
tables=['ai_providers','ai_run_configs','app_secrets','projects','bot_templates','bot_template_revisions','bot_team_templates','bot_teams','bot_instances','bot_works','bot_work_runs','bot_execution_attempts','bot_native_profile_probes','bot_admissions','bot_memories','tasks','agent_tasks','agent_turns','capability_runs','bot_budget_operations','bot_artifacts','bot_work_actor_bindings','agent_delegations','agent_delegation_attempts','capability_run_processes','capability_run_activities','mail_send_grants']
with closing(sqlite3.connect(p.as_uri()+'?mode=ro&immutable=1',uri=True)) as db:
 db.execute('PRAGMA query_only=ON')
 q=db.execute('PRAGMA quick_check').fetchall();fk=db.execute('PRAGMA foreign_key_check').fetchall()
 counts={t:db.execute('SELECT count(*) FROM '+t).fetchone()[0] for t in tables}
 states=db.execute('SELECT state,count(*) FROM bot_works GROUP BY state').fetchall()
 leases=db.execute('SELECT state,count(*) FROM capability_resource_leases GROUP BY state').fetchall()
 ops=db.execute('SELECT state,count(*) FROM capability_resource_operations GROUP BY state').fetchall()
 official=db.execute("SELECT count(*) FROM bot_templates WHERE json_extract(origin_json,'$.kind')='official'").fetchone()[0]
 # Approved public endpoint metadata only, no secret_ref value or key data.
 providers=db.execute('SELECT id,preset,endpoints,auth_type,secret_ref IS NULL FROM ai_providers').fetchall()
 assert all(v[1]=='magpie' and json.loads(v[2])=={'anthropic':'http://127.0.0.1:3425/'} and v[3]=='api-key' and v[4]==1 for v in providers)
 copy=result.get('savedCopy')
 if copy:
  rows=db.execute("SELECT t.id,r.id,r.digest,json_extract(t.origin_json,'$.kind'),json_extract(t.origin_json,'$.draftSource.requestId') FROM bot_templates t JOIN bot_template_revisions r ON r.id=t.current_revision_id WHERE t.id=?",(copy['id'],)).fetchall()
  assert rows==[(copy['id'],copy['revisionId'],copy['configDigest'],'copied',copy['origin']['draftSource']['requestId'])]
assert q==[('ok',)] and not fk and fp(p)==before
zero=['app_secrets','bot_work_runs','bot_execution_attempts','bot_native_profile_probes','bot_admissions','tasks','agent_tasks','agent_turns','capability_runs','bot_budget_operations','bot_artifacts','bot_work_actor_bindings','agent_delegations','agent_delegation_attempts','capability_run_processes','capability_run_activities','mail_send_grants']
assert all(counts[t]==0 for t in zero),'unexpected storage, authority or business execution'
assert official==6
assert relay['localDraftOnly'] and relay['localCount']==len(relay['events'])<=4 and all(e['syntheticLocalOnly'] and not e['actualUpstreamModel'] for e in relay['events'])
completed=(not result.get('failure') and not result.get('closedFailure') and result['caseStatus']=={'B010':'local exact request and real UI cancellation closed','B003':'local fixed draft adoption closed'})
if completed:
 assert relay['localCount']==4 and not relay['halted'] and not relay['rejectedCount']
 assert [e['phase'] for e in relay['events']]==['connectivity','B010-team-cancel','B003-bot-cancel','B003-bot-adopt']
 assert all(e['status']==200 and e['responseComplete'] and e['delivered'] and not e['unknown'] for e in relay['events'])
 assert counts['ai_providers']==counts['ai_run_configs']==1 and counts['app_secrets']==0
 assert counts['projects']==2 and counts['bot_templates']==7 and counts['bot_teams']==1 and counts['bot_instances']==3 and counts['bot_memories']==2 and states==[('cancelled',1)]
 assert len(result['nativeSteps'])==5 and all(x['completed'] and x['receipt']['nativeTool']=='cua' for x in result['nativeSteps'])
 assert all(x[0]=='released' for x in leases) and all(x[0]=='committed' for x in ops)
 assert result.get('savedCopy',{}).get('syntheticLocalSource') and not result['savedCopy']['actualUpstreamModel']
report={'schema':1,'localDraftOnly':True,'actualAppExited':True,'actualRelayExited':True,'actualDbNoHolder':True,'relayNoListener':True,'sqliteSingleImmutableFile':before,'quickCheck':'ok','foreignKeyViolationCount':0,'safeCounts':counts,'officialTemplateCount':official,'workStates':states,'leaseStates':leases,'operationStates':ops,'outboundCount':relay['outboundCount'],'knownLocalPhaseCount':sum(e['responseComplete'] and not e['unknown'] for e in relay['events']),'driverCaseStatus':result['caseStatus'],'localObservationCompleted':completed,'formalActualAiECompleted':False,'actualSupplierModel':False,'newWholeCasePasses':0,'scope':'local fixed responses only; no model, native qualification, OS credential/storage or actual provider AI acceptance'}
o=r/'actually-closed-local-audit.json'
with o.open('x') as f:f.write(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'physicalClosed':True,'localObservationCompleted':completed,'formalActualAiECompleted':False,'outboundCount':0,'newWholeCasePasses':0},indent=2))
