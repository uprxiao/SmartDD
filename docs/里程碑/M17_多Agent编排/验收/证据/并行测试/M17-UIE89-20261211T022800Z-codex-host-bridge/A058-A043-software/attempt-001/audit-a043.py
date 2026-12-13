from base64 import b64decode
from hashlib import sha256
from pathlib import Path
import json
import re
import subprocess

root = Path(__file__).resolve().parent
workspace = Path('/Users/hx/hx/hxWork/SmartDD')
milestone = workspace / 'docs/里程碑/M17_多Agent编排'
original = milestone / '技研/实验/D21'
artifact = milestone / '验收/证据/并行测试/M17-UIES83-20261210T130158Z-writer-environments/A043'
old_run = Path('/private/tmp/willyou-a043-current-integrated.LnLcir')
evidence = root / 'results'

def digest(data):
    return sha256(data).hexdigest()

def file_hash(path):
    return digest(path.read_bytes())

def read(path):
    return json.loads(path.read_text())

def git(*args):
    env = {'PATH': '/usr/bin:/bin', 'HOME': str(root / 'home'), 'TMPDIR': str(root / 'tmp'),
           'GIT_CONFIG_GLOBAL': '/dev/null', 'GIT_CONFIG_NOSYSTEM': '1', 'GIT_TERMINAL_PROMPT': '0',
           'GIT_ALLOW_PROTOCOL': '', 'GIT_OPTIONAL_LOCKS': '0', 'GIT_NO_REPLACE_OBJECTS': '1'}
    return subprocess.check_output(['/usr/bin/git', *args], cwd=old_run / 'git', env=env)

def by_status(layer):
    return {r['id']: r for r in layer}

summary = read(artifact / 'summary.json')
report_file = artifact / 'full-d22-independent-report.json'
report = read(report_file)
tests = read(evidence / 'vitest-a043.json')
baseline = read(evidence / 'baseline.json')
assert summary['rawReportSha256'] == file_hash(report_file)
assert summary['testResultSha256'] == file_hash(artifact / 'observer.vitest.json')
alldigests = {}
for line in (original / 'frozen-business-SHA256SUMS.txt').read_text().splitlines():
    wanted, relative = line.split(maxsplit=1)
    actual = file_hash(original / relative)
    assert actual == wanted
    alldigests[relative] = actual
assert summary['originalOracleSha256'] == report['originalOracle'] == alldigests['oracle/test_acceptance.py']
for line in (artifact / 'source-sha256.txt').read_text().splitlines():
    wanted, path = line.split(maxsplit=1)
    name = Path(path).name
    installed = f'src/main/core/bots/{name}'
    if installed in baseline['files']:
        assert baseline['files'][installed]['repo'] == wanted

commits = {}
for selector, wanted in summary['git'].items():
    commit = wanted['commit']
    assert git('rev-parse', commit, f'{commit}^{{tree}}').decode().splitlines() == [commit, wanted['tree']]
    archive = digest(git('archive', '--format=tar', commit))
    assert wanted['archiveSha256'] == archive
    layer = report['passed' if selector == 'good' else 'failed']
    assert layer['snapshot']['commit'] == commit and layer['snapshot']['tree'] == wanted['tree']
    commits[selector] = {'commit': commit, 'tree': wanted['tree'], 'archiveSha256': archive}

for name, expected in report['treeFiles'].items():
    assert digest(git('show', commits['good']['commit'] + ':' + name)) == expected

expected_ids = {f'AC{i:02}' for i in range(1, 29)}
for index, run in enumerate(report['passed']['observation']['runs'], 1):
    assert len(run['cases']) == 28 and set(by_status(run['cases'])) == expected_ids
    for row in run['cases']:
        assert row['status'] == 'pass' and row['exitCode'] == 0
        assert all(digest(b64decode(row[stream], validate=True)) == row[stream+'Digest'] for stream in ('stdout', 'stderr'))
        assert json.loads(b64decode(row['stdout']))['verdict'] == 'PASS'
assert len(report['passed']['observation']['runs']) == 2
negative = report['failed']['cases']
assert len(negative) == 1 and negative[0]['id'] == 'AC22' and negative[0]['exitCode'] == 1 and negative[0]['status'] == 'fail'
assert json.loads(b64decode(negative[0]['stdout']))['verdict'] == 'FAIL'
storage = summary['lineage']['storage']
assert b'' == git('ls-tree', storage, '--', 'repair/service.py')
assert b'' != git('ls-tree', storage, '--', 'repair/storage.py')
assert b'' != git('ls-tree', commits['good']['commit'], '--', 'repair/service.py')
ordered = [summary['lineage'][key] for key in ('base','storage','serviceReports','delivery')]+[commits['good']['commit']]
for left,right in zip(ordered, ordered[1:]):
    assert git('merge-base','--is-ancestor',left,right)==b''
assert tests['numPassedTests'] == 6 and tests['numFailedTests'] == 0
passed = [x['fullName'] for file in tests['testResults'] for x in file['assertionResults'] if x['status'] == 'passed']
ledger = (milestone/'验收/执行与缺陷记录.md').read_text().splitlines()
records = {
    m.group(1): m.group(2)
    for line in ledger
    if (m := re.match(r'^\| (M17-A\d{3}) [^|]*\|[^|]+\|\s*([^|]+?)\s*\|', line))
}
assert len(records)==108
assert records['M17-A043']=='部分'
assert sum(v.startswith('通过') for v in records.values())==43
result = {
    'case':'M17-A043',
    'formalStatus':'partial',
    'originalLayer':'U/I',
    'newRegression':{'passed':len(passed),'failed':0,'namedChecks':passed,
                     'scope':'frozen U/I production modules with independently isolated real Git worktrees; selected adapter permits use controlled fixtures'},
    'historicalScope':{'originalFrozenInputsSha256':alldigests,
        'artifact':str(artifact.relative_to(workspace)),
        'reportSHA256':file_hash(report_file),'recordedCompleteRuns':[28,28],
        'archiveAndActualGit':commits,'lineage':ordered,'positiveTreeFilesChecked':len(report['treeFiles']),
        'negative':{'id':'AC22','status':'fail','exitCode':1},
        'storageServiceDeferredConditionRechecked':True},
    'missing':'Accepted current software Work, real approved author and independent reviewer on the same artifacts, native result and original signed independent QA receipt against the exact integration commit',
    'productionRecipeSourceFinding':'src/main/index.ts:326-330 wires only NativeDocumentWorkRuntime; native-qualification.ts:134-152 reads verification recipes solely from trusted qualified.launch.inspect, with no current production supplier for softwareVerifications.',
    'networkOrWindowStarted':False,
}
(evidence/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(f"A043 6 local U/I tests; real historical commit/tree/archive and {len(report['treeFiles'])} blobs; two read-only 28 AC result sets, AC22 negative. Formal remains partial.")
