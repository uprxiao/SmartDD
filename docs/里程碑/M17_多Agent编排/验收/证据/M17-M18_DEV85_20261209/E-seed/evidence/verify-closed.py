from pathlib import Path
import subprocess,json,sys,sqlite3,hashlib,re,datetime
r=Path(sys.argv[1]);e=r/'evidence';helper=e/'willyou-process-identity';d=json.loads((e/'actual-result.json').read_text());c=json.loads((e/'worker-closed.json').read_text());assert d['passed'] and len(d['allStages'])==5 and c['dbClosed'] and c['gateReleased']
identities={'worker':d['ownerIdentity'],'A':d['ordinary']['A']['identity'],'B':d['ordinary']['B']['identity']}
if d['writerAfter']:identities['writer']=d['writerAfter']['identity']
observed={}
for name,ident in identities.items():
 actual=json.loads(subprocess.check_output([str(helper),str(ident['pid'])],text=True));assert actual=={'schema':1,'state':'stopped'};item={'identity':ident,'actual':actual}
 if name in ['A','B']:
  g=json.loads(subprocess.check_output([str(helper),'--owned-process-group',str(ident['pid']),ident['startedAt']],text=True));assert g['state']=='stopped' and not g['processes'];item['group']=g
 observed[name]=item
f=[r/'userData'/p for p in ['smartdd.db','.business-host-owner.sqlite','.database-access.sqlite']]
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
fact=lambda:{str(p.relative_to(r)):{'dev':str(p.stat().st_dev),'ino':str(p.stat().st_ino),'bytes':p.stat().st_size,'sha256':sha(p)} for p in f}
for p in f:
 assert p.is_file() and not p.is_symlink()
 assert not any(Path(str(p)+suffix).exists() for suffix in ['-wal','-shm','-journal'])
if d['writerAfter']:
 wf=Path(d['writerAfter']['file']['path']);assert wf==r/'project-a/a052-own-write.txt';assert sha(wf)==d['writerAfter']['sha256'];f.append(wf)
before=fact();lsof=subprocess.run(['/usr/sbin/lsof','-nP','-t','--',*map(str,f)],text=True,capture_output=True,timeout=5);assert lsof.returncode==1 and not lsof.stdout.strip() and not lsof.stderr.strip()
db=sqlite3.connect(f'file:{r/"userData/smartdd.db"}?mode=ro&immutable=1',uri=True);db.row_factory=sqlite3.Row
j=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
def norm(x):
 if isinstance(x,bytes):return {'type':'Buffer','data':list(x)}
 if isinstance(x,float) and x.is_integer():return int(x)
 return x
tables=[x[0] for x in db.execute("select name from sqlite_schema where type='table' and name not like 'sqlite_%' order by name")];assert set(tables)==set(d['tables']);allHashes={}
for t in tables:
 assert re.fullmatch('[A-Za-z0-9_]+',t)
 rows=sorted((j({k:norm(row[k]) for k in row.keys()}) for row in db.execute('select * from "'+t+'"')),key=lambda s:s.encode('utf-16be'))
 allHashes[t]={'count':len(rows),'sha256':hashlib.sha256(j(rows).encode()).hexdigest()}
