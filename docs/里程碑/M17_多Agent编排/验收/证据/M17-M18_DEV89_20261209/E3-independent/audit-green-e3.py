#!/usr/bin/env python3
"""Independent full A051 E3 ordinary native/local fixed-text E audit.
Reads closed synthetic files only; never opens an application, provider, or original task."""
import ast,contextlib,datetime,hashlib,json,pathlib,re,sqlite3,subprocess
D=pathlib.Path('/private/tmp/willyou-a051-dev87-E.Akqu8i');U=D/'userData';R=D/'actual-e';E=D/'evidence';S=pathlib.Path('/private/tmp/willyou-bot-development.g3HVpS/DEV87-source');A=pathlib.Path(__file__).resolve().parent;db=U/'smartdd.db'
assert all(x.resolve()==x for x in (D,U,R,E,S,A,db)) and A.parent==pathlib.Path('/private/tmp') and A.name.startswith('willyou-a051-E3-observer-')
j=lambda p:json.loads(p.read_text());h=lambda b:hashlib.sha256(b).hexdigest()
def dig(p):
 with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def compact(x):return json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
def fact(p):
 assert p.resolve()==p and p.is_file() and p.stat().st_nlink==1
 x=p.stat();return {'sha256':dig(p),'dev':str(x.st_dev),'ino':str(x.st_ino),'bytes':x.st_size,'mtimeNs':x.st_mtime_ns}
def sh(args,timeout=6):
 p=subprocess.run(args,capture_output=True,text=True,timeout=timeout);return {'code':p.returncode,'stdout':p.stdout,'stderr':p.stderr}
