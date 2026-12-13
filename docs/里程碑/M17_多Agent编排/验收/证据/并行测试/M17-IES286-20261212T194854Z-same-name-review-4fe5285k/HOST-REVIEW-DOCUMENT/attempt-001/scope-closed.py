from pathlib import Path
import json,hashlib,sqlite3,datetime,sys
p=Path(__file__).resolve().parent;V=Path(sys.argv[1]);rd=lambda f:json.loads(f.read_text());sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
e=p/'proof';proof=rd(e/'actual-proof-before-close.json');stop=rd(e/'normal-exit.json');f=p/'owned-review/userData/smartdd.db'
assert sha(e/'normal-exit.json')=='493c9d60d97575e4a14d2664ef4664fb84f3dc2059e7d31c33003f27aaf5f725'
assert sha(e/'actual-proof-before-close.json')==stop['proofSha256']
assert f.resolve()==f and f.stat().st_ino==122999700 and sha(f)==stop['databaseSha256']
db=sqlite3.connect(f.as_uri()+'?mode=ro&immutable=1',uri=True);rows=lambda q:db.execute(q).fetchall()
x=proof['expect'];t=json.loads(rows('select snapshot_json from bot_team_execution_snapshots')[0][0])['team'];mm={k['id']:k for k in t['allMemberBindings']}
keys=['A','A2','B','C','D'];assert len({x[k] for k in keys})==5
assert all(mm[x[k]]['config']['name']==mm[x['A']]['config']['name'] and mm[x[k]]['config']['model']==x['model'] for k in ['A','A2','B'])
assert all(mm[x[k]]['review']==dict(kind='required',reviewerInstanceId=x[v]) for k,v in [('A','B'),('B','C'),('C','D')])
assert x['projectId']!=x['projectP2'] and x['teamId']!=x['teamP2']
assert len(set(x[k] for k in ['T','O','O2','Q']))==4
assert proof['waitingUi']['version']==proof['deliveredUi']['version'] and proof['waitingUi']['digest']==proof['deliveredUi']['digest']
assert proof['waitingUi']['code']=='WAITING' and not proof['waitingUi']['delivered'] and proof['deliveredUi']['code']=='PASS' and proof['deliveredUi']['delivered']
assert rd(p/'closed-proof-1.json')['checked']==proof['result']
checks=rows("select node_key,state from bot_execution_attempts order by rowid")
assert [q[1] for q in checks]==['completed']*3
assert rows("select state from bot_work_runs")==[('delivered',)]
w=rows("select seq,kind,persisted_at from bot_work_events where kind in ('host-review-registered','native-dispatch-intent','artifact-version-submitted','actual-evidence-registered','actual-result-consumed','native-terminal-verified','independent-review-receipt','work-delivery-requested','work-delivery-verified') order by seq")
assert w[-1][1]=='work-delivery-verified'
notes=rows("select status,started_at,ended_at,error_code from agent_turns where source_kind='notification' order by rowid")
assert datetime.datetime.fromisoformat(notes[0][2].replace('Z','+00:00')).timestamp()*1000>w[-1][2]
assert rows("select count(*) from agent_turns where source_kind in ('system','delegation') and status!='completed'")==[(0,)]
db.close();assert sha(f)==stop['databaseSha256']
root=V/'证据';dev=lambda k:root/('M17-M18_DEV'+k+'_20261208')
historical={}
for k in ['08','13','37','39','41','41a','55']:
 m=dev(k)/'manifest.json';h=rd(m);items=h if isinstance(h,list) else h['files']
 for row in items:assert sha(dev(k)/row['path'])==row['sha256']
 historical[k]={'sha256':sha(m),'checked':len(items)}
assert 'B012' in rd(dev('13')/'DEV13-E-B/coverage.json')['EPassedIds']
assert rd(next(dev('39').rglob('installed-distribution-audit.json')))['team']['officialDefaults']['memberReviews']
a=dev('41')/'independent-A';orig=rd(a/'actual-review.json');rev=rd(a/'postclose-contract-review.json')
assert rev['totalIndependentPass']==37 and not rev['totalIndependentFail'] and orig['runs'][0]['state']=='delivered'
qual,=orig['qualification'];assert qual['state']=='verified' and qual['model']=='claude-opus-5-5' and qual['effort']=='high' and qual['digestMatches']
assert [i['verdict'] for i in orig['reviews']]==['FAIL','PASS']
for ordinal in [1,2]:
 pair=[]
 for key,who in [('shelf-card','writerId'),('shelf-review','reviewerId')]:
  att,=[i for i in orig['attempts'] if i['node_key']==key and i['ordinal']==ordinal]
  assert att['member_id']==orig['fixtureIdentity'][who] and att['state']=='completed'
  t,=[i for i in orig['turns'] if i['turn_id']==att['agent_turn_id']];assert t['native_turn_id'] and t['status']=='completed'
  b,=[i for i in orig['nativeBindings'] if i['task_id']==att['agent_task_id']]
  assert b['native_id'] and b['native_confirmed_at'] and b['driver_id']=='claude-sdk' and b['profile_id']==qual['profile_id']
  pair.append(b)
 assert all(pair[0][k]!=pair[1][k] for k in ['task_id','binding_id','native_id'])
 assert orig['reviews'][ordinal-1]['attempt_id']==att['id']
 v,=[i for i in orig['artifactVersions'] if i['node_key']=='shelf-card' and i['ordinal']==ordinal]
 assert v['id']==orig['reviews'][ordinal-1]['target_version_id']
paths=rd(dev('55')/'real-review-authority-source-continuity.json')['paths']
same=[k for k,h in paths.items() if sha(Path(k))==h['DEV49-source']]
assert 'src/main/core/bots/configuration-service.ts' in same
print(json.dumps(dict(layers='U/I/E',currentReadQualification=x['model']['model'],identicalNames=['A','A2','B'],frozen=['A→B','B→C','C→D'],newAutomaticReview=True,appModelCompanion=False,flow=w,terminal=checks,notificationsOutsideDelivery=notes,history=historical,olderOpusEvidence='only verified applicable model and independent Tasks, bindings, native sessions and same-version judgments; no current requalification or automatic launch claim',historicalProductionContinuityOnly=same,reviewedAt=datetime.datetime.now(datetime.timezone.utc).isoformat()),ensure_ascii=False,indent=2))
