"""Independent read-only of explicitly closed E3 original native baseline.
Only own synthetic user/assistant history is examined. No App/native restart or SQL write.
"""
from pathlib import Path
import collections,hashlib,json,re,sqlite3,subprocess,sys
p=Path('/private/tmp/willyou-a001-dev87.vhaQHq');assert Path(sys.argv[1])==p and p.resolve()==p
u=p/'userData';e=p/'evidence';d=u/'smartdd.db';out=p/'actual-e'
dig=lambda f:hashlib.file_digest(f.open('rb'),'sha256').hexdigest()
sha=lambda b:hashlib.sha256(b).hexdigest()
load=lambda f:json.loads(f.read_text())
compact=lambda v:json.dumps(v,ensure_ascii=False,separators=(',',':'),allow_nan=False)
canonical=lambda v:json.dumps(v,ensure_ascii=False,separators=(',',':'),sort_keys=True,allow_nan=False)
root=load(out/'root-result.json');ui=load(out/'a001-ui-result.json');transport=load(out/'a001-fixed-transport.json');anchor=load(out/'startup-anchor.json')
seed=load(e/'actual-result.json');cl=load(e/'independent-closed-seed.json');plan=load(p/'driver/a001-safe-acceptance-plan.json')
assert dig(e/'actual-result.json')=='ccf06c5742ebe760292dd174d706d5dd55259a7e0fe6d9deafaa18eadfd8dd1c' and dig(e/'independent-closed-seed.json')=='d191dacf3646debed35929be556134718fffb518fe3b05ae7c556532d6b1968d'
assert dig(p/'driver/a001-safe-acceptance-plan.json')=='582703dcf00c43ccb8c36c9952c030636dc47996a330f4be95cbb1c92e32476c'
A,B=seed['tasks'];a,b=A['taskId'],B['taskId'];profile=seed['provider']['config']['id']
owner=root['owner'];assert owner['pid']==69979 and owner['birth']=='darwin-proc-v1:1796756595:228568' and owner['main']['data']==str(u)
assert root['normalExit']=={'pid':69979,'code':0,'signal':None} and root['stoppedAfterFailure']=={'schema':1,'state':'stopped'} and not root['complete'] and root['postHolder']['code']==1 and root['portAfter']['exit']==1 and root.get('rendererErrors',[])==[]
assert [(x['name'],x['state']) for x in root['steps']]==[('startup-readonly-exact-scope','observed-pass'),('actual-global-legacy-navigation','observed-pass'),('actual-ordinary-QA','observed-fail')]
assert root['cleanupAfterOriginalFailure']==[] or not root['cleanupAfterOriginalFailure']
assert anchor['ready'] and anchor['appIdentity']=={'pid':69979,'birth':owner['birth']} and len(anchor['allTables'])==170
assert len(ui['steps'])==2 and ui['steps'][0]['passed'] and not ui['steps'][1]['passed']
labels=[r.get('label') for r in ui['inputs']];assert labels[-3:]==['focus ordinary-baseline','ordinary-baseline','send ordinary-baseline'] and not any('collaboration' in (v or '') or 'delegation' in (v or '') for v in labels)
assert all((out/f'{i:02d}-{n}.png').is_file() for i,n in enumerate(['global-bot-templates','global-team-template','original-agent-settings','original-skills-directory','original-ordinary-task','ordinary-native-reply'],1))
assert transport['closed'] and transport['protocol']['closed'] and transport['protocol']['phase']=='baseline-sent' and not transport['protocol']['poisoned'] and transport.get('rejected') is None and len(transport['requests'])==1
trace=transport['requests'][0];assert trace['stage']=='baseline' and trace['responseKind']=='text' and trace['fixedPlainText']==plan['ordinaryFixedPlainAnswer'] and trace['consumedBeforeResponse'] and trace['completed'] and trace['tool'] is None
assert transport['protocol']['toolCount']==0 and not transport['protocol']['actualReceipts'] and not transport['protocol']['childDone'] and not transport['protocol']['notified']
runid=trace['actual']['runId'];turnid=trace['actual']['turnId'];assert runid=='6c914b65-635c-432c-8bb6-85de087ecc4f' and turnid=='2b7abe5c-80fc-48c3-a65f-c063639625bb'
helper=e/'willyou-process-identity';assert dig(helper)=='5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080'
def obs(args):
 r=subprocess.run([str(helper),*args],capture_output=True,text=True,timeout=4);assert r.returncode==0 and not r.stderr;return json.loads(r.stdout)
