"""Exact own-root read-only first-startup/step guard. No App startup,
native/model/credential operation, database write, or new permission.
CLI: before | startup PID BIRTH | live PID BIRTH ANCHOR | closed PID BIRTH ANCHOR
startup returns ready=false for known incomplete local catalogue initialization
only; wrapper waits bounded without UI. Any unexpected delta raises."""
from pathlib import Path
import sqlite3,json,hashlib,sys,time,collections,re
p=Path('/private/tmp/willyou-a050-dev80-JQEDmx');dbp=p/'userData/smartdd.db';e=p/'evidence';mode=sys.argv[1];assert mode in ('before','startup','live','closed')
sha=lambda b:hashlib.sha256(b).hexdigest();dig=lambda f:hashlib.file_digest(f.open('rb'),'sha256').hexdigest();j=lambda f:json.loads(f.read_text())
im=e/'immutable-ready.json';result=e/'actual-result.json';closedRef=e/'independent-closed-audit.json';contractPath=e/'startup-initialization-contract.json';filesRef=e/'business-file-baseline.json'
for f,h in [(filesRef,'6723ec4a697c4305795c533f4b0761f92353abeb15f1789f3d98e07f898faab7'),(im,'202b879d0867b9618cbd8d8e66ab4e48aa2a23680186df85e273772440e5755c'),(result,'3fec870e0f56c1699b0db0b9a34293c25978edd7d173af820d00698afb5f6c50'),(closedRef,'c3ff4d7399d90817dc476ad3b2cf9845e09d5651dc8d074e87e61f739dbff339'),(contractPath,'b0749f60b3f42c061584cda0824d42bd7e7ebd99937e6c61893db1c85cf8080c')]:assert dig(f)==h
seed=j(im);base=j(result)['tables'];orig=seed['startupCatalog'];reference=j(contractPath);physical={};closed=mode in ('before','closed')
assert p.resolve()==p and dbp.resolve()==dbp
for k,v in seed['closedFiles'].items():
 x=p/k;st=x.stat();assert x.resolve()==x and str(st.st_dev)==v['dev'] and str(st.st_ino)==v['ino'] and st.st_nlink==1 and x.is_file()
 if closed and k.startswith('userData/'):assert not any(Path(str(x)+s).exists() for s in ('-wal','-shm','-journal'))
 # Own original ordinary writer is a frozen artifact even while App is live.
 h=dig(x) if closed or not k.startswith('userData/') else None
 physical[k]={'dev':str(st.st_dev),'ino':str(st.st_ino),'bytes':st.st_size,'sha256':h}
 if mode=='before' or not k.startswith('userData/'):assert physical[k]==v
before=dig(dbp) if closed else None
c=sqlite3.connect(dbp.as_uri()+('?mode=ro&immutable=1' if closed else '?mode=ro'),uri=True,timeout=5);c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');c.execute('BEGIN')
q=lambda sql:[dict(row) for row in c.execute(sql)]
compact=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
def sig(t):
 assert re.fullmatch('[A-Za-z0-9_]+',t);rows=q('SELECT * FROM "'+t+'" ORDER BY rowid');return {'count':len(rows),'sha256':sha(compact(rows).encode())}
def norm(x):
 if isinstance(x,bytes):return {'type':'Buffer','data':list(x)}
 if isinstance(x,float) and x.is_integer():return int(x)
 return x
def canonical_sig(t):
 assert re.fullmatch('[A-Za-z0-9_]+',t);rows=sorted([compact({k:norm(x) for k,x in row.items()}) for row in q('SELECT * FROM "'+t+'"')],key=lambda x:x.encode('utf-16be'));return {'count':len(rows),'sha256':sha(compact(rows).encode())}
