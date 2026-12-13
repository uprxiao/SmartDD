
  it('A027 production implementation submission has no native author provenance gate on a physical scoped Git candidate',async()=>{
    const f=executionFixture({withReview:false,gitFlow:true,gitPaths:['local.txt']});
    const a=f.reserve('one'),child=f.childFor(a.id,f.author),source=f.source(child);
    const git=(cwd:string,...args:string[])=>execFileSync('git',['-C',cwd,...args],{
      encoding:'utf8',env:{...Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('GIT_'))),
        GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0'},
      stdio:['ignore','pipe','pipe'],
    }).trim();

    git(f.dir,'init','--initial-branch=main');
    git(f.dir,'config','user.name','Private local fixture operator');
    git(f.dir,'config','user.email','local-fixture@example.invalid');
    writeFileSync(join(f.dir,'local.txt'),'fixture original bytes\n');
    git(f.dir,'add','--','local.txt');
    git(f.dir,'commit','-m','original trusted fixture base');
    const base=git(f.dir,'rev-parse','HEAD'),home=join(f.root,'isolated-home');
    mkdirSync(home);
    const workspaces=new GitWorkspaces({store:f.store,home});
    const created=await workspaces.create({parentTaskId:f.actor.taskId,childTaskId:child.taskId,projectId:f.scope.projectId,
      projectName:'Private fixture',title:'author evidence',cwd:f.dir,baseCommit:base,expectedRoot:f.dir,expectedBranch:'main'});
    if(!created)throw Error('product did not create physical checkout');
    const tree=created.cwd,workspaceId=created.workspace.workspace_id;
    f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(tree,child.taskId);
    const registration=f.db.prepare("SELECT intent_id,state,result_json FROM agent_intents WHERE action='worktree_add' AND json_extract(result_json,'$.workspaceId')=?")
      .get(workspaceId) as {intent_id:string,state:string,result_json:string};
    expect(registration.state).toBe('done');
    expect(JSON.parse(registration.result_json)).toMatchObject({childTaskId:child.taskId,physicalCheckout:{
      checkout:{path:tree},repo:{path:f.dir}}});
    writeFileSync(join(tree,'local.txt'),'new bytes written by the test operator\n');
    git(tree,'add','--','local.txt');
    git(tree,'commit','-m','scoped change by test operator');
    const head=git(tree,'rev-parse','HEAD'),candidate={workspaceId,commitSha:head};

    const actor=f.actors.resolve(source),row=f.attempts.row(a.id);
    const raw=new M14EvidenceAuthority(f.store),gitProof=new M14GitArtifactAuthority(f.store);
    const inputs=new M14GitInputAuthority({store:f.store,attempts:f.attempts,artifacts:f.repo,plans:f.plans});
    expect(raw.list(actor,row,Number.MAX_SAFE_INTEGER).entries).toHaveLength(0);
    expect(()=>inputs.verifyCandidate(row,gitProof.verifyGit(actor,row,candidate))).not.toThrow();
    expect(git(f.dir,'rev-parse','HEAD')).toBe(base);
    expect(git(tree,'diff','--name-only',base,head)).toBe('local.txt');
    expect(git(tree,'status','--porcelain=v1','--untracked-files=all')).toBe('');
    const submission=new BotArtifactService(f.attempts,f.repo,gitProof);
    submission.attachGitInputs((r,p)=>inputs.verifyCandidate(r,p));
    const count=()=>Number(f.db.prepare('SELECT count(*) FROM bot_artifact_versions WHERE attempt_id=?').pluck().get(a.id));
    expect(count()).toBe(0);

    let accepted:ReturnType<typeof submission.submit>|undefined;
    let rejection:string|null=null;
    try{
      accepted=submission.submit(source,{attemptId:a.id,clientRequestId:'author-proof-missing',outputKey:'out',
        sections:f.sections('implementation'),gitCandidate:candidate});
    }catch(error){rejection=error instanceof Error?error.message:'unknown rejection';}

    const recorded=raw.list(actor,row,Number.MAX_SAFE_INTEGER).entries.length;
    const observation={accepted:!!accepted,rejection,newVersionCount:count(),nativeOperations:recorded,
      sameActualHead:git(tree,'rev-parse','HEAD')===head,baseUnchanged:git(f.dir,'rev-parse','HEAD')===base};
    const evidence=process.env.WILLYOU_A027_AUTHOR_OBSERVATION;
    if(evidence)writeFileSync(evidence,JSON.stringify({...observation,workId:row.work_id,workRunId:row.work_run_id,
      taskId:actor.taskId,nativeRunId:actor.runId,nativeTurnId:actor.nativeTurnId,hostTurnId:actor.turnId,
      bindingId:actor.nativeBindingId,attemptId:row.id,workspaceId,base,head,checkoutIntentId:registration.intent_id,
      checkoutPhysical:JSON.parse(registration.result_json).physicalCheckout,
      actualArtifactVersionId:accepted?.ref.versionId??null,actualGitProof:accepted?.gitProof??null},null,2)+'\n');
    expect(recorded).toBe(0);
    if(process.env.WILLYOU_A027_REQUIRE_AUTHOR_RECEIPT==='1'){
      expect(observation).toMatchObject({accepted:false,newVersionCount:0,nativeOperations:0,sameActualHead:true,baseUnchanged:true});
      return;
    }
    expect(observation).toEqual({accepted:true,rejection:null,newVersionCount:1,nativeOperations:0,sameActualHead:true,baseUnchanged:true});
    expect(accepted?.gitProof).toMatchObject({workspaceId,commitSha:head,baseCommit:base});
    expect(f.repo.current(f.runId,{node:{itemId:'one'},outputKey:'out'})?.ref).toEqual(accepted?.ref);
  },30000);
