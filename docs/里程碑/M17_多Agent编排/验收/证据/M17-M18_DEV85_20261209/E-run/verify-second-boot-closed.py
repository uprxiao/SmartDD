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
seed=j(im)
anchor_path=Path(__file__).resolve().parent/'first-boot-closed.json'
assert dig(anchor_path)=='9a0f823c897d6cf9c6dd7cf86a9ba7ad398b95c602bfb9edc8efc1ad7e479569'
anchor=j(anchor_path)
assert anchor['closedIntegrityAndForeignKeys'] and anchor['protectedTables']==seed['protectedTables'] and anchor['safetyCounts']==seed['safetyCounts']
base=anchor['allTables'];orig={'aiToolsMetadata':anchor['tools'],'profilesMetadata':anchor['profiles'],'runConfigsMetadata':anchor['runConfigs'],'appSettingsMetadata':anchor['settings'],'hostEpochs':anchor['epochs'],'botLaunchClock':anchor['clock']};physical={}
for k,v in anchor['physical'].items():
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
 assert len(epochs)==3 and epochs[:2]==orig['hostEpochs']
 e=epochs[2];assert e['instance_id'] not in {x['instance_id'] for x in epochs[:2]} and e['owner_pid']==pid and e['owner_started_at']==birth and e['gate_binding']==epochs[0]['gate_binding']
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
 allowed_delta={'ai_tools','bot_launch_clock','business_host_epochs','app_settings','capability_registry','capability_resource_leases'}
 assert set(delta)<=allowed_delta,sorted(set(delta)-allowed_delta)
 assert mode=='closed'
 registry=q('SELECT * FROM capability_registry ORDER BY id')
 assert len(registry)==32 and len({x['id'] for x in registry})==32 and all(x['auto_approve']==0 and x['present']==1 and x['project_root'] is None for x in registry)
 expected={'willyou-browser-browser','willyou-browser-reproduce-bug','willyou-mail-work-assistant','willyou-project-db-diagnostics','willyou-remote-password-ssh'}
 extras=[x for x in registry if x['source_scope']!='bot-method'];assert {x['name'] for x in extras}==expected and len(extras)==5
 for x in registry:
  f=Path(x['source_path']);assert f.is_file() and (f.is_relative_to(p/'userData/bot-methods') or f.is_relative_to(p/'userData/.agents/skills'))
  assert x['scanned_at']>=x['discovered_at'] and x['scanned_at']<=int(time.time()*1000)+1000
  if x['source_scope']=='bot-method':assert x['validity']=='valid' and x['managed']==1 and x['enabled']==1
  else:assert x['source_scope'] in ('host','user') and x['managed']==0
 leaseRows=q('SELECT * FROM capability_resource_leases ORDER BY rowid');n=base['capability_resource_leases']['count'];assert n==38 and len(leaseRows)==63
 compact=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
 old=sorted([compact({k:norm(v) for k,v in row.items()}) for row in leaseRows[:n]],key=lambda x:x.encode('utf-16be'))
 assert {'count':n,'sha256':sha(compact(old).encode())}==base['capability_resource_leases']
 resourceIds={x['resource_id'] for x in q('SELECT resource_id FROM capability_resources')};new=leaseRows[n:]
 assert len({x['host_instance_id'] for x in new})==1
 assert all(x['pid']==pid and x['process_started_at']==birth and x['owner_kind'] in ('install','ui') and x['resource_id'] in resourceIds and x['state']=='released' and x['ended_at'] is not None for x in new)
 assert {x['resource_id'] for x in new if x['owner_kind']=='install'}==resourceIds and sum(x['owner_kind']=='install' for x in new)==21
 assert sum(x['owner_kind']=='ui' for x in new)==4 and {x['resource_id'] for x in new if x['owner_kind']=='ui'}=={x for x in resourceIds if x.startswith('app:')}
 assert settings[0]['value']==orig['appSettingsMetadata'][0]['value']=='true' and settings[0]['updated_at']>=orig['appSettingsMetadata'][0]['updated_at']
 startupProof={'registry':registry,'resourceLeaseRows':leaseRows,'resourceIds':sorted(resourceIds),'only25NewClosedStartupLeases':True,'privateLocalRegistryOnly':True,'scheduleDefaultOnly':True}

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
print(json.dumps({'mode':mode,'protectedTables':protected,'safetyCounts':safe,'physical':physical,'immutableFiles':frozen,'tableCount':len(tables),'allTables':tables,'startupProof':startupProof,'tableChangesFromClosedKnownBoot':delta,'tools':tools,'profiles':profiles,'runConfigs':runs,'settings':settings,'epochs':epochs,'clock':clock,'closedIntegrityAndForeignKeys':closed},ensure_ascii=False,indent=2))
