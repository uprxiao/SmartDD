import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'vitest';
import {botPlanDocumentSchema} from '@frozen/shared/bot-plan';
import {botRequirementInputSchema} from '@frozen/shared/bot-work';
import {validateBotPlan} from '@frozen/main/core/bots/plan-validation';
import {NativeDocumentWorkRuntime} from '@frozen/main/core/bots/native-document-work';
import {SoftwareVerificationManifest} from '@frozen/main/core/bots/software-verification-manifest';
import {SoftwareVerificationApprovals} from '@frozen/main/core/bots/software-verification-approvals';
import {assertBundledSoftwareNode,bundledSoftwareNodeIdentity} from '@frozen/main/core/bots/software-node-runtime';
import {M14GitInputAuthority} from '@frozen/main/core/bots/m14-git-input-authority';
import {observeRegisteredGitCheckout} from '@frozen/main/core/agent/registered-workspace-cleanup';
import {DatabaseSync} from 'node:sqlite';
import {frozenGitPaths,frozenReviewerValidation} from './scope.mjs';
import {root,packageRound,fixture,offlineIds,roles,planShape,bindFixture,plannerRequirement} from './scenario.mjs';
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
test('frozen A73 plan denies earlier same-file and out-of-root cases, and binds a legitimate ordered two-author path',()=>{
 const {revision,requirementDigest}=offlineIds;
 const binding=bindFixture();
 const request=botRequirementInputSchema.parse({title:'UIES218 exact same paths',markdown:plannerRequirement(),
   workTypeId:null,acceptanceCriteria:fixture.criteria,attachments:binding.attachments});
 const requirement={...request,id:revision,digest:requirementDigest,attachments:[]};
 const members=roles.map(role=>({id:offlineIds[role],state:'active',revision:{config:{roleKeys:[role],skills:[]},
   review:role.endsWith('author')?{kind:'required',reviewerInstanceId:offlineIds[role.replace('author','reviewer')]}:{kind:'none'}}}));
 const team={members,ruleRevision:{rules:{ordinaryBugReview:{kind:'none'},rules:[]}}};
 const doc=botPlanDocumentSchema.parse(planShape);
 const diagnostics=(value:typeof doc)=>validateBotPlan(value,{requirement,team} as never).diagnostics;
 assert.deepEqual(diagnostics(doc),[]);
 const shape=new NativeDocumentWorkRuntime({nativeAuthor:{}} as never) as unknown as {supportedPlan:(doc:unknown,rules:unknown,x:boolean)=>unknown[]};
 assert.deepEqual(shape.supportedPlan(doc,team.ruleRevision.rules,false),[]);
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
   acceptedEquivalentReadRoots:true,rejectedMissingReviewerDocumentCheck:true,failures:{overlap:conflict,outside:unsafe.error.issues}},null,2)+'\n');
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
