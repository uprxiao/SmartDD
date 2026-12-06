"""Seed/verify synthetic accepted queue receipts only in this driver's isolated app database.
Run only after successful normal exit of identity-checked App. Never target daily data.
"""
import datetime as dt
import json
import pathlib
import re
import sqlite3
import sys
import uuid

op, dbpath, task, manifest, diagnostics = sys.argv[1:]
assert diagnostics in ("yes", "no")
dbpath, manifest = pathlib.Path(dbpath).resolve(strict=True), pathlib.Path(manifest).resolve()
assert re.fullmatch(r'/private/tmp/willyou-b18-queue-[A-Za-z0-9]+/app-run-[A-Za-z0-9]+/data/smartdd.db', str(dbpath)), dbpath
assert manifest == dbpath.parent.parent / 'seed.json'
stamp = dt.datetime.now(dt.timezone.utc)
def at(n=0): return (stamp + dt.timedelta(milliseconds=n)).isoformat(timespec='milliseconds').replace('+00:00','Z')
def u(): return str(uuid.uuid4())
def j(v): return json.dumps(v, ensure_ascii=False, separators=(',',':'))
db=sqlite3.connect(str(dbpath) if op=='seed' else dbpath.as_uri()+'?mode=ro',uri=op!='seed')
db.row_factory=sqlite3.Row
db.execute('PRAGMA foreign_keys=ON')
def rows(sql, *args): return [dict(v) for v in db.execute(sql,args)]
def one(sql, *args):
    r=rows(sql,*args)
    assert len(r)==1, (sql,r)
    return r[0]
def insert(table,**record):
    keys=','.join(record);q=','.join(['?']*len(record))
    db.execute(f'INSERT INTO {table} ({keys}) VALUES ({q})', list(record.values()))
def event(t,kind,payload,ts,id=None,revision=None):
    seq=one('select coalesce(max(seq),0)+1 as n from agent_events where task_id=?',t)['n']
    insert('agent_events',task_id=t,seq=seq,event_type=kind,item_id=id,revision=revision,payload=j(payload),created_at=ts)
def item(t,turn,kind,body,ts,key=None):
    ii=u()
    ordinal=one('select coalesce(max(ordinal),0)+1 as n from agent_items where task_id=?',t)['n']
    insert('agent_items',item_id=ii,task_id=t,turn_id=turn,type=kind,ordinal=ordinal,revision=1,native_key=key or 'host:'+ii,payload_ref=j(body),terminal_state='completed',created_at=ts,updated_at=ts)
    event(t,'item.created',dict(type=kind,ordinal=ordinal,payload=body),ts,ii,1)
    return ii
def accept(t,client,text,source,ts):
    ti=u()
    insert('agent_turns',turn_id=ti,task_id=t,client_input_id=client,input_ref=j(dict(text=text)),source_kind=source,status='accepted',accepted_at=ts)
    event(t,'turn.accepted',dict(turnId=ti,clientInputId=client,sourceKind=source),ts)
    item(t,ti,'user_message',dict(text=text,sourceKind=source),ts,'input:'+ti)
    return ti
def end(t,ti,status,code,ts):
    db.execute('UPDATE agent_turns SET status=?,error_code=?,ended_at=? WHERE turn_id=?',(status,code,ts,ti))
    event(t,'turn.ended',dict(turnId=ti,status=status,errorCode=code),ts)
def receipt(ti):
    r=one('select * from agent_turns where turn_id=?',ti)
    return dict(turnId=ti,clientInputId=r['client_input_id'],acceptedAt=r['accepted_at'],sourceKind=r['source_kind'],status=r['status'],text=json.loads(r['input_ref'])['text'])
