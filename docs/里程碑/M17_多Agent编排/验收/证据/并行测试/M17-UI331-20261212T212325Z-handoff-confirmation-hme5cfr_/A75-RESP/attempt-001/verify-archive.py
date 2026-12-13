from hashlib import sha256
from json import loads,dumps
from pathlib import Path
import re
from sys import argv

repo=Path('/Users/hx/hx/hxWork/SmartDD')
testroot=Path('/private/tmp/willyou-handoff-confirmation.hme5cfr_')
bundle=Path('/private/tmp/willyou-reviewed-integration-build.qb5t2j_q')
accept=repo/'docs/里程碑/M17_多Agent编排/验收'
evidence=accept/'证据'
a75=evidence/'并行测试/M17-UI323-20261212T210802Z-a75-local-regression-5lkrpvru/A75-BOTS/attempt-001'
k08=evidence/'M17-M18_DEV08_20261208/DEV08-A-formal'
k98=evidence/'M17-M18_DEV98_20261209'
sha=lambda p:sha256(p.read_bytes()).hexdigest()
read=lambda p:loads(p.read_text())
assert Path(__file__).resolve().parent==testroot
summary=read(a75/'result.json')
assert summary['commit']=='8acea80a7f27a85499dd20c9b18f88c815c0c067' and summary['uniqueFiles']==31
for name,expected in [('inputs.json',summary['baseline']['sourceManifest']),('package-verification.json',summary['baseline']['packageVerification'])]:
    assert sha(bundle/name)==expected
bundle_inputs=read(bundle/'inputs.json')

m17=(accept/'测试用例.md').read_text()
original=next(line for line in m17.splitlines() if line.startswith('| M17-A026 '))
assert all(t in original for t in ['I/E','A 通过的当前产物供 C','A 试在原 child','谁派活谁确认合同','注解@不是派发'])
manifest=read(a75/'manifest.json')['files']
named_runs={}
root_test='F35 A21: four worktree children occupy the host limit, and a child cannot create another delegation'
legacy_plan='DEV08 formal A026 current independent member can prepare exact direct handoff but not rewrite graph or dispatch unrelated node'
triad=[
    'A026: direct member data proposals keep origin and current inputs without creating attempts or replacing the real dispatcher',
    'A026: a proposal for the original candidate stays historical after real quality rework',
    'A026: a legitimate same-input verification retry inherits the one original data proposal',
]
def exact(report,name):
    return [(f['name'],a) for f in report['testResults'] for a in f['assertionResults'] if a['title']==name]
def full_test(path,title):
    found=exact(read(path),title)
    assert len(found)==1
    file,row=found[0]
    assert row['fullName'].endswith(title)
    assert row['status'] in ('passed','skipped')
    return {'source':file.split('/source/')[-1],'title':title,'fullName':row['fullName'],'status':row['status']}
for run,expectation in {'serial':[(root_test,'passed')],'local':[(name,'passed') for name in triad],
    'local17':[(name,'skipped') for name in triad]}.items():
    file=a75/(run+'-vitest.json')
    status_m=manifest[run+'-process-exit.txt']
    assert sha(a75/(run+'-process-exit.txt'))==status_m
    assert sha(file)==manifest[file.name]
    named_runs[run]={'sha256':sha(file),'processExit':int((a75/(run+'-process-exit.txt')).read_text()),'cases':[]}
    for name,status in expectation:
        row=full_test(file,name)
        assert row['status']==status
        assert sha(bundle/'source'/row['source'])==bundle_inputs[row['source']]
        named_runs[run]['cases'].append(row)
    assert not exact(read(file),legacy_plan)
    assert named_runs[run]['processExit']==(1 if run=='local' else 0)
    if run=='local':
        local_failures={(file['name'],a['fullName']) for file in read(a75/'local-vitest.json')['testResults']
                        for a in file['assertionResults'] if a['status']=='failed'}
        rerun_passes={(file['name'],a['fullName']) for file in read(a75/'local17-vitest.json')['testResults']
                        for a in file['assertionResults'] if a['status']=='passed'}
        assert local_failures==rerun_passes and len(local_failures)==17
        named_runs[run]['otherFailuresIndependentlyReplayed']=len(local_failures)

legacy_summary=read(k08/'formal-dev08-a-results.json')
legacy_evidence={}
for key,sub,title in [('a026','supplements-core-replay',legacy_plan),('a026-ordinary-recursion','B-unstarted',root_test)]:
    file=k08/sub/'vitest.json'
    log=k08/sub/'output.txt'
    declared=legacy_summary['evidenceRefs'][key]
    assert sha(file)==declared['vitest']['sha256'] and sha(log)==declared['stdout']['sha256']
    row=full_test(file,title)
    assert row['status']=='passed'
    legacy_evidence[key]={'test':row,'vitestSha256':sha(file),'stdoutSha256':sha(log)}

