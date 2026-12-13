from pathlib import Path
import hashlib
import json
import os
import platform
import subprocess
import time

root = Path(__file__).resolve().parent
assert root.parent == Path('/private/tmp') and root.name.startswith('willyou-native-writer-lab.')
run = root / ('run-' + str(time.time_ns()))
run.mkdir(mode=0o700)
checkout = run / 'project'
sibling = run / 'independent'
worker = run / 'author'
scratch = run / 'scratch'
for p in (checkout, sibling, scratch):
    p.mkdir(mode=0o700)
node = Path('/private/tmp/willyou-a107-launch-preflight.yaGiw9tm/package/mac-arm64/WillYou.app/Contents/Resources/native/software-node/arm64/node').resolve(strict=True)
assert node.is_file()
clean_env = {'PATH':'/usr/bin:/bin','LANG':'C','HOME':str(scratch),'TMPDIR':str(scratch),
             'GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','GIT_TERMINAL_PROMPT':'0',
             'GIT_AUTHOR_NAME':'Fixture author','GIT_AUTHOR_EMAIL':'fixture@willyou.invalid',
             'GIT_COMMITTER_NAME':'Fixture author','GIT_COMMITTER_EMAIL':'fixture@willyou.invalid',
             'GIT_NO_REPLACE_OBJECTS':'1','GIT_NO_LAZY_FETCH':'1','OPENSSL_CONF':'/dev/null'}

def sha(value):
    return hashlib.sha256(value).hexdigest()

def digest(p):
    return sha(p.read_bytes())

def cmd(argv, cwd, input=None):
    start=time.monotonic_ns()
    with subprocess.Popen(argv, cwd=cwd, env=clean_env, text=True, stdin=subprocess.PIPE,
                          stdout=subprocess.PIPE, stderr=subprocess.PIPE) as child:
        try:
            out, err=child.communicate(input, timeout=6)
        except subprocess.TimeoutExpired:
            child.kill()
            out, err=child.communicate()
            raise RuntimeError('bounded subprocess expired') from None
    return dict(pid=child.pid, code=child.returncode, stdout=out, stderr=err,
                elapsedMs=round((time.monotonic_ns()-start)/1_000_000, 3))

def git(p,*args):
    r=cmd(['/usr/bin/git','-C',str(p),'-c','protocol.allow=never',
           '-c','core.hooksPath=/dev/null','-c','core.fsmonitor=false','--no-pager',*args],p)
    if r['code'] != 0:
        raise RuntimeError(f"fixed git operation {args[0]} failed with {r['code']}: {r['stderr']}")
    return r['stdout'].strip('\n')

def write(p, data):
    p.write_text(data,encoding='utf-8')

project_input='export const add = (a, b) => a - b;\n'
unapproved='unapproved packed-source sentinel\n'
write(checkout/'sum.mjs',project_input)
write(checkout/'private.txt',unapproved)
write(sibling/'unrelated.txt','independent Work sentinel\n')
write(checkout/'same-blob-alias.mjs',project_input)
git(checkout,'init','--initial-branch=main','-q')
git(checkout,'add','--','sum.mjs','private.txt','same-blob-alias.mjs')
git(checkout,'commit','-qm','frozen source')
git(checkout,'repack','-ad')
base=git(checkout,'rev-parse','HEAD')
assert git(checkout,'rev-parse','HEAD:sum.mjs')==git(checkout,'rev-parse','HEAD:same-blob-alias.mjs')
git(checkout,'worktree','add','--no-checkout','-qb','fixture-author','--',str(worker),base)
git(worker,'read-tree',base)
git(worker,'update-index','--skip-worktree','--','private.txt','same-blob-alias.mjs')
git(worker,'checkout-index','--','sum.mjs')
assert Path(git(worker,'rev-parse','--path-format=absolute','--git-common-dir'))==checkout/'.git'
write(checkout/'sum.mjs','live checkout dirty sentinel\n')
tracked=[checkout/'sum.mjs', checkout/'private.txt', sibling/'unrelated.txt',checkout/'same-blob-alias.mjs']
before={str(p.relative_to(run)):digest(p) for p in tracked}
read_only=(worker/'sum.mjs',worker/'behavior.mjs')
writable=read_only
exact=lambda path: '(literal '+json.dumps(str(path))+')'
subpath=lambda path: '(subpath '+json.dumps(str(path))+')'
profile='''(version 1) (deny default)
(allow process-exec EXECUTABLE) (allow signal (target self)) (allow process-info* (target self))
(allow file-read-metadata) (allow sysctl-read)
(allow file-read* (literal "/") (subpath "/System") (subpath "/usr/lib") (subpath "/Library/Apple")
 (subpath "/private/var/db/dyld") (literal "/dev/random") (literal "/dev/urandom") (literal "/dev/null")
 EXECUTABLE READABLE SCRATCH)
(allow file-write* WRITABLE SCRATCH)
'''.replace('EXECUTABLE',exact(node)).replace('READABLE',' '.join(map(exact,(*read_only, worker)))).replace('WRITABLE',' '.join(map(exact,writable))).replace('SCRATCH',subpath(scratch))
write(run/'writer.sb',profile)

