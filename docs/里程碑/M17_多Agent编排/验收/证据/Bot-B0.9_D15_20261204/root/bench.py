#!/usr/bin/env python3
'''D15 controlled actual model work quality: same model, effort, confirmed prompt and hidden oracle; four exposure modes, two independent fixtures.''' 
import json,time,statistics,random,sys
from native import *
import oracle as O
O.self_test()
order=[(O.A,'none'),(O.B,'single'),(O.A,'multi'),(O.B,'selective'),(O.A,'single'),(O.B,'multi'),(O.A,'selective'),(O.B,'none')]
multi=['implement','tdd','principle-boundary-discipline','principle-fix-root-causes']
def methods(which,arm):
 return {'none':[],'single':['implement'],'multi':multi,'selective':['implement','tdd','principle-boundary-discipline'] if which==O.A else ['implement','tdd','principle-fix-root-causes']}[arm]
base='''\nDeliver a self-contained proposed implementation and tests. Return JSON with keys code (the complete single function as a Python source string), tests (6-10 independent public API test cases; each {"name":"...","args":[arguments in exact order],"expected":literalResult} or {"name":"...","args":[...],"error":"ValueError"}), notes (short list of scope/exclusions and important cases), method_evidence (list of read support receipts). Plain Python function only: no annotations, imports, decorators, nested functions, recursion or I/O. Standard simple builtins/data methods allowed. The test harness will independently run the code against frozen hidden literal-oracle cases and score your proposed tests against behavioral variants. Do not claim execution unless you receive host receipts. No hidden oracle is supplied. '''
# Freeze before first request. Native method support markers are not part of quality score.
plan=[{'trial':f'bench-{("A" if w==O.A else "B")}-{arm}','task':w,'mode':arm,'methods':methods(w,arm),'promptBodySHA256':sha((O.SPECS[w]+base).encode())} for w,arm in order]
dump(E/'bench-plan.json',{'model':MODEL,'effort':EFFORT,'order':plan,'oracle':{'cases':{k:len(v) for k,v in O.HIDDEN.items()},'mutants':O.MUTANTS},'oracleSourceSHA256':sha((ROOT/'oracle.py').read_bytes()),'samePromptExceptMethodExposure':True,'strictExposureSeparateFromOutputQuality':True,'noRetryOnUnknown':True,'modeDefinitions':'none no mounted D15; single implement; multi four all including conditional root cause; selective three per task, root-cause only confirmed defect, boundary only new feature here; independent fresh threads; two distinct synthetic tasks, descriptive not causal proof'})
rows=[];unknown=0
for row in plan:
 if unknown>=2:
  rows.append({**row,'terminal':'not-started-route-unhealthy','reason':'two prior independent unavailable/unknown turns; no repeated requests to failed route'});continue
 result=one(row['trial'],row['methods'],O.SPECS[row['task']]+base,timeout=100)
 summary={**row,'terminal':result.get('terminal'),'threadId':result.get('threadId'),'turnId':result.get('turnId'),'strictMethodConsumption':result.get('strictMethodConsumption'),'actualMethodsRead':result.get('actualMethodsRead'),'returnedMethodsMatch':result.get('returnedMethodsMatch'),'elapsedSeconds':result.get('elapsedSeconds'),'turnTokenDelta':result.get('turnTokenDelta'),'qualityEligible':result.get('qualityEligible',False),'resultPath':f'native/{row["trial"]}/turn1/result.json'}
 if result.get('qualityEligible'):
  score=O.score(row['task'],result['structuredOutput']);summary['score']=score
  if score.get('schemaValid'):log('score '+row['trial']+' implementation '+str(score['implementation'].get('passed'))+'/'+str(score['implementation'].get('total'))+' mutant '+str(len(score['generatedTests']['killed']))+'/'+str(score['generatedTests']['mutantTotal']))
 elif result.get('terminal') in ('unknown','preflight-blocked-or-unknown'):unknown+=1
 rows.append(summary);dump(E/'bench-results.json',{'results':rows,'state':'running'})
metrics={}
for arm in ('none','single','multi','selective'):
 r=[x for x in rows if x['mode']==arm and x.get('qualityEligible') and x.get('score',{}).get('schemaValid')];strict=[x for x in r if x.get('strictMethodConsumption')];metrics[arm]={'eligible':len(r),'strictExposure':len(strict),'hiddenPass':sum(x['score']['implementation']['passed'] for x in r),'hiddenTotal':sum(x['score']['implementation']['total'] for x in r),'validGeneratedTests':sum(x['score']['generatedTests']['valid'] for x in r),'submittedGeneratedTests':sum(x['score']['generatedTests']['submitted'] for x in r),'mutantsDetected':sum(len(x['score']['generatedTests']['killed']) for x in r),'mutantsTotal':sum(x['score']['generatedTests']['mutantTotal'] for x in r),'reportedTokens':sum((x.get('turnTokenDelta') or {}).get('totalTokens',0) for x in r),'tokenMeasurementCount':sum('totalTokens' in (x.get('turnTokenDelta') or {}) for x in r),'medianSeconds':statistics.median([x['elapsedSeconds'] for x in r]) if r else None}
dump(E/'bench-results.json',{'results':rows,'metrics':metrics,'state':'complete','interpretation':'two fixtures only; output quality and method exposure separate; model/provider-reported token counts, not billing. No statistical or general quality superiority claim merely from small samples. Unknowns not retries.'})
print(json.dumps(metrics,ensure_ascii=False,indent=2),flush=True)
