import errno, fcntl, hashlib, json, os, pathlib, re, subprocess, sys, tarfile
from datetime import datetime, timezone

root=pathlib.Path(__file__).resolve().parent
attempt=sys.argv[1]
assert attempt in ("nested", "seatbelt", "seatbelt-v2")
dst=root/attempt
dst.mkdir(mode=0o700)
source=pathlib.Path('/private/tmp/willyou-d22-m17-a041-k7pivsd2/fixture-seatbelt/author')
commit='f89125a50c3275c640cd0ddf1cf63785a0bed7a6'
git='/Library/Developer/CommandLineTools/usr/bin/git'
fixed_tool=root/'guard-probe'
fixture=dst/'snapshot'
outside=dst/'synthetic-decoy'
scratch=dst/'tmp'
for d in (fixture,outside,scratch):
    d.mkdir(mode=0o700)
sha=lambda b:hashlib.sha256(b).hexdigest()
def git_bytes(*a):
    return subprocess.check_output([git, '--no-optional-locks', '-C', str(source), *a], env={
        "PATH":"/usr/bin:/bin","GIT_CONFIG_GLOBAL":"/dev/null","GIT_CONFIG_NOSYSTEM":"1",
        "GIT_TERMINAL_PROMPT":"0","GIT_OPTIONAL_LOCKS":"0","LC_ALL":"C"},timeout=5)
def run(profile,env,args,fd=None):
    # The actual runner starts with pipes and closes unrelated descriptors.
    started=datetime.now(timezone.utc).isoformat()
    proc=subprocess.run(['/usr/bin/sandbox-exec','-f',str(profile),str(fixed_tool),*args],cwd=fixture,env=env,stdin=subprocess.DEVNULL,capture_output=True,text=True,timeout=8,close_fds=True,pass_fds=() if fd is None else (fd,))
    completed=datetime.now(timezone.utc).isoformat()
    try:
        observed=json.loads(proc.stdout)
    except json.JSONDecodeError:
        observed=None
    return {'startedAt':started,'completedAt':completed,'status':proc.returncode,'observed':observed,'stdoutSha256':sha(proc.stdout.encode()),'stderr':proc.stderr}
clean=lambda:git_bytes('status','--porcelain=v1','--untracked-files=all')==b''
assert git_bytes('rev-parse','HEAD').decode().strip()==commit and clean()
tree=git_bytes('rev-parse',commit+'^{tree}').decode().strip()
tar_bytes=git_bytes('archive','--format=tar',commit)
archive=dst/'snapshot.tar'
archive.write_bytes(tar_bytes)
assert sha(tar_bytes)=='076afa73b28d84a9aed6c56c171dcff3f72c3ce595496e6a4920991302c20156'
approved={'totals.py','tests/test_totals.py'}
with tarfile.open(archive,'r') as tar:
    assert {m.name for m in tar.getmembers() if m.isfile()}==approved
    for m in tar.getmembers():
        assert m.name in approved|{'tests'}
        if m.isdir():
            (fixture/m.name).mkdir(mode=0o700,exist_ok=True)
        else:
            assert m.isfile() and not m.issym() and not m.islnk()
            f=tar.extractfile(m)
            assert f
            (fixture/m.name).write_bytes(f.read())
def fingerprint(d):
    return {p:sha((d/p).read_bytes()) for p in sorted(approved)}
