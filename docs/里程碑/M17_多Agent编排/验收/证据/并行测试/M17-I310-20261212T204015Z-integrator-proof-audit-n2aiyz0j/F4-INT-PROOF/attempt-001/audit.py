from copy import deepcopy
from hashlib import sha256
import json
import sys
from pathlib import Path

root=Path('/private/tmp/willyou-integrator-proof-audit.n2aiyz0j')
assert len(sys.argv)==1 or sys.argv[1:]==['--check']
bundle=Path('/private/tmp/willyou-parent-delivery-build.7jq79w9_')
b303=Path('/private/tmp/willyou-actual-final-f4.8ozcraqc')
repo=Path('/Users/hx/hx/hxWork/SmartDD')
stage=repo/'docs/里程碑/M17_多Agent编排'
evidence=stage/'验收/证据'
assert root.resolve()==root and root.stat().st_mode&0o777==0o700
files={}
def load(path,base):
    assert path.is_relative_to(base) and path.resolve(strict=True)==path and path.is_file()
    b=path.read_bytes()
    files[str(path)]=sha256(b).hexdigest()
    return b
def j(path,base):
    return json.loads(load(path,base))
def source(path):
    p=bundle/'source'/path
    return (path,load(p,bundle).decode())
def quote(text,needle):
    path,s=text
    positions=[i for i,line in enumerate(s.splitlines(),1) if needle in line]
    assert len(positions)==1,(path,needle,positions)
    return {'source':path,'line':positions[0],'sha256':files[str(bundle/'source'/path)]}
def require(text,*tokens):
    for token in tokens:
        assert token in text[1],(text[0],token)
def write(name,data):
    p=root/name
    if sys.argv[1:]:
        assert json.loads(p.read_text())==data,name
        return
    with p.open('x') as f:
        json.dump(data,f,ensure_ascii=False,indent=2)
        f.write('\n')

m=j(bundle/'package-verification.json',bundle)
assert files[str(bundle/'package-verification.json')]=='37bb656f991b12e835da16715c3eb5a77af4b2dc29984b3c08fbdf539ec71d80'
assert m['codeSignatureVerified'] and all(m['checks'][k]=='passed' for k in ('sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'))
seal=j(b303/'manifest.json',b303)
assert files[str(b303/'manifest.json')]=='cfdd057b36893f96a0452d0bd871855f284bb364937517572af10ce69a03f3e9'
def i303(rel):
    path=b303/rel
    obj=j(path,b303)
    assert files[str(path)]==seal['files'][rel]
    return obj
frozen_blocker=i303('proof/final-integrated-gate.json')
frozen_result=i303('result.json')
assert frozen_result['vitest']=={'passed':6,'failed':0}
assert [(g['key'].split(':')[-1],g['status']) for g in frozen_blocker['gates']]==[('final-test','PASS'),('ordinary-bug-policy','BLOCKED')]
assert frozen_blocker['gates'][1]['applicability']=='unknown'
assert frozen_blocker['gitIntegration']['nativeCommand'] is False

requirements=load(stage/'需求.md',stage).decode()
contract=load(stage/'验收/测试用例.md',stage).decode()
old_contract=load(evidence/'M17-M18_DEV11_20261208/DEV11-A-regression/M17-A2.0-contract.md',evidence).decode()
def section(data,prefix):
    found=[line for line in data.splitlines() if line.startswith(prefix)]
    assert len(found)==1,prefix
    return found[0]
for label in ('| R07 |','| R08 |','| R13 |','| R28 |'):
    section(requirements,label)
assert '事实不足/规则冲突不能免审' in section(requirements,'| R28 |')
assert '代码实现审核/必要独立 QA 测试、作者自测及产品对用例的业务覆盖确认分别登记' in section(requirements,'| R07 |')
assert '同键返回原结果' in section(contract,'| M17-A045 ')
assert 'F1/F4' in section(old_contract,'| M17-A045 ')
assert '真实集成和当前最终测试' in section(old_contract,'| M17-A045 ')

