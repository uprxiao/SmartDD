"""Pure history release helper replay, never old physical data or native execution.
Archived exact actual run/binding/turn/session-ready/lease/activity and confirmed
process stop identity; source-shaped durable process/end rows where raw was not
retained. Only as-of observer checks, not new business evidence."""
from pathlib import Path
import json,copy,hashlib,uuid
from a001_historical_release_contract import verify_original_historical_release
P=Path('/private/tmp/willyou-a001e6-dev87.KyUFQU');D=P/'driver';E=P/'evidence';L=lambda p:json.loads(p.read_text());H=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
x=L(E/'archived-E5-generation-proof.json');assert x['archiveSHA256']=='e44d563987a93e3d785d0c01c5884435f23f866f7a23daacebf0fa53e7349628'
run=next(r for r in x['oldRuns'] if r['run_id']==x['oldParentUser']['run_id']);kid=x['oldParentUser']['task_id'];rid=run['run_id'];b=next(b for b in x['oldBindings'] if b['binding_id']==run['binding_id']);t=x['oldParentUser'];ev=next(e for e in x['actualOldReadyProofs'] if e['runId']==rid)
raw=json.dumps({'runId':rid,'bindingId':b['binding_id'],'resumed':False,'background':False,'businessContext':'developer'},separators=(',',':'));assert hashlib.sha256(raw.encode()).hexdigest()==ev['payloadSHA256']
ready=[{'task_id':kid,'created_at':ev['at'],'payload':raw}]
# These two rows are source-shaped only; old complete raw durable row IDs were
# not archived. No fake raw proof: archive has actual process PID/birth/stopped
# and actual run end timestamp, while these field projections test parser only.
stopped=x['oldPhysicalStops'][str(run['pid'])];assert stopped['kind']=='cli' and stopped['birth']==run['process_started_at'] and stopped['state']['state']=='stopped'
procs=[{'run_id':rid,'kind':'cli','process_id':'pure-only-'+str(uuid.uuid4()),'pid':run['pid'],'process_started_at':run['process_started_at'],'state':'exited','ended_at':run['ended_at']}]
ends=[{'task_id':kid,'created_at':run['ended_at'],'payload':json.dumps({'runId':rid,'state':'stopped','errorCode':None,'retiredRequests':0},separators=(',',':'))}]
ls=[r for r in x['oldRunLeases'] if r['owner_id']==rid];act=[r for r in x['oldRunActivities'] if r['run_id']==rid];assert len(ls)==1 and act
base=[run,b,[t],ready,ends,procs,ls,act,run['owner_pid'],run['owner_started_at']]
checks=[]
def confirm(name,which=None,edit=None,mode='green'):
 v=copy.deepcopy(base)
 if edit:edit(v[which])
 try:res=verify_original_historical_release(*v)
 except AssertionError:
  assert mode=='reject',name;checks.append({'name':name,'passed':True});return
 assert mode in ('green','pending'),name
 if mode=='pending':assert res is None,name
 else:assert res['knownReleased'] and res['runId']==rid and res['completedTurnIds']==[t['turn_id']] and res['sessionReadyPayloadSHA256']==ev['payloadSHA256']
 checks.append({'name':name,'passed':True})
confirm('archived actual run1 parent completed and actual ready/lease/activity/physical STOP; source-only event/process durable field shapes')
confirm('own actual missing end event waits without proof',4,lambda z:z.clear(),'pending')
confirm('own exact active prior lease waits without proof',6,lambda z:z[0].update(state='active',ended_at=None),'pending')
confirm('own exact process row not closed waits without proof',5,lambda z:z[0].update(state='active',ended_at=None),'pending')
confirm('own known unfinished activity waits without proof',7,lambda z:z[0].update(state='active',ended_at=None),'pending')
confirm('wrong historical binding refuses',1,lambda z:z.update(binding_id='other'),'reject')
confirm('wrong prior native CLI identity refuses',5,lambda z:z[0].update(process_started_at='other'),'reject')
confirm('wrong original release lease owner refuses',6,lambda z:z[0].update(owner_id='other'),'reject')
confirm('wrong earlier run revocation refuses',0,lambda z:z.update(revocation_state='pending'),'reject')
confirm('prior failed turn refuses',2,lambda z:z[0].update(status='failed'),'reject')
confirm('duplicate session ready refuses',3,lambda z:z.append(copy.deepcopy(z[0])),'reject')
confirm('wrong historical ended event refuses',4,lambda z:z[0].update(payload=json.dumps({'runId':'other','state':'stopped','errorCode':None})),'reject')
report={'passed':True,'checks':checks,'archivedE5ReportSHA256':x['archiveSHA256'],'originalActualSessionReadyPayloadSHA256':ev['payloadSHA256'],'actualOriginalRunTurnLeaseActivityAndPhysicalIdentityReplayed':True,'endEventAndProcessRowProjectionsSourceOnlyNotNewActualEvidence':True,'observerHelperSHA256':H(D/'a001_historical_release_contract.py'),'noAppNoListenerNoOldPhysicalData':True}
out=E/'a001-e6-history-release-preflight.json';assert not out.exists();out.write_text(json.dumps(report,indent=2)+'\n');print('PASS',len(checks),H(out))
