#!/usr/bin/env python3
import hashlib
import json
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parent
assert root.parent == Path('/private/tmp') and root.name.startswith('willyou-a027-production-policy.')
project = root / 'project'
checkout = root / 'checkout'
private_git = root / 'Writer Material' / 'writer.git'
evidence = root / 'evidence'
common = project / '.git'
git_executable = '/Applications/Xcode.app/Contents/Developer/usr/bin/git'
branch = 'writer-candidate'
approved_paths = ['owned.txt']
excluded_path = 'restricted.txt'
env = {'PATH': '/usr/bin:/bin', 'HOME': str(root / 'home'), 'TMPDIR': str(root / 'tmp'), 'LANG': 'C',
       'GIT_CONFIG_GLOBAL': '/dev/null', 'GIT_CONFIG_NOSYSTEM': '1', 'GIT_ALLOW_PROTOCOL': '',
       'GIT_TERMINAL_PROMPT': '0', 'GIT_AUTHOR_NAME': 'WillYou synthetic writer',
       'GIT_AUTHOR_EMAIL': 'writer@example.invalid', 'GIT_COMMITTER_NAME': 'WillYou synthetic writer',
       'GIT_COMMITTER_EMAIL': 'writer@example.invalid', 'GIT_AUTHOR_DATE': '2001-01-01T00:00:00Z',
       'GIT_COMMITTER_DATE': '2001-01-01T00:00:00Z'}
writer = ('--git-dir', private_git, '--work-tree', checkout)
host_objects = {'GIT_OBJECT_DIRECTORY': str(private_git / 'objects'),
                'GIT_ALTERNATE_OBJECT_DIRECTORIES': str(common / 'objects')}

def git(*args, data=None, acceptable=(0,), overrides=None):
    result = subprocess.run([git_executable, '--no-optional-locks', '-c', 'core.hooksPath=/dev/null',
                             '-c', 'core.fsmonitor=false', *map(str,args)], input=data, capture_output=True,
                            env={**env, **(overrides or {})}, timeout=15)
    assert result.returncode in acceptable, (args, result.returncode, result.stderr.decode(errors='replace'))
    return result

def text(result):
    return result.stdout.decode().strip()

def sha(data):
    return hashlib.sha256(data).hexdigest()

def snapshot(directory):
    result = {}
    for file in sorted(directory.rglob('*')):
        assert not file.is_symlink(), file
        if file.is_file():
            result[str(file.relative_to(directory))] = sha(file.read_bytes())
    return result

def save(name, value):
    with (evidence / name).open('x') as handle:
        json.dump(value, handle, indent=2)
        handle.write('\n')

