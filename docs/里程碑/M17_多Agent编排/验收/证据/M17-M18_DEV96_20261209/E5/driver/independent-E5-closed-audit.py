"""Explicitly closed E5 readonly audit. No App, native, endpoint, new request,
business write or retry. Only known private synthetic parent/child receipts and
the exact retained native role/output hashes. Writes evidence file only."""
from pathlib import Path
import collections,hashlib,json,re,sqlite3,subprocess,sys
from a001_run_plan_contract import verify_application_plan
from a001_ordinary_receipt_contract import completed_host_receipt,target_from_plan
P=Path('/private/tmp/willyou-a001e5-dev87.GaOtVO');assert len(sys.argv)==2 and Path(sys.argv[1])==P and P.resolve()==P
U=P/'userData';DB=U/'smartdd.db';D=P/'driver';E=P/'evidence';O=P/'actual-e';R=Path('/private/tmp/willyou-bot-development.g3HVpS/DEV87-source');repo=Path('/Users/liubu/hx/4.uprxiao/SmartDD');pub=repo/'docs/里程碑/M17_多Agent编排/验收/证据'
sha=lambda b:hashlib.sha256(b).hexdigest();dig=lambda f:hashlib.file_digest(f.open('rb'),'sha256').hexdigest();load=lambda p:json.loads(p.read_text());j=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
locks={E/'independent-closed-seed.json':'0998b2e5eeaacc1be9576244a27eba0cdfa79084d3df55d4459d1fb05ba599a9',E/'a001-e5-final-static-preflight.json':'9555cd053da61d09685c236c341531f01d03f8373693db0f48187117538c5edb',D/'a001-safe-acceptance-plan.json':'9fb53fc8ce6296f81149af86a386683ba0ed8bafaa8e9ca8a4071d6e2be3868a',D/'audit-a001-actual.py':'9dbf68cb9c21316b358a983987810c811668b15ef837dd57e552fd1fa8a8823d',O/'startup-anchor.json':'49956f744c9b83d9a0d83d39f77d285055037d67868cb2bfc25bae57d38360af',O/'root-result.json':'3ecd2906a526627c5508d7e7056605a299bb57f782dcb591f453468ba6fa16f3',O/'a001-ui-result.json':'5332e4767efa30e0b1f35c4099d2ead615e6a6ccd031b44eba69f1b68fcd3501',O/'a001-fixed-transport.json':'1a2877441ac9e6d0f649c3e66b4d50bc2e4327568bf5adc6c5d9d692fb1cc6ed',D/'actual.stderr':'9e9c1cb3b7b47c7526cfffd1fd02c40206e1164440d9edba30e008e9dac1122f',O/'actual-only-new-ordinary-two-benign-delegations-failure.png':'f4d104fa2be50053f5fb4c9383fc7dcb89acd128b34b540d3a435429685338d2'}
assert all(f.resolve()==f and dig(f)==v for f,v in locks.items())
seed=load(E/'independent-closed-seed.json');s=load(E/'actual-result.json');assert dig(E/'actual-result.json')==seed['actualResultSHA']
plan=load(D/'a001-safe-acceptance-plan.json');ref=load(D/'a001-known-local-startup.json');archive=load(E/'prior-archived-only-proof.json');assert dig(E/'prior-archived-only-proof.json')==plan['priorArchivedProofSHA256']
root=load(O/'root-result.json');ui=load(O/'a001-ui-result.json');anchor=load(O/'startup-anchor.json');tr=load(O/'a001-fixed-transport.json')
a=plan['ordinaryA']['taskId'];b=plan['independentControlB']['taskId'];pro=plan['ordinaryA']['project']['projectId'];profile=plan['provider']['config']['id'];pid=20567;birth='darwin-proc-v1:1796759659:446898'
rid='020d406a-f692-42dc-accc-dbdebafc7ca1';r2='fdfbaf95-324c-4982-b20a-332f7ccf8e42';tid='65c4b21c-a853-4808-81e1-10d31818136d';nw='318bdc27-4725-4618-800c-749910cfd9b1';ng='05916b1d-9eca-46ba-b6b8-5035678d94e3';bid='5881ad4e-ee06-4357-bda1-18424da081ef';pNative='01a25738-c847-7613-826d-783a76009423'
assert a=='75c4168b-070b-4e9f-8208-1cca9c0078e8' and b=='f5919def-0524-4ac5-9b0c-ef634906ba77'
assert root['owner']['pid']==pid and root['owner']['birth']==birth and root['owner']['main']['data']==str(U) and root['owner']['main']['home']==str(P/'home') and root['owner']['main']['packaged']
assert not root['complete'] and root['normalExit']=={'pid':pid,'code':0,'signal':None} and not root['rendererErrors'] and not root['fallbackCloseNeeded'] and root['stoppedAfterFailure']=={'schema':1,'state':'stopped'} and root['postHolder']['code']==1 and root['portAfter']['exit']==1 and root['attemptedExternalSuppliers']==0
assert root['cleanupAfterOriginalFailure']==[{'taskId':a,'stopped':{'stopped':False}}]
assert [(x['name'],x['state'])for x in root['steps']]==[('startup-readonly-exact-scope','observed-pass'),('actual-global-legacy-navigation','observed-pass'),('actual-ordinary-toggle-once','observed-pass'),('actual-only-new-ordinary-two-benign-delegations','observed-fail')]
assert "runs=q('SELECT * FROM capability_runs WHERE task_id=?',(taskId,));assert len(runs)<=1" in (D/'actual.stderr').read_text() and 'line 83, in observe_native' in (D/'actual.stderr').read_text()
assert anchor['ready'] and anchor['all170Compared']==170 and anchor['appIdentity']=={'pid':pid,'birth':birth} and not anchor['turns'] and not anchor['runs'] and len(anchor['epochs'])==2 and len(anchor['startupLeases'])==38
assert [x['passed']for x in ui['steps']]==[True,True,False] and not ui['passed']
assert [x['stage']for x in ui['audit']]==['before-navigation','after-navigation','before-toggle','after-toggle','before-collaboration'] and all(x['result']['ready'] for x in ui['audit'])
assert [x['label']for x in ui['inputs']]==['open actual global Bots','open actual Team templates','open original global Settings','open original Agents settings','open original Applications','open original Skills directory','return to original ordinary workspace','open original ordinary task','enable ordinary delegation exactly once','focus ordinary-collaboration','ordinary-collaboration','send ordinary-collaboration']
assert [x['textSHA256']for x in ui['inputs']if x['type']=='one-real-cdp-insert']==[plan['collaborationTextSHA256']]
nav=ui['steps'][0]['actual'];assert nav['ordinaryTaskId']==a and [x['text']for x in nav['bot']['tabs']]==['数字员工','团队模板'] and len(nav['bot']['rows'])==6 and len(nav['team']['rows'])==1 and len(nav['bot']['rail'])==5 and not any(re.search('工作流|编排器|workflow|orchestrator|固定启动',x or '',re.I)for x in nav['bot']['rail'])
assert tr['closed'] and tr['noBaselineIssuance'] and tr['noExternalOrProxy'] and tr['rejected']=='fixture-invariant-rejected' and tr['protocol']['poisoned']==tr['rejected'] and len(tr['armings'])==1 and len(tr['requests'])==len(tr['protocol']['trace'])==6 and all(x['completed']for x in tr['requests'])
assert [x['stage']for x in tr['requests']]==['targets','delegate-white','delegate-gray','parent-two-receipts','child-white','child-gray'] and tr['protocol']['toolCount']==3 and len(tr['protocol']['actualReceipts'])==len(tr['protocol']['childDone'])==2 and not tr['protocol']['notified']
helper=E/'willyou-process-identity';assert dig(helper)=='5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080'
def observe(args):
 v=subprocess.run([str(helper),*args],capture_output=True,text=True,timeout=4);assert v.returncode==0 and not v.stderr;return json.loads(v.stdout)
