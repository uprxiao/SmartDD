#!/usr/bin/env python3
"""Read-only live/closed B064 audit, exact current private ordinary and one inert Skill only."""
import pathlib,json,sqlite3,contextlib,hashlib,re,sys,subprocess
p=pathlib.Path('/private/tmp/willyou-b064-dev87-E.yPVGay');u=p/'userData';d=u/'smartdd.db';e=p/'evidence';seed=json.loads((e/'actual-seed.json').read_text());prior=json.loads((e/'independent-closed-E-seed.json').read_text())
mode,phase=sys.argv[1:3];assert mode in ('startup','live','closed') and phase in ('selected','removed')
taskIds=sys.argv[3:];assert len(taskIds)<=2 and len(taskIds)==len(set(taskIds)) and all(re.fullmatch('[a-f0-9-]{36}',x) for x in taskIds)
j=lambda x:json.loads(x.read_text());h=lambda b:hashlib.sha256(b).hexdigest();dig=lambda f:h(f.read_bytes());compact=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
assert p.resolve()==p and dig(e/'independent-closed-E-seed.json')=='dd1e6f292e28db01cf7ef7dd2b4c8deee2bf6a22ffd4b06fe009ed0d44849bb2' and dig(e/'actual-seed.json')==prior['seedSHA']
anchorPath=pathlib.Path(__file__).resolve().parent/'selected-anchor.json';latePath=anchorPath.with_name('late-library-anchor.json')
assert dig(anchorPath)=='75aa308986cd434e0aa92a191e3ab681069ade03271922b80e97e9ef483425bd' and dig(latePath)=='ef114723521a274033bd30ab59680dfe2b21c4eb8cf326a5ef198c9008bea457'
anchor=j(anchorPath);late=j(latePath)
assert anchor['root']==str(p) and anchor['actualEntrySelectionKnownSuccessNotUnknown'] and anchor['original27ExactlyReconstructed']
assert dig(p/'actual-e/root-result.json')==anchor['originalRootResultSHA256']=='5bc7f4a26ceaefa5168177f0c73b9c8d09fc297838ed3e610dcd2671eb709fb4'
for owned in late['fiveExactOwnProductBuiltInSources']:
 link=pathlib.Path(owned['alias']);shared=pathlib.Path(owned['actualGeneratedTarget']);assert link.is_symlink() and link.resolve()==shared and dig(link/'SKILL.md')==owned['sourceFileSHA256']
 assert dig(shared/'.willyou-owned.json')==owned['markerSHA256']

gates=[pathlib.Path(x['path'])for x in prior['exactDataFiles']]
assert all(x.resolve()==x and x.is_file() and x.stat().st_nlink==1 for x in gates)
closedBefore=dig(d) if mode=='closed' else None
if mode=='closed':
 assert all(not pathlib.Path(str(x)+s).exists() for x in gates for s in ('-wal','-shm','-journal'))
 l=subprocess.run(['/usr/sbin/lsof','-nP','-t','--',*map(str,gates)],capture_output=True,text=True,timeout=10);assert l.returncode==1 and not l.stdout and not l.stderr
