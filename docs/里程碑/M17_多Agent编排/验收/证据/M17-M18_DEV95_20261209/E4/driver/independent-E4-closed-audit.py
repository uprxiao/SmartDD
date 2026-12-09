"""Explicitly closed E4 evidence only. Immutable original SQLite reads, no App,
native, endpoint, business write or retry. Only the one owned successful
ordinary read-only targets receipt is interpreted; no system/developer or secret
payload is read into the report."""
from pathlib import Path
import collections,hashlib,json,sqlite3,subprocess,sys
from a001_run_plan_contract import verify_application_plan
from a001_inert_contract import verify_inert_metadata
P=Path('/private/tmp/willyou-a001e4-dev87.6O7F8f');assert len(sys.argv)==2 and Path(sys.argv[1])==P and P.resolve()==P
U=P/'userData';DB=U/'smartdd.db';E=P/'evidence';D=P/'driver';O=P/'actual-e';R=Path('/private/tmp/willyou-bot-development.g3HVpS/DEV87-source')
sha=lambda b:hashlib.sha256(b).hexdigest();dig=lambda f:hashlib.file_digest(f.open('rb'),'sha256').hexdigest();load=lambda f:json.loads(f.read_text());j=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
locks={E/'independent-closed-seed.json':'52405d693828e80a903a0aac6f9db8e6e510b44296f56b1b54b7a77c3a57b437',E/'a001-e4-final-static-preflight.json':'2e8858ce42e26cd436ac66caafee20d0bb3267b080ecb539475e19fcfa533e87',D/'a001-safe-acceptance-plan.json':'ad910a2cf79128dfa04ca1dbb842d3cd0d7f6851e9519f631fa53d6724e51ac1',O/'root-result.json':'181c3ba46873960cdffd680f164cdb2f5f6bdacc83d135df0f24ed676c36d922',O/'startup-anchor.json':'8fdf566814afbe60b4fa5c7428f48b142de88e457261002f3368048183ce75c6',O/'a001-ui-result.json':'4306f18becf6a7218f6abce5d0e5f73feee9e03a4dc18e53071b1742a11ee83b',O/'a001-fixed-transport.json':'642b6a534e1aa21338f29940161d63225bbaa9416ef88f74ae078ce7655e679f',D/'a001-protocol.mjs':'0cfa788e2738d3bc216ebeced1e99560059a23c36d27f0f162a7ba2988b8880a'}
assert all(f.resolve()==f and dig(f)==v for f,v in locks.items())
s=load(E/'actual-result.json');seed=load(E/'independent-closed-seed.json');plan=load(D/'a001-safe-acceptance-plan.json');rg=load(D/'a001-known-local-startup.json');archive=load(E/'prior-archived-only-proof.json');assert dig(E/'prior-archived-only-proof.json')==plan['priorArchivedProofSHA256'];assert seed['actualResultSHA']==dig(E/'actual-result.json')
root=load(O/'root-result.json');ui=load(O/'a001-ui-result.json');anchor=load(O/'startup-anchor.json');tr=load(O/'a001-fixed-transport.json')
pid=7547;birth='darwin-proc-v1:1796758848:273167';a='219add62-5145-4120-84db-8e7bfbdaa127';b='fe0c9995-aa87-4409-86a4-bff739386e9e';rid='722255ae-3e77-492f-8c97-d9de5291b996';tid='cda72d53-6c3c-406e-97d8-f4cf00cd3ae7';call='call_88f66b62-a3d1-40ac-b4ec-b94c315fc2fc';bid='45787400-ab42-4346-8ee4-911176078427';profile='92b64c18-c064-4a37-9b5e-c57af624c3f6';provider='e0c94a39-c3a3-4049-bc98-4dc55387dc84';native='01a2572c-682b-76d1-9812-43c72a95a3d8';nt='01a2572c-6a57-78d2-816e-32a2665f6420';uid='in-435034968ec54bb99be13daadd7773a4';ns='wy_d605ec16ce07ca65'
assert plan['ordinaryA']['taskId']==a and plan['independentControlB']['taskId']==b
assert root['owner']['pid']==pid and root['owner']['birth']==birth and root['owner']['main']['data']==str(U) and root['owner']['main']['home']==str(P/'home') and root['owner']['main']['packaged'] and root['normalExit']=={'pid':pid,'code':0,'signal':None} and not root['complete'] and not root['rendererErrors'] and not root['fallbackCloseNeeded'] and root['stoppedAfterFailure']=={'schema':1,'state':'stopped'} and root['postHolder']['code']==1 and root['portAfter']['exit']==1 and root['attemptedExternalSuppliers']==0 and root['cleanupAfterOriginalFailure']==[]
assert [(x['name'],x['state'])for x in root['steps']]==[('startup-readonly-exact-scope','observed-pass'),('actual-global-legacy-navigation','observed-pass'),('actual-ordinary-toggle-once','observed-pass'),('actual-only-new-ordinary-two-benign-delegations','observed-fail')]
assert root['initializationAnchorSHA']==dig(O/'startup-anchor.json') and anchor['ready'] and anchor['all170Compared']==170 and anchor['appIdentity']=={'pid':pid,'birth':birth} and not anchor['turns'] and not anchor['runs'] and len(anchor['epochs'])==2 and len(anchor['startupLeases'])==38
assert [x['passed'] for x in ui['steps']]==[True,True,False] and ui['steps'][-1]['error']=='Fixed transport stopped: unverified-tool-output-json' and not ui['passed']
assert [x['stage']for x in ui['audit']]==['before-navigation','after-navigation','before-toggle','after-toggle','before-collaboration'] and all(x['result']['ready'] for x in ui['audit'])
assert [x['label']for x in ui['inputs']]==['open actual global Bots','open actual Team templates','open original global Settings','open original Agents settings','open original Applications','open original Skills directory','return to original ordinary workspace','open original ordinary task','enable ordinary delegation exactly once','focus ordinary-collaboration','ordinary-collaboration','send ordinary-collaboration']
assert [x['textSHA256'] for x in ui['inputs'] if x['type']=='one-real-cdp-insert']==[plan['collaborationTextSHA256']]
assert tr['closed'] and tr['noBaselineIssuance'] and tr['noExternalOrProxy'] and tr['rejected']=='unverified-tool-output-json' and tr['protocol']['poisoned']==tr['rejected'] and tr['modelCatalogueReads']==0 and len(tr['armings'])==len(tr['requests'])==len(tr['protocol']['trace'])==tr['protocol']['toolCount']==1 and not tr['protocol']['actualReceipts'] and not tr['protocol']['childDone'] and not tr['protocol']['notified']
trace=tr['requests'][0];assert trace['stage']=='targets' and trace['tool']=='wy_targets' and trace['callId']==call and trace['completed'] and trace['actual']=={'turnId':tid,'runId':rid,'clientInputId':uid}
helper=E/'willyou-process-identity';assert dig(helper)=='5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080'
def observe(args):
 v=subprocess.run([str(helper),*args],capture_output=True,text=True,timeout=4);assert v.returncode==0 and not v.stderr;return json.loads(v.stdout)
