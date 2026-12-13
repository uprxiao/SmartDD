from contextlib import closing
from hashlib import sha256
from pathlib import Path
import base64, json, re, shutil, sqlite3, sys

ROOT=Path(__file__).resolve().parent
assert ROOT.parent==Path('/private/tmp') and re.fullmatch(r'willyou-a078-final-e[.][A-Za-z0-9]{8}',ROOT.name)
assert sys.argv[1:]==['--source-released']
release_path=ROOT/'source-release.json'
assert release_path.is_file() and not release_path.is_symlink()
release=json.loads(release_path.read_text())
assert release['coordinatorExplicitRelease'] is True
assert release['finalExpectedDelivered'] in (True,False)
assert release['workId']=='a25dccdd-d163-4ca9-964c-699ac2a88cc3'
assert release['runId']=='b36334c9-4e90-48ac-9a44-7f25269536bc'
OLD=Path('/private/tmp/willyou-a005-native-3MmqKmHs')
assert release['sourceRoot']==str(OLD)
old_data=OLD/'userData'
new_data=ROOT/'userData'
source_db=old_data/'will-qualification.sqlite'
dest_db=new_data/'smartdd.db'
ev=ROOT/'evidence'
assert source_db.resolve()==source_db and source_db.is_file() and not dest_db.exists()
assert not any(Path(str(source_db)+suffix).exists() for suffix in ('-wal','-shm'))
prereq=json.loads((OLD/'closed-work-audit.json').read_text())
prior_exit=int((OLD/'host.exit').read_text())
assert prereq['hostPid']==release['hostPid']==16037
assert prereq['hostAbsent'] and prereq['originalHolderAbsent'] and prereq['actualDelivered'] is release['finalExpectedDelivered'] and prior_exit==prereq['hostExit']
q=lambda s:'"'+s.replace('"','""')+'"'
db_files=sorted(old_data.glob('will-qualification.sqlite*'))
section=('bot-content','bot-work-content')
for folder in ('home','cli','tmp','userData','evidence','before'):
 (ROOT/folder).mkdir(mode=0o700,exist_ok=True)
def hash_file(p):
 return sha256(p.read_bytes()).hexdigest()
def old_immutable():
 return {str(p.relative_to(OLD)):hash_file(p) for p in db_files}
def json_sort(val):
 if isinstance(val,bytes):return {'bytes_b64':base64.b64encode(val).decode()}
 raise TypeError(type(val))
def digest_rows(conn,table,db='main',columns='*'):
 vals=[tuple(r) for r in conn.execute('SELECT '+columns+' FROM '+db+'.'+q(table)+' ORDER BY rowid')]
 return {'count':len(vals),'sha256':sha256(json.dumps(vals,sort_keys=True,ensure_ascii=False,default=json_sort).encode()).hexdigest()}
