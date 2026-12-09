"""Own A001 completed-original continuation startup/live/observe/closed read-only audit.
CLI: startup PID BIRTH | live ANCHOR PID BIRTH STAGE | observe ANCHOR PID BIRTH RUNID_OR_none | closed ANCHOR PID BIRTH final.
No App/network/SQL write. --selfcheck performs STATIC checks only, not DB access.
Unexpected facts raise, and only a bounded known incomplete startup can return ready=false.
"""
from pathlib import Path
import collections,hashlib,json,re,sqlite3,subprocess,sys,time
from a001_inert_contract import verify_inert_metadata
from a001_run_plan_contract import verify_application_plan
P=Path('/private/tmp/willyou-a001-dev87.vhaQHq');U=P/'userData';DB=U/'smartdd.db';E=P/'evidence';D=P/'driver';C=P/'driver-continuation2'
sha=lambda b:hashlib.sha256(b).hexdigest()
dig=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest()
load=lambda p:json.loads(p.read_text())
compact=lambda v:json.dumps(v,ensure_ascii=False,separators=(',',':'),allow_nan=False)
def ck(v,m):assert v,m
def same_set(a,b):return sorted(map(compact,a),key=lambda s:s.encode('utf-16be'))==sorted(map(compact,b),key=lambda s:s.encode('utf-16be'))
assert P.resolve()==P
assert dig(E/'actual-result.json')=='ccf06c5742ebe760292dd174d706d5dd55259a7e0fe6d9deafaa18eadfd8dd1c'
assert dig(E/'independent-closed-seed.json')=='d191dacf3646debed35929be556134718fffb518fe3b05ae7c556532d6b1968d'
assert dig(D/'a001-safe-acceptance-plan.json')=='582703dcf00c43ccb8c36c9952c030636dc47996a330f4be95cbb1c92e32476c'
assert dig(D/'a001-known-local-startup.json')=='25da60e9eed98fbbdaae3ef0777e4d64d41da3601703bede7090a3dd57e618d6'
seed=load(E/'actual-result.json');closed=load(E/'independent-closed-seed.json');plan=load(D/'a001-safe-acceptance-plan.json');ref=load(D/'a001-known-local-startup.json')
assert dig(E/'independent-E3-completed-baseline.json')=='070ce2f33a328b048db827454614a4a4624cb7ef87a7523d6c8394132299f967'
assert dig(E/'continuation-original-rows.json')=='1e7ed792c2eb485d2a915ee8d0797700afa891a1e31f69ace7f21dc4da0451e7'
resume=load(E/'independent-E3-completed-baseline.json');resumeRows=load(E/'continuation-original-rows.json');rawold=resumeRows['rawOriginalScopeTables'];oldturn=resume['originalTurn'];oldrun=resume['originalRun'];oldbind=resume['originalBinding'];oldowner=oldrun['owner_pid'];oldbirth=oldrun['owner_started_at'];oldbaseline=resume['all170Tables'];oldrid=oldrun['run_id'];oldt=oldturn['turn_id'];oldbid=oldbind['binding_id']
assert resume['oldBaselineCompletedKnownNoRetry'] and resume['eligibleForNormalNewOrdinaryInputOnly'] and resume['noOriginalPendingUnknownOrExternal']
A,B=seed['tasks'];a,b=A['taskId'],B['taskId'];ap=A['project']['projectId'];bp=B['project']['projectId'];profile=seed['provider']['config']['id'];provider=seed['provider']['id'];kids=plan['finiteNativeBusinessPlan']['childDefinitions'];ns='wy_'+sha(a.encode())[:16]
assert seed['root']==closed['root']==plan['root']==str(P) and len(seed['tables'])==170 and len(closed['allPhysicalFiles'])==137 and len(seed['safety'])==40
startup=set(seed['startupMeta']);assert startup=={'ai_tools','app_settings','application_binding_slot_revisions','application_catalog_state','application_host_applications','application_host_providers','application_project_settings','bot_launch_clock','builtin_plugin_defaults','builtin_plugin_project_preferences','business_host_epochs','capability_active_packages','capability_agent_adapters','capability_builtin_package_sources','capability_install_journal','capability_package_contracts','capability_packages','capability_registry','capability_registry_preferences','capability_resource_dependencies','capability_resource_leases','capability_resource_operations','capability_resources','plugin_builtin_migrations','plugin_connection_defaults','plugin_installations','plugin_lifecycle_changes','plugin_packages','plugin_project_preferences','plugin_runtime_leases','skill_versions'}
# Exactly known ordinary row families. Each new row below is scoped to the one
# original parent or its two frozen plain text children; never a broad table exemption.
ordinary={'tasks','agent_tasks','agent_turns','agent_bindings','agent_events','agent_items','agent_intents','agent_turn_changes','agent_capability_sessions','agent_commit_provenance','capability_runs','capability_run_processes','capability_run_activities','capability_run_preparations','capability_run_restrictions','agent_resource_refs','agent_driver_probes','capability_bridge_observations','capability_lease_resources','agent_requests','agent_pending_cleanup','agent_retained_run_identity','agent_directory_queue','agent_delegations','agent_delegation_attempts'}
live_meta={'ai_tools','app_settings','bot_launch_clock','capability_registry','capability_resource_leases','capability_resource_operations'}
zero_live=set(seed['safety'])-{'agent_turns','agent_bindings','agent_items','agent_delegations','agent_delegation_attempts','capability_runs','capability_run_processes'}
stage_spec={'startup':(1,0,False),'before-resume-history':(1,0,False),'after-resume-history':(1,0,False),'before-toggle':(1,0,False),'after-toggle':(1,0,True),'before-collaboration':(1,0,True),'after-collaboration':(6,2,True),'after-history-navigation':(6,2,True),'pre-normal-exit':(6,2,True),'final':(6,2,True)}
assert all(x in seed['tables'] for x in startup|ordinary|zero_live)
assert set(ref['expectedFirstReadyMetadataCountsForTwoProjects'])<=startup and len(ref['approvedLocalResourceIds'])==21 and sum(v['count'] for v in ref['firstBootReleasedLeasePattern'])==38 and len(ref['builtinMetadata'])==5
if len(sys.argv)==2 and sys.argv[1]=='--selfcheck':
 print(json.dumps({'ready':True,'staticOnlyNoDatabaseOpen':True,'sourceCount':363,'exactSeedTables':170,'seedSafety':40,'originalFiles':137,'stageSpec':stage_spec,'startupReferenceSHA256':dig(D/'a001-known-local-startup.json')},indent=2));sys.exit(0)
