import type { DriverExecutable } from './driver';
import type { ManagedLaunchObservation,ManagedRunLaunchContext } from './managed-launch';
import type Database from 'better-sqlite3';

// Startup recovery can run before the in-memory Bot services are attached.
// Use the same durable ownership identities for ordinary UI and Git effects.
export function isPersistedWorkOwnedTask(db:Database.Database,taskId:string):boolean{
  return db.prepare(`SELECT 1 FROM bot_work_actor_bindings WHERE task_id=?
    UNION ALL SELECT 1 FROM bot_group_conversations WHERE task_id=?
    UNION ALL SELECT 1 FROM bot_works WHERE source_task_id=? AND state='accepted' LIMIT 1`).get(taskId,taskId,taskId)!==undefined;
}
export type ManagedPrivateWorkspace={path:string;identity:string;device:string;inode:string};
/** Exact read-only host observation of the source for an isolated managed
 * worktree. Never accepted from model/renderer arguments. */
export type ManagedGitBase={repoRoot:string;commitSha:string};
// The existing M14 scheduler and native dispatch invoke this optional host
// policy only for managed work or a proven overlapping resource. Ordinary
// tasks retain their existing path when no such owner exists.
export interface ManagedWorkBoundary {
  isManagedTask(taskId:string):boolean;
  isWorkOwnedTask(taskId:string):boolean;
  claim(taskId:string,turnId:string):boolean;
  hasCurrentClaim(taskId:string):boolean;
  /** A durable, explicit Work continue may release only the startup hold of
   * the exact previously accepted and proved-never-issued input. */
  canWakeRearmedOriginal?(taskId:string,turnId:string,decisionId:string):boolean;
  readOnlyTask?(taskId:string):boolean;
  /** Actual dynamic text may be confined to the current host read entry. */
  nativeText?(taskId:string,turnId:string):string|undefined;
  contextForLaunch?(taskId:string,executable:DriverExecutable,observation:ManagedLaunchObservation):ManagedRunLaunchContext;
  conflictsWithIdentity(taskId:string,identity:string):boolean;
  workspaceCleanupBlocked?(path:string):boolean;
  beforeNativeIssue(taskId:string,turnId:string,runId:string,choice:{model?:string;effort?:string;tier:string}):boolean;
}
