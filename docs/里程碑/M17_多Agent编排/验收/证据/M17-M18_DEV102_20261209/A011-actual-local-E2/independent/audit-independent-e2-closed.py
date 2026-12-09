from pathlib import Path
import os,json,hashlib,sqlite3,subprocess,datetime,stat,re
# E2 closed source/actual restricted evidence; original DB byte hash only,
# all SQL on separately created immutable private copy. Never open the App,
# inspect raw SDK/system/credential stores, or reissue anything.
ROOT=Path('/private/tmp/willyou-a011-dev101-local-negative-e2-e0mkv0zt'); A=Path(__file__).resolve().parent
DB=ROOT/'userData/smartdd.db'; COPY=A/'immutable-private-copy.sqlite3'; E=ROOT/'evidence'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest(); read=lambda p:json.loads(p.read_text()); htxt=lambda x:hashlib.sha256(x.encode()).hexdigest()
assert ROOT.resolve()==ROOT and A.resolve()==A and ROOT!=A
M=read(E/'safe-ready-manifest.json'); assert sha(E/'safe-ready-manifest.json')=='29b0cefbe2fc71b43da3d8bb631b741764877d769bd0c3a271668c0b313e6f50'
C=read(E/'coordinator-physical-close.json');assert sha(E/'coordinator-physical-close.json')=='f198666672270523c578239f97f908695281c0737e2d6e1eee7b05cfb5603e36'
assert C['scope']==str(ROOT) and C['appOriginalNormalExitEstablished'] and C['allPhysicalStopped'] and C['sidecars']==[]
assert C['databaseSHA256']=='ad96ee6739dd5d0aab91019a5367ccc80463a5b98a8766f80aa2168be2b2c826'
assert C['resultSHA']==sha(E/'actual-result.json')=='f915bfba6a4335f41746b492a4b98999c3ddf6a4d199116ac6916cebc61c4ad6'
assert C['relayStateSHA']==sha(E/'relay-state.json')=='4e3b9fe138862e5716c5b48159e6eb7cf19e0769b608b6ed974ee482c9d75099'
actual=read(E/'actual-result.json');relay=read(E/'relay-state.json');assert actual['identity']==relay['identity']==M['identity']
assert actual['complete'] is False and actual['closed'] is True and actual['storageFixtureMutation'] is False
assert actual['launch']['isolatedHomeEmptyBefore'] and actual['launch']['privateDataEmptyBefore'] and not actual['launch']['rawKeySupplied']
assert [(s['id'],s['state']) for s in actual['steps']]==[('01-fresh-isolated-no-credential-product-preconditions','pass'),('02-actual-one-ping-and-profile-preconditions','pass'),('03-one-real-qualification-confirmation-and-safe-original-http400','fail')]
assert [(x['seq'],x['stage']) for x in actual['phaseTransitions']]==[(1,'connectivity'),(2,'qualification'),(3,'closed-observation')]
labels=['original home','original private project menu','original project-team menu','open exact own member','original member model and Skills','single native qualification intent','single explicit actual UI qualification request']
assert [x['label'] for x in actual['inputs']]==labels and all(x['kind']=='real-page-click-intent' and not x['pending'] for x in actual['inputs'])
assert [x['phase'] for x in actual['inputs']]==['connectivity']*6+['qualification']
PRE=actual['receipts']['preconditions']; Q=actual['receipts']['qualification']; assert Q=={'requestId':'7f62d40f-bc7f-4a39-a707-72c6b4de5415'}
assert PRE['notNativeQualification'] and PRE['publicLocalEndpoint'] and PRE['keyRows']==0 and PRE['pingOriginalAttempts']==1
assert actual['phaseTransitions'][1]['scope']['profileId']==PRE['profileId'] and actual['phaseTransitions'][1]['scope']['memberId']==PRE['memberId']
assert actual['exit']['originalPid']==70203 and actual['exit']['originalBirth']==actual['launch']['birth']=='darwin-proc-v1:1796773679:110237'
assert actual['exit']['normal'] and actual['exit']['requestError'] is None and actual['exit']['exit']=={'pid':70203,'code':0,'signal':None} and actual['exit']['processAfter']['state']=='stopped'
assert actual['exit']['rendererErrors']==[] and not actual['exit']['rawLogRetained']
assert C['actualDriverExit']==1 and C['relayDriverExit']==0 and (E/'actual-driver.exit').read_text().strip()=='1' and (E/'actual-relay.exit').read_text().strip()=='0'
assert relay['listenerPid']==66838 and relay['address']=={'address':'127.0.0.1','family':'IPv4','port':3425}
assert relay['phase']=='closed-observation' and relay['seq']==3 and relay['closed'] and relay['scopeClosed'] and not relay['listenerReady'] and not relay['inFlight'] and not relay['unknown'] and relay['noUpstream'] and relay['externalRequests']==0
assert len(relay['traffic'])==1 and len(relay['rejects'])==1
ping=relay['traffic'][0];reject=relay['rejects'][0]
assert (ping['stage'],ping['path'],ping['status'],ping['kind'],ping['known'],ping['toolEffects'],ping['externalRequests'])==('connectivity','/v1/messages',200,'actual-local-production-wy-ping',True,0,0)
assert ping['scope']=={'providerId':PRE['providerId']} and ping['onlyPublicLocalAuth']
assert reject['phase']=='qualification' and reject['code']=='unexpected-model-or-finite-metadata' and not reject['afterKnownTargetFailure']
assert C['relayClosed'] and C['relayExternal']==0 and C['relayAccepted']==1
phase=read(ROOT/'driver/phase.json');assert phase==actual['phaseTransitions'][-1]
checked=[]
for f in M['files']:
 p=ROOT/f['path'];assert p.resolve()==p and p.is_file();digest=sha(p)
 if f['path']=='driver/phase.json':assert f['sha256']=='758aa2020204c89d2d1828500ea70ef086ba2f20fc631602b0d88a2cb593efab' and digest!=f['sha256'];continue
 assert digest==f['sha256'] and p.stat().st_size==f['bytes'],f['path'];checked.append(f['path'])
