from hashlib import sha256
from pathlib import Path
import json
import sqlite3

root = Path(__file__).resolve().parent
assert root == Path('/private/tmp/willyou-a085-package-preview.w6X9bfQs')
evidence = root / 'evidence'
app = json.loads((evidence / 'actual-app.json').read_text())
seed = json.loads((evidence / 'app-seed-before.json').read_text())
physical_before = json.loads((evidence / 'authoritative-physical-before.json').read_text())
resources = json.loads((evidence / 'isolated-resources-closed.json').read_text())
assert app['error'] is None if 'error' in app else True
assert 'closeIssue' not in app
assert app['status'] == 'observed-fail' and 'deep-equal' in app['finalizationIssue']
assert resources['realAppExit'] == {'pid':16337,'code':0,'signal':None}
assert resources['port'] == 57311 and resources['nativeOwnerStopped'] and resources['loopbackConnectionRefused']
assert app['renderedHttpRequests'] == app['rendererErrors'] == []
assert len(app['inputs']) == 22 and len(app['screenshots']) == 7

def ro(path):
    assert path.is_file() and path.resolve() == path
    assert not any(Path(str(path) + suffix).exists() for suffix in ('-wal', '-shm'))
    db = sqlite3.connect(path.as_uri() + '?mode=ro&immutable=1', uri=True)
    db.row_factory = sqlite3.Row
    return db

def all_rows(db, table):
    assert table.isascii() and table.replace('_', '').isalnum()
    return [dict(row) for row in db.execute(f'SELECT * FROM {table} ORDER BY rowid')]

def stable_file(path):
    assert path.resolve() == path and path.is_file() and path.stat().st_nlink == 1
    return {'sha256':sha256(path.read_bytes()).hexdigest(),'bytes':path.stat().st_size,
            'device':str(path.stat().st_dev),'inode':str(path.stat().st_ino)}

def small_changed_fields(before, after):
    return {key:{'before':before[key],'after':after[key]} for key in before if before[key] != after[key]}