appStop=observe([str(pid)]);appGroup=observe(['--owned-process-group',str(pid),birth]);assert appStop=={'schema':1,'state':'stopped'} and appGroup=={'schema':5,'state':'stopped','rootPid':pid,'rootStartedAt':birth,'processes':[]}
known={v['name'] for v in rg['builtinMetadata']};files=[];links={}
for rt in (U,P/'home',P/'tmp',P/'project-a',P/'project-b'):
 for f in rt.rglob('*'):
  if f.is_symlink():
   assert f.parent==U/'.claude/skills' and f.name in known and f.resolve()==U/'.agents/skills'/f.name and f.resolve().is_dir();links[str(f.relative_to(P))]=str(f.resolve().relative_to(P));continue
  assert f.resolve()==f
  if f.is_file():assert f.stat().st_nlink==1 and f.name not in ('auth.json','credentials.json','.env','id_rsa','id_ed25519');files.append(f)
assert len(links)==5
for i in range(0,len(files),64):
 v=subprocess.run(['/usr/sbin/lsof','-n','-Fn','--',*map(str,files[i:i+64])],capture_output=True,text=True,timeout=10);assert v.returncode==1 and not v.stdout and not v.stderr
ports={}
for port in (3425,57262,57266):
 v=subprocess.run(['/usr/sbin/lsof','-nP','-iTCP:'+str(port),'-sTCP:LISTEN'],capture_output=True,text=True,timeout=5);assert v.returncode==1 and not v.stdout and not v.stderr;ports[str(port)]='vacant'
