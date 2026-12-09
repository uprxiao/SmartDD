from pathlib import Path
import sqlite3,json,hashlib,sys,time
p=Path('/private/tmp/willyou-a065-dev76-Xv6ROP');d=p/'userData/smartdd.db'
seed=json.loads((p/'evidence/immutable-ready.json').read_text());mode=sys.argv[1];closed=mode in ('before','closed')
sha=lambda x:hashlib.sha256(x).hexdigest()
assert d.resolve()==d and str(d)==seed['physicalDB'] and str(d.stat().st_dev)==seed['dbIdentity']['device'] and str(d.stat().st_ino)==seed['dbIdentity']['inode']
if closed:assert all(not Path(str(d)+x).exists() for x in ('-wal','-shm','-journal'))
before=sha(d.read_bytes()) if closed else None
c=sqlite3.connect(d.as_uri()+('?mode=ro&immutable=1' if closed else '?mode=ro'),uri=True,timeout=5);c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');c.execute('BEGIN')
q=lambda s:[dict(x) for x in c.execute(s)]
def sig(t):
 assert t.replace('_','').isalnum();rr=q('SELECT * FROM "'+t+'" ORDER BY rowid')
 return {'count':len(rr),'sha256':sha(json.dumps(rr,ensure_ascii=False,separators=(',',':')).encode())}
tables={t:sig(t) for t in seed['protectedTables']}
assert tables==seed['protectedTables'],[(k,tables[k],v) for k,v in seed['protectedTables'].items() if tables[k]!=v]
safe={k:q(sql)[0]['n'] for k,sql in seed['safetySQL'].items()};assert safe==seed['safetyCounts'] and not any(safe.values())
profiles=q('SELECT id,is_default FROM ai_profiles ORDER BY rowid');assert profiles==seed['startupCatalog']['profiles']
original=seed['startupCatalog']
tools=q('SELECT id,kind,executable,custom_path,version,installed,login,created_at,updated_at FROM ai_tools ORDER BY rowid')
settings=q("SELECT key,value,updated_at FROM app_settings WHERE key='schedule-system-notify'")
other=q("SELECT * FROM app_settings WHERE key<>'schedule-system-notify' ORDER BY rowid")
assert {'count':len(other),'sha256':sha(json.dumps(other,ensure_ascii=False,separators=(',',':')).encode())}==original['otherSettingsOnly']
if mode=='before':
 assert tools==original['aiToolsMetadata'] and settings==original['scheduleNotifySetting']
 assert sig('ai_tools')==original['ai_tools'] and sig('app_settings')==original['app_settings']
else:
 prior=original['aiToolsMetadata'][0];allowed={
  prior['id']:('claude','/Users/liubu/.local/bin/claude','2.1.334'),
  'tool-antigravity':('antigravity','/Users/liubu/.local/bin/agy','1.5.24'),
  'tool-codex':('codex','/Users/liubu/.local/bin/codex','0.173.0')}
 assert len({x['id'] for x in tools})==len(tools) and prior['id'] in [x['id'] for x in tools] and len(tools)<=3
 for row in tools:
  if row==prior:continue
  assert row['id'] in allowed and (row['kind'],row['executable'],row['version'])==allowed[row['id']] and row['custom_path'] is None and row['installed']==1 and row['login']=='none',row
  assert prior['created_at']<=row['created_at']<=row['updated_at']<=int(time.time()*1000)+1000
  if row['id']==prior['id']:assert row['created_at']==prior['created_at']
 assert len(settings)<=1
 if settings:
  assert settings[0]['key']=='schedule-system-notify' and settings[0]['value']=='true' and settings[0]['updated_at']>=prior['created_at']
catalog={'ai_tools':sig('ai_tools'),'app_settings':sig('app_settings'),'actualToolMetadata':tools,'scheduleNotify':settings,'originalOtherSettingsExact':True}
epochs=q('SELECT * FROM business_host_epochs')
clock=q('SELECT * FROM bot_launch_clock');assert len(clock)==1
assert q("SELECT count(*) n FROM bot_launch_preparations WHERE state='prepared'")[0]['n']==0
if mode=='before':
 assert before==seed['databaseSHA256'] and not epochs and clock==seed['launchClockRaw'];relation='original exact'
else:
 assert len(sys.argv)==5;pid,birth=int(sys.argv[2]),sys.argv[3];prev=json.loads(sys.argv[4]);assert len(epochs)==1 and epochs[0]['owner_pid']==pid and epochs[0]['owner_started_at']==birth
 old=prev[0];v=clock[0]
 assert v['id']==1 and v['last_wall']>=old['last_wall'] and v['effective_time']>=old['effective_time']>=old['last_wall']
 if v['last_uptime']>=old['last_uptime']:
  delta=v['last_uptime']-old['last_uptime'];assert max(v['last_wall'],old['effective_time']+delta)<=v['effective_time']<=max(v['last_wall'],old['effective_time'])+delta
  relation='same monotonic epoch conservative clock'
 else:
  assert prev==seed['launchClockRaw'] and v['effective_time']<=max(v['last_wall'],old['effective_time'])+5000+(v['last_wall']-old['last_wall'])
  relation='initial epoch checkpoint zero live prepared'
assert clock[0]['effective_time']>=clock[0]['last_wall'] and clock[0]['last_wall']<=int(time.time()*1000)+1000
for a in seed['twoPhysicalOriginalArtifacts']:
 x=Path(a['contentPath']);assert x.resolve()==x and str(x).startswith(str(d.parent)+'/bot-work-content/')
 s=x.stat();assert str(s.st_dev)==a['device'] and str(s.st_ino)==a['inode'] and s.st_size==a['bytes'] and sha(x.read_bytes())==a['sha256']
if closed:
 assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and q('PRAGMA foreign_key_check')==[]
c.execute('COMMIT');c.close()
if closed:assert before==sha(d.read_bytes())
print(json.dumps({'mode':mode,'protectedTables':tables,'safetyCounts':safe,'clock':clock,'clockRelation':relation,'catalog':catalog,'profiles':profiles,'epochs':epochs,'originalPhysicalArtifacts':seed['twoPhysicalOriginalArtifacts'],'closedImmutableSha':before},ensure_ascii=False,separators=(',',':')))
