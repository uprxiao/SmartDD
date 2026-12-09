#!/usr/bin/env python3
"""Independently inspect exact newly-created controlled private A066 DBs. Never opens old
unknown/active data, no provider/credentials read, no App/lock/transition/fixture mutation."""
from pathlib import Path
import sqlite3,json,hashlib
ROOT=Path(__file__).resolve().parent
I=Path('/private/tmp/willyou-a066-dev67b-I-sSOxnG')
RED=Path('/private/tmp/willyou-bot-development.g3HVpS/DEV68-A066-offline.PbSod2')
assert ROOT==Path('/private/tmp/willyou-bot-development.g3HVpS/DEV68b-A066-offline.HCDHtN')
sha=lambda b:hashlib.sha256(b).hexdigest()
js=lambda rows:json.dumps(rows,ensure_ascii=False,separators=(',',':')).encode('utf8')
def read(p):return json.loads(p.read_text())
def h(p):return sha(p.read_bytes())
SOURCE_SHA='6a2f8909a23f9f58d106d59e3dbbb4833bcc686c7668f244af4ed75ba83e5612'
def source(p):
 m=read(p/'source-input.json');mf=Path(m['manifest']);assert h(mf)==SOURCE_SHA
 mobj=read(mf);entries=mobj['overlay']+mobj['approvedAssets'];assert len(entries)==349 and len({x['path'] for x in entries})==349
 for e in entries:assert h(p/'source'/e['path'])==e['sha256'],e['path']
 return {'sourceManifest':str(mf),'manifestSHA256':SOURCE_SHA,'all349Verified':True,'fixtureSHA256':h(p/'fixture.test.ts'),'vitestSHA256':h(p/'vitest.json'),'logSHA256':h(p/'vitest.log')}
