"""Read-only verifier for the exact ordinary harmless host-tool item already
persisted in the current private parent run. Never executes a tool or issues
a receipt. No application invocation or generic authority acceptance."""
import json,hashlib,re
compact=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
sha=lambda s:hashlib.sha256(s.encode()).hexdigest()
def target_from_plan(plan):
 p=plan['provider'];c=p['config']
 return {'profileId':c['id'],'driverId':'codex-app-server','name':c['name'],'models':p['models'],'available':True,'trustedRead':True,'revision':sha(compact({'config':c,'providerRevision':p['revision']}))}
def completed_host_receipt(row,run,original_turn,binding,plan,delegations):
 parent=plan['ordinaryA']['taskId'];ns='wy_'+sha(parent)[:16];rid=run['run_id'];bid=binding['binding_id']
 assert run['task_id']==binding['task_id']==parent and run['binding_id']==bid and run['generation']==1 and original_turn['task_id']==parent and original_turn['run_id']==rid and original_turn['source_kind']=='user'
 assert row['task_id']==parent and row['run_id']==rid and row['turn_id']==original_turn['turn_id'] and row['type']=='tool_call' and row['terminal_state']=='completed'
 prefix=bid+':1:';assert row['native_key'].startswith(prefix);cid=row['native_key'][len(prefix):];assert re.fullmatch(r'call_[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}',cid)
 payload=json.loads(row['payload_ref']);assert set(payload)=={'name','input','output','status'} and payload['status']=='completed' and payload['name'] in (ns+'/wy_targets',ns+'/wy_delegate')
 output=payload['output'];assert set(output)=={'content','structuredContent','_meta'} and output['_meta']=={} and len(output['content'])==1 and set(output['content'][0])=={'type','text'} and output['content'][0]['type']=='text'
 text=output['content'][0]['text'];assert isinstance(text,str) and len(text.encode())<=32768;value=json.loads(text);assert isinstance(value,dict) and value==output['structuredContent'] and compact(value)==text
 expected=target_from_plan(plan);inp=payload['input']
 if payload['name']==ns+'/wy_targets':
  assert inp=={} and value=={'targets':[expected]}
 else:
  ks=[k for k in plan['finiteNativeBusinessPlan']['childDefinitions'] if k['requestKey']==inp.get('requestKey')];assert len(ks)==1
  k=ks[0];assert inp=={v:(expected['revision'] if v=='profileRevision' else k[v]) for v in ('requestKey','profileId','profileRevision','title','instructions','model','access','workspaceMode')}
  ds=[x for x in delegations if x['request_key']==k['requestKey']];assert len(ds)==1 and ds[0]['parent_task_id']==parent and ds[0]['parent_run_id']==rid and ds[0]['access']=='read'
  d=ds[0];target=json.loads(d['target_json']);assert target['profile']==expected and target['title']==k['title'] and target['model']==k['model'] and target['actualAccess']=='read' and target['strategy']=='serial' and not target.get('managed') and target['tier']=='ask'
  # Source delegateCore returns the original row read inside transaction,
  # before later schedule can advance it. No Git or tier-downgrade fields.
  assert value=={'delegationId':d['delegation_id'],'childTaskId':d['child_task_id'],'state':'queued','resultRevision':0,'asynchronous':True,'workspaceMode':'shared','message':'已持久接受；不要在 shell 循环等待。 子任务在共用目录只读并行。'}
 return {'itemId':row['item_id'],'callId':cid,'taskId':parent,'runId':rid,'bindingId':bid,'generation':1,'originalToolTurnId':original_turn['turn_id'],'nativeKey':row['native_key'],'name':payload['name'],'input':inp,'status':payload['status'],'terminalState':row['terminal_state'],'nativeMCPMetaEmpty':True,'contentText':text,'contentTextSHA256':sha(text),'structuredContent':value}
