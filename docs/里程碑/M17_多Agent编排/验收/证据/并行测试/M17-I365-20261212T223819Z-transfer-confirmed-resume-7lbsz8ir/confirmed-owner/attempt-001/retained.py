from hashlib import sha256
from pathlib import Path
import json
import sqlite3
import sys

root=Path(__file__).resolve().parent
assert root == Path('/private/tmp/willyou-transfer-confirmed-resume.7lbsz8ir')
old=Path('/private/tmp/willyou-transfer-turn-snapshots.mpkfdj96')
old_db=old/'runtime.pwLIQu/userData/smartdd.db'
db_sha='0cc1efde73fac391e13ed996d0c1ff98d811c01eee4029de47ec850aa6116338'
hashes={
 'carrier-proof/owned-app-result.json':'0a1eb2e853e79df8be0853595a7613bcd744deb872ec59e61b05ab836708fe2a',
 'carrier-proof/original-action-confirm.json':'3c4e685a6dbbf5f89d038047f7ed581cc036e43d39fcd923cfbf7aaaaa742bb8',
 'carrier-proof/original-action-plan.json':'4a1aefd653a6ba377cedc76a2f2d0ca23d4954605aec4ae2712675f6d10a21c3',
 'carrier-proof/O1-original-ordinary-history.json':'c568b76eaab7cae9974611f398873ec69d1a8b4dbc4048d029f190435b004733',
 'carrier-proof/O2-original-ordinary-history.json':'dfce6a41c79f3eff9e3fae567350ccb017d859809054c8d724d21c48463534d8',
 'carrier-proof/C1-independent-O2-before-transfer.json':'47422eb55daa68e2f38718fb81ce8178c44e8bb6ee95dd05b857f99d1f64ee57',
 'carrier-proof/C1-actual-team-scope-and-same-template-members.json':'c7d41239c65d12beeeda38852793e9bf4f736ba4184aaa5b824037230ce84c81',
 'carrier-proof/actual-C1-file-project-ownership-before-transfer.json':'d1904bd6ad87945835d3790566bcfdb4623ecd2276efbc1a8ae675ab44b94150',
 'carrier-proof/git-boundary-O1.json':'c263c858cbdf379b72236609ea125f39a6539bb57646710951ddcdbe3fa18e4c',
 'carrier-proof/git-boundary-O2.json':'092b7b1faf09324dd661507d5e43a0ee35e9ad434a094996ae12fc25bf062139',
 'carrier-proof/git-boundary-same-O1-clarification.json':'76fa80fb50c12ae34ee79d54fe00c3cb65ef8d7adf711f1d388fec00a024550e',
 'carrier-proof/initial-isolated-git-boundaries.json':'aa22c54953d59ead33720abe6d04c2e619cd846d2e368f644a6386321aff8ef8',
 'retained-scenario.json':'b369058c40736111e109d26e02dd4b9248c871b70be85b25d4c567b0629ca267',
 'verification-recipe.json':'15c4a29033a5b660b15c803d3d79ad9c687370fb80f4121af27bdd1da3c62862',
 'owner-a76-c1.mjs':'611619c1b6c83eea183e4ba109db73058cf7a8f1042473afd3ae641709a77279',
}
dig=lambda data:sha256(data).hexdigest()
digest=lambda file:dig(file.read_bytes())
def read(name):
 path=old/name
 assert path.resolve()==path
 data=path.read_bytes()
 assert dig(data)==hashes[name]
 return json.loads(data)
def evidence(name):
 return read('carrier-proof/'+name+'.json')
def ensure_closed(db):
 assert db==old_db and db.resolve()==db and db.is_file()
 assert db.stat().st_ino==123772369 and db.stat().st_dev==16777234 and db.stat().st_nlink==1
 assert digest(db)==db_sha
 assert all(not db.with_name(db.name+suffix).exists() for suffix in ['-wal','-shm','-journal'])
