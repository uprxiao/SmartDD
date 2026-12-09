"""Independent evidence-only, immutable SQLite read of the explicitly closed C2 root.
No App/native/endpoint startup, no business write/cancel/resume/retry, never re-open this pending task.
"""
from pathlib import Path
import collections,hashlib,json,sqlite3,subprocess,sys
from a001_run_plan_contract import verify_application_plan
P=Path('/private/tmp/willyou-a001-dev87.vhaQHq');assert len(sys.argv)==2 and Path(sys.argv[1])==P and P.resolve()==P
U=P/'userData';DB=U/'smartdd.db';E=P/'evidence';O=P/'actual-continuation2';R=Path('/private/tmp/willyou-bot-development.g3HVpS')
sha=lambda b:hashlib.sha256(b).hexdigest();dig=lambda f:hashlib.file_digest(f.open('rb'),'sha256').hexdigest();load=lambda f:json.loads(f.read_text())
j=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
locks={E/'independent-E3-completed-baseline.json':'070ce2f33a328b048db827454614a4a4624cb7ef87a7523d6c8394132299f967',E/'continuation-original-rows.json':'1e7ed792c2eb485d2a915ee8d0797700afa891a1e31f69ace7f21dc4da0451e7',E/'independent-C1-closed-no-input.json':'cc912871e74ea3d31695ea1726b2819d23bd5f2b3656d3dbd45351ae6397529e',E/'continuation2-final-static-preflight.json':'547a82350bc6159327d510b242979d26b3641532b049b899f82ad7e2cefa004d',O/'root-result.json':'402e701396be32c9f86c7502820182a526abc8052b48c9a163914dff21dc9380',O/'a001-ui-result.json':'882464ef9c79be0c8fffbb41c6c5594f905ed682bc8c878d435d856c749f334a',O/'startup-anchor.json':'a7590fc0f9943c684f255cc3a62bec6be736a5875c46b5c8712297bb7ee05eac',O/'a001-fixed-transport.json':'77633fb065e153df186b59c2d3a9fe44f0f85d982c6beeaab83ab30a9d7defd8',P/'driver/a001-safe-acceptance-plan.json':'582703dcf00c43ccb8c36c9952c030636dc47996a330f4be95cbb1c92e32476c',R/'DEV87-source-manifest.json':'581abaa461b219bffcc139e7cf57ae3e64af7bf68a4488c67a5e43ab13c6eb95'}
assert all(f.resolve()==f and dig(f)==h for f,h in locks.items())
old=load(E/'independent-E3-completed-baseline.json');c1=load(E/'independent-C1-closed-no-input.json');refs=load(E/'continuation-original-rows.json');rawc1=c1['rawCurrentScopeTables'];seed=load(E/'independent-closed-seed.json');root=load(O/'root-result.json');ui=load(O/'a001-ui-result.json');anchor=load(O/'startup-anchor.json');tr=load(O/'a001-fixed-transport.json');plan=load(P/'driver/a001-safe-acceptance-plan.json')
a='a56aa40d-89cd-4d4e-b7db-02e468775d43';b='87e9e18f-f73a-4d71-b619-e8464dd82e97';rid='0d8dcd26-cad1-48d7-a0e8-80556eb8f290';tid='0abedc9a-0cb5-43cc-bbb3-6a771f53c289';uid='in-ce9573cb6ba149abb4284fff58131484';pid=89580;birth='darwin-proc-v1:1796757771:564967'
def same_fields(x,y,fields):
 assert {k:v for k,v in x.items() if k not in fields}=={k:v for k,v in y.items() if k not in fields}
