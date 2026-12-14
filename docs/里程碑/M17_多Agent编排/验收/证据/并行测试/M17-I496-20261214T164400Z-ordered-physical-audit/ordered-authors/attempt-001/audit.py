from datetime import datetime
from hashlib import sha256
from pathlib import Path
from urllib.parse import quote
import json
import os
import subprocess

lab = Path(__file__).resolve().parent
lab_parent = Path('/private/tmp')
assert lab.parent == lab_parent
root = lab_parent / 'willyou-ordered-author-followup.0ffssikx'
seed = root / 'formal-project'
evidence = root / 'evidence'
database = root / 'closed-checkpoint-copy' / 'smartdd.db'
archive = Path('/Users/hx/hx/hxWork/SmartDD/docs/里程碑/M17_多Agent编排/验收/证据/并行测试')
fix = lab_parent / 'willyou-r496-queued-writer.y9sh_hg1'
old_package = lab_parent / 'willyou-r495-dispatch-receipt.av20a5ub'
run = '1d1b28f3-34a9-466d-afeb-cd0a2f204e38'
work = '0bc13019-dd28-4c96-b439-8394e6b596b2'
utc = datetime.fromisoformat
h = lambda blob: sha256(blob).hexdigest()
load = lambda file: json.loads(file.read_bytes())
hash_file = lambda file:h(file.read_bytes())
sqlenv = {'PATH':'/usr/bin:/bin'}
git_env = dict(sqlenv, HOME=str(lab), TMPDIR=str(lab), GIT_CONFIG_NOSYSTEM='1',
               GIT_CONFIG_GLOBAL='/dev/null', GIT_OPTIONAL_LOCKS='0', GIT_NO_LAZY_FETCH='1',
               GIT_ALLOW_PROTOCOL='', GIT_NO_REPLACE_OBJECTS='1')
def sql(statement):
    out = subprocess.check_output(['/usr/bin/sqlite3','-readonly','-json','-cmd','PRAGMA query_only=ON',
                                  'file:'+quote(str(database),safe='/')+'?mode=ro&immutable=1',statement],
                                  env=sqlenv,timeout=6)
    return json.loads(out or '[]')
def git(folder,*args):
    assert folder.resolve() == folder and folder.is_dir()
    return subprocess.check_output(['/Applications/Xcode.app/Contents/Developer/usr/bin/git','--no-optional-locks','-c','core.hooksPath=/dev/null','-C',str(folder),*args],
                                   env=git_env,timeout=6)
def git_text(folder,*args):
    return git(folder,*args).decode().strip()
def physical(path):
    stat = Path(path).stat()
    return [str(stat.st_dev),str(stat.st_ino)]
def db_mark():
    return {f.name:hash_file(f) for f in [database,Path(str(database)+'-wal'),Path(str(database)+'-shm')]}
def repo_mark():
    return {'oldMain':git_text(seed,'rev-parse','HEAD'),'indexSha256':hash_file(seed/'.git/index'),
            'status':git_text(seed,'status','--porcelain=v1','-uall'),
            'files':{p:hash_file(seed/p) for p in ('state.mjs','verify.mjs','user-notes.txt','untracked-user.txt')}}

before = db_mark()
custody=load(root/'closed-with-wal-data-custody.json')
for f in ('smartdd.db','smartdd.db-wal'):
    assert before[f] == custody['files'][f]['sha256']
previous = repo_mark()
a = {r['node_key']:r for r in sql(f"""SELECT a.node_key,a.id,a.member_id,a.agent_task_id,a.agent_turn_id,a.agent_run_id,a.state,
 t.status,t.started_at,t.ended_at,t.native_turn_id IS NOT NULL AS native_confirmed,r.driver_id,r.ended_at AS run_ended,
 w.path,w.branch,w.base_commit,w.workspace_id,v.id AS candidate_version,v.digest AS candidate_digest,
 json_extract(v.git_proof_json,'$.commitSha') AS commit_id,json_extract(v.git_proof_json,'$.baseCommit') AS candidate_base
 FROM bot_execution_attempts a LEFT JOIN agent_turns t ON a.agent_turn_id=t.turn_id
 LEFT JOIN capability_runs r ON r.run_id=a.agent_run_id LEFT JOIN agent_workspaces w ON w.child_task_id=a.agent_task_id
 LEFT JOIN bot_artifact_versions v ON v.attempt_id=a.id AND v.git_proof_json IS NOT NULL
 WHERE a.work_run_id='{run}' AND a.work_id='{work}' ORDER by a.created_at""")}
