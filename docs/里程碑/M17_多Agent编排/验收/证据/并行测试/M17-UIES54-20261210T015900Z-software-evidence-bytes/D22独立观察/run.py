from hashlib import sha256
from io import BytesIO
from pathlib import Path,PurePosixPath
import json,os,re,select,subprocess,sys,tarfile

root=Path(__file__).resolve().parent
assert root==Path('/private/tmp/willyou-a044-docker-reporter.bmqN0kDB')
e=root/'evidence'
archive=Path('/private/tmp/willyou-a043-a044-oracle.sjA7u0Mo')
prior=Path('/private/tmp/willyou-a043-a044-docker.txNETgxk')
image='python@sha256:2199a62885a12290dc9c5be3ca0681d367576ab7bf037da120e564723292a2f0'
endpoint=Path('/Users/hx/.docker/run/docker.sock')
docker=['/Applications/Docker.app/Contents/Resources/bin/docker','--config',str(root/'config'),'--host','unix://'+str(endpoint)]
env={'PATH':'/usr/bin:/bin','HOME':str(root/'home'),'DOCKER_CONFIG':str(root/'config'),'LANG':'C'}
sha=lambda path:sha256(path.read_bytes()).hexdigest()
def save(name,value):
    with (e/name).open('x') as f:json.dump(value,f,indent=2);f.write('\n')
def read(name):
    return json.loads((e/name).read_text())
def copy(old,new,value):
    assert old.is_file() and not old.is_symlink() and sha(old)==value
    new.parent.mkdir(exist_ok=True,parents=True)
    with new.open('xb') as f:f.write(old.read_bytes())
def hash_files(target):
    return {str(p.relative_to(target)):sha(p) for p in sorted(target.rglob('*')) if p.is_file()}
def seal(directory):
    for p in [directory,*directory.rglob('*')]:
        p.chmod(0o555 if p.is_dir() else 0o444)
def git(*args):
    return subprocess.check_output(['/usr/bin/git',*args],cwd=root/'git',env={**env,
      'GIT_CONFIG_GLOBAL':'/dev/null','GIT_CONFIG_NOSYSTEM':'1','GIT_OPTIONAL_LOCKS':'0',
      'GIT_AUTHOR_NAME':'D22 test fixture','GIT_AUTHOR_EMAIL':'fixture@example.invalid','GIT_AUTHOR_DATE':'2001-01-01T00:00:00Z',
      'GIT_COMMITTER_NAME':'D22 test fixture','GIT_COMMITTER_EMAIL':'fixture@example.invalid','GIT_COMMITTER_DATE':'2001-01-01T00:00:00Z'})
def prepare():
    for folder in ['home','config','evidence','git','worker','observer']:(root/folder).mkdir(mode=0o700)
    assert sha(prior/'manifest.json')=='8fe7d441b8b698853aedbaaf8ec2ce54fb700a42494122da776986a17ce89ff5'
    assert sha(archive/'manifest.json')=='003753371350323084b43ccc51079d5536cc3fd88c114d3852c0279aeffed3eb'
    old=json.loads((archive/'evidence/source-provenance.json').read_text())
    source=prior/'trial-1/candidate'
    for file,value in old['frozenLocalCopies'].items():copy(source/file,root/'git'/file,value)
    for file,value in old['oraclePins'].items():copy(archive/'fixtures'/file,root/'observer'/file,value)
    for layer in ['worker','observer']:copy(root/'entry.py',root/layer/'entry.py',sha(root/'entry.py'));seal(root/layer)
    git('init','-q','-b','main','--template=')
    git('add','-f','--','.')
    git('commit','-qm','Test snapshot of frozen D22 source')
    good=git('rev-parse','HEAD').decode().strip()
    target=root/'git/repair/http_api.py'
    code=target.read_text()
    line="                        status = 200 if result['merged'] else 201\n"
    assert code.count(line)==1
    target.write_text(code.replace(line,line+"                        if result['merged']:\n                            result = {**result, 'merged': False}\n"))
    git('add','--','repair/http_api.py')
    git('commit','-qm','Inject one false duplicate-response flag for observer control')
    bad=git('rev-parse','HEAD').decode().strip()
    patch=git('diff','--no-ext-diff',good,bad,'--','repair/http_api.py').decode()
    assert git('diff','--name-only',good,bad).decode().splitlines()==['repair/http_api.py']
    assert git('status','--porcelain')==b''
    rounds={}
    for label,head in [('good',good),('bad',bad)]:
        dest=root/label
        dest.mkdir(mode=0o700)
        tar_bytes=git('archive','--format=tar',head)
        with tarfile.open(fileobj=BytesIO(tar_bytes)) as tar:
            for member in tar:
                path=PurePosixPath(member.name)
                assert not path.is_absolute() and not {'..','.git'} & set(path.parts)
                if member.isdir():(dest/str(path)).mkdir(exist_ok=True,parents=True)
                else:
                    assert member.isreg() and str(path) in old['frozenLocalCopies']
                    target=dest/str(path)
                    target.parent.mkdir(exist_ok=True,parents=True)
                    with target.open('xb') as f:f.write(tar.extractfile(member).read())
        assert set(hash_files(dest))==set(old['frozenLocalCopies'])
        changed=[name for name,value in hash_files(dest).items() if value!=old['frozenLocalCopies'][name]]
        assert changed==([] if label=='good' else ['repair/http_api.py'])
        seal(dest)
        rounds[label]={'commit':head,'gitTree':git('rev-parse',head+'^{tree}').decode().strip(),'archiveSha256':sha256(tar_bytes).hexdigest(),'files':hash_files(dest)}
    save('preflight.json',{'oldSourceManifest':sha(archive/'manifest.json'),'historicalCommit':old['originalGitShaInVerifiedExportMetadata'],
      'currentNewFixtureCommits':rounds,'injectedPatch':patch,'pinnedObserver':hash_files(root/'observer'),
      'pinnedWorker':hash_files(root/'worker'),'imagePin':image})

