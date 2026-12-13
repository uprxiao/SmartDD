from contextlib import closing
from hashlib import sha256
from pathlib import Path
import base64, json, re, shutil, sqlite3, sys

ROOT=Path(__file__).resolve().parent
assert ROOT.parent==Path('/private/tmp') and re.fullmatch(r'willyou-a070-delivered-e[.][A-Za-z0-9]{8}',ROOT.name)
assert sys.argv[1:]==['--source-released']
release_path=ROOT/'source-release.json'
assert release_path.is_file() and not release_path.is_symlink()
release=json.loads(release_path.read_text())
assert release['coordinatorExplicitRelease'] is True
assert release['finalExpectedDelivered'] is False
assert release['workId']=='baed5795-b000-4aad-98c4-6394c8895e9b'
assert release['runId']=='f4abba52-ae36-4850-a210-3e2e5efcaa8d'
OLD=Path('/private/tmp/willyou-a005-native-W2HF5heS')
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
assert prereq['hostPid']==release['hostPid'] and isinstance(release['hostPid'],int) and release['hostPid']>1
assert prereq['hostAbsent'] and prereq['originalHolderAbsent'] and prereq['actualDelivered'] is release['finalExpectedDelivered'] and prior_exit==prereq['hostExit']==1
q=lambda s:'"'+s.replace('"','""')+'"'
db_files=sorted(old_data.glob('will-qualification.sqlite*'))
section=('bot-content','bot-work-content')+tuple(k for k in ('bot-memory-content',) if (old_data/k).is_dir())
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
 pending_admission=one("SELECT * FROM bot_admissions WHERE state<>'released'")
 assert pending_admission['state']=='claimed' and pending_admission['run_id'] is None and pending_admission['task_id']==lead['task_id']
 pending_turn=one("SELECT * FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')")
 assert pending_turn['status']=='accepted' and pending_turn['source_kind']=='notification' and pending_turn['run_id'] is None
 assert pending_turn['native_turn_id'] is None and pending_turn['task_id']==lead['task_id'] and pending_turn['turn_id']==pending_admission['turn_id']
 assert not c.execute('SELECT 1 FROM bot_review_receipts').fetchall()
 review=None
 events=[dict(x) for x in c.execute("SELECT * FROM bot_work_events WHERE work_run_id=? AND kind IN ('work-delivery-requested','work-delivery-verified') ORDER BY seq",(run['id'],))]
 delivery=None
 assert not events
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
  assert file['sha256']==v['digest']
  parts=file['text'].split('\n---\n',1)
  assert parts[0].startswith('---\n') and len(parts)==2
  metadata=json.loads(parts[0][4:])['metadata']
  assert metadata['actualActorBindingId']==v['actor_binding_id'] and metadata['actualTaskId']==v['source_task_id']
  assert metadata['actualRunId']==v['source_run_id'] and metadata['actualTurnId']==v['source_turn_id']
  assert metadata['authorInstanceId']==v['author_id'] and metadata['workId']==work['id'] and metadata['workRunId']==run['id']
  assert metadata['outputKey']==v['output_key'] and metadata['gitProof'] is None
  config=json.loads(v.pop('author_config'))
  v.pop('content_ref_json')
  reports.append({**v,'file':file,'metadata':metadata,'author_name':config['name'],'role':config['roleKeys'][0],'allRoleKeys':config['roleKeys']})
 target,=[x for x in reports if x['source_task_id']=='54ab1be6-0537-4aa4-949e-c07ebb2c31e0' and x['source_turn_id']=='8324a320-8f06-4577-b964-a7694945b10d']
 reviewer,=[x for x in reports if x['source_task_id']!=target['source_task_id']]
 reports=[target,reviewer]
 assert [x['attempt_state'] for x in reports]==['completed','failed']
 target['evidenceRole']='assessment-author'
 reviewer['evidenceRole']='independent-reviewer'
 assert len({x['author_id'] for x in reports})==2
 dimensions=[]
 assert len({x['author_id'] for x in reports})==2
 failed_turn=one("SELECT turn_id,status,error_code FROM agent_turns WHERE task_id=? AND turn_id=?",reviewer['source_task_id'],reviewer['source_turn_id'])
 assert failed_turn['status']=='failed' and failed_turn['error_code']
 raw_observations=[]
 for e in c.execute("SELECT id,proof_json FROM bot_operation_evidence WHERE attempt_id=? AND origin_task_id=? AND origin_turn_id=? ORDER BY rowid",
 (reviewer['attempt_id'],reviewer['source_task_id'],reviewer['source_turn_id'])):
  j=json.loads(e['proof_json'])
  for observation in j['observations']:
   if observation['kind']=='review-observation':
    assert observation['target']['versionId']==target['version_id']
    raw_observations.append({'id':e['id'],**observation})
 assert len({x['key'] for x in raw_observations if x['status']=='pass'})>=1
 actual_dimension_checks=[]
 for evrow in c.execute("SELECT id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind='document-validation-executed' ORDER BY seq",(run['id'],)):
  original=json.loads(evrow['payload_json'])
  fact=original['fact']
  if original['attemptId']==reviewer['attempt_id'] and fact['kind']=='review-observation':
   assert original['source']=={'taskId':reviewer['source_task_id'],'runId':reviewer['source_run_id'],'turnId':reviewer['source_turn_id']}
   assert fact['target']['versionId']==target['version_id']
   actual_dimension_checks.append({'operationRef':'document-check:'+evrow['id'],'key':fact['key'],'status':fact['status']})
 assert len({x['key'] for x in actual_dimension_checks if x['status']=='pass'})>=2
 entries=json.loads((ev/'pinned-methods.json').read_text())['entries']
 selected=['code-review','principle-prove-it-works']
 excluded='diagnosing-bugs'
 original_native=one("""SELECT r.binding_id,r.generation,r.driver_id,b.native_id,t.native_turn_id,t.status,r.ended_at
 FROM capability_runs r JOIN agent_bindings b ON b.binding_id=r.binding_id AND b.task_id=r.task_id
 JOIN agent_turns t ON t.run_id=r.run_id AND t.task_id=r.task_id WHERE r.run_id=? AND r.task_id=? AND t.turn_id=?""",
 target['source_run_id'],target['source_task_id'],target['source_turn_id'])
 assert original_native['status']=='completed' and original_native['ended_at'] is not None
 assert target['metadata']['nativeBindingId']==original_native['binding_id'] and target['metadata']['nativeSessionId']==original_native['native_id']
 assert target['metadata']['nativeTurnId']==original_native['native_turn_id']
 doc=json.loads(plan['document_json'])
 nodes={}
 for e in doc['entries']:
  if e['kind']=='group':
   nodes.update({e['id']+'/'+t['id']:t for t in e['tickets']})
  else:
   nodes[e['id']]=e
 evaluator_node=nodes[target['node_key']]
 assert evaluator_node['ownerInstanceId']==target['author_id']
 selected_by_id={v['capabilityId']:v['packageDigest'] for v in evaluator_node['methods']}
 assert selected_by_id=={entries[k]['id']:entries[k]['packageDigest'] for k in selected}
 events_in_original_turn=[]
 for seq,value,at in c.execute("""SELECT seq,payload,created_at FROM agent_events
 WHERE task_id=? AND event_type='managed_context.receipt'
 AND json_extract(payload,'$.runId')=? AND json_extract(payload,'$.turnId')=? ORDER BY seq""",
 (target['source_task_id'],target['source_run_id'],target['source_turn_id'])):
  j=json.loads(value)
  assert (j['taskId'],j['runId'],j['turnId'],j['bindingId'],j['generation'],j['nativeSessionId'],j['nativeTurnId'])==(
   target['source_task_id'],target['source_run_id'],target['source_turn_id'],original_native['binding_id'],original_native['generation'],
   original_native['native_id'],original_native['native_turn_id'])
  events_in_original_turn.append({'seq':seq,'timestamp':at,**j})
 contexts={j['receiptId']:j for j in events_in_original_turn if j['source']=='current-read'}
 assert contexts
 assert all(entries[excluded]['id'] not in json.dumps(j) for j in events_in_original_turn)
 expected_reads=[]
 original_package_hashes={}
 for method in selected:
  metadata=entries[method]
  directory=old_data/'bot-methods'/method/metadata['packageDigest']
  assert directory.resolve()==directory
  asserted={x.name:hash_file(x) for x in sorted(directory.iterdir()) if x.is_file() and x.resolve()==x}
  assert asserted==metadata['files']
  for name,sha in asserted.items():
   original_package_hashes[str((directory/name).relative_to(OLD))]=sha
  for filename in ('SKILL.md','CHECKS.md'):
   ref='method:'+metadata['id']+':'+metadata['packageDigest']+':'+filename
   original_file=directory/filename
   length=original_file.stat().st_size
   full=[j for j in events_in_original_turn if j['source']=='input-read' and j.get('inputRef')==ref and j.get('inputDigest')==metadata['files'][filename]
      and j.get('mode')=='full-read' and j.get('complete') is True and j.get('offset',-1)+j.get('bytes',-1)==length and j.get('totalBytes')==length]
   assert full,ref
   entry=next((j for j in full if j.get('offset')==0 and j.get('bytes')==length),full[0])
   ctx=contexts[entry['contextReceiptId']]
   required=[p for p in ctx['requiredInputs'] if p['ref']==ref]
   assert len(required)==1 and required[0]['digest']==metadata['files'][filename],ref
   related=[j for j in events_in_original_turn if j['source']=='input-read' and j.get('inputRef')==ref and j.get('contextReceiptId')==ctx['receiptId'] and j['seq']<=entry['seq']]
   assert any(j['offset']==0 for j in related)
   confirmed=0
   for piece in related:
    if piece['offset']<=confirmed:
     confirmed=max(confirmed,piece['offset']+piece['bytes'])
   assert confirmed==length,ref
   expected_reads.append({'method':method,'filename':filename,'ref':ref,'fileDigest':metadata['files'][filename],
    'receiptId':entry['receiptId'],'offset':entry['offset'],'bytes':entry['bytes'],'totalBytes':length,'contextReceiptId':ctx['receiptId'],'seq':entry['seq']})
 assert len(expected_reads)==4 and len({x['receiptId'] for x in expected_reads})==4
 report_mentions={k:{'key':k in target['file']['text'].lower(),'stableId':entries[k]['id'] in target['file']['text'],
  'packageDigest':entries[k]['packageDigest'] in target['file']['text'],
  'hashPrefix':entries[k]['packageDigest'][:12] in target['file']['text'],'rawReceiptIds':[x['receiptId'] for x in expected_reads if x['method']==k and x['receiptId'] in target['file']['text']]}
  for k in selected}
 active_counts={t:c.execute('SELECT COUNT(*) FROM '+t).fetchone()[0] for t in ('bot_admissions','agent_turns','capability_runs','bot_work_runs','bot_review_receipts','bot_execution_attempts','bot_artifact_versions')}
 requirement=json.loads(req['content_json'])
 title=requirement['title']
 metrics={'projectId':project['id'],'projectName':project['name'],'teamId':team['id'],'teamName':team['name'],'groupId':work['origin_id'],
          'title':title,'workId':work['id'],'runId':run['id'],'originalRunState':run['state'],'originalRunVersion':run['version'],
          'requirementId':req['id'],'requirementDigest':req['digest'],'sealedPlan':{**plan,'document_json':json.loads(plan['document_json'])},
          'requirement':requirement,'reports':reports,'review':review,'reviewDimensions':dimensions,'delivery':delivery,'deliveryEvents':events,
          'lead':lead,'beforeCounts':active_counts,'sourceExpectedDelivered':release['finalExpectedDelivered'],
          'failedReviewerOriginalTurn':failed_turn,'unsignedDimensionObservations':raw_observations,'unsignedActualDimensionChecks':actual_dimension_checks,'originalUnissuedNotifyAdmission':pending_admission,
          'originalUnissuedNotifyTurn':{k:pending_turn[k] for k in ('task_id','turn_id','status','source_kind','run_id','native_turn_id')},
          'dualMethods':{'originalEvaluatorNativeIdentity':original_native,'targetNode':target['node_key'],
             'selectedPlanMethods':evaluator_node['methods'],'unselectedKey':excluded,'unselectedId':entries[excluded]['id'],
             'requiredReceipts':expected_reads,'targetReportMethodReferences':report_mentions,
             'noExcludedMethodInActualEvaluatorReceipts':True,'originalManagedContextReceiptCount':len(events_in_original_turn)},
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
source_content.update(original_package_hashes)
safe={'case':'M17-A070','root':str(ROOT),'sourceRoot':str(OLD),'backupPath':str(immutable),'sourceDbSha256':before['userData/'+source_db.name],
      'sanitizedDbSha256':hash_file(dest_db),'dbDevice':dest_db.stat().st_dev,'dbInode':dest_db.stat().st_ino,
      'checkedRows':checked,'authExclusions':changed,'physicalContent':content,'sourcePreservation':source_content,'history':metrics,
      'originalExit':prior_exit,'originalHolderAbsent':True,'markerSha256':hash_file(marker)}
(ev/'preflight-safe-reports.json').write_text(json.dumps(safe,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'ready':True,'clone':str(dest_db),'dbSha256':safe['sanitizedDbSha256'],'tables':len(checked),
 'sourceFiles':len(source_content),'originalReports':[{'role':r['role'],'versionId':r['version_id'],'bytes':r['file']['bytes'],'digest':r['digest']} for r in reports]}))