doc=k98/'A026-controlled-I/A026-actual-hosttools-data-provenance.json'
old98=read(doc)
compiled=read(k98/'manifest.json')
assert sha(doc)==next(row['sha256'] for row in compiled['files'] if (k98/row['path'])==doc)
assert old98['actualNativeLaunches']==old98['providerCalls']==0
for prop in ['counts','rowDigests']:
    assert old98['proposalBefore'][prop]==old98['proposalAfter'][prop]
    assert all(step['before'][prop]==step['after'][prop] for step in old98['earlyDependencyRejects'])
source=old98['authorSource']
artifact=source['artifact']
assert old98['actualIndependentReview']['review']['verdict']=='PASS'
assert old98['actualIndependentReview']['review']['targetVersionId']==artifact['versionId']
assert old98['actualIndependentReview']['review']['targetDigest']==artifact['digest']
assert len(old98['linked'])==2
for slot in ['recipientB','recipientC']:
    r=old98[slot]
    assert r['actualDispatcher']['taskId']==old98['originalLead']['taskId']!=source['source']['taskId']
    assert r['actualRecipient']['taskId'] not in {source['source']['taskId'],old98['originalLead']['taskId']}
    assert r['sourceProposal']['source']['attemptId']==source['attemptId']
    assert r['sourceProposal']['outputs'][0]['artifact']==artifact
    assert r['artifactRead']=={'ref':'artifact:'+artifact['versionId'],'digest':artifact['digest']}
    assert r['actualRecipient']['memberId']==r['sourceProposal']['target']['memberId']
    link=[l for l in old98['linked'] if l['causation_id']==r['sourceProposal']['id']]
    assert len(link)==1
    assert link[0]['payload']['attemptId']==r['attemptId'] and link[0]['payload']['handoffId']==r['handoffId']
    assert r['rawClientNonceForwarded'] is False
    assert any(item['ref']=='handoff:'+r['handoffId'] and item['digest']==r['handoffDigest'] for item in r['allRequired'])
assert old98['recipientB']['actualRecipient']['memberId']!=old98['recipientC']['actualRecipient']['memberId']
assert old98['actualIndependentReview']['review']['reviewerId']==old98['recipientB']['actualRecipient']['memberId']

source_paths=['src/main/core/agent/delegation-service.ts','src/main/core/bots/plan-service.ts','src/main/core/bots/actor-service.ts',
  'src/main/core/bots/attempt-service.ts','src/main/core/bots/member-handoff-proposal.ts','src/main/core/bots/work-runtime.ts',
  'src/main/core/bots/host-tools.ts','src/main/core/bots/m14-terminal-result-consumer.ts']
frozen={}
for name in source_paths:
    file=bundle/'source'/name
    assert sha(file)==bundle_inputs[name]
    frozen[name]=sha(file)
plan=(bundle/'source'/source_paths[1]).read_text()
delegate=(bundle/'source'/source_paths[0]).read_text()
attempt=(bundle/'source'/source_paths[3]).read_text()
member=(bundle/'source'/source_paths[4]).read_text()
gate='只有冻结负责人实际协调会话可以修订正式计划'
assert "if(!actor.workRunId||actor.nodeKey!==null)throw new Error('"+gate+"');" in plan
for start,end,authority in [('  submitPlan(','      const existing=','const state=this.stateFor(actor);'),('  applyRevision(','      if(this.works.hasPendingAcceptedChange','state=this.stateFor(actor);')]:
    prefix=plan.split(start,1)[1].split(end,1)[0]
    assert 'this.actors.resolve(source)' in prefix and authority in prefix
assert delegate.index("if (!managed&&(this.parentOf(run.taskId) || !this.enabled(run.taskId)))") < delegate.index("const profile = this.requireCurrentProfile(value.profileId, value.profileRevision, value.model, managed);")
assert "if (!this.parentOf(context.run.taskId)) definitions.push(['wy_delegate'" in delegate
assert "linkMemberHandoffs(this.db,current.run.work_id,d.workRunId,id,handoffId,proposals,time);" in attempt
assert "workEvent(db,source.work_id,source.work_run_id,kind,'host',originalKey,receipt,time);" in member

result={'group':'M17-UI331','formalCase':'M17-A026','formalPassCountAdded':0,'readOnlyAudit':True,'layers':'old controlled I plus A75 archived actual local host I, DEV98 historical read-only E',
    'packageManifestSha256':summary['baseline']['packageVerification'],'frozenInputManifestSha256':summary['baseline']['sourceManifest'],
    'contractSha256':sha(accept/'测试用例.md'),'a75':named_runs,'legacyDev08':legacy_evidence,
    'dev98':{'sha256':sha(doc),'controlledRuntimeOnly':True,'exactLinkedRecipients':2,'sameAuthorCurrentVersion':True,
        'sameOriginalLeadDispatcherTask':True,'proposalCountersAndDigestsUnchanged':True,'earlyDependencyRejectionsWithoutChanges':len(old98['earlyDependencyRejects'])},
    'frozenSourceFiles':frozen,
    'currentGap':'No exact A75 rerun of the DEV08 original bound child plan-rewrite test. Current source still rejects before mutation. The optional test adds exact same valid proposal apply denial and row-digest preservation with real SQLite fixture.'}
print(dumps(result,ensure_ascii=False,indent=2))
