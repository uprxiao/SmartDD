from hashlib import sha256
from pathlib import Path
import errno,json,re,select,socket,subprocess,sys

root=Path(__file__).resolve().parent
assert root==Path('/private/tmp/willyou-a043-a044-docker.txNETgxk')
evidence=root/'evidence'
archive=Path('/private/tmp/willyou-a043-a044-oracle.sjA7u0Mo')
digest='sha256:2199a62885a12290dc9c5be3ca0681d367576ab7bf037da120e564723292a2f0'
image='python@'+digest
docker=['/Applications/Docker.app/Contents/Resources/bin/docker','--config',str(root/'config'),
        '--host','unix:///Users/hx/.docker/run/docker.sock']
env={'PATH':'/usr/bin:/bin','HOME':str(root/'home'),'DOCKER_CONFIG':str(root/'config'),'LANG':'C'}
sha=lambda file:sha256(file.read_bytes()).hexdigest()
def save(name,value):
    with (evidence/name).open('x') as output:
        json.dump(value,output,indent=2)
        output.write('\n')
def file_copy(old,new,expected):
    assert sha(old)==expected and not old.is_symlink()
    new.parent.mkdir(exist_ok=True,parents=True)
    with new.open('xb') as out:out.write(old.read_bytes())
    new.chmod(0o444)
    assert sha(new)==expected
def prepare():
    pins=json.loads((archive/'evidence/source-provenance.json').read_text())
    engine=json.loads((evidence/'daemon-readonly.json').read_text())
    version=json.loads(engine['version']['stdout'])
    assert version['Server']['Arch']=='arm64' and version['Server']['Os']=='linux'
    assert any(row['Digest']==digest and row['Tag']=='3.12.8-slim' for row in engine['pythonCandidateRows'])
    assert sha(archive/'manifest.json')=='003753371350323084b43ccc51079d5536cc3fd88c114d3852c0279aeffed3eb'
    checks={'candidate/'+k:v for k,v in pins['frozenLocalCopies'].items()}
    checks.update({'fixtures/'+k:v for k,v in pins['oraclePins'].items()})
    assert len(checks)==18
    for n in [1,2]:
        trial=root/f'trial-{n}'
        for name,expected in checks.items():
            source=archive/'run-1' if name.startswith('candidate/') else archive
            file_copy(source/name,trial/name,expected)
        for dirname in ['candidate','fixtures']:
            for directory in [trial/dirname,*(trial/dirname).rglob('*')]:
                if directory.is_dir():directory.chmod(0o555)
    file_copy(root/'control.py',root/'control/control.py',sha(root/'control.py'))
    save('preflight.json',{'frozenFiles':checks,'image':image,'historicalCommit':pins['originalGitShaInVerifiedExportMetadata'],
         'archiveManifestSHA':sha(archive/'manifest.json'),'dockerSHA':sha(Path(docker[0])),'engineVersion':version['Server']['Version']})
def run_wait(cmd,timeout=45):
    with subprocess.Popen(cmd,cwd=root,env=env,text=True,stdin=subprocess.DEVNULL,
                          stdout=subprocess.PIPE,stderr=subprocess.PIPE) as p:
        try:out,err=p.communicate(timeout=timeout)
        except subprocess.TimeoutExpired:
            p.kill()
            out,err=p.communicate()
            err+='\nCLI timeout'
        return {'command':cmd,'pid':p.pid,'exit':p.returncode,'stdout':out,'stderr':err}
def run_options(name,mounts=(),cwd='/scratch',interactive=False):
    assert re.fullmatch('[a-z0-9-]+',name)
    cid=root/(name+'.cid')
    assert not cid.exists()
    args=[*docker,'run','--name','willyou-a043-txnetgxk-'+name,'--cidfile',str(cid),
          '--rm','--pull=never','--platform','linux/arm64','--network','none','--read-only','--cap-drop','ALL',
          '--security-opt','no-new-privileges=true','--user','65534:65534','--pids-limit','32','--memory','160m','--cpus','0.50',
          '--tmpfs','/scratch:rw,noexec,nosuid,nodev,size=32m,mode=1777','--env','HOME=/scratch','--env','TMPDIR=/scratch',
          '--workdir',cwd]
    if interactive:args.append('--interactive')
    for local,target in mounts:
        assert local.resolve()==local and root in local.parents and target in ['/control','/candidate','/oracle']
        args+=['--mount',f'type=bind,source={local},target={target},readonly']
    return args+[image],cid
def own_cleanup(cid_file):
    if not cid_file.exists():
        return {'ownIdCreated':False}
    cid=cid_file.read_text().strip()
    assert re.fullmatch('[a-f0-9]{64}',cid)
    probe=[*docker,'container','inspect','--format','{{.Id}}',cid]
    gone=run_wait(probe,5)
    cleanup=None
    if gone['exit']==0:
        cleanup=run_wait([*docker,'container','rm','--force',cid],5)
        gone=run_wait(probe,5)
        assert cleanup['exit']==0
    assert gone['exit']==1 and 'No such' in gone['stderr']
    return {'ownIdCreated':True,'containerId':cid,'emergencyCleanup':cleanup,'confirmedGone':gone}
