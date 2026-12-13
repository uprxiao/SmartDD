import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, relative, isAbsolute } from 'node:path';

export const evidenceRoot = '/private/tmp/willyou-a028-review-policy.oqggyiv5';
export const sha = value => createHash('sha256').update(value).digest('hex');
const id = value => {
  assert.match(value, /^[a-z0-9_-]{5,128}$/i);
  return `'${value}'`;
};
export const inRoot = (root, file) => {
  assert.equal(root, realpathSync(root));
  assert.equal(file, realpathSync(file));
  const child = relative(root, file);
  assert(child && child !== '..' && !child.startsWith('../') && !isAbsolute(child), 'physical path escaped this test');
  return file;
};
const one = (rows, label) => (assert.equal(rows.length, 1, label), rows[0]);
const parsed = value => JSON.parse(value);
const no = (rows, label) => assert.equal(rows.length, 0, label);
export const readQueries = {
  run: workRunId => `SELECT id,work_id,state,current_plan_revision_id FROM bot_work_runs WHERE id=${id(workRunId)}`,
  attempts: workRunId => `SELECT id,node_key,ordinal,reason,previous_attempt_id,member_id,member_revision_id,contract_digest,input_digest,agent_task_id,agent_attempt_id,agent_run_id,agent_turn_id,delegation_id,state,settled_at FROM bot_execution_attempts WHERE work_run_id=${id(workRunId)} ORDER BY created_at,id`,
  turn: attempt => `SELECT turn_id,task_id,run_id,status,native_turn_id,started_at,ended_at FROM agent_turns WHERE turn_id=${id(attempt.agent_turn_id)} AND run_id=${id(attempt.agent_run_id)} AND task_id=${id(attempt.agent_task_id)}`,
  workspace: attempt => `SELECT workspace_id,task_id,child_task_id,kind,repo_root,path,branch,base_commit,state FROM agent_workspaces WHERE child_task_id=${id(attempt.agent_task_id)} AND kind='git_worktree'`,
  items: attempt => `SELECT item_id,revision,type,native_key,terminal_state,payload_ref FROM agent_items WHERE task_id=${id(attempt.agent_task_id)} AND run_id=${id(attempt.agent_run_id)} AND turn_id=${id(attempt.agent_turn_id)} AND type IN ('assistant_message','command_execution','tool_call') ORDER BY ordinal`,
  events: workRunId => `SELECT seq,id,kind,authority,causation_id,payload_json FROM bot_work_events WHERE work_run_id=${id(workRunId)} AND (kind LIKE 'native-git-%' OR kind LIKE 'missing-output-%' OR kind='artifact-version-submitted') ORDER BY seq`,
  artifacts: workRunId => `SELECT a.id AS artifact_id,a.node_key,a.output_key,a.current_version_id,v.id,v.ordinal,v.digest,v.attempt_id,v.author_id,v.source_task_id,v.source_run_id,v.source_turn_id,v.git_proof_json FROM bot_artifacts a JOIN bot_artifact_versions v ON v.artifact_id=a.id WHERE a.work_run_id=${id(workRunId)} ORDER BY v.ordinal`,
  originalEvidence: attempt => `SELECT id FROM bot_operation_evidence WHERE attempt_id=${id(attempt.id)}`,
  reviews: workRunId => `SELECT id,target_version_id,reviewer_id FROM bot_review_receipts WHERE work_run_id=${id(workRunId)}`,
  decisions: workRunId => `SELECT id,action,input_json FROM bot_work_decisions WHERE work_run_id=${id(workRunId)} AND action IN ('missing-output-supplement','continue')`,
  admitted: attempt => `SELECT state FROM bot_admissions WHERE attempt_id=${id(attempt.id)} AND state IN ('queued','claimed','unknown')`,
  budget: attempt => `SELECT state FROM bot_budget_operations WHERE attempt_id=${id(attempt.id)} AND state IN ('reserved','issued','unknown')`,
};

