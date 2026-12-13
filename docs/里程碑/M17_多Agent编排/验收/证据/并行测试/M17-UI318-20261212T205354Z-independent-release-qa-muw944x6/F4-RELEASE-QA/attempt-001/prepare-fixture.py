from hashlib import sha256
from pathlib import Path
from subprocess import run
import json, os, sys

root = Path('/private/tmp/willyou-independent-release-qa.muw944x6')
old = Path('/private/tmp/willyou-actual-final-f4.8ozcraqc')
assert root.resolve() == root and old.resolve() == old
def sha(p):
    return sha256(p.read_bytes()).hexdigest()
assert sha(root / 'inputs.json') == 'b00d512861c132fb3ae5518e65ec8d765ba409c50c2517f0bafe808b881846a0'
assert sha(old / 'manifest.json') == 'cfdd057b36893f96a0452d0bd871855f284bb364937517572af10ce69a03f3e9'
manifest = json.loads((old / 'manifest.json').read_text())['files']
seeds = ['author-check.mjs', 'counter.mjs', 'qa-final.mjs', 'spec.md']
assert all(sha(old / 'example-project' / p) == manifest['example-project/' + p] for p in seeds)
assert all(sha(old / p) == manifest[p] for p in ['scenario.mjs','preflight.test.ts','verify-fixture.py'])

def project(path):
    assert path.parent == root and path.resolve() == path
    path.mkdir(mode=0o700)
    for filename in seeds:
        target = path / filename
        target.write_bytes((old / 'example-project' / filename).read_bytes())
        assert sha(target) == manifest['example-project/' + filename]
    for d in ['fixture-home','fixture-tmp']:
        (root / d).mkdir(mode=0o700, exist_ok=True)
    env = {'PATH':'/usr/bin:/bin','HOME':str(root/'fixture-home'),'TMPDIR':str(root/'fixture-tmp'),
           'GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','GIT_ALLOW_PROTOCOL':'','GIT_TERMINAL_PROMPT':'0'}
    def git(*words):
        return run(['/usr/bin/git','--no-optional-locks','-C',str(path),*words],env=env,check=True,text=True,
                   capture_output=True,timeout=4).stdout.strip()
    git('init','--initial-branch=main')
    git('add','--',*seeds)
    git('-c','user.name=Isolated A045 Fixture','-c','user.email=a045-fixture@example.invalid','commit','-m','A045 F4 original independent requirements and red baseline')
    assert not git('status','--porcelain=v1') and not git('remote')
    evidence={'privatePath':str(path),'head':git('rev-parse','HEAD'),'tree':git('rev-parse','HEAD^{tree}'),
              'tracked':{name:sha(path/name) for name in seeds},'remoteCount':0}
    with (root / (path.name + '.git-evidence.json')).open('x') as stream:
        json.dump(evidence, stream, indent=2)
        stream.write('\n')

if len(sys.argv) == 2 and sys.argv[1].startswith('a045-f4-project-'):
    name = sys.argv[1]
    assert all(c in 'abcdefghijklmnopqrstuvwxyz0123456789-' for c in name) and len(name)>len('a045-f4-project-')
    project(root / name)
elif len(sys.argv) == 1:
    project(root / 'a045-f4-project-preflight')
    for src, dst in [('scenario.mjs','scenario-i303.mjs'),('preflight.test.ts','preflight-i303.original.ts')]:
        with (root / dst).open('xb') as output:
            output.write((old / src).read_bytes())
else:
    raise SystemExit(64)
