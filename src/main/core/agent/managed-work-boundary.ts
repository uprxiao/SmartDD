import { DriverError,type DriverExecutable,type NativeGitAuthorPermit } from './driver';
import type { ManagedLaunchObservation,ManagedRunLaunchContext } from './managed-launch';
import type Database from 'better-sqlite3';
import { realpathSync } from 'node:fs';
import { z } from 'zod';
import { assertGitBaseStillReachable,assertRegisteredGitCheckout,exactWorkspaceDirectory,observeRegisteredGitCheckout } from './registered-workspace-cleanup';

// Startup recovery can run before the in-memory Bot services are attached.
// Use the same durable ownership identities for ordinary UI and Git effects.
export function isPersistedWorkOwnedTask(db:Database.Database,taskId:string):boolean{
  return db.prepare(`SELECT 1 FROM bot_work_actor_bindings WHERE task_id=?
    UNION ALL SELECT 1 FROM bot_group_conversations WHERE task_id=?
    UNION ALL SELECT 1 FROM bot_works WHERE source_task_id=? AND state='accepted' LIMIT 1`).get(taskId,taskId,taskId)!==undefined;
}
/** Worker custody survives the owning Agent run and host process. A recorded
 * fork window blocks reuse until there is an exact no-fork or drain receipt. */
export function hasUnclosedNativeGitWorker(db:Database.Database,scope:{runId:string}|{taskId:string}):boolean{
  const key='runId' in scope?'runId':'taskId';
  const value='runId' in scope?scope.runId:scope.taskId;
  const task='runId' in scope?'(SELECT task_id FROM capability_runs WHERE run_id=?)':'?';
  return db.prepare(`SELECT 1 FROM bot_work_events launch WHERE launch.kind='native-git-author-worker-armed'
    AND launch.work_id=(SELECT work_id FROM bot_work_actor_bindings WHERE task_id=${task})
    AND launch.authority='host' AND json_extract(launch.payload_json,'$.${key}')=? AND NOT EXISTS (
      SELECT 1 FROM bot_work_events done WHERE done.kind='native-git-author-worker-closed'
        AND done.authority='host' AND done.work_id=launch.work_id AND done.work_run_id=launch.work_run_id AND done.causation_id=launch.causation_id
        AND json_extract(done.payload_json,'$.workerId')=json_extract(launch.payload_json,'$.workerId')) LIMIT 1`).get(value,value)!==undefined;
}
export type ManagedPrivateWorkspace={path:string;identity:string;device:string;inode:string};
export const managedProjectSourceSchema=z.object({
  directoryId:z.string().min(1),path:z.string().min(1),device:z.string(),inode:z.string(),
}).strict();
export const managedGitSourceSchema=managedProjectSourceSchema;
type ManagedGitSource=z.infer<typeof managedGitSourceSchema>;
export type ManagedTaskWorkDirectory={
  workId:string;bindingId:string;
  source:z.infer<typeof managedProjectSourceSchema>;
  execution:Pick<ManagedPrivateWorkspace,'path'|'device'|'inode'>;
  receiptDigest:string;
};
const gitCommitSchema=z.string().regex(/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/);
const gitDigestSchema=z.string().regex(/^[a-f0-9]{64}$/);
const gitDirectorySchema=managedProjectSourceSchema.omit({directoryId:true});
export const managedGitIntegrationSchema=z.object({
  workRunId:z.uuid(),attemptId:z.uuid(),workspaceId:z.uuid(),artifactId:z.uuid(),versionId:z.uuid(),digest:gitDigestSchema,
  receiptDigest:gitDigestSchema,registeredHead:gitCommitSchema,
  physical:z.object({checkout:gitDirectorySchema,repo:gitDirectorySchema,common:gitDirectorySchema,gitDir:gitDirectorySchema}).strict(),
}).strict();
export const managedGitBaseSchema=z.object({
  repoRoot:z.string(),commitSha:gitCommitSchema,source:managedGitSourceSchema.optional(),integration:managedGitIntegrationSchema.optional(),
}).strict();
/** Exact read-only host observation of the source for an isolated managed
 * worktree. Never accepted from model/renderer arguments. */