c1Path=E/'independent-C1-closed-no-input.json';assert dig(c1Path)=='cc912871e74ea3d31695ea1726b2819d23bd5f2b3656d3dbd45351ae6397529e'
latest=load(c1Path);assert latest['root']==str(P) and latest['oldE3ProofSHA256']=='070ce2f33a328b048db827454614a4a4624cb7ef87a7523d6c8394132299f967' and latest['oldRowsSHA256']=='1e7ed792c2eb485d2a915ee8d0797700afa891a1e31f69ace7f21dc4da0451e7' and latest['oldCompletedBaselineExact'] and latest['originalNativeAndOldBusinessRawAllUnchanged'] and latest['noUIOrNewNativeOrToolOrExternal'] and latest['eligibleForOneNewOrdinaryContinuationOnly']
replay=sys.argv[1] in ('--replay-closed-c1','--replay-closed-c1-observe','--replay-closed-c1-live')
if replay:
 # Exact C1 actual CLOSED input, not an extra app start or production state.
 assert dig(DB)==latest['closedDatabase']['sha256'];assert not any(Path(str(DB)+s).exists() for s in ('-wal','-shm','-journal'))
 pid=latest['owner']['pid'];birth=latest['owner']['birth'];anchor=None
 if sys.argv[1]=='--replay-closed-c1':mode='startup';stage='startup';assert len(sys.argv)==2
 elif sys.argv[1]=='--replay-closed-c1-observe':mode='observe';stage='none';assert len(sys.argv)==2
 else:
  mode='live';stage=sys.argv[2];assert len(sys.argv)==3 and stage in ('before-resume-history','after-resume-history','before-toggle')
  anchor=load(E/'C1-actual-closed-full-startup-replay.json');assert anchor['ready'] and anchor['replayClosedC1']
 startupBase=rawold;oldbaseline=resume['all170Tables']
