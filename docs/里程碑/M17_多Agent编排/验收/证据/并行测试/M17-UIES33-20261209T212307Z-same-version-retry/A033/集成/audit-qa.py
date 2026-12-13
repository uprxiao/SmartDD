from contextlib import closing
from pathlib import Path
from hashlib import sha256
import json,sqlite3,subprocess

private=Path(__file__).resolve().parent
suite=private/'environment-proof-final'
recovered=json.loads((suite/'evidence/same-qa-retry.json').read_bytes())
cases={}
for mode in ('BLOCKED','FAIL'):
    seed=json.loads((suite/'evidence'/('seed-'+mode+'.json')).read_bytes())
    db=suite/mode/'userData/smartdd.db'
    original=sha256(db.read_bytes()).hexdigest()
    assert original==seed['dbSha256']
    assert not [part for part in (Path(str(db)+'-wal'),Path(str(db)+'-shm')) if part.exists()]
    verdicts=[]
    with closing(sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True)) as connection:
        assert connection.execute('PRAGMA quick_check').fetchone()[0]=='ok'
        assert connection.execute('PRAGMA foreign_key_check').fetchall()==[]
        assert connection.execute('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').fetchone()[0]==0
        assert connection.execute('SELECT count(*) FROM app_secrets').fetchone()[0]==0
        turns=[]
        for row in connection.execute("""SELECT r.verdict,r.reviewer_id,r.target_version_id,r.report_version_id,a.agent_task_id,a.agent_turn_id
              FROM bot_review_receipts r JOIN bot_execution_attempts a ON a.id=r.attempt_id
              WHERE r.target_version_id=? ORDER BY r.rowid""",(seed['candidate']['ref']['versionId'],)):
            verdicts.append(row[:4]);turns.append(row[4:])
        if mode=='BLOCKED':
            assert [r[0] for r in verdicts]==['BLOCKED','PASS']
            assert verdicts[0][1:3]==verdicts[1][1:3] and len({r[3] for r in verdicts})==2
            assert turns==[(recovered['sameReviewTask'],recovered['previousTurn']),
                           (recovered['sameReviewTask'],recovered['newTurn'])]
        else: assert [r[0] for r in verdicts]==['FAIL']
    holder=subprocess.run(['/usr/sbin/lsof','-F','pn',str(db)],capture_output=True,text=True)
    assert not holder.stdout and holder.returncode==1
    root=suite/mode/'userData/bot-software-verification'
    assert root.is_dir() and not list(root.iterdir())
    assert sha256(db.read_bytes()).hexdigest()==original
    cases[mode]={'dbSha256':original,'stillNoHolders':True,'sqliteQuickCheck':'ok','softwareScratchEmpty':True,
          'candidateCommit':seed['candidate']['commit'],'verdicts':verdicts,'originalAndRetriedTasksAndTurns':turns}
(private/'closed-qa-audit.json').write_text(json.dumps(cases,ensure_ascii=False,indent=2)+'\n')
print({key:[row[0] for row in case['verdicts']] for key,case in cases.items()})
