import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'vitest';
import {botPlanDocumentSchema} from '@shared/bot-plan';
import {botRequirementInputSchema} from '@shared/bot-work';
import {validateBotPlan} from '@main/core/bots/plan-validation';
import {NativeDocumentWorkRuntime} from '@main/core/bots/native-document-work';
import {SoftwareVerificationManifest} from '@main/core/bots/software-verification-manifest';
import {SoftwareVerificationApprovals} from '@main/core/bots/software-verification-approvals';
import {assertBundledSoftwareNode,bundledSoftwareNodeIdentity} from '@main/core/bots/software-node-runtime';
import {M14GitInputAuthority} from '@main/core/bots/m14-git-input-authority';
import {observeRegisteredGitCheckout} from '@main/core/agent/registered-workspace-cleanup';
import {DatabaseSync} from 'node:sqlite';
import {frozenGitPaths,frozenReviewerValidation} from '/private/tmp/willyou-a73-shared-path.l6ymtr50/scope.mjs';
import {root,packageRound,fixture,offlineIds,roles,planShape,bindFixture,plannerRequirement,reviewPairs,reviewerFor} from '/private/tmp/willyou-verified-release-plan.yw7hdwh0/scenario.mjs';
const git=(cwd:string,...args:string[])=>execFileSync('/usr/bin/git',['-c','core.hooksPath=/dev/null','--no-optional-locks','-C',cwd,...args],{
  encoding:'utf8',timeout:4000,stdio:['ignore','pipe','pipe'],env:{PATH:'/usr/bin:/bin',HOME:join(root,'home'),TMPDIR:join(root,'tmp'),GIT_CONFIG_GLOBAL:'/dev/null',
    GIT_CONFIG_NOSYSTEM:'1',GIT_ALLOW_PROTOCOL:'',GIT_AUTHOR_NAME:'UIES218 controlled local writer',GIT_AUTHOR_EMAIL:'uies218@example.invalid',
    GIT_COMMITTER_NAME:'UIES218 controlled local writer',GIT_COMMITTER_EMAIL:'uies218@example.invalid'},
}).trimEnd();
const formal=join(root,'formal-project');
const sha=(p:Buffer)=>createHash('sha256').update(p).digest('hex');
const current=(project:string)=>({head:git(project,'rev-parse','HEAD'),index:git(project,'ls-files','--stage'),
  status:git(project,'status','--porcelain=v1','--untracked-files=all'),
  disks:Object.fromEntries(Object.keys(fixture.records).map(path=>[path,sha(readFileSync(join(project,path)))]))});
