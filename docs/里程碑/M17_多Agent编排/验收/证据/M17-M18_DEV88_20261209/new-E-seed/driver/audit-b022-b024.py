"""Own-root read-only original B022/B024 two-boot and exact business guard.
No App start, native/system operation, database write, external/vendor call, or permission grant.
Modes:
  before
  startup1 PID BIRTH
  live1|closed1 PID BIRTH STARTUP1_ANCHOR PHASE
  startup2 PID BIRTH CLOSED1_ANCHOR PHASE
  live2|closed2 PID BIRTH STARTUP2_ANCHOR PHASE
PHASE is baseline|B022-confirmed|B024-cancelled|both. First startup must be baseline.
Second startup may only retain the exact first closed phase, no reissuance.
Readiness wait permits precisely known normal catalogue initialization on same
PID/birth; any unknown metadata or business effect throws before input.
"""
from pathlib import Path
import sqlite3,json,hashlib,sys,time,collections,re,subprocess,copy
p=Path('/private/tmp/willyou-b022-b024-dev87.Johglu');dbp=p/'userData/smartdd.db';e=p/'evidence';mode=sys.argv[1];assert mode in ('before','startup1','live1','closed1','startup2','live2','closed2')
sha=lambda b:hashlib.sha256(b).hexdigest();dig=lambda f:hashlib.file_digest(f.open('rb'),'sha256').hexdigest();j=lambda f:json.loads(f.read_text())
result=e/'actual-result.json';closedRef=e/'independent-closed-audit.json';contractPath=e/'startup-initialization-contract.json';filesRef=e/'business-file-baseline.json'
for f,h in [(result,'58c4d6055f7be37022524f266ddc1a60bc9ef1773a7cb73758734106d7178cbd'),(closedRef,'55ea476793b112f5bd04309f74d81e281374d78784b910f9852d442c69897d97'),(contractPath,'714811e7428c2d29a37a91694cfbc1922efd72c084b4ef00528b393e8f60be17'),(filesRef,'8ccb6426551b7028462ff2aed237c0075e9a8f78d7d0460d4d822b3820971cfd')]:assert dig(f)==h
seed=j(result);physicalSeed=j(closedRef)['physical'];base=seed['tables'];rawSeed=seed['rawBusiness'];reference=j(contractPath);physical={};closed=mode=='before' or mode.startswith('closed')
assert reference['allowedExactStartupDeltaTables']==seed['starterMetadata']
orig={'aiToolsMetadata':rawSeed['ai_tools'],'profilesMetadata':rawSeed['ai_profiles'],'runConfigsMetadata':rawSeed['ai_run_configs'],'appSettingsMetadata':rawSeed['app_settings'],'hostEpochs':rawSeed['business_host_epochs'],'botLaunchClock':rawSeed['bot_launch_clock']}
assert p.resolve()==p and dbp.resolve()==dbp
for k,v in physicalSeed.items():
 x=p/k;st=x.stat();assert x.resolve()==x and str(st.st_dev)==v['dev'] and str(st.st_ino)==v['ino'] and st.st_nlink==1 and x.is_file()
 if closed:assert not any(Path(str(x)+s).exists() for s in ('-wal','-shm','-journal'))
 physical[k]={'dev':str(st.st_dev),'ino':str(st.st_ino),'bytes':st.st_size,'sha256':dig(x) if closed else None}
 if mode=='before':assert physical[k]==v
if closed:
 holder=subprocess.run(['/usr/sbin/lsof','-nP','-t','--',*[str(p/k) for k in physicalSeed]],text=True,capture_output=True,timeout=5)
 assert holder.returncode==1 and not holder.stdout.strip() and not holder.stderr.strip()
before=dig(dbp) if closed else None
c=sqlite3.connect(dbp.as_uri()+('?mode=ro&immutable=1' if closed else '?mode=ro'),uri=True,timeout=5);c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');c.execute('BEGIN')
q=lambda sql:[dict(row) for row in c.execute(sql)]
compact=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
def norm(x):
 if isinstance(x,bytes):return {'type':'Buffer','data':list(x)}
 if isinstance(x,float) and x.is_integer():return int(x)
 return x
def canonical_sig(t):
 assert re.fullmatch('[A-Za-z0-9_]+',t);rows=sorted([compact({k:norm(x) for k,x in row.items()}) for row in q('SELECT * FROM "'+t+'"')],key=lambda x:x.encode('utf-16be'));return {'count':len(rows),'sha256':sha(compact(rows).encode())}
