#!/usr/bin/env python3
"""Independent closed A051 E2 audit; read-only, immutable SQLite after exact no holder and no WAL."""
import ast,datetime,hashlib,json,pathlib,re,sqlite3,subprocess
D=pathlib.Path('/private/tmp/willyou-a051-dev87-E.H1z4RZ');U=D/'userData';R=D/'actual-e';E=D/'evidence';S=pathlib.Path('/private/tmp/willyou-bot-development.g3HVpS/DEV87-source');A=pathlib.Path(__file__).resolve().parent;db=U/'smartdd.db'
assert all(x.resolve()==x for x in (D,U,R,E,S,A,db)) and A.parent==pathlib.Path('/private/tmp') and A.name.startswith('willyou-a051-E2-observer-')
j=lambda p:json.loads(p.read_text());h=lambda b:hashlib.sha256(b).hexdigest()
def dig(p):
 with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def compact(x):return json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
def fact(p):
 assert p.resolve()==p and p.is_file() and p.stat().st_nlink==1
 x=p.stat();return {'sha256':dig(p),'dev':str(x.st_dev),'ino':str(x.st_ino),'bytes':x.st_size,'mtimeNs':x.st_mtime_ns}
def sh(args,timeout=6):
 p=subprocess.run(args,capture_output=True,text=True,timeout=timeout);return {'code':p.returncode,'stdout':p.stdout,'stderr':p.stderr}
