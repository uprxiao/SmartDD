"""Own DEV110 synthetic B006/B007 data only, immutable seed / readonly live.
No App/CLI/credential/network/write operations to the database. Full table
hashes; only exact one legitimate V2 delta allowed in business tables.
Coordinator separately checks the normal local boot catalogue/lifecycle.
CLI: seed | before | verify <1|2> [--closed] [--pid PID --birth BIRTH --epochs 1|2]
"""
from pathlib import Path
import sqlite3,json,hashlib,sys,argparse,os,stat
p=Path('/private/tmp/willyou-dev110-b006-config.nWgWij')
assert Path(__file__).resolve()==p/'driver/audit-config-v2.py'
db=p/'userData/smartdd.db'; e=p/'evidence'; source=e/'fixture-result.json'; original=e/'fixture-closure.json'; baseline=e/'seed-readonly-audit.json'
j=lambda x:json.loads(x.read_text())
sha=lambda b:hashlib.sha256(b).hexdigest()
dig=lambda f:hashlib.file_digest(f.open('rb'),'sha256').hexdigest()
compact=lambda o:json.dumps(o,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False)
digest=lambda o:sha(compact(o).encode())
f=j(source); cl=j(original); T=f['template']; target=f['expectedModel']
assert dig(source)=='6fc45630f7278bf7a340ec11b4a736ab9b27dd31af226f57d32fe84f7adffa08'
assert dig(original)=='923a83f1e00812c3fe33c5c8c0e89f4908722ee266bc10f272ab926c85d1fbaf'
a=argparse.ArgumentParser();a.add_argument('mode',choices=['seed','before','verify']);a.add_argument('version',type=int,nargs='?',default=1,choices=[1,2]);a.add_argument('--closed',action='store_true');a.add_argument('--pid',type=int);a.add_argument('--birth');a.add_argument('--epochs',type=int,choices=[1,2]);args=a.parse_args()
assert db.resolve()==db and db.is_file() and not db.is_symlink();ds=db.stat()
identity={'dev':str(ds.st_dev),'ino':str(ds.st_ino),'size':str(ds.st_size)}
assert identity['dev']==cl['dev'] and identity['ino']==cl['ino']
closed=args.closed or args.mode in ('seed','before')
sidecars=[x for x in ['-wal','-shm','-journal'] if Path(str(db)+x).exists()]
if closed:assert not sidecars,sidecars
if args.mode in ('seed','before'):assert identity['size']==cl['size'] and dig(db)==cl['sha256']
uri=db.as_uri()+'?mode=ro'+('&immutable=1' if closed else '')
conn=sqlite3.connect(uri,uri=True,timeout=5);conn.row_factory=sqlite3.Row
conn.execute('PRAGMA query_only=ON');conn.execute('BEGIN')
def q(sql,args=()):return [dict(x) for x in conn.execute(sql,args)]
def count(t):return conn.execute('SELECT count(*) FROM "'+t+'"').fetchone()[0]
def normal(x):
 if isinstance(x,bytes):return {'bytes':len(x),'sha256':sha(x)}
 return x
def table(t):return sorted([{k:normal(v) for k,v in x.items()} for x in q('SELECT * FROM "'+t+'"')],key=compact)
def sig(t):r=table(t);return {'count':len(r),'sha256':digest(r)}
def files():
 out={}
 for d in [p/'userData/bot-content',p/'userData/bot-methods']:
  assert d.resolve()==d and d.is_dir()
  for x in sorted(d.rglob('*')):
   assert not x.is_symlink() and x.resolve()==x
   if x.is_file():
    st=x.stat();out[str(x.relative_to(p))]={'sha256':dig(x),'bytes':st.st_size,'dev':str(st.st_dev),'ino':str(st.st_ino)}
 return out
