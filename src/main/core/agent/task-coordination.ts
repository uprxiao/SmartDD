import type { RunHandle } from './agent-run-service';
export interface TaskCoordination {
  beforeDispatch(taskId: string, turnId?: string): Promise<boolean>;
  opened(taskId: string, run: RunHandle): void;
  settleClosedRun(taskId: string, runId: string): Promise<void>;
  assertTargetCurrent(taskId: string): void;
  blocked(taskId: string): boolean;
  waitingChildren(taskId: string): boolean;
  userContinued(taskId: string): void;
  userStopped(taskId: string, subtree: boolean): Promise<void>;
  hasUnfinishedChildren(taskId: string): boolean;
  portableResetBlockers?(taskId: string): string[];
  prepareQueuedHostInput?(taskId: string, turnId: string): void;
  readOnly?(taskId: string): boolean;
  dispatchContext?(taskId: string): string | undefined;
}
