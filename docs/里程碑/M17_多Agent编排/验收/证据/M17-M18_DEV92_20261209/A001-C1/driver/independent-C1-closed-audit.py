"""Only the explicitly stopped C1 original data. No App/native restart."""
from pathlib import Path
import collections,hashlib,json,sqlite3,subprocess,sys
P=Path('/private/tmp/willyou-a001-dev87.vhaQHq');assert Path(sys.argv[1])==P and P.resolve()==P;U=P/'userData';DB=U/'smartdd.db';E=P/'evidence';O=P/'actual-continuation';D=P/'driver'
dig=lambda f:hashlib.file_digest(f.open('rb'),'sha256').hexdigest()
sha=lambda b:hashlib.sha256(b).hexdigest();j=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
load=lambda f:json.loads(f.read_text())
old=load(E/'independent-E3-completed-baseline.json');rows=load(E/'continuation-original-rows.json');seed=load(E/'actual-result.json');cl=load(E/'independent-closed-seed.json')
assert dig(E/'independent-E3-completed-baseline.json')=='070ce2f33a328b048db827454614a4a4624cb7ef87a7523d6c8394132299f967'
assert dig(E/'continuation-original-rows.json')=='1e7ed792c2eb485d2a915ee8d0797700afa891a1e31f69ace7f21dc4da0451e7'
r=load(O/'root-result.json');own=r['owner'];pid=83628;birth='darwin-proc-v1:1796757410:360215'
assert own['pid']==pid and own['birth']==birth and own['main']['data']==str(U) and r['normalExit']=={'pid':pid,'code':0,'signal':None} and r['postHolder']['code']==1 and r['stoppedAfterFailure']=={'schema':1,'state':'stopped'} and r['portAfter']['exit']==1 and not r['complete'] and len(r['steps'])==1 and r['steps'][0]['name']=='startup-readonly-exact-scope' and r['steps'][0]['state']=='observed-fail'
assert "KeyError: 'priorSameDEV87SecondStartup'" in r['errors'][-1] and not (O/'a001-ui-result.json').exists() and not (O/'a001-fixed-transport.json').exists()
for n in ('originalRootResultSHA256','originalUIResultSHA256','originalTraceSHA256','originalStartupAnchorSHA256'):
 file={'originalRootResultSHA256':'root-result.json','originalUIResultSHA256':'a001-ui-result.json','originalTraceSHA256':'a001-fixed-transport.json','originalStartupAnchorSHA256':'startup-anchor.json'}[n];assert dig(P/'actual-e'/file)==old[n]
for n,h in old['originalScreenshots'].items():assert dig(P/'actual-e'/n)==h
helper=E/'willyou-process-identity';assert dig(helper)=='5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080'
def observe(args):
 v=subprocess.run([str(helper),*args],capture_output=True,text=True,timeout=4);assert v.returncode==0 and not v.stderr;return json.loads(v.stdout)
st=observe([str(pid)]);g=observe(['--owned-process-group',str(pid),birth]);assert st=={'schema':1,'state':'stopped'} and g=={'schema':5,'state':'stopped','rootPid':pid,'rootStartedAt':birth,'processes':[]}
for x in old['normalPhysicalStop']:
 assert observe([str(x['pid'])])=={'schema':1,'state':'stopped'}
known={'willyou-mail-work-assistant','willyou-browser-browser','willyou-browser-reproduce-bug','willyou-project-db-diagnostics','willyou-remote-password-ssh'};files=[];links={}
for root in (U,P/'home',P/'tmp',P/'project-a',P/'project-b'):
 for f in root.rglob('*'):
  if f.is_symlink():
   assert f.parent==U/'.claude/skills' and f.name in known and f.resolve()==U/'.agents/skills'/f.name and f.resolve().is_dir();links[str(f.relative_to(P))]=str(f.resolve().relative_to(P));continue
  assert f.resolve()==f
  if f.is_file():
   assert f.stat().st_nlink==1 and f.name not in ('auth.json','credentials.json','.env','id_rsa','id_ed25519');files.append(f)
assert links==old['knownPrivateLinks']
for i in range(0,len(files),64):
 z=subprocess.run(['/usr/sbin/lsof','-n','-Fn','--',*map(str,files[i:i+64])],capture_output=True,text=True,timeout=10);assert z.returncode==1 and not z.stdout and not z.stderr
v=subprocess.run(['/usr/sbin/lsof','-nP','-iTCP:3425','-sTCP:LISTEN'],capture_output=True,text=True);assert v.returncode==1 and not v.stdout and not v.stderr
for f in (DB,U/'.database-access.sqlite',U/'.business-host-owner.sqlite'):assert not any(Path(str(f)+s).exists() for s in ('-wal','-shm','-journal'))
roll=old['exactNativeRollout'];f=Path(roll['path']);assert f.resolve()==f and str(f.stat().st_ino)==roll['inode'] and str(f.stat().st_dev)==roll['dev'] and dig(f)==roll['sha256']
before=dig(DB);assert str(DB.stat().st_ino)==old['actualClosedDB']['ino'] and str(DB.stat().st_dev)==old['actualClosedDB']['dev']
c=sqlite3.connect(DB.as_uri()+'?mode=ro&immutable=1',uri=True);c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');c.execute('BEGIN')
q=lambda sql:[dict(x) for x in c.execute(sql)]
norm=lambda v:{'type':'Buffer','data':list(v)} if isinstance(v,bytes) else int(v) if isinstance(v,float) and v.is_integer() else v
def sig(t):
 rr=sorted([j({k:norm(v) for k,v in x.items()}) for x in q('SELECT * FROM "'+t+'"')],key=lambda z:z.encode('utf-16be'));return {'count':len(rr),'sha256':sha(j(rr).encode())}
