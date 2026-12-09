#!/usr/bin/env python3
"""Read-only live/closed B064 audit, exact current private ordinary and one inert Skill only."""
import pathlib,json,sqlite3,contextlib,hashlib,re,sys,subprocess
p=pathlib.Path('/private/tmp/willyou-b064-dev99-E.hYGwgR');u=p/'userData';d=u/'smartdd.db';e=p/'evidence';seed=json.loads((e/'actual-seed.json').read_text());prior=json.loads((e/'independent-closed-E-seed.json').read_text())
mode,phase=sys.argv[1:3];seedPreflight=mode=='seed-preflight';assert mode in ('seed-preflight','startup','live','closed') and phase in ('new','selected','removed');
if seedPreflight:assert phase=='new' and not sys.argv[3:];mode='startup'
taskIds=sys.argv[3:];assert len(taskIds)<=2 and len(taskIds)==len(set(taskIds)) and all(re.fullmatch('[a-f0-9-]{36}',x) for x in taskIds)
j=lambda x:json.loads(x.read_text());h=lambda b:hashlib.sha256(b).hexdigest();dig=lambda f:h(f.read_bytes());compact=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
assert p.resolve()==p and dig(e/'independent-closed-E-seed.json')=='bd495926217675e9757be230b10d552dca16cc7cd0b418cf6d16a16cec6c9e66' and dig(e/'actual-seed.json')==prior['seedSHA']
gates=[pathlib.Path(x['path'])for x in prior['exactDataFiles']]
assert all(x.resolve()==x and x.is_file() and x.stat().st_nlink==1 for x in gates)
closedBefore=dig(d) if mode=='closed' or seedPreflight else None
if mode=='closed' or seedPreflight:
 assert all(not pathlib.Path(str(x)+s).exists() for x in gates for s in ('-wal','-shm','-journal'))
 l=subprocess.run(['/usr/sbin/lsof','-nP','-t','--',*map(str,gates)],capture_output=True,text=True,timeout=10);assert l.returncode==1 and not l.stdout and not l.stderr