assert len(checked)==28
seed=read(E/'preconditions.json');assert seed['identity']==actual['identity']
for f in seed['pins']:
 p=Path(f['path']);s=p.lstat();assert str(p.resolve())==f['canonical'] and str(s.st_dev)==f['dev'] and str(s.st_ino)==f['ino'] and s.st_mode&511==f['mode']
assert sha(Path(seed['marker']['path']))==seed['marker']['sha256']
# Parent independently captured original App/relay PID disposition. Earlier
# independent audit environment denied ps; no repeated ps or alternate path.
assert C['pids']=={'app70203':1,'relay66838':1} and C['listeningPorts']=={'50371':1,'50360':1,'3425':1} and C['exactDatabaseHolderExit']==1
assert actual['launch']['ownedPorts']==[50371,50360]
def observe(args):
 p=subprocess.run(args,capture_output=True,text=True,timeout=10);return {'exit':p.returncode,'stdoutBytes':len(p.stdout.encode()),'stderrBytes':len(p.stderr.encode())}
empty={'exit':1,'stdoutBytes':0,'stderrBytes':0}
phys={'originalProcessDisposition':C['pids'],'originalAppProcessAfter':actual['exit']['processAfter'],'independentPsRepeated':False,'exactDatabaseHolder':observe(['/usr/sbin/lsof','-nP','-t',str(DB)]),'ports':{str(n):observe(['/usr/sbin/lsof','-nP','-iTCP:'+str(n),'-sTCP:LISTEN','-Fn']) for n in [50371,50360,3425]}}
assert phys['exactDatabaseHolder']==empty and all(v==empty for v in phys['ports'].values())
def disk():
 s=DB.lstat();assert DB.resolve()==DB and stat.S_ISREG(s.st_mode)
 return {'device':s.st_dev,'inode':s.st_ino,'bytes':s.st_size,'sha256':sha(DB),'sidecarNames':[a for a in ['-wal','-shm','-journal'] if DB.with_name(DB.name+a).exists()]}