names=[r['name'] for r in q("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")];assert len(names)==170 and set(names)==set(old['all170Tables']);tables={t:sig(t) for t in names};delta={t:{'old':old['all170Tables'][t],'current':tables[t]} for t in names if tables[t]!=old['all170Tables'][t]}
allowed={'ai_tools','app_settings','business_host_epochs','bot_launch_clock','capability_registry','capability_resource_leases'};assert set(delta)<=allowed,set(delta)-allowed
rawold=rows['rawOriginalScopeTables'];raw={t:q('SELECT * FROM "'+t+'" ORDER BY rowid') for t in rawold}
for t in rawold:
 if t not in allowed:assert raw[t]==rawold[t],t
assert len(raw['business_host_epochs'])==3 and raw['business_host_epochs'][:2]==rawold['business_host_epochs'] and raw['business_host_epochs'][2]['owner_pid']==pid and raw['business_host_epochs'][2]['owner_started_at']==birth and raw['business_host_epochs'][2]['gate_binding']==rawold['business_host_epochs'][0]['gate_binding']
for t,pk,allow_change in [('ai_tools','id','updated_at'),('capability_registry','id','scanned_at'),('app_settings','key','updated_at')]:
 orig={x[pk]:x for x in rawold[t]};curr={x[pk]:x for x in raw[t]};assert orig.keys()==curr.keys()
 for k,v in orig.items():assert {a:b for a,b in curr[k].items() if a!=allow_change}=={a:b for a,b in v.items() if a!=allow_change} and curr[k][allow_change]>=v[allow_change]
assert len(raw['capability_registry'])==33
oldleases={v['lease_id']:v for v in rawold['capability_resource_leases']};newleases={v['lease_id']:v for v in raw['capability_resource_leases']};assert len(oldleases)==39 and len(newleases)==64 and all(newleases[k]==v for k,v in oldleases.items())
added=[v for k,v in newleases.items() if k not in oldleases];assert len(added)==25 and all(x['state']=='released' and x['ended_at'] and x['pid']==pid and x['process_started_at']==birth and x['owner_kind']!='run' for x in added)
pattern=collections.Counter((v['resource_id'],v['owner_kind']) for v in added);exp=collections.Counter({(x['resource_id'],x['owner_kind']):x['count'] for x in rows['priorSameDEV87SecondStartup']['releasedLeasePattern']});assert pattern==exp and len({v['host_instance_id'] for v in added})==1
assert raw['agent_turns']==[old['originalTurn']] and raw['agent_bindings']==[old['originalBinding']] and raw['capability_runs']==[old['originalRun']] and raw['capability_run_processes']==old['originalProcesses']
assert all(tables[t]['count']==0 for t in old['extraZero'])
assert all(tables[t]['count']==0 for t in old['zeroRemainingSafety'])
assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and not q('PRAGMA foreign_key_check')
c.execute('COMMIT');c.close();assert before==dig(DB)
imm=0
for n,v in cl['allPhysicalFiles'].items():
 f=P/n;assert f.resolve()==f and f.is_file() and f.stat().st_nlink==1 and str(f.stat().st_dev)==v['dev'] and str(f.stat().st_ino)==v['ino']
 if n not in ('userData/smartdd.db','userData/.database-access.sqlite','userData/.business-host-owner.sqlite'):
  assert f.stat().st_size==v['bytes'] and dig(f)==v['sha256'];imm+=1
assert imm==134
result={'root':str(P),'oldE3ProofSHA256':dig(E/'independent-E3-completed-baseline.json'),'oldRowsSHA256':dig(E/'continuation-original-rows.json'),'closedDatabase':{'path':str(DB),'sha256':before,'dev':str(DB.stat().st_dev),'ino':str(DB.stat().st_ino)},'rootResultSHA256':dig(O/'root-result.json'),'owner':{'pid':pid,'birth':birth,'state':st,'group':g},'normalExit':r['normalExit'],'physicalFileCount':len(files),'knownPrivateLinks':links,'allPrivateFileHolders':0,'port3425Vacant':True,'nativeOriginalRolloutFullSHAUnchanged':roll['sha256'],'originalNativeAndOldBusinessRawAllUnchanged':True,'noUIOrNewNativeOrToolOrExternal':True,'oldCompletedBaselineExact':True,'zeroRemainingSafety':old['zeroRemainingSafety'],'extraZero':old['extraZero'],'all170Tables':tables,'deltaFromE3':delta,'newKnownStartupLeases':len(added),'exactSecondStartupBootstrapPattern':True,'epochs':raw['business_host_epochs'],'rawCurrentScopeTables':raw,'original134FilesExact':True,'observerDefect':'module-level variable orig was shadowed by original task row in loops; JSON key exists; no product effect','eligibleForOneNewOrdinaryContinuationOnly':True}
f=E/'independent-C1-closed-no-input.json';assert not f.exists();f.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print('PASS',before,'delta',list(delta),'count',len(files),dig(f))
