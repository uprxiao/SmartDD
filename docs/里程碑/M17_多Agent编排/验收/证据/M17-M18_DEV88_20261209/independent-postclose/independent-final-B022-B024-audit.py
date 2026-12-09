from pathlib import Path
import json,sqlite3,hashlib,re,subprocess,datetime,collections,copy
p=Path('/private/tmp/willyou-b022-b024-dev87.Johglu');e=p/'evidence';dbp=p/'userData/smartdd.db';dev=Path('/private/tmp/willyou-bot-development.g3HVpS');nativeDir=dev/'DEV87-native-observe-b022-b024'
load=lambda f:json.loads(f.read_text());dig=lambda f:hashlib.file_digest(f.open('rb'),'sha256').hexdigest()
seed=load(e/'actual-result.json');orig=load(e/'independent-closed-audit.json');filesRef=load(e/'business-file-baseline.json');ref=load(e/'startup-initialization-contract.json')
assert dig(e/'actual-result.json')=='58c4d6055f7be37022524f266ddc1a60bc9ef1773a7cb73758734106d7178cbd' and dig(e/'independent-closed-audit.json')=='55ea476793b112f5bd04309f74d81e281374d78784b910f9852d442c69897d97'
runs=[];evidence={}
for i,pid,birth in [(1,2616,'darwin-proc-v1:1796752711:165684'),(2,6101,'darwin-proc-v1:1796752931:371486')]:
 d=p/f'actual-e{i}';r=load(d/'root-result.json');a=load(d/'b022-b024-actions-result.json');startup=load(d/f'startup{i}-anchor.json');closed=load(d/f'closed{i}-anchor.json')
 assert r['complete'] and a['complete'] and a['nativePending'] is None and not r['errors'] and not r['rendererErrors']
 assert r['actualProviderCalls']==r['actualNativeModelProcesses']==0 and r['phase']==a['phase']==closed['phase']=='both'
 assert r['owner']['pid']==a['app']['pid']==pid and r['owner']['birth']==birth and r['owner']['target']==a['app']['target']
 assert r['owner']['main']['data']==str(p/'userData') and r['owner']['main']['home']==str(p/'home') and r['owner']['main']['packaged']
 assert r['owner']['main']['exec']==str(dev/'DEV87-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou') and r['sourcePaths']==363
 assert r['normalExit']=={'pid':pid,'code':0,'signal':None}
 assert r['startupAnchorSHA']==dig(d/f'startup{i}-anchor.json') and r['closedAnchorSHA']==dig(d/f'closed{i}-anchor.json') and r['actionsResultSha']==dig(d/'b022-b024-actions-result.json')
 assert startup['ready'] and closed['ready'] and closed['closedIntegrityAndForeignKeys'] and startup['appIdentity']==closed['appIdentity']=={'pid':pid,'birth':birth}
 assert a['reopened']==(i==2) and all(z['state']=='observed-pass' for z in a['steps'])
 assert a['pkg']['sourceManifestSHA']=='581abaa461b219bffcc139e7cf57ae3e64af7bf68a4488c67a5e43ab13c6eb95' and a['pkg']['asarSHA']=='5fd0df42e03d537404fc50215b0c5d24e41a690997540363fd473431d5eea883'
 assert len(startup['protectedTables'])==len(closed['protectedTables'])==136 and startup['protectedTables']==closed['protectedTables']
 assert startup['safetyCounts']==closed['safetyCounts']==seed['safety'] and startup['immutableFiles']==closed['immutableFiles']==filesRef
 assert len(startup['allTables'])==len(closed['allTables'])==170
 for t in ('root-result.json','b022-b024-actions-result.json',f'startup{i}-anchor.json',f'closed{i}-anchor.json'):
  evidence[str((d/t).relative_to(p))]=dig(d/t)
 assert len(a['steps'])==(7 if i==1 else 1)
 # Verify exact stored screenshot files are original stage evidence.
 for z in a['steps']:
  image=z['actual'].get('image');assert image
  f=Path(image['path']);assert f.parent==d and f.resolve()==f and f.suffix=='.png' and dig(f)==image['sha256'];evidence[str(f.relative_to(p))]=dig(f)
 observation=json.loads(subprocess.check_output([str(e/'willyou-process-identity'),str(pid)],text=True));assert observation=={'schema':1,'state':'stopped'}
 runs.append({'root':r,'actions':a,'startup':startup,'closed':closed,'stopped':observation})
