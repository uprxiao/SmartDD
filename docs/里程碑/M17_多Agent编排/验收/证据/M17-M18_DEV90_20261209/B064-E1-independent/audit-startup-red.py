#!/usr/bin/env python3
"""Independent B064 first actual startup failure; closed immutable observation only."""
import ast,contextlib,hashlib,json,pathlib,sqlite3,re,subprocess
D=pathlib.Path('/private/tmp/willyou-b064-dev87-E.fKOUNs');U=D/'userData';E=D/'evidence';R=D/'actual-e';A=pathlib.Path(__file__).resolve().parent;db=U/'smartdd.db';S=pathlib.Path('/private/tmp/willyou-bot-development.g3HVpS/DEV87-source')
assert all(x.resolve()==x for x in (D,U,E,R,A,db,S))
j=lambda p:json.loads(p.read_text());h=lambda b:hashlib.sha256(b).hexdigest();dig=lambda p:h(p.read_bytes());compact=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
seed=j(E/'actual-seed.json');prior=j(E/'independent-closed-E-seed.json');r=j(R/'root-result.json')
assert dig(E/'actual-seed.json')=='2c0fe02eeeef0cf090bfa4291d6db29e261dff85cfde8d4de7486c8abc57edad' and dig(E/'independent-closed-E-seed.json')=='d9e8f406b395c58c704da361e64e0fb0ba69df6c7c4e7deb46d565518ac9cd27'
assert r['source']==seed['sourceManifestSHA']=='581abaa461b219bffcc139e7cf57ae3e64af7bf68a4488c67a5e43ab13c6eb95' and r['asar']=='5fd0df42e03d537404fc50215b0c5d24e41a690997540363fd473431d5eea883'
assert len(r['steps'])==1 and r['steps'][0]['state']=='observed-fail' and "AssertionError: ['schedule_notification_events', 'schedule_plans']" in r['steps'][0]['error']
assert r['inputs']==[] and r['actualExternalSuppliers']==r['actualToolOutputs']==0 and r['rendererErrors']==[] and not (R/'local-fixed-trace.json').exists()
assert r['owner']['pid']==62944 and r['owner']['birth']=='darwin-proc-v1:1796756204:311928' and r['normalExit']=={'pid':62944,'code':0,'signal':None} and r['postHolder']['code']==1
gates=[pathlib.Path(z['path'])for z in prior['exactDataFiles']];assert all(g.is_file() and g.resolve()==g for g in gates) and not any(pathlib.Path(str(g)+suffix).exists()for g in gates for suffix in ('-wal','-shm','-journal'))
def cmd(a):
 z=subprocess.run(a,capture_output=True,text=True,timeout=10);return {'code':z.returncode,'stdout':z.stdout,'stderr':z.stderr}
empty={'code':1,'stdout':'','stderr':''};holder=lambda:cmd(['/usr/sbin/lsof','-nP','-t','--',*map(str,gates)])
assert holder()==empty
dbHash=dig(db);mtime=db.stat().st_mtime_ns
ids=[{'pid':r['owner']['pid'],'startedAt':r['owner']['birth']},{'pid':seed['owner']['pid'],'startedAt':seed['owner']['startedAt']}]
obs=json.loads(subprocess.check_output([str(E/'willyou-process-identity'),'--observe-owned-identities']+[a for z in ids for a in (str(z['pid']),z['startedAt'])],timeout=5));assert obs['schema']==6 and len(obs['entries'])==2 and all(a==dict(b,state='stopped')for a,b in zip(obs['entries'],ids))
assert all(cmd(['/bin/ps','-p',str(z['pid']),'-o','pid='])==empty for z in ids)
sets={}
for n in ast.parse((D/'driver/audit-b064.py').read_text()).body:
 if isinstance(n,ast.Assign) and len(n.targets)==1 and isinstance(n.targets[0],ast.Name) and n.targets[0].id in ('startup','ordinary'):sets[n.targets[0].id]=ast.literal_eval(n.value)
startup=sets['startup'];extra={'schedule_notification_events','schedule_plans'}
def norm(v):
 if isinstance(v,bytes):return {'type':'Buffer','data':list(v)}
 if isinstance(v,float) and v.is_integer():return int(v)
 return v
