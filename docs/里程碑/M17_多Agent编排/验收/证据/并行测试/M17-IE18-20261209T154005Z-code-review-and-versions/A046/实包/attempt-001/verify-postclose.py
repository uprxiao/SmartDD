from contextlib import closing
from hashlib import sha256
from pathlib import Path
import json
import re
import sqlite3
import sys

root=Path(__file__).resolve().parent
assert root==Path('/private/tmp/willyou-a046-feedback.asG1h3VN')
assert len(sys.argv)==2 and re.fullmatch(r'actual-[1-9][0-9]*',sys.argv[1])
e=root/'evidence'
out=e/sys.argv[1]
old=json.loads((e/'provided-original-and-safe-snapshot.json').read_text())
scope=old['history']
planned=old['plannedInput']
result=json.loads((out/'result.json').read_text())
assert result['result']=='observed-scoped' and not result['renderedHttpRequests']
assert not result['cleanup']['rendererErrors'] and result['cleanup']['exit']['code']==0
assert result['cleanup']['ownerAfter']['state']=='stopped'
assert result['cleanup']['fixtureSourceUnchanged'] and result['cleanup']['readOnlyA005SourceUnchanged']

def digest(p):
    return sha256(p.read_bytes()).hexdigest()

def readonly(p):
    assert p.resolve()==p and p.is_file()
    assert not any(Path(str(p)+suffix).exists() for suffix in ('-wal','-shm'))
    db=sqlite3.connect(p.as_uri()+'?mode=ro&immutable=1',uri=True)
    db.row_factory=sqlite3.Row
    return closing(db)

def many(db,query,args=()):
    return [dict(row) for row in db.execute(query,args)]

def one(db,query,args=()):
    [row]=many(db,query,args)
    return row

local=root/'userData/smartdd.db'
immutable=Path(old['originalDbReference'])
original=Path(old['sanitizedSourceRoot'])
expected_sha=old['sourcePreservation']['userData/smartdd.db']
assert digest(immutable)==expected_sha
for rel,expected in old['sourcePreservation'].items():
    assert digest(original/rel)==expected
    if rel!='userData/smartdd.db':
        assert digest(root/rel)==expected
