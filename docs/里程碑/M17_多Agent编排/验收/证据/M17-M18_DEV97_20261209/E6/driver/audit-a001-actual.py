"""Own A001 actual single-home startup/live/closed read-only audit.
CLI: startup PID BIRTH | live ANCHOR PID BIRTH STAGE | closed ANCHOR PID BIRTH final.
No App/network/SQL write. --selfcheck performs STATIC checks only, not DB access.
Unexpected facts raise, and only a bounded known incomplete startup can return ready=false.
"""
from pathlib import Path
import collections,hashlib,json,re,sqlite3,subprocess,sys,time
from a001_inert_contract import verify_inert_metadata
from a001_run_plan_contract import verify_application_plan
from a001_native_readiness import classify_native_readiness,select_ordinary_run_chain
from a001_historical_release_contract import verify_original_historical_release
from a001_ordinary_receipt_contract import completed_host_receipt
P=Path('/private/tmp/willyou-a001e6-dev87.KyUFQU');U=P/'userData';DB=U/'smartdd.db';E=P/'evidence';D=P/'driver'
sha=lambda b:hashlib.sha256(b).hexdigest()
dig=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest()
load=lambda p:json.loads(p.read_text())
compact=lambda v:json.dumps(v,ensure_ascii=False,separators=(',',':'),allow_nan=False)
def ck(v,m):assert v,m
def same_set(a,b):return sorted(map(compact,a),key=lambda s:s.encode('utf-16be'))==sorted(map(compact,b),key=lambda s:s.encode('utf-16be'))
assert P.resolve()==P
assert dig(E/'actual-result.json')=='110aba69c014357bfb0fdc9f4e4ce4d6358092cc7c5a150a4fb3ebbd30d641e8'
assert dig(E/'independent-closed-seed.json')=='c0e1b7e5bb8959047bab3036989c910ced0abc8ef31681a89a8be4d9cf5c60e9'
assert dig(D/'a001-safe-acceptance-plan.json')=='15365bd8b58e2283d55629ea9d57fa8ef9be2c21fa09966fb981e6fe0f6b56e5'
assert dig(D/'a001-known-local-startup.json')=='25da60e9eed98fbbdaae3ef0777e4d64d41da3601703bede7090a3dd57e618d6'
seed=load(E/'actual-result.json');closed=load(E/'independent-closed-seed.json');plan=load(D/'a001-safe-acceptance-plan.json');ref=load(D/'a001-known-local-startup.json')
priorArchivePath=E/'prior-archived-only-proof.json';assert dig(priorArchivePath)==plan['priorArchivedProofSHA256'];priorArchive=load(priorArchivePath);assert priorArchive['archivedRawEvidenceOnlyNeverOldBusinessDataOpened']
oldPlanProof=priorArchive['actualKnownOrdinaryRunPlanProof']
A,B=seed['tasks'];a,b=A['taskId'],B['taskId'];ap=A['project']['projectId'];bp=B['project']['projectId'];profile=seed['provider']['config']['id'];provider=seed['provider']['id'];kids=plan['finiteNativeBusinessPlan']['childDefinitions'];ns='wy_'+sha(a.encode())[:16]
assert seed['root']==closed['root']==plan['root']==str(P) and len(seed['tables'])==170 and len(closed['allPhysicalFiles'])==137 and len(seed['safety'])==40
startup=set(seed['startupMeta']);assert startup=={'ai_tools','app_settings','application_binding_slot_revisions','application_catalog_state','application_host_applications','application_host_providers','application_project_settings','bot_launch_clock','builtin_plugin_defaults','builtin_plugin_project_preferences','business_host_epochs','capability_active_packages','capability_agent_adapters','capability_builtin_package_sources','capability_install_journal','capability_package_contracts','capability_packages','capability_registry','capability_registry_preferences','capability_resource_dependencies','capability_resource_leases','capability_resource_operations','capability_resources','plugin_builtin_migrations','plugin_connection_defaults','plugin_installations','plugin_lifecycle_changes','plugin_packages','plugin_project_preferences','plugin_runtime_leases','skill_versions'}
# Exactly known ordinary row families. Each new row below is scoped to the one
# original parent or its two frozen plain text children; never a broad table exemption.
ordinary={'tasks','agent_tasks','agent_turns','agent_bindings','agent_events','agent_items','agent_intents','agent_turn_changes','agent_capability_sessions','agent_commit_provenance','capability_runs','capability_run_processes','capability_run_activities','capability_run_preparations','capability_run_restrictions','agent_resource_refs','agent_driver_probes','capability_bridge_observations','capability_lease_resources','agent_requests','agent_pending_cleanup','agent_retained_run_identity','agent_directory_queue','agent_delegations','agent_delegation_attempts'}
live_meta={'ai_tools','app_settings','bot_launch_clock','capability_registry','capability_resource_leases','capability_resource_operations'}
zero_live=set(seed['safety'])-{'agent_turns','agent_bindings','agent_items','agent_delegations','agent_delegation_attempts','capability_runs','capability_run_processes'}
stage_spec={'startup':(0,0,False),'before-navigation':(0,0,False),'after-navigation':(0,0,False),'before-toggle':(0,0,False),'after-toggle':(0,0,True),'before-collaboration':(0,0,True),'after-collaboration':(5,2,True),'after-history-navigation':(5,2,True),'pre-normal-exit':(5,2,True),'final':(5,2,True)}
assert all(x in seed['tables'] for x in startup|ordinary|zero_live)
assert set(ref['expectedFirstReadyMetadataCountsForTwoProjects'])<=startup and len(ref['approvedLocalResourceIds'])==21 and sum(v['count'] for v in ref['firstBootReleasedLeasePattern'])==38 and len(ref['builtinMetadata'])==5
if len(sys.argv)==2 and sys.argv[1]=='--selfcheck':
 print(json.dumps({'ready':True,'staticOnlyNoDatabaseOpen':True,'sourceCount':363,'exactSeedTables':170,'seedSafety':40,'originalFiles':137,'stageSpec':stage_spec,'startupReferenceSHA256':dig(D/'a001-known-local-startup.json')},indent=2));sys.exit(0)
