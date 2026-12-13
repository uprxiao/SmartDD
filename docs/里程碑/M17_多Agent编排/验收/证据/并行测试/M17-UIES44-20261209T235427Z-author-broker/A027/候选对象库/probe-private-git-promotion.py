from pathlib import Path
import hashlib
import json
import os
import subprocess
import sys

root=(Path(sys.argv[1])/'private-git-promotion').resolve()
assert root.parent == Path(__file__).resolve().parent and not root.exists()
root.mkdir(mode=0o700)
home=root/'home'; home.mkdir(mode=0o700)
project=root/'project'
checkout=root/'checkout'
private=root/'writer.git'
project.mkdir(mode=0o700)
env={'PATH':'/usr/bin:/bin','HOME':str(home),'LANG':'C','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null',
     'GIT_ALLOW_PROTOCOL':'','GIT_AUTHOR_NAME':'Isolated writer','GIT_AUTHOR_EMAIL':'writer@example.invalid',
     'GIT_COMMITTER_NAME':'Isolated writer','GIT_COMMITTER_EMAIL':'writer@example.invalid','GIT_AUTHOR_DATE':'2001-01-01T00:00:00Z',
     'GIT_COMMITTER_DATE':'2001-01-01T00:00:00Z','GIT_TERMINAL_PROMPT':'0'}
def git(*args, data=None, acceptable=(0,), overrides=None):
    result=subprocess.run(['/usr/bin/git','--no-pager','-c','core.hooksPath=/dev/null','-c','core.fsmonitor=false',*map(str,args)],
                          input=data,capture_output=True,env={**env,**(overrides or {})},timeout=15)
    assert result.returncode in acceptable, (args,result.returncode,result.stderr.decode(errors='replace'))
    return result
def text(result):
    return result.stdout.decode().strip()
def sha(raw):
    return hashlib.sha256(raw).hexdigest()
def hashes(directory):
    return {str(path.relative_to(directory)):sha(path.read_bytes()) for path in directory.rglob('*') if path.is_file()}

git('-C',project,'init','-q','-b','main')
(project/'owned.txt').write_text('number=1\n')
(project/'restricted.txt').write_text('synthetic excluded bytes\n')
git('-C',project,'add','--','owned.txt','restricted.txt')
git('-C',project,'commit','-qm','frozen synthetic base')
base=text(git('-C',project,'rev-parse','HEAD'))
root_tree=text(git('-C',project,'rev-parse','HEAD^{tree}'))
owned=text(git('-C',project,'rev-parse','HEAD:owned.txt'))
restricted=text(git('-C',project,'rev-parse','HEAD:restricted.txt'))
git('-C',project,'worktree','add','-qb','writer-candidate',checkout,base)
metadata_before=hashes(project/'.git')
assert (checkout/'.git').is_file()
git('init','-q','--bare','-b','writer-candidate',private)
# This probe has two root files. Only approved base blobs and the two
# structural objects are transferred. The original object directory never
# becomes an alternate for the candidate-writing process.
pack=git('-C',project,'pack-objects','--stdout',data=('\n'.join([base,root_tree,owned])+'\n').encode()).stdout
git('--git-dir',private,'unpack-objects','-q',data=pack)
assert git('--git-dir',private,'cat-file','-e',restricted,acceptable=(1,128)).returncode!=0
writer=('--git-dir',private,'--work-tree',checkout)
git(*writer,'update-ref','HEAD',base)
git(*writer,'read-tree',base)
(checkout/'behavior.sh').write_text('case "$(cat owned.txt)" in number=2) exit 0;; *) exit 1;; esac\n')
def test(status):
    run=subprocess.run(['/bin/sh','behavior.sh'],cwd=checkout,env=env,capture_output=True,timeout=10)
    assert run.returncode==status
    return run.returncode
