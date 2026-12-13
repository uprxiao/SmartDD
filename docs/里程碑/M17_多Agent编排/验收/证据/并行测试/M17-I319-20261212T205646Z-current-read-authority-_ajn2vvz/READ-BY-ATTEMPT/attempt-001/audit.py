from pathlib import Path
import sqlite3,json,base64,hashlib,datetime,sys,uuid
p=Path(__file__).resolve().parent
assert str(p)=='/private/tmp/willyou-current-read-authority._ajn2vvz' and sys.argv[1:] in (['snapshot'],['settled'],['cold'])
phase=sys.argv[1]
u=Path('/private/tmp/willyou-a73-shared-path.l6ymtr50/runtime.LnbU63/userData')
f=u/'smartdd.db';assert f.resolve()==f and f.stat().st_ino==123125802
owner=Path('/private/tmp/willyou-ordered-original-preflight-v8.z659uhwa/evidence/owned-app-result.json')
m=json.loads(owner.read_bytes())
assert m['owned']['identity']['pid']==86130 and m['owned']['identity']['startedAt']=='darwin-proc-v1:1797108443:33907'
if phase=='cold':
 assert m['appExit']==dict(pid=86130,code=0,signal=None) and all(not Path(str(f)+x).exists() for x in ['-shm','-wal'])
else:assert 'appExit' not in m
db=sqlite3.connect(f.as_uri()+'?mode=ro'+('&immutable=1' if phase=='cold' else ''),uri=True,timeout=2)
db.row_factory=sqlite3.Row
db.execute('pragma query_only=on')
db.execute('BEGIN')
def one(sql,*args):
 rows=db.execute(sql,args).fetchall();assert len(rows)==1,(sql[:65],len(rows));return dict(rows[0])
sha=lambda b:hashlib.sha256(b).hexdigest()
run='7231864c-8b68-40ea-97fa-74214c71281d'
work='b1fabd5a-f59d-4bc7-8fe0-b36e3f521f1b'
project=one('select project_id from bot_work_runs where id=? and work_id=? and current_plan_revision_id=?',run,work,'364ed858-0455-44e8-9393-7fec6bab7088')['project_id']
folder=u/'bot-work-content/objects'/sha(json.dumps(dict(id=work,kind='work',projectId=project),separators=(',',':')).encode())
def obj(ref):
 assert str(uuid.UUID(ref['id']))==ref['id']
 file=folder/ref['id'];assert file.resolve()==file and file.is_file() and file.stat().st_size==ref['bytes']<16*1024*1024
 data=file.read_bytes();assert sha(data)==ref['digest']
 return {**ref,'inode':file.stat().st_ino,'mtimeNs':file.stat().st_mtime_ns},data
def identity(node):
 a=one("""SELECT a.id attempt,a.member_id,a.member_revision_id,b.id binding,a.agent_task_id task,a.agent_run_id run,a.agent_turn_id turn,
 c.pid,c.process_started_at birth,t.status,t.native_turn_id,x.id admission,x.state admissionState,w.current_version_id version,
 w.id artifact,v.digest,v.ordinal,v.content_ref_json content,v.git_proof_json proof,a.state attemptState,
 json_extract(n.contract_json,'$.task.access') access FROM bot_execution_attempts a
 JOIN bot_admissions x ON x.attempt_id=a.id AND x.work_run_id=a.work_run_id AND x.member_id=a.member_id AND x.turn_id=a.agent_turn_id
 JOIN bot_work_actor_bindings b ON b.work_run_id=a.work_run_id AND b.task_id=a.agent_task_id AND b.node_key=a.node_key AND b.instance_id=a.member_id AND b.instance_revision_id=a.member_revision_id
 JOIN capability_runs c ON c.run_id=a.agent_run_id AND c.task_id=a.agent_task_id
 JOIN agent_turns t ON t.task_id=c.task_id AND t.run_id=c.run_id AND t.turn_id=a.agent_turn_id
 JOIN bot_artifacts w ON w.work_run_id=a.work_run_id AND w.node_key=a.node_key
 JOIN bot_artifact_versions v ON v.id=w.current_version_id AND v.attempt_id=a.id AND v.author_id=a.member_id AND v.actor_binding_id=b.id
 AND v.source_task_id=a.agent_task_id AND v.source_run_id=a.agent_run_id AND v.source_turn_id=a.agent_turn_id
 JOIN bot_plan_nodes n ON n.plan_revision_id=a.plan_revision_id AND n.node_key=a.node_key
 WHERE a.work_run_id=? AND a.work_id=? AND a.node_key=?""",run,work,node)
 a['access']=json.loads(a['access'])
 a['original'],data=obj(json.loads(a.pop('content')))
 assert a['original']['digest']==a['digest'] and a['pid']>1 and a['birth'] and a['native_turn_id']
 a['sha']=(json.loads(a.pop('proof') or 'null') or {}).get('commitSha')
 return a
