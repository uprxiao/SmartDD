"""Read-only exact A056 isolated seed/startup and pre-action guard.
Reads the current owned DB only with query_only; never issues actions."""
from pathlib import Path
import sqlite3,json,hashlib,sys,time,re,collections
p=Path('/private/tmp/willyou-bot-development.g3HVpS/DEV87-A056-run.ojj0IS');u=p/'userData';d=u/'smartdd.db';w=Path(__file__).resolve().parent
mode=sys.argv[1];assert mode in ('before','startup','pre')
im=p/'evidence/immutable-e-seed.json';detail=p/'evidence/A056-E-precondition-only.json';profile=p/'evidence/profile-startup-expected.json'
j=lambda f:json.loads(f.read_text()); h=lambda b:hashlib.sha256(b).hexdigest();dig=lambda f:hashlib.file_digest(f.open('rb'),'sha256').hexdigest()
canonical=lambda x:json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()
assert dig(im)=='c2e4e07df36598dca57e72863f1f1938bffff116dc4eb1d2e1fea8573fa18acc'
assert dig(profile)=='7d5dbb5c30ff62e27f38efe4f65ff383c9d70e3a6e2c6d1d06fe5585ac4973a0'
seed=j(im);original=j(detail);profileBase=j(profile);t=seed['target'];base=seed['tableFingerprints'];closed=mode=='before'
assert p.resolve()==p and u.resolve()==u and d.resolve()==d and d.stat().st_nlink==1
if closed:assert dig(d)==seed['immutableDatabaseSHA256Before'] and all(not Path(str(d)+s).exists() for s in ('-wal','-shm','-journal'))
c=sqlite3.connect(d.as_uri()+('?mode=ro&immutable=1' if closed else '?mode=ro'),uri=True,timeout=5);c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');c.execute('BEGIN')
q=lambda sql,args=():[dict(x) for x in c.execute(sql,args)]
def enc(v):return {'bytesSHA256':h(v),'bytes':len(v)} if isinstance(v,bytes) else v
def normalize(rows):return [{k:enc(v) for k,v in x.items()} for x in rows]
def sig(rows):return {'count':len(rows),'sha256':h(canonical(normalize(rows)))}
def table(t):
 assert re.fullmatch('[A-Za-z0-9_]+',t)
 if t in ('app_secrets','ai_providers'):
  assert q('SELECT count(*) n FROM '+t)==[{'n':0}];return {'count':0,'sha256':h(canonical([])),'redactedEmpty':True},[]
 order=base[t]['order'];rows=q('SELECT * FROM '+t+(' ORDER BY rowid' if order=='rowid' else ''))
 if order=='canonical':rows=sorted(rows,key=lambda x:canonical(normalize([x])[0]))
 return {**sig(rows),'order':order},rows
names=[x['name'] for x in q("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")];assert set(names)==set(base) and len(names)==171
allTables={};raw={}
for n in names:allTables[n],raw[n]=table(n)
delta={k:{'before':base[k],'current':v} for k,v in allTables.items() if base[k]!=v}
scopes={}
for name,scope in seed['independentScopedRowFingerprints'].items():
 scopes[name]={}
 for n,x in scope.items():
  assert n in names and re.fullmatch('[A-Za-z0-9_]+',x['column'])
  rows=q('SELECT * FROM '+n+' WHERE '+x['column']+' IN ('+','.join('?' for _ in x['values'])+') ORDER BY rowid',tuple(x['values']))
  scopes[name][n]={**sig(rows),'column':x['column'],'values':x['values']}
 assert scopes[name]==scope,(name, [k for k in scope if scope[k]!=scopes[name][k]])
for f in seed['allOwnedRegularUserDataFiles']:
 z=u/f['path'];assert z.resolve()==z and z.is_file() and not z.is_symlink();assert z.stat().st_size==f['bytes'] and dig(z)==f['sha256'],f['path']
safety={}
for k,sql in original['safeCountsQueries'].items():
 a=(t['originalNeverIssuedTurn']['task_id'],) if k.startswith('targetChild') else ()
 safety[k]=q(sql,a)[0].get('count(*)',next(iter(q(sql,a)[0].values())))
for k,v in safety.items():
 if k!='activeResourceLeases':assert v==0,(k,v)