else:
 startupBase=latest['rawCurrentScopeTables'];oldbaseline=latest['all170Tables']
 mode=sys.argv[1];assert mode in ('startup','live','observe','closed')
 if mode=='startup':
  assert len(sys.argv)==4;anchor=None;pid=int(sys.argv[2]);birth=sys.argv[3];stage='startup'
 else:
  assert len(sys.argv)==6;anchorPath=Path(sys.argv[2]);assert anchorPath==P/'actual-continuation2/startup-anchor.json' and anchorPath.resolve()==anchorPath;anchor=load(anchorPath);pid=int(sys.argv[3]);birth=sys.argv[4];stage=sys.argv[5]
  assert anchor['root']==str(P) and anchor['mode']=='startup' and anchor['ready'] and not anchor['replayClosedC1'] and anchor['appIdentity']=={'pid':pid,'birth':birth} and len(anchor['allTables'])==170
 assert pid!=latest['owner']['pid']
assert pid>0 and re.fullmatch(r'darwin-proc-v1:[1-9][0-9]*:[0-9]+',birth) and (stage in stage_spec or mode=='observe') and pid!=oldowner
expectedEpochCount=len(startupBase['business_host_epochs'])+1
expectedLeaseCount=len(startupBase['capability_resource_leases'])+25
if mode=='closed':assert stage=='final'
if mode=='live':assert stage not in ('startup','final')
def own_sql_observe():
 # Calls while real native HTTP is waiting. Only exact original parent scope
 # plus actual current resumed run and old immutable original records.
 assert DB.resolve()==DB and str(DB.stat().st_ino)==resume['actualClosedDB']['ino']
 db=sqlite3.connect(DB.as_uri()+('?mode=ro&immutable=1' if replay else '?mode=ro'),uri=True,timeout=4);db.row_factory=sqlite3.Row;db.execute('PRAGMA query_only=ON');db.execute('BEGIN')
 q=lambda sql,args=():[dict(x) for x in db.execute(sql,args)]
 assert q('SELECT * FROM agent_turns WHERE turn_id=?',(oldt,))==[oldturn]
 assert q('SELECT * FROM capability_runs WHERE run_id=?',(oldrid,))==[oldrun]
 assert q('SELECT * FROM agent_bindings WHERE task_id=?',(a,))==[oldbind]
 for item in [resume['originalReplyItem'],resume['originalUserItem']]:assert q('SELECT * FROM agent_items WHERE item_id=?',(item['item_id'],))==[item]
 assert q('SELECT * FROM capability_run_processes WHERE run_id=? ORDER BY rowid',(oldrid,))==rawold['capability_run_processes']
 assert all(q('SELECT count(*) n FROM '+t)[0]['n']==0 for t in ('app_secrets','bot_works','bot_work_runs','bot_admissions','bot_work_actor_bindings','application_invocations'))
 parent_runs=q('SELECT * FROM capability_runs WHERE task_id=? AND run_id<>?',(a,oldrid));assert len(parent_runs)<=1
 value={'oldOriginalExact':True,'originalTurnId':oldt,'originalBindingId':oldbid,'originalNativeId':oldbind['native_id'],'oldRunId':oldrid,'newParent':None}
 if parent_runs:
  r=parent_runs[0];assert r['binding_id']==oldbid and r['generation']==oldrun['generation']+1 and r['owner_pid']==pid and r['owner_started_at']==birth and r['task_id']==a and r['driver_id']=='codex-app-server' and r['state'] in ('active','stopped')
  if stage!='none':assert r['run_id']==stage
  ev=q("SELECT * FROM agent_events WHERE task_id=? AND event_type='run.session_ready' AND json_extract(payload,'$.runId')=?",(a,r['run_id']));assert len(ev)==1
  meta=json.loads(ev[0]['payload']);assert meta['bindingId']==oldbid and meta['resumed'] is True and meta['background'] is False
  new=q("SELECT * FROM agent_turns WHERE task_id=? AND source_kind='user' AND turn_id<>?",(a,oldt));assert len(new)==1 and new[0]['run_id']==r['run_id'] and new[0]['client_input_id']!=oldturn['client_input_id'] and new[0]['status'] in ('dispatching','started','completed') and json.loads(new[0]['input_ref'])['text']==plan['collaborationText']
  value['newParent']={'runId':r['run_id'],'bindingId':oldbid,'nativeId':oldbind['native_id'],'generation':r['generation'],'sessionReadyResumed':True,'originalTaskId':a,'newUserTurnId':new[0]['turn_id'],'exactSessionReadySHA256':sha(ev[0]['payload'].encode())}
 else:assert stage=='none'
 db.execute('COMMIT');db.close();
 if replay:assert dig(DB)==latest['closedDatabase']['sha256'];value['replayClosedC1']=True
 print(json.dumps(value,ensure_ascii=False));sys.exit(0)