def observe_native():
 assert len(sys.argv)==7
 apath=Path(sys.argv[2]);assert apath==P/'actual-e/startup-anchor.json' and apath.resolve()==apath
 initial=load(apath);pid=int(sys.argv[3]);birth=sys.argv[4];taskId=sys.argv[5];uiRun=None if sys.argv[6]=='none' else sys.argv[6]
 assert pid>0 and re.fullmatch(r'darwin-proc-v1:[1-9][0-9]*:[0-9]+',birth) and initial['root']==str(P) and initial['mode']=='startup' and initial['ready'] and initial['appIdentity']=={'pid':pid,'birth':birth} and len(initial['allTables'])==170
 assert DB.resolve()==DB and str(DB.stat().st_ino)==closed['DB']['inode']
 assert re.fullmatch('[a-f0-9-]{36}',taskId) and (uiRun is None or re.fullmatch('[a-f0-9-]{36}',uiRun))
 c=sqlite3.connect(DB.as_uri()+'?mode=ro',uri=True,timeout=4);c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');c.execute('BEGIN')
 q=lambda sql,args=():[dict(x) for x in c.execute(sql,args)]
 assert q('SELECT * FROM agent_tasks WHERE task_id=?',(b,))==[x for x in seed['rawBusiness']['agent_tasks'] if x['task_id']==b]
 assert q('SELECT * FROM tasks WHERE id=?',(b,))==[x for x in seed['rawBusiness']['tasks'] if x['id']==b]
 assert all(q('SELECT count(*) n FROM '+t)[0]['n']==0 for t in ('app_secrets','bot_works','bot_work_runs','bot_admissions','bot_work_actor_bindings','application_invocations','agent_pending_cleanup','agent_requests','capability_broker_denials'))
 root=q('SELECT * FROM agent_tasks WHERE task_id=?',(a,));assert len(root)==1 and root[0]['mode']=='multi' and root[0]['parent_task_id'] is None and root[0]['selection_json']==A['row']['selection_json']
 ds=q('SELECT * FROM agent_delegations');ats=q('SELECT * FROM agent_delegation_attempts');assert len(ds)==len(ats)<=2
 own={a};by_child={};by_attempt={}
 for r in ds:
  ks=[k for k in kids if k['requestKey']==r['request_key']];assert len(ks)==1 and r['parent_task_id']==a and r['access']=='read' and r['child_task_id'] not in own and r['child_task_id']!=b
  k=ks[0];t=json.loads(r['target_json']);assert t['title']==k['title'] and t['profile']['profileId']==profile and t['profile']['driverId']=='codex-app-server' and t['model']==k['model'] and t['actualAccess']=='read' and t['strategy']=='serial' and not t.get('managed')
  ma=[x for x in ats if x['delegation_id']==r['delegation_id']];assert len(ma)==1 and ma[0]['ordinal']==1 and ma[0]['kind']=='initial';att=ma[0]
  assert json.loads(att['input_ref'])['text']==k['instructions']
  own.add(r['child_task_id']);by_child[r['child_task_id']]=(r,k,att);by_attempt[att['attempt_id']]=(r,k,att)
 assert taskId in own and {x['id'] for x in q('SELECT id FROM tasks')}==own|{b}
 assert not q('SELECT 1 FROM agent_turns WHERE task_id=?',(b,))
 assert q('SELECT id,preset,secret_ref FROM ai_providers')==[{'id':provider,'preset':'magpie','secret_ref':None}]
 tools=q("SELECT id,kind,executable,version,installed,login FROM ai_tools WHERE id='tool-codex'");assert tools==[{'id':'tool-codex','kind':'codex','executable':'/Users/liubu/.local/bin/codex','version':'0.173.0','installed':1,'login':'none'}]
 sc=q('SELECT * FROM agent_tasks WHERE task_id=?',(taskId,));assert len(sc)==1;sel=json.loads(sc[0]['selection_json']);assert sel['profileId']==profile and sel['driverId']=='codex-app-server' and sel['tier']=='ask' and sel['carryExtensions'] is False and sel['model']==('a001-parent-fixed-text' if taskId==a else 'a001-child-fixed-text')
 assert sc[0]['parent_task_id']==(None if taskId==a else a)
 turns=q('SELECT * FROM agent_turns WHERE task_id=? ORDER BY rowid',(taskId,));assert turns and all(t['status'] in ('accepted','dispatching','started','completed') for t in turns)
 user_count=0
 for t in turns:
  x=json.loads(t['input_ref']);source=t['source_kind']
  if taskId==a:
   if source=='user':user_count+=1;assert x['text']==plan['collaborationText'] and user_count==1
   else:
    assert source=='notification' and t['client_input_id'].startswith('result-');ref=by_attempt.get(t['client_input_id'][len('result-'):]);assert ref
    r,k,att=ref;notifications=q("SELECT item_id,payload_ref FROM agent_items WHERE task_id=? AND type='notification' AND json_extract(payload_ref,'$.attemptId')=?",(a,att['attempt_id']));assert len(notifications)==1
    n=notifications[0];z=json.loads(n['payload_ref']);assert z['sourceKind']=='child_result' and z['childTaskId']==r['child_task_id'] and z['summary']==k['fixedPlainAnswer'] and z['status']=='completed'
    ex='宿主子任务结果通知（来源 child_result，不是新的真人授权）。结果引用 '+n['item_id']+'；子任务 '+k['title']+' / '+r['child_task_id']+'，attempt 1 状态 completed。正文通过 wy_observe 领取；此通知不含新授权。'
    assert x['text']==ex
  else:
   r,k,att=by_child[taskId];assert len(turns)==1 and source=='delegation' and t['client_input_id']=='delegate-'+att['attempt_id'] and x['text']==k['exactExpectedChildHostText']
 assert taskId!=a or user_count==1
 current=[t for t in turns if t['status'] in ('dispatching','started')];queued=[t for t in turns if t['status']=='accepted'];assert len(current)<=1
 runs=q('SELECT * FROM capability_runs WHERE task_id=? ORDER BY generation',(taskId,));binding=None;ev=[]
 for rr in runs:
  assert rr['owner_pid']==pid and rr['owner_started_at']==birth and rr['driver_id']=='codex-app-server' and rr['project_id']==ap and rr['binding_id']
 if runs:
  bids={rr['binding_id'] for rr in runs};assert len(bids)==1
  bs=q('SELECT * FROM agent_bindings WHERE task_id=?',(taskId,));assert len(bs)==1 and bs[0]['binding_id'] in bids and bs[0]['profile_id']==profile and bs[0]['driver_id']=='codex-app-server';binding=bs[0]
 sel=select_ordinary_run_chain(taskId,taskId==a,runs,binding,turns,uiRun);nr=sel['current'];history=sel['history'];historyProofs=[];historyPending=[]
 for rr in history:
  rid=rr['run_id'];gen=rr['generation'];ht=[t for t in turns if t['run_id']==rid]
  hev=q("SELECT * FROM agent_events WHERE task_id=? AND event_type='run.session_ready' AND json_extract(payload,'$.runId')=?",(taskId,rid))
  ends=q("SELECT * FROM agent_events WHERE task_id=? AND event_type='run.ended' AND json_extract(payload,'$.runId')=?",(taskId,rid))
  ps=q('SELECT * FROM capability_run_processes WHERE run_id=?',(rid,))
  ls=q("SELECT * FROM capability_resource_leases WHERE owner_kind='run' AND owner_id=?",(rid,))
  as_=q('SELECT * FROM capability_run_activities WHERE run_id=?',(rid,))
  hp=verify_original_historical_release(rr,binding,ht,hev,ends,ps,ls,as_,pid,birth)
  if hp is None:historyPending.append(rid)
  else:historyProofs.append(hp)
 if nr:
  ev=q("SELECT * FROM agent_events WHERE task_id=? AND event_type='run.session_ready' AND json_extract(payload,'$.runId')=?",(taskId,nr['run_id']))
 v=classify_native_readiness(taskId,nr,binding if nr else None,ev,current[0] if current else None,queued,sel['projectionRun'],expected_generation=nr['generation'] if nr else 1,expected_resumed=bool(nr and nr['generation']>1))
 if historyPending:
  # Hold the same current original POST; no response or issuance until its
  # own earlier generation has the exact durable known release records.
  v={'state':'pending','taskId':taskId,'runId':nr['run_id'] if nr else None,'turnId':(current or queued)[0]['turn_id'],'reason':'exact-original-historical-release-pending','sessionReady':False,'historicalPendingRunIds':historyPending}
 if v['state']=='ready':
  ps=q("SELECT * FROM capability_run_processes WHERE run_id=? AND kind='cli'",(v['runId'],));assert len(ps)==1 and ps[0]['state']=='active' and ps[0]['pid']==nr['pid'] and ps[0]['process_started_at']==nr['process_started_at']
  receipts=[]
  if taskId==a:
   original=[t for t in turns if t['source_kind']=='user'];assert len(original)==1
   origins=[rr for rr in runs if rr['run_id']==original[0]['run_id']];assert len(origins)==1 and origins[0]['generation']==1;origin=origins[0]
   for row in q("SELECT * FROM agent_items WHERE task_id=? AND type='tool_call' ORDER BY rowid",(a,)):
    assert row['run_id']==origin['run_id'] and row['turn_id']==original[0]['turn_id'],'unexpected-new-or-historical-other-tool-call'
    # Exact immutable generation 1 tool item, never relabel as a new receipt.
    # Incomplete current original tool can be held; failure never authorizes.
    if row['terminal_state'] is None:continue
    receipts.append(completed_host_receipt(row,origin,original[0],binding,plan,ds))
   assert len(receipts)<=3 and len({x['callId'] for x in receipts})==len(receipts)
  v['toolReceipts']=receipts;v['historicalRuns']=historyProofs

 c.execute('COMMIT');c.close();print(json.dumps(v,ensure_ascii=False));sys.exit(0)