try:
 quick=conn.execute('PRAGMA quick_check').fetchone()[0];fk=q('PRAGMA foreign_key_check');assert quick=='ok' and not fk
 # Never read actual secret values; authoritative isolated zero count first.
 assert count('app_secrets')==0
 assert q('SELECT count(*) n FROM ai_providers WHERE secret_ref IS NOT NULL OR key_hint IS NOT NULL')==[{'n':0}]
 assert q("SELECT count(*) n FROM ai_run_configs WHERE source<>'provider'")==[{'n':0}]
 safetyNames=['app_secrets','bot_native_profile_probes','bot_works','bot_work_runs','bot_execution_attempts','bot_admissions','bot_launch_preparations','bot_budget_operations','tasks','agent_tasks','agent_turns','capability_runs','agent_delegations','agent_bindings','agent_driver_probes','agent_directory_queue','agent_events','agent_items','agent_requests','agent_workspaces','capability_bridge_observations','capability_run_processes','capability_run_preparations','capability_run_activities','application_connections','application_invocations','application_project_bindings','application_secret_changes','application_read_receipt_checks','application_data_operations','plugin_write_approvals','plugin_ui_reads','mail_drafts','mail_send_grants','mail_send_executions','mail_send_intents','browser_operations','projects','schedule_plans','schedule_occurrences','scheduled_turn_origins']
 safety={name:count(name) for name in safetyNames};assert all(v==0 for v in safety.values()),safety
 names=[x['name'] for x in q("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
 assert len(names)==170
 tables={t:sig(t) for t in names}
 raw={t:table(t) for t in ('bot_templates','bot_template_revisions','bot_content_objects','bot_content_operations','ai_tools','app_settings','capability_registry','business_host_epochs','bot_launch_clock')}
 originalFiles=files()
 if args.mode=='seed':
  assert not baseline.exists()
  assert len(raw['bot_templates'])==7 and len(raw['bot_template_revisions'])==7
  assert len(raw['bot_content_objects'])==21 and len(raw['bot_content_operations'])==7
  assert digest(T['config'])==T['digest']
  actual={'kind':'immutable seed read-only, whole business and file identities','fixtureSHA':dig(source),'dbSHA256':dig(db),'dbIdentity':identity,'databaseQuickCheck':quick,'foreignKeyViolations':fk,'tables':tables,'rawControlledReferenceRows':raw,'protectedFiles':originalFiles,'safety':safety}
  baseline.write_text(json.dumps(actual,ensure_ascii=False,indent=2)+'\n');print(json.dumps({'ready':True,'tables':len(tables),'protectedFiles':len(originalFiles),'safetyCount':len(safety),'baselineSHA':dig(baseline)}));sys.exit(0)
 base=j(baseline); assert set(base['tables'])==set(tables)
 before=base['rawControlledReferenceRows'];delta={t:{'before':base['tables'][t],'after':tables[t]} for t in names if base['tables'][t]!=tables[t]}
 if args.mode=='before':
  assert not delta;assert originalFiles==base['protectedFiles']
  print(json.dumps({'ready':True,'exactSeedDbSHA':dig(db),'identity':identity,'unchangedTables':170,'unchangedFiles':len(originalFiles),'safety':safety}));sys.exit(0)
 catalogs=j(p/'driver/known-catalog-contract-v2.json')
 startup=set(catalogs['allowedExactStartupDeltaTables'])
 business={'bot_templates','bot_template_revisions','bot_content_objects','bot_content_operations'}
 allowed=startup|(business if args.version==2 else set())
 assert set(delta)<=allowed,sorted(set(delta)-allowed)
 # All original content bytes / IDs remain unchanged.
 assert all(originalFiles.get(k)==v for k,v in base['protectedFiles'].items())
 oldT=next(x for x in before['bot_templates'] if x['id']==T['id']);newT=next(x for x in raw['bot_templates'] if x['id']==T['id'])
 oldV=next(x for x in before['bot_template_revisions'] if x['id']==T['initialRevisionId'])
 assert oldV in raw['bot_template_revisions'];assert len(raw['bot_templates'])==7
 assert [x for x in raw['bot_templates'] if x['id']!=T['id']]==[x for x in before['bot_templates'] if x['id']!=T['id']]
 if args.version==1:
  for k in business:assert k not in delta
  assert originalFiles==base['protectedFiles']
  revision={'id':oldV['id'],'number':1,'digest':oldV['digest'],'model':json.loads(oldV['config_json'])['model']}
 else:
  assert set(delta)&business==business
  additions={k:[r for r in raw[k] if r not in before[k]] for k in business if k!='bot_templates'}
  assert len(additions['bot_template_revisions'])==1 and len(additions['bot_content_operations'])==1 and len(additions['bot_content_objects'])==3
  for k in additions:assert all(r in raw[k] for r in before[k])
  newV=additions['bot_template_revisions'][0]
  assert newV['template_id']==T['id'] and newV['revision_no']==2 and newV['saved_at']>=oldV['saved_at']
  assert {**oldT,'current_revision_id':newV['id']}==newT
  newcfg=json.loads(newV['config_json']);oldcfg=json.loads(oldV['config_json'])
  assert newcfg['model']==target
  assert newV['digest']==digest({**T['config'],'model':target})
  assert {k:v for k,v in newcfg.items() if k not in ('soul','scope','sop','model')}=={k:v for k,v in oldcfg.items() if k not in ('soul','scope','sop','model')}
  op=additions['bot_content_operations'][0];assert op['owner_kind']=='template' and op['owner_id']==T['id'] and op['project_id'] is None and op['state']=='committed' and op['settled_at'] is not None
  received={o['content_kind']:o for o in additions['bot_content_objects']};assert set(received)=={'soul','scope','sop'}
  owner={'kind':'template','id':T['id'],'projectId':None};ownerKey=digest(owner);expectedNew={}
  for kind,x in received.items():
   assert x['operation_id']==op['id'] and x['owner_kind']=='template' and x['owner_id']==T['id'] and x['project_id'] is None
   assert newcfg[kind]=={'id':x['id'],'digest':x['digest'],'bytes':x['bytes']}
   assert {k:v for k,v in newcfg[kind].items() if k!='id'}=={k:v for k,v in oldcfg[kind].items() if k!='id'}
   assert newcfg[kind]['id']!=oldcfg[kind]['id']
   path='userData/bot-content/objects/'+ownerKey+'/'+x['id'];assert path in originalFiles
   expectedNew[path]=originalFiles[path];assert expectedNew[path]['sha256']==x['digest'] and expectedNew[path]['bytes']==x['bytes']
  assert set(originalFiles)-set(base['protectedFiles'])==set(expectedNew)
  manifest=json.loads(op['manifest_json']);assert manifest['operationId']==op['id'] and manifest['owner']==owner
  assert {x['kind']:x['ref'] for x in manifest['objects']}=={k:newcfg[k] for k in received}
  revision={'id':newV['id'],'number':2,'digest':newV['digest'],'model':newcfg['model'],'newContentOperation':op['id'],'newContentFileCount':3}
 # Independently classify nonsecret startup metadata. No auth, no permission.
 tools=raw['ai_tools'];oldTool=before['ai_tools'][0];known={'tool-codex':('codex','/Users/liubu/.local/bin/codex','0.173.0'),'tool-claude':('claude','/Users/liubu/.local/bin/claude','2.1.334'),'tool-antigravity':('antigravity','/Users/liubu/.local/bin/agy','1.5.24')}
 assert len(tools)<=3 and len({x['id'] for x in tools})==len(tools)
 for row in tools:
  assert row['id'] in known and (row['kind'],row['executable'],row['version'])==known[row['id']],row
  assert row['custom_path'] is None and row['login']=='none' and row['installed']==1
  if row['id']==oldTool['id']:assert row['created_at']==oldTool['created_at']
 assert any(x['id']==oldTool['id'] for x in tools)
 settings=raw['app_settings'];assert all(r['key']=='schedule-system-notify' and r['value']=='true' for r in settings) and len(settings)<=1
 regs=raw['capability_registry'];assert len(regs) in (27,32)
 bykey=lambda rows:{r['id']:r for r in rows}
 oldRegs=bykey(before['capability_registry']);assert len(oldRegs)==27
 def core(r):return {k:v for k,v in r.items() if k not in ('discovered_at','scanned_at')}
 assert all(x['auto_approve']==0 for x in regs)
 assert {r['id']:core(r) for r in regs if r['source_scope']=='bot-method'}=={k:core(v) for k,v in oldRegs.items()}
 def regnorm(r):
  d={k:v for k,v in r.items() if k not in ('id','discovered_at','scanned_at','source_path')}
  path=Path(r['source_path']);assert path.resolve()==path and path.is_relative_to(p) and path.is_file() and not path.is_symlink()
  d['relativeSourcePath']=str(path.relative_to(p));return d
 additional=[regnorm(r) for r in regs if r['source_scope']!='bot-method']
 assert not additional or sorted(map(compact,additional))==sorted(map(compact,catalogs['additionalRegistryRows']))
 pref=q('SELECT * FROM capability_registry_preferences');assert all(x['auto_manage']==0 for x in pref)
 catalog=q('SELECT app_id,added,enabled,revision FROM application_catalog_state ORDER BY app_id')
 expectedCatalog=[{'app_id':'browser','added':1,'enabled':1,'revision':1},{'app_id':'mail','added':1,'enabled':1,'revision':1},{'app_id':'zentao','added':1,'enabled':0,'revision':1}]
 assert all(x in expectedCatalog for x in catalog) and len({x['app_id'] for x in catalog})==len(catalog)
 plugin=q('SELECT app_id,installed,enabled FROM plugin_installations');assert not plugin or plugin==[{'app_id':'zentao','installed':1,'enabled':0}]
 leases=q('SELECT resource_id,owner_kind,pid,process_started_at,state,ended_at FROM capability_resource_leases')
 pl=q('SELECT host_pid,host_started_at,state,ended_at FROM plugin_runtime_leases')
 epochs=raw['business_host_epochs']
 if args.epochs is not None:
  assert len(epochs)==args.epochs and args.pid and args.birth
  assert epochs[-1]['owner_pid']==args.pid and epochs[-1]['owner_started_at']==args.birth
  allowedOwners={(r['owner_pid'],r['owner_started_at']) for r in epochs}
  assert all((r['pid'],r['process_started_at']) in allowedOwners for r in leases)
  assert all((r['host_pid'],r['host_started_at']) in allowedOwners for r in pl)
 assert len(raw['bot_launch_clock'])<=1
 # Fresh fixture intentionally has no capability store/activation. The real
 # App may create only this one exact store identity, not change business data.
 storeState=q('SELECT * FROM capability_store_state')
 assert count('capability_schema_migrations')==0 # all four exact packaged manifests have empty migration arrays
 assert len(storeState)<=1
 ownStore=None
 if storeState:
  ownerFile=p/'userData/capabilities/.store-id.json'
  assert ownerFile.resolve()==ownerFile and ownerFile.is_file() and not ownerFile.is_symlink()
  ident=j(ownerFile);assert ident.get('schema')==1 and isinstance(ident.get('storeId'),str)
  ownStore=ident['storeId']
  assert storeState==[{'singleton':1,'store_id':ownStore,'resource_generation':1,'maintenance_state':'ready','maintenance_operation_id':None}]
 resources=q('SELECT resource_id,state,integrity,owner_store_id FROM capability_resources')
 resourceIds=set(catalogs['approvedLocalResourceIds'])
 assert len({r['resource_id'] for r in resources})==len(resources) and all(r['resource_id'] in resourceIds for r in resources)
 assert all(x['owner_store_id']==ownStore for x in resources)
 ops=q('SELECT kind,owner_store_id,state,error_code FROM capability_resource_operations')
 assert all(x['kind'] in catalogs['resourceOperationKinds'] and x['owner_store_id']==ownStore and x['state']=='committed' and x['error_code'] is None for x in ops)
 assert all(x['resource_id'] in resourceIds and x['owner_kind'] in catalogs['firstBootLeaseKinds'] for x in leases)
 assert all(x['state'] in ('held','active','released') for x in leases)
 bootstrapReady=args.epochs is None or (len(storeState)==1 and len(tools)==3 and catalog==expectedCatalog and len(plugin)==1 and
   {r['resource_id'] for r in resources}==resourceIds and all(r['state']=='ready' and r['integrity']=='valid' for r in resources))
 pending=[r for r in leases if r['state']!='released' or r['ended_at'] is None]+[r for r in pl if r['state']!='closed' or r['ended_at'] is None]
 report={'ready':not pending and bootstrapReady,'kind':'strict private business/read-only observation; controlled model metadata; separate coordinator physical/catalog audit required','expectedVersion':args.version,'dbIdentity':identity,'sidecars':sidecars,'quickCheck':quick,'foreignKeyViolations':fk,'revision':revision,'tables':tables,'exactBusinessDelta':sorted(set(delta)&business),'startupMetadataDelta':{k:v for k,v in delta.items() if k in startup},'safetyCounts':safety,'unchangedSeedFileCount':len(base['protectedFiles']),'newFileCount':len(originalFiles)-len(base['protectedFiles']),'toolMetadata':tools,'registryCount':len(regs),'catalog':catalog,'pendingBootstrapLeases':len(pending),'bootstrapReady':bootstrapReady,'storeState':storeState,'localResourceCount':len(resources),'committedLocalOperationCount':len(ops),'hostEpochs':epochs,'clock':raw['bot_launch_clock'],'dbSHA256':dig(db) if closed else None}
 print(json.dumps(report,ensure_ascii=False))
finally:
 conn.close()