assert root['owner']['pid']==pid and root['owner']['birth']==birth and root['owner']['main']['data']==str(U) and root['owner']['main']['home']==str(P/'home') and root['owner']['main']['packaged'] is True
assert not root['complete'] and root['normalExit']=={'pid':pid,'code':0,'signal':None} and not root['rendererErrors'] and not root['fallbackCloseNeeded'] and root['postHolder']['code']==1 and root['stoppedAfterFailure']=={'schema':1,'state':'stopped'} and root['portAfter']['exit']==1 and root['attemptedExternalSuppliers']==0
assert root['initializationAnchorSHA']==dig(O/'startup-anchor.json') and root['noOldKeyReissue'] and root['cleanupAfterOriginalFailure']==[{'taskId':a,'stopped':{'stopped':True}}]
assert [(x['name'],x['state']) for x in root['steps']]==[('startup-readonly-exact-scope','observed-pass'),('actual-original-completed-history-no-new-input','observed-pass'),('actual-ordinary-toggle-once','observed-pass'),('actual-only-new-ordinary-two-benign-delegations','observed-fail')]
assert len(root['errors'])==1 and 'line 84, in own_sql_observe' in root['errors'][0] and 'assert len(ev)==1' in root['errors'][0]
assert anchor['ready'] and not anchor['replayClosedC1'] and anchor['all170Compared']==170 and anchor['appIdentity']=={'pid':pid,'birth':birth} and len(anchor['epochs'])==4 and len(anchor['startupLeases'])+len(anchor['runLeases'])==89
assert [s['passed'] for s in ui['steps']]==[True,True,False];assert not ui['passed'] and ui['noNewBaselineAllowed']
assert [x['label'] for x in ui['inputs']]==['open original ordinary task','enable ordinary delegation exactly once','focus ordinary-collaboration','ordinary-collaboration','send ordinary-collaboration']
assert ui['inputs'][3]['textSHA256']==sha(plan['collaborationText'].encode())=='5d45d57301e69d22f4d9452c022cb5c6da1a592182ab0d8d59d172c25f79901f'
assert all(x['result']['ready'] and x['result']['all170Compared']==170 for x in ui['audit'])
assert [x['stage'] for x in ui['audit']]==['before-resume-history','after-resume-history','before-toggle','after-toggle','before-collaboration']
assert tr['closed'] and tr['noBaselineIssuance'] and tr['noExternalOrProxy'] and tr['requests']==[] and tr['modelCatalogueReads']==0 and tr['protocol']['trace']==[] and tr['protocol']['toolCount']==tr['protocol']['newResponseCount']==0 and tr['protocol']['actualReceipts']=={} and tr['protocol']['poisoned'] is None and len(tr['armings'])==1 and tr['armings'][0]['taskId']==a
for k in ('originalRootResultSHA256','originalUIResultSHA256','originalTraceSHA256','originalStartupAnchorSHA256'):
 f={'originalRootResultSHA256':'root-result.json','originalUIResultSHA256':'a001-ui-result.json','originalTraceSHA256':'a001-fixed-transport.json','originalStartupAnchorSHA256':'startup-anchor.json'}[k];assert dig(P/'actual-e'/f)==old[k]
for path,h in old['originalScreenshots'].items():assert dig(P/'actual-e'/path)==h
assert dig(P/'actual-continuation/root-result.json')==c1['rootResultSHA256']
# Independent, exact known process identity and all files in the explicitly isolated root.
helper=E/'willyou-process-identity';assert dig(helper)=='5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080'
def observe(args):
 v=subprocess.run([str(helper),*args],capture_output=True,text=True,timeout=4);assert v.returncode==0 and not v.stderr;return json.loads(v.stdout)
appStop=observe([str(pid)]);appGroup=observe(['--owned-process-group',str(pid),birth]);assert appStop=={'schema':1,'state':'stopped'} and appGroup=={'schema':5,'state':'stopped','rootPid':pid,'rootStartedAt':birth,'processes':[]}
for x in old['normalPhysicalStop']:assert observe([str(x['pid'])])=={'schema':1,'state':'stopped'}
assert observe([str(c1['owner']['pid'])])=={'schema':1,'state':'stopped'}
known={'willyou-mail-work-assistant','willyou-browser-browser','willyou-browser-reproduce-bug','willyou-project-db-diagnostics','willyou-remote-password-ssh'};files=[];links={}
for rt in (U,P/'home',P/'tmp',P/'project-a',P/'project-b'):
 for f in rt.rglob('*'):
  if f.is_symlink():assert f.parent==U/'.claude/skills' and f.name in known and f.resolve()==U/'.agents/skills'/f.name and f.resolve().is_dir();links[str(f.relative_to(P))]=str(f.resolve().relative_to(P));continue
  assert f.resolve()==f
  if f.is_file():assert f.stat().st_nlink==1 and f.name not in ('auth.json','credentials.json','.env','id_rsa','id_ed25519');files.append(f)
assert links==old['knownPrivateLinks']
for i in range(0,len(files),64):
 v=subprocess.run(['/usr/sbin/lsof','-n','-Fn','--',*map(str,files[i:i+64])],capture_output=True,text=True,timeout=10);assert v.returncode==1 and not v.stdout and not v.stderr
