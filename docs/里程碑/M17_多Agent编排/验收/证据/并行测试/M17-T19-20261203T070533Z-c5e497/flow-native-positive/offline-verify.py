#!/usr/bin/env python3
"""Offline raw-receipt and append-only candidate version recheck; no native action."""
from pathlib import Path
import hashlib,json
r=Path(__file__).resolve().parent
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
canon=lambda x:(json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n').encode()
j=json.loads((r/'evidence/result.json').read_text())
source=r/'source/prior-negative'
for f in json.loads((r/'source/prior-negative-sha.json').read_text()):
 assert sha(source/f['name'])==f['sha256']
oldManifest=json.loads((source/'group-manifest.json').read_text())
oldManifestByName={f['path']:f for f in oldManifest['files']}
for f in json.loads((r/'source/prior-negative-sha.json').read_text()):
 oldName=Path(f['origin'])
 # Old original manifest excludes itself; every copied receipt/fixture/artifact matches its prior frozen group entry.
 if oldName.name=='group-manifest.json':continue
 relative=str(oldName.relative_to(oldName.parents[1] if oldName.parent.name in ('evidence','fixture','artifact') else oldName.parent))
 assert relative in oldManifestByName and oldManifestByName[relative]['sha256']==f['sha256'],relative
d=json.loads((r/'fixture/original-workflow-config.json').read_text())
original=json.loads((source/'result.json').read_text());run=d['runId'];prior=original['flows'][run]
assert (r/'fixture/original-workflow-config.json').read_bytes()==(source/'quality.json').read_bytes()
assert hashlib.sha256(canon(d)).hexdigest()==j['unchangedCanonicalConfigHash']==prior['configHash']
assert j['unchangedConfigSHA256']==sha(source/'quality.json') and prior['status']=='rejected'
assert original['modelPromptsIssued']==5 and original['formalPassed']==0
manifest=r/'group-manifest.json'
if manifest.exists():
 m=json.loads(manifest.read_text());assert {f['path'] for f in m['files']}=={str(p.relative_to(r)) for p in r.rglob('*') if p.is_file() and p!=manifest}
 for f in m['files']:
  p=r/f['path'];assert sha(p)==f['sha256'] and p.stat().st_size==f['bytes'],f['path']
for ref in j.get('newRefs',{}).values():
 p=r/'artifact'/ref['file'];assert ref['version']==2 and ref['run']==run and sha(p)==ref['sha256'] and p.stat().st_size==ref['bytes'],ref['id']
if j['status']=='observed-positive-candidate-complete':
 assert len(j['reviewStages'])==2 and all(c['passed'] for c in j['checks'])
 refs=j['newRefs'];policy=json.loads((source/(run+'-policy.json')).read_text());old_record=json.loads((source/(run+'-record.json')).read_text())
 current=json.loads((r/'artifact'/refs['record']['file']).read_text())
 fields=json.loads((r/'fixture/oracle.json').read_text())['fieldsByTicket']
 assert refs['record']['priorVersionRef']['sha256']==prior['refs']['record']['sha256']
 assert refs['record']['sha256']!=prior['refs']['record']['sha256']
 assert j['samePlanRef']['sha256']==prior['refs']['plan']['sha256']
 for key,val in old_record.items():
  if key not in {x['recordField'] for x in fields.values()}:assert current[key]==val
 for s in j['reviewStages']:
  t=s['ticketId'];field=fields[t]['recordField'];expected=policy[fields[t]['policyField']]
  review=json.loads((r/'artifact'/refs['reviews-'+t]['file']).read_text())
  old_review=json.loads((source/(run+'-reviews-'+t+'.json')).read_text())
  actual=json.loads((r/'evidence'/s['summary']).read_text())
  assert actual['thread']['id']==s['threadId'] and actual['turnId']==s['turnId'] and actual['status']=='completed'
  assert actual['terminalStatus']=='completed' and actual['usage'] and actual['process']['cleanupVerified']
  assert actual['thread']['policy']['type']=='readOnly' and actual['thread']['policy']['networkAccess'] is False and actual['thread']['approvalPolicy']=='never'
  assert actual['skillMount']['exactNamesAndPaths'] and not actual['unexpectedTools']
  assert current[field]==expected and old_record[field]!=expected
  assert review['finding']=={'field':field,'expected':expected,'actual':current[field]} and review['verdict']=='PASS' and review['artifactSha']==refs['record']['sha256']
  assert old_review['verdict']=='FAIL' and old_review['artifactSha']==prior['refs']['record']['sha256'] and old_review['artifactSha']!=review['artifactSha']
  for n in actual['skillNames']:
   p=r/'skills'/n/'SKILL.md';marker=p.read_text().strip().split('Marker: ')[-1]
   assert sha(p)==actual['skillMount']['hashes'][n] and marker not in (r/'evidence'/(actual['label']+'-prompt.txt')).read_text() and review['markers'][n]==marker
 assert json.loads((r/'artifact'/refs['gate']['file']).read_text())['status']=='passed'
 assert json.loads((source/(run+'-gate.json')).read_text())['status']=='rejected'
 assert len({s['threadId'] for s in j['reviewStages']})==2
 assert not {s['threadId'] for s in j['reviewStages']}&{s['threadId'] for s in prior['nativeStages']}
 assert j['modelPromptsIssued'] in (2,3) and j['formalPassed']==0
rw=j.get('readonlyModelWrite')
if rw:
 assert rw['process']['cleanupVerified']
 if rw['status']=='observed-native-write-denial':
  assert rw['actualDeniedFileChangeItems'] and rw['beforeSHA']==rw['afterSHA']==rw['finalSHA']
cleanup=json.loads((r/'cleanup.json').read_text())
assert cleanup['groupsVerified']==j['cleanupVerified'] and cleanup['runtimeRemoved']==j['runtimeRemoved'] and cleanup['allEvidenceKeyValueScan']
if j['runtimeRemoved']:assert not (r/'runtime').exists()
print(json.dumps({'offlineRecheck':True,'status':j['status'],'nativePrompts':j['modelPromptsIssued'],'checks':len(j['checks']),'failedChecks':[x['id'] for x in j['checks'] if not x['passed']],'modelReadonlyStatus':rw.get('status') if rw else None,'groupsVerified':j['cleanupVerified'],'formalPassed':0},ensure_ascii=False))
