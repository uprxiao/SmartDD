#!/usr/bin/env python3
"""Independent exact B064 E2C known failed ordinary S; closed metadata and non-sensitive local evidence only."""
import ast,contextlib,hashlib,json,pathlib,sqlite3,subprocess
D=pathlib.Path('/private/tmp/willyou-b064-dev87-E.yPVGay');U=D/'userData';E=D/'evidence';R=D/'continuation-e';S=pathlib.Path('/private/tmp/willyou-bot-development.g3HVpS/DEV87-source');A=pathlib.Path(__file__).resolve().parent;db=U/'smartdd.db';W=D/'driver-continuation'
assert all(x.resolve()==x for x in (D,U,E,R,A,db,S,W))
j=lambda p:json.loads(p.read_text());h=lambda b:hashlib.sha256(b).hexdigest();dig=lambda p:h(p.read_bytes());compact=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
seed=j(E/'actual-seed.json');prior=j(E/'independent-closed-E-seed.json');an=j(W/'selected-anchor.json');library=j(W/'late-library-anchor.json');r=j(R/'root-result.json');trace=j(R/'local-fixed-trace.json')
assert dig(R/'root-result.json')=='eecaae803e4ae757fc55efe6f4e1b300b309419b3d64cc4b4d40c5fd3468c911' and dig(R/'local-fixed-trace.json')=='a6b16f54aa745cb6be9b23c6d6f8b225cb89dd7d78f13a8c715a1c8e4ffb385d'
assert dig(W/'selected-anchor.json')=='75aa308986cd434e0aa92a191e3ab681069ade03271922b80e97e9ef483425bd' and dig(D/'actual-e/root-result.json')==an['originalRootResultSHA256']
assert [x['state']for x in r['steps']]==['observed-pass','observed-pass','observed-fail']
assert r['steps'][1]['actual']['alreadySelectedTrue'] and r['steps'][1]['actual']['notReissued']
assert 'Timed out on actual actual ordinary native catalogue selected' in r['steps'][2]['error']
assert r['actualExternalSuppliers']==r['actualToolOutputs']==0 and not r['rendererErrors']
app=r['owner']['pid'];birth=r['owner']['birth'];listener=trace['listener']['pid'];assert (app,birth,listener)==(77902,'darwin-proc-v1:1796757065:194902',77892)
assert r['normalExit']=={'pid':app,'code':0,'signal':None} and r['postHolder']['code']==1
tid='dfbaf83f-4426-4493-b668-aaf0dbc46520';assert r['cleanupAfterOriginalFailure']==[{'taskId':tid,'stopped':{'stopped':True}}]
assert trace['closed'] and not trace['poisoned'] and not trace['denials'] and set(trace['actions'])=={'S'} and [(x['kind'],x['side'])for x in trace['trace']]==[('actual-original-held-local','S'),('cleanup-held-connection-without-reply','S')]
act=trace['actions']['S'];assert act['state']=='held' and act['nativeSkillNameMentions']==act['ownInertPhraseMentions']==act['outputToolCalls']==0
assert not [x for x in r['inputs']if x.get('spec',{}).get('text') in ('纳管','取消纳管')]
gates=[pathlib.Path(z['path'])for z in prior['exactDataFiles']];assert not any(pathlib.Path(str(g)+s).exists()for g in gates for s in ('-wal','-shm','-journal'))
def cmd(a):
 z=subprocess.run(a,capture_output=True,text=True,timeout=10);return {'code':z.returncode,'stdout':z.stdout,'stderr':z.stderr}
empty={'code':1,'stdout':'','stderr':''};hold=lambda:cmd(['/usr/sbin/lsof','-nP','-t','--',*map(str,gates)])
assert hold()==empty;dbHash=dig(db);mtime=db.stat().st_mtime_ns
assert cmd(['/bin/ps','-p',str(listener),'-o','pid='])==empty
sets={}
for n in ast.parse((W/'audit-b064-continuation.py').read_text()).body:
 if isinstance(n,ast.Assign) and len(n.targets)==1 and isinstance(n.targets[0],ast.Name) and n.targets[0].id in ('startup','ordinary'):sets[n.targets[0].id]=ast.literal_eval(n.value)
def norm(v):
 if isinstance(v,bytes):return {'type':'Buffer','data':list(v)}
 if isinstance(v,float) and v.is_integer():return int(v)
 return v
