from hashlib import sha256
from pathlib import Path
import json
r=Path('/private/tmp/willyou-release-owner-ready.2f0ogmkl')
source=Path('/private/tmp/willyou-verified-release-plan.yw7hdwh0/owner-a75.mjs')
assert r.resolve()==r and source.resolve()==source
content=source.read_bytes()
assert sha256(content).hexdigest()==json.loads((r/'static-inputs.json').read_text())['privateTemplateOwnerSHA256']
s=content.decode()
def cut(a,b):
    return s[s.index(a):s.index(b,s.index(a))]
layout=cut('const pieces={','const hex=')
layout=layout.replace(".filter(node=>node.closest('label')?.querySelector(':scope > span')?.textContent===label)",".filter(node=>label===undefined||node.closest('label')?.querySelector(':scope > span')?.textContent===label)")
clicks=cut('async function guard(){','async function qualifyInCurrentApp(){')
launch=cut('async function launch(){','function dbRead(query){')
launch=launch.replace('ui316-','i324-')
exported=layout+clicks+launch
(r/'owner-inherited.inc').write_text(exported)
