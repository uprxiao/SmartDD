"""A056 read-only post-action readiness and whole database row-scope audit.
No mutation or retries of any actual operation."""
from pathlib import Path
import sqlite3,json,hashlib,sys,re
p=Path('/private/tmp/willyou-bot-development.g3HVpS/DEV87-A056-run.ojj0IS');u=p/'userData';d=u/'smartdd.db'
mode=sys.argv[1];assert mode in ('ready','live','closed');closed=mode=='closed'
anchor=Path(sys.argv[2]);assert anchor==p/'actual-e1/startup-anchor.json' and anchor.resolve()==anchor
im=p/'evidence/immutable-e-seed.json';j=lambda f:json.loads(f.read_text());h=lambda b:hashlib.sha256(b).hexdigest();dig=lambda f:hashlib.file_digest(f.open('rb'),'sha256').hexdigest()
canonical=lambda x:json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()
assert dig(im)=='c2e4e07df36598dca57e72863f1f1938bffff116dc4eb1d2e1fea8573fa18acc'
seed=j(im);base=j(anchor);assert base['mode']=='startup' and base['ready'] and base['root']==str(p) and len(base['allTables'])==171
t=seed['target'];wk=t['work']['work_id'];run=t['work']['id'];child=t['originalNeverIssuedTurn']['task_id'];turn=t['originalNeverIssuedTurn']['turn_id'];lead=t['originalDelegation']['parent_task_id'];deleg=t['originalDelegation']['delegation_id'];m14=t['originalDelegation']['attempt_id'];attempt=t['originalAttempt']['id'];adm=t['originalAdmission']['id'];ws=t['workspace']['workspace_id'];scopeIds={child,lead}
assert d.resolve()==d and d.stat().st_nlink==1 and str(d.stat().st_dev)==base['physical']['dev'] and str(d.stat().st_ino)==base['physical']['ino']
dbBefore=dig(d) if closed else None
if closed:assert all(not Path(str(d)+s).exists() for s in ('-wal','-shm','-journal'))
c=sqlite3.connect(d.as_uri()+('?mode=ro&immutable=1' if closed else '?mode=ro'),uri=True,timeout=5);c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');c.execute('BEGIN')
q=lambda sql,args=():[dict(x) for x in c.execute(sql,args)]
def val(sql,args=()):return next(iter(q(sql,args)[0].values()))
def enc(v):return {'bytesSHA256':h(v),'bytes':len(v)} if isinstance(v,bytes) else v
def norm(rows):return [{k:enc(v) for k,v in x.items()} for x in rows]
def sig(rows):return {'count':len(rows),'sha256':h(canonical(norm(rows)))}
for n,k in [('tasks','tasks'),('capability_runs','agentRuns'),('bot_execution_attempts','attempts'),('bot_admissions','admissions'),('bot_budget_operations','budgetOperations'),('agent_delegations','delegations'),('bot_artifact_versions','artifactVersions')]:
 assert val('SELECT count(*) FROM '+n)==seed['businessCountsBeforeApp'][k],n
for sql in ["SELECT count(*) FROM capability_runs WHERE ended_at IS NULL","SELECT count(*) FROM bot_admissions WHERE state IN ('claimed','unknown')","SELECT count(*) FROM agent_turns WHERE status IN ('dispatching','started','unknown')","SELECT count(*) FROM bot_native_profile_probes","SELECT count(*) FROM ai_providers","SELECT count(*) FROM app_secrets","SELECT count(*) FROM bot_budget_operations WHERE task_id=?"]:
 assert val(sql,(child,) if '?' in sql else ())==0,sql