with ro(root / 'fixture-data/state.sqlite') as raw, ro(root / 'userData/smartdd.db') as closed:
    for db in (raw,closed):
        assert db.execute('PRAGMA integrity_check').fetchone()[0] == 'ok'
        assert not db.execute('PRAGMA foreign_key_check').fetchall()
        for table in ('ai_providers','app_secrets','bot_work_decisions','bot_actual_results'):
            assert db.execute(f'SELECT count(*) FROM {table}').fetchone()[0] == 0

    select = "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
    prefixes = ('bot_','agent_','project','capability_runs')
    tables = [row[0] for row in raw.execute(select) if row[0].startswith(prefixes)]
    assert tables == [row[0] for row in closed.execute(select) if row[0].startswith(prefixes)]
    changed = {}
    unchanged = []
    for table in tables:
        before = all_rows(raw,table)
        after = all_rows(closed,table)
        if before == after:
            unchanged.append(table)
        else:
            changed[table]=(before,after)
    catalog_counts = {
        'bot_content_objects':18,'bot_content_operations':6,'bot_template_revisions':6,
        'bot_templates':6,'bot_team_template_revisions':1,'bot_team_templates':1,'bot_work_types':11,
    }
    assert set(changed)==set(catalog_counts)|{'bot_work_runs','bot_work_events','bot_launch_clock'}
    changes = {}
    official_template_ids = set()
    for table,n in catalog_counts.items():
        before,after = changed[table]
        assert before == after[:len(before)] and len(after)-len(before)==n
        added = after[len(before):]
        if table in ('bot_team_templates','bot_templates'):
            for entry in added:
                assert json.loads(entry['origin_json'])['kind'] == 'official'
            if table == 'bot_templates':
                official_template_ids.update(entry['id'] for entry in added)
        if table in ('bot_content_operations','bot_content_objects'):
            assert all(entry['owner_kind']=='template' and entry['project_id'] is None for entry in added)
        changes[table] = {'reason':'first App boot official catalog install','added':len(added)}
    for table in ('bot_content_operations','bot_content_objects'):
        before,after = changed[table]
        assert {entry['owner_id'] for entry in after[len(before):]} == official_template_ids
    before,after = changed['bot_work_runs']
    assert len(before)==len(after)==1 and before[0]['id']==seed['workRunId']
    changes['bot_work_runs'] = small_changed_fields(before[0],after[0])
    assert changes['bot_work_runs']=={'state':{'before':'running','after':'awaiting-continue'},'version':{'before':1,'after':2}}
    before,after = changed['bot_work_events']
    assert before == after[:-1]
    event = after[-1]
    assert event['work_id']==seed['workId'] and event['work_run_id']==seed['workRunId']
    assert (event['kind'],event['authority'],event['causation_id'],json.loads(event['payload_json']))==(
        'work-waits-explicit-continue','host','restart:'+seed['workRunId'],{'priorState':'running'})
    changes['bot_work_events'] = {'reason':'only startup service recovery event', 'added':event}
    before,after=changed['bot_launch_clock']
    assert len(before)==len(after)==1 and before[0]['id']==after[0]['id']==1
    changes['bot_launch_clock'] = small_changed_fields(before[0],after[0])
    assert set(changes['bot_launch_clock']) == {'last_wall','last_uptime','effective_time'}
    assert all(x['after']>=x['before'] for x in changes['bot_launch_clock'].values())

    current=closed.execute('SELECT current_version_id FROM bot_artifacts WHERE id=?',(seed['copied'][0]['ref']['artifactId'],)).fetchone()[0]
    assert current==seed['copied'][1]['ref']['versionId']
    steps = {step['name']:step['details'] for step in app['steps']}
    expected_indexes = ('real-v1-original-read-only-loaded','real-v2-original-read-only-loaded','unaffected-artifact-original-read-only-loaded')
    findings = []
    for key,s,original in zip(expected_indexes,[*seed['copied'],seed['independent']],('v1Before','v2Before','sideBefore')):
        file = stable_file(Path(s['path']))
        item = s['ref']
        view = steps[key]
        assert view['editorReadOnly'] and view['editable'] == 0 and not view['loadIssue']
        assert view['correctLabel'] and view['content'] and not view['opposite']
        assert file['sha256'] == item['digest'] == view['documentSha256']
        assert file['bytes'] == view['documentBytes'] == s['bytes']
        assert file['device']==s['device'] and file['inode']==s['inode']
        earlier = physical_before[original]
        assert file['sha256']==earlier['sha256'] and file['bytes']==earlier['size']
        assert stable_file(Path(earlier['path'])) == {k:earlier[k] for k in ('sha256','device','inode')}|{'bytes':earlier['size']}
        actual_version = closed.execute('SELECT * FROM bot_artifact_versions WHERE id=?',(item['versionId'],)).fetchone()
        assert actual_version['digest'] == file['sha256'] and actual_version['ordinal'] == item['ordinal']
        reviews = closed.execute('SELECT id,target_version_id,target_digest,verdict FROM bot_review_receipts WHERE target_artifact_id=? AND target_version_id=?',
            (item['artifactId'],item['versionId'])).fetchall()
        if s['reviewId'] is None:
            assert not reviews
        else:
            assert [tuple(review) for review in reviews] == [(s['reviewId'],item['versionId'],item['digest'],s['reviewVerdict'])]
        findings.append({'file':file,'reference':item,'readOnly':True,'current':item['versionId']!=seed['copied'][0]['ref']['versionId'],
                         'exactReviewReceipts':[dict(review) for review in reviews],'step':key})
    historical,latest=steps['real-v1-receipt-expanded-and-isolated'],steps['real-current-v2-restored']
    assert historical['exactReview'] and not historical['foreignReview'] and historical['explicitOld'] and historical['historyNotice']
    assert latest['exactReview'] and not latest['foreignReview'] and not latest['explicitOld']
    assert not steps['separate-project-no-target-work-or-preview']['forbiddenWorkVisible']
    assert not steps['separate-project-no-target-work-or-preview']['artifactPreviewVisible']

report={
    'scope':'A085 step 5 packaged App exact historical/current artifact and unaffected artifact UI observations, no whole case',
    'rawDriverProcessExit':1,
    'rawFailure':'The broader pre-first-boot table comparison observes real catalog installation, host restart recovery and launch clock persistence. The original result remains observed-fail at its finalization gate.',
    'readOnlyAppAssertions':'observed-pass',
    'readOnlySqliteIntegrity':'ok','closedWalShm':True,'targetBusinessTablesUnchanged':unchanged,
    'classifiedInitialHostChanges':changes,'physicalFilesAndExactVersionReviews':findings,
    'profileProviderCount':0,'appRenderedHttpRequests':0,'resources':resources,
    'integrationOnlyAuthorizationRejections':physical_before['rejectedPreviews'],
    'sourceOfPublishedData':'Production artifact and quality services; controlled synthetic role carriers. No submitted model task or native ACL claimed.',
    'diagnosticNote':'The old renderer helper stringifies null in the optional exactReview field on the side artifact. That field was never used as a pass assertion for side. Immutable SQLite verifies that side has zero review receipts.',
    'seedToolNetworkNote':'First isolated pnpm invocation attempted to resolve its package manager registry and failed ENOTFOUND before tests. The real fixture run invoked the locked package test entry directly under a dead loopback proxy. The packaged App used dead loopback proxy and fail-closed Chromium DNS flags.'
}
path=evidence/'postclose-audit.json'
assert not path.exists()
path.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'unchanged':len(unchanged),'startupChanges':list(changes),'files':len(findings),'closed':resources},ensure_ascii=False))