startup={'ai_tools','app_settings','application_binding_slot_revisions','application_catalog_state','application_host_applications','application_host_providers','application_project_settings','bot_launch_clock','builtin_plugin_defaults','builtin_plugin_project_preferences','business_host_epochs','capability_active_packages','capability_agent_adapters','capability_builtin_package_sources','capability_install_journal','capability_package_contracts','capability_packages','capability_registry','capability_registry_preferences','capability_resource_dependencies','capability_resource_leases','capability_resource_operations','capability_resources','plugin_builtin_migrations','plugin_connection_defaults','plugin_installations','plugin_lifecycle_changes','plugin_packages','plugin_project_preferences','plugin_runtime_leases','skill_versions'}
ordinary={'tasks','agent_tasks','agent_turns','agent_bindings','agent_events','agent_items','agent_intents','agent_turn_changes','agent_capability_sessions','agent_commit_provenance','capability_runs','capability_run_processes','capability_run_activities','capability_run_preparations','capability_run_restrictions','agent_resource_refs','agent_driver_probes','agent_requests','agent_pending_cleanup','agent_retained_run_identity','agent_directory_queue','capability_bridge_observations','capability_lease_resources','capability_skill_placements'}
contract=j(p/'driver/prompt-contract.json');assert contract['root']==str(p) and contract['skillName']==seed['skill']['name'] and contract['sourceSHA']==seed['skill']['sourceOriginal']['sha256'];prompts=[contract['prompts'][x] for x in ('S','R')];answers=[contract['answers'][x] for x in ('S','R')]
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
expectedTarget=u/'agents'/'codex'/h(seed['profile']['id'].encode())[:32]/'home'/'.agents'/'skills'/seed['skill']['name'];assert str(expectedTarget/'SKILL.md')==seed['skill']['projectedPath']
with contextlib.closing(sqlite3.connect(d.as_uri()+('?mode=ro&immutable=1' if mode=='closed' or seedPreflight else '?mode=ro'),uri=True,timeout=5))as c:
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
 otherRows=[{k:v for k,v in rr.items() if k!='scanned_at'}for rr in fullRegistry if rr not in targetRows];otherSig=sig(otherRows)
 # Exact previously witnessed late product-generated static entries only. Source body
 # is hashed only for these named owned bundled sources in this fresh data root.
 lateAnchor=p/'actual-e/startup-anchor.json';lateStatic=[]
 if mode!='startup':
  anchor=j(lateAnchor);assert anchor['root']==str(p);old={x['id']:x for x in anchor['otherRegistryRows']};current={x['id']:x for x in otherRows};assert old.keys()<=current.keys() and all(current[k]==x for k,x in old.items());expected={x['skillName']:x for x in j(p/'driver/known-late-library-metadata.json')['expectedStaticOnly']}
  for rr in [x for x in otherRows if x['id'] not in old]:
   assert rr['name'] in expected;known=expected[rr['name']];alias=u/'.claude'/'skills'/rr['name'];shared=u/'.agents'/'skills'/rr['name'];assert rr['source_path']==str(alias/'SKILL.md') and alias.is_symlink() and alias.resolve()==shared.resolve()==shared;assert dig(shared/'SKILL.md')==known['sourceFileSHA256'] and dig(shared/'.willyou-owned.json')==known['markerSHA256'];marker=j(shared/'.willyou-owned.json');assert all(marker[k]==v for k,v in known['exactOwnershipMarker'].items());assert (rr['kind'],rr['runner'],rr['source_scope'],rr['managed'],rr['enabled'],rr['auto_approve'],rr['present'],rr['project_root'])==('skill','claude',known['classification'],0,1,0,1,None);lateStatic.append({'name':rr['name'],'sourceSHA256':dig(shared/'SKILL.md'),'markerSHA256':dig(shared/'.willyou-owned.json'),'managed':False,'autoApprove':False})
  assert len(lateStatic)<=5 and len({x['name'] for x in lateStatic})==len(lateStatic)
 prefs=q('SELECT id,auto_manage,builtin_disabled FROM capability_registry_preferences');assert len(prefs)<=1 and all(x['auto_manage']==0 for x in prefs)
 target=None
 if targetRows:
  assert len(targetRows)==1;target=targetRows[0];assert (target['kind'],target['runner'],target['source_scope'],target['source_path'],target['name'])==('skill','claude','user',str(source),seed['skill']['name'])
  assert target['project_root'] is None and target['present']==1 and target['enabled']==1 and target['auto_approve']==0
  assert target['managed']==(1 if phase=='selected' else 0),phase
 elif mode!='startup':raise AssertionError('Expected original discovered Skill absent')
 placements=q('SELECT id,capability_id,target_root,name,project_root FROM capability_skill_placements')
 expectPlacement=phase=='selected' and bool(taskIds)
 if expectPlacement:
  assert len(placements)==1 and placements[0]['capability_id']==target['id'] and placements[0]['target_root']==str(expectedTarget.parent) and placements[0]['name']==seed['skill']['name'] and placements[0]['project_root'] is None
  assert expectedTarget.is_symlink() and expectedTarget.resolve()==source.parent and dig(expectedTarget/'SKILL.md')==seed['skill']['sourceOriginal']['sha256']
  physical={'path':str(expectedTarget),'exactOwnedSymlink':True,'exactOriginalSourcePath':str(source),'sourceBodySHA256':dig(expectedTarget/'SKILL.md'),'exactInertPhrase':seed['skill']['inertReferencePhrase'] in (expectedTarget/'SKILL.md').read_text(),'sourceFiles': ['SKILL.md']}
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
 runs=q('SELECT run_id,task_id,project_id,runner,pid,process_started_at,state,started_at,ended_at,binding_id,generation,driver_id,owner_instance_id,snapshot_hash FROM capability_runs')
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
 # Exact selected directory and immediately-before-issue evidence. This is not
 # a native body read. Actual directory proof exists only on the original S.
 discovery=q("SELECT seq,task_id,event_type,payload FROM agent_events WHERE event_type IN ('skill.native_discovery','skill.native_discovery_checked') ORDER BY seq");checkRows=[]
 for x in discovery:
  assert taskIds and x['task_id']==taskIds[0];evt=json.loads(x['payload']);run0=next(t for t in runs if t['task_id']==x['task_id'] and t['run_id']==evt['runId']);bind0=next(b for b in bindings if b['binding_id']==evt['bindingId'] and b['task_id']==run0['task_id']);assert run0['binding_id']==bind0['binding_id'] and run0['generation']==evt['generation'] and evt['consumption']=='not-proven' and evt['authorization']=='unchanged';receipt=evt['receipt'];assert receipt['baseline']=='DEV99-codex-0.173.0-darwin-arm64-skill-list-v1' and receipt['kind']=='listed' and receipt['cwd']==seed['ordinary']['path'] and len(receipt['refs'])==1
  ref=receipt['refs'][0];ident=seed['skill']['sourceOriginal']['physical'];assert target and (ref['id'],ref['name'],ref['sourcePath'],ref['path'],ref['canonicalPath'],ref['device'],ref['inode'],ref['bytes'],ref['digest'],ref['nativeScope'])==(target['id'],seed['skill']['name'],str(source),str(expectedTarget/'SKILL.md'),str(source),ident['dev'],ident['ino'],ident['bytes'],seed['skill']['sourceOriginal']['sha256'],'user');assert ref['nativePath'] in (str(source),str(expectedTarget/'SKILL.md'))
  if x['event_type']=='skill.native_discovery':assert evt['nativeId']==bind0['native_id'] and evt['driverId']=='codex-app-server' and evt['version']=='0.173.0'
  else:
   turn0=next(t for t in turns if t['task_id']==x['task_id']);assert evt['action']=='turn' and evt['turnId']==turn0['turn_id'] and turn0['run_id']==run0['run_id'];iss=q("SELECT seq FROM agent_events WHERE task_id=? AND event_type='turn.dispatching' AND json_extract(payload,'$.turnId')=? AND json_extract(payload,'$.runId')=?",(x['task_id'],turn0['turn_id'],run0['run_id']));assert len(iss)==1 and x['seq']<iss[0]['seq']
  checkRows.append({'seq':x['seq'],'taskId':x['task_id'],'eventType':x['event_type'],'runId':run0['run_id'],'bindingId':bind0['binding_id'],'nativeId':bind0['native_id'],'receipt':receipt,'authorization':'unchanged','consumption':'not-proven','turnId':evt.get('turnId')})
 if taskIds:assert [x['eventType'] for x in checkRows]==['skill.native_discovery','skill.native_discovery_checked'];assert checkRows[0]['seq']<checkRows[1]['seq']
 else:assert checkRows==[]
 # Original S and R each have one actual ready event and ordinary native turn; no
 # tool output, approval, project write or managed member issuance is allowed.
 readiness=[]
 for t in turns:
  rr=next(x for x in runs if x['run_id']==t['run_id'] and x['task_id']==t['task_id']);bb=next(x for x in bindings if x['binding_id']==rr['binding_id'] and x['task_id']==t['task_id']);rd=q("SELECT seq,payload FROM agent_events WHERE task_id=? AND event_type='run.session_ready' AND json_extract(payload,'$.runId')=? AND json_extract(payload,'$.bindingId')=?",(t['task_id'],rr['run_id'],bb['binding_id']));assert len(rd)==1 and bb['native_confirmed_at'] and bb['native_id'];assert t['status'] in ('started','completed') and t['native_turn_id'] and t['started_at'];readiness.append({'taskId':t['task_id'],'runId':rr['run_id'],'bindingId':bb['binding_id'],'nativeId':bb['native_id'],'generation':rr['generation'],'turnId':t['turn_id'],'clientInputId':t['client_input_id'],'status':t['status'],'sessionReadySeq':rd[0]['seq'],'nativeDirectorySelected':t['task_id']==taskIds[0],'ordinaryOwner':True})
 noToolRows=q("SELECT item_id,type FROM agent_items WHERE type IN ('command_execution','file_change','tool_call','mcp_tool_call','web_search','subagent','subagent_message')");assert not noToolRows
 # Preserve actual application plan metadata and application adapter scope.
 ops=q('SELECT operation_id,kind,owner_store_id,state,plan_json,error_code,created_at,updated_at FROM capability_resource_operations ORDER BY operation_id');plans=[]
 if mode!='startup':
  anchor=j(lateAnchor);oldOps={x['operation_id']:x for x in anchor['startupOperations']};nowOps={x['operation_id']:x for x in ops};assert oldOps.keys()<=nowOps.keys() and all(nowOps[k]==v for k,v in oldOps.items());canon=lambda x:json.dumps(x,sort_keys=True,ensure_ascii=False,separators=(',',':'));resources={x['resource_id'] for x in q('SELECT resource_id FROM capability_resources')}
  for row in [x for x in ops if x['operation_id'] not in oldOps]:
   assert row['kind']=='application-run-plan' and row['state']=='committed' and row['error_code'] is None;d0=json.loads(row['plan_json']);rr=next(x for x in runs if x['run_id']==d0['runId']);assert row['operation_id']=='application-run-plan:'+rr['run_id'] and d0['schema']=='willyou-application-run-plan-v1' and d0['taskId']==rr['task_id'] and d0['projectId']==seed['ordinary']['projectId'] and d0['snapshotHash']==rr['snapshot_hash'];assert d0['runner']==d0['capabilityAdapter'] and d0['cliVersion']=='0.173.0' and d0['sandbox']=={'source':'unchanged-user-policy','digest':None} and d0['skills']==[] and d0['applicationScope']=='browser';assert d0['planHash']==h(canon({k:v for k,v in d0.items() if k!='planHash'}).encode()) and d0['createdAt']==row['created_at']==row['updated_at'];assert ('agent-adapter:codex:'+d0['capabilityAdapter']['hash']) in resources and all(x['appId']=='browser' and x['entry']=='mcp' and 'app:'+x['packageHash'] in resources for x in d0['allowed']);plans.append({'runId':rr['run_id'],'taskId':rr['task_id'],'planHash':d0['planHash'],'scope':'browser','authorizationUnchanged':True})
  assert len(plans)==len(runs)
 if mode=='closed':
  assert phase=='removed' and ready and len(taskIds)==len(turns)==len(runs)==len(bindings)==2 and len(pids)==4 and len(exactBridges)==2 and len(rel)>0 and len(refs)>0 and all(x['state']=='released' and x['ended_at'] for x in lease)
  assert all(x['status']=='completed' and x['started_at'] and x['ended_at'] and x['native_turn_id'] and x['error_code'] is None for x in turns)
  assert all(x['ended_at'] and x['state']=='stopped'for x in runs) and all(x['ended_at'] and x['state']!='active'for x in pids)
  assert not q("SELECT activity_id FROM capability_run_activities WHERE ended_at IS NULL") and q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and not q('PRAGMA foreign_key_check')
 result={'mode':('seed-preflight' if seedPreflight else mode),'phase':phase,'ready':ready,'all170Compared':len(tables),'protectedCount':len(protected),'delta':sorted(delta),'allOriginalSeedFilesIdentical':len(prior['originalUserDataFiles']),'toolDiscovery':tool,'registryCount':catalogue,'otherRegistryConfigurationSHA256':otherSig,'registryPreferences':prefs,'originalSkill':target,'actualOwnedProjection':physical,'placements':placements,'sourceUnchanged':True,'scheduleExactUnchangedDisabled':True,'noNewBotOrScheduleOrSecrets':zero,'leases':len(lease),'tasks':tasks,'agentTasks':agents,'turns':turns,'runs':runs,'actualProcesses':pids,'bindings':bindings,'bridgeRows':exactBridges,'runLeaseResourceRows':rel,'resourceRefsCount':len(refs),'closedDBSHA':closedBefore,'otherRegistryRows':otherRows,'lateStaticProductRows':lateStatic,'startupOperations':ops if mode=='startup' else [],'ordinaryApplicationPlans':plans,'nativeDirectoryReceipts':checkRows,'currentNativeReadiness':readiness,'noOutputToolsOrApprovals':True}
 c.execute('ROLLBACK')
if mode=='closed' or seedPreflight:
 assert closedBefore==dig(d) and all(not pathlib.Path(str(x)+s).exists()for x in gates for s in('-wal','-shm','-journal'))
 l=subprocess.run(['/usr/sbin/lsof','-nP','-t','--',*map(str,gates)],capture_output=True,text=True,timeout=10);assert l.returncode==1 and not l.stdout and not l.stderr
print(json.dumps(result,ensure_ascii=False))
