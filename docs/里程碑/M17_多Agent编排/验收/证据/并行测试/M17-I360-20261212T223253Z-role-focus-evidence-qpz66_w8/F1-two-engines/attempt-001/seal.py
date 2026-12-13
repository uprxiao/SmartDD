import json
from hashlib import sha256
from pathlib import Path
root=Path(__file__).resolve().parent
def read(name):return json.loads((root/name).read_text())
def write(name,value):(root/name).write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n')
a=read('offline-a76.json')
b=read('a76-entry-controls.json')
assert a['formalCasePassed'] is False and b['blockedInputBeforeOwnerContact']==7
assert not (root/'owned-a007').exists()
write('result.json',{'round':'M17-I360-20261212T223253Z-role-focus-evidence-qpz66_w8',
  'formalNewPasses':0,'historicalInputs':read('historical-inputs.json'),
  'preferred':'M17-A007','f1SecondCurrentQualifiedProvider':False,'offlineA76':a,'entry':b,
  'branchBlock':'No attested isolated Anthropic Claude Opus Profile binding exists in the verified retained materials. Normal product enrollment and current same-App reader qualification are pending.'})
write('cleanup.json',{'actualAppStarted':False,'modelCalls':0,'networkCalls':0,'accountFilesAccessed':0,'actualDatabasesOpened':0,
   'writesOutsidePrivateRoot':0,'newOwnedProcesses':0,'isolatedUserDataCreated':False})
paths=['HANDOFF.md','audit-inputs.py','seal.py','historical-inputs.json','a76-a007-runner.mjs','qualify-a76.mjs','a007-ui.mjs',
  'a007-adapter.mjs','closed-a007.mjs','offline.mjs','offline-first.json','offline-a76.json','check-a76-entry.mjs',
  'a76-entry-controls.json','cdp-offline.json','static/geometry.mjs','static/package-binding.mjs','project-p1/README.md','project-p2/README.md','result.json','cleanup.json']
write('manifest.json',{p:sha256((root/p).read_bytes()).hexdigest() for p in paths})