appStop=observe([str(pid)]);appGroup=observe(['--owned-process-group',str(pid),birth]);assert appStop=={'schema':1,'state':'stopped'} and appGroup=={'schema':5,'state':'stopped','rootPid':pid,'rootStartedAt':birth,'processes':[]}
known={v['name']for v in ref['builtinMetadata']};files=[];links={}
for rt in (U,P/'home',P/'tmp',P/'project-a',P/'project-b',P/'ui-config',P/'ui-data',P/'ui-cache'):
 for f in rt.rglob('*'):
  if f.is_symlink():assert f.parent==U/'.claude/skills' and f.name in known and f.resolve()==U/'.agents/skills'/f.name and f.resolve().is_dir();links[str(f.relative_to(P))]=str(f.resolve().relative_to(P));continue
  assert f.resolve()==f
  if f.is_file():assert f.stat().st_nlink==1 and f.name not in ('auth.json','credentials.json','.env','id_rsa','id_ed25519');files.append(f)
assert len(links)==5
tmp=Path((D/'actual-tmp-path.txt').read_text().strip());assert tmp.resolve()==tmp and re.fullmatch(r'/private/tmp/willyou-a001-actual-ui\.[A-Za-z0-9]+',str(tmp)) and tmp.is_dir() and not list(tmp.iterdir())
for i in range(0,len(files),64):
 v=subprocess.run(['/usr/sbin/lsof','-n','-Fn','--',*map(str,files[i:i+64])],capture_output=True,text=True,timeout=10);assert v.returncode==1 and not v.stdout and not v.stderr
ports={}
for port in (3425,62086,62090):
 v=subprocess.run(['/usr/sbin/lsof','-nP','-iTCP:'+str(port),'-sTCP:LISTEN'],capture_output=True,text=True,timeout=5);assert v.returncode==1 and not v.stdout and not v.stderr;ports[str(port)]='vacant'