quality=source('src/main/core/bots/quality-service.ts')
git=source('src/main/core/bots/git-integration-service.ts')
workspace=source('src/main/core/agent/git-workspaces.ts')
authority=source('src/main/core/bots/m14-git-artifact-authority.ts')
inputs=source('src/main/core/bots/m14-git-input-authority.ts')
review=source('src/main/core/bots/code-review-evidence.ts')
context=source('src/main/core/bots/context-runtime.ts')
diff=source('src/main/core/bots/artifact-diff-service.ts')
attempt=source('src/main/core/bots/attempt-service.ts')
native=source('src/main/core/bots/native-document-work.ts')
plan=source('src/main/core/bots/plan-validation.ts')
delivery=source('src/main/core/bots/work-runtime.ts')
wiring=source('src/main/index.ts')
test=source('src/main/core/bots/plan-service.test.ts')
approval=source('src/main/core/bots/software-verification-approvals.ts')
policy=source('src/main/core/bots/quality-engine.ts')
record_rows=source('src/main/core/bots/artifact-service.ts')
follow=source('src/main/core/bots/work-control.ts')

require(git,'WHERE work_id=? AND work_run_id=? AND causation_id=? AND kind=? AND authority=',
   'z.array(z.object({payload_json:z.string()})).max(1)','attemptId:row.id,contractDigest:row.contract_digest,inputDigest:row.input_digest',
   'intent.digest!==digest||botCanonicalDigest(intent.facts)!==digest',
   'receipt.operationId!==intent.operationId||receipt.intentDigest!==intent.digest||receipt.candidate.operationRef',
   'receipt.observationDigest!==botCanonicalDigest(receipt.observation)',
   'candidate.operationRef||botCanonicalDigest(receipt.candidate)!==botCanonicalDigest(candidate)||receipt.proofDigest!==proof.receiptDigest',
   'verifyPublication(actor:ActualBotActor,row:ExecutionAttemptRow','try{')
require(workspace,"'--no-deref','-m','WillYou-Integration: '+operationId,original.branch,after,before",
   'const original=inspect()','if(before!==after)','checkout:finished.checkout,repo:finished.repo,common:finished.common,gitDir:finished.gitDir')
require(authority,'observeIntegration(projectId:string','proof.baseCommit===proof.commitSha',"proof.commitSha+'\\0WillYou-Integration: '+operationId",
   'historicalSource(artifact:BotArtifactView','assertRegisteredGitCheckout','exactLocalGitObjectStore','proof.receiptDigest!==digest')
require(inputs,'integrationCandidate(row:ExecutionAttemptRow)','!this.d.attempts.dependencyReady(row.work_run_id,row.node_key,key)',
   'historical.historicalSource(artifact,required.projectId,required.teamId)','const containsAll=', 'this.candidateScope(repo,row',
   'outputKey:contract.outputKey,approved,workspaceId:workspace.workspace_id,baseCommit:base,commitSha:target,physical:observeRegisteredGitCheckout(workspace)')
require(record_rows,'if(integration)this.gitIntegration?.(actor,row,candidate,proof)')
require(wiring,'botArtifactService.attachGitIntegration','const botQuality=new BotQualityService')
require(quality,"const fullReview=bugReview.kind==='default-skip'&&target.gitProof?.nativeCommand",
   'failedReviews.every(old=>old.binding_key===memberKey&&old.reviewer_id===binding.reviewerInstanceId)',
   "gate.key===memberKey&&gate.status==='PASS'",
   'gate.targetVersionId===target.ref.versionId&&gate.dimensions&&gate.dimensions.length>=2',
   "key:'ordinary-bug-policy',applicability:applies",
   'const author=this.baseNode(row.work_run_id,target.nodeKey','const parent=this.baseNode(runId,dependencyKey)',
   'const sameTargetCheck=checks.some','if(!sameTargetCheck',
   "if(required.waitForKinds?.length)", "if(!this.coverageReady(runId,check))return false")
