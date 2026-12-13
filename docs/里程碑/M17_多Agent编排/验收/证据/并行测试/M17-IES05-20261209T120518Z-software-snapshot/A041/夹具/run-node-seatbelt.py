#!/usr/bin/env python3
"""Run the tiny fixed Node filesystem probe under a strict local Mac OS policy."""
from pathlib import Path
import hashlib
import json
import subprocess

ROOT = Path(__file__).resolve(strict=True).parent
bundle = ROOT/'node-fixture'
node_result=json.loads((bundle/'result.json').read_text())
node=Path(node_result['nodePath']).resolve(strict=True)
expected=node_result['nodeExecutableSha256']
assert hashlib.sha256(node.read_bytes()).hexdigest()==expected
snapshot=Path(node_result['cases']['pass']['exactSnapshotRoot']).resolve(strict=True)
author=Path(node_result['cases']['pass']['candidateRoot']).resolve(strict=True)
probe=(ROOT/'recipes'/'a041_node_permissions_probe.mjs').resolve(strict=True)
scratch=(bundle/'scratch').resolve(strict=True)
assert all(p.is_relative_to(ROOT) for p in (snapshot,author,probe,scratch))
assert all(not a.is_relative_to(b) for a,b in ((scratch,author),(scratch,snapshot),(snapshot,author),(author,snapshot)))
env = {'PATH':'/usr/bin:/bin','HOME':str(bundle/'home'),'TMPDIR':str(scratch),'LANG':'C','OPENSSL_CONF':'/dev/null'}


def local_loader_files(binary):
    """Enumerate exact already installed trusted runtime libraries, not paths from a test or project."""
    pending=[binary]
    output=set()
    while pending:
        library=pending.pop()
        if library in output:
            continue
        output.add(library)
        read=subprocess.run(['/usr/bin/otool','-L',str(library)],env=env,text=True,capture_output=True,timeout=3,check=True)
        for row in read.stdout.splitlines():
            if not row.startswith('\t'):
                continue
            name=row.strip().split(' (',1)[0]
            if name.startswith(('/System/','/usr/lib/')):
                continue
            if name.startswith('@rpath/'):
                relative=name.removeprefix('@rpath/')
                alternatives=[library.parent/relative,binary.parent.parent/'lib'/relative]
                matches={item.resolve(strict=True) for item in alternatives if item.is_file()}
                if len(matches)!=1:raise RuntimeError('ambiguous or missing pinned @rpath dependency: '+name)
                name=str(matches.pop())
            for prefix, base in (('@loader_path/',library.parent),('@executable_path/',binary.parent)):
                if name.startswith(prefix):
                    name=str(base/name.removeprefix(prefix))
                    break
            wanted=Path(name)
            if not wanted.is_absolute() or not wanted.is_relative_to('/opt/homebrew'):
                raise RuntimeError('unexpected non-system runtime prerequisite')
            target=wanted.resolve(strict=True)
            pending.append(target)
            if target != wanted:
                output.add(wanted)
    return sorted(map(str,output))


def literal(val):return '(literal '+json.dumps(str(val))+')'
def subpath(val):return '(subpath '+json.dumps(str(val))+')'
runtime=local_loader_files(node)
paths=[literal(p) for p in ['/',node,probe,'/dev/null','/dev/random','/dev/urandom',*runtime]]
paths += [subpath(p) for p in ['/usr/lib','/System','/Library/Apple','/private/var/db/dyld',snapshot,scratch]]
policy='\n'.join(['(version 1)','(deny default)','(allow process-exec '+literal(node)+')','(allow process-info* (target self))','(allow signal (target self))',
                    '(allow sysctl-read)','(allow file-read-metadata)','(allow file-read* '+' '.join(paths)+')','(allow file-write* '+subpath(scratch)+')'])+'\n'
policy_path=ROOT/'node-a041-readonly.sb';policy_path.write_text(policy)
argv=['/usr/bin/sandbox-exec','-f',str(policy_path),str(node),str(probe),str(snapshot),str(author),str(scratch)]
res=subprocess.run(argv,cwd=snapshot,env=env,text=True,capture_output=True,timeout=6,check=False)
output={'command':argv,'exit':res.returncode,'stdout':res.stdout,'stderr':res.stderr,'nodeSha256':expected,
        'policySha256':hashlib.sha256(policy.encode()).hexdigest(),'scope':'fixed local synthetic commits and probe; no network/GUI/real role',
        'hardMacOsBoundaryObserved':res.returncode==0,'nodePermissionFlagsPassed':False}
if res.returncode==0:
    decoded=json.loads(res.stdout)
    assert decoded['snapshotWriteDenied'] in ('EACCES','EPERM') and decoded['authorWriteDenied'] in ('EACCES','EPERM') and decoded['scratchAllowed'] and decoded['snapshotSha256Before']==decoded['snapshotSha256After'],decoded
    output['actual']=decoded
elif 'sandbox_apply:' in res.stderr:
    output['blocked']='managed outer environment did not permit stacking Seatbelt; no fallback'
else:
    output['blocked']='runtime preflight or probe failed, no relaxed retry'
(ROOT/'node-seatbelt-result.json').write_text(json.dumps(output,indent=2)+'\n')
print(json.dumps(output))
