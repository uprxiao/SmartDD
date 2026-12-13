from hashlib import sha256
from pathlib import Path
import json
import sqlite3
import subprocess

root = Path(__file__).resolve().parent
assert root.parent == Path('/private/tmp') and root.name == 'willyou-a005-native-W2HF5heS'
path = root/'userData/will-qualification.sqlite'
assert not any(path.with_suffix(ext).exists() for ext in ('.sqlite-wal','.sqlite-shm'))
read = lambda filename: json.loads((root/filename).read_text())
closed = read('closed-work-audit.json')
result = read('result.json')
first = read('initial-prepared/validated-resume-facts.json')
original = read('initial-prepared/closed-work-audit.json')
witness = read('review-input-witness.json')
assert closed['hostAbsent'] and closed['originalHolderAbsent'] and closed['quickCheck'] == 'ok'
assert result['closedNormally'] and path.stat().st_ino == first['sameDatabaseInode']
assert original['qualified'] and original['observed']['runs'] == [] and original['observed']['launches'] == []
assert len(closed['observed']['runs']) == len(closed['observed']['launches']) == 1
actual = closed['observed']['runs'][0]
assert actual['work_id'] == first['originalWork']['id'] and actual['current_plan_revision_id'] == first['sourcePlan']['id']
assert actual['current_plan_digest'] == first['sourcePlan']['plan_digest']
assert actual['state'] == 'running' and actual['ended_at'] is None
assert closed['observed']['launches'][0]['state'] == 'accepted'
assert sorted((x['node_key'],x['state']) for x in closed['observed']['attempts']) == [('assessment','completed'),('independent-review','failed')]
assert len(closed['observed']['qualification']) == len(original['observed']['qualification']) == 1
assert closed['observed']['qualification'][0] == original['observed']['qualification'][0]

db = sqlite3.connect(path.as_uri()+'?immutable=1',uri=True)
db.row_factory = sqlite3.Row
def rows(sql,*args):
    return [dict(row) for row in db.execute(sql,args)]

planned=rows('SELECT document_json FROM bot_plan_revisions WHERE id=? AND state=?',actual['current_plan_revision_id'],'sealed')
assert len(planned)==1
doc=json.loads(planned[0]['document_json'])
tasks={}
for entry in doc['entries']:
    if entry['kind']=='task':tasks[entry['id']]=entry
    else:tasks.update({entry['id']+'/'+item['id']:item for item in entry['tickets']})
assert len(tasks)==2
author_key,author_plan=next((k,t) for k,t in tasks.items() if t['roleKey']=='assessment-author')
reviewer_key,reviewer_plan=next((k,t) for k,t in tasks.items() if t['roleKey']=='independent-reviewer')
selected={k['capabilityId']:k for k in author_plan['methods']}
assert len(selected)==2 and set(selected)==set(witness['selectedMethodIds'])
assert not reviewer_plan['methods'] and witness['unselectedMethodId'] not in selected
pkgs={item['id']:item for item in witness['packageFacts']}
assert {pkgs[i]['key'] for i in selected}=={'code-review','principle-prove-it-works'}
assert pkgs[witness['unselectedMethodId']]['key']=='diagnosing-bugs'
resources={}
for method_id, cfg in selected.items():
    pkg=pkgs[method_id]
    assert pkg['digest']==cfg['packageDigest'] and cfg['reason'].strip()
    for fname in ('SKILL.md','CHECKS.md'):
        resources[f'method:{method_id}:{pkg["digest"]}:{fname}']=pkg['files'][fname]
assert len(resources)==4
versions=rows('''SELECT a.node_key,v.id,v.ordinal,v.content_id,v.author_id,v.source_task_id,v.source_run_id,v.source_turn_id,v.attempt_id,v.digest,v.git_proof_json
    FROM bot_artifacts a JOIN bot_artifact_versions v ON v.id=a.current_version_id WHERE a.work_run_id=?''',actual['id'])
assert len(versions)==2 and len({x['source_task_id'] for x in versions})==2
author=next(x for x in versions if x['node_key']==author_key); reviewer=next(x for x in versions if x['node_key']==reviewer_key)
assert author['author_id']==author_plan['ownerInstanceId'] and reviewer['author_id']==reviewer_plan['ownerInstanceId']
assert all(v['ordinal']==1 and v['git_proof_json'] is None for v in versions)
carrier=rows('SELECT native_turn_id,status FROM agent_turns WHERE task_id=? AND run_id=? AND turn_id=?',
    author['source_task_id'],author['source_run_id'],author['source_turn_id'])
assert len(carrier)==1 and carrier[0]['native_turn_id'] and carrier[0]['status']=='completed'
scoped_reads=[r for r in witness['methodReads'] if r['taskId']==author['source_task_id']]
assert scoped_reads and all(r['memberId']==author['author_id'] and r['runId']==author['source_run_id'] and r['turnId']==author['source_turn_id'] for r in scoped_reads)
assert len({r['bindingId'] for r in scoped_reads})==1
assert all(any(r['ref']==ref and r['digest']==digest for r in scoped_reads) for ref,digest in resources.items())
assert all(r['methodId'] in selected for r in scoped_reads)
contexts=[c for c in witness['methodDispatches'] if c['taskId']==author['source_task_id']]
assert contexts
for ctx in contexts:
    assert ctx['runId']==author['source_run_id'] and ctx['turnId']==author['source_turn_id']
    assert {i['ref']:i['digest'] for i in ctx['refs'] if i['required']}==resources
    assert all(i['ref'].split(':')[1] in selected for i in ctx['refs'])
