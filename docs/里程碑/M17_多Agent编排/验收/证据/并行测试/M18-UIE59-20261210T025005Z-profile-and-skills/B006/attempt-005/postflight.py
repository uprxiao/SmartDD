import hashlib, json, os, socket, sqlite3, subprocess
from contextlib import closing
from pathlib import Path

root=Path(__file__).resolve().parent
run=root/'attempt-005'
data=run/'private-data'/'smartdd.db'
raw=json.loads((run/'result.json').read_bytes())
reported=raw['steps']
assert [s['id'] for s in reported]==['B006-01','B006-02a','B006-02b','B006-03']
assert all(s['state']=='observed-pass' for s in reported)
assert not raw.get('fatal') and raw['fixtureUnchanged']
assert len(raw['launches'])==len(raw['exits'])==3
runtime=[]
for receipt,launched in zip(raw['exits'],raw['launches']):
    exit=receipt['exit']
    assert exit['pid']==launched['identity']['pid'] and exit['code']==0 and exit['signal'] is None
    assert not receipt['requestError'] and not receipt['rendererErrors']
    ps=subprocess.run(['/bin/ps','-p',str(exit['pid']),'-o','pid='],text=True,capture_output=True)
    assert ps.returncode==1 and not ps.stdout.strip(), (ps.returncode,ps.stdout)
    args=launched['info']['argv']
    debug=int(next(a.split('=')[1] for a in args if a.startswith('--remote-debugging-port=')))
    assert '--remote-debugging-address=127.0.0.1' in args
    with socket.socket() as stream:
        stream.settimeout(1)
        assert stream.connect_ex(('127.0.0.1',debug))!=0
    runtime.append({'pid':exit['pid'],'originalWaitCode':0,'pidGone':True,'debugPort':debug,'debugPortClosed':True})
assert not any(Path(str(data)+side).exists() and Path(str(data)+side).stat().st_size for side in ('-wal',))
lsof=subprocess.run(['/usr/sbin/lsof','-t',str(data)],text=True,capture_output=True)
assert lsof.returncode==1 and not lsof.stdout.strip() and not lsof.stderr.strip()
with closing(sqlite3.connect(data.as_uri()+'?mode=ro&immutable=1',uri=True)) as db:
    assert db.execute('pragma quick_check').fetchone()[0]=='ok'
    assert not db.execute('pragma foreign_key_check').fetchall()
    counts={table:db.execute('select count(*) from '+table).fetchone()[0] for table in ('projects','agent_tasks','bot_works','bot_work_runs','bot_execution_attempts','bot_admissions','agent_turns','app_secrets','capability_runs','bot_native_profile_probes')}
    assert all(n==0 for n in counts.values())
    assert db.execute('select count(*) from ai_profiles').fetchone()[0]==1
    revisions=db.execute('select template_id,id,revision_no,config_json,digest from bot_template_revisions where id in (?,?,?) order by revision_no',(reported[0]['details']['revision']['id'],reported[1]['details']['revision']['id'],reported[3]['details']['saved'])).fetchall()
    assert len(revisions)==3 and len({r[0] for r in revisions})==1
    assert db.execute('select count(*) from bot_templates').fetchone()[0]==7
    assert db.execute('select current_revision_id from bot_templates where id=?',(revisions[2][0],)).fetchone()[0]==revisions[2][1]
    shaped=[{'id':r[1],'revision':r[2],'config':json.loads(r[3]),'digest':r[4]} for r in revisions]
    assert [r['revision'] for r in shaped]==[1,2,3]
    assert [len(r['config']['skills']) for r in shaped]==[2,1,1]
    assert shaped[1]['config']['skills']==shaped[2]['config']['skills']
    assert shaped[1]['config']['skills'][0] in shaped[0]['config']['skills']
    for idx,r in enumerate(shaped):
        assert r['config']['model']=={'kind':'profile','profileId':raw['fixture']['originProfileId'],'model':('isolated-b006-unavailable-offering' if idx==2 else raw['fixture']['model']),'effort':'high'}
    assert shaped[0]['digest']==reported[0]['details']['revision']['digest']
    assert shaped[1]['digest']==reported[1]['details']['revision']['digest']
assert hashlib.sha256((root/'fixture-data/smartdd.db').read_bytes()).hexdigest()==raw['fixture']['dbSha256']
assert reported[3]['details']['hostStatus']['state']=='unavailable' and reported[3]['details']['hostStatus']['requestId'] is None
(pkg:=raw['executable'])
assert hashlib.sha256(Path(pkg).read_bytes()).hexdigest()==raw['executableSHA256']
result={'scope':'independent physical database and original process/loopback postflight','caseId':raw['caseId'],'originalSession':93689,'sqliteQuickCheck':'ok','foreignKeyViolations':0,'pendingWalBytes':0,'databaseHolders':0,'scopedZeroCounts':counts,'fixtureUnchanged':True,'runs':runtime,'closedRevisions':[{'id':r['id'],'revision':r['revision'],'model':r['config']['model'],'skills':r['config']['skills'],'digest':r['digest']} for r in shaped]}
(run/'cleanup.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'normalExits':len(runtime),'dbQuickCheck':result['sqliteQuickCheck'],'revisionCount':len(shaped),'dbHolders':0,'caseId':raw['caseId'],'sourceFixtureUnchanged':True}))
