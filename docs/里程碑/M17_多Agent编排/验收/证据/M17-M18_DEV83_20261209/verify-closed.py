from pathlib import Path
import sqlite3,hashlib,json,sys
p=Path(__file__).resolve().parent;r=p.parent;d=p/'userData/smartdd.db'
sha=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest()
j=json.loads((p/'evidence/result.json').read_text())
assert j['complete'] and not j['errors'] and len(j['steps'])==4 and all(x['state']=='observed-pass' for x in j['steps'])
assert j['actualProviderCalls']==j['actualNativeModelProcesses']==j['actualAcceptRequests']==j['actualAcceptanceEffects']==0 and j['nativeReadCalls']==2
assert len(j['before'])==169 and j['after']==j['before'] and len(j['safety'])==11 and not any(j['safety'].values())
assert j['steps'][0]['actual']['actualGuardInitially'] and j['steps'][1]['actual']['oldDestroyed'] and not j['steps'][1]['actual']['actualGuardAfterClose']
assert j['steps'][2]['actual']['sameActualOriginalEvent'] and not j['steps'][2]['actual']['productionGuard'] and '仅可信主界面' in j['steps'][2]['actual']['actualReadDenied']
assert j['steps'][3]['actual']['trusted'] and j['steps'][3]['actual']['senderId']!=j['steps'][0]['actual']['sourceWebContents']
assert not any(Path(str(d)+x).exists() for x in ('-wal','-shm','-journal'))
prior=sha(d);c=sqlite3.connect(d.as_uri()+'?mode=ro&immutable=1',uri=True);c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');c.execute('BEGIN')
q=lambda sql,args=():[dict(x) for x in c.execute(sql,args)]
tables={}
for t in j['before']:
 assert t.replace('_','').isalnum();rr=q('SELECT * FROM "'+t+'" ORDER BY rowid')
 tables[t]={'rows':len(rr),'sha256':hashlib.sha256(json.dumps(rr,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()}
assert tables==j['before'],[(t,tables[t],j['before'][t]) for t in tables if tables[t]!=j['before'][t]]
safe={x:list(q(x)[0].values())[0] for x in j['safety']};assert safe==j['safety']
prep=q("SELECT id,client_request_id,state,work_run_id FROM bot_launch_preparations");pr=j['prepared'];assert prep==[{'id':pr['prepareId'],'client_request_id':pr['clientRequestId'],'state':'prepared','work_run_id':None}]
assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and q('PRAGMA foreign_key_check')==[]
clock=q('SELECT * FROM bot_launch_clock');c.execute('COMMIT');c.close();assert sha(d)==prior
source=json.loads((r/'DEV80-source-manifest.json').read_text());rows=source['overlay']+source['approvedAssets'];assert len(rows)==363 and all(sha(p/'source'/x['path'])==x['sha256'] for x in rows)
continuity=['src/main/app/window.ts','src/main/app/window-host.ts','src/shared/ipc/rpc.ts','src/main/core/bots/work-controller.ts','src/main/core/bots/work-service.ts','src/main/core/bots/launch-service.ts']
for s in continuity: assert sha(p/'source'/s)==sha(r/'DEV72-source'/s),s
actual={'scope':'Independent closed physical database and exact old/current native shell read-only lifecycle, no stale acceptance','databaseSHA256':prior,'all169ProtectedTablesExact':tables,'safetyCounts':safe,'recordedClockSeparate':clock,'integrity':'ok','foreignKeyViolations':0,'originalPrepared':prep[0],'sourcePaths363':True,'sameSharedAuthorizationSinceDEV72':[{ 'path':x,'sha256':sha(p/'source'/x)} for x in continuity],'normalProcessExit':int((p/'evidence/actual.exit').read_text()),'sourceManifestSHA256':sha(r/'DEV80-source-manifest.json'),'newOriginalCurrentHistory':j['steps'][3]['actual']['retainedOriginalPrepared'],'noNewStaleRequest':True,'noStaleAcceptExecuted':True}
assert actual['normalProcessExit']==0
(p/'evidence/independent-closed.json').write_text(json.dumps(actual,ensure_ascii=False,indent=2)+'\n')
print('actual original immutable 169 business tables 11 safety0; same shared authorization source')
