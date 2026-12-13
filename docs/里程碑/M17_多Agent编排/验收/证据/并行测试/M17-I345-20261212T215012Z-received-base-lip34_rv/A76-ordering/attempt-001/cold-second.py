import sqlite3,datetime,json,hashlib,subprocess,os,sys,re
from pathlib import Path
base=Path(__file__).resolve().parent
assert base==Path('/private/tmp/willyou-received-base.lip34_rv')
p=Path('/private/tmp/willyou-ordered-source-retest.f8ducfuk')
f=p/'runtime.v9Oa3v/userData/smartdd.db'
assert f.resolve()==f and f.stat().st_ino==123504160 and not any(Path(str(f)+s).exists() for s in ['-wal','-shm','-journal'])
m=json.loads((base/'claim-and-timeline.json').read_text())
assert hashlib.sha256(f.read_bytes()).hexdigest()=='de3b1c43e9e23d75abd0a9fa9de230cf7f143b9a744f8aa770d92b886a8182e3'
db=sqlite3.connect(f.as_uri()+'?mode=ro&immutable=1',uri=True)
db.row_factory=sqlite3.Row
def rows(q,args=()):return [dict(x) for x in db.execute(q,args)]
z=m['second']
c,=rows("""SELECT a.id,t.task_id,t.turn_id,t.run_id,t.native_turn_id,t.status,t.started_at,t.ended_at,r.pid,r.binding_id,r.state,r.ended_at run_end
FROM bot_execution_attempts a JOIN agent_delegation_attempts d ON d.attempt_id=a.agent_attempt_id and d.delegation_id=a.delegation_id
JOIN agent_turns t ON t.turn_id=d.child_turn_id AND t.task_id=a.agent_task_id JOIN capability_runs r ON r.run_id=t.run_id AND r.task_id=t.task_id
WHERE a.id=?""",(z['id'],))
for key in ('task_id','turn_id','run_id'):assert c[key]==z['agent_'+key]
assert c['pid']==z['native_pid'] and c['native_turn_id']==z['native_turn_id'] and c['binding_id']==z['binding_id']
assert c['status']=='completed' and c['ended_at'] and c['run_end']
tools=rows("""SELECT seq,created_at,json_extract(payload,'$.payload.name') tool,json_extract(payload,'$.payload.input.ref') ref,
json_extract(payload,'$.payload.status') status,case when json_extract(payload,'$.payload.status')='failed'
then json_extract(payload,'$.payload.output.content[0].text') end failure FROM agent_events WHERE task_id=? AND event_type='item.updated' AND json_extract(payload,'$.type')='tool_call' AND json_extract(payload,'$.payload.name') IS NOT NULL ORDER BY seq""",(c['task_id'],))
for x in tools:
 x['tool']=x['tool'].split('/')[-1]
 if x['failure']:x['failure']=json.loads(x['failure'])['error']['message']
handoffs=[x for x in tools if (x['ref'] or '').startswith('handoff:')]
assert len(set(x['ref'] for x in handoffs))==1
assert [(x['seq'],x['status']) for x in handoffs]==[(41,'completed'),(62,'completed'),(98,'failed')]
assert handoffs[-1]['failure']=='当前真实角色、通道或授权未验证'
assert not rows("SELECT * FROM bot_artifact_versions WHERE attempt_id=?",(z['id'],))
assert not rows("SELECT * FROM capability_runs WHERE ended_at IS NULL")
assert db.execute("SELECT count(*) FROM agent_turns WHERE status='completed'").fetchone()[0]==11
db.close()
mode='transaction-216'
prog=(base/'physical.py').read_text()
sys.argv=['physical.py','second-claim',mode]
exec(prog[:prog.index('mode=sys.argv')])
wd=Path(z['path'])
assert wd.resolve()==wd and wd.parent==allowed and git(wd,'rev-parse','HEAD')==m['released'] and not git(wd,'status','--porcelain')
initial=git(wd,'show','HEAD:state.mjs')
assert initial==(wd/'state.mjs').read_text().strip()=='export const state = Object.freeze({ ordered: true, preserved: false });'
assert git(main,'show','HEAD:state.mjs')=='export const state = Object.freeze({ ordered: false, preserved: false });'
result=dict(at=datetime.datetime.now(datetime.timezone.utc).isoformat(),turn=c,tools=tools,noSecondArtifact=True,noSecondWrite=True,mainUnchanged=True,secondHead=m['released'],state=initial)
with (base/'cold-second.json').open('x') as out:json.dump(result,out,ensure_ascii=False,indent=2);out.write('\n')
print(c['status'],c['state'],len(tools),initial)