def exact_stopped(pid,birth,group=False):
 st=obs([str(pid)]);assert st=={'schema':1,'state':'stopped'},st
 g=obs(['--owned-process-group',str(pid),birth]) if group else None
 if group:assert g=={'schema':5,'state':'stopped','rootPid':pid,'rootStartedAt':birth,'processes':[]},g
 return {'pid':pid,'birth':birth,'state':st,'group':g}
physical=[exact_stopped(owner['pid'],owner['birth'],True)]
l=subprocess.run(['/usr/sbin/lsof','-nP','-iTCP:3425','-sTCP:LISTEN'],capture_output=True,text=True);assert l.returncode==1 and not l.stdout and not l.stderr
known={'willyou-mail-work-assistant','willyou-browser-browser','willyou-browser-reproduce-bug','willyou-project-db-diagnostics','willyou-remote-password-ssh'};files=[];links={}
for r in (u,p/'home',p/'tmp',p/'project-a',p/'project-b'):
 for f in r.rglob('*'):
  if f.is_symlink():
   assert f.parent==u/'.claude/skills' and f.name in known and f.resolve()==u/'.agents/skills'/f.name and f.resolve().is_dir();links[str(f.relative_to(p))]=str(f.resolve().relative_to(p));continue
  assert f.resolve()==f
  if f.is_file():
   assert f.stat().st_nlink==1 and f.name not in ('auth.json','credentials.json','.env','id_rsa','id_ed25519')
   files.append(f)
assert len(links)==5
for i in range(0,len(files),64):
 z=subprocess.run(['/usr/sbin/lsof','-n','-Fn','--',*map(str,files[i:i+64])],capture_output=True,text=True,timeout=10);assert z.returncode==1 and not z.stdout and not z.stderr
for f in (d,u/'.business-host-owner.sqlite',u/'.database-access.sqlite'):assert not any(Path(str(f)+s).exists() for s in ('-wal','-shm','-journal'))
before=dig(d);c=sqlite3.connect(d.as_uri()+'?mode=ro&immutable=1',uri=True);c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');c.execute('BEGIN')
q=lambda sql,args=():[dict(r) for r in c.execute(sql,args)]
def norm(v):
 if isinstance(v,bytes):return {'type':'Buffer','data':list(v)}
 if isinstance(v,float) and v.is_integer():return int(v)
 return v
def sig(t):
 rows=sorted((compact({k:norm(v) for k,v in r.items()}) for r in q('SELECT * FROM "'+t+'"')),key=lambda s:s.encode('utf-16be'));return {'count':len(rows),'sha256':sha(compact(rows).encode())}
names=[r['name'] for r in q("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")];assert len(names)==170 and set(names)==set(seed['tables'])
tables={t:sig(t) for t in names};delta={t:{'seed':seed['tables'][t],'actual':tables[t]} for t in names if tables[t]!=seed['tables'][t]}
after_anchor={t:{'startup':anchor['allTables'][t],'actual':tables[t]} for t in names if tables[t]!=anchor['allTables'][t]}
ordinary={'tasks','agent_tasks','agent_turns','agent_bindings','agent_events','agent_items','agent_turn_changes','agent_capability_sessions','capability_runs','capability_run_processes','capability_run_activities','capability_run_preparations','agent_resource_refs','agent_driver_probes','capability_bridge_observations','capability_lease_resources','capability_registry','capability_resource_leases','capability_resource_operations','ai_tools','app_settings','bot_launch_clock'}
assert set(after_anchor)<=ordinary,set(after_anchor)-ordinary
zero={t:tables[t]['count'] for t in seed['safety'] if t not in ('agent_turns','agent_bindings','agent_items','capability_runs','capability_run_processes')}; assert all(v==0 for v in zero.values())
extraZero={t:tables[t]['count'] for t in ('agent_intents','agent_retained_run_identity','agent_pending_cleanup','agent_directory_queue','agent_commit_provenance','capability_run_restrictions','agent_delegations','agent_delegation_attempts','agent_requests','bot_work_runs','bot_admissions','application_invocations','app_secrets')};assert all(v==0 for v in extraZero.values())
turns=q('SELECT * FROM agent_turns');assert len(turns)==1;t=turns[0];assert t['task_id']==a and t['turn_id']==turnid and t['run_id']==runid and t['client_input_id']==trace['actual']['clientInputId'] and t['status']=='completed' and t['source_kind']=='user' and t['error_code'] is None and t['started_at'] and t['ended_at'] and t['native_turn_id']=='01a2570a-06a3-7231-a173-d035dc7a6eaf' and json.loads(t['input_ref'])['text']==plan['ordinaryText']
tasks=q('SELECT * FROM tasks ORDER BY rowid');ats=q('SELECT * FROM agent_tasks ORDER BY rowid');assert {x['id'] for x in tasks}=={a,b} and {x['task_id'] for x in ats}=={a,b}
for r in ats:
 original=A if r['task_id']==a else B;assert r['parent_task_id'] is None and r['mode']=='single' and r['selection_revision']==1 and json.loads(r['selection_json'])==json.loads(original['row']['selection_json']);dr=json.loads(r['draft_json']);assert not dr.get('text') and not dr.get('attachments') and not dr.get('goal')