if mode=='observe':
 assert stage=='none' or re.fullmatch('[a-f0-9-]{36}',stage)
 own_sql_observe()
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
c=sqlite3.connect(DB.as_uri()+('?mode=ro&immutable=1' if mode=='closed' or replay else '?mode=ro'),uri=True,timeout=5);c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');c.execute('BEGIN')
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
old_delta={t for t in names if tables[t]!=oldbaseline[t]}
if mode=='startup':
 allowed_second={'ai_tools','app_settings','business_host_epochs','bot_launch_clock','capability_registry','capability_resource_leases'}
 assert old_delta<=allowed_second,('unexpected-continuation-startup-table',sorted(old_delta-allowed_second))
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
if anchor or mode=='startup':
 before={r['id']:r for r in (anchor['toolsRaw'] if anchor else startupBase['ai_tools'])};after={r['id']:r for r in tools_raw};assert before.keys()==after.keys()
 for k,oldtool in before.items():
  current=after[k];assert {i:v for i,v in current.items() if i!='updated_at'}=={i:v for i,v in oldtool.items() if i!='updated_at'} and current['updated_at']>=oldtool['updated_at']
epochs=table('business_host_epochs');oldEpochs=startupBase['business_host_epochs'];assert len(oldEpochs)<=len(epochs)<=expectedEpochCount and epochs[:len(oldEpochs)]==oldEpochs
if len(epochs)==expectedEpochCount:assert epochs[-1]['owner_pid']==pid and epochs[-1]['owner_started_at']==birth and epochs[-1]['gate_binding']==oldEpochs[0]['gate_binding']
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
if anchor or mode=='startup':
 prior_registry=anchor['registry'] if anchor else startupBase['capability_registry'];assert set(reg_by)=={x['id'] for x in prior_registry}
 for before in prior_registry:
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
  seedTask=A if r['id']==a else B;assert r['title']==seedTask['title'] and r['project_id']==seedTask['project']['projectId'] and r['dir_id']==seedTask['project']['directoryId'] and r['cwd']==seedTask['project']['projectRoot']
 else:
  k=next(x['definition'] for x in child_by_key.values() if x['row']['child_task_id']==r['id']);assert r['title']==k['title'] and r['project_id']==ap and r['dir_id'] is None and r['cwd']==A['project']['projectRoot']
