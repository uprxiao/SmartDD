from pathlib import Path
from hashlib import sha256
import json,re,sqlite3
root=Path(__file__).resolve().parent
live=Path('/private/tmp/willyou-a005-native-2yby4ilj')
def h(p):
    with p.open('rb') as f:
        return __import__('hashlib').file_digest(f,'sha256').hexdigest()
def canonical(data):
    return json.dumps(data,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()
orig=live/'userData'/'will-qualification.sqlite'
before=h(orig)
actual=json.loads((live/'result.json').read_text())
closed=json.loads((live/'closed-work-audit.json').read_text())
assert before==closed['originalFileDigests'][orig.name] and closed['hostAbsent'] and actual['closedNormally']
work,run=(actual['work'][k] for k in ['workId','workRunId'])
fixture=root/'fixture'
fixture.mkdir(mode=0o700,exist_ok=False)
user=fixture/'userData'
user.mkdir(mode=0o700)
destination=fixture/'safe-a046.sqlite'
tables=(
  'projects','project_dirs','bot_teams','bot_instances','bot_instance_revisions','bot_templates','bot_template_revisions','bot_rule_revisions',
  'bot_work_types','bot_content_objects','bot_content_operations','bot_works','bot_work_confirmations','bot_requirement_revisions',
  'bot_work_runs','bot_work_events','bot_launch_preparations','bot_launch_clock','bot_work_decisions','bot_team_execution_snapshots',
  'bot_work_actor_bindings','bot_plan_heads','bot_plan_revisions','bot_plan_nodes','bot_admissions','bot_execution_attempts','bot_artifacts',
  'bot_artifact_versions','bot_handoffs','bot_operation_evidence','bot_review_receipts','bot_group_messages','bot_group_message_roots',
  'agent_turns','capability_runs','agent_bindings')
with sqlite3.connect(orig.as_uri()+'?mode=ro&immutable=1',uri=True) as source, sqlite3.connect(destination) as out:
    source.row_factory=sqlite3.Row
    rows={}
    for t in tables:
        ddl=source.execute("SELECT sql FROM sqlite_master WHERE name=? AND type='table'",(t,)).fetchone()[0]
        out.execute(ddl)
        original_rows=source.execute('SELECT * FROM '+t).fetchall()
        out.executemany(f'INSERT INTO {t} VALUES ('+','.join('?' for _ in source.execute(f'PRAGMA table_info({t})'))+')',original_rows)
        rows[t]=len(original_rows)
    assert rows['projects']==rows['bot_works']==rows['bot_work_runs']==rows['bot_execution_attempts']==1
    assert out.execute("SELECT count(*) FROM sqlite_master WHERE name IN ('app_secrets','ai_providers','agent_events','ai_run_configs')").fetchone()[0]==0
    assert out.execute('PRAGMA quick_check').fetchone()[0]=='ok'
    old=source.execute('SELECT id,project_id,team_id,origin_id,entry_kind FROM bot_works WHERE id=?',(work,)).fetchone()
    receipt_rows=source.execute("SELECT id,seq,kind,authority,payload_json FROM bot_work_events WHERE work_run_id=? AND kind IN ('work-delivery-requested','work-delivery-verified','document-validation-executed') ORDER BY seq",(run,)).fetchall()
    events=[{**dict(x),'payload_json':json.loads(x['payload_json'])} for x in receipt_rows]
    effect=next(e for e in events if e['kind']=='work-delivery-requested')
    verified=next(e for e in events if e['kind']=='work-delivery-verified')
    assert verified['payload_json']['proof']['receiptId']==effect['id'] and effect['authority']==verified['authority']=='host'
    assert old['entry_kind']=='group'
    contents=[]
    for row in source.execute("SELECT * FROM bot_content_objects WHERE owner_kind IN ('team','instance','template','work')"):
        id=row['id']
        assert re.fullmatch('[a-f0-9-]{36}',id)
        owner={'kind':row['owner_kind'],'id':row['owner_id'],'projectId':row['project_id']}
        rel=Path('objects')/sha256(canonical(owner)).hexdigest()/id
        found=[prefix for prefix in ['bot-content','bot-work-content'] if (live/'userData'/prefix/rel).is_file()]
        assert len(found)==1
        tag=found[0]
        src=live/'userData'/tag/rel
        assert not src.is_symlink()
        data=src.read_bytes()
        assert len(data)==row['bytes'] and sha256(data).hexdigest()==row['digest']
        target=user/tag/rel
        target.parent.mkdir(parents=True,exist_ok=True)
        with target.open('xb') as f: f.write(data)
        contents.append({'path':str(target.relative_to(user)),'digest':row['digest'],'kind':row['content_kind']})
    # No user approval after the original successful delivery besides its prior requirement confirmation.
    expiry=source.execute("SELECT ended_at,state FROM bot_work_runs WHERE id=?",(run,)).fetchone()
    assert expiry['state']=='delivered' and expiry['ended_at'] and rows['bot_work_decisions']==0
    assert source.execute("SELECT count(*) FROM bot_work_events WHERE work_id=? AND authority='local-user' AND seq > ?",(work,effect['seq'])).fetchone()[0]==0
assert h(orig)==before
(root/'actual-delivery.json').write_text(json.dumps({'databaseBeforeAfter':before,'originalCurrentAsar':actual['asarSha256'],'oldScope':{'projectId':old['project_id'],'teamId':old['team_id'],'workId':work,'origin':{'kind':'group','groupId':old['origin_id']}},'oldRunId':run,'deliveryEvents':events,'originalStates':dict(expiry),'originalUserDecisionsAfterDeliveryRequest':0,'safeTableCounts':rows,'contentObjects':contents,'safeFixtureSha256':h(destination)},ensure_ascii=False,indent=2)+'\n')
print('Original exact delivery and author evidence frozen; safe source subset plus verified named content copies prepared.')
