import { lstatSync } from 'node:fs';
import { resolve } from 'node:path';

// Git keeps these operation markers in the relevant worktree's administrative
// directory. A clean porcelain/index is not proof that an operation ended.
export const unfinishedGitOperationNames = [
  'CHERRY_PICK_HEAD', 'MERGE_HEAD', 'REBASE_HEAD', 'REVERT_HEAD',
  'rebase-merge', 'rebase-apply', 'sequencer', 'BISECT_LOG',
] as const;

export function gitOperationMarkerPresent(cwd: string, gitPath: string): boolean {
  const path = gitPath.trim();
  if (!path || /[\0\r\n]/.test(path)) throw new Error('原 Git 操作状态路径不可核');
  try {
    lstatSync(resolve(cwd, path));
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
}

/** Inspect only known local Git metadata; never read marker contents, change
 * the index, clean up, or continue an operation on the owner's behalf. */
export function unfinishedGitOperations(cwd: string, gitPath: (name: typeof unfinishedGitOperationNames[number]) => string) {
  return unfinishedGitOperationNames.filter(name => gitOperationMarkerPresent(cwd, gitPath(name)));
}
