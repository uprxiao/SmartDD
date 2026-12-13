from contextlib import closing
from hashlib import sha256
from pathlib import Path
import json
import re
import sqlite3
import shutil
import sys

root=Path(__file__).resolve().parent
assert root==Path('/private/tmp/willyou-a078-reports-e.DJUPILxX')
assert len(sys.argv)==2 and re.fullmatch(r'actual-[1-9][0-9]*',sys.argv[1])
base=root/'evidence'
ev=base/sys.argv[1]
seed=json.loads((base/'preflight-safe-reports.json').read_text())
history=seed['history']
actual=json.loads((ev/'result.json').read_text())
assert actual['cleanup']['ownerAfter']['state']=='stopped'
assert actual['cleanup']['request'] is True
assert not actual['cleanup'].get('exit') or actual['cleanup']['exit']['code']==0
if not actual['cleanup'].get('exit'):
    assert actual['cleanup']['fallback']['signal'] in ('SIGTERM','SIGKILL')
    assert all(t['taskId']=='284df9c8-f6f9-4ee2-809b-5fbe686257b5' for t in actual['cleanup']['visibleBusyTasks'])
assert actual['cleanup']['readOnlySourceUnchanged'] and actual['cleanup']['fixtureSourceUnchanged']
assert not actual['renderedHttpRequests'] and not actual['cleanup']['rendererErrors']
pre_file=Path(seed['backupPath'])
post_file=root/'userData/smartdd.db'
source=Path(seed['sourceRoot'])

def digest(p):
    with p.open('rb') as stream:
        return sha256(stream.read()).hexdigest()

def db_at(path):
    assert path.resolve()==path and path.is_file()
    assert not any(Path(str(path)+suffix).exists() for suffix in ('-wal','-shm'))
    db=sqlite3.connect(path.as_uri()+'?mode=ro&immutable=1',uri=True)
    db.row_factory=sqlite3.Row
    return closing(db)

def rows(db,sql,values=()):
    return [dict(row) for row in db.execute(sql,values)]

assert digest(pre_file)==seed['sanitizedDbSha256']
assert (post_file.stat().st_dev,post_file.stat().st_ino)==(seed['dbDevice'],seed['dbInode'])
raw_db_files={}
with_wal=any(Path(str(post_file)+suffix).exists() for suffix in ('-wal','-shm'))
for suffix in ('','-wal','-shm'):
    f=Path(str(post_file)+suffix)
    if f.exists():
        raw_db_files[f.name]={'fileBytes':f.stat().st_size,'sha256':digest(f)}
audit_target=post_file
if with_wal:
    replay=ev/'sqlite-wal-readonly-copy'
    replay.mkdir(mode=0o700,exist_ok=True)
    for name in raw_db_files:
        # WAL is persisted evidence, SHM is a transient index. Let SQLite
        # create a local index in the copied directory rather than reuse it.
        if name.endswith('-shm'):
            continue
        src=post_file.parent/name
        dst=replay/name
        if not dst.exists():
            shutil.copyfile(src,dst)
        assert digest(dst)==raw_db_files[name]['sha256']
    copied_db=replay/post_file.name
    audit_target=ev/'closed-db-replayed.sqlite'
    if not audit_target.exists():
        with closing(sqlite3.connect(copied_db.as_uri()+'?mode=ro',uri=True)) as wal_snapshot, closing(sqlite3.connect(audit_target)) as clean:
            assert wal_snapshot.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
            wal_snapshot.backup(clean)
            clean.commit()
        with closing(sqlite3.connect(audit_target)) as clean_closed:
            assert clean_closed.execute('PRAGMA journal_mode=DELETE').fetchone()[0]=='delete'
            clean_closed.commit()
    with audit_target.open('rb') as header:
        assert header.read(20)[18:20]==b'\x01\x01'
    assert not Path(str(audit_target)+'-wal').exists()
    replay_index=Path(str(audit_target)+'-shm')
    if replay_index.exists():
        replay_index.rename(ev/'closed-replay-transient-index.shm')
for relative,expected in seed['sourcePreservation'].items():
    file=source/relative
    assert file.resolve()==file and digest(file)==expected