names=[x['name'] for x in q("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")];tables={t:canonical_sig(t) for t in names};assert len(tables)==170 and set(tables)==set(base)
mutable=set(seed['protectedChanges']);stationary=set(names)-set(seed['starterMetadata'])-mutable
protected={t:tables[t] for t in sorted(stationary)};assert all(protected[t]==base[t] for t in protected),[t for t in protected if protected[t]!=base[t]]
safety={k:q('SELECT count(*) n FROM "'+k+'"')[0]['n'] for k in seed['safety']};assert safety==seed['safety'] and not any(safety.values())
tools=q('SELECT * FROM ai_tools ORDER BY rowid');profiles=q('SELECT * FROM ai_profiles ORDER BY rowid');configs=q('SELECT * FROM ai_run_configs ORDER BY rowid');assert profiles==orig['profilesMetadata'] and configs==orig['runConfigsMetadata']
settings=q('SELECT * FROM app_settings ORDER BY rowid');epochs=q('SELECT * FROM business_host_epochs ORDER BY rowid');clock=q('SELECT * FROM bot_launch_clock ORDER BY rowid')
delta={k:{'before':base[k],'observed':v} for k,v in tables.items() if base[k]!=v}
registry=q('SELECT * FROM capability_registry ORDER BY id');leases=q('SELECT * FROM capability_resource_leases ORDER BY rowid')
allFiles={}
for folder in [p/'userData/bot-content',p/'userData/bot-methods',p/'userData/bot-work-content',p/'project-p1',p/'project-p2']:
 assert folder.resolve()==folder
 for x in sorted(folder.rglob('*')):
  assert x.resolve()==x and not x.is_symlink()
  if x.is_file():
   st=x.stat();assert st.st_nlink==1;allFiles[str(x.relative_to(p))]={'bytes':st.st_size,'dev':str(st.st_dev),'ino':str(st.st_ino),'sha256':dig(x)}
assert allFiles==j(filesRef)
rawBusiness={t:q('SELECT * FROM "'+t+'" ORDER BY rowid') for t in sorted(mutable)}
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

def validate_mutations(phase):
 assert phase in ('baseline','B022-confirmed','B024-cancelled','both')
 confirmed=phase in ('B022-confirmed','both');cancelled=phase in ('B024-cancelled','both')
 expected=copy.deepcopy(rawSeed['bot_works']);originalEvents=rawSeed['bot_work_events'];recordedEvents=rawBusiness['bot_work_events']
 assert recordedEvents[:len(originalEvents)]==originalEvents
 extra=recordedEvents[len(originalEvents):];assert len(extra)==int(confirmed)+int(cancelled)
 crows=rawBusiness['bot_work_confirmations'];assert len(crows)==int(confirmed)
 req22=seed['B022']['current'];req24=seed['B024']['work']['requirement']
 uuid=lambda x:isinstance(x,str) and re.fullmatch('[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}',x)
 eventKinds=[]
 if confirmed:
  row=crows[0];assert uuid(row['id']) and row['work_id']==seed['B022']['work']['id'] and row['requirement_revision_id']==req22['id'] and row['requirement_digest']==req22['digest'] and row['actor_ref']=='local-user'
  assert originalEvents[-1]['persisted_at']<=row['confirmed_at']<=int(time.time()*1000)+1000
  target=next(x for x in expected if x['id']==row['work_id']);target['state']='confirmed';target['confirmation_id']=row['id']
  ev=extra[0];assert ev['kind']=='requirement-confirmed' and ev['work_id']==row['work_id'] and ev['causation_id']==row['id'] and ev['persisted_at']==row['confirmed_at'] and json.loads(ev['payload_json'])=={'revisionId':req22['id'],'digest':req22['digest']}
  eventKinds.append('requirement-confirmed')
 if cancelled:
  target=next(x for x in expected if x['id']==seed['B024']['work']['id']);target['state']='cancelled';assert target['confirmation_id'] is None
  ev=extra[-1];assert ev['kind']=='draft-cancelled' and ev['work_id']==target['id'] and ev['causation_id']==req24['id'] and json.loads(ev['payload_json'])=={'revisionId':req24['id']}
  assert clock and originalEvents[-1]['persisted_at']<=ev['persisted_at']<=clock[0]['effective_time']
  eventKinds.append('draft-cancelled')
 assert rawBusiness['bot_works']==expected
 assert [x['kind'] for x in extra]==eventKinds
 assert len({x['id'] for x in recordedEvents})==len(recordedEvents)
 for i,ev in enumerate(extra):
  assert uuid(ev['id']) and ev['seq']==originalEvents[-1]['seq']+i+1 and ev['work_run_id'] is None and ev['authority']=='local-user'
  assert originalEvents[-1]['persisted_at']<=ev['persisted_at']<=int(time.time()*1000)+1000
 return {'phase':phase,'originalRowsAndEventsPreserved':True,'exactNewAllowedWorkActions':eventKinds,'originalWorkCountUnchanged':True,'physicalOriginalRequirementsUnchanged':True,'exactConfirmation':crows[0] if confirmed else None,'exactCancellation':extra[-1] if cancelled else None,'zeroTaskRunOrProvider':True}
