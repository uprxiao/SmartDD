from contextlib import closing
from hashlib import sha256
from pathlib import Path
import json
import re
import shutil
import sqlite3
import sys

root=Path(__file__).resolve().parent
assert root==Path('/private/tmp/willyou-a070-delivered-e.FL38Vf9p')
assert len(sys.argv) in (2,3) and re.fullmatch(r'actual-[1-9][0-9]*',sys.argv[1])
verify_member=len(sys.argv)==3 and sys.argv[2]=='--after-member-read'
assert len(sys.argv)==2 or verify_member
base=root/'evidence'
ev=base/sys.argv[1]
seed=json.loads((base/'preflight-safe-reports.json').read_text())
history=seed['history']
actual=json.loads((ev/'result.json').read_text())
assert actual['cleanup']['ownerAfter']['state']=='stopped' and actual['cleanup']['request'] is True
assert actual['cleanup']['readOnlySourceUnchanged'] and actual['cleanup']['fixtureSourceUnchanged']
assert not actual['renderedHttpRequests'] and not actual['cleanup']['rendererErrors']
strict_delivered=history['sourceExpectedDelivered']
assert strict_delivered is False and actual['result']=='observed-scoped-original-failed-review'
pre_file=Path(seed['backupPath'])
app_file=root/'userData/smartdd.db'
source=Path(seed['sourceRoot'])

def digest(p):
    with p.open('rb') as stream:
        h=sha256()
        for chunk in iter(lambda:stream.read(1<<20),b''):
            h.update(chunk)
        return h.hexdigest()

def db_at(path):
    assert path.resolve()==path and path.is_file()
    assert not any(Path(str(path)+suffix).exists() for suffix in ('-wal','-shm'))
    db=sqlite3.connect(path.as_uri()+'?mode=ro&immutable=1',uri=True)
    db.row_factory=sqlite3.Row
    return closing(db)

def rows(db,sql,values=()):
    return [dict(row) for row in db.execute(sql,values)]

def one(db,sql,values=()):
    result,=rows(db,sql,values)
    return result

assert digest(pre_file)==seed['sanitizedDbSha256']
assert (app_file.stat().st_dev,app_file.stat().st_ino)==(seed['dbDevice'],seed['dbInode'])
for relative,expected in seed['sourcePreservation'].items():
    file=source/relative
    assert file.resolve()==file and digest(file)==expected
for name,files in seed['physicalContent'].items():
    for relative,expected in files.items():
        p=root/'userData'/name/relative
        assert p.resolve()==p and digest(p)==expected

snapshots={f.name:digest(f) for f in app_file.parent.glob('smartdd.db*') if f.is_file()}
post_file=app_file
if 'smartdd.db-wal' in snapshots:
    staging=ev/'wal-input'
    staging.mkdir(mode=0o700,exist_ok=True)
    for name in ('smartdd.db','smartdd.db-wal'):
        src=app_file.parent/name
        dst=staging/name
        if not dst.exists():
            shutil.copyfile(src,dst)
        assert digest(dst)==snapshots[name]
    post_file=ev/'closed-wal-replay.sqlite'
    if not post_file.exists():
        with closing(sqlite3.connect((staging/'smartdd.db').as_uri()+'?mode=ro',uri=True)) as stage,closing(sqlite3.connect(post_file)) as safe:
            assert stage.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
            stage.backup(safe)
            safe.commit()
        with closing(sqlite3.connect(post_file)) as candidate:
            assert candidate.execute('PRAGMA journal_mode=DELETE').fetchone()[0]=='delete'
            candidate.commit()
    assert not Path(str(post_file)+'-wal').exists() and post_file.read_bytes()[18:20]==b'\x01\x01'
    transient=Path(str(post_file)+'-shm')
    if transient.exists():
        transient.rename(ev/'closed-wal-transient-index.shm')

catalog={'bot_content_objects','bot_content_operations','bot_templates','bot_template_revisions',
         'bot_team_templates','bot_team_template_revisions','bot_work_types'}
