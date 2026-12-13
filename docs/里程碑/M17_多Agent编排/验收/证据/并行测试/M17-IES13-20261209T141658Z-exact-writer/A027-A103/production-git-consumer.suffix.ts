
import { observeRegisteredGitCheckout } from '../agent/registered-workspace-cleanup';

it('compares the exact safe sparse fixture commit to the production Git receipt boundary', () => {
  const reportFile = process.env.WILLYOU_WRITER_OBSERVATION!;
  const report = JSON.parse(readFileSync(reportFile, 'utf8'));
  expect(report.state).toBe('sparse-writer-and-fixture-finalization-proven');
  const project = join(report.fixture, 'project');
  const candidate = report.physical.path;
  const commit = report.fixtureFinalization.realGit.commit;
  const initialBase = report.base;
  expect(realpathSync(dirname(candidate))).toBe(realpathSync(report.fixture));
  const f = executionFixture({withReview: false, gitFlow: true, gitPaths: ['behavior.mjs', 'sum.mjs']});
  const attempt = f.reserve('one');
  const child = f.childFor(attempt.id, f.author);
  const workspaceId = randomUUID();
  f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(candidate, child.taskId);
  f.db.prepare("INSERT INTO agent_workspaces(workspace_id,task_id,child_task_id,kind,repo_root,path,branch,base_commit,state,created_at,updated_at) VALUES(?,?,?,'git_worktree',?,?,?,?,'ready',?,?)")
    .run(workspaceId, f.actor.taskId, child.taskId, project, candidate, 'fixture-author', initialBase, '2026-12-09', '2026-12-09');
  const actor = f.actors.resolve(f.source(child));
  const row = f.attempts.row(attempt.id);
  const artifactAuthority = new M14GitArtifactAuthority(f.store, '/usr/bin/git');
  const inputAuthority = new M14GitInputAuthority({store: f.store, attempts: f.attempts, artifacts: f.repo, plans: f.plans});
  const request = {workspaceId, commitSha: commit};
  const physical = observeRegisteredGitCheckout({path: candidate, repo_root: project});
  expect(physical.checkout.inode).toBe(String(report.physical.inode));
  expect(physical.common.path).toBe(report.physical.gitCommonDir);
  const git = (cwd: string, ...args: string[]) => execFileSync('/usr/bin/git', ['--no-optional-locks', '-C', cwd, ...args], {
    encoding: 'utf8', env: {...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0'}
  }).trim();
  const sha = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
  const index = git(candidate, 'rev-parse', '--path-format=absolute', '--git-path', 'index');
  const before = {sourceHead: git(project, 'rev-parse', 'HEAD'), sourceStatus: git(project, 'status', '--porcelain'), index: sha(index), candidateStatus: git(candidate, 'status', '--porcelain')};
  const proof = artifactAuthority.verifyGit(actor, row, request);
  expect(proof).toMatchObject({workspaceId, commitSha: commit, baseCommit: initialBase});
  const out: Record<string, unknown> = {proof, physical, before, scope: 'not yet verified'};
  try {
    inputAuthority.verifyCandidate(row, proof);
    out.scope = 'frozen write paths verified';
  } catch (e) {
    out.scopeError = e instanceof Error ? e.message : String(e);
  }
  expect(() => artifactAuthority.verifyGit({...actor, taskId: f.actor.taskId}, row, request)).toThrow('不属于原实际角色尝试');
  expect(() => artifactAuthority.verifyGit(actor, row, {...request, commitSha: initialBase})).toThrow('干净状态');
  f.db.prepare('UPDATE agent_workspaces SET deps_result=? WHERE workspace_id=?')
    .run(JSON.stringify({reason: 'host-only bounded text candidate; no dependency or project command'}), workspaceId);
  expect(() => artifactAuthority.verifyGit(actor, row, request)).toThrow('不可替代原作者提交证明');
  out.after = {sourceHead: git(project, 'rev-parse', 'HEAD'), sourceStatus: git(project, 'status', '--porcelain'), index: sha(index), candidateStatus: git(candidate, 'status', '--porcelain')};
  out.protectedCandidateIsRejected = true;
  out.protectedWrongActorAndHeadAreRejected = true;
  expect(out.after).toEqual(before);
  expect(out.scope).toBe('frozen write paths verified');
  expect(f.repo.current(f.runId, {node:{itemId:'one'}, outputKey:'out'})).toBeNull();
  out.formalArtifactPublished = false;
  writeFileSync(process.env.WILLYOU_WRITER_CONSUMER!, JSON.stringify(out, null, 2) + '\n');
});

import { runApprovedNodeVerification } from './software-test-runner';

it('runs the production approved verifier on the exact safe sparse fixture commit', async () => {
  const report = JSON.parse(readFileSync(process.env.WILLYOU_WRITER_OBSERVATION!, 'utf8'));
  const commit = report.fixtureFinalization.realGit.commit;
  const cwd = report.physical.path;
  const git = (...args: string[]) => execFileSync('/usr/bin/git', ['--no-optional-locks', '-C', cwd, ...args], {encoding:'utf8'}).trim();
  const gitRoot = realpathSync(git('rev-parse', '--absolute-git-dir'));
  const {dev, ino} = (await import('node:fs')).statSync(cwd, {bigint:true});
  const scope = mkdtempSync(join(realpathSync(tmpdir()), 'same-safe-writer-verifier-'));
  try {
    const result = await runApprovedNodeVerification(scope,
      {cwd, dev:String(dev), ino:String(ino), gitDir:gitRoot, workTree:cwd, ref:commit, commit, tree:git('rev-parse', commit+'^{tree}'), private:false},
      {node:report.packagedNode, executableDigest:report.packagedNodeSHA256, entry:'behavior.mjs', requiredFiles:['sum.mjs'],
       cases:[{id:'controlled-independent-expected-value',stdin:'',args:[],expectedStdout:'{"claim":"approved-sum","value":8}\n',expectedExitCode:0}]},
      AbortSignal.timeout(15_000));
    expect(result.complete).toBe(true);
    expect(result.runtimeVersion).toBe('v24.24.0');
    expect(result.isolation).toEqual({snapshotWritable:false,originalReadable:false,scratchRoundTrip:true});
    expect(result.cases[0]).toMatchObject({status:'pass',exitCode:0});
    expect(git('rev-parse','HEAD')).toBe(commit);
    expect(git('status','--porcelain')).toBe('');
    expect(readdirSync(scope)).toEqual([]);
    writeFileSync(process.env.WILLYOU_WRITER_RUNNER!, JSON.stringify({...result,originalCommit:commit,fixtureOnly:true,releasedScratch:readdirSync(scope)},null,2)+'\n');
  } finally { rmSync(scope,{recursive:true,force:true}); }
}, 25000);
