#!/usr/bin/env python3
"""DEV33 resume2 post-hoc, exact synthetic Work only; never copy DB or read secrets/native logs."""
import pathlib,sqlite3,json,hashlib,base64,datetime,collections,os
R=pathlib.Path(pathlib.Path('/private/tmp/willyou-bot-development-current-root').read_text().strip())
D=pathlib.Path(__file__).resolve().parent
W='f33bc6ee-dd21-4e10-b162-05d0029f281d';TASK='7baed907-70b6-46cf-81ae-ccf268fc7c4c'
T='0d768408-c496-4edb-a2c2-cbca21434aec';RUN='fa967221-9efe-4995-af1d-dcf27791130b'
def sha(b):return hashlib.sha256(b).hexdigest()
def canon(v):return sha(json.dumps(v,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode())
def meta(p):return {'path':str(p),'bytes':p.stat().st_size,'sha256':sha(p.read_bytes())}
def stat(f):
 s=f.stat();return {'device':s.st_dev,'inode':s.st_ino,'bytes':s.st_size,'mtimeNs':s.st_mtime_ns}
def write(p,v):(D/p).write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
d=R/'DEV32-real-group-bridge/isolated-app-data';db=d/'smartdd.db';s0=stat(db)
assert not pathlib.Path(str(db)+'-wal').exists() and not pathlib.Path(str(db)+'-shm').exists()
c=sqlite3.connect('file:'+str(db)+'?mode=ro&immutable=1',uri=True);c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON')
def rows(q,data=()):return [dict(x) for x in c.execute(q,data)]
def one(q,data=()):
 v=rows(q,data);assert len(v)==1,(q,len(v));return v[0]
result=R/'DEV33-real-document-work-resume2/result.json';j=json.loads(result.read_text())
assert len(j['steps'])==4 and [s['state'] for s in j['steps']]==['observed-pass']*3+['observed-fail']
assert (R/'DEV33-real-app-resume2-run/exit').read_text().strip()=='1'
exe=pathlib.Path(j['executable']);asar=exe.parent.parent/'Resources/app.asar'
assert j['asarSHA256']==sha(asar.read_bytes())==(R/'DEV33-real-app-resume2-run/asar.sha256').read_text().strip()
assert j['launches'][0]['info']['packaged'] is True and j['launches'][0]['info']['data']==str(d)
assert j['exits'][0]['exit']=={'pid':14810,'code':0,'signal':None} and j['exits'][0]['rendererErrors']==[] and j['exits'][0]['requestError'] is None
bridge=j['externalSyntheticBridge'];assert bridge['fixture']=={'stage':'preparation','proxyClosed':True,'cipherRestored':1}
counts=collections.Counter((v['stage'],v['status']) for v in bridge['traffic'])
assert counts=={('qualification',200):20,('qualification',400):6,('preparation',200):3}
assert all(v['path']=='/v1/messages' and v['model']=='claude-opus-5-5' and v['effort']=='high' for v in bridge['traffic'])
w=one('SELECT id,project_id,team_id,entry_kind,origin_id,source_task_id,directory_id,create_request_id,create_intent_digest,state,current_revision_id,confirmation_id,created_at FROM bot_works WHERE id=?',(W,))
rev=one('SELECT id,work_id,revision_no,saved_at,content_id,content_json,digest FROM bot_requirement_revisions WHERE work_id=? AND id=?',(W,w['current_revision_id']))
con=one('SELECT id,work_id,requirement_revision_id,requirement_digest,actor_ref,confirmed_at FROM bot_work_confirmations WHERE work_id=? AND id=?',(W,w['confirmation_id']))
content=json.loads(rev.pop('content_json'));assert w['state']=='confirmed' and w['entry_kind']=='group' and con['actor_ref']=='local-user'
assert (con['requirement_revision_id'],con['requirement_digest'])==(rev['id'],rev['digest'])
assert canon({'title':content['title'],'workTypeId':content['workTypeId'],'bodyDigest':content['content']['digest'],'attachments':[],'acceptanceCriteria':content['acceptanceCriteria']})==rev['digest']
assert content['title']=='DEV33 独立合成库存核对卡' and len(content['acceptanceCriteria'])==1 and content['attachments']==[]
correct='库存差额：-3 件';misread='库存周项：-3 件';reviewLiteral='合成库存核对卡原版本'
assert correct in content['acceptanceCriteria'][0]['description'] and reviewLiteral in content['acceptanceCriteria'][0]['description']
actor=one('SELECT id,work_id,instance_id,instance_revision_id,task_id,phase,work_run_id,node_key,state,created_at FROM bot_work_actor_bindings WHERE work_id=? AND task_id=?',(W,TASK))
assert actor['phase']=='preparation' and actor['work_run_id'] is None and actor['node_key'] is None
turn=one("SELECT turn_id,task_id,run_id,client_input_id,json_extract(input_ref,'$.text') text,source_kind,status,native_turn_id,accepted_at,started_at,ended_at,error_code FROM agent_turns WHERE task_id=? AND turn_id=?",(TASK,T))
assert turn['run_id']==RUN and turn['status']=='failed' and turn['source_kind']=='system' and turn['error_code']=='API Error: stream interrupted'
assert turn['client_input_id']=='bot-prep-'+canon({'workId':W,'requirement':rev['id']})[:40]
assert c.execute('SELECT COUNT(*) FROM agent_turns WHERE task_id=?',(TASK,)).fetchone()[0]==1
binding=one('SELECT binding_id,task_id,driver_id,profile_id,native_id,native_confirmed_at FROM agent_bindings WHERE task_id=?',(TASK,))
run=one('SELECT run_id,task_id,pid,state,started_at,ended_at,error_code,owner_instance_id,owner_pid,owner_started_at,binding_id,generation,driver_id,launch_plan_hash FROM capability_runs WHERE task_id=? AND run_id=?',(TASK,RUN))
assert run['binding_id']==binding['binding_id'] and run['owner_pid']==14810 and run['generation']==1 and run['state']=='stopped'
assert turn['native_turn_id']==binding['native_id']+':1' and binding['native_confirmed_at']
# Only the exact, declared synthetic qualification proof, not secret or provider settings.
qstep=j['steps'][2]['details'];qual=one('SELECT request_id,profile_id,model,effort,profile_digest,host_contract,state,stage,evidence_json,evidence_digest,created_at,updated_at,invalidated_at FROM bot_native_profile_probes WHERE request_id=?',(qstep['requestId'],))
qe=json.loads(qual.pop('evidence_json'));assert qe==qstep['evidence'] and canon(qe)==qstep['digest']==qual['evidence_digest'] and qual['state']=='verified'
assert qual['profile_id']==binding['profile_id']==j['steps'][0]['details']['profileId'] and qual['model']=='claude-opus-5-5' and qual['effort']=='high'
qual['evidenceSubset']={k:qe[k] for k in ('driverId','profileRuntimeFingerprint','version','executableDigest','nativeSessionId','automatic','manual','postEventReads','effectBeforeCurrentDenied','invalidatedPriorRead','restoredSession','pageCount','originalExits')}
qual['counts']={k:len(qe[k]) for k in ('turns','readReceipts','submissions')}
events=rows("SELECT seq,event_type,payload,created_at FROM agent_events WHERE task_id=? AND event_type IN ('managed_context.receipt','managed_context.launch_observed','managed_context.transport','turn.ended','bot.admission.released','run.ended') ORDER BY seq",(TASK,))
for x in events:x['payload']=json.loads(x['payload'])
launch,=([x for x in events if x['event_type']=='managed_context.launch_observed'])
assert launch['payload']['runId']==RUN and launch['payload']['bindingId']==binding['binding_id'] and launch['payload']['capabilityProofId']==qual['request_id'] and launch['payload']['capabilityProofDigest']==qual['evidence_digest']
assert launch['payload']['profileRuntimeFingerprint']==qe['profileRuntimeFingerprint'] and launch['payload']['executableDigest']==qe['executableDigest'] and launch['payload']['version']==qe['version']
receipts=[x for x in events if x['event_type']=='managed_context.receipt'];assert [x['seq'] for x in receipts]==[18,24,27,30,33]
ctx=receipts[0]['payload'];assert ctx['source']=='current-read' and ctx['contractRef']=='lead:'+actor['id']
assert ctx['capabilityProofId']==qual['request_id'] and ctx['capabilityProofDigest']==qual['evidence_digest']
assert ctx['roleBundleDigest']==next(x['payload']['transport']['roleBundleDigest'] for x in events if x['event_type']=='managed_context.transport')
for e in receipts:
 p=e['payload'];assert [p[k] for k in ('taskId','runId','bindingId','generation','nativeSessionId','turnId','nativeTurnId')]==[TASK,RUN,binding['binding_id'],1,binding['native_id'],T,turn['native_turn_id']]
# Only exact known business tool output items; all are read_current and read_input.
# Do not read raw native transcript, model traces, profile settings, or other tasks.
tools=rows("SELECT item_id,ordinal,run_id,terminal_state,json_extract(payload_ref,'$.name') name,json_extract(payload_ref,'$.input') input_json,json_extract(payload_ref,'$.output') output_json,json_extract(payload_ref,'$.nativeReceipt') native_receipt FROM agent_items WHERE task_id=? AND turn_id=? AND type='tool_call' ORDER BY ordinal",(TASK,T))
assert len(tools)==5 and all(z['run_id']==RUN and z['terminal_state']=='completed' for z in tools)
assert [z['name'].rsplit('__',1)[-1] for z in tools]==['wy_work_context']+['wy_work_input']*4
out=json.loads(tools[0].pop('output_json'));nr=json.loads(tools[0].pop('native_receipt'))
assert nr['complete'] is True and nr['status']=='completed'
assert out['ref']==ctx['contractRef'] and out['digest']==ctx['contractDigest']==sha(out['markdown'].encode()) and out['contextReceiptId']==ctx['receiptId'] and out['inputs']==ctx['requiredInputs']
context_summary={'itemId':tools[0]['item_id'],'nativeReceiptStatus':nr['status'],'nativeReceiptComplete':True,'actualBytes':len(out['markdown'].encode()),'hashVerified':True,'receipt':receipts[0],'sourceTool':tools[0]['name']}
raws={};input_checks=[]
for ref,receipt,tool in zip(ctx['requiredInputs'],receipts[1:],tools[1:]):
 p=receipt['payload']; x=json.loads(tool.pop('output_json'));n=json.loads(tool.pop('native_receipt'));ti=json.loads(tool.pop('input_json'))
 assert n['source']=='claude-result' and n['status']=='completed' and n['complete'] is True
 assert ti=={'ref':ref['ref'],'offset':0} and x['ref']==ref['ref']==p['inputRef']
 assert x['digest']==ref['digest']==p['inputDigest'] and x['mime']==ref['mime']==p['mime']
 raw=base64.b64decode(x['base64'],validate=True); text=raw.decode('utf-8',errors='strict')
 assert sha(raw)==ref['digest'] and len(raw)==x['totalBytes']==p['totalBytes']==p['bytes']
 assert x['offset']==p['offset']==0 and x['nextOffset'] is None and x['receiptId']==p['receiptId'] and p['contextReceiptId']==ctx['receiptId']
 assert p['source']=='input-read' and p['complete'] is True and p['mode']==x['mode']=='full-read'
 raws[ref['ref']]=raw
 input_checks.append({'ref':ref['ref'],'nativeToolItemId':tool['item_id'],'toolOrdinal':tool['ordinal'],'sourceTool':tool['name'],'nativeReceiptStatus':n['status'],'nativeReceiptComplete':True,'exactBytes':len(raw),'sha256':sha(raw),'decodedUtf8Strict':True,'originalReceipt':receipt})
assert [x['exactBytes'] for x in input_checks]==[642,704,2,1794]
req=raws['requirement:'+rev['id']];ac=raws['acceptance:'+rev['id']]
assert correct in req.decode() and correct in ac.decode() and misread not in req.decode() and misread not in ac.decode()
accepted=json.loads(ac);assert accepted['revision']==rev['id'] and accepted['digest']==rev['digest'] and accepted['confirmed']=={'id':con['id'],'revisionId':rev['id'],'requirementDigest':rev['digest'],'actorRef':'local-user','confirmedAt':con['confirmed_at']} and accepted['acceptanceCriteria']==content['acceptanceCriteria']
assert json.loads(raws['role-defaults'])==[]
roles=json.loads(raws['role-directory']);assert len(roles)==3
role_summary=[{k:r[k] for k in ('id','revisionId','roles','review','availableOfficialMethods')} for r in roles]
assert roles[0]['id']==actor['instance_id'] and roles[0]['revisionId']==actor['instance_revision_id']
assert roles[1]['review']=={'kind':'required','reviewerInstanceId':roles[2]['id']}
# Canonical exact synthetic physical requirement, no recursive path traversal.
cref=content['content']
co=one("SELECT o.owner_kind,o.owner_id,o.project_id,o.content_kind,o.digest,o.bytes,p.state FROM bot_content_objects o JOIN bot_content_operations p ON p.id=o.operation_id WHERE o.id=? AND o.owner_id=?",(cref['id'],W))
assert co=={'owner_kind':'work','owner_id':W,'project_id':w['project_id'],'content_kind':'requirement','digest':cref['digest'],'bytes':cref['bytes'],'state':'committed'}
owner={'kind':'work','id':W,'projectId':w['project_id']};physical=d/'bot-work-content/objects'/canon(owner)/cref['id']
assert physical.resolve()==physical and physical.is_file() and not physical.is_symlink()
assert physical.read_bytes()==req
# Visible synthetic assistant message only, not internal reasoning/provider transcript.
summary=one("SELECT item_id,ordinal,terminal_state,json_extract(payload_ref,'$.text') text FROM agent_items WHERE task_id=? AND turn_id=? AND type='assistant_message' AND ordinal=9",(TASK,T))
txt=summary.pop('text')
assert misread in txt and correct not in txt and 'Submitting the candidate plan now.' in txt
summary.update({'visibleTextSha256':sha(txt.encode()),'visibleTextBytes':len(txt.encode()),'confirmedLiteral':correct,'actualWrongRestatement':misread,'planIntentionButNotReceipt':'Submitting the candidate plan now.','warning':'Misrestatement in visible assistant message, not a candidate or completed tool action. Cause of stream interruption not established.'})
# Exact scoped zero counts; no attempt/plan/launch invented.
zero_tables=['bot_plan_revisions','bot_work_runs','bot_execution_attempts','bot_artifacts','bot_launch_preparations','bot_group_messages']
zero={t:c.execute('SELECT COUNT(*) FROM '+t+' WHERE work_id=?',(W,)).fetchone()[0] for t in zero_tables}
assert all(x==0 for x in zero.values())
assert c.execute("SELECT COUNT(*) FROM agent_delegations WHERE parent_task_id=?",(TASK,)).fetchone()[0]==0
assert c.execute("SELECT COUNT(*) FROM application_invocations WHERE run_id=?",(RUN,)).fetchone()[0]==0
assert c.execute("SELECT COUNT(*) FROM agent_requests WHERE task_id=?",(TASK,)).fetchone()[0]==0
a=one('SELECT id,sequence,state,reason,owner_epoch,resource_proof_json,resource_proof_digest,budget_operation_id,run_id,drain_proof_json,drain_proof_digest,created_at,claimed_at,released_at FROM bot_admissions WHERE work_id=? AND task_id=? AND turn_id=?',(W,TASK,T))
budget=one('SELECT id,state,operation_key,intent_digest,input_json,quote_json,quote_digest,usage_json,usage_digest,created_at,issued_at,settled_at FROM bot_budget_operations WHERE work_id=? AND task_id=? AND turn_id=?',(W,TASK,T))
assert a['state']=='released' and a['owner_epoch']==run['owner_instance_id'] and a['run_id']==RUN and budget['state']=='settled' and budget['id']==a['budget_operation_id']
proof=json.loads(a.pop('resource_proof_json'));drain=json.loads(a.pop('drain_proof_json'));i=json.loads(budget.pop('input_json'));quote=json.loads(budget.pop('quote_json'));usage=json.loads(budget.pop('usage_json'))
assert canon(proof)==a['resource_proof_digest'] and canon(drain)==a['drain_proof_digest'] and canon(i)==budget['intent_digest'] and canon(quote)==budget['quote_digest'] and canon(usage)==budget['usage_digest']
assert proof['kind']=='private-documents' and proof['actualQueueId'] is None and proof['resourceIdentity'] is None and proof['evidenceId']==qual['request_id']
assert i['workId']==W and i['taskId']==TASK and i['turnId']==T and i['workRunId'] is None and i['attemptId'] is None and i['profileId']==qual['profile_id'] and i['model']==qual['model'] and i['effort']==qual['effort']
assert all(usage[x] is None for x in ('tokens','estimateMicros','chargedMicros','currency')) and all(quote[x] is None for x in ('currency','estimateMicros','hardMaximumMicros','hardEnforcement'))
assert usage['outcome']=='issued-terminal' and budget['issued_at'] and budget['settled_at']<=a['released_at']
term,=[x for x in events if x['event_type']=='turn.ended'];release,=[x for x in events if x['event_type']=='bot.admission.released']
ident={'taskId':TASK,'turnId':T,'runId':RUN,'nativeTurnId':turn['native_turn_id'],'status':turn['status'],'startedAt':turn['started_at'],'endedAt':turn['ended_at'],'errorCode':turn['error_code'],'eventSeq':term['seq'],'eventTime':term['created_at']}
terminal_digest=canon(ident);assert terminal_digest==usage['originalDigest'] and term['seq']==99 and term['payload']['status']=='failed'
assert usage['originalReceiptId']==drain['originalReceiptId']==f'm14-turn-terminal:{T}:99' and release['seq']==100 and release['payload']['actualDrainReceiptId']==usage['originalReceiptId']
assert all(drain[k] is True for k in ('actualQueueReleased','nativeSafe','descendantsSafe','businessSafe','admissionFrozen'))
processes=rows('SELECT kind,pid,state,process_started_at,attached_at,ended_at FROM capability_run_processes WHERE run_id=? ORDER BY attached_at',(RUN,))
assert len(processes)==2 and [p['pid'] for p in processes]==[29004,29011] and all(p['state']=='exited' for p in processes)
released_iso=datetime.datetime.fromtimestamp(a['released_at']/1000, datetime.timezone.utc).isoformat(timespec='milliseconds').replace('+00:00','Z')
assert all(p['attached_at']<=released_iso<p['ended_at'] for p in processes) and released_iso<run['ended_at']
# Issued idle preparation carrier was still active at release, then normal exit.
old_active={'run_id':RUN,'state':'active','ended_at':None}
drain_contract={'terminal':terminal_digest,'admission':a['id'],'resource':proof,'actual':[old_active],'none':False}
assert canon(drain_contract)==drain['originalDigest']
activities=rows('SELECT state,COUNT(*) count FROM capability_run_activities WHERE run_id=? GROUP BY state',(RUN,));assert activities==[{'state':'finished','count':7}]
workev=rows("SELECT seq,id,kind,authority,causation_id,payload_json,persisted_at FROM bot_work_events WHERE work_id=? ORDER BY seq",(W,))
for x in workev:x['payload']=json.loads(x.pop('payload_json'))
assert [x['kind'] for x in workev]==['draft-created','requirement-confirmed','lead-private-workspace-created','actor-bound','member-admission-queued','budget-reserved','member-admission-acquired','budget-issued','native-turn-issue-authorized','budget-actual-receipt','member-admission-released']
assert workev[0]['authority']==workev[1]['authority']=='local-user' and workev[1]['causation_id']==con['id']
assert workev[8]['payload']=={'actualRunId':RUN,'actualTurnId':T} and workev[8]['causation_id']==a['id']
assert workev[9]['payload']['usageDigest']==budget['usage_digest'] and workev[10]['payload']=={'drain':drain}
claim=workev[2]['payload']['claim'];claim_path=pathlib.Path(claim['path'])
assert canon(claim)==workev[2]['payload']['claimDigest'] and claim_path==d/'bot-private-leads'/TASK and claim_path.resolve()==claim_path
st=claim_path.lstat();assert claim_path.is_dir() and not(claim_path.is_symlink()) and not(st.st_mode&0o077) and str(st.st_dev)==claim['device'] and str(st.st_ino)==claim['inode']
taskrow=one('SELECT t.id,t.project_id,t.dir_id,t.cwd,a.selection_json FROM tasks t JOIN agent_tasks a ON a.task_id=t.id WHERE t.id=?',(TASK,))
sel=json.loads(taskrow.pop('selection_json'));assert taskrow['dir_id'] is None and taskrow['cwd']==str(claim_path) and taskrow['project_id']==w['project_id']
assert sel['profileId']==qual['profile_id'] and sel['driverId']=='claude-sdk' and sel['model']==qual['model'] and sel['effort']==qual['effort'] and sel['tier']=='ask' and sel['carryExtensions'] is False
c.close();s1=stat(db);assert s0==s1 and not pathlib.Path(str(db)+'-wal').exists() and not pathlib.Path(str(db)+'-shm').exists()
# Do not copy DB, native files or raw credential/profile configuration. Result
# original audit whitelist contains only scoped safe synthetic receipt metadata.
rep={'scope':'DEV33 resume2 completed actual App; exact declared synthetic Work/task/turn, safe immutable SQLite fields and physically committed requirement only. No raw DB/native state/credentials or working source writes.',
 'timeUtc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'result':meta(result),'asar':meta(asar),'exe':meta(exe),
 'driverHashOnly':meta(R/'DEV33-real-document-resume2-driver.mjs'),'launch':j['launches'][0],'appExit':j['exits'][0],'runnerExit':1,
 'bridge':{'scope':bridge['scope'],'fixture':bridge['fixture'],'trafficTotal':len(bridge['traffic']),'statusCounts':[{'stage':a,'httpStatus':b,'count':n} for (a,b),n in sorted(counts.items())]},
 'databaseStat':{'path':str(db),'before':s0,'after':s1,'immutableQueryOnly':True,'noWALSHM':True,'neverHashedOrCopiedRawDB':True,'noSecretOrProviderSettingRead':True},
 'work':w,'confirmedRequirement':{'revision':rev,'confirmation':con,'acceptanceCriteria':content['acceptanceCriteria'],'physicalContent':meta(physical),'physicalBytesMatchOriginalToolInput':True},
 'actor':actor,'task':taskrow,'selectedRuntime':sel,'privateRootReceipt':workev[2],'qualification':qual,'run':run,'binding':binding,'turn':turn,'launchObserved':launch,
 'context':context_summary,'inputChecks':input_checks,'roles':role_summary,'visibleAssistantRestatement':summary,
 'actualToolCallCount':5,'beforeEffectCount':0,'submitPlanToolCount':0,'scopedZeroCounts':zero,'zeroChildDelegation':True,'zeroApplicationInvocation':True,'zeroPendingAgentRequest':True,
 'budget':{**budget,'input':i,'quote':quote,'usage':usage,'allDigestsRecomputed':True,'hostManagedTurnsUsed':1,'moneyNotVerified':True},
 'admission':{**a,'resourceProof':proof,'drain':drain,'originalTerminalIdentity':ident,'terminalDigest':terminal_digest,'drainContractReconstructed':drain_contract,'outerAndInnerDigestRecomputed':True,'releasedWhileActualCarrierIdleThenClosed':True},
 'workEvents':workev,'releaseAgentEvent':release,'originalTerminalAgentEvent':term,'processes':processes,'activityCounts':activities,
 'screenEvidence':[meta(result.parent/f) for f in ('actual-custom-team-precondition.png','real-qualification-confirmation.png','real-qualification-pass.png','failure-4.png')],
 'cleanupEvidence':meta(D/'process-cleanup.txt'),'formalWholeCasePassAdded':0}
write('audit.json',rep)
print('verified exact four tool raw bytes', [x['exactBytes'] for x in input_checks], 'original physical bytes and all digests, visible mismatch exact; zero candidate/formal run, actual issued failure + budget/drain, no repeat')
