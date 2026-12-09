import pathlib,json,hashlib,copy
from a001_run_plan_contract import verify_application_plan
p=pathlib.Path('/private/tmp/willyou-a001-dev87.vhaQHq');e=p/'evidence';d=p/'driver-continuation2'
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
x=json.loads((e/'independent-E3-completed-baseline.json').read_text());old=json.loads((e/'continuation-original-rows.json').read_text())
assert sha(e/'independent-E3-completed-baseline.json')=='070ce2f33a328b048db827454614a4a4624cb7ef87a7523d6c8394132299f967' and sha(e/'continuation-original-rows.json')=='1e7ed792c2eb485d2a915ee8d0797700afa891a1e31f69ace7f21dc4da0451e7'
raw=old['rawOriginalScopeTables'];op=next(r for r in raw['capability_resource_operations'] if r['operation_id']==x['applicationRunPlanProof']['operation_id']);run=x['originalRun'];owner=raw['capability_resource_operations'][0]['owner_store_id'];resources={r['resource_id']:r for r in raw['capability_resources']};checks=[]
def ok(name,fn):fn();checks.append({'name':name,'passed':True})
ok('exact real E3 ordinary run plan now accepted by same actual observer helper',lambda:verify_application_plan(op,run,owner,x['applicationRunPlanProof'],resources))
def reject(row,rr=run,own=owner):
 try:verify_application_plan(row,rr,own,x['applicationRunPlanProof'],resources)
 except AssertionError:return
 raise AssertionError('unsafe changed plan accepted')
for name,v in [('wrong original run operation',{'operation_id':'application-run-plan:other'}),('wrong owner',{'owner_store_id':'other'}),('uncommitted',{'state':'preparing'}),('wrong operation kind',{'kind':'agent-format-self-check'}),('actual error',{'error_code':'OTHER'})]:
 ok('reject '+name,lambda v=v:reject({**op,**v}))
for name,patch in [('wrong native task',{'taskId':'other'}),('wrong scope',{'applicationScope':'host-only'}),('different permissions',{'sandbox':{'source':'other','digest':None}}),('other allowed metadata',{'allowed':[]}),('wrong adapter',{'capabilityAdapter':{'id':'other','hash':'0'*64,'version':'0'}})]:
 v={**json.loads(op['plan_json']),**patch};row={**op,'plan_json':json.dumps(v)}
 ok('reject '+name,lambda row=row:reject(row))
assert old['priorSameDEV87SecondStartup']['count']==25 and len(old['priorSameDEV87SecondStartup']['releasedLeasePattern'])==25 and old['priorSameDEV87SecondStartup']['normalOwnerInstanceGroups']==[25]
assert len(raw['capability_resource_leases'])==39 and len(raw['business_host_epochs'])==2
checks.append({'name':'prior actual same DEV87 second startup pattern exact25+old39 and owner epoch3 only','passed':True})
out=e/'continuation2-run-plan-pure-preflight.json';assert not out.exists();out.write_text(json.dumps({'passed':True,'checks':checks,'oldE3ProofSHA256':sha(e/'independent-E3-completed-baseline.json'),'actualSharedPlanHelperSHA256':sha(d/'a001_run_plan_contract.py'),'actualContinuationAuditSHA256':sha(d/'audit-a001-continuation.py'),'noDatabaseOpen':True},indent=2)+'\n');print('PASS',len(checks),sha(out))