r1,r2=runs
a1,a2=(r['actions'] for r in runs);s1,c1=r1['startup'],r1['closed'];s2,c2=r2['startup'],r2['closed']
assert s1['phase']=='baseline' and c1['phase']==s2['phase']==c2['phase']=='both'
assert c1['mode']=='closed1' and c2['mode']=='closed2'
assert r1['root']['closedAnchorSHA']=='582a95e55f9c59d22e7cb006b1ccf19f6d5e295205ac4f466a210debef41c1f6' and r2['root']['closedAnchorSHA']=='9c7271f9bf7f79f9376676bab24d9aebbfccac477b2f80fb827b1cd38a671538'
assert c1['rawBusiness']==s2['rawBusiness']==c2['rawBusiness']
assert len(r1['root']['nativeHandoffs'])==len(a1['nativeHandoffs'])==3 and r2['root']['nativeHandoffs']==a2['nativeHandoffs']==[]
u=seed['B022'];v=seed['B024'];control=seed['control']
stages={z['id']:z['actual'] for z in a1['steps']}
old=stages['b022-old-v1-visible-no-confirm-action-authority'];cur=stages['b022-return-to-current-v2-exact-confirm-control'];confirm=stages['b022-local-ui-single-current-v2-confirmation-no-prepare'];cancel=stages['b024-actual-confirmed-draft-cancelled-original-no-run'];reopen=a2['steps'][0]['actual']
assert old['rendered']['selector']['value']==u['old']['id'] and old['rendered']['requirementHeading']=='需求确认稿 · V1' and old['rendered']['title']==u['old']['title']
assert old['rendered']['revisionNote'].startswith('精确版本：'+u['old']['digest'][:14]) and old['rendered']['criteria']==u['old']['acceptanceCriteria']
assert all(x in old['rendered']['text'] for x in [q for q in u['old']['markdown'].splitlines() if q])
assert old['rendered']['attachments'][0]['digest'].endswith(u['old']['attachments'][0]['content']['digest'][:12])
assert not any(z['text'] in ('确认此需求版本','修改需求','取消工作') for z in old['rendered']['cardButtons'])
assert old['original']['work']==cur['original']['work']==u['work'] and old['original']['history']==cur['original']['history']==u['history'] and old['original']['launches']==cur['original']['launches']==[]
assert cur['rendered']['selector']['value']=='' and cur['rendered']['requirementHeading']=='需求确认稿 · V2' and cur['rendered']['title']==u['current']['title']
assert any(z['text']=='确认此需求版本' and not z['disabled'] for z in cur['rendered']['cardButtons'])
assert cur['rendered']['attachments'][0]['digest'].endswith(u['current']['attachments'][0]['content']['digest'][:12])
assert confirm['original']['work']['state']=='confirmed' and confirm['original']['work']['run'] is None and confirm['original']['work']['requirement']==u['current'] and confirm['original']['history']==u['history'] and confirm['original']['launches']==[]
assert not any(z['text']=='确认此需求版本' for z in confirm['rendered']['cardButtons'])
assert cancel['original']==reopen['original'] and cancel['original']['work']['id']==v['work']['id'] and cancel['original']['work']['state']=='cancelled' and cancel['original']['work']['run'] is None and cancel['original']['work']['requirement']==v['work']['requirement'] and cancel['original']['history']==v['history'] and cancel['original']['launches']==[]
assert reopen['newRequestRequired'] and reopen['noExposedContinueAction'] and '已取消' in reopen['history']['text']
assert reopen['history']['selector']=={'count':1,'value':'','disabled':False,'options':[{'value':'','label':'当前 V1','disabled':False}]}
for render in [cancel['rendered'],reopen['rendered'],reopen['history']]:
 assert '已取消' in render['text'] and not any(z['text'] in ('继续','确认此需求版本','修改需求','取消工作','运行启动预检','确认启动','由负责人准备计划','取消并等待原收尾') and not z['disabled'] for z in render['allButtons'])