for name,files in seed['physicalContent'].items():
    for relative,expected in files.items():
        p=root/'userData'/name/relative
        assert p.resolve()==p and digest(p)==expected

catalog={'bot_content_objects','bot_content_operations','bot_templates','bot_template_revisions',
         'bot_team_templates','bot_team_template_revisions','bot_work_types'}
changed={}
same=[]
with db_at(pre_file) as before,db_at(audit_target) as after:
    for db in (before,after):
        assert db.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
        assert not db.execute('PRAGMA foreign_key_check').fetchall()
        assert not rows(db,'SELECT id FROM ai_providers WHERE secret_ref IS NOT NULL OR key_hint IS NOT NULL OR endpoints NOT LIKE "%127.0.0.1:1%"')
        assert not rows(db,'SELECT 1 FROM app_secrets')
        assert not rows(db,'SELECT run_id FROM capability_runs WHERE ended_at IS NULL')
        assert not rows(db,"SELECT id FROM bot_admissions WHERE state NOT IN ('released','queued')")
        assert not rows(db,'SELECT id FROM bot_review_receipts')
        assert not rows(db,"SELECT id FROM bot_work_events WHERE kind IN ('work-delivery-requested','work-delivery-verified')")
        assert len(rows(db,'SELECT * FROM bot_artifact_versions'))==2
    tables_query="SELECT name FROM sqlite_master WHERE type='table' AND (name GLOB 'bot_*' OR name GLOB 'agent_*' OR name GLOB 'project*' OR name IN ('tasks','capability_runs','app_secrets','ai_profiles','ai_providers')) ORDER BY name"
    tables=[row['name'] for row in rows(before,tables_query)]
    assert tables==[row['name'] for row in rows(after,tables_query)]
    for name in tables:
        assert re.fullmatch('[a-z0-9_]+',name)
        left=rows(before,'SELECT * FROM "'+name+'" ORDER BY rowid')
        right=rows(after,'SELECT * FROM "'+name+'" ORDER BY rowid')
        if left==right:
            same.append(name)
        else:
            changed[name]=(left,right)
    host_recovered={'agent_delegation_attempts','agent_delegations','agent_events','agent_items','agent_turns','bot_actual_results','bot_admissions','bot_member_queue_order'}
    allowed=catalog|host_recovered|{'bot_work_runs','bot_work_events','bot_launch_clock','ai_profiles'}
    assert not (set(changed)-allowed),('unexpected business mutations',set(changed)-allowed)
    changes={}
    for name in catalog&set(changed):
        before_rows,after_rows=changed[name]
        assert after_rows[:len(before_rows)]==before_rows and len(after_rows)>len(before_rows)
        if name in ('bot_content_objects','bot_content_operations'):
            assert all(row['owner_kind']=='template' and row['project_id'] is None for row in after_rows[len(before_rows):])
        if name in ('bot_templates','bot_team_templates'):
            assert all(json.loads(row['origin_json'])['kind']=='official' for row in after_rows[len(before_rows):])
        changes[name]={'reason':'official App catalog initialization','appended':len(after_rows)-len(before_rows)}
    if 'bot_launch_clock' in changed:
        left,right=changed['bot_launch_clock']
        assert len(left)<=1 and len(right)==1 and right[0]['id']==1
        changes['bot_launch_clock']={'reason':'persistent App timing fields during cold open'}
    assert 'bot_work_runs' in changed and 'bot_work_events' in changed
    left,right=changed['bot_work_runs']
    assert len(left)==len(right)==1 and left[0]['id']==right[0]['id']==history['runId']
    diff={key:[value,right[0][key]] for key,value in left[0].items() if value!=right[0][key]}
    assert diff=={'state':['running','awaiting-continue'],'version':[2,3]}
    changes['bot_work_runs']=diff
    left,right=changed['bot_work_events']
    assert left==right[:len(left)] and len(right)==len(left)+5
    new_events=right[len(left):]
    assert [x['kind'] for x in new_events]==['work-waits-explicit-continue','member-admission-queued','member-admission-wait','actual-result-observed','actual-result-consumed']
    for event in new_events:
        assert (event['authority'],event['work_id'],event['work_run_id'])==('host',history['workId'],history['runId'])
    assert new_events[0]['causation_id']=='restart:'+history['runId']
    assert json.loads(new_events[0]['payload_json'])=={'priorState':'running'}
    assert json.loads(new_events[2]['payload_json'])=={'reason':'work-paused-or-terminal'}
    first_shot=Path(actual['shots'][0]['file'])
    assert first_shot.resolve()==first_shot and first_shot.parent==ev
    assert max(x['persisted_at'] for x in new_events)<first_shot.stat().st_mtime_ns//1_000_000
    changes['bot_work_events']={'firstBootEventsBeforeFirstWorkScreenshot':new_events,'firstWorkScreenshotMs':first_shot.stat().st_mtime_ns//1_000_000}
    if 'ai_profiles' in changed:
        l,r=changed['ai_profiles']
        assert len(l)==len(r)==1 and l[0]['is_default']==1 and r[0]['is_default']==0
        assert {k for k in l[0] if l[0][k]!=r[0][k]}=={'is_default'}
        changes['ai_profiles']={'onlySanitizedProfileDefaultCleared':[1,0]}

    assert set(changed)&host_recovered==host_recovered
    def new_of(table,count):
        l,r=changed[table]
        assert l==r[:len(l)] and len(r)==len(l)+count,(table,len(l),len(r))
        return r[len(l):]
    lead='284df9c8-f6f9-4ee2-809b-5fbe686257b5'
    child=next(report for report in history['reports'] if report['role']=='independent-reviewer')
    [notify]=new_of('agent_turns',1)
    [admission]=new_of('bot_admissions',1)
    [ordering]=new_of('bot_member_queue_order',1)
    [resolved_result]=new_of('bot_actual_results',1)
    attempt=rows(after,'SELECT * FROM bot_execution_attempts WHERE id=?',(child['attempt_id'],))[0]
    assert attempt['state']=='failed'
    l,r=changed['agent_delegations']
    assert len(l)==len(r)==2 and l[0]==r[0]
    previous,new=l[1],r[1]
    assert previous['child_task_id']==new['child_task_id']==child['source_task_id']
    assert previous['parent_task_id']==new['parent_task_id']==lead
    assert previous['delivery_state']=='running' and new['delivery_state']=='failed'
    assert {k for k in previous if previous[k]!=new[k]}=={'delivery_state','target_json','result_revision','updated_at'}
    assert (previous['result_revision'],new['result_revision'])==(0,1)
    assert previous['delegation_id']==new['delegation_id']==attempt['delegation_id']
    l,r=changed['agent_delegation_attempts']
    assert len(l)==len(r)==2 and l[0]==r[0]
    prior_child,next_child=l[1],r[1]
    assert prior_child['notified_at'] is None and next_child['notified_at'] is not None
    assert {k for k in prior_child if prior_child[k]!=next_child[k]}=={'notified_at'}
    assert next_child['attempt_id']==attempt['agent_attempt_id']
    assert next_child['child_turn_id']==child['source_turn_id']
    assert (notify['task_id'],notify['source_kind'],notify['status'],notify['client_input_id'])==(lead,'notification','accepted','result-'+next_child['attempt_id'])
    assert all(notify[k] is None for k in ('run_id','native_turn_id','started_at','ended_at'))
    assert (admission['task_id'],admission['turn_id'],admission['work_run_id'],admission['state'],admission['reason'])==(lead,notify['turn_id'],history['runId'],'queued','work-paused-or-terminal')
    assert all(admission[k] is None for k in ('run_id','attempt_id','owner_epoch','budget_operation_id','claimed_at','released_at'))
    assert ordering['work_admission_id']==admission['id'] and ordering['member_id']==admission['member_id']
    assert new_events[1]['causation_id']==new_events[2]['causation_id']==admission['id']
    assert json.loads(new_events[1]['payload_json'])['turnId']==notify['turn_id']
    assert resolved_result['state']=='consumed' and resolved_result['attempt_id']==child['attempt_id']
    terminal=json.loads(resolved_result['proof_json'])
    assert terminal['status']=='received'
    assert rows(after,'SELECT status FROM agent_turns WHERE turn_id=?',(child['source_turn_id'],))==[{'status':'failed'}]
    assert resolved_result['consumer_key']=='m14-terminal:'+child['attempt_id']
    assert new_events[-2]['causation_id']==resolved_result['id'] and new_events[-1]['causation_id']==resolved_result['consumer_receipt_id']
    assert resolved_result['actual_attempt_id']==next_child['attempt_id']
    additions=new_of('agent_events',3)
    items=new_of('agent_items',2)
    assert [a['event_type'] for a in additions]==['item.created','turn.accepted','item.created']
    assert json.loads(additions[1]['payload'])['turnId']==notify['turn_id']
    assert [i['type'] for i in items]==['notification','user_message']
    assert json.loads(new['target_json'])['resultItemId']==items[0]['item_id']==terminal['receiptRef']
    assert json.loads(additions[0]['payload'])['payload']['status']=='failed'
    assert all(x['task_id']==lead and x['run_id'] is None for x in items)
    changes['hostLocalChildResultRecovery']={'childDelegationId':new['delegation_id'],'childActualAttemptId':next_child['attempt_id'],
      'previousTaskExecutionTurn':next_child['child_turn_id'],'existingChildTerminal':'failed','newNotificationTurn':notify['turn_id'],
      'notificationSource':'notification','newNotificationQueueId':admission['id'],'disposition':admission['reason'],
      'nativeIssued':False,'existingChildTerminalResult':resolved_result['id'],'terminalConsumerReceipt':resolved_result['consumer_receipt_id'],
      'hostRows':sorted(host_recovered),'visibleAppTaskListStableWhileBrowsing':True}

views={
    step['facts']['key']:step['facts']['preview']
    for step in actual['steps']
    if step['name']=='true file viewer reads the whole exact locked report with authored metadata'
}
for report in history['reports']:
    view=views.get(report['output_key'])
    if view:
        assert (view['bytes'],view['sha256'],view['readOnly'],view['editableElements'])==(report['file']['bytes'],report['digest'],True,0)
        assert view['originalMetadata']==report['metadata']
scoped_pass=actual.get('result')=='observed-scoped'
assert scoped_pass==(len(views)==2 and (ev/'actual-readonly-receipts.json').is_file())
if scoped_pass:
    observations=json.loads((ev/'actual-readonly-receipts.json').read_text())
    assert observations['deliveryReadiness']['delivery'] is None and not observations['deliveryReadiness']['ready']
    for report in observations['actualReports']:
        assert report['outcome']['recordedReviews']==[]

digest_receipt={
 'case':'M17-A078','actualScopedStatus':actual.get('result','partial-or-failed'),'sourcesAlreadyClosed':True,
 'originalDbSha256':seed['sourceDbSha256'],'originalSourceFilesVerified':len(seed['sourcePreservation']),
 'scope':{'workId':history['workId'],'workRunId':history['runId'],'roles':[r['role'] for r in history['reports']]},
 'realPackagedViews':views,'reviews':0,'deliveryRequestsOrReceipts':0,'unchangedTables':same,
 'classifiedFirstBootChanges':changes,'sanitizedProfileCredentialRows':0,'originalNativeTurns':5,'newLocalUnissuedNotificationTurns':1,
 'rendererHttpRequests':0,'closedSqliteQuickCheck':'ok','auditedDatabaseSha256':digest(audit_target),
 'auditUsedIsolatedWalReplay':with_wal,'originalClosedTestSnapshotFiles':raw_db_files,
 'appNormalExit':actual['cleanup'].get('exit'),'controlledCleanupFallback':actual['cleanup'].get('fallback'),
 'notCovered':'Do not mark the author/reviewer study complete, do not claim signed decision or delivery. A078 original formal full case not closed.'
}
for name,values in raw_db_files.items():
    assert digest(post_file.parent/name)==values['sha256']
(ev/'postclose-audit.json').write_text(json.dumps(digest_receipt,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'closedReviewCount':0,'delivery':0,'passedPreviews':len(views),'sameTables':len(same),'firstBootChanges':list(changes)}))
