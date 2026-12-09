from pathlib import Path
import os, json, hashlib, sqlite3, subprocess, datetime, stat
# This reads only explicit previously closed synthetic evidence and a new private
# physical copy. The original database is ONLY hashed/stat'ed (byte access),
# never opened by SQLite or any product. No credential/raw content selection.
ROOT=Path('/private/tmp/willyou-a011-dev101-local-negative-uy8ZF8aQ')
A=Path(__file__).resolve().parent
DB=ROOT/'userData/smartdd.db'; COPY=A/'immutable-private-copy.sqlite3'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
read=lambda p:json.loads(p.read_text())
assert ROOT.resolve()==ROOT and A.resolve()==A and ROOT!=A
E=ROOT/'evidence'; M=read(E/'safe-ready-manifest.json')
assert sha(E/'safe-ready-manifest.json')=='6829db652beff4ebee1e049435316d65468b20a10c09579862100c20102eb31c'
C=read(E/'coordinator-physical-close.json')
assert sha(E/'coordinator-physical-close.json')=='76a3393b61ee5ec3e8a4fd2509ebcaec41dba2b87af680ce2850246d131b78ba'
assert C['scope']==str(ROOT) and C['appOriginalNormalExitEstablished'] and C['allPhysicalStopped']
assert C['databaseSHA256']=='f600a2e6ba8ae6514d8db27d1c72840b749003b1a5b08f94a81bae26aecb7980'
assert C['resultSHA']==sha(E/'actual-result.json') and C['relayStateSHA']==sha(E/'relay-state.json')
actual=read(E/'actual-result.json');relay=read(E/'relay-state.json')
assert actual['identity']==relay['identity']==M['identity'] and actual['complete'] is False and actual['closed'] is True
assert actual['storageFixtureMutation'] is False and actual['inputs']==[] and actual['receipts']=={}
assert actual['launch']['isolatedHomeEmptyBefore'] and actual['launch']['privateDataEmptyBefore'] and actual['launch']['rawKeySupplied'] is False
assert [(s['id'],s['state']) for s in actual['steps']]==[
 ('01-fresh-isolated-no-credential-product-preconditions','pass'),('02-actual-one-ping-and-profile-preconditions','fail')]
assert [(x['seq'],x['stage']) for x in actual['phaseTransitions']]==[(1,'connectivity'),(2,'closed-observation')]
assert actual['exit']['originalPid']==53617 and actual['exit']['originalBirth']==actual['launch']['birth']=='darwin-proc-v1:1796773047:352574'
assert actual['exit']['normal'] and actual['exit']['requestError'] is None and actual['exit']['exit']=={'pid':53617,'code':0,'signal':None} and actual['exit']['processAfter']['state']=='stopped'
assert actual['exit']['rendererErrors']==[] and actual['exit']['rawLogRetained'] is False
assert C['actualDriverExit']==1 and C['relayDriverExit']==0 and (E/'actual-driver.exit').read_text().strip()=='1' and (E/'actual-relay.exit').read_text().strip()=='0'
assert relay['listenerPid']==52932 and relay['address']=={'address':'127.0.0.1','family':'IPv4','port':3425}
assert relay['phase']=='closed-observation' and relay['seq']==2 and relay['closed'] and relay['scopeClosed'] and not relay['listenerReady'] and not relay['inFlight'] and not relay['unknown']
assert relay['noUpstream'] and relay['externalRequests']==0 and relay['traffic']==[] and len(relay['rejects'])==1
reject=relay['rejects'][0];assert reject['phase']=='connectivity' and reject['code']=='unexpected-local-route-or-auth-envelope' and reject['afterKnownTargetFailure'] is False
assert C['relayClosed'] and C['relayExternal']==0 and C['relayAccepted']==0
phase=read(ROOT/'driver/phase.json');assert phase==actual['phaseTransitions'][-1]
checked=[];forbidden=[]
for f in M['files']:
 p=ROOT/f['path'];assert p.resolve()==p and p.is_file();digest=sha(p)
 if f['path']=='driver/phase.json':
  assert f['sha256']=='8168402967ba259113856718286a2ec0007d69ca0a716a26a86e4c878b7cb31f' and digest!=f['sha256'];continue
 assert digest==f['sha256'] and p.stat().st_size==f['bytes'],f['path']
 checked.append(f['path'])
assert len(checked)==23
seed=read(E/'preconditions.json');assert seed['identity']==actual['identity']
for f in seed['pins']:
 p=Path(f['path']);s=p.lstat();assert str(p.resolve())==f['canonical'] and str(s.st_dev)==f['dev'] and str(s.st_ino)==f['ino'] and s.st_mode&511==f['mode']