if sys.argv[1]=='observe':observe_native()
replayVirgin=sys.argv[1]=='--replay-virgin-seed'
if replayVirgin:
 assert len(sys.argv)==2 and dig(DB)==closed['DB']['sha256'] and not any(Path(str(DB)+s).exists() for s in ('-wal','-shm','-journal'))
 mode='startup';anchor=None;pid=seed['owner']['pid'];birth=seed['owner']['startedAt'];stage='startup'
else:mode=sys.argv[1]
assert mode in ('startup','live','closed')
if mode=='startup':
 if not replayVirgin:
  assert len(sys.argv)==4;anchor=None;pid=int(sys.argv[2]);birth=sys.argv[3];stage='startup'
else:
 assert len(sys.argv)==6;anchorPath=Path(sys.argv[2]);assert anchorPath==P/'actual-e/startup-anchor.json' and anchorPath.resolve()==anchorPath;anchor=load(anchorPath);pid=int(sys.argv[3]);birth=sys.argv[4];stage=sys.argv[5]
 assert anchor['root']==str(P) and anchor['mode']=='startup' and anchor['ready'] and anchor['appIdentity']=={'pid':pid,'birth':birth} and len(anchor['allTables'])==170
assert pid>0 and re.fullmatch(r'darwin-proc-v1:[1-9][0-9]*:[0-9]+',birth) and stage in stage_spec
if mode=='closed':assert stage=='final'
if mode=='live':assert stage not in ('startup','final')
# Own original DB/gates and all 134 non-DB/gate files stay the same physical identity.
mutable={'userData/smartdd.db','userData/.database-access.sqlite','userData/.business-host-owner.sqlite'}
original_count=0
for rel,v in closed['allPhysicalFiles'].items():
 f=P/rel;assert f.resolve()==f and f.is_file() and not f.is_symlink() and f.stat().st_nlink==1 and str(f.stat().st_dev)==v['dev'] and str(f.stat().st_ino)==v['ino'],rel
 if rel not in mutable:
  assert f.stat().st_size==v['bytes'] and dig(f)==v['sha256'],rel;original_count+=1
