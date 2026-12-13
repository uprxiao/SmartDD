#!/usr/bin/env python3
"""Build an offline, fully synthetic A041 Git fixture and record exact comparisons."""
import hashlib
import io
import json
import os
import subprocess
import sys
import tarfile
from pathlib import Path

ROOT = Path(__file__).resolve(strict=True).parent
GIT = Path('/Library/Developer/CommandLineTools/usr/bin/git')
PYTHON = Path(sys.executable).resolve(strict=True)
FIXED_ENV = {'PATH': '/usr/bin:/bin', 'HOME': str(ROOT / 'home'), 'TMPDIR': str(ROOT / 'scratch'), 'LANG': 'C',
             'GIT_CONFIG_NOSYSTEM': '1', 'GIT_CONFIG_GLOBAL': '/dev/null', 'GIT_OPTIONAL_LOCKS': '0', 'GIT_NO_REPLACE_OBJECTS': '1',
             'GIT_NO_LAZY_FETCH': '1', 'GIT_ALLOW_PROTOCOL': '', 'GIT_TERMINAL_PROMPT': '0', 'GIT_AUTHOR_NAME': 'A041 Synthetic',
             'GIT_AUTHOR_EMAIL': 'fixture@example.invalid', 'GIT_COMMITTER_NAME': 'A041 Synthetic', 'GIT_COMMITTER_EMAIL': 'fixture@example.invalid',
             'GIT_AUTHOR_DATE': '2026-12-09T00:00:00Z', 'GIT_COMMITTER_DATE': '2026-12-09T00:00:00Z',
             'PYTHONDONTWRITEBYTECODE': '1', 'PYTHONNOUSERSITE': '1'}


def checksum(data):
    return hashlib.sha256(data).hexdigest()


def run(cwd, argv, limit=4):
    return subprocess.run([str(part) for part in argv], cwd=cwd, env=FIXED_ENV, capture_output=True, check=False, timeout=limit)


def git(cwd, *args):
    result = run(cwd, [GIT, '-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', '-c', 'core.untrackedCache=false',
                '-c', 'core.attributesFile=/dev/null', '-c', 'protocol.allow=never', *args])
    if result.returncode != 0:
        raise RuntimeError((args, result.returncode, result.stderr.decode('utf-8', errors='replace')))
    return result.stdout


def write(path, body):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(body, encoding='utf-8')


def commit(path, name):
    git(path, 'add', '--all')
    git(path, 'commit', '-m', name)
    return git(path, 'rev-parse', 'HEAD').decode().strip()


def exact_tree(path, sha):
    entries = {}
    for row in git(path, 'ls-tree', '-rz', '--full-tree', sha).split(b'\0'):
        if not row:
            continue
        identity, filename = row.split(b'\t', 1)
        mode, kind, oid = identity.decode().split()
        name = filename.decode()
        if mode not in ('100644', '100755') or kind != 'blob' or not name or name.startswith('/') or '\\' in name or any(part in ('', '.', '..', '.git') for part in name.split('/')):
            raise ValueError('unsupported fixture tree entry: '+name)
        content = git(path, 'cat-file', 'blob', oid)
        entries[name] = {'mode': mode, 'oid': oid, 'sha256': checksum(content), 'bytes': content}
    return entries


def shape(path, sha):
    return {'commit': git(path, 'rev-parse', 'HEAD').decode().strip(), 'tree': git(path, 'rev-parse', sha+'^{tree}').decode().strip(),
            'status': git(path, 'status', '--porcelain=v1', '--untracked-files=all').decode(),
            'workingBytes': {name:checksum((path / name).read_bytes()) for name in exact_tree(path, sha)}}


def materialize(path, sha, destination):
    for name, facts in exact_tree(path, sha).items():
        f = destination / name
        f.parent.mkdir(parents=True, mode=0o700, exist_ok=True)
        with f.open('xb') as output:
            output.write(facts['bytes'])
    return {p.relative_to(destination).as_posix():checksum(p.read_bytes()) for p in sorted(destination.rglob('*')) if p.is_file()}


def observation(cwd, argv):
    result = run(cwd, argv)
    return {'cwd': str(cwd), 'argv': [str(a) for a in argv], 'exit': result.returncode, 'stdout': result.stdout.decode(),
            'stderr': result.stderr.decode(), 'stdoutSha256': checksum(result.stdout), 'stderrSha256': checksum(result.stderr)}


