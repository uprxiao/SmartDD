from contextlib import closing
from hashlib import sha256
from pathlib import Path
import json
import re
import sqlite3
import sys

root=Path(__file__).resolve().parent
assert root==Path('/private/tmp/willyou-a070-ui-methods.d9XrI60F')
assert sys.argv[1:] in [['after-save'],['after-reopen']]
phase=sys.argv[1]
e=root/'evidence'
current=json.loads((e/'exact-saved-member.json').read_text())
source=json.loads((e/'resume-existing-member.json').read_text())
fixture=json.loads((e/'offline-profile-fixture.json').read_text())
methods=json.loads((e/'pinned-methods.json').read_text())['entries']
selected_names=['code-review','principle-prove-it-works']
unselected_name='diagnosing-bugs'
assert {m['key'] for m in methods.values()}==set([*selected_names,unselected_name])
assert current['memberId']==source['memberId'] and current['initialRevision']==source['initialRevision']
assert current['scope']==source['scope'] and current['template']==source['template']
assert source['initialNumber']==1 and current['savedRevisionNumber']==2
directory=root/'userData'
db=directory/'smartdd.db'
assert db.resolve()==db and db.is_file()
assert not any(Path(str(db)+suffix).exists() for suffix in ('-wal','-shm'))
assert {'device':db.stat().st_dev,'inode':db.stat().st_ino}==current['dbIdentity']

def digest(p):
    return sha256(p.read_bytes()).hexdigest()

def rows(conn,sql,args=()):
    return [dict(row) for row in conn.execute(sql,args)]

def one(conn,sql,args=()):
    result,=rows(conn,sql,args)
    return result

config=e/current['configureAttempt']
live=json.loads((config/'result.json').read_text())
assert live['result']=='observed-scoped' and not live['renderedHttpRequests']
assert live['cleanup']['exit']['code']==0 and live['cleanup']['ownerAfter']['state']=='stopped'
if phase=='after-reopen':
    cold=json.loads((e/'reopen/result.json').read_text())
    assert cold['result']=='observed-scoped' and not cold['renderedHttpRequests']
    assert cold['cleanup']['exit']['code']==0 and cold['cleanup']['ownerAfter']['state']=='stopped'
    assert cold['launch']['owner']['pid']!=live['launch']['owner']['pid']
    assert cold['launch']['databaseIdentity']==live['launch']['databaseIdentity']==current['dbIdentity']
    assert all(action['kind']=='click' for action in cold['inputs'])

with closing(sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True)) as conn:
    conn.row_factory=sqlite3.Row
    assert conn.execute('pragma integrity_check').fetchone()[0]=='ok'
    assert not rows(conn,'pragma foreign_key_check')
    for tab in ('app_secrets','agent_tasks','agent_turns','capability_runs','bot_works','bot_work_runs','bot_execution_attempts','bot_native_profile_probes','bot_admissions'):
        assert conn.execute('SELECT COUNT(*) FROM '+tab).fetchone()[0]==0,tab
    providers=rows(conn,'SELECT id,secret_ref,key_hint,endpoints FROM ai_providers')
    assert len(providers)==1
    assert providers[0]['id']==fixture['providerId'] and providers[0]['secret_ref'] is None and providers[0]['key_hint'] is None
    assert json.loads(providers[0]['endpoints'])=={'responses':'http://127.0.0.1:1/v1'}
    team=one(conn,'SELECT * FROM bot_teams WHERE id=?',(current['scope']['teamId'],))
    assert team['project_id']==current['scope']['projectId'] and team['lead_instance_id']==current['memberId']
    m=one(conn,'SELECT * FROM bot_instances WHERE team_id=?',(team['id'],))
    assert m['id']==current['memberId'] and m['template_id']==current['template']['id']
    assert m['current_revision_id']==current['savedRevisionId']
    r1,r2=rows(conn,'SELECT * FROM bot_instance_revisions WHERE instance_id=? ORDER BY revision_no',(m['id'],))
    assert m['state']=='active'
    assert (r1['id'],r1['revision_no'])==(source['initialRevision'],1)
    assert (r2['id'],r2['revision_no'],r2['digest'])==(current['savedRevisionId'],2,current['savedRevisionDigest'])
    assert r1['source_template_revision_id']==r2['source_template_revision_id']==current['template']['revisionId']
    t=one(conn,'SELECT config_json FROM bot_template_revisions WHERE id=?',(current['template']['revisionId'],))
    assert json.loads(t['config_json'])['skills']==[]
    first,second=json.loads(r1['config_json']),json.loads(r2['config_json'])
    assert first['skills']==[]
    expected=[{'kind':'catalog','capabilityId':methods[n]['id']} for n in selected_names]
    assert second['skills']==current['skills']==expected
    assert first['model']==second['model'] and second['model']['profileId']==fixture['profileId']
    assert all(methods[unselected_name]['id'] != v['capabilityId'] for v in second['skills'])
    assert first['name']==second['name']==current['roleName']
    assert second['workTypeIds']==first['workTypeIds'] and current['template']['workTypeId'] in second['workTypeIds']
    regs={}
    for k,expected_pack in methods.items():
        x=one(conn,'SELECT * FROM capability_registry WHERE id=?',(expected_pack['id'],))
        assert (x['name'],x['kind'],x['source_scope'],x['version'],x['validity'],x['managed'],x['enabled'],x['present'],x['auto_approve'])==(
           k,'skill','bot-method',expected_pack['version'],'valid',1,1,1,0)
        pack=directory/'bot-methods'/k/expected_pack['packageDigest']
        assert pack.resolve()==pack and str(pack/'SKILL.md')==x['source_path']
        pathfiles=sorted(pack.iterdir())
        assert [q.name for q in pathfiles]==sorted(expected_pack['files'])
        observed={}
        for file in pathfiles:
            assert file.resolve()==file and file.is_file() and file.stat().st_nlink==1
            observed[file.name]=digest(file)
        assert observed==expected_pack['files']
        canonical=json.dumps(observed,sort_keys=True,separators=(',',':')).encode()
        assert sha256(canonical).hexdigest()==expected_pack['packageDigest']
        regs[k]={'id':x['id'],'version':x['version'],'sha256':expected_pack['packageDigest'],'files':observed,'selected':k in selected_names}

unchanged={'projectId':team['project_id'],'teamId':team['id'],'member':m,'revisionRows':[r1,r2],'registryContents':regs,
           'oldTemplateSkills':json.loads(t['config_json'])['skills'],'selected':expected,'noWALorSHM':True}
if phase=='after-reopen':
    pre=json.loads((e/'audit-after-save.json').read_text())
    assert pre['stableBusinessRows']==unchanged
report={'case':'M17-A070','phase':phase,'sqliteDigest':digest(db),'sameDBPhysicalIdentity':current['dbIdentity'],
        'stableBusinessRows':unchanged,'isolatedOfflineOnlyProfile':fixture['profileId'],'realSelected':selected_names,
        'realUnselected':unselected_name,'noAgentOrWorkOrModelProbeRows':True}
(e/('audit-'+phase+'.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'phase':phase,'member':m['id'],'revision':r2['id'],'selected':expected,'unselected':methods[unselected_name]['id']}))
