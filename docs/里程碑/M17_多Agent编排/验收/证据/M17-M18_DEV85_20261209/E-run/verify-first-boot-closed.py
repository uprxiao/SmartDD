from pathlib import Path
import sqlite3,json,hashlib,sys,time
p=Path('/private/tmp/willyou-a052-dev80-ZzsdLM'); d=p/'userData/smartdd.db'
mode=sys.argv[1]; assert mode in ('before','live','closed');closed=mode!='live'
sha=lambda b:hashlib.sha256(b).hexdigest();dig=lambda f:hashlib.file_digest(f.open('rb'),'sha256').hexdigest()
j=lambda f:json.loads(f.read_text())
im=p/'evidence/immutable-ready.json';r=p/'evidence/actual-result.json';a=p/'evidence/independent-closed-audit.json'
assert dig(im)=='3170b70d7123c9aa6fb32f3bd574a323d3495c707f54a7161a477c12de10f813'
assert dig(r)=='50ce635682cbba1bd16703c55c020459dccc70e2062d09a97be6d9c71293f37b'
assert dig(a)=='146d61ab900665834a418531a9bbd8040fda81f9c9a26ccdfa3abf80e8c2a53d'
seed=j(im);base=j(r)['tables'];orig=seed['startupCatalog'];physical={}
for k,v in seed['closedFiles'].items():
 x=p/k;st=x.stat()
 assert x.resolve()==x and str(st.st_dev)==v['dev'] and str(st.st_ino)==v['ino'] and st.st_nlink==1 and x.is_file()
 if closed:assert not any(Path(str(x)+s).exists() for s in ('-wal','-shm','-journal'))
 physical[k]={'dev':str(st.st_dev),'ino':str(st.st_ino),'bytes':st.st_size,'sha256':dig(x) if closed else None}
 if mode=='before':assert physical[k]==v
if closed:before=dig(d)
c=sqlite3.connect(d.as_uri()+('?mode=ro&immutable=1' if closed else '?mode=ro'),uri=True,timeout=5);c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');c.execute('BEGIN')
q=lambda s:[dict(row) for row in c.execute(s)]
def sig(t):
 assert t.replace('_','').isalnum()
 rows=q('SELECT * FROM "'+t+'" ORDER BY rowid')
 return {'count':len(rows),'sha256':sha(json.dumps(rows,ensure_ascii=False,separators=(',',':')).encode())}
def norm(x):
 if isinstance(x,bytes):return {'type':'Buffer','data':list(x)}
 if isinstance(x,float) and x.is_integer():return int(x)
 return x
def canonical_sig(t):
 assert t.replace('_','').isalnum()
 compact=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
 rows=sorted([compact({k:norm(x) for k,x in row.items()}) for row in q('SELECT * FROM "'+t+'"')],key=lambda x:x.encode('utf-16be'))
 return {'count':len(rows),'sha256':sha(compact(rows).encode())}