require(policy,"ordinaryBugReviewApplicability","if(change.kind==='unknown')return 'unknown';","o.kind==='change-fact'")
require(review,'report.template.kind!==\'review\'','observations:input.dimensions.map','changeFact:null','input.payload.complete!==true',
   'sourceMaterial.some(hunk=>hunk.includes(d.excerpt))','material.baseCommit!==git.baseCommit||material.commit!==git.commitSha')
require(context,'reviewDiffs.reviewMaterial','reviewInputRef(target.ref.versionId)','quality.requiresCodeReviewMaterial(row,artifact)')
require(diff,'this.authority.historicalSource','reviewMaterial(input','},true);')
require(attempt,'private reviewOrigin(runId:string,key:string)','!this.terminalVerified(a)','state=\'consumed\'',
   'a.source_actor_id!==lead.id||a.source_task_id!==lead.task_id','registerHostReview(runId:string,key:string)')
require(native,'hostReviewAllowed:(runId,key,leadTaskId)',"o.purpose!=='review-evidence'||o.template.kind!=='review'",'producer.task.ownerInstanceId===reviewer.task.ownerInstanceId')
require(plan,"validator.task.access.workspace==='private-work-documents'",'required-coverage-input','required-check-order','independent-duties')
require(approval,"check.kind==='actual-test'",'missingReviewValidation')
require(delivery,"const facts=this.deliveryFacts(runId);if(!facts)","if(JSON.parse(original.payload_json).intentDigest!==intentDigest)",
   'verifyDelivery(runId:string)','this.deliveryRelations(runId)')
require(follow,"this.authority?.reconcileDelivery?.(runId,checked.receiptId)","'work-delivery-verified'")
require(test,'A041/A085: authorized independent reviewer sees sealed author command observations beside the frozen software report',
   'A021/A038 real integrated Git input through an independent review',
   'A043: frozen deferral cannot hide own/predecessor/unowned')

shape=i303('proof/plan.shape-only.json')
rules=i303('proof/team-rules.shape-only.json')
amended=deepcopy(shape)
producer=next(n for n in amended['entries'] if n['id']=='integrate')
member_review=deepcopy(next(n for n in amended['entries'] if n['id']=='review-code'))
assert producer['ownerInstanceId']!=member_review['ownerInstanceId']
assert member_review['id']=='review-code'
member_review['id']='review-release'
member_review['goal']='核对本次专属集成实际当前 Git 版本的工程及业务两维，并独立安全收尾'
member_review['dependsOn']=[{'itemId':'integrate'}]
member_review['inputs']=[member_review['inputs'][0],{'kind':'output','source':{'node':{'itemId':'integrate'},'outputKey':'release'},
  'artifactType':'a045-integrated','versionPolicy':'current'}]