names=[x['name'] for x in q("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")];tables={t:canonical_sig(t) for t in names};assert len(tables)==170 and set(tables)==set(base)
protected={t:sig(t) for t in seed['protectedTables']};assert protected==seed['protectedTables'],[(k,protected[k],v) for k,v in seed['protectedTables'].items() if protected[k]!=v]
safety={k:q(sql)[0]['n'] for k,sql in seed['safetyQueries'].items()};assert safety==seed['safetyCounts'],safety
tools=q('SELECT * FROM ai_tools ORDER BY rowid');profiles=q('SELECT * FROM ai_profiles ORDER BY rowid');configs=q('SELECT * FROM ai_run_configs ORDER BY rowid');assert profiles==orig['profilesMetadata'] and configs==orig['runConfigsMetadata']
settings=q('SELECT * FROM app_settings ORDER BY rowid');epochs=q('SELECT * FROM business_host_epochs ORDER BY rowid');clock=q('SELECT * FROM bot_launch_clock ORDER BY rowid')
delta={k:{'before':base[k],'observed':v} for k,v in tables.items() if base[k]!=v}
registry=q('SELECT * FROM capability_registry ORDER BY id');leases=q('SELECT * FROM capability_resource_leases ORDER BY rowid')
allFiles={}
for folder in [p/'userData/bot-content',p/'userData/bot-methods',p/'userData/bot-work-content',p/'project-o',p/'project-q']:
 assert folder.resolve()==folder
 for x in sorted(folder.rglob('*')):
  assert x.resolve()==x and not x.is_symlink()
  if x.is_file():st=x.stat();allFiles[str(x.relative_to(p))]={'bytes':st.st_size,'dev':str(st.st_dev),'ino':str(st.st_ino),'sha256':dig(x)}
assert allFiles==j(filesRef)
def same_set(rows):return sorted(compact(x) for x in rows)
def require_relative(root,rel,file=False):
 assert isinstance(rel,str) and rel and not Path(rel).is_absolute() and '..' not in Path(rel).parts
 x=root/rel;assert x.resolve()==x and x.resolve().is_relative_to(p) and (x.is_file() if file else x.is_dir()),str(x);return x
def validate_clock(prev):
 assert len(clock)<=1
 if prev:
  assert len(clock)==1 and clock[0]['last_wall']>=prev[0]['last_wall'] and clock[0]['effective_time']>=prev[0]['effective_time']>=prev[0]['last_wall']
 if clock:assert clock[0]['id']==1 and clock[0]['effective_time']>=clock[0]['last_wall']>=0 and clock[0]['last_wall']<=int(time.time()*1000)+1000 and clock[0]['last_uptime']>=0
def validate_tools(require_complete):
 old=orig['aiToolsMetadata'][0];known={old['id']:('codex','/Users/liubu/.local/bin/codex','0.173.0'),'tool-antigravity':('antigravity','/Users/liubu/.local/bin/agy','1.5.24'),'tool-claude':('claude','/Users/liubu/.local/bin/claude','2.1.334')}
 assert len({x['id'] for x in tools})==len(tools) and old['id'] in [x['id'] for x in tools] and len(tools)<=3
 for row in tools:
  if row==old:continue
  assert row['id'] in known and (row['kind'],row['executable'],row['version'])==known[row['id']] and row['custom_path'] is None and row['installed']==1 and row['login']=='none',row
  assert old['created_at']<=row['created_at']<=row['updated_at']<=int(time.time()*1000)+1000
  if row['id']==old['id']:assert row['created_at']==old['created_at']
 if require_complete:assert {x['id'] for x in tools}==set(known) and all(x['installed']==1 and x['login']=='none' for x in tools)
 assert len(settings)<=1
 if settings:assert settings[0]['key']=='schedule-system-notify' and settings[0]['value']=='true' and settings[0]['updated_at']>=old['created_at']
 if require_complete:assert len(settings)==1
def normalized_registry(rows):
 out=[]
 for row in rows:
  source=Path(row['source_path']);assert source.is_absolute() and source.is_relative_to(p) and source.is_file() and source.resolve().is_relative_to(p),row['name']
  assert row['auto_approve']==0 and row['present']==1
  assert row['discovered_at']<=row['scanned_at']<=int(time.time()*1000)+1000
  out.append({**{k:v for k,v in row.items() if k not in ('id','source_path','discovered_at','scanned_at')},'relativeSourcePath':str(source.relative_to(p)),'officialId':row['id'] if row['source_scope']=='bot-method' else None})
 return out
