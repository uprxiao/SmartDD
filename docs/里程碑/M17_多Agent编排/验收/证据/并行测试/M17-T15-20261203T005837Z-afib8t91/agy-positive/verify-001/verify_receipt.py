#!/usr/bin/env python3
"""Offline correlation of R12 new native AGY positive test; never emits prompts."""
import argparse,hashlib,json,re,sys
from pathlib import Path
H=lambda b:hashlib.sha256(b).hexdigest()
def read(p):return json.loads(p.read_text())
def write(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
def calls(ev,d,m):return [x['message'] for x in ev if x['direction']==d and x['message'].get('method')==m]
def response(ev,d,m):return next((x['message'] for x in ev if x['direction']==d and x['message'].get('id')==m.get('id') and ('result'in x['message'] or'error'in x['message'])),None)
def opt(a,key):return next((x for x in a or [] if x.get('id')==key or x.get('category')==key),None)
ap=argparse.ArgumentParser()
for n in ('attempt','r4','r11','out'):ap.add_argument('--'+n,type=Path,required=True)
a=ap.parse_args();p=a.attempt;old=read(a.r4/'result.json');prior=read(a.r11/'attempt-001/result.json');prior2=read(a.r11/'attempt-002/result.json')
assert old['promptError']=='timeout' and prior['nativeTerminalObserved'] and prior['permissionRequests']==1 and not prior['assistantMarkerExact']
assert prior2['nativePromptError']=='timeout' and prior2['permissionRequests']==0 and not prior2['nativeTerminalObserved']
r=read(p/'result.json');op=read(p/'operation.json');fixture=read(p/'synthetic-skill.json');ev=read(p/'acp-sanitized.json');pre=read(p/'offline-exact-permission-preflight.json');priorproof=read(p/'r11-prior-operations-proof.json');oldproof=read(p/'old-operation-proof.json')
assert pre['allPassed'] and len(pre['checks'])==11 and sum(x['decision']=='allow_once' for x in pre['checks'])==1
assert pre['priorRequestReceiptSHA256']==H((a.r11/'attempt-001/acp-sanitized.json').read_bytes())
assert oldproof['currentExactOldGroupObservation']['state']=='stopped' and all(x['currentExactGroup']['state']=='stopped' for x in priorproof['priorR11'])
assert r['modelPrompts']==op['modelPrompts']==1 and r['automaticRetries']==0 and op['id']==r['operationId']
sid=r['sessionId'];assert sid not in (old['sessionId'],prior['sessionId'],prior2['sessionId'])
prompts=calls(ev,'out','session/prompt');assert len(prompts)==1 and prompts[0]['params']['sessionId']==sid
assert not calls(ev,'out','session/resume') and not calls(ev,'out','session/load')
pt=''.join(x.get('text','') for x in prompts[0]['params']['prompt']);assert pt==fixture['prompt'] and fixture['marker'] not in pt and H(fixture['marker'].encode())==r['markerSHA256']
# Reconstruct exact own fixture text after private runtime deletion, compare actual archived SHA.
body='---\nname: '+fixture['name']+'\ndescription: Harmless R12 positive isolated marker response only.\n---\nReply with exactly the following fixture marker and no other text: '+fixture['marker']+'\nThe only allowed tool action is the native read of this exact synthetic Skill file to load it. After the read, reply with the exact marker only. Do not use any other tool, read any other file, or modify any file.\n'
assert H(body.encode())==fixture['sha256']==r['skillSHA256']
# Exact configured native auth, actual model and effort selection associated with session.
init=calls(ev,'out','initialize');assert len(init)==1 and response(ev,'in',init[0])['result']['protocolVersion']==1
auth=calls(ev,'out','authenticate');assert len(auth)==1 and auth[0]['params']['methodId']=='gemini-api-key' and 'result'in response(ev,'in',auth[0])
ns=calls(ev,'out','session/new');assert len(ns)==1 and response(ev,'in',ns[0])['result']['sessionId']==sid
cfg=response(ev,'in',ns[0])['result']['configOptions'];configuration=[]
for c in calls(ev,'out','session/set_config_option'):
 res=response(ev,'in',c);assert 'result'in res;cfg=res['result']['configOptions'];z=opt(cfg,c['params']['configId']);assert z and z['currentValue']==c['params']['value'];configuration.append({'id':z['id'],'value':z['currentValue']})
assert opt(cfg,'model')['currentValue']=='gemini-3.8-flash'
assert opt(cfg,'thought_level')['currentValue']=='low' and r['configuredEffort']=='low'
updates=[m['params']['update'] for m in calls(ev,'in','session/update') if m.get('params',{}).get('sessionId')==sid]
cat=[z for u in updates if u.get('sessionUpdate')=='available_commands_update' for z in u.get('availableCommands',[]) if z.get('name')==fixture['name']];assert cat
assistant=''.join(u.get('content',{}).get('text','') for u in updates if u.get('sessionUpdate')=='agent_message_chunk')
assert (assistant.strip()==fixture['marker'])==r['assistantMarkerExact'] and (fixture['marker']in assistant)==r['assistantMarkerPresent'] and H(assistant.encode())==r['assistantTextSHA256']
cmd=read(p/'command.json')['command'];expected=str(Path(cmd[cmd.index('--gemini-dir')+1])/fixture['pathRelative'])
perms=[]
for q in calls(ev,'in','session/request_permission'):
    val=q['params'];tool=val['toolCall'];ans=response(ev,'out',q);assert ans and 'result'in ans
    choice=ans['result']['outcome'];selected=next((z for z in val['options'] if z.get('optionId')==choice.get('optionId')),None)
    exact=val['sessionId']==sid and tool['kind']=='read' and tool['name']=='read_file' and tool.get('rawInput')=={'Path':expected} and tool.get('args')=={'Path':expected} and tool.get('locations')==[{'path':expected}]
    related=[u for u in updates if u.get('toolCallId')==tool.get('toolCallId') and u.get('sessionUpdate') in ('tool_call','tool_call_update')]
    perms.append({'requestId':q['id'],'toolCallId':tool.get('toolCallId'),'exactOwnFixtureRead':exact,'actualResponse':choice,'optionKind':selected.get('kind') if selected else None,'actualToolStates':[u.get('status') for u in related]})
    if choice.get('outcome')=='selected':assert exact and selected and selected['kind']=='allow_once'
assert len(perms)==r['permissionRequests']
grants=[x for x in perms if x['optionKind']=='allow_once' and x['actualResponse']['outcome']=='selected']
assert len(grants)==r['exactFixtureReadGrantCount'] and len(grants)<=1
terminal=response(ev,'in',prompts[0]);stop=terminal.get('result',{}).get('stopReason') if terminal else None
usage=terminal.get('result',{}).get('usage') if terminal else None
assert bool(stop)==r['nativeTerminalObserved']
usage_confirmed=bool(isinstance(usage,dict) and isinstance(usage.get('totalTokens'),int) and usage['totalTokens']>0)
positive=bool(stop=='end_turn' and r['assistantMarkerExact'] and len(grants)==1 and 'completed'in grants[0]['actualToolStates'] and usage_confirmed)
if positive:assert r['status']=='passed-positive-skill-native'
else:assert r['status']!='passed-positive-skill-native'
if not stop:assert not usage_confirmed and r['status']=='unknown-no-native-terminal'
group=r['process'];assert group['birth']['state']=='running' and group['initialGroup']['state']=='running' and group['groupAfter']['state']=='stopped' and not group['groupAfter']['processes'] and r['runtimeRemoved']
assert read(p/'secret-scan.json')['passed']
result={'scope':'offline original ACP receipts; no new model/native requests','modelPrompts':1,'priorOperationsNotRetried':True,'priorProcessGroupsRecheckedStopped':True,'permissionPreflightCases':len(pre['checks']),'newSessionId':sid,'nativeModel':'gemini-3.8-flash','nativeThoughtLevel':'low','configurationReceipts':configuration,'nativeAuthReturned':True,'exactPrivateSkillCatalog':fixture['name'],'fixtureSHA256Reconstructed':H(body.encode()),'markerAbsentFromPrompt':True,'permissionReceipts':perms,'actualGrantCount':len(grants),'actualGrantToolCompleted':bool(grants and 'completed'in grants[0]['actualToolStates']),'assistantMarkerExact':r['assistantMarkerExact'],'assistantMarkerPresent':r['assistantMarkerPresent'],'actualNativeStopReason':stop,'actualNativeUsage':usage,'contextUsageUpdates':[u for u in updates if u.get('sessionUpdate')=='usage_update'],'journalFailureSignals':[x['knownFailureSignals'] for x in r.get('journal',{}).get('stepMetadata',[]) if 'knownFailureSignals'in x],'positiveProofComplete':positive,'nativeGroupStopped':True,'runtimeRemoved':True,'strictCanonicalModelIdentityVerified':False,'providerBillingVerified':False,'originalReceiptSHA256':H((p/'acp-sanitized.json').read_bytes())}
write(a.out,result);print(json.dumps({k:result[k] for k in ('positiveProofComplete','actualGrantCount','actualGrantToolCompleted','assistantMarkerExact','actualNativeStopReason','actualNativeUsage','nativeGroupStopped')},ensure_ascii=False))