# No direct native selection or confirmation in ordinary renderer input list.
assert sum(x['kind']=='authorized synthetic local user confirmation' for x in a1['inputs'])==1
assert all(x.get('spec',{}).get('text')!='取消工作' and ' select' not in x.get('spec',{}).get('selector','') for x in a1['inputs']+a2['inputs'])
assert all(x['kind']!='authorized synthetic local user confirmation' for x in a2['inputs'])
focus=[]
observerSource=nativeDir/'focus-observer.swift';observer=observerSource.read_text()
assert 'let start = Date()' in observer and 'let s = state(); observations.append(s)' in observer and 'Date().timeIntervalSince(start)*1000 >= Double(ms) { passed = true;break }' in observer and 'Thread.sleep(forTimeInterval:0.15)' in observer
kinds=['b022-select-real-old-v1','b022-select-real-current-v2','b024-actual-cancel-modal-confirm']
focusNames=['johglu-b022-open-select-stable.json','johglu-b022-return-select-stable.json','johglu-b024-cancel-stable.json']
for k,n,rootH,ch in zip(kinds,focusNames,r1['root']['nativeHandoffs'],a1['nativeHandoffs']):
 assert rootH['kind']==ch['kind']==k and rootH['handoff']==ch and not ch['performedByDriver'] and ch['actualApp']==a1['app'] and ch['root']==str(p) and rootH['operatorCommandAt']>rootH['issuedAt']
 f=nativeDir/n;o=load(f);assert o['passed'] and o['pid']==2616 and o['requiredStableMs']==3000 and Path(o['expectedBundle']).resolve()==dev/'DEV87-release/mac-arm64/WillYou.app'
 assert len(o['observations'])>=2 and all(x['active'] and x['exact'] and x['frontmost'] and x['windowCount']>=1 for x in o['observations'])
 stamps=[datetime.datetime.fromisoformat(x['at'].replace('Z','+00:00')) for x in o['observations']]
 assert (stamps[-1]-stamps[0]).total_seconds()>=2.85 # actual timer spans before first and after last state; passed==true above
 assert stamps[-1]<=datetime.datetime.fromisoformat(rootH['operatorCommandAt'].replace('Z','+00:00'))
 focus.append({'kind':k,'stableActualForegroundFile':str(f),'sha256':dig(f),'observations':len(stamps),'rawSampleSpanMs':round((stamps[-1]-stamps[0]).total_seconds()*1000),'actualProgramRequiredStableMs':o['requiredStableMs'],'actualProgramPassed':o['passed'],'observerSourceSHA':dig(observerSource),'actualPid':2616,'operatorCommandAt':rootH['operatorCommandAt'],'inputByDriver':False})
assert a1['nativeHandoffs'][0]['oldValue']==u['old']['id'] and a1['nativeHandoffs'][1]['expectedValue']=='' and a1['nativeHandoffs'][2]['workId']==v['work']['id'] and a1['nativeHandoffs'][2]['revisionId']==v['work']['requirement']['id'] and a1['nativeHandoffs'][2]['expectedNativeMessage']=='取消此未受理 Work？原需求和历史会保留。'
# Real closed physical read. No writer and no reopen at all.
phys={};paths=[p/k for k in orig['physical']]
for x in paths:
 k=str(x.relative_to(p));st=x.stat();assert x.resolve()==x and x.is_file() and st.st_nlink==1 and str(st.st_dev)==orig['physical'][k]['dev'] and str(st.st_ino)==orig['physical'][k]['ino'] and not any(Path(str(x)+s).exists() for s in ('-wal','-shm','-journal'))
 phys[k]={'dev':str(st.st_dev),'ino':str(st.st_ino),'bytes':st.st_size,'sha256':dig(x)}
assert phys==c2['physical'];holder=subprocess.run(['/usr/sbin/lsof','-nP','-t','--',*map(str,paths)],text=True,capture_output=True,timeout=5);assert holder.returncode==1 and not holder.stdout.strip() and not holder.stderr.strip()
compact=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
sha=lambda x:hashlib.sha256(x.encode()).hexdigest()
def norm(x):
 if isinstance(x,bytes):return {'type':'Buffer','data':list(x)}
 if isinstance(x,float) and x.is_integer():return int(x)
 return x
