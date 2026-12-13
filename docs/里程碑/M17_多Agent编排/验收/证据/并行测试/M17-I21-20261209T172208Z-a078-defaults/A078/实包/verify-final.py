from contextlib import closing
from hashlib import sha256
from pathlib import Path
import json
import re
import shutil
import sqlite3
import sys

root=Path(__file__).resolve().parent
assert root==Path('/private/tmp/willyou-a078-final-e.D9f8cy1p')
assert len(sys.argv)==2 and re.fullmatch(r'actual-[1-9][0-9]*',sys.argv[1])
base=root/'evidence'
ev=base/sys.argv[1]
seed=json.loads((base/'preflight-safe-reports.json').read_text())
history=seed['history']
actual=json.loads((ev/'result.json').read_text())
assert actual['cleanup']['ownerAfter']['state']=='stopped' and actual['cleanup']['request'] is True
assert actual['cleanup']['readOnlySourceUnchanged'] and actual['cleanup']['fixtureSourceUnchanged']
assert not actual['renderedHttpRequests'] and not actual['cleanup']['rendererErrors']
strict_delivered=history['sourceExpectedDelivered']
assert actual['result']==('observed-scoped' if strict_delivered else 'reports-and-formal-review-observed-delivery-unmet')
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
        matching=one(db,'SELECT * FROM bot_review_receipts WHERE work_run_id=?',(history['runId'],))
        assert matching==history['review']
        delivery_events=rows(db,"SELECT * FROM bot_work_events WHERE work_run_id=? AND kind IN ('work-delivery-requested','work-delivery-verified') ORDER BY seq",(history['runId'],))
        assert delivery_events==history['deliveryEvents']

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
        elif not strict_delivered and name=='bot_work_events':
            assert left==right[:-1] and right[-1]['kind']=='work-waits-explicit-continue' and right[-1]['work_run_id']==history['runId']
            changes[name]={'coldOpenIncompleteWork':right[-1]['id']}
        else:
            raise AssertionError(('unexpected domain mutation',name))

    for report,shown in zip(history['reports'],actual_receipts['actualReports']):
        assert shown['artifact']['ref']['versionId']==report['version_id']
        assert shown['artifact']['ref']['digest']==report['digest']
        [signed]=shown['outcome']['recordedReviews']
        assert signed['id']==history['review']['id'] and signed['verdict']=='PASS'
        v=shown['preview']
        assert v['readOnly'] and v['editableElements']==0 and not v['alert']
        assert v['bytes']==report['file']['bytes'] and v['sha256']==report['digest']
        assert v['originalMetadata']==report['metadata']
        source_file=root/'userData'/report['file']['relative']
        assert digest(source_file)==report['digest']
        views.append({'versionId':report['version_id'],'role':report['role'],'authorId':report['author_id'],'bytes':v['bytes'],'sha256':v['sha256']})
    assert len(views)==2
    if strict_delivered:
        delivery=actual_receipts['deliveryReadiness']['delivery']
        for property_ in ('source','state','id','summary'):
            assert delivery[property_]==history['delivery'][property_]
        assert actual_receipts['deliveryReadiness']['ready']
    else:
        candidate=actual_receipts['deliveryReadiness']['delivery']
        assert not candidate or candidate['state']!='delivered'

for name,original_hash in snapshots.items():
    assert digest(app_file.parent/name)==original_hash
report={'case':'M17-A078','mode':'Packaged history, local-only, two reports, formal independent review and final delivery',
        'exactWork':history['workId'],'exactRun':history['runId'],'readOnlyViews':views,'formalPass':history['review'],
        'verifiedFinalDelivery':history['delivery'],'sourceWorkDelivered':strict_delivered,'closedDomainTablesUnchanged':same,
        'classifiedFirstBootChanges':changes,'rawClosedDatabaseDigests':snapshots,'auditDBSha256':digest(post_file),
        'originalSourceFilesUnchanged':len(seed['sourcePreservation']),'rendererHttpRequests':0,
        'normalQuit':actual['cleanup'].get('exit'),'forcedCleanup':actual['cleanup'].get('fallback')}
(ev/'postclose-audit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'reports':len(views),'review':history['review']['id'],'delivery':history['delivery']['id'] if history['delivery'] else None,
                 'unchanged':len(same),'firstBootChanges':list(changes)}))
