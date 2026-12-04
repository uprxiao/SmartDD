#!/usr/bin/env python3
"""Offline evidence validation; no model call, no external requests, no filesystem mutation."""
from pathlib import Path
import hashlib,json,sys
r=Path(__file__).resolve().parent
j=json.loads((r/'evidence/result.json').read_text())
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
manifest=r/'group-manifest.json'
if manifest.exists():
 m=json.loads(manifest.read_text())
 for f in m['files']:
  p=r/f['path'];assert p.is_file() and sha(p)==f['sha256'] and p.stat().st_size==f['bytes'],f['path']
 assert {f['path'] for f in m['files']}=={str(p.relative_to(r)) for p in r.rglob('*') if p.is_file() and p.name!='group-manifest.json'}
# Independent raw recheck exact inputs and each frozen output.
for f in j['flows'].values():
 for ref in f['refs'].values():
  p=r/'artifact'/(ref['run']+'-'+ref['id']+'.json')
  assert p.is_file() and sha(p)==ref['sha256'] and p.stat().st_size==ref['bytes'],ref['id']
 for s in f['nativeStages']:
  native=json.loads((r/'evidence'/s['summary']).read_text())
  assert native.get('thread',{}).get('id')==s['threadId'] and native.get('turnId')==s['turnId'] and native['status']==s['status']
  if native['status']=='completed':
   assert native['thread']['policy']['type']=='readOnly' and native['thread']['policy']['networkAccess'] is False and native['thread']['approvalPolicy']=='never'
   assert native['terminalStatus']=='completed' and native['usage'] and native['process']['cleanupVerified']
   assert not native['unexpectedTools'] and native['skillMount']['exactNamesAndPaths']
   for n,h in native['skillMount']['hashes'].items():assert sha(r/'skills'/n/'SKILL.md')==h
   # Verify candidate acceptance from exact model terminal and objective artifact evidence, not its self-report alone.
   ref=f['refs'].get(s['node'])
   if ref:
    p=r/'artifact'/(ref['run']+'-'+ref['id']+'.json');art=json.loads(p.read_text())
    for n in native['skillNames']:
     marker=(r/'skills'/n/'SKILL.md').read_text().strip().split('Marker: ')[-1]
     assert art['markers'][n]==marker and marker not in (r/'evidence'/(native['label']+'-prompt.txt')).read_text()
if j['status']=='observed-candidate-complete':
 assert len(j['flows'])==2 and j['formalPassed']==0 and not j['strictPairVerified']
 assert j['modelPromptsIssued']==5 and j['cleanupVerified'] and j['runtimeRemoved']
 assert all(i['passed'] for i in j['checks'])
 assert j['flows']['run-notice-1']['status']=='passed' and j['flows']['run-quality-1']['status']=='rejected'
 a=j['flows']['run-notice-1'];b=j['flows']['run-quality-1']
 assert a['engineScriptSHA']==b['engineScriptSHA']==sha(r/'run.py')
 assert a['configHash']!=b['configHash']
 refs=[x for f in j['flows'].values() for x in f['nativeStages']]
 assert len({s['threadId'] for s in refs})==len({s['turnId'] for s in refs})==5
 # Actual document and both business mismatches independently rechecked against frozen facts.
 draft=json.loads((r/'artifact/run-notice-1-draft.json').read_text())
 source=json.loads((r/'artifact/run-notice-1-facts.json').read_text())['records']
 assert draft['facts']=={k:v for x in source for k,v in x['facts'].items()}
 assert draft['sourceIds']==[x['sourceId'] for x in source]
 dr=json.loads((r/'artifact/run-notice-1-review.json').read_text())
 assert dr['artifactSha']==sha(r/'artifact/run-notice-1-draft.json') and dr['verdict']=='PASS'
 plan=json.loads((r/'artifact/run-quality-1-plan.json').read_text())['tickets']
 assert plan==json.loads((r/'artifact/run-quality-1-allowedAxes.json').read_text())['tickets']
 group=json.loads((r/'artifact/run-quality-1-reviews.json').read_text())
 assert group['verdict']=='FAIL' and [x['ticketId'] for x in group['tickets']]==['count','date']
 record=json.loads((r/'artifact/run-quality-1-record.json').read_text());rules=json.loads((r/'artifact/run-quality-1-policy.json').read_text())
 for t,field,rule in [('count','publicSeats','publicSeats'),('date','registrationCloses','sourceRegistrationCloses')]:
  review=json.loads((r/f'artifact/run-quality-1-reviews-{t}.json').read_text())
  assert review['artifactSha']==sha(r/'artifact/run-quality-1-record.json') and review['verdict']=='FAIL' and review['finding']=={'field':field,'expected':rules[rule],'actual':record[field]}
 assert j['nativePolicyProbe']['passed']
cleanup=json.loads((r/'cleanup.json').read_text())
assert cleanup['groupsVerified']==j['cleanupVerified'] and cleanup['runtimeRemoved']==j['runtimeRemoved'] and cleanup['allEvidenceKeyValueScan']
assert not (r/'runtime').exists() if j['runtimeRemoved'] else True
print(json.dumps({'offlineRecheck':True,'status':j['status'],'nativePrompts':j['modelPromptsIssued'],'checks':len(j['checks']),'failedChecks':[i['id'] for i in j['checks'] if not i['passed']],'formalPassed':0,'strictPairVerified':False,'cleanupVerified':j['cleanupVerified']},ensure_ascii=False))
