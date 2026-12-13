import errno,hashlib,json,re,socket,sqlite3,subprocess,sys
from pathlib import Path

r=Path(sys.argv[1]).resolve()
assert r.parent==Path('/private/tmp/willyou-m17-full-cd4lle9o') and re.fullmatch(r'a005-[A-Za-z0-9]+',r.name)
expected=sys.argv[2]
assert expected in ('unknown','blocked')
f=json.loads((r/'fixture.json').read_text())
result=json.loads((r/'actual.json').read_text())
assert len(result['checks'])>=1 and result['exit']['code']==0 and result['exit']['signal'] is None
assert result['checks'][0]['state']==expected
if expected=='blocked':
 assert result['status']=='passed' and len(result['checks'])==2
pid=result['exit']['pid']
ps=subprocess.run(['ps','-p',str(pid),'-o','pid='],capture_output=True,text=True)
assert ps.returncode==1 and not ps.stdout and not ps.stderr
ports=sorted({int(value) for value in re.findall(r'ws://127\.0\.0\.1:([0-9]+)',(r/'electron.log').read_text())})
assert len(ports)==2
for port in ports:
 with socket.socket() as conn:
  conn.settimeout(1)
  assert conn.connect_ex(('127.0.0.1',port))==errno.ECONNREFUSED

db=r/'userData/smartdd.db'
assert not db.with_name(db.name+'-wal').exists()
assert not db.with_name(db.name+'-shm').exists()
group_path=r/'userData/bot-group-conversations'
dirs=list(group_path.iterdir()) if group_path.exists() else []
assert len(dirs)==(1 if expected=='unknown' else 0)
assert all(x.is_dir() and not x.is_symlink() and not list(x.iterdir()) for x in dirs)
with sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True) as s:
 s.row_factory=sqlite3.Row
 assert s.execute('pragma quick_check').fetchone()[0]=='ok'
 assert not s.execute('pragma foreign_key_check').fetchall()
 groups=[dict(row) for row in s.execute('select kind,state,work_id,client_request_id,source_task_id,source_turn_id,initial_revision_id,detail from bot_group_messages order by rowid')]
 assert len(groups)==2 and [g['kind'] for g in groups]==['question','goal']
 assert groups[0]['state']==expected and groups[0]['work_id'] is None
 assert groups[0]['client_request_id']==result['checks'][0]['receipt']['requestId']
 assert all(g['source_task_id'] is None and g['source_turn_id'] is None for g in groups)
 works=s.execute('select id,state,current_revision_id,confirmation_id from bot_works').fetchall()
 assert len(works)==1 and works[0]['state']=='confirmed'
 w=works[0]
 assert groups[1]['work_id']==w['id']
 confs=s.execute('select id,requirement_revision_id,requirement_digest from bot_work_confirmations').fetchall()
 revisions=s.execute('select id,revision_no,digest from bot_requirement_revisions order by revision_no').fetchall()
 assert len(confs)==1 and len(revisions)==2
 assert confs[0]['id']==w['confirmation_id'] and [row['revision_no'] for row in revisions]==[1,2]
 assert revisions[0]['id']==groups[1]['initial_revision_id']
 assert confs[0]['requirement_revision_id']==w['current_revision_id']==revisions[1]['id'] and confs[0]['requirement_digest']==revisions[1]['digest']
 tables=['bot_group_conversations','bot_group_question_admissions','agent_tasks','capability_runs','bot_work_runs','bot_execution_attempts','bot_admissions','ai_providers','app_secrets']
 counts={table:s.execute('select count(*) from '+table).fetchone()[0] for table in tables}
 assert all(value==0 for value in counts.values())

out={'caseId':'M17-A005','commit':result['commit'],'actualAppStatus':result['status'],'receiptState':expected,
     'dbSha256':hashlib.sha256(db.read_bytes()).hexdigest(),'quickCheck':'ok','foreignKeyViolations':0,'messageRows':groups,
     'work':dict(w),'exactRequirementHistory':[dict(row) for row in revisions],'confirmation':dict(confs[0]),'counts':counts,
     'unusedCarrierDirectories':len(dirs),'ownedAppExit':result['exit'],'closedDebugPorts':ports}
(r/'closed-audit.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'caseId':out['caseId'],'state':expected,'unusedCarrierDirectories':len(dirs),'counts':counts,'resourcesReleased':True},ensure_ascii=False))