for r in agents:
 s=json.loads(r['selection_json']);assert s['profileId']==profile and s['driverId']=='codex-app-server' and s['tier']=='ask' and s['carryExtensions'] is False
 if r['task_id'] in (a,b):
  seedTask=A if r['task_id']==a else B;assert r['parent_task_id'] is None and s==json.loads(seedTask['row']['selection_json']) and r['selection_revision']==1;assert r['mode']==('multi' if r['task_id']==a and enabled else 'single')
 else:assert r['parent_task_id']==a and r['mode']=='single' and s['model']=='a001-child-fixed-text'
turns=table('agent_turns');assert len(turns)==nturn and all(t['task_id'] in task_ids-{b} and t['status']=='completed' and t['started_at'] and t['ended_at'] and t['native_turn_id'] and t['run_id'] for t in turns)
by_turn={t['turn_id']:t for t in turns};assert by_turn[oldt]==oldturn;parent_turns=[t for t in turns if t['task_id']==a];user_turns=[t for t in parent_turns if t['source_kind']=='user']
assert len(parent_turns)==(4 if nchild else nturn) and len(user_turns)==(2 if nchild else nturn)
input_text=lambda t:json.loads(t['input_ref'])['text']
assert [input_text(t) for t in user_turns]==([plan['ordinaryText'],plan['collaborationText']] if nchild else [plan['ordinaryText']] if nturn else [])
items=table('agent_items');
for olditem in rawold['agent_items']:assert [r for r in items if r['item_id']==olditem['item_id']]==[olditem]
assert all(i['task_id'] in task_ids-{b} and (i['turn_id'] is None or i['turn_id'] in by_turn and by_turn[i['turn_id']]['task_id']==i['task_id']) for i in items)
payload=lambda i:json.loads(i['payload_ref'])
def exact_reply(t,text):
 r=[i for i in items if i['task_id']==t['task_id'] and i['turn_id']==t['turn_id'] and i['type']=='assistant_message' and payload(i).get('text')==text and i['terminal_state']=='completed'];assert len(r)==1,(t['turn_id'],'exact original reply');return r[0]
if nturn:exact_reply(user_turns[0],plan['ordinaryFixedPlainAnswer'])
assert all(i['type'] not in ('command_execution','file_change','file_search','web_search','image_view','dynamic_tool') for i in items)
tool_items=[i for i in items if i['type']=='tool_call']
assert len(tool_items)==(3 if nchild else 0)
if nchild:
 exact_reply(user_turns[1],plan['finiteNativeBusinessPlan']['parentAfterTwoReceipts'])
 expected_tool_names=collections.Counter({ns+'/wy_targets':1,ns+'/wy_delegate':2})
 actual_tool_names=collections.Counter(payload(i).get('name') for i in tool_items)
 assert actual_tool_names==expected_tool_names,actual_tool_names
 assert all(i['task_id']==a and i['turn_id']==user_turns[1]['turn_id'] and i['terminal_state']=='completed' for i in tool_items)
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
events=table('agent_events');
for oldevent in rawold['agent_events']:assert [r for r in events if (r['task_id'],r['seq'])==(oldevent['task_id'],oldevent['seq'])]==[oldevent]
assert all(r['task_id'] in task_ids for r in events);assert len([r for r in events if r['task_id']==a and r['event_type']=='delegation.enabled'])==(1 if enabled else 0);assert not any(r['event_type']=='delegation.disabled' for r in events)
assert [r for r in events if r['task_id']==b]==[r for r in seed['rawBusiness']['agent_events'] if r['task_id']==b]
# Exact original M14 run + own bridge observations and lease-resource relations.
runs=table('capability_runs');run_ids={r['run_id'] for r in runs};assert [r for r in runs if r['run_id']==oldrid]==[oldrun];assert all(r['task_id'] in task_ids-{b} and r['project_id']==ap and r['driver_id']=='codex-app-server' and r['binding_id'] and (r['run_id']==oldrid or r['owner_pid']==pid and r['owner_started_at']==birth) for r in runs)
assert run_ids=={t['run_id'] for t in turns},'No unrelated/extra native run'
bindings=table('agent_bindings');binding_ids={r['binding_id'] for r in bindings};assert binding_ids=={r['binding_id'] for r in runs} and all(r['task_id'] in task_ids-{b} and r['driver_id']=='codex-app-server' and r['profile_id']==profile and r['native_id'] and r['native_confirmed_at'] and Path(r['state_root']).is_relative_to(U/'agents/codex') for r in bindings)
assert len({r['native_id'] for r in bindings})==len(bindings);assert [r for r in bindings if r['task_id']==a]==[oldbind]
new_parent=[r for r in runs if r['task_id']==a and r['run_id']!=oldrid]
if nchild:
 assert len(new_parent)==1 and new_parent[0]['binding_id']==oldbid and new_parent[0]['generation']==oldrun['generation']+1 and user_turns[1]['run_id']==new_parent[0]['run_id']
 resumed=[e for e in events if e['task_id']==a and e['event_type']=='run.session_ready' and json.loads(e['payload']).get('runId')==new_parent[0]['run_id']];assert len(resumed)==1 and json.loads(resumed[0]['payload']).get('resumed') is True and json.loads(resumed[0]['payload']).get('bindingId')==oldbid
