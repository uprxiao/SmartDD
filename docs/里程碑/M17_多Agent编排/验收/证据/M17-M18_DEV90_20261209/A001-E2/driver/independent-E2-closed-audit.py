import pathlib,json,sys,hashlib,sqlite3,subprocess
p=pathlib.Path('/private/tmp/willyou-a001-dev87.jfv2hg');assert pathlib.Path(sys.argv[1])==p and p.resolve()==p
e=p/'evidence';u=p/'userData';d=u/'smartdd.db';raw=p/'actual-e/root-result.json';sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
rr=json.loads(raw.read_text());owner=rr['owner'];assert owner['pid']==63937 and owner['birth']=='darwin-proc-v1:1796756261:476190' and owner['main']['data']==str(u);assert rr['normalExit']=={'pid':63937,'code':0,'signal':None} and not rr['complete'] and rr['postHolder']['code']==1 and rr['stoppedAfterFailure']=={'schema':1,'state':'stopped'};assert len(rr['steps'])==2 and rr['steps'][0]['name']=='startup-readonly-exact-scope' and rr['steps'][0]['state']=='observed-pass' and rr['steps'][1]['name']=='actual-global-legacy-navigation' and rr['steps'][1]['state']=='observed-fail'
assert not (p/'actual-e/a001-fixed-transport.json').exists();ui=json.loads((p/'actual-e/a001-ui-result.json').read_text());assert len(ui['inputs'])==1 and ui['inputs'][0]['type']=='one-real-cdp-click' and ui['inputs'][0]['selector']=='[data-testid="nav-bots"]' and len(ui['steps'])==1 and ui['steps'][0]['error']=='Timeout waiting for six official Bot templates';anchor=json.loads((p/'actual-e/startup-anchor.json').read_text());assert anchor['ready'] and anchor['root']==str(p) and anchor['appIdentity']=={'pid':63937,'birth':'darwin-proc-v1:1796756261:476190'} and anchor['all170Compared']==170
helper=e/'willyou-process-identity';assert sha(helper)=='5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080'
def obs(args):
 r=subprocess.run([str(helper),*args],capture_output=True,text=True,timeout=3);assert r.returncode==0 and not r.stderr;return json.loads(r.stdout)
pid_state=obs([str(owner['pid'])]);assert pid_state=={'schema':1,'state':'stopped'}
group=obs(['--owned-process-group',str(owner['pid']),owner['birth']]);assert group=={'schema':5,'state':'stopped','rootPid':owner['pid'],'rootStartedAt':owner['birth'],'processes':[]}
l=subprocess.run(['/usr/sbin/lsof','-nP','-iTCP:3425','-sTCP:LISTEN'],capture_output=True,text=True);assert l.returncode==1 and not l.stdout and not l.stderr
files=[];links={};known={'willyou-mail-work-assistant','willyou-browser-browser','willyou-browser-reproduce-bug','willyou-project-db-diagnostics','willyou-remote-password-ssh'}
for root in (u,p/'home',p/'tmp',p/'project-a',p/'project-b'):
 for f in root.rglob('*'):
  if f.is_symlink():
   assert f.parent==u/'.claude/skills' and f.name in known and f.resolve()==u/'.agents/skills'/f.name and f.resolve().is_dir()
   links[str(f.relative_to(p))]=str(f.resolve().relative_to(p));continue
  assert f.resolve()==f
  if f.is_file():
   assert f.stat().st_nlink==1 and f.name not in ('auth.json','credentials.json','.env','id_rsa','id_ed25519')
   files.append(f)
assert len(links)==5
for i in range(0,len(files),64):
 z=subprocess.run(['/usr/sbin/lsof','-n','-Fn','--',*map(str,files[i:i+64])],capture_output=True,text=True,timeout=10);assert z.returncode==1 and not z.stdout and not z.stderr