ports={}
for port in (3425,51240,51244):
 v=subprocess.run(['/usr/sbin/lsof','-nP','-iTCP:'+str(port),'-sTCP:LISTEN'],capture_output=True,text=True,timeout=5);assert v.returncode==1 and not v.stdout and not v.stderr;ports[str(port)]='vacant'
mutable={'userData/smartdd.db','userData/.database-access.sqlite','userData/.business-host-owner.sqlite'};imm=0
for n,v in seed['allPhysicalFiles'].items():
 f=P/n;assert f.resolve()==f and f.is_file() and f.stat().st_nlink==1 and str(f.stat().st_dev)==v['dev'] and str(f.stat().st_ino)==v['ino']
 if n in mutable:assert not any(Path(str(f)+s).exists() for s in ('-wal','-shm','-journal'))
 else:assert f.stat().st_size==v['bytes'] and dig(f)==v['sha256'];imm+=1
assert imm==134
# Native rollout is one known original private file. Preserve all old bytes exactly.
# New appended record is metadata only; no developer or auth content is examined.
roll=old['exactNativeRollout'];f=Path(roll['path']);assert f.resolve()==f and str(f.stat().st_ino)==roll['inode'] and str(f.stat().st_dev)==roll['dev'];rb=f.read_bytes();lines=rb.splitlines(keepends=True);prefix=b''.join(lines[:14]);assert len(prefix)==26295 and sha(prefix)==roll['sha256'] and len(lines)==15 and len(rb)==27947 and sha(rb)=='cd68f3f4fa2ee175a8be121fecc5e98ae8f91ce80e3917790157bb305044bd41'
append=json.loads(lines[14]);assert append['type']=='event_msg' and append['payload']['type']=='thread_settings_applied' and append['payload']['thread_id']==old['originalBinding']['native_id'] and append['timestamp']=='2026-12-08T19:22:56.520Z'
appendProof={'line':15,'timestamp':append['timestamp'],'type':append['type'],'subtype':append['payload']['type'],'sameNativeId':append['payload']['thread_id'],'rawLineSHA256':sha(lines[14])}
assert set(f.parent.glob('rollout-*.jsonl'))=={f}
before=dig(DB);assert before=='59830a2cf6f4f854cd088019940cf27788045ec7c80bf8ae6c0a3b47ac8295fa' and str(DB.stat().st_ino)==old['actualClosedDB']['ino']==c1['closedDatabase']['ino'] and str(DB.stat().st_dev)==old['actualClosedDB']['dev']
c=sqlite3.connect(DB.as_uri()+'?mode=ro&immutable=1',uri=True);c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');c.execute('BEGIN')
def q(sql,args=()):return [dict(x) for x in c.execute(sql,args)]
norm=lambda v:{'type':'Buffer','data':list(v)} if isinstance(v,bytes) else int(v) if isinstance(v,float) and v.is_integer() else v
def sig(t):
 v=sorted([j({k:norm(v) for k,v in x.items()}) for x in q('SELECT * FROM "'+t+'"')],key=lambda z:z.encode('utf-16be'));return {'count':len(v),'sha256':sha(j(v).encode())}
names=[r['name'] for r in q("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")];assert len(names)==170 and set(names)==set(c1['all170Tables'])==set(anchor['allTables'])
tables={t:sig(t) for t in names}
diff=lambda old:{t:{'before':old[t],'after':tables[t]} for t in names if old[t]!=tables[t]}
d2=diff(anchor['allTables']);d1=diff(c1['all170Tables'])
expected=set('agent_capability_sessions agent_driver_probes agent_events agent_items agent_resource_refs agent_tasks agent_turns ai_tools capability_bridge_observations capability_broker_denials capability_lease_resources capability_resource_leases capability_resource_operations capability_run_processes capability_runs'.split())
assert set(d2)==expected and set(d1)==expected|{'app_settings','business_host_epochs','capability_registry'}
raw={t:q('SELECT * FROM "'+t+'" ORDER BY rowid') for t in rawc1}
for t in raw:
 if t not in ('agent_tasks','ai_tools','app_settings','capability_registry'):
  assert all(x in raw[t] for x in rawc1[t]),t
for t,pk,field in [('ai_tools','id','updated_at'),('app_settings','key','updated_at'),('capability_registry','id','scanned_at')]:
 oldMap={r[pk]:r for r in rawc1[t]};newMap={r[pk]:r for r in raw[t]};assert oldMap.keys()==newMap.keys()
 for k,v in oldMap.items():same_fields(v,newMap[k],{field});assert newMap[k][field]>=v[field]
