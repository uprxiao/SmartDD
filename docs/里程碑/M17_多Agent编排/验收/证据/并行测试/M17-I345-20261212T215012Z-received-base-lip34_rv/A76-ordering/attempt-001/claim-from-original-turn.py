from pathlib import Path
import json,sys,hashlib,datetime
base=Path(__file__).resolve().parent
assert base==Path('/private/tmp/willyou-received-base.lip34_rv')
record=Path('/private/tmp/willyou-ordered-source-retest.f8ducfuk/evidence')
def read(name,p=base):return json.loads((p/(name+'.json')).read_text())
def only(rows):
 rows=list(rows);assert len(rows)==1,len(rows)
 return rows[0]
def pick(x,key,where='attempts'):return only(a for a in x[where] if a['node_key']==key)
def evt(x,kind,identity):return only(a for a in x['journal'] if a['kind']==kind and a['causation_id']==identity)
def when(v):return int(datetime.datetime.fromisoformat(v.replace('Z','+00:00')).timestamp()*1000)
root=read('owned-app-result',record)
assert root['owned']['identity']==dict(schema=1,state='running',pid=14357,startedAt='darwin-proc-v1:1797111893:784065')
old=root['fixtureTree']['head']
assert old=='4d8261a773d04276830efdc0caf7762daf40e5a5'
before=read('observed-48');later=read('observed-168')
for m in (before,later):
 assert len(m['runs'])==1 and m['runs'][0]['current_plan_revision_id']=='8771439e-ea8a-4e8f-8105-24d4520c092b'
 assert pick(m,'second','nodes')['state']=='pending' and not [a for a in m['attempts'] if a['node_key']=='second']
assert read('ordered-old-head-no-early-dispatch',record)['primary']==root['fixtureTree']
assert read('exact-first-release-awaits-independent-B2-before-dependent-issue',record)['primary']==root['fixtureTree']
assert pick(before,'first')['status']=='started' and pick(before,'first')['base_commit']==old
assert pick(later,'review-integrate-first')['status']=='started'
n=int(sys.argv[1]);m=read('transaction-'+str(n))
a,b,i,q,c=[pick(m,k) for k in ['first','review-first','integrate-first','review-integrate-first','second']]
# Before a dependent artifact is registered the bot attempt need not yet
# point to its Agent run. Relate the actual original delegation and its
# unique child turn instead. Keep original raw projections unchanged.
assert n==216
actual=read('m14-receipt-216')
assert actual['seq']==216
facts=actual['m14']
assert c['id']==facts['id'] and c['agent_task_id']==facts['task_id']==facts['agent_task_id']
assert facts['run_id']==facts['admission_run'] and facts['run_task']==facts['task_id']
assert facts['status']=='started' and facts['admission_state']=='claimed'
assert all(c[k] is None for k in ['agent_run_id','agent_turn_id','started_at','native_turn_id','binding_id','admission_id'])
c={**c,'agent_run_id':facts['run_id'],'agent_turn_id':facts['child_turn_id'],'native_turn_id':facts['native_turn_id'],
   'started_at':facts['started_at'],'binding_id':facts['binding_id'],'native_session':facts['native_id'],'native_pid':facts['pid'],
   'native_birth':facts['process_started_at'],'admission_id':facts['admission_id'],'admission_state':facts['admission_state'],
   'claimed_at':facts['claimed_at'],'turn_status':facts['status'],'sourceOfTurnProjection':'m14-receipt-216.json'}
for x in (a,b,i,q):
 assert x['state']=='completed' and x['admission_state']=='released'
 assert x['native_turn_id'] and x['agent_task_id'] and x['binding_id']
t,release=[pick(m,k,'versions') for k in ['first','integrate-first']]
assert t['id']!=release['id'] and t['git']['commitSha']==release['git']['commitSha']!=old
assert i['workspace_id']==release['git']['workspaceId']
def reviewed(author,reviewer,art):
 r=only(r for r in m['reviews'] if r['target_version_id']==art['id'])
 assert r['target_digest']==art['digest'] and r['verdict']=='PASS' and r['reviewer_id']==reviewer['member_id']!=author['member_id']
 assert sorted((v['name'],v['verdict']) for v in json.loads(r['dimensions_json']))==[('business','PASS'),('technical','PASS')]
 assert reviewer['id']==r['attempt_id']
 return r
r1,r2=reviewed(a,b,t),reviewed(i,q,release)
assert r1['id']!=r2['id'] and b['member_id']!=q['member_id']
d=evt(m,'native-dispatch-intent',c['id'])
chain=[evt(m,'artifact-version-submitted',t['id']),evt(m,'native-terminal-verified',a['id']),evt(m,'host-review-registered',b['id']),evt(m,'native-terminal-verified',b['id']),evt(m,'native-dispatch-intent',i['id']),evt(m,'git-integration-applied',i['id']),evt(m,'artifact-version-submitted',release['id']),evt(m,'host-review-registered',q['id']),evt(m,'native-terminal-verified',q['id']),d]
assert all(x['seq']<y['seq'] for x,y in zip(chain,chain[1:]))
for x in (a,b,i,q):assert evt(m,'member-admission-released',x['admission_id'])['seq']<d['seq']
assert d['payload']['gitBase']['commitSha']==release['git']['commitSha']==c['base_commit']
assert d['payload']['gitBase']['integration']['versionId']==release['id']
assert d['payload']['gitBase']['integration']['registeredHead']==old
inputs=json.loads(c['inputs_json'])
for k in ['integrate-first','review-integrate-first']:
 v=pick(m,k,'versions')
 assert v['id']==v['current_version_id'] and any(s['kind']=='artifact' and s['artifact']['versionId']==v['id'] and s['artifact']['digest']==v['digest'] for s in inputs)
assert a['released_at']<c['claimed_at'] and when(a['ended_at'])<=when(c['started_at']) and when(c['started_at'])>=r2['created_at']
assert all(a[k] and c[k] and a[k]!=c[k] for k in ('member_id','agent_task_id','agent_run_id','agent_turn_id','binding_id','native_turn_id','native_session','path','branch','workspace_id'))
assert a['native_pid']>1 and c['native_pid']>1 and a['native_birth'] and c['native_birth'] and (a['native_pid'],a['native_birth'])!=(c['native_pid'],c['native_birth'])
assert a['workspace_state']==c['workspace_state']=='ready'
result=dict(old=old,released=release['git']['commitSha'],work=before['runs'][0],before=before['observed'],blockedUntilReview=later['observed'],first=a,second=c,reviews=[r1,r2],verifiedChain=chain,snapshot=n)
p=base/'claim-and-timeline.json'
with p.open('x') as out:json.dump(result,out,indent=2,ensure_ascii=False);out.write('\n')
print(n,old[:10],c['base_commit'][:10],a['released_at'],c['claimed_at'])