still=q("SELECT turn_id,task_id,client_input_id,source_kind,status,run_id,native_turn_id,started_at,ended_at FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')")
assert still==[t['originalNeverIssuedTurn']]
assert q("SELECT id,work_id,work_run_id,member_id,task_id,turn_id,attempt_id,state,run_id,budget_operation_id,reason FROM bot_admissions WHERE state IN ('queued','claimed','unknown')")==[t['originalAdmission']]
assert q("SELECT id,work_id,project_id,team_id,state,version,ended_at FROM bot_work_runs WHERE id=?",(t['work']['id'],))==[t['work']]
assert q("SELECT count(*) n FROM bot_work_decisions WHERE action='cancel'")==[{'n':0}]
sourceRef=Path('/private/tmp/willyou-a050-dev80-JQEDmx/evidence/startup-initialization-contract.json')
assert dig(sourceRef)=='b0749f60b3f42c061584cda0824d42bd7e7ebd99937e6c61893db1c85cf8080c';knownCatalogue=j(sourceRef)
allowed=set(knownCatalogue['allowedExactStartupDeltaTables'])|{'ai_profiles','ai_run_configs','capability_store_state','bot_launch_clock'}
startupProof=None;ready=True;waiting=[]
physical={'dev':str(d.stat().st_dev),'ino':str(d.stat().st_ino),'originalFileCount':len(seed['allOwnedRegularUserDataFiles'])}
profiles=raw['ai_profiles'];configs=raw['ai_run_configs'];tools=raw['ai_tools'];registry=raw['capability_registry'];leases=raw['capability_resource_leases']
if mode=='before':
 assert not delta and allTables==base and safety==seed['safeCounts']
 assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and q('PRAGMA foreign_key_check')==[]
