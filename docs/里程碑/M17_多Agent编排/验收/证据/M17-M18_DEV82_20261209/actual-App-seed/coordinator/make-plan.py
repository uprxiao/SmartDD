from pathlib import Path
import hashlib,json,sqlite3,subprocess,sys
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip())
W=Path(__file__).resolve().parent
p=Path(sys.argv[1]).resolve();assert p.parent==R and p.name.startswith('DEV80-A047-run.')
data=p/'userData';home=p/'actual-ui-home';d=data/'smartdd.db'
assert d.is_file() and d.resolve()==d and home.is_dir() and home.resolve()==home and not list(home.iterdir())
assert not any(Path(str(d)+x).exists() for x in ('-wal','-shm','-journal'))
sha=lambda x:hashlib.file_digest(x.open('rb'),'sha256').hexdigest()
pre=p/'evidence/A047-before-cleanup-actual.json'; seed=p/'evidence/A047-seed-only.json';cleanup=p/'userData/cleanup-original.json'
j=json.loads(pre.read_text());s=json.loads(seed.read_text());closed=json.loads(cleanup.read_text())
assert j['mode']=='seed-only' and j['actualRemoveEffects']==j['providerCalls']==j['actualNativeModel']==0
assert s['purposelyNoCleanup'] and s['actualRemoveEffects']==0
assert closed['databaseClosed'] and not(closed['walExists'] or closed['shmExists']) and not any(closed['finalCounts'].values()) and closed['actualAppLaunchCount']==closed['actualNativeModelSpawnCount']==closed['providerCalls']==0
assert closed['actualInertOsSpawnCount']==len(closed['actualCarrierProofs'])==10
for k in ('positive','retained'):
 w=j[k];path=Path(w['workspace']['path']).resolve();assert path.is_dir() and path.parent.parent.parent==data/'.willyou' and path==Path(w['workspace']['path'])
 assert w['processStopped']
 assert w['scope']['projectId'] in ('project','other')
assert j['positive']['scope']['projectId']=='project' and j['retained']['scope']['projectId']=='other'
initial=sha(d)
c=sqlite3.connect(d.as_uri()+'?mode=ro&immutable=1',uri=True);c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');c.execute('BEGIN')
q=lambda sql,args=():[dict(x) for x in c.execute(sql,args)]
sig=lambda t:{'count':len(a:=q('SELECT * FROM "'+t+'" ORDER BY rowid')),'sha256':hashlib.sha256(json.dumps(a,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()}
old=json.loads((p/'immutable-seed.json').read_text());assert sha(p/'immutable-seed.json')=='3fde368b80aadb34e3b982708e35b9c3acfe6f85d4df0919db4a272fd4bc3386' and old['databaseSHA256']==initial and old['safeForReadOnlyAppNoNativeIssue'] and old['ownHolderAndWorkerClear']
tables={k:sig(k) for k in old['protectedTables']}
safe={k:q(sql)[0]['n'] for k,sql in old['safetySQL'].items()}
assert not any(safe.values()) and safe==old['safetyCounts'],safe
assert len(tables)==68 and tables==old['protectedTables']
assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and q('PRAGMA foreign_key_check')==[]
works=q('SELECT id,work_id,state,version,ended_at FROM bot_work_runs ORDER BY rowid')
by={r['id']:r for r in works}
for k,state in [('positive','delivered'),('retained','paused')]:
 w=j[k];rw=by[w['runId']];assert rw['state']==state and rw['work_id']==w['scope']['workId'] and rw['version']==w['workVersion']
assert q("SELECT count(*) n FROM bot_work_events WHERE kind IN ('workspace-cleanup-requested','workspace-cleanup-terminal')")[0]['n']==0
assert len(q("SELECT workspace_id,path,state FROM agent_workspaces WHERE kind='git_worktree' AND state='ready'"))==2
tools=q('SELECT id,kind,executable,custom_path,version,installed,login,created_at,updated_at FROM ai_tools ORDER BY rowid')
assert all(not x['login'] or x['login']=='none' for x in tools)
notify=q("SELECT key,value,updated_at FROM app_settings WHERE key='schedule-system-notify'")
settings=q("SELECT * FROM app_settings WHERE key<>'schedule-system-notify' ORDER BY rowid")
other={'count':len(settings),'sha256':hashlib.sha256(json.dumps(settings,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()}
clock=q('SELECT * FROM bot_launch_clock')
assert len(clock)==1 and not q('SELECT * FROM business_host_epochs')
c.execute('COMMIT');c.close()
assert initial==sha(d)
paths=[data/'project-A/sample.txt',data/'project-B/sample.txt',Path(j['positive']['workspace']['path'])/'sample.txt',Path(j['retained']['workspace']['path'])/'sample.txt',Path(j['retained']['workspace']['path'])/'KEEP-uncommitted.txt']
physical=[]
for path in paths:
 assert path.resolve()==path and path.is_file() and path.is_relative_to(data)
 st=path.stat();physical.append({'path':str(path),'device':str(st.st_dev),'inode':str(st.st_ino),'bytes':st.st_size,'sha256':sha(path)})
pStat=d.stat()
result={'scope':'Fresh seed-only A047 real controlled Work records, both read-only, no cleanup or external operations', 'root':str(p),'data':str(data),'home':str(home),'cliHome':str(data),'dbPath':str(d),'dbIdentity':{'device':str(pStat.st_dev),'inode':str(pStat.st_ino)},'databaseSHA256':initial,'positive':j['positive'],'retained':j['retained'],'seedSHA':sha(seed),'preSHA':sha(pre),'cleanupSHA':sha(cleanup),'sourceSHA':sha(R/'DEV80-source-manifest.json'),'packageSHA':json.loads((R/'DEV80-build/packaged-hashes.json').read_text())['asarSha256'],'protectedTables':tables,'safetySQL':old['safetySQL'],'safetyCounts':safe,'works':works,'startupCatalog':{'toolsMetadata':tools,'notifySetting':notify,'otherSettingsOnly':other,'homes':old['actualUIEmptyHomes']},'launchClock':clock,'physicalFiles':physical,'workerPid':closed['workerPid'],'immutableSourceSHA':sha(p/'immutable-seed.json')}
out=W/'plan.json';assert not out.exists();out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print('Seed exact plan:',sha(out),'protected',len(tables),'safety',len(safe),'files',len(physical))