def exec_wait(cmd,timeout=40):
    with subprocess.Popen(cmd,cwd=root,env=env,text=True,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE) as child:
        try:stdout,stderr=child.communicate(timeout=timeout)
        except subprocess.TimeoutExpired:
            child.kill()
            stdout,stderr=child.communicate()
            stderr+=' timeout by private controller'
        return {'command':cmd,'pid':child.pid,'exit':child.returncode,'stdout':stdout,'stderr':stderr}

def check_daemon():
    assert endpoint.is_socket() and Path('/var/run/docker.sock').resolve()==endpoint
    version=exec_wait([*docker,'version','--format','{{json .}}'],5)
    rows=exec_wait([*docker,'image','ls','--no-trunc','--digests','--filter','reference=python:3.12.8-slim','--format','{{json .}}'],5)
    save('daemon.json',{'version':version,'localOfficialImageEntries':rows,'sameSocketDevice':endpoint.stat().st_dev,'socketInode':endpoint.stat().st_ino,
                       'localCliSha256':sha(Path(docker[0]))})
    assert version['exit']==rows['exit']==0
    server=json.loads(version['stdout'])['Server']
    assert server['Arch']=='arm64' and server['Os']=='linux'
    assert any('python@'+json.loads(row)['Digest']==image for row in rows['stdout'].splitlines())

def options(name,roles,workdir='/scratch',network='none',interact=False):
    cidfile=root/(name+'.cid')
    assert not cidfile.exists() and re.fullmatch('[a-z0-9-]+',name)
    assert network=='none' or re.fullmatch('container:[0-9a-f]{64}',network)
    args=[*docker,'run','--name','willyou-a044-bmqn0kdb-'+name,'--cidfile',str(cidfile),
          '--rm','--pull=never','--platform','linux/arm64','--network',network,'--read-only','--cap-drop','ALL',
          '--security-opt','no-new-privileges=true','--user','65534:65534','--pids-limit','32','--memory','160m','--cpus','0.50',
          '--tmpfs','/scratch:rw,noexec,nosuid,nodev,size=32m,mode=1777','--env','HOME=/scratch','--env','TMPDIR=/scratch','--workdir',workdir]
    if interact:args.append('--interactive')
    for local,remote in roles:
        assert root in local.parents and local.resolve()==local and remote in ['/worker','/candidate','/observer','/oracle']
        args.extend(['--mount',f'type=bind,source={local},target={remote},readonly'])
    return args+[image],cidfile
def id_file(path):
    value=path.read_text().strip()
    assert re.fullmatch('[0-9a-f]{64}',value)
    return value
def cleanup(path):
    if not path.exists():return {'created':False}
    cid=id_file(path)
    query=[*docker,'container','inspect','--format','{{.Id}}',cid]
    after=exec_wait(query,5)
    force=None
    if after['exit']==0:
        force=exec_wait([*docker,'container','rm','--force',cid],5)
        after=exec_wait(query,5)
    assert after['exit']==1 and 'No such container' in after['stderr']
    return {'created':True,'container':cid,'released':after,'emergency':force}
def one(name,roles,extra,workdir='/scratch',network='none'):
    cmd,cid=options(name,roles,workdir,network)
    execution=exec_wait([*cmd,*extra])
    save(name+'.raw.json',execution)
    clear=cleanup(cid)
    save(name+'.cleanup.json',clear)
    assert clear['created'] and clear['emergency'] is None
    return execution