changes={}
same=[]
views=[]
actual_receipts=json.loads((ev/'actual-readonly-receipts.json').read_text())
with db_at(pre_file) as before,db_at(post_file) as after:
    for db in (before,after):
        assert db.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
        assert not db.execute('PRAGMA foreign_key_check').fetchall()
        assert not rows(db,'SELECT id FROM ai_providers WHERE secret_ref IS NOT NULL OR key_hint IS NOT NULL OR endpoints NOT LIKE "%127.0.0.1:1%"')
        assert not rows(db,'SELECT 1 FROM app_secrets')
        assert not rows(db,'SELECT run_id FROM capability_runs WHERE ended_at IS NULL')
        if strict_delivered:
            assert not rows(db,"SELECT id FROM bot_admissions WHERE state<>'released'")
            assert not rows(db,"SELECT turn_id FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')")
        for table,count in history['beforeCounts'].items():
            assert re.fullmatch('[a-z0-9_]+',table)
            assert db.execute('SELECT COUNT(*) FROM '+table).fetchone()[0]==count
        assert history['review'] is None and not rows(db,'SELECT * FROM bot_review_receipts WHERE work_run_id=?',(history['runId'],))
        delivery_events=rows(db,"SELECT * FROM bot_work_events WHERE work_run_id=? AND kind IN ('work-delivery-requested','work-delivery-verified') ORDER BY seq",(history['runId'],))
        assert delivery_events==history['deliveryEvents']

    old_admission=history['originalUnissuedNotifyAdmission']
    for adb in (before,after):
        turn=one(adb,'SELECT task_id,turn_id,status,source_kind,run_id,native_turn_id FROM agent_turns WHERE turn_id=?',(old_admission['turn_id'],))
        assert turn==history['originalUnissuedNotifyTurn'] and turn['run_id'] is None and turn['native_turn_id'] is None
    tables_query="SELECT name FROM sqlite_master WHERE type='table' AND (name GLOB 'bot_*' OR name GLOB 'agent_*' OR name GLOB 'project*' OR name IN ('tasks','capability_runs','app_secrets','ai_profiles','ai_providers')) ORDER BY name"
    tables=[row['name'] for row in rows(before,tables_query)]
    assert tables==[row['name'] for row in rows(after,tables_query)]
    for name in tables:
        assert re.fullmatch('[a-z0-9_]+',name)
        left=rows(before,'SELECT * FROM "'+name+'" ORDER BY rowid')
        right=rows(after,'SELECT * FROM "'+name+'" ORDER BY rowid')
        if left==right:
            same.append(name)
        elif name in catalog:
            assert len(right)>len(left) and left==right[:len(left)]
            added=right[len(left):]
            if name in ('bot_content_objects','bot_content_operations'):
                assert all(row['owner_kind']=='template' and row['project_id'] is None for row in added)
            if name in ('bot_templates','bot_team_templates'):
                assert all(json.loads(row['origin_json'])['kind']=='official' for row in added)
            changes[name]={'firstBootOfficialCatalogAdded':len(added)}
        elif name=='bot_launch_clock':
            assert len(left)<=1 and len(right)==1 and right[0]['id']==1
            changes[name]={'bootClockOnly':True}
        elif name=='ai_profiles':
            assert len(left)==len(right) and all({k for k in x if x[k]!=y[k]}<={'is_default'} for x,y in zip(left,right))
            changes[name]={'defaultClearedOnlyDuringIsolatedBoot':True}
        elif not strict_delivered and name=='bot_work_runs':
            assert len(left)==len(right)==1 and left[0]['id']==right[0]['id']==history['runId'] and right[0]['state']=='awaiting-continue'
            changes[name]={'coldOpenIncompleteWork':[left[0]['state'],right[0]['state']]}
        elif name=='bot_work_events':
            assert left==right[:-4]
            new=right[-4:]
            assert [x['kind'] for x in new]==['member-admission-unknown','work-waits-explicit-continue','budget-actual-receipt','member-admission-released']
            assert all(x['authority']=='host' and x['work_run_id']==history['runId'] for x in new)
            assert new[0]['causation_id']==new[-1]['causation_id']==old_admission['id']
            assert json.loads(new[1]['payload_json'])=={'priorState':'running'}
            assert new[2]['causation_id']==old_admission['budget_operation_id']
            assert json.loads(new[2]['payload_json'])['state']=='cancelled'
            changes[name]={'sameOriginalNotificationColdRecovery':new}
        elif name=='bot_admissions':
            assert len(left)==len(right)
            changeset=[(before,after) for before,after in zip(left,right) if before!=after]
            old,new=changeset[0]
            assert len(changeset)==1 and old==old_admission
            assert (new['id'],new['task_id'],new['turn_id'],new['state'],new['reason'])==(old['id'],old['task_id'],old['turn_id'],'released','actual-drain-verified')
            assert old['run_id'] is None and new['run_id'] is None
            differing={k for k in old if old[k]!=new[k]}
            assert differing=={'state','reason','drain_proof_json','drain_proof_digest','released_at'},differing
            changes[name]={'oldState':old['state'],'newState':new['state'],'reason':new['reason'],'sameTaskAndTurn':new['turn_id'],'noRun':True}
        elif name=='bot_budget_operations':
            assert len(left)==len(right)
            changeset=[(before,after) for before,after in zip(left,right) if before!=after]
            old,new=changeset[0]
            assert len(changeset)==1 and old['id']==new['id']==old_admission['budget_operation_id']
            assert old['state']=='reserved' and new['state']=='cancelled'
            differing={k for k in old if old[k]!=new[k]}
            assert differing<= {'state','usage_json','usage_digest','settled_at'}
            changes[name]={'originalBudgetOperation':new['id'],'state':['reserved','cancelled']}
        elif name=='agent_events':
            assert left==right[:-1]
            new=right[-1]
            assert new['task_id']==old_admission['task_id']
            assert new['event_type']=='bot.admission.released'
            changes[name]={'singleHostAuditEvent':new}
        else:
            raise AssertionError(('unexpected domain mutation',name))

    for report,shown in zip(history['reports'],actual_receipts['actualReports']):
        assert shown['artifact']['ref']['versionId']==report['version_id']
        assert shown['artifact']['ref']['digest']==report['digest']
        assert not shown['outcome']['recordedReviews']
        v=shown['preview']
        assert v['readOnly'] and v['editableElements']==0 and not v['alert']
        assert v['bytes']==report['file']['bytes'] and v['sha256']==report['digest']
        assert v['originalMetadata']==report['metadata']
        source_file=root/'userData'/report['file']['relative']
        assert digest(source_file)==report['digest']
        views.append({'versionId':report['version_id'],'role':report['role'],'authorId':report['author_id'],'bytes':v['bytes'],'sha256':v['sha256']})
    assert len(views)==2
    scoped=actual_receipts['originalMethodProof']
    visible_receipts=json.loads((ev/'original-method-receipts-in-real-ui.json').read_text())
    assert scoped==visible_receipts
    dual=history['dualMethods']
    evaluator=history['reports'][0]
    session=scoped['processIdentity']
    assert (session['taskId'],session['runId'],session['turnId'])==(evaluator['source_task_id'],evaluator['source_run_id'],evaluator['source_turn_id'])
    assert session['bindingId']==dual['originalEvaluatorNativeIdentity']['binding_id']
    assert session['nativeId']==dual['originalEvaluatorNativeIdentity']['native_id']
    assert len(scoped['fourExposedAndOpened'])==4
    for item in dual['requiredReceipts']:
        [observed]=[x for x in scoped['fourExposedAndOpened'] if item['receiptId']==x['receiptId']]
        assert observed['ref']==item['ref'] and observed['fullRead']
        assert observed['fields']['材料摘要']==item['fileDigest']
        for db in (before,after):
            r=one(db,"SELECT payload FROM agent_events WHERE task_id=? AND event_type='managed_context.receipt' AND seq=?",(session['taskId'],item['seq']))
            proof=json.loads(r['payload'])
            assert (proof['receiptId'],proof['runId'],proof['turnId'],proof['bindingId'],proof['nativeSessionId'])==(
                item['receiptId'],session['runId'],session['turnId'],session['bindingId'],session['nativeId'])
            assert proof['source']=='input-read' and proof['mode']=='full-read' and proof['complete'] is True
            assert proof['inputRef']==item['ref'] and proof['inputDigest']==item['fileDigest']
    assert dual['noExcludedMethodInActualEvaluatorReceipts'] and not scoped['unselectedMethodExistsInTaskPlanOrScopedReceipts']
    if strict_delivered:
        delivery=actual_receipts['deliveryReadiness']['delivery']
        for property_ in ('source','state','id','summary'):
            assert delivery[property_]==history['delivery'][property_]
        assert actual_receipts['deliveryReadiness']['ready']
    else:
        assert actual_receipts['deliveryReadiness']['delivery'] is None
        assert not actual_receipts['deliveryReadiness']['ready']
        failure=actual_receipts['reviewFailure']
        assert failure['nativeAttemptState']=='failed'
        assert failure['originalClosedSqlError']==history['failedReviewerOriginalTurn']['error_code']
        assert failure['documentValidationOps']==history['unsignedActualDimensionChecks']