def assert_exact_registry(rows,priorRows=None):
 expected=reference['expectedKnownRegistryRows']
 assert len(rows) in reference['firstBootRegistryExactModes']
 official=[x for x in expected if x['source_scope']=='bot-method']
 assert len(official)==27
 nreg=normalized_registry(rows)
 assert same_set(nreg)==same_set(official if len(rows)==27 else expected)
 # Scan may occur only BEFORE this boot's managed built-in projection.
 # In actual 27 mode do not claim five scanned entries; prove physical own files.
 ownBuiltinFiles=[]
 for x in expected:
  if x['source_scope']=='bot-method':continue
  rel=x['relativeSourcePath'];f=require_relative(p,rel,True);assert f.stat().st_size>0 and not f.is_symlink()
  ownBuiltinFiles.append({'relativePath':rel,'sha256':dig(f),'bytes':f.stat().st_size})
 if priorRows is None:priorRows=reference['seedRawNonsecretCatalogue']['capability_registry']
 prior={x['id']:x for x in priorRows}
 now={x['id']:x for x in rows}
 assert set(prior)<=set(now)
 for id,old in prior.items():
  row=now[id]
  assert {k:v for k,v in row.items() if k!='scanned_at'}=={k:v for k,v in old.items() if k!='scanned_at'} and row['scanned_at']>=old['scanned_at']
 return {'actualScannedCount':len(rows),'all27OfficialExact':True,'fiveBuiltinRegistered':len(rows)==32,'ownBuiltinPhysicalFiles':ownBuiltinFiles}