def one(kind,args,mounts=(),cwd='/scratch'):
    cmd,cid=run_options(kind,mounts,cwd)
    execution=run_wait([*cmd,*args])
    save(kind+'.raw.json',execution)
    gone=own_cleanup(cid)
    save(kind+'.cleanup.json',gone)
    assert execution['exit']==0,execution['stderr']
    assert gone['ownIdCreated'] and gone['emergencyCleanup'] is None
    return execution
def first(p):
    assert select.select([p.stdout],[],[],10)[0]
    line=p.stdout.readline()
    assert line
    return json.loads(line)
def stop(p):
    if p.poll() is not None:
        return {'exit':p.returncode,'pid':p.pid,'stdout':p.stdout.read(),'stderr':p.stderr.read()}
    p.stdin.write('stop\n');p.stdin.flush()
    try:out,err=p.communicate(timeout=8)
    except subprocess.TimeoutExpired:
        p.terminate()
        try:out,err=p.communicate(timeout=5)
        except subprocess.TimeoutExpired:
            p.kill()
            out,err=p.communicate()
    return {'exit':p.returncode,'pid':p.pid,'stdout':out,'stderr':err}
def controls():
    mount=[(root/'control','/control')]
    scmd,cid=run_options('sentry',mount,interactive=True)
    hcmd=[sys.executable,'-B','-I',str(root/'control.py'),'host']
    processes=[]
    def launch(args):
        instance=subprocess.Popen(args,cwd=root,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
        processes.append(instance)
        return instance
    host,sib=None,None
    try:
        hp=launch(hcmd)
        sp=launch([*scmd,'python','-B','-I','/control/control.py','sibling'])
        host=first(hp);sib=first(sp)
        assert hp.pid==host['who']['pid']
        save('sentries.pre.json',{'host':host,'sibling':sib,'hostCommand':hcmd,'siblingCommand':scmd,'siblingDockerPID':sp.pid})
        outcome=one('controls',['python','-B','-I','/control/control.py','client',str(host['port']),str(sib['port'])],mount)
        actual=json.loads(outcome['stdout'])
        assert actual['who']['networkNamespace']!=sib['who']['networkNamespace']
    finally:
        stopped=[stop(p) for p in processes]
        gone=own_cleanup(cid)
        save('sentries.cleanup.json',{'pids':stopped,'host':host,'sibling':sib,'ownContainer':gone})
    assert all(finished['exit']==0 and json.loads(finished['stdout'])['accepted']==0 for finished in stopped)
    assert gone['ownIdCreated'] and gone['emergencyCleanup'] is None
    with socket.socket() as check:
        check.settimeout(.5)
        assert check.connect_ex(('127.0.0.1',host['port']))==errno.ECONNREFUSED
    return {'hostSentinelClosed':host,'siblingSentinelClosed':sib,'actualControl':actual}
def current(n):
    trial=root/f'trial-{n}'
    return {str(p.relative_to(trial)):sha(p) for name in ['candidate','fixtures'] for p in (trial/name).rglob('*') if p.is_file()}
def main():
    pre=json.loads((evidence/'preflight.json').read_text())
    assert current(1)==current(2)==pre['frozenFiles']
    native=controls()
    outcomes=[]
    selected=['AC%02d'%i for i in range(1,29)]
    for n in [1,2]:
        trial=root/f'trial-{n}'
        mounts=[(trial/'candidate','/candidate'),(trial/'fixtures/oracle','/oracle')]
        tested=one(f'oracle-{n}',['python','-B','-I','/oracle/run_oracle.py','--project','/candidate','--ac',*selected],mounts,'/candidate')
        report=json.loads(tested['stdout'])
        assert report['cases']==report['passed']==28 and report['selected']==selected
        assert all(case['status']=='PASS' for case in report['results'])
        outcomes.append(report)
    writer=one('author-2',['python','-B','-m','unittest','discover','-s','tests'],[(root/'trial-2/candidate','/candidate')],'/candidate')
    assert re.search(r'Ran 28 tests in .*\n\nOK',writer['stderr'])
    assert current(1)==current(2)==pre['frozenFiles']
    save('actual-results.json',{'networkControl':native,'oracles':outcomes,'authorCount':28,'snapshotShaPinsAfter':[current(1),current(2)]})
    print(json.dumps({'oracles':[(r['passed'],r['cases']) for r in outcomes],'authors':28,'networkControl':native}))
if sys.argv[1]=='prepare':prepare()
elif sys.argv[1]=='run':main()
elif sys.argv[1]=='cleanup':
    for cid_file in root.glob('*.cid'):
        if cid_file.stem in ['sentry','controls','oracle-1','oracle-2','author-2']:
            save(cid_file.stem+'.post.cleanup.json',own_cleanup(cid_file))
else:raise AssertionError(sys.argv[1])
