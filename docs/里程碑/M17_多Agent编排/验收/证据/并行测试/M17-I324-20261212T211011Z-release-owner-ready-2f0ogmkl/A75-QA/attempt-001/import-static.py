from pathlib import Path
from hashlib import sha256
import json
root=Path('/private/tmp/willyou-release-owner-ready.2f0ogmkl')
prev=Path('/private/tmp/willyou-independent-release-qa.muw944x6')
reference=Path('/private/tmp/willyou-verified-release-plan.yw7hdwh0')
assert root.resolve()==root and prev.resolve()==prev and reference.resolve()==reference
def hash(p): return sha256(p.read_bytes()).hexdigest()
assert hash(prev/'manifest.json')=='43c14ed44c20a3d9cf4adbea7bc1d754b45c7ce07b73b76f1ff973a9f86d533e'
manifest=json.loads((prev/'manifest.json').read_text())
files=['run-materials.mjs','ui-preparation.mjs','guarded-owner-adapter.mjs','scenario.mjs','scenario-i303.mjs','observe-release.mjs','automatic-review-i290.mjs']
for name in files:
    old=prev/name
    assert old.resolve()==old and hash(old)==manifest[name]['sha256']
    data=old.read_bytes()
    if name=='run-materials.mjs':
        before=str(prev).encode()
        assert data.count(before)==1
        data=data.replace(before,str(root).encode())
    with (root/name).open('xb') as f: f.write(data)
seeds=root/'fixture-source'
seeds.mkdir(mode=0o700)
for name in ('author-check.mjs','counter.mjs','qa-final.mjs','spec.md'):
    entry='a045-f4-project-preflight/'+name
    p=prev/entry
    assert p.resolve()==p and hash(p)==manifest[entry]['sha256']
    (seeds/name).write_bytes(p.read_bytes())
base=reference/'owner-a75.mjs'
assert base.resolve()==base
geometry=Path('/private/tmp/willyou-a73-shared-path.l6ymtr50/geometry.mjs')
assert geometry.resolve()==geometry
with (root/'geometry.mjs').open('xb') as f: f.write(geometry.read_bytes())
(root/'static-inputs.json').write_text(json.dumps({'original':{name:manifest[name]['sha256'] for name in files},'privateTemplateOwnerSHA256':hash(base),'I290GeometrySHA256':hash(geometry)},indent=2)+'\n')
