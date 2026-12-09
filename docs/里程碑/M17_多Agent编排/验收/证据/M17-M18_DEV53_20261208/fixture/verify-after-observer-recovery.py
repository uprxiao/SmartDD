# Independent immutable post-close verification for the one exact App run.
# Never start a process except read-only ps/lsof; never mutate business state.
from pathlib import Path
import hashlib,json,os,re,sqlite3,subprocess,sys
r=Path(sys.argv[1]).resolve()
assert r==Path('/private/tmp/willyou-bot-development.g3HVpS/DEV53-A008-offline.nHIoHs')
out=r/sys.argv[2]; assert out.parent==r and out.name.isascii() and re.fullmatch('[A-Za-z0-9_-]+',out.name)
result=json.loads((out/'result.json').read_text()); f=json.loads((r/'fixture-result.json').read_text()); fx=json.loads((r/'fixture-execution.json').read_text()); pkg=json.loads((r/'package-input.json').read_text())
assert result.get('finishedAt') and result['bodyPassed'] and not result['completeLocalE'] and not result.get('cleanupFailure')
assert result.get('postFailure','').startswith('Error: Command failed: /usr/bin/sqlite3 -readonly -json '+str(r/'userData'/'smartdd.db')) and 'unable to open database file (14)' in result['postFailure']
assert (r/'driver-actual.exit').read_text().strip()=='1' and not result.get('after'), 'only independent read-only post-close recovery from the known observer failure'
original_result_sha=hashlib.sha256((out/'result.json').read_bytes()).hexdigest()
assert [v['state'] for v in result['steps']]==['observed-pass']*6
assert len(result['launches'])==len(result['exits'])==1
x=result['exits'][0]; assert x['exit']['code']==0 and x['exit']['signal'] is None and not x['rendererErrors']
assert result['initialDbSHA']==fx['closedDbSHA'] and result['physicalRoot']==f['physicalData'] and result['physicalDbIdentity']==fx['databaseIdentity']
assert result['asarSHA256']==pkg['asarSHA256'] and result['manifestSHA256']==pkg['manifestSHA256']
pid=result['launches'][0]['info']['pid']
assert pid==x['exit']['pid']
q=subprocess.run(['/bin/ps','-p',str(pid),'-o','pid=,lstart=,comm='],capture_output=True,text=True)
assert q.returncode==1 and not q.stdout.strip() and not q.stderr.strip(),'Exact original App process must be absent'
p=r/'userData'/'smartdd.db'; st=p.stat()
assert {'device':str(st.st_dev),'inode':str(st.st_ino)}==fx['databaseIdentity']
assert not any(Path(str(p)+s).exists() for s in ('-wal','-shm','-journal'))
q2=subprocess.run(['/usr/sbin/lsof','-Fn','--',str(p)],capture_output=True,text=True)
assert q2.returncode==1 and not q2.stdout.strip() and not q2.stderr.strip(),'Exact database holder unavailable or present'
# The only observed debug/inspect listener endpoints are those in this exact App's log.
ports=set()
for line in (out/'instance-1.log').read_text(errors='replace').splitlines():
 if 'listening on ws://127.0.0.1:' in line:
  for v in re.findall(r'listening on ws://127\.0\.0\.1:(\d+)',line): ports.add(int(v))
for port in sorted(ports):
 q3=subprocess.run(['/usr/sbin/lsof','-nP',f'-iTCP:{port}','-sTCP:LISTEN'],capture_output=True,text=True)
 assert q3.returncode==1 and not q3.stdout.strip() and not q3.stderr.strip(),f'Original listener not cleared: {port}'
sha=lambda b:hashlib.sha256(b).hexdigest()
shafile=lambda p:sha(p.read_bytes())
closed_db_sha=shafile(p) # The original driver stopped before this immutable observation.
m=r.parent/'DEV49-source-manifest.json'; manifest=json.loads(m.read_text()); assert len(manifest['overlay']+manifest['approvedAssets'])==343
for e in manifest['overlay']+manifest['approvedAssets']:
 assert shafile(r/'source'/e['path'])==shafile(r.parent/'DEV49-source'/e['path'])==e['sha256']
db=sqlite3.connect(p.as_uri()+'?mode=ro&immutable=1',uri=True); db.row_factory=sqlite3.Row
assert db.execute('PRAGMA integrity_check').fetchone()[0]=='ok' and not db.execute('PRAGMA foreign_key_check').fetchall()
def rows(q,args=()):return [dict(v) for v in db.execute(q,args)]
def n(q,args=()):return db.execute(q,args).fetchone()[0]
def one(q,args=()):
 v=rows(q,args); assert len(v)==1,(q,len(v));return v[0]