mutable={'userData/smartdd.db','userData/.database-access.sqlite','userData/.business-host-owner.sqlite'};imm=0
for path,v in seed['allPhysicalFiles'].items():
 f=P/path;assert f.resolve()==f and f.is_file() and f.stat().st_nlink==1 and str(f.stat().st_dev)==v['dev'] and str(f.stat().st_ino)==v['ino']
 if path in mutable:assert not any(Path(str(f)+s).exists() for s in ('-wal','-shm','-journal'))
 else:assert f.stat().st_size==v['bytes'] and dig(f)==v['sha256'];imm+=1
assert imm==134
before=dig(DB);assert before=='f45cd9fc5150a69e789f29f1b0577ecf473b1ddd827d05b6629e916ed664fc92' and str(DB.stat().st_ino)==seed['DB']['inode'] and str(DB.stat().st_dev)==seed['DB']['dev']
c=sqlite3.connect(DB.as_uri()+'?mode=ro&immutable=1',uri=True);c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');c.execute('BEGIN')
q=lambda sql,args=():[dict(x)for x in c.execute(sql,args)];table=lambda t:q('SELECT * FROM "'+t+'" ORDER BY rowid')
norm=lambda v:{'type':'Buffer','data':list(v)}if isinstance(v,bytes)else int(v)if isinstance(v,float)and v.is_integer()else v
def sig(t):
 v=sorted([j({k:norm(v)for k,v in r.items()})for r in table(t)],key=lambda x:x.encode('utf-16be'));return {'count':len(v),'sha256':sha(j(v).encode())}
