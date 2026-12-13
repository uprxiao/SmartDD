import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {lstatSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'vitest';
import {DatabaseSync} from 'node:sqlite';
import {botPlanDocumentSchema} from '@frozen/shared/bot-plan';
import {botTeamRulesSchema} from '@frozen/shared/bot-config';
import {validateBotPlan} from '@frozen/main/core/bots/plan-validation';
import {NativeDocumentWorkRuntime} from '@frozen/main/core/bots/native-document-work';
import {SoftwareVerificationManifest} from '@frozen/main/core/bots/software-verification-manifest';
import {SoftwareVerificationApprovals,softwareVerificationApprovalEvidence} from '@frozen/main/core/bots/software-verification-approvals';
import {assertBundledSoftwareNode,bundledSoftwareNodeIdentity} from '@frozen/main/core/bots/software-node-runtime';
import {softwareVerificationRuntimeId} from '@frozen/main/core/bots/software-verification-runtime';
import {readCoveredSoftwareCases} from '@frozen/main/core/bots/software-case-manifest';
import {renderArtifact,markdownTemplate} from '@frozen/main/core/bots/work-markdown';
import {BotQualityService} from '@frozen/main/core/bots/quality-service';
import {model,fixtureIds as id,criteria,roles,qaDimensions,finalCases,caseBlock,out} from './scenario.mjs';

const root='/private/tmp/willyou-actual-final-f4.8ozcraqc';
const bundle='/private/tmp/willyou-parent-delivery-build.7jq79w9_';
const native=join(bundle,'package/mac-arm64/WillYou.app/Contents/Resources/native');
const manifest=join(bundle,'package-verification.json');
const sha=(data:Buffer|string)=>createHash('sha256').update(data).digest('hex');
assert.equal(sha(readFileSync(manifest)),'37bb656f991b12e835da16715c3eb5a77af4b2dc29984b3c08fbdf539ec71d80');
const draft=model(), rules=botTeamRulesSchema.parse(draft.teamRules);
const requirement={id:id.requirement,digest:id.reqDigest,acceptanceCriteria:criteria,workTypeId:null,attachments:[]};
const members=Object.entries(roles).map(([key,role])=>({id:id[key],state:'active',
  revision:{config:{roleKeys:[role],skills:[]},review:key==='A'?{kind:'required',reviewerInstanceId:id.B}:{kind:'none'}}}));
const team={members,ruleRevision:{rules}};
const planContext={requirement,team};
const bindings=members.map(row=>({id:row.id,revisionId:id.configRev,state:'active'}));
const context={input:{workId:id.work,projectId:id.project,teamId:id.team,confirmationId:id.confirmation,requirementDigest:id.reqDigest,
  plan:{id:id.plan,digest:'1'.repeat(64)}},configuration:{team,bindings},work:{requirement}};
const plan=botPlanDocumentSchema.parse(draft.plan);
const validate=(candidate:unknown)=>validateBotPlan(botPlanDocumentSchema.parse(candidate),planContext as never).diagnostics;
const verifyManifest=(value=draft.verification,doc=plan)=>{
  const bytes=Buffer.from(JSON.stringify(value),'utf8');
  const source={bytes,confirmationId:id.confirmation,requirementDigest:id.reqDigest,content:{id:id.requirement,digest:sha(bytes)}};
  const {approvals}=new SoftwareVerificationManifest({readConfirmedVerificationManifest:()=>source} as never,()=>bundledSoftwareNodeIdentity(native)).bind(context as never,doc)!;
  return new SoftwareVerificationApprovals({} as never).checkPlanContract(context as never,doc,approvals);
};
const runtime=new NativeDocumentWorkRuntime({nativeAuthor:{}} as never) as unknown as {supportedPlan:(doc:unknown,rules:unknown,strict:boolean)=>unknown[]};

test('fixture is a clean new private Git red baseline; both QA passes need the same exact case inputs and native runtime',()=>{
  assert.equal(realpathSync(root),root);
  const project=join(root,'example-project');
  assert.equal(lstatSync(project).mode&0o777,0o700);
  const git=(...args:string[])=>execFileSync('/usr/bin/git',['--no-optional-locks','-C',project,...args],{
    encoding:'utf8',env:{PATH:'/usr/bin:/bin',HOME:join(root,'home'),TMPDIR:join(root,'tmp'),GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',GIT_ALLOW_PROTOCOL:''}
  }).trim();
  assert.equal(git('status','--porcelain=v1'),'');assert.equal(git('remote'),'');
  assert.deepEqual(git('ls-files').split('\n'),['author-check.mjs','counter.mjs','qa-final.mjs','spec.md']);
  assert(readFileSync(join(project,'counter.mjs'),'utf8').includes('feature pending'));
  const checks=verifyManifest();
  assert.deepEqual(checks.map(a=>a.check.kind),['author-self-test','author-self-test','actual-test','actual-test']);
  assert.deepEqual(checks.slice(2).map(a=>a.check.kind==='actual-test'&&a.check.dimension),qaDimensions);
  assert(checks.slice(2).every(a=>a.memberId===id.Q&&a.target.outputKey==='release'&&a.target.node.itemId==='integrate'));
  assert.equal(new Set(checks.slice(2).map(a=>softwareVerificationApprovalEvidence(a).id)).size,2);
  assert.deepEqual(checks.slice(2).map(a=>softwareVerificationRuntimeId(a.recipe)),Array(2).fill(softwareVerificationRuntimeId(checks[2].recipe)));
  const identity=bundledSoftwareNodeIdentity(native);
  assertBundledSoftwareNode(native,identity);
  writeFileSync(join(root,'proof','fixture-git-node.json'),JSON.stringify({head:git('rev-parse','HEAD'),tree:git('rev-parse','HEAD^{tree}'),identity,
    trackedFiles:git('ls-files').split('\n').map(name=>({name,sha256:sha(readFileSync(join(project,name)))})),softwareApprovals:checks.map(a=>({node:a.nodeKey,check:a.check,target:a.target,softwareApproval:softwareVerificationApprovalEvidence(a)}))},null,2)+'\n');
});

test('frozen production plan, native task gate and approved recipe binder accept the covered two-dimension QA graph',()=>{
 assert.deepEqual(validate(plan),[]);
 assert.deepEqual(runtime.supportedPlan(plan,rules,false),[]);
 assert.deepEqual(runtime.supportedPlan(plan,rules,true),[]);
 const qa=plan.entries.find(n=>n.id==='qa-final')!;
 assert.equal(qa.kind,'task');
 assert.deepEqual(qa.access,{mode:'enforced-read-only',workspace:'private-work-documents',policyRef:'willyou-host-private-documents-v1',paths:[]});
 assert.deepEqual(qa.dependsOn.map(d=>d.itemId),['integrate','cases','product-coverage']);
 assert.equal(plan.checks[2].reviewer.itemId,'qa-final');
 assert.deepEqual(plan.checks[2].dimensions,qaDimensions);
});

test('missing coverage, wrong independent actor, weakened recipe and wrong release each fail their actual frozen validator',()=>{
 const withoutCoverage=structuredClone(plan);
 const qa=withoutCoverage.entries.find(n=>n.id==='qa-final')!;
 assert(qa.kind==='task');qa.inputs=qa.inputs.filter(x=>x.kind!=='output'||x.source.node.itemId!=='cases');
 assert(validate(withoutCoverage).some(d=>d.code==='required-coverage-input'));
 const wrong=structuredClone(plan);
 const task=wrong.entries.find(n=>n.id==='qa-final')!;
 task.ownerInstanceId=id.I;
 assert(validate(wrong).some(d=>d.code==='rule-reviewer'));
 const recipeMissing=structuredClone(draft.verification);recipeMissing.recipes.pop();
 assert.throws(()=>verifyManifest(recipeMissing),/缺原作者或独立 QA/);
 const wrongTarget=structuredClone(draft.verification);wrongTarget.recipes[3].target=out('author','candidate');
 assert.throws(()=>verifyManifest(wrongTarget),/团队测试及原验收项/);
 const wrongCases=structuredClone(draft.verification);wrongCases.recipes[3].recipe.cases.pop();
 assert.throws(()=>verifyManifest(wrongCases),/实际用例与已确认验收编号/);
 const duplicate=structuredClone(draft.verification);duplicate.recipes[3]=structuredClone(duplicate.recipes[2]);
 assert.throws(()=>verifyManifest(duplicate),/重复/);
});

test('production coverage parser compares original exact case bytes against both approved Node runs',()=>{
 const template=markdownTemplate('test-cases');
 const section=caseBlock;
 const {bytes}=renderArtifact('test-cases',{},Object.fromEntries(template.sections.map(([key])=>[key,key==='cases'?section:'private positive control'])));
 const artifact={ref:{artifactId:id.requirement,versionId:id.plan,ordinal:1,digest:sha(bytes)},markdown:bytes.toString('utf8')};
 const covered=[{artifact,reviews:[{receiptId:id.confirmation,memberId:id.P,evidenceIds:[id.configRev]}]}];
 const bad=structuredClone(finalCases);bad[0].expectedStdout='fake pass\n';
 assert.throws(()=>readCoveredSoftwareCases(covered,bad),/不符/);
 assert.throws(()=>readCoveredSoftwareCases([],finalCases),/不符/);
 const after=readCoveredSoftwareCases(covered,finalCases);
 assert.deepEqual(after.cases,finalCases);
 assert.deepEqual(after.bindings[0].cases,['AC1','AC2']);
});

test('explicit final-integration-test private QA fails semantic validation; alternate workspace fails frozen native contract',()=>{
 const doc=structuredClone(plan);
 const author=doc.entries[0],proof=doc.entries[2],qa=doc.entries[5];
 assert(author.kind==='task'&&proof.kind==='task'&&qa.kind==='task');
 const optional=structuredClone(author);optional.id='extra-module';
 optional.outputs[0].key='extra';optional.access.paths=[{path:'extra.mjs',operation:'write'}];
 doc.entries.push(optional);
 proof.dependsOn.push({itemId:'extra-module'});
 proof.inputs.push({kind:'output',source:out('extra-module','extra'),artifactType:'a045-candidate',versionPolicy:'current'});
 proof.integration!.sources.push(out('extra-module','extra'));
 proof.access.paths.push({path:'extra.mjs',operation:'write'});
 author.validation.push({key:'after-merge',expected:'exact final release on newly supplied extra source',criterionIds:['AC2'],
  defer:{authoredOutputKey:'candidate',missing:[{path:'extra.mjs',producer:out('extra-module','extra')}],
   final:{integrated:out('integrate','release'),validator:{itemId:'qa-final'},validationKey:'final-ac'}}});
 qa.validation.push({key:'final-ac',expected:'separate exact final tests',criterionIds:['AC2']});
 assert(validate(doc).some(d=>d.code==='defer-final'));
 qa.access={mode:'read-intent',workspace:'shared-directory',policyRef:'fixture-author-write',paths:[{path:'counter.mjs',operation:'read'}]};
 assert(!validate(doc).some(d=>d.code==='defer-final'));
 assert.throws(()=>runtime.supportedPlan(doc,rules,false),/必要软件复核须由独立成员在受准私有范围/);
});

test('A74 real quality gate blocks the latest dedicated integration even if the exact independent test gate has passed',()=>{
 const db=new DatabaseSync(':memory:');
 db.exec('CREATE TABLE bot_review_receipts(id TEXT,binding_key TEXT,reviewer_id TEXT,work_run_id TEXT,target_artifact_id TEXT,target_version_id TEXT,verdict TEXT,created_at INTEGER)');
 const target={nodeKey:'integrate',outputKey:'release',artifactId:id.plan,artifactType:'a045-integrated',template:{kind:'implementation',version:1},
   authorId:id.I,ref:{artifactId:id.plan,versionId:id.confirmation,ordinal:1,digest:'2'.repeat(64)},
   inputs:[],gitProof:{workspaceId:id.project,commitSha:'1'.repeat(40)}};
 const projected={run:{id:id.work,work_id:id.work},plan:{document:plan},work:{requirement},
   nodes:[{row:{node_key:'integrate',state:'complete',instance_id:id.I},contract:{checks:[plan.checks[2]],task:plan.entries[2]}}]};
 const attempts={attachDependencyValidator(){},attachReattemptValidator(){},listInternal:()=>[]};
 const artifacts={db,exact:()=>target,assertInputsCurrent(){}};
 const facts={list:()=>[],currentEvidence(){throw Error('empty facts fixture');}};
 const actor={snapshot:()=>({team:{allMemberBindings:members.map(m=>({id:m.id,review:m.revision.review})),ruleRevision:{rules}}})};
 const plans={hostRun:()=>projected};
 const service=new BotQualityService(attempts as never,artifacts as never,facts as never,actor as never,plans as never);
 const hostedTestName='rule:'+id.finalRule+':final-test';
 Object.assign(service,{checkOnArtifact:()=>({key:hostedTestName,status:'PASS',receiptId:id.configRev,evidenceIds:[id.plan,id.requirement]}),coverageReady:()=>true});
 const gates=service.artifactGates(id.work,target.ref);
 db.close();
 assert.equal(gates.find(g=>g.key===hostedTestName)?.status,'PASS');
 const blocked=gates.find(g=>g.key==='ordinary-bug-policy');
 assert.equal(blocked?.status,'BLOCKED');
 assert.match(blocked?.reason??'',/当前变更事实缺证/);
 writeFileSync(join(root,'proof','final-integrated-gate.json'),JSON.stringify({controlOnly:'Synthetic current QA pass, production artifactGates decision with no fabricated change-fact',
   gitIntegration:{commit:target.gitProof.commitSha,nativeCommand:false},gates},null,2)+'\n');
});