before=old_immutable()
assert before['userData/'+source_db.name]==prereq['originalFileDigests'][source_db.name]
uri=source_db.as_uri()+'?mode=ro&immutable=1'
skip_data={'app_secrets','application_secret_changes','imported_keys','app_settings'}
# Copies only the value columns specified for these configuration rows. Ledger
# and original Work rows are copied and independently proven byte-identical.
overrides={
 'ai_providers':{'secret_ref':'NULL','key_hint':'NULL','endpoints':"'"+json.dumps({'anthropic':'http://127.0.0.1:1/v1'})+"'"},
 'ai_profiles':{'env':"'[]'",'args':"'[]'"},
}
with closing(sqlite3.connect(dest_db.as_uri()+'?mode=rwc',uri=True,timeout=4)) as c, c:
 c.execute('ATTACH DATABASE ? AS original',(uri,))
 assert c.execute('PRAGMA original.quick_check').fetchone()==('ok',)
 schemas=c.execute("SELECT type,name,sql FROM original.sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY rowid").fetchall()
 tables=[(n,v) for t,n,v in schemas if t=='table']
 assert all(re.fullmatch(r'[a-z0-9_]+',n) for n,v in tables)
 assert all('VIRTUAL TABLE' not in v.upper() for n,v in tables)
 for name,ddl in tables:c.execute(ddl)
 for name,ddl in tables:
  if name in skip_data:continue
  all_columns=[x[1] for x in c.execute('PRAGMA original.table_info('+q(name)+')')]
  source_cols=[overrides.get(name,{}).get(col,q(col)) for col in all_columns]
  target_cols=[q(col) for col in all_columns]
  c.execute('INSERT INTO main.'+q(name)+'('+','.join(target_cols)+') SELECT '+','.join(source_cols)+' FROM original.'+q(name)+' ORDER BY rowid')
 if c.execute("SELECT 1 FROM original.sqlite_master WHERE name='sqlite_sequence'").fetchone():
  c.execute('DELETE FROM main.sqlite_sequence')
  c.execute('INSERT INTO main.sqlite_sequence(name,seq) SELECT name,seq FROM original.sqlite_sequence')
 for kind,name,ddl in schemas:
  if kind!='table':c.execute(ddl)
 for setting in ('user_version','application_id'):
  value=c.execute('PRAGMA original.'+setting).fetchone()[0]
  c.execute('PRAGMA '+setting+'='+str(value))
 assert c.execute('PRAGMA main.integrity_check').fetchone()==('ok',)
 assert not c.execute('PRAGMA main.foreign_key_check').fetchall()
 assert c.execute('SELECT COUNT(*) FROM main.app_secrets').fetchone()[0]==0
 assert c.execute('SELECT COUNT(*) FROM main.ai_providers WHERE secret_ref IS NOT NULL OR key_hint IS NOT NULL').fetchone()[0]==0
 assert c.execute('SELECT COUNT(*) FROM main.capability_runs WHERE ended_at IS NULL').fetchone()[0]==0
 scan=re.compile(r'(?i)(?:\bsk-(?:proj-|ant-)?[a-z0-9_-]{18,}|\bauthorization\b\s*[:=]\s*[^a-z0-9]*bearer\s+[a-z0-9_.-]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)')
 checked={}; changed={}
 for n,_ in tables:
  if n in skip_data:
   assert c.execute('SELECT COUNT(*) FROM main.'+q(n)).fetchone()[0]==0
   changed[n]={'rowsCopied':0,'sourceRows':c.execute('SELECT COUNT(*) FROM original.'+q(n)).fetchone()[0]}
   continue
  if n in overrides:
   cols=','.join(q(x[1]) for x in c.execute('PRAGMA main.table_info('+q(n)+')') if x[1] not in overrides[n])
   assert cols and digest_rows(c,n,'main',cols)==digest_rows(c,n,'original',cols)
   changed[n]={'sanitizedColumns':list(overrides[n])}
  else:
   original=digest_rows(c,n,'original')
   checked[n]=digest_rows(c,n)
   assert original==checked[n],n
  for row in c.execute('SELECT * FROM main.'+q(n)+' ORDER BY rowid'):
   assert not any(isinstance(v,str) and scan.search(v) for v in row),n
 c.row_factory=sqlite3.Row
 def one(sql,*args):
  value,=[dict(x) for x in c.execute(sql,args)]
  return value
 work=one('SELECT * FROM bot_works')
 run=one('SELECT * FROM bot_work_runs WHERE work_id=?',work['id'])
 req=one('SELECT * FROM bot_requirement_revisions WHERE id=?',work['current_revision_id'])
 project=one('SELECT id,name,archived_at FROM projects WHERE id=?',work['project_id'])
 team=one('SELECT id,name,state FROM bot_teams WHERE id=?',work['team_id'])
 plan=one('SELECT id,ordinal,plan_digest,document_json FROM bot_plan_revisions WHERE id=?',run['current_plan_revision_id'])
 assert work['id']==release['workId'] and run['id']==release['runId']
 assert (work['state'],work['entry_kind'],team['state'])==('accepted','group','active')
 assert (run['state']=='delivered') is release['finalExpectedDelivered']
 lead=one("SELECT task_id,instance_id,id FROM bot_work_actor_bindings WHERE work_id=? AND work_run_id=? AND phase='accepted' AND node_key IS NULL",work['id'],run['id'])
 assert project['archived_at'] is None
 assert not c.execute("SELECT 1 FROM bot_admissions WHERE state<>'released'").fetchall()
 assert not c.execute("SELECT 1 FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')").fetchall()
 review=one('SELECT * FROM bot_review_receipts WHERE work_run_id=?',run['id'])
 assert review['verdict']=='PASS'
 events=[dict(x) for x in c.execute("SELECT * FROM bot_work_events WHERE work_run_id=? AND kind IN ('work-delivery-requested','work-delivery-verified') ORDER BY seq",(run['id'],))]
 delivery=None
 if release['finalExpectedDelivered']:
  asked,verified=events
  assert (asked['kind'],verified['kind'])==('work-delivery-requested','work-delivery-verified')
  assert asked['id']==json.loads(verified['payload_json'])['proof']['receiptId']==verified['causation_id']
  done=json.loads(asked['payload_json'])
  assert done['source']['taskId']==lead['task_id'] and done['source']['memberId']==lead['instance_id'] and done['source']['actorBindingId']==lead['id']
  assert one("SELECT status FROM agent_turns WHERE task_id=? AND turn_id=?",lead['task_id'],done['source']['turnId'])=={'status':'completed'}
  delivery={'id':asked['id'],'source':done['source'],'state':'delivered','summary':done['summary'],'verifiedReceipt':verified['causation_id'],
            'verificationEventId':verified['id'],'verifiedSource':json.loads(verified['payload_json'])['proof']}
 assert c.execute("SELECT COUNT(*) FROM bot_artifact_versions").fetchone()[0]==2

 def artifact_object(ref):
  objroot=old_data/'bot-work-content/objects'
  path,=sorted(objroot.glob('*/'+ref['id']))
  assert path.resolve()==path and path.is_file() and not path.is_symlink()
  raw=path.read_bytes()
  assert hash_file(path)==ref['digest'] and len(raw)==ref['bytes']
  return {'relative':str(path.relative_to(old_data)), 'sha256':hash_file(path),'bytes':len(raw),'text':raw.decode('utf-8')}
 reports=[]
 sql="""SELECT a.id AS artifact_id,a.output_key,a.node_key,a.current_version_id,v.id AS version_id,v.ordinal,v.author_id,
   v.source_task_id,v.source_run_id,v.source_turn_id,v.actor_binding_id,v.content_id,v.content_ref_json,v.digest,
   v.relative_path,v.artifact_type,v.git_proof_json,v.attempt_id,x.state AS attempt_state, y.config_json AS author_config
   FROM bot_artifacts a JOIN bot_artifact_versions v ON a.current_version_id=v.id
   JOIN bot_execution_attempts x ON x.id=v.attempt_id AND x.work_run_id=a.work_run_id
   JOIN bot_work_actor_bindings b ON b.id=v.actor_binding_id AND b.instance_id=v.author_id AND b.task_id=v.source_task_id AND b.node_key=a.node_key
   JOIN bot_instance_revisions y ON y.id=b.instance_revision_id AND y.instance_id=v.author_id
   WHERE a.work_run_id=? ORDER BY a.output_key"""
 for result in c.execute(sql,(run['id'],)):
  v=dict(result)
  assert v['current_version_id']==v['version_id']
  assert v['ordinal']==1 and v['git_proof_json'] is None
  ref=json.loads(v['content_ref_json'])
  file=artifact_object(ref)
  assert file['sha256']==v['digest'] and 'sample.ts:2' in file['text']
  parts=file['text'].split('\n---\n',1)
  assert parts[0].startswith('---\n') and len(parts)==2
  metadata=json.loads(parts[0][4:])['metadata']
  assert metadata['actualActorBindingId']==v['actor_binding_id'] and metadata['actualTaskId']==v['source_task_id']
  assert metadata['actualRunId']==v['source_run_id'] and metadata['actualTurnId']==v['source_turn_id']
  assert metadata['authorInstanceId']==v['author_id'] and metadata['workId']==work['id'] and metadata['workRunId']==run['id']
  assert metadata['outputKey']==v['output_key'] and metadata['gitProof'] is None
  config=json.loads(v.pop('author_config'))
  v.pop('content_ref_json')
  reports.append({**v,'file':file,'metadata':metadata,'author_name':config['name'],'role':config['roleKeys'][0],'priorCodeScopeExists':True})
 assert [x['attempt_state'] for x in reports]==['completed','completed']
 assert [x['role'] for x in reports]==['assessment-author','independent-reviewer']
 target,reviewer=reports
 assert len({x['author_id'] for x in reports})==2
 assert (review['target_artifact_id'],review['target_version_id'],review['target_digest'])==(target['artifact_id'],target['version_id'],target['digest'])
 assert (review['report_version_id'],review['reviewer_id'],review['attempt_id'])==(reviewer['version_id'],reviewer['author_id'],reviewer['attempt_id'])
 dimensions=json.loads(review['dimensions_json'])
 assert dimensions and all(d['verdict']=='PASS' and d['evidenceIds'] for d in dimensions)
 for dimension in dimensions:
  for evidence_id in dimension['evidenceIds']:
   facts=one("SELECT attempt_id,origin_task_id,origin_turn_id FROM bot_operation_evidence WHERE id=?",evidence_id)
   assert (facts['attempt_id'],facts['origin_task_id'],facts['origin_turn_id'])==(reviewer['attempt_id'],reviewer['source_task_id'],reviewer['source_turn_id'])
 active_counts={t:c.execute('SELECT COUNT(*) FROM '+t).fetchone()[0] for t in ('bot_admissions','agent_turns','capability_runs','bot_work_runs','bot_review_receipts','bot_execution_attempts','bot_artifact_versions')}
 requirement=json.loads(req['content_json'])
 title=requirement['title']
 metrics={'projectId':project['id'],'projectName':project['name'],'teamId':team['id'],'teamName':team['name'],'groupId':work['origin_id'],
          'title':title,'workId':work['id'],'runId':run['id'],'originalRunState':run['state'],'originalRunVersion':run['version'],
          'requirementId':req['id'],'requirementDigest':req['digest'],'sealedPlan':{**plan,'document_json':json.loads(plan['document_json'])},
          'requirement':requirement,'reports':reports,'review':review,'reviewDimensions':dimensions,'delivery':delivery,'deliveryEvents':events,
          'lead':lead,'beforeCounts':active_counts,'sourceExpectedDelivered':release['finalExpectedDelivered'],
          'priorNativeAuditSha256':hash_file(OLD/'closed-work-audit.json')}