const names=['first','integrate-first','second','integrate-second'];
test('UI316 A75 candidate eight-node plan through production validators and exact unchanged recipes',()=>{
 const {revision,requirementDigest}=offlineIds;
 const binding=bindFixture();
 const request=botRequirementInputSchema.parse({title:'UIES218 exact same paths',markdown:plannerRequirement(),
   workTypeId:null,acceptanceCriteria:fixture.criteria,attachments:binding.attachments});
 const requirement={...request,id:revision,digest:requirementDigest,attachments:[]};
 const members=roles.map(role=>({id:offlineIds[role],state:'active',revision:{config:{roleKeys:[role],skills:[]},
   review:reviewerFor[role]?{kind:'required',reviewerInstanceId:offlineIds[reviewerFor[role]]}:{kind:'none'}}}));
 const team={members,ruleRevision:{rules:{ordinaryBugReview:{kind:'default-skip'},rules:[]}}};
 const doc=botPlanDocumentSchema.parse(planShape);
 const diagnostics=(value:typeof doc)=>validateBotPlan(value,{requirement,team} as never).diagnostics;
 assert.deepEqual(diagnostics(doc),[]);
 assert.equal(doc.entries.length,8);
 const find=(plan:typeof doc,name:string)=>{const task=plan.entries.find(x=>x.id===name);assert(task?.kind==='task');return task;};
 const b2=offlineIds['integration-reviewer'];
 assert.equal(new Set(roles.map(role=>offlineIds[role])).size,7);
 for(const name of ['review-integrate-first','review-integrate-second'])assert.equal(find(doc,name).ownerInstanceId,b2);
 const second=find(doc,'second');
 assert.deepEqual(second.dependsOn.map(x=>x.itemId),['integrate-first','review-integrate-first']);
 assert.deepEqual(doc.delivery,[{node:{itemId:'integrate-second'},outputKey:'integrated'}]);
 for(const [member,target,review,output] of reviewPairs){
  assert(doc.checks.some(c=>c.binding.kind==='member-review'&&c.binding.authorInstanceId===offlineIds[member]&&c.target.node.itemId===target&&c.target.outputKey===output&&c.reviewer.itemId===review));
  const wrong=structuredClone(doc);wrong.checks=wrong.checks.filter(c=>c.reviewer.itemId!==review);
  assert(diagnostics(wrong).some(d=>d.code==='member-review-required'),review);
 }
 const copied=structuredClone(doc);
 const wrongReview=find(copied,'review-integrate-first');wrongReview.ownerInstanceId=offlineIds.integrator;wrongReview.roleKey='integrator';
 const selfReview=diagnostics(copied);assert(selfReview.some(x=>['review-independent','member-review-required'].includes(x.code)));
 const wrongTarget=structuredClone(doc);
 wrongTarget.checks.find(x=>x.reviewer.itemId==='review-integrate-first')!.target={node:{itemId:'first'},outputKey:'implementation'};
 assert(diagnostics(wrongTarget).some(x=>['member-review-required','reviewer-input'].includes(x.code)));
 const early=structuredClone(doc);find(early,'second').dependsOn=[{itemId:'integrate-first'}];
 assert(diagnostics(early).some(x=>x.code==='input-dependency'));

 const shape=new NativeDocumentWorkRuntime({nativeAuthor:{}} as never) as unknown as {supportedPlan:(doc:unknown,rules:unknown,x:boolean)=>unknown[]};
 assert.deepEqual(shape.supportedPlan(doc,team.ruleRevision.rules,false),[]);
 for(const node of ['review-integrate-first','review-integrate-second']){
  const oldPolicy=structuredClone(doc);find(oldPolicy,node).access.policyRef='willyou-host-private-documents';
  assert.throws(()=>shape.supportedPlan(oldPolicy,team.ruleRevision.rules,false),new RegExp(node+' 的 access.policyRef 必须为 willyou-host-private-documents-v1'));
  const readIntent=structuredClone(doc);find(readIntent,node).access.mode='read-intent';
  assert.throws(()=>shape.supportedPlan(readIntent,team.ruleRevision.rules,false),/必要软件复核须由独立成员在受准私有范围/);
 }

 const unrelated=structuredClone(doc);
 const u=unrelated.entries.find(e=>e.id==='second')!;
 assert(u.kind==='task');u.dependsOn=[];
 const conflict=diagnostics(unrelated);assert(conflict.some(r=>r.code==='write-overlap'));assert(conflict.some(r=>r.code==='input-dependency'));
 const outside=structuredClone(doc);
 const first=outside.entries[0];assert(first.kind==='task');first.access.paths[0].path='../outside-fixture.mjs';
 const unsafe=botPlanDocumentSchema.safeParse(outside);
 assert(!unsafe.success);
 const resource=join(packageRound,'package/mac-arm64/WillYou.app/Contents/Resources/native');
 const runtime=bundledSoftwareNodeIdentity(resource);assertBundledSoftwareNode(resource,runtime);
 const bytes=Buffer.from(binding.attachments[0].base64,'base64');
 const manifest=new SoftwareVerificationManifest({readConfirmedVerificationManifest:()=>({bytes,confirmationId:offlineIds.confirmation,requirementDigest,
  content:{id:revision,digest:sha(bytes)}})} as never,()=>runtime);
 const scope={input:{workId:offlineIds.work,teamId:offlineIds.team,projectId:offlineIds.project,confirmationId:offlineIds.confirmation,requirementDigest,
   plan:{id:offlineIds.plan,digest:sha(Buffer.from(JSON.stringify(doc)))}},work:{requirement},
   configuration:{bindings:members.map(m=>({id:m.id,state:m.state,revisionId:revision})),team}} as never;
 const approvals=manifest.bind(scope,doc)?.approvals;
 assert(approvals);
 const checked=new SoftwareVerificationApprovals({} as never).checkPlanContract(scope,doc,approvals);
 assert.deepEqual(checked.map(ap=>ap.nodeKey),names);
 const redundantRead=structuredClone(doc);
 for(const node of redundantRead.entries){
   assert(node.kind==='task');
   if(node.access.mode==='write'){
     const implicit=frozenGitPaths(node.access);
     node.access.paths.push({path:'state.mjs',operation:'read'});
     assert.deepEqual(frozenGitPaths(node.access),implicit);
   }else frozenReviewerValidation(node,node.acceptanceCriteriaIds[0]);
 }
 assert.deepEqual(diagnostics(botPlanDocumentSchema.parse(redundantRead)),[]);
 assert.deepEqual(shape.supportedPlan(redundantRead,team.ruleRevision.rules,false),[]);
 const missingReview=structuredClone(doc);
 const missing=missingReview.entries.find(n=>n.id==='review-first')!;
 assert(missing.kind==='task');
 delete missing.validation[0].documentCheck;
 assert.throws(()=>new SoftwareVerificationApprovals({} as never).checkPlanContract(scope,missingReview,approvals),/软件复核项缺可执行验证 review-first/);
 writeFileSync(join(root,'evidence','01-plan.json'),JSON.stringify({frozenOriginalGit:fixture.head,scope:'production validator, offline only',
   cases:checked.map(ap=>({node:ap.nodeKey,check:ap.check,cases:ap.recipe.cases.map(c=>c.id)})),runtime,
   eightNodes:doc.entries.map(n=>n.id),fourExactReviewContracts:reviewPairs,sameIndependentMemberForBothIntegrations:true,acceptedEquivalentReadRoots:true,rejectedMissingReviewerDocumentCheck:true,failures:{overlap:conflict,outside:unsafe.error.issues}},null,2)+'\n');
});