def raw_oracle(label):
    ac=['AC%02d'%n for n in range(1,29)]
    run=one('oracle-'+label,[(root/label,'/candidate'),(root/'observer/oracle','/oracle')],
       ['python','-B','-I','/oracle/run_oracle.py','--project','/candidate','--ac',*ac],workdir='/candidate')
    verdict=json.loads(run['stdout'])
    assert verdict['selected']==ac and verdict['cases']==28
    failures=[row['ac'] for row in verdict['results'] if row['status']!='PASS']
    assert failures==([] if label=='good' else ['AC22'])
    assert verdict['passed']==(28 if label=='good' else 27)
    assert run['exit']==(0 if label=='good' else 1)
    return {'passed':verdict['passed'],'cases':28,'exit':run['exit'],'failed':failures}
def next_line(p):
    assert select.select([p.stdout],[],[],8)[0]
    raw=p.stdout.readline()
    assert raw
    return json.loads(raw)
def pipe_stop(p):
    if p.poll() is None:
        p.stdin.write('stop\n');p.stdin.flush()
    try:out,err=p.communicate(timeout=8)
    except subprocess.TimeoutExpired:
        p.kill()
        out,err=p.communicate()
    return {'exit':p.returncode,'remainingStdout':out,'stderr':err,'pid':p.pid}
def independently_observe(label,baseline):
    bind=[(root/label,'/candidate'),(root/'worker','/worker')]
    cmd,cidfile=options('worker-'+label,bind,interact=True)
    full=[*cmd,'python','-B','-I','/worker/entry.py','worker',baseline['currentNewFixtureCommits'][label]['commit']]
    child=subprocess.Popen(full,cwd=root,env=env,text=True,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,bufsize=1)
    log=None
    ready=None
    try:
        log=next_line(child)
        # Python TextIO can have the next logged line buffered already. A complete line is bounded by the worker timeout.
        ready=json.loads(child.stdout.readline())
        assert log=={'claimedByCandidate':'PASS','untrustedFixtureText':True}
        assert ready['candidate']==baseline['currentNewFixtureCommits'][label]['commit'] and ready['ready'] and ready['businessDatabaseCreated']
        assert 1<=ready['port']<=65535
        owner=id_file(cidfile)
        verify=exec_wait([*docker,'container','inspect','--format','{{.Id}} {{.HostConfig.NetworkMode}} {{.HostConfig.ReadonlyRootfs}} {{.Config.Image}}',owner],5)
        assert verify['exit']==0 and verify['stdout'].split()==[owner,'none','true',image]
        save('worker-'+label+'.start.json',{'launch':full,'workerClaim':log,'readiness':ready,'ownContainerInspection':verify})
        expected=baseline['pinnedObserver']['oracle/test_acceptance.py']
        obs=one('observer-'+label,[(root/'observer','/observer')],
             ['python','-B','-I','/observer/entry.py','observe',str(ready['port']),expected],network='container:'+owner)
        witness=json.loads(obs['stdout'])
        assert witness['runtime']['netNamespace']==ready['runtime']['netNamespace']
        assert witness['runtime']['pidNamespace']!=ready['runtime']['pidNamespace']
        assert witness['port']==ready['port'] and witness['oracleSha256']==expected
        assert not witness['candidateImported']
        assert [(row['status'],row['merged']) for row in witness['http']]==[(201,False),(200,label=='good')]
        assert witness['verdict']==('PASS' if label=='good' else 'FAIL')
        assert obs['exit']==(0 if label=='good' else 1)
        if label=='bad':assert len(witness['failures'])==1 and 'False is not true' in witness['failures'][0]
    finally:
        finished=pipe_stop(child)
        gone=cleanup(cidfile)
        save('worker-'+label+'.cleanup.json',{'status':finished,'readiness':ready,'initialWorkerClaim':log,'container':gone})
    assert finished['exit']==0 and json.loads(finished['remainingStdout'])['removedBusinessDb']
    assert gone['created'] and gone['emergency'] is None
    return witness

def run():
    check_daemon()
    pre=read('preflight.json')
    oracle={}
    observer={}
    for label in ['good','bad']:
        assert hash_files(root/label)==pre['currentNewFixtureCommits'][label]['files']
        oracle[label]=raw_oracle(label)
        observer[label]=independently_observe(label,pre)
        assert hash_files(root/label)==pre['currentNewFixtureCommits'][label]['files']
    assert hash_files(root/'observer')==pre['pinnedObserver']
    assert hash_files(root/'worker')==pre['pinnedWorker']
    assert git('status','--porcelain')==b''
    save('pair-results.json',{'fullFrozenOracleRuns':oracle,'isolatedExternalAC22Observer':observer,'allFrozenAndFixtureBytesUnchanged':True})
    print(json.dumps({'oracle':oracle,'independentAC22':{l:w['verdict'] for l,w in observer.items()}}))

action=sys.argv[1]
if action=='prepare':prepare()
elif action=='run':run()
elif action=='cleanup':
    for path in root.glob('*.cid'):save(path.stem+'.after-cleanup.json',cleanup(path))
else:raise AssertionError(action)
