#!/usr/bin/env python3
'''Offline D15 root verification, receipt and frozen-output analysis only. Never sends any model request.'''
import json,pathlib,hashlib,shlex,statistics,os,base64,urllib.parse
from collections import Counter
import oracle as O
R=pathlib.Path('/tmp/d15-root'); E=R/'evidence';H=lambda b:hashlib.sha256(b).hexdigest();cat=json.loads((E/'catalog.json').read_text());packs={p['method']:p for p in cat['packages']};methods=set(packs);seenMethods=set();trials=[];natives=[];operations=set();provider_rows=[]
O.self_test()
# Independent read of actual native completed rows and exact commands via shell parsing (not substring-only).
for p in sorted((E/'native').glob('*/turn1/result.json')):
 d=json.loads(p.read_text());start=json.loads((p.parent/'issued.json').read_text());label=p.parent.parent.name;assert start['operationId']==d['operationId'];assert d['operationId'] not in operations;operations.add(d['operationId']);cleanup=json.loads((p.parent.parent/'cleanup.json').read_text());assert cleanup['cleanupVerified'] and cleanup['groupAfter']['state']=='stopped'
 raw=[json.loads(x) for x in (p.parent.parent/'rpc-redacted.ndjson').read_text().splitlines()];term=[x['message'] for x in raw if x['direction']=='in' and x['message'].get('method')=='turn/completed' and x['message'].get('params',{}).get('threadId')==d['threadId'] and x['message'].get('params',{}).get('turn',{}).get('id')==d['turnId']];methods_set=set(d['requestedMethods']);strict=False;quality=None
 if d['terminal']=='completed':
  assert len(term)==1 and term[0]['params']['turn']['status']=='completed';wanted={x['path'] for x in d['approvedFiles']};actual=set();out=[]
  for cmd in d['commandReceipts']:
   q=shlex.split(cmd['command']);assert len(q)==3 and q[0]=='/bin/zsh' and q[1]=='-lc';a=shlex.split(q[2]);assert a[0] in ('cat','/bin/cat') and a[1:] and set(a[1:])<=wanted and cmd['exitCode']==0;actual.update(a[1:]);out.append(str(cmd.get('aggregatedOutput','')))
  expected={packs[n]['supportMarker'] for n in methods_set};assert actual==wanted and set(d['structuredOutput']['method_evidence'])==expected and all(any(marker in v for v in out) for marker in expected);strict=True;seenMethods|=methods_set;which=O.A if label.startswith('bench-A') else O.B;quality=O.score(which,d['structuredOutput']);
  assert quality['implementation']['passed']==quality['implementation']['total'];assert len(quality['generatedTests']['killed'])==quality['generatedTests']['mutantTotal']
 else:assert label=='bench-B-none' and d['terminal']=='unknown' and not any(x['params']['turn']['status']=='completed' for x in term)
 observed={'label':label,'operation':d['operationId'],'thread':d['threadId'],'turn':d['turnId'],'originalStatus':d['terminal'],'strictExposureCompleted':strict,'actualMethods':sorted(methods_set),'cleanup':cleanup['cleanupVerified'],'elapsedSeconds':d['elapsedSeconds'],'usage':d.get('turnTokenDelta',{}),'score':{'hidden':quality['implementation']['passed'],'total':quality['implementation']['total'],'tests':quality['generatedTests']['valid'],'mutants':len(quality['generatedTests']['killed']),'mutantTotal':quality['generatedTests']['mutantTotal']} if quality else None};natives.append(observed)
# Re-evaluate actual CLI stream tool_use/tool_result and terminal from the sanitized raw evidence, no model self-report as receipt.
for p in sorted((E/'claude').rglob('result.json')):
 d=json.loads(p.read_text());start=json.loads((p.parent/'issued.json').read_text());assert d['operationId']==start['operationId'] and d['operationId'] not in operations;operations.add(d['operationId']);raw=json.loads((p.parent/'native-redacted.json').read_text());init=next(x for x in raw if x.get('type')=='system' and x.get('subtype')=='init');ends=[x for x in raw if x.get('type')=='result'];assert len(ends)==1;end=ends[0];assert init['session_id']==d['sessionId']==end['session_id'];assert init.get('model')==d['modelRequested'];assert d['cleanupVerified'];pre=json.loads((p.parent.parent/'preflight.json').read_text());selected=[pre['methods'][n] for n in d['selectedMethods']];allowed_names={x['name'] for x in selected};allowed_paths={x['support']:x['marker'] for x in selected};calls={};rets={}
 for x in raw:
  m=x.get('message',{})
  for c in m.get('content',[]) if isinstance(m,dict) and isinstance(m.get('content'),list) else []:
   if not isinstance(c,dict):continue
   if c.get('type')=='tool_use':calls[c.get('id')]=c
   if c.get('type')=='tool_result':rets[c.get('tool_use_id')]=c
 skill_ok=set();support_ok=set();denied=[];extra=[]
 for k,c in calls.items():
  r=rets.get(k);inp=c.get('input',{});method=c.get('name');ok=bool(r and not r.get('is_error'))
  if method=='Skill' and inp.get('skill') in allowed_names and ok:skill_ok.add(inp['skill'])
  elif method=='Read' and inp.get('file_path') in allowed_paths:
   if ok and allowed_paths[inp['file_path']] in json.dumps(r,ensure_ascii=False):support_ok.add(inp['file_path'])
   else:denied.append({'file':inp['file_path'],'restrictedOutsideCwd':bool(r and 'outside ' in str(r.get('content')) and '--restricted' in str(r.get('content')))})
  else:extra.append({'name':method,'input':inp})
 completed=end.get('subtype')=='success' and not end.get('is_error') and d['exit']==0;strict=bool(completed and skill_ok==allowed_names and support_ok==set(allowed_paths) and not denied and not extra and set((d.get('struct') or {}).get('method_evidence',[]))==set(allowed_paths.values()));assert completed==(d['terminal']=='completed');assert strict==bool(d.get('strictMethodConsumption'))
 if strict:seenMethods|=set(d['selectedMethods'])
 provider_rows.append({'path':p.relative_to(E).as_posix(),'operation':d['operationId'],'session':d['sessionId'],'terminal':d['terminal'],'nativeSubtype':end.get('subtype'),'strict':strict,'actualMethods':d['selectedMethods'],'skillMainCompleted':len(skill_ok),'supportCompleted':len(support_ok),'deniedSupport':denied,'cleanup':d['cleanupVerified'],'elapsedSeconds':d['elapsedSeconds'],'usage':d['usage'],'reportedTotalTokens':d.get('reportedTotalTokens'),'nativeCostEstimateUSD':d.get('nativeCostEstimateUSD')})