test('real Git and SQLite inputs to frozen M14 candidate verification prove same-file lineage and untouched primary data',()=>{
 const replicate=mkdtempSync(join(root,'tmp/run-'));
 const repoBundle=join(replicate,'clean-source.bundle');
 git(formal,'bundle','create',repoBundle,'refs/heads/main');
 const project=join(replicate,'git');
 mkdirSync(project,{mode:0o700});
 git(project,'init','--quiet','--template=','--initial-branch=main');
 git(project,'bundle','unbundle',repoBundle);
 git(project,'update-ref','HEAD',fixture.head);
 git(project,'restore','--source=HEAD','--staged','--worktree','--','.');
 writeFileSync(join(project,'user-notes.txt'),git(formal,'show',':user-notes.txt')+'\n');
 git(project,'add','--','user-notes.txt');
 for(const f of ['user-notes.txt','untracked-user.txt'])writeFileSync(join(project,f),readFileSync(join(formal,f)));
 const before=current(project);
 const originalIndex=sha(readFileSync(join(formal,'.git/index')));
 assert.equal(originalIndex,fixture.indexDigest);
 assert.deepEqual([before.head,before.status],[fixture.head,fixture.status]);
 assert.deepEqual(before.disks,Object.fromEntries(Object.entries(fixture.records).map(([k,v]:any)=>[k,v.disk])));
 const enrolled=['first','integrate-first','second','integrate-second','stale','unauthorized'];
 const db=new DatabaseSync(join(replicate,'controlled-git.sqlite'));
 try{
  db.exec("CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY,project_id TEXT,cwd TEXT,archived_at INTEGER); CREATE TABLE IF NOT EXISTS agent_workspaces (workspace_id TEXT PRIMARY KEY,task_id TEXT,child_task_id TEXT,repo_root TEXT,path TEXT,branch TEXT,base_commit TEXT,state TEXT,kind TEXT,deps_result TEXT); CREATE TABLE IF NOT EXISTS agent_intents (intent_id TEXT,task_id TEXT,action TEXT,target_ref TEXT,head_before TEXT,state TEXT,result_json TEXT); CREATE TABLE IF NOT EXISTS bot_work_events (causation_id TEXT,kind TEXT);");
  const w=Object.fromEntries(enrolled.map(name=>[name,{task:'task-'+name,branch:'uies218-'+name,dir:join(replicate,name),id:'ws-'+name}]));
  const projectId='controlled-project',workId='original-work',runId='original-run';
  function take(name:string,base:string){
    const entry=w[name];
    git(project,'worktree','add','-b',entry.branch,entry.dir,base);
    db.prepare("INSERT INTO tasks VALUES(?,?,?,NULL)").run(entry.task,projectId,entry.dir);
    db.prepare("INSERT INTO agent_workspaces VALUES(?,?,?,?,?,?,?,'ready','git_worktree',NULL)").run(entry.id,'original-parent',entry.task,project,entry.dir,entry.branch,base);
    const original=observeRegisteredGitCheckout({path:entry.dir,repo_root:project});
    const physicalCheckout={checkout:original.checkout,repo:original.repo,common:original.common,gitDir:original.gitDir};
    db.prepare("INSERT INTO agent_intents VALUES(?,?,'worktree_add',?,?,'done',?)").run('receipt-'+entry.id,'original-parent',entry.dir,base,JSON.stringify({workspaceId:entry.id,childTaskId:entry.task,physicalCheckout}));
  }
  function write(name:string,value:string,file='state.mjs'){
    const {dir}=w[name];
    writeFileSync(join(dir,file),value);
    git(dir,'add','--',file);git(dir,'commit','-m','Controlled '+name);
    return git(dir,'rev-parse','HEAD');
  }
  const accepted= fixture.head;
  take('first',accepted);
  const first=write('first','export const state = Object.freeze({ ordered: true, preserved: false });\n');
  take('integrate-first',accepted);git(w['integrate-first'].dir,'merge','--ff-only',first);
  take('second',first);
  const second=write('second','export const state = Object.freeze({ ordered: true, preserved: true });\n');
  take('integrate-second',accepted);git(w['integrate-second'].dir,'merge','--ff-only',second);
  take('stale',accepted);
  const stale=write('stale','export const state = Object.freeze({ ordered: false, preserved: true });\n');
  take('unauthorized',first);
  const unauthorized=write('unauthorized','isolated unexpected candidate change\n','user-notes.txt');
  const wa=w['integrate-first'];
  const artifact={ref:{versionId:'version-a-integrated',digest:'a'.repeat(64)},gitProof:{commitSha:first,workspaceId:wa.id,baseCommit:accepted},
    source:{taskId:wa.task},inputs:[]};
  const projected={kind:'artifact',artifact:artifact.ref};
  const writerInputs=(row:any)=>['second','stale','unauthorized'].includes(row.node_key)?[projected]:[];
  const control=new M14GitInputAuthority({
    store:{sqlite:db},
    attempts:{inputs:writerInputs},
    artifacts:{exact:()=>artifact,assertInputsCurrent:(_r:unknown,inherited:unknown[])=>assert(inherited.every(i=>i===projected))},
    plans:{hostNode:(_r:unknown,key:string)=>({node:{row:{contract_digest:key},
      contract:{task:{access:{mode:'write',workspace:'isolated-worktree',paths:[{path:'state.mjs',operation:'write'}]}}}},
      run:{work_id:workId,project_id:projectId,team_id:'team'},work:{origin:{kind:'group'},row:{directory_id:'dir'}},nodes:[]})},
  } as never);
  const attempt=(name:string)=>({node_key:name,contract_digest:name,agent_task_id:w[name].task,work_run_id:runId,work_id:workId,reason:'initial'} as never);
  const proof=(name:string,baseCommit:string,commitSha:string)=>({workspaceId:w[name].id,baseCommit,commitSha} as never);
  control.verifyCandidate(attempt('first'),proof('first',accepted,first));
  control.verifyCandidate(attempt('second'),proof('second',first,second));
  assert.throws(()=>control.verifyCandidate(attempt('stale'),proof('stale',accepted,stale)),/前置 Git 产物尚未实际集成到本次准确基线/);
  assert.throws(()=>control.verifyCandidate(attempt('unauthorized'),proof('unauthorized',first,unauthorized)),/不属于当前冻结写入范围/);
  assert.equal(git(w.second.dir,'rev-parse','HEAD^'),first);
  assert.equal(git(w['integrate-second'].dir,'rev-parse','HEAD'),second);
  assert.equal(git(project,'diff','--name-only',first,second),'state.mjs');
  assert.deepEqual(current(project),before);
  assert.deepEqual(current(formal),before);
 assert.equal(sha(readFileSync(join(formal,'.git/index'))),originalIndex);
  writeFileSync(join(root,'evidence','02-git-sqlite.json'),JSON.stringify({scope:'actual SQLite and Git with synthetic current M14 identities, production candidate authority, no real native actor, integration updates are independent fixture Git',
    accepted,first,second,stale,unauthorized,registeredProject:before,physicalWorktrees:w,observed:[...enrolled],actualM14Guards:['stale integrated ancestor rejected','current unauthorized path rejected']},null,2)+'\n');
 } finally {db.close();}
});

