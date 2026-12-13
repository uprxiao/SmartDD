from archive import *
import subprocess,sqlite3
n=int(sys.argv[1]);assert n in [202,222]; info=rd(r(n));d=Path(info['isolatedRoot']);e=d/'carrier-proof';data=rd(e/'owned-app-result.json');pid=data['owned']['identity']['pid'];p=Path(data['runtime'])/'userData/smartdd.db'
assert d.resolve()==d and p.resolve()==p and p.stat().st_ino==data['owned']['dataIdentity']['inode'] and pid==info['appPID'] and data['build']['asarSha256']==info['baseline']['asarSha256']
assert sha(d/'run.mjs')==info['driverSha256']
closed=not any(Path(str(p)+suffix).exists() for suffix in ['-shm','-wal','-journal'])
if n==202:assert closed and sha(p)==rd(d/'release-proofs/closed.json')['dbClosedSha256']
db=sqlite3.connect(p.as_uri()+'?mode=ro'+('&immutable=1' if closed else ''),uri=True,timeout=2);db.row_factory=sqlite3.Row;db.execute('begin')
rows=lambda sql:[dict(r) for r in db.execute(sql)]
assert db.execute('pragma quick_check').fetchone()[0]=='ok'
work,=rows('select id,work_id,state from bot_work_runs');assert work['work_id']==data['samples'][0]['workId']
turns=rows('select id,work_run_id,member_id,member_revision_id,agent_task_id,agent_run_id,agent_turn_id,state,ordinal,reason,node_key,previous_attempt_id,contract_digest from bot_execution_attempts order by rowid')
assert all(x['work_run_id']==work['id'] for x in turns)
aa={x['id']:x for x in turns}
versions=rows('select a.node_key, a.current_version_id,v.id,v.artifact_id,v.attempt_id,v.author_id,v.content_id,v.relative_path,v.digest,v.ordinal,v.source_task_id,v.source_run_id,v.source_turn_id,v.git_proof_json,v.actor_binding_id from bot_artifact_versions v join bot_artifacts a on a.id=v.artifact_id order by v.rowid')
ev=rows('select seq,id,kind,causation_id,payload_json,authority,persisted_at from bot_work_events order by seq')
assert len(ev)==len({x['seq'] for x in ev})
events=lambda k:[(x['seq'],json.loads(x['payload_json'])) for x in ev if x['kind']==k]
base=rd(e/'base-receipt.json');assert base['baseline']=='d353a346ec93ec17b223add891514c200a603efd'
project=d/'retained-project'
git=lambda *args:subprocess.check_output(['/usr/bin/git','--no-optional-locks','-C',str(project),*args],env={'PATH':'/usr/bin:/bin','GIT_CONFIG_GLOBAL':'/dev/null','GIT_CONFIG_NOSYSTEM':'1','GIT_TERMINAL_PROMPT':'0'},timeout=8)
g=lambda *args:git(*args).decode().strip()
assert g('rev-parse','HEAD')==base['baseline'] and g('rev-parse','HEAD^{tree}')==base['tree'] and g('status','--porcelain')=='' and not g('remote')
assert all(sha(project/k)==v['sha256'] for k,v in base['files'].items())
physical={}
for v in versions:
 contents,=list((p.parent/'bot-work-content').rglob(v['content_id']))
 assert contents.is_file() and not contents.is_symlink() and contents.resolve()==contents and sha(contents)==v['digest']
 assert Path(v['relative_path']).name=='v%04d.md'%v['ordinal']
 physical[v['id']]={'length':contents.stat().st_size,'mode':oct(contents.stat().st_mode&511),'sha256':sha(contents),'inode':contents.stat().st_ino}
 a=aa[v['attempt_id']]
 assert all(a['agent_'+k+'_id']==v['source_'+k+'_id'] for k in ['task','run','turn']) and a['member_id']==v['author_id'] and a['state']=='completed'
 v['git']=json.loads(v.pop('git_proof_json') or '{}')
assert len({v['inode'] for v in physical.values()})==len(versions)
authors=[v for v in versions if v['node_key']=='implement'];reviewers=[v for v in versions if v['node_key']=='review']
for v1,v2 in (authors,reviewers):
 assert v1['ordinal']==1 and v2['ordinal']==2 and v1['current_version_id']==v2['current_version_id']==v2['id']
 assert all(v1[k]==v2[k] for k in ['source_task_id','author_id','artifact_id'])
 assert all(v1[k]!=v2[k] for k in ['id','source_turn_id','attempt_id','digest','content_id','relative_path'])
 t=aa[v2['attempt_id']];assert t['reason']=='business-rework' and t['previous_attempt_id']==v1['attempt_id']
 assert t['member_revision_id']==aa[v1['attempt_id']]['member_revision_id']
assert authors[0]['author_id']!=reviewers[0]['author_id'] and authors[0]['source_task_id']!=reviewers[0]['source_task_id']
reviews=rows('select id,attempt_id,target_version_id,target_digest,reviewer_id,report_version_id,verdict,dimensions_json from bot_review_receipts order by rowid')
assert [v['verdict'] for v in reviews]==['FAIL','PASS']
reg=events('native-git-registration-done');observations=events('independent-code-review-observed');verdicts=events('independent-review-receipt')
assert len(reg)==len(verdicts)==len(observations)==2
proofs=rows("select f.seq,f.id,json_extract(f.payload_json,'$.report.digest') as report,json_extract(f.payload_json,'$.status') as status,json_extract(s.payload_json,'$.commit') as sha,json_extract(s.payload_json,'$.input.target.versionId') as version from bot_work_events f join bot_work_events s on s.id=f.causation_id where f.kind='software-verification-finished' order by f.seq")
ops=rows("select attempt_id,operation_ref,proof_digest,json_extract(proof_json,'$.observations[0].status') as status from bot_operation_evidence order by rowid")
def verifySoftware(v):
 pr,=[item for item in proofs if item['version']==v['id']]
 assert pr['status']=='pass' and pr['sha']==v['git']['commitSha'] and re.fullmatch('[0-9a-f]{64}',pr['report'])
 return pr['seq']
