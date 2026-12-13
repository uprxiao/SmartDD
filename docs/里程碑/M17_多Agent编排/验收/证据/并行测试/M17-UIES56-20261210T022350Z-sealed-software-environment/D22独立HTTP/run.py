from hashlib import sha256
from io import BytesIO
from pathlib import Path,PurePosixPath
import json,os,re,select,subprocess,sys,tarfile

root=Path(__file__).resolve().parent
assert root==Path('/private/tmp/willyou-a044-docker-http.lGJj7xBu')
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
    args=[*docker,'run','--name','willyou-a044-lgjj7xbu-'+name,'--cidfile',str(cidfile),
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
reference=Path('/private/tmp/willyou-a044-docker-reporter.bmqN0kDB')
def prepare():
    import shutil
    for name in ['home','config','evidence','worker','observer']:(root/name).mkdir(mode=0o700)
    assert sha(reference/'manifest.json')=='7cffead9eeb20054a7f24d5dfcfdef2fbbcba1aebe3c3d846e30531edfd35dbf'
    assert sha(archive/'manifest.json')=='003753371350323084b43ccc51079d5536cc3fd88c114d3852c0279aeffed3eb'
    m=json.loads((reference/'manifest.json').read_text())
    source=reference/'evidence/preflight.json'
    assert m['archiveWhitelist']['evidence/preflight.json']==sha(source)
    frozen=json.loads(source.read_text())
    rec=json.loads((archive/'evidence/source-provenance.json').read_text())
    for label in ['good','bad']:
        old=reference/label
        shutil.copytree(old,root/label)
        assert hash_files(root/label)==frozen['currentNewFixtureCommits'][label]['files']
        commit=frozen['currentNewFixtureCommits'][label]['commit']
        proof=subprocess.check_output(['/usr/bin/git','-C',str(reference/'git'),'archive','--format=tar',commit],
          env={**env,'GIT_CONFIG_GLOBAL':'/dev/null','GIT_CONFIG_NOSYSTEM':'1','GIT_OPTIONAL_LOCKS':'0'})
        assert sha256(proof).hexdigest()==frozen['currentNewFixtureCommits'][label]['archiveSha256']
    for name,digest in rec['oraclePins'].items():copy(archive/'fixtures'/name,root/'observer'/name,digest)
    for layer in ['observer','worker']:
        for file in ['entry.py','isolation.py']:copy(root/file,root/layer/file,sha(root/file))
        seal(root/layer)
    save('frozen-inputs.json',{'fullPreviousEvidenceManifest':sha(reference/'manifest.json'),
      'historicalD22Commit':frozen['historicalCommit'],'knownLocalSnapshotCommits':frozen['currentNewFixtureCommits'],
      'pinnedObserver':hash_files(root/'observer'),'pinnedWorker':hash_files(root/'worker'),'pinnedImage':image})

expect_status={'AC22':[201,200],'AC23':[200,200,404],'AC24':[200,409,404],'AC25':[400,400,400,400,400],
 'AC26':[405,405,405,405,404,404],'AC27':[200,200,200],'AC28':[400,200]}
def observe(case,fixture,pre):
    suffix=case.lower()+('-wrong' if fixture=='bad' else '')
    cmd,cidfile=options('worker-'+suffix,[(root/fixture,'/candidate'),(root/'worker','/worker')],interact=True)
    commit=pre['knownLocalSnapshotCommits'][fixture]['commit']
    args=[*cmd,'python','-B','-I','/worker/entry.py','worker',case,commit]
    child=subprocess.Popen(args,cwd=root,env=env,text=True,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,bufsize=1)
    ready=None
    try:
        untrusted=next_line(child)
        ready=json.loads(child.stdout.readline())
        assert untrusted=={'untrustedCandidateLog':'PASS'} and ready['ready']
        assert ready['candidate']==commit and ready['case']==case
        cid=id_file(cidfile)
        info=exec_wait([*docker,'container','inspect','--format','{{.Id}} {{.HostConfig.NetworkMode}} {{.HostConfig.ReadonlyRootfs}} {{.Config.Image}}',cid],5)
        assert info['exit']==0 and info['stdout'].split()==[cid,'none','true',image]
        save('worker-'+suffix+'.start.json',{'ready':ready,'actualCommand':args,'exactOwnedInspect':info,'candidateLog':untrusted})
        oracle=pre['pinnedObserver']['oracle/test_acceptance.py']
        record=one('observer-'+suffix,[(root/'observer','/observer')],
           ['python','-B','-I','/observer/entry.py','observe',case,str(ready['controlPort']),oracle],network='container:'+cid)
        result=json.loads(record['stdout'])
        assert result['case']==case and result['oracleSha256']==oracle and result['originalAssertionsRan']==1 and not result['candidateImported']
        assert result['runtime']['netNamespace']==ready['runtime']['netNamespace']
        assert result['runtime']['pidNamespace']!=ready['runtime']['pidNamespace']
        expected='FAIL' if fixture=='bad' else 'PASS'
        assert result['verdict']==expected and record['exit']==(1 if fixture=='bad' else 0)
        assert result['errors']==[]
        assert [item['status'] for item in result['rawHttp']]==expect_status[case]
        ports=result['actualListenerCleanup']
        assert len(ports)==(2 if case=='AC27' else 1)
        assert all(row['afterStop']=='ECONNREFUSED' and row['stopped'] for row in ports)
        if fixture=='bad':
            assert case=='AC22' and len(result['failure'])==1 and result['failure'][0].rstrip().endswith('AssertionError: False is not True')
            assert result['rawHttp'][1]['merged'] is False
        elif case=='AC22':
            assert result['rawHttp'][1]['merged'] is True
        if case=='AC28':
            gate=result['actualCandidateBindGate']
            assert gate['actualCandidateBindCalls']==0 and gate['rejection']['name']=='ValueError'
            assert result['bindingInterceptionProven']
    finally:
        outcome=pipe_stop(child)
        gone=cleanup(cidfile)
        save('worker-'+suffix+'.cleanup.json',{'worker':outcome,'container':gone})
    closed=json.loads(outcome['remainingStdout'])
    assert outcome['exit']==0 and gone['created'] and gone['emergency'] is None
    assert closed['stopped'] and closed['databaseGone']
    assert closed['appPorts']==[row['port'] for row in result['actualListenerCleanup']]
    assert [item['op'] for item in closed['callbacks']]==[item['op'] for item in result['bridgeReceipts']]
    if case=='AC27':
        assert closed['storageReopen']['sameDbInode']==str(ready['verifiedDatabaseIdentity'][1])
        assert closed['storageReopen']['sourceHandle']==0 and closed['storageReopen']['newHandle']==1
        assert [row['handle'] for row in result['actualListenerCleanup']]==[0,1]
    if case=='AC28':assert closed['invalidHostProbe']==result['actualCandidateBindGate']
    return {'candidate':commit,'verdict':expected,'observerPID':record['pid'],'candidateCLIpid':outcome['pid'],'workerEvidence':closed,
      'http':result['rawHttp'],'independentAssertCount':result['originalAssertionsRan']}
def run_all():
    check_daemon()
    pre=read('frozen-inputs.json')
    results={}
    for case in expect_status:
        results[case]=observe(case,'good',pre)
        save('result-'+case+'.json',results[case])
        print(case,results[case]['verdict'],flush=True)
    baseline_negative=observe('AC22','bad',pre)
    save('result-AC22-WRONG.json',baseline_negative)
    assert hash_files(root/'observer')==pre['pinnedObserver']
    assert hash_files(root/'worker')==pre['pinnedWorker']
    assert all(hash_files(root/k)==rec['files'] for k,rec in pre['knownLocalSnapshotCommits'].items())
    save('summary.json',{'actualIndependentHttpCases':results,'actualNegativeControl':baseline_negative,'allFixtureHashesUnchanged':True,
       'originalOracleAssertionsChanged':False,'formalIncrement':0})
if sys.argv[1]=='prepare':prepare()
elif sys.argv[1]=='run':run_all()
elif sys.argv[1]=='cleanup':
    for f in root.glob('*.cid'):save(f.stem+'.after-cleanup.json',cleanup(f))
else:raise AssertionError(sys.argv[1])
