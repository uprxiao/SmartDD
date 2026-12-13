import json
import pathlib
import sqlite3
import sys

root = pathlib.Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parent
tables = ('bot_work_runs', 'bot_plan_nodes', 'bot_execution_attempts', 'bot_team_execution_snapshots')
results = {}
for scenario in ('full-six', 'missing-qa-five'):
    evidence = root / scenario / 'evidence'
    candidate = json.loads((evidence / 'preflight.json').read_text())
    actual = candidate['actual']
    with sqlite3.connect((evidence / 'fixture.sqlite').as_uri() + '?mode=ro', uri=True) as db:
        db.row_factory = sqlite3.Row
        integrity = db.execute('PRAGMA integrity_check').fetchone()[0]
        plans = [dict(r) for r in db.execute('SELECT id, state, plan_digest FROM bot_plan_revisions')]
        attempts = {
            'launch_rows': [dict(r) for r in db.execute('SELECT id, state, receipt_id, work_run_id FROM bot_launch_preparations ORDER BY rowid')],
            'count': {table: db.execute('SELECT count(*) FROM ' + table).fetchone()[0] for table in tables},
            'write_or_registration_events': [dict(r) for r in db.execute("""
                SELECT kind, count(*) AS count FROM bot_work_events
                WHERE kind GLOB 'native-git-*' OR kind IN ('launch-accepted', 'software-verification-approved', 'native-turn-issue-authorized')
                GROUP BY kind
            """)],
        }
    assert integrity == 'ok'
    assert len(plans) == 1 and plans[0]['state'] == 'validated'
    assert len(attempts['launch_rows']) == 2 and all(row['state'] == 'rejected' and row['work_run_id'] is None for row in attempts['launch_rows'])
    assert attempts['launch_rows'][-1]['receipt_id'] == actual['receipt']['id']
    assert not any(attempts['count'].values()) and not attempts['write_or_registration_events']
    assert candidate['acceptance'] == actual == candidate['lookup']
    assert candidate['verifierRuntimeCalls'] == 0
    methods = {check['key']: {'state': check['state'], 'actual': check['actual'], 'evidenceCount': len(check['evidence'])}
        for check in actual['checks']}
    results[scenario] = {
        'databaseIntegrity': integrity,
        'databaseRelativePath': scenario + '/evidence/fixture.sqlite',
        'plan': plans[0],
        'acceptanceAndLookupEqualOriginal': True,
        'productionChecks': methods,
        'approvalCount': candidate['approvalCount'],
        'verifierRuntimeCalls': candidate['verifierRuntimeCalls'],
        'data': attempts,
    }
assert results['full-six']['approvalCount'] == 6
assert results['missing-qa-five']['approvalCount'] == 5
full = results['full-six']['productionChecks']
missing = results['missing-qa-five']['productionChecks']
assert full['enforced-access'] == missing['enforced-access']
assert '已绑定 6 项' in full['authorization']['actual']
assert missing['authorization']['actual'] == '当前计划缺原作者或独立 QA 的获准软件验证配方'
assert full['authorization']['state'] == missing['authorization']['state'] == 'blocked'
print(json.dumps(results, ensure_ascii=False, indent=2))