mutable={'userData/smartdd.db','userData/.database-access.sqlite','userData/.business-host-owner.sqlite'};imm=0
for path,vr in seed['allPhysicalFiles'].items():
 f=P/path;assert f.resolve()==f and f.is_file() and f.stat().st_nlink==1 and str(f.stat().st_dev)==vr['dev'] and str(f.stat().st_ino)==vr['ino']
 if path in mutable:assert not any(Path(str(f)+s).exists()for s in ('-wal','-shm','-journal'))
 else:assert f.stat().st_size==vr['bytes'] and dig(f)==vr['sha256'];imm+=1
assert imm==134
before=dig(DB);assert before=='3522797c8c4afa53ceece2fac9382de96b6a3814e6f31f957c6b7ccd74460202' and str(DB.stat().st_ino)==seed['DB']['inode'] and str(DB.stat().st_dev)==seed['DB']['dev']
c=sqlite3.connect(DB.as_uri()+'?mode=ro&immutable=1',uri=True);c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');c.execute('BEGIN')
q=lambda z,args=():[dict(x)for x in c.execute(z,args)];table=lambda t:q('SELECT * FROM "'+t+'" ORDER BY rowid')
norm=lambda v:{'type':'Buffer','data':list(v)}if isinstance(v,bytes)else int(v)if isinstance(v,float)and v.is_integer()else v
def sig(t):
 v=sorted([j({k:norm(v)for k,v in x.items()})for x in table(t)],key=lambda x:x.encode('utf-16be'));return {'count':len(v),'sha256':sha(j(v).encode())}
names=[x['name']for x in q("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")];assert len(names)==170 and set(names)==set(anchor['allTables'])==set(seed['all170Tables'])
tables={t:sig(t)for t in names};diff=lambda old:{t:{'before':old[t],'after':tables[t]}for t in names if old[t]!=tables[t]};d=diff(anchor['allTables']);ds=diff(seed['all170Tables'])
expected=set('agent_bindings agent_capability_sessions agent_delegation_attempts agent_delegations agent_driver_probes agent_events agent_items agent_resource_refs agent_tasks agent_turn_changes agent_turns ai_tools capability_bridge_observations capability_lease_resources capability_registry capability_resource_leases capability_resource_operations capability_run_activities capability_run_processes capability_runs tasks'.split());assert set(d)==expected
ordinary={'agent_turns':5,'agent_bindings':3,'agent_items':24,'agent_delegations':2,'agent_delegation_attempts':2,'capability_runs':4,'capability_run_processes':8}
assert {t:tables[t]['count']for t in seed['zero40Safety']if tables[t]['count']}==ordinary
zero={t:tables[t]['count']for t in seed['zero40Safety']if t not in ordinary};assert len(zero)==33 and not any(zero.values()) and tables['capability_broker_denials']['count']==tables['agent_commit_provenance']['count']==tables['agent_retained_run_identity']['count']==0
assert tables['ai_providers']==s['tables']['ai_providers'] and tables['ai_run_configs']==s['tables']['ai_run_configs']
def eq_except(x,y,fields):assert {k:v for k,v in x.items()if k not in fields}=={k:v for k,v in y.items()if k not in fields}
tasks=table('tasks');ags=table('agent_tasks');assert len(tasks)==len(ags)==4
base={x['id']:x for x in s['rawBusiness']['tasks']};assert all(next(y for y in tasks if y['id']==k)==v for k,v in base.items())
pa=next(x for x in ags if x['task_id']==a);pa0=next(x for x in s['rawBusiness']['agent_tasks']if x['task_id']==a);eq_except(pa,pa0,{'mode','draft_json','draft_revision','updated_at'});assert pa['mode']=='multi' and pa0['mode']=='single' and pa['draft_revision']==pa0['draft_revision']+1 and json.loads(pa['draft_json'])=={'text':'','attachments':[]}
assert next(x for x in ags if x['task_id']==b)==next(x for x in s['rawBusiness']['agent_tasks']if x['task_id']==b)
tool0={x['id']:x for x in anchor['toolsRaw']};tool={x['id']:x for x in table('ai_tools')};assert tool0.keys()==tool.keys()
for key,x in tool0.items():eq_except(x,tool[key],{'updated_at'});assert tool[key]['updated_at']>=x['updated_at']
reg0={x['id']:x for x in anchor['registry']};reg={x['id']:x for x in table('capability_registry')};assert len(reg0)==28 and len(reg)==33 and reg0.keys()<=reg.keys()
for key,x in reg0.items():eq_except(x,reg[key],{'scanned_at'});assert reg[key]['scanned_at']>=x['scanned_at']
builtin={v['relativeSourcePath']:v for v in ref['builtinMetadata']};added=[]
for key,x in reg.items():
 if key in reg0:continue
 path=Path(x['source_path']);assert path.resolve()==path and path.is_relative_to(P) and path.is_file() and not x['managed'] and not x['auto_approve'];rel=str(path.relative_to(P));assert rel in builtin
 assert {**{k:v for k,v in x.items()if k not in ('id','source_path','discovered_at','scanned_at')},'relativeSourcePath':rel,'officialId':None}==builtin[rel];added.append(rel)