else:assert not new_parent
for t in turns:assert next(r for r in runs if r['run_id']==t['run_id'])['task_id']==t['task_id']
for r in runs:assert any(b['binding_id']==r['binding_id'] and b['task_id']==r['task_id'] for b in bindings)
sessions=table('agent_capability_sessions');
for r in rawold['agent_capability_sessions']:assert [z for z in sessions if z['capability_session_id']==r['capability_session_id']]==[r]
assert all(r['binding_id'] in binding_ids and re.fullmatch('[a-f0-9]{64}',r['content_hash']) for r in sessions)
proc=table('capability_run_processes');assert [r for r in proc if r['run_id']==oldrid]==rawold['capability_run_processes'];assert all(r['run_id'] in run_ids and r['kind'] in ('cli','bridge') and ((r['pid'] and r['process_started_at'] and r['state'] in ('active','exited')) or (r['kind']=='bridge' and r['state']=='canceled' and r['pid'] is None and r['process_started_at'] is None and r['ended_at'])) for r in proc)
for r in runs:assert len([x for x in proc if x['run_id']==r['run_id'] and x['kind']=='cli'])==1
bridges=table('capability_bridge_observations');assert [r for r in bridges if r['run_id']==oldrid]==rawold['capability_bridge_observations']
for row in bridges:
 assert row['run_id'] in run_ids and sha(row['evidence_json'].encode())==row['evidence_hash'];v=json.loads(row['evidence_json']);ps=[x for x in proc if x['run_id']==row['run_id'] and x['process_id']==row['bridge_id'] and x['kind']=='bridge'];assert len(ps)==1
 assert v=={'schema':1,'runId':row['run_id'],'bridgeId':row['bridge_id'],'pid':ps[0]['pid'],'startedAt':ps[0]['process_started_at'],'observedAt':row['observed_at'],'source':'kernel-peer'}
