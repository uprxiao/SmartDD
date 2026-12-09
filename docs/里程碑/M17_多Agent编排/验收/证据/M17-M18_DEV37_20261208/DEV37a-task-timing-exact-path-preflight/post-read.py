from pathlib import Path
import sqlite3,json,re,sys
r=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip())
driver=(r/'DEV37a-task-timing-exact-path-preflight/driver.mjs').read_text()
result=json.loads((r/'DEV37a-real-task-timing-exact-path/result.json').read_text());assert result['exit']['exit']['code']==0 and result['exit']['exit']['signal'] is None
p=Path(result['db']);assert p==Path('/private/tmp/willyou-dev36a-project-audit-cVyknf/actual/isolated-app-data/smartdd.db') and p.resolve()==p and p.is_file()
assert not Path(str(p)+'-wal').exists() and not Path(str(p)+'-shm').exists(),'not closed immutable'
sqls=dict(re.findall(r"([a-z]+):sql\('([^']+)'\)",driver[driver.index('const snapshot=()=>'):driver.index('const priorAfter=')]))
assert len(sqls)==11
db=sqlite3.connect(p.as_uri()+'?mode=ro&immutable=1',uri=True);db.row_factory=sqlite3.Row
actual={key:[dict(x) for x in db.execute(sql)] for key,sql in sqls.items()};db.close()
before=result['before'];assert set(actual)==set(before)
out={'sameOriginalWork':result['runScope']['workId'],'sameRun':result['runScope']['workRunId'],'tablesCompared':list(actual),'diffKeys':[k for k in before if before[k]!=actual[k]],'allBusinessRowsSame':actual==before,'beforeAppOwner':result['owner'],'modelRequests':0,'providerLoopbackAttempts':result['deniedLoopback'],'actual':actual}
print(json.dumps(out,ensure_ascii=False,indent=2));assert actual==before and not result['deniedLoopback']
