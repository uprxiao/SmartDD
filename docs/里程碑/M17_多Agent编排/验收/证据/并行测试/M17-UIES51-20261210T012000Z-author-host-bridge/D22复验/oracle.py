#!/usr/bin/env python3
from hashlib import sha256
from pathlib import Path
import errno
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import time

root = Path(__file__).resolve().parent
assert root == Path('/private/tmp/willyou-a043-a044-oracle.sjA7u0Mo')
private = '/private/tmp/'
assert str(Path(sys.executable).resolve()).startswith('/opt/homebrew/Cellar/python@3.14/')
python = str(Path(sys.executable).resolve())
milestone = Path('/Users/hx/hx/hxWork/SmartDD/docs/里程碑/M17_多Agent编排')
evidence = milestone / '验收/证据'
archive = evidence / 'D22_宿主管道与拆分_20261204'
old = archive / 'stage3/retry'
inputs = evidence / '并行测试/M17-UIES43-20261209T234154Z-git-command-link/A043/fixtures'
historical = 'fedd060e8858512de11f5162a41483910e8078e6'
sha = lambda file: sha256(file.read_bytes()).hexdigest()
records = {}
for line in (archive/'SHA256SUMS.txt').read_text().splitlines():
    if re.match(r'^[a-f0-9]{64}  stage3/retry/',line):
        digest, file = line.split('  ',1)
        records[file] = digest

def store(path, body):
    with path.open('x') as f:
        json.dump(body,f,indent=2,ensure_ascii=False)
        f.write('\n')

def copy_sealed(source,dest,digest):
    assert source.is_file() and not source.is_symlink() and sha(source) == digest
    dest.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
    with dest.open('xb') as out:
        out.write(source.read_bytes())
    dest.chmod(0o400)
    assert sha(dest)==digest

def prepare():
    shared=root/'fixtures'
    shared.mkdir(mode=0o700)
    provenance=root/'evidence'
    provenance.mkdir(mode=0o700)
    pins=json.loads((inputs/'original-oracle-pins.json').read_text())
    for path,digest in pins.items():
        copy_sealed(inputs/path,shared/path,digest)
    for name in ['independent-final-oracle.json','integration-lineage.txt','independent-final-git.txt']:
        key='stage3/retry/'+name
        copy_sealed(old/name,provenance/name,records[key])
    copy_sealed(inputs/'original-oracle-pins.json',shared/'original-oracle-pins.json',sha(inputs/'original-oracle-pins.json'))
    original=json.loads((provenance/'independent-final-oracle.json').read_text())
    assert original['sha']==historical and original['objective']['passed']==28
    assert (provenance/'integration-lineage.txt').read_text().splitlines()[0].split('\t')[0]==historical
    all_files={rel.removeprefix('stage3/retry/source/'):digest for rel,digest in records.items() if rel.startswith('stage3/retry/source/')}
    assert len(all_files)==original['snapshotFileCount']==14
    assert {str(p.relative_to(old/'source')) for p in (old/'source').rglob('*') if p.is_file()}==set(all_files)
    for num in [1,2]:
        trial=root/f'run-{num}'
        trial.mkdir(mode=0o700)
        for sub in ['home','scratch','candidate']:
            (trial/sub).mkdir(mode=0o700)
        for name,digest in all_files.items():
            copy_sealed(old/'source'/name,trial/'candidate'/name,digest)
        for dir in [trial/'candidate',*((trial/'candidate').rglob('*'))]:
            if dir.is_dir():
                dir.chmod(0o500)
        q=json.dumps
        body=f"""(version 1)
(allow default)
(deny file-read-data (subpath "/Users"))
(deny file-write* (require-not (require-any (subpath {q(str(trial/'scratch'))}) (subpath {q(str(trial/'home'))}) (literal "/dev/null"))))
(deny network-outbound (require-not (remote ip "localhost:*")))
(deny network-bind (require-not (local ip "localhost:*")))
"""
        (trial/'oracle.sb').write_text(body)
    store(provenance/'source-provenance.json',{
        'originalGitShaInVerifiedExportMetadata':historical,'originalGitObjectsAvailableLocally':False,
        'originalGitPathsAbsent':[str(Path(private)/'willyou-d22-full-retry.lIzFI5'),str(Path(private)/'willyou-d22-final-qa.sgtRhv')],
        'originalGitArchiveShaFromPastRun':original['archiveSHA256'],'originalRawGitArchiveAvailableLocally':False,
        'archivedSourceManifestSha':sha(archive/'SHA256SUMS.txt'),'frozenLocalCopies':all_files,'oraclePins':pins,
        'localInterpreter':python,'localInterpreterDigest':sha(Path(python)),
        'localInterpreterVersion':subprocess.check_output([python,'--version'],text=True).strip(),
        'originalInterpreter':original['python'],'originalInterpreterAvailableLocally':False,
        'currentProductRuntimeUsed':False,
    })
    return 0

