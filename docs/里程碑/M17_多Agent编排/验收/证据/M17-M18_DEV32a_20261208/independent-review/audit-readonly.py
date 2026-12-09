#!/usr/bin/env python3
"""Independent DEV32a review, no App/provider or DB/secret copying.

All SQLite SELECTs are explicitly scoped to known synthetic business IDs and
safe state/proof metadata; only a numeric count is read for app_secrets.
Original DB is opened mode=ro&immutable=1 only if no WAL/SHM exists.
"""
import collections
import hashlib
import json
import os
import pathlib
import re
import sqlite3
from datetime import datetime, timezone

R = pathlib.Path('/private/tmp/willyou-bot-development.g3HVpS')
D = pathlib.Path(__file__).resolve().parent


def sha(p):
    h = hashlib.sha256()
    with p.open('rb') as f:
        for b in iter(lambda: f.read(1024*1024), b''):
            h.update(b)
    return h.hexdigest()


def canon(x):
    return hashlib.sha256(json.dumps(x, sort_keys=True, separators=(',', ':'), ensure_ascii=False).encode()).hexdigest()


def obj(p):
    return json.loads((R/p).read_text())


def dump(name, x):
    (D/name).write_text(json.dumps(x, ensure_ascii=False, indent=2)+'\n')


def meta(p):
    f = R/p
    return {'path': str(f), 'sha256': sha(f), 'bytes': f.stat().st_size}


def stat_only(f):
    s = f.stat()
    return {'device':s.st_dev, 'inode':s.st_ino, 'bytes':s.st_size, 'mtimeNs':s.st_mtime_ns}


def pending_tests(path):
    j=obj(path)
    console=path.replace('.json','.txt') if 'owner-targeted' in path else 'DEV32a-owner-retest/tests.txt'
    log=(R/console).read_text()
    timeouts=re.findall(r'(?:Hook|Test) timed out in \d+ms\.',log)
    return {'evidence':meta(path),'passed':j['numPassedTests'],'failed':j['numFailedTests'],
      'skippedOrPending':j['numPendingTests'],'totalDiscovered':j['numTotalTests'],
      'consoleEvidence':meta(console),'consoleTimeouts':timeouts,
      'executed':[{'name':a['fullName'],'state':a['status'],'timeout':bool(re.search(r'timed out|timeout', '\n'.join(a.get('failureMessages',[])), re.I))}
        for t in j['testResults'] for a in t['assertionResults'] if a['status'] not in ('pending','skipped','todo')]}