def ready_catalogue():
 # In addition to exact counts/known prior real catalogue shape, check all
 # known installed package manifests and stored schema bytes against their
 # fixed content identity. No package is executed.
 ids=set(reference['expectedProjectIds']);apps={'mail','browser','zentao','sample-kv'}
 assert {x['id'] for x in q('SELECT id FROM projects')}==ids
 ps=q('SELECT project_id,app_id,enabled,binding_revision,pending_operation_id,policy_revision FROM application_project_settings')
 assert {(x['project_id'],x['app_id']) for x in ps}=={(i,a) for i in ids for a in ('mail','browser','zentao')} and all(x['enabled']==1 and x['binding_revision']==x['policy_revision']==0 and x['pending_operation_id'] is None for x in ps)
 slots=q('SELECT project_id,app_id,slot,revision FROM application_binding_slot_revisions')
 assert {(x['project_id'],x['app_id'],x['slot'],x['revision']) for x in slots}=={(i,'mail',s,0) for i in ids for s in ('foxmail','smtp')}
 prefs=q('SELECT * FROM builtin_plugin_project_preferences');assert {(x['project_id'],x['app_id'],x['slot'],x['mode']) for x in prefs}=={(i,'mail',s,'follow') for i in ids for s in ('foxmail','smtp')}
 assert {(x['project_id'],x['app_id'],x['mode']) for x in q('SELECT * FROM plugin_project_preferences')}=={(i,'zentao','follow') for i in ids}
 assert {(x['app_id'],x['slot'],x['connection_id'],x['revision']) for x in q('SELECT * FROM builtin_plugin_defaults')}=={('mail','foxmail',None,0),('mail','smtp',None,0)}
 assert q('SELECT * FROM plugin_connection_defaults')==[{'app_id':'zentao','connection_id':None,'revision':0}]
 assert {x['app_id'] for x in q('SELECT * FROM application_host_applications')}==apps
 assert same_set(q('SELECT * FROM application_host_providers'))==same_set(reference['seedRawNonsecretCatalogue']['application_host_providers']+[{'provider_id':'sample-kv','app_id':'sample-kv','config_api_major':1}])
 appstate=q('SELECT * FROM application_catalog_state');assert same_set([{k:v for k,v in x.items() if k!='updated_at'} for x in appstate])==same_set(reference['exactExpectedCatalogState'])
 known=set(reference['approvedLocalResourceIds']);rrows=q('SELECT * FROM capability_resources');assert {x['resource_id'] for x in rrows}==known and len(rrows)==len(known)==21
 subset=[{k:x[k] for k in ('kind','path_scope','relative_path','state','integrity')} for x in rrows];assert same_set(subset)==same_set(reference['expectedRelativeResources'])
 resource={x['resource_id']:x for x in rrows}
 for rid,row in resource.items():
  assert row['path_scope']=='C' and row['state']=='ready' and row['integrity']=='valid' and row['content_hash']==rid.split(':')[-1]
  require_relative(p/'userData/capabilities',row['relative_path'])
 apphash={x.split(':')[-1] for x in known if x.startswith('app:')};active=q('SELECT * FROM capability_active_packages')
 assert {x['app_id'] for x in active}==apps and {x['package_hash'] for x in active}==apphash
 packages=q('SELECT * FROM capability_packages');assert {x['package_hash'] for x in packages}==apphash and {x['app_id'] for x in packages}==apps
 contracts={}
 for row in packages:
  h=row['package_hash'];manifest=json.loads(row['manifest_json']);assert sha(row['manifest_json'].encode())==h and manifest['appId']==row['app_id'] and manifest['version']==row['version'] and row['resource_id']=='app:'+h and row['relative_path']==resource['app:'+h]['relative_path']
  package_dir=require_relative(p/'userData/capabilities',row['relative_path']);decl=[]
  if manifest['schema']=='smartdd-app-package-v1':decl=manifest['tools']
  else:
   for cap in manifest['capabilities']:
    bind=cap['binding'];mcp=bind.get('mcp') or (bind.get('fallback') or {}).get('mcp');cli=bind.get('cli') or (bind.get('fallback') or {}).get('cli')
    if mcp:decl.append({'name':mcp['tool'],'inputSchemaPath':cap['inputSchemaPath'],'outputSchemaPath':cap['outputSchemaPath']})
    if cli:decl.append({'name':cap['id'],'inputSchemaPath':cap['inputSchemaPath'],'outputSchemaPath':cap['outputSchemaPath']})
  files={f['path']:f for f in manifest['files']}
  for v in decl:
   values=[]
   for rel in (v['inputSchemaPath'],v['outputSchemaPath']):
    sf=require_relative(package_dir,rel,True);assert rel in files and dig(sf)==files[rel]['sha256'] and sf.stat().st_size==files[rel]['size'];values.append(sf.read_bytes().decode('utf-8'))
   key=(h,v['name']);pair=tuple(values);assert key not in contracts or contracts[key]==pair;contracts[key]=pair
 recorded=q('SELECT * FROM capability_package_contracts');assert len(recorded)==161 and {(x['package_hash'],x['tool_name']):(x['input_source'],x['output_source']) for x in recorded}==contracts
 indices=q('SELECT * FROM capability_builtin_package_sources');assert {x['package_hash'] for x in indices}==apphash
 for row in indices:
  index=json.loads(row['source_index_json']);assert index['indexHash']==row['source_index_hash'] and {a['hash'] for a in index['apps']}==apphash and {a['appId'] for a in index['apps']}==apps
 adapters=q('SELECT * FROM capability_agent_adapters');assert {x['resource_id'] for x in adapters}=={rid for rid in known if rid.startswith('agent-adapter:')}
 for a in adapters:
  assert a['resource_id']==f"agent-adapter:{a['agent_id']}:{a['adapter_hash']}" and sha(a['manifest_json'].encode())==a['adapter_hash']
 deps=q('SELECT * FROM capability_resource_dependencies');assert {x['resource_id'] for x in deps}=={'app:'+h for h in apphash} and all(x['dependency_id'] in known and x['dependency_id'].startswith('runtime:') for x in deps)
 oldOps=reference['seedRawNonsecretCatalogue']['capability_resource_operations'];ops=q('SELECT * FROM capability_resource_operations ORDER BY rowid');assert ops[:len(oldOps)]==oldOps
 allowedKinds={'application-activation','database-migration','install-agent-adapter','install-application-package','install-legacy-runtime','install-runtime','install-standard-skill'}
 assert all(x['kind'] in allowedKinds and x['state']=='committed' and x['error_code'] is None and x['owner_store_id']==oldOps[0]['owner_store_id'] for x in ops)
 ij=q('SELECT * FROM capability_install_journal');assert len(ij)==4 and all(x['state']=='activated' and x['error_code'] is None for x in ij)
 assert all(x['backup_path'] is None or Path(x['backup_path']).resolve().is_relative_to(p) for x in ij)
 pattern=collections.Counter((x['resource_id'],x['owner_kind']) for x in leases);expected=collections.Counter({(x['resourceId'],x['ownerKind']):x['count'] for x in reference['firstBootReleasedLeasePattern']})
 assert pattern==expected,pattern
 groups=collections.defaultdict(collections.Counter)
 for x in leases:
  assert x['pid']==pid and x['process_started_at']==birth and x['state']=='released' and x['ended_at'] is not None and x['created_at']<=x['ended_at']
  groups[x['host_instance_id']][x['resource_id'],x['owner_kind']]+=1
 normGroup=lambda g:sorted([{'resourceId':r,'ownerKind':o,'count':n} for (r,o),n in g.items()],key=lambda x:(x['resourceId'],x['ownerKind']))
 assert sorted(sum(g.values()) for g in groups.values())==[13,25]
 assert same_set([normGroup(g) for g in groups.values()])==same_set(reference['firstBootReleasedLeaseInstancePatterns'])
 prefs=q('SELECT * FROM capability_registry_preferences');assert len(prefs)==1 and prefs[0]['auto_manage']==0 and (prefs[0]['builtin_disabled'] is None or json.loads(prefs[0]['builtin_disabled'])==[])
 registryProof=assert_exact_registry(registry)
 pv=q('SELECT * FROM plugin_packages');assert len(pv)==1 and pv[0]['app_id']=='zentao';zh=pv[0]['package_hash'];assert re.fullmatch('[a-f0-9]{64}',zh)
 pi=q('SELECT * FROM plugin_installations');assert len(pi)==1 and pi[0]['app_id']=='zentao' and pi[0]['package_hash']==zh and pi[0]['installed']==1 and pi[0]['enabled']==0
 pm=q('SELECT * FROM plugin_builtin_migrations');assert len(pm)==1 and pm[0]['app_id']=='zentao' and pm[0]['package_hash']==zh
 pl=q('SELECT * FROM plugin_lifecycle_changes');assert len(pl)==1 and pl[0]['app_id']=='zentao' and pl[0]['kind']=='install' and pl[0]['state']=='committed' and pl[0]['to_hash']==zh and pl[0]['error_code'] is None
 pr=q('SELECT * FROM plugin_runtime_leases');assert len(pr)==1 and pr[0]['app_id']=='zentao' and pr[0]['kind']=='activation' and pr[0]['state']=='closed' and pr[0]['package_hash']==zh and pr[0]['ended_at'] is not None and pr[0]['host_pid']==pid and pr[0]['host_started_at']==birth
 sk=q('SELECT * FROM skill_versions');assert {x['skill_id'] for x in sk}=={'project-db-diagnostics','remote-password-ssh'} and all(x['active']==1 and any(rid==f"standard-skill:{x['skill_id']}:{x['hash']}" for rid in known) for x in sk)
 return {'projectDefaultsCount':len(ps),'bindingSlotsCount':len(slots),'resourceCount':len(rrows),'manifestHashesVerified':sorted(apphash),'packageContractsExactOwnBytes':len(recorded),'registryProof':registryProof,'registryCount':len(registry),'ownReleasedLeaseCount':len(leases),'allOperationsCommitted':True,'zeroConnectionsAndNative':True}
