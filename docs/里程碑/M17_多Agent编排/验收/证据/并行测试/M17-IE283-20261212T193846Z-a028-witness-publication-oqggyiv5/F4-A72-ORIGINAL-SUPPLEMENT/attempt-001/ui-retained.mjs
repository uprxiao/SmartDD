import assert from 'node:assert/strict';
import { existsSync, lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { evidenceRoot, fixtureHead, inRoot, proveAuthorization, proveOmitted, provePublished, readQueries, sha } from './observe-retained.mjs';

const group='[data-testid="bot-group"]';
const draft='[data-testid="bot-work-draft"]';
const work=group+' .wy-bot-work-detail';
const requirement='[data-testid="bot-requirement-card"]';
const pane=group+' .wy-bot-work-pane';
const supplements='[data-testid="bot-missing-output-supplement"]';
export const recipeSelector=draft+' input[aria-label="添加验证配方"]';
const shaPattern=/^[a-f0-9]{64}$/;
const idPattern=/^[a-z0-9_-]{5,128}$/i;
export const readMethods=['botWorks.list','botWorks.get','botWorks.planningStatus','botWorks.launchHistory','botPlans.current',
  'botExecution.results','botExecution.gates','botExecution.artifactQuality','botExecution.missingOutputSupplements'];

export const observeVisible = (selector, content) => {
  const expected=Array.isArray(content)?content:[content];
  return [...document.querySelectorAll(selector)].filter(element=>{
    const rect=element.getBoundingClientRect(), style=getComputedStyle(element);
    return rect.width>0&&rect.height>0&&style.visibility==='visible'&&expected.every(part=>element.innerText.includes(part));
  }).length;
};
function retainedFile(name, value) {
  const file=join(evidenceRoot,'proof',name+'.json');
  writeFileSync(file,JSON.stringify(value,null,2)+'\n',{mode:0o600,flag:'wx'});
  return sha(readFileSync(file));
}
function marker(name) {
  return join(evidenceRoot,'proof',name+'.json');
}
const present = (owner, selector, content) => owner.obs(observeVisible,selector,content);

export async function verifyOwner(d, expected) {
  assert.equal(realpathSync(evidenceRoot),evidenceRoot);
  assert.equal(lstatSync(evidenceRoot).mode&0o777,0o700);
  assert.equal(expected.caseId,'M17-A028');
  assert.equal(expected.packageSerial,'A72');
  assert.notEqual(expected.packageRoot,'/private/tmp/willyou-supplement-package.ms1rdqtf');
  assert.notEqual(expected.manifestSha256,'4a34db24111c4549aaafddef66b1901b7fee56c8bab22a4a71b75b0a2b34562b');
  assert(expected.packageRoot.startsWith('/private/tmp/willyou-'));
  assert.equal(realpathSync(expected.packageRoot),expected.packageRoot);
  const manifestPath=join(expected.packageRoot,'package-verification.json');
  assert.match(expected.manifestSha256,shaPattern);
  assert.equal(sha(readFileSync(manifestPath)),expected.manifestSha256);
  const manifest=JSON.parse(readFileSync(manifestPath));
  assert.equal(manifest.codeSignatureVerified,true);
  for(const native of ['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher']) assert.equal(manifest.checks[native],'passed');
  for(const key of ['asarSha256','mainSha256','appExecutableSha256']) {
    assert.match(expected[key],shaPattern);
    assert.equal(manifest[key],expected[key],key);
  }
  const owner=await d.guard();
  assert(Number.isSafeInteger(owner.pid)&&owner.pid>1);
  assert.equal(owner.packageRoot,expected.packageRoot);
  for(const key of ['asarSha256','mainSha256','appExecutableSha256','manifestSha256']) assert.equal(owner[key],expected[key],key);
  assert.equal(owner.signatureVerified,true);
  assert.equal(owner.userData,join(evidenceRoot,'owned-node-a028','userData'));
  inRoot(evidenceRoot,owner.userData);
  assert.equal(lstatSync(owner.userData).mode&0o777,0o700);
  assert.equal(owner.rendererTargetExact,true);
  return {pid:owner.pid,userData:owner.userData,manifestSha256:expected.manifestSha256,asarSha256:expected.asarSha256};
}

export function validatePlan(plan,role,fixture) {
  const sorted = list=>[...list].sort();
  assert.equal(plan.entries.length,2);
  const [author]=plan.entries.filter(entry=>entry.id==='implement');
  const [reviewer]=plan.entries.filter(entry=>entry.id==='review');
  assert(author&&reviewer&&author.kind==='task'&&reviewer.kind==='task');
  assert.equal(author.ownerInstanceId,role.author);
  assert.equal(author.roleKey,'author');
  assert.equal(reviewer.ownerInstanceId,role.reviewer);
  assert.notEqual(role.author,role.reviewer);
  assert.equal(author.access.workspace,'isolated-worktree');
  assert.equal(author.access.mode,'write');
  const grants=author.access.paths;
  assert(grants.every(g=>g.operation==='read'||g.operation==='write'));
  assert.equal(new Set(grants.map(g=>g.operation+'/'+g.path)).size,grants.length);
  assert.deepEqual(sorted(grants.filter(g=>g.operation==='write').map(g=>g.path)),sorted(fixture.scenario.paths.write));
  assert.deepEqual(sorted(new Set(grants.map(g=>g.path))),sorted([...fixture.scenario.paths.write,...fixture.scenario.paths.read]));
  assert.equal(author.outputs.length,1);
  assert.equal(author.outputs[0].key,'impl');
  assert.equal(author.outputs[0].template.kind,'implementation');
  assert.deepEqual(author.validation.map(v=>[v.key,v.criterionIds]),[['self',['AC1']]]);
  assert.equal(reviewer.access.workspace,'private-work-documents');
  assert.equal(reviewer.access.policyRef,'willyou-host-private-documents-v1','independent review needs the actual offered host-private document policy literal');
  assert.equal(reviewer.access.mode,'enforced-read-only');
  assert.deepEqual(reviewer.access.paths,[]);
  const source={node:{itemId:'implement'},outputKey:'impl'};
  assert.deepEqual(reviewer.dependsOn,[{itemId:'implement'}]);
  assert.deepEqual(reviewer.inputs.filter(i=>i.kind==='output'),[{kind:'output',source,artifactType:'implementation',versionPolicy:'current'}]);
  const [reviewCheck]=reviewer.validation??[];
  assert.deepEqual(reviewCheck?.documentCheck,{kind:'section-text',outputKey:'review',section:'scope',match:'contains',text:'A028 审核范围'},'no executable review step');
  const [check]=plan.checks;
  assert.equal(plan.checks.length,1);
  assert.deepEqual(check.binding,{kind:'member-review',authorInstanceId:role.author});
  assert.deepEqual(check.reviewer,{itemId:'review'});
  assert.deepEqual(check.target,source);
  assert.deepEqual(sorted(check.dimensions.map(d=>({technical:'技术',business:'业务'})[d]??d)),['技术','业务'].sort());
}

export function loadFixture() {
  const fixture=JSON.parse(readFileSync(join(evidenceRoot,'fixture-receipt.json')));
  assert.equal(fixture.caseId,'M17-A028');
  inRoot(evidenceRoot,fixture.project);
  inRoot(evidenceRoot,fixture.recipe.file);
  assert.equal(sha(readFileSync(fixture.recipe.file)),fixture.recipe.sha256);
  fixtureHead(fixture);
  return fixture;
}
const within = (d, read, test, description, timeout=12000) => d.until(read,test,description,timeout);
const snap = async (d, title) => { await d.guard(); await d.shot(title); };
const ensureWork = (d, scope, fixture) => within(d,()=>present(d,work+' .wy-bot-detail-head',[
  fixture.scenario.title,'Work '+scope.workId.slice(0,12),
]), value=>value===1,'specific original visible Work');

// These callbacks use the one existing owner. openTeam/openWork must use exact visible UI.
// chooseOneFile selects the genuine file in the actual approved chooser, with separate system ownership checks.
export async function startFormalWork(d, packageBinding, ready) {
  const owner=await verifyOwner(d,packageBinding);
  const fixture=loadFixture();
  for(const name of ['release-a028-start','requirement-intent','plan-start-intent','actual-start-intent']) assert(!existsSync(marker(name)),`${name} already exists`);
  for(const key of ['projectId','teamId','groupId','directoryId','author','reviewer','lead']) assert.match(ready[key],idPattern,key);
  assert.equal(ready.project,fixture.project);
  assert.equal(ready.rolesVerifiedByNormalProduct,true);
  assert.equal(new Set([ready.author,ready.reviewer,ready.lead]).size,3);
  const projectTeam={projectId:ready.projectId,teamId:ready.teamId};
  assert.deepEqual(await d.inspect('botWorks.list',projectTeam),[],'use a dedicated, fresh team');
  await d.openTeam(ready);
  retainedFile('release-a028-start',{owner,projectTeam,caseId:'M17-A028'});
  // A2.0 F4 precondition only. No assertion about creating drafts or the native chooser.
  retainedFile('requirement-intent',{owner,projectTeam,title:fixture.scenario.title,recipe:fixture.recipe,fixture:true});
  const prepared=await d.prepareDraft();
  const created=await within(d,()=>d.inspect('botWorks.list',projectTeam),rows=>rows.length===1&&rows[0].state==='draft','one F4 fixture draft visible in product');
  const item=created[0];assert.equal(item.id,prepared.id);
  assert.equal(item.requirement.title,fixture.scenario.title);
  assert.equal(item.requirement.markdown,fixture.scenario.requirements);
  assert.deepEqual(item.requirement.acceptanceCriteria,fixture.scenario.criteria);
  assert.equal(item.directoryId,ready.directoryId);
  assert.equal(item.requirement.attachments.length,1);
  assert.equal(item.requirement.attachments[0].access,'verification-recipe');
  assert.equal(item.requirement.attachments[0].name,basename(fixture.recipe.file));
  const core={...projectTeam,workId:item.id};
  const origin={...core,origin:{kind:'group',groupId:ready.groupId}};
  await ensureWork(d,core,fixture);
  await snap(d,'A028-01-draft');
  await d.button('确认此需求版本',requirement+' button');
  const current=()=>d.inspect('botWorks.get',origin);
  const confirmed=await within(d,current,w=>w?.state==='confirmed','same Work exact confirmed requirement');
  assert.equal(confirmed.confirmation.revisionId,item.requirement.id);
  assert.equal(confirmed.run,null);
  const planning=await d.inspect('botWorks.planningStatus',origin);
  assert.equal(planning.checks.find(c=>c.key==='role-and-access')?.state,'verified');
  retainedFile('plan-start-intent',{owner,origin,requirementId:item.requirement.id,requirementDigest:item.requirement.digest});
  await d.button('由负责人准备计划',pane+' button');
  let planningTurn;
  const planningEnd=await within(d,async()=>{
    const status=await d.inspect('botWorks.planningStatus',origin);
    const t=status.originalTurn;
    if(t){if(planningTurn)assert.equal(t.id,planningTurn);else planningTurn=t.id;}
    return status;
  },result=>['completed','failed','interrupted','unknown','canceled'].includes(result.originalTurn?.status),
    'same original planning native turn reached a real bound terminal state',360000);
  assert.equal(planningEnd.originalTurn.status,'completed');
  const proposal=await d.inspect('botPlans.current',core);
  assert(proposal.candidate&&proposal.latest?.id===proposal.candidate.id&&proposal.candidate.state==='validated','keep rejected and intermediate original plans');
  assert.equal(planningEnd.originalTurn.id,proposal.candidate.source.turnId);
  validatePlan(proposal.candidate.document,ready,fixture);
  assert.equal(proposal.candidate.requirementRevisionId,item.requirement.id);
  assert.equal((await current()).run,null);
  await snap(d,'A028-02-validated');
  const history=()=>d.inspect('botWorks.launchHistory',origin);
  assert.deepEqual(await history(),[]);
  await d.button('运行启动预检',pane+' button');
  const launch=await within(d,history,h=>h.length===1,'one real same Work preflight',45000);
  assert.equal(launch[0].state,'prepared',launch[0].checks?.filter(c=>c.state==='blocked').map(c=>c.actual).join(' / '));
  retainedFile('actual-start-intent',{owner,origin,planId:proposal.candidate.id,receipt:launch[0].receipt});
  await d.button('确认启动',pane+' button');
  const accepted=await within(d,current,w=>w.run?.id,'one actual accepted original Work',45000);
  assert.equal(accepted.id,item.id);
  const scope={...core,workRunId:accepted.run.id};
  retainedFile('actual-start-receipt',{owner,scope,origin,role:{author:ready.author,reviewer:ready.reviewer,lead:ready.lead},planId:proposal.candidate.id});
  await snap(d,'A028-03-accepted');
  return {scope,origin};
}

// Owner run handles the only normal App launch/quit. Never reissue a recorded UI input.
export async function proveBeforeAuthorization(d, packageBinding) {
  const owner=await verifyOwner(d,packageBinding), fixture=loadFixture();
  const start=JSON.parse(readFileSync(marker('actual-start-receipt')));
  const {scope,origin,role}=start;
  assert.equal(owner.manifestSha256,start.owner.manifestSha256);
  assert.equal(owner.userData,start.owner.userData);
  assert(!existsSync(marker('initial-omission-proof')));
  await d.openWork({scope,origin,title:fixture.scenario.title});
  await ensureWork(d,scope,fixture);
  await within(d,async()=>{
    await d.guard();
    return d.dbRead(readQueries.attempts(scope.workRunId)).filter(a=>a.node_key==='implement');
  },list=>list.length>0&&list.every(a=>['completed','failed','cancelled','unknown'].includes(a.state)),
    'terminal first real author turn',270000);
  const state=await within(d,()=>d.inspect('botExecution.missingOutputSupplements',scope),x=>x.length>0,
    'original complete, retained, consumed result with missing artifact',45000);
  assert.equal(state.length,1);
  const before=await proveOmitted(d,scope,fixture,role);
  assert.equal(state[0].previousAttemptId,before.old.id);
  assert.deepEqual(state[0].missingOutputKeys,['impl']);
  assert.equal(state[0].resultRevision,before.result.revision);
  const capture={owner,scope,origin,role,before,authorizationState:state[0].state};
  const beforeSha=retainedFile('initial-omission-proof',capture);
  await snap(d,'A028-04-original-omission');
  assert.equal(state[0].state,'awaiting-user','closed ledger kept; same-author authorization unavailable in this build');
  return {scope,beforeSha,candidate:before.git.candidate,authorTask:before.old.agent_task_id};
}

export async function authorizeAndContinue(d, packageBinding, originalProofSha) {
  const owner=await verifyOwner(d,packageBinding), fixture=loadFixture();
  const path=marker('initial-omission-proof');
  assert.match(originalProofSha,shaPattern);
  assert.equal(sha(readFileSync(path)),originalProofSha);
  const {scope,origin,role,before,...retained}=JSON.parse(readFileSync(path));
  assert.equal(owner.userData,retained.owner.userData);
  assert.equal(owner.manifestSha256,retained.owner.manifestSha256);
  for(const name of ['authorize-intent','authorization-proof','continue-intent','success-proof']) assert(!existsSync(marker(name)),`${name} already exists; stop for evidence-directed recovery`);
  await d.openWork({scope,origin,title:fixture.scenario.title});
  await ensureWork(d,scope,fixture);
  assert.deepEqual(await proveOmitted(d,scope,fixture,role),before,'original omitted evidence must be physically unchanged');
  assert.equal(retained.authorizationState,'awaiting-user');
  await within(d,()=>present(d,supplements,['原尝试 '+before.old.id,'implement','impl']),n=>n===1,'original omission shown on exact card');
  await d.button('授权一次原任务补证',supplements+' button');
  await d.fill({selector:supplements+' input',label:'本次明确补证原因'},
    'M17-A028 授权原成员在同一 Task 提交已经真实生成和保留的唯一候选 '+before.git.candidate+'，保留等独立复核。');
  retainedFile('authorize-intent',{scope,owner,originalProofSha,previousId:before.old.id,candidate:before.git.candidate});
  await d.button('确认本次补证授权',supplements+' button');
  await within(d,()=>present(d,supplements,'已授权一次原任务补证。不会自动执行'),n=>n===1,'visible authorized and unissued original supplement');
  const authorization=await proveAuthorization(d,scope,before);
  retainedFile('authorization-proof',{scope,authorization,originalProofSha});
  await snap(d,'A028-05-authorization-only');
  await d.click({selector:work+' button[aria-label="工作信息"]'});
  await d.fill({selector:work+' input',label:'控制原因（真实宿主决策）'},'M17-A028 继续同一原 Work，由实际原作者在已明示授权内补交既有候选。');
  retainedFile('continue-intent',{scope,owner,authorization,originalProofSha});
  await d.button('继续',work+' button');
  await within(d,async()=>{await d.guard();return d.dbRead(readQueries.artifacts(scope.workRunId));},
    rows=>rows.length>0,'actual same candidate accepted as a formal version',270000);
  const after=await provePublished(d,scope,fixture,before,authorization);
  const [workRow,...otherWork]=await d.inspect('botWorks.list',{projectId:scope.projectId,teamId:scope.teamId});
  assert.deepEqual(otherWork,[],'no duplicate Work in the dedicated project');
  assert.equal(workRow.id,scope.workId);
  assert.equal(workRow.run.id,scope.workRunId);
  const successProofSha=retainedFile('success-proof',{scope,owner,after,authorization,originalProofSha});
  await d.tab('成果','团队工作四页签');
  await snap(d,'A028-06-same-task-v1-pending-review');
  return {scope,candidate:after.after.candidate,artifactId:after.artifact.id,version:after.artifact.ordinal,formalGate:after.gate,successProofSha};
}