parent=one("select * from tasks where id=? and title='B18 recovery fixture'",task)
assert pathlib.Path(parent['cwd']).resolve()==dbpath.parent.parent/'project'
if op=='seed':
    assert not manifest.exists()
    assert one("select count(*) n from tasks")['n']==1
    assert one("select count(*) n from capability_runs where state IN ('active','preparing','stopping','orphaned')")['n']==0
    initial=one("select * from agent_turns where task_id=? and source_kind='user' and status='completed'",task)
    assert json.loads(initial['input_ref'])['text']=='B18_OLD_USER_INPUT'
    history=one("select item_id,payload_ref from agent_items where task_id=? and turn_id=? and type='assistant_message' and json_extract(payload_ref,'$.text')='B18_OLD_HISTORY'",task,initial['turn_id'])
    old=one("select b.* from agent_bindings b join capability_runs r on b.binding_id=r.binding_id where r.run_id=?",initial['run_id'])
    usage=json.loads(one("select payload from agent_events where task_id=? and event_type='binding.context_usage' and json_extract(payload,'$.bindingId')=?",task,old['binding_id'])['payload'])
    assert (usage['usedTokens'],usage['windowTokens'])==(20000,475000),usage
    sel=one('select * from agent_tasks where task_id=?',task)
    selection=json.loads(sel['selection_json'])
    with db:
        db.execute("UPDATE agent_tasks SET mode='multi' WHERE task_id=?",(task,))
        event(task,'delegation.enabled',{},at())
        children,receipts=[],[]
        for n in range(1,13):
            ts=at(n*10)
            title=f'B18_CHILD_{n}'
            child,delegation,attempt=u(),u(),u()
            clone=dict(parent,id=child,title=title,first_message=title,native_session_id=None,created_at=int(stamp.timestamp()*1000),updated_at=int(stamp.timestamp()*1000))
            insert('tasks',**clone)
            insert('agent_tasks',task_id=child,parent_task_id=task,selection_json=sel['selection_json'],mode='single',created_at=ts,updated_at=ts)
            event(child,'task.created',dict(selection=selection),ts)
            childTurn=accept(child,'delegate-'+attempt,title,'delegation',ts)
            end(child,childTurn,'completed',None,ts)
            result=item(task,None,'notification',dict(sourceKind='child_result',delegationId=delegation,childTaskId=child,attemptId=attempt,status='completed',summary=title,sourceItemIds=[],commits=None,title=title),ts)
            target=dict(profile=dict(profileId=selection['profileId'],driverId=selection['driverId'],name='B18 fixture Codex',revision='legacy-test-only',available=True,models=['gpt-5.4']),model='gpt-5.4',tier='ask',parentTier='full',requestedAccess='read',actualAccess='read',strategy='serial',parentCwd=parent['cwd'],title=title,directoryIdentity=parent['cwd'],resultItemId=result)
            insert('agent_delegations',delegation_id=delegation,parent_task_id=task,child_task_id=child,parent_run_id=initial['run_id'],target_json=j(target),access='read',request_key='request-'+attempt,result_revision=1,delivery_state='queued_for_parent',created_at=ts,updated_at=ts)
            insert('agent_delegation_attempts',attempt_id=attempt,delegation_id=delegation,ordinal=1,kind='initial',input_ref=j(dict(text=title)),child_turn_id=childTurn,notified_at=ts,created_at=ts)
            ti=accept(task,'result-'+attempt,f'宿主子任务结果通知（来源 child_result，不是新的真人授权）。结果引用 {result}；子任务 {title} / {child}，attempt 1 状态 completed。正文通过 wy_observe 领取；此通知不含新授权。','notification',ts)
            children.append(dict(childTaskId=child,childTurnId=childTurn,delegationId=delegation,attemptId=attempt,resultItemId=result))
            receipts.append(receipt(ti))
        other=accept(task,'business-result-'+u(),'B18_OTHER_HOST_NOTICE','notification',at(130))
        receipts.append(receipt(other))
        for n in range(1,3):
            later=accept(task,'in-b18-'+u(),f'B18_USER_QUEUE_{n}','user',at(130+n*10))
            receipts.append(receipt(later))
        event(task,'task.user_stopped',dict(subtree=False),at(165))
        notices={}
        if diagnostics=='yes':
            notices['directory']=item(task,None,'system_notice',dict(code='directoryHandoff',detail='B19_DIRECTORY_HANDOFF_FIXTURE；目录交接测试详情',sourceKind='system'),at(170))
            notices['directory2']=item(task,None,'system_notice',dict(code='directoryHandoff',detail='B19_SECOND_DIRECTORY_HANDOFF_FIXTURE；另一条交接明细',sourceKind='system'),at(180))
            notices['guardian']=item(task,None,'system_notice',dict(code='guardianWarning',detail='B19_GUARDIAN_WARNING_FIXTURE',sourceKind='system'),at(190))
            notices['unknown']=item(task,None,'system_notice',dict(code='newFixtureWarning',detail='B19_UNKNOWN_FIXTURE',sourceKind='system'),at(200))
            notices['portableContext']=item(task,None,'system_notice',dict(code='portableContextRecovery',detail='B19_PORTABLE_CONTEXT_RECOVERY_FIXTURE',sourceKind='system'),at(210))
            notices['portableResult']=item(task,None,'system_notice',dict(code='portableResultRecovery',detail='B19_PORTABLE_RESULT_RECOVERY_FIXTURE',sourceKind='system'),at(220))
        assert not rows('pragma foreign_key_check')
    manifest.write_text(j(dict(task=task,usage={k:usage[k] for k in ['usedTokens','windowTokens']},oldNativeId=old['native_id'],oldBindingId=old['binding_id'],historyItemId=history['item_id'],initialTurnId=initial['turn_id'],children=children,receipts=receipts,notices=notices)))
    print(manifest.read_text())