assert sorted(added)==sorted(builtin)
turns=table('agent_turns');byT={x['turn_id']:x for x in turns};assert len(turns)==5 and all(x['task_id']!=b for x in turns)
parent=byT[tid];assert parent['task_id']==a and parent['source_kind']=='user' and parent['status']=='completed' and parent['run_id']==rid and parent['native_turn_id'] and parent['ended_at'] and json.loads(parent['input_ref'])['text']==plan['collaborationText']
children=table('agent_delegations');attempts=table('agent_delegation_attempts');assert len(children)==len(attempts)==2
bs=table('agent_bindings');bm={x['task_id']:x for x in bs};assert len(bm)==3 and b not in bm and bm[a]['binding_id']==bid and bm[a]['native_id']==pNative and len({x['native_id']for x in bs})==3 and all(x['profile_id']==profile and x['native_confirmed_at'] and x['driver_id']=='codex-app-server' and x['cwd_identity']==plan['ordinaryA']['project']['projectRoot'] for x in bs)
runs=table('capability_runs');rm={x['run_id']:x for x in runs};assert len(rm)==4 and set(rm)=={x['run_id']for x in turns if x['run_id']} and all(r['project_id']==pro and r['owner_pid']==pid and r['owner_started_at']==birth and r['state']=='stopped' and r['revocation_state']=='revoked' and r['ended_at'] and r['binding_id']==bm[r['task_id']]['binding_id'] for r in runs)
pRuns=[x for x in runs if x['task_id']==a];assert [x['run_id']for x in pRuns]==[rid,r2] and [x['generation']for x in pRuns]==[1,2] and pRuns[0]['ended_at']<pRuns[1]['started_at']
ev=table('agent_events');assert len(ev)==136 and [x for x in ev if x['task_id']==b]==[x for x in s['rawBusiness']['agent_events']if x['task_id']==b]
def run_event(name,r):
 w=[x for x in ev if x['task_id']==r['task_id'] and x['event_type']==name and json.loads(x['payload']).get('runId')==r['run_id']];assert len(w)==1,(name,r['run_id']);return w[0]
readyProofs=[]
for run in runs:
 z=run_event('run.session_ready',run);v=json.loads(z['payload']);assert v['bindingId']==run['binding_id'] and v['resumed']==(run['generation']==2) and v['background'] is False
 assert all(t['started_at'] is not None and z['created_at']<=t['started_at'] for t in turns if t['run_id']==run['run_id'])
 readyProofs.append({'taskId':run['task_id'],'runId':run['run_id'],'generation':run['generation'],'bindingId':run['binding_id'],'nativeId':bm[run['task_id']]['native_id'],'at':z['created_at'],'payloadSHA256':sha(z['payload'].encode()),'resumed':v['resumed'],'end':run['ended_at']})
assert next(x for x in readyProofs if x['runId']==r2)['resumed']
proc=table('capability_run_processes');assert len(proc)==8 and all(x['run_id']in rm and x['kind']in ('cli','bridge') and x['state']=='exited' and x['ended_at'] and x['process_started_at']for x in proc)
for run in runs:
 v=[x for x in proc if x['run_id']==run['run_id']];assert collections.Counter(x['kind']for x in v)=={'cli':1,'bridge':1} and next(x for x in v if x['kind']=='cli')['pid']==run['pid']
