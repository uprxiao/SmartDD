# Immutable independent observation after ONLY the exact normally closed App.
from pathlib import Path
import hashlib,json,re,sqlite3,subprocess,sys
r=Path(sys.argv[1]).resolve();assert r==Path('/private/tmp/willyou-bot-development.g3HVpS/DEV53-A066-offline.QSqHjS')
out=r/sys.argv[2];assert out.parent==r and re.fullmatch('[A-Za-z0-9_-]+',out.name)
result=json.loads((out/'result.json').read_text());f=json.loads((r/'fixture-result.json').read_text());fx=json.loads((r/'fixture-execution.json').read_text());pkg=json.loads((r/'package-input.json').read_text())
assert result.get('finishedAt') and result['localUIObservationPassed'] and result['completeLocalE'] is False and result['bodyPassed'] and not result.get('failure') and not result.get('cleanupFailure')
assert [s['state'] for s in result['steps']]==['observed-pass']*5
assert len(result['launches'])==len(result['exits'])==1
x=result['exits'][0];assert x['exit']['code']==0 and x['exit']['signal'] is None and not x['rendererErrors']
pid=result['launches'][0]['info']['pid'];assert pid==x['exit']['pid']
q=subprocess.run(['/bin/ps','-p',str(pid),'-o','pid=,lstart=,comm='],capture_output=True,text=True);assert q.stdout.strip()!=result['launches'][0]['os'],'Original exact App still open'
dpath=r/'userData'/'smartdd.db';st=dpath.stat()
assert {'device':str(st.st_dev),'inode':str(st.st_ino)}==fx['databaseIdentity']
assert result['initialDbSHA']==fx['closedDbSHA'] and result['physicalRoot']==f['physicalData'] and result['asarSHA256']==pkg['asarSHA256'] and result['manifestSHA256']==pkg['manifestSHA256']
assert not any(Path(str(dpath)+s).exists() for s in ('-wal','-shm','-journal'))
q=subprocess.run(['/usr/sbin/lsof','-Fn','--',str(dpath)],capture_output=True,text=True);assert q.returncode==1 and not q.stdout.strip() and not q.stderr.strip()
ports=set()
for line in (out/'instance-1.log').read_text(errors='replace').splitlines():
 if 'listening on ws://127.0.0.1:' in line:
  ports.update(int(v) for v in re.findall(r'listening on ws://127\.0\.0\.1:(\d+)',line))
for port in sorted(ports):
 q=subprocess.run(['/usr/sbin/lsof','-nP',f'-iTCP:{port}','-sTCP:LISTEN'],capture_output=True,text=True);assert q.returncode==1 and not q.stdout.strip() and not q.stderr.strip()
sha=lambda b:hashlib.sha256(b).hexdigest()
shafile=lambda p:sha(p.read_bytes())
assert shafile(dpath)==result['afterClose']['dbSHA256']
resultSHA=shafile(out/'result.json')
m=r.parent/'DEV49-source-manifest.json';manifest=json.loads(m.read_text());assert len(manifest['overlay']+manifest['approvedAssets'])==343 and shafile(m)==pkg['manifestSHA256']
for e in manifest['overlay']+manifest['approvedAssets']:assert shafile(r.parent/'DEV49-source'/e['path'])==shafile(r/'source'/e['path'])==e['sha256']
db=sqlite3.connect(dpath.as_uri()+'?mode=ro&immutable=1',uri=True);db.row_factory=sqlite3.Row
def rows(q,params=()):return [dict(v) for v in db.execute(q,params)]
def n(q,params=()):return db.execute(q,params).fetchone()[0]
def one(q,args=()):
 rr=rows(q,args);assert len(rr)==1,(q,len(rr));return rr[0]
