#!/usr/bin/env python3
"""Offline-only aggregation correction after finalizer KeyError; never starts a process or model."""
from pathlib import Path
from datetime import datetime,timezone
import hashlib,json,os
r=Path(__file__).resolve().parent
orig=r/'evidence/original-result-before-finalize.json'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
j=json.loads(orig.read_text())
assert j['status']=='running' and j['modelPromptsIssued']==5 and not (r/'runtime').exists()
assert set(x['id'] for x in j['checks'])=={'NATIVE-RO','SCOPE-REJECT','STRICT-CONFIG-BLOCK','FLOW-1-PASS','HANDOFF-NEGATIVE','FLOW-2-EXPECTED-REJECT','SESSION-INDEPENDENCE'}
assert all(x['passed'] for x in j['checks'])
assert j['flows']['run-notice-1']['status']=='passed' and j['flows']['run-quality-1']['status']=='rejected'
assert len(j['allNativeProcesses'])==6 and all(x['cleanupVerified'] and x['groupAfter']['state']=='stopped' and not x['groupAfter']['processes'] for x in j['allNativeProcesses'])
stages=[s for v in j['flows'].values() for s in v['nativeStages']]
assert len(stages)==5 and len({s['threadId'] for s in stages})==5 and len({s['turnId'] for s in stages})==5
for s in stages:
 native=json.loads((r/'evidence'/s['summary']).read_text())
 assert native['status']=='completed' and native['terminalStatus']=='completed' and native['usage'] and native['process']['cleanupVerified']
 assert native['thread']['id']==s['threadId'] and native['turnId']==s['turnId']
for f in j['flows'].values():
 for ref in f['refs'].values():
  p=r/'artifact'/(ref['run']+'-'+ref['id']+'.json')
  assert p.is_file() and sha(p)==ref['sha256']
j['status']='observed-candidate-complete'
j['cleanupVerified']=True
j['runtimeRemoved']=True
j['limitations']=j['limits']+['Synthetic project contents and synthetic confirmation; real model outputs and actual native policies only.','Data-driven research harness, not real M17 durable workflow or product Registry; actual installed native skills/list verified with local fixture Skills.','Dynamic group executes sequentially; not concurrency-capacity or persistent production claim.','Provider actual effective effort/billing and strict model authority remain unverified.','Actual local command/exec denied write, not real model-generated permission action.','No daily data, credentials files, external repositories, model retries, production changes or external business action.','Original execution process exit 1 due to final aggregation KeyError after all native handles stopped and runtime removed; independently checked already-recorded terminal receipts/bytes and reconstructed aggregation with no model calls.']
j['finalization']={'originalExitCode':1,'originalError':'KeyError: limitations','originalResultSHA256':sha(orig),'originalScriptSHA256':sha(r/'run.py'),'finalizedOfflineAt':datetime.now(timezone.utc).isoformat(),'addedNativePrompts':0,'scope':'read only original completed receipts, restore intended post-cleanup result metadata; not a live rerun'}
(r/'evidence/result.json').write_text(json.dumps(j,ensure_ascii=False,indent=2)+'\n')
key=os.environ.get('RJMODEL_API_KEY','')
assert key,'original approved env key required for presence scan'
leaks=[]
for f in r.rglob('*'):
 if f.is_file() and f.name!='helper' and key.encode() in f.read_bytes():
  leaks.append(str(f.relative_to(r)))
assert not leaks
(r/'cleanup.json').write_text(json.dumps({'actualSpawnedGroupReceipts':j['allNativeProcesses'],'groupsVerified':True,'runtimeRemoved':True,'strictModeClaimed':False,'modelPromptsIssued':5,'allEvidenceKeyValueScan':True,'detectedPaths':[],'originalRunnerExitCode':1,'offlineFinalizerAddedNativePrompts':0},ensure_ascii=False,indent=2)+'\n')
print('offline aggregate validated: original runner failed only in finalizer; 5 native terminal receipts, 6 stopped exact-owned groups, all 7 observations true, zero additional model operation')
