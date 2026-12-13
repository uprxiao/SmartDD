from pathlib import Path
import hashlib,json,sqlite3,sys
root=Path(sys.argv[1]).resolve()
assert root.parent==Path('/private/tmp') and root.name.startswith('willyou-b068-adoption.')
evidence=root/'evidence'
database=root/'runtime/userData/smartdd.db'
assert not Path(str(database)+'-wal').exists() and not Path(str(database)+'-shm').exists()
raw=json.loads((evidence/'owned-app-result.json').read_text())
seed=json.loads((root/'seed.json').read_text())
steps={item['name']:item['data'] for item in raw['steps']}
scope=steps['B068-explicit-v2-skills-applied-only']
new=steps['document-accepted-original-prepared-key']
assert raw['cleanup']['exit']['code']==0 and raw['cleanup']['exit']['signal'] is None
assert raw['cleanup']['port']=='ECONNREFUSED'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
digest=lambda o:hashlib.sha256(json.dumps(o,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()
memo=seed['mem']
a=seed['authorId']
b=seed['reviewerId']
with sqlite3.connect(database.as_uri()+'?mode=ro&immutable=1',uri=True) as db:
 db.row_factory=sqlite3.Row
 def one(sql,*values):
  rows=db.execute(sql,values).fetchall()
  assert len(rows)==1,(sql,len(rows))
  return dict(rows[0])
 assert db.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
 assert db.execute('PRAGMA foreign_key_check').fetchall()==[]
 assert db.execute('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').fetchone()[0]==0
 assert db.execute("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','started','dispatching')").fetchone()[0]==0
 snapshot=one('SELECT * FROM bot_team_execution_snapshots WHERE id=?',new['snapshotId'])
 stored=one('SELECT * FROM bot_work_runs WHERE id=?',new['runId'])
 assert (stored['work_id'],stored['launch_id'],stored['launch_receipt_id'],stored['snapshot_id'])==(new['workId'],new['prepareId'],new['receiptId'],new['snapshotId'])
 launch=one('SELECT * FROM bot_launch_preparations WHERE id=?',new['prepareId'])
 assert (launch['client_request_id'],launch['receipt_id'],launch['work_run_id'],launch['state'])==(new['requestId'],new['receiptId'],new['runId'],'accepted')
 assert launch['intent_digest']==steps['a011-verified-preflight-at-original-key']['intentDigest']
 assert stored['state']=='delivered'
 assert snapshot['work_run_id']==stored['id']
 assert snapshot['digest']==digest(json.loads(snapshot['snapshot_json']))
 body=json.loads(snapshot['snapshot_json'])
 assert body['team']['id']==seed['teamId']
 author=next(m for m in body['team']['allMemberBindings'] if m['id']==a)
 reviewer=next(m for m in body['team']['allMemberBindings'] if m['id']==b)
 assert author['templateVersion']==2 and reviewer['templateVersion']==1
 assert (author['revisionId'],author['revisionDigest'])==(scope['after']['id'],scope['after']['digest'])
 current_revision=one('SELECT * FROM bot_instance_revisions WHERE id=?',author['revisionId'])
 assert json.loads(current_revision['config_json'])==author['config']
 assert json.loads(current_revision['review_json'])==author['review']
 hydrated={**author['config']}
 content_root=root/'runtime/userData/bot-content/objects'
 for key in ('soul','scope','sop'):
  ref=hydrated[key]
  obj=one('SELECT * FROM bot_content_objects WHERE id=?',ref['id'])
  assert obj['owner_kind']=='instance' and obj['owner_id']==a and obj['content_kind']==key
  owner_key=digest({'kind':'instance','id':a,'projectId':seed['projectId']})
  physical=content_root/owner_key/ref['id']
  assert physical.resolve()==physical and physical.is_file()
  assert physical.stat().st_size==obj['bytes']==ref['bytes'] and sha(physical)==obj['digest']==ref['digest']
  hydrated[key]=physical.read_text()
 assert hydrated==scope['after']['config']
 assert {**hydrated,'skills':scope['before']['config']['skills']}==scope['before']['config']
 assert author['review']==scope['before']['review']==seed['author']['revision']['review']=={'kind':'required','reviewerInstanceId':b}
 assert hydrated['sop']==seed['author']['revision']['config']['sop']
 assert author['config']['skills'] and all(k['kind']=='catalog' for k in author['config']['skills'])
 frozen_old=one('SELECT * FROM bot_team_execution_snapshots WHERE id=?',seed['history']['snapshot']['id'])
 assert frozen_old==seed['history']['snapshot'] and frozen_old['digest']==scope['oldDigest']
 old_author=next(m for m in json.loads(frozen_old['snapshot_json'])['team']['allMemberBindings'] if m['id']==a)
 assert old_author['templateVersion']==1 and old_author['revisionId']==seed['author']['revision']['id']
 assert old_author['config']['skills']==seed['author']['revision']['config']['skills']
 memory=one('SELECT * FROM bot_memories WHERE id=?',memo['id'])
 memory_revision=one('SELECT * FROM bot_memory_revisions WHERE id=?',memo['revision']['id'])
 assert memory['member_id']==a and memory['current_revision_id']==memo['revision']['id'] and memory_revision['digest']==memo['revision']['digest']
 plan=one('SELECT * FROM bot_plan_revisions WHERE id=?',stored['current_plan_revision_id'])
 assert plan['sealed_run_id']==new['runId'] and plan['plan_digest']==stored['current_plan_digest']==body['plan']['digest']
 doc=json.loads(plan['document_json'])
 task=next(t for entry in doc['entries'] for t in entry['tickets'] if t['ownerInstanceId']==a)
 assert task['methods'] and all(any(s['capabilityId']==m['capabilityId'] for s in author['config']['skills']) for m in task['methods'])
 assert any(m['binding']=={'kind':'member-review','authorInstanceId':a} for m in doc['checks'])
 review=one('SELECT * FROM bot_review_receipts WHERE work_run_id=?',new['runId'])
 assert review['verdict']=='PASS' and review['reviewer_id']==b
 for ident in (a,b):
  candidate=one('SELECT agent_task_id,agent_run_id,agent_turn_id,state FROM bot_execution_attempts WHERE work_run_id=? AND member_id=?',new['runId'],ident)
  turn=one('SELECT native_turn_id,status FROM agent_turns WHERE turn_id=?',candidate['agent_turn_id'])
  assert candidate['state']=='completed' and turn['status']=='completed' and turn['native_turn_id']
 other=db.execute('SELECT tr.revision_no FROM bot_instances i JOIN bot_instance_revisions ir ON ir.id=i.current_revision_id JOIN bot_template_revisions tr ON tr.id=ir.source_template_revision_id WHERE i.team_id=?',(seed['other']['id'],)).fetchall()
 assert len(other)==6 and all(row[0]==1 for row in other)
 result={
  'checkedBy':'closed SQLite, original actual UI and native receipt, no App replay',
  'packageAsar':raw['build']['asarSha256'],'closedDatabaseSha256':sha(database),'integrity':'ok','foreignKeys':'ok',
  'preparedAndAccepted':new,'currentState':stored['state'],'currentSnapshotDigest':snapshot['digest'],
  'operatorSelection':['skills'],'originalSnapshot':{'id':frozen_old['id'],'digest':frozen_old['digest'],'authorRevision':old_author['revisionId']},
  'upgradedAuthor':{'id':a,'revisionId':author['revisionId'],'sourceTemplateVersion':author['templateVersion'],'methodRefs':task['methods'],'localSopPreserved':True},
  'independentReview':{'id':review['id'],'reviewerId':b,'verdict':review['verdict'],'previousRelationPreserved':True},
  'memory':{'id':memo['id'],'originalRevision':memo['revision']['id'],'originalDigest':memory_revision['digest']},
  'otherProjectOriginalMembers':len(other),'actualNormalExit':raw['cleanup']['exit'],
  'originalDriverError':raw.get('error',{}).get('message',''),
 }
(evidence/'closed-adoption-audit.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
print(json.dumps(result,ensure_ascii=False))