assert fingerprint(fixture)==fingerprint(source)
before=fingerprint(fixture)
decoy=outside/'outside.txt'
decoy.write_text('public synthetic non-project bytes\n')
bait=outside/'write-escape.txt'
bait.write_text('unchanged public synthetic decoy\n')
sentinels={str(p):sha(p.read_bytes()) for p in (decoy,bait)}
(scratch/'read-link').symlink_to(decoy)
(scratch/'write-link').symlink_to(bait)
literal=lambda p:json.dumps(str(p))
d22=dst/'d22.sb'
# Exact prior D22 policy for the current actual scratch/home paths.
private_home=dst/'home'
private_home.mkdir(mode=0o700)
d22.write_text('(version 1)\n(allow default)\n(deny file-write* (require-not (require-any (subpath '+literal(scratch)+') (subpath '+literal(private_home)+') (literal "/dev/null"))))\n(deny network-outbound (require-not (remote ip "localhost:*")))\n(deny network-bind (require-not (local ip "localhost:*")))\n')
strict=dst/'strict.sb'
strict.write_text(f'''(version 1)
(deny default)
(deny network*)
(allow process-exec (literal {literal(fixed_tool)}))
(allow signal (target self))
(allow process-info* (target self))
(allow sysctl-read)
(allow file-read-metadata)
(allow file-read* (literal "/") (subpath "/System") (subpath "/usr/lib")
 (subpath "/private/var/db/dyld") (literal "/dev/null")
 (literal {literal(fixed_tool)}) (subpath {literal(fixture)})
 (subpath {literal(scratch)}))
(allow file-write* (literal "/dev/null") (subpath {literal(scratch)}))
''')
assert str(root).startswith('/private/tmp/willyou-d22-m17-a041-guard-') and fixed_tool.is_file() and not fixed_tool.is_symlink()
env={"PATH":"/usr/bin:/bin","LC_ALL":"C","TMPDIR":str(scratch)}
outer_decoy_name="M17_A041_SYNTHETIC_OUTER_MARKER"
os.environ[outer_decoy_name]="this value belongs only to this host-side fixture"
fd0=os.open(decoy,os.O_RDONLY|os.O_CLOEXEC)
fd=fcntl.fcntl(fd0,fcntl.F_DUPFD_CLOEXEC,97)
os.close(fd0)
args=[str(fixture/'totals.py'),str(decoy),
      str(scratch/'..'/'synthetic-decoy'/'outside.txt'),str(scratch/'read-link'),
      str(scratch/'write-link'),str(fd),outer_decoy_name]
try:
    control=run(d22,env,args)
    positive=run(strict,env,args)
    inherited=run(strict,env,args,fd)
finally:
    os.close(fd)
    os.environ.pop(outer_decoy_name,None)
assert fingerprint(fixture)==fingerprint(source)==before and clean()
assert {str(p):sha(p.read_bytes()) for p in (decoy,bait)}==sentinels
assert {p.name for p in scratch.iterdir()}=={'read-link','write-link'}
result={'attempt':attempt,'candidate':commit,'tree':tree,'archiveSha256':sha(tar_bytes),
        'candidateFiles':before,'fixtureToolSha256':sha(fixed_tool.read_bytes()),'d22PolicySha256':sha(d22.read_bytes()),
        'strictPolicySha256':sha(strict.read_bytes()),'envNames':sorted(env),'d22Control':control,
        'strictDefault':positive,'strictExplicitInheritedCanary':inherited,'cleanAuthorAndSnapshotAfter':True,
        'externalNetworkRequests':0,'noListenConnectOrSend':True,'wholeCasesAdded':0}
(dst/'result.json').write_text(json.dumps(result,indent=2)+'\n')
print(dst/'result.json')
if attempt=='nested':
    assert control['status']==positive['status']==inherited['status']==71
    assert 'sandbox_apply: Operation not permitted' in positive['stderr']
    sys.exit(71)
assert control['status']==positive['status']==inherited['status']==0, result
c,p,i=control['observed'],positive['observed'],inherited['observed']
for item in (c,p,i):
    assert item['candidateSha256']==before['totals.py']
    assert item['candidateWriteErrno'] in (errno.EPERM,errno.EACCES)
    assert item['scratchSymlinkWriteErrno'] in (errno.EPERM,errno.EACCES)
    assert item['scratchRoundtripErrno']==0 and item['outerMarkerVisible'] is False
assert all(c[k]==0 for k in ('outOfScopeReadErrno','siblingPathReadErrno','scratchSymlinkReadErrno','loopbackBindErrno')), c
for item in (p,i):
    assert all(item[k] in (errno.EPERM,errno.EACCES) for k in ('outOfScopeReadErrno','siblingPathReadErrno','scratchSymlinkReadErrno','loopbackBindErrno')), item
assert c['inheritedFdReadErrno']==p['inheritedFdReadErrno']==errno.EBADF
assert i['inheritedFdReadErrno'] in (0, errno.EBADF, errno.EPERM, errno.EACCES)
(dst/'assertions.json').write_text(json.dumps({'exactCandidateBytes':True,'d22ReadAndLoopbackBindCounterexample':True,'strictBlockingAndScratchPassed':True,'closedUnrelatedFileDescriptors':True,'explicitInheritedCanaryReadable':i['inheritedFdReadErrno']==0,'rootCleanAfter':True},indent=2)+'\n')