def anchor_read(path,expectedMode):
 f=Path(path);assert f.resolve()==f and f.is_relative_to(p) and f.is_file()
 a=j(f);assert a['root']==str(p) and a['ready'] and a['mode']==expectedMode and a['protectedTables']==protected and a['safetyCounts']==safety and a['immutableFiles']==allFiles
 return a
def read_known_startup_time_and_registry(anchor,require_registry32=False):
 assert len(settings)==len(anchor['settings'])==1 and settings[0]['updated_at']>=anchor['settings'][0]['updated_at']
 for row in tools:
  prior=next(t for t in anchor['tools'] if t['id']==row['id']);assert {k:v for k,v in row.items() if k!='updated_at'}=={k:v for k,v in prior.items() if k!='updated_at'} and row['updated_at']>=prior['updated_at']
 validate_clock(anchor['clock'])
 registryProof=assert_exact_registry(registry,anchor['registry'])
 assert registryProof['ownBuiltinPhysicalFiles']==anchor['registryProof']['ownBuiltinPhysicalFiles']
 if require_registry32:assert registryProof['actualScannedCount']==32
 return registryProof
def first_readiness():
 waits=[]
 for k,want in reference['expectedFirstReadyMetadataCountsForTwoProjects'].items():
  actual=tables[k]['count']
  if actual<want:waits.append(k+':'+str(actual)+'/'+str(want))
  elif actual>want:raise AssertionError('unexpected additional first-startup metadata '+k+':'+str(actual)+'/'+str(want))
 for t,sql in [('catalogue-operations',"SELECT count(*) n FROM capability_resource_operations WHERE state<>'committed'"),('catalogue-install',"SELECT count(*) n FROM capability_install_journal WHERE state<>'activated'"),('catalogue-resource-leases',"SELECT count(*) n FROM capability_resource_leases WHERE state<>'released' OR ended_at IS NULL"),('plugin-init',"SELECT count(*) n FROM plugin_lifecycle_changes WHERE state<>'committed'"),('plugin-activation',"SELECT count(*) n FROM plugin_runtime_leases WHERE state<>'closed' OR ended_at IS NULL")]:
  if q(sql)[0]['n']:waits.append(t)
 for row in reference['expectedKnownRegistryRows']:
  if row['source_scope']=='bot-method':continue
  rel=row['relativeSourcePath'];x=p/rel
  if not x.exists():waits.append('local builtin materialization pending: '+rel)
  else:require_relative(p,rel,True)
 return waits
ready=True;notReady=[];startupProof=None;registryProof=None;phase='baseline';anchor=None
if mode=='before':
 assert len(sys.argv)==2 and tables==base and not delta;assert tools==orig['aiToolsMetadata'] and settings==orig['appSettingsMetadata'] and epochs==orig['hostEpochs'] and clock==orig['botLaunchClock']