# Reconcile the compatible-but-extra fields for one compact method probe without changing original strict red.
cond=json.loads((E/'remaining-methods/summary.json').read_text());plan=json.loads((E/'remaining-methods/plan.json').read_text());conditionRows=[]
for row,case in zip(cond['results'],plan['cases']):
 assert row['id']==case['id'];fields=case['expected'];semantic=all(row['actual'].get(k)==v for k,v in fields.items());extra={k:v for k,v in row['actual'].items() if k not in fields};semantic=semantic and (not extra or (row['id']=='interaction' and extra=={'synthetic':True,'external_action':'none'}));conditionRows.append({'id':row['id'],'strictOriginal':row['businessPass'],'semanticRequiredFields':semantic,'additionalFields':extra,'analysis':'extra synthetic/no action explicit in original prompt, not business mismatch; preserve schema red' if extra else 'exact'})
# Verify artifact hashes and real original doc + software review ledgers on disk reopen, plus research final separate receipt.
flow={}
for p in sorted((E/'flows').glob('*/summary.json')):
 d=json.loads(p.read_text());ledger=json.loads((p.parent/'ledger-reopened.json').read_text());assert ledger['integrity']=='ok';
 for a in d['artifacts']:
  raw=(p.parent/a['file']).read_bytes().removesuffix(b'\n');assert H(raw)==a['sha256']
 flow[p.parent.name]={'status':d['status'],'turns':len(d['turns']),'strict':sum(x.get('strictMethodConsumption',False) for x in d['turns']),'checksPassed':sum(x['pass'] for x in d['checks']),'checksTotal':len(d['checks']),'ledgerCounts':ledger['counts'],'delivery':d.get('delivery'),'error':d.get('error')}
# Check distinct reviewer/author native sessions and same role's native resume for the two review loops.
for w,pre,post in [('doc','flow-doc-author','flow-doc-reviewer'),('software-resume','flow-software-resume-developer','flow-software-resume-reviewer')]:
 da=[json.loads(p.read_text()) for p in (E/'claude'/pre).rglob('result.json')];db=[json.loads(p.read_text()) for p in (E/'claude'/post).rglob('result.json')];assert len(da)==len(db)==2 and len({x['sessionId'] for x in da})==len({x['sessionId'] for x in db})==1 and da[0]['sessionId']!=db[0]['sessionId'];flow[w]['sameNativeRoleResumeAndIndependentReviewer']=True
assert seenMethods==methods,sorted(methods-seenMethods)
summary={'scope':'D15 root offline audit actual raw receipts and artifact hashes; memory/stability independent archived results not double-counted','codex':{'attempts':len(natives),'completed':sum(x['originalStatus']=='completed' for x in natives),'strictExposureCompleted':sum(x['strictExposureCompleted'] for x in natives),'reportedTokensCompleted':sum(x['usage'].get('totalTokens',0) for x in natives if x['originalStatus']=='completed'),'rows':natives},'claude':{'attempts':len(provider_rows),'completed':sum(x['terminal']=='completed' for x in provider_rows),'strictExposureCompleted':sum(x['strict'] for x in provider_rows),'distinctSessions':len({x['session'] for x in provider_rows}),'terminalStatuses':dict(Counter(x['nativeSubtype'] for x in provider_rows)),'reportedTokensSumPresent':sum(x['reportedTotalTokens'] or 0 for x in provider_rows),'CLIPriceEstimateSumUSD':round(sum(x['nativeCostEstimateUSD'] or 0 for x in provider_rows),6),'rows':provider_rows},'curatedCompleteExposureMethods':sorted(seenMethods),'completeExposureCount':len(seenMethods),'conditionalSemanticReconciliation':conditionRows,'flow':flow,'notes':['The original blocked direct-dependency plans retain strict red; offline reachability and new downstream turns verified.','Original doc main+support strict red remains; independent scoped doc corrected placement verified.','No model vendor billing proof; CLI budget failure does not prove underlying model quality.','Formal product passed 0.']};(E/'verified-root-aggregate.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n');print(json.dumps({k:v for k,v in summary.items() if k in ('completeExposureCount','conditionalSemanticReconciliation')},ensure_ascii=False));print('counts',summary['codex']['attempts'],summary['codex']['completed'],summary['claude']['attempts'],summary['claude']['completed'],summary['claude']['strictExposureCompleted'])
