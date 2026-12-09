from pathlib import Path
from collections import Counter
import json,sys,hashlib
R=Path(sys.argv[1]);labels={
 'initial-opus':'DEV30-real-provider/claude-observation.json',
 'initial-neon':'DEV30-real-provider/agy-observation.json',
 'opus-empty-tools':'DEV30-live-claude-retest/observation.json',
 'opus-first-bridge':'DEV30-live-claude-mcp/observation.json',
 'opus-first-relay':'DEV30-live-claude-relay/observation.json',
 'opus-manual-and-resume':'DEV30-live-claude-relay2/observation.json',
 'opus-natural-auto':'DEV30-live-claude-auto/observation.json'}
rows=[];allUsage={}
for name,rel in labels.items():
 p=R/rel;raw=p.read_bytes();x=json.loads(raw);traffic=x['traffic'];counts=Counter(str(t.get('status','unknown')) for t in traffic if not t.get('rejected'))
 usage=Counter()
 for t in traffic:
  if t.get('status')!=200 or t.get('finished') is not True:continue
  once={}
  for event in t.get('usage',[]):
   for k,v in event.items():
    if isinstance(v,(int,float)) and not isinstance(v,bool): once[k]=max(once.get(k,0),v)
  usage.update(once)
 key=x['facts']['actualModel']; allUsage.setdefault(key,Counter()).update(usage)
 steps=[{'phase':s['phase'],'status':s.get('status'),'hasError':bool(s.get('error')),'nativeContextUsage':s.get('actualNativeContextUsage')} for s in x['steps']]
 row={'name':name,'path':rel,'sha256':hashlib.sha256(raw).hexdigest(),'actualModel':key,'requestedEffort':x['facts']['effort'],'nativeVersion':x['facts']['actualVersion'],'httpStatusCounts':dict(counts),
      'transportNoTerminal':sum(1 for t in traffic if t.get('status') is None and not t.get('rejected')),
      'localRejected':sum(1 for t in traffic if t.get('rejected')),'steps':steps,'reportedUsageOfCompleted200Responses':dict(usage),
      'nativeProcessIds':[e['pid'] for e in x['events'] if e.get('type')=='process'],
      'nativeExitEvents':[{'code':e.get('code'),'signal':e.get('signal'),'phase':e.get('phase')} for e in x['events'] if e.get('type')=='exit'],
      'actualCurrentHostReceipts':len(x.get('receipts',[])),'acceptedSyntheticSubmissions':len(x.get('submitted',[])),
      'automaticBoundaries':[{'phase':e['phase'],'nativeEventKey':e.get('nativeEventKey'),'exactIdentity':e.get('exactIdentity'),'effectWithoutRereadDenied':e.get('effectWithoutRereadDenied')} for e in x['events'] if e.get('type')=='managed-context-discontinuity' and e.get('trigger')=='automatic'],
      'nativeSideModels':dict(Counter(t.get('model','unknown') for t in traffic if t.get('selected') is False))}
 rows.append(row)
result={'scope':'isolated Model Hub real calls only; configured test environment, no real user business, no GPT/DeepSeek generation in this batch','providerOrigin':'https://rjmodel.rjupc.com','samples':rows,
        'usageBySelectedProfileIncludingRecognizedAuxiliary':{k:dict(v) for k,v in allUsage.items()},
        'usageInterpretation':'For a completed HTTP 200 streamed response, take the maximum reported cumulative value per usage field for that one request, then sum over requests; not an invoice, includes native retries and recognized auxiliary requests, missing and unknown usage is not zero. Gemini main requests provided no parsable usage in the initial fixture. Client cumulative SDK estimates not summed.',
        'oneIndependentGeminiNodeDiagnosis':json.loads((R/'DEV30-real-provider/gemini-route-diagnosis-node.json').read_text()),
        'oneIndependentGeminiPythonDiagnosis':json.loads((R/'DEV30-real-provider/gemini-route-diagnosis.json').read_text()),
        'codexIndependentLogin':'Not logged in; no daily authentication read/copied, no GPT API substituted',
        'deepseek':'Prior test route api.deepseek.com/anthropic; subscription billing status not confirmed in isolated Profile, no DEEPSEEK generation in this batch',
        'ordinaryMode':'No production daily App, project data or account config modified. No commit/push/publish/install.'}
(R/'DEV30-provider-summary.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
for r in rows:print(r['name'],r['httpStatusCounts'],'receipts',r['actualCurrentHostReceipts'],'accepted',r['acceptedSyntheticSubmissions'],'auto',len(r['automaticBoundaries']))
print('provider reported aggregate',result['usageBySelectedProfileIncludingRecognizedAuxiliary'])
