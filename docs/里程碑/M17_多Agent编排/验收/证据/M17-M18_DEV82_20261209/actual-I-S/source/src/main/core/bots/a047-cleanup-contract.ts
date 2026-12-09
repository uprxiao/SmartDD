// Static test-only assertion plan. Import into the future exact private DEV80
// fixture only after actual Host/M14 Git and process receipts exist. This
// module has no execution at import; it does not create a fake delivery,
// native qualification, worktree, unknown, identity, or cleanup permission.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {existsSync,readFileSync,realpathSync,statSync} from 'node:fs';
import {join,relative,isAbsolute,sep} from 'node:path';
import type {AgentStore} from '../agent/agent-store';
import type {GitWorkspaces} from '../agent/git-workspaces';
import type {BotWorkspaceCleanupService} from './workspace-cleanup-service';
import type {BotResultService} from './result-service';
import type {BotArtifactRepository,BotArtifactView} from './artifact-repository';
import type {M14GitArtifactAuthority} from './m14-git-artifact-authority';
import type {BotWorkOriginScope} from '@shared/bot-work';
import type {BotArtifactRef} from '@shared/bot-execution';

type OriginalFixture = {
  scope:BotWorkOriginScope;
  runId:string;
  workspaceId:string;
  checkout:string;
  repo:string;
  branch:string;
  base:string;
  head:string;
  taskId:string;
  attemptId:string;
  artifactRef:BotArtifactRef;
  // actual previously obtained M14 terminal+delivery/OS proof must be
  // asserted independently by the seed builder; these are exact identities.
  resultId:string;
  originalProcess:{pid:number;startedAt:string};
};
type Seed = {
  exactRoot:string; sourceManifestSha256:string; positive:OriginalFixture;
  retained:{scope:BotWorkOriginScope;workspaceId:string;checkout:string}[];
  projectOriginalFile:string; ownCheckoutFile:string; retainedFiles:string[];
};
type Services = {
  store:AgentStore; cleanup:BotWorkspaceCleanupService; git:GitWorkspaces;
  results:BotResultService; artifacts:BotArtifactRepository;
  gitAuthority:M14GitArtifactAuthority; exactRoot:string;
  // The observer validates actual normal exit & physical group/identity.
  verifyOwnedProcessStopped(identity:OriginalFixture['originalProcess']):boolean;
  // Original local trusted-user controller call, wired to the real service.
  // Never a generic raw-path/Git executor.
  userRetention(scope:BotWorkOriginScope):ReturnType<BotWorkspaceCleanupService['retention']>;
  userConfirm(input:Parameters<BotWorkspaceCleanupService['cleanup']>[0]):ReturnType<BotWorkspaceCleanupService['cleanup']>;
  removeEffectCount():number;
};
const sha=(v:Buffer|string)=>createHash('sha256').update(v).digest('hex');
const within=(a:string,b:string)=>{const d=relative(a,b);return !!d&&!isAbsolute(d)&&d!=='..'&&!d.startsWith('..'+sep);};
const immutableFile=(path:string,root:string)=>{
 const physical=realpathSync(path);assert.equal(physical,path);assert(within(root,physical));assert(statSync(path).isFile());
 return {path,hash:sha(readFileSync(path)),bytes:statSync(path).size,identity:{device:String(statSync(path,{bigint:true}).dev),inode:String(statSync(path,{bigint:true}).ino)}};
};
export async function assertOneOriginalCleanup(s:Services,seed:Seed){
 const root=realpathSync(seed.exactRoot);
 assert.equal(root,realpathSync(s.exactRoot));
 assert.match(root,/^\/private\/tmp\/willyou-bot-development\.g3HVpS\/DEV80-A047-run\.[A-Za-z0-9]+$/);
 assert.equal(process.env.A047_EXPLICIT_FIXTURE_REMOVAL,'DEV80-one-previously-delivered-synthetic-worktree');
 assert.match(seed.sourceManifestSha256,/^[0-9a-f]{64}$/);
 const x=seed.positive,checkout=realpathSync(x.checkout),repo=realpathSync(x.repo);
 assert(checkedOwn(root,checkout)&&checkedOwn(root,repo)&&checkout!==repo);
 // Target itself is a clean prior committed tracked file. Retained project
 // and independent files are never targets. Their bytes/identity are checked.
 const originalFiles=[seed.projectOriginalFile,...seed.retainedFiles].map(p=>immutableFile(p,root));
 const disposable=immutableFile(seed.ownCheckoutFile,root);assert(within(checkout,disposable.path));
 for(const r of seed.retained){assert(checkedOwn(root,realpathSync(r.checkout)));assert(r.checkout!==checkout&&r.workspaceId!==x.workspaceId);}
 const db=s.store.sqlite;
 const q=(sql:string,...args:unknown[])=>db.prepare(sql).all(...args) as any[];
 const count=(sql:string,...args:unknown[])=>Number(db.prepare(sql).pluck().get(...args));
 const original=x.artifactRef,artifact=s.artifacts.exact(x.runId,original);
 assert.equal(artifact.source.taskId,x.taskId);assert.equal(artifact.attemptId,x.attemptId);
 assert.equal(artifact.gitProof?.workspaceId,x.workspaceId);assert.equal(artifact.gitProof?.commitSha,x.head);assert.equal(artifact.gitProof?.baseCommit,x.base);
 assert.equal(sha(artifact.markdown),original.digest);
 const beforeHistory=s.gitAuthority.historicalSource(artifact,x.scope.projectId,x.scope.teamId);
 assert.equal(beforeHistory.before.commit,x.base);assert.equal(beforeHistory.after.commit,x.head);
 const result=s.results.list(x.runId).find(v=>v.id===x.resultId);
 assert(result&&result.attemptId===x.attemptId&&result.state==='consumed'&&result.retainedVerified&&result.consumer?.verified);
 assert(s.verifyOwnedProcessStopped(x.originalProcess),'no physical confirmed drain; stop before cleanup');
 const base=s.removeEffectCount();
 const originalRetention=await s.userRetention(x.scope);assert.equal(originalRetention.workRunId,x.runId);
 const item=originalRetention.items.find(v=>v.workspaceId===x.workspaceId);
 assert(item&&item.state==='eligible'&&item.previewDigest&&item.taskId===x.taskId&&item.path===checkout);
 assert.equal(item.branch,x.branch);assert.equal(originalRetention.runVersion!==null,true);
 // The standard previews of distinct retained own Work resources are
 // deliberately read-only. No denied operation or arbitrary path is invoked.
 const otherRetention=[];
 for(const r of seed.retained){const p=await s.userRetention(r.scope),i=p.items.find(v=>v.workspaceId===r.workspaceId);
  assert(i&&i.state!=='eligible'&&i.state!=='removed'&&i.previewDigest===null);otherRetention.push(p);}
 assert.equal(s.removeEffectCount(),base);
 const tables=['bot_work_runs','bot_plan_revisions','bot_work_actor_bindings','bot_execution_attempts','bot_artifacts','bot_artifact_versions','bot_review_receipts','bot_evidence_receipts','bot_actual_results','bot_admissions','bot_budget_operations','agent_turns','agent_items','agent_delegations','agent_delegation_attempts','capability_runs','capability_run_processes','tasks','projects','project_dirs']
  .filter(t=>q("SELECT name FROM sqlite_master WHERE type='table' AND name=?",t).length===1);
 const protectedBefore=Object.fromEntries(tables.map(t=>[t,sha(JSON.stringify(q('SELECT * FROM "'+t+'" ORDER BY rowid')))]));
 const originalEvents=q("SELECT * FROM bot_work_events ORDER BY seq");
 const otherWorkspaces=q("SELECT * FROM agent_workspaces WHERE workspace_id<>? ORDER BY rowid",x.workspaceId);
 const originalIdentity=s.git.inspectConfirmedRemoval(x.workspaceId);
 assert.equal(originalIdentity.checkout.path,checkout);assert.equal(originalIdentity.repo.path,repo);
 assert.equal(originalIdentity.head,x.head);assert.equal(originalIdentity.base,x.base);
 const request={...x.scope,workRunId:x.runId,workspaceId:x.workspaceId,expectedVersion:originalRetention.runVersion!,
  previewDigest:item.previewDigest,clientRequestId:randomUUID(),reason:'Explicitly remove only this newly created, delivered, fully drained synthetic test checkout',confirm:true as const};
 // This is the sole actual positive operation after all trusted checks.
 // No raw worktree path or command enters the production controller.
 const receipt=await s.userConfirm(request);
 assert.equal(receipt.state,'removed');assert.equal(receipt.workspaceId,x.workspaceId);assert.equal(receipt.requestId,request.clientRequestId);
 assert.equal(s.removeEffectCount(),base+1);assert(!existsSync(checkout),'original physical checkout still exists');
 const repeat=await s.userConfirm(request);assert.deepEqual(repeat,receipt);assert.equal(s.removeEffectCount(),base+1);
 const after=await s.userRetention(x.scope),done=after.items.find(i=>i.workspaceId===x.workspaceId);assert(done&&done.state==='removed'&&done.journal?.requestId===request.clientRequestId&&done.previewDigest===null);
 assert.deepEqual(q("SELECT state FROM agent_workspaces WHERE workspace_id=?",x.workspaceId),[{state:'archived'}]);
 assert.deepEqual(q("SELECT * FROM agent_workspaces WHERE workspace_id<>? ORDER BY rowid",x.workspaceId),otherWorkspaces);
 assert.equal(count("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='workspace-cleanup-requested'",x.runId),1);
 assert.equal(count("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='workspace-cleanup-terminal'",x.runId),1);
 const nowEvents=q("SELECT * FROM bot_work_events ORDER BY seq");
 assert.deepEqual(nowEvents.slice(0,originalEvents.length),originalEvents);
 assert.equal(nowEvents.length,originalEvents.length+2);
 assert.deepEqual(Object.fromEntries(tables.map(t=>[t,sha(JSON.stringify(q('SELECT * FROM "'+t+'" ORDER BY rowid')))])),protectedBefore);
 assert.deepEqual(originalFiles.map(p=>immutableFile(p.path,root)),originalFiles);
 const historic=s.artifacts.exact(x.runId,original);assert.deepEqual(historic.ref,artifact.ref);assert.deepEqual(historic.gitProof,artifact.gitProof);
 assert.equal(sha(historic.markdown),original.digest);
 const historicReadAfter=s.gitAuthority.historicalSource(historic,x.scope.projectId,x.scope.teamId);
 assert.equal(historicReadAfter.before.commit,x.base);assert.equal(historicReadAfter.after.commit,x.head);
 assert.equal(historicReadAfter.before.tree,beforeHistory.before.tree);assert.equal(historicReadAfter.after.tree,beforeHistory.after.tree);
 // The actual old Git artifact and receipts remain valid by original objects,
 // not the path/current HEAD. Reopen in a fresh actual service in a separate
 // test phase and query the immutable original journal+same historicalSource;
 // never resume or issue a new cleanup key just because of restart.
 return {classification:'Private test-only actual cleanup contract. Controlled Work carrier != real Native or provider.',positive:{workspace:x.workspaceId,originalIdentity,originalRetention,receipt,repeat,after,resultId:result.id,artifact:historic.ref,beforeHistory,historicReadAfter},retained:otherRetention,protectedTables:protectedBefore,originalFiles,actualRemoveEffects:s.removeEffectCount()-base,physicalCheckoutRemoved:!existsSync(checkout)};
}
function checkedOwn(root:string,p:string){return within(root,p)&&realpathSync(p)===p;}