assert raw['business_host_epochs'][:3]==rawc1['business_host_epochs'] and len(raw['business_host_epochs'])==4 and raw['business_host_epochs'][3]==anchor['epochs'][3] and raw['business_host_epochs'][3]['owner_pid']==pid and raw['business_host_epochs'][3]['owner_started_at']==birth
newLeases=[x for x in raw['capability_resource_leases'] if x not in rawc1['capability_resource_leases']];assert len(raw['capability_resource_leases'])==90 and len(newLeases)==26 and all(x['state']=='released' and x['ended_at'] and x['pid']==pid and x['process_started_at']==birth for x in newLeases)
boot=[x for x in newLeases if x['owner_kind']!='run'];runLease=[x for x in newLeases if x['owner_kind']=='run'];assert len(boot)==25 and len(runLease)==1 and runLease[0]['owner_id']==rid
pattern=collections.Counter((x['resource_id'],x['owner_kind']) for x in boot);exp=collections.Counter({(x['resource_id'],x['owner_kind']):x['count'] for x in refs['priorSameDEV87SecondStartup']['releasedLeasePattern']});assert pattern==exp and len({x['host_instance_id'] for x in boot})==1
assert raw['tasks']==rawc1['tasks'];ap=next(x for x in raw['agent_tasks'] if x['task_id']==a);apold=next(x for x in rawc1['agent_tasks'] if x['task_id']==a);assert len(raw['agent_tasks'])==2 and apold['mode']=='single' and ap['mode']=='multi' and ap['draft_revision']==apold['draft_revision']+1
same_fields(ap,apold,{'mode','draft_revision','updated_at'});assert next(x for x in raw['agent_tasks'] if x['task_id']==b)==next(x for x in rawc1['agent_tasks'] if x['task_id']==b)
assert len(raw['agent_turns'])==2 and old['originalTurn'] in raw['agent_turns'] and raw['agent_bindings']==[old['originalBinding']] and old['originalRun'] in raw['capability_runs'] and old['originalUserItem'] in raw['agent_items'] and old['originalReplyItem'] in raw['agent_items']
nt=next(x for x in raw['agent_turns'] if x['turn_id']==tid);assert nt['task_id']==a and nt['client_input_id']==uid and nt['source_kind']=='user' and nt['status']=='accepted' and json.loads(nt['input_ref'])['text']==plan['collaborationText'] and all(nt[k] is None for k in ('run_id','native_turn_id','started_at','ended_at','error_code'))
nr=next(x for x in raw['capability_runs'] if x['run_id']==rid);assert len(raw['capability_runs'])==2 and nr['task_id']==a and nr['binding_id']==old['originalBinding']['binding_id'] and nr['generation']==2 and nr['owner_pid']==pid and nr['owner_started_at']==birth and nr['state']=='stopped' and nr['revocation_state']=='revoked' and nr['error_code'] is None and nr['ended_at']=='2026-12-08T19:22:57.019Z'
procs=[x for x in raw['capability_run_processes'] if x['run_id']==rid];assert len(raw['capability_run_processes'])==4 and {x['kind']:x['pid'] for x in procs}=={'cli':89831,'bridge':89843} and all(x['state']=='exited' and x['ended_at'] and x['process_started_at'] for x in procs) and nr['pid']==next(x['pid'] for x in procs if x['kind']=='cli')
processStops={str(x['pid']):{'birth':x['process_started_at'],'state':observe([str(x['pid'])]),'kind':x['kind']} for x in procs};assert all(x['state']=={'schema':1,'state':'stopped'} for x in processStops.values())
ops=[x for x in raw['capability_resource_operations'] if x not in rawc1['capability_resource_operations']];assert len(ops)==1 and ops[0]['owner_store_id']==rawc1['capability_resource_operations'][0]['owner_store_id']
planproof=verify_application_plan(ops[0],nr,rawc1['capability_resource_operations'][0]['owner_store_id'],old['applicationRunPlanProof'],{r['resource_id']:r for r in raw['capability_resources']})
assert len(raw['capability_bridge_observations'])==2 and len(raw['agent_capability_sessions'])==3 and len(raw['agent_driver_probes'])==2 and len(raw['agent_resource_refs'])==12 and len(raw['capability_lease_resources'])==8 and raw['capability_run_activities']==rawc1['capability_run_activities'] and raw['agent_turn_changes']==rawc1['agent_turn_changes']
bridge=next(x for x in raw['capability_bridge_observations'] if x['run_id']==rid);bridgeMeta=json.loads(bridge['evidence_json']);assert bridgeMeta['runId']==rid and bridgeMeta['pid']==89843 and bridgeMeta['bridgeId']==next(x['process_id'] for x in procs if x['kind']=='bridge')
den=q('SELECT * FROM capability_broker_denials');assert len(den)==1 and den[0]['run_id']==rid and den[0]['bridge_id']==bridgeMeta['bridgeId'] and den[0]['method']=='tools/list' and den[0]['error_code']=='SCOPE_DENIED'
newitems=[x for x in raw['agent_items'] if x not in rawc1['agent_items']];assert len(newitems)==3 and collections.Counter(x['type'] for x in newitems)=={'user_message':1,'system_notice':2}
item=next(x for x in newitems if x['type']=='user_message');assert item['turn_id']==tid and item['run_id'] is None and item['task_id']==a and json.loads(item['payload_ref'])=={'text':plan['collaborationText'],'sourceKind':'user'}
notices=[]
for x in newitems:
 if x['type']=='system_notice':
  assert x['task_id']==a and x['run_id']==rid and x['turn_id'] is None
  y=json.loads(x['payload_ref']);assert y['code']=='mcpStartup' and y['diagnosticOnly'] is True
  notices.append({'itemId':x['item_id'],'type':x['type'],'status':x['terminal_state'],'createdAt':x['created_at'],'updatedAt':x['updated_at'],'payload':y})
