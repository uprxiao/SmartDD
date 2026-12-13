it('A027 I records verified Git object and scoped submitter independently from native execution evidence',()=>{
  const evidenceRoot=process.env.WILLYOU_A027_EVIDENCE_ROOT!;
  expect(evidenceRoot.startsWith('/private/tmp/willyou-a027-artifact-evidence.')).toBe(true);
  const f=executionFixture({withReview:false,gitFlow:true});
  const attempt=f.reserve('one'),child=f.childFor(attempt.id,f.author),candidatePath=join(f.root,'owned-worktree');
  const gitEnv={PATH:'/usr/bin:/bin',HOME:join(evidenceRoot,'home'),LANG:'C',GIT_CONFIG_GLOBAL:'/dev/null',
    GIT_CONFIG_NOSYSTEM:'1',GIT_OPTIONAL_LOCKS:'0',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0',
    GIT_AUTHOR_DATE:'2026-12-09T13:00:00Z',GIT_COMMITTER_DATE:'2026-12-09T13:00:00Z'};
  const git=(cwd:string,...args:string[])=>execFileSync('/usr/bin/git',
    ['--no-optional-locks','-C',cwd,'-c','core.hooksPath=/dev/null','-c','protocol.allow=never',...args],
    {env:gitEnv,encoding:'utf8',timeout:5000,stdio:['ignore','pipe','pipe']}).trim();
  const sha=(data:Buffer|string)=>createHash('sha256').update(data).digest('hex');
  git(f.dir,'init','--initial-branch=main');
  git(f.dir,'config','user.name','A027 Synthetic Fixture');git(f.dir,'config','user.email','fixture@example.invalid');
  writeFileSync(join(f.dir,'local.txt'),'legitimate fixture baseline\n');
  git(f.dir,'add','--','local.txt');git(f.dir,'commit','-m','approved baseline');
  const base=git(f.dir,'rev-parse','HEAD');
  git(f.dir,'worktree','add','-b','scoped-candidate',candidatePath,base);
  writeFileSync(join(candidatePath,'local.txt'),'legitimate fixture candidate\n');
  git(candidatePath,'add','--','local.txt');git(candidatePath,'commit','-m','approved candidate data');
  const head=git(candidatePath,'rev-parse','HEAD'),tree=git(candidatePath,'rev-parse','HEAD^{tree}'),workspaceId=randomUUID();
  f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(candidatePath,child.taskId);
  f.db.prepare("INSERT INTO agent_workspaces(workspace_id,task_id,child_task_id,kind,repo_root,path,branch,base_commit,state,created_at,updated_at) VALUES(?,?,?,'git_worktree',?,?,?,?,'ready',?,?)")
    .run(workspaceId,f.actor.taskId,child.taskId,f.dir,candidatePath,'scoped-candidate',base,'2026-12-07','2026-12-07');
  const authority=new M14GitArtifactAuthority(f.store,'/usr/bin/git');
  const inputAuthority=new M14GitInputAuthority({store:f.store,attempts:f.attempts,artifacts:f.repo,plans:f.plans});
  const artifacts=new BotArtifactService(f.attempts,f.repo,authority);
  artifacts.attachGitInputs((row,proof)=>inputAuthority.verifyCandidate(row,proof));
  const source=f.source(child),actor=f.actors.resolve(source);
  const beforeGit=()=>({
    sourceHead:git(f.dir,'rev-parse','HEAD'),sourceStatus:git(f.dir,'status','--porcelain=v1'),
    candidateHead:git(candidatePath,'rev-parse','HEAD'),candidateStatus:git(candidatePath,'status','--porcelain=v1'),
    candidateFileSha256:sha(readFileSync(join(candidatePath,'local.txt'))),
  });
  const physicalBefore=beforeGit();
  const candidate={workspaceId,commitSha:head};
  const submit=(key:string,gitCandidate:typeof candidate)=>artifacts.submit(source,{attemptId:attempt.id,clientRequestId:key,
    outputKey:'out',sections:f.sections('implementation'),gitCandidate});
  const count=()=>f.db.prepare('SELECT count(*) FROM bot_artifact_versions').pluck().get();
  const reject=(key:string,data:typeof candidate)=>{
    try{submit(key,data);return null;}catch(error){return (error as Error).message;}
  };
  const stale=reject('known-wrong-sha',{workspaceId,commitSha:base});
  const unknownWorkspace=reject('known-wrong-workspace',{workspaceId:randomUUID(),commitSha:head});
  expect(stale).toContain('实际提交');
  expect(unknownWorkspace).toContain('不属于当前实际 M14 工作区');
  expect(count()).toBe(0);

  const expectedDigest=botCanonicalDigest({workspaceId,path:realpathSync(candidatePath),repo:realpathSync(f.dir),branch:'refs/heads/scoped-candidate',
    baseCommit:base,head,taskId:child.taskId,workRunId:f.runId,attemptId:attempt.id});
  const expectedProof={workspaceId,commitSha:head,baseCommit:base,actualReceiptId:'m14-git:'+expectedDigest,receiptDigest:expectedDigest};
  const published=submit('approved-original-candidate',candidate);
  expect(published.gitProof).toEqual(expectedProof);
  expect(submit('approved-original-candidate',candidate).ref).toEqual(published.ref);
  expect(count()).toBe(1);
  const result=f.db.prepare('SELECT source_task_id,source_run_id,source_turn_id,author_id,actor_binding_id,git_proof_json FROM bot_artifact_versions WHERE id=?').get(published.ref.versionId) as Record<string,string>;
  expect(result).toEqual({source_task_id:source.taskId,source_run_id:source.runId,source_turn_id:source.turnId,
    author_id:f.author.id,actor_binding_id:actor.bindingId,git_proof_json:JSON.stringify(expectedProof)});
  expect(authority.historicalSource(published,f.scope.projectId,f.scope.teamId).after).toMatchObject({commit:head,tree});
  const nativeOwnerObservations={
    matchingRetainedNativeCommands:f.db.prepare("SELECT COUNT(*) FROM agent_items WHERE type='command_execution' AND task_id=? AND run_id=? AND turn_id=?")
      .pluck().get(source.taskId,source.runId,source.turnId),
    matchingHostCommitProvenance:f.db.prepare('SELECT COUNT(*) FROM agent_commit_provenance WHERE commit_sha=? AND workspace_id=?')
      .pluck().get(head,workspaceId),
  };
  expect(nativeOwnerObservations).toEqual({matchingRetainedNativeCommands:0,matchingHostCommitProvenance:0});
  const authorGate=f.quality.nodeGate(f.runId,'one');
  expect(authorGate.status).not.toBe('PASS');
  const physicalAfter=beforeGit();
  expect(physicalAfter).toEqual(physicalBefore);
  expect(physicalAfter.candidateStatus).toBe('');
  expect(physicalAfter.sourceStatus).toBe('');
  writeFileSync(join(evidenceRoot,'observation.json'),JSON.stringify({
    positive:{proof:published.gitProof,artifactRef:published.ref,submitter:{taskId:source.taskId,runId:source.runId,turnId:source.turnId,
      memberId:f.author.id,actorBindingId:actor.bindingId},observedGitCommitTree:tree,requestReplaysSameVersion:true},
    nativeOwnerObservations,notPassedQualityGate:authorGate.status,knownInvalidInputs:{staleSha:stale,wrongWorkspace:unknownWorkspace},physicalBefore,physicalAfter,
    git:{path:'/usr/bin/git',version:execFileSync('/usr/bin/git',['--version'],{encoding:'utf8',env:gitEnv}).trim(),
      executableSHA256:sha(readFileSync('/usr/bin/git'))},
    workerPid:process.pid,fixtureRoot:f.root,onlyPrivateGitAndSqlite:true,
    scope:'Using already approved synthetic fixture test material, production service records scoped submission and Git identity. This fixture has no native software author or execution observations.',
  },null,2)+'\n',{mode:0o600});
},20000);