def prepare():
    project.mkdir(mode=0o700)
    git('-C',project,'init','-q','-b','main')
    (project/'owned.txt').write_text('number=1\n')
    (project/excluded_path).write_text('synthetic excluded bytes\n')
    git('-C',project,'add','--','owned.txt',excluded_path)
    git('-C',project,'commit','-qm','frozen synthetic base')
    base = text(git('-C',project,'rev-parse','HEAD'))
    base_tree = text(git('-C',project,'rev-parse','HEAD^{tree}'))
    owned = text(git('-C',project,'rev-parse','HEAD:owned.txt'))
    excluded = text(git('-C',project,'rev-parse','HEAD:'+excluded_path))
    git('-C',project,'worktree','add','-qb',branch,checkout,base)
    assert (checkout/'.git').is_file()
    assert text(git('-C',checkout,'rev-parse','--path-format=absolute','--git-common-dir')) == str(common)
    assert text(git('-C',project,'status','--porcelain')) == ''
    assert text(git('-C',project,'remote','-v')) == ''
    metadata = snapshot(common)
    private_git.parent.mkdir(mode=0o700)
    git('init','-q','--bare','-b',branch,private_git)
    approved_objects = [base, base_tree, owned]
    pack = git('-C',project,'pack-objects','--stdout',data=('\n'.join(approved_objects)+'\n').encode()).stdout
    git('--git-dir',private_git,'unpack-objects','-q',data=pack)
    git(*writer,'update-ref','HEAD',base)
    git(*writer,'read-tree',base)
    assert git(*writer,'cat-file','-e',excluded,acceptable=(1,128)).returncode != 0
    assert not (private_git/'objects/info/alternates').exists()
    assert snapshot(common) == metadata
    assert private_git.resolve() == private_git and ' ' in str(private_git)
    assert text(git(*writer,'rev-parse','HEAD^{commit}')) == base
    assert text(git('-C',checkout,'rev-parse','HEAD')) == base
    assert base == '744a6c9660214f6060905c23a4aa0c7d001a1fe7'
    assert snapshot(common) == metadata
    save('host-preflight.json',{'base':base,'baseTree':base_tree,'excludedObjectId':excluded,
         'fixtureWorkspaceId':'127a3572-6c7e-4eb8-a9ac-9b5fd0c3570f','approvedObjects':approved_objects,'paths':approved_paths,'excludedPath':excluded_path,
         'project':str(project),'checkout':str(checkout),'common':str(common),'privateGit':str(private_git),
         'registeredBranch':branch,'gitExecutableDigest':sha(Path(git_executable).read_bytes()),
         'gitVersion':text(git('--version')),'metadata':metadata,
         'registeredPointerDigest':sha((checkout/'.git').read_bytes()),
         'excludedFileDigest':sha((checkout/excluded_path).read_bytes()),'approvedFileDigest':sha((checkout/'owned.txt').read_bytes())})

def verify():
    before = json.loads((evidence/'host-preflight.json').read_text())
    proof = json.loads((evidence/'policy-proof.json').read_text())
    candidate = proof['candidate']
    assert before['base'] == proof['base']
    assert candidate != before['base']
    assert before['privateGit'] == str(private_git.resolve()) and ' ' in str(private_git)
    assert text(git(*writer,'rev-parse','HEAD^{commit}')) == candidate
    assert text(git(*writer,'show','-s','--format=%P',candidate)) == before['base']
    assert text(git(*writer,'show',candidate+':owned.txt')) == 'number=2'
    changed = text(git('-C',project,'diff','--name-only','--no-renames',before['base'],candidate,'--',overrides=host_objects)).splitlines()
    assert changed == approved_paths
    assert text(git('-C',project,'rev-parse','HEAD')) == before['base']
    assert text(git('-C',checkout,'rev-parse','HEAD')) == before['base']
    assert text(git('-C',project,'status','--porcelain')) == ''
    assert text(git('-C',checkout,'status','--porcelain')) == 'M owned.txt'
    assert snapshot(common) == before['metadata']
    assert sha((checkout/'.git').read_bytes()) == before['registeredPointerDigest']
    assert sha((checkout/excluded_path).read_bytes()) == before['excludedFileDigest']
    assert sha((project/excluded_path).read_bytes()) == before['excludedFileDigest']
    assert sha((project/'owned.txt').read_bytes()) == before['approvedFileDigest']
    assert git(*writer,'cat-file','-e',before['excludedObjectId'],acceptable=(1,128)).returncode != 0
    assert text(git(*writer,'rev-parse',candidate+':'+excluded_path)) == before['excludedObjectId']
    save('host-after.json',{'privateHead':candidate,'originalMain':before['base'],'originalLinked':before['base'],
        'actualPrivateGit':str(private_git),'physicalNoAlias':True,'originalCommonUnchanged':True,
        'sharedGitFiles':len(before['metadata']),'excludedBlobAbsent':True,'exactOriginalParent':True,
        'nativeCandidateChangedOnly':changed,'originalProjectAndProtectedFilesUnchanged':True})

actions = {'prepare':prepare, 'verify':verify}
actions[sys.argv[1]]()