spec={'workRuns':'SELECT count(*) FROM bot_work_runs','nonTerminalWorkRuns':'SELECT count(*) FROM bot_work_runs WHERE ended_at IS NULL','pendingNodesInNonterminalRun':"SELECT count(*) FROM bot_plan_nodes n JOIN bot_work_runs r ON r.id=n.work_run_id WHERE r.ended_at IS NULL AND n.state='pending'",'allAgentTasks':'SELECT count(*) FROM agent_tasks','allCapabilityRuns':'SELECT count(*) FROM capability_runs','activeNative':'SELECT count(*) FROM capability_runs WHERE ended_at IS NULL','openAgentTurns':"SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')",'attempts':'SELECT count(*) FROM bot_execution_attempts','delegations':'SELECT count(*) FROM agent_delegations','admissions':'SELECT count(*) FROM bot_admissions','budgetOperations':'SELECT count(*) FROM bot_budget_operations','queueRows':'SELECT count(*) FROM agent_directory_queue','secrets':'SELECT count(*) FROM app_secrets','profileCount':'SELECT count(*) FROM ai_profiles','prepRows':'SELECT count(*) FROM bot_launch_preparations','allWorks':'SELECT count(*) FROM bot_works','planNodes':'SELECT count(*) FROM bot_plan_nodes'}
counts={k:n(v) for k,v in spec.items()}; assert counts==f['countBaseline']
extra={k:n('SELECT count(*) FROM '+k) for k in fx['additionalZero']}; assert extra==fx['additionalZero']
assert n("SELECT count(*) FROM agent_turns WHERE status NOT IN ('completed','failed','canceled','cancelled','interrupted')")==0
run=rows('SELECT id,work_id,state,ended_at,snapshot_id FROM bot_work_runs')
assert run==[fx['oneOriginalTerminalHistory']]
snaps=rows('SELECT id,work_run_id,team_id,digest,execution_digest,snapshot_json FROM bot_team_execution_snapshots ORDER BY id')
assert snaps==f['controlledC']['originalSnapshots']
oldf=f['controlledC']['frozen']; assert len(oldf['members'])==3 and oldf['snapshotDigest']==snaps[0]['digest']
case={x['label']:x for x in f['cases']}; initial={x['prepareId']:x for x in f['inputFacts']}
launch_facts=[]
for row in rows('SELECT id,work_id,expected_config_digest,candidate_digest,candidate_json,input_json,checks_json,receipt_id,state,reject_reason,work_run_id FROM bot_launch_preparations ORDER BY id'):
 old=initial[row['id']]; assert row['work_id']==old['workId']
 for k in ('id','expected_config_digest','candidate_digest','candidate_json','input_json','checks_json'):
  assert row[k]==old['row'][k]
 label=next(c['label'] for c in case.values() if c['workId']==row['work_id'])
 if label=='C':
  assert {k:v for k,v in row.items() if k!='work_id'}==old['row']; continue
 expected='preflight-blocked' if label=='A' else 'configuration-drift'
 assert row['state']=='rejected' and row['reject_reason']==expected and row['work_run_id'] is None and row['receipt_id']
 assert n('SELECT count(*) FROM bot_work_runs WHERE work_id=?',(row['work_id'],))==0
 ev=one("SELECT payload_json,authority FROM bot_work_events WHERE work_id=? AND kind='launch-rejected' AND causation_id=?",(row['work_id'],row['id']))
 payload=json.loads(ev['payload_json']); assert payload['reason']==expected and payload['receiptId']==row['receipt_id'] and ev['authority']=='host'
 goal=next(x for x in payload['actualChecks'] if x['key']=='goal-and-plan')
 if label=='A':
  assert goal['state']=='verified' and any(x['state']=='blocked' and x['key']!='goal-and-plan' for x in payload['actualChecks'])
 else: assert goal['state']=='blocked' and '漂移' in goal['actual']
 launch_facts.append({'label':label,'originalPrepare':row['id'],'receipt':row['receipt_id'],'state':'rejected','reason':expected,'goalAndPlan':goal['state'],'candidateBytesSHA256':sha(row['candidate_json'].encode()),'originalChecksSHA256':sha(row['checks_json'].encode()),'sameIntentAndNoRun':True})