export type ManagedGitBase=z.infer<typeof managedGitBaseSchema>;
type NativeGitDirectory=Readonly<Pick<ManagedPrivateWorkspace,'path'|'device'|'inode'>>;
/** The exact issued writer being continued by the current host attempt. */
export type ManagedNativeGitResume=Readonly<{
  runId:string;turnId:string;bindingId:string;generation:number;effectiveDigest:string;preparedDigest:string;
  interrupted?:Readonly<{nextTurnId:string;historyDigest:string;draftDigest:string}>;
}>;
/** Host-only worktree and object identities from the claimed author turn. */
export type ManagedNativeGitPreparation=Readonly<{
  taskId:string;turnId:string;attemptId:string;workRunId:string;contractDigest:string;
  receiptDigest:string;workspaceId:string;sourceHead:string;
  checkout:NativeGitDirectory;objects:NativeGitDirectory;sharedGit:NativeGitDirectory;
  readRoots:readonly string[];writeRoots:readonly string[];
  softwareNode?:Readonly<{path:string;digest:string}>;
  authorReworkResume?:ManagedNativeGitResume;
}>;

export type ManagedNativeGitLaunchPolicy=Readonly<{
  permit:Readonly<NativeGitAuthorPermit & {codex:NonNullable<NativeGitAuthorPermit['codex']>}>;
  configToml:string;
}>;

export function assertManagedNativeGitCheckout(prepared:ManagedNativeGitPreparation,cwd:string|undefined){
  if(cwd!==prepared.checkout.path)throw new DriverError('REJECTED','原生 Git 作者的工作副本与当前任务目录不符');
  try{
    for(const expected of [prepared.checkout,prepared.objects,prepared.sharedGit]){
      const actual=exactWorkspaceDirectory(expected.path);
      if(actual.device!==expected.device||actual.inode!==expected.inode)throw Error('identity changed');
    }
  }catch{throw new DriverError('REJECTED','原生 Git 作者的工作副本或对象库物理身份已变化');}
}

export function assertManagedGitSource(db:Database.Database,projectId:string|null,source:ManagedGitSource):void{
  try{
    const registered=z.object({path:z.string()}).parse(db.prepare(`SELECT d.path FROM project_dirs d
      JOIN projects p ON p.id=d.project_id AND p.archived_at IS NULL WHERE d.id=? AND d.project_id=?`).get(source.directoryId,projectId));
    if(realpathSync(registered.path)!==source.path)throw Error('directory changed');
    const actual=exactWorkspaceDirectory(source.path);
    if(actual.device!==source.device||actual.inode!==source.inode)throw Error('identity changed');
  }catch{
    throw Error('原登记 Git 源目录或物理身份已变化');
  }
}

/** A retained integration may supply the approved commit while the registered
 * project stays on its original branch. Recheck the exact sealed receipt and
 * both physical checkout identities before preparing a descendant. */
