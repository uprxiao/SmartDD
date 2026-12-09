#!/usr/bin/env python3
"""Independent WAL-inclusive read-only audit of the one failed A051 local ordinary E attempt.
No App, model, network access, replay, cleanup or resource mutations."""
import ast,hashlib,json,pathlib,re,sqlite3,subprocess,sys,datetime
D=pathlib.Path('/private/tmp/willyou-a051-dev87-E.xXvqmx');U=D/'userData';A=pathlib.Path(__file__).resolve().parent;R=D/'actual-e';E=D/'evidence';db=U/'smartdd.db';H=E/'willyou-process-identity'
assert D.resolve()==D and U.resolve()==U and A.resolve()==A and A.parent==pathlib.Path('/private/tmp') and A.name.startswith('willyou-a051-E1-observer-')
J=lambda p:json.loads(p.read_text());h=lambda b:hashlib.sha256(b).hexdigest()
def dig(p):
 with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def shell(args,t=6):
 z=subprocess.run(args,capture_output=True,text=True,timeout=t)
 return {'code':z.returncode,'stdout':z.stdout,'stderr':z.stderr}
def filefact(p):
 assert p.resolve()==p and p.is_file() and p.stat().st_nlink==1
 s=p.stat();return {'sha256':dig(p),'size':s.st_size,'dev':str(s.st_dev),'ino':str(s.st_ino),'mtimeNs':s.st_mtime_ns}
files=[db,db.with_name(db.name+'-wal'),db.with_name(db.name+'-shm')];assert all(x.exists() for x in files)
before={x.name:filefact(x) for x in files}
result=J(R/'root-result.json');trace=J(R/'local-fixed-trace.json');seed=J(E/'actual-seed.json');old=J(E/'independent-closed-E-seed.json')
assert dig(E/'actual-seed.json')=='6988b675ab7c5e27eb55cea5e9e538e0bf8cc8c9e59229156817c80baef1badc'
assert dig(E/'independent-closed-E-seed.json')=='8f5be17d7d63c36577d54678ddf209bf161ec19f1dca14f52b3e0a408cbd8433'
assert result['source']==seed['sourceManifestSHA']=='581abaa461b219bffcc139e7cf57ae3e64af7bf68a4488c67a5e43ab13c6eb95' and result['asar']=='5fd0df42e03d537404fc50215b0c5d24e41a690997540363fd473431d5eea883'
m=J(E/'DEV87-source-manifest.json');man=m['overlay']+m['approvedAssets'];assert len(man)==363 and all(dig(D/'source'/r['path'])==r['sha256'] for r in man)
assert len(result['steps'])==2 and result['steps'][0]['state']=='observed-pass' and result['steps'][1]['state']=='observed-fail' and result['steps'][1]['id']=='actual-ordinary-O-from-project-home'
assert "AssertionError: ['capability_bridge_observations', 'capability_lease_resources']" in result['steps'][1]['error']
assert result['actualExternalSuppliers']==result['actualToolOutputs']==0 and not result['rendererErrors']
assert len(result['quitStates'])==1 and result['normalExitError'] and result['stoppedAfterFailure']['state']=='stopped' and result['postHolder']['code']==1
tid=result['quitStates'][0]['taskId'];app=result['owner']['pid'];appBirth=result['owner']['birth'];listener=trace['listener']['pid']
assert app==24835 and listener==24784 and tid=='35664857-8618-48d7-9962-61f2fbb807f7'
assert trace['closed'] and trace['poisoned'] and len(trace['trace'])==1 and set(trace['actions'])=={'O'} and trace['localModelLists']==0
assert len(trace['denials'])==1 and trace['denials'][0]['code']=='bounded-own-held-response-expired' and trace['closedAt']<trace['denials'][0]['at']
t=trace['trace'][0];assert t['kind']=='actual-original-held-local' and t['side']=='O'
assert trace['actions']['O']['state']=='held' and trace['actions']['O']['outputToolCalls']==0
assert t['promptSHA']==trace['actions']['O']['promptSHA'] and t['environmentSHA']==trace['actions']['O']['environmentSHA']
holder=shell(['/usr/sbin/lsof','-nP','-t','--',*map(str,files)],10);assert holder=={'code':1,'stdout':'','stderr':''}
ps={p:shell(['/bin/ps','-p',str(p),'-o','pid=,ppid=,stat=']) for p in (app,listener,seed['owner']['pid'])};assert all(x=={'code':1,'stdout':'','stderr':''} for x in ps.values()),ps
sets={}
for node in ast.parse((D/'driver/audit-a051.py').read_text()).body:
 if isinstance(node,ast.Assign) and len(node.targets)==1 and isinstance(node.targets[0],ast.Name) and node.targets[0].id in ('startup','ordinary'):sets[node.targets[0].id]=ast.literal_eval(node.value)