assert next(r for r in ats if r['task_id']==b)==next(r for r in seed['rawBusiness']['agent_tasks'] if r['task_id']==b)
items=q('SELECT * FROM agent_items ORDER BY ordinal');assert all(x['task_id']==a for x in items)
answers=[x for x in items if x['type']=='assistant_message'];assert len(answers)==1 and answers[0]['turn_id']==turnid and answers[0]['terminal_state']=='completed' and json.loads(answers[0]['payload_ref'])['text']==plan['ordinaryFixedPlainAnswer']
users=[x for x in items if x['type']=='user_message'];assert len(users)==1 and users[0]['turn_id']==turnid and json.loads(users[0]['payload_ref'])['text']==plan['ordinaryText']
assert not any(x['type'] in ('tool_call','command_execution','file_change','file_search','web_search','dynamic_tool','thread_created','notification') for x in items)
bindings=q('SELECT * FROM agent_bindings');assert len(bindings)==1;bd=bindings[0];assert bd['binding_id']=='c75abdb6-c722-4fd8-ae1c-198b6e8cf466' and bd['task_id']==a and bd['native_id']=='01a2570a-0489-78a1-b558-30a93d091546' and bd['native_confirmed_at'] and bd['profile_id']==profile and bd['driver_id']=='codex-app-server'
runs=q('SELECT * FROM capability_runs');assert len(runs)==1;rr=runs[0];assert rr['run_id']==runid and rr['task_id']==a and rr['binding_id']==bd['binding_id'] and rr['state']=='stopped' and rr['error_code'] is None and rr['ended_at'] and rr['generation']==1 and rr['owner_pid']==owner['pid'] and rr['owner_started_at']==owner['birth']
procs=q('SELECT * FROM capability_run_processes');assert len(procs)==2 and {x['kind'] for x in procs}=={'cli','bridge'} and all(x['run_id']==runid and x['state']=='exited' and x['pid'] and x['process_started_at'] and x['ended_at'] for x in procs)
for r in procs:physical.append(exact_stopped(r['pid'],r['process_started_at'],r['kind']=='cli'))
bs=q('SELECT * FROM capability_bridge_observations');assert len(bs)==1;bridge=bs[0];pbridge=next(x for x in procs if x['kind']=='bridge');assert bridge['run_id']==runid and bridge['bridge_id']==pbridge['process_id'] and sha(bridge['evidence_json'].encode())==bridge['evidence_hash'];assert json.loads(bridge['evidence_json'])=={'schema':1,'runId':runid,'bridgeId':pbridge['process_id'],'pid':pbridge['pid'],'startedAt':pbridge['process_started_at'],'observedAt':bridge['observed_at'],'source':'kernel-peer'}
leases=q('SELECT * FROM capability_resource_leases');assert all(x['state']=='released' and x['ended_at'] for x in leases);rl=[x for x in leases if x['owner_kind']=='run'];assert len(rl)==1 and rl[0]['owner_id']==runid and rl[0]['pid']==owner['pid'] and rl[0]['process_started_at']==owner['birth']
resources={r['resource_id']:r for r in q('SELECT * FROM capability_resources')};links_sql=q('SELECT * FROM capability_lease_resources')
assert all(x['lease_id']==rl[0]['lease_id'] and x['resource_id'] in resources and x['content_hash']==resources[x['resource_id']]['content_hash'] and x['generation']==resources[x['resource_id']]['generation'] for x in links_sql)
refs=q('SELECT * FROM agent_resource_refs');assert all(((r['owner_kind']=='binding' and r['owner_id']==bd['binding_id']) or (r['owner_kind']=='run' and r['owner_id']==runid)) and r['resource_id'] in resources and json.loads(r['hold_reason'])=={'contentHash':resources[r['resource_id']]['content_hash'],'generation':resources[r['resource_id']]['generation']} for r in refs)
assert not q("SELECT * FROM capability_run_activities WHERE state='active'")
ops=q('SELECT * FROM capability_resource_operations');prior={r['operation_id']:r for r in anchor['startupOperations']};assert all(x==next(r for r in ops if r['operation_id']==k) for k,x in prior.items());newops=[r for r in ops if r['operation_id'] not in prior];assert len(newops)==1
op=newops[0];data=json.loads(op['plan_json']);assert op['operation_id']=='application-run-plan:'+runid and op['kind']=='application-run-plan' and op['state']=='committed' and op['owner_store_id']==ops[0]['owner_store_id'] and op['error_code'] is None
assert data['schema']=='willyou-application-run-plan-v1' and data['runId']==runid and data['taskId']==a and data['projectId']==A['project']['projectId'] and data['snapshotHash']==rr['snapshot_hash'] and data['runner']==data['capabilityAdapter'] and data['cliVersion']=='0.173.0' and data['sandbox']=={'source':'unchanged-user-policy','digest':None} and data['skills']==[] and data['applicationScope']=='browser'
assert data['planHash']==sha(canonical({k:v for k,v in data.items() if k!='planHash'}).encode())
assert ('agent-adapter:codex:'+data['capabilityAdapter']['hash']) in resources
assert all(x['appId']=='browser' and x['entry']=='mcp' and ('app:'+x['packageHash']) in resources for x in data['allowed'])
assert op['created_at']==op['updated_at']==data['createdAt']
assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and not q('PRAGMA foreign_key_check')
events=q('SELECT * FROM agent_events ORDER BY task_id,seq');assert not any(r['event_type'] in ('delegation.enabled','delegation.disabled') for r in events)
c.execute('COMMIT');c.close();assert before==dig(d)
# Exact original private native rollout. Only known synthetic user/assistant
# response items are interpreted. Developer/system/base prompt and any
# potential credential fields are never inspected or persisted.
state=Path(bd['state_root']);assert state.is_relative_to(u/'agents/codex') and state.resolve()==state
roll=[f for f in (state/'sessions').rglob('rollout-*'+bd['native_id']+'.jsonl') if f.is_file() and f.resolve()==f];assert len(roll)==1,roll
rollout=roll[0];native_users=[];native_assistant=[];native_session=None
with rollout.open('r',encoding='utf-8') as f:
 for line in f:
  row=json.loads(line);pl=row.get('payload',{})
  if row.get('type')=='session_meta':
   native_session={'id':pl.get('id'),'cwd':pl.get('cwd')}
  elif row.get('type')=='response_item' and pl.get('type')=='message' and pl.get('role') in ('user','assistant'):
   content=pl.get('content',[]);assert len(content)==1 and content[0].get('type') in ('input_text','output_text') and isinstance(content[0].get('text'),str)
   text=content[0]['text']
   if pl['role']=='user':
    if text.startswith('<environment_context>'):
     assert sha(text.encode()) in trace['metadataSHA256'] and '<cwd>'+A['project']['projectRoot']+'</cwd>' in text
     native_users.append({'role':'user','kind':'validated-native-environment','sha256':sha(text.encode()),'text':text})
    else:assert text==plan['ordinaryText'];native_users.append({'role':'user','kind':'exact-original-user','sha256':sha(text.encode()),'text':text})
   else:assert text==plan['ordinaryFixedPlainAnswer'];native_assistant.append({'role':'assistant','kind':'exact-original-assistant','sha256':sha(text.encode()),'text':text})