red=test(1)
(checkout/'owned.txt').write_text('number=2\n')
green=test(0)
git(*writer,'--literal-pathspecs','add','--','owned.txt','behavior.sh')
normal=git(*writer,'commit','-qm','writer scoped implementation',acceptable=(0,1,128))
fallback=None
if normal.returncode!=0:
    tree=text(git(*writer,'write-tree','--missing-ok'))
    candidate=text(git(*writer,'commit-tree',tree,'-p',base,data=b'writer scoped implementation\n'))
    git(*writer,'update-ref','HEAD',candidate,base)
    fallback='write-tree --missing-ok, commit-tree, update-ref'
candidate=text(git(*writer,'rev-parse','HEAD'))
assert candidate!=base
assert text(git(*writer,'rev-parse','HEAD^'))==base
assert git(*writer,'cat-file','-e',restricted,acceptable=(1,128)).returncode!=0
assert git(*writer,'rev-parse','HEAD:restricted.txt').stdout.strip().decode()==restricted
assert hashes(project/'.git')==metadata_before
assert text(git('-C',checkout,'rev-parse','HEAD'))==base
assert (project/'restricted.txt').read_bytes()==(checkout/'restricted.txt').read_bytes()
# The host can see both object stores for read-only validation. The
# candidate writer was invoked only with its own independent object store.
host_objects={'GIT_OBJECT_DIRECTORY':str(private/'objects'),'GIT_ALTERNATE_OBJECT_DIRECTORIES':str(project/'.git'/'objects')}
files=text(git('-C',project,'diff','--name-only','--no-renames',base,candidate,'--',overrides=host_objects)).splitlines()
assert files==['behavior.sh','owned.txt']
assert hashes(project/'.git')==metadata_before
# In production these steps require the original durable effect and the
# matching shared-Git lock. This fixture owns every path and has no other
# processes or writers.
kind=('commit','tree','blob','blob')
introduced=text(git('-C',project,'rev-list','--objects',candidate,'^'+base,overrides=host_objects)).splitlines()
ids=[v.split(' ',1)[0] for v in introduced]
assert [text(git('--git-dir',private,'cat-file','-t',oid)) for oid in ids]==list(kind)
new_pack=git('--git-dir',private,'pack-objects','--stdout',data=('\n'.join(ids)+'\n').encode()).stdout
assert hashes(project/'.git')==metadata_before
git('-C',project,'unpack-objects','-q',data=new_pack)
rejection=git('-C',project,'update-ref','refs/heads/writer-candidate',candidate,'0'*40,acceptable=(128,))
assert text(git('-C',checkout,'rev-parse','HEAD'))==base
assert text(git('-C',project,'rev-parse','HEAD'))==base
git('-C',project,'update-ref','-m','test: promote exact scoped candidate','refs/heads/writer-candidate',candidate,base)
git('-C',checkout,'read-tree',candidate)
assert text(git('-C',checkout,'rev-parse','HEAD'))==candidate
assert text(git('-C',checkout,'status','--porcelain','--untracked-files=all'))==''
assert text(git('-C',project,'rev-parse','HEAD'))==base
assert text(git('-C',project,'status','--porcelain','--untracked-files=all'))==''
assert restricted==text(git('-C',checkout,'rev-parse','HEAD:restricted.txt'))
result={'gitVersion':text(git('--version')),'base':base,'candidate':candidate,'red':red,'green':green,
        'normalGitCommit':{'exitCode':normal.returncode,'stderr':normal.stderr.decode().strip()},'fallback':fallback,
        'nativeApplicationLaunched':False,'candidateStoreExcludedBlobAbsent':True,'hostDiffFiles':files,
        'originalMetadataFilesUnchanged':len(metadata_before),'registeredHeadBefore':base,'registeredHeadAfter':candidate,
        'userBranchHeadUnchanged':True,'writerObjectCount':len(ids),'incorrectExpectedRefExit':rejection.returncode,
        'publishedToOriginal':True,'sameAuthorCommitPreserved':True,
        'registeredIndexCleanAfter':True,'crashRecoveryTested':False}
(root/'result.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result))
