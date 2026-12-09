#!/usr/bin/env python3
"""Independent fresh B064 seed audit; no App/CLI/provider/listener; exact private closed data only."""
import pathlib,json,sqlite3,contextlib,hashlib,subprocess,sys
p=pathlib.Path('/private/tmp/willyou-b064-dev87-E.yPVGay');u=p/'userData';d=u/'smartdd.db';e=p/'evidence';qdb=p/'integration/skill-integration.db'
j=lambda x:json.loads(x.read_text());h=lambda b:hashlib.sha256(b).hexdigest();sha=lambda f:h(f.read_bytes());seed=j(e/'actual-seed.json');i=j(e/'B064-I-static-skill-ownership-projection.json');worker=j(e/'worker-closed.json')
assert p.resolve()==p and seed['root']==str(p) and seed['sourceManifestSHA']=='581abaa461b219bffcc139e7cf57ae3e64af7bf68a4488c67a5e43ab13c6eb95' and (e/'actual.exit').read_text().strip()=='0'
assert seed['providerNetwork']==seed['secretReads']==seed['externalBotTriggersConfigured']==seed['actualAppLaunches']==seed['actualNativeProcesses']==0
assert not any(seed['counts'].values()) and not seed['schedule']['enabled'] and seed['schedule']['nextDue'] is None
gates=[u/s for s in ('smartdd.db','.business-host-owner.sqlite','.database-access.sqlite')]+[qdb]
assert all(f.is_file() and f.resolve()==f and f.stat().st_nlink==1 for f in gates)
assert all(not pathlib.Path(str(f)+s).exists() for f in gates for s in ('-wal','-shm','-journal'))
def cmd(args):
 r=subprocess.run(args,capture_output=True,text=True,timeout=10);return {'code':r.returncode,'stdout':r.stdout,'stderr':r.stderr}
empty={'code':1,'stdout':'','stderr':''};hold=lambda:cmd(['/usr/sbin/lsof','-nP','-t','--',*map(str,gates)])
assert hold()==empty;pid=worker['processIdentity']['pid'];assert worker['dbClosed'] and worker['gateReleased'] and cmd(['/bin/ps','-p',str(pid),'-o','pid='])==empty
obs=json.loads(subprocess.check_output([str(e/'willyou-process-identity'),'--observe-owned-identities',str(pid),worker['processIdentity']['startedAt']],timeout=5));assert obs['schema']==6 and obs['entries']==[{'pid':pid,'startedAt':worker['processIdentity']['startedAt'],'state':'stopped'}]
before={str(f):sha(f)for f in gates}
compact=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
def norm(v):
 if isinstance(v,bytes):return {'type':'Buffer','data':list(v)}
 if isinstance(v,float) and v.is_integer():return int(v)
 return v
with contextlib.closing(sqlite3.connect(d.as_uri()+'?mode=ro&immutable=1',uri=True))as c:
 c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');q=lambda sql,args=(): [dict(r)for r in c.execute(sql,args)]
 def signature(t):
  rows=sorted([compact({k:norm(x)for k,x in r.items()})for r in q('SELECT * FROM "'+t+'"')],key=lambda x:x.encode('utf-16be'));return {'count':len(rows),'sha256':h(compact(rows).encode())}
 names=[r['name']for r in q("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")];assert len(names)==170
 allTables={t:signature(t)for t in names};assert allTables==seed['allTables']
 assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and not q('PRAGMA foreign_key_check')
 safety={k:q('SELECT count(*) n FROM "'+k+'"')[0]['n']for k in seed['counts']};assert safety==seed['counts'] and not any(safety.values())
 assert q('SELECT id,preset,secret_ref FROM ai_providers')==[{'id':seed['provider']['id'],'preset':'magpie','secret_ref':None}]
 assert q("SELECT id,enabled,next_due,bound_task,revision,repair FROM schedule_plans")==[{'id':seed['schedule']['id'],'enabled':0,'next_due':None,'bound_task':None,'revision':1,'repair':None}]
 assert len(seed['schedule']['config']['compatibility'])==64 and seed['schedule']['config']['compatibility']==seed['scheduleCompatibilityProof']['digest']
 assert json.loads(q('SELECT config FROM schedule_plans')[0]['config'])['compatibility']==seed['scheduleCompatibilityProof']['digest'] and not q('SELECT * FROM schedule_notification_events')
 assert not q('SELECT * FROM schedule_occurrences') and not q('SELECT * FROM schedule_manual_requests')
 assert not q('SELECT * FROM capability_skill_placements')
 # The target E source has not been adopted in DB before UI discovery.
 assert not q('SELECT id FROM capability_registry WHERE source_path=?',(seed['skill']['sourcePath'],))
