#!/usr/bin/env python3
"""Offline prove distinct native Pro preflight was blocked BEFORE model prompt."""
import argparse,json,hashlib
from pathlib import Path
H=lambda b:hashlib.sha256(b).hexdigest()
def load(p):return json.loads(p.read_text())
a=argparse.ArgumentParser()
for n in ('flash','pro','out'):a.add_argument('--'+n,type=Path,required=True)
x=a.parse_args();flash=load(x.flash/'result.json');r=load(x.pro/'result.json');o=load(x.pro/'operation.json')
p=load(x.pro/'r12-flash-distinct-proof.json');c=load(x.pro/'official-exact-catalog-get.json')
ev=load(x.pro/'acp-sanitized.json');assert flash['status']=='unknown-no-native-terminal' and p['previousUnknownNotRetried'] and p['previousOperationId']==flash['operationId'] and p['previousResultSHA256']==H((x.flash/'result.json').read_bytes()) and p['previousExactGroupNow']['state']=='stopped'
assert r['status']=='blocked-before-model-prompt' and r['modelPrompts']==o['modelPrompts']==0 and r['sessionId']!=flash['sessionId'] and r['operationId']!=flash['operationId']
assert not any(y['direction']=='out' and y['message'].get('method')=='session/prompt' for y in ev)
def outgoing(m):return next(y['message'] for y in ev if y['direction']=='out' and y['message'].get('method')==m)
def response(m):return next(y['message'] for y in ev if y['direction']=='in' and y['message'].get('id')==m['id'] and 'result'in y['message'])
auth=outgoing('authenticate');assert auth['params']['methodId']=='gemini-api-key' and 'result'in response(auth)
session=response(outgoing('session/new'))['result'];assert session['sessionId']==r['sessionId']
model=next(z for z in session['configOptions'] if z['id']=='model');choices=[]
for z in model['options']:
 if 'value'in z:choices.append(z['value'])
 else:choices.extend(t['value'] for t in z.get('options',[]))
assert 'gemini-3.1-pro'in choices
assert c['url']=='https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-pro' and c['httpStatus']==404 and c['errorStatus']=='NOT_FOUND' and c['sslVerifyResult']==0 and c['redirectCount']==0 and c['credentialViaStdinOnly'] and not c['modelGenerationCalled'] and not c['exactOfferingConfirmed']
assert r['process']['groupAfter']['state']=='stopped' and not r['process']['groupAfter']['processes'] and r['runtimeRemoved']
out={'scope':'distinct Pro-family native/authenticated catalog-only capability; no second model prompt, no retry of unknown Flash','previousFlashOperationId':flash['operationId'],'previousFlashUnknownRetained':True,'newIndependentSessionId':r['sessionId'],'newOperationId':r['operationId'],'nativeAuthReturned':True,'nativeProAdvertised':True,'nativeConfigCurrentValue':model['currentValue'],'officialExactGET':{'httpStatus':404,'errorStatus':'NOT_FOUND','sslVerifyResult':0,'redirectCount':0},'exactOfficialOfferingConfirmed':False,'newModelPrompts':0,'nativeGroupStopped':True,'runtimeRemoved':True,'scopeDisposition':'blocked before model; no inference about global offering outside exact route'}
x.out.write_text(json.dumps(out,indent=2,sort_keys=True)+'\n')
print(json.dumps(out,ensure_ascii=False))
