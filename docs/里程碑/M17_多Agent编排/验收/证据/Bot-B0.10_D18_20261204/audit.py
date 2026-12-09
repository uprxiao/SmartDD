from pathlib import Path
import json,re,hashlib,os,base64,urllib.parse,importlib.util
root=Path(__file__).resolve().parent
load=lambda p:json.loads(p.read_text())
def sha(b):return hashlib.sha256(b).hexdigest()
def check_run(scope,label):
 p=root/scope/label; r=load(p/'result.json'); rows=load(p/'native-redacted.json'); pre=load(p/'preflight.json')
 ini=next(x for x in rows if x.get('type')=='system' and x.get('subtype')=='init')
 end=next(x for x in reversed(rows) if x.get('type')=='result')
 assert end['subtype']=='success' and end.get('is_error') is False
 assert ini['session_id']==end['session_id']==r['sessionId'] and ini['model']==r['configuredOffering']
 models={x['message'].get('model') for x in rows if x.get('type')=='assistant' and isinstance(x.get('message'),dict)}-{None}
 assert models=={r['configuredOffering']}
 selected=pre['fullPackageManifest'];calls={};results={}
 for row in rows:
  m=row.get('message')
  if not isinstance(m,dict):continue
  for item in m.get('content') or []:
   if not isinstance(item,dict):continue
   assert item.get('type') not in ('thinking','redacted_thinking')
   if item.get('type')=='tool_use':calls[item['id']]=item
   if item.get('type')=='tool_result':results[item['tool_use_id']]=item
 skills=[];supports=[];extras=[]
 for id,c in calls.items():
  out=results.get(id,{});t=c['name'];inp=c.get('input',{})
  assert out and not out.get('is_error'),(scope,label,t)
  if t=='Skill':skills.append(inp['skill'])
  elif t=='Read':
   match=next(x for x in selected.values() if x['support']==inp['file_path'])
   assert match['marker'] in json.dumps(out,ensure_ascii=False);supports.append(inp['file_path'])
  elif t=='StructuredOutput' and scope=='supplement' and label=='opus':extras.append(t)
  else:raise AssertionError((scope,label,t))
 assert sorted(skills)==sorted(x['name'] for x in selected.values())
 assert sorted(supports)==sorted(x['support'] for x in selected.values())
 trace=load(p/'trace.json');assert trace[0]['process']['groupAfter']['state']=='stopped' and r['cleanupVerified']
 assert r['generationCalls']==1 and r['noRetry']
 return r,end,selected,extras