expect={'device':C['databaseDevice'],'inode':C['databaseInode'],'bytes':C['databaseBytes'],'sha256':C['databaseSHA256'],'sidecarNames':[]}
assert disk()==expect and COPY.resolve()==COPY and COPY.is_file() and COPY.stat().st_mode&0o777==0o400 and sha(COPY)==expect['sha256'] and COPY.stat().st_ino!=DB.stat().st_ino
# The known safe stage is a literal reconstruction from the frozen product
# branch, not a print of arbitrary raw DB or supplier text.
expectedStage='真实验证未通过：真实原生普通回合 1/7 · 已配置传输端返回 HTTP 403（仅响应状态，具体错误原因未核）'
with sqlite3.connect(COPY.as_uri()+'?mode=ro&immutable=1',uri=True) as db:
 db.execute('pragma query_only=on');assert db.execute('pragma query_only').fetchone()[0]==1 and db.execute('pragma quick_check').fetchone()[0]=='ok'
 schema=[r[0] for r in db.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%' order by name")];assert len(schema)==170
 counts={name:db.execute('select count(*) from "'+name.replace('"','""')+'"').fetchone()[0] for name in schema}
 guarded=['app_secrets','tasks','agent_tasks','agent_turns','capability_runs','capability_run_processes','capability_run_preparations','capability_lease_resources','capability_bridge_observations','capability_session_identities','bot_works','bot_work_runs','bot_execution_attempts','bot_admissions','agent_delegations','agent_delegation_attempts','bot_budget_operations','bot_budget_revisions','bot_ actual_results'.replace(' ',''),'bot_artifacts','bot_artifact_versions','bot_work_actor_bindings','bot_work_confirmations','bot_work_decisions','bot_work_events','bot_group_conversations','bot_group_messages','bot_group_question_admissions','bot_plan_revisions','bot_plan_nodes','bot_launch_preparations','bot_operation_evidence','bot_review_receipts','bot_handoffs','bot_private_workspaces','bot_team_execution_snapshots']
 assert all(counts[k]==0 for k in guarded)
 assert all(counts[k]==1 for k in ['ai_providers','ai_run_configs','bot_native_profile_probes','projects','bot_teams','bot_instances','bot_instance_revisions','business_host_epochs'])
 r=db.execute("""SELECT id,preset,auth_type,secret_ref IS NULL,identity_revision,
  json_extract(endpoints,'$.anthropic')='http://127.0.0.1:3425/',json_array_length(models),
  json_extract(models,'$[0].id'),json_extract(models,'$[0].availability.claude'),
  json_extract(models,'$[0].availability.codex'),json_extract(models,'$[0].checks.claude.status'),
  json_extract(models,'$[0].checks.claude.attempts'),json_array_length(json_extract(models,'$[0].checks.claude.failures')) FROM ai_providers""").fetchall()
 assert r==[(PRE['providerId'],'magpie','api-key',1,1,1,1,'claude-opus-5-5','available','untested','available',1,0)]
 provider=dict(zip(['id','preset','authType','secretRefIsNull','identityRevision','exactLocalEndpoint','modelsCount','model','claudeAvailability','codexAvailability','checkStatus','actualAttempts','failureCount'],r[0]))
 profile=db.execute('select profile_id,tool_id,source,provider_id,default_model,models from ai_run_configs').fetchall()
 assert profile==[(PRE['profileId'],'tool-claude','provider',PRE['providerId'],'claude-opus-5-5','["claude-opus-5-5"]')]
 assert db.execute('select id from projects').fetchall()==[(PRE['projectId'],)]
 assert db.execute('select id,project_id,state,config_revision,lead_instance_id from bot_teams').fetchall()==[(PRE['teamId'],PRE['projectId'],'active',1,PRE['memberId'])]
 assert db.execute('select id,team_id,template_id,current_revision_id,state from bot_instances').fetchall()==[(PRE['memberId'],PRE['teamId'],PRE['templateId'],PRE['memberRevisionId'],'active')]
 inst=db.execute("""select id,instance_id,source_template_revision_id,revision_no,json_extract(config_json,'$.model.kind'),json_extract(config_json,'$.model.profileId'),json_extract(config_json,'$.model.model'),json_extract(config_json,'$.model.effort'),json_array_length(json_extract(config_json,'$.skills')),json_extract(review_json,'$.kind') from bot_instance_revisions""").fetchall()
 assert inst==[(PRE['memberRevisionId'],PRE['memberId'],PRE['templateRevisionId'],1,'profile',PRE['profileId'],'claude-opus-5-5','high',0,'none')]
 assert db.execute("select id,current_revision_id,json_extract(origin_json,'$.kind') from bot_templates where id=?",(PRE['templateId'],)).fetchall()==[(PRE['templateId'],PRE['templateRevisionId'],'local')]
 assert db.execute("select json_extract(origin_json,'$.kind'),count(*) from bot_templates group by json_extract(origin_json,'$.kind')").fetchall()==[('local',1),('official',6)]
 rows=db.execute('SELECT request_id,profile_id,model,effort,host_contract,profile_digest,state,stage,evidence_digest IS NULL,evidence_json IS NULL,invalidated_at IS NULL,invalidation_reason IS NULL,created_at,updated_at FROM bot_native_profile_probes').fetchall();assert len(rows)==1
 x=rows[0];assert x[:5]==(Q['requestId'],PRE['profileId'],'claude-opus-5-5','high','3e284ff7ba00bb59e480001fa466edb465aab6b75c0d524bc493495c890dcefc') and re.fullmatch('[a-f0-9]{64}',x[5])
 assert x[6]=='failed' and x[7]==expectedStage and x[8:12]==(1,1,1,1) and x[13]>=x[12]
 probe={'requestId':x[0],'profileId':x[1],'model':x[2],'effort':x[3],'hostContract':x[4],'profileDigest':x[5],'state':x[6],'exactSafeStage':expectedStage,'stageSHA':htxt(expectedStage),'stageBytes':len(expectedStage.encode()),'safeHTTP403':True,'expectedHTTP400Observed':False,'evidenceDigestNull':True,'evidenceJsonNull':True,'invalidationNull':True,'createdAt':x[12],'updatedAt':x[13],'actualFinalReadOnlyDatabaseEvidenceNotUI':True}
 assert htxt(expectedStage)=='ef9a744cf6704f81ed287b34a9acc146d7fa46b61308dba720c7e5854630fd04'
 assert db.execute("select count(*) from bot_native_profile_probes where state='verified' or evidence_digest is not null or evidence_json is not null").fetchone()[0]==0
 tools=[dict(zip(['id','kind','installed','login'],r)) for r in db.execute('select id,kind,installed,login from ai_tools order by id')];assert len(tools)==3 and all(t['login']=='none' for t in tools)
 epoch=db.execute('select owner_pid,owner_started_at from business_host_epochs').fetchall();assert epoch==[(70203,'darwin-proc-v1:1796773679:110237')]
 leases=db.execute('select state,owner_kind,count(*) from capability_resource_leases group by state,owner_kind').fetchall();assert leases==[('released','application-activation',4),('released','install',26),('released','ui',8)]
 operations=db.execute('select state,count(*) from capability_resource_operations group by state').fetchall();assert operations==[('committed',23)]
 resources=db.execute('select state,count(*) from capability_resources group by state').fetchall();assert resources==[('ready',21)]
 fkCount=sum(1 for _ in db.execute('pragma foreign_key_check')); assert fkCount==0
# Only check absence of two fixed synthetic fixture literals. Do not parse,
# display, archive or inspect raw SDK/provider/credential material.
raw=COPY.read_bytes();assert b'A011_B006_LOCAL_FIXTURE_RAW_HTTP400_SENTINEL_e0mkv0zt' not in raw and b'Local independent fixture safety stop; no retry' not in raw;del raw
assert sha(COPY)==expect['sha256'] and disk()==expect
assert not any(COPY.with_name(COPY.name+a).exists() for a in ['-wal','-shm','-journal'])
# Exact production source continuity for the safe stage, status projection
# and rendered panel; only static frozen source metadata, no active code.
root=Path('/private/tmp/willyou-bot-development.g3HVpS');f=root/'DEV101-source'; manifest=root/'DEV101-source-manifest.json';assert sha(manifest)==M['source']['sourceManifestSHA'];mf=read(manifest);ix={x['path']:x['sha256'] for x in mf['overlay']+mf['approvedAssets']}
files=['src/main/core/bots/native-profile-probe.ts','src/main/core/bots/native-profile-qualification.ts','src/main/core/agent/drivers/claude-managed-relay.ts','src/renderer/features/bots/native-profile-probe.tsx'];sourceProof={};repo='/Users/liubu/hx/4.uprxiao/SmartDD'
for rel in files:
 s=sha(f/rel)
 if rel in ix:assert s==ix[rel];kind='manifest overlay'
 else:assert s==hashlib.sha256(subprocess.check_output(['/usr/bin/git','-C',repo,'show',mf['head']+':'+rel])).hexdigest();kind='manifest exact baseline '
 sourceProof[rel]={'sha256':s,'lock':kind}
assert '已配置传输端返回 HTTP ' in (f/files[0]).read_text() and '具体错误原因未核' in (f/files[0]).read_text()
assert "state=?,stage=?,updated_at=? WHERE request_id=? AND state='running'" in (f/files[1]).read_text() and 'safeNativeProbeFailureDetail(error)' in (f/files[1]).read_text()
assert '{data?.detail??' in (f/files[3]).read_text()
visible=[{'relativePath':'evidence/actual/01-real-current-unverified-panel.png','observed':'actual project Team, same member instance V1, model+effort displayed as (目标，待实证), 1 configuration/capability awaiting verification; model and Skills selected; lower panel below fold'}, {'relativePath':'evidence/actual/02-actual-consent-one-confirmation.png','observed':'same current Profile/model/high; original unverified panel, actual confirmation button and cost warning, no project data, no project write or Skill grant'}, {'relativePath':'evidence/actual/failure-03-one-real-qualification-confirmation-and-safe-original-http400.png','observed':'same exact member/model: transient preparing independent synthetic materials (准备独立合成资料); selected methods (0); no visible final failed HTTP403 or HTTP400 or proof'}]
for x in visible:x['sha256']=sha(ROOT/x['relativePath'])
out={'schema':1,'identity':actual['identity'],'recordedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'basis':{'originalReadyManifestSHA':sha(E/'safe-ready-manifest.json'),'verifiedUnchangedOriginalPreparedFiles':checked,'mutablePhase':{'beforeSHA':next(f['sha256'] for f in M['files'] if f['path']=='driver/phase.json'),'afterSHA':sha(ROOT/'driver/phase.json'),'exactFinal':phase['stage']},'coordinatorPhysicalCloseSHA':sha(E/'coordinator-physical-close.json'),'actualResultSHA':sha(E/'actual-result.json'),'relayStateSHA':sha(E/'relay-state.json'),'sourceContinuity':sourceProof},'physical':{'appPID':70203,'appBirth':actual['exit']['originalBirth'],'appExit':actual['exit']['exit'],'relayPID':66838,'relayExit':0,'driverExit':1,'freshIndependentObservation':phys,'databaseBeforeAndAfter':expect,'privatePhysicalCopyDifferentInode':True,'copyReadOnlyImmutableQueryOnly':True,'quickCheck':'ok','foreignKeyViolations':fkCount,'leasesAllReleased':leases,'operationsCommitted':operations,'resourcesReady':resources,'allOriginalStopped':True},'actual':{'steps':[{k:s[k] for k in ['id','state','startedAt','endedAt']} for s in actual['steps']],'realUIInputs':labels,'qualificationExplicitConfirmations':1,'phaseSequence':['connectivity','qualification','closed-observation'],'relayAccepted':1,'relayRejected':1,'relayRejectCode':reject['code'],'relayUnknown':False,'fixedPingActual':{'http':200,'once':True,'requestSHA':ping['requestSHA'],'responseSHA':ping['responseSHA']},'firstQualificationTargetHTTP400Reached':False,'actualProbeDurable':probe,'provider':provider,'sourcePreconditions':PRE,'instanceRevisionV1ProfileAndSkills0':True,'countsAll170Tables':counts,'guardedCounts':{k:counts[k] for k in guarded},'toolCatalogueLoginOnly':tools,'hostEpochOwnerOriginal':{'pid':epoch[0][0],'birth':epoch[0][1]},'actualVerifiedQualificationRows':0,'zeroActualWorkTaskRunAndKeys':True,'externalRequests':0,'fixedSyntheticRawErrorLiteralsAbsent':True,'rendererErrors':0,'rawAppLogRetained':False,'realVisibleUI':visible,'finalHTTP403OrFinalFailedActuallyVisible':False},'rootCause':{'class':'local strict fixture rejected expected qualification before providing intended HTTP400; production persisted actually observed local HTTP403 numeric safe fact','actualRetainedCompositePredicate':'unexpected-model-or-finite-metadata','actualWireFieldValuesObserved':False,'noSpecificMismatchClaim':True,'noFixtureRelaxationOrRetry':True},'caseAdjudication':{'A011':'partial: actual original qualification initiated, real local safe failed/no-evidence host durable receipt; no target400 or Work prepare/accept/full U/I/E/S','B006':'partial: actual UI V1/target/unverified/confirmation/prepared transient, no final error UI or original multi-method selection/save/reopen/full preflight; no actual provider proof','newFormalWholeCases':0,'negativeGroupStop':True},'boundary':{'originalNeverOpenedBySQLite':True,'originalBytesPreserved':True,'newApp':0,'newCLI':0,'newListener':0,'newActualRequests':0,'noRawSDKOrCredentialReadOrArchive':True,'noNewCandidate':True,'noRetry':True}}
(A/'independent-e2-closed-a011-local-negative.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n');os.chmod(A/'independent-e2-closed-a011-local-negative.json',0o600)
print(json.dumps({'originalReleased':True,'probeState':probe['state'],'safeHTTP403':True,'probeEvidenceNull':True,'finalFailedUIObserved':False,'businessZeroTables':len(guarded),'formalWholeCases':0,'foreignKeyViolations':fkCount}))