for name,original_hash in snapshots.items():
    assert digest(app_file.parent/name)==original_hash
report={'case':'M17-A070','mode':'Historical App exact four method reads and two reports; failed independent role with no formal review or delivery',
        'exactWork':history['workId'],'exactRun':history['runId'],'readOnlyViews':views,'formalPass':history['review'],'originalRealMethodUi':scoped,
        'originalSealedReportMethodReferences':history['dualMethods']['targetReportMethodReferences'],'originalReviewFailed':actual_receipts['reviewFailure'],
        'verifiedFinalDelivery':history['delivery'],'sourceWorkDelivered':strict_delivered,'closedDomainTablesUnchanged':same,
        'classifiedFirstBootChanges':changes,'rawClosedDatabaseDigests':snapshots,'auditDBSha256':digest(post_file),
        'originalSourceFilesUnchanged':len(seed['sourcePreservation']),'rendererHttpRequests':0,
        'normalQuit':actual['cleanup'].get('exit'),'forcedCleanup':actual['cleanup'].get('fallback')}
if verify_member:
    last=base/'actual-3'
    member_ui=json.loads((last/'same-original-evaluator-method-config-ui.json').read_text())
    member_plan=json.loads((base/'original-member-read-preflight.json').read_text())
    member_result=json.loads((last/'result.json').read_text())
    assert member_result['result']=='original-member-configuration-observed-only'
    assert member_result['cleanup']['exit']['code']==0 and not member_result['renderedHttpRequests']
    assert member_result['cleanup']['ownerAfter']['state']=='stopped'
    assert all(x['kind']=='click' and x['spec'].get('text') not in ('保存版本','继续','启动') for x in member_result['inputs'])
    with db_at(post_file) as db:
        member=one(db,'SELECT current_revision_id FROM bot_instances WHERE id=?',(member_ui['actor'],))
        revised=one(db,'SELECT config_json,digest FROM bot_instance_revisions WHERE id=?',(member['current_revision_id'],))
        assert member['current_revision_id']==member_ui['memberRevision']==member_plan['authorFrozenRevision']
        assert revised['digest']==member_plan['current']['digest']
        assert json.loads(revised['config_json'])['skills']==member_plan['frozenExactSkills']
        assert member_ui['planProjection']['plannedMethodRefs']==history['dualMethods']['selectedPlanMethods']
        assert member_ui['thirdMethod']=={'candidateMemberBindingExists':True,'selectedByOriginalTask':False,'presentInOriginalTaskDeliveryOrReadReceipts':False}
    report['laterReadOnlyMemberView']=member_ui
    filename=last/'post-config-read-audit.json'
else:
    filename=ev/'postclose-audit.json'
filename.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'reports':len(views),'review':history['review']['id'] if history['review'] else None,'delivery':history['delivery']['id'] if history['delivery'] else None,
                 'unchanged':len(same),'firstBootChanges':list(changes)}))