checks=[]
for scope in ('initial','supplement'):
 for label in ('opus','flash'):
  r,end,s,extras=check_run(scope,label)
  check={'scope':scope,'label':label,'profile':r['profile'],'model':r['configuredOffering'],'nativeIdentityAndTerminal':True,'actualSkillReads':len(s),'actualSupportReads':len(s),'nativeStructuredOutput':isinstance(end.get('structured_output'),dict),'extraNativeOutputTool':extras,'originalStrictResult':r['strictMethodRead'],'originalBusinessResult':r['quality'].get('businessPass'),'elapsedSec':r['elapsedSec'],'estimatedUSD':r['nativeCostEstimateUSD'],'cleanupVerified':True}
  if scope=='initial' and label=='opus':
   raw=end['result'];chunks=re.findall(r'```json\s*(.*?)\s*```',raw,re.S|re.I);assert len(chunks)==1
   value=json.loads(chunks[0]);fixture=load(root/scope/'frozen-plan.json')['opusFixture'];cases=fixture['cases']
   def expected(c):
    if not 1<=c['limit']<=2:return {'error':'INVALID_LIMIT'}
    seen=set();ret=[]
    for row in fixture['rows']:
     if row['enabled'] and c['query'].casefold() in row['label'].casefold() and row['id'] not in seen:seen.add(row['id']);ret.append(row)
    return ret[:c['limit']]
   assert value['cases']=={k:expected(v) for k,v in cases.items()}
   assert {x['id'] for x in value['rules']}=={'R01','R02','R03'}
   assert set(value['method_evidence'])=={x['marker'] for x in s.values()}
   assert value['design']['choice']=='pure' and value['design']['error']=='INVALID_LIMIT'
   assert not r['strictMethodRead'] and r['quality']=={}
   check['additionalSemanticOnly']='4/4 expected rows for its stated public interface, both actual support receipts; original parser required strict standalone JSON and expected IDs (return shape was not explicitly constrained). Original strict failure remains.'
  elif scope=='initial' and label=='flash':
   assert r['strictMethodRead'] and not r['quality']['implementation']['validAST'] and '_priority' in r['quality']['implementation']['error']
   assert '_priority' in r['parsed']['code']
   check['failureBoundary']='conservative AST guard refused a leading-underscore local variable; not executed, not a business execution failure; no guard relaxation.'
  elif scope=='supplement' and label=='opus':
   value=end['structured_output'];plan=load(root/scope/'frozen-plan.json');assert value['cases']==plan['opusHostExpected']
   assert {x['id'] for x in value['rules']}=={'R01','R02','R03'} and value['design']['choice']=='pure'
   assert set(value['method_evidence'])=={x['marker'] for x in s.values()}
   assert r['strictMethodRead'] and r['quality']['businessPass']
   check['independentlyVerifiedCases']='4/4; 3 exact rule IDs; native structured output and 2/2 Skill+support receipts'
  elif scope=='supplement' and label=='flash':
   path=root/scope/'frozen-oracle.py';spec=importlib.util.spec_from_file_location('frozen_verify',path);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);m.self_test()
   # Only frozen prior AST guard and separate resource-bounded process, no altered guard.
   result=m.run_candidate(m.A,r['parsed']['code'],m.HIDDEN[m.A])
   assert r['strictMethodRead'] and r['quality']['businessPass'] and result['validAST'] and result['passed']==result['total']==15
   assert all(c['nonMutation'] and c['pass'] for c in result['cases'])
   check['independentlyVerifiedCases']='15/15 independent hidden cases, non-mutation and strict frozen AST'
  checks.append(check)
profiles=load(root/'supplement/profile-inventory.json'); agents=profiles['agents'];providers=profiles['providers']
assert not any(any('glm' in x.lower() for x in p['models']) for p in agents)
mh=next(p for p in providers if p['name']=='Model Hub')
assert all(not any(v=='available' for v in m['availability'].values()) for m in mh['models'] if 'glm' in m['id'])
ds=next(p for p in providers if p['name']=='DeepSeek')
assert next(m for m in ds['models'] if m['id']=='deepseek-flash')['name']=='DeepSeek-V4.1-Flash'
# Scan exact session credential and common escaped forms. Do not output any matching values.
secrets=[os.environ.get(k,'') for k in ['RJMODEL_API_KEY','DEEPSEEK_API_KEY','GEMINI_API_KEY','ANTHROPIC_API_KEY','ANTHROPIC_AUTH_TOKEN','OPENAI_API_KEY','ZHIPU_API_KEY','GLM_API_KEY']]
variants={v.encode() for x in secrets if x for v in (x,urllib.parse.quote(x,safe=''),urllib.parse.quote_plus(x),base64.b64encode(x.encode()).decode()) if len(v)>5}
for p in root.rglob('*'):
 if p.is_file():assert not any(v in p.read_bytes() for v in variants),('credential variant in',p.relative_to(root))
agg={'actualNewNativeTurns':len(checks),'nativeCompleted':len(checks),'strictBusinessPositive':2,'actualSkillAndSupportReads':sum(x['actualSkillReads'] for x in checks),'results':checks,'glmSelectedNativeProfile':False,'deepseekExactDisplay':'DeepSeek-V4.1-Flash / deepseek-flash','costEstimateSumUSD':round(sum(x['estimatedUSD'] for x in checks),6),'originalFailuresPreserved':True,'credentialVariantScan':'clean','noRawDailyCredentialsOrNativeRuntimeCopied':True,'boundary':'native selected offering reported by configured gateway; cannot prove hidden physical upstream; research fixtures only, not formal production acceptance'}
(root/'verified-summary.json').write_text(json.dumps(agg,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
print(json.dumps({k:v for k,v in agg.items() if k!='results'},ensure_ascii=False))