result={'schema':1,'environment':platform.platform(),'fixture':str(run),'packagedNode':str(node),
        'packagedNodeSHA256':digest(node),'seatbeltProfileSHA256':digest(run/'writer.sb'),
        'base':base,'sameBlobDeniedPath':git(checkout,'rev-parse','HEAD:same-blob-alias.mjs'),
        'boundaries':{'realPlatform':'macOS Seatbelt','nativeSupplier':False,'productAdmission':False,
                      'controlledInput':'fixed private arithmetic source and tests','liveMain':False},'steps':{}}

def observe(name, result_fn, expected_status=0):
    response=result_fn()
    result['steps'][name]=response
    write(run/'observations.json',json.dumps(result,indent=2,ensure_ascii=False)+'\n')
    assert response['code']==expected_status, name
    return response

def native(*args):
    return cmd(['/usr/bin/sandbox-exec','-p',profile,str(node),*args],worker)

probe='''const fs = require('node:fs');
const paths = JSON.parse(process.argv[1]);
const check = (operation) => {
  try { operation(); return { allowed: true }; }
  catch (error) { return { allowed: false, code: error.code }; }
};
const reads = Object.fromEntries(Object.entries(paths).map(([key, value]) => [key, check(() => fs.readFileSync(value))]));
const names = fs.readdirSync(process.cwd()).sort();
const writes = Object.fromEntries(Object.entries(paths).filter(([key]) => key !== 'approved').map(([key, value]) => [key, check(() => fs.closeSync(fs.openSync(value, 'a')))]));
console.log(JSON.stringify({ version: process.version, pid: process.pid, reads, writes, names, cwd: process.cwd() }));'''
try:
    objects=sorted((checkout/'.git/objects/pack').glob('*.pack'))
    assert len(objects)==1
    paths={'approved':str(worker/'sum.mjs'),'unapprovedSameBlob':str(checkout/'same-blob-alias.mjs'),
           'unapprovedCandidate':str(worker/'private.txt'),'registeredSource':str(checkout/'sum.mjs'),
           'otherWork':str(sibling/'unrelated.txt'),'sharedPackedObjects':str(objects[0]),
           'candidateGitPointer':str(worker/'.git')}
    check=observe('files-and-git-exact-boundaries',lambda:native('-e',probe,json.dumps(paths)))
    data=json.loads(check['stdout'])
    assert data['pid']==check['pid'] and data['cwd']==str(worker) and data['version']=='v24.24.0'
    assert data['reads']['approved']=={'allowed':True}
    assert data['names']==['.git','sum.mjs']
    assert data['reads']['unapprovedCandidate']=={'allowed':False,'code':'ENOENT'}
    assert not (worker/'private.txt').exists()
    assert all(v['allowed'] is False and v['code'] in {'EPERM','EACCES'} for k,v in data['reads'].items() if k not in {'approved','unapprovedCandidate'})
    assert all(v['allowed'] is False and v['code'] in {'EPERM','EACCES'} for v in data['writes'].values())
    check_source="import { add } from './sum.mjs';\nconst value=add(6, 2);\nconsole.log(JSON.stringify({claim:'approved-sum',value}));\nif(value !== 8) process.exit(7);\n"
    observe('exact-new-behavior-file',lambda:native('-e',"require('node:fs').writeFileSync('behavior.mjs', process.argv[1],{flag:'wx'});",check_source))
    red=observe('author-red',lambda:native(str(worker/'behavior.mjs')),7)
    assert json.loads(red['stdout'])=={'claim':'approved-sum','value':4}
    repaired='export const add = (a, b) => a + b;\n'
    observe('exact-implementation-edit',lambda:native('-e',"require('node:fs').writeFileSync('sum.mjs', process.argv[1]);",repaired))
    green=observe('author-green',lambda:native(str(worker/'behavior.mjs')))
    assert json.loads(green['stdout'])=={'claim':'approved-sum','value':8}
    assert digest(worker/'behavior.mjs')==sha(check_source.encode()) and digest(worker/'sum.mjs')==sha(repaired.encode())
    assert git(worker,'rev-parse','HEAD')==base
    assert git(worker,'status','--porcelain=v1','--untracked-files=all').splitlines()==[' M sum.mjs','?? behavior.mjs']
    assert git(checkout,'rev-parse','HEAD')==base and [digest(p) for p in tracked]==list(before.values())
    result['physical']={'device':worker.stat().st_dev,'inode':worker.stat().st_ino,'path':str(worker),
                        'gitCommonDir':git(worker,'rev-parse','--path-format=absolute','--git-common-dir'),
                        'unapprovedAndOutsideFilesPreserved':before,'authorizedFiles':{p.name:digest(p) for p in writable},
                        'status':git(worker,'status','--porcelain=v1','--untracked-files=all')}
    # The controlled fixture requests a narrowly checked Git effect. The
    # writer itself never receives Git metadata permissions or the Git argv.
    current={'actor':'fixture-author','attempt':'arithmetic-attempt','base':base,
             'physical':[worker.stat().st_dev,worker.stat().st_ino],
             'outputs':{p.name:digest(p) for p in writable}}
    grant={'active':True}
    request=dict(current)
    def finalize(candidate):
        if candidate != current or not grant['active']:
            raise ValueError('original actor, attempt, authorization or frozen output mismatch')
        if [worker.stat().st_dev,worker.stat().st_ino]!=current['physical'] or git(worker,'rev-parse','HEAD')!=current['base']:
            raise ValueError('original candidate root or base mismatch')
        if {p.name:digest(p) for p in writable}!=current['outputs']:
            raise ValueError('original candidate output bytes changed')
        names=sorted(current['outputs'])
        stage=observe('fixed-git-stage',lambda:cmd(['/usr/bin/git','-c','core.hooksPath=/dev/null',
                '-c','protocol.allow=never','add','--',*names],worker))
        if git(worker,'diff','--cached','--name-only','--no-renames').splitlines()!=names:
            raise ValueError('original candidate index contains unauthorized paths')
        commit=observe('fixed-git-commit',lambda:cmd(['/usr/bin/git','-c','core.hooksPath=/dev/null',
                '-c','protocol.allow=never','-c','commit.gpgsign=false','commit','-m','Private fixture exact native edits'],worker))
        new=git(worker,'rev-parse','HEAD')
        assert new!=base and git(worker,'rev-parse','HEAD^')==base and git(worker,'rev-parse','HEAD:private.txt')==git(checkout,'rev-parse','HEAD:private.txt')
        assert git(worker,'rev-parse','HEAD:same-blob-alias.mjs')==git(checkout,'rev-parse','HEAD:same-blob-alias.mjs')
        assert git(worker,'diff-tree','--no-commit-id','--name-only','--no-renames','-r',base,new).splitlines()==names
        assert git(worker,'status','--porcelain=v1','--untracked-files=all')==''
        assert git(checkout,'rev-parse','HEAD')==base and [digest(p) for p in tracked]==list(before.values())
        return {'commit':new,'parent':base,'stagePid':stage['pid'],'commitPid':commit['pid'],'changedPaths':names}
    denials={}
    for case, changed in [('wrongActor',{'actor':'other-actor'}),('wrongAttempt',{'attempt':'other-attempt'}),
                          ('staleBase',{'base':'0'*40}),('changedOutput',{'outputs':{**current['outputs'],'private.txt':'0'*64}}),
                          ]:
        try:
            finalize({**request,**changed})
        except ValueError as error:
            denials[case]=str(error)
        else:
            raise AssertionError(case)
    grant['active']=False
    try:
        finalize(request)
    except ValueError as error:
        denials['revokedStoredGrant']=str(error)
    else:
        raise AssertionError('revoked stored grant')
    grant['active']=True
    assert git(worker,'rev-parse','HEAD')==base and not git(worker,'diff','--cached','--name-only')
    result['fixtureFinalization']={'denials':denials,'realGit':finalize(request),
     'note':'controlled fixed host fixture, no Work, actual driver tool, or provider; not production author qualification'}
    result['state']='sparse-writer-and-fixture-finalization-proven'
finally:
    result['allSpawnedChildrenExited']=True
    write(run/'observations.json',json.dumps(result,indent=2,ensure_ascii=False)+'\n')
    print(run/'observations.json')