def absent(pid):return sh(['/bin/ps','-p',str(pid),'-o','pid=,ppid=,stat='])
def holder():return sh(['/usr/sbin/lsof','-nP','-t','--',str(db)],10)
empty={'code':1,'stdout':'','stderr':''}
sidecars=[db.with_name(db.name+x) for x in ('-wal','-shm','-journal')]
assert not any(x.exists() for x in sidecars)
before=fact(db);hold0=holder();assert hold0==empty
r=j(R/'root-result.json');t=j(R/'local-fixed-trace.json');seed=j(E/'actual-seed.json');b=j(E/'independent-closed-E-seed.json')
assert dig(E/'actual-seed.json')=='f4fa32cf3823a1b0c7f8ea6721b4ce2a5fa38f3c865f09811877ace185319147'
assert dig(E/'independent-closed-E-seed.json')=='d6fa8bab56b900312eced8001537ad03434cf4fb3a40cc1b9e258a06f53ffbb2'
assert dig(R/'root-result.json')=='10c0096012bc4e5ca1c7eb563e70e73bb8f250fea195f10e5d15547c443c1b00'
assert dig(R/'local-fixed-trace.json')=='2242ff23251acfeac832e85542a4caac3d7475c6760a959b32d3130e3b0b861f'
assert r['source']==seed['sourceManifestSHA']=='581abaa461b219bffcc139e7cf57ae3e64af7bf68a4488c67a5e43ab13c6eb95' and r['asar']=='5fd0df42e03d537404fc50215b0c5d24e41a690997540363fd473431d5eea883'
m=j(E/'DEV87-source-manifest.json');paths=m['overlay']+m['approvedAssets'];assert len(paths)==363 and all(dig(S/x['path'])==dig(D/'source'/x['path'])==x['sha256'] for x in paths)
assert r['actualExternalSuppliers']==r['actualToolOutputs']==0 and not r['rendererErrors']
assert [x['state'] for x in r['steps']]==['observed-pass']*3+['observed-fail']
assert r['steps'][3]['id']=='actual-independent-Bot-request-while-both-ordinary-active'
assert 'Timed out on actual actual explicit independent request refusal:' in r['steps'][3]['error']
err=r['steps'][3]['error'];excerpt=err.split('refusal: ',1)[1].split('\n    at ',1)[0]
# Driver intentionally truncates the diagnostic JSON preview. Preserve its exact excerpt; never invent missing buttons or parse a fabricated completed JSON.
match=re.match(r'\{"title":"([^"]+)"',excerpt);assert match and match.group(1)==seed['independent']['work']['requirement']['title']
block={'title':match.group(1),'text':excerpt,'buttons':None}
assert all(s in block['text'] for s in ('尚无实际负责人提交的计划','原 Work 仍为准备态','受阻','实际角色与权限','原供应商目标 offering 未确认可用','不能发行原生请求','由负责人准备计划'))
# Actual UI inputs, not direct business RPC mutation.
clic=[x for x in r['inputs'] if x.get('kind')=='actual guarded UI' and x.get('spec',{}).get('text')=='由负责人准备计划']
assert len(clic)==1 and clic[0]['pressed'] is True and clic[0]['released'] is True and clic[0]['label'].startswith('one independent ordinary user Bot preparation request')
app=r['owner']['pid'];appBirth=r['owner']['birth'];listener=t['listener']['pid'];worker=seed['owner']['pid'];assert (app,listener,worker)==(30579,30549,27552)
assert r['normalExit']=={'pid':app,'code':0,'signal':None} and r['stoppedAfterFailure']['state']=='stopped' and r['postHolder']['code']==1
externalChecks={str(x):absent(x) for x in (app,listener,worker)};assert all(x==empty for x in externalChecks.values())
assert t['closed'] and not t['poisoned'] and not t['denials'] and t['localModelLists']==0 and set(t['actions'])=={'O','Q'}
assert [(x['kind'],x['side']) for x in t['trace']]==[('actual-original-held-local','O'),('actual-original-held-local','Q'),('cleanup-held-connection-without-reply','O'),('cleanup-held-connection-without-reply','Q')]
assert all(t['actions'][x]['state']=='held' and t['actions'][x]['outputToolCalls']==0 for x in ('O','Q'))
assert t['trace'][0]['at']<t['trace'][1]['at']<r['steps'][3]['startedAt']<r['steps'][3]['endedAt']<t['trace'][2]['at']
holdMs=(datetime.datetime.fromisoformat(t['trace'][2]['at'].replace('Z','+00:00'))-datetime.datetime.fromisoformat(t['trace'][1]['at'].replace('Z','+00:00'))).total_seconds()*1000
original={label:s['actual'] for label,s in zip(('O','Q'),r['steps'][1:3])};taskIds={x['taskId'] for x in original.values()};runIds={x['actualRunId'] for x in original.values()}
turnIds={x['actualTurn']['turn_id'] for x in original.values()};assert len(taskIds)==len(runIds)==len(turnIds)==2
assert all(x['setup']['cwd']==seed['ordinary']['path'] and x['setup']['permission']=='请求批准' and not x['relations']['enabled'] and not x['relations']['parentTaskId'] and not x['relations']['children'] and not x['relations']['writeQueue'] for x in original.values())
live=r['audits'][-1]['a'];assert live['mode']=='live' and live['all170Compared']==170 and live['all138OriginalUserDataFilesIdentical']==138 and live['originalIndependentBotNoFormalStateDelta'] and live['noManagedAdmissionOrBudgetOrQualification']
assert {x['task_id'] for x in live['turns']}==taskIds and {x['run_id'] for x in live['runs']}==runIds and {x['turn_id'] for x in live['turns']}==turnIds
assert all(x['status']=='started' and x['ended_at'] is None and x['native_turn_id'] for x in live['turns'])
assert all(x['state']=='active' and x['ended_at'] is None and x['pid'] for x in live['runs']+live['actualProcesses'])
assert len(live['actualProcesses'])==4 and len({x['pid'] for x in live['actualProcesses']})==4
assert len(live['bindings'])==2 and len({x['native_id'] for x in live['bindings']})==2
assert {x['taskId'] for x in r['cleanupAfterOriginalFailure']}==taskIds and all(x['stopped']=={'stopped':True} for x in r['cleanupAfterOriginalFailure'])
assert {x['taskId'] for x in r['quitStates']}==taskIds and all(x['status']=='stopped' for x in r['quitStates'])
sets={}
for node in ast.parse((D/'driver/audit-a051.py').read_text()).body:
 if isinstance(node,ast.Assign) and len(node.targets)==1 and isinstance(node.targets[0],ast.Name) and node.targets[0].id in ('startup','ordinary'):
  sets[node.targets[0].id]=ast.literal_eval(node.value)
