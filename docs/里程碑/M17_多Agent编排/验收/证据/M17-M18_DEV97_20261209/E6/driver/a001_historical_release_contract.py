"""Read-only exact historical original ordinary run closure proof.
A pending receipt returns no result and cannot authorize a response.
All rows come from one original task-scoped read-only transaction.
"""
import json,hashlib
sha=lambda s:hashlib.sha256(s.encode()).hexdigest()
def verify_original_historical_release(rr,binding,ht,hev,ends,ps,ls,as_,pid,birth):
 rid=rr['run_id'];taskId=rr['task_id'];gen=rr['generation']
 assert rr['state']=='stopped' and rr['revocation_state']=='revoked' and rr['error_code'] is None and rr['ended_at'] and rr['owner_pid']==pid and rr['owner_started_at']==birth
 assert rr['binding_id']==binding['binding_id'] and binding['task_id']==taskId and binding['native_id'] and binding['native_confirmed_at']
 assert ht and all(t['task_id']==taskId and t['run_id']==rid and t['status']=='completed' and t['native_turn_id'] and t['started_at'] and t['ended_at'] and rr['started_at']<=t['started_at']<=t['ended_at']<=rr['ended_at'] for t in ht)
 assert len(hev)==1 and hev[0]['task_id']==taskId;hm=json.loads(hev[0]['payload'])
 assert hm['runId']==rid and hm['bindingId']==binding['binding_id'] and hm['resumed'] is (gen>1) and hm['background'] is False
 assert all(hev[0]['created_at']<=t['started_at'] for t in ht)
 assert len(ends)<=1
 if ends:
  he=json.loads(ends[0]['payload']);assert ends[0]['task_id']==taskId and he['runId']==rid and he['state']=='stopped' and he['errorCode'] is None and ends[0]['created_at']>=hev[0]['created_at']
 cli=[x for x in ps if x['kind']=='cli'];assert len(cli)==1 and cli[0]['pid']==rr['pid'] and cli[0]['process_started_at']==rr['process_started_at']
 assert len({x['process_id'] for x in ps})==len(ps) and all(x['run_id']==rid and x['kind'] in ('cli','bridge') and (x['state'] in ('active','exited') and x['pid'] and x['process_started_at'] or x['kind']=='bridge' and x['state']=='canceled' and x['pid'] is None and x['process_started_at'] is None and x['ended_at']) for x in ps)
 assert len(ls)==1 and ls[0]['owner_kind']=='run' and ls[0]['owner_id']==rid and ls[0]['pid']==pid and ls[0]['process_started_at']==birth and ls[0]['host_instance_id']==rr['owner_instance_id'] and ls[0]['state'] in ('active','released')
 assert all(x['run_id']==rid and x['state'] in ('active','finished') for x in as_)
 released=bool(ends and all(x['state'] in ('exited','canceled') and x['ended_at'] for x in ps) and ls[0]['state']=='released' and ls[0]['ended_at'] and all(x['state']=='finished' and x['ended_at'] for x in as_))
 if not released:return None
 return {'runId':rid,'taskId':taskId,'generation':gen,'bindingId':binding['binding_id'],'nativeId':binding['native_id'],'state':'stopped','knownReleased':True,'completedTurnIds':[t['turn_id'] for t in ht],'sessionReadyPayloadSHA256':sha(hev[0]['payload']),'endedEventPayloadSHA256':sha(ends[0]['payload']),'releasedLeaseId':ls[0]['lease_id'],'closedProcessIds':[x['process_id'] for x in ps]}