def listener_pids(pid):
    output=subprocess.run(['/usr/sbin/lsof','-nP','-a','-p',str(pid),'-iTCP','-sTCP:LISTEN','-Fn'],
                          capture_output=True,text=True,timeout=4)
    addresses=[line[1:] for line in output.stdout.splitlines() if line.startswith('n')]
    assert all(re.fullmatch(r'127\.0\.0\.1:[1-9][0-9]*', item) for item in addresses),addresses
    return addresses

def check_run(num, mode):
    trial=root/f'run-{num}'
    policy=trial/'oracle.sb'
    oracle=root/'fixtures'/'oracle'/'run_oracle.py'
    src=trial/'candidate'
    scratch=trial/'scratch'
    home=trial/'home'
    selected=['AC%02d' % i for i in range(1,29)]
    env={'PATH':'/usr/bin:/bin','HOME':str(home),'TMPDIR':str(scratch),'XDG_CONFIG_HOME':str(home),
         'XDG_CACHE_HOME':str(home),'NO_PROXY':'127.0.0.1,localhost','LANG':'en_US.UTF-8','PYTHONNOUSERSITE':'1'}
    if mode=='oracle':
        args=['-B','-I',str(oracle),'--project',str(src),'--ac',*selected]
    elif mode=='author':
        args=['-B','-m','unittest','discover','-s','tests']
    else:
        raise AssertionError(mode)
    command=['/usr/bin/sandbox-exec','-f',str(policy),python,*args]
    stem=root/'evidence'/f'{mode}-{num}'
    ports=set()
    start=time.monotonic()
    with stem.with_suffix('.out').open('xb') as out, stem.with_suffix('.err').open('xb') as err:
        with subprocess.Popen(command,cwd=src,env=env,stdout=out,stderr=err,start_new_session=True) as process:
            pid=process.pid
            try:
                while process.poll() is None and time.monotonic()-start<35:
                    ports.update(listener_pids(pid))
                    time.sleep(.015)
                ret=process.wait(timeout=2)
            finally:
                if process.poll() is None:
                    process.terminate()
                    try:
                        process.wait(timeout=3)
                    except subprocess.TimeoutExpired:
                        process.kill()
                        process.wait(timeout=3)
    closed={}
    for address in sorted(ports):
        port=int(address.rsplit(':',1)[1])
        with socket.socket() as probe:
            probe.settimeout(.3)
            closed[address]=probe.connect_ex(('127.0.0.1',port))
    src_fact={str(p.relative_to(src)):sha(p) for p in src.rglob('*') if p.is_file()}
    frozen=json.loads((root/'evidence'/'source-provenance.json').read_text())['frozenLocalCopies']
    remaining=list(scratch.rglob('*'))+list(home.rglob('*'))
    try:
        os.kill(pid,0)
        child_closed=False
    except ProcessLookupError:
        child_closed=True
    assert all(value==errno.ECONNREFUSED for value in closed.values())
    assert not remaining and src_fact==frozen and child_closed
    store(stem.with_suffix('.process.json'),{'command':command,'pid':pid,'exit':ret,'ownPidExited':child_closed,
         'observedListeners':closed,'allObservedListenersClosed':True,'snapshotUnchanged':True,
         'scratchAndHomeEmpty':True,'selection':selected if mode=='oracle' else None,'policySha256':sha(policy)})
    if ret==0 and mode=='oracle':
        objective=json.loads(stem.with_suffix('.out').read_text())
        assert objective['cases']==objective['passed']==28 and objective['selected']==selected
        assert all(entry['status']=='PASS' for entry in objective['results'])
        assert len(closed)==8
    if ret==0 and mode=='author':
        assert re.search(r'Ran 28 tests in .*\n\nOK',stem.with_suffix('.err').read_text())
    print(json.dumps({'stage':num,'mode':mode,'pid':pid,'exit':ret,'portsClosed':len(closed),'snapshotUnchanged':True}),flush=True)
    return ret

if sys.argv[1]=='prepare':
    sys.exit(prepare())
sys.exit(check_run(int(sys.argv[1]),sys.argv[2]))