assert set(sets)=={'startup','ordinary'} and {'capability_bridge_observations','capability_lease_resources'}<=sets['ordinary']
checks={}
def check(k,v):checks[k]=bool(v);return v
o={'classification':'A051 E2 two true local ordinary parallel runs + real independent blocked-plan click; external observer timed out on unchanged legitimate blocked status; cleanup-only stop/no replies; original E remains incomplete','root':str(D),'sourceManifestSHA':r['source'],'asar':r['asar'],'all363SourcePathsIdentical':True,'exactOriginalResultSHA256':dig(R/'root-result.json'),'exactOriginalTraceSHA256':dig(R/'local-fixed-trace.json'),'originalApp':{'pid':app,'birth':appBirth,'normalExit':r['normalExit']},'exactPIDAbsence':externalChecks,'holderBefore':hold0,'dbBefore':before,'originalDriverSteps':[{k:s[k] for k in ('id','state','startedAt','endedAt')}for s in r['steps']],'actualOriginalOrdinaryOverlap':{'sameNativeCwd':seed['ordinary']['path'],'heldBothLowerBoundMs':holdMs,'localOriginalRequests':2,'localReplies':0,'externalSupplierCalls':0,'outputToolCalls':0,'nativeRunsAtQObservation':live['runs'],'actualProcessRecords':live['actualProcesses'],'nativeBindingsAtQObservation':live['bindings'],'originalTurnsAtQObservation':live['turns']},'actualIndependentPreparationClick':{'originalWorkId':seed['independent']['work']['id'],'originalWorkScope':{k:seed['independent']['work'][k] for k in ('projectId','teamId','origin','state')},'actualGuardedInput':clic[0],'observedAfterBlocker':{'title':block['title'],'text':block['text'],'buttons':block['buttons'],'diagnosticPreviewTruncatedByOriginalDriver':True},'bothOrdinaryStillSpinnersVisuallyObservedAfterClick':True,'screenshots':[{'path':str(f.relative_to(D)),'sha256':dig(f)}for f in (R/'bot-independent-preparation-before.png',R/'actual-independent-Bot-request-while-both-ordinary-active-failure.png',R/'ordinary-O-active.png',R/'ordinary-Q-active.png')],'unchangedIsExpectedWhenBlocked':True,'doesNotClaimObservedHostReturnOrAcceptedWork':True},'cleanupOnlyStop':r['cleanupAfterOriginalFailure'],'realAppEComplete':False}
ids=[{'pid':app,'startedAt':appBirth},{'pid':worker,'startedAt':seed['owner']['startedAt']}]
for p in live['actualProcesses']:ids.append({'pid':p['pid'],'startedAt':p['process_started_at']})
identityHelper=E/'willyou-process-identity'
actual=json.loads(subprocess.check_output([str(identityHelper),'--observe-owned-identities']+[a for p in ids for a in (str(p['pid']),p['startedAt'])],timeout=6))
check('exactSixKernelBirthsStopped',actual['schema']==6 and actual['state']=='observed' and len(actual['entries'])==6 and all(e==dict(i,state='stopped') for e,i in zip(actual['entries'],ids)));o['exact6OwnedBirths']=actual['entries']
# Actual production sources responsible for the normal blocked return.
source_files=[('src/main/core/bots/preparation-service.ts','58-60'),('src/main/core/bots/work-controller.ts','16-17'),('src/renderer/features/bots/work-group.tsx','269,297'),('src/renderer/features/bots/api.ts','26-35')]
o['sourceAttribution']=[{'path':p,'lines':lines,'sha256':dig(S/p)}for p,lines in source_files]
p=(S/source_files[0][0]).read_text();x=(S/source_files[1][0]).read_text();y=(S/source_files[2][0]).read_text();a=(S/source_files[3][0]).read_text()
check('legitimateBlockedReturnNoMutation', "if(evaluated.checks.some(c=>c.state!=='verified')||!evaluated.proof?.ready||!evaluated.lead||!evaluated.cwd)return this.status(scope);" in p and "return {state:state.checks.every(c=>c.state==='verified')?'ready' as const:'blocked' as const" in p and 'startPlanning:' in x and 'preparation.start(input)' in x and 'action.run(()=>rpc.botWorks.startPlanning(origin),()=>void readiness.refetch())' in y and 'setBusy(true);setError(null)' in a and 'done?.(value);await client.invalidateQueries' in a)
with sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True) as c:
 c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON')
 q=lambda sql,args=():[dict(x)for x in c.execute(sql,args)]
 n=lambda tb:c.execute('SELECT count(*) FROM "'+tb+'"').fetchone()[0]
 assert n('app_secrets')==0
 provider=q('SELECT id,preset,secret_ref FROM ai_providers');assert provider==[{'id':seed['provider']['id'],'preset':'magpie','secret_ref':None}]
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
 sig={z:signature(z) for z in names};delta={z for z in names if sig[z]!=seed['allTables'][z]};allowed=sets['startup']|sets['ordinary']
 protected=[z for z in names if z not in allowed]
 check('all170ProtectedTables',delta<=allowed and all(sig[z]==seed['allTables'][z] for z in protected))
 o['all170Tables']={'changed':sorted(delta),'unexplained':sorted(delta-allowed),'protectedCount':len(protected),'protectedSignaturesSHA256':h(compact({z:sig[z]for z in protected}).encode()),'changedCountsAndSHA':{z:{'seed':seed['allTables'][z],'actual':sig[z]}for z in sorted(delta)}}
 zeroTables=('app_secrets','bot_native_profile_probes','bot_work_runs','bot_plan_revisions','bot_plan_nodes','bot_work_actor_bindings','bot_admissions','bot_budget_operations','bot_execution_attempts','bot_launch_preparations','bot_actual_results','agent_directory_queue','agent_delegations','agent_delegation_attempts','bot_group_question_admissions','agent_pending_cleanup','agent_requests')
 zeros={z:n(z) for z in zeroTables};check('zeroFormalBotOrSecretsOrUnresolvedRequest',all(z==0 for z in zeros.values()))
 o['zeroFacts']=zeros;o['oneLocalPublicProfileNoStoredSecret']=provider
 for z in ('bot_works','bot_requirement_revisions','bot_work_events','bot_work_confirmations','projects','project_dirs','ai_providers','ai_profiles','ai_run_configs'):
  check('original:'+z,sig[z]==seed['allTables'][z])
 work=q('SELECT id,project_id,team_id,entry_kind,origin_id,state,current_revision_id,confirmation_id FROM bot_works')
 check('sameOriginalIndependentDraftNoTaskRunApproval',len(work)==1 and work[0]['id']==seed['independent']['work']['id'] and work[0]['state']=='draft' and work[0]['confirmation_id'] is None)
 o['independentWorkOriginalRows']=work
 tasks=q('SELECT id,project_id,dir_id,cwd,ai_profile_id,title FROM tasks ORDER BY created_at')
 check('twoExactOrdinaryTasks',len(tasks)==2 and {x['id']for x in tasks}==taskIds and all(x['project_id']==seed['ordinary']['projectId'] and x['dir_id']==seed['ordinary']['directoryId'] and x['cwd']==seed['ordinary']['path'] and x['ai_profile_id'] in (None,seed['profile']['id']) for x in tasks))
 agent=q('SELECT task_id,parent_task_id,selection_json FROM agent_tasks')
 check('twoOrdinarySelectionsOriginal',len(agent)==2 and {x['task_id']for x in agent}==taskIds and all(x['parent_task_id'] is None and json.loads(x['selection_json'])['profileId']==seed['profile']['id'] and json.loads(x['selection_json'])['driverId']=='codex-app-server' and json.loads(x['selection_json'])['tier']=='ask' for x in agent))
 turns=q('SELECT turn_id,task_id,run_id,client_input_id,source_kind,status,native_turn_id,accepted_at,started_at,ended_at,error_code,input_ref FROM agent_turns')
 runs=q('SELECT run_id,task_id,project_id,pid,process_started_at,state,started_at,ended_at,binding_id,generation,driver_id,owner_pid,owner_started_at,owner_instance_id FROM capability_runs')
 procs=q('SELECT process_id,run_id,kind,pid,process_started_at,state,attached_at,ended_at FROM capability_run_processes')
 bindings=q('SELECT binding_id,task_id,driver_id,profile_id,native_id,native_confirmed_at,cwd_identity FROM agent_bindings')
 items=q('SELECT item_id,task_id,turn_id,run_id,type,terminal_state FROM agent_items')
 check('oneTurnRunBindingPerOrdinary',len(turns)==len(runs)==len(bindings)==2 and {x['turn_id']for x in turns}==turnIds and {x['run_id']for x in runs}==runIds and {x['task_id']for x in bindings}==taskIds)
 check('onlyOwnHistory',all(x['task_id'] in taskIds and x['turn_id'] in turnIds|{None} and x['run_id'] in runIds|{None} for x in items))
 check('noOriginalAssistantCompletion',not any(x['type']=='assistant_message' and x['terminal_state']=='completed' for x in items))
 check('ownedAllFourProcessRows',len(procs)==4 and {(x['process_id'],x['run_id'],x['kind'],x['pid'],x['process_started_at'])for x in procs}=={(x['process_id'],x['run_id'],x['kind'],x['pid'],x['process_started_at'])for x in live['actualProcesses']})
 check('persistedRunsAndProcessesEndedAfterCleanup',all(x['ended_at'] and x['state']!='active' for x in runs+procs))
 residualTurns=[x for x in turns if x['status'] in ('accepted','dispatching','started','unknown')]
 check('noOpenOrUnknownTurnsAfterCleanup',not residualTurns and all(x['ended_at'] for x in turns))
 afterOrig=[]
 for side,orig in original.items():
  v=[x for x in turns if x['task_id']==orig['taskId']];assert len(v)==1
  v=v[0];ih=h(json.loads(v.pop('input_ref'))['text'].encode())
  old=orig['actualTurn'];rr=[x for x in runs if x['task_id']==orig['taskId']];assert len(rr)==1
  rr=rr[0];bb=[x for x in bindings if x['task_id']==orig['taskId']];assert len(bb)==1
  bb=bb[0];liveBind=[x for x in live['bindings'] if x['task_id']==orig['taskId']][0]
  check('originalIdentity:'+side,all(v[k]==old[k] for k in ('turn_id','task_id','run_id','client_input_id','source_kind','native_turn_id','started_at')) and ih==t['actions'][side]['promptSHA'] and rr['run_id']==orig['actualRunId']==v['run_id'] and rr['owner_pid']==app and rr['owner_started_at']==appBirth and bb['binding_id']==rr['binding_id']==liveBind['binding_id'] and bb['native_id']==liveBind['native_id'] and bb['profile_id']==seed['profile']['id'] and bb['cwd_identity']==seed['ordinary']['path'])
  afterOrig.append({'side':side,'originalInputSHA256':ih,'originalTurn':v,'originalRun':rr,'originalNativeSession':bb,'physicalProcessRows':[p for p in procs if p['run_id']==rr['run_id']],'originalAssistantSuccessfulCompletion':False})
 o['closedOriginals']=afterOrig;o['closedHistoryItemFacts']=items
 # Exact tables with historically missed rows, plus all actual own-run resource associations.
 bridgeRows=q('SELECT run_id,bridge_id,evidence_json,evidence_hash,observed_at FROM capability_bridge_observations')
 bproof=[]
 for br in bridgeRows:
  e=json.loads(br['evidence_json']);pp=[p for p in procs if p['process_id']==br['bridge_id']]
  yes=len(pp)==1 and br['run_id'] in runIds and pp[0]['run_id']==br['run_id']==e.get('runId') and pp[0]['kind']=='bridge' and pp[0]['pid']==e.get('pid') and pp[0]['process_started_at']==e.get('startedAt') and br['bridge_id']==e.get('bridgeId') and br['observed_at']==e.get('observedAt') and e.get('source')=='kernel-peer' and h(json.dumps(e,ensure_ascii=False,separators=(',',':'),sort_keys=True).encode())==br['evidence_hash']
  bproof.append({'runId':br['run_id'],'bridgeId':br['bridge_id'],'evidenceHash':br['evidence_hash'],'kernelBirth':{'pid':e.get('pid'),'startedAt':e.get('startedAt')},'exactOriginalBridge':yes})
 check('exactTwoOriginalBridgeObservations',len(bproof)==2 and {x['runId']for x in bproof}==runIds and all(x['exactOriginalBridge'] for x in bproof))
 o['bridgeObservations']=bproof
 leases=q('SELECT lease_id,resource_id,owner_kind,owner_id,host_instance_id,pid,process_started_at,state,ended_at FROM capability_resource_leases')
 relations=q('''SELECT lr.lease_id,lr.resource_id,lr.content_hash,lr.generation,l.owner_kind,l.owner_id,l.host_instance_id,l.state AS lease_state,l.ended_at,r.content_hash AS current_content_hash,r.generation AS current_generation FROM capability_lease_resources lr JOIN capability_resource_leases l ON l.lease_id=lr.lease_id JOIN capability_resources r ON r.resource_id=lr.resource_id ORDER BY lr.lease_id,lr.resource_id''')
 check('leaseResourcesExactOwnRuns',len(relations)==n('capability_lease_resources')==8 and {x['owner_id']for x in relations}==runIds and all(x['owner_kind']=='run' and x['host_instance_id']==next(rr['owner_instance_id']for rr in runs if rr['run_id']==x['owner_id']) and x['content_hash']==x['current_content_hash'] and x['generation']==x['current_generation'] for x in relations))
 check('allResourceLeasesReleased',len(leases)==40 and all(x['state']=='released' and x['ended_at'] for x in leases) and len([x for x in leases if x['owner_kind']=='run'])==2)
 o['leaseRelations']=relations;o['resourceLeaseSummary']={'all':len(leases),'ownRun':[x for x in leases if x['owner_kind']=='run'],'startupOriginal':38}
 # Ordinary-related persistent auxiliary rows scoped through their actual primary/reference keys.
 bindIds={x['binding_id']for x in bindings}
 for tab,col,allowedValues in [('agent_events','task_id',taskIds),('agent_turn_changes','task_id',taskIds),('agent_intents','task_id',taskIds),('agent_resource_refs','task_id',taskIds),('agent_capability_sessions','binding_id',bindIds),('capability_run_activities','run_id',runIds),('capability_run_preparations','run_id',runIds),('capability_run_restrictions','run_id',runIds)]:
  cols={x['name']for x in q('PRAGMA table_info('+tab+')')}
  if col not in cols:check('scope:'+tab,n(tab)==0);continue
  rr=q('SELECT DISTINCT '+col+' AS id FROM '+tab);check('scope:'+tab,all(row['id'] in allowedValues for row in rr))
 probes=q('SELECT driver_id,binary_path,realpath,version,state FROM agent_driver_probes')
 check('ordinaryDriverProbeScope',all(x['driver_id']=='codex-app-server' and x['version']=='0.173.0' and x['binary_path']=='/Users/liubu/.local/bin/codex' for x in probes));o['normalOrdinaryDriverProbes']=probes
 noActiveActivities=c.execute("SELECT count(*) FROM capability_run_activities WHERE ended_at IS NULL").fetchone()[0];check('noOpenActivitiesAfterCleanup',noActiveActivities==0)
 check('integrityFK',q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and not q('PRAGMA foreign_key_check'))