else:
 assert len(sys.argv)==(4 if mode=='startup' else 5)
 pid=int(sys.argv[2]);birth=sys.argv[3];assert pid>0 and re.fullmatch(r'darwin-proc-v1:[1-9][0-9]*:[0-9]+',birth)
 b=j(w/'before.json');assert physical==b['physical']
 assert set(delta)<=allowed,sorted(set(delta)-allowed)
 epochs=raw['business_host_epochs'];assert len(epochs)<=1
 if epochs:
  ep=epochs[0];assert ep['owner_pid']==pid and ep['owner_started_at']==birth
  gate=Path(u/'.business-host-owner.sqlite');bond=json.loads(ep['gate_binding']);assert gate.is_file() and gate.resolve()==gate
  assert bond['schema']==1 and bond['root']=={'path':str(u),'dev':u.stat().st_dev,'ino':u.stat().st_ino} and bond['gate']=={'dev':gate.stat().st_dev,'ino':gate.stat().st_ino}
 else:waiting.append('new exact business host epoch')
 # No profile, account or authorization is created. Only real no-login detection
 # metadata and the already-existing legacy default/visibility may normalize.
 priorTools=b['startupRows']['ai_tools'];assert len(priorTools)==1;old=priorTools[0]
 approvedTools={old['id']:('claude','/Users/liubu/.local/bin/claude','2.1.334'),'tool-codex':('codex','/Users/liubu/.local/bin/codex','0.173.0'),'tool-antigravity':('antigravity','/Users/liubu/.local/bin/agy','1.5.24')}
 assert len(tools)<=3 and len({x['id'] for x in tools})==len(tools) and any(x['id']==old['id'] for x in tools)
 for x in tools:
  if x==old:continue
  assert x['id'] in approvedTools and (x['kind'],x['executable'],x['version'])==approvedTools[x['id']] and x['installed']==1 and x['login']=='none' and x['custom_path'] is None
  assert x['created_at']<=x['updated_at']<=int(time.time()*1000)+1000
 if len(tools)<3 or any(x['installed']==0 for x in tools):waiting.append('local tool catalogue')
 def strip(rows,fields):return [{k:v for k,v in x.items() if k not in fields} for x in sorted(rows,key=lambda r:r.get('id',r.get('profile_id','')))]
 assert strip(profiles,{'is_default'})==strip(b['startupRows']['ai_profiles'],{'is_default'})
 assert strip(configs,{'home_visible','logged_out','sort_order'})==strip(b['startupRows']['ai_run_configs'],{'home_visible','logged_out','sort_order'})
 assert all(x['env']=='[]' and x['args']=='[]' and x['executable'] is None for x in profiles)
 assert all(x['provider_id'] is None for x in configs)
 if len(tools)==3 and all(x['installed']==1 for x in tools):
  prof={x['id']:x for x in profiles};conf={x['profile_id']:x for x in configs}
  assert prof['fixture-qualified']['is_default']==0 and prof['fixture-unverified']['is_default']==1
  assert conf['fixture-qualified']['source']=='login' and conf['fixture-qualified']['logged_out']==1 and conf['fixture-qualified']['home_visible']==0
  assert conf['fixture-unverified']['source']=='legacy' and conf['fixture-unverified']['logged_out']==0 and conf['fixture-unverified']['home_visible']==1
 counts=dict(knownCatalogue['expectedFirstReadyMetadataCountsForTwoProjects'])
 counts.update({'business_host_epochs':1,'application_binding_slot_revisions':6,'application_project_settings':9,'builtin_plugin_project_preferences':6,'plugin_project_preferences':3,'capability_store_state':1})
 counts.pop('capability_registry',None);counts.pop('capability_resource_operations',None)
 for n,expected in counts.items():
  v=allTables[n]['count']
  if v<expected:waiting.append(n+':'+str(v)+'/'+str(expected))
  else:assert v==expected,(n,v,expected)
 assert len(registry) in (27,32)
 op=raw['capability_resource_operations'];assert len(op)<=23
 if len(op)<22:waiting.append('local resource operations')
 if any(x['state']!='committed' for x in op) or any(x['state']!='activated' for x in raw['capability_install_journal']) or any(x['state']!='released' for x in leases) or any(x['state']!='closed' for x in raw['plugin_runtime_leases']):waiting.append('local catalog resources still initializing')
 known=set(knownCatalogue['approvedLocalResourceIds'])
 for l in leases:assert l['resource_id'] in known and l['owner_kind'] in ('install','ui','application-activation') and l['pid']==pid and l['process_started_at']==birth
 for r in registry:
  f=Path(r['source_path']);assert f.is_relative_to(u) and r['auto_approve']==0
 if not waiting:
  assert all(v==0 for v in safety.values())
  resources=raw['capability_resources'];assert {x['resource_id'] for x in resources}==known and len(resources)==21
  for x in resources:
   rel=Path(x['relative_path']);assert not rel.is_absolute() and '..' not in rel.parts and x['path_scope']=='C' and x['state']=='ready' and x['integrity']=='valid'
   f=u/'capabilities'/rel;assert f.resolve()==f and f.is_dir()
  assert collections.Counter((x['resource_id'],x['owner_kind']) for x in leases)==collections.Counter({(x['resourceId'],x['ownerKind']):x['count'] for x in knownCatalogue['firstBootReleasedLeasePattern']})
  assert len(leases)==38 and len({x['host_instance_id'] for x in leases})==2 and all(x['ended_at'] is not None for x in leases)
  kinds={'application-activation','database-migration','install-agent-adapter','install-application-package','install-legacy-runtime','install-runtime','install-standard-skill'}
  assert len(op) in (22,23) and all(x['kind'] in kinds and x['state']=='committed' and x['error_code'] is None for x in op)
  allowed_apps={'browser','mail','sample-kv','zentao'}
  assert {x['app_id'] for x in raw['capability_active_packages']}==allowed_apps
  for x in raw['capability_packages']:assert h(x['manifest_json'].encode())==x['package_hash']
  for x in raw['capability_agent_adapters']:assert h(x['manifest_json'].encode())==x['adapter_hash']
  old_reg={x['id']:x for x in b['startupRows']['capability_registry']}
  actual_official={x['id']:x for x in registry if x['source_scope']=='bot-method'}
  assert set(actual_official)==set(old_reg)
  for k,x in actual_official.items():assert {a:v for a,v in x.items() if a!='scanned_at'}=={a:v for a,v in old_reg[k].items() if a!='scanned_at'} and x['auto_approve']==0
  expected_extra={'willyou-browser-browser','willyou-browser-reproduce-bug','willyou-mail-work-assistant','willyou-project-db-diagnostics','willyou-remote-password-ssh'}
  extra=[x for x in registry if x['source_scope']!='bot-method'];assert len(extra) in (0,5)
  if extra:assert {x['name'] for x in extra}==expected_extra and all(x['auto_approve']==0 and x['source_scope'] in ('user','host') for x in extra)
  for name in expected_extra:assert (u/'.agents/skills'/name/'SKILL.md').is_file()
  projectIds={'project','other','manual'}
  settings=raw['application_project_settings'];assert {(x['project_id'],x['app_id']) for x in settings}=={(i,a) for i in projectIds for a in ('mail','browser','zentao')} and all(x['enabled']==1 and x['binding_revision']==x['policy_revision']==0 and x['pending_operation_id'] is None for x in settings)
  assert {(x['app_id'],x['added'],x['enabled']) for x in raw['application_catalog_state']}=={('mail',1,1),('browser',1,1),('zentao',1,0)}
  assert len(raw['plugin_installations'])==1 and raw['plugin_installations'][0]['app_id']=='zentao' and raw['plugin_installations'][0]['installed']==1 and raw['plugin_installations'][0]['enabled']==0
  assert len(raw['app_settings'])==1 and raw['app_settings'][0]['key']=='schedule-system-notify' and raw['app_settings'][0]['value']=='true'
  startupProof={'localCatalogReady':True,'localResourceCount':len(resources),'releasedLeases':len(leases),'knownRegistryCount':len(registry),'allOriginalBusinessTablesExact':True,'noNativeQualification':True}
 ready=not waiting
 clock=raw['bot_launch_clock'];assert len(clock)==1 and clock[0]['id']==1 and clock[0]['effective_time']>=clock[0]['last_wall']>=0 and clock[0]['last_uptime']>=0
 if mode=='pre':
  anchor=Path(sys.argv[4]);assert anchor.resolve()==anchor and anchor.is_relative_to(p);a=j(anchor);assert a['ready'] and ready and a['mode']=='startup'
  dynamic={'bot_launch_clock','capability_registry','ai_tools','app_settings'}
  assert all(allTables[k]==a['allTables'][k] for k in names if k not in dynamic),[k for k in names if k not in dynamic and allTables[k]!=a['allTables'][k]]
  assert raw['business_host_epochs']==a['startupRows']['business_host_epochs']
  assert raw['capability_resource_leases']==a['startupRows']['capability_resource_leases']
  for n,fields in [('ai_tools',{'updated_at'}),('capability_registry',{'scanned_at'}),('app_settings',{'updated_at'})]:
   assert strip(raw[n],fields)==strip(a['startupRows'][n],fields),n