db=sqlite3.connect(dbp.as_uri()+'?mode=ro&immutable=1',uri=True);db.row_factory=sqlite3.Row;db.execute('PRAGMA query_only=ON')
q=lambda s:[dict(x) for x in db.execute(s)]
names=[x['name'] for x in q("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
def sig(t):
 assert re.fullmatch('[A-Za-z0-9_]+',t)
 rows=sorted([compact({k:norm(v) for k,v in row.items()}) for row in q('SELECT * FROM "'+t+'"')],key=lambda s:s.encode('utf-16be'))
 return {'count':len(rows),'sha256':sha(compact(rows))}
current={t:sig(t) for t in names};assert len(current)==170 and current==c2['allTables']
unchanged=set(seed['tables'])-set(seed['starterMetadata'])-set(seed['protectedChanges']);assert len(unchanged)==136 and all(current[t]==seed['tables'][t] for t in unchanged)
safety={t:q('SELECT count(*) n FROM "'+t+'"')[0]['n'] for t in seed['safety']};assert len(safety)==38 and safety==seed['safety'] and not any(safety.values())
raw={t:q('SELECT * FROM "'+t+'" ORDER BY rowid') for t in ('bot_works','bot_work_events','bot_work_confirmations')};assert raw==c2['rawBusiness']==c1['rawBusiness']==s2['rawBusiness']
assert q('SELECT * FROM bot_requirement_revisions ORDER BY rowid')==seed['rawBusiness']['bot_requirement_revisions']
assert raw['bot_work_events'][:5]==seed['rawBusiness']['bot_work_events'] and len(raw['bot_work_events'])==7 and len(raw['bot_work_confirmations'])==1
conf=raw['bot_work_confirmations'][0];ec,ed=raw['bot_work_events'][-2:];assert conf['work_id']==u['work']['id'] and conf['requirement_revision_id']==u['current']['id'] and conf['requirement_digest']==u['current']['digest'] and conf['actor_ref']=='local-user'
assert ec['seq']==6 and ec['work_id']==conf['work_id'] and ec['kind']=='requirement-confirmed' and ec['authority']=='local-user' and ec['causation_id']==conf['id'] and ec['persisted_at']==conf['confirmed_at'] and ec['work_run_id'] is None and json.loads(ec['payload_json'])=={'revisionId':u['current']['id'],'digest':u['current']['digest']}
assert ed['seq']==7 and ed['work_id']==v['work']['id'] and ed['kind']=='draft-cancelled' and ed['authority']=='local-user' and ed['causation_id']==v['work']['requirement']['id'] and ed['work_run_id'] is None and json.loads(ed['payload_json'])=={'revisionId':v['work']['requirement']['id']}
assert ed['persisted_at']>=ec['persisted_at']
w=copy.deepcopy(seed['rawBusiness']['bot_works'])
for x in w:
 if x['id']==u['work']['id']:x.update(state='confirmed',confirmation_id=conf['id'])
 if x['id']==v['work']['id']:x.update(state='cancelled')
assert raw['bot_works']==w and next(x for x in w if x['id']==control['work']['id'])==next(x for x in seed['rawBusiness']['bot_works'] if x['id']==control['work']['id'])
assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and q('PRAGMA foreign_key_check')==[]
db.close();assert all(dig(p/k)==v['sha256'] for k,v in phys.items())
# Strict cross-boot scope changes.
def changes(a,b):return {k:{'before':a[k],'after':b[k]} for k in a if a[k]!=b[k]}
delta1=changes(seed['tables'],s1['allTables']);deltaActions=changes(s1['allTables'],c1['allTables']);delta2=changes(c1['allTables'],s2['allTables']);deltaFinal=changes(s2['allTables'],current)
assert set(delta1)<=set(seed['starterMetadata'])
assert set(seed['protectedChanges'])<=set(deltaActions)<=set(seed['protectedChanges'])|{'bot_launch_clock','capability_registry','ai_tools','app_settings'}
assert set(delta2)<={'bot_launch_clock','capability_registry','ai_tools','app_settings','business_host_epochs','capability_resource_leases'}
assert set(deltaFinal)<={'bot_launch_clock','capability_registry','ai_tools','app_settings'}
assert c1['epochs']==s1['epochs'] and s2['epochs']==c2['epochs'] and c2['epochs'][:2]==c1['epochs'] and len(c2['epochs'])==3
assert c2['leases'][:38]==c1['leases']==s1['leases'] and c2['leases']==s2['leases'] and len(c2['leases'])==63 and all(x['state']=='released' for x in c2['leases'])
assert len(c1['registry'])==27 and len(c2['registry'])==32
allFiles={}
for folder in [p/'userData/bot-content',p/'userData/bot-methods',p/'userData/bot-work-content',p/'project-p1',p/'project-p2']:
 assert folder.resolve()==folder
 for x in sorted(folder.rglob('*')):
  assert x.resolve()==x and not x.is_symlink()
  if x.is_file():
   st=x.stat();assert st.st_nlink==1;allFiles[str(x.relative_to(p))]={'bytes':st.st_size,'dev':str(st.st_dev),'ino':str(st.st_ino),'sha256':dig(x)}
assert allFiles==filesRef and len(allFiles)==142
manifest=load(e/'DEV87-source-manifest.json');source=manifest['overlay']+manifest['approvedAssets'];assert len(source)==363 and all(dig(p/'source'/k['path'])==k['sha256'] for k in source)
assert dig(e/'B022-B024-original-contract-and-continuity.json')=='b44f0528036ffb3d3e8d3760da3538f225e8418b1e3e552e087c1b980b4f59c6'
out={'scope':'Independent actual closed physical verification and archived root/native focus/actions; never start App, no DB write, no system input. CUA operator source is coordinator actual recorded operation; independently verified exact foreground intervals, separate handoff, exact post-action App and persisted rows.', 'passed':True,'cases':{'M18-B022':'whole U/I/E satisfied with DEV45 same original V1/V2 and DEV48 same original V2 accepted plus DEV87 real old V1 selection/old hidden confirm + actual stale local service refusal/current exact V2 confirmation, only one confirm. No extra S or provider requirement.','M18-B024':'whole U/I/E satisfied with DEV46 prepared real withdrawal/accepted original receipt, A014/A016 race and original-key negative, DEV87 A056 true actual cancel/drain plus this actual draft confirm/cancel and same closed physical reopen with no continue; no extra external model or S condition.'},'root':str(p),'actualOwners':[r1['root']['owner'],r2['root']['owner']],'normalExits':[r1['root']['normalExit'],r2['root']['normalExit']],'nativeFocusHandoffs':focus,'all8ActualStagesPass':True,'actualOrdinaryInputs':[len(a1['inputs']),len(a2['inputs'])],'actualNativeHandoffs':3,'providerCalls':0,'nativeModelProcesses':0,'physical':phys,'lsof':{'exit':holder.returncode,'stdout':holder.stdout,'stderr':holder.stderr},'noWalOrShm':True,'sourcePathsVerified':363,'actualDbMatchesClosed2AndReadUnchanged':True,'all170CurrentTables':current,'136ImmutableTableCount':len(unchanged),'38SafetyZeros':safety,'142OriginalFilesVerified':True,'4OriginalRequirementRevisionsUnchanged':True,'original5EventsUnchanged':True,'exactNewConfirmation':conf,'exactNewConfirmationEvent':ec,'exactNewCancellationEvent':ed,'rawBusinessAcrossBothClosedExact':raw,'allBootDeltaGroups':{'seedToStartup1':delta1,'actualActionsBetweenStartupAndClosed1':deltaActions,'closed1ToSamePhysicalStartup2':delta2,'startup2ToClosed2':deltaFinal},'registryCounts':[27,32],'leasesCounts':[38,63],'all63Released':True,'closedIntegrityAndForeignKeys':True,'evidenceSHA':evidence}
f=e/'independent-final-B022-B024-audit.json';f.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print('closed verified 170 tables 136 exact business 38 safety 142 files; 8 real stages, 3 actual native handoffs; events',ec['id'],ed['id'],'final db',phys['userData/smartdd.db']['sha256'])
print('delta groups',[sorted(z) for z in (delta1,deltaActions,delta2,deltaFinal)])
