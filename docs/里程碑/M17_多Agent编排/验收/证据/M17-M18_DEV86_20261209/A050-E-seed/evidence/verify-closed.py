from pathlib import Path
import subprocess,json,sys,sqlite3,hashlib,re,datetime
r=Path(sys.argv[1]);e=r/'evidence';helper=e/'willyou-process-identity';d=json.loads((e/'actual-result.json').read_text());c=json.loads((e/'worker-closed.json').read_text());physical=json.loads((e/'physical-close.json').read_text());assert d['passed'] and c['dbClosed'] and c['gateReleased']
identities={'worker':d['hostIdentity'],**{v['label']:v['identity'] for v in physical['carriers']}};observed={}
for name,ident in identities.items():
 actual=json.loads(subprocess.check_output([str(helper),str(ident['pid'])],text=True));assert actual=={'schema':1,'state':'stopped'};item={'identity':ident,'actual':actual}
 if name!='worker':
  g=json.loads(subprocess.check_output([str(helper),'--owned-process-group',str(ident['pid']),ident['startedAt']],text=True));assert g['state']=='stopped' and not g['processes'];item['group']=g
 observed[name]=item
assert all(v['outcome']=={'code':0,'signal':None} and v['stderr']=='' for v in physical['carriers'])
f=[r/'userData'/p for p in ['smartdd.db','.business-host-owner.sqlite','.database-access.sqlite']]
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
for p in f:assert p.is_file() and not p.is_symlink() and not any(Path(str(p)+s).exists() for s in ['-wal','-shm','-journal'])
for record in [d['drainO']]+([d['drainO2']] if d['drainO2'] else []):
 p=Path(record['physical']['path']);assert p.parent==r/'project-o' and sha(p)==record['done']['digest'];assert p.stat().st_size==record['done']['bytes'];assert record['queue']['state']=='released' and record['run']['state']=='stopped';f.append(p)
alias=Path(d['alias']);assert alias.resolve()==r/'project-o';assert d['direct']==d['equivalent'];assert d['direct']['identity'].endswith(':'+str(alias.stat().st_dev)+':'+str(alias.stat().st_ino));assert alias.is_symlink()==(d['mode']=='is')
facts=lambda:{str(p.relative_to(r)):{'dev':str(p.stat().st_dev),'ino':str(p.stat().st_ino),'bytes':p.stat().st_size,'sha256':sha(p)} for p in f}
before=facts();lsof=subprocess.run(['/usr/sbin/lsof','-nP','-t','--',*map(str,f)],text=True,capture_output=True,timeout=5);assert lsof.returncode==1 and not lsof.stdout.strip() and not lsof.stderr.strip()
db=sqlite3.connect(f'file:{r/"userData/smartdd.db"}?mode=ro&immutable=1',uri=True);db.row_factory=sqlite3.Row
j=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
def norm(x):
 if isinstance(x,bytes):return {'type':'Buffer','data':list(x)}
 if isinstance(x,float) and x.is_integer():return int(x)
 return x
tables=[x[0] for x in db.execute("select name from sqlite_schema where type='table' and name not like 'sqlite_%' order by name")];assert set(tables)==set(d['tables']);allHashes={}
for t in tables:
 assert re.fullmatch('[A-Za-z0-9_]+',t)
 a=sorted((j({k:norm(row[k]) for k in row.keys()}) for row in db.execute('select * from "'+t+'"')),key=lambda s:s.encode('utf-16be'));allHashes[t]={'count':len(a),'sha256':hashlib.sha256(j(a).encode()).hexdigest()}