stops={str(x['pid']):{'kind':x['kind'],'birth':x['process_started_at'],'state':observe([str(x['pid'])])}for x in proc};assert len(stops)==8 and all(x['state']=={'schema':1,'state':'stopped'}for x in stops.values())
activities=table('capability_run_activities');assert len(activities)==11 and all(x['run_id']in rm and x['state']=='finished' and x['ended_at']for x in activities)
leases=table('capability_resource_leases');l0={x['lease_id']:x for x in anchor['startupLeases']};lm={x['lease_id']:x for x in leases};assert len(lm)==42 and all(lm[k]==v for k,v in l0.items()) and all(x['state']=='released' and x['ended_at']for x in leases)
rl=[x for k,x in lm.items()if k not in l0];assert len(rl)==4 and {x['owner_id']for x in rl}==set(rm) and all(x['owner_kind']=='run' and x['pid']==pid and x['process_started_at']==birth for x in rl)
ops=table('capability_resource_operations');o0={x['operation_id']:x for x in anchor['startupOperations']};om={x['operation_id']:x for x in ops};assert len(om)==27 and all(om[k]==v for k,v in o0.items());resources=table('capability_resources');assert resources==anchor['startupResources'];rb={x['resource_id']:x for x in resources}
newops=[x for k,x in om.items()if k not in o0];assert len(newops)==4 and {x['operation_id']for x in newops}=={'application-run-plan:'+k for k in rm}
opproof=[verify_application_plan(x,rm[x['operation_id'].split(':',1)[1]],anchor['startupOperations'][0]['owner_store_id'],archive['actualKnownOrdinaryRunPlanProof'],rb)for x in newops]
bridge=table('capability_bridge_observations');assert len(bridge)==4 and {x['run_id']for x in bridge}==set(rm)
for x in bridge:assert x['bridge_id']==next(y['process_id']for y in proc if y['run_id']==x['run_id'] and y['kind']=='bridge') and sha(x['evidence_json'].encode())==x['evidence_hash']
linksdb=table('capability_lease_resources');assert len(linksdb)==14 and all(x['lease_id']in lm and lm[x['lease_id']]['owner_id']in rm and x['resource_id']in rb and x['content_hash']==rb[x['resource_id']]['content_hash'] and x['generation']==rb[x['resource_id']]['generation']for x in linksdb)
changes=table('agent_turn_changes');assert len(changes)==2 and {x['turn_id']for x in changes}=={tid,nw} and all(x['task_id']==a and x['status']=='complete' and json.loads(x['changed_files_json'])==[] and json.loads(x['before_ref'])['tree']==json.loads(x['after_ref'])['tree']for x in changes)
items=table('agent_items');payload=lambda x:json.loads(x['payload_ref']);assert len(items)==24 and all(x['task_id']!=b and x['type'] not in ('command_execution','file_change','file_search','web_search','dynamic_tool')for x in items)
tools=[x for x in items if x['type']=='tool_call'];assert len(tools)==3
receiptProofs=[completed_host_receipt(x,rm[rid],parent,bm[a],plan,children)for x in tools];assert [x['callId']for x in receiptProofs]==[x['callId']for x in tr['requests'][:3]]
proof_by_call={x['callId']:x for x in receiptProofs};parentReply=[x for x in items if x['type']=='assistant_message' and x['turn_id']==tid];assert len(parentReply)==1 and payload(parentReply[0])['text']==plan['finiteNativeBusinessPlan']['parentAfterTwoReceipts'] and parentReply[0]['terminal_state']=='completed'
childProofs={};expectedTarget=target_from_plan(plan)
for k in plan['finiteNativeBusinessPlan']['childDefinitions']:
 label='white' if '-white-' in k['requestKey'] else 'gray';drel=next(x for x in children if x['request_key']==k['requestKey']);at=next(x for x in attempts if x['delegation_id']==drel['delegation_id']);assert at['ordinal']==1 and at['kind']=='initial' and at['notified_at'] and at['commit_range'] is None and drel['parent_task_id']==a and drel['parent_run_id']==rid and drel['access']=='read' and drel['result_revision']==1
 inp=json.loads(at['input_ref']);assert inp=={'text':k['instructions'],'sourceKind':'delegation','parentRunId':rid,'parentTurnId':tid}
 target=json.loads(drel['target_json']);assert target['profile']==expectedTarget and target['title']==k['title'] and target['requestedAccess']==target['actualAccess']=='read' and target['strategy']=='serial' and not target.get('managed') and target['tier']=='ask'
 cid=drel['child_task_id'];ct=byT[at['child_turn_id']];assert ct['task_id']==cid and ct['status']=='completed' and ct['source_kind']=='delegation' and ct['client_input_id']=='delegate-'+at['attempt_id'] and ct['native_turn_id'] and ct['started_at'] and ct['ended_at'] and json.loads(ct['input_ref'])['text']==k['exactExpectedChildHostText']
 assert len([x for x in turns if x['task_id']==cid])==1 and rm[ct['run_id']]['generation']==1 and rm[ct['run_id']]['binding_id']==bm[cid]['binding_id']
 ctask=next(x for x in tasks if x['id']==cid);ag=next(x for x in ags if x['task_id']==cid);assert ctask['project_id']==pro and ctask['dir_id'] is None and ctask['cwd']==plan['ordinaryA']['project']['projectRoot'] and ctask['title']==k['title'] and ag['parent_task_id']==a and ag['mode']=='single'
 sel=json.loads(ag['selection_json']);assert sel['profileId']==profile and sel['model']==k['model'] and sel['driverId']=='codex-app-server' and sel['tier']=='ask' and sel['carryExtensions'] is False
 rr=[x for x in items if x['type']=='assistant_message' and x['turn_id']==ct['turn_id']];assert len(rr)==1 and rr[0]['terminal_state']=='completed' and payload(rr[0])['text']==k['fixedPlainAnswer']
 nn=[x for x in items if x['type']=='notification' and payload(x).get('attemptId')==at['attempt_id']];assert len(nn)==1 and nn[0]['task_id']==a and nn[0]['terminal_state']=='completed' and target['resultItemId']==nn[0]['item_id']
 v=payload(nn[0]);assert v['sourceKind']=='child_result' and v['delegationId']==drel['delegation_id'] and v['childTaskId']==cid and v['status']=='completed' and v['title']==k['title'] and v['summary']==k['fixedPlainAnswer'] and v['sourceItemIds']==[rr[0]['item_id']] and v['commits'] is None
 notification=byT[nw if label=='white' else ng];assert notification['task_id']==a and notification['client_input_id']=='result-'+at['attempt_id'] and notification['source_kind']=='notification'
 text='宿主子任务结果通知（来源 child_result，不是新的真人授权）。结果引用 '+nn[0]['item_id']+'；子任务 '+k['title']+' / '+cid+'，attempt 1 状态 completed。正文通过 wy_observe 领取；此通知不含新授权。'
 assert json.loads(notification['input_ref'])['text']==text and at['notified_at']==notification['accepted_at']
 if label=='white':assert drel['delivery_state']=='delivered' and notification['status']=='failed' and notification['run_id']==r2 and notification['native_turn_id'] and notification['started_at'] and notification['ended_at'] and 'Original private fixed fixture refused' in notification['error_code']
 else:assert drel['delivery_state']=='queued_for_parent' and notification['status']=='accepted' and all(notification[z]is None for z in ('run_id','native_turn_id','started_at','ended_at','error_code'))
 assert tr['protocol']['actualReceipts'][label]['childTaskId']==cid and tr['protocol']['actualReceipts'][label]['attemptId']==at['attempt_id'] and tr['protocol']['childDone'][label]['turnId']==ct['turn_id']
 childProofs[label]={'delegation':drel,'attempt':{k:v for k,v in at.items()if k!='input_ref'},'childTurn':{k:v for k,v in ct.items()if k!='input_ref'},'childInputSHA256':sha(k['exactExpectedChildHostText'].encode()),'binding':bm[cid],'nativeRun':rm[ct['run_id']],'childReplyItemId':rr[0]['item_id'],'childPlainText':k['fixedPlainAnswer'],'renderedParentResultItemId':nn[0]['item_id'],'resultPayload':v,'notificationTurn':{k:v for k,v in notification.items()if k!='input_ref'},'notificationInputSHA256':sha(text.encode()),'notificationAckCount':0}
