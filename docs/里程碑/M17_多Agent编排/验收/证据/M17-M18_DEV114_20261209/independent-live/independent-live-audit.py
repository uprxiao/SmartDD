"""Independent immutable read-only audit of DEV114 private synthetic DB.
Do not select auth/secret tables, raw messages, prompts, plan/role bodies."""
import hashlib,json,os,shutil,sqlite3,stat,sys
from pathlib import Path
source=Path('/private/tmp/willyou-dev114-estimate.Wtk80j/live-v2')
private=Path('/private/tmp/wy114-live-adjudication.7xRsBF')
dest=private/'private-db-nonarchive.sqlite'
assert (source/'driver.exit').read_text().strip()=='0' and (source/'relay.exit').read_text().strip()=='0'
orig=source/'synthetic-private.sqlite'
s0=orig.lstat()
assert stat.S_ISREG(s0.st_mode) and not orig.is_symlink()
for suffix in ['-wal','-shm','-journal']:assert not Path(str(orig)+suffix).exists()
hashfile=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
origsha=hashfile(orig)
assert not dest.exists()
shutil.copyfile(orig,dest);dest.chmod(0o400)
assert hashfile(dest)==origsha and orig.lstat().st_ino==s0.st_ino and hashfile(orig)==origsha
safe=json.loads((source/'driver-safe-result.json').read_text())
relay=json.loads((source/'relay-state.json').read_text())
p=safe['profile']; b=safe['budgetPreflight']; r=safe['run']; t=safe['turn']; e=safe['estimate']; obs=e['receipt']['observation']
c=sqlite3.connect(dest.as_uri()+'?mode=ro&immutable=1',uri=True)
c.row_factory=sqlite3.Row
c.execute('PRAGMA query_only=ON')
# Exact allowed metadata columns. JSON extraction is SELECT-only; never return a
# whole candidate, config, event payload, full raw native output or role/plan.
columns={
 'ai_run_configs':{'profile_id','source','provider_id','tool_id','logged_out','default_model','models'},
 'ai_tools':{'id','kind','version','installed'},
 'ai_providers':{'id','identity_revision','preset','models'},
 'agent_bindings':{'binding_id','task_id','driver_id','profile_id','native_id','native_confirmed_at'},
 'capability_runs':{'run_id','task_id','binding_id','generation','driver_id','state','pid','process_started_at','ended_at'},
 'agent_turns':{'turn_id','task_id','run_id','native_turn_id','status','started_at','ended_at'},
 'agent_tasks':set(),
 'agent_events':{'seq','task_id','event_type','payload'},
 'bot_launch_preparations':{'id','work_id','client_request_id','state','receipt_id','reject_reason','work_run_id','expected_config_digest','candidate_digest','candidate_json','checks_json'},
 'bot_plan_revisions':{'id','work_id','state','plan_digest','source_task_id','source_run_id','source_turn_id','sealed_run_id'},
 'bot_budget_revisions':{'id','work_id','ordinal','policy_json','actor_ref'},
 'bot_works':{'id','state','confirmation_id'},
 'bot_work_runs':set(),'bot_execution_attempts':set(),'bot_admissions':set(),'bot_budget_operations':set(),'bot_native_profile_probes':set(),
 'json_each':{'key','value','type','atom','id','parent','fullkey','path','json','root'},
 'sqlite_master':{'type','name','tbl_name','rootpage','sql'}
}
seen=set()
def authorizer(action,a1,a2,db,trigger):
 if action in (sqlite3.SQLITE_SELECT,sqlite3.SQLITE_RECURSIVE):return sqlite3.SQLITE_OK
 if action==sqlite3.SQLITE_FUNCTION and (a2 or '').lower() in {'json_extract','json_type','count','coalesce','exists'}:return sqlite3.SQLITE_OK
 if action==sqlite3.SQLITE_READ and a1 in columns and (a2 in columns[a1] or a2==''):
  seen.add((a1,a2));return sqlite3.SQLITE_OK
 return sqlite3.SQLITE_DENY
c.set_authorizer(authorizer)
def one(q,args=()):
 vals=c.execute(q,args).fetchall();assert len(vals)==1,(len(vals),'unexpected rows');return dict(vals[0])