names=[row['name'] for row in q("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
tables={t:canonical_sig(t) for t in names};assert len(tables)==170 and set(tables)==set(base)
protected={t:sig(t) for t in seed['protectedTables']}
assert protected==seed['protectedTables'],[(k,protected[k],v) for k,v in seed['protectedTables'].items() if protected[k]!=v]
safe={k:q(sql)[0]['n'] for k,sql in seed['safetyQueries'].items()}
assert safe==seed['safetyCounts'],(safe,seed['safetyCounts'])
tools=q('SELECT id,kind,executable,custom_path,version,installed,login,created_at,updated_at FROM ai_tools ORDER BY rowid')
profiles=q('SELECT * FROM ai_profiles ORDER BY rowid');runs=q('SELECT * FROM ai_run_configs ORDER BY rowid')
assert profiles==orig['profilesMetadata'] and runs==orig['runConfigsMetadata']
settings=q('SELECT * FROM app_settings ORDER BY rowid')
epochs=q('SELECT * FROM business_host_epochs ORDER BY rowid');clock=q('SELECT * FROM bot_launch_clock ORDER BY rowid')
delta={k:{'before':base[k],'observed':v} for k,v in tables.items() if base[k]!=v}
if mode=='before':
 assert tables==base and not delta,delta
 assert tools==orig['aiToolsMetadata'] and settings==orig['appSettingsMetadata'] and epochs==orig['hostEpochs'] and clock==orig['botLaunchClock']
else:
 assert len(sys.argv)==5;pid=int(sys.argv[2]);birth=sys.argv[3];prev=json.loads(sys.argv[4])
 assert len(epochs)==2 and epochs[0]==orig['hostEpochs'][0]
 e=epochs[1];assert e['instance_id']!=epochs[0]['instance_id'] and e['owner_pid']==pid and e['owner_started_at']==birth and e['gate_binding']==epochs[0]['gate_binding']
 prior=orig['aiToolsMetadata'][0];allowed={prior['id']:('codex','/Users/liubu/.local/bin/codex','0.173.0'),'tool-antigravity':('antigravity','/Users/liubu/.local/bin/agy','1.5.24'),'tool-claude':('claude','/Users/liubu/.local/bin/claude','2.1.334')}
 assert len({x['id'] for x in tools})==len(tools) and prior['id'] in [x['id'] for x in tools] and len(tools)<=3
 for row in tools:
  if row==prior:continue
  assert row['id'] in allowed and (row['kind'],row['executable'],row['version'])==allowed[row['id']] and row['custom_path'] is None and row['installed']==1 and row['login']=='none',row
  assert prior['created_at']<=row['created_at']<=row['updated_at']<=int(time.time()*1000)+1000
  if row['id']==prior['id']:assert row['created_at']==prior['created_at']
 assert len(settings)<=1
 if settings:assert settings[0]['key']=='schedule-system-notify' and settings[0]['value']=='true' and settings[0]['updated_at']>=prior['created_at']
 assert len(clock)<=1
 if prev:assert len(clock)==1 and clock[0]['last_wall']>=prev[0]['last_wall'] and clock[0]['effective_time']>=prev[0]['effective_time']>=prev[0]['last_wall']
 if clock:assert clock[0]['id']==1 and clock[0]['effective_time']>=clock[0]['last_wall']>=0 and clock[0]['last_wall']<=int(time.time()*1000)+1000 and clock[0]['last_uptime']>=0
 # Only non-business startup catalogue initialization/settings/host bookkeeping may change.
 allowed_delta={'ai_tools','app_settings','bot_launch_clock','business_host_epochs','capability_registry','capability_registry_preferences','capability_discovery_roots','capability_store_state','capability_schema_migrations','capability_builtin_package_sources','capability_packages','builtin_plugin_defaults','plugin_builtin_migrations','plugin_installations','plugin_packages','plugin_connection_defaults','application_host_applications','application_host_providers','application_catalog_state'}
 allowed_delta.update({'application_binding_slot_revisions','application_project_settings','builtin_plugin_project_preferences','capability_active_packages','capability_agent_adapters','capability_install_journal','capability_package_contracts','capability_resource_dependencies','capability_resource_leases','capability_resource_operations','capability_resources','plugin_lifecycle_changes','plugin_project_preferences','plugin_runtime_leases','skill_versions'})
 assert set(delta)<=allowed_delta,sorted(set(delta)-allowed_delta)
 assert mode=='closed' # independent closed read of first owned boot only, before any actual UI
 owned=set(x['id'] for x in q('SELECT id FROM projects'));assert len(owned)==3
 ps=q('SELECT project_id,app_id,enabled,binding_revision,pending_operation_id,policy_revision FROM application_project_settings')
 assert len(ps)==9 and {x['project_id'] for x in ps}==owned and {x['app_id'] for x in ps}=={'mail','browser','zentao'} and all(x['enabled']==1 and x['binding_revision']==x['policy_revision']==0 and x['pending_operation_id'] is None for x in ps)
 slots=q('SELECT project_id,app_id,slot,revision FROM application_binding_slot_revisions')
 assert len(slots)==6 and {x['project_id'] for x in slots}==owned and all(x['app_id']=='mail' and x['slot'] in ('foxmail','smtp') and x['revision']==0 for x in slots)
 for t in ('builtin_plugin_project_preferences','plugin_project_preferences'):
  rows=q('SELECT * FROM '+t);assert all(x['project_id'] in owned and x['mode']=='follow' and x['app_id'] in ('mail','zentao') for x in rows)
 packages=q('SELECT app_id FROM capability_active_packages');assert {x['app_id'] for x in packages}=={'browser','mail','sample-kv','zentao'}
 resources=q('SELECT kind,path_scope,relative_path,state,integrity FROM capability_resources');assert len(resources)==21
 for x in resources:
  path=Path(x['relative_path']);assert not path.is_absolute() and '..' not in path.parts and x['path_scope']=='C' and x['state']=='ready' and x['integrity']=='valid'
  f=p/'userData/capabilities'/path;assert f.is_dir() and f.resolve()==f
 assert q("SELECT count(*) n FROM capability_install_journal WHERE state<>'activated'")[0]['n']==0
 assert q("SELECT count(*) n FROM capability_resource_operations WHERE state<>'committed' OR kind NOT IN ('application-activation','database-migration','install-agent-adapter','install-application-package','install-legacy-runtime','install-runtime','install-standard-skill')")[0]['n']==0
 assert q("SELECT count(*) n FROM capability_resource_leases WHERE state<>'released' OR ended_at IS NULL OR owner_kind NOT IN ('application-activation','install','ui')")[0]['n']==0
 assert q("SELECT count(*) n FROM plugin_lifecycle_changes WHERE app_id<>'zentao' OR kind<>'install' OR state<>'committed'")[0]['n']==0
 assert q("SELECT count(*) n FROM plugin_runtime_leases WHERE app_id<>'zentao' OR kind<>'activation' OR state<>'closed' OR ended_at IS NULL")[0]['n']==0
 sk=q('SELECT skill_id FROM skill_versions');assert {x['skill_id'] for x in sk}=={'project-db-diagnostics','remote-password-ssh'}
 initFacts={'privateProjectDefaults':ps,'bindingSlots':slots,'packageIds':packages,'relativeCatalogResources':resources,'allCatalogOperationsCommitted':True,'allCatalogLeasesClosedReleased':True,'localBuiltinSkills':sk,'noApplicationInvocationsOrConnections':True}

if closed:
 assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}]
 assert q('PRAGMA foreign_key_check')==[]
c.execute('COMMIT');c.close()
if closed:assert before==dig(d)
# Original immutable Work material and original private project files may not change.
frozen={}
for folder in [p/'userData/bot-content',p/'userData/bot-methods',p/'userData/bot-work-content',p/'project-a',p/'project-b',p/'project-q']:
 assert folder.resolve()==folder
 for x in sorted(folder.rglob('*')):
  assert x.resolve()==x and not x.is_symlink()
  if x.is_file():
   st=x.stat();frozen[str(x.relative_to(p))]={'bytes':st.st_size,'dev':str(st.st_dev),'ino':str(st.st_ino),'sha256':dig(x)}
ref=Path(__file__).resolve().parent/'physical-before.json'
if mode=='before':assert not ref.exists() or frozen==j(ref)
else:assert frozen==j(ref)
print(json.dumps({'mode':mode,'protectedTables':protected,'safetyCounts':safe,'physical':physical,'immutableFiles':frozen,'tableCount':len(tables),'allTables':tables,'initFacts':initFacts,'tableChangesFromSeed':delta,'tools':tools,'profiles':profiles,'runConfigs':runs,'settings':settings,'epochs':epochs,'clock':clock,'closedIntegrityAndForeignKeys':closed},ensure_ascii=False,indent=2))