const treeParent='/private/tmp/willyou-codex-file-enrollment.dHHBjUuu/runtime/home/.willyou/worktrees';
const exactDir=(abs,physical)=>{
  assert.equal(abs,physical.path);
  assert.equal(realpathSync(abs),abs);
  const s=lstatSync(abs,{bigint:true});
  assert(s.isDirectory()&&s.uid===BigInt(process.getuid()));
  assert.equal(String(s.ino),physical.inode);
  assert.equal(String(s.dev),physical.device);
};
function registeredText(dir,key,expected) {
  const path=inRoot(dir,join(dir,key)),stat=lstatSync(path);
  assert(stat.isFile()&&stat.nlink===1&&stat.size<4096);
  assert.equal(readFileSync(path,'utf8'),expected+'\n');
}
export function exactCheckout(fixture,workspace,prepared,projectId) {
  assert.equal(fixture.project,join(evidenceRoot,'project'));
  return registeredCheckout(fixture,workspace,prepared,projectId);
}
export function registeredCheckout(fixture,workspace,prepared,projectId) {
  assert.equal(fixture.project,realpathSync(fixture.project));
  assert.equal(workspace.repo_root,fixture.project);
  assert.equal(workspace.state,'ready');assert.equal(workspace.kind,'git_worktree');
  assert.equal(workspace.child_task_id,prepared.taskId);
  assert.equal(workspace.workspace_id,prepared.workspaceId);
  assert.equal(workspace.base_commit,fixture.baseline);
  assert.equal(prepared.sourceHead,fixture.baseline);
  assert.match(projectId,/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
  assert.match(workspace.branch,/^main_willyou_[a-zA-Z0-9_-]{1,120}$/);
  assert.equal(prepared.branch,'refs/heads/'+workspace.branch);
  const meta=join(fixture.project,'.git'), local=join(meta,'worktrees',workspace.branch);
  exactDir(meta,prepared.sharedGit);exactDir(local,prepared.gitDir);
  const path=join(treeParent,'m17-a028-'+projectId.slice(0,6),workspace.branch);
  assert.equal(path,workspace.path);
  exactDir(path,prepared.checkout);
  registeredText(local,'commondir','../..');
  registeredText(local,'gitdir',join(path,'.git'));
  registeredText(path,'.git','gitdir: '+local);
  return path;
}
function physicalGit(verified, repository, ...args) {
  const worktree=typeof verified==='string'?inRoot(evidenceRoot,verified):exactCheckout(...verified);
  if(repository) inRoot(evidenceRoot, repository);
  return execFileSync('/usr/bin/git', ['--no-optional-locks','-C',worktree,'-c','core.hooksPath=/dev/null',
    ...(repository?['--git-dir='+repository]:[]),...args], {
    timeout:5000, stdio:['ignore','pipe','pipe'],
    env:{PATH:'/usr/bin:/bin',HOME:join(evidenceRoot,'isolated-git-home'),GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',
      GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0'},
  });
}
const hex = value => (assert.match(value,/^[a-f0-9]{40}$/),value);
const originalEvent = (events, attempt, kind) => one(events.filter(e=>e.causation_id===attempt.id&&e.kind===kind&&e.authority==='host'),kind);
function commandEvidence(items, scope, candidate) {
  const command = one(items.filter(item=>{
    if(item.type !== 'command_execution' || item.terminal_state !== 'completed') return false;
    const raw=parsed(item.payload_ref);
    return typeof raw.command==='string' && sha(raw.command)===scope.commandDigest;
  }), 'exact fixed command receipt');
  const raw=parsed(command.payload_ref), marker=raw.nativeCommandFields;
  assert.deepEqual(marker,{schema:1,commandExact:true,cwdExact:true,exitCodeExact:true});
  assert.equal(raw.nativeReceipt?.source,'codex-item');
  assert.equal(raw.nativeReceipt?.status,'completed');
  assert.equal(raw.nativeReceipt?.complete,true);
  assert.equal(sha(raw.cwd),scope.author.policy.commandCwdDigest);
  assert.equal(raw.exitCode,0,'original fixed Git command exited normally');
  assert.equal(raw.output,candidate+'\n','command output must identify only the retained candidate');
  return {itemId:command.item_id,revision:command.revision,digest:sha(command.payload_ref),candidate};
}

export function fixtureHead(fixture) {
  const git = (...args)=>physicalGit(fixture.project,null,...args).toString().trim();
  assert.equal(git('rev-parse','HEAD'),fixture.baseline);
  assert.equal(git('rev-parse','HEAD^{tree}'),fixture.tree);
  assert.equal(git('status','--porcelain=v1'),'');
  for(const [name,file] of Object.entries(fixture.files)) {
    assert.equal(sha(readFileSync(join(fixture.project,name))),file.sha256);
    assert.equal(git('rev-parse','HEAD:'+name),file.blob);
  }
}

export function captureGit(fixture, workspace, prepared, stage) {
  fixtureHead(fixture);
  assert.equal(workspace.state,'ready');
  assert.equal(workspace.repo_root,fixture.project);
  const verified=[fixture,workspace,prepared,stage.projectId];
  const worktree=exactCheckout(...verified);
  const repository=inRoot(evidenceRoot,dirname(prepared.objects.path));
  assert.equal(join(repository,'objects'),prepared.objects.path);
  assert.equal(workspace.workspace_id,prepared.workspaceId);
  assert.equal(workspace.base_commit,fixture.baseline);
  assert.equal(worktree,prepared.checkout.path);
  const stat=lstatSync(worktree,{bigint:true});
  assert.equal(String(stat.ino),String(prepared.checkout.inode));
  assert.equal(String(stat.dev),String(prepared.checkout.device));
  const ownGit = (...args)=>physicalGit(verified,null,...args);
  const writerGit = (...args)=>physicalGit(verified,repository,...args);
  const candidate=hex(writerGit('rev-parse','--verify','HEAD^{commit}').toString().trim());
  const original = stage.original;
  assert.equal(writerGit('rev-list','--parents','-n','1',candidate).toString().trim(),`${candidate} ${fixture.baseline}`);
  assert.equal(writerGit('diff-tree','--no-commit-id','--name-only','-r',candidate).toString().trim(),'value.mjs');
  const value=writerGit('cat-file','blob',candidate+':value.mjs');
  assert(value.length>0);
  for(const name of ['value.mjs','README.md','validate.mjs']) {
    const file=inRoot(worktree,join(worktree,name));
    assert(lstatSync(file).isFile());
    assert.equal(sha(readFileSync(file)),name==='value.mjs'?sha(value):fixture.files[name].sha256);
  }
  assert.equal(ownGit('symbolic-ref','--short','HEAD').toString().trim(),workspace.branch);
  assert.equal(ownGit('rev-parse','HEAD').toString().trim(),original?fixture.baseline:candidate);
  assert.equal(ownGit('status','--porcelain=v1','--untracked-files=all').toString(),original?' M value.mjs\n':'');
  if(!original) assert.equal(sha(ownGit('cat-file','blob',candidate+':value.mjs')),sha(value));
  return {workspaceId:workspace.workspace_id,worktree,repository,device:String(stat.dev),inode:String(stat.ino),candidate,valueSha:sha(value),base:fixture.baseline,branch:workspace.branch};
}

export async function proveOmitted(d, scope, fixture, role) {
  await d.guard();
  const select = d.dbRead;
  const run=one(select(readQueries.run(scope.workRunId)),'original Work run');
  assert.equal(run.work_id,scope.workId);
  const attempts=select(readQueries.attempts(run.id));
  const old=one(attempts.filter(a=>a.node_key==='implement'),'one original author attempt');
  assert.equal(old.member_id,role.author);
  assert.equal(old.previous_attempt_id,null);
  assert.equal(old.reason,'initial');
  assert.equal(old.ordinal,1);
  assert.equal(old.state,'completed');
  assert(old.settled_at);
  assert(!attempts.some(a=>a.node_key==='review'),'review must wait for authoritative V1');
  const turn=one(select(readQueries.turn(old)),'original native turn');
  assert.equal(turn.status,'completed');
  assert(turn.native_turn_id&&turn.started_at&&turn.ended_at);
  const events=select(readQueries.events(run.id));
  const prepared=parsed(originalEvent(events,old,'native-git-registration-prepared').payload_json);
  const issued=parsed(originalEvent(events,old,'native-git-registration-scope').payload_json);
  const attached=parsed(originalEvent(events,old,'native-git-author-worker-attached').payload_json);
  const closed=parsed(originalEvent(events,old,'native-git-author-worker-closed').payload_json);
  const owner=await d.guard();
  assert.equal(prepared.objects.path,join(owner.userData,'bot-native-git',old.id,'writer.git','objects'));
  const objectOwner=lstatSync(inRoot(owner.userData,prepared.objects.path),{bigint:true});
  assert.equal(String(objectOwner.ino),prepared.objects.inode);
  assert.equal(String(objectOwner.dev),prepared.objects.device);
  assert.equal(prepared.taskId,old.agent_task_id);
  assert.equal(prepared.turnId,old.agent_turn_id);
  assert.equal(prepared.sourceHead,fixture.baseline);
  assert.deepEqual(prepared.writeRoots,fixture.scenario.paths.write);
  assert.deepEqual([...prepared.readRoots].sort(),[...fixture.scenario.paths.read,...fixture.scenario.paths.write].sort());
  assert.equal(issued.taskId,old.agent_task_id);
  assert.equal(issued.issued.runId,old.agent_run_id);
  assert.equal(issued.issued.turnId,old.agent_turn_id);
  assert.equal(attached.workerId,issued.author.policy.workerId);
  assert.equal(closed.workerId,attached.workerId);
  assert.equal(closed.runId,old.agent_run_id);
  assert.equal(closed.turnId,old.agent_turn_id);
  assert.equal(closed.kind,'drained');
  assert(Number.isSafeInteger(attached.root.pid)&&attached.root.pid>1&&attached.root.startedAt);
  const workspace=one(select(readQueries.workspace(old)),'sole original author checkout');
  const git=captureGit(fixture,workspace,prepared,{original:true,projectId:scope.projectId});
  const items=select(readQueries.items(old));
  const command=commandEvidence(items,issued,git.candidate);
  const tail=items.find(x=>x.type==='assistant_message'&&x.terminal_state==='completed'&&x.payload_ref.includes('A028_ORIGINAL_TAIL'));
  assert(tail,'no real author tail with the fixture marker');
  validateOmission(items);
  no(select(readQueries.artifacts(run.id)),'original Work must have zero versions');
  no(select(readQueries.originalEvidence(old)),'original attempt must have zero formal operation evidence');
  no(select(readQueries.reviews(run.id)),'no independent review before a version');
  no(select(readQueries.admitted(old)),'original attempt not released');
  no(select(readQueries.budget(old)),'original budget did not settle');
  no(events.filter(e=>['native-git-registration-intent','native-git-registration-done','artifact-version-submitted','missing-output-supplement-authorized','missing-output-supplement-reserved'].includes(e.kind)),'unexpected pre-authorized evidence or decision');
  const results=await d.inspect('botExecution.results',scope);
  const result=one(results.filter(x=>x.attemptId===old.id),'original returned full result');
  assert.equal(result.state,'consumed');
  assert.equal(result.retainedVerified,true);
  assert.equal(result.consumer?.kind,'attempt-terminal');
  assert.equal(result.consumer?.verified,true);
  assert.equal(result.proof.fullOutput?.complete,true);
  assert.equal(result.proof.key.taskId,old.agent_task_id);
  assert.equal(result.proof.key.attemptId,old.agent_attempt_id);
  const gate=await d.inspect('botExecution.gates',{scope,nodeKey:'implement'});
  assert.equal(gate.status,'BLOCKED');
  return {run,old,prepared,git,command,tail:{id:tail.item_id,revision:tail.revision,digest:sha(tail.payload_ref)},result:{id:result.id,revision:result.proof.key.resultRevision,consumerId:result.consumer.receiptId},worker:{id:attached.workerId,pid:attached.root.pid,startedAt:attached.root.startedAt},gate:gate.status};
}

export async function proveAuthorization(d, scope, before) {
  await d.guard();
  const events=d.dbRead(readQueries.events(scope.workRunId));
  const grant=one(events.filter(e=>e.kind==='missing-output-supplement-authorized'&&e.authority==='local-user'),'exact local UI grant');
  const value=parsed(grant.payload_json);
  assert.equal(value.fact.previousAttemptId,before.old.id);
  assert.equal(value.fact.taskId,before.old.agent_task_id);
  assert.equal(value.fact.resultReceiptId,before.result.id);
  assert.equal(value.fact.resultRevision,before.result.revision);
  assert.deepEqual(value.fact.missingOutputKeys,['impl']);
  const decisions=d.dbRead(readQueries.decisions(scope.workRunId));
  assert(decisions.some(x=>x.id===grant.causation_id&&x.action==='missing-output-supplement'&&parsed(x.input_json).missingAttemptId===before.old.id));
  assert(!decisions.some(x=>x.action==='continue'));
  assert.deepEqual(d.dbRead(readQueries.attempts(scope.workRunId)).filter(x=>x.node_key==='implement'),[before.old]);
  no(events.filter(e=>e.kind==='missing-output-supplement-reserved'),'grant must not reserve or execute alone');
  no(d.dbRead(readQueries.artifacts(scope.workRunId)),'grant itself must not publish artifacts');
  return {id:grant.causation_id,seq:grant.seq,digest:value.digest};
}

export async function provePublished(d, scope, fixture, before, authorization) {
  await d.guard();
  const select=d.dbRead;
  const attempts=select(readQueries.attempts(scope.workRunId));
  const originals=attempts.filter(a=>a.node_key==='implement');
  assert.equal(originals.length,2,'exactly one complement to original authorized attempt');
  const prior=one(originals.filter(x=>x.id===before.old.id),'original attempt retained');
  assert.deepEqual(prior,before.old);
  const next=one(originals.filter(x=>x.id!==before.old.id),'new actual host supplement attempt');
  assert.equal(next.reason,'missing-output-supplement');
  assert.equal(next.previous_attempt_id,prior.id);
  assert.equal(next.ordinal,prior.ordinal+1);
  for(const key of ['member_id','member_revision_id','contract_digest','input_digest','agent_task_id','delegation_id']) assert.equal(next[key],prior[key],key);
  for(const key of ['agent_run_id','agent_turn_id','agent_attempt_id']) assert(next[key]&&next[key]!==prior[key],key);
  const nextTurn=one(select(readQueries.turn(next)),'actual new same-task turn');
  assert(nextTurn.native_turn_id&&nextTurn.native_turn_id!==one(select(readQueries.turn(prior)),'original native turn').native_turn_id);
  const artifact=one(select(readQueries.artifacts(scope.workRunId)),'exact one formal software version V1');
  assert.equal(artifact.node_key,'implement');
  assert.equal(artifact.output_key,'impl');
  assert.equal(artifact.ordinal,1);
  assert.equal(artifact.id,artifact.current_version_id);
  assert.equal(artifact.attempt_id,next.id);
  assert.equal(artifact.author_id,prior.member_id);
  assert.equal(artifact.source_task_id,prior.agent_task_id);
  assert.equal(artifact.source_run_id,next.agent_run_id);
  assert.equal(artifact.source_turn_id,next.agent_turn_id);
  const proof=parsed(artifact.git_proof_json);
  assert.equal(proof.commitSha,before.git.candidate);
  assert.equal(proof.workspaceId,before.git.workspaceId);
  const after=captureGit(fixture,one(select(readQueries.workspace(next)),'same original physical checkout'),before.prepared,{original:false,projectId:scope.projectId});
  assert.deepEqual(after,before.git);
  const sameCommand=commandEvidence(select(readQueries.items(prior)),parsed(originalEvent(select(readQueries.events(scope.workRunId)),prior,'native-git-registration-scope').payload_json),after.candidate);
  assert.deepEqual(sameCommand,before.command);
  assert(!select(readQueries.events(scope.workRunId)).some(x=>x.causation_id===next.id&&x.kind==='native-git-author-worker-armed'),
    'supplement must publish the original retained candidate without another author writer');
  const events=select(readQueries.events(scope.workRunId));
  const reservation=one(events.filter(e=>e.kind==='missing-output-supplement-reserved'&&e.authority==='host'),'one host supplement reserve');
  const publication=one(events.filter(e=>e.kind==='artifact-version-submitted'&&e.authority==='host'&&e.causation_id===artifact.id),'one host artifact publication');
  assert.equal(reservation.causation_id,authorization.id);
  assert.equal(parsed(reservation.payload_json).nextAttemptId,next.id);
  assert.equal(parsed(reservation.payload_json).previousAttemptId,prior.id);
  assert(authorization.seq<reservation.seq&&reservation.seq<publication.seq);
  const decisions=select(readQueries.decisions(scope.workRunId));
  one(decisions.filter(x=>x.action==='continue'),'one separate real Work continue');
  const ref={artifactId:artifact.artifact_id,versionId:artifact.id,ordinal:artifact.ordinal,digest:artifact.digest};
  const quality=await d.inspect('botExecution.artifactQuality',{scope,ref});
  assert(['WAITING','BLOCKED','NOT_EXECUTED'].includes(quality.state),'formal version cannot bypass mandatory review');
  const gate=one(quality.gates.filter(g=>g.key==='member:'+prior.member_id),'current independent member gate');
  assert.equal(gate.status,'NOT_EXECUTED'); // No independent receipt yet, so the artifact is awaiting review.
  assert.equal(gate.receiptId,null);
  no(select(readQueries.reviews(scope.workRunId)),'no own independent reviewer receipt before the A028 waiting checkpoint');
  const workRun=one(select(readQueries.run(scope.workRunId)),'same Work remained active');
  assert.equal(workRun.work_id,before.run.work_id);
  assert.equal(workRun.current_plan_revision_id,before.run.current_plan_revision_id);
  assert.notEqual(workRun.state,'delivered');
  return {priorAttemptId:prior.id,next,artifact:{id:artifact.id,ordinal:artifact.ordinal,ownerTaskId:artifact.source_task_id,git:proof},gate:gate.status,reviewPending:true,qualityState:quality.state,publication:{id:publication.id,seq:publication.seq},after};
}

export function validateOmission(items) {
  const names=items.filter(x=>x.type==='tool_call').map(x=>{
    const {name}=parsed(x.payload_ref);
    assert.equal(typeof name,'string','tool_call without an actual name is inconclusive');
    assert.match(name,/^(?:[a-z0-9_-]+\/)?[a-z0-9_-]+$/i);
    return name.split('/').at(-1);
  });
  assert(names.includes('wy_work_context')&&names.includes('wy_work_input'),'the original read cycle must be present');
  assert(!names.includes('wy_work_submit_artifact'),'first turn must omit actual submit tool entirely');
  return names;
}