names=[r['name']for r in q("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")];assert len(names)==170 and set(names)==set(seed['all170Tables'])==set(anchor['allTables'])
tables={t:sig(t) for t in names}
def diff(old):return {t:{'before':old[t],'after':tables[t]}for t in names if old[t]!=tables[t]}
d=diff(anchor['allTables']);ds=diff(seed['all170Tables'])
expected=set('agent_bindings agent_capability_sessions agent_driver_probes agent_events agent_items agent_resource_refs agent_tasks agent_turn_changes agent_turns ai_tools capability_bridge_observations capability_lease_resources capability_registry capability_resource_leases capability_resource_operations capability_run_activities capability_run_processes capability_runs'.split())
assert set(d)==expected
ordinary={'agent_turns','agent_bindings','agent_items','capability_runs','capability_run_processes'};assert {t for t in seed['zero40Safety'] if tables[t]['count']}==ordinary and {t:tables[t]['count']for t in ordinary}=={'agent_turns':1,'agent_bindings':1,'agent_items':6,'capability_runs':1,'capability_run_processes':2}
zero={t:tables[t]['count'] for t in seed['zero40Safety'] if t not in ordinary};assert len(zero)==35 and not any(zero.values())
assert tables['capability_broker_denials']['count']==tables['agent_commit_provenance']['count']==tables['agent_retained_run_identity']['count']==0
assert table('tasks')==s['rawBusiness']['tasks']==anchor['tasks']
def eq_except(x,y,fields):assert {k:v for k,v in x.items()if k not in fields}=={k:v for k,v in y.items()if k not in fields}
ags=table('agent_tasks');assert len(ags)==2 and next(x for x in ags if x['task_id']==b)==next(x for x in s['rawBusiness']['agent_tasks']if x['task_id']==b)
pa=next(x for x in ags if x['task_id']==a);p0=next(x for x in s['rawBusiness']['agent_tasks']if x['task_id']==a);eq_except(pa,p0,{'mode','draft_json','draft_revision','updated_at'});assert pa['mode']=='multi' and p0['mode']=='single' and pa['draft_revision']==p0['draft_revision']+1 and json.loads(p0['draft_json'])=={} and json.loads(pa['draft_json'])=={'text':'','attachments':[]}
tool0={x['id']:x for x in anchor['toolsRaw']};tool={x['id']:x for x in table('ai_tools')};assert tool0.keys()==tool.keys()
for k,x in tool0.items():eq_except(x,tool[k],{'updated_at'});assert tool[k]['updated_at']>=x['updated_at']
reg0={x['id']:x for x in anchor['registry']};registry=table('capability_registry');reg={x['id']:x for x in registry};assert len(reg0)==28 and len(reg)==33 and reg0.keys()<=reg.keys()
for k,x in reg0.items():eq_except(x,reg[k],{'scanned_at'});assert reg[k]['scanned_at']>=x['scanned_at']
builtins={v['relativeSourcePath']:v for v in rg['builtinMetadata']};added=[]
for k,x in reg.items():
 if k in reg0:continue
 path=Path(x['source_path']);assert path.is_relative_to(P) and path.resolve()==path and path.is_file() and x['managed']==0 and x['auto_approve']==0 and x['present']==1;rel=str(path.relative_to(P));assert rel in builtins
 z={**{k:v for k,v in x.items()if k not in ('id','source_path','discovered_at','scanned_at')},'relativeSourcePath':rel,'officialId':None};assert z==builtins[rel];added.append(rel)
assert sorted(added)==sorted(builtins)
turns=table('agent_turns');assert len(turns)==1;t=turns[0];assert t['turn_id']==tid and t['task_id']==a and t['run_id']==rid and t['client_input_id']==uid and t['status']=='failed' and t['native_turn_id']==nt and t['source_kind']=='user' and t['started_at'] and t['ended_at']=='2026-12-08T19:40:58.553Z' and json.loads(t['input_ref'])['text']==plan['collaborationText'] and 'Original private fixed fixture refused' in t['error_code']
bs=table('agent_bindings');assert len(bs)==1;binding=bs[0];assert binding['task_id']==a and binding['binding_id']==bid and binding['profile_id']==profile and binding['native_id']==native and binding['native_confirmed_at']
runs=table('capability_runs');assert len(runs)==1;run=runs[0];assert run['run_id']==rid and run['binding_id']==bid and run['task_id']==a and run['generation']==1 and run['owner_pid']==pid and run['owner_started_at']==birth and run['state']=='stopped' and run['revocation_state']=='revoked' and run['ended_at']
ev=table('agent_events');assert len(ev)==38 and [x for x in ev if x['task_id']==b]==[x for x in s['rawBusiness']['agent_events']if x['task_id']==b]
aev=[x for x in ev if x['task_id']==a];assert [x['seq']for x in aev]==list(range(1,38))
def event(n):
 x=[r for r in aev if r['event_type']==n];assert len(x)==1,n;return x[0]