changes={}
immutable_tables=[]
with readonly(immutable) as before,readonly(local) as after:
    for db in (before,after):
        assert db.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
        assert not db.execute('PRAGMA foreign_key_check').fetchall()
        assert db.execute('SELECT COUNT(*) FROM app_secrets').fetchone()[0]==0
        assert db.execute("SELECT COUNT(*) FROM ai_providers WHERE secret_ref IS NOT NULL OR key_hint IS NOT NULL OR endpoints NOT LIKE '%127.0.0.1:1%'").fetchone()[0]==0
        assert db.execute('SELECT COUNT(*) FROM capability_runs WHERE ended_at IS NULL').fetchone()[0]==0
        assert db.execute('SELECT COUNT(*) FROM bot_work_runs').fetchone()[0]==1
        assert db.execute('SELECT COUNT(*) FROM agent_turns').fetchone()[0]==3
    fields=(scope['workId'],)
    assert one(before,'SELECT * FROM bot_works WHERE id=?',fields)==one(after,'SELECT * FROM bot_works WHERE id=?',fields)
    assert one(before,"SELECT * FROM bot_work_events WHERE kind='work-delivery-verified' AND work_id=?",fields)==one(
        after,"SELECT * FROM bot_work_events WHERE kind='work-delivery-verified' AND work_id=?",fields)
    assert one(after,"SELECT causation_id FROM bot_work_events WHERE kind='work-delivery-verified' AND work_id=?",fields)['causation_id']==scope['verifiedDelivery']['receiptId']

    final=json.loads((out/'read-only-old-delivery-and-followup-receipts.json').read_text())
    new_id=final['followup']['id']
    assert new_id!=scope['workId']
    new=one(after,'SELECT * FROM bot_works WHERE id=?',(new_id,))
    assert (new['state'],new['entry_kind'],new['project_id'],new['team_id'],new['origin_id'],new['source_task_id'])==(
        'confirmed','group',scope['projectId'],scope['teamId'],scope['groupId'],None)
    assert new['directory_id']==old['fixtureProjectDirectory']['id']
    assert not many(after,'SELECT * FROM bot_work_runs WHERE work_id=?',(new_id,))
    version=one(after,'SELECT * FROM bot_requirement_revisions WHERE work_id=?',(new_id,))
    req=json.loads(version['content_json'])
    assert version['id']==new['current_revision_id']==final['followup']['requirement']['id']
    assert version['revision_no']==1
    assert req['title']==planned['title'] and req['acceptanceCriteria']==[{'id':'AC1','description':planned['acceptance']}]
    assert req['attachments']==[]
    assert version['digest']==final['followup']['confirmation']['requirementDigest']
    blob_id=version['content_id']
    disk_object,=list((root/'userData/bot-work-content/objects').glob('*/'+blob_id))
    assert disk_object.resolve()==disk_object and disk_object.is_file()
    assert disk_object.read_text()==planned['markdown']
    assert req['content']['id']==blob_id and req['content']['digest']==digest(disk_object) and req['content']['bytes']==disk_object.stat().st_size
    confirmation=one(after,'SELECT * FROM bot_work_confirmations WHERE work_id=?',(new_id,))
    assert (confirmation['id'],confirmation['actor_ref'],confirmation['requirement_revision_id'],confirmation['requirement_digest'])==(
        new['confirmation_id'],'local-user',version['id'],version['digest'])
    assert confirmation['id']!=one(after,'SELECT confirmation_id FROM bot_works WHERE id=?',fields)['confirmation_id']
    draft_event,confirm_event=many(after,'SELECT * FROM bot_work_events WHERE work_id=? ORDER BY seq',(new_id,))
    assert (draft_event['kind'],confirm_event['kind'])==('draft-created','requirement-confirmed')
    for event in (draft_event,confirm_event):
        assert (event['authority'],event['work_run_id'])==('local-user',None)
        p=json.loads(event['payload_json'])
        assert p['revisionId']==version['id'] and p['digest']==version['digest']
    assert confirm_event['causation_id']==confirmation['id']
    assert draft_event['causation_id']==new['create_request_id']

    feedback=one(after,'SELECT * FROM bot_group_messages')
    assert not many(before,'SELECT * FROM bot_group_messages')
    assert (feedback['kind'],feedback['work_id'],feedback['source_task_id'],feedback['source_turn_id'],feedback['initial_revision_id'],feedback['state'])==(
        'reply',scope['workId'],None,None,None,'blocked')
    assert feedback['body']==planned['feedback'] and feedback['client_request_id']==final['feedback']['requestId']
    assert feedback['recipient_instance_id']==scope['member']['id'] and feedback['recipient_revision_id']==scope['member']['revisionId']
    assert '原冻结负责人已结束或不可核' in feedback['detail']
    assert not many(after,'SELECT * FROM bot_group_messages WHERE work_id=?',(new_id,))

    expected_counts={'bot_works':1,'bot_requirement_revisions':1,'bot_work_confirmations':1,'bot_work_events':2,'bot_group_messages':1,
                     'bot_content_objects':1,'bot_content_operations':1}
    domain_names="SELECT name FROM sqlite_master WHERE type='table' AND (name GLOB 'bot_*' OR name GLOB 'agent_*' OR name GLOB 'project*' OR name IN ('tasks','capability_runs')) ORDER BY name"
    table_names=[row[0] for row in before.execute(domain_names)]
    assert table_names==[row[0] for row in after.execute(domain_names)]
    for table in table_names:
        b=many(before,'SELECT * FROM '+table+' ORDER BY rowid')
        a=many(after,'SELECT * FROM '+table+' ORDER BY rowid')
        if b==a:
            immutable_tables.append(table)
        elif table=='bot_launch_clock':
            assert len(b)==len(a)==1 and b[0]['id']==a[0]['id']==1
            changes[table]={'operationalTimeOnly':True}
        else:
            assert table in expected_counts,('unexpected table change',table)
            assert b==a[:len(b)] and len(a)-len(b)==expected_counts[table],(table,len(a),len(b))
            if table in ('bot_content_objects','bot_content_operations'):
                assert all(x['owner_id']==new_id and x['owner_kind']=='work' for x in a[len(b):])
            changes[table]={'appendOnly':True,'added':len(a)-len(b)}
    assert set(expected_counts)<=set(changes)

inputs=[v.get('spec',{}).get('text') for v in result['inputs'] if v['kind']=='click']
for label in ('回复当前工作','发送给团队','新建 Work','保存需求草稿','确认此需求版本'):
    assert inputs.count(label)==1,label
assert '发起独立工作' not in inputs
assert not any(v and '启动' in v for v in inputs)
summary={'case':'M17-A046 E Steps 2–3 scoped','oldWork':scope['workId'],'oldArtifact':scope['artifact']['versionId'],
         'oldArtifactSha256':scope['artifact']['digest'],'oldDeliveredReceipt':scope['verifiedDelivery']['receiptId'],
         'exactFeedback':{'id':feedback['id'],'originalRequestId':feedback['client_request_id'],'body':feedback['body'],
                          'state':feedback['state'],'closedOriginalLead':True,'newTurns':0},
         'newWork':{'id':new_id,'currentRequirementId':version['id'],'revision':1,'digest':version['digest'],'contentSha256':digest(disk_object),
                    'confirmationId':confirmation['id'],'actor':confirmation['actor_ref'],'state':new['state'],'newRunCount':0},
         'scopedTablesUnchanged':immutable_tables,'classifiedChanges':changes,'closedSqlite':True,
         'oldSanitizedSourceFilesVerified':len(old['sourcePreservation']),'rendererHttpRequests':0,
         'originalOwnerNoNewNativeTurn':True,'noNewLaunchOrFormalPlanPrepared':True}
(out/'postclose-audit.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'old':summary['oldWork'],'new':new_id,'extraRows':changes,'unchanged':len(immutable_tables)},ensure_ascii=False))