assert {x['payload']['status'] for x in notices}=={'ready','failed'} and len(notices)==2
ne=[x for x in raw['agent_events'] if x not in rawc1['agent_events']];expectedEvents=['delegation.enabled','turn.accepted','item.created','task.user_continued','turn.preparing','run.launch_preflight','run.preparing','run.active','item.created','item.created','binding.context_usage','goal.changed','item.updated','task.user_stopped','item.updated','run.ended','turn.queued'];assert [x['event_type'] for x in ne]==expectedEvents and [x['seq'] for x in ne]==list(range(36,53)) and all(x['task_id']==a for x in ne)
assert json.loads(ne[0]['payload'])=={'enabled':True} and json.loads(ne[1]['payload'])['turnId']==tid and json.loads(ne[1]['payload'])['clientInputId']==uid and json.loads(ne[16]['payload'])=={'turnId':tid}
assert ne[7]['created_at']=='2026-12-08T19:22:56.424Z' and ne[13]['created_at']=='2026-12-08T19:22:56.720Z' and den[0]['observed_at']=='2026-12-08T19:22:56.722Z' and ne[16]['created_at']=='2026-12-08T19:22:57.024Z'
failAt=ui['steps'][-1]['at'];assert failAt=='2026-12-08T19:22:56.500Z' and ne[7]['created_at']<failAt<appendProof['timestamp']<ne[13]['created_at']<den[0]['observed_at']
assert not q("SELECT 1 FROM agent_events WHERE task_id=? AND event_type='run.session_ready' AND json_extract(payload,'$.runId')=?",(a,rid))
assert not q("SELECT 1 FROM agent_turns WHERE task_id=? OR run_id=? OR status IN ('unknown','dispatching','started')",(b,rid))
zero=set(c1['extraZero'])|set(c1['zeroRemainingSafety'])|{'app_secrets','bot_works','bot_work_runs','bot_admissions','bot_work_actor_bindings','application_invocations','agent_requests','agent_pending_cleanup','agent_retained_run_identity','agent_directory_queue','agent_delegations','agent_delegation_attempts'}
assert all(tables[t]['count']==0 for t in zero),{t:tables[t]['count'] for t in zero if tables[t]['count']}
assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and not q('PRAGMA foreign_key_check')
c.execute('COMMIT');c.close();assert dig(DB)==before
srcNames=['src/main/core/agent/agent-run-service.ts','src/main/core/agent/drivers/codex-app-server.ts','src/main/core/agent/agent-store.ts','src/main/core/agent/agent-task-service.ts']
srcHashes=['af6f72412aba6584ebe0829d8786b1649ae14bb3f7952f941089ec6d33107f72','910d5050e16242afe0e335de4f41497c11732599d1be0c4b54a6deae64e403dd','873622423f18a44fd6a75210efcf86a442f150897190015471e6cb2eb9a83805','6cd47d7899ac5723a2adb3731a9020c5fd3d5668f35a3f2332e69d213183ae64']
assert all(dig(R/'DEV87-source'/n)==h for n,h in zip(srcNames,srcHashes))
eventMeta=[]
for x in ne:
 y=json.loads(x['payload']);safe={k:v for k,v in y.items() if k in ('enabled','turnId','clientInputId','sourceKind','runId','bindingId','driverId','pid','processStartedAt','generation','nativeId','status','state','retiredRequests','errorCode') and isinstance(v,(bool,str,int,type(None)))}
 eventMeta.append({'seq':x['seq'],'at':x['created_at'],'type':x['event_type'],'itemId':x['item_id'],'rawPayloadSHA256':sha(x['payload'].encode()),'businessIdentityMetadata':safe})
