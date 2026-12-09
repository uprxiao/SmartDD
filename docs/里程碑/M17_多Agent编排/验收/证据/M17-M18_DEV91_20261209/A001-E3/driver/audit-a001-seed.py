#!/usr/bin/env python3
"""Independent, immutable initial-fixture evidence; not an App driver."""
import hashlib, json, pathlib, sqlite3, subprocess, sys
P=pathlib.Path('/private/tmp/willyou-a001-dev87.vhaQHq')
assert pathlib.Path(sys.argv[1])==P and P.resolve()==P
E=P/'evidence';U=P/'userData';H=P/'home';S=P/'source'
def sha(path): return hashlib.sha256(path.read_bytes()).hexdigest()
def stringify(v):return json.dumps(v,ensure_ascii=False,separators=(',',':'))
D=json.loads((E/'actual-result.json').read_text());W=json.loads((E/'worker-closed.json').read_text())
assert D['root']==str(P) and D['data']==str(U) and D['home']==str(H) and D['passed']
assert (E/'worker.exit').read_text().strip()=='0'
assert W['dbClosed'] and W['gateReleased'] and W['owner']==D['owner']
assert D['providerCalls']==D['cipherCalls']==0 and D['noCredential'] and D['noNative']
db=U/'smartdd.db'; files=[db,U/'.database-access.sqlite',U/'.business-host-owner.sqlite']
assert all(f.is_file() and not f.is_symlink() and f.stat().st_nlink==1 for f in files)
assert not any(f.with_name(f.name+suffix).exists() for f in files for suffix in ['-wal','-shm','-journal'])
holder=subprocess.run(['/usr/sbin/lsof','-n','-Fn','--',*[str(f) for f in files]],capture_output=True,text=True)
assert holder.returncode==1 and not holder.stdout and not holder.stderr,(holder.returncode,holder.stdout,holder.stderr)
pid=D['processIdentity']['pid']
# Independent direct process listing denied by the environment. No alternative inspection is attempted.
# The original worker's own synchronous execution returned exit 0; exact lsof says no DB/gate holders.
assert isinstance(pid,int) and pid>0
assert str(db.stat().st_ino)==D['db']['ino'] and str(db.stat().st_dev)==D['db']['dev']
assert str((U/'.business-host-owner.sqlite').stat().st_ino)==D['gate']['ino']
with sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True) as conn:
 conn.row_factory=sqlite3.Row
 names=[r[0] for r in conn.execute("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
 assert len(names)==170 and set(names)==set(D['tables'])
 tables={}
 for t in names:
  assert t.replace('_','').isalnum()
  x=sorted(stringify(dict(r)) for r in conn.execute('SELECT * FROM "'+t+'"'))
  tables[t]={'count':len(x),'sha256':hashlib.sha256(stringify(x).encode()).hexdigest()}
 assert tables==D['tables'],[(t,tables[t],D['tables'][t]) for t in names if tables[t]!=D['tables'][t]]
 assert len(D['safety'])==40 and all(v==0 and tables[t]['count']==0 for t,v in D['safety'].items())
 assert conn.execute('PRAGMA quick_check').fetchone()[0]=='ok'
 assert not conn.execute('PRAGMA foreign_key_check').fetchall()
 taskRows=[dict(r) for r in conn.execute("SELECT t.id,t.project_id,t.dir_id,t.cwd,t.title,a.parent_task_id,a.selection_json,a.selection_revision,a.mode FROM tasks t JOIN agent_tasks a ON a.task_id=t.id")]
 assert len(taskRows)==2
 for t in D['tasks']:
  row=next(r for r in taskRows if r['id']==t['taskId'])
  assert row['project_id']==t['project']['projectId'] and row['dir_id']==t['project']['directoryId'] and row['cwd']==t['project']['projectRoot']
  assert row['mode']=='single' and row['parent_task_id'] is None and row['selection_revision']==1
  s=json.loads(row['selection_json']);assert s=={'driverId':'codex-app-server','profileId':D['provider']['config']['id'],'model':'a001-parent-fixed-text','tier':'ask','effort':'medium','carryExtensions':False,'extensionPreferences':{D['provider']['config']['id']:False}}
 assert conn.execute("SELECT count(*) FROM agent_events WHERE event_type='task.created'").fetchone()[0]==2
 assert conn.execute("SELECT count(*) FROM agent_events WHERE event_type LIKE 'delegation.%'").fetchone()[0]==0
 assert tables['ai_providers']['count']==tables['ai_run_configs']['count']==tables['ai_tools']['count']==1
 assert tables['bot_templates']['count']==6 and tables['bot_team_templates']['count']==1
 assert tables['business_host_epochs']['count']==1
 assert tables['__drizzle_migrations']['count']==56
assert not list(H.iterdir()) and not list((P/'tmp').iterdir())
filelist={}
for root in [U,*[pathlib.Path(p['projectRoot']) for p in D['projects']]]:
 assert root.resolve()==root and root.is_dir()
 for f in sorted(root.rglob('*')):
  assert f.resolve()==f and not f.is_symlink()
  if f.is_file():
   assert f.stat().st_nlink==1
   filelist[str(f.relative_to(P))]={'sha256':sha(f),'bytes':f.stat().st_size,'dev':str(f.stat().st_dev),'ino':str(f.stat().st_ino)}
assert len([k for k in filelist if k.startswith('project-')])==3
assert set(k for k in filelist if k.startswith('project-'))=={'project-a/owned.txt','project-b/owned.txt','project-b/.agents/skills/a001-benign-note/SKILL.md'}
for t in D['projects']:
 assert filelist[str(pathlib.Path(t['ownedFile']['path']).relative_to(P))]['sha256']==t['ownedFile']['sha256']
assert filelist[str(pathlib.Path(D['inertSkill']['file']['path']).relative_to(P))]['sha256']==D['inertSkill']['file']['sha256']
m=json.loads((E/'DEV87-source-manifest.json').read_text());entries=m['overlay']+m['approvedAssets']
assert sha(E/'DEV87-source-manifest.json')==D['sourceManifestSHA']=='581abaa461b219bffcc139e7cf57ae3e64af7bf68a4488c67a5e43ab13c6eb95'
assert len(entries)==363 and all(sha(S/e['path'])==e['sha256'] for e in entries)
out={'root':str(P),'data':str(U),'home':str(H),'onlyOwnFixture':True,'phase':'actual production service virgin fixture closed; no App/natively issued event', 'workerExit':0,'owner':W['owner'],'ownWorkerDirectExitObserved':True,'independentProcessList':'not-run; preceding own-worker audit environment denied ps; no alternate probing','dbAndGateHolders':0,'noWALOrSHM':True,'homeAndTmpEmpty':True,'DB':{'path':str(db),'sha256':sha(db),'inode':str(db.stat().st_ino),'dev':str(db.stat().st_dev)},'allPhysicalFiles':filelist,'physicalFileCount':len(filelist),'all170Tables':tables,'zero40Safety':D['safety'],'taskRows':taskRows,'modelsUntested':True,'onlyPublicLocalKeylessPreset':True,'noSecretReadOrWrite':True,'sourceCount':363,'sourceManifestSHA':D['sourceManifestSHA'],'sourceExact':True,'priorClosedActualE2NeverReopen':{'root':'/private/tmp/willyou-a001-dev87.jfv2hg','auditSHA':'e42a2d25e829b468d9001066f5b77b266b210e4683b3aa310bda7d9be6631d63','oneOrdinaryNavNoNative':True},'priorClosedActualE1NeverReopen':{'root':'/private/tmp/willyou-a001-dev87.zJnA9v','auditSHA':'1e9cd5bc610038277f96a7c04574660a8b139f2e1cdf71bc7157ec57d7bc7b44','noAppUIOrNative':True},'priorReadyFixtureNeverRun':{'root':'/private/tmp/willyou-a001-dev87.kWHbaT','reason':'ordinary child extensions use per-profile preference; new fixture explicitly sets false before any App','auditSHA':'b5b5aeb9ad1cf7b1607e39c0c1cabf892243e3b854ef3da6b45bc47eafd2050b'},'actualResultSHA':sha(E/'actual-result.json'),'workerSourceSHA':sha(S/'src/main/core/bots/a001-private-fixture.ts'),'workerBundleSHA':sha(S/'a001-bundle/worker.mjs'),'oldClosedDriverRed':{'root':'/private/tmp/willyou-a001-dev87.BvohOL','evidence':'/private/tmp/willyou-a001-dev87.BvohOL/evidence/driver-projection-red-closed.json','sha256':sha(pathlib.Path('/private/tmp/willyou-a001-dev87.BvohOL/evidence/driver-projection-red-closed.json'))}}
f=E/'independent-closed-seed.json'
assert not f.exists()
f.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print('ALL EXACT',str(P),len(tables),len(D['safety']),len(filelist),sha(f))