# Every dynamic SQL table comes exclusively from these fixed local read-only schema names.
safe={
 'activeNative':'SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL',
 'openOrUnknownTurn':"SELECT count(*) n FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')",
 'unresolvedAdmission':"SELECT count(*) n FROM bot_admissions WHERE state IN ('queued','claimed','unknown')",
 'unreleasedBudget':"SELECT count(*) n FROM bot_budget_operations WHERE state IN ('reserved','issued','unknown')",
 'uncertainDelegation':"SELECT count(*) n FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')",
 'nonTerminalWorkRun':'SELECT count(*) n FROM bot_work_runs WHERE ended_at IS NULL',
 'preparedLaunch':"SELECT count(*) n FROM bot_launch_preparations WHERE state='prepared'",
 'queueRows':'SELECT count(*) n FROM agent_directory_queue',
 'secretRows':'SELECT count(*) n FROM app_secrets',
 'providerRows':'SELECT count(*) n FROM ai_providers',
 'nativeProbeRows':'SELECT count(*) n FROM bot_native_profile_probes',
 'secretChanges':'SELECT count(*) n FROM application_secret_changes',
 'groupConversations':'SELECT count(*) n FROM bot_group_conversations',
 'groupQuestionAdmissions':'SELECT count(*) n FROM bot_group_question_admissions',
 'agentCleanup':'SELECT count(*) n FROM agent_pending_cleanup',
}
def observe(p,which):
 assert p in (ROOT,I);d=(p/'userData').resolve();dbfile=(d/'smartdd.db').resolve();assert d.parent==p and dbfile.parent==d
 state=read(d/'cleanup-original.json');assert state['databaseClosed'] and not state['walExists'] and not state['shmExists'] and not state['queueBeforeClose'] and not state['explicitQueueCancellationCount']
 assert state['osNativeSpawnCount']==state['actualAppLaunchCount']==state['providerCalls']==0;assert not any(state['finalCounts'].values())
 assert not any(Path(str(dbfile)+ext).exists() for ext in ('-wal','-shm','-journal'))
 pre=h(dbfile);st=dbfile.stat();dd=d.stat();conn=sqlite3.connect(dbfile.as_uri()+'?mode=ro&immutable=1',uri=True);conn.row_factory=sqlite3.Row;conn.execute('PRAGMA query_only=ON')
 q=lambda sql,args=():[dict(x) for x in conn.execute(sql,args)]
 assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}];assert q('PRAGMA foreign_key_check')==[]
 s={k:q(v)[0]['n'] for k,v in safe.items()};assert not any(s.values()),s
 tables=[r['name'] for r in q("SELECT name FROM sqlite_master WHERE type='table' AND (name LIKE 'bot_%' OR name LIKE 'agent_%' OR name IN ('capability_runs','tasks','projects','project_dirs','ai_profiles')) ORDER BY name")]
 append=['bot_budget_revisions','bot_launch_preparations','bot_work_events'];volatile=['bot_launch_clock'];protected=[t for t in tables if t not in append+volatile]
 def allrows(t):assert t in tables;return q('SELECT * FROM "'+t+'" ORDER BY rowid')
 def digest(t):
  v=allrows(t);return {'count':len(v),'sha256':sha(js(v))}
 counts={t:q('SELECT count(*) n FROM "'+t+'"')[0]['n'] for t in tables}
 mutableBefore={t:digest(t) for t in append}
 p1=q('SELECT profile_id,source,provider_id FROM ai_run_configs ORDER BY sort_order');assert p1==[{'profile_id':'fixture-qualified','source':'login','provider_id':None},{'profile_id':'fixture-unverified','source':'legacy','provider_id':None}],p1
 works=q('SELECT id,project_id,team_id,state,current_revision_id,confirmation_id FROM bot_works ORDER BY rowid')
 turnStates=q('SELECT task_id,turn_id,run_id,status FROM agent_turns ORDER BY rowid');admissions=q('SELECT id,work_id,task_id,turn_id,state,budget_operation_id,run_id FROM bot_admissions ORDER BY sequence')
 money=q('SELECT id,work_id,task_id,turn_id,state,quote_json,usage_json FROM bot_budget_operations ORDER BY rowid')
 assert len(money)==len(admissions)==len(turnStates)==(2 if which=='E' else 5)
 for op in money:
  quote=json.loads(op.pop('quote_json'));usage=json.loads(op.pop('usage_json'))
  assert op['state']=='settled';assert all(quote[x] is None for x in ('currency','estimateMicros','hardMaximumMicros','hardEnforcement'))
  assert all(usage[x] is None for x in ('currency','estimateMicros','chargedMicros','tokens'));assert usage['outcome']=='issued-terminal'
  op.update(quote=quote,usage=usage)
  assert any(a['state']=='released' and a['budget_operation_id']==op['id'] and a['task_id']==op['task_id'] and a['turn_id']==op['turn_id'] for a in admissions)
  assert any(t['status']=='completed' and t['task_id']==op['task_id'] and t['turn_id']==op['turn_id'] for t in turnStates)
 if which=='E':
  e=read(p/'evidence/A066-E-seed.json');assert e['workerPid']==state['workerPid'];assert all(x['state']=='confirmed' for x in works)
  assert counts['bot_works']==counts['bot_plan_revisions']==counts['bot_work_confirmations']==counts['agent_tasks']==counts['tasks']==counts['capability_runs']==2
  for t in ('bot_work_runs','bot_execution_attempts','bot_plan_nodes','bot_budget_revisions','bot_launch_preparations','agent_delegations','bot_artifacts'):assert not counts[t],t
  for label in ('A','B'):
   v=e['work'+label];r=next(w for w in works if w['id']==v['workId']);assert r['confirmation_id']==v['confirmation']['id'];assert r['current_revision_id']==v['requirementId']
   plan=q('SELECT id,plan_digest AS digest,state,source_task_id,source_turn_id FROM bot_plan_revisions WHERE id=?',(v['planId'],));assert plan==[{'id':v['planId'],'digest':v['planDigest'],'state':'validated','source_task_id':v['leadTaskId'],'source_turn_id':v['source']['turnId']}],plan
   old=next(o for o in money if o['work_id']==v['workId']);assert old['id']==v['budget']['operations'][0]['id'] and v['budget']['usedManagedTurns']==1
 else:
  hard=read(p/'evidence/A066-I-hard-rejection.json');finite=read(p/'evidence/A066-I-finite-fulfilled.json')
  a=hard['scope']['workId'];b=finite['scope']['workId'];assert [sum(o['work_id']==x for o in money) for x in (a,b)]==[1,4]
  assert counts['bot_work_runs']==1 and counts['bot_budget_revisions']==2 and counts['bot_launch_preparations']==2
  actual=q('SELECT state,work_run_id,reject_reason FROM bot_launch_preparations WHERE work_id=?',(a,));assert actual==[{'state':'rejected','work_run_id':None,'reject_reason':'preflight-blocked'}],actual
  assert q('SELECT state FROM bot_work_runs WHERE work_id=?',(b,))==[{'state':'delivered'}]
  assert hard['blocked']['checks'] and next(c for c in hard['blocked']['checks'] if c['key']=='budget')['state']=='blocked'
  assert finite['finalBudget']['usedManagedTurns']==4 and finite['finalBudget']['reservedManagedTurns']==finite['finalBudget']['unknownOperations']==0
 fprints={t:digest(t) for t in protected}
 conn.close();assert pre==h(dbfile) and not any(Path(str(dbfile)+ext).exists() for ext in ('-wal','-shm','-journal'))
 return {'root':str(p),'physicalData':str(d),'physicalDB':str(dbfile),'physicalDataIdentity':{'device':str(dd.st_dev),'inode':str(dd.st_ino)},'dbIdentity':{'device':str(st.st_dev),'inode':str(st.st_ino)},'closedDbSHA256':pre,'queryOnlyImmutableUnchanged':True,'workerPid':state['workerPid'],'cleanupSHA256':h(d/'cleanup-original.json'),'processAndDBObservation':{'source':'exact own read-only OS ps/lsof verification 2968/3456/4053; no output, exit=1 each', 'workerPidExitedConfirmed':True,'lsofNoHolderConfirmed':True},'source':source(p),'integrity':'ok','foreignKeyViolations':[],'safetySQL':safe,'safetyCounts':s,'counts':counts,'protectedTables':fprints,'appendBaseline':mutableBefore,'volatileNotBusinessGrant':volatile+['ai_tools','ai_run_configs','business_host_epochs'],'profilesWithoutQualification':p1,'workIdentities':works,'priorTerminalTurnIdentities':turnStates,'releasedAdmissions':admissions,'actualPriorBudgetReceipts':money,'safeClosedDB':True,'bootEligible':which=='E'}