import {randomUUID} from 'node:crypto';
import {BotAttemptService} from '@main/core/bots/attempt-service';
import {BotQualityService} from '@main/core/bots/quality-service';
import {BotContextRuntime} from '@main/core/bots/context-runtime';

test('UI316 original host selects each exact B2 review and withholds ordinary consumers until the exact current review',()=>{
 // Seal the shape in the production validator, then provide controlled native
 // boundary facts and SQLite result receipts to the unchanged admission logic.
 const doc=botPlanDocumentSchema.parse(planShape);
 const team={members:roles.map(role=>({id:offlineIds[role],state:'active',revision:{config:{roleKeys:[role],skills:[]},
   review:reviewerFor[role]?{kind:'required',reviewerInstanceId:offlineIds[reviewerFor[role]]}:{kind:'none'}}})),ruleRevision:{rules:{ordinaryBugReview:{kind:'default-skip'},rules:[]}}};
 const requirement={id:offlineIds.revision,digest:offlineIds.requirementDigest,attachments:[],acceptanceCriteria:fixture.criteria};
 const plan=validateBotPlan(doc,{requirement,team} as never);
 assert.deepEqual(plan.diagnostics,[]);
 const db=new DatabaseSync(':memory:');
 try{
  db.exec(`CREATE TABLE bot_execution_attempts(id TEXT,work_run_id TEXT,node_key TEXT,ordinal INT);
   CREATE TABLE bot_actual_results(work_run_id TEXT,attempt_id TEXT,task_id TEXT,state TEXT);
   CREATE TABLE bot_work_decisions(work_run_id TEXT,action TEXT);`);
  const workId=offlineIds.work,runId=randomUUID(),planId=offlineIds.plan,projectId=offlineIds.project;
  const owner=offlineIds.integrator,auditor=offlineIds['integration-reviewer'],lead=offlineIds.lead;
  const leadTask=randomUUID(),leadBinding=randomUUID(),integrationRevision=randomUUID();
  const run={id:runId,work_id:workId,current_plan_revision_id:planId,state:'running',ended_at:null,project_id:projectId,team_id:offlineIds.team};
  const work={row:{state:'accepted'},requirement,confirmation:{id:offlineIds.confirmation}};
  const nodes=doc.entries.map(entry=>{assert(entry.kind==='task');return {row:{node_key:entry.id,instance_id:entry.ownerInstanceId,contract_digest:entry.id,state:'pending'},
   contract:{ref:{itemId:entry.id},task:entry,dependencies:plan.dependencies.get(entry.id)!,
       checks:doc.checks.filter(check=>check.reviewer.itemId===entry.id||check.target.node.itemId===entry.id)}};});
  const plans={hostNode:(_id:string,key:string)=>({node:nodes.find(n=>n.row.node_key===key),run,plan:{document:doc,requirementRevisionId:offlineIds.revision},work}),
   hostRun:()=>({nodes,run,plan:{document:doc,requirementRevisionId:offlineIds.revision},work})};
  const frozen={team:{leadInstanceId:lead,ruleRevision:team.ruleRevision,allMemberBindings:team.members.map(member=>({id:member.id,state:'active',
   revisionId:member.id===owner?integrationRevision:randomUUID(),review:member.revision.review}))}};
  const actors={snapshot:()=>frozen,hostBindingForTask:(id:string)=>id===leadTask?{binding:{id:leadBinding,task_id:leadTask,node_key:null,work_run_id:runId,work_id:workId,instance_id:lead}}:null};
  const outputs=new Map(),attemptsById=new Map(),local=new Map(),gates=new Map();
  const artifacts={db,current:(_run:string,ref:{node:{itemId:string},outputKey:string})=>outputs.get(ref.node.itemId+'#'+ref.outputKey)};
  let hostProof=true;
  const attempts=new BotAttemptService({sqlite:db,hasPendingAcceptedChange:()=>false} as never,actors as never,plans as never,{} as never,artifacts as never,
   {hostReviewAllowed:(run:string,key:string,task:string)=>context.hostReviewAllowed(run,key,task)} as never);
  Object.assign(attempts,{row:(id:string)=>attemptsById.get(id),terminalVerified:(row:{terminal:boolean})=>row.terminal,
    inputs:(row:{inputs:unknown[]})=>row.inputs});
  const quality=new BotQualityService(attempts,artifacts as never,{} as never,actors as never,plans as never);
  Object.assign(quality,{baseNode:(_run:string,key:string)=>local.get(key),artifactGates:(_run:string,ref:{versionId:string})=>gates.get(ref.versionId)??[],conditionalNotNeeded:()=>false});
  // Invoke the real current host review authority on controlled selected role qualification.
  const context={host:{quality,artifacts,plans},native:{hostReviewAllowed:()=>hostProof},
    hostReviewAllowed:BotContextRuntime.prototype.hostReviewAllowed} as unknown as BotContextRuntime;
  const origin=attempts as unknown as {reviewOrigin:(run:string,key:string)=>{authors:string[]}|null};
  for(const step of ['first','second']){
    const artifact={nodeKey:step,outputKey:'implementation',ref:{versionId:randomUUID()}};
    outputs.set(step+'#implementation',artifact);
    gates.set(artifact.ref.versionId,[{key:'member:'+offlineIds[step==='first'?'first-author':'second-author'],status:'PASS',applicability:'applicable',receiptId:randomUUID()}]);
  }
  const observations=[];
  for(const [step,reviewKey] of [['integrate-first','review-integrate-first'],['integrate-second','review-integrate-second']]){
    const current=nodes.find(n=>n.row.node_key===step)!;
    for(const upstream of current.contract.dependencies)local.set(upstream,{status:'PASS',attempt:{},artifacts:[]});
    const id=randomUUID(),childTask=randomUUID(),versionId=randomUUID();
    const release={nodeKey:step,outputKey:'integrated',authorId:owner,attemptId:id,workRunId:runId,workId,
      source:{taskId:childTask},template:{kind:'implementation'},ref:{artifactId:randomUUID(),versionId,ordinal:1,digest:'a'.repeat(64)}};
    const receipt={id,plan_revision_id:planId,delegation_id:randomUUID(),agent_attempt_id:randomUUID(),agent_task_id:childTask,
      member_id:owner,member_revision_id:integrationRevision,source_actor_id:leadBinding,source_task_id:leadTask,source_run_id:randomUUID(),source_turn_id:randomUUID(),terminal:false};
    attemptsById.set(id,receipt);outputs.set(step+'#integrated',release);
    db.prepare('INSERT INTO bot_execution_attempts VALUES(?,?,?,1)').run(id,runId,step);
    const key='member:'+owner;
    const ownGate={key,status:'NOT_EXECUTED',applicability:'applicable',receiptId:null};
    const policyGate={key:'ordinary-bug-policy',status:'BLOCKED',applicability:'unknown',receiptId:null};
    gates.set(versionId,[ownGate,policyGate]);
    local.set(step,{status:'PASS',attempt:receipt,artifacts:[release]});
    const consumer=step==='integrate-first'?'second':null;
    if(consumer)assert.equal(quality.dependencyReady(runId,consumer,step),false);
    assert.equal(quality.nodeGate(runId,step).status,'BLOCKED');
    assert.equal(origin.reviewOrigin(runId,reviewKey),null,'cannot auto-reserve before original terminal');
    receipt.terminal=true;
    assert.equal(origin.reviewOrigin(runId,reviewKey),null,'cannot auto-reserve before the original result consumed');
    db.prepare("INSERT INTO bot_actual_results VALUES(?,?,?,'consumed')").run(runId,id,childTask);
    hostProof=false; assert.equal(origin.reviewOrigin(runId,reviewKey),null,'cannot auto-reserve without exact role qualification');hostProof=true;
    assert.deepEqual(origin.reviewOrigin(runId,reviewKey)?.authors,[id]);
    const reviewerNode=nodes.find(n=>n.row.node_key===reviewKey)!;
    assert.equal(reviewerNode.row.instance_id,auditor);
    const reviewRow={work_id:workId,work_run_id:runId,node_key:reviewKey,contract_digest:reviewKey,member_id:auditor,agent_task_id:randomUUID(),
       inputs:[{kind:'artifact',artifact:release.ref}]};
    const binding={kind:'member-review' as const,authorInstanceId:owner};
    assert.deepEqual(quality.codeReviewDimensions(reviewRow as never,release as never,binding).dimensions,['technical','business']);
    assert.throws(()=>quality.codeReviewDimensions({...reviewRow,inputs:[{kind:'artifact',artifact:{...release.ref,versionId:randomUUID()}}]} as never,release as never,binding),/已领取成果/);
    assert.throws(()=>quality.codeReviewDimensions({...reviewRow,member_id:owner} as never,release as never,binding),/已领取成果/);
    assert.throws(()=>quality.codeReviewDimensions(reviewRow as never,{...release,ref:{...release.ref,versionId:randomUUID()}} as never,binding),/已领取成果/);
    local.set(reviewKey,{status:'PASS',attempt:{},artifacts:[]});
    if(consumer)assert.equal(quality.dependencyReady(runId,consumer,reviewKey),false,'a completed report alone cannot pass the reviewed integration');
    gates.set(versionId,[{...ownGate,status:'PASS',receiptId:randomUUID()},{...policyGate,status:'PASS'}]);
    if(consumer){
      assert.equal(quality.dependencyReady(runId,consumer,step),true);
      assert.equal(quality.dependencyReady(runId,consumer,reviewKey),true);
    }
    assert.equal(quality.nodeGate(runId,step).status,'PASS');
    assert.equal(origin.reviewOrigin(runId,reviewKey),null,'same version already reviewed must not register again');
    observations.push({step,reviewKey,reviewer:auditor,artifact:versionId,sourceAttempt:id});
  }
  writeFileSync(join(root,'evidence','03-host-gate.json'),JSON.stringify({scope:'production reviewOrigin, dependencyReady, codeReviewDimensions with private SQLite original-result rows and controlled qualification, terminal and quality projections',
    observations,automaticIntentOnly:true,actualNativeRun:false,fullReadReceiptStillRequiredInApp:true},null,2)+'\n');
 }finally{db.close();}
});