def sig(rows):return {'count':len(rows),'sha256':h(compact(sorted([compact({k:norm(x)for k,x in v.items()})for v in rows],key=lambda x:x.encode('utf-16be'))).encode())}
with contextlib.closing(sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True))as c:
 c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');q=lambda sql,args=():[dict(x)for x in c.execute(sql,args)]
 n=lambda t:q('SELECT count(*) n FROM "'+t+'"')[0]['n'];assert n('app_secrets')==0
 names=[x['name']for x in q("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")];assert len(names)==170 and set(names)==set(seed['allTables'])
 hashes={t:sig(q('SELECT * FROM "'+t+'"'))for t in names};delta={t for t in names if hashes[t]!=seed['allTables'][t]};assert delta<=sets['startup']|sets['ordinary'],sorted(delta-sets['startup']-sets['ordinary'])
 assert all(hashes[t]==seed['allTables'][t]for t in names if t not in sets['startup']|sets['ordinary'])
 full=q('SELECT * FROM capability_registry ORDER BY id');target=[x for x in full if x['id']==an['sameActualSkillSelected']['id']]
 assert len(target)==1 and {k:v for k,v in target[0].items()if k!='scanned_at'}=={k:v for k,v in an['sameActualSkillSelected'].items()if k!='scanned_at'}
 assert target[0]['managed']==target[0]['enabled']==target[0]['present']==1 and target[0]['auto_approve']==0
 other=sig([{k:v for k,v in x.items()if k!='scanned_at'}for x in full if x['id']!=target[0]['id']]);assert other==an['closedRegistrySignatureAfterActualSelection']
 placements=q('SELECT id,capability_id,target_root,name,project_root FROM capability_skill_placements')
 assert q('SELECT * FROM schedule_plans')==seed['rawScope']['schedule_plans'] and n('schedule_notification_events')==n('schedule_occurrences')==n('schedule_manual_requests')==0
 zeroTables=('app_secrets','bot_native_profile_probes','bot_work_runs','bot_works','bot_plan_nodes','bot_work_actor_bindings','bot_admissions','bot_budget_operations','bot_execution_attempts','bot_launch_preparations','bot_actual_results','agent_directory_queue','agent_delegations','agent_delegation_attempts','bot_group_question_admissions','agent_pending_cleanup','agent_requests')
 zeros={t:n(t)for t in zeroTables};assert not any(zeros.values())
 assert q('SELECT id,preset,secret_ref FROM ai_providers')==[{'id':seed['provider']['id'],'preset':'magpie','secret_ref':None}]
 tasks=q('SELECT id,project_id,dir_id,cwd FROM tasks');assert len(tasks)==1 and tasks[0]['id']==tid and tasks[0]['cwd']==seed['ordinary']['path']
 agent=q('SELECT task_id,parent_task_id,selection_json FROM agent_tasks');assert len(agent)==1 and agent[0]['task_id']==tid and agent[0]['parent_task_id'] is None;selection=json.loads(agent[0]['selection_json']);assert selection['profileId']==seed['profile']['id'] and selection['driverId']=='codex-app-server' and selection['tier']=='ask'
 turns=q('SELECT turn_id,task_id,run_id,client_input_id,source_kind,status,native_turn_id,started_at,ended_at,error_code,input_ref FROM agent_turns');assert len(turns)==1 and turns[0]['task_id']==tid
 turn=turns[0];assert turn['status']=='interrupted' and turn['source_kind']=='user' and turn['native_turn_id'] and turn['ended_at'];assert h(json.loads(turn.pop('input_ref'))['text'].encode())==act['promptSHA']
 runs=q('SELECT run_id,task_id,pid,process_started_at,state,started_at,ended_at,binding_id,generation,driver_id,owner_pid,owner_started_at FROM capability_runs');assert len(runs)==1 and runs[0]['task_id']==tid and runs[0]['run_id']==turn['run_id'] and runs[0]['state']=='stopped' and runs[0]['ended_at'] and runs[0]['owner_pid']==app and runs[0]['owner_started_at']==birth
 run=runs[0];rid=run['run_id']
 bindings=q('SELECT binding_id,task_id,driver_id,profile_id,state_root,cwd_identity,native_id,native_confirmed_at FROM agent_bindings');assert len(bindings)==1 and bindings[0]['binding_id']==run['binding_id'] and bindings[0]['task_id']==tid and bindings[0]['profile_id']==seed['profile']['id'] and bindings[0]['native_id']
 procs=q('SELECT process_id,run_id,kind,pid,process_started_at,state,ended_at FROM capability_run_processes');assert len(procs)==2 and all(x['run_id']==rid and x['ended_at'] and x['state']!='active'for x in procs)
 # Only ordinary native probe's actual capability state, never any raw model text/credential.
 probes=[]
 for x in q('SELECT probe_id,driver_id,binary_path,version,state,capabilities_json FROM agent_driver_probes'):
  d=json.loads(x.pop('capabilities_json'));x['skillsCapability']=d.get('skills');x['mcpCapability']=d.get('mcp');x['capabilityKeys']=sorted(d)
  probes.append(x)
 adapters=[]
 for x in q('SELECT agent_id,version,adapter_hash,resource_id,manifest_json FROM capability_agent_adapters'):
  m=json.loads(x.pop('manifest_json'));x['manifestKeys']=sorted(m);x['declaredCLIVersions']=m.get('cliVersions');x['platforms']=m.get('platforms');x['actualCodex0173DeclaredLevels']=(m.get('levels')or{}).get('0.173.0');x['skillDelivery']=m.get('skillDelivery');x['projectionFormatVersion']=m.get('projectionFormatVersion');adapters.append(x)
 selfChecks=[]
 for x in q("SELECT operation_id,state,plan_json FROM capability_resource_operations WHERE kind='agent-format-self-check'"):
  m=json.loads(x.pop('plan_json'));x.update({k:m.get(k)for k in ('adapterHash','cliVersion','platform','status','proven','checkedAt')});selfChecks.append(x)
 # Source-derived legitimate marker only; no tool or model body.
 notes=[]
 for x in q("SELECT item_id,type,terminal_state,payload_ref FROM agent_items WHERE task_id=?",(tid,)):
  data=json.loads(x.pop('payload_ref'));x['code']=data.get('code') if isinstance(data,dict) else None
  if x['code'] in ('businessCapabilitiesUnverified','managedSkillUnavailable','managedMcpUnavailable','projectContextMcpUnavailable'):x['knownOrdinaryHostDetail']=data.get('detail')
  notes.append(x)
 assert not any(x['type']=='assistant_message' and x['terminal_state']=='completed' for x in notes)
 snapshots=[]
 for x in q('SELECT capability_session_id,binding_id,revision,content_hash,snapshot_json FROM agent_capability_sessions'):
  m=json.loads(x.pop('snapshot_json'));v=m.get('value') if isinstance(m.get('value'),dict) else {}
  x.update({'kind':m.get('kind'),'snapshotKeys':sorted(m),'valueKeys':sorted(v),'actualDriverId':v.get('driverId'),'runId':m.get('runId'),'capabilitySkills':(v.get('capabilities')or{}).get('skills') if isinstance(v.get('capabilities'),dict) else None,'capabilityMcp':(v.get('capabilities')or{}).get('mcp') if isinstance(v.get('capabilities'),dict) else None});snapshots.append(x)
 prep=[]
 for x in q('SELECT run_id,evidence_hash,evidence_json FROM capability_run_preparations'):
  m=json.loads(x.pop('evidence_json'));x['evidenceKeys']=sorted(m);x['capabilityStates']=[{k:v.get(k)for k in ('kind','id','state','reason') if k in v} for v in m.get('capabilities',[])];prep.append(x)
 bridge=q('SELECT run_id,bridge_id,evidence_hash,observed_at FROM capability_bridge_observations');leases=q('SELECT lease_id,owner_kind,owner_id,state,ended_at FROM capability_resource_leases');assert all(x['state']=='released' and x['ended_at']for x in leases)
 assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and not q('PRAGMA foreign_key_check')
 ids=[{'pid':app,'startedAt':birth},{'pid':seed['owner']['pid'],'startedAt':seed['owner']['startedAt']}]+[{'pid':p['pid'],'startedAt':p['process_started_at']}for p in procs]
 obs=json.loads(subprocess.check_output([str(E/'willyou-process-identity'),'--observe-owned-identities']+[a for x in ids for a in (str(x['pid']),x['startedAt'])],timeout=5));assert obs['schema']==6 and len(obs['entries'])==len(ids) and all(x==dict(i,state='stopped')for x,i in zip(obs['entries'],ids))
