from contextlib import closing
from hashlib import sha256
from pathlib import Path
from uuid import UUID
import json
import sqlite3
import subprocess
import sys

root=Path(__file__).resolve().parent
assert root==Path('/private/tmp/willyou-a078-doc-team-e.UKCyeU01')
evidence=root/'evidence'
stage=sys.argv[1]
assert stage in ('before-cold','after-cold-route-observed','finished')
db_path=root/'userData/smartdd.db'
assert db_path.resolve()==db_path and not db_path.with_name('smartdd.db-wal').exists() and not db_path.with_name('smartdd.db-shm').exists()
config=json.loads((evidence/'configured.json').read_text())
seed=json.loads((evidence/'seed.json').read_text())
earlier=json.loads((evidence/'before-resume.json').read_text())
asm=json.loads(Path('/private/tmp/M17-A027-git-author-policy.NR1Pvkmo/package-verification.json').read_text())
helper=str(Path(asm['appPath'])/'Contents/Resources/native/willyou-process-identity')
assert config['projectId']==earlier['projectId'] and config['typeId']==earlier['typeId']
assert (db_path.stat().st_dev,db_path.stat().st_ino)==(earlier['databaseIdentity']['device'],earlier['databaseIdentity']['inode'])

def closed_process(slot):
    x=json.loads((evidence/slot/'result.json').read_text())
    assert x['packageSha256']==asm['asarSha256'] and not x['renderedHttpRequests']
    assert x['cleanup']['fixtureSourceUnchanged'] and x['cleanup']['walClosed'] and not x['cleanup']['rendererErrors']
    pid=x['launch']['owner']['pid'];port=int(x['launch']['info']['port'].split('=')[1])
    exit=x['cleanup']['exit']
    assert exit['pid']==pid and exit['code']==0 and exit['signal'] is None
    same=json.loads(subprocess.check_output([helper,str(pid)],encoding='utf8',timeout=5))
    assert same['state']=='stopped'
    listen=subprocess.run(['/usr/sbin/lsof','-nP','-iTCP:'+str(port),'-sTCP:LISTEN'],capture_output=True,text=True,timeout=5)
    assert listen.returncode==1 and not listen.stdout.strip()
    return {'slot':slot,'status':x['status'],'pid':pid,'port':port,'exit':exit,'noListener':True,
            'shots':[{k:s[k] for k in ('name','sha256')} for s in x['shots']]}
slots=['configuration','configuration-2']+(['cold'] if stage!='before-cold' else [])+(['cold-2'] if stage=='finished' else [])
closed=[closed_process(slot) for slot in slots]
assert all(row['status']==('failed' if row['slot'] in ('configuration','cold') else 'observed') for row in closed)
holders=subprocess.run(['/usr/sbin/lsof','-nP',str(db_path)],capture_output=True,text=True,timeout=8)
assert holders.returncode==1 and not holders.stdout.strip()
source=root/'non-git-docs'/'source.md'
source_hash=sha256(source.read_bytes()).hexdigest()
assert {item.name for item in source.parent.iterdir()}=={'source.md'}
assert all(json.loads((evidence/x/'result.json').read_text())['fixtureSourceSha256']==source_hash for x in slots)