ready=event('run.session_ready');meta=json.loads(ready['payload']);assert meta['runId']==rid and meta['bindingId']==bid and meta['resumed'] is False and meta['background'] is False and sha(ready['payload'].encode())==trace['nativeReadiness']['sessionReadyPayloadSHA256'] and ready['created_at']==trace['nativeReadiness']['sessionReadyAt']=='2026-12-08T19:40:58.125Z'
assert ready['created_at']<event('turn.dispatching')['created_at']<event('turn.started')['created_at']<trace['at']<t['ended_at']
assert json.loads(event('delegation.enabled')['payload'])=={'enabled':True} and json.loads(event('turn.ended')['payload'])['status']=='failed' and not any(x['event_type']=='task.user_stopped' for x in aev)
proc=table('capability_run_processes');assert len(proc)==2 and {x['kind']:x['pid']for x in proc}=={'cli':7980,'bridge':7986} and all(x['run_id']==rid and x['state']=='exited' and x['ended_at'] and x['process_started_at'] for x in proc)
stops={str(x['pid']):{'kind':x['kind'],'birth':x['process_started_at'],'state':observe([str(x['pid'])])}for x in proc};assert all(v['state']=={'schema':1,'state':'stopped'}for v in stops.values())
activities=table('capability_run_activities');assert len(activities)==3 and all(x['run_id']==rid and x['state']=='finished' and x['ended_at']for x in activities)
leases=table('capability_resource_leases');oldL={x['lease_id']:x for x in anchor['startupLeases']};newL={x['lease_id']:x for x in leases};assert len(newL)==39 and all(newL[k]==v for k,v in oldL.items()) and all(x['state']=='released' and x['ended_at'] for x in leases)
rl=[r for k,r in newL.items()if k not in oldL];assert len(rl)==1 and rl[0]['owner_kind']=='run' and rl[0]['owner_id']==rid and rl[0]['pid']==pid and rl[0]['process_started_at']==birth
ops=table('capability_resource_operations');oldO={x['operation_id']:x for x in anchor['startupOperations']};newO={x['operation_id']:x for x in ops};assert len(ops)==24 and all(newO[k]==v for k,v in oldO.items())
op=[v for k,v in newO.items()if k not in oldO];assert len(op)==1 and op[0]['operation_id']=='application-run-plan:'+rid
resources=table('capability_resources');assert resources==anchor['startupResources'];planproof=verify_application_plan(op[0],run,anchor['startupOperations'][0]['owner_store_id'],archive['actualKnownOrdinaryRunPlanProof'],{r['resource_id']:r for r in resources})
bridge=table('capability_bridge_observations');assert len(bridge)==1 and bridge[0]['run_id']==rid and bridge[0]['bridge_id']==next(x['process_id'] for x in proc if x['kind']=='bridge') and sha(bridge[0]['evidence_json'].encode())==bridge[0]['evidence_hash']
tc=table('agent_turn_changes');assert len(tc)==1 and tc[0]['turn_id']==tid and tc[0]['run_id']==rid and tc[0]['status']=='complete' and json.loads(tc[0]['changed_files_json'])==[] and json.loads(tc[0]['before_ref'])['tree']==json.loads(tc[0]['after_ref'])['tree']
items=table('agent_items');assert len(items)==6 and collections.Counter(x['type']for x in items)=={'user_message':1,'system_notice':2,'tool_call':1,'error':1,'files_changed':1}
u=next(x for x in items if x['type']=='user_message');assert u['task_id']==a and u['turn_id']==tid and json.loads(u['payload_ref'])=={'text':plan['collaborationText'],'sourceKind':'user'}
item=next(x for x in items if x['type']=='tool_call');payload=json.loads(item['payload_ref']);assert item['task_id']==a and item['turn_id']==tid and item['run_id']==rid and item['terminal_state']=='completed' and item['native_key']==bid+':1:'+call and item['item_id']=='4419fbf1-cf64-4e08-9165-2dad3b1ad5e1'
assert payload['name']==ns+'/wy_targets' and payload['status']=='completed' and payload['input']=={}
output=payload['output'];assert set(output)=={'content','structuredContent','_meta'} and output['_meta']=={} and len(output['content'])==1 and output['content'][0]['type']=='text'
target=output['structuredContent'];text=output['content'][0]['text'];assert json.loads(text)==target and list(target)==['targets'] and len(target['targets'])==1
one=target['targets'][0];assert one=={'profileId':profile,'driverId':'codex-app-server','name':plan['provider']['config']['name'],'models':plan['provider']['models'],'available':True,'trustedRead':True,'revision':sha(j({'config':plan['provider']['config'],'providerRevision':plan['provider']['revision']}).encode())}
assert one['revision']=='6ee36cf2192e0f62613d0180b2b6002fbc9940981256df35aca21c9e9747d2f8'
di=next(x for x in items if x['type']=='files_changed');assert json.loads(di['payload_ref'])['fileCount']==0
notices=[json.loads(x['payload_ref'])for x in items if x['type']=='system_notice'];assert all(x['status']=='ready' and x['code']=='mcpStartup' and x['diagnosticOnly'] for x in notices)
assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and not q('PRAGMA foreign_key_check')
c.execute('COMMIT');c.close();assert dig(DB)==before
# Read only exact known owned session and only its one known ordinary targets call.
state=Path(binding['state_root']);assert state.resolve()==state and state.is_relative_to(U/'agents/codex')
rolls=list((state/'sessions').rglob('rollout-*-'+native+'.jsonl'));assert len(rolls)==1;roll=rolls[0];assert roll.resolve()==roll
rb=roll.read_bytes();assert sha(rb)=='a707102025d5b9224061d0435048851ecb86800349cdbf3703ac97c84fd2e65d'
records=[];users=[];assistants=[];toolRecords=[]
for i,raw in enumerate(rb.splitlines(keepends=True),1):
 x=json.loads(raw);p=x.get('payload')or{}
 if x.get('type')=='session_meta':
  assert p.get('id')==native and p.get('cwd')==str(P/'project-a')
 if x.get('type')=='response_item' and p.get('role') in ('user','assistant'):
  hashes=[sha(y['text'].encode())for y in p.get('content',[])if isinstance(y,dict)and isinstance(y.get('text'),str)]
  (users if p['role']=='user' else assistants).extend(hashes)
 if x.get('type')=='response_item' and p.get('type') in ('function_call','function_call_output'):
  assert p.get('call_id')==call
  toolRecords.append({'line':i,'at':x['timestamp'],'type':p['type'],'rawLineSHA256':sha(raw)})
  if p['type']=='function_call':
   assert i==10 and p['name']=='wy_targets' and p['namespace']=='mcp__'+ns and json.loads(p['arguments'])=={}
  else:
   assert i==13 and isinstance(p['output'],str);wire=p['output']