member_review['outputs'][0]['artifactType']='a045-release-review'
member_review['validation'][0]['documentCheck']['text']='本次专属集成实际范围'
qa=next(n for n in amended['entries'] if n['id']=='qa-final')
assert qa['ownerInstanceId']!=member_review['ownerInstanceId']
qa['dependsOn'].append({'itemId':'review-release'})
amended['entries'].insert(amended['entries'].index(qa),member_review)
amended['checks'].append({
 'binding':{'kind':'member-review','authorInstanceId':producer['ownerInstanceId']},
 'target':{'node':{'itemId':'integrate'},'outputKey':'release'},
 'reviewer':{'itemId':'review-release'},
 'dimensions':['technical','business'],
})
rules=deepcopy(rules)
next(c for r in rules['rules'] for c in r['checks'] if c['kind']=='test')['waitForKinds']=['coverage','review']
assert amended['delivery']==shape['delivery']
assert amended['requirement']==shape['requirement']
assert len(amended['entries'])==len(shape['entries'])+1
assert member_review['access']['mode']=='enforced-read-only'
assert member_review['outputs'][0]['purpose']=='review-evidence'
assert set(i['itemId'] for i in qa['dependsOn'])=={'cases','product-coverage','integrate','review-release'}
write('plan-adjustment.shape-only.json',{
 'scope':'Frozen-source-derived planned shape; synthetic IDs; never submit as a real model plan',
 'productionValidatorsReexecutedForThisAmendment':False,'document':amended,'teamRules':rules,
 'additionalRequiredMemberReview':{'memberId':producer['ownerInstanceId'],'review':{'kind':'required','reviewerInstanceId':member_review['ownerInstanceId']}},
 'sameMembersPolicy':'Can reuse B only after release of own upstream attempt; Q and integrator are distinct',
})
parallel=evidence/'并行测试'
def one_read(pattern):
    found=list(parallel.glob(pattern))
    assert len(found)==1
    return load(found[0],evidence).decode()
is230=one_read('M17-IS230-*/README.md')
s234=one_read('M17-S234-*/README.md')
is222=one_read('M17-IS222-*/README.md')
assert '首次快进到 V2 后同键复核，异键拒绝' in is230
assert '真实工作树、对象、文件和引用变更历史' in s234
assert '首版提交后未形成审核回执' in is222
write('result.json',{
 'group':'I310','caseId':'M17-A045','formalPassesAdded':0,'packageVerificationSha256':files[str(bundle/'package-verification.json')],
 'result':'Scoped integration proof plus same-version full independent member code review fits the regular A045 fallback, no change classification or exemption; fix and real run pending',
 'readOnlyRetainedValidation':{
    'accept':['original unique host intent and applied in same WorkRun/Attempt, bound authorized original source and immutable hashes',
              'exact current published release output/ref and actual physical managed worktree, commit object and independent registered provenance',
              'distinct author/QA/reviewer roles; terminations and all current actual inputs correct; original source receipts and gates still current'],
    'deny':['no-op base equals head', 'wrong Work/Run/Attempt or task/binding/generation','missing, duplicate, changed or wrong authority intent/application',
            'current or original checkout/branch SHA mismatch', 'unknown/improperly recovered execution', 'old/fake underlying object or wrong commit/receipt digest',
            'old/upstream review or QA as code review','missing/incomplete/pass submitted before actual reviewer drain','unknown exempt or conditional policy bypass'],
 },
 'sourceAnchors':[
   quote(git,'private facts(actor:'),quote(git,'private applied(row:'),quote(git,'verifyPublication(actor:'),quote(workspace,'const finished=inspect()'),
   quote(authority,'observeIntegration(projectId:'),quote(authority,'historicalSource(artifact:'),
   quote(inputs,'integrationCandidate(row:'),quote(quality,'const fullReview='),quote(quality,'const parent=this.baseNode(runId,dependencyKey)'),
   quote(quality,'const author=this.baseNode(row.work_run_id,target.nodeKey'),
   quote(quality,'const sameTargetCheck=checks.some'),quote(review,'sourceMaterial.some(hunk'),quote(attempt,'private reviewOrigin('),
   quote(native,'hostReviewAllowed:(runId,key,leadTaskId)'),quote(delivery,'requestDelivery(actor:ActualBotActor'),quote(follow,'this.authority?.reconcileDelivery'),
   quote(test,"it('A041/A085: authorized independent reviewer"),quote(test,"it('A021/A038 real integrated Git input"),
 ],
 'pendingBeyondProposedFix':['new frozen plan configuration and genuine current same-version integration code review',
   'actual integrated launch Git writer profile and physical Node verification host qualification',
   'software early/duplicate same-turn delivery requests and all M14 relation/child pieces after actual real run',
   'no current production green, GUI, role qualification or provider run by I310'],
 'archivesAndFrozenSources':files,
})