def digest(value):
    return sha256(json.dumps(value,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()).hexdigest()

def stable_method(key):
    bs=bytearray(sha256(('willyou.bot-seed/v1\0official-method\0'+key).encode()).digest()[:16])
    bs[6]=(bs[6]&15)|80
    bs[8]=(bs[8]&63)|128
    return str(UUID(bytes=bytes(bs)))

with closing(sqlite3.connect(db_path.as_uri()+'?mode=ro&immutable=1',uri=True)) as db:
    db.row_factory=sqlite3.Row
    assert db.execute('PRAGMA quick_check').fetchone()[0]=='ok'
    assert not db.execute('PRAGMA foreign_key_check').fetchall()
    def rows(sql,*arguments):
        return [dict(r) for r in db.execute(sql,arguments)]
    def count(tbl):
        assert tbl.replace('_','').isalnum()
        return db.execute('SELECT COUNT(*) FROM '+tbl).fetchone()[0]
    def physical_content(ref,kind,owner_kind,owner_id,project_id):
        assert UUID(ref['id']).version==4
        [item]=rows("""SELECT o.owner_kind,o.owner_id,o.project_id,o.content_kind,o.digest,o.bytes
            FROM bot_content_objects o JOIN bot_content_operations op ON op.id=o.operation_id AND op.state='committed' WHERE o.id=?""",ref['id'])
        assert (item['owner_kind'],item['owner_id'],item['project_id'],item['content_kind'])==(owner_kind,owner_id,project_id,kind)
        assert (item['digest'],item['bytes'])==(ref['digest'],ref['bytes'])
        store='bot-work-content' if kind=='requirement' else 'bot-content'
        owner={'kind':owner_kind,'id':owner_id,'projectId':project_id}
        file=root/'userData'/store/'objects'/digest(owner)/ref['id']
        assert file.resolve()==file and file.is_file()
        data=file.read_bytes()
        assert sha256(data).hexdigest()==ref['digest'] and len(data)==ref['bytes']
        return data.decode()
    def hydrate_config(text,owner_kind,owner_id,project_id):
        raw=json.loads(text)
        for kind in ('soul','scope','sop'):
            raw[kind]=physical_content(raw[kind],kind,owner_kind,owner_id,project_id)
        return raw
    empty=('app_secrets','bot_native_profile_probes','bot_launch_preparations','bot_plan_revisions',
      'bot_work_runs','agent_tasks','agent_turns','agent_delegations','agent_workspaces','capability_runs',
      'bot_execution_attempts','bot_admissions','bot_artifact_versions','bot_review_receipts','bot_budget_operations')
    zero={t:count(t) for t in empty}
    assert not any(zero.values())
    [provider]=rows('SELECT id,endpoints,secret_ref,key_hint FROM ai_providers')
    assert provider['id']==seed['providerId'] and json.loads(provider['endpoints'])=={'anthropic':seed['endpoint']}
    assert provider['secret_ref'] is None and provider['key_hint'] is None
    [setting]=rows('SELECT profile_id,provider_id,source FROM ai_run_configs')
    assert setting=={'profile_id':seed['profileId'],'provider_id':seed['providerId'],'source':'provider'}
    [project]=rows('SELECT id,name FROM projects')
    assert (project['id'],project['name'])==(config['projectId'],'A078 GD 本地非 Git 文档')
    [directory]=rows('SELECT id,project_id,path FROM project_dirs')
    assert (directory['id'],directory['project_id'],directory['path'])==(config['directoryId'],project['id'],str(source.parent))
    [work_type]=rows('SELECT id,name FROM bot_work_types WHERE id=?',config['typeId'])
    assert work_type['name']=='A078 非 Git 操作说明'
    templates=rows("""SELECT t.id,t.current_revision_id,r.revision_no,r.config_json,r.digest FROM bot_templates t
        JOIN bot_template_revisions r ON r.id=t.current_revision_id WHERE json_extract(t.origin_json,'$.kind')='local' ORDER BY t.id""")
    assert len(templates)==3
    team,=rows("SELECT id,project_id,lead_instance_id,group_id,source_template_revision_id FROM bot_teams")
    assert team['id']==config['scope']['teamId'] and team['project_id']==project['id'] and team['lead_instance_id']==config['lead']['id']
    if team['source_template_revision_id'] is not None:
        template,=rows("""SELECT json_extract(t.origin_json,'$.kind') AS kind FROM bot_team_templates t
            JOIN bot_team_template_revisions r ON t.id=r.template_id WHERE r.id=?""",team['source_template_revision_id'])
        assert template['kind']=='local'
    members=rows("""SELECT i.id,i.template_id,i.current_revision_id,r.revision_no,r.config_json,r.review_json,r.digest
        FROM bot_instances i JOIN bot_instance_revisions r ON r.id=i.current_revision_id WHERE team_id=? ORDER BY i.id""",team['id'])
    assert len(members)==3
    actual_roles=[]
    for t in config['templates']:
        [template]=[x for x in templates if x['id']==t['id']]
        assert template['current_revision_id']==t['revisionId'] and template['revision_no']==1
        value=hydrate_config(template['config_json'],'template',template['id'],None)
        assert (value['name'],value['scope'],value['sop'])==(t['name'],t['scope'],t['sop'])
        assert value['roleKeys']==[t['role']] and value['workTypeIds']==[config['typeId']]
        assert value['skills']==[t['skill']] and t['skill']['capabilityId']==stable_method(t['expectedSkill'])
        instance,=[m for m in members if m['template_id']==t['id']]
        assert hydrate_config(instance['config_json'],'instance',instance['id'],project['id'])==value
        review=json.loads(instance['review_json'])
        if t['role']=='document-author':
            assert instance['id']==config['author']['id'] and instance['current_revision_id']==config['authorRevision'] and instance['revision_no']==2
            assert review=={'kind':'required','reviewerInstanceId':config['reviewer']['id']} and review['reviewerInstanceId']!=instance['id']
        else:
            assert instance['revision_no']==1 and review=={'kind':'none'}
        actual_roles.append({'role':t['role'],'skillId':t['skill']['capabilityId'],'method':t['expectedSkill'],
             'templateId':t['id'],'memberId':instance['id'],'sopSha256':sha256(t['sop'].encode()).hexdigest(),'independentReview':review})
    [work]=rows('SELECT * FROM bot_works ORDER BY id')
    assert work['id']==config['workScope']['workId'] and (work['project_id'],work['team_id'])==(project['id'],team['id'])
    assert work['entry_kind']=='group' and work['origin_id']==team['group_id'] and work['source_task_id'] is None
    assert work['state']=='confirmed' and work['directory_id']==directory['id']
    [requirement]=rows('SELECT * FROM bot_requirement_revisions WHERE work_id=?',work['id'])
    assert requirement['id']==config['requirementId']==work['current_revision_id'] and requirement['digest']==config['requirementDigest']
    req=json.loads(requirement['content_json'])
    assert req['title']=='A078 GD 编写本地使用说明' and req['workTypeId']==config['typeId']
    assert len(req['acceptanceCriteria'])==1 and req['acceptanceCriteria'][0]['id']=='AC1' and '每箱 7 件' in req['acceptanceCriteria'][0]['description']
    body=physical_content(req['content'],'requirement','work',work['id'],project['id'])
    assert '每箱 7 件' in body and '不建立 Git 工作副本' in body

    [confirmation]=rows('SELECT * FROM bot_work_confirmations WHERE work_id=?',work['id'])
    assert confirmation['id']==work['confirmation_id'] and confirmation['requirement_revision_id']==requirement['id']
    assert confirmation['requirement_digest']==requirement['digest']
    events=rows('SELECT * FROM bot_work_events WHERE work_id=? ORDER BY seq',work['id'])
    assert len(events)==2 and all(row['work_run_id'] is None for row in events)
    state={'project':project,'registeredDirectory':directory,'type':work_type,'localRoles':actual_roles,'team':team,
           'work':work,'requirement':requirement,'confirmation':confirmation,'events':events,'executionTablesZero':zero,
           'credentials':0,'provider':provider,'sourceMarkerSha256':source_hash,'noGit':True}
record={'stage':stage,'scope':'M17-A078 step 1 only, plus unissued confirmed non-Git Work',
        'stateDigest':digest(state),'facts':state,'closedDatabaseSha256':sha256(db_path.read_bytes()).hexdigest(),
        'cleanup':closed,'integrity':'ok','dbHolderAbsent':True,'officialWholeCasesAdded':0}
if stage!='before-cold':
    before=json.loads((evidence/'before-cold-audit.json').read_text())
    assert record['stateDigest']==before['stateDigest'] and record['facts']==before['facts']
    record['sameBusinessStateAfterColdOpen']=True
name=evidence/({'before-cold':'before-cold-audit.json','after-cold-route-observed':'after-cold-route-audit.json','finished':'postclose-audit.json'}[stage])
name.write_text(json.dumps(record,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'audit':str(name),'roles':len(actual_roles),'confirmed':work['id'],'processes':len(closed),'stateDigest':record['stateDigest']},ensure_ascii=False))
