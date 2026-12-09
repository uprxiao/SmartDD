#!/usr/bin/env python3
# Read-only observer of the exact new private A082 root; no App operation.
from pathlib import Path
import sys,sqlite3,json,hashlib,re,time
from contextlib import closing
R=Path(__file__).resolve().parent
P=Path('/private/tmp/willyou-a082-dev72-KOdWp2');E=P/'evidence'
seed=json.loads((E/'A082-private-app-precondition.json').read_text());imm=json.loads((E/'immutable-ready.json').read_text());baseline=json.loads((E/'startup-business-baseline.json').read_text())
d=Path(seed['data']).resolve();db=d/'smartdd.db';assert d==Path('/private/tmp/willyou-a082-dev72-KOdWp2/tmp/case-kPPFBY/userData') and db==Path(imm['db'])
assert str(db.stat().st_dev)==str(imm['dbIdentity']['dev']) and str(db.stat().st_ino)==str(imm['dbIdentity']['ino'])
HASH=lambda b:hashlib.sha256(b).hexdigest()
SHA=lambda x:HASH(json.dumps(x,separators=(',',':'),ensure_ascii=False,sort_keys=True,default=lambda v:{'blobSHA256':HASH(v),'bytes':len(v)}).encode())
mode=sys.argv[1];assert mode in ('prepare','closed-before','live','closed-after')
closed=mode!='live'
if closed:assert not any(Path(str(db)+s).exists() for s in ['-wal','-shm','-journal'])
uri=db.as_uri()+'?mode=ro'+('&immutable=1' if closed else '')
with closing(sqlite3.connect(uri,uri=True,timeout=5)) as c:
 c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');c.execute('BEGIN')
 q=lambda sql,args=():[dict(x) for x in c.execute(sql,args)]
 allTables={x['name'] for x in q("SELECT name FROM sqlite_master WHERE type='table'")}
 rows=lambda table,order='rowid':q('SELECT * FROM "'+table+'" ORDER BY '+order)
 assert set(baseline['protectedTables'])<=allTables
 rowhash={t:SHA(rows(t)) for t in baseline['protectedTables']};aggregate=SHA(rowhash)
 assert aggregate==baseline['protectedAggregateSha256'],{t:{'expected':baseline['protectedRowHashes'][t],'actual':v} for t,v in rowhash.items() if v!=baseline['protectedRowHashes'][t]}
 counts={t:c.execute('SELECT count(*) FROM "'+t+'"').fetchone()[0] for t in seed['counts']};assert counts==seed['counts'],counts
 profiles=rows('ai_profiles','id');configs=rows('ai_run_configs','profile_id');tools=rows('ai_tools','id');probes=rows('bot_native_profile_probes')
 assert all(x['env']=='[]' and x['args']=='[]' for x in profiles)
 assert all(x['provider_id'] is None and x['models']=='[]' and x['default_model'] is None for x in configs)
 assert all(x['login']=='none' for x in tools),'Unexpected isolated real login; stop'
 # Assert the only native-profile row is the explicitly historical controlled
 # precondition with a different actual host digest; never current qualification.
 assert len(probes)==1 and probes[0]['host_contract']!='c38b29213940460ef01178835e9df89d0ecf08198305ddbe2c8b94c81bfd4cd2'
 for t,states in [('capability_runs',('stopped',)),('agent_turns',('completed',)),('bot_admissions',('released',)),('bot_budget_operations',('settled',))]:
  column='status' if t=='agent_turns' else 'state'
  assert all(x['s'] in states for x in q('SELECT DISTINCT '+column+' AS s FROM "'+t+'"')),(t,q('SELECT DISTINCT '+column+' AS s FROM "'+t+'"'))
 epochs=rows('business_host_epochs')
 # Launch history reads legitimately sample this durable singleton. Protect
 # its exact raw checkpoint separately from all 66 exact business tables.
 clock=rows('bot_launch_clock');originalClock=baseline['launchClockBefore']
 assert len(clock)==len(originalClock)==1 and SHA(originalClock)==baseline['launchClockCanonicalSha256']
 assert c.execute("SELECT count(*) FROM bot_launch_preparations WHERE state='prepared'").fetchone()[0]==baseline['preparedCountBefore']==0
 vClock=clock[0]
 assert vClock['id']==1 and set(vClock)=={'id','last_wall','last_uptime','effective_time'} and all(type(x) is int and x>=0 for x in vClock.values())
 assert vClock['effective_time']>=vClock['last_wall'] and vClock['last_wall']<=int(time.time()*1000)+1000
 if mode in ('prepare','closed-before'):
  assert clock==originalClock;clockCheck={'basis':'exact fixture clock singleton','before':clock,'after':clock,'rawSha256':SHA(clock),'preparedCount':0}
 else:
  assert len(sys.argv)==5
  prev=json.loads(sys.argv[4]);assert isinstance(prev,list) and len(prev)==1
  x=prev[0];assert x['id']==1 and vClock['last_wall']>=x['last_wall'] and vClock['effective_time']>=x['effective_time']
  if vClock['last_uptime']>=x['last_uptime']:
   delta=vClock['last_uptime']-x['last_uptime']
   assert max(vClock['last_wall'],x['effective_time']+delta)<=vClock['effective_time']<=max(vClock['last_wall'],x['effective_time'])+delta
   relation='same monotonic epoch; conservative sample bounds verified'
  else:
   # Controlled precondition uses process monotonic; the actual host can
   # establish a new checkpoint only when no original preparation is live.
   assert prev==originalClock and vClock['last_wall']>=x['last_wall']
   assert vClock['effective_time']<=max(vClock['last_wall'],x['effective_time'])+5000+(vClock['last_wall']-x['last_wall'])
   relation='initial trusted-host checkpoint change; zero live preparation'
  clockCheck={'basis':relation,'before':prev,'after':clock,'rawSha256':SHA(clock),'preparedCount':0,'originalFixtureClock':originalClock}
 a=seed['A'];art=q('SELECT * FROM bot_artifact_versions WHERE id=?',(a['artifactRef']['versionId'],));assert len(art)==1
 art=art[0];assert art['digest']==a['artifactMarkdownSha'] and art['source_task_id']==a['routeA']['taskId']
 obj=q('SELECT * FROM bot_content_objects WHERE id=?',(art['content_id'],));assert len(obj)==1 and obj[0]['digest']==a['artifactMarkdownSha'];obj=obj[0]
 raw=d/'bot-work-content/objects'/SHA({'kind':'work','id':obj['owner_id'],'projectId':obj['project_id']})/obj['id']
 assert raw.is_file() and not raw.is_symlink() and raw.resolve()==raw and HASH(raw.read_bytes())==obj['digest']
 physical={k:v for k,v in seed['physicalFiles'].items()};physical['Artifact']={'path':str(raw),'sha':obj['digest']}
 for k,v in physical.items():
  p=Path(v['path']);assert p.is_file() and not p.is_symlink() and p.resolve()==p and HASH(p.read_bytes())==v['sha'],k
  s=p.stat();v.update(dev=str(s.st_dev),ino=str(s.st_ino),bytes=s.st_size)
 if mode=='prepare':
  assert not epochs and HASH(db.read_bytes())==imm['dbSHA256']
  assert all(v['is_default']==0 for v in profiles)
  v={'profiles':profiles,'configs':configs,'probes':probes,'physical':physical,'toolsClassification':[{k:x[k] for k in ('id','kind','installed','login')} for x in tools]}
  out=R/'catalog-and-physical-baseline.json';assert not out.exists();out.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
 else:
  v=json.loads((R/'catalog-and-physical-baseline.json').read_text())
  assert physical==v['physical']
  if mode=='closed-before':
   assert profiles==v['profiles'] and configs==v['configs'] and probes==v['probes'] and not epochs and HASH(db.read_bytes())==imm['dbSHA256']
  else:
   assert len(sys.argv)==5;pid=int(sys.argv[2]);birth=sys.argv[3];assert re.fullmatch(r'darwin-proc-v1:[1-9]\d*:\d+',birth)
   assert len(epochs)==1 and epochs[0]['owner_pid']==pid and epochs[0]['owner_started_at']==birth
   assert len(configs)==len(v['configs']) and len(profiles)==len(v['profiles']) and sum(x['is_default'] for x in profiles)<=1
   for old,new in zip(v['profiles'],profiles):assert {k:x for k,x in old.items() if k!='is_default'}=={k:x for k,x in new.items() if k!='is_default'}
   for old,new in zip(v['configs'],configs):
    allowed={'sort_order','home_visible','logged_out'}
    assert {k:x for k,x in old.items() if k not in allowed}=={k:x for k,x in new.items() if k not in allowed}
    assert new['home_visible']<=old['home_visible'] and new['logged_out']>=old['logged_out']
   assert sorted(x['sort_order'] for x in configs)==list(range(len(configs)))
   old,new=v['probes'][0],probes[0];allowed={'state','stage','updated_at','invalidated_at','invalidation_reason'}
   assert {k:x for k,x in old.items() if k not in allowed}=={k:x for k,x in new.items() if k not in allowed}
   assert (new['state']=='verified' and new['invalidated_at']==old['invalidated_at']) or (new['state'] in ('invalidated','stale') and new['invalidated_at'] is not None)
   # Any default after actual discovery is original, visible and available;
   # no new capabilities/credentials/role scope. Normal catalog metadata alone
   # is outside the protected business hash and reported explicitly.
   dt=[x for x in profiles if x['is_default']]
   if dt:
    dc=next(x for x in configs if x['profile_id']==dt[0]['id']); t=next(x for x in tools if x['id']==dc['tool_id'])
    assert dc['home_visible'] and not dc['logged_out'] and t['installed']
 if closed:
  assert c.execute('PRAGMA quick_check').fetchone()[0]=='ok' and not q('PRAGMA foreign_key_check')
 c.execute('COMMIT')
result={'case':'A082','mode':mode,'counts':counts,'hash':aggregate,'protectedTableCount':len(rowhash),'allProtectedExact':True,'launchClockCheck':clockCheck,'fileFacts':physical,
        'catalog':{'profiles':[{'id':x['id'],'is_default':x['is_default']} for x in profiles],'configs':[{k:x[k] for k in ('profile_id','source','sort_order','logged_out','home_visible')} for x in configs],'tools':[{k:x[k] for k in ('id','kind','installed','login')} for x in tools],'historicalProbe':[{k:x[k] for k in ('request_id','host_contract','state','invalidated_at')} for x in probes],'actualHostProbeCount':0},
        'hostEpochs':epochs,'physicalDB':str(db),'dbIdentity':imm['dbIdentity']}
print(json.dumps(result,ensure_ascii=False,separators=(',',':')))