assert len([x for x in items if x['type']=='assistant_message'])==3 and all(x['text']!=payload(i).get('text')for i in items if i['type']=='assistant_message' for x in [{'text':n['fixedAcknowledgement']}for n in plan['finiteNativeBusinessPlan']['originalResultNotifications']])
assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and not q('PRAGMA foreign_key_check')
c.execute('COMMIT');c.close();assert dig(DB)==before
# Three exact original physical native session files. Do not interpret any
# developer/base instructions; only known business text hashes and own calls.
nativeProofs={}
for task,bind in bm.items():
 sr=Path(bind['state_root']);assert sr.resolve()==sr and sr.is_relative_to(U/'agents/codex')
 matches=list((sr/'sessions').rglob('rollout-*-'+bind['native_id']+'.jsonl'));assert len(matches)==1;f=matches[0];assert f.resolve()==f;raw=f.read_bytes()
 users=[];assistants=[];calls=[];settings=[];events=[];sessionMeta=0
 for n,line in enumerate(raw.splitlines(keepends=True),1):
  x=json.loads(line);p=x.get('payload')or{}
  if x.get('type')=='session_meta':
   assert p['id']==bind['native_id'] and p['cwd']==str(P/'project-a');sessionMeta+=1
  if x.get('type')=='response_item' and p.get('role')in ('user','assistant'):
   hs=[sha(v['text'].encode())for v in p.get('content',[])if isinstance(v,dict)and isinstance(v.get('text'),str)];(users if p['role']=='user' else assistants).extend(hs)
  if x.get('type')=='response_item' and p.get('type')in ('function_call','function_call_output'):
   assert task==a and p['call_id']in proof_by_call;receipt=proof_by_call[p['call_id']]
   one={'line':n,'at':x['timestamp'],'type':p['type'],'callId':p['call_id'],'rawLineSHA256':sha(line)}
   if p['type']=='function_call':assert p['name']==receipt['name'].split('/')[1] and p['namespace']=='mcp__'+receipt['name'].split('/')[0] and json.loads(p['arguments'])==receipt['input']
   else:
    out=p['output'];assert isinstance(out,str) and re.fullmatch(r'Wall time: (?:0|[1-9][0-9]*)(?:\.[0-9]+)? seconds\nOutput:\n[^\r\n]+',out) and out.split('\n',2)[2]==receipt['contentText'];one['exactRawOutputSHA256']=sha(out.encode());one['sameActualDurableReceiptSHA256']=receipt['contentTextSHA256']
   calls.append(one)
  if x.get('type')=='event_msg' and p.get('type')=='thread_settings_applied':assert p['thread_id']==bind['native_id'];settings.append({'line':n,'at':x['timestamp'],'rawSHA256':sha(line)})
  if x.get('type')=='event_msg' and p.get('type')in ('task_started','task_complete'):events.append({'line':n,'at':x['timestamp'],'type':p['type'],'nativeTurnId':p['turn_id']})
 assert sessionMeta==1
 if task==a:
  assert users==[tr['parentEnvironmentSHA256'],plan['collaborationTextSHA256'],childProofs['white']['notificationInputSHA256']] and assistants==[sha(plan['finiteNativeBusinessPlan']['parentAfterTwoReceipts'].encode())] and len(calls)==6 and collections.Counter(v['callId']for v in calls)==dict.fromkeys(proof_by_call,2)
  assert len(settings)==3 and {x['nativeTurnId']for x in events}=={parent['native_turn_id'],byT[nw]['native_turn_id']}
 else:
  cp=next(v for v in childProofs.values()if v['binding']['task_id']==task)
  assert users==[tr['childEnvironmentSHA256'],cp['childInputSHA256']] and assistants==[sha(cp['childPlainText'].encode())] and not calls and {x['nativeTurnId']for x in events}=={cp['childTurn']['native_turn_id']}
 nativeProofs[task]={'path':str(f),'sha256':sha(raw),'bytes':len(raw),'inode':str(f.stat().st_ino),'nativeId':bind['native_id'],'userTextSHA256':users,'assistantTextSHA256':assistants,'ownCallRecords':calls,'sameThreadSettings':settings,'exactNativeTurnEvents':events}
