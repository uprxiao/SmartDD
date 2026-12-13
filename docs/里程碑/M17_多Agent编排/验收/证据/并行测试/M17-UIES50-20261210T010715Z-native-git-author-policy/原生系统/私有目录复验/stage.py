#!/usr/bin/env python3
from hashlib import sha256
from pathlib import Path
from shutil import copyfile
import json
import sys

root = Path(__file__).resolve().parent
source = root / 'source'
overlay = Path(sys.argv[1]).resolve()
manifest_file = Path(sys.argv[2]).resolve()
assert overlay.parent == manifest_file.parent and overlay.is_dir()
assert not (root / 'adapter-ready.json').exists()
assert not (root / 'project').exists()
base = json.loads(Path('/private/tmp/willyou-a027-production-policy.yLgfX616/adapter-ready.json').read_text())
source_files = dict(base['productionSources'])
verified_overlay = {}
def digest(path):
    return sha256(path.read_bytes()).hexdigest()

for rel, expected in source_files.items():
    assert digest(source / rel) == expected, rel
for line in manifest_file.read_text().splitlines():
    expected, rel = line.split('  ',1)
    assert rel.startswith('src/main/core/') and '..' not in Path(rel).parts
    assert digest(overlay / rel) == expected, rel
    verified_overlay[rel] = expected
for rel, expected in verified_overlay.items():
    target = source / rel
    target.parent.mkdir(parents=True,exist_ok=True)
    copyfile(overlay / rel,target)
    assert digest(target) == expected, rel
command = 'src/main/core/bots/native-git-author-command.ts'
command_bytes = (source / command).read_text()
assert 'privateWorkdir' in command_bytes and 'workdir' in command_bytes and command in verified_overlay
source_files.update(verified_overlay)
test = 'a027-production-policy.private.test.ts'
peer = 'a027-projected-policy-peer.ts'
for rel, name in [('src/main/core/agent/drivers',test),('src/main/core/applications/__tests__/fixtures',peer)]:
    copyfile(root / name,source / rel / name)
    assert digest(root / name) == digest(source / rel / name)
run_files = [test,peer,'run.sh','fixture.py','bridge.cjs','stage.py','summarize.py']
data = {'basis':base['basis'],'previousPreservedFailure':str(Path('/private/tmp/willyou-a027-production-policy.yLgfX616/manifest.json')),
        'previousOverlay':base['overlay'],'newOverlay':str(overlay),'newOverlayManifestSha256':digest(manifest_file),
        'productionSources':source_files,'changedFrozenFiles':verified_overlay,
        'fixtureInputs':{name:digest(root / name) for name in run_files}}
with (root / 'adapter-ready.json').open('x') as out:
    json.dump(data,out,indent=2)
    out.write('\n')
print('Verified frozen files',len(source_files),'overlay files',len(verified_overlay), 'and fixture inputs',len(run_files))