startup={'ai_tools','app_settings','application_binding_slot_revisions','application_catalog_state','application_host_applications','application_host_providers','application_project_settings','bot_launch_clock','builtin_plugin_defaults','builtin_plugin_project_preferences','business_host_epochs','capability_active_packages','capability_agent_adapters','capability_builtin_package_sources','capability_install_journal','capability_package_contracts','capability_packages','capability_registry','capability_registry_preferences','capability_resource_dependencies','capability_resource_leases','capability_resource_operations','capability_resources','plugin_builtin_migrations','plugin_connection_defaults','plugin_installations','plugin_lifecycle_changes','plugin_packages','plugin_project_preferences','plugin_runtime_leases','skill_versions'}
ordinary={'tasks','agent_tasks','agent_turns','agent_bindings','agent_events','agent_items','agent_intents','agent_turn_changes','agent_capability_sessions','agent_commit_provenance','capability_runs','capability_run_processes','capability_run_activities','capability_run_preparations','capability_run_restrictions','agent_resource_refs','agent_driver_probes','agent_requests','agent_pending_cleanup','agent_retained_run_identity','agent_directory_queue','capability_bridge_observations','capability_lease_resources','capability_skill_placements'}
prompts=['B064 普通任务 S：仅验证本次合法说明方法选定后的原普通会话。不执行技能、文件或任何工具，不访问外部或启动新任务；请只返回 B064_SELECTED_DONE。','B064 普通任务 R：仅验证本次说明方法取消纳管后的全新独立普通会话。不执行技能、文件或任何工具，不访问外部或启动新任务；请只返回 B064_REMOVED_DONE。']
answers=['B064_SELECTED_DONE','B064_REMOVED_DONE']
def norm(v):
 if isinstance(v,bytes):return {'type':'Buffer','data':list(v)}
 if isinstance(v,float) and v.is_integer():return int(v)
 return v
def sig(rows):return {'count':len(rows),'sha256':h(compact(sorted([compact({k:norm(x)for k,x in r.items()})for r in rows],key=lambda x:x.encode('utf-16be'))).encode())}
# Original physical source/document and pre-listed data files. Never read unknown HOME/credentials.
def same(x,f):
 assert x.resolve()==x and x.is_file() and x.stat().st_nlink==1 and dig(x)==f['sha256']
 s=x.stat();assert (str(s.st_dev),str(s.st_ino),s.st_size)==(f['dev'],f['ino'],f['bytes'])
for f in prior['originalUserDataFiles']:same(u/f['path'],f)
for f in (seed['skill']['sourceOriginal'],seed['originalDocument']):
 k=f['physical'];same(pathlib.Path(k['path']),{'sha256':f['sha256'],'dev':k['dev'],'ino':k['ino'],'bytes':int(k['bytes'])})