db=Path(sys.argv[1]) if len(sys.argv)>1 else old_db
ensure_closed(db)
trace=evidence('owned-app-result')
assert trace['cleanup']['exit']=={'pid':40133,'code':0,'signal':None}
assert trace['owned']['identity']['pid']==40133 and trace['cleanup']['stopped']['state']=='stopped'
assert set(trace['cleanup']['ports'].values())=={'ECONNREFUSED'}
assert not any(trace['cleanup'][x] for x in ['wal','shm'])
assert len(trace['cleanup']['stoppedNative'])==2 and all(x['after']['state']=='stopped' for x in trace['cleanup']['stoppedNative'])
assert '由负责人准备计划' in trace['error']['message'] and 'timed out' in trace['error']['message']
planned=evidence('original-action-plan')['identity']
confirm=evidence('original-action-confirm')['identity']
scope=confirm['scope']; work=scope['workId']; task=scope['origin']['taskId']
assert scope==planned['scope'] and scope['origin']['kind']=='task'
ordinary={lane:evidence(lane+'-original-ordinary-history') for lane in ['O1','O2']}
assert ordinary['O1']['taskId']==task and ordinary['O2']['taskId']!=task
team=evidence('C1-actual-team-scope-and-same-template-members')
lead=team['members']['L']
clarified=next(x['data'] for x in trace['steps'] if x['name']=='same-task-clarification-and-readonly-original-preserved')
assert clarified['origin']==scope['origin'] and clarified['workId']==work
cla_turn=clarified['clarificationTurnId']
closed_qual=next(x['data'] for x in trace['steps'] if x['name']=='same-app-normal-qualification')
qualifications={key:{'requestId':closed_qual[key]['requestId'],'proofDigest':closed_qual[key]['proofDigest']} for key in ('reader','writer')}
attachments_expected=hashes['verification-recipe.json']
with sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True) as c:
 c.row_factory=sqlite3.Row
 readrows=lambda s,*args:[dict(x) for x in c.execute(s,args)]
 one=lambda r:r[0] if len(r)==1 else (_ for _ in ()).throw(AssertionError((len(r),'expected one')))
 assert c.execute('pragma quick_check').fetchone()[0]=='ok'
 dto=one(readrows('''SELECT w.id,w.state,w.current_revision_id,w.confirmation_id,w.source_task_id,w.origin_id,
  w.entry_kind,w.project_id,w.team_id,w.directory_id,k.requirement_digest,k.requirement_revision_id
  FROM bot_works w JOIN bot_work_confirmations k ON k.id=w.confirmation_id AND k.work_id=w.id WHERE w.id=?''',work))
 assert (dto['state'],dto['entry_kind'],dto['source_task_id'],dto['confirmation_id'])==('confirmed','task',task,planned['confirmationId'])
 assert (dto['current_revision_id'],dto['requirement_revision_id'],dto['requirement_digest'])==(confirm['revision'],confirm['revision'],confirm['digest'])
 assert (dto['project_id'],dto['team_id'],dto['directory_id'])==(scope['projectId'],scope['teamId'],ordinary['O1']['directoryId'])
 for table in ('bot_plan_revisions','bot_work_runs','bot_launch_preparations','bot_execution_attempts'):
  assert readrows('SELECT count(*) AS n FROM '+table)==[{'n':0}],table
 assert readrows('SELECT count(*) AS n FROM bot_works')==[{'n':1}]
 assert not readrows("SELECT turn_id FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')")
 assert not readrows('SELECT run_id FROM capability_runs WHERE ended_at IS NULL')
 assert not readrows("SELECT id FROM bot_admissions WHERE state NOT IN ('released','cancelled')")
 actors=one(readrows('''SELECT id,task_id,instance_id,instance_revision_id,phase,state FROM bot_work_actor_bindings
   WHERE work_id=?''',work))
 assert [actors[k] for k in ('task_id','instance_id','instance_revision_id','phase','state')]==[task,lead['id'],lead['revisionId'],'preparation','active']
 turns=readrows('''SELECT turn_id,task_id,run_id,client_input_id,source_kind,status,native_turn_id FROM agent_turns
   WHERE task_id=? ORDER BY rowid''',task)
 assert len(turns)==3 and [x['source_kind'] for x in turns]==['user','system','user']
 assert all(x['status']=='completed' and x['native_turn_id'] for x in turns)
 assert turns[0]['turn_id']==ordinary['O1']['turnId'] and turns[2]['turn_id']==cla_turn
 assert turns[0]['native_turn_id']==ordinary['O1']['nativeTurnId']
 prepkey='bot-prep-'+dig(json.dumps({'requirement':confirm['revision'],'workId':work},separators=(',',':'),sort_keys=True).encode())[:40]
 assert turns[1]['client_input_id']==prepkey
 message=one(readrows('''SELECT id,client_request_id,source_task_id,source_turn_id,recipient_instance_id,kind
   FROM bot_group_messages WHERE work_id=?''',work))
 assert [message[x] for x in ('source_task_id','source_turn_id','recipient_instance_id','kind','client_request_id')]==[task,cla_turn,lead['id'],'reply',clarified['clarificationRequestId']]
 for x in turns[1:]:
  assert readrows('SELECT member_id,state,attempt_id,work_run_id FROM bot_admissions WHERE turn_id=?',x['turn_id'])==[
    {'member_id':lead['id'],'state':'released','attempt_id':None,'work_run_id':None}]
 other=one(readrows('SELECT turn_id,task_id,native_turn_id,status FROM agent_turns WHERE task_id=?',ordinary['O2']['taskId']))
 assert [other[k] for k in ('turn_id','native_turn_id','status')]==[ordinary['O2']['turnId'],ordinary['O2']['nativeTurnId'],'completed']
 model=closed_qual['model']
 host=trace['build']['verificationSha256']; assert host=='79b3d51dfe88da820eec883bd5f8454e3bf31534f05cb7885df4af0fdc6e7741'
 main='9285ab58e5dab2d42e5145efec3aa97cfa1eedbfd0e3c1d155ff1dd6d8549f53'
 for key,q in qualifications.items():
  row=one(readrows('''SELECT profile_id,model,effort,host_contract,state,evidence_digest,invalidated_at
     FROM bot_native_profile_probes WHERE request_id=?''',q['requestId']))
  context=main if key=='reader' else dig(('native-author-files-v1:'+main).encode())
  assert list(row.values())==[model['profileId'],model['model'],model['effort'],context,'verified',q['proofDigest'],None]