def main():
    if not ROOT.is_relative_to('/private/tmp') or not ROOT.name.startswith('willyou-a041-exact-fixture-'):
        raise ValueError('private fixture root guard')
    for name in ('home', 'scratch', 'author', 'worktrees', 'snapshots'):
        (ROOT / name).mkdir(mode=0o700)
    author = ROOT / 'author'
    git(author, 'init', '--initial-branch=main')
    tally = """import json
import sys
from pathlib import Path


def count_due(values, limit):
    return sum(value <= limit for value in values)


if __name__ == '__main__':
    limit = int(Path('rules/limit.txt').read_text(encoding='utf-8'))
    print(json.dumps({'due_count': count_due([int(value) for value in sys.argv[1:]], limit)}))
"""
    author_tests = """import unittest
from pathlib import Path
from tally import count_due


class Boundary(unittest.TestCase):
    def test_open(self):
        self.assertEqual(count_due([1, 17, 18], int(Path('rules/limit.txt').read_text())), 2)

    def test_empty(self):
        self.assertEqual(count_due([], 17), 0)
"""
    write(author/'tally.py', tally)
    write(author/'tests'/'test_tally.py', author_tests)
    write(author/'rules'/'limit.txt', '17\n')
    write(author/'stamp.txt', '$Format:%H$\n')
    good = commit(author, 'A041 author and independent good')
    write(author/'tally.py', tally.replace('value <= limit', 'value < limit'))
    fail = commit(author, 'A041 independent business boundary is wrong')
    write(author/'tally.py', tally)
    (author/'rules'/'limit.txt').unlink()
    blocked = commit(author, 'A041 missing required test input')
    write(author/'rules'/'limit.txt', '17\n')
    write(author/'.gitattributes', 'rules/limit.txt export-ignore\nstamp.txt export-subst\n')
    projected = commit(author, 'A041 ordinary Git archive attributes change physical export')
    refs = {'pass': good, 'fail': fail, 'blocked': blocked, 'archive-attributes': projected}
    expected = {'pass': 0, 'fail': 1, 'blocked': 73, 'archive-attributes': 0}
    results = {}
    for case, sha in refs.items():
        checkout = ROOT/'worktrees'/case
        git(author, 'worktree', 'add', '--detach', checkout, sha)
        baseline = shape(checkout, sha)
        assert baseline['status'] == ''
        snapshot = ROOT/'snapshots'/case
        snapshot.mkdir(mode=0o700)
        materialized = materialize(checkout, sha, snapshot)
        assert materialized == baseline['workingBytes']
        independent = observation(snapshot, [PYTHON, '-B', '-I', ROOT/'recipes'/'a041_independent.py'])
        assert independent['exit'] == expected[case], independent
        author_run = None if case == 'blocked' else observation(snapshot, [PYTHON, '-B', '-m', 'unittest', 'discover', '-s', 'tests'])
        if author_run:
            assert author_run['exit'] == expected[case], author_run
        assert shape(checkout, sha) == baseline
        assert {p.relative_to(snapshot).as_posix():checksum(p.read_bytes()) for p in sorted(snapshot.rglob('*')) if p.is_file()} == materialized
        results[case] = {'candidateRoot': str(checkout), 'snapshotRoot': str(snapshot), 'identity': baseline, 'materializedSha256': materialized,
                         'author': author_run, 'independent': independent, 'authorAndSnapshotBytesUnchanged': True}
    export_bytes = git(author, 'archive', '--format=tar', projected)
    with tarfile.open(fileobj=io.BytesIO(export_bytes)) as exported:
        tar_entries = {item.name: checksum(exported.extractfile(item).read()) for item in exported.getmembers() if item.isfile()}
    physical = results['archive-attributes']['materializedSha256']
    omitted = sorted(set(physical) - set(tar_entries))
    changed = sorted(k for k in set(physical)&set(tar_entries) if physical[k] != tar_entries[k])
    assert omitted == ['rules/limit.txt'] and changed == ['stamp.txt'], (omitted, changed)
    (ROOT/'archive-attributes.tar').write_bytes(export_bytes)
    result = {'root':str(ROOT),'scope':'local trusted fixture recipes only; ordinary processes without formally qualified hard read-only',
              'networkCalls':0,'modelCalls':0,'guiLaunches':0,'gitExecutable':str(GIT),'gitVersion':git(author,'--version').decode().strip(),
              'pythonExecutable':str(PYTHON),'pythonVersion':sys.version,'pythonExecutableSha256':checksum(PYTHON.read_bytes()),'cases':results,
              'archiveProjection':{'commit':projected,'archiveSha256':checksum(export_bytes),'expectedTreeBytes':physical,'actualTarBytes':tar_entries,
                                    'missingTrackedPaths':omitted,'modifiedTrackedPaths':changed},
              'isolationProbe':{'path':str(ROOT/'recipes'/'a041_isolation_probe.py'),'status':'prepared; supply actual product OS sandbox, no unsandboxed write probe'}}
    (ROOT/'result.json').write_text(json.dumps(result,indent=2)+'\n')
    print(json.dumps({'candidateCommits':refs,'observedIndependentExit':{k:v['independent']['exit'] for k,v in results.items()},
                      'archiveProjection':{'missingTrackedPaths':omitted,'modifiedTrackedPaths':changed}}))


if __name__ == '__main__':
    main()
