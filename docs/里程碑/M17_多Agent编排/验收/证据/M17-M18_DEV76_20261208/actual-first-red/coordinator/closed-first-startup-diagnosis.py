from pathlib import Path
import json,sqlite3,hashlib,subprocess
P=Path('/private/tmp/willyou-a065-dev76-FrpNVo'); W=Path('/private/tmp/willyou-bot-development.g3HVpS/DEV76-A065-root')
r=json.loads((P/'actual-e1/coordinator-result.json').read_text());seed=json.loads((P/'evidence/immutable-ready.json').read_text());db=P/'userData/smartdd.db'
sha=lambda b:hashlib.sha256(b).hexdigest();h=lambda p:sha(p.read_bytes());canon=lambda v:sha(json.dumps(v,ensure_ascii=False,separators=(',',':')).encode())
assert r['owner']['pid']==59411 and r['normalExit']=={'pid':59411,'code':0,'signal':None} and r['rendererErrors']==[] and not r.get('actualUi') and not r['audits']
assert not (P/'actual-e1/a065-usage-ui-result.json').exists()
assert all(not Path(str(db)+s).exists() for s in ('-wal','-shm','-journal'))
before=h(db);c=sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True);c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON')
q=lambda s:[dict(v) for v in c.execute(s)]
def sig(t):
 a=q('SELECT * FROM "'+t+'" ORDER BY rowid');return {'count':len(a),'sha256':canon(a)}
protected={t:sig(t) for t in seed['protectedTables']};assert protected==seed['protectedTables']
safe={k:q(sql)[0]['n'] for k,sql in seed['safetySQL'].items()};assert safe==seed['safetyCounts'] and not any(safe.values())
assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and q('PRAGMA foreign_key_check')==[]
assert q('SELECT * FROM bot_launch_clock')==seed['launchClockRaw']
tools=q('SELECT id,kind,installed,login,version,executable,custom_path,created_at,updated_at FROM ai_tools ORDER BY id')
assert len(tools)==3 and all(v['installed']==1 and v['login']=='none' for v in tools)
assert {x['kind'] for x in tools}=={'codex','claude','antigravity'}
assert len([x for x in tools if x['id'].startswith('legacy-claude-')])==1
assert {(x['id'],x['kind']) for x in tools if x['kind']!='claude'}=={('tool-antigravity','antigravity'),('tool-codex','codex')}
settings=q('SELECT key,value FROM app_settings');assert settings==[{'key':'schedule-system-notify','value':'true'}]
epochs=q('SELECT * FROM business_host_epochs');assert len(epochs)==1 and epochs[0]['owner_pid']==59411 and epochs[0]['owner_started_at']==r['owner']['birth']
c.close();assert h(db)==before
for a in seed['twoPhysicalOriginalArtifacts']:
 p=Path(a['contentPath']);s=p.stat();assert str(s.st_dev)==a['device'] and str(s.st_ino)==a['inode'] and s.st_size==a['bytes'] and h(p)==a['sha256']
checks=[]
for cmd in [['/bin/ps','-p','59411','-o','pid=,lstart=,comm='],['/usr/sbin/lsof','-nP','-iTCP:63971','-sTCP:LISTEN'],['/usr/sbin/lsof','-nP','-iTCP:63982','-sTCP:LISTEN'],['/usr/sbin/lsof','-nP','+D',str(db.parent)]]:
 a=subprocess.run(cmd,text=True,capture_output=True,timeout=15);assert a.returncode==1 and not a.stdout.strip(),(cmd,a.returncode,a.stdout);checks.append({'query':cmd,'exit':1,'empty':True})
result={'originalGuardStoppedBeforeUI':True,'actualInputCount':0,'actualProviderCalls':0,'wholeA065Pass':False,'reason':'Startup catalog changed because actual program discovers two known local tool descriptors and records schedule default; independent new root required. No business mutation.',
 'beforeCatalogDigest':seed['startupCatalog'],'afterMetadata':{'tools':tools,'settings':settings,'epoch':epochs},'afterPhysicalDbHash':before,'protectedTablesExact':len(protected),'safetyAllZero':safe,'clockUnchanged':True,'physicalOriginalArtifactsExact':True,'normalExit':r['normalExit'],'physicalClear':checks,'queryOnlyImmutableUnchanged':True}
o=W/'closed-first-startup-diagnosis.json';o.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(h(o))