assert list(a)==['first','review-first','integrate-first','review-integrate-first','second']
assert len({item['member_id'] for item in a.values()})==5
assert all(item['native_confirmed']==1 and item['status']=='completed' for item in a.values())
assert {item['driver_id'] for item in a.values()}=={'codex-app-server'}
first=a['first']; integ=a['integrate-first']; second=a['second']
old='ea6418c9d3f1718b47cb732907869d358fe74e3b'
base='7a879351768707de0fba529e28a87b4c71d484ca'
later='2f45eff583675f28afd83a954b76cf67b0fea0c5'
assert (first['commit_id'],integ['commit_id'],second['base_commit'],second['commit_id'],second['candidate_base'])==(base,base,base,later,base)
assert first['candidate_base']==integ['candidate_base']==old==previous['oldMain']
decl=load(evidence/'actual-ordered-plan-before-confirming.json')
rows={x['id']:x for x in decl['plan']['entries'] if x.get('id')}
assert len(rows)==8 and decl['workId']==work
for node in ('first','second'):
    assert [row['path'] for row in rows[node]['access']['paths'] if row['operation']=='write']==['state.mjs']
assert [d['itemId'] for d in rows['second']['dependsOn']]==['integrate-first','review-integrate-first']
accept=sql(f"SELECT seq, kind, authority FROM bot_work_events WHERE work_run_id='{run}' AND seq IN (15,21,22) ORDER BY seq")
assert [(r['seq'],r['kind'],r['authority']) for r in accept]==[(15,'plan-sealed','host'),(21,'launch-accepted','host'),(22,'launch-activation-authorized','host')]
assert load(evidence/'exact-ordered-work-accept-before-input.json')['workId']==work
all_git=[]
for node, row in [('first', first),('integrate-first',integ),('second',second)]:
    checkout=Path(row['path'])
    assert str(checkout).startswith('/private/tmp/willyou-codex-file-enrollment.dHHBjUuu/runtime/home/.willyou/worktrees/i362-eaf077/')
    assert git_text(checkout,'rev-parse','--path-format=absolute','--git-common-dir')==str(seed/'.git')
    assert git_text(checkout,'symbolic-ref','--short','HEAD')==row['branch']
    assert git_text(checkout,'rev-parse','HEAD')==row['commit_id']
    assert git_text(checkout,'rev-parse','HEAD^')==row['candidate_base']
    assert git_text(checkout,'diff-tree','--no-commit-id','--name-only','-r',row['candidate_base'],row['commit_id'])=='state.mjs'
    assert git_text(checkout,'status','--porcelain=v1','-uall')==''
    all_git.append({'node':node,'workspaceId':row['workspace_id'],'head':row['commit_id'],
                    'parent':row['candidate_base'],'changedPaths':['state.mjs'],'checkoutIdentity':physical(checkout)})
reviews=sql(f"""SELECT rr.id,a.node_key,rr.reviewer_id,rr.verdict,rr.dimensions_json,rr.created_at,
 target.author_id AS target_author,rr.target_version_id,rr.target_digest,target.digest AS target_current,
 rv.id AS report_id,rv.digest AS report_digest,rv.author_id AS report_author
 FROM bot_review_receipts rr JOIN bot_execution_attempts a ON a.id=rr.attempt_id
 JOIN bot_artifact_versions target ON target.id=rr.target_version_id
 JOIN bot_artifact_versions rv ON rv.id=rr.report_version_id
 WHERE rr.work_run_id='{run}' ORDER BY rr.created_at""")
