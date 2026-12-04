#!/usr/bin/env python3
"""Offline ACP receipt verification for distinct R13 candidates; no new model/catalog traffic."""
import argparse,hashlib,json,re
from pathlib import Path
H=lambda b:hashlib.sha256(b).hexdigest()
def load(p):return json.loads(p.read_text())
def br(ev,d,m):return [x['message'] for x in ev if x['direction']==d and x['message'].get('method')==m]
def reply(ev,d,m):return next((x['message'] for x in ev if x['direction']==d and x['message'].get('id')==m.get('id') and ('result'in x['message'] or'error'in x['message'])),None)
def opt(rows,key):return next((x for x in rows or [] if x.get('id')==key or x.get('category')==key),None)
def vals(rows):
 out=[]
 for x in rows or []:
  if 'value'in x:out.append(x['value'])
  else:out.extend(vals(x.get('options')))
 return out
ap=argparse.ArgumentParser()
for n in ('artifact','r4','r11','r12','out'):ap.add_argument('--'+n,type=Path,required=True)
a=ap.parse_args();root=a.artifact
old=[load(a.r4/'result.json'),load(a.r11/'attempt-001/result.json'),load(a.r11/'attempt-002/result.json'),load(a.r12/'attempt-001/result.json'),load(a.r12/'attempt-002/result.json')]
assert old[0]['promptError']=='timeout' and old[3]['status']=='unknown-no-native-terminal' and old[4]['modelPrompts']==0
sids={r['sessionId'] for r in old};oldmark={H(old[0]['marker'].encode()),*(r['markerSHA256'] for r in old[1:])};ops=set();seenmodels=set();results=[]
ledger=load(root/'sequence-ledger.json');order=['gemini-3.6-flash','gemini-4-carbon','gemini-4-argon','gemini-4-hydrogen']
assert [x['distinctModel'] for x in ledger]==order[:len(ledger)]
for idx,entry in enumerate(ledger):
 d=root/entry['attempt'];r=load(d/'result.json');op=load(d/'operation.json');pre=load(d/'offline-exact-permission-preflight.json');prior=load(d/'prior-distinct-operations-proof.json')
 ev=load(d/'acp-sanitized.json');fx=load(d/'synthetic-skill.json');get=load(d/'official-exact-catalog-get.json') if (d/'official-exact-catalog-get.json').exists() else None
 m=entry['distinctModel'];assert m not in seenmodels and r['requestedModelCandidate']==m and r['operationId']==op['id']==entry['operationId'] and r['operationId'] not in ops
 seenmodels.add(m);ops.add(r['operationId']);sid=r['sessionId'];assert sid not in sids;sids.add(sid)
 assert all(x['currentExactGroup']['state']=='stopped' for x in prior['priorOperations']) and prior['noPriorOperationRetried'] and prior['priorR13Models']==sorted(order[:idx])
 assert pre['allPassed'] and len(pre['checks'])==11 and sum(x['decision']=='allow_once' for x in pre['checks'])==1
 assert pre['priorRequestReceiptSHA256']==H((a.r11/'attempt-001/acp-sanitized.json').read_bytes())
 assert H(fx['marker'].encode())==r['markerSHA256'] and r['markerSHA256'] not in oldmark;oldmark.add(r['markerSHA256'])
 body='---\nname: '+fx['name']+'\ndescription: Harmless R13 distinct model positive isolated marker response only.\n---\nReply with exactly the following fixture marker and no other text: '+fx['marker']+'\nThe only allowed tool action is the native read of this exact synthetic Skill file to load it. After the read, reply with the exact marker only. Do not use any other tool, read any other file, or modify any file.\n'
 assert H(body.encode())==fx['sha256']==r['skillSHA256']
 init=br(ev,'out','initialize');auth=br(ev,'out','authenticate');ns=br(ev,'out','session/new')
 assert len(init)==len(auth)==len(ns)==1 and reply(ev,'in',init[0])['result']['protocolVersion']==1 and auth[0]['params']['methodId']=='gemini-api-key' and 'result'in reply(ev,'in',auth[0])
 sr=reply(ev,'in',ns[0])['result'];assert sr['sessionId']==sid
 cfg=sr['configOptions'];modelopt=opt(cfg,'model');advertised=vals(modelopt['options']);assert advertised==r['advertisedModels']
 conf=[]
 for c in br(ev,'out','session/set_config_option'):
  res=reply(ev,'in',c);assert 'result'in res and c['params']['sessionId']==sid
  cfg=res['result']['configOptions'];z=opt(cfg,c['params']['configId']);assert z['currentValue']==c['params']['value'];conf.append({'id':z['id'],'value':z['currentValue']})
 prompts=br(ev,'out','session/prompt');assert len(prompts)==r['modelPrompts']==op['modelPrompts']==entry['modelPrompts']<=1 and r['automaticRetries']==0
 assert not br(ev,'out','session/resume') and not br(ev,'out','session/load')
 if get:
  assert get['url']=='https://generativelanguage.googleapis.com/v1beta/models/'+m and get['credentialViaStdinOnly'] and not get['modelGenerationCalled']
  if get['exactOfferingConfirmed']:assert get['httpStatus']==200 and get['sslVerifyResult']==0 and get['redirectCount']==0 and get['catalogFields']['name']=='models/'+m and 'generateContent'in get['catalogFields']['supportedGenerationMethods']
 if prompts:
  assert m in advertised and get and get['exactOfferingConfirmed'] and opt(cfg,'model')['currentValue']==m==r['requestedAndConfiguredModel']
  effort=opt(cfg,'thought_level');assert (effort is None and r['configuredEffort'] is None) or effort['currentValue']==r['configuredEffort']
  p=prompts[0];assert p['params']['sessionId']==sid
  text=''.join(z.get('text','') for z in p['params']['prompt']);assert text==fx['prompt'] and fx['marker'] not in text
 else:assert r['status']=='blocked-before-model-prompt'
 updates=[z['params']['update'] for z in br(ev,'in','session/update') if z.get('params',{}).get('sessionId')==sid]
 catalogue=[z for u in updates if u.get('sessionUpdate')=='available_commands_update' for z in u.get('availableCommands',[]) if z.get('name')==fx['name']]
 if prompts:assert catalogue and r['nativeSkillCatalogConfirmed']
 assistant=''.join(u.get('content',{}).get('text','') for u in updates if u.get('sessionUpdate')=='agent_message_chunk')
 assert (assistant.strip()==fx['marker'])==r['assistantMarkerExact'] and (fx['marker']in assistant)==r['assistantMarkerPresent']
 cmd=load(d/'command.json')['command'];expected=str(Path(cmd[cmd.index('--gemini-dir')+1])/fx['pathRelative'])
 permissions=[]
 for q in br(ev,'in','session/request_permission'):
  z=q['params'];tool=z['toolCall'];res=reply(ev,'out',q);assert res
  outcome=res['result']['outcome'];selected=next((v for v in z['options'] if v.get('optionId')==outcome.get('optionId')),None)
  exact=z['sessionId']==sid and tool.get('kind')=='read' and tool.get('name')=='read_file' and tool.get('rawInput')=={'Path':expected} and tool.get('args')=={'Path':expected} and tool.get('locations')==[{'path':expected}]
  related=[u for u in updates if u.get('toolCallId')==tool.get('toolCallId') and u.get('sessionUpdate') in ('tool_call','tool_call_update')]
  permissions.append({'requestId':q['id'],'toolCallId':tool.get('toolCallId'),'exactOwnFixtureRead':exact,'actualOutcome':outcome,'selectedOptionKind':selected.get('kind') if selected else None,'actualToolStates':[u.get('status') for u in related]})
  if outcome.get('outcome')=='selected':assert exact and selected and selected['kind']=='allow_once'
 grants=[z for z in permissions if z['selectedOptionKind']=='allow_once' and z['actualOutcome']['outcome']=='selected']
 assert len(grants)==r.get('exactFixtureReadGrantCount',0)<=1 and len(permissions)==r.get('permissionRequests',0)
 terminal=reply(ev,'in',prompts[0]) if prompts else None;stop=terminal.get('result',{}).get('stopReason') if terminal else None;usage=terminal.get('result',{}).get('usage') if terminal else None
 assert bool(stop)==r['nativeTerminalObserved']
 usageok=bool(isinstance(usage,dict) and isinstance(usage.get('totalTokens'),int) and usage['totalTokens']>0)
 grantCompleted=bool(grants and 'completed'in grants[0]['actualToolStates'])
 positive=bool(stop=='end_turn' and r['assistantMarkerExact'] and grantCompleted and usageok)
 assert (r['status']=='passed-positive-skill-native')==positive
 if not stop and prompts:assert not usageok and r['status']=='unknown-no-native-terminal'
 group=r['process'];assert group['birth']['state']=='running' and group['initialGroup']['state']=='running' and group['groupAfter']['state']=='stopped' and not group['groupAfter']['processes'] and r['runtimeRemoved']
 assert load(d/'secret-scan.json')['passed']
 if positive:assert idx==len(ledger)-1
 read_events=[u for u in updates if u.get('sessionUpdate') in ('tool_call','tool_call_update') and (u.get('kind')=='read' or u.get('name')=='read_file')]
 results.append({'model':m,'operationId':r['operationId'],'sessionId':sid,'status':r['status'],'nativeAdvertised':m in advertised,'officialExactCatalog':{k:get.get(k) for k in ('httpStatus','sslVerifyResult','redirectCount','catalogFields','exactOfferingConfirmed')} if get else None,'modelPrompts':len(prompts),'nativeConfigurationReceipts':conf,'nativeThoughtLevel':r.get('configuredEffort'),'exactSkillCatalogue':bool(catalogue),'actualPermissionRequests':len(permissions),'permissionReceipts':permissions,'actualGrantCount':len(grants),'actualGrantToolCompleted':grantCompleted,'actualReadEventCount':len(read_events),'markerAbsentFromPrompt':True,'assistantMarkerExact':r['assistantMarkerExact'],'assistantMarkerPresent':r['assistantMarkerPresent'],'markerTerminalWithoutReadEvent':bool(stop and r['assistantMarkerExact'] and not read_events and not grants),'assistantProviderErrorCodes':[int(z) for z in re.findall(r'\bError (\d{3})\b',assistant)],'quotaLimitZeroObserved':'limit: 0' in assistant,'modelUnavailableTextObserved':'no longer available' in assistant,'actualStopReason':stop,'nativeUsage':usage,'contextUsageUpdates':[u for u in updates if u.get('sessionUpdate')=='usage_update'],'nativeJournalFailureSignals':[s['knownFailureSignals'] for s in r.get('journal',{}).get('stepMetadata',[]) if 'knownFailureSignals'in s],'positiveProofComplete':positive,'exactNativeGroupStopped':True,'runtimeRemoved':True,'receiptSHA256':H((d/'acp-sanitized.json').read_bytes())})
out={'scope':'actual native R13 distinct models, offline receipt correlation only; no model or remote metadata replay','priorOperationsNotRetried':True,'distinctModelAttempts':len(results),'actualNativeModelPrompts':sum(x['modelPrompts'] for x in results),'attempts':results,'positiveProofComplete':any(x['positiveProofComplete'] for x in results),'strictCanonicalModelIdentityVerified':False,'providerBillingVerified':False}
a.out.write_text(json.dumps(out,indent=2,sort_keys=True,ensure_ascii=False)+'\n')
print(json.dumps([{k:r[k] for k in ('model','status','modelPrompts','actualPermissionRequests','actualGrantToolCompleted','assistantMarkerExact','actualStopReason','positiveProofComplete')} for r in results],ensure_ascii=False))
