from hashlib import sha256
from pathlib import Path
from subprocess import check_output, run
import json

root = Path(__file__).resolve().parent
repo = root / 'git'
artifacts = root / 'artifacts'
old_root = Path('/private/tmp/willyou-python-observer.QfSR1wdU')
old_repo = Path('/private/tmp/willyou-a044-docker-reporter.bmqN0kDB/git')
plan = json.loads((old_root / 'full-d22-run-plan.json').read_bytes())
env = {
    'PATH': '/usr/bin:/bin', 'HOME': str(root / 'home'), 'TMPDIR': str(root / 'runtime-tmp'),
    'GIT_CONFIG_GLOBAL': '/dev/null', 'GIT_CONFIG_NOSYSTEM': '1', 'GIT_TERMINAL_PROMPT': '0', 'GIT_ALLOW_PROTOCOL': '',
    'GIT_AUTHOR_NAME': 'Isolated M17 A043 fixture', 'GIT_AUTHOR_EMAIL': 'a043.fixture@example.invalid',
    'GIT_COMMITTER_NAME': 'Isolated M17 A043 fixture', 'GIT_COMMITTER_EMAIL': 'a043.fixture@example.invalid',
}
def git(*args, cwd=repo):
    return check_output(['/usr/bin/git', *args], cwd=cwd, env=env)
def read_case(key, relative):
    data = git('show', plan['git'][key]['commit'] + ':' + relative, cwd=old_repo)
    assert sha256(data).hexdigest() == plan['git'][key]['files'][relative]
    return data
def save_case(target, key, files):
    for relative in files:
        destination = target / relative
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(read_case(key, relative))
    git('add', '--', *files, cwd=target)
def commit(target, msg):
    git('commit', '--quiet', '-m', msg, cwd=target)
    return git('rev-parse', 'HEAD', cwd=target).decode().strip()
def script(label, files, start=None):
    target = root / label
    refs = [start] if start else []
    git('worktree', 'add', '-b', label, str(target), *refs)
    save_case(target, 'good', files)
    return target, commit(target, 'Isolated D22 ' + label)
def locked(ref):
    return {
        'commit': git('rev-parse', ref).decode().strip(),
        'tree': git('rev-parse', ref+'^{tree}').decode().strip(),
        'archiveSha256': sha256(git('archive', '--format=tar', ref)).hexdigest(),
    }

repo.mkdir(mode=0o700)
git('init','--quiet','--template=','--initial-branch=main')
base_files = ['.gitignore', 'spec.md', 'repair/__init__.py', 'repair/domain.py', 'repair/sla.py', 'tests/test_domain_sla.py']
save_case(repo, 'good', base_files)
base = commit(repo, 'Isolated D22 completed predecessor')
storage, storage_ref = script('storage', ['repair/storage.py','tests/test_storage.py'], base)
assert not (storage / 'repair/service.py').exists()
with (artifacts / 'storage-unittest.txt').open('w') as log:
    run(['/usr/bin/python3','-B','-m','unittest','discover','-s','tests','-p','test_storage.py','-v'], cwd=storage, env=env, stdout=log, stderr=log, check=True)
with (artifacts / 'storage-service-negative.txt').open('w') as log:
    outcome = run(['/usr/bin/python3','-B','-c','import repair.service'], cwd=storage, env=env, stdout=log, stderr=log)
    assert outcome.returncode == 1
assert "No module named 'repair.service'" in (artifacts / 'storage-service-negative.txt').read_text()
git('merge', '--quiet', '--no-ff', '-m', 'Integrate isolated Storage ticket', storage_ref)
service, service_ref = script('service-reports', ['repair/service.py','repair/reports.py','tests/test_service_reports.py'])
git('merge', '--quiet', '--no-ff', '-m', 'Integrate isolated Service and Reports ticket', service_ref)
http, http_ref = script('http-delivery', ['repair/http_api.py','tests/test_http_api.py','README.md'])
git('merge', '--quiet', '--no-ff', '-m', 'Integrate isolated HTTP delivery ticket', http_ref)
good = locked('HEAD')
assert good['tree']==plan['git']['good']['gitTree'] and good['commit']!=plan['git']['good']['commit']
git('checkout','--quiet','-b','wrong-status',good['commit'])
save_case(repo, 'bad', ['repair/http_api.py'])
commit(repo, 'Frozen negative source with wrong HTTP status')
bad = locked('HEAD')
assert bad['tree']==plan['git']['bad']['gitTree'] and bad['commit']!=plan['git']['bad']['commit']
git('checkout','--quiet','main')
for path in plan['git']['good']['files']:
    assert sha256((repo / path).read_bytes()).hexdigest() == plan['git']['good']['files'][path]
for path in (repo, storage, service, http):
    assert git('status','--porcelain',cwd=path)==b''
for relative, digest in plan['source'].items():
    assert sha256((old_root / 'full-d22-frozen-sources' / relative).read_bytes()).hexdigest() == digest
(artifacts / 'fixture-plan.json').write_text(json.dumps({**plan,'historicalGit':plan['git'],'git':{'good':good,'bad':bad},'lineage':{'base':base,'storage':storage_ref,'serviceReports':service_ref,'delivery':http_ref}},indent=2)+'\n')
(artifacts / 'git-graph.txt').write_bytes(git('log','--all','--oneline','--graph'))
(artifacts / 'worktrees.txt').write_bytes(git('worktree','list','--porcelain'))
print(json.dumps({'base':base,'storage':storage_ref,'service':service_ref,'http':http_ref,'positive':good,'negative':bad},indent=2))
