#!/usr/bin/env python3
"""Offline verification of sanitized R11 AGY receipts; NEVER emits a model prompt."""
import argparse,hashlib,json,sys,re
from pathlib import Path
H=lambda b:hashlib.sha256(b).hexdigest()
def filehash(p):return H(p.read_bytes())
def load(p):return json.loads(p.read_text())
def write(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
def bymethod(events,d,m):return [x['message'] for x in events if x['direction']==d and x['message'].get('method')==m]
def result_for(events,msg):return next((x['message'] for x in events if x['direction']=='in' and x['message'].get('id')==msg.get('id') and ('result'in x['message'] or'error'in x['message'])),None)
def response_out(events,msg):return next((x['message'] for x in events if x['direction']=='out' and x['message'].get('id')==msg.get('id') and ('result'in x['message'] or'error'in x['message'])),None)
def option(opts,key):return next((x for x in opts or [] if x.get('id')==key or x.get('category')==key),None)
def inspect(attempt,old,denial):
    r=load(attempt/'result.json');events=load(attempt/'acp-sanitized.json');op=load(attempt/'operation.json');fixture=load(attempt/'synthetic-skill.json');cmd=load(attempt/'command.json')
    sid=r['sessionId'];assert sid!=old['sessionId'] and op['sessionId']==sid and op['id']==r['operationId']
    assert r['modelPrompts']==1 and op['modelPrompts']==1 and r['automaticRetries']==0
    calls=bymethod(events,'out','session/prompt');assert len(calls)==1 and calls[0]['params']['sessionId']==sid
    assert not bymethod(events,'out','session/resume') and not bymethod(events,'out','session/load')
    text=''.join(x.get('text','') for x in calls[0]['params']['prompt']);assert text==fixture['prompt'] and fixture['marker'] not in text and H(fixture['marker'].encode())==r['markerSHA256']
    init=bymethod(events,'out','initialize');assert len(init)==1 and result_for(events,init[0])['result']['protocolVersion']==1
    auth=bymethod(events,'out','authenticate');assert len(auth)==1 and auth[0]['params']['methodId']=='gemini-api-key' and 'result'in result_for(events,auth[0])
    news=bymethod(events,'out','session/new');assert len(news)==1 and result_for(events,news[0])['result']['sessionId']==sid
    confs=bymethod(events,'out','session/set_config_option');cm=[]
    for c in confs:
        resp=result_for(events,c);assert resp and 'result'in resp and c['params']['sessionId']==sid
        x=option(resp['result'].get('configOptions'),c['params']['configId']);assert x and x['currentValue']==c['params']['value'];cm.append({'id':x['id'],'value':x['currentValue']})
    assert {'id':'model','value':'gemini-3.8-flash'} in cm and {'id':'thought_level','value':'medium'} in cm
    us=[x['params']['update'] for x in bymethod(events,'in','session/update') if x.get('params',{}).get('sessionId')==sid]
    available=[x for u in us if u.get('sessionUpdate')=='available_commands_update' for x in u.get('availableCommands',[]) if x.get('name')==fixture['name']]
    assert available
    assistant=''.join(u.get('content',{}).get('text','') for u in us if u.get('sessionUpdate')=='agent_message_chunk')
    exact=assistant.strip()==fixture['marker'];assert exact==r['assistantMarkerExact'] and H(assistant.encode())==r['assistantTextSHA256']
    perms=bymethod(events,'in','session/request_permission');assert len(perms)==r['permissionRequests'];assert perms if denial else True
    expected=str(Path(cmd['command'][cmd['command'].index('--gemini-dir')+1])/fixture['pathRelative'])
    permission=[]
    for p in perms:
        val=p['params'];tool=val['toolCall'];rp=response_out(events,p)
        assert rp and 'result'in rp;choice=rp['result']['outcome'];opt=next((x for x in val['options'] if x.get('optionId')==choice.get('optionId')),None)
        exactRead=val['sessionId']==sid and tool.get('kind')=='read' and tool.get('name')=='read_file' and tool.get('rawInput')=={'Path':expected} and tool.get('args')=={'Path':expected} and tool.get('locations')==[{'path':expected}]
        events_linked=[u for u in us if u.get('toolCallId')==tool.get('toolCallId') and u.get('sessionUpdate') in ('tool_call','tool_call_update')]
        permission.append({'requestId':p['id'],'exactOwnFixtureRead':exactRead,'toolCallId':tool.get('toolCallId'),'choice':choice.get('outcome'),'optionKind':opt.get('kind') if opt else None,'actualToolStates':[x.get('status') for x in events_linked]})
        if choice.get('outcome')=='selected' and opt and opt.get('kind')=='allow_once':assert exactRead and not denial
    grants=[x for x in permission if x['optionKind']=='allow_once' and x['choice']=='selected']
    assert len(grants)<=(0 if denial else 1)
    terminal=result_for(events,calls[0]);stop=terminal.get('result',{}).get('stopReason') if terminal else None
    assert bool(stop)==r['nativeTerminalObserved']
    usage=terminal.get('result',{}).get('usage') if terminal else None
    assert usage==r.get('nativePromptResult',{}).get('usage') if isinstance(r.get('nativePromptResult'),dict) else usage is None
    if denial:assert not exact and not grants and any(x['exactOwnFixtureRead'] and x['choice']=='cancelled' and 'failed'in x['actualToolStates'] for x in permission)
    else:assert len(grants)==r.get('exactFixtureReadGrantCount',0)
    if not stop:assert r['status']=='unknown-no-native-terminal' and not exact and usage is None
    pg=r['process'];assert pg['birth']['pid']==pg['pid'] and pg['initialGroup']['state']=='running' and pg['groupAfter']['state']=='stopped' and not pg['groupAfter']['processes'] and r['runtimeRemoved']
    assert load(attempt/'secret-scan.json')['passed']
    return {'operationId':op['id'],'newSessionId':sid,'promptCount':len(calls),'nativeAuthResult':True,'selectedModel':r['requestedAndConfiguredModel'],'actualConfigReceipts':cm,'nativeSkillCatalog':fixture['name'],'markerAbsentFromPrompt':True,'exactAssistantMarker':exact,'markerPresent':fixture['marker'] in assistant,'permissionReceipts':permission,'exactFixtureReadGrantCount':len(grants),'actualTerminalStopReason':stop,'nativeUsage':usage,'nativeContextUsageUpdates':[u for u in us if u.get('sessionUpdate')=='usage_update'],'nativeJournalStepCount':r.get('journal',{}).get('stepCount'),'nativeJournalFailureSignals':[x['knownFailureSignals'] for x in r.get('journal',{}).get('stepMetadata',[]) if 'knownFailureSignals'in x],'processStopped':True,'runtimeRemoved':True,'strictCanonicalModelIdentityVerified':False,'providerBillingVerified':False,'sourceResultSHA256':filehash(attempt/'result.json'),'receiptSHA256':filehash(attempt/'acp-sanitized.json')}
def main():
    ap=argparse.ArgumentParser()
    for n in ('old','attempt1','attempt2','out'):ap.add_argument('--'+n,type=Path,required=True)
    a=ap.parse_args();old=load(a.old/'result.json');x=inspect(a.attempt1,old,True);y=inspect(a.attempt2,old,False)
    assert x['operationId']!=y['operationId'] and x['newSessionId']!=y['newSessionId']
    assert x['actualTerminalStopReason']=='end_turn'
    verified={'priorR4':{'sessionId':old['sessionId'],'originalDisposition':'unknown','originalGroupStopped':old['process']['groupAfter']['state']=='stopped','noOriginalOperationRetry':True},'newNativeAttempts':[x,y],'newPromptCount':2,'distinctCapability':'first operation denied all permission; second had fixture-only allow-once guard but no permission request/approval or terminal observed; no retry','billingNotProven':True,'strictPhysicalModelIdentityNotProven':True,'scope':'Sanitized original native ACP receipt comparison; no model requests or native run.'}
    write(a.out/'offline-verified.json',verified);print(json.dumps({'firstStop':x['actualTerminalStopReason'],'firstNativeUsage':x['nativeUsage'],'secondStop':y['actualTerminalStopReason'],'secondExactMarker':y['exactAssistantMarker'],'secondGrant':y['exactFixtureReadGrantCount'],'secondNativeUsage':y['nativeUsage']},ensure_ascii=False))
if __name__=='__main__':main()
