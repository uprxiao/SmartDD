from pathlib import Path
import sqlite3,sys,json,hashlib,subprocess,time,os,stat
from contextlib import closing
W=Path(__file__).resolve().parent;P=Path('/private/tmp/willyou-a082-integrated-dev72-w5crbG');E=P/'evidence'
m=json.loads((E/'integrated-app-precondition.json').read_text());s=json.loads((E/'immutable-integration-ready.json').read_text());g=json.loads((E/'git-physical-baseline.json').read_text())
d=Path(m['privateData']);h=Path(m['home']);db=d/'smartdd.db';assert d==P/'userData' and h==P/'home' and db==Path(s['db']) and d.resolve()==d and h.resolve()==h
assert (db.stat().st_dev,db.stat().st_ino)==(s['dbIdentity']['dev'],s['dbIdentity']['ino'])
H=lambda b:hashlib.sha256(b).hexdigest()
SHA=lambda x:H(json.dumps(x,separators=(',',':'),ensure_ascii=False,sort_keys=True,default=lambda v:{'blobSHA256':H(v),'bytes':len(v)}).encode())
mode=sys.argv[1];assert mode in ('prepare','closed-before','live','closed-after');closed=mode!='live'
if closed:assert not any(Path(str(db)+x).exists() for x in ['-wal','-shm','-journal'])
with closing(sqlite3.connect(db.as_uri()+'?mode=ro'+('&immutable=1' if closed else ''),uri=True,timeout=5)) as c:
 c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');c.execute('BEGIN')
 q=lambda x,args=():[dict(r) for r in c.execute(x,args)]
 rows=lambda t,order='rowid':q('SELECT * FROM "'+t+'" ORDER BY '+order)
 rh={t:SHA(rows(t)) for t in s['protectedTables']};hash=SHA(rh)
 assert len(rh)==66 and hash==s['protectedAggregateSha256'],{t:{'before':s['protectedRowHashes'][t],'actual':x} for t,x in rh.items() if x!=s['protectedRowHashes'][t]}
 counts={t:c.execute('SELECT count(*) FROM "'+t+'"').fetchone()[0] for t in m['counts']};assert counts==m['counts']
 assert c.execute('SELECT count(*) FROM bot_native_profile_probes').fetchone()[0]==0
 assert c.execute("SELECT count(*) FROM bot_launch_preparations WHERE state='prepared'").fetchone()[0]==s['preparedCountBefore']==0
 assert all(x['state']=='stopped' for x in q('SELECT state FROM capability_runs')) and all(x['status']=='completed' for x in q('SELECT status FROM agent_turns'))
 assert all(x['state']=='paused' for x in q('SELECT state FROM bot_work_runs')) and all(x['delivery_state']=='delivered' for x in q('SELECT delivery_state FROM agent_delegations'))
 clock=rows('bot_launch_clock');assert len(clock)==1 and SHA(s['launchClockBefore'])==s['launchClockCanonicalSha256']
 a=clock[0];assert a['id']==1 and a['effective_time']>=a['last_wall'] and a['last_wall']<=int(time.time()*1000)+1000
 if mode in ('prepare','closed-before'):
  assert clock==s['launchClockBefore'];prior=clock;relation='exact fixture clock'
 else:
  prior=json.loads(sys.argv[4]);b=prior[0];assert len(prior)==1 and a['last_wall']>=b['last_wall'] and a['effective_time']>=b['effective_time'] and a['last_uptime']>=b['last_uptime']
  delta=a['last_uptime']-b['last_uptime'];assert max(a['last_wall'],b['effective_time']+delta)<=a['effective_time']<=max(a['last_wall'],b['effective_time'])+delta
  relation='actual production max-wall/monotonic sample; original synthetic clock epoch explicitly retained, no prepared'
 profiles=rows('ai_profiles','id');configs=rows('ai_run_configs','profile_id');tools=rows('ai_tools','id');epochs=rows('business_host_epochs')
 assert all(x['env']=='[]' and x['args']=='[]' for x in profiles)
 assert all(x['provider_id'] is None and x['models']=='[]' and x['default_model'] is None for x in configs) and all(x['login']=='none' for x in tools)
 artifacts={}
 for x in q("SELECT v.id,v.content_id,v.digest,o.owner_id,o.project_id,o.bytes FROM bot_artifact_versions v JOIN bot_content_objects o ON o.id=v.content_id ORDER BY v.id"):
  f=d/'bot-work-content/objects'/SHA({'kind':'work','id':x['owner_id'],'projectId':x['project_id']})/x['content_id']
  assert f.is_file() and not f.is_symlink() and f.resolve()==f and H(f.read_bytes())==x['digest'] and f.stat().st_size==x['bytes']
  artifacts[x['id']]={'path':str(f),'sha':x['digest'],'bytes':x['bytes'],'dev':f.stat().st_dev,'ino':f.stat().st_ino}
 assert len(artifacts)==3
 baselineFile=W/'catalog-artifact-baseline.json'
 if mode=='prepare':
  assert not baselineFile.exists() and not epochs and H(db.read_bytes())==s['dbSHA256']
  # Nonempty HOME is explicitly and only three registered synthetic Git trees.
  exact={}
  for path in [h,*sorted(h.rglob('*'))]:
   assert not path.is_symlink();st=path.lstat();o={'mode':oct(stat.S_IMODE(st.st_mode)),'dev':st.st_dev,'ino':st.st_ino}
   if path.is_file():o.update(kind='file',bytes=st.st_size,sha256=H(path.read_bytes()))
   else:assert path.is_dir();o['kind']='directory'
   exact[str(path.relative_to(P))]=o
  assert exact==g['initialFullHOMEPathAllowlist'] and g['noCredentialHOMEOrGitOrDB']
  baselineFile.write_text(json.dumps({'profiles':profiles,'configs':configs,'artifacts':artifacts,'homeAllowlistExact':True},ensure_ascii=False,indent=2)+'\n')
 else:
  v=json.loads(baselineFile.read_text());assert v['artifacts']==artifacts
  if mode=='closed-before':
   assert profiles==v['profiles'] and configs==v['configs'] and not epochs and H(db.read_bytes())==s['dbSHA256']
  else:
   assert len(sys.argv)==5 and len(epochs)==1 and epochs[0]['owner_pid']==int(sys.argv[2]) and epochs[0]['owner_started_at']==sys.argv[3]
   assert len(profiles)==len(v['profiles']) and len(configs)==len(v['configs']) and sum(x['is_default'] for x in profiles)<=1
   for a,b in zip(v['profiles'],profiles):assert {k:x for k,x in a.items() if k!='is_default'}=={k:x for k,x in b.items() if k!='is_default'}
   for a,b in zip(v['configs'],configs):
    allowed={'sort_order','home_visible','logged_out'}
    assert {k:x for k,x in a.items() if k not in allowed}=={k:x for k,x in b.items() if k not in allowed} and b['home_visible']<=a['home_visible'] and b['logged_out']>=a['logged_out']
 if closed:assert c.execute('PRAGMA quick_check').fetchone()[0]=='ok' and not q('PRAGMA foreign_key_check')
 c.execute('COMMIT')
git=json.loads(subprocess.check_output([sys.executable,str(E/'audit-integration-physical.py'),'--snapshot'],text=True,timeout=15))
assert git['hash']==g['protectedGitPhysicalSha256']=='8e0372733f7402cdcfd74604c77c8c3b9b7ab458e1ad85ed8840dafed0f29684' and git['physicalObjects']==117
print(json.dumps({'counts':counts,'hash':hash,'gitHash':git['hash'],'gitObjects':git['physicalObjects'],'protectedTables':66,'clock':{'before':prior,'after':clock,'relation':relation,'rawSHA':SHA(clock),'preparedCount':0},'artifacts':artifacts,'hostEpochs':epochs,'profiles':[{'id':x['id'],'is_default':x['is_default']} for x in profiles],'configs':[{k:x[k] for k in ('profile_id','source','sort_order','home_visible','logged_out')} for x in configs],'currentQualificationCount':0},ensure_ascii=False,separators=(',',':')))