# The original two fixed documents and independent Work file, plus prelisted seed data files only.
own=[]
for f in seed['files']:
 p=pathlib.Path(f['path']);assert p.parent==D/'ordinary'
 a=fact(p);own.append({'path':str(p.relative_to(D)),'originalSHA256':f['sha256'],'actual':a,'unchanged':a['sha256']==f['sha256'] and (a['dev'],a['ino'],a['bytes'])==(f['physical']['dev'],f['physical']['ino'],int(f['physical']['bytes']))})
f=seed['independent']['originalFile'];p=pathlib.Path(f['path']);assert p.parent==D/'independent';a=fact(p)
own.append({'path':str(p.relative_to(D)),'originalSHA256':f['sha'],'actual':a,'unchanged':a['sha256']==f['sha'] and (a['dev'],a['ino'],a['bytes'])==(f['physical']['dev'],f['physical']['ino'],int(f['physical']['bytes']))})
check('threePhysicalOriginalFilesUnchanged',all(x['unchanged']for x in own));o['originalFiles']=own
assert len(b['originalUserDataFiles'])==138
changes=[]
for f in b['originalUserDataFiles']:
 p=U/f['path'];assert U in p.resolve().parents and p not in [db]+sidecars
 a=fact(p)
 if not all(a[k]==f[k] for k in ('sha256','dev','ino','bytes')):changes.append(f['path'])
check('all138OriginalSeedFilesUnchanged',not changes);o['prelisted138Files']={'count':138,'changes':changes}
after=fact(db);hold1=holder();check('immutableDBAndAllSidecarsPreserved',after==before and not any(x.exists() for x in sidecars));check('exactHolderAfterAbsent',hold1==empty)
o['dbAfter']=after;o['holderAfter']=hold1;o['checks']=checks;o['allIndependentAuditAssertionsPass']=all(checks.values())
out=A/'failed-E2-independent-readonly.json';assert not out.exists();out.write_text(json.dumps(o,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'output':str(out),'sha256':dig(out),'auditPass':o['allIndependentAuditAssertionsPass'],'failedChecks':[k for k,v in checks.items() if not v],'ordinaryFinal':[(x['side'],x['originalTurn']['status'],x['originalRun']['state'])for x in o['closedOriginals']],'exact6Births':o['exact6OwnedBirths'],'heldBothMs':holdMs,'unexplainedTables':o['all170Tables']['unexplained'],'independentFilesUnchanged':checks['threePhysicalOriginalFilesUnchanged'],'dbUnchanged':checks['immutableDBAndAllSidecarsPreserved']},ensure_ascii=False))