assert db.execute('PRAGMA integrity_check').fetchall()[0][0]=='ok'
spec={'workRuns':'SELECT count(*) FROM bot_work_runs','nonTerminalWorkRuns':'SELECT count(*) FROM bot_work_runs WHERE ended_at IS NULL','pendingNodesInNonterminalRun':"SELECT count(*) FROM bot_plan_nodes n JOIN bot_work_runs r ON r.id=n.work_run_id WHERE r.ended_at IS NULL AND n.state='pending'",'allAgentTasks':'SELECT count(*) FROM agent_tasks','allCapabilityRuns':'SELECT count(*) FROM capability_runs','activeNative':'SELECT count(*) FROM capability_runs WHERE ended_at IS NULL','openAgentTurns':"SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')",'attempts':'SELECT count(*) FROM bot_execution_attempts','delegations':'SELECT count(*) FROM agent_delegations','admissions':'SELECT count(*) FROM bot_admissions','budgetOperations':'SELECT count(*) FROM bot_budget_operations','queueRows':'SELECT count(*) FROM agent_directory_queue','secrets':'SELECT count(*) FROM app_secrets','profileCount':'SELECT count(*) FROM ai_profiles','prepRows':'SELECT count(*) FROM bot_launch_preparations','allWorks':'SELECT count(*) FROM bot_works','planNodes':'SELECT count(*) FROM bot_plan_nodes','budgetRevisions':'SELECT count(*) FROM bot_budget_revisions'}
counts={k:n(v) for k,v in spec.items()};assert counts=={**f['countBaseline'],'prepRows':2,'budgetRevisions':3}
extra={k:n('SELECT count(*) FROM '+k) for k in fx['additionalZero']};assert extra==fx['additionalZero']
assert n("SELECT count(*) FROM agent_turns WHERE status NOT IN ('completed','failed','canceled','cancelled','interrupted')")==0
assert n("SELECT count(*) FROM bot_works WHERE state='confirmed'")==2
case={x['label']:x for x in f['cases']};steps={x['id']:x['details'] for x in result['steps']}
observed={'A':steps['1']['aReceipt']['history'][0],'B':steps['2']['bReceipt']['history'][0]}
summaries=[]
for label in ('A','B'):
 c=case[label];o=observed[label]
 assert n('SELECT count(*) FROM bot_work_runs WHERE work_id=?',(c['workId'],))==0
 r0=one('SELECT id,work_id,client_request_id,intent_digest,input_json,expected_config_digest,candidate_json,candidate_digest,checks_json,state,receipt_id,reject_reason,work_run_id,settled_at FROM bot_launch_preparations WHERE work_id=?',(c['workId'],))
 assert r0['id']==o['prepareId'] and r0['client_request_id']==o['clientRequestId'] and r0['intent_digest']==o['intentDigest'] and r0['expected_config_digest']==o['expectedConfigDigest']
 assert r0['state']=='rejected' and r0['reject_reason']=='preflight-blocked' and r0['work_run_id'] is None and r0['receipt_id']==o['receipt']['id']
 assert r0['settled_at']==o['receipt']['settledAt'] and o['run'] is None and o['receipt']['workRunId'] is None
 inp=json.loads(r0['input_json']);assert inp['workId']==c['workId'] and inp['clientRequestId']==o['clientRequestId'] and inp['previousRejectedReceiptId'] is None and inp['plan']=={'id':c['plan']['id'],'digest':c['plan']['digest']}
 def canon(v):return sha(json.dumps(v,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode())
 assert canon(inp)==r0['intent_digest']
 assert canon(json.loads(r0['candidate_json']))==r0['candidate_digest']
 checks=json.loads(r0['checks_json']);assert checks==o['checks'] and json.loads(r0['candidate_json'])['proof']['checks']==checks
 ev=one("SELECT payload_json,authority FROM bot_work_events WHERE work_id=? AND kind='launch-rejected' AND causation_id=?",(c['workId'],r0['id']))
 v=json.loads(ev['payload_json']);assert ev['authority']=='host' and v['receiptId']==r0['receipt_id'] and v['reason']=='preflight-blocked';assert v['actualChecks']==o['settlementChecks']
 check=next(x for x in v['actualChecks'] if x['key']=='budget');goal=next(x for x in v['actualChecks'] if x['key']=='goal-and-plan');assert goal['state']=='verified'
 assert any(x['key']!='budget' and x['state']=='blocked' for x in v['actualChecks'])
 if label=='A':
  assert check['state']=='blocked'
  specific=bool(re.search(r'硬(?:金额|费用|限)|金额计量|供应商.{0,12}计量|扣费保证',check['actual']))
  assert result['diagnosticComparisonObserved']['hardSpecific']==specific
 else:
  assert check['state'] in ('blocked','verified') and '预算已到限' not in check['actual']
  assert result['diagnosticComparisonObserved']['memberCountBudgetVerified']==(check['state']=='verified')
 assert n("SELECT count(*) FROM bot_plan_revisions WHERE work_id=? AND state='validated' AND id=?",(c['workId'],c['plan']['id']))==1
 summaries.append({'label':label,'workId':c['workId'],'originalPrepare':r0['id'],'originalKey':r0['client_request_id'],'receiptId':r0['receipt_id'],'actualResult':r0['reject_reason'],'budgetCheck':check,'goalCheck':goal['state'],'noRunOrNewExecution':True})
aVersions=rows('SELECT id,work_id,ordinal,policy_json,digest,reason,actor_ref,created_at FROM bot_budget_revisions WHERE work_id=? ORDER BY ordinal',(case['A']['workId'],))
bVersions=rows('SELECT id,work_id,ordinal,policy_json,digest,reason,actor_ref,created_at FROM bot_budget_revisions WHERE work_id=? ORDER BY ordinal',(case['B']['workId'],))
assert aVersions==steps['4']['allVersions'] and aVersions[0]==steps['4']['oldRawVersion']
assert len(aVersions)==2 and len(bVersions)==1 and [v['ordinal'] for v in aVersions]==[1,2] and bVersions[0]['ordinal']==1
assert aVersions[0]['id']==steps['1']['aBudget']['saved']['policy']['id'] and aVersions[1]['id']==steps['4']['actual']['policy']['id'] and bVersions[0]['id']==steps['2']['bBudget']['saved']['policy']['id']
aHard=f['expected']['hard'];narrow={**aHard,'hardMoneyLimit':{'currency':'USD','maxMicros':500000}}
assert [json.loads(v['policy_json']) for v in aVersions]==[aHard,narrow] and json.loads(bVersions[0]['policy_json'])==f['expected']['count']
for group in (aVersions,bVersions):
 old=None
 for row in group:
  assert row['actor_ref']=='local-user' and canon(json.loads(row['policy_json']))==row['digest']
  ev=one("SELECT payload_json,authority FROM bot_work_events WHERE work_id=? AND kind='budget-policy-revised' AND causation_id=?",(row['work_id'],row['id']))
  v=json.loads(ev['payload_json']);assert ev['authority']=='local-user' and v['oldRevisionId']==old and v['newRevisionId']==row['id'] and v['policyDigest']==row['digest'] and v['reason']==row['reason'];old=row['id']
# Independently preserve each inert project's synthetic file and exact pre-existing
# member revisions. No permissions, role or profile changes were part of this E.
for p in f['projects']:
 assert (Path(p['projectRoot'])/'README.md').read_text()=='# '+p['label']+' isolated inert configuration fixture only. No project tasks.\n'
 members=rows('SELECT id,current_revision_id,state FROM bot_instances WHERE team_id=? ORDER BY id',(p['teamId'],))
 assert sorted((v['id'],v['current_revision_id'],v['state']) for v in members)==sorted((v['id'],v['revision']['id'],v['state']) for v in p['initialTeam']['members'])
 assert n('SELECT count(*) FROM bot_teams WHERE id=? AND config_revision=?',(p['teamId'],p['initialTeam']['configRevision']))==1
db.close();assert shafile(out/'result.json')==resultSHA
report={'localBudgetUIObservationClosed':True,'originalResultSHA256Unchanged':resultSHA,'actualAppExit':x['exit'],'privateDbSHA256':shafile(dpath),'integrityCheck':'ok','exactOldPidGone':True,'observedOriginalPortsGone':sorted(ports),'noWalShmJournal':True,'noExactDatabaseHolder':True,'sourceManifest':pkg['manifestSHA256'],'asar':pkg['asarSHA256'],'counts':counts,'additionalZeroProviderAndProbe':extra,'originalRejectionFacts':summaries,'unchangedAOriginalHardPolicyAndExplicitNarrowing':aVersions,'unchangedBCountPolicy':bVersions,'bothSameOriginalRejectedReceiptsAfterBudgetNarrowing':True,'noProjectOrMemberChanges':True,'diagnosticComparisonObserved':result['diagnosticComparisonObserved'],'wholeA066':False,'boundary':'Local true packaged UI/production observation only; actual blocked or verified budget gate exactly preserved. No independent gate claim if masked by missing native prerequisite; no actual estimate-only client quote, hard enforcement, new acceptance or provider/native issuance. A066 formal F8 client-only estimate sample still missing.'}
dest=out/'independent-postclose.json';assert not dest.exists();dest.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'checked':str(dest),'localBudgetUIObservationClosed':True,'sameOriginalAandB':[(s['label'],s['actualResult'],s['budgetCheck']['state']) for s in summaries],'Aversions':len(aVersions),'Bversions':len(bVersions),'zeroAdditionalRunNativeProvider':True,'wholeA066F8MissingRealEstimateOnly':True},ensure_ascii=False))