res={'root':str(P),'readOnlyImmutableDatabase':True,'databaseBeforeAfterSHA256':before,'databaseInode':str(DB.stat().st_ino),'databaseDev':str(DB.stat().st_dev),'priorC1ClosedSHA256':c1['closedDatabase']['sha256'],'originalE3EvidenceAndC1Preserved':True,'rootEvidenceSHA256':{str(f.relative_to(P)):dig(f) for f in O.iterdir() if f.is_file()},'original134FilesExact':imm,'physicalFilesCheckedWithZeroHolders':len(files),'privateKnownLinks':links,'ports':ports,'owner':{'pid':pid,'birth':birth,'independentObservation':appStop,'group':appGroup,'normalExit':root['normalExit']},'newProcessStops':processStops,'originalNativeHistory':{'originalPath':roll['path'],'original14LineBytes':len(prefix),'originalPrefixSHA256':sha(prefix),'sameOriginalInode':roll['inode'],'current15LineBytes':len(rb),'currentSHA256':sha(rb),'onlyAppendedRecord':appendProof,'noNewNativeUserOrAssistantOrToolItem':True},'startupAnchorAndFiveReadOnlyStagesExact':True,'all170Tables':tables,'deltaFromC1':d1,'deltaFromActualC2Startup':d2,'unchangedOriginalRowsExceptExplicitToggleAndNormalMetadata':True,'currentParent':{'taskId':a,'mode':ap['mode'],'originalCompletedTurnId':old['originalTurn']['turn_id'],'newTurn':{k:v for k,v in nt.items() if k!='input_ref'},'newTurnInputSHA256':sha(plan['collaborationText'].encode()),'controlTaskExact':b,'run':nr,'nativeProcessRows':procs,'bridgeObservation':{k:v for k,v in bridge.items() if k!='evidence_json'},'newRunPlanMetadataProof':planproof,'newRunLease':runLease[0],'navigationAndToggleActualPassed':True},'newTimeline':eventMeta,'diagnosticMcpNotices':notices,'brokerDeniedListMetadata':{k:v for k,v in den[0].items() if 'json' not in k},'transport':{'attemptedExternalSuppliers':root['attemptedExternalSuppliers'],'newRequests':len(tr['requests']),'newResponses':tr['protocol']['newResponseCount'],'toolsIssued':tr['protocol']['toolCount'],'childReceipts':len(tr['protocol']['actualReceipts']),'closed':tr['closed']},'zeroRemainingSafety':{t:tables[t]['count'] for t in sorted(zero)},'sourceContinuity':dict(zip(srcNames,srcHashes)),'observerFailureAt':failAt,'actualNativeSettingsAppliedAt':appendProof['timestamp'],'observedReadyReceiptCount':0,'actualUserStopAt':ne[13]['created_at'],'actualMcpListScopeDeniedAfterUserStopAt':den[0]['observed_at'],'causalConclusion':'Test observer asserted session_ready immediately on active process attachment while production open still pending required MCP handshake. Native settings on exact resumed ID later observed, but no full session_ready/no native user turn/no tool emission. Scope denial followed own cleanup stop, not evidence of MCP failure before observer; uninterrupted product startup not verified. New original input remains accepted/queued, not canceled/completed and must not be retried/reopened. A001/B001 remain partial.','acceptedPendingInputPreservedNoReopenNoReissue':True,'databaseIntegrity':'ok','foreignKeyCheck':0,'noAppNativeOrListenerStartedByAudit':True}
out=E/'independent-C2-closed-pending-original-no-reissue.json';assert not out.exists();out.write_text(json.dumps(res,ensure_ascii=False,indent=2)+'\n');print('PASS readonly closed C2',before,'170 tables, C2 delta',len(d2),'C1 delta',len(d1),'0 holders',len(files),'old14lines exact, no native new request; evidence',dig(out))
