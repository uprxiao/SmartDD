import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {lstatSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'vitest';
import {DatabaseSync} from 'node:sqlite';
import {BotQualityService} from '@frozen/main/core/bots/quality-service';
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
import {model,fixtureIds as id,criteria,roles,qaDimensions,finalCases,caseBlock,out} from './scenario.mjs';

const root='/private/tmp/willyou-independent-release-qa.muw944x6';
const bundle='/private/tmp/willyou-parent-delivery-build.7jq79w9_';
const native=join(bundle,'package/mac-arm64/WillYou.app/Contents/Resources/native');
const manifest=join(bundle,'package-verification.json');
const sha=(data:Buffer|string)=>createHash('sha256').update(data).digest('hex');
assert.equal(sha(readFileSync(manifest)),'37bb656f991b12e835da16715c3eb5a77af4b2dc29984b3c08fbdf539ec71d80');
const draft=model(), rules=botTeamRulesSchema.parse(draft.teamRules);
const requirement={id:id.requirement,digest:id.reqDigest,acceptanceCriteria:criteria,workTypeId:null,attachments:[]};
const members=Object.entries(roles).map(([key,role])=>({id:id[key],state:'active',
  revision:{config:{roleKeys:[role],skills:[]},review:key==='A'?{kind:'required',reviewerInstanceId:id.B}:key==='I'?{kind:'required',reviewerInstanceId:id.B2}:{kind:'none'}}}));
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
  const project=join(root,'a045-f4-project-preflight');
  assert.equal(lstatSync(project).mode&0o777,0o700);
  const git=(...args:string[])=>execFileSync('/usr/bin/git',['--no-optional-locks','-C',project,...args],{
    encoding:'utf8',env:{PATH:'/usr/bin:/bin',HOME:join(root,'fixture-home'),TMPDIR:join(root,'fixture-tmp'),GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',GIT_ALLOW_PROTOCOL:''}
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
  writeFileSync(join(process.env.UI318_PREFLIGHT_EVIDENCE!,'fixture-git-node.json'),JSON.stringify({head:git('rev-parse','HEAD'),tree:git('rev-parse','HEAD^{tree}'),identity,
    trackedFiles:git('ls-files').split('\n').map(name=>({name,sha256:sha(readFileSync(join(project,name)))})),softwareApprovals:checks.map(a=>({node:a.nodeKey,check:a.check,target:a.target,softwareApproval:softwareVerificationApprovalEvidence(a)}))},null,2)+'\n');
});

test('frozen production plan, native task gate and approved recipe binder accept the covered two-dimension QA graph',()=>{
 assert.deepEqual(validate(plan),[]);
 assert.deepEqual(runtime.supportedPlan(plan,rules,false),[]);
 assert.deepEqual(runtime.supportedPlan(plan,rules,true),[]);
 const qa=plan.entries.find(n=>n.id==='qa-final')!;
 assert.equal(qa.kind,'task');
 assert.deepEqual(qa.access,{mode:'enforced-read-only',workspace:'private-work-documents',policyRef:'willyou-host-private-documents-v1',paths:[]});
 assert.deepEqual(qa.dependsOn.map(d=>d.itemId),['integrate','review-release','cases','product-coverage']);
 assert.equal(plan.checks[3].reviewer.itemId,'qa-final');
 assert.deepEqual(plan.checks[2],{binding:{kind:'member-review',authorInstanceId:id.I},target:out('integrate','release'),reviewer:{itemId:'review-release'},dimensions:['technical','business']});
 assert.deepEqual(plan.checks[3].dimensions,qaDimensions);
 assert.deepEqual(rules.rules[1].checks[0].waitForKinds,['coverage','review']);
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

test('current frozen explicit deferred final validates private read-only scope; damaged proof/policy and shared scope reject',()=>{
 const doc=structuredClone(plan);
 const author=doc.entries[0],proof=doc.entries[2],qa=doc.entries.find(x=>x.id==='qa-final')!;
 assert(author.kind==='task'&&proof.kind==='task'&&qa.kind==='task');
 const optional=structuredClone(author);optional.id='extra-module';
 optional.outputs[0].key='extra';optional.access.paths=[{path:'extra.mjs',operation:'write'}];
 const extraReview=structuredClone(doc.entries.find(x=>x.id==='review-code')!);
 assert(extraReview.kind==='task');
 extraReview.id='review-extra';
 extraReview.dependsOn=[{itemId:'extra-module'}];
 extraReview.inputs=extraReview.inputs.map(x=>x.kind==='output'?{...x,source:out('extra-module','extra')}:x);
 doc.entries.push(optional,extraReview);
 doc.checks.push({binding:{kind:'member-review',authorInstanceId:id.A},target:out('extra-module','extra'),reviewer:{itemId:'review-extra'},dimensions:['technical','business']});
 proof.dependsOn.push({itemId:'extra-module'},{itemId:'review-extra'});
 proof.inputs.push({kind:'output',source:out('extra-module','extra'),artifactType:'a045-candidate',versionPolicy:'current'});
 proof.integration!.sources.push(out('extra-module','extra'));
 proof.access.paths.push({path:'extra.mjs',operation:'write'});
 author.validation.push({key:'after-merge',expected:'exact final release on newly supplied extra source',criterionIds:['AC2'],
  defer:{authoredOutputKey:'candidate',missing:[{path:'extra.mjs',producer:out('extra-module','extra')}],
   final:{integrated:out('integrate','release'),validator:{itemId:'qa-final'},validationKey:'final-ac'}}});
 qa.validation.push({key:'final-ac',expected:'separate exact final tests',criterionIds:['AC2']});
 const accepted=validate(doc).map(d=>d.code);
 assert.deepEqual(accepted,[]);
 assert.doesNotThrow(()=>runtime.supportedPlan(doc,rules,false));
 assert.doesNotThrow(()=>runtime.supportedPlan(doc,rules,true));
 const validPrivate=structuredClone(qa.access),last=qa.validation.at(-1)!;
 last.documentCheck={kind:'section-text',outputKey:'report',section:'results',match:'contains',text:'fake proof'};
 assert(validate(doc).some(d=>d.code==='defer-final'));
 delete last.documentCheck;
 qa.access={...validPrivate,policyRef:'wrong-private-policy'};
 assert(validate(doc).some(d=>d.code==='defer-final'));
 assert.throws(()=>runtime.supportedPlan(doc,rules,false),/access.policyRef/);
 qa.access={mode:'read-intent',workspace:'shared-directory',policyRef:'fixture-author-write',paths:[{path:'counter.mjs',operation:'read'}]};
 assert.throws(()=>runtime.supportedPlan(doc,rules,false),/必要软件复核须由独立成员在受准私有范围|最终集成验证须使用独立只读成员/);
 writeFileSync(join(process.env.UI318_PREFLIGHT_EVIDENCE!,'deferred-private-revalidation.json'),JSON.stringify({accepted,damagedPolicyAndDocumentProofRejected:true,sharedNativeRejected:true},null,2)+'\n');
});


test('production validator requires the release distinct frozen independent reviewer, review ordering, current inputs and both QA dimensions',()=>{
 const cases:Record<string,unknown>={};
 const controls=[
  ['no-release-review', (p: typeof plan)=>{p.checks=p.checks.filter(x=>x.reviewer.itemId!=='review-release');}],
  ['release-self-review', (p: typeof plan)=>{p.entries.find(x=>x.id==='review-release')!.ownerInstanceId=id.I;}],
  ['release-review-upstream-target', (p: typeof plan)=>{p.checks.find(x=>x.reviewer.itemId==='review-release')!.target=out('author','candidate');}],
  ['release-review-solo-dimension', (p: typeof plan)=>{p.checks.find(x=>x.reviewer.itemId==='review-release')!.dimensions=['technical'];}],
  ['missing-qa-predecessor-review', (p: typeof plan)=>{const qa=p.entries.find(x=>x.id==='qa-final')!; assert(qa.kind==='task'); qa.dependsOn=qa.dependsOn.filter(v=>v.itemId!=='review-release'); qa.inputs=qa.inputs.filter(v=>v.kind!=='output'||v.source.node.itemId!=='review-release');}],
  ['qa-missing-second-dimension', (p: typeof plan)=>{p.checks.find(x=>x.reviewer.itemId==='qa-final')!.dimensions=['final-first'];}],
 ] as const;
 for(const [name, mutate] of controls){
  const input=structuredClone(plan);mutate(input);cases[name]=validate(input).map(d=>d.code);
 }
 writeFileSync(join(process.env.UI318_PREFLIGHT_EVIDENCE!,'release-negative-diagnostics.json'),JSON.stringify(cases,null,2)+'\n');
 assert((cases['no-release-review'] as string[]).length>0);
 assert((cases['release-self-review'] as string[]).length>0);
 assert((cases['release-review-upstream-target'] as string[]).length>0);
 assert((cases['missing-qa-predecessor-review'] as string[]).length>0);
 assert((cases['qa-missing-second-dimension'] as string[]).length>0);
 assert.deepEqual(cases['release-review-solo-dimension'],[], 'Deep quality requires two-dimensional review even when planning schema accepts a single declared dimension');
});

test('production QA eligibility requires independent release review and current covered cases; each dimension has its own approved identity',()=>{
  const db=new DatabaseSync(':memory:');
  const ref=(idTail:string)=>({artifactId:'30000000-0000-4000-8000-'+idTail,versionId:'40000000-0000-4000-8000-'+idTail,ordinal:1,digest:sha(idTail)});
  const software=ref('000000000001'),testCases=ref('000000000002');
  const release={nodeKey:'integrate',outputKey:'release',authorId:id.I,ref:software,source:{taskId:'actual-integrator-control'},
    template:{kind:'implementation',version:1},gitProof:{commitSha:'a'.repeat(40)}};
  const caseText=renderArtifact('test-cases',{},Object.fromEntries(markdownTemplate('test-cases').sections.map(([key])=>[key,key==='cases'?caseBlock:'Controlled root'])));
  const coveredArtifact={nodeKey:'cases',outputKey:'cases',authorId:id.C,ref:structuredClone(testCases),template:{kind:'test-cases',version:1},
    markdown:caseText.bytes.toString('utf8')};
  const keys={code:'member:'+id.I,coverage:'rule:'+id.coverageRule+':'+id.coverageKey,qa:'rule:'+id.finalRule+':'+id.finalKey};
  const final=plan.checks.find(c=>c.reviewer.itemId==='qa-final')!;
  const code=plan.checks.find(c=>c.reviewer.itemId==='review-release')!;
  const coverage=plan.checks.find(c=>c.reviewer.itemId==='product-coverage')!;
  const registry=new Map([['integrate',release],['cases',coveredArtifact]]);
  const nodes=plan.entries.map(task=>({row:{node_key:task.id,instance_id:task.ownerInstanceId},contract:{task,
    dependencies:task.kind==='task'?task.dependsOn.map(x=>x.itemId):[],
    checks:plan.checks.filter(check=>[check.reviewer.itemId,check.target.node.itemId].includes(task.id))}}));
  const host={run:{work_id:id.work},nodes,plan:{document:plan}};
  let codePass=false,coveragePass=false,caseCurrent=true,authorMayNotAct=false;
  const row={work_run_id:id.work,node_key:'qa-final',member_id:id.Q,agent_task_id:'actual-qa-control'};
  const inputs=()=>[{kind:'artifact',artifact:release.ref},{kind:'artifact',artifact:caseCurrent?coveredArtifact.ref:{...coveredArtifact.ref,digest:sha('stale')}}];
  const authority=new BotQualityService({attachDependencyValidator(){},attachReattemptValidator(){},inputs} as never,{
    db, current:(_run:string,source:{node:{itemId:string}})=>registry.get(source.node.itemId),assertInputsCurrent(){},
  } as never,{} as never,{snapshot:()=>({team:{ruleRevision:{rules}}})} as never,
  {hostRun:()=>host,hostNode:(_run:string,key:string)=>({...host,node:nodes.find(n=>n.row.node_key===key)})} as never);
  // The controlled checkpoint table supplies prior book-kept code and
  // coverage gates; the real QA eligibility/ordering and exact case parser
  // use those values. Actual Git/terminal release proof is I314's evidence.
  Object.assign(authority,{
    nodeGate:(_run:string,key:string)=>({status:key==='integrate'||key==='cases'?'WAITING':'PASS'}),
    baseNode:(_run:string,key:string)=>({status:key==='integrate'&&authorMayNotAct?'BLOCKED':'PASS'}),
    artifactGates:(_run:string,version:typeof software)=>version.versionId===release.ref.versionId?
      [{key:keys.qa,status:'NOT_EXECUTED'},{key:keys.code,status:codePass?'PASS':'WAITING'},
        {key:'ordinary-bug-policy',status:codePass?'PASS':'BLOCKED'}]:
      [{key:keys.coverage,status:coveragePass?'PASS':'WAITING'}],
    checkOnArtifact:(candidate:typeof coveredArtifact,check:typeof coverage)=>({
      status:coveragePass&&candidate.ref.versionId===testCases.versionId&&check===coverage?'PASS':'WAITING',
      receiptId:id.confirmation,reviewerInstanceId:id.P,evidenceIds:[id.configRev],
    }),
  });
  try{
    assert.equal(code.target.node.itemId,'integrate');
    assert.equal(authority.dependencyReady(id.work,'qa-final','integrate'),false);
    assert.throws(()=>authority.assertSoftwareTestAllowed(row as never,release as never,final.binding,'final-first'),/实际独立覆盖/);
    codePass=true;
    assert.equal(authority.dependencyReady(id.work,'qa-final','integrate'),false);
    coveragePass=true;
    assert.equal(authority.dependencyReady(id.work,'qa-final','integrate'),true);
    assert.equal(authority.dependencyReady(id.work,'qa-final','review-release'),true);
    authorMayNotAct=true;
    assert.equal(authority.dependencyReady(id.work,'qa-final','integrate'),false);
    authorMayNotAct=false;
    const byDimension=qaDimensions.map(dimension=>{
      const claims=authority.assertSoftwareTestAllowed(row as never,release as never,final.binding,dimension);
      return readCoveredSoftwareCases(claims,finalCases);
    });
    assert(byDimension.every(binding=>binding.bindings[0].artifact.versionId===testCases.versionId&&binding.bindings[0].reviews[0].memberId===id.P));
    assert.deepEqual(byDimension[0],byDimension[1]);
    assert.throws(()=>authority.assertSoftwareTestAllowed(row as never,release as never,final.binding,'foreign-dimension'),/已领取目标不符/);
    assert.throws(()=>authority.assertSoftwareTestAllowed({...row,member_id:id.I} as never,release as never,final.binding,'final-first'),/成员或已领取目标不符/);
    assert.throws(()=>authority.assertSoftwareTestAllowed(row as never,{...release,nodeKey:'author',outputKey:'candidate'} as never,final.binding,'final-first'),/冻结复核合同/);
    caseCurrent=false;
    assert.throws(()=>authority.assertSoftwareTestAllowed(row as never,release as never,final.binding,'final-repeat'),/已领取用例/);
    const bound=verifyManifest().filter(x=>x.check.kind==='actual-test').map(x=>({dimension:x.check.kind==='actual-test'&&x.check.dimension,
      approvalId:softwareVerificationApprovalEvidence(x).id,role:x.memberId}));
    assert.equal(new Set(bound.map(x=>x.approvalId)).size,2);
    writeFileSync(join(process.env.UI318_PREFLIGHT_EVIDENCE!,'current-independent-qa-gates.json'),JSON.stringify({
      checkpointMode:'controlled existing release proof and code/coverage receipt statuses; current production dependency and QA validation',
      renderedCoveredCaseRef:coveredArtifact.ref,actualSoftwareTargetRef:release.ref,currentCaseIds:['AC1','AC2'],bound,
      rejected:['awaiting release code review','missing independent case coverage','producer local gate blocked','different QA dimension','wrong QA member','upstream target','stale claimed case version'],
      realVerificationOrProviderExecuted:false,
    },null,2)+'\n');
  }finally{db.close();}
});
