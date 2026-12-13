#!/usr/bin/env python3
"""Offline one-entry Node A041 target, fixed input and outside expected result."""
from pathlib import Path
import importlib.util
import json
import shutil
import subprocess
import sys
import tarfile
import io

ROOT = Path(__file__).resolve(strict=True).parent
spec = importlib.util.spec_from_file_location('a041_local_fixture', ROOT/'prepare.py')
assert spec and spec.loader
fixture = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)
NODE = Path('/opt/homebrew/bin/node').resolve(strict=True)


def configure(root):
    fixture.ROOT = root
    fixture.FIXED_ENV.update({'HOME':str(root/'home'),'TMPDIR':str(root/'scratch')})
    for name in ('home','scratch','author','worktrees','snapshots'):
        (root/name).mkdir(mode=0o700)


def main():
    if not ROOT.is_relative_to('/private/tmp') or not ROOT.name.startswith('willyou-a041-exact-fixture-'):
        raise ValueError('private fixture root guard')
    root = ROOT/'node-fixture'
    root.mkdir(mode=0o700)
    configure(root)
    author = root/'author'
    git=fixture.git
    git(author,'init','--initial-branch=main')
    tally="""import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
if (!existsSync(join(root, 'rules', 'limit.txt'))) {
  process.stdout.write(JSON.stringify({ unavailable: 'rules/limit.txt' }) + '\\n');
  process.exitCode = 73;
} else {
  const limit = Number(readFileSync(join(root, 'rules', 'limit.txt'), 'utf8').trim());
  const input = JSON.parse(readFileSync(join(root, 'input.json'), 'utf8'));
  if (!Number.isSafeInteger(limit) || !Array.isArray(input.amounts) || !input.amounts.every(Number.isSafeInteger)) {
    process.stdout.write(JSON.stringify({ unavailable: 'invalid-input' }) + '\\n');
    process.exitCode = 73;
  } else {
    const count = input.amounts.filter((value) => value <= limit).length;
    process.stdout.write(JSON.stringify({ due_count: count }) + '\\n');
  }
}
"""
    def write(name, value):fixture.write(author/name,value)
    write('tally.mjs',tally)
    write('input.json','{"amounts":[0,17,18,17]}\n')
    write('rules/limit.txt','17\n')
    write('stamp.txt','$Format:%H$\n')
    good=fixture.commit(author,'A041 Node exact fixture')
    write('tally.mjs',tally.replace('value <= limit','value < limit'))
    fail=fixture.commit(author,'A041 Node business failure still exits zero')
    write('tally.mjs',tally)
    (author/'rules/limit.txt').unlink()
    blocked=fixture.commit(author,'A041 Node required input missing')
    write('rules/limit.txt','17\n')
    write('.gitattributes','rules/limit.txt export-ignore\nstamp.txt export-subst\n')
    projected=fixture.commit(author,'A041 Node tar-export mismatch')
    refs={'pass':good,'fail':fail,'blocked':blocked,'archive-attributes':projected}
    expected={'due_count':3}
    results={}
    for name,sha in refs.items():
        checkout=root/'worktrees'/name
        git(author,'worktree','add','--detach',checkout,sha)
        before=fixture.shape(checkout,sha)
        assert before['status']==''
        snapshot=root/'snapshots'/name; snapshot.mkdir(mode=0o700)
        assert fixture.materialize(checkout,sha,snapshot)==before['workingBytes']
        observed=fixture.observation(snapshot,[NODE,'--permission','--allow-fs-read='+str(snapshot),snapshot/'tally.mjs'])
        output=json.loads(observed['stdout'])
        result='blocked' if observed['exit']==73 else 'pass' if observed['exit']==0 and output==expected else 'fail' if observed['exit']==0 else 'unknown'
        assert result==('pass' if name=='archive-attributes' else name),(result,observed)
        assert fixture.shape(checkout,sha)==before
        results[name]={'candidateRoot':str(checkout),'exactSnapshotRoot':str(snapshot),'identity':before,'status':result,'operation':observed,'parsedOutput':output,
                       'originalWorktreeUnchanged':True}
    archive = git(author,'archive','--format=tar',projected)
    with tarfile.open(fileobj=io.BytesIO(archive)) as stream:
        actual={m.name:fixture.checksum(stream.extractfile(m).read()) for m in stream.getmembers() if m.isfile()}
    tree=results['archive-attributes']['identity']['workingBytes']
    assert set(tree)-set(actual)=={'rules/limit.txt'}
    assert sorted(p for p in set(tree)&set(actual) if tree[p]!=actual[p])==['stamp.txt']
    (root/'archive-attributes.tar').write_bytes(archive)
    probe=ROOT/'recipes'/'a041_node_permissions_probe.mjs'
    snapshot=Path(results['pass']['exactSnapshotRoot']); candidate=Path(results['pass']['candidateRoot']); scratch=root/'scratch'
    root_permissions=['--permission','--allow-fs-read='+str(snapshot), '--allow-fs-read='+str(scratch), '--allow-fs-read='+str(probe),'--allow-fs-write='+str(scratch)]
    control=fixture.observation(snapshot,[NODE,*root_permissions,probe,snapshot,candidate,scratch]); data=json.loads(control['stdout'])
    assert control['exit']==0 and data['scratchAllowed'] and data['snapshotWriteDenied']==data['authorWriteDenied']=='ERR_ACCESS_DENIED',control
    assert fixture.shape(candidate,good)==results['pass']['identity']
    assert not list(scratch.iterdir())
    result={'scope':'local candidate-only Node permission smoke, no production OS owner, no real professional role', 'nodePath':str(NODE),
            'nodeVersion':fixture.run(root,[NODE,'--version']).stdout.decode().strip(),'nodeExecutableSha256':fixture.checksum(NODE.read_bytes()),
            'fixedRecipe':{'entry':'tally.mjs','args':[], 'logicalInputPaths':['input.json','rules/limit.txt'],'expectedOutput':expected,'missingInputExit':73},
            'cases':results,'archiveProjection':{'candidateCommit':projected,'tarSha256':fixture.checksum(archive),'actualTarFiles':actual,'expectedPhysicalFiles':tree,
                                               'missingTrackedPaths':['rules/limit.txt'],'modifiedTrackedPaths':['stamp.txt']},
            'nodePermissionBoundaryProbe':{'operation':control,'actual':data,'scratchClean':True,'hardOsPolicyProven':False}}
    (root/'result.json').write_text(json.dumps(result,indent=2)+'\n')
    print(json.dumps({name:[d['identity']['commit'],d['operation']['exit'],d['status']] for name,d in results.items()}))


if __name__=='__main__':
    main()