for x in ('capability_run_preparations','capability_run_restrictions','capability_run_activities'):assert all(r['run_id'] in run_ids for r in table(x)),x
if nchild:assert any(x['run_id']==user_turns[1]['run_id'] for x in bridges),'No exact original observed M14 host bridge'
probes=table('agent_driver_probes');assert all(r['driver_id']=='codex-app-server' and r['binary_path']=='/Users/liubu/.local/bin/codex' and r['realpath']=='/Users/liubu/.local/lib/node_modules/@openai/codex/bin/codex.js' and r['version']=='0.173.0' and r['state'] in ('ready','limited') for r in probes)
for r in table('agent_turn_changes'):assert r['task_id'] in task_ids-{b} and r['turn_id'] in by_turn and by_turn[r['turn_id']]['task_id']==r['task_id'] and r['run_id'] in run_ids and json.loads(r['changed_files_json'])==[]
for r in table('agent_intents'):assert r['task_id'] in task_ids-{b}
for r in table('agent_retained_run_identity'):assert r['run_id'] in run_ids
for name in ('agent_driver_probes','capability_run_activities','capability_run_preparations','capability_lease_resources','agent_resource_refs','agent_turn_changes'):
 current=table(name)
 assert all(r in current for r in rawold[name]),('old-original-row-changed',name)
resources=table('capability_resources');resource_by={r['resource_id']:r for r in resources};assert resource_by.keys()<=set(ref['approvedLocalResourceIds']),'Unrecognized local scoped resource'
leases=table('capability_resource_leases');lease_by={r['lease_id']:r for r in leases}
base_leases=[r for r in leases if r['owner_kind']!='run'];run_leases=[r for r in leases if r['owner_kind']=='run']
assert all(r['owner_id'] in run_ids and r['resource_id'] in resource_by and (r==resume['originalRunLease'] if r['owner_id']==oldrid else r['pid']==pid and r['process_started_at']==birth) for r in run_leases);assert [r for r in run_leases if r['owner_id']==oldrid]==[resume['originalRunLease']]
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
  data=json.loads(r['plan_json']);assert r['state']=='committed' and r['error_code'] is None and r['owner_store_id']==ops[0]['owner_store_id']
  if r['kind']=='application-run-plan':
   rid=data['runId'];assert rid in run_ids-{oldrid};rs=next(z for z in runs if z['run_id']==rid);verify_application_plan(r,rs,ops[0]['owner_store_id'],resume['applicationRunPlanProof'],resource_by)
  else:
   assert r['kind']=='agent-format-self-check' and data['schema']==1 and data['cliVersion']=='0.173.0' and ('agent-adapter:codex:'+data['adapterHash']) in resource_by
# Existing exact 33 registry, old operation/lease/resource identities, and
# one new actual host epoch + known real same DEV87 second-startup 25 leases.
waiting=[]
if mode=='startup':
 assert same_set(resources,startupBase['capability_resources']) and same_set(ops,startupBase['capability_resource_operations'])
 prior_leases={r['lease_id']:r for r in startupBase['capability_resource_leases']};current={r['lease_id']:r for r in leases};assert prior_leases.keys()<=current.keys() and all(current[k]==v for k,v in prior_leases.items())
 added=[r for k,r in current.items() if k not in prior_leases];assert len(added)<=25
 assert all(r['owner_kind']!='run' and r['resource_id'] in resource_by and r['pid']==pid and r['process_started_at']==birth for r in added)
 pattern=collections.Counter((r['resource_id'],r['owner_kind']) for r in added);expected=collections.Counter({(r['resource_id'],r['owner_kind']):r['count'] for r in resumeRows['priorSameDEV87SecondStartup']['releasedLeasePattern']})
 assert all(k in expected and v<=expected[k] for k,v in pattern.items())
 if len(added)!=25:waiting.append({'table':'known-second-startup-released-leases','actual':len(added),'expected':25})
 if len(epochs)!=expectedEpochCount:waiting.append({'table':'business_host_epochs','actual':len(epochs),'expected':expectedEpochCount})
 if any(r['state']!='released' or not r['ended_at'] for r in added):waiting.append({'table':'second-startup-leases','status':'known-normal-catalogue-initialization'})
 if not waiting:assert pattern==expected and len({r['host_instance_id'] for r in added})==1 and len(leases)==expectedLeaseCount
 assert len(tool)==3 and len(registry)==33 and len(settings)==1 and settings[0]['key']=='schedule-system-notify' and settings[0]['value']=='true'