else:
 assert len(sys.argv)==(4 if mode=='startup1' else 6)
 pid=int(sys.argv[2]);birth=sys.argv[3];assert pid>0 and re.fullmatch('darwin-proc-v1:[1-9][0-9]*:[0-9]+',birth)
 if mode!='startup1':phase=sys.argv[5]
 assert set(delta)<=set(seed['starterMetadata'])|mutable,sorted(set(delta)-set(seed['starterMetadata'])-mutable)
 validate_tools(False);validate_clock(orig['botLaunchClock'])
 if mode=='startup1':
  assert len(epochs) in (1,2) and epochs[0]==orig['hostEpochs'][0]
  if len(epochs)==2:
   own=epochs[1];assert own['owner_pid']==pid and own['owner_started_at']==birth and own['instance_id']!=epochs[0]['instance_id'] and own['gate_binding']==epochs[0]['gate_binding']
  else:notReady.append('current first business host epoch not committed')
  notReady.extend(first_readiness())
  ready=not notReady
  if ready:
   validate_tools(True);startupProof=ready_catalogue();registryProof=startupProof['registryProof']
 elif mode=='startup2':
  anchor=anchor_read(sys.argv[4],'closed1');assert anchor['phase']==phase and anchor['closedIntegrityAndForeignKeys'];assert rawBusiness==anchor['rawBusiness']
  assert len(anchor['epochs'])==2 and len(epochs) in (2,3) and epochs[:2]==anchor['epochs']
  if len(epochs)==3:
   own=epochs[2];assert own['owner_pid']==pid and own['owner_started_at']==birth and own['instance_id'] not in [x['instance_id'] for x in epochs[:2]] and own['gate_binding']==epochs[0]['gate_binding']
  else:notReady.append('current second business host epoch not committed')
  dynamic={'bot_launch_clock','capability_registry','ai_tools','app_settings','business_host_epochs','capability_resource_leases'};assert all(tables[k]==anchor['allTables'][k] for k in names if k not in dynamic),[k for k in names if k not in dynamic and tables[k]!=anchor['allTables'][k]]
  assert leases[:38]==anchor['leases'] and len(anchor['leases'])==38 and 38<=len(leases)<=63
  new=leases[38:]
  assert all(x['pid']==pid and x['process_started_at']==birth for x in new) and len({x['host_instance_id'] for x in new})<=1
  if len(new)<25:notReady.append('known second catalogue lease count '+str(len(new))+'/25')
  if any(x['state']!='released' or x['ended_at'] is None for x in new):notReady.append('known second catalogue leases settling')
  if len(registry)<32:notReady.append('known five local builtin scan completing')
  ready=not notReady
  if ready:
   validate_tools(True);registryProof=read_known_startup_time_and_registry(anchor,True)
   pattern=collections.Counter((x['resource_id'],x['owner_kind']) for x in new);expected=collections.Counter({(x['resourceId'],x['ownerKind']):x['count'] for x in reference['secondBootAddedLeasePattern']});assert pattern==expected
   assert all(x['created_at']<=x['ended_at'] for x in new)
   startupProof={'secondNormalStartupExact25ReleasedLeases':True,'first38LeasesExact':True,'sameOriginalBusinessPhase':True,'registryProof':registryProof}
 else:
  anchor=anchor_read(sys.argv[4], 'startup1' if mode.endswith('1') else 'startup2')
  assert anchor['appIdentity']=={'pid':pid,'birth':birth};assert epochs==anchor['epochs'];validate_tools(True)
  registryProof=read_known_startup_time_and_registry(anchor,mode.endswith('2'))
  assert leases==anchor['leases']
  dynamic={'bot_launch_clock','capability_registry','ai_tools','app_settings'}|mutable
  assert all(tables[k]==anchor['allTables'][k] for k in names if k not in dynamic),[k for k in names if k not in dynamic and tables[k]!=anchor['allTables'][k]]
  if mode.endswith('2'):assert anchor['phase']==phase and rawBusiness==anchor['rawBusiness']
  startupProof={'startupAnchorExactExceptApprovedMetadataAndActions':True,'noNewResourceLease':True,'registryProof':registryProof}
mutationProof=validate_mutations(phase)
if closed:assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and not q('PRAGMA foreign_key_check')
c.execute('COMMIT');c.close()
if closed:assert before==dig(dbp)
print(json.dumps({'root':str(p),'mode':mode,'phase':phase,'ready':ready,'knownStartupStillWaiting':notReady,'appIdentity':None if mode=='before' else {'pid':pid,'birth':birth},'protectedTables':protected,'safetyCounts':safety,'physical':physical,'immutableFiles':allFiles,'allTables':tables,'rawBusiness':rawBusiness,'businessMutationProof':mutationProof,'startupDelta':delta,'startupProof':startupProof,'registryProof':registryProof,'tools':tools,'profiles':profiles,'runConfigs':configs,'settings':settings,'epochs':epochs,'clock':clock,'registry':registry,'leases':leases,'closedIntegrityAndForeignKeys':closed},ensure_ascii=False,indent=2))