a=identity('first');b=identity('review-first')
for k in ['attempt','member_id','binding','task','run','turn','birth','version','artifact','digest']:assert a[k]!=b[k]
assert b['access']==dict(mode='enforced-read-only',policyRef='willyou-host-private-documents-v1',workspace='private-work-documents',paths=[])
assert a['admissionState']=='released' and a['attemptState']=='completed' and a['sha']=='21b7b7e0f6d4eb0d18f31f02cbab08bd6cd04c48'
if phase!='snapshot':assert b['admissionState']=='released' and b['attemptState']=='completed'
target=dict(artifactId=a['artifact'],versionId=a['version'],ordinal=a['ordinal'],digest=a['digest'])
rows=db.execute("""SELECT item_id,terminal_state,payload_ref,updated_at FROM agent_items
 WHERE task_id=? AND run_id=? AND turn_id=? AND type='tool_call'
 AND json_extract(payload_ref,'$.name') LIKE '%/wy_work_software_report' ORDER BY ordinal,rowid""",(b['task'],b['run'],b['turn'])).fetchall()
assert len(rows)>=3
transactions=[]
for i,r in enumerate(rows[:3]):
 x=json.loads(r['payload_ref']); receipt=x['nativeReceipt'];arg=x['input']
 assert receipt['source']=='codex-item' and receipt['complete'] and receipt['status']==r['terminal_state']
 assert arg['target']==target and arg['attemptId']==(a if i==0 else b)['attempt']
 value=json.loads(x['output']['content'][0]['text'])
 t=dict(item=r['item_id'],time=r['updated_at'],calledAttempt=arg['attemptId'],status=r['terminal_state'],evidence=sha(r['payload_ref'].encode()),nativeReceipt=receipt)
 if i==0:
  assert set(value)=={'error'} and value['error']['layer']=='auth' and value['error']['message']=='不是该尝试获准的实际执行者' and r['terminal_state']=='failed'
  t['error']=value['error']['message'];t['returnedReportBytes']=0
 elif i==1:
  report,=value['reports']; assert report['status']=='pass' and r['terminal_state']=='completed'
  t['reportDigest']=report['digest']; t['reportBytes']=report['bytes']
 else:
  assert value['offset']==0 and value['nextOffset'] is None and value['operationRef']==report['operationRef']==arg['operationRef']
  data=base64.b64decode(value['base64'],validate=True)
  assert sha(data)==value['digest']==report['digest'] and len(data)==report['bytes']==value['totalBytes'] and r['terminal_state']=='completed'
  t['returnedReportBytes']=len(data)
 transactions.append(t)
s=one("select seq,id,payload_json from bot_work_events where work_run_id=? and kind='software-verification-started' and authority='host' and json_extract(payload_json,'$.input.attemptId')=?",run,a['attempt'])
intent=json.loads(s['payload_json']);assert intent['commit']==a['sha'] and intent['input']['target']==target and report['operationRef'].endswith(s['id'])
e=one("select seq,payload_json from bot_work_events where work_run_id=? and kind='software-verification-finished' and authority='host' and json_extract(payload_json,'$.report.digest')=?",run,sha(data))
physical,source=obj(json.loads(e['payload_json'])['report']);assert s['seq']<e['seq'] and source==data
pub=one("select seq from bot_work_events where work_run_id=? and kind='artifact-version-submitted' and authority='host' and causation_id=? and json_extract(payload_json,'$.attemptId')=?",run,b['version'],b['attempt'])
assert pub['seq']>e['seq']
proof=dict(work=work,workRun=run,target=target,author=a,reviewer=b,actualReport=physical,softwareEvents=[s['seq'],e['seq']],reviewerPublication=pub['seq'],transactions=transactions)
if phase!='snapshot':
 before=json.loads((p/'snapshot.json').read_bytes())
 for k in ('target','transactions','actualReport','author'):assert before[k]==proof[k],k
 for k in ('original','artifact','version','attempt','digest','task','binding','turn','run'):assert before['reviewer'][k]==proof['reviewer'][k]
 proof['sealedBytesUnchanged']=True
db.close()
proof.update(phase=phase,utc=datetime.datetime.now(datetime.timezone.utc).isoformat(),scope='native read with mismatched actor attempt refused, same target and actual reviewer allowed; no file write denial claimed')
with (p/(phase+'.json')).open('x') as out:json.dump(proof,out,ensure_ascii=False,indent=2);out.write('\n')
print(phase,b['attemptState'],[x['status'] for x in transactions],len(data),'bytes verified')