work=q('SELECT id,state,version,ended_at FROM bot_work_runs WHERE id=?',(run,));assert len(work)==1 and work[0]['state'] in ('paused','cancelled')
dec=q("SELECT id FROM bot_work_decisions WHERE action='cancel'");assert len(dec)==1
assert val("SELECT count(*) FROM bot_work_decisions WHERE id=? AND work_run_id=? AND action='cancel'",(dec[0]['id'],run))==1
stop=val("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='cancel-original-stop-intent'",(run,));assert stop<=2
state=q('SELECT delivery_state,result_revision FROM agent_delegations WHERE delegation_id=?',(deleg,));assert len(state)==1
notices=q("SELECT turn_id,status,run_id,native_turn_id,started_at,ended_at FROM agent_turns WHERE task_id=? AND client_input_id=?",(lead,'result-'+m14));assert len(notices)<=1 and all(x['run_id'] is None and x['native_turn_id'] is None and x['started_at'] is None and x['status'] in ('accepted','canceled') for x in notices)
pending=q("SELECT turn_id,task_id,client_input_id,run_id,native_turn_id,started_at FROM agent_turns WHERE status='accepted'")
assert all(x['run_id'] is None and x['native_turn_id'] is None and x['started_at'] is None and ((x['task_id']==child and x['turn_id']==turn) or (x['task_id']==lead and x['client_input_id']=='result-'+m14)) for x in pending)
ready=(work[0]['state']=='cancelled' and work[0]['version']==t['work']['version']+2 and stop==2 and state[0]['delivery_state']=='canceled' and state[0]['result_revision']==1 and len(notices)==1 and notices[0]['status']=='canceled' and not pending and val('SELECT count(*) FROM bot_actual_results WHERE work_run_id=?',(run,))==1)
if mode=='ready':
 c.execute('COMMIT');c.close();print(json.dumps({'ready':ready,'workState':work[0]['state'],'ownStopIntents':stop,'actualOriginalResultRevision':state[0]['result_revision'],'originalNotificationState':notices[0]['status'] if notices else None,'onlyKnownPending':pending},ensure_ascii=False));sys.exit(0)
assert ready
names=[x['name'] for x in q("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")];assert set(names)==set(base['allTables']) and len(names)==171
tables={};raw={}
for n in names:
 assert re.fullmatch('[A-Za-z0-9_]+',n)
 if n in ('app_secrets','ai_providers'):
  assert val('SELECT count(*) FROM '+n)==0;tables[n]={'count':0,'sha256':h(canonical([])),'redactedEmpty':True};raw[n]=[];continue
 order=base['allTables'][n]['order'];rs=q('SELECT * FROM '+n+(' ORDER BY rowid' if order=='rowid' else ''))
 if order=='canonical':rs=sorted(rs,key=lambda r:canonical(norm([r])[0]))
 tables[n]={**sig(rs),'order':order};raw[n]=rs
dynamic={'ai_tools','capability_registry','app_settings','bot_launch_clock'}
mutable=set(base['rowFingerprints'])
# Closed-only correction for the original audit's omitted M14 diff-history table.
# Its original count and empty-prefix digest are proven by both startup and immutable seed.
# Do not permit any other row/turn identity or any real snapshot/files here.
assert closed
assert base['allTables']['agent_turn_changes']==seed['tableFingerprints']['agent_turn_changes']=={'count':0,'sha256':h(canonical([])),'order':'rowid'}
chg=raw['agent_turn_changes']; noticeId=notices[0]['turn_id']; assert len(chg)==2 and len({x['turn_id'] for x in chg})==2
expectedTurnOwners={turn:child,noticeId:lead}
assert {x['turn_id']:x['task_id'] for x in chg}==expectedTurnOwners
for row in chg:
 assert row['run_id'] is None and row['before_ref'] is None and row['after_ref'] is None and row['retained_until'] is None
 assert row['status']=='incomplete' and row['incomplete_reason']=='原生自动回合开始前未取得可证明的快照边界，本轮差异不完整' and json.loads(row['changed_files_json'])==[]
 oldTurn=q('SELECT task_id,status,run_id,native_turn_id,started_at FROM agent_turns WHERE turn_id=?',(row['turn_id'],))
 assert oldTurn==[{'task_id':row['task_id'],'status':'canceled','run_id':None,'native_turn_id':None,'started_at':None}]
delta={n for n in names if tables[n]!=base['allTables'][n]};assert delta<=dynamic|mutable|{'agent_turn_changes'},sorted(delta-(dynamic|mutable|{'agent_turn_changes'}))

for n,fields in [('ai_tools',{'updated_at'}),('capability_registry',{'scanned_at'}),('app_settings',{'updated_at'})]:
 def strip(rs):return [{k:v for k,v in x.items() if k not in fields} for x in rs]
 assert strip(raw[n])==strip(base['startupRows'][n]),n
