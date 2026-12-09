from pathlib import Path
import json,hashlib,sqlite3,sys,re,subprocess
p=Path('/private/tmp/willyou-a051-dev87-E.H1z4RZ');u=p/'userData';d=u/'smartdd.db';seed=json.loads((p/'evidence/actual-seed.json').read_text());closed=json.loads((p/'evidence/independent-closed-E-seed.json').read_text())
mode=sys.argv[1];assert mode in ('startup','live','closed')
h=lambda b:hashlib.sha256(b).hexdigest();dig=lambda f:hashlib.file_digest(f.open('rb'),'sha256').hexdigest();compact=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
assert p.resolve()==p and dig(p/'evidence/actual-seed.json')=='f4fa32cf3823a1b0c7f8ea6721b4ce2a5fa38f3c865f09811877ace185319147' and dig(p/'evidence/independent-closed-E-seed.json')=='d6fa8bab56b900312eced8001537ad03434cf4fb3a40cc1b9e258a06f53ffbb2'
files=[Path(f['path']) for f in closed['exactDataFiles']]
for v,f in zip(closed['exactDataFiles'],files):
 assert f.resolve()==f and f.stat().st_nlink==1 and str(f.stat().st_dev)==v['dev'] and str(f.stat().st_ino)==v['ino']
if mode=='closed':
 assert all(not Path(str(f)+s).exists() for f in files for s in ['-wal','-shm','-journal'])
 q=subprocess.run(['/usr/sbin/lsof','-nP','-t','--',*map(str,files)],capture_output=True,encoding='utf-8',errors='replace',timeout=10);assert q.returncode==1 and not q.stdout and not q.stderr
 dbBefore=dig(d)
else:dbBefore=None
c=sqlite3.connect(d.as_uri()+('?mode=ro&immutable=1' if mode=='closed' else '?mode=ro'),uri=True,timeout=5);c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');c.execute('BEGIN')
q=lambda sql,args=():[dict(x) for x in c.execute(sql,args)]
def norm(v):
 if isinstance(v,bytes):return {'type':'Buffer','data':list(v)}
 if isinstance(v,float) and v.is_integer():return int(v)
 return v
def signature(t):
 assert re.fullmatch('[A-Za-z0-9_]+',t);rows=sorted([compact({k:norm(x) for k,x in row.items()}) for row in q('SELECT * FROM "'+t+'"')],key=lambda x:x.encode('utf-16be'))
 return {'count':len(rows),'sha256':h(compact(rows).encode())}
names=[x['name'] for x in q("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")];assert len(names)==170 and set(names)==set(seed['allTables'])
tables={t:signature(t) for t in names};delta={t for t in names if tables[t]!=seed['allTables'][t]}
# Known startup metadata from prior exact first boot of same DEV87 two-project App.
startup={'ai_tools','app_settings','application_binding_slot_revisions','application_catalog_state','application_host_applications','application_host_providers','application_project_settings','bot_launch_clock','builtin_plugin_defaults','builtin_plugin_project_preferences','business_host_epochs','capability_active_packages','capability_agent_adapters','capability_builtin_package_sources','capability_install_journal','capability_package_contracts','capability_packages','capability_registry','capability_registry_preferences','capability_resource_dependencies','capability_resource_leases','capability_resource_operations','capability_resources','plugin_builtin_migrations','plugin_connection_defaults','plugin_installations','plugin_lifecycle_changes','plugin_packages','plugin_project_preferences','plugin_runtime_leases','skill_versions'}
ordinary={'tasks','agent_tasks','agent_turns','agent_bindings','agent_events','agent_items','agent_intents','agent_turn_changes','agent_capability_sessions','agent_commit_provenance','capability_runs','capability_run_processes','capability_run_activities','capability_run_preparations','capability_run_restrictions','agent_resource_refs','agent_driver_probes','capability_bridge_observations','capability_lease_resources','agent_requests','agent_pending_cleanup','agent_retained_run_identity','agent_directory_queue'}
# These are owned ordinary rows only; no unrelated pre-seed business data can change.
if mode=='startup':
 assert delta<=startup,sorted(delta-startup)
else:
 assert delta<=startup|ordinary,sorted(delta-startup-ordinary)
protected={t:tables[t] for t in names if t not in startup|ordinary};assert all(v==seed['allTables'][t] for t,v in protected.items())
for f in closed['originalUserDataFiles']:
 x=u/f['path'];assert x.resolve()==x and x.is_file() and x.stat().st_nlink==1 and str(x.stat().st_dev)==f['dev'] and str(x.stat().st_ino)==f['ino'] and x.stat().st_size==f['bytes'] and dig(x)==f['sha256'],f['path']
provider=q('SELECT id,preset,secret_ref FROM ai_providers');assert provider==[{'id':seed['provider']['id'],'preset':'magpie','secret_ref':None}]
for t in ('app_secrets','bot_native_profile_probes','bot_work_runs','bot_plan_revisions','bot_plan_nodes','bot_work_actor_bindings','bot_admissions','bot_budget_operations','bot_execution_attempts','bot_launch_preparations','bot_actual_results','agent_directory_queue','agent_delegations','agent_delegation_attempts','bot_group_question_admissions'):
 assert q('SELECT count(*) n FROM '+t)[0]['n']==0,t