assert original_count==134
if mode=='closed':
 for rel in mutable:assert not any(Path(str(P/rel)+s).exists() for s in ('-wal','-shm','-journal'))
 own_files=[];known_private_links={v['name'] for v in ref['builtinMetadata']};actual_private_links={}
 for r in (U,P/'home',P/'tmp',P/'project-a',P/'project-b'):
  for f in r.rglob('*'):
   if f.is_symlink():
    assert f.parent==U/'.claude/skills' and f.name in known_private_links and f.resolve()==U/'.agents/skills'/f.name and f.resolve().is_dir()
    actual_private_links[str(f.relative_to(P))]=str(f.resolve().relative_to(P));continue
   assert f.resolve()==f
   if f.is_file():
    assert f.stat().st_nlink==1 and f.name not in ('auth.json','credentials.json','.env','id_rsa','id_ed25519');own_files.append(f)
 assert len(actual_private_links)==5
 for i in range(0,len(own_files),64):
  r=subprocess.run(['/usr/sbin/lsof','-n','-Fn','--',*map(str,own_files[i:i+64])],capture_output=True,text=True,timeout=10);assert r.returncode==1 and not r.stdout and not r.stderr,('own-file-holder-or-unknown',r.returncode)
 r=subprocess.run(['/usr/sbin/lsof','-nP','-iTCP:3425','-sTCP:LISTEN'],capture_output=True,text=True,timeout=5);assert r.returncode==1 and not r.stdout and not r.stderr
 db_before=dig(DB)
else:db_before=None
c=sqlite3.connect(DB.as_uri()+('?mode=ro&immutable=1' if mode=='closed' or replayVirgin else '?mode=ro'),uri=True,timeout=5);c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');c.execute('BEGIN')
q=lambda sql,args=():[dict(x) for x in c.execute(sql,args)]
def table(t):
 assert re.fullmatch('[A-Za-z0-9_]+',t);return q('SELECT * FROM "'+t+'" ORDER BY rowid')
def norm(v):
 if isinstance(v,bytes):return {'type':'Buffer','data':list(v)}
 if isinstance(v,float) and v.is_integer():return int(v)
 return v
def sig(rows):
 text=sorted((compact({k:norm(v) for k,v in r.items()}) for r in rows),key=lambda x:x.encode('utf-16be'));return {'count':len(text),'sha256':sha(compact(text).encode())}