else:assert len(epochs)==expectedEpochCount and len(tool)==3
if stage in ('startup','before-resume-history','after-resume-history','before-toggle','after-toggle','before-collaboration'):
 r=resume['exactNativeRollout'];native=Path(r['path']);assert native.resolve()==native and str(native.stat().st_ino)==r['inode'] and dig(native)==r['sha256'],'Original native history changed before new user input'
if mode=='closed':
 assert all(r['state']=='stopped' and r['ended_at'] for r in runs) and all(r['state'] in ('exited','canceled') and r['ended_at'] for r in proc) and all(r['state']=='released' and r['ended_at'] for r in leases)
 assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and not q('PRAGMA foreign_key_check')
c.execute('COMMIT');c.close()
if mode=='closed':
 assert db_before==dig(DB)
 r=resume['exactNativeRollout'];native=Path(r['path']);oldbytes=resume['physicalPrivateFiles'][str(native.relative_to(P))]['bytes'];assert native.resolve()==native and str(native.stat().st_ino)==r['inode'] and native.stat().st_size>oldbytes
 with native.open('rb') as f: assert sha(f.read(oldbytes))==r['sha256'],'Original native rollout prefix must remain byte exact'
if replay:assert dig(DB)==latest['closedDatabase']['sha256']
out={'root':str(P),'mode':mode,'replayClosedC1':replay,'stage':stage,'ready':not waiting,'knownWaiting':waiting or None,'appIdentity':{'pid':pid,'birth':birth},'all170Compared':170,'allTables':tables,'delta':sorted(delta),'protectedTableCount':len(set(names)-startup-ordinary),'originalCompletedBaselineProofSHA256':'070ce2f33a328b048db827454614a4a4624cb7ef87a7523d6c8394132299f967','latestC1ClosedProofSHA256':'cc912871e74ea3d31695ea1726b2819d23bd5f2b3656d3dbd45351ae6397529e','noOldBaselineReissue':True,'originalBindingAndNativeExact':True,'originalImmutableFiles':original_count,'toolDiscovery':tool,'toolsRaw':tools_raw,'registry':registry,'clock':clock,'epochs':epochs,'settings':settings,'startupLeases':base_leases,'startupResources':resources,'startupOperations':ops if mode=='startup' else anchor['startupOperations'],'zeroScopedSafety':{t:tables[t]['count'] for t in zero_live},'tasks':tasks,'agentTasks':agents,'turns':[{k:v for k,v in t.items() if k!='input_ref'}|{'inputSHA256':sha(input_text(t).encode())}for t in turns],'originalDelegations':[{'requestKey':key,'delegationId':x['row']['delegation_id'],'childTaskId':x['row']['child_task_id'],'attemptId':attempt_by_key[key]['attempt_id'],'originalChildTurn':attempt_by_key[key]['child_turn_id'],'resultRevision':x['row']['result_revision'],'deliveryState':x['row']['delivery_state']}for key,x in child_by_key.items()],'runs':runs,'actualProcesses':proc,'bindings':bindings,'exactOwnBridgeRows':[{k:v for k,v in r.items() if k!='evidence_json'} for r in bridges],'exactOwnRunLeaseResourceRows':lease_links,'runLeases':run_leases,'exactToolNames':[payload(i).get('name') for i in tool_items],'closedDBSHA':db_before,'nativeOnlySameOriginalScope':True,'noManagedWorkOrAdmissionNoSecrets':True}
if mode=='closed':out['closedPrivateFiles']=len(own_files);out['exactNormalPrivateBuiltinLinks']=actual_private_links;out['noPhysicalHolders']=True;out['nativeWALSHMRetainedWithoutHolders']=len([f for f in own_files if f.name.endswith(('-wal','-shm'))]);out['normalBusinessClosure']=True;out['originalNativeRolloutPrefixExact']=True
print(json.dumps(out,ensure_ascii=False,indent=2))
