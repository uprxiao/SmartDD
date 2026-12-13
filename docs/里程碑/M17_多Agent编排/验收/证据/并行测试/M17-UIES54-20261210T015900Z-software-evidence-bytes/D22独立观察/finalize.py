"""Independently reconcile already closed Docker evidence; never invokes Docker."""
from hashlib import sha256
from pathlib import Path
import json,os,re,subprocess

root=Path(__file__).resolve().parent
assert root==Path('/private/tmp/willyou-a044-docker-reporter.bmqN0kDB')
e=root/'evidence'
sha=lambda path:sha256(path.read_bytes()).hexdigest()
def read(name):return json.loads((e/name).read_text())
def save(name,value):
    with (e/name).open('x') as out:
        json.dump(value,out,indent=2)
        out.write('\n')
def hash_files(path):
    return {str(child.relative_to(path)):sha(child) for child in sorted(path.rglob('*')) if child.is_file()}
pre=read('preflight.json')
daemon=read('daemon.json')
v=json.loads(daemon['version']['stdout'])['Server']
assert v['Os']=='linux' and v['Arch']=='arm64'
assert any('python@'+json.loads(row)['Digest']==pre['imagePin'] for row in daemon['localOfficialImageEntries']['stdout'].splitlines())
assert "False is not true" in (e/'run.log').read_text()
assert (e/'run.log').read_text().rstrip().endswith('AssertionError')
full={};outside={};containers={}
cases=['AC%02d'%i for i in range(1,29)]
for label in ['good','bad']:
    oracle=read('oracle-'+label+'.raw.json')
    original=json.loads(oracle['stdout'])
    assert original['cases']==28 and original['selected']==cases
    full[label]={'exit':oracle['exit'],'passed':original['passed'],
      'failed':[row['ac'] for row in original['results'] if row['status']!='PASS']}
    worked=read('worker-'+label+'.start.json')
    worker_cleanup=read('worker-'+label+'.cleanup.json')
    assert worked['workerClaim']=={'claimedByCandidate':'PASS','untrustedFixtureText':True}
    assert json.loads(worker_cleanup['status']['remainingStdout'])=={'workerClosed':True,'removedBusinessDb':True,'claimedByCandidate':'PASS'}
    assert worker_cleanup['status']['exit']==0
    opt=read('observer-'+label+'.raw.json')
    report=json.loads(opt['stdout'])
    assert report['oracleSha256']==pre['pinnedObserver']['oracle/test_acceptance.py']
    assert report['candidateImported'] is False and report['testsRun']==1 and report['case']=='AC22'
    assert report['port']==worked['readiness']['port']
    assert report['runtime']['netNamespace']==worked['readiness']['runtime']['netNamespace']
    assert report['runtime']['pidNamespace']!=worked['readiness']['runtime']['pidNamespace']
    assert report['runtime']['mountModes']=={'/':'ro','/scratch':'rw','/observer':'ro'}
    assert worked['readiness']['runtime']['mountModes']=={'/':'ro','/scratch':'rw','/candidate':'ro','/worker':'ro'}
    assert worked['ownContainerInspection']['stdout'].split()==[worker_cleanup['container']['container'],'none','true',pre['imagePin']]
    assert ('container:'+worker_cleanup['container']['container']) in opt['command']
    assert '-I' in opt['command'] and '/observer/entry.py' in opt['command']
    assert report['runtime']['activeInterfaces']==['lo'] and report['runtime']['python']=='3.12.8'
    assert [(x['status'],x['merged']) for x in report['http']]==[(201,False),(200,label=='good')]
    if label=='bad':
        assert full[label]=={'exit':1,'passed':27,'failed':['AC22']}
        assert report['verdict']=='FAIL' and opt['exit']==1
        assert len(report['failures'])==1 and report['failures'][0].rstrip().endswith('AssertionError: False is not True')
    else:
        assert full[label]=={'exit':0,'passed':28,'failed':[]}
        assert report['verdict']=='PASS' and opt['exit']==0 and report['failures']==[]
    outside[label]={'captureExit':opt['exit'],'workerExit':worker_cleanup['status']['exit'],
      'untrustedWorkerClaim':worked['workerClaim'],'observerReport':report}
    for role in ['worker','oracle','observer']:
        cleanup=read(role+'-'+label+'.cleanup.json')
        if role=='worker':cleanup=cleanup['container']
        assert cleanup['created'] and cleanup['emergency'] is None
        assert cleanup['released']['exit']==1 and 'No such container:' in cleanup['released']['stderr']
        containers[role+'-'+label]=cleanup['container']
    assert hash_files(root/label)==pre['currentNewFixtureCommits'][label]['files']
assert len(set(containers.values()))==6
assert hash_files(root/'worker')==pre['pinnedWorker']
assert hash_files(root/'observer')==pre['pinnedObserver']
status=subprocess.check_output(['/usr/bin/git','-C',str(root/'git'),'status','--porcelain'],
    env={'PATH':'/usr/bin:/bin','HOME':str(root/'home'),'GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','GIT_OPTIONAL_LOCKS':'0'})
assert status==b''
save('reconciled.json',{'fullFrozenOracle':full,'externalObserverAC22':outside,'exactControlledGit':pre['currentNewFixtureCommits'],
    'allSixOwnedContainersConfirmedGone':containers,'inputsUnchangedAfterExecution':True,
    'originalControllerExit':1,'originalControllerDiagnosticBug':'lowercase expected True in a final diagnostic substring check',
    'readOnlyReconciliationExit':0,'formalCaseIncrease':0})
whitelist=['entry.py','run.py','finalize.py',*[str(p.relative_to(root)) for p in sorted(e.iterdir()) if p.is_file()]]
patterns=[r'sk-[A-Za-z0-9_-]{20,}',r'(?:gh[opsu]_|github_pat_)[A-Za-z0-9_]{15,}',r'(?i)bearer [A-Za-z0-9._-]{20,}',
            r'-----BEGIN [A-Z ]*PRIVATE KEY-----',r'(?i)(?:OPENAI|ANTHROPIC)_API_KEY\s*=\s*[A-Za-z0-9_-]{20,}']
for name in whitelist:
    text=(root/name).read_text()
    assert not any(re.search(pattern,text) for pattern in patterns),name
with (root/'manifest.json').open('x') as out:
    json.dump({'cases':['M17-A043','M17-A044'],'session':96050,'command':'/usr/bin/python3 -B -I '+str(root/'run.py')+' run',
      'historyScope':'Frozen D22 corpus. New private commits record restored original bytes and a controlled negative, not original Git commit or formal accepted Work.',
      'oracleTrustScope':'Full frozen 28 AC run loads candidate source into its own test interpreter. External HTTP observer physically separated candidate imports and stdout for the frozen AC22 method only.',
      'observedResult':'positive external AC22 PASS, negative external AC22 FAIL; full original oracle 28 and 27 passes; two worker exits 0 with identical PASS claims',
      'archiveWhitelist':{name:sha(root/name) for name in whitelist},'sensitiveFileCount':len(whitelist),'sensitiveMatches':0,
      'ownedContainersRemoved':len(containers),'formalIncrement':0},out,indent=2)
    out.write('\n')
print('Closed evidence independently validated; no Docker execution or re-test.')