content={}
for folder in section:
 src=old_data/folder
 dst=new_data/folder
 assert src.is_dir() and src.resolve()==src and not dst.exists()
 originals={}
 for p in sorted(src.rglob('*')):
  assert not p.is_symlink()
  if not p.is_file():
   continue
  assert p.resolve()==p
  qpath=dst/p.relative_to(src)
  qpath.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
  shutil.copyfile(p,qpath)
  qpath.chmod(0o600)
  assert hash_file(p)==hash_file(qpath)
  assert not scan.search(qpath.read_bytes().decode('utf-8','replace'))
  originals[str(p.relative_to(src))]=hash_file(p)
 (dst/'stage').mkdir(mode=0o700,exist_ok=True)
 content[folder]=originals
marker=old_data/'capabilities/.store-id.json'
marker_text=marker.read_bytes()
marker_info=json.loads(marker_text)
assert marker.resolve()==marker and set(marker_info)=={'schema','storeId'} and marker_info['schema']==1
with closing(sqlite3.connect(uri,uri=True)) as db:
 assert (marker_info['storeId'],'ready')==db.execute('SELECT store_id,maintenance_state FROM capability_store_state').fetchone()
cap=new_data/'capabilities'
cap.mkdir(mode=0o700)
(cap/marker.name).write_bytes(marker_text)
assert old_immutable()==before
assert not any(Path(str(dest_db)+suffix).exists() for suffix in ('-wal','-shm'))
with closing(sqlite3.connect(dest_db.as_uri()+'?mode=ro&immutable=1',uri=True)) as db:
 assert db.execute("SELECT count(*) FROM ai_providers WHERE secret_ref IS NOT NULL OR key_hint IS NOT NULL OR endpoints NOT LIKE '%127.0.0.1:1%'").fetchone()[0]==0