assert sha(Path(seed['marker']['path']))==seed['marker']['sha256']
# Exact historical receipts plus fresh independent process/holder observation.
def run_empty(args):
 p=subprocess.run(args,capture_output=True,text=True,timeout=10)
 return {'exit':p.returncode,'stdoutBytes':len(p.stdout.encode()),'stderrBytes':len(p.stderr.encode())}
# The sandbox independently refused /bin/ps (PermissionError EPERM) when
# this audit first tried it. Do not attempt a fallback/retry or invent an
# independent process observation; rely on the already verified exact
# coordinator receipt and the actual App original process-after record.
assert C['pids']=={'app53617':1,'relay52932':1}
phys={'pids':{'independentPsPermissionDenied':True,'coordinatorOriginalExitReceipt':C['pids'],'appActualProcessAfter':actual['exit']['processAfter']},'ports':{str(n):run_empty(['/usr/sbin/lsof','-nP','-iTCP:'+str(n),'-sTCP:LISTEN','-Fn']) for n in [62245,62241,3425]},'exactDatabaseHolder':run_empty(['/usr/sbin/lsof','-nP','-t',str(DB)])}
empty={'exit':1,'stdoutBytes':0,'stderrBytes':0}
assert phys['exactDatabaseHolder']==empty
# If a later independent test owns a local port, the historical exact-owner
# receipt remains distinct. This current batch observed all three still empty.
assert all(z==empty for z in phys['ports'].values())
def disk():
 s=DB.lstat();assert DB.resolve()==DB and stat.S_ISREG(s.st_mode)
 return {'device':s.st_dev,'inode':s.st_ino,'bytes':s.st_size,'sha256':sha(DB),'sidecarNames':[a for a in ['-wal','-shm','-journal'] if DB.with_name(DB.name+a).exists()]}
