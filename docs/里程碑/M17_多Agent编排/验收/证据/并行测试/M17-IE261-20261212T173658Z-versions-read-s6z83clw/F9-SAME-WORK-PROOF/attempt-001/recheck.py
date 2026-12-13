"""Read-only checks of the recorded isolated A085 and A039 Work data, from the project root."""
from pathlib import Path
import hashlib, json, re, sys
V=Path("docs/里程碑/M17_多Agent编排/验收")
Q=V/'并行测试/轮次'
P=V/'证据/并行测试'
def rd(f):
 return json.loads(f.read_text())
def sha(f):
 return hashlib.sha256(f.read_bytes()).hexdigest()
def dump(f,value):
 assert f.parent==outdir and not f.exists()
 with f.open("x") as handle:
  handle.write(json.dumps(value,ensure_ascii=False,indent=2)+'\n')
def r(n):
 f,=Q.glob('M17-*[A-Z]'+str(n)+'-*/轮次记录.json')
 return f
def root(n):
 return Path(rd(r(n))['isolatedRoot'])
def hashcheck(d):
 data=rd(d/'manifest.json')['files']
 assert data=={f.relative_to(d).as_posix():sha(f) for f in d.rglob('*') if f.is_file() and f.name!='manifest.json'}
 return sha(d/'manifest.json')
outdir=root(261)
assert outdir.is_dir() and outdir.resolve()==outdir and outdir.parent==Path('/private/tmp') and outdir.name.startswith('willyou-versions-read.')
import sqlite3
p=root(261);w=rd(r(136));w2=rd(r(137));run=w2['originalTestData'];assert run==w['completedTestSession']['acceptedWork']['runId']
base=Path(w['retestPaths']['trialRoot']);data=base/'userData';f=data/'smartdd.db';q=P/w['runId']/'A085/retest'
assets={v:rd(q/('current-official-'+v+'.json'))for v in ['x2-receipts','y2-receipts','v1-checkpoint','document-delivery','qualification','accepted-work']}
assert all(assets[v]['workRunId']==run for v in ('x2-receipts','y2-receipts'))
assert f.resolve()==f and f.stat().st_size==22208512 and (not Path(str(f)+'-wal').exists() or Path(str(f)+'-wal').stat().st_size==0)
db=sqlite3.connect(f.as_uri()+'?immutable=1&mode=ro',uri=True);db.row_factory=sqlite3.Row
rows=lambda sql,*args:[dict(row)for row in db.execute(sql,args)]
cols=lambda n:[row['name']for row in rows('pragma table_info('+n+')')]
assert rows('pragma quick_check')==[{'quick_check':'ok'}]
assert not rows("select 1 from bot_work_runs where id!=? or state!='delivered'",run)
qs=assets['qualification'];sig=rd(q/'package-verification.json');seed=rd(Path(w2['privateEvidence'])/'app-seed-before.json');ui=rd(Path(w2['privateEvidence'])/'actual-app.json')
assert sha(f)=='d0dd26d56a9a1c4b82722a680b8ad53bd53e749ac4856872336b439ef96f0c2c' and sha(q/'package-verification.json')=='e4aa4db53dde01f84c1954c782e16178aca09c381c08af50d654475f471af06d'
assert sha(Path(w2['privateEvidence'])/'actual-app.json')=='12ab44814f29c1461f2a6ea207c83dc5d28fb08331f90275cfb3f69aa4758592'
assert sha(q/'current-official-qualification.json')=='773f3fad134bd1098ed5817b3425b872f84cad9a4b787867d6a8182b50d890d7'
assert seed['workRunId']==run and ui['seedDbSha256']==seed['dbSHA256'] and ui['status']=='observed-pass'
assert sig['codeSignatureVerified'] and sig['asarSha256']==ui['asarSha256']==qs['build']==assets['document-delivery']['asarSha256']==w['retestPackageAsar']
qa,=rows("select request_id,evidence_digest,model,profile_id from bot_native_profile_probes where state='verified'")
assert qa['request_id']==qs['qualificationRequestId'] and qa['evidence_digest']==qs['proofDigest'] and qa['model']==qs['actualModel']
for shot in ui['screenshots']:
 photo=Path(w2['privateEvidence'])/shot['file']
 assert photo.is_file() and photo.resolve()==photo and sha(photo)==shot['sha256']