# Original B001 contract + same exact actual project navigation from already
# archived DEV88. Prior proof is archive only, never old physical business data.
bcase=repo/'docs/里程碑/M18_Bots数字员工/验收/测试用例.md';btxt=bcase.read_text();assert '3. 查全局与项目导航并尝试原任务自然语言普通委派。' in btxt
case7=pub/'M17-M18_DEV07_20261207/initial/B/coverage-final.json';u7=next(x for x in load(case7)['cases']if x['id']=='M18-B001');assert u7['U']['status']==u7['I']['status']=='PASS'
e88=pub/'M17-M18_DEV88_20261209/actual-e1/b022-b024-actions-result.json';d88=load(e88);assert dig(e88)=='0f3f4054e6d9b367b68569d657872dee96ef7e13c6e4e502746bde384bc88dee'
assert d88['pkg']['sourceManifestSHA']==plan['currentSourceManifestSHA'] and d88['pkg']['asarSHA']==plan['package']['ASAR_SHA256'] and d88['pkg']['compiledMainSHA']==plan['package']['main_SHA256'] and d88['complete']
groupClicks=[x for x in d88['inputs']if 'open exact existing team group' in x.get('label','')];assert len(groupClicks)==3 and all(x['spec']['selector']=='[data-testid="sidebar-bot-group"]' and x['pressed'] and x['released'] and x['geometry']['finalHitTest']for x in groupClicks)
pg88=pub/'M17-M18_DEV88_20261209/actual-e1/b022-current-v2-history-choices.png';assert pg88.is_file()
e91=pub/'M17-M18_DEV91_20261209/A001-E3/actual-e/a001-ui-result.json';e93=pub/'M17-M18_DEV93_20261209/actual-continuation2/a001-ui-result.json';assert load(e91)['steps'][0]['passed'] and load(e93)['steps'][0]['passed'] and dig(e93)=='882464ef9c79be0c8fffbb41c6c5594f905ed682bc8c878d435d856c749f334a'
srcPaths=['src/main/index.ts','src/main/core/agent/delegation-service.ts','src/main/core/agent/wiring.ts','src/main/core/agent/agent-task-service.ts','src/main/core/agent/agent-run-service.ts','src/main/core/agent/agent-store.ts','src/renderer/features/bots/library.tsx','src/renderer/features/bots/project-bots.tsx','src/renderer/lib/layout/sidebar-projects.tsx','src/renderer/lib/layout/workspace.tsx','src/renderer/features/agent-tasks/agent-task-view.tsx','src/renderer/features/agent-tasks/agent-relations.tsx','src/renderer/features/skills/workspace.tsx']
source={n:dig(R/n)for n in srcPaths}
for n in source:
 if n in plan['sourceFilesExactSha256']:assert plan['sourceFilesExactSha256'][n]==source[n]