assert {x['label'] for x in launch_facts}=={'A','B'}
# Reconstruct each private config from the exact owner-bound persisted refs.
# This does not read any user/business/project data; all are our inert fixture.
def decode_member(projectId,instanceId,revisionId):
 row=one('SELECT id,instance_id,revision_no,config_json,review_json,source_template_revision_id FROM bot_instance_revisions WHERE instance_id=? AND id=?',(instanceId,revisionId))
 obj=json.loads(row['config_json'])
 for kind in ('soul','scope','sop'):
  ref=obj[kind]; objmeta=one('SELECT id,owner_kind,owner_id,project_id,content_kind,digest,bytes FROM bot_content_objects WHERE id=?',(ref['id'],))
  assert objmeta=={'id':ref['id'],'owner_kind':'instance','owner_id':instanceId,'project_id':projectId,'content_kind':kind,'digest':ref['digest'],'bytes':ref['bytes']}
  owner={'kind':'instance','id':instanceId,'projectId':projectId}; ownerId=sha(json.dumps(owner,sort_keys=True,separators=(',',':')).encode())
  file=r/'userData'/'bot-content'/'objects'/ownerId/ref['id']; assert file.is_file() and not file.is_symlink() and file.resolve()==file
  body=file.read_bytes(); assert len(body)==ref['bytes'] and sha(body)==ref['digest']; obj[kind]=body.decode()
 return row,obj
changed={f['expectedEdits']['A']['memberId']:('name',f['expectedEdits']['A']['newName']),f['expectedEdits']['B']['memberId']:('soul',f['expectedEdits']['B']['newSoul']),f['expectedEdits']['unrelated']['memberId']:('soul',f['expectedEdits']['unrelated']['newSoul'])}
memberFacts=[]
for proj in f['projects']:
 t=proj['initialTeam']; actualTeam=one('SELECT id,project_id,group_id,state,config_revision,lead_instance_id,rule_revision_id FROM bot_teams WHERE id=?',(t['id'],))
 assert actualTeam['project_id']==t['projectId'] and actualTeam['group_id']==t['groupId'] and actualTeam['lead_instance_id']==t['leadInstanceId'] and actualTeam['rule_revision_id']==t['ruleRevision']['id'] and actualTeam['state']==t['state']
 assert actualTeam['config_revision']==t['configRevision']+(2 if proj['label']=='P1' else 1)
 for member in t['members']:
  mid=member['id']; old=member['revision']; current=one('SELECT current_revision_id,state,team_id FROM bot_instances WHERE id=?',(mid,))
  assert current['team_id']==proj['teamId'] and current['state']==member['state']
  row,config=decode_member(proj['projectId'],mid,old['id']); assert config==old['config'] and json.loads(row['review_json'])==old['review']
  cRow,cConfig=decode_member(proj['projectId'],mid,current['current_revision_id']); expect=dict(config)
  if mid in changed:
   k,v=changed[mid];expect[k]=v;assert current['current_revision_id']!=old['id'];assert cRow['revision_no']==row['revision_no']+1
  else:
   assert current['current_revision_id']==old['id'];assert cRow==row
  assert cConfig==expect and row['review_json']==cRow['review_json'] and row['source_template_revision_id']==cRow['source_template_revision_id']
  memberFacts.append({'project':proj['label'],'memberId':mid,'oldRevision':old['id'],'currentRevision':current['current_revision_id'],'changedField':changed[mid][0] if mid in changed else None,'oldBytesAndAllOtherFieldsUnchanged':True})
 assert (Path(proj['projectRoot'])/'README.md').read_text()=='# '+proj['label']+' isolated inert configuration fixture only. No project tasks.\n'
assert len(memberFacts)==6
assert n('SELECT count(*) FROM bot_launch_preparations WHERE state=\'prepared\'')==0
db.close()
assert shafile(p)==closed_db_sha and shafile(out/'result.json')==original_result_sha
report={'wholeLocalEChecked':True,'originalDriverExit':1,'originalDriverBodyPassed':True,'originalObserverFailure':result['postFailure'],'originalResultSha256':original_result_sha,'immutableIndependentDbObservation':True,'scope':'actual App UI+original private production service/storage; controlled initial history, no real supplier qualification or newly successful native accept','sourceManifest':pkg['manifestSHA256'],'asar':pkg['asarSHA256'],'dataSHA256':shafile(p),'counts':counts,'noProviderAndNoQualification':extra,'actualTermination':x['exit'],'originalExactPidGone':True,'observedLocalPortsGone':sorted(ports),'originalDataNoWALSHM':True,'originalExactFileHolderNone':True,'originalAandBRejections':launch_facts,'memberFacts':memberFacts,'COriginalTerminalRun':run[0],'COriginalFrozenSnapshotUnchanged':{'id':snaps[0]['id'],'digest':snaps[0]['digest'],'members':len(oldf['members'])},'COriginalAcceptedAndRejectedRowsUnchanged':True,'sixOriginalStepsPass':True}
dest=out/'independent-postclose.json'; assert not dest.exists(); dest.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'independentPostclose':str(dest),'wholeLocalEChecked':True,'closedOriginalReasons':[(x['label'],x['reason']) for x in launch_facts],'noNewRunAttemptTaskProvider':True,'COriginalFrozen':True,'counts':counts},ensure_ascii=False))