assert len(reviews)==2
for review,target,node in zip(reviews,(first,integ),('review-first','review-integrate-first')):
    assert review['node_key']==node
    assert review['target_version_id']==target['candidate_version']
    assert review['target_digest']==review['target_current']==target['candidate_digest']
    assert review['reviewer_id']==review['report_author']==a[node]['member_id']!=review['target_author']
    assert review['verdict']=='PASS'
    assert [(d['name'],d['verdict']) for d in json.loads(review.pop('dimensions_json'))]==[('technical','PASS'),('business','PASS')]
    review['dimensions']={'technical':'PASS','business':'PASS'}
events = {e['seq']:e for e in sql(f"""SELECT seq,id,kind,authority,persisted_at,payload_json FROM bot_work_events
 WHERE work_run_id='{run}' AND seq IN (71,101,126,127,161,175,176,183,184,185,186,188) ORDER BY seq""")}
assert list(events)==[71,101,126,127,161,175,176,183,184,185,186,188]
assert all(x['authority']=='host' for x in events.values())
assert events[101]['kind']==events[161]['kind']=='independent-review-receipt'
assert events[127]['kind']=='git-integration-applied'
effect=json.loads(events[127]['payload_json'])['observation']
assert (effect['before'],effect['after'])==(old,base)
assert physical(effect['checkout']['path'])==[effect['checkout']['device'],effect['checkout']['inode']]
assert physical(effect['common']['path'])==[effect['common']['device'],effect['common']['inode']]
requestBase=json.loads(events[176]['payload_json'])['gitBase']
assert (requestBase['commitSha'],requestBase['integration']['registeredHead'],requestBase['integration']['versionId'])==(base,old,integ['candidate_version'])
prepare=json.loads(events[183]['payload_json'])
assert (prepare['sourceHead'],prepare['workspaceId'],prepare['taskId'])==(base,second['workspace_id'],second['agent_task_id'])
issue=json.loads(events[188]['payload_json'])
assert issue=={'actualRunId':second['agent_run_id'],'actualTurnId':second['agent_turn_id']}
assert events[188]['persisted_at']/1000<utc(second['started_at']).timestamp()
historical_file=evidence/'a037-physical-20261213001457411.json'
scene=load(historical_file)
second_historical=next(x for x in scene['observed'] if x['node']=='second')
assert utc(scene['recordedAt'])<utc(second['started_at'])
assert scene['watermark']<183 and second_historical['status']==''
assert scene['primary']['head']==old and scene['primary']['indexSha256']==previous['indexSha256']
assert second_historical['currentHead']==second_historical['base']==base
assert second_historical['workspace']==second['workspace_id']
assert [second_historical['checkout'][k] for k in ('device','inode')]==all_git[-1]['checkoutIdentity']
def git_blob(commit):return h(git(seed,'show',commit+':state.mjs'))
assert second_historical['diskSha256']==git_blob(base)!=git_blob(old)
assert git_blob(later)!=git_blob(base)
assert b'ordered: false, preserved: false' in git(seed,'show',old+':state.mjs')
assert b'ordered: true, preserved: false' in git(seed,'show',base+':state.mjs')
assert b'ordered: true, preserved: true' in git(seed,'show',later+':state.mjs')
gate_1=load(evidence/'ordered-old-head-no-early-dispatch.json')
gate_2=load(evidence/'exact-first-release-awaits-independent-B2-before-dependent-issue.json')
assert gate_1['next'] is None and gate_1['pending']['state']=='pending' and gate_1['primary']['head']==old
assert gate_2['claimed'] is None and gate_2['firstRelease']['git']['commitSha']==base
inputs=sql(f"""SELECT json_extract(e.value,'$.artifact.versionId') AS version_id,json_extract(e.value,'$.artifact.digest') AS digest
 FROM bot_execution_attempts a,json_each(a.inputs_json) AS e WHERE a.id='{second['id']}' AND json_extract(e.value,'$.kind')='artifact' """)
assert inputs==[{'version_id':integ['candidate_version'],'digest':integ['candidate_digest']},
                {'version_id':reviews[1]['report_id'],'digest':reviews[1]['report_digest']}]