r=observe(ROOT,'E')
r['seedSHA256']=h(ROOT/'evidence/A066-E-seed.json')
r['actualHomePaths']={k:str(ROOT/x) for k,x in {'HOME':'actual-ui-home','TMPDIR':'actual-ui-tmp','XDG_CONFIG_HOME':'actual-ui-config','XDG_DATA_HOME':'actual-ui-data','XDG_CACHE_HOME':'actual-ui-cache'}.items()}
assert all(Path(x).is_dir() and not list(Path(x).iterdir()) for x in r['actualHomePaths'].values())
i=observe(I,'I')
redsrc=source(RED);redcleanup=read(RED/'userData/cleanup-original.json');assert redcleanup['databaseClosed'] and not any(redcleanup['finalCounts'].values())
r['firstFixtureRedPreserved']={'root':str(RED),'reason':'strict read-only getPlan scope excluded origin; no old-root reuse','vitestSHA256':redsrc['vitestSHA256'],'logSHA256':redsrc['logSHA256'],'cleanupSHA256':h(RED/'userData/cleanup-original.json')}
for p,name,value in ((ROOT,'immutable.json',r),(I,'immutable.json',i)):
 out=p/name;assert not out.exists();out.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'E':{'path':str(ROOT/'immutable.json'),'sha256':h(ROOT/'immutable.json'),'db':r['closedDbSHA256'],'worker':r['workerPid'],'safety':r['safetyCounts']},'I':{'path':str(I/'immutable.json'),'sha256':h(I/'immutable.json'),'db':i['closedDbSHA256'],'worker':i['workerPid'],'safety':i['safetyCounts']}},indent=2))
