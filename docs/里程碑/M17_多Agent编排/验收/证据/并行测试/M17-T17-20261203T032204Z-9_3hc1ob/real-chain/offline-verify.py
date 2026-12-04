#!/usr/bin/env python3
"""Portable archive verification. No network, no model, no process mutation."""
import json,hashlib
from pathlib import Path
E=Path(__file__).resolve().parent; A=E/'attempt-001'; load=lambda p:json.loads(p.read_text()); sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
r=load(E/'result.json'); original=load(A/'result.json')
assert sha(A/'result.json')==r['matchedComparison']['originalSummarySHA256']
assert all(v for k,v in r['composition'].items() if k in ('primaryMarkerMatches','companionMarkerMatches','exactNamesAndPaths'))
for ref in r['frozenRefs']:
 p=E/'artifact'/(ref['name']+'.json');assert sha(p)==ref['sha256'] and p.stat().st_size==ref['bytes']
b=load(E/'skill-bindings.json')
for m in b['mounts']:assert sha(E/m['mountedRelativePath'])==m['sha256']
for f in b['sourceFiles']:assert sha(E/f['archiveRelativePath'])==f['sha256']
assert sha(E/'source/LICENSE')==b['license']['sha256']
for role,stage in original['stages'].items():
 rpc=load(A/(role+'-rpc-redacted.json'))
 turns=[x['message'] for x in rpc if x['direction']=='in' and x['message'].get('method')=='turn/completed' and x['message']['params']['threadId']==stage['thread']['id'] and x['message']['params']['turn']['id']==stage['turnId']]
 assert len(turns)==1 and turns[0]['params']['turn']['status']=='completed'
 receipt=load(A/(role+'-cleanup.json'))
 assert receipt['cleanupVerified'] and receipt['exit']==0 and receipt['groupAfter']['state']=='stopped' and not receipt['groupAfter']['processes']
 assert stage['thread']['effort']==stage['effort']
 if role in ('paired-clarify','single-clarify'):
  for m in b['mounts']:
   marker=(E/m['mountedRelativePath']).read_text().strip().split('Marker: ')[-1]
   assert marker not in (A/(role+'-prompt.txt')).read_text()
 if role=='single-clarify':
  read=[i for i in stage['items'] if i.get('type')=='commandExecution']; assert len(read)==1 and read[0]['exitCode']==0
  meta=stage['skillMount']['list']['result']['data']; paths=[x['path'] for d in meta for x in d.get('skills',[]) if x['name']=='m17-clarify-primary' and x.get('enabled',True)]
  assert len(paths)==1 and read[0]['commandActions'][0]['path']==paths[0] and read[0]['aggregatedOutput']==(E/'skills/m17-clarify-primary/SKILL.md').read_text()
assert all(r['hostGates']['preSpec'].values()) and all(r['hostGates']['specDag'].values())
assert r['redTest']['exit']==1 and r['greenTest']['exit']==0
assert r['redTest']['frozenTestSHA256']==r['greenTest']['frozenTestSHA256']==sha(E/'fixture/test_discount.py')
assert r['redTest']['sourceSHA256']==sha(E/'fixture/discount-base.py') and r['greenTest']['sourceSHA256']==sha(E/'fixture/discount-tested.py')
assert r['review']['verdict']['commit']==load(E/'artifact/test-evidence.json')['commit'] and r['review']['verdict']['specHash']==sha(E/'artifact/spec.json') and r['review']['exactCurrentCommitAndSpec']
assert load(A/'main-before.json')==load(A/'main-after.json')
assert r['matchedComparison']['pairedScore']==8 and r['matchedComparison']['singleScore']==6 and r['matchedComparison']['nativePromptsAdded']==0
assert len(load(E/'actual-owned-exits.json'))==5 and all(x['stopped'] for x in load(E/'actual-owned-exits.json'))
print('PASS: archived receipts, exact roles/turns, all frozen refs, actual host test source/test hashes, independent review, comparator red preserved, own native group exits (recorded observations). No new native calls.')