assert hold()==empty and dig(db)==dbHash and db.stat().st_mtime_ns==mtime
assert not any(pathlib.Path(str(g)+s).exists()for g in gates for s in ('-wal','-shm','-journal'))
for f in prior['originalUserDataFiles']:
 x=U/f['path'];a=x.stat();assert x.resolve()==x and a.st_nlink==1 and dig(x)==f['sha256'] and (str(a.st_dev),str(a.st_ino),a.st_size)==(f['dev'],f['ino'],f['bytes'])
for f in (seed['skill']['sourceOriginal'],seed['originalDocument']):
 x=pathlib.Path(f['physical']['path']);a=x.stat();assert x.resolve()==x and dig(x)==f['sha256'] and (str(a.st_dev),str(a.st_ino),a.st_size)==(f['physical']['dev'],f['physical']['ino'],int(f['physical']['bytes']))
for z in library['fiveExactOwnProductBuiltInSources']:
 x=pathlib.Path(z['alias']);shared=pathlib.Path(z['actualGeneratedTarget']);assert x.is_symlink() and x.resolve()==shared and dig(x/'SKILL.md')==z['sourceFileSHA256'] and dig(shared/'.willyou-owned.json')==z['markerSHA256']
state=pathlib.Path(bindings[0]['state_root']);assert D in state.resolve().parents
targetPath=state/'home/.agents/skills'/seed['skill']['name'];expectedTarget=U/'agents/codex'/h(seed['profile']['id'].encode())[:32]/'home/.agents/skills'/seed['skill']['name']
ownPathFacts={'actualBindingStateRoot':str(state),'expectedTarget':str(expectedTarget),'actualTargetPathFromBinding':str(targetPath),'sameRootDerived':targetPath==expectedTarget,'expectedTargetExists':expectedTarget.exists(),'expectedTargetSymlink':expectedTarget.is_symlink(),'actualStateRootTargetExists':targetPath.exists(),'actualStateRootTargetSymlink':targetPath.is_symlink(),'placementRows':placements}
if expectedTarget.exists() or expectedTarget.is_symlink():
 ownPathFacts['actualLinkResolvedWithinOwnRoot']=D in expectedTarget.resolve().parents
 if ownPathFacts['actualLinkResolvedWithinOwnRoot'] and (expectedTarget/'SKILL.md').is_file():ownPathFacts['actualTargetSkillSHA']=dig(expectedTarget/'SKILL.md')