assert native_session=={'id':bd['native_id'],'cwd':A['project']['projectRoot']},native_session
assert len(native_users)==2 and [x['kind'] for x in native_users]==['validated-native-environment','exact-original-user'] and len(native_assistant)==1
immut={}
for rel,v in cl['allPhysicalFiles'].items():
 f=p/rel;assert f.resolve()==f and f.is_file() and str(f.stat().st_dev)==v['dev'] and str(f.stat().st_ino)==v['ino'] and f.stat().st_nlink==1
 if rel not in ('userData/smartdd.db','userData/.database-access.sqlite','userData/.business-host-owner.sqlite'):
  assert f.stat().st_size==v['bytes'] and dig(f)==v['sha256'];immut[rel]=v
assert len(immut)==134
original_files={str(f.relative_to(p)):{'dev':str(f.stat().st_dev),'ino':str(f.stat().st_ino),'bytes':f.stat().st_size} for f in files}
result={'root':str(p),'caseIds':['M17-A001','M18-B001'],'sourceManifestSHA256':seed['sourceManifestSHA'],'originalPackageSHA256':plan['package']['ASAR_SHA256'],'originalRootResultSHA256':dig(out/'root-result.json'),'originalUIResultSHA256':dig(out/'a001-ui-result.json'),'originalTraceSHA256':dig(out/'a001-fixed-transport.json'),'originalStartupAnchorSHA256':dig(out/'startup-anchor.json'),'originalScreenshots':{f.name:dig(f) for f in out.glob('[0-9][0-9]-*.png')},'actualClosedDB':{'path':str(d),'sha256':before,'dev':str(d.stat().st_dev),'ino':str(d.stat().st_ino)},'all170Tables':tables,'deltaFromInitial':delta,'deltaFromStartupAnchor':after_anchor,'allOriginal134FilesExact':True,'physicalPrivateFiles':original_files,'knownPrivateLinks':links,'physicalFileCount':len(files),'allPrivateFileHolders':0,'normalPhysicalStop':physical,'port3425Vacant':True,'zeroRemainingSafety':zero,'extraZero':extraZero,'nativeBaselineTrace':trace,'exactOriginalParentTask':next(x for x in tasks if x['id']==a),'exactOriginalControlTask':next(x for x in tasks if x['id']==b),'originalAgentTasks':ats,'originalTurn':t,'originalBinding':bd,'originalRun':rr,'originalProcesses':procs,'originalBridge':{k:v for k,v in bridge.items() if k!='evidence_json'},'originalRunLease':rl[0],'originalLeaseResources':links_sql,'originalAgentResourceRefs':refs,'originalReplyItem':answers[0],'originalUserItem':users[0],'exactNativeRollout':{'path':str(rollout),'dev':str(rollout.stat().st_dev),'inode':str(rollout.stat().st_ino),'sha256':dig(rollout),'session':native_session,'knownBusinessHistory':native_users+native_assistant,'onlyUserAssistantExamined':True},'applicationRunPlanProof':{'operation_id':op['operation_id'],'kind':op['kind'],'ownerStore':op['owner_store_id'],'state':op['state'],'schema':data['schema'],'runId':runid,'taskId':a,'projectId':data['projectId'],'snapshotHash':data['snapshotHash'],'planHash':data['planHash'],'canonicalAllowedCount':len(data['allowed']),'canonicalAllowedSHA256':sha(canonical(data['allowed']).encode()),'exactApplicationScope':data['applicationScope'],'recordSHA256':sha(op['plan_json'].encode()),'adapter':data['capabilityAdapter'],'sandbox':data['sandbox'],'noAppInvocation':True},'oldBaselineCompletedKnownNoRetry':True,'eligibleForNormalNewOrdinaryInputOnly':True,'noOriginalPendingUnknownOrExternal':True}
f=e/'independent-E3-completed-baseline.json';assert not f.exists();f.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print('PASS exact closed original',before,'files',len(files),'170 deltas',len(delta),'afterAnchor',len(after_anchor),'native original',bd['native_id'],'proof',dig(f))
