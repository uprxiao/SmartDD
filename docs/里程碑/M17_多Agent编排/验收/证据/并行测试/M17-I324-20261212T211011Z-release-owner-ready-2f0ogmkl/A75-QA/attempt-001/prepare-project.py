from hashlib import sha256
from pathlib import Path
from subprocess import run
import json, sys

root=Path('/private/tmp/willyou-release-owner-ready.2f0ogmkl')
assert root.resolve()==root
assert len(sys.argv)==2 and sys.argv[1] and len(sys.argv[1])<40 and all(x in 'abcdefghijklmnopqrstuvwxyz0123456789-' for x in sys.argv[1])
name='a045-f4-project-'+sys.argv[1]
assert name!='a045-f4-project-preflight'
p=root/name
assert p.resolve()==p and not p.exists()
p.mkdir(mode=0o700)
for t in ('fixture-home','fixture-tmp'):
    src=root/t; assert src.resolve()==src
    src.mkdir(mode=0o700,exist_ok=True)
allowed={
    'author-check.mjs':'23be3be784fdfcd804c62d5b32812915d67dabf3fc2bc9c1727190aeed552d6c',
    'counter.mjs':'d7c191a63654205a9b468c5df2c0d51ec57f0bc015442e09793328efd2eb914f',
    'qa-final.mjs':'70584c664bad536de3a4583af1b99170af791885d224c1c71db6fbda41c96970',
    'spec.md':'8f77f8c55e6f48812bcd17dee048f13c43a00a8135037b96ca5096eb577a7f6e',
}
sha=lambda data:sha256(data).hexdigest()
for file,digest in allowed.items():
    f=root/'fixture-source'/file
    assert f.resolve()==f and sha(f.read_bytes())==digest
    (p/file).write_bytes(f.read_bytes())
env={'PATH':'/usr/bin:/bin','HOME':str(root/'fixture-home'),'TMPDIR':str(root/'fixture-tmp'),
     'GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','GIT_ALLOW_PROTOCOL':'','GIT_TERMINAL_PROMPT':'0'}
def git(*words):
    return run(['/usr/bin/git','--no-optional-locks','-C',str(p),'-c','core.hooksPath=/dev/null',*words],timeout=5,env=env,check=True,text=True,capture_output=True).stdout.strip()
git('init','--initial-branch=main','-q')
git('add','--',*allowed)
git('-c','user.name=I324 Private F4 Fixture','-c','user.email=i324-fixture@example.invalid','commit','-qm','A045 confirmed red baseline')
# Simulate unrelated real user pre-existing state. These distinct paths never
# enter the confirmed author/test paths or the actual registered base tree.
(p/'staged-user.txt').write_text('I324 unrelated staged content\n')
git('add','--','staged-user.txt')
(p/'spec.md').write_text((p/'spec.md').read_text()) # byte-identical; identity still recorded
(p/'unstaged-user.txt').write_text('I324 unrelated private scratch\n')
git('add','--','unstaged-user.txt')
(p/'unstaged-user.txt').write_text('I324 unrelated actual unstaged change\n')
(p/'untracked-user.txt').write_text('I324 unrelated untracked local file\n')
assert not git('remote')
record={'path':str(p),'head':git('rev-parse','HEAD'),'tree':git('rev-parse','HEAD^{tree}'),
        'branch':git('symbolic-ref','HEAD'),'status':git('status','--porcelain=v1','--untracked-files=all'),
        'index':sha((p/'.git/index').read_bytes()),'indexEntries':git('ls-files','--stage'),
        'files':{file:sha((p/file).read_bytes()) for file in [*allowed,'staged-user.txt','unstaged-user.txt','untracked-user.txt']}}
assert record['status'].splitlines()==['A  staged-user.txt','AM unstaged-user.txt','?? untracked-user.txt']
with (root/(name+'.initial.json')).open('x') as f: json.dump(record,f,indent=2);f.write('\n')
(root/(name+'.initial.json')).chmod(0o600)
print(p)