empty={'code':1,'stdout':'','stderr':''}
def absent(pid):return sh(['/bin/ps','-p',str(pid),'-o','pid=,ppid=,stat='])
def holder():return sh(['/usr/sbin/lsof','-nP','-t','--',str(db)],10)
def when(x):return datetime.datetime.fromisoformat(x.replace('Z','+00:00'))
sidecars=[db.with_name(db.name+x) for x in ('-wal','-shm','-journal')]
assert not any(x.exists() for x in sidecars)
pre=fact(db);holder0=holder();assert holder0==empty
r=j(R/'root-result.json');t=j(R/'local-fixed-trace.json');seed=j(E/'actual-seed.json');b=j(E/'independent-closed-E-seed.json')
assert dig(E/'actual-seed.json')=='bdd68d07ea14219aa077a963b23ff3b17c58ae9d177e59d909cba16c19ef6ef8'
assert dig(E/'independent-closed-E-seed.json')=='a21ba8d7e2dc83fb7b4578ffb793a4cd8c15e137400686e0ba29c07da211d8c3'
assert dig(R/'root-result.json')=='d932559f37d9711937f8334da4f8b4bff31ad40f9506f8dfbd8a6d26595f1044'
assert dig(R/'local-fixed-trace.json')==r['localTraceSHA']=='166620c46e47a25f21129f258d02e5974a77a05967f87f323379a9e0966672f5'
assert r['source']==seed['sourceManifestSHA']=='581abaa461b219bffcc139e7cf57ae3e64af7bf68a4488c67a5e43ab13c6eb95' and r['asar']=='5fd0df42e03d537404fc50215b0c5d24e41a690997540363fd473431d5eea883'
m=j(E/'DEV87-source-manifest.json');paths=m['overlay']+m['approvedAssets'];assert len(paths)==363 and all(dig(S/x['path'])==dig(D/'source'/x['path'])==x['sha256'] for x in paths)
assert r['complete'] and [x['state'] for x in r['steps']]==['observed-pass']*6 and not r['errors'] and not r['rendererErrors'] and r['actualExternalSuppliers']==r['actualToolOutputs']==0
assert r['closed']['closedDBSHA']==pre['sha256']=='c7ffcfe1983e42f82afa63e7d01040f7ef9f344996964ff387a5356f189ff7b4'
assert r['closed']['all170Compared']==170 and r['closed']['all138OriginalUserDataFilesIdentical']==138 and r['closed']['originalIndependentBotNoFormalStateDelta'] and r['closed']['noManagedAdmissionOrBudgetOrQualification']
app=r['owner']['pid'];appBirth=r['owner']['birth'];listener=t['listener']['pid'];worker=seed['owner']['pid'];assert (app,listener,worker)==(36438,36429,34311)
assert r['normalExit']=={'pid':app,'code':0,'signal':None}
exactPidAbsent={str(x):absent(x) for x in (app,listener,worker)};assert all(x==empty for x in exactPidAbsent.values())
assert t['closed'] and not t['poisoned'] and not t['denials'] and t['localModelLists']==0 and set(t['actions'])=={'O','Q'}
assert [(x['kind'],x['side']) for x in t['trace']]==[('actual-original-held-local','O'),('actual-original-held-local','Q'),('actual-original-fixed-final-no-tools','O'),('actual-original-fixed-final-no-tools','Q')]
assert all(t['actions'][x]['state']=='complete' and t['actions'][x]['outputToolCalls']==0 and t['actions'][x]['responseText']==f'A051_ORDINARY_{x}_DONE' for x in ('O','Q'))
assert all(x['response']==f"A051_ORDINARY_{x['side']}_DONE" for x in t['trace'][2:])
assert t['trace'][0]['at']<t['trace'][1]['at']<r['steps'][3]['startedAt']<r['steps'][3]['endedAt']<t['trace'][2]['at']<t['trace'][3]['at']
heldLowerMs=(when(t['trace'][2]['at'])-when(t['trace'][1]['at'])).total_seconds()*1000
assert heldLowerMs>0
original={label:s['actual'] for label,s in zip(('O','Q'),r['steps'][1:3])};taskIds={x['taskId'] for x in original.values()};runIds={x['actualRunId'] for x in original.values()};turnIds={x['actualTurn']['turn_id'] for x in original.values()};assert len(taskIds)==len(runIds)==len(turnIds)==2
assert all(x['setup']['cwd']==seed['ordinary']['path'] and x['setup']['permission']=='请求批准' and not x['relations']['enabled'] and not x['relations']['parentTaskId'] and not x['relations']['children'] and not x['relations']['writeQueue'] for x in original.values())
assert len({x['setup']['modelTitle'] for x in original.values()})==1
# Actual trusted UI click with independently observed disabled/enabled mutation.
a3=r['steps'][3]['actual'];assert a3['requestClickedOnce'] and a3['busyObserved'] and a3['qualifiedNativeNotStarted']
clic=[x for x in r['inputs'] if x.get('kind')=='actual guarded UI' and x.get('spec',{}).get('text')=='由负责人准备计划']
assert len(clic)==1 and clic[0]['pressed'] and clic[0]['released']
observer=a3['actualClickObserver'];events=observer['events'];samples=observer['samples']
assert len(events)==1 and events[0]['trusted'] and events[0]['button']=='由负责人准备计划' and events[0]['workTitle']==seed['independent']['work']['requirement']['title']
assert len(samples)>=3 and samples[0]['kind']=='before-click' and samples[0]['present'] and not samples[0]['disabled'] and any(x['present'] and x['disabled'] and x['at']>events[0]['at'] for x in samples)
assert samples[-1]['present'] and not samples[-1]['disabled'] and samples[-1]['at']>events[0]['at']
status=a3['actualReadOnlyPreparationStatusBefore'];assert status==a3['actualReadOnlyPreparationStatusAfter'] and status['state']=='blocked' and status['taskId'] is None and status['originalTurn'] is None
assert [(x['key'],x['state']) for x in status['checks']]==[('work','verified'),('lead','verified'),('profile','verified'),('methods','verified'),('directory','verified'),('role-and-access','blocked')]
assert '不能发行原生请求' in status['checks'][-1]['detail'] and status['checks'][-1]['detail'] in a3['before'] and status['checks'][-1]['detail'] in a3['after']
assert a3['sameOriginal']==seed['independent']['work'] and a3['sameOriginal']['state']=='draft' and a3['sameOriginal']['run'] is None
assert a3['both']==a3['afterBoth'] and {x['taskId']for x in a3['both']}==taskIds and all(x['runId'] in runIds and x['status']=='working' and x['busy'] for x in a3['both'])
live=a3['physical'];assert live['mode']=='live' and live['all170Compared']==170 and live['all138OriginalUserDataFilesIdentical']==138 and live['originalIndependentBotNoFormalStateDelta'] and live['noManagedAdmissionOrBudgetOrQualification']
assert {x['task_id']for x in live['turns']}==taskIds and {x['run_id']for x in live['runs']}==runIds and {x['turn_id']for x in live['turns']}==turnIds
assert all(x['status']=='started' and x['ended_at'] is None and x['native_turn_id'] for x in live['turns'])
assert all(x['state']=='active' and x['ended_at'] is None and x['pid'] for x in live['runs']+live['actualProcesses']) and len(live['actualProcesses'])==4 and len({x['pid']for x in live['actualProcesses']})==4
assert len(live['bindings'])==2 and len({x['native_id']for x in live['bindings']})==2
# The original O completes before Q; Q still has actual same original active run.
a4=r['steps'][4]['actual'];a5=r['steps'][5]['actual']
assert a4['actualReply']=='A051_ORDINARY_O_DONE' and a4['originalRun']==original['O']['actualRunId'] and a4['q']['taskId']==original['Q']['taskId'] and a4['q']['runId']==original['Q']['actualRunId'] and a4['q']['status']=='working' and a4['q']['busy']
states4={x['task_id']:x for x in a4['actual']['turns']};assert set(states4)==taskIds
assert states4[original['O']['taskId']]['status']=='completed' and states4[original['Q']['taskId']]['status']=='started' and states4[original['Q']['taskId']]['ended_at'] is None
assert a5['noExtraFileWrites'] and {x['taskId'] for x in a5['views']}==taskIds and all(x['taskId']==original[x['side']]['taskId'] and x['runId']==original[x['side']]['actualRunId'] for x in a5['views'])
assert {x['task_id'] for x in a5['actual']['turns']}==taskIds and all(x['status']=='completed' and x['ended_at'] for x in a5['actual']['turns'])
for img in [a3['screenshot']]+[x['screenshot'] for x in a5['views']]:
 assert dig(R/img['file'])==img['sha256']