def audit_source(result):
    current='DEV32a-source-manifest.json'; prev='DEV32-source-manifest.json'
    m=obj(current); old=obj(prev)
    a={v['path']:v['sha256'] for v in m['overlay']+m['approvedAssets']}
    b={v['path']:v['sha256'] for v in old['overlay']+old['approvedAssets']}
    assert len(a)==334 and len(m['overlay'])==315 and len(m['approvedAssets'])==19
    assert len(m['overlay'])+len(m['approvedAssets'])==len(a)
    assert m['previousManifestSha256']==sha(R/prev)
    assert sha(R/current)=='9b29bad16f66b496c6e48b6a9420fc25ed995a1b433e40ba8ae829a099cee290'
    assert all(sha(R/'DEV32a-source'/k)==v for k,v in a.items())
    assert all(sha(R/'DEV32-source'/k)==v for k,v in b.items())
    diff=sorted(k for k in a.keys()|b.keys() if a.get(k)!=b.get(k))
    assert len(diff)==8
    ov=obj('DEV32a-package-overlay.json'); s=obj('DEV32a-source-staging.json')
    assert ov['sourceManifestSha256']==sha(R/current) and ov['count']==len(a)
    assert a=={x['path']:x['sha256'] for x in ov['checkedSourcePaths']}
    assert sorted(s['paths'])==sorted(ov['changed'])==diff
    assert s['verifiedIndexInputs']==334 and s['unrelatedChanges']==0
    exe=pathlib.Path(result['executable']); expected=R/'DEV32a-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'
    assert exe==expected
    asar=exe.parent.parent/'Resources/app.asar'
    assert sha(asar)==result['asarSHA256']==(R/'DEV32a-real-app-run/asar.sha256').read_text().strip()
    assert (R/'DEV32a-build/exit').read_text().strip()=='0'
    assert (R/'DEV32a-real-app-run/exit').read_text().strip()=='0'
    assert (R/'DEV32a-owner-retest/exit').read_text().strip()=='0'
    assert len(result['launches'])==len(result['exits'])==2
    for launch,ex in zip(result['launches'],result['exits']):
        assert launch['info']['packaged'] is True and pathlib.Path(launch['info']['exec'])==exe
        assert pathlib.Path(launch['info']['data'])==R/'DEV32-real-group-bridge/isolated-app-data'
        assert launch['info']['pid']==ex['exit']['pid'] and ex['exit']['code']==0 and ex['exit']['signal'] is None
        assert ex['rendererErrors']==[] and ex['requestError'] is None
        assert launch['systemPreconditionFixture']=={'publicRoundTrip':True,'rejectsOther':True}
    return {'head':m['head'],'currentManifest':meta(current),'previousManifest':meta(prev),
      'directlyRehashedCurrent':len(a),'directlyRehashedPrevious':len(b),
      'delta':[{'path':k,'before':b.get(k),'after':a.get(k)} for k in diff],
      'packageOverlayReceipt':meta('DEV32a-package-overlay.json'),'stagingReceipt':meta('DEV32a-source-staging.json'),
      'stagingBoundary':'Recorded verified staging receipt matches all package path/digest entries; no current shared index access or mutation.',
      'packageAsar':meta(asar.relative_to(R)),'packageExecutable':meta(exe.relative_to(R)),
      'driverHashOnly':meta('DEV32a-real-group-driver.mjs'),
      'buildExit':0,'appDriverExit':0,'ownerRetestExit':0,
      'typecheckRecord':meta('DEV32a-types.txt'),'typecheckBoundary':'Commands and no errors recorded; standalone typecheck process exit not independently supplied.',
      'launches':result['launches'],'exits':result['exits'],
      'unitAndIntegration':{'originalHostTimeout':pending_tests('DEV32a-owner-targeted/host.json'),
        'originalGroupTimeout':pending_tests('DEV32a-owner-targeted/group.json'),
        'exactRetest':pending_tests('DEV32a-owner-retest/vitest.json')}}