assert allHashes==d['tables'];integrity=[x[0] for x in db.execute('pragma integrity_check')];fk=[dict(x) for x in db.execute('pragma foreign_key_check')];assert integrity==['ok'] and not fk
counts={t:db.execute('select count(*) from '+t).fetchone()[0] for t in ['bot_works','bot_work_runs','bot_admissions','bot_budget_operations','bot_launch_preparations','agent_turns','tasks','agent_directory_queue','capability_runs','agent_bindings','capability_run_activities','capability_run_processes','bot_execution_attempts','agent_delegations','ai_providers','app_secrets','ai_tools','bot_native_profile_probes','business_host_epochs','__drizzle_migrations']}
for t in ['bot_work_runs','bot_launch_preparations','capability_run_activities','capability_run_processes','bot_execution_attempts','agent_delegations','ai_providers','app_secrets','bot_native_profile_probes']:assert counts[t]==0
assert counts['business_host_epochs']==1 and counts['__drizzle_migrations']==56 and counts['capability_runs']==(2 if d['mode']=='is' else 1)
assert counts['ai_tools']==(0 if d['mode']=='is' else 1)
assert db.execute("select count(*) from bot_work_events where kind='native-turn-issue-authorized'").fetchone()[0]==0
assert db.execute("select count(*) from bot_admissions where state in ('claimed','unknown')").fetchone()[0]==0
assert db.execute("select count(*) from agent_directory_queue where state in ('queued','active')").fetchone()[0]==0
assert db.execute("select count(*) from bot_budget_operations where state not in ('cancelled')").fetchone()[0]==0
assert db.execute("select count(*) from capability_runs where state not in ('stopped','failed')").fetchone()[0]==0
assert db.execute("select count(*) from agent_bindings where native_id is not null or native_confirmed_at is not null").fetchone()[0]==0
A=d['targets']['A'];turn=dict(db.execute('select * from agent_turns where turn_id=?',(A['turnId'],)).fetchone());admission=dict(db.execute('select * from bot_admissions where id=?',(d['initial']['A']['id'],)).fetchone());assert admission['task_id']==A['taskId'] and admission['turn_id']==A['turnId']
if d['mode']=='is':assert turn['status']=='canceled' and admission['state']=='released' and db.execute("select count(*) from agent_turns where status in ('accepted','dispatching','started','unknown')").fetchone()[0]==0
else:assert turn==A['originalInput'] and admission['state']=='queued' and admission['reason']=='actual-other-native-owner' and db.execute("select count(*) from agent_turns where status in ('accepted','dispatching','started','unknown')").fetchone()[0]==1
assert turn['native_turn_id'] is None and turn['run_id'] is None and turn['started_at'] is None
catalog={t:[dict(v) for v in db.execute('select * from '+t+' order by rowid')] for t in ['ai_tools','ai_profiles','ai_run_configs','app_settings','business_host_epochs','bot_launch_clock']}
p=catalog['ai_profiles'][0];assert p['id']=='profile-local' and p['executable'] in (None,'') and json.loads(p['env'])==[] and json.loads(p['args'])==[] and p['is_default']==(0 if d['mode']=='seed' else 1)
if d['mode']=='seed':assert len(catalog['ai_tools'])==1 and catalog['ai_tools'][0]['login']=='none' and catalog['ai_tools'][0]['installed']==0 and catalog['ai_run_configs'][0]['logged_out']==1 and catalog['ai_run_configs'][0]['home_visible']==0
db.close();assert facts()==before;assert not list((r/'home').iterdir())
m=json.loads((e/'DEV80-source-manifest.json').read_text());paths=[]
for g in ('overlay','approvedAssets'):
 for v in m[g]:assert sha(r/'source'/v['path'])==v['sha256'];paths.append(v)
assets=['source/src/main/core/bots/a050-private-ordinary.ts','source/a050-build.mjs','source/a050-bundle/worker.mjs','driver/writer.cjs','evidence/actual-result.json','evidence/actual-stages.json','evidence/worker-closed.json','evidence/physical-close.json','evidence/module-preflight.json','evidence/types.exit','evidence/types-first-red.out','evidence/verify-closed.py']
report={'passed':True,'mode':d['mode'],'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'observedProcesses':observed,'allCarrierExitsNormal':True,'exactLsof':{'exit':lsof.returncode,'stdout':lsof.stdout,'stderr':lsof.stderr},'closedPhysicalFiles':before,'noWalShmJournal':True,'aliasExact':{'original':d['direct'],'equivalent':d['equivalent'],'alias':str(alias),'physical':str(alias.resolve()),'isSymbolicLink':alias.is_symlink()},'allTablesExactAgainstActualWorker':allHashes,'integrity':integrity,'foreignKeys':fk,'counts':counts,'originalAAfter':{'turn':turn,'admission':admission},'startupCatalog':catalog,'sourcePathsChecked':len(paths),'sourceManifestSHA256':sha(e/'DEV80-source-manifest.json'),'artifacts':{p:sha(r/p) for p in assets if (r/p).is_file()},'noPhysicalResourcePending':True,'scope':'Actual local F5 controlled ordinary writers and managed queue; no actual model/provider/native ACL. Only this own new test root.'}
(e/'independent-closed-audit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print('closed',len(observed),'170 tables',len(tables),'363 sources',len(paths),'db',before['userData/smartdd.db']['sha256'],'audit',sha(e/'independent-closed-audit.json'));print(counts)
