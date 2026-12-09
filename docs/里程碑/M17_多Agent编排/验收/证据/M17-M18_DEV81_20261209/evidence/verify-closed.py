from pathlib import Path
import subprocess,json,sys,sqlite3,hashlib,datetime,re
r=Path('/private/tmp/willyou-a063-dev76-7gNfjv');e=r/'evidence';helper=e/'willyou-process-identity';n=json.loads((e/'new-result.json').read_text());old=json.loads((e/'old-ready.json').read_text());run=json.loads((e/'run-result.json').read_text());assert run['passed'] and len(run['stages'])==5
peer=json.loads((e/'peer-before.json').read_text())['identity'];candidate=json.loads((e/'candidate.json').read_text())['identity'];independent=next(v['birth'] for v in run['processes'] if v['name']=='independent')
identities={'old':old['ownerIdentity'],'new':n['ownerIdentity'],'peer':peer,'candidate':candidate,'independent':independent,'controlled-plan-carrier':old['planCarrier']['identity'],'owned-inert-resource':old['ownedResource']};observations={}
for key,ident in identities.items():
 v=json.loads(subprocess.check_output([str(helper),str(ident['pid'])],text=True));assert v=={'schema':1,'state':'stopped'},(key,v);result={'identity':ident,'state':v}
 if key in ['old','new','peer','candidate','independent']:
  group=json.loads(subprocess.check_output([str(helper),'--owned-process-group',str(ident['pid']),ident['startedAt']],text=True));assert group['state']=='stopped' and group['processes']==[] and group['rootPid']==ident['pid'] and group['rootStartedAt']==ident['startedAt'];result['group']=group
 observations[key]=result
files=[r/'userData'/p for p in ['smartdd.db','.business-host-owner.sqlite','.database-access.sqlite']];assert all(p.is_file() and not p.is_symlink() for p in files)
fileFacts=lambda:{p.name:{'dev':str(p.stat().st_dev),'ino':str(p.stat().st_ino),'nlink':str(p.stat().st_nlink),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()} for p in files}
before=fileFacts();assert before['smartdd.db']['ino']==n['snapshot']['db']['ino'] and before['.business-host-owner.sqlite']['ino']==n['snapshot']['gate']['ino']
for p in files: assert not Path(str(p)+'-wal').exists() and not Path(str(p)+'-shm').exists() and not Path(str(p)+'-journal').exists(),p
lsof=subprocess.run(['/usr/sbin/lsof','-nP','-t','--',*map(str,files)],text=True,capture_output=True,timeout=5);assert lsof.returncode==1 and not lsof.stdout.strip() and not lsof.stderr.strip(),(lsof.returncode,lsof.stdout,lsof.stderr)
con=sqlite3.connect(f'file:{files[0]}?mode=ro&immutable=1',uri=True);con.row_factory=sqlite3.Row
j=lambda v:json.dumps(v,ensure_ascii=False,separators=(',',':'),allow_nan=False)
def normalized(v):
 if isinstance(v,bytes):return {'type':'Buffer','data':list(v)}
 if isinstance(v,float) and v.is_integer():return int(v)
 return v
names=[v[0] for v in con.execute("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")];assert len(names)==170 and set(names)==set(n['snapshot']['tables'])
actual={}
for t in names:
 assert re.fullmatch('[A-Za-z0-9_]+',t)
 rows=sorted((j({k:normalized(row[k]) for k in row.keys()}) for row in con.execute('SELECT * FROM "'+t+'"')),key=lambda s:s.encode('utf-16be'))
 actual[t]={'count':len(rows),'sha256':hashlib.sha256(j(rows).encode()).hexdigest()}
