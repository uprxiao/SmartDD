#!/usr/bin/env python3
'''Offline exact already-issued Codex unknown reconciliation from its isolated native rollout. Never sends model requests.'''
import json,pathlib,hashlib
R=pathlib.Path('/tmp/d15-root'); e=R/'evidence'; old=e/'native/bench-B-none/turn1/result.json';d=json.loads(old.read_text());assert d['terminal']=='unknown';home=R/'runtime/bench-B-none/home/codex';files=list(home.rglob('rollout-*.jsonl'));match=[p for p in files if d['threadId'] in p.name];assert len(match)==1;p=match[0];events=[];counts=[]
for line in p.read_text().splitlines():
 try:j=json.loads(line)
 except:continue
 q=j.get('payload',{}); t=q.get('type') if isinstance(q,dict) else None
 if t in ('task_started','turn_aborted','turn_completed','task_complete') and q.get('turn_id')==d['turnId']:events.append({'timestamp':j.get('timestamp'),'event':{k:q.get(k) for k in ('type','turn_id','root_turn_id','reason','started_at','completed_at','duration_ms') if k in q}})
 if t=='token_count':counts.append({'timestamp':j.get('timestamp'),'availableFields':[k for k in q if k not in ('type',)],'hasUsageInfo':q.get('info') is not None})
assert any(x['event']['type']=='turn_aborted' for x in events) and not any(x['event']['type'] in ('turn_completed','task_complete') for x in events)
obj={'originalRPCStatus':d['terminal'],'threadId':d['threadId'],'turnId':d['turnId'],'originalResultSHA256':hashlib.sha256(old.read_bytes()).hexdigest(),'isolatedRolloutSHA256':hashlib.sha256(p.read_bytes()).hexdigest(),'extractedExactEvents':events,'nativeUsageEventObservations':counts,'offlineConclusion':'Exact local native turn interrupted after 100.005s bound, no completed outcome. Original RPC captured unknown retained and not scored; provider-side receipt/cost not independently known. No reissue.'};(e/'bench-B-none-offline-reconciliation.json').write_text(json.dumps(obj,indent=2)+'\n');print(obj['offlineConclusion'])