dest_db.chmod(0o600)
immutable=ROOT/'before'/'smartdd.db'
shutil.copyfile(dest_db,immutable)
immutable.chmod(0o400)
assert immutable.stat().st_ino!=dest_db.stat().st_ino
source_content={
  'userData/'+folder+'/'+path:sha
  for folder,value in content.items() for path,sha in value.items()
}
source_content['userData/capabilities/.store-id.json']=hash_file(marker)
source_content.update(before)
safe={'case':'M17-A078','root':str(ROOT),'sourceRoot':str(OLD),'backupPath':str(immutable),'sourceDbSha256':before['userData/'+source_db.name],
      'sanitizedDbSha256':hash_file(dest_db),'dbDevice':dest_db.stat().st_dev,'dbInode':dest_db.stat().st_ino,
      'checkedRows':checked,'authExclusions':changed,'physicalContent':content,'sourcePreservation':source_content,'history':metrics,
      'originalExit':prior_exit,'originalHolderAbsent':True,'markerSha256':hash_file(marker)}
(ev/'preflight-safe-reports.json').write_text(json.dumps(safe,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'ready':True,'clone':str(dest_db),'dbSha256':safe['sanitizedDbSha256'],'tables':len(checked),
 'sourceFiles':len(source_content),'originalReports':[{'role':r['role'],'versionId':r['version_id'],'bytes':r['file']['bytes'],'digest':r['digest']} for r in reports]}))