def audit_db(result):
    old='DEV32-group-ownership-diagnosis.json'; old_diag=obj(old)
    old_id=old_diag['owner'][0]['message_id']; task=old_diag['owner'][0]['task_id']
    before=result['steps'][0]['details']; recovery=result['steps'][1]['details']; qual=result['steps'][2]['details']
    positives=[x['details'] for x in result['steps'][3:]]
    ids=[recovery['blockedId'],old_id]+[p['messageId'] for p in positives]
    db=R/'DEV32-real-group-bridge/isolated-app-data/smartdd.db'
    assert not pathlib.Path(str(db)+'-wal').exists() and not pathlib.Path(str(db)+'-shm').exists()
    s0=stat_only(db)
    c=sqlite3.connect('file:'+str(db)+'?mode=ro&immutable=1',uri=True)
    c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON')
    def rows(sql,values=()): return [dict(x) for x in c.execute(sql,values)]
    def one(sql,values=()):
        q=rows(sql,values); assert len(q)==1,(sql,len(q)); return q[0]
    count_tables=['bot_group_messages','bot_group_conversations','bot_group_question_admissions','agent_tasks','agent_turns','agent_bindings','capability_runs','capability_run_processes','capability_run_activities','agent_delegations','application_invocations','agent_requests','bot_works','bot_work_runs','bot_execution_attempts','app_secrets','bot_member_queue_order','bot_native_profile_probes']
    counts={t:c.execute('SELECT COUNT(*) FROM '+t).fetchone()[0] for t in count_tables}
    assert [counts[t] for t in count_tables]==[5,1,4,1,4,1,3,6,12,0,0,0,0,0,0,1,4,2]
    # Read no provider/base-url/credential settings or secret columns. All profile
    # proofs below are explicitly synthetic qualification receipts, not secret values.
    pids=[recovery['oldProofId'],qual['requestId']]
    quals=rows('SELECT request_id,profile_id,model,effort,profile_digest,host_contract,state,stage,evidence_json,evidence_digest,created_at,updated_at,invalidated_at FROM bot_native_profile_probes WHERE request_id IN (?,?) ORDER BY created_at',pids)
    assert len(quals)==2 and [q['request_id'] for q in quals]==pids
    newq=quals[1]; oldq=quals[0]
    for q in quals:
        e=json.loads(q.pop('evidence_json'))
        assert canon(e)==q['evidence_digest']
        assert q['profile_id']==before['profileId'] and e['profileId']==before['profileId']
        assert q['model']==e['model']=='claude-opus-5-5' and q['effort']==e['effort']=='high'
        assert q['state']=='verified'
        q['digestRecomputed']=True
        q['evidence']={k:e[k] for k in ('driverId','profileRuntimeFingerprint','executableDigest','version','nativeSessionId','automatic','manual','postEventReads','effectBeforeCurrentDenied','invalidatedPriorRead','restoredSession','pageCount')}
        q['evidence'].update({k+'Count':len(e[k]) for k in ('turns','submissions','readReceipts','originalExits')})
        q['evidence']['originalExits']=e['originalExits']
        if q['request_id']==qual['requestId']:
            assert e==qual['evidence'] and q['evidence_digest']==qual['evidenceDigest']
            assert e['automatic']['preTokens']==403457 and e['automatic']['postTokens']==57000
            assert e['manual']['preTokens']==122421 and e['manual']['postTokens']==1995
            assert e['postEventReads'] and e['effectBeforeCurrentDenied'] and e['restoredSession']
            assert not e['invalidatedPriorRead']
    assert oldq['profile_digest']==newq['profile_digest'] and oldq['host_contract']!=newq['host_contract']
    conv=one('SELECT id,project_id,team_id,group_id,member_id,member_revision_id,task_id,root_path,root_dev,root_ino FROM bot_group_conversations WHERE task_id=?',(task,))
    for k,key in [('project_id','projectId'),('team_id','teamId'),('group_id','group'),('member_id','lead'),('member_revision_id','leadRevision')]: assert conv[k]==before[key]
    root=pathlib.Path(conv['root_path']); assert root.is_relative_to(db.parent) and root.exists()
    assert str(root.stat().st_dev)==str(conv['root_dev']) and str(root.stat().st_ino)==str(conv['root_ino'])
    t=one('SELECT id,project_id,dir_id,cwd,ai_profile_id,native_session_id,state_root FROM tasks WHERE id=?',(task,))
    # M14 carrier retains legacy tasks fields null; authoritative current
    # native/profile identity is agent_bindings, not legacy task columns.
    assert t['dir_id'] is None and t['project_id']==before['projectId']
    assert t['ai_profile_id'] is None and t['native_session_id'] is None
    assert pathlib.Path(t['cwd']).resolve()==root.resolve()
    binding=one('SELECT binding_id,task_id,driver_id,profile_id,native_id,native_confirmed_at FROM agent_bindings WHERE task_id=?',(task,))
    assert binding['native_id'] and binding['profile_id']==before['profileId'] and binding['native_confirmed_at']
    runs=rows('SELECT run_id,task_id,pid,state,driver_id,binding_id,generation,owner_instance_id,owner_pid,owner_started_at,error_code,ended_at FROM capability_runs WHERE task_id=? ORDER BY generation',(task,))
    assert [r['generation'] for r in runs]==[1,2,3]
    assert all(r['state']=='stopped' and r['binding_id']==binding['binding_id'] for r in runs)
    run_by_id={r['run_id']:r for r in runs}
    assert [r['owner_pid'] for r in runs[1:]]==[x['info']['pid'] for x in result['launches']]
    process_rows=rows('SELECT run_id,kind,state,pid,process_started_at,ended_at FROM capability_run_processes WHERE run_id IN (?,?,?) ORDER BY run_id,kind',list(run_by_id))
    assert len(process_rows)==6 and all(p['state']=='exited' and p['ended_at'] for p in process_rows)
    acts=rows('SELECT state,COUNT(*) count FROM capability_run_activities GROUP BY state')
    assert acts==[{'state':'finished','count':12}]
    queue=rows('SELECT sequence,member_id,work_admission_id,group_message_id,source FROM bot_member_queue_order ORDER BY sequence')
    assert [x['group_message_id'] for x in queue]==ids[1:] and [x['sequence'] for x in queue]==[1,2,3,4]
    assert all(x['member_id']==conv['member_id'] and x['work_admission_id'] is None for x in queue)
    selected=[]; all_admissions=[]
    def events(turn, kinds):
        # Only exact task/turn IDs and named business-receipt event categories.
        marks=','.join('?'*len(kinds))
        out=rows(f'SELECT seq,event_type,payload,created_at FROM agent_events WHERE task_id=? AND json_extract(payload,\'$.turnId\')=? AND event_type IN ({marks}) ORDER BY seq',[task,turn]+list(kinds))
        for x in out:x['payload']=json.loads(x['payload'])
        return out
    blocked=one('SELECT id,client_request_id,kind,work_id,body,source_task_id,source_turn_id,state,recipient_instance_id,recipient_revision_id FROM bot_group_messages WHERE id=?',(ids[0],))
    assert blocked['state']=='blocked' and blocked['source_task_id'] is None and blocked['source_turn_id'] is None
    assert not rows('SELECT message_id FROM bot_group_question_admissions WHERE message_id=?',(ids[0],))
    assert blocked['work_id'] is None and blocked['recipient_instance_id']==conv['member_id']
    oldmsg=None
    for i,mid in enumerate(ids[1:]):
        msg=one('SELECT id,client_request_id,kind,work_id,body,source_task_id,source_turn_id,state,recipient_instance_id,recipient_revision_id FROM bot_group_messages WHERE id=?',(mid,))
        assert msg['kind']=='question' and msg['work_id'] is None and msg['source_task_id']==task
        assert msg['recipient_instance_id']==conv['member_id'] and msg['recipient_revision_id']==conv['member_revision_id']
        assert msg['state']=='queued' # retained in actual DB, not claimed as final state
        tid=msg['source_turn_id']
        turn=one("SELECT turn_id,task_id,run_id,client_input_id,json_extract(input_ref,'$.text') text,source_kind,status,native_turn_id,accepted_at,started_at,ended_at,error_code FROM agent_turns WHERE turn_id=? AND task_id=?",(tid,task))
        assert turn['source_kind']=='user' and turn['client_input_id']=='bot-group-question:'+mid and turn['text']==msg['body']
        adm=one('SELECT message_id,conversation_id,member_id,task_id,turn_id,state,owner_epoch,proof_json,proof_digest,run_id,issued_at,drain_json,drain_digest,created_at,released_at FROM bot_group_question_admissions WHERE message_id=?',(mid,))
        assert adm['state']=='released' and adm['turn_id']==tid and adm['task_id']==task and adm['conversation_id']==conv['id'] and adm['member_id']==conv['member_id']
        proof=adm.pop('proof_json'); drain=adm.pop('drain_json');proof=json.loads(proof);drain=json.loads(drain)
        assert canon(proof)==adm['proof_digest'] and canon(drain)==adm['drain_digest']
        assert proof['proof']=={'id':quals[bool(i)]['request_id'],'digest':quals[bool(i)]['evidence_digest']}
        assert all(drain[k] is True for k in ('nativeSafe','descendantsSafe','businessSafe','admissionFrozen'))
        end,=events(tid,['turn.ended']); release,=events(tid,['bot.group.admission.released'])
        ident={'taskId':task,'turnId':tid,'runId':turn['run_id'],'nativeTurnId':turn['native_turn_id'],'status':turn['status'],'startedAt':turn['started_at'],'endedAt':turn['ended_at'],'errorCode':turn['error_code'],'eventSeq':end['seq'],'eventTime':end['created_at']}
        # The native authority hashes a drain contract around the terminal
        # digest; it is not a direct alias for originalM14TurnTerminal.digest.
        # For issued idle carriers, reconstruct historically active processes
        # from their exact attached/exited timestamps, not their final state.
        terminal_digest=canon(ident)
        assert end['payload']['status']==turn['status']
        if adm['run_id'] is None:
            drain_contract={'terminal':terminal_digest,'task':task,'hostIssueAbsent':True,'ownerDrained':True}
        else:
            ps=rows('SELECT kind,state,attached_at,ended_at FROM capability_run_processes WHERE run_id=?',(adm['run_id'],))
            release_iso=datetime.fromtimestamp(adm['released_at']/1000,timezone.utc).isoformat(timespec='milliseconds').replace('+00:00','Z')
            assert len(ps)==2 and all(p['attached_at']<=release_iso<p['ended_at'] for p in ps)
            assert release_iso<run_by_id[adm['run_id']]['ended_at']
            drain_contract={'terminal':terminal_digest,'run':adm['run_id'],'activeIdle':True,'processes':[{'kind':p['kind'],'state':'active'} for p in ps]}
        assert drain['digest']==canon(drain_contract)
        assert drain['originalReceiptId']==f'm14-turn-terminal:{tid}:{end["seq"]}'
        assert release['seq']>end['seq'] and release['payload']['receiptId']==drain['originalReceiptId'] and release['payload']['messageId']==mid and release['payload']['memberId']==conv['member_id']
        adm.update({'proof':proof,'drain':drain,'proofAndDrainDigestRecomputed':True,'originalTerminalDigest':terminal_digest,'originalTerminalIdentity':ident,'drainContractReconstructed':drain_contract,'terminalSeq':end['seq'],'releaseSeq':release['seq']})
        all_admissions.append(adm)
        if not i:
            assert tid==recovery['oldFailedTurnId'] and turn['status']=='failed' and turn['error_code']=='OPEN_FAILED'
            assert turn['run_id'] is None and turn['native_turn_id'] is None and turn['started_at'] is None
            assert adm['owner_epoch']==old_diag['owner'][0]['owner_epoch']!=runs[0]['owner_instance_id']
            assert adm['run_id'] is None and adm['issued_at'] is None and adm['drain_digest']==recovery['actual']['drain_digest']
            assert not events(tid,['bot.group.native.issue','turn.dispatching','turn.started','managed_context.receipt'])
            assert not rows("SELECT item_id FROM agent_items WHERE task_id=? AND turn_id=? AND type='assistant_message'",(task,tid))
            oldmsg={'message':msg,'turn':turn,'admission':adm,'originalDiagnosis':meta(old),'originalRunOwner':runs[0]['owner_instance_id'],'zeroNativeIssueAndNoReplay':True}
            continue
        p=positives[i-1]; rr=run_by_id[adm['run_id']]
        assert turn['status']=='completed' and turn['error_code'] is None and turn['run_id']==rr['run_id']
        assert adm['owner_epoch']==rr['owner_instance_id'] and adm['issued_at'] is not None
        assert all_admissions[-2]['released_at']<=adm['issued_at']<=adm['released_at']
        assert (p['messageId'],p['requestId'],p['taskId'],p['turnId'])==(mid,msg['client_request_id'],task,tid)
        expected=p['actual']
        for k,v in {'state':adm['state'],'task_id':task,'turn_id':tid,'run_id':rr['run_id'],'proof_digest':adm['proof_digest'],'drain_digest':adm['drain_digest'],'status':turn['status'],'native_turn_id':turn['native_turn_id'],'binding_id':binding['binding_id'],'generation':rr['generation'],'native_id':binding['native_id']}.items(): assert expected[k]==v,(k,expected[k],v)
        issue,=events(tid,['bot.group.native.issue'])
        assert issue['payload']=={'messageId':mid,'turnId':tid,'runId':rr['run_id']}
        current,inp=events(tid,['managed_context.receipt'])
        x=current['payload']; y=inp['payload']
        assert issue['seq']<current['seq']<inp['seq']<end['seq']
        assert x['source']=='current-read' and y['source']=='input-read' and x['receiptId']==y['contextReceiptId']
        for z in (x,y):
            assert [z[k] for k in ('taskId','runId','bindingId','generation','nativeSessionId','turnId','nativeTurnId')]==[task,rr['run_id'],binding['binding_id'],rr['generation'],binding['native_id'],tid,turn['native_turn_id']]
        assert x['capabilityProofId']==newq['request_id'] and x['capabilityProofDigest']==newq['evidence_digest']
        body=msg['body'].encode(); digest=hashlib.sha256(body).hexdigest(); ref='group-question:'+mid
        assert x['contractRef']=='group-context:'+tid
        assert x['requiredInputs']==[{'ref':ref,'digest':digest,'mime':'text/plain','fullReadRequired':True}]
        assert y['inputRef']==ref and y['inputDigest']==digest and y['offset']==0 and y['totalBytes']==y['bytes']==len(body) and y['complete'] is True and y['mode']=='full-read'
        assert p['receiptRows']==[{'seq':e['seq'],'source':z['source'],'contextReceiptId':z.get('contextReceiptId'),'inputRef':z.get('inputRef'),'session':z['nativeSessionId'],'nativeTurnId':z['nativeTurnId'],'generation':z['generation'],'complete':z.get('complete')} for e,z in ((current,x),(inp,y))]
        tools=rows("SELECT item_id,run_id,ordinal,terminal_state,json_extract(payload_ref,'$.name') name FROM agent_items WHERE task_id=? AND turn_id=? AND type='tool_call' ORDER BY ordinal",(task,tid))
        assert len(tools)==2 and all(z['run_id']==rr['run_id'] and z['terminal_state']=='completed' for z in tools)
        assert [z['name'] for z in tools]==['mcp__wy_84b9ae245f4048a9__wy_work_context','mcp__wy_84b9ae245f4048a9__wy_work_input']
        outputs=rows("SELECT item_id,run_id,ordinal,terminal_state,json_extract(payload_ref,'$.text') text FROM agent_items WHERE task_id=? AND turn_id=? AND type='assistant_message' AND terminal_state='completed' ORDER BY ordinal",(task,tid))
        reply=outputs[-1]; assert reply['text']==p['reply'] and reply['ordinal']>tools[-1]['ordinal'] and reply['run_id']==rr['run_id']
        selected.append({'message':msg,'turn':turn,'admission':adm,'issue':issue,'current':current,'input':inp,'exactInputBytes':len(body),'exactInputSha256':digest,'completedTools':tools,'reply':reply})
    assert [z['turn']['run_id'] for z in selected]==[runs[1]['run_id'],runs[1]['run_id'],runs[2]['run_id']]
    assert len(set(z['turn']['turn_id'] for z in selected))==3 and len(set(z['message']['client_request_id'] for z in selected))==3
    launch=rows("SELECT seq,payload FROM agent_events WHERE task_id=? AND event_type='managed_context.launch_observed' ORDER BY seq",(task,))
    assert len(launch)==3
    for idx,(row,rr) in enumerate(zip(launch,runs)):
        l=json.loads(row.pop('payload')); q=quals[bool(idx)]
        assert l['runId']==rr['run_id'] and l['generation']==rr['generation'] and l['bindingId']==binding['binding_id']
        assert l['capabilityProofId']==q['request_id'] and l['capabilityProofDigest']==q['evidence_digest']
        assert l['profileRuntimeFingerprint']==q['evidence']['profileRuntimeFingerprint'] and l['executableDigest']==q['evidence']['executableDigest'] and l['version']==q['evidence']['version']
        row['identity']=l
    c.close(); s1=stat_only(db); assert s0==s1
    return {'physicalOriginalDB':{'path':str(db),'statBefore':s0,'statAfter':s1,'immutableQueryOnly':True,'noWalOrShm':True,'noDBHashOrCopy':True,'secretReadBoundary':'COUNT(*) only; no secret values, profile settings, native transcript or raw database exports.'},
      'counts':counts,'qualifications':quals,'conversation':conv,'hiddenCarrier':t,'binding':binding,'runs':runs,'processes':process_rows,'activityCounts':acts,'queueOrder':queue,
      'blocked':blocked,'oldFailedBeforeIssue':oldmsg,'successfulQuestions':selected,'launchObservations':launch}