diffs={t:{'expected':n['snapshot']['tables'][t],'actual':actual[t]} for t in names if actual[t]!=n['snapshot']['tables'][t]};assert not diffs,diffs
integrity=[v[0] for v in con.execute('pragma integrity_check')];fk=[dict(v) for v in con.execute('pragma foreign_key_check')];assert integrity==['ok'] and not fk
count=lambda t:con.execute('select count(*) from '+t).fetchone()[0]
counts={t:count(t) for t in ['ai_tools','ai_profiles','ai_providers','app_secrets','application_secret_changes','bot_native_profile_probes','bot_works','bot_work_runs','bot_admissions','bot_budget_operations','agent_turns','tasks','capability_runs','capability_run_processes','capability_run_activities','agent_delegations','bot_execution_attempts','business_host_epochs','__drizzle_migrations']};assert counts['ai_tools']==counts['ai_providers']==counts['app_secrets']==counts['application_secret_changes']==counts['bot_native_profile_probes']==0
assert counts['bot_works']==counts['bot_work_runs']==counts['bot_admissions']==counts['bot_budget_operations']==counts['tasks']==1;assert counts['agent_turns']==counts['capability_runs']==counts['business_host_epochs']==2;assert counts['__drizzle_migrations']==56;assert counts['agent_delegations']==counts['bot_execution_attempts']==counts['capability_run_processes']==counts['capability_run_activities']==0
# Production ai_profiles stores environment entries as an array. A first
# readonly checker assumed an object; actual synthetic empty [] is exact.
profile=con.execute('select id,runner,executable,env,args from ai_profiles').fetchone();assert profile['id']=='profile-local' and profile['runner']=='codex' and profile['executable'] in (None,'') and json.loads(profile['env'])==[] and json.loads(profile['args'])==[]
turn=dict(con.execute('select * from agent_turns where turn_id=?',(old['turnId'],)).fetchone());assert turn==next(x for x in old['snapshot']['raw']['agent_turns'] if x['turn_id']==old['turnId']);assert turn['status']=='accepted' and turn['run_id'] is None and turn['native_turn_id'] is None and turn['started_at'] is None
admission=dict(con.execute('select id,sequence,owner_epoch,state,budget_operation_id,run_id from bot_admissions').fetchone());assert admission=={'id':old['admissionId'],'sequence':old['sequence'],'owner_epoch':n['owner']['instanceId'],'state':'claimed','budget_operation_id':old['budgetOperationId'],'run_id':None}
assert con.execute("select count(*) from bot_work_events where kind='native-turn-issue-authorized'").fetchone()[0]==0
assert con.execute("select count(*) from agent_events where event_type in ('turn.dispatching','turn.started') and json_extract(payload,'$.turnId')=?",(old['turnId'],)).fetchone()[0]==0
assert con.execute("select count(*) from capability_runs where state not in ('stopped','failed')").fetchone()[0]==0
assert con.execute("select count(*) from agent_directory_queue where state in ('queued','active')").fetchone()[0]==0
assert con.execute('select count(*) from agent_requests where status=\'pending\'').fetchone()[0]==0
ledger=[dict(x) for x in con.execute("select id,seq,kind,authority,causation_id,payload_json from bot_work_events where kind in ('member-admission-unknown','member-admission-released','member-admission-rearmed-original','budget-rearmed-after-not-issued','work-user-decision','work-waits-explicit-continue') order by seq")]
assert sum(x['kind']=='member-admission-unknown' for x in ledger)==1 and sum(x['kind']=='member-admission-released' for x in ledger)==1 and sum(x['kind']=='member-admission-rearmed-original' for x in ledger)==1 and sum(x['kind']=='budget-rearmed-after-not-issued' for x in ledger)==1
assert sum(x['kind']=='work-user-decision' and x['authority']=='local-user' and x['causation_id']==n['continued']['id'] for x in ledger)==1
oldEpoch,newEpoch=[dict(x) for x in con.execute('select * from business_host_epochs order by rowid')];assert oldEpoch==old['snapshot']['raw']['business_host_epochs'][0];assert [oldEpoch['owner_pid'],newEpoch['owner_pid']]==[old['ownerIdentity']['pid'],n['ownerIdentity']['pid']];assert oldEpoch['gate_binding']==newEpoch['gate_binding']==old['gateBinding'];con.close()
assert before==fileFacts();assert not list((r/'home').iterdir())
manifest=json.loads((e/'DEV76-source-manifest.json').read_text());source_hashes=[]
for group in ('overlay','approvedAssets'):
 for v in manifest[group]:
  observed=hashlib.sha256((r/'source'/v['path']).read_bytes()).hexdigest();assert observed==v['sha256'];source_hashes.append({'path':v['path'],'sha256':observed})
paths=['source/src/main/core/bots/a063-private-owner-worker.ts','source/a063-build.mjs','source/a063-bundle/worker.mjs','driver/run-local-owner.mjs','driver/inert-resource.cjs','evidence/run-result.json','evidence/old-ready.json','evidence/peer-before.json','evidence/peer-after.json','evidence/candidate.json','evidence/old-before-close.json','evidence/old-closed.json','evidence/new-result.json','evidence/new-closed.json','evidence/own-process-commands.json','evidence/contract-preflight.json','evidence/previous-red-references.json','evidence/abi-preflight.json','evidence/types.exit','evidence/verify-closed.py']
report={'passed':True,'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'processIdentities':observations,'normalExitAllFiveExternalHandles':all(x['code']==0 and x['signal'] is None for x in run['processes']),'ownedInertChildrenNormalExit':old['planCarrier']['outcome']=={'code':0,'signal':None} and json.loads((e/'old-before-close.json').read_text())['ownedClose']['outcome']=={'code':0,'signal':None},'exactFileSpecificLsof':{'exit':lsof.returncode,'stdout':lsof.stdout,'stderr':lsof.stderr},'closedFileIdentitiesAndHashes':before,'noWalShmJournal':True,'all170TablesExactAgainstIndependentFinalWorkerSnapshot':actual,'integrity':integrity,'foreignKeys':fk,'counts':counts,'homeEmpty':True,'profileExecutableAbsentAndEnvArgsEmpty':True,'originalTurn':turn,'originalRearmedAdmission':admission,'actualNativeIssueCount':0,'businessDecisionAndRearmLedger':ledger,'oldEpoch':oldEpoch,'newEpoch':newEpoch,'sourceHashes352AfterRun':source_hashes,'artifacts':{p:hashlib.sha256((r/p).read_bytes()).hexdigest() for p in paths},'actualQualificationFalse':n['noRealQualification'],'readonlyCheckerInitialMismatch':'Actual ai_profiles.env is empty array [], not empty object {}; corrected checker against existing schema and empty actual value. No App or data change.','neverReopen':True,'scope':'Read-only immutable post-exit audit of my exact new test root. F4 local rearm remains domain running/claimed and unissued; not a safe production startup fixture. No real model/native adapter, external provider, App/GUI or credential. Do not reopen or issue.'}
(e/'independent-closed-audit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print('audit passed',len(actual),len(source_hashes),'db sha',before['smartdd.db']['sha256']);print('sha',hashlib.sha256((e/'independent-closed-audit.json').read_bytes()).hexdigest());print(counts)