commits=[]; witnesses=[]; last=base['baseline']
for i,(v,w,verdict) in enumerate(zip(authors,reviewers,reviews)):
 commit=v['git']['commitSha'];assert g('show','-s','--format=%P',commit)==last
 assert reg[i][1]['candidate']==commit and reg[i][1]['before']==last and v['git']['nativeCommand']['originalOperationId']==reg[i][1]['operationRef']
 assert v['git']['workspaceId']==authors[0]['git']['workspaceId']
 assert observations[i][1]['commit']==commit and observations[i][1]['input']['target']['versionId']==v['id']
 assert verdicts[i][1]['target']['versionId']==v['id'] and verdicts[i][1]['verdict']==verdict['verdict']
 assert reg[i][0]<verifySoftware(v)<observations[i][0]<verdicts[i][0]
 assert verdict['target_digest']==v['digest'] and verdict['target_version_id']==v['id'] and verdict['reviewer_id']==w['author_id'] and verdict['report_version_id']==w['id'] and verdict['attempt_id']==w['attempt_id']
 verdict['dimensions']={x['name']:x['verdict'] for x in json.loads(verdict.pop('dimensions_json'))}
 assert set(verdict['dimensions'])=={'技术','业务'} and ('FAIL' in verdict['dimensions'].values() if i==0 else all(x=='PASS' for x in verdict['dimensions'].values()))
 checks=[x for x in ops if x['attempt_id']==v['attempt_id'] and x['operation_ref'].startswith('m14-item:')]
 assert [x['status'] for x in checks]==['fail','pass']
 m=rd(e/('check-'+['first','rework'][i])/'observed.json')
 assert m['commit']==commit and all(hashlib.sha256(git('show',commit+':'+key)).hexdigest()==digest for key,digest in m['blobs'].items())
 assert json.loads(m['tests']['quantity-oracle.mjs']['stdout'])['observed']==[[1,2],[0,2]][i] and m['tests']['validate.mjs']['stdout']=='after\n'
 witnesses.append(m)
 commits.append(commit);last=commit
assert verdicts[0][0]<reg[1][0]
paths=g('diff','--name-only',base['baseline'],last,'--').splitlines();assert sorted(paths)==['validate.mjs','value.mjs']
spaces=rows("select workspace_id,child_task_id,path,state,branch,base_commit from agent_workspaces where kind='git_worktree'")
assert len(spaces)==2
for w in spaces:
 where=Path(w.pop('path'));assert where.resolve()==where and where.is_dir() and w['state']=='ready'
 w.update(mode=oct(where.stat().st_mode&511),inode=where.stat().st_ino,head=g('rev-parse',w['branch']))
wa,=[w for w in spaces if w['workspace_id']==authors[0]['git']['workspaceId']];wi,=[w for w in spaces if w!=wa]
assert wa['head']==last and wa['inode']!=wi['inode'] and wa['base_commit']==wi['base_commit']==base['baseline']
intent=events('git-integration-intent');applied=events('git-integration-applied')
if n==202:
 assert not intent and not applied and wi['head']==base['baseline'] and wi['mode']=='0o755' and turns[-1]['state']=='failed'
 fail=rows("select t.turn_id,t.status,t.error_code,json_extract(e.payload,'$.message') as reason from agent_turns t join agent_events e on t.task_id=e.task_id and e.event_type='task.error' where t.status='failed'")
 assert len(fail)==1 and fail[0]['error_code']=='UNSUPPORTED' and fail[0]['turn_id']==turns[-1]['agent_turn_id']
else:
 i,=[v for v in versions if v['node_key']=='integrate']
 assert wi['head']==last==i['git']['commitSha'] and i['git']['workspaceId']==wi['workspace_id'] and wi['mode']=='0o700'
 assert len(intent)==len(applied)==1 and verdicts[1][0]<intent[0][0]<applied[0][0]<verifySoftware(i)
 assert intent[0][1]['operationId']==applied[0][1]['operationId'] and applied[0][1]['candidate']['commitSha']==last
 assert rd(e/'integration-observed.json')['history'].splitlines()==commits
 assert rd(e/'check-integrated/observed.json')['blobs']==witnesses[-1]['blobs']
 fail=[]
for v in versions:
 q=v['git'];v['git']={k:q.get(k) for k in ['workspaceId','commitSha','baseCommit','actualReceiptId','receiptDigest']} if q else None
receipt=dict(caseId='M17-A039',capturedAt=now(),startedAt=data['startedAt'],platform='darwin arm64',actualBuild=data['build'],rootWork=work,base=base,attempts=turns,versions=versions,physicalFiles=physical,approvals=reviews,proofs=proofs,registrationSeq=[x[0] for x in reg],reviewSeq=[x[0] for x in verdicts],independentReadSeq=[x[0] for x in observations],m14AndChecks=ops,orderedCommits=commits,paths=paths,unchangedProject=True,worktrees=spaces,gitIntegration=[x[0] for x in intent+applied],failures=fail,assertedBy=sha(Path(__file__)),home='isolated test subscription',databaseSealed=closed)
dump(e/'observed-chain.json',receipt);db.close()
print(n,work['state'],[x['mode'] for x in spaces],commits,len(physical),sha(e/'observed-chain.json'))