assert raw['business_host_epochs']==base['startupRows']['business_host_epochs'] and raw['capability_resource_leases']==base['startupRows']['capability_resource_leases']
clock=raw['bot_launch_clock'];prior=base['startupRows']['bot_launch_clock'];assert len(clock)==len(prior)==1 and clock[0]['last_wall']>=prior[0]['last_wall'] and clock[0]['effective_time']>=prior[0]['effective_time']
assert all(x['login']=='none' for x in raw['ai_tools'])
def candidate(n,s):
 if n=='bot_work_runs':return s.get('id')==run and s.get('work_id')==wk
 if n=='bot_work_decisions':return s.get('work_run_id')==run
 if n=='bot_work_events':return s.get('work_id')==wk and s.get('work_run_id')==run
 if n=='bot_admissions':return s.get('id')==adm and s.get('work_id')==wk and s.get('task_id')==child
 if n=='bot_execution_attempts':return s.get('id')==attempt and s.get('work_run_id')==run
 if n=='bot_plan_nodes':return s.get('work_run_id')==run and s.get('node_key')=='one'
 if n=='bot_actual_results':return s.get('work_run_id')==run and s.get('attempt_id')==attempt and s.get('task_id')==child
 if n in ('agent_events','agent_items','agent_intents','agent_commit_provenance','agent_tasks','agent_turns'):return s.get('task_id') in scopeIds
 if n=='agent_delegations':return s.get('delegation_id')==deleg and s.get('parent_task_id')==lead and s.get('child_task_id')==child
 if n=='agent_delegation_attempts':return s.get('attempt_id')==m14 and s.get('delegation_id')==deleg
 if n=='agent_workspaces':return s.get('workspace_id')==ws and s.get('child_task_id')==child
 if n=='tasks':return s.get('id') in scopeIds
 if n=='sqlite_sequence':return s.get('name')=='bot_work_events'
 return False
changed={}
for n in sorted(delta&mutable):
 old=base['rowFingerprints'][n];pks=old['primaryKey'];curr={}
 for row in raw[n]:
  key=[row[k] for k in pks];scope={k:v for k,v in row.items() if k in ('id','task_id','work_id','work_run_id','turn_id','parent_task_id','child_task_id','attempt_id','agent_attempt_id','delegation_id','workspace_id','node_key','request_key','name','seq')}
  curr[canonical(key)]={'key':key,'sha256':h(canonical(norm([row])[0])),'scope':scope}
 before={canonical(x['key']):x for x in old['rows']};assert before.keys()<=curr.keys(),(n,'row deletion')
 ch=[]
 for k in curr.keys()|before.keys():
  x=curr[k];oldrow=before.get(k)
  if oldrow==x:continue
  assert candidate(n,x['scope']) and (oldrow is None or candidate(n,oldrow['scope'])),(n,x,oldrow)
  if oldrow is None:assert n in ('bot_work_events','bot_work_decisions','bot_actual_results','agent_events','agent_items','agent_intents','agent_turns','agent_commit_provenance'),(n,'unexpected new row')
  ch.append({'before':oldrow,'after':x})
 changed[n]=ch
assert changed.get('bot_work_decisions') and len(changed['bot_work_decisions'])==1 and changed.get('bot_work_runs') and len(changed['bot_work_runs'])==1
if closed:assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and q('PRAGMA foreign_key_check')==[]
c.execute('COMMIT');c.close()
if closed:assert dbBefore==dig(d)
print(json.dumps({'mode':mode,'ready':True,'originalTargetOnly':True,'all171TablesChecked':len(tables),'changedTableNames':sorted(delta),'changedBusinessRows':changed,'countNewNativeRun':0,'turnChangeHistory':{'previousCount':0,'exactOriginalNeverIssuedCanceledTurns':expectedTurnOwners,'bothRowsActualNoSnapshotsAndIncomplete':True,'twoRows':chg},'allOtherTablesExact':True,'databaseSHA':dbBefore,'startupMetadataUnchangedExceptKnownTimestamps':True},ensure_ascii=False,indent=2))
