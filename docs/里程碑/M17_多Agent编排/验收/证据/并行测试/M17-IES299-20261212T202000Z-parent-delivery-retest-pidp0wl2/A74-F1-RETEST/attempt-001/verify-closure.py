from argparse import ArgumentParser
from contextlib import closing
from datetime import datetime
from hashlib import sha256
from pathlib import Path
import json
import re
import sqlite3
import stat

OLD = Path('/private/tmp/willyou-frozen-review-a72.4fe5285k')
PRIVATE = Path('/private/tmp/willyou-delivery-closure-verified.i_tsost8')
A72 = Path('/private/tmp/willyou-review-dispatch-package.pjq2vjfz')
MANIFEST_72 = '9ce2c79b8e87e310ec8379df91d89f16556f94d48c63597036e9654f099196c6'
STOP_72 = '493c9d60d97575e4a14d2664ef4664fb84f3dc2059e7d31c33003f27aaf5f725'
DB_72 = '1c5eecaf5296e0c4c10b4d4630febf962e629d07751a6139bbdaf1aebdcb07b0'
ORIGINAL_SCOPE = {'workId':'34a8ddb6-9fb0-4615-a3ec-bcbd940580b5','workRunId':'00a30435-4643-4c23-a6c2-3c33c8e720e0',
                  'projectId':'dbee9ed0-c0cd-42e1-bc5f-d02516abdf5b','teamId':'1e311aeb-3702-4bef-8ea4-8a95e195d70f'}
HEXDIGEST = re.compile(r'[0-9a-f]{64}\Z')
UUID = re.compile(r'[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\Z')
KNOWN_TABLES = {'bot_work_runs','bot_work_actor_bindings','bot_work_events','bot_execution_attempts','bot_actual_results','bot_admissions',
                'bot_budget_operations','agent_delegations','agent_delegation_attempts','agent_turns','agent_items','agent_events',
                'capability_runs','agent_directory_queue','agent_tasks','projects'}


def digest(path):
    with path.open('rb') as stream:
        hashed=sha256()
        while block:=stream.read(1024*1024):
            hashed.update(block)
    return hashed.hexdigest()