elif op=='verify':
    m=json.loads(manifest.read_text())
    assert m['task']==task
    turns=rows("select t.*,r.binding_id,b.native_id from agent_turns t join capability_runs r on t.run_id=r.run_id join agent_bindings b on r.binding_id=b.binding_id where t.task_id=? and t.status='completed' order by t.accepted_at,t.rowid",task)
    assert len(turns)==16,turns
    assert turns[0]['turn_id']==m['initialTurnId']
    assert turns[0]['binding_id']==m['oldBindingId']
    assert [t['turn_id'] for t in turns[1:]]==[r['turnId'] for r in m['receipts']]
    binding=turns[1]['binding_id']
    assert binding==m['oldBindingId']
    assert all(t['binding_id']==binding for t in turns[1:])
    assert not rows("select payload from agent_events where task_id=? and event_type='binding.portable_reset'",task)
    for a,b in zip(turns[1:],m['receipts']):
        assert receipt(a['turn_id'])==dict(b,status='completed')
        assert a['error_code'] is None and a['started_at'] and a['native_turn_id']
        assert len(rows("select payload from agent_events where task_id=? and event_type='turn.started' and json_extract(payload,'$.turnId')=?",task,b['turnId']))==1
    for c in m['children']:
        assert one('select delivery_state from agent_delegations where delegation_id=?',c['delegationId'])['delivery_state']=='delivered'
        assert one('select count(*) n from agent_delegation_attempts where delegation_id=?',c['delegationId'])['n']==1
        assert one('select count(*) n from agent_turns where task_id=?',c['childTaskId'])['n']==1
        assert one('select status from agent_turns where turn_id=?',c['childTurnId'])['status']=='completed'
        assert one('select count(*) n from capability_runs where task_id=?',c['childTaskId'])['n']==0
        assert one('select count(*) n from agent_items where item_id=?',c['resultItemId'])['n']==1
    assert one("select count(*) n from agent_items where item_id=? and json_extract(payload_ref,'$.text')='B18_OLD_HISTORY'",m['historyItemId'])['n']==1
    assert one('select count(*) n from agent_bindings where task_id=?',task)['n']==1
    assert one("select count(*) n from agent_turns where task_id=? and status='accepted'",task)['n']==0
    for code,id in m['notices'].items():
        assert one('select count(*) n from agent_items where task_id=? and item_id=?',task,id)['n']==1
    assert not rows('pragma foreign_key_check')
    print(j(dict(bindingId=binding,nativeId=turns[1]['native_id'],turns=[dict(turnId=t['turn_id'],nativeTurnId=t['native_turn_id'],clientInputId=t['client_input_id'],bindingId=t['binding_id']) for t in turns],noDuplicateChildRuns=True,historyPreserved=True,allChildrenDelivered=True,foreignKeysIntact=True,noticesPreserved=True)))
else:
    raise AssertionError(op)