assert not any(x['methodId']==witness['unselectedMethodId'] for x in witness['methodReads'])

def content(v):
    objects=list((root/'userData/bot-work-content/objects').glob('*/'+v['content_id']))
    assert len(objects)==1 and objects[0].is_file() and not objects[0].is_symlink()
    data=objects[0].read_bytes()
    assert sha256(data).hexdigest()==v['digest']
    return data

author_bytes=content(author)
reviewer_bytes=content(reviewer)
body=author_bytes.decode('utf8')
assert all(x in body for x in ('sample.ts:2','n + 2','静态推导','宿主实际验证','不作“实测”'))
assert all(pkg['key'] in body and pkg['digest'] in body for pkg in (pkgs[i] for i in selected))
assert '未运行任何代码' in body
review_carrier=rows("SELECT task_id,run_id,turn_id,native_turn_id,status,error_code FROM agent_turns WHERE task_id=? AND run_id=? AND turn_id=?",
    reviewer['source_task_id'],reviewer['source_run_id'],reviewer['source_turn_id'])
assert len(review_carrier)==1 and review_carrier[0]['status']=='failed'
assert review_carrier[0]['native_turn_id'] and review_carrier[0]['native_turn_id']!=carrier[0]['native_turn_id']
messages=rows("SELECT payload_ref FROM agent_items WHERE turn_id=? AND type='error' ORDER BY ordinal",reviewer['source_turn_id'])
errors=[json.loads(x['payload_ref'])['message'] for x in messages]
assert errors and all('API Error: 400' in msg and 'ValidationException: Malformed input request' in msg for msg in errors)
assert not rows("SELECT id FROM bot_review_receipts WHERE work_run_id=?",actual['id'])
events=rows("SELECT id,kind,causation_id,authority,payload_json FROM bot_work_events WHERE work_run_id=? ORDER BY seq",actual['id'])
for e in events:e['payload']=json.loads(e.pop('payload_json'))
assert not any(e['kind'] in ('work-delivery-requested','work-delivery-verified') for e in events)
launch=[e for e in events if e['kind']=='private-document-launch-authority']
assert len(launch)==1 and launch[0]['authority']=='host'
validations=[e for e in events if e['kind']=='document-validation-executed' and e['payload']['source']['taskId']==reviewer['source_task_id']]
assert len(validations)==2
registrations=[e for e in events if e['kind']=='actual-evidence-registered' and e['payload']['attemptId']==reviewer['attempt_id']]
assert len(registrations)==1
failed_gate=[e for e in events if e['kind']=='node-gate-observed' and e['payload']['attemptId']==reviewer['attempt_id'] and e['payload']['status']=='FAIL']
assert len(failed_gate)==1 and failed_gate[0]['authority']=='host'
repo=root/'a078-registered-project'
env={'PATH':'/usr/bin:/bin','HOME':str(root/'home'),'GIT_OPTIONAL_LOCKS':'0','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','GIT_TERMINAL_PROMPT':'0'}
def git(*args):
    return subprocess.check_output(['/usr/bin/git','-C',repo,*args],env=env,text=True).strip()
assert git('status','--porcelain=v1')=='' and git('rev-list','--count','HEAD')=='1'
assert git('for-each-ref','--format=%(refname)')=='refs/heads/main'
assert sha256((repo/'sample.ts').read_bytes()).hexdigest()==witness['sourceDigest']
assert all(r['digest']==witness['sourceDigest'] for r in witness['sourceReads'])
original_source=launch[0]['payload']
out=root/'independent-two-methods'
out.mkdir(mode=0o700,exist_ok=True)
(out/'author-V1.md').write_bytes(author_bytes)
(out/'review-V1.md').write_bytes(reviewer_bytes)
facts={
    'sameDatabaseInode':path.stat().st_ino,'samePreparationAndQualification':True,
    'workRun':actual,'nativeTurn':carrier[0]['native_turn_id'],
    'authorAndReviewArtifacts':versions,'oneTaskForBothMethods':author['source_task_id'],
    'exactFourNativeHostReads':resources,'sameAuthorNativeHostTurn':author['source_turn_id'],
    'thirdConditionalMethodExcluded':witness['unselectedMethodId'],
    'scopedCurrentContextCount':len(contexts),'authorBodyDistinguishesStaticInferenceAndHostEvidence':True,
    'reviewNativeTerminal':review_carrier[0],'providerErrors':errors, 'reviewValidations':validations,
    'reviewRegisteredOperations':registrations,'failedReviewGate':failed_gate[0],
    'structuredReviewCount':0,'deliveryCount':0,
    'source':{'head':git('rev-parse','HEAD'),'primaryDigest':witness['sourceDigest'],'gitWorktreeStatus':'clean','declaredLaunchAuthority':original_source},
    'originalObserver':{'exit':closed['hostExit'],'setupFailure':result.get('setupFailure')},
}
(out/'business.json').write_text(json.dumps(facts,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({k:facts[k] for k in ['oneTaskForBothMethods','sameAuthorNativeHostTurn','thirdConditionalMethodExcluded','scopedCurrentContextCount']},ensure_ascii=False))