assert users==[tr['parentEnvironmentSHA256'],plan['collaborationTextSHA256']] and assistants==[] and len(toolRecords)==2
prefix='Wall time: 0.0616 seconds\nOutput:\n';assert wire==prefix+text and sha(wire.encode())=='1f56110ccf865a872af676ba22d20e6bc30d27b116873a41fd334a5fa71e684f'
try:json.loads(wire)
except json.JSONDecodeError as exc:parseError={'line':exc.lineno,'column':exc.colno,'position':exc.pos,'message':exc.msg}
else:raise AssertionError('raw native text unexpectedly valid JSON')
assert parseError['position']==0
src={'src/main/core/agent/delegation-service.ts':'d4451f1efcb429b3ec14e342b94303fa01e1348d09ea00735373b7722b2af78c','src/main/core/applications/task-capability-launcher.ts':'032648a6fa15b3ec128aecbe35f08f5f78cfee45c4a8ef1afd20680349a2c631','src/main/core/applications/bridge-runtime.ts':'5338f43f3bc1ac3bc045640d955f1929793c1159bfb08520b2725420f6aa8b50','src/main/core/agent/timeline.ts':'01b5f22a67de87833adde917d57f06dedae3991b5d145675546d04d78965e906'}
assert all(dig(R/n)==v for n,v in src.items())
evmeta=[{'seq':x['seq'],'type':x['event_type'],'createdAt':x['created_at'],'itemId':x['item_id'],'payloadSHA256':sha(x['payload'].encode())}for x in aev]
res={'root':str(P),'immutableReadOnlyDatabase':True,'DB':{'path':str(DB),'sha256BeforeAfter':before,'inode':str(DB.stat().st_ino),'dev':str(DB.stat().st_dev),'virginSHA256':seed['DB']['sha256']},'original134FilesExact':True,'physicalFilesCheckedWithZeroHolders':len(files),'exactPrivateLinks':links,'ports':ports,'rootEvidenceSHA256':{str(x.relative_to(P)):dig(x)for x in O.iterdir()if x.is_file()},'owner':{'pid':pid,'birth':birth,'independentState':appStop,'group':appGroup,'normalExit':root['normalExit']},'processStops':stops,'all170Tables':tables,'deltaFromActualStartup':d,'deltaFromVirginSeed':ds,'zero35NonOrdinarySafety':zero,'ordinaryActualCount':{t:tables[t]['count']for t in ordinary},'exactIndependentQUnchanged':True,'legitimateNewFiveInertRegistryOnly':added,'zeroApplicationInvocationOrBrokerDenialOrChildOrManagedWork':True,'realParentUIAndTogglePassed':True,'actualTurn':{k:v for k,v in t.items()if k!='input_ref'},'actualInputSHA256':plan['collaborationTextSHA256'],'binding':binding,'actualRun':run,'actualSessionReady':{**trace['nativeReadiness']},'actualNativeActivities':activities,'actualLeaseReleased':rl[0],'actualRunPlanMetadataProof':planproof,'newTimeline':evmeta,'nativeOwnRollout':{'path':str(roll),'sha256':sha(rb),'bytes':len(rb),'inode':str(roll.stat().st_ino),'nativeId':native,'knownUserTextSHA256':users,'noAssistantPlainReply':True,'exactOwnedCallRecords':toolRecords},'actualOwnTargetsReceipt':{'itemId':item['item_id'],'callId':call,'name':payload['name'],'terminalState':item['terminal_state'],'completedAt':item['updated_at'],'nativeValue':target,'nativeContentTextSHA256':sha(text.encode()),'nativeMCPMetaEmpty':True,'persistedOwnFunctionCallOutput':wire,'rawStringSHA256':sha(wire.encode()),'payloadRefSHA256':sha(item['payload_ref'].encode()),'nativeOutputExactBodyMatchesHostContentAndStructuredReceipt':True,'directJSONParseError':parseError},'scopeBoundary':{'rawSecondPOSTIntentionallyNotRetained':True,'onlyRetainedNativeExactFunctionCallOutputInterpreted':True,'newResponsesCompleted':1,'ordinaryTargetToolCount':1,'nativeParentFailed':True,'externalSupplierCalls':0,'childAttemptCount':0,'noModelQualityOrNewBotRunClaim':True},'sourceContinuity':src,'cause':'Actual native MCP targets completed; actual original native function_call_output saved as Wall time and Output wrapper before strict JSON. Retained JSON suffix equals native tool result content and structuredContent. Observer readToolValue expected raw JSON (or strict content wrapper), not this exact real native text. Fixture rejected second local request; actual turn failed. No product authorization failure or delegate issuance. Production host operation returns value with no application operationId (task-capability-launcher lines 145-147), bridge content/structured serialization and timeline preserve same result. Raw second POST is not retained; complete wire envelope not asserted. Preserve failed original key/root, never reopen/reissue. M17-A001/M18-B001 remain partial.','closedRootNoReopenNoReissue':True,'databaseIntegrity':'ok','foreignKeyCheck':0,'noAppNativeOrListenerStartedByAudit':True}
out=E/'independent-E4-closed-one-target-failed.json';assert not out.exists();out.write_text(json.dumps(res,ensure_ascii=False,indent=2)+'\n');print('PASS independent E4, 170 tables, startup delta',len(d),'physical files',len(files),'0 holders, failed turn exact, one successful ordinary targets actual output; SHA',dig(out))
