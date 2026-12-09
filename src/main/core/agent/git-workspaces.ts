// Host-owned Git effects (T1.8 §6.1); every effect has a durable intent before Git runs.
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import type { AgentStore } from './agent-store';
import { DriverError } from './driver';
import type { WorkspaceCommandOptions } from './owned-command';
import {isPersistedWorkOwnedTask} from './managed-work-boundary';
import {isProjectTextCandidateRegistration} from './host-artifact-workspace';
import {cleanupGitArgs,cleanupGitEnv,inspectRegisteredWorkspaceCleanup,observeRegisteredWorkspaceRemoved,type RegisteredCleanupFacts} from './registered-workspace-cleanup';
import {gitOperationMarkerPresent,unfinishedGitOperationNames} from './git-operation-state';
export interface WorkspaceRow { workspace_id: string; task_id: string; child_task_id: string | null; kind: 'main' | 'git_worktree'; repo_root: string; path: string; branch: string | null; base_commit: string | null; state: 'preparing' | 'ready' | 'failed' | 'archived'; deps_result: string | null }
export interface GitResult { stdout: string; stderr: string; code: number }
type Command = (cwd: string, command: string, args: readonly string[], timeoutMs?: number, options?: WorkspaceCommandOptions) => Promise<GitResult>;
interface WorktreePreparation {
  parentTaskId: string;
  childTaskId: string;
  projectId: string;
  projectName: string;
  title: string;
  cwd: string;
  signal?: AbortSignal;
  expectedBranch?: string;
  baseCommit?: string;
  expectedRoot?: string;
}
export const runWorkspaceCommand: Command = (cwd, command, args, timeoutMs = 120_000, options = {}) => new Promise(resolveCommand => {
  const env=options.strictLocalGit?cleanupGitEnv(process.env):process.env;
  execFile(command, [...args], { cwd, signal: options.signal, timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024, encoding: 'utf8', env: { ...env, GIT_TERMINAL_PROMPT: '0' } }, (e, stdout, stderr) => resolveCommand({ stdout, stderr, code: e ? typeof e.code === 'number' ? e.code : -1 : 0 }));
});
const at = () => new Date().toISOString();
const inside = (root: string, path: string) => { const r = relative(root, path); return !r || (!isAbsolute(r) && r !== '..' && !r.startsWith('../')); };
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'task';
export interface MergeCheck { pass: boolean; missingCommits: string[]; inProgress: string[]; conflictMarkers: string; branchOk: boolean; checkedHead?: string; checkedAt?: string; error?: string }
export class GitWorkspaces {
  private readonly preparingByRoot = new Map<string, Promise<void>>();
  constructor(private readonly d: { store: AgentStore; home: string; command?: Command; dependencyTimeoutMs?: number; recoverySafe?(taskId: string): Promise<boolean> }) {}
  private call(cwd: string, args: readonly string[]) { return (this.d.command ?? runWorkspaceCommand)(cwd, 'git', args); }
  private async effect(taskId: string, cwd: string, args: string[], signal?: AbortSignal) { const r = await (this.d.command ?? runWorkspaceCommand)(cwd, 'git', args, 120_000, {taskId, signal}); if(r.code !== 0) throw new DriverError('STATE', `Git ${args[0]} 失败：${r.stderr.slice(-1800)}`); return r.stdout.trim(); }
  private async git(cwd: string, ...args: string[]) { const r = await this.call(cwd, args); if (r.code !== 0) throw new DriverError('STATE', `Git ${args[0]} 失败：${r.stderr.slice(-1800) || r.stdout.slice(-1800)}`); return r.stdout.trim(); }
  async detect(cwd: string): Promise<{ root: string; cwd: string; branch: string } | null> {
    const actual = realpathSync(cwd);
    // SVN wins even when an incidental nested .git exists.
    for (let p = actual; ; p = dirname(p)) { if (existsSync(join(p, '.svn'))) return null; if (dirname(p) === p) break; }
    const r = await this.call(actual, ['rev-parse', '--show-toplevel']); if (r.code !== 0 || !r.stdout.trim()) return null;
    const root = realpathSync(r.stdout.trim()); if (!inside(root, actual)) return null;
    return { root, cwd: actual, branch: await this.git(root, 'rev-parse', '--abbrev-ref', 'HEAD') };
  }
  async sourceSnapshot(repo: NonNullable<Awaited<ReturnType<GitWorkspaces['detect']>>>) {
    const baseCommit = await this.git(repo.root, 'rev-parse', 'HEAD');
    const status = await this.call(repo.root, ['--no-optional-locks', 'status', '--porcelain=v1', '-z', '-uall', '--no-renames']);
    if (status.code !== 0) throw new DriverError('STATE', '无法核对主目录尚未提交的文件');
    return { baseCommit, uncommittedFiles: status.stdout.split('\0').filter(Boolean).length };
  }
  private registeredWorkspaces(childTaskId:string){return this.d.store.sqlite.prepare("SELECT * FROM agent_workspaces WHERE child_task_id=? AND kind='git_worktree' AND state<>'archived' ORDER BY rowid DESC").all(childTaskId) as WorkspaceRow[];}
  hasHostTextArtifactClaim(childTaskId:string){return this.registeredWorkspaces(childTaskId).some(w=>isProjectTextCandidateRegistration(this.d.store.sqlite,w.workspace_id));}
  workspace(childTaskId: string):WorkspaceRow|undefined {
    const rows=this.registeredWorkspaces(childTaskId),claims=rows.filter(w=>isProjectTextCandidateRegistration(this.d.store.sqlite,w.workspace_id));
    if(claims.length){
      if(claims.length!==rows.length)throw new DriverError('STATE','原宿主候选与普通执行工作副本登记冲突，不能推定执行目录');
      return undefined;
    }
    return rows[0];
  }
  snapshotExclusions(taskId: string, cwd: string, userData: string) {
    const stateRoot = resolve(this.d.home, '.willyou');
    const root = join(stateRoot, 'worktrees'), workspace = this.workspace(taskId);
    if (workspace?.state !== 'ready' || workspace.path === root || !inside(root, workspace.path) || !inside(workspace.path, cwd)) {
      return [userData, stateRoot];
    }
    if (realpathSync(workspace.path) !== workspace.path || realpathSync(cwd) !== cwd) {
      throw new DriverError('STATE', '差异捕获时已登记工作副本的路径发生变化');
    }
    // This scope is already bounded to this child's real working directory.
    return [userData];
  }
  private intent(taskId: string, action: string, target: string, head: string | null, metadata: Record<string, unknown> = {}) {
    const id = randomUUID(); this.d.store.sqlite.prepare("INSERT INTO agent_intents(intent_id,task_id,action,target_ref,head_before,expected_parent,state,result_json,created_at,updated_at) VALUES(?,?,?,?,?,?,'intended',?,?,?)").run(id, taskId, action, target, head, head, JSON.stringify(metadata), at(), at()); return id;
  }
  private finish(id: string, state: 'done' | 'needs_review', value: unknown) { const old = this.d.store.sqlite.prepare('SELECT result_json FROM agent_intents WHERE intent_id=?').get(id) as { result_json: string | null }; this.d.store.sqlite.prepare('UPDATE agent_intents SET state=?,result_json=?,updated_at=? WHERE intent_id=?').run(state, JSON.stringify({ ...JSON.parse(old.result_json ?? '{}'), ...(value as object) }), at(), id); }
  private async cleanBoundary(cwd: string) {
    for (const name of unfinishedGitOperationNames) {
      const state = await this.git(cwd, 'rev-parse', '--git-path', name);
      if (gitOperationMarkerPresent(cwd, state)) throw new DriverError('STATE', `仓库有未结束的 ${name}，请先处理`);
    }
    if ((await this.git(cwd, 'ls-files', '-u')).length) throw new DriverError('STATE', '仓库仍有未解决冲突');
  }
  private managedGit(taskId:string){
    if(isPersistedWorkOwnedTask(this.d.store.sqlite,taskId))return true;
    const row=this.d.store.sqlite.prepare('SELECT target_json FROM agent_delegations WHERE child_task_id=?').get(taskId) as {target_json:string}|undefined;
    return row!==undefined&&JSON.parse(row.target_json)?.managed===true;
  }
  private assertOrdinaryCommit(taskId:string){
    if(this.managedGit(taskId))throw new DriverError('STATE','受管 Work 的 Git 提交须由原获准作者提交精确干净候选；未提交或待核改动保留，不由普通宿主自动提交或重发。');
  }
  private async commit(taskId: string, workspace: WorkspaceRow, attemptId: string, message: string) {
    await this.cleanBoundary(workspace.path);
    const before = await this.git(workspace.path, 'rev-parse', 'HEAD');
    const dirty=await this.git(workspace.path,'--no-optional-locks','status','--porcelain=v1','-uall');
    if(this.managedGit(taskId)&&this.d.store.sqlite.prepare("SELECT 1 FROM agent_intents WHERE task_id=? AND target_ref=? AND action='child_result_commit' AND state IN ('intended','needs_review')").get(taskId,workspace.path))
      throw new DriverError('STATE','原受管 Git 意图仍待核实，保留原收据及工作副本，不补发或假报完成。');
    if(!dirty)return before; // A clean, already committed candidate is a read-only observation.
    this.assertOrdinaryCommit(taskId);
    const kind = 'child_result';
    const id = this.intent(taskId, 'child_result_commit', workspace.path, before, { attemptId, workspaceId: workspace.workspace_id, message, kind });
    try {
      this.assertOrdinaryCommit(taskId);
      await this.effect(taskId, workspace.path, ['add', '-A']);
      this.assertOrdinaryCommit(taskId);
      await this.effect(taskId, workspace.path, ['commit', '-m', message, '-m', `WillYou-Intent: ${id}`]);
      const head = await this.git(workspace.path, 'rev-parse', 'HEAD');
      if (await this.git(workspace.path, 'rev-parse', `${head}^`) !== before) throw new DriverError('STATE', '提交的父提交不符，保留为待核实');
      this.d.store.tx(() => {
        this.d.store.sqlite.prepare('INSERT OR IGNORE INTO agent_commit_provenance(commit_sha,workspace_id,attempt_id,intent_id,kind,message,created_at) VALUES(?,?,?,?,?,?,?)').run(head, workspace.workspace_id, attemptId, id, kind, message, at());
        this.finish(id, 'done', { head });
      }); return head;
    } catch (e) { this.finish(id, 'needs_review', { error: (e as Error).message }); throw e; }
  }
  async create(input: WorktreePreparation) {
    if(this.hasHostTextArtifactClaim(input.childTaskId))throw new DriverError('STATE','原宿主成果候选不是原生执行工作副本，不能另建普通工作副本');
    const repo = await this.detect(input.cwd);
    if (!repo) return null;
    if (input.expectedBranch !== undefined && repo.branch !== input.expectedBranch) throw new DriverError('STATE', '接受委派后主分支已经变化，未创建工作副本');
    if (input.expectedRoot && repo.root !== input.expectedRoot) throw new DriverError('STATE', '接受委派后仓库身份已变化');
    // Coordinate host branch allocation only. Native turns in the source remain independent.
    const previous = this.preparingByRoot.get(repo.root);
    let unlock!: () => void;
    const slot = new Promise<void>(resolve => { unlock = resolve; });
    this.preparingByRoot.set(repo.root, slot);
    const release = () => {
      if (this.preparingByRoot.get(repo.root) === slot) this.preparingByRoot.delete(repo.root);
      unlock();
    };
    await previous;
    try {
      if(this.hasHostTextArtifactClaim(input.childTaskId))throw new DriverError('STATE','原宿主候选登记已存在，不能另建普通工作副本');
      const existing = this.workspace(input.childTaskId);
      if (existing) {
        if (existing.state !== 'ready') throw new DriverError('STATE', '工作副本准备待核实，未重复执行');
        return { workspace: existing, cwd: this.worktreeCwd(existing, input.cwd) };
      }
      input.signal?.throwIfAborted();
      return await this.prepareWorktree(input, repo, release);
    }
    finally { release(); }
  }
  private async prepareWorktree(input: WorktreePreparation, repo: NonNullable<Awaited<ReturnType<GitWorkspaces['detect']>>>, release: () => void) {
    const { signal } = input;
    signal?.throwIfAborted();
    const base = input.baseCommit ?? await this.git(repo.root, 'rev-parse', 'HEAD');
    if (!/^[a-f0-9]{40,64}$/.test(base)) throw new DriverError('STATE', '工作副本基准提交无效');
    const branchBase = `${repo.branch === 'HEAD' ? base.slice(0, 8) : repo.branch.toLowerCase()}_willyou_${slug(input.title)}`;
    let branch = branchBase, n = 1;
    while ((await this.call(repo.root, ['show-ref', '--verify', '--quiet', 'refs/heads/' + branch])).code === 0) branch = `${branchBase}-${++n}`;
    await this.git(repo.root, 'check-ref-format', '--branch', branch);
    const ownedRoot = resolve(this.d.home, '.willyou/worktrees'), project = slug(input.projectName).replace(/^task$/, 'project') + '-' + input.projectId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6);
    const path = join(ownedRoot, project, branch);
    if (inside(repo.root, path)) throw new DriverError('REJECTED', '工作副本不能放进主仓库内部，请使用不包含用户工作副本登记根的项目目录');
    if (!inside(ownedRoot, path) || /\s/.test(path)) throw new DriverError('REJECTED', '工作副本路径越界或含空格，不能按已确认规则创建');
    if (existsSync(path)) throw new DriverError('STATE', '工作副本路径已存在，未覆盖');
    mkdirSync(dirname(path), { recursive: true });
    if (!inside(realpathSync(ownedRoot), realpathSync(dirname(path)))) throw new DriverError('REJECTED', '工作副本父目录已被链接到登记根以外');
    const id = randomUUID(), intent = this.intent(input.parentTaskId, 'worktree_add', path, base, { childTaskId: input.childTaskId, branch });
    this.d.store.sqlite.prepare("INSERT INTO agent_workspaces(workspace_id,task_id,child_task_id,kind,repo_root,path,branch,base_commit,state,created_at,updated_at) VALUES(?,?,?,'git_worktree',?,?,?,?,'preparing',?,?)").run(id, input.parentTaskId, input.childTaskId, repo.root, path, branch, base, at(), at());
    try {
      signal?.throwIfAborted();
      await this.effect(input.childTaskId, repo.root, ['worktree', 'add', '-b', branch, path, base], signal);
      release(); // Dependency installation writes only to the new worktree.
      const childCwd = this.worktreeCwd({ path, repo_root: repo.root }, repo.cwd, true);
      const dependencies = await this.installDependencies(childCwd, path, {signal: input.signal, taskId: input.childTaskId});
      this.d.store.tx(emit => { this.d.store.sqlite.prepare("UPDATE agent_workspaces SET state='ready',deps_result=?,updated_at=? WHERE workspace_id=?").run(JSON.stringify(dependencies), at(), id); this.finish(intent, 'done', { path, branch, base }); emit(input.childTaskId, 'workspace.ready', { path, branch }); });
      return { workspace: this.workspace(input.childTaskId)!, cwd: childCwd };
    } catch (e) { this.d.store.sqlite.prepare("UPDATE agent_workspaces SET state='failed',updated_at=? WHERE workspace_id=?").run(at(), id); this.finish(intent, 'needs_review', { error: (e as Error).message }); throw e; }
  }
  worktreeCwd(workspace: Pick<WorkspaceRow,'path'|'repo_root'>, sourceCwd: string, create = false) {
    const root = realpathSync(workspace.path);
    if (root !== workspace.path) throw new DriverError('STATE','已登记工作副本路径已变化');
    const source = realpathSync(sourceCwd);
    if (!inside(workspace.repo_root,source)) throw new DriverError('STATE','原工作目录已越出仓库');
    let cwd = root;
    for (const part of relative(workspace.repo_root,source).split('/').filter(Boolean)) {
      cwd = join(cwd,part);
      if (create && !existsSync(cwd)) mkdirSync(cwd);
      if (realpathSync(cwd)!==cwd) throw new DriverError('STATE','工作副本的映射目录包含符号链接');
    }
    return cwd;
  }
  async installDependencies(cwd: string, root: string, options: WorkspaceCommandOptions = {}) {
    if(options.signal?.aborted) return {state: 'canceled', reason: '子任务准备已取消'};
    for (const dir of [...new Set([cwd, root])]) for (const [file, command, args] of [['pnpm-lock.yaml', 'pnpm', ['install', '--frozen-lockfile']], ['package-lock.json', 'npm', ['ci']], ['yarn.lock', 'yarn', ['install', '--frozen-lockfile']]] as const) {
      if (!existsSync(join(dir, file))) continue;
      const r = await (this.d.command ?? runWorkspaceCommand)(dir, command, args, this.d.dependencyTimeoutMs ?? 120_000, options);
      return { state: options.signal?.aborted ? 'canceled' : r.code === 0 ? 'installed' : 'failed', command, args, cwd: dir, code: r.code, detail: (r.stderr || r.stdout).slice(-4000) };
    }
    return { state: 'skipped', reason: '没有受支持的 JS 锁文件（Maven／Gradle 不安装）' };
  }
  async finalize(childTaskId: string, attemptId: string, title: string, startHead?: string) {
    if(this.hasHostTextArtifactClaim(childTaskId))throw new DriverError('STATE','原宿主成果候选不可作为普通原生子任务提交');
    const w = this.workspace(childTaskId); if (!w || w.state !== 'ready') return null;
    const head = await this.commit(childTaskId, w, attemptId, `willyou: ${title.slice(0, 120)}（子任务提交）`);
    const base = startHead ?? w.base_commit!;
    const commits = (await this.git(w.path, 'rev-list', '--reverse', `${base}..${head}`)).split('\n').filter(Boolean);
    const range = { branch: w.branch!, base, head, commits, files: await this.changedPaths(w.path, base, head), summary: await this.git(w.path, 'diff', '--stat', base, head) };
    this.d.store.sqlite.prepare('UPDATE agent_delegation_attempts SET commit_range=? WHERE attempt_id=?').run(JSON.stringify(range), attemptId);
    return range;
  }
  private async changedPaths(cwd: string, base: string, head: string) {
    const paths = await this.call(cwd, ['diff', '--name-only', '--no-renames', '-z', base, head, '--']);
    if (paths.code !== 0) throw new DriverError('STATE', '无法读取提交范围中的文件');
    return paths.stdout.split('\0').filter(Boolean);
  }
  async checkMerge(cwd: string, range: { branch: string; base: string; head?: string; commits: string[]; files: string[] }, expectedBranch: string, expectedRoot?: string): Promise<MergeCheck> {
    const result: MergeCheck = { pass: false, missingCommits: [...range.commits], inProgress: [], conflictMarkers: '', branchOk: false, checkedAt: at() };
    try {
      const head = range.head ?? range.commits.at(-1);
      const isCommit = (id: string) => /^[a-f0-9]{40,64}$/.test(id);
      if (!head || !range.commits.length || ![head, range.base, ...range.commits].every(isCommit)) throw new Error('提交范围不完整或无有效提交');
      const root = realpathSync(await this.git(cwd, 'rev-parse', '--show-toplevel'));
      if (expectedRoot && root !== expectedRoot) throw new Error('原父分支所在仓库已变化');
      cwd = root;
      const parentHead = await this.git(cwd, 'rev-parse', 'HEAD');
      const parentBranch = await this.git(cwd, 'rev-parse', '--abbrev-ref', 'HEAD');
      result.checkedHead = parentHead;
      // Use the saved commit, not a mutable branch tip, for patch equivalence.
      const cherry = await this.git(cwd, 'cherry', parentHead, head), equivalent = new Set(cherry.split('\n').filter(s => s.startsWith('- ')).map(s => s.slice(2)));
      const picked = new Set([...(await this.git(cwd, 'log', '--format=%B', `${range.base}..${parentHead}`)).matchAll(/\(cherry picked from commit ([a-f0-9]{40,64})\)/g)].map(m => m[1]));
      result.missingCommits = [];
      for (const h of range.commits) if ((await this.call(cwd, ['merge-base', '--is-ancestor', h, parentHead])).code !== 0 && !equivalent.has(h) && !picked.has(h)) result.missingCommits.push(h);
      for (const name of unfinishedGitOperationNames) { const p = await this.git(cwd, 'rev-parse', '--git-path', name); if (gitOperationMarkerPresent(cwd,p)) result.inProgress.push(name); }
      if (await this.git(cwd, 'ls-files', '-u')) result.inProgress.push('unmerged-index');
      // Re-derive literal names from immutable commits, including legacy receipts
      // whose paths were Git's quoted display strings.
      const files = await this.changedPaths(cwd, range.base, head);
      if (files.length) { const markers = await this.call(cwd, ['--literal-pathspecs', 'grep', '-nE', '^(<<<<<<<|>>>>>>>)( |$)', '--', ...files]); if (markers.code !== 0 && markers.code !== 1) throw new Error('冲突标记核对失败'); result.conflictMarkers = markers.stdout; }
      const currentBranch = await this.git(cwd, 'rev-parse', '--abbrev-ref', 'HEAD');
      result.branchOk = currentBranch === expectedBranch && parentBranch === expectedBranch;
      if (await this.git(cwd, 'rev-parse', 'HEAD') !== parentHead || currentBranch !== parentBranch) throw new Error('核对过程中父分支已变化，请重新核对');
      result.pass = !result.missingCommits.length && !result.inProgress.length && !result.conflictMarkers && result.branchOk;
    } catch (e) { result.error = (e as Error).message; }
    return result;
  }
  /** No guessed replay: recognize an exact unique commit trailer or a registered worktree; ambiguous windows stay needs_review. */
  async recoverIntents() {
    this.d.store.sqlite.prepare("UPDATE agent_intents SET state='needs_review',updated_at=? WHERE state='intended' AND action='auto_commit'").run(at());
    const rows = this.d.store.sqlite.prepare("SELECT * FROM agent_intents WHERE state='intended' AND action IN ('child_result_commit','worktree_add')").all() as { intent_id: string; action: string; target_ref: string; head_before: string; task_id: string; expected_parent: string | null; result_json: string | null }[];
    for (const r of rows) {
      // The host candidate owns this receipt, including unknown/tampered
      // terminal metadata. Ordinary restart recovery must not change it.
      if(r.action==='child_result_commit'&&isProjectTextCandidateRegistration(this.d.store.sqlite,r.intent_id)&&this.d.store.sqlite.prepare('SELECT 1 FROM agent_workspaces WHERE workspace_id=?').get(r.intent_id))continue;
      try {
        const meta = JSON.parse(r.result_json ?? '{}') as { attemptId?: string | null; workspaceId?: string; message?: string; kind?: string; childTaskId?: string; managedProjectText?:boolean };
        if(meta.managedProjectText===true||meta.workspaceId&&isProjectTextCandidateRegistration(this.d.store.sqlite,meta.workspaceId))continue;
        if (r.action === 'worktree_add') {
          const w = this.workspace(meta.childTaskId ?? ''); if (!w || w.path !== r.target_ref) throw new Error('工作副本登记缺失');
          const list = await this.git(w.repo_root, 'worktree', 'list', '--porcelain');
          const records = list.split('\n\n').map(t => Object.fromEntries(t.split('\n').map(l => { const i = l.indexOf(' '); return [l.slice(0, i), l.slice(i + 1)]; })));
          if (!records.some(x => resolve(x.worktree ?? '') === resolve(w.path) && x.branch === 'refs/heads/' + w.branch && x.HEAD === w.base_commit)) throw new Error('登记路径、分支或基准不同，未重复创建');
          if (!await this.d.recoverySafe?.(r.task_id)) throw new Error('原运行或业务尚未核实排空，保留准备状态');
          this.d.store.tx(() => { this.d.store.sqlite.prepare("UPDATE agent_workspaces SET state='ready',deps_result=COALESCE(deps_result,?),updated_at=? WHERE workspace_id=?").run(JSON.stringify({ state: 'unknown', reason: '宿主退出中断依赖准备，未自动重装；启动时须报告此限制' }), at(), w.workspace_id); this.finish(r.intent_id, 'done', { recovered: true, path: w.path }); });
        } else {
          if (!r.expected_parent || r.expected_parent !== r.head_before) throw new Error('意图的预期父提交缺失或不同');
          let head = await this.git(r.target_ref, 'rev-parse', 'HEAD');
          if ((await this.call(r.target_ref, ['merge-base', '--is-ancestor', r.expected_parent, head])).code !== 0) throw new Error('HEAD 已移离预期父提交，未自动重做');
          const lines = await this.git(r.target_ref, 'log', '--format=%H%x00%B%x00', '--fixed-strings', '--grep', `WillYou-Intent: ${r.intent_id}`, `${r.expected_parent}..HEAD`);
          let matches = lines.split('\0').reduce<string[]>((out, _x, i, a) => { if (i % 2 === 0 && a[i + 1]?.split('\n').includes(`WillYou-Intent: ${r.intent_id}`) && /^[a-f0-9]{40,64}$/.test(a[i].trim())) out.push(a[i].trim()); return out; }, []);
          const w = this.d.store.sqlite.prepare('SELECT * FROM agent_workspaces WHERE workspace_id=? AND path=?').get(meta.workspaceId ?? '', r.target_ref) as WorkspaceRow | undefined;
          if (!w || !meta.message || w.kind !== 'git_worktree' || meta.kind !== 'child_result') throw new Error('提交的固定工作副本或来源信息缺失');
          if (!matches.length && head === r.expected_parent && await this.git(w.path,'--no-optional-locks','status','--porcelain=v1','-uall')) {
            // Reconcile an already committed exact trailer below, but never
            // create a new Work-owned Git effect as a side effect of restart.
            this.assertOrdinaryCommit(r.task_id);
            if(!await this.d.recoverySafe?.(r.task_id))throw new DriverError('STATE','原运行或业务尚未核实排空，保留原提交意图');
            await this.cleanBoundary(w.path);this.assertOrdinaryCommit(r.task_id);await this.effect(r.task_id,w.path,['add','-A']);
            this.assertOrdinaryCommit(r.task_id);
            await this.effect(r.task_id,w.path,['commit','-m',meta.message,'-m',`WillYou-Intent: ${r.intent_id}`]);
            head = await this.git(w.path, 'rev-parse', 'HEAD'); matches = [head];
          }
          if (matches.length !== 1 || await this.git(w.path, 'rev-parse', `${matches[0]}^`) !== r.expected_parent) throw new Error('提交意图无法唯一对应到预期父提交的真实提交');
          this.d.store.tx(() => { this.d.store.sqlite.prepare('INSERT OR IGNORE INTO agent_commit_provenance(commit_sha,workspace_id,attempt_id,intent_id,kind,message,created_at) VALUES(?,?,?,?,?,?,?)').run(matches[0], w.workspace_id, meta.attemptId ?? null, r.intent_id, meta.kind, meta.message, at()); this.finish(r.intent_id, 'done', { head: matches[0], recovered: true }); });
        }
      } catch (e) { this.finish(r.intent_id, 'needs_review', { error: (e as Error).message }); }
    }
  }
  async removeRegistered(workspaceId: string) {
    if(isProjectTextCandidateRegistration(this.d.store.sqlite,workspaceId))throw new DriverError('REJECTED','宿主文本成果候选不属于普通工作副本清理范围');
    const w = this.d.store.sqlite.prepare('SELECT * FROM agent_workspaces WHERE workspace_id=?').get(workspaceId) as WorkspaceRow | undefined;
    const root = resolve(this.d.home, '.willyou/worktrees');
    if (!w || w.kind !== 'git_worktree' || !inside(root, w.path) || !existsSync(w.path) || lstatSync(w.path).isSymbolicLink() || !inside(realpathSync(root), realpathSync(w.path))) throw new DriverError('REJECTED', '仅清理登记根内的已登记工作副本');
    const list = await this.git(w.repo_root, 'worktree', 'list', '--porcelain');
    if (!list.split('\n\n').some(s => s.includes(`worktree ${w.path}\n`) && s.includes(`branch refs/heads/${w.branch}`))) throw new DriverError('STATE', 'Git 登记与工作副本不符，未清理');
    if (await this.git(w.path, 'merge-base', w.base_commit!, 'HEAD') !== w.base_commit) throw new DriverError('STATE', '工作副本基准已变化，未清理');
    await this.effect(w.child_task_id ?? w.task_id,w.repo_root,['worktree','remove',w.path]); // No --force, no branch deletion.
    this.d.store.sqlite.prepare("UPDATE agent_workspaces SET state='archived',updated_at=? WHERE workspace_id=?").run(at(), workspaceId);
  }
  /** Work-aware caller supplies the confirmed facts and synchronously
   * rechecks its durable local-user intent/host holds just before effect. */
  inspectConfirmedRemoval(workspaceId:string){
    if(isProjectTextCandidateRegistration(this.d.store.sqlite,workspaceId))throw new DriverError('REJECTED','宿主文本成果候选不属于普通工作副本清理范围');
    const row=this.d.store.sqlite.prepare('SELECT * FROM agent_workspaces WHERE workspace_id=?').get(workspaceId) as WorkspaceRow|undefined;
    if(!row)throw new DriverError('REJECTED','原已登记工作副本不存在');
    return inspectRegisteredWorkspaceCleanup(row,resolve(this.d.home,'.willyou/worktrees'));
  }
  async removeConfirmedCheckout(expected:RegisteredCleanupFacts,assertAuthorized:()=>void){
    const root=expected.repo.path,previous=this.preparingByRoot.get(root);
    let unlock!:()=>void;const slot=new Promise<void>(resolve=>{unlock=resolve;});this.preparingByRoot.set(root,slot);
    try{
      await previous;
      if(JSON.stringify(this.inspectConfirmedRemoval(expected.workspaceId))!==JSON.stringify(expected))
        throw new DriverError('STATE','工作副本与原确认事实变化，保留原材料');
      assertAuthorized();
      // This is the single physical effect; no force, branch removal, cleanup
      // of other directories, dependencies, or arbitrary client arguments.
      const r=await (this.d.command??runWorkspaceCommand)(root,'git',[...cleanupGitArgs,'worktree','remove',expected.checkout.path],
        120_000,{taskId:expected.childTaskId,strictLocalGit:true});
      if(r.code!==0||!observeRegisteredWorkspaceRemoved(expected))
        throw new DriverError('STATE','原工作副本清理没有完整物理回执，保留待核原键');
      // Work-aware caller commits the original archive and receipt together.
      return {removed:true as const,workspaceId:expected.workspaceId};
    }finally{
      if(this.preparingByRoot.get(root)===slot)this.preparingByRoot.delete(root);unlock();
    }
  }
}