def canonical(value):
    return sha256(json.dumps(value,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()


def just_one(rows):
    assert len(rows)==1, f'Expected exactly one matching original row, got {len(rows)}'
    return rows[0]


def under(path,base,file=False):
    assert path.is_absolute() and '..' not in path.parts and path.is_relative_to(base) and path.resolve(strict=True)==path
    if file:
        info=path.lstat()
        assert stat.S_ISREG(info.st_mode) and info.st_nlink==1
    return path


def closed_file(path):
    info=path.lstat()
    assert stat.S_ISREG(info.st_mode) and info.st_nlink==1
    assert all(not Path(str(path)+suffix).exists() for suffix in ('-wal','-shm','-journal'))
    return (str(info.st_dev),str(info.st_ino),info.st_size,info.st_mtime_ns,info.st_ctime_ns)


def bind_future(path,expected):
    assert HEXDIGEST.fullmatch(expected)
    under(path,PRIVATE,file=True)
    assert digest(path)==expected
    spec=json.loads(path.read_text())
    assert set(spec)=={'sampleRoot','packageRoot','packageManifestSha256','databaseSha256','databaseIdentity','scope','stopRelative','proofRelative'}
    return spec


def get_binding(args):
    if args.binding:
        assert args.binding_sha256
        return bind_future(args.binding,args.binding_sha256)
    assert args.closed==STOP_72 and args.expect=='baseline-red' and not args.binding_sha256
    return {'sampleRoot':str(OLD),'packageRoot':str(A72),'packageManifestSha256':MANIFEST_72,'databaseSha256':DB_72,
            'databaseIdentity':{'device':'16777234','inode':'122999700'},'scope':ORIGINAL_SCOPE,
            'stopRelative':'proof/normal-exit.json','proofRelative':'proof/actual-proof-before-close.json'}


def bind_closed(spec,stop_digest):
    assert HEXDIGEST.fullmatch(stop_digest)
    root=under(Path(spec['sampleRoot']),Path('/private/tmp'))
    assert len(root.parts)==4 and root.name.startswith('willyou-')
    package=under(Path(spec['packageRoot']),Path('/private/tmp'))
    assert len(package.parts)==4 and package.name.startswith('willyou-')
    assert set(spec['scope'])==set(ORIGINAL_SCOPE) and all(UUID.fullmatch(x) for x in spec['scope'].values())
    manifest=under(package/'package-verification.json',package,file=True)
    assert digest(manifest)==spec['packageManifestSha256']
    package_proof=json.loads(manifest.read_text())
    app=under(package/'package/mac-arm64/WillYou.app',package)
    assert package_proof['appPath']==str(app) and package_proof['codeSignatureVerified'] is True
    assert all(package_proof['checks'][name]=='passed' for name in ('sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'))
    assert digest(under(app/'Contents/Resources/app.asar',app,file=True))==package_proof['asarSha256']
    assert digest(under(app/'Contents/MacOS/WillYou',app,file=True))==package_proof['appExecutableSha256']
    stop_path=under(root/spec['stopRelative'],root,file=True)
    proof_path=under(root/spec['proofRelative'],root,file=True)
    assert digest(stop_path)==stop_digest
    stop=json.loads(stop_path.read_text())
    assert digest(proof_path)==stop['proofSha256']
    proof=json.loads(proof_path.read_text())
    assert stop['build']==proof['build'] and stop['owner']==proof['owner']
    for key in ('asarSha256','mainSha256','appExecutableSha256'):
        assert stop['build'][key]==package_proof[key]
    assert stop['build']['manifestSha256']==spec['packageManifestSha256']
    assert proof['expect']['scope']==spec['scope']
    assert all(stop[key] is True for key in ('quitRequested','ownerStopped'))
    assert stop['exit']=={'pid':stop['owner']['pid'],'code':0,'signal':None}
    assert stop['activeNativeCount']==stop['activeWorkCount']==0
    assert len(stop['loopbackListeners'])>=2 and all(row['state']=='closed' and 0<row['port']<65536 for row in stop['loopbackListeners'])
    path=under(Path(stop['databasePath']),root,file=True)
    assert path.name=='smartdd.db' and path.parent.name=='userData' and str(path.parent)==stop['owner']['userData']
    initial=closed_file(path)
    assert stop['databaseIdentity']==spec['databaseIdentity']=={'device':initial[0],'inode':initial[1]}
    assert stop['databaseSha256']==spec['databaseSha256']==digest(path)
    return path,initial,proof,{'packageManifestSha256':spec['packageManifestSha256'],'asarSha256':package_proof['asarSha256'],
     'normalExitReceiptSha256':stop_digest,'databaseSha256':spec['databaseSha256'],'fileIdentity':spec['databaseIdentity'],'exit':stop['exit'],'portsClosed':len(stop['loopbackListeners'])}


def epoch(require_iso):
    return datetime.fromisoformat(require_iso.replace('Z','+00:00')).timestamp()*1000


def verify_pages(rows):
    assert rows and isinstance(rows,list)
    first=rows[0]
    total=first['totalBytes']
    assert type(total) is int and total>0 and HEXDIGEST.fullmatch(first['partDigest'])
    cursor=0
    final=False
    for page in sorted(rows,key=lambda r:(r['offset'],r['bytes'])):
        offset,length=page['offset'],page['bytes']
        assert type(offset) is int and type(length) is int and length>0
        assert total==page['totalBytes'] and first['partDigest']==page['partDigest']
        assert 0<=offset<=cursor and offset+length<=total
        assert page['nextOffset']==(None if offset+length==total else offset+length)
        cursor=max(cursor,offset+length)
        final=final or page['nextOffset'] is None
    assert cursor==total and final
    return {'sha256':first['partDigest'],'bytes':total,'pages':len(rows)}


def already_delivered(notice,related,event,verified_seq):
    if notice['relation_state']!='delivered':
        return False
    if event is None:
        return notice['status']=='completed' and bool(notice['native_turn_id'] and notice['ended_at'])
    payload=event['body']
    assert event['seq']<verified_seq
    assert {key:payload[key] for key in ('delegationId','parentId','childId','revision','attemptId','childTurnId','noticeId','botAttemptId','resultId','consumerReceiptId','originalDigest','deliveryReceiptId')}==related
    if payload['priorNoticeStatus']=='accepted':
        return (notice['status']=='canceled' and notice['error_code']=='BOT_RESULT_ALREADY_DELIVERED' and bool(notice['ended_at']) and
                not any(notice[key] for key in ('run_id','native_turn_id','started_at','ever_dispatched','ever_started','issue_count','admission_count','budget_count')))
    return (payload['priorNoticeStatus'] in ('completed','failed','canceled','interrupted') and
            notice['status']==payload['priorNoticeStatus'] and bool(notice['ended_at']) and notice['error_code']!='BOT_RESULT_ALREADY_DELIVERED')


def examine(path,proof):
    scope=proof['expect']['scope']
    run=scope['workRunId']
    with closing(sqlite3.connect(path.as_uri()+'?mode=ro&immutable=1',uri=True)) as conn:
        conn.execute('PRAGMA query_only=ON')
        assert conn.execute('PRAGMA quick_check').fetchone()==('ok',)
        assert conn.execute('PRAGMA foreign_key_check').fetchall()==[]
        def access(action, table, _column, database, _trigger):
            if action in (sqlite3.SQLITE_SELECT,sqlite3.SQLITE_FUNCTION):
                return sqlite3.SQLITE_OK
            if action==sqlite3.SQLITE_READ and database=='main' and table in KNOWN_TABLES:
                return sqlite3.SQLITE_OK
            return sqlite3.SQLITE_DENY
        conn.set_authorizer(access)
        conn.row_factory=sqlite3.Row
        q=lambda sql,*params:[dict(v) for v in conn.execute(sql,params)]
        work=just_one(q('SELECT id,work_id,project_id,team_id,state,ended_at FROM bot_work_runs WHERE id=?',run))
        assert (work['work_id'],work['project_id'],work['team_id'],work['state'])==(scope['workId'],scope['projectId'],scope['teamId'],'delivered') and work['ended_at']
        def ledger(kind):
            return [{**{k:value for k,value in v.items() if k!='payload_json'},'body':json.loads(v['payload_json'])} for v in q('''SELECT seq,id,causation_id,persisted_at,payload_json FROM bot_work_events
                WHERE work_run_id=? AND work_id=? AND authority='host' AND kind=? ORDER BY seq''',run,scope['workId'],kind)]
        asked=just_one(ledger('work-delivery-requested'))
        closed=just_one(ledger('work-delivery-verified'))
        assert closed['seq']>asked['seq'] and closed['persisted_at']==work['ended_at']
        assert closed['causation_id']==asked['id']==closed['body']['proof']['receiptId']
        assert (proof['result']['delivery'] in (asked['id'],closed['id']))
        owner=asked['body']['source']
        expected=proof['expect']
        head=just_one(q('SELECT task_id,id,instance_id FROM bot_work_actor_bindings WHERE work_run_id=? AND work_id=? AND node_key IS NULL',run,scope['workId']))
        assert (head['task_id'],head['id'],head['instance_id'])==(owner['taskId'],owner['actorBindingId'],owner['memberId'])
        terminal=just_one(q('SELECT task_id,run_id,turn_id,status,native_turn_id,ended_at FROM agent_turns WHERE turn_id=?',owner['turnId']))
        assert (terminal['task_id'],terminal['run_id'],terminal['status'])==(owner['taskId'],owner['runId'],'completed') and terminal['native_turn_id'] and terminal['ended_at']
        assert epoch(terminal['ended_at'])<=closed['persisted_at']
        attempts=q('''SELECT b.id,b.node_key,b.member_id,b.state,b.source_task_id,b.source_actor_id,b.agent_task_id,b.agent_turn_id,b.agent_run_id,b.agent_attempt_id,b.delegation_id,b.terminal_json,
                   d.delivery_state,d.result_revision,d.parent_task_id,a.notified_at,json_extract(a.input_ref,'$.followUps') AS followups,
                   t.turn_id AS notice_id
                   FROM bot_execution_attempts b JOIN agent_delegations d ON d.delegation_id=b.delegation_id AND d.child_task_id=b.agent_task_id AND json_extract(d.target_json,'$.managed')=1
                   JOIN agent_delegation_attempts a ON a.delegation_id=d.delegation_id AND a.attempt_id=b.agent_attempt_id AND a.child_turn_id=b.agent_turn_id
                   JOIN agent_turns t ON t.task_id=d.parent_task_id AND t.source_kind='notification' AND t.client_input_id='result-'||a.attempt_id
                   WHERE b.work_run_id=? AND b.work_id=? ORDER BY b.node_key''',run,scope['workId'])
        assert len(attempts)==3 and {a['member_id'] for a in attempts}=={expected['A'],expected['B'],expected['D']}
        assert len({a['agent_task_id'] for a in attempts})==3
        reads=ledger('actual-result-part-delivered');consumed=ledger('actual-result-consumed');reconciled=ledger('work-result-delivery-reconciled')
        lead_finished=ledger('native-terminal-verified')
        checked=[]
        for a in attempts:
            assert a['state']=='completed' and a['notified_at'] and a['source_actor_id']==head['id']
            assert a['source_task_id']==a['parent_task_id']==head['task_id']
            actual=json.loads(a['terminal_json'])
            orig=just_one(q('SELECT task_id,run_id,turn_id,status FROM agent_turns WHERE turn_id=? AND ended_at IS NOT NULL AND native_turn_id IS NOT NULL',a['agent_turn_id']))
            assert actual==orig and orig['status']=='completed'
            assert just_one([e for e in lead_finished if e['causation_id']==a['id']])['body']['actualTurn']==orig
            result=just_one(q('SELECT id,state,proof_json,proof_digest,consumer_receipt_id,task_id,result_revision,actual_attempt_id FROM bot_actual_results WHERE work_run_id=? AND attempt_id=?',run,a['id']))
            assert result['state']=='consumed' and result['task_id']==a['agent_task_id'] and result['actual_attempt_id']==a['agent_attempt_id']
            expected_key={'taskId':a['agent_task_id'],'attemptId':a['agent_attempt_id'],'resultRevision':a['result_revision']}
            result_proof=json.loads(result['proof_json'])
            assert result_proof['key']==expected_key and result_proof['fullOutput']['complete'] and canonical(result_proof)==result['proof_digest']
            assert result_proof['originalDigest']==canonical({'key':expected_key,'delegationId':a['delegation_id'],'parentTaskId':head['task_id'],'childTurnId':a['agent_turn_id'],'notifiedAt':a['notified_at']})
            consume=just_one([e for e in consumed if e['causation_id']==result['consumer_receipt_id']])
            assert consume['body']['key']==expected_key and consume['body']['proofDigest']==result['proof_digest'] and consume['body']['resultReceiptId']==result['id']
            assert consume['body']['consumer']['kind']=='attempt-terminal' and consume['body']['consumer']['targetId']==a['id'] and consume['seq']<closed['seq']
            card=just_one(q('''SELECT item_id,revision FROM agent_items WHERE task_id=? AND type='notification'
              AND json_extract(payload_ref,'$.sourceKind')='child_result' AND json_extract(payload_ref,'$.delegationId')=?
              AND json_extract(payload_ref,'$.attemptId')=?''',head['task_id'],a['delegation_id'],a['agent_attempt_id']))
            assert card['item_id']==result_proof['receiptRef']
            child_turns=[a['agent_turn_id'],*json.loads(a['followups'] or '[]')]
            assert len(set(child_turns))==len(child_turns) and all(UUID.fullmatch(t) for t in child_turns)
            all_items=q('''SELECT item_id,revision,terminal_state FROM agent_items WHERE task_id=? AND type='assistant_message' AND turn_id IN ('''+','.join('?' for _ in child_turns)+') ORDER BY ordinal',a['agent_task_id'],*child_turns)
            assert all(it['terminal_state']=='completed' for it in all_items)
            observed={}
            parent_turns=set()
            for page in (e for e in reads if e['body'].get('resultId')==result['id']):
                body=page['body'];receiver=body['recipient']
                assert body['key']==expected_key and body['proofDigest']==result['proof_digest'] and page['seq']<asked['seq']
                assert receiver['taskId']==head['task_id'] and receiver['bindingId']==head['id']
                peer=just_one(q('SELECT task_id,run_id,native_turn_id FROM agent_turns WHERE turn_id=?',receiver['turnId']))
                assert peer['task_id']==receiver['taskId'] and peer['run_id']==receiver['runId'] and peer['native_turn_id']
                parent_turns.add(receiver['turnId']);observed.setdefault(body['ref'],[]).append(body)
            card_ref='m14-result-card:'+card['item_id']
            ai_refs=['m14-result-item:'+i['item_id'] for i in all_items]
            assert set(observed)=={card_ref,*ai_refs}
            parts={ref:verify_pages(values) for ref,values in observed.items()}
            exact_output=canonical({'card':parts[card_ref]['sha256'],'parts':[{'id':m['item_id'],'revision':m['revision'],'digest':parts[k]['sha256']} for m,k in zip(all_items,ai_refs)]})
            assert exact_output==result_proof['fullOutput']['digest']
            assert just_one(q('SELECT COUNT(*) AS n FROM agent_tasks WHERE task_id=? AND parent_task_id=?',a['agent_task_id'],head['task_id']))['n']==1
            note=just_one(q('SELECT turn_id,status,error_code,run_id,native_turn_id,started_at,ended_at FROM agent_turns WHERE turn_id=?',a['notice_id']))
            note['relation_state']=a['delivery_state']
            history=q('''SELECT event_type,COUNT(*) AS n FROM agent_events WHERE task_id=? AND event_type IN ('turn.dispatching','turn.started','turn.ended')
              AND json_extract(payload,'$.turnId')=? GROUP BY event_type''',head['task_id'],a['notice_id'])
            timeline={e['event_type']:e['n'] for e in history}
            original_end=q("""SELECT json_extract(payload,'$.status') AS status,json_extract(payload,'$.errorCode') AS error_code,created_at
                  FROM agent_events WHERE task_id=? AND event_type='turn.ended' AND json_extract(payload,'$.turnId')=?""",head['task_id'],a['notice_id'])
            if note['ended_at']:
                assert just_one(original_end)=={'status':note['status'],'error_code':note['error_code'],'created_at':note['ended_at']}
            else:
                assert not original_end
            note.update(ever_dispatched=timeline.get('turn.dispatching',0),ever_started=timeline.get('turn.started',0),end_events=timeline.get('turn.ended',0))
            note.update({key:just_one(q(sql,run,a['notice_id']))['n'] for key,sql in {
                'issue_count':"SELECT COUNT(*) AS n FROM bot_work_events WHERE work_run_id=? AND kind='native-turn-issue-authorized' AND json_extract(payload_json,'$.actualTurnId')=?",
                'admission_count':'SELECT COUNT(*) AS n FROM bot_admissions WHERE work_run_id=? AND turn_id=?',
                'budget_count':'SELECT COUNT(*) AS n FROM bot_budget_operations WHERE work_run_id=? AND turn_id=?',}.items()})
            event=[rec for rec in reconciled if rec['causation_id']==a['notice_id']]
            assert len(event)<=1
            linked={'delegationId':a['delegation_id'],'parentId':head['task_id'],'childId':a['agent_task_id'],'revision':a['result_revision'],
                    'attemptId':a['agent_attempt_id'],'childTurnId':a['agent_turn_id'],'noticeId':a['notice_id'],'botAttemptId':a['id'],
                    'resultId':result['id'],'consumerReceiptId':result['consumer_receipt_id'],'originalDigest':result_proof['originalDigest'],'deliveryReceiptId':asked['id']}
            ok=already_delivered(note,linked,event[0] if event else None,closed['seq'])
            checked.append({'node':a['node_key'],'identities':linked,'notice':note,'reconciled':event[0] if event else None,
                            'resultCompleteDigest':exact_output,'parts':parts,'partCount':len(parts),'parentReadTurns':sorted(parent_turns),
                            'sameTurnAsDeliveryRequest':parent_turns=={owner['turnId']},'closureVerified':ok})
        assert len(consumed)==3 and len(reconciled)<=3 and sum(1 for a in checked if a['reconciled'])==len(reconciled)
        assert len(reads)==sum(part['pages'] for relation in checked for part in relation['parts'].values())
        all_tasks=[head['task_id'],*(a['agent_task_id'] for a in attempts)]
        task_mask=','.join('?' for _ in all_tasks)
        queue=q('SELECT task_id,state,ended_at FROM agent_directory_queue WHERE task_id IN ('+task_mask+')',*all_tasks)
        assert all(t['state']=='released' and t['ended_at'] for t in queue)
        active=q('SELECT COUNT(*) AS n FROM capability_runs WHERE task_id IN ('+task_mask+') AND ended_at IS NULL',*all_tasks)
        assert active==[{'n':0}]
        assert q("SELECT COUNT(*) AS n FROM bot_admissions WHERE work_run_id=? AND state IN ('queued','claimed','unknown')",run)==[{'n':0}]
        return {'scope':scope,'owner':head,'deliveryRequestId':asked['id'],'deliveryVerifiedId':closed['id'],'deliverySeq':closed['seq'],
                'deliveredAt':closed['persisted_at'],'relations':checked,'reconciliations':len(reconciled),'resultParts':len(reads),
                'closedNative':True,'directoryQueueRows':len(queue),'liveAppOpened':False,'wroteBusinessData':False}


def selftest():
    prior={'relation_state':'delivered','status':'canceled','error_code':'BOT_RESULT_ALREADY_DELIVERED','ended_at':'now',
        'native_turn_id':None,'run_id':None,'started_at':None,'ever_dispatched':0,'ever_started':0,'issue_count':0,'admission_count':0,'budget_count':0}
    fields=('delegationId','parentId','childId','revision','attemptId','childTurnId','noticeId','botAttemptId','resultId','consumerReceiptId','originalDigest','deliveryReceiptId')
    identity={key:key for key in fields}
    rec={'seq':4,'body':{**identity,'priorNoticeStatus':'accepted'}}
    assert already_delivered(prior,identity,rec,5)
    assert not already_delivered({**prior,'relation_state':'queued_for_parent'},identity,rec,5)
    assert not already_delivered({**prior,'ever_dispatched':1},identity,rec,5)
    assert not already_delivered({**prior,'error_code':'OPEN_FAILED'},identity,rec,5)
    assert already_delivered({**prior,'status':'failed','error_code':'OPEN_FAILED'},identity,{'seq':4,'body':{**identity,'priorNoticeStatus':'failed'}},5)
    assert not already_delivered(prior,identity,{'seq':4,'body':{**identity,'priorNoticeStatus':'failed'}},5)
    assert already_delivered({**prior,'status':'completed','native_turn_id':'native','error_code':None},identity,None,5)
    chunk={'totalBytes':4,'partDigest':'a'*64}
    first={**chunk,'offset':0,'bytes':2,'nextOffset':2}
    last={**chunk,'offset':2,'bytes':2,'nextOffset':None}
    assert verify_pages([last,first,first])=={'sha256':'a'*64,'bytes':4,'pages':3}
    for bad in ([last],[first],[first,{**last,'partDigest':'b'*64}],[first,{**last,'nextOffset':4}]):
        try:verify_pages(bad)
        except AssertionError:pass
        else:raise AssertionError('Invalid page series was accepted')
    return {'syntheticAssertions':12,'includesHistoricalFailedAndCompletedControls':True,'databaseOpened':False}


def main():
    parser=ArgumentParser(description='Read-only A045 result and delivery closure verifier')
    parser.add_argument('--closed')
    parser.add_argument('--expect',choices=('baseline-red','fixed'),default='baseline-red')
    parser.add_argument('--binding',type=Path)
    parser.add_argument('--binding-sha256')
    parser.add_argument('--self-test',action='store_true')
    args=parser.parse_args()
    if args.self_test:
        assert not args.closed and not args.binding
        print(json.dumps(selftest(),indent=2));return
    spec=get_binding(args)
    path,initial,proof,seal=bind_closed(spec,args.closed)
    result=examine(path,proof)
    assert closed_file(path)==initial and digest(path)==spec['databaseSha256']
    result.update(seal=seal,immutable=True,credentialsRead=False,baselineRed=args.expect=='baseline-red')
    print(json.dumps(result,indent=2))
    if args.expect=='baseline-red':
        assert result['reconciliations']==0 and result['resultParts']==13
        notes=[r['notice'] for r in result['relations']]
        assert all(note['relation_state']=='queued_for_parent' for note in notes)
        assert sorted(note['status'] for note in notes)==['accepted','accepted','failed']
        for note in notes:
            if note['status']=='failed':
                assert note['error_code']=='OPEN_FAILED' and epoch(note['ended_at'])>result['deliveredAt']
            else:
                assert not note['ended_at'] and not any(note[k] for k in ('run_id','native_turn_id','started_at','ever_dispatched','ever_started','end_events','issue_count','budget_count','admission_count'))
    else:
        assert all(relation['closureVerified'] for relation in result['relations']), 'Original delivery has unresolved notification or relation closure'


if __name__=='__main__':
    main()