def sig(rows):return {'count':len(rows),'sha256':h(compact(sorted([compact({k:norm(x)for k,x in r.items()})for r in rows],key=lambda x:x.encode('utf-16be'))).encode())}
with contextlib.closing(sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True))as c:
 c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');q=lambda sql,args=():[dict(x)for x in c.execute(sql,args)]
 n=lambda t:q('SELECT count(*) n FROM "'+t+'"')[0]['n']
 assert n('app_secrets')==0
 tables=[x['name']for x in q("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")];assert len(tables)==170 and set(tables)==set(seed['allTables'])
 hashes={t:sig(q('SELECT * FROM "'+t+'"'))for t in tables};delta={t for t in tables if hashes[t]!=seed['allTables'][t]}
 assert delta-startup==extra,sorted(delta-startup)
 assert all(hashes[t]==seed['allTables'][t]for t in tables if t not in startup|extra)
 old=seed['rawScope']['schedule_plans'];new=q('SELECT * FROM schedule_plans')
 assert len(old)==len(new)==1 and old[0]['id']==new[0]['id']==seed['schedule']['id']
 old,new=old[0],new[0];fields={k:{'before':v,'after':new[k]}for k,v in old.items()if v!=new[k]}
 assert set(fields)=={'revision','repair','updated_at'} and old['revision']==1 and new['revision']==2 and old['repair'] is None and new['repair']=='智能体或供应商配置变化，需要重新确认' and new['updated_at']>old['updated_at']
 assert old['enabled']==new['enabled']==0 and old['next_due']==new['next_due'] is None and old['bound_task']==new['bound_task'] is None and old['schedule']==new['schedule'] and old['config']==new['config'] and not json.loads(old['config']).get('compatibility')
 notices=q('SELECT * FROM schedule_notification_events');assert len(notices)==1
 notice=notices[0];assert notice['key']==old['id']+':repair:2' and notice['plan_id']==old['id'] and notice['status']=='repair' and all(notice[x] is None for x in ('run_id','task_id','turn_id','request_id'))
 assert notice['created_at']>=new['updated_at']
 zeros={t:n(t)for t in seed['counts']};assert zeros==seed['counts'] and all(v==0 for v in zeros.values())
 assert n('capability_skill_placements')==0
 skill=q('SELECT id,kind,name,runner,source_path,source_scope,managed,enabled,auto_approve,present FROM capability_registry WHERE name=?',(seed['skill']['name'],))
 assert len(skill)==1 and skill[0]['source_path']==seed['skill']['sourcePath'] and skill[0]['kind']=='skill' and skill[0]['runner']=='claude' and skill[0]['source_scope']=='user' and skill[0]['managed']==0 and skill[0]['present']==1 and skill[0]['auto_approve']==0
 assert q('SELECT id,preset,secret_ref FROM ai_providers')==[{'id':seed['provider']['id'],'preset':'magpie','secret_ref':None}]
 assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and not q('PRAGMA foreign_key_check')
assert holder()==empty and dig(db)==dbHash and db.stat().st_mtime_ns==mtime
assert not any(pathlib.Path(str(g)+suffix).exists()for g in gates for suffix in ('-wal','-shm','-journal'))
for f in prior['originalUserDataFiles']:
 p=U/f['path'];a=p.stat();assert p.resolve()==p and a.st_nlink==1 and dig(p)==f['sha256'] and (str(a.st_dev),str(a.st_ino),a.st_size)==(f['dev'],f['ino'],f['bytes'])
for f in (seed['skill']['sourceOriginal'],seed['originalDocument']):
 x=pathlib.Path(f['physical']['path']);a=x.stat();assert x.resolve()==x and dig(x)==f['sha256'] and (str(a.st_dev),str(a.st_ino),str(a.st_size))==(f['physical']['dev'],f['physical']['ino'],f['physical']['bytes'])
src=S/'src/main/core/schedules/service.ts';st=S/'src/main/core/schedules/store.ts';wi=S/'src/main/core/agent/wiring.ts';pl=S/'src/main/core/agent/profile-launch.ts'
assert 'profile.compatibility!==cfg.compatibility' in src.read_text() and 'input.config.compatibility=profile.compatibility' in src.read_text()
assert 'revision=revision+1' in st.read_text() and "status:'repair'" in src.read_text()
assert 'compatibility:sha256(JSON.stringify({driver:launch.driverId,profile:launch.compatibility}))' in wi.read_text()
out={'classification':'Original B064 E1 external startup observation red due lower-level fixture missing current ScheduleService compatibility. Real application correctly repairs only the disabled own fixture; no execution/new trigger. Preserve E1, no App/UI/local listener/provider or Skill management action.','root':str(D),'originalResultSHA256':dig(R/'root-result.json'),'exactOwnedBirthsStopped':obs['entries'],'originalNormalExit':r['normalExit'],'DBSHAUnchangedByObserver':dbHash,'noHolderNoWAL':True,'all170Tables':{'extraBeyondKnownStartup':sorted(delta-startup),'actualDelta':sorted(delta),'protectedCount':len(tables)-len(startup|extra),'scheduleTableSignatures':{t:{'before':seed['allTables'][t],'after':hashes[t]}for t in extra}},'scheduleOriginalId':old['id'],'onlyThreePlanFieldChanges':fields,'oldPlan':old,'actualPlan':new,'oneExactRepairNotice':notice,'sameDisabledNoNextDueNoBoundTaskNoOccurrence':True,'zeroCounts':zeros,'originalSkillStaticDiscoveryOnly':skill[0],'originalSourceAndOrdinaryFilesPreserved':True,'original132DataFilesPreserved':True,'sourceAttribution':[{'path':str(x.relative_to(S)),'sha256':dig(x)}for x in (src,st,wi,pl)],'nativeOrActualAppEThroughSkillNotPerformed':True,'productRegressionNotEstablished':True,'nextFreshSeedMustUseActualCurrentScheduleProfileCompatibilityWithoutNativeLaunch':True}
p=A/'B064-E1-startup-red-independent.json';p.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n');print(str(p),dig(p),fields,notice['status'])
