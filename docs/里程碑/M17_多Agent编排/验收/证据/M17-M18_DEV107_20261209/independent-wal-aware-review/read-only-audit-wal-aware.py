from pathlib import Path
import hashlib,json,sqlite3,sys,re,os,shutil,tempfile
out=Path(sys.argv[1]);assert out.resolve()==out and str(out).startswith('/private/tmp/willyou-dev107-failure-readonly-audit-')
roots=[Path('/private/tmp/willyou-dev107-draft-e.Sz5Ai9'),Path('/private/tmp/willyou-dev107-draft-e.IxIv1k')]
sha=lambda data:hashlib.sha256(data).hexdigest()
file_sha=lambda p:sha(p.read_bytes())
load=lambda p:json.loads(p.read_text())
canon=lambda v:sha(json.dumps(v,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode())

def identity_files(r):
 files=[]
 for suffix in ['', '-wal','-shm','-journal']:
  p=r/'userData'/('smartdd.db'+suffix)
  if p.exists():
   assert p.resolve()==p and not p.is_symlink(); st=p.stat(); files.append({'suffix':suffix,'dev':str(st.st_dev),'inode':str(st.st_ino),'size':st.st_size,'sha256':file_sha(p)})
 return files
reports=[]
for pos,r in enumerate(roots,1):
 assert r.resolve()==r
 result=load(r/'actual/result.json'); relay=load(r/'relay-receipt.json')
 assert result['sourceManifest']=='362ae174a2ea9638aff308944203a73dfb281c97c7761d071e8c0ab478c5c9b0' and result['asarSha256']=='11be45ba772c3acf8b1e175ce1f18317618bd1d12e5c28a395ef3709b9446439'
 assert result['caseStatus']=={'B010':'not-executed','B003':'not-executed'} and result['productionNativeQualification']==False
 assert not result['nativeSteps'] and not result['inputs']
 assert relay['outboundCount']==0 and not relay['events'] and relay['listenerClosed'] and relay['rejectedCount']==0
 assert not (r/'authority-current.json').exists()
 before=identity_files(r);db=r/'userData/smartdd.db';scratch=None;copyFacts=[]
 if pos==1:
  con=sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True)
 else:
  # Original v2 App did not prove a normal close and retained WAL/SHM.
  # immutable=1 on this Python SQLite shows the old checkpoint only. Never
  # mistake that for final counts or take a writable/locking open of the
  # original. Private exact byte copy of this one synthetic test data set,
  # audited only through explicit read-only projections; remove scratch.
  scratch=tempfile.TemporaryDirectory(prefix='single-use-wal-readcopy-',dir=out)
  sd=Path(scratch.name);sdb=sd/'smartdd.db'
  for fact in before:
   source=Path(str(db)+fact['suffix']);dest=Path(str(sdb)+fact['suffix']);shutil.copyfile(source,dest);dest.chmod(0o600)
   assert file_sha(dest)==fact['sha256'];copyFacts.append({'suffix':fact['suffix'],'exactCopiedBytesSha256':fact['sha256']})
  assert before==identity_files(r)
  con=sqlite3.connect(sdb.as_uri()+'?mode=ro',uri=True)
 con.row_factory=sqlite3.Row;con.execute('PRAGMA query_only=ON')
 def query(s,params=()):return [dict(row) for row in con.execute(s,params)]
 def val(s,params=()):return con.execute(s,params).fetchone()[0]
 tables=set(x['name'] for x in query("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'"))
 # Only explicit counts or identity fields. No SELECT of credential contents,
 # hint/reference strings, endpoint fields, model/system bodies, memory text,
 # or other private raw values. SQLite main and existing sidecar bytes are
 # hashed for immutability only; never checkpoint the original.
 selected=['projects','project_dirs','bot_templates','bot_template_revisions','bot_team_templates','bot_team_template_revisions','bot_teams','bot_instances','bot_instance_revisions','bot_rule_revisions','bot_group_conversations','bot_group_messages','bot_works','bot_requirement_revisions','bot_work_confirmations','bot_work_runs','bot_execution_attempts','bot_admissions','bot_native_profile_probes','bot_work_actor_bindings','bot_work_decisions','bot_plan_revisions','bot_plan_nodes','bot_artifacts','bot_artifact_versions','bot_memories','bot_memory_revisions','bot_memory_proposals','bot_content_objects','bot_content_operations','bot_budget_operations','bot_actual_results','ai_providers','ai_profiles','ai_run_configs','app_secrets','tasks','agent_tasks','agent_turns','agent_delegations','capability_runs','capability_resource_leases','capability_resource_operations','capability_skill_observations','capability_bridge_observations']
 assert all(t in tables for t in selected),set(selected)-tables
 counts={t:val('SELECT count(*) FROM '+t) for t in selected}
 leases=query('SELECT state,count(*) n FROM capability_resource_leases GROUP BY state ORDER BY state')
 resource_ops=query('SELECT state,count(*) n FROM capability_resource_operations GROUP BY state ORDER BY state')
 provider_presence=query('SELECT id,preset,auth_type,secret_ref IS NOT NULL AS has_secret_ref,identity_revision FROM ai_providers ORDER BY id')
 profile_presence=query('SELECT source,provider_id IS NOT NULL AS has_provider,count(*) AS n FROM ai_run_configs GROUP BY source,provider_id IS NOT NULL ORDER BY source')
 official=query("SELECT t.id,t.current_revision_id,r.digest,r.revision_no,t.origin_json FROM bot_templates t JOIN bot_template_revisions r ON r.id=t.current_revision_id WHERE json_extract(t.origin_json,'$.kind')='official' ORDER BY t.id")
 assert len(official)==6 and all(x['revision_no']==1 for x in official)
 # Origin metadata is the known official seed identity only, not config body.
 assert all(json.loads(x['origin_json'])['kind']=='official' for x in official)
 official_hash=canon(official)
 if pos==1:
  assert result['failure']['stage']=='isolated local fixtures before any actual upstream' and result['failure']['message']=='No execution/admission in this authoring fixture: capability_resource_leases'
  assert result['exit']['normal']=={'pid':78886,'code':0,'signal':None} and result['exit']['pidAfter'] is None
  assert counts['capability_resource_leases']>0 and counts['projects']==counts['bot_teams']==counts['bot_instances']==counts['bot_works']==counts['bot_memories']==0
 else:
  assert result['failure']['stage']=='independent current actual provider connection fixture' and result['failure']['message']=='Electron Runtime.evaluate timed out'
  assert result['exit']['pid']==82584 and result['exit']['normal'] is None and result['exit']['pidAfter'].startswith('82584 ')
  assert len(result['steps'])==1 and result['steps'][0]['id']=='actual product fixture only, no external call'
  assert official_hash==result['officialBaselineHash'],(official_hash,result['officialBaselineHash'])
 # Normal scoped startup leases can have terminal retained history; do not
 # conflate retained rows with actual active or native execution.
 assert all(x['state']=='released' for x in leases)
 assert counts['bot_templates']==counts['bot_template_revisions']==6 and counts['bot_team_templates']==counts['bot_team_template_revisions']==1
 for t in ['bot_work_runs','bot_execution_attempts','bot_admissions','bot_native_profile_probes','bot_work_confirmations','bot_work_actor_bindings','bot_plan_revisions','bot_artifacts','bot_actual_results','tasks','agent_tasks','agent_turns','agent_delegations','capability_runs','ai_providers','app_secrets']:
  assert counts[t]==0,(t,counts[t])
 # Read actual scope identities only, deliberately no original body values.
 projects=query('SELECT id FROM projects ORDER BY id')
 teams=query('SELECT id,project_id,group_id,state,config_revision,lead_instance_id,rule_revision_id,source_template_revision_id FROM bot_teams ORDER BY id')
 members=query("SELECT m.id,m.team_id,m.template_id,m.current_revision_id,m.state,r.revision_no,r.source_template_revision_id,r.digest,json_extract(r.review_json,'$.kind') AS review_kind,json_extract(r.review_json,'$.reviewerInstanceId') AS reviewer_instance_id FROM bot_instances m JOIN bot_instance_revisions r ON r.id=m.current_revision_id ORDER BY m.id")
 works=query('SELECT id,project_id,team_id,entry_kind,origin_id,state,current_revision_id,confirmation_id IS NOT NULL AS has_confirmation FROM bot_works ORDER BY id')
 memories=query('SELECT id,project_id,team_id,member_id,owner_kind,state,current_revision_id FROM bot_memories ORDER BY id')
 if pos==2:
  st=result['steps'][0];assert counts['projects']==2 and counts['project_dirs']==2 and counts['bot_teams']==1 and counts['bot_instances']==3 and counts['bot_works']==1 and counts['bot_memories']==2
  assert {p['id'] for p in projects}=={st['p1'],st['p2']}
  assert teams[0]['id']==st['sourceTeam'] and teams[0]['project_id']==st['p1'] and teams[0]['group_id']==st['sourceGroup'];assert set(m['id'] for m in members)==set(st['sourceMemberIds'])
  assert works[0]['project_id']==st['p1'] and works[0]['team_id']==teams[0]['id'] and works[0]['state']=='cancelled' and works[0]['has_confirmation']==0
  assert sorted(m['owner_kind'] for m in memories)==['private','team'] and all(m['project_id']==st['p1'] and m['team_id']==teams[0]['id'] for m in memories)
  primary=[m for m in members if m['review_kind']=='required'];assert len(primary)==1 and primary[0]['reviewer_instance_id'] in {m['id'] for m in members} and primary[0]['reviewer_instance_id']!=primary[0]['id'] and primary[0]['revision_no']==2
  assert next(m for m in memories if m['owner_kind']=='private')['member_id']==primary[0]['id']
  assert next(m for m in memories if m['owner_kind']=='team')['member_id'] is None
  # Prove immutable read includes committed WAL state (same actual postfixture
  # P1 IDs, not a stale main-file-only baseline), without mutating sidecars.
  assert any(x['suffix']=='-wal' and x['size']>0 for x in before)
 con.close();
 if scratch is not None:scratch.cleanup();assert not Path(scratch.name).exists()
 after=identity_files(r);assert before==after
 exitfile=(r/'driver.exit').read_text().strip();relayexit=(r/'relay.exit').read_text().strip()
 report={'root':str(r),'caseStatuses':result['caseStatus'],'failure':result['failure'],'resultSha256':file_sha(r/'actual/result.json'),'relaySha256':file_sha(r/'relay-receipt.json'),'driverExit':exitfile,'relayExit':relayexit,'actualAppRecordedExit':result['exit']['normal'],'appPid':result['exit']['pid'],'appPidStillAtDriverFinal':result['exit']['pidAfter'] is not None,'parentLaterReportsExactPidAbsent':True,'noActualInputOrNativeAction':True,'actualOutboundCount':relay['outboundCount'],'relayClosed':relay['listenerClosed'],'authorityNeverArmed':True,
 'originalFilesUnchanged':True,'readMode':'immutable original v1' if pos==1 else 'temporary byte-exact copy of original DB/WAL/SHM; mode=ro/query_only; copy removed','scratchCopyFacts':copyFacts,'fileIdentities':before,'totalUserTables':len(tables),'safeCounts':counts,'leaseStates':leases,'resourceOperationStates':resource_ops,'providerIdentityAndPresenceOnly':provider_presence,'profileSourceCountsOnly':profile_presence,'officialBaselineDigest':official_hash,
 'projectIds':projects,'teamIdentities':teams,'memberIdentities':members,'workIdentities':works,'memoryIdentities':memories,'scope':'only exact current independent synthetic roots, no raw credential/body read or output; OS keychain effect/normal exit not inferred'}
 reports.append(report)