for f in (d,u/'.business-host-owner.sqlite',u/'.database-access.sqlite'):assert not any(pathlib.Path(str(f)+s).exists() for s in ('-wal','-shm','-journal'))
base=json.loads((e/'actual-result.json').read_text());cl=json.loads((e/'independent-closed-seed.json').read_text());assert sha(e/'actual-result.json')=='39bb342583aa9ce1890944580edff628d4fe49c3874ebc1e9a2bfb3b2c88ee8f' and sha(e/'independent-closed-seed.json')=='13347e26f6b27ec423f21aee5da5ff6cce325fc703eb70c6e0c6e826daaa952a'
before=sha(d);c=sqlite3.connect(d.as_uri()+'?mode=ro&immutable=1',uri=True);c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');c.execute('BEGIN')
q=lambda sql,args=():[dict(r) for r in c.execute(sql,args)]
j=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'))
norm=lambda v:{'type':'Buffer','data':list(v)} if isinstance(v,bytes) else int(v) if isinstance(v,float) and v.is_integer() else v
def sr(t):
 rows=sorted([j({k:norm(v) for k,v in r.items()}) for r in q('SELECT * FROM "'+t+'"')],key=lambda x:x.encode('utf-16be'))
 return {'count':len(rows),'sha256':hashlib.sha256(j(rows).encode()).hexdigest()}
names=[x['name'] for x in q("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")];assert len(names)==170 and set(names)==set(base['tables'])
sigs={t:sr(t) for t in names};deltas={t:{'before':base['tables'][t],'actual':sigs[t]} for t in names if sigs[t]!=base['tables'][t]}
assert set(deltas)<=set(base['startupMeta']),set(deltas)-set(base['startupMeta'])
assert len(base['safety'])==40 and all(sigs[t]['count']==0 for t in base['safety'])
registry=q('SELECT * FROM capability_registry ORDER BY id');inert=q('SELECT * FROM capability_registry WHERE source_path=? ORDER BY runner',(base['inertSkill']['file']['path'],));assert inert
other=[r for r in registry if r['id'] not in {x['id'] for x in base['rawStartup']['capability_registry']} and r not in inert]
assert q('PRAGMA quick_check')==[{'quick_check':'ok'}] and not q('PRAGMA foreign_key_check')
raw_startup={t:q('SELECT * FROM "'+t+'" ORDER BY rowid') for t in base['startupMeta']}
assert q('SELECT * FROM tasks ORDER BY rowid')==base['rawBusiness']['tasks'] and q('SELECT * FROM agent_tasks ORDER BY rowid')==base['rawBusiness']['agent_tasks']
c.execute('COMMIT');c.close();assert before==sha(d)
immutable={}
for rel,v in cl['allPhysicalFiles'].items():
 f=p/rel;assert f.resolve()==f and f.is_file() and str(f.stat().st_dev)==v['dev'] and str(f.stat().st_ino)==v['ino'] and f.stat().st_nlink==1
 if rel not in ('userData/smartdd.db','userData/.database-access.sqlite','userData/.business-host-owner.sqlite'):
  assert f.stat().st_size==v['bytes'] and sha(f)==v['sha256'];immutable[rel]=v
assert len(immutable)==134
r={'root':str(p),'rawRootResultSHA256':sha(raw),'closedDBSHA256':before,'independentPIDAndGroup':{'original':owner['pid'],'birth':owner['birth'],'state':pid_state,'group':group},'normalExit':rr['normalExit'],'allPrivateFileHolders':0,'physicalFilesCurrent':len(files),'exactNormalPrivateBuiltinLinks':links,'knownNormalPrivateLinksVerified':True,'portVacant':True,'original134ImmutableFilesExact':True,'all170Tables':sigs,'deltas':deltas,'zero40Safety':base['safety'],'actualInertRegistryRows':inert,'otherStartupRegistryRows':other,'actualRawNonsecretStartup':raw_startup,'exactOneActualNavigationClick':ui['inputs'][0],'noBusinessUIOrModelOrNativeIssued':True,'actualScreenshotSHA256':sha(p/'actual-e/actual-global-legacy-navigation-failure.png'),'actualUIResultSHA256':sha(p/'actual-e/a001-ui-result.json'),'startupAnchorSHA256':sha(p/'actual-e/startup-anchor.json'),'changedAfterStartupAnchor':{t:{'startup':anchor['allTables'][t],'closed':sigs[t]} for t in names if anchor['allTables'][t]!=sigs[t]},'originalTwoTaskRowsExact':True,'sourceManifestSHA256':base['sourceManifestSHA'],'oldRootNeverReopen':True}
out=e/'independent-E2-navigation-red-audit.json';assert not out.exists();out.write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n')
print('closed',before,'deltas',len(deltas),'files',len(files),'other registry',len(other),'sha',sha(out))
for x in inert:print(x)