assert allHashes==d['tables']
integrity=[x[0] for x in db.execute('pragma integrity_check')];fk=[dict(x) for x in db.execute('pragma foreign_key_check')];assert integrity==['ok'] and not fk
counts={t:db.execute('select count(*) from '+t).fetchone()[0] for t in ['bot_works','bot_work_runs','bot_admissions','bot_budget_operations','bot_launch_preparations','agent_turns','tasks','agent_directory_queue','capability_runs','capability_run_activities','capability_run_processes','bot_execution_attempts','agent_delegations','ai_providers','app_secrets','ai_tools','bot_native_profile_probes','business_host_epochs','__drizzle_migrations']}
for t in ['bot_work_runs','bot_launch_preparations','capability_runs','capability_run_activities','capability_run_processes','bot_execution_attempts','agent_delegations','ai_providers','app_secrets','bot_native_profile_probes']:assert counts[t]==0,(t,counts)
assert counts['business_host_epochs']==1 and counts['__drizzle_migrations']==56
assert counts['ai_tools']==(1 if d['mode']=='seed' else 0)
assert db.execute("select count(*) from bot_work_events where kind='native-turn-issue-authorized'").fetchone()[0]==0
assert db.execute("select count(*) from bot_admissions where state in ('claimed','unknown')").fetchone()[0]==0
assert db.execute("select count(*) from agent_directory_queue where state in ('queued','active')").fetchone()[0]==0
assert db.execute("select count(*) from bot_budget_operations where state not in ('cancelled')").fetchone()[0]==0
p=db.execute('select id,executable,env,args,is_default from ai_profiles').fetchone();assert p['id']=='profile-local' and p['executable'] in (None,'') and json.loads(p['env'])==[] and json.loads(p['args'])==[] and p['is_default']==(0 if d['mode']=='seed' else 1)
waitingTarget=d['targets']['U'] if d['mode']=='is' else d['targets']['A'];turn=dict(db.execute('select * from agent_turns where turn_id=?',(waitingTarget['turnId'],)).fetchone());assert turn==waitingTarget['originalInput'] and turn['status']=='accepted' and turn['run_id'] is None and turn['native_turn_id'] is None
waiting=dict(db.execute("select * from bot_admissions where state='queued'").fetchone());assert waiting['id']==d['waiting'][0]['id'] and waiting['reason']=='user-terminal-current-directory-unverified'
assert db.execute("select count(*) from agent_turns where status in ('accepted','dispatching','started')").fetchone()[0]==1
assert db.execute("select count(*) from bot_admissions where state='queued'").fetchone()[0]==1
catalogs={}
for t in ['ai_tools','ai_profiles','ai_run_configs','app_settings']:
 if t in tables:
  if t=='ai_tools':
   catalogs[t]=[dict(x) for x in db.execute('select * from ai_tools order by rowid')]
   assert all(x['login']=='none' and x['installed']==0 and x['custom_path'] is None for x in catalogs[t])
  if t=='ai_profiles':catalogs[t]=[{'id':p['id'],'executableAbsent':True,'envEmpty':True,'argsEmpty':True,'is_default':p['is_default']}]
  if t=='ai_run_configs':catalogs[t]=[dict(x) for x in db.execute('select * from ai_run_configs order by rowid')]
  if t=='app_settings':catalogs[t]=[dict(x) for x in db.execute('select * from app_settings order by rowid')]
db.close();assert fact()==before
homeFiles=[]
for hf in (r/'home').rglob('*'):
 if hf.is_file():homeFiles.append({'path':str(hf.relative_to(r/'home')),'bytes':hf.stat().st_size,'sha256':sha(hf)})
 assert not hf.is_symlink()
# A normal test shell may create an isolated history. Nothing else.
assert all(x['path'] in ['history.txt','.sh_history','.bash_history'] for x in homeFiles),homeFiles
m=json.loads((e/'DEV80-source-manifest.json').read_text());paths=[]
for group in ['overlay','approvedAssets']:
 for row in m[group]:
  assert sha(r/'source'/row['path'])==row['sha256'];paths.append(row)
assets=['source/src/main/core/bots/a052-private-manual-terminal.ts','source/a052-build.mjs','source/a052-bundle/worker.mjs','driver/writer.cjs','evidence/actual-result.json','evidence/actual-stages.json','evidence/worker-closed.json','evidence/physical-close-transcripts.json','evidence/module-preflight.json','evidence/types.exit','evidence/previous-reds.json','evidence/verify-closed.py']
report={'passed':True,'mode':d['mode'],'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'observedProcesses':observed,'exactLsof':{'exit':lsof.returncode,'stdout':lsof.stdout,'stderr':lsof.stderr},'closedPhysicalFiles':before,'noWalShmJournal':True,'allTablesExactAgainstActualWorker':allHashes,'integrity':integrity,'foreignKeys':fk,'counts':counts,'originalWaitingTurn':turn,'originalWaitingAdmission':waiting,'actualScope':'Controlled F5 resource qualification, real work prepare scope/host admission and real ordinary manual PTY. No real native issuance, App, model, provider, credentials or network.','homeSyntheticHistoryOnly':homeFiles,'startupNonsecretMetadata':catalogs,'sourcePathsChecked':len(paths),'sourceManifestSHA256':sha(e/'DEV80-source-manifest.json'),'artifacts':{p:sha(r/p) for p in assets if (r/p).is_file()},'noPhysicalResourcePending':True,'neverReopenForBusiness':d['mode']=='is','readOnlyESeedConfirmationRequired':d['mode']=='seed'}
(e/'independent-closed-audit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print('closed',len(observed),'all tables',len(allHashes),'source',len(paths),'db',before['userData/smartdd.db']['sha256'],'audit',sha(e/'independent-closed-audit.json'));print(counts);print(homeFiles)
