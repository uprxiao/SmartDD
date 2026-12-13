from hashlib import sha256
from json import loads,dumps
from pathlib import Path

repo=Path('/Users/hx/hx/hxWork/SmartDD')
root=Path('/private/tmp/willyou-task-c1-setup.88aooy6s')
bundle=Path('/private/tmp/willyou-reviewed-integration-build.qb5t2j_q')
sha=lambda p:sha256(p.read_bytes()).hexdigest()
read=lambda p:loads(p.read_text())
assert Path(__file__).resolve().parent==root
old=repo/'docs/里程碑/M17_多Agent编排/验收/证据'
new=repo/'docs/里程碑/M18_Bots数字员工/验收'
c1=next(line for line in (new/'测试用例.md').read_text().splitlines() if line.startswith('- **C1 项目/团队'))
assert all(term in c1 for term in ['P1 与 P2','A、A2','A3 同模板/模型','视用例','文件/浏览器/PTY'])
freeze=read(bundle/'inputs.json')
def archive(parent,relative):
    path=parent/relative
    manifest=read(parent/'manifest.json')
    digest=next(e['sha256'] for e in manifest['files'] if e['path']==relative) if 'files' in manifest else manifest[relative]
    assert sha(path)==digest
    return read(path),{'path':str(path.relative_to(repo)),'sha256':digest}
file_base=new/'证据/并行测试/M18-E190-20261212T124720Z-b025-cross-project/B025-P2-FILE-OWNERSHIP/attempt-001'
files, files_origin=archive(file_base,'result.json')
assert files['originalP1DraftPreserved'] and files['originalUnknownQualificationPreserved']
assert files['modelRequests']==0 and files['originalWorkRunId'] is None
assert len(set(files['projectIds'].values()))==2
rows=files['sameRelativePathEditorAndDisk']
assert len(rows)==4 and all(row['sourceSha256']==row['diskSha256'] for row in rows)
for name in ('docs/spec.md','docs/result.txt'):
    assert len(set(row['diskSha256'] for row in rows if row['relativePath']==name))==2
files_origin.update(asar=files['asarSha256'],scope='E190 P1/P2 same-name file bytes in exact matching registered roots on A64, no native O2')

visual,ordinary=archive(old/'M17-M18_DEV25_20261208','DEV22-E-B027-B029-A080-B/coverage-dev25.json')
p2=visual['ordinaryNonregression']
assert p2['snapshot']['workReadOnly'] is False
assert p2['actualView']['visibleComposerViews']==1 and p2['actualView']['teamGeometry'] is None
ordinary.update(scope='DEV25 editable independent ordinary P2, actual older presentation, no original O2 model task in current A75')

b, browser=archive(old/'M17-M18_DEV14_20261208','DEV14a-E-B/coverage.json')
assert b['fixturePassed']>=1 and b['actualHttpReceipts']
browser_paths=['src/main/core/browser/page-registry.ts','src/main/core/browser/workspace.ts','src/renderer/features/browser/store.ts']
browser['sourceCompatibility']=[]
for name in browser_paths:
    now=sha(bundle/'source'/name)
    assert now==freeze[name]
    then=b['sourcePathSHA256Matrix'][name]['DEV14a-source']
    browser['sourceCompatibility'].append({'path':name,'historical':then,'A75':now,'identical':then==now})
browser.update(asar=b['asarSHA256'],scope='DEV14a actual independent Browser workspace and loopback, not this exact O1/O2')

t, term=archive(old/'M17-M18_DEV75_20261208','browser-pty/actual-e1/a082-ui-result.json')
assert t['caseId']=='M17-A082' and t['complete'] and t['launchesBrowser']==t['launchesPty']==2
term.update(asar=t['asar'],actualBrowserCount=t['launchesBrowser'],actualPtyCount=t['launchesPty'],scope='DEV72 separate A082 physical scope baseline, different Work and package')
print(dumps({'case':'M18-B025','originalC1ContractSha256':sha(new/'测试用例.md'),
'archivedSourceAndIdentityMatch':[files_origin,ordinary,browser,term],
'reusableWithinOwnEvidenceScope':True,'browserPtyForCurrentExactC1':False,'sharedMemoryBehaviorForCurrentExactC1':False,
'notes':'Current harness always repeats P1/P2 file ownership and ordinary editable control. Historical browser/PTY receipts establish their own exact baseline only.'},ensure_ascii=False,indent=2))