with contextlib.closing(sqlite3.connect(qdb.as_uri()+'?mode=ro&immutable=1',uri=True))as c:
 c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON')
 assert c.execute('PRAGMA integrity_check').fetchone()[0]=='ok' and not c.execute('PRAGMA foreign_key_check').fetchall()
 assert c.execute('SELECT count(*) FROM capability_skill_placements').fetchone()[0]==0
 z=dict(c.execute('SELECT id,managed,enabled,present,source_path FROM capability_registry WHERE id=?',(i['originalId'],)).fetchone())
 assert z['managed']==0 and z['present']==1 and z['source_path']==i['source']['physical']['path']
 assert c.execute('SELECT COUNT(*) FROM app_secrets').fetchone()[0]==0
 assert c.execute('SELECT COUNT(*) FROM agent_turns').fetchone()[0]==0
assert hold()==empty and all(sha(f)==before[str(f)]for f in gates) and not any(pathlib.Path(str(f)+s).exists() for f in gates for s in ('-wal','-shm','-journal'))
def physical(pth,f):
 a=pathlib.Path(pth);assert a.resolve()==a and a.is_file() and a.stat().st_nlink==1 and sha(a)==f['sha256'];st=a.stat();assert(str(st.st_dev),str(st.st_ino),str(st.st_size))==(f['physical']['dev'],f['physical']['ino'],f['physical']['bytes'])
physical(seed['skill']['sourcePath'],seed['skill']['sourceOriginal']);physical(seed['originalDocument']['path'],seed['originalDocument']);physical(i['source']['physical']['path'],i['source'])
assert i['source']==i['sourceRetained'] and not pathlib.Path(i['actualOwnedLink']['target']).exists() and i['remainingPlacements']==0 and i['removed']['status']=='new'
assert not list((p/'home').iterdir())
files=[]
for f in sorted(x for x in u.rglob('*') if x.is_file() and x not in gates):
 assert f.resolve()==f and f.stat().st_nlink==1;st=f.stat()
 files.append({'path':f.relative_to(u).as_posix(),'dev':str(st.st_dev),'ino':str(st.st_ino),'bytes':st.st_size,'sha256':sha(f)})
own=[{'path':str(f),'dev':str(f.stat().st_dev),'ino':str(f.stat().st_ino),'sha256':sha(f)}for f in gates[:3]]
res={'passed':True,'root':str(p),'sourceManifestSHA':seed['sourceManifestSHA'],'seedSHA':sha(e/'actual-seed.json'),'workerStopped':pid,'exactWorkerBirth':obs['entries'][0],'exactDataFiles':own,'all170Tables':allTables,'originalUserDataFiles':files,'knownPublicLoopbackProviderOnly':True,'zeroCredential':True,'safety':safety,'dbSHA':before[str(d)],'noHolder':empty,'noSidecars':True,'integrityFK':True,'homeEmpty':True,'originalSkill':seed['skill'],'disabledSchedule':seed['schedule'],'actualPureScheduleCompatibilityProof':seed['scheduleCompatibilityProof'],'noInitialScheduleRepairOrNotification':True,'noLegacyScheduleHistoryTouched':True,'localPortNotOpenedOrProbedBySeed':True,'integrationSeparateDBSHA':before[str(qdb)],'integrationActualStaticSkillProofSHA':sha(e/'B064-I-static-skill-ownership-projection.json'),'integrationOriginalSourceRetained':True,'capabilitySkillPlacementsStart':0,'actualAppLaunches':0,'actualProviderCalls':0}
out=e/'independent-closed-E-seed.json';assert not out.exists();out.write_text(json.dumps(res,ensure_ascii=False,indent=2)+'\n');print('PASS seed/I,',len(files),'prelisted actual E files',sha(out))