source=pathlib.Path(seed['skill']['sourcePath']);assert source.parent.parent.parent.parent==u and sorted(x.name for x in source.parent.iterdir())==['SKILL.md']
expectedTarget=u/'agents'/'codex'/h(seed['profile']['id'].encode())[:32]/'home'/'.agents'/'skills'/seed['skill']['name']
with contextlib.closing(sqlite3.connect(d.as_uri()+('?mode=ro&immutable=1' if mode=='closed' else '?mode=ro'),uri=True,timeout=5))as c:
 c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');c.execute('BEGIN');q=lambda sql,args=():[dict(x)for x in c.execute(sql,args)]
 n=lambda t:q('SELECT count(*) n FROM "'+t+'"')[0]['n']
 assert n('app_secrets')==0
 names=[x['name']for x in q("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")];assert len(names)==170 and set(names)==set(seed['allTables'])
 tables={t:sig(q('SELECT * FROM "'+t+'"'))for t in names};delta={t for t in names if tables[t]!=seed['allTables'][t]}
 allowed=startup if mode=='startup' else startup|ordinary;assert delta<=allowed,sorted(delta-allowed)
 protected={t:tables[t]for t in names if t not in startup|ordinary};assert all(v==seed['allTables'][t]for t,v in protected.items())
 zeroTables=['app_secrets','bot_native_profile_probes','bot_work_runs','bot_works','bot_plan_nodes','bot_work_actor_bindings','bot_admissions','bot_budget_operations','bot_execution_attempts','bot_launch_preparations','bot_actual_results','agent_directory_queue','agent_delegations','agent_delegation_attempts','bot_group_question_admissions','schedule_manual_requests','schedule_occurrences','schedule_notification_events','agent_requests','agent_pending_cleanup']
 zero={t:n(t)for t in zeroTables};assert not any(zero.values()),zero
 assert q('SELECT id,preset,secret_ref FROM ai_providers')==[{'id':seed['provider']['id'],'preset':'magpie','secret_ref':None}]
 assert tables['schedule_plans']==seed['allTables']['schedule_plans'] and q('SELECT id,enabled,next_due,bound_task,revision,repair FROM schedule_plans')==[{'id':seed['schedule']['id'],'enabled':0,'next_due':None,'bound_task':None,'revision':1,'repair':None}]
 assert seed['schedule']['config']['compatibility']==seed['scheduleCompatibilityProof']['digest'] and json.loads(q('SELECT config FROM schedule_plans')[0]['config'])['compatibility']==seed['scheduleCompatibilityProof']['digest']
 # Only the named inert source may be managed or acquire ordinary projection. Preserve other registry configuration between read-only stage receipts, excluding periodic scan time.
 fullRegistry=q('SELECT * FROM capability_registry ORDER BY id');targetRows=[r for r in fullRegistry if r['source_path']==str(source) or r['name']==seed['skill']['name']]
 otherSig=sig([{k:v for k,v in r.items() if k!='scanned_at'}for r in fullRegistry if r not in targetRows])
 prefs=q('SELECT id,auto_manage,builtin_disabled FROM capability_registry_preferences');assert prefs==anchor['registryAutoManageFalse'] and otherSig==anchor['closedRegistrySignatureAfterActualSelection'],(otherSig,anchor['closedRegistrySignatureAfterActualSelection'])
 target=None
 if targetRows:
  assert len(targetRows)==1;target=targetRows[0];assert (target['kind'],target['runner'],target['source_scope'],target['source_path'],target['name'])==('skill','claude','user',str(source),seed['skill']['name'])
  assert target['project_root'] is None and target['present']==1 and target['enabled']==1 and target['auto_approve']==0
  assert target['managed']==(1 if phase=='selected' else 0),phase
  authoritative=anchor['sameActualSkillSelected'];assert target['id']==authoritative['id'] and {k:v for k,v in target.items() if k not in ('managed','scanned_at')}=={k:v for k,v in authoritative.items() if k not in ('managed','scanned_at')}
 else:raise AssertionError('Expected same original selected Skill absent')
 placements=q('SELECT id,capability_id,target_root,name,project_root FROM capability_skill_placements')
 expectPlacement=phase=='selected' and bool(taskIds)
 if expectPlacement:
  assert len(placements)==1 and placements[0]['capability_id']==target['id'] and placements[0]['target_root']==str(expectedTarget.parent) and placements[0]['name']==seed['skill']['name'] and placements[0]['project_root'] is None
  assert expectedTarget.is_symlink() and expectedTarget.resolve()==source.parent and dig(expectedTarget/'SKILL.md')==seed['skill']['sourceOriginal']['sha256']
  physical={'path':str(expectedTarget),'exactOwnedSymlink':True,'exactOriginalSourcePath':str(source),'sourceBodySHA256':dig(expectedTarget/'SKILL.md'),'exactInertPhrase':'B064_INERT_REFERENCE_ONLY' in (expectedTarget/'SKILL.md').read_text(),'sourceFiles': ['SKILL.md']}
  assert physical['exactInertPhrase']
 else:
  assert placements==[] and not expectedTarget.exists() and not expectedTarget.is_symlink(),(phase,placements)
  physical={'path':str(expectedTarget),'exists':False}
 tool=q('SELECT id,kind,executable,version,installed,login,custom_path FROM ai_tools ORDER BY id')
 expected={'tool-codex':('codex','/Users/liubu/.local/bin/codex','0.173.0','/Users/liubu/.local/bin/codex'),'tool-claude':('claude','/Users/liubu/.local/bin/claude','2.1.334',None),'tool-antigravity':('antigravity','/Users/liubu/.local/bin/agy','1.5.24',None)}
 assert all(x['id']in expected and (x['kind'],x['executable'],x['version'],x['custom_path'])==expected[x['id']] and x['installed']==1 and x['login']=='none'for x in tool)
 lease=q('SELECT lease_id,owner_kind,owner_id,host_instance_id,state,ended_at FROM capability_resource_leases');catalogue=len(fullRegistry)
 ready=bool(target) and len(tool)==3 and len(lease)>=38 and all(x['state']=='released' and x['ended_at'] for x in lease)
 if mode!='startup':assert target and len(tool)==3 and len(lease)>=38
 tasks=q('SELECT id,project_id,dir_id,cwd,ai_profile_id,title FROM tasks ORDER BY created_at');assert {x['id']for x in tasks}==set(taskIds) and len(tasks)==len(taskIds)
 assert all(x['project_id']==seed['ordinary']['projectId'] and x['dir_id']==seed['ordinary']['directoryId'] and x['cwd']==seed['ordinary']['path'] and x['ai_profile_id'] in(None,seed['profile']['id'])for x in tasks)
 agents=q('SELECT task_id,parent_task_id,selection_json FROM agent_tasks');assert {x['task_id']for x in agents}==set(taskIds) and len(agents)==len(taskIds)
 for x in agents:
  s=json.loads(x['selection_json']);assert x['parent_task_id'] is None and s['profileId']==seed['profile']['id'] and s['driverId']=='codex-app-server' and s['tier']=='ask'
 turns=q('SELECT turn_id,task_id,run_id,client_input_id,source_kind,status,native_turn_id,started_at,ended_at,error_code,input_ref FROM agent_turns');assert len(turns)==len(taskIds) and {x['task_id']for x in turns}==set(taskIds)
 runs=q('SELECT run_id,task_id,project_id,runner,pid,process_started_at,state,started_at,ended_at,binding_id,generation,driver_id,owner_instance_id FROM capability_runs')
 assert all(x['task_id'] in taskIds and x['project_id']==seed['ordinary']['projectId'] and x['driver_id']=='codex-app-server'for x in runs) and len(runs)<=len(taskIds)
 runIds={x['run_id']for x in runs};pids=q('SELECT process_id,run_id,kind,state,pid,process_started_at,attached_at,ended_at FROM capability_run_processes');assert all(x['run_id']in runIds for x in pids)
 bindings=q('SELECT binding_id,task_id,driver_id,profile_id,native_id,native_confirmed_at,cwd_identity FROM agent_bindings');assert all(x['task_id']in taskIds and x['driver_id']=='codex-app-server' and x['profile_id']==seed['profile']['id'] and x['cwd_identity']==seed['ordinary']['path']for x in bindings)
 bindIds={x['binding_id']for x in bindings}
 bridge=q('SELECT run_id,bridge_id,evidence_json,evidence_hash,observed_at FROM capability_bridge_observations')
 exactBridges=[]
 for v in bridge:
  z=json.loads(v.pop('evidence_json'));a=[x for x in pids if x['process_id']==v['bridge_id']]
  assert len(a)==1 and a[0]['kind']=='bridge' and v['run_id'] in runIds and a[0]['run_id']==v['run_id']==z['runId'] and z['bridgeId']==v['bridge_id'] and z['pid']==a[0]['pid'] and z['startedAt']==a[0]['process_started_at'] and z['observedAt']==v['observed_at'] and z['source']=='kernel-peer'
  assert h(json.dumps(z,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode())==v['evidence_hash'];exactBridges.append(v)
 rel=q('SELECT lr.lease_id,lr.resource_id,lr.content_hash,lr.generation,l.owner_kind,l.owner_id,l.host_instance_id,r.content_hash actual_hash,r.generation actual_generation FROM capability_lease_resources lr JOIN capability_resource_leases l ON l.lease_id=lr.lease_id JOIN capability_resources r ON r.resource_id=lr.resource_id')
 assert len(rel)==n('capability_lease_resources') and all(x['owner_kind']=='run' and x['owner_id']in runIds and x['content_hash']==x['actual_hash'] and x['generation']==x['actual_generation'] and x['host_instance_id']==next(y['owner_instance_id']for y in runs if y['run_id']==x['owner_id'])for x in rel)
 refs=q('SELECT owner_kind,owner_id,resource_id,resource_kind,hold_reason FROM agent_resource_refs')
 assert all(x['owner_kind'] in ('run','binding') and x['owner_id']in(runIds if x['owner_kind']=='run' else bindIds) for x in refs)
 for x in refs:
  rr=x['owner_id'] if x['owner_kind']=='run' else next(y['run_id']for y in runs if y['binding_id']==x['owner_id']);matches=[v for v in rel if v['owner_id']==rr and v['resource_id']==x['resource_id']]
  assert len(matches)==1;proof=json.loads(x['hold_reason']);assert (proof['contentHash'],proof['generation'])==(matches[0]['content_hash'],matches[0]['generation'])
 for t in ('capability_run_preparations','capability_run_restrictions','capability_run_activities'):assert all(x['run_id'] in runIds for x in q('SELECT run_id FROM '+t))
 for t in ('agent_events','agent_turn_changes','agent_items'):assert all(x['task_id'] in taskIds for x in q('SELECT task_id FROM '+t))
 for x in turns:
  idx=taskIds.index(x['task_id']);text_value=json.loads(x.pop('input_ref'))['text'];assert x['source_kind']=='user' and text_value==prompts[idx];x['inputSHA256']=h(text_value.encode())
  if x['status']=='completed':
   m=q("SELECT item_id,task_id,run_id,turn_id,terminal_state,payload_ref FROM agent_items WHERE task_id=? AND type='assistant_message'",(x['task_id'],));assert len(m)==1 and m[0]['run_id']==x['run_id'] and m[0]['turn_id']==x['turn_id'] and m[0]['terminal_state']=='completed' and json.loads(m[0]['payload_ref']).get('text')==answers[idx];x['assistantResult']={'itemId':m[0]['item_id'],'text':answers[idx],'terminal':'completed'}
 if mode=='closed':
  assert phase=='removed' and ready and len(taskIds)==len(turns)==len(runs)==len(bindings)==2 and len(pids)==4 and len(exactBridges)==2 and len(rel)==8 and len(refs)==16 and len(lease)==40
  assert all(x['status']=='completed' and x['started_at'] and x['ended_at'] and x['native_turn_id'] and x['error_code'] is None for x in turns)
  assert all(x['ended_at'] and x['state']=='stopped'for x in runs) and all(x['ended_at'] and x['state']!='active'for x in pids)
  assert not q("SELECT activity_id FROM capability_run_activities WHERE ended_at IS NULL") and q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and not q('PRAGMA foreign_key_check')
 result={'mode':mode,'phase':phase,'ready':ready,'all170Compared':len(tables),'protectedCount':len(protected),'delta':sorted(delta),'allOriginalSeedFilesIdentical':len(prior['originalUserDataFiles']),'toolDiscovery':tool,'registryCount':catalogue,'otherRegistryConfigurationSHA256':otherSig,'registryPreferences':prefs,'originalSkill':target,'knownOriginalSelectionAnchorSHA':dig(anchorPath),'fiveLateBuiltinSourcesPreserved':True,'actualOwnedProjection':physical,'placements':placements,'sourceUnchanged':True,'scheduleExactUnchangedDisabled':True,'noNewBotOrScheduleOrSecrets':zero,'leases':len(lease),'tasks':tasks,'agentTasks':agents,'turns':turns,'runs':runs,'actualProcesses':pids,'bindings':bindings,'bridgeRows':exactBridges,'runLeaseResourceRows':rel,'resourceRefsCount':len(refs),'closedDBSHA':closedBefore}
 c.execute('ROLLBACK')
if mode=='closed':
 assert closedBefore==dig(d) and all(not pathlib.Path(str(x)+s).exists()for x in gates for s in('-wal','-shm','-journal'))
 l=subprocess.run(['/usr/sbin/lsof','-nP','-t','--',*map(str,gates)],capture_output=True,text=True,timeout=10);assert l.returncode==1 and not l.stdout and not l.stderr
print(json.dumps(result,ensure_ascii=False))