ready=True;notReady=[];proof=None
if mode=='before':
 assert tables==base and not delta;assert tools==orig['aiToolsMetadata'] and settings==orig['appSettingsMetadata'] and epochs==orig['hostEpochs'] and clock==orig['botLaunchClock']
else:
 assert len(sys.argv)==(4 if mode=='startup' else 5);pid=int(sys.argv[2]);birth=sys.argv[3];assert pid>0 and re.fullmatch('darwin-proc-v1:[1-9][0-9]*:[0-9]+',birth)
 assert set(delta)<=set(reference['allowedExactStartupDeltaTables']),sorted(set(delta)-set(reference['allowedExactStartupDeltaTables']))
 assert len(epochs) in (1,2) and epochs[0]==orig['hostEpochs'][0]
 if len(epochs)==2:
  own=epochs[1];assert own['owner_pid']==pid and own['owner_started_at']==birth and own['instance_id']!=epochs[0]['instance_id'] and own['gate_binding']==epochs[0]['gate_binding']
 else:notReady.append('current business host epoch not committed')
 validate_tools(False);validate_clock(orig['botLaunchClock'])
 if mode=='startup':
  expected=reference['expectedFirstReadyMetadataCountsForTwoProjects']
  for k,want in expected.items():
   actual=tables[k]['count']
   if actual<want:notReady.append(k+':'+str(actual)+'/'+str(want))
   elif actual>want:raise AssertionError('unexpected additional first-startup metadata '+k+':'+str(actual)+'/'+str(want))
  # Known lifecycle completion may lag row creation within this one boot.
  for t,sql in [('catalogue-operations',"SELECT count(*) n FROM capability_resource_operations WHERE state<>'committed'"),('catalogue-install',"SELECT count(*) n FROM capability_install_journal WHERE state<>'activated'"),('catalogue-resource-leases',"SELECT count(*) n FROM capability_resource_leases WHERE state<>'released' OR ended_at IS NULL"),('plugin-init',"SELECT count(*) n FROM plugin_lifecycle_changes WHERE state<>'committed'"),('plugin-activation',"SELECT count(*) n FROM plugin_runtime_leases WHERE state<>'closed' OR ended_at IS NULL")]:
   if q(sql)[0]['n']:notReady.append(t)
  # The initial registry scan may precede managed projection. Physical own
  # known built-ins can still be materializing while DB catalogue rows complete.
  for row in reference['expectedKnownRegistryRows']:
   if row['source_scope']=='bot-method':continue
   rel=row['relativeSourcePath'];x=p/rel
   if not x.exists():notReady.append('local builtin materialization pending: '+rel)
   else:require_relative(p,rel,True)
  ready=not notReady
  if ready:validate_tools(True);proof=ready_catalogue()
 else:
  anchorPath=Path(sys.argv[4]);assert anchorPath.resolve()==anchorPath and anchorPath.is_relative_to(p) and anchorPath.is_file();anchor=j(anchorPath);assert anchor['ready'] and anchor['mode']=='startup' and anchor['root']==str(p) and anchor['appIdentity']=={'pid':pid,'birth':birth};assert not notReady
  assert epochs==anchor['epochs'];validate_tools(True);validate_clock(anchor['clock'])
  registryProof=assert_exact_registry(registry,anchor['registry'])
  assert registryProof['ownBuiltinPhysicalFiles']==anchor['startupProof']['registryProof']['ownBuiltinPhysicalFiles']
  assert leases==anchor['leases']
  for row in tools:
   prior=next(t for t in anchor['tools'] if t['id']==row['id']);assert {k:v for k,v in row.items() if k!='updated_at'}=={k:v for k,v in prior.items() if k!='updated_at'} and row['updated_at']>=prior['updated_at']
  assert len(settings)==len(anchor['settings'])==1 and settings[0]['updated_at']>=anchor['settings'][0]['updated_at']
  dynamic={'bot_launch_clock','capability_registry','ai_tools','app_settings'};assert all(tables[k]==anchor['allTables'][k] for k in names if k not in dynamic),[k for k in names if k not in dynamic and tables[k]!=anchor['allTables'][k]]
  proof={'firstStartupAnchorExactExceptApprovedMetadata':True,'noNewResourceLease':True,'protectedAndSafetyExact':True,'registryProof':registryProof}
if closed:assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and not q('PRAGMA foreign_key_check')
c.execute('COMMIT');c.close()
if closed:assert before==dig(dbp)
print(json.dumps({'root':str(p),'mode':mode,'ready':ready,'knownStartupStillWaiting':notReady,'appIdentity':None if mode=='before' else {'pid':pid,'birth':birth},'protectedTables':protected,'safetyCounts':safety,'physical':physical,'immutableFiles':allFiles,'allTables':tables,'startupDelta':delta,'startupProof':proof,'tools':tools,'profiles':profiles,'runConfigs':configs,'settings':settings,'epochs':epochs,'clock':clock,'registry':registry,'leases':leases,'closedIntegrityAndForeignKeys':closed},ensure_ascii=False,indent=2))