export function assertManagedGitBase(db:Database.Database,projectId:string|null,base:ManagedGitBase,
  consumer?:{parentTaskId:string;childTaskId:string}):void{
  const {source,integration,repoRoot,commitSha}=base;
  if(source)assertManagedGitSource(db,projectId,source);
  if(!integration){assertGitBaseStillReachable(repoRoot,commitSha);return;}
  if(!source||source.path!==repoRoot)throw Error('专属 Git 集成缺原登记项目来源');
  if(consumer){
    const binding=z.object({request_key:z.string(),payload_json:z.string()}).optional().parse(db.prepare(`
      SELECT d.request_key,i.payload_json FROM agent_delegations d
      JOIN bot_execution_attempts e ON e.delegation_id=d.delegation_id AND e.agent_task_id=d.child_task_id
        AND e.source_task_id=d.parent_task_id AND e.request_key=d.request_key AND e.reason='initial'
      JOIN bot_work_events i ON i.work_id=e.work_id AND i.work_run_id=e.work_run_id AND i.causation_id=e.id
        AND i.kind='native-dispatch-intent' AND i.authority='host'
      WHERE d.parent_task_id=? AND d.child_task_id=? AND e.work_run_id=?`)
      .get(consumer.parentTaskId,consumer.childTaskId,integration.workRunId));
    if(!binding)throw Error('专属 Git 集成没有当前后票的原派发授权');
    const intent=z.object({direct:z.literal(false),requestKey:z.string(),gitBase:managedGitBaseSchema}).parse(JSON.parse(binding.payload_json));
    if(intent.requestKey!==binding.request_key||JSON.stringify(intent.gitBase)!==JSON.stringify(managedGitBaseSchema.parse(base)))
      throw Error('专属 Git 集成与当前后票的原派发授权不符');
  }
  const value=z.object({source_task_id:z.string(),git_proof_json:z.string()}).optional().parse(db.prepare(`
    SELECT v.source_task_id,v.git_proof_json FROM bot_artifacts a
    JOIN bot_works w ON w.id=a.work_id AND w.project_id=?
    JOIN bot_work_runs r ON r.id=a.work_run_id AND r.work_id=w.id AND r.state IN ('running','waiting','needs-user')
    JOIN bot_artifact_versions v ON v.id=a.current_version_id AND v.artifact_id=a.id
    JOIN bot_execution_attempts e ON e.id=v.attempt_id AND e.work_run_id=r.id AND e.work_id=w.id AND e.state='completed'
    JOIN bot_plan_nodes n ON n.plan_revision_id=r.current_plan_revision_id AND n.node_key=a.node_key AND n.contract_digest=e.contract_digest
    WHERE a.work_run_id=? AND a.id=? AND v.id=? AND v.digest=? AND e.id=?
      AND json_extract(n.contract_json,'$.task.integration.outputKey')=a.output_key
      AND json_extract(v.template_json,'$.kind')='implementation' AND v.git_proof_json IS NOT NULL`)
    .get(projectId,integration.workRunId,integration.artifactId,integration.versionId,integration.digest,integration.attemptId));
  if(!value)throw Error('当前专属 Git 集成成果或原结案收据已失效');
  const proof=z.object({workspaceId:z.string(),commitSha:gitCommitSchema,baseCommit:gitCommitSchema,receiptDigest:gitDigestSchema}).parse(JSON.parse(value.git_proof_json));
  if(proof.workspaceId!==integration.workspaceId||proof.commitSha!==commitSha||proof.receiptDigest!==integration.receiptDigest)
    throw Error('专属 Git 集成的当前封存收据已变化');
  const checkout=z.object({workspace_id:z.string(),task_id:z.string(),child_task_id:z.string(),repo_root:z.string(),path:z.string(),base_commit:gitCommitSchema})
    .parse(db.prepare("SELECT * FROM agent_workspaces WHERE workspace_id=? AND child_task_id=? AND state='ready' AND kind='git_worktree'")
      .get(integration.workspaceId,value.source_task_id));
  if(checkout.repo_root!==repoRoot||checkout.base_commit!==proof.baseCommit)
    throw Error('专属 Git 集成工作副本归属已变化');
  if(!db.prepare("SELECT 1 FROM agent_intents WHERE action='worktree_add' AND state='done' AND json_extract(result_json,'$.workspaceId')=?")
    .get(checkout.workspace_id))throw Error('专属 Git 集成缺原工作副本物理收据');
  const physical=observeRegisteredGitCheckout(checkout);
  assertRegisteredGitCheckout(db,checkout,physical);
  if(JSON.stringify(physical)!==JSON.stringify(integration.physical))throw Error('专属 Git 集成工作副本物理身份已变化');
  assertGitBaseStillReachable(repoRoot,integration.registeredHead);
  assertGitBaseStillReachable(checkout.path,commitSha);
}
// The existing M14 scheduler and native dispatch invoke this optional host
// policy only for managed work or a proven overlapping resource. Ordinary
// tasks retain their existing path when no such owner exists.
export interface ManagedWorkBoundary {
  isManagedTask(taskId:string):boolean;
  isWorkOwnedTask(taskId:string):boolean;
  refreshWorkProfile?(taskId:string):Promise<void>|undefined;
  claim(taskId:string,turnId:string):boolean;
  hasCurrentClaim(taskId:string):boolean;
  canRequestManualCompaction?(taskId:string,runId:string):boolean;
  /** A durable, explicit Work continue may release only the startup hold of
   * the exact previously accepted and proved-never-issued input. */
  canWakeRearmedOriginal?(taskId:string,turnId:string,decisionId:string):boolean;
  readOnlyTask?(taskId:string):boolean;
  prepareNativeGit?(taskId:string,turnId:string):ManagedNativeGitPreparation|undefined;
  /** Host-only receipt for the original Task's separate read-only Work session. */
  privateWorkDirectory?(taskId:string):ManagedTaskWorkDirectory|undefined;
  /** Actual dynamic text may be confined to the current host read entry. */
  nativeText?(taskId:string,turnId:string):string|undefined;
  contextForLaunch?(taskId:string,executable:DriverExecutable,observation:ManagedLaunchObservation,nativeGitPreparation?:ManagedNativeGitPreparation):ManagedRunLaunchContext;
  conflictsWithIdentity(taskId:string,identity:string):boolean;
  workspaceCleanupBlocked?(path:string):boolean;
  beforeNativeIssue(taskId:string,turnId:string,runId:string,choice:{model?:string;effort?:string;tier:string}):boolean;
}
