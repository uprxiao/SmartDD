#!/usr/bin/env python3
"""Offline evidence audit only (no model or runtime launched)."""
import json, hashlib, re, sys
from pathlib import Path
root=Path(__file__).resolve().parent
def j(p):return json.loads(p.read_text())
first=j(root/'live-001/result.json');second=j(root/'live-002/result.json')
assert first['formalPassed']==second['formalPassed']==0
assert first['completed']==13 and first['failed']==1
assert {x['id'] for x in first['checks'] if x['status']=='failed'}=={'BOT-DRAFT'}
assert second['completed']==3 and second['failed']==0
draft1=j(root/'live-001/draft-receipt.json')['output'];draft2=j(root/'live-002/draft-receipt.json')['output']
assert draft1['scope']!='synthetic-docs' and draft2['scope']=='synthetic-docs'
assert draft1['needsConfirmation'] and draft2['needsConfirmation'] and not draft1['triggerEnabled'] and not draft2['triggerEnabled']
results=[]
for name in ['live-001','live-002']:
 d=root/name;facts=j(d/'host-db-facts.json');fixtures=j(d/'fixture.json')
 tags={x['label']:x['fixtureTags'] for x in fixtures}
 for x in fixtures:
  for n,h in x['hashes'].items():assert hashlib.sha256((d/'fixtures'/x['label']/n).read_bytes()).hexdigest()==h
 # Actual M14 ledger and observed native completion frames join on exact turn id.
 native=[];reads=[];usages=0
 for p in sorted(d.glob('*native-frames.json')):
  frames=j(p)
  label=p.name.removesuffix('-native-frames.json')
  for f in frames:
   if f.get('method')=='turn/completed':
    t=f['params']['turn'];assert t['status']=='completed';native.append(t['id'])
   if f.get('method')=='thread/tokenUsage/updated':usages+=1
   if f.get('method')=='item/completed':
    item=f['params']['item']
    if item.get('type')=='commandExecution':
     cmd=item.get('command','');assert item.get('exitCode')==0
     assert 'cat ' in cmd and any(n in cmd for n in ['home/SOUL.md','home/MEMORY.md','workflows.json','packs/bot-research-route/SKILL.md']),cmd
     # No command except read-only cat of fixture contents. This is actual observed behavior, not OS-wide isolation.
     assert not re.search(r'[;&|]|>>|(?<!\.)>',cmd),cmd
     reads.append({'label':label,'command':cmd,'exit':item.get('exitCode')})
 complete=[x for x in facts['turns'] if x['status']=='completed']
 assert len(set(native))==len(native)==len(complete)
 assert set(x['native_turn_id'] for x in complete)==set(native)
 assert all(x['source_kind'] in ('system','delegation') for x in complete)
 assert j(d/'cleanup.json')['allOwnedNativeExited'] is True
 assert j(d/'reopened-db.json')['integrity']==[{'integrity_check':'ok'}]
 for p in d.glob('*-receipt.json'):
  rec=j(p)
  if not rec.get('output'):continue
  o=rec['output'];t=next(x for x in fixtures if x['botId']==o['botId'])['fixtureTags']
  assert o['identityTag']==t['soul'] and o['skillTag']==t['skill']
  prompt=(d/(p.name.removesuffix('-receipt.json')+'-prompt.txt')).read_text()
  assert not any(v in prompt for x in fixtures for v in x['fixtureTags'].values())
 assert len(native)==(8 if name=='live-001' else 1)
 results.append({'attempt':name,'modelCompletedTurns':len(native),'nativeTurnIds':native,'nativeReadOnlyCatCommands':len(reads),'commands':reads,'nativeUsageNotifications':usages,'DBCompletedTurns':len(complete),'cleanupVerified':True})
firstdb=j(root/'live-001/host-db-facts.json')
assert len([x for x in firstdb['turns'] if x['source_kind']=='delegation' and x['status']=='completed'])==1
assert len([x for x in firstdb['turns'] if x['status']=='accepted' and not x['native_turn_id']])==1
assert j(root/'live-001/bot-b-memory-receipt.json')['output']['otherBotAccessible'] is False
assert j(root/'live-001/bot-a-fresh-memory-receipt.json')['output']['memoryTag']==j(root/'live-001/fixture.json')[0]['fixtureTags']['memory']
print(json.dumps({'status':'verified','source':'existing M14 host persisted facts + actual native frame receipts','attempts':results,'firstDraft':'structured scope invalid; retained','correctiveDraft':'explicit exact approvedProject ID; actual new response valid','formalPassed':0},ensure_ascii=False,indent=2))
