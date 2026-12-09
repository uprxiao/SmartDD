"""Read-only validator for actual ordinary M14 immutable application plan metadata.
Never executes or exposes application capabilities; all actual invocations must
independently remain zero.
"""
import hashlib,json
def canon(v):return json.dumps(v,ensure_ascii=False,separators=(',',':'),sort_keys=True,allow_nan=False)
def sha(v):return hashlib.sha256(v.encode()).hexdigest()
def verify_application_plan(row,run,owner,original_plan_proof,resources):
 data=json.loads(row['plan_json']);rid=run['run_id']
 assert row['kind']=='application-run-plan' and row['operation_id']=='application-run-plan:'+rid and row['state']=='committed' and row['error_code'] is None and row['owner_store_id']==owner
 assert data['schema']=='willyou-application-run-plan-v1' and data['runId']==rid and data['taskId']==run['task_id'] and data['projectId']==run['project_id'] and data['snapshotHash']==run['snapshot_hash']
 assert data['runner']==data['capabilityAdapter'] and data['capabilityAdapter']==original_plan_proof['adapter'] and data['cliVersion']=='0.173.0' and data['sandbox']=={'source':'unchanged-user-policy','digest':None} and data['skills']==[] and data['applicationScope']=='browser'
 assert data['planHash']==sha(canon({k:v for k,v in data.items() if k!='planHash'})) and data['createdAt']==row['created_at']==row['updated_at']
 assert sha(canon(data['allowed']))==original_plan_proof['canonicalAllowedSHA256'] and len(data['allowed'])==original_plan_proof['canonicalAllowedCount']
 assert ('agent-adapter:codex:'+data['capabilityAdapter']['hash']) in resources and all(x['appId']=='browser' and x['entry']=='mcp' and ('app:'+x['packageHash']) in resources for x in data['allowed'])
 return {'runId':rid,'taskId':data['taskId'],'planHash':data['planHash'],'planRecordSHA256':sha(row['plan_json']),'sameKnownOrdinaryMetadata':True}
