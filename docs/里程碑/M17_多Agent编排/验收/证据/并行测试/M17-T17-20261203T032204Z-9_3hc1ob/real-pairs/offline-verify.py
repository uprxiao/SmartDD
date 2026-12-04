#!/usr/bin/env python3
"""Pure archived receipt/hash verification; no model calls or network."""
import json,hashlib
from pathlib import Path
E=Path(__file__).resolve().parent;A=E/'attempt-001';load=lambda p:json.loads(p.read_text());sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
r=load(A/'result.json');bindings=load(E/'skill-bindings.json')['bindings'];names={b['name']:b for b in bindings}
for b in bindings:
 assert sha(E/b['path'])==b['sha256']
 if b['sourceSHA256']:assert sha(E/'source'/(b['source']+'.SKILL.md'))==b['sourceSHA256']
for role,pair in r.get('pairWitnesses',{}).items():
 s=r['stages'][role];rpc=load(A/(role+'-rpc-redacted.json'));t=s['thread']['id'];u=s['turnId']
 rec=[z['message'] for z in rpc if z['direction']=='in' and z['message'].get('method')=='turn/completed' and z['message']['params']['threadId']==t and z['message']['params']['turn']['id']==u]
 assert len(rec)==1 and rec[0]['params']['turn']['status']=='completed'
 final=[z['message']['params']['item'] for z in rpc if z['direction']=='in' and z['message'].get('method')=='item/completed' and z['message']['params'].get('threadId')==t and z['message']['params'].get('turnId')==u and z['message']['params']['item'].get('phase')=='final_answer']
 assert len(final)==1 and json.loads(final[0]['text'])==pair['output']
 assert len(pair['names'])==2 and pair['bothDistinctMarkersMatched'] and pair['exactNamesAndPaths']
 for n in pair['names']:
  marker=(E/names[n]['path']).read_text().strip().split('Marker: ')[-1]
  assert pair['output']['markerMap'][n]==marker and marker not in (A/(role+'-prompt.txt')).read_text()
  assert s['skillMount']['hashes'][n]==sha(E/names[n]['path'])
 assert load(A/(role+'-cleanup.json'))['cleanupVerified']
 if role=='implement-tdd': assert s['thread']['policy']['type']=='workspaceWrite'
 else:assert s['thread']['policy']['type']=='readOnly'
assert r['mainPreserved'] and load(A/'main-before.json')==load(A/'main-after.json')
for k in ('implementTdd','reviewBoundary','architectBoundary','proveHostRunner'):
 if r.get(k,{}).get('status')=='candidate_passed':
  if k=='implementTdd':
   v=r[k];assert v['redTest']['exit']==1 and v['greenTest']['exit']==0
   assert sha(E/'fixture/test_parcel.py')==v['redTest']['testSHA256']==v['greenTest']['testSHA256']
   assert sha(E/'fixture/parcel-base.py')==v['redTest']['sourceSHA256'] and sha(E/'fixture/parcel-tested.py')==v['greenTest']['sourceSHA256']
   assert sha(E/'artifact/parcel-green.json')==v['greenRef']['sha256']
  elif k=='reviewBoundary':
   v=r[k]['output'];assert v['specHash']==sha(E/'artifact/parcel-spec.json') and v['commit']==load(E/'artifact/parcel-red.json')['commit'] and v['spec']['actualAt4']==880 and v['spec']['expectedAt4']==720
  elif k=='architectBoundary':
   v=r[k]['output'];assert len(v['candidates'])>=2 and v['selectedId'] in {x['id'] for x in v['candidates']}
  elif k=='proveHostRunner':
   v=r[k]['output'];assert {x['id']:x['decision'] for x in v['decisions']}=={'exact':'PASS','old':'REJECT','unknown':'REJECT'}
print('PASS: exact archived role receipts, mounted source/marker binding, terminal outputs and observed host tests; no actual model replay.')
