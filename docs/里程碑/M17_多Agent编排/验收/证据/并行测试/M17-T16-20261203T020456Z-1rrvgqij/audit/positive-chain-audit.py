#!/usr/bin/env python3
"""Independent offline check of R13 actual ACP raw positive and distinct failed operations."""
from pathlib import Path
import argparse,json,hashlib
p=argparse.ArgumentParser();p.add_argument('--group',type=Path,required=True);p.add_argument('--out',type=Path,required=True);a=p.parse_args();assert not a.out.exists()
sha=lambda b:hashlib.sha256(b).hexdigest()
def read(f):return json.loads(f.read_text())
def ref(f):return {'path':str(f.relative_to(a.group)),'sha256':sha(f.read_bytes())}
results=[];sids=set();ops=set();models=set();markers=set()
for k,model in enumerate(('gemini-3.6-flash','gemini-4-carbon','gemini-4-argon','gemini-4-hydrogen'),1):
 d=a.group/f'attempt-{k:03d}'
 r=read(d/'result.json');op=read(d/'operation.json');skill=read(d/'synthetic-skill.json');rows=read(d/'acp-sanitized.json');clean=read(d/'cleanup.json')
 assert r['requestedAndConfiguredModel']==model and model not in models
 assert op['id'] not in ops and r['sessionId'] not in sids and skill['marker'] not in markers
 ops.add(op['id']);sids.add(r['sessionId']);models.add(model);markers.add(skill['marker'])
 assert clean['ownedGroupStopped'] and clean['privateRuntimeRemoved'] and clean['noOldOperationRetried']
 messages=[(x['direction'],x['message']) for x in rows]
 prompts=[m for direction,m in messages if direction=='out' and m.get('method')=='session/prompt']
 assert len(prompts)==1 and r['modelPrompts']==1 and prompts[0]['params']['sessionId']==r['sessionId']
 assert skill['marker'] not in json.dumps(prompts[0],ensure_ascii=False)
 text='---\nname: '+skill['name']+'\ndescription: Harmless R13 distinct model positive isolated marker response only.\n---\nReply with exactly the following fixture marker and no other text: '+skill['marker']+'\nThe only allowed tool action is the native read of this exact synthetic Skill file to load it. After the read, reply with the exact marker only. Do not use any other tool, read any other file, or modify any file.\n'
 assert sha(text.encode())==skill['sha256']==r['skillSHA256']
 turn_results=[m['result'] for direction,m in messages if direction=='in' and m.get('id')==prompts[0]['id'] and 'result' in m]
 requests=[m for direction,m in messages if direction=='in' and m.get('method')=='session/request_permission']
 updates=[m['params']['update'] for direction,m in messages if direction=='in' and m.get('method')=='session/update' and m['params'].get('sessionId')==r['sessionId']]
 assistant=''.join(u.get('content',{}).get('text','') for u in updates if u.get('sessionUpdate')=='agent_message_chunk')
 positive=False;tool_id=None;states=[]
 if k==4:
  assert r['status']=='passed-positive-skill-native' and len(requests)==1
  q=requests[0];params=q['params'];t=params['toolCall'];assert params['sessionId']==r['sessionId'] and t['kind']=='read' and t['name']=='read_file'
  path=t['rawInput']['Path'];assert t['args']['Path']==path and t['locations']==[{'path':path}] and path.endswith('/'+skill['pathRelative']) and '/private/tmp/m17-t16-r13.' in path
  allow=[x for x in params['options'] if x['kind']=='allow_once'];assert len(allow)==1
  ack=[m for direction,m in messages if direction=='out' and m.get('id')==q['id'] and 'result' in m];assert len(ack)==1 and ack[0]['result']['outcome']=={'optionId':allow[0]['optionId'],'outcome':'selected'}
  tool_id=t['toolCallId'];tools=[u for u in updates if u.get('toolCallId') is not None]
  assert all(u['toolCallId']==tool_id for u in tools)
  states=[u['status'] for u in tools];assert states==['in_progress','pending','in_progress','completed']
  assert assistant==skill['marker'] and r['assistantMarkerExact']
  assert len(turn_results)==1 and turn_results[0]['stopReason']=='end_turn' and turn_results[0]['usage']==r['promptResultBeforeCleanup']['usage'] and turn_results[0]['usage']['totalTokens']>0
  positive=True
 else:
  assert not requests and assistant!=skill['marker'] and not r['assistantMarkerExact'] and r['status']!='passed-positive-skill-native'
 results.append({'model':model,'sessionId':r['sessionId'],'operationId':op['id'],'modelPrompts':1,'skillSHA256':skill['sha256'],'promptMarkerAbsent':True,'exactReadPermissionRequests':len(requests),'toolCallId':tool_id,'toolStates':states,'assistantExactMarker':assistant==skill['marker'],'terminalResponse':turn_results[0] if turn_results else None,'actualPositive':positive,'reportedStatus':r['status'],'exactOwnedGroupStopped':True,'sources':[ref(d/n) for n in ('acp-sanitized.json','result.json','operation.json','synthetic-skill.json','cleanup.json')]})
assert len(sids)==len(ops)==len(models)==len(markers)==4 and sum(x['actualPositive'] for x in results)==1
a.out.write_text(json.dumps({'classification':'independent offline verification of actual R13 ACP receipts (not a new model call)','distinctOperations':len(ops),'nativePositiveModel':'gemini-4-hydrogen','actualPositiveCount':1,'results':results,'formalPassed':0,'strictPhysicalIdentityProved':False},ensure_ascii=False,indent=2)+'\n')