def main():
    result=obj('DEV32a-real-group/result.json')
    assert len(result['steps'])==6 and all(x['state']=='observed-pass' for x in result['steps'])
    sb=audit_source(result); db=audit_db(result)
    bridge=result['externalSyntheticBridge']; traffic=bridge['traffic']
    assert len(traffic)==35 and all(x['path']=='/v1/messages' and x['model']=='claude-opus-5-5' and x['effort']=='high' for x in traffic)
    counts=collections.Counter((x['stage'],x['status']) for x in traffic)
    assert sorted(counts.values())==[3,3,3,6,20]
    assert bridge['fixture']['proxyClosed'] is True and bridge['fixture']['cipherRestored']==2
    names=['actual-confirmation.png','actual-qualified-profile.png','actual-group-answer.png','actual-group-continuity.png','actual-group-resumed.png']
    screens=[meta('DEV32a-real-group/'+x) for x in names]
    assert len({x['sha256'] for x in screens[2:]})==1
    prior=['DEV32-real-group/result.json','DEV32-real-group-bridge/result.json','DEV32-real-group-bridge-resume/result.json','DEV32-group-ownership-diagnosis.json','DEV32-group-process-cleanup.json']
    output={'scope':'Independent post-hoc read-only review; no fresh App/provider calls, no shared index/production/ledger writes.',
      'checkedAtUtc':datetime.now(timezone.utc).isoformat(),'result':meta('DEV32a-real-group/result.json'),
      'sourceAndBuild':sb,'database':db,'priorFailures':[meta(p) for p in prior],
      'bridge':{'scope':bridge['scope'],'endpoint':bridge['endpoint'],'trafficTotal':len(traffic),'statusByStage':[{'stage':k[0],'status':k[1],'count':v} for k,v in sorted(counts.items())], 'fixture':bridge['fixture']},
      'screenshots':screens,'screenshotsCaveat':'Group answer/continuity/resume PNGs identical. Visual inspection at scroll top shows old blocked/failed and first new completed; no distinct per-question captures. Actual product badge says 等待资源 for failed and completed turns. group-service view maps any actual turn to state=queued, renderer uses common Status queued=等待资源. Contradictory to actual released admissions/terminal turns; not resolved.',
      'nativeQualificationBoundary':'Real Claude SDK + actual authorized Opus provider via explicit synthetic loopback external bridge. Only public fixture cipher was roundtripped; system keychain/direct real secret path not proved. Qualification is isolated read-only scope, not project ACL/Work side-effect authorization. Actual invalidatedPriorRead=false; no stale prior read invalidation claim.',
      'formalWholeCasePassAdded':0,'cleanupEvidence':['cleanup-readonly.txt','cleanup-original-processes.txt']}
    dump('audit.json',output)
    print('verified actual current source paths:',sb['directlyRehashedCurrent'],'prior:',sb['directlyRehashedPrevious'],'exact delta:',len(sb['delta']))
    print('actual messages, receipts, independent original terminal digests:',len(db['successfulQuestions']),len(db['successfulQuestions'])*2,4)
    print('actual traffic statuses',dict(counts),'whole formal cases added: 0')
    print('output',D/'audit.json')


if __name__=='__main__': main()
