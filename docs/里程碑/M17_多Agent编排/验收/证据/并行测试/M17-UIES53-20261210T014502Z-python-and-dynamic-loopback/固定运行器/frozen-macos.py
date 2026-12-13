from pathlib import Path
import hashlib
import json
import os
import shutil
import subprocess

root = Path(__file__).resolve().parent
assert root == Path('/private/tmp/M17-python-runtime-lock.ULpkK78z')
reference = Path('/private/tmp/willyou-a043-a044-oracle.sjA7u0Mo')
provenance = json.loads((reference/'evidence/source-provenance.json').read_text())
project = root/'native-baseline'
project.mkdir(mode=0o700)
(
    reference/'evidence/source-provenance.json'
).read_bytes()
def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
def verified_copy(source, destination, digest):
    assert source.is_file() and not source.is_symlink() and sha(source)==digest
    destination.parent.mkdir(parents=True, mode=0o700, exist_ok=True)
    shutil.copyfile(source, destination)
    destination.chmod(0o400)
    assert sha(destination)==digest
for name,digest in provenance['frozenLocalCopies'].items():
    verified_copy(reference/'run-1/candidate'/name,project/'candidate'/name,digest)
for name,digest in provenance['oraclePins'].items():
    verified_copy(reference/'fixtures'/name,project/'fixtures'/name,digest)
scratch=project/'scratch'
scratch.mkdir(mode=0o700)
dist=root/'unpack/python'
exe=dist/'bin/python3.12'
q=json.dumps
policy=f"""(version 1) (deny default)
(allow process-exec (literal {q(str(exe))}))
(allow sysctl-read) (allow process-info* (target self)) (allow file-read-metadata)
(allow file-read* (literal "/") (subpath "/System") (subpath "/usr/lib") (subpath "/Library/Apple") (subpath "/private/var/db/dyld")
  (literal "/dev/null") (literal "/dev/urandom") (subpath {q(str(dist))}) (subpath {q(str(project))}))
(allow file-write* (subpath {q(str(scratch))}))"""
(project/'policy.sb').write_text(policy+'\n')
env={'PATH':'/usr/bin:/bin','HOME':str(scratch),'TMPDIR':str(scratch),'LANG':'C','TZ':'UTC'}
command=['/usr/bin/sandbox-exec','-f',str(project/'policy.sb'),str(exe),'-I','-S','-B',
    str(project/'fixtures/oracle/run_oracle.py'),'--project',str(project/'candidate')]
with (project/'oracle.stdout').open('xb') as out, (project/'oracle.stderr').open('xb') as err:
    run=subprocess.run(command,env=env,cwd=project,stdout=out,stderr=err,timeout=60,check=False)
report=json.loads((project/'oracle.stdout').read_text())
passed=[i['ac'] for i in report['results'] if i['status']=='PASS']
blocked=[i['ac'] for i in report['results'] if i['status']=='ERROR' and ('PermissionError' in str(i.get('detail')) or 'Operation not permitted' in str(i.get('detail')))]
assert run.returncode==1,run.returncode
assert passed==[f'AC{i:02}' for i in range(1,22)],(passed,blocked,report['results'])
assert blocked==[f'AC{i:02}' for i in range(22,29)],blocked
assert sha(root/'python-arm64.tar.gz')=='2489be68bae32f9537f3eea1942f975db9dde5d7b75da35e94adca97657e3c90'
assert all(sha(project/'candidate'/name)==digest for name,digest in provenance['frozenLocalCopies'].items())
assert all(sha(project/'fixtures'/name)==digest for name,digest in provenance['oraclePins'].items())
assert not any(scratch.iterdir())
outcome={'scope':'frozen historical D22 unmodified, intentionally macOS no-network policy','command':command,
         'actualExit':run.returncode,'passed':passed,'networkBlocked':blocked,'cleanup':True,
         'candidateStable':True,'oracleStable':True,'formalWholeCasesAdded':0}
(project/'observed.json').write_text(json.dumps(outcome,indent=2)+'\n')
print(json.dumps(outcome))