work=q('SELECT * FROM bot_works');assert work==seed['rawScope']['bot_works']
assert q('SELECT * FROM bot_work_events ORDER BY rowid')==seed['rawScope']['bot_work_events']
tool=q('SELECT id,kind,executable,version,installed,login,custom_path FROM ai_tools ORDER BY id')
expected={'tool-codex':('codex','/Users/liubu/.local/bin/codex','0.173.0','/Users/liubu/.local/bin/codex'),'tool-claude':('claude','/Users/liubu/.local/bin/claude','2.1.334',None),'tool-antigravity':('antigravity','/Users/liubu/.local/bin/agy','1.5.24',None)}
assert all(x['id'] in expected and (x['kind'],x['executable'],x['version'],x['custom_path'])==expected[x['id']] and x['installed']==1 and x['login']=='none' for x in tool),tool
leases=q('SELECT state,ended_at FROM capability_resource_leases')
catalogue=q('SELECT count(*) n FROM capability_registry')[0]['n']
ready=len(tool)==3 and len(leases)>=38 and all(x['state']=='released' and x['ended_at'] is not None for x in leases) and catalogue>=27
if mode=='live':assert len(tool)==3 and len(leases)>=38 and catalogue>=27
if mode=='closed':assert ready
taskIds=sys.argv[2:];assert len(taskIds)<=2 and len(set(taskIds))==len(taskIds) and all(re.fullmatch('[a-f0-9-]{36}',v) for v in taskIds)
tasks=q('SELECT id,project_id,dir_id,cwd,ai_profile_id,title,first_message FROM tasks ORDER BY created_at')
assert {x['id'] for x in tasks}==set(taskIds),(tasks,taskIds)
for x in tasks:
 assert x['project_id']==seed['ordinary']['projectId'] and x['dir_id']==seed['ordinary']['directoryId'] and x['cwd']==seed['ordinary']['path'] and x['ai_profile_id'] in (None,seed['profile']['id']) # M14 legacy tasks.ai_profile_id may be NULL; real selection/binding below is authoritative
agent=q('SELECT task_id,parent_task_id,selection_json FROM agent_tasks');assert {x['task_id'] for x in agent}==set(taskIds) and all(x['parent_task_id'] is None for x in agent)
for x in agent:
 s=json.loads(x['selection_json']);assert s['profileId']==seed['profile']['id'] and s['driverId']=='codex-app-server' and s.get('model') in (None,seed['provider']['model']) and s['tier']=='ask'
turns=q('SELECT turn_id,task_id,run_id,client_input_id,source_kind,status,native_turn_id,started_at,ended_at,error_code FROM agent_turns')
assert all(x['task_id'] in taskIds and x['source_kind']=='user' for x in turns) and len(turns)==len(taskIds)
runs=q('SELECT run_id,task_id,project_id,runner,pid,process_started_at,state,started_at,ended_at,binding_id,generation,driver_id FROM capability_runs')
assert all(x['task_id'] in taskIds and x['project_id']==seed['ordinary']['projectId'] and x['driver_id']=='codex-app-server' for x in runs) and len(runs)<=len(taskIds)
runIds={x['run_id'] for x in runs};bridges=q('SELECT run_id,bridge_id,evidence_hash,observed_at FROM capability_bridge_observations')
assert all(x['run_id'] in runIds for x in bridges),('foreign bridge rows',bridges)
leaseRows=q('SELECT r.lease_id,r.resource_id,l.owner_kind,l.owner_id FROM capability_lease_resources r JOIN capability_resource_leases l ON l.lease_id=r.lease_id')
assert len(leaseRows)==q('SELECT count(*) n FROM capability_lease_resources')[0]['n']
assert all(x['owner_kind']=='run' and x['owner_id'] in runIds for x in leaseRows),('foreign run lease resources',leaseRows)
for t in ('capability_run_preparations','capability_run_restrictions','capability_run_activities'):
 assert all(x['run_id'] in runIds for x in q('SELECT run_id FROM '+t)),t
proc=q('SELECT process_id,run_id,kind,state,pid,process_started_at,attached_at,ended_at FROM capability_run_processes')
assert all(x['run_id'] in [z['run_id'] for z in runs] for x in proc)
bindings=q('SELECT binding_id,task_id,driver_id,profile_id,continuation_hash,native_id FROM agent_bindings')
assert all(x['task_id'] in taskIds and x['driver_id']=='codex-app-server' and x['profile_id']==seed['profile']['id'] for x in bindings)
if mode=='closed':
 assert len(taskIds)==2 and len(runs)==len(bindings)==2 and all(x['status']=='completed' and x['started_at'] and x['ended_at'] and x['native_turn_id'] for x in turns)
 assert all(x['ended_at'] for x in runs) and all(x['ended_at'] for x in proc)
 assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and not q('PRAGMA foreign_key_check')
c.execute('COMMIT');c.close()
if mode=='closed':assert dbBefore==dig(d)
print(json.dumps({'mode':mode,'ready':ready,'toolDiscovery':tool,'registryCount':catalogue,'leases':len(leases),'all170Compared':len(tables),'delta':sorted(delta),'protectedTableCount':len(protected),'all138OriginalUserDataFilesIdentical':len(closed['originalUserDataFiles']),'originalIndependentBotNoFormalStateDelta':True,'noManagedAdmissionOrBudgetOrQualification':True,'tasks':tasks,'agentTasks':agent,'turns':turns,'runs':runs,'exactOwnBridgeRows':bridges,'exactOwnRunLeaseResourceRows':leaseRows,'actualProcesses':proc,'bindings':bindings,'closedDBSHA':dbBefore},ensure_ascii=False,indent=2))