assert len(ui['screenshots'])==6
assert not rows("select 1 from bot_admissions where state!='released'") and not rows('select 1 from capability_runs where ended_at is null')
def one(sql,*a):
 row,=rows(sql,*a)
 return row
scope=one("select w.id,w.project_id,w.team_id,u.current_plan_revision_id plan from bot_works w join bot_work_runs u on u.work_id=w.id where u.id=?",run)
allv=rows("""select v.*,a.node_key,a.output_key,a.current_version_id,e.member_revision_id,e.contract_digest,e.input_digest,e.agent_task_id,e.agent_run_id,e.agent_turn_id,e.member_id,e.delegation_id,e.plan_revision_id,e.previous_attempt_id,e.state attemptState,t.native_turn_id,t.status,c.generation,c.binding_id,c.pid,c.process_started_at,c.owner_pid,c.driver_id,b.native_id,b.profile_id,o.bytes
from bot_artifact_versions v join bot_artifacts a on a.id=v.artifact_id
join bot_execution_attempts e on e.id=v.attempt_id and e.work_run_id=a.work_run_id
join agent_turns t on t.turn_id=v.source_turn_id and t.task_id=v.source_task_id and t.run_id=v.source_run_id
join capability_runs c on c.run_id=t.run_id and c.task_id=t.task_id
join agent_bindings b on b.binding_id=c.binding_id and b.task_id=t.task_id
join bot_content_objects o on o.id=v.content_id and o.digest=v.digest and o.owner_id=a.work_id and o.owner_kind='work' and o.content_kind='artifact'
where a.work_run_id=? order by v.rowid""",run)
assert len(allv)==9
idx={(h['node_key'],h['ordinal']):h for h in allv}
def hashbytes(b):return hashlib.sha256(b).hexdigest()
def digest(o):return hashbytes(json.dumps(o,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode())
def evs(e,k):return [json.loads(z['payload']) for z in rows("select payload from agent_events where task_id=? and event_type=? and json_extract(payload,'$.runId')=? order by seq",e['agent_task_id'],k,e['source_run_id'])]
obj,=(data/'bot-work-content/objects').iterdir()
assert obj.name=='c18cb2ea38610b282839d27222049ed056e57e2d634bb17f54f429acbcab36db' and obj.resolve()==obj
proof=[];maps={};versions={};visible={}
for h in allv:
 nk,j=h['node_key'],h['ordinal']
 assert h['driver_id']=='codex-app-server' and h['pid']>1 and h['process_started_at'] and h['owner_pid']==w['completedTestSession']['ownerPid'] and h['profile_id']==qa['profile_id']
 assert h['member_id']==h['author_id'] and h['source_turn_id']==h['agent_turn_id'] and h['source_task_id']==h['agent_task_id'] and h['source_run_id']==h['agent_run_id']
 assert h['status']==h['attemptState']=='completed' and h['plan_revision_id']==scope['plan']
 path=obj/h['content_id'];s=path.stat()
 assert path.resolve()==path and s.st_nlink==1 and s.st_size==h['bytes'] and sha(path)==h['digest']
 header=json.loads(path.read_text().split('---\n')[1])
 assert header['schema']=='willyou-work-markdown/v1'
 meta=header['metadata']
 assert meta['projectId']==scope['project_id'] and meta['teamId']==scope['team_id'] and meta['workId']==scope['id'] and meta['workRunId']==run and meta['node']=={'itemId':nk}
 for k,vv in dict(planRevisionId='plan_revision_id',attemptId='attempt_id',artifactId='artifact_id',versionId='id',ordinal='ordinal',outputKey='output_key',artifactType='artifact_type',authorInstanceId='author_id',authorInstanceRevisionId='member_revision_id',actualActorBindingId='actor_binding_id',actualTaskId='agent_task_id',actualRunId='agent_run_id',actualTurnId='agent_turn_id',nativeBindingId='binding_id',nativeSessionId='native_id',nativeTurnId='native_turn_id',contractDigest='contract_digest',inputDigest='input_digest').items():assert meta[k]==h[vv],(nk,k)
 import ast
 typ=meta['template']['kind'];assert typ in ('review','generic')
 decl=next(line for line in (root(249)/'source/src/main/core/bots/work-markdown.ts').read_text().splitlines() if line.startswith('  '+typ+':['))
 sections=ast.literal_eval(decl.split(':',1)[1].rstrip(','))
 template=dict(kind=typ,version=1)
 schema=digest(dict(schema=header['schema'],sections=sections,**template))
 assert json.loads(h['inputs_json'])==meta['inputs'] and json.loads(h['template_json'])==dict(schemaDigest=schema,**template) and template==meta['template'],(nk,'template')
 assert re.findall(r'^## (.+)$',path.read_text(),re.M)==[s[1] for s in sections],(nk,'sections')
 tr,=evs(h,'managed_context.transport');launch,=evs(h,'managed_context.launch_observed')
 assert tr['bindingId']==launch['bindingId']==h['binding_id'] and tr['capabilityProofDigest']==launch['capabilityProofDigest']==qa['evidence_digest']
 assert tr['nativeId']==h['native_id'] and tr['nativeConfirmed'] and all(g['driverId']==h['driver_id'] for g in (tr,launch))
 seq=[v for v in evs(h,'managed_context.receipt')if v['turnId']==h['agent_turn_id']]
 submit,=[v for v in seq if v.get('action')=='submit-artifact']
 entry,=[v for v in seq if v['receiptId']==submit['contextReceiptId']]
 assert entry['source']=='current-read' and entry['channel']==tr['transport']['channel']=='developer-instructions' and entry['roleBundleDigest']==tr['transport']['roleBundleDigest'] and entry['payloadDigest']==tr['transport']['payloadDigest']
 assert entry['contractRef']==submit['contractRef'] and entry['contractDigest']==submit['contractDigest']
 assert submit['reusedCount']==0 and submit['fullReadCount']==len(entry['requiredInputs'])
 links=[]
 for req in entry['requiredInputs']:
  hits=[v for v in seq if v.get('contextReceiptId')==entry['receiptId'] and v.get('inputRef')==req['ref'] and v['inputDigest']==req['digest']]
  assert hits and seq.index(entry)<seq.index(hits[0])<=seq.index(hits[-1])<seq.index(submit)
  offset=0
  for v in hits:
   assert v['offset']==offset and v['mode']=='full-read'
   offset+=v['bytes']
  assert hits[-1]['complete'] and hits[-1]['totalBytes']==offset
  links.append(dict(kind=req['ref'].split(':',1)[0],digest=req['digest'],bytes=offset,receipt=hits[-1]['receiptId']))
  for v in [*hits,entry,submit]:
   assert v['bindingId']==h['binding_id'] and v['nativeTurnId']==h['native_turn_id'] and v['nativeSessionId']==h['native_id'] and v['generation']==h['generation'] and v['taskId']==h['source_task_id']
 if nk in ['after','review','audit']:
  upstream=idx[('after' if nk=='audit' else 'one',j)]
  assert meta['inputs'][0]['artifact']['versionId']==upstream['id']
  assert [(v['digest'],v['bytes'])for v in links if v['kind']=='artifact']==[(upstream['digest'],upstream['bytes'])]
 if nk=='one' and j==2:
  assert any(v['kind']=='artifact' and v['digest']==idx['one',1]['digest']for v in links) and any(v['kind']=='upstream-rework' for v in links)
 maps[nk,j]=(entry,submit,tr)
 proof.append(dict(node=nk,version=j,id=h['id'],bytes=s.st_size,sha256=sha(path),metadata=digest(meta),mode=oct(s.st_mode&0o777),inode=s.st_ino,device=s.st_dev,turn=h['source_turn_id'],actor=h['author_id'],process=[h['pid'],h['process_started_at']],binding=digest(h['binding_id']),native=digest(h['native_id']),generation=h['generation'],handoff=entry['contractDigest'],staticRole=entry['roleBundleDigest'],staticPayload=entry['payloadDigest'],context=entry['receiptId'],inputs=links,submit=submit['receiptId']))
print('published',len(proof),'verified',sum(len(t['inputs']) for t in proof))
assert len({(a['device'],a['inode'])for a in proof})==9 and len({a['sha256'] for a in proof})==9
assert len({v['pid']for v in allv})==9
for node in ('one','review','after','audit'):
 a,b=idx[node,1],idx[node,2]
 assert a['attempt_id']==b['previous_attempt_id'] and a['generation']==1 and b['generation']==2
 for key in ('delegation_id','member_revision_id','agent_task_id','binding_id','native_id','artifact_id','member_id' ):
  assert a[key]==b[key],(key,node)
 for key in ('agent_turn_id','source_run_id','native_turn_id','id','content_id','digest','relative_path'):assert a[key]!=b[key]
 assert a['current_version_id']==b['current_version_id']==b['id']
 assert all(maps[node,1][0][k]==maps[node,2][0][k] for k in ('payloadDigest','roleBundleDigest','channel'))
 assert all(maps[node,1][0][k]!=maps[node,2][0][k] for k in ('contractRef','contractDigest','receiptId'))
for item in [*seed['copied'],seed['independent']]:
 ref=item['ref'];nk=item['node'];target=idx[nk,ref['ordinal']]
 assert target['id']==ref['versionId'] and target['artifact_id']==ref['artifactId'] and target['digest']==ref['digest']
 path=Path(item['path'])
 assert path.resolve()==path and path.parent==Path(w2['privateEvidence']).parent/'userData/bot-work-content/objects'/obj.name
 assert sha(path)==target['digest'] and target['bytes']==path.stat().st_size
for item in assets['v1-checkpoint']['currentArtifacts']:
 original=idx[item['node_key'],1]
 assert item['digest']==original['digest'] and item['version_id']==original['id']
z=idx['independent',1]
assert z['current_version_id']==z['id']==assets['y2-receipts']['originalIndependentArtifactUnchanged']['version_id'] and ('independent',2) not in idx
checks=rows("select id,reviewer_id,target_version_id,target_digest,report_version_id,verdict from bot_review_receipts order by created_at")
assert len(checks)==2
for j,review in enumerate(checks,1):
 a,b=idx['one',j],idx['review',j]
 assert review['reviewer_id']==b['member_id']!=a['member_id']
 assert review['target_digest']==a['digest'] and review['target_version_id']==a['id'] and review['report_version_id']==b['id'] and review['verdict']=='PASS'
 assert a['created_at']<b['created_at']
stale=[dict(seq=t['seq'],**json.loads(t['payload_json']))for t in rows("select seq,payload_json from bot_work_events where kind='artifact-input-stale' and authority='host' order by seq")]
assert len(stale)==6
for source,nodes in [('one',{'review','after','audit'}),('review',{'after','audit'}),('after',{'audit'})]:
 a,b=idx[source,1],idx[source,2]
 hits=[k for k in stale if k['oldVersionId']==a['id'] and k['newVersionId']==b['id']]
 assert {k['nodeKey'] for k in hits}==nodes
 assert all(k['affectedAttemptId']==idx[k['nodeKey'],1]['attempt_id']for k in hits)
publication=one("select seq,authority,causation_id,payload_json from bot_work_events where kind='work-delivery-verified'")
assert publication['authority']=='host' and publication['seq']>stale[-1]['seq'] and publication['causation_id']==assets['document-delivery']['deliveryEvents'][-1]['causation_id']
recipient=assets['y2-receipts']['exactCurrentV2Read']
assert any(i['receipt']==recipient['receiptId'] and i['digest']==idx['one',2]['digest']for p1 in proof if p1['node']=='after' and p1['version']==2 for i in p1['inputs'])
failed=[]
for call in rows("select i.item_id,i.payload_ref,i.turn_id from agent_items i where type='tool_call' and terminal_state='failed'"):
 raw=json.loads(call['payload_ref']);assert raw['name'].endswith('/wy_work_reuse_input')
 error=json.loads(raw['output']['content'][0]['text'])['error']
 assert error['code']=='INVALID_INPUT' and error['layer']=='auth' and error['effectState']=='not-started'
 failed.append(dict(receipt=call['item_id'],source=raw['input']['ref'].split(':')[0],code=error['code'],layer=error['layer'],effect=error['effectState']))
assert len(failed)==4
originalPackage=Path(w['completedBuild']['root']);assert sha(originalPackage/'package-verification.json')==sha(q/'package-verification.json')
for k,v in sig['sourceInputs'].items():assert sha(originalPackage/'source'/k)==v
delta={}
for k in ['agent/managed-context','bots/host-tools','bots/work-markdown','bots/context-runtime','bots/artifact-service','bots/artifact-repository','bots/attempt-service','bots/quality-service','bots/content-store','bots/m14-resource-authority','bots/native-document-work','bots/native-git-registration']:
 rel='source/src/main/core/'+k+'.ts'
 delta[k]=dict(original=sha(originalPackage/rel),current=sha(root(249)/rel))
assert all(delta[k]['original']==delta[k]['current']for k in ['agent/managed-context','bots/work-markdown','bots/artifact-repository','bots/content-store'])
audit=dict(realAppEvidenceRechecked=True,appStartedByAudit=False,work=scope['id'],run=run,actualOriginalPackage=sig['asarSha256'],originalQualification=qs['proofDigest'],db=sha(f),uiSnapshotHash=ui['seedDbSha256'],uiScreens=ui['screenshots'],committed=proof,stale=stale,reviews=checks,negativeReuseOnPlanningTask=failed,delivery=publication['causation_id'],deltas=delta,sources={m.name:sha(m)for m in q.glob('*.json')},scope='Read-only recheck of original actual subscription document Work and real history. Earlier signed package, not a new A71 provider run. Only original receipt fields, no provider configuration or tool output.')
dst=p/'original-review.json'
if dst.exists():assert rd(dst)==audit
else:dump(dst,audit)
print('verified',len(stale),sha(dst))
db.close()
import sqlite3
p=root(261);m=rd(r(202));f=Path(m['runtime'])/'userData/smartdd.db'
assert sha(f)=='eee1c97b7bee369c31df1a8134b1f08dcc36241e7fe46b9239ace0099b7dd753' and f.resolve()==f and not Path(str(f)+'-wal').exists()
a=Path(m['archive']);assert hashcheck(a)==m['manifestSha256']
z=rd(a/'observed-chain.json');db=sqlite3.connect(f.as_uri()+'?immutable=1&mode=ro',uri=True);db.row_factory=sqlite3.Row
rows=lambda sql,*args:[dict(v)for v in db.execute(sql,args)]
assert rows('pragma quick_check')==[{'quick_check':'ok'}] and not rows('select 1 from capability_runs where ended_at is null')
scope=z['rootWork'];obj,=(f.parent/'bot-work-content/objects').iterdir()
base=Path(m['frozenSource']).parent
assert sha(base/'package-verification.json')==m['baseline']['packageVerification'] and sha(base/'inputs.json')==m['baseline']['sourceManifest']
assert z['actualBuild']['asarSha256']==m['baseline']['asarSha256']
assert [v['verdict']for v in z['approvals']]==['FAIL','PASS'] and len(z['versions'])==4
assert len(z['registrationSeq'])==len(z['reviewSeq'])==len(z['proofs'])==2
assert len(z['failures'])==1 and z['failures'][0]['error_code']=='UNSUPPORTED'
assert obj.resolve()==obj and len(rows("select id from bot_work_runs where id=?",scope['id']))==1
def one(sql,*a):
 v,=rows(sql,*a)
 return v
def digest(data):return hashlib.sha256(data.encode()).hexdigest()
proof=[]
for ix,j in enumerate(z['versions']):
 who='implement' if ix%2==0 else 'review';version=1+ix//2
 assert j['ordinal']==version and j['node_key']==who and j['current_version_id']==z['versions'][2+ix%2]['id']
 h=one("""select v.*,b.binding_id,b.native_id,c.generation,c.pid,c.process_started_at,c.owner_pid,c.state,c.driver_id,t.native_turn_id,t.status,e.member_id,e.member_revision_id,e.contract_digest,e.input_digest,e.previous_attempt_id,e.agent_task_id,e.agent_turn_id,e.agent_run_id
 from bot_artifact_versions v join bot_execution_attempts e on e.id=v.attempt_id
 join agent_turns t on t.turn_id=v.source_turn_id and t.task_id=v.source_task_id and t.run_id=v.source_run_id
 join capability_runs c on c.run_id=t.run_id and c.task_id=t.task_id join agent_bindings b on b.binding_id=c.binding_id and b.task_id=t.task_id
 where v.id=? and e.work_run_id=?""",j['id'],scope['id'])
 assert h['owner_pid']==m['appPID'] and h['state']=='stopped' and h['driver_id']=='codex-app-server' and h['status']=='completed'
 assert h['member_id']==j['author_id'] and h['agent_task_id']==j['source_task_id'] and h['agent_turn_id']==j['source_turn_id'] and h['agent_run_id']==j['source_run_id']
 path=obj/h['content_id'];st=path.stat();phys=z['physicalFiles'][h['id']]
 assert path.resolve()==path and st.st_nlink==1 and st.st_ino==phys['inode'] and h['digest']==sha(path)==j['digest']==phys['sha256'] and st.st_size==phys['length']
 header=json.loads(path.read_text().split('---\n')[1]);meta=header['metadata']
 assert header['schema']=='willyou-work-markdown/v1' and meta['workRunId']==scope['id'] and meta['workId']==scope['work_id'] and meta['node']==dict(itemId=who)
 for fk,sql in dict(attemptId='attempt_id',artifactId='artifact_id',versionId='id',ordinal='ordinal',authorInstanceId='author_id',authorInstanceRevisionId='member_revision_id',actualActorBindingId='actor_binding_id',actualTaskId='source_task_id',actualRunId='source_run_id',actualTurnId='source_turn_id',nativeBindingId='binding_id',nativeSessionId='native_id',nativeTurnId='native_turn_id',contractDigest='contract_digest',inputDigest='input_digest').items():
  assert meta[fk]==h[sql],(ix,fk)
 assert meta['inputs']==json.loads(h['inputs_json']) and meta['template']['kind']==('implementation' if who=='implement' else 'review')
 events=[json.loads(v['payload'])for v in rows("select payload from agent_events where event_type='managed_context.receipt' and task_id=? and json_extract(payload,'$.turnId')=? order by seq",h['agent_task_id'],h['agent_turn_id'])]
 sub,=[v for v in events if v.get('action')=='submit-artifact']
 current,=[v for v in events if v['receiptId']==sub['contextReceiptId']]
 assert sub['bindingId']==current['bindingId']==h['binding_id'] and sub['nativeSessionId']==current['nativeSessionId']==h['native_id']
 rec=dict(node=who,ordinal=version,id=h['id'],metadata=digest(json.dumps(meta,sort_keys=True)),pid=h['pid'],born=h['process_started_at'],generation=h['generation'],task=h['source_task_id'],turn=h['source_turn_id'],binding=digest(h['binding_id']),session=digest(h['native_id']),sha256=sha(path),bytes=st.st_size,role=current['roleBundleDigest'],context=current['receiptId'],submit=sub['receiptId'],contract=current['contractDigest'])
 if ix>=2:
  old=proof[ix-2]
  assert h['previous_attempt_id']==z['versions'][ix-2]['attempt_id']
  assert all(rec[k]==old[k] for k in ['task','role','binding','session']) and all(rec[k]!=old[k]for k in ['context','contract','submit','pid','turn','id','sha256'])
 if who=='implement':
  git=json.loads(h['git_proof_json']);assert git==meta['gitProof'] and all(git[k]==v for k,v in j['git'].items())
  commit=git['commitSha'];assert commit==z['orderedCommits'][version-1]
  native=git['nativeCommand'];oid=native['item']['id']
  it=one('select payload_ref,terminal_state,revision from agent_items where item_id=? and task_id=? and run_id=? and turn_id=?',oid,h['agent_task_id'],h['agent_run_id'],h['agent_turn_id'])
  actual=json.loads(it['payload_ref'])
  assert it['terminal_state']==native['item']['state']==native['item']['receiptStatus']=='completed' and it['revision']==native['item']['revision']
  assert actual['exitCode']==native['reported']['exitCode']==0 and native['complete'] and actual['output']==commit+'\n' and native['reported']['outputDigest']==digest(actual['output'])
  assert digest(actual['command'])==native['reported']['commandDigest'] and digest(actual['cwd'])==native['reported']['cwdDigest']
  ops=[op for op in z['m14AndChecks'] if op['attempt_id']==h['attempt_id']]
  assert [op['status']for op in ops]==['fail','pass','pass']
  for op in ops:
   e=one("select proof_digest,origin_turn_id from bot_operation_evidence where attempt_id=? and operation_ref=?",h['attempt_id'],op['operation_ref'])
   assert e['proof_digest']==op['proof_digest'] and e['origin_turn_id']==h['source_turn_id']
   if op['operation_ref'].startswith('m14-item:'):
    test=one("select payload_ref from agent_items where item_id=? and turn_id=?",op['operation_ref'].split(':')[1],h['source_turn_id'])
    code=json.loads(test['payload_ref'])['exitCode'];assert (code==0 if op['status']=='pass' else code>0)
  validation=z['proofs'][version-1]
  assert validation['status']=='pass' and validation['sha']==commit and validation['version']==h['id']
  authority=rd(a/('first-oracle.json'if version==1 else 'second-oracle.json'));assert authority['commit']==commit and authority['tests']['quantity-oracle.mjs']['exit']==2-version
  rec.update(commit=commit,command=oid,tests=ops,registered=z['registrationSeq'][version-1],software=validation)
 else:
  check=one("select * from bot_review_receipts where report_version_id=?",h['id'])
  assert check['reviewer_id']==h['author_id']!=z['versions'][ix-1]['author_id']
  assert check['target_version_id']==proof[-1]['id'] and check['target_digest']==proof[-1]['sha256'] and check['verdict']==z['approvals'][version-1]['verdict']
  assert proof[-1]['registered']<proof[-1]['software']['seq']<z['independentReadSeq'][version-1]<z['reviewSeq'][version-1]
  rec.update(verdict=check['verdict'],review=check['id'],reviewed=check['target_version_id'])
 proof.append(rec)
db.close()
out=dict(realSignedApp=True,originalBuild=z['actualBuild'],originalManifest=m['manifestSha256'],closedDbSha=sha(f),originalWork=scope,versions=proof,realRework=True,scope='Only original author and independent review. Subsequent integration failed and is not relied upon. No new live request.')
dst=p/'software-author.json'
if dst.exists():assert rd(dst)==out
else:dump(dst,out)
print(sha(dst))
