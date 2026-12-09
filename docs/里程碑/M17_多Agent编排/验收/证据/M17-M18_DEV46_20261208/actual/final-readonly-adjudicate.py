import sys, sqlite3, hashlib, json, pathlib, datetime, subprocess
p=pathlib.Path(sys.argv[1]); out=p/'b024-first'
r=json.load(open(out/'result.json'))
db=p/'userData/smartdd.db'
assert all(e['exit']['code']==0 and e['exit']['signal'] is None for e in r['exits'])
# original child process exits are the primary liveness evidence. WAL/SHM absence also verified below.
assert not (db.parent/(db.name+'-wal')).exists() and not (db.parent/(db.name+'-shm')).exists()
s=db.stat(); ident=dict(device=str(s.st_dev),inode=str(s.st_ino))
assert ident==r['physicalDbIdentity']
c=sqlite3.connect(db.resolve().as_uri()+'?mode=ro&immutable=1',uri=True)
c.row_factory=sqlite3.Row
tables={'workRuns':'bot_work_runs','allAgentTasks':'agent_tasks','allCapabilityRuns':'capability_runs','attempts':'bot_execution_attempts','delegations':'agent_delegations','secrets':'app_secrets','allWorks':'bot_works','planNodes':'bot_plan_nodes','prepRows':'bot_launch_preparations'}
counts={k:c.execute('SELECT count(*) FROM '+v).fetchone()[0] for k,v in tables.items()}
counts['activeNative']=c.execute('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').fetchone()[0]
counts['openAgentTurns']=c.execute("SELECT count(*) FROM agent_turns WHERE status IN ('dispatching','started')").fetchone()[0]
before=r['steps'][3]['details']['counts'];assert counts==before
draft=r['steps'][-1]['details']['work'];a=r['steps'][0]['details']['receipt'];b=r['steps'][1]['details']['stored']
assert dict(c.execute('SELECT state FROM bot_works WHERE id=?',(draft['id'],)).fetchone())=={'state':'draft'}
assert dict(c.execute('SELECT state,receipt_id,work_run_id,reject_reason FROM bot_launch_preparations WHERE id=?',(a['prepareId'],)).fetchone())==dict(state='rejected',receipt_id=a['receipt']['id'],work_run_id=None,reject_reason='withdrawn')
decision=dict(c.execute('SELECT id,work_run_id,action,receipt_json FROM bot_work_decisions WHERE id=?',(b['id'],)).fetchone());assert decision['receipt_json']==b['receipt_json']
run=dict(c.execute('SELECT id,state,ended_at FROM bot_work_runs WHERE id=?',(b['work_run_id'],)).fetchone());assert run['state']=='paused' and not run['ended_at']
report={'schema':1,'time':datetime.datetime.now().astimezone().isoformat(),'originalReportSHA':hashlib.sha256((out/'result.json').read_bytes()).hexdigest(),'scope':'Independent readonly immutable snapshot only after original two owned child handles exit0 and WAL/SHM absent; no DB mutation or app restart; collects final failed CLI tail after all 6 saved actual steps, not native stop/confirmation proof','actualFileState':{'physicalDbIdentity':ident,'sha256':hashlib.sha256(db.read_bytes()).hexdigest(),'wal':False,'shm':False},'counts':counts,'draft':{'id':draft['id'],'state':'draft','revisionId':draft['requirement']['id']},'prepared':a['receipt'],'acceptedRun':run,'acceptedControl':decision,'allSixPersisted':len(r['steps'])==6 and all(s['state']=='observed-pass' for s in r['steps'])}
(out/'final-readonly-adjudication.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'counts':counts,'draft':report['draft'],'accepted':run,'samePhysicalDB':True,'sixSaved':report['allSixPersisted']},ensure_ascii=False))
c.close()