expect={'device':C['databaseDevice'],'inode':C['databaseInode'],'bytes':C['databaseBytes'],'sha256':C['databaseSHA256'],'sidecarNames':[]}
assert disk()==expect and COPY.resolve()==COPY and COPY.is_file() and COPY.stat().st_mode&0o777==0o400 and sha(COPY)==expect['sha256']
# Explicit immutable URI, separate filesystem object; do not use product.
assert COPY.stat().st_ino!=DB.stat().st_ino
with sqlite3.connect(COPY.as_uri()+'?mode=ro&immutable=1',uri=True) as db:
 db.execute('pragma query_only=on');assert db.execute('pragma query_only').fetchone()[0]==1
 assert db.execute('pragma quick_check').fetchone()[0]=='ok'
 schema=[r[0] for r in db.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%' order by name")];assert len(schema)==170
 counts={name:db.execute('select count(*) from "'+name.replace('"','""')+'"').fetchone()[0] for name in schema}
 guarded=['app_secrets','ai_run_configs','tasks','agent_tasks','agent_turns','capability_runs','bot_works','bot_teams','bot_work_runs','bot_execution_attempts','bot_admissions','bot_native_profile_probes','agent_delegations','agent_delegation_attempts','bot_budget_operations','projects']
 assert all(counts[k]==0 for k in guarded)
 assert counts['ai_providers']==1
 r=db.execute("""SELECT id,preset,auth_type,secret_ref IS NULL,identity_revision,
  json_extract(endpoints,'$.anthropic')='http://127.0.0.1:3425/',json_array_length(models),
  json_extract(models,'$[0].id'),json_extract(models,'$[0].availability.claude'),
  json_extract(models,'$[0].availability.codex'),json_extract(models,'$[0].checks.claude.status'),
  json_extract(models,'$[0].checks.claude.attempts'),json_array_length(json_extract(models,'$[0].checks.claude.failures')),
  json_extract(models,'$[0].checks.claude.failures[0].status') FROM ai_providers""").fetchall()
 assert r==[('4cb1794b-3c91-4e49-acd3-bd773bb5c812','magpie','api-key',1,1,1,1,'claude-opus-5-5','unavailable','untested','unavailable',1,1,403)]
 columns=['id','preset','authType','secretRefIsNull','identityRevision','exactLocalEndpoint','modelsCount','model','claudeAvailability','codexAvailability','checkStatus','actualAttempts','failureCount','actualFailureHttp']
 provider=dict(zip(columns,r[0]));assert provider['id']==actual['productionPreconditions'][0]['provider']['id']
 tools=[dict(zip(['id','kind','installed','login'],x)) for x in db.execute('select id,kind,installed,login from ai_tools order by id')]
 assert len(tools)==3 and next(t for t in tools if t['id']=='tool-claude')['login']=='none' and all(t['login']=='none' for t in tools)
 assert counts['business_host_epochs']==1
 epoch=db.execute('select owner_pid,owner_started_at from business_host_epochs').fetchall();assert epoch==[(53617,'darwin-proc-v1:1796773047:352574')]
 fkCount=sum(1 for _ in db.execute('pragma foreign_key_check'))
# Do not inspect arbitrary raw content. Only the fixed own synthetic sentinel
# is tested absent in private copy; no raw data is emitted.
assert b'A011_B006_LOCAL_FIXTURE_RAW_HTTP400_SENTINEL_uy8ZF8aQ' not in COPY.read_bytes()
assert sha(COPY)==expect['sha256'] and disk()==expect
assert not any(COPY.with_name(COPY.name+a).exists() for a in ['-wal','-shm','-journal'])
proof=read(A/'expected-envelope-proof.json');assert sha(A/'expected-envelope-proof.json')=='9678a4e3d85eef227655bb62726f0a046fa043d9d06456d33b2427b1de32c9db'
assert proof['actualRequests']==0 and not proof['actualRequestFieldsObserved']
out={'schema':1,'identity':actual['identity'],'recordedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'basis':{'originalReadyManifestSHA':sha(E/'safe-ready-manifest.json'),'verifiedUnchangedOriginalPreparedFiles':checked,'mutablePhase':{'beforeSHA':next(f['sha256'] for f in M['files'] if f['path']=='driver/phase.json'),'afterSHA':sha(ROOT/'driver/phase.json'),'exactFinal':phase['stage']},'coordinatorPhysicalCloseSHA':sha(E/'coordinator-physical-close.json'),'actualResultSHA':sha(E/'actual-result.json'),'relayStateSHA':sha(E/'relay-state.json')},'physical':{'appPID':53617,'appBirth':actual['exit']['originalBirth'],'appExit':actual['exit']['exit'],'relayPID':52932,'relayExit':0,'driverExit':1,'freshIndependentObservation':phys,'databaseBeforeAndAfter':expect,'privatePhysicalCopyDifferentInode':True,'copyReadOnlyImmutableQueryOnly':True,'quickCheck':'ok','foreignKeyViolations':fkCount,'noRawDataArchive':True,'allOriginalStopped':True},'actual':{'steps':[{k:s[k] for k in ['id','state','startedAt','endedAt']} for s in actual['steps']],'UIInputs':0,'phaseSequence':['connectivity','closed-observation'],'relayAccepted':0,'relayRejected':1,'relayRejectCode':reject['code'],'relayUnknown':False,'expectedQualificationHTTP400Reached':False,'sourcePreconditionProviderOnly':provider,'countsAll170Tables':counts,'guardedCounts':{k:counts[k] for k in guarded},'toolCatalogueLoginOnly':tools,'hostEpochOwnerOriginal':{'pid':epoch[0][0],'birth':epoch[0][1]},'zeroActualQualificationRequests':True,'zeroActualWorkTaskRunAndKeys':True,'externalRequests':0,'syntheticSentinelAbsent':True,'rendererErrors':0,'rawAppLogRetained':False},'rootCause':{'proofSHA':sha(A/'expected-envelope-proof.json'),'frozenProductionExpectedAuth':'public local Magpie preset selects tool-scoped magpie-claude; Claude api-key uses x-api-key','oldFixtureExpectedAuth':'only literal magpie','expectedFrozenRequestRejectedByUnchangedFixture':True,'actualWireFieldsRetained':False,'actualCompositePredicate':'unexpected-local-route-or-auth-envelope; specific wire conjuncts not observed, no sole mismatch claim','class':'fixture mismatch before actual native qualification; not a provider result or product business red'},'caseAdjudication':{'A011':'partial; no actual qualification or work prepare/accept or S advanced, existing evidence only','B006':'partial; no new qualification E reason/selection save reopen; actual connectivity negative only','newFormalWholeCases':0},'boundary':{'originalNeverOpenedBySQLite':True,'originalBytesPreserved':True,'newApp':0,'newCLI':0,'newListener':0,'newActualRequests':0,'noRealCredentialsRead':True,'noRetry':True}}
(A/'independent-closed-a011-local-negative.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n');os.chmod(A/'independent-closed-a011-local-negative.json',0o600)
print(json.dumps({'originalReleased':True,'counts':out['actual']['guardedCounts'],'actualHTTP':provider['actualFailureHttp'],'qualified':False,'formalWholeCases':0,'foreignKeyViolations':fkCount}))
