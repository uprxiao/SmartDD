from hashlib import sha256
from pathlib import Path
from sys import argv
import json
import sqlite3
import subprocess

root=Path(__file__).resolve().parent
assert root.name.startswith('willyou-a078-app.') and root.parent==Path('/private/tmp')
ev=root/'evidence'
db_path=root/'userData/smartdd.db'
initial=json.loads((ev/'initial-2/result.json').read_text())
prior=json.loads((ev/'confirmed-review-before-reopen.json').read_text())
latest=json.loads((ev/'admission-2/result.json').read_text())
assert latest['result']=='observed-scoped' and 'error' not in latest
assert latest['renderedHttpRequests']==[]
assert not (db_path.parent/'smartdd.db-wal').exists()
db=sqlite3.connect(db_path.as_uri()+'?mode=ro&immutable=1',uri=True)
db.row_factory=sqlite3.Row
actual={}
for table in prior['tables']:
    curs=(db.execute('SELECT id, endpoints, secret_ref, key_hint FROM ai_providers') if table=='ai_providers' else db.execute('SELECT * FROM '+table))
    rows=[dict(r) for r in curs]
    actual[table]={'count':len(rows),'digest':sha256(json.dumps(rows,sort_keys=True,ensure_ascii=False).encode()).hexdigest()}
assert actual==prior['tables']
extra_counts={}
for table, in db.execute("SELECT name FROM sqlite_master WHERE type='table' AND (name LIKE 'bot_plan%' OR name LIKE 'bot_artifact%' OR name LIKE 'capability_run%' OR name LIKE 'bot_deliver%' OR name LIKE 'bot_validation%' OR name LIKE 'bot_attempt%') ORDER BY name"):
    assert table.replace('_','').isalnum()
    extra_counts[table]=db.execute('SELECT COUNT(*) FROM '+table).fetchone()[0]
assert extra_counts and all(x==0 for x in extra_counts.values()),extra_counts
source=root/'project'/'sample.ts'
source_sha=sha256(source.read_bytes()).hexdigest()
assert source_sha==latest['fixtureSourceSha256']==initial['fixtureSourceSha256']
settings={'HOME':str(root/'cli'), 'PATH':'/usr/bin:/bin','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','TMPDIR':str(root/'tmp')}
def git(*a):return subprocess.check_output(['/usr/bin/git','-C',str(root/'project'),*a],env=settings,text=True).strip()
fixture_status=git('status','--porcelain','--untracked-files=all')
refs=git('for-each-ref','--format=%(refname) %(objectname)').splitlines()
worktrees=git('worktree','list','--porcelain').splitlines()
head=git('rev-parse','HEAD')
assert not fixture_status and len(refs)==1 and refs[0].endswith(head)
assert [v for v in worktrees if v.startswith('worktree ')]==['worktree '+str(root/'project')]
assert git('rev-list','--count','HEAD')=='1'
isolated=[]
for name in ['initial-2','configuration','configuration-2','admission','admission-2']:
    p=ev/name/'result.json'; run=json.loads(p.read_text())
    owner=run['cleanup']['ownerAfter']
    assert owner['state']=='stopped' and run['cleanup']['exit']['code']==0 and run['cleanup']['walClosed']
    port=int(run['launch']['info']['port'].split('=')[1])
    pid=run['launch']['owner']['pid']
    state=subprocess.run(['/bin/ps','-p',str(pid),'-o','pid='],capture_output=True,text=True)
    listener=subprocess.run(['/usr/sbin/lsof','-nP','-a','-p',str(pid),'-iTCP:'+str(port),'-sTCP:LISTEN'],capture_output=True,text=True)
    assert not state.stdout.strip() and not listener.stdout.strip() and not listener.stderr.strip(), (state,listener)
    isolated.append({'name':name,'pid':pid,'port':port,'normalExit':0,'pidAbsent':True,'checkOwnPortAndPid':'no listener','driverError':run.get('error') is not None})
out={'decision':'PARTIAL_E_WITH_OBSERVED_EXPECTED_DENIAL','packageSha256':latest['packageSha256'],'sameConfirmedWork':prior['work'],
     'closedDbSha256':sha256(db_path.read_bytes()).hexdigest(),'closedBusinessTablesMatchBeforeBothReopens':True,
     'scopedTables':actual,'allExecutionTablesEmpty':extra_counts,'git':{'status':fixture_status,'sourceSha256':source_sha,'head':head,'refs':refs,'worktrees':worktrees},
     'cleanups':isolated,'networkBoundary':'Observed CDP renderer HTTP count zero; provider credential columns null; loopback-only deliberately unusable fixture; blocked status with no persisted worker/turn/attempt before client activation.', 'externalRequestsAttempted':False,
     'pending':'Actual natural professional dispatch, independent enforced-read-only code evaluation and review deliverable, final combined scope.'}
(ev/'postclose.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print(ev/'postclose.json')