sets={}
for node in ast.parse((D/'driver/audit-a051.py').read_text()).body:
 if isinstance(node,ast.Assign) and len(node.targets)==1 and isinstance(node.targets[0],ast.Name) and node.targets[0].id in ('startup','ordinary'):
  sets[node.targets[0].id]=ast.literal_eval(node.value)
assert set(sets)=={'startup','ordinary'} and {'capability_bridge_observations','capability_lease_resources'}<=sets['ordinary']
checks={}
def check(k,v):checks[k]=bool(v);return v
o={'classification':'A051 E3 all six actual App stages on genuine packaged DEV87; actual local Codex native transports and UI, fixed synthetic loopback text only, no external supplier or model qualifications; actual I/S separately supplies fixed physical writes and managed admission','root':str(D),'manifestSHA':r['source'],'asar':r['asar'],'all363SourcePathsIdentical':True,'actualAppStagesPassed':6,'rawActualResultSHA256':dig(R/'root-result.json'),'localFixedTraceSHA256':dig(R/'local-fixed-trace.json'),'originalApp':{'pid':app,'birth':appBirth,'normalExit':r['normalExit']},'exactKnownPIDsAbsent':exactPidAbsent,'beforeHolder':holder0,'beforeDB':pre,'realLocalOverlap':{'samePhysicalOrdinaryRoot':seed['ordinary']['path'],'heldLowerBoundMs':heldLowerMs,'exact2OriginalNativeRequests':2,'exact2FixedReplies':2,'externalSupplierCalls':0,'outputToolCalls':0,'liveBothAtActualBotRequest':live['runs'],'liveOriginalTurns':live['turns'],'liveNativeProcesses':live['actualProcesses'],'liveNativeBindings':live['bindings']},'realIndependentWorkBlockedRequest':{'scope':{k:a3['sameOriginal'][k]for k in ('id','projectId','teamId','origin','state')},'actualGuardedClick':clic[0],'actualTrustedEventAndBusyTransitions':observer,'actualReadOnlyBefore':status,'actualReadOnlyAfter':a3['actualReadOnlyPreparationStatusAfter'],'bothOrdinaryBefore':a3['both'],'bothOrdinaryAfter':a3['afterBoth'],'sameOriginalWork':True,'noPreparationTaskOrTurn':True,'noManagedQualificationClaim':True,'actualScreenshotVisuallyVerified':a3['screenshot']},'originalOCompletedBeforeQ':{'originalOResult':a4['actualReply'],'QStillWorkingSameRun':a4['q'],'actualTurns':a4['actual']['turns']},'realOriginalHistoryScreenshots':[x['screenshot'] for x in a5['views']]}
ids=[{'pid':app,'startedAt':appBirth},{'pid':worker,'startedAt':seed['owner']['startedAt']}]+[{'pid':p['pid'],'startedAt':p['process_started_at']}for p in live['actualProcesses']]
actual=json.loads(subprocess.check_output([str(E/'willyou-process-identity'),'--observe-owned-identities']+[a for i in ids for a in (str(i['pid']),i['startedAt'])],timeout=6))
check('sixExactKernelBirthsStopped',actual['schema']==6 and actual['state']=='observed' and len(actual['entries'])==6 and all(e==dict(i,state='stopped') for i,e in zip(ids,actual['entries'])))
o['exact6StoppedBirths']=actual['entries']
source_files=[('src/main/core/bots/preparation-service.ts','58-60'),('src/main/core/bots/work-controller.ts','16-17'),('src/renderer/features/bots/work-group.tsx','269,297'),('src/renderer/features/bots/api.ts','26-35'),('src/main/core/applications/task-capability-launcher.ts','344')]
o['sourceAttribution']=[{'path':p,'lines':lines,'sha256':dig(S/p)}for p,lines in source_files]
p=(S/source_files[0][0]).read_text();y=(S/source_files[2][0]).read_text();a=(S/source_files[3][0]).read_text()
check('legitimateBlockedReturnContract',"if(evaluated.checks.some(c=>c.state!=='verified')||!evaluated.proof?.ready||!evaluated.lead||!evaluated.cwd)return this.status(scope);" in p and 'action.run(()=>rpc.botWorks.startPlanning(origin),()=>void readiness.refetch())' in y and 'setBusy(true);setError(null)' in a and 'done?.(value);await client.invalidateQueries' in a)
# Explicitly close observer SQLite connection before post-holder check.
with contextlib.closing(sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True)) as c:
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
 sig={x:signature(x) for x in names};delta={x for x in names if sig[x]!=seed['allTables'][x]};allowed=sets['startup']|sets['ordinary'];protected=[x for x in names if x not in allowed]
 check('all170ProtectedTables',delta<=allowed and all(sig[x]==seed['allTables'][x] for x in protected))
 o['all170Tables']={'changed':sorted(delta),'unexplained':sorted(delta-allowed),'protectedCount':len(protected),'protectedSignaturesSHA256':h(compact({x:sig[x]for x in protected}).encode()),'changedCountsAndSHA':{x:{'seed':seed['allTables'][x],'actual':sig[x]}for x in sorted(delta)}}
 zeroTables=('app_secrets','bot_native_profile_probes','bot_work_runs','bot_plan_revisions','bot_plan_nodes','bot_work_actor_bindings','bot_admissions','bot_budget_operations','bot_execution_attempts','bot_launch_preparations','bot_actual_results','agent_directory_queue','agent_delegations','agent_delegation_attempts','bot_group_question_admissions','agent_pending_cleanup','agent_requests')
 zero={z:n(z) for z in zeroTables};check('zeroFormalBotOrSecretsOrUnresolvedRequest',all(z==0 for z in zero.values()));o['zeroFacts']=zero;o['onePublicLocalProfileNoStoredSecret']=provider
 for z in ('bot_works','bot_requirement_revisions','bot_work_events','bot_work_confirmations','projects','project_dirs','ai_providers','ai_profiles','ai_run_configs'):
  check('original:'+z,sig[z]==seed['allTables'][z])
 work=q('SELECT id,project_id,team_id,entry_kind,origin_id,state,current_revision_id,confirmation_id FROM bot_works')
 check('sameOriginalIndependentDraftNoTaskRunApproval',len(work)==1 and work[0]['id']==seed['independent']['work']['id'] and work[0]['state']=='draft' and work[0]['confirmation_id'] is None)
 o['independentWorkOriginalRows']=work
 tasks=q('SELECT id,project_id,dir_id,cwd,ai_profile_id,title FROM tasks ORDER BY created_at')
 check('onlyTwoExactOrdinaryTasks',len(tasks)==2 and {x['id']for x in tasks}==taskIds and all(x['project_id']==seed['ordinary']['projectId'] and x['dir_id']==seed['ordinary']['directoryId'] and x['cwd']==seed['ordinary']['path'] and x['ai_profile_id'] in (None,seed['profile']['id']) for x in tasks))
 agent=q('SELECT task_id,parent_task_id,selection_json FROM agent_tasks')
 check('twoOrdinarySelectionsOriginal',len(agent)==2 and {x['task_id']for x in agent}==taskIds and all(x['parent_task_id'] is None and json.loads(x['selection_json'])['profileId']==seed['profile']['id'] and json.loads(x['selection_json'])['driverId']=='codex-app-server' and json.loads(x['selection_json'])['tier']=='ask' for x in agent))
 turns=q('SELECT turn_id,task_id,run_id,client_input_id,source_kind,status,native_turn_id,accepted_at,started_at,ended_at,error_code,input_ref FROM agent_turns')
 runs=q('SELECT run_id,task_id,project_id,pid,process_started_at,state,started_at,ended_at,binding_id,generation,driver_id,owner_pid,owner_started_at,owner_instance_id FROM capability_runs')
 procs=q('SELECT process_id,run_id,kind,pid,process_started_at,state,attached_at,ended_at FROM capability_run_processes')
 bindings=q('SELECT binding_id,task_id,driver_id,profile_id,native_id,native_confirmed_at,cwd_identity FROM agent_bindings')
 items=q('SELECT item_id,task_id,turn_id,run_id,type,revision,terminal_state,payload_ref FROM agent_items')
 check('oneOriginalTurnRunBindingEach',len(turns)==len(runs)==len(bindings)==2 and {x['turn_id']for x in turns}==turnIds and {x['run_id']for x in runs}==runIds and {x['task_id']for x in bindings}==taskIds)
 check('onlyOriginalHistoryScopes',all(x['task_id'] in taskIds and x['turn_id'] in turnIds|{None} and x['run_id'] in runIds|{None} for x in items))
 check('allFourPersistedProcessIdentitiesOriginal',len(procs)==4 and {(x['process_id'],x['run_id'],x['kind'],x['pid'],x['process_started_at'])for x in procs}=={(x['process_id'],x['run_id'],x['kind'],x['pid'],x['process_started_at'])for x in live['actualProcesses']})
 check('allRunsAndProcessesNormallyEnded',all(x['ended_at'] and x['state']=='stopped' for x in runs) and all(x['ended_at'] and x['state']!='active' for x in procs))
 check('allOriginalTurnsCompleted',all(x['status']=='completed' and x['ended_at'] and x['error_code'] is None for x in turns))
 check('exactTwoTerminalAssistantMessages',sum(1 for x in items if x['type']=='assistant_message')==2)
 after=[]
 for side,org in original.items():
  v=[x for x in turns if x['task_id']==org['taskId']];assert len(v)==1;v=v[0]
  ih=h(json.loads(v.pop('input_ref'))['text'].encode());old=org['actualTurn'];rr=[x for x in runs if x['task_id']==org['taskId']];assert len(rr)==1;rr=rr[0]
  bb=[x for x in bindings if x['task_id']==org['taskId']];assert len(bb)==1;bb=bb[0];liveBind=[x for x in live['bindings'] if x['task_id']==org['taskId']][0]
  check('originalIdentity:'+side,all(v[k]==old[k] for k in ('turn_id','task_id','run_id','client_input_id','source_kind','native_turn_id','started_at')) and ih==t['actions'][side]['promptSHA'] and rr['run_id']==org['actualRunId']==v['run_id'] and rr['owner_pid']==app and rr['owner_started_at']==appBirth and bb['binding_id']==rr['binding_id']==liveBind['binding_id'] and bb['native_id']==liveBind['native_id'] and bb['profile_id']==seed['profile']['id'] and bb['cwd_identity']==seed['ordinary']['path'])
  messages=[x for x in items if x['task_id']==org['taskId'] and x['type']=='assistant_message'];assert len(messages)==1
  msg=messages[0];body=json.loads(msg['payload_ref'])
  check('exactOriginalResult:'+side,msg['turn_id']==v['turn_id'] and msg['run_id']==rr['run_id'] and msg['terminal_state']=='completed' and body.get('text')==f'A051_ORDINARY_{side}_DONE')
  safeMsg={k:msg[k]for k in ('item_id','task_id','turn_id','run_id','type','revision','terminal_state')};safeMsg['exactFixedText']=body.get('text')
  after.append({'side':side,'originalInputSHA256':ih,'originalTurn':v,'originalRun':rr,'originalNativeSession':bb,'originalAssistantResult':safeMsg,'physicalProcessRows':[p for p in procs if p['run_id']==rr['run_id']]})
 check('originalOEndedBeforeQ',after[0]['originalTurn']['ended_at']<after[1]['originalTurn']['ended_at'])
 o['closedOriginals']=after
 bridgeRows=q('SELECT run_id,bridge_id,evidence_json,evidence_hash,observed_at FROM capability_bridge_observations');bproof=[]
 for row in bridgeRows:
  e=json.loads(row['evidence_json']);pp=[p for p in procs if p['process_id']==row['bridge_id']]
  valid=len(pp)==1 and row['run_id'] in runIds and pp[0]['run_id']==row['run_id']==e.get('runId') and pp[0]['kind']=='bridge' and pp[0]['pid']==e.get('pid') and pp[0]['process_started_at']==e.get('startedAt') and row['bridge_id']==e.get('bridgeId') and row['observed_at']==e.get('observedAt') and e.get('source')=='kernel-peer' and h(json.dumps(e,ensure_ascii=False,separators=(',',':'),sort_keys=True).encode())==row['evidence_hash']
  bproof.append({'runId':row['run_id'],'bridgeId':row['bridge_id'],'evidenceHash':row['evidence_hash'],'kernelBirth':{'pid':e.get('pid'),'startedAt':e.get('startedAt')},'exactOriginalBridge':valid})
 check('exactTwoRealBridgeObservations',len(bproof)==2 and {x['runId']for x in bproof}==runIds and all(x['exactOriginalBridge']for x in bproof));o['bridgeObservations']=bproof
 leases=q('SELECT lease_id,resource_id,owner_kind,owner_id,host_instance_id,pid,process_started_at,state,ended_at FROM capability_resource_leases')
 rel=q('''SELECT lr.lease_id,lr.resource_id,lr.content_hash,lr.generation,l.owner_kind,l.owner_id,l.host_instance_id,l.state AS lease_state,l.ended_at,r.content_hash AS current_content_hash,r.generation AS current_generation FROM capability_lease_resources lr JOIN capability_resource_leases l ON l.lease_id=lr.lease_id JOIN capability_resources r ON r.resource_id=lr.resource_id ORDER BY lr.lease_id,lr.resource_id''')
 check('exactEightRunLeaseResourceRelations',len(rel)==n('capability_lease_resources')==8 and {x['owner_id']for x in rel}==runIds and all(x['owner_kind']=='run' and x['host_instance_id']==next(rr['owner_instance_id']for rr in runs if rr['run_id']==x['owner_id']) and x['content_hash']==x['current_content_hash'] and x['generation']==x['current_generation'] for x in rel))
 check('allFortyLeasesReleased',len(leases)==40 and all(x['state']=='released' and x['ended_at'] for x in leases) and len([x for x in leases if x['owner_kind']=='run'])==2)
 o['leaseRelations']=rel;o['resourceLeaseSummary']={'all':len(leases),'ownRun':[x for x in leases if x['owner_kind']=='run'],'startupOriginal':38}
 bind={x['run_id']:x['binding_id']for x in runs}
 exp={(kind,owner,rr['resource_id']):(rr['content_hash'],rr['generation'])for rid,bid in bind.items() for kind,owner in (('run',rid),('binding',bid))for rr in rel if rr['owner_id']==rid}
 refs=q('''SELECT ref.owner_kind,ref.owner_id,ref.resource_kind,ref.resource_id,ref.hold_reason,res.kind,res.content_hash,res.generation FROM agent_resource_refs ref JOIN capability_resources res ON ref.resource_id=res.resource_id ORDER BY ref.owner_kind,ref.owner_id,ref.resource_id''')
 refact={};allRef=True
 for v in refs:
  k=(v['owner_kind'],v['owner_id'],v['resource_id']);p=json.loads(v['hold_reason'])
  allRef=allRef and k in exp and v['kind']==v['resource_kind'] and (p['contentHash'],p['generation'])==exp[k]==(v['content_hash'],v['generation'])
  refact[k]=(v['content_hash'],v['generation'])
 check('exact16OriginalRunBindingResourceReferences',len(refs)==n('agent_resource_refs')==16 and allRef and refact==exp)
 o['ownedAgentResourceRefs']=refs
 binds=set(bind.values())
 for tab,col,allowedValues in [('agent_events','task_id',taskIds),('agent_turn_changes','task_id',taskIds),('agent_intents','task_id',taskIds),('agent_capability_sessions','binding_id',binds),('capability_run_activities','run_id',runIds),('capability_run_preparations','run_id',runIds),('capability_run_restrictions','run_id',runIds)]:
  cols={x['name']for x in q('PRAGMA table_info('+tab+')')}
  if col not in cols:check('scope:'+tab,n(tab)==0);continue
  rr=q('SELECT DISTINCT '+col+' AS id FROM '+tab);check('scope:'+tab,all(x['id'] in allowedValues for x in rr))
 probes=q('SELECT driver_id,binary_path,realpath,version,state FROM agent_driver_probes')
 check('ordinaryDriverProbeScope',all(x['driver_id']=='codex-app-server' and x['version']=='0.173.0' and x['binary_path']=='/Users/liubu/.local/bin/codex' for x in probes))
 o['ordinaryDriverProbes']=probes
 check('allNativeActivitiesEnded',c.execute("SELECT count(*) FROM capability_run_activities WHERE ended_at IS NULL").fetchone()[0]==0)
 check('noOpenOrUnknownTurns',c.execute("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')").fetchone()[0]==0)
 check('integrityFK',q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and not q('PRAGMA foreign_key_check'))