assert 'store:agentWorkspace.store,runs:agentWorkspace.runs,tasks:agentWorkspace.tasks,delegations:agentWorkspace.delegations' in (R/'src/main/index.ts').read_text()
res={'root':str(P),'immutableReadOnlyDatabase':True,'DB':{'path':str(DB),'sha256BeforeAfter':before,'inode':str(DB.stat().st_ino),'dev':str(DB.stat().st_dev),'virginSHA256':seed['DB']['sha256']},'all170Tables':tables,'deltaFromActualStartup':d,'deltaFromVirginSeed':ds,'nonOrdinary33SafetyZero':zero,'ordinaryActualCount':ordinary,'zeroBrokerDenialOrAppInvocationOrManagedWorkOrCredential':True,'exactIndependentQUnchanged':True,'original134FilesExact':True,'physicalFilesCheckedWithZeroHolders':len(files),'exactPrivateLinks':links,'isolatedTmpEmpty':str(tmp),'ports':ports,'appOwner':{'pid':pid,'birth':birth,'independentState':appStop,'group':appGroup,'normalExit':root['normalExit']},'physicalStopAllOriginalEight':stops,'allRunActivitiesFinished':activities,'all42LeasesReleased':True,'newFourRunLeases':rl,'allApplicationRunPlanMetadataExact':opproof,'allRootEvidenceSHA256':{str(x.relative_to(P)):dig(x)for x in O.iterdir() if x.is_file()},'actualTraceSixResponsesOnly':[{k:v for k,v in x.items()if k in ('stage','at','actual','tool','fixedPlainText','callId','completed')}for x in tr['requests']],'actualOriginalParentUserCompleted':{k:v for k,v in parent.items()if k!='input_ref'},'actualParentReplyItemId':parentReply[0]['item_id'],'parentPlainFixedAnswer':payload(parentReply[0])['text'],'twoActualChildCompletedAndResultCards':childProofs,'allActualOrdinaryHostToolReceipts':receiptProofs,'actualThreeNativeBindings':bs,'allFourRuns':runs,'allFourActualReadyProofs':readyProofs,'threeExactNativePhysicalRollouts':nativeProofs,'observedFailureImage':{'sha256':locks[O/'actual-only-new-ordinary-two-benign-delegations-failure.png'],'actualImageShows':['parent fixed reply','two actual completed child_result cards with result text and 查看子任务','two child sidebar session rows','任务关系 · 2','actual independent Q task','actual error and 1条子任务结果待交接'],'notActuallyClickedChildDetailOrPostResultProjectNav':True},'cause':'Original ordinary parent user turn ended completed, gen1 close was normal, both real child tasks completed. Host legitimately reopened same parent binding/native with gen2 for white notification; actual resumed session_ready and native turn started. Fixed test observer line83 incorrectly asserted one lifetime run per task; only one could be active. It refused current held notification request; host marked white delivered at native dispatch, actual notification turn failed, gray result notification accepted but never issued. No successful acknowledgement for either; no product authorization error or child failure proved. Keep all original pending/failed, never reopen/reissue.','sourceContinuity':source,'B001_adjudication':{'recommendation':'PASS original U/I/E, by same exact DEV87 package cross-fixture actual navigation and ordinary true attempt. No notification completion or inner child detail requirement in B001; do not generalize to A001.','originalSteps':[{'original':'1 打开全局 Bot 列表与两个模板区','actual':'E5 actual navigation six official Bot + team template, two top-level tabs only; no independent workflow/fixed-start/other entry','passed':True},{'original':'2 切回 Agent 设置、Skills 目录及原任务 O1','actual':'E5 actual three old entry paths/ordinary original task selection and exact profile','passed':True},{'original':'3 查全局与项目导航并尝试原任务自然语言普通委派','actual':'E5 original task project nav+one actual new natural language submission; actual parent completed and two actual completed child M14 sessions/receipts. DEV88 same exact package existing project group controls clicked in 2 separate projects, actual team group page screenshot. Original O independently creates no Bot run/member grant.','passed':True}],'priorDEV07_UI':{'path':str(case7.relative_to(repo)),'sha256':dig(case7),'U':u7['U'],'I':u7['I'],'artifacts':u7['artifacts']},'sameDEV87ActualProjectNavigation':{'path':str(e88.relative_to(repo)),'sha256':dig(e88),'package':d88['pkg'],'exactActualGroupClicks':groupClicks,'visibleActualProjectTeamPageScreenshotPath':str(pg88.relative_to(repo)),'screenshotSHA256':dig(pg88)},'boundary':'B001 proves route reachability, normal temporary delegation occurred, actual two children and no Bot work, NOT completed automatic result notification or system ACL/model quality. White failed/gray accepted retained.'},'A001_adjudication':{'recommendation':'PARTIAL; actual ordinary I and visible results substantial, no claim complete ordinary notification and child detail navigation.','steps':[{'original':'1 open ordinary Task and enable delegation','actual':'E5 actual original open and one toggle','state':'PASS'},{'original':'2 two authorized natural language independent collaborations, observe actual child receipts/sessions','actual':'Actual parent user and both child native sessions completed, real receipts/results visible; white notification dispatch accepted but failure/gray queued, actual separate child detailed UI not executed','state':'PARTIAL'},{'original':'3 view App old entry, workspace and old completed history','actual':'E5 actual old ordinary entry/workspace and archived E3/C2 actual same old completed history; no repeated baseline','state':'PASS scope'},{'original':'4 check Bot navigation and common original execution source','actual':'E5 real global navigation, DEV88 exact same ASAR real project group navigation, actual frozen index connects same original AgentWorkspace services, no managed Work by ordinary O','state':'PASS scope'}],'archivedOriginalHistory':{'DEV91':{'path':str(e91.relative_to(repo)),'sha256':dig(e91)},'DEV93':{'path':str(e93.relative_to(repo)),'sha256':dig(e93)}},'noExtraSOrModelQualityRequirements':True},'integrity':'ok','foreignKeyCheck':0,'closedNoReopenNoReissue':True,'noAppNativeOrListenerStartedByAudit':True}
out=E/'independent-E5-closed-two-children-partial.json';assert not out.exists();out.write_text(json.dumps(res,ensure_ascii=False,indent=2)+'\n');print('PASS readonly E5 170 tables, 4 actual runs/3 bindings/8 physical stops, two completed children, notification white failed+gray accepted; startup delta',len(d),'physical files',len(files),'B001 original whole recommendation; SHA',dig(out))