# Preserve only known nonsecret metadata and per-row digests/scope, not entire credentials or arbitrary content.
startupRows={n:raw[n] for n in ['ai_profiles','ai_run_configs','ai_tools','app_settings','capability_registry','capability_resource_leases','business_host_epochs','bot_launch_clock']}
rowFingerprints={}
# Only needed for post-action row-scope comparison. All remaining tables stay exact.
mutable=['bot_work_runs','bot_work_decisions','bot_work_events','bot_admissions','bot_execution_attempts','bot_plan_nodes','bot_actual_results','agent_turns','agent_events','agent_items','agent_delegations','agent_delegation_attempts','agent_workspaces','agent_intents','agent_commit_provenance','tasks','agent_tasks','sqlite_sequence']
for n in mutable:
 info=q('PRAGMA table_info('+n+')');pks=[x['name'] for x in sorted(info,key=lambda x:x['pk']) if x['pk']]
 if not pks:pks=['name'] if n=='sqlite_sequence' else []
 assert pks,n
 rows=[]
 for row in raw[n]:
  vals=[row[k] for k in pks]
  scope={k:v for k,v in row.items() if k in ('id','task_id','work_id','work_run_id','turn_id','parent_task_id','child_task_id','attempt_id','agent_attempt_id','delegation_id','workspace_id','node_key','request_key','name','seq')}
  rows.append({'key':vals,'sha256':h(canonical(normalize([row])[0])),'scope':scope})
 rowFingerprints[n]={'primaryKey':pks,'rows':rows}
c.execute('COMMIT');c.close()
if closed:assert dig(d)==seed['immutableDatabaseSHA256After']
print(json.dumps({'mode':mode,'root':str(p),'ready':ready,'knownStartupStillWaiting':waiting,'appIdentity':None if closed else {'pid':pid,'birth':birth},'allTables':allTables,'startupDelta':delta,'startupRows':startupRows,'rowFingerprints':rowFingerprints,'originalScopedIndependent':scopes,'safetyCounts':safety,'physical':physical,'startupProof':startupProof},ensure_ascii=False,indent=2))