close=sql(f"""SELECT a.state AS admission_state,a.released_at,
 (SELECT count(*) FROM bot_work_events e WHERE e.work_run_id=a.work_run_id AND
 e.causation_id='{second['id']}' AND e.kind='native-git-author-worker-closed') AS matching_worker_close
 FROM bot_admissions a WHERE a.work_run_id='{run}' AND a.turn_id='{second['agent_turn_id']}'""")
assert close==[{'admission_state':'claimed','released_at':None,'matching_worker_close':0}]
assert second['run_ended'] is None
old_gate_path=archive/'M17-IS82-20261210T125151Z-git-successor-start/复验原生启动.json'
control=load(old_gate_path)
assert control['completesNativeStart'] and control['nativeFacts']['staleCandidateRejection']=='Error: 实际提交、基准、工作副本分支或干净状态不符'
p=archive/'M17-UI329-20261212T211928Z-replay-refusals-yvr9ug2z/A75-Originals/attempt-001/result.json'
refs=load(p)['verifiedOriginals']
assert len(refs)==2
for ref in refs:
    assert hash_file(Path(ref['path']))==ref['sha256'] and set(ref['noChild'].values())=={0}
assert [x['actualRejection'] for x in refs]==['write-overlap','schema-invalid']
source_paths=('core/bots/m14-git-input-authority.ts','core/bots/native-git-registration.ts','core/bots/attempt-service.ts',
  'core/bots/plan-service.ts','core/bots/m14-resource-authority.ts','core/bots/admission-service.ts',
  'core/bots/quality-service.ts','core/bots/work-runtime.ts','core/agent/git-workspaces.ts','core/agent/managed-work-boundary.ts',
  'core/bots/mac-codex-author-worker.ts')
pins={}
for name in source_paths:
    p=Path('src/main')/name
    x=hash_file(old_package/'frozen'/p);y=hash_file(fix/'frozen'/p)
    assert (x!=y)==(p.name=='m14-resource-authority.ts'), name
    pins[str(p)]={'r495':x,'r496':y,'same':x==y}
assert hash_file(fix/'package-verification.json')=='e265054c2659416f3a5086cde03a6155181f57d00147b7e2c93978ecba0c49c4'
assert before==db_mark() and previous==repo_mark()
result={'schema':1,'cases':['M17-A021','M17-A038'],'r496Manifest':hash_file(fix/'package-verification.json'),
 'originalA77':{'workId':work,'runId':run,'registeredMain':old,'sameFile':'state.mjs','nativeDriver':'codex-app-server',
   'localGit':all_git,'reviews':reviews,'actualOrderedPlanAndAcceptance':accept,'hostEventSequence':[{'seq':s,'kind':e['kind'],'atMs':e['persisted_at']} for s,e in events.items()],
   'secondBeforeNative':{'capturedAt':scene['recordedAt'],'watermark':scene['watermark'],'headAndBase':base,
     'diskBlobSha256':second_historical['diskSha256'],'evidenceSha256':hash_file(historical_file),'nativeStartedAt':second['started_at'],
     'artifactRefs':inputs,'registeredHeadDistinguished':True}, 'verifiedBeforeB2NoClaim':True,'secondClose':close[0],
   'secondNativeRunEnd':second['run_ended'],'downstreamReviewAndIntegrationAttempts':0},
 'a021OriginalTwoRefusals':[{k:v for k,v in x.items() if k!='path'} for x in refs],
 'a038OldResultControlledOnly':{'receiptSha256':hash_file(old_gate_path),'oldCandidateResult':control['nativeFacts']['staleCandidateRejection'],
    'formalF2SameWorkReceipt':False},
 'sourceComparison':pins,'formalPassDelta':0}
cleanup={'schema':1,'databaseMainWalShmUnchangedDuringAudit':before,'originalRepoUnchangedDuringAudit':previous,
         'originalDbAndWalMatchArchiveAtClosure':True,'shmCurrentHashIsComparisonBaselineOnly':True,
         'appOpened':False,'externalCall':False,'dockerTouched':False,'modelStarted':False,'credentialsAccessed':False}
for name,value in [('result.json',result),('cleanup.json',cleanup)]:
    (lab/name).write_text(json.dumps(value,indent=2,ensure_ascii=False)+'\n')
print(f'{lab} original ordered Git/SQLite scenario verified')
