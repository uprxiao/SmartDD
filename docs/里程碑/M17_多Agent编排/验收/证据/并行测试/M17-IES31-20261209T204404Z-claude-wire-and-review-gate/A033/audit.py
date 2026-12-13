import hashlib
import json
import pathlib
import sqlite3
import subprocess
import sys

root = pathlib.Path(__file__).resolve().parent
mode = sys.argv[1]
assert mode in ('BLOCKED', 'FAIL')
seed = json.loads((root/'evidence'/f'seed-{mode}.json').read_text())
private = root/mode
db = private/'userData'/'smartdd.db'
assert db.resolve() == db
assert not (db.parent/(db.name+'-wal')).exists()
assert not (db.parent/(db.name+'-shm')).exists()
candidate = pathlib.Path(seed['candidate']['path']).resolve(strict=True)
baseline = pathlib.Path(seed['project']).resolve(strict=True)
assert private in candidate.parents and private in baseline.parents
sha = lambda value: hashlib.sha256(value).hexdigest()
def git(directory, *args):
    return subprocess.check_output(
        ['/usr/bin/git','--no-optional-locks','-C',str(directory),'-c','core.hooksPath=/dev/null',
         '-c','protocol.allow=never',*args], text=True, timeout=5,
        env={'PATH':'/usr/bin:/bin','HOME':str(root/'home'),'GIT_CONFIG_GLOBAL':'/dev/null',
             'GIT_CONFIG_NOSYSTEM':'1','GIT_ALLOW_PROTOCOL':'','GIT_TERMINAL_PROMPT':'0'}).strip()

con = sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1', uri=True)
con.row_factory = sqlite3.Row
def count(command, args=()):
    return con.execute(command, args).fetchone()[0]
def read(command, args=()):
    return [dict(row) for row in con.execute(command,args)]
scoped = ['bot_work_events','bot_execution_attempts','bot_artifacts','bot_operation_evidence',
          'bot_review_receipts','bot_work_decisions','bot_plan_nodes']
row_hashes = {}
for table in scoped:
    rows = read('SELECT * FROM '+table+' WHERE work_run_id=? ORDER BY rowid',(seed['workRunId'],))
    row_hashes[table] = {'count':len(rows),'sha256':sha(json.dumps(rows,ensure_ascii=False,sort_keys=True).encode())}
authors = read(
    'SELECT a.current_version_id,v.id,v.ordinal,v.digest FROM bot_artifacts a JOIN bot_artifact_versions v '
    'ON v.artifact_id=a.id WHERE a.id=? ORDER BY v.ordinal',(seed['candidate']['ref']['artifactId'],))
review_compared = read(
    'SELECT id,verdict,target_version_id,report_version_id,reviewer_id FROM bot_review_receipts WHERE target_artifact_id=? AND binding_key=? ORDER BY rowid',
    (seed['candidate']['ref']['artifactId'],seed['review']['qa']['key']))
fail_cycle = read(
    "SELECT causation_id,json_extract(payload_json,'$.verdict') verdict,json_extract(payload_json,'$.failures.count') count FROM bot_work_events "
    "WHERE work_run_id=? AND kind='independent-review-receipt' AND causation_id=?",
    (seed['workRunId'], seed['review']['qa']['receipt']['id']))
result = {
    'quickCheck':count('PRAGMA quick_check'),
    'foreignKeyProblems':read('PRAGMA foreign_key_check'),
    'activeRuns':count('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL'),
    'credentials':count('SELECT count(*) FROM app_secrets'),
    'providers':count('SELECT count(*) FROM ai_providers'),
    'run':read('SELECT id,state,version FROM bot_work_runs WHERE id=?',(seed['workRunId'],)),
    'rowHashes':row_hashes,'authors':authors,'review':review_compared,'failureCycle':fail_cycle,
    'candidate':{'commit':git(candidate.parent,'rev-parse','HEAD'),'base':git(baseline,'rev-parse','HEAD'),
                 'tallySha256':sha(candidate.read_bytes()),'candidateWorkingChanges':git(candidate.parent,'status','--porcelain=v1'),
                 'baselineWorkingChanges':git(baseline,'status','--porcelain=v1')},
}
con.close()
print(json.dumps(result,ensure_ascii=False))
