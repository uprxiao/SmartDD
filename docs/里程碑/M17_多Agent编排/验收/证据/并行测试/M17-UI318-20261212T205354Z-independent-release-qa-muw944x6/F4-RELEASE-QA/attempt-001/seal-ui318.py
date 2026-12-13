from pathlib import Path
from hashlib import sha256
from subprocess import run
import json

r=Path('/private/tmp/willyou-independent-release-qa.muw944x6')
assert r.resolve()==r
def read(name):
    return json.loads((r/name).read_text())
def save(name,value):
    (r/name).write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n')
def sha(p):
    return sha256(p.read_bytes()).hexdigest()
assert sha(r/'inputs.json')=='b00d512861c132fb3ae5518e65ec8d765ba409c50c2517f0bafe808b881846a0'
assert sha(r/'automatic-review-i290.mjs')=='5bc1e7f1ed30e4af07f8a8e358aa44b4a10cbd74a10a182ece1789e7aff40cfc'
relative='src/main/core/bots/plan-service.test.ts'
assert sha(r/'plan-service.before-tool.ts')==read('inputs.json')[relative]
assert not (r/'tscheck/tsc.txt').read_text() and (r/'tscheck/process-exit.txt').read_text().strip()=='0'

expected={'before-ui318':[1,0],'release-preflight-first':[5,1],'release-preflight-next':[6,0],
    'release-preflight-final':[6,0],'release-qa-gate':[7,0],'actual-tool-first':[0,1],'actual-tool-next':[1,0]}
phases=[]
for name, outcomes in expected.items():
    v=read(name+'/vitest.json')
    code=int((r/name/'process-exit.txt').read_text().strip())
    assert [v['numPassedTests'],v['numFailedTests']]==outcomes and code==bool(outcomes[1])
    phases.append({'tag':name,'passed':outcomes[0],'failed':outcomes[1],'exitCode':code})
assert 'defer-final' in (r/'release-preflight-first/vitest.txt').read_text()
assert '原生绑定已变化' in (r/'actual-tool-first/vitest.txt').read_text()
qa=read('release-qa-gate/current-independent-qa-gates.json')
assert qa['currentCaseIds']==['AC1','AC2'] and len(qa['rejected'])==7 and len({x['approvalId'] for x in qa['bound']})==2
delivery=read('actual-tool-next/delivery-tool-proof.json')
assert delivery['recorded']['state']=='awaiting-original-drain' and delivery['earlyRejected']==3 and delivery['sameKeyRetainedOnce']
assert delivery['missingReadRejected'] and delivery['changedIntentRejected'] and not delivery['originalFinalDrainClaimed']
assert read('release-qa-gate/deferred-private-revalidation.json')['accepted']==[]
assert read('binding-preflight.json')['dynamicCdpCallbacksCompiled']==3
assert len(read('ordinary-node-oracles.json')['records'])==5

env={'PATH':'/usr/bin:/bin','HOME':str(r/'fixture-home'),'TMPDIR':str(r/'fixture-tmp'),
    'GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','GIT_ALLOW_PROTOCOL':'','GIT_TERMINAL_PROMPT':'0'}
projects=[]
for name in ['a045-f4-project-preflight','a045-f4-project-bind-control']:
    project=r/name
    original=read(name+'.git-evidence.json')
    def git(*words):
        return run(['/usr/bin/git','--no-optional-locks','-C',str(project),*words],env=env,check=True,text=True,capture_output=True,timeout=4).stdout.strip()
    assert git('rev-parse','HEAD')==original['head'] and git('rev-parse','HEAD^{tree}')==original['tree']
    assert not git('status','--porcelain=v1') and not git('remote')
    for f,digest in original['tracked'].items():
        assert sha(project/f)==digest
    projects.append(name)

save('result.json',{'id':'M17-UI318','case':'M17-A045','baseline':sha(r/'inputs.json'),
    'phases':phases,'actualToolProof':'actual-tool-next/delivery-tool-proof.json','qaGateProof':'release-qa-gate/current-independent-qa-gates.json',
    'bindingChecks':'binding-preflight.json','typescriptExit':0,'fixtureGitPhysicalRoots':projects,
    'formalLayersPending':['new exact package setup','actual two F1 executors','physical real approved software and both final checks','same Work original delivery and final drain'],
    'officialCaseCounted':False})
save('cleanup.json',{'root':str(r),'isolatedSeedProjectsRetained':projects,'otherRootsModified':False,'appGuiOpened':False,
    'actualModelOrNativeStarted':False,'credentialOrUserDataAccessed':False,'productionRepositoryChanged':False,'publicLedgerChanged':False,
    'temporaryControlRemoved':read('ordinary-node-oracles.json')['temporaryControlRemoved'],'allWorkersExited':True})

files=['inputs.json','HANDOFF.md','result.json','cleanup.json',relative,'source/'+relative,
    'regress.sh','regress-tool.sh','regress-preflight.sh','vitest-preflight.config.ts','preflight.test.ts','preflight-i303.original.ts',
    'plan-service.before-tool.ts','UI318-delivery-tool.private.patch','delivery-tool.test-body.ts','attach-tool-test.py',
    'scenario-i303.mjs','scenario.mjs','automatic-review-i290.mjs','guarded-owner-adapter.mjs','ui-preparation.mjs','observe-release.mjs',
    'prepare-fixture.py','run-materials.mjs','verify-materials.mjs','verify-private-oracle.py','seal-ui318.py',
    'binding-preflight.json','cdp-preflight.json','ordinary-node-oracles.json','tscheck/tsc.txt','tscheck/process-exit.txt']
files.remove(relative)
for name in expected:
    files.extend(name+'/'+artifact.name for artifact in (r/name).iterdir() if artifact.is_file())
for name in projects:
    files.append(name+'.git-evidence.json')
    files.extend(name+'/'+f for f in read(name+'.git-evidence.json')['tracked'])
assert len(files)==len(set(files))
data={}
for name in sorted(files):
    p=r/name
    assert p.resolve()==p and p.is_file()
    data[name]={'sha256':sha(p),'bytes':p.stat().st_size}
save('manifest.json',data)