ensure_closed(db)
assert digest(old/'verification-recipe.json')==attachments_expected
assert digest(old/'owner-a76-c1.mjs')==hashes['owner-a76-c1.mjs']
scenario=read('retained-scenario.json')
print(json.dumps({'scope':scope,'work':dto,'oldOwner':trace['owned']['identity'],'closure':trace['cleanup'],'request':scenario['works'][0]['requirement'],
 'criteria':scenario['criteria'],'actor':actors,'originalMessage':message,'originTurns':turns,
 'model':model,'qualifications':qualifications,'ordinary':ordinary,'team':team,
 'git':{k:evidence(v)['after'] for k,v in [('O1','git-boundary-O1'),('O2','git-boundary-O2'),('clarified','git-boundary-same-O1-clarification')]},
 'gitOriginal':evidence('initial-isolated-git-boundaries'),
 'o2Before':evidence('C1-independent-O2-before-transfer'),'originalFiles':evidence('actual-C1-file-project-ownership-before-transfer'),
 'originalEvidenceHashes':hashes,'databaseSha256':db_sha,'databaseIdentity':{'device':db.stat().st_dev,'inode':db.stat().st_ino},
 'databasePath':str(db),'normalExit':True,'formalCounters':{'runs':0,'attempts':0,'plans':0,'preflights':0},
 'recipeSha256':attachments_expected},ensure_ascii=False,indent=2))