# Separate physical original files. No home, keys, raw native or unrelated file access.
files=[]
for f in seed['files']:
 p=pathlib.Path(f['path']);assert p.parent==D/'ordinary'
 a=fact(p);files.append({'path':str(p.relative_to(D)),'originalSHA256':f['sha256'],'actual':a,'unchanged':a['sha256']==f['sha256'] and (a['dev'],a['ino'],a['bytes'])==(f['physical']['dev'],f['physical']['ino'],int(f['physical']['bytes']))})
f=seed['independent']['originalFile'];p=pathlib.Path(f['path']);assert p.parent==D/'independent';a=fact(p)
files.append({'path':str(p.relative_to(D)),'originalSHA256':f['sha'],'actual':a,'unchanged':a['sha256']==f['sha'] and (a['dev'],a['ino'],a['bytes'])==(f['physical']['dev'],f['physical']['ino'],int(f['physical']['bytes']))})
check('allThreeOriginalPhysicalFilesUnchanged',all(x['unchanged']for x in files));o['originalPhysicalFiles']=files
assert len(b['originalUserDataFiles'])==138;changed=[]
for f in b['originalUserDataFiles']:
 p=U/f['path'];assert U in p.resolve().parents and p not in [db]+sidecars
 a=fact(p)
 if not all(a[k]==f[k] for k in ('sha256','dev','ino','bytes')):changed.append(f['path'])