out={'classification':'B064 E2C real ordinary S held without reply; target managed UI persisted; selected native catalog positive not observed, local metadata zero; cleanup interrupted only, not normal completion. Closed evidence; no reissue/cancel management/R.','root':str(D),'rawResultSHA256':dig(R/'root-result.json'),'rawLocalTraceSHA256':dig(R/'local-fixed-trace.json'),'originalE2SelectionStillKnown':target[0],'other32RegistryExactlyUnchanged':other,'originalActualSlotAndBoundaryZeros':zeros,'all170Delta':sorted(delta),'allProtectedTablesUnchanged':True,'originalDisabledM16PlanExactNoNewTrigger':True,'originalSourceAnd132And5LibraryFilesPreserved':True,'ordinaryTask':tasks[0],'ordinarySelection':selection,'originalTurn':turn,'originalRun':run,'originalNativeBinding':bindings[0],'originalActualProcessRows':procs,'physicalSkillProjection':ownPathFacts,'actualProbeMetadata':probes,'actualAdapterVersionMetadata':adapters,'actualFormatSelfCheckReceiptMetadata':selfChecks,'actualHostItemMetadata':notes,'actualNativeSessionSnapshotMetadata':snapshots,'actualCapabilityPreparationMetadata':prep,'bridgeObservationMetadata':bridge,'allResourceLeasesReleased':len(leases),'exactStoppedBirths':obs['entries'],'knownLocalListenerAbsent':listener,'actualNativeFixedRequestOnly':{k:act[k]for k in ('nativeSkillNameMentions','ownInertPhraseMentions','promptSHA','environmentSHA','outputToolCalls','heldAt')},'nativeCatalogEvidenceBoundary':'Actual read-only Native catalogue predicate timed out; last driver snapshot preview is truncated before run.catalog so it proves no observed positive, not independently exact absent/empty/API error; no raw Native body/credentials read','DBSHABeforeAndAfter':dbHash,'immutableNoWALNoHolder':True,'noExternalOrSkillInvocation':True,'normalOriginalBusinessCompletion':False,'realB064EComplete':False}
p=A/'B064-E2C-native-missing-independent.json';assert not p.exists();p.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n');print(str(p),dig(p),'placement',placements,'targetExists',expectedTarget.exists(),'probe',probes,'adapter',adapters,'selfchecks',selfChecks)
