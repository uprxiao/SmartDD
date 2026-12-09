from pathlib import Path
import sqlite3, json, hashlib, collections, re, subprocess, os, stat
D=Path('/private/tmp/willyou-dev36a-project-audit-cVyknf'); A=D/'actual'; data=A/'isolated-app-data'; db=data/'smartdd.db'
assert A.resolve()==A and data.resolve()==data and db.resolve()==db and A.is_dir() and db.is_file()
assert (D/'exit.code').is_file(), 'Only read the finished exact original test'
result=json.loads((A/'result.json').read_text()); fixture=result.get('fixtureIdentity') or {}; confirmed=result.get('confirmedRequirement') or {}; work=confirmed.get('workId'); project=fixture.get('projectId'); run=(result.get('currentWorkObservation') or {}).get('run') or []
sha=lambda b:hashlib.sha256(b).hexdigest(); canonical=lambda x:sha(json.dumps(x,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode())
out={'schema':1,'originalDriverSHA256':sha((D/'original-driver.mjs').read_bytes()),'actualDriverSHA256':sha((D/'driver.mjs').read_bytes()),'resultSHA256':sha((A/'result.json').read_bytes()),'actualExitCode':int((D/'exit.code').read_text()),'sourceProof':result['sourceProof'],'fixtureIdentity':fixture,'confirmedRequirement':confirmed,'originalQualificationRequestId':result.get('originalQualificationRequestId'),'exactCandidate':result.get('exactCandidate'),'originalPreflight':result.get('originalPreflight'),'actualProjectGrant':result.get('actualProjectGrant'),'actualStepStates':[{k:x.get(k) for k in ['id','state','message']} for x in result['steps']],'fatal':result.get('fatal'),'cleanupError':result.get('cleanupError'),'exits':result['exits'],'actualSourceReadExpected':result['projectFixture']}
bridge=result['externalSyntheticBridge'];out['traffic']={'endpoint':bridge['endpoint'],'fixture':bridge['fixture'],'counts':[{'stage':str(k[0]),'status':k[1],'actualRequests':v} for k,v in collections.Counter((x['stage'],x['status']) for x in bridge['traffic']).items()],'complete':sum(bool((t.get('response') or {}).get('complete') and (t.get('response') or {}).get('pipelineFinished')) for t in bridge['traffic']),'completeSSE200':sum(t['status']==200 and bool((t.get('response') or {}).get('complete') and (t.get('response') or {}).get('messageStop') and not (t.get('response') or {}).get('sseError') and (t.get('response') or {}).get('pipelineFinished')) for t in bridge['traffic']),'allRequestDigests':len([t for t in bridge['traffic'] if t.get('requestSHA256')]),'rejects':result['rejects'],'noRawCredentialExport':True}
# Exact original private DB only; no credential tables, no native raw logs, no write/backup.
with sqlite3.connect('file:'+str(db)+'?mode=ro',uri=True,timeout=3) as con:
 con.row_factory=sqlite3.Row
 def q(s,p=()): return [dict(r) for r in con.execute(s,p)]
 out['qualification']=q('SELECT request_id,state,stage,profile_id,model,effort,evidence_digest FROM bot_native_profile_probes WHERE request_id=?',(result.get('originalQualificationRequestId'),))
 out['work']=q('SELECT id,project_id,team_id,state,current_revision_id,confirmation_id,directory_id FROM bot_works WHERE id=?',(work,)) if work else []
 out['runs']=q('SELECT id,state,snapshot_id,current_plan_revision_id,version,ended_at FROM bot_work_runs WHERE work_id=?',(work,)) if work else []
 out['actors']=q('SELECT id,task_id,instance_id,instance_revision_id,phase,work_run_id,node_key,state FROM bot_work_actor_bindings WHERE work_id=? ORDER BY rowid',(work,)) if work else []
 out['turns']=q('SELECT a.node_key,a.instance_id,t.task_id,t.turn_id,t.run_id,t.native_turn_id,t.status,t.error_code,t.started_at,t.ended_at,t.source_kind FROM agent_turns t JOIN bot_work_actor_bindings a ON a.task_id=t.task_id WHERE a.work_id=? ORDER BY t.rowid',(work,)) if work else []
 out['attempts']=q('SELECT id,work_run_id,node_key,member_id,source_task_id,agent_task_id,agent_run_id,agent_turn_id,delegation_id,agent_attempt_id,state,settled_at,contract_digest,input_digest FROM bot_execution_attempts WHERE work_id=? ORDER BY rowid',(work,)) if work else []
 out['admissions']=q('SELECT id,state,reason,member_id,task_id,turn_id,run_id,resource_proof_digest,drain_proof_digest FROM bot_admissions WHERE work_id=? ORDER BY rowid',(work,)) if work else []
 out['budget']=q('SELECT id,state,task_id,turn_id,attempt_id,issued_at,settled_at FROM bot_budget_operations WHERE work_id=? ORDER BY rowid',(work,)) if work else []
 out['processes']=q('SELECT DISTINCT p.run_id,p.kind,p.state,p.pid,p.process_started_at,p.ended_at FROM capability_run_processes p JOIN agent_turns t ON t.run_id=p.run_id JOIN bot_work_actor_bindings a ON a.task_id=t.task_id WHERE a.work_id=?',(work,)) if work else []
 out['paths']=q('SELECT t.id,t.cwd,t.dir_id,a.node_key FROM tasks t JOIN bot_work_actor_bindings a ON a.task_id=t.id WHERE a.work_id=?',(work,)) if work else []
 for row in out['paths']:
  cwd=Path(row['cwd']); expected=data/('bot-private-leads' if row['node_key'] is None else 'bot-private-attempts');row['privatePhysical']=cwd.exists() and cwd.resolve()==cwd and expected in cwd.parents and cwd.stat().st_mode&0o077==0
 out['context']=q('''SELECT a.node_key,e.task_id,e.seq,
 json_extract(e.payload,'$.receiptId') receiptId,json_extract(e.payload,'$.contextReceiptId') contextReceiptId,
 json_extract(e.payload,'$.source') source,json_extract(e.payload,'$.action') action,
 json_extract(e.payload,'$.turnId') turnId,json_extract(e.payload,'$.nativeSessionId') nativeSessionId,json_extract(e.payload,'$.nativeTurnId') nativeTurnId,json_extract(e.payload,'$.generation') generation,
 json_extract(e.payload,'$.inputRef') inputRef,json_extract(e.payload,'$.inputDigest') inputDigest,json_extract(e.payload,'$.complete') complete,json_extract(e.payload,'$.mode') mode,
 json_extract(e.payload,'$.bytes') bytes,json_extract(e.payload,'$.totalBytes') totalBytes,json_extract(e.payload,'$.deliveredBytes') deliveredBytes,json_extract(e.payload,'$.priorActualReadReceiptId') priorActualReadReceiptId
 FROM agent_events e JOIN bot_work_actor_bindings a ON a.task_id=e.task_id WHERE a.work_id=? AND e.event_type='managed_context.receipt' ORDER BY e.task_id,e.seq''',(work,)) if work else []
 out['artifactVersions']=q('''SELECT v.id,v.author_id,v.source_task_id,v.source_run_id,v.source_turn_id,v.attempt_id,v.digest,v.content_id,v.content_ref_json,v.template_json,v.git_proof_json,a.node_key,a.output_key,a.current_version_id FROM bot_artifact_versions v JOIN bot_artifacts a ON a.id=v.artifact_id JOIN bot_work_runs r ON r.id=a.work_run_id WHERE r.work_id=? ORDER BY v.rowid''',(work,)) if work else []
 if work and project:
  owner=canonical({'kind':'work','id':work,'projectId':project}); objectRoot=data/'bot-work-content'/'objects'/owner
  for v in out['artifactVersions']:
   meta=json.loads(v.pop('content_ref_json')); ref=objectRoot/meta['id'];assert ref.resolve()==ref and objectRoot in ref.parents and ref.is_file();bytes_=ref.read_bytes(); v['actualContent']={'bytes':len(bytes_),'sha256':sha(bytes_),'originalMatches':meta['digest']==v['digest']==sha(bytes_) and len(bytes_)==meta['bytes']}; text=bytes_.decode('utf-8'); template=json.loads(v.pop('template_json')); v['template']=template;v['gitProofNone']=json.loads(v.pop('git_proof_json')) is None if v.get('git_proof_json') else True
   title='成果及准确引用' if template['kind']=='generic' else '精确目标及规则';parts=re.split(r'^## (.+)$',text,flags=re.M);sections={parts[i]:parts[i+1].strip() for i in range(1,len(parts),2)};literal='库存差额：-3 件' if template['kind']=='generic' else '合成库存核对卡原版本';v['exactSection']={'title':title,'exactEquals':sections.get(title)==literal,'actual':sections.get(title),'expected':literal}
 out['evidence']=q('''SELECT e.id,e.attempt_id,e.origin_task_id,e.origin_run_id,e.origin_turn_id,e.original_operation_id,e.proof_digest,e.proof_json FROM bot_operation_evidence e JOIN bot_work_runs r ON r.id=e.work_run_id WHERE r.work_id=? ORDER BY e.rowid''',(work,)) if work else []
 for x in out['evidence']:
  proof=json.loads(x.pop('proof_json'));x['proofDigestMatches']=canonical(proof)==x['proof_digest'];x['observations']=proof.get('observations')
 out['reviews']=q('''SELECT e.id,e.attempt_id,e.reviewer_id,e.target_version_id,e.report_version_id,e.verdict,e.dimensions_json FROM bot_review_receipts e JOIN bot_work_runs r ON r.id=e.work_run_id WHERE r.work_id=? ORDER BY e.rowid''',(work,)) if work else []
 for x in out['reviews']:x['dimensions']=json.loads(x.pop('dimensions_json'))
# Read-only local synthetic project identity and worktree. No user project.
proj=A/'synthetic-project';assert proj.resolve()==proj and (proj/'inventory.txt').is_file()
env={'PATH':'/usr/bin:/bin','HOME':str(A),'GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','GIT_OPTIONAL_LOCKS':'0','GIT_NO_LAZY_FETCH':'1','GIT_TERMINAL_PROMPT':'0','GIT_NO_REPLACE_OBJECTS':'1'}
def git(*args): return subprocess.check_output(['/usr/bin/git','-c','core.hooksPath=/dev/null','-C',str(proj),*args],env=env,timeout=10).decode().strip()
out['projectAfter']={'commit':git('rev-parse','HEAD'),'blob':git('rev-parse','HEAD:inventory.txt'),'dirtyDigest':sha((proj/'inventory.txt').read_bytes()),'unapprovedMarkerDigest':sha((proj/'unrelated-private-marker.txt').read_bytes()),'projectStatus':git('status','--porcelain=v1','--untracked-files=all'),'gitDiffDigest':sha(git('diff','--no-ext-diff','--no-textconv','--','inventory.txt').encode())}
out['projectAfter']['allMatchOriginal']=all(out['projectAfter'][k]==result['projectFixture'][k] for k in out['projectAfter'])
# Exact source ref and real same-task/turn digest/bytes checks, as observed, not generalized ACL claims.
out['sourceReadProofs']=[]
if out.get('actualProjectGrant'):
 grant=out['actualProjectGrant']['readGrant'];turnKeys={(t['task_id'],t['turn_id']) for t in out['turns']}
 for f in grant['files']:
  ref='project-source:'+canonical({'commit':grant['commit'],**f});matches=[{k:c[k] for k in ['task_id','turnId','receiptId','seq','mode','bytes','totalBytes','complete','source','generation']} for c in out['context'] if c['node_key']==f['nodeKey'] and c['inputRef']==ref and c['inputDigest']==f['digest'] and c['source']=='input-read' and c['complete']==1 and c['totalBytes']==f['bytes'] and (c['task_id'],c['turnId']) in turnKeys]
  out['sourceReadProofs'].append({'nodeKey':f['nodeKey'],'ref':ref,'commit':grant['commit'],'file':f,'actualFullReadReceipts':matches})
out['ordinaryAuthorityScope']='Synthetic legitimate project-source committed text via actual host current gate plus private docs; no claim of raw Native filesystem/commands or unrelated denial tests'
(D/'final-review.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'work':out['work'],'runs':out['runs'],'attempts':[(x['node_key'],x['state']) for x in out['attempts']],'budget':dict(collections.Counter(x['state'] for x in out['budget'])),'sources':[(s['nodeKey'],len(s['actualFullReadReceipts'])) for s in out['sourceReadProofs']],'artifacts':[(x['node_key'],x['exactSection']['exactEquals']) for x in out['artifactVersions']],'reviews':[(r['verdict'],r['target_version_id']) for r in out['reviews']],'projectUnchanged':out['projectAfter']['allMatchOriginal'],'actualSteps':out['actualStepStates']},ensure_ascii=False))
