from pathlib import Path
import json,sqlite3,hashlib
D=Path(__file__).resolve().parent;p=D/'userData/smartdd.db';f=json.loads((D/'fixture-base.json').read_text());r=json.loads((D/'first-ui/result.json').read_text());sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
assert r['samePhysicalDB'] and r['exits'] and all(e['exit']['code']==0 and e['exit']['signal']==None for e in r['exits'])
assert not (p.parent/'smartdd.db-wal').exists() and not (p.parent/'smartdd.db-shm').exists()
assert r['finalDbSHA']==sha(p);st=p.stat();assert {'device':str(st.st_dev),'inode':str(st.st_ino)}==r['finalDbIdentity']
db=sqlite3.connect('file:'+str(p)+'?mode=ro&immutable=1',uri=True);db.row_factory=sqlite3.Row
def q(sql,*a):return [dict(x) for x in db.execute(sql,a)]
def one(sql,*a):
 v=q(sql,*a);assert len(v)==1;return v[0]
source=one('select * from bot_teams where id=?',f['teamId']);target=one('select * from bot_teams where project_id=?',f['P2']['projectId'])
assert source['config_revision']==f['team']['configRevision']+1 and target['config_revision']==1
assert target['id']!=source['id'] and target['group_id']!=source['group_id']
sourceRows=q('select * from bot_instances where team_id=?',source['id']);targetRows=q('select * from bot_instances where team_id=?',target['id']);assert len(sourceRows)==4 and len(targetRows)==3
def proj(row):
 config=json.loads(row['config_json']);refs={}
 for k in ['soul','scope','sop']:
  ref=config[k];obj=one('select * from bot_content_objects where id=?',ref['id']);paths=list((D/'userData'/'bot-content'/'objects').glob('*/'+ref['id']));assert len(paths)==1;assert sha(paths[0])==ref['digest']==obj['digest'];assert paths[0].stat().st_size==ref['bytes']==obj['bytes']
  refs[k]={'bytes':ref['bytes'],'sha256':ref['digest'],'id':ref['id']};config[k]={'bytes':ref['bytes'],'sha256':ref['digest']}
 return config,refs
matched=[]
for label in ['L','A','B']:
 before=next(m for m in f['team']['members'] if m['id']==f['memberIds'][label]);sourceNow=next(m for m in sourceRows if m['id']==before['id']);sourceRev=one('select * from bot_instance_revisions where id=?',before['revision']['id'])
 t=next(t for t in targetRows if t['template_id']==before['templateId']);targetRev=one('select * from bot_instance_revisions where id=?',t['current_revision_id'])
 assert t['id']!=sourceNow['id'] and t['state']=='active' and targetRev['revision_no']==1 and targetRev['source_template_revision_id']==sourceRev['source_template_revision_id']
 assert json.loads(targetRev['review_json'])=={'kind':'none'}
 a,arefs=proj(sourceRev);b,brefs=proj(targetRev);assert a==b;assert all(arefs[k]['id']!=brefs[k]['id'] for k in arefs)
 matched.append({'label':label,'sourceInstance':sourceNow['id'],'sourceRevision':sourceRev['id'],'targetInstance':t['id'],'targetRevision':targetRev['id'],'templateId':t['template_id'],'sourceFileRefs':arefs,'targetFileRefs':brefs,'samePriorConfig':True,'notCopiedReview':True})
assert target['lead_instance_id']==matched[0]['targetInstance'];assert not set(x['id'] for x in sourceRows).intersection(t['id'] for t in targetRows)
assert len({v['targetInstance'] for v in matched})==3
for m in sourceRows:
 prior=next(x for x in f['team']['members'] if x['id']==m['id'])
 assert m['current_revision_id']==(r['actualEditedA']['newRevisionId'] if m['id']==f['memberIds']['A'] else prior['revision']['id']);assert m['state']=='active'
ruleTable='bot_team_rule_revisions'
assert q("select name from sqlite_master where type='table' and name=?",ruleTable)
rule=one('select * from '+ruleTable+' where id=?',target['rule_revision_id'])
rules=json.loads(rule['rules_json']);assert not rules.get('roleDefaults') and not rules['rules']
assert one('select count(*) n from tasks t join agent_tasks a on a.task_id=t.id where t.project_id=?',target['project_id'])['n']==0
assert one('select count(*) n from tasks where project_id=?',target['project_id'])['n']==0
assert one('select count(*) n from bot_works where project_id=?',target['project_id'])['n']==0
entry='bot_memory_entries'
assert q("select name from sqlite_master where type='table' and name=?",entry)
assert one('select count(*) n from '+entry+' where project_id=?',target['project_id'])['n']==0
assert one('select count(*) n from '+entry+' where project_id=?',source['project_id'])['n']==3
assert one('select * from bot_team_execution_snapshots where id=?',f['old']['snapshot']['id'])==f['old']['snapshot']
for v in f['memoryObjects']:
 for o in v['objects']:
  actual=one('select * from bot_content_objects where id=?',o['id']);assert actual['digest']==o['digest']
  paths=list((D/'userData'/'bot-memory-content'/'objects').glob('*/'+o['id']));assert len(paths)==1 and sha(paths[0])==o['digest']
assert q('pragma foreign_key_check')==[]
result={'scope':'Same DEV25 first actual UI copy, no repeat or further user operation. Closed exact physical database immutable read-only. Fix only previous diagnostic query ownership via actual tasks join; preserve first raw red. A actual original UI edit occurred after copy, precisely one expected source revision bump; target retains pre-edit old A local SOP not new one.',
 'evidenceSHA':sha(D/'first-ui/result.json'),'sameDbInode':r['finalDbIdentity'],'sameDatabaseSHA':sha(p),'actualTargetTeam':target,'actualSourceTeam':source,'matched':matched,'targetRule':rules,'targetAgentTasks':0,'targetOrdinaryTasks':0,'targetWork':0,'targetMemory':0,'sourceThreeMemoryIntact':True,'sourceOldWorkSnapshotExact':True,'sourceOnlyARevisionChangedAfterCopy':True,'fks':[],'counts':r['finalCounts']}
(D/'B010-corrected-readback.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n');db.close();print('B010 corrected actual immutable readback',sha(D/'B010-corrected-readback.json'),target['id'])