assert set(sets)=={'startup','ordinary'}
additional={'capability_bridge_observations','capability_lease_resources'}
checks={}
def check(name,v):
 checks[name]=bool(v)
 return v
o={'classification':'E first attempt failed at external audit after one real local O request; no successful reply, Q, or Bot request; no complete E; WAL-inclusive preserving original','root':str(D),'auditUTC':datetime.datetime.now(datetime.timezone.utc).isoformat(),'sourceManifestSHA':result['source'],'asar':result['asar'],'originalDriverFailure':{'steps':[{k:x[k] for k in ('id','state','startedAt')} for x in result['steps']],'failureTables':sorted(additional),'normalExitError':result['normalExitError'],'stoppedAfterFailure':result['stoppedAfterFailure'],'postHolder':result['postHolder'],'rawResultSHA256':dig(R/'root-result.json'),'traceSHA256':dig(R/'local-fixed-trace.json')},'exactKnownPIDChecks':{str(k):v for k,v in ps.items()},'holderBefore':holder,'databaseBefore':before,'originalApp':{'pid':app,'startedAt':appBirth},'originalLocalHeld':{'side':'O','promptSHA':t['promptSHA'],'environmentSHA':t['environmentSHA'],'heldAt':t['at'],'traceCount':1,'boundedExpiryAfterClose':trace['denials'][0],'replyCount':0,'outputToolCalls':0,'actualExternalSupplierCalls':result['actualExternalSuppliers'],'closed':trace['closed'],'listenerPid':listener}}
c=None
try:
 c=sqlite3.connect(db.as_uri()+'?mode=ro',uri=True,timeout=5);c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');c.execute('BEGIN')
 q=lambda sql,args=():[dict(r) for r in c.execute(sql,args)]
 one=lambda sql,args=():q(sql,args)[0]
 n=lambda tb:c.execute('SELECT count(*) FROM "'+tb+'"').fetchone()[0]
 assert n('app_secrets')==0,'Unexpected secrets; stop before any table signatures'
 provider=q('SELECT id,preset,secret_ref FROM ai_providers');assert provider==[{'id':seed['provider']['id'],'preset':'magpie','secret_ref':None}]
 compact=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
 def norm(v):
  if isinstance(v,bytes):return {'type':'Buffer','data':list(v)}
  if isinstance(v,float) and v.is_integer():return int(v)
  return v
 def signature(tab):
  assert re.fullmatch('[A-Za-z0-9_]+',tab)
  rows=sorted([compact({k:norm(x) for k,x in row.items()}) for row in q('SELECT * FROM "'+tab+'"')],key=lambda x:x.encode('utf-16be'))
  return {'count':len(rows),'sha256':h(compact(rows).encode())}
 names=[x['name'] for x in q("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
 assert len(names)==170 and set(names)==set(seed['allTables'])
 signatures={tab:signature(tab) for tab in names};delta={tab for tab in names if signatures[tab]!=seed['allTables'][tab]}
 allowed=sets['startup']|sets['ordinary']|additional
 check('noUnexplainedTableDelta',delta<=allowed);check('bothOriginallyMissedTablesActuallyChanged',additional<=delta)
 check('originalProtectedAllUnchanged',all(signatures[tab]==seed['allTables'][tab] for tab in names if tab not in allowed))
 protected=[tab for tab in names if tab not in allowed]
 o['all170Tables']={'changed':sorted(delta),'additionalAfterOriginalStartup':sorted(delta-set(result['startup']['delta'])),'startAllowed':sorted(sets['startup']),'ordinaryAllowed':sorted(sets['ordinary']),'justifiedAdditional':sorted(additional),'unexplained':sorted(delta-allowed),'protectedCount':len(protected),'protectedSignaturesSHA256':h(compact({tab:signatures[tab] for tab in protected}).encode()),'changedCountsAndSHA':{tab:{'seed':seed['allTables'][tab],'actual':signatures[tab]} for tab in sorted(delta)}}
 # Exact independent Work revisions, events and local provider/probe facts remain unchanged.
 bot_zero=['app_secrets','bot_native_profile_probes','bot_work_runs','bot_plan_revisions','bot_plan_nodes','bot_work_actor_bindings','bot_admissions','bot_budget_operations','bot_execution_attempts','bot_launch_preparations','bot_actual_results','agent_directory_queue','agent_delegations','agent_delegation_attempts','bot_group_question_admissions']
 zeros={tab:n(tab) for tab in bot_zero};check('zeroFormalBotAndSecrets',all(v==0 for v in zeros.values()))
 for tab in ('bot_works','bot_requirement_revisions','bot_work_events','bot_work_confirmations','projects','project_dirs','ai_providers','ai_profiles','ai_run_configs'):
  # Hash comparison avoids retaining any raw configuration beyond known IDs.
  check('seedScopeUnchanged:'+tab,signatures[tab]==seed['allTables'][tab])
 o['zeroFacts']=zeros;o['oneLocalPublicProfileNoRecordedSecret']=provider
 tasks=q('SELECT id,project_id,dir_id,cwd,ai_profile_id,title FROM tasks ORDER BY created_at')
 check('onlyOneOriginalOrdinaryTask',[x['id'] for x in tasks]==[tid])
 assert len(tasks)==1 and tasks[0]['id']==tid
 task=tasks[0]
 check('ordinaryRootAndProfile',task['project_id']==seed['ordinary']['projectId'] and task['dir_id']==seed['ordinary']['directoryId'] and task['cwd']==seed['ordinary']['path'] and task['ai_profile_id']==seed['profile']['id'])
 agent=q('SELECT task_id,parent_task_id,selection_json FROM agent_tasks');check('oneOrdinaryNotBound',len(agent)==1 and agent[0]['task_id']==tid and agent[0]['parent_task_id'] is None)
 if len(agent)==1:
  select=json.loads(agent[0]['selection_json']);check('ordinaryNativeSelection', select['driverId']=='codex-app-server' and select['profileId']==seed['profile']['id'] and select['tier']=='ask')
 turns=q('SELECT turn_id,task_id,run_id,client_input_id,source_kind,status,native_turn_id,accepted_at,started_at,ended_at,error_code,input_ref FROM agent_turns')
 check('onlyOneOriginalTurn',len(turns)==1 and turns[0]['task_id']==tid and turns[0]['source_kind']=='user')
 assert len(turns)==1
 turn=turns[0];data=json.loads(turn.pop('input_ref'));inputHash=h(data['text'].encode());check('inputMatchesOnlyOriginalLocalHeld',inputHash==t['promptSHA'])
 runs=q('SELECT run_id,task_id,project_id,runner,pid,process_started_at,state,started_at,ended_at,binding_id,generation,driver_id,owner_pid,owner_started_at,owner_instance_id FROM capability_runs')
 check('oneOriginalRun',len(runs)==1 and runs[0]['task_id']==tid and runs[0]['project_id']==seed['ordinary']['projectId'] and runs[0]['driver_id']=='codex-app-server' and runs[0]['run_id']==turn['run_id'])
 assert len(runs)==1;run=runs[0];rid=run['run_id']
 check('runOwnerIsExactApp',run['owner_pid']==app and run['owner_started_at']==appBirth)
 bindings=q('SELECT binding_id,task_id,driver_id,profile_id,native_id,native_confirmed_at,cwd_identity FROM agent_bindings')
 check('singleNativeBinding',len(bindings)==1 and bindings[0]['binding_id']==run['binding_id'] and bindings[0]['task_id']==tid and bindings[0]['profile_id']==seed['profile']['id'] and bool(bindings[0]['native_id']))
 procs=q('SELECT process_id,run_id,kind,pid,process_started_at,state,attached_at,ended_at FROM capability_run_processes')
 check('allProcessesExactlyOwnedByRun',all(p['run_id']==rid for p in procs))
 # No assistant completion is inferred from status: the local response was never sent.
 items=q('SELECT item_id,task_id,turn_id,run_id,type,terminal_state FROM agent_items')
 check('allHistoryOwnTask',all(i['task_id']==tid and i['turn_id'] in (None,turn['turn_id']) and i['run_id'] in (None,rid) for i in items))
 check('noCompletedAssistantResult',not any(i['type']=='assistant_message' and i['terminal_state']=='completed' for i in items))
 o['ordinaryOriginal']={'task':task,'inputSHA256':inputHash,'turn':turn,'run':run,'nativeBindings':bindings,'ownedProcesses':procs,'historyItemTypesAndTerminalStates':items,'actualRequestedButNoReply':True,'physicalEndNotSameAsBusinessTerminal':True}
 # Exact bridge observation: same original run and same registered bridge process birth.
 bridges=q('SELECT run_id,bridge_id,evidence_json,evidence_hash,observed_at FROM capability_bridge_observations')
 bridgeProofs=[]
 for row in bridges:
  e=json.loads(row['evidence_json']);candidates=[p for p in procs if p['process_id']==row['bridge_id']]
  b=(len(candidates)==1 and row['run_id']==rid and candidates[0]['run_id']==rid and candidates[0]['kind']=='bridge' and e.get('runId')==rid and e.get('bridgeId')==row['bridge_id'] and e.get('pid')==candidates[0]['pid'] and e.get('startedAt')==candidates[0]['process_started_at'] and e.get('observedAt')==row['observed_at'] and e.get('source')=='kernel-peer')
  b=b and h(json.dumps(e,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode())==row['evidence_hash']
  bridgeProofs.append({'runId':row['run_id'],'bridgeId':row['bridge_id'],'evidenceHash':row['evidence_hash'],'observedAt':row['observed_at'],'pid':e.get('pid'),'startedAt':e.get('startedAt'),'matchesExactRegisteredBridge':b})
 check('bridgeObservationsOwnRunAndExactBirth',bool(bridges) and all(x['matchesExactRegisteredBridge'] for x in bridgeProofs))
 o['bridgeObservations']=bridgeProofs
 leaseRows=q('''SELECT lr.lease_id,lr.resource_id,lr.content_hash,lr.generation,l.resource_id AS root_resource_id,l.owner_kind,l.owner_id,l.host_instance_id,l.pid,l.process_started_at,l.state AS lease_state,l.created_at,l.ended_at,r.content_hash AS current_content_hash,r.generation AS current_generation,r.state AS resource_state FROM capability_lease_resources lr JOIN capability_resource_leases l ON l.lease_id=lr.lease_id JOIN capability_resources r ON r.resource_id=lr.resource_id ORDER BY lr.lease_id,lr.resource_id''')
 check('allLeaseRelationsJoinRealLeaseAndResource',len(leaseRows)==n('capability_lease_resources'))
 ownLeases=q('SELECT lease_id,resource_id,owner_kind,owner_id,host_instance_id,pid,process_started_at,state,created_at,ended_at FROM capability_resource_leases WHERE owner_id=? ORDER BY lease_id',(rid,))
 allLeases=q('SELECT owner_kind,state,COUNT(*) AS count FROM capability_resource_leases GROUP BY owner_kind,state ORDER BY owner_kind,state')
 # A current ordinary run attachment must carry its own exact host owner and matching immutable content generation.
 check('leaseResourcesExactlyOwnRun',bool(leaseRows) and all(x['owner_id']==rid and x['host_instance_id']==run['owner_instance_id'] and x['content_hash']==x['current_content_hash'] and x['generation']==x['current_generation'] for x in leaseRows))
 check('noUnrelatedLeaseAttachments',all(x['lease_id'] in {l['lease_id'] for l in ownLeases} for x in leaseRows))
 o['ordinaryRunLeaseRelations']=leaseRows;o['ordinaryRunLeases']=ownLeases;o['allLeaseStateCounts']=allLeases
 check('foreignKeys',not q('PRAGMA foreign_key_check'));check('integrity',q('PRAGMA integrity_check')==[{'integrity_check':'ok'}])
 # No mutable authority is attempted; collect database rows as they actually persisted at failure.
 o['ordinaryCapabilityRelatedChangedTables']=sorted(delta-set(result['startup']['delta']))
 ids=[{'pid':app,'startedAt':appBirth},{'pid':seed['owner']['pid'],'startedAt':seed['owner']['startedAt']}]
 if run['pid'] and run['process_started_at']:ids.append({'pid':run['pid'],'startedAt':run['process_started_at']})
 for p in procs:
  if p['pid'] and p['process_started_at']:ids.append({'pid':p['pid'],'startedAt':p['process_started_at']})
 ids=list({(i['pid'],i['startedAt']):i for i in ids}.values())
 # The helper only observes the original explicitly known private identities, never sends a signal.
 o['kernelBirthObservationArgumentsCount']=len(ids)
 actual=json.loads(subprocess.check_output([str(H),'--observe-owned-identities']+[a for i in ids for a in (str(i['pid']),i['startedAt'])],timeout=6))
 assert actual['schema']==6 and actual['state']=='observed'
 o['exactOwnedBirthsAfterStop']=actual['entries'];check('allKnownExactKernelBirthsStopped',len(actual['entries'])==len(ids) and all(e==dict(i,state='stopped') for i,e in zip(ids,actual['entries'])))
 c.execute('ROLLBACK')
except Exception as e:
 o['auditError']=type(e).__name__+': '+str(e)
finally:
 if c is not None:c.close()
 after={x.name:filefact(x) for x in files if x.exists()}
 o['databaseAfter']=after
 o['readOnlyDBWALSHMPreserved']=before==after
 # If RO sidecar handling touched any original byte or metadata, report and stop; never restore.
 if before!=after:o['stopReason']='normal read-only SQLite sidecar or DB metadata/content changed; no retry or write'
 o['holderAfter']=shell(['/usr/sbin/lsof','-nP','-t','--',*map(str,files)],10)

if o['readOnlyDBWALSHMPreserved'] and 'auditError' not in o:
 originals=[]
 for f in seed['files']:
  p=pathlib.Path(f['path']);assert D in p.resolve().parents
  a=filefact(p);expected=f['physical'];same=a['sha256']==f['sha256'] and a['dev']==expected['dev'] and a['ino']==expected['ino'] and a['size']==int(expected['bytes'])
  originals.append({'path':str(p.relative_to(D)),'originalSHA256':f['sha256'],'actual':a,'unchanged':same})
 f=seed['independent']['originalFile'];p=pathlib.Path(f['path']);assert D in p.resolve().parents;a=filefact(p)
 originals.append({'path':str(p.relative_to(D)),'originalSHA256':f['sha'],'actual':a,'unchanged':a['sha256']==f['sha'] and a['dev']==f['physical']['dev'] and a['ino']==f['physical']['ino'] and a['size']==int(f['physical']['bytes'])})
 check('allThreeOriginalPhysicalFilesUnchanged',all(x['unchanged'] for x in originals));o['ordinaryAndIndependentPhysicalFiles']=originals
 originalDataFailures=[]
 for f in old['originalUserDataFiles']:
  p=U/f['path'];assert U in p.resolve().parents
  a=filefact(p)
  if not (a['sha256']==f['sha256'] and a['dev']==f['dev'] and a['ino']==f['ino'] and a['size']==f['bytes']):originalDataFailures.append({'path':f['path'],'actualSHA':a['sha256'],'expectedSHA':f['sha256']})
 check('original138DataFilesUnchanged',not originalDataFailures);o['original138DataFiles']={'count':len(old['originalUserDataFiles']),'changed':originalDataFailures}
check('DBWALSHMOriginalPreserved',o['readOnlyDBWALSHMPreserved']);check('exactHolderAbsentAfter',o['holderAfter']=={'code':1,'stdout':'','stderr':''})
o['checks']=checks;o['allIndependentAuditAssertionsPass']=all(checks.values()) and 'auditError' not in o and o['readOnlyDBWALSHMPreserved'];o['realAppEComplete']=False;o['oldRootNotToReopenOrReissue']=True
p=A/'failed-E1-independent-readonly.json';assert not p.exists();p.write_text(json.dumps(o,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'output':str(p),'sha256':dig(p),'auditAssertionsPass':o['allIndependentAuditAssertionsPass'],'auditError':o.get('auditError'),'failedChecks':[k for k,v in checks.items() if not v],'readOnlyPreserved':o['readOnlyDBWALSHMPreserved'],'exactOwnedBirthsAfterStop':o.get('exactOwnedBirthsAfterStop'),'actualOrdinaryStatus':o.get('ordinaryOriginal',{}).get('turn',{}).get('status'),'unexplainedOtherTables':o.get('all170Tables',{}).get('unexplained'),'ordinaryDelta':o.get('ordinaryCapabilityRelatedChangedTables')},ensure_ascii=False))