def rows(q,args=()):return [dict(x) for x in c.execute(q,args)]
try:
 profile=one("""SELECT c.profile_id,c.source,c.provider_id,c.tool_id,c.logged_out,c.default_model,
    t.kind,t.version,t.installed,p.identity_revision,p.preset,
    EXISTS(SELECT 1 FROM json_each(c.models) x WHERE x.value=?) AS target_selected,
    EXISTS(SELECT 1 FROM json_each(p.models) x WHERE json_extract(x.value,'$.id')=? AND json_extract(x.value,'$.availability.claude')='available') AS offering_available
    FROM ai_run_configs c JOIN ai_tools t ON t.id=c.tool_id JOIN ai_providers p ON p.id=c.provider_id WHERE c.profile_id=?""",(p['model'],p['model'],p['id']))
 assert profile['source']=='provider' and profile['provider_id']==p['providerId'] and profile['identity_revision']==p['providerRevision']
 assert profile['profile_id']==p['id']==r['originalProfileId']==b['actualConfiguredProfileId']
 assert profile['tool_id']==p['toolId'] and profile['installed'] and profile['kind']=='claude' and not profile['logged_out']
 assert profile['target_selected'] and profile['offering_available']
 actual=one("""SELECT r.run_id,r.task_id,r.binding_id,r.generation,r.driver_id,r.state AS run_state,r.pid,r.process_started_at,r.ended_at IS NOT NULL AS run_ended,
 b.profile_id,b.native_id,b.native_confirmed_at IS NOT NULL AS native_confirmed,t.turn_id,t.native_turn_id,t.status,t.started_at IS NOT NULL AS turn_started,t.ended_at IS NOT NULL AS turn_ended
 FROM capability_runs r JOIN agent_bindings b ON b.binding_id=r.binding_id AND b.task_id=r.task_id
 JOIN agent_turns t ON t.run_id=r.run_id AND t.task_id=r.task_id WHERE r.run_id=? AND t.turn_id=?""",(r['runId'],t['turnId']))
 assert actual['task_id']==r['taskId'] and actual['binding_id']==r['bindingId'] and actual['generation']==r['generation']
 assert actual['driver_id']=='claude-sdk' and actual['profile_id']==p['id'] and actual['native_id']==obs['nativeSessionId']
 assert actual['status']=='completed' and actual['native_turn_id']==t['nativeTurnId'] and actual['run_ended'] and actual['turn_started'] and actual['turn_ended'] and actual['native_confirmed']
 event=one("""SELECT seq,
 json_extract(payload,'$.runId') AS run_id,json_extract(payload,'$.bindingId') AS binding_id,
 json_extract(payload,'$.generation') AS generation,json_extract(payload,'$.nativeTurnId') AS native_turn_id,
 json_extract(payload,'$.dispatchSeq') AS dispatch_seq,json_extract(payload,'$.startedSeq') AS started_seq,
 json_extract(payload,'$.observation.nativeSessionId') AS native_session_id,json_extract(payload,'$.observation.nativePromptUuid') AS native_prompt_uuid,
 json_extract(payload,'$.observation.nativeResultUuid') AS native_result_uuid,json_extract(payload,'$.observation.digest') AS digest,
 json_extract(payload,'$.observation.rawDigest') AS raw_digest,json_extract(payload,'$.observation.baseline') AS baseline,
 json_extract(payload,'$.observation.resultIndex') AS result_index,
 json_extract(payload,'$.observation.usage.estimateMicros') AS estimate_micros,json_extract(payload,'$.observation.usage.tokens') AS tokens,
 json_extract(payload,'$.observation.usage.currency') AS currency,json_extract(payload,'$.observation.totals.models[0].costBasis') AS cost_basis,
 json_extract(payload,'$.observation.totals.models[0].model') AS model
 FROM agent_events WHERE task_id=? AND event_type='turn.client-estimate-observed' AND json_extract(payload,'$.turnId')=?""",(r['taskId'],t['turnId']))
 assert event['run_id']==r['runId'] and event['binding_id']==r['bindingId'] and event['generation']==r['generation']
 assert event['native_session_id']==obs['nativeSessionId'] and event['native_prompt_uuid']==obs['nativePromptUuid'] and event['native_result_uuid']==obs['nativeResultUuid']
 assert event['native_turn_id']==t['nativeTurnId'] and event['digest']==obs['digest'] and event['raw_digest']==obs['rawDigest']
 assert (event['estimate_micros'],event['tokens'],event['currency'],event['cost_basis'],event['model'])==(2104,466,'USD','list',p['model'])
 assert event['baseline']=='fresh-query' and event['result_index']==0 and event['dispatch_seq']<event['started_seq']<event['seq']<t['terminalSeq']
 end=one("SELECT seq,json_extract(payload,'$.status') AS status FROM agent_events WHERE task_id=? AND event_type='turn.ended' AND json_extract(payload,'$.turnId')=?",(r['taskId'],t['turnId']))
 assert end['seq']==t['terminalSeq'] and end['status']=='completed'
 launch=one("""SELECT id,work_id,client_request_id,state,receipt_id,reject_reason,work_run_id,expected_config_digest,candidate_digest,
 json_extract(candidate_json,'$.proof.executionFactsDigest') AS facts_digest,
 json_extract(candidate_json,'$.team.leadInstanceId') AS lead_member,
 json_extract(candidate_json,'$.plan.id') AS plan_id,
 candidate_json IS NOT NULL AS candidate_present
 FROM bot_launch_preparations WHERE id=?""",(b['prepareId'],))
 assert launch['work_id']==b['workId'] and launch['client_request_id']==b['requestId'] and launch['state']=='rejected' and launch['work_run_id'] is None
 assert launch['reject_reason']=='preflight-blocked' and launch['receipt_id']
 checks=rows("""SELECT json_extract(x.value,'$.key') AS key,json_extract(x.value,'$.state') AS state,
 CASE WHEN json_extract(x.value,'$.key')='budget' THEN json_extract(x.value,'$.actual') ELSE NULL END AS budget_actual
 FROM bot_launch_preparations q,json_each(q.checks_json) x WHERE q.id=?""",(b['prepareId'],))
 assert len(checks)==10
 check=next(x for x in checks if x['key']=='budget')
 assert check['state']=='blocked' and check['budget_actual']==b['budgetCheck']['actual']
 # Only identifiers of selected model in actual candidate; avoid raw body.
 members=rows("""SELECT json_extract(x.value,'$.id') AS member_id,json_extract(x.value,'$.revisionId') AS revision_id,
 json_extract(x.value,'$.config.model.kind') AS kind,json_extract(x.value,'$.config.model.profileId') AS profile_id,
 json_extract(x.value,'$.config.model.model') AS model,json_extract(x.value,'$.config.model.effort') AS effort
 FROM bot_launch_preparations q,json_each(q.candidate_json,'$.team.allMemberBindings') x WHERE q.id=?""",(b['prepareId'],))
 lead=[x for x in members if x['member_id']==launch['lead_member']]
 lead_exact=len(lead)==1 and (lead[0]['kind'],lead[0]['profile_id'],lead[0]['model'],lead[0]['effort'])==('profile',p['id'],p['model'],p['effort'])
 plan=one("SELECT id,work_id,state,plan_digest,source_task_id,source_run_id,source_turn_id,sealed_run_id FROM bot_plan_revisions WHERE id=?",(b['planId'],))
 prep=one("""SELECT r.driver_id,r.state AS run_state,b.profile_id,t.status AS turn_status,t.native_turn_id IS NOT NULL AS native_present
 FROM capability_runs r JOIN agent_bindings b ON b.binding_id=r.binding_id
 JOIN agent_turns t ON t.run_id=r.run_id WHERE r.run_id=? AND r.task_id=? AND t.turn_id=?""",(plan['source_run_id'],plan['source_task_id'],plan['source_turn_id']))
 assert plan['work_id']==b['workId'] and plan['sealed_run_id'] is None
 assert prep['profile_id']==p['id'] and prep['turn_status']=='completed'
 pol=one("""SELECT ordinal,actor_ref,json_extract(policy_json,'$.hardMoneyLimit.currency') AS currency,
 json_extract(policy_json,'$.hardMoneyLimit.maxMicros') AS max_micros,
 json_extract(policy_json,'$.maxManagedTurns') AS max_turns,json_extract(policy_json,'$.estimateLimit') AS estimate_limit
 FROM bot_budget_revisions WHERE work_id=?""",(b['workId'],))
 assert (pol['actor_ref'],pol['currency'],pol['max_micros'],pol['max_turns'],pol['estimate_limit'])==('local-user','USD',1000000,None,None)
 work=one("SELECT state,confirmation_id IS NOT NULL AS confirmed FROM bot_works WHERE id=?",(b['workId'],))
 counts={name:one("SELECT count(*) AS n FROM "+name)['n'] for name in ['agent_tasks','capability_runs','agent_turns','bot_work_runs','bot_execution_attempts','bot_admissions','bot_budget_operations','bot_native_profile_probes']}
 assert counts==b['after']==b['before']
 assert not any(counts[n] for n in ['bot_work_runs','bot_execution_attempts','bot_admissions','bot_budget_operations','bot_native_profile_probes'])
 assert one("SELECT count(*) AS n FROM capability_runs WHERE ended_at IS NULL")['n']==0
 projection={
 'scope':'Independent byte-copy immutable read-only SELECT of named safe fields only. No account/secret/auth/raw content tables.',
 'sourceSafeResultSha256':hashfile(source/'driver-safe-result.json'),'relaySha256':hashfile(source/'relay-state.json'),
 'syntheticDbSha256':origsha,'normalCopiedClosedNoSidecars':True,
 'driverExit':int((source/'driver.exit').read_text()),'relayExit':int((source/'relay.exit').read_text()),
 'profile':{'providerSource':profile['source'],'providerRevision':profile['identity_revision'],'toolVersion':profile['version'],'toolKind':profile['kind'],
   'sameActualProfileAndProvider':True,'targetSelected':bool(profile['target_selected']),'offeringAvailable':bool(profile['offering_available']),'observationDigestEqualsDriverPreflight':p['currentObservationDigest']==b['profileDigest'],
   'explicitActualNativeToolVersionAndModel':safe['actualVersion'],'target':p['model'],'requestedEffort':p['effort'],'workerRealKeyPresent':safe['realKeyPresentInWorker'],'onlyLocalTokenCipherFixture':p['onlyLocalTokenCipherFixture']},
 'actualOrdinaryRun':{'verifiedExactProfileNativeRunTurnAndReceipt':True,'runState':actual['run_state'],'runEnded':bool(actual['run_ended']),'nativeTurnTerminal':actual['status'],
    'actualReportedUsage':{'estimateMicros':event['estimate_micros'],'tokens':event['tokens'],'currency':event['currency'],'costBasis':event['cost_basis'],'model':event['model'],
        'rawDigest':event['raw_digest'],'receiptDigest':event['digest'],'freshQuery':True,'estimateEventSeq':event['seq'],'actualTerminalSeq':end['seq']},
    'estimateValidAccordingToOriginalProduct':e['valid'],'conflicted':e['conflicted'],'actualChargeProven':False},
 'preflight':{'oneOriginalReceiptRejected':True,'originalReceiptSameAccordingToDriver':b['receiptSame'],
      'candidatePresent':bool(launch['candidate_present']),'allCandidateDigestFieldsPresent':all(isinstance(launch[n],str) and len(launch[n])==64 for n in ['expected_config_digest','candidate_digest','facts_digest']),
      'actualExecutionFactsDigestPresentInDb':isinstance(launch['facts_digest'],str) and len(launch['facts_digest'])==64,
      'driverProjectionExecutionFactsDigestWasNull':b['executionFactsDigest'] is None,
      'exactLeadMemberCurrentActualProfileTarget':lead_exact,'candidateMembers':len(members),
      'planExactCandidateReferenced':launch['plan_id']==plan['id'],'planState':plan['state'],'controlledPlanPreparation':b['preparationCandidateControlled'],
      'controlledPlanSameProfile':prep['profile_id']==p['id'],'noActualQualification':not b['actualNativeQualificationIssued'],'hardPolicy':pol,'budgetCheck':check,
      'otherCheckStates':{x['key']:x['state'] for x in checks if x['key']!='budget'},'noWorkRun':launch['work_run_id'] is None,
      'actualZeroNewIssuanceByOriginalBeforeAfterLedger':counts==b['before']==b['after'],'safeCounts':counts,'workConfirmedNoRun':bool(work['confirmed']) and work['state']=='confirmed'},
 'relay':{'sameRunIdentity':safe['identity']==relay['identity'],'upstreamCount':relay['upstreamCount'],'livePing':relay['livePing'],'liveGenerationHttpAttempts':relay['liveGeneration'],
      'allRequestsSynthetic':relay['allRequestsSynthetic'],'closed':relay['closed'],
      'safeStatuses':[{'sequence':z['seq'],'kind':z['kind'],'status':z['status'],'forwarded':z['forwarded'],'complete':z['complete'],'sseMessageStop':z['sseMessageStop'],'credentialEchoAbsent':z['credentialEchoAbsent']} for z in relay['requests']]},
 'actualPackagedAppRun':safe['actualApp'],
 'allowedSelectTablesUsed':sorted(set(x[0] for x in seen))
 }
 assert projection['preflight']['candidatePresent'] and projection['preflight']['allCandidateDigestFieldsPresent'] and lead_exact and projection['preflight']['planExactCandidateReferenced']
 assert projection['preflight']['workConfirmedNoRun']
finally:
 c.close()
assert hashfile(orig)==origsha==hashfile(dest) and orig.lstat().st_ino==s0.st_ino
for suffix in ['-wal','-shm','-journal']:assert not Path(str(orig)+suffix).exists()
projection['sourceAndCopyBytesUnchangedAfterRead']=True
projection['sourceDbPhysicalInodeUnchanged']=True
# Copy is test material only, not an archive item. Remove exact owned copy.
dest.unlink()
(private/'independent-live-projection.json').write_text(json.dumps(projection,ensure_ascii=False,indent=2)+'\n')
print('safe independent projection passed; no actual App in this round')