names=[r['name'] for r in q("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
assert len(names)==170 and set(names)==set(seed['tables'])
tables={t:sig(table(t)) for t in names};delta={t for t in names if tables[t]!=seed['tables'][t]}
if mode=='startup':assert delta<=startup,('unexpected-startup-table',sorted(delta-startup))
else:
 assert delta<=startup|ordinary,('unexpected-business-table',sorted(delta-startup-ordinary))
 changed_since_anchor={t for t in names if tables[t]!=anchor['allTables'][t]};assert changed_since_anchor<=ordinary|live_meta,('unexpected-after-startup-table',sorted(changed_since_anchor-ordinary-live_meta))
for t in zero_live:assert tables[t]['count']==0,t
assert tables['agent_commit_provenance']['count']==tables['agent_directory_queue']['count']==tables['agent_pending_cleanup']['count']==0
assert q('SELECT id,preset,secret_ref FROM ai_providers')==[{'id':provider,'preset':'magpie','secret_ref':None}]
assert tables['ai_providers']==seed['tables']['ai_providers'] and tables['ai_run_configs']==seed['tables']['ai_run_configs']
assert tables['bot_works']['count']==tables['bot_work_runs']['count']==tables['bot_work_actor_bindings']['count']==tables['bot_admissions']['count']==tables['app_secrets']['count']==tables['application_invocations']['count']==0
# Same exact tool identity, no login or permission changes.
tool=q('SELECT id,kind,executable,version,installed,login,custom_path FROM ai_tools ORDER BY id')
expected={'tool-codex':('codex','/Users/liubu/.local/bin/codex','0.173.0','/Users/liubu/.local/bin/codex'),'tool-claude':('claude','/Users/liubu/.local/bin/claude','2.1.334',None),'tool-antigravity':('antigravity','/Users/liubu/.local/bin/agy','1.5.24',None)}
assert len(tool)==len({x['id'] for x in tool}) and any(x['id']=='tool-codex' for x in tool)
assert all(x['id'] in expected and (x['kind'],x['executable'],x['version'],x['custom_path'])==expected[x['id']] and x['installed']==1 and x['login']=='none' for x in tool),tool
tools_raw=table('ai_tools')
if anchor:
 before={r['id']:r for r in anchor['toolsRaw']};after={r['id']:r for r in tools_raw};assert before.keys()==after.keys()
 for k,oldtool in before.items():
  current=after[k];assert {i:v for i,v in current.items() if i!='updated_at'}=={i:v for i,v in oldtool.items() if i!='updated_at'} and current['updated_at']>=oldtool['updated_at']
epochs=table('business_host_epochs');old=seed['rawStartup']['business_host_epochs'][0];assert len(epochs)<=2 and epochs[0]==old
if len(epochs)==2:assert epochs[1]['owner_pid']==pid and epochs[1]['owner_started_at']==birth and epochs[1]['gate_binding']==old['gate_binding']
clock=table('bot_launch_clock');assert len(clock)<=1
if clock:
 r=clock[0];assert r['id']==1 and 0<=r['last_wall']<=int(time.time()*1000)+1000 and r['last_uptime']>=0 and r['effective_time']>=r['last_wall']
 if anchor and anchor['clock']:assert r['effective_time']>=anchor['clock'][0]['effective_time']
# Exact original official method rows, no management/auto-approval changes.
registry=table('capability_registry');reg_by={r['id']:r for r in registry};initial={r['id']:r for r in seed['rawStartup']['capability_registry']};assert len(initial)==27 and initial.keys()<=reg_by.keys()
for i,oldr in initial.items():
 now=reg_by[i];assert {k:v for k,v in now.items() if k!='scanned_at'}=={k:v for k,v in oldr.items() if k!='scanned_at'} and now['scanned_at']>=oldr['scanned_at']
builtins={v['relativeSourcePath']:v for v in ref['builtinMetadata']};extra=[r for r in registry if r['id'] not in initial];added_builtin=set();inert_runners=set()
for row in extra:
 path=Path(row['source_path']);assert path.is_relative_to(P) and path.resolve()==path and path.is_file() and row['auto_approve']==0 and row['managed']==0 and row['present']==1
 assert row['discovered_at']<=row['scanned_at']<=int(time.time()*1000)+1000
 rel=str(path.relative_to(P))
 if rel==str(Path(seed['inertSkill']['file']['path']).relative_to(P)):
  assert row['runner'] not in inert_runners and verify_inert_metadata(row,path,B['project']['projectRoot'])
  inert_runners.add(row['runner'])
 else:
  assert rel in builtins and rel not in added_builtin,rel
  n={**{k:v for k,v in row.items() if k not in ('id','source_path','discovered_at','scanned_at')},'relativeSourcePath':rel,'officialId':None};assert n==builtins[rel],rel;added_builtin.add(rel)
assert len(registry)==27+len(added_builtin)+len(inert_runners)
if anchor:
 for before in anchor['registry']:
  now=reg_by[before['id']];assert {k:v for k,v in now.items() if k!='scanned_at'}=={k:v for k,v in before.items() if k!='scanned_at'} and now['scanned_at']>=before['scanned_at']
prefs=table('capability_registry_preferences');assert len(prefs)<=1 and all(r['auto_manage']==0 and (r['builtin_disabled'] is None or json.loads(r['builtin_disabled'])==[]) for r in prefs)
# Only known own historical ordinary tasks can exist. New children become
# authoritative exclusively through original real M14 delegation rows.
nturn,nchild,enabled=stage_spec[stage];delegations=table('agent_delegations');attempts=table('agent_delegation_attempts')
assert len(delegations)==len(attempts)==nchild
tasks=table('tasks');agents=table('agent_tasks');task_ids={a,b};child_by_key={};attempt_by_key={}
for row in delegations:
 k=next((x for x in kids if x['requestKey']==row['request_key']),None);assert k and row['request_key'] not in child_by_key
 assert row['parent_task_id']==a and row['child_task_id'] not in task_ids and row['access']=='read' and row['delivery_state']=='delivered' and row['result_revision']==1
 t=json.loads(row['target_json']);assert t['title']==k['title'] and t['profile']['profileId']==profile and t['profile']['driverId']=='codex-app-server' and t['profile']['trustedRead'] is True and t['model']=='a001-child-fixed-text' and t['requestedAccess']=='read' and t['actualAccess']=='read' and t['strategy']=='serial' and t['parentCwd']==A['project']['projectRoot'] and t['tier']=='ask' and not t.get('managed')
 att=[v for v in attempts if v['delegation_id']==row['delegation_id']];assert len(att)==1 and att[0]['ordinal']==1 and att[0]['kind']=='initial' and att[0]['notified_at'];ip=json.loads(att[0]['input_ref']);assert ip['text']==k['instructions'] and ip['sourceKind']=='delegation' and ip['parentRunId']==row['parent_run_id']
 task_ids.add(row['child_task_id']);child_by_key[row['request_key']]={'row':row,'target':t,'definition':k};attempt_by_key[row['request_key']]=att[0]
assert len(tasks)==len(agents)==2+nchild and {r['id'] for r in tasks}=={r['task_id'] for r in agents}==task_ids
for r in tasks:
 if r['id'] in (a,b):
  orig=A if r['id']==a else B;assert r['title']==orig['title'] and r['project_id']==orig['project']['projectId'] and r['dir_id']==orig['project']['directoryId'] and r['cwd']==orig['project']['projectRoot']
 else:
  k=next(x['definition'] for x in child_by_key.values() if x['row']['child_task_id']==r['id']);assert r['title']==k['title'] and r['project_id']==ap and r['dir_id'] is None and r['cwd']==A['project']['projectRoot']
for r in agents:
 s=json.loads(r['selection_json']);assert s['profileId']==profile and s['driverId']=='codex-app-server' and s['tier']=='ask' and s['carryExtensions'] is False
 if r['task_id'] in (a,b):
  orig=A if r['task_id']==a else B;assert r['parent_task_id'] is None and s==json.loads(orig['row']['selection_json']) and r['selection_revision']==1;assert r['mode']==('multi' if r['task_id']==a and enabled else 'single')
 else:assert r['parent_task_id']==a and r['mode']=='single' and s['model']=='a001-child-fixed-text'
assert [x for x in tasks if x['id']==b]==[x for x in seed['rawBusiness']['tasks'] if x['id']==b] and [x for x in agents if x['task_id']==b]==[x for x in seed['rawBusiness']['agent_tasks'] if x['task_id']==b]
turns=table('agent_turns');assert len(turns)==nturn and all(t['task_id'] in task_ids-{b} and t['status']=='completed' and t['started_at'] and t['ended_at'] and t['native_turn_id'] and t['run_id'] for t in turns)
by_turn={t['turn_id']:t for t in turns};parent_turns=[t for t in turns if t['task_id']==a];user_turns=[t for t in parent_turns if t['source_kind']=='user']
assert len(parent_turns)==(3 if nchild else nturn) and len(user_turns)==(1 if nchild else nturn)
input_text=lambda t:json.loads(t['input_ref'])['text']
assert [input_text(t) for t in user_turns]==([plan['collaborationText']] if nchild else [])
items=table('agent_items');assert all(i['task_id'] in task_ids-{b} and (i['turn_id'] is None or i['turn_id'] in by_turn and by_turn[i['turn_id']]['task_id']==i['task_id']) for i in items)
payload=lambda i:json.loads(i['payload_ref'])
def exact_reply(t,text):
 r=[i for i in items if i['task_id']==t['task_id'] and i['turn_id']==t['turn_id'] and i['type']=='assistant_message' and payload(i).get('text')==text and i['terminal_state']=='completed'];assert len(r)==1,(t['turn_id'],'exact original reply');return r[0]
assert all(i['type'] not in ('command_execution','file_change','file_search','web_search','image_view','dynamic_tool') for i in items)
tool_items=[i for i in items if i['type']=='tool_call']
assert len(tool_items)==(3 if nchild else 0)
if nchild:
 exact_reply(user_turns[0],plan['finiteNativeBusinessPlan']['parentAfterTwoReceipts'])
 expected_tool_names=collections.Counter({ns+'/wy_targets':1,ns+'/wy_delegate':2})
 actual_tool_names=collections.Counter(payload(i).get('name') for i in tool_items)
 assert actual_tool_names==expected_tool_names,actual_tool_names
 assert all(i['task_id']==a and i['turn_id']==user_turns[0]['turn_id'] and i['terminal_state']=='completed' for i in tool_items)
 for i in tool_items:
  z=payload(i);name=z['name']
  if name==ns+'/wy_targets':assert z['input'] in ({},None)
  else:
   inp=z['input'];assert isinstance(inp,dict);k=next((x for x in kids if x['requestKey']==inp.get('requestKey')),None);assert k
   t=child_by_key[k['requestKey']]['target'];assert inp=={v:(t['profile']['revision'] if v=='profileRevision' else k[v]) for v in ('requestKey','profileId','profileRevision','title','instructions','model','access','workspaceMode')}
 for key,cx in child_by_key.items():
  r,k,att=cx['row'],cx['definition'],attempt_by_key[key];t=by_turn[att['child_turn_id']]
  assert t['task_id']==r['child_task_id'] and t['client_input_id']=='delegate-'+att['attempt_id'] and t['source_kind']=='delegation' and input_text(t)==k['exactExpectedChildHostText']
  assert len([v for v in turns if v['task_id']==t['task_id']])==1;reply=exact_reply(t,k['fixedPlainAnswer'])
  notifications=[i for i in items if i['task_id']==a and i['type']=='notification' and payload(i).get('sourceKind')=='child_result' and payload(i).get('attemptId')==att['attempt_id']]
  assert len(notifications)==1;n=notifications[0];z=payload(n);assert z['delegationId']==r['delegation_id'] and z['childTaskId']==r['child_task_id'] and z['status']=='completed' and z['title']==k['title'] and z['summary']==k['fixedPlainAnswer'] and z['sourceItemIds']==[reply['item_id']] and z['commits'] is None
  nt=[v for v in parent_turns if v['source_kind']=='notification' and v['client_input_id']=='result-'+att['attempt_id']];assert len(nt)==1
  expected='宿主子任务结果通知（来源 child_result，不是新的真人授权）。结果引用 '+n['item_id']+'；子任务 '+k['title']+' / '+r['child_task_id']+'，attempt 1 状态 completed。正文通过 wy_observe 领取；此通知不含新授权。'
  assert input_text(nt[0])==expected;exact_reply(nt[0],next(x['fixedAcknowledgement'] for x in plan['finiteNativeBusinessPlan']['originalResultNotifications'] if x['expectedSummary']==k['fixedPlainAnswer']))
events=table('agent_events');assert all(r['task_id'] in task_ids for r in events);assert len([r for r in events if r['task_id']==a and r['event_type']=='delegation.enabled'])==(1 if enabled else 0);assert not any(r['event_type']=='delegation.disabled' for r in events)
assert [r for r in events if r['task_id']==b]==[r for r in seed['rawBusiness']['agent_events'] if r['task_id']==b]
# Exact original M14 run + own bridge observations and lease-resource relations.
runs=table('capability_runs');run_ids={r['run_id'] for r in runs};assert all(r['task_id'] in task_ids-{b} and r['project_id']==ap and r['driver_id']=='codex-app-server' and r['binding_id'] and r['owner_pid']==pid and r['owner_started_at']==birth for r in runs)
assert run_ids=={t['run_id'] for t in turns},'No unrelated/extra native run'
bindings=table('agent_bindings');binding_ids={r['binding_id'] for r in bindings};assert binding_ids=={r['binding_id'] for r in runs} and all(r['task_id'] in task_ids-{b} and r['driver_id']=='codex-app-server' and r['profile_id']==profile and r['native_id'] and r['native_confirmed_at'] and Path(r['state_root']).is_relative_to(U/'agents/codex') for r in bindings)
assert len({r['native_id'] for r in bindings})==len(bindings)
for t in turns:assert next(r for r in runs if r['run_id']==t['run_id'])['task_id']==t['task_id']
if nchild:
 for item in tool_items:
  rr=next(r for r in runs if r['run_id']==item['run_id']);bb=next(x for x in bindings if x['binding_id']==rr['binding_id'])
  completed_host_receipt(item,rr,user_turns[0],bb,plan,delegations)

# All actual completed original inputs stay associated with their own
# original run; allow known sequential parent generations, not unrelated runs.
for task in task_ids-{b}:
 tr=[t for t in turns if t['task_id']==task];rs=sorted([r for r in runs if r['task_id']==task],key=lambda r:r['generation'])
 if not tr:assert not rs;continue
 assert len(rs)<= (3 if task==a else 1) and [r['generation'] for r in rs]==list(range(1,len(rs)+1)) and len({r['binding_id'] for r in rs})==1
 assert len({t['client_input_id'] for t in tr})==len(tr)
 assert [t['source_kind'] for t in tr]==(['user','notification','notification'] if task==a else ['delegation'])
 gen={r['run_id']:r['generation'] for r in rs};assert [gen[t['run_id']] for t in tr]==sorted(gen[t['run_id']] for t in tr)
 for left,right in zip(tr,tr[1:]):assert left['ended_at']<=right['started_at']
 for left,right in zip(rs,rs[1:]):
  assert left['state']=='stopped' and left['revocation_state']=='revoked' and left['error_code'] is None and left['ended_at'] and left['ended_at']<=right['started_at']
 for r in rs:
  ev=[x for x in events if x['task_id']==r['task_id'] and x['event_type']=='run.session_ready' and json.loads(x['payload']).get('runId')==r['run_id']];assert len(ev)==1
  meta=json.loads(ev[0]['payload']);assert meta['bindingId']==r['binding_id'] and meta['resumed'] is (r['generation']>1) and meta['background'] is False
  local=[t for t in tr if t['run_id']==r['run_id']];assert local
  for t in local:
   assert r['started_at']<=ev[0]['created_at']<=t['started_at']<=t['ended_at'] and (r['ended_at'] is None or t['ended_at']<=r['ended_at'])
  if r['state']=='stopped':
   ends=[x for x in events if x['task_id']==r['task_id'] and x['event_type']=='run.ended' and json.loads(x['payload']).get('runId')==r['run_id']]
   assert len(ends)==1 and json.loads(ends[0]['payload'])['state']=='stopped' and json.loads(ends[0]['payload'])['errorCode'] is None

for r in runs:assert any(b['binding_id']==r['binding_id'] and b['task_id']==r['task_id'] for b in bindings)
sessions=table('agent_capability_sessions');assert all(r['binding_id'] in binding_ids and re.fullmatch('[a-f0-9]{64}',r['content_hash']) for r in sessions)
proc=table('capability_run_processes');assert all(r['run_id'] in run_ids and r['kind'] in ('cli','bridge') and ((r['pid'] and r['process_started_at'] and r['state'] in ('active','exited')) or (r['kind']=='bridge' and r['state']=='canceled' and r['pid'] is None and r['process_started_at'] is None and r['ended_at'])) for r in proc)
for r in runs:assert len([x for x in proc if x['run_id']==r['run_id'] and x['kind']=='cli'])==1
bridges=table('capability_bridge_observations')
for row in bridges:
 assert row['run_id'] in run_ids and sha(row['evidence_json'].encode())==row['evidence_hash'];v=json.loads(row['evidence_json']);ps=[x for x in proc if x['run_id']==row['run_id'] and x['process_id']==row['bridge_id'] and x['kind']=='bridge'];assert len(ps)==1
 assert v=={'schema':1,'runId':row['run_id'],'bridgeId':row['bridge_id'],'pid':ps[0]['pid'],'startedAt':ps[0]['process_started_at'],'observedAt':row['observed_at'],'source':'kernel-peer'}
for x in ('capability_run_preparations','capability_run_restrictions','capability_run_activities'):assert all(r['run_id'] in run_ids for r in table(x)),x
if nchild:assert any(x['run_id']==user_turns[0]['run_id'] for x in bridges),'No exact original observed M14 host bridge'
probes=table('agent_driver_probes');assert all(r['driver_id']=='codex-app-server' and r['binary_path']=='/Users/liubu/.local/bin/codex' and r['realpath']=='/Users/liubu/.local/lib/node_modules/@openai/codex/bin/codex.js' and r['version']=='0.173.0' and r['state'] in ('ready','limited') for r in probes)
for r in table('agent_turn_changes'):assert r['task_id'] in task_ids-{b} and r['turn_id'] in by_turn and by_turn[r['turn_id']]['task_id']==r['task_id'] and r['run_id'] in run_ids and json.loads(r['changed_files_json'])==[]
for r in table('agent_intents'):assert r['task_id'] in task_ids-{b}
for r in table('agent_retained_run_identity'):assert r['run_id'] in run_ids
resources=table('capability_resources');resource_by={r['resource_id']:r for r in resources};assert resource_by.keys()<=set(ref['approvedLocalResourceIds']),'Unrecognized local scoped resource'
leases=table('capability_resource_leases');lease_by={r['lease_id']:r for r in leases}
base_leases=[r for r in leases if r['owner_kind']!='run'];run_leases=[r for r in leases if r['owner_kind']=='run']
assert all(r['owner_id'] in run_ids and r['resource_id'] in resource_by and r['pid']==pid and r['process_started_at']==birth for r in run_leases)
if anchor:
 assert same_set(base_leases,anchor['startupLeases']) and same_set(resources,anchor['startupResources'])
lease_links=table('capability_lease_resources')
for r in lease_links:
 l=lease_by[r['lease_id']];rs=resource_by[r['resource_id']];assert l['owner_kind']=='run' and l['owner_id'] in run_ids and r['content_hash']==rs['content_hash'] and r['generation']==rs['generation']
for r in table('agent_resource_refs'):
 assert (r['owner_kind']=='run' and r['owner_id'] in run_ids) or (r['owner_kind']=='binding' and r['owner_id'] in binding_ids)
 rs=resource_by[r['resource_id']];assert r['resource_kind']==rs['kind'] and json.loads(r['hold_reason'])=={'contentHash':rs['content_hash'],'generation':rs['generation']}
settings=table('app_settings');allowed_setting_keys={'schedule-system-notify'}|{'fileWorkspace.v1:task:'+t for t in task_ids}|{'fileWorkspace.v1:project:'+ap,'fileWorkspace.v1:project:'+bp}
for s in settings:
 assert s['key'] in allowed_setting_keys,s['key']
 if s['key']=='schedule-system-notify':assert s['value']=='true'
 else:
  z=json.loads(s['value']);assert z['schemaVersion']==1 and z['routes']==[] and z['active'] is None and not z['filters'] and not z['collapsedRoots'] and all(not v for v in z['expanded'].values())
ops=table('capability_resource_operations')
if anchor:
 prior={r['operation_id']:r for r in anchor['startupOperations']};now={r['operation_id']:r for r in ops};assert prior.keys()<=now.keys() and all(now[k]==v for k,v in prior.items())
 for oid,r in now.items():
  if oid in prior:continue
  if r['kind']=='application-run-plan':
   rr=[x for x in runs if 'application-run-plan:'+x['run_id']==oid];assert len(rr)==1
   verify_application_plan(r,rr[0],ops[0]['owner_store_id'],oldPlanProof,resource_by)
  else:
   data=json.loads(r['plan_json']);assert r['kind']=='agent-format-self-check' and r['state']=='committed' and r['error_code'] is None and r['owner_store_id']==ops[0]['owner_store_id'] and data['schema']==1 and data['cliVersion']=='0.173.0' and ('agent-adapter:codex:'+data['adapterHash']) in resource_by
# Known local catalogue startup may still be initializing; no UI until all
# exact prior two-project shapes and a new real owner epoch are established.
counts=ref['expectedFirstReadyMetadataCountsForTwoProjects']
waiting=[]
if mode=='startup':
 for t,n in counts.items():
  actual=tables[t]['count'];assert actual<=n,(t,actual,n)
  if actual!=n:waiting.append({'table':t,'actual':actual,'expected':n})
 if len(tool)!=3:waiting.append({'table':'ai_tools','actual':len(tool),'expected':3})
 if not inert_runners:waiting.append({'table':'capability_registry','status':'known-first-scan-owned-nongit-method-not-yet-present'})
 if any(r['state']!='released' or not r['ended_at'] for r in base_leases):waiting.append({'table':'startup-install-leases','status':'known-current-local-initialization'})
 if not waiting:
  assert len(epochs)==2 and len(base_leases)==38 and not run_leases and len(resources)==21
  assert resource_by.keys()==set(ref['approvedLocalResourceIds'])
  assert same_set([{k:r[k] for k in ('kind','path_scope','relative_path','state','integrity')} for r in resources],ref['expectedRelativeResources'])
  pattern=collections.Counter((r['resource_id'],r['owner_kind']) for r in base_leases);expected_pattern=collections.Counter({(r['resourceId'],r['ownerKind']):r['count'] for r in ref['firstBootReleasedLeasePattern']});assert pattern==expected_pattern
  assert all(r['state']=='released' and r['ended_at'] and r['pid']==pid and r['process_started_at']==birth for r in base_leases)
  assert same_set(q('SELECT app_id,added,enabled,revision FROM application_catalog_state'),ref['exactExpectedCatalogState'])
  ps=q('SELECT project_id,app_id,enabled,binding_revision,pending_operation_id,policy_revision FROM application_project_settings');assert {(r['project_id'],r['app_id']) for r in ps}=={(p,app) for p in (ap,bp) for app in ('mail','browser','zentao')} and all(r['enabled']==1 and r['binding_revision']==r['policy_revision']==0 and r['pending_operation_id'] is None for r in ps)
  plugins=q('SELECT app_id,installed,enabled FROM plugin_installations');assert plugins==[{'app_id':'zentao','installed':1,'enabled':0}]
  assert len(settings)==1 and settings[0]['key']=='schedule-system-notify'
  assert all(r['kind'] in ('application-activation','database-migration','install-agent-adapter','install-application-package','install-legacy-runtime','install-runtime','install-standard-skill') and r['state']=='committed' and r['error_code'] is None and r['owner_store_id']==ops[0]['owner_store_id'] for r in ops)
else:assert len(epochs)==2 and len(tool)==3
if mode=='closed':
 assert all(r['state']=='stopped' and r['revocation_state']=='revoked' and r['error_code'] is None and r['ended_at'] for r in runs) and all(r['state'] in ('exited','canceled') and r['ended_at'] for r in proc) and all(r['state']=='released' and r['ended_at'] for r in leases)
 assert all(r['state']=='finished' and r['ended_at'] for r in table('capability_run_activities'))
 assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and not q('PRAGMA foreign_key_check')
c.execute('COMMIT');c.close()
if mode=='closed':assert db_before==dig(DB)
out={'root':str(P),'mode':mode,'stage':stage,'ready':not waiting,'knownWaiting':waiting or None,'appIdentity':{'pid':pid,'birth':birth},'all170Compared':170,'allTables':tables,'delta':sorted(delta),'protectedTableCount':len(set(names)-startup-ordinary),'originalImmutableFiles':original_count,'toolDiscovery':tool,'toolsRaw':tools_raw,'registry':registry,'clock':clock,'epochs':epochs,'settings':settings,'startupLeases':base_leases,'startupResources':resources,'startupOperations':ops if mode=='startup' else anchor['startupOperations'],'zeroScopedSafety':{t:tables[t]['count'] for t in zero_live},'tasks':tasks,'agentTasks':agents,'turns':[{k:v for k,v in t.items() if k!='input_ref'}|{'inputSHA256':sha(input_text(t).encode())}for t in turns],'originalDelegations':[{'requestKey':key,'delegationId':x['row']['delegation_id'],'childTaskId':x['row']['child_task_id'],'attemptId':attempt_by_key[key]['attempt_id'],'originalChildTurn':attempt_by_key[key]['child_turn_id'],'resultRevision':x['row']['result_revision'],'deliveryState':x['row']['delivery_state']}for key,x in child_by_key.items()],'runs':runs,'actualProcesses':proc,'bindings':bindings,'exactOwnBridgeRows':[{k:v for k,v in r.items() if k!='evidence_json'} for r in bridges],'exactOwnRunLeaseResourceRows':lease_links,'runLeases':run_leases,'exactToolNames':[payload(i).get('name') for i in tool_items],'closedDBSHA':db_before,'nativeOnlySameOriginalScope':True,'noManagedWorkOrAdmissionNoSecrets':True}
if replayVirgin:assert dig(DB)==closed['DB']['sha256'] and not out['ready'];out['replayVirginSeed']=True
if mode=='closed':out['closedPrivateFiles']=len(own_files);out['exactNormalPrivateBuiltinLinks']=actual_private_links;out['noPhysicalHolders']=True;out['nativeWALSHMRetainedWithoutHolders']=len([f for f in own_files if f.name.endswith(('-wal','-shm'))]);out['normalBusinessClosure']=True
print(json.dumps(out,ensure_ascii=False,indent=2))