# Raw private stack sample is not archived, only allowlisted safe function
# symbols and its original SHA. Do not print any raw frames, thread text,
# addresses, process environment, arguments, or credentials.
raw=roots[1]/'owned-stack-sample.private.txt'
allowed=['SecItemAdd','SecKeychainItemCreateFromContent','makeLoginAuthUI','AuthorizationCopyRights','xpc_connection_send_message_with_reply_sync']
symbols=[]
for lineno,line in enumerate(raw.read_text(errors='replace').splitlines(),1):
 matched=[sym for sym in allowed if re.search(r'(?<![A-Za-z0-9_])'+re.escape(sym)+r'(?![A-Za-z0-9_])',line)]
 if matched:symbols.append({'line':lineno,'symbols':matched})
assert all(any(sym in x['symbols'] for x in symbols) for sym in allowed),symbols
stack={'sourceSha256':file_sha(raw),'sourceBytes':raw.stat().st_size,'allowlistedFunctionEvidenceOnly':symbols,'noRawStackArchived':True,'conclusion':'original owned App sampled synchronous authorization wait in macOS Security/Keychain stack; no actual user security prompt accepted or keychain persistence/clean exit proved'}
(out/'safe-stack-functions.json').write_text(json.dumps(stack,ensure_ascii=False,indent=2)+'\n')
summary={'schema':'dev107-b003-b010-independent-readonly-failures-v1','reports':reports,'safeStackFileSha256':file_sha(out/'safe-stack-functions.json'),
'conclusion':'Both case original E steps unexecuted. v1 observer incorrectly treated retained released startup lease rows as native active. v2 actual product fixture established original P1 IDs/cancelled historical draft/review/private-team memory, then local provider save stalled in system authorization before exact relay phase 0 was armed. No true connectivity or draft request issued; no provider/profile qualification or template copy/adoption/team copy. No normal v2 App exit or OS Keychain side effect inferred. Preserve v2 DB/WAL/SHM unchanged and no restart/replay.'}
(out/'independent-readonly-failures.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
for a in reports:print(a['root'],{'counts':{k:a['safeCounts'][k] for k in ['projects','bot_teams','bot_instances','bot_works','bot_memories','bot_templates','ai_providers','ai_profiles','ai_run_configs','app_secrets','capability_runs','capability_resource_leases']},'leases':a['leaseStates'],'files':[x['suffix'] or 'db' for x in a['fileIdentities']],'appNormal':a['actualAppRecordedExit'],'relay0':a['actualOutboundCount'],'unchanged':a['originalFilesUnchanged']})
print('safeStackSha',file_sha(out/'safe-stack-functions.json'),'reportSha',file_sha(out/'independent-readonly-failures.json'))
