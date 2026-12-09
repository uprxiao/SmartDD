import pathlib, sqlite3, hashlib, json, sys
base=pathlib.Path(__file__).resolve().parent.parent
records=[]
for rootname in ('work-2k7lE5','work-nwgoFr'):
 root=base/'tmp'/rootname
 db=root/'state.sqlite'
 assert root.resolve().parent==(base/'tmp').resolve()
 close=json.loads((root/'cleanup-receipt.json').read_text())
 assert close['databaseClosed'] and not db.with_name(db.name+'-wal').exists() and not db.with_name(db.name+'-shm').exists()
 b=db.read_bytes(); digest=hashlib.sha256(b).hexdigest()
 c=sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True)
 c.row_factory=sqlite3.Row
 def allrows(q,*xs):return [dict(x) for x in c.execute(q,xs)]
 row=dict(c.execute("SELECT id,work_id,work_run_id,node_key,state,request_key,agent_task_id,agent_attempt_id,delegation_id,agent_run_id,agent_turn_id,terminal_json,settled_at FROM bot_execution_attempts WHERE node_key='review'").fetchone())
 items={
  'attempt':row,
  'exactNode':allrows("SELECT node_key,state FROM bot_plan_nodes WHERE work_run_id=? AND node_key=?",row['work_run_id'],row['node_key']),
  'm14Turn':allrows("SELECT task_id,turn_id,run_id,native_turn_id,status,ended_at,error_code FROM agent_turns WHERE task_id=? AND turn_id=?",row['agent_task_id'],row['agent_turn_id']),
  'm14Delegation':allrows("SELECT delegation_id,parent_task_id,child_task_id,request_key,result_revision,delivery_state FROM agent_delegations WHERE delegation_id=?",row['delegation_id']),
  'm14Attempt':allrows("SELECT attempt_id,delegation_id,child_turn_id,notified_at,ordinal FROM agent_delegation_attempts WHERE attempt_id=?",row['agent_attempt_id']),
  'admission':allrows("SELECT id,state,reason,run_id,budget_operation_id FROM bot_admissions WHERE task_id=? AND turn_id=?",row['agent_task_id'],row['agent_turn_id']),
  'budget':allrows("SELECT id,state,issued_at,settled_at,usage_json FROM bot_budget_operations WHERE task_id=? AND turn_id=?",row['agent_task_id'],row['agent_turn_id']),
  'attemptHistory':allrows("SELECT seq,id,kind,causation_id,payload_json FROM bot_work_events WHERE causation_id=? ORDER BY seq",row['id']),
  'reviewReceiptCount':c.execute("SELECT count(*) FROM bot_review_receipts WHERE work_run_id=?",(row['work_run_id'],)).fetchone()[0],
  'nativeDispatchIntentCount':c.execute("SELECT count(*) FROM bot_work_events WHERE kind='native-dispatch-intent' AND causation_id=?",(row['id'],)).fetchone()[0],
  'integrityCheck':allrows("PRAGMA integrity_check"),
  'foreignKeyCheck':allrows("PRAGMA foreign_key_check"),
 }
 c.close()
 assert digest==hashlib.sha256(db.read_bytes()).hexdigest()
 records.append({'fixture':rootname,'dbPath':str(db),'dbBytes':len(b),'dbSha256':digest,'closed':close,'readOnlyUnchanged':True,'facts':items})
 print(rootname, row['state'], items['m14Turn'][0]['status'], items['nativeDispatchIntentCount'],items['reviewReceiptCount'],digest)
(base/'evidence'/'A032-post-close-unknown-database.json').write_text(json.dumps(records,ensure_ascii=False,indent=2)+'\n')