check('all138OriginalDataFilesUnchanged',not changed);o['prelisted138OriginalFiles']={'count':138,'changed':changed}
post=fact(db);holder1=holder()
check('databaseImmutableNoSidecars',post==pre and not any(x.exists() for x in sidecars));check('exactClosedHolderAbsent',holder1==empty)
o['afterDB']=post;o['afterHolder']=holder1;o['checks']=checks;o['allIndependentAuditAssertionsPass']=all(checks.values());o['realAppEComplete']=o['allIndependentAuditAssertionsPass']
white=[E/'actual-seed.json',E/'independent-closed-E-seed.json',E/'DEV87-source-manifest.json',E/'worker-closed.json',E/'text-only-preflight.json',D/'driver/static-plan.json',D/'driver/cdp-preflight.json',D/'driver/audit-a051.py',D/'driver/run-a051-e.mjs',R/'root-result.json',R/'local-fixed-trace.json']+[R/f for f in ('ordinary-O-active.png','ordinary-Q-active.png','bot-independent-preparation-before.png','bot-independent-real-blocker-overlap.png','ordinary-O-completed-original.png','ordinary-Q-completed-original.png')]
o['safeE3EvidenceWhitelist']=[{'path':str(x.relative_to(D)),'sha256':dig(x)} for x in white]
p=A/'green-E3-independent-readonly.json';assert not p.exists();p.write_text(json.dumps(o,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'output':str(p),'sha256':dig(p),'independentAuditPass':o['allIndependentAuditAssertionsPass'],'failedChecks':[k for k,v in checks.items() if not v],'heldOverlapMs':heldLowerMs,'originals':[(x['side'],x['originalTurn']['status'],x['originalAssistantResult']['exactFixedText'],x['originalRun']['state'])for x in o['closedOriginals']],'protectedTables':len(protected),'all3Physical':checks['allThreeOriginalPhysicalFilesUnchanged'],'all138':checks['all138OriginalDataFilesUnchanged'],'dbImmutable':checks['databaseImmutableNoSidecars'],'holderAbsent':checks['exactClosedHolderAbsent']},ensure_ascii=False))
